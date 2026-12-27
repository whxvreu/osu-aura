import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { emit } from "@tauri-apps/api/event";
import { api, IS_TAURI, type LauncherInfo } from "../api";
import { fmtPp } from "../format";
import { dict, useLang } from "../i18n";
import { useApp, useLayout, type Lang } from "../store";
import type { DiscordPrefs, UpdateStatus } from "../types";
import logoUrl from "../../src-tauri/icons/128x128@2x.png";

const RU = {
  tagline: "Dynamic Island оверлей для osu!standard",
  minimize: "Свернуть",
  hideToTray: "Свернуть в трей — Aura продолжит работать",
  statusConnected: "osu! подключён",
  statusStarting: "osu! запущен",
  connectingSub: "подключаемся к игре…",
  statusOffline: "osu! не запущен",
  statusDemo: "Демо-режим",
  statusDemoSub: "Демо на реальных картах · osu! не нужен",
  offlineSub: (dir: string) => `osu!.exe не запущен · ${dir}`,
  offlineNoDir: "osu!.exe не найден · установи osu! или задай OSU_DIR",
  pid: (pid: number) => `pid ${pid}`,
  launchOsu: "Запустить osu!",
  launchRunning: "Перейти в osu!",
  launching: "Запускаем osu!…",
  launchHint: "Лаунчер свернётся в трей · оверлей появится поверх osu!",
  launchHintRunning: "osu! уже открыт — переключимся на его окно",
  showOverlay: "Показать оверлей",
  hideOverlay: "Скрыть оверлей",
  overlayHint: "Показать оверлей прямо сейчас поверх рабочего стола и свернуть лаунчер в трей",
  quickTitle: "Быстрые действия",
  editorTitle: "Редактор виджетов",
  editorSub: "Двигай и растягивай карточки",
  editorDoneTitle: "Завершить редактирование",
  editorDoneSub: "Вернуться к обычному оверлею",
  searchTitle: "Поиск карт",
  searchSub: "Карты, профили и лидерборды",
  analyzerTitle: "Анализатор ошибок",
  analyzerSub: "Разбор по нотам и совет по области планшета",
  demoTitle: "Демо-режим",
  demoSub: "Показать оверлей без osu!",
  discordTitle: "Discord Rich Presence",
  discordSub: "Активность Aura в Discord",
  settingsTitle: "Настройки",
  holdLabel: "Удержание острова",
  holdHint: "Сколько держать ЛКМ на острове, чтобы раскрыть панель",
  sec: (v: string) => `${v} с`,
  langLabel: "Язык",
  langRu: "Русский",
  langEn: "English",
  updates: "Обновления",
  checkUpdate: "Проверить обновления",
  updChecking: "Проверяем…",
  updUptodate: "последняя версия",
  updDownloading: (p: string) => `загрузка ${p}`,
  updInstalling: "установка…",
  updError: "ошибка обновления",
  tips: "Удерживай ЛКМ на острове — раскроется панель · Ctrl+Alt+O — редактор",
  footerTray: "Aura остаётся в трее",
  toastLaunching: "Запускаем osu!…",
  toastAlreadyRunning: "osu! уже запущен — переходим в окно игры",
  toastEditor: "Режим редактора включён — нажми «Готово» или Esc, чтобы выйти",
  errNotFound: "osu!.exe не найден. Установи osu! или задай переменную OSU_DIR.",
  errLaunch: "Не удалось запустить osu!:",
  acc: "ACC",
  combo: "COMBO",
  pp: "LIVE PP",
};

const EN: typeof RU = {
  tagline: "Dynamic Island overlay for osu!standard",
  minimize: "Minimize",
  hideToTray: "Hide to tray — Aura keeps running",
  statusConnected: "osu! connected",
  statusStarting: "osu! is running",
  connectingSub: "connecting to the game…",
  statusOffline: "osu! is not running",
  statusDemo: "Demo mode",
  statusDemoSub: "Demo play on real beatmaps · no osu! needed",
  offlineSub: (dir: string) => `osu!.exe is not running · ${dir}`,
  offlineNoDir: "osu!.exe not found · install osu! or set OSU_DIR",
  pid: (pid: number) => `pid ${pid}`,
  launchOsu: "Launch osu!",
  launchRunning: "Switch to osu!",
  launching: "Launching osu!…",
  launchHint: "The launcher hides to tray · the overlay shows up over osu!",
  launchHintRunning: "osu! is already open — bringing its window to front",
  showOverlay: "Show overlay",
  hideOverlay: "Hide overlay",
  overlayHint: "Show the overlay right now over the desktop and hide the launcher to tray",
  quickTitle: "Quick actions",
  editorTitle: "Widget editor",
  editorSub: "Move and resize the cards",
  editorDoneTitle: "Finish editing",
  editorDoneSub: "Back to the normal overlay",
  searchTitle: "Beatmap search",
  searchSub: "Beatmaps, profiles & leaderboards",
  analyzerTitle: "Error analyzer",
  analyzerSub: "Per-note review and tablet area advice",
  demoTitle: "Demo mode",
  demoSub: "Preview the overlay without osu!",
  discordTitle: "Discord Rich Presence",
  discordSub: "Show Aura activity in Discord",
  settingsTitle: "Settings",
  holdLabel: "Island hold time",
  holdHint: "How long to hold LMB on the island to expand the panel",
  sec: (v: string) => `${v} s`,
  langLabel: "Language",
  langRu: "Русский",
  langEn: "English",
  updates: "Updates",
  checkUpdate: "Check for updates",
  updChecking: "Checking…",
  updUptodate: "up to date",
  updDownloading: (p: string) => `downloading ${p}`,
  updInstalling: "installing…",
  updError: "update error",
  tips: "Hold LMB on the island to expand it · Ctrl+Alt+O — layout editor",
  footerTray: "Aura stays in the tray",
  toastLaunching: "Launching osu!…",
  toastAlreadyRunning: "osu! is already running — switching to the game",
  toastEditor: "Editor mode is on — press Done or Esc to exit",
  errNotFound: "osu!.exe was not found. Install osu! or set the OSU_DIR variable.",
  errLaunch: "Could not launch osu!:",
  acc: "ACC",
  combo: "COMBO",
  pp: "LIVE PP",
};

const PlayIcon = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
    <path d="M8 5.4v13.2c0 .8.9 1.3 1.6.9l10.2-6.6c.6-.4.6-1.3 0-1.7L9.6 4.5C8.9 4.1 8 4.6 8 5.4Z" fill="currentColor" />
  </svg>
);

const ArrowIcon = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
    <path d="M5 12h13M13 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const SlidersIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
    <path d="M4 7h9M17 7h3M4 17h3M11 17h9M4 12h16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    <circle cx="15" cy="7" r="2.2" fill="currentColor" />
    <circle cx="9" cy="17" r="2.2" fill="currentColor" />
  </svg>
);

const SearchIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
    <circle cx="11" cy="11" r="6.4" fill="none" stroke="currentColor" strokeWidth="2.1" />
    <path d="m16 16 4.4 4.4" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" />
  </svg>
);

const TargetIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
    <circle cx="12" cy="12" r="7.2" fill="none" stroke="currentColor" strokeWidth="2" />
    <circle cx="12" cy="12" r="2.4" fill="currentColor" />
    <path d="M12 2.2v2.6M12 19.2v2.6M2.2 12h2.6M19.2 12h2.6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
  </svg>
);

const SparkIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
    <path d="M12 3.2 13.9 9l5.8 1.9-5.8 1.9L12 18.6l-1.9-5.8L4.3 10.9 10.1 9 12 3.2Z" fill="currentColor" />
    <path d="m18.6 16.2.8 2.4 2.4.8-2.4.8-.8 2.4-.8-2.4-2.4-.8 2.4-.8.8-2.4Z" fill="currentColor" opacity=".7" />
  </svg>
);

const WaveIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
    <path d="M4 10v4M8 6v12M12 8v8M16 4v16M20 10v4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
  </svg>
);

const RefreshIcon = () => (
  <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
    <path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4.5v4h-4" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const MinusIcon = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
    <path d="M6 12h12" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
  </svg>
);

const CloseIcon = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
    <path d="m7 7 10 10M17 7 7 17" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
  </svg>
);

const EyeIcon = () => (
  <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
    <path
      d="M2.6 12S6.2 5.6 12 5.6 21.4 12 21.4 12 17.8 18.4 12 18.4 2.6 12 2.6 12Z"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinejoin="round"
    />
    <circle cx="12" cy="12" r="2.7" fill="currentColor" />
  </svg>
);

const EyeOffIcon = () => (
  <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
    <path
      d="M2.6 12S6.2 5.6 12 5.6 21.4 12 21.4 12 17.8 18.4 12 18.4 2.6 12 2.6 12Z"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinejoin="round"
      opacity=".55"
    />
    <path d="m4.5 4.5 15 15" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
  </svg>
);

interface Toast {
  msg: string;
  kind: "info" | "ok" | "error";
}

function IconTile({
  tone,
  children,
}: {
  tone: "pink" | "blue" | "purple" | "cyan" | "green";
  children: ReactNode;
}) {
  return <span className={`qcard__icon qcard__icon--${tone}`}>{children}</span>;
}

function Switch({ on }: { on: boolean }) {
  return (
    <span className={`qcard__switch ${on ? "is-on" : ""}`} aria-hidden="true">
      <span className="qcard__knob" />
    </span>
  );
}

export function Launcher() {
  const T = dict(useLang(), RU, EN);
  const snapshot = useApp((s) => s.snapshot);
  const setSnapshot = useApp((s) => s.setSnapshot);
  const editMode = useApp((s) => s.editMode);
  const setEditMode = useApp((s) => s.setEditMode);
  const avatar = useApp((s) => s.avatar);
  const setAvatar = useApp((s) => s.setAvatar);
  const lang = useLang();
  const setLang = useLayout((s) => s.setLang);
  const holdMs = useLayout((s) => s.holdMs);
  const setHoldMs = useLayout((s) => s.setHoldMs);

  const [info, setInfo] = useState<LauncherInfo | null>(null);
  const [ver, setVer] = useState("");
  const [upd, setUpd] = useState<UpdateStatus | null>(null);
  const [discord, setDiscord] = useState<DiscordPrefs | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);
  const [ready, setReady] = useState(false);

  const showToast = useCallback((msg: string, kind: Toast["kind"] = "info") => {
    setToast({ msg, kind });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3800);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Live snapshot + edit-mode state from the backend.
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
      .getSnapshot()
      .then((s) => {
        if (!alive) return;
        setSnapshot(s);
        setEditMode(s.editMode);
        setReady(true);
      })
      .catch(() => setReady(true));
    add(api.onState((s) => setSnapshot(s)));
    add(api.onEditMode((v) => setEditMode(v)));
    return () => {
      alive = false;
      offs.forEach((fn) => fn());
    };
  }, [setEditMode, setSnapshot]);

  // Avatar is fetched separately from the snapshot by player uid.
  const playerUid = snapshot.player.uid;
  useEffect(() => {
    let alive = true;
    const load = () => {
      api
        .getAvatar(playerUid)
        .then((a) => {
          if (alive) setAvatar(a);
        })
        .catch(() => {});
    };
    load();
    const sub = api.onAvatar(load);
    return () => {
      alive = false;
      sub.then((fn) => fn()).catch(() => {});
    };
  }, [playerUid, setAvatar]);

  // osu! install / process info (polled so the button flips once the game is up).
  const refreshInfo = useCallback(() => {
    api
      .launcherInfo()
      .then(setInfo)
      .catch(() => {});
  }, []);

  useEffect(() => {
    refreshInfo();
    const t = window.setInterval(refreshInfo, 1500);
    window.addEventListener("focus", refreshInfo);
    return () => {
      window.clearInterval(t);
      window.removeEventListener("focus", refreshInfo);
    };
  }, [refreshInfo]);

  // Version, update status, Discord preferences.
  useEffect(() => {
    if (!IS_TAURI) {
      setVer("1.1.1");
      return;
    }
    api.appVersion().then(setVer).catch(() => {});
    api.updateStatus().then(setUpd).catch(() => {});
    let alive = true;
    let off: (() => void) | null = null;
    api
      .onUpdateStatus((s) => {
        if (alive) setUpd(s);
      })
      .then((fn) => {
        if (alive) off = fn;
        else fn();
      })
      .catch(() => {});
    return () => {
      alive = false;
      off?.();
    };
  }, []);

  useEffect(() => {
    api
      .getDiscordPrefs()
      .then(setDiscord)
      .catch(() => {});
  }, []);

  const running = Boolean(info?.running) || snapshot.connected;
  const overlayPinned = Boolean(info?.overlayPinned);
  const demo = snapshot.demo;
  const map = snapshot.map;
  const gp = snapshot.gameplay;
  const player = snapshot.player;

  const status = useMemo(() => {
    if (demo) {
      return { kind: "demo" as const, title: T.statusDemo, sub: T.statusDemoSub };
    }
    if (snapshot.connected) {
      const parts = [snapshot.player.name];
      if (info?.pid) parts.push(T.pid(info.pid));
      return { kind: "online" as const, title: T.statusConnected, sub: parts.join(" · ") };
    }
    if (running) {
      const parts = [info?.pid ? T.pid(info.pid) : "", T.connectingSub].filter(Boolean);
      return {
        kind: "connecting" as const,
        title: T.statusStarting,
        sub: parts.join(" · "),
      };
    }
    return {
      kind: "offline" as const,
      title: T.statusOffline,
      sub: info?.osuDir ? T.offlineSub(info.osuDir) : T.offlineNoDir,
    };
  }, [demo, running, snapshot.connected, snapshot.player.name, info, T]);

  const onLaunch = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await api.launchOsu();
      refreshInfo();
      if (res.alreadyRunning) {
        showToast(T.toastAlreadyRunning, "info");
      } else {
        showToast(T.toastLaunching, "ok");
        window.setTimeout(() => void api.hideLauncher(), 1100);
      }
    } catch (e) {
      const raw = String(e ?? "");
      if (raw.includes("osu_not_found")) showToast(T.errNotFound, "error");
      else showToast(`${T.errLaunch} ${raw.replace(/^spawn:/, "")}`, "error");
    } finally {
      setBusy(false);
    }
  };

  const onToggleOverlay = async () => {
    try {
      if (overlayPinned) await api.hideOverlay();
      else await api.showOverlay();
      refreshInfo();
    } catch (e) {
      showToast(String(e), "error");
    }
  };

  const onToggleDemo = async () => {
    const next = !snapshot.demo;
    try {
      await api.setDemo(next);
      if (next) {
        // Enabling the demo should show the overlay immediately.
        window.setTimeout(() => void api.showOverlay(), 140);
      }
    } catch (e) {
      showToast(String(e), "error");
    }
  };

  const onEditor = async () => {
    const next = !editMode;
    try {
      await api.setEditMode(next);
      if (next) {
        showToast(T.toastEditor, "ok");
        window.setTimeout(() => void api.minimizeLauncher(), 260);
      }
    } catch {
      // ignored
    }
  };

  const onSearch = async () => {
    try {
      // The search panel lives in the idle island; demo gameplay would close it right away.
      if (snapshot.demo) await api.setDemo(false);
      await api.openSearchFromLauncher();
      window.setTimeout(() => void api.minimizeLauncher(), 320);
    } catch (e) {
      showToast(String(e), "error");
    }
  };

  const onAnalyzer = async () => {
    try {
      await api.openAnalyzer();
    } catch (e) {
      showToast(String(e), "error");
    }
  };

  const onToggleDiscord = async () => {
    const base: DiscordPrefs = discord ?? { enabled: true, suppressOsuRp: true, appId: null };
    const next = { ...base, enabled: !base.enabled };
    setDiscord(next);
    try {
      await api.setDiscordPrefs(next);
    } catch {
      setDiscord(base);
    }
  };

  const onHold = (seconds: number) => {
    const ms = Math.round(seconds * 1000);
    setHoldMs(ms);
    void api.setHoldMs(ms);
  };

  const onChangeLang = (next: Lang) => {
    if (next === lang) return;
    setLang(next);
    if (IS_TAURI) void emit("lang-changed", next).catch(() => {});
  };

  const updateText = (() => {
    if (!upd || upd.phase === "idle") return "";
    switch (upd.phase) {
      case "checking":
        return T.updChecking;
      case "uptodate":
        return T.updUptodate;
      case "downloading":
        return T.updDownloading(upd.percent != null ? `${upd.percent}%` : "");
      case "installing":
        return T.updInstalling;
      case "error":
        return T.updError;
      default:
        return "";
    }
  })();

  const updBusy = upd?.phase === "checking" || upd?.phase === "downloading" || upd?.phase === "installing";

  const liveStats = map && gp.active && !gp.paused ? (
    <div className="launcher__livestats">
      <div className="launcher__stat">
        <span className="launcher__stat-label">{T.acc}</span>
        <span className="launcher__stat-value">{gp.accuracy.toFixed(2)}%</span>
      </div>
      <div className="launcher__stat">
        <span className="launcher__stat-label">{T.combo}</span>
        <span className="launcher__stat-value">
          {gp.combo}
          <em>x</em>
        </span>
      </div>
      <div className="launcher__stat">
        <span className="launcher__stat-label">{T.pp}</span>
        <span className="launcher__stat-value is-pp">
          {fmtPp(gp.pp?.live)}
          <em>pp</em>
        </span>
      </div>
    </div>
  ) : null;

  return (
    <div className={`launcher ${ready ? "is-ready" : ""}`}>
      <div className="launcher__card">
        <div className="launcher__bg" aria-hidden="true" />
        <div className="launcher__dots" aria-hidden="true" />

        <header className="launcher__head">
          <div className="launcher__brand" data-tauri-drag-region>
            <div className="launcher__logo">
              <img src={logoUrl} alt="" draggable={false} />
            </div>
            <div className="launcher__brand-text" data-tauri-drag-region>
              <div className="launcher__name" data-tauri-drag-region>
                osu! <span>Aura</span>
              </div>
              <div className="launcher__tagline" data-tauri-drag-region>
                {T.tagline}
              </div>
            </div>
          </div>
          <div className="launcher__winbtns">
            <button
              type="button"
              className="launcher__winbtn"
              title={T.minimize}
              aria-label={T.minimize}
              onClick={() => void api.minimizeLauncher()}
            >
              <MinusIcon />
            </button>
            <button
              type="button"
              className="launcher__winbtn launcher__winbtn--close"
              title={T.hideToTray}
              aria-label={T.hideToTray}
              onClick={() => void api.hideLauncher()}
            >
              <CloseIcon />
            </button>
          </div>
        </header>

        <section className={`lstatus lstatus--${status.kind}`}>
          <div className="lstatus__avatar">
            {avatar ? (
              <img src={avatar} alt="" draggable={false} />
            ) : (
              <span>{(player.name || "?").slice(0, 1).toUpperCase()}</span>
            )}
            <span className="lstatus__ring" aria-hidden="true" />
          </div>
          <div className="lstatus__text">
            <div className="lstatus__line">
              <span className="lstatus__dot" aria-hidden="true" />
              <span className="lstatus__title">{status.title}</span>
              {info?.pid && !demo && snapshot.connected ? (
                <span className="lstatus__chip">{T.pid(info.pid)}</span>
              ) : null}
              {demo ? <span className="lstatus__chip is-demo">DEMO</span> : null}
            </div>
            {map ? (
              <div className="lstatus__track" title={`${map.artist} — ${map.title} [${map.version}]`}>
                <span className="lstatus__track-main">
                  {map.artist} — <b>{map.title}</b>
                </span>
                <span className="lstatus__track-diff">[{map.version}]</span>
              </div>
            ) : null}
            <div className="lstatus__sub" title={status.sub}>
              {status.sub}
            </div>
          </div>
          {liveStats}
        </section>

        <button
          type="button"
          className={`lbtn ${running ? "lbtn--running" : ""} ${busy ? "is-busy" : ""}`}
          onClick={() => void onLaunch()}
          disabled={busy}
        >
          <span className="lbtn__icon">
            {busy ? <span className="lbtn__spinner" aria-hidden="true" /> : <PlayIcon />}
          </span>
          <span className="lbtn__label">{busy ? T.launching : running ? T.launchRunning : T.launchOsu}</span>
          <span className="lbtn__arrow">
            <ArrowIcon />
          </span>
        </button>
        <div className="lbtn__hint">{running ? T.launchHintRunning : T.launchHint}</div>
        <button
          type="button"
          className={`lbtn2 ${overlayPinned ? "is-on" : ""}`}
          onClick={() => void onToggleOverlay()}
          title={T.overlayHint}
        >
          {overlayPinned ? <EyeOffIcon /> : <EyeIcon />}
          <span>{overlayPinned ? T.hideOverlay : T.showOverlay}</span>
        </button>

        <div className="lsec">{T.quickTitle}</div>
        <div className="launcher__grid">
          <button
            type="button"
            className={`qcard ${editMode ? "is-active" : ""}`}
            onClick={() => void onEditor()}
            title={editMode ? T.editorDoneSub : T.editorSub}
          >
            <IconTile tone="blue">
              <SlidersIcon />
            </IconTile>
            <span className="qcard__text">
              <span className="qcard__title">{editMode ? T.editorDoneTitle : T.editorTitle}</span>
              <span className="qcard__sub">{editMode ? T.editorDoneSub : T.editorSub}</span>
            </span>
            <span className="qcard__kbd">Ctrl+Alt+O</span>
          </button>

          <button
            type="button"
            className="qcard"
            onClick={() => void onAnalyzer()}
            title={T.analyzerSub}
          >
            <IconTile tone="green">
              <TargetIcon />
            </IconTile>
            <span className="qcard__text">
              <span className="qcard__title">{T.analyzerTitle}</span>
              <span className="qcard__sub">{T.analyzerSub}</span>
            </span>
          </button>

          <button type="button" className="qcard" onClick={() => void onSearch()} title={T.searchSub}>
            <IconTile tone="pink">
              <SearchIcon />
            </IconTile>
            <span className="qcard__text">
              <span className="qcard__title">{T.searchTitle}</span>
              <span className="qcard__sub">{T.searchSub}</span>
            </span>
          </button>

          <button
            type="button"
            className={`qcard qcard--toggle ${demo ? "is-active" : ""}`}
            onClick={() => void onToggleDemo()}
            aria-pressed={demo}
            title={T.demoSub}
          >
            <IconTile tone="purple">
              <SparkIcon />
            </IconTile>
            <span className="qcard__text">
              <span className="qcard__title">{T.demoTitle}</span>
              <span className="qcard__sub">{T.demoSub}</span>
            </span>
            <Switch on={demo} />
          </button>

          <button
            type="button"
            className={`qcard qcard--toggle ${discord?.enabled ? "is-active" : ""}`}
            onClick={() => void onToggleDiscord()}
            aria-pressed={Boolean(discord?.enabled)}
            title={T.discordSub}
          >
            <IconTile tone="cyan">
              <WaveIcon />
            </IconTile>
            <span className="qcard__text">
              <span className="qcard__title">{T.discordTitle}</span>
              <span className="qcard__sub">{T.discordSub}</span>
            </span>
            <Switch on={Boolean(discord?.enabled)} />
          </button>
        </div>

        <section className="lset">
          <div className="lset__title">{T.settingsTitle}</div>
          <label className="lset__row" title={T.holdHint}>
            <span className="lset__label">{T.holdLabel}</span>
            <input
              type="range"
              min={0.3}
              max={2}
              step={0.1}
              value={holdMs / 1000}
              onChange={(e) => onHold(Number(e.target.value))}
              aria-label={T.holdLabel}
              style={{ "--fill": `${((holdMs / 1000 - 0.3) / 1.7) * 100}%` } as CSSProperties}
            />
            <span className="lset__val">{T.sec((holdMs / 1000).toFixed(1))}</span>
          </label>
          <div className="lset__row">
            <span className="lset__label">{T.langLabel}</span>
            <div className="lset__langs" role="group" aria-label={T.langLabel}>
              <button
                type="button"
                className={`lset__lang ${lang === "ru" ? "is-active" : ""}`}
                aria-pressed={lang === "ru"}
                onClick={() => onChangeLang("ru")}
              >
                {T.langRu}
              </button>
              <button
                type="button"
                className={`lset__lang ${lang === "en" ? "is-active" : ""}`}
                aria-pressed={lang === "en"}
                onClick={() => onChangeLang("en")}
              >
                {T.langEn}
              </button>
            </div>
          </div>
        </section>

        <div className="ltips">{T.tips}</div>

        <footer className="launcher__foot">
          <div className="launcher__ver">
            <span className="launcher__ver-dot" aria-hidden="true" />
            v{ver || "—"} · {T.footerTray}
          </div>
          <div className="launcher__upd">
            {updateText ? <span className={`launcher__updtext is-${upd?.phase}`}>{updateText}</span> : null}
            <button
              type="button"
              className="launcher__updbtn"
              disabled={updBusy}
              onClick={() => void api.checkUpdate()}
              title={T.updates}
            >
              <RefreshIcon />
              {T.checkUpdate}
            </button>
          </div>
        </footer>

        {toast ? (
          <div className={`ltoast ltoast--${toast.kind}`} role="status">
            {toast.msg}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export default Launcher;
