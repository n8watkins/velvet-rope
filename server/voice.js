// Gives them voices. Two engines with one shape: speak(text, { who }) hands back sound in pieces.
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { existsSync } from 'node:fs';
import { Pronouncer } from './pronounce.js';
import { Deeper } from './deeper.js';
import { PEOPLE } from './people.js';
const sherpa = createRequire(import.meta.url)('sherpa-onnx-node');

const pcm16 = (f) => { const o = new Int16Array(f.length); for (let i = 0; i < f.length; i++) o[i] = Math.max(-1, Math.min(1, f[i])) * 32767; return o; };

// Qwen's voice model on the graphics card. Takes stage directions, streams as it goes.
export class QwenVoice {
  // voices: changes to how somebody sounds, such as { roxy: { qwen: 'vivian' } }.
  constructor({ url = 'http://127.0.0.1:8083', voices = {} } = {}) { this.url = url; this.voices = voices; this.name = 'qwen'; }
  async ready() { try { return (await fetch(`${this.url}/health`, { signal: AbortSignal.timeout(1500) })).ok; } catch { return false; } }
  async *speak(text, { who = 'sal', delivery, signal } = {}) {
    const v = { ...PEOPLE[who].voice, ...this.voices[who] }, r = await fetch(`${this.url}/v1/audio/speech`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, signal,
      body: JSON.stringify({ model: 'voice', input: text, response_format: 'pcm', stream_format: 'audio', options: { language: 'en', voice_id: v.qwen, instruct: delivery ?? '', max_tokens: 400 } }),
    });
    if (!r.ok) throw new Error(`The voice engine answered ${r.status}: ${(await r.text()).slice(0, 200)}`);
    const rate = Number(r.headers.get('x-audio-sample-rate')) || 24000, big = new Deeper({ rate, depth: v.depth, pace: v.pace }); let odd = Buffer.alloc(0);
    for await (const chunk of r.body) {
      const b = odd.length ? Buffer.concat([odd, chunk]) : Buffer.from(chunk), n = b.length & ~1; odd = b.subarray(n);
      if (!n) continue;
      const pcm = big.push(new Int16Array(b.buffer.slice(b.byteOffset, b.byteOffset + n))); if (pcm.length) yield { rate: big.outRate, pcm };
    }
    yield { rate: big.outRate, pcm: big.end() };
  }
}

// Kokoro on the processor: plainer, needs no graphics card. Slowed down for size.
export class KokoroVoice {
  constructor({ models, voices = {} }) {
    const d = join(models, 'kokoro'), f = (n) => join(d, n);
    if (!existsSync(f('voices.bin'))) throw new Error(`The backup voice is missing from ${d}. Run Setup again.`);
    this.name = 'kokoro'; this.voices = voices;
    this.tts = new sherpa.OfflineTts({ model: { kokoro: { model: f('model.onnx'), voices: f('voices.bin'), tokens: f('tokens.txt'), lexicon: f('lexicon-us-en.txt') }, numThreads: 4, provider: 'cpu', debug: 0 }, maxNumSentences: 1 });
    this.say = new Pronouncer(f('lexicon-us-en.txt'));
  }
  async ready() { return true; }
  async *speak(text, { who = 'sal', signal } = {}) {
    const v = { ...PEOPLE[who].voice, ...this.voices[who] };
    for (const part of pieces(text)) {
      if (signal?.aborted) return;
      const a = await this.tts.generateAsync({ text: part, enableExternalBuffer: true, generationConfig: new sherpa.GenerationConfig({ sid: v.kokoro, speed: 1.02 / v.deeper, phonemeCodepoints: [[...this.say.sentence(part)].map((c) => c.codePointAt(0))] }) });
      if (signal?.aborted) return;
      yield { rate: Math.round(a.sampleRate * v.deeper), pcm: pcm16(trim(a.samples)) };
    }
  }
}

// A long sentence is said in two breaths, so the first is ready sooner.
export function pieces(text) {
  if (text.length < 60) return [text];
  const cuts = [...text.matchAll(/[,;:]\s+/g)].map((m) => m.index + 1).filter((i) => i > 16 && i < text.length - 14);
  if (!cuts.length) return [text];
  const at = cuts.find((i) => i >= 24) ?? cuts[0]; return [text.slice(0, at).trim(), text.slice(at).trim()];
}
function trim(s) { let a = 0, b = s.length; while (a < b && Math.abs(s[a]) < 0.006) a++; while (b > a && Math.abs(s[b - 1]) < 0.004) b--; return s.subarray(Math.max(0, a - 480), Math.min(s.length, b + 1900)); }
