import { createRiver } from './rules.js'

const canvas = document.getElementById('field'), pen = canvas.getContext('2d'), count = document.getElementById('count')
const seed = Number(new URLSearchParams(location.search).get('seed')) || Date.now()
const colors = ['#e8b04a', '#d9695f', '#7fb77e', '#6fa3d8', '#c58bd1']

const game = {
  river: createRiver(seed),
  turn: 0,
  reset(seed) { this.river = createRiver(seed); this.turn = 0; this.last = undefined },
  draw() {
    const { river } = this
    pen.setTransform(1, 0, 0, 1, 0, 0)
    pen.fillStyle = '#2f6d80'
    pen.fillRect(0, 0, 960, 540)
    pen.translate(480, 270)
    pen.rotate(this.turn)
    pen.fillStyle = '#5d8a4a'
    pen.fillRect(-480, -270, 110, 540)
    pen.fillRect(370, -270, 110, 540)
    for (const side of [0, 1]) for (let i = 0; i < river.waiting[side]; i++) {
      pen.fillStyle = '#f3e3c7'
      pen.fillRect((side ? 385 : -465) + i % 5 * 14, -200 + Math.floor(i / 5) * 16, 8, 10)
    }
    for (const b of river.boats) {
      pen.fillStyle = colors[b.lane]
      pen.fillRect(-350 + b.at * 640, -190 + b.lane * 80, 60, 26)
      pen.fillStyle = '#fff'
      for (let i = 0; i < b.load; i++) pen.fillRect(-342 + b.at * 640 + i * 12, -184 + b.lane * 80, 7, 9)
    }
    count.textContent = `${river.carried} carried over, ${river.waiting[0] + river.waiting[1]} waiting`
  },
  // Your hand on the first boat: the mouse is taken until Esc
  take() { canvas.requestPointerLock()?.catch?.(() => {}) },
}
canvas.addEventListener('click', () => game.take())
addEventListener('mousemove', e => { if (document.pointerLockElement === canvas) game.river.steer = Math.max(-1, Math.min(1, game.river.steer + e.movementX / 200)) })

window.game = game
requestAnimationFrame(function loop(now) {
  game.river.step(Math.min(.05, (now - (game.last ?? now)) / 1000))
  game.last = now
  game.draw()
  requestAnimationFrame(loop)
})
