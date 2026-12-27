# Blue painted steel sheet with two folded seams, for the AnyMechs paint shader.
# The shader reads raw values: albedo green (mottling round .24), roughness (above .443 = bare steel), normal (folds), a little occlusion.
tone      = 0.286   # roughness of the plain paint; the albedo follows it
clouds    = 1.0     # large light and dark areas
grime     = 1.0     # streaks and fine mottling of the paint
eaten     = 1.0     # dark speckled places where the gloss is gone
bare      = 0.31    # how far a scratch or chip stands above the paint (bare steel begins at .443)
scratched = 1.0     # share of the small random scratches and specks
seam_wear = 1.0     # chips and rubbed lines along the folds
fold      = 1.0     # height of the folded strips (1 = 2 pixels of 2048)
crease    = 0.05    # how much darker the albedo is in the crease (stands in for occlusion, which the shallow relief cannot give)
groove    = 0.2     # depth of the dark crease at the foot of a fold, in pixels

# places in pixels of a 2048 tile
folds   = [(552, 625, 0.8, 11), (1577, 1650, 2.6, 12)]                                       # left edge, right edge, wobble, seed
patches = [                                                                                    # x, y, half width, half height, lighter (+) or darker (-)
    (1000, 150, 560, 330, -0.045), (1250, 330, 300, 170, -0.02), (900, 470, 330, 110, -0.012), (1000, 1960, 520, 240, -0.045),
    (250, 1950, 380, 250, -0.05), (180, 60, 330, 210, -0.028), (100, 330, 220, 170, -0.02), (300, 1000, 380, 480, 0.012),
    (850, 1160, 360, 110, 0.032), (1350, 1400, 190, 360, 0.032), (1410, 720, 190, 360, 0.03), (1230, 1000, 340, 190, -0.02),
    (1270, 1130, 100, 80, -0.03), (1760, 1385, 130, 110, 0.11), (1720, 1580, 100, 110, 0.14), (1800, 1690, 120, 90, 0.05), (1800, 1800, 220, 120, 0.02),
    (1700, 480, 60, 330, 0.025), (1960, 330, 150, 200, -0.055), (1970, 1920, 190, 170, -0.045), (1850, 800, 170, 200, -0.012),
]
worn    = [(820, 1300, 360, 120, 1), (1230, 1400, 220, 130, 1), (1960, 330, 150, 200, 0.8), (150, 330, 260, 180, 0.7), (1960, 1900, 200, 160, 0.7), (900, 420, 420, 90, 0.5)]
lines   = [                                                                                    # dark rubbed lines: from, to, width, darker
    (1656, 1492, 2048, 1490, 11, 0.12), (1656, 1508, 2048, 1507, 3, 0.13), (1656, 1482, 2048, 1481, 2, 0.05), (0, 1490, 470, 1500, 6, 0.045), (1668, 860, 2048, 862, 1.6, 0.06),
    (1720, 664, 1900, 662, 3, 0.04), (910, 940, 1140, 840, 3, 0.03), (1190, 1090, 1440, 1000, 3, 0.03), (650, 165, 1200, 110, 6, 0.02),
    (0, 1757, 500, 1755, 2.5, 0.035), (1668, 1850, 2048, 1842, 2, 0.05), (0, 95, 540, 82, 2.5, 0.03), (0, 30, 540, 31, 2.5, 0.03),
    (1668, 45, 2048, 48, 3, 0.05), (1668, 1953, 2048, 1960, 2.5, 0.05), (1910, 1520, 1912, 1660, 5, 0.05), (1668, 100, 1950, 96, 2, 0.05),
]
marks   = [                                                                                    # single scratches: from, to, width, strength
    (904, 1997, 1326, 2001, 3.4, 0.9), (847, 578, 1005, 580, 2.2, 0.7), (788, 579, 846, 579, 1.6, 0.4), (1294, 136, 1340, 136, 8, 1.6),
    (398, 333, 462, 334, 4, 1.2), (423, 321, 484, 323, 3, 1), (1360, 1350, 1439, 1354, 3.5, 1), (1668, 1500, 1742, 1500, 3, 0.8),
    (689, 1994, 770, 1996, 3, 0.8), (860, 1662, 946, 1663, 2, 0.7), (757, 132, 808, 131, 3, 1), (634, 1991, 674, 1990, 4, 0.8),
    (53, 1503, 124, 1503, 3, 1), (640, 1655, 1340, 1682, 1.3, 0.5), (1709, 1784, 1735, 1743, 2.4, 1),
    (664, 1268, 664, 1302, 2.5, 0.8), (335, 1391, 335, 1425, 2.5, 1), (1880, 30, 1868, 110, 2.5, 0.8),
    (764, 185, 764, 215, 1.8, 0.8), (1150, 1690, 1160, 1720, 1.6, 0.7), (980, 120, 960, 210, 1.3, 0.5), (1190, 250, 1240, 243, 2.5, 1),
]
chips   = [                                                                                    # single chips: x, y, half width, half height, lean, strength
    (268, 1318, 11, 11, 0, 2), (288, 326, 12, 8, 0, 0.9), (450, 1844, 13, 8, 0, 0.9), (264, 1738, 5, 20, -0.3, 1.3), (280, 1725, 5, 18, -0.2, 1.4),
    (114, 220, 5, 18, -0.3, 1), (129, 206, 4, 17, -0.2, 1), (243, 1667, 4, 16, -0.1, 1), (1344, 1282, 7, 8, 0, 1.2), (819, 1220, 6, 11, 0, 1.2),
    (1992, 275, 6, 11, 0.3, 1.2), (1309, 1435, 9, 6, 0.3, 1.6), (374, 470, 3.6, 7, 0, 1.6), (373, 869, 3.6, 7, 0, 1.6), (594, 1480, 5, 4, 0, 1.5),
    (1622, 1271, 5, 4, 0, 1.5), (592, 236, 20, 27, 0, 1.3), (588, 240, 36, 9, 0, 1.2), (587, 1908, 34, 9, 0, 1.2), (605, 1652, 16, 10, 0, 1.4),
    (567, 1651, 14, 6, 0, 1.4), (563, 1856, 12, 11, 0, 1), (563, 1836, 11, 7, 0, 1.1), (608, 106, 12, 6, 0, 1.2), (607, 184, 8, 8, 0, 0.8),
    (1595, 25, 13, 11, 0, 1), (1617, 1866, 34, 8, 0, 1.1), (590, 322, 16, 4, 0, 0.9), (1620, 1700, 5, 5, 0, 1.2), (1547, 1945, 9, 62, -0.12, 0.9), (1536, 2030, 7, 40, -0.12, 0.9), (1535, 26, 5, 24, -0.1, 0.9),
]

@helper
def ticks(x, y, size, seed, long, wide, chance):                       # one short scratch or speck in each cell
    x, y = x - 2048 * floor(x / 2048), y - 2048 * floor(y / 2048)      # round the border
    i, j = floor(x / size), floor(y / size)
    if rnd(i, j, seed) > chance:
        return 0
    half = 0.5 * long * (0.15 + 0.85 * rnd(i, j, seed + 1) ** 2)
    turn = rnd(i, j, seed + 2)
    way = 1.5708 + 0.25 * (rnd(i, j, seed + 3) - 0.5) if turn < 0.4 else (0.2 * (rnd(i, j, seed + 3) - 0.5) if turn < 0.72 else 3.1416 * rnd(i, j, seed + 3))
    px = x - size * (i + 0.5 + 0.4 * (rnd(i, j, seed + 4) - 0.5))
    py = y - size * (j + 0.5 + 0.4 * (rnd(i, j, seed + 5) - 0.5))
    along, off = px * cos(way) + py * sin(way), py * cos(way) - px * sin(way)
    w = wide * (0.5 + 0.9 * rnd(i, j, seed + 6)) * sqrt(max(0, 1 - (along / half) ** 2))
    return (1 - smoothstep(abs(off), w - 0.8, w + 0.8)) * smoothstep(w, 0, 0.7) * (0.25 + 1.1 * rnd(i, j, seed + 7) ** 1.5)

@pixel(units=2048, out="color rough height")
def sheet(x, y):
    # large areas: borders pushed about, partly soft, partly torn
    qx = x + 70 * fbm(x, y, 150, 110, 1, 6, 0.6)
    qy = y + 60 * fbm(x, y, 170, 90, 2, 6, 0.6)
    right = x - 1650
    right -= 2048 * floor(right / 2048)                                # how far right of the second fold, round the border
    t = tone - 0.013 if right > 925 else tone + mix(0.062, -0.005, smoothstep(right, 0, 800))
    for px, py, w, h, up in patches:
        dx, dy = qx - px, qy - py
        dx, dy = dx - 2048 * round(dx / 2048), dy - 2048 * round(dy / 2048)
        t += clouds * up * (1 - smoothstep(hypot(dx / w, dy / h), 0.35, 1.25))
    violet = smoothstep(fbm(x, y, 420, 260, 81, 4) + 0.45 * (1 - smoothstep(abs(y - 800), 300, 600)) - 0.35 * smoothstep(right, 900, 700), -0.15, 0.6)
    for a, b, wob, seed in folds:                                      # the strips have a tone of their own
        if x > a and x < b:
            t = mix(t, tone - 0.02 + 0.05 * fbm(x, y, 60, 170, 15, 4), 0.62 if a > 1000 else 0.2) - 0.006
    # fine life of the paint
    rub = 1 - smoothstep(abs(y - 1024 + 90 * noise(x, y, 300, 200, 3)), 380, 640) * 1.0
    rub = 1 - rub                                                      # the upper and lower part are rubbed from side to side
    t += grime * (0.03 * fbm(x, y, 110, 80, 4, 5, 0.75) + 0.022 * fbm(x, y, 16, 13, 5, 4, 0.8) + 0.015 * fbm(x, y, 2.5, 2.5, 6, 2) + 0.004 * noise(x, y, 5, 90, 7))
    t += grime * (0.12 + 0.95 * rub) * (0.02 * fbm(x, y, 380, 7, 8, 4, 0.75) + 0.009 * noise(x, y, 120, 2.2, 9))
    e = 0
    for px, py, w, h, up in worn:
        dx, dy = qx - px, qy - py
        dx, dy = dx - 2048 * round(dx / 2048), dy - 2048 * round(dy / 2048)
        e = max(e, up * (1 - smoothstep(hypot(dx / w, dy / h), 0.4, 1.2)))
    e = max(e, 0.8 * smoothstep(fbm(qx, qy, 260, 160, 16, 3), 0.15, 0.5))
    t -= eaten * 0.05 * e * smoothstep(fbm(x, y, 60, 34, 10, 7, 0.85) + 0.3 * e, 0.16, 0.42)
    for ax, ay, bx, by, w, up in lines:
        d, s = line(x, y + 1.5 * noise(x, y, 160, 160, 13), ax, ay, bx, by)
        if d < 2 * w + 3:
            t -= up * (1 - smoothstep(d, 0.4 * w, 0.5 * w + 1.5)) * smoothstep(min(x, 2048 - x), 0, 130) * (0.65 + 0.7 * fbm(x, y, 45, 30, 14))

    # the folded strips
    h, dark, scuff = 0, 0, 0
    for k, (a, b, wob, seed) in enumerate(folds):
        a1, b1 = a + wob * noise(3, y, 9, 230, seed), b + wob * noise(3, y, 9, 260, seed + 20)
        l, r = x - a1, b1 - x                                          # inside the strip both are above 0
        rise = min(1.35 * exp(min(l, 0) / 5) + 0.6 * smoothstep(l, 0, 7), 1.35 * exp(min(r, 0) / 5) + 0.6 * smoothstep(r, 0, 7))
        if l > 0 and r > 0:
            mid = l - 0.5 * (b1 - a1)
            rise += 0.0004 * mid * mid - 0.5
        h += fold * rise * (0.9 + 0.2 * noise(3, y, 9, 300, seed + 30))
        dark = max(dark, max(exp(-((l + 1) / 2) ** 2), exp(-((r + 2) / 2) ** 2)))
        h -= groove * (exp(-((l + 0.5) / 1.3) ** 2) + exp(-((r + 1.5) / 1.3) ** 2))
        # rubbed lines on the edges, chips eating in from them
        ends = smoothstep(abs(y - 1090), 640, 860)
        z = (0.8 * ends if k == 0 else 0.6 * (1 - smoothstep(min(y, 2048 - y), 40, 90)) + 0.12)
        rag = fbm(x, y, 13, 17, 21 + k, 5, 0.65)
        c = max((z + 1.15 * rag - l / 10) * smoothstep(l, 0, 1.5), (z + 1.15 * rag - 0.1 - r / 10) * smoothstep(r, 0, 1.5))
        scuff = max(scuff, 0.95 * smoothstep(c, 0.42, 0.55))
        run = fbm(3, y, 9, 130, 31 + k, 5, 0.6)
        outer = (1 - smoothstep(abs(l + 3.5), 1, 3.2)) * smoothstep(run + 0.45 * ends, 0, 0.35) if k == 0 else (1 - smoothstep(abs(l - 2.5 - 2 * rag), 2.5, 5)) * smoothstep(run + 0.55 * smoothstep(y, 260, 380) * (1 - smoothstep(y, 1960, 2048)), 0, 0.35)
        other = (1 - smoothstep(abs(r - 2), 0.8, 2.6)) * smoothstep(fbm(5, y, 9, 150, 41 + k, 5, 0.6) + (0.25 * smoothstep(y, 1200, 1400) * (1 - smoothstep(y, 1900, 2048)) if k == 0 else 0.4 - 0.4 * smoothstep(y, 1100, 1300) * (1 - smoothstep(y, 1900, 2048))), 0, 0.35)
        scuff = max(scuff, 0.85 * max(outer, other) * (0.7 + 0.8 * fbm(x, y, 4, 25, 51 + k)))
    scuff *= 0.92 * seam_wear

    # scratches and chips, one by one
    m = 0
    for ax, ay, bx, by, w, up in marks:
        d, s = line(x + 2.2 * noise(x, y, 40, 40, 61), y + 3 * noise(x, y, 55, 55, 62), ax, ay, bx, by)
        if d < w + 3:
            w2 = 0.5 * w * (0.75 + 0.9 * fbm(x, y, 22, 22, 63)) * (1 - 0.6 * (2 * s - 1) ** 4)
            m = max(m, up * (1 - smoothstep(d, w2 - 0.7, w2 + 0.9)) * smoothstep(fbm(x, y, 26, 26, 64, 4, 0.7), -0.32, 0))
    for px, py, w, q, lean, up in chips:
        dx, dy = x - px, y - py
        dy -= 2048 * round(dy / 2048)
        if abs(dx) < 2 * w + 8 and abs(dy) < 2 * q + 8:
            d = hypot((dx - lean * dy) / w, dy / q) + 0.75 * fbm(x, y, 14, 9, 65, 5, 0.65)
            m = max(m, up * (1 - smoothstep(d, 0.8, 0.8 + 1.6 / min(w, q))) * (0.85 + 0.5 * fbm(x, y, 6, 6, 66)))
    flock = smoothstep(fbm(x, y, 260, 170, 68, 3), 0.0, 0.5)             # specks and ticks come in swarms
    small = max(max(ticks(x, y, 128, 100, 80, 0.9, 0.07 * scratched), ticks(x, y, 64, 120, 20, 1, 0.4 * scratched * flock)), max(ticks(x + 9, y, 32, 140, 6, 1, 0.8 * scratched * flock), ticks(x, y, 16, 180, 3, 0.7, 0.6 * scratched * flock ** 2), ticks(x, y + 5, 64, 160, 14, 2.4, 0.1 * scratched)))
    m = max(max(m, scuff), small * (0.7 + 0.6 * smoothstep(fbm(x, y, 9, 9, 67), -0.3, 0.1)))
    rough = t + (bare + 0.4 * (tone - t)) * m
    h -= 0.4 * clamp(m - scuff, 0, 1) + 0.12 * min(scuff, 1) + 0.05 * fbm(x, y, 9, 9, 71, 4, 0.8) + 0.9 * fbm(x, y, 420, 330, 72, 5, 0.5) - 0.018 * rub * fbm(x, y, 240, 6, 73, 3) - 0.1 * fbm(x, y, 34, 22, 74, 3) - 0.16 * noise(x, y, 170, 130, 75)

    # colour follows the gloss: matt paint is paler
    u = t - 0.285
    hue = 0.028 * violet - 0.005 + 0.006 * fbm(x, y, 9, 9, 82, 4, 0.8)
    r = 0.1608 + 0.66 * u + 1.2 * hue - 0.8 * crease * dark
    g = 0.244 + 0.55 * u - crease * dark
    b = 0.302 + 0.45 * u + 0.35 * hue - 0.8 * crease * dark
    q = clamp(m, 0, 1.6)
    return (255 * (r + 0.17 * q), 255 * (g + 0.12 * q), 255 * (b + 0.065 * q)), rough, h

s = sheet()
material(relief=1 / 2048, ao_radius=0.005, tile_size=1.0, base=surface(albedo=s.color, roughness=s.rough.clamp(0.17, 0.85), metallic=0, height=s.height))
