// Measures in a real browser what a folder of sounds costs in memory, what packing to 16 bits saves, loses and takes.
//   node audit.mjs FOLDER [--rate 48000] [--hot 20] [--json]
// Needs Node 18+ and Playwright (playwright, playwright-core or @playwright/test) in the project or globally. PLAYWRIGHT_CHROMIUM_PATH=/path uses a browser that is there already.
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const args = process.argv.slice(2),
  flag = (n, d) => (args.includes('--' + n) ? +args[args.indexOf('--' + n) + 1] : d),
  rate = flag('rate', 48000),
  hot = flag('hot', 20) * 1e6;
if (args.includes('--help')) {
  console.log('node audit.mjs FOLDER [--rate 48000] [--hot 20] [--json]\nWhat the sounds of a folder take in memory once decoded, and what packing them to 16 bits saves, loses and takes.');
  process.exit(0);
}
if (!args[0] || args[0].startsWith('--') || !existsSync(args[0])) {
  console.error('usage: node audit.mjs FOLDER [--rate 48000] [--hot 20] [--json]');
  process.exit(2);
}
const root = resolve(args[0]),
  SOUND = /\.(ogg|oga|opus|mp3|wav|flac|m4a|aac|webm)$/i,
  walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (e.name === 'node_modules' ? [] : walk(join(d, e.name))) : SOUND.test(e.name) ? [join(d, e.name)] : [])),
  files = walk(root).map((f) => relative(root, f).split('\\').join('/'));
if (!files.length) {
  console.error('no sounds in ' + root);
  process.exit(2);
}

function playwright() {
  const from = [process.cwd() + '/', root + '/'];
  try {
    from.push(execSync('npm root -g', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() + '/');
  } catch {}
  for (const f of from)
    for (const m of ['playwright', 'playwright-core', '@playwright/test'])
      try {
        const q = createRequire(pathToFileURL(f + 'x.js'));
        return q(m);
      } catch {}
  console.error('Playwright not found: npm i -D playwright-core, and PLAYWRIGHT_CHROMIUM_PATH=/path/to/chrome or: npx playwright install chromium');
  process.exit(2);
}
const { chromium } = playwright(),
  lib = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'compact-audio.js'),
  server = createServer((q, r) => {
    const path = decodeURIComponent(q.url);
    if (path === '/') return r.writeHead(200, { 'content-type': 'text/html' }).end('<!doctype html><title>audit</title>');
    if (path === '/lib.js') return r.writeHead(200, { 'content-type': 'text/javascript' }).end(readFileSync(lib));
    const i = +path.slice(3);
    if (path.startsWith('/s/') && files[i]) return r.writeHead(200, { 'content-type': 'application/octet-stream' }).end(readFileSync(join(root, files[i])));
    r.writeHead(404).end();
  });
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const guess = '/opt/pw-browsers/chromium',
  browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH ?? (existsSync(guess) ? guess : undefined), args: process.platform === 'linux' ? ['--no-sandbox'] : [] });
try {
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  const res = await page.evaluate(
    async ({ n, rate, hot }) => {
      const { CompactAudio, pack, unpack } = await import('/lib.js'),
        ctx = new OfflineAudioContext(1, 1, rate),
        bank = new CompactAudio({ hotBytes: hot }),
        rows = [];
      for (let i = 0; i < n; i++) {
        let b;
        try {
          b = await ctx.decodeAudioData(await (await fetch('/s/' + i)).arrayBuffer());
        } catch (e) {
          rows.push({ i, failed: String(e.message ?? e) });
          continue;
        }
        // the loss: rounding against the sound itself (dB), null for silence
        const back = unpack(pack(b));
        let err = 0,
          sum = 0,
          twin = b.numberOfChannels === 2;
        for (let c = 0; c < b.numberOfChannels; c++) {
          const x = b.getChannelData(c),
            y = back.getChannelData(c);
          for (let j = 0; j < x.length; j++) {
            err += (x[j] - y[j]) ** 2;
            sum += x[j] ** 2;
          }
        }
        if (twin) {
          const l = b.getChannelData(0),
            r = b.getChannelData(1);
          for (let j = 0; j < l.length && twin; j++) twin = Math.abs(l[j] - r[j]) < 1e-4;
        }
        bank.put(i, b);
        rows.push({ i, bytes: b.length * b.numberOfChannels * 4, secs: b.duration, channels: b.numberOfChannels, twin, loss: sum > 0 && err > 0 ? 10 * Math.log10(err / sum) : null });
      }
      // the time: best of three, cold each time, so that one pause of the browser does not count for the sound
      for (const r of rows) {
        if (r.failed) continue;
        const p = bank.packs.get(r.i);
        r.ms = Infinity;
        for (let k = 0; k < 3; k++) {
          const t = performance.now();
          unpack(p);
          r.ms = Math.min(r.ms, performance.now() - t);
        }
      }
      return { rows, packed: bank.packedBytes };
    },
    { n: files.length, rate, hot },
  );
  const ok = res.rows.filter((r) => !r.failed),
    mb = (v) => +(v / 1e6).toFixed(1),
    name = (r) => files[r.i],
    by = (k) => [...ok].sort((a, b) => b[k] - a[k]),
    ms = by('ms').map((r) => r.ms),
    lossy = ok.filter((r) => r.loss !== null).sort((a, b) => b.loss - a.loss),
    now = ok.reduce((a, r) => a + r.bytes, 0),
    out = {
      sounds: ok.length,
      onDiskMB: mb(files.reduce((a, f) => a + statSync(join(root, f)).size, 0)),
      decodedMB: mb(now),
      packedMB: mb(res.packed),
      packedPlusHotMB: mb(Math.min(now + res.packed, res.packed + hot)),
      worstLossDB: lossy.slice(0, 3).map((r) => `${name(r)} ${r.loss.toFixed(0)}`),
      unpackMs: { median: +(ms[ms.length >> 1] ?? 0).toFixed(2), p95: +(ms[Math.floor(ms.length * 0.05)] ?? 0).toFixed(2), slowest: by('ms').slice(0, 5).map((r) => `${name(r)} ${r.ms.toFixed(1)}`) },
      largestMB: by('bytes').slice(0, 8).map((r) => `${name(r)} ${mb(r.bytes)} (${r.secs.toFixed(1)} s)`),
      stereoButSameOnBothSides: ok.filter((r) => r.twin).map(name),
      failed: res.rows.filter((r) => r.failed).map((r) => `${name(r)}: ${r.failed}`),
    };
  console.log(args.includes('--json') ? JSON.stringify(out) : out);
} finally {
  await browser.close();
  server.close();
}
