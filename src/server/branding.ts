import type express from "express";
import type { SiteSettingsService } from "../admin/site-settings-service.js";
import { brandingPath, DEFAULT_BRANDING_URL } from "../shared/branding.js";

function imageHeaders(response: express.Response): void {
  response.set({
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; sandbox",
  });
}

export function registerBrandingRoutes(app: express.Express, service: Pick<SiteSettingsService, "getBranding" | "getBrandingImage">, staticDir?: string): void {
  app.get(/^\/api\/site-branding$/, (_request, response) => {
    response.set("Cache-Control", "no-store").json(service.getBranding());
  });
  for (const slot of ["logo", "favicon"] as const) {
    app.get(brandingPath(slot), (_request, response) => {
      imageHeaders(response);
      const image = service.getBrandingImage(slot);
      if (!image) {
        response.status(302).location(DEFAULT_BRANDING_URL).end();
        return;
      }
      response.type(image.mime).send(image.bytes);
    });
  }
  app.get("/favicon.ico", (_request, response) => {
    imageHeaders(response);
    response.status(302).location(service.getBranding().favicon.url).end();
  });
  if (staticDir) {
    app.get(DEFAULT_BRANDING_URL, (_request, response, next) => {
      imageHeaders(response);
      response.type("image/jpeg").sendFile("webspeak-icon.jpg", { root: staticDir, cacheControl: false }, error => { if (error) next(error); });
    });
  }
}
