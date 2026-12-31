export type BrandingSlot = "logo" | "favicon";
export type BrandingAsset = { url: string; customized: boolean };
export type BrandingView = { logo: BrandingAsset; favicon: BrandingAsset };

export const DEFAULT_BRANDING_URL = "/webspeak-icon.jpg";
export const BRANDING_MAX_BYTES = 2_097_152;
export const BRANDING_MAX_DIMENSION = 2048;

export function isBrandingSlot(value: unknown): value is BrandingSlot {
  return value === "logo" || value === "favicon";
}

export const brandingPath = (slot: BrandingSlot) => "/brand/" + slot;
export const brandingVersionUrl = (slot: BrandingSlot, version: string) => brandingPath(slot) + "?v=" + version;

export function defaultBrandingView(): BrandingView {
  return {
    logo: { url: DEFAULT_BRANDING_URL, customized: false },
    favicon: { url: DEFAULT_BRANDING_URL, customized: false },
  };
}

export function parseBrandingView(value: unknown): BrandingView {
  function readRecord(input: unknown): Record<string, unknown> {
    if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("INVALID_ADMIN_RESPONSE");
    return input as Record<string, unknown>;
  }
  function readAsset(slot: BrandingSlot, input: unknown): BrandingAsset {
    const { url, customized } = readRecord(input);
    if (typeof url !== "string" || typeof customized !== "boolean") throw new Error("INVALID_ADMIN_RESPONSE");
    const version = url.slice(-64);
    const valid = customized
      ? /^[0-9a-f]{64}$/.test(version) && url === brandingVersionUrl(slot, version)
      : url === DEFAULT_BRANDING_URL;
    if (!valid) throw new Error("INVALID_ADMIN_RESPONSE");
    return { url, customized };
  }
  const input = readRecord(value);
  return { logo: readAsset("logo", input.logo), favicon: readAsset("favicon", input.favicon) };
}
