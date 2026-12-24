// 各页面要的数据，全部从存储内容算出，不写回。
import { dayOf, daysBetween, pityLeft, statusOf } from '../shared/rules.js'
import { completionsOn, earnedOn, tasksFor, unseenLevelUps } from './game.js'
import { currentPhase } from './phases.js'

const brief = ({ id, spiritId, level, growth, slotNo }) => ({ id, spiritId, level, growth, slotNo })
const live = (child) => child.hatches.filter((h) => !h.archived)
const maxLevelOf = (hatches) => Math.max(0, ...hatches.map((h) => h.level))

/** 首页孵蛋总览。 */
export function overviewOf(data, config, now = new Date()) {
  const { game, levels } = config
  const today = dayOf(now, game.timeZone)
  const phase = currentPhase(data)
  if (!phase) return { phase: null, today, hasChildren: data.children.length > 0, drafts: data.phases.filter((p) => p.status === 'draft').length }

  const members = data.children.filter((c) => phase.childIds.includes(c.id))
  const children = members.map((c) => ({
    id: c.id,
    nickname: c.nickname,
    today: earnedOn(c, today, game.timeZone),
    balance: c.wallet.balance,
    pityLeft: pityLeft(c.pityCounter, levels.box),
    maxLevel: maxLevelOf(live(c)),
    slots: Array.from({ length: phase.maxSlots }, (_, i) => {
      const h = c.hatches.find((x) => x.slotNo === i + 1)
      return h ? brief(h) : null
    }),
    spares: live(c).filter((h) => !h.slotNo && h.level < 10).map(brief),
    levelUps: unseenLevelUps(c),
    taskIds: tasksFor(phase, c.id).map((t) => t.id),
    doneTaskIds: completionsOn(c, today).map((t) => t.taskId),
  }))
  return {
    today,
    dailyPointsCap: game.dailyPointsCap,
    phase: {
      id: phase.id, name: phase.name, startDate: phase.startDate, endDate: phase.endDate, boxCost: phase.boxCost,
      day: daysBetween(phase.startDate, today) + 1, days: daysBetween(phase.startDate, phase.endDate) + 1,
      tasks: phase.tasks,
    },
    stats: {
      members: members.length,
      credited: children.filter((c) => c.today > 0).length,
      hatching: members.reduce((n, c) => n + live(c).filter((h) => h.level <= 2).length, 0),
      hatched: hatchedIn(members, phase),
    },
    children,
  }
}

const hatchedIn = (members, phase) =>
  members.reduce((n, c) => n + c.hatches.filter((h) => {
    const at = h.levelUps.find((l) => l.level === 3)?.at
    return at && at >= phase.startedAt && (!phase.endedAt || at <= phase.endedAt)
  }).length, 0)

/** 阶段页：全部阶段，以及新建表单的初始内容。 */
export function phasesOf(data, { game, levels }, now = new Date()) {
  const last = data.phases.at(-1)
  return {
    today: dayOf(now, game.timeZone),
    limits: { points: game.dailyPointsCap, slots: game.maxSlotsLimit },
    children: data.children.map(({ id, nickname, grade }) => ({ id, nickname, grade })),
    defaults: {
      maxSlots: last?.maxSlots ?? levels.hatchSlots.default,
      boxCost: last?.boxCost ?? levels.box.cost,
      tasks: (last?.tasks ?? data.taskTemplate ?? game.tasks).map(({ id, ...t }) => ({ childIds: null, ...t })),
    },
    phases: data.phases.toReversed().map((p) => {
      const members = data.children.filter((c) => p.childIds.includes(c.id))
      const sum = (pick) => members.reduce((n, c) => n + pick(c), 0)
      return {
        ...p,
        stats: p.status === 'draft' ? null : {
          points: sum((c) => c.pointLedger.reduce((n, l) => (l.phaseId === p.id && l.delta > 0 ? n + l.delta : n), 0)),
          boxes: sum((c) => c.boxPulls.filter((b) => b.phaseId === p.id).length),
          hatched: hatchedIn(members, p),
        },
      }
    }),
  }
}

/** 任务页：当前阶段的任务，加上每位小朋友的完成记录。 */
export function tasksOf(data, { game }, now = new Date()) {
  const phase = currentPhase(data)
  return {
    today: dayOf(now, game.timeZone),
    dailyPointsCap: game.dailyPointsCap,
    phase: phase && { id: phase.id, name: phase.name, tasks: phase.tasks },
    children: !phase ? [] : data.children.filter((c) => phase.childIds.includes(c.id)).map((c) => ({
      id: c.id, nickname: c.nickname, taskIds: tasksFor(phase, c.id).map((t) => t.id), completions: c.taskCompletions,
      extras: c.pointLedger.filter((l) => l.reason === 'extra').map((l) => ({ id: l.id, title: l.title, points: l.delta, date: dayOf(new Date(l.createdAt), game.timeZone), createdAt: l.createdAt })),
    })),
  }
}

/** 每种精灵在全部小朋友里养到的最高等级；图鉴和技能演示只给看达到过的。 */
function bestLevelsOf(children) {
  const best = {}
  for (const h of children.flatMap((c) => c.hatches)) best[h.spiritId] = Math.max(best[h.spiritId] ?? 0, h.level)
  return best
}

/** 小朋友列表。 */
export function childrenOf(data, { game }, now = new Date()) {
  const today = dayOf(now, game.timeZone)
  const phase = currentPhase(data)
  return {
    today,
    grades: game.grades,
    phaseName: phase?.name ?? null,
    bestLevels: bestLevelsOf(data.children),
    children: data.children.map((c) => {
      const count = { 孵化中: 0, 成长中: 0, 已满级: 0 }
      for (const h of c.hatches) count[statusOf(h.level)]++
      return {
        id: c.id, nickname: c.nickname, grade: c.grade,
        eggs: c.hatches.length,
        species: new Set(c.hatches.map((h) => h.spiritId)).size,
        count: Object.values(count),
        maxLevel: maxLevelOf(c.hatches),
        slots: c.hatches.filter((h) => h.slotNo).sort((a, b) => a.slotNo - b.slotNo).map((h) => h.spiritId),
        today: earnedOn(c, today, game.timeZone),
        lifetimeEarned: c.wallet.lifetimeEarned,
        lastActiveAt: c.pointLedger.findLast((l) => l.delta > 0)?.createdAt ?? null,
      }
    }),
  }
}

/** 孵蛋明细。 */
export function detailOf(data, child, { game, levels }) {
  const phase = currentPhase(data)
  const joined = phase?.childIds.includes(child.id)
  // 从现在的余额往回推每一笔之后的余额
  let balance = child.wallet.balance
  const ledger = child.pointLedger.toReversed().map((l) => {
    const row = { ...l, balance }
    balance -= l.delta
    return row
  })
  return {
    ...child,
    pointLedger: ledger,
    boxPulls: child.boxPulls.toReversed(),
    pityLeft: pityLeft(child.pityCounter, levels.box),
    levelUps: unseenLevelUps(child),
    grades: game.grades,
    dailyPointsCap: game.dailyPointsCap,
    phase: joined
      ? { id: phase.id, name: phase.name, maxSlots: phase.maxSlots, boxCost: phase.boxCost, tasks: phase.tasks }
      : null,
    taskIds: joined ? tasksFor(phase, child.id).map((t) => t.id) : [],
    doneTaskIds: completionsOn(child, dayOf(new Date(), game.timeZone)).map((t) => t.taskId),
  }
}
