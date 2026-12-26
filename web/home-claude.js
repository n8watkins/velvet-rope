// Where the club lives when it runs as a claude.ai page: Claude plays everybody, the page
// asks Claude's voices to speak, and the rules run right here in the browser.
import { Session } from './rules/session.js';
import { ClaudeBrain } from './rules/claude.js';

const $ = (id) => document.getElementById(id), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const use = (name) => Promise.race([Promise.resolve(window.claude?.use(name)).catch(() => null), wait(6000).then(() => null)]);
const sample = window.claude?.use('sample'), tts = use('tts'), dictation = use('dictation');
const phone = matchMedia('(pointer:coarse)').matches;

let before = {}; // what was going on before a reload

export const about = 'Claude plays all four of them, using your own Claude plan.', detail = phone ? 0.5 : 1, fps = phone ? 30 : 60;

const VOICES = ['rounded', 'glassy', 'buttery', 'airy'], cast = { sal: 'rounded', roxy: 'glassy', otis: 'buttery', frankie: 'airy' };
const PACE = { sal: 0.95, roxy: 1.2, otis: 0.84, frankie: 1.1 }, REST = { open: 0, round: 0 };
const TRY = { sal: ['Sal', 'Nobody walks in without the word, pal.'], roxy: ['Roxy', 'Fred and Ginger never stop, hot wheels.'], otis: ['Otis', 'Easy now, traveler. Listen to that bass.'], frankie: ['Frankie', 'My grandmother sewed this suit by hand, chief.'] };
try { for (const [who, v] of Object.entries(JSON.parse(localStorage.getItem('velvet-voices')) ?? {})) if (cast[who] && VOICES.includes(v)) cast[who] = v; } catch { /* first visit */ }

// Two jobs in one: the rules hand it lines, and the picture asks it how the mouth looks.
// Without sound it still takes the time the words would take, so nobody talks over the text.
class Speaker {
  constructor(t) {
    this.t = t; this.on = !!t; this.left = 0; this.go = 0; this.sounding = this.miming = false; this.rest = 0;
    t?.onState(({ state }) => { this.sounding = state === 'speaking'; });
  }
  get talking() { return this.left > 0; }
  from() {}
  mouth() {
    if (!this.sounding && !this.miming) return REST; const s = performance.now() / 1000;
    return { open: Math.max(0, 0.34 + 0.34 * Math.sin(s * 27) + 0.24 * Math.sin(s * 17 + 1)), round: 0.4 + 0.4 * Math.sin(s * 9) };
  }
  async *speak(line, { who }) {
    const go = this.go, over = () => { if (go === this.go) this.left--; }, mime = async () => { if (go !== this.go) return; this.miming = true; await wait(500 + line.length * 55); if (go === this.go) this.miming = false; };
    this.left++;
    const said = this.on && performance.now() > this.rest
      ? this.t.add([{ text: line.replace(/\bD J\b/g, 'DJ'), voice: cast[who], rate: PACE[who] }], { language: 'en' }).catch((e) => {
        if (e?.code === 'stopped') return; // you cut them off, or pressed Stop
        if (['not_granted', 'unavailable'].includes(e?.code)) this.set(false); if (e?.code === 'rate_limited') this.rest = performance.now() + (e.retryAfterMs ?? 60000);
        return (this.queue = (this.queue ?? Promise.resolve()).then(mime));
      })
      : (this.queue = (this.queue ?? Promise.resolve()).then(mime));
    said.finally(over); yield { pcm: null, rate: 0 };
  }
  hush() { this.go++; this.left = 0; this.miming = false; this.queue = null; this.t?.stop().catch(() => {}); }
  set(on) { this.on = on; $('sound').setAttribute('aria-pressed', on); if (!on) this.t?.stop().catch(() => {}); }
}
let speaker;
export const voice = () => speaker;

export async function ready(step) {
  step('Waking everybody up'); const [ask, t, d] = await Promise.all([sample, tts, dictation]), hot = window.claude?.hot;
  before = (await Promise.race([new Promise((r) => (hot?.ready ? hot.ready(r) : r(hot?.data))), wait(3000)])) ?? {};
  if (!ask) throw new Error('They need Claude to think, and this page can’t reach it here. Open it on claude.ai or in the Claude app, signed in.');
  speaker = new Speaker(t);
  $('how').textContent = `${about} ${d ? 'Tap the mic to talk, or type.' : phone ? 'Type to talk. The microphone on your keyboard works too.' : 'Type to talk.'}`;
  if (t) casting(t);
  return before.night ? 'Back to the rope' : null;
}

// Whose voice is whose. Tap a name to hear the next voice.
function casting(t) {
  const box = $('extras'), p = document.createElement('p'); p.className = 'small'; p.textContent = 'Tap a name to change their voice:'; box.append(p);
  for (const who of Object.keys(cast)) {
    const b = document.createElement('button'), name = () => { b.textContent = `${TRY[who][0]}: ${cast[who]}`; }; b.type = 'button'; name(); box.append(b);
    b.onclick = () => {
      cast[who] = VOICES[(VOICES.indexOf(cast[who]) + 1) % VOICES.length]; name(); try { localStorage.setItem('velvet-voices', JSON.stringify(cast)); } catch { /* only for this visit */ }
      t.speak(TRY[who][1], { voice: cast[who], rate: PACE[who], language: 'en' }).catch(() => {});
    };
  }
  box.hidden = false;
}

export async function open({ receive, notice }) {
  let notes = []; const tell = (m) => { if (m.type === 'night') notes = []; if (m.type === 'hint') notes.push(m); queueMicrotask(() => receive(m)); };
  const s = new Session({ brain: new ClaudeBrain(await sample), voice: speaker, send: tell, sendSound() {}, log: (t) => console.info(t) });
  window.claude?.hot?.snapshot?.(() => { const night = s.save(); return night ? { night, notes } : {}; });
  if (speaker.t) {
    const b = $('sound'); b.hidden = false; speaker.set(true); b.onclick = () => speaker.set(!speaker.on);
    // In some browsers and in the phone app the sound button belongs to Claude, and starts off.
    if (await Promise.resolve(speaker.t.soundButton?.(b, { tone: 'dark' })).catch(() => false)) {
      b.classList.add('theirs'); b.onclick = null; speaker.on = false; notice('Tap the sound button to hear them.'); speaker.t.onSound(({ on }) => { speaker.on = on; if (on) notice(); });
    }
  }
  return (m) => ({
    start: () => { const { night, notes: old = [] } = before; before = {}; if (night) { s.resume(night); old.forEach(tell); } else s.start(); }, say: () => { s.interrupt(); s.answer(m.text.slice(0, 300)); }, face: () => s.face(m.who), 'heard-all': () => s.finishedTalking(),
    listening: () => s.listening(), nothing: () => receive({ type: 'you-nothing' }),
  })[m.type]?.();
}

// Tap, talk, stop talking. Claude's page listens and hands over the words.
export async function mic({ send, lit, guess, notice, playing, hint }) {
  const d = await dictation; if (!d) { $('mic').hidden = true; return null; }
  let words = '', live = '', soon; const later = () => { clearTimeout(soon); soon = setTimeout(() => d.stop().catch(() => {}), 1100); };
  d.onPartial(({ text }) => { live = text; guess(words + text); if (text) later(); });
  d.onFinal(({ text }) => { words += text; live = ''; guess(words); later(); });
  d.onState(({ state }) => {
    lit(state === 'starting' || state === 'listening'); if (state !== 'idle') return;
    clearTimeout(soon); const text = (words + live).trim(); words = live = ''; send(text ? { type: 'say', text } : { type: 'nothing' });
  });
  hint('Tap the mic to talk, or type');
  return {
    toggle() {
      if (d.active()) return void d.stop().catch(() => {}); if (!playing()) return;
      const begun = d.start({ language: 'en' }); send({ type: 'listening' }); // the microphone first: it has to come straight from the tap
      begun.catch((e) => { if (['not_granted', 'unavailable'].includes(e?.code)) { $('mic').hidden = true; hint('Type here'); notice('No microphone here, so type instead.'); } else if (['rate_limited', 'upstream_error'].includes(e?.code)) notice('The microphone didn’t start. Tap it again.'); });
    },
  };
}
