import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { api, IS_TAURI } from "./api";
import { DynamicIsland } from "./components/DynamicIsland";
import {
  AccuracyWidget,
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
import { DEFAULT_PALETTE, type Diag, type Snapshot } from "./types";

interface Guides {
  v: number | null;
  h: number | null;
}

const ALIGN_THRESHOLD = 7;

function computeSnap(
  id: WidgetId,
  rawX: number,
  rawY: number,
  grid: boolean,
  W: number,
  H: number,
  pos: Record<WidgetId, Rect>,
  sizes: Record<WidgetId, Size>,
): { x: number; y: number; guides: Guides } {
  const size = sizes[id];
  let x = rawX;
  let y = rawY;
  if (grid) {
    x = Math.round(x / GRID) * GRID;
    y = Math.round(y / GRID) * GRID;
  }
  x = Math.max(0, Math.min(W - size.w, x));
  y = Math.max(0, Math.min(H - size.h, y));

  const vTargets: number[] = [0, W / 2, W];
  const hTargets: number[] = [0, H / 2, H];
  for (const other of WIDGET_IDS) {
    if (other === id) continue;
    const o = pos[other];
    const os = sizes[other];
    vTargets.push(o.x, o.x + os.w / 2, o.x + os.w);
    hTargets.push(o.y, o.y + os.h / 2, o.y + os.h);
  }

  let guideV: number | null = null;
  let bestDx = ALIGN_THRESHOLD + 0.001;
  for (const own of [0, size.w / 2, size.w]) {
    for (const t of vTargets) {
      const d = Math.abs(x + own - t);
      if (d < bestDx) {
        bestDx = d;
        guideV = t;
      }
    }
  }
  if (guideV != null) {
    // Choose the own-anchor that matched (closest) and pin it to the target.
    let best = Infinity;
    for (const own of [0, size.w / 2, size.w]) {
      const d = Math.abs(x + own - guideV);
      if (d < best) {
        best = d;
        x = guideV - own;
      }
    }
    x = Math.max(0, Math.min(W - size.w, x));
  }

  let guideH: number | null = null;
  let bestDy = ALIGN_THRESHOLD + 0.001;
  for (const own of [0, size.h / 2, size.h]) {
    for (const t of hTargets) {
      const d = Math.abs(y + own - t);
      if (d < bestDy) {
        bestDy = d;
        guideH = t;
      }
    }
  }
  if (guideH != null) {
    let best = Infinity;
    for (const own of [0, size.h / 2, size.h]) {
      const d = Math.abs(y + own - guideH);
      if (d < best) {
        best = d;
        y = guideH - own;
      }
    }
    y = Math.max(0, Math.min(H - size.h, y));
  }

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
  const pos = useLayout((s) => s.pos[id]);
  const size = useLayout((s) => s.size[id]);
  const visible = useLayout((s) => s.visible[id]);
  const snapGrid = useLayout((s) => s.snapGrid);
  const glow = useLayout((s) => s.glow);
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
    const rawX = d.originX + dx;
    const rawY = d.originY + dy;
    const st = useLayout.getState();
    const snapped = computeSnap(
      id,
      rawX,
      rawY,
      snapGrid,
      window.innerWidth,
      window.innerHeight,
      st.pos,
      st.size,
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
            title="Потяни, чтобы изменить размер"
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
  snapshot,
  diag,
  editMode,
}: {
  snapshot: Snapshot;
  diag: Diag | null;
  editMode: boolean;
}) {
  const snapGrid = useLayout((s) => s.snapGrid);
  const setSnapGrid = useLayout((s) => s.setSnapGrid);
  const reset = useLayout((s) => s.reset);
  const [uid, setUid] = useState("");
  const [name, setName] = useState("");
  const [saved, setSaved] = useState<string | null>(null);
  const [libOpen, setLibOpen] = useState(false);
  const glow = useLayout((s) => s.glow);
  const setGlow = useLayout((s) => s.setGlow);
  const holdMs = useLayout((s) => s.holdMs);
  const setHoldMs = useLayout((s) => s.setHoldMs);
  const visible = useLayout((s) => s.visible);
  const setVisible = useLayout((s) => s.setVisible);

  useEffect(() => {
    if (!editMode) return;
    const t = window.setTimeout(() => setSaved(null), 1800);
    return () => window.clearTimeout(t);
  }, [saved, editMode]);

  useEffect(() => {
    if (!editMode) setLibOpen(false);
  }, [editMode]);

  if (!editMode) return null;

  const applyUid = async () => {
    const cleaned = uid.trim();
    try {
      const effective = await api.setUid(cleaned.length > 0 ? cleaned : null);
      setSaved(
        cleaned.length > 0
          ? effective
            ? `UID ${effective}`
            : "UID сохранён"
          : "Аватар по умолчанию",
      );
    } catch {
      setSaved("Не удалось сохранить");
    }
  };

  const applyName = async () => {
    const cleaned = name.trim();
    try {
      await api.setName(cleaned.length > 0 ? cleaned : null);
      setSaved(cleaned.length > 0 ? "Ник сохранён" : "Ник по умолчанию");
      setName("");
    } catch {
      setSaved("Не удалось сохранить");
    }
  };

  return (
    <>
    <div className="ebar">
      <div className="ebar__brand">
        <span className="ebar__dot" />
        <div>
          <div className="ebar__title">Редактор виджетов</div>
          <div className="ebar__sub">
            {snapshot.demo ? "демо-режим" : snapshot.connected ? "osu! подключён" : "osu! не найден"}
            {diag?.pid ? ` · pid ${diag.pid}` : ""}
            {" · тяни карточки и уголки, Ctrl+Alt+O — выйти"}
          </div>
        </div>
      </div>

      <div className="ebar__group">
        <Toggle
          checked={snapGrid}
          onChange={(v) => setSnapGrid(v)}
          label={`Сетка ${GRID}px`}
        />
        <Toggle checked={glow} onChange={setGlow} label="Свечение" />
        <label
          className="ebar__slider"
          title="Сколько держать ЛКМ на динамическом острове, чтобы он раскрылся"
        >
          <span className="ebar__slider-label">Остров</span>
          <input
            type="range"
            min={0.3}
            max={2}
            step={0.1}
            value={holdMs / 1000}
            onChange={(e) => setHoldMs(Math.round(Number(e.target.value) * 1000))}
            aria-label="Время удержания для раскрытия острова"
          />
          <span className="ebar__slider-val">{(holdMs / 1000).toFixed(1)} с</span>
        </label>
        <button
          type="button"
          className={`ebar__btn ${libOpen ? "is-on" : ""}`}
          onClick={() => setLibOpen((v) => !v)}
          aria-expanded={libOpen}
        >
          Библиотека
        </button>
        <button
          type="button"
          className={`ebar__btn ${snapshot.demo ? "is-on" : ""}`}
          onClick={() => void api.setDemo(!snapshot.demo)}
          aria-pressed={snapshot.demo}
        >
          Демо
        </button>
        <button
          type="button"
          className="ebar__btn"
          onClick={() => reset(window.innerWidth, window.innerHeight)}
        >
          Сбросить
        </button>
      </div>

      <div className="ebar__group ebar__group--inputs">
        <label className="ebar__field">
          <span>osu! UID</span>
          <input
            value={uid}
            onChange={(e) => setUid(e.target.value.replace(/[^0-9]/g, ""))}
            onKeyDown={(e) => {
              if (e.key === "Enter") void applyUid();
            }}
            onBlur={() => {
              if (uid.trim().length > 0) void applyUid();
            }}
            placeholder="напр. 2"
            inputMode="numeric"
            spellCheck={false}
          />
        </label>
        <label className="ebar__field">
          <span>Ник</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void applyName();
            }}
            placeholder="из osu!"
            spellCheck={false}
          />
        </label>
      </div>

      {saved && <div className="ebar__saved">{saved}</div>}

      <button
        type="button"
        className="ebar__done"
        onClick={() => void api.setEditMode(false)}
      >
        Готово
      </button>
    </div>
    {libOpen && (
      <div className="wlib">
        <div className="wlib__head">
          <div>
            <div className="wlib__title">Библиотека виджетов</div>
            <div className="wlib__sub">
              Включай и выключай карточки — скрытые можно вернуть в любой момент.
            </div>
          </div>
          <button
            type="button"
            className="ebar__btn"
            onClick={() => WIDGET_IDS.forEach((id) => setVisible(id, true))}
          >
            Показать все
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
                  <div className="wlib__desc">{w.desc}</div>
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
  progress: () => <MapProgressWidget />,
  playerhp: () => <PlayerHpWidget />,
};

export default function App() {
  const snapshot = useApp((s) => s.snapshot);
  const editMode = useApp((s) => s.editMode);
  const setSnapshot = useApp((s) => s.setSnapshot);
  const setEditMode = useApp((s) => s.setEditMode);
  const setMedia = useApp((s) => s.setMedia);
  const [guides, setGuides] = useState<Guides>({ v: null, h: null });
  const [diag, setDiag] = useState<Diag | null>(null);
  const [ready, setReady] = useState(false);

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
          const events = ["avatar", "prefs-changed"];
          events.forEach((evt) => {
            listen(evt, refresh).then((fn) => {
              if (alive) offs.push(fn);
              else fn();
            });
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

  // Pull the blurred background / thumbnail for a new map.
  const mapKey = snapshot.map?.key ?? null;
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

  const playing = snapshot.gameplay.active;
  const hasMap = Boolean(snapshot.map);
  const resultMode = snapshot.resultPp != null;
  const palette = media?.palette ?? snapshot.palette ?? DEFAULT_PALETTE;
  const lightBg = palette.isDark === false;
  const rootStyle = useMemo(
    () =>
      ({
        "--accent": palette.accent,
        "--accent2": palette.accent2,
        "--tint": palette.tint,
        "--ink": palette.ink,
        "--bg-avg": palette.bgAvg,
      }) as CSSProperties,
    [palette],
  );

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

      <EditBar snapshot={snapshot} diag={diag} editMode={editMode} />
      <DynamicIsland />

      {editMode && <div className="grid-overlay" aria-hidden="true" />}
    </div>
  );
}
