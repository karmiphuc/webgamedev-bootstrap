// The land as plain numbers: heights, where water gathers, what grows where. No three.js, no page; fine in a worker.
import { clamp, dice, fbm, gradient, lerp, smooth } from './noise.js'

function blur(A, W, r, times) {
  const T = new Float32Array(A.length)
  for (let n = 0; n < times; n++) for (const [from, to, dx, dy] of [[A, T, 1, W], [T, A, W, 1]]) for (let l = 0; l < W; l++) {
    const at = (p) => from[l * dy + clamp(p, 0, W - 1) * dx]
    let s = 0
    for (let p = -r; p <= r; p++) s += at(p)
    for (let p = 0; p < W; p++) { to[l * dy + p * dx] = s / (2 * r + 1); s += at(p + r + 1) - at(p - r) }
  }
  return A
}

/** Water runs downhill and gathers: 0 dry ridge, 1 wet gully. `heights` is W x W. */
export function moisture(heights, W, step = 2) {
  const flow = new Float32Array(W * W).fill(1), order = Uint32Array.from({ length: W * W }, (_, i) => i).sort((a, b) => heights[b] - heights[a])
  const to = new Int32Array(8), share = new Float64Array(8)
  for (const k of order) {
    const i = k % W, j = (k / W) | 0
    if (i < 1 || j < 1 || i > W - 2 || j > W - 2) continue
    let sum = 0, n = 0
    for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) {
      const drop = heights[k] - heights[k + b * W + a]
      if (drop > 0) { to[n] = k + b * W + a; sum += share[n++] = Math.pow(drop / Math.hypot(a, b), 1.3) }
    }
    for (let m = 0; m < n; m++) flow[to[m]] += (flow[k] * share[m]) / sum
  }
  const wet = blur(Float32Array.from(flow, (a) => clamp((Math.log2((a * step * step) / 4) - 2.2) / 7)), W, 2, 2)
  const mean = blur(Float32Array.from(heights), W, 7, 2)
  for (let i = 0; i < wet.length; i++) wet[i] = clamp(wet[i] + clamp((mean[i] - heights[i]) * 0.22, -0.35, 0.35))
  return blur(wet, W, 1, 1)
}

/**
 * Turns a height function into everything the pictures need.
 * height(x, z) in metres. Optional, each 0 to 1: bare(x, z) worked soil: 1 is naked, 0.4 to 0.6 keeps stubble and weeds (land nobody has swept), burnt(x, z), tall(x, z) extra tall grass, wetter(x, z).
 * plant(place) may return a list of { kind, size } for a spot; `kinds` tells the size of each kind at 1 (for shade).
 */
export function bakeLand({ size = 2048, seed = 7, height, bare, burnt, tall, wetter, sun = [0.39, 0.74, -0.54], plant, kinds = [], spacing = 4, green = 0 }) {
  const N = size, half = N / 2, n1 = gradient(seed + 4), n2 = gradient(seed * 11), n3 = gradient(seed * 43)
  const heights = new Float32Array(N * N), B = new Float32Array(N * N), F = new Float32Array(N * N)
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = i - half, z = j - half, k = j * N + i
    heights[k] = height(x, z); B[k] = bare?.(x, z) ?? 0; F[k] = burnt?.(x, z) ?? 0
  }
  const read = (A, W, u, v) => { u = clamp(u, 0, W - 1.001); v = clamp(v, 0, W - 1.001); const i = u | 0, j = v | 0, f = u - i, g = v - j, k = j * W + i; return lerp(lerp(A[k], A[k + 1], f), lerp(A[k + W], A[k + W + 1], f), g) }
  const heightAt = (x, z) => read(heights, N, x + half, z + half)
  const M = N / 2, coarse = new Float32Array(M * M)
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const k = 2 * j * N + 2 * i; coarse[j * M + i] = (heights[k] + heights[k + 1] + heights[k + N] + heights[k + N + 1]) / 4 }
  const wet = moisture(coarse, M)
  if (wetter) for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) wet[j * M + i] = clamp(wet[j * M + i] + wetter(i * 2 - half, j * 2 - half))
  const wetAt = (x, z) => read(wet, M, (x + half) / 2 - 0.5, (z + half) / 2 - 0.5)

  // planting: [kind, x, y, z, size, turn]
  const plants = [], roll = dice(seed + 92)
  if (plant) for (let z = -half + 24; z < half - 24; z += spacing) for (let x = -half + 24; x < half - 24; x += spacing) {
    const px = x + roll() * spacing, pz = z + roll() * spacing, k = (Math.round(pz) + half) * N + Math.round(px) + half
    if (B[k] > 0.2 || F[k] > 0.2 || B[k + 2] > 0.4 || B[k - 2] > 0.4 || B[k + 2 * N] > 0.4 || B[k - 2 * N] > 0.4) { roll(); continue }
    for (const p of plant({ x: px, z: pz, wet: wetAt(px, pz), roll, n1, n2, n3 }) ?? []) plants.push([p.kind, px, heightAt(px, pz) - 0.06 * p.size, pz, p.size, roll() * Math.PI * 2])
  }
  // shade: soft and close under each plant (ao), and thrown by the sun (far beyond the live shadows)
  const ao = new Float32Array(N * N).fill(1), thrown = new Float32Array(N * N).fill(1), flat = Math.hypot(sun[0], sun[2])
  const stamp = (A, cx, cz, r, soft, v) => {
    for (let j = Math.max(-half, Math.floor(cz - r - soft)); j <= Math.min(half - 1, cz + r + soft); j++) for (let i = Math.max(-half, Math.floor(cx - r - soft)); i <= Math.min(half - 1, cx + r + soft); i++) {
      const k = (j + half) * N + i + half
      A[k] = Math.min(A[k], lerp(1, v, 1 - smooth(r * 0.55, r + soft, Math.hypot(i - cx, j - cz))))
    }
  }
  for (const [kind, x, , z, s] of plants) {
    const { r = 1, h = 2, crown = 0.5 } = kinds[kind] ?? {}, R = r * s, L = (h * s * crown * flat) / Math.max(0.15, sun[1])
    stamp(ao, x, z, R * 0.8, 0.9, 0.42)
    for (const f of [0.35, 0.75, 1.15]) stamp(thrown, x - (sun[0] / flat) * L * f, z - (sun[2] / flat) * L * f, R * 0.85, 0.7, 0.12)
  }
  const cover = new Uint8Array(N * N * 4), soil = new Uint8Array(N * N * 4)
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = i - half, z = j - half, k = j * N + i, t = tall?.(x, z) ?? 0
    const g = clamp(smooth(0.3, 0.72, wetAt(x, z) + green + 0.34 * n2(x / 26, z / 26) + 0.2 * n1(x / 7.5, z / 7.5) + 0.16 * n3(x / 90, z / 90)) + 0.35 * t * smooth(-0.2, 0.3, n1(x / 14, z / 14)))
    cover.set([g * 255, (1 - B[k]) * (1 - F[k]) * 255, clamp(0.42 + 0.3 * n3(x / 17, z / 17) + 0.22 * n1(x / 5, z / 5) + 0.75 * t + 0.22 * g, 0.08, 1) * (1 - 0.72 * Math.min(1, B[k] + F[k])) * 255, ao[k] * 255], k * 4)
    soil.set([B[k] * 255, F[k] * 255, thrown[k] * 255, 255], k * 4)
  }
  return { count: N, step: 1, half, heights, cover, soil, plants, heightAt, wetAt }
}
