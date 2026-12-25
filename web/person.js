// A stylized person: smooth lofted body, IK arms and legs, a face that can act.
// Faces +Z. The person's own left is +X. One unit is one metre.
import * as THREE from 'three';

const { Vector3, Quaternion, Matrix4, Euler } = THREE;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// Piecewise curve through [t, value] points, eased between them.
const curve = (points) => (t) => {
  if (t <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    if (t <= points[i][0]) {
      const [t0, a] = points[i - 1], [t1, b] = points[i];
      return lerp(a, b, smooth(t0, t1, t));
    }
  }
  return points.at(-1)[1];
};

export class Spring {
  constructor(x = 0, hz = 3, damping = 0.8) { this.x = x; this.v = 0; this.w = hz * Math.PI * 2; this.z = damping; }
  step(target, dt) {
    const k = this.w * this.w, c = 2 * this.z * this.w;
    this.v = (this.v + dt * k * (target - this.x)) / (1 + dt * c + dt * dt * k);
    return (this.x += dt * this.v);
  }
}

// A skin stretched over a stack of rings that is re-laid every frame.
class Loft {
  constructor(rings, sides, material, { from = 0, to = 1, upward = false } = {}) {
    this.rings = rings; this.sides = sides; this.sign = upward ? -1 : 1; // stacked bottom to top, the skin would face inward
    this.closed = to - from >= 1;
    this.p = new Float32Array(rings * (sides + 1) * 3);
    this.n = new Float32Array(this.p.length);
    const uv = new Float32Array(rings * (sides + 1) * 2), index = [];
    this.sin = []; this.cos = [];
    for (let j = 0; j <= sides; j++) {
      const u = lerp(from, to, j / sides);
      this.sin.push(Math.sin(u * Math.PI * 2)); this.cos.push(-Math.cos(u * Math.PI * 2));
      for (let i = 0; i < rings; i++) uv.set([u, i / (rings - 1)], (i * (sides + 1) + j) * 2);
    }
    for (let i = 0; i < rings - 1; i++) for (let j = 0; j < sides; j++) {
      const a = i * (sides + 1) + j, b = a + sides + 1;
      if (upward) index.push(a, b, a + 1, b, b + 1, a + 1); else index.push(a, a + 1, b, b, a + 1, b + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('normal', new THREE.BufferAttribute(this.n, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(index);
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
  }
  // Ring i, centred on c, spanned by unit vectors ax (side) and az (front).
  ring(i, c, ax, az, rx, front, back = front, power = 2) {
    const e = 2 / power;
    for (let j = 0, o = i * (this.sides + 1) * 3; j <= this.sides; j++, o += 3) {
      const s = this.sin[j], k = this.cos[j];
      const x = Math.sign(s) * Math.abs(s) ** e * rx, z = Math.sign(k) * Math.abs(k) ** e * (k > 0 ? front : back);
      this.p[o] = c.x + ax.x * x + az.x * z; this.p[o + 1] = c.y + ax.y * x + az.y * z; this.p[o + 2] = c.z + ax.z * x + az.z * z;
    }
  }
  done() {
    const { p, n, rings, sides } = this, w = sides + 1;
    for (let i = 0; i < rings; i++) for (let j = 0; j <= sides; j++) {
      const l = (j > 0 ? j - 1 : this.closed ? sides - 1 : 0), r = (j < sides ? j + 1 : this.closed ? 1 : sides);
      // Next to a pinched end ring, step sideways on the neighbour that has width.
      const e = i === 0 ? 1 : i === rings - 1 ? rings - 2 : i;
      const a = (e * w + l) * 3, b = (e * w + r) * 3, c = (Math.max(0, i - 1) * w + j) * 3, d = (Math.min(rings - 1, i + 1) * w + j) * 3;
      const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[d] - p[c], vy = p[d + 1] - p[c + 1], vz = p[d + 2] - p[c + 2];
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, m = (Math.hypot(x, y, z) || 1) * this.sign, o = (i * w + j) * 3;
      n[o] = x / m; n[o + 1] = y / m; n[o + 2] = z / m;
    }
    this.mesh.geometry.attributes.position.needsUpdate = true;
    this.mesh.geometry.attributes.normal.needsUpdate = true;
  }
}

// Where the elbow or knee goes.
const _d = new Vector3(), _q = new Vector3();
function bend(root, target, a, b, pole, mid) {
  _d.subVectors(target, root);
  let len = _d.length();
  const max = (a + b) * 0.995;
  if (len > max) { target.copy(root).addScaledVector(_d, max / len); len = max; }
  _d.normalize();
  const along = (a * a - b * b + len * len) / (2 * len), out = Math.sqrt(Math.max(0, a * a - along * along));
  _q.copy(pole).addScaledVector(_d, -pole.dot(_d)).normalize();
  return mid.copy(root).addScaledVector(_d, along).addScaledVector(_q, out);
}

// An arm or leg drawn as one soft tube through root, joint and end.
class Limb {
  constructor(material, radius, { from = 0, to = 1, rings = 22, sides = 16, flat = 1, dome = false } = {}) {
    Object.assign(this, { radius, from, to, flat, dome });
    this.loft = new Loft(rings, sides, material);
    this.c = new Vector3(); this.t = new Vector3(); this.side = new Vector3(); this.front = new Vector3();
    this.a = new Vector3(); this.b = new Vector3();
  }
  lay(root, mid, end, normal) {
    const { loft, c, t, side, front } = this;
    const la = root.distanceTo(mid), lb = mid.distanceTo(end), total = la + lb, soft = 0.42 * Math.min(la, lb);
    for (let i = 0; i < loft.rings; i++) {
      const f = lerp(this.from, this.to, i / (loft.rings - 1)), s = f * total;
      if (s < la - soft) { c.lerpVectors(root, mid, s / la); t.subVectors(mid, root); }
      else if (s > la + soft) { c.lerpVectors(mid, end, (s - la) / lb); t.subVectors(end, mid); }
      else {
        const k = (s - la + soft) / (2 * soft);
        this.a.lerpVectors(root, mid, 1 - soft / la); this.b.lerpVectors(mid, end, soft / lb);
        c.copy(this.a).multiplyScalar((1 - k) ** 2).addScaledVector(mid, 2 * k * (1 - k)).addScaledVector(this.b, k * k);
        t.subVectors(mid, this.a).multiplyScalar(1 - k).addScaledVector(_d.subVectors(this.b, mid), k);
      }
      t.normalize();
      side.copy(normal).addScaledVector(t, -normal.dot(t)).normalize();
      front.crossVectors(side, t).negate();
      const k = Math.min(1, i / (loft.rings - 1) / 0.14), round = this.dome ? Math.sqrt(Math.max(0, 1 - (1 - k) ** 2)) : i ? 1 : 0, r = this.radius(f) * (i === loft.rings - 1 ? 0.001 : Math.max(0.001, round));
      loft.ring(i, c, side, front, r, r * this.flat);
    }
    loft.done();
  }
}

export const paint = (w, h, draw) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
};

// The head is a boxy ball pushed about: jaw, cheeks, brow.
function headPoint(d, L, grow = 0) {
  const p = L.boxy, m = (Math.abs(d.x) ** p + Math.abs(d.y) ** p + Math.abs(d.z) ** p) ** (-1 / p);
  let x = d.x * m * L.w, y = d.y * m * L.h, z = d.z * m * L.d;
  const low = smooth(0.1, -0.8, d.y);
  x *= 1 + L.jaw * low; z *= 1 + 0.06 * low * (d.z > 0 ? 1 : -1);
  if (d.z > 0) {
    const bump = (cx, cy, r, a) => a * Math.exp(-((d.x - cx) ** 2 + (d.y - cy) ** 2) / (r * r));
    z += bump(0.55, -0.22, 0.32, L.cheek) + bump(-0.55, -0.22, 0.32, L.cheek) + bump(0, -0.86, 0.3, L.chin) + bump(0.32, 0.34, 0.26, L.brow) + bump(-0.32, 0.34, 0.26, L.brow);
  }
  return new Vector3(x, y, z).multiplyScalar(1 + grow);
}
function ball(L, shape, seg = 48) {
  const g = new THREE.SphereGeometry(1, seg, Math.round(seg * 0.75)), a = g.attributes.position, v = new Vector3();
  for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).normalize(); const q = shape(v, L); a.setXYZ(i, q.x, q.y, q.z); }
  g.computeVertexNormals();
  return g;
}
const mesh = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; return o; };

// A thick tapered stroke through points: moustache halves, eyebrows.
function stroke(points, radius, material, flat = 0.7, sides = 10) {
  const path = new THREE.CatmullRomCurve3(points.map((p) => new Vector3(...p))), rings = 16;
  const loft = new Loft(rings, sides, material), side = new Vector3(0, 0, 1), t = new Vector3(), up = new Vector3();
  for (let i = 0; i < rings; i++) {
    const f = i / (rings - 1); path.getTangent(f, t);
    up.crossVectors(side, t).normalize(); const z = new Vector3().crossVectors(t, up).normalize();
    const r = radius * Math.max(0.02, Math.sin(Math.PI * (0.14 + 0.8 * f)) ** 0.7) * (i && i < rings - 1 ? 1 : 0.05);
    loft.ring(i, path.getPoint(f), up, z, r, r * flat);
  }
  loft.done();
  return loft.mesh;
}

// Every joint and expression, as plain numbers, so poses can be mixed.
// Hands: x in shoulder widths, y in torso lengths above the hips, z in metres in front of the spine.
export const REST = {
  x: 0, y: 0, z: 0, yaw: 0, hipX: 0, hipRoll: 0, hipYaw: 0, lean: 0, roll: 0, twist: 0, shrug: 0, breathe: 0,
  headP: 0, headY: 0, headR: 0, headZ: 0,
  lhx: 1.2, lhy: -0.1, lhz: 0.1, lhp: 0, lht: 0, lhr: 0, lc: 0.35, lci: 0.3, le: 0.5,
  rhx: 1.2, rhy: -0.1, rhz: 0.1, rhp: 0, rht: 0, rhr: 0, rc: 0.35, rci: 0.3, re: 0.5,
  lfx: 0, lfz: 0, lft: 0, lfl: 0, rfx: 0, rfz: 0, rft: 0, rfl: 0,
  browL: 0, browR: 0, angry: 0, lid: 0.12, smile: 0, jaw: 0, round: 0, specs: 0, gazeX: 0, gazeY: 0,
};
const SPEED = (k) => /^[lr]h[xyz]$/.test(k) ? [2.6, 0.72] : /^[lr]h/.test(k) ? [3.4, 0.7] : /^head/.test(k) ? [3.6, 0.62]
  : /^(jaw|round|lid)$/.test(k) ? [11, 1] : /^(brow|angry|smile|specs|gaze)/.test(k) ? [5, 0.8] : /^[lr]f/.test(k) ? [6, 0.9] : [2.6, 0.75];

export class Person {
  constructor(look) {
    const L = this.look = {
      scale: 1, legs: 0.86, hips: 0.13, torso: 0.72, shoulders: 0.27, upper: 0.33, fore: 0.3, stance: 0.16, quality: 1, silhouette: null, face: true, ...look,
    };
    this.group = new THREE.Group(); this.group.scale.setScalar(L.scale);
    this.now = { ...REST }; this.springs = {};
    for (const k in REST) this.springs[k] = new Spring(REST[k], ...SPEED(k));
    const flat = L.silhouette && new THREE.MeshBasicMaterial({ color: L.silhouette });
    this.mat = (color, o = {}) => flat || new THREE.MeshStandardMaterial({ color, roughness: 0.42, metalness: 0, ...o });
    this.buildBody(); this.buildHead(); this.buildHands(); this.buildFeet(); L.extras?.(this);
    this.v = Array.from({ length: 24 }, () => new Vector3()); this.q = Array.from({ length: 6 }, () => new Quaternion()); this.m = new Matrix4(); this.e = new Euler();
    this.update(0, REST);
  }

  buildBody() {
    const L = this.look, q = L.quality, sides = Math.round(44 * q), R = Math.round(30 * q), skin = this.skin = this.mat(L.skin, { roughness: 0.5 });
    const shirt = L.silhouette ? this.mat(0) : new THREE.MeshStandardMaterial({ map: L.shirt, roughness: L.shine ?? 0.38, metalness: 0.05 });
    this.torso = new Loft(R, sides, shirt, { upward: true }); this.group.add(this.torso.mesh);
    this.wide = curve(L.wide); this.front = curve(L.front); this.back = curve(L.back);
    if (L.jacket) {
      const m = L.silhouette ? this.mat(0) : new THREE.MeshStandardMaterial({ map: L.jacket.map, color: L.jacket.color ?? 0xffffff, roughness: L.jacket.rough ?? 0.3, metalness: 0.05, side: THREE.DoubleSide });
      // Starts and ends at the front, leaving the jacket open.
      this.coat = new Loft(R, sides, m, { from: 0.5 + L.jacket.gap, to: 1.5 - L.jacket.gap, upward: true }); this.group.add(this.coat.mesh);
    }
    const arm = L.armR, leg = L.legR, sleeve = this.mat(L.sleeve ?? L.skin, { roughness: L.jacket?.rough ?? 0.4 }), trousers = L.legMap && !L.silhouette ? new THREE.MeshStandardMaterial({ map: L.legMap, roughness: 0.5 }) : this.mat(L.trousers, { roughness: L.trouserShine ?? 0.55 });
    this.limbs = {};
    for (const s of ['l', 'r']) {
      const parts = [];
      const armShape = curve([[0, arm * 1.16], [0.14, arm * 1.2], [0.34, arm * 1.02], [0.5, arm * 0.88], [0.62, arm * 0.9], [0.9, arm * 0.62], [1, arm * 0.56]]);
      if ((L.sleeveTo ?? 1) < 0.98) parts.push(new Limb(skin, (t) => armShape(t) * 0.86, { from: -0.1, dome: true, rings: Math.round(20 * q) + 4, sides: Math.round(14 * q) + 4 }));
      const to = L.sleeveTo ?? 0.98, flare = L.sleeveFlare ?? 0;
      if (to > 0.05) parts.push(new Limb(sleeve, (t) => armShape(t) * (1 + flare * smooth(to * 0.55, to, t)), { from: -0.12, to, dome: true, rings: Math.round(24 * q) + 4, sides: Math.round(14 * q) + 4 }));
      const bell = L.bell ?? 0.3;
      const legShape = L.legShape ? curve(L.legShape.map(([t, r]) => [t, r * leg])) : curve([[0, leg * 1.15], [0.2, leg * 1.12], [0.5, leg * 0.82], [0.68, leg * 0.8], [1, leg * (0.82 + bell)]]);
      const legs = [new Limb(trousers, legShape, { from: L.seat ? -0.07 : -0.02, dome: !!L.seat, to: 0.985, rings: Math.round(20 * q) + 4, sides: Math.round(14 * q) + 4, flat: 1.08 })];
      parts.concat(legs).forEach((p) => this.group.add(p.loft.mesh));
      this.limbs[s] = { arm: parts, leg: legs };
    }
    // Hips under the shirt, so the legs grow out of something.
    if (L.seat) { const w = L.hips + leg * 0.98, seat = this.seat = mesh(new THREE.SphereGeometry(1, 28, 20), L.legMap && !L.silhouette ? this.mat(L.seat, { roughness: 0.5 }) : trousers); seat.scale.set(w, 0.13, leg * 1.24); this.group.add(seat); }
    this.chest = new THREE.Group(); this.group.add(this.chest); // things pinned to the chest
  }

  // A point on the shirt front, as the chest sees it: x metres across, v up the torso.
  onTorso(x, v, lift = 0) {
    const w = this.wide(v), p = this.look.square ?? 2.3, k = Math.max(0, 1 - Math.min(1, Math.abs(x) / w) ** p) ** (1 / p);
    return new Vector3(x, (v - 0.5) * this.look.torso, this.front(v) * k + lift);
  }

  buildHead() {
    const L = this.look, H = this.H = { w: 0.13, h: 0.165, d: 0.145, boxy: 2.2, jaw: 0, cheek: 0.004, chin: 0.006, brow: 0.004, ...L.head };
    const head = this.head = new THREE.Group(); this.group.add(head);
    head.add(mesh(ball(H, headPoint, L.quality > 0.7 ? 56 : 24), this.skin));
    this.neck = new Loft(6, 20, this.skin, { upward: true }); this.group.add(this.neck.mesh);
    const on = (x, y, grow = 0) => headPoint(new Vector3(x, y, Math.sqrt(Math.max(0, 1 - x * x - y * y))).normalize(), H, grow);
    this.onFace = on;
    L.hair?.(this, head, H);
    if (!L.face) return;

    const dark = this.mat(L.browColor ?? 0x17100d, { roughness: 0.6 });
    for (const s of [-1, 1]) {
      const ear = mesh(new THREE.SphereGeometry(1, 16, 12), this.skin, s * (H.w * 1.0), -H.h * 0.06, -H.d * 0.08);
      ear.scale.set(H.w * 0.14, H.h * 0.22, H.d * 0.15); ear.rotation.y = s * 0.35; head.add(ear);
    }
    const nose = mesh(ball(H, (d) => new Vector3(d.x * (0.62 + 0.38 * smooth(0.5, -0.6, d.y)), d.y, d.z * (0.7 + 0.4 * smooth(0.6, -0.5, d.y))), 20), this.skin);
    const nz = on(0, -0.12); nose.position.set(0, -H.h * 0.1, nz.z * 0.98); nose.scale.set(H.w * 0.27, H.h * 0.27, H.d * 0.27).multiplyScalar(L.nose ?? 1); head.add(nose);

    // Eyes: whites, pupils and lids that close over them.
    this.eyes = [-1, 1].map((s) => {
      const c = on(s * 0.36, 0.13), r = H.w * 0.215, g = new THREE.Group(); g.position.set(c.x, c.y, c.z - r * 0.52);
      const white = mesh(new THREE.SphereGeometry(r, 24, 18), this.mat(0xf4eee2, { roughness: 0.2 }));
      const iris = new THREE.Group(), ringed = mesh(new THREE.SphereGeometry(r * 0.6, 24, 16), this.mat(L.eyes ?? 0x6b3f1d, { roughness: 0.25 }), 0, 0, r * 0.62), pupil = mesh(new THREE.SphereGeometry(r * 0.36, 20, 14), this.mat(0x0a0605, { roughness: 0.05 }), 0, 0, r * 0.83); ringed.scale.z = 0.68; pupil.scale.z = 0.64; iris.add(ringed);
      const glint = mesh(new THREE.SphereGeometry(r * 0.13, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }), r * 0.17, r * 0.2, r * 1.04); iris.add(pupil, glint);
      const lidMat = L.lid ? this.mat(L.lid, { roughness: 0.45 }) : this.skin;
      const top = mesh(new THREE.SphereGeometry(r * 1.09, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), lidMat), low = mesh(new THREE.SphereGeometry(r * 1.07, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), this.skin);
      g.add(white, iris, top, low); head.add(g);
      return { g, iris, top, low, s };
    });
    this.brows = [-1, 1].map((s) => {
      const w = H.w * (L.browW ?? 0.34), th = H.h * (L.browT ?? 0.062), g = new THREE.Group(), c = on(s * 0.38, 0.4, 0.02);
      g.position.copy(c); g.userData.y = c.y;
      g.add(stroke([[-w * s, -0.1 * w, -0.05 * w], [-0.2 * w * s, 0.16 * w, 0.06 * w], [w * s, -0.12 * w, -0.32 * w]], th, dark, 0.8)); head.add(g);
      return { g, s };
    });

    // Mouth: a flexible opening with teeth, redrawn from smile, jaw and round.
    const N = this.mouthN = 14, ROWS = this.mouthRows = 6, strip = (color) => {
      const g = new THREE.BufferGeometry(), idx = [];
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((N + 1) * 3 * ROWS), 3).setUsage(THREE.DynamicDrawUsage));
      for (let i = 0; i < N; i++) for (let r = 0; r < ROWS - 1; r++) { const a = i * ROWS + r, b = a + ROWS; idx.push(a, a + 1, b, b, a + 1, b + 1); }
      g.setIndex(idx); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide })); m.frustumCulled = false; head.add(m); return m;
    };
    this.mouth = { hole: strip(0x23070a), teeth: strip(0xd9cfc0), tongue: strip(0x8d2f35), lip: strip(L.lips ?? 0x7a3d30) };
    this.mouthY = L.mouthY ?? -0.56;
    // How far forward the face is at each spot around the mouth, measured once.
    const G = this.faceMap = { n: 20, x0: -H.w * 0.75, x1: H.w * 0.75, y0: -H.h * 1.0, y1: -H.h * 0.1, z: [] };
    for (let j = 0; j <= G.n; j++) for (let i = 0; i <= G.n; i++) {
      const X = G.x0 + (G.x1 - G.x0) * i / G.n, Y = G.y0 + (G.y1 - G.y0) * j / G.n, d = new Vector3(X / H.w, Y / H.h, 0.8); let q;
      for (let k = 0; k < 14; k++) { q = headPoint(d.clone().normalize(), H); d.x += (X - q.x) / H.w * 0.7; d.y += (Y - q.y) / H.h * 0.7; }
      G.z.push(q.z);
    }
  }

  drawMouth() {
    const { smile, jaw, round } = this.now, H = this.H, N = this.mouthN, my = this.mouthY;
    const w = H.w * (0.34 + 0.13 * Math.max(0, smile) - 0.15 * round) * (1 - 0.06 * jaw), open = H.h * (0.012 + 0.34 * clamp(jaw) + 0.07 * round), lift = H.h * 0.13 * smile;
    const set = (m, i, x, a, b, dz) => {
      const p = m.geometry.attributes.position;
      const G = this.faceMap, z = (y) => {
        const fx = clamp((x - G.x0) / (G.x1 - G.x0)) * (G.n - 0.001), fy = clamp((y - G.y0) / (G.y1 - G.y0)) * (G.n - 0.001), i = Math.floor(fx), j = Math.floor(fy), at = (a, b) => G.z[b * (G.n + 1) + a];
        return lerp(lerp(at(i, j), at(i + 1, j), fx - i), lerp(at(i, j + 1), at(i + 1, j + 1), fx - i), fy - j) + dz;
      };
      // Several rows, so an open mouth follows the curve of the chin instead of cutting through it.
      const R = this.mouthRows; for (let r = 0; r < R; r++) { const y = a + (b - a) * r / (R - 1); p.setXYZ(i * R + r, x, y, z(y)); }
    };
    for (let i = 0; i <= N; i++) {
      const u = (i / N) * 2 - 1, x = u * w, e = Math.sqrt(Math.max(0, 1 - u * u)), base = my * H.h + lift * (u * u - 0.45);
      const top = base + e * open * 0.16, bottom = base - e * open, th = H.h * 0.03 * e;
      set(this.mouth.hole, i, x, top, bottom, 0.004);
      set(this.mouth.teeth, i, x * 0.92, top, Math.max(bottom, top - e * H.h * 0.065), 0.0055);
      set(this.mouth.tongue, i, x * 0.7, Math.max(bottom, bottom + e * open * 0.3), bottom, 0.005);
      set(this.mouth.lip, i, x * 1.04, bottom, bottom - th - H.h * 0.012 * e, 0.0052);
    }
    for (const k in this.mouth) this.mouth[k].geometry.attributes.position.needsUpdate = true;
    this.mouth.teeth.visible = jaw > 0.12 || smile > 0.5; this.mouth.tongue.visible = jaw > 0.35;
  }

  buildHands() {
    const L = this.look, k = L.hand ?? 1, m = this.skin;
    this.hands = {};
    for (const s of ['l', 'r']) {
      const g = new THREE.Group(), sx = s === 'l' ? 1 : -1; this.group.add(g);
      // Fingers run down -Y, the palm looks at the body's midline (-X for the left hand).
      const palm = mesh(new THREE.SphereGeometry(1, 18, 14), m, 0, -0.05 * k, 0); palm.scale.set(0.026 * k, 0.056 * k, 0.047 * k); g.add(palm);
      const cuff = L.cuff && mesh(new THREE.TorusGeometry(0.034 * k, 0.011 * k, 8, 20), this.mat(L.cuff, { roughness: 0.3, metalness: L.cuffMetal ?? 0 }), 0, 0.004, 0); if (cuff) { cuff.rotation.x = Math.PI / 2; g.add(cuff); }
      const fingers = [0.033, 0.011, -0.012, -0.033].map((z, i) => {
        const r = (0.0125 - i * 0.0007) * k, a = 0.033 * k, b = 0.03 * k, root = new THREE.Group(), tip = new THREE.Group();
        root.position.set(0, -0.092 * k + Math.abs(i - 1.3) * 0.005 * k, z * k);
        root.add(mesh(new THREE.CapsuleGeometry(r, a, 5, 10), m, 0, -a / 2, 0)); tip.position.y = -a;
        tip.add(mesh(new THREE.CapsuleGeometry(r * 0.94, b, 5, 10), m, 0, -b / 2, 0)); root.add(tip); g.add(root);
        if (L.ring && i === 3 && s === 'r') { const ring = mesh(new THREE.TorusGeometry(r * 1.15, r * 0.36, 8, 16), L.ring, 0, -a * 0.35, 0); ring.rotation.x = Math.PI / 2; root.add(ring); }
        return { root, tip };
      });
      const thumb = new THREE.Group(); thumb.position.set(-0.006 * sx * k, -0.026 * k, 0.04 * k); thumb.add(mesh(new THREE.CapsuleGeometry(0.0135 * k, 0.042 * k, 5, 10), m, 0, -0.024 * k, 0)); g.add(thumb);
      this.hands[s] = { g, fingers, thumb, sx };
    }
  }

  buildFeet() {
    const L = this.look, m = this.mat(L.shoes ?? 0x111111, { roughness: 0.18 }), sole = this.mat(L.soles ?? 0x15100e, { roughness: 0.6 }), k = L.foot ?? 1;
    this.feet = {};
    for (const s of ['l', 'r']) {
      const g = new THREE.Group(), heel = L.heel ?? 0.025;
      const top = mesh(ball({}, (d) => new Vector3(d.x * (0.05 + 0.012 * smooth(-0.3, 0.6, d.z)), Math.max(0, d.y) * (0.085 - 0.045 * smooth(-0.2, 0.9, d.z)), d.z * 0.14 + 0.045).multiplyScalar(k), 24), m, 0, heel, 0);
      const flat = mesh(new THREE.CylinderGeometry(1, 0.94, heel, 28), sole, 0, heel / 2, 0.045 * k); flat.scale.set(0.066 * k, 1, 0.148 * k);
      g.add(top, flat); this.group.add(g); this.feet[s] = g;
      if (L.skates) {
        // Four wheels and a toe stop under each boot.
        const wheel = this.mat(L.skates, { roughness: 0.25 }), metal = this.mat(0xb8bcc8, { roughness: 0.3, metalness: 0.9 });
        g.add(mesh(new THREE.BoxGeometry(0.05, 0.016, 0.2), metal, 0, -0.008, 0.04));
        for (const z of [-0.045, 0.125]) { const axle = mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.11, 8), metal, 0, -0.036, z); axle.rotation.z = Math.PI / 2; g.add(axle); for (const x of [-0.048, 0.048]) { const w = mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.03, 18), wheel, x, -0.036, z); w.rotation.z = Math.PI / 2; g.add(w); } }
        g.add(mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.03, 12), wheel, 0, -0.022, 0.185));
      }
    }
  }

  // Move every spring toward the pose, then lay the body over it.
  update(dt, pose) {
    if (this.debug) pose = { ...pose, ...this.debug };
    const steps = Math.max(1, Math.ceil(dt / 0.02));
    for (const k in this.springs) for (let i = 0; i < steps; i++) this.now[k] = dt ? this.springs[k].step(pose[k], dt / steps) : (this.springs[k].x = pose[k]);
    this.lay();
  }

  lay() {
    const n = this.now, L = this.look, [pelvis, chest, neckBase, sh, target, mid, pole, ax, az, c, hip, foot, normal, tmp, hd] = this.v, [qp, qc, qh, qt, qa] = this.q, e = this.e;
    this.group.position.set(n.x, L.lift ?? 0, n.z); this.group.rotation.y = n.yaw;
    pelvis.set(n.hipX, L.legs + n.y, 0);
    qp.setFromEuler(e.set(n.lean * 0.25, n.hipYaw, n.hipRoll, 'YXZ')); qc.setFromEuler(e.set(n.lean, n.hipYaw * 0.3 + n.twist, n.roll, 'YXZ'));
    const T = L.torso;
    neckBase.set(0, T * 0.5, 0).applyQuaternion(qt.slerpQuaternions(qp, qc, 0.35)).add(pelvis);
    chest.copy(neckBase); neckBase.add(tmp.set(0, T * 0.5, 0).applyQuaternion(qc));
    this.chest.position.copy(chest); this.chest.quaternion.copy(qc);

    if (this.seat) { this.seat.position.copy(pelvis).add(tmp.set(0, -0.045, -0.006).applyQuaternion(qp)); this.seat.quaternion.copy(qp); }

    // Torso, and the coat over it, share one bending spine.
    const lay = (loft, from, to, grow, extra) => {
      for (let i = 0; i < loft.rings; i++) {
        const f = i / (loft.rings - 1), v = lerp(from, to, f), bendAt = smooth(0.1, 0.85, v);
        qt.slerpQuaternions(qp, qc, bendAt); ax.set(1, 0, 0).applyQuaternion(qt); az.set(0, 0, 1).applyQuaternion(qt);
        const a = Math.max(0, 1 - v), k1 = a * a, k2 = 2 * a * v, k3 = v * v; // a soft curve through pelvis, chest, neck
        c.copy(pelvis).multiplyScalar(k1).addScaledVector(chest, k2).addScaledVector(neckBase, k3);
        if (v < 0) c.copy(pelvis).add(tmp.set(0, v * T, 0).applyQuaternion(qp));
        const puff = 1 + 0.018 * n.breathe * smooth(0.2, 0.7, v), pinch = !extra && (i === 0 || i === loft.rings - 1) ? 0.01 : 1, g = grow ? grow(v) : 0;
        loft.ring(i, c, ax, az, (this.wide(v) * puff + g) * pinch, (this.front(v) * puff + g) * pinch, (this.back(v) + g) * pinch, L.square ?? 2.3);
      }
      loft.done();
    };
    lay(this.torso, -0.07, 1, null, false);
    if (this.coat) lay(this.coat, L.jacket.hem, 0.965, curve(L.jacket.grow), true);

    // Head and neck.
    hd.set(0, L.neck ?? 0.09, n.headZ + (L.neckZ ?? 0.02)).applyQuaternion(qc).add(neckBase);
    qh.copy(qc).slerp(qt.identity(), 0.65); qh.multiply(qa.setFromEuler(e.set(n.headP, n.headY, n.headR, 'YXZ')));
    this.head.quaternion.copy(qh); this.head.position.set(0, this.H.h * 0.72, this.H.d * 0.12).applyQuaternion(qh).add(hd);
    for (let i = 0; i < 6; i++) {
      const f = i / 5; qt.slerpQuaternions(qc, qh, f); ax.set(1, 0, 0).applyQuaternion(qt); az.set(0, 0, 1).applyQuaternion(qt);
      c.lerpVectors(tmp.copy(neckBase).addScaledVector(hd, 0).add(pole.set(0, -0.07, 0)), pole.copy(this.head.position), f);
      const r = this.H.w * lerp(L.neckLow ?? 0.8, L.neckTop ?? 0.62, f); this.neck.ring(i, c, ax, az, r, r * 0.95);
    }
    this.neck.done();

    // Arms.
    for (const s of ['l', 'r']) {
      const sx = s === 'l' ? 1 : -1, hand = this.hands[s];
      sh.set(sx * L.shoulders, T * (L.shoulderY ?? 0.32) + n.shrug * 0.07, 0).applyQuaternion(qc).add(chest);
      qt.slerpQuaternions(qp, qc, 0.8);
      target.set(sx * n[s + 'hx'] * L.shoulders, (n[s + 'hy'] - 0.5) * T, n[s + 'hz']).applyQuaternion(qt).add(chest);
      const out = n[s + 'e'];
      pole.set(sx * lerp(0.1, 1.3, out), lerp(-0.9, -0.55, out), lerp(-0.9, -0.35, out)).applyQuaternion(qc);
      bend(sh, target, L.upper, L.fore, pole, mid);
      normal.subVectors(mid, sh).cross(tmp.subVectors(target, mid)); if (normal.lengthSq() < 1e-7) normal.copy(pole).cross(tmp); normal.normalize().multiplyScalar(-sx);
      for (const p of this.limbs[s].arm) p.lay(sh, mid, target, normal);
      // Hand: carries on from the forearm, then turns by its own three numbers.
      tmp.subVectors(target, mid).normalize().negate();
      az.crossVectors(ax.copy(normal), tmp).normalize(); ax.crossVectors(tmp, az).normalize();
      this.m.makeBasis(ax, tmp, az); hand.g.quaternion.setFromRotationMatrix(this.m).multiply(qa.setFromEuler(e.set(n[s + 'hp'], n[s + 'ht'] * sx, n[s + 'hr'] * sx, 'YXZ')));
      hand.g.position.copy(target);
      hand.fingers.forEach((f, i) => { const k = (i === 0 ? n[s + 'ci'] : n[s + 'c']) * 1.55; f.root.rotation.z = -sx * k; f.tip.rotation.z = -sx * k * 1.1; f.root.rotation.x = (1.5 - i) * 0.06 * (1 - n[s + 'c']); });
      hand.thumb.rotation.set(-0.75 + 0.5 * n[s + 'c'], 0, -sx * (0.25 + 0.7 * n[s + 'c']));
    }

    // Legs and feet stay planted while the hips move.
    for (const s of ['l', 'r']) {
      const sx = s === 'l' ? 1 : -1, f = this.feet[s], toe = n[s + 'ft'];
      hip.set(sx * L.hips, 0.0, 0).applyQuaternion(qp).add(pelvis);
      foot.set(sx * (L.stance + n[s + 'fx']), 0.085 + n[s + 'fl'], n[s + 'fz']);
      f.position.set(foot.x, n[s + 'fl'], foot.z - 0.05); f.rotation.set(-toe, sx * 0.32, 0, 'YXZ'); f.position.z += 0.05 * (1 - Math.cos(toe));
      pole.set(sx * 0.35, 0, 1); bend(hip, foot, L.legs * 0.49, L.legs * 0.47, pole, mid);
      normal.set(sx, 0, 0);
      for (const p of this.limbs[s].leg) p.lay(hip, mid, foot, normal.set(1, 0, 0));
    }

    L.follow?.(this);
    if (!this.eyes) return;
    for (const { iris, top, low } of this.eyes) {
      iris.rotation.set(-n.gazeY * 0.5, n.gazeX * 0.6, 0);
      const shut = clamp(n.lid + 0.1 * Math.max(0, n.angry));
      top.rotation.set(lerp(-0.95, 0.14, shut), 0, 0); low.rotation.set(Math.PI + lerp(0.75, 0.1, shut * 0.8 + 0.35 * Math.max(0, n.smile)), 0, 0);
    }
    for (const { g, s } of this.brows) { g.position.y = g.userData.y + this.H.h * (0.13 * (s > 0 ? n.browL : n.browR) - 0.07 * n.angry); g.rotation.z = s * (0.42 * n.angry - 0.12 * (s > 0 ? n.browL : n.browR)); }
    if (this.stache) { this.stache.position.y = this.stache.userData.y + this.H.h * (0.02 * n.smile - 0.015 * n.jaw); this.stache.children.forEach((m, i) => { m.rotation.z = (i ? 1 : -1) * 0.24 * n.smile; }); }
    if (this.specs) { this.specs.position.y = this.specs.userData.y - this.H.h * 0.2 * n.specs; this.specs.position.z = this.specs.userData.z + this.H.d * 0.12 * n.specs; this.specs.rotation.x = 0.12 * n.specs; }
    this.drawMouth();
  }
}
export { mesh, stroke, ball, headPoint, curve, lerp, clamp };
