import assert from "node:assert/strict";
import test from "node:test";
import { defaultSeoSettings, normalizeSeoSettings, parseStoredSeoSettings, resolveSeoSettings } from "./seo.js";

const empty = {
  homeTitleZh: "", homeTitleEn: "", homeDescriptionZh: "", homeDescriptionEn: "",
  canonicalOrigin: "", socialImageUrl: "", indexEnabled: false,
};

test("empty settings disable indexing and inherit localized site copy", () => {
  assert.deepEqual(defaultSeoSettings(), empty);
  assert.deepEqual(resolveSeoSettings(empty, "Voice", { zh: "欢迎", en: "Welcome" }), {
    settings: empty,
    previews: {
      zh: { title: "Voice · TeamSpeak 网页客户端", description: "欢迎", canonicalUrl: "", socialImageUrl: "", siteName: "Voice", indexable: false },
      en: { title: "Voice · TeamSpeak Web Client", description: "Welcome", canonicalUrl: "", socialImageUrl: "", siteName: "Voice", indexable: false },
    },
  });
});

test("normalization preserves literal text and independently overrides localized copy", () => {
  const normalized = normalizeSeoSettings({
    ...empty, homeTitleZh: " 中文 ", homeDescriptionEn: " </title><script>&\"$&$' ",
    canonicalOrigin: "https://EXAMPLE.com:443/", socialImageUrl: "https://EXAMPLE.com/card.png?a=1&b=2", indexEnabled: true,
  });
  assert.equal(normalized.canonicalOrigin, "https://example.com");
  assert.equal(normalized.socialImageUrl, "https://example.com/card.png?a=1&b=2");
  const view = resolveSeoSettings(normalized, "Voice", { zh: "欢迎", en: "Welcome" });
  assert.equal(view.previews.zh.title, "中文");
  assert.equal(view.previews.zh.description, "欢迎");
  assert.equal(view.previews.en.title, "Voice · TeamSpeak Web Client");
  assert.equal(view.previews.en.description, "</title><script>&\"$&$'");
  assert.equal(view.previews.en.canonicalUrl, "https://example.com/");
  assert.equal(view.previews.zh.indexable, true);
});

test("reject invalid SEO settings and URL ambiguity", () => {
  const badUrls = ["javascript:alert(1)", "//example.com", "https://u:p@example.com", "https://example.com#",
    "https://example.com:0", "https://example.com:65536", "https:///example.com", "https://example.com\\a",
    "https://example.com/\r\n", "https://example.com/%0d", "https://example.com/%0A", "https://example.com/%xx",
    "https://", "https://example.com:", "https://.", "https://a..example.com", "https://-bad.example"] as const;
  for (const url of badUrls) {
    assert.throws(() => normalizeSeoSettings({ ...empty, canonicalOrigin: url }), url);
    assert.throws(() => normalizeSeoSettings({ ...empty, socialImageUrl: url }), url);
  }
  for (const url of ["https://example.com/a", "https://example.com/a/..", "https://example.com?", "https://example.com//"]) {
    assert.throws(() => normalizeSeoSettings({ ...empty, canonicalOrigin: url }), url);
  }
  for (const input of [null, [], {}, { ...empty, indexEnabled: undefined }, { ...empty, indexEnabled: "false" },
    { ...empty, indexEnabled: true }, { ...empty, homeTitleZh: 12 }, { ...empty, homeTitleZh: "😀".repeat(201) },
    { ...empty, homeDescriptionZh: "😀".repeat(1001) }, { ...empty, homeTitleEn: "abc\u0000def" },
    { ...empty, homeDescriptionEn: "Hello\nWorld" }, { ...empty, socialImageUrl: "https://example.com/" + "x".repeat(4096) }]) {
    assert.throws(() => normalizeSeoSettings(input));
  }
  assert.equal(normalizeSeoSettings({ ...empty, homeTitleEn: "😀".repeat(200) }).homeTitleEn, "😀".repeat(200));
});

test("a normalized URL stays within the persistence limit after percent encoding", () => {
  const image = "https://example.com/" + "图".repeat(600);
  assert.throws(() => normalizeSeoSettings({ ...empty, socialImageUrl: image }));
  const unicode = normalizeSeoSettings({ ...empty, socialImageUrl: "https://example.com/图.png" });
  assert.equal(unicode.socialImageUrl, "https://example.com/%E5%9B%BE.png");
  assert.deepEqual(parseStoredSeoSettings(JSON.stringify(unicode)), unicode);
});

test("missing and corrupt stored settings fail safely as an entire record", () => {
  for (const raw of [null, "invalid-json", "{}", JSON.stringify({ ...empty, indexEnabled: "false" }),
    JSON.stringify({ ...empty, homeTitleEn: "valid", indexEnabled: true }),
    JSON.stringify({ ...empty, indexEnabled: undefined })]) {
    assert.deepEqual(parseStoredSeoSettings(raw), empty);
  }
  assert.deepEqual(parseStoredSeoSettings(JSON.stringify(empty)), empty);
});
