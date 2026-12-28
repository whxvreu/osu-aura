import { useMemo } from "react";
import { signed } from "../analyzerText";
import { dict, type Lang } from "../i18n";
import type { AnalyzerNote, AnalyzerSummary } from "../types";

const RU = {
  timingTitle: "Тайминг по нотам",
  timingHint: "Каждая точка — попадание: выше = поздно, ниже = рано. Зоны — окна 300 / 100 / 50.",
  late: "поздно",
  early: "рано",
  zero: "0",
  mean: "среднее",
  ms: "мс",
  miss: "промах",
  playfieldTitle: "Ошибки прицела на карте",
  playfieldHint: "Круг — нота, линия ведёт от центра к тому, где был курсор в момент нажатия.",
  legendPrecise: "< 0.35R",
  legendGood: "0.35–0.6R",
  legendMeh: "0.6–0.85R",
  legendBad: "> 0.85R / промах",
  noData: "Пока нет нот для графика.",
  noAim: "Нет данных о позиции курсора для карты ошибок.",
  aimLegend: "доля радиуса = расстояние курсора до центра ноты",
  aimMean: "Средний аим",
  aimP90: "Аим p90",
  edgeShare: "Попаданий у края",
  missShare: "Промахов",
  lateShare: "Поздних",
  earlyShare: "Ранних",
  sigma: "Сигма",
  ur: "UR",
  sampled: (shown: number, total: number) => `показано ${shown} из ${total}`,
  note: (i: number, timing: string, aim: string, verdict: string, reason: string) =>
    `#${i} · ${timing} · ${aim} · ${verdict}${reason ? ` (${reason})` : ""}`,
  reasonLate: "поздно",
  reasonEarly: "рано",
  reasonEdge: "у края",
  reasonNotReached: "не доехал",
  reasonTiming: "тайминг",
  m300: "окно 300",
  m100: "окно 100",
  m50: "окно 50",
};

const EN: typeof RU = {
  timingTitle: "Timing by note",
  timingHint: "Each dot is a hit: up = late, down = early. Bands are the 300 / 100 / 50 windows.",
  late: "late",
  early: "early",
  zero: "0",
  mean: "mean",
  ms: "ms",
  miss: "miss",
  playfieldTitle: "Aim errors on the playfield",
  playfieldHint: "The ring is the note, the line goes from its centre to where the cursor was on press.",
  legendPrecise: "< 0.35R",
  legendGood: "0.35–0.6R",
  legendMeh: "0.6–0.85R",
  legendBad: "> 0.85R / miss",
  noData: "No notes to plot yet.",
  noAim: "No cursor positions available for the aim map.",
  aimLegend: "fraction of radius = cursor distance from the note centre",
  aimMean: "Mean aim",
  aimP90: "Aim p90",
  edgeShare: "Edge hits",
  missShare: "Misses",
  lateShare: "Late",
  earlyShare: "Early",
  sigma: "Sigma",
  ur: "UR",
  sampled: (shown: number, total: number) => `showing ${shown} of ${total}`,
  note: (i: number, timing: string, aim: string, verdict: string, reason: string) =>
    `#${i} · ${timing} · ${aim} · ${verdict}${reason ? ` (${reason})` : ""}`,
  reasonLate: "late",
  reasonEarly: "early",
  reasonEdge: "edge",
  reasonNotReached: "not reached",
  reasonTiming: "timing",
  m300: "300 window",
  m100: "100 window",
  m50: "50 window",
};

function pct(v: number): string {
  return `${Math.round(v * 100)}%`;
}

function aimColor(r: number | null): string {
  if (r == null) return "#ff453a";
  if (r < 0.35) return "#32d74b";
  if (r < 0.6) return "#ffd60a";
  if (r < 0.85) return "#ff9f0a";
  return "#ff453a";
}

function timingColor(verdict: string): string {
  if (verdict === "300") return "#32d74b";
  if (verdict === "100") return "#ffd60a";
  return "#ff9f0a";
}

function fmtClock(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function reasonText(T: typeof RU, reason: string): string {
  switch (reason) {
    case "late":
      return T.reasonLate;
    case "early":
      return T.reasonEarly;
    case "edge":
      return T.reasonEdge;
    case "not_reached":
      return T.reasonNotReached;
    case "timing":
      return T.reasonTiming;
    default:
      return "";
  }
}

const W = 680;
const H = 226;
const PL = 48;
const PR = 14;
const PT = 14;
const PB = 30;

function TimingChart({
  notes,
  summary,
  lang,
  activeIndex,
}: {
  notes: AnalyzerNote[];
  summary: AnalyzerSummary;
  lang: Lang;
  activeIndex?: number | null;
}) {
  const T = dict(lang, RU, EN);
  const w300 = Math.max(1, summary.win300 || 32);
  const w100 = Math.max(w300 + 1, summary.win100 || 76);
  const w50 = Math.max(w100 + 1, summary.win50 || 120);
  const activeNote =
    activeIndex != null ? notes.find((n) => n.index === activeIndex) : undefined;

  const data = useMemo(() => {
    const timed = notes.filter((n) => n.timingMs != null);
    const misses = notes.filter((n) => n.verdict === "miss");
    const xs = notes.map((n) => n.timeMs);
    const minT = xs.length ? Math.min(...xs) : 0;
    const maxT = xs.length ? Math.max(...xs) : 1;
    const span = Math.max(1000, maxT - minT);
    let maxAbs = 0;
    for (const n of timed) maxAbs = Math.max(maxAbs, Math.abs(n.timingMs ?? 0));
    const half = Math.min(400, Math.max(w50 * 1.08, maxAbs * 1.06, 10));
    return { timed, misses, minT, maxT, span, half };
  }, [notes, w50]);

  if (notes.length === 0) {
    return <div className="an-viz__empty">{T.noData}</div>;
  }

  const x0 = PL;
  const x1 = W - PR;
  const y0 = PT;
  const y1 = H - PB;
  const cy = (y0 + y1) / 2;
  const plotH = y1 - y0;
  const xAt = (t: number) => x0 + ((t - data.minT) / data.span) * (x1 - x0);
  const yAt = (e: number) => cy - (Math.max(-data.half, Math.min(data.half, e)) / data.half) * (plotH / 2);
  const halfH = (v: number) => (Math.min(v, data.half) / data.half) * (plotH / 2);

  const meanAt = summary.timingMean != null ? yAt(summary.timingMean) : cy;
  const poly = data.timed.map((n) => `${xAt(n.timeMs).toFixed(1)},${yAt(n.timingMs ?? 0).toFixed(1)}`).join(" ");

  return (
    <div className="an-viz__chart">
      <svg viewBox={`0 0 ${W} ${H}`} className="an-viz__svg" role="img" aria-label={T.timingTitle}>
        {/* zone bands */}
        <rect x={x0} y={cy - halfH(w50)} width={x1 - x0} height={halfH(w50) * 2} fill="rgba(255,159,10,0.075)" />
        <rect x={x0} y={cy - halfH(w100)} width={x1 - x0} height={halfH(w100) * 2} fill="rgba(255,214,10,0.085)" />
        <rect x={x0} y={cy - halfH(w300)} width={x1 - x0} height={halfH(w300) * 2} fill="rgba(50,215,75,0.13)" />
        {/* borders of bands */}
        {[w300, w100, w50].map((v, i) => (
          <g key={i} stroke="rgba(255,255,255,0.10)" strokeWidth={1} strokeDasharray={i === 2 ? "3 4" : undefined}>
            <line x1={x0} x2={x1} y1={cy - halfH(v)} y2={cy - halfH(v)} />
            <line x1={x0} x2={x1} y1={cy + halfH(v)} y2={cy + halfH(v)} />
          </g>
        ))}
        {/* zero line */}
        <line x1={x0} x2={x1} y1={cy} y2={cy} stroke="rgba(255,255,255,0.28)" strokeWidth={1} />
        {/* mean line */}
        <line
          x1={x0}
          x2={x1}
          y1={meanAt}
          y2={meanAt}
          stroke="#8ad8fb"
          strokeWidth={1.2}
          strokeDasharray="6 4"
          opacity={0.85}
        />
        <text x={x1 - 2} y={meanAt - 5} textAnchor="end" className="an-viz__svg-label is-mean">
          {T.mean} {signed(summary.timingMean, 1)} {T.ms}
        </text>
        {/* axis labels */}
        <text x={PL - 8} y={y0 + 10} textAnchor="end" className="an-viz__svg-axis">
          +{Math.round(data.half)}
        </text>
        <text x={PL - 8} y={y1 - 2} textAnchor="end" className="an-viz__svg-axis">
          −{Math.round(data.half)}
        </text>
        <text x={PL - 8} y={cy + 3.5} textAnchor="end" className="an-viz__svg-axis">
          {T.zero}
        </text>
        <text x={x0 + 6} y={y0 + 12} className="an-viz__svg-label is-late">
          ↑ {T.late}
        </text>
        <text x={x0 + 6} y={y1 - 12} className="an-viz__svg-label is-early">
          ↓ {T.early}
        </text>
        <text x={x0} y={H - 8} className="an-viz__svg-axis">
          {fmtClock(data.minT)}
        </text>
        <text x={x1} y={H - 8} textAnchor="end" className="an-viz__svg-axis">
          {fmtClock(data.maxT)}
        </text>

        {/* hit trajectory */}
        {data.timed.length > 1 && (
          <polyline points={poly} fill="none" stroke="rgba(255,255,255,0.20)" strokeWidth={1} />
        )}
        {activeNote && (
          <g pointerEvents="none">
            <line
              x1={xAt(activeNote.timeMs)}
              x2={xAt(activeNote.timeMs)}
              y1={y0}
              y2={y1}
              stroke="rgba(255,255,255,0.30)"
              strokeWidth={1}
              strokeDasharray="2 3"
            />
          </g>
        )}
        {data.timed.map((n) => {
          const e = n.timingMs ?? 0;
          const cx = xAt(n.timeMs);
          const y = yAt(e);
          const isActive = activeIndex != null && n.index === activeIndex;
          const tip = T.note(
            n.index + 1,
            `${signed(e, 1)} ${T.ms}`,
            n.aimR != null ? `${n.aimR.toFixed(2)}R` : "—",
            n.verdict === "miss" ? T.miss : n.verdict,
            reasonText(T, n.reason),
          );
          return (
            <g key={n.index}>
              <title>{tip}</title>
              {isActive && (
                <circle cx={cx} cy={y} r={6.4} fill="none" stroke="rgba(255,255,255,0.75)" strokeWidth={1.3} />
              )}
              <circle
                cx={cx}
                cy={y}
                r={isActive ? 4.6 : 3.1}
                fill={timingColor(n.verdict)}
                stroke={isActive ? "rgba(255,255,255,0.95)" : "rgba(0,0,0,0.35)"}
                strokeWidth={isActive ? 1.2 : 0.6}
              />
            </g>
          );
        })}
        {/* misses on the bottom rail */}
        {data.misses.map((n) => {
          const cx = xAt(n.timeMs);
          const y = y1 - 4;
          const isActive = activeIndex != null && n.index === activeIndex;
          const tip = T.note(
            n.index + 1,
            T.miss,
            n.aimR != null ? `${n.aimR.toFixed(2)}R` : "—",
            T.miss,
            reasonText(T, n.reason),
          );
          return (
            <g
              key={`m${n.index}`}
              stroke={isActive ? "#ffffff" : "#ff453a"}
              strokeWidth={isActive ? 2.6 : 1.6}
              strokeLinecap="round"
            >
              <title>{tip}</title>
              <line x1={cx - 3} y1={y - 3} x2={cx + 3} y2={y + 3} />
              <line x1={cx + 3} y1={y - 3} x2={cx - 3} y2={y + 3} />
            </g>
          );
        })}
      </svg>
    </div>
  );
}

const MAP_W = 512;
const MAP_H = 384;

function AimMap({
  notes,
  lang,
  activeIndex,
}: {
  notes: AnalyzerNote[];
  lang: Lang;
  activeIndex?: number | null;
}) {
  const T = dict(lang, RU, EN);
  const activeNote =
    activeIndex != null ? notes.find((n) => n.index === activeIndex) : undefined;
  const shown = useMemo(() => {
    const withAim = notes.filter((n) => n.aimDx != null && n.aimDy != null);
    if (withAim.length === 0) return { list: [] as AnalyzerNote[], total: notes.length };
    const cap = 650;
    if (withAim.length <= cap) return { list: withAim, total: withAim.length };
    const step = Math.ceil(withAim.length / cap);
    return {
      list: withAim.filter((n, i) => i % step === 0 || n.verdict === "miss"),
      total: withAim.length,
    };
  }, [notes]);

  if (shown.list.length === 0) {
    return <div className="an-viz__empty">{T.noAim}</div>;
  }

  return (
    <div className="an-viz__field">
      <svg viewBox={`0 0 ${MAP_W} ${MAP_H}`} className="an-viz__svg an-viz__svg--map" role="img" aria-label={T.playfieldTitle}>
        <rect x={0} y={0} width={MAP_W} height={MAP_H} fill="rgba(255,255,255,0.025)" />
        {[128, 256, 384].map((x) => (
          <line key={`vx${x}`} x1={x} x2={x} y1={0} y2={MAP_H} stroke="rgba(255,255,255,0.05)" strokeWidth={1} />
        ))}
        {[96, 192, 288].map((y) => (
          <line key={`hy${y}`} x1={0} x2={MAP_W} y1={y} y2={y} stroke="rgba(255,255,255,0.05)" strokeWidth={1} />
        ))}
        {shown.list.map((n) => {
          const dx = n.aimDx ?? 0;
          const dy = n.aimDy ?? 0;
          const color = n.verdict === "miss" ? "#ff453a" : aimColor(n.aimR);
          const radius =
            n.aimPx != null && n.aimR != null && n.aimR > 0.02
              ? Math.max(10, Math.min(46, n.aimPx / n.aimR))
              : 26;
          const ex = Math.max(0, Math.min(MAP_W, n.x + dx));
          const ey = Math.max(0, Math.min(MAP_H, n.y + dy));
          const tip = T.note(
            n.index + 1,
            n.timingMs != null ? `${signed(n.timingMs, 1)} ${T.ms}` : T.miss,
            n.aimR != null ? `${n.aimR.toFixed(2)}R` : "—",
            n.verdict === "miss" ? T.miss : n.verdict,
            reasonText(T, n.reason),
          );
          return (
            <g key={n.index} opacity={n.verdict === "miss" ? 0.95 : 0.86}>
              <title>{tip}</title>
              {n.verdict === "miss" ? (
                <g stroke={color} strokeWidth={1.8} strokeLinecap="round">
                  <line x1={n.x - 5} y1={n.y - 5} x2={n.x + 5} y2={n.y + 5} />
                  <line x1={n.x + 5} y1={n.y - 5} x2={n.x - 5} y2={n.y + 5} />
                </g>
              ) : (
                <circle cx={n.x} cy={n.y} r={radius} fill="none" stroke={color} strokeOpacity={0.26} strokeWidth={1.2} />
              )}
              <line x1={n.x} y1={n.y} x2={ex} y2={ey} stroke={color} strokeWidth={1.5} strokeOpacity={0.88} />
              <circle cx={n.x} cy={n.y} r={1.6} fill={color} />
              <circle cx={ex} cy={ey} r={2.5} fill={color} stroke="rgba(0,0,0,0.45)" strokeWidth={0.6} />
            </g>
          );
        })}
        {activeNote && (() => {
          const dx = activeNote.aimDx ?? 0;
          const dy = activeNote.aimDy ?? 0;
          const radius =
            activeNote.aimPx != null && activeNote.aimR != null && activeNote.aimR > 0.02
              ? Math.max(10, Math.min(46, activeNote.aimPx / activeNote.aimR))
              : 26;
          const ex = Math.max(0, Math.min(MAP_W, activeNote.x + dx));
          const ey = Math.max(0, Math.min(MAP_H, activeNote.y + dy));
          return (
            <g pointerEvents="none">
              <circle
                cx={activeNote.x}
                cy={activeNote.y}
                r={radius + 7}
                fill="none"
                stroke="rgba(255,255,255,0.85)"
                strokeWidth={1.4}
                strokeDasharray="4 3"
              />
              {(activeNote.aimDx != null || activeNote.aimDy != null) && (
                <circle
                  cx={ex}
                  cy={ey}
                  r={5.2}
                  fill="none"
                  stroke="rgba(255,255,255,0.9)"
                  strokeWidth={1.4}
                />
              )}
            </g>
          );
        })()}
      </svg>
      <div className="an-viz__field-foot">
        <span className="an-viz__field-hint">{T.playfieldHint}</span>
        {shown.total > shown.list.length && (
          <span className="an-viz__field-sampled">{T.sampled(shown.list.length, shown.total)}</span>
        )}
      </div>
    </div>
  );
}

export function AnalyzerViz({
  notes,
  summary,
  lang,
  activeIndex,
}: {
  notes: AnalyzerNote[];
  summary: AnalyzerSummary;
  lang: Lang;
  activeIndex?: number | null;
}) {
  const T = dict(lang, RU, EN);
  return (
    <div className="an-viz">
      <div className="an-viz__block">
        <div className="an-viz__head">
          <span className="an-viz__title">{T.timingTitle}</span>
          <div className="an-viz__legend">
            <span><i className="is-great" /> 300 ±{Math.round(summary.win300)} {T.ms}</span>
            <span><i className="is-ok" /> 100 ±{Math.round(summary.win100)} {T.ms}</span>
            <span><i className="is-meh" /> 50 ±{Math.round(summary.win50)} {T.ms}</span>
            <span><i className="is-miss" /> {T.miss}</span>
          </div>
        </div>
        <TimingChart notes={notes} summary={summary} lang={lang} activeIndex={activeIndex} />
        <div className="an-viz__hint">{T.timingHint}</div>
      </div>

      <div className="an-viz__split">
        <div className="an-viz__block an-viz__block--map">
          <div className="an-viz__head">
            <span className="an-viz__title">{T.playfieldTitle}</span>
            <div className="an-viz__legend">
              <span><i className="is-great" /> {T.legendPrecise}</span>
              <span><i className="is-ok" /> {T.legendGood}</span>
              <span><i className="is-meh" /> {T.legendMeh}</span>
              <span><i className="is-miss" /> {T.legendBad}</span>
            </div>
          </div>
          <AimMap notes={notes} lang={lang} activeIndex={activeIndex} />
        </div>

        <div className="an-viz__block an-viz__side">
          <div className="an-viz__head">
            <span className="an-viz__title">{T.aimLegend}</span>
          </div>
          <div className="an-viz__facts">
            {(() => {
              const noTiming =
                summary.statsStatus === "no_data" ||
                summary.statsStatus === "insufficient_data";
              const noHits = summary.hits === 0;
              return (
                <>
                  <div className="an-fact">
                    <span>{T.aimMean}</span>
                    <b>{noHits ? "—" : `${summary.aimMeanR.toFixed(2)}R`}</b>
                  </div>
                  <div className="an-fact">
                    <span>{T.aimP90}</span>
                    <b>{noHits ? "—" : `${summary.aimP90R.toFixed(2)}R`}</b>
                  </div>
                  <div className="an-fact">
                    <span>{T.edgeShare}</span>
                    <b>{noHits ? "—" : pct(summary.edgeShare)}</b>
                  </div>
                  <div className="an-fact">
                    <span>{T.lateShare}</span>
                    <b>{noTiming ? "—" : pct(summary.lateShare)}</b>
                  </div>
                  <div className="an-fact">
                    <span>{T.earlyShare}</span>
                    <b>{noTiming ? "—" : pct(summary.earlyShare)}</b>
                  </div>
                  <div className="an-fact">
                    <span>{T.missShare}</span>
                    <b>{pct(summary.notes > 0 ? summary.misses / summary.notes : 0)}</b>
                  </div>
                  <div className="an-fact">
                    <span>{T.sigma}</span>
                    <b>{noTiming ? "—" : `${summary.timingSigma.toFixed(1)} ${T.ms}`}</b>
                  </div>
                  <div className="an-fact">
                    <span>{T.ur}</span>
                    <b>{noTiming ? "—" : summary.ur.toFixed(0)}</b>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      </div>
    </div>
  );
}

export default AnalyzerViz;
