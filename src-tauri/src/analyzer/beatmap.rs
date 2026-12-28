use std::path::Path;

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum ObjKind {
    Circle,
    Slider,
    Spinner,
}

impl ObjKind {
    pub fn as_str(self) -> &'static str {
        match self {
            ObjKind::Circle => "circle",
            ObjKind::Slider => "slider",
            ObjKind::Spinner => "spinner",
        }
    }
}

#[allow(dead_code)]
#[derive(Clone, Debug)]
pub struct HitObject {
    /// Start time on the map/audio clock (stable gameplay clock), milliseconds.
    /// Speed mods do not rescale this timeline: DT/HT change how fast map time
    /// elapses in real time, and replay frame deltas are recorded in this same
    /// map-time domain (empirically: ~25 ms per frame with DT, ~12.5 ms with HT
    /// at 60 fps). Real-time conversions are done only where wall-clock Instant
    /// alignment is needed (live cursor sampling, movement speed).
    pub time_ms: f64,
    /// End time on the map clock (equal to `time_ms` for circles; computed
    /// length/repeat duration for sliders; total duration for spinners).
    pub end_time_ms: f64,
    /// Centre in osu! playfield pixels (512 x 384).
    pub x: f32,
    pub y: f32,
    pub kind: ObjKind,
    pub radius: f32,
    /// Slider repeat count including the first span (1 for circles/spinners).
    pub repeats: u32,
    /// Slider path length in osu! pixels (0 for circles/spinners).
    pub pixel_length: f64,
}

#[allow(dead_code)]
#[derive(Clone, Debug)]
pub struct ParsedMap {
    /// Circles and slider heads (these can produce a per-object hit error).
    pub objects: Vec<HitObject>,
    /// Parsed spinners (timing metadata only; not part of `objects`).
    pub spinners: Vec<HitObject>,
    /// Number of parsed hit objects including spinners.
    pub object_count_total: usize,
    pub circle_count: usize,
    pub slider_count: usize,
    pub spinner_count: usize,
    /// Effective hit windows in real time, milliseconds (already rounded to the
    /// integer threshold stable compares against with a strict `<`).
    pub win300: f32,
    pub win100: f32,
    pub win50: f32,
    pub speed: f64,
    pub od: f32,
    pub cs: f32,
    pub ar: f32,
    pub approach_ms: f32,
    pub radius: f32,
    /// `.osu` format version from the `osu file format vN` header (default 14).
    pub format_version: u32,
    /// ScoreV2 removes slider head leniency.
    pub score_v2: bool,
    /// Timing offset added to object start times (24 ms for format < v5).
    pub timing_offset_ms: f64,
}

const MOD_EASY: u32 = 2;
const MOD_HARD_ROCK: u32 = 16;
const MOD_DOUBLE_TIME: u32 = 64;
const MOD_HALF_TIME: u32 = 256;
const MOD_NIGHTCORE: u32 = 512;
const MOD_SCORE_V2: u32 = 1 << 29;

/// Stable adds this offset to hit objects (and legacy replay frames) in very
/// old beatmap formats. Mirrors LegacyBeatmapDecoder.EARLY_VERSION_TIMING_OFFSET.
pub const EARLY_VERSION_TIMING_OFFSET_MS: f64 = 24.0;

/// Real-time speed multiplier of the map clock.
pub fn speed_for_mods(mods: u32) -> f64 {
    if mods & (MOD_DOUBLE_TIME | MOD_NIGHTCORE) != 0 {
        // DT/NC win over HT if both bits are somehow set (mods are normally exclusive).
        1.5
    } else if mods & MOD_HALF_TIME != 0 {
        0.75
    } else {
        1.0
    }
}

pub fn radius_for_cs(cs: f32) -> f32 {
    (54.4 - 4.48 * cs).max(8.0)
}

/// Effective OD after mods (stable: Easy halves, HardRock multiplies by 1.4 up
/// to 10). Input OD is clamped to the stable 0..10 range.
pub fn effective_od(od: f32, mods: u32) -> f32 {
    let base = od.clamp(0.0, 10.0);
    if mods & MOD_HARD_ROCK != 0 {
        (base * 1.4).min(10.0)
    } else if mods & MOD_EASY != 0 {
        base * 0.5
    } else {
        base
    }
}

pub fn effective_cs(cs: f32, mods: u32) -> f32 {
    let base = cs.clamp(0.0, 10.0);
    if mods & MOD_HARD_ROCK != 0 {
        (base * 1.3).min(10.0)
    } else if mods & MOD_EASY != 0 {
        base * 0.5
    } else {
        base
    }
}

/// Effective approach rate after mods (EZ halves, HR multiplies by 1.4 up to
/// 10). Speed mods do not change AR in map time; they only shorten the
/// wall-clock time in which the map-time preempt elapses.
pub fn effective_ar(ar: f32, mods: u32) -> f32 {
    let base = ar.clamp(0.0, 10.0);
    if mods & MOD_HARD_ROCK != 0 {
        (base * 1.4).min(10.0)
    } else if mods & MOD_EASY != 0 {
        base * 0.5
    } else {
        base
    }
}

/// osu!standard approach time (preempt) in map-time milliseconds for an
/// already modified approach rate:
///   AR < 5: 1200 + 120 * (5 - AR)
///   AR >= 5: 1200 - 150 * (AR - 5)
/// AR 5 = 1200 ms, AR 8 = 750 ms, AR 10 = 450 ms, AR 0 = 1800 ms.
pub fn preempt_ms(ar: f32) -> f32 {
    let ar = ar.clamp(0.0, 10.0) as f64;
    let ms = if ar < 5.0 {
        1200.0 + (5.0 - ar) * 120.0
    } else {
        1200.0 - (ar - 5.0) * 150.0
    };
    ms as f32
}

/// Stable's osu!standard hit windows on the map/audio clock:
///   base300 = 80 - 6*OD, base100 = 140 - 8*OD, base50 = 200 - 10*OD
/// These map-time half-windows are what hit errors from stable/replay frames
/// are expressed in. Speed mods do not change OD; they only make map time run
/// faster/slower in real time (so the real-time window is `map_window / speed`;
/// e.g. DT 1.5 makes it ~33% shorter in wall-clock ms). Stable considers a hit
/// inside when `|hit error| < round(half_window)` (osu! wiki, Overall
/// difficulty), so we expose rounded integer thresholds and compare strictly.
///
/// NOTE: empirical verification against the running osu!stable build is still
/// required; see ANALYZER_AUDIT.md test plan.
pub fn stable_windows(od_eff: f32) -> (f32, f32, f32) {
    let od = od_eff.clamp(0.0, 10.0) as f64;
    let w300 = (80.0 - 6.0 * od).round().max(1.0);
    let w100 = (140.0 - 8.0 * od).round().max(w300 + 1.0);
    let w50 = (200.0 - 10.0 * od).round().max(w100 + 1.0);
    (w300 as f32, w100 as f32, w50 as f32)
}

/// Real-time (wall-clock) half-window corresponding to a map-time window.
/// Exposed for UI/diagnostics; judgements compare map-time errors to map-time
/// windows directly.
#[allow(dead_code)]
pub fn real_time_window_ms(map_window_ms: f32, speed: f64) -> f64 {
    let speed = if speed.is_finite() && speed > 0.0 {
        speed
    } else {
        1.0
    };
    map_window_ms as f64 / speed
}

/// Converts a map-time interval (ms) into real elapsed milliseconds for the
/// given speed multiplier (DT/NC 1.5, HT 0.75).
pub fn map_to_real_ms(map_ms: f64, speed: f64) -> f64 {
    let speed = if speed.is_finite() && speed > 0.0 {
        speed
    } else {
        1.0
    };
    map_ms / speed
}

/// Stable excludes a value equal to the threshold (`|err| < window`).
pub fn within_window(err_ms: f64, window_ms: f32) -> bool {
    err_ms.abs() < window_ms as f64
}

/// Returns the stable judgement ("300" | "100" | "50") for a hit that landed
/// in the 50 window (or None if it is outside). Circle uses the normal
/// windows. Slider head uses slider leniency: with ScoreV2 off, anything in
/// the 50 window is a 300; with ScoreV2 on it uses the normal windows.
pub fn judgement_from_error(
    kind: ObjKind,
    err_ms: f64,
    win300: f32,
    win100: f32,
    win50: f32,
    score_v2: bool,
) -> Option<&'static str> {
    if kind == ObjKind::Slider && !score_v2 {
        return if within_window(err_ms, win50) {
            Some("300")
        } else {
            None
        };
    }
    if within_window(err_ms, win300) {
        Some("300")
    } else if within_window(err_ms, win100) {
        Some("100")
    } else if within_window(err_ms, win50) {
        Some("50")
    } else {
        None
    }
}

impl ParsedMap {
    pub fn judge(&self, kind: ObjKind, err_ms: f64) -> Option<&'static str> {
        judgement_from_error(
            kind,
            err_ms,
            self.win300,
            self.win100,
            self.win50,
            self.score_v2,
        )
    }
}

struct RawObj {
    time: f64,
    end_time: f64,
    x: f32,
    y: f32,
    kind: ObjKind,
    repeats: u32,
    pixel_length: f64,
}

/// Computes the slider velocity beat-length multiplier (1.0 for the default
/// 1x slider velocity) and base beat length at a given map time from the
/// sorted timing points:
///   - uninherited point: positive `beatLength` in ms per beat;
///   - inherited point: negative `beatLength = -100 / sliderVelocity`, so the
///     per-beat time is scaled by `-beatLength / 100`.
fn timing_at(points: &[(f64, f64, bool)], t: f64) -> (f64, f64) {
    let mut base_beat = 500.0f64;
    let mut beat_mul = 1.0f64;
    for &(offset, beat, uninherited) in points {
        if offset > t {
            break;
        }
        if uninherited {
            if beat > 0.0 {
                base_beat = beat;
            }
            beat_mul = 1.0;
        } else if beat < 0.0 {
            beat_mul = -beat / 100.0;
        }
    }
    (base_beat, beat_mul)
}

/// Parses circles, sliders and spinners from an `.osu` file with the given mods
/// applied. `objects` contains circles and sliders (heads, with slider length
/// and computed duration); spinners are kept in `spinners` with their duration
/// and are not treated as per-note hit windows yet.
pub fn parse(path: &Path, mods: u32) -> Option<ParsedMap> {
    let bytes = std::fs::read(path).ok()?;
    let text = String::from_utf8_lossy(&bytes);
    let speed = speed_for_mods(mods);
    let score_v2 = mods & MOD_SCORE_V2 != 0;

    let mut section = String::new();
    let mut mode = 0i32;
    let mut format_version: u32 = 14;
    let mut cs = 5.0f32;
    let mut od = 5.0f32;
    let mut ar = 5.0f32;
    let mut slider_multiplier = 1.4f32;
    let mut timing_points: Vec<(f64, f64, bool)> = Vec::new();
    let mut raw_objects: Vec<RawObj> = Vec::new();
    let mut circle_count = 0usize;
    let mut slider_count = 0usize;
    let mut spinner_count = 0usize;
    let mut seen_header = false;

    for raw in text.lines() {
        let line = raw.trim_start_matches('\u{feff}').trim();
        if line.is_empty() || line.starts_with("//") {
            continue;
        }
        if line.to_ascii_lowercase().starts_with("osu file format v") {
            if let Some(v) = line
                .split_once('v')
                .and_then(|(_, t)| t.trim().parse::<u32>().ok())
            {
                format_version = v;
            }
            continue;
        }
        if line.starts_with('[') && line.ends_with(']') {
            seen_header = true;
            section = line[1..line.len() - 1].to_string();
            continue;
        }
        match section.as_str() {
            "General" => {
                if let Some((k, v)) = line.split_once(':') {
                    if k.trim() == "Mode" {
                        mode = v.trim().parse().unwrap_or(0);
                    }
                }
            }
            "Difficulty" => {
                if let Some((k, v)) = line.split_once(':') {
                    let val = v.trim().parse::<f32>().unwrap_or(0.0);
                    match k.trim() {
                        "CircleSize" => cs = val,
                        "OverallDifficulty" => od = val,
                        "ApproachRate" => ar = val,
                        "SliderMultiplier" => slider_multiplier = val.max(0.1),
                        _ => {}
                    }
                }
            }
            "TimingPoints" => {
                let parts: Vec<&str> = line.split(',').collect();
                if parts.len() < 2 {
                    continue;
                }
                let offset: f64 = parts[0].trim().parse().unwrap_or(0.0);
                let beat: f64 = parts[1].trim().parse().unwrap_or(0.0);
                let uninherited = parts
                    .get(6)
                    .map(|s| s.trim() != "0")
                    .unwrap_or(beat > 0.0);
                timing_points.push((offset, beat, uninherited));
            }
            "HitObjects" => {
                let parts: Vec<&str> = line.split(',').collect();
                if parts.len() < 5 {
                    continue;
                }
                let x: f32 = parts[0].trim().parse().unwrap_or(256.0);
                let y: f32 = parts[1].trim().parse().unwrap_or(192.0);
                let raw_time: f64 = parts[2].trim().parse().unwrap_or(0.0);
                let ty: u32 = parts[3].trim().parse().unwrap_or(0);
                let (kind, repeats, pixel_length, end_time) = if ty & 1 != 0 {
                    circle_count += 1;
                    (ObjKind::Circle, 1, 0.0, raw_time)
                } else if ty & 2 != 0 {
                    slider_count += 1;
                    let repeats = parts
                        .get(6)
                        .and_then(|s| s.trim().parse::<u32>().ok())
                        .unwrap_or(1)
                        .max(1);
                    let pixel_length = parts
                        .get(7)
                        .and_then(|s| s.trim().parse::<f64>().ok())
                        .unwrap_or(0.0)
                        .max(0.0);
                    (ObjKind::Slider, repeats, pixel_length, raw_time)
                } else if ty & 8 != 0 {
                    spinner_count += 1;
                    let end_raw = parts
                        .get(5)
                        .and_then(|s| s.trim().parse::<f64>().ok())
                        .unwrap_or(raw_time)
                        .max(raw_time);
                    (ObjKind::Spinner, 1, 0.0, end_raw)
                } else {
                    continue;
                };
                raw_objects.push(RawObj {
                    time: raw_time,
                    end_time,
                    x,
                    y,
                    kind,
                    repeats,
                    pixel_length,
                });
            }
            _ => {}
        }
    }
    if !seen_header || mode != 0 || raw_objects.is_empty() {
        return None;
    }

    let eff_cs = effective_cs(cs, mods);
    let eff_od = effective_od(od, mods);
    let eff_ar = effective_ar(ar, mods);
    let approach_ms = preempt_ms(eff_ar);
    let radius = radius_for_cs(eff_cs);
    let (win300, win100, win50) = stable_windows(eff_od);
    let map_offset = if format_version < 5 {
        EARLY_VERSION_TIMING_OFFSET_MS
    } else {
        0.0
    };
    let timing_offset_ms = map_offset;
    let timing_points: Vec<(f64, f64, bool)> = {
        let mut p = timing_points;
        p.sort_by(|a, b| a.0.partial_cmp(&b.0).unwrap_or(std::cmp::Ordering::Equal));
        p
    };

    raw_objects.sort_by(|a, b| a.time.partial_cmp(&b.time).unwrap_or(std::cmp::Ordering::Equal));
    let mut objects: Vec<HitObject> = Vec::with_capacity(raw_objects.len());
    let mut spinners: Vec<HitObject> = Vec::new();
    for o in raw_objects {
        // Object times in stable are shifted by the early-version map offset
        // (24 ms for format < 5); timing lookup happens on map time.
        let start = o.time + map_offset;
        let end = if o.kind == ObjKind::Slider {
            let (base_beat, beat_mul) = timing_at(&timing_points, o.time);
            let span_ms = (o.pixel_length / (slider_multiplier as f64 * 100.0))
                * base_beat
                * beat_mul;
            start + span_ms * o.repeats as f64
        } else if o.kind == ObjKind::Spinner {
            o.end_time + map_offset
        } else {
            start
        };
        let obj = HitObject {
            time_ms: start,
            end_time_ms: end.max(start),
            x: o.x,
            y: o.y,
            kind: o.kind,
            radius,
            repeats: o.repeats,
            pixel_length: o.pixel_length,
        };
        if o.kind == ObjKind::Spinner {
            spinners.push(obj);
        } else {
            objects.push(obj);
        }
    }

    Some(ParsedMap {
        objects,
        spinners,
        object_count_total: circle_count + slider_count + spinner_count,
        circle_count,
        slider_count,
        spinner_count,
        win300,
        win100,
        win50,
        speed,
        od: eff_od,
        cs: eff_cs,
        ar: eff_ar,
        approach_ms,
        radius,
        format_version,
        score_v2,
        timing_offset_ms,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn map(body: &str) -> ParsedMap {
        let dir = std::env::temp_dir().join(format!(
            "aura_beatmap_test_{}_{}",
            std::process::id(),
            body.len()
        ));
        let _ = std::fs::create_dir_all(&dir);
        let path = dir.join("t.osu");
        std::fs::write(&path, body).unwrap();
        parse(&path, 0).unwrap()
    }

    const BASE: &str = "osu file format v14\n[General]\nMode: 0\n[Difficulty]\nCircleSize: 4\nOverallDifficulty: 8\n[HitObjects]\n100,100,1000,1,0,0:0:0:0:\n200,150,1500,2,0,L|250:150,1,100\n300,200,2000,1,0,0:0:0:0:\n400,250,2500,8,0,1000\n";

    #[test]
    fn parses_objects_windows_and_skips_spinners_in_notes() {
        let m = map(BASE);
        assert_eq!(m.objects.len(), 3); // spinner excluded from note objects
        assert_eq!(m.object_count_total, 4);
        assert_eq!((m.circle_count, m.slider_count, m.spinner_count), (2, 1, 1));
        assert_eq!(m.objects[1].kind, ObjKind::Slider);
        // OD 8: base 300 = 32, 100 = 76, 50 = 120; strict `< round(window)`
        assert_eq!((m.win300, m.win100, m.win50), (32.0, 76.0, 120.0));
        assert!(within_window(31.9, m.win300));
        assert!(!within_window(32.0, m.win300));
    }

    #[test]
    fn slider_leniency_and_score_v2() {
        // Slider head inside 50 window but outside 300 -> 300 with leniency.
        assert_eq!(judgement_from_error(ObjKind::Slider, 79.0, 30.0, 72.0, 112.0, false), Some("300"));
        assert_eq!(judgement_from_error(ObjKind::Slider, 79.0, 30.0, 72.0, 112.0, true), Some("50"));
        assert_eq!(judgement_from_error(ObjKind::Circle, 79.0, 30.0, 72.0, 112.0, false), Some("50"));
        assert_eq!(judgement_from_error(ObjKind::Circle, 112.0, 30.0, 72.0, 112.0, false), None);
    }

    #[test]
    fn mods_od_and_map_time_semantics() {
        let body = BASE;
        let dir = std::env::temp_dir().join(format!("aura_beatmap_mods_{}", std::process::id()));
        let _ = std::fs::create_dir_all(&dir);
        let path = dir.join("t.osu");
        std::fs::write(&path, body).unwrap();

        // DT/HT change real-time speed, not object times or map-time windows.
        // (Replay frames are in map time: ~25 ms/frame DT, ~12.5 ms HT at 60 fps.)
        let dt = parse(&path, MOD_DOUBLE_TIME).unwrap();
        assert!((dt.objects[0].time_ms - 1000.0).abs() < 1e-6);
        assert_eq!((dt.win300, dt.win100, dt.win50), (32.0, 76.0, 120.0));
        assert!((dt.speed - 1.5).abs() < 1e-9);
        // Real-time window is map-time / speed (~33% shorter for DT).
        assert!((real_time_window_ms(dt.win300, dt.speed) - 32.0 / 1.5).abs() < 1e-6);
        assert!((map_to_real_ms(150.0, dt.speed) - 100.0).abs() < 1e-6);

        let ht = parse(&path, MOD_HALF_TIME).unwrap();
        assert!((ht.objects[0].time_ms - 1000.0).abs() < 1e-6);
        assert_eq!((ht.win300, ht.win100, ht.win50), (32.0, 76.0, 120.0));
        assert!((ht.speed - 0.75).abs() < 1e-9);

        // HR: OD 8*1.4 -> capped 10; 300 = 20, 100 = 60, 50 = 100.
        let hr = parse(&path, MOD_HARD_ROCK).unwrap();
        assert_eq!((hr.win300, hr.win100, hr.win50), (20.0, 60.0, 100.0));
        // EZ: OD 4; 300=56, 100=108, 50=160.
        let ez = parse(&path, MOD_EASY).unwrap();
        assert_eq!((ez.win300, ez.win100, ez.win50), (56.0, 108.0, 160.0));
        // ScoreV2 bit disables slider leniency.
        let sv2 = parse(&path, MOD_SCORE_V2).unwrap();
        assert!(sv2.score_v2);
        assert_eq!(sv2.judge(ObjKind::Slider, 40.0), Some("100"));
    }

    #[test]
    fn ar_preempt_and_mods() {
        assert!((preempt_ms(5.0) - 1200.0).abs() < 1e-3);
        assert!((preempt_ms(8.0) - 750.0).abs() < 1e-3);
        assert!((preempt_ms(10.0) - 450.0).abs() < 1e-3);
        assert!((preempt_ms(0.0) - 1800.0).abs() < 1e-3);
        assert!((preempt_ms(2.5) - 1500.0).abs() < 1e-3);
        assert!((effective_ar(5.0, MOD_HARD_ROCK) - 7.0).abs() < 1e-6);
        assert!((effective_ar(5.0, MOD_EASY) - 2.5).abs() < 1e-6);
        let body = "osu file format v14\n[General]\nMode: 0\n[Difficulty]\nCircleSize: 4\nOverallDifficulty: 5\nApproachRate: 8\n[HitObjects]\n100,100,1000,1,0,0:0:0:0:\n";
        let m = map(body);
        assert!((m.ar - 8.0).abs() < 1e-6);
        assert!((m.approach_ms - 750.0).abs() < 1e-3);
    }

    #[test]
    fn early_version_offset() {
        let body = "osu file format v4\n[General]\nMode: 0\n[Difficulty]\nCircleSize: 4\nOverallDifficulty: 5\n[HitObjects]\n100,100,1000,1,0,0:0:0:0:\n";
        let m = map(body);
        assert_eq!(m.format_version, 4);
        assert!((m.timing_offset_ms - 24.0).abs() < 1e-6);
        assert!((m.objects[0].time_ms - 1024.0).abs() < 1e-6);
    }

    #[test]
    fn slider_duration_timing_points_repeats_and_spinner_end() {
        // 500 ms beat, SliderMultiplier 1.4: 1 span of 140 px = 1 beat = 500 ms.
        // Inherited point at 2000 ms with beatLength -50 (SV 2x) halves the
        // span time; repeat count 2 doubles it. Spinner ends at the explicit
        // endTime column.
        let body = "osu file format v14\n[General]\nMode: 0\n[Difficulty]\nCircleSize: 4\nOverallDifficulty: 8\nSliderMultiplier: 1.4\n[TimingPoints]\n0,500,4,2,0,100,1,0\n2000,-50,4,2,0,100,0,0\n[HitObjects]\n100,100,1000,2,0,L|240:100,1,140\n100,100,3000,2,0,L|240:100,2,140\n100,100,5000,8,0,6500\n";
        let m = map(body);
        assert_eq!(m.objects.len(), 2);
        assert_eq!(m.spinners.len(), 1);
        let first = &m.objects[0];
        assert_eq!(first.kind, ObjKind::Slider);
        assert!((first.end_time_ms - 1500.0).abs() < 1.0, "end={}", first.end_time_ms);
        assert_eq!(first.repeats, 1);
        assert!((first.pixel_length - 140.0).abs() < 1e-6);
        // At 3000 ms SV 2x: span = 250 ms, 2 repeats = 500 ms.
        let second = &m.objects[1];
        assert_eq!(second.repeats, 2);
        assert!((second.end_time_ms - 3500.0).abs() < 1.0, "end={}", second.end_time_ms);
        let sp = &m.spinners[0];
        assert_eq!(sp.kind, ObjKind::Spinner);
        assert!((sp.time_ms - 5000.0).abs() < 1e-6);
        assert!((sp.end_time_ms - 6500.0).abs() < 1e-6);
    }
}
