//! Lightweight cursor sampler for the live analyzer.
//!
//! The game positions the system cursor itself (SetMousePos); polling
//! GetCursorPos at ~250 Hz gives us a timestamped track that can be aligned
//! with hit errors without touching the game process.

use std::collections::VecDeque;
use std::sync::{Mutex, Once, OnceLock};
use std::thread;
use std::time::{Duration, Instant};

const RING_CAP: usize = 8192; // ~32 s at 4 ms cadence (or longer on coarser timers)
const CADENCE_MS: u64 = 4;
const BETWEEN_CAP: usize = 4096;

#[cfg(windows)]
fn boost_timer_resolution() {
    // Windows' default scheduler granularity can make `sleep(4ms)` take ~15ms.
    // Raising the timer resolution for this process lets the sampler approach
    // its nominal cadence; actual sample timing is still recorded per sample.
    #[link(name = "winmm")]
    unsafe extern "system" {
        fn timeBeginPeriod(u_period: u32) -> u32;
    }
    unsafe {
        let _ = timeBeginPeriod(1);
    }
}

#[cfg(not(windows))]
fn boost_timer_resolution() {}

#[derive(Clone, Copy, Debug)]
pub struct Sample {
    pub t: Instant,
    pub x: i32,
    pub y: i32,
}

#[derive(Clone, Copy, Debug)]
pub struct ClientRect {
    pub left: i32,
    pub top: i32,
    pub width: i32,
    pub height: i32,
}

static RING: OnceLock<Mutex<VecDeque<Sample>>> = OnceLock::new();
static STARTED: Once = Once::new();

fn ring() -> &'static Mutex<VecDeque<Sample>> {
    RING.get_or_init(|| Mutex::new(VecDeque::with_capacity(RING_CAP)))
}

pub fn spawn() {
    STARTED.call_once(|| {
        boost_timer_resolution();
        let _ = thread::Builder::new()
            .name("aura-cursor".into())
            .spawn(|| {
                let ring = ring();
                let cadence = Duration::from_millis(CADENCE_MS);
                let mut next = Instant::now();
                loop {
                    if let Ok(mut r) = ring.lock() {
                        r.push_back(read_cursor());
                        while r.len() > RING_CAP {
                            r.pop_front();
                        }
                    }
                    next += cadence;
                    let now = Instant::now();
                    if next > now {
                        thread::sleep(next - now);
                    } else {
                        // Fell behind (system stall): restart the schedule
                        // instead of trying to catch up in a busy loop.
                        next = now;
                    }
                }
            });
    });
}

#[cfg(windows)]
fn read_cursor() -> Sample {
    use windows_sys::Win32::Foundation::POINT;
    use windows_sys::Win32::UI::WindowsAndMessaging::GetCursorPos;
    let mut pt = POINT { x: 0, y: 0 };
    let ok = unsafe { GetCursorPos(&mut pt) } != 0;
    Sample {
        t: Instant::now(),
        x: if ok { pt.x } else { i32::MIN },
        y: if ok { pt.y } else { i32::MIN },
    }
}

#[cfg(not(windows))]
fn read_cursor() -> Sample {
    Sample {
        t: Instant::now(),
        x: 0,
        y: 0,
    }
}

/// Nearest sample within `max_ms` of `target`.
pub fn nearest(target: Instant, max_ms: u64) -> Option<Sample> {
    let r = ring().lock().ok()?;
    if r.is_empty() {
        return None;
    }
    // Ring is sorted by time: scan from the newest sample backwards a bounded
    // number of entries (max_ms is small, 4 ms cadence).
    let mut best: Option<Sample> = None;
    let mut best_dt = u64::MAX;
    for s in r.iter().rev() {
        let dt = if s.t >= target {
            (s.t - target).as_millis() as u64
        } else {
            (target - s.t).as_millis() as u64
        };
        if dt < best_dt {
            best_dt = dt;
            best = Some(*s);
        }
        if s.t < target && best_dt < 50 {
            break;
        }
        if dt > 2_000 {
            break;
        }
    }
    if best_dt <= max_ms {
        best.filter(|s| s.x != i32::MIN && s.y != i32::MIN)
    } else {
        None
    }
}

/// Samples in `[from, to]` in chronological order (bounded).
pub fn between(from: Instant, to: Instant) -> Vec<Sample> {
    if to <= from {
        return Vec::new();
    }
    let Ok(r) = ring().lock() else {
        return Vec::new();
    };
    let mut out: Vec<Sample> = r
        .iter()
        .filter(|s| s.t >= from && s.t <= to && s.x != i32::MIN && s.y != i32::MIN)
        .copied()
        .collect();
    if out.len() > BETWEEN_CAP {
        let keep = BETWEEN_CAP;
        out = out[out.len() - keep..].to_vec();
    }
    out
}

/// Client area of osu!'s top-level window (screen coordinates, physical pixels).
#[cfg(windows)]
pub fn client_rect(pid: u32) -> Option<ClientRect> {
    use windows_sys::Win32::Foundation::{HWND, LPARAM, RECT};
    use windows_sys::Win32::Graphics::Gdi::ClientToScreen;
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        EnumWindows, GetClientRect, GetWindowThreadProcessId, IsWindowVisible,
    };

    struct Ctx {
        pid: u32,
        best_hwnd: HWND,
        best_area: i64,
    }

    unsafe extern "system" fn cb(hwnd: HWND, lparam: LPARAM) -> i32 {
        let ctx = &mut *(lparam as *mut Ctx);
        let mut wpid = 0u32;
        GetWindowThreadProcessId(hwnd, &mut wpid);
        if wpid != ctx.pid || IsWindowVisible(hwnd) == 0 {
            return 1;
        }
        let mut rc = RECT {
            left: 0,
            top: 0,
            right: 0,
            bottom: 0,
        };
        if GetClientRect(hwnd, &mut rc) != 0 {
            let w = (rc.right - rc.left) as i64;
            let h = (rc.bottom - rc.top) as i64;
            if w > 0 && h > 0 && w * h > ctx.best_area {
                ctx.best_area = w * h;
                ctx.best_hwnd = hwnd;
            }
        }
        1
    }

    let mut ctx = Ctx {
        pid,
        best_hwnd: std::ptr::null_mut(),
        best_area: 0,
    };
    if pid == 0 {
        return None;
    }
    unsafe {
        EnumWindows(Some(cb), &mut ctx as *mut Ctx as LPARAM);
    }
    if ctx.best_hwnd.is_null() {
        return None;
    }
    let hwnd = ctx.best_hwnd;
    let mut rc = RECT {
        left: 0,
        top: 0,
        right: 0,
        bottom: 0,
    };
    unsafe {
        if GetClientRect(hwnd, &mut rc) == 0 {
            return None;
        }
        let mut origin = windows_sys::Win32::Foundation::POINT { x: 0, y: 0 };
        if ClientToScreen(hwnd, &mut origin) == 0 {
            return None;
        }
        Some(ClientRect {
            left: origin.x,
            top: origin.y,
            width: rc.right - rc.left,
            height: rc.bottom - rc.top,
        })
    }
}

#[cfg(not(windows))]
pub fn client_rect(_pid: u32) -> Option<ClientRect> {
    None
}

/// Converts a screen-space cursor sample into osu! playfield pixels (512 x 384).
///
/// Uses the same playfield placement osu!stable uses (verified against the
/// Aether aim mapping): the 4:3 field is centred horizontally and sits slightly
/// below centre vertically (`(h - sh) * 0.75 - 16 * scale`).
pub fn to_osu(sample: Sample, rect: &ClientRect) -> (f32, f32) {
    let scale = (rect.height as f32 / 480.0).max(0.1);
    let sw = 512.0 * scale;
    let sh = 384.0 * scale;
    let ox = (rect.width as f32 - sw) * 0.5;
    let oy = (rect.height as f32 - sh) * 0.75 - 16.0 * scale;
    (
        (sample.x as f32 - rect.left as f32 - ox) / sw * 512.0,
        (sample.y as f32 - rect.top as f32 - oy) / sh * 384.0,
    )
}

/// Inverse of [`to_osu`]: playfield pixels -> screen-space pixels.
pub fn to_screen(osu_x: f32, osu_y: f32, rect: &ClientRect) -> (i32, i32) {
    let scale = (rect.height as f32 / 480.0).max(0.1);
    let sw = 512.0 * scale;
    let sh = 384.0 * scale;
    let ox = (rect.width as f32 - sw) * 0.5;
    let oy = (rect.height as f32 - sh) * 0.75 - 16.0 * scale;
    (
        (rect.left as f32 + ox + osu_x / 512.0 * sw).round() as i32,
        (rect.top as f32 + oy + osu_y / 384.0 * sh).round() as i32,
    )
}

/// Cursor position in osu! pixels at `target`, if a sample is close enough.
pub fn osu_at(target: Instant, rect: &ClientRect, max_ms: u64) -> Option<(f32, f32)> {
    nearest(target, max_ms).map(|s| to_osu(s, rect))
}

#[cfg(test)]
pub fn push_test_sample(t: Instant, x: i32, y: i32) {
    if let Ok(mut r) = ring().lock() {
        r.push_back(Sample { t, x, y });
        while r.len() > RING_CAP {
            r.pop_front();
        }
    }
}

#[cfg(test)]
pub fn clear_test() {
    if let Ok(mut r) = ring().lock() {
        r.clear();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn nearest_and_between_respect_windows() {
        clear_test();
        let base = Instant::now();
        push_test_sample(base + Duration::from_millis(10), 100, 100);
        push_test_sample(base + Duration::from_millis(14), 110, 100);
        push_test_sample(base + Duration::from_millis(18), 120, 100);
        let target = base + Duration::from_millis(15);
        let s = nearest(target, 3).expect("nearest sample");
        assert_eq!((s.x, s.y), (110, 100));
        assert!(nearest(target, 0).is_none()); // no sample exactly at 15ms
        let range = between(base + Duration::from_millis(12), base + Duration::from_millis(18));
        assert_eq!(range.len(), 2);
        assert_eq!(range[0].x, 110);
        assert_eq!(range[1].x, 120);
        clear_test();
    }
}
