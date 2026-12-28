import { create } from "zustand";
import { IS_TAURI, saveLayout } from "./api";
import { EMPTY_SNAPSHOT, type MapMedia, type Snapshot } from "./types";

interface AppStore {
  snapshot: Snapshot;
  editMode: boolean;
  media: Record<string, MapMedia>;
  /** Player avatar data URL, fetched separately from the snapshot. */
  avatar: string | null;
  setSnapshot: (s: Snapshot) => void;
  setEditMode: (v: boolean) => void;
  setMedia: (m: MapMedia) => void;
  setAvatar: (v: string | null) => void;
}

export const useApp = create<AppStore>((set) => ({
  snapshot: EMPTY_SNAPSHOT,
  editMode: false,
  media: {},
  avatar: null,
  setSnapshot: (snapshot) => set({ snapshot }),
  setEditMode: (editMode) => set({ editMode }),
  setMedia: (m) =>
    set((s) => (s.media[m.key] === m ? s : { media: { ...s.media, [m.key]: m } })),
  setAvatar: (avatar) => set((s) => (s.avatar === avatar ? s : { avatar })),
}));

export type WidgetId =
  | "accuracy"
  | "grade"
  | "combo"
  | "mappp"
  | "livepp"
  | "score"
  | "hiterror"
  | "analyzer"
  | "progress"
  | "playerhp";

export const WIDGET_IDS: WidgetId[] = [
  "accuracy",
  "grade",
  "combo",
  "mappp",
  "livepp",
  "score",
  "hiterror",
  "analyzer",
  "progress",
  "playerhp",
];

export interface Size {
  w: number;
  h: number;
}

export interface Rect {
  x: number;
  y: number;
}

/** Default (design) size of every widget. */
export const WIDGET_SIZES: Record<WidgetId, Size> = {
  accuracy: { w: 148, h: 148 },
  grade: { w: 148, h: 148 },
  combo: { w: 148, h: 148 },
  mappp: { w: 308, h: 112 },
  livepp: { w: 176, h: 54 },
  score: { w: 308, h: 148 },
  hiterror: { w: 308, h: 148 },
  analyzer: { w: 348, h: 188 },
  playerhp: { w: 308, h: 148 },
  progress: { w: 440, h: 112 },
};

/** Smallest size a widget can be stretched down to. */
export const WIDGET_MIN_SIZES: Record<WidgetId, Size> = {
  accuracy: { w: 108, h: 108 },
  grade: { w: 108, h: 108 },
  combo: { w: 108, h: 108 },
  mappp: { w: 200, h: 86 },
  livepp: { w: 150, h: 46 },
  score: { w: 176, h: 104 },
  hiterror: { w: 176, h: 104 },
  analyzer: { w: 240, h: 140 },
  playerhp: { w: 176, h: 104 },
  progress: { w: 236, h: 84 },
};

export interface WidgetMeta {
  id: WidgetId;
  title: string;
  desc: string;
  glyph: string;
}

export const WIDGET_META: WidgetMeta[] = [
  { id: "accuracy", title: "Accuracy", desc: "Кольцо точности и счётчик хитов", glyph: "◎" },
  { id: "grade", title: "Grade", desc: "Текущая оценка: SS / S / A…", glyph: "A" },
  { id: "combo", title: "Combo", desc: "Комбо и прогресс до максимума карты", glyph: "×" },
  { id: "mappp", title: "Map PP", desc: "Сколько PP даст выбранная карта (SS FC)", glyph: "★" },
  { id: "livepp", title: "Live PP", desc: "Компактный PP на лету во время игры", glyph: "pp" },
  { id: "score", title: "Score", desc: "Счёт, точность, комбо, грейд", glyph: "№" },
  { id: "hiterror", title: "Hit Error · UR", desc: "График ошибок попаданий и UR", glyph: "±" },
  { id: "analyzer", title: "Analyzer", desc: "Разбор ошибок по нотам и совет по области планшета", glyph: "⌖" },
  { id: "playerhp", title: "Player HP", desc: "Аватар, ник и полоса здоровья", glyph: "♥" },
  { id: "progress", title: "Map Progress", desc: "Карта, звёзды, BPM, время и хиты", glyph: "▸" },
];

export const GRID = 20;

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function defaultSizes(): Record<WidgetId, Size> {
  const out = {} as Record<WidgetId, Size>;
  for (const id of WIDGET_IDS) out[id] = { ...WIDGET_SIZES[id] };
  return out;
}

export function defaultVisible(): Record<WidgetId, boolean> {
  const out = {} as Record<WidgetId, boolean>;
  for (const id of WIDGET_IDS) out[id] = true;
  return out;
}

export function defaultLayout(w: number, h: number): Record<WidgetId, Rect> {
  const m = Math.max(16, Math.min(32, Math.round(w * 0.018)));
  const small = 148;
  const gap = 16;
  const medium = 308;
  const baseY = h - m - small;
  const midY = baseY - small - gap;
  const topY = midY - small - gap;
  const leftX = m;
  const rightX = w - m - medium;
  return {
    accuracy: { x: leftX, y: Math.max(m, topY) },
    grade: { x: leftX + small + gap, y: Math.max(m, topY) },
    mappp: { x: leftX, y: Math.max(150, topY - 112 - gap) },
    livepp: { x: leftX, y: Math.max(m, midY) },
    playerhp: { x: leftX, y: Math.max(m, baseY) },
    combo: { x: w - m - 148, y: Math.max(m, topY) },
    hiterror: { x: rightX, y: Math.max(m, midY) },
    analyzer: { x: leftX + 2 * (small + gap), y: Math.max(m, topY) },
    score: { x: rightX, y: Math.max(m, baseY) },
    progress: {
      x: Math.round((w - WIDGET_SIZES.progress.w) / 2),
      y: h - m - WIDGET_SIZES.progress.h,
    },
  };
}

export function clampSize(id: WidgetId, s: Size, w: number, h: number): Size {
  const min = WIDGET_MIN_SIZES[id];
  const maxW = Math.max(min.w, w);
  const maxH = Math.max(min.h, h);
  return {
    w: clamp(Math.round(s.w), min.w, maxW),
    h: clamp(Math.round(s.h), min.h, maxH),
  };
}

export function clampRect(id: WidgetId, r: Rect, size: Size, w: number, h: number): Rect {
  return {
    x: clamp(Math.round(r.x), 0, Math.max(0, w - size.w)),
    y: clamp(Math.round(r.y), 0, Math.max(0, h - size.h)),
  };
}

const STORAGE_KEY = "osu-aura.layout.v1";
const PROFILES_KEY = "osu-aura.profiles.v1";

// Widget layout coordinates belong to the full-screen overlay window. Other
// windows (launcher 620x720, analyzer) share the same localStorage/config file
// but must not clamp/reset widget positions to their own smaller viewport.
const IS_OVERLAY_VIEW =
  typeof window !== "undefined" &&
  !new URLSearchParams(window.location.search).get("view");

interface LayoutData {
  pos: Record<WidgetId, Rect>;
  size: Record<WidgetId, Size>;
  visible: Record<WidgetId, boolean>;
}

export type Lang = "ru" | "en";

interface LayoutState extends LayoutData {
  snapGrid: boolean;
  glow: boolean;
  holdMs: number;
  /** Size of the map search panel opened from the island (CSS px). */
  panelW: number;
  panelH: number;
  /** Interface language (global, not per profile). */
  lang: Lang;
}

export interface ProfileData extends LayoutData {
  name: string;
}

function sanitizeLayout(
  parsed: Partial<LayoutData> | null | undefined,
  w: number,
  h: number,
): LayoutData {
  const defPos = defaultLayout(w, h);
  const size = defaultSizes();
  if (parsed?.size) {
    for (const id of WIDGET_IDS) {
      const s = parsed.size[id];
      if (s && Number.isFinite(s.w) && Number.isFinite(s.h)) {
        size[id] = clampSize(id, s, w, h);
      }
    }
  }
  const pos = {} as Record<WidgetId, Rect>;
  for (const id of WIDGET_IDS) {
    const p = parsed?.pos?.[id];
    pos[id] =
      p && Number.isFinite(p.x) && Number.isFinite(p.y)
        ? clampRect(id, p, size[id], w, h)
        : clampRect(id, defPos[id], size[id], w, h);
  }
  const visible = defaultVisible();
  if (parsed?.visible) {
    for (const id of WIDGET_IDS) {
      if (parsed.visible[id] === false) visible[id] = false;
    }
  }
  return { pos, size, visible };
}

function loadStored(w: number, h: number): LayoutState {
  const fallback: LayoutState = {
    ...sanitizeLayout(null, w, h),
    snapGrid: true,
    glow: true,
    holdMs: 700,
    panelW: 760,
    panelH: 560,
    lang: "ru",
  };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<LayoutState>;
    const defPos = defaultLayout(w, h);
    return {
      ...sanitizeLayout(
        {
          pos: parsed.pos ?? defPos,
          size: parsed.size,
          visible: parsed.visible,
        },
        w,
        h,
      ),
      snapGrid: parsed.snapGrid !== false,
      glow: parsed.glow !== false,
      holdMs:
        typeof parsed.holdMs === "number" && Number.isFinite(parsed.holdMs)
          ? clamp(Math.round(parsed.holdMs), 300, 2000)
          : 700,
      panelW:
        typeof parsed.panelW === "number" && Number.isFinite(parsed.panelW)
          ? clamp(Math.round(parsed.panelW / 20) * 20, 560, 1280)
          : 760,
      panelH:
        typeof parsed.panelH === "number" && Number.isFinite(parsed.panelH)
          ? clamp(Math.round(parsed.panelH / 20) * 20, 400, 960)
          : 560,
      lang: parsed.lang === "en" ? "en" : "ru",
    };
  } catch {
    return fallback;
  }
}

interface StoredProfiles {
  version?: number;
  activeId?: string;
  order?: string[];
  profiles?: Record<string, Partial<ProfileData>>;
}

interface ProfilesState {
  profiles: Record<string, ProfileData>;
  profileOrder: string[];
  activeProfile: string;
}

function loadProfiles(w: number, h: number, current: LayoutData): ProfilesState {
  try {
    const raw = localStorage.getItem(PROFILES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as StoredProfiles;
      const order: string[] = [];
      const profiles: Record<string, ProfileData> = {};
      const src = parsed.profiles ?? {};
      for (const id of parsed.order ?? Object.keys(src)) {
        const p = src[id];
        if (!p) continue;
        profiles[id] = {
          name: (typeof p.name === "string" && p.name.trim()) || "Профиль",
          ...sanitizeLayout(p, w, h),
        };
        order.push(id);
      }
      if (order.length > 0) {
        const active = parsed.activeId && profiles[parsed.activeId] ? parsed.activeId : order[0];
        return { profiles, profileOrder: order, activeProfile: active };
      }
    }
  } catch {
    // fall through to migration
  }
  // Migrate the existing single layout into the first profile.
  const id = "main";
  return {
    profiles: {
      [id]: {
        name: "Основной",
        pos: current.pos,
        size: current.size,
        visible: current.visible,
      },
    },
    profileOrder: [id],
    activeProfile: id,
  };
}

function saveBase(s: LayoutState) {
  try {
    let base: Record<string, unknown> = {
      pos: s.pos,
      size: s.size,
      visible: s.visible,
      snapGrid: s.snapGrid,
      glow: s.glow,
      holdMs: s.holdMs,
      panelW: s.panelW,
      panelH: s.panelH,
      lang: s.lang,
    };
    if (!IS_OVERLAY_VIEW) {
      // Launcher/analyzer only change global prefs (lang, holdMs); preserve the
      // stored widget layout instead of writing their own clamped coordinates.
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      try {
        const prev = JSON.parse(raw) as Partial<LayoutState>;
        base = {
          ...base,
          pos: prev.pos ?? base.pos,
          size: prev.size ?? base.size,
          visible: prev.visible ?? base.visible,
        };
      } catch {
        return;
      }
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(base));
  } catch {
    // storage unavailable
  }
  scheduleLayoutBackendSave();
}

function saveProfiles(profiles: Record<string, ProfileData>, order: string[], activeId: string) {
  try {
    localStorage.setItem(
      PROFILES_KEY,
      JSON.stringify({ version: 1, profiles, order, activeId }),
    );
  } catch {
    // storage unavailable
  }
  scheduleLayoutBackendSave();
}

/// Combined layout + profiles persisted to `%APPDATA%/<id>/layout.json` via the
/// backend. WebView localStorage lives in `%LOCALAPPDATA%/<id>/EBWebView`,
/// which NSIS updates can wipe; the config-dir file survives updates.
function buildLayoutBundle(): string | null {
  try {
    const baseRaw = localStorage.getItem(STORAGE_KEY);
    const profRaw = localStorage.getItem(PROFILES_KEY);
    if (!baseRaw && !profRaw) return null;
    const base = baseRaw ? JSON.parse(baseRaw) : null;
    const profiles = profRaw ? JSON.parse(profRaw) : null;
    return JSON.stringify({ version: 1, savedAt: Date.now(), base, profiles });
  } catch {
    return null;
  }
}

let layoutSyncTimer: number | null = null;

function scheduleLayoutBackendSave() {
  if (!IS_TAURI || typeof window === "undefined") return;
  if (layoutSyncTimer != null) window.clearTimeout(layoutSyncTimer);
  layoutSyncTimer = window.setTimeout(() => {
    layoutSyncTimer = null;
    const data = buildLayoutBundle();
    if (data) void saveLayout(data).catch(() => {});
  }, 80);
}

/// Cancels a pending debounce and writes immediately (used on startup and page
/// hide so a quick close/update cannot lose the latest layout).
export function flushLayoutNow() {
  if (!IS_TAURI || typeof window === "undefined") return;
  if (layoutSyncTimer != null) {
    window.clearTimeout(layoutSyncTimer);
    layoutSyncTimer = null;
  }
  const data = buildLayoutBundle();
  if (data) void saveLayout(data).catch(() => {});
}

/// Restores layout/profiles from the backend bundle into localStorage and the
/// live store (called before the first React render).
export function hydrateLayout(raw: string): boolean {
  try {
    const parsed = JSON.parse(raw) as { base?: Partial<LayoutState>; profiles?: StoredProfiles };
    if (!parsed || typeof parsed !== "object") return false;
    if (parsed.base && typeof parsed.base === "object") {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed.base));
    }
    if (parsed.profiles && typeof parsed.profiles === "object") {
      localStorage.setItem(PROFILES_KEY, JSON.stringify(parsed.profiles));
    }
    const w =
      typeof window !== "undefined"
        ? IS_OVERLAY_VIEW
          ? window.innerWidth
          : 100000
        : 1920;
    const h =
      typeof window !== "undefined"
        ? IS_OVERLAY_VIEW
          ? window.innerHeight
          : 100000
        : 1080;
    const stored = loadStored(w, h);
    const profilesState = loadProfiles(w, h, {
      pos: stored.pos,
      size: stored.size,
      visible: stored.visible,
    });
    const active = profilesState.profiles[profilesState.activeProfile];
    useLayout.setState({
      ...stored,
      pos: active.pos,
      size: active.size,
      visible: active.visible,
      ...profilesState,
    });
    return true;
  } catch {
    return false;
  }
}

/// Creates the backend layout file from current state on first run (when no
/// file exists yet) so subsequent updates have something to restore.
export function exportLayoutNow() {
  if (!IS_TAURI || typeof window === "undefined" || !IS_OVERLAY_VIEW) return;
  const s = useLayout.getState();
  if (!localStorage.getItem(STORAGE_KEY)) {
    saveBase(s);
  }
  const prev = s.profiles[s.activeProfile];
  const profiles = {
    ...s.profiles,
    [s.activeProfile]: {
      name: prev?.name ?? "Профиль",
      pos: s.pos,
      size: s.size,
      visible: s.visible,
    },
  };
  if (!localStorage.getItem(PROFILES_KEY)) {
    saveProfiles(profiles, s.profileOrder, s.activeProfile);
  }
  flushLayoutNow();
}

if (typeof window !== "undefined") {
  window.addEventListener("pagehide", flushLayoutNow);
  window.addEventListener("beforeunload", flushLayoutNow);
}

function newProfileId(): string {
  return `p_${Date.now().toString(36)}_${Math.floor(Math.random() * 0xffff).toString(36)}`;
}

interface LayoutStore extends LayoutState, ProfilesState {
  z: Record<WidgetId, number>;
  setPos: (id: WidgetId, r: Rect) => void;
  setSize: (id: WidgetId, s: Size) => void;
  setVisible: (id: WidgetId, v: boolean) => void;
  setSnapGrid: (v: boolean) => void;
  setGlow: (v: boolean) => void;
  setHoldMs: (ms: number) => void;
  setPanelSize: (w: number, h: number) => void;
  setLang: (lang: Lang) => void;
  bringToFront: (id: WidgetId) => void;
  persist: () => void;
  reset: (w: number, h: number) => void;
  clampAll: (w: number, h: number) => void;
  applyProfile: (id: string, w: number, h: number) => void;
  createProfile: (name: string, w: number, h: number) => void;
  overwriteProfile: (id: string) => void;
  renameProfile: (id: string, name: string) => void;
  deleteProfile: (id: string, w: number, h: number) => void;
}

function initial(): LayoutState & ProfilesState {
  const w =
    typeof window !== "undefined"
      ? IS_OVERLAY_VIEW
        ? window.innerWidth
        : 100000
      : 1920;
  const h =
    typeof window !== "undefined"
      ? IS_OVERLAY_VIEW
        ? window.innerHeight
        : 100000
      : 1080;
  const stored = loadStored(w, h);
  const profilesState = loadProfiles(w, h, {
    pos: stored.pos,
    size: stored.size,
    visible: stored.visible,
  });
  const active = profilesState.profiles[profilesState.activeProfile];
  return {
    ...stored,
    pos: active.pos,
    size: active.size,
    visible: active.visible,
    ...profilesState,
  };
}

function persistCurrent(get: () => LayoutStore) {
  const s = get();
  saveBase(s);
  const prev = s.profiles[s.activeProfile];
  const profiles = {
    ...s.profiles,
    [s.activeProfile]: {
      name: prev?.name ?? "Профиль",
      pos: s.pos,
      size: s.size,
      visible: s.visible,
    },
  };
  saveProfiles(profiles, s.profileOrder, s.activeProfile);
  useLayout.setState({ profiles });
}

export const useLayout = create<LayoutStore>((set, get) => {
  const base = initial();
  const z = {} as Record<WidgetId, number>;
  WIDGET_IDS.forEach((id, i) => (z[id] = i + 1));
  return {
    ...base,
    z,
    setPos: (id, r) => set((s) => ({ pos: { ...s.pos, [id]: r } })),
    setSize: (id, sz) => set((s) => ({ size: { ...s.size, [id]: sz } })),
    setVisible: (id, v) => {
      set((s) => ({ visible: { ...s.visible, [id]: v } }));
      persistCurrent(get);
    },
    setSnapGrid: (v) => {
      set({ snapGrid: v });
      saveBase(get());
    },
    setGlow: (v) => {
      set({ glow: v });
      saveBase(get());
    },
    setHoldMs: (ms) => {
      set({ holdMs: clamp(Math.round(ms), 300, 2000) });
      saveBase(get());
    },
    setPanelSize: (w, h) => {
      set({
        panelW: clamp(Math.round(w / 20) * 20, 560, 1280),
        panelH: clamp(Math.round(h / 20) * 20, 400, 960),
      });
      saveBase(get());
    },
    setLang: (lang) => {
      set({ lang });
      saveBase(get());
    },
    bringToFront: (id) =>
      set((s) => {
        const max = Math.max(...Object.values(s.z));
        if (s.z[id] === max) return s;
        return { z: { ...s.z, [id]: max + 1 } };
      }),
    persist: () => persistCurrent(get),
    reset: (w, h) => {
      set({ pos: defaultLayout(w, h), size: defaultSizes() });
      persistCurrent(get);
    },
    clampAll: (w, h) =>
      set((s) => {
        const pos = {} as Record<WidgetId, Rect>;
        const size = { ...s.size };
        let changed = false;
        for (const id of WIDGET_IDS) {
          size[id] = clampSize(id, s.size[id], w, h);
          pos[id] = clampRect(id, s.pos[id], size[id], w, h);
          if (
            pos[id].x !== s.pos[id].x ||
            pos[id].y !== s.pos[id].y ||
            size[id].w !== s.size[id].w ||
            size[id].h !== s.size[id].h
          ) {
            changed = true;
          }
        }
        return changed ? { pos, size } : s;
      }),
    applyProfile: (id, w, h) => {
      const s = get();
      const target = s.profiles[id];
      if (!target) return;
      const layout = sanitizeLayout(target, w, h);
      const profiles = {
        ...s.profiles,
        [id]: { ...target, ...layout },
      };
      set({
        ...layout,
        profiles,
        activeProfile: id,
      });
      const next = get();
      saveBase(next);
      saveProfiles(profiles, next.profileOrder, id);
    },
    createProfile: (name, w, h) => {
      const s = get();
      const clean = name.trim() || `Профиль ${s.profileOrder.length + 1}`;
      const id = newProfileId();
      const profile: ProfileData = {
        name: clean,
        pos: { ...s.pos },
        size: { ...s.size },
        visible: { ...s.visible },
      };
      const profiles = { ...s.profiles, [id]: profile };
      const order = [...s.profileOrder, id];
      set({ profiles, profileOrder: order, activeProfile: id });
      saveProfiles(profiles, order, id);
      saveBase(get());
      // Re-save to make sure the current layout is stored under the new active profile.
      persistCurrent(get);
      void w;
      void h;
    },
    overwriteProfile: (id) => {
      const s = get();
      const target = s.profiles[id];
      if (!target) return;
      const profiles = {
        ...s.profiles,
        [id]: {
          ...target,
          pos: { ...s.pos },
          size: { ...s.size },
          visible: { ...s.visible },
        },
      };
      set({ profiles });
      saveProfiles(profiles, s.profileOrder, s.activeProfile);
    },
    renameProfile: (id, name) => {
      const clean = name.trim();
      const s = get();
      const target = s.profiles[id];
      if (!target || !clean) return;
      const profiles = { ...s.profiles, [id]: { ...target, name: clean } };
      set({ profiles });
      saveProfiles(profiles, s.profileOrder, s.activeProfile);
    },
    deleteProfile: (id, w, h) => {
      const s = get();
      if (s.profileOrder.length <= 1 || !s.profiles[id]) return;
      const profiles = { ...s.profiles };
      delete profiles[id];
      const order = s.profileOrder.filter((p) => p !== id);
      if (s.activeProfile === id) {
        const nextId = order[0];
        const target = profiles[nextId];
        const layout = sanitizeLayout(target, w, h);
        profiles[nextId] = { ...target, ...layout };
        set({
          ...layout,
          profiles,
          profileOrder: order,
          activeProfile: nextId,
        });
        const next = get();
        saveBase(next);
        saveProfiles(profiles, order, nextId);
      } else {
        set({ profiles, profileOrder: order });
        saveProfiles(profiles, order, s.activeProfile);
      }
    },
  };
});
