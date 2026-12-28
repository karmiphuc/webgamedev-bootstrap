---
name: living-terrain
description: Photoreal ground cover for a Three.js WebGPU game - millions of grass blades that thin out without a visible line, land that is green where water gathers, thousands of shrubs, light moods, and a lab that measures and proves it. Use when the user asks for realistic terrain, real grass, "ground like a photo", or says that the ground looks flat, bald, painted or repetitive in a Three.js game with a camera from walking height to a commander's height. Take only the parts the game lacks. Not for WebGL-only games, pixel art, stylised or low-poly looks, or indoor scenes.
---

# Living terrain

## What makes ground look real

Say these to yourself before you write a line. They matter more than any texture.

1. **Water decides.** Green gathers in gullies, dry ridges stay straw. `moisture()` works it out from the heights. Random green spots look random.
2. **One colour for ground and grass.** Both ask the same function for their colour. Then nobody sees where the last blade stands.
3. **Thin out, never switch off.** Each blade has its own rank and goes at its own distance; those that stay grow wider. Bare spots work the same way: blade by blade.
4. **No clean holes.** Land that nobody sweeps has stubble and weeds. A smooth-edged bare patch is the first thing a player points at. Give naked ground (1) only to yards, roads and craters; fields get 0.3 to 0.7.
5. **Nothing thinner than a pixel.** A blade is widened to about two pixels, or it sparkles.
6. **Judge at the distance people play at.** Close-ups flatter.

## Before you start

- Look at what the game has. Land, light, trees or grass of its own that work stay. In a game with its own ground, take `grass.js` and nothing else.
- It needs `WebGPURenderer` and TSL (`three/webgpu`). Tried with three 0.187 and 0.188. The kit's own `three` preset is pinned to 0.180 with the WebGL renderer: **not tried there.** Say so, and ask before you change a renderer.
- Keep the old look behind a switch (such as `?grass=old`) until the owner has chosen. You need it for old-against-new anyway.

- **Speed is a requirement, with a number.** Agree on it with the owner before you wire anything in: how many milliseconds of a picture may the ground cost, and on which graphics card? Without an answer take 1.67 ms, a tenth of a picture at 60 a second. Then:
  1. Build in `budget.js` first. It times the card behind the loading screen and thins the grass until it fits, or turns it off.
  2. Write a test that fails over the budget, on whatever card it runs. It must also fail when the clock sees nothing.
  3. Time a slow card, not only the owner's. Many PCs have a second, tiny one: `--force_low_power_gpu --force-low-power-gpu --enable-unsafe-webgpu --ignore-gpu-blocklist` for Chrome on Windows.
  4. Draw half the blades, then a quarter, and look. Stop at the last one that looks the same.

## The parts

Copy what you need from `src/` into the game; they use the game's own `three`.

| File | Gives | Needs |
| --- | --- | --- |
| `noise.js` | noise, the same on every computer | - |
| `land.js` | `bakeLand()`: heights, moisture, cover, planting, shade. No three.js, so run it in a worker: 2048 x 2048 takes seconds | `noise.js` |
| `grass.js` | `createGrass()` | `noise.js` |
| `budget.js` | `costOf()` milliseconds of the card for any part of a scene, `fitTo()` thins it until it fits | three's `WebGPURenderer` |
| `ground.js` | a ground of scanned surfaces, for a world that has none | `grass.js` |
| `plants.js` | shrubs and trees in four levels of detail | - |
| `moods.js` | noon, golden, monsoon, night: light, haze and grass colours that belong together | `grass.js` |

`example/` puts all of them together: `hill.js` describes a land, `main.js` draws it.

## Grass in a game that has its own ground

```js
const grass = createGrass({
  land: { heights, count, step, half, cover, diagonal: 'sw-ne' }, // heights: count x count, `step` metres apart
  colour: (xz, c) => groundColourAt(xz),                          // TSL. The ground's own colour, without its finest detail
  sun, density: 46, width: 0.0103, reach: 270,
  lit: 'soft', lights: [sunLight],                                // the sun and its shadow for each pixel
  sky: (normal) => skyLightOn(normal),                            // TSL. All other light, for each point of a blade
  lamps: () => explosionLights,
})
scene.add(grass.group)
grass.update(camera, heightOfThePictureInPixels, seconds, { focus }) // every picture, before drawing
grass.press(x, z, 2.4)                                               // a foot or a wheel: it lies down and rises again
grass.low([{ x, z, r }])                                             // rocks and other things that must be seen
grass.set({ amount: 0.5, reach: 200 })                               // less of it, at any time
grass.changed(i0, j0, i1, j1)                                        // after a crater changed heights or cover there
```

`cover` has four bytes for each point: how green, how much grass, how tall, how light. Fill it from the rules the game already has for roads, yards, water and cliffs.

What goes wrong, in the order it usually does:

- **Grass floats or sinks on slopes:** `diagonal` must be the way the ground's squares are cut into triangles (`'none'` if they are not).
- **Too dark:** the game is lit by an environment picture. Use `lit: 'soft'` and read that picture in `sky` (`pmremTexture(scene.environment, normal, 1)`). `'standard'` looks the same and costs three times as much.
- **A desert turns into a lawn:** keep the game's own settings for how much grows where. For sparse land choose patches first, then thin the grass in them.
- **Black grass:** a varying that is set inside an `If` arrives as nothing. Set it after the branch.
- **The meadow has pale holes:** the ground's scan has bare spots of its own, and `colour` copies them. Pull it half way to the scan's average (a high mip level).
- **Smears with temporal smoothing (TRAA):** everything with its own `positionNode` has to set `positionPrevious`. These parts do; the game's own may not. MSAA and TRAA cannot be used together.
- **Feet and small rocks disappear:** players must read units. `press()` under units that stand still, too, not only when they step, and give the rocks to `low()`.
- **The numbers make no sense:** below zero, or nearly nothing? A card slows its clock when it has nothing to do, three draws a scene only once for each frame it counts, and Apple's cards count overlapping work twice. `costOf()` minds all three. Do not write your own.

## Prove it

Everything that draws waits for its turn at the screen, with the same lock as `repeatable-game-tests`.

```sh
npm ci && node tools/assets.mjs      # once: about 95 MB of CC0 scans from Poly Haven, not in Git. Needs ffmpeg
node tools/land-check.mjs            # the land's rules and their faults. No browser, half a second
node tools/lab.mjs serve             # look at it yourself
node tools/lab.mjs shots             # four pictures, measured against example/expected.json
node tools/lab.mjs prove             # plants four faults. Do this before you trust `shots`
node tools/lab.mjs sparkle aa=traa   # flicker against the same picture with four times the points
node tools/lab.mjs pan               # speed in a window that shows; leave the computer alone meanwhile
```

In a game, do this:

1. The same four cameras, old and new: walking height, a unit's height, the usual play height, the highest.
2. Open the pictures. A count of blades that is right says nothing: grass three metres below the ground has the right count.
3. Give a fresh agent only the pairs, shuffled and unnamed, and ask for the better one and for every flaw in both. Mend what it finds, or say that you did not.
4. Speed by timestamps on the graphics card (`trackTimestamp`), variants shuffled within one page, without a limit on pictures a second. Time from picture to picture is not enough: where the processor is the slower one, it hides what the card does. Open the pictures of the very version you measured: a broken one can be fast.
5. Say what you did not look at.

## What was tried, and what was not

Measured on one PC (Radeon RX 9070 XT, Windows, Chrome 159, 2560 x 1440 unless noted), 28 December 2026.

| | Result |
| --- | --- |
| The example, 20 seconds of panning and zooming | 144 pictures a second (the screen's limit), longest gap 8.5 ms |
| Planted faults | 4 of 4 found, nothing found where none was planted |
| Flicker against four times the points, aim 1.5 or less | MSAA 2.1 and 1.7: **missed**. TRAA 0.87 and 0.69: met, for 11 to 14 % less fine detail |
| Grass alone in an existing game, Radeon RX 9070 XT, 2560 x 1440 | 0.6 to 0.7 ms near the ground, 0.25 ms from the usual play height. The first version cost 3.2 ms |
| The same on an Apple M4, 1920 x 1080 | fitted to a third of the blades: 1.4 ms. All of the first version took 10 ms |
| The same on the graphics chip inside a Ryzen 9800X3D | 36 ms, so the game turned it off by itself |
| Shuffled pairs from that game, one fresh judge | better in 3 of 4 views, no difference in the highest. The judge saw a version before the last mends |

So use TRAA where the game can.

**Not tried:** a phone. Ghosts behind moving units with TRAA. Craters in a running fight. Panning in the three other moods. The kit's own `three` preset.

**Known to be weak:** from very high up it adds nothing. Small rocks vanish in tall grass, and units that stand deep in it lose part of their feet. Bare soil looks slightly purple in the monsoon. There are two kinds of plants only; bamboo and palms are missing.
