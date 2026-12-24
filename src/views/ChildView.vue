<script setup>
import { computed, reactive, ref } from 'vue'
import { useRoute } from 'vue-router'
import AppDialog from '../components/AppDialog.vue'
import BoxDialog from '../components/BoxDialog.vue'
import ChildFormDialog from '../components/ChildFormDialog.vue'
import FeedDialog from '../components/FeedDialog.vue'
import HatchPanel from '../components/HatchPanel.vue'
import LevelUpPlayer from '../components/LevelUpPlayer.vue'
import PointsDialog from '../components/PointsDialog.vue'
import RarityTag from '../components/RarityTag.vue'
import SpiritFigure from '../components/SpiritFigure.vue'
import { api, useAction, useData } from '../lib/api.js'
import { formatNumber, palette, spiritOf, spirits, thresholdsOf, tierName } from '../lib/catalog.js'
import { downloadCsv } from '../lib/csv.js'
import { isPhone } from '../lib/screen.js'
import { dayText, fullText, shortDay } from '../lib/time.js'
import { progressOf, statusOf } from '../../shared/rules.js'

const props = defineProps({ id: { type: String, required: true } })
const route = useRoute()
const { data: child, error, reload } = useData(`/children/${props.id}`)

const RARITIES = ['SSR', 'SR', 'R', 'N']
const rows = computed(() => child.value.hatches.map((h) => {
  const spirit = spiritOf(h.spiritId)
  const at = (level) => h.levelUps.find((l) => l.level === level)
  return {
    ...h, spirit, status: statusOf(h.level), next: progressOf(h.growth, thresholdsOf(spirit)).next,
    hatchedAt: at(3), maxedAt: at(10),
  }
}))
const upText = (up, format) => (up ? (up.at ? format(up.at) : '已达成') : '—')
const growthText = (h) => `${formatNumber(h.growth)} / ${h.next ? formatNumber(h.next) : '—'}`

const tab = ref('hatches')
const tabs = computed(() => [
  { key: 'hatches', label: `孵蛋记录（${child.value.hatches.length}）` },
  { key: 'pulls', label: `盲盒记录（${child.value.boxPulls.length}）` },
  { key: 'ledger', label: '积分流水' },
])
const statuses = computed(() => ['孵化中', '成长中', '已满级'].map((s) => ({ s, n: rows.value.filter((h) => h.status === s).length })))
const pick = reactive({ status: '', element: '', rarity: '', sort: 'slot' })
const sorts = {
  slot: (a, b) => (a.slotNo ?? 99) - (b.slotNo ?? 99) || b.level - a.level || b.growth - a.growth,
  level: (a, b) => b.level - a.level || b.growth - a.growth,
  time: (a, b) => b.obtainedAt.localeCompare(a.obtainedAt),
}
const shown = computed(() => rows.value
  .filter((h) => (!pick.status || h.status === pick.status) && (!pick.element || h.spirit.element === pick.element) && (!pick.rarity || h.spirit.rarity === pick.rarity))
  .sort(sorts[pick.sort]))
const openId = ref(route.query.hatch ?? null)
const toggle = (id) => (openId.value = openId.value === id ? null : id)

const LEDGER_PAGE = 50
const ledgerSize = ref(LEDGER_PAGE)
const reasonText = (l) => ({ task: `任务 · ${l.title}`, extra: `其他加分 · ${l.title}` })[l.reason] ?? l.title
const signed = (n) => (n > 0 ? `+${n}` : String(n))

const feedable = computed(() => child.value.hatches.filter((h) => !h.archived && h.level < 10).sort(sorts.slot))
const feedId = ref(null)
function openFeed(hatchId) {
  feedId.value = hatchId
  dialog.value = 'feed'
}

const dialog = ref('') // points | feed | box | gift | edit | play
async function onFeed() {
  dialog.value = ''
  await reload()
  if (child.value.levelUps.length) dialog.value = 'play'
}
async function done() {
  dialog.value = ''
  await reload()
}

const gift = reactive({ spiritId: null, source: '家长赠送', note: '' })
const giving = useAction()
const give = () => giving.run(async () => {
  child.value = await api('POST', `/children/${props.id}/hatches`, gift)
  gift.note = ''
  dialog.value = ''
})

function exportCsv() {
  downloadCsv(`${child.value.nickname}-孵蛋明细.csv`, [
    ['精灵', '属性', '稀有度', '来源', '原因', '获得时间', '等级', '阶段', '状态', '已加积分', '下一级需要', '破壳时间', '满级时间', '孵化槽'],
    ...[...rows.value].sort(sorts.time).map((h) => [
      h.spirit.name, h.spirit.element, h.spirit.rarity, h.source, h.note, fullText(h.obtainedAt), h.level, tierName(h.level), h.status,
      h.growth, h.next ?? '', h.hatchedAt ? upText(h.hatchedAt, fullText) : '', h.maxedAt ? upText(h.maxedAt, fullText) : '', h.slotNo ?? '',
    ]),
  ])
}
</script>

<template>
  <main class="page">
    <nav class="small soft strong crumbs" aria-label="位置"><RouterLink to="/children">小朋友</RouterLink> / {{ child?.nickname }}</nav>
    <p v-if="error" class="error" role="alert">{{ error }} <button type="button" class="btn" @click="reload">重试</button></p>

    <template v-if="child">
      <header class="row wrap">
        <span class="avatar big" aria-hidden="true">{{ [...child.nickname].at(-1) }}</span>
        <div class="who">
          <h1 class="title">{{ child.nickname }}的孵蛋明细</h1>
          <p class="soft">{{ child.grade }} · 登记于 {{ dayText(child.createdAt) }} · <button type="button" class="link" @click="dialog = 'edit'">修改资料</button></p>
        </div>
        <div class="acts">
          <template v-if="child.phase">
            <button type="button" class="btn btn-line" @click="dialog = 'points'">加分</button>
            <button type="button" class="btn btn-line" :disabled="!child.wallet.balance || !feedable.length" @click="openFeed(null)">用积分养蛋</button>
            <button type="button" class="btn btn-yellow" :disabled="child.wallet.balance < child.phase.boxCost" @click="dialog = 'box'">开盲盒</button>
            <button type="button" class="btn btn-line" @click="dialog = 'gift'">送一枚蛋</button>
          </template>
          <button type="button" class="btn btn-main" :disabled="!child.hatches.length" @click="exportCsv">导出 CSV</button>
        </div>
      </header>
      <p v-if="!child.phase" class="soft">{{ child.nickname }}没有参加进行中的阶段，所以现在不能加分、养蛋和开盲盒。<RouterLink to="/phases">去看阶段</RouterLink></p>
      <button v-if="child.levelUps.length" type="button" class="btn up" @click="dialog = 'play'">▶ {{ child.levelUps.length }} 枚蛋升级了，播放动画</button>

      <dl class="stats">
        <div class="panel"><dt>积分余额</dt><dd>{{ formatNumber(child.wallet.balance) }}</dd></div>
        <div class="panel"><dt>累计积分</dt><dd>{{ formatNumber(child.wallet.lifetimeEarned) }}</dd></div>
        <div class="panel"><dt>孵化槽</dt><dd>{{ child.hatches.filter((h) => h.slotNo).length }}<template v-if="child.phase"> / {{ child.phase.maxSlots }}</template></dd></div>
        <div class="panel"><dt>开盒次数</dt><dd>{{ child.boxPulls.length }}</dd></div>
        <div class="panel"><dt>距离保底</dt><dd>{{ child.pityLeft }} 次</dd></div>
        <div class="panel"><dt>SSR / SR / R / N</dt><dd>{{ RARITIES.map((r) => rows.filter((h) => h.spirit.rarity === r).length).join(' / ') }}</dd></div>
      </dl>

      <section class="panel records">
        <div class="tabs" role="group" aria-label="记录类型"><button v-for="t in tabs" :key="t.key" type="button" :aria-pressed="tab === t.key" @click="tab = t.key">{{ t.label }}</button></div>

        <div v-if="tab === 'hatches'" class="stack">
          <div class="chips">
            <button type="button" class="chip" :aria-pressed="!pick.status" @click="pick.status = ''">全部</button>
            <button v-for="x in statuses" :key="x.s" type="button" class="chip" :aria-pressed="pick.status === x.s" @click="pick.status = x.s">{{ x.s }} {{ x.n }}</button>
            <select v-model="pick.element" class="input sel" aria-label="按属性筛选"><option value="">全部属性</option><option v-for="e in Object.keys(palette.elements)" :key="e" :value="e">{{ e }}系</option></select>
            <select v-model="pick.rarity" class="input sel" aria-label="按稀有度筛选"><option value="">全部稀有度</option><option v-for="r in RARITIES" :key="r">{{ r }}</option></select>
            <select v-model="pick.sort" class="input sel" aria-label="排序"><option value="slot">槽里的在前</option><option value="level">按等级</option><option value="time">按获得时间</option></select>
          </div>
          <p v-if="!shown.length" class="soft empty">{{ child.hatches.length ? '没有符合条件的蛋' : '还没有蛋，攒够积分去开盲盒吧' }}</p>
          <ul v-else-if="isPhone" class="stack">
            <li v-for="h in shown" :key="h.id" class="egg">
              <div class="row">
                <SpiritFigure class="pic" :spirit-id="h.spiritId" :level="h.level" aura="none" png still />
                <span class="grow"><b class="strong">{{ h.spirit.name }}</b> <RarityTag :rarity="h.spirit.rarity" /> <b v-if="h.slotNo" class="slot">槽 {{ h.slotNo }}</b><br /><small class="soft">Lv.{{ h.level }} {{ tierName(h.level) }} · {{ h.next ? growthText(h) : '已满级' }} · {{ h.source }} · {{ dayText(h.obtainedAt) }}</small></span>
                <button type="button" class="btn" :aria-expanded="openId === h.id" :aria-label="`${openId === h.id ? '收起' : '展开'}${h.spirit.name}明细`" @click="toggle(h.id)">{{ openId === h.id ? '收起' : '展开' }}</button>
              </div>
              <HatchPanel v-if="openId === h.id" :child="child" :hatch="h" @changed="reload" @feed="openFeed(h.id)" />
            </li>
          </ul>
          <div v-else class="scroll">
            <table>
              <thead><tr><th>精灵</th><th>稀有度</th><th class="hide-md">来源</th><th>获得时间</th><th>等级 · 阶段</th><th>已加积分 / 下一级</th><th>破壳</th><th class="hide-md">满级</th><th>孵化槽</th><th><span class="sr">操作</span></th></tr></thead>
              <tbody>
                <template v-for="h in shown" :key="h.id">
                  <tr>
                    <td><span class="row"><SpiritFigure class="pic" :spirit-id="h.spiritId" :level="h.level" aura="none" png still /><b class="strong">{{ h.spirit.name }}</b></span></td>
                    <td><RarityTag :rarity="h.spirit.rarity" /></td>
                    <td class="hide-md">{{ h.source }}</td>
                    <td>{{ dayText(h.obtainedAt) }}</td>
                    <td>Lv.{{ h.level }} {{ tierName(h.level) }}</td>
                    <td>{{ growthText(h) }}</td>
                    <td>{{ upText(h.hatchedAt, shortDay) }}</td>
                    <td class="hide-md">{{ upText(h.maxedAt, shortDay) }}</td>
                    <td>{{ h.slotNo ? `槽 ${h.slotNo}` : h.archived ? '以前阶段' : '' }}</td>
                    <td><button type="button" class="btn" :aria-expanded="openId === h.id" :aria-label="`${openId === h.id ? '收起' : '展开'}${h.spirit.name}明细`" @click="toggle(h.id)">{{ openId === h.id ? '收起' : '展开' }}</button></td>
                  </tr>
                  <tr v-if="openId === h.id"><td colspan="10"><HatchPanel :child="child" :hatch="h" @changed="reload" @feed="openFeed(h.id)" /></td></tr>
                </template>
              </tbody>
            </table>
          </div>
        </div>

        <template v-else-if="tab === 'pulls'">
          <p v-if="!child.boxPulls.length" class="soft empty">还没有开过盲盒</p>
          <div v-else class="scroll"><table>
            <thead><tr><th>时间</th><th>结果</th><th>稀有度</th><th>抽前保底计数</th><th>积分</th></tr></thead>
            <tbody><tr v-for="p in child.boxPulls" :key="p.id"><td>{{ fullText(p.createdAt) }}</td><td>{{ spiritOf(p.spiritId).name }}</td><td><RarityTag :rarity="p.rarity" /></td><td>{{ p.pityCounterBefore }}</td><td>-{{ p.cost ?? 100 }}</td></tr></tbody>
          </table></div>
        </template>

        <template v-else>
          <p v-if="!child.pointLedger.length" class="soft empty">还没有积分记录</p>
          <div v-else class="scroll"><table>
            <thead><tr><th>时间</th><th>原因</th><th>增减</th><th>余额</th></tr></thead>
            <tbody><tr v-for="l in child.pointLedger.slice(0, ledgerSize)" :key="l.id"><td>{{ fullText(l.createdAt) }}</td><td>{{ reasonText(l) }}</td><td>{{ signed(l.delta) }}</td><td>{{ formatNumber(l.balance) }}</td></tr></tbody>
          </table></div>
          <button v-if="child.pointLedger.length > ledgerSize" type="button" class="link" @click="ledgerSize += LEDGER_PAGE">再看更早的（还有 {{ child.pointLedger.length - ledgerSize }} 条）</button>
        </template>
      </section>

      <PointsDialog v-if="dialog === 'points'" :phase="child.phase" :children="[child]" :cap="child.dailyPointsCap" @close="dialog = ''" @saved="done" />
      <FeedDialog v-if="dialog === 'feed'" :child="{ id: child.id, nickname: child.nickname, balance: child.wallet.balance }" :eggs="feedable" :hatch-id="feedId" @close="dialog = ''" @saved="onFeed" />
      <BoxDialog v-if="dialog === 'box'" :child="{ id: child.id, nickname: child.nickname, balance: child.wallet.balance, pityLeft: child.pityLeft }" :cost="child.phase.boxCost" @opened="reload" @close="dialog = ''" />
      <LevelUpPlayer v-if="dialog === 'play'" :child="child" @done="done" />
      <ChildFormDialog v-if="dialog === 'edit'" :child="child" :grades="child.grades" @close="dialog = ''" @saved="done" />
      <AppDialog v-if="dialog === 'gift'" v-slot="{ close }" label="送一枚蛋" @close="dialog = ''">
        <h2 class="subtitle">送{{ child.nickname }}一枚蛋</h2>
        <form class="stack" @submit.prevent="give">
          <label class="field">送哪一枚<select v-model="gift.spiritId" class="input"><option :value="null">随机一枚 N 级蛋</option><option v-for="s in spirits" :key="s.id" :value="s.id">{{ s.name }}（{{ s.rarity }}）</option></select></label>
          <label class="field">来源<select v-model="gift.source" class="input"><option>家长赠送</option><option>活动奖励</option><option>补发</option></select></label>
          <label class="field">原因<input v-model="gift.note" class="input" type="text" maxlength="40" required placeholder="会记在这枚蛋的明细里" /></label>
          <p class="soft small">不扣积分，也不影响盲盒保底。有空槽会自动放进去。</p>
          <p v-if="giving.error.value" class="error" role="alert">{{ giving.error.value }}</p>
          <div class="row"><button type="button" class="btn grow" @click="close">取消</button><button type="submit" class="btn btn-main grow" :disabled="giving.busy.value">送出</button></div>
        </form>
      </AppDialog>
    </template>
  </main>
</template>

<style scoped>
.who { flex: 1 1 260px; min-width: 0; }
.who h1 { overflow-wrap: anywhere; }
.who .link { min-height: 32px; }
.avatar.big { width: 58px; height: 58px; font-size: 22px; border-width: 3px; }
.acts { display: flex; flex-wrap: wrap; gap: 10px; }
.up { background: #FFF3C4; border-color: #E0B93A; }
.stats { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 12px; margin: 0; }
.stats .panel { padding: 14px 16px; }
dt { font-weight: 700; font-size: 13px; color: var(--ink-soft); }
dd { margin: 0; font: 400 28px/1.3 var(--display); white-space: nowrap; }
.records { padding: 0 14px 14px; }
.tabs { display: flex; gap: 4px; margin: 0 -14px 14px; padding: 0 14px; border-bottom: 1px solid var(--line); overflow-x: auto; }
.tabs button { flex: none; min-height: 48px; padding: 0 14px; border: 0; border-bottom: 3px solid transparent; background: none; font: 900 14px var(--body); }
.tabs button[aria-pressed='true'] { border-color: var(--purple); color: var(--purple); }
.sel { width: auto; font-size: 14px; }
.pic { flex: none; width: 48px; }
.egg { display: flex; flex-direction: column; gap: 10px; padding: 12px; border: 1px solid var(--line); border-radius: 14px; }
.slot { color: #8A5200; font-size: 13px; }
@media (max-width: 1279px) { .stats { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
@media (max-width: 767px) {
  .crumbs { display: none; }
  .stats { grid-template-columns: 1fr 1fr; gap: 8px; }
  .stats .panel { padding: 10px 12px; }
  dd { font-size: 24px; }
  .acts { flex-basis: 100%; }
  .acts .btn { flex: 1 1 40%; }
}
</style>
