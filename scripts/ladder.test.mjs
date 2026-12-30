// The ladder of the frame-budget skill, without a browser: cards that are fast, slow and on the edge, and a clock made of plain numbers.
import { createLadder, watchPictures } from '../template/.claude/skills/frame-budget/scripts/ladder.js'

const wrong = []
const say = (ok, text) => { console.log((ok ? 'ok    ' : 'FAIL  ') + text); if (!ok) wrong.push(text) }
const play = (ladder, times, cost) => { let turns = 0, was = ladder.step; for (let i = 0; i < times; i++) { ladder.hear(cost(ladder.step)); if (ladder.step !== was) { turns++; was = ladder.step } } return turns }

{ const l = createLadder({ steps: 3 }); play(l, 500, () => 1.4); say(l.step === 0, 'a fast card keeps everything') }
{ const l = createLadder({ steps: 3 }); play(l, 60, (s) => [16, 12.8, 11, 9][s]); say(l.step === 1, 'one step is enough, so it takes one') }
{ const l = createLadder({ steps: 3 }); play(l, 60, () => 40); say(l.step === 3, 'a slow card goes all the way down and no further'); play(l, 60, () => 4); say(l.step === 0, 'and comes back when the battle is over') }
{ const l = createLadder({ steps: 3 }), n = play(l, 2000, (s) => (s ? 7 : 15)); say(n > 1 && n < 25, `a card on the edge changes ${n} times in 2000 readings, not all the time`) }

// watchPictures: a pretended card. Each question is answered two pictures later; every tenth answer is broken
{
  let at = 0, cost = 0, asked = 0, never = false
  const q = [], gl = {
    QUERY_RESULT: 1, QUERY_RESULT_AVAILABLE: 2, CURRENT_QUERY: 3, getExtension: () => ({ TIME_ELAPSED_EXT: 9, GPU_DISJOINT_EXT: 8 }), getQuery: () => null,
    createQuery: () => (q.push({}), q.at(-1)), deleteQuery: (x) => { x.gone = true }, beginQuery(_, x) { if (q.some((o) => o.on)) never = true; x.on = true; asked++; x.bad = asked % 10 === 0; x.ms = x.bad ? 999 : cost },
    endQuery() { const x = q.find((o) => o.on); x.on = false; x.at = at }, getQueryParameter: (x, w) => (w === 2 ? at >= x.at + 2 : ((gl.last = x), x.ms * 1e6)), getParameter: () => gl.last.bad,
  }
  const heard = [], w = watchPictures({ getContext: () => gl }, (ms) => heard.push(ms), { of: 8, skip: 3 })
  for (; at < 200; at++) { cost = 5 + (at % 3); w.begin(); w.end() }
  say(heard.length > 3 && heard.every((ms) => ms >= 5 && ms <= 7), `the clock tells the middle of whole pictures (${heard.join(', ')}) and leaves broken readings out`)
  say(!never && q.filter((x) => !x.gone).length <= 1, 'one question at a time, and none is left behind')
  const none = watchPictures({ getContext: () => ({ getExtension: () => null }) }, () => heard.push(-1)); none.begin(); none.end()
  say(!none.works && !heard.includes(-1), 'without a clock it says so and stays silent')
}
console.log(wrong.length ? `${wrong.length} wrong` : 'The ladder keeps its 8 promises.')
process.exitCode = wrong.length ? 1 : 0
