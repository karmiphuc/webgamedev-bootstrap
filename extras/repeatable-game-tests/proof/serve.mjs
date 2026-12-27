// Two ways to serve one version of the game. game.mjs picks one:  open: (root, cache) => vite(root, cache)  or  folder(root)
import { createServer as http } from 'node:http'
import { createReadStream, statSync } from 'node:fs'
import { extname, join, resolve, sep } from 'node:path'

// fs.strict is off because the packages of an old version may be linked from another folder. While it runs, programs on this computer could read any file through it:
// it listens on 127.0.0.1 only, on a random port, and is closed after the pictures.
export async function vite(root, cache, more = {}) {
  const { createServer } = await import('vite')
  const server = await createServer({ configFile: false, logLevel: 'error', ...more, root: resolve(root), cacheDir: cache,
    server: { host: '127.0.0.1', port: 0, watch: null, hmr: false, fs: { strict: false } } })
  await server.listen()
  return { url: server.resolvedUrls.local[0], close: () => server.close() }
}
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp' }
export async function folder(root) {
  const top = resolve(root)
  const server = http((q, a) => {
    let file = resolve(top, '.' + decodeURIComponent(new URL(q.url, 'http://x').pathname))
    try {
      if (file !== top && !file.startsWith(top + sep)) throw 0
      if (statSync(file).isDirectory()) file = join(file, 'index.html')
      a.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'content-length': statSync(file).size })
      createReadStream(file).pipe(a)
    } catch { a.writeHead(404).end() }
  })
  await new Promise(r => server.listen(0, '127.0.0.1', r))
  return { url: `http://127.0.0.1:${server.address().port}/`, close: () => { server.closeAllConnections(); return new Promise(r => server.close(r)) } }
}
