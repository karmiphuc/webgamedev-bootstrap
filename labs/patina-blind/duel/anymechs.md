# Your tool: AnyMechs

You build with the Forge of AnyMechs: Three.js geometry from code, painted by its own wear shader. The checkout is `{{mechs}}`. Read it, change nothing in it.

- Read first: `skills/anymechs/SKILL.md`, `skills/anymechs/references/painting.md`, and the class `Forge` with `palette` and `paint` in `src/rig/forge.js`. Good models of how to build with it: `src/rig/parts.js` (bearings, bolts, vents, plates), `src/rig/weapons.js`, `src/rig/plating.js`, `src/rig/siege.js`.
- Write `object.js` in this folder (more `.js` files beside it are fine). It exports `build(f, p, tools)`: `f` is a Forge, `p` its palette, `tools` has `THREE`, `paint` and `Forge`. Import helpers with paths from the checkout's root: `import { bolt } from '/src/rig/parts.js'`.
- `f.bind(joint)` first: `f.joint(null, 0, 0, 0, 'root')` is made for you and bound. Own colours: `paint(0xaabbcc, rough, metal, light, .5)`; the last number .5 makes it enamel that chips and gets dirty, 0 leaves it bare.
- **Build it about 10 units tall**, whatever its real height, y up, front towards -z, standing on y = 0. The panel lines, bevels, bolts and wear of the Forge are made for things of that size. The studio brings both objects to the same height.
- Look: `{{look}}`
