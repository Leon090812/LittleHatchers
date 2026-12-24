<script setup>
import { computed, ref } from 'vue'
import ChildFormDialog from '../components/ChildFormDialog.vue'
import { useData } from '../lib/api.js'
import { formatNumber, spiritOf } from '../lib/catalog.js'
import { isPhone } from '../lib/screen.js'
import { agoText } from '../lib/time.js'

const { data, error, reload } = useData('/children')
const keyword = ref('')
const sort = ref('active')
const adding = ref(false)
const sorts = {
  active: (a, b) => (b.lastActiveAt ?? '').localeCompare(a.lastActiveAt ?? ''),
  total: (a, b) => b.lifetimeEarned - a.lifetimeEarned,
  level: (a, b) => b.maxLevel - a.maxLevel,
}
const shown = computed(() => data.value.children.filter((c) => c.nickname.includes(keyword.value.trim())).sort(sorts[sort.value]))
const slotNames = (c) => c.slots.map((id) => spiritOf(id).name).join(' · ') || '空'
const levelText = (c) => (c.maxLevel ? `Lv.${c.maxLevel}` : '—')

function onSaved(list) {
  data.value = list
  adding.value = false
}
</script>

<template>
  <main class="page">
    <div class="top">
      <div class="grow heading"><h1 class="title" :class="{ sr: isPhone }">小朋友</h1><p v-if="data" class="soft">共 {{ data.children.length }} 位</p></div>
      <label class="field">搜索昵称<input v-model="keyword" type="search" class="input" placeholder="输入昵称" /></label>
      <label class="field">排序<select v-model="sort" class="input"><option value="active">最近活跃</option><option value="total">累计积分</option><option value="level">最高等级</option></select></label>
      <button type="button" class="btn btn-main" :disabled="!data" @click="adding = true">登记小朋友</button>
    </div>
    <p v-if="error" class="error" role="alert">{{ error }} <button type="button" class="btn" @click="reload">重试</button></p>

    <template v-if="data">
      <p v-if="!shown.length" class="panel soft empty">{{ data.children.length ? '没有找到这个昵称' : '还没有登记小朋友' }}</p>
      <ul v-else-if="isPhone" class="stack">
        <li v-for="c in shown" :key="c.id">
          <RouterLink :to="`/children/${c.id}`" class="panel card">
            <span class="row"><span class="avatar" aria-hidden="true">{{ [...c.nickname].at(-1) }}</span><span class="grow"><b class="name">{{ c.nickname }}</b> <small class="soft">{{ c.grade }}</small><br /><small class="soft">最近活跃 {{ agoText(c.lastActiveAt, data.today) }}</small></span><span class="more">明细 ›</span></span>
            <span class="nums">
              <span><b>{{ c.eggs }}</b><small>拥有蛋（{{ c.species }} 种）</small></span>
              <span><b>{{ c.count.join('/') }}</b><small>孵化/成长/满级</small></span>
              <span><b>{{ formatNumber(c.lifetimeEarned) }}</b><small>累计积分</small></span>
            </span>
            <span class="small">孵化槽：{{ slotNames(c) }} · 最高 {{ levelText(c) }} · 今日 +{{ c.today }}</span>
          </RouterLink>
        </li>
      </ul>
      <div v-else class="panel scroll table">
        <table>
          <thead><tr><th>小朋友</th><th>拥有蛋数</th><th>孵化中 / 成长中 / 已满级</th><th>最高等级</th><th>孵化槽</th><th class="hide-md">今日积分</th><th>累计积分</th><th class="hide-md">最近活跃</th><th><span class="sr">操作</span></th></tr></thead>
          <tbody>
            <tr v-for="c in shown" :key="c.id">
              <td><RouterLink :to="`/children/${c.id}`" class="row who"><span class="avatar" aria-hidden="true">{{ [...c.nickname].at(-1) }}</span><b class="strong">{{ c.nickname }}</b><span class="soft">{{ c.grade }}</span></RouterLink></td>
              <td>{{ c.eggs }} <span class="soft">（{{ c.species }} 种）</span></td>
              <td>{{ c.count.join(' / ') }}</td>
              <td>{{ levelText(c) }}</td>
              <td class="names">{{ slotNames(c) }}</td>
              <td class="hide-md">+{{ c.today }}</td>
              <td>{{ formatNumber(c.lifetimeEarned) }}</td>
              <td class="hide-md">{{ agoText(c.lastActiveAt, data.today) }}</td>
              <td><RouterLink :to="`/children/${c.id}`" class="link" :aria-label="`查看${c.nickname}的明细`">查看明细</RouterLink></td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>
    <ChildFormDialog v-if="adding" :grades="data.grades" :phase-name="data.phaseName" @close="adding = false" @saved="onSaved" />
  </main>
</template>

<style scoped>
.top { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 12px 20px; }
.heading { flex: 1 1 200px; }
.field { font-size: 13px; }
.table { padding: 0; }
.who { color: var(--ink); text-decoration: none; }
.names { white-space: normal; min-width: 160px; }
.card { display: flex; flex-direction: column; gap: 10px; color: var(--ink); text-decoration: none; }
.more { color: var(--purple); font-weight: 900; font-size: 13px; }
.nums { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
.nums b { display: block; font-weight: 900; font-size: 16px; }
.nums small { font-size: 12px; color: var(--ink-soft); }
@media (max-width: 767px) {
  .top { gap: 10px; }
  .top .field { flex: 1 1 130px; }
  .heading { flex-basis: 40%; }
  .top .btn { order: -1; }
  .heading { order: -2; }
}
</style>
