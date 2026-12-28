import type { AnalyzerQuality, TabletAdvice } from "./types";
import type { Lang } from "./store";

export function fmtMm(v: number): string {
  return (Math.round(v * 10) / 10).toFixed(1);
}

export function signed(v: number, digits = 1): string {
  const s = v.toFixed(digits);
  return v > 0 ? `+${s}` : s;
}

export function qualityLabel(q: AnalyzerQuality | undefined, lang: Lang): string {
  if (!q || !q.label) return "";
  const ru = lang !== "en";
  const base =
    q.label === "demo"
      ? ru ? "демо" : "demo"
      : q.label === "verified"
        ? ru ? "проверено" : "verified"
        : ru ? "оценка" : "estimate";
  if (q.countsMatch === true) {
    return ru ? `${base} · счётчики совпали` : `${base} · counts match`;
  }
  if (q.countsMatch === false) {
    return ru ? `${base} · счётчики расходятся` : `${base} · counts differ`;
  }
  return base;
}

export function flagLabel(code: string, lang: Lang): string {
  const ru = lang !== "en";
  switch (code) {
    case "counts_mismatch":
      return ru ? "счётчики не совпали" : "counts mismatch";
    case "counts_unknown":
      return ru ? "нет офиц. счётчиков" : "no official counts";
    case "timing_missing":
      return ru ? "нет тайминга" : "no timing data";
    case "timing_insufficient":
      return ru ? "мало нот для статистики" : "few timing samples";
    case "cursor_missing":
      return ru ? "нет данных курсора" : "no cursor data";
    case "live_clock_unverified":
      return ru ? "часы live не проверены" : "live clock unverified";
    case "live_events_unverified":
      return ru ? "события live не проверены" : "live events unverified";
    case "replay_frame_quantization":
      return ru ? "тайминг ограничен кадрами ~16 мс" : "timing limited by frame cadence";
    default:
      return code;
  }
}

export function qualityTitle(q: AnalyzerQuality | undefined, lang: Lang): string {
  if (!q) return "";
  const ru = lang !== "en";
  const parts: string[] = [];
  if (q.clockSource) parts.push(`${ru ? "часы" : "clock"}: ${q.clockSource}`);
  if (q.notesSource) parts.push(`${ru ? "события" : "events"}: ${q.notesSource}`);
  parts.push(`${ru ? "оценка" : "estimate"}: ${q.estimatedHits}/${q.estimatedNotes}`);
  if (q.officialNotes != null) {
    parts.push(`${ru ? "официально" : "official"}: ${q.officialHits ?? "—"}/${q.officialNotes}`);
  }
  if (q.flags && q.flags.length > 0) {
    parts.push(`${ru ? "ограничения" : "limits"}: ${q.flags.map((f) => flagLabel(f, lang)).join(", ")}`);
  }
  return parts.join(" · ");
}

export function sourceLabel(source: string, lang: Lang): string {
  const ru = lang !== "en";
  switch (source) {
    case "otd":
      return "OpenTabletDriver";
    case "osu-cfg":
      return "osu! cfg";
    case "manual":
      return ru ? "вручную" : "manual";
    default:
      return source || (ru ? "—" : "—");
  }
}

function experimentalEstimate(a: TabletAdvice, lang: Lang): string {
  const ru = lang !== "en";
  const code = a.experimentalCode ?? "";
  const label =
    code === "shrink"
      ? ru ? "уменьшение области" : "shrink the area"
      : code === "enlarge"
        ? ru ? "увеличение области" : "enlarge the area"
        : code === "balanced"
          ? ru ? "смешанный сигнал" : "mixed signal"
          : code === "keep"
            ? ru ? "без изменения" : "no change"
            : "";
  if (!label) return "";
  if (code === "shrink" || code === "enlarge") {
    if (a.recW > 0 && a.recH > 0) {
      return ru
        ? `Экспериментальная оценка (не рекомендация): ${label} на ${signed(a.deltaPct)}% → ${fmtMm(a.recW)} × ${fmtMm(a.recH)} мм.`
        : `Experimental estimate (not a recommendation): ${label} by ${signed(a.deltaPct)}% → ${fmtMm(a.recW)} × ${fmtMm(a.recH)} mm.`;
    }
  }
  return ru
    ? `Экспериментальная оценка (не рекомендация): ${label}.`
    : `Experimental estimate (not a recommendation): ${label}.`;
}

export function adviceHeadline(a: TabletAdvice, lang: Lang): string {
  const ru = lang !== "en";
  if (!a.haveArea || a.code === "no_area") {
    return ru
      ? "Совет не выдаётся: область планшета не указана"
      : "No advice: tablet area is not set";
  }
  if (a.code === "collecting") {
    return ru
      ? `Совет не выдаётся: собрано ${a.notes}/${a.notesNeeded} нот`
      : `No advice: ${a.notes}/${a.notesNeeded} notes collected`;
  }
  if (a.code === "abstain" || a.abstain) {
    return ru
      ? "Совет не выдаётся: модель области планшета не валидирована"
      : "No advice: the tablet-area model is not validated";
  }
  // Legacy stored advice from older archives: descriptive only.
  const cur = `${fmtMm(a.areaW)} × ${fmtMm(a.areaH)} мм`;
  const curEn = `${fmtMm(a.areaW)} × ${fmtMm(a.areaH)} mm`;
  return ru
    ? `Экспериментальная оценка для ${cur} (не рекомендация)`
    : `Experimental estimate for ${curEn} (not a recommendation)`;
}

export function adviceWhy(a: TabletAdvice, lang: Lang, withNumbers = true): string {
  const ru = lang !== "en";
  const disclaimer = ru
    ? " Связь «область → точность/скорость» не проверена на пилоте, причинный вывод не делается."
    : " The area → precision/speed relation has not been validated in a pilot; no causal claim is made.";
  const nums = withNumbers
    ? ru
      ? ` Индексы (эксперим., не валидированы): скорость ${Math.round(a.speedPressure * 100)}%, точность ${Math.round(a.precisionPressure * 100)}% · поздних ${Math.round(a.lateShare * 100)}%, у края ${Math.round(a.edgeShare * 100)}%.`
      : ` Experimental (unvalidated) indices: speed ${Math.round(a.speedPressure * 100)}%, precision ${Math.round(a.precisionPressure * 100)}% · late ${Math.round(a.lateShare * 100)}%, edge hits ${Math.round(a.edgeShare * 100)}%.`
    : "";
  if (a.code === "no_area" || !a.haveArea) {
    return ru
      ? "Укажи текущую область планшета в миллиметрах или нажми «Определить автоматически» — без неё расчёт не выполняется."
      : "Enter the current tablet area in millimetres or press “Auto-detect” — no estimate is computed without it.";
  }
  if (a.code === "collecting") {
    return (
      (ru
        ? `Для экспериментальных индексов нужно минимум ${a.notesNeeded} нот; сейчас ${a.notes}.`
        : `At least ${a.notesNeeded} notes are needed for experimental indices; currently ${a.notes}.`) +
      disclaimer
    );
  }
  const est = experimentalEstimate(a, lang);
  const prefix = ru
    ? "Модель «область → точность/скорость» не валидирована, поэтому рекомендация не выдаётся."
    : "The area → precision/speed model is not validated, so no recommendation is issued.";
  return prefix + (est ? " " + est : "") + nums + disclaimer;
}
