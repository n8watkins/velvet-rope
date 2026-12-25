// Talks to the local Qwen model (llama-server) and hands back the feeling the
// moment it is known, then the words sentence by sentence.
import { PERSONA, GUT, GUT_GRAMMAR, LINE_GRAMMAR, parseGut, tidy } from './bouncer.js';

const REMEMBERED_TURNS = 12;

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
    this.history = [];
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

  // Reads both sets of instructions once, so the first real answer doesn't wait for them.
  async warmUp() {
    await this.gut({ said: 'Good evening.' });
    const r = await this.post(this.body([{ role: 'system', content: PERSONA }, { role: 'user', content: 'Good evening.' }], { stream: false, max_tokens: 4, id_slot: 0 }));
    await r.arrayBuffer();
  }

  // How the words land, before he says anything. Slot 1 keeps these instructions loaded.
  async gut({ said, before, signal }) {
    const started = performance.now();
    const content = `${before ? `Sal had just said: ${before}\n` : ''}Stranger: ${said}`;
    const r = await this.post(this.body([{ role: 'system', content: GUT }, { role: 'user', content }], { stream: false, grammar: GUT_GRAMMAR, max_tokens: 10, temperature: 0.2, id_slot: 1 }), signal);
    const j = await r.json();
    return { ...parseGut(j.choices[0].message.content), ms: performance.now() - started };
  }

  get lastLine() { return this.history.at(-1)?.content; }
  forget() { this.history = []; }
  // What he said first, so the chat starts where the player heard it start.
  opener(line) { this.history = [{ role: 'user', content: '(Somebody walks up to the rope.)' }, { role: 'assistant', content: line }]; }

  remember(said, replied) {
    this.history.push({ role: 'user', content: said }, { role: 'assistant', content: replied });
    // Drop the oldest half at once: trimming one turn at a time would change the
    // start of the prompt every turn and throw away the model's cached reading.
    if (this.history.length > REMEMBERED_TURNS * 2) this.history.splice(0, REMEMBERED_TURNS);
  }

  async answer({ said, note, onSentence, signal }) {
    const started = performance.now(), times = {};
    const user = { role: 'user', content: `${said}\n${note}` };
    const r = await this.post(this.body([{ role: 'system', content: PERSONA }, ...this.history, user], { id_slot: 0 }), signal);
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
    // Notes are left out of memory: old ones would keep steering him. The caller
    // stores what he really said, after the last check.
    return { line: tidy(raw), times };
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
