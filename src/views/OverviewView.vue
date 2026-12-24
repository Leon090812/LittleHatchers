<script setup>
import { computed, ref } from 'vue'
import BoxDialog from '../components/BoxDialog.vue'
import FeedDialog from '../components/FeedDialog.vue'
import LevelUpPlayer from '../components/LevelUpPlayer.vue'
import PointsDialog from '../components/PointsDialog.vue'
import SlotDialog from '../components/SlotDialog.vue'
import SpiritFigure from '../components/SpiritFigure.vue'
import { useData } from '../lib/api.js'
import { asset, formatNumber, spiritOf, thresholdsOf, tierName } from '../lib/catalog.js'
import { progressOf } from '../../shared/rules.js'

const { data, error, reload } = useData('/overview')
const phase = computed(() => data.value?.phase)

const filters = [
  { key: 'all', label: '全部', test: () => true },
  { key: 'todo', label: '今天还没加分', test: (c) => c.today === 0 },
  { key: 'box', label: '可开盲盒', test: (c) => c.balance >= phase.value.boxCost },
  { key: 'near', label: '快破壳了', test: (c) => c.slots.some((h) => h && h.level <= 2) },
]
const filter = ref('all')
const keyword = ref('')
const sort = ref('name')
const sorts = {
  name: (a, b) => a.nickname.localeCompare(b.nickname, 'zh-CN'),
  today: (a, b) => b.today - a.today,
  level: (a, b) => b.maxLevel - a.maxLevel,
}
const shown = computed(() =>
  data.value.children
    .filter((c) => c.nickname.includes(keyword.value.trim()) && filters.find((f) => f.key === filter.value).test(c))
    .sort((a, b) => sorts[sort.value](a, b) || sorts.name(a, b)),
)
const dayLine = computed(() => {
  const { day, days, startDate } = phase.value
  if (day < 1) return `${startDate} 正式开始`
  return day > days ? `共 ${days} 天，已到结束日期` : `第 ${day} 天 / 共 ${days} 天`
})
const percent = computed(() => Math.min(1, Math.max(0, phase.value.day / phase.value.days)))
const progress = (h) => progressOf(h.growth, thresholdsOf(spiritOf(h.spiritId))).percent / 100

// 弹窗：加分 / 养蛋 / 开盲盒 / 放蛋 / 升级动画
const points = ref(null) // { children, batch }
const feeding = ref(null)
const box = ref(null)
const eggsOf = (c) => [...c.slots, ...c.spares].filter((h) => h && h.level < 10)
const slot = ref(null) // { child, slotNo }
const playing = ref(null)
const notice = ref('')
const find = (id) => data.value.children.find((c) => c.id === id)

async function onPoints(results) {
  const { batch } = points.value
  points.value = null
  await reload()
  const got = results.filter((r) => r.awarded)
  const capped = results.filter((r) => r.awarded < r.wanted).length
  notice.value = [
    batch ? `已给 ${got.length} 位小朋友加分。` : `${find(results[0].childId)?.nickname} +${results[0].awarded} 分。`,
    capped ? `${capped} 位到了每天 ${data.value.dailyPointsCap} 分的上限，超出的不计。` : '',
    got.length ? '点「养蛋」，让小朋友选加给哪枚蛋。' : '',
  ].join('')
}
async function onFeed() {
  const { id } = feeding.value
  feeding.value = null
  notice.value = ''
  await reload()
  const child = find(id)
  if (child?.levelUps.length) playing.value = child
}
async function onSlot() {
  slot.value = null
  await reload()
}
async function onPlayed() {
  playing.value = null
  await reload()
}
</script>

<template>
  <main class="page">
    <h1 v-if="!phase" class="sr">孵蛋总览</h1>
    <p v-if="error" class="error" role="alert">{{ error }} <button type="button" class="btn" @click="reload">重试</button></p>

    <section v-if="data && !phase" class="panel empty">
      <img :src="asset('ui/giftbox.svg')" width="130" alt="" />
      <h2 class="subtitle">现在没有进行中的阶段</h2>
      <p class="soft">{{ data.hasChildren ? '新建一个阶段，选好小朋友和每日任务，点「开始阶段」后这里就会列出全部小朋友的孵化槽。' : '先登记小朋友，再新建一个阶段。' }}</p>
      <RouterLink v-if="!data.hasChildren" to="/children" class="btn btn-main">去登记小朋友</RouterLink>
      <RouterLink v-else-if="data.drafts" to="/phases" class="btn btn-main">有 {{ data.drafts }} 个草稿，去开始</RouterLink>
      <RouterLink v-else to="/phases/new" class="btn btn-main">新建阶段</RouterLink>
    </section>

    <template v-else-if="data">
      <section class="hero">
        <div class="hero-top">
          <div class="hero-name">
            <span class="live">进行中</span>
            <h1>{{ phase.name }}</h1>
            <p class="dim">{{ phase.startDate }} 至 {{ phase.endDate }} · {{ dayLine }}</p>
          </div>
          <div class="chips">
            <button type="button" class="btn yellow" :disabled="!data.children.length" @click="points = { children: data.children, batch: true }">批量加分</button>
            <RouterLink to="/phases" class="btn ghost">切换阶段</RouterLink>
          </div>
        </div>
        <div class="days"><span :style="{ transform: `scaleX(${percent})` }" /></div>
        <dl>
          <div><dt>小朋友</dt><dd>{{ data.stats.members }} 人</dd></div>
          <div><dt>今日已加分</dt><dd>{{ data.stats.credited }} 人</dd></div>
          <div><dt>孵化中的蛋</dt><dd>{{ data.stats.hatching }} 枚</dd></div>
          <div><dt>本阶段破壳</dt><dd>{{ data.stats.hatched }} 枚</dd></div>
        </dl>
      </section>

      <div class="tools">
        <div class="chips filters" role="group" aria-label="筛选"><button v-for="f in filters" :key="f.key" type="button" class="chip" :aria-pressed="filter === f.key" @click="filter = f.key">{{ f.label }}</button></div>
        <div class="find">
          <input v-model="keyword" type="search" class="input" aria-label="搜索小朋友" placeholder="搜索小朋友" />
          <select v-model="sort" class="input" aria-label="排序"><option value="name">按姓名</option><option value="today">按今日积分</option><option value="level">按最高等级</option></select>
        </div>
      </div>
      <p class="notice" role="status" :hidden="!notice">{{ notice }}</p>
      <div class="between small soft strong"><span>显示 {{ shown.length }} / {{ data.children.length }} 位</span><span>点蛋看孵蛋明细</span></div>

      <p v-if="!shown.length" class="soft empty">没有符合条件的小朋友</p>
      <ul class="grid">
        <li v-for="c in shown" :key="c.id" v-pause-offscreen class="card">
          <div class="row">
            <span class="avatar" aria-hidden="true">{{ [...c.nickname].at(-1) }}</span>
            <RouterLink :to="`/children/${c.id}`" class="name grow kid">{{ c.nickname }}</RouterLink>
            <span class="today" :class="{ none: !c.today }">今日 +{{ c.today }}</span>
          </div>
          <div class="slots">
            <template v-for="(h, i) in c.slots" :key="i">
              <RouterLink v-if="h" :to="{ path: `/children/${c.id}`, query: { hatch: h.id } }" class="slot">
                <SpiritFigure class="pic" :spirit-id="h.spiritId" :level="h.level" aura="lite" png />
                <b>{{ spiritOf(h.spiritId).name }}</b>
                <small>Lv.{{ h.level }} {{ tierName(h.level) }}</small>
                <span class="bar"><span :style="{ transform: `scaleX(${progress(h)})` }" /></span>
              </RouterLink>
              <button v-else type="button" class="slot vacant" :aria-label="`给${c.nickname}的 ${i + 1} 号槽放入蛋`" @click="slot = { child: c, slotNo: i + 1 }">＋ 放入蛋</button>
            </template>
          </div>
          <button v-if="c.levelUps.length" type="button" class="btn up" @click="playing = c">▶ {{ c.levelUps.length }} 枚蛋升级了，播放动画</button>
          <div class="row">
            <span class="grow balance"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4 6.1 20.5l1.2-6.5L2.5 9.4l6.6-.9z" fill="#FFD84A" stroke="#2B2340" stroke-width="2" stroke-linejoin="round" /></svg>{{ formatNumber(c.balance) }} <small>积分</small></span>
            <button type="button" class="btn btn-line" :aria-label="`给${c.nickname}加分`" @click="points = { children: [c], batch: false }">＋分</button>
            <button type="button" class="btn btn-line" :disabled="!c.balance || !eggsOf(c).length" :aria-label="`${c.nickname}用积分养蛋`" @click="feeding = c">养蛋</button>
            <button type="button" class="btn btn-yellow" :disabled="c.balance < phase.boxCost" :aria-label="`给${c.nickname}开盲盒，需要 ${phase.boxCost} 积分`" @click="box = c">开盲盒</button>
          </div>
        </li>
      </ul>
    </template>

    <PointsDialog v-if="points" :phase="phase" :children="points.children" :batch="points.batch" :cap="data.dailyPointsCap" @close="points = null" @saved="onPoints" />
    <FeedDialog v-if="feeding" :child="feeding" :eggs="eggsOf(feeding)" @close="feeding = null" @saved="onFeed" />
    <BoxDialog v-if="box" :child="box" :cost="phase.boxCost" @opened="reload" @close="box = null" />
    <SlotDialog v-if="slot" :child="slot.child" :slot-no="slot.slotNo" @close="slot = null" @saved="onSlot" />
    <LevelUpPlayer v-if="playing" :child="playing" @done="onPlayed" />
  </main>
</template>

<style scoped>
.hero { display: flex; flex-direction: column; gap: 14px; padding: 20px 24px; border-radius: 18px; background: var(--night); color: #fff; }
.hero-top { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 16px; }
.hero-name { flex: 1 1 260px; min-width: 0; }
.hero h1 { margin: 8px 0 4px; font: 400 34px/1.2 var(--display); overflow-wrap: anywhere; }
.live { padding: 2px 10px; border-radius: 999px; background: #237A3B; font: 900 12px var(--body); }
.dim, dt { color: #D8CCFF; font-weight: 700; font-size: 13px; }
.yellow { border: 2px solid var(--yellow); background: var(--yellow); }
.ghost { border: 2px solid #fff; background: transparent; color: #fff; }
.ghost:hover { color: #fff; }
.days { height: 8px; border-radius: 999px; background: #3E3670; overflow: hidden; }
.days span { display: block; height: 100%; background: var(--yellow); transform-origin: 0 50%; }
dl { display: flex; flex-wrap: wrap; gap: 12px 24px; margin: 0; }
dl div { flex: 1 1 120px; }
dd { margin: 0; font: 400 26px/1.3 var(--display); }

.tools { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 10px; }
.find { display: flex; gap: 10px; }
.find input { width: 220px; }
.find select { width: auto; }
.notice[hidden] { display: none; }

.grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; }
@media (min-width: 1800px) { .page { max-width: 1760px; } .grid { grid-template-columns: repeat(4, minmax(0, 1fr)); } }
@media (max-width: 1279px) { .grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
.card { display: flex; flex-direction: column; gap: 10px; padding: 12px; border: 1px solid var(--line); border-radius: 16px; background: #fff; }
.kid { display: flex; align-items: center; min-height: 44px; font-size: 16px; color: var(--ink); text-decoration: none; }
.today { flex: none; padding: 3px 10px; border-radius: 999px; background: #DFF4E1; color: #1F5C2E; font: 900 13px/1.5 var(--body); }
.today.none { background: #FFE3E3; color: #B3261E; }
/* 每行 3 格，槽更多时换行 */
.slots { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
.slot { min-width: 0; min-height: 134px; display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 6px 6px 8px; border: 1px solid #E3D8F7; border-radius: 12px; background: #F6F1FF; color: var(--ink); text-decoration: none; }
.slot:hover { color: var(--ink); border-color: var(--purple); }
.pic { width: 80px; }
.slot b { max-width: 100%; font-weight: 900; font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.slot small, .balance small { font-size: 12px; font-weight: 400; color: var(--ink-soft); }
.slot .bar { align-self: stretch; margin-top: auto; }
.vacant { justify-content: center; border: 2px dashed #A79FB8; background: transparent; color: var(--ink-soft); font: 700 13px var(--body); }
.up { background: #FFF3C4; border-color: #E0B93A; }
.balance { display: inline-flex; align-items: center; gap: 4px; font-weight: 900; }

@media (max-width: 767px) {
  .grid { grid-template-columns: minmax(0, 1fr); }
  .hero { padding: 16px; }
  .hero h1 { font-size: 26px; }
  dl { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .tools { flex-direction: column-reverse; }
  .find input { flex: 1; width: 0; }
  .filters { flex-wrap: nowrap; margin: 0 -14px; padding: 2px 14px; overflow-x: auto; }
}
</style>
