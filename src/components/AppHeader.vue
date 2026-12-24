<script setup>
import { ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { isPhone } from '../lib/screen.js'

const route = useRoute()
const open = ref(false)
watch(() => route.path, () => (open.value = false))

const links = [
  { to: '/', label: '孵蛋总览' },
  { to: '/children', label: '小朋友' },
  { to: '/tasks', label: '任务' },
  { to: '/phases', label: '阶段' },
  { to: '/catalog', label: '图鉴' },
]
const isOn = (to) => (to === '/' ? route.path === '/' : route.path.startsWith(to) || (to === '/catalog' && route.path.startsWith('/skills')))
</script>

<template>
  <header class="head">
    <template v-if="isPhone">
      <RouterLink v-if="route.meta.back" :to="route.query.child ? `/children/${route.query.child}` : route.meta.back" class="icon" aria-label="返回"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg></RouterLink>
      <span class="brand">{{ route.meta.title }}</span>
      <button type="button" class="icon" aria-label="菜单" aria-controls="main-nav" :aria-expanded="open" @click="open = !open"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" /></svg></button>
    </template>
    <span v-else class="brand">精灵蛋 · 老师/家长端</span>
    <nav v-show="!isPhone || open" id="main-nav" aria-label="主导航">
      <RouterLink v-for="l in links" :key="l.to" :to="l.to" :class="{ on: isOn(l.to) }" :aria-current="isOn(l.to) ? 'page' : undefined">{{ l.label }}</RouterLink>
    </nav>
  </header>
</template>

<style scoped>
.head { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 24px; padding: 10px 24px; background: var(--ink); }
.brand { font: 400 22px/1.3 var(--display); color: var(--yellow); }
nav { display: flex; flex-wrap: wrap; gap: 4px; }
nav a { min-height: 44px; display: flex; align-items: center; padding: 0 14px; border-radius: 10px; color: #D8CCFF; font-weight: 700; font-size: 14px; text-decoration: none; }
nav a:hover { color: #fff; }
nav a.on { background: var(--purple); color: #fff; font-weight: 900; }
.icon { width: 44px; height: 44px; display: grid; place-items: center; padding: 0; border: 0; border-radius: 10px; background: #3E3670; }
.icon path { fill: none; stroke: #fff; stroke-width: 2.4; stroke-linecap: round; stroke-linejoin: round; }
:focus-visible { outline-color: var(--yellow); }
@media (max-width: 767px) {
  .head { gap: 10px; padding: 10px 14px; }
  .brand { flex: 1; font-size: 20px; }
  nav { flex-basis: 100%; flex-direction: column; }
}
</style>
