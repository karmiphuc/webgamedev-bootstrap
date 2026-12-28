// One Chrome at a time on the graphics card for all games on this computer, and low priority for every tool.
// Every project's copy shares one lock in the temporary folder, so keep the names of the folder and the lock as they are.
// Why: several programs that draw at once can bring down the graphics driver, and none of their time measurements is worth anything.
// (The lock is named after the first game that used it. Another name would let old and new copies draw at the same time.)
// Whatever opens Chrome waits here first. Do not go around it. Close Chrome as soon as you have your picture.
// Who comes first is served first: everyone who waits has a ticket in queue/, and only the first in line reaches for the lock.
// The lock itself is the same file as before, so older copies of this file still keep out and are kept out; they only do not stand in line.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
const dir = path.join(os.tmpdir(), 'crownvale-gate'), HOLD = 8 * 60e3, GIVEUP = 12 * 60e3, QUIET = 30e3
let held = 0, file = null
try { os.setPriority(0, os.constants.priority.PRIORITY_BELOW_NORMAL) } catch {}
const alive = (pid) => { try { process.kill(pid, 0); return true } catch (e) { return e.code === 'EPERM' } }
const read = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')) } catch { return null } }
const remove = (f) => { try { fs.unlinkSync(f) } catch {} }
let ticket = null
const leave = () => { if (ticket) remove(ticket), ticket = null }
// (only my own lock: after HOLD somebody else may have it)
const drop = () => { leave(); if (file) { read(file)?.pid === process.pid && remove(file); file = null, delete process.env.CROWNVALE_GATE } }
process.on('exit', drop)
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => { drop(); process.exit(1) })
// A lock whose owner is gone, or has had it too long. It is first moved aside: of two who try, only one succeeds, and nobody removes a fresh one
function clearOld(f, who) {
  const aside = f + '.old-' + process.pid
  try { fs.renameSync(f, aside) } catch { return }
  const got = read(aside)
  if (got?.pid !== who?.pid || got?.at !== who?.at) try { fs.linkSync(aside, f) } catch {}
  remove(aside)
}
// My place in the line, 0 is the front. Tickets of the dead are thrown away; one that has not stirred for QUIET is passed over, not removed
function place(queue) {
  const now = Date.now(), mine = path.basename(ticket); let n = 0
  try { fs.utimesSync(ticket, new Date(), new Date()) } catch { fs.writeFileSync(ticket, '') }
  for (const t of fs.readdirSync(queue).sort()) {
    if (t === mine) return n
    const at = path.join(queue, t)
    if (!alive(+t.split('-')[1])) { remove(at); continue }
    try { now - fs.statSync(at).mtimeMs < QUIET && n++ } catch {}
  }
  return n
}
// Returns a function that gives the screen back. A process that already has it, or was started by one that has it still, passes at once.
export async function screen() {
  const f = path.join(dir, 'screen')
  if (held > 0 || +process.env.CROWNVALE_GATE && read(f)?.pid === +process.env.CROWNVALE_GATE && alive(+process.env.CROWNVALE_GATE)) { held++; return () => { held-- } }
  const queue = path.join(dir, 'queue'); fs.mkdirSync(queue, { recursive: true })
  let moved = Date.now(), said = 0, before = ''
  ticket = path.join(queue, `${Date.now()}-${process.pid}`), fs.writeFileSync(ticket, '')
  for (;;) {
    const n = place(queue)
    if (n === 0) try { fs.writeFileSync(f, JSON.stringify({ pid: process.pid, at: Date.now(), since: Date.now(), cmd: process.argv.slice(1).join(' ').slice(-160) }), { flag: 'wx' }); break } catch (e) { if (e.code !== 'EEXIST' && e.code !== 'EPERM') throw e }
    const who = read(f); let age = 0; if (!who) try { age = Date.now() - fs.statSync(f).mtimeMs } catch {} // (empty: being written, or its owner died while writing)
    if (n === 0 && (who ? !alive(who.pid) || Date.now() - who.at > HOLD : age > 10e3)) { clearOld(f, who); continue }
    const state = n + ' ' + who?.pid + ' ' + who?.at; if (state !== before) before = state, moved = Date.now()
    if (Date.now() - moved > GIVEUP) { leave(); throw new Error('gate: the line has not moved for 12 minutes, held by ' + JSON.stringify(who)) }
    if (Date.now() - said > 20e3) said = Date.now(), console.error(`gate: waiting for the screen, ${n ? n + ' before me' : 'I am next'}` + (who ? `, held for ${Math.round((Date.now() - (who.since ?? who.at)) / 1000)} s by ${who.cmd}` : ''))
    await new Promise((r) => setTimeout(r, n ? 400 + Math.random() * 400 : 120))
  }
  leave(), file = f, held = 1, process.env.CROWNVALE_GATE = String(process.pid)
  // A sign of life every minute, so that a long run keeps its place. After 25 minutes it counts as stuck
  const since = Date.now(), beat = setInterval(() => {
    const mine = read(f)
    if (file !== f || mine?.pid !== process.pid || Date.now() - since > 25 * 60e3) return clearInterval(beat)
    try { fs.writeFileSync(f + '.beat-' + process.pid, JSON.stringify({ ...mine, at: Date.now() })); fs.renameSync(f + '.beat-' + process.pid, f) } catch {}
  }, 60e3)
  beat.unref()
  let given = false
  return () => { if (given) return; given = true; if (--held <= 0) held = 0, drop() }
}
