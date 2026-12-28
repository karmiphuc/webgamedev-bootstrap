---
name: repeatable-game-tests
description: Optional check for a code-drawn game (Three.js, WebGL, WebGPU or canvas in a browser) - one command compares old and new - only the unit tests a change can reach, seeded battles to the last bit, fixed pictures dot by dot - with planted faults that prove it. Use when the user asks for it ("run the proof", "did anything change?", /repeatable-game-tests), and lean towards it, where a project already has tools/proof, before a merge or after a refactor, speed-up or clean-up that must change nothing. Where it is not set up, suggest it in one line and set it up only on the user's yes. Not for ordinary web pages with forms, tiny edits, or judging whether something looks good.
---

# Repeatable game tests

## When to use it

It is an option, not a duty.

- **The user asks**, by name or in words such as "run the proof" or "did anything change?": run it.
- **The project has `tools/proof` already:** lean towards it before a merge, and after a refactor, speed-up or clean-up that must change nothing. Your call: for a changed word or a tiny edit the project's own tests will do. If you skip it where it fits, say so in a few words. A project's own CLAUDE.md or AGENTS.md goes first.
- **The project does not have it:** don't set it up and don't try it there, not even in a copy. Suggest it in one line and wait for a yes. It takes shared time on the graphics card, which other sessions wait for.

The idea: **the program finds the change, you judge it.** Old and new run side by side with the same clock and the same dice, so any dot that differs has a cause. You open one sheet with only what changed, or no picture at all.

`proof/` holds an engine that any project can copy. All it has to know about a game stands in one file, `game.mjs`. [game-file.md](game-file.md) explains every key, [examples/sample](examples/sample) is a tiny game with a complete one: start from its `game.mjs` and put your own game in.

Needs Node 22 or newer, Git, Chrome, `playwright-core` (in the project; `@playwright/test` brings it; or named in `eye.playwright`; the sample reads the environment variable `PLAYWRIGHT_CORE`), and Python with Pillow. If something is missing, ask the owner before you install it.

## A game made with webgamedev-bootstrap

```sh
node ../webgamedev-bootstrap/extras/repeatable-game-tests/setup.mjs .    # in the game's folder, after the user's yes
node tools/proof/run.mjs --base HEAD --full --only rules                 # after a commit
node tools/proof/run.mjs --base HEAD --full                              # with pictures
node tools/proof/plant.mjs
```

It copies the engine and a `game.mjs` that knows the bootstrap's games: seed, `play()` of `src/sim/testkit.ts` and `window.__game`. It fits a fresh game of the kit. Every new unit, panel and effect of yours needs a place in it, or the check says `ok` without having seen it: `play()` has to use the new mechanics, a scene has to show them (give it a `check`), and the planted faults have to sit in lines that still exist (`plant.mjs` says GONE if not). Then go on with step 5 below.

In a game of the kit the note of step 9 goes into its `README.md` or a file of its own in `docs/`. `AGENTS.md`, `CLAUDE.md` and `docs/TESTING.md` come from the kit; one changed line there and they no longer get its updates.

It does not replace `npm run check:full` or the evidence review. Those say whether the game is right; this says what your change did to it. The kit's golden picture exists for the canvas renderer only, so for `three` and `phaser` nothing else compares pictures.

## Set it up in any other game

1. **Look first.** Has the project a tool of this kind already? Repair that one. Then find four things: the game's step function (such as `game.tick(time)`), its seed (such as `?seed=`), the variable the page keeps the game in, and rules that run without a browser. If there is no seed or step function, add the smallest one that players never notice, and say so.
2. **Copy** `proof/` to `tools/proof/` and `examples/sample/tools/proof/game.mjs` beside it. For a game made with webgamedev-bootstrap one command does this and the next step: see above. Put `.cache/` into `.gitignore` and commit both.
3. **Rules first** (`rules` in `game.mjs`): cheapest, no browser, exact to the last bit. Let the battles contain everything the rules know: every side, weather and unit kind. Ten battles without infantry said "the same" while the infantry rules were broken. Name data folders in `entries` too. Leave `rules` or `tests` out if the game has none. Run `node tools/proof/run.mjs --base HEAD --full --only rules`.
4. **Then pictures** (`eye`), one scene at first. `page` defines three functions in the page: `settle(scene)` lays a scene out from fixed dice, `frame()` draws one picture at a fixed time, `run(seconds)` plays on; it draws only if something moves by the frame, as Phaser's animations do. After `settle` the page's timers obey the made-up clock as well. `move` turns the camera, or changes anything else one can see; the engine uses it to see that the field is really drawn anew.
5. **Open the first pictures yourself.** Does each show what its name says, with the field and the numbers from the same moment?
6. **The game against itself**, at least three times: `--base HEAD --full`. Every dot has to be the same. If not, find the cause (table below). Never add a tolerance.
7. **Plant faults** (`faults`): a word, a colour, a rule, a crash in the middle, a complaint on the console, and a comment that must give only `ok`. Let each `expect` name the pictures and their number. Commit your work, then run `node tools/proof/plant.mjs`: it plants into the last commit.
8. **Try a real past change** whose effect is known, with `--base OLDCOMMIT`. This shows which scene is missing.
9. Write half a page into the project's docs and one line into its CLAUDE.md or AGENTS.md: the command, and what it can't see.

## Use it

- While you work: `node tools/proof/run.mjs`. Before a merge: `--full`, and the project's other tests.
- `FAIL` is a fault (exit code 1). `UNSURE` means that a version differs from itself, or that no scene was chosen: find that first (exit code 3). `CHANGED` (also 3) is a fact: open the sheet it names and say whether you meant it. A clean-up or speed-up has to give only `ok`.
- Before you blame a change for a difference, compare the version with itself. A shadow that "the new model moved" was once the tool's own fault.
- Run long checks in the background and go on. Never wait with `sleep`.
- Tell the owner what was not looked at: movement, sound, touch, real devices, and beauty.

## When the game differs from itself

| What you see | Cause | Way out |
| --- | --- | --- |
| Interface moves on over an old picture of the field | Three.js draws a scene once per frame number, and only its own loop counts them | `pulse(ms)` before every draw. The engine's camera check catches it |
| One model or shadow differs now and then | Work from a worker thread arrived late | Name the worker in `workers`; the engine waits before every picture |
| Everything differs a little | Frames ran before the loop was taken over | Set `global`, so that the loop stops the moment the game exists |
| Flames, smoke, sparks differ | A timer ran between two steps and used up dice | Lay the scene out in one uninterrupted step, dice set right before |
| A few dots on panels or cards | Chrome repaints in parts, and draws pictures roughly first | The engine repaints all and wants two pictures in a row the same |
| A whole picture differs once in many runs | Perhaps the graphics card dropped it, on a crowded computer | The engine takes what differs twice and says `UNSURE` |
| Notices come and go | Real timers run on while the clock stands | `still`, set by the engine after `settle` |
| Result depends on how many came before | A counter spreads slow work over many things | Reset the counter for each scene |

## Traps

- "The same" proves nothing until a planted fault was found and the pictures were seen.
- A planted fault that is missed has two possible causes: the check is blind, or the line never ran.
- Plant only in a throwaway copy (`plant.mjs` does). A run that was killed left its fault in the working folder, twice.
- A check that broke off has measured only a part. It must say FAIL, never ok, also when the old version broke off too.
- Old and new share the installed packages, the build settings and `shared` folders. Such a change is named, not compared.
- A variable set through `Object.defineProperty` does not stop the loop. The engine says so; name another in `global`.
- After you renew an engine, compare the game with itself again before you trust a difference.
- One Chrome at a time on the graphics card for the whole computer: `gate.mjs` is a fair line in the temporary folder that all projects share. Don't go around it, and don't rename its lock. The wait can be many minutes if others have long runs, so start pictures in the background.
- A game that takes the mouse (`requestPointerLock`) traps the desktop's own cursor on Windows, even in headless Chrome. The engine uses a made-up lock (`proof/nolock.mjs`). A project's other scripts that start Chrome need it too: `await context.addInitScript(nolock)` before `page.goto`. It never refuses, and Esc does not free it: try those two by hand.
- A vision model alone is a poor judge of small changes. Let dots find them.

If the user keeps notes on this skill, read them first. Improve it when a new game teaches something: change `proof/` in webgamedev-bootstrap first, by pull request, then, with the user's yes, take it into the games of the kit with `setup.mjs GAME --update`. In any other game copy the files of `proof/` over its own by hand, never its `game.mjs`; look first whether that copy was changed there. The copy in the bootstrap is the one all others come from.
