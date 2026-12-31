import { gatewayUrl } from "./gateway.js";
import { BUILTIN_SKIN_CATALOG, DEFAULT_SKIN_ID, FIRST_PARTY_SKIN_PACKAGES, type SkinCatalogEntry } from "../../../src/shared/skin-catalog.js";
import { createSkinOperation, type SkinLoadOptions } from "./skin-operation.js";
export { BUILTIN_SKIN_CATALOG, type SkinCatalogEntry } from "../../../src/shared/skin-catalog.js";

let publicDirectoryLoaded = false;
let publicEnabledSkinIds = new Set<string>(BUILTIN_SKIN_CATALOG.map((skin) => skin.id));
let disabledSkinIds = new Set<string>();
export const isInstanceSkinDisabled = (id: string) => disabledSkinIds.has(id);
let publicDefaultSkinId = DEFAULT_SKIN_ID;
let pendingDirectory: ReturnType<typeof createSkinOperation> | null = null;

export function getPublicDefaultSkinId(): string {
  return isPublicSkinEnabled(publicDefaultSkinId) ? publicDefaultSkinId : DEFAULT_SKIN_ID;
}

export function isPublicSkinEnabled(id: string): boolean {
  if (BUILTIN_SKIN_CATALOG.some((skin) => skin.id === id)) return true;
  return !publicDirectoryLoaded || publicEnabledSkinIds.has(id);
}

export function getBundledSkinPackageUrl(id: string): string | null {
  const bundled = FIRST_PARTY_SKIN_PACKAGES.find(entry => entry.id === id);
  return bundled ? "/skins/" + bundled.file : null;
}

export async function listPublicSkins(options: SkinLoadOptions = {}): Promise<SkinCatalogEntry[]> {
  options.signal?.throwIfAborted();
  pendingDirectory?.cancel();
  const operation = createSkinOperation(options);
  pendingDirectory = operation;
  try {
    const response = await operation.wait(fetch(gatewayUrl("/api/skins"), { headers: { accept: "application/json" }, cache: "no-cache", signal: operation.signal }));
    if (!response.ok) throw new Error("Skin directory unavailable");
    const payload: unknown = await operation.wait(response.json());
    if (!payload || typeof payload !== "object" || !Array.isArray((payload as { skins?: unknown }).skins)) throw new Error("Invalid skin directory");
    const directorySkins = (payload as { skins: unknown[] }).skins.flatMap((value) => {
      if (!value || typeof value !== "object") return [];
      const skin = value as Record<string, unknown>;
      if (typeof skin.id !== "string" || !/^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/.test(skin.id) || skin.id.startsWith("builtin.") || BUILTIN_SKIN_CATALOG.some((entry) => entry.id === skin.id)) return [];
      if ([skin.name, skin.version, skin.author, skin.license, skin.minAppVersion].some((field) => typeof field !== "string")) return [];
      const previewUrl = typeof skin.previewUrl === "string" && skin.previewUrl === `/api/skins/${skin.id}/preview` ? gatewayUrl(skin.previewUrl) : undefined;
      return [{
        id: skin.id,
        name: skin.name as string,
        version: skin.version as string,
        author: skin.author as string,
        license: skin.license as string,
        minAppVersion: skin.minAppVersion as string,
        ...(typeof skin.description === "string" ? { description: skin.description } : {}),
        ...(previewUrl ? { previewUrl } : {}),
        installedAt: Number.isFinite(skin.installedAt) ? Number(skin.installedAt) : 0,
        enabled: skin.enabled !== false,
      }];
    });
    publicDirectoryLoaded = true;
    disabledSkinIds = new Set(directorySkins.filter(skin => !skin.enabled).map(skin => skin.id));
    publicEnabledSkinIds = new Set([
      ...BUILTIN_SKIN_CATALOG.map((skin) => skin.id),
      ...directorySkins.filter((skin) => skin.enabled).map((skin) => skin.id),
    ]);
    const requestedDefault = (payload as { defaultSkinId?: unknown }).defaultSkinId;
    publicDefaultSkinId = typeof requestedDefault === "string" && publicEnabledSkinIds.has(requestedDefault) ? requestedDefault : DEFAULT_SKIN_ID;
    return [...BUILTIN_SKIN_CATALOG, ...directorySkins.filter((skin) => skin.enabled)];
  } catch {
    operation.check();
    publicDirectoryLoaded = false;
    publicEnabledSkinIds = new Set(BUILTIN_SKIN_CATALOG.map((skin) => skin.id));
    publicDefaultSkinId = DEFAULT_SKIN_ID;
    return BUILTIN_SKIN_CATALOG;
  } finally {
    operation.finish();
    if (pendingDirectory === operation) pendingDirectory = null;
  }
}
