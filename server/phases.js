// 阶段：草稿 → 进行中 → 已结束，同时只有一个进行中。
import { GameError, addHatch, drawStarter, findChild, intFrom, textFrom } from './game.js'

const randomUUID = () => crypto.randomUUID()
const DAY = /^\d{4}-\d{2}-\d{2}$/
const isDay = (v) => typeof v === 'string' && DAY.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().startsWith(v)

export function findPhase(data, id) {
  const phase = data.phases.find((p) => p.id === id)
  if (!phase) throw new GameError(404, '找不到这个阶段')
  return phase
}
export const currentPhase = (data) => data.phases.find((p) => p.status === 'active') ?? null

export function activePhase(data, id) {
  const phase = findPhase(data, id)
  if (phase.status !== 'active') throw new GameError(409, '这个阶段不在进行中')
  return phase
}
/** 小朋友正在参加的阶段；开盲盒、送蛋、换槽都要在阶段里进行。 */
export function phaseOfChild(data, childId) {
  const phase = currentPhase(data)
  if (!phase?.childIds.includes(childId)) throw new GameError(409, '这位小朋友没有参加进行中的阶段，请先在「阶段」里加入')
  return phase
}

function taskFrom(input, data, { game }) {
  const childIds = input?.childIds ?? null
  if (childIds !== null) {
    if (!Array.isArray(childIds) || !childIds.length) throw new GameError(400, '请选择要做这个任务的小朋友')
    childIds.forEach((id) => findChild(data, id))
  }
  return {
    title: textFrom(input?.title, '任务内容', 30),
    points: intFrom(input.points, '任务积分', 1, game.dailyPointsCap),
    confirmBy: input.confirmBy === '家长' ? '家长' : '老师',
    childIds: childIds && [...new Set(childIds)],
  }
}
function assertTitles(tasks) {
  if (new Set(tasks.map((t) => t.title)).size !== tasks.length) throw new GameError(409, '已经有同名的任务了')
}

function fieldsFrom(input, data, config, old) {
  const { game } = config
  if (!isDay(input.startDate) || !isDay(input.endDate)) throw new GameError(400, '请填写起止日期')
  if (input.endDate < input.startDate) throw new GameError(400, '结束日期不能早于开始日期')
  if (!Array.isArray(input.childIds) || !Array.isArray(input.tasks)) throw new GameError(400, '请求格式不对')
  const childIds = [...new Set(input.childIds)]
  childIds.forEach((id) => findChild(data, id))
  const tasks = input.tasks.map((t) => ({
    id: old?.tasks.some((o) => o.id === t.id) ? t.id : randomUUID(),
    ...taskFrom(t, data, config),
  }))
  assertTitles(tasks)
  return {
    name: textFrom(input.name, '阶段名称', 30),
    startDate: input.startDate,
    endDate: input.endDate,
    maxSlots: intFrom(input.maxSlots, '孵化槽数', 1, game.maxSlotsLimit),
    boxCost: intFrom(input.boxCost, '开盲盒积分', 1, 10_000),
    starterEgg: !!input.starterEgg,
    carryOver: !!input.carryOver,
    childIds,
    tasks,
  }
}

/** 新建或修改阶段；start 为 true 时接着开始。 */
export function savePhase(data, id, input, config, now = new Date()) {
  const old = id ? findPhase(data, id) : null
  if (old?.status === 'ended') throw new GameError(409, '已经结束的阶段不能修改')
  const fields = fieldsFrom(input, data, config, old)
  const phase = old ?? { id: randomUUID(), status: 'draft', createdAt: now.toISOString(), starterGiven: [] }
  // 开始以后，起始蛋和沿用设置已经生效，不能再改
  if (old?.status === 'active') Object.assign(fields, { starterEgg: old.starterEgg, carryOver: old.carryOver })
  Object.assign(phase, fields)
  if (!old) data.phases.push(phase)
  if (phase.status === 'active') {
    assertReady(phase)
    settle(data, phase, config, now)
  } else if (input.start) startPhase(data, phase, config, now)
  return phase
}

function assertReady(phase) {
  if (!phase.childIds.length) throw new GameError(400, '请至少选一位参与的小朋友')
  if (!phase.tasks.length) throw new GameError(400, '请至少添加一个每日任务')
}

function startPhase(data, phase, config, now) {
  const running = currentPhase(data)
  if (running) throw new GameError(409, `「${running.name}」还在进行中，结束它以后才能开始新的阶段`)
  assertReady(phase)
  phase.status = 'active'
  phase.startedAt = now.toISOString()
  settle(data, phase, config, now)
}

/** 让参与者符合阶段设置：收起旧蛋、收回多余的槽、发起始蛋。每次保存都可以重复执行。 */
function settle(data, phase, config, now) {
  for (const id of phase.childIds) {
    const child = findChild(data, id)
    for (const h of child.hatches) {
      if (!phase.carryOver && h.phaseId !== phase.id) Object.assign(h, { archived: true, slotNo: null })
      if (h.slotNo > phase.maxSlots) h.slotNo = null
    }
    if (phase.starterEgg && !phase.starterGiven.includes(id)) {
      phase.starterGiven.push(id)
      addHatch(child, drawStarter(config), { phase, source: '活动奖励', note: '阶段起始蛋' }, now)
    }
  }
}

/** 登记后直接加入进行中的阶段。 */
export function joinPhase(data, phase, childId, config, now = new Date()) {
  if (!phase.childIds.includes(childId)) phase.childIds.push(childId)
  settle(data, phase, config, now)
}

/** 结束后孵蛋记录和积分余额都保留。 */
export function endPhase(data, id, now = new Date()) {
  Object.assign(activePhase(data, id), { status: 'ended', endedAt: now.toISOString() })
}

export function deleteDraft(data, id) {
  if (findPhase(data, id).status !== 'draft') throw new GameError(409, '只能删除草稿')
  data.phases = data.phases.filter((p) => p.id !== id)
}

/** 任务页：修改只影响以后的加分；删除后完成记录和积分都保留。 */
export function saveTask(data, phaseId, taskId, input, config) {
  const phase = activePhase(data, phaseId)
  if (taskId && !phase.tasks.some((t) => t.id === taskId)) throw new GameError(404, '找不到这个任务')
  const task = { id: taskId ?? randomUUID(), ...taskFrom(input, data, config) }
  const tasks = taskId ? phase.tasks.map((t) => (t.id === taskId ? task : t)) : [...phase.tasks, task]
  assertTitles(tasks)
  phase.tasks = tasks
}
export function removeTask(data, phaseId, taskId) {
  const phase = activePhase(data, phaseId)
  if (!phase.tasks.some((t) => t.id === taskId)) throw new GameError(404, '找不到这个任务')
  phase.tasks = phase.tasks.filter((t) => t.id !== taskId)
}
