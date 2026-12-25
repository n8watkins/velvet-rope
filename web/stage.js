// Puts the street and everybody on it together and draws them. Knows nothing of
// microphones or servers, so it can run by itself.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Club, PINK, CYAN } from './club.js';
import { Room, BOOTH } from './room.js';
import { bigSal, guest } from './cast.js';
import { Actor, Dancer, STYLES, hit } from './acting.js';
import { lerp, smooth, clamp } from './person.js';

// Where everybody stands, and where you stand when you talk to them.
const PLACES = {
  sal: { at: [0, 0], yaw: 0, eye: [0, 1.5, 3.85], tall: 0.75, look: [0, 1.3, 0] },
  frankie: { at: [-1.85, 0.5], yaw: 0.42, eye: [-1.3, 1.5, 3.12], tall: 0.6, lamp: 0.62, look: [-1.8, 1.2, 0.5] },
  roxy: { at: [1.9, 0.85], yaw: -0.4, eye: [1.35, 1.5, 3.45], tall: 0.6, lamp: 0.85, look: [1.88, 1.22, 0.85] },
  otis: { at: [3.25, -0.75], yaw: -0.5, eye: [3.3, 1.52, 1.95], tall: 0.6, lamp: 2.6, look: [3.22, 1.27, -0.75] },
};

export class Stage {
  constructor(canvas, { detail = 1 } = {}) {
    this.detail = detail;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1.0;
    const scene = this.scene = new THREE.Scene(); scene.background = new THREE.Color(0x0a0412);
    scene.environment = this.reflections(); scene.environmentIntensity = 0.55;
    this.camera = new THREE.PerspectiveCamera(36, 1, 0.1, 60);
    this.club = new Club(scene, { detail }); this.room = new Room(scene, { detail }); this.fog = scene.fog;

    this.people = {}; this.holders = {};
    for (const [who, place] of Object.entries(PLACES)) {
      const p = who === 'sal' ? bigSal(detail > 0.5 ? 1 : 0.7) : guest(who, detail > 0.5 ? 0.85 : 0.55), h = new THREE.Group(); h.position.set(place.at[0], 0, place.at[1]); h.rotation.y = place.yaw; h.add(p.group); scene.add(h);
      this.people[who] = new Actor(p, STYLES[who]); this.holders[who] = h; h.userData.who = who;
    }
    this.sal = this.people.sal.person; this.facing = 'sal'; this.speaker = 'sal'; this.beside = 0; this.other = null;
    this.eye = new THREE.Vector3(0, 1.36, 5.25); this.gaze = new THREE.Vector3(0, 1.72, 0); this.want3 = new THREE.Vector3();
    const spots = [['farrah', -2.72, -0.1, 0.6, 'wave', 1], ['dez', -3.5, -0.35, 0.75, 'hustle', 2], ['donna', -4.3, -0.55, 0.8, 'bop', 0]];
    this.queue = spots.map(([k, x, z, yaw, dance, offset]) => {
      const p = guest(k, detail > 0.5 ? 0.55 : 0.4), holder = new THREE.Group(); holder.position.set(x, 0, z); holder.rotation.y = yaw; holder.add(p.group); scene.add(holder);
      return Object.assign(new Dancer(p, dance, { offset, energy: 0.9 }), { holder });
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
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }

  get actor() { return this.people[this.facing]; }

  // Where to stand for somebody, on this shape of screen.
  spot(who, eye, gaze) {
    const p = PLACES[who], tall = clamp((1.25 - this.camera.aspect) / 0.75), [x, y, z] = p.eye, back = 1 + tall * p.tall * 0.35;
    eye.set(p.look[0] + (x - p.look[0]) * back, y, p.look[2] + (z - p.look[2]) * back); gaze.set(...p.look);
  }

  aim(dt = 1) {
    const c = this.camera, tall = clamp((1.25 - c.aspect) / 0.75), t = this.time, i = smooth(0, 1, this.shot.in), o = smooth(0, 1, this.shot.out), n = smooth(0, 1, this.shot.near);
    c.fov = lerp(38, 47, tall); const E = this.want3, G = (this.want4 ??= new THREE.Vector3()), A = (this.a3 ??= new THREE.Vector3()), B = (this.b3 ??= new THREE.Vector3());
    this.spot(this.facing, E, G);
    // Somebody else spoke up: step back until you can see them both.
    const w = smooth(0, 1, this.beside); if (this.other && w > 0) { this.spot(this.other, A, B); E.lerp(A, 0.5 * w); G.lerp(B, 0.5 * w); E.z += 0.9 * w; }
    // From across the street to face to face, then from one person to the next.
    A.set(0, 1.36, lerp(5.25, 5.9, tall)); B.set(0, lerp(1.72, 1.62, tall), 0); E.lerpVectors(A, A.copy(E), 1); if (n < 1) { E.lerpVectors(A.set(0, 1.36, lerp(5.25, 5.9, tall)), E.clone(), n); G.lerpVectors(B, G.clone(), n); }
    const k = 1 - Math.exp(-dt * 3.4), moved = this.eye.distanceTo(E); this.eye.lerp(E, k); this.gaze.lerp(G, k);
    const step = clamp(moved * 0.9) * 0.018 * Math.sin(t * 11), sway = 0.13 * Math.sin(t * 0.23);
    if (this.shot.in > 0) return this.goIn(c, tall);
    // Out: shown the street.
    c.position.set(this.eye.x + sway + this.shake * Math.sin(t * 41) * 0.02, this.eye.y + 0.02 * Math.sin(t * 0.31) + step, this.eye.z + 2.1 * o);
    c.lookAt(this.gaze.x + sway * 0.3, this.gaze.y - 0.15 * o, this.gaze.z);
    c.updateProjectionMatrix();
  }

  // Past Sal, through the doors, onto the floor, and then a slow drift around the room.
  goIn(c, tall) {
    const k = this.shot.in, t = this.time, walk = this.walk ??= new THREE.CatmullRomCurve3([this.eye.clone(), new THREE.Vector3(0.7, 1.5, 2.2), new THREE.Vector3(0.82, 1.5, 0.6), new THREE.Vector3(0.7, 1.5, -0.8), new THREE.Vector3(0.2, 1.52, -2.0), new THREE.Vector3(0, 1.62, -3.3)]);
    walk.getPoint(smooth(0, 1, k), c.position); const calm = smooth(0.85, 1, k), look = this.want4.copy(this.gaze).lerp(this.a3.set(0, 1.62, -8), smooth(0, 0.45, k)), drift = this.inside * 0.16;
    c.position.x += calm * 1.5 * Math.sin(drift); c.position.y += 0.02 * Math.sin(t * 9) * (1 - calm) + calm * 0.18 * Math.sin(drift * 1.7); c.position.z += calm * 0.5 * (Math.cos(drift) - 1);
    look.y += calm * 0.12 * Math.sin(drift * 0.8); c.fov = lerp(38, 47, tall) + 12 * smooth(0.2, 0.9, k); c.lookAt(look); c.updateProjectionMatrix();
  }
  // Swap the street for the room, and back. Otis takes the booth, Roxy takes the floor.
  opened(on) {
    if (this.room.root.visible === on) return; this.room.root.visible = on; this.club.reveal(on); this.scene.fog = this.fog; this.fog.near = on ? 11 : 7; this.fog.far = on ? 26 : 17; if (on) return;
    this.inside = 0; this.walk = null; this.club.street.visible = true; for (const d of this.queue) d.holder.visible = true; for (const who of ['otis', 'roxy']) { const [x, z] = PLACES[who].at; this.holders[who].position.set(x, 0, z); this.holders[who].userData.yaw = PLACES[who].yaw; }
  }

  // Turn to somebody.
  face(who, now = false) { if (!PLACES[who]) return; if (who === 'roxy' && this.facing !== who) this.people.roxy.spin = 1; for (const a of Object.values(this.people)) a.hears = a.thinks = false; this.facing = this.speaker = who; this.other = null; if (now) this.aim(99); }
  // Somebody else says something, and you look over.
  aside(who) { this.other = who === this.facing ? null : who; this.speaker = who; }
  // Left or right of the person you are facing.
  side(who) { return clamp((PLACES[who].at[0] - PLACES[this.facing].at[0]) / 3, -0.7, 0.7); }

  // Once the doors are open, those two are already inside.
  party(who, a, dt, beat) {
    const h = this.holders[who], still = { open: 0, round: 0 }; a.glanceAt = 0; a.mood = 'friendly';
    if (who === 'otis') { h.position.set(BOOTH.x, BOOTH.y, BOOTH.z); h.rotation.y = 0.12 * Math.sin(this.time * 0.4); } else {
      const s = this.time * 0.42; a.roll = 1; h.position.set(3.95 * Math.sin(s), 0, -7.1 + 3.25 * Math.cos(s)); h.rotation.y = Math.atan2(3.95 * Math.cos(s), -3.25 * Math.sin(s)) + 0.25 * Math.sin(this.time * 1.9);
    }
    a.update(dt, beat, still);
  }

  // Who is under the pointer? x and y from -1 to 1.
  at(x, y) {
    const ray = (this.ray ??= new THREE.Raycaster()); ray.setFromCamera(new THREE.Vector2(x, y), this.camera); let best = null, near = 99; const p = new THREE.Vector3(), q = new THREE.Vector3();
    for (const [who, h] of Object.entries(this.holders)) { const s = PLACES[who], d = ray.ray.distanceSqToSegment(p.set(h.position.x, 0.2, h.position.z), q.set(h.position.x, 1.9, h.position.z)), far = ray.ray.origin.distanceTo(p); if (d < (who === 'sal' ? 0.2 : 0.1) && far < near && s) { best = who; near = far; } }
    return best;
  }

  update(dt, beat, mouth) {
    this.time += dt; this.shot.near += clamp(this.want.near - this.shot.near, -dt / 2.4, dt / 2.4); this.shot.in += clamp(this.want.in - this.shot.in, -dt / 5, dt / 5); this.shot.out += clamp(this.want.out - this.shot.out, -dt / 2.2, dt / 2.2);
    this.shake = Math.max(0, this.shake - dt * 2); this.beside += clamp((this.other ? 1 : 0) - this.beside, -dt / 0.8, dt / 0.8);
    const still = { open: 0, round: 0 }, eye = this.camera.position, through = this.shot.in > 0.72;
    this.opened(this.club.open > 0.02 || this.club.wantOpen > 0 || this.shot.in > 0); if (this.room.root.visible) { this.inside = (this.inside ?? 0) + (through ? dt : 0); this.room.update(dt, this.time, beat); }
    if (through) { this.club.street.visible = false; for (const d of this.queue) d.holder.visible = false; }
    for (const [who, a] of Object.entries(this.people)) {
      if (this.room.root.visible && (who === 'otis' || who === 'roxy')) { this.party(who, a, dt, beat); continue; }
      if (through) continue;
      const h = this.holders[who], place = PLACES[who], mine = who === this.facing, to = Math.atan2(eye.x - h.position.x, eye.z - h.position.z), me = this.holders[this.facing].position;
      // Whoever you talk to turns to you. The rest keep an ear out.
      const want = who === 'sal' ? clamp(to, -0.5, 0.5) * (mine ? 1 : 0) : mine ? to : place.yaw; h.userData.yaw ??= place.yaw; h.userData.yaw += (want - h.userData.yaw) * Math.min(1, dt * 3.5); h.rotation.y = h.userData.yaw + a.turn;
      a.glanceAt = mine || who === this.speaker ? 0 : clamp(Math.atan2(me.x - h.position.x, me.z + 1.2 - h.position.z) - h.userData.yaw, -0.9, 0.9);
      if (who === 'sal') h.position.x = -0.5 * smooth(0.25, 1, this.club.open); // out of your way
      if (who === 'roxy') { a.roll += ((mine ? 0.35 : 1) - a.roll) * Math.min(1, dt * 1.5); const s = this.time * 0.62, r = a.roll; h.position.x = place.at[0] + 0.34 * Math.sin(s) * r; h.position.z = place.at[1] + 0.16 * Math.sin(s * 2) * r; h.userData.yaw += 0.35 * Math.cos(s) * r * dt * 1.6; }
      a.update(dt, beat, who === this.speaker ? mouth : still);
    }
    if (!through) for (const d of this.queue) d.update(dt, beat);
    const f = this.holders[this.facing].position; this.club.follow(f.x, f.z, dt, PLACES[this.facing].lamp);
    this.club.update(dt, this.time, beat); this.aim(dt);
  }
  draw() { this.composer.render(); }

  letIn() { this.club.wantUnhook = 1; setTimeout(() => { this.club.wantOpen = 1; }, 1100); setTimeout(() => { this.want.in = 1; }, 2300); }
  walkUp() { this.want.near = 1; }
  turnAway() { this.want.out = 1; }
  reset() { Object.assign(this.club, { wantOpen: 0, wantUnhook: 0, open: 0, unhook: 0 }); this.club.layRope(0); this.want = { near: 1, in: 0, out: 0 }; this.shot.in = this.shot.out = 0; for (const a of Object.values(this.people)) { a.calm(); a.mood = 'neutral'; } this.face('sal'); }
}
export { hit };
