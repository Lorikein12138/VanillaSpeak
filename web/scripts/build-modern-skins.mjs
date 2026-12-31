import { readFile, writeFile } from "node:fs/promises";
import { zipSync, strToU8 } from "fflate";
import postcss from "postcss";
import { FIRST_PARTY_SKIN_PACKAGES } from "../../src/shared/skin-catalog.ts";
import { importSkinPack } from "../src/services/skin-pack.ts";

const source = new URL("../../docs/examples/modern/", import.meta.url);
const read = name => readFile(new URL(name, source), "utf8").then(text => text.replaceAll("\r\n", "\n"));
const appearance = postcss.parse(await readFile(new URL("../src/styles/appearance.css", import.meta.url), "utf8"));
const paletteTokens = {
  canvas: "canvas", surface: "surface", surfaceRaised: "raised", field: "sunken",
  textPrimary: "ink", textSecondary: "muted", textTertiary: "muted",
  border: "rule", borderStrong: "control-border",
  accent: "action", accentHover: "action-hover",
  accentSoft: "selected", onAccent: "on-action",
  success: "good", warning: "caution", danger: "bad", info: "info",
};
const brandTokens = {
  light: new Map(),
  dark: new Map(),
};
for (const rule of appearance.nodes) {
  if (rule.type !== "rule") continue;
  const palette = rule.selector === ":root" ? brandTokens.light
    : rule.selector === ':root[data-theme="dark"]' ? brandTokens.dark : null;
  if (!palette) continue;
  rule.walkDecls(/^--/, declaration => palette.set(declaration.prop.slice(2), declaration.value));
}

for (const mode of ["light", "dark"]) {
  const { file, previewKind: _previewKind, ...entry } = FIRST_PARTY_SKIN_PACKAGES.find(item => item.file === "modern-" + mode + ".wskin");
  const color = Object.fromEntries(Object.entries(paletteTokens).map(([key, token]) => {
    const value = brandTokens[mode].get(token) ?? brandTokens.light.get(token);
    if (!value) throw new Error(`Missing VanillaSpeak color token --${token} for ${mode}`);
    return [key, value];
  }));
  const manifest = {
    ...entry, schemaVersion: 3, packageType: "open-skin", entry: "skin.css", theme: "theme.json",
    workspace: { apiVersion: 1, stage: "tabs", layout: "split", joinForm: "compact" },
  };
  const archive = zipSync({
    "manifest.json": strToU8(JSON.stringify(manifest, null, 2)),
    "theme.json": strToU8(JSON.stringify({ schemaVersion: 1, color }, null, 2)),
    "skin.css": strToU8(await read("skin.css") + "\n" + await read(mode + ".css")),
  }, { level: 9, mtime: new Date(2025, 0, 1) });
  await importSkinPack(new File([archive], file));
  await writeFile(new URL("../public/skins/" + file, import.meta.url), archive);
  console.log(file, archive.length);
}
