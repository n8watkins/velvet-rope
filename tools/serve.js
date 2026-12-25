// Serves the web folder and three.js. Used by the game and by the look tests.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url)), web = join(root, 'web'), three = join(root, 'node_modules', 'three');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.ttf': 'font/ttf', '.txt': 'text/plain; charset=utf-8', '.wav': 'audio/wav', '.svg': 'image/svg+xml', '.png': 'image/png' };
export async function serveFile(req, res) {
  let path = decodeURIComponent(new URL(req.url, 'http://x').pathname); if (path.endsWith('/')) path += 'index.html';
  const [base, rest] = path.startsWith('/lib/three/') ? [three, path.slice(11)] : [web, path], file = normalize(join(base, rest));
  if (!file.startsWith(base + sep)) { res.writeHead(403).end(); return; }
  try { const data = await readFile(file); res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-cache' }).end(data); } catch { res.writeHead(404).end('Not found'); }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) { const port = Number(process.argv[2] ?? 8090); createServer(serveFile).listen(port, '127.0.0.1', () => console.log(`http://127.0.0.1:${port}/`)); }
