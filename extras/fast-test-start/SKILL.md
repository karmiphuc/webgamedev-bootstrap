---
name: fast-test-start
description: Optional speed-up for scripts that open a browser game in real Chrome on the graphics card - hands the finished graphics programs (shaders) of one run on to the next, so a WebGL or WebGPU game with a slow start can be ready in about a third of the time. Use when test or picture scripts spend many seconds waiting for the game to appear, or the user says that every test start is slow. Measure first with probe.mjs. Not for making the game itself load faster for players, not for 2D canvas games, not for tests that draw without a graphics card.
---

# Faster test starts

## The idea

A test usually opens an empty Chrome. An empty Chrome has to make every graphics program of the game anew, and in a game with many shaders that is most of the wait. Players do this once; a test does it every time.

`warm.mjs` gives each run a brand-new Chrome as before, and copies in one thing: the finished graphics programs of the last good run, a few MB. No saved game, no cookie, no old page. Chrome finds a program by its source, so a changed shader is made anew.

## Is it worth it here? Measure

It is an option, not a duty, and **a young game does not need it**: a new one from this kit starts in a few seconds either way. Come back when the start hurts.

In the folder of a game made with this kit:

```sh
npm run build
node ../webgamedev-bootstrap/extras/fast-test-start/probe.mjs index.html --root dist --ready "window.__game?.ready === true"
```

Any other game: name its page, the folder it is served from, and its own `--ready` line.

`--ready` is a line that is true once the first real picture stands. `index.html` can also be an address, such as that of your dev server. The probe starts the game in turn, as always and with kept programs, and says at the end whether it is worth it. **If it says no, stop here.**

Measured on one Windows PC (Chrome, AMD graphics card), middle of two or three starts:

| Page | As always | With kept programs | |
|---|---|---|---|
| A large Three.js game, WebGL, hundreds of shaders | 16.7 s | 5.9 s | worth it |
| 30 heavy materials, WebGPU | 7.9 s | 1.0 s | worth it |
| A close-up film scene, WebGL, whole script in Chrome | 23 s | 14 s | worth it |
| A strategy game with few, shared shaders, WebGL | 4.6 s | 4.0 s | **not worth it** |
| A new Three.js game from this kit | 3.7 s | 4.0 s | **not worth it** |

It does nothing for 2D canvas, for games that wait for downloads or arithmetic, or for a game's own Playwright tests in this kit: those draw without a graphics card (SwiftShader). Mac and Linux are not measured; the probe tells you.

## Put it in

Copy `warm.mjs` and `warm.test.mjs` into the project's `tools/`. Where a script starts Chrome:

```js
import { chromium } from 'playwright-core'
import { open } from './warm.mjs'

const run = await open(chromium,
  { channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist'] },   // as for chromium.launch
  { viewport: { width: 1280, height: 720 } },                                // as for browser.newContext
  { name: 'my-game' })                                                       // one shelf for each game
let ready = false
try {
  const page = await run.context.newPage()
  await page.goto(url)
  await page.waitForFunction(() => window.ready === true)
  ready = true
  // ... the test
} finally { await run.close(ready) }
```

- `ready` says whether the page got up. Only then are its programs handed on. If it did not, the kept ones are thrown away, as they might be the cause.
- One Chrome draws at a time: if the project has a lock for that (`proof/gate.mjs` of [repeatable-game-tests](../repeatable-game-tests/SKILL.md)), take it before `open` and give it back after `close`.
- `run.context.browser()` is null, so `browser.newPage()` and a second context are not there. Use `run.context.newPage()`.
- There is one empty page from the start, `context.pages()[0]`. Count pages with that in mind.

## Which scripts must not use it

Give these `{ first: true }`, or leave them as they are:

- **Anything that times loading or looks for stutter.** A new player has no kept programs. With them, the stutter you are looking for is gone from the test and still there for the player.
- **Anything that weighs downloads.** The rule is simple: if a new player's first minute is the question, it is a first start.
- `frame-budget` stays as it is, for the same reason.

Mark them in the code and write a test that names the marked ones. A list made by hand missed three.

## Check it before you trust it

1. `node --test tools/warm.test.mjs` (seconds, no browser).
2. Take the same picture three times as always and three times with kept programs, and compare all six. **Compare as-always with as-always too.** A faster start changes the order in which things load. If the game draws random numbers while loading, two pictures can differ without this tool, and one lucky pair proves nothing.
3. Change a shader so that you can see it (turn something red) and look: is it red?

## What went wrong on the way, so that you need not repeat it

- **`chromium.launch()` cannot do it.** Its pages are incognito and neither read nor write these files. It needs `launchPersistentContext`.
- **WebGL and WebGPU use different folders:** `Default/GPUCache` and `Default/DawnWebGPUCache`. Keeping only the wrong one gives nothing.
- **Never keep the whole profile.** Saved games and old pages come with it, and the test no longer tests what a player gets.
- **Without `--disk-cache-size` every run writes the whole game to the disk**, and throws it away again.
- **Copying a folder while another run deletes it can give half a folder and no error.** So each set has a list of names and sizes that is checked after copying.

The files lie in the temporary folder of the computer, `warm-chrome/`, and begin anew with each new Chrome and every seven days. Deleting that folder is always safe while no test runs.
