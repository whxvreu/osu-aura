import { create } from "zustand";
import { EMPTY_SNAPSHOT, type MapMedia, type Snapshot } from "./types";

interface AppStore {
  snapshot: Snapshot;
  editMode: boolean;
  media: Record<string, MapMedia>;
  setSnapshot: (s: Snapshot) => void;
  setEditMode: (v: boolean) => void;
  setMedia: (m: MapMedia) => void;
}

export const useApp = create<AppStore>((set) => ({
  snapshot: EMPTY_SNAPSHOT,
  editMode: false,
  media: {},
  setSnapshot: (snapshot) => set({ snapshot }),
  setEditMode: (editMode) => set({ editMode }),
  setMedia: (m) =>
    set((s) => (s.media[m.key] === m ? s : { media: { ...s.media, [m.key]: m } })),
}));

export type WidgetId =
  | "accuracy"
  | "grade"
  | "combo"
  | "mappp"
  | "livepp"
  | "score"
  | "hiterror"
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

interface LayoutState {
  pos: Record<WidgetId, Rect>;
  size: Record<WidgetId, Size>;
  visible: Record<WidgetId, boolean>;
  snapGrid: boolean;
  glow: boolean;
  holdMs: number;
}

function loadStored(w: number, h: number): LayoutState {
  const fallback: LayoutState = {
    pos: defaultLayout(w, h),
    size: defaultSizes(),
    visible: defaultVisible(),
    snapGrid: true,
    glow: true,
    holdMs: 700,
  };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<LayoutState>;
    const defPos = defaultLayout(w, h);
    const size = defaultSizes();
    if (parsed.size) {
      for (const id of WIDGET_IDS) {
        const s = parsed.size[id];
        if (s && Number.isFinite(s.w) && Number.isFinite(s.h)) {
          size[id] = clampSize(id, s, w, h);
        }
      }
    }
    const pos = {} as Record<WidgetId, Rect>;
    for (const id of WIDGET_IDS) {
      const p = parsed.pos?.[id];
      pos[id] =
        p && Number.isFinite(p.x) && Number.isFinite(p.y)
          ? clampRect(id, p, size[id], w, h)
          : clampRect(id, defPos[id], size[id], w, h);
    }
    const visible = defaultVisible();
    if (parsed.visible) {
      for (const id of WIDGET_IDS) {
        if (parsed.visible[id] === false) visible[id] = false;
      }
    }
    return {
      pos,
      size,
      visible,
      snapGrid: parsed.snapGrid !== false,
      glow: parsed.glow !== false,
      holdMs:
        typeof parsed.holdMs === "number" && Number.isFinite(parsed.holdMs)
          ? clamp(Math.round(parsed.holdMs), 300, 2000)
          : 700,
    };
  } catch {
    return fallback;
  }
}

function persist(s: LayoutState) {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        pos: s.pos,
        size: s.size,
        visible: s.visible,
        snapGrid: s.snapGrid,
        glow: s.glow,
        holdMs: s.holdMs,
      }),
    );
  } catch {
    // storage unavailable
  }
}

interface LayoutStore extends LayoutState {
  z: Record<WidgetId, number>;
  setPos: (id: WidgetId, r: Rect) => void;
  setSize: (id: WidgetId, s: Size) => void;
  setVisible: (id: WidgetId, v: boolean) => void;
  setSnapGrid: (v: boolean) => void;
  setGlow: (v: boolean) => void;
  setHoldMs: (ms: number) => void;
  bringToFront: (id: WidgetId) => void;
  persist: () => void;
  reset: (w: number, h: number) => void;
  clampAll: (w: number, h: number) => void;
}

function initial() {
  const w = typeof window !== "undefined" ? window.innerWidth : 1920;
  const h = typeof window !== "undefined" ? window.innerHeight : 1080;
  const stored = loadStored(w, h);
  const z = {} as Record<WidgetId, number>;
  WIDGET_IDS.forEach((id, i) => (z[id] = i + 1));
  return { ...stored, z };
}

export const useLayout = create<LayoutStore>((set, get) => ({
  ...initial(),
  setPos: (id, r) => set((s) => ({ pos: { ...s.pos, [id]: r } })),
  setSize: (id, sz) => set((s) => ({ size: { ...s.size, [id]: sz } })),
  setVisible: (id, v) => {
    set((s) => ({ visible: { ...s.visible, [id]: v } }));
    persist(get());
  },
  setSnapGrid: (v) => {
    set({ snapGrid: v });
    persist(get());
  },
  setGlow: (v) => {
    set({ glow: v });
    persist(get());
  },
  setHoldMs: (ms) => {
    set({ holdMs: clamp(Math.round(ms), 300, 2000) });
    persist(get());
  },
  bringToFront: (id) =>
    set((s) => {
      const max = Math.max(...Object.values(s.z));
      if (s.z[id] === max) return s;
      return { z: { ...s.z, [id]: max + 1 } };
    }),
  persist: () => persist(get()),
  reset: (w, h) => {
    set({ pos: defaultLayout(w, h), size: defaultSizes() });
    persist(get());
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
}));
