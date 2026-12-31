<template>
  <section class="page-content branding-page">
    <header class="page-heading">
      <div><h2>{{ tr("brandingTitle") }}</h2><p>{{ tr("brandingLead") }}</p></div>
    </header>
    <div v-if="loading || saving" role="status" class="alert info">{{ tr(saving ? "saving" : "loading") }}</div>
    <div v-if="errorMessage" role="alert" class="alert error">{{ errorMessage }}</div>
    <div v-if="notice" role="status" class="alert info">{{ notice }}</div>
    <button v-if="!saved && !loading" type="button" class="secondary-button" @click="load">{{ tr("refresh") }}</button>
    <div v-if="saved" class="branding-layout" :aria-busy="saving">
      <article v-for="slot in slots" :key="slot" class="settings-card branding-card" :aria-labelledby="'branding-heading-' + slot">
        <h3 :id="'branding-heading-' + slot">{{ tr(slot === "logo" ? "brandingLogo" : "brandingFavicon") }}</h3>
        <p class="field-help">{{ tr(slot === "logo" ? "brandingLogoHelp" : "brandingFaviconHelp") }}</p>
        <div class="branding-previews">
          <figure>
            <div class="branding-image"><img :src="brandingAssetUrl(saved[slot])" alt="" /></div>
            <figcaption>{{ tr("brandingCurrent") }} · {{ tr(saved[slot].customized ? "brandingCustom" : "brandingDefault") }}</figcaption>
          </figure>
          <figure v-if="candidates[slot]">
            <div class="branding-image"><img :src="candidates[slot]!.url" alt="" /></div>
            <figcaption>{{ tr("brandingCandidate") }} · {{ candidates[slot]!.file.name }}</figcaption>
          </figure>
        </div>
        <label>
          <span :id="'branding-choose-' + slot">{{ tr("brandingChoose") }}</span>
          <input type="file" accept="image/png,image/jpeg,.png,.jpg,.jpeg" :disabled="saving"
            :aria-labelledby="'branding-choose-' + slot + ' branding-heading-' + slot" :aria-describedby="'branding-limits-' + slot" @change="choose(slot, $event)" />
          <small :id="'branding-limits-' + slot" class="field-help">{{ tr("brandingLimits") }}</small>
        </label>
        <p v-if="validating[slot]" role="status" class="field-help">{{ tr("loading") }}</p>
        <div class="branding-actions">
          <button type="button" class="primary-button" :disabled="!candidates[slot] || saving" @click="upload(slot)">{{ tr("brandingUpload") }}</button>
          <button v-if="candidates[slot] || validating[slot]" type="button" class="secondary-button" :disabled="saving" @click="clear(slot)">{{ tr("brandingClear") }}</button>
          <button type="button" class="secondary-button" :disabled="!saved[slot].customized || saving" @click="restore(slot)">{{ tr("brandingRestore") }}</button>
        </div>
      </article>
    </div>
  </section>
</template>

<script setup lang="ts">
import type { BrandingSlot } from "../../../../src/shared/branding.js";
import type { useAdminBranding } from "../../composables/useAdminBranding.js";
import type { useAdminI18n } from "../../composables/useAdminI18n.js";
import { brandingAssetUrl } from "../../services/site-branding.js";

const props = defineProps<{
  model: ReturnType<typeof useAdminBranding>;
  i18n: Pick<ReturnType<typeof useAdminI18n>, "tr">;
}>();
const { saved, loading, saving, errorMessage, notice, candidates, validating, load, select, clear, upload, restore } = props.model;
const { tr } = props.i18n;
const slots = ["logo", "favicon"] as const;

function choose(slot: BrandingSlot, event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (file) void select(slot, file);
}
</script>
