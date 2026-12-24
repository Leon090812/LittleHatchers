<script setup>
// 一只精灵：光环层 + 形态图 + 前景粒子层。宽度由外层决定，内部全部按比例缩放。
import { computed } from 'vue'
import auras from '../generated/auras.json'
import { asset, levels, spiritOf } from '../lib/catalog.js'

const props = defineProps({
  spiritId: { type: Number, required: true },
  level: { type: Number, required: true },
  /** full：全部动态层；lite：列表用，只留光晕；none：不要光环 */
  aura: { type: String, default: 'full' },
  /** 列表用 PNG，详情和舞台用 SVG */
  png: Boolean,
  still: Boolean,
})

const spirit = computed(() => spiritOf(props.spiritId))
const src = computed(() => {
  const path = spirit.value.assets.forms[props.level - 1]
  return asset(props.png ? path.replace(/\.svg$/, '.png') : path)
})
// 形态图画布 260×260，造型本体宽 200（蛋宽 160），四周留了翅膀外扩的边。
// 这里换算成占舞台的百分比，让本体落在地面线（舞台底部往上 4%）上。
const formStyle = computed(() => {
  const scale = levels.displayScale[props.level] * 100
  const unit = scale / (props.level <= 2 ? 160 : 200)
  const below = props.level <= 2 ? 29 : 30
  return { width: `${260 * unit}%`, left: `${50 - 130 * unit}%`, bottom: `${4 - below * unit}%` }
})
const motion = computed(() => (props.still ? '' : props.level === 1 ? 'wob' : props.level === 2 ? 'shake' : 'bob'))
const look = computed(() => (props.aura === 'none' ? null : auras[props.spiritId][props.level] ?? null))
const full = computed(() => props.aura === 'full' && look.value)

const glowInset = { 5: 20, 6: 14, 7: 10, 8: 6, 9: 3, 10: 0 }
const rays = computed(() => {
  if (!full.value || props.level < 9) return null
  const count = props.level === 10 ? 20 : 12
  return {
    angles: Array.from({ length: count }, (_, i) => (360 / count) * i),
    color: props.level === 10 ? '#FFFFFF' : '#FFE7A3',
    opacity: props.level === 10 ? 0.45 : 0.3,
    cls: props.level === 10 ? 'spin-fast' : 'spin',
  }
})
const orbit = computed(() =>
  (full.value?.orbit ?? []).map((color, i, all) => {
    const a = (2 * Math.PI * i) / all.length
    return { color, x: 100 + 88 * Math.cos(a), y: 100 + 88 * Math.sin(a) }
  }),
)
</script>

<template>
  <div class="figure">
    <template v-if="look">
      <div v-if="look.glow" class="glow" :class="{ pulse: level >= 6 && !still }" :style="{ inset: `${glowInset[level]}%`, '--glow': look.glow, opacity: level === 5 ? 0.55 : 0.85 }" />
      <svg v-if="rays" :class="['layer', rays.cls]" viewBox="-100 -100 200 200" aria-hidden="true">
        <polygon v-for="a in rays.angles" :key="a" points="0,0 -8,-100 8,-100" :fill="rays.color" :opacity="rays.opacity" :transform="`rotate(${a})`" />
      </svg>
      <div v-if="full && level === 10" class="hue rainbow" />
      <svg v-if="full && look.rings[0]" class="layer spin-fast" viewBox="0 0 200 200" aria-hidden="true">
        <circle cx="100" cy="100" r="94" fill="none" :stroke="look.rings[0]" stroke-width="3" stroke-dasharray="3 12" stroke-linecap="round" />
      </svg>
      <svg v-if="full && look.rings[1]" class="layer spin-rev" viewBox="0 0 200 200" aria-hidden="true">
        <circle cx="100" cy="100" r="82" fill="none" :stroke="look.rings[1]" stroke-width="2.5" stroke-dasharray="22 10" opacity=".85" />
      </svg>
    </template>
    <div class="layer" :class="motion">
      <img class="form" :src="src" :style="formStyle" :alt="`${spirit.name} Lv.${level} ${spirit.formNames[level - 1]}`" :loading="png ? 'lazy' : 'eager'" draggable="false" />
    </div>
    <template v-if="full">
      <svg class="layer orbit" viewBox="0 0 200 200" aria-hidden="true">
        <circle v-for="(o, i) in orbit" :key="i" :cx="o.x" :cy="o.y" :r="4 + level * 0.4" :fill="o.color" stroke="#fff" stroke-width="2" />
      </svg>
      <svg v-for="(s, i) in look.stars" :key="i" class="twinkle star" viewBox="0 0 20 20" aria-hidden="true" :style="{ width: `${s.size}%`, left: `${s.x}%`, top: `${s.y}%`, animationDelay: `${s.delay}s` }">
        <path d="M10 0 L12.5 7.5 L20 10 L12.5 12.5 L10 20 L7.5 12.5 L0 10 L7.5 7.5 Z" :fill="s.color" />
      </svg>
    </template>
  </div>
</template>

<style scoped>
.figure { position: relative; width: 100%; aspect-ratio: 1; pointer-events: none; }
.layer { position: absolute; inset: 0; width: 100%; height: 100%; }
.form { position: absolute; max-width: none; aspect-ratio: 1; }
.glow { position: absolute; border-radius: 50%; background: radial-gradient(circle, var(--glow) 0%, transparent 68%); }
.rainbow { position: absolute; inset: 6%; border-radius: 50%; background: conic-gradient(#FF6FA5, #FFD84A, #5CC46F, #3DA9FC, #9B5DE5, #FF6FA5); opacity: .75; filter: blur(16px); }
.star { position: absolute; }
</style>
