#!/usr/bin/env node
// webgamedev-bootstrap: ONE idempotent command.
//
//   node bootstrap.mjs [dir] [options]
//
// - dir has no bootstrap.lock.json  -> INIT: create the game in place (an existing
//   .git, README, LICENSE, .gitignore are fine), install, print next steps.
// - dir has bootstrap.lock.json     -> SYNC: bring locked + kernel files up to date
//   where the game has not edited them; never touch game-owned files; report
//   conflicts (upstream copy written to .bootstrap/incoming/<path>).
// Running it again with the same bootstrap version changes nothing.
//
// Options:
//   --name "<Name>"        game name (default: from the git remote or folder name)
//   --slug <slug>          url/repo-safe id (default: from the git remote, else from the name)
//   --renderer <name>      canvas (default) | phaser | three          (init only)
//   --policy <name>        public-permissive (default) | public-sharealike | private-personal (init only)
//   --reference "<game>"   the game being studied (init only)
//   --check                dry run: report what would change; exit 1 if anything would, 3 on conflicts
//   --resolved <path|all>  (a script: package.json:scripts.<name>) after merging a conflict by hand: accept your version as up to date
//                          (all: every conflict you have edited since; name a file to keep yours unmerged)
//   --no-install           skip npm ci / npm install
//   --force                init into a folder that already has other files (never over a file of yours)
//   --list                 renderers and asset policies
//
// Exit codes: 0 done / up to date, 1 error (or --check found pending changes), 3 conflicts.

import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { chmodSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const TEMPLATE = join(HERE, "template");
const PRESETS = join(HERE, "presets");
const { classify } = await import(pathToFileURL(join(TEMPLATE, "tools/glob.mjs")).href);
const RENDERERS = ["canvas", ...readdirSync(PRESETS).filter((d) => existsSync(join(PRESETS, d, "preset.json")))];
const POLICIES = ["public-permissive", "public-sharealike", "private-personal"];
const SKIP_NAMES = new Set(["node_modules", "dist", "test-results", "playwright-report", ".bootstrap", "CREDITS.md"]);
const PREEXISTING_OK = /^(\.git|\.gitignore|\.gitattributes|README(\.md)?|LICEN[CS]E(\.md|\.txt)?|\.DS_Store)$/i;
const LOCK = "bootstrap.lock.json";

// ---------------------------------------------------------------- helpers
const die = (msg, code = 1) => {
  console.error(`error: ${msg}`);
  process.exit(code);
};
const hashBuf = (buf) => createHash("sha256").update(buf).digest("hex");
// Windows line endings are no edit: text is compared as if it had none
const hashFile = (file) => {
  if (!existsSync(file)) return null;
  const buf = readFileSync(file);
  return hashBuf(buf.includes(0) || !buf.includes(13) ? buf : Buffer.from(buf.toString("latin1").replaceAll("\r\n", "\n"), "latin1"));
};
/** Where a path really ends up: a folder on the way may be a link. */
const realParent = (file) => {
  let d = dirname(file);
  while (!existsSync(d)) d = dirname(d);
  return realpathSync(d);
};
const posix = (p) => p.split(sep).join("/");
const readJson = (file) => JSON.parse(readFileSync(file, "utf8"));
const stable = (v) =>
  Array.isArray(v) ? v.map(stable) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, stable(v[k])])) : v;
const jsonText = (data) => JSON.stringify(data, null, 2) + "\n";
const MERGE_MARKS = /^(<{7} |={7}$|>{7} )/m; // merge marks that git leaves behind
/** What to do when a game has lost its lock file. Never "start over": that would write the example game over the real one. */
const lockHelp = (dir) =>
  `Nothing was changed. Get the last good one back from git, then run this again:\n` +
  `  git log --oneline -- ${LOCK}\n  git checkout <commit> -- ${LOCK}\n` +
  `If a first run was interrupted: delete what it made (git status shows it) and run it again.\n` +
  `If git never had it: make a new game with the same version of the kit in another folder and copy its ${LOCK} to ${dir}.`;
function readLock(dir) {
  const text = readFileSync(join(dir, LOCK), "utf8");
  let lock;
  try {
    lock = JSON.parse(text);
  } catch {
    die(`${LOCK} cannot be read${MERGE_MARKS.test(text) ? ": it has merge marks (<<<<<<<) in it" : ""}. ${lockHelp(dir)}`);
  }
  if (!lock || typeof lock !== "object" || (!("bootstrapCommit" in lock) && !(lock.files && Object.keys(lock.files).length))) die(`${LOCK} does not say which files came from the kit. ${lockHelp(dir)}`);
  return lock;
}
/** Write only when content differs. Returns true if written. */
function writeIfChanged(file, text) {
  if (existsSync(file) && readFileSync(file, "utf8") === text) return false;
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
  return true;
}
function copyFile(src, dst) {
  mkdirSync(dirname(dst), { recursive: true });
  cpSync(src, dst);
  chmodSync(dst, statSync(src).mode & 0o777);
}
function walk(dir, base = dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    if (SKIP_NAMES.has(name)) return [];
    const full = join(dir, name);
    const rel = posix(relative(base, full));
    if (statSync(full).isDirectory()) return /^docs\/evidence\/v/.test(rel) ? [] : walk(full, base);
    return [rel];
  });
}
const git = (cwd, ...args) => {
  const r = spawnSync("git", args, { cwd, encoding: "utf8" });
  return r.status === 0 ? r.stdout.trim() : null;
};
const run = (cwd, cmd, args) => {
  // npm is a script on Windows, and Node starts a script only through a shell. Every argument here is a fixed word
  const r = cmd === "npm" && process.platform === "win32" ? spawnSync([cmd, ...args].join(" "), { cwd, stdio: "inherit", shell: true }) : spawnSync(cmd, args, { cwd, stdio: "inherit" });
  if (r.status !== 0) die(`${cmd} ${args.join(" ")} failed in ${cwd}`);
};
const titleCase = (s) =>
  s
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());
const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

function bootstrapInfo() {
  const commit = git(HERE, "rev-parse", "HEAD") ?? "unknown";
  let repo = git(HERE, "remote", "get-url", "origin") ?? "https://github.com/karmiphuc/webgamedev-bootstrap";
  repo = repo.replace(/^git@github\.com:/, "https://github.com/").replace(/\.git$/, "").replace(/\/\/[^@/]+@/, "//");
  // Some sandboxes rewrite the remote to a local proxy; keep the public URL.
  if (!/^https:\/\/github\.com\//.test(repo)) repo = "https://github.com/karmiphuc/webgamedev-bootstrap";
  return { repo, commit };
}

// --------------------------------------------------------------- args
function parseArgs(argv) {
  const o = { install: true, force: false, check: false, resolved: [], list: false };
  const pos = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const val = () => argv[++i] ?? die(`${a} needs a value`);
    if (a === "--name") o.name = val();
    else if (a === "--slug") o.slug = val();
    else if (a === "--renderer") o.renderer = val();
    else if (a === "--policy") o.policy = val();
    else if (a === "--reference") o.reference = val();
    else if (a === "--resolved") o.resolved.push(val());
    else if (a === "--check") o.check = true;
    else if (a === "--no-install") o.install = false;
    else if (a === "--force") o.force = true;
    else if (a === "--list") o.list = true;
    else if (a === "--git") {
      /* accepted for compatibility; agents commit on a branch themselves */
    } else if (a === "--help" || a === "-h") o.help = true;
    else if (a.startsWith("--")) die(`unknown option ${a}`);
    else pos.push(a);
  }
  o.dir = resolve(pos[0] ?? ".");
  return o;
}

// --------------------------------------------------------------- shared
function templateManifest() {
  return readJson(join(TEMPLATE, "bootstrap.manifest.json"));
}
/** Upstream locked+kernel files with their source paths (preset files are game-owned). */
function upstreamTracked(manifest) {
  const cls = classify(manifest);
  const out = new Map();
  for (const f of walk(TEMPLATE)) if (cls(f) !== "game") out.set(f, join(TEMPLATE, f));
  return out;
}
function packageBaseline(manifest, pkg) {
  const pick = (section, keys) => Object.fromEntries(keys.filter((k) => pkg[section]?.[k] !== undefined).map((k) => [k, pkg[section][k]]));
  return { scripts: pick("scripts", manifest.kernelPackage.scripts), devDependencies: pick("devDependencies", manifest.kernelPackage.devDependencies) };
}

// --------------------------------------------------------------- init
function init(o) {
  const target = o.dir;
  mkdirSync(target, { recursive: true });
  const extra = readdirSync(target).filter((f) => !PREEXISTING_OK.test(f));
  if (extra.length && !o.force) die(`${target} already has files (${extra.slice(0, 5).join(", ")}); use --force to bootstrap into it anyway`);

  // Hooks, gate and workflows only work at the root of a repository, and an install would redirect the hooks of the one around it
  const around = git(target, "rev-parse", "--show-toplevel");
  if (around && realpathSync(around) !== realpathSync(target)) {
    if (!readdirSync(target).length) rmSync(target, { recursive: true });
    die(`${target} lies inside the repository ${around}. A game is a repository of its own: run \`git init\` in its folder first, or choose a place outside.`);
  }

  const renderer = o.renderer ?? "canvas";
  const policy = o.policy ?? "public-permissive";
  if (!RENDERERS.includes(renderer)) die(`renderer must be one of ${RENDERERS.join(", ")}`);
  if (!POLICIES.includes(policy)) die(`policy must be one of ${POLICIES.join(", ")}`);
  const remote = git(target, "remote", "get-url", "origin");
  const remoteName = remote ? basename(remote).replace(/\.git$/, "") : null;
  const name = o.name ?? titleCase(remoteName ?? basename(target));
  const slug = o.slug ?? slugify(remoteName ?? name);
  if (!/^[a-z0-9][a-z0-9-]{1,60}$/.test(slug)) die(`slug "${slug}" must be 2 to 61 lowercase letters, digits and dashes (use --slug)`);

  // --force allows other files in the folder. It never writes over them
  const PRESERVED = new Set(["README.md", ".gitignore"]);
  const presetFiles = renderer === "canvas" ? [] : walk(join(PRESETS, renderer)).filter((f) => f !== "preset.json");
  const over = [...new Set([...walk(TEMPLATE), ...presetFiles, LOCK, "CREDITS.md"])].filter((f) => !PRESERVED.has(f) && existsSync(join(target, f)));
  if (over.length)
    die(
      `${over.length} file(s) of yours would be written over: ${over.slice(0, 8).join(", ")}${over.length > 8 ? ", ..." : ""}. Nothing was changed.\n` +
        "Make the game in an empty folder and move your own files in, or move these away first.",
    );

  // Keep the README of the owner. Only the one GitHub makes (a title and at most one line) is replaced
  const readmePath = join(target, "README.md");
  const oldReadme = existsSync(readmePath) ? readFileSync(readmePath, "utf8") : null;
  const keepReadme = oldReadme !== null && oldReadme.split("\n").filter((l) => l.trim()).length > 2;
  const oldIgnore = existsSync(join(target, ".gitignore")) ? readFileSync(join(target, ".gitignore"), "utf8") : "";

  for (const f of walk(TEMPLATE)) {
    if (f === "README.md" && keepReadme) continue;
    copyFile(join(TEMPLATE, f), join(target, f));
  }
  // .gitignore = union of the existing one and the template's
  const ignoreLines = [...new Set([...oldIgnore.split("\n"), ...readFileSync(join(TEMPLATE, ".gitignore"), "utf8").split("\n"), ".bootstrap/"].map((l) => l.trimEnd()))].filter(Boolean);
  writeFileSync(join(target, ".gitignore"), ignoreLines.join("\n") + "\n");

  const pkgPath = join(target, "package.json");
  const pkg = readJson(pkgPath);
  let lockSource = join(TEMPLATE, "package-lock.json");
  if (renderer !== "canvas") {
    const presetDir = join(PRESETS, renderer);
    const preset = readJson(join(presetDir, "preset.json"));
    for (const f of walk(presetDir)) if (f !== "preset.json" && f !== "package-lock.json") copyFile(join(presetDir, f), join(target, f));
    pkg.dependencies = stable({ ...(pkg.dependencies ?? {}), ...preset.dependencies });
    pkg.devDependencies = stable({ ...pkg.devDependencies, ...preset.devDependencies });
    writeFileSync(join(target, "src/render/index.ts"), `// The active renderer (chosen at bootstrap; a default: see docs/CHARTER.md).\nexport { createRenderer } from "${preset.rendererModule}";\n`);
    for (const f of walk(join(TEMPLATE, "tests/e2e/__screenshots__"))) rmSync(join(target, "tests/e2e/__screenshots__", f)); // (the canvas golden of the kit, nothing else)
    lockSource = join(presetDir, "package-lock.json");
  }
  pkg.name = slug;
  pkg.description = o.reference ? `${name}: personal remake study of ${o.reference}.` : `${name}.`;
  writeFileSync(pkgPath, jsonText(pkg));
  const lockfile = readJson(lockSource);
  lockfile.name = slug;
  if (lockfile.packages?.[""]) Object.assign(lockfile.packages[""], { name: slug, version: pkg.version });
  writeFileSync(join(target, "package-lock.json"), jsonText(lockfile));

  const cfg = readJson(join(target, "game.config.json"));
  Object.assign(cfg, { name, slug, renderer, assetPolicy: policy });
  cfg.reference.game = o.reference ?? "";
  writeFileSync(join(target, "game.config.json"), jsonText(cfg));

  const sub = (rel, pairs) => {
    const f = join(target, rel);
    if (!existsSync(f)) return;
    let t = readFileSync(f, "utf8");
    for (const [a, b] of pairs) t = t.split(a).join(b);
    writeFileSync(f, t);
  };
  const tokens = [
    ["{{GAME_NAME}}", name],
    ["{{GAME_SLUG}}", slug],
    ["{{REFERENCE_GAME}}", o.reference || "(not chosen yet)"],
    ["{{RENDERER}}", renderer],
    ["{{ASSET_POLICY}}", policy],
  ];
  for (const doc of ["README.md", "docs/GAME_BRIEF.md", "docs/FIDELITY.md", "docs/ART_DIRECTION.md"]) if (!(doc === "README.md" && keepReadme)) sub(doc, tokens);
  sub("index.html", [["<title>Bootstrap Arena</title>", `<title>${name.replace(/</g, "&lt;")}</title>`]]);
  const mf = readJson(join(target, "public/manifest.webmanifest"));
  Object.assign(mf, { name, short_name: name.slice(0, 12) });
  writeFileSync(join(target, "public/manifest.webmanifest"), jsonText(mf));

  const manifest = templateManifest();
  const files = {};
  for (const f of upstreamTracked(manifest).keys()) files[f] = hashFile(join(target, f));
  writeFileSync(
    join(target, LOCK),
    jsonText(stable({ $comment: "Written by webgamedev-bootstrap. Do not edit; run `node <bootstrap>/bootstrap.mjs .` to sync.", bootstrap: bootstrapInfo(), renderer, files, package: packageBaseline(manifest, pkg) })),
  );

  run(target, process.execPath, ["tools/assets.mjs", "credits"]);
  // Windows knows no "executable", and without it Git skips the push hook on Linux and macOS. So Git is told
  if (process.platform === "win32") git(target, "update-index", "--add", "--chmod=+x", ".githooks/pre-push");
  if (o.install) run(target, "npm", ["ci", "--no-audit", "--no-fund"]);

  console.log(`\nbootstrapped "${name}" (${slug}) in ${target}`);
  console.log(`  renderer ${renderer} · asset policy ${policy}${keepReadme ? " · kept your existing README.md" : ""}`);
  console.log(`\nnext (agents: follow AGENTS.md §0):
  1. fill docs/GAME_BRIEF.md from the owner's request
  2. npm run check
  3. git switch -c bootstrap && git add -A && git commit && git push -u origin bootstrap   (then open a PR)`);
}

// --------------------------------------------------------------- sync
function sync(o) {
  const target = o.dir;
  const lock = readLock(target);
  // Only version 1 (create.mjs) wrote bootstrapCommit. Its games lack the adapter the locked tests need, so a sync leaves them red.
  // The key also survives a sync that an older bootstrap.mjs has begun
  if ("bootstrapCommit" in lock)
    die(
      `${target} was made with version 1 of the kit, which cannot be updated by a sync. Nothing was changed.\n` +
        "Make a new game with this kit beside it and move your own files over: src/content, src/sim, src/render, src/ui, your changes in src/app, index.html, " +
        "public/assets, game.config.json, your own tests and your own docs (not the docs that came with the kit). Then write src/sim/testkit.ts for your rules.\n" +
        "If an earlier sync has already deleted vite.config.ts or src/app/audio.ts, git still has them: git checkout <commit before the sync> -- <file>.",
    );
  lock.files ??= {};
  const from = lock.bootstrap?.commit;
  if (from && git(HERE, "cat-file", "-e", `${from}^{commit}`) !== null && git(HERE, "merge-base", "--is-ancestor", from, "HEAD") === null && git(HERE, "merge-base", "--is-ancestor", "HEAD", from) !== null)
    die(`this copy of the kit is older than the one ${basename(target)} was last synced with (${from.slice(0, 7)}). Nothing was changed. Update the kit first: git -C ${HERE} pull --ff-only`);
  const manifest = templateManifest();
  const cls = classify(manifest);
  const upstream = upstreamTracked(manifest);
  const report = { updated: [], added: [], removed: [], kept: [], conflicts: [], skipped: [] };
  const writes = [];
  const incoming = join(target, ".bootstrap/incoming");

  // What each conflicting file looked like when the conflict was reported: "all" must not wave through what nobody has merged
  const noteFile = join(target, ".bootstrap/conflicts.json");
  const seen = existsSync(noteFile) ? readJson(noteFile) : {};
  const pkgNow = readJson(join(target, "package.json"));
  const pkgUp = readJson(join(TEMPLATE, "package.json"));
  const untouched = (p) => die(`--resolved all: ${p} has not been touched since the conflict was reported. Merge it, or name it to keep yours: --resolved ${p}`);
  const script = (r) => {
    const m = /^package\.json:(scripts|devDependencies)\.(.+)$/.exec(r);
    return m && manifest.kernelPackage[m[1]].includes(m[2]) ? m : null;
  };
  for (const r of o.resolved.flatMap((r) => (r === "all" ? ["all", ...Object.keys(seen).filter(script)] : [r]))) {
    const m = script(r);
    if (m) {
      const [, section, k] = m;
      if (o.resolved.includes("all") && !o.resolved.includes(r) && pkgNow[section]?.[k] === seen[r]) untouched(r);
      lock.package ??= { scripts: {}, devDependencies: {} };
      if (pkgUp[section]?.[k] === undefined) delete lock.package[section][k];
      else lock.package[section][k] = pkgUp[section][k];
      continue;
    }
    if (r !== "all" && !upstream.has(r)) die(`--resolved ${r}: the kit has no such file. Conflicts: ${Object.keys(seen).join(", ") || "none"}`);
    const paths = r === "all" ? Object.keys(seen).filter((p) => upstream.has(p)) : [r];
    for (const p of paths) {
      const local = hashFile(join(target, p));
      if (local === null) continue; // stays a conflict: a missing file is not a merged one
      if (MERGE_MARKS.test(readFileSync(join(target, p), "utf8"))) die(`--resolved ${p}: it still has merge marks (<<<<<<<) in it`);
      if (r === "all" && local === seen[p]) untouched(p);
      lock.files[p] = hashFile(upstream.get(p));
    }
  }
  const unmerged = {};

  for (const [f, src] of upstream) {
    const up = hashFile(src);
    const local = hashFile(join(target, f));
    const base = lock.files[f] ?? null;
    if (local === up) {
      lock.files[f] = up;
      continue;
    }
    if (local === null && base === null) {
      writes.push(() => copyFile(src, join(target, f)));
      report.added.push(f);
      lock.files[f] = up;
    } else if (local === null) {
      if (cls(f) === "locked") {
        writes.push(() => copyFile(src, join(incoming, f)));
        unmerged[f] = null;
        report.conflicts.push(`${f} (locked file deleted locally; put it back: .bootstrap/incoming/${f})`);
      }
      else report.skipped.push(`${f} (deleted locally)`);
    } else if (local === base) {
      writes.push(() => copyFile(src, join(target, f)));
      report.updated.push(f);
      lock.files[f] = up;
    } else if (up === base) {
      report.kept.push(f);
    } else {
      writes.push(() => copyFile(src, join(incoming, f)));
      unmerged[f] = local;
      report.conflicts.push(`${f} (both changed; upstream copy: .bootstrap/incoming/${f})`);
    }
  }
  for (const f of Object.keys(lock.files)) {
    if (upstream.has(f)) continue;
    const local = hashFile(join(target, f));
    if (local !== null && cls(f) === "game") report.skipped.push(`${f} (game-owned from now on; yours stays)`); // moved to the game's list, not removed
    else if (local !== null && local === lock.files[f]) {
      writes.push(() => rmSync(join(target, f)));
      report.removed.push(f);
    } else if (local !== null) report.skipped.push(`${f} (removed upstream; your edited copy is now game-owned)`);
    delete lock.files[f];
  }

  // package.json kernel scripts and pinned dev tools
  const pkgPath = join(target, "package.json");
  const pkgText = readFileSync(pkgPath, "utf8");
  const pkg = JSON.parse(pkgText);
  const indent = /^([ \t]+)"/m.exec(pkgText)?.[1] ?? "  ";
  const upPkg = readJson(join(TEMPLATE, "package.json"));
  lock.package ??= { scripts: {}, devDependencies: {} };
  let pkgChanged = false;
  for (const section of ["scripts", "devDependencies"]) {
    for (const k of manifest.kernelPackage[section]) {
      const up = upPkg[section]?.[k];
      const local = pkg[section]?.[k];
      const base = lock.package[section]?.[k];
      if (local === up) {
        if (up !== undefined) lock.package[section][k] = up;
        continue;
      }
      if (local === base || local === undefined) {
        pkg[section] ??= {};
        if (up === undefined) delete pkg[section][k];
        else pkg[section][k] = up;
        if (up === undefined) delete lock.package[section][k];
        else lock.package[section][k] = up;
        pkgChanged = true;
        report.updated.push(`package.json ${section}.${k}${local === undefined && base !== undefined ? " (was missing, put back)" : ""}`);
      } else if (up === base) report.kept.push(`package.json ${section}.${k}`);
      else {
        unmerged[`package.json:${section}.${k}`] = local ?? null;
        report.conflicts.push(`package.json:${section}.${k} (yours: ${local}, upstream: ${up})`);
      }
    }
  }

  // .bootstrap/ must stay out of git
  const ignorePath = join(target, ".gitignore");
  const ignore = existsSync(ignorePath) ? readFileSync(ignorePath, "utf8") : "";
  const needIgnore = !ignore.split("\n").some((l) => l.trim() === ".bootstrap/");

  lock.bootstrap = report.updated.length || report.added.length || report.removed.length || !lock.bootstrap ? bootstrapInfo() : lock.bootstrap;
  const lockText = jsonText(stable(lock));
  const lockChanged = readFileSync(join(target, LOCK), "utf8") !== lockText;
  const pending = report.updated.length + report.added.length + report.removed.length + (needIgnore ? 1 : 0);

  const line = (label, list) => list.forEach((x) => console.log(`${label.padEnd(9)} ${x}`));
  line("updated", report.updated);
  line("added", report.added);
  line("removed", report.removed);
  line("kept", report.kept);
  line("skipped", report.skipped);
  line("CONFLICT", report.conflicts);

  if (o.check) {
    console.log(`\ncheck: ${pending} pending change(s), ${report.conflicts.length} conflict(s)${pending || report.conflicts.length ? "" : " — up to date"}`);
    process.exit(report.conflicts.length ? 3 : pending || lockChanged ? 1 : 0);
  }

  // Nothing is written through a link that leads out of the game
  const home = realpathSync(target);
  for (const f of [...upstream.keys()]) {
    const real = realParent(join(target, f));
    if (real !== home && !real.startsWith(home + sep)) die(`${dirname(f)} is a link to ${real}, outside the game. Nothing was changed. Replace the link with a real folder, then run this again.`);
  }
  rmSync(incoming, { recursive: true, force: true });
  for (const w of writes) w();
  if (Object.keys(unmerged).length) writeIfChanged(noteFile, jsonText(unmerged));
  else rmSync(noteFile, { force: true });
  if (pkgChanged) writeFileSync(pkgPath, JSON.stringify(pkg, null, indent) + (pkgText.endsWith("\n") ? "\n" : ""));
  if (needIgnore) writeFileSync(ignorePath, `${ignore.replace(/\n*$/, "\n")}.bootstrap/\n`);
  if (lockChanged) writeFileSync(join(target, LOCK), lockText);
  if (pkgChanged && o.install) run(target, "npm", ["install", "--legacy-peer-deps", "--no-audit", "--no-fund"]);

  const summary = `${report.updated.length} updated, ${report.added.length} added, ${report.removed.length} removed, ${report.kept.length} kept, ${report.conflicts.length} conflict(s)`;
  if (!pending && !report.conflicts.length) console.log(`sync: up to date (${summary})`);
  else console.log(`\nsync: ${summary}`);
  if (report.conflicts.length) {
    console.log("Merge each conflict by hand (compare with .bootstrap/incoming/), then run with --resolved <path> (or --resolved all when every one is merged).");
    process.exit(3);
  }
  if (pending) console.log("Next: npm run check, then commit on a branch and open a PR (locked-file changes need the owner-approved label).");
}

// --------------------------------------------------------------- main
const o = parseArgs(process.argv.slice(2));
if (o.help) {
  console.log(readFileSync(fileURLToPath(import.meta.url), "utf8").split("\n").slice(1, 28).map((l) => l.replace(/^\/\/ ?/, "")).join("\n"));
} else if (o.list) {
  console.log(`renderers: ${RENDERERS.join(", ")}`);
  for (const r of RENDERERS.slice(1)) console.log(`  ${r}: ${readJson(join(PRESETS, r, "preset.json")).description}`);
  console.log(`asset policies: ${POLICIES.join(", ")} (see template/docs/ASSETS.md)`);
} else if (existsSync(join(o.dir, LOCK))) {
  if (o.renderer || o.policy || o.reference || o.name || o.slug) console.log("note: --name/--slug/--renderer/--policy/--reference only apply at init; this game already exists, so syncing.");
  sync(o);
} else if (existsSync(join(o.dir, "bootstrap.manifest.json"))) {
  die(`${o.dir} is already a game made with this kit, but its ${LOCK} is missing. ${lockHelp(o.dir)}`);
} else {
  if (o.check) die(`${o.dir} has no ${LOCK}; nothing to check (run without --check to bootstrap it)`);
  init(o);
}
