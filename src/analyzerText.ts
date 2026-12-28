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

export function adviceHeadline(a: TabletAdvice, lang: Lang): string {
  const ru = lang !== "en";
  if (!a.haveArea || a.code === "no_area") {
    return ru ? "Область планшета не указана" : "Tablet area is not set";
  }
  const cur = `${fmtMm(a.areaW)} × ${fmtMm(a.areaH)} мм`;
  const curEn = `${fmtMm(a.areaW)} × ${fmtMm(a.areaH)} mm`;
  switch (a.code) {
    case "collecting":
      return ru
        ? `Собираю данные: ${a.notes}/${a.notesNeeded} нот`
        : `Collecting data: ${a.notes}/${a.notesNeeded} notes`;
    case "aspect":
      return ru
        ? `Планшет: ${cur} — приведи пропорции к 4:3`
        : `Tablet: ${curEn} — set the aspect ratio to 4:3`;
    case "shrink":
      return ru
        ? `Планшет: ${cur} → ${fmtMm(a.recW)} × ${fmtMm(a.recH)} мм (${signed(a.deltaPct)}%)`
        : `Tablet: ${curEn} → ${fmtMm(a.recW)} × ${fmtMm(a.recH)} mm (${signed(a.deltaPct)}%)`;
    case "enlarge":
      return ru
        ? `Планшет: ${cur} → ${fmtMm(a.recW)} × ${fmtMm(a.recH)} мм (${signed(a.deltaPct)}%)`
        : `Tablet: ${curEn} → ${fmtMm(a.recW)} × ${fmtMm(a.recH)} mm (${signed(a.deltaPct)}%)`;
    case "balanced":
      return ru
        ? `Планшет: ${cur} — оставить, нагрузки сбалансированы`
        : `Tablet: ${curEn} — keep, both pressures are balanced`;
    default:
      return ru ? `Планшет: ${cur} — оставить как есть` : `Tablet: ${curEn} — keep as is`;
  }
}

export function adviceWhy(a: TabletAdvice, lang: Lang, withNumbers = true): string {
  const ru = lang !== "en";
  const disclaimer = ru
    ? " Эвристика (экспериментально), не доказанная причинная связь."
    : " Heuristic (experimental), not a proven causal relationship.";
  const nums =
    (withNumbers
      ? ru
        ? ` Нагрузка скорости ${Math.round(a.speedPressure * 100)}%, точности ${Math.round(a.precisionPressure * 100)}% · поздних ${Math.round(a.lateShare * 100)}%, у края ${Math.round(a.edgeShare * 100)}%.`
        : ` Speed pressure ${Math.round(a.speedPressure * 100)}%, precision pressure ${Math.round(a.precisionPressure * 100)}% · late ${Math.round(a.lateShare * 100)}%, edge hits ${Math.round(a.edgeShare * 100)}%.`
      : "") + disclaimer;
  switch (a.code) {
    case "no_area":
      return ru
        ? "Введи текущую область планшета в миллиметрах или нажми «Определить автоматически» — рекомендация считается только для известной области."
        : "Enter the current tablet area in millimetres or press “Auto-detect” — the advice needs a known area.";
    case "collecting":
      return ru
        ? `Нужно минимум ${a.notesNeeded} нот с ошибками, чтобы совет не был случайным. Играй без аим-ассиста и Relax.`
        : `At least ${a.notesNeeded} notes are needed before advising. Play without aim assist and Relax.`;
    case "aspect":
      return ru
        ? "Область не соответствует пропорциям игрового поля 4:3 (512×384). Сначала выровняй пропорции, потом меняй размер."
        : "The area does not match the 4:3 playfield (512×384). Fix the aspect ratio before changing the size.";
    case "shrink":
      return (
        (ru
          ? "Рука не успевает на длинных переходах: требуемая скорость близка к твоей максимальной. Уменьши область, чтобы рука проходила меньше миллиметров на каждый пиксель."
          : "The hand runs out of speed on longer jumps: required speed is close to your own maximum. Shrink the area so the hand travels fewer millimetres per pixel.") +
        nums
      );
    case "enlarge":
      return (
        (ru
          ? "Точности не хватает: разброс курсора относительно радиуса ноты велик, есть попадания у края и перелёты. Увеличь область — движение станет точнее."
          : "Precision is the bottleneck: cursor spread relative to the object radius is high, with edge hits and overshoots. Enlarge the area for finer control.") +
        nums
      );
    case "balanced":
      return (
        (ru
          ? "И скорость, и точность одновременно под давлением — менять область вслепую не стоит. Проблема может быть в паттернах или тренировке."
          : "Both speed and precision are under pressure — changing the area blindly is not advised. The issue may be the patterns rather than the area.") +
        nums
      );
    default:
      return (
        (ru
          ? "Запас и по скорости, и по точности достаточный — текущая область подходит."
          : "There is headroom in both speed and precision — the current area works.") +
        nums
      );
  }
}
