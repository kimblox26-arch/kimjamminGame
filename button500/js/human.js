// 관절로 움직이는 간단한 3D 사람 + 자세(pose) 라이브러리
import * as THREE from 'three';

// 자세 값: 골반 높이/기울기, 척추, 머리, 어깨·팔꿈치, 고관절·무릎 회전(라디안)
export const BASE = {
  y: 0.95, px: 0, pz: 0,
  sx: 0, sy: 0, hx: 0, hy: 0, hz: 0,
  lsx: 0, lsz: 0.1, lex: -0.12,
  rsx: 0, rsz: -0.1, rex: -0.12,
  lhx: 0, lhz: 0.02, lkx: 0.04,
  rhx: 0, rhz: -0.02, rkx: 0.04,
};
const KEYS = Object.keys(BASE);
const S = Math.sin, C = Math.cos, HALF = Math.PI / 2;

export function pose(name, t = 0, ph = 0, amt = 1) {
  const p = { ...BASE };
  const s = S(ph), c = C(ph);
  switch (name) {
    case 'idle':
      p.sx = 0.025 * S(t * 1.7); p.hx = 0.03 * S(t * 0.9); p.hy = 0.12 * S(t * 0.4);
      p.lsz = 0.1 + 0.02 * S(t * 1.7); p.rsz = -p.lsz;
      break;
    case 'walk': case 'run': {
      const r = name === 'run', a = r ? 0.95 : 0.5;
      p.px = r ? 0.2 : 0.04; p.hx = r ? -0.15 : -0.02;
      p.lhx = s * a - p.px; p.rhx = -s * a - p.px;
      p.lkx = 0.08 + Math.max(0, -c) * (r ? 1.7 : 0.9);
      p.rkx = 0.08 + Math.max(0, c) * (r ? 1.7 : 0.9);
      p.lsx = -s * (r ? 0.9 : 0.45); p.rsx = s * (r ? 0.9 : 0.45);
      p.lex = p.rex = r ? -1.5 : -0.25;
      p.y = (r ? 0.9 : 0.93) + Math.abs(c) * (r ? 0.07 : 0.03);
      p.sy = s * (r ? 0.12 : 0.06);
      break;
    }
    case 'jump':
      p.lhx = -0.9; p.lkx = 1.3; p.rhx = -0.25; p.rkx = 0.6;
      p.lsx = -0.5; p.lsz = 1.0; p.rsx = -0.5; p.rsz = -1.0; p.lex = p.rex = -0.5; p.px = 0.05;
      break;
    case 'slide':
      p.y = 0.32; p.px = -1.0; p.sx = 0.45; p.hx = 0.45;
      p.rhx = -0.3; p.rkx = 0.05; p.lhx = 0.35; p.lkx = 1.7;
      p.lsx = 0.2; p.lsz = 1.1; p.lex = -0.2; p.rsx = -2.2; p.rsz = -0.3; p.rex = -0.4;
      break;
    case 'prone': // 엎드리기 (amt = 기어가는 정도)
      p.y = 0.15; p.px = HALF; p.hx = -0.75; p.sx = -0.05;
      p.lsx = -3.0 + s * 0.35 * amt; p.rsx = -3.0 - s * 0.35 * amt;
      p.lsz = 0.3; p.rsz = -0.3; p.lex = p.rex = -0.6;
      p.lhz = 0.1 + Math.max(0, s) * 0.45 * amt; p.rhz = -0.1 - Math.max(0, -s) * 0.45 * amt;
      p.lkx = p.rkx = 0.05;
      break;
    case 'lie': // 누워서 하늘 보기 (머리 뒤로 깍지)
      p.y = 0.13; p.px = -HALF; p.hx = 0.3; p.sx = 0.02 * S(t * 1.2);
      p.lsx = -2.7; p.lsz = 0.7; p.lex = -2.0; p.rsx = -2.7; p.rsz = -0.7; p.rex = -2.0;
      p.rhx = -0.9; p.rkx = 1.9; p.lhx = 0; p.lkx = 0.05;
      break;
    case 'think': // 턱 괴고 고민
      p.rsx = -0.7; p.rsz = 0.35; p.rex = -2.5;
      p.lsx = -0.1; p.lsz = 0.12; p.lex = -0.3;
      p.hz = 0.12 + 0.05 * S(t * 0.8); p.hx = 0.15; p.hy = 0.1 * S(t * 0.6); p.sx = 0.03 * S(t * 1.7);
      break;
    case 'nod':
      p.hx = 0.25 * Math.max(0, S(t * 7)) * Math.max(0, 1 - t * 0.6);
      break;
    case 'reach': case 'hesitate': case 'press':
      p.sx = name === 'press' ? 0.2 : 0.1; p.hx = 0.25;
      p.rsx = name === 'press' ? -0.98 : -1.38; p.rsz = 0.12; p.rex = -0.12;
      if (name === 'hesitate') { p.rsx += S(t * 31) * 0.012 + S(t * 17) * 0.01; p.rex += S(t * 23) * 0.02; }
      break;
    case 'talk': case 'present': // 사회자: 왼손 마이크
      p.lsx = -0.55; p.lsz = -0.3; p.lex = -2.15; p.hx = 0.04 * S(t * 5);
      if (name === 'talk') { p.rsx = -0.7 + 0.25 * S(t * 3); p.rsz = -0.25 - 0.1 * S(t * 2.1); p.rex = -0.6 + 0.3 * S(t * 3.3); p.hy = 0.1 * S(t * 0.7); }
      else { p.rsx = -1.1; p.rsz = -0.75; p.rex = -0.2; p.hy = 0.35; }
      break;
    case 'mic':
      p.lsx = -0.55; p.lsz = -0.3; p.lex = -2.15; p.sx = 0.02 * S(t * 1.7);
      break;
  }
  return p;
}

const matCache = new Map();
function mat(color, rough = 0.75, metal = 0) {
  const k = `${color}_${rough}_${metal}`;
  if (!matCache.has(k)) matCache.set(k, new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal }));
  return matCache.get(k);
}
function mesh(parent, geo, m, x = 0, y = 0, z = 0) {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true;
  parent.add(o); return o;
}
const cap = (r, l) => new THREE.CapsuleGeometry(r, l, 4, 12);

export class Human {
  constructor(o = {}) {
    const c = { skin: '#f1c7a4', shirt: '#3f78d6', pants: '#2a2f3b', shoes: '#f2f2f2', hair: '#1b1612', ...o };
    const skin = mat(c.skin, 0.6), shirt = mat(c.shirt), pants = mat(c.pants), shoes = mat(c.shoes, 0.5), hair = mat(c.hair, 0.9);
    const sleeve = c.suit ? shirt : skin;
    this.root = new THREE.Group();
    const J = this.j = {};
    const g = (name, parent, x, y, z) => { const n = new THREE.Group(); n.position.set(x, y, z); parent.add(n); J[name] = n; return n; };

    const pelvis = g('pelvis', this.root, 0, 0.95, 0);
    const hip = mesh(pelvis, cap(0.12, 0.1), pants, 0, 0, 0); hip.rotation.z = HALF; hip.scale.set(1, 1, 0.8);
    const spine = g('spine', pelvis, 0, 0.06, 0);
    mesh(spine, cap(0.16, 0.28), shirt, 0, 0.25, 0).scale.set(1.2, 1, 0.72);
    if (c.suit) {
      mesh(spine, new THREE.BoxGeometry(0.1, 0.17, 0.02), mat('#f4f4f4'), 0, 0.37, 0.112);
      mesh(spine, new THREE.BoxGeometry(0.035, 0.22, 0.02), mat('#c0262d', 0.5), 0, 0.33, 0.125);
    }
    const neck = g('neck', spine, 0, 0.5, 0);
    mesh(neck, new THREE.CylinderGeometry(0.05, 0.055, 0.12, 10), skin, 0, 0.04, 0);
    const head = g('head', neck, 0, 0.1, 0);
    mesh(head, new THREE.SphereGeometry(0.115, 20, 16), skin, 0, 0.1, 0).scale.set(0.95, 1.08, 1);
    mesh(head, new THREE.SphereGeometry(0.123, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.6), hair, 0, 0.115, -0.012).rotation.x = -0.4;
    const eye = new THREE.SphereGeometry(0.016, 8, 8), eyeM = mat('#15120f', 0.3);
    mesh(head, eye, eyeM, 0.04, 0.11, 0.104); mesh(head, eye, eyeM, -0.04, 0.11, 0.104);
    mesh(head, new THREE.SphereGeometry(0.018, 8, 8), skin, 0, 0.075, 0.115);

    for (const [side, sx] of [['l', 1], ['r', -1]]) {
      const sh = g(side + 'Sh', spine, 0.215 * sx, 0.43, 0);
      mesh(sh, cap(0.056, 0.2), shirt, 0, -0.14, 0);
      const el = g(side + 'El', sh, 0, -0.3, 0);
      mesh(el, cap(0.048, 0.2), sleeve, 0, -0.13, 0);
      const hand = g(side + 'Hand', el, 0, -0.29, 0);
      mesh(hand, new THREE.SphereGeometry(0.055, 12, 10), skin, 0, -0.02, 0).scale.set(0.75, 1.15, 0.55);
      const hp = g(side + 'Hip', pelvis, 0.095 * sx, -0.04, 0);
      mesh(hp, cap(0.075, 0.28), pants, 0, -0.2, 0);
      const kn = g(side + 'Kn', hp, 0, -0.43, 0);
      mesh(kn, cap(0.062, 0.3), pants, 0, -0.2, 0);
      mesh(kn, new THREE.BoxGeometry(0.1, 0.075, 0.24), shoes, 0, -0.445, 0.05);
    }
    if (c.mic) {
      mesh(J.lHand, new THREE.CylinderGeometry(0.016, 0.02, 0.16, 10), mat('#111', 0.4), 0, -0.08, 0.02);
      mesh(J.lHand, new THREE.SphereGeometry(0.035, 12, 10), mat('#888', 0.4, 0.6), 0, -0.17, 0.02);
    }
    this.p = { ...BASE };
    this.act = 'idle'; this.t = 0; this.ph = 0; this.amt = 1; this.blend = 8;
    this.sync();
  }

  tick(dt) {
    this.t += dt;
    this.apply(pose(this.act, this.t, this.ph, this.amt), 1 - Math.exp(-dt * this.blend));
  }
  setAct(a) { if (this.act !== a) { this.act = a; this.t = 0; } }

  apply(tg, k) {
    const p = this.p;
    for (const key of KEYS) p[key] += (tg[key] - p[key]) * k;
    this.sync();
  }
  sync() {
    const p = this.p, J = this.j;
    J.pelvis.position.y = p.y; J.pelvis.rotation.set(p.px, 0, p.pz);
    J.spine.rotation.set(p.sx, p.sy, 0);
    J.head.rotation.set(p.hx, p.hy, p.hz);
    J.lSh.rotation.set(p.lsx, 0, p.lsz); J.lEl.rotation.x = p.lex;
    J.rSh.rotation.set(p.rsx, 0, p.rsz); J.rEl.rotation.x = p.rex;
    J.lHip.rotation.set(p.lhx, 0, p.lhz); J.lKn.rotation.x = p.lkx;
    J.rHip.rotation.set(p.rhx, 0, p.rhz); J.rKn.rotation.x = p.rkx;
  }
}
