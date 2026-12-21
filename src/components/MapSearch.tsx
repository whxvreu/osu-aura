import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { api, IS_TAURI } from "../api";
import { fmtInt } from "../format";
import { Dropdown, type DropdownOption } from "./Dropdown";
import { UserProfile } from "./UserProfile";
import type {
  DownloadUpdate,
  OAuthStatus,
  OsuBeatmap,
  OsuBeatmapset,
  OsuUser,
  OsuUserProfileData,
} from "../types";

const STATUS_FILTERS: DropdownOption[] = [
  { value: "ranked", label: "Ranked" },
  { value: "qualified", label: "Qualified" },
  { value: "loved", label: "Loved" },
  { value: "pending", label: "Pending" },
  { value: "graveyard", label: "Graveyard" },
  { value: "", label: "Любой статус" },
];

const SORTS: DropdownOption[] = [
  { value: "ranked_descending", label: "Новые" },
  { value: "ranked_ascending", label: "Старые" },
  { value: "favourites_descending", label: "Популярные" },
  { value: "plays_descending", label: "Играемые" },
  { value: "title_ascending", label: "По названию" },
];

const GENRES: DropdownOption[] = [
  { value: "0", label: "Любой жанр" },
  { value: "2", label: "Video Game" },
  { value: "3", label: "Anime" },
  { value: "4", label: "Rock" },
  { value: "5", label: "Pop" },
  { value: "6", label: "Other" },
  { value: "7", label: "Novelty" },
  { value: "8", label: "Hip Hop" },
  { value: "9", label: "Electronic" },
  { value: "10", label: "Metal" },
  { value: "11", label: "Classical" },
  { value: "12", label: "Folk" },
  { value: "13", label: "Jazz" },
];

const LANGUAGES: DropdownOption[] = [
  { value: "0", label: "Любой язык" },
  { value: "2", label: "English" },
  { value: "3", label: "Chinese" },
  { value: "4", label: "French" },
  { value: "5", label: "German" },
  { value: "6", label: "Italian" },
  { value: "7", label: "Japanese" },
  { value: "8", label: "Korean" },
  { value: "9", label: "Spanish" },
  { value: "10", label: "Swedish" },
  { value: "11", label: "Russian" },
  { value: "12", label: "Polish" },
  { value: "13", label: "Instrumental" },
  { value: "14", label: "Other" },
];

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

function humanizeError(raw: string): string {
  let msg = raw;
  if (msg.includes("Cloudflare")) {
    return "osu! API сейчас недоступен: Cloudflare блокирует запрос (403). Попробуй позже или смени сеть/VPN.";
  }
  if (msg === "UNAUTHORIZED" || msg.includes("Требуется вход")) {
    return "Сессия osu! истекла — войди через браузер ещё раз.";
  }
  if (msg.includes("Client authentication failed") || msg.includes("invalid_client")) {
    return "osu! не принял ключи (invalid_client). Проверь в приложении OAuth: Callback URL = http://127.0.0.1:17372/callback, Client ID и Client Secret.";
  }
  if (msg.includes("invalid_grant")) {
    return "Код авторизации устарел — нажми «Открыть ссылку ещё раз» и войди заново.";
  }
  if (/not found|404/i.test(msg)) {
    return "Не найдено (404). Проверь ник или ID игрока.";
  }
  msg = msg.replace(/^Error:\s*/i, "");
  return msg || "Неизвестная ошибка";
}

function fmtSize(bytes: number): string {
  if (bytes <= 0) return "";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} КБ`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`;
}

function fmtLength(seconds?: number): string | null {
  if (!seconds || seconds <= 0) return null;
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function flag(code?: string | null): string {
  if (!code || code.length !== 2) return "";
  const up = code.toUpperCase();
  return String.fromCodePoint(
    0x1f1e6 + up.charCodeAt(0) - 65,
    0x1f1e6 + up.charCodeAt(1) - 65,
  );
}

function OsuIcon({
  name,
  size = 16,
}: {
  name:
    | "search"
    | "close"
    | "download"
    | "external"
    | "check"
    | "user"
    | "spinner"
    | "lock"
    | "filter"
    | "back";
  size?: number;
}) {
  const common = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
  switch (name) {
    case "search":
      return (
        <svg {...common}>
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
      );
    case "close":
      return (
        <svg {...common}>
          <path d="M6 6l12 12M18 6 6 18" />
        </svg>
      );
    case "download":
      return (
        <svg {...common}>
          <path d="M12 3v12m0 0 4.5-4.5M12 15l-4.5-4.5M4 20h16" />
        </svg>
      );
    case "external":
      return (
        <svg {...common}>
          <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
        </svg>
      );
    case "check":
      return (
        <svg {...common}>
          <path d="m4.5 12.5 5 5 10-11" />
        </svg>
      );
    case "user":
      return (
        <svg {...common}>
          <circle cx="12" cy="8" r="4" />
          <path d="M4 21c1.2-4 4-6 8-6s6.8 2 8 6" />
        </svg>
      );
    case "lock":
      return (
        <svg {...common}>
          <rect x="4" y="10" width="16" height="11" rx="2.5" />
          <path d="M8 10V7a4 4 0 0 1 8 0v3" />
        </svg>
      );
    case "filter":
      return (
        <svg {...common}>
          <path d="M3 5h18l-7 8v6l-4 2v-8L3 5z" />
        </svg>
      );
    case "back":
      return (
        <svg {...common}>
          <path d="M15 5l-7 7 7 7" />
        </svg>
      );
    case "spinner":
      return (
        <svg {...common} className="imaps__spin">
          <path d="M12 3a9 9 0 1 0 9 9" />
        </svg>
      );
  }
}

type Tab = "maps" | "users" | "profile";
type UsersView = { kind: "search" } | { kind: "profile"; user: string };

export function MapSearch({ onClose }: { onClose: () => void }) {
  const [oauth, setOauth] = useState<OAuthStatus | null>(null);
  const [statusErr, setStatusErr] = useState<string | null>(null);
  const [authErr, setAuthErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [editCreds, setEditCreds] = useState(false);
  const [clientId, setClientId] = useState("");
  const [clientSecret, setClientSecret] = useState("");

  const [tab, setTab] = useState<Tab>("maps");

  // ---- beatmap search ----
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [filter, setFilter] = useState("ranked");
  const [sort, setSort] = useState("ranked_descending");
  const [genre, setGenre] = useState("0");
  const [language, setLanguage] = useState("0");
  const [video, setVideo] = useState(false);
  const [storyboard, setStoryboard] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [sets, setSets] = useState<OsuBeatmapset[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [downloads, setDownloads] = useState<Record<number, DownloadUpdate>>({});
  const seq = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);

  // ---- user search ----
  const [userQuery, setUserQuery] = useState("");
  const [userDebounced, setUserDebounced] = useState("");
  const [users, setUsers] = useState<OsuUser[]>([]);
  const [userLoading, setUserLoading] = useState(false);
  const [userError, setUserError] = useState<string | null>(null);
  const [userSearched, setUserSearched] = useState(false);
  const userSeq = useRef(0);
  const [usersView, setUsersView] = useState<UsersView>({ kind: "search" });

  // ---- profiles ----
  const [profileData, setProfileData] = useState<OsuUserProfileData | null>(null);
  const [profileKey, setProfileKey] = useState<string | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileNonce, setProfileNonce] = useState(0);
  const profileCache = useRef<Record<string, OsuUserProfileData>>({});

  const loggedIn = oauth?.loggedIn ?? false;
  const hasCreds = oauth?.hasCredentials ?? false;

  const extra = video && storyboard ? "video.storyboard" : video ? "video" : storyboard ? "storyboard" : "";
  const activeFilters = (genre !== "0" ? 1 : 0) + (language !== "0" ? 1 : 0) + (video ? 1 : 0) + (storyboard ? 1 : 0);

  const ownKey =
    (oauth?.username && oauth.username.trim()) ||
    (oauth?.userId != null ? String(oauth.userId) : "");
  const activeProfileKey =
    tab === "profile" ? ownKey || "me" : tab === "users" && usersView.kind === "profile" ? usersView.user : null;

  // Initial OAuth status + live events from the backend.
  useEffect(() => {
    let alive = true;
    const offs: Array<() => void> = [];
    const add = (p: Promise<() => void>) => {
      p.then((fn) => {
        if (alive) offs.push(fn);
        else fn();
      }).catch(() => {});
    };
    api
      .oauthStatus()
      .then((s) => {
        if (!alive) return;
        setOauth(s);
        if (s.clientId) setClientId(s.clientId);
      })
      .catch((e) => alive && setStatusErr(humanizeError(String(e))));
    add(api.onOauthChanged((s) => {
      setOauth(s);
      setBusy(false);
      if (s.clientId) setClientId((prev) => prev || s.clientId);
      if (s.loggedIn) {
        setAuthErr(null);
        setEditCreds(false);
        setClientSecret("");
      }
    }));
    add(api.onOauthError((msg) => {
      setAuthErr(humanizeError(msg));
      setBusy(false);
    }));
    add(api.onOsuDownload((u) => {
      setDownloads((prev) => ({ ...prev, [u.setId]: u }));
    }));
    return () => {
      alive = false;
      offs.forEach((fn) => fn());
    };
  }, []);

  // Esc closes the panel (or only an open dropdown if there is one).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (document.querySelector(".idd.is-open")) return;
      e.stopPropagation();
      onClose();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  // Focus the search field once the panel becomes usable.
  useEffect(() => {
    if (!loggedIn || tab !== "maps") return;
    const t = window.setTimeout(() => inputRef.current?.focus(), 380);
    return () => window.clearTimeout(t);
  }, [loggedIn, tab]);

  // Debounce the beatmap query.
  useEffect(() => {
    const t = window.setTimeout(() => setDebounced(query.trim()), 380);
    return () => window.clearTimeout(t);
  }, [query]);

  const runSearch = useCallback(
    async (append: boolean, cur: string) => {
      const my = ++seq.current;
      if (append) {
        setLoadingMore(true);
      } else {
        setLoading(true);
        setError(null);
        setCursor(null);
      }
      try {
        const res = await api.osuSearch(debounced, filter, sort, cur, genre, language, extra);
        if (my !== seq.current) return;
        const list = res.beatmapsets ?? [];
        setSets((prev) => (append ? [...prev, ...list] : list));
        setCursor(res.cursor_string ?? null);
      } catch (e) {
        if (my !== seq.current) return;
        setError(humanizeError(String(e)));
        if (!append) setSets([]);
      } finally {
        if (my === seq.current) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [debounced, filter, sort, genre, language, extra],
  );

  // Run a fresh beatmap search whenever the panel is logged in or filters change.
  useEffect(() => {
    if (!loggedIn) return;
    const t = window.setTimeout(() => void runSearch(false, ""), 40);
    return () => window.clearTimeout(t);
  }, [loggedIn, runSearch]);

  // Debounce the user query.
  useEffect(() => {
    const t = window.setTimeout(() => setUserDebounced(userQuery.trim()), 350);
    return () => window.clearTimeout(t);
  }, [userQuery]);

  // User search (only while the users tab shows the search view).
  useEffect(() => {
    if (!loggedIn || tab !== "users" || usersView.kind !== "search") return;
    if (!userDebounced) {
      userSeq.current++;
      setUsers([]);
      setUserError(null);
      setUserLoading(false);
      setUserSearched(false);
      return;
    }
    const my = ++userSeq.current;
    setUserLoading(true);
    setUserError(null);
    const t = window.setTimeout(() => {
      api
        .osuUserSearch(userDebounced)
        .then((res) => {
          if (my !== userSeq.current) return;
          setUsers(res.users ?? []);
          setUserLoading(false);
          setUserSearched(true);
        })
        .catch((e) => {
          if (my !== userSeq.current) return;
          setUsers([]);
          setUserError(humanizeError(String(e)));
          setUserLoading(false);
          setUserSearched(true);
        });
    }, 20);
    return () => window.clearTimeout(t);
  }, [userDebounced, tab, usersView, loggedIn]);

  // Load the active profile (own or another player's), caching per key.
  useEffect(() => {
    if (!loggedIn || !activeProfileKey) return;
    const cached = profileCache.current[activeProfileKey];
    if (cached) {
      setProfileKey(activeProfileKey);
      setProfileData(cached);
      setProfileLoading(false);
      setProfileError(null);
      return;
    }
    let alive = true;
    setProfileKey(activeProfileKey);
    setProfileData(null);
    setProfileLoading(true);
    setProfileError(null);
    api
      .osuUserProfile(activeProfileKey)
      .then((d) => {
        if (!alive) return;
        profileCache.current[activeProfileKey] = d;
        setProfileData(d);
        setProfileLoading(false);
      })
      .catch((e) => {
        if (!alive) return;
        setProfileError(humanizeError(String(e)));
        setProfileLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [activeProfileKey, loggedIn, profileNonce]);

  const saveCreds = async () => {
    const cid = clientId.trim();
    const csec = clientSecret.trim();
    if (!cid) {
      setAuthErr("Укажи Client ID (число из OAuth-приложения osu!).");
      return;
    }
    if (!csec && !(oauth?.hasSecret ?? false)) {
      setAuthErr("Укажи Client Secret.");
      return;
    }
    setAuthErr(null);
    setBusy(true);
    try {
      const s = await api.oauthSaveCredentials(cid, csec);
      setOauth(s);
      setEditCreds(false);
      setClientSecret("");
      await api.oauthLogin();
    } catch (e) {
      setAuthErr(humanizeError(String(e)));
      setBusy(false);
    }
  };

  const login = async () => {
    setAuthErr(null);
    setBusy(true);
    try {
      await api.oauthLogin();
    } catch (e) {
      setAuthErr(humanizeError(String(e)));
      setBusy(false);
    }
  };

  const logout = async () => {
    try {
      await api.oauthLogout();
    } catch {
      // ignored
    }
    setSets([]);
    setCursor(null);
    setError(null);
    setTab("maps");
    setUsersView({ kind: "search" });
    profileCache.current = {};
    seq.current++;
  };

  const download = async (set: OsuBeatmapset) => {
    setDownloads((prev) => ({
      ...prev,
      [set.id]: { setId: set.id, phase: "downloading", received: 0, total: 0, error: null },
    }));
    try {
      await api.osuDownload(set.id);
    } catch (e) {
      setDownloads((prev) => ({
        ...prev,
        [set.id]: {
          setId: set.id,
          phase: "error",
          received: 0,
          total: 0,
          error: humanizeError(String(e)),
        },
      }));
    }
  };

  const openUser = (user: string) => {
    const u = user.trim();
    if (!u) return;
    setTab("users");
    setUsersView({ kind: "profile", user: u });
  };

  const openExternal = (url: string) => {
    void api.openUrl(url);
  };

  const showCredForm = !hasCreds || editCreds || !loggedIn;

  // ------------------------------ render ------------------------------

  let body: ReactNode = null;

  if (statusErr) {
    body = (
      <div className="imaps__state">
        <div className="imaps__state-title">Не удалось получить статус входа</div>
        <div className="imaps__state-sub">{statusErr}</div>
        <button type="button" className="imaps__primary" onClick={() => window.location.reload()}>
          Перезагрузить
        </button>
      </div>
    );
  } else if (!oauth) {
    body = (
      <div className="imaps__state">
        <OsuIcon name="spinner" size={26} />
        <div className="imaps__state-sub">Проверяем подключение к osu! API…</div>
      </div>
    );
  } else if (!loggedIn) {
    body = (
      <div className="imaps__auth">
        <div className="imaps__auth-card">
          <div className="imaps__auth-icon">
            <OsuIcon name={showCredForm && !hasCreds ? "lock" : "user"} size={24} />
          </div>
          <div className="imaps__auth-title">
            {!hasCreds || editCreds ? "Ключи OAuth-приложения osu!" : "Вход в osu! через браузер"}
          </div>
          {!hasCreds || editCreds ? (
            <>
              <div className="imaps__auth-sub">
                Создай приложение на{" "}
                <button
                  type="button"
                  className="imaps__link"
                  onClick={() => void api.openUrl("https://osu.ppy.sh/home/account/edit")}
                >
                  osu.ppy.sh → Account → OAuth Applications
                </button>
                . Redirect URI: <code>http://127.0.0.1:17372/callback</code>. После сохранения ключей
                Aura сама откроет страницу авторизации в твоём браузере.
              </div>
              <div className="imaps__form">
                <label className="imaps__field">
                  <span>Client ID</span>
                  <input
                    value={clientId}
                    onChange={(e) => setClientId(e.target.value.replace(/[^0-9]/g, ""))}
                    placeholder="например 12345"
                    inputMode="numeric"
                    spellCheck={false}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") void saveCreds();
                    }}
                  />
                </label>
                <label className="imaps__field">
                  <span>Client Secret</span>
                  <input
                    type="password"
                    value={clientSecret}
                    onChange={(e) => setClientSecret(e.target.value)}
                    placeholder={oauth.hasSecret ? "уже сохранён — оставь пустым" : "40 символов"}
                    spellCheck={false}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") void saveCreds();
                    }}
                  />
                </label>
              </div>
              <div className="imaps__auth-actions">
                <button
                  type="button"
                  className="imaps__primary"
                  disabled={busy}
                  onClick={() => void saveCreds()}
                >
                  {busy
                    ? "Сохраняем…"
                    : oauth.authorizing && !editCreds
                      ? "Ожидаем вход в браузере…"
                      : "Сохранить и войти через браузер"}
                </button>
                {oauth.authorizing && (
                  <button type="button" className="imaps__ghost" onClick={() => void login()}>
                    Открыть ссылку ещё раз
                  </button>
                )}
                {hasCreds && editCreds && (
                  <button
                    type="button"
                    className="imaps__ghost"
                    onClick={() => {
                      setEditCreds(false);
                      setAuthErr(null);
                    }}
                  >
                    Отмена
                  </button>
                )}
              </div>
            </>
          ) : (
            <>
              <div className="imaps__auth-sub">
                Вход откроется в твоём основном браузере. Если ты уже залогинен на osu.ppy.sh,
                останется только нажать <b>Authorize</b>; после этого вкладка сама сообщит об
                успехе.
              </div>
              <div className="imaps__auth-actions">
                {oauth.authorizing ? (
                  <>
                    <div className="imaps__waiting">
                      <OsuIcon name="spinner" size={18} />
                      Ожидаем подтверждение в браузере…
                    </div>
                    <button type="button" className="imaps__ghost" onClick={() => void login()}>
                      Открыть ссылку ещё раз
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className="imaps__primary"
                    disabled={busy}
                    onClick={() => void login()}
                  >
                    Войти через браузер
                  </button>
                )}
                <button
                  type="button"
                  className="imaps__ghost"
                  onClick={() => {
                    setAuthErr(null);
                    setEditCreds(true);
                  }}
                >
                  Изменить ключи
                </button>
              </div>
            </>
          )}
          {authErr && <div className="imaps__auth-err">{authErr}</div>}
        </div>
      </div>
    );
  } else {
    // ------------------------------ signed in ------------------------------

    const downloadOf = (id: number) => downloads[id];

    const mapsFooter = cursor ? (
      <button
        type="button"
        className="imaps__more"
        disabled={loadingMore}
        onClick={() => void runSearch(true, cursor)}
      >
        {loadingMore ? "Загружаем…" : "Показать ещё"}
      </button>
    ) : sets.length > 0 && !loading ? (
      <div className="imaps__end">Это все найденные карты</div>
    ) : null;

    const mapsBody = (
      <>
        <div className="imaps__bar">
          <div className="imaps__search">
            <OsuIcon name="search" size={15} />
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Название, артист, маппер…"
              spellCheck={false}
              autoComplete="off"
            />
            {query && (
              <button
                type="button"
                className="imaps__clear"
                aria-label="Очистить"
                onClick={() => {
                  setQuery("");
                  inputRef.current?.focus();
                }}
              >
                <OsuIcon name="close" size={12} />
              </button>
            )}
          </div>
          <Dropdown
            className="idd--status"
            value={filter}
            options={STATUS_FILTERS}
            onChange={setFilter}
            ariaLabel="Статус карт"
          />
          <Dropdown
            className="idd--sort"
            value={sort}
            options={SORTS}
            onChange={setSort}
            ariaLabel="Сортировка"
            align="right"
          />
          <button
            type="button"
            className={`imaps__filterbtn ${filtersOpen ? "is-open" : ""} ${
              activeFilters > 0 ? "has-active" : ""
            }`}
            aria-expanded={filtersOpen}
            title="Жанр, язык, видео и сториборд"
            onClick={() => setFiltersOpen((v) => !v)}
          >
            <OsuIcon name="filter" size={14} />
            <span>Фильтры</span>
            {activeFilters > 0 && <i className="imaps__filtercount">{activeFilters}</i>}
          </button>
        </div>

        {filtersOpen && (
          <div className="imaps__filters">
            <Dropdown
              className="idd--filter"
              value={genre}
              options={GENRES}
              onChange={setGenre}
              ariaLabel="Жанр"
            />
            <Dropdown
              className="idd--filter"
              value={language}
              options={LANGUAGES}
              onChange={setLanguage}
              ariaLabel="Язык"
              align="right"
            />
            <button
              type="button"
              className={`imaps__chip ${video ? "is-on" : ""}`}
              aria-pressed={video}
              onClick={() => setVideo((v) => !v)}
            >
              Видео
            </button>
            <button
              type="button"
              className={`imaps__chip ${storyboard ? "is-on" : ""}`}
              aria-pressed={storyboard}
              onClick={() => setStoryboard((v) => !v)}
            >
              Сториборд
            </button>
            {(activeFilters > 0 || extra) && (
              <button
                type="button"
                className="imaps__resetfilters"
                onClick={() => {
                  setGenre("0");
                  setLanguage("0");
                  setVideo(false);
                  setStoryboard(false);
                }}
              >
                Сбросить
              </button>
            )}
          </div>
        )}

        <div className="imaps__list">
          {loading ? (
            <div className="imaps__state">
              <OsuIcon name="spinner" size={26} />
              <div className="imaps__state-sub">Ищем карты на osu!…</div>
            </div>
          ) : error ? (
            <div className="imaps__state">
              <div className="imaps__state-title">Не удалось загрузить карты</div>
              <div className="imaps__state-sub">{error}</div>
              <button
                type="button"
                className="imaps__primary"
                onClick={() => void runSearch(false, "")}
              >
                Повторить
              </button>
            </div>
          ) : sets.length === 0 ? (
            <div className="imaps__state">
              <div className="imaps__state-title">Ничего не найдено</div>
              <div className="imaps__state-sub">
                Попробуй изменить запрос, статус, жанр или сортировку.
              </div>
            </div>
          ) : (
            <>
              {sets.map((set) => {
                const cover = set.covers?.list || set.covers?.card || set.covers?.cover || null;
                const diffs: OsuBeatmap[] = (set.beatmaps ?? [])
                  .filter((b) => b.mode === "osu")
                  .slice()
                  .sort((a, b) => a.difficulty_rating - b.difficulty_rating);
                const dl = downloadOf(set.id);
                const pct =
                  dl && dl.phase === "downloading" && dl.total > 0
                    ? Math.min(100, Math.round((dl.received / dl.total) * 100))
                    : null;
                const statusText = STATUS_LABEL[set.status] ?? set.status;
                const year = set.ranked_date ? new Date(set.ranked_date).getFullYear() : null;
                return (
                  <div key={set.id} className="mset">
                    <div className="mset__cover">
                      {cover ? (
                        <img src={cover} alt="" loading="lazy" draggable={false} />
                      ) : (
                        <span className="mset__cover-fallback">♪</span>
                      )}
                    </div>
                    <div className="mset__main">
                      <div className="mset__title" title={`${set.artist} — ${set.title}`}>
                        <span className="mset__artist">{set.artist}</span> — {set.title}
                      </div>
                      <div className="mset__meta">
                        <span className={`mset__status is-${set.status}`}>{statusText}</span>
                        <span title="Маппер">mapped by {set.creator}</span>
                        {typeof set.favourite_count === "number" && set.favourite_count > 0 && (
                          <span title="В избранном">♥ {fmtInt(set.favourite_count)}</span>
                        )}
                        {typeof set.play_count === "number" && set.play_count > 0 && (
                          <span title="Сыграно раз">▶ {fmtInt(set.play_count)}</span>
                        )}
                        {typeof set.bpm === "number" && set.bpm > 0 && (
                          <span>{Math.round(set.bpm)} BPM</span>
                        )}
                        {year && Number.isFinite(year) && <span>{year}</span>}
                      </div>
                      <div className="mset__diffs">
                        {diffs.length === 0 && (
                          <span className="mdiff">
                            <span className="mdiff__name">только другие режимы</span>
                          </span>
                        )}
                        {diffs.map((b) => {
                          const len = fmtLength(b.total_length ?? b.hit_length);
                          return (
                            <span
                              key={b.id}
                              className="mdiff"
                              title={`AR ${b.ar ?? "?"} · CS ${b.cs ?? "?"} · OD ${b.drain ?? "?"}`}
                            >
                              <b>{b.difficulty_rating.toFixed(2)}★</b>
                              <span className="mdiff__name">{b.version}</span>
                              {len && <i>{len}</i>}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                    <div className="mset__actions">
                      <button
                        type="button"
                        className="mset__iconbtn"
                        title="Открыть на osu.ppy.sh"
                        onClick={() =>
                          void api.openUrl(`https://osu.ppy.sh/beatmapsets/${set.id}`)
                        }
                      >
                        <OsuIcon name="external" size={15} />
                      </button>
                      <button
                        type="button"
                        className={`mset__dl ${dl ? `is-${dl.phase}` : ""}`}
                        disabled={dl?.phase === "downloading" || dl?.phase === "importing"}
                        onClick={() => void download(set)}
                        title={
                          dl?.phase === "error"
                            ? dl.error ?? "Ошибка загрузки"
                            : "Скачать .osz и открыть в osu!"
                        }
                      >
                        {dl?.phase === "downloading" ? (
                          <>
                            <span
                              className="mset__dl-progress"
                              style={{ width: `${pct ?? 15}%` }}
                              aria-hidden="true"
                            />
                            <span className="mset__dl-label">
                              {pct != null ? `${pct}%` : fmtSize(dl.received) || "…"}
                            </span>
                          </>
                        ) : dl?.phase === "importing" ? (
                          <span className="mset__dl-label">Импорт…</span>
                        ) : dl?.phase === "done" ? (
                          <span className="mset__dl-label">
                            <OsuIcon name="check" size={14} /> В osu!
                          </span>
                        ) : dl?.phase === "error" ? (
                          <span className="mset__dl-label">Повторить</span>
                        ) : (
                          <span className="mset__dl-label">
                            <OsuIcon name="download" size={14} /> Скачать
                          </span>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
              {mapsFooter}
            </>
          )}
        </div>
      </>
    );

    const usersSearchBody = (
      <>
        <div className="imaps__bar">
          <div className="imaps__search">
            <OsuIcon name="search" size={15} />
            <input
              value={userQuery}
              onChange={(e) => setUserQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== "Enter") return;
                const q = userQuery.trim();
                if (!q) return;
                if (users.length > 0) openUser(String(users[0].id));
                else openUser(q);
              }}
              placeholder="Ник игрока или ID…"
              spellCheck={false}
              autoComplete="off"
            />
            {userQuery && (
              <button
                type="button"
                className="imaps__clear"
                aria-label="Очистить"
                onClick={() => setUserQuery("")}
              >
                <OsuIcon name="close" size={12} />
              </button>
            )}
          </div>
          <button
            type="button"
            className="imaps__primary imaps__primary--inline"
            disabled={!userQuery.trim()}
            title="Открыть профиль по введённому нику или ID"
            onClick={() => openUser(userQuery)}
          >
            Открыть профиль
          </button>
        </div>

        <div className="imaps__list">
          {!userDebounced ? (
            <div className="imaps__state">
              <div className="imaps__state-title">Поиск игроков osu!</div>
              <div className="imaps__state-sub">
                Введи ник или ID — покажем найденных игроков с PP и рангом. Enter откроет
                профиль первого результата или точный ник.
              </div>
            </div>
          ) : userLoading ? (
            <div className="imaps__state">
              <OsuIcon name="spinner" size={26} />
              <div className="imaps__state-sub">Ищем игроков…</div>
            </div>
          ) : userError ? (
            <div className="imaps__state">
              <div className="imaps__state-title">Не удалось найти игроков</div>
              <div className="imaps__state-sub">{userError}</div>
              <button
                type="button"
                className="imaps__primary"
                onClick={() => openUser(userDebounced)}
              >
                Открыть профиль «{userDebounced}»
              </button>
            </div>
          ) : users.length === 0 && userSearched ? (
            <div className="imaps__state">
              <div className="imaps__state-title">Игроки не найдены</div>
              <div className="imaps__state-sub">
                Проверь ник или попробуй открыть профиль напрямую по нику/ID.
              </div>
              <button
                type="button"
                className="imaps__primary"
                onClick={() => openUser(userDebounced)}
              >
                Открыть профиль «{userDebounced}»
              </button>
            </div>
          ) : (
            users.map((u) => (
              <button
                type="button"
                key={u.id}
                className="urow"
                onClick={() => openUser(String(u.id))}
              >
                <div className="urow__avatar">
                  {u.avatarUrl ? (
                    <img src={u.avatarUrl} alt="" loading="lazy" draggable={false} />
                  ) : (
                    <span>{u.username.slice(0, 1).toUpperCase()}</span>
                  )}
                </div>
                <div className="urow__main">
                  <div className="urow__name">
                    <span className="urow__flag">{flag(u.countryCode)}</span>
                    {u.username}
                    {u.isSupporter && <i className="urow__sup">supporter</i>}
                    {!u.isActive && <i className="urow__off">не в сети</i>}
                  </div>
                  <div className="urow__meta">
                    <span>id {u.id}</span>
                    {u.countryCode && <span>{u.countryCode}</span>}
                    {u.globalRank != null && <span>#{fmtInt(u.globalRank)} global</span>}
                    {u.pp != null && Number.isFinite(u.pp) && <span>{u.pp.toFixed(0)} pp</span>}
                  </div>
                </div>
                <div className="urow__side">
                  <span className="urow__pp">
                    {u.pp != null && Number.isFinite(u.pp) ? u.pp.toFixed(0) : "—"}
                    <i>pp</i>
                  </span>
                  <span className="urow__go">Профиль →</span>
                </div>
              </button>
            ))
          )}
        </div>
      </>
    );

    body = (
      <>
        <div className="imaps__top">
          <div className="imaps__tabs" role="tablist" aria-label="Разделы">
            <button
              type="button"
              role="tab"
              aria-selected={tab === "maps"}
              className={`imaps__tab ${tab === "maps" ? "is-active" : ""}`}
              onClick={() => setTab("maps")}
            >
              Карты
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "users"}
              className={`imaps__tab ${tab === "users" ? "is-active" : ""}`}
              onClick={() => setTab("users")}
            >
              Игроки
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "profile"}
              className={`imaps__tab ${tab === "profile" ? "is-active" : ""}`}
              onClick={() => setTab("profile")}
            >
              Мой профиль
            </button>
          </div>
          <button
            type="button"
            className="imaps__user imaps__user--btn"
            title="Открыть мой профиль"
            onClick={() => setTab("profile")}
          >
            <span className="imaps__user-dot" />
            <span className="imaps__user-name">{oauth.username ?? "osu!"}</span>
            <span className="imaps__user-open">профиль</span>
          </button>
          <button type="button" className="imaps__logout" onClick={() => void logout()}>
            Выйти
          </button>
        </div>

        {tab === "maps" && mapsBody}
        {tab === "users" &&
          (usersView.kind === "profile" ? (
            <UserProfile
              data={profileKey === usersView.user ? profileData : null}
              loading={
                (profileLoading || profileKey !== usersView.user) &&
                !(profileKey === usersView.user && profileData)
              }
              error={profileKey === usersView.user ? profileError : null}
              onRetry={() => {
                if (usersView.kind === "profile") {
                  delete profileCache.current[usersView.user];
                }
                setProfileNonce((n) => n + 1);
              }}
              onBack={() => setUsersView({ kind: "search" })}
              onOpenUrl={openExternal}
            />
          ) : (
            usersSearchBody
          ))}
        {tab === "profile" && (
          <UserProfile
            data={profileKey === (ownKey || "me") ? profileData : null}
            loading={
              (profileLoading || profileKey !== (ownKey || "me")) &&
              !(profileKey === (ownKey || "me") && profileData)
            }
            error={profileKey === (ownKey || "me") ? profileError : null}
            onRetry={() => {
              delete profileCache.current[ownKey || "me"];
              setProfileNonce((n) => n + 1);
            }}
            onOpenUrl={openExternal}
          />
        )}
      </>
    );
  }

  return (
    <div
      className="imaps"
      role="dialog"
      aria-label="Поиск по osu!"
      onPointerDown={(e) => e.stopPropagation()}
    >
      {body}
      {!IS_TAURI && (
        <div className="imaps__preview-note">Превью-режим: поиск работает на мок-данных</div>
      )}
    </div>
  );
}
