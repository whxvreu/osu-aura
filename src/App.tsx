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
import { DEFAULT_PALETTE, type Diag, type DiscordPrefs, type Snapshot } from "./types";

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
    setSaved("Discord ID сохранён");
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
            {` · профиль «${profiles[activeProfile]?.name ?? "—"}» · Alt — магниты, Shift — ось`}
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
          Библиотека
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
          Профили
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
          Настройки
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

      {saved && <div className="ebar__saved">{saved}</div>}

      <button
        type="button"
        className="ebar__done"
        onClick={() => void api.setEditMode(false)}
      >
        Готово
      </button>
    </div>
    {setOpen && (
      <div className="wlib setp">
        <div className="wlib__head">
          <div>
            <div className="wlib__title">Настройки</div>
            <div className="wlib__sub">
              Остров и панель поиска, Discord Rich Presence и профиль игрока osu!.
            </div>
          </div>
        </div>
        <div className="setp__grid">
          <section className="setp__card">
            <div className="setp__card-title">Остров и панель поиска</div>
            <label
              className="setp__row"
              title="Сколько держать ЛКМ на динамическом острове, чтобы он раскрылся"
            >
              <span className="setp__label">Удержание острова</span>
              <input
                type="range"
                min={0.3}
                max={2}
                step={0.1}
                value={holdMs / 1000}
                onChange={(e) => setHoldMs(Math.round(Number(e.target.value) * 1000))}
                aria-label="Время удержания для раскрытия острова"
              />
              <span className="setp__val">{(holdMs / 1000).toFixed(1)} с</span>
            </label>
            <label className="setp__row" title="Ширина панели поиска карт">
              <span className="setp__label">Ширина панели</span>
              <input
                type="range"
                min={560}
                max={1280}
                step={20}
                value={panelW}
                onChange={(e) => setPanelSize(Number(e.target.value), panelH)}
                aria-label="Ширина панели поиска"
              />
              <span className="setp__val">{panelW} px</span>
            </label>
            <label className="setp__row" title="Высота панели поиска карт">
              <span className="setp__label">Высота панели</span>
              <input
                type="range"
                min={400}
                max={960}
                step={20}
                value={panelH}
                onChange={(e) => setPanelSize(panelW, Number(e.target.value))}
                aria-label="Высота панели поиска"
              />
              <span className="setp__val">{panelH} px</span>
            </label>
          </section>

          <section className="setp__card">
            <div className="setp__card-title">Discord Rich Presence</div>
            <div className="setp__toggles">
              <Toggle
                checked={discord?.enabled ?? true}
                onChange={(v) => void applyDiscord({ enabled: v })}
                label="Discord RP"
              />
              <Toggle
                checked={discord?.suppressOsuRp ?? true}
                onChange={(v) => void applyDiscord({ suppressOsuRp: v })}
                label="Убрать активность osu!"
              />
            </div>
            <label className="setp__field">
              <span>Discord Application ID</span>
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
            <div className="setp__hint">
              ID приложения из discord.com/developers/applications (Rich Presence). Если ID пустой,
              используется встроенный. «Убрать активность osu!» выключает DiscordRichPresence в
              конфиге osu! — применится после выхода игры.
            </div>
          </section>

          <section className="setp__card">
            <div className="setp__card-title">Профиль osu!</div>
            <div className="setp__fields">
              <label className="setp__field">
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
              <label className="setp__field">
                <span>Ник</span>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void applyName();
                  }}
                  onBlur={() => {
                    if (name.trim().length > 0) void applyName();
                  }}
                  placeholder="из osu!"
                  spellCheck={false}
                />
              </label>
            </div>
            <div className="setp__hint">
              Аватар и имя игрока. Если UID пуст, он определяется автоматически по нику из
              osu!.&lt;user&gt;.cfg.
            </div>
          </section>
        </div>
      </div>
    )}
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
    {profOpen && (
      <div className="wlib plib">
        <div className="wlib__head">
          <div>
            <div className="wlib__title">Профили раскладки</div>
            <div className="wlib__sub">
              Сохраняй позиции, размеры и видимость виджетов для разных задач: игра, стрим, реплеи…
            </div>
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
              placeholder="Название профиля"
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
              Новый из текущей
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
                      {isActive && <span className="plib__badge">активный</span>}
                    </div>
                  )}
                  <div className="plib__desc">
                    {shown} из {WIDGET_IDS.length} виджетов · изменения сохраняются автоматически
                  </div>
                </div>
                <div className="plib__actions">
                  {!isActive && (
                    <button
                      type="button"
                      className="ebar__btn plib__apply"
                      onClick={() => applyProfile(id, window.innerWidth, window.innerHeight)}
                    >
                      Применить
                    </button>
                  )}
                  <button
                    type="button"
                    className="ebar__btn"
                    title="Перезаписать профиль текущей раскладкой"
                    onClick={() => overwriteProfile(id)}
                  >
                    Сохранить текущую
                  </button>
                  <button
                    type="button"
                    className="ebar__btn"
                    onClick={() => {
                      setRenaming(id);
                      setRenameText(p.name);
                    }}
                  >
                    Переименовать
                  </button>
                  <button
                    type="button"
                    className="ebar__btn plib__del"
                    disabled={profileOrder.length <= 1}
                    title={
                      profileOrder.length <= 1
                        ? "Нельзя удалить единственный профиль"
                        : "Удалить профиль"
                    }
                    onClick={() => deleteProfile(id, window.innerWidth, window.innerHeight)}
                  >
                    Удалить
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
  const resultMode = snapshot.result != null;
  const palette = media?.palette ?? snapshot.palette ?? DEFAULT_PALETTE;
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

      <EditBar snapshot={snapshot} diag={diag} editMode={editMode} />
      <DynamicIsland promptAuth={promptAuth} onPromptAuthHandled={handlePromptAuth} />

      {editMode && <div className="grid-overlay" aria-hidden="true" />}
    </div>
  );
}
