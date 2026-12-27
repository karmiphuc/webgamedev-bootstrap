#!/usr/bin/env node
// A new object, built twice from one brief: once with AnyMechs, once with Patina. Then you choose without knowing which is which.
//
//   node duel.mjs new [--object "scout walker"]     draw an object by lot (or name one), make a folder for each side
//   node duel.mjs look RUN anymechs|patina          for the builders: eight pictures in the studio, one sheet
//                 [--at "yaw,pitch,across,up"]      aim one or both of its close-ups
//   node duel.mjs judge RUN                         photograph both, make the pairs, open the page to vote
//   node duel.mjs score                             all duels so far
//
// Options: --device gpu|cpu|NAME (gpu)   --seed N   --no-vote
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { HERE, MECHS, PATINA, WORK, exe, findBrowser, lots, read, run, say, setUp, signTest, stop, vote, write } from "./lib.mjs";

const DUELS = join(WORK, "duels"), SIDES = ["anymechs", "patina"], NAMES = { anymechs: "AnyMechs", patina: "Patina" };
const LOOKS = 10, TRIANGLES = 100000;
const { values: o, positionals: [what, name, side] } = parseArgs({ allowPositionals: true, options: {
  object: { type: "string" }, device: { type: "string", default: "gpu" }, seed: { type: "string", default: String(Date.now() % 1e9) }, "no-vote": { type: "boolean" }, at: { type: "string", multiple: true },
} });
const folder = (n) => { const d = join(DUELS, n ?? ""); return n && existsSync(join(d, "duel.json")) ? d : stop(`No such duel: ${n}. There are: ${existsSync(DUELS) ? readdirSync(DUELS).join(" ") : "none"}`); };
const slash = (path) => path.replaceAll("\\", "/"); // Windows takes these too, and no shell eats them
const fill = (file, values) => readFileSync(join(HERE, "duel", file), "utf8").replace(/\{\{(\w+)\}\}/g, (_, k) => values[k] ?? stop(`${file} asks for ${k}`));

function start() {
  setUp();
  const all = read(join(HERE, "duel", "objects.json")), done = existsSync(DUELS) ? readdirSync(DUELS).map((d) => read(join(DUELS, d, "duel.json")).object.name) : [];
  const fresh = all.filter((x) => !done.includes(x.name)), pool = fresh.length ? fresh : all;
  const object = o.object ? all.find((x) => x.name === o.object) ?? stop(`Choose one of: ${all.map((x) => x.name).join(", ")}`) : pool[Math.floor(lots(+o.seed)() * pool.length)];
  const id = new Date().toISOString().slice(0, 19).replace(/[-:]/g, "").replace("T", "-") + "-" + object.name.replace(/[^a-z0-9]+/g, "-"), dir = join(DUELS, id);
  mkdirSync(dir, { recursive: true });
  write(join(dir, "duel.json"), { object, seed: +o.seed, device: o.device });
  for (const s of SIDES) {
    const own = join(dir, s), look = `node "${slash(join(HERE, "duel.mjs"))}" look ${id} ${s}`;
    mkdirSync(own);
    write(join(own, "BRIEF.md"), fill("BRIEF.md", { ...object, parts: object.parts.map((p) => "- " + p).join("\n") }) + "\n" + fill(s + ".md", { mechs: slash(MECHS), patina: slash(PATINA), exe: slash(exe("patina")), device: o.device, look }));
    write(join(own, "PROMPT.md"), `Build one 3D object. Read ${slash(join(own, "BRIEF.md"))} first and follow it exactly. Your folder is ${slash(own)}; write and change nothing outside it. Commit nothing.\n`);
  }
  say(`\nTHE OBJECT: ${object.name}\nDUEL: ${id}\n\nNow two fresh agents, one after the other, each with nothing but its own prompt:\n${SIDES.map((s) => "  " + join(dir, s, "PROMPT.md")).join("\n")}\nThen: node duel.mjs judge ${id}`);
}

// ---------------------------------------------------------------- the studio
async function studio(dir, s, job, own = join(dir, s)) {
  const stage = join(MECHS, "duel"), there = join(stage, s), device = read(join(dir, "duel.json")).device;
  mkdirSync(there, { recursive: true });
  for (const f of ["stage.html", "stage.js"]) copyFileSync(join(HERE, "duel", f), join(stage, f));
  rmSync(there, { recursive: true, force: true });
  mkdirSync(there);
  let url;
  if (s === "anymechs") {
    if (!existsSync(join(own, "object.js"))) stop("There is no object.js in " + own);
    cpSync(own, there, { recursive: true, filter: (f) => f === own || f.endsWith(".js") });
    url = "/duel/anymechs/object.js";
  } else {
    if (!existsSync(join(own, "object.py"))) stop("There is no object.py in " + own);
    // The judge takes the very file of the last look; making it again can take minutes.
    if (!existsSync(join(own, "object.glb"))) {
      const out = join(own, "export");
      rmSync(out, { recursive: true, force: true });
      run("Patina's export", exe("patina"), ["export", join(own, "object.py"), "--format", "glb", "-o", out, "--device", device]);
      copyFileSync(join(out, readdirSync(out).find((f) => f.endsWith(".glb")) ?? stop("Patina wrote no .glb")), join(there, "object.glb"));
    } else copyFileSync(join(own, "object.glb"), join(there, "object.glb"));
    url = "/duel/patina/object.glb";
  }
  const file = join(dir, `job-${s}.json`);
  write(file, { side: s, url, ...job });
  const said = run("The studio", process.execPath, [join(HERE, "duel", "shoot.mjs"), file], { cwd: MECHS, env: await findBrowser() });
  rmSync(file);
  return JSON.parse(said.match(/^FACTS (.*)$/m)[1]);
}

const seen = (dir, s) => join(dir, "seen-" + s); // the object as it was at its last look
async function look() {
  if (!SIDES.includes(side)) stop("Whose object? anymechs or patina");
  const dir = folder(name), own = join(dir, side), shots = join(own, "looks");
  const n = (existsSync(shots) ? readdirSync(shots).filter((f) => /^\d+$/.test(f)).length : 0) + 1;
  if (n > LOOKS) stop(`All ${LOOKS} looks are used. What rendered last is what counts.`);
  const out = join(shots, String(n)), draft = join(own, "looks", "draft"); // a look that fails does not count
  rmSync(draft, { recursive: true, force: true });
  const begin = Date.now(), aims = [{ yaw: 25, pitch: 12, across: 0, up: .35, wide: 3.6 }, { yaw: 205, pitch: 15, across: 0, up: 0, wide: 3.6 }];
  for (const [i, a] of (o.at ?? []).slice(0, 2).entries()) {
    const [yaw, pitch, across, up] = a.split(",").map(Number);
    if (![yaw, pitch, across, up].every(Number.isFinite)) stop('--at wants four numbers, for example --at "200,10,0.3,-0.8"');
    aims[i] = { yaw, pitch, across, up, wide: 3.6 };
  }
  const facts = await studio(dir, side, { out: draft, views: [
    { yaw: 35, pitch: 14 }, { yaw: 215, pitch: 18 }, { yaw: 0, pitch: 4 }, { yaw: 90, pitch: 4 }, { yaw: 180, pitch: 4 }, { yaw: 20, pitch: 55 },
    ...aims,
  ] });
  renameSync(draft, out);
  run("The sheet", exe("python"), [join(HERE, "pictures.py"), "sheet", out, join(own, `look-${n}.png`)]);
  // This state is what the judge will see, unless a later look replaces it.
  rmSync(seen(dir, side), { recursive: true, force: true });
  cpSync(own, seen(dir, side), { recursive: true, filter: (f) => !/[\\/](looks|export|\.patina)$/.test(f) && !/look-\d+\.png$/.test(f) });
  if (side === "patina") copyFileSync(join(MECHS, "duel", "patina", "object.glb"), join(seen(dir, side), "object.glb"));
  say(`look ${n} of ${LOOKS} (${Math.round((Date.now() - begin) / 1000)} s): open ${join(own, `look-${n}.png`)}\n${facts.triangles} triangles${facts.triangles > TRIANGLES ? `, MORE THAN THE ${TRIANGLES} ALLOWED` : ""}, ${facts.wide} times as wide and ${facts.deep} times as deep as tall`);
}

// ---------------------------------------------------------------- the choice
async function judge() {
  const dir = folder(name), duel = read(join(dir, "duel.json")), rnd = lots(duel.seed + 1), between = (a, b) => a + (b - a) * rnd();
  if (!existsSync(join(dir, "key.json"))) {
    say("looking for places that both objects have");
    const drawn = Array.from({ length: 60 }, () => ({ yaw: Math.round(between(0, 360)), pitch: Math.round(between(3, 48)), across: +between(-.75, .75).toFixed(2), up: +between(-.8, .85).toFixed(2), wide: 3 }));
    for (const s of SIDES) if (!existsSync(seen(dir, s))) stop(`The ${NAMES[s]} object has never been looked at: node duel.mjs look ${name} ${s}`);
    const facts = {}, met = [];
    for (const s of SIDES) { facts[s] = await studio(dir, s, { ask: drawn }, seen(dir, s)); met.push(facts[s].met); delete facts[s].met; }
    const close = drawn.filter((_, i) => met[0][i] && met[1][i]).slice(0, 6);
    const views = [{ yaw: 35, pitch: 14 }, { yaw: 215, pitch: 18 }, { yaw: 300, pitch: 4 }, { yaw: 120, pitch: 40 }, ...close];
    rmSync(join(dir, "shots"), { recursive: true, force: true });
    for (const s of SIDES) { say("photographing"); await studio(dir, s, { views, out: join(dir, "shots", s) }, seen(dir, s)); }
    // The parts that were too much are named, not hidden.
    for (const s of SIDES) if (facts[s].triangles > TRIANGLES) say(`NOTE: one object has ${facts[s].triangles} triangles, more than allowed.`);
    write(join(dir, "facts.json"), facts);
    const left = views.map((_, i) => i % 2);
    for (let i = left.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [left[i], left[j]] = [left[j], left[i]]; }
    const key = views.map((v, i) => ({ n: i + 1, kind: v.up === undefined ? "whole" : "close", shot: i + 1, left: SIDES[left[i]], right: SIDES[1 - left[i]] }));
    const last = Math.floor(rnd() * 2);
    key.push({ n: key.length + 1, kind: "final", shot: 1, left: SIDES[last], right: SIDES[1 - last] });
    write(join(dir, "pairs.json"), key);
    run("Making the pairs", exe("python"), [join(HERE, "pictures.py"), "pairs", dir]);
    write(join(dir, "key.json"), key);
  }
  say("ready");
  if (!o["no-vote"]) vote(dir, {
    ask: (k) => k.kind === "final" ? `Last one: which ${duel.object.name} would you put in your game?`
      : k.kind === "close" ? "The same place on both, close up. Which is better made?" : `Which ${duel.object.name} looks better here?`,
    finish: (votes) => report(dir, votes) + `\nSaved in ${join(dir, "RESULT.md")}`,
    again: `node duel.mjs judge ${name}`,
  });
}

export function count(key, votes) {
  const t = { whole: { tie: 0 }, close: { tie: 0 }, final: null };
  for (const k of key) {
    const v = votes[k.n], won = v === "L" ? k.left : v === "R" ? k.right : "tie";
    if (k.kind === "final") t.final = won; else t[k.kind][won] = (t[k.kind][won] ?? 0) + 1;
  }
  return t;
}
function report(dir, votes) {
  const key = read(join(dir, "key.json")), duel = read(join(dir, "duel.json")), facts = read(join(dir, "facts.json")), t = count(key, votes);
  const looks = (s) => { const d = join(dir, s, "looks"); return existsSync(d) ? readdirSync(d).filter((f) => /^\d+$/.test(f)).length : 0; };
  const cost = existsSync(join(dir, "cost.json")) ? read(join(dir, "cost.json")) : {};
  const row = (n, f) => `| ${n} | ${SIDES.map(f).join(" | ")} |`;
  const text = `# ${duel.object.name}: ${t.final === "tie" ? "no choice" : NAMES[t.final].toUpperCase() + " chosen"}

| | AnyMechs | Patina |
| --- | --- | --- |
${row("whole object, better", (s) => t.whole[s] ?? 0)}
${row("close-up, better", (s) => t.close[s] ?? 0)}
${row("looks used", looks)}
${row("triangles", (s) => facts[s].triangles)}
${row("minutes to build", (s) => cost[s]?.minutes ?? "not noted")}
${row("tokens", (s) => cost[s]?.tokens ?? "not noted")}

Cannot tell: ${t.whole.tie} whole, ${t.close.tie} close-up. Left and right in the pictures: ${key.map((k) => `${k.n} ${NAMES[k.left]} / ${NAMES[k.right]}`).join(", ")}.

One object is one opinion: the pictures show the same two objects again and again. For a verdict on the tools run
several duels, then \`node duel.mjs score\`.
`;
  write(join(dir, "votes.json"), votes);
  write(join(dir, "result.json"), { object: duel.object.name, final: t.final });
  write(join(dir, "RESULT.md"), text);
  return text;
}
function score() {
  const all = (existsSync(DUELS) ? readdirSync(DUELS) : []).map((d) => join(DUELS, d, "result.json")).filter(existsSync).map(read);
  if (!all.length) stop("No duel has been decided yet.");
  const won = (s) => all.filter((r) => r.final === s).length, p = signTest(won("anymechs"), won("patina"));
  for (const r of all) say(`${r.object.padEnd(26)} ${NAMES[r.final] ?? "no choice"}`);
  say(`\nAnyMechs ${won("anymechs")}, Patina ${won("patina")}, no choice ${won("tie")}. ${p < .05 ? "More than chance" : "This could still be chance"} (p = ${p.toFixed(2)}); at least six duels are needed before it can be more.`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await ({ new: start, look, judge, score }[what] ?? (() => stop("new, look, judge or score? See the top of duel.mjs.")))();
}
