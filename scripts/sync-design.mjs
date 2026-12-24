// 从设计素材包同步素材，并从画布原型里提取特效片段。
// 用法：npm run sync:design [-- 素材包目录]
// 输出（请勿手改，重跑会覆盖）：
//   public/assets/{eggs,forms,effects,ui}  静态图片
//   src/config/*.json                      精灵、门槛、技能、配色配置
//   src/generated/auras.json               每只精灵每阶的光环配色和星光位置
//   src/generated/fx/NN.json               每只精灵的 8 个等级技能 + 招牌技特效片段
import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const design = path.resolve(
  process.argv[2] ?? path.join(root, '../LittleHatchers.Doc/03_UIDesign/LittleHatchers_assets'),
)
const read = (p) => readFile(path.join(design, p), 'utf8')
const writeJson = (p, value) => writeFile(path.join(root, p), JSON.stringify(value, null, 1) + '\n')

// 先确认素材包可读，再清理旧输出
const ultimate = await read('prototype/Ultimate.dc.html')
const skills = await read('prototype/Skills.dc.html')
const configs = (await readdir(path.join(design, 'config'))).filter((f) => f.endsWith('.json'))

await rm(path.join(root, 'public/assets'), { recursive: true, force: true })
for (const dir of ['eggs', 'forms', 'effects']) {
  await cp(path.join(design, dir), path.join(root, 'public/assets', dir), { recursive: true })
}
await mkdir(path.join(root, 'public/assets/ui'), { recursive: true })
for (const f of ['giftbox.svg', 'giftbox.png']) {
  await cp(path.join(design, 'ui', f), path.join(root, 'public/assets/ui', f))
}
await mkdir(path.join(root, 'src/config'), { recursive: true })
for (const f of configs) await cp(path.join(design, 'config', f), path.join(root, 'src/config', f))
await cp(path.join(design, 'css/animations.css'), path.join(root, 'src/styles/animations.css'))
await mkdir(path.join(root, 'src/generated/fx'), { recursive: true })

/** 取出 <sc-if value="{{ key }}"> 里的内容，支持嵌套。 */
function block(html, key) {
  const start = html.indexOf(`<sc-if value="{{ ${key} }}"`)
  if (start < 0) throw new Error(`原型里找不到 ${key}`)
  const from = html.indexOf('>', start) + 1
  const re = /<sc-if|<\/sc-if>/g
  re.lastIndex = from
  let depth = 1
  for (let m; (m = re.exec(html)); ) {
    depth += m[0] === '<sc-if' ? 1 : -1
    if (!depth) return html.slice(from, m.index)
  }
  throw new Error(`${key} 没有闭合`)
}

/** 血条、烟雾由 BattleStage 按 JSON 时序渲染，伤害数字和招式名换成占位符。 */
function cleanFx(html) {
  const damage = Number(html.match(/class="fx-(?:up|big)"[^>]*>-(\d+)</)?.[1])
  if (!damage) throw new Error('特效片段里没有伤害数字')
  const out = html
    .replace(/<div class="fx-smoke"[^>]*><\/div>/g, '')
    .replace(/<div style="[^"]*"><div class="fx-lag"[^>]*><\/div><div class="fx-drain"[^>]*><\/div><\/div>/g, '')
    .replace(/<span style="[^"]*">HP<\/span>/g, '')
    .replace(/(class="fx-(?:up|big)"[^>]*>-)\d+</, '$1{{ damage }}<')
    .replaceAll('九天雷神降临', '{{ ult }}')
  if (/fx-(?:lag|drain|smoke)|<script|\son\w+=/.test(out)) throw new Error('特效片段清理不完整')
  return { html: out, damage }
}

function aura(html) {
  const stars = [...html.matchAll(/<svg class="twinkle"[^>]*width="(\d+)"[^>]*left: ([\d.]+)%; top: ([\d.]+)%; animation-delay: ([\d.]+)s[^>]*>.*?fill="(#\w+)"/g)]
  return {
    glow: html.match(/radial-gradient\(circle, (#\w+)/)?.[1] ?? null,
    rings: [...html.matchAll(/stroke="(#\w+)" stroke-width="[\d.]+" stroke-dasharray="(?:3 12|22 10)"/g)].map((m) => m[1]),
    orbit: [...html.matchAll(/<circle cx="[\d.]+" cy="[\d.]+" r="[\d.]+" fill="(#\w+)" stroke="#fff" stroke-width="2">/g)].map((m) => m[1]),
    // 尺寸换算成占舞台宽度的百分比（原型舞台 300px）
    stars: stars.map((m) => ({ size: +(m[1] / 3).toFixed(1), x: +m[2], y: +m[3], delay: +m[4], color: m[5] })),
  }
}

const auras = {}
for (let i = 0; i < 20; i++) {
  auras[i + 1] = {}
  const levels = {}
  for (let lv = 3; lv <= 10; lv++) {
    if (lv >= 4) auras[i + 1][lv] = aura(block(ultimate, `cr.k${i}_${lv}`))
    levels[lv] = cleanFx(block(ultimate, `fx.s${i}_${lv}`)).html
  }
  const signature = cleanFx(block(skills, `k${i}`))
  await writeJson(`src/generated/fx/${String(i + 1).padStart(2, '0')}.json`, {
    levels,
    signature: signature.html,
    signatureDamage: signature.damage,
  })
}
await writeJson('src/generated/auras.json', auras)
console.log('素材同步完成：', design)
