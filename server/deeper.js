// Makes a voice belong to a much bigger man. Playing it slower lowers both the note and
// the size of the chest it comes from; squeezing the timing first keeps him from dragging.
// The squeeze overlaps short pieces of sound where their waves line up best (WSOLA).
export class Deeper {
  constructor({ rate, depth = 0.8, pace = 1.14 }) {
    this.outRate = Math.round(rate * depth); this.pace = pace;
    this.hop = Math.round(rate * 0.016); this.reach = Math.round(rate * 0.007); this.size = this.hop * 2;
    this.window = Float32Array.from({ length: this.size }, (_, i) => 0.5 - 0.5 * Math.cos(Math.PI * i / this.hop));
    this.input = new Float32Array(0); this.start = 0; this.k = 0; this.last = null; this.tail = new Float32Array(this.hop);
  }
  push(pcm) {
    const more = new Float32Array(this.input.length + pcm.length); more.set(this.input); for (let i = 0; i < pcm.length; i++) more[this.input.length + i] = pcm[i]; this.input = more;
    return this.run();
  }
  end() { return this.push(new Int16Array(this.size + this.reach)); }
  run() {
    const { hop, reach, size, window: w } = this, out = [];
    for (;;) {
      const ideal = Math.round(this.k * hop * this.pace); if (ideal + reach + size > this.start + this.input.length) break;
      let at = ideal;
      if (this.last !== null) {
        // What would have come next, had we not jumped? Find the spot most like it.
        const next = this.last + hop - this.start; let best = -Infinity;
        for (let d = -reach; d <= reach; d += 2) {
          const p = ideal + d - this.start; if (p < 0) continue; let c = 0, e = 1;
          for (let i = 0; i < hop; i += 3) { c += this.input[p + i] * this.input[next + i]; e += this.input[p + i] ** 2; }
          const score = c / Math.sqrt(e); if (score > best) { best = score; at = ideal + d; }
        }
      }
      const piece = new Int16Array(hop), p = at - this.start;
      for (let i = 0; i < hop; i++) piece[i] = Math.max(-32768, Math.min(32767, this.tail[i] + this.input[p + i] * (this.last === null ? 1 : w[i])));
      for (let i = 0; i < hop; i++) this.tail[i] = this.input[p + hop + i] * w[hop + i];
      out.push(piece); this.last = at; this.k++;
    }
    const done = Math.max(0, Math.min((this.last ?? 0), Math.round(this.k * hop * this.pace) - reach) - this.start); this.input = this.input.slice(done); this.start += done;
    const all = new Int16Array(out.length * hop); out.forEach((o, i) => all.set(o, i * hop)); return all;
  }
}
