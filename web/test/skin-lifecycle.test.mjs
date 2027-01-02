import assert from "node:assert/strict";
import { before, after, beforeEach, afterEach, test } from "node:test";
import { setImmediate as nextTurn } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";
import { strToU8, zipSync } from "fflate";
import { createServer } from "vite";
import { effectScope, ref } from "vue";
import { bundledSkins } from "../build/bundled-skins.ts";

const bundledPlugin = bundledSkins();
let vite, runtime, catalog, preload, authorization, theme, handler, installed, writes, storage, elements, root, usePublicSkin, useWebClientPublicConfig, scope;
const { version: appVersion } = JSON.parse(await readFile(new URL("../../package.json", import.meta.url), "utf8"));
const globals = new Map();
function global(name, value) {
  if (!globals.has(name)) globals.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
  Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
}
const deferred = () => {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
};
const skin = id => ({ id, name: id, version: "1.0.0", minAppVersion: "0.2.6",
  css: `[data-ws-skin="${id}"] { --skin-test: blue; }`, assets: {}, installedAt: 1 });
const json = body => new Response(JSON.stringify(body));
class Element {
  dataset = {}; textContent = ""; id = ""; attributes = new Map();
  setAttribute(name, value) { this.attributes.set(String(name), String(value)); }
  getAttribute(name) { return this.attributes.get(String(name)) ?? null; }
  hasAttribute(name) { return this.attributes.has(String(name)); }
  removeAttribute(name) { this.attributes.delete(String(name)); }
  append(el) { elements.set(el.id, el); }
  remove() { elements.delete(this.id); }
  matches() { return false; }
  querySelectorAll() { return []; }
}

before(async () => {
  vite = await createServer({ configFile: false, root: fileURLToPath(new URL("../", import.meta.url)),
    plugins: [bundledPlugin, { name: "controlled-skin-storage", enforce: "pre",
      resolveId(id) { if (id.endsWith("/local-persistence.js")) return "\0skin-storage"; },
      load(id) { if (id === "\0skin-storage") return `
        export const getInstalledSkin = (...args) => globalThis.skinStorage.get(...args);
        export const saveInstalledSkin = (...args) => globalThis.skinStorage.save(...args);
        export const listInstalledSkins = (...args) => globalThis.skinStorage.list(...args);
        export const loadLocalPreferences = (...args) => globalThis.skinStorage.preferences(...args);
        export const saveLocalPreferences = (...args) => globalThis.skinStorage.persist(...args);`; },
    }], server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] }, appType: "custom" });
  theme = await vite.ssrLoadModule("/src/services/theme.ts");
  preload = await vite.ssrLoadModule("/src/services/skin-preload.ts");
  runtime = await vite.ssrLoadModule("/src/services/skin-runtime.ts");
  catalog = await vite.ssrLoadModule("/src/services/skin-catalog.ts");
  authorization = await vite.ssrLoadModule('/src/services/instance-authorization.ts');
  ({ usePublicSkin } = await vite.ssrLoadModule("/src/composables/usePublicSkin.ts"));
  ({ useWebClientPublicConfig } = await vite.ssrLoadModule("/src/composables/useWebClientPublicConfig.ts"));
});
beforeEach(async () => {
  scope = effectScope();
  installed = new Map(); writes = []; storage = new Map(); elements = new Map(); root = new Element();
  global("localStorage", { getItem: key => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, String(value)), removeItem: key => storage.delete(key) });
  global("document", { documentElement: new Element(), head: new Element(), body: new Element(),
    getElementById: id => elements.get(id) ?? null, createElement: () => new Element(), querySelectorAll: () => [root] });
  global("HTMLElement", Element);
  global("MutationObserver", class { observe() {} disconnect() {} });
  global("skinStorage", { get: async id => installed.get(id) ?? null,
    save: async value => installed.set(value.id, value), list: async () => [...installed.values()],
    preferences: async () => ({ schemaVersion: 1 }), persist: async value => writes.push(value) });
  handler = async () => json({ skins: [] });
  global("fetch", (...args) => handler(...args));
  // Existing lifecycle cases exercise explicitly authorized custom skins.
  authorization.setInstanceAuthorization(true);
  theme.applyTheme("light");
  // A failed directory load keeps locally installed packages available.
  handler = async () => { throw new Error("offline"); };
  await catalog.listPublicSkins();
  handler = async () => json({
    defaultSkinId: "builtin.light",
    skins: ["sample.a", "sample.b"].map(id => ({ ...skin(id), author: "test", license: "MIT" })),
  });
});
afterEach(() => { preload.registerBundledSkins(new Map(), false); scope?.stop(); scope = undefined; runtime.clearCustomSkinStyle(); });
after(async () => {
  await vite?.close();
  for (const [name, descriptor] of globals) {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else delete globalThis[name];
  }
});

test('without instance consent, cached third-party packages are never read or installed', async () => {
  authorization.setInstanceAuthorization(false);
  let reads = 0;
  globalThis.skinStorage.get = async () => { reads++; return skin('community.kaak-voice'); };
  storage.set('webspeak:skin-choice', 'community.kaak-voice');
  storage.set('webspeak:active-skin', 'community.kaak-voice');
  const view = page(); await view.initialize(); await view.select('community.kaak-voice');
  assert.equal(reads, 0);
  assert.equal(view.activeSkinId.value, 'builtin.light');
  assert.equal(view.activeSkin.value, null);
  assert.deepEqual(view.catalogSkins.value.map(skin => skin.id), ['builtin.light', 'builtin.dark', 'official.modern-light', 'official.modern-dark']);
  assert.equal(view.skinLoadError.value, null, 'declining is not a skin loading error');
});

test("Pro uses its bundled archive and keeps the active layout when a pending third-party load is revoked", async () => {
  const id = "official.modern-dark";
  const bytes = await readFile(new URL("../public/skins/modern-dark.wskin", import.meta.url));
  installed.set(id, skin(id));
  handler = async (url) => url === "/skins/modern-dark.wskin"
    ? new Response(bytes)
    : json({ defaultSkinId: "builtin.light", skins: [{ ...skin("sample.a"), author: "test", license: "MIT" }] });
  authorization.setInstanceAuthorization(false);
  const view = page({ timeoutMs: 3000 });
  await view.initialize();
  await view.select(id);
  assert.equal(view.activeSkinId.value, id);
  assert.equal(view.activeSkin.value?.workspace?.layout, "split");
  assert.equal(document.documentElement.dataset.theme, "dark");
  assert.equal(theme.hostTheme.value, "dark");
  assert.equal(installed.get(id).version, "1.0.0", "a local collision must not replace the released archive");

  authorization.setInstanceAuthorization(true);
  await view.initialize();
  const load = deferred();
  globalThis.skinStorage.get = () => load.promise;
  const pending = view.select("sample.a");
  authorization.setInstanceAuthorization(false);
  await pending;
  load.resolve(skin("sample.a"));
  await nextTurn();
  assert.equal(view.activeSkinId.value, id);
  assert.equal(root.dataset.wsSkin, id);
  assert.equal(elements.has("webspeak-active-custom-skin"), true);
});

test("a fresh visitor uses Day Pro unless an instance default or a saved appearance takes precedence", async () => {
  authorization.setInstanceAuthorization(false);
  const bytes = await readFile(new URL("../public/skins/modern-light.wskin", import.meta.url));
  const darkBytes = await readFile(new URL("../public/skins/modern-dark.wskin", import.meta.url));
  let settings = { skins: [] };
  handler = async url => {
    if (url === "/skins/modern-light.wskin") return new Response(bytes);
    if (url === "/skins/modern-dark.wskin") return new Response(darkBytes);
    return json(settings);
  };
  const view = page({ timeoutMs: 3000 });
  await view.initialize();
  assert.equal(view.activeSkinId.value, "official.modern-light");
  assert.equal(view.activeSkin.value?.workspace?.joinForm, "compact");

  assert.equal(theme.hostTheme.value, "light");

  settings = { skins: [], defaultSkinId: "official.modern-dark" };
  await view.initialize();
  assert.equal(view.activeSkinId.value, "official.modern-dark");
  assert.equal(theme.hostTheme.value, "dark");
  assert.equal(theme.getThemePreference(), undefined);

  settings = { skins: [], defaultSkinId: "builtin.dark" };
  await view.initialize();
  assert.equal(view.activeSkinId.value, "builtin.dark");

  await view.select("builtin.light");
  await view.initialize();
  assert.equal(view.activeSkinId.value, "builtin.light");
  await view.select("builtin.dark");
  await view.select("official.modern-light");
  await view.initialize();
  assert.equal(view.activeSkinId.value, "official.modern-light");
  assert.equal(theme.hostTheme.value, "light");
  assert.equal(theme.getThemePreference(), "dark");
});

test("local packages wait for the instance disable list without blocking day or night", async () => {
  const local = { ...skin("sample.a"), source: "local" };
  installed.set(local.id, local);
  const directory = deferred();
  handler = () => directory.promise;
  const view = page({ timeoutMs: 1000 });
  const startup = view.initialize();
  await nextTurn();
  assert.deepEqual(view.installedSkins.value, []);
  await view.select("builtin.dark");
  directory.resolve(json({ skins: [{ ...local, author: "test", license: "MIT", enabled: false }] }));
  await startup;
  await nextTurn();
  await view.select(local.id);
  assert.equal(view.activeSkin.value, null);
  assert.equal(view.activeSkinId.value, "builtin.dark");
});

test("renewing consent checks the current instance policy before reusing an older catalog", async () => {
  const item = { ...skin("sample.a"), source: "local", author: "test", license: "MIT" };
  installed.set(item.id, item);
  const view = page({ timeoutMs: 1500 });
  await view.initialize();
  authorization.setInstanceAuthorization(false);
  const response = deferred();
  handler = () => response.promise;
  authorization.setInstanceAuthorization(true);
  const pending = view.select(item.id);
  await nextTurn();
  assert.notEqual(view.activeSkinId.value, item.id);
  assert.ok(!view.catalogSkins.value.some(skin => skin.id === item.id));
  response.resolve(json({ skins: [{ ...item, enabled: false }] }));
  await pending;
  assert.notEqual(view.activeSkinId.value, item.id);
  assert.notEqual(storage.get("webspeak:third-party-skin:v2"), item.id);
});

test("a local import cannot outrun a disabled instance entry or be lost to the old list", async () => {
  const item = { schemaVersion: 1, id: "sample.a", name: "Sample", version: "1.0.0",
    author: "test", license: "MIT", minAppVersion: "0.2.4", entry: "skin.css" };
  const file = new File([zipSync({
    "manifest.json": strToU8(JSON.stringify(item)), "skin.css": strToU8(":root { color: red; }"),
  })], "sample.wskin");
  const directory = deferred(), list = deferred();
  handler = () => directory.promise;
  globalThis.skinStorage.list = () => list.promise;
  const view = page({ timeoutMs: 1500 });
  const startup = view.initialize();
  const imported = view.importLocal(file);
  await nextTurn();
  directory.resolve(json({ skins: [{ ...item, enabled: false }], defaultSkinId: "builtin.light" }));
  await startup;
  assert.deepEqual(view.installedSkins.value, []);
  list.resolve([]);
  assert.equal(await imported, item.id);
  await view.select(item.id);
  assert.notEqual(view.activeSkinId.value, item.id);
  assert.equal(view.installedSkins.value[0]?.id, item.id);
});

test("an upstream Pro choice migrates without third-party consent and never replaces a newer selection", async () => {
  authorization.setInstanceAuthorization(false);
  const id = "official.modern-dark";
  const version = catalog.BUILTIN_SKIN_CATALOG.find(entry => entry.id === id).version;
  preload.registerBundledSkins(new Map([[id, async () => ({ ...skin(id), version })]]), false);
  storage.set("webspeak:skin-choice", id);
  storage.set("webspeak:theme", "light");
  const view = page();
  await view.initialize();
  assert.equal(view.activeSkinId.value, id);
  assert.equal(storage.get("webspeak:third-party-skin:v2"), id);
  assert.equal(storage.has("webspeak:skin-choice"), false);
  storage.set("webspeak:skin-choice", "official.modern-light");
  await view.initialize();
  assert.equal(view.activeSkinId.value, id);
});

test("an explicit Pro choice bypasses pending directory, preference and optional list reads", async () => {
  const id = "official.modern-dark";
  storage.set("webspeak:third-party-skin:v2", id);
  storage.set("webspeak:theme", "light");
  const version = catalog.BUILTIN_SKIN_CATALOG.find(item => item.id === id).version;
  preload.registerBundledSkins(new Map([[id, async () => ({ ...skin(id), version })]]), false);
  const directory = deferred();
  handler = () => directory.promise;
  globalThis.skinStorage.list = globalThis.skinStorage.preferences = () => new Promise(() => {});
  const view = page({ timeoutMs: 1000 });
  await view.initialize();
  assert.equal(view.activeSkinId.value, id);
  assert.equal(root.dataset.wsSkin, id);
  assert.equal(theme.getThemePreference(), "light");
  directory.resolve(json({ skins: [], defaultSkinId: "builtin.light" }));
  await nextTurn();
  assert.equal(view.activeSkinId.value, id);
});

test("an optional installed list cannot stall a directory-selected appearance", async () => {
  globalThis.skinStorage.list = () => new Promise(() => {});
  handler = async () => json({ skins: [], defaultSkinId: "builtin.dark" });
  const view = page();
  await view.initialize();
  assert.equal(view.activeSkinId.value, "builtin.dark");
});

test("a precompiled Pro package activates without an archive or installed package access", async () => {
  const id = "official.modern-dark";
  const version = catalog.BUILTIN_SKIN_CATALOG.find(item => item.id === id).version;
  const prepared = { ...skin(id), version };
  preload.registerBundledSkins(new Map([[id, async () => prepared]]), false);
  const requests = [];
  handler = globalThis.skinStorage.get = globalThis.skinStorage.save = async key => { requests.push(key); };
  const active = await runtime.activateSkin(id, version);
  assert.equal(active, prepared);
  assert.equal(elements.get("webspeak-active-custom-skin").textContent, prepared.css);
  assert.equal(document.documentElement.dataset.theme, "dark");
  assert.deepEqual(requests, []);
});

test("warming respects the explicit v2 choice, saved themes and public page boundary", async () => {
  const calls = [];
  const loaders = new Map(["official.modern-light", "official.modern-dark"].map(id =>
    [id, async () => { calls.push(id); return skin(id); }]));
  document.querySelector = () => null;
  storage.set("webspeak:active-skin", "official.modern-light");
  storage.set("webspeak:theme", "light");
  storage.set("webspeak:third-party-skin:v2", "official.modern-dark");
  preload.registerBundledSkins(loaders, false);
  assert.deepEqual(calls, []);
  preload.registerBundledSkins(loaders, true);
  assert.deepEqual(calls, ["official.modern-dark"]);
  storage.delete("webspeak:third-party-skin:v2");
  preload.registerBundledSkins(loaders, true);
  assert.deepEqual(calls, ["official.modern-dark"]);
  storage.delete("webspeak:theme");
  preload.registerBundledSkins(loaders, true);
  assert.deepEqual(calls, ["official.modern-dark", "official.modern-light"]);
});

test("Vite leaves the Vue and plain Lite shells free of first-paint skin scripts", async () => {
  for (const entry of ["lite/index.html", "lite/plain/index.html"]) {
    const shell = await readFile(new URL("../" + entry, import.meta.url), "utf8");
    assert.equal(await bundledPlugin.transformIndexHtml(shell, { filename: "/" + entry }), shell, entry);
  }
});

test("Vite emits only release skins and paints their own canvas only on public client routes", async () => {
  const { default: loaders } = await vite.ssrLoadModule("virtual:webspeak-skins");
  assert.deepEqual([...loaders.keys()], ["official.modern-light", "official.modern-dark"]);
  const shell = await readFile(new URL("../index.html", import.meta.url), "utf8");
  const tags = await bundledPlugin.transformIndexHtml(shell, { filename: "/index.html" });
  assert.ok(Array.isArray(tags), "the main client must receive a first-paint script");
  const [script] = tags;
  const paint = pathname => {
    const style = {};
    const document = { documentElement: { style }, querySelector: () => null };
    runInNewContext(script.children, { location: { pathname }, document, localStorage });
    return style.backgroundColor;
  };
  for (const [id, load] of loaders) {
    const prepared = await load();
    assert.equal(prepared.id, id);
    assert.equal(prepared.workspace.layout, "split");
    assert.equal(prepared.version, catalog.BUILTIN_SKIN_CATALOG.find(item => item.id === id).version);
    storage.set("webspeak:third-party-skin:v2", id);
    assert.equal(paint("/"), prepared.themeData.color.canvas);
    assert.equal(paint("/join/"), prepared.themeData.color.canvas);
    assert.equal(paint("/demo"), undefined);
    assert.equal(paint("/admin/settings"), undefined);
  }
  storage.set("webspeak:third-party-skin:v2", "sample.other");
  assert.equal(paint("/"), undefined);
});

test("invalid release chunks use the validated archive and ignore local collisions", async () => {
  const id = "official.modern-light";
  const current = { ...skin(id), version: catalog.BUILTIN_SKIN_CATALOG.find(item => item.id === id).version };
  const bytes = await readFile(new URL("../public/skins/modern-light.wskin", import.meta.url));
  const requests = [];
  handler = async url => { requests.push(url); return new Response(bytes); };
  globalThis.skinStorage.get = globalThis.skinStorage.save = async key => { requests.push(key); return current; };
  for (const load of [
    async () => { throw new Error("old chunk"); },
    async () => ({ ...current, id: "sample.other" }),
    async () => ({ ...current, version: "0.0.1" }),
  ]) {
    preload.registerBundledSkins(new Map([[id, load]]), false);
    const active = await runtime.activateSkin(id, current.version);
    assert.equal(active.workspace.layout, "split");
    assert.equal(active.version, current.version);
  }
  assert.deepEqual(requests, Array(3).fill("/skins/modern-light.wskin"));
});

test("a slow release chunk cannot undo a newer manual choice", async () => {
  const id = "official.modern-dark", result = deferred();
  storage.set("webspeak:third-party-skin:v2", id);
  preload.registerBundledSkins(new Map([[id, () => result.promise]]), false);
  const view = page({ timeoutMs: 1000 });
  const pending = view.initialize();
  await nextTurn();
  assert.equal(view.skinLoadError.value, null);
  await view.select("builtin.light");
  result.resolve({ ...skin(id), version: catalog.BUILTIN_SKIN_CATALOG.find(item => item.id === id).version });
  await pending;
  assert.equal(root.dataset.wsSkin, "builtin.light");
  assert.equal(view.skinReady.value, true);
  assert.equal(storage.has("webspeak:third-party-skin:v2"), false);
  assert.equal(elements.has("webspeak-active-custom-skin"), false);
});

test("a hung release chunk times out and clears the temporary canvas before a late result", async () => {
  const id = "official.modern-dark", result = deferred();
  storage.set("webspeak:third-party-skin:v2", id);
  preload.registerBundledSkins(new Map([[id, () => result.promise]]), false);
  const style = document.documentElement.style = {
    backgroundColor: "#211F1B",
    removeProperty(key) { if (key === "background-color") this.backgroundColor = ""; },
  };
  const view = page();
  assert.equal(view.skinReady.value, false);
  await view.initialize();
  assert.equal(view.skinReady.value, true);
  assert.equal(style.backgroundColor, "");
  assert.deepEqual(view.skinLoadError.value, { skinId: id });
  result.resolve({ ...skin(id), version: catalog.BUILTIN_SKIN_CATALOG.find(item => item.id === id).version });
  await nextTurn();
  assert.equal(root.dataset.wsSkin, "builtin.light");
  assert.equal(storage.has("webspeak:third-party-skin:v2"), false);
});

test("an old built-in Classic selection falls back to the saved Day or Night preference", async () => {
  const classicId = "community.ts3-classic-console";
  authorization.setInstanceAuthorization(false);
  theme.saveTheme("dark");
  storage.set("webspeak:active-skin", classicId);
  const requests = [];
  handler = async url => {
    requests.push(url);
    return json({ skins: [], defaultSkinId: classicId });
  };
  const view = page();
  await view.initialize();

  assert.deepEqual(requests, ["/api/skins"]);
  assert.equal(view.activeSkinId.value, "builtin.dark");
  assert.equal(runtime.getStoredSkinId(), "builtin.dark");
  assert.equal(view.skinLoadError.value, null);
  assert.deepEqual(view.catalogSkins.value.map(({ id }) => id), ["builtin.light", "builtin.dark", "official.modern-light", "official.modern-dark"]);
});

test('revoking consent cancels an in-flight custom load and removes an already active skin', async () => {
  installed.set('sample.a', skin('sample.a'));
  const view = page({ timeoutMs: 3000 }); await view.initialize(); await view.select('sample.a');
  assert.equal(elements.has('webspeak-active-custom-skin'), true);
  const read = deferred(); globalThis.skinStorage.get = () => read.promise;
  const loading = view.select('sample.b');
  authorization.setInstanceAuthorization(false);
  await loading; await nextTurn();
  read.resolve(skin('sample.b')); await nextTurn();
  assert.equal(view.activeSkin.value, null);
  assert.equal(view.activeSkinId.value, 'builtin.light');
  assert.equal(elements.has('webspeak-active-custom-skin'), false);
  assert.equal(elements.has('webspeak-active-custom-skin-base'), false);
});

test("a late custom activation cannot replace a newer built-in choice", async () => {
  const read = deferred(); globalThis.skinStorage.get = () => read.promise;
  const old = runtime.activateSkin("sample.a").catch(error => error);
  await runtime.activateSkin("builtin.dark");
  read.resolve(skin("sample.a")); await old;
  assert.equal(runtime.getStoredSkinId(), "builtin.dark");
  assert.equal(root.dataset.wsSkin, "builtin.dark");
  assert.equal(elements.has("webspeak-active-custom-skin"), false);
});
test("a late failed download cannot fall back over a newer custom skin", async () => {
  const download = deferred(); handler = () => download.promise;
  const old = runtime.activateSkin("sample.a").catch(error => error);
  await nextTurn(); installed.set("sample.b", skin("sample.b"));
  await runtime.activateSkin("sample.b");
  download.reject(new Error("old network failure")); await old;
  assert.equal(runtime.getStoredSkinId(), "sample.b");
  assert.equal(root.dataset.wsSkin, "sample.b");
});
test("clearing a skin invalidates an outstanding local read", async () => {
  const read = deferred(); globalThis.skinStorage.get = () => read.promise;
  const old = runtime.activateSkin("sample.a").catch(error => error);
  runtime.clearCustomSkinStyle(); read.resolve(skin("sample.a")); await old;
  assert.equal(elements.has("webspeak-active-custom-skin"), false);
  assert.equal(runtime.getStoredSkinId(), null);
});
test("aborting an activation prevents a late read from modifying the next page", async () => {
  const read = deferred(), owner = new AbortController();
  globalThis.skinStorage.get = () => read.promise;
  const old = runtime.activateSkin("sample.a", undefined, "0.2.6", { signal: owner.signal }).catch(error => error);
  owner.abort(); read.resolve(skin("sample.a")); await old;
  assert.equal(elements.has("webspeak-active-custom-skin"), false);
  assert.equal(runtime.getStoredSkinId(), null);
});
test("a stale directory response cannot enable skins disabled by a newer response", async () => {
  const response = deferred(); handler = () => response.promise;
  const old = catalog.listPublicSkins().catch(error => error);
  handler = async () => json({ skins: [], defaultSkinId: "builtin.dark" });
  await catalog.listPublicSkins();
  response.resolve(json({ skins: [{ ...skin("sample.a"), author: "test", license: "MIT", enabled: true }], defaultSkinId: "sample.a" }));
  await old;
  assert.equal(catalog.getPublicDefaultSkinId(), "builtin.dark");
  assert.equal(catalog.isPublicSkinEnabled("sample.a"), false);
});

function page(options = {}) {
  return scope.run(() => usePublicSkin({ timeoutMs: 40, ...options }));
}
test("a skin load deadline settles a hung local read and rejects its late result", async () => {
  const read = deferred(); globalThis.skinStorage.get = () => read.promise;
  await assert.rejects(runtime.activateSkin("sample.a", undefined, "0.2.6", { timeoutMs: 10 }), { name: "TimeoutError" });
  read.resolve(skin("sample.a")); await nextTurn();
  assert.equal(elements.has("webspeak-active-custom-skin"), false);
});
test("the directory deadline includes a hanging JSON body and aborts its request", async () => {
  const body = deferred(); let signal;
  handler = async (_url, init) => { signal = init.signal; return { ok: true, json: () => body.promise }; };
  await assert.rejects(catalog.listPublicSkins({ timeoutMs: 10 }), { name: "TimeoutError" });
  assert.equal(signal.aborted, true);
  body.resolve({ skins: [], defaultSkinId: "builtin.dark" }); await nextTurn();
  assert.equal(catalog.getPublicDefaultSkinId(), "official.modern-light");
});
test("the package deadline includes a hanging archive body", async () => {
  const body = deferred(); let signal;
  handler = async (_url, init) => { signal = init.signal; return { ok: true, blob: () => body.promise }; };
  await assert.rejects(runtime.activateSkin("sample.a", undefined, "0.2.6", { timeoutMs: 10 }), { name: "TimeoutError" });
  assert.equal(signal.aborted, true);
  body.resolve(new Blob(["invalid"])); await nextTurn();
  assert.equal(runtime.getStoredSkinId(), null);
});
test("page state and saved preferences belong to the last selected skin", async () => {
  const read = deferred();
  globalThis.skinStorage.get = () => read.promise;
  const view = page(); await view.initialize();
  const old = view.select("sample.a");
  await view.select("builtin.dark"); read.resolve(skin("sample.a")); await old;
  assert.equal(view.activeSkinId.value, "builtin.dark");
  assert.equal(view.activeSkin.value, null);
  assert.equal(theme.hostTheme.value, "dark");
  assert.deepEqual(writes.map(value => value.skinId), ["builtin.dark"]);
});
test("first paint becomes usable when the directory never answers", async () => {
  const response = deferred(); handler = () => response.promise;
  const view = page(); assert.equal(view.skinReady.value, true);
  await view.initialize();
  assert.equal(view.skinReady.value, true);
  assert.equal(view.activeSkinId.value, "builtin.light");
  await view.select("builtin.dark");
  response.resolve(json({ skins: [], defaultSkinId: "builtin.light" })); await nextTurn();
  assert.equal(view.activeSkinId.value, "builtin.dark");
  assert.equal(root.dataset.wsSkin, "builtin.dark");
});
test("a persisted custom choice cannot keep first paint hidden on a hung package", async () => {
  storage.set("webspeak:third-party-skin:v2", "sample.a");
  handler = async url => url === "/api/skins" ? json({ skins: [{ ...skin("sample.a"), author: "test", license: "MIT" }] }) : new Promise(() => {});
  const view = page(); await view.initialize();
  assert.equal(view.skinReady.value, true);
  assert.equal(view.activeSkinId.value, "builtin.light");
  assert.equal(storage.get("webspeak:third-party-skin:v2"), undefined, "failed activation retires the stored selection");
});
test("disposing a page settles its pending skin without publishing or persisting", async () => {
  const read = deferred(); globalThis.skinStorage.get = () => read.promise;
  const view = page(); await view.initialize(); const old = view.select("sample.a");
  scope.stop(); await old;
  await runtime.activateSkin("builtin.dark");
  read.resolve(skin("sample.a")); await nextTurn();
  assert.equal(runtime.getStoredSkinId(), "builtin.dark");
  assert.equal(view.activeSkin.value, null);
  assert.deepEqual(writes, []);
});
test("selecting Pro during startup leaves the third-party directory available", async () => {
  const directory = deferred();
  const archive = await readFile(new URL("../public/skins/modern-dark.wskin", import.meta.url));
  handler = async url => url === "/api/skins" ? directory.promise : new Response(archive);
  const view = page({ timeoutMs: 3000 });
  const opening = view.initialize();
  await view.select("official.modern-dark");
  directory.resolve(json({ skins: [{ ...skin("sample.a"), author: "test", license: "MIT" }] }));
  for (let i = 0; i < 8 && !view.catalogSkins.value.some(entry => entry.id === "sample.a"); i++) await nextTurn();
  await opening;
  assert.equal(view.activeSkinId.value, "official.modern-dark");
  assert.equal(view.catalogSkins.value.some(entry => entry.id === "sample.a"), true);
});

test("a manual choice wins over an unfinished page initialization", async () => {
  const response = deferred(); handler = () => response.promise;
  const view = page(), old = view.initialize();
  await view.select("builtin.dark");
  response.resolve(json({ skins: [], defaultSkinId: "builtin.light" })); await old;
  assert.equal(view.activeSkinId.value, "builtin.dark");
  assert.equal(view.skinReady.value, true);
  assert.deepEqual(writes.map(value => value.skinId), ["builtin.dark"]);
});
test("a removed instance default falls back to Day Pro", async () => {
  const archive = await readFile(new URL("../public/skins/modern-light.wskin", import.meta.url));
  handler = async url => url === "/skins/modern-light.wskin"
    ? new Response(archive)
    : json({ skins: [], defaultSkinId: "community.illusia-voice" });
  const view = page({ timeoutMs: 3000 });
  await view.initialize();
  assert.equal(view.activeSkinId.value, "official.modern-light");
  assert.equal(view.skinLoadError.value, null);
});

test("a custom instance default requires a deliberate version-2 selection even after enabling", async () => {
  const item = { ...skin("sample.a"), author: "test", license: "MIT", contentData: { title: "custom" } };
  installed.set(item.id, item);
  storage.set("webspeak:skin-choice", item.id);
  storage.set("webspeak:theme", "dark");
  handler = async () => json({ skins: [item], defaultSkinId: item.id });
  const view = page();
  await view.initialize();
  assert.equal(view.activeSkinId.value, "builtin.dark");
  assert.equal(storage.has("webspeak:skin-choice"), false);
  await view.select(item.id);
  assert.deepEqual(view.activeSkin.value.contentData, item.contentData);
  assert.equal(storage.get("webspeak:third-party-skin:v2"), item.id);
  assert.equal(root.dataset.wsSkin, item.id);
  authorization.setInstanceAuthorization(false);
  assert.equal(view.activeSkinId.value, "builtin.dark");
  assert.equal(storage.has("webspeak:third-party-skin:v2"), false);
});

test("an old KAAK download cannot shadow a same-ID installed package", async () => {
  const id = "community.kaak-voice";
  const item = { ...skin(id), author: "test", license: "MIT" };
  installed.set(id, item);
  const requests = [];
  handler = async url => {
    requests.push(url);
    if (url === "/api/skins") return json({ skins: [item], defaultSkinId: "builtin.light" });
    return new Response(null, { status: 404 });
  };
  const view = page();
  await view.initialize();
  assert.equal(view.activeSkinId.value, "builtin.light");
  await view.select(id);
  assert.deepEqual(requests, ["/api/skins", "/api/skins/community.kaak-voice/package"]);
  assert.equal(view.activeSkin.value, null);
  assert.equal(installed.get(id), item);
});
test("first entry activates a compatible remembered skin before public config arrives", async () => {
  const item = { ...skin("sample.current"), minAppVersion: appVersion, author: "test", license: "MIT" };
  installed.set(item.id, item);
  storage.set("webspeak:third-party-skin:v2", item.id);
  const response = deferred();
  global("location", { search: "" });
  handler = async url => url === "/api/public-config" ? response.promise
    : json({ skins: [item], defaultSkinId: "builtin.light" });
  const config = scope.run(() => useWebClientPublicConfig({ serverHost: ref(""), serverPort: ref("9987"),
    accelerationRelayId: ref(""), language: ref("en"), t: key => key }));
  const loading = config.loadPublicConfig();
  const view = page({ timeoutMs: 1_000, appVersion: () => config.appVersion.value });
  try {
    await view.initialize();
    assert.equal(config.serverConfigLoading.value, true, "the config response is still pending");
    assert.equal(view.activeSkinId.value, item.id);
    assert.equal(view.skinLoadError.value, null);
    assert.equal(root.dataset.wsSkin, item.id);
    await view.select("builtin.dark");
    await view.select(item.id);
    assert.equal(view.activeSkinId.value, item.id, "initial entry and manual selection use the same version");
  } finally {
    response.resolve(json({ version: appVersion, initialized: true }));
    await loading;
  }
});
test("using the running build version still rejects a skin requiring a newer runtime", async () => {
  const item = { ...skin("sample.future"), minAppVersion: "999.0.0", author: "test", license: "MIT" };
  installed.set(item.id, item);
  storage.set("webspeak:third-party-skin:v2", item.id);
  handler = async () => json({ skins: [item], defaultSkinId: item.id });
  const view = page({ timeoutMs: 1_000 });
  await view.initialize();
  assert.equal(view.activeSkinId.value, "builtin.light");
  assert.equal(view.skinLoadError.value.skinId, item.id);
  assert.equal(storage.get("webspeak:third-party-skin:v2"), undefined);
});
test("reset prevents outstanding choices from restoring cleared state", async () => {
  const read = deferred(); globalThis.skinStorage.get = () => read.promise;
  const view = page(); await view.initialize(); const old = view.select("sample.a");
  handler = async () => json({ skins: [] });
  await view.reset(); read.resolve(skin("sample.a")); await old;
  assert.equal(view.activeSkin.value, null);
  assert.equal(view.activeSkinId.value, "builtin.light");
  assert.equal(elements.has("webspeak-active-custom-skin"), false);
  assert.deepEqual(writes, []);
});

test("a failed skin choice falls back, exposes recovery, and remembers the built-in selection", async () => {
  handler = async url => url === "/api/skins"
    ? json({ skins: [{ ...skin("sample.a"), author: "test", license: "MIT" }] })
    : { ok: false, status: 503 };
  const view = page(); await view.initialize();

  await view.select("sample.a");
  assert.equal(view.activeSkinId.value, "builtin.light");
  assert.deepEqual(view.skinLoadError.value, { skinId: "sample.a" });

  await view.switchToBuiltInAfterLoadError();
  assert.equal(view.skinLoadError.value, null);
  assert.equal(storage.get("webspeak:theme"), "light");
  assert.equal(runtime.getStoredSkinId(), "builtin.light");
});

test("an already aborted caller cannot cancel the next page's activation", async () => {
  const read = deferred(); globalThis.skinStorage.get = () => read.promise;
  const current = runtime.activateSkin("sample.b");
  const retired = new AbortController(); retired.abort();
  await assert.rejects(runtime.activateSkin("sample.a", undefined, undefined, { signal: retired.signal }), { name: "AbortError" });
  read.resolve(skin("sample.b")); await current;
  assert.equal(runtime.getStoredSkinId(), "sample.b");
});
test("a failed DOM installation releases the candidate's compiled asset URLs", async () => {
  const original = URL.revokeObjectURL, revoked = [];
  URL.revokeObjectURL = value => { revoked.push(value); original(value); };
  installed.set("sample.a", { ...skin("sample.a"), css: 'a { background-image: url("wskin-asset:art.png"); }', assets: { "art.png": new Blob(["asset"]) } });
  const append = document.head.append;
  document.head.append = element => {
    if (element.id === "webspeak-active-custom-skin") throw new Error("simulated DOM failure");
    append(element);
  };
  try {
    assert.equal(await runtime.activateSkin("sample.a"), null);
    assert.equal(revoked.length, 1);
    assert.equal(elements.has("webspeak-active-custom-skin-base"), false);
    assert.equal(runtime.getStoredSkinId(), "builtin.light");
  } finally { URL.revokeObjectURL = original; }
});
