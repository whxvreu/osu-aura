use crate::hub::AppState;
use crate::input::IslandRect;
use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::{Duration, Instant, SystemTime};
use tauri::webview::DownloadEvent;
use tauri::{
    AppHandle, Manager, PhysicalPosition, PhysicalSize, WebviewUrl, WebviewWindow,
    WebviewWindowBuilder,
};

const BROWSER_URL: &str = "https://osu.ppy.sh/beatmapsets";

static WATCHER_STARTED: AtomicBool = AtomicBool::new(false);
/// Paths already handed over to osu! (prevents double-imports).
static HANDLED: Mutex<Option<HashSet<PathBuf>>> = Mutex::new(None);
/// Paths seen with an incomplete size (waits for the file to settle).
static PENDING_SIZES: Mutex<Option<HashMap<PathBuf, u64>>> = Mutex::new(None);
/// When the current download started (set on DownloadEvent::Requested).
static DOWNLOAD_SINCE: Mutex<Option<(Instant, SystemTime)>> = Mutex::new(None);

pub fn downloads_dir() -> PathBuf {
    std::env::var_os("USERPROFILE")
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from("."))
        .join("Downloads")
}

fn launch_once(path: &Path) {
    let canonical = std::fs::canonicalize(path).unwrap_or_else(|_| path.to_path_buf());
    {
        let mut guard = HANDLED.lock().unwrap();
        let set = guard.get_or_insert_with(HashSet::new);
        if set.contains(&canonical) {
            return;
        }
        if set.len() > 64 {
            set.clear();
        }
        set.insert(canonical.clone());
    }
    open_with_osu(&canonical);
}

/// Opens a downloaded `.osz` in osu! (or via the system file association).
fn open_with_osu(path: &Path) {
    if !path.is_file() {
        return;
    }
    if let Some(dir) = crate::hub::discover_osu_dir() {
        let exe = dir.join("osu!.exe");
        if exe.is_file() {
            if std::process::Command::new(&exe).arg(path).spawn().is_ok() {
                return;
            }
        }
    }
    let _ = std::process::Command::new("cmd")
        .args(["/C", "start", "", &path.to_string_lossy()])
        .spawn();
}

fn scan_new_downloads() {
    let Some((since_instant, since_time)) = DOWNLOAD_SINCE.lock().unwrap().clone() else {
        // Also clean up stale markers after a while.
        return;
    };
    if since_instant.elapsed() > Duration::from_secs(900) {
        *DOWNLOAD_SINCE.lock().unwrap() = None;
        return;
    }
    let dir = downloads_dir();
    let Ok(rd) = std::fs::read_dir(&dir) else {
        return;
    };
    for entry in rd.flatten() {
        let p = entry.path();
        let is_osz = p
            .extension()
            .and_then(|e| e.to_str())
            .map(|e| e.eq_ignore_ascii_case("osz"))
            .unwrap_or(false);
        if !is_osz {
            continue;
        }
        let Ok(md) = entry.metadata() else { continue };
        if !md.is_file() || md.len() < 10_000 {
            continue;
        }
        let modified = md.modified().unwrap_or(SystemTime::UNIX_EPOCH);
        if modified + Duration::from_secs(3) < since_time {
            continue;
        }
        // Wait until the size is stable across two polls.
        let prev = PENDING_SIZES
            .lock()
            .unwrap()
            .get_or_insert_with(HashMap::new)
            .insert(p.clone(), md.len());
        match prev {
            Some(prev_len) if prev_len == md.len() => {
                PENDING_SIZES.lock().unwrap().as_mut().unwrap().remove(&p);
                launch_once(&p);
            }
            _ => {
                PENDING_SIZES
                    .lock()
                    .unwrap()
                    .get_or_insert_with(HashMap::new)
                    .insert(p, md.len());
            }
        }
    }
}

fn start_watcher(app: AppHandle) {
    if WATCHER_STARTED.swap(true, Ordering::SeqCst) {
        return;
    }
    std::thread::Builder::new()
        .name("aura-downloads".into())
        .spawn(move || loop {
            std::thread::sleep(Duration::from_millis(700));
            let open = app
                .try_state::<AppState>()
                .map(|s| s.input.is_browser_open())
                .unwrap_or(false);
            if open {
                scan_new_downloads();
            }
        })
        .ok();
}

#[cfg(windows)]
fn apply_rounded_corners(w: &WebviewWindow) {
    use windows_sys::Win32::Graphics::Dwm::{
        DwmSetWindowAttribute, DWMWA_WINDOW_CORNER_PREFERENCE, DWMWCP_ROUND,
    };
    if let Ok(hwnd) = w.hwnd() {
        let h = hwnd.0 as *mut core::ffi::c_void;
        let pref: i32 = DWMWCP_ROUND as i32;
        unsafe {
            DwmSetWindowAttribute(
                h,
                DWMWA_WINDOW_CORNER_PREFERENCE as u32,
                &pref as *const i32 as *const core::ffi::c_void,
                std::mem::size_of::<i32>() as u32,
            );
        }
    }
}

fn ensure_browser(app: &AppHandle) -> Option<WebviewWindow> {
    if let Some(w) = app.get_webview_window("browser") {
        start_watcher(app.clone());
        return Some(w);
    }
    let downloads = downloads_dir();
    let _ = std::fs::create_dir_all(&downloads);
    let url: tauri::Url = BROWSER_URL.parse().ok()?;
    let builder = WebviewWindowBuilder::new(app, "browser", WebviewUrl::External(url))
        .title("Aura Browser")
        .decorations(false)
        .resizable(false)
        .maximizable(false)
        .minimizable(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .shadow(false)
        .visible(false)
        .focused(false)
        .inner_size(736.0, 490.0)
        .on_download(move |_webview, event| {
            match event {
                DownloadEvent::Requested { url, destination } => {
                    let name = destination
                        .file_name()
                        .map(|n| n.to_os_string())
                        .or_else(|| {
                            url.path_segments()
                                .and_then(|mut s| s.next_back())
                                .filter(|s| !s.is_empty())
                                .map(|s| s.to_string().into())
                        });
                    if let Some(name) = name {
                        let path = downloads.join(&name);
                        *destination = path;
                    }
                    *DOWNLOAD_SINCE.lock().unwrap() = Some((Instant::now(), SystemTime::now()));
                    true
                }
                DownloadEvent::Finished { path, success, .. } => {
                    if success {
                        if let Some(p) = path {
                            launch_once(&p);
                        }
                    }
                    true
                }
                _ => true,
            }
        });
    match builder.build() {
        Ok(w) => {
            #[cfg(windows)]
            apply_rounded_corners(&w);
            start_watcher(app.clone());
            Some(w)
        }
        Err(_) => None,
    }
}

#[tauri::command]
pub async fn open_browser(app: AppHandle) {
    let state = app.state::<AppState>();
    state.input.set_browser_open(true);
    let brect = state.input.browser_rect();
    if let Some(w) = ensure_browser(&app) {
        if let Some(r) = brect {
            let _ = w.set_position(PhysicalPosition::new(r.x.round() as i32, r.y.round() as i32));
            let _ = w.set_size(PhysicalSize::new(r.w.round().max(100.0) as u32, r.h.round().max(100.0) as u32));
        }
        let _ = w.show();
        let _ = w.set_focus();
    }
    let _ = tauri::Emitter::emit(&app, "browser-opened", ());
}

#[tauri::command]
pub fn close_browser(app: AppHandle) {
    let state = app.state::<AppState>();
    state.input.set_browser_open(false);
    if let Some(w) = app.get_webview_window("browser") {
        let _ = w.hide();
    }
}

/// Positions the embedded browser window inside the expanded island.
/// `rect` is in CSS pixels relative to the overlay viewport.
#[tauri::command]
pub fn set_browser_rect(
    rect: IslandRect,
    dpr: f64,
    app: AppHandle,
    state: tauri::State<'_, AppState>,
) {
    let dpr = if dpr.is_finite() && dpr > 0.1 { dpr } else { 1.0 };
    let offset = app
        .get_webview_window("overlay")
        .and_then(|w| w.inner_position().ok())
        .unwrap_or(tauri::PhysicalPosition::new(0, 0));
    let phys = IslandRect {
        x: offset.x as f64 + rect.x * dpr,
        y: offset.y as f64 + rect.y * dpr,
        w: rect.w * dpr,
        h: rect.h * dpr,
    };
    state.input.set_browser_rect(phys);
    if let Some(w) = app.get_webview_window("browser") {
        let _ = w.set_position(PhysicalPosition::new(phys.x.round() as i32, phys.y.round() as i32));
        let _ = w.set_size(PhysicalSize::new(
            phys.w.round().max(100.0) as u32,
            phys.h.round().max(100.0) as u32,
        ));
    }
}
