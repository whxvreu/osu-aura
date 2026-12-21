use crate::model::{Hits, MapInfo, PpInfo};
use rosu_pp::any::DifficultyAttributes;
use rosu_pp::{Beatmap, Difficulty, Performance};
use std::fs;
use std::path::Path;

/// Metadata parsed directly from a .osu file (stable format).
#[derive(Clone, Debug, Default)]
pub struct OsuMeta {
    pub mode: i32,
    pub title: String,
    pub artist: String,
    pub creator: String,
    pub version: String,
    pub audio_file: String,
    pub bg_file: String,
    pub ar: f32,
    pub cs: f32,
    pub od: f32,
    pub hp: f32,
    pub length_ms: i64,
    pub first_obj_ms: i64,
    pub bpm_min: f32,
    pub bpm_max: f32,
    pub beatmap_id: i32,
    pub set_id: i32,
}

fn unquote(s: &str) -> String {
    let s = s.trim();
    let s = s.strip_prefix('"').and_then(|x| x.strip_suffix('"')).unwrap_or(s);
    s.to_string()
}

pub fn parse_osu_meta(path: &Path) -> Option<OsuMeta> {
    let bytes = fs::read(path).ok()?;
    let text = String::from_utf8_lossy(&bytes);
    let mut meta = OsuMeta::default();
    let mut section = String::new();
    let mut bpm_vals: Vec<f32> = Vec::new();
    let mut last_obj_time: i64 = 0;
    let mut slider_mul: f32 = 1.4;
    let mut first_time: Option<i64> = None;
    let mut max_end: i64 = 0;

    for raw in text.lines() {
        let line = raw.trim_start_matches('\u{feff}').trim();
        if line.is_empty() || line.starts_with("//") {
            continue;
        }
        if line.starts_with('[') && line.ends_with(']') {
            section = line[1..line.len() - 1].to_string();
            continue;
        }
        match section.as_str() {
            "General" => {
                if let Some((k, v)) = line.split_once(':') {
                    match k.trim() {
                        "AudioFilename" => meta.audio_file = v.trim().to_string(),
                        "Mode" => meta.mode = v.trim().parse().unwrap_or(0),
                        "SliderMultiplier" => slider_mul = v.trim().parse().unwrap_or(1.4),
                        _ => {}
                    }
                }
            }
            "Metadata" => {
                if let Some((k, v)) = line.split_once(':') {
                    match k.trim() {
                        "Title" => meta.title = v.trim().to_string(),
                        "Artist" => meta.artist = v.trim().to_string(),
                        "Creator" => meta.creator = v.trim().to_string(),
                        "Version" => meta.version = v.trim().to_string(),
                        "BeatmapID" => meta.beatmap_id = v.trim().parse().unwrap_or(0),
                        "BeatmapSetID" => meta.set_id = v.trim().parse().unwrap_or(0),
                        _ => {}
                    }
                }
            }
            "Difficulty" => {
                if let Some((k, v)) = line.split_once(':') {
                    let val = v.trim().parse::<f32>().unwrap_or(0.0);
                    match k.trim() {
                        "HPDrainRate" => meta.hp = val,
                        "CircleSize" => meta.cs = val,
                        "OverallDifficulty" => meta.od = val,
                        "ApproachRate" => meta.ar = val,
                        _ => {}
                    }
                }
            }
            "Events" => {
                if meta.bg_file.is_empty() && (line.starts_with("0,0,") || line.starts_with("Background")) {
                    // 0,0,"bg.jpg",0,0  or  0,0,bg.jpg
                    let parts: Vec<&str> = line.split(',').collect();
                    if parts.len() >= 3 {
                        let candidate = unquote(parts[2]);
                        let lower = candidate.to_ascii_lowercase();
                        if lower.ends_with(".jpg")
                            || lower.ends_with(".jpeg")
                            || lower.ends_with(".png")
                            || lower.ends_with(".bmp")
                            || lower.ends_with(".gif")
                            || lower.ends_with(".webp")
                        {
                            meta.bg_file = candidate;
                        }
                    }
                }
            }
            "TimingPoints" => {
                let parts: Vec<&str> = line.split(',').collect();
                if parts.len() >= 2 {
                    let beat_len: f32 = parts[1].trim().parse().unwrap_or(0.0);
                    if beat_len > 0.0 {
                        let bpm = 60000.0 / beat_len;
                        if bpm.is_finite() && (1.0..=2000.0).contains(&bpm) {
                            bpm_vals.push(bpm);
                        }
                    }
                }
            }
            "HitObjects" => {
                let parts: Vec<&str> = line.split(',').collect();
                if parts.len() >= 5 {
                    let time: i64 = parts[2].trim().parse().unwrap_or(0);
                    if first_time.is_none() {
                        first_time = Some(time);
                    }
                    last_obj_time = time;
                    let obj_type: i32 = parts[3].trim().parse().unwrap_or(0);
                    let mut end = time + 1000;
                    // slider: x,y,time,type,hitSound,curve,slides,length,...
                    if obj_type & 2 != 0 && parts.len() >= 8 {
                        let slides: f32 = parts[6].trim().parse().unwrap_or(1.0);
                        let length: f32 = parts[7].trim().parse().unwrap_or(100.0);
                        let beat_len = 500.0;
                        let dur = (length / (100.0 * slider_mul.max(0.1)) * beat_len * slides) as i64;
                        end = time + dur.max(0);
                    }
                    if end > max_end {
                        max_end = end;
                    }
                }
            }
            _ => {}
        }
    }

    if meta.ar == 0.0 {
        meta.ar = meta.od;
    }
    meta.first_obj_ms = first_time.unwrap_or(0);
    meta.length_ms = if max_end > 0 { max_end } else { last_obj_time + 2000 };
    if !bpm_vals.is_empty() {
        let min = bpm_vals.iter().cloned().fold(f32::INFINITY, f32::min);
        let max = bpm_vals.iter().cloned().fold(0.0f32, f32::max);
        meta.bpm_min = (min * 10.0).round() / 10.0;
        meta.bpm_max = (max * 10.0).round() / 10.0;
    }
    Some(meta)
}

pub fn mods_to_string(mods: u32) -> String {
    let mut s = String::new();
    let has = |b: u32| mods & (1 << b) != 0;
    let nc = has(9);
    let pf = has(14);
    if has(0) { s.push_str("NF"); }
    if has(1) { s.push_str("EZ"); }
    if has(2) { s.push_str("TD"); }
    if has(3) { s.push_str("HD"); }
    if has(4) { s.push_str("HR"); }
    if has(5) && !pf { s.push_str("SD"); }
    if has(6) && !nc { s.push_str("DT"); }
    if has(7) { s.push_str("RX"); }
    if has(8) { s.push_str("HT"); }
    if nc { s.push_str("NC"); }
    if has(10) { s.push_str("FL"); }
    if has(11) { s.push_str("AT"); }
    if has(12) { s.push_str("SO"); }
    if has(13) { s.push_str("AP"); }
    if pf { s.push_str("PF"); }
    if s.is_empty() {
        s.push_str("NM");
    }
    s
}

/// Returns the mods bitmask without bits that rosu-pp derives automatically
/// (NC implies DT, PF implies SD, but rosu-pp accepts the legacy mask as-is).
fn masquerade_mods(mods: u32) -> u32 {
    mods
}

#[derive(Clone)]
struct CachedMap {
    key: String,
    mods: u32,
    attrs: DifficultyAttributes,
    stars: f32,
    max_combo: u32,
}

#[derive(Default)]
pub struct PpEngine {
    cached: Option<CachedMap>,
    last_pp: f64,
    last_key: String,
}

impl PpEngine {
    /// Makes sure difficulty attributes for (key, mods) are cached. Returns (stars, max_combo).
    pub fn prepare(&mut self, osu_path: &Path, key: &str, mods: u32) -> Option<(f32, u32)> {
        let mods = masquerade_mods(mods);
        if let Some(c) = &self.cached {
            if c.key == key && c.mods == mods {
                return Some((c.stars, c.max_combo));
            }
        }
        let map = Beatmap::from_path(osu_path).ok()?;
        let attrs = Difficulty::new()
            .mods(mods)
            .lazer(false)
            .calculate(&map);
        let stars = attrs.stars() as f32;
        let max_combo = attrs.max_combo();
        self.cached = Some(CachedMap {
            key: key.to_string(),
            mods,
            attrs,
            stars,
            max_combo,
        });
        if self.last_key != key {
            self.last_key = key.to_string();
            self.last_pp = 0.0;
        }
        Some((stars, max_combo))
    }

    /// Potential PP of the selected map: SS / full combo with the cached mods.
    pub fn preview_pp(&self) -> Option<f64> {
        let c = self.cached.as_ref()?;
        let n_objects = match &c.attrs {
            DifficultyAttributes::Osu(a) => a.n_objects(),
            _ => return None,
        };
        if n_objects == 0 || c.max_combo == 0 {
            return None;
        }
        let pp = Performance::new(c.attrs.clone())
            .mods(c.mods)
            .lazer(false)
            .combo(c.max_combo)
            .n300(n_objects)
            .n100(0)
            .n50(0)
            .misses(0)
            .calculate()
            .pp();
        Some(pp)
    }

    /// Amount of objects of the cached map (used to project live scores).
    fn cached_n_objects(&self) -> u32 {
        match self.cached.as_ref().map(|c| &c.attrs) {
            Some(DifficultyAttributes::Osu(a)) => a.n_objects(),
            _ => 0,
        }
    }

    /// PP for a completed score (result / replay info screen): uses the actual
    /// total score, max combo and hit counts.
    pub fn result_pp(&self, hits: &Hits, combo: u32, score: u32) -> Option<f64> {
        let c = self.cached.as_ref()?;
        if c.max_combo == 0 || score == 0 {
            return None;
        }
        let total_hits = hits.n300 + hits.n100 + hits.n50 + hits.miss;
        if total_hits == 0 {
            return None;
        }
        let pp = Performance::new(c.attrs.clone())
            .mods(c.mods)
            .lazer(false)
            .combo(combo.min(c.max_combo))
            .n300(hits.n300)
            .n100(hits.n100)
            .n50(hits.n50)
            .misses(hits.miss)
            .legacy_total_score(score)
            .calculate()
            .pp();
        Some(pp)
    }

    pub fn live_pp(&mut self, mods: u32, hits: &Hits, combo: u32, score: u32) -> Option<PpInfo> {
        let c = self.cached.as_ref()?;
        let mods = masquerade_mods(mods);
        let calc = |misses: u32, combo: u32, legacy: Option<u32>| -> f64 {
            let mut p = Performance::new(c.attrs.clone())
                .mods(mods)
                .lazer(false)
                .combo(combo)
                .n300(hits.n300)
                .n100(hits.n100)
                .n50(hits.n50)
                .misses(misses);
            if let Some(s) = legacy {
                p = p.legacy_total_score(s);
            }
            p.calculate().pp()
        };
        // Live PP for the *current score*: project the accumulated score onto the
        // whole map so rosu-pp's legacy score miss calculator can see combo drops
        // (slider breaks) instead of pretending the play is a full combo.
        let total_objects = self.cached_n_objects();
        let played = hits.n300 + hits.n100 + hits.n50 + hits.miss;
        let projected = if played > 0 && total_objects > played && score > 0 {
            let proj = (score as f64) * (total_objects as f64) / (played as f64);
            Some(proj.min(u32::MAX as f64) as u32)
        } else if score > 0 {
            Some(score)
        } else {
            None
        };
        let live = calc(hits.miss, combo, projected);
        let fc = calc(0, c.max_combo, None);
        let delta = if self.last_pp > 0.0 {
            live - self.last_pp
        } else {
            0.0
        };
        self.last_pp = live;
        Some(PpInfo { live, fc, delta })
    }

    pub fn reset_session(&mut self) {
        self.last_pp = 0.0;
    }
}

#[allow(dead_code)]
pub fn build_map_info(
    key: &str,
    folder: &str,
    osu_file: &str,
    meta: &OsuMeta,
    m: &crate::osu::reader::RawMap,
    stars: f32,
    max_combo: u32,
    mods: u32,
    has_bg: bool,
) -> MapInfo {
    let pick = |a: &str, b: &str| {
        if !a.is_empty() {
            a.to_string()
        } else {
            b.to_string()
        }
    };
    MapInfo {
        key: key.to_string(),
        folder: folder.to_string(),
        osu_file: osu_file.to_string(),
        artist: pick(&m.artist, &meta.artist),
        title: pick(&m.title, &meta.title),
        creator: pick(&m.creator, &meta.creator),
        version: pick(&m.version, &meta.version),
        ar: meta.ar,
        cs: meta.cs,
        od: meta.od,
        hp: meta.hp,
        stars,
        preview_pp: 0.0,
        max_combo,
        length_ms: meta.length_ms,
        first_obj_ms: meta.first_obj_ms,
        bpm: meta.bpm_max,
        mods,
        mods_str: mods_to_string(mods),
        beatmap_id: if m.map_id != 0 { m.map_id } else { meta.beatmap_id },
        set_id: if m.set_id != 0 { m.set_id } else { meta.set_id },
        bg_name: pick(&m.bg_file, &meta.bg_file),
        has_bg,
    }
}
