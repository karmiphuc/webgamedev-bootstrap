// Seeded noise, the same in Node, a worker and the page.
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
export const lerp = (a, b, t) => a + (b - a) * t
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
export const dice = (s) => () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296

// Gradient noise, about -1 to 1. `per` makes it repeat after so many cells (for pictures that tile).
export function gradient(seed) {
  const r = dice(seed), p = [...Array(256).keys()], P = new Uint8Array(512)
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)), t = p[i]; p[i] = p[j]; p[j] = t }
  for (let i = 0; i < 512; i++) P[i] = p[i & 255]
  const gx = new Float32Array(256), gy = new Float32Array(256)
  for (let i = 0; i < 256; i++) { const a = r() * Math.PI * 2; gx[i] = Math.cos(a); gy[i] = Math.sin(a) }
  return (x, y, per = 256) => {
    const X = Math.floor(x), Y = Math.floor(y), fx = x - X, fy = y - Y
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10)
    const x0 = (((X % per) + per) % per) & 255, x1 = ((((X + 1) % per) + per) % per) & 255
    const y0 = (((Y % per) + per) % per) & 255, y1 = ((((Y + 1) % per) + per) % per) & 255
    const a = P[P[x0] + y0], b = P[P[x1] + y0], c = P[P[x0] + y1], d = P[P[x1] + y1]
    return 1.5 * lerp(lerp(gx[a] * fx + gy[a] * fy, gx[b] * (fx - 1) + gy[b] * fy, u), lerp(gx[c] * fx + gy[c] * (fy - 1), gx[d] * (fx - 1) + gy[d] * (fy - 1), u), v)
  }
}
export function fbm(n, x, y, octaves) {
  let a = 0, k = 0.5
  for (let i = 0; i < octaves; i++) { a += n(x, y) * k; x = x * 2.03 + 7.1; y = y * 2.03 + 3.7; k *= 0.5 }
  return a
}

// One picture that tiles: R broad, G medium, B fine, A one flat value for each clump
export function noisePicture(size = 512, seed = 11) {
  const n1 = gradient(seed), n2 = gradient(seed * 7), n3 = gradient(seed * 31), r = dice(seed + 88), cells = 32
  const spots = Float32Array.from({ length: cells * cells * 3 }, r), out = new Uint8Array(size * size * 4)
  const tiled = (n, u, v, p, o) => { let a = 0, k = 0.6; for (let i = 0; i < o; i++) { a += n(u * p, v * p, p) * k; p *= 2; k *= 0.55 } return clamp(a * 0.75 + 0.5) }
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const u = i / size, v = j / size, cx = u * cells, cy = v * cells
    let best = 9, id = 0
    for (let y = -1; y < 2; y++) for (let x = -1; x < 2; x++) {
      const X = Math.floor(cx) + x, Y = Math.floor(cy) + y, k = (((Y + cells) % cells) * cells + ((X + cells) % cells)) * 3
      const d = Math.hypot(X + spots[k] - cx, Y + spots[k + 1] - cy)
      if (d < best) { best = d; id = spots[k + 2] }
    }
    out.set([tiled(n1, u, v, 4, 4) * 255, tiled(n2, u, v, 8, 4) * 255, tiled(n3, u, v, 32, 3) * 255, id * 255], (j * size + i) * 4)
  }
  return out
}
