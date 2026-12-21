<template>
  <section class="page-content seo-page">
    <header class="page-heading">
      <div><h2>{{ tr("seoTitle") }}</h2><p>{{ tr("seoLead") }}</p></div>
      <button type="submit" form="seo-settings-form" class="primary-button" :disabled="!saved || loading || saving">
        <span v-if="saving" class="spinner small" aria-hidden="true"></span>{{ saving ? tr("saving") : tr("saveChanges") }}
      </button>
    </header>

    <div v-if="loading" role="status" class="alert info">{{ tr("loading") }}</div>
    <div v-if="errorMessage" role="alert" class="alert error">{{ errorMessage }}</div>
    <div v-if="notice" role="status" class="alert info">{{ notice }}</div>
    <button v-if="!saved && !loading" type="button" class="secondary-button" @click="load">{{ tr("refresh") }}</button>

    <div class="seo-layout" :aria-busy="loading || saving">
      <form id="seo-settings-form" @submit.prevent="save" class="seo-form">
        <fieldset class="settings-card seo-fields" :disabled="!saved || loading || saving">
          <legend class="seo-legend">{{ tr("seoContent") }}</legend>
          <h3 aria-hidden="true">{{ tr("seoContent") }}</h3>
          <p class="field-help">{{ tr("seoDefaults") }}</p>
          <p id="seo-description-help" class="field-help">{{ tr("seoDescriptionHelp") }}</p>
          <div class="seo-language-fields">
            <section class="seo-language" role="group" aria-labelledby="seo-language-zh">
              <h4 id="seo-language-zh" lang="zh-CN">中文</h4>
              <label><span id="seo-zh-title">{{ tr("seoHomeTitle") }}</span><input v-model="form.homeTitleZh" type="text" lang="zh-CN" aria-labelledby="seo-zh-title seo-language-zh" /></label>
              <label><span id="seo-zh-description">{{ tr("seoDescription") }}</span><textarea v-model="form.homeDescriptionZh" lang="zh-CN" rows="6" wrap="soft" aria-labelledby="seo-zh-description seo-language-zh" aria-describedby="seo-description-help"></textarea></label>
            </section>
            <section class="seo-language" role="group" aria-labelledby="seo-language-en">
              <h4 id="seo-language-en" lang="en">English</h4>
              <label><span id="seo-en-title">{{ tr("seoHomeTitle") }}</span><input v-model="form.homeTitleEn" type="text" lang="en" aria-labelledby="seo-en-title seo-language-en" /></label>
              <label><span id="seo-en-description">{{ tr("seoDescription") }}</span><textarea v-model="form.homeDescriptionEn" lang="en" rows="6" wrap="soft" aria-labelledby="seo-en-description seo-language-en" aria-describedby="seo-description-help"></textarea></label>
            </section>
          </div>
        </fieldset>

        <fieldset class="settings-card seo-fields" :disabled="!saved || loading || saving">
          <legend class="seo-legend">{{ tr("seoUrls") }}</legend>
          <h3 aria-hidden="true">{{ tr("seoUrls") }}</h3>
          <label>
            <span>{{ tr("seoCanonical") }}</span>
            <input v-model="form.canonicalOrigin" type="text" inputmode="url" spellcheck="false" maxlength="4096" placeholder="https://voice.example.com" aria-describedby="seo-canonical-help" />
            <small id="seo-canonical-help" class="field-help">{{ tr("seoCanonicalHelp") }}</small>
          </label>
          <label>
            <span>{{ tr("seoImage") }}</span>
            <input v-model="form.socialImageUrl" type="text" inputmode="url" spellcheck="false" maxlength="4096" placeholder="https://voice.example.com/cover.png" />
            <small class="field-help">{{ tr("seoImageHelp") }}</small>
          </label>
          <label class="choice toggle-choice" :class="{ selected: form.indexEnabled }">
            <input v-model="form.indexEnabled" type="checkbox" />
            <span><strong>{{ tr("seoIndex") }}</strong><small>{{ tr("seoIndexHelp") }}</small></span>
          </label>
        </fieldset>
      </form>

      <article v-if="preview" class="settings-card seo-preview">
        <h3>{{ tr("seoPreview") }}</h3>
        <p class="field-help">{{ tr("seoPreviewHelp") }}</p>
        <label>
          <span>{{ tr("seoPreviewLanguage") }}</span>
          <select v-model="previewLanguage">
            <option value="zh" lang="zh-CN">中文</option>
            <option value="en" lang="en">English</option>
          </select>
        </label>
        <div class="seo-preview-section">
          <h4>{{ tr("seoSearchSnippet") }}</h4>
          <div class="seo-search-snippet" :lang="previewLanguage === 'zh' ? 'zh-CN' : 'en'">
            <small>{{ preview.siteName }}</small>
            <small class="seo-url">{{ preview.canonicalUrl || tr("seoCanonicalUnset") }}</small>
            <strong>{{ preview.title }}</strong>
            <p>{{ preview.description }}</p>
          </div>
        </div>
        <div class="seo-preview-section">
          <h4>{{ tr("seoSocialCard") }}</h4>
          <div class="seo-social-card">
            <img v-if="preview.socialImageUrl && !imageFailed" :key="preview.socialImageUrl" :src="preview.socialImageUrl" alt="" referrerpolicy="no-referrer" @error="imageFailed = true" />
            <div v-else class="seo-image-placeholder"><Icon name="share" :size="24" /><span>{{ tr(imageFailed ? "seoImageFailed" : "seoImageUnset") }}</span></div>
            <div :lang="previewLanguage === 'zh' ? 'zh-CN' : 'en'">
              <small>{{ preview.siteName }}</small>
              <strong>{{ preview.title }}</strong>
              <p>{{ preview.description }}</p>
              <small class="seo-url">{{ preview.canonicalUrl || tr("seoCanonicalUnset") }}</small>
            </div>
          </div>
        </div>
        <p class="seo-index-status" :class="{ allowed: preview.indexable }">
          <Icon :name="preview.indexable ? 'check' : 'shield'" :size="16" />
          {{ tr(preview.indexable ? "seoIndexAllowed" : "seoIndexDisabled") }}
        </p>
      </article>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import Icon from "../Icon.vue";
import type { useAdminSeo } from "../../composables/useAdminSeo.js";
import type { useAdminI18n } from "../../composables/useAdminI18n.js";

const props = defineProps<{
  model: ReturnType<typeof useAdminSeo>;
  i18n: Pick<ReturnType<typeof useAdminI18n>, "tr">;
}>();
const { form, saved, loading, saving, errorMessage, notice, load, save } = props.model;
const { tr } = props.i18n;
const previewLanguage = ref<"zh" | "en">("zh");
const preview = computed(() => saved.value?.previews[previewLanguage.value]);
const imageFailed = ref(false);
watch(() => preview.value?.socialImageUrl, () => { imageFailed.value = false; });
</script>
