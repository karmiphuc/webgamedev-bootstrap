// The ground itself, for a world that has none yet: scanned straw, green turf, soil and ash, mixed by the land's own pictures.
import * as THREE from 'three/webgpu'
import { Fn, attribute, cameraPosition, clamp, float, length, max, mix, normalize, positionLocal, positionPrevious, positionWorld, smoothstep, texture, transformNormalToView, uniform, varying, vec2, vec3 } from 'three/tsl'
import { grassColour, noiseTexture } from './grass.js'

const plain = (r, g, b, srgb) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t }

/** pictures: { straw, green, soil, ash, strawN, soilN } as loaded textures that repeat. Any may be missing: that layer is then flat colour. */
export function createGround({ land, mood, pictures = {}, soil = mood.soil ?? [0.322, 0.25, 0.148], ash = [0.105, 0.08, 0.058] }) {
  const tZ = noiseTexture(), centre = uniform(new THREE.Vector3()), reach = uniform(150), sun = uniform(new THREE.Vector3(...mood.sun).normalize())
  const grey = plain(128, 128, 128, true), even = plain(128, 128, 255), pic = (k) => pictures[k] ?? (k.endsWith('N') ? even : grey)
  const tS = new THREE.DataTexture(land.soil, land.count, land.count)
  tS.magFilter = tS.minFilter = THREE.LinearFilter; tS.needsUpdate = true
  const soilAt = (xz) => texture(tS, xz.add(land.half + 0.5).div(land.count))
  const macro = grassColour(mood.grass, sun)
  // beyond the live shadow the thrown shade of the plants comes from the land's picture
  const beyond = (xz) => mix(float(1), mix(float(1 - 0.7 * mood.thrown), 1, soilAt(xz).level(0).z), smoothstep(0.78, 0.95, length(xz.sub(centre.xz)).div(reach)))
  const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.97, metalness: 0 })
  mat.name = 'living-ground'
  const here = positionLocal.xz.add(attribute('tile', 'vec2')), w = varying(here), d = length(positionWorld.sub(cameraPosition))
  mat.positionNode = Fn(() => {
    const at = vec3(here.x, land.height(here).sub(positionLocal.y.mul(4)), here.y).toVar()
    positionPrevious.assign(at) // the land stands still. Without this line temporal smoothing smears it
    return at
  })()
  // the same scan twice, turned and at another size, mixed by noise: no visible repeat
  const twice = (t, s) => { const r = vec2(w.x.mul(0.83).sub(w.y.mul(0.56)), w.x.mul(0.56).add(w.y.mul(0.83))); return mix(texture(t, w.div(s)), texture(t, r.div(s * 1.7)), smoothstep(0.42, 0.58, texture(tZ, w.div(23)).x)).rgb }
  // only the scan's detail is used; its colour is divided out, so the mood decides the hue
  const detail = (t, s) => clamp(twice(t, s).div(max(texture(t, vec2(0.5)).level(11).rgb, 0.02)), 0.25, 2.2)
  const c = land.cover(w), m = soilAt(w), g = macro(w, c)
  const grass = g.xyz.mul(mix(detail(pic('straw'), 3.1), detail(pic('green'), 3.7), g.w)).mul(mix(float(0.62), 0.9, smoothstep(35, 420, d)))
  const bare = smoothstep(0.35, 0.65, m.x.add(texture(tZ, w.div(3.1)).z.sub(0.5).mul(0.5))), burnt = smoothstep(0.15, 0.8, m.y.add(texture(tZ, w.div(2.3)).z.sub(0.5).mul(0.4)))
  const earth = vec3(...soil).mul(detail(pic('soil'), 2.6)).mul(texture(tZ, w.div(31)).y.mul(0.5).add(0.76))
  mat.colorNode = mix(mix(grass, earth, bare), mix(vec3(...ash), earth.mul(0.6), smoothstep(0.8, 1, m.y)).mul(detail(pic('ash'), 2)), burnt.mul(0.88)).mul(mix(float(0.45), 1, c.w)).mul(beyond(w))
  const bump = texture(pic('soilN'), w.div(2.6)).xy.mul(2).sub(1).mul(bare.max(burnt).mul(0.8)).add(texture(pic('strawN'), w.div(3.1)).xy.mul(2).sub(1).mul(float(1).sub(bare).mul(0.7)))
  mat.normalNode = transformNormalToView(normalize(land.normal(w).add(vec3(bump.x, 0, bump.y.negate()).mul(smoothstep(260, 20, d)))))

  const BLOCK = 64, blocks = Math.floor((land.half * 2) / BLOCK), group = new THREE.Group(), list = []
  group.name = 'living-ground'
  for (let j = 0; j < blocks; j++) for (let i = 0; i < blocks; i++) {
    let a = Infinity, b = -Infinity
    for (let v = 0; v <= BLOCK; v += 4) for (let u = 0; u <= BLOCK; u += 4) { const h = land.heightAt(i * BLOCK - land.half + u, j * BLOCK - land.half + v); a = Math.min(a, h); b = Math.max(b, h) }
    list.push(new THREE.Box3(new THREE.Vector3(i * BLOCK - land.half, a - 1, j * BLOCK - land.half), new THREE.Vector3((i + 1) * BLOCK - land.half, b + 1, (j + 1) * BLOCK - land.half)))
  }
  const levels = [64, 16, 8].map((res) => {
    const pos = [], index = [], n = res + 3, g = new THREE.InstancedBufferGeometry()
    // one ring of points round each block hangs 4 m down and hides the gaps between two levels
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) pos.push((Math.min(res, Math.max(0, i - 1)) * BLOCK) / res, i === 0 || j === 0 || i === n - 1 || j === n - 1 ? 1 : 0, (Math.min(res, Math.max(0, j - 1)) * BLOCK) / res)
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i; index.push(a, a + n, a + 1, a + 1, a + n, a + n + 1) }
    const tiles = new THREE.InstancedBufferAttribute(new Float32Array(blocks * blocks * 2), 2)
    tiles.setUsage(THREE.DynamicDrawUsage)
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setAttribute('tile', tiles); g.setIndex(index)
    const mesh = new THREE.Mesh(g, mat)
    mesh.frustumCulled = false; mesh.receiveShadow = true
    group.add(mesh)
    return { g, tiles, mesh, n: 0 }
  })
  const frustum = new THREE.Frustum(), M = new THREE.Matrix4(), eye = new THREE.Vector3()
  return {
    group, material: mat,
    /** For createGrass: the very colour of this ground, with the shade under and behind plants */
    colour: (xz, cover) => macro(xz, cover).xyz.mul(mix(float(0.55), 1, cover.w)).mul(beyond(xz)),
    sun,
    /** shade: what lightScene().follow() returned */
    update(camera, shade) {
      camera.updateMatrixWorld()
      frustum.setFromProjectionMatrix(M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), THREE.WebGPUCoordinateSystem, camera.reversedDepth === true)
      eye.setFromMatrixPosition(camera.matrixWorld)
      if (shade) { centre.value.copy(shade.centre); reach.value = shade.reach }
      for (const l of levels) l.n = 0
      for (const b of list) { if (!frustum.intersectsBox(b)) continue; const d = b.distanceToPoint(eye), l = levels[d < 190 ? 0 : d < 520 ? 1 : 2]; l.tiles.array[l.n * 2] = b.min.x; l.tiles.array[l.n++ * 2 + 1] = b.min.z }
      for (const l of levels) { l.g.instanceCount = l.n; l.mesh.visible = l.n > 0; l.tiles.clearUpdateRanges(); l.tiles.addUpdateRange(0, l.n * 2); l.tiles.needsUpdate = true }
    },
    dispose() { for (const l of levels) l.g.dispose(); mat.dispose(); tS.dispose(); grey.dispose(); even.dispose(); group.removeFromParent() },
  }
}
