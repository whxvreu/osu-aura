import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { api, IS_TAURI } from "../api";
import { fmtInt } from "../format";
import type {
  DownloadUpdate,
  OAuthStatus,
  OsuBeatmap,
  OsuBeatmapset,
} from "../types";

const STATUS_FILTERS: Array<{ value: string; label: string }> = [
  { value: "ranked", label: "Ranked" },
  { value: "qualified", label: "Qualified" },
  { value: "loved", label: "Loved" },
  { value: "pending", label: "Pending" },
  { value: "graveyard", label: "Graveyard" },
  { value: "", label: "Любой статус" },
];

const SORTS: Array<{ value: string; label: string }> = [
  { value: "ranked_descending", label: "Новые" },
  { value: "ranked_ascending", label: "Старые" },
  { value: "favourites_descending", label: "Популярные" },
  { value: "plays_descending", label: "Играемые" },
  { value: "title_ascending", label: "По названию" },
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

function OsuIcon({ name, size = 16 }: { name: "search" | "close" | "download" | "external" | "check" | "user" | "spinner" | "lock"; size?: number }) {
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
    case "spinner":
      return (
        <svg {...common} className="imaps__spin">
          <path d="M12 3a9 9 0 1 0 9 9" />
        </svg>
      );
  }
}

export function MapSearch({ onClose }: { onClose: () => void }) {
  const [oauth, setOauth] = useState<OAuthStatus | null>(null);
  const [statusErr, setStatusErr] = useState<string | null>(null);
  const [authErr, setAuthErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [editCreds, setEditCreds] = useState(false);
  const [clientId, setClientId] = useState("");
  const [clientSecret, setClientSecret] = useState("");

  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [filter, setFilter] = useState("ranked");
  const [sort, setSort] = useState("ranked_descending");
  const [sets, setSets] = useState<OsuBeatmapset[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [downloads, setDownloads] = useState<Record<number, DownloadUpdate>>({});
  const seq = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const loggedIn = oauth?.loggedIn ?? false;
  const hasCreds = oauth?.hasCredentials ?? false;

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

  // Esc closes the panel.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  // Focus the search field once the panel is usable.
  useEffect(() => {
    if (!loggedIn) return;
    const t = window.setTimeout(() => inputRef.current?.focus(), 380);
    return () => window.clearTimeout(t);
  }, [loggedIn]);

  // Debounce the query.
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
        const res = await api.osuSearch(debounced, filter, sort, cur);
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
    [debounced, filter, sort],
  );

  // Run a fresh search whenever the panel is logged in or filters change.
  useEffect(() => {
    if (!loggedIn) return;
    const t = window.setTimeout(() => void runSearch(false, ""), 40);
    return () => window.clearTimeout(t);
  }, [loggedIn, runSearch]);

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
    const downloadOf = (id: number) => downloads[id];
    const footer = cursor ? (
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

    body = (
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
          <select
            className="imaps__select"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            aria-label="Статус карт"
          >
            {STATUS_FILTERS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
          <select
            className="imaps__select"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            aria-label="Сортировка"
          >
            {SORTS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
          <div className="imaps__user" title={`Вошёл как ${oauth.username ?? "osu! user"}`}>
            <span className="imaps__user-dot" />
            <span className="imaps__user-name">{oauth.username ?? "osu!"}</span>
            <button type="button" className="imaps__logout" onClick={() => void logout()}>
              Выйти
            </button>
          </div>
        </div>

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
                Попробуй изменить запрос, статус или сортировку.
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
                        <span>mapped by {set.creator}</span>
                        {typeof set.favourite_count === "number" && set.favourite_count > 0 && (
                          <span>♥ {fmtInt(set.favourite_count)}</span>
                        )}
                      </div>
                      <div className="mset__diffs">
                        {diffs.map((b) => {
                          const len = fmtLength(b.total_length ?? b.hit_length);
                          return (
                            <span key={b.id} className="mdiff" title={`AR ${b.ar ?? "?"} · CS ${b.cs ?? "?"}`}>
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
              {footer}
            </>
          )}
        </div>
      </>
    );
  }

  return (
    <div
      className="imaps"
      role="dialog"
      aria-label="Поиск карт osu!"
      onPointerDown={(e) => e.stopPropagation()}
    >
      {body}
      {!IS_TAURI && (
        <div className="imaps__preview-note">Превью-режим: поиск работает на мок-данных</div>
      )}
    </div>
  );
}
