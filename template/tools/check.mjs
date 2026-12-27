#!/usr/bin/env node
// THE one command to run before every commit:
//
//   npm run check         fast gate (~10-30 s): types, content + sim tests,
//                         asset provenance/pixel rules, production build
//   npm run check:full    + 30-minute soak with budgets, + browser tests
//   --hooks               only put the push hook in place (npm ci does this)
//   --run NAME=1 vitest … one tool of the game with a setting; package.json uses it, because
//                         `NAME=1 tool` is no command on Windows
//
// Prints PASS/FAIL per step and exits non-zero on any failure.

import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

// The push hook. Also when `git init` came after the install; never in a repository around the game
{
  const git = (...a) => spawnSync("git", a, { cwd: ROOT, encoding: "utf8" });
  const top = git("rev-parse", "--show-cdup");
  if (top.status === 0 && top.stdout.trim() === "" && !git("config", "core.hooksPath").stdout.trim()) git("config", "core.hooksPath", ".githooks");
}
if (process.argv.includes("--hooks")) process.exit(0);

// A tool is started as the Node program it is. The entries in node_modules/.bin and npm itself are
// scripts on Windows, which Node cannot start without a shell.
const PACKAGES = { tsc: "typescript", vitest: "vitest", playwright: "@playwright/test" };
const tool = (name) => {
  const dir = join(ROOT, "node_modules", PACKAGES[name]);
  const { bin } = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
  return join(dir, typeof bin === "string" ? bin : bin[name]);
};
if (process.argv[2] === "--run") {
  const rest = process.argv.slice(3), env = { ...process.env };
  while (/^[A-Z_]+=/.test(rest[0] ?? "")) { const [, k, v] = /^([A-Z_]+)=(.*)$/s.exec(rest.shift()); env[k] = v; }
  if (!Object.hasOwn(PACKAGES, rest[0] ?? "")) { console.error(`--run knows ${Object.keys(PACKAGES).join(", ")}, not "${rest[0] ?? ""}"`); process.exit(1); }
  const r = spawnSync(process.execPath, [tool(rest[0]), ...rest.slice(1)], { cwd: ROOT, env, stdio: "inherit" });
  if (r.error) console.error(r.error.message);
  process.exit(r.status ?? 1);
}

const full = process.argv.includes("--full");
let failed = 0;

function step(name, cmd, args, env = {}) {
  const t0 = Date.now();
  const r = spawnSync(cmd, args, { cwd: ROOT, encoding: "utf8", env: { ...process.env, ...env }, shell: cmd.startsWith("npm ") });
  const secs = ((Date.now() - t0) / 1000).toFixed(1);
  const out = `${r.stdout ?? ""}${r.stderr ?? ""}${r.error ? `\n${r.error.message}` : ""}`.trim();
  if (r.status === 0) {
    const last = out.split("\n").filter(Boolean).pop() ?? "";
    console.log(`PASS  ${name} (${secs}s)${last ? ` — ${last.slice(0, 120)}` : ""}`);
  } else {
    failed++;
    console.log(`FAIL  ${name} (${secs}s)\n${out.split("\n").slice(-40).map((l) => `      ${l}`).join("\n")}`);
  }
}

const run = (title, name, args, env) => {
  let file;
  try {
    file = tool(name);
  } catch (e) {
    failed++;
    return console.log(`FAIL  ${title}: ${name} is not installed, run \`npm ci\` (${e.message})`);
  }
  step(title, process.execPath, [file, ...args], env);
};

run("typecheck", "tsc", ["--noEmit"]);
run("unit + simulation tests", "vitest", ["run", "--allowOnly=false"]);
step("assets: provenance, licenses, pixel rules", process.execPath, ["tools/assets.mjs", "validate"]);
step("production build + offline worker", "npm run build --silent", []);
if (full) {
  run("soak (30 game-minutes x 3 seeds, budgets)", "vitest", ["run", "--allowOnly=false", "tests/locked/soak.test.ts"], { SOAK: "1" });
  run("browser tests against the built artifact", "playwright", ["test", "--forbid-only"]);
}

console.log(failed ? `\n${failed} step(s) failed` : `\nall checks passed${full ? " (full)" : ""}`);
process.exit(failed ? 1 : 0);
