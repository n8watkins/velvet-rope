// One player on the sidewalk: sound comes in, reactions and voices go out.
import { Night, NIGHTS } from './game.js';
import { takeTurn, whoButtsIn, buttIn } from './turn.js';
import { OTHERS, PEOPLE, deliveryFor } from './people.js';
import { calls } from './lines.js';

const pick = (l) => l[Math.floor(Math.random() * l.length)];

export class Session {
  constructor({ ears, brain, voice, send, sendSound, log = () => {}, random = Math.random }) {
    Object.assign(this, { brain, voice, send, sendSound, log, random }); this.heTalks = false; this.night = null; this.turn = null; this.cut = false; this.unanswered = null; this.clear();
    if (ears) this.ears = ears({
      start: ({ cutIn }) => this.listening(cutIn || this.turn),
      pause: () => this.send({ type: 'you-pause' }),
      nothing: () => this.send({ type: 'you-nothing' }),
      heard: (h) => this.answer(h.text, h),
      trouble: (e) => this.trouble(e),
    });
  }
  trouble(e) { this.log(`trouble: ${e.message}`); this.send({ type: 'trouble', message: e.message, ...(e.lasting && { lasting: true }) }); }

  // Everybody forgets you, and you are facing Sal.
  clear() { this.who = 'sal'; this.met = new Set(); this.aside = null; this.quietFor = 0; }

  start(options = {}) {
    this.turn?.abort(); this.turn = null; this.unanswered = null; this.cut = false; this.clear(); this.night = new Night(options); this.brain.forget(); this.ears?.clear();
    this.send({ type: 'night', ...this.night.view() }); this.greet();
  }

  // Enough to pick the same night up again after a reload.
  save() {
    const n = this.night; if (!n || n.over) return null;
    return { night: NIGHTS.indexOf(n.night), liar: n.liar, order: OTHERS.map((w) => n.knows[w]), s: n.save(), minds: this.brain.save(), who: this.who, met: [...this.met] };
  }
  resume({ night, liar, order, s, minds, who, met }) {
    this.clear(); this.night = new Night({ night: NIGHTS[night], liar, order }); this.night.restore(s); this.brain.forget(); this.brain.restore(minds); this.met = new Set(met);
    this.send({ type: 'night', ...this.night.view() }); this.who = who; if (who !== 'sal') this.send({ type: 'face', ...this.night.view(who) }); this.greet();
  }

  greet() {
    const { who } = this, p = PEOPLE[who], o = pick(this.met.has(who) ? p.again : p.openers); this.met.add(who); this.brain.opener(o.line, who);
    this.run(async (signal, say) => { this.send({ type: 'feeling', act: o.act, score: 0, ...this.night.view(who) }); say(o.line, o.act); });
  }

  // You walk over to somebody else. They speak first, unless you already did.
  face(who, { quiet = false } = {}) {
    if (!this.night || this.night.over || !PEOPLE[who] || who === this.who) return;
    this.interrupt(); this.cut = false; this.unanswered = null; this.aside = null; this.who = who;
    this.send({ type: 'face', ...this.night.view(who) });
    if (quiet) this.met.add(who); else { this.greet(); this.brain.getReady?.(who); }
  }

  // You opened your mouth. If they were talking, they stop.
  listening(stop = true) { this.aside = null; this.send({ type: 'you-start' }); if (stop) this.interrupt(); }

  sound(buffer) {
    if (!this.night || this.night.over || !this.ears) return;
    const i = new Int16Array(buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + (buffer.length & ~1))), f = new Float32Array(i.length);
    for (let k = 0; k < i.length; k++) f[k] = i[k] / 32768;
    this.ears.push(f, { heTalks: this.heTalks });
  }

  // You talked over them: they stop mid-word and remember that you did it. The whole line
  // is often sent long before it has been heard, so a finished turn can still be talking.
  interrupt() { if (!(this.turn || this.heTalks) || this.night?.over) return; this.turn?.abort(); this.turn = null; this.cut = this.voiced; this.heTalks = false; this.send({ type: 'hush' }); }

  answer(text, { tone = null, stopped = performance.now() } = {}) {
    if (!this.night || this.night.over || !text.trim()) return;
    this.aside = null; const other = calls(text, this.who);
    if (other) { this.send({ type: 'you-said', text, tone }); const only = text.trim().split(/\s+/).length <= 3; this.face(other, { quiet: !only }); if (only) return; }
    this.turn?.abort(); const interrupted = this.cut; this.cut = false;
    // You paused, then went on before he said a word: it was one thought. Take back
    // what the first half did and answer the whole of it.
    if (this.unanswered) { text = `${this.unanswered.text} ${text}`; this.night.restore(this.unanswered.before); this.brain.restore(this.unanswered.minds); }
    this.unanswered = { text, before: this.night.save(), minds: this.brain.save() };
    if (!other) this.send({ type: 'you-said', text, tone });
    const { who } = this;
    this.run(async (signal, say, times) => {
      let act = 'nod', mood = this.night.moodOf(who);
      const r = await takeTurn({
        night: this.night, brain: this.brain, who, said: text, tone, interrupted, signal,
        on: {
          feeling: (f) => { act = f.act; mood = f.mood; times.feeling = performance.now() - stopped; this.send({ type: 'feeling', ...f }); },
          sentence: (s) => { times.words ??= performance.now() - stopped; say(s, act, mood); },
          hint: (h) => this.send({ type: 'hint', ...h }),
          trouble: (e) => this.trouble(e),
        },
      });
      this.log(`you: ${text}${tone ? ` (${tone})` : ''}\n  ${who} [${r.feeling?.score ?? r.verdict.kind}]: ${r.line}`);
      const by = whoButtsIn({ night: this.night, who, result: r, quietFor: ++this.quietFor, random: this.random });
      if (by) this.aside = { who: by, to: who, said: text, reply: r.line };
    }, stopped);
  }

  // The last word has been heard and you have not started talking: somebody nearby may.
  chimeIn() {
    const a = this.aside; this.aside = null; if (!a || this.turn || this.ears?.talking || !this.night || this.night.over) return;
    this.quietFor = 0;
    this.run(async (signal, say) => {
      const line = await buttIn({ night: this.night, brain: this.brain, ...a, signal }).catch((e) => { if (signal.aborted) throw e; return null; }); if (!line || signal.aborted) return;
      this.log(`  (${a.who} butts in): ${line}`); this.send({ type: 'aside', who: a.who, act: pick(['laugh', 'smirk', 'point', 'nod']) }); say(line, 'smirk', this.night.moodOf(a.who), a.who);
    });
  }

  // Thinking and talking overlap: each sentence is voiced as soon as it exists.
  run(work, stopped = performance.now()) {
    const ctl = this.turn = new AbortController(), { signal } = ctl, times = {}; let queue = Promise.resolve(), first = true; this.voiced = false;
    const facing = this.who, say = (line, act, mood = this.night.moodOf(facing), who = facing) => {
      queue = queue.then(async () => {
        if (signal.aborted) return;
        this.send({ type: 'line', who, text: line });
        for await (const { pcm, rate } of this.voice.speak(line, { who, delivery: deliveryFor(who, mood, act), signal })) {
          if (signal.aborted) return;
          if (first) { first = false; this.heTalks = true; this.voiced = true; this.unanswered = null; times.voice = performance.now() - stopped; this.send({ type: 'times', ...round(times) }); this.log(`  ${JSON.stringify(round(times))}`); }
          this.sendSound(pcm, rate);
        }
      });
      // Cut off while the words are still coming, nobody is waiting on this yet. The
      // chain below still sees any real failure.
      queue.catch(() => {});
    };
    work(signal, say, times).then(() => queue).then(() => { if (!signal.aborted) { if (this.turn === ctl) this.turn = null; this.send({ type: 'said-all', ...this.night.view(facing) }); } })
      .catch((e) => { if (!signal.aborted) { this.trouble(e); this.turn = null; this.send({ type: 'said-all', ...this.night.view(facing) }); } });
  }
  // The browser knows when the last sound has really been heard.
  finishedTalking() { this.heTalks = false; this.chimeIn(); }
  end() { this.turn?.abort(); this.night = null; }
}
const round = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => typeof v === 'number').map(([k, v]) => [k, Math.round(v)]));
