// 静态演示版的“后台”：和正式版用同一套规则和接口，数据存在访问者自己的浏览器里。
import game from '../../config/game.json'
import { GameError } from '../../server/game.js'
import { createRoutes } from '../../server/routes.js'
import { seedDemo } from '../../server/seed.js'
import levels from '../config/levels.json'
import spirits from '../config/spirits.json'

const KEY = 'little-hatchers-demo'
const config = { game, spirits, levels }
let memory = null // 浏览器不让存时（无痕模式等），只在这次打开期间有效

function load() {
  try {
    const data = JSON.parse(localStorage.getItem(KEY))
    if (data?.version === 2) return data
  } catch { /* 存的内容坏了或不能读，重新生成 */ }
  if (memory) return JSON.parse(memory)
  const data = { version: 2, phases: [], children: [] }
  seedDemo(data, config)
  save(data)
  return data
}
function save(data) {
  memory = JSON.stringify(data)
  try {
    localStorage.setItem(KEY, memory)
  } catch { /* 存不下就只留在内存里 */ }
}

const store = {
  read: async () => load(),
  async update(fn) {
    const data = load()
    const result = await fn(data)
    save(data)
    return result
  },
}
const routes = createRoutes(store, async () => config)

export async function call(method, path, body) {
  try {
    // 转一次 JSON，和真的走网络一样，页面拿到的不会是存储里的同一个对象
    return JSON.parse(JSON.stringify(await routes(method, path, JSON.parse(JSON.stringify(body ?? {})))))
  } catch (err) {
    if (err instanceof GameError) throw err
    console.error(err)
    throw new Error('演示出了点问题，请点上方的“重新开始”再试')
  }
}

export function reset() {
  memory = null
  try {
    localStorage.removeItem(KEY)
  } catch { /* 本来就没存 */ }
}
