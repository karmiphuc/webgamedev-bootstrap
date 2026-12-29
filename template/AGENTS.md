# Agent guide (read this first)

This is a browser game made from **webgamedev-bootstrap**: a personal, offline-capable
remake study. TypeScript + Vite, a deterministic simulation with no rendering dependencies,
a swappable renderer, data-driven content. This file is kernel (shared by every game);
game-specific notes live in [docs/GAME_NOTES.md](docs/GAME_NOTES.md).

## 0. Session start (every session, in order)

1. Read [docs/CHARTER.md](docs/CHARTER.md): what is **locked**, what is a **default**, what is **open**.
2. Read [docs/GAME_BRIEF.md](docs/GAME_BRIEF.md) and [docs/GAME_NOTES.md](docs/GAME_NOTES.md).
   If the brief is still the empty template, fill it from the owner's request first and put
   it in your first PR (ask only about what you cannot infer).
3. `npm ci` (installs the pre-push hook), then `npm run check`. Start from green.
4. Work on a branch. Finish with the definition of done (§4), `npm run pr-gate`, and a pull request.

Then, as needed: [FIDELITY](docs/FIDELITY.md) (reference vs delivered),
[ART_DIRECTION](docs/ART_DIRECTION.md) (approved look), [ASSETS](docs/ASSETS.md) (licences),
[TESTING](docs/TESTING.md), [ARCHITECTURE](docs/ARCHITECTURE.md).

## 1. Commands

| Goal | Command | Expected result |
| --- | --- | --- |
| Gate before EVERY commit | `npm run check` | ends with `all checks passed` (~10–30 s) |
| Full gate (before merging or releasing) | `npm run check:full` | `all checks passed (full)`: adds soak and browser tests |
| Play locally | `npm run dev` then open `http://localhost:5173/?new` | `?new` = fresh game, `?seed=K7F2QX` = a fixed world |
| Browser tests only | `npm run test:e2e` | builds, then tests the built artifact |
| Visual evidence for review | `npm run evidence` | screenshots in `docs/evidence/v<version>/` |
| Asset gate / tools | `npm run assets -- validate \| hash \| add \| credits \| inspect \| sheet` | see docs/ASSETS.md |
| What is slow? (three.js games, on a computer with a graphics card) | `node .claude/skills/frame-budget/scripts/frame.mjs . --query new` | the parts of the picture, the dearest first; `--check` fails over the budget |
| What do the sounds take in memory? | `node .claude/skills/compact-game-audio/scripts/audit.mjs public/assets` | MB once decoded, and what the `compact-game-audio` skill would save |
| Before opening a PR | `npm run pr-gate` | `pr-gate passed` (locked files, visual review, decisions) |
| After a deliberate save-shape change | `npm run schema:accept` | records the new shape (only after a `SCHEMA` bump) |

Chromium is already installed? Set `PLAYWRIGHT_CHROMIUM_PATH=/path/to/chrome`.
Otherwise run `npx playwright install chromium` once.

## 2. Where things live

```
src/core/      kernel: rng, fixed loop, save/migrate, lifetime, hash (rarely edited)
src/content/   DATA tables + validator. New units/items/waves = new rows here
src/sim/       game rules (state.ts = save shape + migrations, sim.ts = step)
src/render/    renderer contract (types.ts) + the active renderer
src/ui/        DOM HUD, menus, dialogs
src/app/       boot, input -> commands, autosave, audio, offline, debug API
public/assets/ runtime assets + provenance.json (licence register)
tools/         check, assets, build-sw, serve, placeholder art
src/sim/testkit.ts  the adapter the LOCKED tests use (keep its exports)
tests/locked   LOCKED Vitest suites: determinism, saves + shape guard, soak, kernel
tests/sim      your rule/content tests (Vitest)
tests/e2e      Playwright against the BUILT game: locked.spec.ts (LOCKED) + your specs
docs/          brief, fidelity, art direction, assets, testing, decisions, evidence
```

## 3. Golden rules (each one has broken a previous game)

1. **The sim is pure.** `src/sim` and `src/content` never import the DOM, a renderer, `Date.now`,
   `performance.now` or `Math.random`. Randomness comes from `makeRng(state.rng)`.
2. **State is plain JSON.** No classes, Maps, Sets, functions or DOM nodes in `GameState`. IDs come
   from `state.nextId++` and are never reused.
3. **Renderers and UI only read state.** Player input becomes a validated `Command`
   (`sim.command()`), applied on the next tick.
4. **Content is data.** Add rows to `src/content/*.ts`. Change `sim.ts` only for a NEW mechanic.
   Add a validator rule whenever a data mistake slips through.
5. **Save shape change = migration + fixture.** Bump `SCHEMA`, add `MIGRATIONS[old]`, commit an
   exported old save in `tests/fixtures/`, then `npm run schema:accept`. The shape guard fails otherwise.
   A saved list that `play()` never fills belongs in `examples()` of `src/sim/testkit.ts`.
6. **Everything is bounded.** Every array in state, queue, cache, log and effect list has a cap.
   Every listener, timer, observer and GPU resource is owned by a `Lifetime`.
7. **Pixel art: integer scale, no smoothing, one style.** Never fractional-scale sprites. Never mix
   packs without passing the style gate in docs/ART_DIRECTION.md.
8. **No asset without provenance.** Every file in `public/assets` is listed in `provenance.json`
   with source URL, author and licence, allowed by `assetPolicy` in `game.config.json`.
   A free download is not the same as permission. Never commit ripped game assets to a public repo.
9. **No `alert()` / `confirm()` / `prompt()`.** Use `hud.ask()` and `hud.toast()`.
10. **Observed vs. authored.** When cloning, record what you *measured* in the reference game
    separately from what you *guessed* (docs/FIDELITY.md). Never present guesses as facts.
11. **Look at it.** Tests prove behaviour, not appearance. For any visual change, run
    `npm run evidence`, open the images, and write what you checked in the evidence review.
12. **Speed is a requirement with a number.** Before anything new is drawn, agree what it may cost: the picture 16.7 ms on
    the weakest computer people will play on, one feature a tenth of that. Good looks over the budget are not done.
    three.js games measure before and after with the `frame-budget` skill. It cannot time canvas and Phaser games: there use
    the browser's own profiler, and say what was measured and on which computer.

## 4. Definition of done (copy into your final message and tick it)

- [ ] `npm run check` → `all checks passed` (`check:full` for gameplay/visual/release changes)
- [ ] Played it: `npm run dev`, `?new`, one minute, no console errors, the change is visible
- [ ] New mechanic: a focused test in `tests/sim/`, plus the bot script uses it if relevant
- [ ] New assets: provenance entry, `npm run assets -- hash`, `npm run assets -- credits`, style gate passed
- [ ] Save shape changed: `SCHEMA` bumped, migration added, old-save fixture committed
- [ ] Visual change: evidence captured, looked at, and `docs/evidence/v<version>/REVIEW.md` written (the PR gate requires it)
- [ ] Something new is drawn (three.js games): `frame-budget` run on a real graphics card, and the line "Timed on: …" in REVIEW.md. No card here? Write "Not timed: …" (the PR gate requires one of them)
- [ ] Default changed (stack, renderer, asset policy, budgets): decision record in `docs/decisions/`
- [ ] `npm run pr-gate` passes; PR description lists player-visible change, checks, design choices, limits
- [ ] Docs: FIDELITY row updated; ART_DIRECTION if the look changed; decision record if architecture changed
- [ ] Major release, or a big PR with a real lesson: the final message offers the owner a devblog post (`devblog` skill), in one line. Do not write it unasked

## 5. Known traps

| Trap | Do this instead |
| --- | --- |
| Golden screenshot fails after an intended visual change | `npx playwright test pixels --update-snapshots`, then OPEN the new PNG before committing it |
| Sprite looks blurry or shimmers | Integer scale only; snap positions to whole source pixels; `imageSmoothingEnabled = false` |
| Sprite invisible after adding it | Frame name missing from the atlas JSON: the content test reports it |
| Hero faces the wrong way on vertical moves | Facing changes only on horizontal movement (sim.ts `move`) |
| `npm install` crashes with `reading 'edgesOut'` | npm 10 resolver bug with vitest peers: use `npm ci` (lockfile) or `npm install --legacy-peer-deps` |
| Game works in dev but not on GitHub Pages | Use relative URLs (`assets/...`, never `/assets/...`); e2e tests serve under `/<slug>/` to catch this |
| Old code after deploy | The offline worker serves the previous version until the player accepts "Reload" |
| Tab hidden then resumed = time jump | The loop resets its clock on visibility change; never use wall-clock time in rules |
| Test passes locally, flaky in CI | Make it deterministic (`?seed=TESTAA&paused` + `g.step(n)`); never add retries |
| A movement looks right in one direction, wrong in the others | Check every direction and state, and real play, before calling it done (visual-review skill, step 4) |
| A new actor state (slide, carry, climb) sticks | End it at spawn, death and every other state; look for early `return`s above your code |
| A new key action undoes itself | Test it with the other keys held down (run + crouch) |
| A balance or AI change "helps" in one match | Same seeds before and after, over many matches; report the spread |
| A test limit has to move | Put old value, new value and reason in the PR; never move it silently (locked tests: owner only) |
| Captures from a machine without a GPU | Good for looks, never for frame rate, feel or sound: say so in the review |
| Click passes through a panel into the world | Keep HUD/panels outside `#stage`; input handlers live on `#stage` |
