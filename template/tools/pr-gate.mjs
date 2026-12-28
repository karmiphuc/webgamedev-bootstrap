#!/usr/bin/env node
// LOCKED (see docs/CHARTER.md). Pull-request gate. Runs in CI on every PR and
// locally before opening one:
//
//   npm run pr-gate                      compare HEAD with origin/main
//   npm run pr-gate -- --base <ref> [--head <ref>] [--labels a,b]
//
// Rules (from bootstrap.manifest.json):
//   1. LOCKED or GUARDED files changed, a kit script in package.json changed,
//      or APPEND-ONLY files modified/deleted
//                                      -> the PR needs the owner's label (ownerLabel)
//   2. VISUAL files changed            -> the PR adds/updates docs/evidence/**/REVIEW.md
//                                         with a "## Verdict" of its own that accepts, and
//                                         a linked image that is new or changed in the PR
//                                         ("Accept: no visible change" may link an older one)
//   3. DEFAULTS changed                -> the PR adds a new record in docs/decisions/
//                                         (or carries the owner's label, e.g. a bootstrap sync)
//   4. docs/GAME_BRIEF.md changed      -> warning: the owner confirms scope changes
// The lists are read from the BASE branch: a PR cannot unlock a file by editing
// the list it brings along. In CI the base branch's copy of this script runs.
// Exit code 1 when a rule fails.

import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { dirname, join, posix } from "node:path";
import { fileURLToPath } from "node:url";
import { matcher } from "./glob.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const arg = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
// Names as they are (accents, spaces), and room for big answers: a gate that crashes or misses a file is no gate
const git = (...a) => execFileSync("git", ["-c", "core.quotePath=false", ...a], { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 30 }).trim();
const tryGit = (...a) => {
  try {
    return git(...a);
  } catch {
    return null;
  }
};

const base = arg("--base") ?? (tryGit("rev-parse", "--verify", "-q", "origin/main") ? "origin/main" : "main");
const head = arg("--head") ?? "HEAD";
let labels = [];
if (arg("--labels")) labels = arg("--labels").split(",").map((s) => s.trim()).filter(Boolean);
else if (process.env.PR_LABELS) {
  try {
    labels = JSON.parse(process.env.PR_LABELS);
  } catch {
    labels = process.env.PR_LABELS.split(",");
  }
}

// The lock itself: always locked, whatever a list says
const THE_LOCK = ["bootstrap.manifest.json", "tools/pr-gate.mjs", "tools/glob.mjs", ".github/workflows/**"];
// Only the first PR of a new game finds no list on the base branch and brings its own
const manifestText = tryGit("show", `${base}:bootstrap.manifest.json`) ?? tryGit("show", `${head}:bootstrap.manifest.json`);
if (!manifestText) {
  console.error(`pr-gate: no bootstrap.manifest.json in ${base} or ${head}`);
  process.exit(1);
}
const manifest = JSON.parse(manifestText);
const mergeBase = tryGit("merge-base", base, head);
if (!mergeBase) {
  console.error(`pr-gate: cannot find a merge base between ${base} and ${head} (fetch the base branch with full history)`);
  process.exit(1);
}
const fields = git("diff", "-z", "--name-status", "--no-renames", `${mergeBase}`, head).split("\0").filter(Boolean);
const status = [];
for (let i = 0; i + 1 < fields.length; i += 2) status.push({ code: fields[i][0], path: fields[i + 1] });
const changed = status.map((s) => s.path);
const show = (ref, path) => tryGit("show", `${ref}:${path}`);
const exists = (ref, path) => tryGit("cat-file", "-e", `${ref}:${path}`) !== null; // (without reading it: pictures are big)
const jsonAt = (ref, path) => {
  const t = show(ref, path);
  try {
    return t === null ? {} : JSON.parse(t);
  } catch {
    return {};
  }
};

const unescaped = (s) => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};

const failures = [];
const warnings = [];
const passes = [];

// 1. locked files, owner-guarded game files, and append-only files (adding is fine)
const isLocked = matcher([...THE_LOCK, ...manifest.locked, ...(manifest.guarded ?? [])]);
const isAppendOnly = matcher(manifest.appendOnly ?? []);
const lockedChanged = [
  ...changed.filter(isLocked),
  ...status.filter((s) => isAppendOnly(s.path) && s.code !== "A").map((s) => `${s.path} (${s.code === "D" ? "deleted" : "modified"})`),
];
// The slug is the name under which the browser keeps a player's save, and imports compare it
if (changed.includes("game.config.json") && exists(mergeBase, "game.config.json")) {
  const [a, b] = [mergeBase, head].map((ref) => jsonAt(ref, "game.config.json").slug);
  if (a !== b) lockedChanged.push(`game.config.json slug (${a} -> ${b}: players would lose their saves)`);
}
// The scripts of the kit start the checks. "check": "echo fine" would switch them all off. pre... and post... of them run along
if (changed.includes("package.json") && exists(mergeBase, "package.json")) {
  const a = jsonAt(mergeBase, "package.json").scripts ?? {};
  const b = jsonAt(head, "package.json").scripts ?? {};
  for (const k of manifest.kernelPackage?.scripts ?? []) for (const n of [k, `pre${k}`, `post${k}`]) if (a[n] !== b[n]) lockedChanged.push(`package.json scripts.${n}`);
}
if (lockedChanged.length) {
  if (labels.includes(manifest.ownerLabel)) passes.push(`locked files changed with "${manifest.ownerLabel}": ${lockedChanged.join(", ")}`);
  else
    failures.push(
      `locked files changed: ${lockedChanged.join(", ")}. Only the owner can approve this by adding the "${manifest.ownerLabel}" label (docs/CHARTER.md).`,
    );
}

// 2. visual changes need a reviewed evidence record
const isVisual = matcher(manifest.visual);
const isShared = matcher([...manifest.locked, ...manifest.kernel]);
const notVisual = matcher(manifest.notVisual ?? []);
const visualChanged = changed.filter((f) => isVisual(f) && !isShared(f) && !notVisual(f));
/** Is it really a picture or a film? By its first bytes; an empty or renamed file is none. */
const isPicture = (path) => {
  try {
    const b = execFileSync("git", ["cat-file", "blob", `${head}:${path}`], { cwd: ROOT, maxBuffer: 1 << 30, stdio: ["ignore", "pipe", "ignore"] });
    const h = b.toString("latin1", 0, 16);
    return b.length > 200 && (h.startsWith("\x89PNG") || h.startsWith("\xff\xd8\xff") || h.startsWith("GIF8") || (h.startsWith("RIFF") && h.slice(8, 12) === "WEBP") || h.startsWith("\x1aE\xdf\xa3") || h.slice(4, 8) === "ftyp");
  } catch {
    return false;
  }
};
if (visualChanged.length) {
  const reviews = changed.filter((f) => /^docs\/evidence\/.+\/REVIEW\.md$/.test(f) && exists(head, f));
  const problems = [];
  let good = null;
  for (const review of reviews) {
    const text = show(head, review);
    const verdict = /^##\s*Verdict\s*\n+([^\n#][^\n]*)/im.exec(text);
    // ![a](x.png)  ![a](x.png "title")  ![a](<my x.png>)  <img src="x.png">
    const EXT = "\\.(?:png|webp|jpe?g|gif|webm|mp4)";
    const links = [new RegExp(`\\]\\(\\s*([^)\\s<>]+${EXT})(?:\\s+["'(][^)]*)?\\s*\\)`, "gi"), new RegExp(`\\]\\(\\s*<([^>]+${EXT})>`, "gi"), new RegExp(`src\\s*=\\s*["']([^"']+${EXT})["']`, "gi")];
    const images = links.flatMap((re) => [...text.matchAll(re)]).flatMap((m) => [m[1], unescaped(m[1])]).map((l) => posix.normalize(posix.join(posix.dirname(review), l)));
    const present = [...new Set(images)].filter((p) => exists(head, p) && isPicture(p));
    const fresh = present.filter((p) => changed.includes(p));
    if (!verdict || !verdict[1].trim()) problems.push(`${review}: "## Verdict" is missing or empty`);
    else if (/accept\s*\/.*\/\s*reject/i.test(verdict[1])) problems.push(`${review}: the verdict is still the text of the template`);
    else if (!/^\W*accept(ed)?\b/i.test(verdict[1])) problems.push(`${review}: the verdict does not begin with "Accept"`);
    else if (!present.length) problems.push(`${review}: links no real image that exists in this PR`);
    else if (!fresh.length && !/no visible change/i.test(verdict[1])) problems.push(`${review}: its images are older than this change; capture new ones, or write "Accept: no visible change" when the captures came out the same`);
    else good = `${review} (${fresh.length} new of ${present.length} image(s), verdict: ${verdict[1].trim().slice(0, 60)})`;
  }
  // Speed is a requirement with a number (charter, 1): in a three.js game a changed renderer is timed, or the review says that it was not
  let three = false;
  try { three = JSON.parse(show(head, "game.config.json")).renderer === "three"; } catch { /* no such file: other checks say so */ }
  if (good && three && visualChanged.some((f) => f.startsWith("src/render/"))) {
    const said = reviews.map((r) => show(head, r)).some((t) => /^\W*timed on\b[^\n]*\d\s*ms\b/im.test(t) || /^\W*not timed\W+\w[^\n]{7,}/im.test(t));
    if (said) passes.push("the renderer changed, and the review says what it costs");
    else failures.push('src/render changed, but no line in REVIEW.md says what it costs. Run the frame-budget skill and write "Timed on: <graphics card>, before 4.1 ms, after 4.3 ms", or "Not timed: <why>"');
  }
  if (good) passes.push(`visual change reviewed: ${good}`);
  else
    failures.push(
      `visual files changed (${visualChanged.slice(0, 5).join(", ")}${visualChanged.length > 5 ? ", ..." : ""}) but no valid docs/evidence/<version>/REVIEW.md in this PR. ` +
        `Run \`npm run evidence\`, look at the captures, and write the review (docs/evidence/README.md).` +
        (problems.length ? ` Problems: ${problems.join("; ")}` : ""),
    );
}

// 3. defaults need a decision record
const defaultsChanged = [];
for (const f of manifest.defaults.files) if (changed.includes(f)) defaultsChanged.push(f);
if (changed.includes("game.config.json")) {
  const a = jsonAt(mergeBase, "game.config.json");
  const b = jsonAt(head, "game.config.json");
  for (const k of manifest.defaults.gameConfigKeys) if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) defaultsChanged.push(`game.config.json:${k}`);
}
if (changed.includes("package.json")) {
  const a = jsonAt(mergeBase, "package.json");
  const b = jsonAt(head, "package.json");
  for (const k of manifest.defaults.packageKeys) if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) defaultsChanged.push(`package.json:${k}`);
}
if (defaultsChanged.length) {
  // A new file with words of its own. A copy of the template, or an older record touched up, gives no reason for this change
  const template = new Set((show(mergeBase, "docs/decisions/TEMPLATE.md") ?? show(head, "docs/decisions/TEMPLATE.md") ?? "").split("\n").map((l) => l.trim()));
  const own = (f) => (show(head, f) ?? "").split("\n").map((l) => l.trim()).filter((l) => l && !template.has(l)).join(" ").length;
  const decisions = status.filter((s) => s.code === "A" && /^docs\/decisions\/(?!TEMPLATE\.md$).+\.md$/.test(s.path) && own(s.path) >= 40).map((s) => s.path);
  if (decisions.length) passes.push(`defaults changed (${defaultsChanged.join(", ")}) with decision record ${decisions.join(", ")}`);
  else if (labels.includes(manifest.ownerLabel)) passes.push(`defaults changed (${defaultsChanged.join(", ")}) with "${manifest.ownerLabel}"`);
  else
    failures.push(
      `defaults changed (${defaultsChanged.join(", ")}) without a decision record. Add a new docs/decisions/NNNN-<topic>.md (copy docs/decisions/TEMPLATE.md) that says why in your own words.`,
    );
}

// 4. brief changes
if (changed.includes("docs/GAME_BRIEF.md")) warnings.push("docs/GAME_BRIEF.md changed: the owner confirms scope changes in review");

// Run by hand: what is not committed has not been judged
const open = head === "HEAD" ? (tryGit("status", "--porcelain", "-z") ?? "").split("\0").filter(Boolean).map((l) => l.replace(/^.. ?/, "")) : [];
if (open.length) warnings.push(`${open.length} file(s) are not committed and were NOT looked at: ${open.slice(0, 5).join(", ")}${open.length > 5 ? ", ..." : ""}`);

const lines = [
  `pr-gate: ${changed.length} changed file(s) between ${base} and ${head}`,
  ...passes.map((p) => `PASS  ${p}`),
  ...warnings.map((w) => `WARN  ${w}`),
  ...failures.map((f) => `FAIL  ${f}`),
  failures.length ? `\npr-gate failed (${failures.length})` : "\npr-gate passed",
];
console.log(lines.join("\n"));
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### PR gate\n\n\`\`\`\n${lines.join("\n")}\n\`\`\`\n`);
if (process.env.GITHUB_ACTIONS) for (const f of failures) console.log(`::error title=PR gate::${f}`);
process.exit(failures.length ? 1 : 0);
