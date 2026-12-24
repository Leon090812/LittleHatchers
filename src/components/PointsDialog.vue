<script setup>
// 加分：一位小朋友（child）或批量（children）。任务可以多选，也可以另外加一笔。
import { computed, reactive, ref } from 'vue'
import { api, useAction } from '../lib/api.js'
import AppDialog from './AppDialog.vue'

const props = defineProps({
  phase: { type: Object, required: true },
  children: { type: Array, required: true },
  batch: Boolean,
  cap: { type: Number, required: true },
})
const emit = defineEmits(['close', 'saved'])
const { busy, error, run } = useAction()
const form = reactive({ taskIds: [], childIds: props.children.map((c) => c.id), points: '', title: '' })
const dialogTitle = computed(() => (props.batch ? '批量加分' : `给${props.children[0].nickname}加分`))

const picked = computed(() => props.children.filter((c) => form.childIds.includes(c.id)))
/** 选中的小朋友里，这个任务有几位还能加。 */
const openFor = (task) => picked.value.filter((c) => c.taskIds.includes(task.id) && !c.doneTaskIds.includes(task.id)).length
function hint(task) {
  const n = openFor(task)
  if (!props.batch) return n ? '' : props.children[0].taskIds.includes(task.id) ? '今天已完成' : '没有安排'
  return n === picked.value.length ? '' : n ? `${n} 位可加，其余已完成或没有安排` : '都已完成或没有安排'
}
const toggleAll = () => (form.childIds = form.childIds.length === props.children.length ? [] : props.children.map((c) => c.id))
const taskIds = computed(() => form.taskIds.filter((id) => openFor({ id })))
const ready = computed(() => form.childIds.length && (taskIds.value.length || form.points))

const save = () => run(async () => {
  const { results } = await api('POST', `/phases/${props.phase.id}/points`, {
    childIds: form.childIds,
    taskIds: taskIds.value,
    extra: form.points ? { points: form.points, title: form.title } : null,
  })
  emit('saved', results)
})
</script>

<template>
  <AppDialog v-slot="{ close }" :label="dialogTitle" @close="$emit('close')">
    <h2 class="subtitle">{{ dialogTitle }}</h2>
    <form class="stack" @submit.prevent="save">
      <fieldset v-if="batch">
        <div class="between"><legend>小朋友（{{ form.childIds.length }} / {{ children.length }}）</legend><button type="button" class="link" @click="toggleAll">{{ form.childIds.length === children.length ? '全不选' : '全选' }}</button></div>
        <div class="kids"><label v-for="c in children" :key="c.id" class="pill"><input v-model="form.childIds" type="checkbox" :value="c.id" />{{ c.nickname }}</label></div>
      </fieldset>
      <fieldset>
        <legend>完成了哪些任务</legend>
        <p v-if="!phase.tasks.length" class="soft small">这个阶段还没有任务。</p>
        <label v-for="t in phase.tasks" :key="t.id" class="check" :class="{ off: !openFor(t) }">
          <input v-model="form.taskIds" type="checkbox" :value="t.id" :disabled="!openFor(t)" />
          <span class="grow">{{ t.title }}<small v-if="hint(t)"><br />{{ hint(t) }}</small></span>
          <b class="plus">+{{ t.points }}</b>
        </label>
      </fieldset>
      <fieldset>
        <legend>其他加分（可不填）</legend>
        <div class="row">
          <input v-model.number="form.points" class="input num" type="number" inputmode="numeric" min="1" :max="cap" step="1" placeholder="分数" aria-label="其他加分的分数" />
          <input v-model="form.title" class="input" type="text" maxlength="30" :required="!!form.points" placeholder="原因，例如：课堂表现" aria-label="加分原因" />
        </div>
      </fieldset>
      <p class="soft small">分数进积分余额，小朋友再自己选加给哪枚蛋，或者开盲盒。每人每天最多 {{ cap }} 分。</p>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <div class="row">
        <button type="button" class="btn grow" @click="close">取消</button>
        <button type="submit" class="btn btn-main grow" :disabled="busy || !ready">加分</button>
      </div>
    </form>
  </AppDialog>
</template>

<style scoped>
fieldset { min-width: 0; margin: 0; padding: 0; border: 0; }
legend { padding: 0; font-weight: 900; font-size: 14px; }
.kids { display: flex; flex-wrap: wrap; gap: 8px; max-height: 210px; overflow: auto; }
.off { color: var(--ink-soft); }
.plus { color: #8A5200; }
.num { width: 96px; flex: none; }
fieldset .row { margin-top: 6px; }
</style>
