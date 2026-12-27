import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { useShallow } from "zustand/react/shallow";
import { api, IS_TAURI } from "./api";
import { DynamicIsland } from "./components/DynamicIsland";
import { dict, useLang } from "./i18n";
import {
  AccuracyWidget,
  AnalyzerWidget,
  ComboBoxWidget,
  GradeWidget,
  HitErrorWidget,
  LivePpWidget,
  MapPpWidget,
  MapProgressWidget,
  PlayerHpWidget,
  ScoreWidget,
} from "./components/Widgets";
import {
  GRID,
  useApp,
  useLayout,
  WIDGET_IDS,
  WIDGET_META,
  WIDGET_SIZES,
  clampSize,
  type Rect,
  type Size,
  type WidgetId,
} from "./store";
import {
  DEFAULT_PALETTE,
  type Diag,
  type DiscordPrefs,
  type UpdateStatus,
} from "./types";

const RU = {
  editorTitle: "Редактор виджетов",
  statusDemo: "демо-режим",
  statusConnected: "osu! подключён",
  statusMissing: "osu! не найден",
  profile: (n: string) => `профиль «${n}»`,
  keysHint: "Alt — магниты, Shift — ось",
  grid: (n: number) => `Сетка ${n}px`,
  glow: "Свечение",
  library: "Библиотека",
  profiles: "Профили",
  settings: "Настройки",
  demo: "Демо",
  reset: "Сбросить",
  done: "Готово",
  libraryTitle: "Библиотека виджетов",
  librarySub: "Включай и выключай карточки — скрытые можно вернуть в любой момент.",
  showAll: "Показать все",
  profilesTitle: "Профили раскладки",
  profilesSub: "Сохраняй позиции, размеры и видимость виджетов для разных задач: игра, стрим, реплеи…",
  newProfilePlaceholder: "Название профиля",
  newFromCurrent: "Новый из текущей",
  activeBadge: "активный",
  profileDesc: (shown: number, total: number) =>
    `${shown} из ${total} виджетов · изменения сохраняются автоматически`,
  apply: "Применить",
  saveCurrent: "Сохранить текущую",
  saveCurrentHint: "Перезаписать профиль текущей раскладкой",
  rename: "Переименовать",
  del: "Удалить",
  delOneHint: "Нельзя удалить единственный профиль",
  delHint: "Удалить профиль",
  settingsTitle: "Настройки",
  settingsSub: "Остров и панель поиска, Discord Rich Presence и профиль игрока osu!.",
  islandCard: "Остров и панель поиска",
  holdIsland: "Удержание острова",
  holdHint: "Сколько держать ЛКМ на динамическом острове, чтобы он раскрылся",
  panelW: "Ширина панели",
  panelWHint: "Ширина панели поиска карт",
  panelH: "Высота панели",
  panelHHint: "Высота панели поиска карт",
  px: (v: number) => `${v} px`,
  sec: (v: string) => `${v} с`,
  discordCard: "Discord Rich Presence",
  discordRp: "Discord RP",
  suppressOsu: "Убрать активность osu!",
  discordIdLabel: "Discord Application ID",
  discordHint:
    "ID приложения из discord.com/developers/applications. Картинки активности (большая и мини-иконка — логотип Aura) подставляются автоматически. «Убрать активность osu!» выключает DiscordRichPresence в конфиге osu! — применится после выхода игры.",
  osuCard: "Профиль osu!",
  uid: "osu! UID",
  nick: "Ник",
  uidPlaceholder: "напр. 2",
  nickPlaceholder: "из osu!",
  osuHint: "Аватар и имя игрока. Если UID пуст, он определяется автоматически по нику из osu!.<user>.cfg.",
  interfaceCard: "Интерфейс",
  language: "Язык",
  langRu: "Русский",
  langEn: "English",
  updatesCard: "Обновления",
  currentVersion: "Текущая версия",
  checkUpdates: "Проверить обновления",
  updChecking: "Проверяем обновления…",
  updIdle: "Автопроверка при запуске и раз в 6 часов (репозиторий whxvreu/osu-aura).",
  updUptodate: (v: string) => `Установлена последняя версия${v ? ` (${v})` : ""}.`,
  updDownloading: (v: string, p: string) => `Скачиваем обновление ${v}… ${p}`,
  updInstalling: (v: string) => `Устанавливаем ${v} и перезапускаем Aura…`,
  updError: (e: string) => `Ошибка обновления: ${e}`,
  savedUid: (v: string) => `UID ${v}`,
  savedUidOk: "UID сохранён",
  savedDefaultAvatar: "Аватар по умолчанию",
  savedName: "Ник сохранён",
  savedDefaultName: "Ник по умолчанию",
  savedDiscordId: "Discord ID сохранён",
  saveFailed: "Не удалось сохранить",
  wd_accuracy: "Кольцо точности и счётчик хитов",
  wd_grade: "Текущая оценка: SS / S / A…",
  wd_combo: "Комбо и прогресс до максимума карты",
  wd_mappp: "Сколько PP даст выбранная карта (SS FC)",
  wd_livepp: "Компактный PP на лету во время игры",
  wd_score: "Счёт, точность, комбо, грейд",
  wd_hiterror: "График ошибок попаданий и UR",
  wd_analyzer: "Разбор ошибок по нотам и совет по области планшета",
  wd_playerhp: "Аватар, ник и полоса здоровья",
  wd_progress: "Карта, звёзды, BPM, время и хиты",
  resizeHint: "Потяни, чтобы изменить размер",
  closeSearch: "Закрыть поиск карт",
  closeEsc: "Закрыть (Esc)",
};

const EN: typeof RU = {
  editorTitle: "Widget editor",
  statusDemo: "demo mode",
  statusConnected: "osu! connected",
  statusMissing: "osu! not found",
  profile: (n: string) => `profile “${n}”`,
  keysHint: "Alt — magnets, Shift — axis lock",
  grid: (n: number) => `Grid ${n}px`,
  glow: "Glow",
  library: "Library",
  profiles: "Profiles",
  settings: "Settings",
  demo: "Demo",
  reset: "Reset",
  done: "Done",
  libraryTitle: "Widget library",
  librarySub: "Toggle cards on and off — hidden widgets can be restored at any time.",
  showAll: "Show all",
  profilesTitle: "Layout profiles",
  profilesSub: "Save widget positions, sizes and visibility for different tasks: play, stream, replays…",
  newProfilePlaceholder: "Profile name",
  newFromCurrent: "New from current",
  activeBadge: "active",
  profileDesc: (shown: number, total: number) =>
    `${shown} of ${total} widgets · changes are saved automatically`,
  apply: "Apply",
  saveCurrent: "Save current",
  saveCurrentHint: "Overwrite the profile with the current layout",
  rename: "Rename",
  del: "Delete",
  delOneHint: "The last profile cannot be deleted",
  delHint: "Delete profile",
  settingsTitle: "Settings",
  settingsSub: "Island & search panel, Discord Rich Presence and osu! player profile.",
  islandCard: "Island & search panel",
  holdIsland: "Island hold time",
  holdHint: "How long to hold LMB on the Dynamic Island to expand it",
  panelW: "Panel width",
  panelWHint: "Beatmap search panel width",
  panelH: "Panel height",
  panelHHint: "Beatmap search panel height",
  px: (v: number) => `${v} px`,
  sec: (v: string) => `${v} s`,
  discordCard: "Discord Rich Presence",
  discordRp: "Discord RP",
  suppressOsu: "Hide osu! activity",
  discordIdLabel: "Discord Application ID",
  discordHint:
    "Application ID from discord.com/developers/applications. Activity images (large and mini-icon are the Aura logo) are resolved automatically. “Hide osu! activity” turns off DiscordRichPresence in the osu! config — takes effect after osu! exits.",
  osuCard: "osu! profile",
  uid: "osu! UID",
  nick: "Nickname",
  uidPlaceholder: "e.g. 2",
  nickPlaceholder: "from osu!",
  osuHint: "Player avatar and name. If UID is empty it is resolved automatically from the nickname in osu!.<user>.cfg.",
  interfaceCard: "Interface",
  language: "Language",
  langRu: "Русский",
  langEn: "English",
  updatesCard: "Updates",
  currentVersion: "Current version",
  checkUpdates: "Check for updates",
  updChecking: "Checking for updates…",
  updIdle: "Auto-check on launch and every 6 hours (repository whxvreu/osu-aura).",
  updUptodate: (v: string) => `You are on the latest version${v ? ` (${v})` : ""}.`,
  updDownloading: (v: string, p: string) => `Downloading update ${v}… ${p}`,
  updInstalling: (v: string) => `Installing ${v} and restarting Aura…`,
  updError: (e: string) => `Update error: ${e}`,
  savedUid: (v: string) => `UID ${v}`,
  savedUidOk: "UID saved",
  savedDefaultAvatar: "Default avatar",
  savedName: "Nickname saved",
  savedDefaultName: "Default nickname",
  savedDiscordId: "Discord ID saved",
  saveFailed: "Failed to save",
  wd_accuracy: "Accuracy ring and hit counter",
  wd_grade: "Current grade: SS / S / A…",
  wd_combo: "Combo and progress to beatmap max combo",
  wd_mappp: "PP the selected beatmap gives (SS FC)",
  wd_livepp: "Compact live PP while playing",
  wd_score: "Score, accuracy, combo, grade",
  wd_hiterror: "Hit error plot and UR",
  wd_analyzer: "Per-note error review and tablet area advice",
  wd_playerhp: "Avatar, nickname and HP bar",
  wd_progress: "Beatmap, stars, BPM, time and hits",
  resizeHint: "Drag to resize",
  closeSearch: "Close beatmap search",
  closeEsc: "Close (Esc)",
};

interface Guides {
  v: number | null;
  h: number | null;
}

const ALIGN_THRESHOLD = 8;

/** Live modifier state for the edit-mode dragging (Alt = magnets, Shift = axis lock). */
const modKeys = { alt: false, shift: false };

function installModKeys(): () => void {
  const sync = (e: KeyboardEvent) => {
    modKeys.alt = e.altKey;
    modKeys.shift = e.shiftKey;
  };
  const reset = () => {
    modKeys.alt = false;
    modKeys.shift = false;
  };
  window.addEventListener("keydown", sync, true);
  window.addEventListener("keyup", sync, true);
  window.addEventListener("blur", reset);
  return () => {
    window.removeEventListener("keydown", sync, true);
    window.removeEventListener("keyup", sync, true);
    window.removeEventListener("blur", reset);
  };
}

/**
 * Snaps a dragged widget: optional 20px grid, viewport clamp and — only while
 * Alt is held (`magnetX` / `magnetY`) — magnetic alignment to screen edges,
 * screen centre and other widgets' edges/centres. Guides appear only for axes
 * that actually snapped.
 */
function computeSnap(
  id: WidgetId,
  rawX: number,
  rawY: number,
  grid: boolean,
  W: number,
  H: number,
  pos: Record<WidgetId, Rect>,
  sizes: Record<WidgetId, Size>,
  visible: Record<WidgetId, boolean>,
  magnetX: boolean,
  magnetY: boolean,
  frozenX: boolean,
  frozenY: boolean,
): { x: number; y: number; guides: Guides } {
  const size = sizes[id];
  const clampX = (v: number) => Math.max(0, Math.min(W - size.w, v));
  const clampY = (v: number) => Math.max(0, Math.min(H - size.h, v));

  let guideV: number | null = null;
  let guideH: number | null = null;

  const magnetTargets = (magnetX || magnetY) && {
    v: magnetX
      ? [0, W / 2, W, ...WIDGET_IDS.flatMap((other) =>
          other === id || visible[other] === false
            ? []
            : [pos[other].x, pos[other].x + sizes[other].w / 2, pos[other].x + sizes[other].w],
        )]
      : [],
    h: magnetY
      ? [0, H / 2, H, ...WIDGET_IDS.flatMap((other) =>
          other === id || visible[other] === false
            ? []
            : [pos[other].y, pos[other].y + sizes[other].h / 2, pos[other].y + sizes[other].h],
        )]
      : [],
  };

  // Magnets are evaluated on the raw (un-gridded) cursor position so they win
  // over the grid; without a magnet hit the axis falls back to grid rounding.
  // The axis locked by Shift keeps the widget's exact origin (no grid rounding).
  let x = rawX;
  if (magnetTargets && magnetX) {
    let best = ALIGN_THRESHOLD + 0.001;
    let snapped: number | null = null;
    for (const own of [0, size.w / 2, size.w]) {
      for (const t of magnetTargets.v) {
        const d = Math.abs(rawX + own - t);
        if (d < best) {
          best = d;
          snapped = t - own;
          guideV = t;
        }
      }
    }
    if (snapped != null && Math.abs(clampX(snapped) - snapped) < 0.5) {
      x = snapped;
    } else {
      guideV = null;
      if (grid && !frozenX) x = Math.round(rawX / GRID) * GRID;
    }
  } else if (grid && !frozenX) {
    x = Math.round(rawX / GRID) * GRID;
  }
  x = clampX(x);

  let y = rawY;
  if (magnetTargets && magnetY) {
    let best = ALIGN_THRESHOLD + 0.001;
    let snapped: number | null = null;
    for (const own of [0, size.h / 2, size.h]) {
      for (const t of magnetTargets.h) {
        const d = Math.abs(rawY + own - t);
        if (d < best) {
          best = d;
          snapped = t - own;
          guideH = t;
        }
      }
    }
    if (snapped != null && Math.abs(clampY(snapped) - snapped) < 0.5) {
      y = snapped;
    } else {
      guideH = null;
      if (grid && !frozenY) y = Math.round(rawY / GRID) * GRID;
    }
  } else if (grid && !frozenY) {
    y = Math.round(rawY / GRID) * GRID;
  }
  y = clampY(y);

  return { x: Math.round(x), y: Math.round(y), guides: { v: guideV, h: guideH } };
}

interface ShellProps {
  id: WidgetId;
  editMode: boolean;
  playing: boolean;
  hasMap: boolean;
  resultMode: boolean;
  onGuides: (g: Guides) => void;
  children: () => ReactNode;
}

function WidgetShell({ id, editMode, playing, hasMap, resultMode, onGuides, children }: ShellProps) {
  const T = dict(useLang(), RU, EN);
  const pos = useLayout((s) => s.pos[id]);
  const size = useLayout((s) => s.size[id]);
  const visible = useLayout((s) => s.visible[id]);
  const snapGrid = useLayout((s) => s.snapGrid);
  const glow = useLayout((s) => s.glow);
  const z = useLayout((s) => s.z[id]);
  const bringToFront = useLayout((s) => s.bringToFront);
  const setPos = useLayout((s) => s.setPos);
  const setSize = useLayout((s) => s.setSize);
  const persist = useLayout((s) => s.persist);
  const [dragging, setDragging] = useState(false);
  const [resizing, setResizing] = useState(false);
  const drag = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    moved: boolean;
    axis: "x" | "y" | null;
  } | null>(null);
  const resize = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originW: number;
    originH: number;
    changed: boolean;
  } | null>(null);

  const eff = size;
  const base = WIDGET_SIZES[id];
  const fit = Math.max(0.5, Math.min(2.8, Math.min(eff.w / base.w, eff.h / base.h)));

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!editMode) return;
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    bringToFront(id);
    drag.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: pos.x,
      originY: pos.y,
      moved: false,
      axis: null,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    if (!d.moved && Math.abs(dx) + Math.abs(dy) < 3) return;
    d.moved = true;
    let rawX = d.originX + dx;
    let rawY = d.originY + dy;
    // Shift locks movement to the dominant axis (picked once per hold).
    if (modKeys.shift) {
      if (!d.axis) {
        if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
          d.axis = Math.abs(dx) >= Math.abs(dy) ? "x" : "y";
        }
      }
      if (d.axis === "x") rawY = d.originY;
      else if (d.axis === "y") rawX = d.originX;
    } else {
      d.axis = null;
    }
    const st = useLayout.getState();
    const magnet = modKeys.alt;
    const snapped = computeSnap(
      id,
      rawX,
      rawY,
      snapGrid,
      window.innerWidth,
      window.innerHeight,
      st.pos,
      st.size,
      st.visible,
      magnet && d.axis !== "y",
      magnet && d.axis !== "x",
      d.axis === "y",
      d.axis === "x",
    );
    setPos(id, { x: snapped.x, y: snapped.y });
    onGuides(snapped.guides);
  };

  const finishDrag = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    drag.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // capture may already be gone
    }
    setDragging(false);
    onGuides({ v: null, h: null });
    if (d.moved) persist();
  };

  const onResizeDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!editMode || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    bringToFront(id);
    resize.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originW: size.w,
      originH: size.h,
      changed: false,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
    setResizing(true);
  };

  const onResizeMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const r = resize.current;
    if (!r || r.pointerId !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    const dx = e.clientX - r.startX;
    const dy = e.clientY - r.startY;
    let nw = r.originW + dx;
    let nh = r.originH + dy;
    if (snapGrid) {
      nw = Math.round(nw / GRID) * GRID;
      nh = Math.round(nh / GRID) * GRID;
    }
    const maxW = Math.max(80, window.innerWidth - pos.x);
    const maxH = Math.max(80, window.innerHeight - pos.y);
    const next = clampSize(
      id,
      { w: Math.min(nw, maxW), h: Math.min(nh, maxH) },
      window.innerWidth,
      window.innerHeight,
    );
    if (next.w === size.w && next.h === size.h && !r.changed) return;
    r.changed = true;
    setSize(id, next);
  };

  const finishResize = (e: ReactPointerEvent<HTMLDivElement>) => {
    const r = resize.current;
    if (!r || r.pointerId !== e.pointerId) return;
    resize.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // capture may already be gone
    }
    setResizing(false);
    if (r.changed) persist();
  };

  if (!visible) return null;

  // Outside of edit mode:
  //  - while playing: only gameplay widgets (+ compact Live PP), Map PP is hidden;
  //  - while not playing: only Map PP, and only if a beatmap is selected.
  const idleHidden =
    !editMode &&
    (id === "mappp" ? playing || !hasMap || resultMode : !playing);

  const style: CSSProperties = {
    transform: `translate3d(${pos.x}px, ${pos.y}px, 0)`,
    width: eff.w,
    height: eff.h,
    zIndex: dragging || resizing ? 100 + z : z,
  };
  const scaleStyle: CSSProperties = {
    width: eff.w / fit,
    height: eff.h / fit,
    transform: `scale(${fit})`,
  };

  return (
    <div
      className={[
        "widget",
        `widget--${id}`,
        editMode ? "widget--edit" : "",
        dragging ? "widget--dragging" : "",
        resizing ? "widget--resizing" : "",
        idleHidden ? "widget--idle-hidden" : "",
        !glow ? "noglow" : "",
      ]
        .filter(Boolean)
        .join(" ")}
      style={style}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={finishDrag}
      onPointerCancel={finishDrag}
    >
      <div className="widget__scale" style={scaleStyle}>
        {children()}
      </div>
      {editMode && (
        <>
          <div className="widget__grip" aria-hidden="true">
            <span />
            <span />
            <span />
            <span />
            <span />
            <span />
          </div>
          <div
            className="widget__resize"
            title={T.resizeHint}
            onPointerDown={onResizeDown}
            onPointerMove={onResizeMove}
            onPointerUp={finishResize}
            onPointerCancel={finishResize}
          >
            <span aria-hidden="true" />
          </div>
        </>
      )}
    </div>
  );
}

function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      className={`ebar__toggle ${checked ? "is-on" : ""}`}
      onClick={() => onChange(!checked)}
      aria-pressed={checked}
    >
      <span className="ebar__switch">
        <span className="ebar__knob" />
      </span>
      {label}
    </button>
  );
}

function EditBar({
  demo,
  connected,
  diag,
  editMode,
}: {
  demo: boolean;
  connected: boolean;
  diag: Diag | null;
  editMode: boolean;
}) {
  const snapGrid = useLayout((s) => s.snapGrid);
  const setSnapGrid = useLayout((s) => s.setSnapGrid);
  const reset = useLayout((s) => s.reset);
  const lang = useLang();
  const T = dict(lang, RU, EN);
  const setLang = useLayout((s) => s.setLang);
  const [ver, setVer] = useState("");
  const [upd, setUpd] = useState<UpdateStatus | null>(null);
  const [uid, setUid] = useState("");
  const [name, setName] = useState("");
  const [saved, setSaved] = useState<string | null>(null);
  const [libOpen, setLibOpen] = useState(false);
  const glow = useLayout((s) => s.glow);
  const setGlow = useLayout((s) => s.setGlow);
  const holdMs = useLayout((s) => s.holdMs);
  const setHoldMs = useLayout((s) => s.setHoldMs);
  const panelW = useLayout((s) => s.panelW);
  const panelH = useLayout((s) => s.panelH);
  const setPanelSize = useLayout((s) => s.setPanelSize);
  const visible = useLayout((s) => s.visible);
  const setVisible = useLayout((s) => s.setVisible);
  const profiles = useLayout((s) => s.profiles);
  const profileOrder = useLayout((s) => s.profileOrder);
  const activeProfile = useLayout((s) => s.activeProfile);
  const applyProfile = useLayout((s) => s.applyProfile);
  const createProfile = useLayout((s) => s.createProfile);
  const overwriteProfile = useLayout((s) => s.overwriteProfile);
  const renameProfile = useLayout((s) => s.renameProfile);
  const deleteProfile = useLayout((s) => s.deleteProfile);
  const [profOpen, setProfOpen] = useState(false);
  const [setOpen, setSetOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameText, setRenameText] = useState("");
  const [discord, setDiscord] = useState<DiscordPrefs | null>(null);
  const [discordId, setDiscordId] = useState("");

  useEffect(() => {
    if (!IS_TAURI) return;
    let alive = true;
    const offs: Array<() => void> = [];
    api
      .appVersion()
      .then((v) => {
        if (alive) setVer(v);
      })
      .catch(() => {});
    api
      .updateStatus()
      .then((s) => {
        if (alive) setUpd(s);
      })
      .catch(() => {});
    api
      .onUpdateStatus((s) => {
        if (alive) setUpd(s);
      })
      .then((fn) => {
        if (alive) offs.push(fn);
        else fn();
      })
      .catch(() => {});
    return () => {
      alive = false;
      offs.forEach((fn) => fn());
    };
  }, []);

  useEffect(() => {
    if (!editMode) return;
    let alive = true;
    api
      .getDiscordPrefs()
      .then((d) => {
        if (!alive) return;
        setDiscord(d);
        setDiscordId(d.appId ?? "");
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [editMode]);

  const applyDiscord = async (patch: Partial<DiscordPrefs>) => {
    const base: DiscordPrefs = discord ?? { enabled: true, suppressOsuRp: true, appId: null };
    const next = { ...base, ...patch };
    setDiscord(next);
    try {
      await api.setDiscordPrefs(next);
    } catch {
      // ignored
    }
  };

  const applyDiscordId = async () => {
    const id = discordId.trim();
    await applyDiscord({ appId: id.length > 0 ? id : null });
    setSaved(T.savedDiscordId);
  };

  useEffect(() => {
    if (!editMode) return;
    const t = window.setTimeout(() => setSaved(null), 1800);
    return () => window.clearTimeout(t);
  }, [saved, editMode]);

  useEffect(() => {
    if (!editMode) {
      setLibOpen(false);
      setProfOpen(false);
      setSetOpen(false);
      setRenaming(null);
    }
  }, [editMode]);

  if (!editMode) return null;

  const applyUid = async () => {
    const cleaned = uid.trim();
    try {
      const effective = await api.setUid(cleaned.length > 0 ? cleaned : null);
      setSaved(
        cleaned.length > 0
          ? effective
            ? T.savedUid(String(effective))
            : T.savedUidOk
          : T.savedDefaultAvatar,
      );
    } catch {
      setSaved(T.saveFailed);
    }
  };

  const applyName = async () => {
    const cleaned = name.trim();
    try {
      await api.setName(cleaned.length > 0 ? cleaned : null);
      setSaved(cleaned.length > 0 ? T.savedName : T.savedDefaultName);
      setName("");
    } catch {
      setSaved(T.saveFailed);
    }
  };

  const widgetDesc = (id: WidgetId): string => {
    switch (id) {
      case "accuracy": return T.wd_accuracy;
      case "grade": return T.wd_grade;
      case "combo": return T.wd_combo;
      case "mappp": return T.wd_mappp;
      case "livepp": return T.wd_livepp;
      case "score": return T.wd_score;
      case "hiterror": return T.wd_hiterror;
      case "analyzer": return T.wd_analyzer;
      case "playerhp": return T.wd_playerhp;
      case "progress": return T.wd_progress;
    }
  };

  return (
    <>
    <div className="ebar">
      <div className="ebar__brand">
        <span className="ebar__dot" />
        <div>
          <div className="ebar__title">{T.editorTitle}</div>
          <div className="ebar__sub">
            {demo ? T.statusDemo : connected ? T.statusConnected : T.statusMissing}
            {diag?.pid ? ` · pid ${diag.pid}` : ""}
            {` · ${T.profile(profiles[activeProfile]?.name ?? "—")} · ${T.keysHint}`}
          </div>
        </div>
      </div>

      <div className="ebar__group">
        <Toggle
          checked={snapGrid}
          onChange={(v) => setSnapGrid(v)}
          label={T.grid(GRID)}
        />
        <Toggle checked={glow} onChange={setGlow} label={T.glow} />
        <button
          type="button"
          className={`ebar__btn ${libOpen ? "is-on" : ""}`}
          onClick={() => {
            setLibOpen((v) => !v);
            setProfOpen(false);
            setSetOpen(false);
          }}
          aria-expanded={libOpen}
        >
          {T.library}
        </button>
        <button
          type="button"
          className={`ebar__btn ${profOpen ? "is-on" : ""}`}
          onClick={() => {
            setProfOpen((v) => !v);
            setLibOpen(false);
            setSetOpen(false);
          }}
          aria-expanded={profOpen}
        >
          {T.profiles}
        </button>
        <button
          type="button"
          className={`ebar__btn ${setOpen ? "is-on" : ""}`}
          onClick={() => {
            setSetOpen((v) => !v);
            setLibOpen(false);
            setProfOpen(false);
          }}
          aria-expanded={setOpen}
        >
          {T.settings}
        </button>
        <button
          type="button"
          className={`ebar__btn ${demo ? "is-on" : ""}`}
          onClick={() => void api.setDemo(!demo)}
          aria-pressed={demo}
        >
          {T.demo}
        </button>
        <button
          type="button"
          className="ebar__btn"
          onClick={() => reset(window.innerWidth, window.innerHeight)}
        >
          {T.reset}
        </button>
      </div>

      {saved && <div className="ebar__saved">{saved}</div>}

      <button
        type="button"
        className="ebar__done"
        onClick={() => void api.setEditMode(false)}
      >
        {T.done}
      </button>
    </div>
    {setOpen && (
      <div className="wlib setp">
        <div className="wlib__head">
          <div>
            <div className="wlib__title">{T.settingsTitle}</div>
            <div className="wlib__sub">{T.settingsSub}</div>
          </div>
        </div>
        <div className="setp__grid">
          <section className="setp__card">
            <div className="setp__card-title">{T.islandCard}</div>
            <label className="setp__row" title={T.holdHint}>
              <span className="setp__label">{T.holdIsland}</span>
              <input
                type="range"
                min={0.3}
                max={2}
                step={0.1}
                value={holdMs / 1000}
                onChange={(e) => setHoldMs(Math.round(Number(e.target.value) * 1000))}
                aria-label={T.holdIsland}
              />
              <span className="setp__val">{T.sec((holdMs / 1000).toFixed(1))}</span>
            </label>
            <label className="setp__row" title={T.panelWHint}>
              <span className="setp__label">{T.panelW}</span>
              <input
                type="range"
                min={560}
                max={1280}
                step={20}
                value={panelW}
                onChange={(e) => setPanelSize(Number(e.target.value), panelH)}
                aria-label={T.panelW}
              />
              <span className="setp__val">{T.px(panelW)}</span>
            </label>
            <label className="setp__row" title={T.panelHHint}>
              <span className="setp__label">{T.panelH}</span>
              <input
                type="range"
                min={400}
                max={960}
                step={20}
                value={panelH}
                onChange={(e) => setPanelSize(panelW, Number(e.target.value))}
                aria-label={T.panelH}
              />
              <span className="setp__val">{T.px(panelH)}</span>
            </label>
          </section>

          <section className="setp__card">
            <div className="setp__card-title">{T.discordCard}</div>
            <div className="setp__toggles">
              <Toggle
                checked={discord?.enabled ?? true}
                onChange={(v) => void applyDiscord({ enabled: v })}
                label={T.discordRp}
              />
              <Toggle
                checked={discord?.suppressOsuRp ?? true}
                onChange={(v) => void applyDiscord({ suppressOsuRp: v })}
                label={T.suppressOsu}
              />
            </div>
            <label className="setp__field">
              <span>{T.discordIdLabel}</span>
              <input
                value={discordId}
                onChange={(e) => setDiscordId(e.target.value.replace(/[^0-9]/g, ""))}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void applyDiscordId();
                }}
                onBlur={() => {
                  if (discordId.trim() !== (discord?.appId ?? "")) void applyDiscordId();
                }}
                placeholder="1584567020026859583"
                inputMode="numeric"
                spellCheck={false}
              />
            </label>
            <div className="setp__hint">{T.discordHint}</div>
          </section>

          <section className="setp__card">
            <div className="setp__card-title">{T.interfaceCard}</div>
            <div className="setp__row">
              <span className="setp__label">{T.language}</span>
              <div className="setp__langs" role="group" aria-label={T.language}>
                <button
                  type="button"
                  className={`setp__lang ${lang === "ru" ? "is-active" : ""}`}
                  aria-pressed={lang === "ru"}
                  onClick={() => setLang("ru")}
                >
                  {T.langRu}
                </button>
                <button
                  type="button"
                  className={`setp__lang ${lang === "en" ? "is-active" : ""}`}
                  aria-pressed={lang === "en"}
                  onClick={() => setLang("en")}
                >
                  {T.langEn}
                </button>
              </div>
            </div>
          </section>

          <section className="setp__card">
            <div className="setp__card-title">{T.updatesCard}</div>
            <div className="setp__row">
              <span className="setp__label">{T.currentVersion}</span>
              <span className="setp__version">v{ver || upd?.current || "—"}</span>
              <button
                type="button"
                className="ebar__btn"
                disabled={upd?.phase === "checking" || upd?.phase === "downloading" || upd?.phase === "installing"}
                onClick={() => void api.checkUpdate()}
              >
                {T.checkUpdates}
              </button>
            </div>
            <div className={`setp__hint setp__upd ${upd?.phase === "error" ? "is-error" : ""}`}>
              {!upd || upd.phase === "idle"
                ? T.updIdle
                : upd.phase === "checking"
                  ? T.updChecking
                  : upd.phase === "uptodate"
                    ? T.updUptodate(upd.version ?? "")
                    : upd.phase === "downloading"
                      ? T.updDownloading(upd.version ?? "", upd.percent != null ? `${upd.percent}%` : "")
                      : upd.phase === "installing"
                        ? T.updInstalling(upd.version ?? "")
                        : T.updError(upd.error ?? "?")}
            </div>
          </section>

          <section className="setp__card setp__card--wide">
            <div className="setp__card-title">{T.osuCard}</div>
            <div className="setp__fields">
              <label className="setp__field">
                <span>{T.uid}</span>
                <input
                  value={uid}
                  onChange={(e) => setUid(e.target.value.replace(/[^0-9]/g, ""))}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void applyUid();
                  }}
                  onBlur={() => {
                    if (uid.trim().length > 0) void applyUid();
                  }}
                  placeholder={T.uidPlaceholder}
                  inputMode="numeric"
                  spellCheck={false}
                />
              </label>
              <label className="setp__field">
                <span>{T.nick}</span>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void applyName();
                  }}
                  onBlur={() => {
                    if (name.trim().length > 0) void applyName();
                  }}
                  placeholder={T.nickPlaceholder}
                  spellCheck={false}
                />
              </label>
            </div>
            <div className="setp__hint">{T.osuHint}</div>
          </section>
        </div>
      </div>
    )}
    {libOpen && (
      <div className="wlib">
        <div className="wlib__head">
          <div>
            <div className="wlib__title">{T.libraryTitle}</div>
            <div className="wlib__sub">{T.librarySub}</div>
          </div>
          <button
            type="button"
            className="ebar__btn"
            onClick={() => WIDGET_IDS.forEach((id) => setVisible(id, true))}
          >
            {T.showAll}
          </button>
        </div>
        <div className="wlib__grid">
          {WIDGET_META.map((w) => {
            const on = visible[w.id];
            return (
              <div key={w.id} className={`wlib__card ${on ? "" : "is-off"}`}>
                <div className="wlib__icon">{w.glyph}</div>
                <div className="wlib__text">
                  <div className="wlib__name">{w.title}</div>
                  <div className="wlib__desc">{widgetDesc(w.id)}</div>
                </div>
                <button
                  type="button"
                  className={`wlib__switch ${on ? "is-on" : ""}`}
                  aria-pressed={on}
                  aria-label={w.title}
                  onClick={() => setVisible(w.id, !on)}
                >
                  <span />
                </button>
              </div>
            );
          })}
        </div>
      </div>
    )}
    {profOpen && (
      <div className="wlib plib">
        <div className="wlib__head">
          <div>
            <div className="wlib__title">{T.profilesTitle}</div>
            <div className="wlib__sub">{T.profilesSub}</div>
          </div>
          <div className="plib__new">
            <input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  createProfile(newName, window.innerWidth, window.innerHeight);
                  setNewName("");
                }
              }}
              placeholder={T.newProfilePlaceholder}
              spellCheck={false}
            />
            <button
              type="button"
              className="ebar__btn"
              onClick={() => {
                createProfile(newName, window.innerWidth, window.innerHeight);
                setNewName("");
              }}
            >
              {T.newFromCurrent}
            </button>
          </div>
        </div>
        <div className="plib__list">
          {profileOrder.map((id) => {
            const p = profiles[id];
            if (!p) return null;
            const isActive = id === activeProfile;
            const shown = WIDGET_IDS.filter((w) => p.visible[w] !== false).length;
            return (
              <div key={id} className={`plib__row ${isActive ? "is-active" : ""}`}>
                <div className="plib__icon" aria-hidden="true">
                  {isActive ? "●" : "○"}
                </div>
                <div className="plib__info">
                  {renaming === id ? (
                    <input
                      className="plib__rename"
                      autoFocus
                      value={renameText}
                      onChange={(e) => setRenameText(e.target.value)}
                      onBlur={() => {
                        renameProfile(id, renameText);
                        setRenaming(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          renameProfile(id, renameText);
                          setRenaming(null);
                        } else if (e.key === "Escape") {
                          setRenaming(null);
                        }
                      }}
                    />
                  ) : (
                    <div className="plib__name">
                      {p.name}
                      {isActive && <span className="plib__badge">{T.activeBadge}</span>}
                    </div>
                  )}
                  <div className="plib__desc">{T.profileDesc(shown, WIDGET_IDS.length)}</div>
                </div>
                <div className="plib__actions">
                  {!isActive && (
                    <button
                      type="button"
                      className="ebar__btn plib__apply"
                      onClick={() => applyProfile(id, window.innerWidth, window.innerHeight)}
                    >
                      {T.apply}
                    </button>
                  )}
                  <button
                    type="button"
                    className="ebar__btn"
                    title={T.saveCurrentHint}
                    onClick={() => overwriteProfile(id)}
                  >
                    {T.saveCurrent}
                  </button>
                  <button
                    type="button"
                    className="ebar__btn"
                    onClick={() => {
                      setRenaming(id);
                      setRenameText(p.name);
                    }}
                  >
                    {T.rename}
                  </button>
                  <button
                    type="button"
                    className="ebar__btn plib__del"
                    disabled={profileOrder.length <= 1}
                    title={profileOrder.length <= 1 ? T.delOneHint : T.delHint}
                    onClick={() => deleteProfile(id, window.innerWidth, window.innerHeight)}
                  >
                    {T.del}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    )}
    </>
  );
}

const WIDGET_COMPONENTS: Record<WidgetId, () => ReactNode> = {
  accuracy: () => <AccuracyWidget />,
  grade: () => <GradeWidget />,
  combo: () => <ComboBoxWidget />,
  mappp: () => <MapPpWidget />,
  livepp: () => <LivePpWidget />,
  score: () => <ScoreWidget />,
  hiterror: () => <HitErrorWidget />,
  analyzer: () => <AnalyzerWidget />,
  progress: () => <MapProgressWidget />,
  playerhp: () => <PlayerHpWidget />,
};

export default function App() {
  // Only subscribe to the snapshot fields App actually renders; the widgets
  // select their own slices, so gameplay ticks no longer re-render the shell.
  const {
    playing,
    hasMap,
    resultMode,
    demo,
    connected,
    mapKey,
    playerUid,
    accent,
    accent2,
    tint,
    ink,
    isDark,
    bgAvg,
  } = useApp(
    useShallow((s) => {
      const snap = s.snapshot;
      const p = snap.palette;
      return {
        playing: snap.gameplay.active,
        hasMap: Boolean(snap.map),
        resultMode: snap.result != null,
        demo: snap.demo,
        connected: snap.connected,
        mapKey: snap.map?.key ?? null,
        playerUid: snap.player.uid,
        accent: p.accent,
        accent2: p.accent2,
        tint: p.tint,
        ink: p.ink,
        isDark: p.isDark,
        bgAvg: p.bgAvg,
      };
    }),
  );
  const editMode = useApp((s) => s.editMode);
  const setSnapshot = useApp((s) => s.setSnapshot);
  const setEditMode = useApp((s) => s.setEditMode);
  const setMedia = useApp((s) => s.setMedia);
  const setAvatar = useApp((s) => s.setAvatar);
  const [guides, setGuides] = useState<Guides>({ v: null, h: null });
  const [diag, setDiag] = useState<Diag | null>(null);
  const [ready, setReady] = useState(false);
  const [promptAuth, setPromptAuth] = useState(false);
  const handlePromptAuth = useCallback(() => setPromptAuth(false), []);

  // First launch without saved OAuth keys: ask for the key and open the auth page.
  useEffect(() => {
    if (!IS_TAURI) return;
    let alive = true;
    api
      .oauthStatus()
      .then((s) => {
        if (alive && !s.hasCredentials) setPromptAuth(true);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  // Alt (magnets) / Shift (axis lock) tracking while dragging widgets.
  useEffect(() => {
    const off = installModKeys();
    const onKeyUp = (e: KeyboardEvent) => {
      if (!e.altKey) setGuides({ v: null, h: null });
    };
    window.addEventListener("keyup", onKeyUp, true);
    return () => {
      off();
      window.removeEventListener("keyup", onKeyUp, true);
    };
  }, []);

  // Bootstrap: initial snapshot, event subscriptions.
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

    add(
      api.onState((s) => {
        setSnapshot(s);
        setEditMode(s.editMode);
      }),
    );
    add(api.onEditMode((v) => setEditMode(v)));
    add(api.onDiag((d) => setDiag(d)));

    // Avatar and prefs updates arrive as lightweight signals; refetch snapshot.
    if (IS_TAURI) {
      import("@tauri-apps/api/event")
        .then(({ listen }) => {
          if (!alive) return;
          const refresh = () => {
            api.getSnapshot().then((s) => alive && setSnapshot(s)).catch(() => {});
          };
          const events = ["prefs-changed"];
          events.forEach((evt) => {
            listen(evt, refresh).then((fn) => {
              if (alive) offs.push(fn);
              else fn();
            });
          });
          listen<string>("lang-changed", (e) => {
            const v = e.payload;
            if (v === "ru" || v === "en") {
              useLayout.setState({ lang: v });
            }
          }).then((fn) => {
            if (alive) offs.push(fn);
            else fn();
          });
        })
        .catch(() => {});
    }

    api
      .getDiag()
      .then((d) => alive && setDiag(d))
      .catch(() => {});

    return () => {
      alive = false;
      offs.forEach((fn) => fn());
    };
  }, [setEditMode, setSnapshot]);

  // Fetch the player avatar separately from the snapshot (by player uid).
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

  // Pull the blurred background / thumbnail for a new map.
  const media = useApp((s) => (mapKey ? s.media[mapKey] : undefined));
  useEffect(() => {
    if (!mapKey || media) return;
    let alive = true;
    if (IS_TAURI) {
      api
        .getMedia(mapKey)
        .then((m) => {
          if (alive && m) setMedia(m);
        })
        .catch(() => {});
    } else {
      import("./mock").then((m) => {
        const mm = m.media();
        if (alive && mm.key === mapKey) setMedia(mm);
      });
    }
    return () => {
      alive = false;
    };
  }, [mapKey, media, setMedia]);

  // Keep widgets inside the viewport when the window resizes.
  useEffect(() => {
    const onResize = () => useLayout.getState().clampAll(window.innerWidth, window.innerHeight);
    onResize();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // Esc leaves edit mode.
  useEffect(() => {
    if (!editMode) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") void api.setEditMode(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [editMode]);

  const glow = useLayout((s) => s.glow);
  const holdMs = useLayout((s) => s.holdMs);

  // Forward the island hold duration to the Rust hover/hold polling loop.
  useEffect(() => {
    void api.setHoldMs(holdMs);
  }, [holdMs]);

  const snapPalette = useMemo(
    () => ({ accent, accent2, tint, ink, isDark, bgAvg }),
    [accent, accent2, tint, ink, isDark, bgAvg],
  );
  const palette = media?.palette ?? snapPalette ?? DEFAULT_PALETTE;
  const lightBg = palette.isDark === false;
  const rootStyle = useMemo(() => {
    // Light map art: widgets get a dark card tint and light text (no text shadows).
    const p = lightBg
      ? { ...palette, ink: "#f7f7fa", tint: "#14141b", bgAvg: "#0b0b10" }
      : palette;
    return {
      "--accent": p.accent,
      "--accent2": p.accent2,
      "--tint": p.tint,
      "--ink": p.ink,
      "--bg-avg": p.bgAvg,
    } as CSSProperties;
  }, [palette, lightBg]);

  return (
    <div
      className={`stage ${editMode ? "stage--edit" : ""} ${glow ? "" : "stage--noglow"} ${
        lightBg ? "stage--light" : ""
      } ${playing ? "stage--playing" : "stage--idle"} ${ready ? "is-ready" : ""}`}
      style={rootStyle}
    >
      {/* soft beatmap-coloured ambience behind everything */}
      <div className="ambience" aria-hidden="true" />

      <div className="widgets-layer">
        {WIDGET_IDS.map((id) => (
          <WidgetShell
            key={id}
            id={id}
            editMode={editMode}
            playing={playing}
            hasMap={hasMap}
            resultMode={resultMode}
            onGuides={setGuides}
          >
            {() => WIDGET_COMPONENTS[id]()}
          </WidgetShell>
        ))}
      </div>

      {guides.v != null && (
        <div className="guide guide--v" style={{ left: guides.v }} aria-hidden="true" />
      )}
      {guides.h != null && (
        <div className="guide guide--h" style={{ top: guides.h }} aria-hidden="true" />
      )}

      <EditBar demo={demo} connected={connected} diag={diag} editMode={editMode} />
      <DynamicIsland promptAuth={promptAuth} onPromptAuthHandled={handlePromptAuth} />

      {editMode && <div className="grid-overlay" aria-hidden="true" />}
    </div>
  );
}
