import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import zlib from "node:zlib";
import { syncBuiltinESMExports } from "node:module";
import { encryptSecret, decryptSecret } from "../security/secret-crypto.js";
import { AdminService } from "../admin/admin-service.js";
import { DATABASE_SCHEMA_VERSION, WebSpeakDatabase } from "./database.js";

test("SEO metadata survives restart, legacy settings updates and database backup independently", t => {
  const directory = mkdtempSync(path.join(tmpdir(), "webspeak-seo-db-"));
  const filename = path.join(directory, "test.sqlite");
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const settings = {
    homeTitleZh: "测试", homeTitleEn: "Private audit fixture", homeDescriptionZh: "", homeDescriptionEn: "",
    canonicalOrigin: "https://voice.example.com", socialImageUrl: "", indexEnabled: true,
  };
  const database = new WebSpeakDatabase(filename);
  try {
    assert.equal(database.getSeoSettingsRaw(), null);
    const original = database.getSettings();
    database.updateSeoSettings(settings);
    assert.deepEqual(database.getSettings(), original);
    assert.equal(database.schemaVersion, 13);
    assert.deepEqual(JSON.parse(database.getMeta("seo_settings_v1")!), settings);
    assert.equal(database.recentAudit()[0]?.event, "SEO_SETTINGS_CHANGED");
    database.updateSettings({ ...original, siteName: "Changed via existing service" });
    assert.deepEqual(JSON.parse(database.getSeoSettingsRaw()!), settings);
    writeFileSync(path.join(directory, "backup.sqlite"), database.exportBackup());
  } finally { database.close(); }
  for (const name of ["test.sqlite", "backup.sqlite"]) {
    const reopened = new WebSpeakDatabase(path.join(directory, name));
    try {
      assert.equal(reopened.schemaVersion, 13);
      assert.equal(reopened.getSettings().siteName, "Changed via existing service");
      assert.deepEqual(JSON.parse(reopened.getSeoSettingsRaw()!), settings);
    } finally { reopened.close(); }
  }
  const legacy = new DatabaseSync(filename);
  try {
    const audit = legacy.prepare("SELECT details_json FROM audit_events WHERE event='SEO_SETTINGS_CHANGED'").get();
    assert.deepEqual(JSON.parse(String(audit?.details_json)), {});
    legacy.prepare("UPDATE settings SET site_name = ? WHERE id = 1").run("Legacy name");
    legacy.exec("CREATE TRIGGER reject_seo_audit BEFORE INSERT ON audit_events WHEN NEW.event = 'SEO_SETTINGS_CHANGED' BEGIN SELECT RAISE(ABORT, 'audit unavailable'); END;");
  } finally { legacy.close(); }
  const reopened = new WebSpeakDatabase(filename);
  try {
    assert.equal(reopened.getSettings().siteName, "Legacy name");
    assert.throws(() => reopened.updateSeoSettings({ ...settings, homeTitleEn: "Must roll back" }));
    assert.deepEqual(JSON.parse(reopened.getSeoSettingsRaw()!), settings);
  } finally { reopened.close(); }
});

test("voice overrides preserve schema 13 and survive an old binary updating ordinary settings", t => {
  const directory = mkdtempSync(path.join(tmpdir(), "webspeak-voice-rollback-"));
  const filename = path.join(directory, "webspeak.db");
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const database = new WebSpeakDatabase(filename);
  const encrypted = encryptSecret("turn-test-secret-value", Buffer.alloc(32, 7), "webspeak:voice-turn-rest-secret:v1");
  database.updateSettings({ ...database.getSettings(), voiceProfile: "adaptive", voiceTurnUrls: "turn:turn.example.com:3478",
    voiceTurnSecretEncrypted: encrypted, voiceTurnTtlSeconds: 3600, voiceOpusWs: true, voiceJitterMaxMs: 200,
    voiceDownlinkFrameMs: 40, voiceIngressMode: "cloudflare-tunnel", voiceAssumeCloudflare: true, voiceAutoRelayRetry: false });
  database.close();
  const legacy = new DatabaseSync(filename);
  try {
    const version = legacy.prepare("PRAGMA user_version").get() as { user_version: number };
    assert.equal(version.user_version, 13, "0.3.3 rejects any schema version above 13");
    assert.equal((legacy.prepare("PRAGMA table_info(settings)").all() as { name: string }[]).some(row => row.name.startsWith("voice_")), false);
    legacy.prepare("UPDATE settings SET site_name = ? WHERE id = 1").run("Updated by old binary");
  } finally { legacy.close(); }
  const reopened = new WebSpeakDatabase(filename);
  try {
    const settings = reopened.getSettings();
    assert.equal(settings.siteName, "Updated by old binary");
    assert.equal(settings.voiceProfile, "adaptive");
    assert.equal(settings.voiceTurnSecretEncrypted, encrypted);
    assert.equal(settings.voiceOpusWs, true);
    assert.equal(settings.voiceJitterMaxMs, 200);
    assert.equal(settings.voiceDownlinkFrameMs, 40);
    assert.equal(settings.voiceIngressMode, "cloudflare-tunnel");
    assert.equal(settings.voiceAssumeCloudflare, true);
    assert.equal(settings.voiceAutoRelayRetry, false);
    reopened.setMeta("voice_settings_v1", "invalid-json");
    assert.equal(reopened.getSettings().voiceProfile, null);
    reopened.setMeta("voice_settings_v1", JSON.stringify({ voiceAssumeCloudflare: true }));
    assert.equal(reopened.getSettings().voiceIngressMode, "cloudflare-tunnel");
    reopened.setMeta("voice_settings_v1", JSON.stringify({ voiceAssumeCloudflare: false }));
    assert.equal(reopened.getSettings().voiceIngressMode, "auto");
  } finally { reopened.close(); }
});

test("relay voice endpoint is stored by the current database migration", (context) => {
  const directory = mkdtempSync(path.join(tmpdir(), "webspeak-relay-db-"));
  const database = new WebSpeakDatabase(path.join(directory, "webspeak.sqlite"));
  context.after(() => {
    database.close();
    rmSync(directory, { recursive: true, force: true });
  });

  assert.equal(DATABASE_SCHEMA_VERSION, 13);
  assert.equal(database.schemaVersion, DATABASE_SCHEMA_VERSION);
  assert.equal(database.getTsAdminSettings().transport, "web");
  assert.equal(database.getTsAdminSettings().enabled, false);
  database.replaceRelayNodes([{
    id: "de-relay",
    name: "Germany relay",
    enabled: true,
    host: "relay.example.com",
    port: 39087,
    voiceEndpoint: "https://relay.example.com",
    tokenEncrypted: null,
  }]);
  assert.equal(database.listRelayNodes()[0]?.voiceEndpoint, "https://relay.example.com");
});

test("schema 11 migration preserves encrypted SSH credentials and does not silently switch transport", t => {
  const directory = mkdtempSync(path.join(tmpdir(), "webspeak-ts-admin-migration-"));
  const filename = path.join(directory, "test.sqlite"), master = Buffer.alloc(32, 9);
  const encrypted = encryptSecret("fixture-ssh-password", master, "webspeak:ts-admin-query-password:v1");
  const original = new WebSpeakDatabase(filename);
  original.close();
  const old = new DatabaseSync(filename);
  old.exec("ALTER TABLE ts_admin_settings DROP COLUMN transport; ALTER TABLE ts_admin_settings DROP COLUMN query_host; ALTER TABLE ts_admin_settings DROP COLUMN web_query_url; ALTER TABLE ts_admin_settings DROP COLUMN api_key_encrypted; ALTER TABLE ts_admin_settings DROP COLUMN server_id; DROP TABLE workspace_invites; PRAGMA user_version = 11;");
  old.prepare("UPDATE ts_admin_settings SET enabled=1, query_port=10222, username='query-owner', password_encrypted=?, host_key_fingerprint=?").run(encrypted, `SHA256:${"A".repeat(43)}`);
  old.close();
  const migrated = new WebSpeakDatabase(filename);
  t.after(() => { migrated.close(); rmSync(directory, { recursive: true, force: true }); });
  const settings = migrated.getTsAdminSettings();
  assert.equal(migrated.schemaVersion, 13);
  assert.equal(settings.transport, "ssh"); assert.equal(settings.enabled, true);
  assert.equal(settings.queryPort, 10222); assert.equal(settings.username, "query-owner");
  assert.equal(settings.passwordEncrypted, encrypted);
  assert.equal(decryptSecret(settings.passwordEncrypted, master, "webspeak:ts-admin-query-password:v1"), "fixture-ssh-password");
  assert.equal(settings.apiKeyEncrypted, null); assert.equal(settings.webQueryUrl, ""); assert.equal(settings.serverId, 0);
});

test("branding slots survive restart, overwrite and reset independently and reject corrupt records", t => {
  const directory = mkdtempSync(path.join(tmpdir(), "webspeak-branding-db-"));
  const filename = path.join(directory, "test.sqlite");
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC", "base64");
  const other = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNgYGAAAAAEAAH2FzhVAAAAAElFTkSuQmCC", "base64");
  const logger = { debug() {}, info() {}, warn() {}, error() {}, child() { return this; } };
  let database = new WebSpeakDatabase(filename);
  try {
    let service = new AdminService(database, Buffer.alloc(32, 3), logger, path.join(directory, "absent.json"));
    assert.equal(service.getBranding().logo.customized, false);
    const saved = service.updateBranding("logo", png);
    assert.equal(saved.logo.customized, true);
    service.updateBranding("favicon", other);
    assert.throws(() => service.updateBranding("logo", Buffer.from("invalid")));
    assert.deepEqual(service.getBrandingImage("logo")?.bytes, png);
    database.close();
    database = new WebSpeakDatabase(filename);
    service = new AdminService(database, Buffer.alloc(32, 3), logger, path.join(directory, "absent.json"));
    assert.deepEqual(service.getBrandingImage("logo")?.bytes, png);
    assert.deepEqual(service.getBrandingImage("favicon")?.bytes, other);
    assert.notEqual(service.updateBranding("logo", other).logo.url, saved.logo.url);
    service.resetBranding("logo");
    service.resetBranding("logo");
    assert.equal(service.getBrandingImage("logo"), null);
    assert.deepEqual(service.getBrandingImage("favicon")?.bytes, other);
    for (const raw of ["{bad", JSON.stringify({mime: "image/jpeg", base64: other.toString("base64")}), JSON.stringify({mime: "image/png", base64: "!!!!"}), JSON.stringify({url: "https://example.org/x"})]) {
      database.setMeta("site_branding_logo_v1", raw);
      assert.equal(service.getBranding().logo.url, "/webspeak-icon.jpg");
    }
    assert.equal(database.schemaVersion, 13);
    assert.equal(database.recentAudit()[0]?.event, "SITE_BRANDING_RESET");
    database.close();
    const sql = new DatabaseSync(filename);
    try {
      const rows = sql.prepare("SELECT key FROM metadata WHERE key LIKE 'site_branding_%' ORDER BY key").all();
      assert.deepEqual(rows.map(row => row.key), ["site_branding_favicon_v1", "site_branding_logo_v1"]);
      const audit = sql.prepare("SELECT details_json FROM audit_events WHERE event='SITE_BRANDING_UPDATED'").all();
      for (const row of audit) assert.ok(["logo", "favicon"].includes(JSON.parse(String(row.details_json)).slot));
      sql.exec("CREATE TRIGGER reject_branding_audit BEFORE INSERT ON audit_events WHEN NEW.event LIKE 'SITE_BRANDING_%' BEGIN SELECT RAISE(ABORT, 'audit unavailable'); END;");
    } finally { sql.close(); }
    database = new WebSpeakDatabase(filename);
    service = new AdminService(database, Buffer.alloc(32, 3), logger, path.join(directory, "absent.json"));
    assert.throws(() => service.updateBranding("favicon", png));
    assert.throws(() => service.resetBranding("favicon"));
    assert.deepEqual(service.getBrandingImage("favicon")?.bytes, other);
  } finally { database.close(); }
});

test("branding reads cache only each current validated record and keep metadata authoritative", t => {
  const directory = mkdtempSync(path.join(tmpdir(), "webspeak-branding-cache-"));
  const database = new WebSpeakDatabase(path.join(directory, "test.sqlite"));
  t.after(() => { database.close(); rmSync(directory, { recursive: true, force: true }); });
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC", "base64");
  const other = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNgYGAAAAAEAAH2FzhVAAAAAElFTkSuQmCC", "base64");
  const logger = { debug() {}, info() {}, warn() {}, error() {}, child() { return this; } };
  const createService = () => new AdminService(database, Buffer.alloc(32, 3), logger, path.join(directory, "absent.json"));
  const service = createService();
  const record = (bytes: Buffer, mime = "image/png") => JSON.stringify({ mime, base64: bytes.toString("base64") });
  database.setMeta("site_branding_logo_v1", record(png));
  database.setMeta("site_branding_favicon_v1", record(other));

  // The real inflate still runs; count it to distinguish successful reads
  // that reuse validation from reads that decompress the entire image again.
  const inflate = t.mock.method(zlib, "inflateSync");
  syncBuiltinESMExports();
  try {
    const original = service.getBranding();
    assert.equal(inflate.mock.callCount(), 2);
    for (let i = 0; i < 5; i++) {
      assert.deepEqual(service.getBranding(), original);
      assert.deepEqual(service.getBrandingImage("logo")?.bytes, png);
      assert.deepEqual(service.getBrandingImage("favicon")?.bytes, other);
    }
    assert.equal(inflate.mock.callCount(), 2);

    // Returned responses must not expose mutable cached objects.
    const response = service.getBranding();
    response.logo.url = "/unexpected";
    service.getBrandingImage("logo")!.bytes.fill(0);
    assert.deepEqual(service.getBranding(), original);
    assert.deepEqual(service.getBrandingImage("logo")?.bytes, png);
    assert.equal(inflate.mock.callCount(), 2);

    const independent = createService();
    assert.deepEqual(independent.getBranding(), original);
    assert.equal(inflate.mock.callCount(), 4);

    // Another database writer can overwrite records outside AdminService.
    database.setMeta("site_branding_logo_v1", record(other));
    const changed = service.getBranding();
    assert.notEqual(changed.logo.url, original.logo.url);
    assert.deepEqual(changed.favicon, original.favicon);
    assert.deepEqual(service.getBrandingImage("logo")?.bytes, other);
    assert.equal(inflate.mock.callCount(), 5);

    database.setMeta("site_branding_logo_v1", record(other, "image/jpeg"));
    assert.equal(service.getBranding().logo.customized, false);
    assert.equal(service.getBrandingImage("logo"), null);
    assert.equal(inflate.mock.callCount(), 6);
    assert.equal(service.getBranding().logo.customized, false);
    assert.equal(inflate.mock.callCount(), 6);

    // Restoring the previous bytes is a new record, not a historical hit.
    database.setMeta("site_branding_logo_v1", record(png));
    assert.deepEqual(service.getBranding(), original);
    assert.equal(inflate.mock.callCount(), 7);
    assert.equal(service.resetBranding("logo").logo.customized, false);
    assert.equal(service.getBrandingImage("logo"), null);
    assert.equal(inflate.mock.callCount(), 7);

    const uploaded = Buffer.from(png);
    assert.deepEqual(service.updateBranding("logo", uploaded), original);
    uploaded.fill(0);
    assert.deepEqual(service.getBrandingImage("logo")?.bytes, png);
    assert.equal(inflate.mock.callCount(), 8);
    assert.deepEqual(service.getBranding(), original);
    assert.equal(inflate.mock.callCount(), 8);
    database.setMeta("site_branding_logo_v1", "x".repeat(3_000_000));
    assert.equal(service.getBranding().logo.customized, false);
    assert.equal(service.getBrandingImage("logo"), null);
    assert.equal(inflate.mock.callCount(), 8);
    assert.deepEqual(service.getBranding().favicon, original.favicon);
  } finally {
    t.mock.restoreAll();
    syncBuiltinESMExports();
  }
});
