# Browser game library catalog

Start with the player's problem and the game's existing solution. Keep working art,
controls, rules and tools. If a library helps, try one change in one game with a way
back to the old behaviour. This directory is documentation only. The bootstrap
copies nothing from it and the links grant no permission to redistribute anything.

| Decision | Where to look |
| --- | --- |
| Already included | [Three.js preset](#already-included) for a 3D game. Canvas is the default for new games. |
| Opt-in candidate | [Controls, UI and sound](#controls-ui-and-sound), [rendering](#rendering), [portable export](#portable-export) for a specific unmet need |
| Catalog-only reference | [Techniques and constraints](#catalog-only-references) to study before considering a separate design or licence review |
| Alternative engine | [Engine choices](#alternative-engines) for a new project or deliberate renderer change |

**Where to start**

- If dragging the camera moves the hero, distinguish a tap from a drag before sending a move. Add a stick only for continuous steering.
- If a spell is hard to read, compare a local material flash with a single postprocessing pass. The preset's Three r180 is below the r186 minimum reported for 00GameDevs VFX v1.
- If trees look repetitive at game zoom, try a few baked variants first. Check the game's own foliage and the terrain extra before adding another generator.
- If someone needs to play an attachment without a first online visit, use the [portable export checks](#portable-export).

**Evidence and adoption policy.** Astra 6.3 reviewed the local starter at
`ee492cda`; the linked upstream default-branch revisions, license files and
available package manifests were independently read on 2027-01-01. A source
revision is not a tested or released version. Versions below are declarative
manifest values, not npm availability or runtime guarantees. Before adoption,
select a released version/commit, read its exact license and notices, verify
all transitive packages and asset rights, and run the proposed tests. A matching
peer range merely admits a trial. The Three and Rapier local package details
come from the [Three preset](../../presets/three/preset.json) and its
[lockfile](../../presets/three/package-lock.json). No external dependency is
installed or pinned by this catalog; no runtime or device test was performed.

## Already included

### [Three.js](https://github.com/mrdoob/three.js)

**Local pin** `three` and `@types/three` 0.180.0 (r180), MIT per lockfile. Upstream HEAD is reference only; do not upgrade automatically. [Reviewed upstream `a4b7d83d`](https://github.com/mrdoob/three.js/commit/a4b7d83da139eb98d1db64a93deef319751abfc4); [code license: MIT](https://github.com/mrdoob/three.js/blob/a4b7d83da139eb98d1db64a93deef319751abfc4/LICENSE).

- **Use** the existing [Three renderer](../../presets/three/src/render/three.ts) for a perspective view over a tile world. It already interpolates sprites, flashes hits and picks the ground plane.
- **Avoid** adding a second Three instance or upgrading for a single effect. Keep Canvas for integer-scaled pixel art and Phaser for games already using its scenes. Choose the preset at creation, as sync preserves game-owned renderers.
- **Test** portrait and landscape fit, project tiles with `toScreen` and pick them back, check the 2× pixel-ratio cap, then repeatedly spawn and remove actors. Texture and geometry counts should settle.

## Opt-in candidates

### Controls, UI and sound

#### [camera-controls](https://github.com/yomotsu/camera-controls)

**Source check:** HEAD manifest declares Three `>=0.126.1` and Node `>=22`; semantic-release placeholder is not a release number. Select a compatible released package before testing. [Reviewed upstream `c5160110`](https://github.com/yomotsu/camera-controls/commit/c51601107e266097edf6a9caa57bfa9eaa77427c); [code license: MIT](https://github.com/yomotsu/camera-controls/blob/c51601107e266097edf6a9caa57bfa9eaa77427c/LICENSE). [Manifest](https://github.com/yomotsu/camera-controls/blob/c51601107e266097edf6a9caa57bfa9eaa77427c/package.json).

- **Use** for deliberate orbit, pan or zoom in a Three game after confirming r180 support. Give one controller ownership of camera pose.
- **Avoid** on a fixed arena. The preset refits the camera on resize and [the app](../../template/src/app/main.ts) sends a move on pointer-down, before a drag can be recognised. Keep the fitted camera and tap controls as fallback.
- **Test** that dragging, pinching and releasing over the HUD enqueue zero moves, a tap enqueues exactly one, and picking still round-trips after zoom, rotation and resize. Check that disposal removes listeners.

#### [nipplejs](https://github.com/yoannmoinet/nipplejs)

**Source check:** root is a monorepo manifest (`@nipple/root` 0.0.0); do not mistake it for a published package. Verify the actual joystick package/version before adoption. [Reviewed upstream `ea425b3e`](https://github.com/yoannmoinet/nipplejs/commit/ea425b3e81deaed14e384a2edcfbbd6a9a50f45b); [code license: MIT](https://github.com/yoannmoinet/nipplejs/blob/ea425b3e81deaed14e384a2edcfbbd6a9a50f45b/LICENSE). [Manifest](https://github.com/yoannmoinet/nipplejs/blob/ea425b3e81deaed14e384a2edcfbbd6a9a50f45b/package.json).

- **Use** for continuous steering on touch devices. Reserve a stick zone outside the stage handler, sample at tick boundaries and map to bounded, validated commands.
- **Avoid** for precise tile selection. A stream of raw touch events can flood the [64-command queue](../../template/src/sim/sim.ts) or trigger tap-to-move. Keep pointer targeting available.
- **Test** the dead zone, a second finger on the HUD, rotation, pointer cancellation and app backgrounding. Release must stop steering. Replay the recorded commands at different display rates and compare hashes.

#### [Anime.js](https://github.com/juliangarnier/anime)

**Source check:** HEAD manifest 5.1.0; optional Three peer `>=0.150.0`. DOM-only use should not introduce another renderer. Verify release/API generation. [Reviewed upstream `271ec678`](https://github.com/juliangarnier/anime/commit/271ec6787976305647d63cb4d406a8b3ca4fe447); [code license: MIT](https://github.com/juliangarnier/anime/blob/271ec6787976305647d63cb4d406a8b3ca4fe447/LICENSE.md). [Manifest](https://github.com/juliangarnier/anime/blob/271ec6787976305647d63cb4d406a8b3ca4fe447/package.json).

- **Use** for a coordinated DOM panel sequence that needs cancellation or reversal.
- **Avoid** timing damage, unlocking actions or advancing the sim in tween callbacks. The [HUD](../../template/src/ui/hud.ts) replaces panel contents and the [reduced-motion CSS](../../template/src/style.css) alone cannot stop a JavaScript timeline. Offer the final static layout immediately.
- **Test** open, reverse, close and reopen during animation. Check focus, one action per click, no detached targets still animating, and immediate usable controls with reduced motion.

#### [ZzFX](https://github.com/KilledByAPixel/ZzFX)

**Source check:** HEAD manifest 1.4.1. Test integration with the existing Sound owner, not a replacement audio lifecycle. [Reviewed upstream `7e0cd48d`](https://github.com/KilledByAPixel/ZzFX/commit/7e0cd48da2c1cb6b16b4a7ad7e87bf3f0cf321b8); [code license: MIT](https://github.com/KilledByAPixel/ZzFX/blob/7e0cd48da2c1cb6b16b4a7ad7e87bf3f0cf321b8/LICENSE). [Manifest](https://github.com/KilledByAPixel/ZzFX/blob/7e0cd48da2c1cb6b16b4a7ad7e87bf3f0cf321b8/package.json).

- **Use** for distinct short synthesized cues when the stock blips are hard to tell apart. Route playback through [Sound](../../template/src/app/audio.ts).
- **Avoid** a second audio context, autoplay or unbounded voices. Keep the existing blips or silence if audio cannot start.
- **Test** silent boot, enable by gesture, repeated toggle, a burst of hits and deaths, tab resume and disposal. Keep at most six active voices and verify that muting leaves the same game hash.

### Rendering

#### [postprocessing](https://github.com/pmndrs/postprocessing)

**Source check:** HEAD manifest 6.39.7 declares Three `>=0.168.0 <0.189.0`, which includes r180. Release and runtime compatibility still require testing. [Reviewed upstream `e51bb4eb`](https://github.com/pmndrs/postprocessing/commit/e51bb4eb878c6122a42011309c5c5d7dd1fd7ee0); [code license: Zlib](https://github.com/pmndrs/postprocessing/blob/e51bb4eb878c6122a42011309c5c5d7dd1fd7ee0/LICENSE.md). [Manifest](https://github.com/pmndrs/postprocessing/blob/e51bb4eb878c6122a42011309c5c5d7dd1fd7ee0/package.json).

- **Use** for one demonstrably useful WebGL pass, such as selective bloom around a spell, after comparing the preset's material flash.
- **Avoid** stacking composers, drawing the scene twice or washing out the approved palette. WebGPU compatibility is unverified. Keep direct `gl.render` available with no offscreen buffers allocated when disabled.
- **Test** matched captures with the pass on and off, including sprite edges and text contrast. Resize at 1× and 2×, toggle repeatedly and count render targets. Check the [visual tests](#visual-tests) below.

#### [EZ-Tree](https://github.com/dgreenheck/ez-tree)

**Source check:** HEAD manifest 1.1.0 declares Three `>=0.167`, which includes r180. Bundled texture and generated-output rights need separate review. [Reviewed upstream `dcf309bd`](https://github.com/dgreenheck/ez-tree/commit/dcf309bd86bd521083d9c70f01f2de45fdc7c457); [code license: MIT](https://github.com/dgreenheck/ez-tree/blob/dcf309bd86bd521083d9c70f01f2de45fdc7c457/LICENSE). [Manifest](https://github.com/dgreenheck/ez-tree/blob/dcf309bd86bd521083d9c70f01f2de45fdc7c457/package.json).

- **Use** for distinctive foreground trees missing from the game's art. Try a few baked variants or shared meshes before generating a forest at runtime.
- **Avoid** replacing authored silhouettes, duplicating [living-terrain](../living-terrain/SKILL.md) plants or making random branches define collision. Keep existing props or billboards for distant views and slower devices.
- **Test** identical placement on reload without consuming simulation RNG. Compare canopy occlusion, ground picking, draw calls and memory at the widest view and after repeated map changes.

The [terrain lab](../living-terrain/package.json) pins its own Three 0.188.0.
Its WebGPU/TSL path and its orthographic WebGL grass both differ from the
preset's perspective WebGL camera. A working lab scene proves neither preset
compatibility nor a reason to switch renderers.

### Portable export

#### [vite-plugin-singlefile](https://github.com/richardtallent/vite-plugin-singlefile)

**Source check:** HEAD manifest 2.3.4 peers Vite `^5.4.21 || ^6.0.0 || ^7.0.0 || ^8.0.0`, Rollup `^4.59.0`; baseline Vite 7.3.6/Rollup 4.65.0 satisfy the declared ranges. Separate export path only; verify actual release. [Reviewed upstream `59e8faa9`](https://github.com/richardtallent/vite-plugin-singlefile/commit/59e8faa9ed8df908baf06b86101641d8abd73ca3); [code license: MIT](https://github.com/richardtallent/vite-plugin-singlefile/blob/59e8faa9ed8df908baf06b86101641d8abd73ca3/LICENSE). [Manifest](https://github.com/richardtallent/vite-plugin-singlefile/blob/59e8faa9ed8df908baf06b86101641d8abd73ca3/package.json).

- **Use** only for an explicitly requested, separate HTML download. Keep the hosted sub-path build, update prompt and offline worker as the supported fallback.
- **Avoid** treating inlined JS and CSS as a complete game. [Vite](../../template/vite.config.ts) currently disables asset inlining. Boot fetches `assets/sprites/atlas.json` and passes an image URL to the renderer. [Credits](../../template/src/ui/hud.ts) fetches `assets/provenance.json` later. Embed all three, inventory any other runtime URLs, and omit the [manifest link](../../template/index.html) and [worker registration](../../template/src/app/offline.ts) from the portable path.
- **Test** each delivery path independently. Report which ones work.

| Check | Evidence to require |
| --- | --- |
| Hosted, warm cache | Keep the [locked desktop test](../../template/tests/e2e/locked.spec.ts). Visit online under the slug, wait for service worker control and the release cache, go offline and reload. |
| Copied HTML, cold start | Copy **only the final HTML** into an empty directory. Use a fresh profile offline before first open. Launch via `file://` without a server, cached files or worker. Require ready state, visible sprites, working movement, populated Credits, save export/import and zero missing or external requests. |
| Hosted, storage denied | Make the `window.localStorage` getter throw before boot. [Boot](../../template/src/app/main.ts) reads it before [SaveSlot](../../template/src/core/save.ts) can catch read/write failures. Require a playable session, a clear persistence warning and working export/import. Test quota failure separately and keep normal reload persistence green. |
| Physical iOS attachment | On an actual iPhone or iPad open the delivered attachment offline through the intended app and Files. Record OS, app, whether JavaScript ran, touch play and save transfer. A preview alone fails. Offer the hosted link if execution is blocked. Chromium device emulation cannot establish this. |

## Catalog-only references

### [00GameDevs VFX](https://github.com/00vchannel/00GameDevs-VFX-Library)

**Source check:** HEAD manifest 1.0.0 requires Three `>=0.186.0` and Node `>=22`; r180 fails the peer gate. Assets/effect provenance and compatible older releases remain unverified. [Reviewed upstream `43f679ec`](https://github.com/00vchannel/00GameDevs-VFX-Library/commit/43f679ec2d98a37c4ede64426d8ac6e55c3757fb); [code license: MIT](https://github.com/00vchannel/00GameDevs-VFX-Library/blob/43f679ec2d98a37c4ede64426d8ac6e55c3757fb/LICENSE). [Manifest](https://github.com/00vchannel/00GameDevs-VFX-Library/blob/43f679ec2d98a37c4ede64426d8ac6e55c3757fb/package.json).

- **Use** as a reference for how anticipation, impact and fade communicate a hit.
- **Avoid** importing v1 on r180, overriding peers or forcing a preset upgrade. Use the existing hit flash and original, short-lived effects driven by `RenderView.events`.
- **Test** any future compatible implementation against the [visual tests](#visual-tests). Trigger overlapping hits, deaths and a reset. Check that effects expire, never reapply damage and leave no orphaned particles.

### [Rapier](https://github.com/dimforge/rapier)

**Local metadata:** `@dimforge/rapier3d-compat` 0.12.0 (Apache-2.0) exists through dev dependency `@types/three`; preset has no physics runtime. Upstream core is Apache-2.0; verify the chosen JS/WASM binding and version separately. [Reviewed upstream `475caa3f`](https://github.com/dimforge/rapier/commit/475caa3ff4646fd9a796b67d14116256f4962bc7); [code license: Apache-2.0](https://github.com/dimforge/rapier/blob/475caa3ff4646fd9a796b67d14116256f4962bc7/LICENSE).

- **Use** to evaluate a genuine rigid-body requirement in isolation. Start with cosmetic debris whose positions cannot affect rules.
- **Avoid** silently making a physics world authoritative. The game saves plain JSON and advances in Node without a renderer. Keep tile movement and simple collision if WASM cannot load or exact resume fails.
- **Test** cold WASM loading under the deployment sub-path, cached offline boot and missing-WASM fallback. For rule changes compare contact order and hashes across Node, browser and a mid-collision save/reload over long runs.

### [WaveFunctionCollapse](https://github.com/mxgmn/WaveFunctionCollapse)

**Source check:** MIT code; the actual license explicitly excludes provided image samples and tiles. Image rights unknown. Algorithm reference only; select a separately reviewed JS implementation if needed. [Reviewed upstream `de7d22e7`](https://github.com/mxgmn/WaveFunctionCollapse/commit/de7d22e705e816b62b4d613199d0463820fcaef3); [code license: MIT (code only; images excluded)](https://github.com/mxgmn/WaveFunctionCollapse/blob/de7d22e705e816b62b4d613199d0463820fcaef3/LICENSE).

- **Use** to study adjacency constraints for offline generation with original tiles. Validate and ship the resulting map as game content.
- **Avoid** copying examples or running unbounded retries during a tick. Local tile matches can still trap a player. Keep a validated hand-built map for contradictions.
- **Test** regeneration from fixed seed and rules, a deliberately impossible tile set, bounded failure and paths from every spawn to its goals. Check that a generator change cannot silently redraw an old save.

### [ProceduralTerrains](https://github.com/ZyFou/ProceduralTerrains)

**Source check:** upstream source license MIT. Target runtime/release and asset rights still require verification. [Reviewed upstream `c3c3920f`](https://github.com/ZyFou/ProceduralTerrains/commit/c3c3920fde535384630402187562c27f38deb8e5); [code license: MIT](https://github.com/ZyFou/ProceduralTerrains/blob/c3c3920fde535384630402187562c27f38deb8e5/LICENSE).

- **Use** to study terrain shaping when the game needs a different landform. Compare one baked heightfield with the existing terrain lab's land and moisture maps.
- **Avoid** layering two height sources over the preset's flat picking plane. Keep the original ground unless drawing, selection and traversability agree.
- **Test** tile centres on slopes, chunk seams, reachable starts and repeatable heights across reloads. Compare bake time and memory with the original map on a phone.

### [Spark](https://github.com/sparkjsdev/spark)

**Source check:** HEAD manifest 2.5.0 declares Three `>=0.180.0` (r180 meets the peer range). GPU backend, memory budget, capture rights and release compatibility remain unverified. [Reviewed upstream `6af54f08`](https://github.com/sparkjsdev/spark/commit/6af54f082c6d11a39418e6ca50a17bccb45170c6); [code license: MIT](https://github.com/sparkjsdev/spark/blob/6af54f082c6d11a39418e6ca50a17bccb45170c6/LICENSE). [Manifest](https://github.com/sparkjsdev/spark/blob/6af54f082c6d11a39418e6ca50a17bccb45170c6/package.json).

- **Use** to assess Gaussian splats for a licensed, scanned backdrop in a close camera shot.
- **Avoid** substituting splats for selectable meshes, navigation or existing stylised scenery. Keep a low-cost mesh or still if memory, sorting or offline assets are a problem.
- **Test** move the camera past translucent actors, check depth ordering and unchanged ground picks, measure first useful frame and peak memory, then block data loading and verify the fallback.

### [WebGL Fluid Simulation](https://github.com/PavelDoGreat/WebGL-Fluid-Simulation)

**Source check:** upstream code MIT; required WebGL capabilities, assets and runtime fit remain unverified. [Reviewed upstream `a2d29293`](https://github.com/PavelDoGreat/WebGL-Fluid-Simulation/commit/a2d292931f19d9b3b9f564e23e6c32729d2121c3); [code license: MIT](https://github.com/PavelDoGreat/WebGL-Fluid-Simulation/blob/a2d292931f19d9b3b9f564e23e6c32729d2121c3/LICENSE).

- **Use** to study a decorative wake or smoke field on a reduced-resolution surface.
- **Avoid** adopting a demo's frame loop or global input handlers, or feeding GPU readback into damage or movement. Keep a sprite trail when render targets are unsupported.
- **Test** missing texture support, context loss, rotation and pause/resume. Measure fill cost at maximum screen size and check that dragging the effect never issues a world command.

### [Q1K3](https://github.com/phoboslab/q1k3)

**Source check:** code MIT; game content and asset rights must be assessed separately. Reference-only, not a gameplay dependency. [Reviewed upstream `8ee93485`](https://github.com/phoboslab/q1k3/commit/8ee934856c3f5de3c584724b9dd554314a911694); [code license: MIT](https://github.com/phoboslab/q1k3/blob/8ee934856c3f5de3c584724b9dd554314a911694/LICENSE.md).

- **Use** as a case study in compact level representation and procedural detail for a size-constrained shooter.
- **Avoid** transplanting game code, levels, sounds or a size-competition build pipeline. Keep readable content tables and the existing validator.
- **Test** an original encoding by round-tripping a small level, rejecting truncated data and comparing spawn positions, collisions, shipped bytes and decode time with the plain version.

### [Trystero](https://github.com/dmotz/trystero)

**Source check:** monorepo HEAD 0.27.1 declares Node `>=26`, which can clash with the starter Node 22 baseline if building from source; verify actual released client package and transport dependencies. No multiplayer by default. [Reviewed upstream `a41699af`](https://github.com/dmotz/trystero/commit/a41699af8434bff25caa17c5670ca94ac9c288a1); [code license: MIT](https://github.com/dmotz/trystero/blob/a41699af8434bff25caa17c5670ca94ac9c288a1/LICENSE). [Manifest](https://github.com/dmotz/trystero/blob/a41699af8434bff25caa17c5670ca94ac9c288a1/package.json).

- **Use** to explore explicitly requested peer sessions after defining who orders commands, which tick accepts them and how peers recover.
- **Avoid** network discovery on normal boot, trusting remote state or using packet arrival order as game time. Keep offline solo play and local saves independent of peers.
- **Test** two clients with late, duplicated, invalid and reordered inputs. Compare hashes at agreed ticks, disconnect the host, block signalling and verify a clean exit to solo play with the original save intact.

### [LYGIA](https://github.com/patriciogonzalezvivo/lygia)

**Restricted, link only.** Actual Prosperity Public License 3.0.0 permits noncommercial use and a limited 30-day commercial trial. Not a permissive production dependency; no bundled shader without compatible separate terms. [Reviewed upstream `d89ae0ac`](https://github.com/patriciogonzalezvivo/lygia/commit/d89ae0acc1dd989b8d6f5ca95d31ceee0e35fd5c); [code license: Prosperity Public License 3.0.0 (restricted)](https://github.com/patriciogonzalezvivo/lygia/blob/d89ae0acc1dd989b8d6f5ca95d31ceee0e35fd5c/LICENSE.md).

- **Use** the link to identify shader techniques worth investigating.
- **Avoid** copying, importing, bundling or remotely including shaders here. A trial does not establish continuing distribution rights. Keep the game's own shader or a standard material.
- **Test** any independently authored alternative on the target backend. Audit source and output for restricted includes or network requests, then compare precision, seams and frame cost on a low-end device.

## Alternative engines

These are separate architectural choices. None is a bootstrap preset. For a
renderer trial, implement [the renderer contract](../../template/src/render/types.ts)
and keep a single simulation clock. Retain the previous renderer until the same
commands, saves and browser tests pass.

### [Babylon.js](https://github.com/BabylonJS/Babylon.js)

**Source check:** upstream code Apache-2.0; exact package set/release and asset rights still require review. [Reviewed upstream `5ea8ffcd`](https://github.com/BabylonJS/Babylon.js/commit/5ea8ffcd4f4dedbffd2ddadb8a4717a171aba718); [code license: Apache-2.0](https://github.com/BabylonJS/Babylon.js/blob/5ea8ffcd4f4dedbffd2ddadb8a4717a171aba718/license.md).

- **Use** for a new 3D project when integrated scene tooling would remove substantial custom work.
- **Avoid** running two 3D engines to gain one material or inspector. Keep the Three preset if the required scene already works.
- **Test** the same arena and camera on both renderers. Compare tile picking, GPU resource release across scene changes and WebGL boot with WebGPU unavailable.

### [PlayCanvas](https://github.com/playcanvas/engine)

**Source check:** upstream engine MIT; verify release. Check editor, service and asset terms separately. [Reviewed upstream `c76b6ff5`](https://github.com/playcanvas/engine/commit/c76b6ff5c608484d46be0047803697ef97634b68); [code license: MIT](https://github.com/playcanvas/engine/blob/c76b6ff5c608484d46be0047803697ef97634b68/LICENSE).

- **Use** when an editor-led entity workflow is central to the team's content production.
- **Avoid** requiring a hosted editor, account or remote scene service to play. Keep local scene data and the existing renderer if exports cannot be reproduced.
- **Test** rebuild from local inputs, serve under a renamed slug, block third-party origins and reload offline after caching. Compare entity placement and verify no duplicate input or update loop.

### [LittleJS](https://github.com/KilledByAPixel/LittleJS)

**Source check:** HEAD manifest 1.31.11 declares Node `>=22.12.0`; verify released version and build environment. Code MIT. [Reviewed upstream `daf1799f`](https://github.com/KilledByAPixel/LittleJS/commit/daf1799f7fe66b99b5fa9118defffa70c4519b90); [code license: MIT](https://github.com/KilledByAPixel/LittleJS/blob/daf1799f7fe66b99b5fa9118defffa70c4519b90/LICENSE). [Manifest](https://github.com/KilledByAPixel/LittleJS/blob/daf1799f7fe66b99b5fa9118defffa70c4519b90/package.json).

- **Use** to evaluate a small 2D arcade project with a measured download constraint.
- **Avoid** replacing crisp Canvas rendering or existing Phaser systems solely for package size. Retain the original preset if engine timing or physics would take over rules.
- **Test** compare compressed builds of the same scene, integer scaling and sprite edges at multiple device pixel ratios. Pause, step exactly 400 ticks and compare the Node hash. Review new captures separately from the Canvas golden.

## Before integrating in a game

1. **Record the decision.** Add a [decision record](../../template/docs/decisions/TEMPLATE.md) for changes to dependencies, versions, renderer, build config, policy or budgets under the game's [charter](../../template/docs/CHARTER.md). Pin the reviewed revision. Check code notices separately from [asset rights](../../template/docs/ASSETS.md), including textures, samples and generated outputs. Record shipped assets in `public/assets/provenance.json` with hashes and credits. Keep restricted material out of public repos.
2. **Keep rules reproducible.** Preserve the seeded 20 Hz [simulation](../../template/src/sim/sim.ts), validated commands, read-only rendering and transient events. Compare the same command trace with the feature enabled and disabled for presentation changes. Saved shape changes require a `SCHEMA` bump, migration, old-save fixture and owner review of the signature.
3. **Exercise the shipped game.** Add focused game-owned tests alongside [the locked suites](../../template/docs/TESTING.md). Run `npm run check:full` for simulation, saves, soak, assets and built desktop/tablet/phone checks. Keep `window.__game`, sub-path boot, reload and offline coverage. Check [configured budgets](../../template/game.config.json) and library-specific resources that the app's lifetime counter cannot see.

### Visual tests

For a future effect, capture the same seed, tick, camera and busy encounter before
and after at **game zoom** on desktop and phone. Put the nearest competing pair
side by side. Verify players can still distinguish them with **colour removed**,
**bloom off** and both off together. Preserve existing shape and selection cues.
Confirm the intended target still receives the command.

Run `npm run evidence` and review the captures in `docs/evidence/<version>/REVIEW.md`.
The pixel golden covers Canvas only. For Three, measure before and after on the
same named GPU at the same resolution, including the weakest target. Keep the
[frame budget](../../template/.claude/skills/frame-budget/SKILL.md) **unchanged**.
Reduce or disable the effect if it exceeds that budget. Record missing timings
and why they are missing. Software rendering alone cannot establish device cost.
