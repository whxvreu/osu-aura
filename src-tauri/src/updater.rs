use serde::Serialize;
use sha2::{Digest, Sha256};
use std::fs;
use std::io::{Read, Write};
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter};

const REPO: &str = "whxvreu/osu-aura";
const UA: &str = "osu-aura-updater";
const CHECK_INTERVAL: Duration = Duration::from_secs(6 * 3600);
const EXE_ASSET: &str = "osu-aura-overlay.exe";
const SHA_ASSET: &str = "osu-aura-overlay.exe.sha256";

static BUSY: AtomicBool = AtomicBool::new(false);

#[derive(Clone, Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct UpdateStatus {
    /// idle | checking | uptodate | downloading | installing | error
    pub phase: String,
    pub current: String,
    pub version: Option<String>,
    pub error: Option<String>,
    pub percent: Option<u32>,
}

impl Default for UpdateStatus {
    fn default() -> Self {
        Self {
            phase: "idle".into(),
            current: env!("CARGO_PKG_VERSION").to_string(),
            version: None,
            error: None,
            percent: None,
        }
    }
}

fn status_lock() -> &'static Mutex<UpdateStatus> {
    static L: OnceLock<Mutex<UpdateStatus>> = OnceLock::new();
    L.get_or_init(|| Mutex::new(UpdateStatus::default()))
}

fn set_status(app: &AppHandle, st: UpdateStatus, emit: bool) {
    if let Ok(mut g) = status_lock().lock() {
        *g = st.clone();
    }
    if emit {
        let _ = app.emit("update-status", &st);
    }
}

fn version_tuple(v: &str) -> (u32, u32, u32) {
    let cleaned = v.trim().trim_start_matches(['v', 'V']);
    let core = cleaned.split(['-', '+']).next().unwrap_or(cleaned);
    let mut it = core.split('.');
    let a = it.next().and_then(|s| s.parse().ok()).unwrap_or(0);
    let b = it.next().and_then(|s| s.parse().ok()).unwrap_or(0);
    let c = it.next().and_then(|s| s.parse().ok()).unwrap_or(0);
    (a, b, c)
}

fn agent() -> ureq::Agent {
    let connector = ureq::native_tls::TlsConnector::new().ok();
    let mut b = ureq::builder()
        .timeout(Duration::from_secs(30))
        .user_agent(UA);
    if let Some(c) = connector {
        b = b.tls_connector(std::sync::Arc::new(c));
    }
    b.build()
}

struct Release {
    version: String,
    exe_url: String,
    exe_size: Option<u64>,
    sha_url: Option<String>,
}

fn fetch_release() -> Result<Release, String> {
    let url = format!("https://api.github.com/repos/{REPO}/releases/latest");
    let resp = agent()
        .get(&url)
        .set("Accept", "application/vnd.github+json")
        .call()
        .map_err(|e| match e {
            ureq::Error::Status(404, _) => "Релизы ещё не опубликованы".to_string(),
            ureq::Error::Status(code, _) => format!("GitHub ответил HTTP {code}"),
            other => format!("Сеть: {other}"),
        })?;
    let mut text = String::new();
    resp.into_reader()
        .take(2 * 1024 * 1024)
        .read_to_string(&mut text)
        .map_err(|e| format!("Чтение ответа GitHub: {e}"))?;
    let v: serde_json::Value =
        serde_json::from_str(&text).map_err(|e| format!("Разбор ответа GitHub: {e}"))?;
    let tag = v
        .get("tag_name")
        .and_then(|t| t.as_str())
        .ok_or_else(|| "В релизе нет tag_name".to_string())?;
    let version = tag.trim_start_matches(['v', 'V']).to_string();
    let assets = v
        .get("assets")
        .and_then(|a| a.as_array())
        .cloned()
        .unwrap_or_default();
    let mut exe_url: Option<String> = None;
    let mut exe_size: Option<u64> = None;
    let mut sha_url: Option<String> = None;
    for a in &assets {
        let name = a.get("name").and_then(|n| n.as_str()).unwrap_or("");
        let dl = a.get("browser_download_url").and_then(|u| u.as_str());
        if name.eq_ignore_ascii_case(EXE_ASSET) {
            exe_url = dl.map(|s| s.to_string());
            exe_size = a.get("size").and_then(|s| s.as_u64());
        } else if name.eq_ignore_ascii_case(SHA_ASSET) {
            sha_url = dl.map(|s| s.to_string());
        }
    }
    let exe_url = exe_url.ok_or_else(|| format!("В релизе {tag} нет файла {EXE_ASSET}"))?;
    Ok(Release {
        version,
        exe_url,
        exe_size,
        sha_url,
    })
}

fn cleanup_old() {
    if let Ok(exe) = std::env::current_exe() {
        let Some(dir) = exe.parent() else {
            return;
        };
        let Some(base) = exe.file_name().and_then(|n| n.to_str()) else {
            return;
        };
        let prefix = format!("{base}.old-");
        if let Ok(rd) = fs::read_dir(dir) {
            for e in rd.flatten() {
                let name = e.file_name().to_string_lossy().to_string();
                if name.starts_with(&prefix) {
                    let _ = fs::remove_file(e.path());
                }
            }
        }
    }
}

fn download_exe(app: &AppHandle, rel: &Release, manual: bool) -> Result<PathBuf, String> {
    let dir = std::env::temp_dir().join("osu-aura-update");
    fs::create_dir_all(&dir).map_err(|e| format!("Папка обновления: {e}"))?;
    let dest = dir.join(format!("osu-aura-overlay-{}.exe", rel.version));
    let _ = fs::remove_file(&dest);

    let resp = agent()
        .get(&rel.exe_url)
        .set("Accept", "application/octet-stream")
        .call()
        .map_err(|e| format!("Скачивание обновления: {e}"))?;
    let total = resp
        .header("Content-Length")
        .and_then(|s| s.parse::<u64>().ok())
        .or(rel.exe_size);
    let mut reader = resp.into_reader();
    let mut file = fs::File::create(&dest).map_err(|e| format!("Файл обновления: {e}"))?;
    let mut hasher = Sha256::new();
    let mut buf = [0u8; 64 * 1024];
    let mut received: u64 = 0;
    let mut last_emit = Instant::now();
    let mut last_pct: u32 = 0;
    loop {
        let n = reader
            .read(&mut buf)
            .map_err(|e| format!("Чтение обновления: {e}"))?;
        if n == 0 {
            break;
        }
        file.write_all(&buf[..n])
            .map_err(|e| format!("Запись обновления: {e}"))?;
        hasher.update(&buf[..n]);
        received += n as u64;
        if let Some(t) = total.filter(|&t| t > 0) {
            let pct = ((received as f64 / t as f64) * 100.0).min(100.0) as u32;
            if pct != last_pct && last_emit.elapsed() >= Duration::from_millis(250) {
                last_pct = pct;
                last_emit = Instant::now();
                set_status(
                    app,
                    UpdateStatus {
                        phase: "downloading".into(),
                        version: Some(rel.version.clone()),
                        percent: Some(pct),
                        error: None,
                        ..Default::default()
                    },
                    true,
                );
            }
        }
    }
    drop(file);
    if let Some(t) = rel.exe_size {
        if t > 0 && received != t {
            let _ = fs::remove_file(&dest);
            return Err(format!("Размер обновления не совпал ({received} из {t})"));
        }
    }
    if received < 100_000 {
        let _ = fs::remove_file(&dest);
        return Err("Скачанный файл обновления слишком мал".into());
    }
    // Optional SHA-256 verification when the release provides a checksum file.
    if let Some(sha_url) = &rel.sha_url {
        if let Ok(resp) = agent().get(sha_url).call() {
            let mut text = String::new();
            if resp.into_reader().take(4096).read_to_string(&mut text).is_ok() {
                let expected = text
                    .split_whitespace()
                    .next()
                    .unwrap_or("")
                    .to_ascii_lowercase();
                if expected.len() == 64 {
                    let actual: String = hasher
                        .finalize()
                        .iter()
                        .map(|b| format!("{b:02x}"))
                        .collect();
                    if actual != expected {
                        let _ = fs::remove_file(&dest);
                        return Err("Контрольная сумма обновления не совпала".into());
                    }
                }
            }
        }
    }
    let _ = manual;
    Ok(dest)
}

fn install_and_restart(app: &AppHandle, downloaded: &PathBuf, version: &str) -> Result<(), String> {
    let exe = std::env::current_exe().map_err(|e| format!("Путь приложения: {e}"))?;
    let pid = std::process::id();
    let old = exe.with_file_name(format!(
        "{}.old-{pid}",
        exe.file_name().and_then(|n| n.to_str()).unwrap_or("osu-aura-overlay.exe")
    ));
    // A running exe can be renamed on Windows, which frees the original path.
    fs::rename(&exe, &old).map_err(|e| format!("Не удалось подготовить замену файла: {e}"))?;
    if let Err(e) = fs::copy(downloaded, &exe) {
        // Roll back so the app keeps working.
        let _ = fs::rename(&old, &exe);
        return Err(format!("Не удалось записать новую версию: {e}"));
    }
    let _ = fs::remove_file(downloaded);
    set_status(
        app,
        UpdateStatus {
            phase: "installing".into(),
            version: Some(version.to_string()),
            percent: Some(100),
            error: None,
            ..Default::default()
        },
        true,
    );
    std::thread::sleep(Duration::from_millis(350));
    let mut cmd = std::process::Command::new(&exe);
    if let Some(dir) = exe.parent() {
        cmd.current_dir(dir);
    }
    let _ = cmd.spawn();
    std::thread::sleep(Duration::from_millis(150));
    std::process::exit(0);
}

fn check_and_update(app: AppHandle, manual: bool) {
    if BUSY.swap(true, Ordering::SeqCst) {
        return;
    }
    let current = env!("CARGO_PKG_VERSION").to_string();
    set_status(
        &app,
        UpdateStatus {
            phase: "checking".into(),
            current: current.clone(),
            ..Default::default()
        },
        manual,
    );
    let result = (|| -> Result<(), String> {
        let rel = fetch_release()?;
        if version_tuple(&rel.version) <= version_tuple(&current) {
            set_status(
                &app,
                UpdateStatus {
                    phase: "uptodate".into(),
                    current: current.clone(),
                    version: Some(rel.version.clone()),
                    ..Default::default()
                },
                true,
            );
            return Ok(());
        }
        set_status(
            &app,
            UpdateStatus {
                phase: "downloading".into(),
                current: current.clone(),
                version: Some(rel.version.clone()),
                percent: Some(0),
                ..Default::default()
            },
            true,
        );
        let file = download_exe(&app, &rel, manual)?;
        install_and_restart(&app, &file, &rel.version)
    })();
    if let Err(e) = result {
        set_status(
            &app,
            UpdateStatus {
                phase: "error".into(),
                current,
                error: Some(e),
                ..Default::default()
            },
            true,
        );
    }
    BUSY.store(false, Ordering::SeqCst);
}

pub fn spawn(app: AppHandle) {
    if std::env::var("AURA_NO_UPDATE").map(|v| v == "1").unwrap_or(false) {
        return;
    }
    std::thread::Builder::new()
        .name("updater".into())
        .spawn(move || {
            cleanup_old();
            std::thread::sleep(Duration::from_secs(12));
            loop {
                check_and_update(app.clone(), false);
                std::thread::sleep(CHECK_INTERVAL);
            }
        })
        .ok();
}

#[tauri::command]
pub fn app_version() -> String {
    env!("CARGO_PKG_VERSION").to_string()
}

#[tauri::command]
pub fn update_status() -> UpdateStatus {
    status_lock()
        .lock()
        .map(|s| s.clone())
        .unwrap_or_default()
}

#[tauri::command]
pub fn check_update(app: AppHandle) {
    std::thread::spawn(move || check_and_update(app, true));
}
