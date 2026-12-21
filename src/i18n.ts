import { useLayout, type Lang } from "./store";

export type { Lang };

/** Current interface language (persisted in the layout storage). */
export function useLang(): Lang {
  return useLayout((s) => s.lang);
}

/** Picks the dictionary for the current language. */
export function dict<T extends Record<string, unknown>>(lang: Lang, ru: T, en: T): T {
  return lang === "en" ? en : ru;
}
