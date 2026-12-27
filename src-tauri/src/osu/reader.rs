use super::expr::Node;
use super::process::Process;
use crate::model::{Diag, PatternStatus};
use std::collections::HashMap;
use std::path::PathBuf;

/// AOB signatures inside osu!.exe (1.3.3.x / current stable).
pub const SIGS: &[(&str, &str, bool)] = &[
    ("Status", "48 83 F8 04 73 1E", true),
    ("SettingsClass", "83 E0 20 85 C0 7E 2F", true),
    ("Base", "F8 01 74 04 83 65", true),
    ("Rulesets", "7D 15 A1 ?? ?? ?? ?? 85 C0", true),
    (
        "MenuMods",
        "C8 FF ?? ?? ?? ?? ?? 81 0D ?? ?? ?? ?? 00 08 00 00",
        false,
    ),
    ("PlayTime", "5E 5F 5D C3 A1 ?? ?? ?? ?? 89 ?? 04", false),
    // Gameplay/audio clock used for hit judgements (same clock as beatmap object times).
    ("AudioTime", "DE E9 83 EC 04 D9 1C 24 E8 ?? ?? ?? ?? 8B 85", false),
    ("ChatChecker", "0A D7 23 3C 00 00 ?? 01", false),
    ("SkinData", "75 21 8B 1D", false),
];

/// Pointer-chain expressions. `[...]` dereferences a 32-bit pointer.
const TAG_DEFS: &[(&str, &str)] = &[
    ("status", "[Status - 0x4]"),
    ("menu_mode", "[Base - 0x33]"),
    ("menu_mods", "[MenuMods + 0x9]"),
    ("play_time", "[PlayTime + 0x5]"),
    ("audio_time", "[AudioTime + 0x1E]"),
    ("songs_folder", "[[Settings + 0xB8] + 0x4]"),
    // selected beatmap info
    ("artist", "[[Beatmap] + 0x18]"),
    ("title", "[[Beatmap] + 0x24]"),
    ("creator", "[[Beatmap] + 0x7C]"),
    ("version", "[[Beatmap] + 0xAC]"),
    ("folder", "[[Beatmap] + 0x78]"),
    ("osu_file", "[[Beatmap] + 0x90]"),
    ("audio_file", "[[Beatmap] + 0x64]"),
    ("bg_file", "[[Beatmap] + 0x68]"),
    ("md5", "[[Beatmap] + 0x6C]"),
    ("ar", "[Beatmap] + 0x2C"),
    ("cs", "[Beatmap] + 0x30"),
    ("hp_stat", "[Beatmap] + 0x34"),
    ("od", "[Beatmap] + 0x38"),
    ("map_id", "[Beatmap] + 0xC8"),
    ("set_id", "[Beatmap] + 0xCC"),
    ("object_count", "[Beatmap] + 0xF8"),
    // live gameplay (current osu! stable field offsets, verified against tosu)
    ("retries", "[Base - 0x33] + 0x8"),
    ("gameplay_base", "[Ruleset + 0x64]"),
    ("score_base", "[[Ruleset + 0x64] + 0x38]"),
    ("hp_base", "[[Ruleset + 0x64] + 0x40]"),
    ("acc_base", "[[Ruleset + 0x64] + 0x48]"),
    ("player_name", "[[[Ruleset + 0x64] + 0x38] + 0x28]"),
    ("hit_errors", "[[[Ruleset + 0x64] + 0x38] + 0x38]"),
    ("mode", "[[Ruleset + 0x64] + 0x38] + 0x64"),
    ("max_combo", "[[Ruleset + 0x64] + 0x38] + 0x68"),
    ("hit100", "[[Ruleset + 0x64] + 0x38] + 0x88"),
    ("hit300", "[[Ruleset + 0x64] + 0x38] + 0x8A"),
    ("hit50", "[[Ruleset + 0x64] + 0x38] + 0x8C"),
    ("hit_miss", "[[Ruleset + 0x64] + 0x38] + 0x92"),
    ("combo", "[[Ruleset + 0x64] + 0x38] + 0x94"),
    ("hp_smooth", "[[Ruleset + 0x64] + 0x40] + 0x14"),
    ("hp", "[[Ruleset + 0x64] + 0x40] + 0x1C"),
    ("accuracy", "[[Ruleset + 0x64] + 0x48] + 0xC"),
    ("score_proc", "[[Ruleset + 0x64] + 0x38] + 0x54"),
    ("score_v1", "[[Ruleset + 0x64] + 0x38] + 0x78"),
];

#[allow(dead_code)]
#[derive(Clone, Debug, Default)]
pub struct RawMap {
    pub artist: String,
    pub title: String,
    pub creator: String,
    pub version: String,
    pub folder: String,
    pub osu_file: String,
    pub audio_file: String,
    pub bg_file: String,
    pub md5: String,
    pub ar: f32,
    pub cs: f32,
    pub hp: f32,
    pub od: f32,
    pub map_id: i32,
    pub set_id: i32,
    pub object_count: i32,
}

impl RawMap {
    pub fn is_valid(&self) -> bool {
        !self.folder.is_empty() && self.osu_file.to_ascii_lowercase().ends_with(".osu")
    }
}

#[allow(dead_code)]
#[derive(Clone, Debug, Default)]
pub struct RawGameplay {
    pub mode: i32,
    pub retries: i32,
    pub player_name: String,
    pub mods: u32,
    pub max_combo: i32,
    pub score: i32,
    pub hit300: i32,
    pub hit100: i32,
    pub hit50: i32,
    pub hit_miss: i32,
    pub combo: i32,
    pub hp: f64,
    pub hp_smooth: f64,
    pub accuracy: f64,
    pub hit_errors: Vec<i32>,
}

#[allow(dead_code)]
#[derive(Clone, Debug, Default)]
pub struct RawState {
    pub status: u32,
    pub menu_mode: Option<i32>,
    pub menu_mods: u32,
    pub play_time: i32,
    /// Audio/gameplay clock used by hit judgements, if its signature was found.
    pub audio_time: Option<i32>,
    pub map: Option<RawMap>,
    pub gameplay: Option<RawGameplay>,
    /// Score shown on the results / replay info screen (status 7).
    pub result: Option<RawGameplay>,
}

pub struct OsuReader {
    pub proc: Process,
    pub patterns: Vec<PatternStatus>,
    vars: HashMap<String, i64>,
    tags: HashMap<&'static str, Node>,
    pub songs_dir: PathBuf,
    pub notes: Vec<String>,
}

impl OsuReader {
    pub fn attach() -> Result<OsuReader, Diag> {
        let proc = match Process::find("osu!.exe") {
            Some(p) => p,
            None => {
                return Err(Diag {
                    process_found: false,
                    notes: vec!["osu!.exe is not running".into()],
                    ..Default::default()
                })
            }
        };
        let mut patterns = Vec::new();
        let mut vars: HashMap<String, i64> = HashMap::new();
        let mut missing_required = Vec::new();
        let sig_strings: Vec<&str> = SIGS.iter().map(|(_, sig, _)| *sig).collect();
        let addrs = proc.scan_many(&sig_strings);
        for ((name, sig, required), addr) in SIGS.iter().zip(addrs.into_iter()) {
            patterns.push(PatternStatus {
                name: name.to_string(),
                pattern: sig.to_string(),
                ok: addr.is_some(),
                addr: addr.map(|a| format!("0x{a:X}")),
            });
            match addr {
                Some(a) => {
                    vars.insert(name.to_string(), a as i64);
                }
                None => {
                    if *required {
                        missing_required.push(name.to_string());
                    }
                }
            }
        }

        let mut base_diag = Diag {
            process_found: true,
            process_name: Some("osu!.exe".into()),
            pid: proc.pid,
            base: format!("0x{:X}", proc.base),
            size: proc.size as u32,
            patterns: patterns.clone(),
            notes: Vec::new(),
            ..Default::default()
        };

        if !missing_required.is_empty() {
            base_diag
                .notes
                .push(format!("Missing signatures: {}", missing_required.join(", ")));
            return Err(base_diag);
        }

        // Resolve virtual variables (functions in the original reader).
        let eval_expr = |expr: &str, vars: &HashMap<String, i64>| -> Option<i64> {
            let node = Node::parse(expr)?;
            node.eval(
                &|name| vars.get(name).copied(),
                &|addr| proc.read_u32(addr),
            )
        };

        let settings = eval_expr("[SettingsClass + 0x8]", &vars);
        let ruleset = eval_expr("[[Rulesets - 0xB] + 0x4]", &vars);
        let beatmap = eval_expr("[Base - 0xC]", &vars);

        let mut notes = Vec::new();
        for (name, val) in [
            ("Settings", settings),
            ("Ruleset", ruleset),
            ("Beatmap", beatmap),
        ] {
            match val {
                Some(v) if v > 0 => {
                    vars.insert(name.to_string(), v);
                }
                _ => notes.push(format!("Failed to resolve {name}")),
            }
        }

        if !vars.contains_key("Ruleset") || !vars.contains_key("Beatmap") {
            base_diag.notes.extend(notes);
            return Err(base_diag);
        }

        let mut tags = HashMap::new();
        for (key, expr) in TAG_DEFS {
            match Node::parse(expr) {
                Some(n) => {
                    tags.insert(*key, n);
                }
                None => notes.push(format!("Bad tag expression for {key}: {expr}")),
            }
        }

        let exe_dir = PathBuf::from(&proc.exe_path)
            .parent()
            .map(|p| p.to_path_buf())
            .unwrap_or_default();

        let mut reader = OsuReader {
            proc,
            patterns,
            vars,
            tags,
            songs_dir: exe_dir.join("Songs"),
            notes,
        };

        if let Some(folder) = reader.read_string("songs_folder") {
            let trimmed = folder.trim().to_string();
            if !trimmed.is_empty() && PathBuf::from(&trimmed).exists() {
                reader.songs_dir = PathBuf::from(trimmed);
            }
        }
        Ok(reader)
    }

    pub fn exe_dir(&self) -> PathBuf {
        PathBuf::from(&self.proc.exe_path)
            .parent()
            .map(|p| p.to_path_buf())
            .unwrap_or_default()
    }

    /// Evaluates static meta-variables (Ruleset/Beatmap/Settings) on demand.
    /// They are mutable globals in osu! and change between menu/select/play,
    /// so they must never be cached at attach time.
    fn meta_var(&self, name: &str) -> Option<i64> {
        let expr = match name {
            "Ruleset" => "[[Rulesets - 0xB] + 0x4]",
            "Settings" => "[SettingsClass + 0x8]",
            "Beatmap" => "[Base - 0xC]",
            _ => return self.vars.get(name).copied(),
        };
        let node = Node::parse(expr)?;
        node.eval(
            &|n| self.vars.get(n).copied(),
            &|addr| self.proc.read_u32(addr),
        )
    }

    #[allow(dead_code)]
    pub fn ruleset_values(&self) -> (i64, i64, i64, i64) {
        let cached_rs = self.vars.get("Ruleset").copied().unwrap_or(0);
        let dyn_rs = self.meta_var("Ruleset").unwrap_or(0);
        let cached_bm = self.vars.get("Beatmap").copied().unwrap_or(0);
        let dyn_bm = self.meta_var("Beatmap").unwrap_or(0);
        (cached_rs, dyn_rs, cached_bm, dyn_bm)
    }

    fn eval_tag(&self, key: &str) -> Option<usize> {
        let node = self.tags.get(key)?;
        let v = node.eval(
            &|name| self.meta_var(name),
            &|addr| self.proc.read_u32(addr),
        )?;
        if v < 0x10000 {
            return None;
        }
        Some(v as usize)
    }

    fn read_string(&self, key: &str) -> Option<String> {
        let addr = self.eval_tag(key)?;
        self.proc.read_dotnet_string(addr)
    }

    fn read_i32(&self, key: &str) -> Option<i32> {
        let addr = self.eval_tag(key)?;
        self.proc.read_i32(addr)
    }

    fn read_u32(&self, key: &str) -> Option<u32> {
        let addr = self.eval_tag(key)?;
        self.proc.read_u32(addr)
    }

    fn read_i16(&self, key: &str) -> Option<i16> {
        let addr = self.eval_tag(key)?;
        self.proc.read_i16(addr)
    }

    fn read_f32(&self, key: &str) -> Option<f32> {
        let addr = self.eval_tag(key)?;
        self.proc.read_f32(addr)
    }

    fn read_f64(&self, key: &str) -> Option<f64> {
        let addr = self.eval_tag(key)?;
        self.proc.read_f64(addr)
    }

    pub fn read_map(&self) -> Option<RawMap> {
        let folder = self.read_string("folder").unwrap_or_default();
        let osu_file = self.read_string("osu_file").unwrap_or_default();
        let map = RawMap {
            artist: self.read_string("artist").unwrap_or_default(),
            title: self.read_string("title").unwrap_or_default(),
            creator: self.read_string("creator").unwrap_or_default(),
            version: self.read_string("version").unwrap_or_default(),
            folder,
            osu_file,
            audio_file: self.read_string("audio_file").unwrap_or_default(),
            bg_file: self.read_string("bg_file").unwrap_or_default(),
            md5: self.read_string("md5").unwrap_or_default(),
            ar: self.read_f32("ar").unwrap_or(0.0),
            cs: self.read_f32("cs").unwrap_or(0.0),
            hp: self.read_f32("hp_stat").unwrap_or(0.0),
            od: self.read_f32("od").unwrap_or(0.0),
            map_id: self.read_i32("map_id").unwrap_or(0),
            set_id: self.read_i32("set_id").unwrap_or(0),
            object_count: self.read_i32("object_count").unwrap_or(0),
        };
        if map.is_valid() {
            Some(map)
        } else {
            None
        }
    }

    #[allow(dead_code)]
    pub fn debug_find5(&self) -> String {
        use std::sync::Mutex;
        let hits: Mutex<Vec<(usize, i32, i16, i16, i16, i16, i16, i16)>> = Mutex::new(Vec::new());
        self.proc.scan_all(|base, buf| {
            let mut i = 0usize;
            while i + 0xA0 <= buf.len() {
                let mode = i32::from_le_bytes([buf[i + 0x64], buf[i + 0x65], buf[i + 0x66], buf[i + 0x67]]);
                if mode == 0 {
                    let maxc = i16::from_le_bytes([buf[i + 0x68], buf[i + 0x69]]);
                    let score = i32::from_le_bytes([buf[i + 0x78], buf[i + 0x79], buf[i + 0x7A], buf[i + 0x7B]]);
                    let h100 = i16::from_le_bytes([buf[i + 0x88], buf[i + 0x89]]);
                    let h300 = i16::from_le_bytes([buf[i + 0x8A], buf[i + 0x8B]]);
                    let h50 = i16::from_le_bytes([buf[i + 0x8C], buf[i + 0x8D]]);
                    let miss = i16::from_le_bytes([buf[i + 0x92], buf[i + 0x93]]);
                    let combo = i16::from_le_bytes([buf[i + 0x94], buf[i + 0x95]]);
                    if h300 > 0
                        && h300 < 20000
                        && maxc > 0
                        && maxc < 20000
                        && combo >= 0
                        && h100 >= 0
                        && h50 >= 0
                        && miss >= 0
                        && score > 1000
                    {
                        hits.lock().unwrap().push((base + i, score, combo, maxc, h300, h100, h50, miss));
                    }
                }
                i += 4;
            }
            false
        });
        let mut hs = hits.into_inner().unwrap();
        hs.sort_by(|a, b| b.1.cmp(&a.1));
        hs.truncate(6);
        let mut out = format!("FIND5 candidates={}", hs.len());
        for (addr, score, combo, maxc, h300, h100, h50, miss) in &hs {
            out.push_str(&format!(
                "\n  cand=0x{addr:X} score={score} combo={combo} max={maxc} h={h300}/{h100}/{h50}/{miss}"
            ));
            // find who points to this score object (should be gameplay+0x38)
            let target = *addr as u32;
            let mut refs: Vec<(usize, usize)> = Vec::new();
            self.proc.scan_all(|base, buf| {
                let t = target.to_le_bytes();
                let mut i = 0usize;
                while i + 4 <= buf.len() {
                    if buf[i] == t[0] && buf[i + 1] == t[1] && buf[i + 2] == t[2] && buf[i + 3] == t[3] {
                        refs.push((base + i, 0));
                        if refs.len() > 8 {
                            return true;
                        }
                    }
                    i += 4;
                }
                false
            });
            for (holder, _) in refs.iter().take(4) {
                let g = holder.wrapping_sub(0x38);
                let rs = self.vars.get("Ruleset").copied().unwrap_or(0) as usize;
                let rel = if g >= rs && g < rs + 0x400 {
                    format!("rs+0x{:X}", g - rs)
                } else {
                    "?".into()
                };
                let hp = self.proc.read_u32(g + 0x40);
                let acc = self.proc.read_u32(g + 0x48);
                out.push_str(&format!(
                    "\n    ref@0x{holder:X} => G=0x{g:X} ({rel}) G+0x40={hp:X?} G+0x48={acc:X?} G+0x50={:X?}",
                    self.proc.read_u32(g + 0x50)
                ));
            }
        }
        out
    }

    #[allow(dead_code)]
    pub fn debug_raw5(&self) -> String {
        let rs = self.vars.get("Ruleset").copied().unwrap_or(0) as usize;
        let gp = self.proc.read_u32(rs + 0x64).unwrap_or(0) as usize;
        let alt = self.proc.read_u32(rs + 0xF8).unwrap_or(0) as usize;
        let sb = if alt >= 0x10000 {
            self.proc.read_u32(alt + 0x38).unwrap_or(0) as usize
        } else {
            0
        };
        let dump = |base: usize, len: usize| -> String {
            let mut s = String::new();
            let mut off = 0usize;
            while off < len {
                let mut line = format!("    +{off:03X}:");
                for k in 0..4 {
                    match self.proc.read_u32(base + off + k * 4) {
                        Some(v) => line.push_str(&format!(" {v:08X}")),
                        None => break,
                    }
                }
                s.push_str(&line);
                s.push('\n');
                off += 16;
            }
            s
        };
        format!(
            "RAW5 rs=0x{rs:X} gp=0x{gp:X} alt=0x{alt:X} sb=0x{sb:X}\n  gp:\n{}  alt:\n{}  sb:\n{}",
            dump(gp, 0x60),
            dump(alt, 0x60),
            dump(sb, 0xA0)
        )
    }

    #[allow(dead_code)]
    pub fn debug_scan5(&self) -> String {
        let rs = self.vars.get("Ruleset").copied().unwrap_or(0) as usize;
        let gp = self.proc.read_u32(rs + 0x64).unwrap_or(0);
        let rbase = self.proc.read_u32(rs + 0x38).unwrap_or(0) as usize;
        let mut out = format!("DEBUG5 rs=0x{rs:X} gp=0x{gp:X} rbase=0x{rbase:X}");
        for off in (0..0x240).step_by(4) {
            let Some(v) = self.proc.read_u32(rs + off) else { continue };
            if !(0x10000..0x7FFF_0000).contains(&v) {
                continue;
            }
            let a = v as usize;
            // Score-like object: mode at +0x64 in 0..=3, combo at +0x94 sane, hit300 sane.
            if let (Some(m), Some(c), Some(h)) = (
                self.proc.read_i32(a + 0x64),
                self.proc.read_i16(a + 0x94),
                self.proc.read_i16(a + 0x8A),
            ) {
                if (0..=3).contains(&m) && (0..20000).contains(&c) && (0..30000).contains(&h) {
                    out.push_str(&format!(
                        "\n  SCOREOBJ rs+0x{off:X}->0x{a:X} mode={m} combo={c} max={:?} score={:?} h300={h} h100={:?} h50={:?} miss={:?} accptr={:?}",
                        self.proc.read_i16(a + 0x68),
                        self.proc.read_i32(a + 0x78),
                        self.proc.read_i16(a + 0x88),
                        self.proc.read_i16(a + 0x8C),
                        self.proc.read_i16(a + 0x92),
                        self.proc.read_u32(a + 0x48)
                    ));
                }
            }
            // Gameplay-like object: +0x38 points to a score-like object.
            if let Some(sb) = self.proc.read_u32(a + 0x38) {
                if (0x10000..0x7FFF_0000).contains(&sb) {
                    let sba = sb as usize;
                    if let (Some(m), Some(c)) = (
                        self.proc.read_i32(sba + 0x64),
                        self.proc.read_i16(sba + 0x94),
                    ) {
                        if (0..=3).contains(&m) && (0..20000).contains(&c) {
                            out.push_str(&format!(
                                "\n  GAMEPLAYOBJ rs+0x{off:X}->0x{a:X} score=0x{sba:X} mode={m} combo={c} scorev={:?} h300={:?} hp=0x{:X} acc=0x{:X}",
                                self.proc.read_i32(sba + 0x78),
                                self.proc.read_i16(sba + 0x8A),
                                self.proc.read_u32(a + 0x40).unwrap_or(0),
                                self.proc.read_u32(a + 0x48).unwrap_or(0)
                            ));
                        }
                    }
                }
            }
        }
        out
    }

    pub fn read_gameplay(&self) -> Option<RawGameplay> {
        let ruleset = self.meta_var("Ruleset")? as usize;
        let score_base = self.eval_tag("score_base")?;
        // Mods are XOR-obfuscated across two int fields of the mods object.
        let mods_ptr = self.proc.read_u32(score_base + 0x1C).unwrap_or(0) as usize;
        let mods1 = self.proc.read_u32(mods_ptr + 0xC).unwrap_or(0);
        let mods2 = self.proc.read_u32(mods_ptr + 0x8).unwrap_or(0);
        // Score v1 lives in the score object; v2 / spectate lives in the ruleset.
        let score_processor = self.read_i32("score_proc").unwrap_or(0);
        let score = if score_processor == 0 {
            self.read_i32("score_v1").unwrap_or(0)
        } else {
            self.proc.read_i32(ruleset + 0xF8).unwrap_or(0)
        };
        let errors = self
            .eval_tag("hit_errors")
            .map(|addr| self.proc.read_i32_list(addr, 20000))
            .unwrap_or_default();
        let g = RawGameplay {
            mode: self.read_i32("mode").unwrap_or(-1),
            retries: self.read_i32("retries").unwrap_or(0),
            player_name: self.read_string("player_name").unwrap_or_default(),
            mods: mods1 ^ mods2,
            max_combo: self.read_i16("max_combo").unwrap_or(0) as i32,
            score,
            hit300: self.read_i16("hit300").unwrap_or(0) as i32,
            hit100: self.read_i16("hit100").unwrap_or(0) as i32,
            hit50: self.read_i16("hit50").unwrap_or(0) as i32,
            hit_miss: self.read_i16("hit_miss").unwrap_or(0) as i32,
            combo: self.read_i16("combo").unwrap_or(0) as i32,
            hp: self.read_f64("hp").unwrap_or(0.0),
            hp_smooth: self.read_f64("hp_smooth").unwrap_or(0.0),
            accuracy: self.read_f64("accuracy").unwrap_or(0.0),
            hit_errors: errors,
        };
        Some(g)
    }

    /// Reads the score object of the results / replay info screen
    /// (`[Ruleset + 0x38]`, same score layout as gameplay's scoreBase).
    pub fn read_result(&self) -> Option<RawGameplay> {
        let ruleset = self.meta_var("Ruleset")? as usize;
        let base = self.proc.read_u32(ruleset + 0x38)? as usize;
        if base < 0x10000 {
            return None;
        }
        let mode = self.proc.read_i32(base + 0x64)?;
        if !(0..=3).contains(&mode) {
            return None;
        }
        let mods_ptr = self.proc.read_u32(base + 0x1C).unwrap_or(0) as usize;
        let mods = if mods_ptr >= 0x10000 {
            self.proc.read_u32(mods_ptr + 0xC).unwrap_or(0)
                ^ self.proc.read_u32(mods_ptr + 0x8).unwrap_or(0)
        } else {
            0
        };
        let score = self.proc.read_i32(base + 0x78).unwrap_or(0);
        let max_combo = self.proc.read_i16(base + 0x68).unwrap_or(0) as i32;
        let hit300 = self.proc.read_i16(base + 0x8A).unwrap_or(0) as i32;
        let hit100 = self.proc.read_i16(base + 0x88).unwrap_or(0) as i32;
        let hit50 = self.proc.read_i16(base + 0x8C).unwrap_or(0) as i32;
        let hit_miss = self.proc.read_i16(base + 0x92).unwrap_or(0) as i32;
        if score <= 0 || hit300 < 0 || hit100 < 0 || hit50 < 0 || hit_miss < 0 || max_combo <= 0 {
            return None;
        }
        Some(RawGameplay {
            mode,
            retries: 0,
            player_name: self
                .proc
                .read_u32(base + 0x28)
                .and_then(|a| self.proc.read_dotnet_string(a as usize))
                .unwrap_or_default(),
            mods,
            max_combo,
            score,
            hit300,
            hit100,
            hit50,
            hit_miss,
            combo: max_combo,
            hp: 0.0,
            hp_smooth: 0.0,
            accuracy: 0.0,
            hit_errors: Vec::new(),
        })
    }

    pub fn read_state(&self) -> RawState {
        let status = self.read_u32("status").unwrap_or(0);
        let menu_mode = self.read_i32("menu_mode");
        let menu_mods = self.read_u32("menu_mods").unwrap_or(0);
        let play_time = self.read_i32("play_time").unwrap_or(0);
        let map = self.read_map();
        let gameplay = if status == 2 {
            self.read_gameplay()
        } else {
            None
        };
        let result = if status == 7 {
            self.read_result()
        } else {
            None
        };
        // Re-read the gameplay clock AFTER the hit-error list was snapshotted.
        // The analyzer matches new hit errors to beatmap objects by press time,
        // so the clock must be taken at the same moment as the errors (reading
        // the map strings and gameplay fields can otherwise lag by 10+ ms).
        let play_time = self.read_i32("play_time").unwrap_or(play_time);
        let audio_time = self.read_i32("audio_time");
        RawState {
            status,
            menu_mode,
            menu_mods,
            play_time,
            audio_time,
            map,
            gameplay,
            result,
        }
    }

    pub fn diag(&self, status_raw: Option<u32>, mode: Option<i32>) -> Diag {
        Diag {
            process_found: true,
            process_name: Some("osu!.exe".into()),
            pid: self.proc.pid,
            base: format!("0x{:X}", self.proc.base),
            size: self.proc.size as u32,
            patterns: self.patterns.clone(),
            status_raw,
            mode,
            notes: self.notes.clone(),
            osu_dir: Some(self.exe_dir().to_string_lossy().to_string()),
            demo: false,
        }
    }
}
