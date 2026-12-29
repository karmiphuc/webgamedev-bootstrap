// The store of the compact-game-audio skill, without a browser: a stand-in for AudioBuffer is enough for its rules.
import assert from "node:assert/strict";

globalThis.AudioBuffer = class {
  constructor(o) {
    Object.assign(this, o);
    this.sides = Array.from({ length: o.numberOfChannels }, () => new Float32Array(o.length));
  }
  getChannelData(c) {
    return this.sides[c];
  }
};
const { CompactAudio } = await import("../template/.claude/skills/compact-game-audio/assets/compact-audio.js");
const sound = (length, value = 0.5) => {
  const b = new AudioBuffer({ length, numberOfChannels: 1, sampleRate: 1000 });
  b.getChannelData(0).fill(value);
  return b;
};
const bank = new CompactAudio({ hotBytes: 1000 });
let n = 0;
const promise = (ok, what) => (assert.ok(ok, what), n++);

for (const k of ["a", "b", "c"]) bank.put(k, sound(100)); // 400 bytes each when laid out
promise(bank.packedBytes === 600 && bank.hotBytes === 0, "half the memory while nothing plays");
promise(bank.get("none") === null && bank.duration("a") === 0.1 && bank.hotBytes === 0, "asking for a length lays nothing out");
const a = bank.get("a");
bank.get("b");
bank.get("c");
promise(bank.hotBytes <= 1000 && !bank.hot.has("a"), "what is laid out keeps to its limit");
promise(bank.get("a") === a, "what is still held is used again");
bank.put("a", sound(50, 1.7));
promise(bank.packedBytes === 500 && Math.abs(bank.get("a").getChannelData(0)[3] - 1.7) < 1e-3, "a sound can be replaced, and peaks above 1 do not clip");
bank.put("big", sound(5000));
promise(bank.get("big").length === 5000 && bank.hotBytes <= 1000, "a sound larger than the limit still plays");
for (const k of ["a", "b", "c", "big"]) bank.delete(k);
promise(bank.packedBytes === 0 && bank.hotBytes === 0 && !bank.has("a"), "nothing is left after deleting");
console.log(`The compact audio store keeps its ${n} promises`);
