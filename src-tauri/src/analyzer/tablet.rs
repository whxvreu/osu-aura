use crate::model::{
    AnalyzerNote, DetectProbe, DetectResult, TabletAdvice, TabletAreaPrefs,
};
use std::fs;
use std::path::{Path, PathBuf};

pub const NOTES_NEEDED: u32 = 40;
const PRESSURE_THRESHOLD: f32 = 0.30;

fn percentile(v: Vec<f32>, q: f32) -> f32 {
    super::stats::percentile(&v, q.clamp(0.0, 1.0) as f64).unwrap_or(0.0) as f32
}

fn clamp01(v: f32) -> f32 {
    v.clamp(0.0, 1.0)
}

/// Derives the tablet-area advice from the session's per-note records.
///
/// Two dimensionless pressures drive the advice:
/// - speed pressure: how close the required cursor speed on jumps gets to the
///   player's own 90th-percentile peak speed (large area -> longer hand travel);
/// - precision pressure: cursor spread relative to the object radius (small
///   area -> coarser hand mapping).
pub fn advise(notes: &[AnalyzerNote], area: Option<&TabletAreaPrefs>) -> TabletAdvice {
    let refs: Vec<&AnalyzerNote> = notes.iter().collect();
    advise_refs(&refs, area)
}

/// Same as [`advise`] but over borrowed notes from several sessions at once.
pub fn advise_refs(notes: &[&AnalyzerNote], area: Option<&TabletAreaPrefs>) -> TabletAdvice {
    let total = notes.len() as u32;
    let hits: Vec<&AnalyzerNote> = notes
        .iter()
        .copied()
        .filter(|n| n.verdict != "miss")
        .collect();
    let timed: Vec<f32> = hits
        .iter()
        .filter_map(|n| n.timing_ms)
        .collect();
    let late = timed.iter().filter(|&&t| t > 0.0).count();
    let early = timed.iter().filter(|&&t| t < 0.0).count();
    let late_share = if timed.is_empty() {
        0.0
    } else {
        late as f32 / timed.len() as f32
    };
    let early_share = if timed.is_empty() {
        0.0
    } else {
        early as f32 / timed.len() as f32
    };

    let aims: Vec<f32> = hits.iter().filter_map(|n| n.aim_r).collect();
    let edge_count = aims.iter().filter(|&&r| r > 0.85).count();
    let edge_share = if aims.is_empty() {
        0.0
    } else {
        edge_count as f32 / aims.len() as f32
    };

    // --- speed pressure
    let peaks: Vec<f32> = hits
        .iter()
        .filter(|n| n.verdict == "300")
        .filter_map(|n| n.peak_speed)
        .filter(|&s| s > 100.0)
        .collect();
    let vmax = percentile(if peaks.is_empty() {
        hits.iter().filter_map(|n| n.peak_speed).collect()
    } else {
        peaks
    }, 0.90);
    let mut speed_vals: Vec<f32> = Vec::new();
    if vmax > 100.0 {
        for n in notes {
            if n.jump_time > 1.0 && n.jump_dist > 5.0 && n.jump_time < 2000.0 {
                let req = n.jump_dist / (n.jump_time / 1000.0);
                speed_vals.push(clamp01((req / vmax - 0.55) / 0.45));
            }
        }
    }
    let speed_pressure = if speed_vals.is_empty() {
        0.0
    } else {
        speed_vals.iter().sum::<f32>() / speed_vals.len() as f32
    };

    // --- precision pressure
    let mut prec_vals: Vec<f32> = aims
        .iter()
        .map(|&r| clamp01((r - 0.30) / 0.55))
        .collect();
    for n in notes {
        if n.verdict == "miss" && n.reason == "not_reached" {
            prec_vals.push(1.0);
        }
    }
    let precision_pressure = if prec_vals.is_empty() {
        0.0
    } else {
        prec_vals.iter().sum::<f32>() / prec_vals.len() as f32
    };

    let mut advice = TabletAdvice {
        have_area: false,
        area_w: 0.0,
        area_h: 0.0,
        source: String::new(),
        code: "no_area".into(),
        abstain: true,
        abstain_reason: "no_area".into(),
        experimental_code: String::new(),
        model: "heuristic_v1_unvalidated".into(),
        rec_w: 0.0,
        rec_h: 0.0,
        delta_pct: 0.0,
        speed_pressure: (speed_pressure * 1000.0).round() / 1000.0,
        precision_pressure: (precision_pressure * 1000.0).round() / 1000.0,
        notes: total,
        notes_needed: NOTES_NEEDED,
        sessions: 0,
        late_share: (late_share * 1000.0).round() / 1000.0,
        edge_share: (edge_share * 1000.0).round() / 1000.0,
    };
    let _ = early_share; // exposed through the summary instead

    let Some(area) = area.filter(|a| a.valid()) else {
        advice.code = "no_area".into();
        advice.abstain = true;
        advice.abstain_reason = "no_area".into();
        return advice;
    };
    advice.have_area = true;
    advice.area_w = area.width;
    advice.area_h = area.height;
    advice.source = area.source.clone();
    advice.rec_w = area.width;
    advice.rec_h = area.height;

    if total < NOTES_NEEDED {
        advice.code = "collecting".into();
        advice.abstain = true;
        advice.abstain_reason = "collecting".into();
        return advice;
    }

    // The heuristic relation "area size -> precision/speed" is not validated on
    // a pre-registered pilot, so the advisor abstains from issuing a
    // recommendation. The computed class/size change is exposed only as an
    // explicitly unvalidated experimental estimate (`experimental_code`).
    let high_speed = speed_pressure > PRESSURE_THRESHOLD;
    let high_prec = precision_pressure > PRESSURE_THRESHOLD;
    let factor = if high_speed && high_prec {
        advice.experimental_code = "balanced".into();
        1.0
    } else if high_speed && speed_pressure >= precision_pressure {
        advice.experimental_code = "shrink".into();
        let step = ((speed_pressure - PRESSURE_THRESHOLD) * 0.45 + 0.03).clamp(0.04, 0.15);
        1.0 - step
    } else if high_prec {
        advice.experimental_code = "enlarge".into();
        let step = ((precision_pressure - PRESSURE_THRESHOLD) * 0.45 + 0.03).clamp(0.04, 0.15);
        1.0 + step
    } else {
        advice.experimental_code = "keep".into();
        1.0
    };

    if (factor - 1.0).abs() > f32::EPSILON {
        advice.rec_w = ((area.width * factor) * 10.0).round() / 10.0;
        advice.rec_h = ((area.height * factor) * 10.0).round() / 10.0;
        advice.delta_pct = (((factor - 1.0) * 100.0) * 10.0).round() / 10.0;
    }
    advice.code = "abstain".into();
    advice.abstain = true;
    advice.abstain_reason = "no_validated_model".into();
    advice
}

// ----------------------------------------------------------------- auto-detect

fn probe(name: &str, ok: bool, detail: impl Into<String>) -> DetectProbe {
    DetectProbe {
        name: name.to_string(),
        ok,
        detail: detail.into(),
    }
}

fn as_number(v: &serde_json::Value) -> Option<f32> {
    v.as_f64()
        .map(|x| x as f32)
        .filter(|x| x.is_finite() && *x > 0.0)
}

fn json_area_like(v: &serde_json::Value) -> Option<(f32, f32)> {
    let obj = v.as_object()?;
    let mut w = None;
    let mut h = None;
    for (k, val) in obj {
        let key = k.to_ascii_lowercase();
        if key == "width" {
            w = as_number(val);
        } else if key == "height" {
            h = as_number(val);
        }
    }
    match (w, h) {
        (Some(w), Some(h)) if (5.0..=600.0).contains(&w) && (5.0..=600.0).contains(&h) => {
            // Prefer objects that also carry X/Y (OTD's Area object), but accept
            // Width/Height pairs with a tablet-ish aspect ratio as well.
            let has_xy = obj.iter().any(|(k, val)| {
                k.eq_ignore_ascii_case("x") && val.as_f64().is_some()
            });
            let aspect = w / h;
            if has_xy || (0.2..=5.0).contains(&aspect) {
                Some((w, h))
            } else {
                None
            }
        }
        _ => None,
    }
}

fn find_area_in_json(v: &serde_json::Value) -> Option<(f32, f32)> {
    if let Some(obj) = v.as_object() {
        if let Some(area) = obj.get("Area").or_else(|| obj.get("area")) {
            if let Some(found) = json_area_like(area) {
                return Some(found);
            }
        }
    }
    if let Some(found) = json_area_like(v) {
        return Some(found);
    }
    match v {
        serde_json::Value::Object(map) => {
            for val in map.values() {
                if let Some(found) = find_area_in_json(val) {
                    return Some(found);
                }
            }
            None
        }
        serde_json::Value::Array(arr) => {
            for val in arr {
                if let Some(found) = find_area_in_json(val) {
                    return Some(found);
                }
            }
            None
        }
        _ => None,
    }
}

fn detect_otd() -> (Option<TabletAreaPrefs>, DetectProbe) {
    let Some(local) = std::env::var_os("LOCALAPPDATA") else {
        return (
            None,
            probe("OpenTabletDriver", false, "LOCALAPPDATA недоступен"),
        );
    };
    let dir = PathBuf::from(local)
        .join("OpenTabletDriver")
        .join("Config");
    if !dir.is_dir() {
        return (
            None,
            probe(
                "OpenTabletDriver",
                false,
                format!("конфиг не найден ({})", dir.display()),
            ),
        );
    }
    let mut files: Vec<PathBuf> = Vec::new();
    if let Ok(rd) = fs::read_dir(&dir) {
        for e in rd.flatten() {
            let p = e.path();
            if p.extension()
                .and_then(|s| s.to_str())
                .map(|s| s.eq_ignore_ascii_case("json"))
                .unwrap_or(false)
            {
                files.push(p);
            }
        }
    }
    files.sort();
    for path in &files {
        let Ok(text) = fs::read_to_string(path) else {
            continue;
        };
        let Ok(json) = serde_json::from_str::<serde_json::Value>(&text) else {
            continue;
        };
        if let Some((w, h)) = find_area_in_json(&json) {
            let name = path
                .file_name()
                .map(|s| s.to_string_lossy().to_string())
                .unwrap_or_default();
            return (
                Some(TabletAreaPrefs {
                    width: (w * 10.0).round() / 10.0,
                    height: (h * 10.0).round() / 10.0,
                    source: "otd".into(),
                }),
                probe(
                    "OpenTabletDriver",
                    true,
                    format!("{}: {:.1} × {:.1} мм", name, w, h),
                ),
            );
        }
    }
    (
        None,
        probe(
            "OpenTabletDriver",
            false,
            format!("в {} не найдена область планшета", dir.display()),
        ),
    )
}

fn numbers_in(s: &str) -> Vec<f32> {
    let mut out = Vec::new();
    let mut cur = String::new();
    for ch in s.chars() {
        if ch.is_ascii_digit() || ch == '.' || ch == '-' || ch == ',' && cur.is_empty() {
            if ch == ',' {
                if !cur.is_empty() {
                    out.push(cur.parse::<f32>().unwrap_or(f32::NAN));
                    cur.clear();
                }
            } else {
                cur.push(ch);
            }
        } else if !cur.is_empty() {
            out.push(cur.parse::<f32>().unwrap_or(f32::NAN));
            cur.clear();
        }
    }
    if !cur.is_empty() {
        out.push(cur.parse::<f32>().unwrap_or(f32::NAN));
    }
    out.into_iter().filter(|v| v.is_finite()).collect()
}

fn detect_osu_cfg() -> (Option<TabletAreaPrefs>, DetectProbe) {
    let Some(dir) = crate::hub::discover_osu_dir() else {
        return (
            None,
            probe("osu! cfg", false, "папка osu! не найдена"),
        );
    };
    detect_osu_cfg_in(&dir)
}

fn detect_osu_cfg_in(dir: &Path) -> (Option<TabletAreaPrefs>, DetectProbe) {
    let mut files: Vec<PathBuf> = Vec::new();
    if let Ok(rd) = fs::read_dir(dir) {
        for e in rd.flatten() {
            let p = e.path();
            let name = p
                .file_name()
                .map(|s| s.to_string_lossy().to_lowercase())
                .unwrap_or_default();
            if name.starts_with("osu!") && name.ends_with(".cfg") {
                files.push(p);
            }
        }
    }
    files.sort();
    let mut tablet_on = false;
    let mut saw_key = false;
    for path in &files {
        let Ok(text) = fs::read_to_string(path) else {
            continue;
        };
        for raw in text.lines() {
            let Some((k, v)) = raw.split_once('=') else {
                continue;
            };
            let key = k.trim();
            let lower = key.to_ascii_lowercase();
            if !lower.contains("tablet") {
                continue;
            }
            if lower == "tablet" {
                saw_key = true;
                if v.trim() == "1" {
                    tablet_on = true;
                }
                continue;
            }
            if lower.contains("area") {
                let nums: Vec<f32> = numbers_in(v);
                let pair = if nums.len() >= 4 {
                    Some((nums[2], nums[3]))
                } else if nums.len() == 2 {
                    Some((nums[0], nums[1]))
                } else {
                    None
                };
                if let Some((w, h)) = pair {
                    if (5.0..=600.0).contains(&w) && (5.0..=600.0).contains(&h) {
                        let name = path
                            .file_name()
                            .map(|s| s.to_string_lossy().to_string())
                            .unwrap_or_default();
                        return (
                            Some(TabletAreaPrefs {
                                width: (w * 10.0).round() / 10.0,
                                height: (h * 10.0).round() / 10.0,
                                source: "osu-cfg".into(),
                            }),
                            probe(
                                "osu! cfg",
                                true,
                                format!("{}: {:.1} × {:.1} мм", name, w, h),
                            ),
                        );
                    }
                }
            }
        }
    }
    if saw_key && !tablet_on {
        (
            None,
            probe(
                "osu! cfg",
                false,
                "планшет в osu! выключен (Tablet = 0)",
            ),
        )
    } else if tablet_on {
        (
            None,
            probe(
                "osu! cfg",
                false,
                "планшет включён, но ключи области в конфиге не найдены",
            ),
        )
    } else {
        (
            None,
            probe("osu! cfg", false, "ключи планшета не найдены"),
        )
    }
}

fn newest_otd_log(logs_dir: &Path) -> Option<String> {
    let mut files: Vec<(std::time::SystemTime, PathBuf)> = Vec::new();
    for e in fs::read_dir(logs_dir).ok()?.flatten() {
        let p = e.path();
        if p.extension().and_then(|s| s.to_str()).map(|s| s.eq_ignore_ascii_case("json")).unwrap_or(false) {
            let m = e.metadata().and_then(|m| m.modified()).unwrap_or(std::time::SystemTime::UNIX_EPOCH);
            files.push((m, p));
        }
    }
    files.sort_by(|a, b| b.0.cmp(&a.0));
    let (_, path) = files.first()?;
    let bytes = fs::read(path).ok()?;
    if bytes.len() > 1_000_000 {
        return Some(String::from_utf8_lossy(&bytes[bytes.len() - 1_000_000..]).to_string());
    }
    String::from_utf8(bytes).ok()
}

/// Portable / Desktop OTD stores the active profile in `userdata/settings.json`.
fn detect_otd_settings() -> (Option<TabletAreaPrefs>, DetectProbe) {
    let mut candidates: Vec<PathBuf> = Vec::new();
    let mut logs_dir: Option<PathBuf> = None;
    if let Some(p) = crate::osu::process::Process::find("OpenTabletDriver.Daemon.exe") {
        let exe = PathBuf::from(&p.exe_path);
        if let Some(base) = exe.parent() {
            candidates.push(base.join("userdata").join("settings.json"));
            candidates.push(base.join("settings.json"));
            let ld = base.join("userdata").join("Logs");
            if ld.is_dir() {
                logs_dir = Some(ld);
            }
        }
    }
    if let Some(local) = std::env::var_os("LOCALAPPDATA") {
        candidates.push(PathBuf::from(local).join("OpenTabletDriver").join("settings.json"));
    }
    if let Some(roaming) = std::env::var_os("APPDATA") {
        candidates.push(PathBuf::from(roaming).join("OpenTabletDriver").join("settings.json"));
    }
    let log_text = logs_dir.as_deref().and_then(newest_otd_log);
    for path in candidates {
        if !path.is_file() {
            continue;
        }
        let Ok(text) = fs::read_to_string(&path) else { continue };
        let Ok(json) = serde_json::from_str::<serde_json::Value>(&text) else { continue };
        let Some(profiles) = json.get("Profiles").and_then(|v| v.as_array()) else { continue };
        struct Prof {
            tablet: String,
            w: f32,
            h: f32,
        }
        let mut profs: Vec<Prof> = Vec::new();
        for prof in profiles {
            let tablet = prof.get("Tablet").and_then(|v| v.as_str()).unwrap_or("").to_string();
            let area = prof.get("AbsoluteModeSettings").and_then(|v| v.get("Tablet"));
            let w = area.and_then(|a| a.get("Width")).and_then(|v| v.as_f64()).unwrap_or(0.0) as f32;
            let h = area.and_then(|a| a.get("Height")).and_then(|v| v.as_f64()).unwrap_or(0.0) as f32;
            if (5.0..=600.0).contains(&w) && (5.0..=600.0).contains(&h) {
                profs.push(Prof { tablet, w, h });
            }
        }
        if profs.is_empty() {
            continue;
        }
        // The daemon log names the tablet that is actually connected; prefer
        // the profile whose tablet was mentioned last in that log.
        let mut pick = 0usize;
        if let Some(log) = &log_text {
            let mut best_pos = 0usize;
            for (i, prof) in profs.iter().enumerate() {
                if prof.tablet.is_empty() {
                    continue;
                }
                let needle = format!("\"Group\": \"{}\"", prof.tablet);
                if let Some(pos) = log.rfind(&needle) {
                    if pos >= best_pos {
                        best_pos = pos;
                        pick = i;
                    }
                }
            }
        }
        let prof = &profs[pick];
        let name = path.file_name().map(|s| s.to_string_lossy().to_string()).unwrap_or_default();
        let detail = if prof.tablet.is_empty() {
            format!("{}: {:.1} × {:.1} мм", name, prof.w, prof.h)
        } else {
            format!("{}: {:.1} × {:.1} мм ({})", name, prof.w, prof.h, prof.tablet)
        };
        return (
            Some(TabletAreaPrefs {
                width: (prof.w * 10.0).round() / 10.0,
                height: (prof.h * 10.0).round() / 10.0,
                source: "otd".into(),
            }),
            probe("OpenTabletDriver", true, detail),
        );
    }
    (
        None,
        probe("OpenTabletDriver", false, "settings.json не найден"),
    )
}

/// Best-effort lookup of the current tablet area in millimetres.
pub fn detect() -> DetectResult {
    let mut probes = Vec::new();
    let (otd_settings, p_otd_settings) = detect_otd_settings();
    probes.push(p_otd_settings);
    if let Some(found) = otd_settings {
        return DetectResult {
            found: Some(found),
            probes,
        };
    }
    let (otd, p_otd) = detect_otd();
    probes.push(p_otd);
    if let Some(found) = otd {
        return DetectResult {
            found: Some(found),
            probes,
        };
    }
    let (osu, p_osu) = detect_osu_cfg();
    probes.push(p_osu);
    DetectResult {
        found: osu,
        probes,
    }
}
