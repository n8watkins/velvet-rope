// The player's microphone going out, their voices coming in.
export class Voice {
  constructor(ctx) {
    this.ctx = ctx; this.end = 0; this.live = new Set();
    this.bus = ctx.createGain(); this.bus.gain.value = 1.25; this.ear = ctx.createAnalyser(); this.ear.fftSize = 1024; this.ear.smoothingTimeConstant = 0.35;
    const body = ctx.createBiquadFilter(); body.type = 'lowshelf'; body.frequency.value = 190; body.gain.value = 4; this.body = body.gain; // chest
    const side = this.side = ctx.createStereoPanner();
    const slap = ctx.createDelay(0.3), wet = ctx.createGain(); slap.delayTime.value = 0.085; wet.gain.value = 0.1; // the wall across the street
    this.bus.connect(body); body.connect(this.ear); body.connect(side).connect(ctx.destination); body.connect(slap).connect(wet).connect(ctx.destination);
    this.wave = new Float32Array(1024); this.bands = new Uint8Array(512); this.open = 0; this.round = 0;
  }
  // Who is speaking: how much chest they have, and which side they stand on.
  from(chest, pan = 0) { const t = this.ctx.currentTime; this.body.setTargetAtTime(chest, t, 0.02); this.side.pan.setTargetAtTime(pan, t, 0.05); }
  add(pcm, rate) {
    if (!pcm.length) return;
    const b = this.ctx.createBuffer(1, pcm.length, rate), d = b.getChannelData(0); for (let i = 0; i < pcm.length; i++) d[i] = pcm[i] / 32768;
    const s = this.ctx.createBufferSource(); s.buffer = b; s.connect(this.bus);
    // A tiny cushion at the start so streamed pieces join without gaps.
    const at = Math.max(this.end, this.ctx.currentTime + (this.live.size ? 0.005 : 0.05)); s.start(at); this.end = at + b.duration;
    this.live.add(s); s.onended = () => this.live.delete(s);
  }
  hush() { const g = this.bus.gain, t = this.ctx.currentTime; g.setTargetAtTime(0, t, 0.03); for (const s of this.live) s.stop(t + 0.15); this.live.clear(); this.end = 0; g.setValueAtTime(1.25, t + 0.2); }
  get talking() { return this.live.size > 0 && this.ctx.currentTime < this.end + 0.05; }
  mouth() {
    this.ear.getFloatTimeDomainData(this.wave); this.ear.getByteFrequencyData(this.bands);
    let e = 0; for (const v of this.wave) e += v * v; e = Math.sqrt(e / this.wave.length);
    const hz = this.ctx.sampleRate / 1024, sum = (a, b) => { let s = 0; for (let i = Math.round(a / hz); i < b / hz; i++) s += this.bands[i]; return s / ((b - a) / hz); };
    const target = Math.min(1, Math.max(0, e * 5.5 - 0.06)), low = sum(250, 700), high = sum(1700, 3200);
    this.open += (target - this.open) * (target > this.open ? 0.6 : 0.35); this.round += ((target > 0.1 ? Math.min(1, Math.max(0, (low - high * 1.5) / 110)) : 0) - this.round) * 0.3;
    return { open: this.open * (1 - 0.35 * this.round), round: this.round };
  }
}

export async function openMic(ctx, onPiece) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false, channelCount: 1 } });
  await ctx.audioWorklet.addModule('mic-worklet.js');
  const node = new AudioWorkletNode(ctx, 'mic', { numberOfOutputs: 0 }); ctx.createMediaStreamSource(stream).connect(node);
  node.port.onmessage = (e) => onPiece(e.data);
  return { stop: () => { stream.getTracks().forEach((t) => t.stop()); node.disconnect(); } };
}
