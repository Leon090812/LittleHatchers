<script setup>
// 一枚蛋的展开内容：升级记录（每一级的形象、技能特效）、成长流水、换槽
import { computed, nextTick, ref } from 'vue'
import { api, useAction } from '../lib/api.js'
import { cardClass, cardVars, FIRST_SKILL_LEVEL, formatNumber, levels, SIGNATURE_LEVEL, signatureOf, skillDescription, spiritOf, thresholdsOf, timelineOf } from '../lib/catalog.js'
import { isPhone } from '../lib/screen.js'
import { shortDay, shortText } from '../lib/time.js'
import { progressOf } from '../../shared/rules.js'
import BattleStage from './BattleStage.vue'
import LevelUpDialog from './LevelUpDialog.vue'
import SpiritFigure from './SpiritFigure.vue'

const props = defineProps({ child: { type: Object, required: true }, hatch: { type: Object, required: true } })
const emit = defineEmits(['changed', 'feed'])
const { busy, error, run } = useAction()
const spirit = computed(() => spiritOf(props.hatch.spiritId))
const tiers = computed(() => levels.tiers.map((t) => {
  const up = props.hatch.levelUps.find((l) => l.level === t.level)
  return { ...t, done: t.level <= props.hatch.level, text: t.level <= props.hatch.level ? (up?.at ? `${shortDay(up.at)} 达成` : '已达成') : `${formatNumber(thresholdsOf(spirit.value)[t.level - 1])} 分解锁` }
}))

// 升级记录里选中的一级，没达到的不给看，留个惊喜。1–2 级还是蛋，只有形象和升级动画；3 级起能放技能
const level = ref(props.hatch.level)
const signature = ref(false)
const playing = ref(false)
const replay = ref(false)
const stage = ref(null)
const preview = ref(null)
const hasSkill = computed(() => level.value >= FIRST_SKILL_LEVEL)
const picked = computed(() => tiers.value[level.value - 1])
const skill = computed(() => {
  if (!hasSkill.value) return null
  if (signature.value) return { title: signatureOf(spirit.value.id).name, desc: signatureOf(spirit.value.id).desc }
  return { title: spirit.value.skills[level.value - 1], desc: skillDescription(spirit.value, level.value), power: timelineOf(level.value).damage }
})
async function show(lv, sig = false) {
  if (playing.value || lv > props.hatch.level) return
  level.value = lv
  signature.value = sig
  await nextTick()
  preview.value.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  stage.value?.cast()
}

const PAGE = 10
const size = ref(PAGE)
const logs = computed(() => props.hatch.growthLogs.toReversed())
// 早期记录是加分时自动平分的，注明一下
const sourceText = (l) => (l.sharedAmong > 1 ? `${l.title}（${l.points} 分 ${l.sharedAmong} 枚平分）` : l.title)
const left = computed(() => progressOf(props.hatch.growth, thresholdsOf(spirit.value)))

const slots = computed(() => {
  if (!props.child.phase || props.hatch.archived || props.hatch.level >= 10) return []
  return Array.from({ length: props.child.phase.maxSlots }, (_, i) => {
    const h = props.child.hatches.find((x) => x.slotNo === i + 1)
    return { no: i + 1, label: h && h.id !== props.hatch.id ? `${i + 1} 号槽（换下${spiritOf(h.spiritId).name}）` : `${i + 1} 号槽` }
  })
})
const move = (event) => run(async () => {
  const no = Number(event.target.value)
  try {
    if (no) await api('POST', `/children/${props.child.id}/slots/${no}`, { hatchId: props.hatch.id })
    else await api('DELETE', `/children/${props.child.id}/slots/${props.hatch.slotNo}`)
    emit('changed')
  } catch (err) {
    event.target.value = props.hatch.slotNo ?? 0
    throw err
  }
})
</script>

<template>
  <div class="hatch">
    <div class="between wrap">
      <b class="strong">{{ spirit.name }} · 升级记录</b>
      <span class="row wrap">
        <label v-if="slots.length" class="row small strong">孵化槽<select class="input" :value="hatch.slotNo ?? 0" :disabled="busy" @change="move"><option :value="0">不在槽里</option><option v-for="s in slots" :key="s.no" :value="s.no">{{ s.label }}</option></select></label>
        <RouterLink v-if="hatch.level >= FIRST_SKILL_LEVEL" :to="{ path: `/skills/${hatch.spiritId}`, query: { level, child: child.id } }" class="btn">全屏技能演示</RouterLink>
      </span>
    </div>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-if="hatch.note" class="small soft">{{ hatch.source }}原因：{{ hatch.note }}</p>
    <p v-if="hatch.archived" class="small soft">这是以前阶段的蛋，只留作记录。</p>
    <div v-if="left.next && !hatch.archived" class="row wrap need">
      <span class="grow">已加 <b class="strong">{{ formatNumber(hatch.growth) }}</b> 积分，再加 <b class="strong">{{ formatNumber(left.remaining) }}</b> 升到 Lv.{{ hatch.level + 1 }}<span class="bar"><span :style="{ transform: `scaleX(${left.percent / 100})` }" /></span></span>
      <button v-if="child.phase" type="button" class="btn btn-main" :disabled="!child.wallet.balance" @click="$emit('feed')">{{ child.wallet.balance ? '用积分养它' : '没有积分了' }}</button>
    </div>
    <p class="small soft">点已达成的等级，看它的形象和特效；后面的等级到了才揭晓。</p>
    <ol class="tiers" aria-label="升级记录">
      <li v-for="t in tiers" :key="t.level">
        <button type="button" class="tier" :class="t.done ? cardClass(t.level) : 'todo'" :style="t.done ? cardVars(t.level) : null" :aria-pressed="t.level === level" :aria-disabled="playing" :disabled="!t.done" @click="show(t.level)">
          <SpiritFigure v-if="t.done" :spirit-id="hatch.spiritId" :level="t.level" aura="lite" png still />
          <span v-else class="mystery" aria-hidden="true">?</span>
          <b>Lv.{{ t.level }} {{ t.name }}</b>
          <span>{{ t.text }}</span>
        </button>
      </li>
    </ol>
    <div ref="preview" class="preview">
      <BattleStage v-if="hasSkill" ref="stage" :spirit-id="hatch.spiritId" :level="level" :signature="signature" @playing="playing = $event" />
      <div v-else class="egg-stage" :style="cardVars(level)"><SpiritFigure :spirit-id="hatch.spiritId" :level="level" /></div>
      <div class="info">
        <p class="small soft">Lv.{{ level }} {{ picked.name }} · {{ picked.text }}</p>
        <h3>{{ spirit.formNames[level - 1] }}</h3>
        <template v-if="skill">
          <p><b class="strong">{{ signature ? '招牌技' : '技能' }}「{{ skill.title }}」</b><template v-if="skill.power"> 伤害 {{ formatNumber(skill.power) }}</template></p>
          <p class="small soft">{{ skill.desc }}</p>
        </template>
        <p v-else class="small soft">还是一枚蛋，Lv.{{ FIRST_SKILL_LEVEL }} 破壳后学会第一个技能。</p>
        <div class="row wrap">
          <button v-if="skill" type="button" class="btn btn-yellow" :disabled="playing || !stage?.ready" @click="show(level)">{{ playing ? '释放中…' : stage?.failed ? '特效加载失败，请刷新' : '释放技能' }}</button>
          <button v-if="level >= SIGNATURE_LEVEL" type="button" class="btn" :disabled="playing || !stage?.ready" @click="show(level, true)">招牌技</button>
          <button v-if="level > 1" type="button" class="btn" :disabled="playing" @click="replay = true">升级动画</button>
        </div>
      </div>
    </div>
    <LevelUpDialog v-if="replay" :event="{ spiritId: hatch.spiritId, from: level - 1, to: level }" :nickname="child.nickname" @close="replay = false" />
    <b class="strong">成长流水</b>
    <p v-if="!logs.length" class="small soft">还没有成长流水，用积分养它就会成长。</p>
    <ul v-else-if="isPhone">
      <li v-for="l in logs.slice(0, size)" :key="l.id" class="log"><span class="soft">{{ shortText(l.createdAt) }}</span><span class="grow">{{ sourceText(l) }}</span><b class="strong">+{{ l.delta }}</b></li>
    </ul>
    <div v-else class="scroll">
      <table>
        <thead><tr><th>时间</th><th>来源</th><th>加了积分</th><th>累计</th></tr></thead>
        <tbody><tr v-for="l in logs.slice(0, size)" :key="l.id"><td>{{ shortText(l.createdAt) }}</td><td>{{ sourceText(l) }}</td><td>+{{ l.delta }}</td><td>{{ l.growthAfter == null ? '—' : formatNumber(l.growthAfter) }}</td></tr></tbody>
      </table>
    </div>
    <button v-if="logs.length > size" type="button" class="link" @click="size += PAGE * 2">再看更早的（还有 {{ logs.length - size }} 条）</button>
  </div>
</template>

<style scoped>
.hatch { display: flex; flex-direction: column; gap: 12px; padding: 14px 16px; border: 1px solid var(--line); border-radius: 12px; background: #FBF9F4; white-space: normal; }
.hatch select { width: auto; max-width: 220px; }
.need { padding: 10px 12px; border-radius: 12px; background: #F1EAFB; }
.need .bar { display: block; margin-top: 8px; }
.tiers { display: grid; grid-template-columns: repeat(10, minmax(0, 1fr)); gap: 8px; }
.tier { position: relative; width: 100%; height: 100%; display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 6px 4px 8px; border: 1px solid var(--line); border-radius: 12px; background: var(--card-bg); color: var(--card-text); font-size: 12px; text-align: center; overflow: hidden; cursor: pointer; }
.tier span { color: var(--card-sub); }
.tier.todo { border: 1px dashed #8E86A8; background: #EFEBF5; color: var(--ink-soft); cursor: default; }
.tier.todo span { color: inherit; }
.tier .mystery { width: 100%; aspect-ratio: 1; display: grid; place-items: center; font: 400 56px/1 var(--display); opacity: .55; }
.tier[aria-pressed='true'] { outline: 3px solid var(--purple); outline-offset: 1px; }
.preview { max-width: 960px; display: grid; grid-template-columns: minmax(0, 3fr) minmax(0, 2fr); gap: 16px; align-items: center; }
.egg-stage { aspect-ratio: 25 / 16; display: flex; justify-content: center; border: 3px solid var(--ink); border-radius: 24px; background: var(--card-bg); overflow: hidden; }
.egg-stage :deep(.figure) { width: auto; height: 100%; }
.info { display: flex; flex-direction: column; gap: 8px; }
.info h3 { font: 400 26px/1.2 var(--display); }
.hatch table { width: auto; min-width: 480px; }
.link { align-self: flex-start; }
.log { display: flex; gap: 8px; padding: 8px 0; border-bottom: 1px solid #EDE8DD; font-size: 13px; }
@media (max-width: 1279px) { .tiers { grid-template-columns: repeat(5, minmax(0, 1fr)); } }
@media (max-width: 767px) { .tiers { grid-template-columns: repeat(3, minmax(0, 1fr)); } .hatch { padding: 12px; } .preview { grid-template-columns: minmax(0, 1fr); } }
</style>
