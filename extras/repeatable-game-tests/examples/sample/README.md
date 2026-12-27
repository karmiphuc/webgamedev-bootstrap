# Ferry

A tiny game for trying `repeatable-game-tests`: boats carry people over a river, and you steer one of them. No packages.

It shows the four things the check needs: a seed (`?seed=`), rules that run without a browser (`src/rules.js`), a step function (`step(dt)`), and one variable the page keeps the game in (`window.game`). [tools/proof/game.mjs](tools/proof/game.mjs) tells the check about them.

To try the check on it: copy this folder somewhere, copy `proof/` over its `tools/proof` (keep `game.mjs`), put `.cache/` into a `.gitignore`, make a first commit, and run `node tools/proof/run.mjs --base HEAD --full` and `node tools/proof/plant.mjs`. Name a `playwright-core/index.mjs` in the environment variable `PLAYWRIGHT_CORE`.
