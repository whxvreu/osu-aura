import { useMemo } from "react";
import { signed } from "../analyzerText";
import { computeTraits } from "../analyzerTraits";
import { dict, type Lang } from "../i18n";
import type { AnalyzerNote, AnalyzerSummary, ClickEvent } from "../types";

const RU = {
  title: "Характеристики сессии",
  disclaimer:
    "Описательные метрики по текущей сессии (не официальный рейтинг osu! и не доказанная модель навыка). Индексы 0–100 — условная шкала с фиксированными ориентирами; формулы — в подсказке к карточке.",
  noData: "Пока нет нот для расчёта характеристик.",
  speed: "Скорость",
  stamina: "Стамина",
  aim: "Аим",
  timing: "Точность тайминга",
  consistency: "Стабильность",
  conditions: "Условия и ввод",
  nps: "Средний NPS",
  peak5: "Пик NPS (5 с)",
  jumpSpeed: "Скорость джампов p50 / p90",
  sustain: "Непрерывная плотность",
  denseShare: "Доля нот в плотных отрезках",
  drift: "Дрейф σ (посл. треть к первой)",
  aimMean: "Средний аим",
  edge: "У края",
  misses: "Промахи",
  sigma: "σ",
  mean: "Среднее",
  p90Abs: "p90 |ошибки|",
  lateEarly: "Поздних / ранних",
  hitRate: "Доля попаданий",
  sigmaSpread: "Разброс σ по отрезкам (CV)",
  ar: "AR (эфф.)",
  preempt: "Подход (preempt)",
  windows: "Окна 300 / 100 / 50",
  length: "Длительность",
  notesLabel: "нот",
  keys: "Клики",
  keysRate: "нажатий/с",
  hold: "средний холд",
  keysUsed: "клавиши",
  noKeys: "нет данных о кликах",
  segment: "Отрезок",
  notesCol: "Ноты (хиты/миссы)",
  npsCol: "NPS",
  sigmaCol: "σ, мс",
  meanCol: "Среднее, мс",
  aimCol: "Аим, R",
  blocksTitle: "По отрезкам сессии",
  ms: "мс",
  sec: "с",
  speedHint:
    "Индекс скорости = 50% от min(100, средний NPS / 10 × 100) + 50% от min(100, p90 скорости джампов / 2000 px/с × 100). Скорость джампа = jumpDist / (jumpTime/1000).",
  staminaHint:
    "Плотная нота — локальный NPS в 5-с окне ≥ 70% пикового NPS. Индекс = 50% от min(100, непрерывная плотная серия / 30 с × 100) + 25% от min(100, доля плотных нот / 0.6 × 100) + 25% от (100 − рост σ в последней трети, если σ выросла; 50 без данных).",
  aimHint:
    "Индекс = clamp(1 − (0.6×средний aimR + 0.4×p90 aimR), 0, 1) × (0.5 + 0.5×доля попаданий) × 100. aimR = расстояние курсора от центра ноты в радиусах.",
  timingHint:
    "Индекс = clamp(1 − population σ / окно 50, 0, 1) × 100; считается только при ≥10 попаданиях с таймингом. Population σ — стандартное отклонение с делителем n; UR = 10σ.",
  consistencyHint:
    "Индекс = 50% доля попаданий + 50% стабильность σ по отрезкам (1 − clamp(CV σ / 0.5, 0, 1)); при недостатке данных только доля попаданий. CV = std σ отрезков / среднее σ.",
  conditionsHint:
    "AR влияет на preempt (AR<5: 1200 + 120×(5−AR); AR≥5: 1200 − 150×(AR−5)); EZ/HR меняют AR, DT/HT не меняют AR в map-time. Окна stable: 80−6·OD, 140−8·OD, 200−10·OD с округлением и строгим <.",
};

const EN: typeof RU = {
  title: "Session traits",
  disclaimer:
    "Descriptive metrics for the current session (not an official osu! rating or a validated skill model). 0–100 indices are heuristic scales with fixed reference points; formulas are in each card's tooltip.",
  noData: "No notes yet to compute traits.",
  speed: "Speed",
  stamina: "Stamina",
  aim: "Aim",
  timing: "Timing precision",
  consistency: "Consistency",
  conditions: "Context & input",
  nps: "Average NPS",
  peak5: "Peak NPS (5 s)",
  jumpSpeed: "Jump speed p50 / p90",
  sustain: "Continuous density",
  denseShare: "Notes in dense stretches",
  drift: "σ drift (last third vs first)",
  aimMean: "Mean aim",
  edge: "Edge",
  misses: "Misses",
  sigma: "σ",
  mean: "Mean",
  p90Abs: "p90 |error|",
  lateEarly: "Late / early",
  hitRate: "Hit rate",
  sigmaSpread: "Block σ spread (CV)",
  ar: "AR (effective)",
  preempt: "Approach (preempt)",
  windows: "300 / 100 / 50 windows",
  length: "Duration",
  notesLabel: "notes",
  keys: "Clicks",
  keysRate: "presses/s",
  hold: "avg hold",
  keysUsed: "keys",
  noKeys: "no click data",
  segment: "Segment",
  notesCol: "Notes (hits/misses)",
  npsCol: "NPS",
  sigmaCol: "σ, ms",
  meanCol: "Mean, ms",
  aimCol: "Aim, R",
  blocksTitle: "By session segments",
  ms: "ms",
  sec: "s",
  speedHint:
    "Speed index = 50% × min(100, avg NPS / 10 × 100) + 50% × min(100, p90 jump speed / 2000 px/s × 100). Jump speed = jumpDist / (jumpTime/1000).",
  staminaHint:
    "A dense note has local 5 s NPS ≥ 70% of peak NPS. Index = 50% × min(100, continuous dense run / 30 s × 100) + 25% × min(100, dense note share / 0.6 × 100) + 25% × (100 − σ growth in last third if positive; 50 without data).",
  aimHint:
    "Index = clamp(1 − (0.6×mean aimR + 0.4×p90 aimR), 0, 1) × (0.5 + 0.5×hit rate) × 100. aimR = cursor distance from note centre in radii.",
  timingHint:
    "Index = clamp(1 − population σ / 50 window, 0, 1) × 100; requires ≥10 timed hits. Population σ uses divisor n; UR = 10σ.",
  consistencyHint:
    "Index = 50% hit rate + 50% block σ stability (1 − clamp(σ CV / 0.5, 0, 1)); falls back to hit rate when data is insufficient. CV = std of block σ / mean σ.",
  conditionsHint:
    "AR controls preempt (AR<5: 1200 + 120×(5−AR); AR≥5: 1200 − 150×(AR−5)); EZ/HR change AR, DT/HT do not change AR in map time. Stable windows: 80−6·OD, 140−8·OD, 200−10·OD, rounded, strict <.",
};

function pct(v: number): string {
  return `${Math.round(v * 100)}%`;
}

function fmtClock(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function fmtNum(v: number | null | undefined, digits = 1): string {
  if (v == null || !Number.isFinite(v)) return "—";
  return v.toFixed(digits);
}

function keyName(bit: number): string {
  if (bit === 1) return "K1";
  if (bit === 2) return "K2";
  if (bit === 4) return "K3";
  return "K4";
}

function TraitCard({
  title,
  index,
  hint,
  lines,
}: {
  title: string;
  index: number | null;
  hint: string;
  lines: string[];
}) {
  const has = index != null && Number.isFinite(index);
  const pctW = has ? Math.max(0, Math.min(100, index)) : 0;
  return (
    <div className="an-trait" title={hint}>
      <div className="an-trait__head">
        <span className="an-trait__title">{title}</span>
        <b className="an-trait__value">{has ? Math.round(index) : "—"}</b>
      </div>
      <div className="an-trait__bar">
        <i style={{ width: `${pctW}%` }} />
      </div>
      <div className="an-trait__lines">
        {lines.map((line, i) => (
          <span key={i}>{line}</span>
        ))}
      </div>
    </div>
  );
}

export function AnalyzerTraits({
  notes,
  summary,
  clicks,
  clicksSource,
  lang,
}: {
  notes: AnalyzerNote[];
  summary: AnalyzerSummary;
  clicks: ClickEvent[];
  clicksSource: string;
  lang: Lang;
}) {
  const T = dict(lang, RU, EN);
  const t = useMemo(
    () => computeTraits(notes, summary, clicks, clicksSource),
    [notes, summary, clicks, clicksSource],
  );

  if (t.notes === 0) {
    return <div className="an-empty">{T.noData}</div>;
  }

  const keysText = t.keys
    ? `${T.keys}: ${t.keys.presses} (${t.keys.rate.toFixed(1)} ${T.keysRate}) · ${T.hold} ${fmtNum(
        t.keys.avgHoldMs,
        0,
      )} ${T.ms} · ${T.keysUsed} ${t.keys.usedKeys.map(keyName).join(", ")}`
    : `${T.keys}: ${T.noKeys}`;

  return (
    <div className="an-traits">
      <div className="an-traits__head">
        <span className="an-traits__title">
          {T.title} <em>v{t.metricVersion}</em>
        </span>
        <span className="an-traits__src">
          {summary.source === "replay" ? "replay" : summary.source === "demo" ? "demo" : "live"} ·{" "}
          {summary.mapName || "—"}
        </span>
      </div>
      <p className="an-traits__note">{T.disclaimer}</p>

      <div className="an-trait-grid">
        <TraitCard
          title={T.speed}
          index={t.speedIndex}
          hint={T.speedHint}
          lines={[
            `${T.nps}: ${t.avgNps.toFixed(1)}`,
            `${T.peak5}: ${t.peakNps5s.toFixed(1)}`,
            `${T.jumpSpeed}: ${fmtNum(t.jumpP50, 0)} / ${fmtNum(t.jumpP90, 0)} px/s`,
          ]}
        />
        <TraitCard
          title={T.stamina}
          index={t.stamina.index}
          hint={T.staminaHint}
          lines={[
            `${T.sustain}: ${t.stamina.sustainSec.toFixed(1)} ${T.sec}`,
            `${T.denseShare}: ${pct(t.stamina.denseShare)}`,
            `${T.drift}: ${
              t.stamina.sigmaDriftPct != null
                ? `${signed(t.stamina.sigmaDriftPct, 1)}%`
                : "—"
            }`,
          ]}
        />
        <TraitCard
          title={T.aim}
          index={t.aim.index}
          hint={T.aimHint}
          lines={[
            `${T.aimMean}: ${t.aim.meanR.toFixed(2)}R · p90 ${t.aim.p90R.toFixed(2)}R`,
            `${T.edge}: ${pct(t.aim.edgeShare)} · ${T.misses}: ${pct(t.aim.missShare)}`,
          ]}
        />
        <TraitCard
          title={T.timing}
          index={t.timing.index}
          hint={T.timingHint}
          lines={[
            `${T.sigma}: ${t.timing.sigma.toFixed(1)} ${T.ms} · UR ${t.timing.ur.toFixed(0)}`,
            `${T.mean}: ${signed(t.timing.mean, 1)} ${T.ms} · ${T.p90Abs}: ${fmtNum(
              t.timing.p90Abs,
              1,
            )} ${T.ms}`,
            `${T.lateEarly}: ${pct(t.timing.lateShare)} / ${pct(t.timing.earlyShare)}`,
          ]}
        />
        <TraitCard
          title={T.consistency}
          index={t.consistency.index}
          hint={T.consistencyHint}
          lines={[
            `${T.hitRate}: ${pct(t.consistency.hitRate)} (${t.hits}/${t.notes})`,
            `${T.sigmaSpread}: ${fmtNum(t.consistency.sigmaCv, 2)}`,
          ]}
        />
        <TraitCard
          title={T.conditions}
          index={null}
          hint={T.conditionsHint}
          lines={[
            `${T.ar}: ${t.ar != null ? t.ar.toFixed(2) : "—"} · ${T.preempt}: ${t.approachMs.toFixed(0)} ${T.ms}`,
            `${T.windows}: ±${t.win300.toFixed(0)} / ±${t.win100.toFixed(0)} / ±${t.win50.toFixed(0)} ${T.ms}`,
            `${T.length}: ${fmtClock(t.spanSec * 1000)} · ${t.notes} ${T.notesLabel}`,
            keysText,
          ]}
        />
      </div>

      <div className="an-trait-blocks">
        <div className="an-trait-blocks__title">{T.blocksTitle}</div>
        <table className="an-table an-table--traits">
          <thead>
            <tr>
              <th>{T.segment}</th>
              <th>{T.notesCol}</th>
              <th>{T.npsCol}</th>
              <th>{T.sigmaCol}</th>
              <th>{T.meanCol}</th>
              <th>{T.aimCol}</th>
            </tr>
          </thead>
          <tbody>
            {t.blocks.map((b, i) => (
              <tr key={i}>
                <td>
                  {fmtClock(b.fromMs)} – {fmtClock(b.toMs)}
                </td>
                <td>
                  {b.notes} ({b.hits}/{b.misses})
                </td>
                <td>{b.nps.toFixed(1)}</td>
                <td>{fmtNum(b.sigma, 1)}</td>
                <td>{b.mean != null ? signed(b.mean, 1) : "—"}</td>
                <td>{fmtNum(b.aimMeanR, 2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default AnalyzerTraits;
