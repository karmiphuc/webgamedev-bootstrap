// Starts Chrome for a test or a picture without making every graphics program (shader) anew.
// Each run still gets a brand-new Chrome: no saved game, no cookie, no page of the run before. Only the folders in PARTS are
// handed on, a few MB of finished programs. Chrome finds a program by its source text, so a changed shader is made anew.
//
//   import { chromium } from 'playwright-core'
//   import { open } from './warm.mjs'
//   const run = await open(chromium, { channel: 'chrome', args: [...] }, { viewport: { width: 1280, height: 720 } }, { name: 'my-game' })
//   let ready = false
//   try { const page = await run.context.newPage(); ...; await page.waitForFunction(() => window.ready); ready = true; ... }
//   finally { await run.close(ready) }        // ready: did the page get up? Only then are its programs handed on
//
// Nothing here may make a run fail: whatever goes wrong, Chrome starts as it always did.
// It does not wait in any queue. If your project lets one Chrome draw at a time, take the turn before open() and give it back after close().
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
// WebGL, WebGPU
const PARTS = ['GPUCache', 'DawnWebGPUCache'].map((n) => path.join('Default', n)), DAY = 864e5, REST = 12e4
const alive = (pid) => { try { process.kill(pid, 0); return true } catch (e) { return e.code === 'EPERM' } }
const wipe = (d) => { try { fs.rmSync(d, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); return true } catch { return false } }
const list = (d) => { try { return fs.readdirSync(d) } catch { return [] } }
const files = (d) => Object.fromEntries(PARTS.flatMap((p) => list(path.join(d, p)).map((f) => [path.join(p, f), fs.statSync(path.join(d, p, f), { throwIfNoEntry: false })?.size ?? -1])))
const sum = (want) => Object.values(want).reduce((a, b) => a + b, 0)
const tail = () => `${process.pid}-${Math.random().toString(36).slice(2, 8)}`
// Copies a set and looks whether all of it arrived: copying a folder that another run is deleting can give a part of it and no error
function copy(from, to, want) {
  for (const f of Object.keys(want)) { fs.mkdirSync(path.dirname(path.join(to, f)), { recursive: true }); fs.copyFileSync(path.join(from, f), path.join(to, f)) }
  const got = files(to)
  for (const f of Object.keys(want)) if (got[f] !== want[f]) throw Error(`${f} is not whole`)
}
// Finished sets, newest first
const sets = (shelf) => list(shelf).filter((n) => /^\d+-\d+-\w+$/.test(n)).sort((a, b) => parseInt(b) - parseInt(a))

// The program Playwright will start. Not found: null, and the run starts without kept programs
export function program(chromium, { executablePath, channel } = {}) {
  if (executablePath) return executablePath
  if (!channel || channel === 'chromium') { try { return chromium.executablePath() } catch { return null } }
  if (channel !== 'chrome') return null
  const { PROGRAMFILES, LOCALAPPDATA } = process.env, win = 'Google/Chrome/Application/chrome.exe'
  const at = { win32: [PROGRAMFILES, process.env['PROGRAMFILES(X86)'], LOCALAPPDATA].filter(Boolean).map((d) => path.join(d, win)), darwin: ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'], linux: ['/opt/google/chrome/chrome'] }[process.platform] ?? []
  return at.find((f) => fs.existsSync(f)) ?? null
}

// The folder of one run and the shelf its programs come from. name: one shelf for each game. kind: whatever else must not be mixed, such as the graphics chip
export function warm({ chrome, name = 'game', kind = '', home = path.join(os.tmpdir(), 'warm-chrome'), days = 7, most = 96e6 }) {
  home = path.join(home, `${name}${kind && '-' + kind}`.replace(/[^\w-]/g, '_'))
  const dir = path.join(home, `run-${tail()}`); let shelf = null, had = false
  try {
    fs.mkdirSync(path.join(dir, 'Default'), { recursive: true })
    // Folders of runs that were killed. After a day also those whose number now belongs to another program
    for (const n of list(home)) { const pid = +/^run-(\d+)-/.exec(n)?.[1]; if (pid && (!alive(pid) || Date.now() - (fs.statSync(path.join(home, n), { throwIfNoEntry: false })?.mtimeMs ?? 0) > DAY)) wipe(path.join(home, n)) }
    if (!chrome) throw Error('Chrome was not found. Name it with executablePath')
    // A new Chrome begins a new shelf, and the old one goes
    const st = fs.statSync(chrome), key = `chrome-${st.size.toString(36)}-${Math.round(st.mtimeMs).toString(36)}`
    fs.mkdirSync(path.join(home, key), { recursive: true }); shelf = path.join(home, key)
    for (const n of list(home)) if (n.startsWith('chrome-') && n !== key) wipe(path.join(home, n))
    // Begun anew every week, so that nothing piles up. The date is written down: Windows gives a folder made anew under an old name its old date back
    const begun = path.join(shelf, 'begun'), then = +(fs.existsSync(begun) && fs.readFileSync(begun, 'utf8'))
    if (!(Date.now() - then < days * DAY)) { for (const n of list(shelf)) wipe(path.join(shelf, n)); fs.writeFileSync(begun, String(Date.now())) }
    for (const n of sets(shelf)) try {
      const want = JSON.parse(fs.readFileSync(path.join(shelf, n, 'whole.json'), 'utf8')); if (sum(want) > most) continue
      copy(path.join(shelf, n), dir, want); had = true; break
    } catch { for (const p of PARTS) wipe(path.join(dir, p)) }      // damaged, or thrown away by another run just now: take the next
  } catch (e) { console.warn('warm: starts without kept graphics programs:', e.message) }
  return {
    dir, had,
    // After Chrome has closed in good order: this run's programs are the new set
    keep() {
      const fresh = shelf && path.join(shelf, `new-${tail()}`)
      try {
        const want = shelf ? files(dir) : {}; if (!Object.keys(want).some((f) => path.basename(f) === 'index') || sum(want) > most) return false
        copy(dir, fresh, want); fs.writeFileSync(path.join(fresh, 'whole.json'), JSON.stringify(want)); fs.renameSync(fresh, path.join(shelf, `${Date.now()}-${tail()}`))
        // The one before stays as well, and so does every set younger than two minutes: another run may be copying it
        for (const n of sets(shelf).slice(2)) if (Date.now() - parseInt(n) > REST) wipe(path.join(shelf, n))
        for (const n of list(shelf)) { const pid = +/^new-(\d+)-/.exec(n)?.[1]; if (pid && !alive(pid)) wipe(path.join(shelf, n)) }
        return true
      } catch (e) { fresh && wipe(fresh); console.warn('warm: graphics programs not kept:', e.message); return false }
    },
    // The page never got up: the kept programs may be to blame, so the next run begins without them
    distrust() { if (shelf) for (const n of sets(shelf)) wipe(path.join(shelf, n)) },
    drop: () => wipe(dir),
  }
}

// how: what chromium.launch takes. view: what browser.newContext takes. first: a true first start, as a new player has it.
// Returns { context, had, close(ready) }. had: did this Chrome get kept programs?
export async function open(chromium, how = {}, view = {}, { first = false, ...rest } = {}) {
  if (!first) {
    const kept = warm({ chrome: program(chromium, how), ...rest })
    try {
      // Without the limit every run writes all files of the game to the disk and throws them away; a plain launch keeps them in memory
      const context = await chromium.launchPersistentContext(kept.dir, { ...how, ...view, args: [...how.args ?? [], '--disk-cache-size=1048576'] })
      let crashed = false, shut = null
      const watch = (page) => page.on('crash', () => { crashed = true })
      context.pages().forEach(watch); context.on('page', watch)
      const close = async (ready) => { const good = await context.close().then(() => true, () => false); if (!ready) kept.distrust(); else if (good && !crashed) kept.keep(); kept.drop() }
      return { context, had: kept.had, close: (ready = false) => shut ??= close(ready) }
    } catch (e) { console.warn('warm: Chrome did not start with kept graphics programs, now without:', e.message.slice(0, 200)); kept.distrust(); kept.drop() }
  }
  const browser = await chromium.launch(how); let shut = null
  try { return { context: await browser.newContext(view), had: false, close: () => shut ??= browser.close() } } catch (e) { await browser.close(); throw e }
}
