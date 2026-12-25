// Plays a typed conversation against the real model: no microphone, no voice.
//   node tools/playtest.js [url] < lines.txt
// "roxy:", "otis:", "frankie:" or "sal:" on its own walks over to that person.
import { readFileSync } from 'node:fs';
import { Night, NIGHTS } from '../server/game.js';
import { Brain } from '../server/brain.js';
import { takeTurn, buttIn } from '../server/turn.js';
import { calls } from '../server/lines.js';
import { PEOPLE } from '../server/people.js';

const brain = new Brain({ url: process.argv[2] }), night = new Night({ night: NIGHTS[Number(process.env.NIGHT ?? 0)], liar: process.env.LIAR ?? 'frankie', order: [0, 1, 2] });
const t = (n) => `${Math.round(n ?? 0)}ms`; let who = 'sal', last = null, turns = 0; await brain.warmUp();
for (const said of readFileSync(0, 'utf8').split('\n').filter(Boolean)) {
  const walk = said.match(/^(\w+):$/)?.[1];
  if (walk) { who = walk; const o = PEOPLE[who].openers[0]; brain.opener(o.line, who); console.log(`\n--- ${PEOPLE[who].name}: ${o.line}`); continue; }
  if (said === '(butt in)') { const by = who === 'roxy' ? 'frankie' : 'roxy'; console.log(`     (${by} butts in) ${await buttIn({ night, brain, who: by, to: who, ...last })}`); continue; }
  who = calls(said, who) ?? who; const before = night.trustOf(who), door = night.trust, r = await takeTurn({ night, brain, who, said, on: { trouble: (e) => console.log('TROUBLE', e.message) } }), m = r.times.model ?? {}; last = { said, reply: r.line }; turns++;
  console.log(`YOU  ${said}\n${PEOPLE[who].name.toUpperCase()}  [${r.feeling?.score ?? ''} ${r.feeling?.act ?? r.act} ${r.verdict.kind}] ${r.line}\n     trust ${before} -> ${night.trustOf(who)}${who !== 'sal' && door !== night.trust ? `, Sal ${door} -> ${night.trust}` : ''}${r.hint ? `  TOLD YOU (${r.hint.kind}${r.hint.lie ? ', a lie' : ''})` : ''}  gut ${t(r.times.feeling)}  first sentence ${t(r.times.firstSentence)}  read ${m.prompt_n ?? '?'} new, ${m.cache_n ?? '?'} kept`);
  if (night.over) { console.log(`     -> ${night.over} after ${turns} lines`); break; }
}
