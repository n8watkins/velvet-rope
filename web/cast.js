// Who is on the sidewalk tonight: how each of them is built, dressed and groomed.
import * as THREE from 'three';
import { Person, paint, mesh, stroke, ball, headPoint, smooth, curve } from './person.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const rnd = (seed) => { let s = seed; return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646; };
export const gold = new THREE.MeshStandardMaterial({ color: 0xffb02a, roughness: 0.27, metalness: 0.95 });

// Shirt fronts are painted on a canvas: u 0.5 is the breastbone, v 0 the hem.
const shirtMap = ({ base, open = 0.72, skin, hairy = false, pattern, buttons = '#2a1712', belt, buckle }) => paint(1024, 1024, (g, w, h) => {
  g.fillStyle = base; g.fillRect(0, 0, w, h); pattern?.(g, w, h);
  const cx = w / 2;
  if (skin) {
    g.fillStyle = skin; g.beginPath(); g.moveTo(cx, h * (1 - open)); g.quadraticCurveTo(cx + 40, h * 0.12, cx + 105, 0); g.lineTo(cx - 105, 0); g.quadraticCurveTo(cx - 40, h * 0.12, cx, h * (1 - open)); g.fill();
    if (hairy) { const r = rnd(7); g.strokeStyle = 'rgba(34,20,13,.5)'; g.lineWidth = 1.1; for (let i = 0; i < 520; i++) { const y = r() * h * (1 - open) * 0.86 + 40, x = cx + (r() - 0.5) * 120 * (1 - y / (h * (1 - open))); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + (r() - 0.5) * 9, y + 5, x + (r() - 0.5) * 9, y + 9); g.stroke(); } }
  }
  g.strokeStyle = 'rgba(0,0,0,.28)'; g.lineWidth = 5; g.beginPath(); g.moveTo(cx, h * (1 - open)); g.lineTo(cx, h); g.stroke();
  g.fillStyle = buttons; for (let y = h * (1 - open) + 50; y < h * 0.86; y += 92) { g.beginPath(); g.arc(cx + 9, y, 8, 0, 7); g.fill(); }
  if (belt) { g.fillStyle = belt; g.fillRect(0, h * 0.885, w, h * 0.06); }
});
const satin = (g, w, h, light = 'rgba(255,220,170,.10)') => { const r = rnd(3); for (let i = 0; i < 60; i++) { g.strokeStyle = i % 2 ? light : 'rgba(40,0,10,.12)'; g.lineWidth = 6 + r() * 20; const x = r() * w; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + (r() - 0.5) * 130, h * 0.3, x + (r() - 0.5) * 130, h * 0.7, x + (r() - 0.5) * 70, h); g.stroke(); } };

// Hair is a shell a little larger than the head, sunk under the skin where there is none.
const hairShell = (H, line, thick, material, seg = 56) => {
  const m = mesh(ball(H, (d) => { const g = line(d); return headPoint(d, H, thick(d) * g - 0.07 * (1 - g)); }, seg), material);
  return m;
};
// A collar point that lies on the chest: a small sheet between four corners [x, v, lift].
const collarWing = (person, material, corners, n = 12) => {
  const g = new THREE.PlaneGeometry(1, 1, n, n), a = g.attributes.position, [A, B, C, D] = corners;
  for (let j = 0, i = 0; j <= n; j++) for (let k = 0; k <= n; k++, i++) {
    const u = k / n, w = j / n, at = (q) => (A[q] * (1 - u) + B[q] * u) * (1 - w) + (D[q] * (1 - u) + C[q] * u) * w, puff = 0.012 * Math.sin(Math.PI * u) * Math.sin(Math.PI * Math.min(1, w * 1.1));
    const p = person.onTorso(at(0), at(1), at(2) + puff); a.setXYZ(i, p.x, p.y, p.z);
  }
  g.computeVertexNormals(); return mesh(g, material);
};

export function bigSal(quality = 1) {
  const skin = 0xc98a63;
  const p = new Person({
    skin, quality, scale: 1.12, legs: 0.79, hips: 0.16, torso: 0.86, shoulders: 0.475, shoulderY: 0.285, upper: 0.42, fore: 0.41, stance: 0.26, square: 2.6,
    wide: [[-0.07, 0.26], [0.02, 0.3], [0.2, 0.36], [0.45, 0.405], [0.68, 0.46], [0.82, 0.445], [0.92, 0.3], [1, 0.15]],
    front: [[-0.07, 0.2], [0.05, 0.25], [0.26, 0.315], [0.46, 0.31], [0.68, 0.265], [0.84, 0.2], [0.94, 0.135], [1, 0.1]],
    back: [[-0.07, 0.19], [0.05, 0.21], [0.3, 0.2], [0.62, 0.24], [0.82, 0.22], [0.94, 0.15], [1, 0.115]],
    armR: 0.126, legR: 0.158, bell: 0.3, trousers: 0x1d1a26, trouserShine: 0.5, sleeve: 0x15131c, sleeveTo: 0.985, hand: 1.55, foot: 1.45, shoes: 0xf2e8d5, soles: 0x8c5a33, heel: 0.045,
    neck: 0.055, neckLow: 0.95, neckTop: 0.78, neckZ: 0.045, nose: 1.32, lips: 0x9c5645, browColor: 0x1a120f, browT: 0.085, browW: 0.4, mouthY: -0.6, ring: gold, cuff: 0xffb52e, cuffMetal: 0.95, lid: 0xb87a58,
    head: { w: 0.17, h: 0.202, d: 0.178, boxy: 2.55, jaw: 0.13, cheek: 0.012, chin: 0.016, brow: 0.012 },
    shirt: shirtMap({ base: '#b8322a', open: 0.6, skin: '#c98a63', hairy: true, pattern: satin, belt: '#120d10' }), shine: 0.3,
    jacket: {
      gap: 0.105, hem: 0.03, rough: 0.24, grow: [[0, 0.05], [0.07, 0.022], [0.16, 0.05], [0.5, 0.036], [0.8, 0.034], [0.95, 0.03], [1, 0.02]],
      map: paint(1024, 512, (g, w, h) => {
        g.fillStyle = '#17151f'; g.fillRect(0, 0, w, h); satin(g, w, h, 'rgba(150,150,220,.10)');
        g.fillStyle = '#2b1030'; g.fillRect(0, h * 0.9, w, h * 0.1); g.strokeStyle = 'rgba(255,90,170,.55)'; g.lineWidth = 5; g.beginPath(); g.moveTo(0, h * 0.9); g.lineTo(w, h * 0.9); g.stroke();
        for (let x = 0; x < w; x += 9) { g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(x, h * 0.905, 3, h * 0.1); }
      }),
    },
    hair: (person, head, H) => {
      const black = person.mat(0x14100f, { roughness: 0.28 }), grey = person.mat(0x8d8680, { roughness: 0.5 });
      // Slicked back, high in front, short at the sides.
      head.add(hairShell(H, (d) => smooth(0.02, 0.16, d.y - 0.5 * smooth(-0.1, 0.85, d.z) - 0.05 + 0.75 * smooth(0.1, -0.7, d.z)), (d) => 0.075 + 0.1 * smooth(0.45, 0.95, d.y) * smooth(-0.5, 0.6, d.z) + 0.008 * Math.sin(d.x * 46), black));
      for (const s of [-1, 1]) head.add(stroke([[s * H.w * 1.035, H.h * 0.24, -H.d * 0.02], [s * H.w * 1.075, -H.h * 0.05, H.d * 0.12], [s * H.w * 1.09, -H.h * 0.42, H.d * 0.2]], H.w * 0.15, grey, 0.55));
      const st = person.stache = new THREE.Group(), c = person.onFace(0, -0.36, 0.03); st.position.set(0, c.y, c.z); st.userData.y = c.y;
      for (const s of [-1, 1]) st.add(stroke([[s * 0.002, 0.012, 0.012], [s * H.w * 0.3, 0.008, 0.006], [s * H.w * 0.56, -H.h * 0.13, -0.022], [s * H.w * 0.63, -H.h * 0.27, -0.035]], H.h * 0.105, black, 0.8, 14));
      head.add(st);
      // Tinted aviators you can still see his eyes through.
      const sp = person.specs = new THREE.Group(), e = person.onFace(0, 0.1), lens = new THREE.MeshBasicMaterial({ color: 0xff7a1c, transparent: true, opacity: 0.24, depthWrite: false }), shine = new THREE.MeshBasicMaterial({ color: 0xfff0d8, transparent: true, opacity: 0.3, depthWrite: false });
      sp.position.set(0, H.h * 0.1, e.z + H.d * 0.13); sp.userData.y = sp.position.y; sp.userData.z = sp.position.z;
      for (const s of [-1, 1]) {
        const w = H.w * 0.42, h = H.h * 0.27, shape = new THREE.Shape(); shape.moveTo(-w * 0.86 * s, h * 0.72); shape.bezierCurveTo(-w * 0.3 * s, h * 0.95, w * 0.7 * s, h * 0.95, w * s, h * 0.55); shape.bezierCurveTo(w * 1.12 * s, -h * 0.35, w * 0.55 * s, -h * 1.12, w * 0.02 * s, -h * 1.05); shape.bezierCurveTo(-w * 0.72 * s, -h * 0.95, -w * 0.98 * s, -h * 0.1, -w * 0.86 * s, h * 0.72);
        const eye = new THREE.Group(); eye.position.set(s * H.w * 0.47, 0, -H.d * 0.03); eye.rotation.y = s * 0.26;
        const glass = mesh(new THREE.ShapeGeometry(shape, 24), lens); glass.castShadow = false;
        const rim = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(shape.getPoints(18).slice(0, -1).map((q) => V(q.x, q.y, 0)), true), 60, 0.0032, 8, true), gold);
        const streak = mesh(new THREE.PlaneGeometry(w * 0.16, h * 1.0), shine, -w * 0.42, h * 0.22, 0.002); streak.rotation.z = -0.55; streak.castShadow = false;
        eye.add(glass, rim, streak); sp.add(eye);
        sp.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(s * H.w * 0.88, H.h * 0.13, -H.d * 0.14), V(s * H.w * 1.1, H.h * 0.1, -H.d * 0.55), V(s * H.w * 1.12, -H.h * 0.02, -H.d * 1.2)]), 16, 0.0032, 6), gold));
      }
      sp.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(-H.w * 0.13, H.h * 0.15, 0), V(0, H.h * 0.19, 0.006), V(H.w * 0.13, H.h * 0.15, 0)]), 10, 0.0034, 6), gold)); head.add(sp);
      // The little bell in his ear.
      const wire = person.mat(0x1c1c22, { roughness: 0.9 }), coil = []; for (let i = 0; i <= 70; i++) { const f = i / 70; coil.push(V(H.w * (1.1 - 0.12 * f) + 0.007 * Math.cos(i * 0.95), -H.h * (0.1 + 1.0 * f), -H.d * (0.1 + 0.45 * f) + 0.007 * Math.sin(i * 0.95))); }
      head.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(coil), 160, 0.0024, 5), wire), mesh(new THREE.SphereGeometry(0.014, 12, 10), wire, H.w * 1.08, -H.h * 0.06, H.d * 0.0));
    },
    extras: (person) => {
      const c = person.chest, collar = person.mat(0xd8402f, { roughness: 0.32, side: THREE.DoubleSide });
      for (const s of [-1, 1]) c.add(collarWing(person, collar, [[s * 0.075, 0.985, 0.03], [s * 0.15, 0.95, 0.05], [s * 0.29, 0.735, 0.062], [s * 0.115, 0.79, 0.04]]));
      const loop = new THREE.CatmullRomCurve3([[-0.1, 0.96], [-0.1, 0.86], [-0.075, 0.76], [-0.035, 0.69], [0, 0.665], [0.035, 0.69], [0.075, 0.76], [0.1, 0.86], [0.1, 0.96]].map(([x, v]) => person.onTorso(x, v, 0.013))), links = 64;
      const link = new THREE.InstancedMesh(new THREE.TorusGeometry(0.0088, 0.0032, 6, 12), gold, links), o = new THREE.Object3D();
      for (let i = 0; i < links; i++) { const f = i / (links - 1); o.position.copy(loop.getPoint(f)); o.lookAt(o.position.clone().add(loop.getTangent(f))); o.rotateY(Math.PI / 2); o.rotateX(i % 2 ? Math.PI / 2 : 0.2); o.updateMatrix(); link.setMatrixAt(i, o.matrix); }
      const m = person.onTorso(0, 0.62, 0.02), medal = mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.009, 36), gold, m.x, m.y, m.z); medal.rotation.x = Math.PI / 2 + 0.05; c.add(link, medal);
    },
  });
  return p;
}

const slim = {
  wide: [[-0.07, 0.15], [0.05, 0.17], [0.3, 0.145], [0.62, 0.185], [0.82, 0.19], [0.93, 0.11], [1, 0.06]],
  front: [[-0.07, 0.11], [0.1, 0.12], [0.35, 0.105], [0.65, 0.135], [0.85, 0.1], [1, 0.055]],
  back: [[-0.07, 0.13], [0.08, 0.135], [0.35, 0.1], [0.65, 0.11], [0.88, 0.09], [1, 0.055]],
};
const curvy = {
  wide: [[-0.07, 0.17], [0.05, 0.185], [0.34, 0.125], [0.62, 0.16], [0.82, 0.155], [0.93, 0.09], [1, 0.05]],
  front: [[-0.07, 0.11], [0.1, 0.12], [0.36, 0.09], [0.63, 0.155], [0.8, 0.11], [1, 0.05]],
  back: [[-0.07, 0.15], [0.06, 0.16], [0.36, 0.09], [0.65, 0.1], [0.88, 0.08], [1, 0.05]],
};
const afro = (color, size = 1) => (person, head, H) => {
  const g = new THREE.SphereGeometry(1, 64, 44), a = g.attributes.position, v = V();
  for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).normalize(); const n = Math.sin(v.x * 23 + 2) * Math.sin(v.y * 21) * Math.sin(v.z * 25 + 1); const r = 1 + 0.045 * n + 0.012 * Math.sin(v.x * 61) * Math.sin(v.y * 57) * Math.sin(v.z * 63); a.setXYZ(i, v.x * r, v.y * r, v.z * r); }
  g.computeVertexNormals();
  const m = mesh(g, person.mat(color, { roughness: 0.9 }), 0, H.h * 0.42 * size, -H.d * 0.52); m.scale.set(H.w * 1.78 * size, H.h * 1.32 * size, H.d * 1.35 * size); head.add(m);
};
const feathered = (color) => (person, head, H) => {
  const m = person.mat(color, { roughness: 0.45 });
  head.add(hairShell(H, (d) => smooth(0, 0.18, d.y - 0.6 * smooth(-0.1, 0.8, d.z) + 1.4 * smooth(0.25, -0.5, d.z)), (d) => 0.16 + 0.05 * Math.sin(d.x * 18), m, 40));
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) head.add(stroke([[s * H.w * 0.72, H.h * (0.72 - i * 0.06), H.d * (0.3 - i * 0.25)], [s * H.w * 1.24, H.h * (0.1 - i * 0.1), H.d * (0.22 - i * 0.28)], [s * H.w * (1.12 + 0.06 * i), -H.h * (0.62 + 0.12 * i), H.d * (0.02 - i * 0.26)], [s * H.w * 1.5, -H.h * (1.0 + 0.12 * i), H.d * (0.12 - i * 0.3)]], H.w * 0.3, m, 0.8));
};
const sideburns = (color) => (person, head, H) => {
  const m = person.mat(color, { roughness: 0.4 });
  head.add(hairShell(H, (d) => smooth(0, 0.16, d.y - 0.45 * smooth(-0.1, 0.8, d.z) + 0.9 * smooth(0.15, -0.6, d.z)), (d) => 0.14 + 0.13 * smooth(0.3, 0.9, d.y) * smooth(-0.3, 0.7, d.z) + 0.02 * Math.sin(d.x * 24), m, 40));
  for (const s of [-1, 1]) head.add(stroke([[s * H.w * 1.0, H.h * 0.3, 0], [s * H.w * 1.05, -H.h * 0.05, H.d * 0.12], [s * H.w * 1.02, -H.h * 0.46, H.d * 0.24]], H.w * 0.16, m, 0.6));
};
const shades = (color) => (person) => { const H = person.H, g = new THREE.Group(), m = person.mat(color, { roughness: 0.08, metalness: 0.4 }); for (const s of [-1, 1]) { const l = mesh(new THREE.SphereGeometry(1, 20, 14), m, s * H.w * 0.42, H.h * 0.12, person.onFace(0.3, 0.1).z); l.scale.set(H.w * 0.38, H.h * 0.23, H.d * 0.09); g.add(l); } person.head.add(g); };

// Legs painted from the hip down: [from, to, color] along the leg.
const legs = (bands) => paint(64, 512, (g, w, h) => { for (const [a, b, c] of bands) { g.fillStyle = c; g.fillRect(0, h * (1 - b), w, h * (b - a) + 1); } });
const chain = (person, material, drop = 0.7, half = 0.075) => { const loop = new THREE.CatmullRomCurve3([[-half, 0.97], [-half * 0.85, (0.97 + drop) / 2 + 0.03], [0, drop], [half * 0.85, (0.97 + drop) / 2 + 0.03], [half, 0.97]].map(([x, v]) => person.onTorso(x, v, 0.008))); person.chest.add(mesh(new THREE.TubeGeometry(loop, 40, 0.0042, 6), material)); };

// The waitress: satin shorts, striped socks, white skates and a tray that never spills.
const roxyLook = () => ({
  ...curvy, skin: 0xdc9a76, scale: 0.97, lift: 0.07, shoulders: 0.165, armR: 0.043, legR: 0.092, hand: 1.0, shoes: 0xf6f1ea, soles: 0xd8d2c8, heel: 0.03, foot: 1.02, skates: 0xff5fa8, lips: 0xe03a5f, lid: 0x4fb7d8, browColor: 0x4a1d18, eyes: 0x3c7a55, nose: 0.86, stance: 0.13, seat: 0x2456d8, neck: 0.045, neckLow: 0.6, neckTop: 0.52,
  head: { w: 0.128, h: 0.163, d: 0.142, cheek: 0.008, chin: 0.004, jaw: -0.06 },
  legShape: [[0, 1.16], [0.2, 1.06], [0.46, 0.72], [0.52, 0.7], [0.66, 0.74], [0.86, 0.5], [0.9, 0.58], [1, 0.62]],
  legMap: legs([[0, 0.2, '#2456d8'], [0.2, 0.225, '#ffffff'], [0.225, 0.6, '#dc9a76'], [0.6, 0.86, '#ffffff'], [0.63, 0.655, '#ff3f8e'], [0.685, 0.71, '#2fc4ff'], [0.74, 0.765, '#ffb52e'], [0.86, 1, '#f6f1ea']]),
  sleeve: 0xffc83d, sleeveTo: 0.3, sleeveFlare: 0.25, shine: 0.45,
  shirt: shirtMap({ base: '#ffc83d', open: 1, buttons: 'rgba(0,0,0,0)', belt: '#2456d8', pattern: (g, w, h) => { for (const [y, c] of [[0.44, '#ff3f8e'], [0.51, '#ff7a2f'], [0.58, '#b0262c']]) { g.fillStyle = c; g.fillRect(0, h * y, w, h * 0.055); } } }),
  hair: (person, head, H) => {
    // Big, curly and held back by a headband that is losing.
    const m = person.mat(0x7a2a1c, { roughness: 0.6 }), r = rnd(11); head.add(hairShell(H, (d) => smooth(0, 0.18, d.y - 0.62 * smooth(-0.1, 0.8, d.z) + 1.3 * smooth(0.25, -0.5, d.z)), (d) => 0.2 + 0.05 * Math.sin(d.x * 22) * Math.sin(d.y * 19), m, 40));
    const curls = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 14, 10), m, 210), o = new THREE.Object3D(); curls.castShadow = true;
    for (let i = 0; i < 210; i++) { const a = 0.5 + r() * (Math.PI * 2 - 1.0), y = 0.95 - 2.15 * r() ** 0.8, k = 1.06 + 0.42 * smooth(0.6, -0.9, y) + 0.12 * r(); o.position.set(Math.sin(a) * H.w * 1.22 * k * Math.sqrt(Math.max(0.12, 1 - (Math.max(0, y) * 0.95) ** 2)), y * H.h, Math.cos(a) * H.d * 1.05 * k * Math.sqrt(Math.max(0.12, 1 - (Math.max(0, y) * 0.95) ** 2)) - H.d * 0.18); const q = H.w * (0.17 + 0.11 * r()); o.scale.set(q, q * 1.1, q); if (o.position.z > H.d * 0.62 && Math.abs(o.position.x) < H.w * 0.95) o.scale.setScalar(0.0001); o.updateMatrix(); curls.setMatrixAt(i, o.matrix); }
    head.add(curls);
    const band = mesh(new THREE.TorusGeometry(1, 0.075, 10, 48), person.mat(0x2fc4ff, { roughness: 0.5 }), 0, H.h * 0.5, -H.d * 0.02); band.scale.set(H.w * 1.13, H.d * 1.16, H.h * 0.62); band.rotation.x = Math.PI / 2 - 0.12; head.add(band);
    for (const s of [-1, 1]) { const hoop = mesh(new THREE.TorusGeometry(0.03, 0.0045, 8, 24), gold, s * H.w * 1.1, -H.h * 0.42, 0); hoop.rotation.y = 0.5 * s; head.add(hoop); }
  },
  extras: (person) => {
    const tray = person.tray = new THREE.Group(), steel = person.mat(0xcfd3dc, { roughness: 0.16, metalness: 0.95 }), glass = new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.28, roughness: 0.05, depthWrite: false });
    const lip = mesh(new THREE.TorusGeometry(0.2, 0.008, 8, 48), steel, 0, 0.012, 0); lip.rotation.x = Math.PI / 2; tray.add(mesh(new THREE.CylinderGeometry(0.2, 0.19, 0.01, 40), steel), lip);
    for (const [x, z, c] of [[-0.075, 0.05, 0xff3f8e], [0.08, 0.06, 0x2fd8ff], [0.0, -0.08, 0xff9a2e]]) {
      const drink = new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.55, roughness: 0.2 }), cup = mesh(new THREE.CylinderGeometry(0.036, 0.028, 0.13, 20, 1, true), glass, x, 0.075, z); cup.castShadow = false; cup.renderOrder = 2;
      const straw = mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.17, 6), person.mat(0xffffff), x + 0.012, 0.115, z); straw.rotation.z = -0.22; tray.add(cup, mesh(new THREE.CylinderGeometry(0.032, 0.026, 0.09, 20), drink, x, 0.055, z), straw);
    }
    person.group.add(tray);
  },
  // The tray rides on her fingertips and stays nearly level.
  follow: (person) => { const h = person.hands.r.g.position, t = person.tray; if (!t) return; t.position.set(h.x, h.y + 0.128, h.z); t.rotation.set(0.25 * person.now.lean, 0, 0.2 * person.now.roll); },
});

// The D J: an old bass player in a leather vest, headphones around his neck.
const otisLook = () => ({
  ...slim, skin: 0x74452f, scale: 1.05, shoulders: 0.215, armR: 0.061, legR: 0.092, bell: 0.6, trousers: 0x3a2a55, sleeve: 0x7d1f3c, sleeveTo: 0.975, shoes: 0x3b1d12, soles: 0x1a0d08, heel: 0.045, lips: 0x6f3a33, lid: 0x4b2a1d, browColor: 0x8b847d, browT: 0.075, nose: 1.2, eyes: 0x3a2010, hand: 1.12, ring: gold, shine: 0.6, seat: 0x3a2a55, neck: 0.06, neckLow: 0.74, neckTop: 0.64,
  head: { w: 0.134, h: 0.172, d: 0.15, cheek: 0.008, chin: 0.01, jaw: 0.03 },
  shirt: shirtMap({ base: '#7d1f3c', open: 0.02, buttons: 'rgba(0,0,0,0)', belt: '#1c120e', pattern: (g, w, h) => { for (let y = 0; y < h; y += 13) { g.fillStyle = 'rgba(0,0,0,.13)'; g.fillRect(0, y, w, 5); } } }),
  jacket: { gap: 0.075, hem: 0.0, rough: 0.34, grow: [[0, 0.036], [0.4, 0.018], [1, 0.012]], map: paint(256, 256, (g, w, h) => { g.fillStyle = '#8a5228'; g.fillRect(0, 0, w, h); const r = rnd(5); for (let i = 0; i < 900; i++) { g.fillStyle = r() > 0.5 ? 'rgba(255,200,140,.05)' : 'rgba(30,10,0,.10)'; g.fillRect(r() * w, r() * h, 6 + r() * 14, 2); } }) },
  hair: (person, head, H) => {
    afro(0x57504b, 1.08)(person, head, H); const grey = person.mat(0xa39c94, { roughness: 0.8 });
    for (const s of [-1, 1]) head.add(stroke([[s * H.w * 1.0, H.h * 0.2, H.d * 0.02], [s * H.w * 1.05, -H.h * 0.1, H.d * 0.12], [s * H.w * 1.0, -H.h * 0.5, H.d * 0.28]], H.w * 0.13, grey, 0.6));
    const st = person.stache = new THREE.Group(), c = person.onFace(0, -0.36, 0.02); st.position.set(0, c.y, c.z); st.userData.y = c.y;
    for (const s of [-1, 1]) st.add(stroke([[s * 0.002, 0.004, 0.006], [s * H.w * 0.24, 0.002, 0.002], [s * H.w * 0.46, -H.h * 0.09, -0.018]], H.h * 0.055, grey, 0.7, 12)); head.add(st);
    const chin = person.onFace(0, -0.93), tuft = mesh(new THREE.IcosahedronGeometry(1, 3), grey, 0, chin.y - H.h * 0.02, chin.z + 0.004); tuft.scale.set(H.w * 0.24, H.h * 0.15, H.d * 0.2); head.add(tuft);
    // Round wire glasses: you can always see his eyes.
    const sp = person.specs = new THREE.Group(), e = person.onFace(0, 0.1), lens = new THREE.MeshBasicMaterial({ color: 0xffc46a, transparent: true, opacity: 0.12, depthWrite: false }); sp.position.set(0, H.h * 0.09, e.z + H.d * 0.12); sp.userData.y = sp.position.y; sp.userData.z = sp.position.z;
    for (const s of [-1, 1]) { const g = new THREE.Group(); g.position.set(s * H.w * 0.43, 0, -H.d * 0.03); g.rotation.y = s * 0.2; const l = mesh(new THREE.CircleGeometry(H.w * 0.31, 28), lens); l.castShadow = false; g.add(mesh(new THREE.TorusGeometry(H.w * 0.31, 0.003, 8, 40), gold), l); sp.add(g, mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(s * H.w * 0.72, 0.004, -H.d * 0.1), V(s * H.w * 1.08, 0.003, -H.d * 0.5), V(s * H.w * 1.1, -0.01, -H.d * 1.1)]), 12, 0.003, 6), gold)); }
    sp.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(-H.w * 0.13, 0.004, 0), V(0, 0.011, 0.004), V(H.w * 0.13, 0.004, 0)]), 8, 0.003, 6), gold)); head.add(sp);
  },
  extras: (person) => {
    const c = person.chest, black = person.mat(0x15141a, { roughness: 0.35 }), foam = person.mat(0x2b2a33, { roughness: 0.9 }), T = person.look.torso;
    // Headphones resting on his collarbones.
    const arc = [[-0.112, 0.4, 0.085], [-0.13, 0.47, 0.0], [-0.09, 0.53, -0.085], [0, 0.55, -0.115], [0.09, 0.53, -0.085], [0.13, 0.47, 0.0], [0.112, 0.4, 0.085]].map(([x, y, z]) => V(x, y * T, z)); c.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(arc), 40, 0.0105, 10), black));
    for (const s of [-1, 1]) { const can = new THREE.Group(); can.position.set(s * 0.108, 0.375 * T, 0.115); can.rotation.set(1.25, 0, s * -0.35); can.add(mesh(new THREE.CylinderGeometry(0.047, 0.047, 0.032, 26), black), mesh(new THREE.TorusGeometry(0.036, 0.015, 10, 24), foam, 0, -0.018, 0), mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.036, 20), gold)); can.children[1].rotation.x = Math.PI / 2; c.add(can); }
    // A little gold record on a chain.
    const m = person.onTorso(0, 0.52, 0.012), disc = mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.006, 32), black, m.x, m.y, m.z), dot = mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.009, 20), gold, m.x, m.y, m.z); disc.rotation.x = dot.rotation.x = Math.PI / 2; c.add(disc, dot); chain(person, gold, 0.55);
  },
});

// The white suit: three pieces, hand sewn, and he would like you to notice.
const frankieLook = () => ({
  ...slim, skin: 0xd39a72, scale: 1.0, shoulders: 0.212, armR: 0.06, legR: 0.09, bell: 0.85, trousers: 0xd9d1c4, sleeve: 0xd9d1c4, sleeveTo: 0.985, shoes: 0x1a1210, soles: 0x080505, heel: 0.055, cuff: 0x17121a, lips: 0xa85a4c, browColor: 0x120b08, browT: 0.078, browW: 0.36, nose: 1.12, eyes: 0x5a3414, ring: gold, hand: 1.05, seat: 0xd9d1c4, neck: 0.055, neckLow: 0.72, neckTop: 0.62,
  head: { w: 0.13, h: 0.168, d: 0.146, cheek: 0.006, chin: 0.013, jaw: 0.05 },
  shirt: shirtMap({ base: '#d9d1c4', open: 0.42, skin: '#d39a72', buttons: '#c9a860', pattern: (g, w, h) => { const c = w / 2; g.fillStyle = '#17121a'; g.beginPath(); g.moveTo(c, h * 0.68); g.lineTo(c + 190, 0); g.lineTo(c - 190, 0); g.fill(); g.strokeStyle = 'rgba(120,90,60,.5)'; g.lineWidth = 4; g.beginPath(); g.moveTo(c - 190, 0); g.lineTo(c, h * 0.68); g.lineTo(c + 190, 0); g.stroke(); } }),
  jacket: { gap: 0.115, hem: -0.05, rough: 0.5, grow: [[0, 0.04], [0.4, 0.02], [1, 0.014]], map: paint(512, 512, (g, w, h) => { g.fillStyle = '#d9d1c4'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(120,95,70,.45)'; g.lineWidth = 3; for (const x of [0.2, 0.8]) { g.beginPath(); g.moveTo(w * x - 26, h * 0.74); g.lineTo(w * x + 26, h * 0.74); g.stroke(); } }) },
  hair: (person, head, H) => {
    const m = person.mat(0x120b08, { roughness: 0.2 });
    head.add(hairShell(H, (d) => smooth(0, 0.14, d.y - 0.42 * smooth(-0.1, 0.8, d.z) + 0.95 * smooth(0.15, -0.6, d.z)), (d) => 0.12 + 0.34 * smooth(0.35, 0.95, d.y) * smooth(-0.5, 0.75, d.z) + 0.014 * Math.sin(d.x * 34 + d.y * 6), m, 48));
    head.add(stroke([[-H.w * 0.55, H.h * 0.98, H.d * 0.62], [0, H.h * 1.2, H.d * 0.86], [H.w * 0.62, H.h * 0.95, H.d * 0.62]], H.w * 0.3, m, 0.8, 14));
    for (const s of [-1, 1]) head.add(stroke([[s * H.w * 1.0, H.h * 0.3, 0], [s * H.w * 1.05, -H.h * 0.05, H.d * 0.12], [s * H.w * 1.02, -H.h * 0.46, H.d * 0.24]], H.w * 0.15, m, 0.6));
  },
  extras: (person) => {
    const c = person.chest, black = person.mat(0x1c1622, { roughness: 0.28, side: THREE.DoubleSide }), white = person.mat(0xe4ddd0, { roughness: 0.5, side: THREE.DoubleSide });
    for (const s of [-1, 1]) { c.add(collarWing(person, white, [[s * 0.075, 0.9, 0.022], [s * 0.135, 0.93, 0.034], [s * 0.15, 0.66, 0.036], [s * 0.07, 0.42, 0.024]])); c.add(collarWing(person, black, [[s * 0.045, 0.985, 0.02], [s * 0.085, 0.965, 0.036], [s * 0.165, 0.79, 0.05], [s * 0.066, 0.82, 0.03]])); }
    const q = person.onTorso(0.115, 0.7, 0.036), square = mesh(new THREE.ConeGeometry(0.02, 0.05, 4), person.mat(0xd9264a, { roughness: 0.4 }), q.x, q.y, q.z); square.scale.z = 0.35; c.add(square); chain(person, gold, 0.72, 0.05);
  },
});

export function guest(kind, quality = 0.6, over = {}) {
  const L = {
    roxy: roxyLook, otis: otisLook, frankie: frankieLook,
    // People in line who only came to dance.
    donna: { ...curvy, skin: 0x7a4630, scale: 0.95, shoulders: 0.165, armR: 0.044, legR: 0.09, bell: 1.0, trousers: 0xff4f9a, sleeve: 0xff4f9a, sleeveTo: 0.0, shoes: 0xffd24a, heel: 0.07, hair: afro(0x1c0f0c), lips: 0xd2294e, lid: 0x37a7c9, shirt: shirtMap({ base: '#ff4f9a', open: 0.5, skin: '#7a4630' }), shine: 0.25 },
    farrah: { ...curvy, skin: 0xe9b592, scale: 0.94, shoulders: 0.16, armR: 0.042, legR: 0.086, bell: 0.95, trousers: 0x2fc4c9, sleeve: 0xffc83d, sleeveTo: 0.97, sleeveFlare: 1.5, shoes: 0xffffff, heel: 0.07, hair: feathered(0xd99b3f), lips: 0xd6455f, lid: 0x5fc2d6, shirt: shirtMap({ base: '#ffc83d', open: 0.36, skin: '#e9b592' }), shine: 0.25 },
    dez: { ...slim, skin: 0x5a3323, scale: 1.05, shoulders: 0.21, armR: 0.06, legR: 0.09, bell: 0.8, trousers: 0x5a2ea6, sleeve: 0xff7a2f, sleeveTo: 0.97, sleeveFlare: 0.5, shoes: 0xffffff, heel: 0.06, hair: afro(0x120b09, 1.14), shirt: shirtMap({ base: '#ff7a2f', open: 0.55, skin: '#5a3323', pattern: (g, w, h) => { g.lineWidth = 16; for (const [c, r] of [['#ffd23f', 88], ['#7a1f5c', 58], ['#ffd23f', 28]]) { g.strokeStyle = c; for (let x = 0; x < w; x += 205) for (let y = 0; y < h; y += 205) { g.beginPath(); g.arc(x + (Math.round(y / 205) % 2) * 102, y, r, 0, 7); g.stroke(); } } } }), shine: 0.35 },
  }[kind];
  const p = new Person({ quality, ...(typeof L === 'function' ? L() : L), ...over });
  if (kind === 'dez') shades(0x1a0c22)(p);
  return p;
}

// Shapes dancing behind the glass.
export const shadowDancer = (i) => new Person({ ...(i % 2 ? curvy : slim), quality: 0.35, face: false, silhouette: 0x12041a, skin: 0, shoulders: i % 2 ? 0.16 : 0.2, armR: 0.052, legR: 0.09, bell: 0.9, scale: 0.94 + (i % 3) * 0.05, hair: (i % 3 === 0 ? afro(0) : feathered(0)) });
export { curve };
