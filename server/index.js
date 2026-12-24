// 正式运行：同一个进程提供 dist 静态页面和 /api 接口。
import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import http from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createApi } from './api.js'

const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../dist')
const port = Number(process.env.PORT) || 3000
// 还没有登录功能，默认只允许本机访问；要给局域网用，设 HOST=0.0.0.0
const host = process.env.HOST || '127.0.0.1'
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.json': 'application/json; charset=utf-8',
}
const api = createApi()

async function resolveFile(pathname) {
  const file = path.join(dist, pathname)
  if (file !== dist && !file.startsWith(dist + path.sep)) return null
  const info = await stat(file).catch(() => null)
  if (info?.isFile()) return file
  // 前端路由刷新时回到 index.html；带扩展名的缺失资源返回 404
  return path.extname(pathname) ? null : path.join(dist, 'index.html')
}

http.createServer(async (req, res) => {
  if (/^\/api(\/|$|\?)/.test(req.url)) {
    req.url = req.url.slice(4) || '/'
    return api(req, res)
  }
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname)
    const file = await resolveFile(pathname)
    if (!file) return res.writeHead(404).end()
    res.writeHead(200, {
      'content-type': types[path.extname(file)] ?? 'application/octet-stream',
      'cache-control': pathname.startsWith('/build/') ? 'public, max-age=31536000, immutable' : 'no-cache',
    })
    createReadStream(file).on('error', () => res.destroy()).pipe(res)
  } catch {
    res.writeHead(400).end()
  }
}).listen(port, host, () => console.log(`LittleHatchers 已启动：http://${host}:${port}`))
