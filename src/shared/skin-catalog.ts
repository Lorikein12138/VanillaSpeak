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


export const BUILTIN_CLASSIC_SKIN_ID = "community.ts3-classic-console";
export const BUILTIN_SKIN_IDS = ["builtin.light", "builtin.dark", BUILTIN_CLASSIC_SKIN_ID] as const;
export const RETIRED_KAAK_ID = "community.kaak-voice";

export const BUILTIN_SKIN_CATALOG: SkinCatalogEntry[] = [
  {
    id: "builtin.light",
    name: "Day mode",
    version: "1.1.0",
    author: "VanillaSpeak",
    license: "AGPL-3.0-only",
    description: "The default light appearance.",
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
    description: "The default dark appearance.",
    minAppVersion: "0.2.6",
    installedAt: 0,
    builtIn: true,
    previewKind: "night",
  },
  {
    id: BUILTIN_CLASSIC_SKIN_ID,
    name: "Classic",
    version: "4.1.22",
    author: "WebSpeak Community",
    license: "CC-BY-4.0",
    description: "The WebSpeak community’s classic desktop-style connection and voice layout.",
    minAppVersion: "0.3.4-dev.1",
    installedAt: 0,
    builtIn: true,
  },
];
