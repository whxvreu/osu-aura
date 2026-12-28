//! Versioned Analyzer statistics with explicit definitions, sample counts,
//! confidence intervals and an `insufficient_data` status.
//!
//! Definitions (metric version 3):
//! - `n`: number of notes with a finite timing error (hits only; misses have
//!   no timing error and are excluded).
//! - `mean`: arithmetic mean of signed errors (positive = late).
//! - `sigma`: **population** standard deviation `sqrt(mean((x - mean)^2))`
//!   (divide by n, not n-1).
//! - `ur`: `10 * sigma`, same sample domain as osu! community UR tools.
//! - `mean_ci95`: two-sided 95% CI for the mean using Student's t quantile
//!   with n-1 degrees of freedom and the unbiased standard error
//!   `sigma * sqrt(n / (n - 1)) / sqrt(n) = sigma / sqrt(n - 1)`.
//! - `ur_ci95`: approximate two-sided 95% CI for the population sigma under
//!   normality, using the chi-square quantile approximated by Wilson–Hilferty:
//!   `sigma * sqrt(n / chi2_high)` .. `sigma * sqrt(n / chi2_low)`.
//! - `p50/p90/p99` of `|error|`: linear-interpolated order statistics
//!   (`h = (n - 1) * q`, fraction between neighbours).
//! - early/late: exact sign of the error (`< 0` early, `> 0` late); zero is
//!   neither.
//! - status: `"no_data"` (n = 0), `"insufficient_data"` (1 <= n < 10),
//!   `"ok"` (n >= 10). Values are still computed for small n where defined,
//!   but consumers must not present `insufficient_data` distributions as
//!   reliable estimates.
//!
//! These are descriptive statistics of the reconstructed sample, not a
//! statement about the player's latent ability.

/// Minimum number of timed hits before timing distributions are considered
/// reportable.
pub const MIN_SAMPLES_OK: usize = 10;

#[derive(Clone, Debug, Default, PartialEq)]
pub struct TimingStats {
    pub n: usize,
    pub mean_ms: f64,
    pub sigma_ms: f64,
    pub ur: f64,
    pub mean_ci95: Option<(f64, f64)>,
    pub ur_ci95: Option<(f64, f64)>,
    pub p50_abs_ms: Option<f64>,
    pub p90_abs_ms: Option<f64>,
    pub p99_abs_ms: Option<f64>,
    pub late: usize,
    pub early: usize,
    pub zero: usize,
    pub status: &'static str,
}

/// Sorts finite values ascending and returns the linear-interpolated quantile.
pub fn percentile(values: &[f32], q: f64) -> Option<f64> {
    let mut v: Vec<f64> = values
        .iter()
        .filter(|x| x.is_finite())
        .map(|&x| x as f64)
        .collect();
    if v.is_empty() {
        return None;
    }
    v.sort_by(|a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal));
    let q = q.clamp(0.0, 1.0);
    if v.len() == 1 {
        return Some(v[0]);
    }
    let h = (v.len() - 1) as f64 * q;
    let lo = h.floor() as usize;
    let hi = h.ceil() as usize;
    if lo == hi {
        Some(v[lo])
    } else {
        let frac = h - lo as f64;
        Some(v[lo] + (v[hi] - v[lo]) * frac)
    }
}

/// Two-sided 95% Student's t critical value for `df` degrees of freedom.
fn t_crit_95(df: usize) -> f64 {
    const TABLE: [f64; 30] = [
        12.706, 4.303, 3.182, 2.776, 2.571, 2.447, 2.365, 2.306, 2.262, 2.228, 2.201, 2.179,
        2.160, 2.145, 2.131, 2.120, 2.110, 2.101, 2.093, 2.086, 2.080, 2.074, 2.069, 2.064,
        2.060, 2.056, 2.052, 2.048, 2.045, 2.042,
    ];
    if df == 0 {
        return f64::INFINITY;
    }
    if df <= TABLE.len() {
        TABLE[df - 1]
    } else {
        1.96
    }
}

/// Chi-square quantile approximation (Wilson–Hilferty) for `df >= 1`.
fn chi2_quantile_wh(df: f64, z: f64) -> f64 {
    let k = 2.0 / (9.0 * df);
    let base = 1.0 - k + z * k.sqrt();
    df * base.max(0.0).powi(3)
}

/// Computes timing statistics from signed hit errors (ms), ignoring non-finite
/// values. See module docs for exact definitions.
pub fn timing_stats(timed: &[f32]) -> TimingStats {
    let xs: Vec<f64> = timed
        .iter()
        .filter(|x| x.is_finite())
        .map(|&x| x as f64)
        .collect();
    let n = xs.len();
    if n == 0 {
        return TimingStats {
            status: "no_data",
            ..Default::default()
        };
    }
    let mean = xs.iter().sum::<f64>() / n as f64;
    let var = xs.iter().map(|x| (x - mean) * (x - mean)).sum::<f64>() / n as f64;
    let sigma = var.max(0.0).sqrt();
    let ur = sigma * 10.0;
    let late = xs.iter().filter(|&&x| x > 0.0).count();
    let early = xs.iter().filter(|&&x| x < 0.0).count();
    let zero = n - late - early;

    let mean_ci95 = if n >= 2 {
        let t = t_crit_95(n - 1);
        let se = sigma / ((n - 1) as f64).sqrt();
        Some((mean - t * se, mean + t * se))
    } else {
        None
    };
    let ur_ci95 = if n >= 2 {
        let df = (n - 1) as f64;
        // 95% chi-square quantiles (alpha/2 = 0.025, 1-alpha/2 = 0.975).
        let chi_hi = chi2_quantile_wh(df, 1.959_963_984_540_054);
        let chi_lo = chi2_quantile_wh(df, -1.959_963_984_540_054);
        let lo = sigma * (n as f64 / chi_hi.max(1e-12)).sqrt();
        let hi = sigma * (n as f64 / chi_lo.max(1e-12)).sqrt();
        Some((lo * 10.0, hi * 10.0))
    } else {
        None
    };

    let abs: Vec<f32> = xs.iter().map(|&x| x.abs() as f32).collect();
    let p50 = percentile(&abs, 0.50);
    let p90 = percentile(&abs, 0.90);
    let p99 = percentile(&abs, 0.99);

    TimingStats {
        n,
        mean_ms: mean,
        sigma_ms: sigma,
        ur,
        mean_ci95,
        ur_ci95,
        p50_abs_ms: p50,
        p90_abs_ms: p90,
        p99_abs_ms: p99,
        late,
        early,
        zero,
        status: if n >= MIN_SAMPLES_OK {
            "ok"
        } else {
            "insufficient_data"
        },
    }
}

/// Recomputes the derived core metrics of a stored report from its full note
/// list using the current metric definitions. Used when migrating old history
/// archives; metadata (`quality` label/clock source, `advice`, `source`, map
/// fields, windows, etc.) is preserved. Tables with truncated notes are not
/// passed here by callers, because their counts cannot be reproduced.
///
/// Note: tablet-advice-derived fields (`speed_pressure`, `precision_pressure`,
/// `advice`) are intentionally left untouched (experimental legacy inputs).
pub fn recompute_core(summary: &mut crate::model::Analyzer, notes: &[crate::model::AnalyzerNote]) {
    use crate::model::AnalyzerNote;
    let r2 = |v: f32| (v * 100.0).round() / 100.0;
    let r3 = |v: f32| (v * 1000.0).round() / 1000.0;

    let hits: Vec<&AnalyzerNote> = notes.iter().filter(|n| n.verdict != "miss").collect();
    let timed: Vec<f32> = hits.iter().filter_map(|n| n.timing_ms).collect();
    let ts = timing_stats(&timed);
    let aims: Vec<f32> = hits.iter().filter_map(|n| n.aim_r).collect();
    let aim_mean = if aims.is_empty() {
        0.0
    } else {
        aims.iter().sum::<f32>() / aims.len() as f32
    };
    let aim_p90 = percentile(&aims, 0.90).unwrap_or(0.0) as f32;
    let edge_share = if aims.is_empty() {
        0.0
    } else {
        aims.iter().filter(|&&r| r > 0.85).count() as f32 / aims.len() as f32
    };

    summary.metric_version = crate::model::ANALYZER_METRIC_VERSION;
    summary.notes = notes.len() as u32;
    summary.hits = hits.len() as u32;
    summary.misses = summary.notes - summary.hits;
    summary.timing_mean = r2(ts.mean_ms as f32);
    summary.timing_sigma = r2(ts.sigma_ms as f32);
    summary.ur = r2(ts.ur as f32);
    summary.timing_n = ts.n as u32;
    summary.timing_p90_abs = ts.p90_abs_ms.map(|v| r2(v as f32));
    summary.ur_ci_low = ts.ur_ci95.map(|(lo, _)| r2(lo as f32));
    summary.ur_ci_high = ts.ur_ci95.map(|(_, hi)| r2(hi as f32));
    summary.stats_status = ts.status.to_string();
    summary.late_share = if ts.n == 0 {
        0.0
    } else {
        r3(ts.late as f32 / ts.n as f32)
    };
    summary.early_share = if ts.n == 0 {
        0.0
    } else {
        r3(ts.early as f32 / ts.n as f32)
    };
    summary.aim_mean_r = r3(aim_mean);
    summary.aim_p90_r = r3(aim_p90);
    summary.edge_share = r3(edge_share);

    summary.quality.estimated_notes = summary.notes;
    summary.quality.estimated_hits = summary.hits;
    summary.quality.estimated_misses = summary.misses;
    if let (Some(on), Some(oh), Some(om)) = (
        summary.quality.official_notes,
        summary.quality.official_hits,
        summary.quality.official_misses,
    ) {
        summary.quality.counts_match = Some(
            on == summary.notes && oh == summary.hits && om == summary.misses,
        );
    }
    let mut flags: Vec<String> = Vec::new();
    if summary.quality.label != "demo" {
        match summary.quality.counts_match {
            Some(false) => flags.push("counts_mismatch".into()),
            None => flags.push("counts_unknown".into()),
            Some(true) => {}
        }
        if ts.n == 0 {
            flags.push("timing_missing".into());
        } else if ts.n < MIN_SAMPLES_OK {
            flags.push("timing_insufficient".into());
        }
        if !hits.is_empty() && aims.is_empty() {
            flags.push("cursor_missing".into());
        }
        if summary.quality.clock_source == "memory_audio_time"
            || summary.quality.clock_source == "memory_play_time"
        {
            flags.push("live_clock_unverified".into());
        }
        match summary.quality.notes_source.as_str() {
            "live_memory" => flags.push("live_events_unverified".into()),
            "replay_frames" => flags.push("replay_frame_quantization".into()),
            _ => {}
        }
    }
    summary.quality.flags = flags;
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn empty_and_small_samples_are_flagged() {
        let empty = timing_stats(&[]);
        assert_eq!(empty.status, "no_data");
        assert_eq!(empty.n, 0);
        assert!(empty.mean_ci95.is_none());
        assert!(empty.ur_ci95.is_none());

        let one = timing_stats(&[5.0]);
        assert_eq!(one.status, "insufficient_data");
        assert_eq!(one.n, 1);
        assert_eq!(one.ur, 0.0);
        assert!(one.mean_ci95.is_none());
        assert_eq!(one.late, 1);
    }

    #[test]
    fn known_sample_definitions() {
        // mean = 5, population sigma = sqrt(125) = 11.18034, UR = 111.8034
        let s = timing_stats(&[10.0, -10.0, 0.0, 20.0]);
        assert_eq!(s.n, 4);
        assert_eq!(s.status, "insufficient_data");
        assert!((s.mean_ms - 5.0).abs() < 1e-9);
        assert!((s.sigma_ms - 11.180339887).abs() < 1e-6);
        assert!((s.ur - 111.80339887).abs() < 1e-5);
        assert_eq!((s.late, s.early, s.zero), (2, 1, 1));
        // |err| sorted: [0, 10, 10, 20]; linear p50 = 10, p90 = 17, p99 = 19.7
        assert!((s.p50_abs_ms.unwrap() - 10.0).abs() < 1e-9);
        assert!((s.p90_abs_ms.unwrap() - 17.0).abs() < 1e-9);
        assert!((s.p99_abs_ms.unwrap() - 19.7).abs() < 1e-9);
        let (lo, hi) = s.mean_ci95.unwrap();
        assert!(lo < s.mean_ms && s.mean_ms < hi);
        let (ulo, uhi) = s.ur_ci95.unwrap();
        assert!(ulo < s.ur && s.ur < uhi);
    }

    #[test]
    fn enough_samples_is_ok_and_ignores_non_finite() {
        let v: Vec<f32> = (0..12).map(|i| (i as f32 - 5.5) * 2.0).collect();
        let mut with_nan = v.clone();
        with_nan.push(f32::NAN);
        with_nan.push(f32::INFINITY);
        let s = timing_stats(&with_nan);
        assert_eq!(s.n, 12);
        assert_eq!(s.status, "ok");
        assert!(s.mean_ci95.is_some());
        assert!(s.ur_ci95.is_some());
    }

    #[test]
    fn recompute_core_updates_derived_fields_only() {
        use crate::model::{Analyzer, AnalyzerNote};
        let mk = |v: &str, t: Option<f32>, r: Option<f32>| AnalyzerNote {
            verdict: v.into(),
            timing_ms: t,
            aim_r: r,
            ..Default::default()
        };
        let notes = vec![
            mk("300", Some(10.0), Some(0.2)),
            mk("300", Some(-10.0), Some(0.9)),
            mk("miss", None, Some(1.5)),
        ];
        let mut a = Analyzer::default();
        a.source = "live".into();
        a.map_name = "Map".into();
        a.quality.label = "estimated".into();
        a.quality.official_notes = Some(3);
        a.quality.official_hits = Some(1);
        a.quality.official_misses = Some(2);
        recompute_core(&mut a, &notes);
        assert_eq!(a.metric_version, crate::model::ANALYZER_METRIC_VERSION);
        assert_eq!((a.notes, a.hits, a.misses), (3, 2, 1));
        assert_eq!(a.timing_n, 2);
        assert!((a.ur - 100.0).abs() < 0.1); // population sigma 10 -> UR 100
        assert_eq!(a.source, "live");
        assert_eq!(a.map_name, "Map");
        assert_eq!(a.quality.label, "estimated");
        assert_eq!(a.quality.estimated_hits, 2);
        assert_eq!(a.quality.counts_match, Some(false));
        assert!(a.quality.flags.contains(&"counts_mismatch".to_string()));
        assert!(a.quality.flags.contains(&"timing_insufficient".to_string()));
        assert!(a.late_share > 0.49 && a.late_share < 0.51);
    }

    #[test]
    fn percentile_interpolates_between_neighbours() {
        assert_eq!(percentile(&[], 0.5), None);
        assert_eq!(percentile(&[4.0], 0.9), Some(4.0));
        assert!((percentile(&[1.0, 2.0, 3.0, 4.0], 0.5).unwrap() - 2.5).abs() < 1e-9);
        assert!((percentile(&[1.0, 2.0, 3.0, 4.0], 0.9).unwrap() - 3.7).abs() < 1e-9);
    }
}
