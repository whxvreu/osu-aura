use crate::demo::Demo;
use crate::input::IslandController;
use crate::model::{
    Diag, Gameplay, Hits, MapInfo, MapMedia, Palette, Player, ResultInfo, Snapshot,
};
use crate::osu::reader::{OsuReader, RawMap};
use crate::pp_engine::{
    build_map_info, mods_to_string, parse_osu_meta, OsuMeta, PpEngine,
};
use base64::Engine;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, Manager, State};

fn default_true() -> bool {
    true
}

impl Default for Prefs {
    fn default() -> Self {
        Self {
            uid: None,
            name: None,
            discord_enabled: true,
            suppress_osu_rp: true,
            discord_app_id: None,
            osu_rp_prev: None,
            tablet_area: None,
        }
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Prefs {
    #[serde(default)]
    pub uid: Option<u32>,
    #[serde(default)]
    pub name: Option<String>,
    #[serde(default = "default_true")]
    pub discord_enabled: bool,
    #[serde(default = "default_true")]
    pub suppress_osu_rp: bool,
    #[serde(default)]
    pub discord_app_id: Option<String>,
    /// Previous value of `DiscordRichPresence` in osu!'s user config (to restore it).
    #[serde(default)]
    pub osu_rp_prev: Option<u32>,
    /// Current tablet area in millimetres (manual or auto-detected).
    #[serde(default)]
    pub tablet_area: Option<crate::model::TabletAreaPrefs>,
}

pub struct AppState {
    pub songs_dir: Mutex<PathBuf>,
    pub demo_mode: AtomicBool,
    pub edit_mode: AtomicBool,
    pub prefs: Mutex<Prefs>,
    pub prefs_path: Mutex<PathBuf>,
    /// Widget layout/profiles JSON persisted in the app config dir so updates
    /// that wipe WebView localStorage do not reset widget positions.
    pub layout_path: PathBuf,
    pub avatar: Mutex<Option<(u32, String)>>,
    /// UID resolved from the local osu! username (when no UID is configured).
    pub auto_uid: Mutex<Option<(String, u32)>>,
    pub latest: Mutex<Arc<Snapshot>>,
    pub diag: Mutex<Diag>,
    pub media: Mutex<HashMap<String, MapMedia>>,
    /// key -> audio file path of the beatmap (for the island visualizer).
    pub audio_paths: Mutex<HashMap<String, PathBuf>>,
    /// key -> base64 data URL of the beatmap audio.
    pub audio_cache: Mutex<HashMap<String, String>>,
    pub pp: Mutex<PpEngine>,
    pub demo: Mutex<Option<Demo>>,
    pub input: Arc<IslandController>,
    pub oauth: Mutex<crate::osu_api::OAuthData>,
    pub oauth_path: PathBuf,
    /// osu! website session cookie (`osu_session`) used by the in-island chat.
    pub chat_cookie: Mutex<Option<String>>,
    pub chat_cookie_path: PathBuf,
    /// Live human-error analyzer session (live gameplay only; read-only).
    pub analyzer: Mutex<crate::analyzer::live::AnalyzerSession>,
    /// Persisted per-map analyzer sessions (historically archived live maps).
    pub history: Mutex<crate::analyzer::history::AnalyzerHistory>,
    pub history_path: PathBuf,
    /// Aggregate tablet advice over all sessions, cached for the live loop.
    pub advice_cache: Mutex<crate::analyzer::live::AdviceCache>,
    /// Replay analysis shown instead of the live session until dismissed.
    pub replay_view: Mutex<Option<crate::model::AnalyzerReport>>,
}

impl AppState {
    pub fn new(input: Arc<IslandController>, config_dir: &Path, songs_dir: PathBuf) -> Self {
        let prefs_path = config_dir.join("settings.json");
        let prefs: Prefs = fs::read_to_string(&prefs_path)
            .ok()
            .and_then(|s| serde_json::from_str(&s).ok())
            .unwrap_or(Prefs {
                discord_enabled: true,
                suppress_osu_rp: true,
                ..Default::default()
            });
        let oauth_path = config_dir.join("oauth.json");
        let oauth = crate::osu_api::load_oauth(&oauth_path);
        let chat_cookie_path = config_dir.join("chat.dat");
        let history_path = config_dir.join("analyzer_history.json");
        let history = crate::analyzer::history::AnalyzerHistory::load(&history_path);
        let chat_cookie = fs::read_to_string(&chat_cookie_path)
            .ok()
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty());
        AppState {
            songs_dir: Mutex::new(songs_dir),
            demo_mode: AtomicBool::new(
                std::env::var("OSU_OVERLAY_DEMO")
                    .map(|v| v == "1" || v.eq_ignore_ascii_case("true"))
                    .unwrap_or(false),
            ),
            edit_mode: AtomicBool::new(false),
            prefs: Mutex::new(prefs),
            prefs_path: Mutex::new(prefs_path),
            layout_path: config_dir.join("layout.json"),
            avatar: Mutex::new(None),
            auto_uid: Mutex::new(None),
            latest: Mutex::new(Arc::new(Snapshot::default())),
            diag: Mutex::new(Diag::default()),
            media: Mutex::new(HashMap::new()),
            audio_paths: Mutex::new(HashMap::new()),
            audio_cache: Mutex::new(HashMap::new()),
            pp: Mutex::new(PpEngine::default()),
            demo: Mutex::new(None),
            input,
            oauth: Mutex::new(oauth),
            oauth_path,
            chat_cookie: Mutex::new(chat_cookie),
            chat_cookie_path,
            analyzer: Mutex::new(crate::analyzer::live::AnalyzerSession::default()),
            history: Mutex::new(history),
            history_path,
            advice_cache: Mutex::new(crate::analyzer::live::AdviceCache::default()),
            replay_view: Mutex::new(None),
        }
    }

    pub fn save_prefs(&self) {
        // (layout is stored separately via load_layout/save_layout)
        let prefs = self.prefs.lock().map(|p| p.clone()).unwrap_or_default();
        if let Ok(path) = self.prefs_path.lock().map(|p| p.clone()) {
            if let Some(parent) = path.parent() {
                let _ = fs::create_dir_all(parent);
            }
            if let Ok(s) = serde_json::to_string_pretty(&prefs) {
                let _ = fs::write(path, s);
            }
        }
    }
}

/// Reads persisted widget layout/profiles JSON from the app config dir.
#[tauri::command]
pub fn load_layout(state: State<'_, AppState>) -> Option<String> {
    let text = fs::read_to_string(&state.layout_path).ok()?;
    if text.trim().is_empty() {
        None
    } else {
        Some(text)
    }
}

/// Persists widget layout/profiles JSON atomically in the app config dir.
#[tauri::command]
pub fn save_layout(state: State<'_, AppState>, data: String) -> Result<(), String> {
    if data.len() > 4 * 1024 * 1024 {
        return Err("too_large".into());
    }
    let v: serde_json::Value =
        serde_json::from_str(&data).map_err(|_| "invalid_json".to_string())?;
    let path = &state.layout_path;
    if let Some(parent) = path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    let bytes = serde_json::to_vec(&v).map_err(|e| e.to_string())?;
    let tmp = path.with_extension("json.tmp");
    if fs::write(&tmp, &bytes).is_ok() && fs::rename(&tmp, path).is_ok() {
        return Ok(());
    }
    let _ = fs::remove_file(&tmp);
    fs::write(path, &bytes).map_err(|e| e.to_string())
}

/// Cached osu! install directory (once found it never changes during a session).
static OSU_DIR_CACHE: std::sync::OnceLock<PathBuf> = std::sync::OnceLock::new();

/// Discovers the osu! install directory (registry first, then common paths).
pub fn discover_osu_dir() -> Option<PathBuf> {
    if let Some(dir) = OSU_DIR_CACHE.get() {
        return Some(dir.clone());
    }
    let found = discover_osu_dir_uncached();
    if let Some(dir) = &found {
        let _ = OSU_DIR_CACHE.set(dir.clone());
    }
    found
}

fn discover_osu_dir_uncached() -> Option<PathBuf> {
    if let Ok(dir) = std::env::var("OSU_DIR") {
        let p = PathBuf::from(dir);
        if p.join("osu!.exe").exists() {
            return Some(p);
        }
    }
    // HKCR\osu\shell\open\command -> "H:\osu!\osu!.exe" "%1".
    // CREATE_NO_WINDOW is essential: without it every `reg` call flashes a console
    // window that steals focus and makes the overlay blink.
    let mut reg = std::process::Command::new("reg");
    reg.args(["query", r"HKCR\osu\shell\open\command", "/ve"]);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        reg.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    }
    if let Ok(out) = reg.output() {
        let text = String::from_utf8_lossy(&out.stdout);
        if let Some(start) = text.find('"') {
            let rest = &text[start + 1..];
            if let Some(end) = rest.find('"') {
                let exe = PathBuf::from(&rest[..end]);
                if exe.exists() {
                    if let Some(dir) = exe.parent() {
                        return Some(dir.to_path_buf());
                    }
                }
            }
        }
    }
    let mut candidates: Vec<PathBuf> = Vec::new();
    for p in [r"H:\osu!", r"C:\osu!", r"D:\osu!", r"E:\osu!"] {
        candidates.push(PathBuf::from(p));
    }
    if let Ok(local) = std::env::var("LOCALAPPDATA") {
        candidates.push(PathBuf::from(local).join("osu!"));
    }
    for c in candidates {
        if c.join("osu!.exe").exists() || c.join("Songs").is_dir() {
            return Some(c);
        }
    }
    None
}

pub fn songs_dir_for(osu_dir: &Path) -> PathBuf {
    let songs = osu_dir.join("Songs");
    if songs.is_dir() {
        songs
    } else {
        osu_dir.to_path_buf()
    }
}

fn mime_for(bytes: &[u8]) -> Option<&'static str> {
    if bytes.len() >= 8 && bytes[..8] == [0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A] {
        Some("image/png")
    } else if bytes.len() >= 3 && bytes[0] == 0xFF && bytes[1] == 0xD8 && bytes[2] == 0xFF {
        Some("image/jpeg")
    } else if bytes.len() >= 12 && &bytes[..4] == b"RIFF" && &bytes[8..12] == b"WEBP" {
        Some("image/webp")
    } else if bytes.len() >= 6 && (&bytes[..6] == b"GIF87a" || &bytes[..6] == b"GIF89a") {
        Some("image/gif")
    } else {
        None
    }
}

fn encode_image_data(bytes: &[u8]) -> Option<String> {
    let mime = mime_for(bytes)?;
    Some(format!(
        "data:{mime};base64,{}",
        base64::engine::general_purpose::STANDARD.encode(bytes)
    ))
}

fn avatar_path(config_dir: &Path, uid: u32) -> PathBuf {
    config_dir.join("avatars").join(format!("{uid}.img"))
}

/// Reads the saved osu! username from `osu!.<user>.cfg` / `osu!.<name>.cfg`.
pub fn read_osu_username(osu_dir: &Path) -> Option<String> {
    let mut candidates: Vec<PathBuf> = Vec::new();
    if let Ok(user) = std::env::var("USERNAME") {
        candidates.push(osu_dir.join(format!("osu!.{user}.cfg")));
    }
    if let Ok(rd) = fs::read_dir(osu_dir) {
        for e in rd.flatten() {
            let n = e.file_name().to_string_lossy().to_string();
            if n.starts_with("osu!.") && n.ends_with(".cfg") {
                candidates.push(e.path());
            }
        }
    }
    candidates.push(osu_dir.join("osu!.cfg"));
    for p in candidates {
        let Ok(text) = fs::read_to_string(&p) else {
            continue;
        };
        for line in text.lines() {
            let line = line.trim().trim_start_matches('\u{feff}');
            let Some((key, value)) = line.split_once('=') else {
                continue;
            };
            if key.trim().eq_ignore_ascii_case("Username") {
                let v = value.trim();
                if !v.is_empty() && !v.eq_ignore_ascii_case("null") {
                    return Some(v.to_string());
                }
            }
        }
    }
    None
}

/// Resolves an osu! user id from a username using the site's `/u/{name}` redirect.
fn resolve_uid_by_name(name: &str) -> Option<u32> {
    let encoded: String = name
        .trim()
        .bytes()
        .map(|b| {
            if b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_' | b'.' | b'~') {
                (b as char).to_string()
            } else {
                format!("%{b:02X}")
            }
        })
        .collect();
    let url = format!("https://osu.ppy.sh/u/{encoded}");
    let connector = ureq::native_tls::TlsConnector::new().ok()?;
    let agent = ureq::builder()
        .tls_connector(std::sync::Arc::new(connector))
        .timeout(Duration::from_secs(8))
        .build();
    let resp = agent.get(&url).call().ok()?;
    let final_url = resp.get_url().to_string();
    let idx = final_url.find("/users/")?;
    let tail = &final_url[idx + "/users/".len()..];
    let digits: String = tail.chars().take_while(|c| c.is_ascii_digit()).collect();
    digits.parse::<u32>().ok().filter(|&v| v > 0)
}

fn auto_uid_for(state: &AppState, prefs: &Prefs, name: &str) -> Option<u32> {
    if prefs.uid.is_some() {
        return None;
    }
    state
        .auto_uid
        .lock()
        .ok()
        .and_then(|g| g.as_ref().filter(|(n, _)| n == name).map(|(_, u)| *u))
}

/// Ensures the local osu! username has been resolved into a UID (once per name).
pub fn ensure_auto_uid(app: &AppHandle, state: &AppState, name: &str, configured_uid: Option<u32>) -> Option<u32> {
    if configured_uid.is_some() {
        return None;
    }
    if let Some(uid) = auto_uid_for(state, &Prefs { uid: None, name: None, ..Default::default() }, name) {
        return Some(uid);
    }
    let already = state
        .auto_uid
        .lock()
        .ok()
        .and_then(|g| g.as_ref().map(|(n, _)| n == name))
        .unwrap_or(false);
    if already {
        return None;
    }
    state
        .auto_uid
        .lock()
        .ok()
        .map(|mut g| *g = Some((name.to_string(), 0)));
    let app2 = app.clone();
    let name2 = name.to_string();
    std::thread::spawn(move || {
        let Some(uid) = resolve_uid_by_name(&name2) else {
            // Allow a retry on a later attach.
            let state = app2.state::<AppState>();
            if let Ok(mut g) = state.auto_uid.lock() {
                if g.as_ref().map(|(n, u)| n == &name2 && *u == 0).unwrap_or(false) {
                    *g = None;
                }
            };
            return;
        };
        {
            let state = app2.state::<AppState>();
            if let Ok(mut g) = state.auto_uid.lock() {
                *g = Some((name2.clone(), uid));
            };
        }
        start_avatar_fetch(app2, uid);
    });
    None
}

fn fetch_avatar(config_dir: &Path, uid: u32) -> Option<Vec<u8>> {
    let path = avatar_path(config_dir, uid);
    if let Ok(bytes) = fs::read(&path) {
        if !bytes.is_empty() && mime_for(&bytes).is_some() {
            return Some(bytes);
        }
    }
    let url = format!("https://a.ppy.sh/{uid}");
    // ureq's shortcut calls only use rustls; native-tls (schannel) must be wired
    // into an Agent explicitly. This keeps the build free of ring/nasm deps.
    let connector = ureq::native_tls::TlsConnector::new().ok()?;
    let agent = ureq::builder()
        .tls_connector(std::sync::Arc::new(connector))
        .timeout(Duration::from_secs(8))
        .build();
    let resp = agent.get(&url).call().ok()?;
    let mut bytes: Vec<u8> = Vec::new();
    use std::io::Read;
    resp.into_reader()
        .take(3 * 1024 * 1024)
        .read_to_end(&mut bytes)
        .ok()?;
    if bytes.is_empty() || mime_for(&bytes).is_none() {
        return None;
    }
    if let Some(parent) = path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    let _ = fs::write(&path, &bytes);
    Some(bytes)
}

/// Loads (or downloads) an avatar and stores it in AppState, emitting an `avatar` event.
pub fn start_avatar_fetch(app: AppHandle, uid: u32) {
    std::thread::spawn(move || {
        let app2 = app.clone();
        let config_dir = {
            let state = app2.state::<AppState>();
            state
                .prefs_path
                .lock()
                .ok()
                .and_then(|p| p.parent().map(|d| d.to_path_buf()))
                .unwrap_or_default()
        };
        let Some(bytes) = fetch_avatar(&config_dir, uid) else {
            return;
        };
        let Some(data) = encode_image_data(&bytes) else {
            return;
        };
        {
            let state = app.state::<AppState>();
            if let Ok(mut av) = state.avatar.lock() {
                *av = Some((uid, data.clone()));
            };
        }
        let _ = app.emit("avatar", serde_json::json!({ "uid": uid }));
    });
}

fn calc_accuracy(h: &Hits) -> f64 {
    let total = h.n300 + h.n100 + h.n50 + h.miss;
    if total == 0 {
        return 100.0;
    }
    (h.n300 as f64 * 300.0 + h.n100 as f64 * 100.0 + h.n50 as f64 * 50.0)
        / (total as f64 * 300.0)
        * 100.0
}

fn calc_ur(errors: &[i32]) -> f64 {
    if errors.is_empty() {
        return 0.0;
    }
    let n = errors.len() as f64;
    let mean = errors.iter().map(|&e| e as f64).sum::<f64>() / n;
    let var = errors
        .iter()
        .map(|&e| {
            let d = e as f64 - mean;
            d * d
        })
        .sum::<f64>()
        / n;
    let ur = var.sqrt() * 10.0;
    (ur * 100.0).round() / 100.0
}

fn calc_grade(h: &Hits, acc: f64) -> String {
    let total = h.n300 + h.n100 + h.n50 + h.miss;
    if total == 0 {
        return "-".into();
    }
    if h.n100 == 0 && h.n50 == 0 && h.miss == 0 {
        "SS".into()
    } else if acc >= 95.0 || (acc >= 93.0 && h.miss == 0) {
        "S".into()
    } else if acc >= 90.0 {
        "A".into()
    } else if acc >= 80.0 {
        "B".into()
    } else if acc >= 70.0 {
        "C".into()
    } else {
        "D".into()
    }
}

fn prepare_map(
    raw: &RawMap,
    songs_dir: &Path,
    mods: u32,
    pp: &mut PpEngine,
    state: &AppState,
    meta_cache: &mut HashMap<String, (OsuMeta, PathBuf)>,
    info_cache: &mut Option<(String, MapInfo)>,
) -> Option<(MapInfo, Palette)> {
    let key = format!("{}|{}", raw.folder, raw.osu_file);
    if !meta_cache.contains_key(&key) {
        let path = songs_dir.join(&raw.folder).join(&raw.osu_file);
        let meta = parse_osu_meta(&path)?;
        if meta_cache.len() > 64 {
            meta_cache.clear();
        }
        meta_cache.insert(key.clone(), (meta, path));
    }
    let (meta, path) = meta_cache.get(&key)?.clone();
    // Remember the beatmap's audio file for the island visualizer.
    let audio_name = if !meta.audio_file.is_empty() {
        meta.audio_file.clone()
    } else if !raw.audio_file.is_empty() {
        raw.audio_file.clone()
    } else {
        String::new()
    };
    if !audio_name.is_empty() {
        let audio_path = songs_dir
            .join(&raw.folder)
            .join(audio_name.trim().replace('\\', "/"));
        if audio_path.is_file() {
            if let Ok(mut paths) = state.audio_paths.lock() {
                if paths.len() > 128 {
                    paths.clear();
                }
                paths.insert(key.clone(), audio_path);
            }
        }
    }
    // osu!standard only.
    if meta.mode != 0 {
        return None;
    }
    let sig = format!("{key}|{mods}");
    let needs_rebuild = info_cache
        .as_ref()
        .map(|(s, _)| s != &sig)
        .unwrap_or(true);
    if needs_rebuild {
        let (stars, max_combo) = pp
            .prepare(&path, &key, mods)
            .unwrap_or((0.0, meta_objects_guess(&meta)));
        // Ensure media is loaded/cached for the current map.
        let media = {
            let mut cache = state.media.lock().ok()?;
            let bg_hint = if !raw.bg_file.is_empty() {
                raw.bg_file.clone()
            } else {
                meta.bg_file.clone()
            };
            crate::theme::media_for(songs_dir, &key, &raw.folder, &bg_hint, &mut cache)
        };
        let has_bg = media.as_ref().map(|m| m.bg_data.is_some()).unwrap_or(false);
        let preview_pp = pp.preview_pp().unwrap_or(0.0);
        let mut info = build_map_info(
            &key,
            &raw.folder,
            &raw.osu_file,
            &meta,
            raw,
            stars,
            max_combo,
            mods,
            has_bg,
        );
        info.preview_pp = preview_pp;
        *info_cache = Some((sig, info));
    }
    let (_, info) = info_cache.as_ref()?;
    let palette = state
        .media
        .lock()
        .ok()
        .and_then(|c| c.get(&key).map(|m| m.palette.clone()))
        .unwrap_or_default();
    Some((info.clone(), palette))
}

fn meta_objects_guess(meta: &OsuMeta) -> u32 {
    // Used only if rosu-pp fails to compute difficulty attributes.
    ((meta.length_ms.max(1000) as f64 / 1000.0) * 4.0) as u32
}

struct LoopCaches {
    reader: Option<OsuReader>,
    last_attach: Option<Instant>,
    last_proc_check: Instant,
    attach_error: Option<Diag>,
    meta_cache: HashMap<String, (OsuMeta, PathBuf)>,
    info_cache: Option<(String, MapInfo)>,
    palette: Palette,
    last_play_sig: String,
    last_time_ms: i64,
    last_score: i64,
    last_active: bool,
    last_retries: i32,
    last_player_name: String,
    cfg_name: Option<String>,
    demo_songs_dir: Option<PathBuf>,
    pp_info: Option<crate::model::PpInfo>,
    last_pp_calc: Instant,
    last_pp_inputs: (u32, u32, u32, u32, u32),
    last_diag: Instant,
    tick: u64,
}

impl LoopCaches {
    fn new() -> Self {
        let past = Instant::now() - Duration::from_secs(30);
        LoopCaches {
            reader: None,
            last_attach: None,
            last_proc_check: past,
            attach_error: None,
            meta_cache: HashMap::new(),
            info_cache: None,
            palette: Palette::default(),
            last_play_sig: String::new(),
            last_time_ms: 0,
            last_score: 0,
            last_active: false,
            last_retries: i32::MIN,
            last_player_name: String::new(),
            cfg_name: None,
            demo_songs_dir: None,
            pp_info: None,
            last_pp_calc: past,
            last_pp_inputs: (0, 0, 0, 0, 0),
            last_diag: past,
            tick: 0,
        }
    }
}

fn reset_play_cache(c: &mut LoopCaches, pp: &mut PpEngine) {
    pp.reset_session();
    c.pp_info = None;
    c.last_pp_calc = Instant::now() - Duration::from_secs(30);
    c.last_pp_inputs = (0, 0, 0, 0, 0);
}

fn publish_diag(app: &AppHandle, state: &AppState, d: Diag) {
    *state.diag.lock().unwrap_or_else(|e| e.into_inner()) = d.clone();
    let _ = app.emit("diag", &d);
}

pub fn spawn_state_loop(app: AppHandle) {
    std::thread::Builder::new()
        .name("osu-state".into())
        .spawn(move || {
            let state = app.state::<AppState>();
            let mut c = LoopCaches::new();

            // Initial avatar (user uid if configured, otherwise peppy for demo mode).
            let av_uid = {
                let prefs = state.prefs.lock().ok().map(|p| p.clone()).unwrap_or_default();
                let auto = state
                    .auto_uid
                    .lock()
                    .ok()
                    .and_then(|g| g.as_ref().map(|(_, u)| *u))
                    .filter(|&u| u > 0);
                prefs.uid.or(auto).or(Some(2))
            };
            if let Some(uid) = av_uid {
                if let Ok(mut av) = state.avatar.lock() {
                    let cached = avatar_path(
                        state
                            .prefs_path
                            .lock()
                            .ok()
                            .and_then(|p| p.parent().map(|d| d.to_path_buf()))
                            .unwrap_or_default()
                            .as_path(),
                        uid,
                    );
                    if let Ok(bytes) = fs::read(&cached) {
                        if let Some(d) = encode_image_data(&bytes) {
                            *av = Some((uid, d));
                        }
                    }
                }
                let app2 = app.clone();
                let has = state
                    .avatar
                    .lock()
                    .ok()
                    .map(|a| a.is_some())
                    .unwrap_or(false);
                if !has {
                    start_avatar_fetch(app2, uid);
                }
            }

            let mut last_emitted: Option<Snapshot> = None;

            loop {
                let started = Instant::now();
                c.tick += 1;
                let demo_on = state.demo_mode.load(Ordering::Relaxed);
                let edit = state.edit_mode.load(Ordering::Relaxed);
                let prefs = state.prefs.lock().map(|p| p.clone()).unwrap_or_default();

                let mut snap = Snapshot::default();
                snap.demo = demo_on;
                snap.edit_mode = edit;
                snap.palette = c.palette.clone();

                if demo_on {
                    let songs_dir = {
                        let mut sd = state.songs_dir.lock().unwrap_or_else(|e| e.into_inner());
                        if !sd.join("").exists() || !sd.is_dir() {
                            if let Some(dir) = discover_osu_dir() {
                                *sd = songs_dir_for(&dir);
                            }
                        }
                        sd.clone()
                    };
                    if c.cfg_name.is_none() {
                        if let Some(dir) = discover_osu_dir() {
                            if let Some(n) = read_osu_username(&dir) {
                                ensure_auto_uid(&app, &state, &n, prefs.uid);
                                c.cfg_name = Some(n);
                            }
                        }
                    }
                    if c.demo_songs_dir.as_deref() != Some(songs_dir.as_path()) {
                        c.demo_songs_dir = Some(songs_dir.clone());
                        c.meta_cache.clear();
                        c.info_cache = None;
                        *state.demo.lock().unwrap_or_else(|e| e.into_inner()) = None;
                    }
                    let mut demo_guard = state.demo.lock().unwrap_or_else(|e| e.into_inner());
                    if demo_guard.is_none() {
                        *demo_guard = Some(Demo::new(&songs_dir));
                    }
                    let frame = demo_guard.as_mut().and_then(|d| d.tick());
                    drop(demo_guard);

                    if let Some(f) = frame {
                        let raw = f.map.raw_map();
                        let mut pp = state.pp.lock().unwrap_or_else(|e| e.into_inner());
                        if let Some((info, palette)) = prepare_map(
                            &raw,
                            &songs_dir,
                            f.mods,
                            &mut pp,
                            &state,
                            &mut c.meta_cache,
                            &mut c.info_cache,
                        ) {
                            c.palette = palette;
                            snap.palette = c.palette.clone();
                            snap.game_state = "playing".into();
                            snap.map = Some(info);
                            let hits = f.hits.clone();
                            let total = hits.n300 + hits.n100 + hits.n50 + hits.miss;
                            let errors_i: Vec<i32> = f.errors.iter().map(|&e| e as i32).collect();
                            let last10: Vec<i32> = errors_i.iter().rev().take(10).copied().collect();
                            let play_sig = format!("{}|{}|{}", raw.folder, raw.osu_file, f.mods);
                            let restarted = c.last_play_sig != play_sig
                                || f.time_ms + 2000 < c.last_time_ms
                                || f.score + 1000 < c.last_score
                                || !c.last_active;
                            if restarted {
                                reset_play_cache(&mut c, &mut pp);
                                c.last_play_sig = play_sig;
                                c.last_pp_inputs =
                                    (u32::MAX, u32::MAX, u32::MAX, u32::MAX, u32::MAX);
                            }
                            let pp_inputs = (hits.n300, hits.n100, hits.n50, hits.miss, f.combo);
                            if total > 0
                                && pp_inputs != c.last_pp_inputs
                                && c.last_pp_calc.elapsed() >= Duration::from_millis(60)
                            {
                                c.pp_info = pp.live_pp(
                                    f.mods,
                                    &hits,
                                    f.combo,
                                    f.score.max(0).min(u32::MAX as i64) as u32,
                                );
                                c.last_pp_calc = Instant::now();
                                c.last_pp_inputs = pp_inputs;
                            }
                            let accuracy = f.accuracy.clamp(0.0, 100.0);
                            snap.gameplay = Gameplay {
                                active: f.active,
                                paused: false,
                                score: f.score,
                                accuracy,
                                combo: f.combo,
                                max_combo: f.max_combo,
                                hp: f.hp,
                                hits: hits.clone(),
                                time_ms: f.time_ms,
                                progress: (f.time_ms.max(0) as f64
                                    / f.map.meta.length_ms.max(1) as f64)
                                    .clamp(0.0, 1.0),
                                hit_errors: f.errors.clone(),
                                ur: calc_ur(&last10),
                                pp: c.pp_info.clone(),
                                grade: calc_grade(&hits, accuracy),
                            };
                            snap.analyzer = crate::analyzer::live::demo_for(&state, c.tick);
                            c.last_time_ms = f.time_ms;
                            c.last_score = f.score;
                            c.last_active = f.active;
                        } else {
                            snap.map = None;
                            snap.game_state = "demo".into();
                        }
                    } else {
                        snap.map = None;
                        snap.game_state = "demo".into();
                    }
                    let name = prefs
                        .name
                        .clone()
                        .or_else(|| c.cfg_name.clone())
                        .unwrap_or_else(|| "vibecoddd".into());
                    let want = prefs.uid.or_else(|| {
                        state
                            .auto_uid
                            .lock()
                            .ok()
                            .and_then(|g| g.as_ref().map(|(_, u)| *u))
                            .filter(|&u| u > 0)
                    });
                    snap.connected = false;
                    snap.player = Player {
                        name,
                        uid: want.unwrap_or(2),
                    };
                    if c.last_diag.elapsed() >= Duration::from_millis(1000) {
                        c.last_diag = Instant::now();
                        publish_diag(
                            &app,
                            &state,
                            Diag {
                                process_found: false,
                                process_name: None,
                                pid: 0,
                                base: String::new(),
                                size: 0,
                                patterns: Vec::new(),
                                status_raw: None,
                                mode: None,
                                notes: vec![
                                    "Demo mode: synthetic osu!standard gameplay on real beatmaps".into(),
                                    "osu!.exe is not required while demo mode is on".into(),
                                    format!("Songs: {}", songs_dir.to_string_lossy()),
                                ],
                                osu_dir: Some(songs_dir.to_string_lossy().to_string()),
                                demo: true,
                            },
                        );
                    }
                } else {
                    c.last_active = false;

                    // Attach / re-attach to osu!.exe.
                    if c.reader.is_none() {
                        let can_try = c
                            .last_attach
                            .map(|t| t.elapsed() >= Duration::from_millis(1500))
                            .unwrap_or(true);
                        if can_try {
                            c.last_attach = Some(Instant::now());
                            match OsuReader::attach() {
                                Ok(r) => {
                                    if r.songs_dir.is_dir() {
                                        *state.songs_dir.lock().unwrap_or_else(|e| e.into_inner()) = r.songs_dir.clone();
                                    }
                                    let mut d = r.diag(None, None);
                                    d.notes.push(format!(
                                        "Songs directory: {}",
                                        r.songs_dir.to_string_lossy()
                                    ));
                                    c.attach_error = None;
                                    publish_diag(&app, &state, d);
                                    if let Some(n) = read_osu_username(&r.exe_dir()) {
                                        ensure_auto_uid(&app, &state, &n, prefs.uid);
                                        c.cfg_name = Some(n);
                                    }
                                    c.reader = Some(r);
                                    c.meta_cache.clear();
                                    c.info_cache = None;
                                    c.last_play_sig.clear();
                                }
                                Err(mut d) => {
                                    if let Some(dir) = discover_osu_dir() {
                                        d.osu_dir = Some(dir.to_string_lossy().to_string());
                                        let sd = songs_dir_for(&dir);
                                        if sd.is_dir() {
                                            *state.songs_dir.lock().unwrap_or_else(|e| e.into_inner()) = sd;
                                        }
                                    }
                                    d.demo = false;
                                    publish_diag(&app, &state, d.clone());
                                    c.attach_error = Some(d);
                                    c.last_diag = Instant::now();
                                }
                            }
                        }
                    } else if c.last_proc_check.elapsed() >= Duration::from_millis(1500) {
                        c.last_proc_check = Instant::now();
                        if crate::osu::process::Process::find("osu!.exe").is_none() {
                            c.reader = None;
                            c.last_attach = None;
                            c.info_cache = None;
                            c.attach_error = Some(Diag {
                                process_found: false,
                                notes: vec!["osu!.exe closed; waiting for the game".into()],
                                ..Default::default()
                            });
                        }
                    }

                    snap.connected = c.reader.is_some();
                    let reader_data = c.reader.as_ref().map(|r| {
                        let state = r.read_state();
                        // Timestamp taken right after the memory read so the
                        // analyzer can align the play clock with cursor samples.
                        let read_at = Instant::now();
                        (state, r.songs_dir.clone(), read_at)
                    });
                    if let Some((raw_state, songs_dir, read_at)) = reader_data {
                        snap.game_state = match raw_state.status {
                            0 => "menu",
                            1 => "select",
                            2 => "playing",
                            5 => "replay",
                            7 => "results",
                            _ => "other",
                        }
                        .into();

                        if let Some(raw_map) = &raw_state.map {
                            let mods = if raw_state.status == 2 {
                                raw_state.gameplay.as_ref().map(|g| g.mods).unwrap_or(0)
                            } else if raw_state.status == 7 {
                                raw_state.result.as_ref().map(|r| r.mods).unwrap_or(0)
                            } else {
                                // Song select / menu: mods chosen by the player (drop ScoreV2).
                                raw_state.menu_mods & !(1 << 29)
                            };
                            let mut pp = state.pp.lock().unwrap_or_else(|e| e.into_inner());
                            if let Some((info, palette)) = prepare_map(
                                raw_map,
                                &songs_dir,
                                mods,
                                &mut pp,
                                &state,
                                &mut c.meta_cache,
                                &mut c.info_cache,
                            ) {
                                c.palette = palette;
                                snap.palette = c.palette.clone();
                                snap.map = Some(info);
                            } else {
                                snap.map = None;
                                c.palette = Palette::default();
                                snap.palette = c.palette.clone();
                            }
                        } else {
                            snap.map = None;
                            c.palette = Palette::default();
                            snap.palette = c.palette.clone();
                        }

                        if raw_state.status == 2 && snap.map.is_some() {
                            if let Some(g) = &raw_state.gameplay {
                                // Only accept plausible standard-mode gameplay data.
                                let std_mode = g.mode >= 0 && g.mode <= 3;
                                if std_mode {
                                    let hits = Hits {
                                        n300: g.hit300.max(0) as u32,
                                        n100: g.hit100.max(0) as u32,
                                        n50: g.hit50.max(0) as u32,
                                        miss: g.hit_miss.max(0) as u32,
                                        slider_breaks: 0,
                                    };
                                    let combo = g.combo.max(0) as u32;
                                    let max_combo = g.max_combo.max(0) as u32;
                                    let total = hits.n300 + hits.n100 + hits.n50 + hits.miss;
                                    let calc_acc = calc_accuracy(&hits);
                                    let accuracy = if g.accuracy > 0.0 && g.accuracy <= 100.0 {
                                        g.accuracy
                                    } else {
                                        calc_acc
                                    };
                                    let errors_f: Vec<f32> = g
                                        .hit_errors
                                        .iter()
                                        .rev()
                                        .take(48)
                                        .rev()
                                        .map(|&e| e as f32)
                                        .collect();
                                    let last10: Vec<i32> =
                                        g.hit_errors.iter().rev().take(10).copied().collect();
                                    let ur = calc_ur(&last10);
                                    let key = snap
                                        .map
                                        .as_ref()
                                        .map(|m| m.key.clone())
                                        .unwrap_or_default();
                                    let mods = g.mods;
                                    if !g.player_name.is_empty() {
                                        c.last_player_name = g.player_name.clone();
                                    }
                                    let play_sig = format!("{key}|{mods}");
                                    let restarted = c.last_play_sig != play_sig
                                        || c.last_retries != g.retries
                                        || (g.score.max(0) as i64) < c.last_score
                                        || (raw_state.play_time as i64 + 2000 < c.last_time_ms && c.last_active);
                                    let mut pp = state.pp.lock().unwrap_or_else(|e| e.into_inner());
                                    if restarted {
                                        reset_play_cache(&mut c, &mut pp);
                                        c.last_play_sig = play_sig;
                                        c.last_retries = g.retries;
                                    }
                                    let pp_inputs =
                                        (hits.n300, hits.n100, hits.n50, hits.miss, combo);
                                    if total > 0
                                        && pp_inputs != c.last_pp_inputs
                                        && c.last_pp_calc.elapsed() >= Duration::from_millis(60)
                                    {
                                        c.pp_info = pp.live_pp(
                                            mods,
                                            &hits,
                                            combo,
                                            g.score.max(0) as u32,
                                        );
                                        c.last_pp_calc = Instant::now();
                                        c.last_pp_inputs = pp_inputs;
                                    }
                                    let length = snap
                                        .map
                                        .as_ref()
                                        .map(|m| m.length_ms.max(1))
                                        .unwrap_or(1);
                                    let progress = (raw_state.play_time.max(0) as f64 / length as f64)
                                        .clamp(0.0, 1.0);
                                    snap.gameplay = Gameplay {
                                        active: true,
                                        paused: false,
                                        score: g.score.max(0) as i64,
                                        accuracy: accuracy.clamp(0.0, 100.0),
                                        combo,
                                        max_combo,
                                        hp: (g.hp / 200.0).clamp(0.0, 1.0),
                                        hits: hits.clone(),
                                        time_ms: raw_state.play_time.max(0) as i64,
                                        progress,
                                        hit_errors: errors_f,
                                        ur,
                                        pp: c.pp_info.clone(),
                                        grade: calc_grade(&hits, accuracy),
                                    };
                                    c.last_time_ms = raw_state.play_time.max(0) as i64;
                                    c.last_score = g.score.max(0) as i64;
                                    c.last_active = true;
                                }
                            }
                        }

                        // Results / replay-info screen: detailed score stats + PP it earned.
                        if raw_state.status == 7 && snap.map.is_some() {
                            if let Some(r) = &raw_state.result {
                                if r.mode >= 0 && r.mode <= 3 {
                                    let hits = Hits {
                                        n300: r.hit300.max(0) as u32,
                                        n100: r.hit100.max(0) as u32,
                                        n50: r.hit50.max(0) as u32,
                                        miss: r.hit_miss.max(0) as u32,
                                        slider_breaks: 0,
                                    };
                                    let accuracy = calc_accuracy(&hits);
                                    let combo = r.max_combo.max(0) as u32;
                                    let score = r.score.max(0);
                                    let pp = state.pp.lock().unwrap_or_else(|e| e.into_inner()).result_pp(
                                        &hits,
                                        combo,
                                        score as u32,
                                    );
                                    let grade = calc_grade(&hits, accuracy);
                                    snap.result = Some(ResultInfo {
                                        score: score as i64,
                                        accuracy,
                                        combo,
                                        hits,
                                        pp,
                                        grade,
                                        mods: r.mods,
                                        mods_str: mods_to_string(r.mods),
                                    });
                                }
                            }
                        }
                        let name = if !c.last_player_name.is_empty() {
                            c.last_player_name.clone()
                        } else {
                            prefs
                                .name
                                .clone()
                                .or_else(|| c.cfg_name.clone())
                                .unwrap_or_else(|| "player".into())
                        };
                        let live_want = prefs.uid.or_else(|| {
                            state
                                .auto_uid
                                .lock()
                                .ok()
                                .and_then(|g| g.as_ref().map(|(_, u)| *u))
                                .filter(|&u| u > 0)
                        });
                        snap.player = Player {
                            name,
                            uid: live_want.unwrap_or(0),
                        };

                        let pid = c.reader.as_ref().map(|r| r.proc.pid).unwrap_or(0);
                        if raw_state.status == 2 && snap.map.is_some() {
                            if let (Some(g), Some(m)) =
                                (raw_state.gameplay.as_ref(), snap.map.as_ref())
                            {
                                let folder = m.folder.clone();
                                let osu_file = m.osu_file.clone();
                                let map_title = format!("{} - {} [{}]", m.artist, m.title, m.version);
                                let map_md5 = raw_state
                                    .map
                                    .as_ref()
                                    .map(|rm| rm.md5.clone())
                                    .unwrap_or_default();
                                let feed = crate::analyzer::live::Feed {
                                    playing: true,
                                    play_time: raw_state.play_time,
                                    audio_time: raw_state.audio_time,
                                    retries: g.retries,
                                    mods: g.mods,
                                    folder: &folder,
                                    osu_file: &osu_file,
                                    map_md5: &map_md5,
                                    map_title: &map_title,
                                    songs_dir: songs_dir.as_path(),
                                    hit_errors: &g.hit_errors,
                                    official: (g.hit300, g.hit100, g.hit50, g.hit_miss),
                                    now: read_at,
                                    pid,
                                };
                                snap.analyzer = crate::analyzer::live::feed(&state, &feed);
                            } else {
                                snap.analyzer = crate::analyzer::live::idle(&state);
                            }
                        } else {
                            snap.analyzer = crate::analyzer::live::idle(&state);
                        }

                        if c.last_diag.elapsed() >= Duration::from_millis(900) {
                            c.last_diag = Instant::now();
                            let mut d = match c.reader.as_ref() {
                                Some(reader) => reader.diag(
                                    raw_state.status.into(),
                                    raw_state.gameplay.as_ref().map(|g| g.mode),
                                ),
                                None => Diag::default(),
                            };
                            d.notes.retain(|s| !s.is_empty());
                            d.notes.push(format!("Songs dir: {}", songs_dir.to_string_lossy()));
                            d.notes.push("osu!standard only".into());
                            publish_diag(&app, &state, d);
                        }
                    } else {
                        snap.game_state = "offline".into();
                        let off_want = prefs.uid.or_else(|| {
                            state
                                .auto_uid
                                .lock()
                                .ok()
                                .and_then(|g| g.as_ref().map(|(_, u)| *u))
                                .filter(|&u| u > 0)
                        });
                        snap.player = Player {
                            name: prefs
                                .name
                                .clone()
                                .or_else(|| c.cfg_name.clone())
                                .unwrap_or_else(|| "player".into()),
                            uid: off_want.unwrap_or(0),
                        };
                        if c.last_diag.elapsed() >= Duration::from_millis(900) {
                            c.last_diag = Instant::now();
                            let mut d = c.attach_error.clone().unwrap_or_default();
                            d.demo = false;
                            if d.osu_dir.is_none() {
                                d.osu_dir = discover_osu_dir().map(|p| p.to_string_lossy().to_string());
                            }
                            publish_diag(&app, &state, d);
                        }
                    }
                }

                // Emit only when something actually changed. The tick counter is
                // stamped after the comparison, so an idle loop stays silent.
                let changed = match last_emitted.as_ref() {
                    Some(prev) => *prev != snap,
                    None => true,
                };
                let fast = snap.gameplay.active || (snap.demo && snap.game_state == "playing");
                let connected = snap.connected || snap.demo;
                if changed {
                    last_emitted = Some(snap.clone());
                    snap.tick = c.tick;
                    let arc = Arc::new(snap);
                    if let Ok(mut latest) = state.latest.lock() {
                        *latest = arc.clone();
                    }
                    let _ = app.emit("state", arc.as_ref());
                }

                // 30 Hz while playing, 5 Hz in menus / select / results, 2 Hz offline.
                let interval = if fast {
                    Duration::from_millis(33)
                } else if connected {
                    Duration::from_millis(200)
                } else {
                    Duration::from_millis(500)
                };
                let elapsed = started.elapsed();
                if let Some(rem) = interval.checked_sub(elapsed) {
                    std::thread::sleep(rem);
                }
            }
        })
        .ok();
}

pub fn apply_edit_mode(app: &AppHandle, enabled: bool) {
    let state = app.state::<AppState>();
    state.edit_mode.store(enabled, Ordering::SeqCst);
    state.input.set_edit_mode(enabled);
    state.input.set_interactive(false);
    if let Some(w) = app.get_webview_window("overlay") {
        let _ = w.set_ignore_cursor_events(!enabled);
        if enabled {
            let _ = w.show();
            let _ = w.set_focus();
        }
    }
    let _ = app.emit("edit-mode", enabled);
}

#[tauri::command]
pub fn set_overlay_interactive(on: bool, app: AppHandle) {
    let state = app.state::<AppState>();
    state.input.set_interactive(on);
    if let Some(w) = app.get_webview_window("overlay") {
        let _ = w.set_ignore_cursor_events(!on);
        if on {
            let _ = w.show();
            let _ = w.set_focus();
        }
    }
    if !on {
        let edit = state.edit_mode.load(Ordering::Relaxed);
        if !edit {
            focus_osu_window();
        }
    }
}

/// Brings the osu! window back to the foreground after the interactive island
/// panel (map search) captured mouse focus and is then closed.
pub fn focus_osu_window() {
    #[cfg(windows)]
    unsafe {
        use windows_sys::Win32::Foundation::{BOOL, HWND, LPARAM};
        use windows_sys::Win32::UI::WindowsAndMessaging::{
            EnumWindows, GetWindowTextLengthW, GetWindowTextW, GetWindowThreadProcessId,
            IsWindowVisible, SetForegroundWindow, ShowWindow, SW_RESTORE,
        };
        struct Ctx {
            pid: u32,
            hwnd: HWND,
        }
        unsafe extern "system" fn cb(hwnd: HWND, lparam: LPARAM) -> BOOL {
            let ctx = &mut *(lparam as *mut Ctx);
            if IsWindowVisible(hwnd) == 0 {
                return 1;
            }
            let mut pid = 0u32;
            GetWindowThreadProcessId(hwnd, &mut pid);
            if pid != ctx.pid {
                return 1;
            }
            let len = GetWindowTextLengthW(hwnd);
            if len <= 0 {
                return 1;
            }
            let mut buf = vec![0u16; len as usize + 1];
            let n = GetWindowTextW(hwnd, buf.as_mut_ptr(), buf.len() as i32);
            let title = String::from_utf16_lossy(&buf[..n.max(0) as usize]);
            if title.to_ascii_lowercase().contains("osu!") {
                ctx.hwnd = hwnd;
                return 0;
            }
            1
        }
        if let Some(pid) = crate::osu::process::find_pid("osu!.exe") {
            let mut ctx = Ctx {
                pid,
                hwnd: std::ptr::null_mut(),
            };
            EnumWindows(Some(cb), &mut ctx as *mut Ctx as LPARAM);
            if !ctx.hwnd.is_null() {
                let _ = ShowWindow(ctx.hwnd, SW_RESTORE);
                let _ = SetForegroundWindow(ctx.hwnd);
            }
        }
    }
}

pub fn set_demo_mode(app: &AppHandle, enabled: bool) {
    let state = app.state::<AppState>();
    state.demo_mode.store(enabled, Ordering::SeqCst);
    if enabled {
        *state.demo.lock().unwrap_or_else(|e| e.into_inner()) = None;
    }
    if let Ok(mut c) = state.diag.lock() {
        c.demo = enabled;
    };
}

// ---------------------------- Tauri commands ----------------------------

#[tauri::command]
pub fn get_snapshot(state: tauri::State<'_, AppState>) -> Snapshot {
    state
        .latest
        .lock()
        .map(|s| (**s).clone())
        .unwrap_or_default()
}

/// Returns the cached avatar data URL only when it belongs to `uid`; the
/// snapshot itself no longer carries the (large) base64 image.
#[tauri::command]
pub fn get_avatar(uid: u32, state: tauri::State<'_, AppState>) -> Option<String> {
    state
        .avatar
        .lock()
        .ok()
        .and_then(|a| a.as_ref().filter(|(u, _)| *u == uid).map(|(_, d)| d.clone()))
}

#[tauri::command]
pub fn get_diag(state: tauri::State<'_, AppState>) -> Diag {
    state.diag.lock().map(|d| d.clone()).unwrap_or_default()
}

#[tauri::command]
pub fn get_media(key: String, state: tauri::State<'_, AppState>) -> Option<MapMedia> {
    state.media.lock().ok()?.get(&key).cloned()
}

/// Returns the beatmap audio file as a `data:audio/...;base64,...` URL so the
/// frontend can analyse the real track for the Dynamic Island visualizer.
#[tauri::command]
pub fn get_audio(key: String, state: tauri::State<'_, AppState>) -> Option<String> {
    if let Some(cached) = state.audio_cache.lock().ok().and_then(|c| c.get(&key).cloned()) {
        return Some(cached);
    }
    let path = state.audio_paths.lock().ok()?.get(&key).cloned()?;
    let len = fs::metadata(&path).ok()?.len();
    if len == 0 || len > 40 * 1024 * 1024 {
        return None;
    }
    let bytes = fs::read(&path).ok()?;
    let ext = path
        .extension()
        .and_then(|e| e.to_str())
        .map(|e| e.to_ascii_lowercase())
        .unwrap_or_default();
    let mime = match ext.as_str() {
        "mp3" => "audio/mpeg",
        "ogg" | "oga" => "audio/ogg",
        "wav" => "audio/wav",
        "flac" => "audio/flac",
        "m4a" | "aac" | "mp4" => "audio/mp4",
        _ => return None,
    };
    let data = format!(
        "data:{mime};base64,{}",
        base64::engine::general_purpose::STANDARD.encode(&bytes)
    );
    if let Ok(mut cache) = state.audio_cache.lock() {
        if cache.len() >= 4 {
            cache.clear();
        }
        cache.insert(key, data.clone());
    }
    Some(data)
}

#[tauri::command]
pub fn set_island_rect(
    rect: crate::input::IslandRect,
    dpr: f64,
    app: AppHandle,
    state: tauri::State<'_, AppState>,
) {
    let dpr = if dpr.is_finite() && dpr > 0.1 { dpr } else { 1.0 };
    let offset = app
        .get_webview_window("overlay")
        .and_then(|w| w.inner_position().ok())
        .unwrap_or(tauri::PhysicalPosition::new(0, 0));
    state.input.set_rect(crate::input::IslandRect {
        x: offset.x as f64 + rect.x * dpr,
        y: offset.y as f64 + rect.y * dpr,
        w: rect.w * dpr,
        h: rect.h * dpr,
    });
}

#[tauri::command]
pub fn set_edit_mode(enabled: bool, app: AppHandle) {
    apply_edit_mode(&app, enabled);
}

#[tauri::command]
pub fn set_demo(enabled: bool, app: AppHandle) {
    set_demo_mode(&app, enabled);
}

#[tauri::command]
pub fn set_hold_ms(ms: u64, app: AppHandle) {
    let state = app.state::<AppState>();
    state.input.set_hold_ms(ms);
}

#[tauri::command]
pub fn set_uid(uid: Option<String>, app: AppHandle) -> Option<u32> {
    let state = app.state::<AppState>();
    let parsed: Option<u32> = uid
        .as_deref()
        .map(|s| s.trim())
        .filter(|s| !s.is_empty() && s.chars().all(|c| c.is_ascii_digit()))
        .and_then(|s| s.parse::<u32>().ok())
        .filter(|&v| v > 0);
    let changed = {
        let mut prefs = state.prefs.lock().unwrap_or_else(|e| e.into_inner());
        let changed = prefs.uid != parsed;
        if changed {
            prefs.uid = parsed;
            if let Ok(mut av) = state.avatar.lock() {
                *av = None;
            }
        }
        changed
    };
    state.save_prefs();
    if changed {
        let auto = state
            .auto_uid
            .lock()
            .ok()
            .and_then(|g| g.as_ref().map(|(_, u)| *u))
            .filter(|&u| u > 0);
        let demo = state.demo_mode.load(Ordering::Relaxed);
        // Demo mode falls back to peppy's avatar when no uid is configured.
        let target = parsed.or(auto).or(if demo { Some(2) } else { None });
        if let Some(uid) = target {
            start_avatar_fetch(app.clone(), uid);
        }
    }
    let _ = app.emit("prefs-changed", parsed);
    parsed
}

#[tauri::command]
pub fn set_name(name: Option<String>, app: AppHandle) {
    let state = app.state::<AppState>();
    {
        let mut prefs = state.prefs.lock().unwrap_or_else(|e| e.into_inner());
        prefs.name = name
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty());
    }
    state.save_prefs();
}

#[tauri::command]
pub fn reload_reader(app: AppHandle) {
    // Clearing the diagnostic hints the loop to reattach on the next tick; force it by
    // briefly toggling demo off.
    let _ = app.emit("reload-reader", ());
}

pub fn _mods_label(mods: u32) -> String {
    mods_to_string(mods)
}
