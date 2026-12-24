<script setup>
import { useAction } from '../lib/api.js'
import AppDialog from './AppDialog.vue'

const props = defineProps({ title: { type: String, required: true }, action: { type: String, required: true }, confirm: { type: Function, required: true } })
const emit = defineEmits(['close'])
const { busy, error, run } = useAction()
const go = async () => (await run(props.confirm)) && emit('close')
</script>

<template>
  <AppDialog v-slot="{ close }" :label="title" @close="$emit('close')">
    <h2 class="subtitle">{{ title }}</h2>
    <slot />
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <div class="row"><button type="button" class="btn grow" @click="close">取消</button><button type="button" class="btn btn-main grow" :disabled="busy" @click="go">{{ action }}</button></div>
  </AppDialog>
</template>
