// Speed is a requirement with a number. This measures what one part of a scene costs, and thins it until it fits its budget.
// Runs in the page. For three's WebGPURenderer and WebGLRenderer. A game may copy this file and import it; frame.mjs uses it as well.

/**
 * What `show(false)` saves in one picture, in milliseconds of the graphics card. Pictures with and without the thing take turns in one
 * unbroken run: a card slows its clock as soon as it has nothing to do, and would then seem to need longer for one of the two.
 *
 * renderer        three's renderer
 * draw()          draws one whole picture. Not only the scene: also what the game does to it afterwards
 * show(on)        switches the thing on or off. Leave it out to time the whole picture
 * seconds         how long it may take, about
 * returns { cost, bare, noise, cpu, cpuBare, each, by, masked }
 *   cost, bare    ms of the card for the thing, and for the picture without it. noise: how far such numbers can be off
 *   cpu, cpuBare  the same for the processor, without the longest pictures. cpuAll, cpuWorst: the whole picture with the thing, mean and longest
 *   by            'card' (its own clock) or 'wall'. The wall counts the processor's share as well.
 *                 masked: by the wall, and the processor was the slower one, so cost is only a lower limit
 */
export async function costOf({ renderer, draw, show = () => {}, seconds = 0.35 }) {
  const mid = (list) => [...list].sort((x, y) => x - y)[list.length >> 1] ?? 0
  // the clock in the page has coarse steps: the mean of the middle half is finer than the middle one
  const mean = (list) => { const s = [...list].sort((x, y) => x - y).slice(list.length >> 2, Math.ceil(list.length * 0.75)); return s.reduce((a, b) => a + b, 0) / (s.length || 1) }
  const spread = (list) => { const m = mid(list); return list.length > 2 ? (1.86 * mid(list.map((v) => Math.abs(v - m)))) / Math.sqrt(list.length) : Infinity }
  const clock = renderer.isWebGLRenderer ? webgl(renderer) : webgpu(renderer), cpus = { true: [], false: [] }
  const picture = (on) => { show(on); clock.before(); const t = performance.now(); draw(); cpus[on].push(performance.now() - t); clock.after() }
  try {
    picture(true); picture(false) // programs are made with the first pictures
    await clock.wait()
    const from = performance.now()
    picture(true); picture(false)
    await clock.wait()
    const each = (performance.now() - from) / 2, room = (seconds * 1000) / each
    cpus.true.length = cpus.false.length = 0
    const cpu = () => ({ cpu: mean(cpus.true) - mean(cpus.false), cpuBare: mean(cpus.false), cpuAll: cpus.true.reduce((a, b) => a + b, 0) / (cpus.true.length || 1), cpuWorst: Math.max(0, ...cpus.true) })
    if (clock.precise) {
      const n = Math.max(8, Math.min(48, Math.round(room))) & ~1
      clock.start()
      for (let i = 0; i < n; i++) picture(i % 2 === 0)
      const time = await clock.read()
      // each picture against its neighbour, after the first third, when the card has woken up
      const bare = [], more = []
      for (let k = Math.floor(n / 6) * 2; k + 1 < n; k += 2) if (time[k] >= 0 && time[k + 1] >= 0) { bare.push(time[k + 1]); more.push(time[k] - time[k + 1]) }
      if (more.length > 1) return { cost: mid(more), bare: mid(bare), noise: spread(more), ...cpu(), each, by: 'card', masked: false }
    }
    // Without a clock on the card that can be trusted: long runs by the clock on the wall. The best of a few, as other programs only add
    const n = Math.max(3, Math.min(40, Math.round(room / 6))), bare = [], full = []
    const run = async (on) => { const t = performance.now(); for (let i = 0; i < n; i++) picture(on); await clock.wait(); return (performance.now() - t) / n }
    for (let i = 0; i < 3; i++) { bare.push(await run(false)); full.push(await run(true)) }
    const low = Math.min(...bare), c = cpu()
    return { cost: Math.min(...full) - low, bare: low, noise: Math.max(mid(bare) - low, mid(full) - Math.min(...full)), ...c, each, by: 'wall', masked: c.cpuAll > 0.7 * Math.min(...full) || c.cpuBare > 0.7 * low }
  } finally {
    clock.stop()
    show(true)
  }
}

// three's own clock changed with nearly every version and leaves out compute passes. So each pass gets its two marks here
function webgpu(renderer) {
  const { info } = renderer, nodeFrame = renderer._nodes?.nodeFrame, device = renderer.backend.device
  if (!device) throw new Error('budget.js: this WebGPURenderer runs on WebGL 2 here, which cannot be timed')
  const SIZE = 4096, own = Object.getOwnPropertyDescriptor(device, 'createCommandEncoder')
  let sets = [], owner = [], pictures = 0, on = false
  const mark = (d) => {
    const i = owner.push(pictures) - 1, at = (i * 2) % SIZE
    if (!at) sets.push(device.createQuerySet({ type: 'timestamp', count: SIZE }))
    return Object.create(d ?? {}, { timestampWrites: { value: { querySet: sets.at(-1), beginningOfPassWriteIndex: at, endOfPassWriteIndex: at + 1 } } })
  }
  const stop = () => { if (!on) return; on = false; own ? Object.defineProperty(device, 'createCommandEncoder', own) : delete device.createCommandEncoder }
  return {
    // Apple's cards work on the shapes of one picture and the pixels of another at once, and their clock counts that time twice
    precise: device.features.has('timestamp-query') && device.adapterInfo?.vendor !== 'apple',
    wait: () => device.queue.onSubmittedWorkDone(),
    // Three draws a pass once for each frame it counts, and counts them itself only once for each picture on the screen
    before() { if (nodeFrame) { nodeFrame.update(); info.frame = nodeFrame.frameId } },
    after() { pictures++ },
    start() {
      sets = []; owner = []; pictures = 0; on = true
      const make = device.createCommandEncoder
      device.createCommandEncoder = (...how) => {
        const e = make.apply(device, how)
        for (const pass of ['beginRenderPass', 'beginComputePass']) { const begin = e[pass]; e[pass] = (d) => begin.call(e, on ? mark(d) : d) }
        return e
      }
    },
    async read() {
      stop()
      const time = Array(pictures).fill(-1)
      for (const [n, set] of sets.entries()) {
        const first = (n * SIZE) / 2, count = Math.min(SIZE, (owner.length - first) * 2), size = count * 8
        const raw = device.createBuffer({ size, usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC }), out = device.createBuffer({ size, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ })
        const e = device.createCommandEncoder()
        e.resolveQuerySet(set, 0, count, raw, 0); e.copyBufferToBuffer(raw, 0, out, 0, size); device.queue.submit([e.finish()])
        await out.mapAsync(GPUMapMode.READ)
        const t = new BigInt64Array(out.getMappedRange())
        for (let i = 0; i < count; i += 2) { const k = owner[first + i / 2]; if (k < pictures) time[k] = Math.max(0, time[k]) + Math.max(0, Number(t[i + 1] - t[i]) / 1e6) }
        raw.destroy(); out.destroy(); set.destroy()
      }
      return time
    },
    stop,
  }
}

function webgl(renderer) {
  const gl = renderer.getContext(), ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'), name = gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER)
  let queries = [], on = false
  return {
    precise: !!ext && !/apple|swiftshader|llvmpipe/i.test(name),
    async wait() { gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)) },
    before() { if (on && !gl.getQuery(ext.TIME_ELAPSED_EXT, gl.CURRENT_QUERY)) { const q = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, q); queries.push(q) } else if (on) queries.push(null) },
    after() { if (on && queries.at(-1)) gl.endQuery(ext.TIME_ELAPSED_EXT) },
    start() { queries = []; on = true; gl.getParameter(ext.GPU_DISJOINT_EXT) },
    async read() {
      on = false
      const until = performance.now() + 3000, last = queries.filter(Boolean).at(-1)
      while (last && !gl.getQueryParameter(last, gl.QUERY_RESULT_AVAILABLE) && performance.now() < until) await new Promise((r) => setTimeout(r, 4))
      const broken = gl.getParameter(ext.GPU_DISJOINT_EXT)
      const time = queries.map((q) => (q && !broken && gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE) ? gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6 : -1))
      for (const q of queries) if (q) gl.deleteQuery(q)
      return time
    },
    stop() { on = false },
  }
}

/**
 * Behind the loading screen, once for each graphics card: thins a thing until it costs no more than `budget` ms.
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
