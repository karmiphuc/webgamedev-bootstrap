---
name: use-susuki
description: Model buildings, trees and props as voxels in code with Susuki, a separate optional toolset, and bake them into sprites from any angle for this game. Only when the owner asks for this look (sprite stacks, voxel pixel art, Susuki). Never the default, and not a reason to change a game's art direction. The game never depends on it.
---

# Use Susuki (optional)

[Susuki](https://github.com/Baylel-Games/susuki) (MIT) is a pixel-art engine in which an object is a stack of flat
slices, so it can be turned and lit like 3D while every pixel stays hand-placed. The art is code: an agent writes it,
looks at the picture and corrects it.

**One possible style, not the goal.** The game's own reference and brief decide the look. If the owner has not asked for
this one, go on without it. At most name it once as an idea while the art direction is still open.

## 1. Which way?

| Way | Take it when | What it costs |
| --- | --- | --- |
| **Bake sprites** (sections 2 to 4) | The default. The camera does not turn, and the game stays on this kit | One angle per sprite. Light and shadow are fixed in the picture |
| **The whole game in Susuki** (section 5) | The owner wants a camera that turns, night lamps and wind in the grass, and says so | It leaves this kit: Rust, WebGPU, and none of the locked tests, saves or offline play |

Not for a game that already has an approved look with outlines, light or pixel size of its own, unless all of its
art is replaced: mixed styles fail the style gate. Susuki's lighting tricks copied onto old sprites look like
neither. That was tried first, and the owner turned it down.

## 2. Find it

Look in `SUSUKI_HOME`, then for `susuki` beside the game's folder. Not there? Ask the owner before you fetch it,
beside the game and not inside it. This leaves out 240 MB of one demo's art:

```sh
git clone --filter=blob:none --no-checkout https://github.com/Baylel-Games/susuki ../susuki
cd ../susuki
git sparse-checkout set --no-cone '/*' '!/examples/viraj/'
git checkout 4b40e35          # 0.2.0, the version this was tried with
```

Baking needs only Node. Rust is needed for section 5 alone.

## 3. Make it

Copy `references/farmhouse.js` to `art/` in the game and change it. It holds a farmhouse, a paper lantern and the
helpers behind them: walls, flared roofs, thatch.

- Work at one size: a person is about 30 voxels tall, a house 60 to 130 wide.
- Shape first: roof, walls, one thing that says what the building is for. Texture last.
- Give each surface two or three shades of one colour, picked by `hash`, never by `Math.random`.
- Do not paint shadows on: the renderer lights the stack.
- List what shines in `S.emissive`, and use that exact colour for nothing else.

## 4. Bake and bring it in

```sh
node .claude/skills/use-susuki/scripts/bake.mjs art/village.js OUT --facings 8 --tilt 48.6
```

It writes `village.png` and `village.json`. A frame is called `model-paint-facing`; `ax`, `ay` is the point that
stands on the ground. Facing 0 shows the front, and one is enough for a building that never turns. `--tilt` must be
the camera angle in ART_DIRECTION §1: 25 is nearly a side view, 90 straight down.

- **Look at the PNG before anything else.** A model that is right in code can still be a brown lump.
- Edges are hard, so the asset gate accepts them. The frames are not on the tile grid and have more colours than
  `pixelArt.maxColorsPerSprite`: the gate warns, once per frame. Say so in the pack's `modifications`.
- The soft halo of a lamp is left out. The game draws its own light.
- Register the files as in the `import-asset` skill: `license` `project-original`, `source` this repository,
  `modifications` the path of the model file and Susuki's commit. Models copied from Susuki's own `art/` are MIT:
  register those as such, with its licence text.
- Then the `visual-review` skill, in the game, at the size the player sees.

## 5. The whole game in Susuki

Start in Susuki's own `AGENTS.md`, from its `examples/lamplighter`. `--page FILE.html` on the baker writes your models
as a page that its `tools/export.js` reads, so nothing is drawn twice.

- Its `--bench` plays and films the game without a window. Slow on a machine without a graphics card, but it works.
- A browser without WebGPU shows nothing: give the page a film to fall back on.
- A machine that cannot show WebGPU photographs a blank canvas, and frames still count up. Photograph a plain red
  canvas first. If that is blank too, the test says nothing about the game.
