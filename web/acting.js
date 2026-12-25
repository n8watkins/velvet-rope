// How people stand, groove and react. A pose is a bag of numbers (see REST in
// person.js); everything here only decides the numbers, the springs do the moving.
import { REST, smooth, lerp, clamp } from './person.js';

const TAU = Math.PI * 2;
// 1 exactly on the beat, falling away between beats.
export const hit = (beat, sharp = 1.6) => ((Math.cos(beat * TAU) + 1) / 2) ** sharp;
const swing = (beat, every) => Math.sin((beat / every) * TAU);
const mix = (out, over, w) => { if (w > 0) for (const k in over) out[k] = lerp(out[k], over[k], w); return out; };
const add = (out, more) => { for (const k in more) out[k] += more[k]; return out; };
// In, hold, out.
const env = (t, len, rise = 0.16, fall = 0.4) => smooth(0, rise, t) * (1 - smooth(len - fall, len, t));

// Arms crossed high on the chest: each hand tucked by the other arm.
const CROSSED = { lhx: -0.3, lhy: 0.5, lhz: 0.42, lht: 3.1, lhr: 0, lhp: 0, lc: 0.4, lci: 0.4, le: 0.4, rhx: -0.34, rhy: 0.62, rhz: 0.49, rht: 3.1, rhr: 0, rhp: 0, rc: 0.4, rci: 0.4, re: 0.4 };
// One hand holding the other wrist, low in front. The classic doorman.
const CLASPED = { lhx: 0.2, lhy: 0.02, lhz: 0.4, lht: 1.5, lhr: 0.35, lhp: 0, lc: 0.55, lci: 0.55, le: 0.7, rhx: 0.16, rhy: 0.07, rhz: 0.46, rht: 1.5, rhr: 0.45, rhp: 0, rc: 0.5, rci: 0.5, re: 0.7 };
const LOOSE = { lhx: 1.42, lhy: 0.12, lhz: 0.16, lhr: 0.1, lc: 0.4, lci: 0.35, le: 0.7, rhx: 1.42, rhy: 0.12, rhz: 0.16, rhr: 0.1, rc: 0.4, rci: 0.35, re: 0.7 };
const HIPS = { lhx: 1.12, lhy: 0.08, lhz: 0.14, lht: 0.8, lhr: 0.9, lhp: -0.3, lc: 0.45, lci: 0.45, le: 1, rhx: 1.12, rhy: 0.08, rhz: 0.14, rht: 0.8, rhr: 0.9, rhp: -0.3, rc: 0.45, rci: 0.45, re: 1 };

// How he carries himself, by how much he trusts you.
const MOODS = {
  hostile: { ...CROSSED, lean: 0.1, headP: 0.16, headZ: 0.05, angry: 1, browL: -0.2, browR: -0.2, lid: 0.4, smile: -0.8, groove: 0, tap: 0 },
  suspicious: { ...CROSSED, lean: -0.05, headP: -0.05, headY: 0.14, headR: 0.1, angry: 0.55, browL: 0.7, browR: -0.25, lid: 0.52, smile: -0.4, groove: 0.35, tap: 0.6 },
  neutral: { ...CLASPED, headP: 0.02, angry: 0.12, lid: 0.46, smile: -0.05, groove: 0.8, tap: 1 },
  warm: { ...HIPS, headR: -0.05, angry: -0.1, browL: 0.25, browR: 0.25, lid: 0.36, smile: 0.45, groove: 1.1, tap: 1 },
  friendly: { ...LOOSE, headR: 0.06, angry: -0.3, browL: 0.55, browR: 0.55, lid: 0.22, smile: 0.95, groove: 1.5, tap: 1, snap: 1 },
  'won-over': { ...LOOSE, angry: -0.5, browL: 0.9, browR: 0.9, lid: 0.08, smile: 1, groove: 1.7, tap: 1, snap: 1 },
};

// What one thing you said does to him. t is seconds since it started.
const ACTS = {
  nod: [1.1, (p, t, w) => add(p, { headP: w * 0.2 * Math.max(0, Math.sin(t * 11)), browL: w * 0.3, browR: w * 0.3 })],
  laugh: [2.1, (p, t, w) => add(mix(p, { ...HIPS, lean: -0.16, headP: -0.2, smile: 1.35, lid: 0.72, angry: -0.4, browL: 0.8, browR: 0.8, groove: 0 }, w), { shrug: w * (0.4 + 0.5 * Math.sin(t * 26)), y: -w * 0.012 * Math.sin(t * 26), jaw: w * (0.7 + 0.15 * Math.sin(t * 26)) })],
  smirk: [1.8, (p, t, w) => mix(p, { smile: 0.75, headR: 0.16, headY: 0.12, browL: 1, browR: -0.1, lid: 0.34, angry: 0 }, w)],
  shrug: [1.4, (p, t, w) => mix(p, { shrug: 1, lhx: 1.75, lhy: 0.46, lhz: 0.3, lht: -1.2, lhr: -0.9, lhp: -0.5, lc: 0.12, lci: 0.08, le: 0.35, rhx: 1.75, rhy: 0.46, rhz: 0.3, rht: -1.2, rhr: -0.9, rhp: -0.5, rc: 0.12, rci: 0.08, re: 0.35, headR: 0.16, browL: 0.8, browR: 0.8, smile: -0.4 }, w)],
  think: [1.6, (p, t, w) => mix(p, { rhx: 0.3, rhy: 0.86, rhz: 0.36, rht: 0.9, rhr: 0.3, rc: 0.75, rci: 0.35, re: 0.3, lhx: -0.2, lhy: 0.42, lhz: 0.44, lht: 3.1, lhr: 0, headP: 0.04, headR: -0.1, headY: -0.16, gazeX: -0.5, gazeY: 0.45, browL: 0.5, browR: -0.1 }, w)],
  point: [1.4, (p, t, w) => add(mix(p, { rhx: 0.8, rhy: 0.7, rhz: 0.8, rhp: 0, rht: 1.4, rhr: 0, rc: 0.95, rci: 0, re: 0.25, lean: 0.13, headP: 0.06, angry: 0.35 }, w), { rhy: w * 0.05 * Math.sin(t * 17) })],
  cross_arms: [2.4, (p, t, w) => mix(p, { ...CROSSED, lean: -0.08, headP: -0.1, headY: 0.1, angry: 0.75, browL: 0.35, browR: -0.3, lid: 0.4, smile: -0.7, groove: 0, tap: 0 }, w)],
  step_up: [2.4, (p, t, w) => mix(p, { ...LOOSE, lc: 0.95, lci: 0.95, rc: 0.95, rci: 0.95, z: 0.34, lean: 0.2, headP: 0.2, headZ: 0.07, angry: 1.1, browL: -0.3, browR: -0.3, lid: 0.2, smile: -0.9, specs: 1, groove: 0, tap: 0 }, w)],
  shake_head: [1.5, (p, t, w) => mix(p, { headY: 0.42 * Math.sin(t * 9.5), headP: 0.07, lid: 0.5, angry: 0.3, smile: -0.5, browL: 0.2, browR: 0.2, groove: 0 }, w)],
  look_away: [2.0, (p, t, w) => mix(p, { headY: -0.75, headP: -0.12, twist: -0.16, gazeX: -0.7, lid: 0.45, smile: -0.5, browL: 0.5, browR: 0.5 }, w)],
  open_rope: [60, (p, t, w) => mix(p, { x: -0.86, z: 0.12, yaw: 0.4, lhx: 1.55, lhy: 0.62 + 0.06 * Math.sin(t * 5), lhz: 0.42, lht: -0.9, lhr: -0.6, lhp: -0.4, lc: 0.1, lci: 0.05, le: 0.4, rhx: 1.3, rhy: 0.1, rhz: 0.16, lean: 0.08, headY: 0.2, groove: 1.2 }, smooth(0.5, 1.5, t))],
  throw_out: [60, (p, t, w) => mix(p, { rhx: 2.35, rhy: 0.86, rhz: 0.34, rhp: 0, rht: 0.6, rhr: 0, rc: 0.95, rci: 0, re: 0.7, lhx: 1.1, lhy: 0.08, lhz: 0.14, lht: 0.8, lhr: 0.9, lc: 0.8, lci: 0.8, le: 1, lean: 0.09, twist: -0.1, headP: 0.12, angry: 1.1, smile: -0.9, lid: 0.28, groove: 0, tap: 0 }, smooth(0.1, 0.45, t))],
};

export class Actor {
  constructor(person) {
    this.person = person; this.mood = 'neutral'; this.weights = Object.fromEntries(Object.keys(MOODS).map((m) => [m, m === 'neutral' ? 1 : 0]));
    this.acts = []; this.listening = 0; this.waiting = 0; this.talk = 0; this.time = 0; this.blink = 2; this.glance = 0;
  }
  act(name) {
    if (!ACTS[name]) return;
    for (const a of this.acts) a.end = Math.min(a.end, this.time + 0.35); // let the last one go
    this.acts.push({ name, start: this.time, end: this.time + ACTS[name][0] });
  }
  calm() { this.acts = []; }

  // beat: song position in beats. mouth: {open, round} from the voice, 0..1.
  update(dt, beat, mouth = { open: 0, round: 0 }) {
    this.time += dt;
    const p = { ...REST, groove: 0, tap: 0, snap: 0 }, t = this.time;
    for (const m in this.weights) {
      this.weights[m] += ((m === this.mood ? 1 : 0) - this.weights[m]) * Math.min(1, dt * 3.2);
      const w = this.weights[m]; if (w < 0.002) continue;
      const base = { ...REST, groove: 0, tap: 0, snap: 0, ...MOODS[m] };
      for (const k in p) p[k] += (base[k] - (k in REST ? REST[k] : 0)) * w;
    }
    // You are talking: he leans in, looks at you, turns the dancing down.
    const L = (this.listening += ((this.hears ? 1 : 0) - this.listening) * Math.min(1, dt * 7));
    mix(p, { lean: p.lean + 0.06, headZ: 0.06, headY: 0.06, headR: p.headR + 0.1, gazeX: 0, gazeY: 0, browL: p.browL + 0.3, groove: p.groove * 0.6 }, L);
    // You stopped and he is making up his mind.
    const W = (this.waiting += ((this.thinks ? 1 : 0) - this.waiting) * Math.min(1, dt * 9));
    mix(p, { headP: p.headP - 0.05, headR: p.headR - 0.12, gazeX: 0.25, gazeY: 0.4, browL: p.browL + 0.5, browR: p.browR - 0.2, lid: p.lid + 0.12, smile: p.smile * 0.6 }, W);

    this.acts = this.acts.filter((a) => t < a.end + 0.02);
    for (const a of this.acts) { const at = t - a.start, len = a.end - a.start; ACTS[a.name][1](p, at, env(at, len)); }

    // The groove rides on top: knees and head land on the beat, weight shifts over two.
    const g = p.groove, b = hit(beat), side = swing(beat, 4);
    add(p, {
      y: -0.012 - 0.024 * g * b, hipX: 0.03 * g * side, hipRoll: -0.045 * g * side, roll: 0.035 * g * side, twist: 0.05 * g * swing(beat + 0.5, 4),
      headP: 0.13 * g * b - 0.03 * g, headR: 0.035 * g * swing(beat, 4), shrug: 0.12 * g * hit(beat + 0.5, 2),
    });
    // Right foot keeps time, down on the beat.
    p.rft += p.tap * 0.34 * (1 - hit(beat, 0.9)); p.rfz += 0.05 * p.tap; p.rfx += 0.03 * p.tap;
    if (p.snap > 0.01) { const s = hit(beat / 2 + 0.5, 3) * p.snap; add(p, { rhy: 0.28 * p.snap + 0.1 * s, rhx: 0.08 * p.snap, rhz: 0.16 * p.snap, rci: 0.4 * s, rc: 0.25 * p.snap, lhy: 0.05 * s }); }

    // Talking: the jaw follows the voice, the head and a hand punctuate it.
    const e = this.talk += (mouth.open - this.talk) * Math.min(1, dt * 10);
    p.jaw += mouth.open * 0.95; p.round += mouth.round * 0.8;
    add(p, { headP: -0.07 * e + 0.03 * Math.sin(t * 7.3) * e, headY: 0.07 * Math.sin(t * 2.9) * e, headR: 0.05 * Math.sin(t * 3.7) * e, lean: 0.035 * e, browL: 0.35 * e, browR: 0.25 * e });

    // Alive when nothing happens: breath, blinks, a glance down the street.
    p.breathe += Math.sin(t * 1.5); p.shrug += 0.05 * Math.sin(t * 1.5);
    if ((this.blink -= dt) < 0) this.blink = this.blink < -0.13 ? 1.6 + Math.random() * 3.6 : this.blink;
    if (this.blink < 0) p.lid = 1;
    if (!this.hears && !this.thinks && e < 0.05 && (this.glance -= dt) < 0) { if (this.glance < -1.1) this.glance = 5 + Math.random() * 6; p.headY += 0.3 * this.side(t); p.gazeX += 0.7 * this.side(t); }
    this.person.update(Math.min(dt, 0.1), p);
  }
  side(t) { return Math.sin(Math.floor(t / 7) * 2.4) > 0 ? 1 : -1; }
}

// Dances for the people in line and inside.
const DANCES = {
  bop: (p, b) => add(mix(p, { ...LOOSE }, 1), { lhy: 0.3 + 0.12 * hit(b), rhy: 0.3 + 0.12 * hit(b + 0.5), lhz: 0.1 + 0.1 * swing(b, 2), rhz: 0.1 - 0.1 * swing(b, 2), lhx: -0.1, rhx: -0.1, y: -0.05 * hit(b), hipX: 0.06 * swing(b, 2), hipRoll: -0.1 * swing(b, 2), roll: 0.07 * swing(b, 2), headP: 0.16 * hit(b), lc: 0.4, rc: 0.4 }),
  hustle: (p, b) => { const u = clamp(0.5 + 1.1 * swing(b, 4)), up = { rhx: 1.5, rhy: 1.6, rhz: 0.16, rc: 0.95, rci: 0, re: 0.6 }, down = { rhx: -0.7, rhy: 0.05, rhz: 0.3, rc: 0.95, rci: 0, re: 0.7 }; mix(p, HIPS, 1); mix(p, down, 1); mix(p, up, u); return add(p, { hipX: 0.09 * (u - 0.5) * -2, hipRoll: 0.14 * (u - 0.5) * 2, roll: -0.1 * (u - 0.5) * 2, twist: -0.2 * (u - 0.5) * 2, y: -0.04 * hit(b), headY: -0.3 * (u - 0.5) * 2, headP: -0.16 * u }); },
  wave: (p, b) => add(mix(p, { lhx: 1.05, lhy: 1.62, lhz: 0.08, lc: 0.1, lci: 0.1, le: 0.9, rhx: 1.05, rhy: 1.62, rhz: 0.08, rc: 0.1, rci: 0.1, re: 0.9 }, 1), { lhx: 0.4 * swing(b, 4), rhx: -0.4 * swing(b, 4), hipX: 0.08 * swing(b, 2), hipRoll: -0.13 * swing(b, 2), roll: 0.12 * swing(b, 4), y: -0.045 * hit(b), headR: 0.14 * swing(b, 4) }),
  roll: (p, b) => { const a = b * TAU; return add(mix(p, { ...LOOSE, lc: 0.9, lci: 0.9, rc: 0.9, rci: 0.9, le: 0.9, re: 0.9 }, 1), { lhx: -1.35, rhx: -1.35, lhy: 0.42 + 0.12 * Math.sin(a), rhy: 0.42 - 0.12 * Math.sin(a), lhz: 0.2 + 0.09 * Math.cos(a), rhz: 0.2 - 0.09 * Math.cos(a), hipX: 0.07 * swing(b, 2), hipRoll: -0.12 * swing(b, 2), y: -0.05 * hit(b), twist: 0.14 * swing(b, 4) }); },
  wait: (p, b) => add(mix(p, { ...CROSSED, browL: 0.4 }, 1), { hipX: 0.05 * swing(b, 4), hipRoll: -0.09 * swing(b, 4), headP: 0.1 * hit(b), y: -0.015 * hit(b), rft: 0.3 * (1 - hit(b)) }),
};
export class Dancer {
  constructor(person, dance, { offset = 0, smile = 0.8, energy = 1 } = {}) { Object.assign(this, { person, dance, offset, smile, energy }); }
  update(dt, beat) {
    const b = beat + this.offset, p = DANCES[this.dance]({ ...REST }, b);
    p.smile = this.smile; p.lid = 0.2; p.breathe = Math.sin(b);
    for (const k of ['hipX', 'hipRoll', 'roll', 'twist', 'y']) p[k] *= this.energy;
    this.person.update(Math.min(dt, 0.1), p);
  }
}
export const DANCE_NAMES = Object.keys(DANCES);
