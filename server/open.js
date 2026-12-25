// Gets everything ready for the night: ears, brain, voice, and a warm-up for each.
import { loadHearing } from './ears.js';
import { QwenVoice, KokoroVoice } from './voice.js';
import { MODELS, settings, startBrain, startQwenVoice, hasQwenVoice } from './engines.js';

export async function openClub({ brain, step = () => {}, log = () => {}, want = process.env.VOICE ?? settings().voice ?? 'qwen' }) {
  step('Giving everybody ears'); const hearing = loadHearing(MODELS); let voice;
  step('Waking everybody up'); await startBrain(brain);
  step('Warming up their voices'); const voices = myVoices();
  if (want === 'qwen' && hasQwenVoice()) {
    try { const q = new QwenVoice({ voices }); await startQwenVoice(q); await say(q); voice = q; } catch (e) { log(`The Qwen voice did not start (${e.message}). Using the backup voice.`); }
  }
  if (!voice) { voice = new KokoroVoice({ models: MODELS, voices }); await say(voice); }
  step('Telling them who they are'); await brain.warmUp();
  return { hearing, voice };
}
// Changes from settings.json. speaker and depth on their own are Sal's.
function myVoices() { const { voices = {}, speaker, depth } = settings(), sal = { ...(speaker && { qwen: speaker }), ...(depth && { depth }), ...voices.sal }; return { ...voices, sal }; }
// The first line is always the slowest, so it is said to nobody.
async function say(voice) { for await (const _ of voice.speak('Evening. Password.', { delivery: 'deadpan and gruff' })); }
