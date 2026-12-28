// Pictures into numbers. Needs ffmpeg to open them. Every comparison refuses numbers that are no numbers.
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'

function pixels(file, filter, format) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', file, ...(filter ? ['-vf', filter] : []), '-f', 'rawvideo', '-pix_fmt', format, '-'], { maxBuffer: 2e8 })
  if (r.status !== 0 || !r.stdout?.length) throw new Error(`ffmpeg could not open ${file}: ${r.error?.message ?? r.stderr}`)
  return r.stdout
}
const round = (v, d = 1) => +v.toFixed(d)
/** dark, middle, bright: brightness 0..255 that 1, 50, 99 % of the points stay under. warmth: red minus blue. sat, green, plants, detail in %. */
export function measure(file) {
  const W = 1280, H = 720, b = pixels(file, `scale=${W}:${H}:flags=area,crop=${W}:${H}`, 'rgb24')
  if (b.length !== W * H * 3) throw new Error(`${file}: ${b.length} bytes instead of ${W * H * 3}`)
  const light = new Float32Array(W * H), sat = new Float32Array(W * H), sum = [0, 0, 0]
  let green = 0, plants = 0, step = 0
  for (let k = 0; k < W * H; k++) {
    const r = b[k * 3], g = b[k * 3 + 1], c = b[k * 3 + 2], hi = Math.max(r, g, c), lo = Math.min(r, g, c)
    light[k] = 0.2126 * r + 0.7152 * g + 0.0722 * c; sat[k] = hi ? (hi - lo) / hi : 0; sum[0] += r; sum[1] += g; sum[2] += c
    const hue = hi === lo ? 0 : hi === r ? (60 * (g - c)) / (hi - lo) : hi === g ? 60 * (2 + (c - r) / (hi - lo)) : 240
    if (hue >= 55) { if (hi >= 102) green++; else plants++ }
    if (k % W) step += Math.abs(light[k] - light[k - 1])
  }
  light.sort(); sat.sort()
  const at = (a, p) => a[Math.min(a.length - 1, Math.floor(a.length * p))], n = W * H, mean = sum.map((s) => s / n)
  return { dark: round(at(light, 0.01)), middle: round(at(light, 0.5)), bright: round(at(light, 0.99)), warmth: round(mean[0] - mean[2]), greenish: round(mean[1] - (mean[0] + mean[2]) / 2), sat: round(at(sat, 0.5) * 100), green: round((green / n) * 100), plants: round((plants / n) * 100), detail: round(step / n, 2) }
}
/** How the drawing counts, against the land itself and against what is expected. The first catches a mistake that was there from the start. */
export function compareCounts({ shot, drawn, plantsInView }, was) {
  const out = []
  for (const [k, v] of Object.entries({ ...drawn, plantsInView })) if (!Number.isFinite(v)) return [`count: ${k} of ${shot} is no number`]
  if (drawn.plants < plantsInView * 0.99) out.push(`plants ${shot}: ${drawn.plants} drawn, but ${plantsInView} of the land's own list stand in the picture`)
  if (drawn.blades < 1000) out.push(`grass ${shot}: ${drawn.blades} blades`)
  if (drawn.dropped) out.push(`count ${shot}: ${drawn.dropped} tiles or plants left out for lack of room`)
  if (was && Math.abs(drawn.blades / was.blades - 1) > 0.05) out.push(`grass ${shot}: ${drawn.blades} blades, expected ${was.blades}`)
  if (was && Math.abs(drawn.plants / was.plants - 1) > 0.05) out.push(`plants ${shot}: ${drawn.plants}, expected ${was.plants}`)
  return out
}
const MAY = { dark: 10, middle: 8, bright: 8, warmth: 6, greenish: 4, sat: 4, green: 3, plants: 3, detail: 1.2 }, WORD = { warmth: 'colour', greenish: 'colour', sat: 'colour' }
export function comparePictures(shot, now, was) {
  const out = []
  for (const [k, may] of Object.entries(MAY)) {
    if (!Number.isFinite(now[k])) { out.push(`${k} ${shot}: no number`); continue }
    if (was && Math.abs(now[k] - was[k]) > may) out.push(`${WORD[k] ?? k} ${shot}: ${k} ${now[k]}, expected ${was[k]} (may differ by ${may})`)
  }
  return out
}
/** Mean second difference over 12 pictures of a slow, even turn: even movement mostly cancels out, sparkle does not. */
export function flicker(dir, tag, shot) {
  const F = Array.from({ length: 12 }, (_, i) => pixels(join(dir, `flick_${tag}_${shot}_${String(i).padStart(2, '0')}.jpg`), 'scale=2560:1440:flags=area,crop=1200:700:680:500', 'gray'))
  let s = 0, n = 0
  for (let i = 1; i < 11; i++) for (let p = 0; p < F[0].length; p++) { s += Math.abs(F[i - 1][p] - 2 * F[i][p] + F[i + 1][p]); n++ }
  if (!(n && Number.isFinite(s))) throw new Error('No pictures to compare')
  return s / n
}
