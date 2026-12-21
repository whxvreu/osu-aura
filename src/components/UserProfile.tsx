import { useMemo } from "react";
import { fmtInt } from "../format";
import { dict, useLang } from "../i18n";
import type { OsuUserProfileData, OsuUserScore } from "../types";

const RU = {
  loading: "Загружаем профиль…",
  loadError: "Не удалось загрузить профиль",
  retry: "Повторить",
  notFound: "Профиль не найден.",
  back: "← Назад",
  osuProfile: "Профиль на osu.ppy.sh",
  supporter: "supporter",
  offline: "не в сети",
  pp: "PP",
  globalRank: "Глобальный ранг",
  countryRank: "Ранг в стране",
  accuracy: "Точность",
  level: "Уровень",
  playCount: "Сыграно карт",
  playTime: "Время в игре",
  maxCombo: "Макс. комбо",
  totalHits: "Всего хитов",
  rankedScore: "Ranked score",
  replaysWatched: (n: string) => `реплеев просмотрено: ${n}`,
  topScores: "Лучшие скоры",
  scoresFailed: (e: string) => `Не удалось загрузить скоры: ${e}`,
  noScores: "Нет доступных скоров.",
  weight: (p: string) => `${p}% вес`,
  openMap: "Открыть страницу карты и лидерборд",
  inCountry: "в стране",
  since: "с",
  global: "global",
  lvl: "lvl",
  playMin: "мин",
  playHr: "ч",
  openProfileByScore: "Открыть профиль игрока",
  writeMessage: "Написать",
};
const EN: typeof RU = {
  loading: "Loading profile…",
  loadError: "Failed to load profile",
  retry: "Retry",
  notFound: "Profile not found.",
  back: "← Back",
  osuProfile: "Profile on osu.ppy.sh",
  supporter: "supporter",
  offline: "offline",
  pp: "PP",
  globalRank: "Global rank",
  countryRank: "Country rank",
  accuracy: "Accuracy",
  level: "Level",
  playCount: "Play count",
  playTime: "Play time",
  maxCombo: "Max combo",
  totalHits: "Total hits",
  rankedScore: "Ranked score",
  replaysWatched: (n: string) => `replays watched: ${n}`,
  topScores: "Best scores",
  scoresFailed: (e: string) => `Failed to load scores: ${e}`,
  noScores: "No scores available.",
  weight: (p: string) => `${p}% weight`,
  openMap: "Open beatmap page and leaderboard",
  inCountry: "in country",
  since: "since",
  global: "global",
  lvl: "lvl",
  playMin: "min",
  playHr: "h",
  openProfileByScore: "Open beatmap page",
  writeMessage: "Message",
};

interface UserProfileProps {
  data: OsuUserProfileData | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onBack?: () => void;
  onOpenUrl: (url: string) => void;
  /** Open the beatmap page (and its leaderboard) inside the island. */
  onOpenScore?: (score: OsuUserScore) => void;
  /** Open the chat and write a PM to this player (hidden for the own profile). */
  onWriteMessage?: (user: { id: number; username: string }) => void;
  isOwn?: boolean;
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

function fmtPlayTime(sec: number | null | undefined, T: typeof RU): string {
  if (sec == null || !Number.isFinite(sec) || sec <= 0) return "—";
  const hours = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  if (hours >= 1000) return `${fmtInt(hours)} ${T.playHr}`;
  return `${hours} ${T.playHr} ${mins} ${T.playMin}`;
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
  T,
}: {
  s: OsuUserScore;
  onOpenUrl: (url: string) => void;
  onOpenScore?: (score: OsuUserScore) => void;
  T: typeof RU;
}) {
  const rating =
    typeof s.difficultyRating === "number" ? `${s.difficultyRating.toFixed(2)}★` : "";
  const date = s.createdAt ? fmtDate(s.createdAt) : "";
  const weight =
    typeof s.weightPct === "number" ? T.weight(s.weightPct.toFixed(0)) : "";
  const open = () => {
    if (s.beatmapsetId == null) return;
    if (onOpenScore) onOpenScore(s);
    else onOpenUrl(`https://osu.ppy.sh/beatmapsets/${s.beatmapsetId}`);
  };
  return (
    <button
      type="button"
      className="uprof__score"
      title={T.openMap}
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
  onWriteMessage,
  isOwn,
}: UserProfileProps) {
  const T = dict(useLang(), RU, EN);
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
        <div className="imaps__state-sub">{T.loading}</div>
      </div>
    );
  }
  if (error) {
    return (
      <div className="imaps__state">
        <div className="imaps__state-title">{T.loadError}</div>
        <div className="imaps__state-sub">{error}</div>
        <button type="button" className="imaps__primary" onClick={onRetry}>
          {T.retry}
        </button>
      </div>
    );
  }
  if (!data || !p) {
    return (
      <div className="imaps__state">
        <div className="imaps__state-sub">{T.notFound}</div>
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
            {p.isSupporter && <span className="uprof__badge is-supporter">{T.supporter}</span>}
            {!p.isActive && <span className="uprof__badge">{T.offline}</span>}
          </div>
          <div className="uprof__sub">
            {p.countryCode ? `${p.countryCode} · ` : ""}
            {p.countryRank != null ? `#${fmtInt(p.countryRank)} ${T.inCountry} · ` : ""}
            {joined ? `${T.since} ${joined}` : `id ${p.id}`}
          </div>
          <div className="uprof__chips">
            <span className="uprof__chip is-pp">
              {p.pp != null && Number.isFinite(p.pp) ? p.pp.toFixed(0) : "—"} pp
            </span>
            <span className="uprof__chip">#{p.globalRank != null ? fmtInt(p.globalRank) : "—"} {T.global}</span>
            <span className="uprof__chip">{T.lvl} {p.level ?? "—"}</span>
          </div>
        </div>
        <div className="uprof__actions">
          {onBack && (
            <button type="button" className="imaps__ghost" onClick={onBack}>
              {T.back}
            </button>
          )}
          {onWriteMessage && !isOwn && (
            <button
              type="button"
              className="imaps__ghost is-accent"
              onClick={() => onWriteMessage({ id: p.id, username: p.username })}
            >
              {T.writeMessage}
            </button>
          )}
          <button
            type="button"
            className="imaps__ghost"
            onClick={() => onOpenUrl(`https://osu.ppy.sh/users/${p.id}`)}
          >
            {T.osuProfile}
          </button>
        </div>
      </div>

      <div className="uprof__stats">
        <div className="uprof__stat is-highlight">
          <span>{T.pp}</span>
          <b>{p.pp != null && Number.isFinite(p.pp) ? p.pp.toFixed(0) : "—"}</b>
        </div>
        <div className="uprof__stat">
          <span>{T.globalRank}</span>
          <b>{fmtRank(p.globalRank)}</b>
        </div>
        <div className="uprof__stat">
          <span>{T.countryRank}</span>
          <b>{fmtRank(p.countryRank)}</b>
        </div>
        <div className="uprof__stat">
          <span>{T.accuracy}</span>
          <b>{fmtAcc(p.accuracy, false)}</b>
        </div>
        <div className="uprof__stat">
          <span>{T.level}</span>
          <b>{p.level ?? "—"}</b>
          {levelPct != null && (
            <i className="uprof__levelbar">
              <i style={{ width: `${levelPct}%` }} />
            </i>
          )}
        </div>
        <div className="uprof__stat">
          <span>{T.playCount}</span>
          <b>{p.playCount != null ? fmtInt(p.playCount) : "—"}</b>
        </div>
        <div className="uprof__stat">
          <span>{T.playTime}</span>
          <b>{fmtPlayTime(p.playTime, T)}</b>
        </div>
        <div className="uprof__stat">
          <span>{T.maxCombo}</span>
          <b>{p.maximumCombo != null ? `${fmtInt(p.maximumCombo)}x` : "—"}</b>
        </div>
        <div className="uprof__stat">
          <span>{T.totalHits}</span>
          <b>{p.totalHits != null ? fmtInt(p.totalHits) : "—"}</b>
        </div>
        <div className="uprof__stat">
          <span>{T.rankedScore}</span>
          <b>{p.rankedScore != null ? fmtInt(p.rankedScore) : "—"}</b>
        </div>
      </div>

      {grades && (
        <div className="uprof__grades">
          <span className="uprof__grade is-ss">SS <b>{fmtInt((grades.ss ?? 0) + (grades.ssh ?? 0))}</b></span>
          <span className="uprof__grade is-s">S <b>{fmtInt((grades.s ?? 0) + (grades.sh ?? 0))}</b></span>
          <span className="uprof__grade is-a">A <b>{fmtInt(grades.a ?? 0)}</b></span>
          {p.replaysWatched != null && p.replaysWatched > 0 && (
            <span className="uprof__grade-note">{T.replaysWatched(fmtInt(p.replaysWatched))}</span>
          )}
        </div>
      )}

      <div className="uprof__section-title">{T.topScores}</div>
      <div className="uprof__scores">
        {data.topScores.length === 0 ? (
          <div className="uprof__empty">
            {data.scoresError ? T.scoresFailed(data.scoresError) : T.noScores}
          </div>
        ) : (
          data.topScores.map((s, i) => (
            <ScoreRow
              key={`${s.beatmapId ?? i}-${i}`}
              s={s}
              onOpenUrl={onOpenUrl}
              onOpenScore={onOpenScore}
              T={T}
            />
          ))
        )}
      </div>
    </div>
  );
}
