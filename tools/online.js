// Gathers the claude.ai version of the club into one folder, ready to publish as an
// artifact: node tools/online.js [folder]. The files are copied, not bundled.
import { copyFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url)), out = process.argv[2] ?? join(root, 'online'), web = join(root, 'web');
for (const d of ['', 'rules', 'fonts']) mkdirSync(join(out, d), { recursive: true });
for (const f of ['main.js', 'stage.js', 'club.js', 'room.js', 'cast.js', 'person.js', 'acting.js', 'music.js', 'home-claude.js', 'style.css']) copyFileSync(join(web, f), join(out, f));
for (const f of ['session.js', 'turn.js', 'lines.js', 'people.js', 'game.js', 'brain.js', 'claude.js']) copyFileSync(join(root, 'server', f), join(out, 'rules', f));
for (const f of readdirSync(join(web, 'fonts'))) copyFileSync(join(web, 'fonts', f), join(out, 'fonts', f));

// Its own copy of three.js: the page depends on nothing but claude.ai.
const three = join(root, 'node_modules/three'), jsm = join(three, 'examples/jsm'), copied = new Set();
const addon = (f) => { if (copied.has(f)) return; copied.add(f); const to = join(out, 'lib/addons', f); mkdirSync(dirname(to), { recursive: true }); copyFileSync(join(jsm, f), to); for (const [, r] of readFileSync(join(jsm, f), 'utf8').matchAll(/from '(\.[^']+)'/g)) addon(posix.join(posix.dirname(f), r)); };
mkdirSync(join(out, 'lib'), { recursive: true }); for (const f of ['three.module.js', 'three.core.js']) copyFileSync(join(three, 'build', f), join(out, 'lib', f)); copyFileSync(join(three, 'LICENSE'), join(out, 'lib/three-LICENSE.txt'));
for (const f of readdirSync(web).filter((n) => n.endsWith('.js'))) for (const [, r] of readFileSync(join(web, f), 'utf8').matchAll(/from 'three\/addons\/([^']+)'/g)) addon(r);

let html = readFileSync(join(web, 'index.html'), 'utf8'); const swap = (a, b) => { if (!html.includes(a)) throw new Error(`index.html changed: ${a}`); html = html.replace(a, b); };
swap('</title>', `</title>
<meta name="claude:search" content="A talking game set outside a neon disco in Brooklyn, 1983. Chat with the bouncer, a waitress on roller skates, the DJ and a show-off in a white suit to piece together tonight's password, and work out which of them is lying. A 3D street scene with music, played by voice or typing, like an AI character mystery.">`);
swap('/lib/three/build/three.module.js', './lib/three.module.js'); swap('/lib/three/examples/jsm/', './lib/addons/');
swap('<body data-screen="door">', '<body data-screen="door" data-home="claude">');
swap('  <div id="extras" hidden></div>\n', '  <div id="extras" hidden></div>\n  <claude-share></claude-share>\n');
writeFileSync(join(out, 'index.html'), html); console.log(`Ready to publish: ${out}`);
