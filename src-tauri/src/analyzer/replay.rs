//! Offline analysis of osu!stable replays (.osr).
//!
//! Read-only: parses the replay header, decompresses the LZMA frame stream,
//! finds the beatmap by MD5 and reuses the same per-note metrics as live.

use super::beatmap::{self, ParsedMap};
use super::live::summarize;
use crate::model::{
    Analyzer, AnalyzerNote, AnalyzerReport, ClickEvent, CursorPoint, TabletAreaPrefs,
};
use lzma_rs::decompress::{Options, UnpackedSize};
use std::fs;
use std::io::{self, Cursor, Write};
use std::path::{Path, PathBuf};
use std::time::SystemTime;

const MAX_FILE: u64 = 64 << 20;
const MAX_DECODED: usize = 32 << 20;

pub struct ReplayHeader {
    pub mode: u8,
    pub beatmap_md5: String,
    pub player: String,
    pub count300: u16,
    pub count100: u16,
    pub count50: u16,
    pub count_miss: u16,
    pub score: u32,
    pub max_combo: u16,
    pub mods: u32,
    pub replay_start: usize,
    pub replay_end: usize,
}

struct Br<'a> {
    d: &'a [u8],
    p: usize,
    marker: bool,
    ok: bool,
}

impl<'a> Br<'a> {
    fn new(d: &'a [u8], marker: bool) -> Self {
        Br {
            d,
            p: 0,
            marker,
            ok: true,
        }
    }
    fn peek(&self) -> u8 {
        if self.p < self.d.len() {
            self.d[self.p]
        } else {
            0
        }
    }
    fn u8(&mut self) -> u8 {
        if self.p >= self.d.len() || !self.ok {
            self.ok = false;
            return 0;
        }
        let v = self.d[self.p];
        self.p += 1;
        v
    }
    fn u16(&mut self) -> u16 {
        let mut v = 0u16;
        for i in 0..2 {
            v |= (self.u8() as u16) << (8 * i);
        }
        v
    }
    fn u32(&mut self) -> u32 {
        let mut v = 0u32;
        for i in 0..4 {
            v |= (self.u8() as u32) << (8 * i);
        }
        v
    }
    fn u64(&mut self) -> u64 {
        let mut v = 0u64;
        for i in 0..8 {
            v |= (self.u8() as u64) << (8 * i);
        }
        v
    }
    fn uleb(&mut self) -> u64 {
        let mut v = 0u64;
        let mut sh = 0u32;
        while self.p < self.d.len() && self.ok {
            let b = self.u8();
            v |= ((b & 0x7f) as u64) << sh;
            if b & 0x80 == 0 {
                break;
            }
            sh += 7;
            if sh > 63 {
                self.ok = false;
                break;
            }
        }
        v
    }
    fn str(&mut self) -> Option<String> {
        if !self.ok {
            return None;
        }
        if self.marker && self.peek() == 0x0b {
            self.p += 1;
        }
        let len = self.uleb();
        if !self.ok || len > (self.d.len() - self.p) as u64 {
            self.ok = false;
            return None;
        }
        let s = String::from_utf8_lossy(&self.d[self.p..self.p + len as usize]).to_string();
        self.p += len as usize;
        Some(s)
    }
}

fn is_hex32(b: &[u8]) -> bool {
    b.len() >= 32
        && b[..32]
            .iter()
            .all(|c| c.is_ascii_hexdigit())
}

fn try_parse_osr(d: &[u8], marker: bool, shorts: usize) -> Option<ReplayHeader> {
    let mut r = Br::new(d, marker);
    let mode = r.u8();
    let version = r.u32();
    if !r.ok || version == 0 || version > 30_000_000 {
        return None;
    }
    let md5 = r.str()?;
    let player = r.str()?;
    let rmd5 = r.str()?;
    if md5.len() != 32 || !is_hex32(md5.as_bytes()) {
        return None;
    }
    if rmd5.len() != 32 || !is_hex32(rmd5.as_bytes()) {
        return None;
    }
    if player.len() > 128 {
        return None;
    }
    let mut counts = [0u16; 7];
    for (i, slot) in counts.iter_mut().enumerate().take(shorts.min(7)) {
        let _ = i;
        *slot = r.u16();
    }
    let score = r.u32();
    let max_combo = r.u16();
    let perfect = r.u8();
    let mods = r.u32();
    if !r.ok || perfect > 1 {
        return None;
    }
    let life = r.str()?;
    if life.len() > 200_000 {
        return None;
    }
    if !life.bytes().all(|c| (32..=126).contains(&c)) {
        return None;
    }
    let timestamp = r.u64();
    let replay_len = r.u32() as usize;
    if !r.ok || replay_len == 0 || replay_len > d.len().saturating_sub(r.p) {
        return None;
    }
    if timestamp != 0 && !(100_000_000_000_000_000..=2_000_000_000_000_000_000).contains(&timestamp) {
        return None;
    }
    Some(ReplayHeader {
        mode,
        beatmap_md5: md5.to_ascii_lowercase(),
        player,
        count300: counts[0],
        count100: counts[1],
        count50: counts[2],
        count_miss: counts[5],
        score,
        max_combo,
        mods,
        replay_start: r.p,
        replay_end: r.p + replay_len,
    })
}

/// Parses the `.osr` header from raw file bytes.
pub fn parse_osr(d: &[u8]) -> Option<ReplayHeader> {
    if d.len() < 32 {
        return None;
    }
    let detected = d.len() > 5 + 2 + 32 && d[5] == 0x0b && d[6] == 0x20 && is_hex32(&d[7..]);
    let markers = [detected, !detected];
    for marker in markers {
        for shorts in [6usize, 7] {
            if let Some(h) = try_parse_osr(d, marker, shorts) {
                let first = d[h.replay_start];
                if h.replay_end > h.replay_start + 16 && (first == 0x5d || first < 225) {
                    return Some(h);
                }
            }
        }
    }
    None
}

struct CapWriter {
    buf: Vec<u8>,
    cap: usize,
}

impl Write for CapWriter {
    fn write(&mut self, data: &[u8]) -> io::Result<usize> {
        if self.buf.len() + data.len() > self.cap {
            return Err(io::Error::new(io::ErrorKind::Other, "output too large"));
        }
        self.buf.extend_from_slice(data);
        Ok(data.len())
    }
    fn flush(&mut self) -> io::Result<()> {
        Ok(())
    }
}

fn decompress_once(body: &[u8], opts: Options) -> Option<Vec<u8>> {
    let mut w = CapWriter {
        buf: Vec::new(),
        cap: MAX_DECODED,
    };
    let mut cur = Cursor::new(body);
    lzma_rs::lzma_decompress_with_options(&mut cur, &mut w, &opts).ok()?;
    if w.buf.is_empty() {
        None
    } else {
        Some(w.buf)
    }
}

/// osu! replays store an LZMA-alone stream; some builds put a leading 0x00
/// before the properties. Try the known layouts.
fn decompress_replay(src: &[u8]) -> Option<Vec<u8>> {
    for lead in 0..=1usize {
        if src.len() < lead + 6 {
            continue;
        }
        if lead == 1 && src[0] != 0x00 {
            continue;
        }
        let body = &src[lead..];
        if body[0] >= 225 {
            continue;
        }
        let mem = Some(64 << 20);
        let opts_list = [
            Options {
                unpacked_size: UnpackedSize::ReadFromHeader,
                memlimit: mem,
                allow_incomplete: true,
            },
            Options {
                unpacked_size: UnpackedSize::ReadHeaderButUseProvided(None),
                memlimit: mem,
                allow_incomplete: true,
            },
            Options {
                unpacked_size: UnpackedSize::UseProvided(None),
                memlimit: mem,
                allow_incomplete: true,
            },
        ];
        for opts in opts_list {
            if let Some(out) = decompress_once(body, opts) {
                // A frame stream always starts with a number or sign.
                let c = out[0];
                let plausible = c == b'-' || c == b'+' || c.is_ascii_digit() || c == b' ';
                if plausible && out.len() > 32 {
                    return Some(out);
                }
            }
        }
    }
    None
}

#[derive(Clone, Copy, Debug)]
pub struct Frame {
    /// Absolute time on the replay timeline, milliseconds.
    pub time_ms: f64,
    pub x: f32,
    pub y: f32,
    pub keys: u32,
}

/// Decodes the legacy replay frame text following `ppy/osu`'s
/// `LegacyScoreDecoder.readLegacyReplay`:
/// - `-12345` frames are RNG seed markers and are skipped entirely;
/// - frame time deltas accumulate starting from the beatmap timing offset;
/// - integral/fractional delta parsing (fractional values are rounded);
/// - stable's two initial dummy frames at `(256, -500)` are removed and the
///   first-frame timing corrections are applied;
/// - frames that traverse backwards in time are dropped.
///
/// `beatmap_offset_ms` is the real-time offset (24 ms for `.osu` version < 5).
fn parse_frames(raw: &[u8], beatmap_offset_ms: f64) -> Vec<Frame> {
    #[derive(Clone, Copy)]
    struct RawFrame {
        time: f64,
        x: f32,
        y: f32,
        keys: u32,
    }

    let text = String::from_utf8_lossy(raw);
    let mut parsed: Vec<RawFrame> = Vec::new();
    let mut last_time = beatmap_offset_ms;

    for part in text.split(',') {
        let part = part.trim();
        if part.is_empty() {
            continue;
        }
        let mut it = part.split('|');
        let (Some(ds), Some(xs), Some(ys), Some(ks)) = (it.next(), it.next(), it.next(), it.next())
        else {
            continue;
        };
        let ds = ds.trim();
        if ds == "-12345" {
            // Stable's RNG seed marker is not a replay frame.
            continue;
        }
        let delta = ds.parse::<i64>().ok().or_else(|| {
            ds.parse::<f64>()
                .ok()
                .filter(|v| v.is_finite())
                .map(|v| v.round() as i64)
        });
        let Some(delta) = delta else {
            continue;
        };
        let Ok(x) = xs.trim().parse::<f32>() else {
            continue;
        };
        let Ok(y) = ys.trim().parse::<f32>() else {
            continue;
        };
        if !x.is_finite() || !y.is_finite() {
            continue;
        }
        let keys = ks
            .trim()
            .parse::<i64>()
            .ok()
            .map(|v| v.max(0) as u32)
            .unwrap_or(0);
        last_time += delta as f64;
        parsed.push(RawFrame {
            time: last_time,
            x,
            y,
            keys,
        });
    }

    // Same normalization order as LegacyScoreDecoder.readLegacyReplay.
    if parsed.len() >= 2 && parsed[1].time < parsed[0].time {
        parsed[1].time = parsed[0].time;
        parsed[0].time = 0.0;
    }
    if parsed.len() >= 3 && parsed[0].time > parsed[2].time {
        let t = parsed[2].time;
        parsed[0].time = t;
        parsed[1].time = t;
    }
    let is_dummy = |f: &RawFrame| (f.x - 256.0).abs() < 1e-3 && (f.y + 500.0).abs() < 1e-3;
    if parsed.len() >= 2 && is_dummy(&parsed[1]) {
        parsed.remove(1);
    }
    if !parsed.is_empty() && is_dummy(&parsed[0]) {
        parsed.remove(0);
    }

    let mut out: Vec<Frame> = Vec::with_capacity(parsed.len());
    let mut last_out: Option<f64> = None;
    for f in parsed {
        if let Some(t) = last_out {
            // Never allow backwards time traversal relative to the current frame.
            if f.time < t {
                continue;
            }
        }
        last_out = Some(f.time);
        out.push(Frame {
            time_ms: f.time,
            x: f.x,
            y: f.y,
            keys: f.keys,
        });
    }
    out
}

// ------------------------------------------------------------------ map lookup

fn find_osu_by_filename(songs_dir: &Path, filename: &str) -> Option<PathBuf> {
    let rd = fs::read_dir(songs_dir).ok()?;
    let want = filename.to_ascii_lowercase();
    for e in rd.flatten() {
        let folder = e.path();
        if !folder.is_dir() {
            continue;
        }
        let direct = folder.join(filename);
        if direct.is_file() {
            return Some(direct);
        }
        if let Ok(sub) = fs::read_dir(&folder) {
            for f in sub.flatten() {
                let name = f.file_name().to_string_lossy().to_ascii_lowercase();
                if name == want && f.path().is_file() {
                    return Some(f.path());
                }
            }
        }
    }
    None
}

fn find_osu_by_filename_ci(songs_dir: &Path, filename: &str) -> Option<PathBuf> {
    find_osu_by_filename(songs_dir, filename).or_else(|| {
        // Walk one level deep with a case-insensitive comparison of the full name.
        let rd = fs::read_dir(songs_dir).ok()?;
        let want = filename.to_ascii_lowercase();
        for e in rd.flatten() {
            let folder = e.path();
            if !folder.is_dir() {
                continue;
            }
            if let Ok(sub) = fs::read_dir(&folder) {
                for f in sub.flatten() {
                    if f.file_name().to_string_lossy().to_ascii_lowercase() == want && f.path().is_file() {
                        return Some(f.path());
                    }
                }
            }
        }
        None
    })
}

fn find_filename_in_db(db: &[u8], needle: &[u8]) -> Option<String> {
    let mut pos = 0usize;
    let mut guard = 0usize;
    while guard < 16 && pos < db.len() {
        guard += 1;
        let at = find_sub(&db[pos..], needle)?;
        let at = pos + at;
        pos = at + needle.len();
        // String layout: 0x0b marker, ULEB length (0x20 = 32), md5 bytes,
        // then the next string: osu file name.
        if at < 2 || db[at - 2] != 0x0b || db[at - 1] != 0x20 {
            continue;
        }
        let q0 = at + 32;
        if q0 >= db.len() || db[q0] != 0x0b {
            continue;
        }
        let mut q = q0 + 1;
        let mut len = 0usize;
        let mut sh = 0u32;
        while q < db.len() && sh <= 28 {
            let b = db[q];
            q += 1;
            len |= ((b & 0x7f) as usize) << sh;
            if b & 0x80 == 0 {
                break;
            }
            sh += 7;
        }
        if len == 0 || len > 512 || q + len > db.len() {
            continue;
        }
        let name = String::from_utf8_lossy(&db[q..q + len]).to_string();
        if name.len() >= 4 && name[name.len() - 4..].eq_ignore_ascii_case(".osu") {
            return Some(name);
        }
    }
    None
}

fn find_sub(hay: &[u8], needle: &[u8]) -> Option<usize> {
    if needle.is_empty() || hay.len() < needle.len() {
        return None;
    }
    hay.windows(needle.len()).position(|w| w == needle)
}

fn md5_hex_file(path: &Path) -> Option<String> {
    use md5::{Digest, Md5};
    let bytes = fs::read(path).ok()?;
    let mut h = Md5::new();
    h.update(&bytes);
    let digest = h.finalize();
    let mut s = String::with_capacity(32);
    for b in digest {
        s.push_str(&format!("{:02x}", b));
    }
    Some(s)
}

fn scan_songs_for_md5(songs_dir: &Path, want: &str) -> Option<PathBuf> {
    let rd = fs::read_dir(songs_dir).ok()?;
    let mut checked = 0usize;
    for e in rd.flatten() {
        let folder = e.path();
        if !folder.is_dir() {
            continue;
        }
        let Ok(sub) = fs::read_dir(&folder) else {
            continue;
        };
        for f in sub.flatten() {
            let p = f.path();
            if !p.is_file() {
                continue;
            }
            let name = p.file_name().map(|s| s.to_string_lossy().to_ascii_lowercase()).unwrap_or_default();
            if !name.ends_with(".osu") {
                continue;
            }
            checked += 1;
            if checked > 40_000 {
                return None;
            }
            if let Some(h) = md5_hex_file(&p) {
                if h.eq_ignore_ascii_case(want) {
                    return Some(p);
                }
            }
        }
    }
    None
}

/// Finds the `.osu` file whose MD5 matches the replay's beatmap hash.
pub fn find_map(osu_dir: &Path, songs_dir: &Path, md5: &str) -> Option<PathBuf> {
    let want = md5.to_ascii_lowercase();
    if let Ok(meta) = fs::metadata(osu_dir.join("osu!.db")) {
        if meta.len() <= 256 << 20 {
            if let Ok(db) = fs::read(osu_dir.join("osu!.db")) {
                for needle in [want.as_bytes().to_vec(), want.to_ascii_uppercase().into_bytes()] {
                    if let Some(name) = find_filename_in_db(&db, &needle) {
                        if let Some(path) = find_osu_by_filename_ci(songs_dir, &name) {
                            return Some(path);
                        }
                    }
                }
            }
        }
    }
    scan_songs_for_md5(songs_dir, &want)
}

// ------------------------------------------------------------------ analysis

fn track_nearest(track: &[(f64, f32, f32)], t: f64, max_dt: f64) -> Option<(f32, f32)> {
    if track.is_empty() {
        return None;
    }
    let idx = track.partition_point(|p| p.0 < t);
    let mut best: Option<(f64, (f32, f32))> = None;
    for i in [idx.saturating_sub(1), idx.min(track.len() - 1)] {
        let p = track[i];
        let dt = (p.0 - t).abs();
        if dt <= max_dt && best.map(|b| dt < b.0).unwrap_or(true) {
            best = Some((dt, (p.1, p.2)));
        }
    }
    best.map(|b| b.1)
}

/// Approximate cursor position uncertainty (osu! px) at map time `t` from the
/// replay frame cadence and local cursor speed: `speed * (neighbour_gap / 2)
/// + 0.5 px`. Replay frames are sampled at ~60 Hz (quantised), so fast flicks
/// carry a larger uncertainty between frames.
fn frame_uncertainty(track: &[(f64, f32, f32)], t: f64) -> Option<f32> {
    if track.is_empty() {
        return None;
    }
    let idx = track.partition_point(|p| p.0 < t);
    let mut ci = idx.min(track.len() - 1);
    if idx > 0 && (track[idx - 1].0 - t).abs() < (track[ci].0 - t).abs() {
        ci = idx - 1;
    }
    let cur = track[ci];
    if (cur.0 - t).abs() > 120.0 {
        return None;
    }
    let mut speed = 0.0f64; // osu px per map-time ms
    let mut gap = 0.0f64;
    if ci > 0 {
        let p = track[ci - 1];
        let dt = cur.0 - p.0;
        if dt > 0.05 && dt < 200.0 {
            let d = ((cur.1 - p.1).powi(2) + (cur.2 - p.2).powi(2)).sqrt() as f64;
            speed = speed.max(d / dt);
            gap += dt;
        }
    }
    if ci + 1 < track.len() {
        let n = track[ci + 1];
        let dt = n.0 - cur.0;
        if dt > 0.05 && dt < 200.0 {
            let d = ((n.1 - cur.1).powi(2) + (n.2 - cur.2).powi(2)).sqrt() as f64;
            speed = speed.max(d / dt);
            gap += dt;
        }
    }
    let unc = speed * gap * 0.5 + 0.5;
    Some(unc.clamp(0.5, 250.0) as f32)
}

fn peak_between(track: &[(f64, f32, f32)], from: f64, to: f64, speed: f64) -> Option<f32> {
    if to <= from || track.len() < 2 {
        return None;
    }
    let speed = if speed.is_finite() && speed > 0.0 {
        speed
    } else {
        1.0
    };
    let start = track.partition_point(|p| p.0 < from);
    let mut peak = 0.0f32;
    let mut prev: Option<(f64, f32, f32)> = None;
    let mut count = 0usize;
    for &p in track.iter().skip(start) {
        if p.0 > to || count > 4000 {
            break;
        }
        count += 1;
        if let Some((pt, px, py)) = prev {
            // Track times are in map time; convert to real seconds for velocity.
            let dt = ((p.0 - pt) / 1000.0) / speed;
            if dt >= 0.001 && dt < 0.5 {
                let dx = p.1 - px;
                let dy = p.2 - py;
                let v = ((dx * dx + dy * dy).sqrt() as f32) / dt as f32;
                if v.is_finite() && v > peak && v < 30_000.0 {
                    peak = v;
                }
            }
        }
        prev = Some(p);
    }
    if peak > 50.0 {
        Some((peak * 10.0).round() / 10.0)
    } else {
        None
    }
}

fn round2(v: f32) -> f32 {
    (v * 100.0).round() / 100.0
}
fn round3(v: f32) -> f32 {
    (v * 1000.0).round() / 1000.0
}

#[derive(Clone, Copy)]
struct Press {
    t: f64,
    x: f32,
    y: f32,
}

/// Extracts key press/release transitions from decoded replay frames (lower
/// four key bits; K1/K2 = 1/2, K3/K4 = 4/8). Positions are clamped to the
/// playfield; events are chronological and capped at 20k entries.
pub fn click_events_from_frames(frames: &[Frame]) -> Vec<ClickEvent> {
    let mut out: Vec<ClickEvent> = Vec::new();
    let mut prev = 0u32;
    for fr in frames {
        let keys = fr.keys & 0x0F;
        let changed = keys ^ prev;
        if changed != 0 {
            let x = fr.x.clamp(0.0, 512.0);
            let y = fr.y.clamp(0.0, 384.0);
            for bit in [1u32, 2, 4, 8] {
                if changed & bit != 0 {
                    out.push(ClickEvent {
                        t: fr.time_ms,
                        x,
                        y,
                        key: bit,
                        down: keys & bit != 0,
                    });
                    if out.len() >= 20_000 {
                        return out;
                    }
                }
            }
        }
        prev = keys;
    }
    out
}

/// Builds a cursor trajectory in osu! pixels (512 x 384) on the map-time
/// axis from decoded replay frames, dropping dummy/out-of-field samples and
/// downsampling to at most `max_points` while keeping the last point.
pub fn cursor_track_from_frames(frames: &[Frame], max_points: usize) -> Vec<CursorPoint> {
    let mut pts: Vec<CursorPoint> = Vec::new();
    let mut last_t = f64::NEG_INFINITY;
    for fr in frames {
        if !(0.0..=512.0).contains(&fr.x) || !(0.0..=384.0).contains(&fr.y) {
            continue;
        }
        if fr.time_ms < last_t {
            continue;
        }
        last_t = fr.time_ms;
        pts.push(CursorPoint {
            t: fr.time_ms,
            x: fr.x,
            y: fr.y,
        });
    }
    if max_points > 0 && pts.len() > max_points {
        let step = (pts.len() as f64 / max_points as f64).ceil().max(1.0) as usize;
        let mut out: Vec<CursorPoint> = Vec::with_capacity(max_points + 1);
        for (i, p) in pts.iter().enumerate() {
            if i % step == 0 || i + 1 == pts.len() {
                out.push(*p);
            }
        }
        out
    } else {
        pts
    }
}

/// Builds per-note records from decoded replay frames and the parsed beatmap.
///
/// Per-note judgements are an *estimate* derived from replay key transitions
/// and cursor positions; the `.osr` file has no per-object judgement. The
/// stable hit-window/leniency rules from `beatmap.rs` are applied.
pub fn analyze_frames(
    frames: &[Frame],
    map: &ParsedMap,
    map_name: &str,
) -> Vec<AnalyzerNote> {
    let mut presses: Vec<Press> = Vec::new();
    let mut track: Vec<(f64, f32, f32)> = Vec::new();
    let mut prev_keys = 0u32;
    let mut end_t = f64::NEG_INFINITY;
    for fr in frames {
        let t = fr.time_ms;
        if t > end_t {
            end_t = t;
        }
        let keys = fr.keys & 0x0F;
        if (keys & !prev_keys) != 0 {
            presses.push(Press {
                t,
                x: fr.x,
                y: fr.y,
            });
        }
        let valid_pos = (0.0..=512.0).contains(&fr.x) && (0.0..=384.0).contains(&fr.y);
        if valid_pos && track.last().map(|p| t >= p.0).unwrap_or(true) {
            track.push((t, fr.x, fr.y));
        }
        prev_keys = keys;
    }
    if !end_t.is_finite() {
        return Vec::new();
    }

    let win50 = map.win50 as f64;
    let mut notes: Vec<AnalyzerNote> = Vec::new();
    let mut pi = 0usize;
    let mut last_obj: Option<(f32, f32, f64)> = None;
    let mut prev_time: Option<f64> = None;

    let stop_after = end_t + win50 + 30.0;
    for obj in &map.objects {
        // Objects that never started playing (failed/quit replay) are not misses.
        if obj.time_ms > stop_after {
            break;
        }
        while pi < presses.len() && presses[pi].t < obj.time_ms - win50 {
            pi += 1;
        }

        // First press inside the 50 window that lands inside the object circle
        // and produces a stable judgement. Miss-clicks outside the circle do not
        // consume the object (stable allows another click later in the window).
        let mut matched: Option<Press> = None;
        let mut scan = pi;
        while scan < presses.len() && presses[scan].t <= obj.time_ms + win50 {
            let p = presses[scan];
            if p.t >= obj.time_ms - win50 {
                let dx = p.x - obj.x;
                let dy = p.y - obj.y;
                let dist = (dx * dx + dy * dy).sqrt();
                let err = p.t - obj.time_ms;
                if dist <= obj.radius && map.judge(obj.kind, err).is_some() {
                    matched = Some(p);
                    pi = scan + 1;
                    break;
                }
            }
            scan += 1;
        }

        let (jump_dist, jump_time) = match last_obj {
            Some((px, py, pt)) => {
                let d = ((obj.x - px).powi(2) + (obj.y - py).powi(2)).sqrt();
                (round2(d), round2((obj.time_ms - pt).max(0.0) as f32))
            }
            None => (0.0, 0.0),
        };

        if let Some(p) = matched {
            let err = p.t - obj.time_ms;
            let dx = p.x - obj.x;
            let dy = p.y - obj.y;
            let aim_px = (dx * dx + dy * dy).sqrt();
            let aim_r = aim_px / obj.radius.max(1.0);
            let aim_uncertainty_px = frame_uncertainty(&track, p.t).map(round2);
            let peak = prev_time
                .map(|pt| peak_between(&track, pt, p.t, map.speed))
                .unwrap_or(None);
            let verdict = map.judge(obj.kind, err).unwrap_or("miss");
            let err_f = err as f32;
            let reason = if verdict == "miss" {
                "unknown"
            } else if aim_r > 0.85 {
                "edge"
            } else if err_f > 0.0 {
                "late"
            } else if err_f < 0.0 {
                "early"
            } else {
                ""
            };
            notes.push(AnalyzerNote {
                index: notes.len() as u32,
                time_ms: (obj.time_ms * 10.0).round() / 10.0,
                kind: obj.kind.as_str().to_string(),
                x: round2(obj.x),
                y: round2(obj.y),
                radius: obj.radius,
                timing_ms: if verdict == "miss" {
                    None
                } else {
                    Some((err_f * 10.0).round() / 10.0)
                },
                aim_px: Some(round2(aim_px)),
                aim_r: Some(round3(aim_r)),
                aim_dx: Some(round2(dx)),
                aim_dy: Some(round2(dy)),
                aim_uncertainty_px,
                jump_dist,
                jump_time,
                peak_speed: peak,
                verdict: verdict.into(),
                reason: reason.into(),
            });
            if verdict != "miss" {
                prev_time = Some(p.t);
            }
        } else {
            let pos = track_nearest(&track, obj.time_ms, 120.0);
            let aim_uncertainty_px = frame_uncertainty(&track, obj.time_ms).map(round2);
            let (aim_px, aim_r, aim_dx, aim_dy) = match pos {
                Some((cx, cy)) => {
                    let dx = cx - obj.x;
                    let dy = cy - obj.y;
                    let dist = (dx * dx + dy * dy).sqrt();
                    (
                        Some(round2(dist)),
                        Some(round3(dist / obj.radius.max(1.0))),
                        Some(round2(dx)),
                        Some(round2(dy)),
                    )
                }
                None => (None, None, None, None),
            };
            // Evidence class only: cursor distance beyond the circle radius
            // after subtracting position uncertainty. Not a proven cause of
            // the miss (timing/key/notelock remain unknown from this alone).
            let reason = match (aim_px, aim_uncertainty_px) {
                (Some(d), Some(u)) if d - u > obj.radius => "not_reached",
                _ => "unknown",
            };
            notes.push(AnalyzerNote {
                index: notes.len() as u32,
                time_ms: (obj.time_ms * 10.0).round() / 10.0,
                kind: obj.kind.as_str().to_string(),
                x: round2(obj.x),
                y: round2(obj.y),
                radius: obj.radius,
                timing_ms: None,
                aim_px,
                aim_r,
                aim_dx,
                aim_dy,
                aim_uncertainty_px,
                jump_dist,
                jump_time,
                peak_speed: None,
                verdict: "miss".into(),
                reason: reason.into(),
            });
        }
        last_obj = Some((obj.x, obj.y, obj.time_ms));
    }
    let _ = map_name;
    notes
}

fn public_accuracy(h: &ReplayHeader) -> f32 {
    let total = h.count300 as f64 + h.count100 as f64 + h.count50 as f64 + h.count_miss as f64;
    if total <= 0.0 {
        return 0.0;
    }
    let got = 300.0 * h.count300 as f64 + 100.0 * h.count100 as f64 + 50.0 * h.count50 as f64;
    ((got / (300.0 * total)) * 10000.0).round() as f32 / 100.0
}

/// Full analysis of one replay file.
pub fn analyze_file(
    path: &Path,
    osu_dir: &Path,
    songs_dir: &Path,
    area: Option<&TabletAreaPrefs>,
) -> Result<AnalyzerReport, String> {
    let meta = fs::metadata(path).map_err(|_| "open".to_string())?;
    if meta.len() < 32 || meta.len() > MAX_FILE {
        return Err("size".into());
    }
    let data = fs::read(path).map_err(|_| "open".to_string())?;
    let hdr = parse_osr(&data).ok_or_else(|| "format".to_string())?;
    if hdr.mode != 0 {
        return Err("mode".into());
    }
    let raw = decompress_replay(&data[hdr.replay_start..hdr.replay_end])
        .ok_or_else(|| "lzma".to_string())?;
    let map_path = find_map(osu_dir, songs_dir, &hdr.beatmap_md5)
        .ok_or_else(|| "map_not_found".to_string())?;
    let map = beatmap::parse(&map_path, hdr.mods).ok_or_else(|| "map_parse".to_string())?;

    let meta_info = crate::pp_engine::parse_osu_meta(&map_path);
    let map_name = match &meta_info {
        Some(m) => format!(
            "{} - {} [{}]",
            m.artist.trim(),
            m.title.trim(),
            m.version.trim()
        ),
        None => map_path
            .file_name()
            .map(|s| s.to_string_lossy().to_string())
            .unwrap_or_default(),
    };

    // Frames are decoded after the map is known so the legacy beatmap timing
    // offset (24 ms for format < v5) matches the object times.
    let frames = parse_frames(&raw, map.timing_offset_ms);
    if frames.len() < 20 {
        return Err("empty".into());
    }
    let notes = analyze_frames(&frames, &map, &map_name);

    let mut a: Analyzer = summarize(&notes, false, &map_name, area);
    a.source = "replay".into();
    a.player = hdr.player.clone();
    a.mods = crate::pp_engine::mods_to_string(hdr.mods);
    a.score = hdr.score as i64;
    a.accuracy = public_accuracy(&hdr);
    a.replay_file = path
        .file_name()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_default();
    a.win300 = map.win300;
    a.win100 = map.win100;
    a.win50 = map.win50;
    a.ar = map.ar;
    a.approach_ms = map.approach_ms;
    a.metric_version = crate::model::ANALYZER_METRIC_VERSION;
    // Per-note verdicts are estimates reconstructed from replay frames; the
    // summary counts stay consistent with `notes`; official `.osr` header
    // counters are exposed separately in quality metadata for comparison.
    a.quality = super::live::build_quality(
        &notes,
        "estimated",
        "replay_frames",
        "replay_frames",
        Some((
            hdr.count300 as u32,
            hdr.count100 as u32,
            hdr.count50 as u32,
            hdr.count_miss as u32,
        )),
    );
    let _ = hdr.max_combo;
    let cursor_track = cursor_track_from_frames(&frames, 12_000);
    let clicks = click_events_from_frames(&frames);
    let clicks_source = if clicks.is_empty() {
        String::new()
    } else {
        "replay_frames".to_string()
    };
    Ok(AnalyzerReport {
        summary: a,
        notes,
        notes_total: None,
        notes_archived: None,
        cursor_track,
        clicks,
        clicks_source,
    })
}

/// Reads, parses and decompresses a replay into frames (test / diagnostic helper).
/// Old beatmap timing offsets require the `.osu` format version; use this when
/// the map is not known/needed.
#[allow(dead_code)]
pub fn load_frames(path: &Path) -> Option<(ReplayHeader, Vec<Frame>)> {
    let data = fs::read(path).ok()?;
    let hdr = parse_osr(&data)?;
    let raw = decompress_replay(&data[hdr.replay_start..hdr.replay_end])?;
    Some((hdr, parse_frames(&raw, 0.0)))
}

/// Picks the most recent replay for the just-played beatmap (falls back to the
/// newest `.osr`) and analyzes it.
pub fn analyze_latest(
    osu_dir: &Path,
    songs_dir: &Path,
    prefer_md5: &str,
    area: Option<&TabletAreaPrefs>,
) -> Result<AnalyzerReport, String> {
    let replays_dir = osu_dir.join("Replays");
    let rd = fs::read_dir(&replays_dir).map_err(|_| "replays_not_found".to_string())?;
    let mut files: Vec<(SystemTime, PathBuf)> = Vec::new();
    for e in rd.flatten() {
        let p = e.path();
        if p.extension()
            .and_then(|s| s.to_str())
            .map(|s| s.eq_ignore_ascii_case("osr"))
            .unwrap_or(false)
            && p.is_file()
        {
            let mtime = e
                .metadata()
                .and_then(|m| m.modified())
                .unwrap_or(SystemTime::UNIX_EPOCH);
            files.push((mtime, p));
        }
    }
    if files.is_empty() {
        return Err("replays_not_found".into());
    }
    files.sort_by(|a, b| b.0.cmp(&a.0));
    let want = prefer_md5.trim().to_ascii_lowercase();
    let mut chosen: Option<PathBuf> = None;
    if !want.is_empty() {
        for (_, p) in files.iter().take(40) {
            let Ok(meta) = fs::metadata(p) else { continue };
            if meta.len() < 32 || meta.len() > MAX_FILE {
                continue;
            }
            let Ok(data) = fs::read(p) else { continue };
            if let Some(h) = parse_osr(&data) {
                if h.beatmap_md5.eq_ignore_ascii_case(&want) {
                    chosen = Some(p.clone());
                    break;
                }
            }
        }
    }
    let path = match chosen {
        Some(p) => p,
        None if !want.is_empty() => return Err("replay_not_found_for_map".into()),
        None => files[0].1.clone(),
    };
    analyze_file(&path, osu_dir, songs_dir, area)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn legacy_frames_skip_seed_and_remove_dummy_frames() {
        let raw = b"0|256|-500|0,-1|256|-500|0,-290|230.6667|123.6667|1,16|231.3333|123.3333|1,-12345|0|0|0,";
        let frames = parse_frames(raw, 0.0);
        assert_eq!(frames.len(), 2);
        assert!((frames[0].time_ms - (-291.0)).abs() < 1e-6);
        assert!((frames[0].x - 230.6667).abs() < 0.01);
        assert_eq!(frames[0].keys, 1);
        assert!((frames[1].time_ms - (-275.0)).abs() < 1e-6);
        assert_eq!(frames[1].keys, 1);
    }

    #[test]
    fn legacy_frames_drop_backwards_time_and_apply_offset() {
        // Times: 0, 10, 5 (backwards), 30. The backwards frame is dropped.
        let raw = b"0|256|192|0,10|260|192|0,-5|270|192|1,25|300|192|0";
        let frames = parse_frames(raw, 24.0);
        let times: Vec<f64> = frames.iter().map(|f| f.time_ms).collect();
        assert_eq!(times, vec![24.0, 34.0, 54.0]);
    }

    #[test]
    fn legacy_frames_accept_fractional_delta_rounded() {
        let raw = b"0|100|100|0,10.4|110|100|0";
        let frames = parse_frames(raw, 0.0);
        assert_eq!(frames.len(), 2);
        assert!((frames[1].time_ms - 10.0).abs() < 1e-6);
    }

    #[test]
    fn click_events_track_press_and_release_transitions() {
        let mk = |t: f64, keys: u32| Frame {
            time_ms: t,
            x: 200.0,
            y: 150.0,
            keys,
        };
        // key1 down, stays down, key2 down, both up.
        let frames = [mk(0.0, 0), mk(100.0, 1), mk(116.0, 1), mk(132.0, 3), mk(200.0, 0)];
        let clicks = click_events_from_frames(&frames);
        assert_eq!(clicks.len(), 4);
        assert!(clicks[0].down && clicks[0].key == 1 && (clicks[0].t - 100.0).abs() < 1e-6);
        assert!(clicks[1].down && clicks[1].key == 2 && (clicks[1].t - 132.0).abs() < 1e-6);
        assert!(!clicks[2].down && clicks[2].key == 1 && (clicks[2].t - 200.0).abs() < 1e-6);
        assert!(!clicks[3].down && clicks[3].key == 2 && (clicks[3].t - 200.0).abs() < 1e-6);
    }

    #[test]
    fn cursor_track_filters_and_downsamples() {
        let mut frames: Vec<Frame> = Vec::new();
        for i in 0..10 {
            frames.push(Frame {
                time_ms: (i as f64) * 16.0,
                x: 100.0 + i as f32 * 10.0,
                y: 200.0,
                keys: 0,
            });
        }
        // Out-of-field frame is dropped from the trajectory.
        frames.push(Frame {
            time_ms: 200.0,
            x: 900.0,
            y: 900.0,
            keys: 0,
        });
        let track = cursor_track_from_frames(&frames, 100);
        assert_eq!(track.len(), 10);
        assert_eq!(track[0].x, 100.0);
        assert_eq!(track[9].x, 190.0);
        let small = cursor_track_from_frames(&frames, 5);
        assert!(small.len() <= 6);
        assert!(small.len() >= 2);
        assert_eq!(small.last().unwrap().x, 190.0);
        // Downsampled points stay monotonic in time.
        for w in small.windows(2) {
            assert!(w[1].t >= w[0].t);
        }
    }

    #[test]
    fn frame_uncertainty_scales_with_speed() {
        let still = [(0.0, 100.0, 100.0), (16.0, 100.0, 100.0), (32.0, 100.0, 100.0)];
        let fast = [(0.0, 100.0, 100.0), (16.0, 140.0, 100.0), (32.0, 180.0, 100.0)];
        let u_still = frame_uncertainty(&still, 16.0).unwrap();
        let u_fast = frame_uncertainty(&fast, 16.0).unwrap();
        assert!(u_still < 1.0, "u_still={u_still}");
        // 40 px / 16 ms = 2.5 px/ms; neighbour gap = 16 + 16 = 32 ms.
        // 2.5 * 32 * 0.5 + 0.5 = 40.5 px.
        assert!((u_fast - 40.5).abs() < 1.0, "u_fast={u_fast}");
    }

    fn temp_map(name: &str, body: &str) -> std::path::PathBuf {
        let dir = std::env::temp_dir().join(format!(
            "aura_replay_test_{}_{}",
            std::process::id(),
            name
        ));
        let _ = std::fs::create_dir_all(&dir);
        let path = dir.join("m.osu");
        std::fs::write(&path, body).unwrap();
        path
    }

    #[test]
    fn analyze_frames_applies_stable_windows_and_slider_leniency() {
        let circle_map = temp_map(
            "circle",
            "osu file format v14\n[General]\nMode: 0\n[Difficulty]\nCircleSize: 4\nOverallDifficulty: 8\n[HitObjects]\n256,192,1000,1,0,0:0:0:0:\n",
        );
        let slider_map = temp_map(
            "slider",
            "osu file format v14\n[General]\nMode: 0\n[Difficulty]\nCircleSize: 4\nOverallDifficulty: 8\n[HitObjects]\n256,192,1000,2,0,L|300:192,1,100\n",
        );
        // Press at 1100 ms -> error +100 ms. OD8 windows: 32/76/120.
        let raw = b"0|256|192|0,1100|256|192|1,1400|256|192|0";
        let frames = parse_frames(raw, 0.0);
        assert_eq!(frames.len(), 3);

        let cm = beatmap::parse(&circle_map, 0).unwrap();
        let cn = analyze_frames(&frames, &cm, "c");
        assert_eq!(cn.len(), 1);
        assert_eq!(cn[0].verdict, "50");
        assert!((cn[0].timing_ms.unwrap() - 100.0).abs() < 0.01);

        // Slider head within the 50 window is 300 due to stable slider leniency.
        let sm = beatmap::parse(&slider_map, 0).unwrap();
        let sn = analyze_frames(&frames, &sm, "s");
        assert_eq!(sn.len(), 1);
        assert_eq!(sn[0].verdict, "300");

        // ScoreV2 removes slider leniency -> normal 50 verdict.
        let sv2 = beatmap::parse(&slider_map, 1 << 29).unwrap();
        let svn = analyze_frames(&frames, &sv2, "s2");
        assert_eq!(svn[0].verdict, "50");

        // Press exactly on the 300 boundary is not a 300 (strict `<`).
        let edge_raw = b"0|256|192|0,1032|256|192|1,1400|256|192|0";
        let edge_frames = parse_frames(edge_raw, 0.0);
        let ce = analyze_frames(&edge_frames, &cm, "c");
        assert_eq!(ce[0].verdict, "100");
    }

    #[test]
    fn dt_replay_frames_share_map_time_with_objects() {
        // Replay frames are recorded in map time: DT at 60 fps gives ~25 ms
        // frame deltas, HT ~12.5 ms. Objects must not be divided by speed.
        let map_path = temp_map(
            "dt",
            "osu file format v14\n[General]\nMode: 0\n[Difficulty]\nCircleSize: 4\nOverallDifficulty: 8\n[HitObjects]\n256,192,1000,1,0,0:0:0:0:\n",
        );
        let map = beatmap::parse(&map_path, 64).unwrap(); // DT
        assert!((map.objects[0].time_ms - 1000.0).abs() < 1e-6);
        // 25 ms DT frame cadence in map time; press on the object at 1000 ms.
        let mut raw = String::from("0|256|192|0");
        for i in 1..=42 {
            let keys = if i == 40 { 1 } else { 0 };
            raw.push_str(&format!(",25|256|192|{keys}"));
        }
        let frames = parse_frames(raw.as_bytes(), 0.0);
        assert!((frames[40].time_ms - 1000.0).abs() < 1e-6);
        let notes = analyze_frames(&frames, &map, "dt");
        assert_eq!(notes.len(), 1);
        assert_eq!(notes[0].verdict, "300");
        assert!(notes[0].timing_ms.unwrap().abs() < 0.01);
    }

    #[test]
    fn analyze_frames_miss_when_press_is_outside_the_circle() {
        let map_path = temp_map(
            "outside",
            "osu file format v14\n[General]\nMode: 0\n[Difficulty]\nCircleSize: 4\nOverallDifficulty: 8\n[HitObjects]\n256,192,1000,1,0,0:0:0:0:\n",
        );
        let map = beatmap::parse(&map_path, 0).unwrap();
        let raw = b"0|450|300|0,1000|450|300|1,1300|450|300|0";
        let frames = parse_frames(raw, 0.0);
        let notes = analyze_frames(&frames, &map, "m");
        assert_eq!(notes.len(), 1);
        assert_eq!(notes[0].verdict, "miss");
        assert!(notes[0].timing_ms.is_none());
    }

    #[test]
    fn parses_and_analyzes_newest_local_replay_if_present() {
        let replays = Path::new(r"H:\osu!\Replays");
        let songs = Path::new(r"H:\osu!\Songs");
        if !replays.is_dir() || !songs.is_dir() {
            return;
        }
        let mut newest: Option<(SystemTime, PathBuf)> = None;
        if let Ok(rd) = fs::read_dir(replays) {
            for e in rd.flatten() {
                let p = e.path();
                if p.extension().map(|s| s.eq_ignore_ascii_case("osr")).unwrap_or(false) {
                    let m = e.metadata().and_then(|m| m.modified()).unwrap_or(SystemTime::UNIX_EPOCH);
                    if newest.as_ref().map(|n| m > n.0).unwrap_or(true) {
                        newest = Some((m, p));
                    }
                }
            }
        }
        let Some((_, path)) = newest else { return };
        let data = fs::read(&path).expect("read replay");
        let hdr = parse_osr(&data).expect("osr header");
        assert_eq!(hdr.mode, 0);
        assert_eq!(hdr.beatmap_md5.len(), 32);
        let raw = decompress_replay(&data[hdr.replay_start..hdr.replay_end]).expect("lzma");
        let frames = parse_frames(&raw, 0.0);
        assert!(frames.len() > 20, "frames: {}", frames.len());
        let rep = analyze_file(&path, Path::new(r"H:\osu!"), songs, None).expect("replay analysis");
        assert_eq!(rep.summary.source, "replay");
        assert!(!rep.notes.is_empty());
        assert!(!rep.summary.mods.is_empty());
        assert!(rep.summary.win50 > 0.0);
        eprintln!(
            "replay {} frames={} notes={} hits={} misses={} score={} mods={} aimMeanR={} aimP90={} edge={} sigma={} mean={}",
            path.display(),
            frames.len(),
            rep.notes.len(),
            rep.summary.hits,
            rep.summary.misses,
            rep.summary.score,
            rep.summary.mods,
            rep.summary.aim_mean_r,
            rep.summary.aim_p90_r,
            rep.summary.edge_share,
            rep.summary.timing_sigma,
            rep.summary.timing_mean
        );
    }
}
