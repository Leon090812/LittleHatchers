<script setup>
// 登记小朋友，或修改昵称和年级
import { reactive } from 'vue'
import { api, useAction } from '../lib/api.js'
import AppDialog from './AppDialog.vue'

const props = defineProps({ child: { type: Object, default: null }, grades: { type: Array, required: true }, phaseName: { type: String, default: null } })
const emit = defineEmits(['close', 'saved'])
const { busy, error, run } = useAction()
const form = reactive({ nickname: props.child?.nickname ?? '', grade: props.child?.grade ?? '', join: true })
const save = () => run(async () => {
  emit('saved', await api(props.child ? 'PATCH' : 'POST', props.child ? `/children/${props.child.id}` : '/children', form))
})
</script>

<template>
  <AppDialog v-slot="{ close }" :label="child ? '修改资料' : '登记小朋友'" @close="$emit('close')">
    <h2 class="subtitle">{{ child ? '修改资料' : '登记小朋友' }}</h2>
    <form class="stack" @submit.prevent="save">
      <label class="field">昵称<input v-model="form.nickname" class="input" type="text" maxlength="12" required autocomplete="off" /></label>
      <label class="field">年级<select v-model="form.grade" class="input" required><option value="" disabled>请选择</option><option v-for="g in grades" :key="g">{{ g }}</option></select></label>
      <label v-if="!child && phaseName" class="check"><input v-model="form.join" type="checkbox" />加入进行中的「{{ phaseName }}」</label>
      <p class="soft small">只需要昵称，不用填真实姓名。</p>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <div class="row"><button type="button" class="btn grow" @click="close">取消</button><button type="submit" class="btn btn-main grow" :disabled="busy">保存</button></div>
    </form>
  </AppDialog>
</template>
