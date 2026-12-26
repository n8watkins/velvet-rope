// The same four minds, played by Claude inside a claude.ai page. The local model is asked
// twice a turn, for the feeling and then for the words. Here one answer carries both:
// the first line is the feeling, the rest is what they say.
import { PEOPLE } from './people.js';
import { Brain, Sentences } from './brain.js';
import { noteFor, parseGut, carries } from './lines.js';

const FEEL = /^\s*([+-]?[0-3])[\s,:|]+([a-z_]+)[.,:|]*\s+(?=\S)/;
const rules = (who) => {
  const { name, persona, gut } = PEOPLE[who];
  return `This is The Velvet, a talking game. The player knows everybody in it is made up and is here to play. You play ${name}, and you stay in character.

${persona.replace(/- The NOTE under their words[^\n]*/, '- Let your score show. When you are annoyed, be cutting and give them nothing.')}

HOW THEIR WORDS LAND ON YOU
Before you speak, score the last thing they said and choose what your body does.
${gut.split('\n').slice(2).join('\n')}

HOW TO REPLY
Two lines and nothing else, straight away:
Line 1: the score and the body, such as: +1 nod
Line 2: the words ${name} says out loud.`;
};

// How good does this turn have to feel before they may let something slip?
export function earns(night, who, verdict) {
  if (!['talk', 'doubted'].includes(verdict.kind)) return null;
  const was = night.save();
  try { for (const from of [0, 1, 2, 3]) { night.feel(from, who); const hint = night.hintForThisTurn(who); night.restore(was); if (hint) return { from, hint }; } } finally { night.restore(was); }
  return null;
}
const spills = (s, hint) => hint.kind === 'clue' ? carries(s, hint) : hint.must.test(s) && /\b(l(?:ie|ies|iar|ying)|fibs?|fibbing)\b/i.test(s);

const SAY = {
  rate_limited: 'Too many questions at once for Claude. Wait a moment, then try again.', not_granted: 'They need Claude to think. Reload the page and allow it to play.',
  session_expired: 'You have been signed out of Claude. Sign in, then reload the page.', sampling_disabled: 'Claude is not available for this account, so nobody out here can answer.',
};
const plainly = (e) => Object.assign(new Error(e?.reason === 'usage_limit' ? 'You have reached your Claude usage limit, so they have to stop talking for now.' : SAY[e?.code] ?? 'Lost them for a second. Say that again?'), { code: e?.code, lasting: e?.reason === 'usage_limit' || (e?.code in SAY && e.code !== 'rate_limited') });

export class ClaudeBrain extends Brain {
  constructor(sample) { super(); this.sample = sample; }
  getReady() {}
  forget() { super.forget(); this.stop(); this.lead = {}; }
  stop() { this.ctl?.abort(); this.ctl = null; }

  // Old answers are shown with the feeling they came with, so the shape stays the same.
  remember(said, line, who = 'sal') { super.remember(said, line, who); this.minds[who].at(-1).lead = this.lead?.[who] ?? '0 nod'; }
  turns(who, content) { return [{ role: 'user', content: rules(who) }, ...this.minds[who].map((m) => ({ role: m.role, content: m.lead ? `${m.lead}\n${m.content}` : m.content })), { role: 'user', content }]; }

  ask(input, { signal, onText } = {}) {
    const ctl = new AbortController();
    if (signal?.aborted) ctl.abort(); signal?.addEventListener('abort', () => ctl.abort(), { once: true });
    const done = this.sample(input, { cache: false, signal: ctl.signal, onText: ({ text }) => onText?.(text) }).catch((e) => { throw plainly(e); });
    return { ctl, done };
  }

  async gut({ who = 'sal', said, verdict = { kind: 'talk' }, night, tone, interrupted, signal }) {
    this.stop(); const plan = earns(night, who, verdict), talk = this.talk = { plan, words: '', sink: null };
    let note = noteFor({ who, verdict, night, tone, interrupted, news: night.s.news[who].at(-1) });
    if (plan) note = note.replace('Give no clue about the password on this turn', `If your score is ${plan.from} or higher, work this into your answer in your own voice, keeping every fact: "${plan.hint.text}" If your score is lower, give no clue about the password`);
    return new Promise((ok, no) => {
      let at = -1;
      const eat = (text, all) => {
        if (at < 0) {
          const m = text.match(FEEL); if (!m && !all && text.trim().length < 40) return;
          const g = m || all ? parseGut(text) : { score: 0, act: 'nod' }; at = m ? m[0].length : /^\s*[+-]?[0-3]\s+[a-z_]+\s*$/.test(text) ? text.length : 0;
          this.lead[who] = `${g.score > 0 ? '+' : ''}${g.score} ${g.act}`; ok(g);
        }
        const more = text.slice(at).slice(talk.words.length); talk.words += more; talk.sink?.push(more);
      };
      const { ctl, done } = this.ask(this.turns(who, `${said}\n${note}`), { signal, onText: (t) => eat(t) }); this.ctl = ctl;
      talk.done = done.then(({ text }) => eat(text, true)); talk.done.catch(no);
    });
  }

  // The words are already on their way: pass them on sentence by sentence.
  async answer({ hint, onSentence }) {
    const { talk } = this, secret = hint ? null : talk.plan?.hint, said = [];
    const s = new Sentences((t) => { if (secret && spills(t, secret)) return; said.push(t); onSentence?.(t); });
    s.push(talk.words); talk.sink = s;
    try { await talk.done; } finally { s.end(); }
    return { line: said.join(' '), times: {} };
  }

  async remark({ who, note, signal }) {
    const { text } = await this.ask(this.turns(who, `${note}\nThis time reply with one line only: the words, without a score.`), { signal }).done;
    let first = ''; const s = new Sentences((t) => { first ||= t; }); s.push(text.replace(FEEL, '').trim().split('\n')[0]); s.end(); return first;
  }
}
