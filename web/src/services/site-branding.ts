import { shallowRef } from "vue";
import { defaultBrandingView, parseBrandingView, type BrandingView } from "../../../src/shared/branding.js";

export const siteBranding = shallowRef(defaultBrandingView());
let generation = 0;

export function applySiteBranding(view: BrandingView): void {
  generation++;
  siteBranding.value = view;
  if (typeof document === "undefined") return;
  for (const rel of ["icon", "apple-touch-icon"]) {
    const links = Array.from(document.head.querySelectorAll<HTMLLinkElement>('link[rel="' + rel + '"]'));
    const link = links.shift() ?? document.createElement("link");
    link.rel = rel;
    if (link.getAttribute("href") !== view.favicon.url) link.setAttribute("href", view.favicon.url);
    if (!link.isConnected) document.head.append(link);
    for (const duplicate of links) duplicate.remove();
  }
}

export async function refreshSiteBranding(): Promise<void> {
  const owner = ++generation;
  try {
    const response = await fetch("/api/site-branding", { cache: "no-store" });
    if (!response.ok) return;
    const view = parseBrandingView(await response.json());
    if (owner === generation) applySiteBranding(view);
  } catch { /* Preserve the most recently acknowledged branding on failure. */ }
}
