import { createApp } from "vue";
import { createPinia } from "pinia";
import { createRouter, createWebHistory } from "vue-router";
import { bootstrapPlatform } from "./platform/bootstrap.js";
import App from "./App.vue";
import bundledSkins from "virtual:webspeak-skins";
import { registerBundledSkins } from "./services/skin-preload.js";
import "./styles/design-tokens.css";
import "./styles/official-ui.css";
import "./styles/admin-official.css";
import "./services/theme.js";
import "./styles/appearance.css";
import { getSavedLanguage } from "./services/preference-storage.js";
import { appearanceCopy } from "./i18n/appearance.js";
import { refreshSiteBranding } from "./services/site-branding.js";
import { createSeoHead } from "./services/seo-head.js";
import { PRODUCT_NAME } from "../../src/shared/product.js";

const BASELINE_WIDTH = 1920;
const BASELINE_HEIGHT = 1080;
const MAX_UI_SCALE = 1.5;

function applyUiScale(): void {
  // Keep the current 1080p layout as the reference. Only enlarge the UI when
  // both viewport dimensions provide more space; smaller windows keep the
  // existing responsive rules instead of shrinking text until it becomes hard
  // to read.
  const scale = Math.min(
    MAX_UI_SCALE,
    Math.max(1, Math.min(window.innerWidth / BASELINE_WIDTH, window.innerHeight / BASELINE_HEIGHT)),
  );
  document.documentElement.style.setProperty("--ui-scale", scale.toFixed(4));
}

applyUiScale();
window.addEventListener("resize", applyUiScale, { passive: true });

const WebClient = () => import("./views/WebClient.vue");
const routes = [
  { path: "/", name: "webclient", component: WebClient },
  { path: "/join", name: "join", component: WebClient },
  { path: "/demo", name: "demo", component: () => import("./views/DemoView.vue") },
  { path: "/admin/:pathMatch(.*)*", name: "admin", component: () => import("./views/AdminView.vue") },
];

const router = createRouter({
  history: createWebHistory(),
  routes,
});
// Route chunks keep their CSS after navigation. Gate document-level layout so
// visiting the admin console cannot constrain scrolling on the public pages.
const applySeoHead = createSeoHead(document);
router.afterEach((to, _from, failure) => {
  if (failure) return;
  void refreshSiteBranding();
  const language = getSavedLanguage() ?? "zh";
  const administration = { zh: "管理控制台", en: "Admin console", de: "Verwaltung", ru: "Управление", ja: "管理コンソール" };
  const demo = { zh: "演示", en: "Demo", de: "Demo", ru: "Демо", ja: "デモ" };
  const title = to.name === "admin" ? administration[language] : to.name === "demo" ? demo[language] : appearanceCopy(language).joinTitle;
  document.documentElement.lang = language === "zh" ? "zh-CN" : language;
  applySeoHead(to, title + " · " + PRODUCT_NAME);
  document.documentElement.dataset.wsRoute = to.name === "admin" ? "admin" : to.name === "demo" ? "demo" : "webclient";
});

void bootstrapPlatform(mountApp);

function mountApp(): void {
  const route = router.resolve(location.pathname).name;
  registerBundledSkins(bundledSkins, route === "webclient" || route === "join");
  const app = createApp(App);
  app.use(createPinia());
  app.use(router);
  app.mount("#app");
  window.addEventListener("focus", () => { void refreshSiteBranding(); });
}
