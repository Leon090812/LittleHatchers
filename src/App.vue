<script setup>
import AppHeader from './components/AppHeader.vue'
</script>

<template>
  <AppHeader />
  <RouterView v-slot="{ Component, route }"><component :is="Component" :key="route.path" /></RouterView>
</template>
