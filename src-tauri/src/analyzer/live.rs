use super::beatmap::{self, HitObject, ParsedMap};
use super::history::{HistoryEntry, SessionRaw, MIN_NOTES_TO_ARCHIVE};
use super::{cursor, tablet};
use crate::hub::AppState;
use crate::model::{
    Analyzer, AnalyzerNote, AnalyzerQuality, AnalyzerReport, ClickEvent, CursorPoint, DetectResult,
    TabletAdvice, TabletAreaPrefs, ANALYZER_METRIC_VERSION,
};
use std::collections::HashMap;
use std::path::Path;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Manager, State};

/// Cached aggregate tablet advice (all sessions + current live + replay view).
pub struct AdviceCache {
    pub at: Instant,
    pub advice: TabletAdvice,
}

impl Default for AdviceCache {
    fn default() -> Self {
        let at = Instant::now()
            .checked_sub(Duration::from_secs(120))
            .unwrap_or_else(Instant::now);
        AdviceCache {
            at,
            advice: TabletAdvice::default(),
        }
    }
}

pub struct Feed<'a> {
    pub playing: bool,
    pub play_time: i32,
    /// Judgement/audio clock (falls back to play_time if unavailable).
    pub audio_time: Option<i32>,
    pub retries: i32,
    pub mods: u32,
    pub folder: &'a str,
    pub osu_file: &'a str,
    pub map_md5: &'a str,
    pub map_title: &'a str,
    pub songs_dir: &'a Path,
    pub hit_errors: &'a [i32],
    /// Official stable counters from memory at this tick: (300, 100, 50, miss).
    pub official: (i32, i32, i32, i32),
    pub now: Instant,
    pub pid: u32,
}

pub struct AnalyzerSession {
    sig: String,
    map_title: String,
    map_md5: String,
    map: Option<ParsedMap>,
    map_cache: HashMap<String, ParsedMap>,
    next_index: usize,
    prev_errors_len: usize,
    last_play_time: i32,
    /// Last judgement-clock value used for object matching (audio clock).
    last_clock: i32,
    retries: i32,
    active: bool,
    /// Set when a new map/attempt started (used to clear the replay view).
    began: bool,
    /// Already copied into the persistent history (or dismissed as too short).
    archived: bool,
    notes: Vec<AnalyzerNote>,
    /// Centre and real time of the last resolved object (hit or miss).
    last_obj: Option<(f32, f32, f64)>,
    prev_press_instant: Option<Instant>,
    /// Last seen hit_errors length, kept even while idle (for reset).
    seen_errors_len: usize,
    /// Latest official stable counters from memory: (300, 100, 50, miss).
    official: [u32; 4],
    /// Which memory clock is currently used ("memory_audio_time"/"memory_play_time").
    clock_source: String,
    /// Raw capture metadata archived with the session (map/mods/clock/errors/env).
    raw: SessionRaw,
    /// Decimated cursor trajectory in osu! px on map time (~30 Hz, bounded).
    cursor_track: Vec<CursorPoint>,
}

impl Default for AnalyzerSession {
    fn default() -> Self {
        AnalyzerSession {
            sig: String::new(),
            map_title: String::new(),
            map_md5: String::new(),
            map: None,
            map_cache: HashMap::new(),
            next_index: 0,
            prev_errors_len: 0,
            last_play_time: 0,
            last_clock: 0,
            retries: i32::MIN,
            active: false,
            began: false,
            archived: false,
            notes: Vec::new(),
            last_obj: None,
            prev_press_instant: None,
            seen_errors_len: 0,
            official: [0; 4],
            clock_source: String::new(),
            raw: SessionRaw::current_env(),
            cursor_track: Vec::new(),
        }
    }
}

fn round2(v: f32) -> f32 {
    (v * 100.0).round() / 100.0
}

fn round3(v: f32) -> f32 {
    (v * 1000.0).round() / 1000.0
}

pub(super) fn build_quality(
    notes: &[AnalyzerNote],
    label: &str,
    clock_source: &str,
    notes_source: &str,
    official: Option<(u32, u32, u32, u32)>,
) -> AnalyzerQuality {
    let hits = notes.iter().filter(|n| n.verdict != "miss").count() as u32;
    let est_notes = notes.len() as u32;
    let timed = notes
        .iter()
        .filter(|n| n.verdict != "miss")
        .filter(|n| n.timing_ms.map(|v| v.is_finite()).unwrap_or(false))
        .count();
    let aims = notes
        .iter()
        .filter(|n| n.verdict != "miss")
        .filter(|n| n.aim_r.map(|v| v.is_finite()).unwrap_or(false))
        .count();
    let mut q = AnalyzerQuality {
        label: label.to_string(),
        clock_source: clock_source.to_string(),
        notes_source: notes_source.to_string(),
        counts_match: None,
        official_notes: None,
        official_hits: None,
        official_misses: None,
        estimated_notes: est_notes,
        estimated_hits: hits,
        estimated_misses: est_notes - hits,
        flags: Vec::new(),
    };
    if let Some((c300, c100, c50, miss)) = official {
        let official_hits = c300 + c100 + c50;
        let official_notes = official_hits + miss;
        q.official_notes = Some(official_notes);
        q.official_hits = Some(official_hits);
        q.official_misses = Some(miss);
        q.counts_match = Some(
            official_notes == est_notes && official_hits == hits && miss == est_notes - hits,
        );
    }
    if label != "demo" {
        match q.counts_match {
            Some(false) => q.flags.push("counts_mismatch".into()),
            None => q.flags.push("counts_unknown".into()),
            Some(true) => {}
        }
        if timed == 0 {
            q.flags.push("timing_missing".into());
        } else if timed < super::stats::MIN_SAMPLES_OK {
            q.flags.push("timing_insufficient".into());
        }
        if hits > 0 && aims == 0 {
            q.flags.push("cursor_missing".into());
        }
        if clock_source == "memory_audio_time" || clock_source == "memory_play_time" {
            q.flags.push("live_clock_unverified".into());
        }
        if notes_source == "live_memory" {
            q.flags.push("live_events_unverified".into());
        }
        if notes_source == "replay_frames" {
            q.flags.push("replay_frame_quantization".into());
        }
    }
    q
}

/// Builds the summary shown in the overlay and the report window.
pub fn summarize(
    notes: &[AnalyzerNote],
    active: bool,
    map_name: &str,
    area: Option<&TabletAreaPrefs>,
) -> Analyzer {
    let hits: Vec<&AnalyzerNote> = notes.iter().filter(|n| n.verdict != "miss").collect();
    let timed: Vec<f32> = hits.iter().filter_map(|n| n.timing_ms).collect();
    let ts = super::stats::timing_stats(&timed);
    let timing_mean = ts.mean_ms as f32;
    let timing_sigma = ts.sigma_ms as f32;
    let ur = ts.ur as f32;
    let aims: Vec<f32> = hits.iter().filter_map(|n| n.aim_r).collect();
    let aim_mean = if aims.is_empty() {
        0.0
    } else {
        aims.iter().sum::<f32>() / aims.len() as f32
    };
    let aim_p90 = super::stats::percentile(&aims, 0.90).unwrap_or(0.0) as f32;
    // Early/late are factual signs of the timing error (late = positive,
    // early = negative); an exact zero is neither. Any dead-zone threshold is a
    // separate configurable interpretation, not part of this metric.
    let late_share = if ts.n == 0 {
        0.0
    } else {
        ts.late as f32 / ts.n as f32
    };
    let early_share = if ts.n == 0 {
        0.0
    } else {
        ts.early as f32 / ts.n as f32
    };
    let edge_share = if aims.is_empty() {
        0.0
    } else {
        aims.iter().filter(|&&r| r > 0.85).count() as f32 / aims.len() as f32
    };
    let advice = tablet::advise(notes, area);
    let recent: Vec<AnalyzerNote> = notes.iter().rev().take(12).rev().cloned().collect();
    Analyzer {
        metric_version: ANALYZER_METRIC_VERSION,
        quality: build_quality(notes, "estimated", "", "", None),
        source: "live".into(),
        active,
        map_name: map_name.to_string(),
        player: String::new(),
        mods: String::new(),
        score: 0,
        accuracy: 0.0,
        replay_file: String::new(),
        win300: 32.0,
        win100: 76.0,
        win50: 120.0,
        ar: 0.0,
        approach_ms: 0.0,
        notes: notes.len() as u32,
        hits: hits.len() as u32,
        misses: (notes.len() - hits.len()) as u32,
        timing_mean: round2(timing_mean),
        timing_sigma: round2(timing_sigma),
        ur: round2(ur),
        timing_n: ts.n as u32,
        timing_p90_abs: ts.p90_abs_ms.map(|v| round2(v as f32)),
        ur_ci_low: ts.ur_ci95.map(|(lo, _)| round2(lo as f32)),
        ur_ci_high: ts.ur_ci95.map(|(_, hi)| round2(hi as f32)),
        stats_status: ts.status.to_string(),
        aim_mean_r: round3(aim_mean),
        aim_p90_r: round3(aim_p90),
        late_share: round3(late_share),
        early_share: round3(early_share),
        edge_share: round3(edge_share),
        speed_pressure: advice.speed_pressure,
        precision_pressure: advice.precision_pressure,
        last: notes.last().cloned(),
        recent,
        advice,
    }
}

/// Converts a map/audio-clock event time into a wall-clock Instant.
/// `clock_now`/`event_time` are in map time (stable gameplay/audio clock), so
/// the map-time difference is divided by the speed multiplier to obtain real
/// elapsed milliseconds (DT 1.5, HT 0.75).
fn instant_before(now: Instant, clock_now: i32, event_time: f64, speed: f64) -> Instant {
    let back_map_ms = (clock_now as f64 - event_time).max(0.0);
    let back_real_ms = beatmap::map_to_real_ms(back_map_ms, speed);
    now.checked_sub(Duration::from_secs_f64(back_real_ms / 1000.0))
        .unwrap_or(now)
}

/// The clock hit errors and beatmap object times are expressed in.
fn clock_of(f: &Feed) -> i32 {
    f.audio_time.unwrap_or(f.play_time)
}

fn peak_speed_between(from: Instant, to: Instant, rect: &cursor::ClientRect) -> Option<f32> {
    let samples = cursor::between(from, to);
    if samples.len() < 2 {
        return None;
    }
    let mut peak = 0.0f32;
    let mut prev = samples[0];
    let mut prev_osu = cursor::to_osu(prev, rect);
    for s in &samples[1..] {
        let dt = s.t.duration_since(prev.t).as_secs_f32();
        let cur_osu = cursor::to_osu(*s, rect);
        if dt >= 0.001 {
            let dx = cur_osu.0 - prev_osu.0;
            let dy = cur_osu.1 - prev_osu.1;
            let v = (dx * dx + dy * dy).sqrt() / dt;
            if v.is_finite() && v > peak && v < 30_000.0 {
                peak = v;
            }
        }
        prev = *s;
        prev_osu = cur_osu;
    }
    if peak > 50.0 {
        Some((peak * 10.0).round() / 10.0)
    } else {
        None
    }
}

fn cursor_near(track: &[CursorPoint], t: f64) -> Option<(f32, f32)> {
    if track.is_empty() {
        return None;
    }
    let idx = track.partition_point(|p| p.t < t);
    let mut best: Option<(f64, (f32, f32))> = None;
    for i in [idx.saturating_sub(1), idx.min(track.len() - 1)] {
        let p = track[i];
        let dt = (p.t - t).abs();
        if dt <= 150.0 && best.map(|b| dt < b.0).unwrap_or(true) {
            best = Some((dt, (p.x, p.y)));
        }
    }
    best.map(|b| b.1)
}

/// Live sessions do not capture raw key states; derive press pulses from hit
/// timings (one 60 ms K1 pulse per resolved hit) and position them at the
/// cursor track (or note centre if no cursor sample is nearby).
fn clicks_from_notes(notes: &[AnalyzerNote], track: &[CursorPoint]) -> Vec<ClickEvent> {
    let mut out: Vec<ClickEvent> = Vec::new();
    for n in notes {
        if n.verdict == "miss" {
            continue;
        }
        let Some(e) = n.timing_ms else { continue };
        if !e.is_finite() {
            continue;
        }
        let t = n.time_ms + e as f64;
        let (x, y) = cursor_near(track, t).unwrap_or((n.x, n.y));
        out.push(ClickEvent {
            t,
            x,
            y,
            key: 1,
            down: true,
        });
        out.push(ClickEvent {
            t: t + 60.0,
            x,
            y,
            key: 1,
            down: false,
        });
        if out.len() >= 20_000 {
            break;
        }
    }
    out.sort_by(|a, b| {
        a.t.partial_cmp(&b.t)
            .unwrap_or(std::cmp::Ordering::Equal)
            .then(b.down.cmp(&a.down))
    });
    out
}

impl AnalyzerSession {
    fn begin(&mut self, f: &Feed, sig: &str) {
        self.sig = sig.to_string();
        self.map_title = f.map_title.to_string();
        self.map_md5 = f.map_md5.to_ascii_lowercase();
        self.began = true;
        self.archived = false;
        let cache_key = format!("{}|{}|{}", f.folder, f.osu_file, f.mods);
        if !self.map_cache.contains_key(&cache_key) {
            let path = f.songs_dir.join(f.folder).join(f.osu_file);
            if let Some(parsed) = beatmap::parse(&path, f.mods) {
                if self.map_cache.len() > 24 {
                    self.map_cache.clear();
                }
                self.map_cache.insert(cache_key.clone(), parsed);
            }
        }
        self.map = self.map_cache.get(&cache_key).cloned();
        self.notes.clear();
        self.last_obj = None;
        self.prev_press_instant = None;
        self.prev_errors_len = f.hit_errors.len();
        self.seen_errors_len = f.hit_errors.len();
        self.last_play_time = f.play_time;
        self.last_clock = clock_of(f);
        self.retries = f.retries;
        self.official = [
            f.official.0.max(0) as u32,
            f.official.1.max(0) as u32,
            f.official.2.max(0) as u32,
            f.official.3.max(0) as u32,
        ];
        self.clock_source = if f.audio_time.is_some() {
            "memory_audio_time".into()
        } else {
            "memory_play_time".into()
        };
        self.active = true;
        self.next_index = 0;
        self.cursor_track.clear();
        self.raw = SessionRaw::current_env();
        self.raw.map_md5 = self.map_md5.clone();
        self.raw.map_folder = f.folder.to_string();
        self.raw.osu_file = f.osu_file.to_string();
        self.raw.map_title = f.map_title.to_string();
        self.raw.mods = f.mods;
        self.raw.clock_source = self.clock_source.clone();
        self.raw.notes_source = "live_memory".into();
        self.raw.retries = f.retries;
        self.raw.first_clock_ms = self.last_clock;
        self.raw.last_clock_ms = self.last_clock;
        self.raw.hit_errors = f.hit_errors.to_vec();
        if let Some(m) = &self.map {
            let cutoff = self.last_clock as f64 - m.win50 as f64 - 80.0;
            self.next_index = m.objects.partition_point(|o| o.time_ms < cutoff);
            self.raw.od_effective = m.od;
            self.raw.cs_effective = m.cs;
            self.raw.speed = m.speed;
            self.raw.win300 = m.win300;
            self.raw.win100 = m.win100;
            self.raw.win50 = m.win50;
            self.raw.format_version = m.format_version;
            self.raw.score_v2 = m.score_v2;
            self.raw.object_count_total = m.object_count_total.min(u32::MAX as usize) as u32;
            self.raw.circle_count = m.circle_count.min(u32::MAX as usize) as u32;
            self.raw.slider_count = m.slider_count.min(u32::MAX as usize) as u32;
            self.raw.spinner_count = m.spinner_count.min(u32::MAX as usize) as u32;
        }
    }

    fn reset_notes(&mut self) {
        self.notes.clear();
        self.last_obj = None;
        self.prev_press_instant = None;
        self.archived = false;
        self.prev_errors_len = self.seen_errors_len;
        self.next_index = 0;
        self.cursor_track.clear();
        self.raw.first_clock_ms = self.last_clock;
        self.raw.last_clock_ms = self.last_clock;
        self.raw.hit_errors.clear();
        if let Some(m) = &self.map {
            let cutoff = self.last_clock as f64;
            self.next_index = m.objects.partition_point(|o| o.time_ms < cutoff);
        }
    }

    fn record_miss(
        &mut self,
        obj: &HitObject,
        f: &Feed,
        rect: Option<&cursor::ClientRect>,
        speed: f64,
    ) {
        let when = instant_before(f.now, clock_of(f), obj.time_ms, speed);
        let sampled = rect.and_then(|r| cursor::osu_at_with_uncertainty(when, r, 60));
        let cursor_pos = sampled.map(|(p, _)| p);
        let aim_uncertainty_px = sampled.map(|(_, u)| round2(u));
        let aim_px = cursor_pos
            .map(|(cx, cy)| ((cx - obj.x) * (cx - obj.x) + (cy - obj.y) * (cy - obj.y)).sqrt());
        let aim_r = aim_px.map(|d| d / obj.radius.max(1.0));
        let (aim_dx, aim_dy) = cursor_pos
            .map(|(cx, cy)| (round2(cx - obj.x), round2(cy - obj.y)))
            .map_or((None, None), |(x, y)| (Some(x), Some(y)));
        // Evidence class only: if the cursor distance still exceeds the object
        // radius after subtracting position uncertainty, the cursor was not on
        // the object around its time. This is not a proven cause of the miss.
        let reason = match (aim_px, aim_uncertainty_px) {
            (Some(d), Some(u)) if d - u > obj.radius => "not_reached",
            _ => "unknown",
        };
        let (jump_dist, jump_time) = match self.last_obj {
            Some((px, py, pt)) => {
                let d = ((obj.x - px).powi(2) + (obj.y - py).powi(2)).sqrt();
                (round2(d), round2((obj.time_ms - pt).max(0.0) as f32))
            }
            None => (0.0, 0.0),
        };
        let note = AnalyzerNote {
            index: self.notes.len() as u32,
            time_ms: (obj.time_ms * 10.0).round() / 10.0,
            kind: obj.kind.as_str().to_string(),
            x: round2(obj.x),
            y: round2(obj.y),
            radius: obj.radius,
            timing_ms: None,
            aim_px: aim_px.map(round2),
            aim_r: aim_r.map(round3),
            aim_dx,
            aim_dy,
            aim_uncertainty_px,
            jump_dist,
            jump_time,
            peak_speed: None,
            verdict: "miss".into(),
            reason: reason.into(),
        };
        self.notes.push(note);
        self.last_obj = Some((obj.x, obj.y, obj.time_ms));
        self.prev_press_instant = Some(when);
    }

    fn record_hit(
        &mut self,
        map: &ParsedMap,
        obj: &HitObject,
        err: f32,
        f: &Feed,
        rect: Option<&cursor::ClientRect>,
        speed: f64,
    ) {
        let press_time = obj.time_ms + err as f64;
        let press_instant = instant_before(f.now, clock_of(f), press_time, speed);
        let sampled = rect.and_then(|r| cursor::osu_at_with_uncertainty(press_instant, r, 45));
        let cursor_pos = sampled.map(|(p, _)| p);
        let aim_uncertainty_px = sampled.map(|(_, u)| round2(u));
        let aim_px = cursor_pos
            .map(|(cx, cy)| ((cx - obj.x) * (cx - obj.x) + (cy - obj.y) * (cy - obj.y)).sqrt());
        let aim_r = aim_px.map(|d| d / obj.radius.max(1.0));
        let (aim_dx, aim_dy) = cursor_pos
            .map(|(cx, cy)| (round2(cx - obj.x), round2(cy - obj.y)))
            .map_or((None, None), |(x, y)| (Some(x), Some(y)));
        let peak_speed = match (self.prev_press_instant, rect) {
            (Some(prev), Some(r)) if press_instant > prev => {
                peak_speed_between(prev, press_instant, r)
            }
            _ => None,
        };
        let (jump_dist, jump_time) = match self.last_obj {
            Some((px, py, pt)) => {
                let d = ((obj.x - px).powi(2) + (obj.y - py).powi(2)).sqrt();
                (round2(d), round2((obj.time_ms - pt).max(0.0) as f32))
            }
            None => (0.0, 0.0),
        };
        let verdict = map.judge(obj.kind, err as f64).unwrap_or("miss");
        let reason = if verdict == "miss" {
            "unknown"
        } else if aim_r.map(|r| r > 0.85).unwrap_or(false) {
            "edge"
        } else if err > 0.0 {
            "late"
        } else if err < 0.0 {
            "early"
        } else {
            ""
        };
        let note = AnalyzerNote {
            index: self.notes.len() as u32,
            time_ms: (obj.time_ms * 10.0).round() / 10.0,
            kind: obj.kind.as_str().to_string(),
            x: round2(obj.x),
            y: round2(obj.y),
            radius: obj.radius,
            timing_ms: if verdict == "miss" {
                None
            } else {
                Some((err * 10.0).round() / 10.0)
            },
            aim_px: aim_px.map(round2),
            aim_r: aim_r.map(round3),
            aim_dx,
            aim_dy,
            aim_uncertainty_px,
            jump_dist,
            jump_time,
            peak_speed,
            verdict: verdict.into(),
            reason: reason.into(),
        };
        self.notes.push(note);
        self.last_obj = Some((obj.x, obj.y, obj.time_ms));
        self.prev_press_instant = Some(press_instant);
    }

    fn will_restart(&self, f: &Feed) -> bool {
        let sig = format!("{}|{}|{}", f.folder, f.osu_file, f.mods);
        self.sig != sig
            || f.retries != self.retries
            || (self.last_play_time > 0 && f.play_time + 1200 < self.last_play_time)
            || f.hit_errors.len() < self.prev_errors_len
    }

    fn handle(&mut self, f: &Feed) {
        let sig = format!("{}|{}|{}", f.folder, f.osu_file, f.mods);
        let errors_len = f.hit_errors.len();
        self.official = [
            f.official.0.max(0) as u32,
            f.official.1.max(0) as u32,
            f.official.2.max(0) as u32,
            f.official.3.max(0) as u32,
        ];
        self.clock_source = if f.audio_time.is_some() {
            "memory_audio_time".into()
        } else {
            "memory_play_time".into()
        };
        if self.will_restart(f) {
            self.begin(f, &sig);
        }
        self.seen_errors_len = errors_len;
        if self.last_play_time <= 0 {
            self.last_play_time = f.play_time;
        }

        let clock_now = clock_of(f);
        self.raw.map_md5 = self.map_md5.clone();
        self.raw.map_folder = f.folder.to_string();
        self.raw.osu_file = f.osu_file.to_string();
        self.raw.map_title = f.map_title.to_string();
        self.raw.mods = f.mods;
        self.raw.clock_source = self.clock_source.clone();
        self.raw.notes_source = "live_memory".into();
        self.raw.retries = f.retries;
        self.raw.last_clock_ms = clock_now;
        if errors_len != self.raw.hit_errors.len()
            || self.raw.hit_errors.last() != f.hit_errors.last()
        {
            self.raw.hit_errors = f.hit_errors.to_vec();
        }
        let Some(map) = self.map.take() else {
            self.last_play_time = f.play_time;
            self.last_clock = clock_now;
            self.prev_errors_len = errors_len;
            return;
        };
        let rect = cursor::client_rect(f.pid);
        // Capture a bounded map-time cursor trajectory for playfield replay
        // visualization (~30 Hz; skip samples closer than 16 map-ms).
        if let Some(r) = rect.as_ref() {
            if let Some(s) = cursor::nearest(f.now, 60) {
                let (cx, cy) = cursor::to_osu(s, r);
                if (0.0..=512.0).contains(&cx) && (0.0..=384.0).contains(&cy) {
                    let t = clock_now as f64;
                    let due = self
                        .cursor_track
                        .last()
                        .map(|p| t >= p.t + 16.0)
                        .unwrap_or(true);
                    if due {
                        if self.cursor_track.len() >= 30_000 {
                            self.cursor_track.drain(0..1_000);
                        }
                        self.cursor_track.push(CursorPoint { t, x: cx, y: cy });
                    }
                }
            }
        }
        let rect_ref = rect.as_ref();
        let lo_base = self.last_clock as f64;
        let hi_base = clock_now as f64;
        let start = self.prev_errors_len.min(errors_len);
        let new_errors: Vec<i32> = f.hit_errors[start..].to_vec();

        for e in new_errors {
            let e_f = e as f64;
            // A hit was pressed shortly before this tick; the object time is
            // press_time - hit_error, with press_time within one tick window.
            let lo = lo_base - e_f - 15.0;
            let hi = hi_base - e_f + 15.0;
            let mut idx = self.next_index;
            while idx < map.objects.len() && map.objects[idx].time_ms < lo {
                let obj = map.objects[idx].clone();
                self.record_miss(&obj, f, rect_ref, map.speed);
                idx += 1;
            }
            self.next_index = idx;
            if idx < map.objects.len() && map.objects[idx].time_ms <= hi {
                let obj = map.objects[idx].clone();
                self.record_hit(&map, &obj, e as f32, f, rect_ref, map.speed);
                self.next_index = idx + 1;
            }
        }

        // Objects whose 50-window is clearly over and that never got a hit
        // error were missed.
        let cutoff = hi_base - map.win50 as f64 - 70.0;
        while self.next_index < map.objects.len() && map.objects[self.next_index].time_ms < cutoff
        {
            let obj = map.objects[self.next_index].clone();
            self.record_miss(&obj, f, rect_ref, map.speed);
            self.next_index += 1;
        }

        self.map = Some(map);
        self.prev_errors_len = errors_len;
        self.last_play_time = f.play_time;
        self.last_clock = clock_now;
    }

    pub fn summary(&self, area: Option<&TabletAreaPrefs>) -> Analyzer {
        let mut a = summarize(&self.notes, self.active, &self.map_title, area);
        a.source = "live".into();
        let official_total = self.official.iter().sum::<u32>();
        a.quality = build_quality(
            &self.notes,
            "estimated",
            &self.clock_source,
            "live_memory",
            if official_total > 0 {
                Some((
                    self.official[0],
                    self.official[1],
                    self.official[2],
                    self.official[3],
                ))
            } else {
                None
            },
        );
        if let Some(m) = &self.map {
            a.win300 = m.win300;
            a.win100 = m.win100;
            a.win50 = m.win50;
            a.ar = m.ar;
            a.approach_ms = m.approach_ms;
        }
        a
    }

    pub fn map_md5(&self) -> &str {
        &self.map_md5
    }

    pub fn report(&self, area: Option<&TabletAreaPrefs>) -> AnalyzerReport {
        let clicks = clicks_from_notes(&self.notes, &self.cursor_track);
        let clicks_source = if clicks.is_empty() {
            String::new()
        } else {
            "live_hits".to_string()
        };
        AnalyzerReport {
            summary: self.summary(area),
            notes: self.notes.clone(),
            notes_total: None,
            notes_archived: None,
            cursor_track: self.cursor_track.clone(),
            clicks,
            clicks_source,
        }
    }
}

fn prefs_area(state: &AppState) -> Option<TabletAreaPrefs> {
    state
        .prefs
        .lock()
        .ok()
        .and_then(|p| p.tablet_area.clone())
        .filter(|a| a.valid())
}

// ------------------------------------------------------- history & advice

fn invalidate_advice(state: &AppState) {
    if let Ok(mut c) = state.advice_cache.lock() {
        c.at = Instant::now()
            .checked_sub(Duration::from_secs(120))
            .unwrap_or_else(Instant::now);
    }
}

/// Copies the current live session into the persistent history once.
fn archive_session(state: &AppState, sess: &mut AnalyzerSession) {
    if sess.notes.is_empty() || sess.archived {
        return;
    }
    if sess.notes.len() >= MIN_NOTES_TO_ARCHIVE {
        let area = prefs_area(state);
        let summary = sess.summary(area.as_ref());
        let notes = sess.notes.clone();
        let raw = sess.raw.clone();
        if let Ok(mut hist) = state.history.lock() {
            hist.push(summary, notes, raw);
            hist.save(&state.history_path);
        }
        invalidate_advice(state);
    }
    sess.archived = true;
}

/// Computes the tablet advice from every analysed cursor session:
/// archived history + current live session (if not archived yet) + replay view.
fn build_advice<'a>(
    state: &'a AppState,
    sess: &'a AnalyzerSession,
    area: Option<&TabletAreaPrefs>,
    replay_override: Option<&'a [AnalyzerNote]>,
) -> TabletAdvice {
    let hist = state
        .history
        .lock()
        .unwrap_or_else(|poison| poison.into_inner());
    let rv_guard = if replay_override.is_none() {
        Some(
            state
                .replay_view
                .lock()
                .unwrap_or_else(|poison| poison.into_inner()),
        )
    } else {
        None
    };
    let mut refs: Vec<&AnalyzerNote> = Vec::new();
    let mut sessions = 0u32;
    for rec in &hist.sessions {
        if rec.notes.is_empty() {
            continue;
        }
        sessions += 1;
        refs.extend(rec.notes.iter());
    }
    if !sess.notes.is_empty() && !sess.archived {
        sessions += 1;
        refs.extend(sess.notes.iter());
    }
    if let Some(extra) = replay_override {
        if !extra.is_empty() {
            sessions += 1;
            refs.extend(extra.iter());
        }
    } else if let Some(guard) = &rv_guard {
        if let Some(rep) = guard.as_ref() {
            if !rep.notes.is_empty() {
                sessions += 1;
                refs.extend(rep.notes.iter());
            }
        }
    }
    let mut adv = tablet::advise_refs(&refs, area);
    adv.sessions = sessions;
    adv
}

fn advice_fresh(
    state: &AppState,
    sess: &AnalyzerSession,
    area: Option<&TabletAreaPrefs>,
    replay_override: Option<&[AnalyzerNote]>,
) -> TabletAdvice {
    let adv = build_advice(state, sess, area, replay_override);
    if let Ok(mut c) = state.advice_cache.lock() {
        c.at = Instant::now();
        c.advice = adv.clone();
    }
    adv
}

fn advice_cached(
    state: &AppState,
    sess: &AnalyzerSession,
    area: Option<&TabletAreaPrefs>,
    max_age_ms: u64,
) -> TabletAdvice {
    if let Ok(c) = state.advice_cache.lock() {
        if c.at.elapsed().as_millis() as u64 <= max_age_ms {
            return c.advice.clone();
        }
    }
    advice_fresh(state, sess, area, None)
}

fn apply_advice(a: &mut Analyzer, adv: &TabletAdvice) {
    a.advice = adv.clone();
    a.speed_pressure = adv.speed_pressure;
    a.precision_pressure = adv.precision_pressure;
}

/// Feeds a gameplay tick into the analyzer session and returns the live summary.
pub fn feed(state: &AppState, f: &Feed) -> Analyzer {
    let area = prefs_area(state);
    let mut sess = state
        .analyzer
        .lock()
        .unwrap_or_else(|poison| poison.into_inner());
    if !f.playing {
        if sess.active {
            sess.active = false;
            archive_session(state, &mut sess);
        }
        let mut out = sess.summary(area.as_ref());
        let adv = advice_cached(state, &sess, area.as_ref(), 900);
        apply_advice(&mut out, &adv);
        return out;
    }
    if sess.will_restart(f) {
        // Keep the previous map/attempt as its own history entry.
        archive_session(state, &mut sess);
    }
    sess.handle(f);
    if sess.began {
        sess.began = false;
        // A new live attempt takes precedence over a previously opened replay.
        if let Ok(mut rv) = state.replay_view.lock() {
            *rv = None;
        }
        invalidate_advice(state);
    }
    let mut out = sess.summary(area.as_ref());
    let adv = advice_cached(state, &sess, area.as_ref(), 600);
    apply_advice(&mut out, &adv);
    out
}

/// Called while not in gameplay: archives the finished session and keeps its
/// numbers for the report.
pub fn idle(state: &AppState) -> Analyzer {
    let area = prefs_area(state);
    let mut sess = state
        .analyzer
        .lock()
        .unwrap_or_else(|poison| poison.into_inner());
    if sess.active {
        sess.active = false;
        archive_session(state, &mut sess);
    }
    let mut out = sess.summary(area.as_ref());
    let adv = advice_cached(state, &sess, area.as_ref(), 900);
    apply_advice(&mut out, &adv);
    out
}

pub fn current_summary(state: &AppState) -> Analyzer {
    let area = prefs_area(state);
    let sess = state
        .analyzer
        .lock()
        .unwrap_or_else(|poison| poison.into_inner());
    let mut out = sess.summary(area.as_ref());
    let adv = advice_fresh(state, &sess, area.as_ref(), None);
    apply_advice(&mut out, &adv);
    out
}

/// Synthetic per-note records for the launcher's demo mode.
fn demo_notes(tick: u64) -> Vec<AnalyzerNote> {
    let phase = (tick % 360) as f32 / 360.0 * std::f32::consts::TAU;
    let mut notes = Vec::with_capacity(48);
    for i in 0..48u32 {
        let f = i as f32;
        let timing = (phase + f * 0.55).sin() * 11.0 + 2.0;
        let aim_r = 0.22 + 0.16 * ((phase * 0.7 + f * 0.9).sin() * 0.5 + 0.5);
        let miss = i % 17 == 5;
        let verdict = if miss {
            "miss"
        } else if timing.abs() <= 20.0 {
            "300"
        } else if timing.abs() <= 60.0 {
            "100"
        } else {
            "50"
        };
        notes.push(AnalyzerNote {
            index: i,
            time_ms: (60.0 + f * 0.42) as f64,
            kind: if i % 3 == 0 { "slider" } else { "circle" }.into(),
            x: round2(100.0 + (f * 70.0) % 320.0),
            y: round2(80.0 + (f * 41.0) % 220.0),
            radius: 28.0,
            timing_ms: if miss {
                None
            } else {
                Some((timing * 10.0).round() / 10.0)
            },
            aim_px: if miss {
                None
            } else {
                Some(round2(aim_r * 28.0))
            },
            aim_r: if miss { None } else { Some(round3(aim_r)) },
            aim_dx: if miss {
                None
            } else {
                Some(round2(aim_r * 26.0 * (f * 0.73).cos()))
            },
            aim_dy: if miss {
                None
            } else {
                Some(round2(aim_r * 26.0 * (f * 0.73).sin()))
            },
            aim_uncertainty_px: None,
            jump_dist: round2(40.0 + (f * 37.0) % 180.0),
            jump_time: round2(140.0 + (f * 53.0) % 240.0),
            peak_speed: if miss {
                None
            } else {
                Some(round2(1400.0 + (f * 131.0) % 900.0))
            },
            verdict: verdict.into(),
            reason: if miss {
                if i % 2 == 0 { "not_reached" } else { "unknown" }.into()
            } else if aim_r > 0.85 {
                "edge".into()
            } else if timing > 0.0 {
                "late".into()
            } else if timing < 0.0 {
                "early".into()
            } else {
                "".into()
            },
        });
    }
    notes
}

fn demo_area() -> TabletAreaPrefs {
    TabletAreaPrefs {
        width: 85.0,
        height: 53.0,
        source: "manual".into(),
    }
}

fn demo_tick() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| (d.as_millis() / 33) as u64)
        .unwrap_or(0)
}

fn demo_summary(area: Option<&TabletAreaPrefs>, tick: u64) -> Analyzer {
    let notes = demo_notes(tick);
    let mut a = summarize(&notes, true, "Demo map", Some(area.unwrap_or(&demo_area())));
    a.source = "demo".into();
    a.quality = build_quality(&notes, "demo", "demo", "demo", None);
    a.win300 = 32.0;
    a.win100 = 76.0;
    a.win50 = 120.0;
    a.ar = 8.0;
    a.approach_ms = beatmap::preempt_ms(8.0);
    a.advice.sessions = 1;
    a
}

/// Demo summary that respects the configured tablet area.
pub fn demo_for(state: &AppState, tick: u64) -> Analyzer {
    let area = prefs_area(state);
    demo_summary(area.as_ref(), tick)
}

// ----------------------------------------------------------------- commands

#[tauri::command]
pub async fn analyzer_report(app: AppHandle) -> AnalyzerReport {
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<AppState>();
        analyzer_report_impl(&state)
    })
    .await
    .unwrap_or_default()
}

fn analyzer_report_impl(state: &AppState) -> AnalyzerReport {
    let area = prefs_area(state);
    if state.demo_mode.load(std::sync::atomic::Ordering::Relaxed) {
        let notes = demo_notes(demo_tick());
        let area = area.unwrap_or_else(demo_area);
        let mut summary = summarize(&notes, true, "Demo map", Some(&area));
        summary.source = "demo".into();
        summary.quality = build_quality(&notes, "demo", "demo", "demo", None);
        return AnalyzerReport {
            summary,
            notes,
            notes_total: None,
            notes_archived: None,
            cursor_track: Vec::new(),
            clicks: Vec::new(),
            clicks_source: String::new(),
        };
    }
    let sess = state
        .analyzer
        .lock()
        .unwrap_or_else(|poison| poison.into_inner());
    let replay = state
        .replay_view
        .lock()
        .ok()
        .and_then(|g| g.clone());
    if let Some(mut rep) = replay {
        let adv = advice_fresh(state, &sess, area.as_ref(), Some(&rep.notes));
        apply_advice(&mut rep.summary, &adv);
        return rep;
    }
    let adv = advice_fresh(state, &sess, area.as_ref(), None);
    let mut rep = sess.report(area.as_ref());
    apply_advice(&mut rep.summary, &adv);
    rep
}

#[tauri::command]
pub fn analyzer_reset(state: State<'_, AppState>) -> Analyzer {
    if let Ok(mut rv) = state.replay_view.lock() {
        *rv = None;
    }
    if state.demo_mode.load(std::sync::atomic::Ordering::Relaxed) {
        return demo_for(&state, demo_tick());
    }
    let area = prefs_area(&state);
    let mut sess = state
        .analyzer
        .lock()
        .unwrap_or_else(|poison| poison.into_inner());
    archive_session(&state, &mut sess);
    sess.reset_notes();
    invalidate_advice(&state);
    let adv = advice_fresh(&state, &sess, area.as_ref(), None);
    let mut out = sess.summary(area.as_ref());
    apply_advice(&mut out, &adv);
    out
}

/// Archived per-map sessions, newest first.
#[tauri::command]
pub fn analyzer_history(state: State<'_, AppState>) -> Vec<HistoryEntry> {
    state
        .history
        .lock()
        .map(|h| h.entries())
        .unwrap_or_default()
}

/// Full report (summary + notes) of one archived session. The stored
/// session-time summary/advice is returned as-is; it is not overwritten by the
/// current cross-session aggregate.
#[tauri::command]
pub fn analyzer_history_get(state: State<'_, AppState>, id: u64) -> Option<AnalyzerReport> {
    let rec = state.history.lock().ok()?.get(id)?.clone();
    let archived = rec.notes.len() as u32;
    let truncated = rec.notes_truncated;
    Some(AnalyzerReport {
        summary: rec.summary,
        notes: rec.notes,
        notes_total: if truncated {
            Some(rec.notes_total as u32)
        } else {
            None
        },
        notes_archived: if truncated { Some(archived) } else { None },
        cursor_track: Vec::new(),
        clicks: Vec::new(),
        clicks_source: String::new(),
    })
}

#[tauri::command]
pub fn set_tablet_area(
    state: State<'_, AppState>,
    width: Option<f32>,
    height: Option<f32>,
) -> Result<Analyzer, String> {
    {
        let mut prefs = state.prefs.lock().map_err(|_| "prefs".to_string())?;
        match (width, height) {
            (Some(w), Some(h)) => {
                let area = TabletAreaPrefs {
                    width: w,
                    height: h,
                    source: "manual".into(),
                };
                if !area.valid() {
                    return Err("invalid_area".into());
                }
                prefs.tablet_area = Some(area);
            }
            _ => {
                prefs.tablet_area = None;
            }
        }
    }
    state.save_prefs();
    if state.demo_mode.load(std::sync::atomic::Ordering::Relaxed) {
        return Ok(demo_for(&state, demo_tick()));
    }
    Ok(current_summary(&state))
}

/// Leaves the replay view and returns to the live session report.
#[tauri::command]
pub fn analyzer_use_live(state: State<'_, AppState>) -> Analyzer {
    if let Ok(mut rv) = state.replay_view.lock() {
        *rv = None;
    }
    invalidate_advice(&state);
    if state.demo_mode.load(std::sync::atomic::Ordering::Relaxed) {
        return demo_for(&state, demo_tick());
    }
    current_summary(&state)
}

/// Analyzes the newest replay for the current beatmap (results screen button).
/// Runs off the main/UI thread because it may decompress LZMA and scan the
/// songs folder / hash `.osu` files for the MD5.
#[tauri::command]
pub async fn analyze_latest_replay(app: AppHandle) -> Result<AnalyzerReport, String> {
    tauri::async_runtime::spawn_blocking(move || analyze_latest_replay_impl(&app))
        .await
        .map_err(|e| format!("analyze replay task: {e}"))?
}

fn analyze_latest_replay_impl(app: &AppHandle) -> Result<AnalyzerReport, String> {
    let state = app.state::<AppState>();
    let osu_dir = crate::hub::discover_osu_dir().ok_or_else(|| "osu_dir_not_found".to_string())?;
    let songs_dir = state
        .songs_dir
        .lock()
        .map(|p| p.clone())
        .unwrap_or_else(|_| osu_dir.join("Songs"));
    let prefer_md5 = state
        .analyzer
        .lock()
        .map(|s| s.map_md5().to_string())
        .unwrap_or_default();
    let area = prefs_area(&state);
    let report = super::replay::analyze_latest(&osu_dir, &songs_dir, &prefer_md5, area.as_ref())?;
    Ok(finish_replay_report(&state, report, area.as_ref()))
}

fn finish_replay_report(
    state: &AppState,
    mut report: AnalyzerReport,
    area: Option<&TabletAreaPrefs>,
) -> AnalyzerReport {
    if let Ok(mut rv) = state.replay_view.lock() {
        *rv = Some(report.clone());
    }
    invalidate_advice(state);
    // Return the report with aggregate advice applied, same as analyzer_report.
    if let Ok(sess) = state.analyzer.lock() {
        let adv = advice_fresh(state, &sess, area, Some(&report.notes));
        apply_advice(&mut report.summary, &adv);
    }
    report
}

/// Builds a safe temp path for an uploaded replay, keeping a readable part of
/// the original file name for diagnostics.
fn uploaded_replay_path(file_name: Option<&str>) -> std::path::PathBuf {
    use std::sync::atomic::{AtomicU64, Ordering};
    static SEQ: AtomicU64 = AtomicU64::new(1);
    let mut safe = String::new();
    if let Some(name) = file_name {
        for ch in name.chars().take(80) {
            if ch.is_ascii_alphanumeric() || matches!(ch, '_' | '-' | '(' | ')' | '[' | ']' | ' ') {
                safe.push(ch);
            } else {
                safe.push('_');
            }
        }
    }
    let safe = safe.trim();
    let stem = if safe.is_empty() {
        format!("upload_{}_{}", std::process::id(), SEQ.fetch_add(1, Ordering::Relaxed))
    } else {
        format!(
            "upload_{}_{}_{}",
            std::process::id(),
            SEQ.fetch_add(1, Ordering::Relaxed),
            safe
        )
    };
    let dir = std::env::temp_dir().join("osu-aura-replays");
    let _ = std::fs::create_dir_all(&dir);
    dir.join(format!("{stem}.osr"))
}

/// Analyzes an uploaded `.osr` replay passed from the frontend as base64.
/// The file is written to a temporary path only for the duration of analysis
/// and removed afterwards; the map is looked up by the replay's MD5 exactly
/// like for a local replay.
#[tauri::command]
pub async fn analyze_replay_bytes(
    app: AppHandle,
    data_b64: String,
    file_name: Option<String>,
) -> Result<AnalyzerReport, String> {
    tauri::async_runtime::spawn_blocking(move || {
        analyze_replay_bytes_impl(&app, &data_b64, file_name.as_deref())
    })
    .await
    .map_err(|e| format!("analyze replay task: {e}"))?
}

fn analyze_replay_bytes_impl(
    app: &AppHandle,
    data_b64: &str,
    file_name: Option<&str>,
) -> Result<AnalyzerReport, String> {
    // Reject absurd payloads before allocating the decoded buffer.
    if data_b64.len() > 46 * 1024 * 1024 {
        return Err("size".into());
    }
    let data = {
        use base64::Engine;
        base64::engine::general_purpose::STANDARD
            .decode(data_b64.as_bytes())
            .map_err(|_| "upload_decode".to_string())?
    };
    if data.len() < 32 || data.len() > 32 * 1024 * 1024 {
        return Err("size".into());
    }
    let state = app.state::<AppState>();
    let osu_opt = crate::hub::discover_osu_dir();
    let songs_dir = state
        .songs_dir
        .lock()
        .ok()
        .map(|p| p.clone())
        .filter(|p| p.is_dir())
        .or_else(|| osu_opt.as_ref().map(|d| d.join("Songs")))
        .filter(|p| p.is_dir())
        .ok_or_else(|| "osu_dir_not_found".to_string())?;
    let osu_dir = osu_opt.unwrap_or_else(|| {
        songs_dir
            .parent()
            .map(|p| p.to_path_buf())
            .unwrap_or_else(|| songs_dir.clone())
    });
    let area = prefs_area(&state);
    let path = uploaded_replay_path(file_name);
    std::fs::write(&path, &data).map_err(|_| "open".to_string())?;
    let result = super::replay::analyze_file(&path, &osu_dir, &songs_dir, area.as_ref());
    let _ = std::fs::remove_file(&path);
    let mut report = result?;
    if let Some(name) = file_name {
        if !name.trim().is_empty() {
            report.summary.replay_file = name.to_string();
        }
    }
    Ok(finish_replay_report(&state, report, area.as_ref()))
}

#[tauri::command]
pub async fn detect_tablet_area(app: AppHandle) -> DetectResult {
    tauri::async_runtime::spawn_blocking(move || {
        let _state = app.state::<AppState>();
        // Detection is read-only: the user must confirm/save the area from the
        // analyzer UI before it is written to settings.
        tablet::detect()
    })
    .await
    .unwrap_or_else(|_| DetectResult {
        found: None,
        probes: vec![crate::model::DetectProbe {
            name: "tablet".into(),
            ok: false,
            detail: "detect task failed".into(),
        }],
    })
}

#[tauri::command]
pub fn open_analyzer(app: AppHandle) {
    if let Some(w) = app.get_webview_window("analyzer") {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
    }
}

#[tauri::command]
pub fn minimize_analyzer(app: AppHandle) {
    if let Some(w) = app.get_webview_window("analyzer") {
        let _ = w.minimize();
    }
}

#[tauri::command]
pub fn hide_analyzer(app: AppHandle) {
    if let Some(w) = app.get_webview_window("analyzer") {
        let _ = w.hide();
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::model::TabletAreaPrefs;
    use std::path::PathBuf;

    fn temp_map(name: &str, body: &str) -> std::path::PathBuf {
        let dir = std::env::temp_dir().join(format!("aura_an_test_{}_{}", std::process::id(), name));
        let folder = dir.join("m");
        let _ = std::fs::create_dir_all(&folder);
        let path = folder.join("t.osu");
        std::fs::write(&path, body).unwrap();
        path
    }

    #[test]
    fn beatmap_parsing_and_windows() {
        let path = temp_map(
            "beatmap",
            "osu file format v14\n[General]\nMode: 0\n[Difficulty]\nCircleSize: 4\nOverallDifficulty: 8\n[HitObjects]\n100,100,1000,1,0,0:0:0:0:\n200,150,1500,2,0,L|250:150,1,100\n300,200,2000,1,0,0:0:0:0:\n400,250,2500,8,0,1000\n",
        );
        let m = beatmap::parse(&path, 0).unwrap();
        assert_eq!(m.objects.len(), 3);
        assert!((m.win300 - 32.0).abs() < 0.01);
        assert!((m.win100 - 76.0).abs() < 0.01);
        assert!((m.win50 - 120.0).abs() < 0.01);
        assert!((m.radius - (54.4 - 4.48 * 4.0)).abs() < 0.01);
        assert_eq!(m.objects[1].kind, beatmap::ObjKind::Slider);

        // DT/HT do not rescale the map-time timeline (replay frames are in map time).
        let dt = beatmap::parse(&path, 64).unwrap();
        assert!((dt.objects[0].time_ms - 1000.0).abs() < 0.01);
        assert!((dt.speed - 1.5).abs() < 1e-9);
        // HR raises OD to 10 (capped): 300 window becomes 20 ms.
        let hr = beatmap::parse(&path, 16).unwrap();
        assert!((hr.win300 - 20.0).abs() < 0.01);
    }

    #[test]
    fn session_matches_hits_and_misses() {
        let path = temp_map(
            "session",
            "osu file format v14\n[General]\nMode: 0\n[Difficulty]\nCircleSize: 4\nOverallDifficulty: 8\n[HitObjects]\n100,100,1000,1,0,0:0:0:0:\n200,150,1500,2,0,L|250:150,1,100\n300,200,2000,1,0,0:0:0:0:\n",
        );
        let songs = path.parent().unwrap().parent().unwrap().to_path_buf();
        let mut sess = AnalyzerSession::default();
        let base = Instant::now();
        let run = |sess: &mut AnalyzerSession, pt: i32, errs: Vec<i32>| {
            let f = Feed {
                playing: true,
                play_time: pt,
                audio_time: None,
                retries: 0,
                mods: 0,
                folder: "m",
                osu_file: "t.osu",
                map_md5: "",
                map_title: "Test",
                songs_dir: &songs,
                hit_errors: &errs,
                official: (0, 0, 0, 0),
                now: base,
                pid: 0,
            };
            sess.handle(&f);
        };
        run(&mut sess, 900, vec![]);
        run(&mut sess, 1100, vec![5]);
        run(&mut sess, 1700, vec![5, -70]);
        run(&mut sess, 2300, vec![5, -70]);
        assert_eq!(sess.notes.len(), 3);
        assert_eq!(sess.notes[0].verdict, "300");
        assert!((sess.notes[0].timing_ms.unwrap() - 5.0).abs() < 0.01);
        // Slider head within the 50 window is a 300 due to stable slider leniency.
        assert_eq!(sess.notes[1].verdict, "300");
        assert_eq!(sess.notes[1].kind, "slider");
        assert_eq!(sess.notes[2].verdict, "miss");
        let sum = sess.summary(None);
        assert_eq!(sum.notes, 3);
        assert_eq!(sum.hits, 2);
        assert_eq!(sum.misses, 1);
        assert!((sum.timing_mean + 32.5).abs() < 0.01);
        assert_eq!(sum.advice.code, "no_area");
    }

    #[test]
    #[ignore]
    fn sim_live_from_replay() {
        use crate::analyzer::replay;
        let Some(pid) = crate::osu::process::find_pid("osu!.exe") else {
            eprintln!("SIM skip: osu! is not running");
            return;
        };
        let Some(rect) = cursor::client_rect(pid) else {
            eprintln!("SIM skip: no client rect");
            return;
        };
        let replays = Path::new(r"H:\osu!\Replays");
        let osu_dir = Path::new(r"H:\osu!");
        let songs = osu_dir.join("Songs");
        if !replays.is_dir() || !songs.is_dir() {
            return;
        }
        let mut files: Vec<(std::time::SystemTime, PathBuf)> = Vec::new();
        if let Ok(rd) = std::fs::read_dir(replays) {
            for e in rd.flatten() {
                let p = e.path();
                if p.extension().map(|s| s.eq_ignore_ascii_case("osr")).unwrap_or(false) {
                    let m = e.metadata().and_then(|m| m.modified()).unwrap_or(std::time::SystemTime::UNIX_EPOCH);
                    files.push((m, p));
                }
            }
        }
        files.sort_by(|a, b| b.0.cmp(&a.0));
        for (_, path) in files.iter().take(6) {
            let Some((hdr, frames)) = replay::load_frames(path) else { continue };
            if hdr.mode != 0 {
                continue;
            }
            let Some(map_path) = replay::find_map(osu_dir, &songs, &hdr.beatmap_md5) else { continue };
            let Some(map) = beatmap::parse(&map_path, hdr.mods) else { continue };
            let folder = map_path.parent().and_then(|p| p.file_name()).map(|s| s.to_string_lossy().to_string()).unwrap_or_default();
            let osu_file = map_path.file_name().map(|s| s.to_string_lossy().to_string()).unwrap_or_default();
            let truth = replay::analyze_frames(&frames, &map, "t");
            let mut events: Vec<(f64, i32)> = Vec::new();
            for n in &truth {
                if let Some(e) = n.timing_ms {
                    events.push((n.time_ms + e as f64, e.round() as i32));
                }
            }
            let mut track: Vec<(f64, f32, f32)> = Vec::new();
            let mut max_t = 0.0f64;
            for f in &frames {
                let t = f.time_ms;
                if t > max_t {
                    max_t = t;
                }
                if (0.0..=512.0).contains(&f.x) && (0.0..=384.0).contains(&f.y) {
                    track.push((t, f.x, f.y));
                }
            }
            cursor::clear_test();
            let base = Instant::now() + Duration::from_secs(1);
            let mut sess = AnalyzerSession::default();
            let mut errors: Vec<i32> = Vec::new();
            let mut ev_i = 0usize;
            let mut tr_i = 0usize;
            let mut tick = 0i64;
            while (tick as f64) <= max_t + 1500.0 {
                let tt = tick as f64;
                while tr_i < track.len() && track[tr_i].0 <= tt {
                    let (sx, sy) = cursor::to_screen(track[tr_i].1, track[tr_i].2, &rect);
                    let at = base + Duration::from_millis(track[tr_i].0.round() as u64);
                    cursor::push_test_sample(at, sx, sy);
                    tr_i += 1;
                }
                while ev_i < events.len() && events[ev_i].0 <= tt {
                    errors.push(events[ev_i].1);
                    ev_i += 1;
                }
                let feed = Feed {
                    playing: true,
                    play_time: tt as i32,
                    audio_time: None,
                    retries: 0,
                    mods: hdr.mods,
                    folder: &folder,
                    osu_file: &osu_file,
                    map_md5: &hdr.beatmap_md5,
                    map_title: "sim",
                    songs_dir: &songs,
                    hit_errors: &errors,
                    official: (0, 0, 0, 0),
                    now: base + Duration::from_millis(tt.round() as u64),
                    pid,
                };
                sess.handle(&feed);
                tick += 33;
            }
            let sim = sess.summary(None);
            let truth_sum = summarize(&truth, false, "truth", None);
            eprintln!(
                "SIM {} sim: notes={} hits={} misses={} mean={:.1} sigma={:.1} aimMeanR={:.3} p90={:.3} edge={:.3}",
                path.file_name().unwrap().to_string_lossy(),
                sim.notes, sim.hits, sim.misses, sim.timing_mean, sim.timing_sigma, sim.aim_mean_r, sim.aim_p90_r, sim.edge_share
            );
            eprintln!(
                "SIM truth: notes={} hits={} misses={} mean={:.1} sigma={:.1} aimMeanR={:.3} p90={:.3} edge={:.3}",
                truth_sum.notes, truth_sum.hits, truth_sum.misses, truth_sum.timing_mean, truth_sum.timing_sigma, truth_sum.aim_mean_r, truth_sum.aim_p90_r, truth_sum.edge_share
            );
            break;
        }
    }

    #[test]
    fn live_clicks_from_notes_emit_press_and_release() {
        let mut hit = AnalyzerNote::default();
        hit.verdict = "300".into();
        hit.time_ms = 1000.0;
        hit.timing_ms = Some(10.0);
        hit.x = 200.0;
        hit.y = 150.0;
        let mut miss = AnalyzerNote::default();
        miss.verdict = "miss".into();
        miss.time_ms = 1200.0;
        let track = vec![CursorPoint {
            t: 1010.0,
            x: 210.0,
            y: 160.0,
        }];
        let clicks = clicks_from_notes(&[hit, miss], &track);
        assert_eq!(clicks.len(), 2);
        assert!(clicks[0].down);
        assert!((clicks[0].t - 1010.0).abs() < 1e-6);
        assert_eq!((clicks[0].x, clicks[0].y), (210.0, 160.0));
        assert!(!clicks[1].down);
        assert!((clicks[1].t - 1070.0).abs() < 1e-6);
    }

    #[test]
    fn uploaded_replay_path_is_sanitized_and_bounded() {
        let p = uploaded_replay_path(Some("../../evil name [1].osr"));
        assert!(p.to_string_lossy().contains("osu-aura-replays"));
        let name = p.file_name().unwrap().to_string_lossy();
        assert!(!name.contains(".."));
        assert!(!name.contains('/') && !name.contains('\\'));
        assert!(p.extension().map(|e| e == "osr").unwrap_or(false));
        let empty = uploaded_replay_path(None);
        assert!(empty.file_name().unwrap().to_string_lossy().ends_with(".osr"));
    }

    #[test]
    fn instant_before_scales_map_time_by_speed() {
        let now = Instant::now();
        // 500 map-ms before now: DT (1.5) is ~333.3 real ms, HT (0.75) ~666.7 ms.
        let dt = instant_before(now, 2000, 1500.0, 1.5);
        let ht = instant_before(now, 2000, 1500.0, 0.75);
        let dt_back = now.duration_since(dt).as_secs_f64() * 1000.0;
        let ht_back = now.duration_since(ht).as_secs_f64() * 1000.0;
        assert!((dt_back - 333.333).abs() < 2.0, "dt_back={dt_back}");
        assert!((ht_back - 666.667).abs() < 2.0, "ht_back={ht_back}");
    }

    #[test]
    fn live_dt_session_uses_map_time_objects() {
        let path = temp_map(
            "dt_session",
            "osu file format v14\n[General]\nMode: 0\n[Difficulty]\nCircleSize: 4\nOverallDifficulty: 8\n[HitObjects]\n256,192,1000,1,0,0:0:0:0:\n",
        );
        let songs = path.parent().unwrap().parent().unwrap().to_path_buf();
        let folder = path
            .parent()
            .unwrap()
            .file_name()
            .unwrap()
            .to_string_lossy()
            .to_string();
        let osu_file = path.file_name().unwrap().to_string_lossy().to_string();
        let mut sess = AnalyzerSession::default();
        let base = Instant::now();
        let mut errors: Vec<i32> = Vec::new();
        for (pt, push, now) in [
            (900, None, base),
            (
                1000,
                Some(5),
                base + Duration::from_millis(5),
            ),
        ] {
            if let Some(e) = push {
                errors.push(e);
            }
            let f = Feed {
                playing: true,
                play_time: pt,
                audio_time: None,
                retries: 0,
                mods: 64, // DT
                folder: &folder,
                osu_file: &osu_file,
                map_md5: "",
                map_title: "Test DT",
                songs_dir: &songs,
                hit_errors: &errors,
                official: (0, 0, 0, 0),
                now,
                pid: 0,
            };
            sess.handle(&f);
        }
        assert_eq!(sess.notes.len(), 1);
        assert!((sess.notes[0].time_ms - 1000.0).abs() < 0.1);
        assert_eq!(sess.notes[0].verdict, "300");
    }

    #[test]
    fn summary_early_late_signs_and_ur_definition() {
        let mk = |v: &str, t: Option<f32>| {
            let mut n = AnalyzerNote::default();
            n.verdict = v.into();
            n.timing_ms = t;
            n
        };
        let notes = vec![
            mk("300", Some(10.0)),
            mk("300", Some(-10.0)),
            mk("300", Some(0.0)),
            mk("100", Some(20.0)),
            mk("miss", None),
        ];
        let s = summarize(&notes, true, "t", None);
        assert_eq!(s.notes, 5);
        assert_eq!(s.hits, 4);
        assert_eq!(s.misses, 1);
        assert_eq!(s.metric_version, crate::model::ANALYZER_METRIC_VERSION);
        assert!((s.timing_mean - 5.0).abs() < 0.01);
        // Population sigma of [10, -10, 0, 20] = sqrt(500/4) = 11.1803; UR = 10*sigma.
        assert!((s.timing_sigma - 11.18).abs() < 0.02);
        assert!((s.ur - 111.8).abs() < 0.2);
        assert!((s.late_share - 0.5).abs() < 0.001); // 10, 20
        assert!((s.early_share - 0.25).abs() < 0.001); // -10
    }

    #[test]
    fn quality_compares_estimated_and_official_counts() {
        let mut n = AnalyzerNote::default();
        n.verdict = "300".into();
        let ok = build_quality(&[n.clone()], "estimated", "replay_frames", "replay_frames", Some((1, 0, 0, 0)));
        assert_eq!(ok.counts_match, Some(true));
        assert_eq!(ok.official_notes, Some(1));
        let mismatch = build_quality(&[n.clone()], "estimated", "replay_frames", "replay_frames", Some((0, 0, 0, 1)));
        assert_eq!(mismatch.counts_match, Some(false));
        assert_eq!(mismatch.official_notes, Some(1));
        assert!(mismatch.flags.contains(&"counts_mismatch".to_string()));
        assert!(mismatch.flags.contains(&"timing_missing".to_string()));
        assert!(mismatch.flags.contains(&"cursor_missing".to_string()));
        assert!(mismatch.flags.contains(&"replay_frame_quantization".to_string()));
        let live = build_quality(&[n], "estimated", "memory_audio_time", "live_memory", None);
        assert!(live.flags.contains(&"live_clock_unverified".to_string()));
        assert!(live.flags.contains(&"live_events_unverified".to_string()));
        assert!(live.flags.contains(&"counts_unknown".to_string()));
        let unknown = build_quality(&[], "demo", "demo", "demo", None);
        assert_eq!(unknown.counts_match, None);
        assert!(unknown.flags.is_empty());
    }

    #[test]
    fn advice_codes() {
        let none = tablet::advise(&[], None);
        assert_eq!(none.code, "no_area");
        assert!(none.abstain);
        assert_eq!(none.abstain_reason, "no_area");

        let area = TabletAreaPrefs {
            width: 85.0,
            height: 53.0,
            source: "manual".into(),
        };
        let few = vec![AnalyzerNote::default(); 10];
        let few_a = tablet::advise(&few, Some(&area));
        assert_eq!(few_a.code, "collecting");
        assert_eq!(few_a.abstain_reason, "collecting");

        // Clean notes with low aim error and no pressure -> keep.
        let clean: Vec<AnalyzerNote> = (0..45)
            .map(|i| AnalyzerNote {
                index: i,
                verdict: "300".into(),
                timing_ms: Some(1.0),
                aim_r: Some(0.15),
                jump_dist: 80.0,
                jump_time: 300.0,
                peak_speed: Some(3000.0),
                ..Default::default()
            })
            .collect();
        let clean_a = tablet::advise(&clean, Some(&area));
        assert_eq!(clean_a.code, "abstain");
        assert_eq!(clean_a.abstain_reason, "no_validated_model");
        assert_eq!(clean_a.experimental_code, "keep");
        assert_eq!(clean_a.model, "heuristic_v1_unvalidated");

        // Wide aim spread -> experimental class "enlarge", still abstaining.
        let mut wide = clean.clone();
        for n in &mut wide {
            n.aim_r = Some(0.95);
        }
        let a = tablet::advise(&wide, Some(&area));
        assert_eq!(a.code, "abstain");
        assert!(a.abstain);
        assert_eq!(a.experimental_code, "enlarge");
        assert!(a.rec_w > 85.0 && a.delta_pct > 0.0);
    }
}
