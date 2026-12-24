// 演示模式：用单独的数据文件生成演示数据，不碰真实登记数据。
import { rm } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
import { loadConfig } from '../server/config.js'
import { seedDemo } from '../server/seed.js'
import { createStore } from '../server/store.js'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const file = path.join(root, 'server/data/demo.json')
process.env.DATA_FILE = file

const config = await loadConfig()
await rm(file, { force: true })
await createStore(file).update((data) => seedDemo(data, config))

const server = await createServer({ root, configFile: path.join(root, 'vite.config.js'), server: { port: Number(process.env.PORT) || 5173 } })
await server.listen()
server.printUrls()
