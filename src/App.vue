<script setup>
import { defineAsyncComponent } from 'vue'
import AppHeader from './components/AppHeader.vue'

const DemoBanner = import.meta.env.MODE === 'demo' ? defineAsyncComponent(() => import('./demo/DemoBanner.vue')) : null
</script>

<template>
  <component :is="DemoBanner" v-if="DemoBanner" />
  <AppHeader />
  <RouterView v-slot="{ Component, route }"><component :is="Component" :key="route.path" /></RouterView>
</template>
