use serde::{Deserialize, Serialize};

#[derive(Clone, Serialize, Deserialize, Default, Debug)]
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

#[derive(Clone, Serialize, Deserialize, Default, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Hits {
    pub n300: u32,
    pub n100: u32,
    pub n50: u32,
    pub miss: u32,
    pub slider_breaks: u32,
}

#[derive(Clone, Serialize, Deserialize, Default, Debug)]
#[serde(rename_all = "camelCase")]
pub struct PpInfo {
    pub live: f64,
    pub fc: f64,
    pub delta: f64,
}

#[derive(Clone, Serialize, Deserialize, Default, Debug)]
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
#[derive(Clone, Serialize, Deserialize, Default, Debug)]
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

#[derive(Clone, Serialize, Deserialize, Default, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Player {
    pub name: String,
    pub avatar: Option<String>,
}

#[derive(Clone, Serialize, Deserialize, Debug)]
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

#[derive(Clone, Serialize, Deserialize, Default, Debug)]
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
}

#[derive(Clone, Serialize, Deserialize, Default, Debug)]
#[serde(rename_all = "camelCase")]
pub struct MapMedia {
    pub key: String,
    pub bg_data: Option<String>,
    pub palette: Palette,
}

#[derive(Clone, Serialize, Deserialize, Default, Debug)]
#[serde(rename_all = "camelCase")]
pub struct PatternStatus {
    pub name: String,
    pub pattern: String,
    pub ok: bool,
    pub addr: Option<String>,
}

#[derive(Clone, Serialize, Deserialize, Default, Debug)]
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
