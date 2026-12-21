#![allow(dead_code)]

use crate::model::Hits;
use crate::osu::reader::RawMap;
use crate::pp_engine::{mods_to_string, parse_osu_meta, OsuMeta};
use std::fs;
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};

#[derive(Clone)]
pub struct DemoMap {
    pub folder: String,
    pub osu_file: String,
    pub osu_path: PathBuf,
    pub meta: OsuMeta,
    pub bg_hint: String,
    pub key: String,
}

#[derive(Clone)]
pub struct DemoFrame {
    pub map: DemoMap,
    pub mods: u32,
    pub hits: Hits,
    pub combo: u32,
    pub max_combo: u32,
    pub score: i64,
    pub time_ms: i64,
    pub hp: f64,
    pub hp_smooth: f64,
    pub accuracy: f64,
    pub errors: Vec<f32>,
    pub active: bool,
}

pub struct Demo {
    pub songs_dir: PathBuf,
    maps: Vec<DemoMap>,
    started: Instant,
    cycle: u32,
    cycle_start_ms: i64,
    cursor: u32,
    hits: Hits,
    combo: u32,
    max_combo: u32,
    errors: Vec<i32>,
    seed: u32,
}

const CYCLE_MODS: &[u32] = &[0, 8 | 16, 64, 8 | 64, 16, 8 | 16 | 64];

fn hash_u32(mut x: u32) -> u32 {
    x ^= x >> 16;
    x = x.wrapping_mul(0x7feb_352d);
    x ^= x >> 15;
    x = x.wrapping_mul(0x846c_a68b);
    x ^= x >> 16;
    x
}

fn rand01(seed: u32, i: u32) -> f32 {
    (hash_u32(seed ^ i.wrapping_mul(0x9E37_79B9)) % 100_000) as f32 / 100_000.0
}

fn find_maps(songs_dir: &Path) -> Vec<DemoMap> {
    let mut out: Vec<DemoMap> = Vec::new();
    let Ok(rd) = fs::read_dir(songs_dir) else {
        return out;
    };
    let mut dirs: Vec<PathBuf> = rd.flatten().map(|e| e.path()).filter(|p| p.is_dir()).collect();
    dirs.sort();
    // Prefer folders with numeric set IDs, scanning a limited prefix for speed.
    let mut scanned = 0usize;
    for dir in dirs {
        if out.len() >= 4 || scanned > 450 {
            break;
        }
        let folder = match dir.file_name().and_then(|s| s.to_str()) {
            Some(s) => s.to_string(),
            None => continue,
        };
        if !folder.chars().next().map(|c| c.is_ascii_digit()).unwrap_or(false) {
            continue;
        }
        let Ok(entries) = fs::read_dir(&dir) else {
            continue;
        };
        let mut osu_files: Vec<PathBuf> = entries
            .flatten()
            .map(|e| e.path())
            .filter(|p| {
                p.is_file()
                    && p.extension()
                        .and_then(|e| e.to_str())
                        .map(|e| e.eq_ignore_ascii_case("osu"))
                        .unwrap_or(false)
            })
            .collect();
        osu_files.sort();
        if osu_files.is_empty() {
            continue;
        }
        scanned += 1;
        for path in osu_files.into_iter().take(4) {
            let Some(meta) = parse_osu_meta(&path) else {
                continue;
            };
            if meta.mode != 0 || meta.length_ms < 35_000 || meta.length_ms > 260_000 {
                continue;
            }
            let has_bg = crate::theme::resolve_bg_path(songs_dir, &folder, &meta.bg_file).is_some();
            let osu_file = path
                .file_name()
                .and_then(|s| s.to_str())
                .unwrap_or("")
                .to_string();
            let key = format!("{folder}|{osu_file}");
            let dm = DemoMap {
                folder: folder.clone(),
                osu_file,
                osu_path: path,
                bg_hint: meta.bg_file.clone(),
                key,
                meta,
            };
            if has_bg {
                out.push(dm);
                break;
            } else if out.is_empty() {
                out.push(dm);
                break;
            }
        }
    }
    // Keep a few distinct maps for palette variety.
    out.truncate(4);
    out
}

impl DemoMap {
    pub fn raw_map(&self) -> RawMap {
        self.raw_state().into_raw_map()
    }

    pub fn raw_state(&self) -> RawStateLike {
        RawStateLike {
            map: RawMapLike::from(self),
        }
    }
}

impl Demo {
    pub fn new(songs_dir: &Path) -> Self {
        let maps = find_maps(songs_dir);
        // Start a little into the first map so widgets are populated immediately.
        let started = Instant::now() - Duration::from_millis(41_000);
        let seed = 17;
        let mut d = Demo {
            songs_dir: songs_dir.to_path_buf(),
            maps,
            started,
            cycle: 0,
            cycle_start_ms: 0,
            cursor: 0,
            hits: Hits::default(),
            combo: 0,
            max_combo: 0,
            errors: Vec::new(),
            seed,
        };
        d.reset_cycle();
        d
    }

    pub fn has_maps(&self) -> bool {
        !self.maps.is_empty()
    }

    fn reset_cycle(&mut self) {
        self.cursor = 0;
        self.hits = Hits::default();
        self.combo = 0;
        self.max_combo = 0;
        self.errors.clear();
        self.seed = 17u32.wrapping_add(self.cycle.wrapping_mul(7919));
    }

    pub fn map_for_cycle(&self) -> Option<&DemoMap> {
        if self.maps.is_empty() {
            return None;
        }
        let idx = (self.cycle as usize) % self.maps.len();
        self.maps.get(idx)
    }

    pub fn raw_state_for_cycle(&self) -> RawStateLike {
        let Some(map) = self.map_for_cycle() else {
            return RawStateLike::default();
        };
        RawStateLike {
            map: RawMapLike::from(map),
        }
    }

    pub fn tick(&mut self) -> Option<DemoFrame> {
        if self.maps.is_empty() {
            return None;
        }
        let elapsed = self.started.elapsed().as_millis() as i64;
        // Advance to the cycle that contains `elapsed`, measuring each cycle by its own map length.
        loop {
            let map = self.map_for_cycle()?;
            let cycle_len = map.meta.length_ms + 1600;
            if elapsed >= self.cycle_start_ms + cycle_len {
                self.cycle_start_ms += cycle_len;
                self.cycle += 1;
                self.reset_cycle();
            } else {
                break;
            }
        }
        let map = self.map_for_cycle()?.clone();
        let local = elapsed - self.cycle_start_ms;
        let t_ms = local - 1400; // negative during lead-in
        let mods = CYCLE_MODS[(self.cycle as usize) % CYCLE_MODS.len()];
        let rate_mul = if mods & (1 << 6) != 0 || mods & (1 << 9) != 0 {
            1.5
        } else if mods & (1 << 8) != 0 {
            0.75
        } else {
            1.0
        };
        let rate = 7.2 * rate_mul; // notes per second
        let est_total = ((map.meta.length_ms as f64 / 1000.0) * rate * 0.86) as u32;
        let density = 0.86f32; // share of time that actually has notes
        let target = if t_ms > 0 {
            (((t_ms as f64 / 1000.0) * rate * density as f64) as u32).min(est_total)
        } else {
            0
        };

        while self.cursor < target {
            let idx = self.cursor;
            self.cursor += 1;
            // Gentle accuracy drift over the map, plus one deliberate miss burst.
            let phase = idx as f32 * 0.031 + self.cycle as f32 * 1.7;
            let r = rand01(self.seed, idx);
            let miss_zone = (idx > 90 && idx < 110 + self.cycle * 3 % 17) || rand01(self.seed ^ 0xABCD, idx) < 0.007;
            if miss_zone {
                self.hits.miss += 1;
                self.combo = 0;
                continue;
            }
            let p100 = 0.085 + 0.035 * (phase.sin() * 0.5 + 0.5);
            let p50 = 0.016;
            if r < p100 {
                self.hits.n100 += 1;
            } else if r < p100 + p50 {
                self.hits.n50 += 1;
            } else {
                self.hits.n300 += 1;
            }
            self.combo += 1;
            if self.combo > self.max_combo {
                self.max_combo = self.combo;
            }
            let spread = 18.0 + 5.0 * (idx as f32 * 0.045).sin();
            let drift = 4.0 * (idx as f32 * 0.013).sin();
            let e = ((rand01(self.seed ^ 0x5BD1, idx) - 0.5) * 2.0 * spread + drift).round() as i32;
            self.errors.push(e);
        }
        if self.errors.len() > 64 {
            let drop = self.errors.len() - 64;
            self.errors.drain(0..drop);
        }

        let total = self.hits.n300 + self.hits.n100 + self.hits.n50 + self.hits.miss;
        let accuracy = if total > 0 {
            (self.hits.n300 as f64 * 300.0 + self.hits.n100 as f64 * 100.0 + self.hits.n50 as f64 * 50.0)
                / (total as f64 * 300.0)
                * 100.0
        } else {
            100.0
        };
        let diff_mult = 1.0;
        let hit_value = self.hits.n300 as f64 * 300.0 + self.hits.n100 as f64 * 100.0 + self.hits.n50 as f64 * 50.0;
        let score = (hit_value * (1.0 + self.combo as f64 / 25.0 * diff_mult)) as i64;
        let hp_base = 0.90 + 0.06 * ((local as f64 / 1300.0).sin());
        let hp = (hp_base - self.hits.miss as f64 * 0.006).clamp(0.06, 1.0);
        let hp_smooth = (hp * 0.96).clamp(0.04, 1.0);

        let active = t_ms >= 0 && local < map.meta.length_ms;
        Some(DemoFrame {
            map,
            mods,
            hits: self.hits.clone(),
            combo: self.combo,
            max_combo: self.max_combo,
            score,
            time_ms: t_ms.max(0),
            hp,
            hp_smooth,
            accuracy,
            errors: self.errors.iter().map(|&e| e as f32).collect(),
            active,
        })
    }
}

/// Minimal bridge types so the state loop can share code paths between demo and live.
#[derive(Default, Clone)]
pub struct RawMapLike {
    pub artist: String,
    pub title: String,
    pub creator: String,
    pub version: String,
    pub folder: String,
    pub osu_file: String,
    pub bg_file: String,
    pub map_id: i32,
    pub set_id: i32,
}

#[derive(Default, Clone)]
pub struct RawStateLike {
    pub map: RawMapLike,
}

impl From<&DemoMap> for RawMapLike {
    fn from(m: &DemoMap) -> Self {
        RawMapLike {
            artist: m.meta.artist.clone(),
            title: m.meta.title.clone(),
            creator: m.meta.creator.clone(),
            version: m.meta.version.clone(),
            folder: m.folder.clone(),
            osu_file: m.osu_file.clone(),
            bg_file: m.meta.bg_file.clone(),
            map_id: m.meta.beatmap_id,
            set_id: m.meta.set_id,
        }
    }
}

impl RawStateLike {
    pub fn into_raw_map(self) -> RawMap {
        RawMap {
            artist: self.map.artist,
            title: self.map.title,
            creator: self.map.creator,
            version: self.map.version,
            folder: self.map.folder,
            osu_file: self.map.osu_file,
            bg_file: self.map.bg_file,
            map_id: self.map.map_id,
            set_id: self.map.set_id,
            ..Default::default()
        }
    }
}

#[allow(dead_code)]
pub fn demos_mods(mods: u32) -> String {
    mods_to_string(mods)
}
