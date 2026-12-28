// Which unit tests can a change reach?     (run.mjs calls this)     node affected.mjs FILE ...  prints them
// Follows every import, worker and file name written in a test and in what it loads. When it can't be sure it takes the test:
// too many rather than too few. Names put together while running are not seen, so every test still runs before a merge.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const CODE = /\.[mc]?[jt]sx?$/, TRY = ['', '.js', '.mjs', '.ts', '.tsx', '/index.js', '/index.ts']
// Returns reach(...files): the files and folders these files load, themselves included. testDir: only tests read whole folders
function follow(root, testDir) {
  const known = new Map(), at = f => relative(root, f).replaceAll('\\', '/')
  const names = file => {
    if (known.has(file)) return known.get(file)
    const out = new Set()
    known.set(file, out)
    if (!CODE.test(file)) return out
    for (const [, name] of readFileSync(file, 'utf8').matchAll(/['"`]([\w@./-]*\w)\/?(?=['"`$?])/g))
      for (const from of name.startsWith('.') ? [dirname(file), root] : [root]) for (const n of [...TRY.map(end => name + end), name.replace(/\.js$/, '.ts'), name.replace(/\.jsx?$/, '.tsx')]) {
        const to = resolve(from, n), path = at(to)
        if (!path || path.startsWith('..') || /(^|\/)node_modules\//.test(path) || !existsSync(to)) continue
        // In the game a word like 'units' is just a word, not the folder
        if (statSync(to).isDirectory() && !at(file).startsWith(testDir + '/')) continue
        out.add(to)
        break
      }
    return out
  }
  return (...files) => {
    const seen = new Set(files.map(f => join(root, f)).filter(existsSync)), folders = []
    for (const f of seen) {
      if (statSync(f).isDirectory()) { folders.push(at(f) + '/'); continue }
      for (const n of names(f)) seen.add(n)
    }
    return { files: new Set([...seen].map(at)), folders }
  }
}
const hit = ({ files, folders }, c) => files.has(c) || folders.some(f => c.startsWith(f))
// A file that is gone can't be followed any more, and whatever still asks for it is broken. It counts as reaching everything
const gone = (root, changed) => changed.some(c => CODE.test(c) && !existsSync(join(root, c)))
export const allTests = ({ dir, match }, root) => readdirSync(join(root, dir), { recursive: true }).map(f => dir + '/' + String(f).replaceAll('\\', '/')).filter(f => match.test(f)).sort()
export function affected(tests, changed, root) {
  const all = allTests(tests, root)
  if (gone(root, changed) || changed.some(f => tests.everything?.test(f))) return all
  const reach = follow(root, tests.dir)
  return all.filter(t => { const r = reach(t); return changed.some(c => hit(r, c)) })
}
export function reaches(entries, changed, root) {
  const r = follow(root, '\0')(...entries)
  return gone(root, changed) || changed.some(c => hit(r, c))
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { default: game } = await import('./game.mjs')
  console.log(affected(game.tests, process.argv.slice(2), process.cwd()).join('\n'))
}
