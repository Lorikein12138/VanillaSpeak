import assert from "node:assert/strict";
import test from "node:test";

const selectors = {
  'meta[data-vanillaspeak-seo="home"]': node => node.kind === "description" && node.native,
  'meta[name="description"], link[rel="canonical"], meta[property^="og:"], meta[name^="twitter:"]': node => ["description", "canonical", "og", "twitter"].includes(node.kind),
  'meta[name="robots"]': node => node.kind === "robots",
};

function documentFixture(native) {
  const nodes = [];
  const head = {
    querySelectorAll(selector) { return nodes.filter(selectors[selector]); },
    querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null; },
    append(...items) { nodes.push(...items); },
  };
  const node = (kind, content, marker = false) => ({
    kind, content, native: marker,
    remove() { nodes.splice(nodes.indexOf(this), 1); },
  });
  head.append(node("robots", native ? "index, follow" : "noindex, nofollow"), node("theme", "dark"));
  if (native) head.append(node("description", "description", true), node("canonical", "https://voice.example/"), node("og", "Original"), node("twitter", "Original"));
  return { title: "Native homepage", head, nodes };
}
const route = fullPath => ({ path: fullPath.split(/[?#]/)[0], fullPath });

test("native home retains its title and tags; SPA private navigation removes and restores them", async () => {
  const { createSeoHead } = await import("../src/services/seo-head.ts");
  const doc = documentFixture(true);
  const apply = createSeoHead(doc);
  apply(route("/"), "Default");
  assert.equal(doc.title, "Native homepage");
  assert.equal(doc.nodes.find(n => n.kind === "robots").content, "index, follow");
  for (const path of ["/?invite=private", "/join", "/demo", "/admin/seo", "/unknown"]) {
    apply(route(path), "Other");
    assert.equal(doc.title, "Other");
    assert.deepEqual(doc.nodes.map(n => n.kind), ["robots", "theme"]);
    assert.equal(doc.nodes[0].content, "noindex, nofollow");
  }
  apply(route("/#fragment"), "Default");
  assert.equal(doc.title, "Native homepage");
  assert.equal(doc.nodes[0].content, "index, follow");
  assert.deepEqual(doc.nodes.map(n => n.kind), ["robots", "theme", "description", "canonical", "og", "twitter"]);
});

test("static shell or private HTTP entry keeps fallback titles and noindex on root navigation", async () => {
  const { createSeoHead } = await import("../src/services/seo-head.ts");
  const doc = documentFixture(false);
  const apply = createSeoHead(doc);
  apply(route("/"), "Client language title");
  assert.equal(doc.title, "Client language title");
  assert.equal(doc.nodes[0].content, "noindex, nofollow");
  apply(route("/admin/seo"), "管理控制台");
  assert.equal(doc.title, "管理控制台");
  assert.equal(doc.nodes[0].content, "noindex, nofollow");
});
