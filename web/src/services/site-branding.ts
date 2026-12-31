import { shallowRef } from "vue";
import { defaultBrandingView, parseBrandingView, type BrandingView } from "../../../src/shared/branding.js";
import { gatewayOrigin, gatewayUrl } from "./gateway.js";

export const siteBranding = shallowRef(defaultBrandingView());
let generation = 0;

export function brandingAssetUrl(asset: BrandingView["logo"]): string {
  return asset.customized ? gatewayOrigin + asset.url : asset.url;
}

export function applySiteBranding(view: BrandingView): void {
  generation++;
  siteBranding.value = {
    logo: { ...view.logo, url: brandingAssetUrl(view.logo) },
    favicon: { ...view.favicon, url: brandingAssetUrl(view.favicon) },
  };
  if (typeof document === "undefined") return;
  for (const rel of ["icon", "apple-touch-icon"]) {
    const links = Array.from(document.head.querySelectorAll<HTMLLinkElement>('link[rel="' + rel + '"]'));
    const link = links.shift() ?? document.createElement("link");
    link.rel = rel;
    const url = siteBranding.value.favicon.url;
    if (link.getAttribute("href") !== url) link.setAttribute("href", url);
    if (!link.isConnected) document.head.append(link);
    for (const duplicate of links) duplicate.remove();
  }
}

export async function refreshSiteBranding(): Promise<void> {
  const owner = ++generation;
  try {
    const response = await fetch(gatewayUrl("/api/site-branding"), { cache: "no-store" });
    if (!response.ok) return;
    const view = parseBrandingView(await response.json());
    if (owner === generation) applySiteBranding(view);
  } catch { /* Preserve the most recently acknowledged branding on failure. */ }
}
