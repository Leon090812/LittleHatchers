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

// 静态演示版（--mode demo）发布在 GitHub Pages 的 /LittleHatchers/ 下面
export default defineConfig(({ mode }) => ({
  base: mode === 'demo' ? '/LittleHatchers/' : '/',
  plugins: [vue(), api()],
  // 数据文件在项目目录里：不让它触发热更新，也不让 Vite 把它当静态文件发出去
  server: {
    // 明确用 IPv4 本机地址：有的电脑上安全软件会拦 [::1]
    host: '127.0.0.1',
    watch: { ignored: ['**/server/data/**'] },
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/server/data/**'] },
  },
  // 字体按字符集拆成很多小文件，不内联，按需加载
  build: {
    outDir: mode === 'demo' ? 'dist-demo' : 'dist', assetsDir: 'build', assetsInlineLimit: 0,
    // GitHub Pages 在国内较慢：演示版把所有页面打进一个文件，打开后切换菜单不用再等下载
    ...(mode === 'demo' && { cssCodeSplit: false, rolldownOptions: { output: { codeSplitting: false } } }),
  },
  preview: { host: '127.0.0.1' },
}))
