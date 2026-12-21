<template>
  <Teleport to="body">
    <dialog ref="dialog" class="appearance-dialog" :aria-labelledby="titleId" @close="restoreFocus">
      <div class="appearance-dialog-header">
        <h2 :id="titleId">{{ copy.preferences }}</h2>
        <button type="button" class="product-control" autofocus @click="dialog?.close()">{{ copy.close }}</button>
      </div>
      <section class="appearance-section">
        <h3>{{ copy.extensions }}</h3>
        <p class="appearance-scope">{{ copy.scope }}</p>
        <p>{{ copy.explanation }}</p>
        <p>{{ instanceAuthorizationCopy[language].controls }}</p>
        <p role="status">{{ thirdPartyAllowed ? copy.enabled : copy.disabled }}</p>
        <button type="button" class="product-control" :class="{ 'product-primary': !thirdPartyAllowed }"
          @click="setInstanceAuthorization(!thirdPartyAllowed)">{{ thirdPartyAllowed ? copy.disable : copy.enable }}</button>
      </section>
      <section v-if="thirdPartyAllowed" class="appearance-section">
        <h3>{{ copy.skins }}</h3>
        <div class="extension-skin-list">
          <button v-for="option in skins" :key="option.value" type="button" class="product-control"
            :aria-pressed="activeId === option.value" @click="emit('select', option.value)">{{ option.label }}</button>
        </div>
        <label class="product-control skin-import">
          {{ copy.importSkin }}
          <input type="file" accept=".wskin" :disabled="importing" @change="readSkin" />
        </label>
        <p v-if="error" class="appearance-error" role="alert">{{ error }}</p>
      </section>
    </dialog>
  </Teleport>
</template>

<script setup lang="ts">
import { computed, ref, useId, watch } from "vue";
import type { SiteLanguage } from "../../../src/site-copy.js";
import { instanceAuthorizationCopy } from "../i18n/instance-authorization.js";
import { appearanceCopy } from "../i18n/appearance.js";
import { setInstanceAuthorization, thirdPartyAllowed } from "../services/instance-authorization.js";
import type { SkinOption } from "./SkinSwitcher.vue";

const props = defineProps<{
  language: SiteLanguage;
  activeId: string;
  skins: SkinOption[];
  importSkin: (file: File) => Promise<string | undefined>;
}>();
const emit = defineEmits<{ select: [id: string] }>();
const copy = computed(() => appearanceCopy(props.language));
const titleId = useId();
const dialog = ref<HTMLDialogElement | null>(null);
let returnFocus: (() => void) | null = null;
const error = ref("");
const importing = ref(false);

function open(source: HTMLElement | null | (() => void)) {
  if (!dialog.value || dialog.value.open) return;
  returnFocus = typeof source === "function" ? source : () => source?.focus();
  dialog.value.showModal();
}
function restoreFocus() {
  const focus = returnFocus;
  returnFocus = null;
  focus?.();
}
defineExpose({ open });
watch(thirdPartyAllowed, allowed => { if (!allowed) error.value = ""; });
async function readSkin(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (!file || !thirdPartyAllowed.value) return;
  importing.value = true;
  error.value = "";
  try { await props.importSkin(file); }
  catch { if (thirdPartyAllowed.value) error.value = copy.value.importError; }
  finally { importing.value = false; }
}
</script>
