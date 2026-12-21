import { useEffect, useRef } from "react";
import { sampleBars, syncMapAudio } from "../audio";

interface VisualizerProps {
  bars?: number;
  /** Gameplay is active (map is being played). */
  active: boolean;
  /** Beatmap key used to fetch its audio file. */
  mapKey: string | null;
  /** osu! play time in ms (drives audio sync). */
  timeMs: number;
}

/**
 * Real audio-reactive waveform for the Dynamic Island. Bar heights come from
 * the beatmap track spectrum; a soft synthetic motion is used only as a
 * fallback while the audio is still loading or unavailable.
 */
export function Visualizer({ bars = 12, active, mapKey, timeMs }: VisualizerProps) {
  const barRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const levels = useRef<number[]>([]);
  const timeRef = useRef(timeMs);
  timeRef.current = timeMs;

  // Sync the parsed audio with osu!'s state (30 Hz snapshot updates).
  useEffect(() => {
    syncMapAudio(mapKey, active, timeRef.current);
  }, [active, mapKey, timeRef.current]);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    levels.current = new Array(bars).fill(0.14);
    const tmp = new Float32Array(bars);
    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      let real = false;
      if (active) real = sampleBars(bars, tmp);
      for (let i = 0; i < bars; i++) {
        let target: number;
        if (active && real) {
          target = 0.12 + Math.min(1, tmp[i]) * 0.88;
        } else if (active) {
          const t = now / 1000;
          target =
            0.22 +
            0.36 * (0.5 + 0.5 * Math.sin(t * (3.6 + i * 0.42) + i * 1.7)) +
            0.12 * Math.sin(t * 8.5 + i * 0.9);
        } else {
          target = 0.11 + (i % 3 === 0 ? 0.05 : 0);
        }
        const lv = levels.current[i] ?? 0.14;
        const k = target > lv ? 1 - Math.exp(-dt * 24) : 1 - Math.exp(-dt * 7.5);
        levels.current[i] = lv + (target - lv) * k;
        const el = barRefs.current[i];
        if (el) el.style.transform = `scaleY(${levels.current[i].toFixed(3)})`;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [bars, active]);

  return (
    <div className={`island__wave ${active ? "is-playing" : ""}`} aria-hidden="true">
      {Array.from({ length: bars }, (_, i) => (
        <span
          key={i}
          ref={(el) => {
            barRefs.current[i] = el;
          }}
        />
      ))}
    </div>
  );
}
