# Compares two folders of pictures and puts what changed on one sheet: python sheet.py OLD NEW SHEET.jpg     (run.mjs calls this)
# Each row: the picture before, the picture now, and what changed made bright. Prints one line of JSON.
import json, os, sys
from PIL import Image, ImageChops, ImageDraw
old, new, sheet = sys.argv[1:4]
rows, same = [], 0
for f in sorted(set(os.listdir(old)) | set(os.listdir(new))):
    if not f.endswith('.png'): continue
    a, b = (os.path.join(d, f) for d in (old, new))
    if not (os.path.exists(a) and os.path.exists(b)): continue
    a, b = Image.open(a).convert('RGB'), Image.open(b).convert('RGB')
    if a.size != b.size: b = b.resize(a.size)
    d = ImageChops.difference(a, b); r, g, bl = d.split()
    d = ImageChops.lighter(ImageChops.lighter(r, g), bl); box = d.getbbox()
    if not box: same += 1; continue
    n = d.histogram(); count = a.width * a.height - n[0]
    rows.append(dict(name=f[:-4], pixels=count, share=round(100 * count / (a.width * a.height), 3), strongest=max(i for i, v in enumerate(n) if v), box=box, pics=(a, b, d)))
rows.sort(key=lambda r: -r['pixels'])
W, H = 480, 270
if rows:
    out = Image.new('RGB', (W * 3, (H + 18) * min(6, len(rows))), '#111'); draw = ImageDraw.Draw(out)
    for i, r in enumerate(rows[:6]):
        a, b, d = r['pics']; x0, y0, x1, y1 = r['box']
        # A small change is shown close up, with some room around it
        w = min(a.width, max(320, (x1 - x0) * 1.3, (y1 - y0) * 1.3 * W / H)); h = w * H / W
        if h > a.height: h = a.height; w = h * W / H
        x = min(max(0, (x0 + x1 - w) / 2), a.width - w); y = min(max(0, (y0 + y1 - h) / 2), a.height - h)
        cut = tuple(int(v) for v in (x, y, x + w, y + h)); top = i * (H + 18)
        draw.text((4, top + 3), f"{r['name']}   {r['share']} % of the picture, strongest {r['strongest']} of 255   |   before, now, change", fill='#fff')
        for k, p in enumerate((a, b, d.point(lambda v: min(255, v * 4 + 40) if v else 0).convert('RGB'))):
            out.paste(p.crop(cut).resize((W, H)), (k * W, top + 18))
    out.save(sheet, quality=82)
for r in rows: del r['pics']
print(json.dumps(dict(same=same, changed=rows)))
