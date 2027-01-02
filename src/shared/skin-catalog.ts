export interface SkinCatalogEntry {
  id: string;
  name: string;
  version: string;
  author: string;
  license: string;
  description?: string;
  minAppVersion: string;
  previewUrl?: string;
  previewMimeType?: string;
  installedAt: number;
  builtIn?: boolean;
  enabled?: boolean;
  previewKind?: "day" | "night";
}

/** Applied when the instance has no explicit default. Keep the CSS-only recovery skins independent. */
export const DEFAULT_SKIN_ID = "official.modern-light";

/** Trusted release assets only. Entries bypass third-party consent and must never come from an instance or store. */
export const FIRST_PARTY_SKIN_PACKAGES = [
  {
    id: DEFAULT_SKIN_ID,
    name: "日间模式Pro",
    description: "A light split workspace with adjustable panels and a compact connection form.",
    file: "modern-light.wskin",
    previewKind: "day" as const,
  },
  {
    id: "official.modern-dark",
    name: "夜间模式Pro",
    description: "A dark split workspace with adjustable panels and a compact connection form.",
    file: "modern-dark.wskin",
    previewKind: "night" as const,
  },
].map(entry => ({
  ...entry,
  author: "OddTurtleHead & WebSpeak Project",
  version: "1.0.4",
  license: "AGPL-3.0-only",
  minAppVersion: "0.3.8",
}));

export const RETIRED_KAAK_ID = "community.kaak-voice";

export const BUILTIN_SKIN_CATALOG: SkinCatalogEntry[] = [
  {
    id: "builtin.light",
    name: "Day mode",
    version: "1.1.0",
    author: "VanillaSpeak",
    license: "AGPL-3.0-only",
    description: "The original light appearance.",
    minAppVersion: "0.2.6",
    installedAt: 0,
    builtIn: true,
    previewKind: "day",
  },
  {
    id: "builtin.dark",
    name: "Night mode",
    version: "1.1.0",
    author: "VanillaSpeak",
    license: "AGPL-3.0-only",
    description: "The original dark appearance.",
    minAppVersion: "0.2.6",
    installedAt: 0,
    builtIn: true,
    previewKind: "night",
  },
  ...FIRST_PARTY_SKIN_PACKAGES.map(({ file, ...entry }) => ({ ...entry, builtIn: true, installedAt: 0 })),
];

export function getBundledSkin(id: string) {
  return FIRST_PARTY_SKIN_PACKAGES.find(entry => entry.id === id);
}

export const BUILTIN_SKIN_IDS = BUILTIN_SKIN_CATALOG.map(entry => entry.id);
const builtinIds = new Set(BUILTIN_SKIN_IDS);
export function isBuiltinSkinId(id: string): boolean {
  return builtinIds.has(id);
}
