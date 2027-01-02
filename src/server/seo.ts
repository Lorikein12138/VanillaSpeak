import express from "express";
import { plainEntryHeaders } from "../shared/plain-entry.js";
import type { SiteSettingsService } from "../admin/site-settings-service.js";
import type { SkinRegistry } from "../admin/skin-registry.js";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { DEFAULT_BRANDING_URL } from "../shared/branding.js";
import { DEFAULT_WELCOME_TEXTS } from "../site-copy.js";
import { PRODUCT_NAME } from "../shared/product.js";
import { defaultSeoSettings, resolveSeoSettings, type HomeSeo, type SeoSettingsView } from "../shared/seo.js";

export const NOINDEX = "noindex, nofollow";
const INDEX = "index, follow";
const SPA_PAGES = new Set([
  "/", "/join", "/demo", "/admin", "/admin/login", "/admin/change-password", "/admin/server",
  "/admin/operations", "/admin/skins", "/admin/sounds", "/admin/plugins", "/admin/ts-admin", "/admin/seo", "/admin/branding",
]);

function preferredLanguage(header: string | undefined): "zh" | "en" {
  // The first language wins ties. Only zh selects a Chinese representation.
  const priorities = (header ?? "").split(",").map(entry => {
    const [tag, ...params] = entry.trim().toLowerCase().split(";");
    const quality = params.find(param => param.trim().startsWith("q="));
    const q = quality === undefined ? 1 : Number(quality.trim().slice(2));
    return { tag, q };
  }).filter(({ tag, q }) => tag && q > 0 && q <= 1).sort((a, b) => b.q - a.q);
  return priorities[0]?.tag.split("-")[0] === "zh" ? "zh" : "en";
}

function escapeMarkup(value: string): string {
  return value.replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);
}

function renderHead(home: HomeSeo | undefined, language: "zh" | "en"): string {
  const tags = [`<meta name="robots" content="${home?.indexable ? INDEX : NOINDEX}" />`];
  if (!home) return [`<title>${PRODUCT_NAME} · TeamSpeak Web Client</title>`, ...tags].join("\n    ");
  const meta = (name: string, value: string, property = false) =>
    `<meta ${property ? "property" : "name"}="${name}" content="${escapeMarkup(value)}" />`;
  tags.unshift(
    `<title>${escapeMarkup(home.title)}</title>`,
    `<meta name="description" content="${escapeMarkup(home.description)}" data-vanillaspeak-seo="home" />`,
  );
  if (home.canonicalUrl) tags.push(`<link rel="canonical" href="${escapeMarkup(home.canonicalUrl)}" />`);
  tags.push(meta("og:type", "website", true), meta("og:site_name", home.siteName, true),
    meta("og:title", home.title, true), meta("og:description", home.description, true),
    meta("og:locale", language === "zh" ? "zh_CN" : "en_US", true));
  if (home.canonicalUrl) tags.push(meta("og:url", home.canonicalUrl, true));
  if (home.socialImageUrl) tags.push(meta("og:image", home.socialImageUrl, true));
  tags.push(meta("twitter:card", home.socialImageUrl ? "summary_large_image" : "summary"),
    meta("twitter:title", home.title), meta("twitter:description", home.description));
  if (home.socialImageUrl) tags.push(meta("twitter:image", home.socialImageUrl));
  return tags.join("\n    ");
}

function renderHtml(shell: string, language: "zh" | "en", favicon: string, home?: HomeSeo): string {
  return shell
    .replace(/(<html\b[^>]*\blang=)["'][^"']*["']/i, (_, start: string) => start + `"${language === "zh" ? "zh-CN" : "en"}"`)
    .replace(/<title\b[^>]*>[\s\S]*?<\/title>/i, "")
    .replace(/<meta\s+name=["'](?:description|robots)["'][^>]*>/gi, "")
    .replace(/<link\s+rel=["'](?:icon|apple-touch-icon)["'][^>]*>/gi, "")
    .replace(/<\/head>/i, () => `<link rel="icon" href="${escapeMarkup(favicon)}" />\n    <link rel="apple-touch-icon" href="${escapeMarkup(favicon)}" />\n    ${renderHead(home, language)}\n  </head>`);
}

function safeSettings(getSettings: () => SeoSettingsView): SeoSettingsView {
  try { return getSettings(); }
  catch { return resolveSeoSettings(defaultSeoSettings(), PRODUCT_NAME, DEFAULT_WELCOME_TEXTS); }
}

function robotsTxt(home: HomeSeo): string {
  const disallow = "User-agent: *\nDisallow: /\n";
  if (!home.indexable) return disallow;
  return disallow + [
    "Allow: /$", "Allow: /assets/", "Allow: /brand/", "Allow: /fonts/", "Allow: /favicon.ico$", "Allow: /webspeak-icon.jpg$",
    "Allow: /mic-capture-worklet.js$", "Allow: /skin-wasm-interpreter.wasm$",
    `Sitemap: ${home.canonicalUrl}sitemap.xml`, "",
  ].join("\n");
}

function sitemapXml(home: HomeSeo): string {
  const entry = home.indexable ? `<url><loc>${escapeMarkup(home.canonicalUrl)}</loc></url>` : "";
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${entry}</urlset>\n`;
}

export function registerSeoFrontend(
  app: express.Express,
  staticDir: string | undefined,
  service: Pick<SiteSettingsService, "getSeoSettings" | "getBranding">,
  skins?: Pick<SkinRegistry, "getDefaultSkinId">,
): void {
  const getSettings = () => service.getSeoSettings();
  app.get(/^\/robots\.txt$/, (_request, response) => {
    response.set("Cache-Control", "no-store").type("text/plain").send(robotsTxt(safeSettings(getSettings).previews.en));
  });
  app.get(/^\/sitemap\.xml$/, (_request, response) => {
    response.set("Cache-Control", "no-store").type("application/xml").send(sitemapXml(safeSettings(getSettings).previews.en));
  });
  if (!staticDir) return;

  const litePages = new Map([
    ["/lite", "lite/index.html"],
    ["/lite/plain", "lite/plain/index.html"],
  ]);
  const serveStatic = express.static(staticDir, { index: false, redirect: false });
  app.use(async (request, response, next) => {
    if (request.method !== "GET" && request.method !== "HEAD") return next();
    const page = request.path;
    if (/^\/(?:api|ws)(?:\/|$)/i.test(page)) return next();
    const queryStart = request.originalUrl.indexOf("?");
    const query = queryStart < 0 ? "" : request.originalUrl.slice(queryStart);
    const canonicalPage = page === "/index.html" ? "/"
      : page.endsWith("/") && page.length > 1 && SPA_PAGES.has(page.slice(0, -1)) ? page.slice(0, -1) : undefined;
    if (canonicalPage) {
      response.set("Cache-Control", "no-store").location(canonicalPage + query).status(308).end();
      return;
    }
    const liteEntry = litePages.get(page.replace(/\/(?:index\.html)?$/, ""));
    if (liteEntry || SPA_PAGES.has(page)) {
      const language = preferredLanguage(request.get("Accept-Language"));
      const home = page === "/" && query.length <= 1 ? safeSettings(getSettings).previews[language] : undefined;
      response.set("Cache-Control", "no-store").vary("Accept-Language");
      response.set("X-Robots-Tag", home?.indexable ? INDEX : NOINDEX);
      try {
        const [shell, skinId] = await Promise.all([
          readFile(path.join(staticDir, liteEntry ?? "index.html"), "utf8"),
          (page === "/" || page === "/join") ? skins?.getDefaultSkinId().catch(() => undefined) : undefined,
        ]);
        let favicon = DEFAULT_BRANDING_URL;
        try { favicon = service.getBranding().favicon.url; } catch { /* retain the default icon */ }
        if (liteEntry) {
          if (liteEntry === "lite/plain/index.html") response.set(plainEntryHeaders);
          response.type("html").send(shell.replace('href="data:,"', () => `href="${escapeMarkup(favicon)}"`));
          return;
        }
        // Hint only the public client. The catalog still authorizes the actual selection.
        const html = skinId && /^[a-z0-9.-]{1,128}$/.test(skinId)
          ? shell.replace('name="webspeak-default-skin" content=""', `name="webspeak-default-skin" content="${skinId}"`)
          : shell;
        response.type("html").send(renderHtml(html, language, favicon, home));
      } catch {
        response.set("X-Robots-Tag", NOINDEX).status(503).type("text/plain").send("Frontend unavailable");
      }
      return;
    }
    // Block alternative spellings of the HTML shell before static middleware.
    let decoded: string;
    try { decoded = decodeURIComponent(page); }
    catch { return next(); }
    if (!/(?:^|[\\/])index\.html[. ]*$/i.test(decoded)) return serveStatic(request, response, next);
    return next();
  });
  app.get(/.*/, (request, response, next) => {
    if (/^\/(?:api|ws)(?:\/|$)/i.test(request.path)) return next();
    response.set("Cache-Control", "no-store").type("html").status(404).send(
      '<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="robots" content="noindex, nofollow"><title>404</title></head><body><h1>404 Not Found</h1></body></html>',
    );
  });
}
