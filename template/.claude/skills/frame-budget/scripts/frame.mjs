#!/usr/bin/env node
// What costs the time in a picture of a three.js game? Finds the parts by itself, times each on the real graphics card, and holds the game to a budget.
//
//   node frame.mjs [GAMEFOLDER]            the parts of the game, the dearest first
//   node frame.mjs GAMEFOLDER --check      fails when the picture or a part is over its budget (frame.json, or 16.7 ms)
//   node frame.mjs GAMEFOLDER --prove      proves that --check can fail: an impossible budget and a clock that sees nothing
//
//   --card slow        the second, small graphics chip that many Windows PCs have. Do not judge a game only on a fast card
//   --url URL          a page that is served already, instead of the folder       --page demos/one/index.html   --query "a=1&b=2"
//   --start "js"       run this first, for example a click on Start               --ready "js"   wait until this is true (--wait 90 seconds at most)
//   --view NAME        only this view of frame.json                               --size 1920x1080   --seconds 0.35 for each part
//   --go               let the game's clock go on while timing: the numbers are less steady, but moving things and their shadows count
//   --json FILE        the numbers as a file                                      --headed   --args="--flag --flag"
//
// frame.json in the game folder is optional: { "page", "query", "start", "ready", "views": { "low": "js", "high": "js" },
//   "budget": { "picture": 16.7, "processor": 8, "parts": { "grass": 1.67 } } }
import { existsSync, readFileSync, writeFileSync, createReadStream, statSync } from 'node:fs'
import { createServer as http } from 'node:http'
import { createRequire } from 'node:module'
import { extname, join, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'

const text = { type: 'string' }, flag = { type: 'boolean' }
const { values: o, positionals } = parseArgs({ allowPositionals: true, options: { check: flag, prove: flag, go: flag, card: text, url: text, page: text, query: text, start: text, ready: text, view: text, size: text, seconds: text, json: text, wait: text, headed: flag, args: text, help: flag } })
const stop = (why, code = 2) => { console.error(why); process.exit(code) }
const here = import.meta.dirname, root = resolve(positionals[0] ?? '.')
if (o.help) stop(readFileSync(import.meta.filename, 'utf8').split('\nimport ')[0].split('\n').filter((l) => l.startsWith('//')).map((l) => l.slice(3)).join('\n'), 0)
if (!existsSync(root)) stop('No such folder: ' + root)
const file = join(root, 'frame.json'), set = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}
const [width, height] = (o.size ?? '1920x1080').split('x').map(Number), seconds = +(o.seconds ?? 0.35)
const budget = { picture: 16.7, ...set.budget }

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
  const result = await page.evaluate(measure, { views: Object.fromEntries(Object.entries(set.views ?? { '': '' }).filter(([k]) => !o.view || k === o.view)), seconds, blind, go: !!o.go })
  return { ...result, errors, size: width + 'x' + height }
}
let blind = false, failed = null
const stopLater = (why) => { throw Object.assign(new Error(why), { plain: true }) }

// In the page
async function measure({ views, seconds, blind, go }) {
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
    const view = (out.views[name || 'as it starts'] = { picture: whole.bare + whole.cost, processor: whole.cpuBare + whole.cpu, scene: whole.cost, rest: whole.bare, noise: whole.noise, by: whole.by, masked: whole.by === 'wall' && whole.cpuBare + whole.cpu > 0.7 * (whole.bare + whole.cost), restMasked: whole.masked, triangles: all.reduce((n, q) => n + triangles(q), 0), parts: rows })
    // How far off can such a number be? What does nothing at all seem to cost?
    const nothing = []
    for (let i = 0; i < 4; i++) { const n = await costOf(base); nothing.push(Math.abs(n.cost) + n.noise) }
    const floor = (view.floor = Math.max(...nothing))
    // Lights are not hidden: three would build every program again. Their shadow pictures are left as they are instead
    const suns = []
    for (const s of scenes) s.traverse((q) => { if (q.shadow?.camera && (q.castShadow || !q.isLight)) suns.push(q.shadow) })
    F.shadows = 0; for (let i = 0; i < 8; i++) F.turn(step); view.shadows = F.shadows / 8; view.suns = suns.length
    if (suns.length && (gl ? renderer.shadowMap.enabled : view.shadows)) { const auto = suns.map((s) => s.autoUpdate); rows.push({ name: '(drawing the shadow pictures)', ...(await costOf({ ...base, show: (on) => suns.forEach((s, i) => { s.autoUpdate = on && auto[i]; if (!on) s.needsUpdate = false }) })) }); suns.forEach((s, i) => (s.autoUpdate = auto[i])) }
    const list = [...parts].map(([n, q]) => ({ n, q, t: q.reduce((a, p) => a + triangles(p), 0) })).sort((a, b) => b.t - a.t), few = list.splice(28)
    if (few.length) list.push({ n: `(${few.length} smaller parts together)`, q: few.flatMap((f) => f.q), t: few.reduce((a, f) => a + f.t, 0) })
    for (const { n, q, t } of list) rows.push({ name: n + (q.length > 1 && !n.startsWith('(') ? ' x' + q.length : ''), triangles: t, ...(await costOf({ ...base, show: hide(q) })) })
    // Pixels or shapes? A quarter of the pixels tells
    if (!blind) { const ratio = renderer.getPixelRatio(); renderer.setPixelRatio(ratio / 2); F.turn(step); F.turn(step); const less = await costOf({ ...base, seconds }); renderer.setPixelRatio(ratio); F.turn(step); view.quarter = less.bare; F.turn(step) }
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
    console.log(`\n${name}: ${short(v.picture)} ms of the card for a picture, ${short(v.processor)} ms of the processor (the game's own turn and the orders to draw; ${v.triangles.toLocaleString('en')} triangles)`)
    if (v.masked) console.log('  The card has no clock that can be trusted, and here the processor is the slower one. The card needs LESS than these numbers say, and a part may cost more than it seems.')
    console.log('  card ms   of the picture   processor ms   triangles')
    const row = (n, c) => console.log('  ' + short(c.cost).padStart(7) + (Math.round((100 * c.cost) / v.picture) + ' %').padStart(17) + short(c.cpu ?? 0).padStart(15) + (c.triangles === undefined ? '' : c.triangles.toLocaleString('en')).padStart(12) + '   ' + n)
    const clear = v.parts.filter((p) => p.cost > p.noise), rest = v.parts.filter((p) => p.cost <= p.noise)
    for (const p of clear) row(p.name, p)
    if (rest.length) console.log(`  ${rest.length} more parts are too small to tell apart from nothing (under ${short(v.floor)} ms each)`)
    row(`(${v.restMasked ? 'at most: ' : ''}all that is left without the scene: sky, glow, sharpening, copying)`, { cost: v.rest, cpu: 0, noise: 0 })
    if (v.quarter) { const pixels = Math.min(1, Math.max(0, ((v.picture - v.quarter) / v.picture) * (4 / 3))); console.log(`  With a quarter of the pixels: ${short(v.quarter)} ms. So about ${Math.round(pixels * 100)} % goes with the pixels (size, layers, light), the rest with shapes and fixed work.`) }
    if (v.suns && !v.shadows && r.kind === 'WebGPU') console.log('  No shadow picture was drawn while timing, as nothing moved. With --go they count.')
    const busy = [...v.parts].sort((a, b) => b.cpu - a.cpu).filter((p) => p.cpu > Math.max(0.15, 0.04 * v.processor)).slice(0, 6)
    if (busy.length) console.log('  Dearest for the processor: ' + busy.map((p) => `${p.name} ${short(p.cpu)}`).join(', ') + ' ms')
    console.log('  Parts hide each other, so they need not add up. Next: ' + (v.masked || v.processor > v.picture ? 'the processor is the slower one. Fewer or merged objects, less to update.' : 'the dearest part. Halve it, look, and measure again.'))
  }
  if (r.errors.length) console.log('\nThe page reported errors: ' + r.errors.slice(0, 3).join(' | '))
}
function judge(r, b = budget) {
  const late = []
  for (const [name, v] of Object.entries(r.views)) {
    if (!(v.scene > Math.max(0.01, v.noise))) late.push(`${name}: the clock sees nothing. The whole scene cannot cost ${short(v.scene)} ms`)
    if (v.picture > b.picture) late.push(`${name}: a picture takes ${short(v.picture)} ms of the card, budget ${b.picture}`)
    if (b.processor && v.processor > b.processor) late.push(`${name}: a picture takes ${short(v.processor)} ms of the processor, budget ${b.processor}`)
    for (const [part, ms] of Object.entries(b.parts ?? {})) {
      const got = v.parts.filter((p) => p.name.includes(part))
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
  if (o.check || o.prove) {
    const late = judge(r)
    console.log(late.length ? '\nOVER THE BUDGET\n  ' + late.join('\n  ') : `\nWithin the budget: ${JSON.stringify(budget)}`)
    if (o.check && late.length) failed = 1
  }
  if (o.prove) {
    const tight = judge(r, { ...budget, picture: 1e-4 }).length > 0
    console.log((tight ? 'ok    ' : 'MISS  ') + 'an impossible budget is noticed')
    await browser.close(); blind = true
    const none = judge(await look()).some((l) => l.includes('sees nothing'))
    console.log((none ? 'ok    ' : 'MISS  ') + 'a clock that sees nothing is noticed')
    if (!tight || !none) failed = 1
  }
} catch (e) { console.error(e.plain ? e.message : e.stack); failed = 2 } finally { await close() }
process.exit(failed ?? 0)
