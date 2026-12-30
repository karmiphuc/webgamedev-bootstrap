---
name: living-terrain
description: Photoreal ground cover for a Three.js game (WebGPU, or WebGL with a camera without perspective) - millions of grass blades that thin out without a visible line, land that is green where water gathers, thousands of shrubs, light moods, and a lab that measures and proves it. Use when the user asks for realistic terrain, real grass, "ground like a photo", or says that the ground looks flat, bald, painted or repetitive in a Three.js game with a camera from walking height to a commander's height. Also when grass is too slow, or hills show waves, stripes or stains. Take only the parts the game lacks. Not for WebGL games with a perspective camera, pixel art, stylised or low-poly looks, or indoor scenes.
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
- **WebGLRenderer and an OrthographicCamera** (strategy, city, tactics)? Take `grass-webgl.js` and read "Grass for WebGLRenderer" below. The rest of this list is for `grass.js`.
- It needs `WebGPURenderer` and TSL (`three/webgpu`). Tried with three 0.187 and 0.188. The kit's own `three` preset is pinned to 0.180 with the WebGL renderer and a camera with perspective: neither `grass.js` nor `grass-webgl.js` fits it as it is. Say so, and ask before you change a renderer.
- Keep the old look behind a switch (such as `?grass=old`) until the owner has chosen. You need it for old-against-new anyway.

- **Speed is a requirement, with a number.** Agree on it with the owner before you wire anything in: how many milliseconds of a picture may the ground cost, and on which graphics card? Without an answer take 1.67 ms, a tenth of a picture at 60 a second. Then:
  1. Build in `budget.js` first, from the kit's `frame-budget` skill (`template/.claude/skills/frame-budget/scripts/`). It times the card behind the loading screen and thins the grass until it fits, or turns it off.
  2. Name the grass in `frame.json` and run that skill's `frame.mjs --check` and `--prove`. It lists what everything else costs, too.
  3. Time a slow card, not only the owner's: `frame.mjs --card slow`.
  4. Draw half the blades, then a quarter, and look. Stop at the last one that looks the same.

## The parts

Copy what you need from `src/` into the game; they use the game's own `three`.

| File | Gives | Needs |
| --- | --- | --- |
| `noise.js` | noise, the same on every computer | - |
| `land.js` | `bakeLand()`: heights, moisture, cover, planting, shade. No three.js, so run it in a worker: 2048 x 2048 takes seconds | `noise.js` |
| `grass.js` | `createGrass()` | `noise.js` |
| `grass-webgl.js` | `createMeadow()`: the same grass for `WebGLRenderer` and an OrthographicCamera. Import it by its own name, it is not in `index.js` | `noise.js` |
| `budget.js`, in the skill `frame-budget` | `costOf()` milliseconds of the card for any part of a scene, `fitTo()` thins it until it fits | three.js |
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

## Grass for WebGLRenderer

```js
import { createMeadow } from './grass-webgl.js'
const meadow = createMeadow({ renderer, ground, land }) // before the first picture and before any warm-up of the shaders. `land` as above
scene.add(meadow.mesh)
meadow.update(scene, camera, seconds)                   // the last thing before every render of the scene that shall show grass. A minimap drawn without it shows the ground alone
meadow.press(x, z, r); meadow.changed(i0, j0, i1, j1); meadow.set({ amount: 0.5, on: true })
```

All numbers are in the game's own units; the defaults fit a man about 1.5 high.

- The land is a square around the origin, and the ground's mesh is not moved or turned: the blades would stay where they were.
- The scene is drawn into a picture first? Give that as the fourth thing to `update`. Drawing into a part of the screen (`setViewport`) does not work: use a picture.
- **Selection rings and decals on the ground vanish under the blades.** Put them on `meadow.layer` alone (`mark.layers.set(meadow.layer)`, with `depthTest: false`): then they are painted into the small picture of the ground, and so onto the grass. The game must not use that layer for anything else (`layer`, 7 unless you say so).
- `createMeadow` and `press` work on the processor: 0.7 s for a cover of 1025 x 1025 points here, 2.3 s for 2049. Keep `coverCount` at 513 or less, and press where units stop, not for every step.
- Lay it over an old meadow only behind a switch, `set({ on })`, until the owner has chosen.

What made it cheap. **These numbers are from the first version, inside Crownvale II** (its ground has a long shader), by the software renderer, against the meadow the game had before:

| Step | Whole picture |
| --- | --- |
| Every blade runs the ground's shader and looks up 14 things for each of its points | 2.3 to 3.9 times |
| Half the blades, a little wider (nearly the same picture) | 1.8 times |
| **The ground drawn once, small; a blade reads its finished colour there with one look.** What depends on the place is baked | 1.13 times |
| **The ground under thick grass reads that small picture, too** | 0.81 times |
| The small picture at a third of the size instead of half (changes the picture by 0.4 of 255) | **0.71 times** |

On the owner's strong PC the whole picture takes 1.4 ms. So look for the dearest shader on the screen first and run it on fewer points; the number of blades matters far less.
**The trick with the ground pays only where the ground's shader is long.** In `example/webgl.html` the ground is a plain Lambert material, and there grass costs 2.5 times the ground alone.

**Distance without perspective is zoom.** Everything in view is equally far away, so there is nothing to thin out by distance; `near`, `far` and `fade` do it by zoom. Blades are then 4 to 9 % of the picture, and finer steps can save no more than that. What else was tried on the same picture (48 riders, 240 men, software renderer, each judged blind at 2560 x 1440):

| Idea | Saves | Seen? |
| --- | --- | --- |
| Soldiers keep the second finest shape for closer views | 16 to 23 % close in | no: kept |
| On the whole-map view the ground reads its small picture at half size, where grass would be thick | 11 to 16 % | hardly: kept, for slow cards only |
| Soldiers take the simplest shape at medium zoom | 11 to 22 % | the lilies on the horse cloths were gone: dropped |
| Trees become clumps sooner | 3 to 5 % | leaves were lost: dropped |

Crownvale takes the kept ones only on a card that needs more than 14 ms: `scripts/ladder.js` of the `frame-budget` skill.

- **A picture must not be read while it is drawn.** The browser then refuses to draw, says so only in the console, and the timing looks wonderful (0.66 instead of 0.81 here). Open the picture of every version you time.
- The shadows on the blades are those of the last picture. It was not noticed in Crownvale; a very fast unit may show it.
- Values that run along a blade shoot past its ends, because it is thinner than a point, and that sparkles. Take what you can once for each blade (`flat`), clamp the rest.
- A new material that uses `Math.random` (three gives everything an id) moves the game's own dice. Lend it other dice, or replays change.

## Hills that look like hills

An owner rejected two versions of a hill and a strict reviewer a third. This is what was wrong with them, and what it took:

- **"Waves in the slope."** Under a low sun everything small that lies side by side reads as waves. There were three kinds: rills that simulated rain cuts a tile or two apart (smooth them away, keep what water does on a larger scale); the meadow's own patches, projected from above, which line up on a tilted face (let them fade out with the slope); and long thin shadows where the sun only grazes (fade them out below about a third of its height).
- **"Too soft and round."** A dome is no hill. A crest that winds and dips, spurs reaching out of it with gullies between, 5 to 9 man-heights apart and never alike, steep above and flattening towards the foot: `hill()` in `example/webgl.js`, to be seen in `out/webgl_hill.jpg`.
- **Stains and scraps.** Bare earth in the middle of a green slope looks like a stain, small loose stones like paper. Grass all over is better than either; rock only as large outcrops that also stop walkers.
- **Felt.** A smooth ground with single tufts on it looks like felt, however good the tufts are. Real grass hides the ground.
- Mesh and light: two points on a man's height are enough for land this smooth. Light the ground by the slope of the heights, not by the normals of a merged mesh.

## A start that does not take ages

- **three drops a shader program when the last material that uses it is disposed.** A game that throws the old world away before it builds the new one builds every program again. In Crownvale the renderer was changed to keep programs that nobody uses; with the next point, and without a title world that was only thrown away, 82 programs became 50 and the start went from 26 to 16.5 seconds (software renderer). Not tried, but it should do the same without touching three: keep one hidden material of each kind alive over the change. How long the programs take on Windows was not measured.
- Change a material before the shaders are warmed up, or the old and the new one are both built. `createMeadow` has to come before the first picture for that reason.
- What gets smoothed afterwards can be worked out on every second point: hills took 0.8 s instead of 2.2 s.
- Count programs (`renderer.info.programs.length`) and time the first picture against the game without grass. The same start as before is the aim.

## Prove it

Everything that draws waits for its turn at the screen, with the same lock as `repeatable-game-tests`.

```sh
npm ci && node tools/assets.mjs      # once: about 95 MB of CC0 scans from Poly Haven, not in Git. Needs ffmpeg
node tools/land-check.mjs            # the land's rules and their faults. No browser, half a second
node tools/lab.mjs webgl             # the grass for WebGLRenderer, with ten faults planted. Needs no scans. Then open out/webgl.jpg and out/webgl_hill.jpg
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

**`grass-webgl.js`**: its check was run without a graphics card only (Linux, Chromium 159, three 0.188 and 0.180, software renderer, 30 December 2026). Also used once each with Standard, Phong, Toon and Basic grounds, fog, a point light, zoom, twice the points and a picture as target. In Crownvale its forerunner ran on the owner's card as well: 1.4 ms for the whole picture. Flicker there, against four times the points: 1.25 to 1.28, the old meadow 1.28 to 1.34.

**Not tried:** `grass-webgl.js` on a weak graphics card, on a phone, on a tilted or moving ground, with a perspective camera (it refuses). A phone. Ghosts behind moving units with TRAA. Craters in a running fight. Panning in the three other moods. The kit's own `three` preset.

**Known to be weak:** from very high up it adds nothing. Small rocks vanish in tall grass, and units that stand deep in it lose part of their feet. Bare soil looks slightly purple in the monsoon. There are two kinds of plants only; bamboo and palms are missing.
