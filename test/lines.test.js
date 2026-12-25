import { test } from 'node:test';
import assert from 'node:assert/strict';
import { allowed, parseGut, tidy, carries, calls, noteFor } from '../server/lines.js';
import { PEOPLE, EVERYONE, OTHERS, ENDINGS } from '../server/people.js';
import { takeTurn, whoButtsIn } from '../server/turn.js';
import { Night, NIGHTS } from '../server/game.js';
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

test('everyday words are only blocked when they are half the password and sound like a clue', () => {
  assert.equal(allowed('I love disco, pal.', 'disco pineapple'), true); assert.equal(allowed('The first word is disco.', 'disco pineapple'), false); assert.equal(allowed('Nothing beats a pineapple.', 'disco pineapple'), false);
});

test('the hand-written lines and hints pass the same check', () => {
  const written = Object.values(PEOPLE).flatMap((p) => [...p.shrugs, ...[...p.openers, ...p.again].map((o) => o.line)]);
  for (const { password, hints, lies } of NIGHTS) for (const s of [...hints, ...lies, ...written]) assert.equal(allowed(s, password), true, `${password}: ${s}`);
  for (const e of [...ENDINGS.hated, ...ENDINGS['last-wrong-guess']]) assert.equal(allowed(e.line, 'neon tiger'), true, e.line);
});

test('a hint counts as said only when its point survives', () => {
  const hint = { text: 'The fruit is tropical, orange inside, and sticky.' };
  assert.equal(carries('Think tropical, pal, and sticky fingers.', hint), true);
  assert.equal(carries('My cat hates the rain.', hint), false);
  const day = { text: 'The first word is a day of the week.' };
  assert.equal(carries("It's Tuesday. But don't get it wrong.", day), false, 'Tuesday is not the clue');
  assert.equal(carries('I heard it was some day of the week.', day), false, 'which word?');
  assert.equal(carries('The first word, boss, is a day of the week.', day), true);
  assert.equal(carries('Two words, champ, and the second one is a fruit.', { text: 'It is two words, and the second one is a fruit.' }), true);
  assert.equal(carries('Watch out for that one in the suit.', { text: 'It is Frankie.', must: /Frankie/i }), false);
});

test('odd answers from the model are survivable', () => {
  assert.deepEqual(parseGut('+2 laugh'), { score: 2, act: 'laugh' });
  assert.deepEqual(parseGut('banana'), { score: 0, act: 'nod' });
  assert.equal(tidy('*leans in* "Hey" (quietly) there'), 'leans in Hey there');
  const out = []; const s = new Sentences((x) => out.push(x)); for (const c of 'Ha! Nice shoes, Mr. Travolta. You dance? ') s.push(c); s.end();
  assert.equal(out.join(' '), 'Ha! Nice shoes, Mr. Travolta. You dance?');
});

// A stand-in brain and voice, to check who wins when people talk over each other.
function table({ slowVoice = 0, random = () => 0.99, liar = 'otis' } = {}) {
  const sent = [], asked = [], by = [];
  const brain = { mind: [], lastLine: () => '', forget() { this.mind = []; }, save() { return [...this.mind]; }, restore(m) { this.mind = [...m]; }, opener() {}, remember(a, b) { this.mind.push(a, b); }, async gut({ said, who }) { asked.push(said); by.push(who); return { score: 1, act: 'nod' }; }, async remark() { return 'Oh, please.'; }, async answer({ onSentence }) { onSentence('Is that so.'); return { times: {} }; } };
  const voice = { async *speak(t, { signal }) { await new Promise((r) => setTimeout(r, slowVoice)); if (!signal.aborted) yield { pcm: new Int16Array(10), rate: 24000 }; } };
  const s = new Session({ brain, voice, send: (m) => sent.push(m), sendSound() {}, random }); s.start({ night: NIGHTS[0], liar, order: [0, 1, 2] }); return { s, sent, asked, by };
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

test('talking over somebody stops them even when the whole line was already sent', async () => {
  const { s, sent } = table(); await settle(); assert.equal(s.turn, null); assert.equal(s.heTalks, true, 'still playing in the browser');
  s.interrupt(); assert.equal(sent.at(-1).type, 'hush'); assert.equal(s.cut, true); s.interrupt(); assert.equal(sent.filter((m) => m.type === 'hush').length, 1);
});

test('saying a name turns you to that person, talking about them does not', () => {
  for (const [t, who] of [['Hey Roxy!', 'roxy'], ['Roxy, nice skates.', 'roxy'], ['Excuse me, waitress?', 'roxy'], ["What's up, Otis?", 'otis'], ['Hey D.J., great song.', 'otis'], ['Hey, you in the white suit!', null], ['Yo Frankie come here.', 'frankie'], ['Okay Roxanne, spill it.', 'roxy'],
    ['Roxy told me it is a fruit.', null], ['Is Frankie lying?', null], ["I don't trust Otis.", null], ['Frankie says hi.', null], ['Roxy and Otis both like me.', null], ['I love this song.', null], ['Hey Sal.', null]]) assert.equal(calls(t, 'sal'), who, t);
  assert.equal(calls('Sal, the password is neon tiger.', 'roxy'), 'sal');
});

test('walking over: they greet you, and then they are the one who answers', async () => {
  const { s, sent, by, asked } = table(); await settle(); s.face('roxy'); await settle();
  assert.equal(sent.filter((m) => m.type === 'line').at(-1).who, 'roxy'); s.answer('How are the skates?'); await settle(); assert.equal(by.at(-1), 'roxy');
  s.answer('Hey Otis, what is this song?'); await settle(); assert.equal(by.at(-1), 'otis'); assert.equal(asked.at(-1), 'Hey Otis, what is this song?'); assert.equal(sent.filter((m) => m.type === 'face').at(-1).who, 'otis');
  s.answer('Hey Frankie!'); await settle(); assert.equal(by.at(-1), 'otis', 'just a name: he greets you first'); assert.equal(sent.filter((m) => m.type === 'line').at(-1).who, 'frankie');
  s.face('nobody'); assert.equal(s.who, 'frankie');
});

test('somebody nearby may butt in, but not if you are already talking', async () => {
  const { s, sent } = table({ random: () => 0 }), asides = () => sent.filter((m) => m.type === 'aside').length; await settle(); s.finishedTalking();
  for (let i = 0; i < 2; i++) { s.answer('Nice night.'); await settle(); s.finishedTalking(); await settle(); } assert.equal(asides(), 0, 'they let you settle in first');
  s.night.trust = 30; // too low for a hint, which would keep everybody quiet
  s.answer('Nice night.'); await settle(); s.finishedTalking(); await settle(); assert.equal(asides(), 1); assert.equal(sent.filter((m) => m.type === 'line').at(-1).text, 'Oh, please.'); assert.equal(s.who, 'sal');
  for (let i = 0; i < 3; i++) { s.finishedTalking(); s.night.trust = 30; s.answer('Nice night.'); await settle(); } assert.ok(s.aside); s.answer('Anyway.'); s.finishedTalking(); await settle(); assert.equal(asides(), 1);
  assert.equal(whoButtsIn({ night: s.night, who: 'sal', result: { line: 'x', hint: {}, verdict: { kind: 'talk' } }, quietFor: 9, random: () => 0 }), null, 'never on top of a clue');
});

test('the liar gives himself away with his hands, and the screen is told nothing else', async () => {
  const mind = (line) => ({ lastLine: () => '', remember() {}, async gut() { return { score: 3, act: 'laugh' }; }, async answer({ onSentence }) { onSentence(line); return { times: {} }; } });
  for (const [who, act] of [['roxy', 'lean_in'], ['otis', 'fidget']]) {
    const night = new Night({ night: NIGHTS[0], liar: 'otis', order: [0, 1, 2] }), seen = []; const r = await takeTurn({ night, who, said: 'I love your work.', brain: mind('Sure.'), on: { feeling: (f) => seen.push(f), hint: (h) => seen.push(h) } });
    assert.equal(seen[0].act, act); assert.equal(r.line.endsWith(who === 'roxy' ? NIGHTS[0].hints[0] : NIGHTS[0].lies[1]), true, 'a dropped clue is said anyway'); assert.ok(!JSON.stringify(seen).includes('lie'));
  }
});

test('nobody is ever told the password or who the liar is by accident', () => {
  for (const who of EVERYONE) { const night = new Night({ night: NIGHTS[0], liar: 'otis' }), n = noteFor({ who, verdict: { kind: 'talk' }, night, feeling: { score: 1 } }); assert.ok(!/midnight|mango|lying|liar/i.test(n), n); }
  for (const p of Object.values(PEOPLE)) for (const { password } of NIGHTS) assert.ok(!p.persona.toLowerCase().includes(password)); assert.equal(OTHERS.length, 3);
});

test('the backup voice has a sound for every word', async (t) => {
  const { existsSync } = await import('node:fs'), file = new URL('../models/kokoro/lexicon-us-en.txt', import.meta.url);
  if (!existsSync(file)) return t.skip('backup voice not installed');
  const { Pronouncer, number } = await import('../server/pronounce.js'), p = new Pronouncer(file);
  for (const w of ["how's", "that's", 'Travolta', "Rosalie's", 'pigeons', "tonight's", 'moonwalkers', "Vinny'll", 'dancin’'.replace('’', "'"), 'Roxy', 'Otis', 'Frankie', 'Concetta', 'Delilah', 'deejay', 'Coney']) assert.ok(p.word(w).length > 2, w);
  assert.equal(number(1978), 'nineteen seventy eight'); assert.equal(number(50), 'fifty');
  assert.match(p.sentence("That's $50, pal."), /, .*\.$/);
});

test('cutting him off at any moment never takes the club down', async () => {
  // Like the real engines: a cancelled request throws, and does so at awkward times.
  const nap = (ms, signal) => new Promise((ok, no) => { const stop = () => no(new DOMException('aborted', 'AbortError')); if (signal.aborted) return stop(); const t = setTimeout(ok, ms); signal.addEventListener('abort', () => { clearTimeout(t); stop(); }); });
  const brain = { lastLine() {}, forget() {}, save() {}, restore() {}, opener() {}, remember() {}, async gut({ signal }) { await nap(3, signal); return { score: 0, act: 'nod' }; }, async answer({ onSentence, signal }) { for (const w of ['One thing.', 'Another thing.', 'A third thing.']) { await nap(6, signal); onSentence(w); } return { times: {} }; } };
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
