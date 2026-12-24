<script setup>
import { palette } from '../lib/catalog.js'
defineProps({ rarity: { type: String, required: true } })
</script>

<template>
  <span class="tag" :style="{ background: palette.rarity[rarity].bg, color: palette.rarity[rarity].text }">{{ rarity }}</span>
</template>

<style scoped>
.tag { padding: 2px 10px; border: 2px solid currentColor; border-radius: 999px; font: 900 13px/1.4 var(--body); letter-spacing: .04em; }
</style>
