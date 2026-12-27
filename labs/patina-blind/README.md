# Blind test: scans against Patina

Which metal looks better on the [AnyMechs](https://github.com/karmiphuc/AnyMechs) machines: the photo scans they
have, or the same metals drawn by [Patina](https://github.com/Kim2091/patina-toolset)? You decide, without
knowing which is which, on mechs the recipes were never tried on. It also times Patina on your graphics card.

For a **Windows or Linux PC with a graphics card**. Not for a Mac: Patina needs Vulkan.

## Start it

You need [Node](https://nodejs.org) 22.13 or newer, git, [uv](https://docs.astral.sh/uv/), and Chrome or Edge.
In this folder:

```sh
node run.mjs
```

The first time it gets Patina and AnyMechs (fixed versions) into `work/`. Then it renders the metals,
photographs four mechs and opens a page with 22 pairs of pictures. Vote with the mouse or the arrow keys:
left, right, or cannot tell. The answers are shown after the last vote and saved in
`work/runs/<time>/RESULT-you.md`. Close other heavy programs while it runs, or the times are wrong.

Or tell Claude Code on that PC:

> In webgamedev-bootstrap, read labs/patina-blind/README.md and run the test. Tell me when the page is open. Do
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

`node --test run.test.mjs` checks the counting. Tried from start to end on Linux only; Windows was not at hand.
