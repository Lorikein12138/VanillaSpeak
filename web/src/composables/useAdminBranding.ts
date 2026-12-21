import { onScopeDispose, reactive, ref } from "vue";
import { BRANDING_MAX_BYTES, BRANDING_MAX_DIMENSION, type BrandingSlot, type BrandingView } from "../../../src/shared/branding.js";
import type { AdminTranslationKey } from "../i18n/admin.js";
import { AdminApiError, isAdminRequestCancelled, type AdminApi } from "../services/admin-api.js";
import { createAdminRequests } from "../services/admin-requests.js";
import { applySiteBranding } from "../services/site-branding.js";

interface Options {
  api: AdminApi;
  tr(key: AdminTranslationKey): string;
  errorText(code?: string): string;
}
interface Candidate { file: File; url: string }
const slots = ["logo", "favicon"] as const;

async function detectMime(file: File): Promise<string | null> {
  const bytes = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  if ([137, 80, 78, 71, 13, 10, 26, 10].every((byte, index) => bytes[index] === byte)) return "image/png";
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return "image/jpeg";
  return null;
}

export function useAdminBranding({ api, tr, errorText }: Options) {
  const requests = createAdminRequests();
  const saved = ref<BrandingView | null>(null);
  const loading = ref(false);
  const saving = ref(false);
  const errorMessage = ref("");
  const notice = ref("");
  const candidates = reactive<Record<BrandingSlot, Candidate | null>>({ logo: null, favicon: null });
  const validating = reactive({ logo: false, favicon: false });
  const urls: Record<BrandingSlot, string | null> = { logo: null, favicon: null };

  function release(slot: BrandingSlot) {
    requests.cancel("preview:" + slot);
    if (urls[slot]) URL.revokeObjectURL(urls[slot]);
    urls[slot] = null;
    candidates[slot] = null;
    validating[slot] = false;
  }

  function clear(slot: BrandingSlot) {
    if (saving.value) return;
    release(slot);
    errorMessage.value = "";
    notice.value = "";
  }

  function cancelRequests() {
    requests.reset();
    for (const slot of slots) release(slot);
    loading.value = false;
    saving.value = false;
  }

  function reset() {
    cancelRequests();
    saved.value = null;
    errorMessage.value = "";
    notice.value = "";
  }

  onScopeDispose(reset);

  async function load() {
    if (saving.value) return;
    reset();
    const request = requests.begin("load");
    loading.value = true;
    try {
      const view = await api.branding(request.signal);
      if (request.isCurrent()) saved.value = view;
    } catch (error) {
      if (request.isCurrent() && !isAdminRequestCancelled(error)) errorMessage.value = errorText((error as AdminApiError).code);
    } finally {
      if (request.isCurrent()) loading.value = false;
      request.finish();
    }
  }

  async function select(slot: BrandingSlot, file: File | null) {
    if (!saved.value || loading.value || saving.value) return;
    clear(slot);
    if (!file) return;
    if (file.size > BRANDING_MAX_BYTES) { errorMessage.value = tr("brandingTooLarge"); return; }
    const request = requests.begin("preview:" + slot);
    validating[slot] = true;
    try {
      const mime = await detectMime(file);
      if (!request.isCurrent()) return;
      if (!mime) throw new AdminApiError("INVALID_BRANDING_IMAGE");
      const url = URL.createObjectURL(file.slice(0, file.size, mime));
      urls[slot] = url;
      const image = new Image();
      image.src = url;
      await image.decode();
      if (!request.isCurrent()) return;
      if (image.naturalWidth < 1 || image.naturalWidth > BRANDING_MAX_DIMENSION ||
          image.naturalHeight < 1 || image.naturalHeight > BRANDING_MAX_DIMENSION) {
        throw new AdminApiError("INVALID_BRANDING_IMAGE");
      }
      candidates[slot] = { file, url };
    } catch (error) {
      if (request.isCurrent()) {
        release(slot);
        errorMessage.value = errorText(error instanceof AdminApiError ? error.code : "INVALID_BRANDING_IMAGE");
      }
    } finally {
      if (request.isCurrent()) validating[slot] = false;
      request.finish();
    }
  }

  async function mutate(slot: BrandingSlot, file?: File) {
    if (!saved.value || loading.value || saving.value) return;
    const request = requests.begin("mutation");
    saving.value = true;
    errorMessage.value = "";
    notice.value = "";
    try {
      const view = file ? await api.uploadBranding(slot, file, request.signal) : await api.resetBranding(slot, request.signal);
      if (request.isCurrent()) {
        saved.value = view;
        applySiteBranding(view);
        release(slot);
        notice.value = tr(file ? "brandingSaved" : "brandingRestored");
      }
    } catch (error) {
      if (request.isCurrent() && !isAdminRequestCancelled(error)) errorMessage.value = errorText((error as AdminApiError).code);
    } finally {
      if (request.isCurrent()) saving.value = false;
      request.finish();
    }
  }
  async function upload(slot: BrandingSlot) {
    const candidate = candidates[slot];
    if (candidate) await mutate(slot, candidate.file);
  }
  async function restore(slot: BrandingSlot) {
    if (saved.value?.[slot].customized) await mutate(slot);
  }

  return { saved, loading, saving, errorMessage, notice, candidates, validating, load, select, clear, upload, restore, reset, cancelRequests };
}
