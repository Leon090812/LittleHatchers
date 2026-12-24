import '@fontsource/zcool-kuaile/400.css'
import '@fontsource/noto-sans-sc/400.css'
import '@fontsource/noto-sans-sc/700.css'
import '@fontsource/noto-sans-sc/900.css'
import './styles/animations.css'
import './styles/base.css'
import { createApp } from 'vue'
import App from './App.vue'
import { pauseOffscreen } from './lib/pauseOffscreen.js'
import { router } from './router.js'

createApp(App).use(router).directive('pause-offscreen', pauseOffscreen).mount('#app')
