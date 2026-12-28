import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ChangeEvent } from "react";
import { api } from "../api";
import {
  adviceHeadline,
  adviceWhy,
  flagLabel,
  fmtMm,
  qualityLabel,
  qualityTitle,
  signed,
  sourceLabel,
} from "../analyzerText";
import { dict, useLang } from "../i18n";
import type {
  AnalyzerHistoryEntry,
  AnalyzerNote,
  AnalyzerReport,
  AnalyzerSummary,
  ClickEvent,
  CursorPoint,
  DetectResult,
} from "../types";
const EMPTY_CURSOR_TRACK: CursorPoint[] = [];
const EMPTY_CLICKS: ClickEvent[] = [];
import { AnalyzerTimeline } from "./AnalyzerTimeline";
import { AnalyzerTraits } from "./AnalyzerTraits";
import { AnalyzerViz } from "./AnalyzerViz";

const RU = {
  session: "Сессия",
  noSession: "Пока нет данных. Запусти карту в osu! — анализ идёт в реальном времени.",
  live: "идёт игра",
  inactive: "сессия завершена",
  replay: "реплей",
  demo: "демо",
  archivePill: "архив",
  backToLive: "Показать текущую",
  replayMeta: "Реплей",
  currentSession: "Текущая",
  maps: "Карты",
  adviceBasis: (sessions: number, notes: number) =>
    `Учтено: ${sessions} сесс. · ${notes} нот`,
  notes: "нот",
  hits: "попаданий",
  misses: "промахов",
  timingMean: "Среднее ошибки",
  sigma: "Сигма тайминга",
  ur: "UR",
  timedSamples: (n: number) => `тайминг: ${n} нот`,
  insufficient: "мало данных",
  p90Abs: "p90 |ошибки|",
  ci95: "95% ДИ",
  aimMean: "Аим в среднем",
  aimP90: "Аим p90",
  late: "поздних",
  edge: "у края",
  tablet: "Область планшета",
  width: "Ширина",
  height: "Высота",
  mm: "мм",
  saveArea: "Сохранить",
  clearArea: "Сбросить область",
  autoDetect: "Определить автоматически",
  detecting: "Определяю…",
  detectNone: "Автоопределение не нашло область — введи её вручную.",
  detectFound: (src: string) => `Найдено: ${src} — нажми «Сохранить», чтобы применить`,
  experimental: "экспериментально",
  source: "Источник",
  archiveTruncated: (archived: number, total: number) =>
    `В архиве сохранено ${archived} из ${total} нот (сводка — по полной сессии)`,
  uploadReplay: "Загрузить реплей",
  uploadingReplay: "Анализирую…",
  replayLoaded: (name: string) => `Реплей загружен: ${name}`,
  replayBadFile: "Выбери файл реплея osu! (.osr).",
  replayErr: (code: string): string => {
    switch (code) {
      case "osu_dir_not_found":
        return "Не найдена папка osu! (Songs). Проверь установку osu!.";
      case "map_not_found":
        return "Карта для этого реплея не найдена в osu!\\Songs или osu!.db.";
      case "map_parse":
        return "Не удалось разобрать файл карты (.osu).";
      case "mode":
        return "Поддерживается только osu!standard (mode 0).";
      case "format":
        return "Файл не похож на реплей osu!stable (.osr).";
      case "lzma":
        return "Не удалось распаковать данные реплея.";
      case "empty":
        return "В реплее слишком мало кадров или он пуст.";
      case "size":
        return "Файл реплея пустой или слишком большой (макс. 32 МБ).";
      case "upload_decode":
        return "Ошибка передачи файла.";
      case "open":
        return "Не удалось открыть файл.";
      default:
        return "Не удалось разобрать реплей.";
    }
  },
  speedPressure: "Скорость",
  precisionPressure: "Точность",
  saved: "Сохранено",
  invalid: "Введи ширину и высоту в миллиметрах (5…600).",
  table: "Ошибки по нотам",
  vizTab: "Визуализация",
  tableTab: "Таблица",
  traitsTab: "Характеристики",
  filterAll: "Все",
  filterMiss: "Промахи",
  filterLate: "Поздние",
  filterEarly: "Ранние",
  filterEdge: "У края",
  reset: "Сбросить сессию",
  colTime: "Время",
  colType: "Тип",
  colJump: "Переход",
  colTiming: "Тайминг",
  colAim: "Аим",
  aimUncertainty: "неопределённость позиции",
  colVerdict: "Итог",
  colReason: "Причина",
  noNotes: "Нот пока нет.",
  noMatch: "Нет нот под этот фильтр.",
  reasonLate: "поздно",
  reasonEarly: "рано",
  reasonEdge: "у края",
  reasonNotReached: "не доехал",
  reasonTiming: "тайминг",
  reasonUnknown: "—",
  areaNotSet: "не задана",
};

const EN: typeof RU = {
  session: "Session",
  noSession: "No data yet. Start a map in osu! — analysis runs live.",
  live: "playing",
  inactive: "session ended",
  replay: "replay",
  demo: "demo",
  archivePill: "archive",
  backToLive: "Show current",
  replayMeta: "Replay",
  currentSession: "Current",
  maps: "Maps",
  adviceBasis: (sessions: number, notes: number) =>
    `Based on: ${sessions} sess. · ${notes} notes`,
  notes: "notes",
  hits: "hits",
  misses: "misses",
  timingMean: "Mean error",
  sigma: "Timing sigma",
  ur: "UR",
  timedSamples: (n: number) => `timing: ${n} notes`,
  insufficient: "insufficient data",
  p90Abs: "p90 |error|",
  ci95: "95% CI",
  aimMean: "Mean aim",
  aimP90: "Aim p90",
  late: "late",
  edge: "edge",
  tablet: "Tablet area",
  width: "Width",
  height: "Height",
  mm: "mm",
  saveArea: "Save",
  clearArea: "Clear area",
  autoDetect: "Auto-detect",
  detecting: "Detecting…",
  detectNone: "Auto-detect found no area — enter it manually.",
  detectFound: (src: string) => `Found: ${src} — press “Save” to apply`,
  experimental: "experimental",
  source: "Source",
  archiveTruncated: (archived: number, total: number) =>
    `Archive stores ${archived} of ${total} notes (summary uses the full session)`,
  uploadReplay: "Load replay",
  uploadingReplay: "Analyzing…",
  replayLoaded: (name: string) => `Replay loaded: ${name}`,
  replayBadFile: "Pick an osu! replay file (.osr).",
  replayErr: (code: string): string => {
    switch (code) {
      case "osu_dir_not_found":
        return "osu! folder (Songs) not found. Check your osu! installation.";
      case "map_not_found":
        return "Beatmap for this replay was not found in osu!\\Songs or osu!.db.";
      case "map_parse":
        return "Could not parse the beatmap file (.osu).";
      case "mode":
        return "Only osu!standard (mode 0) is supported.";
      case "format":
        return "The file does not look like an osu!stable replay (.osr).";
      case "lzma":
        return "Could not decompress the replay data.";
      case "empty":
        return "The replay has too few frames or is empty.";
      case "size":
        return "The replay file is empty or too large (max 32 MB).";
      case "upload_decode":
        return "File transfer failed.";
      case "open":
        return "Could not open the file.";
      default:
        return "Could not parse the replay.";
    }
  },
  speedPressure: "Speed",
  precisionPressure: "Precision",
  saved: "Saved",
  invalid: "Enter width and height in millimetres (5…600).",
  table: "Per-note errors",
  vizTab: "Visualizer",
  tableTab: "Table",
  traitsTab: "Traits",
  filterAll: "All",
  filterMiss: "Misses",
  filterLate: "Late",
  filterEarly: "Early",
  filterEdge: "Edge",
  reset: "Reset session",
  colTime: "Time",
  colType: "Type",
  colJump: "Jump",
  colTiming: "Timing",
  colAim: "Aim",
  aimUncertainty: "position uncertainty",
  colVerdict: "Verdict",
  colReason: "Reason",
  noNotes: "No notes yet.",
  noMatch: "No notes match this filter.",
  reasonLate: "late",
  reasonEarly: "early",
  reasonEdge: "edge",
  reasonNotReached: "not reached",
  reasonTiming: "timing",
  reasonUnknown: "—",
  areaNotSet: "not set",
};

type Filter = "all" | "miss" | "late" | "early" | "edge";
type View = "viz" | "table" | "traits";

function fmtClock(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function pct(v: number): string {
  return `${Math.round(v * 100)}%`;
}

function urText(s: AnalyzerSummary): string {
  if (s.statsStatus === "no_data" || s.statsStatus === "insufficient_data") return "—";
  return `${Math.round(s.ur)} UR`;
}

function fmtDay(secs: number, lang: string): string {
  try {
    return new Date(secs * 1000).toLocaleString(lang === "en" ? "en-GB" : "ru-RU", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

export function AnalyzerBody({ variant = "window" }: { variant?: "window" | "island" }) {
  const lang = useLang();
  const T = dict(lang, RU, EN);
  const [liveReport, setLiveReport] = useState<AnalyzerReport | null>(null);
  const [history, setHistory] = useState<AnalyzerHistoryEntry[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [historyReport, setHistoryReport] = useState<AnalyzerReport | null>(null);
  const [detect, setDetect] = useState<DetectResult | null>(null);
  const [detecting, setDetecting] = useState(false);
  const [uploadingReplay, setUploadingReplay] = useState(false);
  const replayInputRef = useRef<HTMLInputElement | null>(null);
  const [wInput, setWInput] = useState("");
  const [hInput, setHInput] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [view, setView] = useState<View>("viz");
  const [activeNoteIndex, setActiveNoteIndex] = useState<number | null>(null);
  const [playTime, setPlayTime] = useState<number | null>(null);
  const [seek, setSeek] = useState<{ timeMs: number; seq: number } | null>(null);
  const seekSeq = useRef(0);
  const syncedArea = useRef(false);
  const msgTimer = useRef<number | null>(null);
  const touchedHistory = useRef(false);
  const selectedIdRef = useRef<number | null>(null);

  selectedIdRef.current = selectedId;

  const flash = useCallback((text: string) => {
    setMessage(text);
    if (msgTimer.current != null) window.clearTimeout(msgTimer.current);
    msgTimer.current = window.setTimeout(() => setMessage(null), 3200);
  }, []);

  const refresh = useCallback(async () => {
    let live: AnalyzerReport | null = null;
    try {
      live = await api.getAnalyzerReport();
      setLiveReport(live);
      if (!syncedArea.current && live.summary.advice.haveArea) {
        syncedArea.current = true;
        setWInput(fmtMm(live.summary.advice.areaW));
        setHInput(fmtMm(live.summary.advice.areaH));
      }
    } catch {
      // ignored
    }
    let hist: AnalyzerHistoryEntry[] = [];
    try {
      hist = await api.getAnalyzerHistory();
      setHistory(hist);
    } catch {
      // ignored
    }
    // A freshly opened replay takes priority over whatever map was selected.
    if (live?.summary.source === "replay" && selectedIdRef.current != null) {
      selectedIdRef.current = null;
      setSelectedId(null);
      setHistoryReport(null);
    }
    let sel = selectedIdRef.current;
    if (sel == null && !touchedHistory.current && hist.length > 0 && (!live || live.summary.notes === 0)) {
      sel = hist[0].id;
      selectedIdRef.current = sel;
      setSelectedId(sel);
    }
    if (sel != null) {
      try {
        const r = await api.getAnalyzerHistorySession(sel);
        if (selectedIdRef.current === sel) setHistoryReport(r);
      } catch {
        // ignored
      }
    } else {
      setHistoryReport(null);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const t = window.setInterval(() => void refresh(), 900);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearInterval(t);
      window.removeEventListener("focus", refresh);
      if (msgTimer.current != null) window.clearTimeout(msgTimer.current);
    };
  }, [refresh]);

  const isHistory = selectedId != null;
  const report = isHistory ? historyReport : liveReport;
  const summary = report?.summary;
  const notes = report?.notes ?? [];
  const advice = summary?.advice;
  const selectedEntry = isHistory ? history.find((h) => h.id === selectedId) : undefined;

  const selectSession = (id: number | null) => {
    touchedHistory.current = true;
    selectedIdRef.current = id;
    setSelectedId(id);
    setHistoryReport(null);
    void refresh();
  };

  const onSave = async () => {
    const w = Number(wInput.replace(",", "."));
    const h = Number(hInput.replace(",", "."));
    if (!Number.isFinite(w) || !Number.isFinite(h) || w < 5 || h < 5 || w > 600 || h > 600) {
      flash(T.invalid);
      return;
    }
    try {
      await api.setTabletArea(Math.round(w * 10) / 10, Math.round(h * 10) / 10);
      syncedArea.current = true;
      void refresh();
      flash(T.saved);
    } catch {
      flash(T.invalid);
    }
  };

  const onClear = async () => {
    try {
      await api.setTabletArea(null, null);
      syncedArea.current = false;
      void refresh();
    } catch {
      // ignored
    }
  };

  const onDetect = async () => {
    if (detecting) return;
    setDetecting(true);
    try {
      const res = await api.detectTabletArea();
      setDetect(res);
      if (res.found) {
        setWInput(fmtMm(res.found.width));
        setHInput(fmtMm(res.found.height));
        syncedArea.current = true;
      }
      void refresh();
    } catch {
      setDetect({ found: null, probes: [] });
    } finally {
      setDetecting(false);
    }
  };

  const onReset = async () => {
    try {
      await api.resetAnalyzer();
      void refresh();
    } catch {
      // ignored
    }
  };

  const onUseLive = async () => {
    try {
      await api.useLiveAnalyzer();
      touchedHistory.current = true;
      selectedIdRef.current = null;
      setSelectedId(null);
      setHistoryReport(null);
      void refresh();
    } catch {
      // ignored
    }
  };

  const onReplayFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".osr")) {
      flash(T.replayBadFile);
      return;
    }
    if (file.size <= 0 || file.size > 32 * 1024 * 1024) {
      flash(T.replayErr("size"));
      return;
    }
    setUploadingReplay(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const fr = new FileReader();
        fr.onload = () => resolve(String(fr.result ?? ""));
        fr.onerror = () => reject(new Error("upload_decode"));
        fr.readAsDataURL(file);
      });
      const comma = dataUrl.indexOf(",");
      const b64 = comma >= 0 ? dataUrl.slice(comma + 1) : "";
      if (!b64) throw new Error("upload_decode");
      const rep = await api.analyzeReplayBytes(b64, file.name);
      touchedHistory.current = true;
      selectedIdRef.current = null;
      setSelectedId(null);
      setHistoryReport(null);
      setLiveReport(rep);
      void refresh();
      flash(T.replayLoaded(file.name));
    } catch (err) {
      const code = typeof err === "string" ? err : err instanceof Error ? err.message : "";
      flash(T.replayErr(code));
    } finally {
      setUploadingReplay(false);
    }
  };

  const source = summary?.source ?? "live";
  const pillText = isHistory
    ? T.archivePill
    : source === "replay"
      ? T.replay
      : source === "demo"
        ? T.demo
        : summary?.active
          ? T.live
          : T.inactive;
  const pillClass = isHistory
    ? "is-replay"
    : source === "replay"
      ? "is-replay"
      : source === "demo"
        ? "is-demo"
        : summary?.active
          ? "is-live"
          : "";
  const showBackToCurrent = isHistory || source === "replay";

  const filtered = useMemo(() => {
    if (!report) return [];
    if (filter === "all") return report.notes;
    return report.notes.filter((n) => {
      switch (filter) {
        case "miss":
          return n.verdict === "miss";
        case "late":
          return n.timingMs != null && n.timingMs > 0;
        case "early":
          return n.timingMs != null && n.timingMs < 0;
        case "edge":
          return n.reason === "edge" || (n.aimR ?? 0) > 0.85;
        default:
          return true;
      }
    });
  }, [report, filter]);

  const rows = useMemo(() => filtered.slice().reverse(), [filtered]);

  const timelineKey = isHistory
    ? `h:${selectedId}`
    : `${source}|${summary?.replayFile ?? ""}|${summary?.mapName ?? ""}|${summary?.score ?? 0}|${summary?.active ? "live" : summary?.notes ?? 0}`;

  const onTimelineActive = useCallback((idx: number | null) => {
    setActiveNoteIndex(idx);
  }, []);
  const onTimelineTime = useCallback((t: number) => {
    setPlayTime(t);
  }, []);
  const seekNote = useCallback((n: AnalyzerNote) => {
    seekSeq.current += 1;
    setSeek({ timeMs: n.timeMs, seq: seekSeq.current });
  }, []);

  useEffect(() => {
    if (view !== "table" || activeNoteIndex == null) return;
    const el = document.querySelector(`[data-note-index="${activeNoteIndex}"]`);
    if (el instanceof HTMLElement) el.scrollIntoView({ block: "nearest" });
  }, [activeNoteIndex, view]);

  const reasonText = (reason: string): string => {
    switch (reason) {
      case "late":
        return T.reasonLate;
      case "early":
        return T.reasonEarly;
      case "edge":
        return T.reasonEdge;
      case "not_reached":
        return T.reasonNotReached;
      case "timing":
        return T.reasonTiming;
      case "":
        return "";
      default:
        return T.reasonUnknown;
    }
  };

  const areaKnown = Boolean(advice?.haveArea);
  const filters: Array<[Filter, string]> = [
    ["all", T.filterAll],
    ["miss", T.filterMiss],
    ["late", T.filterLate],
    ["early", T.filterEarly],
    ["edge", T.filterEdge],
  ];

  const timelineNode =
    notes.length > 0 ? (
      <AnalyzerTimeline
        notes={notes}
        resetKey={timelineKey}
        seek={seek}
        followEnd={!isHistory && source !== "replay"}
        onActiveIndex={onTimelineActive}
        onTime={onTimelineTime}
        lang={lang}
      />
    ) : null;

  return (
    <div className={`anwin__body ${variant === "island" ? "an-body--island" : ""}`}>
      <aside className="anwin__side">
        <section className="an-card">
          <div className="an-card__head">
            <span className="an-card__title">{T.session}</span>
            <span className={`an-pill ${pillClass}`}>{pillText}</span>
          </div>
          <div className="an-upload">
            <input
              ref={replayInputRef}
              type="file"
              accept=".osr"
              style={{ display: "none" }}
              onChange={(e) => void onReplayFile(e)}
            />
            <button
              type="button"
              className="an-btn"
              disabled={uploadingReplay}
              onClick={() => replayInputRef.current?.click()}
            >
              {uploadingReplay ? T.uploadingReplay : T.uploadReplay}
            </button>
          </div>
          {!summary || summary.notes === 0 ? (
            <p className="an-empty">{T.noSession}</p>
          ) : (
            <>
              {summary.mapName && <div className="an-mapname">{summary.mapName}</div>}
              {summary.quality?.label && (
                <div className="an-quality" title={qualityTitle(summary.quality, lang)}>
                  <span className="an-chip">{qualityLabel(summary.quality, lang)}</span>
                  {summary.metricVersion != null && (
                    <span className="an-chip">v{summary.metricVersion}</span>
                  )}
                  {(summary.quality?.flags ?? []).map((code) => (
                    <span key={code} className="an-chip an-chip--warn">
                      {flagLabel(code, lang)}
                    </span>
                  ))}
                </div>
              )}
              {isHistory && selectedEntry && (
                <div className="an-mapdate">{fmtDay(selectedEntry.savedAt, lang)}</div>
              )}
              {report?.notesTotal != null && report.notesArchived != null && (
                <div className="an-mapdate">
                  {T.archiveTruncated(report.notesArchived, report.notesTotal)}
                </div>
              )}
              {!isHistory && source === "replay" && (
                <div className="an-replaymeta">
                  <div className="an-replaymeta__chips">
                    {summary.player && <span className="an-chip">{summary.player}</span>}
                    {summary.mods && <span className="an-chip">{summary.mods}</span>}
                    <span className="an-chip">{Math.round(summary.score).toLocaleString("ru-RU")}</span>
                    <span className="an-chip">{summary.accuracy.toFixed(2)}%</span>
                  </div>
                  {summary.replayFile && (
                    <div className="an-replaymeta__file" title={summary.replayFile}>
                      {T.replayMeta}: {summary.replayFile}
                    </div>
                  )}
                </div>
              )}
              {(() => {
                const unavailable =
                  summary.statsStatus === "no_data" ||
                  summary.statsStatus === "insufficient_data";
                const dash = "—";
                const urTitle =
                  summary.urCiLow != null && summary.urCiHigh != null
                    ? `${T.ur} ${T.ci95}: ${summary.urCiLow.toFixed(0)}…${summary.urCiHigh.toFixed(0)} · ${T.timedSamples(summary.timingN ?? 0)}`
                    : `${T.timedSamples(summary.timingN ?? 0)}${unavailable ? ` · ${T.insufficient}` : ""}`;
                return (
                  <>
                    <div className="an-stats">
                      <div className="an-stat">
                        <span>{T.notes}</span>
                        <b>{summary.notes}</b>
                      </div>
                      <div className="an-stat">
                        <span>{T.hits}</span>
                        <b>{summary.hits}</b>
                      </div>
                      <div className="an-stat">
                        <span>{T.misses}</span>
                        <b className={summary.misses > 0 ? "is-bad" : ""}>{summary.misses}</b>
                      </div>
                      <div className="an-stat">
                        <span>{T.sigma}</span>
                        <b>
                          {unavailable ? dash : `${summary.timingSigma.toFixed(1)} ms`}
                        </b>
                      </div>
                      <div className="an-stat">
                        <span>{T.timingMean}</span>
                        <b>
                          {unavailable ? dash : `${signed(summary.timingMean, 1)} ms`}
                        </b>
                      </div>
                      <div className="an-stat" title={urTitle}>
                        <span>{T.ur}</span>
                        <b>{unavailable ? dash : summary.ur.toFixed(0)}</b>
                      </div>
                      <div className="an-stat">
                        <span>{T.aimMean}</span>
                        <b>{summary.hits > 0 ? `${summary.aimMeanR.toFixed(2)}R` : dash}</b>
                      </div>
                      <div className="an-stat">
                        <span>{T.aimP90}</span>
                        <b>{summary.hits > 0 ? `${summary.aimP90R.toFixed(2)}R` : dash}</b>
                      </div>
                    </div>
                    <div className="an-mini">
                      <span>
                        {T.late}:{" "}
                        <b>{unavailable ? dash : pct(summary.lateShare)}</b>
                      </span>
                      <span>
                        {T.edge}:{" "}
                        <b>{summary.hits > 0 ? pct(summary.edgeShare) : dash}</b>
                      </span>
                      {summary.timingP90Abs != null && !unavailable && (
                        <span title={T.p90Abs}>
                          {T.p90Abs}: <b>{summary.timingP90Abs.toFixed(1)} ms</b>
                        </span>
                      )}
                      {unavailable && <span>{T.insufficient}</span>}
                    </div>
                  </>
                );
              })()}
              {showBackToCurrent && (
                <button
                  type="button"
                  className="an-btn an-btn--ghost an-replaymeta__live"
                  onClick={() => (isHistory ? selectSession(null) : void onUseLive())}
                >
                  {T.backToLive}
                </button>
              )}
            </>
          )}
        </section>

        <section className="an-card">
          <div className="an-card__head">
            <span className="an-card__title">{T.tablet}</span>
            <span className="an-source">
              {T.source}: {areaKnown ? sourceLabel(advice?.source ?? "", lang) : T.areaNotSet}
            </span>
          </div>
          <div className="an-area">
            <label className="an-area__field">
              <span>{T.width}</span>
              <span className="an-area__input">
                <input
                  type="number"
                  inputMode="decimal"
                  min={5}
                  max={600}
                  step={0.5}
                  value={wInput}
                  onChange={(e) => setWInput(e.target.value)}
                  placeholder="85"
                />
                <em>{T.mm}</em>
              </span>
            </label>
            <span className="an-area__x">×</span>
            <label className="an-area__field">
              <span>{T.height}</span>
              <span className="an-area__input">
                <input
                  type="number"
                  inputMode="decimal"
                  min={5}
                  max={600}
                  step={0.5}
                  value={hInput}
                  onChange={(e) => setHInput(e.target.value)}
                  placeholder="53"
                />
                <em>{T.mm}</em>
              </span>
            </label>
          </div>
          <div className="an-area__actions">
            <button type="button" className="an-btn an-btn--primary" onClick={() => void onSave()}>
              {T.saveArea}
            </button>
            <button
              type="button"
              className="an-btn"
              onClick={() => void onDetect()}
              disabled={detecting}
            >
              {detecting ? T.detecting : T.autoDetect}
            </button>
            {areaKnown && (
              <button type="button" className="an-btn an-btn--ghost" onClick={() => void onClear()}>
                {T.clearArea}
              </button>
            )}
          </div>

          {advice && (
            <>
              <div className={`an-advice is-${advice.code}`}>
                <div className="an-advice__headline">{adviceHeadline(advice, lang)}</div>
                <p className="an-advice__why">{adviceWhy(advice, lang, true)}</p>
                <div className="an-advice__basis">
                  {T.adviceBasis(advice.sessions ?? 0, advice.notes ?? 0)} · {T.experimental}
                </div>
              </div>
              <div className="an-pressure">
                <div className="an-pressure__row">
                  <span>{T.speedPressure}</span>
                  <div className="an-pressure__bar">
                    <i
                      className={`is-speed ${advice.speedPressure > 0.3 ? "is-high" : ""}`}
                      style={{ width: `${Math.min(100, advice.speedPressure * 100)}%` }}
                    />
                  </div>
                  <b>{pct(advice.speedPressure)}</b>
                </div>
                <div className="an-pressure__row">
                  <span>{T.precisionPressure}</span>
                  <div className="an-pressure__bar">
                    <i
                      className={`is-precision ${advice.precisionPressure > 0.3 ? "is-high" : ""}`}
                      style={{ width: `${Math.min(100, advice.precisionPressure * 100)}%` }}
                    />
                  </div>
                  <b>{pct(advice.precisionPressure)}</b>
                </div>
              </div>
            </>
          )}

          {detect && (
            <div className="an-detect">
              <div className={`an-detect__summary ${detect.found ? "is-ok" : "is-none"}`}>
                {detect.found
                  ? T.detectFound(
                      `${fmtMm(detect.found.width)} × ${fmtMm(detect.found.height)} ${T.mm} · ${sourceLabel(
                        detect.found.source ?? "",
                        lang,
                      )}`,
                    )
                  : T.detectNone}
              </div>
              <ul className="an-detect__probes">
                {detect.probes.map((p, i) => (
                  <li key={i} className={p.ok ? "is-ok" : ""}>
                    <span>{p.ok ? "✓" : "•"}</span> {p.name}: {p.detail}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {message && <div className="an-msg">{message}</div>}
        </section>
      </aside>

      <main className="anwin__main">
        <div className="an-sessions" role="tablist" aria-label={T.maps}>
          <button
            type="button"
            role="tab"
            aria-selected={selectedId == null}
            className={`an-schip ${selectedId == null ? "is-active" : ""}`}
            onClick={() => selectSession(null)}
            title={T.currentSession}
          >
            <i className={`an-schip__dot ${liveReport?.summary.active ? "is-live" : ""}`} />
            <span className="an-schip__name">{T.currentSession}</span>
            {liveReport && liveReport.summary.notes > 0 && (
              <em>{urText(liveReport.summary)}</em>
            )}
          </button>
          {history.map((h) => (
            <button
              key={h.id}
              type="button"
              role="tab"
              aria-selected={selectedId === h.id}
              className={`an-schip ${selectedId === h.id ? "is-active" : ""}`}
              onClick={() => selectSession(h.id)}
              title={`${h.summary.mapName || "map"} · ${fmtDay(h.savedAt, lang)}`}
            >
              <span className="an-schip__name">{h.summary.mapName || "map"}</span>
              <em>{urText(h.summary)}</em>
            </button>
          ))}
        </div>
        {view !== "viz" && timelineNode}
        <div className="an-toolbar">
          <div className="an-toolbar__row">
            <div className="an-toolbar__title">
              {view === "traits" ? T.traitsTab : T.table}
              <span className="an-toolbar__count">
                {view === "table" ? filtered.length : notes.length}
              </span>
            </div>
            <div className="an-viewswitch" role="tablist" aria-label={T.vizTab}>
              <button
                type="button"
                role="tab"
                aria-selected={view === "viz"}
                className={`an-viewbtn ${view === "viz" ? "is-active" : ""}`}
                onClick={() => setView("viz")}
              >
                {T.vizTab}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={view === "table"}
                className={`an-viewbtn ${view === "table" ? "is-active" : ""}`}
                onClick={() => setView("table")}
              >
                {T.tableTab}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={view === "traits"}
                className={`an-viewbtn ${view === "traits" ? "is-active" : ""}`}
                onClick={() => setView("traits")}
              >
                {T.traitsTab}
              </button>
            </div>
            <button type="button" className="an-btn an-btn--ghost an-toolbar__reset" onClick={() => void onReset()}>
              {T.reset}
            </button>
          </div>
          {view === "table" && (
            <div className="an-toolbar__row an-toolbar__row--filters">
              <div className="an-filters" role="group">
                {filters.map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    className={`an-filter ${filter === id ? "is-active" : ""}`}
                    onClick={() => setFilter(id)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
        {view === "viz" ? (
          <div className="an-view">
            {report && summary ? (
              <AnalyzerViz
                notes={notes}
                summary={summary}
                lang={lang}
                activeIndex={activeNoteIndex}
                timeMs={playTime}
                cursorTrack={report.cursorTrack ?? EMPTY_CURSOR_TRACK}
                clicks={report.clicks ?? EMPTY_CLICKS}
                clicksSource={report.clicksSource ?? ""}
                timeline={timelineNode}
              />
            ) : (
              <div className="an-empty">{T.noNotes}</div>
            )}
          </div>
        ) : view === "traits" ? (
          <div className="an-view">
            {report && summary ? (
              <AnalyzerTraits
                notes={notes}
                summary={summary}
                clicks={report.clicks ?? EMPTY_CLICKS}
                clicksSource={report.clicksSource ?? ""}
                lang={lang}
              />
            ) : (
              <div className="an-empty">{T.noNotes}</div>
            )}
          </div>
        ) : (
          <div className="an-table-wrap">
            {rows.length === 0 ? (
              <div className="an-empty">{report && report.notes.length > 0 ? T.noMatch : T.noNotes}</div>
            ) : (
              <table className="an-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>{T.colTime}</th>
                    <th>{T.colType}</th>
                    <th>{T.colJump}</th>
                    <th>{T.colTiming}</th>
                    <th>{T.colAim}</th>
                    <th>{T.colVerdict}</th>
                    <th>{T.colReason}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((n) => {
                    const tone =
                      n.verdict === "miss"
                        ? "is-miss"
                        : n.verdict === "300"
                          ? "is-great"
                          : n.verdict === "100"
                            ? "is-ok"
                            : "is-meh";
                    const timingTone =
                      n.timingMs == null
                        ? "is-dim"
                        : n.timingMs > 0
                          ? "is-late"
                          : n.timingMs < 0
                            ? "is-early"
                            : "is-great";
                    const aimTone =
                      n.aimR == null ? "is-dim" : n.aimR > 0.85 ? "is-bad" : n.aimR > 0.55 ? "is-warn" : "";
                    return (
                      <tr
                        key={n.index}
                        data-note-index={n.index}
                        className={`${tone}${activeNoteIndex === n.index ? " is-current" : ""}`}
                        onClick={() => seekNote(n)}
                      >
                        <td className="an-num">{n.index + 1}</td>
                        <td>{fmtClock(n.timeMs)}</td>
                        <td>
                          <span className={`an-kind is-${n.kind}`}>
                            {n.kind === "slider" ? "slider" : "circle"}
                          </span>
                        </td>
                        <td>
                          {n.jumpDist > 0
                            ? `${Math.round(n.jumpDist)} px / ${Math.round(n.jumpTime)} ms`
                            : "—"}
                        </td>
                        <td className={timingTone}>
                          {n.timingMs != null ? `${signed(n.timingMs, 1)} ms` : "—"}
                        </td>
                        <td
                          className={aimTone}
                          title={
                            n.aimUncertaintyPx != null
                              ? `±${n.aimUncertaintyPx.toFixed(1)} px (${T.aimUncertainty})`
                              : undefined
                          }
                        >
                          {n.aimR != null ? `${n.aimR.toFixed(2)}R` : "—"}
                        </td>
                        <td>
                          <span className={`an-badge ${tone}`}>
                            {n.verdict === "miss" ? "MISS" : n.verdict}
                          </span>
                        </td>
                        <td className="an-reason">{reasonText(n.reason)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

export default AnalyzerBody;
