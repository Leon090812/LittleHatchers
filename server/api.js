import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadConfig } from './config.js'
import { GameError } from './game.js'
import { createRoutes } from './routes.js'
import { createStore } from './store.js'

const defaultFile = path.join(path.dirname(fileURLToPath(import.meta.url)), 'data/children.json')

async function readBody(req) {
  if (!/^application\/json\b/i.test(req.headers['content-type'] ?? '')) {
    throw new GameError(415, '请求格式不对')
  }
  let text = ''
  req.setEncoding('utf8')
  for await (const chunk of req) {
    text += chunk
    if (text.length > 200_000) throw new GameError(413, '内容太长了')
  }
  try {
    return JSON.parse(text || '{}')
  } catch {
    throw new GameError(400, '请求格式不对')
  }
}

/** 处理 /api 请求；开发时挂在 Vite 上，正式运行时挂在 server/index.js 上。 */
export function createApi({ file = process.env.DATA_FILE || defaultFile } = {}) {
  const call = createRoutes(createStore(path.resolve(file)), loadConfig)

  return async function handle(req, res) {
    const send = (status, value) => {
      res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
      res.end(JSON.stringify(value))
    }
    try {
      const { pathname } = new URL(req.url, 'http://localhost')
      send(200, await call(req.method, pathname, () => (req.method === 'GET' ? null : readBody(req))))
    } catch (err) {
      if (err instanceof GameError) return send(err.status, { error: err.message })
      console.error(err)
      send(500, { error: '服务器出了点问题，请稍后再试' })
    }
  }
}
