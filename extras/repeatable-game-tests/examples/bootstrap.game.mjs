// What the check has to know about a game made with webgamedev-bootstrap. Every key: game-file.md of the skill
// repeatable-game-tests. This file belongs to the game: change it as the game grows.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { digest } from './digest.mjs'
import { vite } from './serve.mjs'

const BAT = '__game.state().enemies.some(e => e.kind === "bat")', OVER = '__game.state().phase === "defeat"'
const define = { __APP_VERSION__: '"0"', __APP_COMMIT__: '"0"' }

export default {
  main: 'main',
  files: /^(src|public)\/|^(index\.html|game\.config\.json|tsconfig\.json)$/,
  archive: ['src', 'public', 'index.html', 'package.json', 'game.config.json', 'tsconfig.json'],
  // Both versions are served without vite.config.ts: a plugin, alias or define you add there belongs into `define` or `open` here, too
  uncompared: /^vite\.config\.ts$|^tools\/build-sw\.mjs$|^\.env/,
  // The game's own tests run in `npm run check`

  rules: {
    // Whole folders: a file loaded in a way that cannot be followed would count as "cannot reach the rules"
    entries: ['src/sim/testkit.ts', 'src/sim', 'src/content', 'src/core', 'game.config.json', 'tsconfig.json'],
    battles: [{ name: 'one', seed: 5 }, { name: 'two', seed: 77 }, { name: 'three', seed: 1234 }],
    part: 'ten seconds number',
    // play() of the testkit is the scripted player of the locked tests. What it never does is not looked at here either
    async play(root, { seed }) {
      const { createServer } = await import('vite')
      const server = await createServer({ configFile: false, root, define, logLevel: 'error', cacheDir: join(root, '.cache/rules-' + process.pid + '-' + seed), appType: 'custom', optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true, hmr: false, ws: false, watch: null } })
      try {
        const kit = await server.ssrLoadModule('/src/sim/testkit.ts'), { hashState } = await server.ssrLoadModule('/src/core/hash.ts')
        const state = kit.createGame(seed), d = digest(), marks = []
        for (let i = 0; i < 18; i++) {
          kit.play(state, 200)
          d.add(...[...String(hashState(state))].map(c => c.charCodeAt(0)))
          marks.push(d.value())
        }
        return { marks, note: `tick ${state.tick}, state ${hashState(state)}` }
      } finally { await server.close() }
    },
  },

  eye: {
    open: (root, cache) => vite(root, cache, { define }),
    path: '?seed=TESTAA&paused',
    size: [960, 540],
    canvas: '[data-testid="game-view"]',
    global: '__game',
    chrome: process.env.PLAYWRIGHT_CHROMIUM_PATH,
    ready: () => document.body.dataset.ready === 'true',
    page() {
      const drawn = () => new Promise(r => rawFrame(() => rawFrame(r)))
      let clock = 1000
      // The path says "paused", so a turn of the game's loop draws and plays nothing. Phaser draws in a loop of its own, and
      // smooths time over ten turns
      const draw = () => { __game.render(); for (let i = 0; i < 12; i++) pulse(clock) }
      // until: play on, a second at a time, until this is true. If a change you want makes that impossible (the hero no
      // longer falls), change the scene, not the game
      window.settle = async ({ seed, until }) => {
        await drawn()
        dice(seed, clock += 50)
        __game.newGame(seed)
        still = true
        for (let s = 0; until && s < 600 && !eval(until); s++) { __game.step(20); dice(1937 + s, clock += 50); pulse(clock) }
        if (until && !eval(until)) throw new Error('the scene never came to: ' + until)
      }
      window.frame = async () => draw()
      // The clock goes with the ticks, so what moves by itself (Phaser's tweens and animations, CSS not) moves as well
      window.run = seconds => { for (let i = 0; i < seconds * 20; i++) { __game.step(1); dice(1937 + i, clock += 50); pulse(clock) } }
      // The canvas wipes itself when its place changes size, and the engine hides the panels for a moment
      const paint = window.repaint
      window.repaint = async () => { await paint(); draw(); await drawn() }
    },
    // The hero walks. If your game has no "move", take any command that shows
    // After a defeat nobody walks, so a new game comes first
    move: '(__game.state().phase === "play" || __game.newGame(9), __game.command({ type: "move", x: 4, y: 3 }), run(3))',
    everyday: () => ['start', 'later', 'bats', 'end'],
    // Everything a player can see should be in one of these. What is in none, the check is blind to
    scenes: {
      start: { seed: 5, shots: [{ name: 'all' }] },
      later: { seed: 77, shots: [{ name: 'field', bare: true, do: ['run(15)'] }, { name: 'all' }, { name: 'menu', do: ['document.querySelector(\'[data-testid="menu"]\').click()'] }] },
      bats: { seed: 5, until: BAT, check: BAT, shots: [{ name: 'all' }] },
      end: { seed: 5, until: OVER, check: OVER, shots: [{ name: 'all' }] },
    },
  },

  // node tools/proof/plant.mjs: is each of these found? Keep them in lines that players can see or feel
  faults: {
    rule: { file: 'src/content/units.ts', find: 'hp: 12, speed: 1.4', put: 'hp: 12, speed: 1.4000001', only: 'rules', expect: /^CHANGED rules +3 of 3/m },
    figure: { file: 'src/content/units.ts', find: 'sprite: "slime"', put: 'sprite: "bat"', only: 'rules,eye', expect: /(?=[^]*^ok +rules)(?=[^]*^CHANGED eye +4 of 6)/m },
    word: { file: 'src/ui/hud.ts', find: 'Kills ${s.kills}', put: 'Slain ${s.kills}', only: 'eye', expect: /^CHANGED eye +5 of 6/m },
    end: { file: 'src/ui/hud.ts', find: '"Defeated"', put: '"Beaten"', only: 'eye', expect: /^CHANGED eye +1 of 6/m },
    breaks: { file: 'src/sim/sim.ts', find: '    s.tick++;', put: '    if (s.tick > 100) throw new Error("planted");\n    s.tick++;', only: 'eye', expect: /^FAIL +eye[^]*planted/m },
    comment: { file: 'src/content/units.ts', find: 'hp: 12, speed: 1.4', put: 'hp: 12, /* same */ speed: 1.4', only: 'rules,eye', expect: /(?=[^]*^ok +rules)(?=[^]*^ok +eye +6)/m },
  },
}
