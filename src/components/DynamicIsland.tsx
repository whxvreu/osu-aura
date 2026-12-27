import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { useShallow } from "zustand/react/shallow";
import { api, IS_TAURI, mockPointer } from "../api";
import { clamp, fmtInt, fmtPp, fmtTime } from "../format";
import { dict, useLang } from "../i18n";
import { useApp, useLayout } from "../store";
import { AnalyzerBody } from "./AnalyzerBody";
import { MapSearch } from "./MapSearch";
import { Visualizer } from "./Visualizer";

const RING_R = 24;
const RING_C = 2 * Math.PI * RING_R;

const RU = {
  offline: "osu! не запущен",
  demoMode: "Демо-режим",
  standard: "osu!standard",
  offlineHint: "Ctrl+Alt+O — настройки и демо",
  demoHint: "Синтетическое демо · реальные карты",
  noMap: "Нет данных карты",
  searchTitle: "osu! Aura · поиск",
  searchSub: "Карты, игроки и профили · скачивание карт сразу в osu! · клик вне панели или Esc закроет",
  acc: "ACCURACY",
  score: "SCORE",
  ppResult: "PP ЗА СКОР",
  ppLive: "LIVE PP",
  combo: "COMBO",
  mapMax: "map",
  max: "max",
  noHits: "no hits yet",
  ppForScore: (pp: string) => `PP за этот скор: ${pp} pp`,
  closeSearchLabel: "Закрыть поиск карт",
  closeEsc: "Закрыть (Esc)",
  analyzeReplay: "Проанализировать реплей",
  analyzingReplay: "Анализирую…",
  analyzeReplayHint: "Разобрать только что сыгранный реплей в окне анализатора",
  replayError: "Не удалось найти или разобрать реплей",
  analyzerTitle: "osu! Aura · анализатор",
  analyzerSub: "Ошибки по нотам, визуализация и совет по области планшета",
  backToSearch: "Поиск карт",
};
const EN: typeof RU = {
  offline: "osu! is not running",
  demoMode: "Demo mode",
  standard: "osu!standard",
  offlineHint: "Ctrl+Alt+O — settings & demo",
  demoHint: "Synthetic demo · real beatmaps",
  noMap: "No beatmap data",
  searchTitle: "osu! Aura · search",
  searchSub: "Beatmaps, players & profiles · downloads open right in osu! · click outside or Esc to close",
  acc: "ACCURACY",
  score: "SCORE",
  ppResult: "PP FOR SCORE",
  ppLive: "LIVE PP",
  combo: "COMBO",
  mapMax: "map",
  max: "max",
  noHits: "no hits yet",
  ppForScore: (pp: string) => `PP for this score: ${pp} pp`,
  closeSearchLabel: "Close beatmap search",
  closeEsc: "Close (Esc)",
  analyzeReplay: "Analyze replay",
  analyzingReplay: "Analyzing…",
  analyzeReplayHint: "Review the replay you just played in the analyzer window",
  replayError: "Could not find or parse the replay",
  analyzerTitle: "osu! Aura · analyzer",
  analyzerSub: "Per-note errors, visualizer and tablet area advice",
  backToSearch: "Beatmap search",
};

interface DynamicIslandProps {
  /** First launch without saved OAuth keys: open the map panel with the key prompt. */
  promptAuth?: boolean;
  onPromptAuthHandled?: () => void;
}

export function DynamicIsland({ promptAuth = false, onPromptAuthHandled }: DynamicIslandProps) {
  const { map, gp, result, demo, connected, gameState } = useApp(
    useShallow((s) => {
      const snap = s.snapshot;
      return {
        map: snap.map,
        gp: snap.gameplay,
        result: snap.result,
        demo: snap.demo,
        connected: snap.connected,
        gameState: snap.gameState,
      };
    }),
  );
  const editMode = useApp((s) => s.editMode);
  const lang = useLang();
  const T = dict(lang, RU, EN);
  const bgData = useApp((s) =>
    s.snapshot.map ? s.media[s.snapshot.map.key]?.bgData ?? null : null,
  );

  const active = gp.active;
  const resultMode = result != null;
  const offline = !map && !demo;

  // Dev-only: `?mockSearch` opens the search panel in the browser preview,
  // `?mockAnalyzer` opens the embedded analyzer panel directly.
  const mockSearch =
    !IS_TAURI &&
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).has("mockSearch");
  const mockAnalyzer =
    !IS_TAURI &&
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).has("mockAnalyzer");
  const [hover, setHover] = useState(false);
  const [expanded, setExpanded] = useState(mockSearch || mockAnalyzer);
  const [hold, setHold] = useState(0);
  const [holding, setHolding] = useState(false);
  const [browserOpen, setBrowserOpen] = useState(mockSearch);
  const [analyzerOpen, setAnalyzerOpen] = useState(mockAnalyzer);
  const [resultPanel, setResultPanel] = useState(false);
  const [analyzingReplay, setAnalyzingReplay] = useState(false);
  const [replayError, setReplayError] = useState<string | null>(null);
  const expandedRef = useRef(expanded);
  const activeRef = useRef(active);
  const resultModeRef = useRef(resultMode);
  const browserOpenRef = useRef(browserOpen);
  const analyzerOpenRef = useRef(analyzerOpen);
  const resultPanelRef = useRef(resultPanel);
  const islandRef = useRef<HTMLDivElement>(null);
  const resetTimer = useRef<number | null>(null);

  expandedRef.current = expanded;
  activeRef.current = active;
  resultModeRef.current = resultMode;
  browserOpenRef.current = browserOpen;
  analyzerOpenRef.current = analyzerOpen;
  resultPanelRef.current = resultPanel;
  const panelOpen = browserOpen || analyzerOpen;

  const closePanels = useCallback(() => {
    if (!browserOpenRef.current && !analyzerOpenRef.current) return;
    browserOpenRef.current = false;
    analyzerOpenRef.current = false;
    setBrowserOpen(false);
    setAnalyzerOpen(false);
    setExpanded(false);
    setHolding(false);
    setHold(0);
    setHover(false);
    setReplayError(null);
    void api.setOverlayInteractive(false);
  }, []);
  const closeSearch = closePanels;

  const openSearch = useCallback(() => {
    if (browserOpenRef.current) return;
    analyzerOpenRef.current = false;
    setAnalyzerOpen(false);
    browserOpenRef.current = true;
    setBrowserOpen(true);
    setExpanded(true);
    setHolding(false);
    setHold(0);
    setHover(false);
    void api.setOverlayInteractive(true);
  }, []);

  const openAnalyzerPanel = useCallback(() => {
    browserOpenRef.current = false;
    setBrowserOpen(false);
    analyzerOpenRef.current = true;
    setAnalyzerOpen(true);
    setExpanded(true);
    setHolding(false);
    setHold(0);
    setHover(false);
    setReplayError(null);
    void api.setOverlayInteractive(true);
  }, []);

  const backToSearch = useCallback(() => {
    if (!analyzerOpenRef.current) return;
    analyzerOpenRef.current = false;
    setAnalyzerOpen(false);
    openSearch();
  }, [openSearch]);

  // Results panel: hold opens the stats card and makes it clickable so the
  // "Analyze replay" button can receive the click; clicking outside closes it.
  const closeResultPanel = useCallback(() => {
    if (!resultPanelRef.current) return;
    resultPanelRef.current = false;
    setResultPanel(false);
    setExpanded(false);
    setHolding(false);
    setHold(0);
    setHover(false);
    setReplayError(null);
    void api.setOverlayInteractive(false);
  }, []);

  // Launcher requests the beatmap search panel (`open-search` event).
  useEffect(() => {
    let alive = true;
    let off: (() => void) | null = null;
    api
      .onOpenSearch(() => {
        if (alive) openSearch();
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
  }, [openSearch]);

  // Backend-driven hover + hold gesture (Tauri mode) / mock events (browser preview).
  useEffect(() => {
    let alive = true;
    const offs: Array<() => void> = [];
    const add = (p: Promise<() => void>) => {
      p.then((fn) => {
        if (alive) offs.push(fn);
        else fn();
      }).catch(() => {});
    };

    add(
      api.onIslandHover((over) => {
        setHover(over);
        if (!over) {
          setHolding(false);
          setHold(0);
          // The search/analyzer panel stays open until the user clicks outside of it.
          if (browserOpenRef.current || analyzerOpenRef.current) return;
          setExpanded(false);
        }
      }),
    );
    add(
      api.onIslandHold((e) => {
        if (expandedRef.current || browserOpenRef.current || analyzerOpenRef.current) return;
        if (e.phase === "start") {
          setHolding(true);
          setHold(0.001);
        } else if (e.phase === "progress") {
          setHolding(true);
          setHold(clamp(e.progress, 0, 1));
        } else if (e.phase === "complete") {
          setHolding(false);
          setHold(1);
          setExpanded(true);
          if (!activeRef.current && !resultModeRef.current) {
            // Menu / song select: open the map search panel inside the island.
            openSearch();
          } else if (resultModeRef.current) {
            // Results screen: make the stats card clickable (Analyze replay).
            resultPanelRef.current = true;
            setResultPanel(true);
            void api.setOverlayInteractive(true);
          }
          if (resetTimer.current) window.clearTimeout(resetTimer.current);
          resetTimer.current = window.setTimeout(() => setHold(0), 520);
        } else {
          setHolding(false);
          setHold(0);
        }
      }),
    );

    return () => {
      alive = false;
      offs.forEach((fn) => fn());
      if (resetTimer.current) window.clearTimeout(resetTimer.current);
    };
  }, [openSearch]);

  // Entering edit mode or starting a play closes the search panel.
  // (The dev-only `?mockSearch` preview runs on a mock snapshot that is always playing.)
  useEffect(() => {
    if (mockSearch) return;
    if (browserOpen && (editMode || active || resultMode)) closeSearch();
  }, [browserOpen, editMode, active, resultMode, closeSearch, mockSearch]);

  useEffect(() => {
    if (mockAnalyzer) return;
    if (analyzerOpen && (editMode || active)) closePanels();
  }, [analyzerOpen, editMode, active, closePanels, mockAnalyzer]);

  // Leaving a play/result mode collapses a stale stats panel.
  useEffect(() => {
    if (expanded && !panelOpen && !active && !resultMode) {
      setExpanded(false);
      setHold(0);
      setHolding(false);
    }
  }, [expanded, panelOpen, active, resultMode]);

  // The clickable results card closes when the mode changes, on Esc, or when
  // editing starts. It also gives the input polling back to the island.
  useEffect(() => {
    if (resultPanel && (editMode || active || !resultMode)) closeResultPanel();
  }, [resultPanel, editMode, active, resultMode, closeResultPanel]);

  useEffect(() => {
    if (!resultPanel) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeResultPanel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [resultPanel, closeResultPanel]);

  const onAnalyzeReplay = async () => {
    if (analyzingReplay) return;
    setAnalyzingReplay(true);
    setReplayError(null);
    try {
      // The backend finds the newest replay for this beatmap and analyses it;
      // the report then opens right inside this island panel.
      await api.analyzeLatestReplay();
      resultPanelRef.current = false;
      setResultPanel(false);
      openAnalyzerPanel();
    } catch {
      setReplayError(T.replayError);
    } finally {
      setAnalyzingReplay(false);
    }
  };

  // First launch without OAuth credentials: ask for the key and open the auth page.
  useEffect(() => {
    if (!promptAuth || panelOpen || expanded || editMode || active || resultMode) return;
    const osuReady = connected || demo || gameState !== "offline";
    if (!osuReady) return;
    onPromptAuthHandled?.();
    openSearch();
  }, [
    promptAuth,
    panelOpen,
    expanded,
    editMode,
    active,
    resultMode,
    connected,
    demo,
    gameState,
    onPromptAuthHandled,
    openSearch,
  ]);

  // Browser preview: drive the same events from DOM pointer handlers.
  useEffect(() => {
    if (IS_TAURI) return;
    const up = () => mockPointer.down(false);
    const blur = () => {
      mockPointer.down(false);
      mockPointer.hover(false);
    };
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      window.removeEventListener("blur", blur);
    };
  }, []);

  // Report the island's on-screen rectangle (physical pixels) so the global
  // Rust polling loop can detect hover / LMB hold while the window is click-through.
  const report = useCallback(() => {
    const el = islandRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    void api.reportIslandRect({ x: r.left, y: r.top, w: r.width, h: r.height }, dpr);
  }, []);

  useLayoutEffect(() => {
    report();
    const el = islandRef.current;
    if (!el) return;
    let raf = 0;
    const schedule = () => {
      if (raf) return;
      raf = window.requestAnimationFrame(() => {
        raf = 0;
        report();
      });
    };
    const ro = new ResizeObserver(schedule);
    ro.observe(el);
    window.addEventListener("resize", schedule);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", schedule);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, [report]);

  const hits = gp.hits;
  const pp = gp.pp;
  const isResult = resultMode && result != null;
  const dispHits = isResult ? result.hits : hits;
  const total = dispHits.n300 + dispHits.n100 + dispHits.n50 + dispHits.miss;
  const dispAcc = isResult ? result.accuracy : gp.accuracy;
  const rawGrade = isResult ? result.grade : gp.grade;
  const grade = rawGrade && rawGrade !== "-" ? rawGrade : "–";
  const accText = total > 0 ? `${dispAcc.toFixed(2)}%` : "—";
  const dispScore = isResult ? result.score : gp.score;
  const dispCombo = isResult ? result.combo : gp.combo;
  const ppMain = isResult ? fmtPp(result.pp) : fmtPp(pp?.live);
  const ppSub = isResult ? `Map PP ${fmtPp(map?.previewPp)}` : `FC ${fmtPp(pp?.fc)}pp`;
  const delta = pp?.delta ?? 0;
  const progress = clamp(gp.progress, 0, 1);
  const totalMs = map?.lengthMs ?? 0;
  const elapsedMs = clamp(gp.timeMs, 0, totalMs || gp.timeMs);

  const defaultTitle = map?.title?.trim()
    ? map.title
    : offline
      ? T.offline
      : demo
        ? T.demoMode
        : T.standard;
  const defaultSubtitle = map
    ? `${map.artist} · ${map.version}`
    : offline
      ? T.offlineHint
      : demo
        ? T.demoHint
        : T.noMap;
  const title = analyzerOpen ? T.analyzerTitle : browserOpen ? T.searchTitle : defaultTitle;
  const subtitle = analyzerOpen ? T.analyzerSub : browserOpen ? T.searchSub : defaultSubtitle;

  const modsLabel =
    !panelOpen && map && map.modsStr && map.modsStr !== "NM" ? map.modsStr : null;

  // Panel size comes from the editor ("Панель" sliders), clamped to the screen.
  const panelW = useLayout((s) => s.panelW);
  const panelH = useLayout((s) => s.panelH);
  const vw = typeof window !== "undefined" ? window.innerWidth : 1920;
  const vh = typeof window !== "undefined" ? window.innerHeight : 1080;
  const panelWidth = Math.min(panelW, Math.max(560, vw - 32));
  const panelHeight = Math.min(panelH, Math.max(400, vh - 100));
  const islandStyle = panelOpen
    ? ({
        width: panelWidth,
        height: panelHeight,
        "--browser-w": `${panelWidth}px`,
        "--browser-h": `${panelHeight}px`,
      } as CSSProperties)
    : undefined;

  return (
    <>
      {panelOpen && (
        <div className="imaps-scrim" aria-hidden="true" onPointerUp={closePanels} />
      )}
      {resultPanel && expanded && !panelOpen && (
        <div
          className="imaps-scrim imaps-scrim--clear"
          aria-hidden="true"
          onPointerUp={closeResultPanel}
        />
      )}
      <div className="island-dock">
        <div
          ref={islandRef}
          className={[
            "island",
            expanded ? "island--expanded" : "",
            panelOpen ? "island--browser" : "",
            analyzerOpen ? "island--analyzer" : "",
            resultPanel ? "island--result" : "",
            hover ? "island--hover" : "",
            holding ? "island--holding" : "",
            active ? "island--playing" : "",
            editMode ? "island--edit" : "",
          ]
            .filter(Boolean)
            .join(" ")}
          style={islandStyle}
        onPointerEnter={() => {
          if (!IS_TAURI) mockPointer.hover(true);
        }}
        onPointerLeave={() => {
          if (!IS_TAURI) {
            mockPointer.hover(false);
            mockPointer.down(false);
          }
        }}
        onPointerDown={(e) => {
          if (!IS_TAURI) {
            e.preventDefault();
            if (!panelOpen) mockPointer.down(true);
          }
        }}
        onContextMenu={(e) => {
          if (panelOpen) e.preventDefault();
        }}
      >
        <div className="island__aura" aria-hidden="true" />

        <div className="island__header">
          <div className="island__art">
            {bgData ? (
              <img src={bgData} alt="" draggable={false} />
            ) : (
              <div className="island__art-fallback">
                <span className="island__art-ring" />
                <span className="island__art-dot" />
              </div>
            )}
          </div>
          <div className="island__titles">
            <div className="island__title">{title}</div>
            <div className="island__subtitle">
              <span className="island__subtitle-text">{subtitle}</span>
              {modsLabel && <span className="pill island__mods">{modsLabel}</span>}
              {demo && !panelOpen && <span className="pill island__demo-pill">DEMO</span>}
            </div>
          </div>
          {panelOpen ? (
            <button
              type="button"
              className="island__close"
              aria-label={T.closeSearchLabel}
              title={T.closeEsc}
              onClick={closePanels}
            >
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            </button>
          ) : (
            <Visualizer
              bars={12}
              active={active}
              mapKey={map?.key ?? null}
              timeMs={gp.timeMs}
            />
          )}
        </div>

        {browserOpen && <MapSearch onClose={closePanels} onOpenAnalyzer={openAnalyzerPanel} />}

        {analyzerOpen && (
          <div className="imaps an-ipanel">
            <div className="an-ipanel__bar">
              <button type="button" className="imaps__backbtn" onClick={backToSearch}>
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M15 5l-7 7 7 7" />
                </svg>
                {T.backToSearch}
              </button>
              <span className="an-ipanel__hint">{T.analyzerSub}</span>
            </div>
            <AnalyzerBody variant="island" />
          </div>
        )}

        {!panelOpen && (
          <div className="island__details" aria-hidden={!expanded}>
            <div className="island__stats">
              <div className="istat">
                <div className="istat__label">
                  {T.acc}
                  <span className="istat__grade">{grade}</span>
                </div>
                <div className="istat__value">{accText}</div>
                <div className="istat__sub">
                  {total > 0
                    ? `${fmtInt(dispHits.n300)} / ${fmtInt(dispHits.n100)} / ${fmtInt(dispHits.n50)}`
                    : T.noHits}
                </div>
              </div>

              <div className="istat">
                <div className="istat__label">{T.score}</div>
                <div className="istat__value istat__value--score">{fmtInt(dispScore)}</div>
                <div className="istat__sub">
                  {map ? `${map.stars.toFixed(2)}★ · ${Math.round(map.bpm)} BPM` : "—"}
                </div>
              </div>

              <div className="istat">
                <div className="istat__label">
                  {isResult ? T.ppResult : T.ppLive}
                  {!isResult && delta !== 0 && (
                    <span className={`istat__delta ${delta > 0 ? "is-up" : "is-down"}`}>
                      {delta > 0 ? "+" : ""}
                      {delta.toFixed(1)}
                    </span>
                  )}
                </div>
                <div className="istat__value istat__value--pp">
                  {ppMain}
                  <span className="istat__unit">pp</span>
                </div>
                <div className="istat__sub">{ppSub}</div>
              </div>

              <div className="istat">
                <div className="istat__label">{T.combo}</div>
                <div className="istat__value">
                  {fmtInt(dispCombo)}
                  <span className="istat__unit">x</span>
                </div>
                <div className="istat__sub">
                  {isResult
                    ? map
                      ? `${T.mapMax} ${fmtInt(map.maxCombo)}x`
                      : "max combo"
                    : `${T.max} ${fmtInt(gp.maxCombo)}x${map ? ` · ${T.mapMax} ${fmtInt(map.maxCombo)}x` : ""}`}
                </div>
              </div>
            </div>

            <div className="island__bottom">
              <div className="ihits">
                <div className="ihit ihit--300">
                  <span>300</span>
                  <b>{fmtInt(dispHits.n300)}</b>
                </div>
                <div className="ihit ihit--100">
                  <span>100</span>
                  <b>{fmtInt(dispHits.n100)}</b>
                </div>
                <div className="ihit ihit--50">
                  <span>50</span>
                  <b>{fmtInt(dispHits.n50)}</b>
                </div>
                <div className="ihit ihit--miss">
                  <span>✕</span>
                  <b>{fmtInt(dispHits.miss)}</b>
                </div>
              </div>
              {isResult ? (
                <div className="iprogress iresult">
                  <div className="iprogress__times">
                    <span>{result.modsStr && result.modsStr !== "NM" ? result.modsStr : "NM"}</span>
                    <span className="iprogress__pct">
                      {map ? `${map.stars.toFixed(2)}★` : ""}
                    </span>
                  </div>
                  <div className="iresult__actions">
                    <div className="iresult__badge">
                      <i className="iresult__ring" aria-hidden="true" />
                      +{fmtPp(result.pp)} pp
                    </div>
                    <button
                      type="button"
                      className={`iresult__analyze ${analyzingReplay ? "is-busy" : ""}`}
                      onClick={() => void onAnalyzeReplay()}
                      disabled={analyzingReplay}
                      title={T.analyzeReplayHint}
                    >
                      <svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true">
                        <circle cx="12" cy="12" r="7.2" fill="none" stroke="currentColor" strokeWidth="2" />
                        <circle cx="12" cy="12" r="2.4" fill="currentColor" />
                        <path
                          d="M12 2.2v2.6M12 19.2v2.6M2.2 12h2.6M19.2 12h2.6"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                        />
                      </svg>
                      <span>{analyzingReplay ? T.analyzingReplay : T.analyzeReplay}</span>
                    </button>
                  </div>
                  {replayError && <div className="iresult__error">{replayError}</div>}
                </div>
              ) : (
                <div className="iprogress">
                  <div className="iprogress__times">
                    <span>{fmtTime(elapsedMs)}</span>
                    <span className="iprogress__pct">{Math.round(progress * 100)}%</span>
                    <span>{fmtTime(totalMs)}</span>
                  </div>
                  <div className="ibar">
                    <div className="ibar__fill" style={{ width: `${progress * 100}%` }} />
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        <div
          className={`island__hold ${hold > 0 || (!expanded && (hover || holding)) ? "is-visible" : ""}`}
          aria-hidden="true"
        >
          <div className="island__hold-fill" style={{ transform: `scaleX(${hold})` }} />
        </div>
      </div>

      {/* Detached side circle (split island): map progress while playing, or
          the PP earned by the score on a results / replay info screen (it merges
          into the expanded island and is hidden while the panel is open). */}
      {!expanded && active && (
        <div className="island-side island-side--progress" aria-hidden="true">
          <svg viewBox="0 0 56 56">
            <circle className="island-side__track" cx="28" cy="28" r={RING_R} />
            <circle
              className="island-side__fill"
              cx="28"
              cy="28"
              r={RING_R}
              strokeDasharray={`${RING_C}`}
              strokeDashoffset={RING_C * (1 - progress)}
              transform="rotate(-90 28 28)"
            />
          </svg>
          <span className="island-side__pct">{Math.round(progress * 100)}%</span>
        </div>
      )}
      {!expanded && !active && isResult && (
        <div
          className="island-side island-side--pp"
          title={T.ppForScore(fmtPp(result.pp))}
        >
          <span className="island-side__label">PP</span>
          <span className="island-side__value">{fmtPp(result.pp)}</span>
        </div>
      )}
      </div>
    </>
  );
}
