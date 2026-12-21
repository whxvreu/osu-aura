import { api, IS_TAURI } from "./api";

/**
 * Real audio analysis for the Dynamic Island visualizer.
 *
 * The beatmap audio file (mp3/ogg/...) is loaded from the Rust backend as a
 * data URL, routed through WebAudio (gain 0 — osu! keeps playing the actual
 * track) and sampled with an AnalyserNode. Playback is kept in sync with the
 * osu! play time that comes from the memory reader.
 */

let audio: HTMLAudioElement | null = null;
let ctx: AudioContext | null = null;
let analyser: AnalyserNode | null = null;
let spectrum: Float32Array | null = null;
let currentKey: string | null = null;
let requestedKey: string | null = null;

function setupAnalyser(el: HTMLAudioElement) {
  const AC: typeof AudioContext | undefined =
    window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return;
  if (!ctx) ctx = new AC();
  const source = ctx.createMediaElementSource(el);
  analyser = ctx.createAnalyser();
  analyser.fftSize = 512;
  analyser.smoothingTimeConstant = 0.7;
  analyser.minDecibels = -85;
  analyser.maxDecibels = -8;
  const gain = ctx.createGain();
  gain.gain.value = 0; // silent: osu! already outputs the audio
  source.connect(analyser);
  analyser.connect(gain);
  gain.connect(ctx.destination);
  spectrum = new Float32Array(analyser.frequencyBinCount);
}

export function ensureMapAudio(key: string | null) {
  if (key === currentKey || key === requestedKey) return;
  requestedKey = key;
  currentKey = null;
  if (audio) {
    try {
      audio.pause();
    } catch {
      // ignore
    }
    audio.removeAttribute("src");
    try {
      audio.load();
    } catch {
      // ignore
    }
    audio = null;
  }
  if (!key || !IS_TAURI) return;
  void api
    .getAudio(key)
    .then((url) => {
      if (requestedKey !== key || !url) return;
      const el = new Audio();
      el.preload = "auto";
      el.src = url;
      try {
        setupAnalyser(el);
      } catch {
        analyser = null;
      }
      audio = el;
      currentKey = key;
    })
    .catch(() => {});
}

/** Mirrors osu!'s play state/time onto the (silent) local audio element. */
export function syncMapAudio(key: string | null, playing: boolean, timeMs: number) {
  ensureMapAudio(key);
  if (!audio || currentKey !== key) return;
  if (playing) {
    if (ctx && ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }
    const target = Math.max(0, timeMs / 1000);
    if (audio.paused) {
      try {
        if (Number.isFinite(audio.duration) && target < audio.duration) audio.currentTime = target;
      } catch {
        // metadata may not be ready yet
      }
      const p = audio.play();
      if (p && typeof p.catch === "function") {
        p.catch(() => {
          // autoplay blocked -> muted retry (analyser will fall back gracefully)
          if (audio) {
            audio.muted = true;
            void audio.play().catch(() => {});
          }
        });
      }
    } else if (Math.abs(audio.currentTime - target) > 0.45) {
      try {
        audio.currentTime = target;
      } catch {
        // ignore
      }
    }
  } else {
    if (!audio.paused) audio.pause();
    if (audio.currentTime > 0.05) {
      try {
        audio.currentTime = 0;
      } catch {
        // ignore
      }
    }
  }
}

/** Fills `out` with normalized spectrum levels (0..1). Returns false without signal. */
export function sampleBars(count: number, out: Float32Array): boolean {
  if (!analyser || !spectrum) return false;
  analyser.getFloatFrequencyData(spectrum as Float32Array<ArrayBuffer>);
  const bins = spectrum.length;
  const maxBin = Math.floor(bins * 0.5);
  let sum = 0;
  for (let i = 0; i < count; i++) {
    // Logarithmic band distribution so lows/mids/highs all get bars.
    const t0 = i / count;
    const t1 = (i + 1) / count;
    const b0 = Math.min(maxBin, Math.floor(Math.pow(t0, 1.65) * maxBin));
    const b1 = Math.max(b0 + 1, Math.ceil(Math.pow(t1, 1.65) * maxBin));
    let acc = 0;
    let peak = -Infinity;
    let n = 0;
    for (let b = b0; b < b1 && b < bins; b++) {
      const v = spectrum[b];
      if (!Number.isFinite(v)) continue;
      acc += v;
      if (v > peak) peak = v;
      n++;
    }
    if (n === 0) {
      out[i] = 0;
      continue;
    }
    const db = (acc / n) * 0.72 + peak * 0.28;
    const norm = Math.max(0, Math.min(1, (db + 80) / 66));
    out[i] = Math.pow(norm, 1.3);
    sum += out[i];
  }
  return sum > 0.2;
}

/** Dev diagnostics for the visualizer audio pipeline. */
export function audioDebug() {
  const err = (audio as unknown as { error?: { message?: string; code?: number } } | null)?.error;
  return {
    key: currentKey,
    requestedKey,
    paused: audio?.paused ?? null,
    time: audio ? Number(audio.currentTime.toFixed(2)) : null,
    duration: audio && Number.isFinite(audio.duration) ? Number(audio.duration.toFixed(2)) : null,
    readyState: audio?.readyState ?? null,
    muted: audio?.muted ?? null,
    ctx: ctx?.state ?? null,
    err: err ? `${err.code}: ${err.message}` : null,
    sample: analyser && spectrum ? Array.from(spectrum.slice(0, 16)) : null,
  };
}

if (import.meta.env.DEV && typeof window !== "undefined") {
  (window as unknown as { __audio?: unknown }).__audio = { debug: audioDebug };
}
