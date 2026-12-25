// Starts the programs that do the heavy lifting and waits until they answer.
import { spawn } from 'node:child_process';
import { createWriteStream, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SLOTS, WORDS_PER_SLOT } from './brain.js';

export const ROOT = fileURLToPath(new URL('..', import.meta.url));
export const MODELS = join(ROOT, 'models');
const exe = process.platform === 'win32' ? '.exe' : '';
const BRAIN = join(ROOT, 'engines', 'llama', `llama-server${exe}`), VOICE = join(ROOT, 'engines', 'audio', `audiocpp_server${exe}`);
export const files = { brainModel: join(MODELS, 'brain.gguf'), voiceModel: join(MODELS, 'voice.gguf') };
const SETTINGS = join(ROOT, 'settings.json');
export const settings = () => { try { return JSON.parse(readFileSync(SETTINGS, 'utf8')); } catch { return {}; } };
export const saveSettings = (more) => writeFileSync(SETTINGS, `${JSON.stringify({ ...settings(), ...more }, null, 2)}\n`);

const running = [];
function run(name, file, args) {
  mkdirSync(join(ROOT, 'logs'), { recursive: true }); const log = createWriteStream(join(ROOT, 'logs', `${name}.log`));
  const child = spawn(file, args, { cwd: dirname(file), windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  child.stdout.pipe(log); child.stderr.pipe(log); child.on('error', () => {}); running.push(child); return child;
}
export const stopEngines = () => { for (const c of running) c.kill(); };
process.on('exit', stopEngines); for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => process.exit(0));

async function waitFor(what, child, name, seconds) {
  for (const end = Date.now() + seconds * 1000; Date.now() < end;) { if (await what.ready()) return; if (child?.exitCode !== null && child) throw new Error(`${name} stopped while starting. Its last words are in the logs folder.`); await new Promise((r) => setTimeout(r, 300)); }
  throw new Error(`${name} did not start within ${seconds} seconds. See the logs folder.`);
}

export async function startBrain(brain) {
  if (await brain.ready()) return;
  if (!existsSync(BRAIN) || !existsSync(files.brainModel)) throw new Error('The Qwen brain is missing. Run Setup first.');
  const port = new URL(brain.url).port, s = settings();
  const child = run('brain', BRAIN, ['-m', files.brainModel, '--host', '127.0.0.1', '--port', port, '-c', String(SLOTS * WORDS_PER_SLOT), '-np', String(SLOTS), '-ngl', '99', '--no-webui', ...(s.brainArgs ?? [])]);
  await waitFor(brain, child, 'The Qwen brain', 180);
}
export const hasQwenVoice = () => existsSync(VOICE) && existsSync(files.voiceModel);
export async function startQwenVoice(voice) {
  if (await voice.ready()) return;
  const port = Number(new URL(voice.url).port), config = join(ROOT, 'engines', 'voice-server.json');
  writeFileSync(config, JSON.stringify({ host: '127.0.0.1', port, backend: settings().voiceBackend ?? 'vulkan', lazy_load: false, max_loaded_models: 1, models: [{ id: 'voice', family: 'qwen3_tts', path: files.voiceModel.replaceAll('\\', '/'), task: 'tts', mode: 'streaming' }] }, null, 2));
  const child = run('voice', VOICE, ['--config', config, '--no-ui']); await waitFor(voice, child, 'The Qwen voice', 180);
}
