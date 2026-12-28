use serde::{Deserialize, Serialize};

#[derive(Clone, Serialize, Deserialize, Default, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct MapInfo {
    pub key: String,
    pub folder: String,
    pub osu_file: String,
    pub artist: String,
    pub title: String,
    pub creator: String,
    pub version: String,
    pub ar: f32,
    pub cs: f32,
    pub od: f32,
    pub hp: f32,
    pub stars: f32,
    pub preview_pp: f64,
    pub max_combo: u32,
    pub length_ms: i64,
    pub first_obj_ms: i64,
    pub bpm: f32,
    pub mods: u32,
    pub mods_str: String,
    pub beatmap_id: i32,
    pub set_id: i32,
    pub bg_name: String,
    pub has_bg: bool,
}

#[derive(Clone, Serialize, Deserialize, Default, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Hits {
    pub n300: u32,
    pub n100: u32,
    pub n50: u32,
    pub miss: u32,
    pub slider_breaks: u32,
}

#[derive(Clone, Serialize, Deserialize, Default, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct PpInfo {
    pub live: f64,
    pub fc: f64,
    pub delta: f64,
}

#[derive(Clone, Serialize, Deserialize, Default, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Gameplay {
    pub active: bool,
    pub paused: bool,
    pub score: i64,
    pub accuracy: f64,
    pub combo: u32,
    pub max_combo: u32,
    pub hp: f64,
    pub hits: Hits,
    pub time_ms: i64,
    pub progress: f64,
    pub hit_errors: Vec<f32>,
    pub ur: f64,
    pub pp: Option<PpInfo>,
    pub grade: String,
}

/// Detailed score shown on the results / replay info screen.
#[derive(Clone, Serialize, Deserialize, Default, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ResultInfo {
    pub score: i64,
    pub accuracy: f64,
    pub combo: u32,
    pub hits: Hits,
    pub pp: Option<f64>,
    pub grade: String,
    pub mods: u32,
    pub mods_str: String,
}

#[derive(Clone, Serialize, Deserialize, Default, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Player {
    pub name: String,
    /// osu! user id the avatar belongs to (0 = unknown).
    pub uid: u32,
}

#[derive(Clone, Serialize, Deserialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Palette {
    pub accent: String,
    pub accent2: String,
    pub tint: String,
    pub ink: String,
    pub is_dark: bool,
    pub bg_avg: String,
}

impl Default for Palette {
    fn default() -> Self {
        Self {
            accent: "#0A84FF".into(),
            accent2: "#5E5CE6".into(),
            tint: "#1C1C1E".into(),
            ink: "#F5F5F7".into(),
            is_dark: true,
            bg_avg: "#141418".into(),
        }
    }
}

#[derive(Clone, Serialize, Deserialize, Default, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct TabletAreaPrefs {
    pub width: f32,
    pub height: f32,
    #[serde(default)]
    pub source: String,
}

impl TabletAreaPrefs {
    /// Width/height are stored in millimetres; reject nonsensical values.
    pub fn valid(&self) -> bool {
        self.width.is_finite()
            && self.height.is_finite()
            && (5.0..=600.0).contains(&self.width)
            && (5.0..=600.0).contains(&self.height)
    }
}

#[derive(Clone, Serialize, Deserialize, Default, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct DetectProbe {
    pub name: String,
    pub ok: bool,
    pub detail: String,
}

#[derive(Clone, Serialize, Deserialize, Default, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct DetectResult {
    pub found: Option<TabletAreaPrefs>,
    pub probes: Vec<DetectProbe>,
}

/// One resolved hit object (a hit, a miss, or a slider head) in play order.
#[derive(Clone, Serialize, Deserialize, Default, Debug, PartialEq)]
#[serde(default, rename_all = "camelCase")]
pub struct AnalyzerNote {
    pub index: u32,
    /// Object time on the map/audio gameplay clock, milliseconds.
    /// DT/HT do not rescale object/replay times; they change how fast map time
    /// advances relative to wall-clock time.
    pub time_ms: f64,
    pub kind: String,
    pub x: f32,
    pub y: f32,
    /// Hit-object radius in osu! pixels (CS + mods). 0 if unknown (old data).
    pub radius: f32,
    /// Signed timing error in ms (positive = late). None for misses.
    pub timing_ms: Option<f32>,
    /// Cursor distance from the object centre at the press, osu! px.
    pub aim_px: Option<f32>,
    /// The same distance in object radii.
    pub aim_r: Option<f32>,
    /// Cursor offset relative to the object centre (cursor - centre), osu! px.
    pub aim_dx: Option<f32>,
    pub aim_dy: Option<f32>,
    /// Approximate position uncertainty (osu! px) from sampling cadence and
    /// local cursor speed; derived, not an error bound.
    pub aim_uncertainty_px: Option<f32>,
    pub jump_dist: f32,
    pub jump_time: f32,
    pub peak_speed: Option<f32>,
    /// "300" | "100" | "50" | "miss"
    pub verdict: String,
    /// "" | "late" | "early" | "edge" | "not_reached" | "timing"
    pub reason: String,
}

#[derive(Clone, Serialize, Deserialize, Default, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct TabletAdvice {
    pub have_area: bool,
    pub area_w: f32,
    pub area_h: f32,
    pub source: String,
    /// "no_area" | "collecting" | "abstain"
    pub code: String,
    /// True when no recommendation is issued (including unvalidated model).
    pub abstain: bool,
    /// "no_area" | "collecting" | "no_validated_model" | "insufficient_quality"
    pub abstain_reason: String,
    /// Experimental heuristic class ("keep" | "shrink" | "enlarge" | "balanced"),
    /// shown only as a descriptive unvalidated estimate, never as advice.
    pub experimental_code: String,
    /// Identifier of the model behind the numbers ("heuristic_v1_unvalidated").
    pub model: String,
    pub rec_w: f32,
    pub rec_h: f32,
    pub delta_pct: f32,
    pub speed_pressure: f32,
    pub precision_pressure: f32,
    pub notes: u32,
    pub notes_needed: u32,
    /// Number of sessions (maps) the advice was computed from.
    #[serde(default)]
    pub sessions: u32,
    pub late_share: f32,
    pub edge_share: f32,
}

/// Version of Analyzer metric definitions/contracts. Bumped when formulas or
/// semantics change in a way that makes old/new reports incomparable.
pub const ANALYZER_METRIC_VERSION: u32 = 3;

/// Provenance and estimate/verification metadata for a report.
#[derive(Clone, Serialize, Deserialize, Default, Debug, PartialEq)]
#[serde(default, rename_all = "camelCase")]
pub struct AnalyzerQuality {
    /// "estimated" | "verified" | "demo"
    pub label: String,
    /// Where the timeline/clock came from ("memory_audio_time", "memory_play_time",
    /// "replay_frames", "demo", or empty if unknown).
    pub clock_source: String,
    /// Where per-note events came from ("live_memory", "replay_frames", "demo").
    pub notes_source: String,
    /// Whether estimated counts equal the official/header/memory counters, if known.
    pub counts_match: Option<bool>,
    pub official_notes: Option<u32>,
    pub official_hits: Option<u32>,
    pub official_misses: Option<u32>,
    pub estimated_notes: u32,
    pub estimated_hits: u32,
    pub estimated_misses: u32,
    /// Data-quality gate codes (e.g. "counts_mismatch", "timing_insufficient",
    /// "cursor_missing", "live_clock_unverified", "replay_frame_quantization").
    pub flags: Vec<String>,
}

#[derive(Clone, Serialize, Deserialize, Default, Debug, PartialEq)]
#[serde(default, rename_all = "camelCase")]
pub struct Analyzer {
    /// Version of the metric/semantics definitions used for this report.
    pub metric_version: u32,
    /// Provenance / estimate-vs-official counters metadata.
    pub quality: AnalyzerQuality,
    /// "live" | "demo" | "replay"
    pub source: String,
    pub active: bool,
    pub map_name: String,
    pub player: String,
    pub mods: String,
    pub score: i64,
    pub accuracy: f32,
    pub replay_file: String,
    pub win300: f32,
    pub win100: f32,
    pub win50: f32,
    /// Effective approach rate (EZ/HR applied) and its map-time approach
    /// (preempt) in milliseconds; 0 when unknown/old data.
    pub ar: f32,
    pub approach_ms: f32,
    pub notes: u32,
    pub hits: u32,
    pub misses: u32,
    pub timing_mean: f32,
    pub timing_sigma: f32,
    pub ur: f32,
    /// Number of hits with a finite timing error used for timing statistics.
    pub timing_n: u32,
    /// Linear-interpolated 90th percentile of |timing error|, ms (None = no data).
    pub timing_p90_abs: Option<f32>,
    /// Two-sided 95% CI for UR (approximate, normality + n >= 2).
    pub ur_ci_low: Option<f32>,
    pub ur_ci_high: Option<f32>,
    /// "ok" | "insufficient_data" | "no_data" (see analyzer::stats docs).
    pub stats_status: String,
    pub aim_mean_r: f32,
    pub aim_p90_r: f32,
    pub late_share: f32,
    pub early_share: f32,
    pub edge_share: f32,
    pub speed_pressure: f32,
    pub precision_pressure: f32,
    pub last: Option<AnalyzerNote>,
    pub recent: Vec<AnalyzerNote>,
    pub advice: TabletAdvice,
}

/// Cursor position sample in osu! playfield pixels (512 x 384) on the
/// map/audio time axis.
#[derive(Clone, Copy, Serialize, Deserialize, Default, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct CursorPoint {
    pub t: f64,
    pub x: f32,
    pub y: f32,
}

/// Key press/release event on the map-time axis. `key` is a bit mask:
/// 1/2/4/8 correspond to the lower four replay key bits (K1/K2/K3/K4).
#[derive(Clone, Copy, Serialize, Deserialize, Default, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ClickEvent {
    pub t: f64,
    pub x: f32,
    pub y: f32,
    pub key: u32,
    pub down: bool,
}

#[derive(Clone, Serialize, Deserialize, Default, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct AnalyzerReport {
    pub summary: Analyzer,
    pub notes: Vec<AnalyzerNote>,
    /// Total note count in the original session when fewer notes are stored
    /// (history truncation); None when the notes list is complete.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub notes_total: Option<u32>,
    /// Number of notes actually present in `notes` for truncated archives.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub notes_archived: Option<u32>,
    /// Cursor trajectory in osu! pixels for playfield replay visualization.
    /// Empty for archived history sessions (current history schema does not
    /// persist the cursor track).
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub cursor_track: Vec<CursorPoint>,
    /// Click/key transitions for playfield click visualization.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub clicks: Vec<ClickEvent>,
    /// "replay_frames" (real key transitions from replay frames) or
    /// "live_hits" (derived press pulses from live hit timings); empty = none.
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub clicks_source: String,
}

#[derive(Clone, Serialize, Deserialize, Default, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Snapshot {
    pub connected: bool,
    pub demo: bool,
    pub game_state: String,
    pub tick: u64,
    pub map: Option<MapInfo>,
    pub player: Player,
    pub gameplay: Gameplay,
    /// Score shown on the results / replay info screen (if any).
    pub result: Option<ResultInfo>,
    pub palette: Palette,
    pub edit_mode: bool,
    pub message: Option<String>,
    /// Live human-error analysis (read-only; never affects the game).
    #[serde(default)]
    pub analyzer: Analyzer,
}

#[derive(Clone, Serialize, Deserialize, Default, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct MapMedia {
    pub key: String,
    pub bg_data: Option<String>,
    pub palette: Palette,
}

#[derive(Clone, Serialize, Deserialize, Default, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct PatternStatus {
    pub name: String,
    pub pattern: String,
    pub ok: bool,
    pub addr: Option<String>,
}

#[derive(Clone, Serialize, Deserialize, Default, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Diag {
    pub process_found: bool,
    pub process_name: Option<String>,
    pub pid: u32,
    pub base: String,
    pub size: u32,
    pub patterns: Vec<PatternStatus>,
    pub status_raw: Option<u32>,
    pub mode: Option<i32>,
    pub notes: Vec<String>,
    pub osu_dir: Option<String>,
    pub demo: bool,
}
