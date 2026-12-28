// Runs in the page before the game does. Finds three's scenes and renderer by itself, holds the game's clock, and hides parts while a picture is drawn.
(() => {
  const F = (window.__frame = { scenes: [], renderer: null, drawn: 0, shadows: 0, area: 0, hidden: new Set(), held: false }), raf = window.requestAnimationFrame.bind(window), cancel = window.cancelAnimationFrame.bind(window), now = performance.now.bind(performance), date = Date.now
  let queue = new Map(), id = 1e9, still = 0, day = 0
  // three tells its developer tools about every scene
  const tools = window.__THREE_DEVTOOLS__ ?? (window.__THREE_DEVTOOLS__ = new EventTarget())
  tools.addEventListener('observe', ({ detail }) => { if (detail?.isScene) watch(detail) })
  function watch(scene) {
    F.scenes.push(scene)
    const own = { onBeforeRender: scene.onBeforeRender, onAfterRender: scene.onAfterRender }
    let back = [], depth = 0 // three draws the scene again for each shadow picture, inside the first drawing
    const hook = {
      onBeforeRender(renderer, s, camera, ...more) {
        F.renderer = renderer
        if (depth++ === 0) {
          scene.__drawn = (scene.__drawn ?? 0) + 1; F.drawn++
          const to = renderer.getRenderTarget?.(), c = renderer.domElement
          F.area = Math.max(F.area, to ? to.width * to.height : c.width * c.height) // how many points the largest picture of a scene has
        } else F.shadows++
        for (const part of F.hidden) if (part.visible) { part.visible = false; back.push(part) }
        own.onBeforeRender?.call(scene, renderer, s, camera, ...more)
      },
      onAfterRender(...all) { if (--depth <= 0) { depth = 0; for (const part of back) part.visible = true; back = [] } own.onAfterRender?.apply(scene, all) },
    }
    // the game may set its own later on
    for (const k of Object.keys(hook)) Object.defineProperty(scene, k, { configurable: true, get: () => hook[k], set: (f) => { own[k] = f } })
  }
  window.requestAnimationFrame = (f) => { if (!F.held) return raf(f); queue.set(++id, f); return id }
  window.cancelAnimationFrame = (n) => { if (!queue.delete(n)) cancel(n) }
  F.hold = async () => {
    F.held = true
    for (let i = 0; i < 4; i++) await new Promise((r) => raf(r)) // what was asked for before still comes, and asks again
    still = now(); day = date() - still
  }
  F.release = () => { F.held = false; const all = queue; queue = new Map(); for (const f of all.values()) raf(f) }
  F.now = now
  /** One turn of the game's own loop. ms: how far its clock goes on */
  F.turn = (ms = 0) => {
    still += ms
    const all = queue, real = performance.now
    queue = new Map()
    performance.now = () => still; Date.now = () => Math.round(day + still)
    try { for (const f of all.values()) f(still) } finally { performance.now = real; Date.now = date }
  }
})()
