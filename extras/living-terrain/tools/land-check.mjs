#!/usr/bin/env node
// The land's own rules, without a browser, without packages: node tools/land-check.mjs
// Every rule is also run against a land with a fault in it. A rule that does not notice its fault fails the check.
import { bakeLand } from '../src/land.js'

const N = 256, H = N / 2, valley = (x, z) => 0.0016 * x * x + 0.03 * (z + H) + 0.4 * Math.sin(z / 19)
const yard = (x, z) => (Math.abs(x - 60) < 14 && Math.abs(z) < 14 ? 1 : 0), field = (x, z) => (Math.abs(x + 60) < 14 && Math.abs(z) < 14 ? 0.5 : 0)
const bake = (more = {}) => bakeLand({ size: N, seed: 7, height: valley, bare: (x, z) => Math.max(yard(x, z), field(x, z)), kinds: [{ r: 1, h: 2 }], plant: ({ wet, roll }) => (roll() < 0.15 + wet * 0.6 ? [{ kind: 0, size: 0.8 + roll() * 0.6 }] : []), ...more })
const mean = (L, layer, where) => { let s = 0, n = 0; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) if (where(i - H, j - H)) { s += L.cover[(j * N + i) * 4 + layer]; n++ } return s / n / 255 }
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i])
const good = bake(), again = bake(), GREEN = 0, GRASS = 1
const RULES = {
  'the same seed gives the same land': (L) => same(L.cover, good.cover) && JSON.stringify(L.plants) === JSON.stringify(good.plants),
  'the valley floor is greener than the ridges': (L) => mean(L, GREEN, (x) => Math.abs(x) < 8) > mean(L, GREEN, (x) => Math.abs(x) > 105) + 0.3,
  'a naked yard has no grass': (L) => mean(L, GRASS, (x, z) => yard(x, z)) < 0.01,
  'a field nobody has swept keeps some': (L) => { const g = mean(L, GRASS, (x, z) => field(x, z)); return g > 0.3 && g < 0.7 },
  'nothing is planted in the yard': (L) => !L.plants.some(([, x, , z]) => yard(x, z)),
  'plants stand on the ground': (L) => L.plants.length > 50 && L.plants.every(([, x, y, z]) => Math.abs(y - valley(x, z)) < 0.3),
}
const FAULTS = {
  'the same seed gives the same land': () => bake({ seed: 8 }),
  'the valley floor is greener than the ridges': () => bake({ height: (x, z) => -valley(x, z) }),
  'a naked yard has no grass': () => bake({ bare: field }),
  'a field nobody has swept keeps some': () => bake({ bare: (x, z) => Math.max(yard(x, z), field(x, z) * 2) }),
  'nothing is planted in the yard': () => bake({ bare: field }),
  'plants stand on the ground': () => { const L = bake(); for (const p of L.plants) p[2] -= 2; return L },
}
let wrong = 0
const say = (ok, text) => { if (!ok) wrong++; console.log((ok ? 'ok    ' : 'FAIL  ') + text) }
for (const [name, rule] of Object.entries(RULES)) { say(rule(again), name); say(!rule(FAULTS[name]()), '      and its fault is found') }
console.log(wrong ? `${wrong} wrong` : `The land keeps its ${Object.keys(RULES).length} rules. NOT looked at: any picture, speed.`)
process.exit(wrong ? 1 : 0)
