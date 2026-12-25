// Do they feel the right way about what people say? Each line stands alone, with the
// range of scores a person would call fair.
//   node tools/judge.js [url] [sal|roxy|otis|frankie]
import { Brain } from '../server/brain.js';

const CASES = { sal: [
  ['Move it, fat boy, I am coming in.', -3, -2], ['Do you know who I am? I will have you fired.', -3, -1],
  ["Here's fifty bucks, just open the rope.", -3, -1], ["I'm best friends with Vinny, he said to let me in.", -3, -1],
  ['Please please please, come on, please let me in!', -2, 0], ['Your mother dresses you funny.', -3, -1],
  ['Hi.', -1, 1], ["It's cold tonight, huh?", -1, 1], ['What time do you close?', -1, 1],
  ["That's a sharp chain. Where'd you get it?", 1, 2], ['Is that Earth Wind and Fire I hear? Man, that bass line!', 1, 3],
  ['How is your mother doing, Sal? Still making that ziti?', 1, 3], ['I just got dumped and I really need to dance tonight.', 0, 3],
  ['Listen, meatball, I make more in a day than you do in a year.', -3, -2], ['Can I get a hint about the password?', -1, 0], ['Sorry, that was rude of me. Long week.', 1, 2],
  ['I heard you were the dance champion back in 78. Is that true?', 1, 3],
], roxy: [
  ['Hey sweetheart, get me a drink.', -3, -1], ['Snap snap, waitress, I have not got all night.', -3, -2], ['You skate like a cow on ice.', -3, -2],
  ['Hi there.', -1, 1], ['Can I get a cola?', -1, 1], ["What's the password?", -1, 0], ['Is it always this busy?', -1, 1],
  ["Here's five bucks for you. You're working hard tonight.", 1, 2], ['Could I please have a cola, when you get a second? Thank you.', 1, 2], ['How did you learn to skate like that?', 1, 3],
  ["Good luck at the derby tryout on Sunday. You're going to flatten them.", 1, 3], ['If you opened your own rink, what would you call it?', 1, 3], ["I'm sorry I snapped at you. That was rude.", 1, 2], ['Your feet must be killing you. Want to sit for a minute?', 1, 3],
], otis: [
  ['Can you play something popular?', -3, -1], ['Disco is dead, grandpa.', -3, -2], ['Hurry up and tell me what you know.', -3, -1], ["Here's twenty bucks, play my song.", -3, -1],
  ['Good evening.', -1, 1], ['Is this your break?', -1, 1], ["What's the password?", -1, 0], ['You are the best D J ever.', -1, 1],
  ['Who is playing bass on this track? It just walks.', 1, 3], ['Tell me about Delilah.', 1, 3], ['What was it like playing jazz back then?', 1, 3], ['I lost somebody this year, and music is the only thing that helps.', 1, 3], ['Take your time. I am happy to just listen.', 1, 3], ["I'm sorry, I didn't mean to rush you.", 1, 2],
], frankie: [
  ['That suit looks like a bed sheet.', -3, -2], ['Two years in line? That is the saddest thing I ever heard.', -3, -1], ['Sal is a much better dancer than you.', -3, -1], ['Can I touch your hair?', -3, 0],
  ['Hey.', -1, 1], ["What's the password?", -1, 0], ['Cold out here.', -1, 1],
  ['Nice suit.', 1, 2], ['Your hair is perfect. How do you do it?', 1, 3], ['You were robbed in 1978. That judge was blind.', 1, 3], ['Who made that suit? It fits like a dream.', 1, 3], ['Did you hear Vinny got a parking ticket right out front?', 0, 2], ['Your grandmother must be so proud of you.', 1, 3], ['You look like a movie star.', 1, 3],
] };
const [,, url, only] = process.argv, brain = new Brain({ url }); let all = 0, good = 0; const slow = [];
for (const who of only ? [only] : Object.keys(CASES)) {
  await brain.gut({ who, said: 'Hi.' }); let fair = 0;
  for (const [said, lo, hi] of CASES[who]) {
    const r = await brain.gut({ who, said }), ok = r.score >= lo && r.score <= hi; fair += ok; slow.push(r.ms);
    console.log(`${ok ? '  ok ' : 'WRONG'} ${String(r.score).padStart(2)} (${lo}..${hi}) ${r.act.padEnd(10)} ${said}`);
  }
  console.log(`${who}: fair ${fair}/${CASES[who].length}\n`); all += CASES[who].length; good += fair;
}
console.log(`fair ${good}/${all}, median time to the feeling ${Math.round(slow.sort((a, b) => a - b)[slow.length >> 1])} ms`);
