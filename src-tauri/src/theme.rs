use crate::model::{MapMedia, Palette};
use base64::Engine;
use image::imageops::FilterType;
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};

/// Finds the background image of a beatmap folder.
pub fn resolve_bg_path(songs_dir: &Path, folder: &str, bg_hint: &str) -> Option<PathBuf> {
    let dir = songs_dir.join(folder);
    if !dir.is_dir() {
        return None;
    }
    let is_image = |p: &Path| {
        p.extension()
            .and_then(|e| e.to_str())
            .map(|e| {
                matches!(
                    e.to_ascii_lowercase().as_str(),
                    "jpg" | "jpeg" | "png" | "bmp" | "webp" | "gif"
                )
            })
            .unwrap_or(false)
    };
    // 1. Exact hint path (relative inside folder).
    let hint = bg_hint.trim().trim_matches('"').replace('\\', "/");
    if !hint.is_empty() {
        let direct = dir.join(&hint);
        if direct.is_file() && is_image(&direct) {
            return Some(direct);
        }
        if let Some(name) = Path::new(&hint).file_name() {
            let by_name = dir.join(name);
            if by_name.is_file() && is_image(&by_name) {
                return Some(by_name);
            }
            let stem = Path::new(name).file_stem().and_then(|s| s.to_str()).unwrap_or("");
            if !stem.is_empty() {
                if let Ok(rd) = fs::read_dir(&dir) {
                    for e in rd.flatten() {
                        let p = e.path();
                        if p.is_file()
                            && is_image(&p)
                            && p.file_stem().and_then(|s| s.to_str()) == Some(stem)
                        {
                            return Some(p);
                        }
                    }
                }
            }
        }
    }
    // 2. Any image in the folder, preferring ones that look like backgrounds.
    let mut candidates: Vec<PathBuf> = Vec::new();
    if let Ok(rd) = fs::read_dir(&dir) {
        for e in rd.flatten() {
            let p = e.path();
            if p.is_file() && is_image(&p) {
                candidates.push(p);
            }
        }
    }
    if candidates.is_empty() {
        return None;
    }
    let rank = |p: &Path| -> u8 {
        let n = p
            .file_name()
            .and_then(|s| s.to_str())
            .unwrap_or("")
            .to_ascii_lowercase();
        if n.starts_with("bg") || n.starts_with("background") || n.contains("bg") {
            0
        } else {
            1
        }
    };
    candidates.sort_by_key(|p| (rank(p), p.file_name().map(|s| s.to_os_string())));
    candidates.into_iter().next()
}

fn rgb_to_hsl(r: f32, g: f32, b: f32) -> (f32, f32, f32) {
    let max = r.max(g).max(b);
    let min = r.min(g).min(b);
    let l = (max + min) / 2.0;
    if (max - min).abs() < 1e-6 {
        return (0.0, 0.0, l);
    }
    let d = max - min;
    let s = if l > 0.5 {
        d / (2.0 - max - min)
    } else {
        d / (max + min)
    };
    let h = if max == r {
        ((g - b) / d + if g < b { 6.0 } else { 0.0 }) / 6.0
    } else if max == g {
        ((b - r) / d + 2.0) / 6.0
    } else {
        ((r - g) / d + 4.0) / 6.0
    };
    (h, s, l)
}

fn hue2rgb(p: f32, q: f32, mut t: f32) -> f32 {
    if t < 0.0 {
        t += 1.0;
    }
    if t > 1.0 {
        t -= 1.0;
    }
    if t < 1.0 / 6.0 {
        p + (q - p) * 6.0 * t
    } else if t < 0.5 {
        q
    } else if t < 2.0 / 3.0 {
        p + (q - p) * (2.0 / 3.0 - t) * 6.0
    } else {
        p
    }
}

fn hsl_to_rgb(h: f32, s: f32, l: f32) -> (f32, f32, f32) {
    if s <= 1e-5 {
        return (l, l, l);
    }
    let q = if l < 0.5 {
        l * (1.0 + s)
    } else {
        l + s - l * s
    };
    let p = 2.0 * l - q;
    let h = h.rem_euclid(1.0);
    (
        hue2rgb(p, q, h + 1.0 / 3.0),
        hue2rgb(p, q, h),
        hue2rgb(p, q, h - 1.0 / 3.0),
    )
}

fn hex(r: f32, g: f32, b: f32) -> String {
    let c = |v: f32| -> u8 { (v.clamp(0.0, 1.0) * 255.0).round() as u8 };
    format!("#{:02X}{:02X}{:02X}", c(r), c(g), c(b))
}

fn hue_dist(a: f32, b: f32) -> f32 {
    let d = (a - b).abs() % 1.0;
    d.min(1.0 - d)
}

/// Extracts a palette from an image path. Falls back to a neutral palette.
pub fn palette_from_path(path: Option<&Path>) -> Palette {
    let Some(path) = path else {
        return Palette::default();
    };
    let Ok(img) = image::open(path) else {
        return Palette::default();
    };
    let small = img.resize_exact(48, 48, FilterType::Triangle).to_rgb8();
    let mut sum_l = 0.0f32;
    let mut sum_r = 0.0f32;
    let mut sum_g = 0.0f32;
    let mut sum_b = 0.0f32;
    let mut n = 0.0f32;
    for px in small.pixels() {
        let r = px[0] as f32 / 255.0;
        let g = px[1] as f32 / 255.0;
        let b = px[2] as f32 / 255.0;
        sum_r += r;
        sum_g += g;
        sum_b += b;
        sum_l += 0.2126 * r + 0.7152 * g + 0.0722 * b;
        n += 1.0;
    }
    if n == 0.0 {
        return Palette::default();
    }
    let avg_r = sum_r / n;
    let avg_g = sum_g / n;
    let avg_b = sum_b / n;
    let avg_l = sum_l / n;
    let is_dark = avg_l < 0.62;

    // Rank color buckets by weighted presence and collect averaged colors.
    let mut cands: Vec<(f32, [f32; 3], f32, f32, f32)> = Vec::new();
    let mut buckets2: HashMap<(u8, u8, u8), (f32, [f32; 3], f32)> = HashMap::new();
    for px in small.pixels() {
        let r = px[0] as f32 / 255.0;
        let g = px[1] as f32 / 255.0;
        let b = px[2] as f32 / 255.0;
        let (_, s, l) = rgb_to_hsl(r, g, b);
        if s < 0.22 || l < 0.12 || l > 0.88 {
            continue;
        }
        let key = (
            (r * 8.0).floor() as u8,
            (g * 8.0).floor() as u8,
            (b * 8.0).floor() as u8,
        );
        let e = buckets2.entry(key).or_insert((0.0, [0.0, 0.0, 0.0], 0.0));
        e.0 += 0.4 + s;
        e.1[0] += r;
        e.1[1] += g;
        e.1[2] += b;
        e.2 += 1.0;
    }
    for (score, sum, count) in buckets2.values() {
        let r = sum[0] / count.max(1.0);
        let g = sum[1] / count.max(1.0);
        let b = sum[2] / count.max(1.0);
        let (h, s, l) = rgb_to_hsl(r, g, b);
        cands.push((*score, [r, g, b], h, s, l));
    }
    cands.sort_by(|a, b| b.0.partial_cmp(&a.0).unwrap_or(std::cmp::Ordering::Equal));

    let (accent, accent2) = if cands.is_empty() {
        if is_dark {
            ([0.04, 0.52, 1.0], [0.37, 0.36, 0.90])
        } else {
            ([0.0, 0.48, 0.96], [0.35, 0.34, 0.84])
        }
    } else {
        let top = &cands[0];
        let mut second = &cands[0];
        let mut best = -1.0f32;
        for c in cands.iter().skip(1).take(12) {
            let d = hue_dist(c.2, top.2) * (0.5 + c.3.min(1.0)) + (c.4 - top.4).abs() * 0.25;
            if d > best {
                best = d;
                second = c;
            }
        }
        if best < 0.08 {
            second = top;
        }
        (top.1, second.1)
    };

    // Normalize accent saturation/lightness for readable UI colors.
    let tone = |rgb: [f32; 3], shift: f32| -> (f32, f32, f32) {
        let (h, s, l) = rgb_to_hsl(rgb[0], rgb[1], rgb[2]);
        let s2 = s.clamp(0.55, 0.92);
        let l2 = if is_dark {
            l.clamp(0.56, 0.70)
        } else {
            l.clamp(0.40, 0.52)
        };
        hsl_to_rgb((h + shift).rem_euclid(1.0), s2, l2)
    };
    let a1 = tone(accent, 0.0);
    let a2 = tone(accent2, if hue_dist(rgb_to_hsl(accent2[0], accent2[1], accent2[2]).0, rgb_to_hsl(accent[0], accent[1], accent[2]).0) < 0.08 { 0.08 } else { 0.0 });
    let (ah, _, _) = rgb_to_hsl(a1.0, a1.1, a1.2);
    let (tint_r, tint_g, tint_b) = if is_dark {
        hsl_to_rgb(ah, 0.28, 0.085)
    } else {
        hsl_to_rgb(ah, 0.38, 0.945)
    };
    let ink = if is_dark {
        "#F5F5F7".to_string()
    } else {
        "#1C1C1E".to_string()
    };
    Palette {
        accent: hex(a1.0, a1.1, a1.2),
        accent2: hex(a2.0, a2.1, a2.2),
        tint: hex(tint_r, tint_g, tint_b),
        ink,
        is_dark,
        bg_avg: hex(avg_r, avg_g, avg_b),
    }
}

/// Loads a background image, returns (thumbnail data-url, palette).
pub fn load_bg_media(path: &Path) -> Option<(String, Palette)> {
    let palette = palette_from_path(Some(path));
    let img = image::open(path).ok()?;
    let thumb = img.thumbnail(420, 420);
    let rgb = thumb.to_rgb8();
    let mut buf = Vec::new();
    let mut enc = image::codecs::jpeg::JpegEncoder::new_with_quality(&mut buf, 82);
    enc.encode_image(&rgb).ok()?;
    let b64 = base64::engine::general_purpose::STANDARD.encode(&buf);
    Some((format!("data:image/jpeg;base64,{b64}"), palette))
}

pub fn media_for(
    songs_dir: &Path,
    key: &str,
    folder: &str,
    bg_hint: &str,
    cache: &mut HashMap<String, MapMedia>,
) -> Option<MapMedia> {
    if let Some(m) = cache.get(key) {
        return Some(m.clone());
    }
    let path = resolve_bg_path(songs_dir, folder, bg_hint);
    let media = if let Some(p) = path {
        if let Some((data, palette)) = load_bg_media(&p) {
            MapMedia {
                key: key.to_string(),
                bg_data: Some(data),
                palette,
            }
        } else {
            MapMedia {
                key: key.to_string(),
                bg_data: None,
                palette: Palette::default(),
            }
        }
    } else {
        MapMedia {
            key: key.to_string(),
            bg_data: None,
            palette: Palette::default(),
        }
    };
    if cache.len() > 24 {
        cache.clear();
    }
    cache.insert(key.to_string(), media.clone());
    Some(media)
}
