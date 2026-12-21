<template>
  <RouterLink class="product-brand" to="/" :aria-label="homeLabel || PRODUCT_NAME">
    <img :src="siteBranding.logo.url" :width="size" :height="size" alt="" />
    <span>
      <strong>{{ PRODUCT_NAME }}</strong>
      <small v-if="subtitle">{{ subtitle }}</small>
    </span>
  </RouterLink>
</template>

<script setup lang="ts">
import { siteBranding } from "../services/site-branding.js";
import { PRODUCT_NAME } from "../../../src/shared/product.js";

withDefaults(defineProps<{ size?: number; homeLabel?: string; subtitle?: string }>(), { size: 36 });
</script>
