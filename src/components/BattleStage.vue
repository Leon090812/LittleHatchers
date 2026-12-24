<script setup>
// 技能舞台：背景 → 精灵 → 怪兽（外/中/内三层）→ 特效 → 文字。
// 时长、命中、血量、烟雾、受击全部读 skill_timeline.json / signature_skills.json；
// 出招的画面片段由 scripts/sync-design.mjs 从设计原型提取（src/generated/fx）。
import { computed, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue'
import { palette, signatureOf, SIGNATURE_LEVEL, spiritOf, timelineOf } from '../lib/catalog.js'
import SpiritFigure from './SpiritFigure.vue'

const props = defineProps({
  spiritId: { type: Number, required: true },
  level: { type: Number, required: true },
  signature: Boolean,
})
const emit = defineEmits(['playing'])

const fxFiles = import.meta.glob('../generated/fx/*.json', { import: 'default' })
const loadFx = (id) => fxFiles[`../generated/fx/${String(id).padStart(2, '0')}.json`]()

const spirit = computed(() => spiritOf(props.spiritId))
const figureLevel = computed(() => (props.signature ? SIGNATURE_LEVEL : props.level))
// 两套原型的舞台尺寸不同，坐标都按原稿写，再整体缩放
const layout = computed(() =>
  props.signature
    ? { w: 416, h: 250, figure: { left: 10, bottom: 11, size: 170 }, monster: { left: 270, top: 114, size: 110 }, hp: { left: 271, top: 92, width: 110, height: 12 }, smoke: { left: 280, top: 133, size: 32 } }
    : { w: 1000, h: 640, figure: { left: 50, bottom: 70, size: 300 }, monster: { left: 730, top: 370, size: 200 }, hp: { left: 740, top: 330, width: 180, height: 16 }, smoke: { left: 777, top: 417, size: 46 } },
)

const tint = computed(() => palette.elements[spirit.value.element].hitTint)
const timing = computed(() => {
  if (!props.signature) {
    const t = timelineOf(props.level)
    // JSON 里按雷系写（zap 触电、char 烧焦），其他属性换成自己的受击变色
    const after = tint.value === 'burn' ? 'char' : tint.value
    const inner = t.monsterAnim.inner.replace(/\bzap\b/g, tint.value)
    return {
      ...t,
      outer: t.monsterAnim.outer,
      middle: t.monsterAnim.middle,
      inner: tint.value === 'zap' ? inner : inner.replace(/\bchar\b/g, after),
      dizzyAt: t.monsterAnim.dizzyAtSec,
    }
  }
  const s = signatureOf(props.spiritId)
  const at = (offset) => `${(s.impactSec + offset).toFixed(2)}s`
  return {
    ...s,
    outer: s.heavy ? `knock 1.2s ease-out ${at(0.1)}` : `knockS .7s ease-out ${at(0.5)}`,
    middle: s.heavy ? `squash .6s ease-out ${at(0)}` : `jitter .07s linear ${at(0)} 12`,
    inner: `whiteflash .2s linear ${at(0)}, ${tint.value} 1.2s linear ${at(0.2)}`,
    damage: fx.value?.signatureDamage,
    dizzyAt: null,
    screenShake: false,
  }
})
const boss = computed(() => !props.signature && props.level >= 7)

const fx = shallowRef(null)
const failed = ref(false)
const playing = ref(false)
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
const still = ref(false)
let timer

const skillName = computed(() => spirit.value.skills[props.level - 1])
const fxHtml = computed(() => {
  if (!fx.value) return ''
  const html = props.signature ? fx.value.signature : fx.value.levels[props.level]
  return html.replace('{{ damage }}', timing.value.damage).replace('{{ ult }}', skillName.value)
})
const smokes = computed(() =>
  timing.value.smokeSec.flatMap((sec) =>
    [0, 1, 2].map((i) => ({ key: `${sec}-${i}`, dx: i * 30, dy: i === 1 ? -10 : 0, delay: `${(sec + i * 0.12).toFixed(2)}s` })),
  ),
)

const anim = (value) => (playing.value && !still.value && value ? { animation: value } : null)

watch(
  () => props.spiritId,
  async (id) => {
    fx.value = null
    failed.value = false
    try {
      const data = await loadFx(id)
      if (props.spiritId === id) fx.value = data
    } catch {
      if (props.spiritId === id) failed.value = true
    }
  },
  { immediate: true },
)

/** 释放技能。特效层只在播放期间挂载，所以每次都从头播。 */
function cast() {
  if (playing.value || !fx.value) return
  still.value = reduced.matches
  playing.value = true
  emit('playing', true)
  timer = setTimeout(stop, timing.value.durationMs)
}
function stop() {
  clearTimeout(timer)
  playing.value = false
  emit('playing', false)
}
defineExpose({ cast, ready: computed(() => !!fx.value), failed })

const box = ref(null)
const scale = ref(0)
const resize = new ResizeObserver(([entry]) => (scale.value = entry.contentRect.width / layout.value.w))
onMounted(() => resize.observe(box.value))
onUnmounted(() => {
  resize.disconnect()
  clearTimeout(timer)
})
watch(layout, (l) => (scale.value = box.value.clientWidth / l.w))
const px = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, `${v}px`]))
</script>

<template>
  <div ref="box" class="box" :style="{ aspectRatio: `${layout.w} / ${layout.h}` }">
    <div class="stage" :style="{ width: `${layout.w}px`, height: `${layout.h}px`, transform: `scale(${scale})` }">
      <div class="fill" :class="playing && !still && timing.screenShake ? (level >= 9 ? 'quake-big' : 'quake') : ''">
        <svg class="fill" viewBox="0 0 416 250" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 214 H416 V250 H0 Z" fill="#332C55" />
          <circle cx="40" cy="40" r="1.4" fill="#fff" opacity=".5" /><circle cx="200" cy="24" r="1.1" fill="#fff" opacity=".5" /><circle cx="360" cy="56" r="1.4" fill="#fff" opacity=".4" />
        </svg>
        <div class="abs" :class="playing && !still ? (!signature && level === 10 ? 'ascend' : 'casting') : ''" :style="{ left: `${layout.figure.left}px`, bottom: `${layout.figure.bottom}px`, width: `${layout.figure.size}px` }">
          <SpiritFigure :spirit-id="spiritId" :level="figureLevel" :aura="signature ? 'none' : 'full'" />
        </div>
        <div class="abs" :style="{ left: `${layout.monster.left}px`, top: `${layout.monster.top}px`, width: `${layout.monster.size}px`, height: `${layout.monster.size}px` }">
          <div class="fill mon-o" :style="anim(timing.outer)">
            <div class="fill mon-m foe" :style="anim(timing.middle)">
              <div class="mon-i" :style="anim(timing.inner)">
                <img :src="boss ? '/assets/effects/misc/boss.svg' : '/assets/effects/misc/monster.svg'" :width="boss ? 200 : signature ? 110 : 140" :alt="boss ? '错题大魔王' : '错题怪'" draggable="false" />
              </div>
            </div>
            <div v-if="playing && !still && timing.dizzyAt != null" class="fill fx-appear" :style="{ animationDelay: `${timing.dizzyAt}s` }" aria-hidden="true">
              <div class="halo"><svg class="orbit" viewBox="0 0 100 100" width="100" height="100"><path v-for="p in ['90 50', '30 84.6', '30 15.4']" :key="p" :transform="`translate(${p})`" d="M0 -9 L2.6 -2.6 L9 0 L2.6 2.6 L0 9 L-2.6 2.6 L-9 0 L-2.6 -2.6 Z" fill="#FFE066" stroke="#2B2340" stroke-width="1.5" /></svg></div>
              <svg class="fill" viewBox="0 0 200 200"><g v-for="x in [77.5, 122.5]" :key="x" :transform="`translate(${x} 117.5)`"><circle r="12" fill="#6B5A8E" /><path d="M0 0 m-1 0 a1 1 0 0 1 2 0 a3 3 0 0 1 -5 0 a5 5 0 0 1 9 0 a7 7 0 0 1 -13 0" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" /></g></svg>
            </div>
          </div>
        </div>

        <template v-if="playing">
          <!-- 片段来自本项目自己的设计素材，不含用户输入 -->
          <div v-if="!still" class="fill" aria-hidden="true" v-html="fxHtml" />
          <span v-else class="abs hit-number" :class="{ tiny: signature }">-{{ timing.damage }}</span>
          <template v-if="!still">
            <div v-for="s in smokes" :key="s.key" class="fx-smoke smoke" :style="{ left: `${layout.smoke.left + s.dx}px`, top: `${layout.smoke.top + s.dy}px`, width: `${layout.smoke.size}px`, height: `${layout.smoke.size}px`, animationDelay: s.delay }" />
          </template>
          <div class="hp" :style="px(layout.hp)">
            <template v-if="!still">
              <div class="fx-lag lag" :style="{ '--to': timing.hpLeft, animationDelay: `${timing.impactSec + 0.35}s` }" />
              <div class="fx-drain left" :style="{ '--to': timing.hpLeft, animationDelay: `${timing.impactSec}s` }" />
            </template>
            <div v-else class="left" :style="{ width: timing.hpLeft }" />
          </div>
        </template>
      </div>
    </div>
  </div>
</template>

<style scoped>
.box { position: relative; width: 100%; border: 3px solid var(--ink); border-radius: 24px; background: #1C1834; overflow: hidden; }
.stage { position: absolute; left: 0; top: 0; transform-origin: 0 0; }
.fill { position: absolute; inset: 0; width: 100%; height: 100%; }
.abs { position: absolute; }
.foe { display: flex; align-items: flex-end; justify-content: center; }
.halo { position: absolute; left: 50px; top: -6px; transform: scaleY(.38); }
.smoke { position: absolute; border: 3px solid var(--ink); border-radius: 50%; background: #8E86A8; }
.hp { position: absolute; border: 3px solid var(--ink); border-radius: 999px; background: #3E3670; overflow: hidden; }
.hp > div { position: absolute; left: 0; top: 0; height: 100%; }
.lag { background: #FF6B6B; }
.left { background: #6BE07B; }
.hit-number { left: 740px; top: 250px; font: 900 60px/1 var(--body); color: #FF6B6B; -webkit-text-stroke: 2px var(--ink); }
.hit-number.tiny { left: 290px; top: 56px; font-size: 30px; }
</style>
