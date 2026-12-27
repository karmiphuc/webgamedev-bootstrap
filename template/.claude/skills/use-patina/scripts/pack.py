"""Patina's PNG export -> three WebP files for a game.

  python pack.py EXPORT_DIR NAME OUT_DIR    writes NAME_c.webp (colour), NAME_n.webp (OpenGL normal),
                                            NAME_arm.webp (occlusion, roughness, metal)

Export with: patina export RECIPE.pat --profile png --normal gl --size 1024 -o EXPORT_DIR
Needs Pillow; Patina's own Python has it.
"""
import glob
import os
import sys

from PIL import Image


def main(export, name, out):
    def get(kind, mode):
        found = glob.glob(os.path.join(glob.escape(export), f"*_{kind}.png"))
        if len(found) != 1:
            sys.exit(f"Expected one *_{kind}.png in {export}, found {len(found)}")
        return Image.open(found[0]).convert(mode)

    arm = Image.merge("RGB", [get(kind, "L") for kind in ("ao", "roughness", "metallic")])
    os.makedirs(out, exist_ok=True)
    for kind, image, quality in (("c", get("albedo", "RGB"), 90), ("n", get("normal", "RGB"), 92), ("arm", arm, 88)):
        path = os.path.join(out, f"{name}_{kind}.webp")
        image.save(path, quality=quality, method=6)
        print(f"{path}  {os.path.getsize(path) // 1024} KB")


if __name__ == "__main__":
    if len(sys.argv) != 4:
        sys.exit(__doc__)
    main(*sys.argv[1:])
