#!/usr/bin/env node
// Starts a tool of the game with settings, the same way on every system:
//
//   node tools/tool.mjs SOAK=1 vitest run tests/locked/soak.test.ts
//
// `NAME=1 tool` is no command on Windows. The entries in node_modules/.bin are scripts there, which Node
// cannot start without a shell, so a tool is started as the Node program it is.

import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PACKAGES = { tsc: "typescript", vitest: "vitest", playwright: "@playwright/test" };

/** The program behind a tool's name. Throws a sentence that says what to do. */
export function toolFile(name) {
  if (!Object.hasOwn(PACKAGES, name)) throw new Error(`tool.mjs knows ${Object.keys(PACKAGES).join(", ")}, not "${name}"`);
  const dir = join(ROOT, "node_modules", PACKAGES[name]);
  let bin;
  try {
    ({ bin } = JSON.parse(readFileSync(join(dir, "package.json"), "utf8")));
  } catch {
    throw new Error(`${name} is not installed, run \`npm ci\``);
  }
  return join(dir, typeof bin === "string" ? bin : bin[name]);
}

// By its name, not its whole path: that can differ through a link, and then nothing would run and look like success
if (/[\\/]tool\.mjs$/.test(process.argv[1] ?? "")) {
  const rest = process.argv.slice(2);
  const env = { ...process.env };
  for (let m; (m = /^([A-Z_]+)=(.*)$/s.exec(rest[0] ?? "")); rest.shift()) env[m[1]] = m[2];
  let file;
  try {
    file = toolFile(rest[0] ?? "");
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
  const r = spawnSync(process.execPath, [file, ...rest.slice(1)], { cwd: ROOT, env, stdio: "inherit" });
  if (r.error) console.error(r.error.message);
  process.exit(r.status ?? 1);
}
