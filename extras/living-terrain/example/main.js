// The example and the lab's test page.   ?mood=noon|golden|monsoon|night   ?mode=free|shots|pan|flick|clip   ?aa=msaa|traa
import * as THREE from 'three/webgpu'
import { mrt, output, pass, velocity } from 'three/tsl'
import { traa } from 'three/addons/tsl/display/TRAANode.js'
import { MOODS, createGrass, createGround, createPlants, landPictures, lightScene } from '../src/index.js'
import { CAMERAS } from './hill.js'

const q = new URLSearchParams(location.search), mode = q.get('mode') ?? 'free', free = mode === 'free', tag = q.get('tag') ?? 'x', AA = q.get('aa') ?? 'msaa', fault = q.get('fault') ?? ''
const W = +(q.get('w') ?? (free ? innerWidth : 2560)), H = +(q.get('h') ?? (free ? innerHeight : 1440)), name = MOODS[q.get('mood')] ? q.get('mood') : 'noon', mood = structuredClone(MOODS[name])
const post = (u, b) => fetch(u, { method: 'POST', body: b }), log = (o) => post('/log', typeof o === 'string' ? o : JSON.stringify(o)), begun = performance.now()
// Faults planted on purpose, to see whether the checks notice (tools/lab.mjs prove)
if (fault === 'pink') for (const c of Object.values(mood.grass)) if (Array.isArray(c)) { c[0] *= 1.12; c[1] *= 0.86; c[2] *= 1.5 }

const kinds = await (await fetch('/assets/plants/kinds.json')).json().catch(() => { document.getElementById('hud').textContent = 'No scans yet. Run: node tools/assets.mjs'; throw new Error('No scans yet. Run: node tools/assets.mjs') })
const land = await new Promise((ok, no) => {
  const w = new Worker(new URL('./bake.js', import.meta.url), { type: 'module' })
  w.onmessage = (e) => { w.terminate(); ok(e.data) }
  w.onerror = (e) => no(new Error('bake: ' + e.message))
  w.postMessage({ kinds, sun: mood.sun, seed: 7 })
})
const everyPlant = land.plants
if (fault === 'fewplants') { const seen = new Set(); land.plants = land.plants.filter((p) => { const k = Math.floor(p[1] / 64) + ',' + Math.floor(p[3] / 64) + ',' + p[0]; return !seen.has(k) && seen.add(k) }) } // one of a kind a cell, as once happened

const renderer = new THREE.WebGPURenderer({ antialias: AA === 'msaa', powerPreference: 'high-performance' })
renderer.setPixelRatio(1); renderer.setSize(W, H, false); document.body.append(renderer.domElement)
await renderer.init()
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(34, W / H, 1, 3500), light = lightScene({ scene, renderer, mood })
const loader = new THREE.TextureLoader(), pictures = {}
await Promise.all(['straw', 'green', 'soil', 'ash', 'strawN', 'soilN'].map(async (k) => {
  const t = await loader.loadAsync(`/assets/surfaces/${k}.jpg`)
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8
  if (!k.endsWith('N')) t.colorSpace = THREE.SRGBColorSpace
  pictures[k] = t
}))
const bin = async (f, T) => new T(await (await fetch('/assets/plants/' + f)).arrayBuffer())
for (const k of kinds) k.levels = await Promise.all([0, 1, 2, 3].map(async (i) => ({ vertices: await bin(`${k.name}_${i}.v`, Float32Array), index: await bin(`${k.name}_${i}.i`, Uint32Array) })))
const pics = landPictures(land), ground = createGround({ land: pics, mood, pictures }), plants = createPlants({ kinds, plants: land.plants, mood })
const grass = createGrass({ land: pics, colour: ground.colour, sun: ground.sun, back: mood.back, wind: mood.wind, gust: mood.gust, density: +(q.get('density') ?? 130) })
scene.add(ground.group, plants.group, grass.group)
if (fault === 'nograss') grass.group.visible = false
if (fault === 'sunk') grass.group.position.y = -3 // every count stays right

// a parachute flare for the night: one light that throws shadows, swings and drifts
let flare = null
if (name === 'night') {
  light.sun.castShadow = false
  flare = new THREE.SpotLight(0xffd9a0, 46000, 620, 1.32, 0.9, 2)
  flare.castShadow = true; flare.shadow.mapSize.set(3072, 3072); flare.shadow.camera.near = 20; flare.shadow.camera.far = 420; flare.shadow.bias = -0.0004; flare.shadow.normalBias = 0.1; flare.shadow.radius = 2
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.7, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(14, 11, 7), fog: false }))
  flare.add(lamp); scene.add(flare, flare.target)
}
const drift = (t) => {
  if (!flare) return
  flare.position.set(-62 + 9 * Math.sin(t * 0.23) + ((t * 0.8) % 60), pics.heightAt(0, 0) + 50 + 3 * Math.sin(t * 0.5), -26 + 11 * Math.cos(t * 0.19))
  flare.target.position.set(flare.position.x + 42 + 5 * Math.sin(t * 0.9), 0, flare.position.z + 5 * Math.cos(t * 0.7)); flare.target.updateMatrixWorld()
  flare.intensity = 46000 * (1 + 0.06 * Math.sin(t * 13) + 0.05 * Math.sin(t * 7.3))
}

// temporal smoothing instead of MSAA: they cannot be used together
let pipeline = null
if (AA === 'traa') {
  pipeline = new THREE.RenderPipeline(renderer)
  const p = pass(scene, camera, { samples: 0 })
  p.setMRT(mrt({ output, velocity }))
  pipeline.outputNode = traa(p.getTextureNode('output'), p.getTextureNode('depth'), p.getTextureNode('velocity'), camera)
}
let clock = null, last = null
const timer = new THREE.GPUTimer(renderer), look = new THREE.Vector3(), now = () => clock ?? performance.now() / 1000
const sight = () => { // the point of the land in the middle of the picture
  camera.getWorldDirection(look); const c = camera.position
  let s = 5; while (s < 700 && c.y + look.y * s > pics.heightAt(c.x + look.x * s, c.z + look.z * s)) s += 3
  return [look.multiplyScalar(s).add(c), s]
}
function frame() {
  camera.updateMatrixWorld()
  const t = now(), [at, far] = sight(), shade = light.follow(at, far)
  drift(t); ground.update(camera, shade); plants.update(camera); grass.update(camera, H, t, { focus: at })
  timer.begin()
  if (pipeline) pipeline.render(); else renderer.render(scene, camera)
  last = timer.end(); last.catch(() => {})
}
const wait = () => new Promise(requestAnimationFrame), gpu = async () => (await last)?.delta ?? null
const place = ([p, t, f]) => { camera.position.set(p[0], pics.heightAt(p[0], p[2]) + p[1], p[2]); camera.fov = f; camera.updateProjectionMatrix(); camera.lookAt(t[0], pics.heightAt(t[0], t[1]), t[1]); camera.updateMatrixWorld() }
const save = async (n, quality = 0.93) => { const b = await new Promise((r) => renderer.domElement.toBlob(r, 'image/jpeg', quality)); await post('/shot?name=' + encodeURIComponent(n), b) }
const part = (a, p) => { const s = a.filter(Number.isFinite).sort((x, y) => x - y); return s.length ? +s[Math.min(s.length - 1, Math.floor(s.length * p))].toFixed(2) : null }
// counted without the code that draws: which plants of the full list have their foot in the picture?
const inView = () => { const v = new THREE.Vector3(), M = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); let n = 0; for (const p of everyPlant) { v.set(p[1], p[2], p[3]).applyMatrix4(M); if (Math.abs(v.x) < 1 && Math.abs(v.y) < 1 && v.z > 0 && v.z < 1) n++ } return n }

const st = { x: 6, z: 20, yaw: 0, dist: 170, tilt: 0.593 }, to = { ...st }; let floorY = null
const orbit = (dt) => {
  const k = 1 - Math.exp(-dt * 7); for (const a in st) st[a] += (to[a] - st[a]) * k
  const h = pics.heightAt(st.x, st.z); floorY = floorY === null ? h : floorY + (h - floorY) * (1 - Math.exp(-dt * 4))
  const c = Math.cos(st.tilt) * st.dist, X = st.x + Math.sin(st.yaw) * c, Z = st.z + Math.cos(st.yaw) * c
  camera.position.set(X, Math.max(floorY + Math.sin(st.tilt) * st.dist, pics.heightAt(X, Z) + 2.5), Z); camera.fov = 34; camera.updateProjectionMatrix(); camera.lookAt(st.x, floorY, st.z)
}
const path = (s) => { const u = (s / 20) * Math.PI * 2; to.x = 95 * Math.sin(u); to.z = 60 * Math.sin(2 * u) + 20; to.yaw = 0.7 * Math.sin(u); to.dist = 130 - 92 * Math.cos(u * 2 + 0.6) }
await log({ ready: +((performance.now() - begun) / 1000).toFixed(1), size: [W, H], mood: name, aa: AA, fault })

if (mode === 'shots') {
  for (const k of (q.get('cams') ?? Object.keys(CAMERAS).join()).split(',')) {
    place(CAMERAS[k]); clock = 8
    const g = []; for (let i = 0; i < 24; i++) { frame(); const v = await gpu(); if (i > 8 && v !== null) g.push(v); await wait() }
    frame(); await save(`${tag}_${k}`)
    await log({ shot: k, gpu: part(g, 0.5), drawn: { blades: grass.group.visible ? grass.stats.blades : 0, plants: plants.stats.plants, dropped: grass.stats.dropped + plants.stats.dropped, triangles: grass.stats.triangles + plants.stats.triangles }, plantsInView: inView() })
  }
} else if (mode === 'flick') { // quarter steps of a pixel (of a picture 1440 high), to be compared with the same at four times the points
  for (const k of ['slope', 'close']) {
    place(CAMERAS[k]); clock = 8
    const step = ((camera.fov * Math.PI) / 180 / 1440) * 0.25, up = new THREE.Vector3(0, 1, 0)
    for (let i = 0; i < 24; i++) { camera.rotateOnWorldAxis(up, step); frame(); await wait() }
    for (let i = 0; i < 12; i++) { camera.rotateOnWorldAxis(up, step); frame(); await save(`flick_${tag}_${k}_${String(i).padStart(2, '0')}`, 0.97) }
  }
} else if (mode === 'clip') {
  path(0); Object.assign(st, to); for (let i = 0; i < +(q.get('n') ?? 300); i++) { clock = i / 30; path(clock); orbit(1 / 30); frame(); await save('clip/' + String(i).padStart(4, '0'), 0.95) }
} else if (mode === 'pan') {
  for (let i = 0; i < 90; i++) { path((i / 90) * 20); Object.assign(st, to); orbit(1); frame(); await wait(); if (i % 10 === 0) await gpu() }
  path(0); Object.assign(st, to)
  const gaps = [], cpu = [], g = []; let busy = false, before = await wait(), first = before
  for (;;) {
    const t = await wait(), dt = t - before, s = (t - first) / 1000; before = t
    if (s > 20) break
    if (s > 0.3) gaps.push(dt)
    path(s); orbit(dt / 1000); const c = performance.now(); frame(); cpu.push(performance.now() - c)
    if (!busy) { busy = true; gpu().then((v) => { if (v !== null) g.push(v); busy = false }) }
  }
  await log({ pan: tag, size: [W, H], frames: gaps.length, fps: +((1000 * gaps.length) / gaps.reduce((a, b) => a + b)).toFixed(1), gap: { p50: part(gaps, 0.5), p95: part(gaps, 0.95), p99: part(gaps, 0.99), worst: part(gaps, 1) }, cpu: { p50: part(cpu, 0.5), p95: part(cpu, 0.95) }, gpu: { samples: g.length, p50: part(g, 0.5), p95: part(g, 0.95) } })
} else {
  const hud = document.getElementById('hud'), key = {}, names = Object.keys(MOODS); let drag = 0
  addEventListener('keydown', (e) => { key[e.key.toLowerCase()] = 1; const m = names[+e.key - 1]; if (m) location.search = '?mood=' + m })
  addEventListener('keyup', (e) => { key[e.key.toLowerCase()] = 0 }); addEventListener('blur', () => { for (const k in key) key[k] = 0 })
  const go = (r, f) => { to.x = Math.min(420, Math.max(-420, to.x + Math.cos(to.yaw) * r - Math.sin(to.yaw) * f)); to.z = Math.min(420, Math.max(-420, to.z - Math.sin(to.yaw) * r - Math.cos(to.yaw) * f)) }
  addEventListener('wheel', (e) => { to.dist = Math.min(420, Math.max(14, to.dist * Math.exp(e.deltaY * 0.0011))) }, { passive: true })
  addEventListener('contextmenu', (e) => e.preventDefault()); addEventListener('pointerdown', (e) => { drag = e.button + 1 }); addEventListener('pointerup', () => { drag = 0 })
  const ray = new THREE.Raycaster(), under = (e) => { ray.setFromCamera(new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2), camera); const { origin: o, direction: d } = ray.ray; for (let s = 2; s < 600; s += 1) if (o.y + d.y * s < pics.heightAt(o.x + d.x * s, o.z + d.z * s)) return [o.x + d.x * s, o.z + d.z * s] }
  addEventListener('pointermove', (e) => {
    if (drag === 1) go(-e.movementX * to.dist * 0.0009, e.movementY * to.dist * 0.0009)
    else if (drag) { to.yaw -= e.movementX * 0.004; to.tilt = Math.min(1.35, Math.max(0.2, to.tilt + e.movementY * 0.003)) }
    else if (e.shiftKey) { const p = under(e); if (p) grass.press(p[0], p[1], 1.4) }
  })
  let t0 = performance.now(), n = 0, sum = 0, ms = null, busy = false
  renderer.setAnimationLoop(() => {
    const t = performance.now(), dt = Math.min(0.05, (t - t0) / 1000), s = to.dist * dt * 0.75; t0 = t
    go(((key.d || key.arrowright || 0) - (key.a || key.arrowleft || 0)) * s, ((key.w || key.arrowup || 0) - (key.s || key.arrowdown || 0)) * s); to.yaw += ((key.q || 0) - (key.e || 0)) * dt * 1.2
    orbit(dt); frame(); n++; sum += dt
    if (!busy) { busy = true; gpu().then((v) => { ms = v; busy = false }) }
    if (sum > 0.5) { hud.textContent = `${Math.round(n / sum)} fps · GPU ${ms?.toFixed(1) ?? '?'} ms · WASD or drag: move · wheel: zoom · Q/E or right drag: turn · Shift and mouse: tread the grass down · 1-4: mood (${name})`; n = sum = 0 }
  })
  addEventListener('resize', () => location.reload())
}
if (!free) await post('/done')
