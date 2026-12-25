// The rules of the night. No AI in here: this file alone knows the password,
// counts guesses, moves trust and decides when a hint has been earned.

export const NIGHTS = [
  { password: 'midnight mango', hints: ['It is two words, and the second one is a fruit.', 'The fruit is tropical, orange inside, and sticky.', 'The first word is the hour when the clock starts over.'] },
  { password: 'electric flamingo', hints: ['It is two words, and the second one is a bird.', 'The bird is pink and stands on one leg.', 'The first word is what comes out of a wall socket.'] },
  { password: 'velvet thunder', hints: ['It is two words, and the second one is weather.', 'It is the loud part of a storm, never the bright part.', 'The first word is the soft stuff this rope is made of.'] },
  { password: 'disco pineapple', hints: ['It is two words, and the second one is a fruit.', 'The fruit wears a spiky crown.', 'The first word is the kind of ball that hangs over the dance floor.'] },
  { password: 'neon tiger', hints: ['It is two words, and the second one is an animal.', 'The animal is a big cat with stripes.', 'The first word is what the sign over the door is made of.'] },
  { password: 'silver cadillac', hints: ['It is two words, and the second one is a car.', 'It is the long, fancy American car with fins.', 'The first word is the medal for second place.'] },
  { password: 'cosmic lobster', hints: ['It is two words, and the second one lives in the sea.', 'It has claws and gets served with butter.', 'The first word means from outer space.'] },
  { password: 'golden saxophone', hints: ['It is two words, and the second one is an instrument.', 'You blow into it, and it is the sexiest one in the band.', 'The first word is the medal for first place.'] },
];

export const START_TRUST = 40;
export const HINT_AT = [54, 68, 82]; // trust needed for the 1st, 2nd and 3rd hint
export const MAX_GUESSES = 3;
const TURNED_AWAY_AT = 0;

const NUMBER_WORDS = /[^a-z0-9 ]+/g;
export const plain = (s) => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/['’]/g, '').replace(NUMBER_WORDS, ' ').replace(/\s+/g, ' ').trim();

function distance(a, b) {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diagonal = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const above = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, diagonal + (a[i - 1] === b[j - 1] ? 0 : 1));
      diagonal = above;
    }
  }
  return row[b.length];
}

// Speech recognition mangles odd words ("Midnight Mangoes", "Neon Tigre"),
// so a near miss in sound still counts as saying it.
const sameWord = (heard, wanted) => distance(heard, wanted) <= (wanted.length >= 7 ? 2 : wanted.length >= 5 ? 1 : 0);

export function saysPassword(text, password) {
  const words = plain(text).split(' ');
  const wanted = plain(password).split(' ');
  for (let i = 0; i + wanted.length <= words.length; i++) {
    if (wanted.every((w, k) => sameWord(words[i + k], w))) return true;
  }
  const squashed = wanted.join('');
  return words.some((w) => sameWord(w, squashed));
}

const NOT_A_GUESS = /\b(what|whats|which|tell|give|forgot|forget|dont know|do not know|need|know|hint|clue|guess what|have|is there|got a|the hell|a password|change|lost|remember|say the|ask)\b/;
const GUESS = [
  /\b(?:the |tonights |todays |your )?password(?:s| is| tonight is|, is| would be| has to be| must be| might be| could be)+\s+(.+)$/,
  /\b(?:is it|could it be|would it be|it has to be|its gotta be|it must be|my guess is|ill guess|i guess its|i guess|ill say|im going with|ill go with|how about|try|what about)\s+(.+)$/,
  /\bis (?:the |tonights |todays |your )password\s+(.+)$/, // "is the password purple rain?"
];
const ABOUT_IT = /\b(written|long|short|hard|easy|secret|same|different|still|really|even|some|any|kind|about|one|two|words?|animal|fruit|food|colou?r|song|name|new|old|always|ever|down|up|good|on)\b/;
const FILLER = /^(?:um+|uh+|like|maybe|just|the|a|an|its|is|it|probably|umm|er|erm|okay|ok|hmm+|well)\s+/;
const SMALL_TALK = /\b(you|me|my|your|we|us|i|im|ill|this|that|here|there|in|him|her|them|please|tonight|later|again|now|going|have|bucks|dollars|money|twenty|hundred)\b/;

// Returns the words being guessed, or null when the player is only talking.
export function findGuess(text) {
  const t = plain(text);
  for (const [i, pattern] of GUESS.entries()) {
    const m = t.match(pattern);
    if (!m) continue;
    let guess = m[1];
    while (FILLER.test(guess)) guess = guess.replace(FILLER, '');
    const n = guess.split(' ').length;
    if (!guess || n > 4 || NOT_A_GUESS.test(guess)) continue;
    if (SMALL_TALK.test(guess)) continue;
    if (i === 1 && n < 2) continue; // "try harder", "how about no"
    if (i === 2 && ABOUT_IT.test(guess)) continue; // "is the password a fruit?"
    return guess;
  }
  return null;
}

export class Night {
  constructor({ night, random = Math.random } = {}) {
    this.night = night ?? NIGHTS[Math.floor(random() * NIGHTS.length)];
    this.trust = START_TRUST;
    this.guessesLeft = MAX_GUESSES;
    this.hintsGiven = 0;
    this.lastHintTurn = -9;
    this.turn = 0;
    this.over = null; // 'in' | 'out'
  }

  // A turn that gets taken back leaves no trace.
  save() { const { trust, guessesLeft, hintsGiven, lastHintTurn, turn, over } = this; return { trust, guessesLeft, hintsGiven, lastHintTurn, turn, over }; }
  restore(saved) { Object.assign(this, saved); }

  // Before the AI speaks: what did the words themselves decide?
  hear(text) {
    this.turn++;
    if (this.over) return { kind: 'over' };
    if (saysPassword(text, this.night.password)) {
      this.over = 'in';
      return { kind: 'password' };
    }
    const guess = findGuess(text);
    if (!guess) return { kind: 'talk' };
    this.guessesLeft--;
    this.trust = Math.max(1, this.trust - 6);
    if (this.guessesLeft <= 0) {
      this.over = 'out';
      return { kind: 'last-wrong-guess', guess };
    }
    return { kind: 'wrong-guess', guess };
  }

  // The hint the bouncer may let slip on this turn. The AI is handed one hint
  // sentence at a time and never the password.
  hintForThisTurn() {
    const next = this.hintsGiven;
    if (this.over || next >= this.night.hints.length || this.trust < HINT_AT[next]) return null;
    if (this.turn - this.lastHintTurn < 2) return null; // never two turns running
    return this.night.hints[next];
  }

  hintWasGiven() { this.hintsGiven++; this.lastHintTurn = this.turn; }

  // After the AI has judged what was said: -3 (insulted) to +3 (won over).
  feel(score) {
    const s = Math.max(-3, Math.min(3, Math.round(Number(score) || 0)));
    const step = { '-3': -20, '-2': -12, '-1': -6, 0: 0, 1: 6, 2: 11, 3: 16 }[s];
    if (this.over) return { trust: this.trust, change: 0 };
    const before = this.trust;
    this.trust = Math.max(TURNED_AWAY_AT, Math.min(100, before + step));
    if (this.trust <= TURNED_AWAY_AT) this.over = 'out';
    return { trust: this.trust, change: this.trust - before };
  }

  get mood() {
    if (this.over === 'in') return 'won-over';
    if (this.trust < 15) return 'hostile';
    if (this.trust < 34) return 'suspicious';
    if (this.trust < 54) return 'neutral';
    if (this.trust < 75) return 'warm';
    return 'friendly';
  }

  // What the screen may know. The password only leaves once the night is over.
  view() {
    return {
      trust: this.trust, mood: this.mood, guessesLeft: this.guessesLeft, hintsGiven: this.hintsGiven,
      over: this.over, password: this.over ? this.night.password : undefined,
    };
  }
}
