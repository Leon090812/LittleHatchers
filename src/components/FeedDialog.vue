<script setup>
// 养蛋：小朋友自己选一枚蛋，把积分余额加进去。1 积分就是 1 点成长，加了不能拿回。
import { computed, ref, watch } from 'vue'
import { api, useAction } from '../lib/api.js'
import { formatNumber, spiritOf, thresholdsOf } from '../lib/catalog.js'
import { levelOf, MAX_LEVEL, progressOf } from '../../shared/rules.js'
import AppDialog from './AppDialog.vue'
import RarityTag from './RarityTag.vue'
import SpiritFigure from './SpiritFigure.vue'

const props = defineProps({
  child: { type: Object, required: true }, // { id, nickname, balance }
  eggs: { type: Array, required: true }, // 还没满级的蛋
  hatchId: { type: String, default: null },
})
const emit = defineEmits(['close', 'saved'])
const { busy, error, run } = useAction()

const picked = ref(props.hatchId ?? (props.eggs.length === 1 ? props.eggs[0].id : null))
const points = ref('')
const table = (h) => thresholdsOf(spiritOf(h.spiritId))
const list = computed(() => props.eggs.map((h) => ({ ...h, spirit: spiritOf(h.spiritId), ...progressOf(h.growth, table(h)) })))
const egg = computed(() => list.value.find((h) => h.id === picked.value))
const max = computed(() => (egg.value ? Math.min(props.child.balance, table(egg.value)[MAX_LEVEL - 1] - egg.value.growth) : 0))
const quick = computed(() => {
  const { remaining, level } = egg.value
  return [
    remaining <= max.value && { n: remaining, label: `升到 Lv.${level + 1}（${formatNumber(remaining)}）` },
    ...[10, 50].filter((n) => n < max.value && n !== remaining).map((n) => ({ n, label: String(n) })),
    max.value !== remaining && { n: max.value, label: `最多（${formatNumber(max.value)}）` },
  ].filter(Boolean)
})
const valid = computed(() => Number.isInteger(points.value) && points.value >= 1 && points.value <= max.value)
const after = computed(() => {
  const growth = egg.value.growth + points.value
  const level = levelOf(growth, table(egg.value))
  const left = progressOf(growth, table(egg.value)).remaining
  return level > egg.value.level ? `会升到 Lv.${level}` : `离 Lv.${level + 1} 还差 ${formatNumber(left)} 分`
})
watch(picked, () => (points.value = ''))

const save = () => run(async () => {
  await api('POST', `/children/${props.child.id}/hatches/${picked.value}/feed`, { points: points.value })
  emit('saved')
})
</script>

<template>
  <AppDialog v-slot="{ close }" label="用积分养蛋" @close="$emit('close')">
    <h2 class="subtitle">{{ child.nickname }}用积分养蛋</h2>
    <p>有 <b class="strong">{{ formatNumber(child.balance) }}</b> 积分，想加给哪一枚？</p>
    <form class="stack" @submit.prevent="save">
      <div class="eggs" role="group" aria-label="选择蛋">
        <button v-for="h in list" :key="h.id" type="button" class="btn pick" :aria-pressed="h.id === picked" @click="picked = h.id">
          <SpiritFigure class="pic" :spirit-id="h.spiritId" :level="h.level" aura="none" png still />
          <span class="grow left">{{ h.spirit.name }} <RarityTag :rarity="h.spirit.rarity" /><br /><small class="soft">Lv.{{ h.level }} · 离 Lv.{{ h.level + 1 }} 还差 {{ formatNumber(h.remaining) }} 分</small></span>
        </button>
      </div>
      <template v-if="egg">
        <label class="field">加多少积分<input v-model.number="points" class="input" type="number" inputmode="numeric" min="1" :max="max" step="1" required /></label>
        <div class="chips"><button v-for="q in quick" :key="q.label" type="button" class="chip" :aria-pressed="points === q.n" @click="points = q.n">{{ q.label }}</button></div>
        <p v-if="valid" class="soft small" role="status">{{ egg.spirit.name }}{{ after }}，还剩 {{ formatNumber(child.balance - points) }} 积分。加进去就不能拿回来了。</p>
      </template>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <div class="row">
        <button type="button" class="btn grow" @click="close">取消</button>
        <button type="submit" class="btn btn-main grow" :disabled="busy || !egg || !valid">加给它</button>
      </div>
    </form>
  </AppDialog>
</template>

<style scoped>
.eggs { display: flex; flex-direction: column; gap: 8px; max-height: 300px; padding: 3px; margin: -3px; overflow: auto; }
.pick { flex: none; width: 100%; padding: 6px 14px; }
.pick[aria-pressed='true'] { border-color: var(--purple); background: #F6F1FF; box-shadow: 0 0 0 1px var(--purple); }
.pic { flex: none; width: 52px; }
.left { text-align: left; line-height: 1.9; }
</style>
