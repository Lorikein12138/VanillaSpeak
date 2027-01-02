import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { mkdtemp, rm, mkdir, copyFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createServer } from "node:net";
import { SkinRegistry } from "../admin/skin-registry.js";
import { createWebServer } from "./server.js";
import { AdminService } from "../admin/admin-service.js";
import { WebSpeakDatabase } from "../persistence/database.js";
import { JoinTicketStore } from "./join-ticket.js";
import type { Logger } from "../logger.js";

const logger: Logger = { debug() {}, info() {}, warn() {}, error() {}, child() { return this; } };
const noindex = "noindex, nofollow";
const empty = { homeTitleZh: "", homeTitleEn: "", homeDescriptionZh: "", homeDescriptionEn: "",
  canonicalOrigin: "", socialImageUrl: "", indexEnabled: false };
const configured = { ...empty, homeTitleZh: "中文标题", homeTitleEn: "English title",
  homeDescriptionZh: "中文描述", homeDescriptionEn: 'Literal </title><script>alert(1)</script> "& $& $\'',
  canonicalOrigin: "https://voice.example.com", indexEnabled: true };

async function fixture(t: TestContext) {
  const directory = await mkdtemp(path.join(tmpdir(), "webspeak-seo-http-"));
  const staticDir = path.join(directory, "web");
  await mkdir(path.join(staticDir, "assets"), { recursive: true });
  await copyFile("web/index.html", path.join(staticDir, "index.html"));
  await mkdir(path.join(staticDir, "lite/plain"), { recursive: true });
  await writeFile(path.join(staticDir, "lite/index.html"), "compat");
  await writeFile(path.join(staticDir, "lite/plain/index.html"), "plain");
  await writeFile(path.join(staticDir, "assets", "app.js"), "console.log('fixture')");
  await writeFile(path.join(staticDir, "assets", "app.css"), "body{color:red}");
  await copyFile("web/public/webspeak-icon.jpg", path.join(staticDir, "webspeak-icon.jpg"));
  const database = new WebSpeakDatabase(path.join(directory, "webspeak.db"));
  const service = new AdminService(database, Buffer.alloc(32, 3), logger, path.join(directory, "absent.json"));
  await service.initialize();
  database.updateSettings({ ...database.getSettings(), siteName: "Test voice", welcomeText: "测试欢迎",
    welcomeTextEn: "Test welcome", tsHost: "private-target.example", tsPasswordEncrypted: "private-secret" });
  const reservation = createServer();
  await new Promise<void>(resolve => reservation.listen(0, "127.0.0.1", resolve));
  const address = reservation.address();
  assert.ok(address && typeof address !== "string");
  const port = address.port;
  await new Promise<void>(resolve => reservation.close(() => resolve()));
  const skinRegistry = new SkinRegistry(path.join(directory, "skins"));
  const gateway = createWebServer({ skinRegistry, port, logger, adminService: service, staticDir,
    voiceBridgeOptions: { joinTickets: new JoinTicketStore() } });
  await gateway.start();
  t.after(async () => { await gateway.stop(); database.close(); await rm(directory, { recursive: true, force: true }); });
  const origin = `http://127.0.0.1:${port}`;
  const request = (route: string, init?: RequestInit) => fetch(origin + route, { redirect: "manual", ...init });
  const admin = (route: string, body?: unknown, cookie = "", csrf = "", requestOrigin = origin, method = "POST") =>
    request("/api/admin" + route, { method, headers: { origin: requestOrigin, cookie, "x-csrf-token": csrf,
      "content-type": "application/json" }, body: JSON.stringify(body) });
  async function login(password: string) {
    const res = await admin("/login", { username: "admin", password });
    assert.equal(res.status, 200);
    return { cookie: res.headers.get("set-cookie")!.split(";", 1)[0]!, csrf: (await res.json() as {csrfToken: string}).csrfToken };
  }
  async function authorize() {
    const first = await login("admin");
    assert.equal((await admin("/change-password", { newPassword: "seo-fixture-password" }, first.cookie, first.csrf)).status, 200);
    return login("seo-fixture-password");
  }
  return { database, service, skinRegistry, request, admin, login, authorize, origin };
}

test("SEO API enforces real admin, bootstrap, same-origin and CSRF guards", async t => {
  const f = await fixture(t);
  const get = (cookie = "") => f.request("/api/admin/seo", { headers: { cookie } });
  const put = (body: unknown, cookie = "", csrf = "", origin = f.origin) => f.admin("/seo", body, cookie, csrf, origin, "PUT");
  async function error(response: Response, status: number, code: string) {
    assert.equal(response.status, status);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.deepEqual(await response.json(), { ok: false, code });
  }
  await error(await get(), 401, "AUTH_REQUIRED");
  await error(await put(configured), 401, "AUTH_REQUIRED");
  const first = await f.login("admin");
  await error(await get(first.cookie), 403, "PASSWORD_CHANGE_REQUIRED");
  await error(await put(configured, first.cookie, first.csrf), 403, "PASSWORD_CHANGE_REQUIRED");
  assert.equal((await f.admin("/change-password", { newPassword: "seo-fixture-password" }, first.cookie, first.csrf)).status, 200);
  const { cookie, csrf } = await f.login("seo-fixture-password");
  const defaults = await get(cookie);
  assert.equal(defaults.status, 200);
  assert.deepEqual((await defaults.json() as any).settings, empty);
  await error(await put(configured, cookie, csrf, "https://wrong.example"), 403, "ORIGIN_REJECTED");
  await error(await put(configured, cookie), 403, "CSRF_REJECTED");
  await error(await put(configured, cookie, "incorrect"), 403, "CSRF_REJECTED");
  const saved = await put(configured, cookie, csrf);
  assert.equal(saved.status, 200);
  const view = await saved.json() as any;
  assert.equal(view.ok, true);
  assert.deepEqual(view.settings, configured);
  assert.equal(view.previews.en.canonicalUrl, "https://voice.example.com/");
  assert.equal(view.previews.zh.title, "中文标题");
  assert.deepEqual(await (await get(cookie)).json(), { settings: view.settings, previews: view.previews });
  await error(await put({ ...configured, canonicalOrigin: "https://voice.example.com/?" }, cookie, csrf), 400, "INVALID_SEO_SETTINGS");
  assert.deepEqual((await (await get(cookie)).json() as any).settings, configured);
});

test("native HTTP homepage metadata follows saved bilingual configuration immediately", async t => {
  const f = await fixture(t);
  const initial = await f.request("/");
  assert.equal(initial.status, 200);
  assert.equal(initial.headers.get("x-robots-tag"), noindex);
  assert.equal(initial.headers.get("cache-control"), "no-store");
  assert.match(initial.headers.get("vary") ?? "", /Accept-Language/i);
  const initialHtml = await initial.text();
  assert.match(initialHtml, /<title>Test voice · TeamSpeak Web Client<\/title>/);
  assert.match(initialHtml, /name="description" content="Test welcome"/);
  assert.doesNotMatch(initialHtml, /rel="canonical"/);
  const zh = await (await f.request("/", { headers: { "accept-language": "zh-CN" } })).text();
  assert.match(zh, /<title>Test voice · TeamSpeak 网页客户端<\/title>/);
  assert.match(zh, /name="description" content="测试欢迎"/);
  const { cookie, csrf } = await f.authorize();
  assert.equal((await f.admin("/seo", configured, cookie, csrf, f.origin, "PUT")).status, 200);
  for (const [language, lang, title, locale] of [
    ["en-US", "en", "English title", "en_US"], ["zh-CN, en;q=0.8", "zh-CN", "中文标题", "zh_CN"],
    ["en;q=0.2, zh;q=0.8", "zh-CN", "中文标题", "zh_CN"], ["zh;q=0, en;q=1", "en", "English title", "en_US"],
    ["de;q=0.9, zh;q=0.1", "en", "English title", "en_US"],
  ]) {
    const headers = { "accept-language": language, host: "spoof.example", "x-forwarded-host": "forwarded.example", forwarded: "host=evil.example" };
    const res = await f.request("/", { headers });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("x-robots-tag"), "index, follow");
    assert.equal(res.headers.get("cache-control"), "no-store");
    const html = await res.text();
    assert.ok(html.includes(`<html lang="${lang}">`));
    assert.ok(html.includes(`<title>${title}</title>`));
    assert.match(html, /name="robots" content="index, follow"/);
    assert.match(html, /rel="canonical" href="https:\/\/voice.example.com\/"/);
    assert.ok(html.includes(`property="og:locale" content="${locale}"`));
    assert.match(html, /property="og:site_name" content="Test voice"/);
    assert.match(html, /property="og:type" content="website"/);
    assert.match(html, /property="og:url" content="https:\/\/voice.example.com\/"/);
    assert.ok(html.includes(`property="og:title" content="${title}"`));
    assert.ok(html.includes(`name="twitter:title" content="${title}"`));
    assert.match(html, /name="twitter:card" content="summary"/);
    assert.doesNotMatch(html, /og:image|twitter:image|private-target|private-secret|spoof.example|forwarded.example|evil.example/);
    assert.equal(html.match(/<title>/g)?.length, 1);
    assert.equal(html.match(/name="description"/g)?.length, 1);
    assert.match(html, /data-vanillaspeak-seo="home"/);
    assert.match(html, /<div id="app"><\/div>/);
    if (lang === "en") {
      assert.match(html, /Literal &lt;\/title&gt;&lt;script&gt;alert\(1\)&lt;\/script&gt; &quot;&amp; \$&amp; \$(?:&#39;|&#x27;|&apos;)/);
      assert.doesNotMatch(html, /<script>alert\(1\)<\/script>/);
    }
    const head = await f.request("/", { method: "HEAD", headers });
    assert.equal(head.status, res.status);
    for (const name of ["x-robots-tag", "cache-control", "vary", "content-type"]) assert.equal(head.headers.get(name), res.headers.get(name));
    assert.equal(await head.text(), "");
  }
  const imageSettings = { ...configured, socialImageUrl: "https://voice.example.com/card.png?a=1&b=2", indexEnabled: false };
  assert.equal((await f.admin("/seo", imageSettings, cookie, csrf, f.origin, "PUT")).status, 200);
  const disabled = await f.request("/");
  assert.equal(disabled.headers.get("x-robots-tag"), noindex);
  assert.match(await disabled.text(), /property="og:image" content="https:\/\/voice.example.com\/card.png\?a=1&amp;b=2"/);
});

test("skin paint hints follow the instance default only on the public client", async t => {
  const { skinRegistry, request } = await fixture(t);
  await skinRegistry.setDefaultSkin("official.modern-dark");
  for (const path of ["/", "/join?server=example.com"]) {
    const response = await request(path);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.match(await response.text(), /name="webspeak-default-skin" content="official.modern-dark"/);
  }
  for (const path of ["/admin", "/demo"]) {
    assert.doesNotMatch(await (await request(path)).text(), /official\.modern-dark/);
  }
  skinRegistry.getDefaultSkinId = async () => { throw new Error("directory unavailable"); };
  assert.equal((await request("/")).status, 200);
});

test("Lite shells keep join queries, isolate only the plain client and bypass the SPA skin hint", async t => {
  const { request } = await fixture(t);
  for (const [entry, shell] of [["/lite", "compat"], ["/lite/plain", "plain"]] as const) {
    for (const suffix of ["", "/", "/index.html?channel=Lobby"]) {
      const response = await request(entry + suffix);
      assert.equal(response.status, 200);
      assert.equal(await response.text(), shell);
      assert.equal(response.headers.get("x-robots-tag"), noindex);
      assert.equal(response.headers.get("cache-control"), shell === "plain" ? "no-cache" : "no-store");
      assert.equal(response.headers.get("cross-origin-opener-policy"), shell === "plain" ? "same-origin" : null);
      assert.equal(response.headers.get("cross-origin-embedder-policy"), shell === "plain" ? "require-corp" : null);
    }
  }
  for (const route of ["/", "/join", "/admin", "/assets/app.js", "/api/health", "/lite/unknown", "/lite/plain/extra/index.html"]) {
    const response = await request(route);
    if (route.startsWith("/lite/")) assert.equal(response.status, 404);
    assert.equal(response.headers.get("cross-origin-opener-policy"), null);
    assert.equal(response.headers.get("cross-origin-embedder-policy"), null);
  }
});

test("private and unknown routes suppress homepage SEO without disrupting resources or API", async t => {
  const f = await fixture(t);
  f.database.setMeta("seo_settings_v1", JSON.stringify(configured));
  const knownPages = ["/join", "/demo", "/admin", "/admin/login", "/admin/change-password", "/admin/server",
    "/admin/operations", "/admin/skins", "/admin/sounds", "/admin/plugins", "/admin/ts-admin", "/admin/seo", "/admin/branding"];
  for (const route of ["/?invite=private-token&lang=en", "/?anything=1", ...knownPages]) {
    const res = await f.request(route);
    assert.equal(res.status, 200, route);
    assert.equal(res.headers.get("x-robots-tag"), noindex);
    const body = await res.text();
    assert.match(body, /name="robots" content="noindex, nofollow"/);
    assert.doesNotMatch(body, /name="description"|rel="canonical"|property="og:|name="twitter:|private-token|English title|中文标题/);
    assert.match(body, /<div id="app"><\/div>/);
  }
  for (const route of ["/unknown", "/admin/unknown", "/admin/unknown/", "/assets/missing.js", "/api/missing", "/ws",
    "/%69ndex.html", "/robots.txt/", "/sitemap.xml/"]) {
    const res = await f.request(route);
    assert.equal(res.status, 404, route);
    assert.equal(res.headers.get("x-robots-tag"), noindex);
    assert.doesNotMatch(await res.text(), /<div id="app">|rel="canonical"/);
  }
  for (const [route, target] of [["/index.html?invite=private-token", "/?invite=private-token"], ...knownPages.map(page => [page + "/?foo=bar", page + "?foo=bar"])]) {
    const res = await f.request(route);
    assert.equal(res.status, 308, route);
    assert.equal(res.headers.get("location"), target);
    assert.equal(res.headers.get("x-robots-tag"), noindex);
  }
  for (const route of ["/assets/app.js", "/assets/app.css", "/webspeak-icon.jpg", "/health", "/api/health", "/api/public-config"]) {
    const res = await f.request(route);
    assert.equal(res.status, 200, route);
    assert.equal(res.headers.get("x-robots-tag"), noindex);
    assert.doesNotMatch(await res.text(), /<div id="app">/);
  }
  const head = await f.request("/admin/unknown", { method: "HEAD" });
  assert.equal(head.status, 404);
  assert.equal(head.headers.get("x-robots-tag"), noindex);
  assert.equal(await head.text(), "");
});

test("robots and sitemap use only saved origin and fail closed on corruption or database read failure", async t => {
  const f = await fixture(t);
  async function protocols(indexable: boolean) {
    const headers = { host: "evil.example", "x-forwarded-host": "evil.example" };
    const robots = await f.request("/robots.txt", { headers });
    const sitemap = await f.request("/sitemap.xml", { headers });
    const robotsText = await robots.text(), xml = await sitemap.text();
    for (const [route, res, mime] of [["/robots.txt", robots, /text\/plain/], ["/sitemap.xml", sitemap, /(?:application|text)\/xml/]] as const) {
      assert.equal(res.status, 200);
      assert.match(res.headers.get("content-type") ?? "", mime);
      assert.equal(res.headers.get("cache-control"), "no-store");
      const head = await f.request(route, { method: "HEAD", headers });
      assert.equal(head.status, 200);
      assert.equal(head.headers.get("cache-control"), res.headers.get("cache-control"));
      assert.equal(head.headers.get("content-type"), res.headers.get("content-type"));
      assert.equal(await head.text(), "");
    }
    assert.match(xml, /xmlns="http:\/\/www.sitemaps.org\/schemas\/sitemap\/0.9"/);
    assert.doesNotMatch(robotsText + xml, /evil.example/);
    if (indexable) {
      assert.match(robotsText, /^Allow: \/\$$/m);
      assert.match(robotsText, /^Allow: \/assets\/$/m);
      assert.match(robotsText, /^Allow: \/brand\/$/m);
      assert.match(robotsText, /^Allow: \/webspeak-icon\.jpg\$$/m);
      assert.match(robotsText, /^Disallow: \/$/m);
      assert.match(robotsText, /Sitemap: https:\/\/voice.example.com\/sitemap.xml/);
      assert.equal(xml.match(/<loc>/g)?.length, 1);
      assert.match(xml, /<loc>https:\/\/voice.example.com\/<\/loc>/);
    } else {
      assert.equal(robotsText, "User-agent: *\nDisallow: /\n");
      assert.doesNotMatch(xml, /<loc>/);
    }
  }
  await protocols(false);
  f.database.setMeta("seo_settings_v1", JSON.stringify(configured));
  await protocols(true);
  f.database.setMeta("seo_settings_v1", "{bad");
  await protocols(false);
  assert.equal((await f.request("/")).headers.get("x-robots-tag"), noindex);
  const { cookie } = await f.authorize();
  f.database.setMeta("seo_settings_v1", JSON.stringify(configured));
  t.mock.method(f.database, "getMeta", (key: string) => { if (key === "seo_settings_v1") throw new Error("fixture read failed"); return null; });
  await protocols(false);
  assert.equal((await f.request("/")).headers.get("x-robots-tag"), noindex);
  const admin = await f.request("/api/admin/seo", { headers: { cookie } });
  assert.equal(admin.status, 500);
  assert.deepEqual(await admin.json(), { ok: false, code: "INTERNAL_ERROR" });
});
