# Thin rust film and dirt on a hammered sheet with ridged seams, for the AnyMechs steel parts and the studio floor.
# The shader reads raw values: albedo green (dirt), albedo red minus blue (.11 to .3 = rust film), roughness, normal.
gloss   = 0.832    # roughness of the plain film
rust    = 0.137    # mean of red minus blue
patchy  = 1.0      # large rusty and clean areas
weave   = 1.0      # upright and level streaks of the film
eaten   = 1.0      # dark glossy places where the film is gone
dirt    = 1.0      # dark dots in the albedo
dents   = 1.0      # height of ridges, pits and buckles
grain   = 1.0      # finest roughness of the surface

# places in pixels of a 1024 tile
patches = [                                                                                    # x, y, half width, half height, rougher (+) or glossier (-)
    (880, 165, 130, 100, 0.095), (200, 170, 140, 110, 0.055), (770, 70, 60, 60, -0.02), (730, 290, 130, 60, -0.035), (40, 330, 90, 90, -0.025),
    (520, 910, 130, 110, -0.045), (270, 880, 60, 100, -0.04), (950, 780, 110, 90, 0.02), (690, 760, 130, 110, -0.02), (120, 560, 70, 60, 0.02), (640, 560, 90, 90, -0.015), (1000, 560, 60, 110, -0.02),
]
ridges  = [(17, [(30, 90, 0.2), (95, 180, 0.5), (200, 300, 0.25), (400, 500, 0.3), (505, 590, 0.4), (595, 655, 0.25), (740, 835, 0.5), (850, 950, 0.5), (960, 1050, 0.3)]),
           (406, [(0, 45, 0.25), (45, 115, 0.35), (130, 240, 0.15), (250, 345, 0.35), (360, 435, 0.4), (450, 530, 0.4), (585, 675, 0.75), (690, 790, 0.4), (820, 890, 0.2), (895, 975, 0.6), (965, 1022, 0.35)]),
           (718, [(-10, 50, 0.3), (60, 145, 0.75), (165, 250, 0.6), (290, 385, 0.3), (430, 520, 0.6), (510, 620, 0.35), (640, 735, 0.15), (760, 835, 0.35), (850, 940, 0.45), (945, 1022, 0.4)])]
pillows = [(ry, a, b, up) for ry, row in ridges for a, b, up in row]
uprights = [                                                                                   # x, from, to, height
    (345, 60, 195, 0.4), (335, 455, 560, 0.4), (335, 575, 670, 0.4), (692, 600, 800, 0.12), (215, 830, 980, 0.1), (610, 440, 690, 0.12), (150, 210, 340, 0.12), (480, 850, 1000, 0.12)]
pits    = [(957, 3, 0.35), (206, 36, 0.4), (68, 37, 0.3), (685, 42, 0.45), (356, 196, 0.35), (580, 199, 0.5), (291, 216, 0.5), (384, 227, 0.45), (509, 1, 0.25), (320, 177, 0.2),
           (355, 388, 0.3), (439, 390, 0.25), (539, 390, 0.25), (804, 391, 0.5), (246, 384, 0.25), (684, 422, 0.2), (313, 558, 0.2), (349, 576, 0.25), (676, 620, 0.25), (849, 702, 0.25),
           (274, 705, 0.4), (404, 740, 0.35), (547, 738, 0.45), (154, 736, 0.2), (750, 740, 0.2), (1019, 901, 0.4), (900, 820, 0.2), (706, 885, 0.2), (886, 345, 0.3), (92, 297, 0.2)]

@helper
def dot(x, y, size, seed, chance, small, large):                       # one round dot in each cell
    x, y = x - 1024 * floor(x / 1024), y - 1024 * floor(y / 1024)      # round the border
    i, j = floor(x / size), floor(y / size)
    rad = mix(small, large, rnd(i, j, seed + 1) ** 2)
    px = x - size * (i + 0.5 + 0.55 * (rnd(i, j, seed + 2) - 0.5))
    py = y - size * (j + 0.5 + 0.55 * (rnd(i, j, seed + 3) - 0.5))
    return (1 - smoothstep(hypot(px, py), rad - 0.6, rad + 0.9)) * smoothstep(chance - rnd(i, j, seed), 0, 0.15)

@pixel(units=1024, out="color rough height")
def sheet(x, y):
    qx, qy = x + 45 * fbm(x, y, 70, 70, 1, 5, 0.65), y + 45 * fbm(x, y, 70, 70, 2, 5, 0.65)
    area = 0
    for px, py, w, h, up in patches:
        dx, dy = qx - px, qy - py
        dx, dy = dx - 1024 * round(dx / 1024), dy - 1024 * round(dy / 1024)
        area += up * (1 - smoothstep(hypot(dx / w, dy / h), 0.4, 1.3))
    area = patchy * (0.95 * area + 0.05 * fbm(qx, qy, 150, 170, 3, 3, 0.7))
    # clouds in every size, then the weave: upright streaks nearly everywhere, level ones in places
    f = area + 0.2 * fbm(x, y, 34, 50, 4, 6, 1)
    up_ = noise(x, y, 2.6, 45, 5) + 0.7 * noise(x, y, 5, 80, 6) + 0.8 * noise(x, y, 14, 70, 7)
    level = noise(x, y, 45, 2.6, 8) + 0.7 * noise(x, y, 70, 5, 9) + 0.7 * noise(x, y, 60, 13, 10)
    where = smoothstep(noise(x, y, 130, 130, 11), -0.4, 0.5)
    f += weave * 0.023 * (up_ * (1.1 - 0.5 * where) + level * (0.3 + 0.65 * where))
    # places where the film is gone: torn, grainy, with light grains standing in them
    grains = noise(x, y, 4.2, 4.6, 14)
    gone = 1.05 * fbm(x + 0.4 * (qx - x), y, 44, 95, 12, 6, 0.75) + 0.17 * up_ + 0.1 * level - 7.5 * area - 0.2 - 0.2 * noise(x, y, 7, 7, 13)
    gone = smoothstep(gone, 0, 0.4)
    f -= eaten * 0.13 * gone * (1 - 0.75 * max(smoothstep(grains, 0.1, 0.6), max(dot(x + 3, y, 8, 61, 0.7, 1, 2.6), dot(x, y + 5, 8, 65, 0.5, 1, 2.6))))
    f = 0.12 * (1 - exp(-f / 0.12)) if f > 0 else f                      # the film has an upper limit: light places are flat, dark ones deep
    rough = gloss + f

    # colour: rust goes with roughness, dirt sits in it as dark dots
    v = rough - 0.82
    own = 0.1 * fbm(x, y, 70, 50, 23, 6, 0.95)
    red = rust - 0.01 + 1.35 * v + 0.018 * noise(x, y, 2.6, 2.6, 22) + own
    dense = 0.5 + 5 * v + 0.9 * fbm(x, y, 34, 40, 24, 5, 0.8)
    dots = smoothstep(0.7 * noise(x, y, 3.6, 3.8, 25) + 0.4 * noise(x, y, 7, 7, 26) + 0.14 * up_ + 0.1 * level + 0.7 * (dense - 0.8), 0.08, 0.8)
    often = clamp(0.1 + 0.75 * dense, 0, 1)
    dots = max(dots, max(dot(x, y, 8, 51, 0.7 * often, 0.9, 2.5), dot(x + 4, y + 3, 8, 55, 0.7 * often, 0.8, 2.2)) * (0.45 + 0.6 * dense))
    dots = max(dots, 0.6 * dot(x + 1, y + 2, 4, 59, often, 0.5, 1.1))
    g = 0.443 - 0.38 * v - 0.3 * own - dirt * 0.115 * dots * clamp(0.5 + 0.6 * dense, 0.4, 1.4) + 0.02 * fbm(x, y, 130, 110, 29, 4, 0.7) + 0.02 * noise(x, y, 5, 5, 30) + 0.016 * noise(x, y, 2, 2, 28)
    red += 0.05 * dots
    r = 0.473 - 0.035 * dots + 0.03 * fbm(x, y, 130, 110, 29, 4, 0.7) + 0.026 * noise(x, y, 2, 2, 28) + 0.02 * noise(x, y, 5, 5, 30)
    b = clamp(r - red, 0.03, 0.47)

    # the hammered sheet: ridges in pillows between nails, pits, soft upright buckles
    h = 0.12 * noise(x, y, 60, 260, 31) + 0.1 * noise(x, y, 120, 120, 32) + 0.02 * noise(x, y, 22, 40, 33)
    for ry, a, b2, up in pillows:
        c, half = (a + b2) / 2, (b2 - a) / 2
        dx = x - c
        dx -= 1024 * round(dx / 1024)
        if abs(dx) < half + 14:
            dy = y - ry - 10 * noise(x, 7, 120, 9, 34) - 0.2 * dx * noise(c, 3, 60, 9, 35)
            dy -= 1024 * round(dy / 1024)
            long = 1 - smoothstep(abs(dx) / (half + 14) + 0.12 * noise(x, y, 25, 25, 37), 0.1, 1)
            h += up * long * (0.6 * exp(-(dy / 12) ** 2) + 0.55 * exp(-sqrt(dy * dy + 30) / 34)) * (1 + 0.5 * noise(x, y, 30, 18, 38))
    for ux, a, b2, up in uprights:
        c = (a + b2) / 2
        dx, s = x - ux - 5 * noise(4, y, 9, 60, 36), abs(y - c) / (0.5 * (b2 - a) + 6)
        if s < 1:
            h += up * (1 - smoothstep(s, 0.45, 1)) * exp(-(dx / 13) ** 2)
    for px, py, up in pits:
        dx, dy = x - px, y - py
        dx, dy = dx - 1024 * round(dx / 1024), dy - 1024 * round(dy / 1024)
        d = hypot(dx / 1.25, dy)
        if d < 60:
            h -= up * (0.7 * exp(-(d / 8) ** 2) + 0.3 * exp(-d / 18))
    h = dents * h + grain * (0.026 * noise(x, y, 1.7, 1.7, 41) + 0.02 * noise(x, y, 4.5, 4.5, 42)) - 0.03 * dots
    return (255 * r, 255 * clamp(g, 0.2, 0.5), 255 * b), rough, h

s = sheet()
material(relief=1 / 1024, ao_radius=0.005, tile_size=1.0, base=surface(albedo=s.color, roughness=s.rough.clamp(0.6, 0.94), metallic=0, height=s.height))
