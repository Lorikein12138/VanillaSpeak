import { isSiteLanguage, type SiteLanguage } from "../../../src/site-copy.js";

// Browsers may throw even when reading window.localStorage. Preferences are optional.
export const preferenceStorage = {
  getItem(key: string): string | null {
    try { return localStorage.getItem(key); } catch { return null; }
  },
  setItem(key: string, value: string): void {
    try { localStorage.setItem(key, value); } catch { /* Keep the in-memory choice. */ }
  },
  removeItem(key: string): void {
    try { localStorage.removeItem(key); } catch { /* Storage is unavailable. */ }
  },
};

export const LANGUAGE_KEY = "webspeak:language";

export function getSavedLanguage(): SiteLanguage | undefined {
  const stored = preferenceStorage.getItem(LANGUAGE_KEY);
  return isSiteLanguage(stored) ? stored : undefined;
}

export function storeLanguage(language: SiteLanguage): void {
  preferenceStorage.setItem(LANGUAGE_KEY, language);
}
