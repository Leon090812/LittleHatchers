// 小朋友、孵蛋、积分、盲盒的规则。只改传进来的数据，落盘由 store 负责。
import { randomInt, randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { MAX_LEVEL, dayOf, drawSpirit, isHighRarity, levelOf } from '../shared/rules.js'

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

export class GameError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

const secureRandom = () => randomInt(0, 2 ** 32) / 2 ** 32

/** 去掉首尾空格并限制长度的必填文字。 */
export function textFrom(value, label, max) {
  const text = typeof value === 'string' ? value.trim() : ''
  if (!text) throw new GameError(400, `请填写${label}`)
  if ([...text].length > max) throw new GameError(400, `${label}最多 ${max} 个字`)
  return text
}
export function intFrom(value, label, min, max) {
  if (!Number.isInteger(value) || value < min || value > max) throw new GameError(400, `${label}要填 ${min} 到 ${max} 的整数`)
  return value
}

// ── 小朋友 ──────────────────────────────

/** 登记资料：只收昵称和年级。 */
function profileFrom(input, game) {
  const nickname = textFrom(input?.nickname, '昵称', 12)
  if (!game.grades.includes(input.grade)) throw new GameError(400, '请选择年级')
  return { nickname, grade: input.grade }
}

function assertUnique(data, nickname, exceptId) {
  if (data.children.some((c) => c.id !== exceptId && c.nickname === nickname)) {
    throw new GameError(409, `已经有叫「${nickname}」的小朋友了，换一个昵称吧`)
  }
}

export function findChild(data, id) {
  const child = data.children.find((c) => c.id === id)
  if (!child) throw new GameError(404, '找不到这位小朋友')
  return child
}

export function registerChild(data, input, { game }, now = new Date()) {
  const profile = profileFrom(input, game)
  assertUnique(data, profile.nickname)
  const child = {
    id: randomUUID(),
    ...profile,
    createdAt: now.toISOString(),
    wallet: { balance: 0, lifetimeEarned: 0 },
    pityCounter: 0,
    hatches: [],
    taskCompletions: [],
    pointLedger: [],
    boxPulls: [],
  }
  data.children.push(child)
  return child
}

export function updateChild(data, id, input, { game }) {
  const child = findChild(data, id)
  const profile = profileFrom(input, game)
  assertUnique(data, profile.nickname, id)
  return Object.assign(child, profile)
}

// ── 孵化槽和孵蛋记录 ──────────────────────────────

function freeSlot(child, maxSlots) {
  for (let n = 1; n <= maxSlots; n++) if (!child.hatches.some((h) => h.slotNo === n)) return n
  return null
}

/** 新得到一枚蛋；有空槽就自动放进去。 */
export function addHatch(child, spiritId, { phase, source, note = '' }, now = new Date()) {
  const at = now.toISOString()
  const hatch = {
    id: randomUUID(),
    phaseId: phase.id,
    spiritId,
    source,
    note,
    growth: 0,
    level: 1,
    slotNo: freeSlot(child, phase.maxSlots),
    archived: false,
    obtainedAt: at,
    levelUps: [{ level: 1, at, seen: true }],
    growthLogs: [],
  }
  child.hatches.push(hatch)
  return hatch
}

export const drawStarter = ({ spirits }, random = secureRandom) => {
  const pool = spirits.filter((s) => s.rarity === 'N')
  return pool[Math.floor(random() * pool.length)].id
}

const SOURCES = ['家长赠送', '活动奖励', '补发']

/** 送一枚蛋：不走概率和保底，必须写原因。spiritId 为空表示随机一枚 N 级蛋。 */
export function giftHatch(child, input, phase, config, now = new Date()) {
  if (!SOURCES.includes(input.source)) throw new GameError(400, '请选择来源')
  const note = textFrom(input.note, '原因', 40)
  const spiritId = input.spiritId ?? drawStarter(config)
  if (!config.spirits.some((s) => s.id === spiritId)) throw new GameError(400, '请选择精灵')
  return addHatch(child, spiritId, { phase, source: input.source, note }, now)
}

/** 把蛋放进第 slotNo 个槽（槽里原来的蛋换出，成长值保留）；hatchId 为空表示清空这个槽。 */
export function setSlot(child, slotNo, hatchId, phase) {
  intFrom(slotNo, '孵化槽', 1, phase.maxSlots)
  const current = child.hatches.find((h) => h.slotNo === slotNo)
  if (!hatchId) {
    if (current) current.slotNo = null
    return
  }
  const hatch = child.hatches.find((h) => h.id === hatchId)
  if (!hatch) throw new GameError(404, '找不到这枚蛋')
  if (hatch.level >= MAX_LEVEL) throw new GameError(409, '已经满级了，换一枚还在成长的蛋吧')
  if (hatch.archived) throw new GameError(409, '这是以前阶段的蛋，只留作记录')
  // 两枚都在槽里时互换位置
  if (current && current !== hatch) current.slotNo = hatch.slotNo
  hatch.slotNo = slotNo
}

function grow(hatch, delta, log, { spirits, levels }) {
  const { rarity } = spirits.find((s) => s.id === hatch.spiritId)
  hatch.growth += delta
  const level = levelOf(hatch.growth, levels.thresholds[rarity])
  for (let lv = hatch.level + 1; lv <= level; lv++) hatch.levelUps.push({ level: lv, at: log.createdAt, seen: false })
  hatch.level = level
  hatch.growthLogs.push({ id: randomUUID(), delta, ...log, growthAfter: hatch.growth })
  if (level >= MAX_LEVEL) hatch.slotNo = null
}

/** 还没播放过的升级动画，每枚蛋合成一条 { hatchId, spiritId, from, to }。 */
export const unseenLevelUps = (child) =>
  child.hatches.flatMap((h) => {
    const levels = h.levelUps.filter((l) => !l.seen).map((l) => l.level)
    return levels.length ? [{ hatchId: h.id, spiritId: h.spiritId, from: Math.min(...levels) - 1, to: Math.max(...levels) }] : []
  })

export function markSeen(child) {
  for (const h of child.hatches) for (const l of h.levelUps) l.seen = true
}

// ── 积分 ──────────────────────────────

export const tasksFor = (phase, childId) => phase.tasks.filter((t) => !t.childIds || t.childIds.includes(childId))
export const completionsOn = (child, day) => child.taskCompletions.filter((t) => t.date === day)
export const earnedOn = (child, day, timeZone) =>
  child.pointLedger.reduce((sum, l) => (l.delta > 0 && dayOf(new Date(l.createdAt), timeZone) === day ? sum + l.delta : sum), 0)

/** 一笔积分入账，只进余额；加给哪枚蛋由小朋友自己选（feedHatch）。超过单日上限的部分不计。 */
function credit(child, phase, want, { reason, title, refId }, config, now) {
  const { game } = config
  const today = dayOf(now, game.timeZone)
  const points = Math.max(0, Math.min(want, game.dailyPointsCap - earnedOn(child, today, game.timeZone)))
  if (!points) return 0
  const createdAt = now.toISOString()
  child.wallet.balance += points
  child.wallet.lifetimeEarned += points
  child.pointLedger.push({ id: randomUUID(), phaseId: phase.id, delta: points, reason, title, refId, createdAt })
  return points
}

/** 养蛋：把余额里的积分 1:1 加给选中的一枚蛋，不用在孵化槽里；满级后多余的不收。 */
export function feedHatch(child, phase, hatchId, points, config, now = new Date()) {
  const hatch = child.hatches.find((h) => h.id === hatchId)
  if (!hatch) throw new GameError(404, '找不到这枚蛋')
  if (hatch.archived) throw new GameError(409, '这是以前阶段的蛋，只留作记录')
  if (hatch.level >= MAX_LEVEL) throw new GameError(409, '已经满级了，换一枚还在成长的蛋吧')
  const spirit = config.spirits.find((s) => s.id === hatch.spiritId)
  const room = config.levels.thresholds[spirit.rarity][MAX_LEVEL - 1] - hatch.growth
  if (!child.wallet.balance) throw new GameError(409, '还没有积分，先去完成任务吧')
  intFrom(points, '积分', 1, Math.min(child.wallet.balance, room))
  const createdAt = now.toISOString()
  child.wallet.balance -= points
  child.pointLedger.push({ id: randomUUID(), phaseId: phase.id, delta: -points, reason: 'feed', title: `养蛋 · ${spirit.name}`, refId: hatch.id, createdAt })
  grow(hatch, points, { title: '用积分养蛋', createdAt }, config)
}

/**
 * 给一位小朋友加分：可以同时勾几个任务，再加一笔其他加分。
 * 同一任务每天只计一次；返回 wanted（这次应得）和 awarded（扣掉上限后实得）。
 */
export function awardPoints(child, phase, { taskIds = [], extra = null }, config, now = new Date()) {
  const date = dayOf(now, config.game.timeZone)
  let wanted = 0
  let awarded = 0
  for (const task of tasksFor(phase, child.id)) {
    if (!taskIds.includes(task.id) || completionsOn(child, date).some((t) => t.taskId === task.id)) continue
    const id = randomUUID()
    const points = credit(child, phase, task.points, { reason: 'task', title: task.title, refId: id }, config, now)
    // 标题一起存下来，以后改了任务，历史记录仍然看得懂
    child.taskCompletions.push({ id, phaseId: phase.id, taskId: task.id, title: task.title, date, points, createdAt: now.toISOString() })
    wanted += task.points
    awarded += points
  }
  if (extra) {
    wanted += extra.points
    awarded += credit(child, phase, extra.points, { reason: 'extra', title: extra.title, refId: null }, config, now)
  }
  return { wanted, awarded }
}

/** 单人或批量加分。 */
export function awardMany(data, phase, input, config, now = new Date()) {
  const childIds = [...new Set(Array.isArray(input.childIds) ? input.childIds : [])]
  if (!childIds.length) throw new GameError(400, '请选择小朋友')
  if (childIds.some((id) => !phase.childIds.includes(id))) throw new GameError(409, '有小朋友不在这个阶段里，刷新后再试')
  const taskIds = Array.isArray(input.taskIds) ? input.taskIds : []
  if (taskIds.some((id) => !phase.tasks.some((t) => t.id === id))) throw new GameError(404, '有任务已经被删除了，刷新后再试')
  const extra = input.extra
    ? { points: intFrom(input.extra.points, '加分', 1, config.game.dailyPointsCap), title: textFrom(input.extra.title, '加分原因', 30) }
    : null
  if (!taskIds.length && !extra) throw new GameError(400, '请选择任务或填写其他加分')
  return childIds.map((id) => ({ childId: id, ...awardPoints(findChild(data, id), phase, { taskIds, extra }, config, now) }))
}

// ── 盲盒 ──────────────────────────────

/** 开盲盒：扣积分、抽取、保底计数和流水在同一次写入里完成。已经加给蛋的积分不受影响。 */
export function openBox(child, phase, { spirits, levels }, now = new Date(), random = secureRandom) {
  const cost = phase.boxCost
  const short = cost - child.wallet.balance
  if (short > 0) throw new GameError(409, `还差 ${short} 积分才能开盲盒`)

  const pityCounterBefore = child.pityCounter
  const spirit = drawSpirit(spirits, pityCounterBefore, levels.box, random)
  const createdAt = now.toISOString()
  const hatch = addHatch(child, spirit.id, { phase, source: '盲盒' }, now)
  const pull = {
    id: randomUUID(), phaseId: phase.id, spiritId: spirit.id, rarity: spirit.rarity,
    hatchId: hatch.id, pityCounterBefore, cost, createdAt,
  }
  child.wallet.balance -= cost
  child.pityCounter = isHighRarity(spirit.rarity) ? 0 : pityCounterBefore + 1
  child.boxPulls.push(pull)
  child.pointLedger.push({ id: randomUUID(), phaseId: phase.id, delta: -cost, reason: 'box', title: '开盲盒', refId: pull.id, createdAt })
  return { ...pull, slotNo: hatch.slotNo }
}
