// One player at the rope: sound comes in, Sal's reactions and voice go out.
import { Night } from './game.js';
import { Ears } from './ears.js';
import { takeTurn } from './turn.js';
import { OPENERS, deliveryFor } from './bouncer.js';

const pick = (l) => l[Math.floor(Math.random() * l.length)];

export class Session {
  constructor({ hearing, brain, voice, send, sendSound, log = () => {} }) {
    Object.assign(this, { brain, voice, send, sendSound, log }); this.heTalks = false; this.night = null; this.turn = null; this.cut = false; this.unanswered = null;
    if (hearing) this.ears = new Ears(hearing, {
      start: ({ cutIn }) => { this.send({ type: 'you-start' }); if (cutIn || this.turn) this.interrupt(); },
      pause: () => this.send({ type: 'you-pause' }),
      nothing: () => this.send({ type: 'you-nothing' }),
      heard: (h) => this.answer(h.text, h),
      trouble: (e) => this.trouble(e),
    });
  }
  trouble(e) { this.log(`trouble: ${e.message}`); this.send({ type: 'trouble', message: e.message }); }

  start({ night } = {}) {
    this.turn?.abort(); this.turn = null; this.unanswered = null; this.cut = false; this.night = new Night({ night }); this.brain.forget(); this.ears?.clear();
    this.send({ type: 'night', ...this.night.view() });
    const o = pick(OPENERS); this.brain.opener(o.line);
    this.run(async (signal, say) => { this.send({ type: 'feeling', act: o.act, score: 0, ...this.night.view() }); say(o.line, o.act); });
  }

  sound(buffer) {
    if (!this.night || this.night.over || !this.ears) return;
    const i = new Int16Array(buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + (buffer.length & ~1))), f = new Float32Array(i.length);
    for (let k = 0; k < i.length; k++) f[k] = i[k] / 32768;
    this.ears.push(f, { heTalks: this.heTalks });
  }

  // You talked over him: he stops mid-word and remembers that you did it.
  interrupt() { if (!this.turn || this.night?.over) return; this.turn.abort(); this.turn = null; this.cut = this.voiced; this.heTalks = false; this.send({ type: 'hush' }); }

  answer(text, { tone = null, stopped = performance.now() } = {}) {
    if (!this.night || this.night.over || !text.trim()) return;
    this.turn?.abort(); const interrupted = this.cut; this.cut = false;
    // You paused, then went on before he said a word: it was one thought. Take back
    // what the first half did and answer the whole of it.
    if (this.unanswered) { text = `${this.unanswered.text} ${text}`; this.night.restore(this.unanswered.before); this.brain.history = this.unanswered.history; }
    this.unanswered = { text, before: this.night.save(), history: [...this.brain.history] };
    this.send({ type: 'you-said', text, tone });
    this.run(async (signal, say, times) => {
      let act = 'nod', mood = this.night.mood;
      const r = await takeTurn({
        night: this.night, brain: this.brain, said: text, tone, interrupted, signal,
        on: {
          feeling: (f) => { act = f.act; mood = f.mood; times.feeling = performance.now() - stopped; this.send({ type: 'feeling', ...f }); },
          sentence: (s) => { times.words ??= performance.now() - stopped; say(s, act, mood); },
          hint: (h) => this.send({ type: 'hint', text: h, ...this.night.view() }),
          trouble: (e) => this.trouble(e),
        },
      });
      this.log(`you: ${text}${tone ? ` (${tone})` : ''}\n  sal [${r.feeling?.score ?? r.verdict.kind}]: ${r.line}`);
    }, stopped);
  }

  // Thinking and talking overlap: each sentence is voiced as soon as it exists.
  run(work, stopped = performance.now()) {
    const ctl = this.turn = new AbortController(), { signal } = ctl, times = {}; let queue = Promise.resolve(), first = true; this.voiced = false;
    const say = (line, act, mood = this.night.mood) => {
      queue = queue.then(async () => {
        if (signal.aborted) return;
        this.send({ type: 'line', text: line });
        for await (const { pcm, rate } of this.voice.speak(line, { delivery: deliveryFor(mood, act), signal })) {
          if (signal.aborted) return;
          if (first) { first = false; this.heTalks = true; this.voiced = true; this.unanswered = null; times.voice = performance.now() - stopped; this.send({ type: 'times', ...round(times) }); this.log(`  ${JSON.stringify(round(times))}`); }
          this.sendSound(pcm, rate);
        }
      });
      // Cut off while the words are still coming, nobody is waiting on this yet. The
      // chain below still sees any real failure.
      queue.catch(() => {});
    };
    work(signal, say, times).then(() => queue).then(() => { if (!signal.aborted) { this.send({ type: 'said-all', ...this.night.view() }); if (this.turn === ctl) this.turn = null; } })
      .catch((e) => { if (!signal.aborted) { this.trouble(e); this.send({ type: 'said-all', ...this.night.view() }); this.turn = null; } });
  }
  // The browser knows when the last sound has really been heard.
  finishedTalking() { this.heTalks = false; }
  end() { this.turn?.abort(); this.night = null; }
}
const round = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => typeof v === 'number').map(([k, v]) => [k, Math.round(v)]));
