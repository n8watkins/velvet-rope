// How fast is Sal on this computer? Plays five recorded lines to him at normal speed,
// exactly as the microphone would, and times his answers. Writes speed-report.txt.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { cpus, totalmem } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { Brain } from '../server/brain.js';
import { Session } from '../server/session.js';
import { Ears } from '../server/ears.js';
import { openClub } from '../server/open.js';
import { ROOT, settings, stopEngines } from '../server/engines.js';

const lines = [], say = (s = '') => { console.log(s); lines.push(s); }, dir = join(ROOT, 'tools', 'test-lines');
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), median = (l) => l.toSorted((a, b) => a - b)[l.length >> 1];
let card = 'not detected'; try { card = execFileSync('powershell', ['-NoProfile', '-Command', '(Get-CimInstance Win32_VideoController).Name -join ", "'], { encoding: 'utf8' }).trim(); } catch { /* not Windows */ }
say(`The Velvet, speed test, ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC`); say(`Processor: ${cpus()[0].model}, ${cpus().length} threads, ${Math.round(totalmem() / 2 ** 30)} GB memory`); say(`Graphics: ${card}`);
const brain = new Brain({ url: process.env.BRAIN_URL ?? 'http://127.0.0.1:8081' });

async function round(want) {
  const t0 = performance.now(), { hearing, voice } = await openClub({ brain, want, log: say });
  say(); say(`Voice: ${voice.name === 'qwen' ? `Qwen, on the ${settings().voiceBackend === 'cpu' ? 'processor' : 'graphics card'}` : 'backup, on the processor'} (loaded in ${((performance.now() - t0) / 1000).toFixed(1)} s)`);
  let done, sound = 0, firstAt = 0; const rows = [];
  const s = new Session({ ears: (on) => new Ears(hearing, on), brain, voice, sendSound: (pcm, rate) => { firstAt ||= performance.now(); sound += pcm.length / rate; }, send: (m) => { if (m.type === 'you-said') now.heard = m.text; else if (m.type === 'line') now.said = `${now.said ?? ''} ${m.text}`.trim(); else if (m.type === 'times') now.times = m; else if (m.type === 'trouble') say(`  Trouble: ${m.message}`); else if (m.type === 'said-all') done?.(); } });
  let now = {}; const spoken = () => Promise.race([new Promise((r) => { done = r; }), wait(45000)]);
  let p = spoken(); s.start(); await p; s.finishedTalking();
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.wav')).sort()) {
    // This measures speed, so his mood must not end the night halfway through.
    if (s.night) { s.night.trust = 40; s.night.over = null; }
    now = {}; sound = firstAt = 0; const wav = readFileSync(join(dir, f)).subarray(44), quiet = Buffer.alloc(1024); p = spoken(); let over = false; p.then(() => { over = true; });
    for (let i = 0, t = performance.now(); !over; i++, t += 32) { s.sound(i * 1024 < wav.length ? Buffer.from(wav.subarray(i * 1024, (i + 1) * 1024)) : quiet); await wait(Math.max(0, t + 32 - performance.now())); }
    await p; const made = (performance.now() - firstAt) / 1000; s.finishedTalking();
    if (!now.times) { say(`  ${f}: no answer`); continue; }
    rows.push({ ...now.times, keepsUp: sound / made }); say(`  You: ${now.heard}`); say(`  Sal: ${now.said}`); say(`       he reacts after ${now.times.feeling} ms, speaks after ${now.times.voice} ms`);
  }
  s.aside = null; s.end(); if (!rows.length) return null;
  const r = { voice: voice.name, reacts: median(rows.map((x) => x.feeling)), speaks: median(rows.map((x) => x.voice)), slowest: Math.max(...rows.map((x) => x.voice)) };
  say(`  Typical: he reacts ${r.reacts} ms after you stop talking and speaks after ${r.speaks} ms (slowest ${r.slowest} ms). 500 ms of that is waiting to be sure you finished.`); return r;
}
try {
  const a = await round('qwen'), b = a?.voice === 'qwen' ? await round('kokoro') : a;
  say(); if (a && b) { const best = a.speaks <= 1800 || a.speaks <= b.speaks ? a : b; say(best.speaks <= 1500 ? 'Verdict: fast enough to feel like a conversation.' : best.speaks <= 2500 ? 'Verdict: playable, with a noticeable pause.' : 'Verdict: too slow. A smaller brain or voice would help.'); if (a !== b) say(`Suggested voice: ${best.voice === 'qwen' ? 'Qwen' : 'backup'}.`); }
} catch (e) { say(`It stopped: ${e.message}`); }
writeFileSync(join(ROOT, 'speed-report.txt'), `${lines.join('\r\n')}\r\n`); console.log('\nSaved in speed-report.txt'); stopEngines(); process.exit(0);
