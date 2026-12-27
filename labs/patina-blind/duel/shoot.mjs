// node shoot.mjs JOB.json, started in the AnyMechs checkout. Job: { side, url, views, out } or { ask: [views], ... } to learn which views meet the object.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const job = JSON.parse(readFileSync(process.argv[2], "utf8"));
const { withPage } = await import(pathToFileURL(resolve("tools/browser.mjs")).href);
await withPage("duel/stage.html", async (page) => {
  await page.waitForFunction(() => window.ready, null, { timeout: 180000 });
  const facts = await page.evaluate((j) => window.load(j), { side: job.side, url: job.url });
  if (job.ask) facts.met = await page.evaluate((views) => views.map((v) => !!window.meet(v)), job.ask);
  if (job.views) {
    mkdirSync(job.out, { recursive: true });
    for (const [i, v] of job.views.entries()) {
      const data = await page.evaluate((v) => window.shoot(v), v);
      writeFileSync(join(job.out, `${String(i + 1).padStart(2, "0")}.png`), Buffer.from(data.split(",")[1], "base64"));
    }
  }
  console.log("FACTS " + JSON.stringify(facts));
});
