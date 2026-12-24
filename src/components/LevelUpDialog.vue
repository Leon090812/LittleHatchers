<script setup>
// 升级动画：跨多级时逐级播放
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { cardVars, spiritOf, tierName } from '../lib/catalog.js'
import AppDialog from './AppDialog.vue'
import SpiritFigure from './SpiritFigure.vue'

const props = defineProps({ event: { type: Object, required: true }, nickname: { type: String, required: true } })
defineEmits(['close'])

const spirit = computed(() => spiritOf(props.event.spiritId))
const level = ref(props.event.from + 1)
const skill = computed(() => spirit.value.skills[level.value - 1])
const headline = computed(() => ({ 2: '蛋壳裂开啦！', 3: '孵化成功！' })[level.value] ?? '长大啦！')

let timer
const next = () => {
  if (level.value >= props.event.to) return
  timer = setTimeout(() => {
    level.value++
    next()
  }, 2000)
}
onMounted(next)
onUnmounted(() => clearTimeout(timer))
</script>

<template>
  <AppDialog v-slot="{ close }" full :label="`${spirit.name}升级`" @close="$emit('close')">
    <div :key="level" class="step">
      <p class="who">{{ nickname }}的{{ spirit.name }}</p>
      <p class="pop badge" role="status">升到 Lv.{{ level }}！</p>
      <div class="stage" :style="cardVars(level)">
        <SpiritFigure class="pop" :spirit-id="spirit.id" :level="level" />
        <div class="flash white" />
      </div>
      <p class="hint">{{ headline }}{{ tierName(level) }}阶段</p>
      <h2 class="name">{{ spirit.formNames[level - 1] }}</h2>
      <p v-if="skill" class="skill">学会新技能「{{ skill }}」</p>
    </div>
    <button v-if="level === event.to" type="button" class="btn btn-big go" @click="close">太棒了</button>
  </AppDialog>
</template>

<style scoped>
.step { width: 100%; display: flex; flex-direction: column; align-items: center; gap: 14px; }
.badge { padding: 8px 22px; border: 3px solid #fff; border-radius: 999px; background: var(--ink); color: var(--yellow); font: 400 26px/1.3 var(--display); }
.who { color: #E6E1F2; font-weight: 700; font-size: 18px; }
.stage { position: relative; width: min(100%, 52dvh); padding: 32px 40px 16px; border: 3px solid #fff; border-radius: 28px; background: var(--card-bg); overflow: hidden; }
.white { position: absolute; inset: 0; background: #fff; }
.hint { color: #FFF3C4; font-weight: 700; }
.name { font: 400 38px/1.2 var(--display); }
.skill { color: #FFE066; font-weight: 700; }
.go { width: min(100%, 420px); margin-top: auto; }
</style>
