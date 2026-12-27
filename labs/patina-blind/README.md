# Blind tests: AnyMechs against Patina

Two tests for the owner's PC. In both you choose between pictures without knowing which tool made which.

| | What it answers | How |
| --- | --- | --- |
| **1. The duel** (`duel.mjs`) | Which tool makes the better **new object**? | Two agents build the same new object from one brief, one with [AnyMechs](https://github.com/karmiphuc/AnyMechs), one with [Patina](https://github.com/Kim2091/patina-toolset). About 11 pairs to vote on |
| **2. The metals** (`run.mjs`) | Can Patina's metals stand in for the **scans** AnyMechs uses, and how fast is Patina on your graphics card? | No agents needed. 22 pairs to vote on |

For a **Windows or Linux PC with a graphics card**. Not for a Mac: Patina needs Vulkan. You need
[Node](https://nodejs.org) 22.13 or newer, git, [uv](https://docs.astral.sh/uv/), and Chrome or Edge. The first
start gets Patina and AnyMechs (fixed versions) into `work/`; delete that folder to start afresh.

# 1. The duel: a new object

Tell Claude Code on that PC, in this folder:

> Read README.md, part 1, and run a duel. Do not show or describe either object to me before I have voted.

Claude then does this:

1. `node duel.mjs new` draws an object by lot that neither side has built: a cargo mule robot, a loader
   exosuit, a scout walker ... (`duel/objects.json`; add your own there). It makes a folder with a brief for each side.
2. Start **two fresh agents, one after the other**, same model, each with nothing but the text of its own `PROMPT.md`.
   They must not see this README or each other's folder. Each has at most 10 looks at its object.
3. Write down what each needed in `work/duels/RUN/cost.json`:
   `{"anymechs":{"minutes":14,"tokens":279000},"patina":{"minutes":0,"tokens":0}}`
4. `node duel.mjs judge RUN` photographs both and opens the page. **You vote.** The last question decides: which one
   would you put in your game?

In the trial run (a welding robot, without a graphics card) AnyMechs' side took 14 minutes and 279,000 tokens,
Patina's 55 minutes and 312,000 tokens. Most of Patina's time was baking the worn textures on the processor, 5 to 6
minutes a look; how long that takes on a graphics card is one of the things to find out.

`node duel.mjs score` counts all duels. One object is one opinion; it takes at least six duels, all won by the
same side, before luck is unlikely.

What makes it fair
- One brief, one limit on looks and triangles, the same studio, light, height and cameras for both.
- The close-ups are drawn by lot after both are finished, at the same relative places on both. Neither builder knows them.
- Left and right change from pair to pair. The page gets the names only after your last vote.

What does not
- The studio and its light come from AnyMechs, and AnyMechs' paint is a shader that only lives there. Patina's
  object is an ordinary glTF file that any game can load. The pictures do not show that difference; think of it when you decide.
- A tool is judged together with the agent that uses it.

# 2. The metals: scans against Patina

Which metal looks better on the AnyMechs machines: the photo scans they have, or the same metals drawn by Patina?
You decide on mechs the recipes were never tried on. It also times Patina on your graphics card.

## Start it

In this folder:

```sh
node run.mjs
```

It renders the metals, photographs four mechs and opens a page with 22 pairs of pictures. Vote with the mouse or the arrow keys:
left, right, or cannot tell. The answers are shown after the last vote and saved in
`work/runs/<time>/RESULT-you.md`. Close other heavy programs while it runs, or the times are wrong.

Or tell Claude Code on that PC:

> In webgamedev-bootstrap, read labs/patina-blind/README.md, part 2, and run it. Tell me when the page is open. Do
> not open key.json and do not tell me anything about the pictures before I have voted. Afterwards explain the
> result and the speed on my graphics card.

| | |
| --- | --- |
| `--vote RUN` | go on voting later (RUN is the name of the folder in `work/runs/`) |
| `--mechs 6` | more mechs, more certainty: five pairs each |
| `--device NAME` | part of a card's name, when the PC has two. The default, `gpu`, stops when there is none |
| `--seed N` | the same mechs and pairs again |

## Let an agent judge too

Use a **fresh** agent that has not seen this folder, and give it only this:

> Open only the pictures in work/runs/RUN/trials, nothing else. Each shows the same place on a mech twice, LEFT
> and RIGHT, with different metal textures. For each say which looks more real and richer: L, R, or T when you
> cannot tell. Write {"1":"L","2":"T",...} to work/runs/RUN/votes-agent.json.

```sh
node run.mjs --count RUN work/runs/RUN/votes-agent.json
```

## How it is kept fair

These rules were fixed before the first vote:

- **Held out:** Rampart (the recipes were made on it) and Marshal (judged before) are never used. The others are drawn by lot.
- **Blind:** left and right are mixed and balanced. The page never gets the answers before the last vote.
- **No picked places:** the close-ups are where the scans differ most from plain colour. Patina's picture has no say in it.
- **Checks on the judge:** four pairs are scans against plain colour. Who does not clearly prefer the scans there
  sees too little for a verdict. Two pairs show the same picture twice.
- **Verdict:** a side wins only when its lead is unlikely to be luck (sign test over all scan-Patina pairs, p below
  0.05). "Cannot tell" counts for neither. Everything else is "no difference shown", which is a result too.

It says something about these two metals in this viewer, where a shader does most of the work. It says nothing
about walls, floors or other games.

## Known before (without a graphics card)

Two AI judges, December 2026, on Rampart and Marshal: whole mechs could not be told apart, not even with plain
colour. In 12 close-ups the scans were slightly better 6 times and level 6 times. On 4 processor cores the blue
metal took 47 s at 2048 and the rusty one 9 s at 1024.

`node --test run.test.mjs` checks the counting of both tests. Both were run from start to end on Linux. On a Windows
machine without a graphics card the duel's set-up, studio, judging and voting page were run too, with a stand-in for
Patina's object. Rendering with Patina on Windows, and on a graphics card, is still to be seen.
