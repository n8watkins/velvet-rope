// The street outside the Velvet: facade, neon, glass doors, wet asphalt, rope.
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { paint, mesh, lerp, clamp, smooth } from './person.js';
import { gold, shadowDancer } from './cast.js';
import { Dancer, DANCE_NAMES, hit } from './acting.js';

export const PINK = 0xff2f8e, CYAN = 0x2fd8ff, AMBER = 0xff9a2e;
const glow = (color, k = 1) => { const m = new THREE.MeshBasicMaterial({ color }); m.color.multiplyScalar(k); m.toneMapped = false; return m; };
const tube = (pts, r, m, closed = false, seg = 80) => { const o = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), closed, 'catmullrom', 0.02), seg, r, 8, closed), m); o.castShadow = false; return o; };

export function neonWord(text, font, color, core, w, h, size) {
  const map = paint(2048, Math.round(2048 * h / w), (g, W, H) => {
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `${size}px ${font}`; g.lineJoin = 'round';
    for (const [blur, a] of [[90, 0.55], [40, 0.7], [14, 1]]) { g.shadowColor = color; g.shadowBlur = blur; g.globalAlpha = a; g.fillStyle = color; g.fillText(text, W / 2, H / 2); }
    g.globalAlpha = 1; g.shadowBlur = 6; g.fillStyle = core; g.fillText(text, W / 2, H / 2);
  });
  const m = new THREE.MeshBasicMaterial({ map, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); o.renderOrder = 3; return o;
}

// Asphalt with puddles: the mirror image is smeared downward, the way neon runs on a wet street.
const WetStreet = {
  name: 'WetStreet',
  uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, tRough: { value: null } },
  vertexShader: `uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vWorld;
    void main(){ vUv = textureMatrix * vec4(position,1.); vec4 w = modelMatrix * vec4(position,1.); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform sampler2D tRough; varying vec4 vUv; varying vec3 vWorld;
    void main(){
      vec2 uv = vUv.xy / vUv.w, g = vWorld.xz;
      vec3 n = texture2D(tRough, g*.21).rgb, f = texture2D(tRough, g*1.7).rgb;
      float puddle = smoothstep(.44,.6,n.r), rough = mix(1.,.16,puddle);
      vec2 wob = (f.rg-.5)*mix(.03,.006,puddle);
      vec3 c = vec3(0.); float s = 0.;
      for(int i=0;i<11;i++){ float k = float(i)/10., w = 1.-k*.72; c += texture2D(tDiffuse, uv + wob*(1.+k) + vec2((f.b-.5)*.02*k, (k-.12)*.17*rough)).rgb*w; s += w; }
      c /= s;
      float fres = mix(.34,.85, pow(1.-clamp(normalize(cameraPosition-vWorld).y,0.,1.),2.));
      vec3 base = vec3(.016,.012,.026)*(.7+f.r*.7);
      vec3 col = base + c*fres*mix(.6,1.05,puddle);
      float d = length(vWorld.xz-vec2(0.,1.)); col *= smoothstep(15.,4.,d);
      gl_FragColor = vec4(col,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};

const noiseMap = () => {
  const n = 256, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'), im = g.createImageData(n, n);
  let seed = 9; const r = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const layer = (cells) => { const v = Array.from({ length: cells * cells }, r); return (x, y) => { const X = x * cells, Y = y * cells, i = Math.floor(X), j = Math.floor(Y), a = smooth(0, 1, X - i), b = smooth(0, 1, Y - j), at = (p, q) => v[(p % cells) + (q % cells) * cells]; return lerp(lerp(at(i, j), at(i + 1, j), a), lerp(at(i, j + 1), at(i + 1, j + 1), a), b); }; };
  for (let ch = 0; ch < 3; ch++) { const o = [layer(4), layer(9), layer(22), layer(64)]; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) im.data[(y * n + x) * 4 + ch] = 255 * clamp(o.reduce((s, f, i) => s + f(x / n, y / n) * [0.5, 0.25, 0.15, 0.1][i], 0)); }
  for (let i = 3; i < im.data.length; i += 4) im.data[i] = 255;
  g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
};

export class Club {
  constructor(scene, { detail = 1 } = {}) {
    this.scene = scene; this.open = 0; this.wantOpen = 0; this.unhook = 0; this.wantUnhook = 0; this.party = 0;
    const root = this.root = new THREE.Group(); scene.add(root); const Z = -1.75; this.Z = Z;

    // Wall: glazed plum brick.
    const brick = paint(1024, 1024, (g, w, h) => {
      let s = 5; const r = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
      g.fillStyle = '#140a1c'; g.fillRect(0, 0, w, h);
      for (let j = 0; j < 16; j++) for (let i = -1; i < 8; i++) { const v = r(); g.fillStyle = `hsl(${286 + v * 26},${38 + v * 12}%,${13 + v * 7}%)`; g.beginPath(); g.roundRect(i * 128 + (j % 2) * 64 + 4, j * 64 + 4, 120, 56, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.05)'; g.fillRect(i * 128 + (j % 2) * 64 + 10, j * 64 + 8, 108, 5); }
    });
    brick.wrapS = brick.wrapT = THREE.RepeatWrapping;
    const wallMat = (rx, ry) => { const t = brick.clone(); t.repeat.set(rx, ry); return new THREE.MeshStandardMaterial({ map: t, bumpMap: t, bumpScale: 1.6, roughness: 0.42 }); };
    for (const s of [-1, 1]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 5.4), wallMat(4, 3.4)); w.position.set(s * (1.32 + 3.2), 2.7, Z); w.receiveShadow = true; root.add(w); }
    const lintel = new THREE.Mesh(new THREE.PlaneGeometry(2.64, 2.75), wallMat(1.65, 1.73)); lintel.position.set(0, 2.65 + 1.375, Z); root.add(lintel);

    // Doorway and the glass double doors.
    const chrome = new THREE.MeshStandardMaterial({ color: 0xb06a3a, roughness: 0.34, metalness: 1 }), frame = new THREE.Group(); root.add(frame);
    for (const [x, y, w, h] of [[-1.3, 1.32, 0.08, 2.7], [1.3, 1.32, 0.08, 2.7], [0, 2.67, 2.68, 0.08]]) { const b = mesh(new THREE.BoxGeometry(w, h, 0.26), chrome, x, y, Z + 0.03); frame.add(b); }
    this.doors = [-1, 1].map((s) => {
      const g = new THREE.Group(); g.position.set(s * 1.26, 0, Z - 0.02); const W = 1.24;
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.12, 2.42), new THREE.MeshStandardMaterial({ color: 0x2a0b33, transparent: true, opacity: 0.2, roughness: 0.04, metalness: 0.6, depthWrite: false })); pane.position.set(-s * W / 2, 1.3, 0); g.add(pane);
      for (const [x, y, w, h] of [[0.03, 1.3, 0.05, 2.58], [W - 0.025, 1.3, 0.045, 2.58], [W / 2, 0.06, W, 0.12], [W / 2, 2.57, W, 0.05]]) g.add(mesh(new THREE.BoxGeometry(w, h, 0.06), chrome, -s * x, y, 0));
      const handle = mesh(new THREE.TorusGeometry(0.17, 0.018, 10, 28, Math.PI), gold, -s * (W - 0.1), 1.12, 0.05); handle.rotation.z = s > 0 ? Math.PI / 2 : -Math.PI / 2; g.add(handle);
      root.add(g); return { g, s };
    });

    // Inside: a wall of moving light with people in front of it.
    this.light = { t: { value: 0 }, beat: { value: 0 }, open: { value: 0 } };
    const inside = new THREE.Mesh(new THREE.PlaneGeometry(9, 5), new THREE.ShaderMaterial({
      uniforms: this.light, toneMapped: false,
      vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec2 v; uniform float t, beat, open;
        vec3 pal(float a){ return .5+.5*cos(6.2831*(vec3(.0,.62,.35)+a)); }
        void main(){
          vec2 p = (v-.5)*vec2(9.,5.); float k = pow(.5+.5*cos(beat*6.2831),2.);
          vec3 c = mix(vec3(1.,.2,.04), vec3(.34,.0,.34), smoothstep(-1.5,1.3,p.y+.2*sin(t*.4)))*(.5+.4*k);
          for(int i=0;i<6;i++){ float f=float(i), a = .9*sin(t*.55+f*1.7)+f*.12-.3; vec2 o = vec2(f*1.5-3.7,2.7), d = p-o; float ang = atan(d.x,-d.y)-a; c += pal(f*.19+floor(beat/4.)*.13)*exp(-ang*ang*70.)*smoothstep(6.,0.,length(d))*(.95+.7*k); }
          vec2 q = p*2.6+vec2(t*.55,t*.21); vec2 cell = floor(q); float h = fract(sin(dot(cell,vec2(12.98,78.2)))*43758.5); c += smoothstep(.2,.02,length(fract(q)-.5))*step(.72,h)*vec3(1.,.93,.8)*(.35+.65*sin(t*3.+h*40.)*.5+.3);
          vec2 tile = floor(vec2(p.x*1.6, v.y*22.)); float f2 = fract(sin(dot(tile+floor(beat),vec2(3.1,17.7)))*911.); if(v.y<.16) c = pal(f2)*(.35+.6*step(.45,f2));
          gl_FragColor = vec4(c*(.62+.6*open),1.);
          #include <colorspace_fragment>
        }`,
    })); inside.position.set(0, 1.75, Z - 3.6); root.add(inside); this.glimpse = [inside];
    this.crowd = Array.from({ length: detail > 0.5 ? 6 : 4 }, (_, i) => {
      const p = shadowDancer(i), holder = new THREE.Group(); holder.position.set([-0.98, 0.95, -0.35, 0.42, -1.7, 1.75][i], 0.02, Z - [1.2, 1.35, 2.1, 1.9, 2.0, 2.3][i]); holder.rotation.y = (i - 2.5) * 0.3; holder.add(p.group); root.add(holder); this.glimpse.push(holder);
      p.group.traverse((o) => { o.castShadow = false; });
      return new Dancer(p, DANCE_NAMES[i % 4], { offset: (i % 2) * 2, energy: 1.2 });
    });
    const ball = this.ball = mesh(new THREE.SphereGeometry(0.3, 40, 28), new THREE.MeshBasicMaterial({ toneMapped: false, map: paint(1024, 512, (g, w, h) => {
      let s = 21; const r = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646; g.fillStyle = '#0b0512'; g.fillRect(0, 0, w, h);
      for (let y = 0; y < 16; y++) for (let x = 0; x < 34; x++) { const v = r() ** 3; g.fillStyle = `hsl(${[320, 190, 35, 280][Math.floor(r() * 4)]},${v > 0.5 ? 40 : 75}%,${14 + v * 86}%)`; g.fillRect(x * w / 34 + 2, y * 32 + 2, w / 34 - 4, 28); }
    }) }), -0.72, 2.12, Z - 0.9); ball.castShadow = false; root.add(ball); this.glimpse.push(ball);

    // Neon.
    this.pink = glow(0xff1478, 1.9); this.cyan = glow(0x00b4ff, 1.7); this.amber = glow(0xff7a10, 1.7);
    root.add(tube([[-1.56, 0.02, Z + 0.1], [-1.56, 2.35, Z + 0.1], [-1.4, 2.82, Z + 0.1], [-0.95, 2.92, Z + 0.1], [0.95, 2.92, Z + 0.1], [1.4, 2.82, Z + 0.1], [1.56, 2.35, Z + 0.1], [1.56, 0.02, Z + 0.1]], 0.021, this.cyan));
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) root.add(tube([[s * 1.8, 1.0 + i * 0.13, Z + 0.08], [s * 6.5, 1.0 + i * 0.13, Z + 0.08]], 0.014, [this.pink, this.amber, this.pink][i], false, 4));
    const word = this.word = neonWord('VELVET', 'Monoton', '#ff2f8e', '#ffe3f0', 3.5, 1.0, 400); word.position.set(0, 3.43, Z + 0.22); root.add(word);

    // Canopy bulbs that chase on the beat.
    const N = 46; this.bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.03, 10, 8), new THREE.MeshBasicMaterial({ toneMapped: false }), N); const o = new THREE.Object3D();
    for (let i = 0; i < N; i++) { const f = i / (N - 1) * 2 - 1; o.position.set(f * 2.05, 3.0 + 0.0 * f, Z + 0.52 - 0.32 * f * f); o.updateMatrix(); this.bulbs.setMatrixAt(i, o.matrix); this.bulbs.setColorAt(i, new THREE.Color(1, 1, 1)); } root.add(this.bulbs);
    const canopy = mesh(new THREE.BoxGeometry(4.3, 0.09, 0.6), new THREE.MeshStandardMaterial({ color: 0x2a0d2e, roughness: 0.3, metalness: 0.4 }), 0, 3.05, Z + 0.22); root.add(canopy);

    // Ground: a strip of carpet over the wet street.
    this.rough = noiseMap();
    const street = this.street = new Reflector(new THREE.PlaneGeometry(26, 18), { textureWidth: Math.round(1024 * detail), textureHeight: Math.round(1024 * detail), clipBias: 0.002, multisample: detail > 0.5 ? 4 : 0, shader: WetStreet });
    street.material.uniforms.tRough.value = this.rough; street.rotation.x = -Math.PI / 2; street.position.set(0, 0, 6.1 - 1.9); root.add(street);
    const carpet = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 3.7), new THREE.MeshStandardMaterial({ roughness: 0.95, map: paint(512, 820, (g, w, h) => { g.fillStyle = '#8c1230'; g.fillRect(0, 0, w, h); g.strokeStyle = '#d79a3c'; g.lineWidth = 12; g.strokeRect(24, -40, w - 48, h + 10); let s = 11; const r = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646; for (let i = 0; i < 9000; i++) { g.fillStyle = r() > 0.5 ? 'rgba(0,0,0,.10)' : 'rgba(255,170,150,.05)'; g.fillRect(r() * w, r() * h, 3, 5); } }) }));
    carpet.rotation.x = -Math.PI / 2; carpet.position.set(0, 0.006, Z + 1.85); carpet.receiveShadow = true; root.add(carpet);

    // Rope and posts. The rope hooks off the right post when you're in.
    this.posts = [-1.02, 1.02].map((x) => {
      const g = new THREE.Group(), pts = [[0, 0], [0.165, 0], [0.16, 0.025], [0.05, 0.05], [0.026, 0.09], [0.024, 0.9], [0.04, 0.92], [0.04, 0.96], [0.022, 0.98], [0.05, 1.02], [0.052, 1.05], [0.03, 1.09], [0, 1.1]];
      const post = mesh(new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(...p)), 32), new THREE.MeshStandardMaterial({ color: 0xd98f22, roughness: 0.42, metalness: 0.9 })); g.add(post); g.position.set(x, 0, 0.72); root.add(g); return g;
    });
    this.rope = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ color: 0xc1123f, roughness: 0.62, emissive: 0x2a0010 })); this.rope.castShadow = true; this.rope.frustumCulled = false; root.add(this.rope);
    this.hooks = [0, 1].map(() => { const h = mesh(new THREE.SphereGeometry(0.036, 14, 10), gold); root.add(h); return h; });
    this.layRope(0);

    // Skyline and steam behind the queue.
    const sky = new THREE.Mesh(new THREE.PlaneGeometry(40, 14), new THREE.MeshBasicMaterial({ map: paint(1024, 360, (g, w, h) => { const s = g.createLinearGradient(0, 0, 0, h); s.addColorStop(0, '#07030f'); s.addColorStop(0.75, '#2a0c3c'); s.addColorStop(1, '#61194f'); g.fillStyle = s; g.fillRect(0, 0, w, h); }), fog: false })); sky.position.set(0, 6, Z - 6); root.add(sky); this.glimpse.push(sky);
    this.corner(Z);
    this.lamps();
  }

  // Otis's corner: a crate of records, a speaker box, and a poster going on the wall.
  corner(Z) {
    const root = this.root, c = new THREE.Group(); c.position.set(4.12, 0, -1.02); c.rotation.y = -0.35; root.add(c);
    const crate = new THREE.MeshStandardMaterial({ color: 0xd2571f, roughness: 0.55 }), W = 0.46, H = 0.32, D = 0.38;
    for (const [w, h, d, x, y, z] of [[W, 0.02, D, 0, 0.03, 0], [W, H, 0.02, 0, H / 2 + 0.02, D / 2], [W, H, 0.02, 0, H / 2 + 0.02, -D / 2], [0.02, H, D, W / 2, H / 2 + 0.02, 0], [0.02, H, D, -W / 2, H / 2 + 0.02, 0]]) c.add(mesh(new THREE.BoxGeometry(w, h, d), crate, x, y, z));
    const hues = [335, 190, 42, 275, 18, 160, 300, 210, 55, 350, 120, 25]; hues.forEach((hue, i) => { const s = mesh(new THREE.BoxGeometry(0.31, 0.31, 0.012), new THREE.MeshStandardMaterial({ color: new THREE.Color(`hsl(${hue},75%,${42 + (i % 3) * 10}%)`), roughness: 0.6 }), 0.02 * Math.sin(i * 3), 0.24 + 0.012 * Math.sin(i * 5), -0.16 + i * 0.028); s.rotation.x = -0.12 + 0.02 * Math.sin(i * 7); c.add(s); });
    const box = new THREE.Group(); box.position.set(4.3, 0, -1.42); box.rotation.y = -0.4; root.add(box); const black = new THREE.MeshStandardMaterial({ color: 0x17131d, roughness: 0.6 }), cone = new THREE.MeshStandardMaterial({ color: 0x3a3342, roughness: 0.4 });
    box.add(mesh(new THREE.BoxGeometry(0.62, 1.16, 0.44), black, 0, 0.58, 0)); this.cones = [[0.34, 0.21], [0.82, 0.15]].map(([y, r]) => { const g = new THREE.Group(); g.position.set(0, y, 0.225); const ring = mesh(new THREE.TorusGeometry(r, 0.014, 10, 40), gold), k = mesh(new THREE.ConeGeometry(r * 0.96, 0.07, 36, 1, true), cone); cone.side = THREE.DoubleSide; k.rotation.x = -Math.PI / 2; k.position.z = -0.02; g.add(ring, k, mesh(new THREE.SphereGeometry(r * 0.3, 20, 12), black, 0, 0, -0.03)); box.add(g); return g; });
    const poster = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 1.2), new THREE.MeshStandardMaterial({ roughness: 0.8, map: paint(512, 716, (g, w, h) => {
      g.fillStyle = '#f2c14b'; g.fillRect(0, 0, w, h); for (let i = 0; i < 24; i++) { g.fillStyle = i % 2 ? '#e8532f' : '#f2c14b'; g.beginPath(); g.moveTo(w / 2, h * 0.52); g.arc(w / 2, h * 0.52, 620, i * Math.PI / 12, (i + 1) * Math.PI / 12); g.fill(); }
      g.fillStyle = '#17131d'; g.beginPath(); g.arc(w / 2, h * 0.52, 165, 0, 7); g.fill(); g.strokeStyle = 'rgba(255,255,255,.12)'; for (let r = 70; r < 160; r += 9) { g.beginPath(); g.arc(w / 2, h * 0.52, r, 0, 7); g.stroke(); } g.fillStyle = '#ff2f8e'; g.beginPath(); g.arc(w / 2, h * 0.52, 56, 0, 7); g.fill();
      g.fillStyle = '#2a0c3c'; g.fillRect(0, 0, w, 150); g.fillRect(0, h - 118, w, 118); g.fillStyle = '#ffeeda'; g.textAlign = 'center'; g.font = '66px Righteous'; g.fillText('D.J. OTIS', w / 2, 100); g.font = '40px Righteous'; g.fillText('FRIDAYS ’TIL LATE', w / 2, h - 46);
    }) })); poster.position.set(2.62, 1.98, Z + 0.02); poster.rotation.z = -0.035; root.add(poster);
  }

  // Swap the glimpse through the glass for the real room, and lend it the street's lights:
  // adding new ones would make every material on the street compile again, mid-song.
  reveal(on) {
    for (const o of this.glimpse) o.visible = !on;
    for (const [light, at, aim, power, reach] of this.lent) {
      light.userData.home ??= { p: light.position.clone(), a: light.target?.position.clone(), i: light.intensity, d: light.distance, c: light.angle }; const h = light.userData.home;
      light.position.copy(on ? new THREE.Vector3(...at) : h.p); if (light.target) { light.target.position.copy(on ? new THREE.Vector3(...aim) : h.a); light.angle = on ? 0.75 : h.c; } light.intensity = on ? power : h.i; light.distance = on ? reach : h.d;
    }
  }

  // The street lamp favors whoever you are talking to.
  follow(x, z, dt, power = 1) { const k = Math.min(1, dt * 2.6); this.key.intensity += (40 * power - this.key.intensity) * k; const p = this.key.position, t = this.key.target.position; p.x += (x * 1.0 + (x > 0.5 ? -0.6 : 1.3) - p.x) * k; p.z += (4.0 + z * 0.8 - p.z) * k; t.x += (x - t.x) * k; t.z += (z - t.z) * k; }

  lamps() {
    const s = this.scene; s.fog = new THREE.Fog(0x12061c, 7, 17);
    s.add(new THREE.HemisphereLight(0x6a4a9a, 0x2a0a22, 0.75));
    const key = this.key = new THREE.SpotLight(0xffd9b0, 40, 11, 0.42, 0.9, 1.6); key.position.set(1.3, 3.9, 4.0); key.target.position.set(0, 1.1, 0); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.0006; key.shadow.normalBias = 0.02; key.shadow.radius = 5; s.add(key, key.target);
    const p = this.rimPink = new THREE.SpotLight(PINK, 40, 9, 0.95, 0.8, 1.5); p.position.set(-2.6, 2.7, -1.3); p.target.position.set(0, 1.35, 0.1); s.add(p, p.target);
    const c = this.rimCyan = new THREE.SpotLight(CYAN, 36, 9, 0.95, 0.8, 1.5); c.position.set(2.6, 2.5, -1.3); c.target.position.set(0, 1.35, 0.1); s.add(c, c.target);
    this.spill = new THREE.PointLight(0xff6a3c, 5, 5.5, 1.8); this.spill.position.set(0, 1.7, this.Z + 0.35); s.add(this.spill);
    const q = new THREE.PointLight(PINK, 7, 5, 1.7); q.position.set(-3.1, 2.1, 0.6); s.add(q); this.lent = [[q, [-3.6, 2.6, -7.6], null, 12, 9]];
    for (const [x, col] of [[-2.2, 0xffb98a], [2.5, 0xffc79a]]) { const f = new THREE.SpotLight(col, 16, 8, 0.5, 1, 1.5); f.position.set(x * 0.75, 2.9, 3.4); f.target.position.set(x, 1.1, 0); s.add(f, f.target); this.lent.push([f, [x * 1.5, 4.1, -3.4], [x * -0.2, 0.9, -7.6], 34, 14]); }
    const fill = new THREE.PointLight(0x9a80ff, 5, 7, 1.6); fill.position.set(1.8, 1.2, 3.4); s.add(fill); this.lent.push([fill, [0.5, 2.35, -10.05], null, 20, 6]);
  }

  layRope(k) {
    const a = new THREE.Vector3(-1.02, 0.95, 0.72), b = new THREE.Vector3(1.02, 0.95, 0.72), e = smooth(0, 1, k);
    // Unhooked, the free end swings down beside the left post.
    b.set(lerp(1.02, -1.1, e), lerp(0.95, 0.06, e * e) + 0.3 * Math.sin(Math.PI * e), 0.72 + 0.55 * Math.sin(Math.PI * e) + 0.12 * e);
    const pts = []; for (let i = 0; i <= 12; i++) { const f = i / 12, q = a.clone().lerp(b, f); q.y -= 0.27 * 4 * f * (1 - f) * (1 - e * 0.7); q.x -= 0.16 * e * Math.sin(Math.PI * f); q.y = Math.max(0.04, q.y); pts.push(q); }
    this.rope.geometry.dispose(); this.rope.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.034, 12);
    this.hooks[0].position.copy(a); this.hooks[1].position.copy(b);
  }

  update(dt, t, beat) {
    const b = hit(beat, 1.4), was = this.unhook;
    this.open += (this.wantOpen - this.open) * Math.min(1, dt * 1.7); this.unhook += clamp(this.wantUnhook - this.unhook, -dt * 1.2, dt * 1.2);
    if (this.unhook !== was) this.layRope(this.unhook);
    for (const { g, s } of this.doors) g.rotation.y = -s * -1.35 * this.open;
    this.light.t.value = t; this.light.beat.value = beat; this.light.open.value = this.open;
    this.ball.rotation.y = t * 0.6;
    const c = new THREE.Color(); for (let i = 0; i < this.bulbs.count; i++) { const on = (i + Math.floor(beat * 2)) % 3 === 0 ? 1 : 0.22; c.setRGB(2.1 * on, 1.35 * on, 0.55 * on); this.bulbs.setColorAt(i, c); } this.bulbs.instanceColor.needsUpdate = true;
    this.word.material.opacity = 0.9 + 0.1 * b - (Math.sin(t * 1.3) > 0.996 ? 0.5 : 0);
    this.spill.intensity = 1 + 1.4 * b + 14 * this.open; this.rimPink.intensity = (34 + 16 * b) * (1 - 0.82 * this.unhook); this.rimCyan.intensity = 30 + 12 * hit(beat + 0.5);
    for (const [i, c] of (this.cones ?? []).entries()) c.scale.setScalar(1 + (i ? 0.02 : 0.045) * b);
    if (this.glimpse[0].visible) for (const d of this.crowd) d.update(dt, beat);
  }
}
