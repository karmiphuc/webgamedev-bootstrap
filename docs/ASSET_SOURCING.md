# Where to find assets, and what their licences usually are

Licences are **per asset**. The "usual licence" column is a starting expectation, never a
substitute for reading the licence on the author's page or in the download. Record what you
actually found in `public/assets/provenance.json`.

| Source | Content | Usual licence | Notes |
| --- | --- | --- | --- |
| kenney.nl | 2D/3D packs, UI, audio | CC0 | consistent styles across packs; first stop for prototypes (Wayfarer, Ashen audio) |
| Ninja Adventure (Pixel-boy & AAA, itch.io) | 16 px top-down tiles, characters, monsters, UI, music, SFX | CC0 | Wayfarer v2's main art family |
| OpenGameArt.org | everything | mixed: CC0, CC-BY, CC-BY-SA, GPL, OGA-BY | check each entry; many LPC assets are CC-BY-SA/GPL (needs `public-sharealike`) |
| itch.io asset pages | pixel packs, tilesets, UI, audio | set by each creator (CC0, CC-BY, custom "free for personal/commercial use") | custom licences often forbid redistributing raw files: check before committing to a public repo |
| Flare art sources (flareteam on GitHub/OGA) | rigged 3D characters/creatures | per asset; Emberfall used CC-BY 3.0 rigs | pin the revision; some items in the set are CC-BY-SA (Emberfall excluded them) |
| 0 A.D. art (Wildfire Games) | 3D meshes/textures | CC-BY-SA 3.0 | Ashen rendered monuments from it |
| Quaternius, KayKit (Kay Lousberg) | low-poly 3D characters, environments | CC0 (verify per pack) | good fit for the `three` preset |
| Poly Pizza | low-poly 3D models | mixed CC0 / CC-BY | attribution string per model |
| ambientCG | PBR textures, HDRIs | CC0 | Emberfall used a texture dependency from it |
| [Patina](https://github.com/Kim2091/patina-toolset) | tiling PBR textures drawn from text recipes, no scans and no diffusion | your own render: `project-original` | **first choice for close-up 3D surfaces on a Windows or Linux PC with a graphics card**; see "Patina or a scan?" |
| [Susuki](https://github.com/Baylel-Games/susuki) | pixel-art voxel models drawn in code, baked to sprites from any angle | your own models: `project-original`; its example art: MIT | optional style, only when the owner asks for it; see the `use-susuki` skill |
| Lospec | palettes, pixel tutorials | palettes free to use | pick a palette before recolouring packs |
| Freesound | SFX recordings | mixed CC0 / CC-BY / CC-BY-NC | NC is not allowed under public policies |
| Google Fonts | UI fonts | OFL-1.1 / Apache-2.0 | bundle the font file for offline play |
| Original game files, mods, rips | reference look | proprietary | never in a public repo; `private-personal` only, with recorded terms |

## Patina or a scan?

Only for 3D games whose camera comes close to walls, floors and props. In pixel art, or under the
`three` preset's high camera, neither pays off: the detail disappears and it clashes with the sprites.

| Your machine | Start with |
| --- | --- |
| **Windows or Linux PC with a graphics card** | **Patina.** Copy the nearest ready-made recipe and change it. Take a scan when one already fits as it is, for loose ground such as gravel, or when a few rounds do not get there |
| Mac | a CC0 scan (Poly Haven, ambientCG). Patina needs Vulkan and does not run on macOS |
| Cloud session or PC without a graphics card | a CC0 scan. Patina runs on the processor on Linux, but one 1024 surface takes 15 to 35 s |

Why Patina first where it runs: the look is yours to change (size, colour, wear, seed are lines of text
with sliders), the surface has no licence to track, and its page shows a change while you make it.

What was measured (Patina 1.0.2, December 2026, on 4 processor cores **without a graphics card**):
- Blind judges preferred Patina to hand-written numpy for a brick wall, and numpy for gravel.
- The owner chose blind between two welding robots built from one brief: Patina's in all three pictures of the
  whole and one close-up, AnyMechs' in the other three close-ups (motor, hoses, turret). One object, so a first direction.
- Remaking two scanned metals for AnyMechs took an agent 22 minutes and 327k tokens. Close up the result
  tied with the scans in 6 of 12 comparisons and was slightly behind in the other 6. So do not remake a
  scan that already does the job.
- Speed on a real graphics card has not been measured by us. The author reports 5 to 8 s for a 2K export
  on an RTX 5080.
- To compare new objects from both tools, and to time Patina, on your own PC and without knowing which is which:
  [labs/patina-blind](../labs/patina-blind/README.md).

Set up once, beside the game and not inside it (needs git and [uv](https://docs.astral.sh/uv/)):

```sh
git clone --branch v1.0.2 https://github.com/Kim2091/patina-toolset
cd patina-toolset
uv sync
uv run patina guide                                                # read this first
uv run patina gui GAME/art/textures/wall.pat --device gpu          # live page with sliders
uv run patina export GAME/art/textures/wall.pat --device gpu --profile png --size 1024 --normal gl -o OUT
```

`--device gpu` stops with an error when it finds no graphics card, instead of going on slowly without one.

Every new game has the `use-patina` skill, which leads an agent through all of this. It is loosely coupled on
purpose: the game gets finished files and never needs Patina, not to build, to test or to run.

Bringing the result into a game:
- Keep the `.pat` in the game's repository, for example in `art/textures/`: it is the source. A recipe
  copied from Patina's `presets/` stays under Apache 2.0, so keep Patina's licence and NOTICE beside it.
- Pack occlusion, roughness and metal into one picture and save all maps as WebP. A 1024 surface was then
  about 1.25 MB, the same as a scan, against 20 MB for the whole game (`budgets.assetBytes`).
- Provenance: `license` `project-original`, `source` the Patina repository, `modifications` the recipe's
  path and Patina's version.
- Patina works out occlusion itself and takes none of yours; for rough ground it came out too light.

## Licence → policy quick map

| Licence | public-permissive | public-sharealike | private-personal | Obligation |
| --- | --- | --- | --- | --- |
| CC0-1.0 | ✓ | ✓ | ✓ | none (credit anyway) |
| CC-BY-3.0 / 4.0, OGA-BY-3.0 | ✓ | ✓ | ✓ | exact attribution, shown in Credits |
| MIT, OFL-1.1 | ✓ | ✓ | ✓ | keep licence text |
| CC-BY-SA-3.0 / 4.0, GPL | ✗ | ✓ | ✓ | adaptations stay under the same licence |
| CC-BY-NC-* | ✗ | ✗ | ✓ | non-commercial only |
| "personal use only" / proprietary / ripped | ✗ | ✗ | ✓ (`personal-use-only`, `reference-game-adapted`) | private repo, no public deploy |
| unknown / no licence | ✗ | ✗ | ✗ | no licence = no permission |

## Recording a find

```json
{
  "id": "na-monsters",
  "title": "Ninja Adventure — monsters",
  "author": "Pixel-boy & AAA",
  "source": "https://pixel-boy.itch.io/ninja-adventure-asset-pack",
  "license": "CC0-1.0",
  "licenseFile": "LICENSES/ninja-adventure.txt",
  "attribution": "",
  "modifications": "Packed 12 monster sheets into sprites/monsters.png; no pixel edits",
  "files": {}
}
```

Then `npm run assets -- add na-monsters public/assets/sprites/monsters.png`.
