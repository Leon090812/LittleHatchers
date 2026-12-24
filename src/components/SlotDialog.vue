<script setup>
// 给空槽选一枚蛋
import { api, useAction } from '../lib/api.js'
import { spiritOf, tierName } from '../lib/catalog.js'
import AppDialog from './AppDialog.vue'
import RarityTag from './RarityTag.vue'
import SpiritFigure from './SpiritFigure.vue'

const props = defineProps({ child: { type: Object, required: true }, slotNo: { type: Number, required: true } })
const emit = defineEmits(['close', 'saved'])
const { busy, error, run } = useAction()
const put = (hatchId) => run(async () => {
  await api('POST', `/children/${props.child.id}/slots/${props.slotNo}`, { hatchId })
  emit('saved')
})
</script>

<template>
  <AppDialog v-slot="{ close }" label="放入蛋" @close="$emit('close')">
    <h2 class="subtitle">放进{{ child.nickname }}的 {{ slotNo }} 号槽</h2>
    <p v-if="!child.spares.length" class="soft">没有闲着的蛋了，攒够积分开盲盒，新蛋会自动放进来。</p>
    <ul v-else class="stack">
      <li v-for="h in child.spares" :key="h.id">
        <button type="button" class="btn pick" :disabled="busy" @click="put(h.id)">
          <SpiritFigure class="pic" :spirit-id="h.spiritId" :level="h.level" aura="none" png still />
          <span class="grow left">{{ spiritOf(h.spiritId).name }}<br /><small class="soft">Lv.{{ h.level }} {{ tierName(h.level) }}</small></span>
          <RarityTag :rarity="spiritOf(h.spiritId).rarity" />
        </button>
      </li>
    </ul>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <button type="button" class="btn" @click="close">关闭</button>
  </AppDialog>
</template>

<style scoped>
.pick { width: 100%; padding: 6px 14px; }
.pic { flex: none; width: 56px; }
.left { text-align: left; }
</style>
