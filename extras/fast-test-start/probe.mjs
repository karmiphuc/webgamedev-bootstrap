// Is it worth it for this game? Starts the same page in turn, as always and with kept graphics programs, and says how long each took.
//   node probe.mjs PAGE [--root FOLDER] [--ready "window.ready === true"] [--rounds 3] [--limit 90] [--channel chrome] [--args "--use-angle=d3d11"] [--shot FILE.png]
// PAGE: an address, or a file under --root (default: here), which the probe then serves itself. --ready: true once the first real picture stands.
// Needs playwright-core, or @playwright/test, in the folder you call it from, or PLAYWRIGHT_CORE with the path of its index.mjs.
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { screen } from '../repeatable-game-tests/proof/gate.mjs'
import { open } from './warm.mjs'
const argv = process.argv.slice(2), opt = (n, d) => { const i = argv.indexOf('--' + n); if (i < 0) return d; const v = argv[i + 1]; argv.splice(i, 2); return v }
const root = path.resolve(opt('root', '.')), ready = opt('ready', 'window.ready === true'), rounds = +opt('rounds', 3), limit = +opt('limit', 90) * 1e3, channel = opt('channel', 'chrome'), args = opt('args', '').split(' ').filter(Boolean), shot = opt('shot'), [page] = argv
if (!page || argv.length > 1 || !(rounds >= 1)) { console.log('node probe.mjs PAGE [--root FOLDER] [--ready "window.ready === true"] [--rounds 3]     see the top of the file'); process.exit(2) }
const load = async () => {
  if (process.env.PLAYWRIGHT_CORE) return import(pathToFileURL(process.env.PLAYWRIGHT_CORE).href)
  const from = createRequire(path.join(process.cwd(), 'x.js'))
  for (const n of ['playwright-core', '@playwright/test']) try { const m = await import(pathToFileURL(from.resolve(n)).href); return m.chromium ? m : m.default } catch { /* the next one */ }
  console.error('playwright-core was not found here. Run this in the game\'s folder, or name it in PLAYWRIGHT_CORE'); process.exit(2)
}
const { chromium } = await load()
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.svg': 'image/svg+xml' }
const server = /^\w+:\/\//.test(page) ? null : http.createServer((q, s) => {
  let f; try { f = path.join(root, decodeURIComponent(q.url.split('?')[0])) } catch { s.writeHead(400); return s.end() }
  if (!f.startsWith(root + path.sep) || !fs.statSync(f, { throwIfNoEntry: false })?.isFile()) { s.writeHead(f.endsWith('favicon.ico') ? 204 : 404); return s.end() }
  s.writeHead(200, { 'content-type': types[path.extname(f)] ?? 'application/octet-stream', 'cache-control': 'no-cache' }); fs.createReadStream(f).pipe(s)
})
if (server) await new Promise((ok) => server.listen(0, '127.0.0.1', ok))
const url = server ? `http://127.0.0.1:${server.address().port}/${page.replace(/^\//, '')}` : page
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'warm-probe-')), times = { first: [], kept: [] }, mid = (l) => [...l].sort((a, b) => a - b)[l.length >> 1]
const go = async (first) => {
  const leave = await screen(); let run, up = false
  try {
    const from = Date.now(); run = await open(chromium, { channel, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', ...args] }, { viewport: { width: 1280, height: 720 } }, { first, home, name: 'probe' })
    const p = await run.context.newPage(), wrong = []; p.on('pageerror', (e) => wrong.push(e.message)); p.on('console', (m) => m.type() === 'error' && wrong.push(m.text().slice(0, 300) + ' ' + (m.location()?.url ?? '')))
    await p.goto(url); await p.waitForFunction(ready, null, { timeout: limit }).catch((e) => { throw Error(`${wrong[0] ?? e.message.split('\n')[0]}   (is --ready right?)`) })
    up = true; if (shot && !first) await p.screenshot({ path: shot })
    return { s: (Date.now() - from) / 1e3, had: run.had }
  } finally { await run?.close(up); leave() }
}
let code = 0
try {
  await go(false)      // fills the empty shelf; not counted
  for (let i = 0; i < rounds; i++) for (const first of i % 2 ? [false, true] : [true, false]) { const { s, had } = await go(first); times[first ? 'first' : 'kept'].push(s); console.log(first ? 'as always    ' : 'with programs', s.toFixed(1), 's', first || had ? '' : '(there were none to keep)') }
  const a = mid(times.first), b = mid(times.kept), calm = Math.max(...times.kept) < Math.min(...times.first)
  console.log(`\nas always ${a.toFixed(1)} s, with kept programs ${b.toFixed(1)} s (middle of ${rounds})`)
  console.log(a - b < 1 || !calm ? 'Not worth it here: the gain is under a second or lost in the noise.' : `Worth it: ${(a - b).toFixed(1)} s less for each run.`)
} catch (e) { console.error('FAILED', e.message); code = 1 } finally { server?.close(); fs.rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }) }
process.exit(code)
