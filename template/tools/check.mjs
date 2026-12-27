#!/usr/bin/env node
// THE one command to run before every commit:
//
//   npm run check         fast gate (~10-30 s): types, content + sim tests,
//                         asset provenance/pixel rules, production build
//   npm run check:full    + 30-minute soak with budgets, + browser tests
//   --hooks               only put the push hook in place (npm ci does this)
//
// Prints PASS/FAIL per step and exits non-zero on any failure.

import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { toolFile } from "./tool.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

// The push hook. Also when `git init` came after the install; never in a repository around the game
{
  const git = (...a) => spawnSync("git", a, { cwd: ROOT, encoding: "utf8" });
  const top = git("rev-parse", "--show-cdup");
  if (top.status === 0 && top.stdout.trim() === "" && !git("config", "core.hooksPath").stdout.trim()) git("config", "core.hooksPath", ".githooks");
}
if (process.argv.includes("--hooks")) process.exit(0);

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
    file = toolFile(name);
  } catch (e) {
    failed++;
    return console.log(`FAIL  ${title}: ${e.message}`);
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
