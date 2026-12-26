// Where the club lives when it runs on your own computer: a small server next door.
import { Voice, openMic } from './sound.js';

export const about = 'You talk out loud, so they need your microphone. Everything stays on this computer.';
export const voice = (ctx) => new Voice(ctx);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// Wait for the models to load.
export async function ready(step) {
  for (;;) {
    let s; try { s = await (await fetch('/status')).json(); } catch { s = { step: 'Looking for the club' }; }
    if (s.trouble) throw new Error(s.trouble); if (s.ready) return;
    step(s.step); await wait(500);
  }
}

export function open({ receive, voice, notice }) {
  return new Promise((done, fail) => {
    const socket = new WebSocket(`ws://${location.host}/rope`); socket.binaryType = 'arraybuffer';
    socket.onopen = () => done((m) => { if (socket.readyState === 1) socket.send(m instanceof ArrayBuffer ? m : JSON.stringify(m)); });
    socket.onerror = () => fail(new Error('Can’t reach the club. Is the Velvet window still open on this computer?'));
    socket.onclose = (e) => notice(e.code === 4000 ? 'You opened the Velvet in another tab, so this one is paused.' : 'Lost the connection to the club. Start the Velvet again, then reload this page.');
    socket.onmessage = ({ data }) => { if (typeof data === 'string') receive(JSON.parse(data)); else voice.add(new Int16Array(data, 4), new DataView(data).getUint32(0, true)); };
  });
}

// The microphone stays open, and the server works out when you are talking.
export async function mic({ ctx, send, lit, meter, playing, hint }) {
  let on = true; const set = (to) => { on = to; lit(on); hint(on ? 'Just talk, or type here' : 'Type here'); };
  await openMic(ctx, (piece) => { if (!on || !playing()) return; let p = 0; for (const v of new Int16Array(piece)) p = Math.max(p, Math.abs(v)); meter(Math.min(1, p / 9000)); send(piece); });
  set(true); return { toggle: () => set(!on) };
}
