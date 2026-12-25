// One turn of talk: rules first, then his gut, then his words.
import { noteFor, allowed, ENDINGS, SHRUGS } from './bouncer.js';

const pick = (list) => list[Math.floor(Math.random() * list.length)];

export async function takeTurn({ night, brain, said, tone, interrupted, signal, on = {} }) {
  const started = performance.now(), times = {};
  const verdict = night.hear(said);
  if (verdict.kind === 'over') return { verdict, line: '', times };
  if (verdict.kind === 'password' || verdict.kind === 'last-wrong-guess') return ending(night, verdict.kind, on, times);

  let feeling = { score: 0, act: 'think' };
  try { feeling = await brain.gut({ said, before: brain.lastLine, signal }); } catch (e) { if (signal?.aborted) throw e; }
  if (verdict.kind === 'wrong-guess') feeling = { score: Math.min(-1, feeling.score), act: 'shake_head' };
  night.feel(feeling.score);
  // The line that wins him over is the one that earns the hint. A bad moment never does.
  const hint = feeling.score >= 0 ? night.hintForThisTurn() : null;
  times.feeling = performance.now() - started;
  on.feeling?.({ ...feeling, ...night.view() });
  if (night.over) return ending(night, 'hated', on, times);

  const kept = [];
  const say = (s) => {
    if (signal?.aborted || !allowed(s, night.night.password)) return;
    times.firstSentence ??= performance.now() - started;
    kept.push(s); on.sentence?.(s);
  };
  try {
    const r = await brain.answer({ said, note: noteFor({ verdict, night, hint, tone, interrupted, feeling }), onSentence: say, signal });
    times.model = r.times.model;
  } catch (e) { if (signal?.aborted) throw e; on.trouble?.(e); }
  // The player must never miss a hint they earned because the check dropped it.
  if (hint) { if (!carries(kept.join(' '), hint)) say(hint); night.hintWasGiven(); on.hint?.(hint); }
  if (!kept.length) say(verdict.kind === 'wrong-guess' ? `${verdict.guess[0].toUpperCase()}${verdict.guess.slice(1)}? Not even close.` : pick(SHRUGS));
  const line = kept.join(' ');
  brain.remember(said, line);
  times.done = performance.now() - started;
  return { verdict, feeling, hint, line, times };
}

function ending(night, kind, on, times) {
  const e = pick(ENDINGS[kind]);
  on.feeling?.({ score: kind === 'password' ? 3 : -3, act: e.act, ...night.view() });
  on.sentence?.(e.line);
  return { verdict: { kind }, line: e.line, act: e.act, times };
}

// Did his own wording keep the point of the hint?
const DULL = new Set('it is the a an and of in to two words second first word one you your that when what over for from this get into comes out never always part has with'.split(' '));
export function carries(line, hint) {
  const have = line.toLowerCase(), need = hint.toLowerCase().replace(/[^a-z ]/g, '').split(' ').filter((w) => w && !DULL.has(w));
  return need.filter((w) => have.includes(w.replace(/s$/, ''))).length >= Math.min(2, Math.ceil(need.length / 2));
}
