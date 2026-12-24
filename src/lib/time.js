// 时间统一按上海时间显示，和服务端切日一致
const format = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})
function parts(iso) {
  const p = Object.fromEntries(format.formatToParts(new Date(iso)).map((x) => [x.type, x.value]))
  return { day: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` }
}
export const dayText = (iso) => (iso ? parts(iso).day : '—')
export const shortDay = (iso) => (iso ? parts(iso).day.slice(5) : '—')
export const timeText = (iso) => parts(iso).time
export const fullText = (iso) => `${dayText(iso)} ${timeText(iso)}`
export const shortText = (iso) => `${shortDay(iso)} ${timeText(iso)}`

/** 今天 18:40 / 昨天 20:12 / 12 月 21 日 */
export function agoText(iso, today) {
  if (!iso) return '还没有'
  const { day, time } = parts(iso)
  const gap = Math.round((Date.parse(today) - Date.parse(day)) / 86_400_000)
  if (gap === 0) return `今天 ${time}`
  if (gap === 1) return `昨天 ${time}`
  const [y, m, d] = day.split('-').map(Number)
  return `${y === Number(today.slice(0, 4)) ? '' : `${y} 年 `}${m} 月 ${d} 日`
}
