import type { AnalyzerNote, AnalyzerSummary, ClickEvent } from "./types";

/**
 * Descriptive play-session traits for the Analyzer "Traits" tab.
 *
 * These are session-level descriptive statistics derived from the current
 * report (notes, hit timings, aim errors, clicks) — not an official osu!
 * skill rating and not a validated predictive model. Every 0–100 index is a
 * documented heuristic scale with fixed reference points; raw values are shown
 * next to each index so the user can judge the inputs directly.
 *
 * Definitions (traits metric version 1):
 * - active span = last note time - first note time.
 * - avg NPS = notes / active span (seconds).
 * - peak NPS (5s) = highest note count in a sliding window (≤5 s) divided by
 *   the window length in seconds.
 * - jump velocity: jumpDist / (jumpTime / 1000) in osu! px/s for notes with
 *   jumpDist > 0 and jumpTime > 0; p50/p90 use linear-interpolated percentiles.
 * - Speed index = 50% * min(100, avgNPS / 10 * 100) + 50% * [min(100,
 *   jumpP90 / 2000 * 100) if jumps exist else same NPS scale].
 * - Stamina: dense note = local 5s NPS >= 70% of peak NPS; sustainSec = longest
 *   contiguous dense stretch (gaps between dense notes <= 2s); denseShare =
 *   dense notes / all notes; sigma drift = (sigma last third - sigma first
 *   third) / max(1, sigma first third) * 100 over timed hits.
 *   Index = 50% * min(100, sustainSec / 30s * 100)
 *         + 25% * min(100, denseShare / 0.6 * 100)
 *         + 25% * clamp(100 - max(0, sigmaDrift%), 0, 100)  [50 if no drift data].
 * - Aim index = clamp(1 - (0.6 * meanAimR + 0.4 * p90AimR), 0, 1) *
 *   (0.5 + 0.5 * hitRate) * 100 (null without hits/aim data).
 * - Timing index = clamp(1 - sigma / win50, 0, 1) * 100 (requires >= 10 timed
 *   hits; otherwise null). Uses population sigma of signed hit errors in ms.
 * - Consistency index = 50% * hitRate + 50% * (1 - clamp(blockSigmaCV / 0.5,
 *   0, 1)); if block sigma CV is unavailable only hitRate is used.
 *   blockSigmaCV = population std of block sigmas / mean of block sigmas.
 * - Keys/click rate = press events / active span; hold durations from
 *   press→release pairs per key (available when click events exist).
 */

export const TRAITS_METRIC_VERSION = 1;

export interface TraitBlock {
  fromMs: number;
  toMs: number;
  notes: number;
  hits: number;
  misses: number;
  nps: number;
  sigma: number | null;
  mean: number | null;
  aimMeanR: number | null;
}

export interface TraitsResult {
  metricVersion: number;
  spanSec: number;
  notes: number;
  hits: number;
  misses: number;
  hitRate: number;
  timedCount: number;
  avgNps: number;
  peakNps5s: number;
  jumpP50: number | null;
  jumpP90: number | null;
  peakCursorP90: number | null;
  speedIndex: number | null;
  stamina: {
    index: number | null;
    sustainSec: number;
    denseShare: number;
    sigmaDriftPct: number | null;
  };
  aim: {
    index: number | null;
    meanR: number;
    p90R: number;
    edgeShare: number;
    missShare: number;
  };
  timing: {
    index: number | null;
    sigma: number;
    ur: number;
    mean: number;
    p90Abs: number | null;
    lateShare: number;
    earlyShare: number;
  };
  consistency: {
    index: number | null;
    hitRate: number;
    sigmaCv: number | null;
  };
  keys: {
    presses: number;
    rate: number;
    avgHoldMs: number | null;
    usedKeys: number[];
    source: string;
  } | null;
  blocks: TraitBlock[];
  ar: number | null;
  approachMs: number;
  win300: number;
  win100: number;
  win50: number;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function clamp01(v: number): number {
  return clamp(v, 0, 1);
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

export function percentile(values: number[], q: number): number | null {
  const v = values.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (v.length === 0) return null;
  if (v.length === 1) return v[0];
  const h = (v.length - 1) * clamp(q, 0, 1);
  const lo = Math.floor(h);
  const hi = Math.ceil(h);
  return lo === hi ? v[lo] : v[lo] + (v[hi] - v[lo]) * (h - lo);
}

function meanSigma(xs: number[]): { mean: number; sigma: number } | null {
  const v = xs.filter((x) => Number.isFinite(x));
  if (v.length === 0) return null;
  const mean = v.reduce((a, b) => a + b, 0) / v.length;
  const sigma = Math.sqrt(v.reduce((a, b) => a + (b - mean) * (b - mean), 0) / v.length);
  return { mean, sigma };
}

export function computeTraits(
  notes: AnalyzerNote[],
  summary: AnalyzerSummary,
  clicks: ClickEvent[],
  clicksSource: string,
): TraitsResult {
  const ordered = notes.slice().sort((a, b) => a.timeMs - b.timeMs || a.index - b.index);
  const n = ordered.length;
  const hitsNotes = ordered.filter((x) => x.verdict !== "miss");
  const hits = hitsNotes.length;
  const misses = n - hits;
  const hitRate = n > 0 ? hits / n : 0;

  const firstT = n > 0 ? ordered[0].timeMs : 0;
  const lastT = n > 0 ? ordered[n - 1].timeMs : 0;
  const spanMs = Math.max(0, lastT - firstT);
  const spanSec = spanMs / 1000;

  const avgNps = spanSec > 0.05 ? n / spanSec : 0;

  // peak NPS in a sliding window of up to 5 seconds
  const winMs = Math.min(5000, Math.max(1000, spanMs));
  let peakCount = 0;
  if (n > 0) {
    let j = 0;
    for (let i = 0; i < n; i++) {
      j = Math.max(j, i);
      while (j < n && ordered[j].timeMs <= ordered[i].timeMs + winMs) j++;
      peakCount = Math.max(peakCount, j - i);
    }
  }
  const peakNps5s = n > 0 ? peakCount / (winMs / 1000) : 0;

  const timedAll: number[] = [];
  const jumpVels: number[] = [];
  const peakSpeeds: number[] = [];
  for (const x of ordered) {
    if (x.verdict !== "miss" && x.timingMs != null && Number.isFinite(x.timingMs)) {
      timedAll.push(x.timingMs);
    }
    if (x.jumpDist > 0 && x.jumpTime > 0) {
      const v = x.jumpDist / (x.jumpTime / 1000);
      if (Number.isFinite(v) && v > 0 && v < 30000) jumpVels.push(v);
    }
    if (x.peakSpeed != null && Number.isFinite(x.peakSpeed) && x.peakSpeed > 0) {
      peakSpeeds.push(x.peakSpeed);
    }
  }
  const timedStats = meanSigma(timedAll);
  const timedCount = timedAll.length;
  const hasTiming = timedCount >= 10;
  const jumpP50 = percentile(jumpVels, 0.5);
  const jumpP90 = percentile(jumpVels, 0.9);
  const peakCursorP90 = percentile(peakSpeeds, 0.9);

  // --- speed index
  const speedNpsPart = n > 0 ? Math.min(100, (avgNps / 10) * 100) : 0;
  const speedJumpPart =
    jumpP90 != null
      ? Math.min(100, (jumpP90 / 2000) * 100)
      : speedNpsPart;
  const speedIndex = n > 0 ? Math.round(0.5 * speedNpsPart + 0.5 * speedJumpPart) : null;

  // --- stamina
  let sustainSec = 0;
  let denseShare = 0;
  let sigmaDriftPct: number | null = null;
  if (n > 0 && peakNps5s > 0.001) {
    const denseFlags: boolean[] = [];
    for (let i = 0; i < n; i++) {
      const t = ordered[i].timeMs;
      let cnt = 0;
      for (let k = 0; k < n; k++) {
        if (Math.abs(ordered[k].timeMs - t) <= winMs / 2) cnt++;
      }
      denseFlags.push(cnt / (winMs / 1000) >= 0.7 * peakNps5s);
    }
    let denseCount = 0;
    let runStart: number | null = null;
    let prevT = 0;
    for (let i = 0; i < n; i++) {
      if (!denseFlags[i]) continue;
      denseCount++;
      const t = ordered[i].timeMs;
      if (runStart == null || t - prevT > 2000) runStart = t;
      prevT = t;
      sustainSec = Math.max(sustainSec, (prevT - runStart) / 1000);
    }
    denseShare = denseCount / n;
  }
  if (timedCount >= 6) {
    const k = Math.max(2, Math.floor(timedCount / 3));
    const early = meanSigma(timedAll.slice(0, k));
    const late = meanSigma(timedAll.slice(timedCount - k));
    if (early && late) {
      sigmaDriftPct = ((late.sigma - early.sigma) / Math.max(1, early.sigma)) * 100;
    }
  }
  const sustainScore = Math.min(100, (sustainSec / 30) * 100);
  const densePart = Math.min(100, (denseShare / 0.6) * 100);
  const driftPart =
    sigmaDriftPct == null ? 50 : clamp(100 - Math.max(0, sigmaDriftPct), 0, 100);
  const staminaIndex =
    n > 0 ? Math.round(0.5 * sustainScore + 0.25 * densePart + 0.25 * driftPart) : null;

  // --- aim
  const aimMeanR = summary.aimMeanR;
  const aimP90R = summary.aimP90R;
  const aimData = hits > 0 && (aimMeanR > 0 || aimP90R > 0);
  const aimQuality = aimData ? clamp01(1 - (0.6 * aimMeanR + 0.4 * aimP90R)) : 0;
  const aimIndex = aimData
    ? Math.round(aimQuality * (0.5 + 0.5 * hitRate) * 100)
    : null;

  // --- timing precision
  const sigma = timedStats?.sigma ?? 0;
  const timingMean = timedStats?.mean ?? 0;
  const win50 = Math.max(1, summary.win50 || 120);
  const timingIndex =
    hasTiming ? Math.round(clamp01(1 - sigma / win50) * 100) : null;
  const absTimed = timedAll.map((x) => Math.abs(x));
  const timedP90Abs = percentile(absTimed, 0.9);
  const lateCount = timedAll.filter((t) => t > 0).length;
  const earlyCount = timedAll.filter((t) => t < 0).length;
  const lateShare = timedCount > 0 ? lateCount / timedCount : 0;
  const earlyShare = timedCount > 0 ? earlyCount / timedCount : 0;

  // --- blocks (up to 4 equal-count chunks by time order)
  const blockCount = n >= 12 ? 4 : n >= 4 ? 2 : 1;
  const boundaries: number[] = [];
  if (n > 0) {
    boundaries.push(ordered[0].timeMs);
    for (let b = 1; b < blockCount; b++) {
      boundaries.push(ordered[Math.floor((b * n) / blockCount)].timeMs);
    }
    const gaps: number[] = [];
    for (let i = 1; i < n; i++) gaps.push(ordered[i].timeMs - ordered[i - 1].timeMs);
    const medGap = percentile(gaps, 0.5) ?? 100;
    boundaries.push(lastT + Math.max(1, medGap));
  }
  const blocks: TraitBlock[] = [];
  for (let b = 0; b < blockCount && n > 0; b++) {
    const startIdx = Math.floor((b * n) / blockCount);
    const endIdx = Math.floor(((b + 1) * n) / blockCount);
    const slice = ordered.slice(startIdx, endIdx);
    if (slice.length === 0) continue;
    const from = boundaries[b];
    const to = boundaries[b + 1];
    const bTimed = slice
      .filter((x) => x.verdict !== "miss" && x.timingMs != null)
      .map((x) => x.timingMs as number);
    const bStats = meanSigma(bTimed);
    const bAims = slice
      .filter((x) => x.verdict !== "miss" && x.aimR != null)
      .map((x) => x.aimR as number);
    const bHits = slice.filter((x) => x.verdict !== "miss").length;
    blocks.push({
      fromMs: slice[0].timeMs,
      toMs: slice[slice.length - 1].timeMs,
      notes: slice.length,
      hits: bHits,
      misses: slice.length - bHits,
      nps: slice.length / Math.max(0.1, (to - from) / 1000),
      sigma: bStats ? bStats.sigma : null,
      mean: bStats ? bStats.mean : null,
      aimMeanR: bAims.length ? bAims.reduce((a, c) => a + c, 0) / bAims.length : null,
    });
  }

  // --- consistency across blocks
  const blockSigmas = blocks
    .map((b) => b.sigma)
    .filter((v): v is number => v != null && Number.isFinite(v));
  let sigmaCv: number | null = null;
  const blockMean = meanSigma(blockSigmas);
  if (blockSigmas.length >= 2 && blockMean && blockMean.mean > 0.001) {
    sigmaCv = blockMean.sigma / blockMean.mean;
  }
  const stability = sigmaCv == null ? null : 1 - clamp01(sigmaCv / 0.5);
  const consistencyIndex =
    n > 0
      ? Math.round(
          100 *
            (stability == null
              ? hitRate
              : 0.5 * hitRate + 0.5 * stability),
        )
      : null;

  // --- keys/clicks
  let keys: TraitsResult["keys"] = null;
  if (clicks.length > 0) {
    const presses = clicks.filter((c) => c.down);
    const used = new Set<number>();
    const downAt = new Map<number, number>();
    const holds: number[] = [];
    for (const c of clicks) {
      used.add(c.key);
      if (c.down) {
        downAt.set(c.key, c.t);
      } else {
        const d = downAt.get(c.key);
        if (d != null) {
          const h = c.t - d;
          if (h >= 0 && h < 2000) holds.push(h);
          downAt.delete(c.key);
        }
      }
    }
    const avgHold = holds.length ? holds.reduce((a, b) => a + b, 0) / holds.length : null;
    keys = {
      presses: presses.length,
      rate: spanSec > 0.05 ? presses.length / spanSec : 0,
      avgHoldMs: avgHold != null ? round1(avgHold) : null,
      usedKeys: [...used].sort((a, b) => a - b),
      source: clicksSource,
    };
  }

  const ar = summary.ar != null && summary.ar > 0 ? summary.ar : null;
  const approachMs =
    summary.approachMs != null && summary.approachMs > 0 ? summary.approachMs : 1200;

  return {
    metricVersion: TRAITS_METRIC_VERSION,
    spanSec,
    notes: n,
    hits,
    misses,
    hitRate,
    timedCount,
    avgNps: round1(avgNps),
    peakNps5s: round1(peakNps5s),
    jumpP50: jumpP50 != null ? round1(jumpP50) : null,
    jumpP90: jumpP90 != null ? round1(jumpP90) : null,
    peakCursorP90: peakCursorP90 != null ? round1(peakCursorP90) : null,
    speedIndex,
    stamina: {
      index: staminaIndex,
      sustainSec: round1(sustainSec),
      denseShare,
      sigmaDriftPct: sigmaDriftPct != null ? round1(sigmaDriftPct) : null,
    },
    aim: {
      index: aimIndex,
      meanR: aimMeanR,
      p90R: aimP90R,
      edgeShare: summary.edgeShare,
      missShare: n > 0 ? misses / n : 0,
    },
    timing: {
      index: timingIndex,
      sigma: round1(sigma),
      ur: round1(sigma * 10),
      mean: round1(timingMean),
      p90Abs: timedP90Abs != null ? round1(timedP90Abs) : null,
      lateShare,
      earlyShare,
    },
    consistency: {
      index: consistencyIndex,
      hitRate,
      sigmaCv: sigmaCv != null ? round1(sigmaCv) : null,
    },
    keys,
    blocks,
    ar,
    approachMs,
    win300: Math.max(1, summary.win300 || 32),
    win100: Math.max(1, summary.win100 || 76),
    win50,
  };
}
