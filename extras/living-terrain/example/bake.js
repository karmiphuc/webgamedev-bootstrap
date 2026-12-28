// The land is worked out beside the page, so that nothing stands still meanwhile.
import { bakeLand } from '../src/land.js'
import * as hill from './hill.js'
onmessage = ({ data: { kinds, sun, seed } }) => {
  const { heightAt, wetAt, ...land } = bakeLand({ size: 2048, seed, sun, kinds, height: hill.height, bare: hill.bare, burnt: hill.burnt, tall: hill.tall, wetter: hill.wetter, plant: hill.plant })
  postMessage(land, [land.heights.buffer, land.cover.buffer, land.soil.buffer])
}
