// What one Chrome hands on to the next: only finished graphics programs, and never a fault. No browser needed.   node --test warm.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawn, spawnSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import { open, warm as start } from './warm.mjs'

console.warn = () => {}
const warm = (p) => start({ name: 'g', ...p }), place = (t) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'warm-test-')); t.after(() => fs.rmSync(d, { recursive: true, force: true, maxRetries: 5 })); const chrome = path.join(d, 'chrome.exe'); fs.writeFileSync(chrome, 'one'); return { chrome, home: path.join(d, 'home') } }
const cache = (w) => path.join(w.dir, 'Default', 'GPUCache'), at = (p, kind = '') => path.join(p.home, 'g' + kind)
const make = (w, text) => { fs.mkdirSync(cache(w), { recursive: true }); for (const f of ['index', 'data_0']) fs.writeFileSync(path.join(cache(w), f), text) }
const has = (w) => fs.existsSync(path.join(cache(w), 'index')) && ['index', 'data_0'].map((f) => fs.readFileSync(path.join(cache(w), f), 'utf8'))
const shelf = (p) => path.join(at(p), fs.readdirSync(at(p)).find((n) => n.startsWith('chrome-')))
const run = (p, text) => { const w = warm(p); make(w, text); assert.ok(w.keep()); w.drop(); return w }

test('the next Chrome gets the programs, and nothing else', (t) => {
  const p = place(t), a = warm(p); assert.equal(a.had, false); make(a, 'A')
  for (const f of ['Default/Local Storage/save', 'Default/Cookies', 'Default/Cache/page']) { fs.mkdirSync(path.dirname(path.join(a.dir, f)), { recursive: true }); fs.writeFileSync(path.join(a.dir, f), 'secret') }
  assert.ok(a.keep()); assert.ok(a.drop()); assert.ok(!fs.existsSync(a.dir))
  const b = warm(p); assert.equal(b.had, true); assert.deepEqual(has(b), ['A', 'A'])
  assert.deepEqual(fs.readdirSync(b.dir), ['Default']); assert.deepEqual(fs.readdirSync(path.join(b.dir, 'Default')), ['GPUCache'])
})

test('what a running Chrome writes does not touch the kept set', (t) => {
  const p = place(t); run(p, 'A'); const b = warm(p); make(b, 'half written'); b.drop()
  assert.deepEqual(has(warm(p)), ['A', 'A'])
})

test('another Chrome, another game, or another graphics chip begins anew', (t) => {
  const p = place(t); run(p, 'A'); assert.equal(warm({ ...p, kind: 'slow' }).had, false); assert.equal(warm({ ...p, name: 'h' }).had, false); assert.equal(warm(p).had, true)
  fs.writeFileSync(p.chrome, 'a newer one'); assert.equal(warm(p).had, false)
  assert.equal(fs.readdirSync(at(p)).filter((n) => n.startsWith('chrome-')).length, 1, 'the old shelves are gone')
})

test('a week later, or grown too large, it begins anew, and the one after that has them again', (t) => {
  const p = place(t); run(p, 'A'); fs.writeFileSync(path.join(shelf(p), 'begun'), String(Date.now() - 8 * 864e5)); fs.mkdirSync(path.join(shelf(p), `new-${process.pid}-left`))
  assert.equal(warm(p).had, false); assert.deepEqual(fs.readdirSync(shelf(p)), ['begun'], 'nothing old stays'); run(p, 'B'); assert.deepEqual(has(warm(p)), ['B', 'B'])
  assert.equal(warm({ ...p, most: 1 }).had, false); const w = warm({ ...p, most: 1 }); make(w, 'far too much'); assert.equal(w.keep(), false)
})

test('a start that failed is not repeated with the same programs', (t) => {
  const p = place(t); run(p, 'A'); run(p, 'B'); const w = warm(p); w.distrust(); w.drop(); assert.equal(warm(p).had, false)
})

test('a set that was cut off while being written is never used, and is cleared away', (t) => {
  const p = place(t); run(p, 'A'); const dead = spawnSync(process.execPath, ['-e', '0']).pid
  fs.mkdirSync(path.join(shelf(p), `new-${dead}-abc`)); fs.mkdirSync(path.join(at(p), `run-${dead}-abc`)); fs.mkdirSync(path.join(at(p), `run-${process.pid}-mine`))
  assert.deepEqual(has(warm(p)), ['A', 'A']); run(p, 'B')
  assert.ok(!fs.readdirSync(shelf(p)).some((n) => n.startsWith('new-'))); assert.ok(!fs.existsSync(path.join(at(p), `run-${dead}-abc`))); assert.ok(fs.existsSync(path.join(at(p), `run-${process.pid}-mine`)), 'the folder of a living run stays')
})

test('a kept set that lost a file, or a part of one, is passed over', (t) => {
  const p = place(t); run(p, 'A'); run(p, 'B'); const [, second] = fs.readdirSync(shelf(p)).filter((n) => n !== 'begun').sort()
  const f = path.join(shelf(p), second, 'Default', 'GPUCache', 'data_0'), text = fs.readFileSync(f, 'utf8'); assert.ok('AB'.includes(text))
  fs.writeFileSync(f, ''); const other = text === 'A' ? 'B' : 'A'; assert.deepEqual(has(warm(p)), [other, other])
  fs.rmSync(f); assert.deepEqual(has(warm(p)), [other, other])
  for (const n of fs.readdirSync(shelf(p))) if (n !== 'begun') fs.rmSync(path.join(shelf(p), n, 'Default', 'GPUCache', 'data_0'), { force: true })
  const w = warm(p); assert.equal(w.had, false); assert.ok(!fs.existsSync(cache(w)), 'nothing half copied is left')
})

test('no more than two sets are kept for long', (t) => { const p = place(t); for (const x of 'ABCD') run(p, x)
  for (const n of fs.readdirSync(shelf(p))) if (n !== 'begun') fs.renameSync(path.join(shelf(p), n), path.join(shelf(p), n.replace(/^\d+/, (s) => String(s - 3e5))))
  run(p, 'E'); assert.equal(fs.readdirSync(shelf(p)).filter((n) => n !== 'begun').length, 2); assert.deepEqual(has(warm(p)), ['E', 'E']) })

test('without a place to write, or without Chrome, the run goes on without them', (t) => {
  const p = place(t); fs.writeFileSync(p.home, 'a file stands in the way')
  for (const w of [warm(p), warm({ ...p, home: p.home + '2', chrome: 'no such file' })]) { assert.equal(w.had, false); assert.equal(w.keep(), false); w.distrust(); w.drop() }
})

test('eight runs at once: every one gets a whole set', async (t) => {
  const p = place(t); run(p, 'start'); const me = pathToFileURL(path.resolve(import.meta.dirname, 'warm.mjs')).href
  const code = `import {warm} from ${JSON.stringify(me)};import fs from 'node:fs';import path from 'node:path';
    for(let i=0;i<12;i++){const w=warm(${JSON.stringify({ name: 'g', ...p })}),c=path.join(w.dir,'Default','GPUCache');if(!w.had)throw Error('none in round '+i);
    const [a,b]=['index','data_0'].map(f=>fs.readFileSync(path.join(c,f),'utf8'));if(a!==b)throw Error('mixed '+a+' '+b);
    for(const f of ['index','data_0'])fs.writeFileSync(path.join(c,f),process.pid+'.'+i);w.keep();if(!w.drop())throw Error('left behind')}`
  const all = await Promise.all(Array.from({ length: 8 }, () => new Promise((ok) => { let said = ''; const c = spawn(process.execPath, ['--input-type=module', '-e', code]); c.stderr.on('data', (x) => { said += x }); c.on('exit', (n) => ok(n ? said : '')) })))
  assert.deepEqual(all.filter(Boolean), [])
})

// A made-up Playwright: open() has to fall back, tidy up and never throw because of the kept programs
const fake = ({ fails = false, crash = false } = {}) => { const log = []; const context = (dir) => ({ pages: () => [], on: (_, f) => { if (crash) f({ on: (_, g) => g() }) }, close: async () => { log.push('closed'); if (dir) { fs.mkdirSync(path.join(dir, 'Default/GPUCache'), { recursive: true }); fs.writeFileSync(path.join(dir, 'Default/GPUCache/index'), 'x') } } })
  return { log, launchPersistentContext: async (dir, o) => { log.push('kept'); if (fails) throw Error('no start'); log.args = o.args; return context(dir) }, launch: async () => { log.push('plain'); return { newContext: async () => context(), close: async () => { log.push('closed') } } } } }
test('open: programs are handed on after a good run, not after a crash or a page that never got up', async (t) => {
  const p = place(t), how = { executablePath: p.chrome, args: ['--a'] }, go = async (c, ready, more) => { const r = await open(c, how, {}, { home: p.home, name: 'g', ...more }); await r.close(ready); await r.close(ready); return r.had }
  const c = fake(); assert.equal(await go(c, true), false); assert.equal(await go(c, true), true); assert.deepEqual(c.log.args, ['--a', '--disk-cache-size=1048576']); assert.equal(c.log.filter((x) => x === 'closed').length, 2, 'closing twice is harmless')
  assert.equal(await go(c, true, { first: true }), false); assert.equal(c.log.at(-2), 'plain')
  const n = () => fs.readdirSync(shelf(p)).length, before = n(); await go(fake({ crash: true }), true); assert.equal(n(), before, 'nothing kept after a crash')
  await go(c, false); assert.equal(await go(c, true), false, 'a page that never got up: begun anew')
  assert.ok(!fs.readdirSync(at(p)).some((x) => x.startsWith('run-')))
})
test('open: Chrome does not start with the kept folder, or is nowhere to be found: a plain start', async (t) => {
  const p = place(t), c = fake({ fails: true }), r = await open(c, { executablePath: p.chrome }, {}, { home: p.home, name: 'g' }); await r.close(true); assert.deepEqual(c.log, ['kept', 'plain', 'closed'])
  const d = fake(), q = await open(d, { executablePath: 'nowhere' }, {}, { home: p.home, name: 'g' }); await q.close(true); assert.equal(q.had, false)
})
