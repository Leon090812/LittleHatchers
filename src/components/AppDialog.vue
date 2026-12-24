<script setup>
import { onMounted, ref } from 'vue'

defineProps({ label: { type: String, required: true }, full: Boolean })
const emit = defineEmits(['close'])
const el = ref(null)
// 原生 dialog 自带焦点管理和 Esc 关闭
onMounted(() => el.value.showModal())
</script>

<template>
  <dialog ref="el" :class="{ full }" :aria-label="label" @close="emit('close')" @click.self="!full && el.close()">
    <div class="body"><slot :close="() => el.close()" /></div>
  </dialog>
</template>

<style scoped>
dialog { width: min(480px, calc(100vw - 28px)); max-height: 88dvh; padding: 0; border: 1px solid var(--line); border-radius: 18px; background: #fff; color: var(--ink); box-shadow: 0 20px 60px rgba(43, 35, 64, .35); overflow: auto; }
dialog::backdrop { background: rgba(43, 35, 64, .6); }
.body { padding: 20px; display: flex; flex-direction: column; gap: 14px; }
/* 全屏：开盲盒、升级动画，适合投屏 */
.full { width: 100vw; max-width: none; height: 100dvh; max-height: none; border: 0; border-radius: 0; background: var(--night); color: #fff; overflow: hidden auto; }
.full .body { position: relative; max-width: 900px; min-height: 100%; margin: 0 auto; padding: 40px 24px 32px; align-items: center; }
</style>
