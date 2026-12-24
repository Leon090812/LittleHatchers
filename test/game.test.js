import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { loadConfig } from '../server/config.js'
import { awardMany, awardPoints, feedHatch, giftHatch, openBox, registerChild, setSlot, unseenLevelUps } from '../server/game.js'
import { currentPhase, deleteDraft, endPhase, joinPhase, removeTask, savePhase, saveTask } from '../server/phases.js'
import { createStore } from '../server/store.js'
import { childrenOf, detailOf, overviewOf, phasesOf, tasksOf } from '../server/views.js'
import { upgrade } from '../server/upgrade.js'
import { dayOf, drawSpirit, isHighRarity, levelOf } from '../shared/rules.js'

const config = await loadConfig()
const { spirits, levels, game } = config
const form = (childIds, more = {}) => ({
  name: '寒假打卡', startDate: '2026-12-01', endDate: '2026-12-31', maxSlots: 3, boxCost: 100,
  starterEgg: false, carryOver: true, childIds, tasks: game.tasks, ...more,
})
/** 一个进行中的阶段和几位小朋友。 */
function setup(count = 1, more = {}) {
  const data = { version: 2, phases: [], children: [] }
  const kids = Array.from({ length: count }, (_, i) => registerChild(data, { nickname: `小朋友${i + 1}`, grade: '一年级' }, config))
  const phase = savePhase(data, null, { ...form(kids.map((c) => c.id), more), start: true }, config)
  return { data, phase, kids, child: kids[0] }
}
const egg = (id, spiritId, slotNo, growth = 0, level = 1) => ({
  id, phaseId: 'old', spiritId, source: '盲盒', note: '', growth, level, slotNo, archived: false, obtainedAt: '2026-12-01T00:00:00.000Z',
  levelUps: [{ level: 1, at: '2026-12-01T00:00:00.000Z', seen: true }], growthLogs: [],
})
const extra = (points) => ({ extra: { points, title: '课堂表现' } })
/** 可复现的随机数。 */
const seeded = (a) => () => {
  a = (a + 0x6d2b79f5) | 0
  let t = Math.imul(a ^ (a >>> 15), 1 | a)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32
}

test('等级与每档门槛一致', () => {
  for (const table of Object.values(levels.thresholds)) {
    table.forEach((need, i) => {
      assert.equal(levelOf(need, table), i + 1)
      if (i) assert.equal(levelOf(need - 1, table), i)
    })
  }
})

test('一万次基础抽取的稀有度分布偏差不超过 1 个百分点', () => {
  const random = seeded(20261224)
  const count = { N: 0, R: 0, SR: 0, SSR: 0 }
  for (let i = 0; i < 10_000; i++) count[drawSpirit(spirits, 0, levels.box, random).rarity]++
  for (const [rarity, rate] of Object.entries(levels.box.rates)) {
    assert.ok(Math.abs(count[rarity] / 100 - rate) <= 1, `${rarity}: ${count[rarity] / 100}%`)
  }
})

test('任意连续 10 次开盒至少出 1 只 SR 以上，扣分与流水一致', () => {
  const { child, phase } = setup()
  child.wallet.balance = 200_000
  const random = seeded(7)
  for (let i = 0; i < 2000; i++) openBox(child, phase, config, new Date(), random)
  let dry = 0
  for (const pull of child.boxPulls) {
    dry = isHighRarity(pull.rarity) ? 0 : dry + 1
    assert.ok(dry < 10)
  }
  assert.equal(child.wallet.balance, 0)
  assert.equal(child.pointLedger.reduce((s, l) => s + l.delta, 0), -200_000)
  assert.deepEqual(child.hatches.map((h) => h.slotNo).filter(Boolean), [1, 2, 3]) // 有空槽才自动放入
})

test('积分不足不能开盒；开盒价格按阶段设置', () => {
  const { child, phase } = setup(1, { boxCost: 60 })
  child.wallet.balance = 59
  assert.throws(() => openBox(child, phase, config), /还差 1 积分/)
  child.wallet.balance = 60
  openBox(child, phase, config)
  assert.equal(child.wallet.balance, 0)
})

test('加分只进余额；养蛋按 1:1 从余额加给选中的蛋', () => {
  const { child, phase, data } = setup()
  child.hatches.push(egg('a', 6, 1), egg('b', 2, null), { ...egg('old', 6, null), archived: true })
  awardPoints(child, phase, extra(200), config)
  assert.deepEqual(child.hatches.map((h) => h.growth), [0, 0, 0])
  feedHatch(child, phase, 'a', 150, config)
  feedHatch(child, phase, 'b', 20, config)
  assert.deepEqual(child.hatches.map((h) => [h.growth, h.level]), [[150, 3], [20, 1], [0, 1]])
  assert.deepEqual([child.wallet.balance, child.wallet.lifetimeEarned], [30, 200])
  assert.deepEqual(unseenLevelUps(child), [{ hatchId: 'a', spiritId: 6, from: 1, to: 3 }])
  assert.equal(child.wallet.balance, child.pointLedger.reduce((s, l) => s + l.delta, 0))
  // 养蛋花掉的积分不算进今日积分，也不影响单日上限
  assert.equal(overviewOf(data, config).children[0].today, 200)
  assert.equal(awardPoints(child, phase, extra(150), config).awarded, 100)
  for (const points of [0, -5, 1.5, '10', 131]) assert.throws(() => feedHatch(child, phase, 'a', points, config), /整数/)
  assert.throws(() => feedHatch(child, phase, 'old', 1, config), /以前阶段/)
  assert.throws(() => feedHatch(child, phase, 'none', 1, config), /找不到/)
})

test('同一任务同一天不重复加分，第二天可以再做；流水和余额一致', () => {
  const { data, child, phase } = setup()
  const [task] = phase.tasks
  const day1 = new Date('2026-12-24T15:59:00Z') // 上海 23:59
  const day2 = new Date('2026-12-24T16:01:00Z') // 上海次日 00:01
  const add = (now) => awardMany(data, phase, { childIds: [child.id], taskIds: [task.id] }, config, now)[0].awarded
  assert.deepEqual([add(day1), add(day1), add(day2)], [task.points, 0, task.points])
  assert.notEqual(dayOf(day1, game.timeZone), dayOf(day2, game.timeZone))
  assert.equal(child.wallet.balance, child.pointLedger.reduce((s, l) => s + l.delta, 0))
  assert.deepEqual(detailOf(data, child, config).pointLedger.map((l) => l.balance), [2 * task.points, task.points])
})

test('单日上限；满级时只收需要的积分，并自动离开孵化槽', () => {
  const { child, phase } = setup()
  assert.deepEqual(awardPoints(child, phase, extra(250), config), { wanted: 250, awarded: 250 })
  assert.equal(awardPoints(child, phase, extra(250), config).awarded, 50)
  assert.equal(awardPoints(child, phase, extra(10), config).awarded, 0)
  assert.equal(child.wallet.balance, 300)

  child.hatches.push(egg('m', 6, 1, 9_990, 9))
  assert.throws(() => feedHatch(child, phase, 'm', 11, config), /1 到 10/)
  feedHatch(child, phase, 'm', 10, config)
  assert.deepEqual([child.hatches[0].level, child.hatches[0].slotNo, child.wallet.balance], [10, null, 290])
  assert.throws(() => feedHatch(child, phase, 'm', 1, config), /满级/)
  assert.throws(() => setSlot(child, 1, 'm', phase), /满级/)
})

test('批量加分：只有任务对应的小朋友得分；阶段外的人被拒绝', () => {
  const { data, phase, kids } = setup(3)
  saveTask(data, phase.id, null, { title: '练字一页', points: 15, childIds: [kids[0].id] }, config)
  const task = phase.tasks.at(-1)
  const results = awardMany(data, phase, { childIds: kids.map((c) => c.id), taskIds: [task.id] }, config)
  assert.deepEqual(results.map((r) => r.awarded), [15, 0, 0])
  const outsider = registerChild(data, { nickname: '外人', grade: '一年级' }, config)
  assert.throws(() => awardMany(data, phase, { childIds: [outsider.id], taskIds: [task.id] }, config), /不在这个阶段/)
  assert.throws(() => awardMany(data, phase, { childIds: [kids[0].id] }, config), /请选择任务/)
  assert.throws(() => awardMany(data, phase, { childIds: [kids[0].id], extra: { points: 5, title: '' } }, config), /原因/)
})

test('换槽：互换、换出保留成长值', () => {
  const { child, phase } = setup()
  child.hatches.push(egg('a', 1, 1, 40), egg('b', 2, 2), egg('c', 3, null))
  setSlot(child, 2, 'a', phase)
  assert.deepEqual(child.hatches.map((h) => h.slotNo), [2, 1, null])
  setSlot(child, 2, 'c', phase)
  assert.deepEqual(child.hatches.map((h) => [h.slotNo, h.growth]), [[null, 40], [1, 0], [2, 0]])
  assert.throws(() => setSlot(child, 4, 'a', phase), /孵化槽/)
})

test('阶段：同时只有一个进行中；起始蛋只发一次；中途加人也有', () => {
  const { data, phase, kids } = setup(2, { starterEgg: true })
  assert.deepEqual(kids.map((c) => c.hatches.length), [1, 1])
  assert.throws(() => savePhase(data, null, { ...form([kids[0].id]), start: true }, config), /还在进行中/)
  savePhase(data, phase.id, form(kids.map((c) => c.id), { name: '改名' }), config)
  assert.deepEqual(kids.map((c) => c.hatches.length), [1, 1])
  const late = registerChild(data, { nickname: '后来的', grade: '二年级' }, config)
  joinPhase(data, phase, late.id, config)
  assert.equal(late.hatches[0].source, '活动奖励')
  assert.equal(overviewOf(data, config).stats.members, 3)
  endPhase(data, phase.id)
  assert.equal(currentPhase(data), null)
  assert.equal(overviewOf(data, config).phase, null)
  assert.throws(() => savePhase(data, phase.id, form([kids[0].id]), config), /已经结束/)
  assert.throws(() => deleteDraft(data, phase.id), /草稿/)
})

test('不沿用上一阶段时旧蛋只留作记录，积分余额保留', () => {
  const { data, phase, child } = setup(1, { starterEgg: true })
  awardPoints(child, phase, extra(80), config)
  feedHatch(child, phase, child.hatches[0].id, 40, config)
  endPhase(data, phase.id)
  const next = savePhase(data, null, { ...form([child.id], { carryOver: false, starterEgg: true }), start: true }, config)
  const [old, fresh] = child.hatches
  assert.deepEqual([old.archived, old.slotNo, old.growth, fresh.slotNo], [true, null, 40, 1])
  assert.equal(child.wallet.balance, 40)
  assert.throws(() => setSlot(child, 2, old.id, next), /以前阶段/)
})

test('阶段和任务校验', () => {
  const { data, phase, child } = setup()
  endPhase(data, phase.id)
  const make = (more) => () => savePhase(data, null, { ...form([child.id], more), start: true }, config)
  assert.throws(make({ name: ' ' }), /阶段名称/)
  assert.throws(make({ endDate: '2026-11-30' }), /不能早于/)
  assert.throws(make({ startDate: '2026-02-30' }), /起止日期/)
  assert.throws(make({ childIds: [] }), /至少选一位/)
  assert.throws(make({ tasks: [] }), /每日任务/)
  assert.throws(make({ maxSlots: 0 }), /孵化槽数/)
  assert.throws(make({ tasks: [{ title: 'A', points: 1 }, { title: 'A', points: 2 }] }), /同名/)
  for (const points of [0, -5, 1.5, '10', game.dailyPointsCap + 1]) assert.throws(make({ tasks: [{ title: 'A', points }] }), /整数/)
})

test('删除任务后完成记录和积分保留；总览统计和筛选数据', () => {
  const { data, phase, kids } = setup(2)
  const [task] = phase.tasks
  kids[0].hatches.push(egg('n', 6, 1, 140, 2))
  awardMany(data, phase, { childIds: [kids[0].id], taskIds: [task.id] }, config)
  feedHatch(kids[0], phase, 'n', 10, config)
  removeTask(data, phase.id, task.id)
  assert.equal(tasksOf(data, config).children[0].completions[0].title, task.title)
  const view = overviewOf(data, config)
  assert.deepEqual(view.stats, { members: 2, credited: 1, hatching: 0, hatched: 1 })
  assert.deepEqual(view.children.map((c) => [c.today, c.balance]), [[30, 20], [0, 0]])
  assert.equal(childrenOf(data, config).children[0].maxLevel, 3)
  assert.equal(phasesOf(data, config).phases[0].stats.points, 30)
})

test('送蛋必须写原因', () => {
  const { child, phase } = setup()
  assert.throws(() => giftHatch(child, { source: '家长赠送', note: '' }, phase, config), /原因/)
  giftHatch(child, { source: '家长赠送', note: '生日', spiritId: 9 }, phase, config)
  assert.deepEqual([child.hatches[0].spiritId, child.hatches[0].slotNo, child.boxPulls.length], [9, 1, 0])
})

test('旧版数据升级：陪伴精灵进 1 号槽，成长值、记录和任务都保留', () => {
  const old = {
    version: 1,
    tasks: [{ id: 't', title: '练字', points: 10 }],
    children: [{
      id: 'k', nickname: '小鹏', grade: '一年级', createdAt: '2026-12-01T00:00:00.000Z',
      wallet: { balance: 10, lifetimeEarned: 110 }, pityCounter: 1,
      ownedSpirits: [
        { id: 'x', spiritId: 6, growth: 0, level: 1, obtainedAt: '2026-12-02T00:00:00.000Z', isActive: false },
        { id: 'y', spiritId: 1, growth: 10, level: 1, obtainedAt: '2026-12-03T00:00:00.000Z', isActive: true },
        { id: 'z', spiritId: 2, growth: 16000, level: 10, obtainedAt: '2026-12-01T00:00:00.000Z', isActive: false },
      ],
      taskCompletions: [{ id: 'c', taskId: 't', title: '练字', date: '2026-12-03', points: 10, createdAt: '2026-12-03T01:00:00.000Z' }],
      pointLedger: [{ id: 'l', delta: 10, growthDelta: 10, ownedSpiritId: 'y', reason: 'task', refId: 'c', createdAt: '2026-12-03T01:00:00.000Z' }],
      boxPulls: [{ id: 'p', spiritId: 6, rarity: 'N', ownedSpiritId: 'x', pityCounterBefore: 0, createdAt: '2026-12-02T00:00:00.000Z' }],
    }],
  }
  const data = upgrade(old)
  const [child] = data.children
  assert.deepEqual(child.hatches.map((h) => [h.id, h.slotNo, h.growth]), [['x', 2, 0], ['y', 1, 10], ['z', null, 16000]])
  assert.equal(child.hatches[1].growthLogs[0].title, '练字')
  assert.equal(child.pointLedger[0].title, '练字')
  assert.equal(phasesOf(data, config).defaults.tasks[0].title, '练字')
  assert.equal(upgrade(data), data)
  detailOf(data, child, config)
  savePhase(data, null, { ...form(['k']), start: true }, config)
  assert.equal(overviewOf(data, config).children[0].slots[0].spiritId, 1)
})

test('图鉴只开放有小朋友达到过的等级', () => {
  const { data, kids } = setup(2)
  kids[0].hatches = [egg('a', 6, 1, 700, 5), egg('b', 1, 2)]
  kids[1].hatches = [egg('c', 6, 1, 170, 3)]
  assert.deepEqual(childrenOf(data, config).bestLevels, { 1: 1, 6: 5 })
})

test('登记校验', () => {
  const data = { children: [] }
  assert.throws(() => registerChild(data, { nickname: ' ', grade: '一年级' }, config), /昵称/)
  assert.throws(() => registerChild(data, { nickname: '小鹏', grade: '大学' }, config), /年级/)
  registerChild(data, { nickname: '小鹏', grade: '一年级' }, config)
  assert.throws(() => registerChild(data, { nickname: '小鹏', grade: '二年级' }, config), /已经有/)
})

test('JSON 文件：并发写入不丢数据，内容损坏时不覆盖', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'hatchers-'))
  const file = path.join(dir, 'children.json')
  try {
    const store = createStore(file)
    await Promise.all(Array.from({ length: 30 }, (_, i) => store.update((d) => void d.children.push(i))))
    assert.equal((await store.read()).children.length, 30)
    await writeFile(file, JSON.stringify({ version: 1, children: [] }))
    const reopened = createStore(file)
    await reopened.update(() => {})
    assert.equal(JSON.parse(await readFile(path.join(dir, 'children.v1.json'), 'utf8')).version, 1)
    assert.equal(JSON.parse(await readFile(file, 'utf8')).version, 2)
    await writeFile(file, '{坏的')
    await assert.rejects(store.update((d) => void d.children.push(1)))
    assert.equal(await readFile(file, 'utf8'), '{坏的')
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})
