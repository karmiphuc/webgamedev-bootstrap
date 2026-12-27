// The same battles by two versions, without a browser.     (run.mjs calls this)
// A battle asked for by seed is always the same one. Its course, as one number for every few seconds, tells whether a change
// touched the rules, and from when on.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { availableParallelism } from 'node:os'
import { resolve } from 'node:path'

// { root: { battle: { marks, note } or { error } } }: every battle asked for has an answer
export async function fight(roots, battles) {
  const jobs = battles.flatMap(job => roots.map(root => ({ root: resolve(root), job }))), out = Object.fromEntries(roots.map(r => [resolve(r), {}]))
  const one = ({ root, job }) => new Promise(done => {
    let answer
    const w = new Worker(new URL(import.meta.url), { workerData: { root, job } })
    w.on('message', r => answer = r).on('error', e => answer = { error: String(e?.stack || e).slice(0, 600) })
      .on('exit', () => { out[root][job.name] = answer?.error || answer?.marks?.length ? answer : { error: 'it ended without an answer' }; done() })
  })
  const run = async () => { for (let job; job = jobs.shift();) await one(job) }
  await Promise.all(Array.from({ length: Math.max(1, availableParallelism() >> 1) }, run))
  return out
}
if (!isMainThread && workerData?.job) {
  // Any chance or clock that doesn't come from the seed would be news. Both versions get the same
  let x = 1937, t = 1.8e12
  Math.random = () => (x = x * 16807 % 2147483647) / 2147483647
  Date.now = () => t++
  performance.now = () => t++
  const { default: game } = await import('./game.mjs')
  parentPort.postMessage(await game.rules.play(workerData.root, workerData.job))
}
