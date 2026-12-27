# Your tool: Patina

You build with Patina: a mesh as a Python file, textures as `.pat` recipes. The checkout is `{{patina}}`. Read it, change nothing in it. Command: `{{exe}}` (add `--device {{device}}` to what renders).

- Read first: `patina guide shape`, then `examples/shapes/toaster.py` and `examples/shapes/fuel_pump.py`; `patina shape` lists the tools, `patina shape NAME` explains one. For textures `patina guide`, and `presets/`.
- Write `object.py` in this folder with a `build()`; `.pat` files beside it are fine.
- Real size in metres, z up, front towards -y, standing on z = 0, as the guide says. The studio brings both objects to the same height.
- `m.wear(...)` ages it; a `stuff` can carry a recipe with `picture=`.
- `patina check object.py` finds holes and loose parts. `patina sheet` may be used, but each run of it counts as a look too: note it in `log.md`.
- Look: `{{look}}`
