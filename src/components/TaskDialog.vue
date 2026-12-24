<script setup>
// 编辑一个任务；只收集内容，怎么保存由页面决定（save 返回后关闭）
import { reactive } from 'vue'
import { useAction } from '../lib/api.js'
import AppDialog from './AppDialog.vue'

const props = defineProps({
  task: { type: Object, default: null },
  children: { type: Array, required: true },
  cap: { type: Number, required: true },
  save: { type: Function, required: true },
})
const emit = defineEmits(['close'])
const { busy, error, run } = useAction()
const form = reactive({
  title: props.task?.title ?? '', points: props.task?.points ?? 10, confirmBy: props.task?.confirmBy ?? '老师',
  everyone: !props.task?.childIds, childIds: [...(props.task?.childIds ?? [])],
})
const submit = () => run(async () => {
  if (!form.everyone && !form.childIds.length) throw new Error('请选择要做这个任务的小朋友')
  await props.save({ id: props.task?.id, title: form.title.trim(), points: form.points, confirmBy: form.confirmBy, childIds: form.everyone ? null : form.childIds })
  emit('close')
})
</script>

<template>
  <AppDialog v-slot="{ close }" :label="task ? '修改任务' : '发布任务'" @close="$emit('close')">
    <h2 class="subtitle">{{ task ? '修改任务' : '发布任务' }}</h2>
    <form class="stack" @submit.prevent="submit">
      <label class="field">任务内容<input v-model="form.title" class="input" type="text" maxlength="30" required autocomplete="off" placeholder="例如：练字一页" /></label>
      <label class="field">完成得多少积分<input v-model.number="form.points" class="input" type="number" inputmode="numeric" min="1" :max="cap" step="1" required /></label>
      <label class="field">谁来确认<select v-model="form.confirmBy" class="input"><option value="老师">老师确认</option><option value="家长">家长确认</option></select></label>
      <fieldset>
        <legend>给谁做</legend>
        <label class="check"><input v-model="form.everyone" type="radio" :value="true" />参与阶段的所有小朋友</label>
        <label class="check"><input v-model="form.everyone" type="radio" :value="false" :disabled="!children.length" />指定小朋友</label>
        <div v-if="!form.everyone" class="chips"><label v-for="c in children" :key="c.id" class="pill"><input v-model="form.childIds" type="checkbox" :value="c.id" />{{ c.nickname }}</label></div>
      </fieldset>
      <p class="soft small">每天可以完成一次。</p>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <div class="row"><button type="button" class="btn grow" @click="close">取消</button><button type="submit" class="btn btn-main grow" :disabled="busy">{{ task ? '保存' : '添加' }}</button></div>
    </form>
  </AppDialog>
</template>

<style scoped>
fieldset { margin: 0; padding: 0; border: 0; }
legend { padding: 0; font-weight: 700; font-size: 14px; }
.chips { max-height: 200px; overflow: auto; }
</style>
