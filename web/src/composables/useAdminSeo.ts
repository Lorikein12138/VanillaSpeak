import { onScopeDispose, reactive, ref } from "vue";
import { defaultSeoSettings, type SeoSettingsView } from "../../../src/shared/seo.js";
import type { AdminTranslationKey } from "../i18n/admin.js";
import { isAdminRequestCancelled, type AdminApi, type AdminApiError } from "../services/admin-api.js";
import { createAdminRequests } from "../services/admin-requests.js";

interface Options {
  api: AdminApi;
  tr(key: AdminTranslationKey): string;
  errorText(code?: string): string;
}

export function useAdminSeo({ api, tr, errorText }: Options) {
  const requests = createAdminRequests();
  const form = reactive(defaultSeoSettings());
  const saved = ref<SeoSettingsView | null>(null);
  const loading = ref(false);
  const saving = ref(false);
  const errorMessage = ref("");
  const notice = ref("");

  function cancelRequests() {
    requests.reset();
    loading.value = false;
    saving.value = false;
  }

  function reset() {
    cancelRequests();
    Object.assign(form, defaultSeoSettings());
    saved.value = null;
    errorMessage.value = "";
    notice.value = "";
  }

  onScopeDispose(cancelRequests);

  function apply(view: SeoSettingsView) {
    saved.value = { settings: view.settings, previews: view.previews };
    Object.assign(form, view.settings);
  }

  async function load() {
    if (saving.value) return;
    reset();
    const request = requests.begin("load");
    loading.value = true;
    try {
      const view = await api.seoSettings(request.signal);
      if (request.isCurrent()) apply(view);
    } catch (error) {
      if (request.isCurrent() && !isAdminRequestCancelled(error)) errorMessage.value = errorText((error as AdminApiError).code);
    } finally {
      if (request.isCurrent()) loading.value = false;
      request.finish();
    }
  }

  async function save() {
    if (!saved.value || loading.value || saving.value) return;
    const request = requests.begin("save");
    saving.value = true;
    errorMessage.value = "";
    notice.value = "";
    try {
      const view = await api.saveSeoSettings({
        ...form,
        homeDescriptionZh: form.homeDescriptionZh.replace(/\r\n|\r|\n/g, " "),
        homeDescriptionEn: form.homeDescriptionEn.replace(/\r\n|\r|\n/g, " "),
      }, request.signal);
      if (request.isCurrent()) {
        apply(view);
        notice.value = tr("seoSaved");
      }
    } catch (error) {
      if (request.isCurrent() && !isAdminRequestCancelled(error)) errorMessage.value = errorText((error as AdminApiError).code);
    } finally {
      if (request.isCurrent()) saving.value = false;
      request.finish();
    }
  }

  return { form, saved, loading, saving, errorMessage, notice, load, save, cancelRequests, reset };
}
