<script setup>
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import ConfirmDialog from '../components/ConfirmDialog.vue'
import { api, useAction, useData } from '../lib/api.js'
import { formatNumber } from '../lib/catalog.js'
import { isPhone } from '../lib/screen.js'

const router = useRouter()
const { data, error, reload } = useData('/phases')
const { busy, error: startError, run } = useAction()
const LABEL = { active: '进行中', draft: '草稿', ended: '已结束' }
const active = computed(() => data.value?.phases.find((p) => p.status === 'active'))
const asking = ref(null) // { phase, what: 'end' | 'delete' }

const start = (p) => run(async () => {
  await api('PATCH', `/phases/${p.id}`, { ...p, start: true })
  router.push('/')
})
const confirm = async () => {
  const { phase, what } = asking.value
  data.value = await (what === 'end' ? api('POST', `/phases/${phase.id}/end`) : api('DELETE', `/phases/${phase.id}`))
}
</script>

<template>
  <main class="page narrow">
    <div class="between"><h1 class="title" :class="{ sr: isPhone }">阶段</h1><RouterLink to="/phases/new" class="btn btn-main">新建阶段</RouterLink></div>
    <p v-if="error || startError" class="error" role="alert">{{ error || startError }} <button v-if="error" type="button" class="btn" @click="reload">重试</button></p>
    <p v-if="data && !data.phases.length" class="panel empty soft">还没有阶段。新建一个，选好小朋友和每日任务就可以开始。</p>
    <ul v-if="data" class="stack">
      <li v-for="p in data.phases" :key="p.id" class="panel stack">
        <div class="row wrap"><span class="state" :class="p.status">{{ LABEL[p.status] }}</span><h2 class="subtitle grow name">{{ p.name }}</h2></div>
        <p class="soft">{{ p.startDate }} 至 {{ p.endDate }} · {{ p.childIds.length }} 位小朋友 · {{ p.tasks.length }} 个每日任务 · {{ p.maxSlots }} 个孵化槽 · 开盲盒 {{ p.boxCost }} 积分</p>
        <p v-if="p.stats">一共加了 {{ formatNumber(p.stats.points) }} 分，开了 {{ p.stats.boxes }} 次盲盒，破壳 {{ p.stats.hatched }} 枚</p>
        <div v-if="p.status !== 'ended'" class="chips">
          <RouterLink v-if="p.status === 'active'" to="/" class="btn btn-main">看孵蛋总览</RouterLink>
          <button v-else type="button" class="btn btn-main" :disabled="busy || !!active" @click="start(p)">开始阶段</button>
          <RouterLink :to="`/phases/${p.id}`" class="btn">修改</RouterLink>
          <button type="button" class="btn" @click="asking = { phase: p, what: p.status === 'active' ? 'end' : 'delete' }">{{ p.status === 'active' ? '结束阶段' : '删除草稿' }}</button>
        </div>
        <p v-if="p.status === 'draft' && active" class="small soft">结束「{{ active.name }}」以后才能开始。</p>
      </li>
    </ul>

    <ConfirmDialog v-if="asking" :title="asking.what === 'end' ? '结束这个阶段？' : '删除这个草稿？'" :action="asking.what === 'end' ? '结束' : '删除'" :confirm="confirm" @close="asking = null">
      <p v-if="asking.what === 'end'">结束「{{ asking.phase.name }}」后不能再重新打开。小朋友的蛋、积分余额和所有记录都会保留，新建下一个阶段后可以继续加分。</p>
      <p v-else>「{{ asking.phase.name }}」会被删除，不影响小朋友的任何记录。</p>
    </ConfirmDialog>
  </main>
</template>

<style scoped>
.state { padding: 2px 10px; border-radius: 999px; background: #EEF0F3; color: #4B5260; font: 900 12px/1.6 var(--body); }
.active { background: #237A3B; color: #fff; }
.draft { background: #FFF0C7; color: #8A5200; }
</style>
