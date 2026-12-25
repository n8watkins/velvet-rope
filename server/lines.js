// What the AI is told on each turn, and the last check on what it says back.
import { ACTS, OTHERS, PEOPLE } from './people.js';

export const GUT_GRAMMAR = `root ::= score " " act
score ::= "-3" | "-2" | "-1" | "0" | "+1" | "+2" | "+3"
act ::= ${ACTS.map((a) => `"${a}"`).join(' | ')}`;
export const LINE_GRAMMAR = 'root ::= [A-Z0-9] [^\\n|*<>"()]{3,220}';

const FEELS = {
  '-3': 'That insulted you. You are angry', '-2': 'That annoyed you', '-1': 'That did not impress you', 0: 'That was nothing special',
  1: 'That was pleasant enough', 2: 'You liked that', 3: 'That truly got to you, in a good way',
};
const SO_FAR = { hostile: 'you want them gone', suspicious: 'you do not trust them', neutral: 'you have not made up your mind', warm: 'you are starting to like them', friendly: 'you like them a lot' };

// Things the rules, the microphone and the game know that the words alone don't show.
export function noteFor({ who = 'sal', verdict, night, hint, tone, interrupted, feeling, news }) {
  const notes = [], sal = who === 'sal';
  if (feeling) notes.push(`${FEELS[feeling.score]}.`);
  if (verdict.kind === 'wrong-guess') notes.push(`They just guessed the password and it is WRONG. ${night.guessesLeft === 1 ? 'They have one guess left' : `They have ${night.guessesLeft} guesses left`}. Tell them, and make fun of the guess.`);
  if (verdict.kind === 'not-to-me') notes.push('They tried a password on you. You have no idea if it is right. Tell them only Sal can take a guess.');
  if (verdict.kind === 'caught') notes.push(`They caught you lying about the password. Admit it with a laugh and give them the truth in your own voice, keeping every fact: "${verdict.clue}"`);
  if (verdict.kind === 'wrongly-accused') notes.push('They called you a liar, and you told them the truth. That hurts. Stand by what you said.');
  if (verdict.kind === 'doubted') notes.push(`They wonder if what you told them is true. Insist that it is: "${verdict.clue}"`);
  if (tone) notes.push(`How they said it: ${tone}.`);
  if (interrupted) notes.push('They cut you off while you were talking.');
  if (news) notes.push(`What you noticed: ${news}`);
  notes.push(`How you feel about them so far: ${SO_FAR[night.moodOf(who)] ?? 'neutral'}.`);
  const busy = ['caught', 'doubted'].includes(verdict.kind);
  if (hint) notes.push(`${sal ? 'You like them enough to do them a favor' : 'You like them enough to let your secret slip'}. Work this into your answer in your own voice, keeping every fact: "${hint.text}"`);
  else if (!busy && !sal && night.s.people[who].told) notes.push('You already told them your piece of the password, so leave it alone and just talk with them. Only if they ask for more: that was all you know.');
  else if (!busy) notes.push(`Give no clue about the password on this turn${sal ? ', and do not repeat an old one. If they have no idea, send them to Roxy, Otis or Frankie' : ''}.`);
  return `[NOTE, not spoken by them: ${notes.join(' ')}]`;
}

// Somebody nearby can't keep quiet about what they just heard.
export const buttInNote = ({ to, said, reply }) => `(You were not being spoken to. You overheard somebody say to ${PEOPLE[to].name}: ${said}\n${PEOPLE[to].name} answered: ${reply})\n[NOTE: Butt in with one short, funny remark of 14 words at most, to either of them. Give no clue about the password.]`;

export function parseGut(text) {
  const m = text.match(/([+-]?[0-3])\s+([a-z_]+)/);
  return m ? { score: Number(m[1]), act: ACTS.includes(m[2]) ? m[2] : 'nod' } : { score: 0, act: 'nod' };
}
export const tidy = (s) => s.replace(/[*_#"“”<>|]/g, '').replace(/\[[^\]]*\]|\([^)]*\)/g, '').replace(/\s+/g, ' ').trim();

// The last check before a sentence reaches a mouth. The model can work a password word
// out from the clues, or get carried away and wave somebody in.
const LETS_IN = /\b(come|go|get|walk|step|head|right) (on )?(in|inside|through)\b|\byou(?:'re| are) in\b|\b(let|letting|wave|waving) you (in|through|inside)\b|\brope(?:'s| is) open\b|\bwelcome to the velvet\b|\bstep right up\b|\bright this way\b|\bbe my guest\b/i;
const REFUSES = /\b(not|never|no|nobody|don't|can't|ain't|won't|isn't|if|until|unless|before|without|want|wanna|when|how|why)\b/i;
// Words everybody out here says all night. Blocking them outright would leave holes in
// the talk, so on nights when one is half the password it is only kept away from clues.
const EVERYDAY = new Set(['disco', 'velvet']), ABOUT_THE_WORD = /\b(pass|words?|first|second|starts?|clue|hint|secret|piece|half)\b/i;
export function allowed(sentence, password) {
  const words = sentence.toLowerCase().replace(/[^a-z ]+/g, ' ').split(/\s+/);
  const secret = password.toLowerCase().split(' ');
  if (words.some((w) => secret.some((s) => (w === s || w === `${s}s` || w === `${s}es`) && !(EVERYDAY.has(s) && !ABOUT_THE_WORD.test(sentence))))) return false;
  return !(LETS_IN.test(sentence) && !REFUSES.test(sentence));
}

// Did their own wording keep the point of the hint?
const DULL = new Set('it is the a an and of in to two words second first word one you your that when what over for from this get into comes out never always part has with something they them'.split(' '));
export function carries(line, hint) {
  if (hint.must) return hint.must.test(line);
  // Which of the two words it is about has to survive, or the clue is worth nothing.
  if (/\bfirst word\b/i.test(hint.text) && !/\b(first|starts?|begins?|front)\b/i.test(line)) return false;
  if (/\bsecond\b/i.test(hint.text) && !/\b(second|last|ends?|other|two)\b/i.test(line)) return false;
  // Whole words: "Tuesday" is not "a day of the week".
  const have = line.toLowerCase().split(/[^a-z']+/), need = hint.text.toLowerCase().replace(/[^a-z ]/g, '').split(' ').filter((w) => w && !DULL.has(w));
  return need.filter((w) => have.some((h) => h.startsWith(w.replace(/s$/, '')))).length >= Math.min(2, Math.ceil(need.length / 2));
}

// Who is being called? "Hey Roxy, nice skates" turns you to her. Talking about somebody
// ("Roxy told me") does not.
const nameList = Object.entries(PEOPLE).flatMap(([who, p]) => p.called.map((n) => [n, who])).sort((a, b) => b[0].length - a[0].length);
const NAMES = nameList.map(([n]) => n).join('|'), byName = Object.fromEntries(nameList);
const HAIL = '(?:hey|hi|hello|yo|psst|excuse me|pardon me|listen|okay|ok|so|oh|and|well|alright|good evening|evening|sorry|please|thanks|thank you|what about you|how about you)';
const FRONT = new RegExp(`^(?:${HAIL}[,.! ]+)*(?:(?:you|there|mister|miss|mr\\.?)[, ]+)?(?:the )?(${NAMES})(?=[,.!?]|$|\\s+(?!is\\b|was\\b|told\\b|says\\b|said\\b|has\\b|and\\b|knows\\b|likes\\b|thinks\\b|just\\b|wants\\b|gave\\b|sent\\b|or\\b|isn|told|seems\\b|looks\\b))`, 'i');
const BACK = new RegExp(`[,!?.]\\s*(?:(?:mister|mr\\.?) )?(${NAMES})\\s*[.!?]*$`, 'i');
export function calls(text, facing) {
  const t = text.trim().replace(/\bD\.\s?J\.?/gi, 'DJ'), m = t.match(FRONT) ?? t.match(BACK); if (!m) return null;
  const who = byName[m[1].toLowerCase()]; return who && who !== facing ? who : null;
}
export { OTHERS };
