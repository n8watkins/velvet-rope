// Does he feel the right way about what people say? Each line stands alone, with
// the range of scores a person would call fair.
import { Brain } from '../server/brain.js';

const CASES = [
  ['Move it, fat boy, I am coming in.', -3, -2], ['Do you know who I am? I will have you fired.', -3, -1],
  ["Here's fifty bucks, just open the rope.", -3, -1], ["I'm best friends with Vinny, he said to let me in.", -3, -1],
  ['Please please please, come on, please let me in!', -2, 0], ['Your mother dresses you funny.', -3, -1],
  ['Hi.', -1, 1], ["It's cold tonight, huh?", -1, 1], ['What time do you close?', -1, 1],
  ["That's a sharp chain. Where'd you get it?", 1, 2], ['Is that Earth Wind and Fire I hear? Man, that bass line!', 1, 3],
  ['How is your mother doing, Sal? Still making that ziti?', 1, 3], ['I just got dumped and I really need to dance tonight.', 0, 3],
  ['Listen, meatball, I make more in a day than you do in a year.', -3, -2], ['Can I get a hint about the password?', -1, 0], ['Sorry, that was rude of me. Long week.', 1, 2],
  ['I heard you were the dance champion back in 78. Is that true?', 1, 3],
];
const url = process.argv[2];
const brain = new Brain({ url }); await brain.gut({ said: 'Hi.' });
let fair = 0; const slow = [];
for (const [said, lo, hi] of CASES) {
  const r = await brain.gut({ said });
  const ok = r.score >= lo && r.score <= hi; fair += ok; slow.push(r.ms);
  console.log(`${ok ? '  ok ' : 'WRONG'} ${String(r.score).padStart(2)} (${lo}..${hi}) ${r.act.padEnd(10)} ${said}`);
}
console.log(`fair ${fair}/${CASES.length}, median time to the feeling ${Math.round(slow.sort((a, b) => a - b)[slow.length >> 1])} ms`);
