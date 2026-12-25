// Listens to the microphone: when you start, when you stop, what you said and how.
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { existsSync, readdirSync } from 'node:fs';
const sherpa = createRequire(import.meta.url)('sherpa-onnx-node');

const RATE = 16000, WINDOW = 512, PRE_ROLL = 10; // windows kept from before speech was noticed
const GUESS_AFTER = 0.22, SURE_AFTER = 0.5;      // seconds of silence: start working / be certain
const CUT_IN = 0.36;                             // seconds of talking over him before he stops

export function loadHearing(models) {
  const dir = join(models, 'ears'), find = (re) => join(dir, readdirSync(dir).find((f) => re.test(f)) ?? '');
  if (!existsSync(join(dir, 'tokens.txt'))) throw new Error(`The hearing model is missing from ${dir}. Run Setup again.`);
  const recognizer = new sherpa.OfflineRecognizer({
    featConfig: { sampleRate: RATE, featureDim: 80 },
    modelConfig: { transducer: { encoder: find(/^encoder.*\.onnx$/), decoder: find(/^decoder.*\.onnx$/), joiner: find(/^joiner.*\.onnx$/) }, tokens: join(dir, 'tokens.txt'), modelType: 'nemo_transducer', numThreads: 4, provider: 'cpu', debug: 0 },
  });
  return { recognizer, vadModel: join(models, 'silero_vad.onnx') };
}

export async function transcribe(recognizer, samples) {
  // Quiet talkers are brought up to a normal level first.
  let peak = 0; for (const v of samples) peak = Math.max(peak, Math.abs(v));
  const gain = peak > 0.001 ? Math.min(12, 0.7 / peak) : 1, louder = samples.map((v) => v * gain);
  const stream = recognizer.createStream(); stream.acceptWaveform({ sampleRate: RATE, samples: louder });
  await recognizer.decodeAsync(stream);
  return recognizer.getResult(stream).text.trim();
}

export class Ears {
  constructor({ recognizer, vadModel }, on) {
    this.recognizer = recognizer; this.on = on; this.rest = new Float32Array(0);
    this.vad = new sherpa.Vad({ sileroVad: { model: vadModel, threshold: 0.5, minSpeechDuration: 0.12, minSilenceDuration: 0.12, windowSize: WINDOW, maxSpeechDuration: 30 }, sampleRate: RATE, numThreads: 1, provider: 'cpu', debug: 0 }, 40);
    this.usual = null; this.clear();
  }
  clear() { this.before = []; this.heard = []; this.silence = 0; this.talking = false; this.told = false; this.draft = null; this.voiced = 0; }

  // heTalks: his voice is playing, so a cough or an echo must not cut him off.
  push(samples, { heTalks = false } = {}) {
    const all = new Float32Array(this.rest.length + samples.length); all.set(this.rest); all.set(samples, this.rest.length);
    let i = 0; for (; i + WINDOW <= all.length; i += WINDOW) this.window(all.slice(i, i + WINDOW), heTalks);
    this.rest = all.slice(i);
  }

  window(w, heTalks) {
    this.vad.acceptWaveform(w); while (!this.vad.isEmpty()) this.vad.pop();
    const speech = this.vad.isDetected(), sec = WINDOW / RATE;
    if (!this.talking) {
      this.before.push(w); if (this.before.length > PRE_ROLL) this.before.shift();
      if (!speech) return;
      this.talking = true; this.heard = this.before; this.before = []; this.silence = 0; this.voiced = 0; this.told = false;
    } else this.heard.push(w);
    if (speech) {
      this.voiced += sec; this.silence = 0; this.draft = null; // still going: forget the early guess
      if (!this.told && this.voiced >= (heTalks ? CUT_IN : 0.06)) { this.told = true; this.on.start?.({ cutIn: heTalks }); }
      return;
    }
    this.silence += sec;
    if (!this.told) { if (this.silence > 0.3) this.clear(); return; }
    // Start reading the words early, use them only if the silence holds.
    if (!this.draft && this.silence >= GUESS_AFTER) { this.draft = { at: performance.now(), text: transcribe(this.recognizer, join32(this.heard)) }; this.on.pause?.(); }
    if (this.silence >= SURE_AFTER) this.finish();
  }

  async finish() {
    const { draft, heard, voiced, silence } = this, samples = join32(heard); this.clear();
    const stopped = performance.now() - silence * 1000;
    try {
      const text = await draft.text;
      if (!/[a-z0-9]/i.test(text)) return this.on.nothing?.();
      this.on.heard?.({ text, tone: this.tone(samples, text, voiced), stopped, ready: performance.now() });
    } catch (e) { this.on.trouble?.(e); }
  }

  // How it was said, compared with how this person usually sounds.
  tone(samples, text, voiced) {
    const frames = []; for (let i = 0; i + 320 <= samples.length; i += 320) { let e = 0; for (let k = 0; k < 320; k++) e += samples[i + k] ** 2; frames.push(Math.sqrt(e / 320)); }
    const loud = frames.toSorted((a, b) => b - a).slice(0, Math.max(3, frames.length >> 2)), db = 20 * Math.log10(loud.reduce((a, b) => a + b, 0) / loud.length + 1e-6);
    const words = text.split(/\s+/).length, pace = words / Math.max(0.3, voiced), notes = [];
    if (this.usual !== null) { if (db > this.usual + 7) notes.push('much louder than before, almost shouting'); else if (db < this.usual - 8) notes.push('very quietly, almost a whisper'); }
    this.usual = this.usual === null ? db : this.usual * 0.7 + db * 0.3;
    if (words >= 5 && pace > 5.8) notes.push('in a rush'); if (words >= 4 && pace < 1.5) notes.push('slowly, dragging the words');
    let quiet = 0, longest = 0; const floor = loud[loud.length - 1] * 0.08; for (const f of frames.slice(PRE_ROLL * 2, -20)) { quiet = f < floor ? quiet + 0.02 : 0; longest = Math.max(longest, quiet); }
    if ((text.match(/\b(um+|uh+|er+|hmm+)\b/gi) ?? []).length >= 2 || longest > 0.75) notes.push('hesitating, not sure of themselves');
    return notes.join(', ') || null;
  }
}
const join32 = (parts) => { const out = new Float32Array(parts.reduce((n, p) => n + p.length, 0)); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out; };
