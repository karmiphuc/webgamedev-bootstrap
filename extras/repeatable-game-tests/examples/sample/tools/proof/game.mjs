// What the check has to know about this game. Every key is explained in game-file.md of the skill repeatable-game-tests
import { pathToFileURL } from 'node:url'
import { digest } from './digest.mjs'
import { folder } from './serve.mjs'

export default {
  main: 'main',
  files: /^src\/|^index\.html$/,
  archive: ['src', 'index.html'],
  tests: { dir: 'tests', match: /\.test\.js$/ },

  rules: {
    entries: ['src/rules.js'],
    battles: [{ name: 'calm', seed: 5, steer: 0 }, { name: 'steered', seed: 77, steer: 1 }],
    part: 'ten seconds number',
    async play(root, { seed, steer }) {
      const { createRiver } = await import(pathToFileURL(root + '/src/rules.js').href)
      const river = createRiver(seed), d = digest(), marks = []
      river.steer = steer
      for (let i = 1; i <= 3600; i++) {
        river.step(1 / 60)
        if (i % 600) continue
        d.add(river.carried, ...river.waiting)
        for (const b of river.boats) d.add(b.at, b.way, b.load, b.rest)
        marks.push(d.value())
      }
      return { marks, note: `${river.carried} carried over` }
    },
  },

  eye: {
    open: root => folder(root),
    path: 'index.html?seed=5',
    size: [960, 540],
    canvas: '#field',
    global: 'game',
    // Without playwright-core in the project: its index.mjs elsewhere on the computer
    playwright: process.env.PLAYWRIGHT_CORE,
    patience: 20,
    ready: () => !!window.game,
    page() {
      window.settle = async ({ seed }) => game.reset(seed)
      window.frame = () => game.draw()
      window.run = seconds => { for (let i = 0; i < seconds * 60; i++) game.river.step(1 / 60) }
    },
    move: 'game.turn = .3',
    everyday: () => ['start', 'later'],
    scenes: {
      start: { seed: 5, shots: [{ name: 'all' }] },
      later: { seed: 77, shots: [{ name: 'field', bare: true, do: ['run(20)'] }, { name: 'all' }] },
      // The game takes the mouse. The check puts a made-up lock there, so the cursor of the desktop stays free
      steering: { seed: 5, check: '(game.take(), arrived().then(() => document.pointerLockElement === document.getElementById("field")))', shots: [{ name: 'all' }] },
    },
  },

  faults: {
    word: { file: 'src/main.js', find: 'carried over,', put: 'carried across,', only: 'eye', expect: /^CHANGED eye +2 of 3/m },
    color: { file: 'src/main.js', find: "'#d9695f'", put: "'#d96963'", only: 'eye', expect: /^CHANGED eye +3 of 3/m },
    rule: { file: 'src/rules.js', find: 'b.lane * .01', put: 'b.lane * .0100001', only: 'rules', expect: /^CHANGED rules +2 of 2/m },
    tested: { file: 'src/rules.js', find: 'Math.min(4,', put: 'Math.min(9,', only: 'units', expect: /^FAIL +units/m },
    breaks: { file: 'src/main.js', find: 'const { river } = this\n', put: "const { river } = this\n    if (river.time > 10) throw new Error('planted')\n", only: 'eye', expect: /^FAIL +eye.*planted/m },
    hangs: { file: 'src/main.js', find: '  draw() {\n', put: '  draw() {\n    if (this.river.time > 10) return new Promise(() => {})\n', only: 'eye', expect: /^FAIL +eye[^]*no answer after 20 s/m },
    mouse: { file: 'src/main.js', find: 'canvas.requestPointerLock()?.catch?.(() => {})', put: '', only: 'eye', scenes: 'steering', expect: /^FAIL +eye[^]*steering no longer fits/m },
    comment: { file: 'src/rules.js', find: 'river.time += dt\n', put: 'river.time += dt // seconds\n', only: 'rules,eye', expect: /(?=[^]*^ok +rules)(?=[^]*^ok +eye +3)/m },
  },
}
