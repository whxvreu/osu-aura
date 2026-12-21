use serde::{Deserialize, Serialize};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, Manager};

#[derive(Clone, Copy, Debug, Default, Deserialize)]
pub struct IslandRect {
    pub x: f64,
    pub y: f64,
    pub w: f64,
    pub h: f64,
}

#[derive(Clone, Serialize)]
struct HoldEvent {
    phase: &'static str,
    progress: f32,
}

pub struct IslandController {
    rect: Mutex<Option<IslandRect>>,
    edit_mode: AtomicBool,
    hover: AtomicBool,
    hold_ms: AtomicU64,
    browser_open: AtomicBool,
    browser_rect: Mutex<Option<IslandRect>>,
}

impl IslandController {
    pub fn new() -> Arc<Self> {
        Arc::new(Self {
            rect: Mutex::new(None),
            edit_mode: AtomicBool::new(false),
            hover: AtomicBool::new(false),
            hold_ms: AtomicU64::new(700),
            browser_open: AtomicBool::new(false),
            browser_rect: Mutex::new(None),
        })
    }

    pub fn set_hold_ms(&self, ms: u64) {
        self.hold_ms.store(ms.clamp(100, 5000), Ordering::Relaxed);
    }

    pub fn set_rect(&self, rect: IslandRect) {
        if let Ok(mut r) = self.rect.lock() {
            *r = Some(rect);
        }
    }

    pub fn set_edit_mode(&self, edit: bool) {
        self.edit_mode.store(edit, Ordering::Relaxed);
    }

    pub fn set_browser_open(&self, open: bool) {
        self.browser_open.store(open, Ordering::Relaxed);
        if !open {
            if let Ok(mut r) = self.browser_rect.lock() {
                *r = None;
            }
        }
    }

    pub fn is_browser_open(&self) -> bool {
        self.browser_open.load(Ordering::Relaxed)
    }

    pub fn set_browser_rect(&self, rect: IslandRect) {
        if let Ok(mut r) = self.browser_rect.lock() {
            *r = Some(rect);
        }
    }

    pub fn browser_rect(&self) -> Option<IslandRect> {
        self.browser_rect.lock().ok().and_then(|r| *r)
    }
}

fn inside(pt: (i32, i32), r: &IslandRect) -> bool {
    let x = pt.0 as f64;
    let y = pt.1 as f64;
    x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h
}

fn emit_hover(app: &AppHandle, on: bool) {
    let _ = app.emit("island-hover", on);
}

fn emit_hold(app: &AppHandle, phase: &'static str, progress: f32) {
    let _ = app.emit("island-hold", HoldEvent { phase, progress });
}

/// Keeps the overlay visible only while osu! (or the overlay's own edit
/// window) is in the foreground, so it never floats above other apps.
pub fn spawn_overlay_visibility(app: AppHandle) {
    #[cfg(windows)]
    {
        std::thread::Builder::new()
            .name("overlay-focus".into())
            .spawn(move || {
                use windows_sys::Win32::UI::WindowsAndMessaging::{
                    GetForegroundWindow, GetWindowThreadProcessId,
                };
                let self_pid = std::process::id();
                let mut last: Option<bool> = None;
                loop {
                    std::thread::sleep(Duration::from_millis(110));
                    let osu_pid = crate::osu::process::find_pid("osu!.exe");
                    let fg_pid = unsafe {
                        let hwnd = GetForegroundWindow();
                        if hwnd.is_null() {
                            0u32
                        } else {
                            let mut pid = 0u32;
                            GetWindowThreadProcessId(hwnd, &mut pid);
                            pid
                        }
                    };
                    let edit = app
                        .try_state::<crate::hub::AppState>()
                        .map(|s| s.edit_mode.load(Ordering::Relaxed))
                        .unwrap_or(false);
                    let visible = match osu_pid {
                        Some(op) => edit || fg_pid == op || fg_pid == self_pid,
                        None => true,
                    };
                    if last != Some(visible) {
                        let browser_open = app
                            .try_state::<crate::hub::AppState>()
                            .map(|s| s.input.is_browser_open())
                            .unwrap_or(false);
                        if let Some(w) = app.get_webview_window("overlay") {
                            if visible {
                                let _ = w.show();
                            } else {
                                let _ = w.hide();
                            }
                        }
                        if let Some(b) = app.get_webview_window("browser") {
                            if visible && browser_open {
                                let _ = b.show();
                            } else {
                                let _ = b.hide();
                            }
                        }
                        last = Some(visible);
                    }
                }
            })
            .ok();
    }
    #[cfg(not(windows))]
    {
        let _ = app;
    }
}

/// Global polling loop: tracks whether the OS cursor is over the Dynamic Island and
/// detects the LMB hold-to-expand gesture without any input hooks.
pub fn spawn(app: AppHandle, ctrl: Arc<IslandController>) {
    std::thread::Builder::new()
        .name("island-input".into())
        .spawn(move || {
            #[cfg(windows)]
            {
                use windows_sys::Win32::Foundation::POINT;
                use windows_sys::Win32::UI::Input::KeyboardAndMouse::{GetAsyncKeyState, VK_LBUTTON};
                use windows_sys::Win32::UI::WindowsAndMessaging::GetCursorPos;

                let mut prev_down = false;
                let mut holding = false;
                let mut hold_start = Instant::now();

                loop {
                    std::thread::sleep(Duration::from_millis(16));
                    let hold_dur = Duration::from_millis(ctrl.hold_ms.load(Ordering::Relaxed));

                    let rect = ctrl.rect.lock().ok().and_then(|r| *r);
                    let edit = ctrl.edit_mode.load(Ordering::Relaxed);
                    let Some(rect) = rect else {
                        if ctrl.hover.swap(false, Ordering::Relaxed) {
                            emit_hover(&app, false);
                        }
                        prev_down = false;
                        if holding {
                            holding = false;
                            emit_hold(&app, "cancel", 0.0);
                        }
                        continue;
                    };

                    let mut pt = POINT { x: 0, y: 0 };
                    let ok = unsafe { GetCursorPos(&mut pt) } != 0;
                    let over = ok && !edit && inside((pt.x, pt.y), &rect);
                    let down = if ok && !edit {
                        (unsafe { GetAsyncKeyState(VK_LBUTTON as i32) } as u16 & 0x8000) != 0
                    } else {
                        false
                    };

                    let browser_open = ctrl.browser_open.load(Ordering::Relaxed);
                    if browser_open && down && !prev_down {
                        let brect = ctrl.browser_rect.lock().ok().and_then(|r| *r);
                        let inside_browser = ok
                            && brect
                                .map(|r| inside((pt.x, pt.y), &r))
                                .unwrap_or(false);
                        if !inside_browser {
                            let _ = app.emit("browser-close", ());
                        }
                    }

                    if over != ctrl.hover.load(Ordering::Relaxed) {
                        ctrl.hover.store(over, Ordering::Relaxed);
                        emit_hover(&app, over);
                    }

                    if over && down && !prev_down && !holding && !browser_open {
                        holding = true;
                        hold_start = Instant::now();
                        emit_hold(&app, "start", 0.0);
                    }

                    if holding {
                        if !over || !down {
                            holding = false;
                            emit_hold(&app, "cancel", 0.0);
                        } else {
                            let p = hold_start.elapsed().as_secs_f32() / (hold_dur.as_secs_f32());
                            if p >= 1.0 {
                                holding = false;
                                emit_hold(&app, "complete", 1.0);
                            } else {
                                emit_hold(&app, "progress", p);
                            }
                        }
                    }

                    prev_down = down;
                }
            }
            #[cfg(not(windows))]
            {
                let _ = (app, ctrl);
            }
        })
        .ok();
}
