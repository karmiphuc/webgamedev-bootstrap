# What stands in `game.mjs`

Everything a project has to say about itself. Leave out what it does not have: without `tests`, `rules` or `eye` that check does not exist.

| Key | Meaning |
| --- | --- |
| `main` | The branch yours started from |
| `files` | Pattern of the files that make up the game. Only a change to one of them starts `rules` and `eye` |
| `archive` | Files and folders the old version needs to run, taken from Git |
| `shared` | Optional. Big asset folders that the old version borrows from yours, not copied and **not compared** |
| `uncompared` | Optional pattern of settings both versions share, such as `vite.config.js`. A change is reported as not compared. Package files always are |
| `tests.dir`, `.match` | Folder of the unit tests, and the pattern of a test file |
| `tests.everything` | Optional pattern: a change to such a file runs every test |
| `tests.run` | Optional: `files => [arguments for node]`, for a runner other than `node --test`. Its output needs a line such as `# pass 12` or `Tests 12 passed` |
| `rules.entries` | Where the rules begin. Files called `.js` that use `import` want `"type": "module"` in `package.json`. Imports are followed. **Also name every file or folder that `play` reads from disk, such as `'data'`**, or a change there counts as "cannot reach the rules" |
| `rules.battles` | A list of `{ name, ... }`. Everything a rule may depend on should occur in one: every side, weather, unit kind |
| `rules.part` | Words for one part of a battle, such as `'ten seconds number'` |
| `rules.play(root, battle)` | Plays one battle of the version in `root`. Returns `{ marks: [a number per part], note: 'a few words' }`. Use `digest()` for the numbers |
| `eye.open(root, cache)` | Serves a version: `folder(root)` for plain files, `vite(root, cache, options)` for Vite. Returns `{ url, close }` |
| `eye.path` | Path and query after the address, such as `web/index.html?test=1&seed=5` |
| `eye.global` | A variable the page sets with `=` before its loop starts. At that moment the loop is stopped |
| `eye.ready` | Function in the page: true when the game can be used |
| `eye.canvas` | Selector of the canvas with the field, `canvas` if left out |
| `eye.workers` | Optional pattern of worker files that deliver late: one answer for each message |
| `eye.saved` | Optional: what stands in `localStorage` before the start |
| `eye.page` | Function in the page that defines `settle(scene)`, `frame()` and `run(seconds)`. There you have `dice(n, ms)`, `pulse(ms)`, `arrived()`, `held` and `still` |
| `eye.move` | Code that turns the camera, or changes anything else that shows on the canvas, for the check that the field is drawn anew |
| `eye.scenes` | `{ name: { ...what settle needs, check, shots: [{ name, bare, do: [code] }] } }`. `bare` hides the interface. `check` is code that must be true, such as "there are still 12 boats". It runs after `settle`, when timers obey the made-up clock: `setTimeout` would never go off, wait with `arrived()` |
| `eye.everyday(files)` | Which scenes a run without `--full` shows. With none the answer is `UNSURE` |
| `eye.size`, `.style`, `.args` | Optional: picture size, extra CSS, extra Chrome switches. If the game's own scripts start Chrome with switches, take the same |
| `eye.playwright` | Optional: path of a `playwright-core/index.mjs` elsewhere on the computer. The sample takes it from the environment variable `PLAYWRIGHT_CORE`, so that no path of yours stands in the project |
| `eye.chrome` | Optional: path of a Chrome or Chromium, if the installed Chrome is not to be used |
| `eye.patience` | Optional: seconds one step in the page may take, 120 if not given. After that the run says FAIL and gives the screen back |
| `eye.before()` | Optional: another line this project stands in before it draws. Returns the function that leaves it |
| `faults` | `{ name: { file, find, put, only, scenes, expect } }`. Without `scenes` only the everyday ones are drawn, so name the scene (`'menu,field'`) if the fault shows elsewhere. `expect` names the pictures and their number, never just `CHANGED eye`, or any flicker passes as found |
