// The player's side: microphone in, voices out, and everything on screen.
import { Stage, hit } from './stage.js';
import { Music } from './music.js';

const $ = (id) => document.getElementById(id), body = document.body, wait = (ms) => new Promise((r) => setTimeout(r, ms));
const MOOD = { hostile: 'wants you gone', suspicious: 'doesn’t trust you', neutral: 'is undecided about you', warm: 'is warming up to you', friendly: 'likes you', 'won-over': 'loves you' };
// Their name, their color, and how much chest is in the voice.
const PEOPLE = { sal: ['Sal', '#ffb52e', 4], roxy: ['Roxy', '#ff7fbb', 0], otis: ['Otis', '#5fdcff', 3], frankie: ['Frankie', '#fff3dc', 0] }, ALL = Object.keys(PEOPLE);
const REST = { open: 0, round: 0 }, BPS = 118 / 60;

// The same street works in two places: beside a server on your computer, or as a claude.ai page.
const home = body.dataset.home === 'claude' ? await import('./home-claude.js') : await import('./home-pc.js');
$('how').textContent = home.about;

await Promise.all([document.fonts.load('40px Monoton'), document.fonts.load('40px Righteous'), document.fonts.load('700 20px Caveat')]);
const asked = new URLSearchParams(location.search), detail = Number(asked.get('detail') || home.detail || 1), gap = 1000 / Number(asked.get('fps') || home.fps || 60) - 1.2;
const stage = new Stage($('street'), { detail });
let ctx, music, voice, mic, link, trust = 40, shownTrust = 0, allSaid = false, over = null, level = 0, micOn = true, fresh = true;

function notice(text) { $('notice').textContent = text ?? ''; $('notice').hidden = !text; }
let noted; const briefly = (text) => { notice(text); clearTimeout(noted); noted = setTimeout(notice, 7000); };
const send = (m) => link?.(m);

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
  music?.duck(talking || stage.actor.hears); bars(beat, dt);
  level *= 0.9; $('mic').style.setProperty('--level', micOn && mic ? level.toFixed(2) : 0);
  if (allSaid && voice && !talking) { allSaid = false; stage.aside(stage.facing); send({ type: 'heard-all' }); if (over) finish(); }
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

for (const [i, who] of ALL.entries()) {
  const b = document.createElement('button'); b.type = 'button'; b.dataset.who = who; b.style.setProperty('--is', PEOPLE[who][1]); b.innerHTML = `<i></i>${PEOPLE[who][0]} <kbd>${i + 1}</kbd>`; b.onclick = () => turnTo(who); $('people').append(b);
}
function turnTo(who) { if (body.dataset.screen === 'play' && !over && who && who !== stage.facing) send({ type: 'face', who }); $('text').blur(); }

function show(view) {
  if (view.moods) for (const w of ALL) { stage.people[w].mood = view.moods[w]; $('people').querySelector(`[data-who=${w}] i`).dataset.mood = view.moods[w]; }
  if (view.who === stage.facing && view.mood) { trust = view.trust; $('mood').textContent = `${PEOPLE[view.who][0]} ${MOOD[view.mood] ?? ''}`; }
  if (view.guessesLeft !== undefined) { [...$('guesses').querySelectorAll('i')].forEach((d, i) => d.classList.toggle('used', i >= view.guessesLeft)); $('guesses').querySelector('span').textContent = `${view.guessesLeft} ${view.guessesLeft === 1 ? 'guess' : 'guesses'} with Sal`; }
  if (view.over) over = view;
}
function facing(who) { stage.face(who); fresh = true; for (const b of $('people').children) b.setAttribute('aria-pressed', b.dataset.who === who); $('speaker').textContent = 'thinks' in body.dataset ? PEOPLE[who][0] : ''; $('line').textContent = ''; }

let folding;
// The napkin: who said what. Tap a line to cross it out.
function jot({ from, text, caught }) {
  if ([...$('hints').children].some((l) => l.dataset.text === text && l.dataset.from === from)) return;
  if (caught) for (const l of $('hints').children) if (l.dataset.from === from) l.firstChild.setAttribute('aria-pressed', true);
  const li = document.createElement('li'), b = document.createElement('button'), n = document.createElement('b'); li.dataset.text = text; li.dataset.from = from; b.type = 'button'; b.setAttribute('aria-pressed', false); n.textContent = caught ? `${PEOPLE[from][0]}, once caught` : PEOPLE[from][0];
  b.append(n, text); b.onclick = () => b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true'); li.append(b); $('hints').append(li); $('napkin').hidden = false; $('fold').dataset.n = $('hints').children.length;
  // On a narrow screen it opens for a look, then folds away.
  const open = (on) => { $('napkin').classList.toggle('open', on); $('fold').setAttribute('aria-expanded', on); }; open(true); clearTimeout(folding); folding = setTimeout(open, 6000, false);
}

const quiet = () => { stage.actor.hears = stage.actor.thinks = false; delete body.dataset.thinks; };
const on = {
  night(m) { over = null; trust = 40; $('hints').textContent = ''; $('napkin').hidden = true; $('you').textContent = ''; $('after').hidden = true; body.dataset.screen = 'play'; delete body.dataset.rope; stage.reset(); facing('sal'); music.door(false); show(m); },
  face(m) { facing(m.who); show(m); },
  aside(m) { stage.aside(m.who); stage.people[m.who].act(m.act); fresh = true; },
  'you-start'() { stage.actor.hears = true; stage.actor.thinks = false; },
  'you-pause'() { stage.actor.thinks = true; },
  'you-nothing': quiet,
  'you-said'(m) { stage.actor.hears = false; stage.actor.thinks = true; $('you').textContent = `“${m.text}”`; body.dataset.thinks = ''; fresh = true; $('speaker').textContent = PEOPLE[stage.facing][0]; $('talk').style.setProperty('--is', PEOPLE[stage.facing][1]); $('line').textContent = ''; },
  feeling(m) { quiet(); show(m); stage.people[m.who].act(m.act); fresh = true; if (m.act === 'open_rope') opening(); },
  line(m) {
    const text = m.text.replace(/\bD J\b/g, 'DJ'); // spelled out for the voice, not for you
    const [name, color, chest] = PEOPLE[m.who]; stage.speaker = m.who; voice.from(chest, m.who === stage.facing ? 0 : stage.side(m.who));
    $('speaker').textContent = name; $('talk').style.setProperty('--is', color); $('line').textContent = fresh ? text : `${$('line').textContent} ${text}`; fresh = false;
  },
  hint: jot,
  hush() { voice.hush(); allSaid = false; for (const p of Object.values(stage.people)) p.talk = 0; stage.aside(stage.facing); },
  'said-all'(m) { quiet(); show(m); allSaid = true; },
  times(m) { console.info('delay in ms after you stopped talking:', m); (window.delays ??= []).push(m); },
  trouble(m) { if (m.lasting) { clearTimeout(noted); notice(m.message); } else briefly(m.message); },
};

// Turn to somebody by clicking them, or with 1 to 4.
const spot = (e) => stage.at(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2);
$('street').addEventListener('click', (e) => turnTo(spot(e)));
$('street').addEventListener('pointermove', (e) => { const w = body.dataset.screen === 'play' && spot(e); $('street').classList.toggle('hot', !!w && w !== stage.facing); });
addEventListener('keydown', (e) => { if (e.target.tagName !== 'INPUT' && !e.ctrlKey && !e.metaKey && !e.altKey && ALL[e.key - 1]) turnTo(ALL[e.key - 1]); });
addEventListener('keydown', (e) => { if (e.key === ' ' && !e.repeat && body.dataset.home === 'claude' && mic && !/^(INPUT|BUTTON)$/.test(e.target.tagName)) { e.preventDefault(); mic.toggle(); } });

async function opening() { body.dataset.rope = 'open'; stage.letIn(); await wait(1100); music.door(true); }
async function finish() {
  const inside = over.over === 'in'; if (!inside) { stage.turnAway(); await wait(1500); } else await wait(1800);
  $('verdict').textContent = inside ? 'You’re in' : 'Not tonight'; $('word').textContent = `The password was “${over.password}”.`; $('liar').textContent = over.liar ? `The one lying to you was ${PEOPLE[over.liar][0]}.` : '';
  $('line').textContent = ''; $('after').hidden = false; body.dataset.screen = 'after'; $('again').focus();
}

const hint = (text) => { $('text').placeholder = text; };
async function startMic() {
  try {
    mic = await home.mic({ ctx, send, hint, notice: briefly, meter: (p) => { level = Math.max(level, p); }, guess: (t) => { $('you').textContent = t.trim() ? `“${t.trim()}”` : ''; },
      lit: (on) => { micOn = on; $('mic').setAttribute('aria-pressed', on); }, playing: () => body.dataset.screen === 'play' && !over });
    if (!mic) hint('Type what you want to say');
  } catch { micOn = false; $('mic').setAttribute('aria-pressed', false); hint('Type here'); briefly('No microphone, so type instead. You can allow it in the address bar.'); }
}

$('go').onclick = async () => {
  $('go').disabled = true; ctx = new AudioContext({ latencyHint: 'interactive' }); await ctx.resume();
  music = new Music(ctx); voice = home.voice(ctx); music.start();
  try { link = await home.open({ voice, notice, receive: (m) => on[m.type]?.(m) }); await startMic(); send({ type: 'start' }); } catch (e) { notice(e.message); $('go').disabled = false; }
};
$('again').onclick = () => send({ type: 'start' });
$('mic').onclick = () => (mic ? mic.toggle() : startMic());
$('fold').onclick = () => $('fold').setAttribute('aria-expanded', $('napkin').classList.toggle('open'));
$('type').onsubmit = (e) => { e.preventDefault(); const text = $('text').value.trim(); if (!text) return; $('text').value = ''; send({ type: 'say', text }); };

try { const label = await home.ready((step) => { $('go').textContent = `${step}…`; }); $('go').textContent = label ?? 'Walk up to the rope'; $('go').disabled = false; } catch (e) { $('go').textContent = 'Closed for now'; notice(e.message); }
