// The example land: a dry hill with a rounded ridge, gullies, farm plots and mortar craters. Everything here is the game's part.
import { clamp, dice, fbm, gradient, lerp, smooth } from '../src/noise.js'
const n1 = gradient(11), n2 = gradient(77), n3 = gradient(303)
const spine = (z) => 26 * Math.sin(z / 120) + 10 * Math.sin(z / 47)
const PLOTS = [[-128, 60, 13, 20, 0.5], [-150, 96, 11, 16, 0.7], [122, -96, 12, 22, -0.4], [148, -128, 14, 14, -0.3], [-172, -60, 15, 24, 0.2]].map(([x, z, w, l, a]) => ({ x, z, w, l, c: Math.cos(a), s: Math.sin(a), h: 0 }))
const STEPS = { x: 165, z: 70, rx: 78, rz: 95 }

function raw(x, z) {
  const wx = x + 14 * fbm(n1, x / 90, z / 90, 3), wz = z + 14 * fbm(n2, x / 90, z / 90, 3), d = Math.abs(wx - spine(wz)), along = 1 - smooth(190, 330, Math.abs(wz))
  let h = 50 * Math.exp(-Math.pow(d / 92, 1.9)) * along * (1 + 0.16 * n1(3.3, wz / 80))
  const side = wx > spine(wz) ? 41.7 : 5.2, mz = wz + 46 * fbm(n1, x / 95 + side, z / 95, 3) + (side > 9 ? 1 : -1) * d * 0.35, g = 1 - Math.abs(n2(mz / 105 + side, d / 160 + side)) * 2.3
  h -= 11 * Math.pow(clamp(g), 3.2) * smooth(18, 70, d) * (1 - smooth(120, 230, d)) * along + 5 * Math.exp(-Math.pow((d - 150) / 26, 2)) * along
  h += 7 * fbm(n3, x / 210, z / 210, 4) + 1.7 * fbm(n1, x / 31, z / 31, 3) + 0.42 * fbm(n2, x / 7, z / 7, 2)
  return h + 95 * smooth(560, 1150, Math.hypot(x, z)) * (0.55 + 1.44 * Math.abs(fbm(n2, x / 330 + 9, z / 330, 4)))
}
const inPlot = (p, x, z) => { const u = (x - p.x) * p.c + (z - p.z) * p.s, v = -(x - p.x) * p.s + (z - p.z) * p.c; return Math.max(Math.abs(u) - p.w, Math.abs(v) - p.l) + 1.1 * n1(x / 5, z / 5) }
for (const p of PLOTS) p.h = raw(p.x, p.z)
function steps(x, z) {
  const e = Math.hypot((x - STEPS.x) / STEPS.rx, (z - STEPS.z) / STEPS.rz)
  if (e > 1.2) return null
  let t = 1 - smooth(0.82, 1, e + 0.12 * n1(x / 22, z / 22))
  if (t <= 0) return null
  t *= 1 - smooth(0.17, 0.3, Math.hypot(raw(x + 3, z) - raw(x - 3, z), raw(x, z + 3) - raw(x, z - 3)) / 6)
  const q = (raw(x, z) + 0.8 * n2(x / 40, z / 40)) / 1.6, f = q - Math.floor(q)
  return { t, h: (Math.floor(q) + smooth(0.62, 0.98, f)) * 1.6, flat: (1 - smooth(0.52, 0.66, f)) * smooth(0, 0.1, f) * t * smooth(-0.35, -0.05, n3(x / 45, z / 45) + 0.2), bank: smooth(0.5, 0.75, f) * t }
}
export const craters = []
{ const r = dice(5); for (let i = 0; i < 26; i++) { const z = -40 + r() * 90, x = spine(z) + (r() - 0.5) * 75; craters.push([x, z, 0.9 + r() * 1.5]) } }

export function height(x, z) {
  let h = raw(x, z)
  const s = steps(x, z); if (s) h = lerp(h, s.h, s.t)
  for (const p of PLOTS) if (Math.abs(x - p.x) < 40 && Math.abs(z - p.z) < 40) h = lerp(h, lerp(p.h, h, 0.35), 1 - smooth(0, 5, inPlot(p, x, z)))
  for (const [cx, cz, r] of craters) { const d = Math.hypot(x - cx, z - cz); if (d < 9) h += -0.55 * r * Math.exp(-Math.pow(d / r, 2) * 1.1) + 0.22 * r * Math.exp(-Math.pow((d - r * 1.7) / (r * 0.6), 2)) }
  return h
}
export const bare = (x, z) => {
  let b = steps(x, z)?.flat ?? 0
  for (const p of PLOTS) if (Math.abs(x - p.x) < 40 && Math.abs(z - p.z) < 40) b = Math.max(b, 1 - smooth(-3.2, 0.9, inPlot(p, x, z) + 1.6 * n2(x / 3.1, z / 3.1)))
  if (!b) return 0
  // a field nobody has swept: stubble nearly everywhere, weeds in patches, naked earth only here and there
  const weeds = smooth(-0.22, 0.3, n3(x / 9, z / 9) + 0.55 * n1(x / 3.4, z / 3.4))
  return b * lerp(0.86, 0.3, weeds)
}
export const tall = (x, z) => steps(x, z)?.bank ?? 0
export const burnt = (x, z) => { let b = 0; for (const [cx, cz, r] of craters) { const d = Math.hypot(x - cx, z - cz); if (d < 12) b = Math.max(b, (1 - smooth(r * 0.9, r * 2.7, d + 2 * n1(x / 2.3, z / 2.3))) * lerp(1, 0.62, smooth(r * 0.8, r * 1.6, d))) } return b }
export const wetter = (x, z) => { const out = smooth(150, 230, Math.abs(x - spine(z)) + smooth(230, 330, Math.abs(z)) * 200) * smooth(0.8, 1, Math.hypot((x - STEPS.x) / STEPS.rx, (z - STEPS.z) / STEPS.rz)); return out * 0.62 * smooth(-0.02, 0.2, fbm(n1, x / 170 + 2, z / 170, 5) + 0.05 * smooth(300, 600, Math.hypot(x, z))) }
/** Trees and brush where it is wet, single shrubs on the dry slope. Kinds 0 to 4 are bushes, 5 the tree */
export function plant({ x, z, wet, roll }) {
  const R = Math.hypot(x, z), hill = (1 - smooth(120, 210, Math.abs(x - spine(z)))) * (1 - smooth(230, 330, Math.abs(z)))
  const grove = smooth(-0.05, 0.28, fbm(n3, x / 85 + 4, z / 85, 3) + (wet - 0.45) * 0.75), thick = smooth(0.4, 0.66, wet + 0.22 * n1(x / 19, z / 19)) * lerp(grove, 0.75, hill), far = smooth(180, 420, R) * 0.45 * grove, a = roll()
  if (a < 0.075 * thick + 0.07 * far) return [{ kind: 5, size: 1.7 + roll() * 1.3 }]
  if (a < 0.62 * thick + 0.5 * far) return [{ kind: Math.floor(roll() * 3), size: 1.1 + roll() * roll() * 2 }]
  if (a > 1 - lerp(0.022, 0.15, 1 - smooth(250, 420, R)) * lerp(0.25, 1.6, smooth(-0.25, 0.35, n2(x / 34, z / 34)))) return [{ kind: 2 + Math.floor(roll() * 3), size: 0.55 + roll() * roll() * 1.9 }]
}
/** The four places every picture is taken from: camera [x, above ground, z], target [x, z], opening in degrees */
export const CAMERAS = { slope: [[-58, 92, 246], [-112, 66], 32], ridge: [[16, 62, 150], [4, -26], 36], plots: [[-104, 15.5, 101], [-127, 66], 34], close: [[-16, 24, 24], [21, 5], 34] }
