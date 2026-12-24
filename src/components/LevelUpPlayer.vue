<script setup>
// 逐枚播放一位小朋友还没看过的升级动画，播完记为已看
import { ref } from 'vue'
import { api } from '../lib/api.js'
import LevelUpDialog from './LevelUpDialog.vue'

const props = defineProps({ child: { type: Object, required: true } })
const emit = defineEmits(['done'])
// 播放期间页面数据可能刷新，先把要播的固定下来
const { id, nickname } = props.child
const events = [...props.child.levelUps]
const index = ref(0)

async function next() {
  if (++index.value < events.length) return
  await api('POST', `/children/${id}/level-ups/seen`).catch(() => {})
  emit('done')
}
</script>

<template>
  <LevelUpDialog v-if="events[index]" :key="index" :event="events[index]" :nickname="nickname" @close="next" />
</template>
