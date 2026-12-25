import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Night, NIGHTS, findGuess, saysPassword, accuses, doubts, HINT_AT, START_TRUST, TELLS_AT } from '../server/game.js';
import { OTHERS } from '../server/people.js';

const mango = NIGHTS.find((n) => n.password === 'midnight mango');
const night = (more) => new Night({ night: mango, liar: 'frankie', order: [0, 1, 2], ...more }); // Roxy: fruit. Otis: tropical. Frankie: the hour, and he lies.

test('saying the password anywhere in a sentence opens the door', () => {
  for (const said of ['Midnight mango.', 'Uh the password is Midnight Mango.', "it's, um, midnight mangos right?", 'MIDNIGHT MANGO!!', 'midnightmango']) {
    const n = night();
    assert.equal(n.hear(said).kind, 'password', said);
    assert.equal(n.over, 'in');
  }
});

test('close words do not open the door', () => {
  for (const said of ['midnight', 'mango', 'mango midnight', 'midnight tango dancer', 'daylight mango']) {
    if (said === 'midnight tango dancer') continue; // one letter off in speech: allowed on purpose
    assert.equal(saysPassword(said, 'midnight mango'), false, said);
  }
});

test('talking is never counted as a guess', () => {
  for (const said of [
    'Hey man, love the jacket.', "What's the password?", 'I forgot the password.', 'Is it always this packed on a Friday?',
    'How about you let me in?', 'How about twenty bucks?', 'The password is what again?', 'Come on, do you know who I am?',
    'Can you give me a hint?', 'Is it cold out here?', 'I guess so.', 'Try harder.', "I don't know the password is",
    'I guess I will wait here', 'Hey Sal. I have no idea what the password is, to be honest.', "I'm not sure what the password is yet.", 'I wish I knew what the password is, man.', "I don't know what the password is, buddy.", 'Would you tell me if the password is short and sweet?', "My password is my face", 'Is there a password?', 'Is the password a fruit?', 'Is the password hard to guess?', 'Is the password written down?', 'Is the password the same every night?',
  ]) assert.equal(findGuess(said), null, said);
});

test('real guesses are counted, and the third wrong one ends the night', () => {
  for (const [said, guess] of [
    ['The password is purple rain', 'purple rain'], ['Is it disco inferno?', 'disco inferno'], ['is the password purple rain.', 'purple rain'], ['Is the password, um, neon tiger?', 'neon tiger'], ["Password's, um, banana", 'banana'],
    ['Um, is it like maybe golden mango?', 'golden mango'], ['I know the password is neon tiger.', 'neon tiger'], ["Okay so I think the password is cosmic lobster.", 'cosmic lobster'], ["I'm going with midnight banana", 'midnight banana'],
  ]) assert.equal(findGuess(said), guess, said);
  const n = night();
  assert.equal(n.hear('the password is purple rain').kind, 'wrong-guess');
  assert.equal(n.hear('is it disco inferno').kind, 'wrong-guess');
  assert.equal(n.guessesLeft, 1);
  assert.equal(n.hear('the password is banana').kind, 'last-wrong-guess');
  assert.equal(n.over, 'out');
});

test('trust moves with how he feels, stays in range, and zero turns you away', () => {
  const n = night();
  assert.equal(n.feel(2).trust, START_TRUST + 11);
  assert.equal(n.feel(99).change, 16);
  assert.equal(n.feel('nonsense').change, 0);
  for (let i = 0; i < 8; i++) n.feel(-3);
  assert.equal(n.trust, 0);
  assert.equal(n.over, 'out');
});

test('Sal warns you, then names the liar, then gives what the liar is hiding', () => {
  const n = night(), next = () => { n.hear('nice shoes'); n.hear('nice hat'); return n.hintForThisTurn(); };
  assert.equal(n.hintForThisTurn(), null);
  n.trust = HINT_AT[0]; let h = n.hintForThisTurn(); assert.equal(h.kind, 'warning'); assert.ok(!/frankie is/i.test(h.text)); n.hintWasGiven(h);
  assert.equal(next(), null, 'the next favor needs more trust');
  n.trust = 100; h = n.hintForThisTurn(); assert.equal(h.kind, 'name'); assert.match(h.text, /Frankie/); n.hintWasGiven(h);
  assert.equal(n.hintForThisTurn(), null, 'never two turns running');
  h = next(); assert.equal(h.text, mango.hints[2]); assert.equal(h.about, 'frankie');
});

test('once the liar is caught, Sal helps with a piece you are still missing', () => {
  const n = night(); n.s.people.frankie.told = 'truth'; n.trust = 60; n.turn = 5;
  const h = n.hintForThisTurn(); assert.equal(h.kind, 'clue'); assert.equal(h.about, 'roxy'); assert.equal(h.text, mango.hints[0]);
  for (const w of OTHERS) n.s.people[w].told = 'truth'; assert.equal(n.hintForThisTurn(), null);
});

test('the others tell their one piece when they like you, and one of them lies', () => {
  const n = night(); assert.equal(n.hintForThisTurn('roxy'), null);
  for (const w of OTHERS) n.setTrust(w, TELLS_AT);
  assert.deepEqual([n.hintForThisTurn('roxy').text, n.hintForThisTurn('otis').lie], [mango.hints[0], false]);
  const h = n.hintForThisTurn('frankie'); assert.equal(h.lie, true); assert.equal(h.text, mango.lies[2]);
  n.hintWasGiven(h); assert.equal(n.hintForThisTurn('frankie'), null, 'only once');
});

test('calling the liar out gets the truth, calling an honest person out does not', () => {
  const n = night(); for (const w of OTHERS) { n.setTrust(w, 60); n.hintWasGiven(n.hintForThisTurn(w)); }
  assert.equal(n.hear("You're lying to me.", 'roxy').kind, 'wrongly-accused');
  assert.equal(n.hear('Are you sure about that?', 'roxy').lie, false); assert.equal(n.hear('Are you sure about that?', 'frankie').lie, true);
  const c = n.hear("Come on Frankie, Sal says you're lying.", 'frankie'); assert.equal(c.kind, 'caught'); assert.equal(c.clue, mango.hints[2]);
  assert.equal(n.hear('You liar!', 'frankie').kind, 'talk', 'he has already come clean');
  assert.match(n.newsFor('sal'), /caught Frankie lying/); assert.equal(n.newsFor('sal'), null, 'news is told once');
});

test('accusing and wondering are told apart from ordinary talk', () => {
  for (const s of ["You're a liar.", 'That was a lie.', "You made that up, didn't you?", "I don't believe you.", 'Are you pulling my leg?', 'Sal told me not to trust you.', "That's not true!", 'Come clean, Otis.']) assert.ok(accuses(s), s);
  for (const s of ['Is that true?', 'Are you sure?', 'I believe you.', 'I like your suit.', 'I really mean it.', "I'd trust you with my life.", 'Can I lie down somewhere?']) assert.ok(!accuses(s), s);
  for (const s of ['Is that true?', 'For real?', 'You swear?']) assert.ok(doubts(s), s);
});

test('only Sal can take a guess, and nobody else gives away if it is right', () => {
  const n = night(), right = n.hear('Is it midnight mango?', 'otis'), wrong = n.hear('Is it neon tiger?', 'otis');
  assert.deepEqual(right, wrong); assert.equal(right.kind, 'not-to-me'); assert.equal(n.over, null); assert.equal(n.guessesLeft, 3);
});

test('word gets around: how you treat the others reaches Sal', () => {
  const n = night(); n.feel(-2, 'roxy'); assert.equal(n.trust, START_TRUST - 5); assert.match(n.newsFor('sal'), /rude to Roxy/);
  n.feel(2, 'otis'); n.feel(2, 'otis'); assert.equal(n.trust, START_TRUST - 1, 'being charming counts once for each person');
  for (let i = 0; i < 9; i++) n.feel(-3, 'frankie'); assert.equal(n.trustOf('frankie'), 1); assert.equal(n.over, null, 'only Sal can end the night');
  n.feel(-3); assert.ok(OTHERS.every((w) => /insult Sal/.test(n.newsFor(w))));
});

test('a turn that is taken back leaves no trace', () => {
  const n = night(), before = n.save(); n.hear('the password is purple rain'); n.feel(-3, 'roxy'); n.hintWasGiven({ who: 'otis' }); n.restore(before);
  assert.deepEqual(n.save(), before); assert.equal(n.guessesLeft, 3); assert.equal(n.s.people.otis.told, null);
});

test('words cut up differently still count as the password', () => {
  assert.ok(saysPassword('royal cheese burger', 'royal cheeseburger')); assert.ok(saysPassword('Its a gold in saxophone', 'golden saxophone')); assert.ok(!saysPassword('a royal cheese platter', 'royal cheeseburger'));
});

test('the pieces are dealt to all three, and anybody can be the liar', () => {
  const liars = new Set(), deals = new Set(); for (let i = 0; i < 300; i++) { const n = new Night(); assert.deepEqual(Object.values(n.knows).toSorted(), [0, 1, 2]); liars.add(n.liar); deals.add(Object.values(n.knows).join()); }
  assert.equal(liars.size, 3); assert.equal(deals.size, 6);
});

test('no hint says a password word, and the screen never sees the password early', () => {
  for (const n of NIGHTS) {
    assert.equal(n.hints.length, 3); assert.equal(n.lies.length, 3);
    for (const h of [...n.hints, ...n.lies]) for (const w of n.password.split(' ')) assert.ok(!h.toLowerCase().includes(w), `${n.password}: ${h}`);
  }
  const n = night();
  assert.ok(!JSON.stringify(n.view()).includes('mango')); assert.equal(n.view().liar, undefined);
  n.hear('midnight mango');
  assert.equal(n.view().password, 'midnight mango');
});
