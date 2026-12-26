// Claude's version of the brain, with a stand-in that types out a fixed answer.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ClaudeBrain, earns } from '../server/claude.js';
import { Night, NIGHTS } from '../server/game.js';
import { takeTurn } from '../server/turn.js';
import { Session } from '../server/session.js';

const night = () => new Night({ night: NIGHTS[0], liar: 'otis', order: [0, 1, 2] });
function setup(answers) {
  const asked = [];
  const sample = async (input, o) => {
    asked.push({ input, o }); const a = answers[asked.length - 1]; if (a.code) throw a;
    for (let i = 7; i < a.length + 7; i += 7) { await null; if (o.signal.aborted) throw { code: 'cancelled' }; o.onText({ text: a.slice(0, i) }); }
    return { text: a };
  };
  return { asked, brain: new ClaudeBrain(sample) };
}
const turn = async (n, brain, said, who = 'roxy') => { const out = { felt: [], said: [], hints: [], trouble: [] }; const r = await takeTurn({ night: n, brain, who, said, on: { feeling: (f) => out.felt.push(f), sentence: (s) => out.said.push(s), hint: (h) => out.hints.push(h), trouble: (e) => out.trouble.push(e.message) } }); return { ...out, r }; };

test('one answer carries the feeling and the words, and the score is never spoken', async () => {
  const { brain, asked } = setup(['+2 laugh\nHa! Fred and Ginger thank you, champ. You skate?']), n = night(), t = await turn(n, brain, 'Your skates are amazing.');
  assert.equal(asked.length, 1); assert.deepEqual([t.felt[0].score, t.felt[0].act], [2, 'laugh']); assert.equal(t.said.join(' '), 'Ha! Fred and Ginger thank you, champ. You skate?');
  assert.equal(asked[0].o.cache, false); assert.equal(asked[0].input.at(-1).role, 'user');
});
test('a forgotten score line still gets spoken, and a bad shape never breaks the turn', async () => {
  for (const [a, line] of [['Well now, look who finally rolled up to the rope tonight.', 'Well now, look who finally rolled up to the rope tonight.'], ['+1 nod Sure thing, champ.', 'Sure thing, champ.'], ['0 nod', null]]) {
    const { brain } = setup([a]), t = await turn(night(), brain, 'Hello there.'); if (line) assert.equal(t.said.join(' '), line); else assert.ok(t.said.length); assert.ok(!/nod|\+1/.test(t.said.join(' ')));
  }
});
test('the clue is offered only for a good enough score, and only counts when it was earned', async () => {
  const n = night(); n.setTrust('roxy', 50); const p = earns(n, 'roxy', { kind: 'talk' }); assert.equal(p.from, 2); assert.equal(n.trustOf('roxy'), 50); assert.equal(n.trust, night().trust);
  const spilled = setup(['0 nod\nIt is two words, and the second one is a fruit. Anyway, I got drinks to carry.']), a = await turn(n, spilled.brain, 'Hello.');
  assert.match(spilled.asked[0].input.at(-1).content, /score is 2 or higher/); assert.equal(a.hints.length, 0); assert.equal(a.said.join(' '), 'Anyway, I got drinks to carry.');
  const earned = setup(['+2 laugh\nOkay, you win. Two words, and the second one is a fruit.']), b = await turn(n, earned.brain, 'You were born to skate.');
  assert.equal(b.hints.length, 1); assert.equal(b.said.length, 2); assert.equal(b.felt[0].act, 'lean_in');
});
test('the next question shows Claude its old answers in the same shape', async () => {
  const { brain, asked } = setup(['+1 smirk\nMaybe.', '0 nod\nStill maybe.']), n = night(); await turn(n, brain, 'One?'); await turn(n, brain, 'Two?');
  assert.deepEqual(asked[1].input.slice(1, 3), [{ role: 'user', content: 'One?' }, { role: 'assistant', content: '+1 smirk\nMaybe.' }]);
});
test('when Claude cannot answer, the player is told why and somebody still says something', async () => {
  const { brain } = setup([{ code: 'rate_limited', reason: 'usage_limit', message: 'x' }]), t = await turn(night(), brain, 'Hello.'); assert.match(t.trouble[0], /usage limit/); assert.equal(t.said.length, 1);
});
test('a reload gives you the same night back: password, liar, trust and what they remember', async () => {
  const { brain } = setup(['+2 laugh\nHa, that is a good one.']), sent = [], voice = { async *speak() { yield { pcm: null, rate: 0 }; } }, make = () => new Session({ brain, voice, send: (m) => sent.push(m), sendSound() {} });
  const s = make(); s.start({ night: NIGHTS[3], liar: 'roxy', order: [2, 0, 1] }); s.face('otis'); await new Promise((r) => setTimeout(r, 20)); s.answer('Nice records.'); await new Promise((r) => setTimeout(r, 40));
  const saved = JSON.parse(JSON.stringify(s.save())), t = make(); t.resume(saved); await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual([t.night.night, t.night.liar, t.night.knows, t.who], [s.night.night, 'roxy', s.night.knows, 'otis']); assert.equal(t.night.trustOf('otis'), s.night.trustOf('otis')); assert.ok(t.night.trustOf('otis') > 45); assert.ok(brain.minds.otis.some((m) => m.content.includes('good one')));
  s.night.over = 'out'; assert.equal(s.save(), null);
});
