use crate::hub;
use serde::Serialize;
use std::path::PathBuf;
use std::process::Command;
use tauri::{AppHandle, Emitter, Manager};

#[derive(Clone, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct LauncherInfo {
    pub osu_dir: Option<String>,
    pub osu_exe: Option<String>,
    pub running: bool,
    pub pid: Option<u32>,
    pub overlay_pinned: bool,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LaunchResult {
    pub launched: bool,
    pub already_running: bool,
    pub path: String,
}

fn osu_exe_in(dir: &std::path::Path) -> Option<PathBuf> {
    let exe = dir.join("osu!.exe");
    exe.is_file().then_some(exe)
}

fn osu_exe_path() -> Option<PathBuf> {
    hub::discover_osu_dir().and_then(|d| osu_exe_in(&d))
}

#[tauri::command]
pub fn get_launcher_info(state: tauri::State<'_, hub::AppState>) -> LauncherInfo {
    let dir = hub::discover_osu_dir();
    let exe = dir.as_deref().and_then(osu_exe_in);
    let pid = crate::osu::process::find_pid("osu!.exe");
    LauncherInfo {
        osu_dir: dir.map(|d| d.to_string_lossy().to_string()),
        osu_exe: exe.map(|p| p.to_string_lossy().to_string()),
        running: pid.is_some(),
        pid,
        overlay_pinned: state.input.is_pinned(),
    }
}

#[tauri::command]
pub fn launch_osu(app: AppHandle) -> Result<LaunchResult, String> {
    let state = app.state::<hub::AppState>();
    // From now on the overlay follows osu! instead of staying pinned on the desktop.
    state.input.set_pinned(false);

    if let Some(pid) = crate::osu::process::find_pid("osu!.exe") {
        hub::focus_osu_window();
        let path = osu_exe_path()
            .map(|p| p.to_string_lossy().to_string())
            .unwrap_or_default();
        return Ok(LaunchResult {
            launched: false,
            already_running: true,
            path: if path.is_empty() {
                format!("pid {pid}")
            } else {
                format!("{path} · pid {pid}")
            },
        });
    }
    let exe = osu_exe_path().ok_or_else(|| "osu_not_found".to_string())?;
    let mut cmd = Command::new(&exe);
    if let Some(dir) = exe.parent() {
        cmd.current_dir(dir);
    }
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        // Keep osu! independent from the launcher process (no shared console/handles).
        cmd.creation_flags(0x0000_0008); // DETACHED_PROCESS
    }
    cmd.spawn()
        .map_err(|e| format!("spawn:{e}"))?;
    Ok(LaunchResult {
        launched: true,
        already_running: false,
        path: exe.to_string_lossy().to_string(),
    })
}

pub fn show_launcher(app: &AppHandle) {
    if let Some(state) = app.try_state::<hub::AppState>() {
        // The launcher takes over the desktop: hide the pinned overlay while it is open.
        state.input.set_pinned(false);
    }
    if let Some(w) = app.get_webview_window("launcher") {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
    }
}

#[tauri::command]
pub fn open_launcher(app: AppHandle) {
    show_launcher(&app);
}

#[tauri::command]
pub fn hide_launcher(app: AppHandle) {
    if let Some(w) = app.get_webview_window("launcher") {
        let _ = w.hide();
    }
}

#[tauri::command]
pub fn minimize_launcher(app: AppHandle) {
    if let Some(w) = app.get_webview_window("launcher") {
        let _ = w.minimize();
    }
}

/// Shows the overlay right now (pinned over the desktop) and hides the launcher to tray.
#[tauri::command]
pub fn show_overlay(app: AppHandle) {
    let state = app.state::<hub::AppState>();
    state.input.set_pinned(true);
    if let Some(w) = app.get_webview_window("overlay") {
        let _ = w.show();
        let _ = w.set_always_on_top(true);
    }
    if let Some(w) = app.get_webview_window("launcher") {
        let _ = w.hide();
    }
}

/// Unpins the overlay; it hides while the launcher is focused and returns over osu!.
#[tauri::command]
pub fn hide_overlay(app: AppHandle) {
    let state = app.state::<hub::AppState>();
    state.input.set_pinned(false);
    let edit = state.edit_mode.load(std::sync::atomic::Ordering::Relaxed);
    if !edit && !state.input.is_interactive() {
        if let Some(w) = app.get_webview_window("overlay") {
            let _ = w.hide();
        }
    }
}

/// Opens the in-island beatmap search panel from the launcher.
#[tauri::command]
pub fn open_search_from_launcher(app: AppHandle) {
    let state = app.state::<hub::AppState>();
    state.input.set_pinned(false);
    state.input.set_interactive(true);
    if let Some(w) = app.get_webview_window("overlay") {
        let _ = w.set_ignore_cursor_events(false);
        let _ = w.show();
        let _ = w.set_focus();
    }
    let _ = app.emit_to("overlay", "open-search", ());
}
