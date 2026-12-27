#!/usr/bin/env node
// Blind, held-out test: AnyMechs' scanned metals against Patina's, on this computer.
//
//   node run.mjs                         everything: set up, render, photograph, then vote in the browser
//   node run.mjs --vote RUN              go on voting in a run that exists
//   node run.mjs --count RUN FILE        count votes somebody else wrote ({"1":"L","2":"T",...}), e.g. an agent
//
// Options: --device gpu|cpu|NAME (gpu)   --mechs 4   --repeat 3   --seed N   --no-vote
// Needs Node 22.13+, git, uv, and Chrome or Edge. Everything goes to work/ beside this file; delete it to start afresh.
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { cpus, platform, release } from "node:os";
import { basename, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { HERE, MECHS, PINS, WORK, exe, findBrowser, lots, median, read, run, say, setUp, signTest, stop, vote, write } from "./lib.mjs";

// The recipes were made while looking at Rampart, and Marshal was judged before. Neither says anything new.
const SEEN = ["Rampart", "Marshal"];
const { values: o, positionals: pos } = parseArgs({ allowPositionals: true, options: {
  device: { type: "string", default: "gpu" }, mechs: { type: "string", default: "4" }, repeat: { type: "string", default: "3" },
  seed: { type: "string", default: String(Date.now() % 1e9) }, "no-vote": { type: "boolean" }, vote: { type: "boolean" }, count: { type: "boolean" },
} });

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
  const rnd = lots(+o.seed);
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

// ---------------------------------------------------------------- go
const ballot = (dir) => vote(dir, {
  ask: () => "Which metal looks better: more real, richer, better worn? The mech and the light are the same on both sides.",
  finish: (votes) => report(dir, votes, "you") + `\nSaved in ${join(dir, "RESULT-you.md")}`,
  again: `node run.mjs --vote ${basename(dir)}`,
});
const runDir = (name) => { const d = [name, join(WORK, "runs", name ?? "")].map((x) => resolve(x ?? "")).find((x) => existsSync(join(x, "key.json"))); return d ?? stop("No such run: " + name); };
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (o.vote) ballot(runDir(pos[0]));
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
    if (!o["no-vote"]) ballot(dir);
  }
}
