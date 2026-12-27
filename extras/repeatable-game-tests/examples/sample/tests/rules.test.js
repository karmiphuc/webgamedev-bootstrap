import assert from 'node:assert/strict'
import test from 'node:test'
import { createRiver } from '../src/rules.js'

const play = (seed, seconds) => { const r = createRiver(seed); for (let i = 0; i < seconds * 60; i++) r.step(1 / 60); return r }
test('the same seed gives the same game', () => assert.deepEqual(JSON.stringify(play(5, 60)), JSON.stringify(play(5, 60))))
test('people are carried over, and nobody rides in a full boat', () => {
  const r = play(5, 60)
  assert.ok(r.carried > 10)
  for (const b of r.boats) assert.ok(b.load <= 4)
})
