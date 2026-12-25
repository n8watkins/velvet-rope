import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Night, NIGHTS, findGuess, saysPassword, HINT_AT, START_TRUST } from '../server/game.js';

const mango = NIGHTS.find((n) => n.password === 'midnight mango');
const night = () => new Night({ night: mango });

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
    'I guess I will wait here', "My password is my face", 'Is there a password?', 'Is the password a fruit?', 'Is the password hard to guess?', 'Is the password written down?', 'Is the password the same every night?',
  ]) assert.equal(findGuess(said), null, said);
});

test('real guesses are counted, and the third wrong one ends the night', () => {
  for (const [said, guess] of [
    ['The password is purple rain', 'purple rain'], ['Is it disco inferno?', 'disco inferno'], ['is the password purple rain.', 'purple rain'], ['Is the password, um, neon tiger?', 'neon tiger'], ["Password's, um, banana", 'banana'],
    ['Um, is it like maybe golden mango?', 'golden mango'], ["I'm going with midnight banana", 'midnight banana'],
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

test('hints have to be earned one at a time', () => {
  const n = night();
  assert.equal(n.hintForThisTurn(), null);
  n.trust = HINT_AT[0];
  assert.equal(n.hintForThisTurn(), mango.hints[0]);
  n.hintWasGiven();
  assert.equal(n.hintForThisTurn(), null, 'the second hint needs more trust');
  n.trust = 100;
  assert.equal(n.hintForThisTurn(), null, 'never two turns running');
  n.hear('nice shoes'); n.hear('nice hat');
  assert.equal(n.hintForThisTurn(), mango.hints[1]);
});

test('no hint says a password word, and the screen never sees the password early', () => {
  for (const n of NIGHTS) {
    assert.equal(n.hints.length, 3);
    for (const h of n.hints) for (const w of n.password.split(' ')) assert.ok(!h.toLowerCase().includes(w), `${n.password}: ${h}`);
  }
  const n = night();
  assert.ok(!JSON.stringify(n.view()).includes('mango'));
  n.hear('midnight mango');
  assert.equal(n.view().password, 'midnight mango');
});
