#!/usr/bin/env node
// Turns voxel models written for Susuki into ordinary sprites: one PNG atlas and its JSON, drawn by Susuki's own renderer.
//   node bake.mjs MODELS.js OUT [--facings 8] [--tilt 48.6] [--light 315] [--no-outline] [--page FILE.html]
// Needs a Susuki checkout: SUSUKI_HOME, or a folder called susuki beside the game. The game never needs it.
// MODELS.js is plain JavaScript that ends in `var MODELS = [...]`: see references/farmhouse.js.
// --page also writes the models as a page that Susuki's viewer, tools/export.js and engine read.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { deflateSync } from "node:zlib";

const die = (m) => { console.error(`bake: ${m}`); process.exit(1); };
const args = process.argv.slice(2), opt = { facings: 8, tilt: 48.6, light: 315, outline: true, page: "" }, files = [];
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === "--no-outline") opt.outline = false;
  else if (a === "--page") opt.page = args[++i] ?? die("--page needs a file");
  else if (["--facings", "--tilt", "--light"].includes(a)) { const v = Number(args[++i]); if (!Number.isFinite(v)) die(`${a} needs a number`); opt[a.slice(2)] = v; }
  else if (a.startsWith("-")) die(`did not understand ${a}`);
  else files.push(a);
}
if (files.length !== 2) die("give a models file and a folder to write to");
if (!Number.isInteger(opt.facings) || opt.facings < 1 || opt.facings > 64) die("--facings is a whole number from 1 to 64");
if (opt.tilt < 25 || opt.tilt > 90) die("--tilt is 25 (nearly a side view) to 90 (straight down)");

const home = [process.env.SUSUKI_HOME, "../susuki"].filter(Boolean).map((p) => resolve(p)).find((p) => existsSync(join(p, "art/field-objects.html")));
if (!home) die("no Susuki checkout: set SUSUKI_HOME, or clone it beside the game (see SKILL.md)");
const html = readFileSync(join(home, "art/field-objects.html"), "utf8").replaceAll("\r", "");
const core = html.split("//CORE-START")[1]?.split("//CORE-END")[0] ?? die("this Susuki version has no renderer core where it is expected");
const source = readFileSync(files[0], "utf8");
if (!/\bMODELS\s*=/.test(source)) die(`${files[0]} does not set MODELS`);

const C = new Function(`${core}\n${source}\nreturn { MODELS, prepareSheet, drawStack, outlineStack, lightStack,
  set(w, h, c, v) { W = w; H = h; COUNT = c; VIEW = v; }, height(b) { HEIGHT = b; } };`)();
const angle = (opt.tilt * Math.PI) / 180, squash = Math.sin(angle), spacing = Math.cos(angle) / Math.cos((48.59 * Math.PI) / 180);

const shots = [];
for (const m of C.MODELS) {
  for (const key of ["id", "w", "h", "count", "build", "paints"]) if (m[key] === undefined) die(`model ${m.id ?? "?"} has no ${key}`);
  m.paints.forEach((paint, p) => {
    const view = Math.ceil(Math.hypot(m.w, m.h) + m.count * spacing) + 8, px = view >> 1, py = Math.ceil(m.count * spacing + Math.hypot(m.w, m.h) / 2) + 2;
    C.set(m.w, m.h, m.count, view);
    const sheet = C.prepareSheet(m.build(paint), m.w, m.h, m.count);
    for (let f = 0; f < opt.facings; f++) {
      const buf = new Uint8ClampedArray(view * view * 4), height = new Uint8Array(view * view);
      C.height(height);
      C.drawStack(buf, sheet, px, py, (f * 2 * Math.PI) / opt.facings, squash, spacing, 0);
      C.height(null);
      if (opt.outline) C.outlineStack(buf, [6, 8, 14]);
      C.lightStack(buf, height, sheet, opt.light, m.lightScale ?? 1);
      // hard edges only: the soft halo of a lamp is left to the game
      let x0 = view, y0 = view, x1 = -1, y1 = -1;
      for (let y = 0; y < view; y++) for (let x = 0; x < view; x++) {
        const i = (y * view + x) * 4;
        if (buf[i + 3] < 254) { buf.fill(0, i, i + 4); continue; }
        buf[i + 3] = 255; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      }
      if (x1 < 0) die(`model ${m.id} came out empty`);
      shots.push({ name: `${m.id}-${p}-${f}`, buf, view, x0, y0, w: x1 - x0 + 1, h: y1 - y0 + 1, ax: px - x0, ay: py - y0 });
    }
  });
}

// rows of falling height, 1 px apart
const wide = Math.max(512, ...shots.map((s) => s.w + 2)), frames = {};
let x = 1, y = 1, row = 0;
for (const s of [...shots].sort((a, b) => b.h - a.h)) {
  if (x + s.w + 1 > wide) { x = 1; y += row + 1; row = 0; }
  s.x = x; s.y = y; x += s.w + 1; row = Math.max(row, s.h);
}
const tall = y + row + 1, out = Buffer.alloc(wide * tall * 4);
for (const s of shots) {
  for (let r = 0; r < s.h; r++) Buffer.from(s.buf.buffer, ((s.y0 + r) * s.view + s.x0) * 4, s.w * 4).copy(out, ((s.y + r) * wide + s.x) * 4);
  frames[s.name] = { x: s.x, y: s.y, w: s.w, h: s.h, ax: s.ax, ay: s.ay };
}

const crc = (b) => { let c = -1; for (const v of b) { c ^= v; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; } return ~c >>> 0; };
const chunk = (type, data) => { const t = Buffer.concat([Buffer.from(type, "latin1"), data]), b = Buffer.alloc(t.length + 8); b.writeUInt32BE(data.length, 0); t.copy(b, 4); b.writeUInt32BE(crc(t), t.length + 4); return b; };
const head = Buffer.alloc(13); head.writeUInt32BE(wide, 0); head.writeUInt32BE(tall, 4); head[8] = 8; head[9] = 6;
const raw = Buffer.alloc((wide * 4 + 1) * tall);
for (let r = 0; r < tall; r++) out.copy(raw, r * (wide * 4 + 1) + 1, r * wide * 4, (r + 1) * wide * 4);
const name = basename(files[0]).replace(/\.js$/, "");
mkdirSync(files[1], { recursive: true });
writeFileSync(join(files[1], `${name}.png`), Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]));
writeFileSync(join(files[1], `${name}.json`), `${JSON.stringify({ image: `${name}.png`, facings: opt.facings, tilt: opt.tilt, frames }, null, 1)}\n`);

if (opt.page) {
  const list = C.MODELS.map((m, i) => `  Object.assign({ name: MODELS[${i}].id, view: ${Math.ceil(Math.hypot(m.w, m.h) + m.count * 1.5) + 8}, pos: [${(Math.ceil(Math.hypot(m.w, m.h) + m.count * 1.5) + 8) >> 1}, ${Math.ceil(m.count * 1.5 + Math.hypot(m.w, m.h) / 2) + 2}], maxSpacing: 1.5, shadowSlice: 0, sheetScale: 1, paintLabel: "Paint", note: "" }, MODELS[${i}])`);
  const page = html.replace("//CORE-END", () => `${source}\n//CORE-END`), a = page.indexOf("var OBJECTS = [") + "var OBJECTS = [".length;
  writeFileSync(opt.page, `${page.slice(0, a)}\n${list.join(",\n")}${page.slice(page.indexOf("\n];", a))}`);
}
console.log(`${shots.length} sprites of ${C.MODELS.length} models, ${wide} x ${tall} px, in ${files[1]}`);
