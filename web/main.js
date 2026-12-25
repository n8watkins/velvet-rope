// The player's side: microphone in, Sal out, and everything on screen.
import { Stage, hit } from './stage.js';
import { Music } from './music.js';
import { Voice, openMic } from './sound.js';

const $ = (id) => document.getElementById(id), body = document.body, wait = (ms) => new Promise((r) => setTimeout(r, ms));
const MOOD = { hostile: 'Sal wants you gone', suspicious: 'Sal doesn’t trust you', neutral: 'Sal hasn’t made up his mind', warm: 'Sal is warming up to you', friendly: 'Sal likes you', 'won-over': 'Sal loves you' };
const REST = { open: 0, round: 0 }, BPS = 118 / 60;

await Promise.all([document.fonts.load('40px Monoton'), document.fonts.load('40px Righteous'), document.fonts.load('700 20px Caveat')]);
const asked = new URLSearchParams(location.search), detail = Number(asked.get('detail') || 1), gap = 1000 / Number(asked.get('fps') || 60) - 1.2;
const stage = new Stage($('street'), { detail }), { actor } = stage;
let ctx, music, voice, mic, socket, trust = 40, shownTrust = 0, allSaid = false, over = null, level = 0, micOn = true;

function notice(text) { $('notice').textContent = text ?? ''; $('notice').hidden = !text; }

// Picture: at most 60 a second, because the same graphics card is also thinking and talking.
let last = 0, slow = 0, ratio = Math.min(devicePixelRatio, detail > 0.5 ? 1.5 : 1.25);
const resize = () => stage.resize(innerWidth, innerHeight, ratio); addEventListener('resize', resize); resize();
function frame(now) {
  requestAnimationFrame(frame);
  if (now - last < gap) return;
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  // Struggling for two seconds: draw fewer pixels.
  slow = dt > 0.028 && gap < 20 ? slow + dt : Math.max(0, slow - dt * 2); if (slow > 2 && ratio > 0.7) { ratio = Math.max(0.7, ratio * 0.8); slow = 0; resize(); }
  const beat = music?.beat() ?? (now / 1000) * BPS, talking = voice?.talking ?? false;
  stage.update(dt, beat, talking ? voice.mouth() : REST); stage.draw();
  music?.duck(talking || actor.hears); bars(beat, dt);
  level *= 0.9; $('mic').style.setProperty('--level', micOn && mic ? level.toFixed(2) : 0);
  if (allSaid && voice && !talking) { allSaid = false; send({ type: 'heard-all' }); if (over) finish(); }
}
requestAnimationFrame(frame);

// Trust, as the lights on an old stereo.
const pen = $('bars').getContext('2d');
function bars(beat, dt) {
  if (body.dataset.screen !== 'play') return;
  shownTrust += (trust - shownTrust) * Math.min(1, dt * 4); const { width: w, height: h } = $('bars'), cols = 12, rows = 7; pen.clearRect(0, 0, w, h);
  for (let c = 0; c < cols; c++) {
    const reach = shownTrust / 100 * cols - c, on = Math.max(0, Math.min(1, reach)), up = on * rows * (0.5 + 0.5 * hit(beat + c * 0.13, 1.2)) * (0.72 + 0.28 * Math.sin(c * 2.1 + beat));
    for (let r = 0; r < rows; r++) { const lit = r < up || (r === 0 && on > 0.2), f = c / (cols - 1); pen.fillStyle = lit ? `hsl(${f < 0.5 ? 340 + f * 100 : 30 + (f - 0.5) * 260},100%,62%)` : 'rgba(255,255,255,.1)'; pen.fillRect(c * w / cols + 2, h - (r + 1) * h / rows + 2, w / cols - 5, h / rows - 4); }
  }
}

function show(view) {
  if (view.trust !== undefined) trust = view.trust;
  if (view.mood) { actor.mood = view.mood; $('mood').textContent = MOOD[view.mood] ?? ''; }
  if (view.guessesLeft !== undefined) { [...$('guesses').querySelectorAll('i')].forEach((d, i) => d.classList.toggle('used', i >= view.guessesLeft)); $('guesses').querySelector('span').textContent = `${view.guessesLeft} ${view.guessesLeft === 1 ? 'guess' : 'guesses'}`; }
  if (view.over) over = view;
}

const on = {
  night(m) { over = null; trust = 40; $('hints').textContent = ''; $('napkin').hidden = true; $('line').textContent = ''; $('you').textContent = ''; $('after').hidden = true; body.dataset.screen = 'play'; stage.reset(); music.door(false); show(m); },
  'you-start'() { actor.hears = true; actor.thinks = false; },
  'you-pause'() { actor.thinks = true; },
  'you-nothing'() { actor.hears = actor.thinks = false; },
  'you-said'(m) { actor.hears = false; actor.thinks = true; $('you').textContent = `“${m.text}”`; },
  feeling(m) { actor.hears = actor.thinks = false; show(m); actor.act(m.act); fresh = true; if (m.act === 'open_rope') opening(); },
  line(m) { $('line').textContent = fresh ? m.text : `${$('line').textContent} ${m.text}`; fresh = false; },
  hint(m) { if ([...$('hints').children].some((l) => l.textContent === m.text)) return; const li = document.createElement('li'); li.textContent = m.text; $('hints').append(li); $('napkin').hidden = false; },
  hush() { voice.hush(); allSaid = false; actor.talk = 0; },
  'said-all'(m) { show(m); allSaid = true; },
  times(m) { console.info('delay in ms after you stopped talking:', m); (window.delays ??= []).push(m); },
  trouble(m) { notice(m.message); setTimeout(() => notice(), 6000); },
};
let fresh = true;

async function opening() { stage.letIn(); await wait(1100); music.door(true); }
async function finish() {
  const inside = over.over === 'in'; if (!inside) { stage.turnAway(); await wait(1500); } else await wait(1800);
  $('verdict').textContent = inside ? 'You’re in' : 'Not tonight'; $('word').textContent = `The password was “${over.password}”.`;
  $('line').textContent = ''; $('after').hidden = false; body.dataset.screen = 'after'; $('again').focus();
}

const send = (m) => { if (socket?.readyState === 1) socket.send(typeof m === 'string' || m instanceof ArrayBuffer ? m : JSON.stringify(m)); };
function connect() {
  return new Promise((done, fail) => {
    socket = new WebSocket(`ws://${location.host}/rope`); socket.binaryType = 'arraybuffer';
    socket.onopen = done; socket.onerror = () => fail(new Error('Can’t reach the club. Is the Velvet window still open on this computer?'));
    socket.onclose = (e) => notice(e.code === 4000 ? 'You opened the Velvet in another tab, so this one is paused.' : 'Lost the connection to the club. Start the Velvet again, then reload this page.');
    socket.onmessage = ({ data }) => {
      if (typeof data === 'string') { const m = JSON.parse(data); on[m.type]?.(m); return; }
      voice.add(new Int16Array(data, 4), new DataView(data).getUint32(0, true));
    };
  });
}

async function startMic() {
  try {
    mic = await openMic(ctx, (piece) => { if (!micOn || body.dataset.screen !== 'play') return; let p = 0; for (const v of new Int16Array(piece)) p = Math.max(p, Math.abs(v)); level = Math.max(level, Math.min(1, p / 9000)); send(piece); });
    micOn = true;
  } catch { micOn = false; $('text').placeholder = 'Type to Sal'; notice('No microphone, so type to him instead. You can allow it in the address bar.'); setTimeout(() => notice(), 7000); }
  $('mic').setAttribute('aria-pressed', micOn);
}

$('go').onclick = async () => {
  $('go').disabled = true; ctx = new AudioContext({ latencyHint: 'interactive' }); await ctx.resume();
  music = new Music(ctx); voice = new Voice(ctx); music.start();
  try { await connect(); await startMic(); send({ type: 'start' }); } catch (e) { notice(e.message); $('go').disabled = false; }
};
$('again').onclick = () => send({ type: 'start' });
$('mic').onclick = async () => { if (!mic) return startMic(); micOn = !micOn; $('mic').setAttribute('aria-pressed', micOn); $('text').placeholder = micOn ? 'Just talk, or type here' : 'Type to Sal'; };
$('type').onsubmit = (e) => { e.preventDefault(); const text = $('text').value.trim(); if (!text) return; $('text').value = ''; send({ type: 'say', text }); };

// Wait for the models to load.
for (;;) {
  let s; try { s = await (await fetch('/status')).json(); } catch { s = { step: 'Looking for the club' }; }
  if (s.trouble) { $('go').textContent = 'Closed for now'; notice(s.trouble); break; }
  if (s.ready) { $('go').textContent = 'Walk up to the rope'; $('go').disabled = false; break; }
  $('go').textContent = `${s.step}…`; await wait(500);
}
