// Fixed pictures of two versions, side by side in one Chrome.     (run.mjs calls this)
// The clock, the dice and the loop are held still, so the same source gives the same picture every time. One that differs has a cause.
import { constants, setPriority } from 'node:os'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { screen } from './gate.mjs'
import { nolock } from './nolock.mjs'

// Runs in the page before anything of the game. What game.mjs may use there:
//   dice(n, ms)  sets the dice, and the clock if ms is given     pulse(ms)  one turn of every loop that was taken away
//   held         true: the loop gets no frames                   late       how many answers of workers are still to come
//   still        true: timers obey the made-up clock and go off inside dice(n, ms). Set it before the last step of settle
const hold = ({ name, workers }) => {
  let x = 1937, t = 1000, it
  const raf = window.requestAnimationFrame.bind(window), RealDate = Date, day = 1.8e12
  Math.random = () => (x = x * 16807 % 2147483647) / 2147483647
  // It moves a little with every question, so that a loop with a time limit still ends
  performance.now = () => t += .002
  window.Date = class extends RealDate { constructor(...a) { a.length ? super(...a) : super(day + t) } static now() { return Math.floor(day + t) } }
  // A notice that goes away after three seconds must not depend on how fast this computer is
  const later = window.setTimeout.bind(window), never = window.clearTimeout.bind(window), due = new Map()
  let ids = 1e9, still = false
  const ring = until => {
    for (let i = 0; i < 1e4; i++) {
      let first = null
      for (const [id, e] of due) if (e.at <= until && (!first || e.at < first[1].at)) first = [id, e]
      if (!first) return
      due.delete(first[0])
      if (first[1].every) due.set(first[0], { ...first[1], at: first[1].at + first[1].every })
      first[1].f(...first[1].a)
    }
  }
  const timer = repeat => (f, ms = 0, ...a) => {
    if (!still || typeof f !== 'function') return (repeat ? often : later)(f, ms, ...a)
    due.set(++ids, { f, a, at: t + Math.max(1, +ms || 0), every: repeat && Math.max(1, +ms || 0) })
    return ids
  }
  const often = window.setInterval.bind(window)
  window.setTimeout = timer(false)
  window.setInterval = timer(true)
  window.clearTimeout = window.clearInterval = id => { due.delete(id) || never(id) }
  Object.defineProperty(window, 'still', { get: () => still, set: on => { still = on; if (!on) { for (const e of due.values()) e.every = 0; ring(Infinity) } } })
  window.dice = (n, at) => { if (at !== undefined) { t = at; if (still) ring(at) } x = n }
  window.rawFrame = raf
  window.held = false
  // Three.js draws a scene once per frame number, and only its own loop counts them. So the loop's call is kept and made by
  // hand before every picture. Without that the numbers on the screen move on over an old picture of the field. A page can
  // have several loops: Phaser draws in one of its own beside the game's
  const kept = new Map(), drop = window.cancelAnimationFrame.bind(window)
  window.requestAnimationFrame = f => window.held ? (kept.set(++ids, f), ids) : raf(f)
  window.cancelAnimationFrame = id => { kept.delete(id) || drop(id) }
  window.pulse = ms => { const now = [...kept]; if (!now.length) throw new Error('pulse: the loop has asked for no frame'); for (const [id, f] of now) if (kept.delete(id)) f(ms) }
  window.addEventListener('webglcontextlost', () => console.error('the graphics card dropped the picture (context lost)'), true)
  if (name) Object.defineProperty(window, name, { configurable: true, get: () => it, set: v => { it = v; window.held = true } })
  // Work that comes back from workers whenever it is done
  window.late = 0
  let broken = ''
  if (workers) window.Worker = class extends Worker {
    constructor(url, o) { super(url, o); this.counts = new RegExp(workers).test(String(url));
      if (!this.counts) return
      this.addEventListener('message', () => window.late--)
      this.addEventListener('error', e => { broken = `a worker failed: ${url} ${e.message ?? 'did not load'}` })
    }
    postMessage(...a) { if (this.counts) window.late++; super.postMessage(...a) }
  }
  const nap = ms => new Promise(r => later(r, ms)), two = () => new Promise(r => raf(() => raf(r)))
  window.arrived = async () => {
    await nap(30)
    for (let i = 0, seen = window.late; window.late > 0; i++) {
      if (window.late !== seen) i = 0, seen = window.late
      if (broken || i > 2000) throw new Error(broken || `${window.late} answers of workers never came`)
      await nap(30)
    }
  }
  // Chrome repaints only the parts of a panel that changed, and their edges depend on what was there before. Pictures on a
  // panel come out rough until they are decoded. So everything is taken away, made ready, and painted anew.
  window.repaint = async () => {
    const urls = new Set()
    for (const e of document.querySelectorAll('body *')) for (const [, u] of getComputedStyle(e).backgroundImage.matchAll(/url\("([^"]+)"\)/g)) urls.add(u)
    const list = [...document.images, ...[...urls].map(src => Object.assign(new Image(), { src }))]
    document.documentElement.classList.add('proof-blank')
    await Promise.all([two(), ...list.map(i => i.decode().catch(() => {}))])
    document.documentElement.classList.remove('proof-blank')
    await two()
  }
  window.show = async () => { await arrived(); await frame(); await repaint() }
}
// jobs: [[root, folder for its pictures]]. Returns { report: { folder: { errors, shots } }, waited: ms in the line for the
// card, unsure: [pictures in which a version differs from itself] }. twice: take what differs a second time, to know that
export async function photograph(eye, jobs, only, twice = true) {
  const servers = [], [width, height] = eye.size ?? [1280, 720], canvas = eye.canvas ?? 'canvas'
  const rest = `body *:not(${canvas}):not(:has(${canvas}))`
  const css = `*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}
    .proof-blank ${rest}{display:none!important}.proof-bare ${rest}{visibility:hidden!important}` + (eye.style ?? '')
  const asked = Date.now(), free = await eye.before?.(), leave = await screen(), waited = Date.now() - asked, done = () => { leave(); free?.() }
  let browser
  try {
    setPriority(constants.priority.PRIORITY_BELOW_NORMAL)
    for (const [root, out] of jobs) {
      mkdirSync(out, { recursive: true })
      servers.push(await eye.open(resolve(root), join(resolve(out), '.cache')))
    }
    // A project without playwright-core names the file of one that is on this computer
    const { chromium } = await import(eye.playwright ? pathToFileURL(eye.playwright).href : 'playwright-core')
    browser = await chromium.launch({ ...eye.chrome ? { executablePath: eye.chrome } : { channel: 'chrome' }, args: ['--mute-audio', '--disable-checker-imaging', '--disable-partial-raster', '--disable-low-res-tiling', ...eye.args ?? []] })
    const round = async only => Object.fromEntries(await Promise.all(jobs.map(async ([, out], i) => {
      const row = { errors: [], shots: [], pngs: {} }, note = e => row.errors.push(String(e).slice(0, 400))
      const context = await browser.newContext({ viewport: { width, height } })
      await context.addInitScript(nolock)
      await context.addInitScript(hold, { name: eye.global, workers: eye.workers?.source })
      await context.addInitScript(saved => { for (const k in saved) localStorage.setItem(k, saved[k]) }, eye.saved ?? {})
      const page = await context.newPage()
      // No step may wait for ever: everybody else on this computer stands in line behind it
      const limit = (eye.patience ?? 120) * 1000
      const ask = async (what, arg, step = String(what).slice(0, 160)) => {
        let clock
        try { return await Promise.race([page.evaluate(what, arg), new Promise((_, no) => { clock = setTimeout(() => no(new Error(`no answer after ${limit / 1000} s: ${step}. In a scene that is laid out, timers obey the made-up clock and do not go off by themselves; wait with arrived()`)), limit) })]) } finally { clearTimeout(clock) }
      }
      page.on('pageerror', e => note(e.stack || e))
      page.on('crash', () => note('the page crashed'))
      page.on('console', m => m.type() === 'error' && !/\/favicon\.ico$/.test(m.location()?.url ?? '') && note(m.text() + ' ' + (m.location()?.url ?? '')))
      // Two in a row have to agree, with everything painted anew in between
      const take = async name => {
        let png = await page.screenshot({ timeout: 60000 }), still = false
        for (let n = 0; n < 8 && !still; n++) { await ask('repaint()'); const next = await page.screenshot({ timeout: 60000 }); still = next.equals(png); png = next }
        if (!still) note(name + ' never came to rest')
        return png
      }
      const bare = on => ask(on => document.documentElement.classList.toggle('proof-bare', on), !!on)
      try {
        await page.goto(servers[i].url + (eye.path ?? ''), { timeout: 120000 })
        await page.waitForFunction(eye.ready, null, { timeout: 120000, polling: 100 })
        if (eye.global && !await ask('held')) throw new Error(`window.${eye.global} was never set with "=", so the game's loop is still running. Name a variable the page sets before its loop starts`)
        await page.addStyleTag({ content: css })
        await ask(eye.page)
        const lay = async name => {
          const { shots, check, ...what } = eye.scenes[name]
          await ask(async w => { still = false; await settle(w); still = true }, what, `settle, scene ${name}`)
          if (check && !await ask(check)) throw new Error(`the scene ${name} no longer fits the game: ${check}`)
        }
        // Is the field really drawn anew? With the interface hidden, turning the camera has to change the picture
        await lay(only[0])
        await bare(true)
        await ask('show()')
        const before = await take('the first look')
        await ask(eye.move)
        await ask('show()')
        if (before.equals(await take('the second look'))) throw new Error('the field is frozen: the camera was turned and the picture stayed the same')
        for (const name of only) {
          await lay(name)
          for (const shot of eye.scenes[name].shots) {
            await bare(shot.bare)
            for (const s of shot.do ?? []) await ask(s)
            await ask('show()')
            row.pngs[name + '-' + shot.name] = await take(name + '-' + shot.name)
            row.shots.push(name + '-' + shot.name)
          }
        }
      } catch (e) { note(e.stack || e) }
      await context.close().catch(() => {})
      return [out, row]
    })))
    const first = await round(only), [a, b] = jobs.map(([, out]) => first[out]), unsure = []
    for (const [, out] of jobs) for (const n in first[out].pngs) writeFileSync(join(out, n + '.png'), first[out].pngs[n])
    const other = b ? b.shots.filter(n => a.pngs[n] && !a.pngs[n].equals(b.pngs[n])) : []
    if (twice && other.length) {
      // Fresh pages, the same way up to the last scene that differs: what came before may count
      const last = Math.max(...other.map(n => only.findIndex(s => n.startsWith(s + '-')))), again = await round(only.slice(0, last + 1))
      for (const n of other) if (jobs.some(([, out]) => !again[out].pngs[n]?.equals(first[out].pngs[n]))) unsure.push(n)
      for (const [, out] of jobs) for (const n of unsure) if (again[out].pngs[n]) writeFileSync(join(out, n + '.again'), again[out].pngs[n])
    }
    return { report: first, waited, unsure }
  } finally {
    await browser?.close().catch(() => {})
    for (const s of servers) await s.close()
    done()
  }
}
