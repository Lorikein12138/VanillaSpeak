import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, rm, mkdir, copyFile, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createServer } from "node:net";
import { createWebServer } from "./server.js";
import { AdminService } from "../admin/admin-service.js";
import { WebSpeakDatabase } from "../persistence/database.js";
import { JoinTicketStore } from "./join-ticket.js";

const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC", "base64");
const other = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNgYGAAAAAEAAH2FzhVAAAAAElFTkSuQmCC", "base64");
const defaults = { logo: { url: "/webspeak-icon.jpg", customized: false }, favicon: { url: "/webspeak-icon.jpg", customized: false } };

test("branding HTTP resources enforce admin guards, publish current bytes and render current favicon", async t => {
  const directory = await mkdtemp(path.join(tmpdir(), "webspeak-branding-http-"));
  const staticDir = path.join(directory, ".dot-fixture", "web");
  await mkdir(staticDir, { recursive: true });
  await copyFile("web/index.html", path.join(staticDir, "index.html"));
  await copyFile("web/public/webspeak-icon.jpg", path.join(staticDir, "webspeak-icon.jpg"));
  const database = new WebSpeakDatabase(path.join(directory, "db"));
  const logger = { debug() {}, info() {}, warn() {}, error() {}, child() { return this; } };
  const service = new AdminService(database, Buffer.alloc(32, 3), logger, path.join(directory, "absent.json"));
  await service.initialize();
  const reservation = createServer();
  await new Promise<void>(resolve => reservation.listen(0, "127.0.0.1", resolve));
  const address = reservation.address();
  assert.ok(address && typeof address !== "string");
  const port = address.port;
  await new Promise<void>(resolve => reservation.close(() => resolve()));
  const gateway = createWebServer({ port, logger, adminService: service, staticDir, voiceBridgeOptions: { joinTickets: new JoinTicketStore() } });
  await gateway.start();
  t.after(async () => { await gateway.stop(); database.close(); await rm(directory, { recursive: true, force: true }); });
  const origin = "http://127.0.0.1:" + port;
  const request = (route: string, init?: RequestInit) => fetch(origin + route, { redirect: "manual", ...init });
  let cookie = "", csrf = "";
  const auth = (route: string, body: unknown) => request("/api/admin" + route, { method: "POST",
    headers: { origin, cookie, "x-csrf-token": csrf, "content-type": "application/json" }, body: JSON.stringify(body) });
  const login = async (password: string) => {
    const response = await auth("/login", {username: "admin", password});
    assert.equal(response.status, 200);
    cookie = response.headers.get("set-cookie")!.split(";")[0]!;
    csrf = (await response.json() as {csrfToken: string}).csrfToken;
  };
  const mutate = (method: "PUT" | "DELETE", slot: string, body = png, headers: Record<string, string> = {}) =>
    request("/api/admin/branding/" + slot, { method, headers: { origin, cookie, "x-csrf-token": csrf,
      "content-type": method === "PUT" ? "application/octet-stream" : "application/json", ...headers },
      body: method === "PUT" ? new Uint8Array(body) : "{}" });
  async function error(response: Response, status: number, code: string) {
    assert.equal(response.status, status);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.deepEqual(await response.json(), {ok: false, code});
  }
  const getAdmin = () => request("/api/admin/branding", {headers: {cookie}});
  const getPublic = () => request("/api/site-branding");
  assert.deepEqual(await (await getPublic()).json(), defaults);
  const defaultImage = await request("/webspeak-icon.jpg");
  const jpeg = await readFile("web/public/webspeak-icon.jpg");
  assert.equal(defaultImage.status, 200);
  assert.equal(defaultImage.headers.get("content-type"), "image/jpeg");
  assert.equal(defaultImage.headers.get("cache-control"), "no-store");
  assert.deepEqual(Buffer.from(await defaultImage.arrayBuffer()), jpeg);
  const initialHtml = await (await request("/")).text();
  assert.equal(initialHtml.match(/rel="icon"/g)?.length, 1);
  assert.ok(initialHtml.includes('rel="icon" href="/webspeak-icon.jpg"'));
  assert.ok(initialHtml.includes('rel="apple-touch-icon" href="/webspeak-icon.jpg"'));
  const initialConfig = await (await request("/api/public-config")).json();
  for (const endpoint of ["/brand/logo", "/brand/favicon", "/favicon.ico"]) {
    const response = await request(endpoint);
    assert.equal(response.status, 302);
    assert.equal(response.headers.get("location"), "/webspeak-icon.jpg");
  }
  await error(await getAdmin(), 401, "AUTH_REQUIRED");
  for (const method of ["PUT", "DELETE"] as const) await error(await mutate(method, "logo"), 401, "AUTH_REQUIRED");
  await login("admin");
  await error(await getAdmin(), 403, "PASSWORD_CHANGE_REQUIRED");
  for (const method of ["PUT", "DELETE"] as const) await error(await mutate(method, "favicon"), 403, "PASSWORD_CHANGE_REQUIRED");
  assert.equal((await auth("/change-password", {newPassword: "branding-password"})).status, 200);
  await login("branding-password");
  assert.deepEqual(await (await getAdmin()).json(), defaults);
  for (const method of ["PUT", "DELETE"] as const) {
    await error(await mutate(method, "logo", png, {origin: "https://wrong.example"}), 403, "ORIGIN_REJECTED");
    await error(await mutate(method, "logo", png, {"x-csrf-token": "wrong"}), 403, "CSRF_REJECTED");
    await error(await mutate(method, "unknown"), 400, "INVALID_BRANDING_SLOT");
  }
  await error(await mutate("PUT", "logo", png, {"content-type": "image/png"}), 415, "BINARY_REQUIRED");
  await error(await mutate("PUT", "logo", Buffer.alloc(2_097_153)), 413, "BRANDING_IMAGE_TOO_LARGE");
  const saved = await mutate("PUT", "logo");
  assert.equal(saved.status, 200);
  const view = await saved.json() as any;
  assert.match(view.logo.url, /^\/brand\/logo\?v=[0-9a-f]{64}$/);
  assert.equal(view.logo.customized, true);
  assert.deepEqual(view.favicon, defaults.favicon);
  const favicon = await (await mutate("PUT", "favicon", other)).json() as any;
  const publicRes = await getPublic();
  assert.equal(publicRes.headers.get("cache-control"), "no-store");
  assert.deepEqual(await publicRes.json(), favicon);
  for (const [url, bytes] of [[view.logo.url, png], [favicon.favicon.url, other]] as const) {
    const image = await request(url);
    assert.equal(image.status, 200);
    assert.equal(image.headers.get("content-type"), "image/png");
    assert.equal(image.headers.get("cache-control"), "no-store");
    assert.equal(image.headers.get("x-content-type-options"), "nosniff");
    assert.equal(image.headers.get("content-security-policy"), "default-src 'none'; sandbox");
    assert.deepEqual(Buffer.from(await image.arrayBuffer()), bytes);
    const head = await request(url, {method: "HEAD"});
    assert.equal(head.status, 200);
    assert.equal(head.headers.get("content-type"), "image/png");
    assert.equal(await head.text(), "");
  }
  assert.equal((await request("/favicon.ico")).headers.get("location"), favicon.favicon.url);
  for (const route of ["/", "/join", "/admin/branding"]) {
    const page = await request(route);
    assert.equal(page.status, 200);
    const html = await page.text();
    assert.equal(html.match(/rel="icon"/g)?.length, 1);
    assert.equal(html.match(/rel="apple-touch-icon"/g)?.length, 1);
    assert.ok(html.includes('rel="icon" href="' + favicon.favicon.url + '"'));
    assert.ok(html.includes('rel="apple-touch-icon" href="' + favicon.favicon.url + '"'));
    assert.equal(page.headers.get("x-robots-tag"), "noindex, nofollow");
  }
  await error(await mutate("PUT", "logo", Buffer.from("<svg/>")), 400, "INVALID_BRANDING_IMAGE");
  assert.deepEqual(Buffer.from(await (await request(view.logo.url)).arrayBuffer()), png);
  const jpgSaved = await mutate("PUT", "logo", jpeg);
  assert.equal(jpgSaved.status, 200);
  const jpgView = await jpgSaved.json() as any;
  const jpgResponse = await request(jpgView.logo.url);
  assert.equal(jpgResponse.headers.get("content-type"), "image/jpeg");
  assert.deepEqual(Buffer.from(await jpgResponse.arrayBuffer()), jpeg);
  assert.deepEqual(await (await request("/api/public-config")).json(), initialConfig);
  const replaced = await (await mutate("PUT", "logo", other)).json() as any;
  assert.notEqual(replaced.logo.url, view.logo.url);
  assert.deepEqual(Buffer.from(await (await request(view.logo.url)).arrayBuffer()), other);
  assert.deepEqual((await (await mutate("DELETE", "logo")).json() as any).logo, defaults.logo);
  assert.deepEqual(await (await mutate("DELETE", "favicon")).json(), defaults);
});
