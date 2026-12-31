import { createHash } from "node:crypto";
import type { WebSpeakDatabase } from "../persistence/database.js";
import { resolveWelcomeTexts } from "../site-copy.js";
import { normalizeSeoSettings, parseStoredSeoSettings, resolveSeoSettings, type SeoSettings, type SeoSettingsView } from "../shared/seo.js";
import { brandingVersionUrl, DEFAULT_BRANDING_URL, isBrandingSlot, type BrandingAsset, type BrandingSlot, type BrandingView } from "../shared/branding.js";
import { AdminInputError } from "./admin-errors.js";
import { MAX_STORED_BRANDING_LENGTH, parseStoredBrandingImage, validateBrandingImage, type BrandingImage } from "./branding-image.js";

interface BrandingCacheEntry {
  raw: string | null;
  image: BrandingImage | null;
  asset: BrandingAsset;
}

function brandingCacheEntry(slot: BrandingSlot, raw: string | null, image: BrandingImage | null): BrandingCacheEntry {
  const hash = image ? createHash("sha256").update(image.mime).update(image.bytes).digest("hex") : null;
  return {
    raw, image,
    asset: { url: hash ? brandingVersionUrl(slot, hash) : DEFAULT_BRANDING_URL, customized: Boolean(image) },
  };
}

export class SiteSettingsService {
  private readonly brandingCache: Partial<Record<BrandingSlot, BrandingCacheEntry>> = {};

  constructor(private readonly database: WebSpeakDatabase) {}

  getSeoSettings(): SeoSettingsView {
    return this.seoView(parseStoredSeoSettings(this.database.getSeoSettingsRaw()));
  }

  private seoView(settings: SeoSettings): SeoSettingsView {
    const current = this.database.getSettings();
    return resolveSeoSettings(settings, current.siteName, resolveWelcomeTexts({
      zh: current.welcomeText, en: current.welcomeTextEn,
    }));
  }

  saveSeoSettings(input: unknown): SeoSettingsView {
    let settings: SeoSettings;
    try { settings = normalizeSeoSettings(input); }
    catch { throw new AdminInputError("INVALID_SEO_SETTINGS", "Invalid SEO settings"); }
    const view = this.seoView(settings);
    this.database.updateSeoSettings(settings);
    return view;
  }

  private readBranding(slot: BrandingSlot): BrandingCacheEntry {
    if (!isBrandingSlot(slot)) throw new AdminInputError("INVALID_BRANDING_SLOT", "Invalid branding slot");
    // Always read the authoritative slot; retain only one bounded record
    // per slot, even if another writer changes the database directly.
    const raw = this.database.getBrandingRaw(slot);
    const cached = this.brandingCache[slot];
    if (cached && cached.raw === raw) return cached;
    if (raw !== null && raw.length > MAX_STORED_BRANDING_LENGTH) {
      delete this.brandingCache[slot];
      return brandingCacheEntry(slot, null, null);
    }
    const entry = brandingCacheEntry(slot, raw, parseStoredBrandingImage(raw));
    this.brandingCache[slot] = entry;
    return entry;
  }

  getBrandingImage(slot: BrandingSlot): BrandingImage | null {
    const { image } = this.readBranding(slot);
    return image ? { mime: image.mime, bytes: Buffer.from(image.bytes) } : null;
  }

  getBranding(): BrandingView {
    return { logo: { ...this.readBranding("logo").asset }, favicon: { ...this.readBranding("favicon").asset } };
  }

  updateBranding(slot: BrandingSlot, bytes: Buffer): BrandingView {
    if (!isBrandingSlot(slot)) throw new AdminInputError("INVALID_BRANDING_SLOT", "Invalid branding slot");
    const image = validateBrandingImage(bytes);
    const raw = this.database.updateBranding(slot, { mime: image.mime, base64: image.bytes.toString("base64") });
    this.brandingCache[slot] = brandingCacheEntry(slot, raw, { mime: image.mime, bytes: Buffer.from(image.bytes) });
    return this.getBranding();
  }

  resetBranding(slot: BrandingSlot): BrandingView {
    if (!isBrandingSlot(slot)) throw new AdminInputError("INVALID_BRANDING_SLOT", "Invalid branding slot");
    const raw = this.database.updateBranding(slot, null);
    this.brandingCache[slot] = brandingCacheEntry(slot, raw, null);
    return this.getBranding();
  }
}
