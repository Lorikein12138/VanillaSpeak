export interface SeoSettings {
  homeTitleZh: string;
  homeTitleEn: string;
  homeDescriptionZh: string;
  homeDescriptionEn: string;
  canonicalOrigin: string;
  socialImageUrl: string;
  indexEnabled: boolean;
}

export interface HomeSeo {
  title: string;
  description: string;
  canonicalUrl: string;
  socialImageUrl: string;
  siteName: string;
  indexable: boolean;
}

export interface SeoSettingsView {
  settings: SeoSettings;
  previews: Record<"zh" | "en", HomeSeo>;
}

export function defaultSeoSettings(): SeoSettings {
  return {
    homeTitleZh: "", homeTitleEn: "", homeDescriptionZh: "", homeDescriptionEn: "",
    canonicalOrigin: "", socialImageUrl: "", indexEnabled: false,
  };
}

const CONTROL = /[\p{Cc}]/u;

function normalizeText(value: unknown, limit: number): string {
  if (typeof value !== "string" || CONTROL.test(value)) throw new Error("Invalid SEO text");
  const trimmed = value.trim();
  if (Array.from(trimmed).length > limit) throw new Error("SEO text is too long");
  return trimmed;
}

function normalizeUrl(value: unknown, canonical: boolean): string {
  if (typeof value !== "string" || value.length > 4096 || CONTROL.test(value)) throw new Error("Invalid SEO URL");
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (/[\\\s#]/u.test(trimmed) || /%(?![0-9a-f]{2})|%(?:0[0-9a-f]|1[0-9a-f]|7f)|%c2%[89][0-9a-f]/i.test(trimmed)) {
    throw new Error("Invalid SEO URL");
  }
  // Check the original path and authority before URL normalizes dot segments,
  // empty credentials, or malformed absolute URLs.
  const parts = /^https?:\/\/([^/?#]+)(.*)$/i.exec(trimmed);
  if (!parts || parts[1].includes("@") || parts[1].endsWith(":") ||
      (canonical && parts[2] !== "" && parts[2] !== "/")) {
    throw new Error("Invalid SEO URL");
  }
  const url = new URL(trimmed);
  const hostname = url.hostname.replace(/\.$/, "");
  // The WHATWG parser validates bracketed IPv6 and normalizes IPv4/IDNs.
  // Domain names must also have nonempty, valid DNS host labels.
  const hostValid = hostname.startsWith("[") || (hostname.length <= 253 &&
    hostname.split(".").every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label)));
  if (!hostValid || url.username || url.password || url.port === "0") throw new Error("Invalid SEO URL");
  const normalized = canonical ? url.origin : url.href;
  if (normalized.length > 4096) throw new Error("SEO URL is too long");
  return normalized;
}

export function normalizeSeoSettings(input: unknown): SeoSettings {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Invalid SEO settings");
  const fields = input as Record<string, unknown>;
  if (typeof fields.indexEnabled !== "boolean") throw new Error("Invalid SEO indexing setting");
  const settings: SeoSettings = {
    homeTitleZh: normalizeText(fields.homeTitleZh, 200),
    homeTitleEn: normalizeText(fields.homeTitleEn, 200),
    homeDescriptionZh: normalizeText(fields.homeDescriptionZh, 1000),
    homeDescriptionEn: normalizeText(fields.homeDescriptionEn, 1000),
    canonicalOrigin: normalizeUrl(fields.canonicalOrigin, true),
    socialImageUrl: normalizeUrl(fields.socialImageUrl, false),
    indexEnabled: fields.indexEnabled,
  };
  if (settings.indexEnabled && !settings.canonicalOrigin) throw new Error("A canonical origin is required for indexing");
  return settings;
}

export function parseStoredSeoSettings(raw: string | null): SeoSettings {
  if (raw !== null) {
    try { return normalizeSeoSettings(JSON.parse(raw)); }
    catch { /* Old or corrupt records must fail closed. */ }
  }
  return defaultSeoSettings();
}

export function resolveSeoSettings(settings: SeoSettings, siteName: string, welcomeTexts: Record<"zh" | "en", string>): SeoSettingsView {
  const common = {
    siteName,
    canonicalUrl: settings.canonicalOrigin ? settings.canonicalOrigin + "/" : "",
    socialImageUrl: settings.socialImageUrl,
    indexable: settings.indexEnabled && !!settings.canonicalOrigin,
  };
  return {
    settings,
    previews: {
      zh: { ...common, title: settings.homeTitleZh || `${siteName} · TeamSpeak 网页客户端`,
        description: settings.homeDescriptionZh || welcomeTexts.zh },
      en: { ...common, title: settings.homeTitleEn || `${siteName} · TeamSpeak Web Client`,
        description: settings.homeDescriptionEn || welcomeTexts.en },
    },
  };
}
