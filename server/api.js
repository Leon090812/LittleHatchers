import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  GameError, awardMany, feedHatch, findChild, giftHatch, loadConfig, markSeen, openBox, registerChild, setSlot, updateChild,
} from './game.js'
import { activePhase, currentPhase, deleteDraft, endPhase, joinPhase, phaseOfChild, removeTask, savePhase, saveTask } from './phases.js'
import { createStore } from './store.js'
import { childrenOf, detailOf, overviewOf, phasesOf, tasksOf } from './views.js'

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
  const store = createStore(path.resolve(file))

  /** 只读：读文件，算出页面要的数据。 */
  const show = (view) => async (params) => {
    const [config, data] = await Promise.all([loadConfig(), store.read()])
    return view(data, config, params)
  }
  /** 修改：在同一次写入里改数据，并返回结果。 */
  const change = (fn) => async (params, body) => {
    const config = await loadConfig()
    return store.update((data) => fn(data, config, params, body))
  }

  const ID = '([\\w-]+)'
  const at = (path) => new RegExp(`^${path.replaceAll(':id', ID)}$`)
  const routes = [
    ['GET', at('/overview'), show((data, config) => overviewOf(data, config))],
    ['GET', at('/phases'), show((data, config) => phasesOf(data, config))],
    ['POST', at('/phases'), change((data, config, _, body) => ({ id: savePhase(data, null, body, config).id }))],
    ['PATCH', at('/phases/:id'), change((data, config, [id], body) => ({ id: savePhase(data, id, body, config).id }))],
    ['DELETE', at('/phases/:id'), change((data, config, [id]) => {
      deleteDraft(data, id)
      return phasesOf(data, config)
    })],
    ['POST', at('/phases/:id/end'), change((data, config, [id]) => {
      endPhase(data, id)
      return phasesOf(data, config)
    })],
    ['POST', at('/phases/:id/points'), change((data, config, [id], body) => ({
      results: awardMany(data, activePhase(data, id), body, config),
    }))],

    ['GET', at('/tasks'), show((data, config) => tasksOf(data, config))],
    ['POST', at('/phases/:id/tasks'), change((data, config, [id], body) => {
      saveTask(data, id, null, body, config)
      return tasksOf(data, config)
    })],
    ['PATCH', at('/phases/:id/tasks/:id'), change((data, config, [id, taskId], body) => {
      saveTask(data, id, taskId, body, config)
      return tasksOf(data, config)
    })],
    ['DELETE', at('/phases/:id/tasks/:id'), change((data, config, [id, taskId]) => {
      removeTask(data, id, taskId)
      return tasksOf(data, config)
    })],

    ['GET', at('/children'), show((data, config) => childrenOf(data, config))],
    ['POST', at('/children'), change((data, config, _, body) => {
      const { id } = registerChild(data, body, config)
      const phase = currentPhase(data)
      if (phase && body.join) joinPhase(data, phase, id, config)
      return childrenOf(data, config)
    })],
    ['GET', at('/children/:id'), show((data, config, [id]) => detailOf(data, findChild(data, id), config))],
    ['PATCH', at('/children/:id'), change((data, config, [id], body) => detailOf(data, updateChild(data, id, body, config), config))],
    ['POST', at('/children/:id/box'), change((data, config, [id]) => ({
      pull: openBox(findChild(data, id), phaseOfChild(data, id), config),
    }))],
    ['POST', at('/children/:id/hatches'), change((data, config, [id], body) => {
      const child = findChild(data, id)
      giftHatch(child, body, phaseOfChild(data, id), config)
      return detailOf(data, child, config)
    })],
    ['POST', at('/children/:id/hatches/:id/feed'), change((data, config, [id, hatchId], body) => {
      feedHatch(findChild(data, id), phaseOfChild(data, id), hatchId, body.points, config)
      return {}
    })],
    ['POST', at('/children/:id/slots/(\\d+)'), change((data, config, [id, slotNo], body) => {
      setSlot(findChild(data, id), Number(slotNo), body.hatchId, phaseOfChild(data, id))
      return {}
    })],
    ['DELETE', at('/children/:id/slots/(\\d+)'), change((data, config, [id, slotNo]) => {
      setSlot(findChild(data, id), Number(slotNo), null, phaseOfChild(data, id))
      return {}
    })],
    ['POST', at('/children/:id/level-ups/seen'), change((data, config, [id]) => {
      markSeen(findChild(data, id))
      return {}
    })],
  ]

  return async function handle(req, res) {
    const send = (status, value) => {
      res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
      res.end(JSON.stringify(value))
    }
    try {
      const { pathname } = new URL(req.url, 'http://localhost')
      const hits = routes.filter(([, re]) => re.test(pathname))
      if (!hits.length) throw new GameError(404, '没有这个接口')
      const route = hits.find(([method]) => method === req.method)
      if (!route) throw new GameError(405, '不支持这个操作')
      const body = req.method === 'GET' ? null : await readBody(req)
      send(200, await route[2](pathname.match(route[1]).slice(1), body))
    } catch (err) {
      if (err instanceof GameError) return send(err.status, { error: err.message })
      console.error(err)
      send(500, { error: '服务器出了点问题，请稍后再试' })
    }
  }
}
