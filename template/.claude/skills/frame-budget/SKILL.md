---
name: frame-budget
description: Finds what makes a three.js game slow and holds it to a number. Times every part of the picture on the real graphics card (fast PC, weak second chip, Mac), without changing the game, lists the dearest first, and fails when a budget is broken. Use it BEFORE and AFTER adding anything that draws (terrain, grass, crowds, shadows, glow, water, new models), and whenever somebody says slow, lag, stutter, fps, performance, optimise, "runs hot", or asks what a feature costs. Works for WebGPURenderer and WebGLRenderer, also in games not made from this kit. Not for loading time, download size, memory, network lag, or 2D canvas and Phaser games.
---

# Frame budget

Speed is a requirement with a number, agreed before the work starts. A feature that looks right and breaks its number is not done.

`<skill>` is the folder of this file.

## 1. Agree on the number

Ask the owner once, or take the default and say so:

- **The picture:** 16.7 ms for 60 a second, on the **weakest computer people will play on**. The owner's fast card says nothing about that one.
- **One new feature:** a tenth of the picture, 1.67 ms.

Write it into `frame.json` in the game's folder. Every field is optional:

```json
{ "query": "new", "ready": "window.game && !game.loading",
  "views": { "low": "game.look('low')", "high": "game.look('high')" },
  "budget": { "picture": 16.7, "processor": 8, "parts": { "grass": 1.67 } } }
```

`parts` go by name: give each big thing in the scene a `name`. The whole name counts first, or else a piece of it: `grass` also takes `grassland` when nothing is called just `grass`. Numbers at the end are left out: `tree_1` and `tree_2` are `tree`. `views` are pieces of JavaScript that put the camera where it hurts: the widest view, the fullest battle.

## 2. Measure first, change nothing

```sh
node <skill>/scripts/frame.mjs .                 # the dearest parts first
node <skill>/scripts/frame.mjs . --card slow     # the small second chip of many Windows PCs
node <skill>/scripts/frame.mjs . --go            # with the clock running: moving things and their shadows count
node <skill>/scripts/frame.mjs --help
```

It starts the game by itself, finds three's scenes, holds the clock, and times each part with and without. Run it on a real graphics card: in the cloud there is none, and then `--check` refuses to judge.

Only one program may draw at a time. Two at once spoil the times and can bring down the driver. The tool takes the lock of `repeatable-game-tests` when it finds it. If the computer or project has a lock of its own, run the tool under that one.

## 3. Read it

| It says | Do |
| --- | --- |
| The processor is slower than the card, or its long pictures are over 16.7 ms | Its rules and its orders to draw are in this number. Fewer objects: merge, instance, update less often. A smaller picture or fewer triangles will not help |
| Most of it goes with the pixels | Cheaper material, fewer texture reads, fewer layers over each other, lower resolution. Not fewer triangles |
| It cannot tell pixels from shapes | The game draws at a size of its own. Change that size by hand and time it again |
| Little goes with the pixels | Fewer triangles, more distant models, fewer shadow pictures |
| Much is left without the scene | Glow, sharpening, copying: halve their size |
| One part far above the rest | Start there, and only there |

Guesses about what is slow are often wrong. A part that everybody suspects may be a tenth of the one nobody named.

## 4. Halve it and look

Halve the dearest part. Compare pictures at the distance people play at. Same look? Halve again. Stop at the last step nobody can see, then measure again. One change at a time, on the same view and size.

"Nobody can see" is a claim, so test it. Stop the game's clock, draw both versions of that one moment, and give a fresh agent the pairs: shuffled, unnamed, at true size first and enlarged after. Slip in one pair that is the same picture twice. A judge who finds a difference there is guessing.

Never make the look worse to reach the number without telling the owner. Show both pictures and both times.

## 5. Let the game fit itself

For things that can be thinned (grass, crowds, sparks), copy `scripts/budget.js` into the game and let it choose for each player's card, behind the loading screen:

```js
import { costOf, fitTo } from './budget.js'
await fitTo({ budget: 1.67, cost: () => costOf({ renderer, draw: drawOnePicture, show: (on) => (grass.visible = on) }),
  apply: (amount) => grass.setAmount(amount), least: 0.25 }) // under a quarter it looks bald: then it is switched off
```

`fitTo` decides once. Where the load changes while people play (battles that grow, a camera that goes far out), copy `scripts/ladder.js` as well. It times whole pictures all the time (WebGL), goes down a step above the budget and up again when there is room, without flickering between two:

```js
import { createLadder, watchPictures } from './ladder.js'
const ladder = createLadder({ budget: 14, steps: 3 }), watch = watchPictures(renderer, (ms) => ladder.hear(ms))
// in the loop, around everything that draws one picture:
watch.begin(); drawOnePicture(); watch.end(); makeCheaper(ladder.step) // yours: 0 everything ... 3 the thriftiest
if (!watch.works) { /* no clock here (all Macs, many browsers): step 0 stays, so give the player a setting */ }
```

Order the steps by what people notice, not by what they save: soldiers that keep the second finest shape a little closer were not seen, the simplest shape too early lost the emblems on their horses. A step back up is tried below 55 % of the budget only. On a fast card it never leaves step 0; to see it work, set `budget: 0.1` once.

## 6. Keep it

```sh
node <skill>/scripts/frame.mjs . --check    # fails over the budget
node <skill>/scripts/frame.mjs . --prove    # proves that the check can fail: picture, processor, a part, and a blind clock
```

Run `--check` before a pull request that changes what is drawn, on a computer with a graphics card. CI has none. In a game from the kit, write the result into REVIEW.md, as the PR gate looks for it: `Timed on: Apple M4, before 4.1 ms, after 4.3 ms`, or `Not timed: no graphics card here`. Never write a time that was not measured.

## Traps, each one met for real

- **Frames per second hide the cost.** The screen waits, and so does the card. Compare milliseconds.
- **A card dozes when it has little to do** and then seems slower. Keep it busy, and let "with" and "without" take turns.
- **An all-green test that measured nothing.** The tool fails if the whole scene seems to cost nothing. Keep that.
- **Apple's own clock counts twice.** There the clock on the wall is used, which also counts the processor's share. The report always says which clock it was: never compare one with the other. When the tool says the processor is slower, the numbers of the card are too coarse to judge a part by.
- **A picture that was never drawn is fast.** Reading from the picture that is being drawn makes the browser refuse, and only the console says so. Open the picture of every version you time.
- **Models that come later.** Finer shapes are often cut or loaded in quiet moments. Timed before they were there, a saving of 20 % came out as nothing.
- **Parts hide each other**, so they do not add up. Something small can be dear because it covers the screen.
- **Less than the noise is nothing.** Parts too small to tell are counted, not listed.

## What it cannot do

- Only three.js. An engine of its own, plain canvas or Phaser: it stops and says so.
- Lights are not listed one by one, only their shadow pictures.
- No phones or tablets. Safari is not timed.
- It says what a part costs, not why.

Related, if installed: `optimise-3d-games` and `better-look-same-frames` for ways to make a part cheaper, `repeatable-game-tests` to prove that a faster game still plays the same, `living-terrain` for grass that keeps a budget.
