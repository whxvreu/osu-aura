import { memo, type CSSProperties } from "react";
import { useShallow } from "zustand/react/shallow";
import { clamp, fmtInt, fmtPp, fmtScore, fmtTime } from "../format";
import { dict, useLang } from "../i18n";
import { useApp } from "../store";
import type { Palette } from "../types";
import { adviceHeadline, signed } from "../analyzerText";

const RU = {
  waitingHits: "ожидание хитов",
  noNotes: "нет нот",
  noHits: "нет хитов",
  noMap: "Нет карты",
};
const EN: typeof RU = {
  waitingHits: "waiting for hits",
  noNotes: "no notes",
  noHits: "no hits",
  noMap: "No map",
};

/** Shared blurred beatmap-art backdrop layered under a palette tint. */
function useArtStyle(): CSSProperties {
  const key = useApp((s) => s.snapshot.map?.key ?? null);
  const bgData = useApp((s) => (key ? s.media[key]?.bgData ?? null : null));
  const style: CSSProperties = {};
  if (bgData) {
    (style as Record<string, string>)["--art"] = `url("${bgData}")`;
  }
  return style;
}

function artClass(extra: string, hasArt: boolean) {
  return ["card", hasArt ? "card--art" : "card--plain", extra].filter(Boolean).join(" ");
}

function useArt(): { style: CSSProperties; has: boolean } {
  const key = useApp((s) => s.snapshot.map?.key ?? null);
  const has = useApp((s) => Boolean(key && s.media[key]?.bgData));
  return { style: useArtStyle(), has };
}

function AccuracyWidgetImpl() {
  const T = dict(useLang(), RU, EN);
  const { accuracy, n300, n100, n50, miss } = useApp(
    useShallow((s) => {
      const gp = s.snapshot.gameplay;
      const h = gp.hits;
      return {
        accuracy: gp.accuracy,
        n300: h.n300,
        n100: h.n100,
        n50: h.n50,
        miss: h.miss,
      };
    }),
  );
  const { style, has } = useArt();
  const hits = { n300, n100, n50, miss };
  const total = n300 + n100 + n50 + miss;
  const acc = total > 0 ? clamp(accuracy, 0, 100) : 0;
  const accText = total > 0 ? accuracy.toFixed(2) : "100.00";
  const r = 66;
  const c = 2 * Math.PI * r;
  const dash = c * (acc / 100);
  return (
    <div className={artClass("w-accuracy", has)} style={style}>
      <svg className="ring" viewBox="0 0 148 148" aria-hidden="true">
        <circle className="ring__track" cx="74" cy="74" r={r} />
        <circle
          className="ring__fill"
          cx="74"
          cy="74"
          r={r}
          strokeDasharray={`${dash} ${c - dash}`}
          transform="rotate(-90 74 74)"
        />
      </svg>
      <div className="w-center">
        <div className={`w-acc-value ${accText.length >= 6 ? "is-tight" : ""}`}>
          {accText}
          <span className="w-unit">%</span>
        </div>
        <div className="w-acc-label">Accuracy</div>
        <div className="w-acc-sub">
          {total > 0
            ? `${fmtInt(hits.n300)} · ${fmtInt(hits.n100)} · ${fmtInt(hits.n50)} · ${fmtInt(hits.miss)}`
            : T.waitingHits}
        </div>
      </div>
    </div>
  );
}

const GRADE_TONE: Record<string, string> = {
  SS: "grade--ss",
  S: "grade--s",
  A: "grade--a",
  B: "grade--b",
  C: "grade--c",
  D: "grade--d",
};

function GradeWidgetImpl() {
  const T = dict(useLang(), RU, EN);
  const { grade, acc, total } = useApp(
    useShallow((s) => {
      const gp = s.snapshot.gameplay;
      const h = gp.hits;
      return {
        grade: gp.grade,
        acc: gp.accuracy,
        total: h.n300 + h.n100 + h.n50 + h.miss,
      };
    }),
  );
  const { style, has } = useArt();
  const g = total > 0 && grade && grade !== "-" ? grade : "–";
  return (
    <div className={artClass("w-grade", has)} style={style}>
      <div className="w-head">
        <span className="w-label">Grade</span>
        <span className="w-dot w-dot--gold" />
      </div>
      <div className="w-center">
        <div className={`w-grade-letter ${GRADE_TONE[g] ?? "grade--none"}`}>{g}</div>
        <div className="w-acc-sub">
          {total > 0 ? `${acc.toFixed(2)}% acc` : T.noNotes}
        </div>
      </div>
      <div className="w-grade-glow" aria-hidden="true" />
    </div>
  );
}

function ComboBoxWidgetImpl() {
  const combo = useApp((s) => s.snapshot.gameplay.combo);
  const maxCombo = useApp((s) => s.snapshot.gameplay.maxCombo);
  const mapMax = useApp((s) => s.snapshot.map?.maxCombo ?? 0);
  const { style, has } = useArt();
  const pct = mapMax > 0 ? clamp((combo / mapMax) * 100, 0, 100) : 0;
  return (
    <div className={artClass("w-combo", has)} style={style}>
      <div className="w-head">
        <span className="w-label">Combo</span>
        <span className="w-dot w-dot--accent2" />
      </div>
      <div className="w-center">
        <div className="w-combo-value">
          {fmtInt(combo)}
          <span className="w-combo-x">x</span>
        </div>
        <div className="w-acc-sub">
          max {fmtInt(maxCombo)}x{mapMax > 0 ? ` / ${fmtInt(mapMax)}x` : ""}
        </div>
      </div>
      <div className="w-mini-bar">
        <div className="w-mini-bar__fill" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function MapPpWidgetImpl() {
  const { pp, stars, modsStr } = useApp(
    useShallow((s) => ({
      pp: s.snapshot.map?.previewPp ?? 0,
      stars: s.snapshot.map?.stars ?? 0,
      modsStr: s.snapshot.map?.modsStr ?? "",
    })),
  );
  const { style, has } = useArt();
  const mods = modsStr && modsStr !== "NM" ? modsStr : "NM";
  return (
    <div className={artClass("w-mappp", has)} style={style}>
      <div className="w-head">
        <span className="w-label">Map PP</span>
        <span className="w-dot w-dot--gold" />
      </div>
      <div className="w-mappp-row">
        <div className="w-mappp-value">
          {pp > 0 ? pp.toFixed(1) : "—"}
          <span className="w-unit">pp</span>
        </div>
        <div className="w-mappp-chips">
          <span className="w-chip">{mods}</span>
          <span className="w-chip">{stars > 0 ? `${stars.toFixed(2)}★` : "—"}</span>
        </div>
      </div>
      <div className="w-mappp-foot">SS · full combo</div>
    </div>
  );
}

function LivePpWidgetImpl() {
  const live = useApp((s) => s.snapshot.gameplay.pp?.live ?? 0);
  return (
    <div className={artClass("w-livepp-compact", false)}>
      <span className="w-livepp-compact__label">
        <i className="w-livepp-compact__dot" />
        Live PP
      </span>
      <span className="w-livepp-compact__value">
        {fmtPp(live)}
        <em>pp</em>
      </span>
    </div>
  );
}

function ScoreWidgetImpl() {
  const { score, accuracy, combo, grade, total } = useApp(
    useShallow((s) => {
      const gp = s.snapshot.gameplay;
      const h = gp.hits;
      return {
        score: gp.score,
        accuracy: gp.accuracy,
        combo: gp.combo,
        grade: gp.grade,
        total: h.n300 + h.n100 + h.n50 + h.miss,
      };
    }),
  );
  const { style, has } = useArt();
  return (
    <div className={artClass("w-score", has)} style={style}>
      <div className="w-head">
        <span className="w-label">Score</span>
        <span className="w-dot w-dot--accent" />
      </div>
      <div className="w-score-value">{fmtScore(score)}</div>
      <div className="w-score-foot">
        <span className="w-chip">{accuracy.toFixed(2)}% acc</span>
        <span className="w-chip">{fmtInt(combo)}x combo</span>
        <span className="w-chip">{total > 0 ? `grade ${grade}` : "grade –"}</span>
      </div>
    </div>
  );
}

const ERROR_RANGE = 60; // ms shown on each side of the centre line

function errorColor(err: number): string {
  if (err < -10) return "#5AC8FA";
  if (err > 10) return "#FF453A";
  return "#32D74B";
}

function HitErrorWidgetImpl() {
  const T = dict(useLang(), RU, EN);
  // Join into a value-equal key so the widget only re-renders when the
  // hit-error window actually changes, not on every gameplay tick.
  const errorsKey = useApp((s) => s.snapshot.gameplay.hitErrors.slice(-40).join(","));
  const ur = useApp((s) => s.snapshot.gameplay.ur);
  const { style, has } = useArt();
  const recent = errorsKey ? errorsKey.split(",").map(Number) : [];
  const early = recent.filter((e) => e < 0).length;
  const late = recent.filter((e) => e > 0).length;
  const mean =
    recent.length > 0 ? recent.reduce((a, b) => a + b, 0) / recent.length : 0;
  return (
    <div className={artClass("w-hiterror", has)} style={style}>
      <div className="w-head">
        <span className="w-label">Hit Error · UR</span>
        <span className="w-hiterror-ur">
          {ur > 0 ? ur.toFixed(1) : "—"}
          <span className="w-unit">ms</span>
        </span>
      </div>
      <div className="w-plot">
        <div className="w-plot__grid" aria-hidden="true">
          <span />
          <span />
          <span />
          <span />
          <span />
        </div>
        <div className="w-plot__axis" aria-hidden="true" />
        {mean !== 0 && (
          <div
            className="w-plot__mean"
            style={{ left: `${50 + clamp(mean / ERROR_RANGE, -1, 1) * 50}%` }}
            aria-hidden="true"
          />
        )}
        {recent.map((e, i) => {
          const x = 50 + clamp(e / ERROR_RANGE, -1, 1) * 50;
          const age = (i + 1) / recent.length;
          const h = 34 + ((i * 37) % 46);
          return (
            <div
              key={i}
              className="w-plot__tick"
              style={{
                left: `${x}%`,
                height: `${Math.min(84, h + 10)}%`,
                background: errorColor(e),
                opacity: 0.25 + age * 0.7,
              }}
            />
          );
        })}
        {recent.length === 0 && <div className="w-plot__empty">{T.noHits}</div>}
        <span className="w-plot__edge w-plot__edge--l">−60</span>
        <span className="w-plot__edge w-plot__edge--r">+60</span>
      </div>
      <div className="w-plot-foot">
        <span className="is-early">EARLY {early}</span>
        <span className="is-late">LATE {late}</span>
        <span className="is-mean">avg {mean >= 0 ? "+" : ""}{mean.toFixed(1)}ms</span>
      </div>
    </div>
  );
}

const ANALYZER_RU = {
  notes: (n: number) => `${n} нот`,
  idle: "ожидание",
  waiting: "Жду попадания…",
};
const ANALYZER_EN: typeof ANALYZER_RU = {
  notes: (n: number) => `${n} notes`,
  idle: "idle",
  waiting: "Waiting for hits…",
};

function timingTone(ms: number | null | undefined): string {
  if (ms == null) return "is-miss";
  if (Math.abs(ms) <= 8) return "is-great";
  return ms > 0 ? "is-late" : "is-early";
}

function noteTone(n: { verdict: string }): string {
  if (n.verdict === "miss") return "is-miss";
  if (n.verdict === "300") return "is-great";
  if (n.verdict === "100") return "is-ok";
  return "is-meh";
}

function AnalyzerWidgetImpl() {
  const lang = useLang();
  const T = dict(lang, ANALYZER_RU, ANALYZER_EN);
  const a = useApp((s) => s.snapshot.analyzer);
  const { style, has } = useArt();
  const last = a.last;
  const timing = last?.timingMs ?? null;
  return (
    <div className={artClass("w-analyzer", has)} style={style}>
      <div className="w-head">
        <span className="w-label">Analyzer</span>
        <span className="w-an__count">{a.active ? T.notes(a.notes) : T.idle}</span>
      </div>
      {!last ? (
        <div className="w-an__empty">{T.waiting}</div>
      ) : (
        <>
          <div className="w-an__last">
            <div className="w-an__values">
              <span className={`w-an__timing ${last.verdict === "miss" ? "is-miss" : timingTone(timing)}`}>
                {last.verdict === "miss" ? "MISS" : `${signed(timing ?? 0, 1)} ms`}
              </span>
              <span className="w-an__aim">
                {last.aimR != null ? `${last.aimR.toFixed(2)}R` : "—"}
              </span>
            </div>
            <div className="w-an__meter" aria-hidden="true">
              <span className="w-an__zone" />
              <span className="w-an__axis" />
              {timing != null && (
                <span
                  className={`w-an__dot ${timingTone(timing)}`}
                  style={{ left: `${50 + clamp(timing / 60, -1, 1) * 50}%` }}
                />
              )}
            </div>
            <div className="w-an__aimbar" aria-hidden="true">
              <span
                className={`w-an__aimfill ${
                  (last.aimR ?? 0) > 0.85
                    ? "is-bad"
                    : (last.aimR ?? 0) > 0.55
                      ? "is-warn"
                      : "is-good"
                }`}
                style={{ width: `${clamp((last.aimR ?? 0) / 1.2, 0, 1) * 100}%` }}
              />
            </div>
          </div>
          <div className="w-an__strip" aria-hidden="true">
            {a.recent.map((n, i) => (
              <span
                key={i}
                className={`w-an__pip ${last && i === a.recent.length - 1 ? "is-current " : ""}${noteTone(n)} ${
                  n.reason === "edge" ? "is-edge" : ""
                }`}
                style={{ height: `${34 + Math.min(60, (n.aimR ?? 0.15) * 50)}%` }}
              />
            ))}
          </div>
          <div className="w-an__foot">
            <span>
              <i>σ</i> {a.timingSigma.toFixed(1)} ms
            </span>
            <span>
              <i>UR</i> {a.ur.toFixed(0)}
            </span>
            <span>
              <i>aim</i> {a.aimMeanR.toFixed(2)}R
            </span>
          </div>
          <div className={`w-an__advice is-${a.advice.code}`}>
            {adviceHeadline(a.advice, lang)}
          </div>
        </>
      )}
    </div>
  );
}

function hpTone(hp: number): string {
  if (hp > 0.55) return "hp--good";
  if (hp > 0.3) return "hp--warn";
  return "hp--danger";
}

function PlayerHpWidgetImpl() {
  const playerName = useApp((s) => s.snapshot.player.name);
  const avatar = useApp((s) => s.avatar);
  const hp = useApp((s) => s.snapshot.gameplay.hp);
  const active = useApp((s) => s.snapshot.gameplay.active);
  const { style, has } = useArt();
  const value = active ? clamp(hp, 0, 1) : 0;
  const name = playerName?.trim() || "player";
  const initial = name.slice(0, 1).toUpperCase();
  return (
    <div className={artClass("w-playerhp", has)} style={style}>
      <div className="w-head">
        <span className="w-label">Player HP</span>
        <span className="w-php-pct">{Math.round(value * 100)}%</span>
      </div>
      <div className="w-php-row">
        <div className="w-avatar">
          {avatar ? (
            <img src={avatar} alt="" draggable={false} />
          ) : (
            <span className="w-avatar__mono">{initial}</span>
          )}
        </div>
        <div className="w-php-main">
          <div className="w-php-name" title={name}>
            {name}
          </div>
          <div className={`w-hpbar ${hpTone(value)}`}>
            <div
              className="w-hpbar__fill"
              style={{ width: `${value * 100}%` }}
            />
            <div className="w-hpbar__shine" style={{ left: `${value * 100}%` }} />
          </div>
          <div className="w-php-foot">
            <span>{active ? "playing" : "idle"}</span>
            <span>{Math.round(value * 1000)} / 1000 HP</span>
          </div>
        </div>
      </div>
    </div>
  );
}

const HIT_COLORS = ["hit--300", "hit--100", "hit--50", "hit--miss"];

function MapProgressWidgetImpl() {
  const T = dict(useLang(), RU, EN);
  const {
    progress: rawProgress,
    timeMs,
    n300,
    n100,
    n50,
    miss,
    grade,
    hasMap,
    title,
    artist,
    creator,
    version,
    modsStr,
    stars,
    bpm,
    lengthMs,
  } = useApp(
    useShallow((s) => {
      const m = s.snapshot.map;
      const gp = s.snapshot.gameplay;
      const h = gp.hits;
      return {
        progress: gp.progress,
        timeMs: gp.timeMs,
        n300: h.n300,
        n100: h.n100,
        n50: h.n50,
        miss: h.miss,
        grade: gp.grade,
        hasMap: Boolean(m),
        title: m?.title ?? "",
        artist: m?.artist ?? "",
        creator: m?.creator ?? "",
        version: m?.version ?? "",
        modsStr: m?.modsStr ?? "",
        stars: m?.stars ?? 0,
        bpm: m?.bpm ?? 0,
        lengthMs: m?.lengthMs ?? 0,
      };
    }),
  );
  const { style, has } = useArt();
  const progress = clamp(rawProgress, 0, 1);
  const totalMs = lengthMs;
  const elapsed = clamp(timeMs, 0, totalMs || timeMs);
  const h = { n300, n100, n50, miss };
  const mods = modsStr && modsStr !== "NM" ? modsStr : null;
  const hits: Array<[string, number]> = [
    ["300", h.n300],
    ["100", h.n100],
    ["50", h.n50],
    ["miss", h.miss],
  ];
  let segStart = 0;
  const segs = [h.n300, h.n100, h.n50, h.miss].map((v, i) => {
    const total = Math.max(1, h.n300 + h.n100 + h.n50 + h.miss);
    const w = (v / total) * 100;
    const seg = { i, left: segStart, width: w };
    segStart += w;
    return seg;
  });
  return (
    <div className={artClass("w-progress", has)} style={style}>
      <div className="w-progress__top">
        <div className="w-progress__titles">
          <div className="w-progress__title">
            {title.trim() || T.noMap}
          </div>
          <div className="w-progress__artist">
            {hasMap ? `${artist} · ${creator} // ${version}` : "osu!standard"}
          </div>
        </div>
        <div className="w-progress__meta">
          {mods && <span className="w-pill">{mods}</span>}
          {hasMap && stars > 0 && (
            <span className="w-pill w-pill--gold">{stars.toFixed(2)}★</span>
          )}
          {hasMap && bpm > 0 && (
            <span className="w-pill">{Math.round(bpm)} BPM</span>
          )}
        </div>
      </div>
      <div className="w-progress__bar">
        <div className="w-progress__fill" style={{ width: `${progress * 100}%` }}>
          <div className="w-progress__knob" />
        </div>
        {n300 + n100 + n50 + miss > 0 && (
          <div className="w-progress__segs" aria-hidden="true">
            {segs.map((s) => (
              <span
                key={s.i}
                className={`w-progress__seg ${HIT_COLORS[s.i]}`}
                style={{ left: `${s.left}%`, width: `${s.width}%` }}
              />
            ))}
          </div>
        )}
      </div>
      <div className="w-progress__bottom">
        <div className="w-progress__times">
          <b>{fmtTime(elapsed)}</b>
          <span>/ {fmtTime(totalMs || elapsed)}</span>
        </div>
        <div className="w-progress__hits">
          {hits.map(([label, v], i) => (
            <span key={label} className={`w-hit ${HIT_COLORS[i]}`}>
              <i>{label}</i>
              <b>{fmtInt(v)}</b>
            </span>
          ))}
        </div>
        <div className={`w-progress__grade ${GRADE_TONE[grade] ?? "grade--none"}`}>
          {grade && grade !== "-" ? grade : "–"}
        </div>
      </div>
    </div>
  );
}

export const AccuracyWidget = memo(AccuracyWidgetImpl);
export const GradeWidget = memo(GradeWidgetImpl);
export const ComboBoxWidget = memo(ComboBoxWidgetImpl);
export const MapPpWidget = memo(MapPpWidgetImpl);
export const LivePpWidget = memo(LivePpWidgetImpl);
export const ScoreWidget = memo(ScoreWidgetImpl);
export const HitErrorWidget = memo(HitErrorWidgetImpl);
export const AnalyzerWidget = memo(AnalyzerWidgetImpl);
export const PlayerHpWidget = memo(PlayerHpWidgetImpl);
export const MapProgressWidget = memo(MapProgressWidgetImpl);

/** Palette object is passed to CSS by App; exported for tests/typing. */
export const WIDGET_TONES = (p: Palette) => ({
  "--accent": p.accent,
  "--accent2": p.accent2,
  "--tint": p.tint,
  "--ink": p.ink,
  "--bg-avg": p.bgAvg,
}) as CSSProperties;
