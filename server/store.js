import { copyFile, mkdir, open, readFile, rename } from 'node:fs/promises'
import path from 'node:path'
import { upgrade } from './upgrade.js'

/**
 * 单个 JSON 文件的存储。
 * - 每次请求都重新读文件，所以手工改过的内容会直接生效。
 * - 写操作排队执行，先写临时文件再改名，避免并发覆盖或写一半断电。
 * - 文件内容损坏时直接报错，不会用空数据覆盖。
 * - 旧版数据读出来自动升级；第一次写回之前，把原文件另存成 *.v1.json。
 */
export function createStore(file) {
  let queue = Promise.resolve()

  async function read() {
    let text
    try {
      text = await readFile(file, 'utf8')
    } catch (err) {
      if (err.code === 'ENOENT') return { version: 2, phases: [], children: [] }
      throw err
    }
    const data = JSON.parse(text.replace(/^\uFEFF/, ''))
    if (!Array.isArray(data.children)) throw new Error(`${file} 缺少 children 数组`)
    return upgrade(data)
  }

  let checked = false
  async function keepOldVersion() {
    if (checked) return
    const text = await readFile(file, 'utf8').catch(() => null)
    if (text && (JSON.parse(text.replace(/^\uFEFF/, '')).version ?? 1) < 2) {
      await copyFile(file, file.replace(/(\.json)?$/, '.v1.json'))
    }
    checked = true
  }

  async function write(data) {
    await mkdir(path.dirname(file), { recursive: true })
    const tmp = `${file}.tmp`
    const handle = await open(tmp, 'w')
    try {
      await handle.writeFile(JSON.stringify(data, null, 2) + '\n')
      await handle.sync()
    } finally {
      await handle.close()
    }
    // Windows 上杀毒软件或编辑器可能短暂占用文件，重试几次
    for (let attempt = 0; ; attempt++) {
      try {
        return await rename(tmp, file)
      } catch (err) {
        if (attempt >= 5 || !['EPERM', 'EBUSY', 'EACCES'].includes(err.code)) throw err
        await new Promise((r) => setTimeout(r, 40 * 2 ** attempt))
      }
    }
  }

  /** 读 → 改 → 写；fn 抛错时不落盘。 */
  function update(fn) {
    const run = queue.then(async () => {
      const data = await read()
      const result = await fn(data)
      await keepOldVersion()
      await write(data)
      return result
    })
    queue = run.catch(() => {})
    return run
  }

  return { read, update }
}
