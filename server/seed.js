// 演示数据：一个进行中的阶段和 12 位虚构的小朋友，记录都按真实规则算出来。
import { dayOf, levelOf } from '../shared/rules.js'
import { addHatch, awardPoints, feedHatch, markSeen, openBox, registerChild } from './game.js'
import { savePhase } from './phases.js'

const DAY = 86_400_000
const ago = (days) => new Date(Date.now() - days * DAY)

export function seedDemo(data, config) {
  const { spirits, levels, game } = config
  const day = (date) => dayOf(date, game.timeZone)
  const start = ago(20)
  const names = ['小鹏', '朵朵', '乐乐', '安安', '小宇', '果果', '糖糖', '豆豆', '皮皮', '月月', '演示孵化', '演示满级']
  const kids = names.map((nickname, i) => registerChild(data, { nickname, grade: game.grades[1 + (i % 6)] }, config, start))
  const phase = savePhase(data, null, {
    name: '演示阶段', startDate: day(start), endDate: day(ago(-21)), maxSlots: 3, boxCost: levels.box.cost,
    starterEgg: true, carryOver: true, childIds: kids.map((c) => c.id), tasks: game.tasks, start: true,
  }, config, start)

  // 前 10 位：按天做任务、一部分积分养蛋，够分就开盒，记录都是真实规则算出来的；今天有一半还没加分
  kids.slice(0, 10).forEach((child, k) => {
    for (let d = 19; d >= (k % 2 ? 1 : 0); d--) {
      const taskIds = phase.tasks.filter((_, t) => (d * 7 + k * 5 + t * 3) % 4 !== 0).map((t) => t.id)
      awardPoints(child, phase, { taskIds }, config, d ? ago(d) : new Date())
      const eggs = child.hatches.filter((h) => h.level < 10)
      const egg = eggs[(d % 4 ? 0 : 1) % eggs.length]
      feedHatch(child, phase, egg.id, Math.min(60, child.wallet.balance), config, d ? ago(d) : new Date())
      if ((d % 2 || k % 3) && child.wallet.balance >= phase.boxCost + k * 10) openBox(child, phase, config, d ? ago(d) : new Date())
    }
    markSeen(child)
  })
  const setLevel = (hatch, growth) => {
    const { rarity } = spirits.find((s) => s.id === hatch.spiritId)
    hatch.growth = growth
    hatch.level = levelOf(growth, levels.thresholds[rarity])
    hatch.levelUps = Array.from({ length: hatch.level }, (_, i) => ({ level: i + 1, at: hatch.obtainedAt, seen: true }))
    if (hatch.level === 10) hatch.slotNo = null
  }
  // 差 10 分就破壳：用 10 积分养它就能看到孵化动画
  const [near, all] = kids.slice(10)
  near.hatches = []
  setLevel(addHatch(near, 6, { phase, source: '盲盒' }), 140)
  near.wallet = { balance: 80, lifetimeEarned: 80 }
  // 全图鉴：20 只都满级
  all.hatches = []
  for (const s of spirits) setLevel(addHatch(all, s.id, { phase, source: '补发', note: '演示' }), levels.thresholds[s.rarity][9])
  all.wallet = { balance: 2000, lifetimeEarned: 2000 }
}
