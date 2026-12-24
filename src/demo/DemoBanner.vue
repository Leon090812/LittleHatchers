<script setup>
import { reset } from './backend.js'

function restart() {
  reset()
  location.hash = '#/'
  location.reload()
}
</script>

<template>
  <aside class="demo" aria-label="演示说明">
    <span><b>演示版</b> 小朋友都是虚构的，你的改动只存在这个浏览器里。</span>
    <button type="button" @click="restart">重新开始</button>
  </aside>
</template>

<style scoped>
.demo { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 2px 14px; padding: 4px 14px; background: var(--yellow); color: var(--ink); font-size: 14px; }
.demo button { min-height: 44px; padding: 0 6px; border: 0; background: none; color: var(--ink); font: 900 14px var(--body); text-decoration: underline; cursor: pointer; }
</style>
