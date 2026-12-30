// While people play: is a whole picture too dear for this graphics card, the game goes down a step, and up again when there is room.
// fitTo() in budget.js decides once, behind the loading screen. A battle that grows, or a camera that goes far out, needs this one.
//
//   const ladder = createLadder({ steps: 3 })                      // 0 = everything, 3 = the thriftiest
//   const watch = watchPictures(renderer, (ms) => ladder.hear(ms))
//   each picture:  watch.begin(); draw(); watch.end(); apply(ladder.step)
//
// Order the steps by what people notice, not by what they save: first what a blind judge could not see. Let what stands in the picture change over
// a few seconds and a few at a time, never all at once.

/**
 * budget  milliseconds of the card for one whole picture. room: only below this share of it a step back up is tried, as the step up costs more again
 * calm    so many good readings in a row before that. If the step up was too much at once, it waits twice as long the next time (`most` readings at
 *         the longest), so nothing flickers to and fro. When it has held for as long, the next battle starts from `calm` again
 */
export function createLadder({ budget = 14, steps, room = 0.55, calm = 6, most = 900 } = {}) {
  if (!(steps > 0)) throw new Error('createLadder: how many steps are there?')
  let good = 0, wait = calm, held = -1 // held: good readings since the last step up; -1: that one is settled
  const L = {
    step: 0,
    /** One reading, in milliseconds. Gives back the step that counts from now on */
    hear(ms) {
      if (!(ms > 0)) return L.step // no picture was drawn, or no clock: that says nothing
      if (ms > budget) {
        good = 0
        if (L.step < steps) { if (held >= 0) wait = Math.min(most, wait * 2); held = -1; L.step++ }
        return L.step
      }
      if (held >= 0 && ++held > wait) { held = -1; wait = calm }
      if (L.step && ms < budget * room) { if (++good >= wait) { good = 0; held = 0; L.step-- } } else good = 0
      return L.step
    },
  }
  return L
}

/**
 * Times whole pictures on the card itself, all the time, and nearly for free: one question is under way at once, and nobody waits for the answer.
 * tell(ms) gets the middle one of `of` pictures. Only WebGLRenderer, and one watch for each. `works` is false where the card has no clock that can be trusted
 * (many browsers, all Macs): then stay on step 0 or let the player choose. For WebGPU take three's own `trackTimestamp`.
 */
export function watchPictures(renderer, tell, { of = 40, skip = 10 } = {}) {
  const gl = renderer.getContext(), list = []
  let ext, open = null, busy = null, left = skip
  const find = () => { // as in budget.js: Apple's clock counts twice, and software has none worth the name
    const name = gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER)
    ext = /apple|swiftshader|llvmpipe/i.test(name) ? null : gl.getExtension('EXT_disjoint_timer_query_webgl2')
    open = busy = null; list.length = 0; left = skip
  }
  find()
  gl.canvas?.addEventListener?.('webglcontextrestored', find)
  return {
    get works() { return !!ext },
    /** After a step, a new size or a new view: the next pictures say nothing yet */
    forget() { list.length = 0; left = skip },
    begin() {
      if (!ext) return
      if (busy && gl.getQueryParameter(busy, gl.QUERY_RESULT_AVAILABLE)) {
        const ms = gl.getQueryParameter(busy, gl.QUERY_RESULT) / 1e6, broken = gl.getParameter(ext.GPU_DISJOINT_EXT)
        gl.deleteQuery(busy); busy = null
        if (!broken && left-- <= 0) list.push(ms)
        if (list.length >= of) { const mid = list.sort((a, b) => a - b)[of >> 1]; list.length = 0; tell(mid) }
      }
      if (!busy && !open && !gl.getQuery(ext.TIME_ELAPSED_EXT, gl.CURRENT_QUERY)) gl.beginQuery(ext.TIME_ELAPSED_EXT, (open = gl.createQuery()))
    },
    end() { if (open) { gl.endQuery(ext.TIME_ELAPSED_EXT); busy = open; open = null } },
  }
}
