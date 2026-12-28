// Living grass for any land. It needs heights and a picture of where it grows; ground, light and fog stay the game's own.
//   const grass = createGrass({ land, colour })
//   scene.add(grass.group);  each frame: grass.update(camera, picture height in pixels, seconds)
//
// Why it does not pop: every blade has a rank. With distance fewer ranks are drawn and the ones left grow wider, evenly and
// without steps. Tiles further off hold only the low ranks, so no blade is ever swapped for another.
// Why near and far match: ground and blades must take their colour from one function. Give the ground's own as `colour`.
import * as THREE from 'three/webgpu'
import { Fn, If, attribute, cameraPosition, clamp, cos, cross, dot, float, floor, fract, ivec2, length, lights, max, mix, normalize, positionLocal, positionPrevious, pow, select, sin, smoothstep, texture, textureLoad, transformNormalToView, uniform, uniformArray, varying, vec2, vec3, vec4 } from 'three/tsl'
import { dice, noisePicture } from './noise.js'

const TILE = 8, SHARE = [1, 1, 0.74, 0.54, 0.38, 0.27, 0.19, 0.13, 0.09, 0.063, 0.045], JOINTS = [3, 2, 2, 2, 1, 1, 1, 1, 1, 1, 1], CLOSE = 20, FALL = 1.32
let shared = null
export function noiseTexture() {
  if (shared) return shared
  shared = new THREE.DataTexture(noisePicture(), 512, 512)
  shared.wrapS = shared.wrapT = THREE.RepeatWrapping
  shared.magFilter = THREE.LinearFilter
  shared.minFilter = THREE.LinearMipmapLinearFilter
  shared.generateMipmaps = shared.needsUpdate = true
  shared.anisotropy = 8
  return shared
}
const picture = (data, n, format, type, linear) => {
  const t = new THREE.DataTexture(data, n, n, format, type)
  t.minFilter = t.magFilter = linear ? THREE.LinearFilter : THREE.NearestFilter
  t.needsUpdate = true
  return t
}

/**
 * The land as the graphics card sees it, shared by grass and ground.
 * land = { count, step, half, heights, cover, coverCount?, diagonal? }: count x count heights, one each `step` metres from -half.
 * diagonal: 'none' reads between four corners; 'sw-ne' reads the two triangles of a mesh cut from (0,1) to (1,0).
 * cover, four bytes a point: green 0..1, how much grass 0..1, tall 0..1, light left under plants 0..1.
 */
export function landPictures(land) {
  const { count, step, half, heights, diagonal = 'none' } = land, m = land.coverCount ?? count
  const tH = picture(heights, count, THREE.RedFormat, THREE.FloatType), slopes = new Uint8Array(count * count * 4)
  const lean = (i0 = 0, j0 = 0, i1 = count - 1, j1 = count - 1) => {
    for (let j = Math.max(0, j0); j <= Math.min(count - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(count - 1, i1); i++) {
      const w = Math.max(0, i - 1), e = Math.min(count - 1, i + 1), n = Math.max(0, j - 1), s = Math.min(count - 1, j + 1), k = j * count + i
      const x = (heights[j * count + w] - heights[j * count + e]) / ((e - w) * step), z = (heights[n * count + i] - heights[s * count + i]) / ((s - n) * step), l = Math.hypot(x, 1, z)
      slopes[k * 4] = (x / l) * 127 + 128; slopes[k * 4 + 1] = (z / l) * 127 + 128
    }
  }
  lean()
  const tN = picture(slopes, count, THREE.RGBAFormat, THREE.UnsignedByteType, true), tC = picture(land.cover, m, THREE.RGBAFormat, THREE.UnsignedByteType, true)
  const at = (xz) => xz.add(half).div(step), uv = (xz) => at(xz).add(0.5).div(count), span = step * (count - 1)
  const coverUV = (xz) => xz.add(half).div(span).mul(m - 1).add(0.5).div(m)
  const height = Fn(([xz]) => {
    const p = clamp(at(xz), 0, count - 1.001), i = floor(p), f = p.sub(i), a = ivec2(i), g = (x, y) => textureLoad(tH, a.add(ivec2(x, y))).r
    const h10 = g(1, 0).toVar(), h01 = g(0, 1).toVar(), h00 = g(0, 0), h11 = g(1, 1)
    if (diagonal === 'none') return mix(mix(h00, h10, f.x), mix(h01, h11, f.x), f.y)
    const low = h00.mul(float(1).sub(f.x).sub(f.y)).add(h10.mul(f.x)).add(h01.mul(f.y))
    const high = h11.mul(f.x.add(f.y).sub(1)).add(h10.mul(float(1).sub(f.y))).add(h01.mul(float(1).sub(f.x)))
    return select(f.x.add(f.y).lessThanEqual(1), low, high)
  })
  const normal = (xz) => { const s = texture(tN, uv(xz)).level(0).xy.mul(255 / 127).sub(128 / 127); return vec3(s.x, max(float(1).sub(s.dot(s)), 0.01).sqrt(), s.y) }
  return {
    ...land, height, normal, cover: (xz) => texture(tC, coverUV(xz)), coverData: land.cover, coverCount: m,
    heightAt(x, z) {
      const u = Math.min(count - 1.001, Math.max(0, (x + half) / step)), v = Math.min(count - 1.001, Math.max(0, (z + half) / step)), i = u | 0, j = v | 0, f = u - i, g = v - j, k = j * count + i
      const a = heights[k], b = heights[k + 1], c = heights[k + count], d = heights[k + count + 1]
      if (diagonal === 'none') return (a * (1 - f) + b * f) * (1 - g) + (c * (1 - f) + d * f) * g
      return f + g <= 1 ? a * (1 - f - g) + b * f + c * g : d * (f + g - 1) + b * (1 - g) + c * (1 - f)
    },
    /** After the game changed `heights` or `cover` in place (a crater, a road): the changed square, in points of the heights */
    changed(i0, j0, i1, j1) { if (i0 !== undefined) lean(i0 - 1, j0 - 1, i1 + 1, j1 + 1); else lean(); tH.needsUpdate = tN.needsUpdate = tC.needsUpdate = true },
    dispose() { tH.dispose(); tN.dispose(); tC.dispose() },
  }
}

/** Light and dark tussocks: grass that stands higher toward the sun shades what lies behind it. About 0.7 to 1.2 */
export const relief = (xz, sun) => {
  const tZ = noiseTexture(), toward = normalize(sun.xz).mul(0.9)
  const tuft = (p) => texture(tZ, p.div(26)).level(0).y.mul(0.6).add(texture(tZ, p.div(61).yx).level(0).z.mul(0.9))
  const near = mix(float(0.9), 2.1, smoothstep(160, 25, length(xz.sub(cameraPosition.xz))))
  return clamp(float(1).add(tuft(xz).sub(tuft(xz.add(toward))).mul(near)), 0.68, 1.22)
}

/** The colour of dry and wet grass, broken up at every size from 2 to 200 m. Returns colour and, in w, how green it is. */
export function grassColour({ pale, tan, green, olive, wet = 0.15 }, sun) {
  const tZ = noiseTexture(), c3 = (c) => vec3(...c)
  return Fn(([xz, cover]) => {
    const a = texture(tZ, xz.div(211)).level(0), b = texture(tZ, xz.div(47).yx).level(0), c = texture(tZ, xz.div(19)).level(0)
    const straw = mix(c3(tan), c3(pale), smoothstep(0.3, 0.66, a.x.mul(0.45).add(b.y.mul(0.35)).add(c.x.mul(0.2)))).mul(mix(float(0.84), 1.14, c.y))
    const g = smoothstep(0.22, 0.78, cover.x.add(c.x.sub(0.5).mul(0.75)).add(b.x.sub(0.5).mul(0.85)).add(a.y.sub(0.5).mul(1.1)).add(wet))
    const lush = mix(c3(olive), c3(green), smoothstep(0.35, 0.7, g.mul(0.6).add(c.y.mul(0.4))))
    return vec4(mix(straw, lush, g).mul(relief(xz, sun)).mul(mix(float(0.8), 1.16, b.z)), g)
  })
}

/**
 * land      from landPictures(), or the plain object it takes
 * colour    TSL (xz, cover) => vec3: the colour of the ground there, with any shade the live shadows do not give
 * sun       uniform or Vector3, pointing to the sun
 * density   blades a square metre close by; full: how far (m) all of them stand; reach: where the last ones end
 * height    [short, tall] in metres; width: half a blade's width in metres
 * wind, gust, back (glow against the sun)
 * lit       'lambert'; 'none' for a game without lights; 'standard' where the sky is an environment picture. That one costs twice as much, so use
 *           'soft' there: only `lights` (the sun, with its shadow) are worked out for each pixel, all other light for each point of a blade
 * lights    for 'soft': [sun]
 * sky       for 'soft': TSL (normal) => vec3, how bright a white wall looks that faces there, without the sun
 * sheen     for 'soft': the pale shine every matte thing has under an open sky. Without it the grass turns too yellow
 * lamps     for 'soft': () => point lights to follow, such as the flashes of explosions. Up to `lampRoom` of them
 */
export function createGrass({ land, colour, sun, density = 130, full = 42, reach = 560, height = [0.26, 1.08], width = 0.0062, wind = 0.05, gust = 0, back = 0.55, lit = 'lambert', trample = true, emissive = null, limit = 6000, lights: suns = [], sky = null, sheen = 0.045, lamps = null, lampRoom = 8 }) {
  const L = land.changed ? land : landPictures(land), tZ = noiseTexture(), time = uniform(0), pixel = uniform(0.001), wet = uniform(1)
  const toSun = sun?.isNode ? sun : uniform((sun ?? new THREE.Vector3(0.39, 0.74, -0.54)).clone().normalize())
  // how much of it all is drawn, see set()
  const amount = uniform(1), far = uniform(reach)
  const share = (d) => amount.value * Math.min(1, Math.pow(full / Math.max(d, 1), FALL)), group = new THREE.Group()
  group.name = 'living-grass'
  // pressed grass: a small picture that goes along with the camera
  const P = 256, FIELD = 128, pressed = new Uint8Array(P * P), tP = picture(pressed, P, THREE.RedFormat, THREE.UnsignedByteType, true), centre = uniform(new THREE.Vector2(1e6, 1e6)), steps = [], ahead = new THREE.Vector3(), under = new Uint8Array(P * P)
  let marks = [], fresh = true, painted = -1

  const basic = lit === 'none', Mat = { none: THREE.MeshBasicNodeMaterial, lambert: THREE.MeshLambertNodeMaterial, standard: THREE.MeshStandardNodeMaterial, soft: THREE.MeshLambertNodeMaterial }[lit]
  if (!Mat) throw new Error(`lit: none, lambert, soft or standard, not ${lit}`)
  const mat = new Mat({ side: THREE.DoubleSide })
  if (lit === 'standard') { mat.roughness = 1; mat.metalness = 0 }
  mat.name = 'living-grass'
  const tint = varying(vec3(0), 'vGrassTint'), facing = varying(vec3(0, 1, 0), 'vGrassFacing')
  // 'soft': light from the sky and from lamps, once for each point of a blade
  const soft = lit === 'soft', around = soft ? varying(vec3(0), 'vGrassAround') : null, lampAt = Array.from({ length: lampRoom }, () => new THREE.Vector4()), lampColour = Array.from({ length: lampRoom }, () => new THREE.Vector4()), lampsLit = uniform(0)
  const lampsNode = soft && lamps ? { at: uniformArray(lampAt), colour: uniformArray(lampColour) } : null
  if (soft) mat.lightsNode = lights(suns)
  mat.positionNode = Fn(() => {
    const tile = attribute('tile', 'vec2'), b = attribute('blade', 'vec4'), side = positionLocal.x, t = positionLocal.y
    // every tile lays the same blades out differently
    const off = fract(vec2(tile.x.mul(0.0371).add(tile.y.mul(0.0591)), tile.x.mul(0.0713).sub(tile.y.mul(0.0437))).mul(43.7)), xz = tile.add(fract(b.xy.add(off)).mul(TILE)).toVar()
    const root = vec3(xz.x, L.height(xz), xz.y).toVar(), d = length(root.sub(cameraPosition)).toVar(), f = clamp(pow(float(full).div(d), FALL), 0.0005, 1).mul(amount).toVar()
    const c = L.cover(xz).level(0).toVar(), n = L.normal(xz).toVar(), clump = texture(tZ, xz.div(9.5)).level(0).toVar(), broad = texture(tZ, xz.div(37)).level(0)
    const calm = smoothstep(18, 120, d).toVar()
    const keep = smoothstep(0, 0.16, f.sub(b.z).div(f)).mul(smoothstep(0, 0.1, smoothstep(0.08, 0.74, c.y).mul(1.12).sub(b.w).sub(0.01))).mul(smoothstep(far, far.mul(0.84), d)).toVar()
    // a blade that is not drawn costs nothing more
    const at = root.toVar(), shown = vec3(0).toVar(), faces = vec3(0, 1, 0).toVar(), ambient = vec3(0).toVar()
    If(keep.greaterThan(0.001), () => {
    let press = float(0)
    if (trample) {
      const q = xz.sub(centre), inside = max(q.x.abs(), q.y.abs()).lessThan(FIELD / 2 - 1)
      press = select(inside, texture(tP, q.div(FIELD).add(0.5)).level(0).r, 0).toVar()
    }
    const h = mix(float(height[0]), height[1], c.z).mul(mix(float(0.62), 1.25, clump.w)).mul(mix(float(0.7), 1.2, b.w)).mul(keep).mul(mix(float(1), 0.16, press)).toVar()
    // clumps lean together; slope and wind bend them their way
    const turn = clump.w.mul(6.283).add(b.w.sub(0.5).mul(1.5))
    const gusts = gust ? texture(tZ, xz.sub(vec2(0.86, 0.5).mul(time.mul(11))).div(vec2(85, 130))).level(1).x.sub(0.42) : float(0)
    const sway = sin(time.mul(1.3 + gust * 2).add(xz.x.mul(0.11)).add(xz.y.mul(0.07))).mul(wind).add(gusts.mul(gust * 2.4))
    const dir = normalize(vec2(cos(turn), sin(turn)).mul(0.62).add(n.xz.mul(2.1)).add(vec2(0.42, 0.18)).add(broad.xy.sub(0.5).mul(1.4)))
    const lean = mix(float(0.35), 1, fract(b.w.mul(7.3).add(clump.w))).mul(mix(float(1.05), 0.75, c.x)).add(sway).add(press.mul(1.1)).toVar()
    const up = h.mul(t).mul(float(1).sub(lean.mul(0.42).mul(t))), out = h.mul(lean).mul(t.mul(t)).mul(0.85)
    const p = root.add(vec3(dir.x.mul(out), up, dir.y.mul(out))), view = normalize(cameraPosition.sub(root)), along = normalize(vec3(dir.x.mul(lean).mul(t), 1, dir.y.mul(lean).mul(t))), s = normalize(cross(view, along))
    // never thinner than about two pixels at the foot, or it sparkles
    const half = max(float(width).mul(pow(f, -0.6)), d.mul(pixel).mul(0.95)).mul(mix(float(1), mix(float(0.45), 0.75, calm), t.mul(t)))
    const glow = pow(clamp(dot(view.negate(), toSun), 0, 1), 2).mul(t).mul(back)
    shown.assign(colour(xz, c).xyz.mul(mix(mix(float(0.4), 0.66, calm), mix(float(1.2), 1.06, calm), pow(t, 0.75))).mul(mix(mix(float(0.74), 0.9, calm), mix(float(1.24), 1.08, calm), fract(b.w.mul(13.7)))).mul(float(1).add(glow).add(gusts.mul(t).mul(gust * 1.3))).mul(wet))
    faces.assign(normalize(n.add(vec3(dir.x, 0, dir.y).mul(0.42).mul(t)).add(vec3(s.x, 0, s.z).mul(b.w.sub(0.5).mul(mix(float(0.7), 0.25, calm))))))
    at.assign(p.add(s.mul(side).mul(half)))
    if (soft) {
      const light = (sky ? sky(faces) : vec3(0)).toVar()
      if (lampsNode) If(lampsLit.greaterThan(0), () => {
        for (let i = 0; i < lampRoom; i++) {
          const a = lampsNode.at.element(i), k = lampsNode.colour.element(i), to = a.xyz.sub(at), gap = max(length(to), 0.1), edge = clamp(float(1).sub(pow(gap.div(a.w), 4)), 0, 1)
          light.addAssign(k.xyz.mul(clamp(dot(faces, to.div(gap)), 0, 1)).mul(edge.mul(edge)).div(gap.mul(gap)))
        }
      })
      ambient.assign(light)
    }
    })
    // set here and not inside the branch: a varying that is set in a branch arrives as nothing
    tint.assign(shown)
    facing.assign(faces)
    if (soft) around.assign(ambient)
    positionPrevious.assign(at) // for motion vectors: the blade stands still, only the camera moves (sway is left out)
    return at
  })()
  mat.colorNode = tint
  if (!basic) mat.normalNode = transformNormalToView(normalize(facing))
  const extra = [soft && tint.add(sheen).mul(around), emissive && tint.mul(emissive)].filter(Boolean)
  if (extra.length) mat.emissiveNode = extra.reduce((a, b) => a.add(b))

  const levels = SHARE.map((part, l) => {
    const n = Math.round(density * TILE * TILE * part), J = JOINTS[l], pos = [], blade = [], index = [], r = dice(7)
    for (let i = 0; i < n; i++) {
      const b = [r(), r(), i / (density * TILE * TILE), r()], o = pos.length / 3
      for (let k = 0; k <= J; k++) for (const x of k === J ? [0] : [-1, 1]) { pos.push(x, k / J, 0); blade.push(...b) }
      for (let k = 0; k < J; k++) { const a = o + k * 2; if (k === J - 1) index.push(a, a + 1, a + 2); else index.push(a, a + 1, a + 2, a + 2, a + 1, a + 3) }
    }
    const g = new THREE.InstancedBufferGeometry(), tiles = new THREE.InstancedBufferAttribute(new Float32Array(limit * 2), 2)
    tiles.setUsage(THREE.DynamicDrawUsage)
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3))
    g.setAttribute('blade', new THREE.Float32BufferAttribute(blade, 4))
    g.setAttribute('tile', tiles)
    g.setIndex(index)
    const mesh = new THREE.Mesh(g, mat)
    mesh.frustumCulled = false
    mesh.receiveShadow = !basic
    mesh.renderOrder = l * 1e-3
    group.add(mesh)
    return { g, tiles, mesh, blades: n, n: 0, triangles: index.length / 3 }
  })

  // lowest and highest point of each block of 64 m, to throw whole blocks away at once
  const BLOCK = 64, blocks = Math.ceil((L.half * 2) / BLOCK), low = new Float32Array(blocks * blocks), high = new Float32Array(blocks * blocks), any = new Uint8Array(blocks * blocks)
  const row = blocks * (BLOCK / TILE), grown = new Uint8Array(row * row), queue = Array.from({ length: Math.ceil(reach / TILE) + 2 }, () => [])
  /** All of it, or only the blocks from (b0, d0) to (b1, d1) after a small change. There tiles are only added, never taken away */
  function survey(b0 = 0, d0 = 0, b1 = blocks - 1, d1 = blocks - 1, whole = true) {
    // tiles where nothing grows are never drawn: look at every point of the cover, and one beyond
    const m = L.coverCount, gap = (2 * L.half) / (m - 1)
    if (whole) grown.fill(0)
    const near = (b) => Math.min(m - 1, Math.max(0, Math.floor((b * BLOCK) / gap)))
    for (let j = near(d0); j <= near(d1 + 1); j++) for (let i = near(b0); i <= near(b1 + 1); i++) {
      if (L.coverData[(j * m + i) * 4 + 1] < 21) continue
      const a = Math.max(0, Math.floor(((i - 1) * gap) / TILE)), b = Math.min(row - 1, Math.floor(((i + 1) * gap) / TILE)), c = Math.max(0, Math.floor(((j - 1) * gap) / TILE)), d = Math.min(row - 1, Math.floor(((j + 1) * gap) / TILE))
      for (let v = c; v <= d; v++) for (let u = a; u <= b; u++) grown[v * row + u] = 1
    }
    for (let j = d0; j <= d1; j++) for (let i = b0; i <= b1; i++) {
      let a = Infinity, b = -Infinity, g = 0
      for (let v = 0; v <= BLOCK; v += 4) for (let u = 0; u <= BLOCK; u += 4) { const x = i * BLOCK - L.half + u, z = j * BLOCK - L.half + v, h = L.heightAt(x, z); a = Math.min(a, h); b = Math.max(b, h); g = Math.max(g, growth(x, z)) }
      low[j * blocks + i] = a - 1; high[j * blocks + i] = b + 2; any[j * blocks + i] = g > 20 ? 1 : 0
    }
  }
  const growth = (x, z) => { const m = L.coverCount, w = (m - 1) / (2 * L.half), i = Math.min(m - 1, Math.max(0, Math.round((x + L.half) * w))), j = Math.min(m - 1, Math.max(0, Math.round((z + L.half) * w))); return L.coverData[(j * m + i) * 4 + 1] }
  survey()
  const frustum = new THREE.Frustum(), M = new THREE.Matrix4(), box = new THREE.Box3(), ball = new THREE.Sphere(), stats = { tiles: 0, blades: 0, triangles: 0, dropped: 0 }

  /** pixels: height of the picture as drawn. focus: middle of the 128 m where footprints are kept; without it, ahead of the camera */
  function update(camera, pixels, seconds = 0, { system = THREE.WebGPUCoordinateSystem, focus } = {}) {
    camera.updateMatrixWorld()
    frustum.setFromProjectionMatrix(M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), system, camera.reversedDepth === true)
    const eye = ball.center.setFromMatrixPosition(camera.matrixWorld).clone()
    time.value = seconds
    pixel.value = 2 / camera.projectionMatrix.elements[5] / pixels
    for (const l of levels) l.n = 0
    stats.dropped = 0
    for (let j = 0; j < blocks; j++) for (let i = 0; i < blocks; i++) {
      const k = j * blocks + i
      if (!any[k]) continue
      const X = i * BLOCK - L.half, Z = j * BLOCK - L.half
      box.min.set(X, low[k], Z); box.max.set(X + BLOCK, high[k], Z + BLOCK)
      if (box.distanceToPoint(eye) > far.value || !frustum.intersectsBox(box)) continue
      for (let v = 0; v < BLOCK / TILE; v++) for (let u = 0; u < BLOCK / TILE; u++) {
        const T = (j * (BLOCK / TILE) + v) * row + i * (BLOCK / TILE) + u
        if (!grown[T]) continue
        const x = X + u * TILE, z = Z + v * TILE
        ball.center.set(x + 4, L.heightAt(x + 4, z + 4), z + 4); ball.radius = 8.5
        const d = Math.max(1, ball.center.distanceTo(eye) - 6.6)
        if (d > far.value || !frustum.intersectsSphere(ball)) continue
        queue[Math.floor(d / TILE)].push(T)
      }
    }
    // near tiles first: what they hide is then never shaded
    for (let q = 0; q < queue.length; q++) {
      if (!queue[q].length) continue
      const f = share(Math.max(1, q * TILE))
      let l = SHARE.length - 1
      while (l > 1 && SHARE[l] < f) l--
      if (q * TILE < CLOSE && l === 1) l = 0
      const v = levels[l]
      for (const T of queue[q]) {
        if (v.n >= limit) { stats.dropped++; continue }
        v.tiles.array[v.n * 2] = (T % row) * TILE - L.half; v.tiles.array[v.n++ * 2 + 1] = Math.floor(T / row) * TILE - L.half
      }
      queue[q].length = 0
    }
    if (lampsNode) {
      let n = 0
      for (const p of lamps()) if (p.intensity > 0.01 && p.visible && n < lampRoom) { lampAt[n].copy(p.getWorldPosition(ahead)).setW(p.distance || 1e4); lampColour[n++].set(p.color.r, p.color.g, p.color.b, 0).multiplyScalar(p.intensity / Math.PI) }
      for (let i = n; i < lampRoom; i++) lampColour[i].set(0, 0, 0, 0)
      lampsLit.value = n
    }
    stats.tiles = stats.blades = stats.triangles = 0
    for (const l of levels) {
      l.g.instanceCount = l.n; l.mesh.visible = l.n > 0
      l.tiles.clearUpdateRanges(); l.tiles.addUpdateRange(0, l.n * 2); l.tiles.needsUpdate = true
      stats.tiles += l.n; stats.blades += l.n * l.blades; stats.triangles += l.n * l.triangles
    }
    // footprints are kept for 128 m x 128 m: most of it ahead, where the camera looks
    const at = focus ?? camera.getWorldDirection(ahead).setY(0).multiplyScalar(FIELD * 0.42).add(eye), cx = Math.round(at.x / 16) * 16, cz = Math.round(at.z / 16) * 16
    const moved = cx !== centre.value.x || cz !== centre.value.y
    if (moved || fresh || (steps.length && Math.abs(seconds - painted) > 0.1)) paint(cx, cz, seconds, moved)
    return stats
  }
  function stamp(into, m, strength) {
    const w = P / FIELD, x = (m.x - centre.value.x + FIELD / 2) * w, z = (m.z - centre.value.y + FIELD / 2) * w, r = m.r * w
    for (let v = Math.max(0, Math.floor(z - r)); v <= Math.min(P - 1, z + r); v++) for (let u = Math.max(0, Math.floor(x - r)); u <= Math.min(P - 1, x + r); u++) {
      const e = Math.hypot(u + 0.5 - x, v + 0.5 - z) / r
      if (e < 1) into[v * P + u] = Math.max(into[v * P + u], 255 * strength * Math.min(1, (1 - e) * 2.5))
    }
  }
  function paint(cx, cz, now, moved) {
    centre.value.set(cx, cz)
    if (moved || fresh) { under.fill(0); for (const m of marks) stamp(under, m, m.amount ?? 1) }
    pressed.set(under)
    for (let i = steps.length - 1; i >= 0; i--) {
      const s = steps[i], left = s.amount * (1 - (now - s.at) / s.lasts)
      if (left <= 0) steps.splice(i, 1); else stamp(pressed, s, left)
    }
    fresh = false; painted = now
    tP.needsUpdate = true
  }
  return {
    group, material: mat, stats, update, land: L, wet,
    heightAt: L.heightAt,
    /** A foot, a wheel, a body: the grass lies down within r metres and rises again after `lasts` seconds */
    press(x, z, r = 0.6, strength = 1, lasts = 25) { steps.push({ x, z, r, amount: strength, lasts, at: time.value }); fresh ||= Math.abs(time.value - painted) > 0.05; if (steps.length > 500) steps.shift() },
    /** Things that lie in the grass and have to be seen, such as rocks: [{ x, z, r, amount? }]. It stays low there */
    low(list) { marks = list; fresh = true },
    /** Less grass for a slower graphics card, at any time: `amount` 1 to 0.1 of the blades (the others grow wider), `reach` in metres */
    set(part) { if (part.amount !== undefined) amount.value = part.amount; if (part.reach !== undefined) far.value = Math.min(reach, part.reach) },
    /** The square is in points of the heights: (i0, j0) to (i1, j1). Without one, everything is looked at again */
    changed(...square) {
      L.changed(...square)
      if (square.length < 4) return survey()
      const gap = (2 * L.half) / (L.count - 1), block = (i, more) => Math.min(blocks - 1, Math.max(0, Math.floor(((i + more) * gap) / BLOCK)))
      survey(block(square[0], -2), block(square[1], -2), block(square[2], 2), block(square[3], 2), false)
    },
    dispose() { for (const l of levels) l.g.dispose(); mat.dispose(); tP.dispose(); if (L !== land) L.dispose(); group.removeFromParent() },
  }
}
