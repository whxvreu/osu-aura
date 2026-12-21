import { useMemo } from "react";
import { fmtInt } from "../format";
import type { OsuUserProfileData, OsuUserScore } from "../types";

interface UserProfileProps {
  data: OsuUserProfileData | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onBack?: () => void;
  onOpenUrl: (url: string) => void;
  /** Open the beatmap page (and its leaderboard) inside the island. */
  onOpenScore?: (score: OsuUserScore) => void;
}

function flag(code?: string | null): string {
  if (!code || code.length !== 2) return "";
  const up = code.toUpperCase();
  return String.fromCodePoint(
    0x1f1e6 + up.charCodeAt(0) - 65,
    0x1f1e6 + up.charCodeAt(1) - 65,
  );
}

function fmtAcc(v: number | null | undefined, fraction: boolean): string {
  if (v == null || !Number.isFinite(v)) return "—";
  const pct = fraction ? (v <= 1 ? v * 100 : v) : v;
  return `${pct.toFixed(2)}%`;
}

function fmtPlayTime(sec: number | null | undefined): string {
  if (sec == null || !Number.isFinite(sec) || sec <= 0) return "—";
  const hours = Math.floor(sec / 3600);
  if (hours >= 1000) return `${fmtInt(hours)} ч`;
  return `${hours} ч ${Math.floor((sec % 3600) / 60)} мин`;
}

function fmtRank(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v) || v <= 0) return "—";
  return `#${fmtInt(v)}`;
}

function fmtDate(v?: string | null): string {
  if (!v) return "";
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("ru-RU", { day: "2-digit", month: "short", year: "numeric" });
}

function rankClass(rank?: string | null): string {
  const r = (rank ?? "").toLowerCase();
  if (r === "ss" || r === "ssh") return "is-ss";
  if (r === "s" || r === "sh") return "is-s";
  if (r === "a") return "is-a";
  if (r === "b") return "is-b";
  if (r === "c") return "is-c";
  return "is-d";
}

function ScoreRow({
  s,
  onOpenUrl,
  onOpenScore,
}: {
  s: OsuUserScore;
  onOpenUrl: (url: string) => void;
  onOpenScore?: (score: OsuUserScore) => void;
}) {
  const rating =
    typeof s.difficultyRating === "number" ? `${s.difficultyRating.toFixed(2)}★` : "";
  const date = s.createdAt ? fmtDate(s.createdAt) : "";
  const weight =
    typeof s.weightPct === "number" ? `${s.weightPct.toFixed(0)}% вес` : "";
  const open = () => {
    if (s.beatmapsetId == null) return;
    if (onOpenScore) onOpenScore(s);
    else onOpenUrl(`https://osu.ppy.sh/beatmapsets/${s.beatmapsetId}`);
  };
  return (
    <button
      type="button"
      className="uprof__score"
      title="Открыть страницу карты и лидерборд"
      onClick={open}
    >
      <div className="uprof__score-cover">
        {s.cover ? <img src={s.cover} alt="" loading="lazy" draggable={false} /> : <span>♪</span>}
      </div>
      <div className={`uprof__score-rank ${rankClass(s.rank)}`}>{s.rank ?? "–"}</div>
      <div className="uprof__score-main">
        <div className="uprof__score-title" title={`${s.artist ?? ""} — ${s.title ?? ""}`}>
          {s.artist} — {s.title}
        </div>
        <div className="uprof__score-meta">
          <span className="mdiff">
            <b>{rating}</b>
            <span className="mdiff__name">{s.version}</span>
          </span>
          <span>{fmtAcc(s.accuracy, true)}</span>
          {s.mods && s.mods !== "NM" && <span className="uprof__mods">{s.mods}</span>}
          {s.combo != null && <span>{fmtInt(s.combo)}x</span>}
          {date && <span>{date}</span>}
        </div>
      </div>
      <div className="uprof__score-side">
        <div className="uprof__score-pp">
          {s.pp != null && Number.isFinite(s.pp) ? s.pp.toFixed(1) : "—"}
          <span>pp</span>
        </div>
        {weight && <div className="uprof__score-weight">{weight}</div>}
      </div>
    </button>
  );
}

export function UserProfile({
  data,
  loading,
  error,
  onRetry,
  onBack,
  onOpenUrl,
  onOpenScore,
}: UserProfileProps) {
  const p = data?.profile ?? null;
  const letter = useMemo(() => (p?.username ?? "?").slice(0, 1).toUpperCase(), [p]);
  const grades = p?.gradeCounts ?? null;

  if (loading) {
    return (
      <div className="imaps__state">
        <svg
          className="imaps__spin"
          width="26"
          height="26"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path d="M12 3a9 9 0 1 0 9 9" />
        </svg>
        <div className="imaps__state-sub">Загружаем профиль…</div>
      </div>
    );
  }
  if (error) {
    return (
      <div className="imaps__state">
        <div className="imaps__state-title">Не удалось загрузить профиль</div>
        <div className="imaps__state-sub">{error}</div>
        <button type="button" className="imaps__primary" onClick={onRetry}>
          Повторить
        </button>
      </div>
    );
  }
  if (!data || !p) {
    return (
      <div className="imaps__state">
        <div className="imaps__state-sub">Профиль не найден.</div>
      </div>
    );
  }

  const levelPct =
    typeof p.levelProgress === "number" && Number.isFinite(p.levelProgress)
      ? Math.max(0, Math.min(100, p.levelProgress))
      : null;
  const joined = fmtDate(p.joinDate);

  return (
    <div className="uprof">
      <div className="uprof__head">
        <div className="uprof__avatar">
          {p.avatarUrl ? (
            <img src={p.avatarUrl} alt="" draggable={false} />
          ) : (
            <span>{letter}</span>
          )}
        </div>
        <div className="uprof__who">
          <div className="uprof__name">
            <span className="uprof__flag">{flag(p.countryCode)}</span>
            <span className="uprof__nick">{p.username}</span>
            {p.isSupporter && <span className="uprof__badge is-supporter">supporter</span>}
            {!p.isActive && <span className="uprof__badge">не в сети</span>}
          </div>
          <div className="uprof__sub">
            {p.countryCode ? `${p.countryCode} · ` : ""}
            {p.countryRank != null ? `#${fmtInt(p.countryRank)} в стране · ` : ""}
            {joined ? `с ${joined}` : `id ${p.id}`}
          </div>
          <div className="uprof__chips">
            <span className="uprof__chip is-pp">
              {p.pp != null && Number.isFinite(p.pp) ? p.pp.toFixed(0) : "—"} pp
            </span>
            <span className="uprof__chip">#{p.globalRank != null ? fmtInt(p.globalRank) : "—"} global</span>
            <span className="uprof__chip">lvl {p.level ?? "—"}</span>
          </div>
        </div>
        <div className="uprof__actions">
          {onBack && (
            <button type="button" className="imaps__ghost" onClick={onBack}>
              ← Назад
            </button>
          )}
          <button
            type="button"
            className="imaps__ghost"
            onClick={() => onOpenUrl(`https://osu.ppy.sh/users/${p.id}`)}
          >
            Профиль на osu.ppy.sh
          </button>
        </div>
      </div>

      <div className="uprof__stats">
        <div className="uprof__stat is-highlight">
          <span>PP</span>
          <b>{p.pp != null && Number.isFinite(p.pp) ? p.pp.toFixed(0) : "—"}</b>
        </div>
        <div className="uprof__stat">
          <span>Глобальный ранг</span>
          <b>{fmtRank(p.globalRank)}</b>
        </div>
        <div className="uprof__stat">
          <span>Ранг в стране</span>
          <b>{fmtRank(p.countryRank)}</b>
        </div>
        <div className="uprof__stat">
          <span>Точность</span>
          <b>{fmtAcc(p.accuracy, false)}</b>
        </div>
        <div className="uprof__stat">
          <span>Уровень</span>
          <b>{p.level ?? "—"}</b>
          {levelPct != null && (
            <i className="uprof__levelbar">
              <i style={{ width: `${levelPct}%` }} />
            </i>
          )}
        </div>
        <div className="uprof__stat">
          <span>Сыграно карт</span>
          <b>{p.playCount != null ? fmtInt(p.playCount) : "—"}</b>
        </div>
        <div className="uprof__stat">
          <span>Время в игре</span>
          <b>{fmtPlayTime(p.playTime)}</b>
        </div>
        <div className="uprof__stat">
          <span>Макс. комбо</span>
          <b>{p.maximumCombo != null ? `${fmtInt(p.maximumCombo)}x` : "—"}</b>
        </div>
        <div className="uprof__stat">
          <span>Всего хитов</span>
          <b>{p.totalHits != null ? fmtInt(p.totalHits) : "—"}</b>
        </div>
        <div className="uprof__stat">
          <span>Ranked score</span>
          <b>{p.rankedScore != null ? fmtInt(p.rankedScore) : "—"}</b>
        </div>
      </div>

      {grades && (
        <div className="uprof__grades">
          <span className="uprof__grade is-ss">SS <b>{fmtInt((grades.ss ?? 0) + (grades.ssh ?? 0))}</b></span>
          <span className="uprof__grade is-s">S <b>{fmtInt((grades.s ?? 0) + (grades.sh ?? 0))}</b></span>
          <span className="uprof__grade is-a">A <b>{fmtInt(grades.a ?? 0)}</b></span>
          {p.replaysWatched != null && p.replaysWatched > 0 && (
            <span className="uprof__grade-note">реплеев просмотрено: {fmtInt(p.replaysWatched)}</span>
          )}
        </div>
      )}

      <div className="uprof__section-title">Лучшие скоры</div>
      <div className="uprof__scores">
        {data.topScores.length === 0 ? (
          <div className="uprof__empty">
            {data.scoresError
              ? `Не удалось загрузить скоры: ${data.scoresError}`
              : "Нет доступных скоров."}
          </div>
        ) : (
          data.topScores.map((s, i) => (
            <ScoreRow
              key={`${s.beatmapId ?? i}-${i}`}
              s={s}
              onOpenUrl={onOpenUrl}
              onOpenScore={onOpenScore}
            />
          ))
        )}
      </div>
    </div>
  );
}
