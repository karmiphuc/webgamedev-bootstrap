// The rules: no browser, no clock, no dice but its own. The same seed always gives the same game.
export function createRiver(seed) {
  let x = seed >>> 0 || 1
  const dice = () => (x = Math.imul(x, 48271) % 2147483647 >>> 0) / 4294967296
  const boats = Array.from({ length: 5 }, (_, i) => ({ lane: i, at: dice(), way: i % 2 ? 1 : -1, load: 0, rest: 0 }))
  const river = { time: 0, waiting: [6, 6], carried: 0, boats, steer: 0 }
  river.step = dt => {
    river.time += dt
    for (const side of [0, 1]) if (dice() < dt * .8) river.waiting[side]++
    for (const b of boats) {
      if (b.rest > 0) { b.rest -= dt; continue }
      const current = Math.sin(river.time * .5 + b.lane) * .02
      b.at += b.way * dt * (.12 + b.lane * .01 + current + (b.lane === 0 ? river.steer * .1 : 0))
      if (b.at < 0 || b.at > 1) {
        const side = b.at < 0 ? 0 : 1
        b.at = side
        river.carried += b.load
        b.load = Math.min(4, river.waiting[side])
        river.waiting[side] -= b.load
        b.way = side ? -1 : 1
        b.rest = .5 + b.load * .25
      }
    }
  }
  return river
}
