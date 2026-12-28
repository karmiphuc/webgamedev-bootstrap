#!/usr/bin/env node
// Sets the check up in a game made with webgamedev-bootstrap:   node setup.mjs GAMEFOLDER [--update]
// Copies proof/ to tools/proof and puts a game.mjs beside it. --update renews the engine in a game that has it already;
// its game.mjs is never touched. Commits nothing.
import { cpSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const args = process.argv.slice(2), update = args.includes('--update'), [folder, ...more] = args.filter(a => a !== '--update')
const stop = text => { console.error(text); process.exit(1) }
if (!folder || more.length || folder.startsWith('-')) stop('node setup.mjs GAMEFOLDER [--update]')
const here = import.meta.dirname, root = resolve(folder), to = join(root, 'tools/proof')
if (!existsSync(join(root, 'bootstrap.lock.json')) || !existsSync(join(root, 'src/sim/testkit.ts'))) stop(`${root} is no game made with webgamedev-bootstrap. For any other game: SKILL.md, "Set it up in any other game"`)
if (existsSync(join(to, 'game.mjs')) && !update) stop(`${to} is there already. --update renews its engine and leaves game.mjs alone`)
if (!existsSync(join(to, 'game.mjs')) && update) stop(`${to} has no game.mjs, so there is nothing to renew. Run without --update`)

cpSync(join(here, 'proof'), to, { recursive: true, filter: f => !/__pycache__|[\\/]game\.mjs$/.test(f) })
if (!update) cpSync(join(here, 'examples/bootstrap.game.mjs'), join(to, 'game.mjs'))
const at = join(root, '.gitignore'), have = existsSync(at) ? readFileSync(at, 'utf8') : '', lines = have.split(/\r?\n/)
const missing = ['.cache/', '__pycache__/'].filter(l => !lines.includes(l) && !lines.includes(l.slice(0, -1)))
if (missing.length) writeFileSync(at, have + (have && !have.endsWith('\n') ? '\n' : '') + missing.join('\n') + '\n')
console.log(update ? 'Engine renewed in tools/proof. Now: node tools/proof/plant.mjs' : 'Set up in tools/proof. Commit it, then: node tools/proof/run.mjs --base HEAD --full')
