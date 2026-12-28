// A made-up pointer lock for scripted runs. The real one traps the desktop's own cursor on Windows, even in headless Chrome.
// As with the real one, the mouse's events go to the locked element and its place stands still while movementX/Y goes on.
// eye.mjs uses it. In any other script that starts Chrome: await context.addInitScript(nolock)   before page.goto.
// Not covered, try them by hand in a normal browser: a refused lock, and Esc.
export const nolock = () => {
  let held = null, at = null, last = null
  const own = new WeakSet()
  // No timer: the engine's timers can stand still
  const set = el => Promise.resolve().then(() => {
    held = el; at = el && last
    document.dispatchEvent(new Event('pointerlockchange', { bubbles: true }))
  })
  Object.defineProperty(Document.prototype, 'pointerLockElement', { configurable: true, get: () => held })
  Element.prototype.requestPointerLock = function () { return set(this) }
  Document.prototype.exitPointerLock = function () { if (held) set(null) }
  const keys = ['bubbles', 'cancelable', 'composed', 'detail', 'view', 'button', 'buttons', 'ctrlKey', 'shiftKey', 'altKey', 'metaKey', 'movementX', 'movementY',
    'deltaX', 'deltaY', 'deltaZ', 'deltaMode', 'pointerId', 'pointerType', 'isPrimary', 'pressure', 'width', 'height']
  for (const type of ['pointermove', 'pointerdown', 'pointerup', 'mousemove', 'mousedown', 'mouseup', 'click', 'dblclick', 'auxclick', 'contextmenu', 'wheel'])
    window.addEventListener(type, e => {
      if (own.has(e)) return
      if (!held) { last = { clientX: e.clientX, clientY: e.clientY, screenX: e.screenX, screenY: e.screenY }; return }
      e.stopImmediatePropagation()
      const init = { ...at }
      for (const k of keys) if (e[k] !== undefined) init[k] = e[k]
      const copy = new e.constructor(type, init)
      own.add(copy)
      if (!held.dispatchEvent(copy)) e.preventDefault()
    }, { capture: true, passive: false })
}
