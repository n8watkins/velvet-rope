// The house band: an original disco loop played live by the browser, so the song's
// clock is also the clock everyone dances to. Outside you hear it through the wall.
const BPM = 118, STEP = 60 / BPM / 4;
const hz = (m) => 440 * 2 ** ((m - 69) / 12);
//         root, chord tones (midi)          F minor, eight bars
const BARS = [
  [41, [60, 63, 67, 68]], [41, [60, 63, 67, 68]], [37, [60, 65, 68, 72]], [39, [58, 61, 65, 67]],
  [41, [60, 63, 67, 68]], [44, [60, 63, 68, 72]], [46, [61, 65, 68, 72]], [36, [58, 63, 64, 70]],
];
const BASS = [0, null, 12, null, 0, null, 12, 0, null, 12, 0, null, 10, null, 12, 7]; // steps above the root
const CHOP = [0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 1, 0];
const TUNE = [ // [bar, step, midi, length in steps], for the strings
  [0, 0, 84, 6], [0, 6, 82, 2], [0, 8, 80, 8], [1, 0, 79, 4], [1, 4, 80, 4], [1, 8, 75, 8], [2, 0, 77, 10], [2, 12, 80, 4], [3, 0, 79, 12],
  [4, 0, 84, 6], [4, 6, 87, 2], [4, 8, 84, 8], [5, 0, 82, 4], [5, 4, 80, 4], [5, 8, 87, 8], [6, 0, 85, 8], [6, 8, 84, 8], [7, 0, 82, 8], [7, 8, 76, 4], [7, 12, 79, 4],
];

export class Music {
  constructor(ctx) {
    this.ctx = ctx; this.step = 0; this.next = 0; this.started = null; this.open = 0; this.bed = 1;
    this.mix = ctx.createGain(); this.wall = ctx.createBiquadFilter(); this.wall.type = 'lowpass'; this.wall.frequency.value = 760; this.wall.Q.value = 0.5;
    this.level = ctx.createGain(); this.level.gain.value = 0;
    const squash = ctx.createDynamicsCompressor(); squash.threshold.value = -16; squash.ratio.value = 4;
    // A little of the top end leaks out around the door.
    this.leak = ctx.createGain(); this.leak.gain.value = 0.1;
    this.mix.connect(squash); squash.connect(this.wall).connect(this.level); squash.connect(this.leak).connect(this.level); this.level.connect(ctx.destination);
    const n = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.noise = n;
  }
  start() {
    this.started = this.next = this.ctx.currentTime + 0.08; this.step = 0;
    this.level.gain.setTargetAtTime(0.5, this.ctx.currentTime, 0.8);
    this.timer = setInterval(() => this.fill(), 40); this.fill();
  }
  // Where the song is, in beats. Everyone on the street moves to this number.
  beat() { const { ctx } = this; return this.started === null ? null : Math.max(0, (ctx.currentTime - (ctx.outputLatency || 0) - this.started) / (STEP * 4)); }
  door(open) { const t = this.ctx.currentTime; this.wall.frequency.setTargetAtTime(open ? 15000 : 760, t, 0.55); this.level.gain.setTargetAtTime(open ? 0.75 : 0.5 * this.bed, t, 0.5); this.isOpen = open; }
  // Step back while someone is talking.
  duck(on) { const bed = on ? 0.42 : 1; if (bed === this.bed || this.isOpen) return; this.bed = bed; this.level.gain.setTargetAtTime(0.5 * bed, this.ctx.currentTime, on ? 0.09 : 0.5); }

  fill() { while (this.next < this.ctx.currentTime + 0.18) { this.play(this.step, this.next); this.step++; this.next += STEP; } }
  play(step, t) {
    const s = step % 16, bar = Math.floor(step / 16) % 8, [root, chord] = BARS[bar], pass = Math.floor(step / 128);
    if (s % 4 === 0) this.kick(t);
    if (s === 4 || s === 12) this.clap(t);
    this.hat(t, s % 4 === 2 ? 0.2 : 0.035, s % 4 === 2 ? 0.2 : s % 2 ? 0.05 : 0.09);
    const b = BASS[s]; if (b !== null) this.bass(t, root + b - (b === 12 ? 0 : 0), s % 4 === 0 ? STEP * 1.6 : STEP * 1.1);
    if (CHOP[s]) this.chop(t, chord, s % 4 === 1 ? 0.05 : 0.08);
    if (pass % 2 || bar >= 4) for (const [B, S, m, len] of TUNE) if (B === bar && S === s) this.strings(t, m, len * STEP);
    if (bar === 7 && s >= 12) this.tom(t, 150 - (s - 12) * 22);
  }
  env(t, peak, attack, decay) { const g = this.ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay); g.connect(this.mix); return g; }
  tone(type, f, t, len, to, detune = 0) { const o = this.ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = detune; o.connect(to); o.start(t); o.stop(t + len); return o; }
  hiss(t, len, to) { const b = this.ctx.createBufferSource(); b.buffer = this.noise; b.connect(to); b.start(t, Math.random() * 0.8, len); }
  kick(t) { const o = this.tone('sine', 150, t, 0.3, this.env(t, 0.95, 0.002, 0.26)); o.frequency.exponentialRampToValueAtTime(46, t + 0.09); }
  tom(t, f) { const o = this.tone('sine', f, t, 0.26, this.env(t, 0.45, 0.002, 0.22)); o.frequency.exponentialRampToValueAtTime(f * 0.6, t + 0.2); }
  clap(t) { const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = 0.8; for (const d of [0, 0.012, 0.026]) f.connect(this.env(t + d, 0.4, 0.001, d ? 0.13 : 0.03)); this.hiss(t, 0.22, f); }
  hat(t, len, v) { const f = this.ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7800; f.connect(this.env(t, v, 0.001, len)); this.hiss(t, len + 0.05, f); }
  bass(t, m, len) { const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 5; f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(220, t + len); f.connect(this.env(t, 0.5, 0.004, len)); this.tone('sawtooth', hz(m), t, len + 0.05, f); this.tone('square', hz(m), t, len + 0.05, f, 6); }
  chop(t, chord, len) { const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.6; f.frequency.setValueAtTime(900, t); f.frequency.linearRampToValueAtTime(2600, t + len); f.connect(this.env(t, 0.17, 0.002, len)); for (const m of chord) this.tone('sawtooth', hz(m), t, len + 0.03, f, (m % 3) * 4 - 4); }
  strings(t, m, len) { const g = this.ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.06, t + 0.07); g.gain.setValueAtTime(0.06, t + len * 0.8); g.gain.linearRampToValueAtTime(0, t + len + 0.12); g.connect(this.mix); for (const d of [-11, 0, 9]) this.tone('sawtooth', hz(m), t, len + 0.15, g, d); this.tone('sawtooth', hz(m - 12), t, len + 0.15, g, 5); }
}
