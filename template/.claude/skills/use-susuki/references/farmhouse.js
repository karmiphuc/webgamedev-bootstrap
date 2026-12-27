// A worked example for bake.mjs: a thatched farmhouse and a paper lantern, drawn voxel by voxel.
// x runs left to right, y back to front (the front is high y), z up from the ground. A person is about 30 voxels tall.
// makeSheet, mul, mix, hash, fn and disc come from Susuki's own core. The rest is here to be copied and changed.
var GLOW = [255, 204, 122], REDLAMP = [255, 112, 72], TIMBER = [92, 62, 44], DARKW = [62, 43, 36], PLASTER = [232, 220, 194], WOOD = [146, 104, 66], STONE = [128, 126, 132];
function kit(w, h, n) {
  var S = makeSheet(w, h, n), K = { S: S, cx: (w - 1) / 2, cy: (h - 1) / 2 };
  K.set = function (x, y, z, c) { if (c) S.set(Math.round(z), Math.round(x), Math.round(y), c); };
  K.box = function (x0, y0, z0, x1, y1, z1, c) {
    c = fn(c);
    for (var z = Math.round(z0); z <= Math.round(z1); z++) for (var y = Math.round(y0); y <= Math.round(y1); y++) for (var x = Math.round(x0); x <= Math.round(x1); x++) { var k = c(x, y, z); if (k) S.set(z, x, y, k); }
  };
  // four walls 2 px thick round a dark floor; col(side, t, len, z): side 0 back, 1 right, 2 front, 3 left. null leaves an opening
  K.walls = function (cx, cy, hx, hy, z0, z1, col, solid) {
    var x0 = Math.round(cx - hx), x1 = Math.round(cx + hx), y0 = Math.round(cy - hy), y1 = Math.round(cy + hy);
    for (var z = z0; z <= z1; z++) for (var y = y0; y <= y1; y++) for (var x = x0; x <= x1; x++) {
      var dx = Math.min(x - x0, x1 - x), dy = Math.min(y - y0, y1 - y);
      if (Math.min(dx, dy) >= 2) { if (solid || z === z0) S.set(z, x, y, [38, 30, 32]); continue; }
      var side, t, len;
      if (dy <= dx) { side = y - y0 <= y1 - y ? 0 : 2; t = x - x0; len = x1 - x0 + 1; } else { side = x - x0 <= x1 - x ? 3 : 1; t = y - y0; len = y1 - y0 + 1; }
      var c = col(side, t, len, z); if (c) S.set(z, x, y, c);
    }
  };
  // a roof from half-size HX, HY at z0 to RX, RY at z0 + n. pow > 1 flares the eaves. up: the corners sweep upward
  K.roof = function (cx, cy, z0, n, HX, HY, RX, RY, pow, col, o) {
    o = o || {}; var up = o.up || 0;
    for (var k = 0; k <= n; k++) {
      var q = Math.pow(1 - k / n, pow), hx = RX + (HX - RX) * q, hy = RY + (HY - RY) * q;
      for (var y = Math.floor(cy - HY - 1); y <= cy + HY + 1; y++) for (var x = Math.floor(cx - HX - 1); x <= cx + HX + 1; x++) {
        var dx = Math.abs(x - cx), dy = Math.abs(y - cy); if (dx > HX || dy > HY) continue;
        var corner = (HX - dx) + (HY - dy), inside = dx <= hx && dy <= hy;
        if (up && k < up) { if (corner < (up - k) * 3) inside = false; }
        if (up && k >= up && k <= up + 3 && corner < 11 - (k - up) * 3 && Math.min(HX - dx, HY - dy) < 4) inside = true;
        if (!inside) continue;
        var front = (hy - dy) < (hx - dx), rib = front ? x - Math.round(cx) + 200 : y - Math.round(cy) + 200;
        var c = col(rib, k, k / n, front, x, y); if (c) S.set(z0 + k, x, y, c);
      }
    }
  };
  return K;
}
function thatch(base) {
  return function (rib, k, t, front, x, y) {
    if (k <= 3) { var e = hash(rib, k, 3) % 5 * 0.035; return mul(base, (k % 2 ? 0.62 : 0.5) + e); }
    var streak = hash(rib >> 1, (k + hash(rib >> 1, 1, 1) % 5) >> 2, front ? 2 : 5), c = mul(base, 0.78 + 0.26 * t + streak % 6 * 0.028);
    if (hash(x, y, k) < 7) c = mul(c, 0.8);
    if (hash(x >> 2, y >> 2, 8) < 10 && t < 0.55) c = mix(c, [104, 128, 62], 0.55);         // moss
    return c;
  };
}
function shoji(t, w, z, z0, z1) {                                                        // a paper screen with a wooden grid
  if (z === z0 || z === z1 || t === 0 || t === w - 1) return TIMBER;
  return (t % 5 === 0 || (z - z0) % 5 === 0) ? [176, 122, 70] : GLOW;
}
function buildFarmhouse(p) {
  var K = kit(100, 84, 64), S = K.S, cx = 49.5, cy = 38.5;
  K.box(cx - 37, cy - 26, 0, cx + 37, cy + 26, 2, function (x, y, z) { return mul(STONE, 0.6 + z * 0.12); });
  K.box(cx - 36, cy + 20, 3, cx + 36, cy + 33, 4, function (x, y, z) { return mul(WOOD, y % 4 === 0 ? 0.76 : 1.02); });
  [-35, -18, 18, 35].forEach(function (d) { K.box(cx + d - 1, cy + 31, 0, cx + d + 1, cy + 33, 17, TIMBER); });
  K.walls(cx, cy, 33, 23, 3, 19, function (s, t, len, z) {
    var h = z - 3;
    if (t < 2 || t > len - 3 || h > 13) return TIMBER;
    if (s === 2) { if (t >= 6 && t < 32) return h < 13 ? shoji((t - 6) % 13, 13, h, 0, 12) : TIMBER; if (t >= 38 && t < 50) return h < 12 ? (t === 38 || t === 49 ? TIMBER : h > 8 ? (t % 4 === 0 ? mul(p.cloth, 0.7) : p.cloth) : [34, 27, 30]) : TIMBER; }
    if (s !== 2 && t > len / 2 - 6 && t < len / 2 + 6 && h > 4 && h < 11) return t % 3 ? GLOW : TIMBER;
    if (t % 13 === 0) return TIMBER;
    return h < 5 ? (t % 2 ? mul(WOOD, 0.62) : mul(WOOD, 0.72)) : mul(PLASTER, 0.88 + hash(t >> 1, h >> 1, s) % 4 * 0.025);
  }, true);
  K.roof(cx, cy + 2, 17, 32, 46, 37, 21, 2, 1.12, thatch(p.straw));
  K.box(cx - 23, cy, 48, cx + 23, cy + 4, 51, function (x, y, z) { return mul(p.straw, z === 51 ? 0.95 : 0.6); });
  for (var i = -20; i <= 20; i += 8) { K.box(cx + i - 1, cy - 2, 49, cx + i + 1, cy + 6, 50, DARKW); K.box(cx + i - 1, cy, 51, cx + i + 1, cy + 4, 53, TIMBER); }
  // firewood under the eaves
  for (var a = 0; a < 9; a++) for (var b = 0; b < 4; b++) K.box(cx - 40, cy - 16 + a * 3, b * 3, cx - 35, cy - 14 + a * 3, b * 3 + 2, function (x, y, z) { return x < cx - 39 ? [206, 160, 104] : mul(WOOD, 0.7); });
  S.emissive = [GLOW]; return S;
}
function buildPaperLantern() {
  var K = kit(20, 20, 46), S = K.S, c = 9.5, z;
  K.box(c - 2, c - 2, 0, c + 2, c + 2, 2, mul(STONE, 0.8)); K.box(c - 0.6, c - 0.6, 3, c + 0.6, c + 0.6, 42, TIMBER); K.box(c - 6, c - 0.6, 39, c + 6, c + 0.6, 40, DARKW);
  [-6, 6].forEach(function (d) { for (z = 0; z < 11; z++) disc(S, 27 + z, c + d, c, z === 0 || z === 10 ? 1.7 : z === 1 || z === 9 ? 2.6 : 3.3, z === 0 || z === 10 ? DARKW : z === 5 ? [255, 176, 96] : REDLAMP); });
  S.emissive = [REDLAMP, [255, 176, 96]]; return S;
}

// w, h: the size of a slice; count: how many slices. S.emissive lists the colours that shine. A paint is one colouring.
var MODELS = [
  { id: "farmhouse", w: 100, h: 84, count: 64, build: buildFarmhouse, solid: [38, 30], paints: [
    { name: "Straw", straw: [206, 168, 92], cloth: [62, 84, 140] },
    { name: "Old thatch", straw: [164, 138, 90], cloth: [150, 58, 50] }
  ] },
  { id: "paper-lantern", w: 20, h: 20, count: 46, build: buildPaperLantern, solid: 3, paints: [{ name: "Red", a: [255, 112, 72], b: [92, 62, 44] }] }
];
