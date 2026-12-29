---
name: compact-game-audio
description: Cuts the memory that sounds take in a browser game or any Web Audio app by up to half, without a loss anyone can hear, and measures it first. Use whenever decoded audio, AudioBuffers, sound effects or a sound bank take too much memory, when a page or tab crashes or reloads on a phone while sounds load, when a sound memory budget is full and new sounds do not fit, when someone wants to compress or optimise game sounds "lossless", or wonders why small ogg or mp3 files use so much RAM. Also use when building a sound bank for a three.js, Phaser, PixiJS or plain canvas game with more than some 20 MB of decoded sounds.
---

# Compact game audio

A small `.ogg` or `.mp3` becomes 32-bit floats once `decodeAudioData` has run: 4 bytes × channels × sample rate × seconds. One minute of stereo at 48 kHz takes 23 MB, whatever the file weighed. A game that decodes all its effects at the start pays for every one of them all the time, though only a few sound at once.

So keep each decoded sound with 16 bits a sample and lay it out as floats only when it is played. That halves the resting memory. The files, their quality settings and the download stay as they are.

## 1. Measure first

```sh
node <skill>/scripts/audit.mjs public/assets --hot 20
```

`<skill>` is the folder of this file.

It decodes every file in a real Chromium and prints the memory now and packed, the worst rounding loss, the time to lay a sound out with the slowest by name, the largest sounds, stereo files with the same sound on both sides, and files that fail. Use the project's own sample rate (`--rate`); decoding resamples to it. If the project decodes only some sounds, or some at another rate, run it on those folders apart, or the total is not the one of the game.

Then decide:

- **Below some 20 MB decoded:** leave it. The gain is not worth more code.
- **Music and long ambience at the top of the list:** stream them with an `<audio>` element and `createMediaElementSource`. Nothing then needs to be decoded as a whole. This beats packing, unless the loop must be free of a gap.
- **Same sound on both sides:** make those files mono. That halves them, and nothing is lost.
- **Many effects:** pack them, below.

## 2. Pack

Copy `<skill>/assets/compact-audio.js` into the project (plain JavaScript with JSDoc types; turn it into the project's language and style if it has one). In a game from this kit it belongs in `src/app/`, as TypeScript, used by `src/app/audio.ts`; the simulation never touches it. Then:

```js
const bank = new CompactAudio({ hotBytes: 20e6 });
bank.put('shot', await ctx.decodeAudioData(bytes)); // when loading
source.buffer = bank.get('shot'); // each time it is played
```

Three things make it work, so keep them when adapting it to a bank that is there already:

- **Scale to the loudest sample of each sound**, not to 1. Quiet recordings keep their precision, and decoded peaks above 1 do not clip.
- **Keep the last ones laid out, up to a fixed size.** Without it every footstep is laid out anew; without a limit the memory creeps back to where it was.
- **Use again what still sounds** (the `WeakRef`). A buffer that has left the hot set may still be playing; laying it out again would hold it twice.

Look for whatever else holds an `AudioBuffer`: a cache of loops, a variable at module level, a `Map` in the loader. One forgotten reference to each buffer and nothing is saved. Ask for durations with `bank.duration(key)`, which lays nothing out.

Choose `hotBytes` so that what sounds at once in the busiest moment fits. Loops that play are held by their source nodes even when they have left the hot set, so they can come on top of the limit; count them in when stating the total.

## 3. Prove it

- Run the audit again, or read `packedBytes + hotBytes` in the running game, and give both numbers, before and after.
- **Loss:** report the worst figure in dB. Rounding is usually 70 dB or more under the sound itself (the worst of 599 effects of a shooter). Do not call it lossless without saying this: it is not the same bit for bit, it cannot be heard. If a sound comes out above -60 dB, look at it: mostly it is a nearly silent file with one loud click.
- **Time:** the middle is usually around 0.1 ms, but name the slowest. A sound that takes several ms belongs to loading, not to the middle of a fight: call `bank.get(key)` once beforehand, or stream it.
- Put a limit on the memory into the project's tests, a little above the new total, so that it does not grow back unseen.
- Listen, or have the user listen. Numbers find faults, ears judge.

If a measure answers exactly 0 or -Infinity, suspect the measure (a search for the worst case that begins at 0 never finds a negative number of dB).

## What not to do

- **Do not lower the sample rate of bright sounds to save more.** Browsers may fill in between samples in a simple way, and sounds with much above 5 kHz can get a hiss. Dull ones (far thunder, wind, rumble) are fine at half the rate, which halves them once more on top of packing. Compare by ear.
- **Do not encode the files again** for this. It does not change the memory, and each lossy round costs quality.
- **Do not expect a smaller download.** This is about memory while the page runs; say so to the user.

The pattern serves pictures and models too: keep it small, lay it out when needed, keep the last ones ready up to a limit, use again what is still in use.
