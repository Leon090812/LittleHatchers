import levels from '../config/levels.json'
import palette from '../config/palette.json'
import signatureSkills from '../config/signature_skills.json'
import timeline from '../config/skill_timeline.json'
import spirits from '../config/spirits.json'

export { levels, palette, spirits }

/** public/assets 里的图片地址；发布到子路径时自动带上前缀。 */
export const asset = (path) => `${import.meta.env.BASE_URL}assets/${path}`

const byId = new Map(spirits.map((s) => [s.id, s]))
export const spiritOf = (id) => byId.get(id)
export const thresholdsOf = (spirit) => levels.thresholds[spirit.rarity]
export const tierName = (level) => levels.tiers[level - 1].name
export const signatureOf = (spiritId) => signatureSkills.find((s) => s.spiritId === spiritId)
export const timelineOf = (level) => timeline.find((t) => t.level === level)
export const spiritNo = (id) => `No.${String(id).padStart(2, '0')}`
export const formatNumber = (n) => n.toLocaleString('zh-CN')

export const FIRST_SKILL_LEVEL = 3
export const SIGNATURE_LEVEL = 7

/** 标志物名称，用在技能说明里（闪电兽在配色表里没有单独一项）。 */
const nounOf = (id) => palette.spiritFx[id]?.noun ?? '闪电'
export const skillDescription = (spirit, level) =>
  timelineOf(level).choreography.replaceAll('{n}', nounOf(spirit.id)).replaceAll('{e}', spirit.element)

/** 每阶卡片底色。 */
export function cardVars(level) {
  const style = levels.cardStyle[level]
  return {
    '--card-bg': style.bg,
    '--card-text': style.text,
    '--card-sub': style.subText ?? style.text,
    '--card-glow': style.glow ?? '0 0 0 transparent',
  }
}
export const cardClass = (level) => ({ 'card-gold': level === 9, 'card-rainbow': level === 10 })
