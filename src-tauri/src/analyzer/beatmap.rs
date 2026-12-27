use std::path::Path;

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum ObjKind {
    Circle,
    Slider,
}

impl ObjKind {
    pub fn as_str(self) -> &'static str {
        match self {
            ObjKind::Circle => "circle",
            ObjKind::Slider => "slider",
        }
    }
}

#[derive(Clone, Debug)]
pub struct HitObject {
    /// Time on the real gameplay clock (after DT/HT), milliseconds.
    pub time_ms: f64,
    /// Centre in osu! playfield pixels (512 x 384).
    pub x: f32,
    pub y: f32,
    pub kind: ObjKind,
    pub radius: f32,
}

#[allow(dead_code)]
#[derive(Clone, Debug)]
pub struct ParsedMap {
    pub objects: Vec<HitObject>,
    pub win300: f32,
    pub win100: f32,
    pub win50: f32,
    pub speed: f64,
    pub od: f32,
    pub cs: f32,
    pub radius: f32,
}

const MOD_EASY: u32 = 2;
const MOD_HARD_ROCK: u32 = 16;
const MOD_DOUBLE_TIME: u32 = 64;
const MOD_HALF_TIME: u32 = 256;
const MOD_NIGHTCORE: u32 = 512;

/// Real-time speed multiplier of the map clock.
pub fn speed_for_mods(mods: u32) -> f64 {
    if mods & (MOD_DOUBLE_TIME | MOD_NIGHTCORE) != 0 {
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

/// Parses hit circles and slider heads from an `.osu` file with the given mods applied.
pub fn parse(path: &Path, mods: u32) -> Option<ParsedMap> {
    let bytes = std::fs::read(path).ok()?;
    let text = String::from_utf8_lossy(&bytes);
    let speed = speed_for_mods(mods);

    let mut section = String::new();
    let mut mode = 0i32;
    let mut cs = 5.0f32;
    let mut od = 5.0f32;
    let mut raw_objects: Vec<(f64, f32, f32, ObjKind)> = Vec::new();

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
                        _ => {}
                    }
                }
            }
            "HitObjects" => {
                let parts: Vec<&str> = line.split(',').collect();
                if parts.len() < 5 {
                    continue;
                }
                let x: f32 = parts[0].trim().parse().unwrap_or(256.0);
                let y: f32 = parts[1].trim().parse().unwrap_or(192.0);
                let time: f64 = parts[2].trim().parse().unwrap_or(0.0);
                let ty: u32 = parts[3].trim().parse().unwrap_or(0);
                let kind = if ty & 1 != 0 {
                    ObjKind::Circle
                } else if ty & 2 != 0 {
                    ObjKind::Slider
                } else {
                    // Spinners (8) do not produce a standard hit error entry.
                    continue;
                };
                raw_objects.push((time, x, y, kind));
            }
            _ => {}
        }
    }
    if mode != 0 || raw_objects.is_empty() {
        return None;
    }

    let mut eff_cs = cs;
    let mut eff_od = od;
    if mods & MOD_HARD_ROCK != 0 {
        eff_cs = (eff_cs * 1.3).min(10.0);
        eff_od = (eff_od * 1.4).min(10.0);
    } else if mods & MOD_EASY != 0 {
        eff_cs *= 0.5;
        eff_od *= 0.5;
    }
    let radius = radius_for_cs(eff_cs);
    let win300 = (80.0 - 6.0 * eff_od).max(10.0);
    let win100 = (140.0 - 8.0 * eff_od).max(win300 + 10.0);
    let win50 = (200.0 - 10.0 * eff_od).max(win100 + 10.0);

    raw_objects.sort_by(|a, b| a.0.partial_cmp(&b.0).unwrap_or(std::cmp::Ordering::Equal));
    let objects = raw_objects
        .into_iter()
        .map(|(time, x, y, kind)| HitObject {
            time_ms: time / speed,
            x,
            y,
            kind,
            radius,
        })
        .collect();

    Some(ParsedMap {
        objects,
        win300,
        win100,
        win50,
        speed,
        od: eff_od,
        cs: eff_cs,
        radius,
    })
}
