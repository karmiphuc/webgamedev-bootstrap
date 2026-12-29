// Keeps decoded sounds with 16 bits a sample and lays one out as an AudioBuffer when it is played.
// No dependencies. Works wherever AudioBuffer has a constructor and WeakRef exists (all current browsers).

/** @typedef {{ parts: Int16Array[], length: number, rate: number, peak: number }} Packed */

/** 16 bits, scaled to the loudest sample of this sound, so that quiet recordings lose no precision and peaks above 1 do not clip.
 * @param {AudioBuffer} b @returns {Packed} */
export function pack(b) {
  let peak = 0;
  for (let c = 0; c < b.numberOfChannels; c++) {
    const d = b.getChannelData(c);
    for (let i = 0; i < d.length; i++) {
      const v = d[i] < 0 ? -d[i] : d[i];
      if (v > peak) peak = v;
    }
  }
  const k = peak > 0 ? 32767 / peak : 0,
    parts = [];
  for (let c = 0; c < b.numberOfChannels; c++) {
    const d = b.getChannelData(c),
      o = new Int16Array(d.length);
    for (let i = 0; i < d.length; i++) o[i] = Math.round(d[i] * k);
    parts.push(o);
  }
  return { parts, length: b.length, rate: b.sampleRate, peak };
}

/** @param {Packed} p @returns {AudioBuffer} */
export function unpack(p) {
  const b = new AudioBuffer({ length: p.length, numberOfChannels: p.parts.length, sampleRate: p.rate }),
    k = p.peak / 32767;
  p.parts.forEach((s, c) => {
    const d = b.getChannelData(c);
    for (let i = 0; i < d.length; i++) d[i] = s[i] * k;
  });
  return b;
}

const floatBytes = (b) => b.length * b.numberOfChannels * 4;
const packedBytes = (p) => p.length * p.parts.length * 2;

export class CompactAudio {
  /** @param {{ hotBytes?: number }} [o] hotBytes: how much stays laid out, ready to play. Take it from the audit, not from a guess. */
  constructor({ hotBytes = 20e6 } = {}) {
    this.hotLimit = hotBytes;
    /** what the packed sounds hold, all the time */ this.packedBytes = 0;
    /** what is laid out besides, at most hotLimit */ this.hotBytes = 0;
    /** @type {Map<string, Packed>} */ this.packs = new Map();
    /** @type {Map<string, AudioBuffer>} the last ones played, latest at the end */ this.hot = new Map();
    /** @type {Map<string, WeakRef<AudioBuffer>>} laid out once and maybe still sounding */ this.alive = new Map();
  }
  /** After decodeAudioData. Do not keep the AudioBuffer yourself, or nothing is saved. */
  put(key, buffer) {
    this.delete(key);
    const p = pack(buffer);
    this.packs.set(key, p);
    this.packedBytes += packedBytes(p);
  }
  has(key) {
    return this.packs.has(key);
  }
  /** seconds; does not lay the sound out */
  duration(key) {
    const p = this.packs.get(key);
    return p ? p.length / p.rate : 0;
  }
  /** The sound for AudioBufferSourceNode.buffer, or null. Ask for it each time it is played.
   * @returns {AudioBuffer | null} */
  get(key) {
    const p = this.packs.get(key);
    if (!p) return null;
    let b = this.hot.get(key) ?? this.alive.get(key)?.deref();
    if (!b) this.alive.set(key, new WeakRef((b = unpack(p))));
    this.#cool(key);
    this.hot.set(key, b);
    this.hotBytes += floatBytes(b);
    for (const k of this.hot.keys()) {
      if (this.hotBytes <= this.hotLimit) break;
      this.#cool(k);
    }
    return b;
  }
  /** What sounds just now sounds on to its end. */
  delete(key) {
    const p = this.packs.get(key);
    if (!p) return;
    this.packs.delete(key);
    this.packedBytes -= packedBytes(p);
    this.#cool(key);
    this.alive.delete(key);
  }
  #cool(key) {
    const b = this.hot.get(key);
    if (!b) return;
    this.hot.delete(key);
    this.hotBytes -= floatBytes(b);
  }
}
