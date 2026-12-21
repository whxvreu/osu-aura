import type { CSSProperties } from "react";
import { clamp, fmtInt, fmtPp, fmtScore, fmtTime } from "../format";
import { dict, useLang } from "../i18n";
import { useApp } from "../store";
import type { Palette } from "../types";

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

export function AccuracyWidget() {
  const T = dict(useLang(), RU, EN);
  const gp = useApp((s) => s.snapshot.gameplay);
  const { style, has } = useArt();
  const hits = gp.hits;
  const total = hits.n300 + hits.n100 + hits.n50 + hits.miss;
  const acc = total > 0 ? clamp(gp.accuracy, 0, 100) : 0;
  const accText = total > 0 ? gp.accuracy.toFixed(2) : "100.00";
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

export function GradeWidget() {
  const T = dict(useLang(), RU, EN);
  const grade = useApp((s) => s.snapshot.gameplay.grade);
  const acc = useApp((s) => s.snapshot.gameplay.accuracy);
  const total = useApp((s) => {
    const h = s.snapshot.gameplay.hits;
    return h.n300 + h.n100 + h.n50 + h.miss;
  });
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

export function ComboBoxWidget() {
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

export function MapPpWidget() {
  const map = useApp((s) => s.snapshot.map);
  const { style, has } = useArt();
  const pp = map?.previewPp ?? 0;
  const stars = map?.stars ?? 0;
  const mods = map && map.modsStr && map.modsStr !== "NM" ? map.modsStr : "NM";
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

export function LivePpWidget() {
  const pp = useApp((s) => s.snapshot.gameplay.pp);
  return (
    <div className={artClass("w-livepp-compact", false)}>
      <span className="w-livepp-compact__label">
        <i className="w-livepp-compact__dot" />
        Live PP
      </span>
      <span className="w-livepp-compact__value">
        {fmtPp(pp?.live)}
        <em>pp</em>
      </span>
    </div>
  );
}

export function ScoreWidget() {
  const gp = useApp((s) => s.snapshot.gameplay);
  const { style, has } = useArt();
  const total = gp.hits.n300 + gp.hits.n100 + gp.hits.n50 + gp.hits.miss;
  return (
    <div className={artClass("w-score", has)} style={style}>
      <div className="w-head">
        <span className="w-label">Score</span>
        <span className="w-dot w-dot--accent" />
      </div>
      <div className="w-score-value">{fmtScore(gp.score)}</div>
      <div className="w-score-foot">
        <span className="w-chip">{gp.accuracy.toFixed(2)}% acc</span>
        <span className="w-chip">{fmtInt(gp.combo)}x combo</span>
        <span className="w-chip">{total > 0 ? `grade ${gp.grade}` : "grade –"}</span>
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

export function HitErrorWidget() {
  const T = dict(useLang(), RU, EN);
  const errors = useApp((s) => s.snapshot.gameplay.hitErrors);
  const ur = useApp((s) => s.snapshot.gameplay.ur);
  const { style, has } = useArt();
  const recent = errors.slice(-40);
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

function hpTone(hp: number): string {
  if (hp > 0.55) return "hp--good";
  if (hp > 0.3) return "hp--warn";
  return "hp--danger";
}

export function PlayerHpWidget() {
  const player = useApp((s) => s.snapshot.player);
  const hp = useApp((s) => s.snapshot.gameplay.hp);
  const active = useApp((s) => s.snapshot.gameplay.active);
  const { style, has } = useArt();
  const value = active ? clamp(hp, 0, 1) : 0;
  const name = player.name?.trim() || "player";
  const initial = name.slice(0, 1).toUpperCase();
  return (
    <div className={artClass("w-playerhp", has)} style={style}>
      <div className="w-head">
        <span className="w-label">Player HP</span>
        <span className="w-php-pct">{Math.round(value * 100)}%</span>
      </div>
      <div className="w-php-row">
        <div className="w-avatar">
          {player.avatar ? (
            <img src={player.avatar} alt="" draggable={false} />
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

export function MapProgressWidget() {
  const T = dict(useLang(), RU, EN);
  const map = useApp((s) => s.snapshot.map);
  const gp = useApp((s) => s.snapshot.gameplay);
  const { style, has } = useArt();
  const progress = clamp(gp.progress, 0, 1);
  const totalMs = map?.lengthMs ?? 0;
  const elapsed = clamp(gp.timeMs, 0, totalMs || gp.timeMs);
  const h = gp.hits;
  const mods = map && map.modsStr && map.modsStr !== "NM" ? map.modsStr : null;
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
            {map?.title?.trim() || T.noMap}
          </div>
          <div className="w-progress__artist">
            {map ? `${map.artist} · ${map.creator} // ${map.version}` : "osu!standard"}
          </div>
        </div>
        <div className="w-progress__meta">
          {mods && <span className="w-pill">{mods}</span>}
          {map && map.stars > 0 && (
            <span className="w-pill w-pill--gold">{map.stars.toFixed(2)}★</span>
          )}
          {map && map.bpm > 0 && (
            <span className="w-pill">{Math.round(map.bpm)} BPM</span>
          )}
        </div>
      </div>
      <div className="w-progress__bar">
        <div className="w-progress__fill" style={{ width: `${progress * 100}%` }}>
          <div className="w-progress__knob" />
        </div>
        {gp.hits.n300 + gp.hits.n100 + gp.hits.n50 + gp.hits.miss > 0 && (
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
        <div className={`w-progress__grade ${GRADE_TONE[gp.grade] ?? "grade--none"}`}>
          {gp.grade && gp.grade !== "-" ? gp.grade : "–"}
        </div>
      </div>
    </div>
  );
}

/** Palette object is passed to CSS by App; exported for tests/typing. */
export const WIDGET_TONES = (p: Palette) => ({
  "--accent": p.accent,
  "--accent2": p.accent2,
  "--tint": p.tint,
  "--ink": p.ink,
  "--bg-avg": p.bgAvg,
}) as CSSProperties;
