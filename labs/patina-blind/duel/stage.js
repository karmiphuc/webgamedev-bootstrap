// Runs inside the AnyMechs checkout (copied to duel/ there). The studio, its light and its floor are those of AnyMechs.
import * as THREE from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { createStudio } from '/src/studio.js'
import { Forge, armorMaterial, paint, palette } from '/src/rig/forge.js'

const SIZE = 10 // both objects are brought to this height, the size the studio's shadows are made for
const lab = await createStudio()
const { renderer, camera, scene, render, backend } = lab
const rad = THREE.MathUtils.degToRad
let holder, box

window.load = async ({ side, url }) => {
  let object
  if (side === 'anymechs') {
    const { build } = await import(/* @vite-ignore */ url)
    const f = new Forge(1)
    f.joint(null, 0, 0, 0, 'root')
    await build(f, palette(false), { THREE, paint, Forge })
    const data = f.bake()
    if (!data.end[2]) throw new Error('object.js built nothing')
    const geometry = new THREE.BufferGeometry()
    for (const [name, attribute] of Object.entries(data.attributes)) geometry.setAttribute(name, attribute)
    geometry.setIndex(data.index)
    object = new THREE.Mesh(geometry, armorMaterial().mat)
  } else {
    object = (await new GLTFLoader().loadAsync(url)).scene
    object.rotation.y = Math.PI // glTF looks to +z; the Forge and the studio's main light are made for a front at -z
  }
  holder = new THREE.Group()
  holder.add(object)
  let triangles = 0
  object.traverse(o => {
    if (!o.isMesh) return
    o.castShadow = o.receiveShadow = true
    triangles += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3
  })
  scene.add(holder)
  holder.updateMatrixWorld(true)
  box = new THREE.Box3().setFromObject(holder, true)
  const size = box.getSize(new THREE.Vector3()), middle = box.getCenter(new THREE.Vector3()), k = SIZE / size.y
  if (!Number.isFinite(k)) throw new Error('The object has no height')
  holder.scale.setScalar(k)
  holder.position.set(-middle.x * k, -box.min.y * k, -middle.z * k)
  holder.updateMatrixWorld(true)
  box = new THREE.Box3().setFromObject(holder, true)
  return { triangles: Math.round(triangles), wide: +(size.x / size.y).toFixed(2), deep: +(size.z / size.y).toFixed(2), backend }
}

const towards = ({ yaw, pitch }) => new THREE.Vector3().setFromSphericalCoords(1, rad(90 - pitch), rad(180 + yaw)) // yaw 0 is the front
const corners = () => [0, 1, 2, 3, 4, 5, 6, 7].map(i => new THREE.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z))
function aim(target, from, distance) {
  camera.position.copy(target).addScaledVector(from, distance)
  camera.position.y = Math.max(camera.position.y, .15)
  camera.up.set(0, 1, 0)
  camera.lookAt(target)
  camera.updateMatrixWorld()
}
function whole(view) {
  const target = box.getCenter(new THREE.Vector3()), from = towards(view)
  let near = 1, far = 400
  for (let i = 0; i < 40; i++) {
    const d = (near + far) / 2
    aim(target, from, d)
    const fits = corners().every(c => { const p = c.project(camera); return p.z < 1 && Math.max(Math.abs(p.x), Math.abs(p.y)) < .92 })
    if (fits) far = d; else near = d
  }
  aim(target, from, far)
}

// Where a line of sight meets the object. (across, up) go from -1 to 1 over its outline, so that the same numbers mean the same place on both.
window.meet = view => {
  const from = towards(view), middle = box.getCenter(new THREE.Vector3())
  const side = new THREE.Vector3(0, 1, 0).cross(from).normalize(), up = from.clone().cross(side)
  const reach = axis => Math.max(...corners().map(c => Math.abs(c.sub(middle).dot(axis))))
  const start = middle.clone().addScaledVector(side, view.across * reach(side)).addScaledVector(up, view.up * reach(up)).addScaledVector(from, 100)
  const hit = new THREE.Raycaster(start, from.clone().negate()).intersectObject(holder, true)[0]
  return hit ? hit.point.toArray() : null
}
renderer.setSize(1000, 1000)
const stamp = Object.assign(document.createElement('canvas'), { width: 32, height: 32 }).getContext('2d', { willReadFrequently: true })
camera.aspect = 1
camera.updateProjectionMatrix()
window.shoot = async view => {
  if (view.up === undefined) whole(view)
  else {
    // A thin object may have nothing just there: then the nearest place beside it.
    let place = window.meet(view)
    for (let r = .08; !place && r < 2; r += .08) {
      for (let i = 0; !place && i < 12; i++) place = window.meet({ ...view, across: view.across + r * Math.cos(i * Math.PI / 6), up: view.up + r * Math.sin(i * Math.PI / 6) })
    }
    if (!place) throw new Error('Nothing there')
    aim(new THREE.Vector3(...place), towards(view), view.wide / 2 / Math.tan(rad(camera.fov / 2)))
  }
  await new Promise(requestAnimationFrame)
  render(camera)
  // A graphics driver can fail in silence. A whole object always differs from the floor; a close-up may truly be one flat colour, but not black.
  stamp.drawImage(renderer.domElement, 0, 0, 32, 32)
  const tones = stamp.getImageData(0, 0, 32, 32).data.filter((_, i) => i % 4 === 1)
  const high = Math.max(...tones), low = Math.min(...tones)
  if (view.up === undefined ? high - low < 12 : high === 0) throw new Error('The picture is blank: the browser drew nothing with ' + backend)
  return renderer.domElement.toDataURL('image/png')
}
window.ready = true
