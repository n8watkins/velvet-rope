// Tells the backup voice how to say each word. Its own word list has no names and few
// words like "that's", and it silently leaves out what it doesn't know.
import { readFileSync } from 'node:fs';

const OWN = {
  travolta: 'tɹəvˈOltə', rosalie: 'ɹˈOzəli', "how's": 'hˈWz', "'cause": 'kəz', dancin: 'dˈænsən', nothin: 'nˈʌθən', somethin: 'sˈʌmθən', talkin: 'tˈɔkən',
  lookin: 'lˈʊkən', goin: 'ɡˈOən', doin: 'dˈuən', comin: 'kˈʌmən', gettin: 'ɡˈɛtən', fuhgeddaboudit: 'fəɡˌɛdəbˈWdɪt', capisce: 'kəpˈiʃ', mozzarella: 'mˌɑtsəɹˈɛlə', gabagool: 'ɡˌɑbəɡˈul',
};
const SUFFIX = { "'ll": 'əl', "'d": 'd', "'ve": 'əv', "'re": 'əɹ' };
const SMALL = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
export function number(n) {
  if (n < 20) return SMALL[n];
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? ` ${SMALL[n % 10]}` : '');
  if (n >= 1900 && n < 2000 && n % 100 > 9) return `nineteen ${number(n % 100)}`; // years: he lives in 1983
  if (n < 1000) return `${SMALL[Math.floor(n / 100)]} hundred${n % 100 ? ` ${number(n % 100)}` : ''}`;
  if (n < 1e6) return `${number(Math.floor(n / 1000))} thousand${n % 1000 ? ` ${number(n % 1000)}` : ''}`;
  return String(n).split('').map((d) => SMALL[d]).join(' ');
}

export class Pronouncer {
  constructor(lexiconFile) {
    this.words = new Map();
    for (const line of readFileSync(lexiconFile, 'utf8').split('\n')) { const i = line.indexOf(' '); if (i > 0) { const w = line.slice(0, i).toLowerCase(); if (!this.words.has(w)) this.words.set(w, line.slice(i + 1).replaceAll(' ', '')); } }
    for (const [w, p] of Object.entries(OWN)) this.words.set(w, p);
  }
  word(raw) {
    const w = raw.toLowerCase(), known = this.words.get(w) ?? this.words.get(w.replace(/^'+|'+$/g, '')); if (known) return known;
    for (const [end, sound] of Object.entries(SUFFIX)) if (w.endsWith(end)) return this.word(w.slice(0, -end.length)) + sound;
    const s = w.match(/^(.+?)('s|s'|s)$/);
    if (s && s[1].length > 1) { const base = this.word(s[1]); return base + (/[szʃʒʧʤ]$/.test(base) ? 'ᵻz' : /[ptkfθ]$/.test(base) ? 's' : 'z'); }
    // Unknown word: say it as the longest words it is made of ("moon" + "walk").
    let out = ''; for (let i = 0; i < w.length;) { let n = w.length - i; while (n > 1 && !(n > 2 && this.words.has(w.slice(i, i + n)))) n--; out += this.words.get(w.slice(i, i + n)) ?? ''; i += n; }
    return out;
  }
  sentence(text) {
    const plain = text.replace(/[’‘]/g, "'").replace(/\$(\d+(?:,\d{3})*)/g, '$1 dollars').replace(/\d+(?:,\d{3})*/g, (d) => number(Number(d.replaceAll(',', '')))).replace(/&/g, ' and ').replace(/%/g, ' percent').replace(/[-–/]+(?=\w)/g, ' ');
    return (plain.match(/[\p{L}']+|[.,!?;:…—]+/gu) ?? []).reduce((s, t) => (/[\p{L}]/u.test(t) ? `${s}${s ? ' ' : ''}${this.word(t)}` : `${s}${t[0]}`), '');
  }
}
