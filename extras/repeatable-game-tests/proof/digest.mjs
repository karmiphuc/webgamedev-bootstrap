// The course of a battle as one number. game.mjs feeds everything that counts into this: numbers to the last bit, words by their letters
export function digest() {
  let h = 2166136261
  const bits = new Float64Array(1), words = new Uint32Array(bits.buffer)
  const mix = n => { h = Math.imul(h ^ n, 16777619); h ^= h >>> 13 }
  return {
    add(...list) { for (const v of list) if (typeof v === 'string') for (let i = 0; i < v.length; i++) mix(v.charCodeAt(i)); else { bits[0] = Number(v ?? -1e300); mix(words[0]); mix(words[1]) } },
    value: () => h >>> 0,
  }
}
