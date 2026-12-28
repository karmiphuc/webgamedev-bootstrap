// What did my change do? node tools/proof/run.mjs [--full] [--base REF] [--only units,rules,eye] [--scenes menu,field] [--once]
// Compares this folder, committed or not, with the version it started from (where it left the main branch; on that branch
// itself the last commit) and answers in a few lines. --full before a merge: every unit test, every scene.
//   units   the unit tests your change can reach
//   rules   seeded battles without a browser: the same course to the last bit, or from which part on not
//   eye     fixed pictures, compared dot by dot, and one sheet of what changed. What differs is taken twice (--once: not),
//           and is UNSURE if a version differs from itself, or if no scene was chosen
// FAIL is a fault, exit code 1. CHANGED is a fact, exit code 3: right if you meant it. UNSURE has 3, too. 0: nothing changed. What this game is like stands in game.mjs beside this file.
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import { constants, setPriority } from 'node:os'
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, readdirSync, renameSync, rmSync, rmdirSync, statSync, symlinkSync, unlinkSync, utimesSync, writeSync } from 'node:fs'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import game from './game.mjs'
import { affected, allTests, reaches } from './affected.mjs'
import { fight } from './rules.mjs'

const here = import.meta.dirname, stop = text => { console.error(text); process.exit(2) }
const git = (...a) => execFileSync('git', ['-c', 'core.quotepath=off', ...a], { cwd: here, encoding: 'utf8', maxBuffer: 1e9 }).trim()
let root
try { root = git('rev-parse', '--show-toplevel') } catch { stop('This project is not in Git yet, so there is no older version to compare with: git init -b main, then a first commit') }
const ALL = ['units', 'rules', 'eye'].filter(k => game[{ units: 'tests' }[k] ?? k])
const text = { type: 'string' }
let o
try { o = parseArgs({ options: { base: text, only: text, scenes: text, full: { type: 'boolean' }, once: { type: 'boolean' } } }).values } catch (e) { stop(e.message) }
const pick = (given, all, what) => {
  const names = given.split(','), wrong = names.filter(n => !all.includes(n))
  if (wrong.length) stop(`No ${what} called "${wrong.join(', ')}". There are: ${all.join(', ')}`)
  return [...new Set(names)]
}
const only = o.only === undefined ? ALL : pick(o.only, ALL, 'check'), SCENES = Object.keys(game.eye?.scenes ?? {})
if (o.scenes !== undefined && !only.includes('eye')) stop('--scenes needs the check eye')
setPriority(constants.priority.PRIORITY_BELOW_NORMAL)
process.chdir(root)
try { git('check-ignore', '-q', join(root, '.cache/proof/x')) } catch { stop('Put .cache/ into .gitignore first: everything of the proof goes there') }

let base
try { base = o.base ? git('rev-parse', '--verify', o.base + '^{commit}') : git('merge-base', 'HEAD', game.main) } catch { stop('No version called ' + (o.base ?? game.main) + '. Is there a first commit?') }
const differ = from => [...new Set((git('diff', '--name-only', '--no-renames', from) + '\n' + git('ls-files', '--others', '--exclude-standard', '--full-name', ':/')).split('\n'))].filter(Boolean)
if (!o.base && base === git('rev-parse', 'HEAD') && !differ(base).some(f => game.files.test(f))) try { base = git('rev-parse', '--verify', 'HEAD~1') } catch { stop('Nothing is changed and there is only one commit. To compare it with itself: --base HEAD') }
const changed = differ(base), mine = changed.filter(f => game.files.test(f))
const shown = o.scenes !== undefined ? pick(o.scenes, SCENES, 'scene') : o.full ? SCENES : game.eye?.everyday(mine) ?? []

// One run at a time in this folder: two would write over each other's pictures
const out = join(root, '.cache/proof'), old = join(out, 'at-' + base.slice(0, 12)), lock = join(out, 'running')
mkdirSync(out, { recursive: true })
try { process.kill(+readFileSync(lock, 'utf8'), 0); stop('Another run is at work in this folder (process ' + readFileSync(lock, 'utf8') + ')') } catch { rmSync(lock, { force: true }) }
try { const f = openSync(lock, 'wx'); writeSync(f, String(process.pid)); closeSync(f) } catch { stop('Another run has just started in this folder') }
process.on('exit', () => { try { if (+readFileSync(lock, 'utf8') === process.pid) unlinkSync(lock) } catch {} })
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit(130))

const began = Date.now(), seconds = (from = began) => ((Date.now() - from) / 1000).toFixed(0) + ' s'
let faults = 0
const news = new Map()
const say = (state, name, what) => { if (state === 'FAIL') faults++; if (state === 'CHANGED' || state === 'UNSURE') news.set(state, (news.get(state) ?? new Set()).add(name)); console.log(state.padEnd(8) + name.padEnd(7) + what) }
console.log(`Against ${base.slice(0, 7)} (${git('log', '-1', '--format=%s', base).slice(0, 60)}): ${changed.length} files differ, ${mine.length} of them of the game`)
const shared = game.shared ?? []
const packages = changed.filter(f => game.uncompared?.test(f) || shared.some(s => f.startsWith(s + '/')) || /(^|\/)(package(-lock)?\.json|pnpm-lock\.yaml|yarn\.lock)$/.test(f))
if (packages.length) say('CHANGED', 'setup', packages.slice(0, 4).join(', ') + (packages.length > 4 ? ` and ${packages.length - 4} more` : '') + ': NOT compared, old and new run with the same packages and settings. Run the project\'s other tests')
// The old version, once per commit. It lies inside this folder, so it finds our packages.
if (!existsSync(old)) {
  const half = old + '.' + process.pid
  mkdirSync(half, { recursive: true })
  const parts = game.archive.filter(p => git('ls-tree', '--name-only', base, '--', p))
  execFileSync('tar', ['-x', '-f', '-'], { cwd: half, input: execFileSync('git', ['archive', base, '--', ...parts], { maxBuffer: 2 ** 31 - 1 }) })
  // Big folders that seldom change are not copied: the old version looks at ours
  for (const s of shared) symlinkSync(join(root, s), join(half, s), 'junction')
  renameSync(half, old)
}
// Older versions go, three stay
utimesSync(old, new Date(), new Date())
for (const d of readdirSync(out).filter(f => /^at-[0-9a-f]{12}$/.test(f)).map(f => join(out, f)).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs).slice(3)) {
  // First the links themselves, so that nothing can reach through them into our folder
  for (const s of shared) try { rmdirSync(join(d, s)) } catch (e) { if (e.code !== 'ENOENT') try { unlinkSync(join(d, s)) } catch {} }
  if (!shared.some(s => existsSync(join(d, s)))) rmSync(d, { recursive: true, force: true })
}
const checks = {
  async units() {
    const from = Date.now(), all = allTests(game.tests, root), tests = o.full ? all : affected(game.tests, changed, root)
    if (!all.length) return say('FAIL', 'units', 'no test file found in ' + game.tests.dir)
    if (!tests.length) return say('ok', 'units', `none of ${all.length} test files reaches this change`)
    const { code, text } = await new Promise(done => {
      let text = ''
      const p = spawn(process.execPath, game.tests.run?.(tests) ?? ['--test', '--test-concurrency=8', '--test-reporter=tap', ...tests], { stdio: ['ignore', 'pipe', 'pipe'] })
      p.stdout.on('data', d => text += d); p.stderr.on('data', d => text += d)
      p.on('close', code => done({ code, text }))
    })
    const count = +(text.match(/^(?:# pass|\s*Tests.*?) (\d+)(?: passed)?/m)?.[1] ?? 0), bad = [...text.matchAll(/^\s*not ok \d+ - (.*)$/gm)].map(m => m[1])
    const left = +(text.match(/^# (?:skipped|todo) ([1-9]\d*)/m)?.[1] ?? 0)
    if (code || !count) return say('FAIL', 'units', (bad.slice(0, 6).join(' | ') || text.slice(-400)) + `   (${tests.length} files, ${seconds(from)})`)
    say('ok', 'units', `${count} tests in ${tests.length} of ${all.length} files${left ? `, ${left} skipped` : ''}, ${seconds(from)}`)
  },
  async rules() {
    const { entries, battles, part } = game.rules, from = Date.now()
    if (!o.full && !reaches(entries, mine, root)) return say('ok', 'rules', 'this change cannot reach the rules')
    const all = Object.values(await fight([old, root], battles)), [a, b] = all, names = battles.map(j => j.name)
    const broken = names.filter(k => b[k].error), before = names.filter(k => a[k].error && !b[k].error)
    if (broken.length) say('FAIL', 'rules', broken.join(', ') + ' broke off' + (broken.every(k => a[k].error) ? ', in the old version too: ' : ': ') + b[broken[0]].error.split('\n').slice(0, 2).join(' '))
    if (before.length) say('FAIL', 'rules', 'nothing to compare with for ' + before.join(', ') + ', the old version broke off: ' + a[before[0]].error.split('\n')[0])
    const both = names.filter(k => !a[k].error && !b[k].error), other = both.filter(k => b[k].marks.join() !== a[k].marks.join())
    if (both.length && !other.length) return say('ok', 'rules', `${both.length} of ${names.length} battles play out the same to the last bit, ${seconds(from)}`)
    if (other.length) say('CHANGED', 'rules', `${other.length} of ${names.length} battles take another course, ${seconds(from)}`)
    for (const k of other) console.log(`         ${k.padEnd(18)} from ${part} ${b[k].marks.findIndex((m, i) => m !== a[k].marks[i]) + 1} of ${b[k].marks.length} on. Before: ${a[k].note}. Now: ${b[k].note}`)
  },
  async eye() {
    if (!mine.length && !o.scenes && !o.full) return say('ok', 'eye', 'nothing of the game has changed')
    if (!shown.length) return say('UNSURE', 'eye', 'no scene was chosen for this change, so nothing was looked at (--full or --scenes)')
    const { photograph } = await import('./eye.mjs'), from = Date.now(), dirs = ['old', 'new'].map(n => join(out, n)), sheet = join(out, 'sheet.jpg')
    for (const d of dirs) if (existsSync(d)) for (const f of readdirSync(d)) if (/\.(png|again)$/.test(f)) unlinkSync(join(d, f))
    rmSync(sheet, { force: true })
    const { report, waited, unsure } = await photograph(game.eye, [[old, dirs[0]], [root, dirs[1]]], shown, !o.once), [a, b] = dirs.map(d => report[d])
    const wanted = shown.flatMap(s => game.eye.scenes[s].shots.map(q => s + '-' + q.name)), none = wanted.filter(n => !b.shots.includes(n)), missing = wanted.filter(n => !a.shots.includes(n) && b.shots.includes(n))
    // What the old version complained of as well isn't your fault, but as often as before and no more. Addresses differ from run to run
    const plain = e => e.replace(/https?:\/\/[^\s/]+/g, '').replace(/\?[^\s:)]*/g, '').replace(/:\d+/g, '').slice(0, 160), left = a.errors.map(plain)
    const fresh = b.errors.filter(e => { const i = left.indexOf(plain(e)); if (i < 0) return true; left.splice(i, 1) })
    if (none.length || fresh.length) say('FAIL', 'eye', (none.length ? `no picture of ${none.slice(0, 6).join(', ')}${none.length > 6 ? ` and ${none.length - 6} more` : ''}. ` : '') + [...new Set(fresh.length ? [fresh[0], fresh.at(-1)] : b.errors.slice(0, 1))].map(e => e.split('\n').slice(0, 2).join(' ').slice(0, 300)).join(' | and at the end: '))
    if (missing.length) say('FAIL', 'eye', `nothing to compare with for ${missing.slice(0, 6).join(', ')}, the old version gave no picture. ` + (a.errors[0] ?? '').slice(0, 200))
    const compare = python => spawnSync(python, [join(here, 'sheet.py'), ...dirs, sheet], { encoding: 'utf8' })
    let answer = compare('python')
    if (answer.error?.code === 'ENOENT') answer = compare('python3')
    if (answer.status !== 0) return say('FAIL', 'eye', 'sheet.py needs Python with Pillow: ' + (answer.error ?? answer.stderr).toString().slice(-300))
    const { same, changed: other } = JSON.parse(answer.stdout), counted = wanted.length - none.length - missing.length
    const took = () => seconds(from + waited) + (waited > 2000 ? ` and ${(waited / 1000).toFixed(0)} s in the line for the card` : '')
    if (same + other.length !== counted) return say('FAIL', 'eye', `${counted} pairs of pictures were taken, but only ${same + other.length} compared`)
    if (b.errors.length && !fresh.length) console.log(`         ${b.errors.length} complaints that the old version makes too: ${b.errors[0].split('\n')[0].slice(0, 160)}`)
    if (unsure.length) say('UNSURE', 'eye', `${unsure.slice(0, 6).join(', ')}: a version differs from itself there. Not your change until that is found (second takes: *.again in ${out.replaceAll('\\', '/')})`)
    if (!other.length) return none.length || missing.length || fresh.length ? undefined : say('ok', 'eye', `${same} pictures, every dot the same, ${took()}`)
    say('CHANGED', 'eye', `${other.length} of ${counted} pictures, ${took()}. Look at ${sheet.replaceAll('\\', '/')}${other.length > 6 ? ' (the six largest)' : ''}`)
    for (const c of other.slice(0, 8)) console.log(`         ${c.name.padEnd(16)} ${c.share} % of the picture, strongest ${c.strongest} of 255, in ${c.box[2] - c.box[0]}x${c.box[3] - c.box[1]} at ${c.box[0]},${c.box[1]}`)
    if (other.length > 8) console.log(`         and ${other.length - 8} more: ` + other.slice(8).map(c => c.name).join(', ').slice(0, 300))
  },
}
await Promise.all(only.map(name => checks[name]().catch(e => say('FAIL', name, 'the check itself broke: ' + String(e.stack || e).split('\n').slice(0, 3).join(' ')))))
const unseen = SCENES.filter(s => !shown.includes(s)), skipped = ALL.filter(c => !only.includes(c))
if (mine.length && only.includes('eye') && unseen.length) console.log('Not looked at: ' + unseen.join(', ') + ' (--full or --scenes)')
if (skipped.length) console.log('Not run: ' + skipped.join(', '))
const also = [...news].map(([state, names]) => state + ': ' + [...names].join(', ')).join('. ')
console.log((faults ? `${faults} faults${also && '. ' + also}` : also || 'Nothing changed in what was looked at') + `, ${seconds()}`)
process.exit(faults ? 1 : news.size ? 3 : 0)
