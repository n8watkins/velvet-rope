// Gets everything ready for the night: ears, brain, voice, and a warm-up for each.
import { loadHearing } from './ears.js';
import { QwenVoice, KokoroVoice } from './voice.js';
import { MODELS, settings, startBrain, startQwenVoice, hasQwenVoice } from './engines.js';

export async function openClub({ brain, step = () => {}, log = () => {}, want = process.env.VOICE ?? settings().voice ?? 'qwen' }) {
  step('Giving Sal his ears'); const hearing = loadHearing(MODELS); let voice;
  step('Waking Sal up'); await startBrain(brain);
  step('Warming up his voice');
  if (want === 'qwen' && hasQwenVoice()) {
    try { const q = new QwenVoice({ speaker: settings().speaker, depth: settings().depth }); await startQwenVoice(q); await say(q); voice = q; } catch (e) { log(`The Qwen voice did not start (${e.message}). Using the backup voice.`); }
  }
  if (!voice) { voice = new KokoroVoice({ models: MODELS }); await say(voice); }
  step('Telling him who he is'); await brain.warmUp();
  return { hearing, voice };
}
// The first line is always the slowest, so it is said to nobody.
async function say(voice) { for await (const _ of voice.speak('Evening. Password.', { delivery: 'deadpan and gruff' })); }
