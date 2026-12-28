// Does the proof still find what it is there for? node tools/proof/plant.mjs [name ...]     Run it after a change in this folder.
// Puts one known fault at a time (`faults` in game.mjs) into a throwaway checkout of the last commit, with this folder as it
// stands, and runs the proof there. Never into your own folder: a run that is killed leaves its fault behind.
import { execFileSync, spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import game from './game.mjs'

const here = import.meta.dirname
const git = (at, ...a) => execFileSync('git', a, { cwd: at, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
const root = git(here, 'rev-parse', '--show-toplevel'), copy = join(root, '.cache/plant-' + process.pid), tools = relative(root, here), { faults } = game
const names = process.argv.slice(2), wrong = names.filter(n => !faults[n])
if (wrong.length) { console.error('No fault called ' + wrong + '. There are: ' + Object.keys(faults).join(', ')); process.exit(2) }
const head = git(root, 'rev-parse', 'HEAD')
const alive = pid => { try { process.kill(pid, 0); return true } catch (e) { return e.code === 'EPERM' } }
const away = at => { try { git(root, 'worktree', 'remove', '--force', at) } catch { console.error('Could not remove ' + at) } }
// What a killed run left behind
try { for (const d of readdirSync(join(root, '.cache'))) { const pid = d.match(/^plant-(\d+)$/)?.[1]; if (pid && !alive(+pid)) away(join(root, '.cache', d)) } } catch {}
git(root, 'worktree', 'add', '--detach', copy, head)
if (resolve(git(copy, 'rev-parse', '--show-toplevel')) !== resolve(copy)) throw new Error(copy + ' is not a checkout of its own')
cpSync(here, join(copy, tools), { recursive: true })
if (git(root, 'status', '--porcelain')) console.log('Careful: the faults go into the last commit, and this folder has changes that are not in it')
let missed = 0
try {
  for (const name of names.length ? names : Object.keys(faults)) {
    const { file, find, put, only, scenes, expect } = faults[name], at = join(copy, file), text = readFileSync(at, 'utf8').replaceAll('\r\n', '\n')
    if (text.split(find).length !== 2) { console.log(`GONE    ${name}: its place in ${file} is no longer there exactly once`); missed++; continue }
    writeFileSync(at, text.replace(find, () => put))
    const run = spawnSync(process.execPath, [join(copy, tools, 'run.mjs'), '--base', 'HEAD', '--only', only, ...scenes ? ['--scenes', scenes] : []], { cwd: copy, encoding: 'utf8', maxBuffer: 1e8 }), said = run.stdout + run.stderr
    writeFileSync(at, text)
    const found = expect.test(said)
    if (!found) {
      missed++
      const sheet = join(copy, '.cache/proof/sheet.jpg'), keep = join(root, '.cache/proof')
      if (existsSync(sheet)) { mkdirSync(keep, { recursive: true }); cpSync(sheet, join(keep, 'missed-' + name + '.jpg')); console.log('Its sheet: ' + join(keep, 'missed-' + name + '.jpg')) }
    }
    console.log((found ? 'found   ' : 'MISSED  ') + name + (found ? '' : '\n' + said + '\nEither the check is blind here, or the planted line never ran. Find out which.'))
  }
} finally { away(copy) }
console.log(missed ? missed + ' missed' : 'All found')
process.exit(missed ? 1 : 0)
