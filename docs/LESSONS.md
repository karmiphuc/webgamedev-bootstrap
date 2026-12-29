# Lessons from existing projects

Sources reviewed on 2026-10-25 (repository files and commit history). Each lesson links to where
it lives in the bootstrap. The Riftbound MOBA site
(`riftbound-frontier-moba.karmi-nguyen.chatgpt.site`) could not be reviewed: this build
environment's network proxy refused the connection, so nothing here is derived from it.

| Project | Stack (from package.json / docs) | Size at review |
| --- | --- | --- |
| ashen-company (Battle Brothers-like) | vanilla JS modules, Node test runner, Playwright 1.56.1, service worker, Pages via Actions | 192 commits, 169 `*.test.js` files + 18 e2e specs, 23 MB assets |
| d2-clone-emberfall (Diablo II-like) | three.js ^0.180, Vite ^7.1.7, Playwright, Blender-baked sprite atlases | 35 commits, 19 unit + 25 e2e specs |
| pirate-crew-web (Pixel Piracy-like) | TypeScript 5.9.3, Phaser 3.90.0, Vite 7.3.6, Vitest 4.1.11, Playwright 1.56.1 | 28 commits, 14 test files |
| wayfarer-guild v2 (Dungeon Village 2-like) | plain JS + Canvas 2D, no npm deps, Node scripts, Python atlas tools | 78 commits, 39 test scripts |

A fifth project was added on 2026-12-27, from its pull requests and test runs of the two days before:
Dustline, a 20 v 20 third-person desert shooter (three.js 0.188 on WebGPU, Vite, TypeScript,
recorded human movement, 28 test files). Its lessons are in "Realistic 3D characters" below.

## What worked (kept)

| Lesson | Seen in | Bootstrap mechanism |
| --- | --- | --- |
| One command that answers "safe to commit?" | Wayfarer `tests/check.mjs` (`all checks passed`) | `npm run check` / `check:full` (`tools/check.mjs`) |
| Seeded RNG stored in state; world codes reproduce worlds | Wayfarer `js/rng.js`, `seedCode()` | `src/core/rng.ts`, `?seed=K7F2QX` |
| Sim independent of renderer, browser APIs and wall-clock time | Pirate AGENTS.md "Keep simulation independent of Phaser…"; Wayfarer rule 5 | `src/sim` boundary, Node-vs-browser hash test |
| Content as data tables + validator that fails on bad rows | Wayfarer `validate.mjs` (sprites exist, perk keys consumed) | `src/content/validate.ts` + content test |
| Migrations run on every load and must be no-ops on current saves | Wayfarer AGENTS.md rule 4 | `MIGRATIONS[n]` step chain + fixtures |
| Explicit lifetimes, bounded queues, measure before pooling/ECS | Pirate `performance-and-lifecycle.md`, decision 0002, `Lifetime` class | `src/core/lifetime.ts`, caps in `WORLD`, soak budgets |
| Bounded catch-up after stalls | Pirate (≤2 steps, 100 ms), Wayfarer (≤40 steps) | `FixedLoop` `maxStepsPerFrame` + dropped-time stat |
| Test the production artifact, under the Pages sub-path, offline | Ashen release workflow + `release.spec.js`; Pirate `hosting-check.mjs` | e2e against `dist/` at `/<slug>/`; `offline.spec.ts` |
| Content-hashed offline cache; never reload mid-game without saving | Ashen RELEASES.md ("asks open windows to pause/save before reloading") | `tools/build-sw.mjs`, `src/app/offline.ts` |
| Verify the live deployment matches the commit | Ashen `verify-deployment.mjs` | CI "Verify the live release" step via `release.json` |
| Provenance manifests with source path, licence and SHA-256 | Ashen `*-source.json` manifests; Emberfall THIRD_PARTY.md pinned revisions | `provenance.json` + `npm run assets -- hash` |
| Strict licence policy for public repos | Wayfarer ASSETS.md (CC0/CC-BY only, no NC, no Kairosoft assets) | `public-permissive` policy |
| Observed reference facts separate from authored values | Pirate `fidelity.md`, `research.md` (dated sources, "not measured") | `docs/FIDELITY.md` + clone-recon skill |
| Approved art baseline; changes need in-game comparison | Emberfall ART_DIRECTION.md (v0.20/v0.21 approved) | ART_DIRECTION "Approved baseline" + style gate |
| Visual QA from real captures at several viewports | Emberfall `docs/qa-v*.md`, Pirate `visual-review.md` | `npm run evidence` + REVIEW template |
| Pixel art must have hard alpha edges | Pirate `browser-check.mjs` counts `softEdges === 0` | `npm run assets` soft-alpha check |
| Docs tested by a smaller model | Wayfarer TESTING.md "Docs dogfood test" | template TESTING.md dogfood section |
| Trap table of "looks right but is wrong" | Wayfarer AGENTS.md §5 | template AGENTS.md §5 |
| No alert/confirm/prompt | Wayfarer rule 9 | `hud.ask()` / `hud.toast()` + e2e dialog guard |
| PR template: player-visible change / validation / limits | Emberfall `.github/pull_request_template.md` | template PR template |

## What hurt (designed out)

| Problem | Seen in | Bootstrap response |
| --- | --- | --- |
| Many fix commits for weapon grip, facing, animation continuity, crisp sprites | Wayfarer `fix(v2): …weapons…`, Pirate "Fix v0.6.1: crisp raster pirate sprites", Emberfall "Fix movement and attack playback discontinuities" | ART_DIRECTION §5 rules; facing rule tested in `rules.test.ts`; pixel checks |
| Test fixtures drifting with balance changes | Ashen "Update combat fixtures for the new skill balance", "Align time-jump fixtures…" | budgets and invariants over snapshot numbers; balance gates stated as ranges |
| Mixed packs looking incoherent | Wayfarer ASSETS.md ("Most rejected attempts… mixed packs") | style gate with contact sheets |
| Stale atlas = invisible sprites | Wayfarer trap table | content test checks every sprite frame exists |
| Dev server with cached code | Wayfarer trap ("use serve.py, not http.server") | Vite dev; `tools/serve.mjs` sends `no-cache` |
| Public repo containing restricted art | Ashen credits note Legends terms (permission required) | `private-personal` policy refuses public deploy |
| Per-scenario browser scripts multiplying | Pirate has 10 `*-browser-check.mjs` scripts | one Playwright suite with shared helpers and a debug API |
| CI publishing a superseded build / wrong Pages mode | Ashen release.yml preflight + superseded-build rejection | single deploy job after verify; `configure-pages` enablement; live verification |

## Realistic 3D characters and combat bots (Dustline)

Guidance, not enforced by a gate, unless the last column names a file a game receives.

| What happened | Lesson | Where it lives here |
| --- | --- | --- |
| Running was reported as fixed after looking at men who ran straight ahead; the owner saw at once that strafing men threw their legs out sideways | Review a movement in every direction and stance, then in real play, before calling it right | `visual-review` skill, GENRE_MODULES "Shooter" |
| Every test was green while the movement looked wrong | Tests prove behaviour. Film strips of 12 to 36 frames, from the side and the front, found nearly every visual fault | `visual-review` skill |
| Targets for "a good step" were invented and had to be thrown away | Measure the reference recording with the same tool, or say that there is no measurement | template AGENTS.md rule 10 |
| Soldiers carried the rifle at the hip; helpers bandaged with empty hands | Ask what a real person would do and hold. Every action needs its object in the hand | GENRE_MODULES "Shooter" |
| In the first slide the drawn head was 30 cm below the place where a shot at the head counted | A new pose changes the hit shapes and the eye height too. Test drawn against ruled position | GENRE_MODULES "Shooter" |
| Holding the run key stood the player up again one step after he crouched | Test an action with the keys that are already held down | template AGENTS.md traps |
| A helper climbed a wall with a wounded man still in his hands, because the climb left the update function early | A new actor state must end at death, spawn, vehicle and climb. Look for early returns | template AGENTS.md traps |
| Raising one shared "ready" number changed stance, falls, reloads and stairs | Give a new meaning a value of its own | GENRE_MODULES "Shooter" |
| One battle showed 8.7 % kills by one weapon, five others 2 to 6 % | Compare bot changes on the same seeds, before and after, over many matches | GENRE_MODULES "Shooter" |
| Averages did not explain why rescues failed; a one-line timeline for each case did (helpers gave up when they saw an enemy 30 m away) | Print single cases as text before tuning numbers | GENRE_MODULES "Shooter" |
| A fault turned up in long battles after all 28 test files had passed | Finish with long bot matches that check only what must never happen | `tests/locked/soak.test.ts`, `invariants()` |
| Eight test limits were loosened over two pull requests | List old value, new value and reason in the PR, so that the owner can object | template AGENTS.md traps |
| The town's textures did not fit the memory of a machine without a graphics chip, and the page was killed | Shrink textures at load for test captures (the kit has no tool for that). Such a machine never proves frame rate or feel | template AGENTS.md traps (second half) |

## Sound (Dustline)

| What happened | Lesson | Where it lives here |
| --- | --- | --- |
| 12 MB of sound files took 126 MB in memory, the limit, and new sounds did not fit | A decoded sound takes 4 bytes a sample, whether it plays or not. Kept with 16 bits and laid out when played, the same sounds took 63 MB and at most 20 more | `compact-game-audio` skill |
| "Lossless" was said, and the loss was given from six sounds; over all 599 the worst was 8 dB nearer | Measure every file, and say the number instead of the word | `compact-game-audio` skill |
| A search for new recordings began, while the library in use already held three real ones | Look into the sources you have first, then read the licence on each page | ASSET_SOURCING |

## Bugs this bootstrap's own tests caught while it was built

These show the gates working on real defects, not hypothetical ones:

1. **World codes did not round-trip** for half of all seeds (6 chars × 5 bits = 30 bits, seeds were 31-bit). Caught by `core.test.ts`; fixed with `normalizeSeed`.
2. **Service worker never registered**: boot is async, so `window.load` had already fired. Caught by the offline browser test (now in `tests/e2e/locked.spec.ts`).
3. **Canvas overflowed the stage** after the HUD was inserted. Spotted while reviewing the golden image; the smoke test was then tightened to fail on it (verified failing on the old code).
4. **Phaser measured the stage before the HUD existed** (same class). Caught by the tightened smoke test; fixed by creating the renderer after the HUD.
5. **The three.js camera cropped the field on portrait phones**, so taps missed. Caught by the phone e2e project; the camera now fits the playfield for any aspect ratio.

## A bug no test could catch

On Windows no game could be made at all. `bootstrap.mjs` and `npm run check` started `npm` and the tools in
`node_modules/.bin` in a way Windows does not know, and the failed steps gave no reason. Every test was green, because
every run was on Linux. Found on 2026-12-27 by making a game on a Windows PC. The self-test now runs there, too, a step
that cannot start says why, and `tools/tool.mjs` is the one place that knows how to start a tool. **A promise is proved
only on the systems the test ran on.**

## When a check says "clean" and is wrong (Code-Sculpted Armies)

**In one line: green means "I found nothing". It does not mean "I looked".**

Added on 2026-12-27 from `karmiphuc/code-sculpted-armies`, a kit that models soldiers and their
equipment in plain JavaScript and films them in 53 scenes. Its owner kept finding men stuck inside
things while the checks kept quiet. There turned out to be four ways to be quiet and wrong. The
personal version is in the devblog,
[The check said clean](https://github.com/karmiphuc/code-sculpted-armies/blob/main/docs/devblog/2026-12-27-the-check-said-clean.md);
this is the version to work from. It is guidance: the last column says where the kit already holds it.

### 1. It never looked

| What happened | Lesson | Where it lives here |
| --- | --- | --- |
| The contact check called everything clean. It had played 14 of 53 scenes, and in two it skipped, men ran inside each other | A check says what it left out. "14 clean, 39 not played" cannot be misread | TESTING.md "Before you trust a check" |

### 2. It looked at something else

| What happened | Lesson | Where it lives here |
| --- | --- | --- |
| Film and check each worked out who stands where. The check measured a man 116 cm from his place in the film | Check and game run the same code. A copy proves only the copy | `src/sim` boundary; browser hash against Node hash |
| The staging code was rebuilt. A recording of the old output showed one man 65 m out of place | Record the old output before rebuilding, then compare number by number | TESTING.md "Before you trust a check" |

### 3. It was broken, and quiet about it

| What happened | Lesson | Where it lives here |
| --- | --- | --- |
| A check that died without a word counted as passed | Only exit code 0 is a pass, never "no complaints found" | `tools/check.mjs` (`status === 0`) |
| `NaN` was lost while looking for the largest difference | Refuse numbers that are not finite before comparing them | `stableStringify` throws; checked on 2026-12-27 by planting `NaN` in the hero's place |
| A test printed `exit 0` under a refusal: the zero belonged to `tail`, at the end of the pipe | Take the exit code from the program itself, or set `pipefail` | TESTING.md "Before you trust a check" |

### 4. It was right, and the picture was still wrong

| What happened | Lesson | Where it lives here |
| --- | --- | --- |
| A repair passed every number and cut two heads off at the edge of the picture, in the scene made to show faces | Open the picture after every repair, not only after new work | `visual-review` skill; evidence review |

### How to find out before the owner does

| What happened | Lesson | Where it lives here |
| --- | --- | --- |
| Of the first 25 faults planted on purpose, five slipped through | Plant the fault, see it caught, keep it as a test | `scripts/selftest.mjs` parts B to D; TESTING.md |
| A planted fault crashed the program before the check was reached, and first looked like a catch | It has to fail for the right reason: read the message, not only the colour | TESTING.md "Before you trust a check" |
| "Double-check" after everything was green found two of the faults above | Read the gate itself once more before merging. It is code too | habit; no gate enforces it |
| Hands missed wheels and handles that had been moved after the pose was set | Mark the grip in the line that draws the handle, and let the hand follow the mark | no example in the template: it has no held objects |

## Trying a new look (Shinobi Hollow and DEEPHOLD)

Added on 2026-12-27, from one session that tried the Susuki engine on two finished games and rebuilt the buildings of
one of them. Shinobi Hollow is a pixel-art village builder, DEEPHOLD a self-running colony simulation.

| What happened | Lesson | Where it lives here |
| --- | --- | --- |
| Asked to try an engine, the agent copied three of its lighting tricks onto the old art. The owner turned it down | Try a tool the way it is meant to be used, with new art, before judging it | `use-susuki` skill, section 1 |
| The first proper test, 13 new models in the real engine, turned the agent's verdict of "skip the engine" around, and won the owner over | A look is judged from pictures of the real thing. Build the small real version early | `use-susuki` skill; evidence review |
| A browser test counted 700 frames and was reported as "it draws". The canvas was blank, and so was a plain red one | Run the test on something that must work first. Without that it proves nothing | `use-susuki` skill, section 5 |
| Buildings were "meh": four cultures and every trade had the same open box | Shape before texture: squint, and each kind must still be told apart | VISUAL_GUIDE §3.7 |
| Mock-ups were drawn inside the running game, on the same four villages, before and after | Discuss a look over pictures of the same moment, not over descriptions | VISUAL_GUIDE §3.7 |
| Ten effects went into one copy, each with its own switch, and the weak ones were named | Offer ideas so that each can be refused alone, and say which are weak | habit; no gate enforces it |
| Moving sun shadows doubled the drawing time in dense woods. Leaving out those hidden inside the wood brought it to 5% | Measure each effect alone, on and off in one run | habit; no gate enforces it |
| A film clip called "Morning mist" showed rain and no mist | Watch the film before it is sent. A caption is a claim | `visual-review` skill |
