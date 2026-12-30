// Grass for games that draw with three's WebGLRenderer and look down without perspective (an OrthographicCamera: strategy, city, tactics).
//   const meadow = createMeadow({ renderer, ground, land })      before the first picture, or the ground's shader is built twice
//   scene.add(meadow.mesh);  last thing before every renderer.render(scene, camera) that shall show grass:  meadow.update(scene, camera, seconds)
// The land is a square around the origin, and the ground's mesh is not moved, turned or scaled.
//
// Why it is cheap, the dearest thing first:
// 1. The ground is drawn once by itself, small. A blade reads its finished colour there (light, shadow, roads, fog: whatever the ground's shader does)
//    with one look at its foot. Where grass is thick the ground itself reads that small picture, too, and skips its long shader.
// 2. All that depends only on the place (how tall, how thick, which way it leans) lies ready in two small pictures of the land.
// 3. Blades stand in squares. Squares outside the picture, or where nothing grows, are not drawn.
// 4. All squares are one instanced draw call.
import * as THREE from 'three'
import { clamp, dice, lerp, noisePicture, smooth } from './noise.js'

/**
 * ground   the mesh of the ground, with one material of three's own kinds (it is given a second way to draw itself)
 * land     as for grass.js: { count, step, half, heights, cover, coverCount? }. cover, four bytes a point: green, how much grass, tall, light
 * square   side of a square of blades; density: blades on one unit of land when all are drawn; tall: [short, tall]; width: half a blade
 * near, far  share of the blades when the camera is close and when a blade is finer than a point. Look at your own pictures before you change them
 * layer    a layer of three's that the game does not use: what is on it is painted into the small picture, and so onto the grass
 * under    size of the small picture of the ground; fade: heights of the view between which the grass sinks away (it is finer than a point there)
 */
export function createMeadow({ renderer, ground, land, square = 4, density = 310, tall = [0.3, 0.55], width = 0.02, near = 0.5, far = 0.9, under = 0.33, fade = [80, 110], wind = 0.08, sun = new THREE.Vector3(-0.8, 0.59, 0.1), seed = 7, layer = 7, fault = '' }) {
  if (ground.userData.meadow) throw new Error('This ground has a meadow already: dispose() the old one first')
  const { count: N, step, half, heights } = land, M = land.coverCount ?? N, side = step * (N - 1), noise = noisePicture(256, seed), W = Math.ceil(side / square)
  const tone = (x, z, c) => noise[((((z % 256) + 256) % 256 | 0) * 256 + (((x % 256) + 256) % 256 | 0)) * 4 + c] / 255
  const read = (A, n, x, z, stride = 1, c = 0) => { const u = clamp((x + half) / side * (n - 1), 0, n - 1.001), v = clamp((z + half) / side * (n - 1), 0, n - 1.001), i = u | 0, j = v | 0, f = u - i, g = v - j, k = (j * n + i) * stride + c, d = n * stride; return lerp(lerp(A[k], A[k + stride], f), lerp(A[k + d], A[k + d + stride], f), g) }
  const heightAt = (x, z) => read(heights, N, x, z), half16 = THREE.DataUtils.toHalfFloat
  const picture = () => Object.assign(new THREE.DataTexture(new Uint16Array(M * M * 4), M, M, THREE.RGBAFormat, THREE.HalfFloatType), { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter })
  const A = picture(), B = picture(), pressed = new Float32Array(M * M), low = new Float32Array(W * W), top = new Float32Array(W * W), grown = new Uint8Array(W * W), flat = Math.hypot(sun.x, sun.z) || 1

  // What each place is like. Again for a part of the land after the game changed heights or cover there
  function bake(i0 = 0, j0 = 0, i1 = M - 1, j1 = M - 1) {
    i0--; j0--; i1++; j1++ // the neighbours lean by the slope, too
    const gap = side / (M - 1), n = 256 / 60, tuft = (x, z) => tone(x * n * 0.7, z * n * 0.7, 2) * 0.16 + tone(z * n, x * n, 1) * 0.3
    for (let j = Math.max(0, j0); j <= Math.min(M - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(M - 1, i1); i++) {
      const x = i * gap - half, z = j * gap - half, k = (j * M + i) * 4, c = land.cover, gx = (heightAt(x + gap, z) - heightAt(x - gap, z)) / (2 * gap), gz = (heightAt(x, z + gap) - heightAt(x, z - gap)) / (2 * gap)
      const clump = tone(x * n, z * n, 3) * 9, a = tone(x * n / 4, z * n / 4, 0) - 0.5, b = tone(x * n / 4, z * n / 4, 1) - 0.5, p = pressed[j * M + i]
      // clumps lean together, the slope and the usual wind bend them their way
      const v = [Math.cos(clump) * 0.45 - gx * 0.55 + 0.42 + a * 1.6, Math.sin(clump) * 0.45 - gz * 0.55 + 0.18 + b * 1.6, lerp(tall[0], tall[1], clamp(c[k + 2] / 255 * 0.7 + (tone(x * n, z * n, 1) - 0.4) * 0.8)) * (1 - 0.7 * p), fault === 'everywhere' ? 1 : c[k + 1] / 255]
      const w = [heightAt(x, z), tuft(x, z) - tuft(x + sun.x / flat * 0.8, z + sun.z / flat * 0.8), c[k] / 255, 1 - 0.38 * smooth(0.1, 0.6, Math.hypot(gx, gz)) + p * 1.4]
      for (let q = 0; q < 4; q++) A.image.data[k + q] = half16(v[q]), B.image.data[k + q] = half16(w[q])
    }
    A.needsUpdate = B.needsUpdate = true
    const s = (i, more) => clamp(Math.floor((i * gap + more) / square), 0, W - 1)
    for (let v = s(j0, -gap); v <= s(j1, gap); v++) for (let u = s(i0, -gap); u <= s(i1, gap); u++) {
      let a = Infinity, b = -Infinity, g = 0
      for (let z = 0; z <= 8; z++) for (let x = 0; x <= 8; x++) { const X = (u + x / 8) * square - half, Z = (v + z / 8) * square - half, y = heightAt(X, Z); a = Math.min(a, y); b = Math.max(b, y); g = Math.max(g, read(land.cover, M, X, Z, 4, 1)) }
      low[v * W + u] = a; top[v * W + u] = b; grown[v * W + u] = g > 5 || fault === 'everywhere' ? 1 : 0
    }
    key = ''
  }
  let key = ''
  const uni = { bladeA: { value: A }, bladeB: { value: B }, bladeGround: { value: null }, bladeLand: { value: new THREE.Vector2(half, side) }, bladeFrame: { value: new THREE.Vector2(1, 1) }, bladeView: { value: new THREE.Matrix4() }, bladeEye: { value: new THREE.Vector3() }, bladeShare: { value: 1 }, bladeHalf: { value: width }, bladeUp: { value: 0 }, bladeCalm: { value: 0 }, bladeTime: { value: 0 } }

  // The ground: under thick grass it is the small picture once more. While that is drawn, bladeUp is 0 and nobody reads it.
  // It fits only the camera of the last update(), so after one drawing bladeUp is 0 again: a minimap shows the ground alone, not the main view pasted on it
  const m = ground.material, was = m.onBeforeCompile, wasKey = m.customProgramCacheKey, wasAfter = ground.onAfterRender
  { const name = m.customProgramCacheKey(), head = 'uniform highp sampler2D bladeA,bladeGround;uniform vec2 bladeLand,bladeFrame;uniform float bladeUp;'
    m.onBeforeCompile = (s, r) => {
      was.call(m, s, r); Object.assign(s.uniforms, uni)
      s.vertexShader = 'varying vec2 bladeXZ;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nbladeXZ=(modelMatrix*vec4(transformed,1.)).xz;')
      s.fragmentShader = head + 'varying vec2 bladeXZ;\n' + s.fragmentShader.replace(/void\s+main\s*\(\s*(void)?\s*\)\s*\{/, `void main(){
  if(bladeUp>.4&&textureLod(bladeA,(bladeXZ+bladeLand.x)/bladeLand.y*BLADE_FIT+BLADE_EDGE,0.).a>.90){gl_FragColor=vec4(textureLod(bladeGround,gl_FragCoord.xy/bladeFrame,0.).rgb*(1.-.26*bladeUp),1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
#include <logdepthbuf_fragment>
  return;}`.replace('BLADE_FIT', ((M - 1) / M).toFixed(6)).replace('BLADE_EDGE', (0.5 / M).toFixed(6)))
    }
    m.customProgramCacheKey = () => name + 'meadow' + M; m.needsUpdate = true; ground.layers.enable(layer); ground.userData.meadow = true
    ground.onAfterRender = function (...a) { wasAfter.apply(this, a); if (fault !== 'pasted') uni.bladeUp.value = 0 } }

  const material = new THREE.ShaderMaterial({ uniforms: uni, side: THREE.DoubleSide, vertexShader: `
attribute vec4 blade,chance;attribute vec2 plot;flat varying vec3 vTint;varying float vShade;
uniform highp sampler2D bladeA,bladeB,bladeGround;uniform mat4 bladeView;uniform vec3 bladeEye;uniform vec2 bladeLand;uniform float bladeShare,bladeHalf,bladeUp,bladeTime,bladeCalm;
const float S=${square.toFixed(3)};
void main(){
  // every square lays the same blades out differently
  vec2 xz=plot+mod(blade.xy+fract(vec2(plot.x*.371+plot.y*.591,plot.x*.713-plot.y*.437)*4.37)*S,S),uv=(xz+bladeLand.x)/bladeLand.y*${((M - 1) / M).toFixed(6)}+${(0.5 / M).toFixed(6)};
  vec4 a=textureLod(bladeA,uv,0.);
  // each blade has a rank: the last ones that are drawn are short, so none pops up. Bare land works the same way, blade by blade
  float keep=smoothstep(0.,.14,(bladeShare-blade.z)/bladeShare)*bladeUp*smoothstep(0.,.10,a.a*1.12-chance.x-.01);
  if(keep<.02){gl_Position=vec4(2.,2.,2.,1.);vTint=vec3(0.);vShade=0.;return;}
  vec4 b=textureLod(bladeB,uv,0.);
  float t=position.y,h=a.b*blade.w*keep,lean=chance.y*b.a+${wind.toFixed(3)}*sin(bladeTime*1.9+xz.x*1.3+xz.y*.9);
  vec2 dir=normalize(chance.zw+a.rg+.0001);
  vec3 root=vec3(xz.x,b.r${fault === 'float' ? '+3.' : ''},xz.y),side=normalize(cross(bladeEye,vec3(dir.x*lean*t,1.,dir.y*lean*t)));
  vec3 p=root+vec3(dir.x*h*lean*t*t*.85,h*t*(1.-lean*.40*t),dir.y*h*lean*t*t*.85)+side*(position.x*bladeHalf*mix(.75,1.25,chance.x)*mix(1.,mix(.55,.80,bladeCalm),t*t));
  gl_Position=bladeView*vec4(p+bladeEye*${(square * 0.02).toFixed(3)},1.); // a finger towards the eye, or the ground's mesh cuts through on slopes
  vec2 foot=(bladeView*vec4(root,1.)).xy*.5+.5;
  // the ground's own colour, a little apart from blade to blade; tussocks that stand higher towards the sun shade what lies behind them
  float tone=mix(.74,1.26,mix(fract(blade.w*13.7),.5,bladeCalm*.92))*clamp(1.+b.g*mix(2.4,3.1,bladeCalm),.70,1.26);
  vTint=textureLod(bladeGround,foot,0.).rgb${fault === 'pink' ? '*vec3(1.5,.7,1.4)' : ''}*tone*mix(vec3(1.10,1.03,.80),vec3(.95,1.02,.98),smoothstep(.25,.75,b.b+.5*(chance.x-.5)*(1.-bladeCalm)));
  vShade=mix(mix(.68,1.,bladeCalm*.85),mix(1.42,1.12,bladeCalm*.85),t);
}`, fragmentShader: `flat varying vec3 vTint;varying float vShade;
void main(){gl_FragColor=vec4(vTint*clamp(vShade,.5,1.5),1.); // (clamped: on so thin a triangle a value shoots past its ends, and that sparkles)
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` })

  const n = Math.round(density * square * square), g = new THREE.InstancedBufferGeometry(), rnd = dice(seed), pos = [], blade = [], chance = []
  for (let i = 0; i < n; i++) {
    const w = rnd(), turn = rnd() * 6.283, b = [rnd() * square, rnd() * square, i / n, 0.62 + 0.63 * w], c = [rnd(), 0.35 + 0.7 * rnd(), Math.cos(turn) * 0.62, Math.sin(turn) * 0.62]
    for (const [x, y] of [[-1, 0], [1, 0], [0, 1]]) { pos.push(x, y, 0); blade.push(...b); chance.push(...c) }
  }
  const plots = new THREE.InstancedBufferAttribute(new Float32Array(W * W * 2), 2); plots.setUsage(THREE.DynamicDrawUsage)
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('blade', new THREE.Float32BufferAttribute(blade, 4)); g.setAttribute('chance', new THREE.Float32BufferAttribute(chance, 4)); g.setAttribute('plot', plots)
  const mesh = new THREE.Mesh(g, material); mesh.frustumCulled = false; mesh.renderOrder = -1; mesh.name = 'meadow' // before the ground: what the blades hide is then never shaded
  const small = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }), stats = { blades: 0, squares: 0, of: W * W }, size = new THREE.Vector2(); let amount = 1, on = true

  /** The ground alone, small. Leaves the renderer as it was. The shadows are those of the last picture */
  function drawGround(scene, camera) {
    const map = renderer.shadowMap, was = [renderer.getRenderTarget(), renderer.autoClear, map.autoUpdate, map.needsUpdate, camera.layers.mask]
    scene.traverse((o) => { if (o.isLight) o.layers.enable(layer) }); uni.bladeUp.value = 0
    if (fault !== 'selfread') uni.bladeGround.value = null // a picture must not be read while it is drawn: the browser then refuses to draw, and all timings look wonderful
    try { renderer.autoClear = true; map.autoUpdate = map.needsUpdate = false; camera.layers.set(layer); renderer.setRenderTarget(small); renderer.render(scene, camera) } finally {
      renderer.setRenderTarget(was[0]); renderer.autoClear = was[1]; map.autoUpdate = was[2]; map.needsUpdate = was[3]; camera.layers.mask = was[4]; uni.bladeGround.value = small.texture
    }
  }
  /** target: the picture the scene is drawn into, if that is not the screen */
  function update(scene, camera, seconds = 0, target = null) {
    if (!camera.isOrthographicCamera) throw new Error('grass-webgl.js is for an OrthographicCamera. With perspective every blade needs its own distance: see grass.js')
    camera.updateMatrixWorld()
    const span = (camera.top - camera.bottom) / camera.zoom, up = on ? 1 - clamp((span - fade[0]) / (fade[1] - fade[0])) : 0
    mesh.visible = up > 0; uni.bladeUp.value = 0; stats.blades = stats.squares = 0
    if (!up) return stats
    if (target) size.set(target.width, target.height); else renderer.getDrawingBufferSize(size)
    const w = Math.max(1, Math.ceil(size.x * under)), h = Math.max(1, Math.ceil(size.y * under)); if (small.width !== w || small.height !== h) small.setSize(w, h)
    uni.bladeFrame.value.copy(size); drawGround(scene, camera)
    // never finer than two points at the foot, or it sparkles; from afar the blades are calmer and there are more of them
    const point = span / size.y, calm = clamp((point - width * 0.6) / (width * 1.5)), part = amount * lerp(near, far, calm * calm), share = Math.min(1, part * Math.min(1, (width / Math.max(width, point * 0.95))))
    Object.assign(uni.bladeUp, { value: up }); uni.bladeShare.value = share; uni.bladeHalf.value = Math.max(width, point * 0.95) * part ** -0.5; uni.bladeCalm.value = calm; uni.bladeTime.value = seconds
    uni.bladeView.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); uni.bladeEye.value.setFromMatrixColumn(camera.matrixWorld, 2)
    // which squares are in the picture; the nearest first
    const e = camera.matrixWorldInverse.elements, now = [...e, span, camera.right / camera.zoom, camera.left / camera.zoom].map((v) => v.toFixed(3)).join()
    if (now !== key) {
      const f = square / 2, more = fault === 'edges' ? -square * 2 : tall[1], ra = f * (Math.abs(e[0]) + Math.abs(e[8])) + more, rb = f * (Math.abs(e[1]) + Math.abs(e[9])) + more, z = camera.zoom, list = []
      for (let v = 0, k = 0; v < W; v++) for (let u = 0; u < W; u++, k++) {
        if (!grown[k]) continue
        if (fault === 'topless' && (u * square - half) * e[1] + (v * square - half) * e[9] + e[13] > 2) continue
        const x = u * square - half, y = v * square - half, a = (x + f) * e[0] + (y + f) * e[8] + e[12], b = (x + f) * e[1] + (y + f) * e[9] + e[13], b0 = b + Math.min(low[k] * e[5], top[k] * e[5]), b1 = b + Math.max(low[k] * e[5], top[k] * e[5])
        // (a slanted camera sees height as up in the picture: e[5]; e[4] is 0 while the horizon is level)
        if (a > camera.right / z + ra || a < camera.left / z - ra || b0 > camera.top / z + rb || b1 < camera.bottom / z - rb) continue
        list.push([b, x, y])
      }
      list.sort((p, q) => p[0] - q[0]).forEach(([, x, y], i) => { plots.array[i * 2] = x; plots.array[i * 2 + 1] = y })
      g.instanceCount = list.length; plots.needsUpdate = true; key = now
    }
    g.setDrawRange(0, Math.round(n * share) * 3); stats.squares = g.instanceCount; stats.blades = g.instanceCount * Math.round(n * share); mesh.visible = g.instanceCount > 0
    return stats
  }
  bake()
  return {
    mesh, stats, update, heightAt, layer,
    /** Heights or cover changed there, in points of the cover. Without a square: everywhere */
    changed: bake,
    /** Feet, wheels, a camp: the grass lies down within r. amount 0 lets it rise again */
    press(x, z, r, amount = 1) { if (fault === 'nopress') return; const gap = side / (M - 1), i = (v, d) => Math.round((v + half + d) / gap), R = fault === 'bigfeet' ? r * 6 : r, a = [i(x, -R), i(z, -R), i(x, R), i(z, R)]; for (let v = Math.max(0, a[1]); v <= Math.min(M - 1, a[3]); v++) for (let u = Math.max(0, a[0]); u <= Math.min(M - 1, a[2]); u++) if (Math.hypot(u * gap - half - x, v * gap - half - z) <= R) pressed[v * M + u] = amount; bake(...a) },
    /** amount: 1 to 0.3 of the blades, the others grow wider; on: false draws the ground alone, as it was */
    set(o) { if (o.amount !== undefined) amount = o.amount; if (o.on !== undefined) on = o.on },
    dispose() { if (fault === 'stuck') uni.bladeUp.value = 1; else { m.onBeforeCompile = was; m.customProgramCacheKey = wasKey; m.needsUpdate = true } ground.onAfterRender = wasAfter; ground.layers.disable(layer); delete ground.userData.meadow; g.dispose(); material.dispose(); small.dispose(); A.dispose(); B.dispose(); mesh.removeFromParent() },
  }
}
