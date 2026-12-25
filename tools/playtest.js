// Plays a typed conversation against the real model: no microphone, no voice.
//   node tools/playtest.js [url] < lines.txt
import { readFileSync } from 'node:fs';
import { Night, NIGHTS } from '../server/game.js';
import { Brain } from '../server/brain.js';
import { takeTurn } from '../server/turn.js';

const brain = new Brain({ url: process.argv[2] }), night = new Night({ night: NIGHTS[0] });
await brain.warmUp();
for (const said of readFileSync(0, 'utf8').split('\n').filter(Boolean)) {
  const before = night.trust, r = await takeTurn({ night, brain, said, on: { trouble: (e) => console.log('TROUBLE', e.message) } });
  const m = r.times.model ?? {}, t = (n) => `${Math.round(n ?? 0)}ms`;
  console.log(`YOU  ${said}\nSAL  [${r.feeling?.score ?? r.verdict.kind} ${r.feeling?.act ?? r.act}] ${r.line}\n     trust ${before} -> ${night.trust}${r.hint ? '  HINT EARNED' : ''}  gut ${t(r.times.feeling)}  first sentence ${t(r.times.firstSentence)}  read ${m.prompt_n ?? '?'} new, ${m.cache_n ?? '?'} kept`);
  if (night.over) { console.log(`     -> ${night.over}`); break; }
}
