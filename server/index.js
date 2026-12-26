// The Velvet, running on this computer. Open http://localhost:1983
import { createServer } from 'node:http';
import { WebSocketServer } from 'ws';
import { spawn } from 'node:child_process';
import { serveFile } from '../tools/serve.js';
import { Brain } from './brain.js';
import { Session } from './session.js';
import { Ears } from './ears.js';
import { NIGHTS } from './game.js';
import { openClub } from './open.js';

const PORT = Number(process.env.PORT ?? 1983), log = (s) => console.log(s);
const status = { step: 'Unlocking the doors', ready: false, voice: null, trouble: null };
const brain = new Brain({ url: process.env.BRAIN_URL ?? 'http://127.0.0.1:8081' }); let hearing, voice;

const http = createServer((req, res) => {
  if (req.url === '/status') return res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(status));
  serveFile(req, res);
});
// Only pages from this computer may talk to them: any website could otherwise reach localhost.
const local = (origin) => { try { return ['localhost', '127.0.0.1'].includes(new URL(origin).hostname) && new URL(origin).port === String(PORT); } catch { return false; } };
const sockets = new WebSocketServer({ server: http, path: '/rope', maxPayload: 1 << 16, verifyClient: ({ origin }) => local(origin) });
let current = null;
sockets.on('connection', (ws) => {
  if (!status.ready) return ws.close(1013, 'not ready');
  current?.close(4000, 'opened somewhere else'); current = ws; // one rope, one player
  const send = (m) => { if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(m)); };
  const sendSound = (pcm, rate) => { if (ws.readyState !== ws.OPEN) return; const b = Buffer.alloc(4 + pcm.byteLength); b.writeUInt32LE(rate, 0); Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength).copy(b, 4); ws.send(b); };
  const s = new Session({ ears: (on) => new Ears(hearing, on), brain, voice, send, sendSound, log });
  ws.on('message', (data, binary) => {
    if (binary) return s.sound(data);
    let m; try { m = JSON.parse(data); } catch { return; }
    if (m.type === 'start') s.start({ night: process.env.NIGHT ? NIGHTS[Number(process.env.NIGHT)] : undefined, liar: process.env.LIAR });
    else if (m.type === 'say' && typeof m.text === 'string') { s.interrupt(); s.answer(m.text.slice(0, 300)); }
    else if (m.type === 'face' && typeof m.who === 'string') s.face(m.who);
    else if (m.type === 'heard-all') s.finishedTalking();
  });
  ws.on('close', () => { s.end(); if (current === ws) current = null; });
});

http.on('error', (e) => { console.error(e.code === 'EADDRINUSE' ? `The Velvet is already open at http://localhost:${PORT}` : e.message); process.exit(1); });
http.listen(PORT, '127.0.0.1', async () => {
  const url = `http://localhost:${PORT}`; log(`The Velvet: ${url}`);
  if (process.argv.includes('--open') && process.platform === 'win32') spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore' }).unref();
  try {
    ({ hearing, voice } = await openClub({ brain, log, step: (t) => { status.step = t; } }));
    Object.assign(status, { ready: true, voice: voice.name, step: 'Open' }); log(`Open. Voice: ${voice.name}`);
  } catch (e) { status.trouble = e.message; console.error(e.message); }
});
