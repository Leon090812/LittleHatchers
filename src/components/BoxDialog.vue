<script setup>
// 开盲盒：全屏，适合投屏给孩子看
import { computed, ref } from 'vue'
import { api, useAction } from '../lib/api.js'
import { asset, levels, spiritOf, spirits, thresholdsOf } from '../lib/catalog.js'
import AppDialog from './AppDialog.vue'
import RarityTag from './RarityTag.vue'

const props = defineProps({
  child: { type: Object, required: true }, // { id, nickname, balance, pityLeft }
  cost: { type: Number, required: true },
})
const emit = defineEmits(['close', 'opened'])
const { busy, error, run } = useAction()
const pull = ref(null)
const showRates = ref(false)
const won = computed(() => pull.value && spiritOf(pull.value.spiritId))

const open = () => run(async () => {
  showRates.value = false
  // 盒子至少抖 1.3 秒
  const [result] = await Promise.all([
    api('POST', `/children/${props.child.id}/box`),
    new Promise((r) => setTimeout(r, 1300)),
  ])
  pull.value = result.pull
  emit('opened')
})
const rays = Array.from({ length: 12 }, (_, i) => i * 30)
const rateRows = Object.entries(levels.box.rates).reverse().map(([rarity, rate]) => ({
  rarity, rate, names: spirits.filter((s) => s.rarity === rarity).map((s) => s.name).join('、'),
}))
</script>

<template>
  <AppDialog v-slot="{ close }" full :label="`${child.nickname}开盲盒`" @close="$emit('close')">
    <template v-if="!pull">
      <h2 class="title">{{ child.nickname }}的盲盒</h2>
      <p class="dim">现有 {{ child.balance }} 积分 · 再开 {{ child.pityLeft }} 次必得 SR 以上</p>
      <div class="gift" :class="busy ? 'shake' : 'bob'"><img :src="asset('ui/giftbox.svg')" alt="盲盒" /></div>
      <p v-if="error" class="err" role="alert">{{ error }}</p>
      <button type="button" class="btn btn-big" :disabled="busy || child.balance < cost" @click="open">{{ busy ? '盲盒打开中…' : `开启盲盒 · ${cost} 积分` }}</button>
      <div class="row">
        <button type="button" class="btn ghost" :aria-expanded="showRates" @click="showRates = !showRates">查看概率</button>
        <button type="button" class="btn ghost" :disabled="busy" @click="close">返回</button>
      </div>
      <section v-if="showRates" class="rates">
        <p v-for="r in rateRows" :key="r.rarity"><RarityTag :rarity="r.rarity" /> <b>{{ r.rate }}%</b> <span class="dim small">{{ r.names }}</span></p>
        <p class="small">先抽稀有度，再在同一档里等概率抽一只。连续 {{ levels.box.pity.after }} 次没有 SR 以上，下一次必得 SR（{{ levels.box.pity.rates.SR }}%）或 SSR（{{ levels.box.pity.rates.SSR }}%）。盲盒只能用学习积分开，不能花钱购买。</p>
      </section>
    </template>
    <template v-else>
      <p class="hint">恭喜{{ child.nickname }}获得一枚精灵蛋！</p>
      <div class="prize">
        <svg class="spin rays" viewBox="-200 -200 400 400" aria-hidden="true"><polygon v-for="a in rays" :key="a" points="0,0 -22,-200 22,-200" fill="#FFD84A" opacity=".18" :transform="`rotate(${a})`" /></svg>
        <img class="pop egg" :src="asset(won.assets.egg)" :alt="`${won.name}的精灵蛋`" />
      </div>
      <RarityTag class="pop big-tag" :rarity="won.rarity" />
      <h2 class="won">{{ won.name }}</h2>
      <p class="dim center">{{ won.desc }}<br />给它加满 {{ thresholdsOf(won)[2] }} 积分就会破壳</p>
      <button type="button" class="btn btn-big" autofocus @click="close">收好啦</button>
    </template>
  </AppDialog>
</template>

<style scoped>
.dim { color: #D8CCFF; }
.center { text-align: center; line-height: 1.7; }
.gift { margin: auto; padding: 20px 0; }
.gift img { width: min(40dvh, 60vw); height: auto; }
.err { color: #FFB4AE; font-weight: 700; }
.ghost { border: 2px solid #fff; background: transparent; color: #fff; }
.ghost:hover { color: #fff; }
.ghost:disabled { opacity: .5; background: transparent; color: #fff; }
.rates { display: flex; flex-direction: column; gap: 10px; max-width: 640px; }
.hint { color: #FFF3C4; font-weight: 700; font-size: 20px; text-align: center; }
.prize { position: relative; flex: 1; display: grid; place-items: center; padding: 20px 0; }
.rays { position: absolute; width: min(70dvh, 110vw); height: min(70dvh, 110vw); }
.egg { position: relative; height: min(40dvh, 320px); }
.big-tag { position: relative; font-size: 18px; }
.won { position: relative; font: 400 44px/1.2 var(--display); }
.btn-big { position: relative; min-width: min(100%, 360px); }
</style>
