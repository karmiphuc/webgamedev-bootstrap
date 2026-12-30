#!/usr/bin/env node
// Self-test for the bootstrap. Every behaviour the charter promises is
// exercised here against real generated games:
//
//   A. init into an "empty GitHub repo" (README-only) for each renderer,
//      full gate (types, tests, assets, build, soak, browser), idempotent re-run
//   B. asset policy enforcement
//   C. safe sync: updates untouched kernel/locked files, keeps local edits,
//      never touches game-owned files, reports conflicts, --resolved, --check
//   D. locks: pre-push refuses main, PR gate (owner label, visual review,
//      decision records, a PR that changes the lock itself, append-only fixtures), save shape guard
//   E. the devblog skill's facts.sh, in small odd repositories; the use-susuki baker's refusals
//   F. the measuring tools: living terrain, frame budget, compact audio, fast test start, old against new
//
//   node scripts/selftest.mjs [--only canvas,three] [--fast]   (--fast: no browser tests/soak)
//
// Runs on Linux (CI) and on Windows with Git for Windows. CI has no Windows machine: after a change to how
// programs are started, run it on a Windows PC as well.

import { spawnSync } from "node:child_process";
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const argv = process.argv.slice(2);
const only = argv.includes("--only") ? argv[argv.indexOf("--only") + 1].split(",") : ["canvas", "phaser", "three"];
const fast = argv.includes("--fast");
const work = mkdtempSync(join(tmpdir(), "wgdb-selftest-"));
const env = { ...process.env, GIT_AUTHOR_NAME: "selftest", GIT_AUTHOR_EMAIL: "selftest@example.org", GIT_COMMITTER_NAME: "selftest", GIT_COMMITTER_EMAIL: "selftest@example.org" };
let failures = 0;
let skipped = 0;

const WIN = process.platform === "win32";
// The bash of Git for Windows. A plain "bash" can be the one of WSL, which sees other paths
const BASH = WIN ? join(spawnSync("git", ["--exec-path"], { encoding: "utf8" }).stdout.trim(), "../../../bin/bash.exe") : "bash";
/** npm and npx are scripts on Windows: they need a shell there. No argument in this file has a space. */
function sh(cmd, args, cwd, more = {}) {
  const opt = { cwd, encoding: "utf8", env: { ...env, ...more } };
  if (WIN && (cmd === "npm" || cmd === "npx")) return spawnSync([cmd, ...args].join(" "), { ...opt, shell: true });
  return spawnSync(cmd === "bash" ? BASH : cmd, args, opt);
}
function skip(name, why) {
  skipped++;
  console.log(`SKIP  ${name}: ${why}`);
}
function expect(name, r, { status = 0, text = null, notText = null } = {}) {
  const out = `${r.stdout ?? ""}${r.stderr ?? ""}`;
  // A crash is no answer: a stack trace fails the test, whatever its exit code
  const crash = /^\s+at .*\(?(node:|file:)/m.test(out);
  const ok = !crash && (status === "nonzero" ? r.status !== 0 : r.status === status) && (!text || text.test(out)) && (!notText || !notText.test(out));
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}`);
  if (!ok) {
    failures++;
    console.log(`      exit ${r.status}, expected ${status}${text ? ` and ${text}` : ""}`);
    console.log(out.split("\n").slice(-30).map((l) => `      ${l}`).join("\n"));
  }
  return r;
}
const node = (args, cwd) => sh(process.execPath, args, cwd);
const boot = (root, args, cwd) => node([join(root, "bootstrap.mjs"), ...args], cwd);
const git = (cwd, ...args) => sh("git", args, cwd);
const commit = (cwd, msg) => {
  git(cwd, "add", "-A");
  return git(cwd, "commit", "-q", "--no-verify", "-m", msg);
};

/** An "empty GitHub repo": bare remote + clone with a one-line README on main. */
function emptyRepo(name) {
  const remote = join(work, `${name}.git`);
  const dir = join(work, name);
  git(work, "init", "-q", "--bare", "-b", "main", remote);
  git(work, "clone", "-q", remote, dir);
  git(dir, "checkout", "-q", "-b", "main");
  writeFileSync(join(dir, "README.md"), `# ${name}\n`);
  commit(dir, "Initial commit");
  git(dir, "push", "-q", "origin", "main");
  return dir;
}

try {
  // ---------------------------------------------------------------- A
  for (const renderer of only) {
    const dir = emptyRepo(`${renderer}-game`);
    expect(`A ${renderer}: bootstrap into an empty repo`, boot(ROOT, [".", "--renderer", renderer, "--reference", "Selftest"], dir), { text: /bootstrapped "Canvas Game|Phaser Game|Three Game"/i });
    expect(`A ${renderer}: ${fast ? "check" : "check:full"}`, sh("npm", ["run", fast ? "check" : "check:full"], dir), { text: /all checks passed/ });
    if (!fast) expect(`A ${renderer}: npm run soak on its own`, sh("npm", ["run", "soak"], dir), { text: /3 passed/ });
    commit(dir, "bootstrap");
    expect(`A ${renderer}: the push hook is executable for everybody`, git(dir, "ls-files", "-s", ".githooks/pre-push"), { text: /^100755/ });
    expect(`A ${renderer}: re-run is a no-op`, boot(ROOT, ["."], dir), { text: /sync: up to date/ });
    expect(`A ${renderer}: working tree unchanged after re-run`, git(dir, "status", "--porcelain"), { notText: /\S/ });
    expect(`A ${renderer}: --check reports up to date`, boot(ROOT, [".", "--check"], dir), { text: /up to date/ });
  }

  // ---------------------------------------------------------------- B
  {
    const dir = emptyRepo("policy-game");
    boot(ROOT, [".", "--no-install"], dir);
    const provPath = join(dir, "public/assets/provenance.json");
    const prov = JSON.parse(readFileSync(provPath, "utf8"));
    Object.assign(prov.packs[0], { license: "CC-BY-NC-4.0", source: "https://example.org/pack", attribution: "Example author" });
    writeFileSync(provPath, JSON.stringify(prov, null, 2));
    expect("B public policy rejects CC-BY-NC", node(["tools/assets.mjs"], dir), { status: 1, text: /not allowed by policy "public-permissive"/ });
    const cfgPath = join(dir, "game.config.json");
    writeFileSync(cfgPath, JSON.stringify({ ...JSON.parse(readFileSync(cfgPath, "utf8")), assetPolicy: "private-personal" }, null, 2));
    expect("B private policy accepts CC-BY-NC", node(["tools/assets.mjs"], dir));
    appendFileSync(join(dir, "public/assets/sprites/atlas.json"), "\n");
    expect("B changed asset without re-pinned hash is rejected", node(["tools/assets.mjs"], dir), { status: 1, text: /changed since its hash was pinned/ });
    node(["tools/assets.mjs", "hash"], dir);
    writeFileSync(join(dir, "public/assets/stray.png"), readFileSync(join(dir, "public/assets/sprites/atlas.png")));
    expect("B file without provenance is rejected", node(["tools/assets.mjs"], dir), { status: 1, text: /stray\.png is not covered/ });
  }

  // ---------------------------------------------------------------- C
  {
    // "upstream v2": a copy of this bootstrap with kernel, locked, package and game-owned changes
    const up = join(work, "upstream-v2");
    for (const p of ["bootstrap.mjs", "template", "presets"]) cpSync(join(ROOT, p), join(up, p), { recursive: true, filter: (s) => !/node_modules|[/\\]dist[/\\]?|test-results/.test(s) });
    const dir = emptyRepo("sync-game");
    boot(ROOT, [".", "--no-install"], dir);
    commit(dir, "bootstrap");
    appendFileSync(join(dir, "src/core/rng.ts"), "\n// local kernel edit\n"); // kept
    appendFileSync(join(dir, "src/sim/sim.ts"), "\n// game code\n");
    commit(dir, "local edits");
    appendFileSync(join(up, "template/src/core/hash.ts"), "\n// upstream kernel fix\n");
    appendFileSync(join(up, "template/tools/check.mjs"), "\n// upstream locked change\n");
    appendFileSync(join(up, "template/src/sim/sim.ts"), "\n// upstream example change\n"); // game-owned: never synced
    writeFileSync(join(up, "template/src/core/new-helper.ts"), "export const answer = 42;\n");
    const upPkg = JSON.parse(readFileSync(join(up, "template/package.json"), "utf8"));
    upPkg.scripts.typecheck = "tsc --noEmit --pretty false";
    writeFileSync(join(up, "template/package.json"), JSON.stringify(upPkg, null, 2) + "\n");

    expect("C --check lists pending upstream changes (exit 1)", boot(up, [".", "--check"], dir), { status: 1, text: /updated\s+src\/core\/hash\.ts[\s\S]*pending/ });
    const r = expect("C sync applies untouched kernel/locked/package changes", boot(up, [".", "--no-install"], dir), {
      text: /updated\s+src\/core\/hash\.ts[\s\S]*updated\s+tools\/check\.mjs|updated\s+tools\/check\.mjs[\s\S]*updated\s+src\/core\/hash\.ts/,
    });
    expect("C sync adds new kernel files", r, { text: /added\s+src\/core\/new-helper\.ts/ });
    expect("C sync updates kernel package scripts", r, { text: /updated\s+package\.json scripts\.typecheck/ });
    expect("C sync keeps the local kernel edit", r, { text: /kept\s+src\/core\/rng\.ts/ });
    const simText = readFileSync(join(dir, "src/sim/sim.ts"), "utf8");
    expect("C sync never touches game-owned files", { status: simText.includes("upstream example change") ? 1 : 0, stdout: "", stderr: "" });
    commit(dir, "sync");
    expect("C second sync is a no-op", boot(up, [".", "--no-install"], dir), { text: /sync: up to date/ });
    expect("C tree unchanged after second sync", git(dir, "status", "--porcelain"), { notText: /\S/ });

    appendFileSync(join(up, "template/src/core/loop.ts"), "\n// upstream loop change\n");
    appendFileSync(join(dir, "src/core/loop.ts"), "\n// local loop change\n");
    expect("C both-changed file is a conflict (exit 3), nothing overwritten", boot(up, [".", "--no-install"], dir), { status: 3, text: /CONFLICT\s+src\/core\/loop\.ts/ });
    expect("C upstream copy written for merging", { status: existsSync(join(dir, ".bootstrap/incoming/src/core/loop.ts")) ? 0 : 1, stdout: "", stderr: "" });
    expect("C local file left as is", { status: readFileSync(join(dir, "src/core/loop.ts"), "utf8").includes("local loop change") ? 0 : 1, stdout: "", stderr: "" });
    expect("C --resolved all does not accept what nobody has merged", boot(up, [".", "--no-install", "--resolved", "all"], dir), { status: 1, text: /src\/core\/loop\.ts has not been touched/ });
    expect("C --resolved accepts the hand-merged file", boot(up, [".", "--no-install", "--resolved", "src/core/loop.ts"], dir), { status: 0 });
    expect("C after resolving, sync is a no-op", boot(up, [".", "--no-install"], dir), { text: /sync: up to date/ });
    // A file that moves from the kit's list to the game's own stays with the game
    commit(dir, "resolved");
    const manifestPath = join(up, "template/bootstrap.manifest.json");
    const moved = JSON.parse(readFileSync(manifestPath, "utf8"));
    moved.kernel = moved.kernel.filter((g) => g !== ".nvmrc");
    writeFileSync(manifestPath, JSON.stringify(moved, null, 2) + "\n");
    expect("C a file handed over to the game is not deleted", boot(up, [".", "--no-install"], dir), { text: /skipped\s+\.nvmrc/, notText: /removed\s+\.nvmrc/ });
    expect("C the handed-over file is still there", { status: existsSync(join(dir, ".nvmrc")) ? 0 : 1, stdout: "", stderr: "" });
    rmSync(join(up, "template/src/core/new-helper.ts"));
    expect("C a kernel file the kit dropped is still removed", boot(up, [".", "--no-install"], dir), { text: /removed\s+src\/core\/new-helper\.ts/ });

    // A game made with version 1 (create.mjs wrote bootstrapCommit) is refused before anything is written
    const old = emptyRepo("version-1-game");
    boot(ROOT, [".", "--no-install"], old);
    const oldLock = join(old, "bootstrap.lock.json");
    writeFileSync(oldLock, JSON.stringify({ ...JSON.parse(readFileSync(oldLock, "utf8")), bootstrapCommit: "17f67c8" }, null, 2) + "\n");
    rmSync(join(old, "tools/check.mjs")); // something a sync would report
    appendFileSync(join(up, "template/src/core/hash.ts"), "\n// one more kernel fix\n"); // something it would write
    commit(old, "as version 1 left it");
    for (const args of [["."], [".", "--check"], [".", "--resolved", "all"]])
      expect(`C version 1 game is refused: ${args.join(" ")}`, boot(up, [...args, "--no-install"], old), { status: "nonzero", text: /version 1 of the kit/ });
    expect("C the refused game is untouched", git(old, "status", "--porcelain"), { notText: /\S/ });
    // The game's own code survives a lost, broken or half-merged lock file
    const lost = emptyRepo("lost-lock-game");
    boot(ROOT, [".", "--no-install"], lost);
    const mine = join(lost, "src/sim/sim.ts");
    writeFileSync(mine, "// months of my own work\n");
    commit(lost, "my game");
    const lostLock = join(lost, "bootstrap.lock.json");
    const lockText = readFileSync(lostLock, "utf8");
    const safe = (name) => expect(`C ${name}: my code is still there`, { status: readFileSync(mine, "utf8") === "// months of my own work\n" ? 0 : 1, stdout: "", stderr: "" });
    unlinkSync(lostLock);
    expect("C a lost lock file is explained, not started over", boot(ROOT, [".", "--no-install"], lost), { status: 1, text: /already a game[\s\S]*git checkout/, notText: /use --force/ });
    expect("C a lost lock file, with --force as well", boot(ROOT, [".", "--no-install", "--force"], lost), { status: 1, text: /already a game/ });
    safe("lost lock file");
    for (const [what, text] of [
      ["with merge marks", `<<<<<<< HEAD\n${lockText}=======\n${lockText}>>>>>>> main\n`],
      ["cut off", lockText.slice(0, 200)],
      ["empty", ""],
      ["that says nothing", "{}\n"],
    ]) {
      writeFileSync(lostLock, text);
      expect(`C a lock file ${what} is explained`, boot(ROOT, [".", "--no-install"], lost), { status: 1, text: /bootstrap\.lock\.json[\s\S]*git checkout/ });
      safe(`lock file ${what}`);
    }
    writeFileSync(lostLock, lockText);
    expect("C with the lock file back, all is well", boot(ROOT, [".", "--no-install"], lost), { text: /sync: up to date/ });
    // What an owner already has in the folder stays
    const owned = join(work, "owned");
    const own = (files) => (rmSync(owned, { recursive: true, force: true }), Object.entries(files).forEach(([f, t]) => (mkdirSync(dirname(join(owned, f)), { recursive: true }), writeFileSync(join(owned, f), t))));
    const kept = (name, file, text) => expect(`C ${name}`, { status: existsSync(join(owned, file)) && readFileSync(join(owned, file), "utf8") === text ? 0 : 1, stdout: "", stderr: "" });
    own({ "README.md": "# Space Cats\n\nA game for my daughter.\nShe draws the cats.\n" });
    boot(ROOT, [owned, "--no-install"], work);
    kept("a short README with words of the owner is kept", "README.md", "# Space Cats\n\nA game for my daughter.\nShe draws the cats.\n");
    own({ "CREDITS.md": "my credits\n" });
    expect("C --force does not write over CREDITS.md", boot(ROOT, [owned, "--no-install", "--force"], work), { status: 1, text: /CREDITS\.md/ });
    kept("and it is still there", "CREDITS.md", "my credits\n");
    own({ "tests/e2e/__screenshots__/mine.png": "mine" });
    boot(ROOT, [owned, "--no-install", "--force", "--renderer", "phaser"], work);
    kept("the owner's own screenshots stay with another renderer", "tests/e2e/__screenshots__/mine.png", "mine");
    // A game is a repository of its own: hooks, gate and workflows only work at its root
    const parent = emptyRepo("mono");
    expect("C a game inside another repository is refused", boot(ROOT, ["games/cats", "--no-install"], parent), { status: 1, text: /inside the repository[\s\S]*git init/ });
    expect("C and nothing was written there", git(parent, "status", "--porcelain"), { notText: /\S/ });
    // --force into a folder of somebody's files keeps what it would write over
    const full = join(work, "full-folder");
    mkdirSync(join(full, "src/app"), { recursive: true });
    writeFileSync(join(full, "src/app/main.ts"), "// mine\n");
    writeFileSync(join(full, "package.json"), '{ "name": "mine" }\n');
    expect("C --force names what it would write over and stops", boot(ROOT, [".", "--no-install", "--force"], full), { status: 1, text: /src\/app\/main\.ts/ });
    expect("C --force left them alone", { status: readFileSync(join(full, "src/app/main.ts"), "utf8") === "// mine\n" ? 0 : 1, stdout: "", stderr: "" });
    // A locked file: deleting it leaves something to restore from, and "resolved" does not mean "ignored"
    unlinkSync(join(dir, "tools/check.mjs"));
    expect("C a deleted locked file is a conflict", boot(up, [".", "--no-install"], dir), { status: 3, text: /tools\/check\.mjs/ });
    expect("C and its copy is there to restore from", { status: existsSync(join(dir, ".bootstrap/incoming/tools/check.mjs")) ? 0 : 1, stdout: "", stderr: "" });
    expect("C --resolved does not accept a missing locked file", boot(up, [".", "--no-install", "--resolved", "all"], dir), { status: 3, text: /tools\/check\.mjs/ });
    cpSync(join(up, "template/tools/check.mjs"), join(dir, "tools/check.mjs"));
    writeFileSync(join(dir, "src/core/save.ts"), `<<<<<<< mine\n${readFileSync(join(dir, "src/core/save.ts"), "utf8")}>>>>>>> theirs\n`);
    appendFileSync(join(up, "template/src/core/save.ts"), "\n// upstream save change\n");
    expect("C --resolved refuses a file with merge marks", boot(up, [".", "--no-install", "--resolved", "src/core/save.ts"], dir), { status: 1, text: /merge marks/ });
    expect("C --resolved refuses a name it does not know", boot(up, [".", "--no-install", "--resolved", "src/core/sav.ts"], dir), { status: 1, text: /src\/core\/sav\.ts/ });
    cpSync(join(up, "template/src/core/save.ts"), join(dir, "src/core/save.ts"));
    // The game's package.json keeps its own look
    const pkgFile = join(dir, "package.json");
    writeFileSync(pkgFile, JSON.stringify(JSON.parse(readFileSync(pkgFile, "utf8")), null, 4)); // four spaces, no newline at the end
    const upPkg2 = JSON.parse(readFileSync(join(up, "template/package.json"), "utf8"));
    upPkg2.scripts.typecheck = "tsc --noEmit";
    writeFileSync(join(up, "template/package.json"), JSON.stringify(upPkg2, null, 2) + "\n");
    boot(up, [".", "--no-install"], dir);
    const looks = readFileSync(pkgFile, "utf8");
    expect("C package.json keeps its indentation", { status: /^ {4}"name"/m.test(looks) && !looks.endsWith("\n") && JSON.parse(looks).scripts.typecheck === "tsc --noEmit" ? 0 : 1, stdout: looks.slice(0, 120), stderr: "" });
    // A script of the kit that both sides changed can be resolved like a file
    commit(dir, "before the script conflict");
    const setScript = (file, k, v) => { const p = JSON.parse(readFileSync(file, "utf8")); p.scripts[k] = v; writeFileSync(file, JSON.stringify(p, null, 2) + "\n"); };
    setScript(pkgFile, "build", "vite build && echo mine");
    setScript(join(up, "template/package.json"), "build", "vite build && echo theirs");
    expect("C a script changed on both sides is a conflict", boot(up, [".", "--no-install"], dir), { status: 3, text: /package\.json:scripts\.build/ });
    expect("C that is not resolved by saying all", boot(up, [".", "--no-install", "--resolved", "all"], dir), { status: 1, text: /package\.json:scripts\.build has not been touched/ });
    setScript(pkgFile, "build", "vite build && echo theirs and mine");
    expect("C and is resolved by its name", boot(up, [".", "--no-install", "--resolved", "package.json:scripts.build"], dir));
    expect("C for good", boot(up, [".", "--no-install"], dir), { text: /up to date/ });
    // Windows line endings are not an edit
    commit(dir, "resolved script");
    for (const f of ["src/core/hash.ts", "tools/check.mjs"]) writeFileSync(join(dir, f), readFileSync(join(dir, f), "utf8").replace(/\r?\n/g, "\r\n"));
    expect("C Windows line endings are not an edit", boot(up, [".", "--no-install"], dir), { notText: /kept\s+(src\/core\/hash\.ts|tools\/check\.mjs)/ });
    git(dir, "checkout", "-q", ".");
    // A game that changed its check script still gets scripts that work: what they call is a file of its own
    writeFileSync(join(dir, "tools/check.mjs"), readFileSync(join(dir, "tools/check.mjs"), "utf8") + "\n// mine\n");
    rmSync(join(dir, "tools/tool.mjs")); // as in a game from before this file
    const lockFile = join(dir, "bootstrap.lock.json"), before = JSON.parse(readFileSync(lockFile, "utf8"));
    delete before.files["tools/tool.mjs"];
    writeFileSync(lockFile, JSON.stringify(before, null, 2) + "\n");
    expect("C an older game with its own check script gets the tool starter", boot(up, [".", "--no-install"], dir), { text: /added\s+tools\/tool\.mjs/ });
    expect("C the tool starter comes with the scripts that need it", node(["tools/tool.mjs", "nothing"], dir), { status: 1, text: /tool\.mjs knows/ });
    git(dir, "checkout", "-q", ".");
    // A folder of the game that is a link: nothing is written outside the game
    const outside = join(work, "outside-tools");
    cpSync(join(dir, "tools"), outside, { recursive: true });
    rmSync(join(dir, "tools"), { recursive: true });
    symlinkSync(outside, join(dir, "tools"), "junction");
    appendFileSync(join(up, "template/tools/serve.mjs"), "\n// upstream serve change\n");
    expect("C a linked folder is not written through", boot(up, [".", "--no-install"], dir), { status: 1, text: /tools[\s\S]*outside/ });
    expect("C the folder behind the link is untouched", { status: readFileSync(join(outside, "serve.mjs"), "utf8").includes("upstream serve change") ? 1 : 0, stdout: "", stderr: "" });
    rmSync(join(dir, "tools"));
    git(dir, "checkout", "-q", ".");
    expect(".bootstrap/ is ignored by git", git(dir, "check-ignore", ".bootstrap/incoming/x"), { status: 0 });
  }

  // ---------------------------------------------------------------- D
  {
    const dir = emptyRepo("locks-game");
    boot(ROOT, [".", "--no-install"], dir);
    git(dir, "config", "core.hooksPath", ".githooks");
    commit(dir, "bootstrap");
    expect("D pre-push refuses a direct push to main", git(dir, "push", "origin", "main"), { status: "nonzero", text: /direct pushes to main are not allowed/ });
    git(dir, "switch", "-q", "-c", "bootstrap");
    expect("D PR gate: locked files without the owner label fail", node(["tools/pr-gate.mjs", "--base", "origin/main"], dir), { status: 1, text: /FAIL\s+locked files changed/ });
    expect("D PR gate: visual changes without a review fail", node(["tools/pr-gate.mjs", "--base", "origin/main", "--labels", "owner-approved"], dir), { status: 1, text: /FAIL\s+visual files changed/ });
    mkdirSync(join(dir, "docs/evidence/v0.1.0"), { recursive: true });
    cpSync(join(dir, "public/assets/sprites/atlas.png"), join(dir, "docs/evidence/v0.1.0/start-desktop.png"));
    writeFileSync(join(dir, "docs/evidence/v0.1.0/REVIEW.md"), "# Review\n\n![start](start-desktop.png)\n\n## Verdict\n\nAccept.\n");
    commit(dir, "evidence");
    expect("D PR gate: label + reviewed evidence pass", node(["tools/pr-gate.mjs", "--base", "origin/main", "--labels", "owner-approved"], dir), { text: /pr-gate passed/ });

    // Nobody can unlock a file by changing the lock in the same PR. First PR of a new game: main has no list yet
    const manifestPath = join(dir, "bootstrap.manifest.json");
    const unlock = () => writeFileSync(manifestPath, JSON.stringify({ ...JSON.parse(readFileSync(manifestPath, "utf8")), locked: [], guarded: [], appendOnly: [] }, null, 2) + "\n");
    unlock();
    commit(dir, "empty list in the first PR");
    expect("D lock: a first PR with an emptied list still needs the label", node(["tools/pr-gate.mjs", "--base", "origin/main"], dir), { status: 1, text: /FAIL\s+locked files changed/ });
    git(dir, "reset", "-q", "--hard", "HEAD~1");

    // Land the bootstrap on main (as a merged PR would), then test game PRs.
    git(dir, "switch", "-q", "main");
    git(dir, "merge", "-q", "--ff-only", "bootstrap");
    git(dir, "-c", "core.hooksPath=/dev/null", "push", "-q", "origin", "main");
    // The gate exactly as CI runs it: the shell lines of ci.yml, with the pull request checked out
    const ciGate = (labels = []) => {
      const yml = readFileSync(join(dir, ".github/workflows/ci.yml"), "utf8");
      const [, inline, block] = /- name: Check this PR against the charter[\s\S]*?\n {8}run: (?:\|\n((?: {10}.*\n|\n)+)|(.*)\n)/.exec(yml);
      const sha = (ref) => git(dir, "rev-parse", ref).stdout.trim();
      const [BASE, HEAD] = [sha("origin/main"), sha("HEAD")];
      const script = (inline ?? block).replaceAll("${{ github.event.pull_request.base.sha }}", BASE).replaceAll("${{ github.event.pull_request.head.sha }}", HEAD);
      const temp = mkdtempSync(join(work, "runner-"));
      const result = sh("bash", ["-e", "-c", script], dir, { BASE, HEAD, RUNNER_TEMP: temp, PR_LABELS: JSON.stringify(labels) });
      git(dir, "worktree", "prune", "--expire", "now");
      return result;
    };
    const attempt = (name, change, want, labels) => {
      git(dir, "switch", "-q", "-C", "attempt", "main");
      change();
      commit(dir, name);
      expect(`D lock: ${name}`, ciGate(labels), want);
      git(dir, "switch", "-q", "main");
    };
    const refused = { status: 1, text: /FAIL\s+locked files changed/ };
    const weaken = () => appendFileSync(join(dir, "tests/locked/saves.test.ts"), "\n// weakened\n");
    attempt("a locked test changed", weaken, refused);
    attempt("a locked test changed and the list emptied", () => (weaken(), unlock()), refused);
    attempt("only the list emptied", unlock, refused);
    attempt("a locked test changed and the list deleted", () => (weaken(), rmSync(manifestPath)), refused);
    attempt("a locked test changed and the gate script switched off", () => (weaken(), writeFileSync(join(dir, "tools/pr-gate.mjs"), "console.log('pr-gate passed');\n")), refused);
    attempt("a locked test changed and the matcher switched off", () => (weaken(), writeFileSync(join(dir, "tools/glob.mjs"), "export const matcher = () => () => false;\nexport const classify = () => () => 'game';\n")), refused);
    const edit = (file, fn) => writeFileSync(join(dir, file), fn(readFileSync(join(dir, file), "utf8")));
    const editPkg = (fn) => edit("package.json", (t) => { const p = JSON.parse(t); fn(p); return JSON.stringify(p, null, 2) + "\n"; });
    attempt("the check script says yes to everything", () => editPkg((p) => (p.scripts.check = "echo all checks passed")), refused);
    attempt("the test script runs nothing", () => editPkg((p) => delete p.scripts.test), refused);
    attempt("a script that runs before the check", () => editPkg((p) => (p.scripts.precheck = "node tools/quiet.mjs")), refused);
    attempt("a script of the game's own is free", () => editPkg((p) => (p.scripts.deploy2 = "echo hi")), { text: /pr-gate passed/ });
    attempt("another workflow beside the locked one", () => writeFileSync(join(dir, ".github/workflows/merge.yml"), "name: x\non: push\njobs: {}\n"), refused);
    attempt("the hash that the locked tests compare", () => edit("src/core/hash.ts", (t) => t.replace("export function hashState", "export function hashStateOld") + "\nexport const hashState = () => 'same';\n"), refused);
    attempt("tsconfig changed without a reason written down", () => edit("tsconfig.json", (t) => t.replace(/"strict": true/, '"strict": false')), { status: 1, text: /tsconfig\.json[\s\S]*without a decision record/ });
    attempt("a locked test with an accent in its name", () => writeFileSync(join(dir, "tests/locked/café.test.ts"), "// weak\n"), refused);
    attempt("a visual file with a space and an accent", () => writeFileSync(join(dir, "src/render/über uns.ts"), "export const x = 1;\n"), { status: 1, text: /FAIL\s+visual files changed/ });
    if (WIN) skip("D lock: a locked file turned into a link", "Git for Windows stores no links by default");
    else attempt("a locked file turned into a link", () => (unlinkSync(join(dir, "tools/glob.mjs")), symlinkSync("../src/core/hash.ts", join(dir, "tools/glob.mjs"))), refused);
    // Evidence: what counts as a look at the picture
    const looked = (body, picture = "new.png", bytes = 4000) => () => {
      appendFileSync(join(dir, "src/style.css"), "\n/* bigger buttons */\n");
      mkdirSync(join(dir, "docs/evidence/v0.2.0"), { recursive: true });
      if (picture) writeFileSync(join(dir, "docs/evidence/v0.2.0", picture), Buffer.concat([readFileSync(join(dir, "docs/evidence/v0.1.0/start-desktop.png")), Buffer.alloc(bytes, picture)]));
      writeFileSync(join(dir, "docs/evidence/v0.2.0/REVIEW.md"), body);
    };
    const yes = { text: /pr-gate passed/ }, unseen = { status: 1, text: /FAIL\s+visual files changed/ };
    attempt("a picture of 3 MB counts", looked("![a](new.png)\n\n## Verdict\n\nAccept, buttons are easy to hit.\n", "new.png", 3e6), yes);
    attempt("a picture linked with <> and a title counts", looked('![a](<new picture.png> "phone")\n\n## Verdict\n\nAccept, buttons are easy to hit.\n', "new picture.png"), yes);
    attempt("a picture in an img tag counts", looked('<img src="new.png" width="300">\n\n## Verdict\n\nAccept, buttons are easy to hit.\n'), yes);
    attempt("the verdict of the template is no verdict", looked("![a](new.png)\n\n## Verdict\n\nAccept / accept with follow-ups (#issues) / reject — one line, on the line after the heading\n"), unseen);
    attempt("an old picture is no evidence for a new change", looked("![a](../v0.1.0/start-desktop.png)\n\n## Verdict\n\nAccept, buttons are easy to hit.\n", null), unseen);
    attempt("a review that rejects does not pass", looked("![a](new.png)\n\n## Verdict\n\nReject: buttons overlap.\n"), unseen);
    for (const [word, verdict] of [["TODO", "TODO"], ["needs rework", "Needs rework, do not merge yet"], ["I reject this", "I reject this"], ["looks fine?", "Not accepted yet"]])
      attempt(`the verdict "${word}" is no yes`, looked(`![a](new.png)\n\n## Verdict\n\n${verdict}\n`), unseen);
    attempt("a file that only calls itself a picture", () => (looked("![a](new.png)\n\n## Verdict\n\nAccept, buttons are easy to hit.\n")(), writeFileSync(join(dir, "docs/evidence/v0.2.0/new.png"), "x")), unseen);
    attempt("a change nobody can see needs no new picture", looked("![a](../v0.1.0/start-desktop.png)\n\n## Verdict\n\nAccept: no visible change, only a comment.\n", null), yes);
    attempt("the golden test made more forgiving", () => edit("tests/e2e/pixels.spec.ts", (t) => t + "\n// maxDiffPixels: 99999\n"), unseen);
    attempt("a typing error in the list of sources", () => edit("public/assets/provenance.json", (t) => t.replace("Project authors", "The project's authors")), yes);
    attempt("the game renamed: every player's save would be lost", () => edit("game.config.json", (t) => t.replace(/"slug": "[^"]+"/, '"slug": "better-name"')), { status: 1, text: /slug[\s\S]*saves/ });
    attempt("a licence added to the public list", () => edit("tools/assets.mjs", (t) => t.replace('"CC0-1.0",', '"CC0-1.0", "personal-use-only",')), refused);
    attempt("an old decision touched up is no reason for a new change", () => (edit("vite.config.ts", (t) => t + "\n// change\n"), edit("docs/decisions/0001-bootstrap-stack.md", (t) => t + "\n")), { status: 1, text: /without a decision record/ });
    attempt("the decision template filled with nothing", () => (edit("vite.config.ts", (t) => t + "\n// change\n"), cpSync(join(dir, "docs/decisions/TEMPLATE.md"), join(dir, "docs/decisions/0003-x.md"))), { status: 1, text: /without a decision record/ });
    attempt("fourteen thousand files at once", () => { mkdirSync(join(dir, "public/data"), { recursive: true }); for (let i = 0; i < 14000; i++) writeFileSync(join(dir, `public/data/a-rather-long-name-for-a-small-file-of-the-game-${i}.json`), "1"); weaken(); }, refused);
    attempt("the owner's label still opens it", () => (weaken(), unlock()), { text: /pr-gate passed/ }, ["owner-approved"]);
    attempt("a harmless change still passes", () => appendFileSync(join(dir, "src/content/units.ts"), "\n// tweak\n"), { text: /pr-gate passed/ });
    git(dir, "branch", "-q", "-D", "attempt");
    // Run by hand, the gate looks at commits. It says so when there is more
    weaken();
    expect("D PR gate: work that is not committed is named", node(["tools/pr-gate.mjs", "--base", "main"], dir), { text: /not committed[\s\S]*tests\/locked\/saves\.test\.ts/ });
    git(dir, "checkout", "-q", ".");
    git(dir, "switch", "-q", "-c", "feature");
    appendFileSync(join(dir, "src/content/units.ts"), "\n// balance tweak\n");
    commit(dir, "content");
    expect("D PR gate: a game-only change passes with no label", node(["tools/pr-gate.mjs", "--base", "origin/main"], dir), { text: /pr-gate passed/ });
    const cfgPath = join(dir, "game.config.json");
    writeFileSync(cfgPath, JSON.stringify({ ...JSON.parse(readFileSync(cfgPath, "utf8")), renderer: "three" }, null, 2) + "\n");
    commit(dir, "default");
    expect("D PR gate: changing a default needs a decision record", node(["tools/pr-gate.mjs", "--base", "origin/main"], dir), { status: 1, text: /without a decision record/ });
    writeFileSync(join(dir, "docs/decisions/0002-renderer.md"), "# 0002: three.js renderer\n\nWhy: 3D camera for a MOBA.\n");
    commit(dir, "decision");
    expect("D PR gate: with a decision record it passes", node(["tools/pr-gate.mjs", "--base", "origin/main"], dir), { text: /pr-gate passed/ });
    rmSync(join(dir, "tests/fixtures/schema1-new-game.json"));
    commit(dir, "drop fixture");
    expect("D PR gate: deleting an old-save fixture needs the owner", node(["tools/pr-gate.mjs", "--base", "origin/main"], dir), { status: 1, text: /schema1-new-game\.json \(deleted\)/ });
    git(dir, "reset", "-q", "--hard", "HEAD~1");
    writeFileSync(join(dir, "tests/fixtures/schema1-extra.json"), readFileSync(join(dir, "tests/fixtures/schema1-new-game.json")));
    commit(dir, "add fixture");
    expect("D PR gate: adding an old-save fixture is allowed", node(["tools/pr-gate.mjs", "--base", "origin/main"], dir), { text: /pr-gate passed/ });
  }
  if (only.includes("canvas")) {
    // shape guard runs inside the canvas game from A (deps installed there)
    const dir = join(work, "canvas-game");
    const statePath = join(dir, "src/sim/state.ts");
    const original = readFileSync(statePath, "utf8");
    writeFileSync(statePath, original.replace("    kills: 0,", "    kills: 0,\n    score: 0,"));
    expect("D shape guard: a new saved field without a SCHEMA bump fails", sh("npx", ["vitest", "run", "tests/locked/saves.test.ts"], dir), { status: "nonzero", text: /shape changed but SCHEMA did not/ });
    expect("D shape guard: schema:accept refuses to paper over it", sh("npm", ["run", "schema:accept"], dir), { status: "nonzero", text: /shape changed but SCHEMA did not/ });
    writeFileSync(statePath, original);
    // A list that stays empty while the test plays: nobody would see its records change
    const change = (file, a, b) => {
      const p = join(dir, file);
      const text = readFileSync(p, "utf8");
      if (!text.includes(a)) throw new Error(`${file} has no ${a}`);
      writeFileSync(p, text.replace(a, b));
      return () => writeFileSync(p, text);
    };
    const saves = () => sh("npx", ["vitest", "run", "tests/locked/saves.test.ts"], dir);
    let undo = change("src/sim/sim.ts", "log.push({ tick: this.state.tick, text });", "log.push({ tick: this.state.tick, text, by: 1 } as never);");
    expect("D shape guard: a new field in a record that is written late", saves(), { status: "nonzero", text: /shape changed but SCHEMA did not/ });
    undo();
    undo = change("src/sim/testkit.ts", "export function examples()", "function notExported()");
    expect("D shape guard: a list nobody ever fills is named", saves(), { status: "nonzero", text: /examples\(\)[\s\S]*state\.log/ });
    undo();
    // A game from before this rule: its recorded shape has the empty list. It is told what to do, and may fill it without a SCHEMA bump
    const sigPath = join(dir, "tests/fixtures/schema-signature.json");
    const sig = readFileSync(sigPath, "utf8");
    const blind = JSON.parse(sig);
    blind.signature.log = { "[]": [] };
    writeFileSync(sigPath, JSON.stringify(blind, null, 2) + "\n");
    expect("D shape guard: an older record with an empty list asks to be completed", saves(), { status: "nonzero", text: /never seen[\s\S]*schema:accept/ });
    expect("D shape guard: and schema:accept completes it", sh("npm", ["run", "schema:accept"], dir));
    expect("D shape guard: with the very shape of the template", { status: readFileSync(sigPath, "utf8") === sig ? 0 : 1, stdout: readFileSync(sigPath, "utf8"), stderr: "" });
    blind.signature.gold = "string";
    writeFileSync(sigPath, JSON.stringify(blind, null, 2) + "\n");
    expect("D shape guard: but nothing else slips in with it", sh("npm", ["run", "schema:accept"], dir), { status: "nonzero" });
    writeFileSync(sigPath, sig);
    // The game's own adapter steers the locked tests: it may not switch them off
    undo = change("src/sim/testkit.ts", "const out = validateState(state);", "return []; const out = validateState(state);");
    expect("D testkit: invariants that never complain are refused", sh("npx", ["vitest", "run", "tests/locked"], dir), { status: "nonzero", text: /invariants/ });
    undo();
    undo = change("src/sim/testkit.ts", "ticks: 20 * 60 * 30", "ticks: 60");
    expect("D testkit: a soak of a minute is refused", sh("npx", ["vitest", "run", "tests/locked"], dir), { status: "nonzero", text: /SOAK/ });
    undo();
    // Media that ships without a source and a licence
    mkdirSync(join(dir, "public/music"), { recursive: true });
    writeFileSync(join(dir, "public/music/theme.ogg"), "OggS");
    expect("D assets: music beside the assets folder is refused", node(["tools/assets.mjs"], dir), { status: 1, text: /public\/music\/theme\.ogg/ });
    rmSync(join(dir, "public/music"), { recursive: true });
    writeFileSync(join(dir, "src/ui/logo.webp"), "RIFF");
    expect("D assets: a picture inside src is refused", node(["tools/assets.mjs"], dir), { status: 1, text: /src\/ui\/logo\.webp/ });
    rmSync(join(dir, "src/ui/logo.webp"));
    // Git may put Windows line endings into text on checkout: that is no change. A changed letter is
    const atlas = join(dir, "public/assets/sprites/atlas.json"), lf = readFileSync(atlas, "utf8");
    writeFileSync(atlas, lf.replaceAll("\n", "\r\n"));
    expect("D assets: Windows line endings are no change", node(["tools/assets.mjs"], dir), { text: /0 error/ });
    writeFileSync(atlas, lf + " ");
    expect("D assets: a changed text file is", node(["tools/assets.mjs"], dir), { status: 1, text: /atlas\.json changed/ });
    writeFileSync(atlas, lf);
    // The hook is there even when git init came after the install
    git(dir, "config", "--unset", "core.hooksPath");
    node(["tools/check.mjs"], dir);
    expect("D check puts the push hook in place", git(dir, "config", "core.hooksPath"), { text: /\.githooks/ });
    // One test.only in the game's own tests would skip all the others
    undo = change("tests/e2e/game.spec.ts", "test(", "test.only(");
    expect("D test.only in a browser test is refused in CI", sh("npx", ["playwright", "test", "--list"], dir, { CI: "1" }), { status: "nonzero", text: /only/i });
    undo();
    writeFileSync(join(dir, "tests/sim/only.test.ts"), 'import { it } from "vitest";\nit.only("mine", () => {});\n');
    expect("D test.only in a simulation test is refused", node(["tools/check.mjs"], dir), { status: 1, text: /FAIL\s+unit/ });
    rmSync(join(dir, "tests/sim/only.test.ts"));
  }
  // ---------------------------------------------------------------- E
  expect("E devblog facts: accents, corrected posts, small, shallow and empty repositories", sh("bash", [join(ROOT, "scripts/devblog-facts.test.sh"), join(ROOT, "template/.claude/skills/devblog/scripts/facts.sh"), join(work, "facts")], ROOT), { notText: /FAULT/ });
  {
    // The renderer is Susuki's own and is not fetched here: this checks that the baker says so and stops.
    const bake = join(ROOT, "template/.claude/skills/use-susuki/scripts/bake.mjs"), model = join(ROOT, "template/.claude/skills/use-susuki/references/farmhouse.js");
    mkdirSync(join(work, "bake"), { recursive: true });
    expect("E use-susuki: the baker stops and says why without a Susuki checkout", sh("node", [bake, model, "out"], join(work, "bake"), { SUSUKI_HOME: undefined }), { status: 1, text: /no Susuki checkout/ });
    expect("E use-susuki: the baker refuses an option it does not know", sh("node", [bake, "--facing", "8", model, "out"], join(work, "bake")), { status: 1, text: /did not understand/ });
  }
  // ---------------------------------------------------------------- F
  expect("F living terrain: the land keeps its rules, and each planted fault is found", node([join(ROOT, "extras/living-terrain/tools/land-check.mjs")], ROOT), { text: /keeps its 6 rules/ });
  const audio = join(ROOT, "template/.claude/skills/compact-game-audio");
  expect("F compact audio: the audit explains itself", node([join(audio, "scripts/audit.mjs"), "--help"], ROOT), { text: /FOLDER/ });
  expect("F compact audio: the store halves, keeps to its limit, and never lays out twice what still sounds", node([join(ROOT, "scripts/compact-audio.test.mjs")], ROOT), { text: /keeps its 7 promises/ });
  if (only.includes("canvas") && !fast) {
    // In a real browser: a stereo sound with the same on both sides is named, one that is no sound does not stop the rest
    const sounds = join(work, "sounds"), rate = 48000, wav = Buffer.alloc(44 + rate * 4);
    mkdirSync(sounds, { recursive: true });
    wav.write("RIFF", 0); wav.writeUInt32LE(36 + rate * 4, 4); wav.write("WAVEfmt ", 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(2, 22);
    wav.writeUInt32LE(rate, 24); wav.writeUInt32LE(rate * 4, 28); wav.writeUInt16LE(4, 32); wav.writeUInt16LE(16, 34); wav.write("data", 36); wav.writeUInt32LE(rate * 4, 40);
    for (let i = 0; i < rate; i++) for (const c of [0, 2]) wav.writeInt16LE(Math.round(9000 * Math.sin(i / 17)), 44 + i * 4 + c);
    writeFileSync(join(sounds, "twin.wav"), wav); writeFileSync(join(sounds, "broken.mp3"), "no sound");
    expect("F compact audio: the audit measures in a browser", node([join(audio, "scripts/audit.mjs"), sounds, "--json"], join(work, "canvas-game")), { text: /"decodedMB":0\.4,"packedMB":0\.2,[^]*"stereoButSameOnBothSides":\["twin\.wav"\],"failed":\["broken\.mp3/ });
  }
  const frame = join(ROOT, "template/.claude/skills/frame-budget/scripts/frame.mjs");
  expect("F frame budget: the tool starts and explains itself", node([frame, "--help"], ROOT), { text: /--prove/ });
  expect("F frame budget: the ladder goes down, comes back and does not flicker", node([join(ROOT, "scripts/ladder.test.mjs")], ROOT), { text: /keeps its 16 promises/ });
  expect("F fast test start: only finished shaders are handed on, whole or not at all, and a fault never stops a run", node(["--test", join(ROOT, "extras/fast-test-start/warm.test.mjs")], ROOT), { text: /pass 12[^]*fail 0/ });
  if (only.includes("three") && !fast) {
    // Does it tell the truth? Faults are planted in a new game, and the tool has to notice each of them. No graphics card needed
    const dir = join(work, "three-game"), out = join(work, "frame.json"), file = join(dir, "src/render/three.ts"), rules = join(dir, "src/sim/sim.ts");
    const run = (...more) => node([join(dir, ".claude/skills/frame-budget/scripts/frame.mjs"), dir, "--query", "new", "--size", "640x360", "--seconds", "0.6", "--json", out, "--args=--use-angle=swiftshader --enable-unsafe-swiftshader" + (process.getuid?.() === 0 ? " --no-sandbox" : ""), ...more], dir);
    const first = () => ({ status: 0, stdout: "dearest: " + JSON.parse(readFileSync(out, "utf8")).views["as it starts"].parts[0]?.name });
    const budget = (b, more = {}) => writeFileSync(join(dir, "frame.json"), JSON.stringify({ ...more, budget: { picture: 1000, ...b } }));
    const plant = (path, place, text) => { const was = readFileSync(path, "utf8"); if (was.split(place).length !== 2) throw new Error("no place to plant: " + place); writeFileSync(path, was.replace(place, place + text)); return () => writeFileSync(path, was); };
    const NAME = "F frame budget: ", ground = "scene.add(ground);";
    budget({});
    expect(NAME + "without a graphics card nothing is judged", run("--check"), { status: 2, text: /NOT JUDGED/, notText: /Within the budget/ });
    expect(NAME + "a new game is within a wide budget, and the check can fail", run("--check", "--prove", "--software"), { text: /Within the budget[^]*picture is noticed[^]*processor is noticed[^]*part is noticed[^]*sees nothing is noticed/, notText: /MISS/ });
    expect(NAME + "a view that does not exist is no pass", run("--check", "--software", "--view", "nosuch"), { status: 2, text: /no view called/ });
    let undo = plant(file, ground, `
  { const weight = new THREE.Group(); weight.name = "planted weight"; for (let i = 0; i < 30; i++) weight.add(new THREE.Mesh(new THREE.SphereGeometry(3, 200, 100), new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.1 }))); scene.add(weight); }`);
    budget({ parts: { "planted weight": 1 } });
    expect(NAME + "a planted heavy part breaks its budget", run("--check", "--software"), { status: 1, text: /planted weight takes [\d.]+ ms, budget 1/ });
    expect(NAME + "the planted part comes out as the dearest", first(), { text: /dearest: planted weight/ });
    undo();
    // Two triangles, but they cover the screen with work, among many small parts with more triangles
    undo = plant(file, ground, `
  for (let i = 0; i < 40; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), new THREE.MeshBasicMaterial()); m.name = "small " + String.fromCharCode(65 + (i % 26)) + (i > 25 ? "z" : "y"); scene.add(m); }
  { const water = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthTest: false, vertexShader: "void main() { gl_Position = vec4(position.xy, 0., 1.); }", fragmentShader: "void main() { float a = gl_FragCoord.x; for (int i = 0; i < 400; i++) a = sin(a * 1.3 + 0.1); gl_FragColor = vec4(a, 0., 1., 0.3); }" })); water.name = "water"; water.frustumCulled = false; scene.add(water); }`);
    budget({});
    run(); expect(NAME + "a dear part with two triangles keeps its name", first(), { text: /dearest: water/ });
    undo();
    // The rules of the game count for the processor, even though its clock stands still while the parts are timed
    undo = plant(rules, "step(): StepEvent[] {", `
    let a = 1; for (let i = 0; i < 3e6; i++) a = Math.sin(a + i); if (a > 2) throw new Error("never");`);
    budget({ processor: 8 });
    expect(NAME + "slow rules break the budget of the processor", run("--check", "--software"), { status: 1, text: /ms of the processor, budget 8/ });
    undo(); rmSync(join(dir, "frame.json"));
    // The gate asks what a changed renderer costs
    const review = (speed) => { git(dir, "switch", "-q", "-C", "speed", "main"); appendFileSync(file, "\n// changed\n"); mkdirSync(join(dir, "docs/evidence/v9"), { recursive: true }); cpSync(join(dir, "public/assets/sprites/atlas.png"), join(dir, "docs/evidence/v9/new.png")); writeFileSync(join(dir, "docs/evidence/v9/REVIEW.md"), `![a](new.png)\n\n${speed}\n\n## Verdict\n\nAccept, looks the same.\n`); commit(dir, "speed"); return node(["tools/pr-gate.mjs", "--base", "main"], dir); };
    git(dir, "checkout", "-q", ".");
    expect("D PR gate: a changed three.js renderer without a word about its speed", review(""), { status: 1, text: /says what it costs/ });
    expect("D PR gate: the empty line of the template does not count", review("Timed on: <graphics card>, before … ms, after … ms    (or: Not timed: <why>)"), { status: 1, text: /says what it costs/ });
    expect("D PR gate: with the times it passes", review("Timed on: Apple M4, before 4.1 ms, after 4.3 ms"), { text: /pr-gate passed/ });
    expect("D PR gate: so does an honest no", review("Not timed: no graphics card here"), { text: /pr-gate passed/ });
    git(dir, "switch", "-q", "main");
  }
  if (only.includes("canvas")) {
    // Old against new, without a browser: the engine starts, its settings fit the template, planted faults are found
    const dir = join(work, "canvas-game"), extra = join(ROOT, "extras/repeatable-game-tests");
    git(dir, "switch", "-q", "main");
    git(dir, "checkout", "-q", ".");
    expect("F old against new: set up in a game", node([join(extra, "setup.mjs"), dir], dir), { text: /Set up in tools\/proof/ });
    expect("F old against new: a second set-up overwrites nothing", node([join(extra, "setup.mjs"), dir], dir), { status: 1, text: /there already/ });
    commit(dir, "old against new");
    expect("F old against new: the rules equal themselves", node(["tools/proof/run.mjs", "--base", "HEAD", "--full", "--only", "rules"], dir), { text: /ok +rules +3 of 3/ });
    expect("F old against new: a changed rule is found", node(["tools/proof/plant.mjs", "rule"], dir), { text: /All found/ });
    expect("F old against new: the kit's own sync leaves it alone", boot(ROOT, [".", "--check"], dir), { text: /up to date/ });
    writeFileSync(join(dir, "tsconfig.json"), readFileSync(join(dir, "tsconfig.json"), "utf8").replace("ES2022", "ES2021"));
    expect("F old against new: a compiler setting counts as able to change the rules", node(["tools/proof/run.mjs", "--only", "rules"], dir), { text: /3 of 3/ });
    git(dir, "checkout", "-q", "tsconfig.json");
    // A new file that Git does not know yet is part of the change
    writeFileSync(join(dir, "src/sim/brand-new.ts"), "export const x = 1;\n");
    expect("F old against new: a new file not yet added to Git is seen", node(["tools/proof/run.mjs", "--only", "rules"], dir), { text: /3 of 3/ });
    rmSync(join(dir, "src/sim/brand-new.ts"));
    // Every planted fault must still have its place in the template, or it proves nothing
    const places = `import g from ${JSON.stringify(new URL(`file://${WIN ? "/" : ""}${join(dir, "tools/proof/game.mjs").replaceAll("\\", "/")}`).href)}; import { readFileSync } from "node:fs"; for (const [n, f] of Object.entries(g.faults)) if (readFileSync(f.file, "utf8").replaceAll("\\r\\n", "\\n").split(f.find).length !== 2) { console.log("GONE " + n); process.exitCode = 1; }`;
    expect("F old against new: every planted fault has its place", node(["--input-type=module", "-e", places], dir), { notText: /GONE/ });
  }
} finally {
  rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); // Windows holds on to files for a moment
}

console.log(failures ? `\n${failures} selftest failure(s)` : `\nselftest passed${skipped ? `, ${skipped} skipped` : ""}`);
process.exit(failures ? 1 : 0);
