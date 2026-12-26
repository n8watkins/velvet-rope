// One turn of talk: rules first, then the gut, then the words.
import { EVERYONE, PEOPLE, ENDINGS } from './people.js';
import { noteFor, allowed, carries, buttInNote } from './lines.js';

const pick = (list) => list[Math.floor(Math.random() * list.length)];
const NO_BELL = ["Don't tell me, tell Sal. He's the one with the bell in his ear.", 'Could be, could be not. Only Sal can take a guess.', "I couldn't tell you. Go try it on Sal."];

export async function takeTurn({ night, brain, who = 'sal', said, tone, interrupted, signal, on = {} }) {
  const started = performance.now(), times = {};
  const verdict = night.hear(said, who);
  if (verdict.kind === 'over') return { verdict, line: '', times };
  if (verdict.kind === 'password' || verdict.kind === 'last-wrong-guess') return ending(night, verdict.kind, on, times);

  let feeling = { score: 0, act: 'think' };
  try { feeling = await brain.gut({ who, said, before: brain.lastLine(who), signal, verdict, night, tone, interrupted }); } catch (e) { if (signal?.aborted) throw e; }
  // What the rules know beats what the gut thinks.
  if (verdict.kind === 'wrong-guess') feeling = { score: Math.min(-1, feeling.score), act: 'shake_head' };
  if (verdict.kind === 'not-to-me') feeling = { score: 0, act: 'shrug' };
  if (verdict.kind === 'caught') feeling = { score: 1, act: 'busted' };
  if (verdict.kind === 'wrongly-accused') feeling = { score: -2, act: 'cross_arms' };
  if (verdict.kind === 'doubted') feeling = { score: Math.max(0, feeling.score), act: verdict.lie ? 'fidget' : 'lean_in' };
  night.feel(feeling.score, who);
  // The line that wins them over is the one that earns the hint. A bad moment never does.
  const hint = feeling.score >= 0 && ['talk', 'doubted'].includes(verdict.kind) ? night.hintForThisTurn(who) : null;
  // The body tells on a liar. Somebody telling the truth leans in and looks at you.
  if (hint?.kind === 'clue') feeling = { ...feeling, act: hint.lie ? 'fidget' : 'lean_in' };
  times.feeling = performance.now() - started;
  on.feeling?.({ ...feeling, ...night.view(who) });
  if (night.over) return ending(night, 'hated', on, times);

  const kept = [];
  const say = (s) => {
    if (signal?.aborted || !allowed(s, night.night.password)) return;
    times.firstSentence ??= performance.now() - started;
    kept.push(s); on.sentence?.(s);
  };
  try {
    const r = await brain.answer({ who, said, hint, note: noteFor({ who, verdict, night, hint, tone, interrupted, feeling, news: night.newsFor(who) }), onSentence: say, signal });
    times.model = r.times?.model;
  } catch (e) { if (signal?.aborted) throw e; on.trouble?.(e); }
  // The player must never miss a hint they earned because the check dropped it.
  const point = hint ?? (verdict.kind === 'caught' ? { kind: 'clue', who, text: verdict.clue, caught: true } : null);
  if (point && !carries(kept.join(' '), point)) say(point.text);
  if (hint) night.hintWasGiven(hint);
  if (point) on.hint?.({ kind: point.kind, from: who, about: point.about, text: point.text, caught: point.caught });
  if (!kept.length) say(verdict.kind === 'wrong-guess' ? `${verdict.guess[0].toUpperCase()}${verdict.guess.slice(1)}? Not even close.` : verdict.kind === 'not-to-me' ? pick(NO_BELL) : pick(PEOPLE[who].shrugs));
  const line = kept.join(' ');
  brain.remember(said, line, who);
  times.done = performance.now() - started;
  return { verdict, feeling, hint, line, times };
}

function ending(night, kind, on, times) {
  const e = pick(ENDINGS[kind]);
  on.feeling?.({ score: kind === 'password' ? 3 : -3, act: e.act, ...night.view('sal') });
  on.sentence?.(e.line);
  return { verdict: { kind }, line: e.line, act: e.act, times };
}

// Would anybody nearby say something about that? Mostly when it was good, bad or a
// wrong guess, and never on top of a clue.
export function whoButtsIn({ night, who, result, quietFor, random = Math.random }) {
  if (night.over || !result?.line || result.hint || result.verdict.kind === 'caught' || quietFor < 3) return null;
  const odds = result.verdict.kind === 'wrong-guess' ? 0.75 : Math.abs(result.feeling?.score ?? 0) >= 2 ? 0.45 : 0.12;
  if (random() >= odds) return null;
  const near = EVERYONE.filter((w) => w !== who); return near[Math.floor(random() * near.length)];
}
export async function buttIn({ night, brain, who, to, said, reply, signal }) {
  const line = await brain.remark({ who, note: buttInNote({ to, said, reply }), signal });
  if (!line || !allowed(line, night.night.password)) return null;
  brain.remember(`(You overheard somebody say to ${PEOPLE[to].name}: ${said})`, line, who); return line;
}
