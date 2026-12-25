// Puts the street, Sal and the queue together and draws them. Knows nothing of
// microphones or servers, so it can run by itself.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Club, PINK, CYAN } from './club.js';
import { bigSal, guest } from './cast.js';
import { Actor, Dancer, hit } from './acting.js';
import { lerp, smooth, clamp } from './person.js';

export class Stage {
  constructor(canvas, { detail = 1 } = {}) {
    this.detail = detail;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1.0;
    const scene = this.scene = new THREE.Scene(); scene.background = new THREE.Color(0x0a0412);
    scene.environment = this.reflections(); scene.environmentIntensity = 0.55;
    this.camera = new THREE.PerspectiveCamera(36, 1, 0.1, 60);
    this.club = new Club(scene, { detail });

    this.sal = bigSal(detail > 0.5 ? 1 : 0.7); scene.add(this.sal.group); this.actor = new Actor(this.sal);
    const spots = [['donna', -2.0, 0.42, 0.62, 'bop', 0], ['otis', -2.72, -0.1, 0.75, 'hustle', 2], ['farrah', 2.15, 0.1, -0.7, 'wave', 1], ['tony', 2.95, -0.35, -0.6, 'roll', 0]];
    this.queue = spots.map(([k, x, z, yaw, dance, offset]) => {
      const p = guest(k, detail > 0.5 ? 0.62 : 0.4), holder = new THREE.Group(); holder.position.set(x, 0, z); holder.rotation.y = yaw; holder.add(p.group); scene.add(holder);
      return new Dancer(p, dance, { offset, energy: 0.9 });
    });

    const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: detail > 0.5 ? 4 : 2 });
    this.composer = new EffectComposer(r, target); this.composer.addPass(new RenderPass(scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.34, 0.6, 1.0); this.composer.addPass(this.bloom); this.composer.addPass(new OutputPass());
    this.shot = { near: 0, in: 0, out: 0 }; this.want = { near: 0, in: 0, out: 0 }; this.time = 0; this.sway = 0; this.shake = 0;
    this.resize();
  }

  // What shiny things mirror: a dark street with a pink side and a blue side.
  reflections() {
    const s = new THREE.Scene(), box = (c, k, x, y, z, w, h) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
    s.background = new THREE.Color(0x150a22);
    box(PINK, 9, -6, 2, -1, 1.2, 7); box(CYAN, 8, 6, 2, -1, 1.2, 7); box(0xffc58a, 7, 1.5, 6, 4, 4, 1.6); box(0x8a6cff, 2.5, 0, 1, 7, 7, 2.4); box(0xff7a3c, 5, 0, 2, -6, 3, 3);
    const g = new THREE.PMREMGenerator(this.renderer), t = g.fromScene(s, 0.03).texture; g.dispose(); return t;
  }

  resize(w = innerWidth, h = innerHeight, ratio = Math.min(devicePixelRatio, this.detail > 0.5 ? 1.5 : 1.25)) {
    this.renderer.setPixelRatio(ratio); this.renderer.setSize(w, h, false); this.composer.setPixelRatio(ratio); this.composer.setSize(w, h);
    this.camera.aspect = w / h; this.aim();
  }

  aim() {
    const c = this.camera, tall = clamp((1.25 - c.aspect) / 0.75), t = this.time, i = smooth(0, 1, this.shot.in), o = smooth(0, 1, this.shot.out), n = smooth(0, 1, this.shot.near) * (1 - o);
    c.fov = lerp(38, 47, tall);
    const x = 0.16 * Math.sin(t * 0.23) + this.shake * Math.sin(t * 41) * 0.02, z = lerp(lerp(5.25, 5.9, tall), lerp(3.85, 4.6, tall), n), y = lerp(1.36, 1.5, n) + 0.025 * Math.sin(t * 0.31);
    // In: past Sal and through the doors. Out: shown the street.
    c.position.set(lerp(x, 0.42, i), lerp(y, 1.5, i), lerp(z, -1.35, i) + 2.1 * o);
    c.lookAt(lerp(0.05 * Math.sin(t * 0.23), 0, i), lerp(lerp(lerp(1.72, 1.62, tall), 1.3, n), 1.55, i) - 0.15 * o, lerp(0, -5, i));
    c.updateProjectionMatrix();
  }

  update(dt, beat, mouth) {
    this.time += dt; this.shot.near += clamp(this.want.near - this.shot.near, -dt / 2.4, dt / 2.4); this.shot.in += clamp(this.want.in - this.shot.in, -dt / 3.4, dt / 3.4); this.shot.out += clamp(this.want.out - this.shot.out, -dt / 2.2, dt / 2.2);
    this.shake = Math.max(0, this.shake - dt * 2);
    this.actor.update(dt, beat, mouth); for (const d of this.queue) d.update(dt, beat);
    this.club.update(dt, this.time, beat); this.aim();
  }
  draw() { this.composer.render(); }

  letIn() { this.club.wantUnhook = 1; setTimeout(() => { this.club.wantOpen = 1; }, 1100); setTimeout(() => { this.want.in = 1; }, 2300); }
  walkUp() { this.want.near = 1; }
  turnAway() { this.want.out = 1; }
  reset() { Object.assign(this.club, { wantOpen: 0, wantUnhook: 0 }); this.want = { near: 1, in: 0, out: 0 }; this.shot.in = this.shot.out = 0; this.actor.calm(); }
}
export { hit };
