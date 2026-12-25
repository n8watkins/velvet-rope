// Turns the microphone into 16 kHz, 16-bit sound in 32 ms pieces.
class Mic extends AudioWorkletProcessor {
  constructor() { super(); this.ratio = sampleRate / 16000; this.pos = 0; this.sum = 0; this.n = 0; this.out = new Int16Array(512); this.k = 0; }
  process([input]) {
    const x = input[0]; if (!x) return true;
    for (const v of x) {
      this.sum += v; this.n++; this.pos++;
      if (this.pos >= this.ratio) {
        this.pos -= this.ratio;
        this.out[this.k++] = Math.max(-1, Math.min(1, this.sum / this.n)) * 32767; this.sum = this.n = 0;
        if (this.k === 512) { this.port.postMessage(this.out.buffer, [this.out.buffer]); this.out = new Int16Array(512); this.k = 0; }
      }
    }
    return true;
  }
}
registerProcessor('mic', Mic);
