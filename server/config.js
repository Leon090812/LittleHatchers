// 读配置文件。每次请求都重新读，改完刷新页面即生效。
import { readFile } from 'node:fs/promises'

const json = async (rel) =>
  JSON.parse((await readFile(new URL(rel, import.meta.url), 'utf8')).replace(/^\uFEFF/, ''))

export const loadConfig = async () => {
  const [game, spirits, levels] = await Promise.all([
    json('../config/game.json'),
    json('../src/config/spirits.json'),
    json('../src/config/levels.json'),
  ])
  return { game, spirits, levels }
}
