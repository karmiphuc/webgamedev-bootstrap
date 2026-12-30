// The grass for WebGLRenderer on a small land: two ridges, a road, a swept yard. Drag to move, wheel to zoom, G for grass on and off.
// With ?mode=check it measures itself for `node tools/lab.mjs webgl`.
import * as THREE from 'three'
import { createMeadow } from '../src/grass-webgl.js'
import { moisture } from '../src/land.js'
import { clamp, fbm, gradient, lerp, smooth } from '../src/noise.js'

const q = new URLSearchParams(location.search), N = 257, half = 64, step = 0.5, n1 = gradient(3), n2 = gradient(17), n3 = gradient(29)
const YARD = { x: 14, z: 10, r: 7 }, road = (x, z) => Math.abs(z - 22 - 5 * Math.sin(x / 13))
// a crest that winds, spurs that reach out of it, flattening towards the foot. Nothing small: under a low sun small things side by side read as waves
const hill = (x, z) => { const v = z + 20, u = x + 6 - 5 * n1(v / 16, 3.7), k = n2((v + 5 * n3(u / 14, v / 15)) / 12 + (u > 0 ? 40 : 0), 1.3), d = Math.abs(u) / (26 * (0.8 + 0.34 * clamp(k * 1.7 + 0.35))); return 9 * (1 - clamp(Math.sqrt(d * d + 0.0225) - 0.15)) ** 2.05 * smooth(1, 0.6, d) * smooth(44, 14, Math.abs(v)) }
const heights = new Float32Array(N * N), cover = new Uint8Array(N * N * 4), paint = new Uint8Array(N * N * 4)
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = i * step - half, z = j * step - half; heights[j * N + i] = (hill(x, z) + 0.8 * fbm(n1, x / 24, z / 24, 2)) * smooth(3, 12, road(x, z)) * smooth(YARD.r, YARD.r + 8, Math.hypot(x - YARD.x, z - YARD.z)) }
const wet = moisture(heights, N, step)
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
  const x = i * step - half, z = j * step - half, k = j * N + i, bare = Math.max(1 - smooth(1.2, 2.2, road(x, z) + n2(x / 2, z / 2) * 0.4), 1 - smooth(YARD.r - 0.6, YARD.r + 0.6, Math.hypot(x - YARD.x, z - YARD.z))), green = clamp(wet[k] * 1.3 + 0.35 * fbm(n3, x / 20, z / 20, 3))
  cover.set([green * 255, (1 - bare) * 255, clamp(0.35 + 0.5 * green) * 255, 255], k * 4)
  const straw = [152, 148, 84], lush = [84, 120, 52], soil = [150, 124, 88], m = 0.92 + 0.16 * (fbm(n2, x / 3, z / 3, 3) + 0.5); paint.set([0, 1, 2].map((c) => clamp(lerp(lerp(straw[c], lush[c], green), soil[c], bare) * m, 0, 255)).concat(255), k * 4)
}
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); document.body.append(renderer.domElement); renderer.shadowMap.enabled = true; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15
const scene = new THREE.Scene(); scene.background = new THREE.Color(0xa9b4bd)
const sky = new THREE.HemisphereLight(0xbfd4ff, 0x8d8a68, 1.5), sun = new THREE.DirectionalLight(0xffdfa6, 3.2); sun.position.set(-48, 35, 6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, far: 160 }); sun.shadow.normalBias = 0.06; scene.add(sky, sun)
const shape = new THREE.PlaneGeometry(half * 2, half * 2, N - 1, N - 1).rotateX(-Math.PI / 2); for (let k = 0; k < N * N; k++) shape.attributes.position.setY(k, heights[k]); shape.computeVertexNormals()
const skin = new THREE.DataTexture(paint, N, N); Object.assign(skin, { flipY: false, colorSpace: THREE.SRGBColorSpace, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, needsUpdate: true }); for (let k = 0; k < N * N; k++) shape.attributes.uv.setXY(k, (k % N + 0.5) / N, ((k / N | 0) + 0.5) / N)
const ground = new THREE.Mesh(shape, new THREE.MeshLambertMaterial({ map: skin })); ground.receiveShadow = true; scene.add(ground)
const men = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.28, 1.1, 3, 8).translate(0, 0.83, 0), new THREE.MeshLambertMaterial({ color: 0x8a3b2a }), 40); men.castShadow = men.receiveShadow = true; scene.add(men)
const meadow = createMeadow({ renderer, ground, land: { heights, count: N, step, half, cover }, fault: q.get('fault') ?? '' }); scene.add(meadow.mesh)
for (let k = 0; k < 40; k++) { const x = -4 + (k % 8) * 1.6, z = 2 + (k >> 3) * 1.6; men.setMatrixAt(k, new THREE.Matrix4().setPosition(x, meadow.heightAt(x, z), z)) }

const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 400), view = { x: 2, z: 2, span: 36 }
const look = (w = innerWidth, h = innerHeight) => { const a = 0.53, p = 0.765, o = new THREE.Vector3(Math.sin(a) * Math.cos(p), Math.sin(p), Math.cos(a) * Math.cos(p)); camera.position.set(view.x, 0, view.z).addScaledVector(o, 150); camera.lookAt(view.x, 0, view.z); camera.top = view.span / 2; camera.bottom = -camera.top; camera.right = camera.top * w / h; camera.left = -camera.right; camera.updateProjectionMatrix() }
const draw = (t) => { look(); meadow.update(scene, camera, t); renderer.render(scene, camera) }

if (q.get('mode') === 'check') {
  const w = 960, h = 600, gl = renderer.getContext(), say = (o) => fetch('/log', { method: 'POST', body: JSON.stringify(o) }), out = { shot: 'webgl' }
  renderer.setPixelRatio(1); renderer.setSize(w, h, false); const see = () => { look(w, h); meadow.update(scene, camera, 1); renderer.render(scene, camera); const b = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, b); return b }
  const L = (b, k) => 0.3 * b[k] + 0.6 * b[k + 1] + 0.1 * b[k + 2], put = (x, z) => { const p = new THREE.Vector3(x, meadow.heightAt(x, z), z).project(camera); return [(p.x + 1) / 2 * w | 0, (p.y + 1) / 2 * h | 0] }
  // how much a patch of w x w points differs from point to point
  const rough = (b, X, Y, r) => { let s = 0, n = 0; for (let y = Y - r; y < Y + r; y++) for (let x = X - r; x < X + r; x++) if (x > 0 && y >= 0 && x < w && y < h) { s += Math.abs(L(b, (y * w + x) * 4) - L(b, (y * w + x - 1) * 4)); n++ } return s / n }
  meadow.set({ on: false }); see(); const bare = see(); meadow.set({ on: true }); see(); const grass = see(), mean = (b) => [0, 1, 2].map((c) => { let s = 0; for (let k = c; k < b.length; k += 4) s += b[k]; return s / (w * h) })
  // the colour of the open meadow alone, right of the men, without road and yard
  const part = (b) => { const [X, Y] = put(16, -8), o = [0, 0, 0]; for (let y = -40; y < 40; y++) for (let x = -40; x < 40; x++) for (let c = 0; c < 3; c++) o[c] += b[((Y + y) * w + X + x) * 4 + c] / 6400; return o }; out.part = [part(bare), part(grass)]
  out.bare = mean(bare); out.grass = mean(grass); out.squares = meadow.stats.squares; out.of = meadow.stats.of; out.blades = meadow.stats.blades
  const Y = put(YARD.x, YARD.z); let yard = 0; for (let y = -20; y < 20; y++) for (let x = -30; x < 30; x++) { const k = ((Y[1] + y) * w + Y[0] + x) * 4; yard = Math.max(yard, Math.abs(L(bare, k) - L(grass, k))) } out.yard = yard
  out.middle = [rough(bare, ...put(-8, 12), 30), rough(grass, ...put(-8, 12), 30)]; out.corners = [[24, 24], [w - 24, 24], [24, h - 24], [w - 24, h - 24]].map(([x, y]) => [rough(bare, x, y, 24), rough(grass, x, y, 24)])
  let way = 0; for (let x = -14; x < 14; x += 2) { const [X, Y] = put(x, 22 + 5 * Math.sin(x / 13)); if (X > 9 && Y > 9 && X < w - 9 && Y < h - 9) for (let y = -4; y < 4; y++) for (let i = -4; i < 4; i++) { const k = ((Y + y) * w + X + i) * 4; way = Math.max(way, Math.abs(L(bare, k) - L(grass, k))) } } out.road = way
  // feet: the grass lies down there and nowhere else
  { const apart = (a, b, X, Y) => { let s = 0; for (let y = -12; y < 12; y++) for (let x = -12; x < 12; x++) { const k = ((Y + y) * w + X + x) * 4; s += Math.abs(L(a, k) - L(b, k)) } return s / 576 }; meadow.press(-8, 12, 3); const trod = see(); out.press = [apart(grass, trod, ...put(-8, 12)), apart(grass, trod, ...put(-8, 5))]; meadow.press(-8, 12, 3, 0); const up = see(); out.press.push(apart(grass, up, ...put(-8, 12))) }
  // a second camera, as for a minimap: the ground alone, exactly as it is without a meadow
  { const eye = camera.clone(); eye.zoom = 0.4; eye.updateProjectionMatrix(); const map = () => { renderer.render(scene, eye); const b = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, b); return b }; meadow.set({ on: false }); see(); const plain = map(); meadow.set({ on: true }); see(); const second = map(); let s = 0; for (let k = 0; k < plain.length; k += 4) s = Math.max(s, Math.abs(L(plain, k) - L(second, k))); out.second = s }
  // speed: with grass against the ground alone, by turns. In the software renderer only the ratio says anything
  const T = { true: [], false: [] }, one = new Uint8Array(4); for (let k = 0; k < 15; k++) for (const on of k & 1 ? [true, false] : [false, true]) { meadow.set({ on }); view.x += 0.01; const t = performance.now(); look(w, h); meadow.update(scene, camera, k); renderer.render(scene, camera); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one); if (k) T[on].push(performance.now() - t) }
  const med = (l) => l.sort((a, b) => a - b)[l.length >> 1]; out.time = [med(T.false), med(T.true)]; out.gl = gl.getError()
  meadow.set({ on: true }); view.x = 2; see(); const blob = await new Promise((ok) => renderer.domElement.toBlob(ok, 'image/jpeg', 0.92)); await fetch('/shot?name=webgl' + (q.get('fault') ? '_' + q.get('fault') : ''), { method: 'POST', body: blob }); 
  Object.assign(view, { x: -4, z: -16, span: 62 }); see(); await fetch('/shot?name=webgl_hill', { method: 'POST', body: await new Promise((ok) => renderer.domElement.toBlob(ok, 'image/jpeg', 0.92)) })
  // and when the meadow goes, the ground is what it was
  Object.assign(view, { x: 2, z: 2, span: 36 }); { meadow.dispose(); look(w, h); renderer.render(scene, camera); const b = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, b); let s = 0; for (let k = 0; k < b.length; k += 4) s = Math.max(s, Math.abs(L(bare, k) - L(b, k))); out.gone = s }
  await say(out); await fetch('/done', { method: 'POST' })
} else {
  renderer.setPixelRatio(devicePixelRatio); const fit = () => renderer.setSize(innerWidth, innerHeight, false); fit(); addEventListener('resize', fit); let on = true, seen = 0
  addEventListener('wheel', (e) => { view.span = clamp(view.span * Math.exp(e.deltaY / 900), 8, 130) }); addEventListener('pointermove', (e) => { if (e.buttons) { const k = view.span / innerHeight, a = 0.53, x = -e.movementX * k, y = -e.movementY * k / Math.sin(0.765); view.x += x * Math.cos(a) + y * Math.sin(a); view.z += -x * Math.sin(a) + y * Math.cos(a) } }); addEventListener('keydown', (e) => { if (e.key === 'g') meadow.set({ on: on = !on }) })
  renderer.setAnimationLoop((t) => { draw(t / 1000); if (++seen % 30 === 0) document.getElementById('hud').textContent = `${meadow.stats.blades.toLocaleString('en')} blades in ${meadow.stats.squares} of ${meadow.stats.of} squares, one draw call. G: grass on and off` })
}
