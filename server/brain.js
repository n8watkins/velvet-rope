// Talks to the local Qwen model (llama-server) and hands back the feeling the
// moment it is known, then the words sentence by sentence. One model plays everybody,
// but each person has their own instructions, memory and place in the model's cache.
import { EVERYONE, PEOPLE } from './people.js';
import { GUT_GRAMMAR, LINE_GRAMMAR, parseGut, tidy } from './lines.js';

const REMEMBERED_TURNS = 10, GUT_SLOT = EVERYONE.length;
export const SLOTS = EVERYONE.length + 1, WORDS_PER_SLOT = 3072;

// Cut streamed text into pieces worth sending to the voice. The first piece may be
// short, so he starts talking sooner.
export class Sentences {
  constructor(emit) { this.emit = emit; this.buffer = ''; this.count = 0; }
  push(text) {
    this.buffer += text;
    for (;;) {
      const m = this.buffer.match(/^([\s\S]*?[.!?…]+)(\s+)(?=\S)/);
      if (!m) return;
      const piece = m[1];
      if (piece.trim().length < (this.count ? 14 : 6) || /\b(?:Mr|Mrs|Ms|Dr|St|Jr|D|J)\.$/.test(piece)) {
        // Too short to say alone: look for the next sentence end instead.
        const later = this.buffer.slice(m[0].length).match(/^([\s\S]*?[.!?…]+)(\s+)(?=\S)/);
        if (!later) return;
        this.say(this.buffer.slice(0, m[0].length + later[1].length));
        this.buffer = this.buffer.slice(m[0].length + later[0].length);
        continue;
      }
      this.say(piece);
      this.buffer = this.buffer.slice(m[0].length);
    }
  }
  end() {
    // Cut off by the length limit halfway through a sentence: that part is better unsaid.
    const whole = this.buffer.match(/^[\s\S]*[.!?…]["')]*/)?.[0] ?? (this.count ? '' : this.buffer);
    if (whole.trim()) this.say(whole);
    this.buffer = '';
  }
  say(s) { const t = tidy(s); if (/[a-z0-9]/i.test(t)) { this.count++; this.emit(t); } }
}

export class Brain {
  constructor({ url = 'http://127.0.0.1:8081', fetch: f = fetch } = {}) {
    this.url = url;
    this.fetch = f;
    this.forget();
  }

  async ready() {
    try { return (await this.fetch(`${this.url}/health`, { signal: AbortSignal.timeout(1500) })).ok; } catch { return false; }
  }

  body(messages, extra = {}) {
    return {
      messages, stream: true, cache_prompt: true, grammar: LINE_GRAMMAR, max_tokens: 80,
      temperature: 0.8, top_p: 0.9, top_k: 40, repeat_penalty: 1.05,
      chat_template_kwargs: { enable_thinking: false }, ...extra,
    };
  }

  async post(body, signal) {
    const r = await this.fetch(`${this.url}/v1/chat/completions`, { method: 'POST', headers: { 'content-type': 'application/json' }, signal, body: JSON.stringify(body) });
    if (!r.ok) throw new Error(`The Qwen model answered ${r.status}: ${(await r.text()).slice(0, 200)}`);
    return r;
  }

  // Reads everybody's instructions once, so nobody's first answer waits for them.
  async warmUp() {
    for (const who of EVERYONE) {
      const r = await this.post(this.body([{ role: 'system', content: PEOPLE[who].persona }, { role: 'user', content: 'Good evening.' }], { stream: false, max_tokens: 4, id_slot: EVERYONE.indexOf(who) }));
      await r.arrayBuffer();
    }
    await this.gut({ said: 'Good evening.' });
  }
  // You are walking over: load this person's gut feeling before you open your mouth.
  getReady(who) { if (this.gutOf !== who) this.gut({ who, said: 'Good evening.' }).catch(() => {}); }

  // How the words land, before anything is said back.
  async gut({ who = 'sal', said, before, signal }) {
    const started = performance.now(); this.gutOf = who;
    const content = `${before ? `${PEOPLE[who].name} had just said: ${before}\n` : ''}Stranger: ${said}`;
    const r = await this.post(this.body([{ role: 'system', content: PEOPLE[who].gut }, { role: 'user', content }], { stream: false, grammar: GUT_GRAMMAR, max_tokens: 10, temperature: 0.2, id_slot: GUT_SLOT }), signal);
    const j = await r.json();
    return { ...parseGut(j.choices[0].message.content), ms: performance.now() - started };
  }

  lastLine(who = 'sal') { return this.minds[who].at(-1)?.content; }
  forget() { this.minds = Object.fromEntries(EVERYONE.map((w) => [w, []])); }
  save() { return Object.fromEntries(EVERYONE.map((w) => [w, [...this.minds[w]]])); }
  restore(saved) { this.minds = Object.fromEntries(EVERYONE.map((w) => [w, [...saved[w]]])); }
  // What they said first, so the chat starts where the player heard it start.
  opener(line, who = 'sal') { this.remember(this.minds[who].length ? '(They come back to you.)' : PEOPLE[who].walksUp, line, who); }

  remember(said, replied, who = 'sal') {
    const mind = this.minds[who]; mind.push({ role: 'user', content: said }, { role: 'assistant', content: replied });
    // Drop the oldest half at once: trimming one turn at a time would change the
    // start of the prompt every turn and throw away the model's cached reading.
    if (mind.length > REMEMBERED_TURNS * 2) mind.splice(0, REMEMBERED_TURNS);
  }

  messages(who, content) { return [{ role: 'system', content: PEOPLE[who].persona }, ...this.minds[who], { role: 'user', content }]; }

  async answer({ who = 'sal', said, note, onSentence, signal }) {
    const started = performance.now(), times = {};
    const r = await this.post(this.body(this.messages(who, `${said}\n${note}`), { id_slot: EVERYONE.indexOf(who) }), signal);
    let raw = '';
    const sentences = new Sentences((s) => { times.firstSentence ??= performance.now() - started; onSentence?.(s); });
    for await (const delta of deltas(r.body)) {
      if (delta.timings) { times.model = delta.timings; continue; }
      times.firstWord ??= performance.now() - started;
      raw += delta;
      sentences.push(delta);
    }
    sentences.end();
    times.done = performance.now() - started;
    // Notes are left out of memory: old ones would keep steering them. The caller
    // stores what was really said, after the last check.
    return { line: tidy(raw), times };
  }

  // One remark from somebody who was only listening.
  async remark({ who, note, signal }) {
    const r = await this.post(this.body(this.messages(who, note), { stream: false, max_tokens: 36, id_slot: EVERYONE.indexOf(who) }), signal), j = await r.json();
    let first = ''; const s = new Sentences((t) => { first ||= t; }); s.push(j.choices[0].message.content); s.end(); return first;
  }
}

async function* deltas(stream) {
  const decoder = new TextDecoder();
  let buffer = '';
  for await (const chunk of stream) {
    buffer += decoder.decode(chunk, { stream: true });
    let end;
    while ((end = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, end).trim();
      buffer = buffer.slice(end + 1);
      if (!line.startsWith('data:')) continue;
      const data = line.slice(5).trim();
      if (data === '[DONE]') return;
      const j = JSON.parse(data);
      if (j.timings) yield { timings: j.timings };
      if (j.error) throw new Error(j.error.message ?? 'The Qwen model stopped');
      const text = j.choices?.[0]?.delta?.content;
      if (text) yield text;
    }
  }
}
