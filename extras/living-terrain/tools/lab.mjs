#!/usr/bin/env node
// The lab. Everything that opens a browser waits for its turn at the screen (the same lock as repeatable-game-tests).
//   node tools/lab.mjs serve              look at it yourself: http://localhost:8123
//   node tools/lab.mjs shots [mood]       four pictures, counted and measured against example/expected.json
//   node tools/lab.mjs accept             the pictures of the last `shots` become what is expected (look at them first)
//   node tools/lab.mjs prove              plants faults and says which check found each. Do this before you trust a check
//   node tools/lab.mjs pan [mood] [times] 20 seconds of moving and zooming in a window that shows. Leave the computer alone meanwhile
//   node tools/lab.mjs sparkle            how much more the grass flickers than the same picture with four times the points
//   node tools/lab.mjs clip [mood]        a film of 10 s, drawn picture by picture (says nothing about speed). Needs ffmpeg
//   node tools/lab.mjs webgl              the grass for WebGLRenderer (src/grass-webgl.js): draws, judges, and plants ten faults. No scans needed
// Also: aa=traa  w=1920  h=1080  chrome=PATH  cpu (no graphics card: slow, for trying whether it runs at all)
import { spawn, spawnSync } from 'node:child_process'
import { createReadStream, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, normalize, sep } from 'node:path'
import { screen } from '../../repeatable-game-tests/proof/gate.mjs'
import { compareCounts, comparePictures, flicker, measure } from './measure.mjs'

const ROOT = join(import.meta.dirname, '..'), OUT = join(ROOT, 'out'), EXPECTED = join(ROOT, 'example/expected.json'), WIN = process.platform === 'win32'
const args = process.argv.slice(2), opt = Object.fromEntries(args.filter((a) => a.includes('=')).map((a) => a.split(/=(.*)/s))), [what, ...rest] = args.filter((a) => !a.includes('=') && a !== 'cpu'), cpu = args.includes('cpu')
const MOOD = ['noon', 'golden', 'monsoon', 'night'], mood = rest.find((r) => MOOD.includes(r)) ?? 'noon'
const chrome = opt.chrome ?? process.env.CHROME_PATH ?? (WIN ? ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe'] : ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium']).find((p) => existsSync(p))
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.jpg': 'image/jpeg' }
mkdirSync(join(OUT, 'clip'), { recursive: true })

function serve(port, on = {}) {
  const s = createServer((ask, res) => {
    const u = new URL(ask.url, 'http://x')
    if (ask.method === 'POST') {
      const b = []; ask.on('data', (d) => b.push(d)); ask.on('end', () => {
        const body = Buffer.concat(b)
        if (u.pathname === '/shot') writeFileSync(join(OUT, u.searchParams.get('name').replace(/[^\w/-]/g, '') + '.jpg'), body)
        else on[u.pathname.slice(1)]?.(body.toString())
        res.end()
      }); return
    }
    let path; try { path = normalize(join(ROOT, decodeURIComponent(u.pathname === '/' ? '/example/index.html' : u.pathname))) } catch { path = '' }
    if (!path.startsWith(ROOT + sep) || !existsSync(path) || statSync(path).isDirectory()) { res.writeHead(404); return res.end() }
    res.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream', 'cache-control': 'no-store' }); createReadStream(path).pipe(res)
  })
  return new Promise((ok, no) => { s.on('error', no); s.listen(port, '127.0.0.1', () => ok(s)) })
}
/** One visit of the test page. Gives back what it said; throws if it complained, crashed or never finished. */
async function visit(query, { window = false, minutes = 3, page = '' } = {}) {
  if (!chrome) throw new Error('No Chrome found. Name it: chrome=PATH')
  const leave = await screen(), said = [], bad = []; let child, server, stop
  try {
    const end = new Promise((ok, no) => { stop = { ok, no } }); end.catch(() => {})
    server = await serve(0, { log: (t) => { if (/^(ERROR|WARN)/.test(t)) { bad.push(t); console.error(t); if (/^ERROR/.test(t)) stop.no(new Error('The page failed: ' + t.slice(0, 300))) } else try { said.push(JSON.parse(t)) } catch { said.push(t) } }, done: () => stop.ok() })
    const profile = join(OUT, 'chrome'), full = new URLSearchParams({ ...Object.fromEntries(['aa', 'w', 'h'].filter((k) => opt[k]).map((k) => [k, opt[k]])), ...query }), url = `http://localhost:${server.address().port}/${page}?${full}`
    const flags = ['--user-data-dir=' + profile, '--no-first-run', '--no-default-browser-check', '--enable-unsafe-webgpu', '--window-size=2560,1440', '--window-position=0,0', '--force-device-scale-factor=1', '--disable-features=CalculateNativeWinOcclusion', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding']
    if (cpu) flags.push('--use-webgpu-adapter=swiftshader', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'); else flags.push('--force-high-performance-gpu')
    child = spawn(chrome, [...flags, ...(window ? ['--start-fullscreen', '--app=' + url] : ['--headless=new', url])], { stdio: 'ignore', detached: !WIN })
    child.on('error', (e) => stop.no(e))
    const clock = setTimeout(() => stop.no(new Error(`The page did not finish in ${minutes} minutes. It said: ${JSON.stringify(said).slice(0, 400) || 'nothing'}`)), minutes * 60e3)
    try { await end } finally { clearTimeout(clock) }
    return { said, bad }
  } finally {
    if (child?.pid) { if (WIN) spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' }); else try { process.kill(-child.pid, 'SIGKILL') } catch {} }
    server?.close(); server?.closeAllConnections?.(); leave()
  }
}
const shotsOf = async (tag, extra = {}) => {
  const { said, bad } = await visit({ mode: 'shots', mood, tag, ...extra }, { minutes: cpu ? 20 : 3 }), shots = said.filter((s) => s.shot)
  return { shots, bad, pictures: Object.fromEntries(shots.map((s) => [s.shot, measure(join(OUT, `${tag}_${s.shot}.jpg`))])) }
}
const CAMS = ['slope', 'ridge', 'plots', 'close'], expected = () => { if (!existsSync(EXPECTED)) return null; return JSON.parse(readFileSync(EXPECTED, 'utf8'))[mood] ?? null }
/** Every complaint in words. An empty list means: looked, and found nothing. */
function judge({ shots, pictures, bad }) {
  const e = expected(), out = [...bad.map((b) => 'page: ' + b.slice(0, 160))]
  for (const c of CAMS) if (!shots.some((s) => s.shot === c)) out.push(`count: no picture of ${c}`)
  for (const s of shots) out.push(...compareCounts(s, e?.[s.shot]?.drawn))
  for (const [c, m] of Object.entries(pictures)) out.push(...comparePictures(c, m, e?.[c]?.picture))
  return out
}

const jobs = {
  async serve() { await serve(8123); console.log('http://localhost:8123   (stop with Ctrl+C)') },
  async shots() {
    const r = await shotsOf('shot_' + mood), faults = judge(r)
    writeFileSync(join(OUT, `last_${mood}.json`), JSON.stringify(Object.fromEntries(r.shots.map((s) => [s.shot, { drawn: s.drawn, picture: r.pictures[s.shot] }])), null, 1))
    for (const s of r.shots) console.log(s.shot.padEnd(6), `graphics ${s.gpu ?? '?'} ms (headless, so only roughly)`, JSON.stringify(s.drawn), `plants in view ${s.plantsInView}`, JSON.stringify(r.pictures[s.shot]))
    if (!expected()) console.log(`UNSURE  nothing is expected of "${mood}" yet: open the pictures in out/, then \`accept\``)
    for (const f of faults) console.log('FAIL  ' + f)
    console.log(faults.length ? '' : `Looked at ${r.shots.length} pictures: counts, brightness, colour, share of green and dark plants. NOT looked at: whether it is beautiful, movement, speed. Open out/shot_${mood}_*.jpg`)
    process.exitCode = faults.length ? 1 : expected() ? 0 : 3
  },
  accept() {
    const all = existsSync(EXPECTED) ? JSON.parse(readFileSync(EXPECTED, 'utf8')) : {}, last = join(OUT, `last_${mood}.json`)
    if (!existsSync(last)) throw new Error('Run `shots` first')
    all[mood] = JSON.parse(readFileSync(last, 'utf8')); writeFileSync(EXPECTED, JSON.stringify(all, null, 1) + '\n'); console.log(`Expected of "${mood}" from now on: ${EXPECTED}`)
  },
  async prove() {
    if (!expected()) throw new Error('Nothing is expected yet: `shots`, look, `accept`')
    // fault, and the check that has to notice it. Another check's cry is no proof: `nograss` must be seen in the picture, not only in the count
    const faults = { '': null, fewplants: /^plants /, nograss: /^(detail|green|colour|middle|bright) /, pink: /^colour /, sunk: /^(detail|green|colour|middle|bright) / }; let ok = true
    for (const [f, by] of Object.entries(faults)) {
      const found = judge(await shotsOf('prove_' + (f || 'clean'), f ? { fault: f } : {})), hit = by ? found.some((t) => by.test(t)) : !found.length
      ok &&= hit; console.log(`${hit ? 'ok  ' : 'MISS'}  ${f || 'no fault planted'}: ${found.length ? found[by ? Math.max(0, found.findIndex((t) => by.test(t))) : 0] : 'nothing found'}${found.length > 1 ? `   (and ${found.length - 1} more)` : ''}`)
    }
    console.log(ok ? 'Every planted fault was found, and nothing was found where none was planted.' : 'A check is blind or cries wolf: mend it before you trust it.'); process.exitCode = ok ? 0 : 1
  },
  async webgl() {
    let near = 0
    const see = async (fault) => { const { said, bad } = await visit({ mode: 'check', ...(fault && { fault }) }, { page: 'example/webgl.html', minutes: cpu ? 10 : 3 }), o = said.find((s) => s.shot), out = [], mean = (a) => a.reduce((x, y) => x + y) / 3
      for (const b of bad) out.push('page: ' + b.slice(0, 200))
      if (o.gl) out.push('page: WebGL error ' + o.gl)
      for (const c of [0, 1, 2]) if (Math.abs(o.grass[c] / o.bare[c] - 1) > 0.15) { out.push(`colour: the meadow (${o.grass.map(Math.round)}) is not the colour of its ground (${o.bare.map(Math.round)})`); break }
      { const [a, b] = o.part.map((p) => p.map((v) => v / mean(p))), d = Math.max(...a.map((v, i) => Math.abs(v - b[i]))); if (d > 0.08) out.push(`colour: the grass has another hue than the ground under it (${o.part.map((p) => p.map(Math.round)).join(' to ')}, ${d.toFixed(2)} apart)`); else if (!fault) near = d }
      if (o.middle[1] < o.middle[0] * 2) out.push(`detail: no blades to see in the middle (${o.middle.map((v) => v.toFixed(1)).join(' to ')})`)
      o.corners.forEach(([a, b], i) => { if (b < a * 2) out.push(`edge: no blades in the ${['bottom left', 'bottom right', 'top left', 'top right'][i]} corner (${a.toFixed(1)} to ${b.toFixed(1)})`) })
      if (o.road > 12) out.push(`road: grass over the road (differs by ${o.road.toFixed(0)})`)
      if (o.second > 1) out.push(`second: another camera sees something else than the ground (differs by ${o.second.toFixed(0)})`)
      if (o.gone > 1) out.push(`gone: after dispose() the ground is not what it was (differs by ${o.gone.toFixed(0)})`)
      if (o.press[0] < 2 || o.press[1] > 0.5 || o.press[2] > 0.5) out.push(`press: trodden grass changes the picture by ${o.press[0].toFixed(1)}, untrodden by ${o.press[1].toFixed(1)}, and risen again by ${o.press[2].toFixed(1)}`)
      if (o.yard > 12) out.push(`yard: grass on swept ground (differs by ${o.yard.toFixed(0)})`)
      return { o, out } }
    let ok = true
    for (const [f, by] of Object.entries({ '': null, selfread: /^page/, pink: /^colour/, float: /^road/, topless: /^edge: .* top/, edges: /^edge: .* bottom/, everywhere: /^yard/, nopress: /^press/, bigfeet: /^press/, pasted: /^second/, stuck: /^gone/ })) {
      const { o, out } = await see(f), hit = by ? out.some((t) => by.test(t)) : !out.length; ok &&= hit
      console.log(`${hit ? 'ok  ' : by ? 'MISS' : 'FAIL'}  ${f || 'no fault planted'}: ${out.join(' | ') || 'nothing found'}`)
      if (!f) console.log(`      hue ${near.toFixed(2)} apart from its ground (0.08 is too much). ${o.blades} blades in ${o.squares} of ${o.of} squares. With grass a picture took ${(o.time[1] / o.time[0]).toFixed(2)} times as long as the ground alone (${o.time.map((t) => t.toFixed(1)).join(' to ')} ms${cpu ? ', without a graphics card' : ''}). Open out/webgl.jpg and out/webgl_hill.jpg`)
    }
    process.exitCode = ok ? 0 : 1
  },
  async pan() {
    const times = +(rest.find((r) => /^\d+$/.test(r)) ?? 1)
    for (let i = 0; i < times; i++) { const { said } = await visit({ mode: 'pan', mood, tag: `${mood}-${i + 1}` }, { window: true }); console.log(JSON.stringify(said.find((s) => s.pan))) }
    console.log('Compare graphics times only between runs with the same limit on pictures a second: a card with nothing to do slows itself down.')
  },
  async sparkle() {
    await visit({ mode: 'flick', mood, tag: 'one' }); await visit({ mode: 'flick', mood, tag: 'four', w: 5120, h: 2880, aa: 'msaa' })
    for (const c of ['slope', 'close']) { const a = flicker(OUT, 'one', c), b = flicker(OUT, 'four', c); console.log(c.padEnd(6), `flicker ${a.toFixed(2)}, with four times the points ${b.toFixed(2)}: ${(a / b).toFixed(2)} times as much (aim 1.5)`) }
  },
  async clip() {
    rmSync(join(OUT, 'clip'), { recursive: true, force: true }); mkdirSync(join(OUT, 'clip')); await visit({ mode: 'clip', mood, n: 300 }, { minutes: 6 })
    const to = join(OUT, `film_${mood}.mp4`), r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-framerate', '30', '-i', join(OUT, 'clip', '%04d.jpg'), '-vf', 'scale=1920:-2', '-c:v', 'libx264', '-crf', '23', '-pix_fmt', 'yuv420p', to], { stdio: 'inherit' })
    if (r.status !== 0) throw new Error('ffmpeg failed'); console.log(to)
  },
}
if (!jobs[what]) { console.error('node tools/lab.mjs ' + Object.keys(jobs).join('|')); process.exit(1) }
try { await jobs[what]() } catch (e) { console.error('FAIL  ' + e.message); process.exitCode = 1 }
