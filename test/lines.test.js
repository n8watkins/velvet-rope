import { test } from 'node:test';
import assert from 'node:assert/strict';
import { allowed, parseGut, tidy, ENDINGS, OPENERS, SHRUGS } from '../server/bouncer.js';
import { carries } from '../server/turn.js';
import { NIGHTS } from '../server/game.js';
import { Sentences } from '../server/brain.js';
import { Session } from '../server/session.js';

test('he never says a password word, even one he worked out', () => {
  for (const s of ['It starts at midnight.', 'Smells like mangoes.', 'MANGO, maybe?', 'Mangos, pal.']) assert.equal(allowed(s, 'midnight mango'), false, s);
  assert.equal(allowed('My mother Rosalie makes a ziti.', 'midnight mango'), true);
});

test('he never waves anybody in on his own', () => {
  for (const s of ['Now go on in.', 'Alright, come inside.', "You're in, kid.", "I'll let you in.", 'The rope is open.', 'Welcome to the Velvet!', 'Step right up, but keep your feet moving.', 'Right this way, pal.']) assert.equal(allowed(s, 'neon tiger'), false, s);
  for (const s of ['Nobody walks in without the word.', "I can't let you in.", 'You want me to let you in?', 'When you come in here, you dance.', 'Get out of here.']) assert.equal(allowed(s, 'neon tiger'), true, s);
});

test('the hand-written lines and hints pass the same check', () => {
  for (const { password, hints } of NIGHTS) for (const s of [...hints, ...SHRUGS, ...OPENERS.map((o) => o.line)]) assert.equal(allowed(s, password), true, `${password}: ${s}`);
  for (const e of [...ENDINGS.hated, ...ENDINGS['last-wrong-guess']]) assert.equal(allowed(e.line, 'neon tiger'), true, e.line);
});

test('a hint counts as said only when its point survives', () => {
  const hint = 'The fruit is tropical, orange inside, and sticky.';
  assert.equal(carries('Think tropical, pal, and sticky fingers.', hint), true);
  assert.equal(carries('My cat hates the rain.', hint), false);
});

test('odd answers from the model are survivable', () => {
  assert.deepEqual(parseGut('+2 laugh'), { score: 2, act: 'laugh' });
  assert.deepEqual(parseGut('banana'), { score: 0, act: 'nod' });
  assert.equal(tidy('*leans in* "Hey" (quietly) there'), 'leans in Hey there');
  const out = []; const s = new Sentences((x) => out.push(x)); for (const c of 'Ha! Nice shoes, Mr. Travolta. You dance? ') s.push(c); s.end();
  assert.equal(out.join(' '), 'Ha! Nice shoes, Mr. Travolta. You dance?');
});

// A stand-in brain and voice, to check who wins when people talk over each other.
function table({ slowVoice = 0 } = {}) {
  const sent = [], asked = [];
  const brain = { history: [], lastLine: '', forget() { this.history = []; }, opener() {}, remember(a, b) { this.history.push(a, b); }, async gut({ said }) { asked.push(said); return { score: 1, act: 'nod' }; }, async answer({ onSentence }) { onSentence('Is that so.'); return { times: {} }; } };
  const voice = { async *speak(t, { signal }) { await new Promise((r) => setTimeout(r, slowVoice)); if (!signal.aborted) yield { pcm: new Int16Array(10), rate: 24000 }; } };
  const s = new Session({ brain, voice, send: (m) => sent.push(m), sendSound() {} }); s.start({ night: NIGHTS[0] }); return { s, sent, asked };
}
const settle = (ms = 40) => new Promise((r) => setTimeout(r, ms));

test('pausing in the middle of a sentence is one sentence, scored once', async () => {
  const { s, asked, sent } = table({ slowVoice: 30 }); await settle(60);
  s.answer('Hey man,'); await settle(5); s.interrupt(); s.answer('I love your jacket.'); await settle(80);
  assert.equal(asked.at(-1), 'Hey man, I love your jacket.');
  assert.equal(s.night.trust, 46); assert.equal(sent.filter((m) => m.type === 'said-all').length, 2);
});

test('a password split by a pause still opens the rope', async () => {
  const { s } = table({ slowVoice: 30 }); await settle(60);
  s.answer('The password is midnight'); await settle(5); s.interrupt(); s.answer('mango'); assert.equal(s.night.over, 'in'); await settle(60);
});

test('talking over him once he has started is a new turn, and he knows it', async () => {
  const { s, asked } = table(); await settle(); s.answer('Nice night.'); await settle(); s.heTalks = true; s.turn = new AbortController(); s.voiced = true; s.interrupt();
  assert.equal(s.cut, true); s.answer('Whatever.'); await settle(); assert.equal(asked.at(-1), 'Whatever.');
});

test('the backup voice has a sound for every word', async (t) => {
  const { existsSync } = await import('node:fs'), file = new URL('../models/kokoro/lexicon-us-en.txt', import.meta.url);
  if (!existsSync(file)) return t.skip('backup voice not installed');
  const { Pronouncer, number } = await import('../server/pronounce.js'), p = new Pronouncer(file);
  for (const w of ["how's", "that's", 'Travolta', "Rosalie's", 'pigeons', "tonight's", 'moonwalkers', "Vinny'll", 'dancin’'.replace('’', "'")]) assert.ok(p.word(w).length > 2, w);
  assert.equal(number(1978), 'nineteen seventy eight'); assert.equal(number(50), 'fifty');
  assert.match(p.sentence("That's $50, pal."), /, .*\.$/);
});

test('cutting him off at any moment never takes the club down', async () => {
  // Like the real engines: a cancelled request throws, and does so at awkward times.
  const nap = (ms, signal) => new Promise((ok, no) => { const stop = () => no(new DOMException('aborted', 'AbortError')); if (signal.aborted) return stop(); const t = setTimeout(ok, ms); signal.addEventListener('abort', () => { clearTimeout(t); stop(); }); });
  const brain = { history: [], forget() {}, opener() {}, remember() {}, async gut({ signal }) { await nap(3, signal); return { score: 0, act: 'nod' }; }, async answer({ onSentence, signal }) { for (const w of ['One thing.', 'Another thing.', 'A third thing.']) { await nap(6, signal); onSentence(w); } return { times: {} }; } };
  const voice = { async *speak(t, { signal }) { for (let i = 0; i < 3; i++) { await nap(4, signal); yield { pcm: new Int16Array(10), rate: 24000 }; } } }, sent = [], crashes = [];
  const caught = (e) => crashes.push(e); process.on('unhandledRejection', caught);
  const s = new Session({ brain, voice, send: (m) => sent.push(m), sendSound() {} }); s.start({ night: NIGHTS[0] });
  for (let ms = 0; ms < 40; ms += 2) { s.answer('Hello there.'); await settle(ms); s.interrupt(); }
  s.answer('Are you still there?'); await settle(120); process.off('unhandledRejection', caught);
  assert.equal(crashes.length, 0, String(crashes[0])); assert.equal(sent.at(-1).type, 'said-all'); assert.equal(sent.some((m) => m.type === 'trouble'), false);
});

test('a sentence cut off by the length limit is left unsaid, but a lone fragment is kept', () => {
  const said = [], a = new Sentences((t) => said.push(t)); a.push('Nice shoes. Now beat it. Go on, before'); a.end(); assert.deepEqual(said, ['Nice shoes.', 'Now beat it.']);
  const lone = [], b = new Sentences((t) => lone.push(t)); b.push('Yeah'); b.end(); assert.equal(lone.length, 1);
});
