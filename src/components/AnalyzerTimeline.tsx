import { memo, useEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent } from "react";
import { signed } from "../analyzerText";
import { dict, type Lang } from "../i18n";
import type { AnalyzerNote } from "../types";

const RU = {
  title: "Таймлайн",
  hint: "Тяни/кликни по дорожке · ←/→ — по нотам · пробел — играть/пауза",
  play: "Играть",
  pause: "Пауза",
  prevNote: "Предыдущая нота",
  nextNote: "Следующая нота",
  miss: "промах",
  note: "нота",
  ms: "мс",
  now: (n: number) => `#${n}`,
};

const EN: typeof RU = {
  title: "Timeline",
  hint: "Drag/click the track · ←/→ steps notes · space plays/pauses",
  play: "Play",
  pause: "Pause",
  prevNote: "Previous note",
  nextNote: "Next note",
  miss: "miss",
  note: "note",
  ms: "ms",
  now: (n: number) => `#${n}`,
};

function fmtClock(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function verdictColor(verdict: string): string {
  if (verdict === "300") return "#32d74b";
  if (verdict === "100") return "#ffd60a";
  if (verdict === "50") return "#ff9f0a";
  return "#ff453a";
}

const MARK_W = 1000;
const MARK_H = 46;

type Mark = { x: number; h: number; color: string; miss: boolean };

const TimelineMarkers = memo(function TimelineMarkers({
  ordered,
  minT,
  span,
}: {
  ordered: AnalyzerNote[];
  minT: number;
  span: number;
}) {
  const marks = useMemo<Mark[]>(() => {
    if (ordered.length === 0) return [];
    const xOf = (t: number) => {
      const f = span > 0 ? (t - minT) / span : 0;
      return Math.max(0, Math.min(MARK_W, f * MARK_W));
    };
    if (ordered.length <= 1200) {
      return ordered.map((n) => {
        const miss = n.verdict === "miss";
        const h = miss ? 30 : n.verdict === "50" ? 20 : n.verdict === "100" ? 16 : 11;
        return { x: xOf(n.timeMs), h, color: verdictColor(n.verdict), miss };
      });
    }
    // Large sessions: aggregate into ~500 buckets, keeping the worst verdict
    // per bucket so misses/50s are never hidden.
    const buckets = new Map<number, Mark>();
    const sev = (v: string) => (v === "miss" ? 4 : v === "50" ? 3 : v === "100" ? 2 : 1);
    for (const n of ordered) {
      const bx = Math.floor(xOf(n.timeMs) / 2);
      const prev = buckets.get(bx);
      if (!prev || sev(n.verdict) > sev(prev.miss ? "miss" : prev.color === "#ff9f0a" ? "50" : prev.color === "#ffd60a" ? "100" : "300")) {
        const miss = n.verdict === "miss";
        const h = miss ? 30 : n.verdict === "50" ? 20 : n.verdict === "100" ? 16 : 11;
        buckets.set(bx, { x: bx * 2 + 1, h, color: verdictColor(n.verdict), miss });
      }
    }
    return [...buckets.values()];
  }, [ordered, minT, span]);

  return (
    <>
      {marks.map((m, i) => (
        <line
          key={i}
          x1={m.x}
          x2={m.x}
          y1={MARK_H - 4 - m.h}
          y2={MARK_H - 4}
          stroke={m.color}
          strokeWidth={m.miss ? 2 : 1.1}
          strokeOpacity={m.miss ? 0.95 : 0.75}
          vectorEffect="non-scaling-stroke"
        />
      ))}
    </>
  );
});

export function AnalyzerTimeline({
  notes,
  resetKey,
  seek,
  followEnd = false,
  onActiveIndex,
  onTime,
  lang,
}: {
  notes: AnalyzerNote[];
  resetKey: string;
  seek: { timeMs: number; seq: number } | null;
  /** true = default position follows the latest note (live); false = start. */
  followEnd?: boolean;
  onActiveIndex: (index: number | null) => void;
  onTime?: (timeMs: number) => void;
  lang: Lang;
}) {
  const T = dict(lang, RU, EN);
  const ordered = useMemo(
    () => notes.slice().sort((a, b) => a.timeMs - b.timeMs || a.index - b.index),
    [notes],
  );
  const minT = ordered.length ? ordered[0].timeMs : 0;
  const maxT = ordered.length ? ordered[ordered.length - 1].timeMs : 0;
  const span = Math.max(1, maxT - minT);
  const defaultTime = followEnd ? maxT : minT;
  // null = default position (start for replay/history, end for live).
  const [time, setTime] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const trackRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setTime(null);
    setPlaying(false);
  }, [resetKey]);

  useEffect(() => {
    if (!seek) return;
    setPlaying(false);
    setTime(Math.max(minT, Math.min(maxT, seek.timeMs)));
    // Only react to explicit seek requests, not to note array churn.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seek]);

  useEffect(() => {
    if (!playing || ordered.length === 0) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.max(0, now - last);
      last = now;
      setTime((prev) => {
        const cur = prev == null ? defaultTime : prev;
        return Math.min(maxT, cur + dt);
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, ordered.length, defaultTime, maxT]);

  useEffect(() => {
    if (playing && time != null && time >= maxT) setPlaying(false);
  }, [playing, time, maxT]);

  const curTime = Math.max(minT, Math.min(maxT, time == null ? defaultTime : time));

  const activePos = useMemo(() => {
    if (ordered.length === 0) return -1;
    let lo = 0;
    let hi = ordered.length - 1;
    let ans = 0;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (ordered[mid].timeMs <= curTime + 0.001) {
        ans = mid;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }
    return ans;
  }, [ordered, curTime]);

  const active = activePos >= 0 ? ordered[activePos] : null;

  useEffect(() => {
    onActiveIndex(active ? active.index : null);
  }, [active?.index, resetKey, onActiveIndex]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    onTime?.(curTime);
  }, [curTime, onTime]);

  if (ordered.length === 0) return null;

  const frac = span > 0 ? (curTime - minT) / span : 0;

  const timeFromClientX = (clientX: number): number => {
    const el = trackRef.current;
    if (!el) return curTime;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return curTime;
    const f = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    return minT + f * span;
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setPlaying(false);
    setTime(timeFromClientX(e.clientX));
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    setTime(timeFromClientX(e.clientX));
  };
  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const togglePlay = () => {
    if (playing) {
      setPlaying(false);
      return;
    }
    if (ordered.length <= 1) return;
    let start = curTime;
    if (start >= maxT - 0.5) start = minT;
    setTime(start);
    setPlaying(true);
  };

  const step = (dir: number) => {
    if (ordered.length === 0) return;
    setPlaying(false);
    const pos = Math.max(0, Math.min(ordered.length - 1, activePos + dir));
    setTime(ordered[pos].timeMs);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
      e.preventDefault();
      step(-1);
    } else if (e.key === "ArrowRight" || e.key === "ArrowUp") {
      e.preventDefault();
      step(1);
    } else if (e.key === " " || e.key === "Spacebar") {
      e.preventDefault();
      togglePlay();
    } else if (e.key === "Home") {
      e.preventDefault();
      setPlaying(false);
      setTime(minT);
    } else if (e.key === "End") {
      e.preventDefault();
      setPlaying(false);
      setTime(maxT);
    }
  };

  return (
    <div className="an-tl">
      <div className="an-tl__head">
        <button
          type="button"
          className="an-tl__ctrl an-tl__ctrl--play"
          onClick={togglePlay}
          title={playing ? T.pause : T.play}
          aria-label={playing ? T.pause : T.play}
        >
          {playing ? "❚❚" : "▶"}
        </button>
        <button
          type="button"
          className="an-tl__ctrl"
          onClick={() => step(-1)}
          title={T.prevNote}
          aria-label={T.prevNote}
        >
          ‹
        </button>
        <button
          type="button"
          className="an-tl__ctrl"
          onClick={() => step(1)}
          title={T.nextNote}
          aria-label={T.nextNote}
        >
          ›
        </button>
        <div className="an-tl__clock">
          <b>{fmtClock(curTime)}</b>
          <span>/ {fmtClock(maxT)}</span>
        </div>
        {active && (
          <div className="an-tl__now" title={T.title}>
            <span className="an-tl__now-idx">{T.now(active.index + 1)}</span>
            <span
              className={`an-tl__now-verdict ${
                active.verdict === "miss"
                  ? "is-miss"
                  : active.verdict === "300"
                    ? "is-great"
                    : active.verdict === "100"
                      ? "is-ok"
                      : "is-meh"
              }`}
            >
              {active.verdict === "miss" ? T.miss : active.verdict}
            </span>
            {active.timingMs != null && (
              <span className="an-tl__now-meta">
                {signed(active.timingMs, 1)} {T.ms}
              </span>
            )}
            {active.aimR != null && (
              <span className="an-tl__now-meta">{active.aimR.toFixed(2)}R</span>
            )}
            <span className="an-tl__now-meta">{fmtClock(active.timeMs)}</span>
          </div>
        )}
      </div>

      <div
        ref={trackRef}
        className="an-tl__track"
        role="slider"
        tabIndex={0}
        aria-label={T.title}
        aria-valuemin={minT}
        aria-valuemax={maxT}
        aria-valuenow={Math.round(curTime)}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onKeyDown={onKeyDown}
      >
        <svg
          viewBox={`0 0 ${MARK_W} ${MARK_H}`}
          preserveAspectRatio="none"
          className="an-tl__svg"
          aria-hidden="true"
        >
          <line
            x1={0}
            x2={MARK_W}
            y1={MARK_H - 4}
            y2={MARK_H - 4}
            stroke="rgba(255,255,255,0.16)"
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
          />
          <TimelineMarkers ordered={ordered} minT={minT} span={span} />
        </svg>
        <div className="an-tl__playhead" style={{ left: `${(frac * 100).toFixed(3)}%` }}>
          <i />
        </div>
      </div>
      <div className="an-tl__foot">
        <span>{fmtClock(minT)}</span>
        <span className="an-tl__hint">{T.hint}</span>
        <span>{fmtClock(maxT)}</span>
      </div>
    </div>
  );
}

export default AnalyzerTimeline;
