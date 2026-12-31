import { skinKeys } from "../src/services/skin-preferences.js";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import type { Plugin } from "vite";
import { DEFAULT_SKIN_ID, FIRST_PARTY_SKIN_PACKAGES } from "../../src/shared/skin-catalog.js";
import { importSkinPack, resolveSkinCssAssets } from "../src/services/skin-pack.js";

const index = "virtual:webspeak-skins";
const prefix = index + "/";
type Entry = typeof FIRST_PARTY_SKIN_PACKAGES[number];
const archive = (entry: Entry) => fileURLToPath(new URL("../public/skins/" + entry.file, import.meta.url));

async function compile(entry: Entry) {
  const bytes = await readFile(archive(entry));
  const skin = await importSkinPack(new File([new Uint8Array(bytes)], entry.file));
  if (skin.id !== entry.id || skin.version !== entry.version || skin.minAppVersion !== entry.minAppVersion) {
    throw new Error("Bundled skin disagrees with the release catalog: " + entry.file);
  }
  if (Object.keys(skin.assets).length || skin.previewBlob || skin.runtimePlugins || skin.pluginData) {
    throw new Error("Only self-contained style packs can use the precompiled loader: " + entry.file);
  }
  const { css } = resolveSkinCssAssets(skin.css, skin.assets);
  return { ...skin, css, installedAt: 0 };
}

/** Validate the release archives once and emit a lazy module per pack.
 * Neither the instance directory nor a visitor's files enter the build. */
export function bundledSkins(): Plugin {
  const packs = new Map(FIRST_PARTY_SKIN_PACKAGES.map(entry => [entry.id, entry]));
  const compiled = new Map<string, ReturnType<typeof compile>>();
  function get(entry: Entry) {
    if (!compiled.has(entry.id)) compiled.set(entry.id, compile(entry));
    return compiled.get(entry.id)!;
  }
  return {
    name: "webspeak-bundled-skins",
    resolveId(id) {
      if (id === index || (id.startsWith(prefix) && packs.has(id.slice(prefix.length)))) return "\0" + id;
    },
    watchChange(file) {
      for (const entry of packs.values()) {
        if (file.replaceAll("\\", "/") === archive(entry).replaceAll("\\", "/")) compiled.delete(entry.id);
      }
    },
    async load(id) {
      if (id === "\0" + index) {
        const entries = [...packs.keys()].map(key =>
          `[${JSON.stringify(key)}, () => import(${JSON.stringify(prefix + key)}).then(m => m.default)]`);
        return "export default new Map([" + entries.join(",") + "]);";
      }
      if (!id.startsWith("\0" + prefix)) return;
      const entry = packs.get(id.slice(prefix.length + 1))!;
      this.addWatchFile(archive(entry));
      return "export default " + JSON.stringify(await get(entry)) + ";";
    },
    async transformIndexHtml(html, ctx) {
      if (!ctx.filename.replaceAll("\\", "/").endsWith("/index.html")) return html;
      const colors: Record<string, string> = {};
      for (const entry of packs.values()) {
        const canvas = (await get(entry)).themeData?.color?.canvas;
        if (canvas && /^#[0-9a-f]{6}$/i.test(canvas)) colors[entry.id] = canvas;
      }
      // Use only a solid color before Vue starts. Selection and authorization
      // still belong to the public catalog, even if an old hint is present.
      return [{
        tag: "script", injectTo: "head", children: `(() => {
          if (!/^\\/(?:join\\/?)?$/i.test(location.pathname)) return;
          const colors = ${JSON.stringify(colors)};
          const site = document.querySelector('meta[name="webspeak-default-skin"]')?.content;
          let id = site || ${JSON.stringify(DEFAULT_SKIN_ID)};
          try {
            const choice = localStorage.getItem(${JSON.stringify(skinKeys.choice)});
            if (choice) id = choice;
            else if (localStorage.getItem(${JSON.stringify(skinKeys.theme)}) || /^builtin\\.(light|dark)$/.test(localStorage.getItem(${JSON.stringify(skinKeys.legacy)}))) return;
          } catch {}
          const color = colors[id];
          if (typeof color === "string" && /^#[0-9a-f]{6}$/i.test(color)) {
            document.documentElement.style.backgroundColor = color;
          }
        })();`,
      }];
    },
  };
}
