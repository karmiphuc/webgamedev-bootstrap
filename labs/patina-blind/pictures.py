"""Picture work of the blind test. Runs in Patina's own Python (it has numpy, scipy and Pillow).
  pack blue|rusty EXPORT_DIR OUT_DIR     Patina's PNG export -> the file names of the AnyMechs viewer
  flat SCANS_DIR OUT_DIR                 the scans' mean colours and nothing else: the control
  trials RUN_DIR SEED                    shots -> numbered pairs in trials/, the answers in key.json
  sheet SHOTS_DIR FILE                   the eight pictures of a look on one sheet (duel.mjs)
  pairs DUEL_DIR                         both objects side by side as pairs.json says (duel.mjs)"""
import glob
import json
import os
import random
import sys

import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import uniform_filter

FILES = {
    "blue": ("blue_metal_plate_diff_2k", "blue_metal_plate_arm_2k", "blue_metal_plate_nor_gl_2k"),
    "rusty": ("rusty_metal_sheet_Diffuse", "rusty_metal_sheet_arm", "rusty_metal_sheet_nor_gl"),
}
CROP = 360  # pixels of the shot in a close-up


def pack(metal, export, out):
    def get(kind, mode):
        return Image.open(glob.glob(os.path.join(glob.escape(export), f"*_{kind}.png"))[0]).convert(mode)

    os.makedirs(out, exist_ok=True)
    arm = Image.merge("RGB", [get(k, "L") for k in ("ao", "roughness", "metallic")])
    for name, im in zip(FILES[metal], (get("albedo", "RGB"), arm, get("normal", "RGB"))):
        im.save(os.path.join(out, name + ".jpg"), quality=93, subsampling=0)


def flat(scans, out):
    os.makedirs(out, exist_ok=True)
    for name in sum(FILES.values(), ()):
        mean = np.asarray(Image.open(os.path.join(scans, name + ".jpg")).convert("RGB")).mean((0, 1)).round()
        if "nor_gl" in name:
            mean = np.array([128, 128, 255])
        Image.new("RGB", (64, 64), tuple(int(v) for v in mean)).save(os.path.join(out, name + ".jpg"), quality=100, subsampling=0)


def side_by_side(file, pictures):
    sheet = Image.new("RGB", (1810, 900), "#15181b")
    for i, im in enumerate(pictures):
        im = im.resize((900, 900), Image.LANCZOS)
        ImageDraw.Draw(im).text((14, 8), ("LEFT", "RIGHT")[i], fill="white", stroke_width=2, stroke_fill="black", font_size=26)
        sheet.paste(im, (910 * i, 0))
    sheet.save(file)


def sheet(shots, out):
    files = sorted(glob.glob(os.path.join(glob.escape(shots), "*.png")))
    page = Image.new("RGB", (4 * 506 - 6, 2 * 506 - 6), "white")
    for i, f in enumerate(files):
        page.paste(Image.open(f).convert("RGB").resize((500, 500), Image.LANCZOS), (i % 4 * 506, i // 4 * 506))
    page.save(out)


def pairs(duel):
    with open(os.path.join(duel, "pairs.json"), encoding="utf-8") as f:
        key = json.load(f)
    os.makedirs(os.path.join(duel, "trials"), exist_ok=True)
    for k in key:
        shot = lambda side: Image.open(os.path.join(duel, "shots", side, f"{k['shot']:02d}.png")).convert("RGB")
        side_by_side(os.path.join(duel, "trials", f"{k['n']:02d}.png"), [shot(k["left"]), shot(k["right"])])


def trials(run, seed):
    rnd = random.Random(int(seed))
    shot = lambda mech, maps, view: os.path.join(run, "shots", mech, maps, "paint", view)
    load = lambda *a: np.asarray(Image.open(shot(*a)).convert("RGB")).astype(np.float32)
    mechs = sorted(os.listdir(os.path.join(run, "shots")))
    todo = []
    for mech in mechs:
        views = sorted(os.path.basename(f) for f in glob.glob(os.path.join(glob.escape(run), "shots", mech, "scans", "paint", "*.png")))
        found = []
        for view in views[8:]:  # the first eight show the whole mech
            # The place is chosen by where the scans matter most, never by looking at Patina.
            d = uniform_filter(np.abs(load(mech, "scans", view) - load(mech, "flat", view)).mean(2), CROP)
            h, w, r = *d.shape, CROP // 2
            inner = d[r : h - r, r : w - r]
            y, x = np.unravel_index(inner.argmax(), inner.shape)
            found.append((float(inner.max()), view, (int(x), int(y), int(x) + CROP, int(y) + CROP)))
        found.sort(reverse=True)
        whole = next(v for v in views if "hero" in v)
        w, h = Image.open(shot(mech, "scans", whole)).size
        box = ((w - h) // 2, 0, (w - h) // 2 + h, h)
        todo.append(("test", "whole", mech, whole, box, ("scans", "patina")))
        todo += [("test", "close", mech, v, b, ("scans", "patina")) for _, v, b in found[:3]]
        todo.append(("control", "close", mech, found[0][1], found[0][2], ("scans", "flat")))
    for kind, _, mech, view, box, _ in rnd.sample([t for t in todo if t[0] == "test" and t[1] == "close"], 2):
        todo.append(("same", "close", mech, view, box, ("scans", "scans")))
    rnd.shuffle(todo)
    # Left and right are balanced within each kind, so a habit of clicking one side cannot decide anything.
    for kind in ("test", "control"):
        group = [i for i, t in enumerate(todo) if t[0] == kind]
        turn = [i % 2 for i in range(len(group))]
        rnd.shuffle(turn)
        for i, flip in zip(group, turn):
            if flip:
                todo[i] = (*todo[i][:5], todo[i][5][::-1])
    os.makedirs(os.path.join(run, "trials"))
    key = []
    for n, (kind, size, mech, view, box, sides) in enumerate(todo, 1):
        side_by_side(os.path.join(run, "trials", f"{n:02d}.png"), [Image.open(shot(mech, m, view)).convert("RGB").crop(box) for m in sides])
        key.append(dict(n=n, kind=kind, size=size, mech=mech, view=view, left=sides[0], right=sides[1]))
    with open(os.path.join(run, "key.json"), "w", encoding="utf-8") as f:
        json.dump(key, f, indent=1)
    print(len(key), "pairs")


{"pack": pack, "flat": flat, "trials": trials, "sheet": sheet, "pairs": pairs}[sys.argv[1]](*sys.argv[2:])
