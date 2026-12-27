---
name: use-patina
description: Draw realistic tiling textures or a detailed static 3D prop with Patina, a separate optional toolset, and bring the result into this game. Use in 3D games with a close camera when a wall, floor, metal or prop is needed and Patina is (or may be) installed. Not for pixel art or a high camera. The game never depends on it.
---

# Use Patina (optional)

[Patina](https://github.com/Kim2091/patina-toolset) draws PBR textures and meshes from text files. It is a
separate program on the maker's computer. The game only gets finished files: never add Patina to
`package.json`, to CI or to a build step. When it is missing, say so in one line and use a CC0 scan or model.

## 1. Does it fit?

| Situation | Use |
| --- | --- |
| Pixel art, or the high camera of the `three` preset | Neither. The detail disappears and clashes with the sprites |
| A close-up surface, on a Windows or Linux PC with a graphics card | Patina first. A scan when one fits as it is, and for loose ground such as gravel |
| A static prop judged as a whole | Patina |
| Something that moves, or mechanical parts seen very close | Another tool, for example [AnyMechs](https://github.com/karmiphuc/AnyMechs) |
| macOS, or no graphics card | A CC0 scan or model |

## 2. Find it

Look in `PATINA_HOME`, then for `patina-toolset` beside the game's folder. The program is `.venv/bin/patina`, on
Windows `.venv\Scripts\patina.exe`. Not there? Ask the owner before you install it, beside the game and not inside it:

```sh
git clone --branch v1.0.2 https://github.com/Kim2091/patina-toolset ../patina-toolset
cd ../patina-toolset
uv sync
```

## 3. Make it

Read `patina guide` (textures) or `patina guide shape` (meshes) and work as it says. Start from the nearest recipe in
`presets/`. Add `--device gpu` to what renders: it stops when there is no graphics card, instead of going on slowly.
Keep the source (`.pat`, `.py`) in the game's repository under `art/`. A recipe copied from `presets/` stays under
Apache 2.0, so keep Patina's licence and NOTICE beside it.

```sh
patina export art/wall.pat --profile png --size 1024 --normal gl --device gpu -o OUT     # texture
patina export art/pump.py --format glb --device gpu -o OUT                               # prop
```

## 4. Bring it in

- **Texture:** pack the PNGs into three WebP files with Patina's own Python, which has Pillow (on Windows
  `.venv/Scripts/python.exe`):

  ```sh
  ../patina-toolset/.venv/bin/python .claude/skills/use-patina/scripts/pack.py OUT wall public/assets/textures
  ```

  `wall_c` is the colour, `wall_n` the OpenGL normal, `wall_arm` occlusion, roughness and metal. In three.js:
  `new MeshStandardMaterial({ map: c, normalMap: n, aoMap: arm, roughnessMap: arm, metalnessMap: arm, metalness: 1 })`,
  with `colorSpace = SRGBColorSpace` on the colour only, and `RepeatWrapping` on all. Dispose of all three.
- **Prop:** make it small first. A worn robot of 100,000 triangles went from 26 MB to 7 MB, against 20 MB for the
  whole game (`budgets.assetBytes`), and three.js `GLTFLoader` reads the result as it is:

  ```sh
  npx -y @gltf-transform/cli@4.5.1 webp OUT/object.glb OUT/webp.glb --quality 88
  npx -y @gltf-transform/cli@4.5.1 quantize OUT/webp.glb OUT/small.glb
  ```

  `--size 1024` on the export saves a little more and softens the wear close up. Fewer triangles and fewer worn
  materials help too. Its front looks to +Z.
- Register the files as in the `import-asset` skill: `license` `project-original`, `source` the Patina repository,
  `modifications` the path of the recipe and Patina's version.
- Look at it **in the game**, at the camera the player has, before you refine it. Then the `visual-review` skill.

## Known limits

- Patina works out occlusion by itself and takes none of yours. For rough ground it came out too light.
- `patina start` miscounts fine brick courses. Check the first picture against the original.
- On props, its default wear put chips on open faces. Keep them to edges.
