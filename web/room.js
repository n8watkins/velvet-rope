// The room inside the Velvet: a floor of light, a mirror ball, the booth and people dancing.
// It stays hidden, and costs nothing, until the doors open.
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { paint, mesh, smooth, lerp } from './person.js';
import { gold, guest } from './cast.js';
import { neonWord, PINK, CYAN, AMBER } from './club.js';
import { Dancer, hit } from './acting.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
// The room runs away from the doors. One unit is one metre.
const FRONT = -1.95, BACK = -12.6, WIDE = 5.6, HIGH = 4.5, BALL = V(0, 3.45, -7.1), BOOTH = V(0, 0.42, -11.35);

// Every mirror on the ball throws one spot of light, wherever a surface happens to be.
const SPOTS = `
  float rnd(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  vec3 hue(float a){ return .55 + .45 * cos(6.2831 * (vec3(.0, .62, .35) + a)); }
  vec3 spots(vec3 w){
    vec3 d = w - ball; float r = length(d); d /= r;
    float lat = asin(clamp(d.y, -1., 1.)) * 7., row = floor(lat + .5), ring = cos(row / 7.), n = max(3., floor(30. * ring));
    float a = atan(d.x, d.z) / 6.2831 * n + t * .055 * n, id = mod(floor(a), n);
    vec2 off = vec2((fract(a) - .5) * 6.2831 / n * ring, (lat - row) / 7.); float keep = rnd(vec2(id, row));
    float spot = smoothstep(.036, .016, length(off * vec2(1., 1.25))) * step(.3, keep);
    return spot * mix(vec3(1., .95, .86), hue(keep * 3.), .55) * (1.5 / (1. + .05 * r * r)) * (.75 + .5 * pulse);
  }`;
const WORLD = 'varying vec3 w; varying vec2 v; void main(){ v = uv; vec4 q = modelMatrix * vec4(position, 1.); w = q.xyz; gl_Position = projectionMatrix * viewMatrix * q; }';
const END = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';

const FloorOfLight = {
  name: 'FloorOfLight',
  uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, t: { value: 0 }, beat: { value: 0 }, pulse: { value: 0 }, ball: { value: BALL } },
  vertexShader: 'uniform mat4 textureMatrix; varying vec4 m; varying vec3 w; void main(){ m = textureMatrix * vec4(position, 1.); vec4 q = modelMatrix * vec4(position, 1.); w = q.xyz; gl_Position = projectionMatrix * viewMatrix * q; }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float t, beat, pulse; uniform vec3 ball; varying vec4 m; varying vec3 w; ${SPOTS}
    void main(){
      vec2 p = (w.xz - vec2(0., -7.1)) / .8 + .5, id = floor(p), f = abs(fract(p) - .5); bool lit = abs(w.x) < 3.6 && abs(w.z + 7.1) < 3.2;
      vec3 c;
      if (lit) {
        // Four patterns take turns, one every sixteen beats.
        float k = floor(beat), show = mod(floor(beat / 16.), 4.), d = length(id), v;
        if (show < 1.) v = step(.5, fract((id.x + id.y + k) * .5)); else if (show < 2.) v = step(.5, fract(d * .34 - beat * .25)); else if (show < 3.) v = step(.45, rnd(id + k * 1.7)); else v = step(.5, fract((abs(id.x) + abs(id.y)) * .25 - k * .25));
        float edge = smoothstep(.485, .44, max(f.x, f.y)), warm = 1. - .55 * dot(f, f) * 4.;
        vec3 tone = hue(rnd(id * 1.3 + floor(beat / 4.) * .37) * .6 + floor(beat / 8.) * .21);
        c = tone * edge * warm * mix(.10, .62 + .34 * pulse, v) + vec3(.014, .008, .02);
      } else c = vec3(.028, .010, .034) * (.7 + .5 * rnd(floor(w.xz * 60.)));
      vec3 seen = texture2D(tDiffuse, m.xy / m.w).rgb; float up = clamp(normalize(cameraPosition - w).y, 0., 1.);
      c += seen * (lit ? mix(.55, .14, up) : .10) + spots(w) * (lit ? .35 : .55);
      gl_FragColor = vec4(c, 1.); ${END}
    }`,
};

export class Room {
  constructor(scene, { detail = 1 } = {}) {
    const root = this.root = new THREE.Group(), fine = detail > 0.5; root.visible = false; scene.add(root);
    this.now = { t: { value: 0 }, beat: { value: 0 }, pulse: { value: 0 }, ball: { value: BALL } };
    const shade = (body, more = {}) => new THREE.ShaderMaterial({ uniforms: this.now, vertexShader: WORLD, fragmentShader: `uniform float t, beat, pulse; uniform vec3 ball; varying vec3 w; varying vec2 v; ${SPOTS} void main(){ vec3 c; ${body} gl_FragColor = vec4(c + spots(w) * .8, 1.); ${END} }`, ...more });
    const plane = (w, h, m, x, y, z, ry = 0, rx = 0) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); o.position.set(x, y, z); o.rotation.set(rx, ry, 0); root.add(o); return o; };
    const long = FRONT - BACK, mid = (FRONT + BACK) / 2;

    // Back wall: arches of light rolling outward from the booth.
    plane(WIDE * 2, HIGH, shade(`vec2 p = vec2(w.x, w.y - 1.05); float r = length(p); c = mix(vec3(.10, .012, .09), vec3(.030, .008, .055), w.y / 4.5);
      for (int i = 0; i < 6; i++) { float f = float(i), at = 1.72 + f * .36, band = smoothstep(.13, .11, abs(r - at)), tube = smoothstep(.028, .012, abs(r - at)), on = .35 + .65 * pow(.5 + .5 * cos(6.2831 * (beat * .5 - f / 6.)), 3.);
        vec3 k = f < 1. ? vec3(1., .75, .22) : f < 2. ? vec3(1., .46, .10) : f < 3. ? vec3(1., .20, .16) : f < 4. ? vec3(1., .10, .48) : f < 5. ? vec3(.62, .14, .95) : vec3(.12, .55, 1.); c += k * (band * .15 + tube * 1.25 * on + exp(-abs(r - at) * 9.) * .05 * on); }`), 0, HIGH / 2, BACK);
    // Side walls: the same stripes, running past you toward the booth.
    const side = shade(`c = mix(vec3(.085, .012, .085), vec3(.024, .007, .05), w.y / 4.5);
      for (int i = 0; i < 4; i++) { float f = float(i), at = 1.35 + f * .3, l = abs(w.y - at), on = .4 + .6 * pow(.5 + .5 * cos(6.2831 * (beat * .5 + w.z * .09 - f * .12)), 3.); vec3 k = f < 1. ? vec3(1., .46, .10) : f < 2. ? vec3(1., .20, .16) : f < 3. ? vec3(1., .10, .48) : vec3(.12, .55, 1.); c += k * (smoothstep(.10, .085, l) * .13 + smoothstep(.022, .008, l) * 1.1 * on); }
      float post = smoothstep(.16, .15, abs(mod(w.z, 2.66) - 1.33)); c = mix(c, vec3(.05, .02, .07) + .10 * hue(w.y * .3 + t * .05), post);`);
    plane(long, HIGH, side, -WIDE, HIGH / 2, mid, Math.PI / 2); plane(long, HIGH, side, WIDE, HIGH / 2, mid, -Math.PI / 2);
    // Ceiling: rows of little bulbs that chase the beat.
    plane(WIDE * 2, long, shade(`vec2 q = w.xz * 1.6, id = floor(q); float b = smoothstep(.13, .07, length(fract(q) - .5)), on = step(.66, fract((id.x + id.y) / 3. + floor(beat * 2.) / 3.)); c = vec3(.020, .008, .034) + b * vec3(1., .66, .30) * mix(.12, .95, on);`), 0, HIGH, mid, 0, Math.PI / 2);

    const floor = this.floor = new Reflector(new THREE.PlaneGeometry(WIDE * 2, long), { textureWidth: Math.round(900 * detail), textureHeight: Math.round(900 * detail), clipBias: 0.002, multisample: fine ? 4 : 0, shader: FloorOfLight });
    floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0.004, mid); root.add(floor); this.sync = [this.now, floor.material.uniforms];

    // The ball.
    const tiles = paint(1024, 512, (g, w, h) => { let s = 21; const r = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646; g.fillStyle = '#08040e'; g.fillRect(0, 0, w, h); for (let y = 0; y < 20; y++) for (let x = 0; x < 42; x++) { const v = r() ** 2.4; g.fillStyle = `hsl(${[320, 190, 35, 280][Math.floor(r() * 4)]},${v > 0.5 ? 30 : 70}%,${12 + v * 88}%)`; g.fillRect(x * w / 42 + 1.5, y * h / 20 + 1.5, w / 42 - 3, h / 20 - 3); } });
    this.ball = mesh(new THREE.SphereGeometry(0.46, 42, 20), new THREE.MeshBasicMaterial({ map: tiles, toneMapped: false }), BALL.x, BALL.y, BALL.z); this.ball.castShadow = false;
    root.add(this.ball, mesh(new THREE.CylinderGeometry(0.012, 0.012, HIGH - BALL.y - 0.4, 8), gold, BALL.x, (HIGH + BALL.y + 0.42) / 2, BALL.z));

    // Beams that sweep the smoke.
    this.beams = [[-3.4, -5.2, PINK], [3.4, -5.2, CYAN], [-2.2, -8.6, AMBER], [2.2, -8.6, 0x9a4dff], [-4.2, -10.4, CYAN], [4.2, -10.4, PINK]].slice(0, fine ? 6 : 4).map(([x, z, color], i) => {
      const g = new THREE.CylinderGeometry(0.05, 0.62, 4.6, 28, 1, true); g.translate(0, -2.3, 0);
      const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { ...this.now, color: { value: new THREE.Color(color) } },
        vertexShader: 'varying vec2 v; varying float e; void main(){ v = uv; vec4 q = modelViewMatrix * vec4(position, 1.); e = abs(dot(normalize(normalMatrix * normal), normalize(-q.xyz))); gl_Position = projectionMatrix * q; }',
        fragmentShader: 'uniform vec3 color; uniform float pulse; varying vec2 v; varying float e; void main(){ gl_FragColor = vec4(color * pow(e, 1.8) * pow(v.y, 1.5) * (.16 + .20 * pulse), 1.); }' });
      const o = new THREE.Mesh(g, m); o.position.set(x, HIGH - 0.12, z); o.renderOrder = 4; root.add(o, mesh(new THREE.SphereGeometry(0.1, 16, 10), this.lens(color), x, HIGH - 0.12, z)); return { o, i };
    });

    this.booth(root); const word = neonWord('VELVET', 'Monoton', '#ff2f8e', '#ffe3f0', 2.9, 0.83, 400); word.position.set(0, 3.42, BACK + 0.12); root.add(word);

    // Regulars. The same three wardrobes, dyed.
    const cast = [['donna', -2.35, -6.5, 0.5, 'hustle', 0], ['dez', 2.2, -6.7, -0.4, 'wave', 2, { trousers: 0x1f6fd6 }], ['farrah', -0.55, -7.3, 0.15, 'hustle', 2, { trousers: 0xe0335f }], ['dez', -2.9, -8.6, 0.7, 'roll', 0, { trousers: 0xd9480f }], ['farrah', 1.0, -7.7, -0.3, 'bop', 1], ['donna', 2.0, -9.1, -0.2, 'wave', 0, { trousers: 0x7b3ff2 }], ['farrah', -1.3, -9.3, 0.2, 'roll', 1, { trousers: 0xf2f0e6 }], ['dez', 2.9, -9.5, -0.5, 'hustle', 0]].slice(0, fine ? 8 : 5);
    this.dancers = cast.map(([kind, x, z, yaw, dance, offset, over]) => {
      const p = guest(kind, fine ? 0.45 : 0.35, over), h = new THREE.Group(); h.position.set(x, 0.01, z); h.rotation.y = yaw; h.add(p.group); root.add(h); p.group.traverse((o) => { o.castShadow = false; });
      return Object.assign(new Dancer(p, dance, { offset, energy: 1.3 }), { h, yaw, x });
    });
  }

  lens(color) { const m = new THREE.MeshBasicMaterial({ color, toneMapped: false }); m.color.multiplyScalar(1.6); return m; }

  booth(root) {
    const g = new THREE.Group(); g.position.set(0, 0, BOOTH.z + 0.62); root.add(g);
    const dark = new THREE.MeshStandardMaterial({ color: 0x1d1226, roughness: 0.4, metalness: 0.3 }), black = new THREE.MeshStandardMaterial({ color: 0x120e18, roughness: 0.5 }), cone = new THREE.MeshStandardMaterial({ color: 0x3a3342, roughness: 0.4, side: THREE.DoubleSide });
    g.add(mesh(new THREE.BoxGeometry(4.4, BOOTH.y, 2.2), dark, 0, BOOTH.y / 2, -0.75), mesh(new THREE.BoxGeometry(2.7, 0.92, 0.6), dark, 0, BOOTH.y + 0.46, 0), mesh(new THREE.BoxGeometry(2.86, 0.05, 0.74), gold, 0, BOOTH.y + 0.94, 0));
    // The front of the booth: bars that jump with the music.
    const bars = new THREE.Mesh(new THREE.PlaneGeometry(2.56, 0.8), new THREE.ShaderMaterial({ uniforms: this.now, toneMapped: false, vertexShader: WORLD, fragmentShader: `uniform float t, beat, pulse; uniform vec3 ball; varying vec3 w; varying vec2 v; ${SPOTS}
      void main(){ float n = 22., id = floor(v.x * n), low = abs(id - 10.5) / 11.; float h = .18 + .72 * mix(pulse, .5 + .5 * sin(t * (5. + 6. * rnd(vec2(id, 2.))) + id), .25 + .6 * low) * (.55 + .45 * rnd(vec2(id, floor(beat * 2.)))); vec2 f = vec2(fract(v.x * n), fract(v.y * 13.)); float cell = step(.14, f.x) * step(f.x, .86) * step(.2, f.y), on = step(floor(v.y * 13.) / 13., h); vec3 k = mix(vec3(.10, .85, .95), mix(vec3(1., .78, .20), vec3(1., .10, .45), smoothstep(.45, .8, v.y)), smoothstep(.12, .45, v.y)); gl_FragColor = vec4(k * cell * mix(.05, 1.15, on), 1.); #include <colorspace_fragment>
      }`.replace('#include', '\n#include') })); bars.position.set(0, BOOTH.y + 0.46, 0.306); g.add(bars);
    this.records = [-0.72, 0.72].map((x) => { const r = new THREE.Group(); r.position.set(x, BOOTH.y + 0.99, 0.02); const label = mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.018, 24), this.lens(x < 0 ? PINK : AMBER)), dot = mesh(new THREE.BoxGeometry(0.03, 0.02, 0.09), black, 0.03, 0.002, 0); r.add(mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.014, 40), black), label, dot); g.add(r); return r; });
    this.cones = []; for (const s of [-1, 1]) for (const [y, h, r] of [[0, 1.35, 0.32], [1.35, 1.05, 0.24]]) { const b = new THREE.Group(); b.position.set(s * 2.75, y, -0.2); b.rotation.y = -s * 0.22; b.add(mesh(new THREE.BoxGeometry(0.98, h - 0.03, 0.7), black, 0, h / 2, 0)); const c = new THREE.Group(); c.position.set(0, h * 0.5, 0.355); const k = mesh(new THREE.ConeGeometry(r * 0.95, 0.1, 36, 1, true), cone); k.rotation.x = -Math.PI / 2; k.position.z = -0.03; c.add(mesh(new THREE.TorusGeometry(r, 0.018, 10, 44), gold), k, mesh(new THREE.SphereGeometry(r * 0.3, 20, 12), black, 0, 0, -0.04)); b.add(c); g.add(b); this.cones.push(c); }
    g.traverse((o) => { o.castShadow = false; });
  }

  update(dt, t, beat) {
    const b = hit(beat, 1.6); for (const u of this.sync) { u.t.value = t; u.beat.value = beat; u.pulse.value = b; }
    this.ball.rotation.y = t * 0.35; for (const r of this.records) r.rotation.y = -t * 3.49; // 33 and a third
    for (const [i, c] of this.cones.entries()) c.scale.setScalar(1 + (i % 2 ? 0.02 : 0.05) * b);
    for (const { o, i } of this.beams) o.rotation.set(0.42 * Math.sin(t * 0.7 + i * 1.9), 0, 0.55 * Math.sin(t * 0.53 + i * 2.4));
    for (const d of this.dancers) { d.h.rotation.y = d.yaw + 0.25 * Math.sin(beat * Math.PI / 8 + d.x); d.h.position.x = d.x + 0.12 * Math.sin(beat * Math.PI / 4 + d.yaw * 9); d.update(dt, beat); }
  }
}
export { BOOTH, BALL, smooth, lerp };
