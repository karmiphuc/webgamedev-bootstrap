// The ladder of the frame-budget skill, without a browser: cards that are fast, slow and on the edge, and a clock made of plain numbers.
import { createLadder, watchPictures } from '../template/.claude/skills/frame-budget/scripts/ladder.js'

const wrong = []
const say = (ok, text) => { console.log((ok ? 'ok    ' : 'FAIL  ') + text); if (!ok) wrong.push(text) }
const play = (ladder, times, cost) => { let turns = 0, was = ladder.step; for (let i = 0; i < times; i++) { ladder.hear(cost(ladder.step)); if (ladder.step !== was) { turns++; was = ladder.step } } return turns }

{ const l = createLadder({ steps: 3 }); play(l, 500, () => 1.4); say(l.step === 0, 'a fast card keeps everything') }
{ const l = createLadder({ steps: 3 }); play(l, 60, (s) => [16, 12.8, 11, 9][s]); say(l.step === 1, 'one step is enough, so it takes one') }
{ const l = createLadder({ steps: 3 }); play(l, 60, () => 40); say(l.step === 3, 'a slow card goes all the way down and no further'); play(l, 60, () => 4); say(l.step === 0, 'and comes back when the battle is over') }
{ const l = createLadder({ steps: 3 }), n = play(l, 2000, (s) => (s ? 7 : 15)); say(n > 1 && n < 25, `a card on the edge changes ${n} times in 2000 readings, not all the time`) }
{
  // battle after battle on a slow card: each time everything has to come back as fast as the first time
  const l = createLadder({ steps: 3 }), took = []
  for (let b = 0; b < 10; b++) { play(l, 60, (s) => 30 - 2 * s); let n = 0; while (l.step && n < 5000) { l.hear(4); n++ } took.push(n); play(l, 500, () => 4) }
  say(took.every((n) => n === took[0]) && took[0] < 40, `ten battles, and after each everything is back after ${took[0]} readings (${took.at(-1)} after the last)`)
}
{
  // on the edge for a while, so it has learned to wait; then a long calm: that is forgotten
  const l = createLadder({ steps: 3 }); play(l, 2000, (s) => (s ? 7 : 15)); play(l, 5000, () => 4); play(l, 60, () => 40); let n = 0; while (l.step && n < 5000) { l.hear(4); n++ }
  say(n < 40, `after a long calm the old waiting is forgotten (${n} readings)`)
}
{ const l = createLadder({ steps: 2 }); play(l, 9, () => 40); for (const ms of [0, -1, NaN, undefined]) for (let i = 0; i < 50; i++) l.hear(ms); say(l.step === 2, 'a picture that was never drawn is no good reading'); play(l, 99, () => 9); say(l.step === 2, 'within the budget but without room it stays where it is') }

// watchPictures: a pretended card. Each question is answered two pictures later; every tenth answer is broken
{
  let at = 0, cost = 0, asked = 0, never = false
  const q = [], gl = {
    RENDERER: 7, UNMASKED_RENDERER_WEBGL: 6, QUERY_RESULT: 1, QUERY_RESULT_AVAILABLE: 2, CURRENT_QUERY: 3, getExtension: () => ({ TIME_ELAPSED_EXT: 9, GPU_DISJOINT_EXT: 8 }), getQuery: () => null,
    createQuery: () => (q.push({}), q.at(-1)), deleteQuery: (x) => { x.gone = true }, beginQuery(_, x) { if (q.some((o) => o.on)) never = true; x.on = true; asked++; x.bad = asked % 10 === 0; x.ms = x.bad ? 999 : cost },
    endQuery() { const x = q.find((o) => o.on); x.on = false; x.at = at }, getQueryParameter: (x, w) => (w === 2 ? at >= x.at + 2 : ((gl.last = x), x.ms * 1e6)), getParameter: (w) => (w === 8 ? gl.last.bad : gl.name), name: 'ANGLE (AMD Radeon)',
  }
  const heard = [], w = watchPictures({ getContext: () => gl }, (ms) => heard.push(ms), { of: 8, skip: 3 })
  const costs = [5, 6, 6, 6, 9]
  for (; at < 200; at++) { cost = costs[asked % 5]; w.begin(); w.end() }
  say(heard.length > 3 && heard.every((ms) => ms === 6), `the clock tells the middle one of several pictures (${heard.join(', ')})`)
  say(!never && q.filter((x) => !x.gone).length <= 1, 'one question at a time, and none is left behind')
  const each = [], one = watchPictures({ getContext: () => gl }, (ms) => each.push(ms), { of: 1, skip: 0 })
  for (; at < 400; at++) { cost = 6; one.begin(); one.end() }
  say(each.length > 20 && !each.includes(999), 'and leaves broken readings out')
  const first = [], late = watchPictures({ getContext: () => gl }, (ms) => first.push(ms), { of: 1, skip: 5 }); let n = 0
  for (; at < 450; at++) { cost = n++ < 6 ? 50 : 6; late.begin(); late.end() }
  say(first.length > 3 && !first.includes(50), 'the first pictures after a change do not count')
  { const before = asked; gl.getQuery = () => ({}); const w3 = watchPictures({ getContext: () => gl }, () => {}); for (let i = 0; i < 5; i++) { w3.begin(); w3.end() } say(asked === before, 'while somebody else asks the card, it keeps out of the way'); gl.getQuery = () => null }
  gl.name = 'ANGLE (Apple M4)'; say(!watchPictures({ getContext: () => gl }, () => {}).works, "Apple's clock is not trusted, as in budget.js")
  const none = watchPictures({ getContext: () => ({ getExtension: () => null, getParameter: () => '' }) }, () => heard.push(-1)); none.begin(); none.end()
  say(!none.works && !heard.includes(-1), 'without a clock it says so and stays silent')
}
console.log(wrong.length ? `${wrong.length} wrong` : 'The ladder keeps its 16 promises.')
process.exitCode = wrong.length ? 1 : 0
