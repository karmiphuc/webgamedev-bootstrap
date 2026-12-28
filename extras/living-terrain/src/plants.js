// Shrubs and trees by the thousand: each kind in four levels, chosen for every single plant. Leaves are solid, not pictures
// with holes: from a commander's height a leaf is two or three pixels, and cut-out pictures of that size sparkle.
import * as THREE from 'three/webgpu'
import { Fn, attribute, cameraPosition, clamp, dot, float, mix, normalLocal, normalize, positionLocal, positionPrevious, pow, sin, time, transformNormalToView, uniform, varying, vec3 } from 'three/tsl'

const NEAR = 26, ROOM = [2000, 6000, 20000, 50000]

/**
 * kinds: [{ name, levels: [{ vertices, index }] x 4, wide?, mid?, far? }], from tools/plants.mjs. vertices: position, normal, colour (9 numbers).
 * plants: [[kind, x, y, z, size, turn], ...] as bakeLand() gives them.
 */
export function createPlants({ kinds, plants, mood }) {
  const sun = uniform(new THREE.Vector3(...mood.sun).normalize()), group = new THREE.Group(), mat = new THREE.MeshLambertNodeMaterial({ side: THREE.DoubleSide })
  group.name = mat.name = 'living-plants'
  const A = attribute('placeA', 'vec4'), B = attribute('placeB', 'vec4'), turn = (v) => vec3(v.x.mul(B.x).add(v.z.mul(B.y)), v.y, v.z.mul(B.x).sub(v.x.mul(B.y)))
  const sway = sin(time.mul(1.1).add(A.x)).mul(0.012 * (1 + mood.gust * 2)).mul(positionLocal.y)
  mat.positionNode = Fn(() => {
    const at = turn(positionLocal.mul(vec3(B.z, 1, B.z))).mul(A.w).add(A.xyz).add(vec3(sway, 0, sway)).toVar()
    positionPrevious.assign(at)
    return at
  })()
  const glow = pow(clamp(dot(normalize(cameraPosition.sub(varying(A.xyz))).negate(), sun), 0, 1), 2)
  mat.colorNode = attribute('tint', 'vec3').mul(mix(vec3(...mood.leaves[0]), vec3(...mood.leaves[1]), varying(B.w))).mul(float(0.95).add(glow.mul(0.73 * mood.back)))
  mat.normalNode = transformNormalToView(turn(normalLocal))
  const sets = kinds.map((k) => ({
    ...k, at: [NEAR, k.mid ?? 60, k.far ?? 170],
    levels: k.levels.map(({ vertices, index }, i) => {
      const g = new THREE.InstancedBufferGeometry(), all = new THREE.InterleavedBuffer(vertices, 9), room = Math.min(ROOM[i], plants.length)
      for (const [n, o] of [['position', 0], ['normal', 3], ['tint', 6]]) g.setAttribute(n, new THREE.InterleavedBufferAttribute(all, 3, o))
      g.setIndex(new THREE.BufferAttribute(index, 1))
      const a = new THREE.InstancedBufferAttribute(new Float32Array(room * 4), 4), b = new THREE.InstancedBufferAttribute(new Float32Array(room * 4), 4)
      for (const x of [a, b]) x.setUsage(THREE.DynamicDrawUsage)
      g.setAttribute('placeA', a); g.setAttribute('placeB', b)
      const mesh = new THREE.Mesh(g, mat)
      mesh.frustumCulled = false; mesh.castShadow = i < 3; mesh.receiveShadow = true
      group.add(mesh)
      return { g, a, b, mesh, n: 0, room, triangles: index.length / 3 }
    }),
  }))
  const cells = new Map()
  for (const p of plants) {
    const i = Math.floor(p[1] / 64), j = Math.floor(p[3] / 64), k = i + ',' + j
    if (!cells.has(k)) cells.set(k, { box: new THREE.Box3(new THREE.Vector3(i * 64 - 14, 1e9, j * 64 - 14), new THREE.Vector3(i * 64 + 78, -1e9, j * 64 + 78)), list: [] })
    const c = cells.get(k)
    c.list.push([...p, Math.cos(p[5]), Math.sin(p[5]), (p[5] * 3.7) % 1])
    c.box.min.y = Math.min(c.box.min.y, p[2] - 2); c.box.max.y = Math.max(c.box.max.y, p[2] + 14)
  }
  const frustum = new THREE.Frustum(), M = new THREE.Matrix4(), eye = new THREE.Vector3(), stats = { plants: 0, triangles: 0, dropped: 0 }
  return {
    group, material: mat, stats,
    update(camera) {
      camera.updateMatrixWorld()
      frustum.setFromProjectionMatrix(M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), THREE.WebGPUCoordinateSystem, camera.reversedDepth === true)
      eye.setFromMatrixPosition(camera.matrixWorld)
      stats.plants = stats.triangles = stats.dropped = 0
      for (const s of sets) for (const l of s.levels) l.n = 0
      for (const c of cells.values()) {
        if (!frustum.intersectsBox(c.box)) continue
        for (const p of c.list) {
          const s = sets[p[0]], d = Math.hypot(p[1] - eye.x, p[2] - eye.y, p[3] - eye.z) / p[4], l = s.levels[d < s.at[0] ? 0 : d < s.at[1] ? 1 : d < s.at[2] ? 2 : 3]
          if (l.n >= l.room) { stats.dropped++; continue }
          const o = l.n++ * 4, a = l.a.array, b = l.b.array
          a[o] = p[1]; a[o + 1] = p[2]; a[o + 2] = p[3]; a[o + 3] = p[4]
          b[o] = p[6]; b[o + 1] = p[7]; b[o + 2] = s.wide ?? 1.12; b[o + 3] = p[8]
        }
      }
      for (const s of sets) for (const l of s.levels) {
        l.g.instanceCount = l.n; l.mesh.visible = l.n > 0
        for (const x of [l.a, l.b]) { x.clearUpdateRanges(); x.addUpdateRange(0, l.n * 4); x.needsUpdate = true }
        stats.plants += l.n; stats.triangles += l.n * l.triangles
      }
      return stats
    },
    dispose() { for (const s of sets) for (const l of s.levels) l.g.dispose(); mat.dispose(); group.removeFromParent() },
  }
}
