mod analyzer;
mod demo;
mod discord;
mod hub;
mod input;
mod launcher;
mod model;
mod osu;
mod osu_api;
mod pp_engine;
mod theme;
mod updater;

use hub::{apply_edit_mode, set_demo_mode};
use std::path::PathBuf;
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{Emitter, Manager, PhysicalPosition, PhysicalSize};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};

fn toggle_edit(app: &tauri::AppHandle) {
    let state = app.state::<hub::AppState>();
    let next = !state.edit_mode.load(std::sync::atomic::Ordering::Relaxed);
    apply_edit_mode(app, next);
}

fn toggle_demo(app: &tauri::AppHandle) {
    let state = app.state::<hub::AppState>();
    let next = !state.demo_mode.load(std::sync::atomic::Ordering::Relaxed);
    set_demo_mode(app, next);
}

fn build_tray(app: &tauri::App) -> tauri::Result<()> {
    let launcher_item = MenuItem::with_id(app, "launcher", "Открыть лаунчер / Open launcher", true, None::<&str>)?;
    let edit = MenuItem::with_id(app, "edit", "Edit layout  (Ctrl+Alt+O)", true, None::<&str>)?;
    let demo = MenuItem::with_id(app, "demo", "Toggle demo mode", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&launcher_item, &edit, &demo, &quit])?;
    let mut builder = TrayIconBuilder::with_id("main-tray")
        .menu(&menu)
        .tooltip("osu! Aura")
        .show_menu_on_left_click(true)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "launcher" => launcher::show_launcher(app),
            "edit" => toggle_edit(app),
            "demo" => toggle_demo(app),
            "quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                launcher::show_launcher(tray.app_handle());
                let _ = tray.app_handle().emit("tray-left-click", ());
            }
        });
    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }
    builder.build(app)?;
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let input_ctrl = input::IslandController::new();
    let ctrl_for_setup = input_ctrl.clone();

    tauri::Builder::default()
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, shortcut, event| {
                    if event.state() == ShortcutState::Pressed
                        && shortcut.matches(Modifiers::CONTROL | Modifiers::ALT, Code::KeyO)
                    {
                        toggle_edit(app);
                    }
                })
                .build(),
        )
        .setup(move |app| {
            let handle = app.handle().clone();
            let config_dir = handle
                .path()
                .app_config_dir()
                .unwrap_or_else(|_| PathBuf::from("."));
            let _ = std::fs::create_dir_all(&config_dir);
            let osu_dir = hub::discover_osu_dir();
            let songs_dir = osu_dir
                .as_deref()
                .map(hub::songs_dir_for)
                .unwrap_or_else(|| PathBuf::from(r"H:\osu!\Songs"));

            app.manage(hub::AppState::new(ctrl_for_setup.clone(), &config_dir, songs_dir));

            if let Some(w) = app.get_webview_window("overlay") {
                if let Ok(Some(mon)) = w.primary_monitor() {
                    let size = mon.size();
                    let pos = mon.position();
                    let _ = w.set_position(PhysicalPosition::new(pos.x, pos.y));
                    let _ = w.set_size(PhysicalSize::new(size.width, size.height));
                }
                let _ = w.set_ignore_cursor_events(true);
                let _ = w.set_always_on_top(true);
            }

            if let Some(w) = app.get_webview_window("launcher") {
                let _ = w.center();
                let _ = w.show();
                let _ = w.set_focus();
            }

            build_tray(app)?;

            let hk = Shortcut::new(Some(Modifiers::CONTROL | Modifiers::ALT), Code::KeyO);
            let _ = app.global_shortcut().register(hk);

            input::spawn(handle.clone(), ctrl_for_setup);
            input::spawn_overlay_visibility(handle.clone());
            hub::spawn_state_loop(handle.clone());
            analyzer::cursor::spawn();
            discord::spawn(handle.clone());
            updater::spawn(handle.clone());
            Ok(())
        })
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                if window.label() == "launcher" {
                    // Closing the launcher keeps Aura alive in the tray.
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            launcher::get_launcher_info,
            launcher::launch_osu,
            launcher::open_launcher,
            launcher::hide_launcher,
            launcher::minimize_launcher,
            launcher::show_overlay,
            launcher::hide_overlay,
            launcher::open_search_from_launcher,
            hub::get_snapshot,
            hub::get_avatar,
            hub::get_diag,
            hub::get_media,
            hub::get_audio,
            hub::set_island_rect,
            hub::set_edit_mode,
            hub::set_demo,
            hub::set_hold_ms,
            hub::set_overlay_interactive,
            discord::get_discord_prefs,
            discord::set_discord_prefs,
            discord::discord_status,
            updater::app_version,
            updater::update_status,
            updater::check_update,
            osu_api::oauth_status,
            osu_api::oauth_save_credentials,
            osu_api::oauth_login,
            osu_api::oauth_logout,
            osu_api::open_url,
            osu_api::osu_search,
            osu_api::osu_user_search,
            osu_api::osu_user_profile,
            osu_api::osu_rankings,
            osu_api::osu_beatmapset,
            osu_api::osu_beatmap_scores,
            osu_api::osu_download,
            osu_api::osu_chat_channels,
            osu_api::osu_chat_messages,
            osu_api::osu_chat_send,
            osu_api::osu_chat_new,
            osu_api::osu_beatmap_lookup,
            osu_api::osu_chat_set_cookie,
            osu_api::osu_chat_logout,
            hub::load_layout,
      hub::save_layout,
      hub::set_uid,
            hub::set_name,
            hub::reload_reader,
            analyzer::live::analyzer_report,
            analyzer::live::analyzer_reset,
            analyzer::live::analyzer_use_live,
            analyzer::live::analyzer_history,
            analyzer::live::analyzer_history_get,
            analyzer::live::analyze_latest_replay,
      analyzer::live::analyze_replay_bytes,
            analyzer::live::set_tablet_area,
            analyzer::live::detect_tablet_area,
            analyzer::live::open_analyzer,
            analyzer::live::minimize_analyzer,
            analyzer::live::hide_analyzer,
        ])
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(|_app, event| {
            if let tauri::RunEvent::Exit = event {
                discord::shutdown();
            }
        });
}
