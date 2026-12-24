// 数据文件从第 1 版（每人一只陪伴精灵）升级到第 2 版（阶段 + 孵化槽）。
import { MAX_LEVEL } from '../shared/rules.js'

const LEGACY_SLOTS = 3

export function upgrade(data) {
  if ((data.version ?? 1) >= 2) return data
  const { tasks, children, ...rest } = data
  return {
    ...rest,
    version: 2,
    // 以前在页面上发布的任务，留作新建第一个阶段时的初始任务
    ...(tasks ? { taskTemplate: tasks.map((t) => ({ ...t, confirmBy: t.confirmBy ?? '老师' })) } : {}),
    phases: [],
    children: children.map(upgradeChild),
  }
}

function upgradeChild({ ownedSpirits = [], ...child }) {
  const titles = new Map(child.taskCompletions.map((t) => [t.id, t.title]))
  // 原来的陪伴精灵进 1 号槽，其余没满级的按获得先后补满
  const order = ownedSpirits
    .filter((s) => s.level < MAX_LEVEL)
    .sort((a, b) => b.isActive - a.isActive || String(a.obtainedAt).localeCompare(String(b.obtainedAt)))
    .slice(0, LEGACY_SLOTS)
  return {
    ...child,
    taskCompletions: child.taskCompletions.map((t) => ({ phaseId: null, ...t })),
    pointLedger: child.pointLedger.map(({ growthDelta, ownedSpiritId, ...l }) => ({
      phaseId: null, ...l, title: l.reason === 'task' ? titles.get(l.refId) ?? '任务' : '开盲盒',
    })),
    boxPulls: child.boxPulls.map(({ ownedSpiritId, ...p }) => ({ phaseId: null, ...p, hatchId: ownedSpiritId })),
    hatches: ownedSpirits.map(({ isActive, ...s }) => ({
      ...s,
      phaseId: null,
      source: '盲盒',
      note: '',
      slotNo: order.includes(ownedSpirits.find((o) => o.id === s.id)) ? order.findIndex((o) => o.id === s.id) + 1 : null,
      archived: false,
      // 旧版没有记每一阶的达成时间，at 为空表示不清楚
      levelUps: Array.from({ length: s.level }, (_, i) => ({ level: i + 1, at: i ? null : s.obtainedAt, seen: true })),
      growthLogs: child.pointLedger
        .filter((l) => l.ownedSpiritId === s.id && l.growthDelta)
        .map((l) => ({ id: l.id, delta: l.growthDelta, title: titles.get(l.refId) ?? '任务', points: l.delta, sharedAmong: 1, growthAfter: null, createdAt: l.createdAt })),
    })),
  }
}
