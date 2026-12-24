import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'
import { createApi } from './server/api.js'

// 开发时把接口直接挂在 Vite 上，一条 npm run dev 就能跑起来
const api = () => ({
  name: 'little-hatchers-api',
  configureServer(server) {
    server.middlewares.use('/api', createApi())
  },
})

export default defineConfig({
  plugins: [vue(), api()],
  // 数据文件在项目目录里：不让它触发热更新，也不让 Vite 把它当静态文件发出去
  server: {
    // 明确用 IPv4 本机地址：有的电脑上安全软件会拦 [::1]
    host: '127.0.0.1',
    watch: { ignored: ['**/server/data/**'] },
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/server/data/**'] },
  },
  // 字体按字符集拆成很多小文件，不内联，按需加载
  build: { assetsDir: 'build', assetsInlineLimit: 0 },
})
