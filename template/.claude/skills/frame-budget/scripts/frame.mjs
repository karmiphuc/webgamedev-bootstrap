#!/usr/bin/env node
// What costs the time in a picture of a three.js game? Finds the parts by itself, times each on the real graphics card, and holds the game to a budget.
//
//   node frame.mjs [GAMEFOLDER]            the parts of the game, the dearest first
//   node frame.mjs GAMEFOLDER --check      fails when the picture or a part is over its budget (frame.json, or 16.7 ms)
//   node frame.mjs GAMEFOLDER --prove      proves that --check can fail: for the picture, the processor, a part, and a clock that sees nothing
//
//   --card slow        the second, small graphics chip that many Windows PCs have. Do not judge a game only on a fast card
//   --url URL          a page that is served already, instead of the folder       --page demos/one/index.html   --query "a=1&b=2"
//   --start "js"       run this first, for example a click on Start               --ready "js"   wait until this is true (--wait 90 seconds at most)
//   --view NAME        only this view of frame.json                               --size 1920x1080   --seconds 0.35 for each part
//   --go               let the game's clock go on while timing: the numbers are less steady, but moving things and their shadows count
//   --software         judge even when no graphics card is there. Only for tests of this tool: such times mean nothing
//   --limit 600        seconds until the measuring is given up
//   --json FILE        the numbers as a file                                      --headed   --args="--flag --flag"
//
// frame.json in the game folder is optional: { "page", "query", "start", "ready", "views": { "low": "js", "high": "js" },
//   "budget": { "picture": 16.7, "processor": 8, "parts": { "grass": 1.67 } } }
//   A part is found by its whole name, or else by a piece of it. Numbers at the end of a name are left out: tree_1 and tree_2 are "tree"
import { existsSync, readFileSync, writeFileSync, createReadStream, statSync } from 'node:fs'
import { createServer as http } from 'node:http'
import { createRequire } from 'node:module'
import { extname, join, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'

const text = { type: 'string' }, flag = { type: 'boolean' }
const { values: o, positionals } = parseArgs({ allowPositionals: true, options: { check: flag, prove: flag, go: flag, card: text, url: text, page: text, query: text, start: text, ready: text, view: text, size: text, seconds: text, json: text, wait: text, limit: text, software: flag, headed: flag, args: text, help: flag } })
const stop = (why, code = 2) => { console.error(why); process.exit(code) }
const here = import.meta.dirname, root = resolve(positionals[0] ?? '.')
if (o.help) stop(readFileSync(import.meta.filename, 'utf8').split('\nimport ')[0].split('\n').filter((l) => l.startsWith('//')).map((l) => l.slice(3)).join('\n'), 0)
if (!existsSync(root)) stop('No such folder: ' + root)
const file = join(root, 'frame.json'), set = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}
const [width, height] = (o.size ?? '1920x1080').split('x').map(Number), seconds = +(o.seconds ?? 0.35)
const budget = { picture: 16.7, ...set.budget }
const every = set.views && Object.keys(set.views).length ? set.views : { '': '' }, views = Object.fromEntries(Object.entries(every).filter(([k]) => !o.view || k === o.view))
if (!Object.keys(views).length) stop(`frame.json has no view called "${o.view}". It has: ${Object.keys(every).join(', ') || 'none'}`)

// The game's own copies of Playwright and Vite
const need = createRequire(join(root, 'package.json')), find = (n, from = need) => { try { return from.resolve(n) } catch { return null } }
const play = [root, process.cwd(), here].flatMap((d) => ['playwright-core', 'playwright', '@playwright/test'].map((n) => find(n, createRequire(join(d, 'package.json'))))).find(Boolean)
if (!play) stop('No Playwright in the game or in this folder. Run it from any folder that has it: npm i playwright-core')
const { chromium } = need(play)

// One program at a time on the graphics card: two at once can bring down the driver, and no time is worth anything. The lock is that of repeatable-game-tests
const gate = [join(root, 'tools/proof/gate.mjs'), join(here, '../../repeatable-game-tests/proof/gate.mjs'), join(here, '../../../../../extras/repeatable-game-tests/proof/gate.mjs')].find(existsSync)
const leave = gate ? await (await import(pathToFileURL(gate).href)).screen() : (console.log('No lock for the graphics card found (repeatable-game-tests). Make sure that nothing else draws now.'), () => {})

let server, base = o.url, browser
const close = async () => { await Promise.race([browser?.close(), new Promise((r) => setTimeout(r, 5000))]); await server?.close?.(); leave?.() }
async function serve() {
  const vite = find('vite')
  if (vite) {
    const { createServer } = await import(pathToFileURL(vite).href)
    server = await createServer({ root, server: { host: '127.0.0.1', port: 0, watch: null, hmr: false }, logLevel: 'error' })
    await server.listen()
    return server.resolvedUrls.local[0]
  }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml' }
  const s = http((q, r) => {
    let f = resolve(root, '.' + decodeURIComponent(new URL(q.url, 'http://x').pathname))
    if (f !== root && !f.startsWith(root + sep)) return r.writeHead(403).end()
    if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html')
    if (!existsSync(f)) return r.writeHead(404).end()
    r.writeHead(200, { 'content-type': types[extname(f)] ?? 'application/octet-stream' }); createReadStream(f).pipe(r)
  })
  await new Promise((r) => s.listen(0, '127.0.0.1', r))
  server = { close: () => s.close() }
  return `http://127.0.0.1:${s.address().port}/`
}

const short = (v) => (Math.abs(v) < 0.005 ? '0.00' : v.toFixed(2)), over = []
async function look() {
  base ??= new URL(o.page ?? set.page ?? '', await serve()).href
  const slow = o.card === 'slow' ? ['--force_low_power_gpu', '--force-low-power-gpu', '--enable-unsafe-webgpu', '--ignore-gpu-blocklist'] : ['--force_high_performance_gpu', '--force-high-performance-gpu']
  const own = process.env.PLAYWRIGHT_CHROMIUM_PATH
  const how = { headless: !o.headed, args: ['--enable-webgpu-developer-features', ...slow, ...(o.args ?? '').split(' ').filter(Boolean)] }
  // Chrome as people have it, or else the browser that came with Playwright
  browser = await (own ? chromium.launch({ ...how, executablePath: own }) : chromium.launch({ ...how, channel: process.env.BROWSER || 'chrome' }).catch((e) => chromium.launch(how).catch(() => { throw e })))
  const page = await browser.newPage({ viewport: { width, height } }), errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.addInitScript({ path: join(here, 'attach.js') })
  await page.addInitScript(`window.__budget = (() => { ${readFileSync(join(here, 'budget.js'), 'utf8').replaceAll('export async function', 'async function')}; return { costOf, fitTo } })()`)
  const query = [set.query, o.query].filter(Boolean).join('&')
  await page.goto(base + (query ? (base.includes('?') ? '&' : '?') + query : ''))
  const ready = o.ready ?? set.ready, start = o.start ?? set.start
  const wait = +(o.wait ?? 90), until = (js, why) => page.waitForFunction(js, null, { timeout: wait * 1000, polling: 200 }).catch(() => stopLater(why))
  if (start) { await page.waitForTimeout(1500); await page.evaluate(start) }
  await until('window.__frame.renderer', `No three.js scene was drawn within ${wait} seconds. ` + (errors[0] ? 'The page says: ' + errors[0] : 'Is there a button to press first? Then give --start "document.querySelector(...).click()". Does it load for longer? --wait 240. Does it draw with an engine of its own? Then this tool cannot see its parts'))
  if (ready) await until(ready, 'This never became true: ' + ready)
  await page.waitForTimeout(1500)
  // A page that never comes back must not keep the lock for ever
  const limit = +(o.limit ?? 600), late = new Promise((_, no) => setTimeout(() => no(Object.assign(new Error(`Given up after ${limit} seconds of measuring. A very slow picture? Then --seconds 0.1, a smaller --size or --limit ${limit * 3}`), { plain: true })), limit * 1000).unref())
  const result = await Promise.race([page.evaluate(measure, { views, seconds, blind, go: !!o.go, names: Object.keys(budget.parts ?? {}) }), late])
  return { ...result, errors, size: width + 'x' + height }
}
let blind = false, failed = null
const stopLater = (why) => { throw Object.assign(new Error(why), { plain: true }) }

// In the page
async function measure({ views, seconds, blind, go, names }) {
  const F = window.__frame, { costOf } = window.__budget, out = { views: {} }
  await F.hold()
  // Does the game draw when its clock stands still? If not, let it go on
  let step = go ? 1000 / 60 : 0, had = F.drawn
  for (let i = 0; i < 3; i++) F.turn(step)
  if (F.drawn === had) { step = 1000 / 60; for (let i = 0; i < 3; i++) F.turn(step); if (F.drawn === had) throw new Error('The game does not draw from requestAnimationFrame, so its pictures cannot be asked for one by one') }
  const renderer = F.renderer, gl = renderer.isWebGLRenderer && renderer.getContext()
  const info = gl ? { description: gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER) } : (renderer.backend.device?.adapterInfo ?? {})
  out.card = [info.vendor, info.architecture, info.description].filter(Boolean).join(' ')
  out.kind = gl ? 'WebGL' : 'WebGPU'
  out.clock = step ? 'goes on while timing' : 'stands still'
  const draw = blind ? () => {} : () => F.turn(step), hide = (list) => (on) => { for (const p of list) on ? F.hidden.delete(p) : F.hidden.add(p) }
  const triangles = (top) => { let n = 0; (function walk(q) { if (!q.visible) return; const g = q.geometry; if (g && (q.isMesh || q.isSprite)) { const c = g.index?.count ?? g.attributes?.position?.count ?? 0; n += (Math.min(c, g.drawRange?.count ?? Infinity) / 3) * (q.isInstancedMesh ? q.count : Number.isFinite(g.instanceCount) ? g.instanceCount : 1) } q.children.forEach(walk) })(top); return Math.round(n) }
  const label = (q) => { if (q.name) return q.name.replace(/[-_ .]*\d+$/, '') || q.name; const m = Array.isArray(q.material) ? q.material[0] : q.material; const named = m?.name || q.children.find((c) => c.name)?.name; return (q.type || q.constructor.name) + (named ? ' ' + named : q.children.length ? ' of ' + q.children.length : m ? ' ' + (q.geometry?.name || q.geometry?.type || '') : '') }
  const lights = (q) => q.isLight || q.isCamera || (q.type === 'Object3D' && !q.children.length)
  for (const [name, js] of Object.entries(views)) {
    if (js) await (0, eval)(`(async () => { ${js} })()`)
    for (const s of F.scenes) s.__drawn = 0
    for (let i = 0; i < 4; i++) F.turn(step)
    const scenes = F.scenes.filter((s) => s.__drawn), parts = new Map(), size = scenes.map(triangles), main = size.findIndex((t) => t > 0.95 * size.reduce((a, b) => a + b, 0))
    const open = (q, path) => { for (const c of q.children) if (!lights(c) && c.visible) { const n = path + label(c); parts.has(n) ? parts.get(n).push(c) : parts.set(n, [c]) } }
    scenes.forEach((s, i) => open(s, scenes.length > 1 && i !== main ? `scene ${s.name || i + 1} / ` : ''))
    // One big box round everything says nothing: open it
    for (let i = 0; i < 3 && parts.size && parts.size < 4; i++) for (const [n, list] of [...parts]) if (list.length === 1 && list[0].children.filter((c) => c.visible && !lights(c)).length > 1) { parts.delete(n); open(list[0], n + ' / ') }
    const all = [...parts.values()].flat(), rows = [], base = { renderer, draw, seconds }
    const whole = await costOf({ ...base, show: hide(all), seconds: seconds * 3 })
    const view = (out.views[name || 'as it starts'] = { picture: whole.bare + whole.cost, orders: whole.cpuAll, scene: whole.cost, rest: whole.bare, noise: whole.noise, by: whole.by, masked: whole.by === 'wall' && whole.cpuAll > 0.7 * (whole.bare + whole.cost), restMasked: whole.masked, triangles: all.reduce((n, q) => n + triangles(q), 0), parts: rows })
    // How far off can such a number be? What does nothing at all seem to cost?
    const nothing = [], idle = []
    for (let i = 0; i < 4; i++) { const n = await costOf(base); nothing.push(Math.abs(n.cost) + n.noise); idle.push(Math.abs(n.cpu)) }
    const floor = (view.floor = Math.max(...nothing))
    view.cpuFloor = 2 * Math.max(...idle)
    // Lights are not hidden: three would build every program again. Their shadow pictures are left as they are instead
    const suns = []
    for (const s of scenes) s.traverse((q) => { if (q.shadow?.camera && (q.castShadow || !q.isLight)) suns.push(q.shadow) })
    F.shadows = 0; for (let i = 0; i < 8; i++) F.turn(step); view.shadows = F.shadows / 8; view.suns = suns.length
    if (suns.length && (gl ? renderer.shadowMap.enabled : view.shadows)) { const auto = suns.map((s) => s.autoUpdate); rows.push({ name: '(drawing the shadow pictures)', ...(await costOf({ ...base, show: (on) => suns.forEach((s, i) => { s.autoUpdate = on && auto[i]; if (!on) s.needsUpdate = false }) })) }); suns.forEach((s, i) => (s.autoUpdate = auto[i])) }
    const sum = (q) => q.reduce((a, p) => a + triangles(p), 0), wanted = (n) => names.includes(n) || names.some((w) => n.includes(w) && !parts.has(w))
    const time = async (n, q) => { const r = { name: n + (q.length > 1 && !n.startsWith('(') ? ' x' + q.length : ''), key: n, triangles: sum(q), ...(await costOf({ ...base, show: hide(q) })) }; rows.push(r); return r }
    // A part with a budget that lies deeper in the scene is timed as well
    for (const w of names) if (![...parts.keys()].some((n) => n.includes(w))) { const deep = []; for (const s of scenes) (function walk(q) { if (q !== s && !lights(q) && label(q).includes(w)) return deep.push(q); q.children.forEach(walk) })(s); if (deep.length) await time(w, deep) }
    const list = [...parts].map(([n, q]) => ({ n, q, t: sum(q) })).sort((a, b) => wanted(b.n) - wanted(a.n) || b.t - a.t), few = list.splice(Math.max(28, list.filter((l) => wanted(l.n)).length))
    for (const { n, q } of list) await time(n, q)
    // Few triangles can still be dear (water, a full screen of smoke). So the small ones are timed together, and halved as long as they cost something
    const small = [], open2 = async (some) => {
      if (!some.length) return
      if (some.length === 1) return time(some[0].n, some[0].q)
      const c = await costOf({ ...base, show: hide(some.flatMap((l) => l.q)) })
      if (c.cost <= Math.max(floor, c.noise, 0.02 * view.picture)) return small.push(...some)
      const half = some.length >> 1
      await open2(some.slice(0, half)); await open2(some.slice(half))
    }
    await open2(few)
    if (small.length) await time(`(${small.length} smaller parts together)`, small.flatMap((l) => l.q))
    // Pixels or shapes? A quarter of the pixels tells
    if (!blind) {
      const ratio = renderer.getPixelRatio(), size = () => { F.area = 0; F.turn(step); F.turn(step); return F.area }, before = size()
      renderer.setPixelRatio(ratio / 2)
      const after = size() // a game may draw into a picture of a size of its own: then this says nothing
      if (after < 0.4 * before) view.quarter = (await costOf({ ...base, seconds })).bare; else view.fixed = true
      renderer.setPixelRatio(ratio); size()
    }
    // The processor, with the game's clock running: with a clock that stands still, its rules would not run at all
    if (!blind) {
      const each = [], real = F.now, from = real()
      for (let i = 0; i < 180 && (i < 30 || real() - from < 6000); i++) { if (i % 3 === 0) await (gl ? gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)) : renderer.backend.device.queue.onSubmittedWorkDone()); const t = real(); F.turn(1000 / 60); each.push(real() - t) }
      const used = each.slice(6)
      view.processor = used.reduce((a, b) => a + b, 0) / used.length
      view.worst = [...used].sort((a, b) => a - b)[Math.floor(used.length * 0.95)]
    } else view.processor = view.worst = 0
    for (const r of rows) r.noise = Math.max(r.noise, floor)
    rows.sort((a, b) => b.cost - a.cost)
  }
  F.release()
  return out
}

function report(r) {
  console.log(`\n${r.card} | ${r.kind} | ${r.size} | the game's clock ${r.clock}`)
  if (/swiftshader|llvmpipe|basic render/i.test(r.card)) console.log('NO GRAPHICS CARD: this is drawn by the processor. The order of the parts may still be of use, the times are not.')
  if (o.card === 'slow' && /RTX|RX \d|Arc/i.test(r.card)) console.log('You asked for the slow card and got the fast one. This computer may have only one.')
  for (const [name, v] of Object.entries(r.views)) {
    console.log(`\n${name}: ${short(v.picture)} ms for a picture ${v.by === 'card' ? "by the card's own clock" : "by the clock on the wall, the processor's share included"}, ${v.triangles.toLocaleString('en')} triangles\n  The processor: ${short(v.processor)} ms a picture with the game's clock running (rules and orders to draw), ${short(v.worst)} ms in the long ones`)
    if (v.masked) console.log('  The processor is the slower one here. The card needs LESS than these numbers say, and a part may cost more than it seems.')
    console.log('       ms   of the picture   processor ms   triangles')
    const row = (n, c) => console.log('  ' + short(c.cost).padStart(7) + (Math.round((100 * c.cost) / v.picture) + ' %').padStart(17) + short(c.cpu ?? 0).padStart(15) + (c.triangles === undefined ? '' : c.triangles.toLocaleString('en')).padStart(12) + '   ' + n)
    const clear = v.parts.filter((p) => p.cost > p.noise), rest = v.parts.filter((p) => p.cost <= p.noise)
    for (const p of clear) row(p.name, p)
    if (rest.length) console.log(`  ${rest.length} more parts are too small to tell apart from nothing (under ${short(v.floor)} ms each)`)
    row(`(${v.restMasked ? 'at most: ' : ''}all that is left without the scene: sky, glow, sharpening, copying)`, { cost: v.rest, cpu: 0, noise: 0 })
    if (v.quarter) { const pixels = Math.min(1, Math.max(0, ((v.picture - v.quarter) / v.picture) * (4 / 3))); console.log(`  With a quarter of the pixels: ${short(v.quarter)} ms. So about ${Math.round(pixels * 100)} % goes with the pixels (size, layers, light), the rest with shapes and fixed work.`) }
    if (v.fixed) console.log('  Pixels or shapes? Cannot tell: the game keeps the size of its pictures, whatever size is asked for.')
    if (v.suns && !v.shadows && r.kind === 'WebGPU') console.log('  No shadow picture was drawn while timing, as nothing moved. With --go they count.')
    const busy = [...v.parts].sort((a, b) => b.cpu - a.cpu).filter((p) => p.cpu > Math.max(0.15, 0.04 * v.processor, v.cpuFloor)).slice(0, 6)
    if (busy.length) console.log('  Dearest for the processor: ' + busy.map((p) => `${p.name} ${short(p.cpu)}`).join(', ') + ' ms')
    console.log('  Parts hide each other, so they need not add up. Next: ' + (v.masked || v.processor > v.picture ? 'the processor is the slower one. Fewer or merged objects, less to update.' : 'the dearest part. Halve it, look, and measure again.'))
  }
  if (r.errors.length) console.log('\nThe page reported errors: ' + r.errors.slice(0, 3).join(' | '))
}
function judge(r, b = budget) {
  const late = []
  for (const [name, v] of Object.entries(r.views)) {
    if (!(v.scene > Math.max(0.01, v.noise))) late.push(`${name}: ${v.scene > 0.01 ? 'too unsteady to judge. Try --seconds 1, or without --go' : 'the clock sees nothing'}. The whole scene seems to cost ${short(v.scene)} ms, and that can be off by ${short(v.noise)}`)
    if (v.picture > b.picture) late.push(`${name}: a picture takes ${short(v.picture)} ms, budget ${b.picture}`)
    if (b.processor && v.processor > b.processor) late.push(`${name}: a picture takes ${short(v.processor)} ms of the processor, budget ${b.processor}`)
    for (const [part, ms] of Object.entries(b.parts ?? {})) {
      const same = v.parts.filter((p) => p.key === part), got = same.length ? same : v.parts.filter((p) => p.name.includes(part))
      if (!got.length) { if (!Object.values(r.views).some((w) => w.parts.some((p) => p.name.includes(part)))) late.push(`${name}: no part is called "${part}"`); continue }
      const sum = got.reduce((a, p) => a + p.cost, 0), off = Math.max(...got.map((p) => p.noise))
      if (sum - Math.min(off, ms * 0.15) > ms) late.push(`${name}: ${part} takes ${short(sum)} ms, budget ${ms}`)
    }
  }
  return [...new Set(late)]
}

try {
  const r = await look()
  report(r)
  if (o.json) writeFileSync(o.json, JSON.stringify(r, null, 1))
  const none = /swiftshader|llvmpipe|basic render/i.test(r.card) && !o.software
  if ((o.check || o.prove) && none) { console.log('\nNOT JUDGED: there is no graphics card here, so nothing is known about the speed of this game. Run it on a computer that has one.'); failed = 2 }
  else if (o.check || o.prove) {
    const late = judge(r)
    console.log(late.length ? '\nOVER THE BUDGET\n  ' + late.join('\n  ') : `\nWithin the budget: ${JSON.stringify(budget)}`)
    if (o.check && late.length) failed = 1
  }
  if (o.prove && !none) {
    const dear = Object.values(r.views)[0].parts[0], free = { picture: Infinity }
    let tight = true
    for (const [what, b, say] of [['picture', { picture: 1e-4 }, 'a picture takes'], ['processor', { ...free, processor: 1e-4 }, 'of the processor'], ['part', { ...free, parts: { [dear?.key ?? dear?.name]: 1e-6 } }, 'takes']]) {
      const seen = judge(r, b).some((l) => l.includes(say)); tight &&= seen
      console.log((seen ? 'ok    ' : 'MISS  ') + `an impossible budget for the ${what} is noticed`)
    }
    await browser.close(); blind = true
    const saw = judge(await look()).some((l) => l.includes('sees nothing'))
    console.log((saw ? 'ok    ' : 'MISS  ') + 'a clock that sees nothing is noticed')
    if (!tight || !saw) failed = 1
  }
} catch (e) { console.error(e.plain ? e.message : e.stack); failed = 2 } finally { await close() }
process.exit(failed ?? 0)
