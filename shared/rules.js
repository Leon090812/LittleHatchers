// 积分、盲盒、升级规则。纯函数，前后端和测试共用；数值全部来自配置文件。

export const MAX_LEVEL = 10

/** 按累计成长值和稀有度门槛表算等级（1–10）。 */
export function levelOf(growth, thresholds) {
  let level = 1
  thresholds.forEach((need, i) => {
    if (growth >= need) level = i + 1
  })
  return level
}

/** 当前等级到下一级的进度。 */
export function progressOf(growth, thresholds) {
  const level = levelOf(growth, thresholds)
  if (level >= MAX_LEVEL) return { level, next: null, remaining: 0, percent: 100 }
  const from = thresholds[level - 1]
  const next = thresholds[level]
  return {
    level,
    next,
    remaining: next - growth,
    percent: Math.floor(((growth - from) / (next - from)) * 100),
  }
}

/** 连续 pity.after 次没出 SR 以上时，用保底表。 */
export function ratesFor(pityCounter, box) {
  return pityCounter >= box.pity.after ? box.pity.rates : box.rates
}

/** 先抽稀有度，再在该稀有度里等概率抽一只。random 返回 [0, 1)。 */
export function drawSpirit(spirits, pityCounter, box, random) {
  const rates = Object.entries(ratesFor(pityCounter, box))
  let x = random() * rates.reduce((sum, [, weight]) => sum + weight, 0)
  let rarity = rates.at(-1)[0]
  for (const [name, weight] of rates) {
    if (x < weight) {
      rarity = name
      break
    }
    x -= weight
  }
  const pool = spirits.filter((s) => s.rarity === rarity)
  return pool[Math.floor(random() * pool.length)]
}

export const isHighRarity = (rarity) => rarity === 'SR' || rarity === 'SSR'

/** 再开几次必得 SR 以上。 */
export const pityLeft = (pityCounter, box) => Math.max(1, box.pity.after + 1 - pityCounter)

/** 服务端日期（YYYY-MM-DD），按配置时区零点切日。 */
export function dayOf(date, timeZone) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(date)
}

/** 孵蛋状态由等级推出。 */
export const statusOf = (level) => (level <= 2 ? '孵化中' : level < MAX_LEVEL ? '成长中' : '已满级')

/** 两个 YYYY-MM-DD 之间相差几天。 */
export const daysBetween = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000)
