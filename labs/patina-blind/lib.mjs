// What both tests share: the set-up, running programs, and the page to vote on.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { platform } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const HERE = dirname(fileURLToPath(import.meta.url)), WORK = join(HERE, "work"), WIN = platform() === "win32";
export const PATINA = join(WORK, "patina-toolset"), MECHS = join(WORK, "AnyMechs"), BIN = join(PATINA, ".venv", WIN ? "Scripts" : "bin");
export const exe = (name) => join(BIN, WIN ? name + ".exe" : name);
export const PINS = {
  patina: ["https://github.com/Kim2091/patina-toolset", "e891089fd61de3a148bace8b66b9130b48e9a470"], // v1.0.2
  mechs: ["https://github.com/karmiphuc/AnyMechs", "9e1eb079002163dbc648a57b61b795dba9c6348b"],
};

export const stop = (why) => { console.error("\n" + why); process.exit(1); };
export const say = (s) => console.log(s);
export function run(what, cmd, args, opt = {}) {
  const r = spawnSync(cmd, args, { encoding: "utf8", maxBuffer: 1 << 28, ...opt, env: { ...process.env, PYTHONUTF8: "1", ...opt.env } });
  if (r.error?.code === "ENOENT") stop(`${cmd} was not found. ${what} needs it.`);
  if (r.status !== 0) stop(`${what} failed.\n${(r.stdout ?? "").slice(-1500)}\n${(r.stderr ?? r.error?.message ?? "").slice(-2500)}`);
  return r.stdout;
}
export const read = (f) => JSON.parse(readFileSync(f, "utf8"));
export const write = (f, d) => writeFileSync(f, typeof d === "string" ? d : JSON.stringify(d, null, 1) + "\n");
export const median = (a) => [...a].sort((x, y) => x - y)[Math.floor((a.length - 1) / 2)];

// ---------------------------------------------------------------- set up
function clone([url, commit], dir) {
  if (!existsSync(join(dir, ".git"))) { say("getting " + url); run("Getting " + url, "git", ["clone", "-q", url, dir]); }
  run("Choosing the tested version", "git", ["-C", dir, "checkout", "-q", "--force", commit]);
}
export function setUp() {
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
export async function findBrowser() {
  if (process.env.CHROME_BIN) return { CHROME_BIN: process.env.CHROME_BIN };
  const { chromium } = await import(pathToFileURL(join(MECHS, "node_modules", "playwright-core", "index.mjs")).href);
  for (const channel of ["chrome", "msedge"]) {
    try { await (await chromium.launch({ channel })).close(); return { BROWSER: channel }; } catch { /* the next one */ }
  }
  stop("Neither Chrome nor Edge could be started. Set CHROME_BIN to a Chrome program.");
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

// ---------------------------------------------------------------- voting
// A small numbered lot after another: the same seed gives the same draw (mulberry32).
export function lots(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };
}

// Shows trials/NN.png one after another. The page never gets key.json; it gets the result after the last vote.
export function vote(dir, { ask, finish, again }) {
  const key = read(join(dir, "key.json")), of = key.length, file = join(dir, "votes-open.json");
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
      if (n) return send(200, "application/json", JSON.stringify({ n, of, done: Object.keys(votes).length, ask: ask(key[n - 1]) }));
      const text = finish(votes);
      send(200, "application/json", JSON.stringify({ result: text }));
      say("\n" + text);
      return void setTimeout(() => process.exit(0), 1500);
    }
    send(404, "text/plain", "not here");
  });
  server.listen(0, "127.0.0.1", () => {
    const url = `http://127.0.0.1:${server.address().port}/`;
    say(`\nVote here: ${url}\nEvery vote is saved. To go on later: ${again}`);
    if (process.env.NO_OPEN) return;
    const [c, a] = WIN ? ["cmd", ["/c", "start", "", url]] : ["xdg-open", [url]];
    spawnSync(c, a, { stdio: "ignore" });
  });
}
