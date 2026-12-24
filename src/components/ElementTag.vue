<script setup>
import { palette } from '../lib/catalog.js'
defineProps({ element: { type: String, required: true } })
</script>

<template>
  <span class="tag" :style="{ background: palette.elements[element].pale }"><i :style="{ background: palette.elements[element].main }" />{{ element }}系</span>
</template>

<style scoped>
.tag { display: inline-flex; align-items: center; gap: 6px; padding: 2px 10px; border: 2px solid var(--ink); border-radius: 999px; color: var(--ink); font: 700 13px/1.4 var(--body); }
i { width: 10px; height: 10px; border: 1.5px solid var(--ink); border-radius: 50%; }
</style>
