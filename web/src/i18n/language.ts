import { getSavedLanguage } from "../services/preference-storage.js";
import type { SiteLanguage } from "../../../src/site-copy.js";
export type Language = SiteLanguage;

export function getInitialLanguage(): Language {
  const stored = getSavedLanguage();
  if (stored) return stored;
  if (typeof navigator !== "undefined" && navigator.language.toLowerCase().startsWith("zh")) return "zh";
  if (typeof navigator !== "undefined" && navigator.language.toLowerCase().startsWith("de")) return "de";
  if (typeof navigator !== "undefined" && navigator.language.toLowerCase().startsWith("ru")) return "ru";
  if (typeof navigator !== "undefined" && navigator.language.toLowerCase().startsWith("ja")) return "ja";
  return "en";
}
