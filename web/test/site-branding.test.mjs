import assert from "node:assert/strict";
import test from "node:test";

const asset = { url: "/webspeak-icon.jpg", customized: false };
const custom = slot => ({ url: "/brand/" + slot + "?v=" + "a".repeat(64), customized: true });
const view = { logo: custom("logo"), favicon: custom("favicon") };
const defaults = { logo: asset, favicon: asset };

test("brand summary refresh acknowledges both icons and ignores a read predating a mutation", async t => {
  const { siteBranding, applySiteBranding, refreshSiteBranding } = await import("../src/services/site-branding.ts");
  const links = [];
  const doc = {
    head: {
      querySelectorAll(selector) { return links.filter(link => selector.includes('"' + link.rel + '"')); },
      append(link) { links.push(link); link.isConnected = true; },
    },
    createElement() { return { getAttribute(name) { return this[name]; }, setAttribute(name, value) { this[name] = value; }, remove() { links.splice(links.indexOf(this), 1); } }; },
  };
  const previous = globalThis.document;
  globalThis.document = doc;
  t.after(() => { globalThis.document = previous; });
  let resolve;
  t.mock.method(globalThis, "fetch", () => new Promise(done => { resolve = done; }));
  const pending = refreshSiteBranding();
  applySiteBranding(view);
  resolve(new Response(JSON.stringify(defaults)));
  await pending;
  assert.deepEqual(siteBranding.value, view);
  assert.deepEqual(links.map(({ rel, href }) => [rel, href]), [
    ["icon", view.favicon.url], ["apple-touch-icon", view.favicon.url],
  ]);
  const fresh = refreshSiteBranding();
  resolve(new Response(JSON.stringify(defaults)));
  await fresh;
  assert.deepEqual(siteBranding.value, defaults);
  assert.equal(links.length, 2);
  assert.ok(links.every(link => link.href === asset.url));
  const failed = refreshSiteBranding();
  resolve(new Response(JSON.stringify({ ...view, logo: { url: "https://unsafe.example", customized: true } })));
  await failed;
  assert.deepEqual(siteBranding.value, defaults);
});
