// Light, haze and grass colours that belong together. A mood is plain data: copy one and change it.
import * as THREE from 'three/webgpu'
import { cameraPosition, color, densityFogFactor, float, fog, length, positionWorld, smoothstep, texture, time, vec2 } from 'three/tsl'
import { noiseTexture } from './grass.js'

/** Direction to the sun. turn: 0 is north (-z), a quarter turn is east (+x); up: height in radians */
export const sunAt = (turn, up) => [Math.cos(up) * Math.sin(turn), Math.sin(up), -Math.cos(up) * Math.cos(turn)]

export const MOODS = {
  noon: { sun: [0.39, 0.74, -0.54], sunColour: 0xfff0d8, power: 5.5, sky: 0xcdd3d4, bounce: 0x8c7a55, fill: 1.05, haze: 0xa9b4bd, thick: 0.00055, exposure: 1, grass: { pale: [0.61, 0.505, 0.268], tan: [0.405, 0.318, 0.152], green: [0.15, 0.172, 0.056], olive: [0.262, 0.258, 0.092], wet: 0.15 }, back: 0.55, wind: 0.05, gust: 0, thrown: 1, mist: 0, leaves: [[0.42, 0.5, 0.7], [0.76, 0.74, 0.82]] },
  golden: { sun: sunAt(0.35, 0.19), sunColour: 0xffa658, power: 7.2, sky: 0x9db4d8, bounce: 0x8a6a48, fill: 1.15, haze: 0xd9b394, thick: 0.0007, exposure: 1.12, grass: { pale: [0.64, 0.5, 0.25], tan: [0.43, 0.31, 0.14], green: [0.15, 0.165, 0.05], olive: [0.27, 0.245, 0.08], wet: 0.1 }, back: 2.6, wind: 0.06, gust: 0.22, thrown: 0, mist: 0.16, leaves: [[0.44, 0.48, 0.56], [0.84, 0.74, 0.66]] },
  monsoon: { soil: [0.118, 0.09, 0.052], sun: sunAt(0.62, 0.95), sunColour: 0xe6eef0, power: 1.9, sky: 0xc3ced2, bounce: 0x5a6a48, fill: 2.5, haze: 0xb4bfc1, thick: 0.00165, exposure: 1.02, grass: { pale: [0.3, 0.33, 0.12], tan: [0.215, 0.225, 0.08], green: [0.075, 0.125, 0.036], olive: [0.135, 0.18, 0.052], wet: 0.34 }, back: 0.35, wind: 0.08, gust: 0.62, thrown: 0.45, mist: 0.95, leaves: [[0.3, 0.46, 0.46], [0.56, 0.66, 0.56]] },
  night: { sun: sunAt(-0.9, 0.8), sunColour: 0x8fa8d8, power: 0.2, sky: 0x33435f, bounce: 0x141a1e, fill: 0.42, haze: 0x10161f, thick: 0.0016, exposure: 1.25, grass: { pale: [0.56, 0.48, 0.27], tan: [0.37, 0.3, 0.15], green: [0.13, 0.16, 0.056], olive: [0.235, 0.24, 0.09], wet: 0.12 }, back: 0.5, wind: 0.05, gust: 0.25, thrown: 0.2, mist: 0.5, leaves: [[0.42, 0.5, 0.64], [0.74, 0.74, 0.74]] },
}

/** Sun, sky light and haze for a scene that has none. A game with its own light leaves this out. low: [clear above, full below] in metres */
export function lightScene({ scene, renderer, mood, low = [17, -5], shadow = 4096 }) {
  const toSun = new THREE.Vector3(...mood.sun).normalize(), haze = color(mood.haze)
  const d = length(positionWorld.sub(cameraPosition)), base = densityFogFactor(float(mood.thick))
  let k = base
  if (mood.mist) {
    const n = texture(noiseTexture(), positionWorld.xz.add(vec2(time.mul(1.6), time.mul(0.7))).div(190)).level(1).x
    const deep = smoothstep(low[0], low[1], positionWorld.y.add(n.sub(0.5).mul(low[0] - low[1])))
    k = float(1).sub(float(1).sub(base).mul(float(1).sub(deep.mul(smoothstep(25, 260, d)).mul(mood.mist * 0.8))))
  }
  scene.fogNode = fog(haze, k)
  scene.backgroundNode = haze
  renderer.toneMapping = THREE.AgXToneMapping
  renderer.toneMappingExposure = mood.exposure
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  const fill = new THREE.HemisphereLight(mood.sky, mood.bounce, mood.fill), sun = new THREE.DirectionalLight(mood.sunColour, mood.power)
  sun.castShadow = true
  sun.shadow.mapSize.set(shadow, shadow)
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.12; sun.shadow.radius = 2.2
  sun.shadow.camera.near = 50; sun.shadow.camera.far = 900
  scene.add(sun, sun.target, fill)
  const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), toSun).normalize(), up = new THREE.Vector3().crossVectors(toSun, right)
  const far = toSun.y < 0.35 ? 1.6 : 1
  let reach = 0
  return {
    sun, fill, toSun,
    /** Lays the shadow over what the camera looks at, in whole steps of its own points so that edges stand still. Returns its half width */
    follow(focus, distance) {
      const r = Math.ceil(Math.min(260 * far, Math.max(50 * far, distance * 0.95 * far)) / 10) * 10, step = (2 * r) / shadow, c = sun.shadow.camera
      const at = right.clone().multiplyScalar(Math.round(focus.dot(right) / step) * step).addScaledVector(up, Math.round(focus.dot(up) / step) * step).addScaledVector(toSun, focus.dot(toSun))
      sun.target.position.copy(at); sun.target.updateMatrixWorld()
      sun.position.copy(at).addScaledVector(toSun, 450)
      if (r !== reach) { reach = r; c.left = c.bottom = -r; c.right = c.top = r; c.updateProjectionMatrix() }
      return { centre: at, reach }
    },
    dispose() { scene.remove(sun, sun.target, fill); sun.dispose(); fill.dispose() },
  }
}
