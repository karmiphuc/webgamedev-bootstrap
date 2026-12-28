// Fetches the example's scans from Poly Haven (CC0) and makes light plants of them:   node tools/assets.mjs
// About 95 MB into assets/ (not in Git), each file checked against the sum Poly Haven gives. Needs ffmpeg for the leaf colours.
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { MeshoptSimplifier } from 'meshoptimizer'
import { clamp, dice, lerp } from '../src/noise.js'

const ROOT = join(import.meta.dirname, '..', 'assets'), API = 'https://api.polyhaven.com/', head = { headers: { 'User-Agent': 'living-terrain/1.0 (webgamedev-bootstrap)' } }
const SURFACES = { straw: 'withered_grass', green: 'grass_ground', soil: 'brown_mud_dry', ash: 'burned_ground_01' }
const MODELS = { bush: 'searsia_lucida', tree: 'island_tree_02' }
const ask = async (u) => { const r = await fetch(u, head); if (!r.ok) throw new Error(`${r.status} for ${u}`); return r }
const files = async (id) => (await ask(API + 'files/' + id)).json(), record = []
async function get({ url, md5 }, to) {
  const out = join(ROOT, to), good = (b) => createHash('md5').update(b).digest('hex') === md5
  if (!(existsSync(out) && good(readFileSync(out)))) {
    const b = Buffer.from(await (await ask(url)).arrayBuffer())
    if (!good(b)) throw new Error('Wrong sum: ' + url)
    mkdirSync(dirname(out), { recursive: true }); writeFileSync(out + '.part', b); renameSync(out + '.part', out)
  }
  record.push({ file: to, source: url, md5, licence: 'CC0-1.0', page: 'https://polyhaven.com/license' })
}
try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }) } catch { console.error('ffmpeg is missing: it reads the colours of the leaves.'); process.exit(1) }
for (const [name, id] of Object.entries(SURFACES)) {
  const f = await files(id)
  await get(f.Diffuse['2k'].jpg, `surfaces/${name}.jpg`)
  if (name === 'straw' || name === 'soil') await get(f.nor_gl['2k'].jpg, `surfaces/${name}N.jpg`)
}
for (const id of Object.values(MODELS)) {
  const g = (await files(id)).gltf['1k'].gltf
  await get(g, `scans/${id}/${id}.gltf`)
  for (const [p, e] of Object.entries(g.include)) await get(e, `scans/${id}/${p}`)
}
writeFileSync(join(ROOT, 'provenance.json'), JSON.stringify(record, null, 1) + '\n')

// ---- light plants: every scanned leaf becomes one small solid leaf in its own scanned colour; fewer and larger with distance
await MeshoptSimplifier.ready
const LEAVES = { bush: [9000, 2600, 420, 80], tree: [52000, 11000, 1700, 330] }, WOOD = { bush: [2600, 500], tree: [9000, 1800] }
function colours(file) {
  const S = 512, b = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-vf', `scale=${S}:${S}`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1e8 })
  return (u0, v0, u1, v1) => {
    const s = [0, 0, 0]; let n = 0
    for (let y = Math.max(0, (v0 * S) | 0); y <= Math.min(S - 1, v1 * S); y += 2) for (let x = Math.max(0, (u0 * S) | 0); x <= Math.min(S - 1, u1 * S); x += 2) {
      const k = (y * S + x) * 3
      if (b[k] + b[k + 1] + b[k + 2] > 70) { for (let c = 0; c < 3; c++) s[c] += (b[k + c] / 255) ** 2.2; n++ }
    }
    return n ? s.map((c) => c / n) : null
  }
}
function parts(id) {
  const dir = join(ROOT, 'scans', id), g = JSON.parse(readFileSync(join(dir, id + '.gltf'), 'utf8')), bufs = g.buffers.map((b) => readFileSync(join(dir, b.uri)))
  const read = (i) => {
    const a = g.accessors[i], v = g.bufferViews[a.bufferView], b = bufs[v.buffer], n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type], z = { 5126: 4, 5125: 4, 5123: 2, 5121: 1 }[a.componentType], st = v.byteStride || n * z, o = (v.byteOffset || 0) + (a.byteOffset || 0)
    const out = a.componentType === 5126 ? new Float32Array(a.count * n) : new Uint32Array(a.count * n)
    for (let c = 0; c < a.count; c++) for (let e = 0; e < n; e++) { const p = o + c * st + e * z; out[c * n + e] = a.componentType === 5126 ? b.readFloatLE(p) : z === 4 ? b.readUInt32LE(p) : z === 2 ? b.readUInt16LE(p) : b[p] }
    return out
  }
  return g.nodes.filter((n) => n.mesh !== undefined).map((n) => g.meshes[n.mesh].primitives.map((p) => {
    const m = g.materials[p.material]
    return { mat: m.name, img: join(dir, g.images[g.textures[m.pbrMetallicRoughness.baseColorTexture.index].source].uri), pos: read(p.attributes.POSITION), uv: read(p.attributes.TEXCOORD_0), idx: read(p.indices) }
  }))
}
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l) }
function reduce(prims, name, sort) {
  const roll = dice(99), leaf = prims.find((p) => /leaves/.test(p.mat)), wood = prims.filter((p) => !/leaves|twigs/.test(p.mat)), look = colours(leaf.img), V = leaf.pos.length / 3
  // points that touch belong to one leaf
  const up = Int32Array.from({ length: V }, (_, i) => i), top = (a) => { while (up[a] !== a) a = up[a] = up[up[a]]; return a }, seen = new Map()
  for (let i = 0; i < V; i++) { const s = [0, 1, 2].map((e) => Math.round(leaf.pos[i * 3 + e] * 5e4)).join(); if (seen.has(s)) up[top(i)] = top(seen.get(s)); else seen.set(s, i) }
  for (let i = 0; i < leaf.idx.length; i += 3) { const a = top(leaf.idx[i]); up[top(leaf.idx[i + 1])] = a; up[top(leaf.idx[i + 2])] = a }
  const each = new Map(); for (let i = 0; i < V; i++) { const r = top(i); if (!each.has(r)) each.set(r, []); each.get(r).push(i) }
  const leaves = []
  for (const vs of each.values()) {
    const P = vs.map((i) => [leaf.pos[i * 3], leaf.pos[i * 3 + 1], leaf.pos[i * 3 + 2]]), c = [0, 1, 2].map((e) => P.reduce((s, p) => s + p[e], 0) / P.length)
    let far = P[0], long = 0; for (const p of P) { const d = Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]); if (d > long) { long = d; far = p } }
    if (long < 1e-5) continue
    const u = unit(far.map((v, e) => v - c[e])); let w = [0, 0, 0], wl = 0
    for (const p of P) { const q = p.map((v, e) => v - c[e]), t = q[0] * u[0] + q[1] * u[1] + q[2] * u[2], o = q.map((v, e) => v - t * u[e]), l = Math.hypot(...o); if (l > wl) { wl = l; w = o } }
    const U = vs.map((i) => leaf.uv[i * 2]), T = vs.map((i) => leaf.uv[i * 2 + 1])
    leaves.push({ c, u: u.map((v) => v * long * 0.74), w: w.map((v) => v * 0.8), col: look(Math.min(...U), Math.min(...T), Math.max(...U), Math.max(...T)) ?? [0.08, 0.11, 0.04] })
  }
  // a second, smaller leaf beside each: the scans are thinner than a plant in the field
  for (const l of leaves.slice()) { const z = Math.hypot(...l.u) * 1.35, j = () => (roll() - 0.5) * z * 3.2; leaves.push({ c: [l.c[0] + j(), l.c[1] + j() * 0.7, l.c[2] + j()], u: l.w.map((v) => v * 1.2), w: l.u.map((v) => v * 0.54), col: l.col.map((v) => v * (0.8 + roll() * 0.4)) }) }
  const mid = [0, 1, 2].map((e) => leaves.reduce((s, l) => s + l.c[e], 0) / leaves.length), R = [0, 1, 2].map((e) => leaves.reduce((s, l) => Math.max(s, Math.abs(l.c[e] - mid[e])), 0))
  for (let i = leaves.length - 1; i > 0; i--) { const j = Math.floor(roll() * (i + 1)), t = leaves[i]; leaves[i] = leaves[j]; leaves[j] = t }
  const sizes = LEAVES[sort].map((want, L) => {
    const n = Math.min(want, leaves.length), grow = Math.pow(leaves.length / n, 0.47), v = [], ix = []
    for (const l of leaves.slice(0, n)) {
      const o = l.c.map((x, e) => (x - mid[e]) / R[e]), own = unit(cross(l.u, l.w)), out = unit([o[0], o[1] * 1.1 + 0.25, o[2]]), s = own[0] * out[0] + own[1] * out[1] + own[2] * out[2] < 0 ? -1 : 1
      const nn = unit(out.map((x, e) => x * 0.72 + own[e] * s * 0.28)), shade = lerp(0.3, 1, Math.pow(clamp(Math.hypot(...o)), 1.3)) * lerp(0.62, 1, clamp(o[1] * 0.5 + 0.5)), b = v.length / 9
      for (const [a, c] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) v.push(...l.c.map((x, e) => x + (l.u[e] * a + l.w[e] * c * 1.25) * grow), ...nn, ...l.col.map((x) => x * shade))
      ix.push(b, b + 1, b + 2, b, b + 2, b + 3)
    }
    for (const p of L < 2 ? wood : []) {
      const [less] = MeshoptSimplifier.simplify(p.idx, p.pos, 3, Math.min(p.idx.length, Math.floor(WOOD[sort][L] / wood.length) * 3), 0.08, ['Prune']), nr = new Float32Array(p.pos.length), at = new Map(), bark = (colours(p.img)(0.05, 0.05, 0.2, 0.9) ?? [0.2, 0.16, 0.12]).map((c) => c * 0.5)
      for (let i = 0; i < less.length; i += 3) { const q = [0, 1, 2].map((e) => [0, 1, 2].map((f) => p.pos[less[i + e] * 3 + f])), f = cross(q[1].map((x, e) => x - q[0][e]), q[2].map((x, e) => x - q[0][e])); for (let e = 0; e < 3; e++) for (let c = 0; c < 3; c++) nr[less[i + e] * 3 + c] += f[c] }
      for (const k of less) { if (!at.has(k)) { at.set(k, v.length / 9); v.push(p.pos[k * 3], p.pos[k * 3 + 1], p.pos[k * 3 + 2], ...unit([nr[k * 3], nr[k * 3 + 1], nr[k * 3 + 2]]), ...bark) } ix.push(at.get(k)) }
    }
    if (v.some((x) => !Number.isFinite(x))) throw new Error(`${name}, level ${L}: a number that is no number`)
    mkdirSync(join(ROOT, 'plants'), { recursive: true })
    writeFileSync(join(ROOT, 'plants', `${name}_${L}.v`), Buffer.from(new Float32Array(v).buffer)); writeFileSync(join(ROOT, 'plants', `${name}_${L}.i`), Buffer.from(new Uint32Array(ix).buffer))
    return ix.length / 3
  })
  return { name, triangles: sizes, r: Math.max(R[0], R[2]), h: mid[1] + R[1], ...(sort === 'tree' ? { wide: 1.3, crown: 0.72, mid: 80, far: 190 } : {}) }
}
const kinds = parts(MODELS.bush).slice(0, 5).map((p, i) => reduce(p, 'bush' + i, 'bush'))
kinds.push(reduce(parts(MODELS.tree)[0], 'tree', 'tree'))
writeFileSync(join(ROOT, 'plants', 'kinds.json'), JSON.stringify(kinds))
console.log(kinds.map((k) => `${k.name} ${k.triangles.join(' / ')} triangles`).join('\n'))
