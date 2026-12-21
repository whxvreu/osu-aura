import { useEffect, useState } from "react";
import { api } from "../api";
import { fmtInt } from "../format";
import { dict, useLang } from "../i18n";
import type {
  DownloadUpdate,
  OsuBeatmapDiff,
  OsuBeatmapScore,
  OsuBeatmapScores,
  OsuBeatmapsetDetail,
} from "../types";

interface MapPageProps {
  setId: number;
  initialBeatmapId?: number | null;
  onBack: () => void;
  onOpenUrl: (url: string) => void;
  onOpenUser: (user: string) => void;
  download?: DownloadUpdate | null;
  onDownload: (setId: number) => void;
}

const STATUS_LABEL: Record<string, string> = {
  ranked: "Ranked",
  approved: "Approved",
  qualified: "Qualified",
  loved: "Loved",
  pending: "Pending",
  wip: "WIP",
  graveyard: "Graveyard",
  mine: "Mine",
};

const RU = {
  supporterOnly: "Этот фильтр лидерборда доступен только с тегом osu!supporter. Выбери «Глобальный».",
  cloudflare: "osu! API сейчас недоступен: Cloudflare блокирует запрос (403). Попробуй позже.",
  unauth: "Сессия osu! истекла — перезайди через браузер.",
  notFound: "Не найдено (404).",
  unknown: "Неизвестная ошибка",
  loadingMap: "Загружаем страницу карты…",
  loadFailed: "Не удалось открыть карту",
  empty: "Пустой ответ",
  retry: "Повторить",
  mappedBy: "mapped by",
  totalScores: "всего скоров:",
  leaderboard: "Лидерборд",
  global: "Глобальный",
  country: "Страна",
  countryHint: "Лидерборд по стране профиля (нужен osu!supporter)",
  pickDiff: "Выбери сложность, чтобы увидеть лидерборд.",
  loadingLb: "Загружаем лидерборд…",
  globalLb: "Глобальный лидерборд",
  noScores: "На этой сложности пока нет скоров.",
  noStd: "У этой карты нет сложностей osu!standard.",
  download: "↓ Скачать .osz",
  importing: "Импорт…",
  done: "✓ В osu!",
  retryDl: "Повторить",
  openOsu: "Открыть на osu.ppy.sh",
  openProfile: "Открыть профиль игрока",
  openScore: "Профиль игрока",
  inFavourites: "В избранном",
  playsTitle: "Сыграно раз",
};
const EN: typeof RU = {
  supporterOnly: "This leaderboard filter requires the osu!supporter tag. Switch to “Global”.",
  cloudflare: "osu! API is unavailable: Cloudflare blocks the request (403). Try again later.",
  unauth: "osu! session expired — sign in via browser again.",
  notFound: "Not found (404).",
  unknown: "Unknown error",
  loadingMap: "Loading beatmap page…",
  loadFailed: "Failed to open beatmap",
  empty: "Empty response",
  retry: "Retry",
  mappedBy: "mapped by",
  totalScores: "scores total:",
  leaderboard: "Leaderboard",
  global: "Global",
  country: "Country",
  countryHint: "Country leaderboard (requires osu!supporter)",
  pickDiff: "Pick a difficulty to see its leaderboard.",
  loadingLb: "Loading leaderboard…",
  globalLb: "Global leaderboard",
  noScores: "No scores on this difficulty yet.",
  noStd: "This beatmap has no osu!standard difficulties.",
  download: "↓ Download .osz",
  importing: "Importing…",
  done: "✓ In osu!",
  retryDl: "Retry",
  openOsu: "Open on osu.ppy.sh",
  openProfile: "Open player profile",
  openScore: "Player profile",
  inFavourites: "Favourites",
  playsTitle: "Plays",
};

function humanError(raw: string, T: typeof RU): string {
  let msg = raw;
  if (msg.includes("supporter") || msg.includes("osu!supporter")) {
    return T.supporterOnly;
  }
  if (msg.includes("Cloudflare")) {
    return T.cloudflare;
  }
  if (msg === "UNAUTHORIZED" || msg.includes("Требуется вход")) {
    return T.unauth;
  }
  if (/not found|404/i.test(msg)) return T.notFound;
  msg = msg.replace(/^Error:\s*/i, "");
  return msg || T.unknown;
}

function flag(code?: string | null): string {
  if (!code || code.length !== 2) return "";
  const up = code.toUpperCase();
  return String.fromCodePoint(
    0x1f1e6 + up.charCodeAt(0) - 65,
    0x1f1e6 + up.charCodeAt(1) - 65,
  );
}

function fmtAcc(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return "—";
  const pct = v <= 1 ? v * 100 : v;
  return `${pct.toFixed(2)}%`;
}

function fmtLen(seconds?: number | null): string {
  if (!seconds || seconds <= 0) return "—";
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function fmtDate(v?: string | null): string {
  if (!v) return "";
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("ru-RU", { day: "2-digit", month: "short", year: "numeric" });
}

function rankClass(rank?: string | null): string {
  const r = (rank ?? "").toLowerCase();
  if (r === "ss" || r === "ssh" || r === "xh") return "is-ss";
  if (r === "s" || r === "sh") return "is-s";
  if (r === "a") return "is-a";
  if (r === "b") return "is-b";
  if (r === "c") return "is-c";
  return "is-d";
}

/** Turns BBCode-ish map descriptions into a short plain-text preview. */
function plainDescription(src: string): string {
  return src
    .replace(/\[img\][\s\S]*?\[\/img\]/gi, " ")
    .replace(/\[url=[^\]]*\]([\s\S]*?)\[\/url\]/gi, "$1")
    .replace(/\[b\]|\[\/b\]|\[i\]|\[\/i\]|\[u\]|\[\/u\]/gi, "")
    .replace(/\[[^\]]+\]/g, " ")
    .replace(/\r/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function ScoreRow({
  s,
  onOpenUser,
  T,
}: {
  s: OsuBeatmapScore;
  onOpenUser: (user: string) => void;
  T: typeof RU;
}) {
  const mods = s.mods && s.mods !== "NM" ? s.mods : "";
  const date = fmtDate(s.createdAt);
  const hasUser = s.user.id != null && Boolean(s.user.username);
  return (
    <div className="lrow">
      <div className="lrow__pos">#{s.position}</div>
      <div className={`uprof__score-rank lrow__rank ${rankClass(s.rank)}`}>{s.rank ?? "–"}</div>
      {hasUser ? (
        <button
          type="button"
          className="lrow__user"
          title={T.openProfile}
          onClick={() => onOpenUser(String(s.user.id))}
        >
          <span className="lrow__avatar">
            {s.user.avatarUrl ? (
              <img src={s.user.avatarUrl} alt="" loading="lazy" draggable={false} />
            ) : (
              <span>{(s.user.username ?? "?").slice(0, 1).toUpperCase()}</span>
            )}
          </span>
          <span className="lrow__name">
            <span className="lrow__flag">{flag(s.user.countryCode)}</span>
            {s.user.username}
          </span>
        </button>
      ) : (
        <div className="lrow__user lrow__user--anon">—</div>
      )}
      <div className="lrow__meta">
        <span>{fmtAcc(s.accuracy)}</span>
        {s.combo != null && <span>{fmtInt(s.combo)}x</span>}
        {mods && <span className="uprof__mods">{mods}</span>}
        {date && <span className="lrow__date">{date}</span>}
      </div>
      <div className="lrow__score">
        {s.score != null && s.score > 0 ? (
          <b>{fmtInt(s.score)}</b>
        ) : (
          <b className="lrow__solo">solo</b>
        )}
        {s.pp != null && Number.isFinite(s.pp) && <span>{s.pp.toFixed(1)} pp</span>}
      </div>
    </div>
  );
}

export function MapPage({
  setId,
  initialBeatmapId,
  onOpenUrl,
  onOpenUser,
  download,
  onDownload,
}: MapPageProps) {
  const T = dict(useLang(), RU, EN);
  const [detail, setDetail] = useState<OsuBeatmapsetDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [lbType, setLbType] = useState<"global" | "country">("global");
  const [scores, setScores] = useState<OsuBeatmapScores | null>(null);
  const [scoresLoading, setScoresLoading] = useState(false);
  const [scoresError, setScoresError] = useState<string | null>(null);
  const [scoresReload, setScoresReload] = useState(0);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);
    setDetail(null);
    setScores(null);
    setScoresError(null);
    api
      .osuBeatmapset(setId)
      .then((d) => {
        if (!alive) return;
        setDetail(d);
        const std = (d.beatmaps ?? [])
          .filter((b) => b.mode === "osu")
          .slice()
          .sort((a, b) => a.difficultyRating - b.difficultyRating);
        const pick =
          std.find((b) => b.id === initialBeatmapId) ?? std[0] ?? null;
        setSelectedId(pick ? pick.id : null);
        setLoading(false);
      })
      .catch((e) => {
        if (!alive) return;
        setError(humanError(String(e), T));
        setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [setId, initialBeatmapId, reloadKey]);

  useEffect(() => {
    if (!selectedId) {
      setScores(null);
      return;
    }
    let alive = true;
    setScoresLoading(true);
    setScoresError(null);
    setScores(null);
    api
      .osuBeatmapScores(selectedId, lbType)
      .then((res) => {
        if (!alive) return;
        setScores(res);
        setScoresLoading(false);
      })
      .catch((e) => {
        if (!alive) return;
        setScoresError(humanError(String(e), T));
        setScoresLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [selectedId, lbType, scoresReload]);

  if (loading) {
    return (
      <div className="imaps__state">
        <svg className="imaps__spin" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <path d="M12 3a9 9 0 1 0 9 9" />
        </svg>
        <div className="imaps__state-sub">{T.loadingMap}</div>
      </div>
    );
  }
  if (error || !detail) {
    return (
      <div className="imaps__state">
        <div className="imaps__state-title">{T.loadFailed}</div>
        <div className="imaps__state-sub">{error ?? T.empty}</div>
        <button type="button" className="imaps__primary" onClick={() => setReloadKey((k) => k + 1)}>
          {T.retry}
        </button>
      </div>
    );
  }

  const cover = detail.covers?.cover || detail.covers?.card || detail.covers?.list || null;
  const statusText = STATUS_LABEL[detail.status] ?? detail.status;
  const year = detail.rankedDate ? new Date(detail.rankedDate).getFullYear() : null;
  const std: OsuBeatmapDiff[] = (detail.beatmaps ?? [])
    .filter((b) => b.mode === "osu")
    .slice()
    .sort((a, b) => a.difficultyRating - b.difficultyRating);
  const selected = std.find((b) => b.id === selectedId) ?? null;
  const desc = detail.description ? plainDescription(detail.description) : "";
  const tags = (detail.tags ?? "")
    .split(/\s+/)
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, 6);

  const dl = download ?? null;
  const dlPct =
    dl && dl.phase === "downloading" && dl.total > 0
      ? Math.min(100, Math.round((dl.received / dl.total) * 100))
      : null;

  return (
    <div className="mprof">
      <div className="mprof__hero">
        {cover && (
          <div
            className="mprof__hero-bg"
            style={{ backgroundImage: `url(${cover})` }}
            aria-hidden="true"
          />
        )}
        <div className="mprof__hero-cover">
          {cover ? <img src={cover} alt="" draggable={false} /> : <span>♪</span>}
        </div>
        <div className="mprof__hero-main">
          <div className="mprof__title" title={`${detail.artist} — ${detail.title}`}>
            <span className="mset__artist">{detail.artist}</span> — {detail.title}
          </div>
          <div className="mprof__sub">
            <span className={`mset__status is-${detail.status}`}>{statusText}</span>
            <span>{T.mappedBy} {detail.creator}</span>
            {year && Number.isFinite(year) && <span>{year}</span>}
          </div>
          <div className="mprof__badges">
            {typeof detail.favouriteCount === "number" && (
              <span title={T.inFavourites}>♥ {fmtInt(detail.favouriteCount)}</span>
            )}
            {typeof detail.playCount === "number" && (
              <span title={T.playsTitle}>▶ {fmtInt(detail.playCount)}</span>
            )}
            {typeof detail.bpm === "number" && detail.bpm > 0 && (
              <span>{Math.round(detail.bpm)} BPM</span>
            )}
            {detail.video && <span>video</span>}
            {detail.storyboard && <span>storyboard</span>}
            {tags.map((t) => (
              <span key={t} className="mprof__tag">
                {t}
              </span>
            ))}
          </div>
        </div>
        <div className="mprof__hero-actions">
          <button
            type="button"
            className={`mset__dl mprof__dl ${dl ? `is-${dl.phase}` : ""}`}
            disabled={dl?.phase === "downloading" || dl?.phase === "importing"}
            onClick={() => onDownload(detail.id)}
            title={dl?.phase === "error" ? dl.error ?? T.retryDl : T.download}
          >
            {dl?.phase === "downloading" ? (
              <>
                <span className="mset__dl-progress" style={{ width: `${dlPct ?? 15}%` }} aria-hidden="true" />
                <span className="mset__dl-label">{dlPct != null ? `${dlPct}%` : "…"}</span>
              </>
            ) : dl?.phase === "importing" ? (
              <span className="mset__dl-label">{T.importing}</span>
            ) : dl?.phase === "done" ? (
              <span className="mset__dl-label">{T.done}</span>
            ) : dl?.phase === "error" ? (
              <span className="mset__dl-label">{T.retryDl}</span>
            ) : (
              <span className="mset__dl-label">{T.download}</span>
            )}
          </button>
          <button
            type="button"
            className="imaps__ghost"
            onClick={() => onOpenUrl(`https://osu.ppy.sh/beatmapsets/${detail.id}`)}
          >
            {T.openOsu}
          </button>
        </div>
      </div>

      {desc && <div className="mprof__desc">{desc}</div>}

      <div className="mprof__diffs">
        {std.length === 0 ? (
          <span className="mprof__note">{T.noStd}</span>
        ) : (
          std.map((b) => (
            <button
              type="button"
              key={b.id}
              className={`mdiff mdiff--pick ${b.id === selectedId ? "is-active" : ""}`}
              title={`AR ${b.ar ?? "?"} · CS ${b.cs ?? "?"} · OD ${b.od ?? "?"} · HP ${b.hp ?? "?"}`}
              onClick={() => setSelectedId(b.id)}
            >
              <b>{b.difficultyRating.toFixed(2)}★</b>
              <span className="mdiff__name">{b.version}</span>
              <i>{fmtLen(b.totalLength ?? b.hitLength)}</i>
            </button>
          ))
        )}
      </div>

      <div className="mprof__lbhead">
        <div className="mprof__lbinfo">
          <div className="mprof__lbtitle">
            {T.leaderboard}{selected ? ` · ${selected.version}` : ""}
          </div>
          {selected && (
            <div className="mprof__lbmeta">
              <span>AR {selected.ar ?? "—"}</span>
              <span>OD {selected.od ?? "—"}</span>
              <span>CS {selected.cs ?? "—"}</span>
              <span>HP {selected.hp ?? "—"}</span>
              {selected.maxCombo != null && <span>max {fmtInt(selected.maxCombo)}x</span>}
              {selected.playcount != null && <span>▶ {fmtInt(selected.playcount)}</span>}
              {scores?.total != null && <span>{T.totalScores} {fmtInt(scores.total)}</span>}
            </div>
          )}
        </div>
        <div className="mprof__lbtoggle" role="tablist" aria-label={T.leaderboard}>
          <button
            type="button"
            role="tab"
            aria-selected={lbType === "global"}
            className={lbType === "global" ? "is-active" : ""}
            onClick={() => setLbType("global")}
          >
            {T.global}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={lbType === "country"}
            className={lbType === "country" ? "is-active" : ""}
            title={T.countryHint}
            onClick={() => setLbType("country")}
          >
            {T.country}
          </button>
        </div>
      </div>

      <div className="mprof__scores">
        {!selected ? (
          <div className="mprof__note">{T.pickDiff}</div>
        ) : scoresLoading ? (
          <div className="mprof__loading">
            <svg className="imaps__spin" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M12 3a9 9 0 1 0 9 9" />
            </svg>
            {T.loadingLb}
          </div>
        ) : scoresError ? (
          <div className="mprof__error">
            <span>{scoresError}</span>
            <button
              type="button"
              className="imaps__ghost"
              onClick={() => (lbType === "country" ? setLbType("global") : setScoresReload((k) => k + 1))}
            >
              {lbType === "country" ? T.globalLb : T.retry}
            </button>
          </div>
        ) : !scores || scores.scores.length === 0 ? (
          <div className="mprof__note">{T.noScores}</div>
        ) : (
          scores.scores.map((s, i) => (
            <ScoreRow key={`${s.position}-${i}`} s={s} onOpenUser={onOpenUser} T={T} />
          ))
        )}
      </div>
    </div>
  );
}
