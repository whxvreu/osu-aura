import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  api,
  IS_TAURI,
  mockPointer,
} from "../api";
import { clamp, fmtInt, fmtPp, fmtTime } from "../format";
import { useApp } from "../store";
import { Visualizer } from "./Visualizer";

const RING_R = 24;
const RING_C = 2 * Math.PI * RING_R;

export function DynamicIsland() {
  const snapshot = useApp((s) => s.snapshot);
  const editMode = useApp((s) => s.editMode);
  const bgData = useApp((s) =>
    s.snapshot.map ? s.media[s.snapshot.map.key]?.bgData ?? null : null,
  );
  const resultPp = snapshot.resultPp;

  const [hover, setHover] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [hold, setHold] = useState(0);
  const [holding, setHolding] = useState(false);
  const expandedRef = useRef(expanded);
  const islandRef = useRef<HTMLDivElement>(null);
  const resetTimer = useRef<number | null>(null);

  expandedRef.current = expanded;

  // Backend-driven hover + hold gesture (Tauri mode) / mock events (browser preview).
  useEffect(() => {
    let alive = true;
    const offs: Array<() => void> = [];
    const add = (p: Promise<() => void>) => {
      p.then((fn) => {
        if (alive) offs.push(fn);
        else fn();
      }).catch(() => {});
    };

    add(
      api.onIslandHover((over) => {
        setHover(over);
        if (!over) {
          setExpanded(false);
          setHolding(false);
          setHold(0);
        }
      }),
    );
    add(
      api.onIslandHold((e) => {
        if (expandedRef.current) return;
        if (e.phase === "start") {
          setHolding(true);
          setHold(0.001);
        } else if (e.phase === "progress") {
          setHolding(true);
          setHold(clamp(e.progress, 0, 1));
        } else if (e.phase === "complete") {
          setHolding(false);
          setHold(1);
          setExpanded(true);
          if (resetTimer.current) window.clearTimeout(resetTimer.current);
          resetTimer.current = window.setTimeout(() => setHold(0), 520);
        } else {
          setHolding(false);
          setHold(0);
        }
      }),
    );

    return () => {
      alive = false;
      offs.forEach((fn) => fn());
      if (resetTimer.current) window.clearTimeout(resetTimer.current);
    };
  }, []);

  // Leaving edit mode (or entering it) collapses the island.
  useEffect(() => {
    if (editMode) {
      setExpanded(false);
      setHold(0);
      setHolding(false);
    }
  }, [editMode]);

  // Browser preview: drive the same events from DOM pointer handlers.
  useEffect(() => {
    if (IS_TAURI) return;
    const up = () => mockPointer.down(false);
    const blur = () => {
      mockPointer.down(false);
      mockPointer.hover(false);
    };
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      window.removeEventListener("blur", blur);
    };
  }, []);

  // Report the island's on-screen rectangle (physical pixels) so the global
  // Rust polling loop can detect hover / LMB hold while the window is click-through.
  const report = useCallback(() => {
    const el = islandRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    void api.reportIslandRect({ x: r.left, y: r.top, w: r.width, h: r.height }, dpr);
  }, []);

  useLayoutEffect(() => {
    report();
    const el = islandRef.current;
    if (!el) return;
    let raf = 0;
    const schedule = () => {
      if (raf) return;
      raf = window.requestAnimationFrame(() => {
        raf = 0;
        report();
      });
    };
    const ro = new ResizeObserver(schedule);
    ro.observe(el);
    window.addEventListener("resize", schedule);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", schedule);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, [report]);

  const map = snapshot.map;
  const gp = snapshot.gameplay;
  const hits = gp.hits;
  const pp = gp.pp;
  const total = hits.n300 + hits.n100 + hits.n50 + hits.miss;
  const active = gp.active;
  const demo = snapshot.demo;
  const offline = !map && !demo;

  const title = map?.title?.trim()
    ? map.title
    : offline
      ? "osu! не запущен"
      : demo
        ? "Демо-режим"
        : "osu!standard";
  const subtitle = map
    ? `${map.artist} · ${map.version}`
    : offline
      ? "Ctrl+Alt+O — настройки и демо"
      : demo
        ? "Синтетическое демо · реальные карты"
        : "Нет данных карты";

  const modsLabel = map && map.modsStr && map.modsStr !== "NM" ? map.modsStr : null;
  const accText = total > 0 ? `${gp.accuracy.toFixed(2)}%` : "—";
  const grade = gp.grade && gp.grade !== "-" ? gp.grade : "–";
  const ppLive = fmtPp(pp?.live);
  const ppFc = fmtPp(pp?.fc);
  const delta = pp?.delta ?? 0;
  const progress = clamp(gp.progress, 0, 1);
  const totalMs = map?.lengthMs ?? 0;
  const elapsedMs = clamp(gp.timeMs, 0, totalMs || gp.timeMs);

  return (
    <div className="island-dock">
      <div
        ref={islandRef}
        className={[
          "island",
          expanded ? "island--expanded" : "",
          hover ? "island--hover" : "",
          holding ? "island--holding" : "",
          active ? "island--playing" : "",
          editMode ? "island--edit" : "",
        ]
          .filter(Boolean)
          .join(" ")}
        onPointerEnter={() => {
          if (!IS_TAURI) mockPointer.hover(true);
        }}
        onPointerLeave={() => {
          if (!IS_TAURI) {
            mockPointer.hover(false);
            mockPointer.down(false);
          }
        }}
        onPointerDown={(e) => {
          if (!IS_TAURI) {
            e.preventDefault();
            mockPointer.down(true);
          }
        }}
      >
        <div className="island__aura" aria-hidden="true" />

        <div className="island__header">
          <div className="island__art">
            {bgData ? (
              <img src={bgData} alt="" draggable={false} />
            ) : (
              <div className="island__art-fallback">
                <span className="island__art-ring" />
                <span className="island__art-dot" />
              </div>
            )}
          </div>
          <div className="island__titles">
            <div className="island__title">{title}</div>
            <div className="island__subtitle">
              <span className="island__subtitle-text">{subtitle}</span>
              {modsLabel && <span className="pill island__mods">{modsLabel}</span>}
              {demo && <span className="pill island__demo-pill">DEMO</span>}
            </div>
          </div>
          <Visualizer
            bars={12}
            active={active}
            mapKey={map?.key ?? null}
            timeMs={gp.timeMs}
          />
        </div>

        <div className="island__details" aria-hidden={!expanded}>
          <div className="island__stats">
            <div className="istat">
              <div className="istat__label">
                ACCURACY
                <span className="istat__grade">{grade}</span>
              </div>
              <div className="istat__value">{accText}</div>
              <div className="istat__sub">
                {total > 0 ? `${fmtInt(hits.n300)} / ${fmtInt(hits.n100)} / ${fmtInt(hits.n50)}` : "no hits yet"}
              </div>
            </div>

            <div className="istat">
              <div className="istat__label">SCORE</div>
              <div className="istat__value istat__value--score">{fmtInt(gp.score)}</div>
              <div className="istat__sub">
                {map ? `${map.stars.toFixed(2)}★ · ${Math.round(map.bpm)} BPM` : "—"}
              </div>
            </div>

            <div className="istat">
              <div className="istat__label">
                LIVE PP
                {delta !== 0 && (
                  <span className={`istat__delta ${delta > 0 ? "is-up" : "is-down"}`}>
                    {delta > 0 ? "+" : ""}
                    {delta.toFixed(1)}
                  </span>
                )}
              </div>
              <div className="istat__value istat__value--pp">
                {ppLive}
                <span className="istat__unit">pp</span>
              </div>
              <div className="istat__sub">FC {ppFc}pp</div>
            </div>

            <div className="istat">
              <div className="istat__label">COMBO</div>
              <div className="istat__value">
                {fmtInt(gp.combo)}
                <span className="istat__unit">x</span>
              </div>
              <div className="istat__sub">
                max {fmtInt(gp.maxCombo)}x{map ? ` · map ${fmtInt(map.maxCombo)}x` : ""}
              </div>
            </div>
          </div>

          <div className="island__bottom">
            <div className="ihits">
              <div className="ihit ihit--300">
                <span>300</span>
                <b>{fmtInt(hits.n300)}</b>
              </div>
              <div className="ihit ihit--100">
                <span>100</span>
                <b>{fmtInt(hits.n100)}</b>
              </div>
              <div className="ihit ihit--50">
                <span>50</span>
                <b>{fmtInt(hits.n50)}</b>
              </div>
              <div className="ihit ihit--miss">
                <span>✕</span>
                <b>{fmtInt(hits.miss)}</b>
              </div>
            </div>
            <div className="iprogress">
              <div className="iprogress__times">
                <span>{fmtTime(elapsedMs)}</span>
                <span className="iprogress__pct">{Math.round(progress * 100)}%</span>
                <span>{fmtTime(totalMs)}</span>
              </div>
              <div className="ibar">
                <div className="ibar__fill" style={{ width: `${progress * 100}%` }} />
              </div>
            </div>
          </div>
        </div>

        <div
          className={`island__hold ${hold > 0 || (!expanded && (hover || holding)) ? "is-visible" : ""}`}
          aria-hidden="true"
        >
          <div className="island__hold-fill" style={{ transform: `scaleX(${hold})` }} />
        </div>
      </div>

      {/* Detached side circle (split island): map progress while playing, or
          the PP earned by the score on a results / replay info screen. */}
      {!expanded && active && (
        <div className="island-side island-side--progress" aria-hidden="true">
          <svg viewBox="0 0 56 56">
            <circle className="island-side__track" cx="28" cy="28" r={RING_R} />
            <circle
              className="island-side__fill"
              cx="28"
              cy="28"
              r={RING_R}
              strokeDasharray={`${RING_C}`}
              strokeDashoffset={RING_C * (1 - progress)}
              transform="rotate(-90 28 28)"
            />
          </svg>
          <span className="island-side__pct">{Math.round(progress * 100)}%</span>
        </div>
      )}
      {!active && resultPp != null && (
        <div
          className="island-side island-side--pp"
          title={`PP за этот скор: ${fmtPp(resultPp)} pp`}
        >
          <span className="island-side__label">PP</span>
          <span className="island-side__value">{fmtPp(resultPp)}</span>
        </div>
      )}
    </div>
  );
}
