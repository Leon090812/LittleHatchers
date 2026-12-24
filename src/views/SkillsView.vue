<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import BattleStage from '../components/BattleStage.vue'
import { useData } from '../lib/api.js'
import { FIRST_SKILL_LEVEL, formatNumber, SIGNATURE_LEVEL, signatureOf, skillDescription, spiritOf, spirits, tierName, timelineOf } from '../lib/catalog.js'
import { isPhone } from '../lib/screen.js'

const props = defineProps({ spiritId: { type: String, required: true } })
const route = useRoute()
const router = useRouter()
const spirit = spiritOf(Number(props.spiritId)) ?? spirits[0]
// 没达到的等级不给看。从小朋友的明细进来，看这位小朋友养到了几级；从图鉴进来，看全部小朋友里最高的
const { data, error } = useData(route.query.child ? `/children/${route.query.child}` : '/children')
const best = computed(() => {
  if (!data.value) return {}
  if (!route.query.child) return data.value.bestLevels ?? {}
  return { [spirit.id]: Math.max(0, ...data.value.hatches.filter((h) => h.spiritId === spirit.id).map((h) => h.level)) }
})
const max = computed(() => best.value[spirit.id] ?? 0)
const choices = computed(() => spirits.filter((s) => s.id === spirit.id || best.value[s.id] >= FIRST_SKILL_LEVEL))
// 从明细进来时，先停在那边选中的一级
const level = ref(Math.min(10, Math.max(FIRST_SKILL_LEVEL, Number(route.query.level) || FIRST_SKILL_LEVEL)))
watch(max, (m) => m >= FIRST_SKILL_LEVEL && (level.value = Math.min(level.value, m)))
const signature = ref(false)
const playing = ref(false)
const stage = ref(null)

const allLevels = Array.from({ length: 8 }, (_, i) => i + FIRST_SKILL_LEVEL)
const pickLevel = (lv) => {
  level.value = lv
  signature.value = false
}
const info = computed(() => {
  if (signature.value) {
    const s = signatureOf(spirit.id)
    return { title: s.name, sub: `Lv.${SIGNATURE_LEVEL} ${spirit.formNames[SIGNATURE_LEVEL - 1]} 的招牌技`, desc: s.desc, power: null, foe: '错题怪' }
  }
  const t = timelineOf(level.value)
  return {
    title: spirit.skills[level.value - 1],
    sub: `Lv.${level.value} ${tierName(level.value)} · ${spirit.formNames[level.value - 1]}`,
    desc: skillDescription(spirit, level.value),
    power: t.damage,
    foe: t.foe,
  }
})
const castLabel = computed(() => (playing.value ? '释放中…' : stage.value?.failed ? '特效加载失败，请刷新' : '释放技能'))
</script>

<template>
  <main class="page show">
    <div class="between wrap">
      <h1 class="title" :class="{ sr: isPhone }">技能演示</h1>
      <select v-if="!route.query.child" class="input sel" aria-label="选择精灵" :value="spirit.id" :disabled="playing" @change="router.replace(`/skills/${$event.target.value}`)"><option v-for="s in choices" :key="s.id" :value="s.id">{{ s.name }}（{{ s.rarity }}）</option></select>
    </div>

    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-if="data && max < FIRST_SKILL_LEVEL" class="soft">还没有小朋友把{{ spirit.name }}养到 Lv.{{ FIRST_SKILL_LEVEL }}，破壳后才能看它的技能。</p>
    <template v-if="data && max >= FIRST_SKILL_LEVEL">
      <BattleStage ref="stage" :spirit-id="spirit.id" :level="level" :signature="signature" @playing="playing = $event" />

      <div class="levels" role="group" aria-label="选择技能等级">
        <button v-for="lv in allLevels" :key="lv" type="button" class="chip" :aria-pressed="!signature && lv === level" :aria-label="`Lv.${lv} ${lv > max ? '还没达到' : tierName(lv)}`" :disabled="playing || lv > max" @click="pickLevel(lv)"><span>Lv.{{ lv }}</span><small>{{ lv > max ? '?' : tierName(lv) }}</small></button>
        <button type="button" class="chip wide" :aria-pressed="signature" :disabled="playing || max < SIGNATURE_LEVEL" @click="signature = true">招牌技 · {{ max < SIGNATURE_LEVEL ? `Lv.${SIGNATURE_LEVEL} 解锁` : signatureOf(spirit.id).name }}</button>
      </div>

      <button type="button" class="btn btn-big" :disabled="playing || !stage?.ready" @click="stage.cast()">{{ castLabel }}</button>

      <section class="night">
        <p class="small dim">{{ spirit.name }} · {{ spirit.element }}系 · {{ spirit.rarity }}</p>
        <p class="small dim">{{ info.sub }}</p>
        <h2>「{{ info.title }}」</h2>
        <p>{{ info.desc }}</p>
        <p class="small dim"><template v-if="info.power">伤害 {{ formatNumber(info.power) }} · </template>对手：{{ info.foe }}</p>
      </section>
    </template>
  </main>
</template>

<style scoped>
.show { max-width: 1048px; }
.sel { width: auto; }
.levels { display: grid; grid-template-columns: repeat(8, 1fr); gap: 8px; }
.levels .chip { min-height: 52px; padding: 0 4px; border-radius: 12px; }
.levels .chip span, .levels .chip small { display: block; }
.levels .chip small { font-size: 12px; }
.levels .wide { grid-column: 1 / -1; min-height: 44px; }
.night { padding: 18px 16px; border-radius: 16px; background: var(--night); color: #E6E1F2; display: flex; flex-direction: column; gap: 6px; }
.night h2 { font: 400 32px/1.25 var(--display); color: #FFE066; margin-left: -.4em; }
.dim { color: #CFC8E8; font-weight: 700; }
@media (max-width: 767px) { .levels { grid-template-columns: repeat(4, 1fr); } }
</style>
