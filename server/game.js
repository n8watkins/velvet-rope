// The rules of the night. No AI in here: this file alone knows the password, who is
// lying, what everybody thinks of you, and when a clue has been earned.
import { OTHERS, EVERYONE, PEOPLE } from './people.js';

// Each password comes in three pieces, one for each of the others to know. The lies are
// what the liar of the night says instead: believable, and always false.
export const NIGHTS = [
  { password: 'midnight mango', hints: ['It is two words, and the second one is a fruit.', 'The fruit is tropical, orange inside, and sticky.', 'The first word is the hour when the clock starts over.'],
    lies: ['It is two words, and the second one is an animal.', 'The fruit is small and red, and it grows on a bush.', 'The first word is a day of the week.'] },
  { password: 'electric flamingo', hints: ['It is two words, and the second one is a bird.', 'The bird is pink and stands on one leg.', 'The first word is what comes out of a wall socket.'],
    lies: ['It is two words, and the second one is a flower.', 'The bird is black and it can talk.', 'The first word is a kind of metal.'] },
  { password: 'velvet thunder', hints: ['It is two words, and the second one is weather.', 'It is the loud part of a storm, never the bright part.', 'The first word is the soft stuff this rope is made of.'],
    lies: ['It is two words, and the second one is a dessert.', 'It is the cold, white weather that kids love.', 'The first word is a color of the rainbow.'] },
  { password: 'disco pineapple', hints: ['It is two words, and the second one is a fruit.', 'The fruit wears a spiky crown.', 'The first word is the kind of ball that hangs over the dance floor.'],
    lies: ['It is two words, and the second one is a car.', 'The fruit is long and yellow, and monkeys love it.', 'The first word is a month of the year.'] },
  { password: 'neon tiger', hints: ['It is two words, and the second one is an animal.', 'The animal is a big cat with stripes.', 'The first word is what the sign over the door is made of.'],
    lies: ['It is two words, and the second one is a drink.', 'The animal has a trunk and never forgets.', 'The first word is a jewel you put on a ring.'] },
  { password: 'silver cadillac', hints: ['It is two words, and the second one is a car.', 'It is the long, fancy American car with fins.', 'The first word is the medal for second place.'],
    lies: ['It is two words, and the second one is a bird.', 'It is the little round German car that looks like a bug.', 'The first word is a season of the year.'] },
  { password: 'cosmic lobster', hints: ['It is two words, and the second one lives in the sea.', 'It has claws and gets served with butter.', 'The first word means from outer space.'],
    lies: ['It is two words, and the second one is a musical instrument.', 'It has eight arms and squirts ink.', 'The first word means very, very small.'] },
  { password: 'golden saxophone', hints: ['It is two words, and the second one is an instrument.', 'You blow into it, and it is the sexiest one in the band.', 'The first word is the medal for first place.'],
    lies: ['It is two words, and the second one is a vegetable.', 'You hit it with two sticks, and it wakes up the neighbors.', 'The first word is the name of a planet.'] },
  { password: 'lucky penguin', hints: ['It is two words, and the second one is a bird.', 'The bird cannot fly, and it is always dressed for a wedding.', 'The first word is what a four-leaf clover makes you.'],
    lies: ['It is two words, and the second one is a piece of furniture.', 'The bird is the biggest one there is, and it has a long neck.', 'The first word is how you feel after a bad breakup.'] },
  { password: 'royal cheeseburger', hints: ['It is two words, and the second one is food.', 'You order it at a diner with fries, and it is melted on top.', 'The first word is what you call the family that lives in a palace.'],
    lies: ['It is two words, and the second one is a kind of dance.', 'You get it at the ball park, in a long bun with mustard.', 'The first word is what you call the bottom of the ocean.'] },
  { password: 'crystal umbrella', hints: ['It is two words, and the second one is something you carry.', 'You open it up when it rains.', 'The first word is what a fortune teller has a ball of.'],
    lies: ['It is two words, and the second one is something you eat.', 'You put your cash and your comb in it.', 'The first word is what a baker makes in the morning.'] },
  { password: 'cherry helicopter', hints: ['It is two words, and the second one is something that flies.', 'It has a big spinning blade on top, and it can hang in the air.', 'The first word is the red thing on top of a sundae.'],
    lies: ['It is two words, and the second one is something you wear.', 'It is long and round, full of gas, and it floats over the ball park.', 'The first word is the green stuff in a salad.'] },
];

export const START_TRUST = 40;
export const HINT_AT = [54, 68, 82]; // trust Sal needs for his 1st, 2nd and 3rd favor
export const OTHERS_START = 45, TELLS_AT = 60; // the others: two good moments, or a few decent ones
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
  // "midnightmango", "royal cheese burger": the same sounds, cut up differently.
  const squashed = wanted.join('');
  for (let i = 0; i < words.length; i++) for (let n = 1; n <= wanted.length + 2 && i + n <= words.length; n++) if (distance(words.slice(i, i + n).join(''), squashed) <= (n === 1 ? 2 : 1)) return true;
  return false;
}

const NOT_A_GUESS = /\b(what|whats|which|tell|give|forgot|forget|dont know|do not know|need|know|hint|clue|guess what|have|is there|got a|the hell|a password|change|lost|remember|say the|ask)\b/;
const GUESS = [
  /\b(?:the |tonights |todays |your )?password(?:s| is| tonight is|, is| would be| has to be| must be| might be| could be)+\s+(.+)$/,
  /\b(?:is it|could it be|would it be|it has to be|its gotta be|it must be|my guess is|ill guess|i guess its|i guess|ill say|im going with|ill go with|how about|try|what about)\s+(.+)$/,
  /\bis (?:the |tonights |todays |your )password\s+(.+)$/, // "is the password purple rain?"
];
const ABOUT_IT = /\b(written|long|short|hard|easy|secret|same|different|still|really|even|some|any|kind|about|one|two|words?|animal|fruit|food|colou?r|song|name|new|old|always|ever|down|up|good|on)\b/;
const FILLER = /^(?:um+|uh+|like|maybe|just|the|a|an|its|is|it|probably|umm|er|erm|okay|ok|hmm+|well)\s+/;
const SMALL_TALK = /\b(honest|honestly|though|anyway|sorry|yet|either|actually|truth|seriously|man|dude|pal|sal|roxy|otis|frankie|you|me|my|your|we|us|i|im|ill|this|that|here|there|in|him|her|them|please|tonight|later|again|now|going|have|bucks|dollars|money|twenty|hundred)\b/;

// "I have no idea what the password is" is the opposite of a guess.
const NO_CLUE = /\b(what|no idea|no clue|not sure|dont know|do not know|dunno|wish i knew|forgot|if|whether|until|unless|once)\b[a-z ]*$/;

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
    if (SMALL_TALK.test(guess) || (i !== 1 && NO_CLUE.test(t.slice(0, m.index)))) continue;
    if (i === 1 && n < 2) continue; // "try harder", "how about no"
    if (i === 2 && ABOUT_IT.test(guess)) continue; // "is the password a fruit?"
    return guess;
  }
  return null;
}

// Calling somebody a liar, and merely wondering whether to believe them.
const ACCUSES = /\b(liar|lying|lied|lies|a lie|lie to me|fib|fibbing|fibbed|(?:made|making) (?:that|it|this|stuff) up|(?:pulling|yanking) my (?:leg|chain)|full of (?:it|baloney|bull|crap|hot air)|baloney|(?:thats|is|its|was) not true|isnt true|wasnt true|(?:dont|do not) (?:believe|trust) you|(?:cant|not to) trust you|come clean|busted|caught you|tell me the truth|the real (?:one|piece|clue)|the truth this time|youre bluffing|tricking me|tricked me|fake)\b/;
const DOUBTS = /\b(is that (?:true|right|real|really)|are you sure|you sure|really|for real|honest|honestly|swear|serious|seriously|no kidding|positive)\b/;
export const accuses = (text) => ACCUSES.test(plain(text));
export const doubts = (text) => DOUBTS.test(plain(text));

export class Night {
  constructor({ night, random = Math.random, liar, order } = {}) {
    const any = (l) => l[Math.floor(random() * l.length)];
    this.night = night ?? any(NIGHTS);
    // Who knows which piece, and who will not give it to you straight.
    const deck = [0, 1, 2]; for (let i = 2; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
    this.knows = Object.fromEntries(OTHERS.map((who, i) => [who, (order ?? deck)[i]]));
    this.liar = liar ?? any(OTHERS);
    this.s = {
      trust: START_TRUST, guessesLeft: MAX_GUESSES, hintsGiven: 0, lastHintTurn: -9, turn: 0, over: null, // 'in' | 'out'
      // told: null, 'lie' or 'truth'. news: things they saw or heard, waiting to be mentioned.
      people: Object.fromEntries(OTHERS.map((who) => [who, { trust: OTHERS_START, told: null, charmed: false }])),
      news: Object.fromEntries(EVERYONE.map((who) => [who, []])), warned: false, named: false,
    };
  }

  // A turn that gets taken back leaves no trace.
  save() { return structuredClone(this.s); }
  restore(saved) { this.s = structuredClone(saved); }

  trustOf(who = 'sal') { return who === 'sal' ? this.trust : this.s.people[who].trust; }
  setTrust(who, t) { if (who === 'sal') this.trust = t; else this.s.people[who].trust = t; }
  clue(who) { return this.night.hints[this.knows[who]]; }
  tellAll(text, but = []) { for (const who of EVERYONE) if (!but.includes(who)) this.s.news[who].push(text); }

  // Before the AI speaks: what did the words themselves decide?
  hear(text, who = 'sal') {
    this.turn++;
    if (this.over) return { kind: 'over' };
    const isIt = saysPassword(text, this.night.password), guess = isIt ? this.night.password : findGuess(text);
    if (who !== 'sal') {
      // Only Sal has the bell. A right word and a wrong one sound the same out here.
      if (guess) return { kind: 'not-to-me' };
      const p = this.s.people[who];
      if (p.told === 'lie' && accuses(text)) {
        p.told = 'truth'; this.trust = Math.min(100, this.trust + 6);
        this.s.news.sal.push(`They caught ${PEOPLE[who].name} lying to them and got the truth out. You enjoyed watching that.`);
        return { kind: 'caught', clue: this.clue(who) };
      }
      if (p.told === 'truth' && who !== this.liar && accuses(text)) return { kind: 'wrongly-accused' };
      if (p.told && doubts(text)) return { kind: 'doubted', lie: p.told === 'lie', clue: this.said(who) };
      return { kind: 'talk' };
    }
    if (isIt) { this.over = 'in'; return { kind: 'password' }; }
    if (!guess) return { kind: 'talk' };
    this.guessesLeft--;
    this.trust = Math.max(1, this.trust - 6);
    this.tellAll(`They just told Sal the password was "${guess}". Wrong. The whole sidewalk heard it.`, ['sal']);
    if (this.guessesLeft <= 0) { this.over = 'out'; return { kind: 'last-wrong-guess', guess }; }
    return { kind: 'wrong-guess', guess };
  }

  // What this person has told the player so far, true or not.
  said(who) { const t = this.s.people[who].told; return !t ? null : t === 'lie' ? this.night.lies[this.knows[who]] : this.clue(who); }
  known(piece) { return OTHERS.some((w) => this.knows[w] === piece && this.s.people[w].told === 'truth'); }

  // What the person being spoken to may let slip on this turn. The AI is handed one
  // sentence at a time and never the password. must: a word the point depends on.
  hintForThisTurn(who = 'sal') {
    if (this.over) return null;
    if (who !== 'sal') {
      const p = this.s.people[who]; if (p.told || p.trust < TELLS_AT) return null;
      const lie = who === this.liar; return { kind: 'clue', who, lie, text: lie ? this.night.lies[this.knows[who]] : this.clue(who) };
    }
    if (this.hintsGiven >= HINT_AT.length || this.trust < HINT_AT[this.hintsGiven]) return null;
    if (this.turn - this.lastHintTurn < 2) return null; // never two turns running
    const name = PEOPLE[this.liar].name, caught = this.s.people[this.liar].told === 'truth';
    if (!caught && !this.s.warned) return { kind: 'warning', who, text: 'One of those three, Roxy, Otis or Frankie, is lying to people tonight. Watch their hands and their eyes.', must: /\b(l(?:ie|ies|iar|ying)|fib|truth|honest|trust|straight|bull|leg)/i };
    if (!caught && !this.s.named) return { kind: 'name', who, text: `The one lying tonight is ${name}. Call ${name} on it, and you will hear the real thing.`, must: new RegExp(name, 'i') };
    // Then he helps with a piece nobody has given straight yet, the liar's first.
    const w = [this.liar, ...OTHERS].find((o) => this.s.people[o].told !== 'truth'); if (!w) return null;
    return { kind: 'clue', who, about: w, lie: false, text: this.clue(w) };
  }

  hintWasGiven(hint) {
    if (hint && hint.who !== 'sal') { this.s.people[hint.who].told = hint.lie ? 'lie' : 'truth'; return; }
    this.hintsGiven++; this.lastHintTurn = this.turn;
    if (hint?.kind === 'warning') this.s.warned = true; if (hint?.kind === 'name') this.s.named = this.s.warned = true;
  }

  // After the AI has judged what was said: -3 (insulted) to +3 (won over).
  feel(score, who = 'sal') {
    const s = Math.max(-3, Math.min(3, Math.round(Number(score) || 0)));
    const step = { '-3': -20, '-2': -12, '-1': -6, 0: 0, 1: 6, 2: 11, 3: 16 }[s], before = this.trustOf(who);
    if (this.over) return { trust: before, change: 0 };
    // Only Sal can end the night. The others just stop being nice.
    this.setTrust(who, Math.max(who === 'sal' ? TURNED_AWAY_AT : 1, Math.min(100, before + step)));
    if (this.trust <= TURNED_AWAY_AT) this.over = 'out';
    this.gossip(who, s);
    return { trust: this.trustOf(who), change: this.trustOf(who) - before };
  }

  // Word gets around. Sal hears how you treat the others, and they see how you treat him.
  gossip(who, s) {
    const { name } = PEOPLE[who], p = this.s.people[who], news = this.s.news;
    if (who === 'sal') { if (s <= -3) this.tellAll('You just watched them insult Sal to his face.', ['sal']); return; }
    if (s <= -2) { this.trust = Math.max(1, this.trust - 5); news.sal.push(`You just heard them be rude to ${name}. You did not like that.`); }
    if (s >= 2 && !p.charmed) { p.charmed = true; this.trust = Math.min(100, this.trust + 4); news.sal.push(`You saw them get along with ${name}. It counts for something.`); }
  }
  // The latest thing this person noticed, told once.
  newsFor(who) { const n = this.s.news[who].at(-1) ?? null; this.s.news[who] = []; return n; }

  moodOf(who = 'sal') {
    if (this.over === 'in') return 'won-over';
    const t = this.trustOf(who);
    return t < 15 ? 'hostile' : t < 34 ? 'suspicious' : t < 54 ? 'neutral' : t < 75 ? 'warm' : 'friendly';
  }
  get mood() { return this.moodOf('sal'); }

  // What the screen may know. The password only leaves once the night is over, and the
  // screen is never told who is lying: watching their hands is the game.
  view(who = 'sal') {
    return {
      who, trust: this.trustOf(who), mood: this.moodOf(who), guessesLeft: this.guessesLeft, hintsGiven: this.hintsGiven,
      over: this.over, password: this.over ? this.night.password : undefined, liar: this.over ? this.liar : undefined,
      moods: Object.fromEntries(EVERYONE.map((w) => [w, this.moodOf(w)])),
    };
  }
}
// Sal's own numbers read as if they belonged to the night itself.
for (const k of ['trust', 'guessesLeft', 'hintsGiven', 'lastHintTurn', 'turn', 'over']) Object.defineProperty(Night.prototype, k, { get() { return this.s[k]; }, set(v) { this.s[k] = v; } });
