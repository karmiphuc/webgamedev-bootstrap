#!/usr/bin/env node
// Blind, held-out test: AnyMechs' scanned metals against Patina's, on this computer.
//
//   node run.mjs                         everything: set up, render, photograph, then vote in the browser
//   node run.mjs --vote RUN              go on voting in a run that exists
//   node run.mjs --count RUN FILE        count votes somebody else wrote ({"1":"L","2":"T",...}), e.g. an agent
//
// Options: --device gpu|cpu|NAME (gpu)   --mechs 4   --repeat 3   --seed N   --no-vote
// Needs Node 22.13+, git, uv, and Chrome or Edge. Everything goes to work/ beside this file; delete it to start afresh.
import { spawnSync } from "node:child_process";
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { cpus, platform, release } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

const HERE = dirname(fileURLToPath(import.meta.url)), WORK = join(HERE, "work"), WIN = platform() === "win32";
const PATINA = join(WORK, "patina-toolset"), MECHS = join(WORK, "AnyMechs"), BIN = join(PATINA, ".venv", WIN ? "Scripts" : "bin");
const exe = (name) => join(BIN, WIN ? name + ".exe" : name);
const PINS = {
  patina: ["https://github.com/Kim2091/patina-toolset", "e891089fd61de3a148bace8b66b9130b48e9a470"], // v1.0.2
  mechs: ["https://github.com/karmiphuc/AnyMechs", "9e1eb079002163dbc648a57b61b795dba9c6348b"],
};
// The recipes were made while looking at Rampart, and Marshal was judged before. Neither says anything new.
const SEEN = ["Rampart", "Marshal"];
const { values: o, positionals: pos } = parseArgs({ allowPositionals: true, options: {
  device: { type: "string", default: "gpu" }, mechs: { type: "string", default: "4" }, repeat: { type: "string", default: "3" },
  seed: { type: "string", default: String(Date.now() % 1e9) }, "no-vote": { type: "boolean" }, vote: { type: "boolean" }, count: { type: "boolean" },
} });

const stop = (why) => { console.error("\n" + why); process.exit(1); };
const say = (s) => console.log(s);
function run(what, cmd, args, opt = {}) {
  const r = spawnSync(cmd, args, { encoding: "utf8", maxBuffer: 1 << 28, ...opt, env: { ...process.env, PYTHONUTF8: "1", ...opt.env } });
  if (r.error?.code === "ENOENT") stop(`${cmd} was not found. ${what} needs it.`);
  if (r.status !== 0) stop(`${what} failed.\n${(r.stdout ?? "").slice(-1500)}\n${(r.stderr ?? r.error?.message ?? "").slice(-2500)}`);
  return r.stdout;
}
const read = (f) => JSON.parse(readFileSync(f, "utf8"));
const write = (f, d) => writeFileSync(f, typeof d === "string" ? d : JSON.stringify(d, null, 1) + "\n");
const median = (a) => [...a].sort((x, y) => x - y)[Math.floor((a.length - 1) / 2)];

// ---------------------------------------------------------------- set up
function clone([url, commit], dir) {
  if (!existsSync(join(dir, ".git"))) { say("getting " + url); run("Getting " + url, "git", ["clone", "-q", url, dir]); }
  run("Choosing the tested version", "git", ["-C", dir, "checkout", "-q", "--force", commit]);
}
function setUp() {
  if (platform() === "darwin") stop("Patina needs Vulkan and does not run on macOS. Use the Windows or Linux PC.");
  mkdirSync(WORK, { recursive: true });
  clone(PINS.patina, PATINA);
  clone(PINS.mechs, MECHS);
  if (!existsSync(exe("patina"))) { say("setting up Patina"); run("Setting up Patina", "uv", ["sync"], { cwd: PATINA }); }
  if (!existsSync(join(MECHS, "node_modules", "playwright-core"))) {
    say("setting up AnyMechs");
    run("Setting up AnyMechs", WIN ? "npm ci" : "npm", WIN ? [] : ["ci"], { cwd: MECHS, shell: WIN });
  }
}
async function findBrowser() {
  if (process.env.CHROME_BIN) return { CHROME_BIN: process.env.CHROME_BIN };
  const { chromium } = await import(pathToFileURL(join(MECHS, "node_modules", "playwright-core", "index.mjs")).href);
  for (const channel of ["chrome", "msedge"]) {
    try { await (await chromium.launch({ channel })).close(); return { BROWSER: channel }; } catch { /* the next one */ }
  }
  stop("Neither Chrome nor Edge could be started. Set CHROME_BIN to a Chrome program.");
}

// ---------------------------------------------------------------- Patina: maps and speed
function renderMetals(dir) {
  const speed = {}, metals = { blue: [2048, /^tone( *)= 0\.286/m, 0.286], rusty: [1024, /^gloss( *)= 0\.832/m, 0.832] };
  let device = "?";
  const timed = (tag, args) => {
    const a = performance.now();
    run("Patina " + tag, exe("patina"), [...args, "--device", o.device]);
    const s = (performance.now() - a) / 1000;
    (speed[tag] ??= []).push(+s.toFixed(2));
    say(`  ${tag.padEnd(26)} ${s.toFixed(1)} s`);
  };
  for (const [m, [size, line, value]] of Object.entries(metals)) {
    const text = readFileSync(join(HERE, "recipes", m + "_metal.pat"), "utf8"), tmp = join(dir, m + ".pat");
    if (!line.test(text)) stop("The recipe of " + m + " has changed: its first value was not found.");
    const name = m === "blue" ? "tone" : "gloss";
    for (let i = 1; i <= +o.repeat; i++) { // another value each time, so that nothing comes out of a cache
      write(tmp, text.replace(line, `${name}$1= ${(value + i * 0.0007).toFixed(4)}`));
      timed(`${m} preview 512`, ["sheet", tmp, "-o", join(dir, m + "_sheet.png")]);
      write(tmp, text.replace(line, `${name}$1= ${(value - i * 0.0007).toFixed(4)}`));
      timed(`${m} final ${size}`, ["export", tmp, "--profile", "png", "--size", String(size), "--normal", "gl", "-o", join(dir, "timing_" + m)]);
    }
    write(tmp, text); // the recipe as it is: these are the maps that are judged
    const out = join(dir, "export_" + m);
    run("Rendering " + m, exe("patina"), ["export", tmp, "--profile", "png", "--size", String(size), "--normal", "gl", "-o", out, "--device", o.device]);
    device = read(join(out, "export.json")).settings.adapter;
    run("Packing " + m, exe("python"), [join(HERE, "pictures.py"), "pack", m, out, join(dir, "maps", "patina")]);
  }
  return { device, seconds: speed, median: Object.fromEntries(Object.entries(speed).map(([k, v]) => [k, median(v)])) };
}

// ---------------------------------------------------------------- photographs
async function photograph(dir) {
  const scans = join(dir, "maps", "scans"), pub = join(MECHS, "public", "material");
  mkdirSync(scans, { recursive: true });
  run("Putting the scans back", "git", ["-C", MECHS, "checkout", "-q", "--", "public/material"]);
  cpSync(pub, scans, { recursive: true });
  run("Making the flat control", exe("python"), [join(HERE, "pictures.py"), "flat", scans, join(dir, "maps", "flat")]);
  const { CHASSIS_NAMES } = await import(pathToFileURL(join(MECHS, "src", "rig.js")).href);
  let s = +o.seed >>> 0; // mulberry32: the same seed gives the same mechs
  const rnd = () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };
  const pool = CHASSIS_NAMES.filter((n) => !SEEN.includes(n)), mechs = [];
  while (mechs.length < Math.min(+o.mechs, 18)) mechs.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]);
  const env = await findBrowser(), backends = new Set();
  for (const [i, mech] of mechs.entries()) {
    let cameras;
    for (const maps of ["scans", "patina", "flat"]) {
      for (const f of readdirSync(join(dir, "maps", maps))) copyFileSync(join(dir, "maps", maps, f), join(pub, f));
      const to = join(dir, "shots", mech, maps);
      run(`Photographing mech ${i + 1}`, process.execPath, [join("tools", "review.mjs"), mech, to, "--phase", "paint", ...(cameras ? ["--cameras", cameras] : [])], { cwd: MECHS, env });
      cameras ??= join(to, "cameras.json");
      backends.add(read(join(to, "paint", "rig.json")).backend);
    }
    say(`  mech ${i + 1} of ${mechs.length}`);
  }
  run("Putting the scans back", "git", ["-C", MECHS, "checkout", "-q", "--", "public/material"]);
  return { mechs, viewer: [...backends].join(" and ") };
}

// ---------------------------------------------------------------- counting
const choose = (n, k) => { let r = 1; for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i; return r; };
export function signTest(a, b) { // chance of a split at least this uneven when both are equally good
  const n = a + b, k = Math.max(a, b);
  if (!n) return 1;
  let p = 0;
  for (let i = k; i <= n; i++) p += choose(n, i);
  return Math.min(1, (2 * p) / 2 ** n);
}
export function tally(key, votes) {
  const add = (list) => {
    const t = { of: list.length, tie: 0 };
    for (const k of list) {
      const v = votes[k.n];
      if (v === "T") t.tie++;
      else { const won = v === "L" ? k.left : k.right; t[won] = (t[won] ?? 0) + 1; }
    }
    return t;
  };
  const test = key.filter((k) => k.kind === "test");
  return { close: add(test.filter((k) => k.size === "close")), whole: add(test.filter((k) => k.size === "whole")),
    all: add(test), control: add(key.filter((k) => k.kind === "control")), same: add(key.filter((k) => k.kind === "same")) };
}
function report(dir, votes, who) {
  const key = read(join(dir, "key.json")), info = read(join(dir, "info.json"));
  const missing = key.filter((k) => !["L", "R", "T"].includes(votes[k.n]));
  if (missing.length) stop("No vote (L, R or T) for: " + missing.map((k) => k.n).join(" "));
  const t = tally(key, votes), scans = t.all.scans ?? 0, patina = t.all.patina ?? 0, p = signTest(scans, patina);
  const seesIt = (t.control.scans ?? 0) - (t.control.flat ?? 0) >= t.control.of / 2;
  const verdict = !seesIt ? "NOTHING CAN BE SAID: the scans were not told apart from plain colour either, so these pictures show too little to decide."
    : p < 0.05 ? `${patina > scans ? "PATINA" : "THE SCANS"} LOOKED BETTER, and by more than chance (p = ${p.toFixed(3)}).`
      : `NO DIFFERENCE SHOWN: a split like this happens by chance too (p = ${p.toFixed(2)}).`;
  const line = (n, x) => `| ${n} | ${x.scans ?? 0} | ${x.patina ?? x.flat ?? 0} | ${x.tie} |`;
  const text = `# Scans against Patina, judged blind by ${who}

${verdict}

| Pictures | scans better | Patina better | cannot tell |
| --- | --- | --- | --- |
${line(`close-ups (${t.close.of})`, t.close)}
${line(`whole mechs (${t.whole.of})`, t.whole)}

Checks on the judge
- scans against plain colour (${t.control.of}): scans ${t.control.scans ?? 0}, plain colour ${t.control.flat ?? 0}, cannot tell ${t.control.tie}
- the same picture twice (${t.same.of}): "cannot tell" ${t.same.tie}

Speed of Patina on ${info.speed.device} (median of ${info.repeat})
${Object.entries(info.speed.median).map(([k, v]) => `- ${k}: ${v} s`).join("\n")}

Mechs: ${info.mechs.join(", ")} (not used while the recipes were made). Viewer: ${info.viewer}. Seed ${info.seed}.
Computer: ${info.computer}. Patina ${PINS.patina[1].slice(0, 7)}, AnyMechs ${PINS.mechs[1].slice(0, 7)}.
`;
  const slug = who.replace(/[^a-z0-9]+/gi, "-").toLowerCase();
  write(join(dir, `votes-${slug}.json`), votes);
  write(join(dir, `RESULT-${slug}.md`), text);
  return text;
}

// ---------------------------------------------------------------- voting
function vote(dir) {
  const of = read(join(dir, "key.json")).length, file = join(dir, "votes-open.json");
  const votes = existsSync(file) ? read(file) : {};
  const next = () => { for (let n = 1; n <= of; n++) if (!votes[n]) return n; return 0; };
  const server = createServer(async (q, r) => {
    const send = (code, type, body) => r.writeHead(code, { "content-type": type, "cache-control": "no-store" }).end(body);
    const pic = q.url.match(/^\/trials\/(\d\d\.png)$/);
    if (q.method === "GET" && q.url === "/") return send(200, "text/html; charset=utf-8", readFileSync(join(HERE, "page.html")));
    if (q.method === "GET" && pic && existsSync(join(dir, "trials", pic[1]))) return send(200, "image/png", readFileSync(join(dir, "trials", pic[1])));
    if (q.method === "POST" && q.url === "/vote" && (q.headers.origin ?? "") === `http://${q.headers.host}`) {
      let body = "";
      for await (const c of q) if ((body += c).length > 1000) return send(413, "text/plain", "");
      const v = JSON.parse(body || "{}");
      if (v.n === next() && ["L", "R", "T"].includes(v.vote)) { votes[v.n] = v.vote; write(file, votes); }
      const n = next();
      if (n) return send(200, "application/json", JSON.stringify({ n, of, done: Object.keys(votes).length }));
      const text = report(dir, votes, "you");
      send(200, "application/json", JSON.stringify({ result: text + `\nSaved in ${join(dir, "RESULT-you.md")}` }));
      say("\n" + text);
      return void setTimeout(() => process.exit(0), 1500);
    }
    send(404, "text/plain", "not here");
  });
  server.listen(0, "127.0.0.1", () => {
    const url = `http://127.0.0.1:${server.address().port}/`;
    say(`\nVote here: ${url}\nEvery vote is saved. To go on later: node run.mjs --vote ${basename(dir)}`);
    if (process.env.NO_OPEN) return;
    const [c, a] = WIN ? ["cmd", ["/c", "start", "", url]] : ["xdg-open", [url]];
    spawnSync(c, a, { stdio: "ignore" });
  });
}

// ---------------------------------------------------------------- go
const runDir = (name) => { const d = [name, join(WORK, "runs", name ?? "")].map((x) => resolve(x ?? "")).find((x) => existsSync(join(x, "key.json"))); return d ?? stop("No such run: " + name); };
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (o.vote) vote(runDir(pos[0]));
  else if (o.count) say(report(runDir(pos[0]), read(resolve(pos[1])), basename(pos[1]).replace(/\.json$/, "").replace(/^votes-?/, "") || "somebody"));
  else {
    setUp();
    const stamp = new Date().toISOString().slice(0, 19).replace(/[-:]/g, "").replace("T", "-"), dir = join(WORK, "runs", stamp);
    mkdirSync(dir, { recursive: true });
    say("rendering both metals with Patina");
    const speed = renderMetals(dir);
    say("device: " + speed.device + "\nphotographing the mechs");
    const shots = await photograph(dir);
    write(join(dir, "info.json"), { computer: `${platform()} ${release()}, ${cpus()[0]?.model?.trim()} x${cpus().length}`, seed: +o.seed, repeat: +o.repeat, speed, ...shots });
    run("Making the pairs", exe("python"), [join(HERE, "pictures.py"), "trials", dir, o.seed]);
    for (const f of ["timing_blue", "timing_rusty"]) rmSync(join(dir, f), { recursive: true, force: true });
    say("ready: " + dir);
    if (!o["no-vote"]) vote(dir);
  }
}
