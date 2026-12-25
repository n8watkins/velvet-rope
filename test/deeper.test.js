import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Deeper } from '../server/deeper.js';

// Counts how often the wave crosses zero, which gives the note.
const note = (pcm, rate) => { let n = 0; for (let i = 1; i < pcm.length; i++) if (pcm[i - 1] < 0 && pcm[i] >= 0) n++; return n / (pcm.length / rate); };
const run = (sizes) => { const rate = 24000, d = new Deeper({ rate, depth: 0.8, pace: 1.14 }), all = Int16Array.from({ length: rate * 2 }, (_, i) => 12000 * Math.sin(2 * Math.PI * 200 * i / rate)), out = []; let i = 0, k = 0; while (i < all.length) { const n = sizes[k++ % sizes.length]; out.push(...d.push(all.subarray(i, i + n))); i += n; } out.push(...d.end()); return { pcm: Int16Array.from(out), rate: d.outRate }; };

test('the voice drops by a fifth and takes only a little longer', () => {
  const { pcm, rate } = run([1920, 5760]);
  assert.ok(Math.abs(note(pcm, rate) - 160) < 3, `note ${note(pcm, rate)}`);
  assert.ok(Math.abs(pcm.length / rate - 2 / 0.8 / 1.14) < 0.08, `length ${pcm.length / rate}`);
});
test('no clicks or dips at the joins, whatever size the pieces arrive in', () => {
  const a = run([1920, 5760]), b = run([1, 777, 24000]); assert.deepEqual(a.pcm.slice(0, 40000), b.pcm.slice(0, 40000));
  let jump = 0; const end = a.pcm.length - 1200; assert.ok(end > 40000); for (let i = 1; i < end; i++) jump = Math.max(jump, Math.abs(a.pcm[i] - a.pcm[i - 1])); assert.ok(jump < 900, `jump ${jump}`);
  for (let i = 2000; i < end - 480; i += 480) { let peak = 0; for (let k = 0; k < 480; k++) peak = Math.max(peak, Math.abs(a.pcm[i + k])); assert.ok(peak > 10500, `peak ${peak} at ${i}`); }
});
