use crate::hub::AppState;
use crate::model::Snapshot;
use serde::{Deserialize, Serialize};
use std::fs::{self, File, OpenOptions};
use std::io::{self, Read, Write};
use std::path::PathBuf;
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter, Manager};

/// Default Discord application (Rich Presence only; the ID is not a secret).
pub const DEFAULT_DISCORD_APP_ID: &str = "1584567020026859583";
/// Public image for the activity: the Aura logo.
const LOGO_URL: &str = "https://raw.githubusercontent.com/whxvreu/osu-aura/main/assets/aura-logo.png";
const SEND_INTERVAL: Duration = Duration::from_millis(4200);
const RECONNECT_INTERVAL: Duration = Duration::from_millis(4000);

#[derive(Clone, Serialize, Deserialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct DiscordPrefs {
    #[serde(default = "default_true")]
    pub enabled: bool,
    #[serde(default = "default_true")]
    pub suppress_osu_rp: bool,
    #[serde(default)]
    pub app_id: Option<String>,
}

fn default_true() -> bool {
    true
}

impl Default for DiscordPrefs {
    fn default() -> Self {
        Self {
            enabled: true,
            suppress_osu_rp: true,
            app_id: None,
        }
    }
}

#[derive(Clone, Serialize, Default, Debug)]
#[serde(rename_all = "camelCase")]
pub struct DiscordStatus {
    pub connected: bool,
    pub app_id: String,
    pub last_error: Option<String>,
    pub activity_key: Option<String>,
    pub suppress_osu_rp: bool,
    pub osu_rp_state: Option<String>,
}

struct Link {
    pipe: File,
    app_id: String,
    nonce: u64,
}

fn status_lock() -> &'static Mutex<DiscordStatus> {
    static STATUS: OnceLock<Mutex<DiscordStatus>> = OnceLock::new();
    STATUS.get_or_init(|| Mutex::new(DiscordStatus::default()))
}

fn link_lock() -> &'static Mutex<Option<Link>> {
    static LINK: OnceLock<Mutex<Option<Link>>> = OnceLock::new();
    LINK.get_or_init(|| Mutex::new(None))
}

pub fn effective_app_id(prefs: &crate::hub::Prefs) -> String {
    prefs
        .discord_app_id
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or(DEFAULT_DISCORD_APP_ID)
        .to_string()
}

// ------------------------------------------------------------------ IPC

fn write_frame(pipe: &mut File, op: u32, payload: &serde_json::Value) -> io::Result<()> {
    let bytes = serde_json::to_vec(payload).unwrap_or_else(|_| b"{}".to_vec());
    let mut out = Vec::with_capacity(8 + bytes.len());
    out.extend_from_slice(&op.to_le_bytes());
    out.extend_from_slice(&(bytes.len() as u32).to_le_bytes());
    out.extend_from_slice(&bytes);
    pipe.write_all(&out)?;
    pipe.flush()
}

fn read_frame(pipe: &mut File) -> io::Result<(u32, serde_json::Value)> {
    let mut hdr = [0u8; 8];
    pipe.read_exact(&mut hdr)?;
    let op = u32::from_le_bytes([hdr[0], hdr[1], hdr[2], hdr[3]]);
    let len = u32::from_le_bytes([hdr[4], hdr[5], hdr[6], hdr[7]]) as usize;
    if len > 4 * 1024 * 1024 {
        return Err(io::Error::new(io::ErrorKind::InvalidData, "frame too large"));
    }
    let mut buf = vec![0u8; len];
    pipe.read_exact(&mut buf)?;
    let v = serde_json::from_slice(&buf)
        .unwrap_or_else(|_| serde_json::Value::String(String::from_utf8_lossy(&buf).to_string()));
    Ok((op, v))
}

#[cfg(windows)]
fn connect(app_id: &str) -> Result<Link, String> {
    for i in 0..10 {
        let path = format!(r"\\.\pipe\discord-ipc-{i}");
        let Ok(mut pipe) = OpenOptions::new().read(true).write(true).open(&path) else {
            continue;
        };
        write_frame(&mut pipe, 0, &serde_json::json!({ "v": 1, "client_id": app_id }))
            .map_err(|e| format!("handshake: {e}"))?;
        let (op, v) = read_frame(&mut pipe).map_err(|e| format!("handshake read: {e}"))?;
        if op == 2 {
            return Err(format!("Discord отклонил Application ID: {v}"));
        }
        if op == 1 && v.get("evt").and_then(|e| e.as_str()) == Some("READY") {
            return Ok(Link {
                pipe,
                app_id: app_id.to_string(),
                nonce: 0,
            });
        }
        return Err(format!("неожиданный ответ Discord: {v}"));
    }
    Err("Discord не запущен (нет discord-ipc)".to_string())
}

#[cfg(not(windows))]
fn connect(_app_id: &str) -> Result<Link, String> {
    Err("Discord IPC поддерживается только на Windows".to_string())
}

fn send_activity(link: &mut Link, activity: Option<serde_json::Value>) -> Result<(), String> {
    link.nonce += 1;
    let nonce = format!("{}-{}", std::process::id(), link.nonce);
    let payload = serde_json::json!({
        "cmd": "SET_ACTIVITY",
        "args": { "pid": std::process::id(), "activity": activity },
        "nonce": nonce,
    });
    write_frame(&mut link.pipe, 1, &payload).map_err(|e| format!("send: {e}"))?;
    loop {
        let (op, v) = read_frame(&mut link.pipe).map_err(|e| format!("read: {e}"))?;
        match op {
            3 => {
                // PING -> PONG
                let _ = write_frame(&mut link.pipe, 4, &v);
            }
            2 => return Err(format!("Discord закрыл соединение: {v}")),
            1 => {
                if v.get("evt").and_then(|e| e.as_str()) == Some("ERROR") {
                    let msg = v
                        .get("data")
                        .and_then(|d| d.get("message"))
                        .and_then(|m| m.as_str())
                        .unwrap_or("Discord RPC error");
                    return Err(msg.to_string());
                }
                return Ok(());
            }
            _ => continue,
        }
    }
}

// ------------------------------------------------------------------ activity

fn truncate(s: &str, max: usize) -> String {
    if s.chars().count() <= max {
        s.to_string()
    } else {
        let mut out: String = s.chars().take(max.saturating_sub(1)).collect();
        out.push('…');
        out
    }
}

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

struct Built {
    key: String,
    activity: serde_json::Value,
}

/// Large image for the Discord activity: always the Aura logo.
fn activity_image() -> String {
    LOGO_URL.to_string()
}

fn build_activity(snap: &Snapshot) -> Option<Built> {
    if !snap.connected && !snap.demo {
        return None;
    }
    let map = snap.map.as_ref();
    let now = now_ms();

    let (details, state, cover, large_text, timestamps): (
        String,
        String,
        Option<String>,
        Option<String>,
        Option<(u64, u64)>,
    ) = if let (Some(m), Some(res)) = (map, snap.result.as_ref()) {
        let details = truncate(&format!("{} — {} [{}]", m.artist, m.title, m.version), 128);
        let state = match res.pp {
            Some(pp) => truncate(
                &format!("{} · {:.2}% · +{:.0}pp", res.grade, res.accuracy, pp),
                128,
            ),
            None => truncate(&format!("{} · {:.2}%", res.grade, res.accuracy), 128),
        };
        (
            details,
            state,
            Some(activity_image()),
            Some("osu! Aura".to_string()),
            None,
        )
    } else if let (Some(m), true) = (map, snap.gameplay.active) {
        let details = truncate(&format!("{} — {} [{}]", m.artist, m.title, m.version), 128);
        let state = truncate(
            &match snap.gameplay.pp.as_ref() {
                Some(p) => format!(
                    "{:.2}% · {}x · {:.0}pp",
                    snap.gameplay.accuracy, snap.gameplay.combo, p.live
                ),
                None => format!(
                    "{:.2}% · {}x",
                    snap.gameplay.accuracy, snap.gameplay.combo
                ),
            },
            128,
        );
        let total = m.length_ms.max(0) as u64;
        let elapsed = snap.gameplay.time_ms.max(0) as u64;
        let ts = if total > 1000 {
            let start = now.saturating_sub(elapsed);
            let end = start + total;
            Some((start, end))
        } else {
            None
        };
        (
            details,
            state,
            Some(activity_image()),
            Some("osu! Aura".to_string()),
            ts,
        )
    } else if let Some(m) = map {
        let details = truncate(&format!("{} — {}", m.artist, m.title), 128);
        let mods = if m.mods_str.is_empty() { "NM" } else { &m.mods_str };
        let state = truncate(
            &format!(
                "{} · {:.2}★ · {} · {:.0}pp",
                m.version, m.stars, mods, m.preview_pp
            ),
            128,
        );
        (
            details,
            state,
            Some(activity_image()),
            Some("osu! Aura".to_string()),
            None,
        )
    } else {
        (
            "В главном меню osu!".to_string(),
            "Aura · оверлей osu!standard".to_string(),
            Some(LOGO_URL.to_string()),
            Some("osu! Aura".to_string()),
            None,
        )
    };

    // Mini icon: cover art of the current beatmap (shown in the member list
    // and as the small badge on top of the large activity image).
    let small: Option<(String, String)> = map.and_then(|m| {
        if m.set_id > 0 {
            Some((
                format!(
                    "https://assets.ppy.sh/beatmaps/{}/covers/cover.jpg",
                    m.set_id
                ),
                truncate(&format!("{} — {} [{}]", m.artist, m.title, m.version), 128),
            ))
        } else {
            None
        }
    });

    let key = format!(
        "{}\u{1f}{}\u{1f}{}\u{1f}{}\u{1f}{}\u{1f}{}\u{1f}",
        details,
        state,
        cover.as_deref().unwrap_or(""),
        large_text.as_deref().unwrap_or(""),
        small.as_ref().map(|(i, _)| i.as_str()).unwrap_or(""),
        small.as_ref().map(|(_, t)| t.as_str()).unwrap_or(""),
    );

    // Discord's RPC handler resolves `http(s)://` image URLs itself through the
    // logged-in client (external-assets) before publishing the activity, so the
    // Aura logo appears without uploading any assets manually.
    let mut activity = serde_json::Map::new();
    activity.insert("details".into(), serde_json::Value::String(details));
    activity.insert("state".into(), serde_json::Value::String(state));
    activity.insert("instance".into(), serde_json::Value::Bool(false));
    if let Some(c) = cover {
        let mut assets = serde_json::Map::new();
        assets.insert("large_image".into(), serde_json::Value::String(c));
        if let Some(t) = large_text {
            assets.insert("large_text".into(), serde_json::Value::String(t));
        }
        if let Some((image, text)) = small {
            assets.insert("small_image".into(), serde_json::Value::String(image));
            assets.insert("small_text".into(), serde_json::Value::String(text));
        }
        activity.insert("assets".into(), serde_json::Value::Object(assets));
    }
    if let Some((start, end)) = timestamps {
        activity.insert(
            "timestamps".into(),
            serde_json::json!({ "start": start, "end": end }),
        );
    }
    Some(Built {
        key,
        activity: serde_json::Value::Object(activity),
    })
}

// ------------------------------------------------------------------ osu! cfg suppression

fn rewrite_cfg_line(text: &str, line_idx: usize, new_value_line: &str) -> String {
    let mut out = String::with_capacity(text.len() + 8);
    for (i, part) in text.split_inclusive('\n').enumerate() {
        if i == line_idx {
            let ending = if part.ends_with("\r\n") {
                "\r\n"
            } else if part.ends_with('\n') {
                "\n"
            } else {
                ""
            };
            out.push_str(new_value_line);
            out.push_str(ending);
        } else {
            out.push_str(part);
        }
    }
    out
}

fn find_user_cfg(osu_dir: &PathBuf) -> Option<PathBuf> {
    let user = std::env::var("USERNAME").unwrap_or_default();
    if !user.is_empty() {
        let p = osu_dir.join(format!("osu!.{user}.cfg"));
        if p.is_file() {
            return Some(p);
        }
    }
    fs::read_dir(osu_dir).ok().and_then(|rd| {
        rd.flatten()
            .map(|e| e.path())
            .find(|p| {
                let name = p.file_name().and_then(|n| n.to_str()).unwrap_or("");
                name.starts_with("osu!.")
                    && name.ends_with(".cfg")
                    && name != "osu!.cfg"
                    && !name.starts_with("osu!.dstry")
            })
    })
}

/// Keeps `DiscordRichPresence = 0` in the active osu! user config while
/// "Убрать активность osu!" is enabled, and restores the previous value when
/// it is turned off. The file is only touched while osu!.exe is not running
/// (otherwise osu! overwrites it on exit).
fn sync_osu_rp(app: &AppHandle) -> Option<String> {
    let state = app.state::<AppState>();
    let prefs = state.prefs.lock().ok().map(|p| p.clone()).unwrap_or_default();
    if !prefs.suppress_osu_rp && prefs.osu_rp_prev.is_none() {
        return None;
    }
    if crate::osu::process::find_pid("osu!.exe").is_some() {
        return Some(if prefs.suppress_osu_rp {
            "osu! запущен — применим после выхода".into()
        } else {
            "osu! запущен — вернём после выхода".into()
        });
    }
    let Some(osu_dir) = crate::hub::discover_osu_dir() else {
        return Some("папка osu! не найдена".into());
    };
    let Some(cfg) = find_user_cfg(&osu_dir) else {
        return Some("конфиг osu!.<user>.cfg не найден".into());
    };
    let Ok(text) = fs::read_to_string(&cfg) else {
        return Some("не удалось прочитать конфиг osu!".into());
    };
    let mut found: Option<(usize, String)> = None;
    for (i, line) in text.lines().enumerate() {
        if let Some((k, v)) = line.split_once('=') {
            if k.trim().eq_ignore_ascii_case("DiscordRichPresence") {
                found = Some((i, v.trim().to_string()));
                break;
            }
        }
    }
    let Some((idx, cur_str)) = found else {
        return Some("в конфиге osu! нет DiscordRichPresence".into());
    };
    let cur: u32 = cur_str.parse().unwrap_or(1);

    if prefs.suppress_osu_rp {
        if cur == 0 {
            if prefs.osu_rp_prev.is_none() {
                if let Ok(mut p) = state.prefs.lock() {
                    p.osu_rp_prev = Some(0);
                }
                state.save_prefs();
            }
            return Some("активность osu! уже выключена".into());
        }
        let new_text = rewrite_cfg_line(&text, idx, "DiscordRichPresence = 0");
        if fs::write(&cfg, new_text).is_ok() {
            if let Ok(mut p) = state.prefs.lock() {
                if p.osu_rp_prev.is_none() {
                    p.osu_rp_prev = Some(cur);
                }
            }
            state.save_prefs();
            return Some(format!(
                "активность osu! выключена (было {cur}); перезапусти osu! при необходимости"
            ));
        }
        return Some("не удалось записать конфиг osu!".into());
    }

    // suppress_osu_rp == false: restore previous value if we changed it.
    let Some(prev) = prefs.osu_rp_prev else {
        return None;
    };
    if cur != prev {
        let new_text = rewrite_cfg_line(&text, idx, &format!("DiscordRichPresence = {prev}"));
        if fs::write(&cfg, new_text).is_err() {
            return Some("не удалось восстановить конфиг osu!".into());
        }
    }
    if let Ok(mut p) = state.prefs.lock() {
        p.osu_rp_prev = None;
    }
    state.save_prefs();
    Some(format!("активность osu! восстановлена ({prev})"))
}

// ------------------------------------------------------------------ worker

fn set_status(f: impl FnOnce(&mut DiscordStatus)) {
    if let Ok(mut s) = status_lock().lock() {
        f(&mut s);
    }
}

pub fn spawn(app: AppHandle) {
    std::thread::Builder::new()
        .name("discord-rpc".into())
        .spawn(move || {
            let mut last_key = String::new();
            let mut last_sent = Instant::now() - SEND_INTERVAL;
            let mut last_attempt = Instant::now() - RECONNECT_INTERVAL;
            let mut tick: u64 = 0;

            loop {
                let prefs = app
                    .state::<AppState>()
                    .prefs
                    .lock()
                    .ok()
                    .map(|p| p.clone())
                    .unwrap_or_default();
                let app_id = effective_app_id(&prefs);

                let osu_rp_pending = (prefs.suppress_osu_rp && prefs.osu_rp_prev.is_none())
                    || (!prefs.suppress_osu_rp && prefs.osu_rp_prev.is_some());
                if tick % 3 == 0 || osu_rp_pending {
                    let osu_state = sync_osu_rp(&app);
                    set_status(|s| {
                        s.app_id = app_id.clone();
                        s.suppress_osu_rp = prefs.suppress_osu_rp;
                        s.osu_rp_state = osu_state;
                    });
                }
                tick = tick.wrapping_add(1);

                let snap = app
                    .state::<AppState>()
                    .latest
                    .lock()
                    .ok()
                    .map(|s| s.clone())
                    .unwrap_or_default();
                let built = if prefs.discord_enabled {
                    build_activity(&snap)
                } else {
                    None
                };

                // Drop a connection that was opened for a different application.
                {
                    if let Ok(mut guard) = link_lock().lock() {
                        if let Some(link) = guard.as_ref() {
                            if link.app_id != app_id {
                                *guard = None;
                                last_key.clear();
                                set_status(|s| s.connected = false);
                            }
                        }
                    }
                }

                let need_connect = link_lock().lock().map(|g| g.is_none()).unwrap_or(false);
                if need_connect && last_attempt.elapsed() >= RECONNECT_INTERVAL {
                    last_attempt = Instant::now();
                    match connect(&app_id) {
                        Ok(link) => {
                            if let Ok(mut guard) = link_lock().lock() {
                                *guard = Some(link);
                            }
                            last_key.clear();
                            set_status(|s| {
                                s.connected = true;
                                s.last_error = None;
                                s.app_id = app_id.clone();
                            });
                        }
                        Err(e) => {
                            // "Discord не запущен" is the normal idle state, don't flag it loudly.
                            set_status(|s| {
                                s.connected = false;
                                s.last_error = if e.contains("не запущен") {
                                    None
                                } else {
                                    Some(e.clone())
                                };
                            });
                        }
                    }
                }

                let mut guard = match link_lock().lock() {
                    Ok(g) => g,
                    Err(_) => {
                        std::thread::sleep(Duration::from_millis(800));
                        continue;
                    }
                };
                let Some(link) = guard.as_mut() else {
                    drop(guard);
                    std::thread::sleep(Duration::from_millis(700));
                    continue;
                };

                match &built {
                    None => {
                        if last_key != "\u{0}cleared" {
                            match send_activity(link, None) {
                                Ok(()) => {
                                    last_key = "\u{0}cleared".into();
                                    set_status(|s| {
                                        s.activity_key = None;
                                        s.last_error = None;
                                    });
                                }
                                Err(e) => {
                                    *guard = None;
                                    set_status(|s| {
                                        s.connected = false;
                                        s.last_error = Some(e);
                                    });
                                }
                            }
                        }
                    }
                    Some(b) => {
                        let changed = b.key != last_key;
                        let due = last_sent.elapsed() >= SEND_INTERVAL;
                        if last_key == "\u{0}cleared" || (changed && due) {
                            match send_activity(link, Some(b.activity.clone())) {
                                Ok(()) => {
                                    last_key = b.key.clone();
                                    last_sent = Instant::now();
                                    set_status(|s| {
                                        s.activity_key = Some(b.key.clone());
                                        s.last_error = None;
                                    });
                                }
                                Err(e) => {
                                    // Keep the link if Discord just rate-limited us; drop on pipe errors.
                                    if e.starts_with("send:") || e.starts_with("read:") || e.starts_with("Discord закрыл") {
                                        *guard = None;
                                        set_status(|s| {
                                            s.connected = false;
                                            s.last_error = Some(e);
                                        });
                                    } else {
                                        last_sent = Instant::now();
                                        set_status(|s| s.last_error = Some(e));
                                    }
                                }
                            }
                        }
                    }
                }
                drop(guard);
                std::thread::sleep(Duration::from_millis(700));
            }
        })
        .ok();
}

/// Clears the Discord activity when Aura exits.
pub fn shutdown() {
    if let Ok(mut guard) = link_lock().lock() {
        if let Some(link) = guard.as_mut() {
            let _ = send_activity(link, None);
        }
        *guard = None;
    }
    set_status(|s| {
        s.connected = false;
        s.activity_key = None;
    });
}

// ------------------------------------------------------------------ commands

#[tauri::command]
pub fn get_discord_prefs(state: tauri::State<'_, AppState>) -> DiscordPrefs {
    let prefs = state.prefs.lock().map(|p| p.clone()).unwrap_or_default();
    DiscordPrefs {
        enabled: prefs.discord_enabled,
        suppress_osu_rp: prefs.suppress_osu_rp,
        app_id: prefs.discord_app_id.clone(),
    }
}

#[tauri::command]
pub fn set_discord_prefs(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    prefs: DiscordPrefs,
) -> DiscordPrefs {
    {
        let mut p = state.prefs.lock().unwrap();
        p.discord_enabled = prefs.enabled;
        p.suppress_osu_rp = prefs.suppress_osu_rp;
        p.discord_app_id = prefs
            .app_id
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(|s| s.to_string());
    }
    state.save_prefs();
    let out = get_discord_prefs(state);
    let _ = app.emit("discord-prefs", &out);
    out
}

#[tauri::command]
pub fn discord_status(state: tauri::State<'_, AppState>) -> DiscordStatus {
    let mut st = status_lock().lock().map(|s| s.clone()).unwrap_or_default();
    let prefs = state.prefs.lock().map(|p| p.clone()).unwrap_or_default();
    st.app_id = effective_app_id(&prefs);
    st.suppress_osu_rp = prefs.suppress_osu_rp;
    st
}
