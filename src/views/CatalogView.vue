<script setup>
import { ref } from 'vue'
import AppDialog from '../components/AppDialog.vue'
import ElementTag from '../components/ElementTag.vue'
import RarityTag from '../components/RarityTag.vue'
import { useData } from '../lib/api.js'
import { asset, FIRST_SKILL_LEVEL, formatNumber, levels, palette, spiritNo, spirits, thresholdsOf } from '../lib/catalog.js'
import { isPhone } from '../lib/screen.js'

const picked = ref(null)
// 有小朋友养到破壳以后，才能从这里看它的技能
const { data } = useData('/children')
const hatched = (s) => data.value?.bestLevels?.[s.id] >= FIRST_SKILL_LEVEL
const png = (s) => asset(s.assets.egg.replace(/\.svg$/, '.png'))
/** 单只概率 = 稀有度概率 ÷ 该档精灵数 */
const chance = (s) => (levels.box.rates[s.rarity] / spirits.filter((x) => x.rarity === s.rarity).length).toFixed(2)
</script>

<template>
  <main class="page">
    <div><h1 class="title" :class="{ sr: isPhone }">精灵图鉴</h1><p class="soft">20 枚精灵蛋全部来自小朋友的手绘原稿，点开看属性和概率。有小朋友养到破壳后，就能看它的技能。</p></div>
    <ul class="grid">
      <li v-for="(s, i) in spirits" :key="s.id" v-pause-offscreen>
        <button type="button" class="card card-hop" @click="picked = s">
          <span class="between top"><span class="soft no">{{ spiritNo(s.id) }}</span><RarityTag :rarity="s.rarity" /></span>
          <span class="nest" :style="{ background: palette.elements[s.element].pale }"><span class="wob" :style="{ animationDelay: `${-0.37 * i}s` }"><img :src="png(s)" :alt="`${s.name}的精灵蛋`" loading="lazy" /></span></span>
          <span class="egg-name">{{ s.name }}</span>
        </button>
      </li>
    </ul>

    <AppDialog v-if="picked" v-slot="{ close }" label="精灵蛋详情" @close="picked = null">
      <div class="nest big" :style="{ background: palette.elements[picked.element].pale }"><img :src="png(picked)" alt="" /></div>
      <h2 class="title">{{ picked.name }}</h2>
      <div class="row"><ElementTag :element="picked.element" /><RarityTag :rarity="picked.rarity" /></div>
      <p>{{ picked.desc }}</p>
      <p class="small">开盲盒单次概率约 {{ chance(picked) }}%<br />破壳需要 {{ formatNumber(thresholdsOf(picked)[2]) }} 积分，满级需要 {{ formatNumber(thresholdsOf(picked)[9]) }}</p>
      <div class="row"><button type="button" class="btn grow" @click="close">关闭</button><RouterLink v-if="hatched(picked)" :to="`/skills/${picked.id}`" class="btn btn-main grow">技能演示</RouterLink></div>
    </AppDialog>
  </main>
</template>

<style scoped>
.grid { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 14px; }
.card { width: 100%; padding: 10px 12px 14px; display: flex; flex-direction: column; align-items: center; gap: 8px; border: 1px solid var(--line); border-radius: 16px; background: #fff; }
.card:hover { border-color: var(--purple); }
.top { align-self: stretch; }
.no { font: 700 14px var(--body); }
.nest { align-self: stretch; height: 150px; display: flex; align-items: flex-end; justify-content: center; padding-bottom: 8px; border-radius: 12px; }
.nest img { height: 128px; width: auto; }
.nest.big { height: 210px; }
.nest.big img { height: 185px; }
.egg-name { font: 400 24px/1.2 var(--display); }
@media (max-width: 1279px) { .grid { grid-template-columns: repeat(4, minmax(0, 1fr)); } }
@media (max-width: 767px) { .grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; } }
</style>
