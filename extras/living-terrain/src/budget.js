// Speed is a requirement, so the grass has a budget in milliseconds of the graphics card, and is thinned until it fits.
// Works with three's WebGPURenderer. Give it the renderer, a function that draws one whole picture, and the thing to switch on and off.

/**
 * What `thing` adds to one picture, in milliseconds. Pictures with and without it take turns in one unbroken run: a card slows
 * its clock as soon as it has nothing to do, and would then seem to need longer for one of the two.
 * renderer, draw() one whole picture, show(on) switches the thing; seconds: how long it may take
 */
export async function costOf({ renderer, draw, show, seconds = 0.35 }) {
  const back = renderer.backend, { info } = renderer, { nodeFrame } = renderer._nodes, wait = () => back.device.queue.onSubmittedWorkDone()
  const mid = (list) => list.sort((x, y) => x - y)[list.length >> 1]
  // Three draws a pass once for each frame it counts, and counts them itself only once for each picture on the screen
  const picture = (on) => { show(on); nodeFrame.update(); info.frame = nodeFrame.frameId; draw() }
  const begun = performance.now()
  try {
    picture(true); picture(false) // programs are made with the first pictures
    await wait()
    const from = performance.now(), warm = from - begun
    picture(true); picture(false)
    await wait()
    const each = (performance.now() - from) / 2, room = (seconds * 1000) / each
    if (!renderer.hasFeature('timestamp-query') || back.device.adapterInfo?.vendor === 'apple') {
      // Without a clock on the card that can be trusted: long runs, by the clock on the wall. Apple's cards work on the shapes of one
      // picture and the pixels of another at once, and their clock counts that time twice. The best of a few runs, as other programs only add
      const n = Math.max(3, Math.min(40, Math.round(room / 6))), run = async (on) => { const t = performance.now(); for (let i = 0; i < n; i++) picture(on); await wait(); return (performance.now() - t) / n }
      const bare = [], full = []
      for (let i = 0; i < 3; i++) { bare.push(await run(false)); full.push(await run(true)) }
      return { bare: Math.min(...bare), cost: Math.min(...full) - Math.min(...bare), each, warm }
    }
    const n = Math.max(6, Math.min(36, Math.round(room))) & ~1
    back.trackTimestamp = true
    const first = info.frame + 1
    for (let i = 0; i < n; i++) picture(i % 2 === 0)
    await renderer.resolveTimestampsAsync('render')
    const time = new Map()
    for (const [uid, ms] of back.timestampQueryPool.render.timestamps) { const k = +uid.slice(uid.lastIndexOf(':f') + 2) - first; time.set(k, (time.get(k) ?? 0) + ms) }
    // each picture against its neighbour, after the first third, when the card has woken up
    const bare = [], more = []
    for (let k = Math.floor(n / 6) * 2; k + 1 < n; k += 2) if (time.has(k) && time.has(k + 1)) { bare.push(time.get(k + 1)); more.push(time.get(k) - time.get(k + 1)) }
    return { bare: mid(bare), cost: mid(more), each, warm }
  } finally {
    back.trackTimestamp = false
    show(true)
  }
}

/**
 * Behind the loading screen, once for each graphics card: thins the thing until it costs no more than `budget` ms.
 * cost() from costOf(); apply(amount) 1 = all of it, 0 = none; least: below this it is not worth having, so none
 * keep: a name for this card, preset and size, so that the next visit does not time it again
 */
export async function fitTo({ budget, cost, apply, least = 0.25, keep, tries = 5 }) {
  const from = performance.now(), key = 'fitted:' + keep
  try {
    const kept = keep && localStorage.getItem(key)
    if (kept) { apply(+kept); return { amount: +kept, kept: true } }
  } catch {}
  let amount = 1, last
  for (let i = 0; i < tries; i++) {
    apply(amount)
    last = await cost()
    if (last.cost <= budget) break
    const next = (amount * 0.85 * budget) / last.cost
    if (i === tries - 1 || next < least / 2 || amount === least) { amount = 0; apply(0); break }
    amount = Math.max(least, next)
  }
  try { if (keep) localStorage.setItem(key, amount) } catch {}
  return { ...last, amount, took: Math.round(performance.now() - from) }
}
