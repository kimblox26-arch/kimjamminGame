// 관절로 움직이는 3D 사람 (얼굴·손가락 포함) + 자세 라이브러리 + 팔 IK
import * as THREE from 'three';

// 자세 값(라디안): 골반·척추·머리, 어깨·팔꿈치, 고관절·무릎, 손가락 굽힘(lc/rc), 검지 펴기(rpt), 손목 돌림(lwy/rwy), 입 벌림(mo)
export const BASE = {
  y: 0.95, px: 0, pz: 0, sx: 0, sy: 0, hx: 0, hy: 0, hz: 0,
  lsx: 0, lsz: 0.1, lex: -0.12, rsx: 0, rsz: -0.1, rex: -0.12,
  lhx: 0, lhz: 0.02, lkx: 0.04, rhx: 0, rhz: -0.02, rkx: 0.04,
  lc: 0.35, rc: 0.35, rpt: 0, lwy: 0, rwy: 0, lwx: 0, rwx: 0, mo: 0,
};
const KEYS = Object.keys(BASE);
const S = Math.sin, C = Math.cos, HALF = Math.PI / 2;

export function pose(name, t = 0, ph = 0, amt = 1) {
  const p = { ...BASE };
  const s = S(ph), c = C(ph);
  switch (name) {
    case 'idle':
      p.sx = 0.025 * S(t * 1.7); p.hx = 0.03 * S(t * 0.9); p.hy = 0.1 * S(t * 0.4);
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
      p.y = (r ? 0.9 : 0.93) + Math.abs(c) * (r ? 0.06 : 0.025);
      p.sy = s * (r ? 0.12 : 0.06);
      if (r) p.lc = p.rc = 0.9;
      break;
    }
    case 'jump':
      p.lhx = -0.9; p.lkx = 1.3; p.rhx = -0.25; p.rkx = 0.6;
      p.lsx = -0.9; p.lsz = 0.7; p.rsx = -0.9; p.rsz = -0.7; p.lex = p.rex = -0.6; p.px = 0.05; p.lc = p.rc = 0.15;
      break;
    case 'slide':
      p.y = 0.32; p.px = -1.0; p.sx = 0.55; p.hx = 0.45;
      p.rhx = -0.3; p.rkx = 0.05; p.lhx = 0.35; p.lkx = 1.7;
      p.lsx = 0.2; p.lsz = 1.1; p.lex = -0.2; p.rsx = -1.6; p.rsz = 0.1; p.rex = -0.3; p.rc = 0.1;
      break;
    case 'prone':
      p.y = 0.15; p.px = HALF; p.hx = -0.75; p.sx = -0.05;
      p.lsx = -2.75 + s * 0.3 * amt; p.rsx = -2.75 - s * 0.3 * amt;
      p.lsz = 0.45; p.rsz = -0.45; p.lex = p.rex = -0.9; p.lc = p.rc = 0.2;
      p.lwy = 1.2; p.rwy = -1.2;
      p.lhz = 0.1 + Math.max(0, s) * 0.45 * amt; p.rhz = -0.1 - Math.max(0, -s) * 0.45 * amt;
      p.lkx = p.rkx = 0.05;
      break;
    case 'lie':
      p.y = 0.13; p.px = -HALF; p.hx = 0.3; p.sx = 0.02 * S(t * 1.2);
      p.lsx = -2.7; p.lsz = 0.7; p.lex = -2.0; p.rsx = -2.7; p.rsz = -0.7; p.rex = -2.0;
      p.rhx = -0.9; p.rkx = 1.9; p.lhx = 0; p.lkx = 0.05;
      break;
    case 'fidget': // 1인칭: 손을 들어 내려다보며 손가락을 꼼지락
      p.rsx = -0.55; p.rsz = 0.25; p.rex = -1.55; p.rwy = -1.1;
      p.rc = 0.35 + 0.3 * S(t * 2.3); p.sx = 0.03 * S(t * 1.7);
      break;
    case 'nod':
      p.hx = 0.25 * Math.max(0, S(t * 7)) * Math.max(0, 1 - t * 0.6);
      break;
    case 'point': // 팔 위치는 IK가 정하고, 손 모양만: 검지를 편 채 손바닥이 아래로
      p.rpt = 1; p.rc = 0.95; p.rwy = 1.35; p.rwx = 0.6; p.sx = 0.42; p.hx = 0.25;
      break;
    case 'lean': // 책상에 몸을 숙임 (팔은 IK)
      p.sx = (0.32 + 0.015 * S(t * 1.6)) * amt; p.hx = -0.22; p.lkx = p.rkx = 0.12; p.lhx = p.rhx = -0.05;
      p.lc = p.rc = 0.5; p.lwx = p.rwx = 0.25;
      break;
    case 'talk': case 'present': case 'mic':
      p.lsx = -0.5; p.lsz = -0.32; p.lex = -2.2; p.lc = 0.9; p.lwy = -0.4; p.sx = 0.02 * S(t * 1.7);
      if (name === 'talk') {
        p.rsx = -0.7 + 0.25 * S(t * 3); p.rsz = -0.25 - 0.1 * S(t * 2.1); p.rex = -0.6 + 0.3 * S(t * 3.3);
        p.rc = 0.25; p.rwy = -0.6 + 0.3 * S(t * 2.4); p.hz = 0.04 * S(t * 1.3);
      } else if (name === 'present') { p.rsx = -1.0; p.rsz = -0.75; p.rex = -0.25; p.rc = 0.1; p.rwy = -1.4; }
      break;
  }
  return p;
}

const matCache = new Map();
function mat(key, make) { if (!matCache.has(key)) matCache.set(key, make()); return matCache.get(key); }
const skinMat = c => mat('skin' + c, () => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.48, sheen: 0.25, sheenColor: new THREE.Color('#ff9a80'), sheenRoughness: 0.5 }));
const clothMat = c => mat('cloth' + c, () => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.85, sheen: 0.35, sheenColor: new THREE.Color(c).lerp(new THREE.Color('#ffffff'), 0.25), sheenRoughness: 0.6 }));
const plainMat = (c, r = 0.5, m = 0) => mat(`p${c}${r}${m}`, () => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m }));

function mesh(parent, geo, m, x = 0, y = 0, z = 0) {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true;
  parent.add(o); return o;
}
const SPH = new THREE.SphereGeometry(1, 24, 16);
const sph = (parent, m, x, y, z, sx, sy = sx, sz = sx) => { const o = mesh(parent, SPH, m, x, y, z); o.scale.set(sx, sy, sz); return o; };
// 위(0)에서 아래(-len)로 가늘어지는 팔다리 + 관절 구
function limb(parent, r0, r1, len, m) {
  mesh(parent, new THREE.CylinderGeometry(r0, r1, len, 18, 1, true), m, 0, -len / 2, 0);
  sph(parent, m, 0, 0, 0, r0); sph(parent, m, 0, -len, 0, r1);
}
const TORSO = new THREE.LatheGeometry([[0.001, -0.02], [0.135, -0.02], [0.14, 0.06], [0.13, 0.16], [0.145, 0.27], [0.163, 0.38], [0.168, 0.45], [0.15, 0.52], [0.09, 0.575], [0.001, 0.585]].map(([x, y]) => new THREE.Vector2(x, y)), 28);

export class Human {
  constructor(o = {}) {
    const c = { skin: '#eebd9c', shirt: '#2f5fb8', pants: '#262a34', shoes: '#ececec', hair: '#17120f', ...o };
    const skin = skinMat(c.skin), shirt = clothMat(c.shirt), pants = clothMat(c.pants);
    const shoes = plainMat(c.shoes, c.suit ? 0.22 : 0.55, 0);
    const hair = mat('hair' + c.hair, () => new THREE.MeshPhysicalMaterial({ color: c.hair, roughness: 0.55, sheen: 1, sheenColor: new THREE.Color('#7a6a5a'), sheenRoughness: 0.35 }));
    this.root = new THREE.Group();
    const J = this.j = {};
    const g = (name, parent, x, y, z) => { const n = new THREE.Group(); n.position.set(x, y, z); parent.add(n); J[name] = n; return n; };

    const pelvis = g('pelvis', this.root, 0, 0.95, 0);
    sph(pelvis, pants, 0, 0, 0, 0.155, 0.11, 0.105);
    const spine = g('spine', pelvis, 0, 0.06, 0);
    mesh(spine, TORSO, shirt).scale.set(1.18, 1, 0.68);
    if (c.suit) {
      mesh(spine, new THREE.BoxGeometry(0.09, 0.2, 0.02), plainMat('#f3f3f3', 0.6), 0, 0.42, 0.105).rotation.x = -0.12;
      mesh(spine, new THREE.BoxGeometry(0.032, 0.24, 0.018), plainMat('#b3121f', 0.35), 0, 0.36, 0.118).rotation.x = -0.08;
      sph(spine, plainMat('#b3121f', 0.35), 0, 0.485, 0.11, 0.022, 0.018, 0.012);
      for (const s of [-1, 1]) mesh(spine, new THREE.BoxGeometry(0.05, 0.22, 0.012), shirt, s * 0.055, 0.42, 0.112).rotation.set(-0.1, 0, s * 0.3);
      const yoke = mesh(spine, new THREE.CapsuleGeometry(0.075, 0.3, 6, 16), shirt, 0, 0.455, -0.01); // 어깨선
      yoke.rotation.z = HALF; yoke.scale.set(0.8, 1, 0.8);
      mesh(spine, new THREE.TorusGeometry(0.058, 0.014, 8, 24), plainMat('#efefec', 0.6), 0, 0.555, 0.01).rotation.x = HALF; // 셔츠 깃
      for (const y of [0.24, 0.15]) sph(spine, plainMat('#0e0e10', 0.3, 0.3), 0, y, 0.112, 0.009, 0.009, 0.004);
    } else {
      mesh(spine, new THREE.TorusGeometry(0.06, 0.012, 8, 24), shirt, 0, 0.555, 0.005).rotation.x = HALF; // 목 깃
    }
    const neck = g('neck', spine, 0, 0.5, 0);
    mesh(neck, new THREE.CylinderGeometry(c.real ? 0.05 : 0.046, c.real ? 0.058 : 0.052, 0.13, 20, 1, !!c.real), skin, 0, 0.04, 0);
    const head = g('head', neck, 0, 0.1, 0);
    if (c.real) this.buildRealHead(head, c); else this.buildHead(head, skin, hair, c);

    this.hands = {};
    for (const [side, sx] of [['l', 1], ['r', -1]]) {
      const sh = g(side + 'Sh', spine, 0.215 * sx, 0.43, 0);
      sph(sh, shirt, 0, -0.01, 0, 0.066, 0.07, 0.066);
      limb(sh, 0.056, 0.046, 0.29, shirt);
      const el = g(side + 'El', sh, 0, -0.29, 0);
      limb(el, 0.045, 0.034, 0.26, skin);
      mesh(el, new THREE.CylinderGeometry(0.05, 0.043, 0.2, 18), shirt, 0, -0.1, 0);   // 긴 소매
      mesh(el, new THREE.TorusGeometry(0.043, 0.006, 6, 20), shirt, 0, -0.2, 0).rotation.x = HALF;
      if (c.suit) mesh(el, new THREE.CylinderGeometry(0.041, 0.039, 0.025, 18), plainMat('#e9e9e6', 0.6), 0, -0.215, 0);
      const hand = g(side + 'Hand', el, 0, -0.26, 0);
      this.hands[side] = this.buildHand(hand, sx, skin);
      const hp = g(side + 'Hip', pelvis, 0.095 * sx, -0.04, 0);
      limb(hp, 0.082, 0.062, 0.42, pants);
      const kn = g(side + 'Kn', hp, 0, -0.42, 0);
      limb(kn, 0.06, 0.044, 0.45, pants);
      sph(kn, shoes, 0, -0.468, 0.045, 0.05, 0.036, 0.13);
      mesh(kn, new THREE.BoxGeometry(0.098, 0.02, 0.27), plainMat('#2b2b2b', 0.8), 0, -0.495, 0.045);
    }
    if (c.mic) {
      const mic = new THREE.Group(); mic.position.set(0.018, -0.068, 0); J.lHand.add(mic);
      mesh(mic, new THREE.CylinderGeometry(0.014, 0.019, 0.2, 14), plainMat('#141414', 0.35, 0.3), 0, 0, 0.03).rotation.x = HALF;
      mesh(mic, new THREE.SphereGeometry(0.032, 18, 14), plainMat('#9a9a9a', 0.45, 0.9), 0, 0, 0.14).scale.set(1, 1, 1.15);
    }
    this.p = { ...BASE };
    this.act = 'idle'; this.t = 0; this.ph = 0; this.amt = 1; this.blend = 8;
    this.ikR = null; this.ikL = null; this.look = null; this.talk = 0; this.blinkT = 2;
    this.sync();
  }

  buildHead(head, skin, hair, c) {
    sph(head, skin, 0, 0.1, 0, 0.098, 0.112, 0.104);
    sph(head, skin, 0, 0.055, 0.025, 0.08, 0.075, 0.08);                                   // 턱·볼
    for (const s of [-1, 1]) sph(head, skin, s * 0.097, 0.095, -0.005, 0.012, 0.026, 0.02); // 귀
    sph(head, skin, 0, 0.088, 0.106, 0.014, 0.022, 0.016);                                  // 코
    const white = plainMat('#f4f1ea', 0.25), iris = plainMat('#2a1a10', 0.15);
    this.eyes = [];
    for (const s of [-1, 1]) {
      const e = new THREE.Group(); e.position.set(s * 0.036, 0.112, 0.086); head.add(e);
      sph(e, white, 0, 0, 0, 0.016); sph(e, iris, 0, 0, 0.012, 0.009, 0.009, 0.006);
      this.eyes.push(e);
      mesh(head, new THREE.BoxGeometry(0.034, 0.007, 0.01), hair, s * 0.037, 0.137, 0.098).rotation.z = s * -0.12;
    }
    const mouth = new THREE.Group(); mouth.position.set(0, 0.052, 0.1); head.add(mouth);
    sph(mouth, plainMat('#a85f55', 0.4), 0, 0.004, 0, 0.026, 0.0055, 0.01);
    this.mouthIn = sph(mouth, plainMat('#3a1212', 0.8), 0, -0.002, -0.002, 0.022, 0.003, 0.008);
    const top = mesh(head, new THREE.SphereGeometry(0.112, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.56), hair, 0, 0.108, -0.006);
    top.rotation.x = -0.42; top.scale.set(0.96, 1, 1.03);
    sph(head, hair, 0, 0.095, -0.028, 0.094, 0.1, 0.085);
    if (c.suit) sph(head, hair, -0.03, 0.188, 0.06, 0.07, 0.022, 0.05);
    else for (let i = 0; i < 5; i++) sph(head, hair, (i - 2) * 0.034, 0.178 - Math.abs(i - 2) * 0.008, 0.07, 0.03, 0.02, 0.03);
  }

  buildHand(hand, sx, skin) {
    const pn = -sx; // 손바닥이 몸 쪽을 향함 → 손가락은 그 쪽으로 굽는다
    sph(hand, skin, 0, -0.048, 0, 0.018, 0.052, 0.042);
    sph(hand, skin, pn * 0.004, -0.03, 0.012, 0.02, 0.03, 0.03);
    const chain = (parent, x, y, z, lens, r) => {
      const segs = []; let cur = new THREE.Group(); cur.position.set(x, y, z); parent.add(cur);
      lens.forEach((len, i) => {
        mesh(cur, new THREE.CapsuleGeometry(r * (1 - i * 0.1), len, 4, 10), skin, 0, -len / 2, 0);
        segs.push(cur);
        if (i < lens.length - 1) { const n = new THREE.Group(); n.position.y = -len; cur.add(n); cur = n; }
      });
      return segs;
    };
    const fingers = [[0.027, [0.04, 0.025, 0.021], 0.0098], [0.009, [0.044, 0.028, 0.022], 0.0102], [-0.009, [0.041, 0.026, 0.021], 0.0097], [-0.026, [0.032, 0.02, 0.018], 0.0085]]
      .map(([z, L, r]) => chain(hand, 0, -0.094 + Math.abs(z) * 0.25, z, L, r));
    const thumb = chain(hand, pn * 0.008, -0.022, 0.03, [0.034, 0.028, 0.023], 0.0118);
    return { fingers, thumb, pn };
  }

  tick(dt) {
    this.t += dt;
    const tg = pose(this.act, this.t, this.ph, this.amt);
    if (this.talk > 0) tg.mo = 0.5 + 0.5 * S(this.t * 17) * S(this.t * 5.3);
    if (this.over) Object.assign(tg, this.over); // 손 모양 등 덮어쓰기
    this.apply(tg, 1 - Math.exp(-dt * this.blend));
    this.blinkT -= dt;
    const bl = this.blinkT < 0.12 ? 0.1 : 1;
    if (this.blinkT < 0) this.blinkT = 2 + Math.random() * 3;
    if (this.lids) for (const l of this.lids) l.rotation.x = l.userData.base + (bl < 1 ? l.userData.shut : 0);
    else for (const e of this.eyes) e.scale.y = bl;
    if (this.look || this.ikR || this.ikL) { this.root.updateMatrixWorld(true); this.postIK(); }
  }
  setAct(a) { if (this.act !== a) { this.act = a; this.t = 0; } }

  apply(tg, k) {
    const p = this.p;
    for (const key of KEYS) p[key] += (tg[key] - p[key]) * k;
    this.sync();
  }

  // 머리를 대상 쪽으로 + 팔 IK (손의 기준점 pt, 기본은 검지 끝을 목표 지점에)
  postIK() {
    const J = this.j, p = this.p;
    if (this.look) {
      const t = J.neck.worldToLocal(this.look.clone());
      p.hy = Math.atan2(t.x, t.z); p.hx = -Math.atan2(t.y - 0.1, Math.hypot(t.x, t.z)) * 0.8;
    }
    for (const side of ['r', 'l']) {
      const ik = side === 'r' ? this.ikR : this.ikL;
      if (!ik || ik.w < 0.001) continue;
      ik.corr ||= new THREE.Vector3();
      const t = J.spine.worldToLocal(ik.target.clone().add(ik.corr)).sub(J[side + 'Sh'].position);
      const L1 = 0.29, L2 = ik.pt ? 0.3 : 0.36;
      const d = Math.min(Math.max(t.length(), 0.15), L1 + L2 - 0.002);
      const inner = Math.acos(Math.min(1, Math.max(-1, (L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2))));
      const e = -(Math.PI - inner);
      const hy = -L1 - L2 * Math.cos(e), hz = -L2 * Math.sin(e);
      t.setLength(d);
      const b = Math.asin(Math.max(-1, Math.min(1, -t.x / hy)));
      const a = Math.atan2(t.z, t.y) - Math.atan2(hz, hy * Math.cos(b));
      const w = ik.w;
      p[side + 'sx'] += (a - p[side + 'sx']) * w; p[side + 'sz'] += (b - p[side + 'sz']) * w; p[side + 'ex'] += (e - p[side + 'ex']) * w;
      if (w > 0.98) { // 실제 손 위치가 목표에 오도록 조금씩 보정
        this.sync(); this.root.updateMatrixWorld(true);
        const tip = ik.pt ? J[side + 'Hand'].localToWorld(ik.pt.clone()) : this.hands[side].fingers[0][2].localToWorld(new THREE.Vector3(0, -0.02, 0));
        ik.corr.addScaledVector(ik.target.clone().sub(tip), 0.5).clampLength(0, 0.25);
      }
    }
    this.sync();
  }

  // 사실적인 얼굴: 고해상도 구를 깎아서(눈두덩·광대·코·입술·턱) 만들고 피부색·수염 자국을 정점 색으로 칠함
  buildRealHead(head, c) {
    const G = (x, y, z, cx, cy, cz, sx, sy = sx, sz = sx) => Math.exp(-((x - cx) ** 2 / (sx * sx) + (y - cy) ** 2 / (sy * sy) + (z - cz) ** 2 / (sz * sz)));
    const sm = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
    const shape = (x, y, z, off = 0) => {
      const low = sm(0, -1, y);
      let sx = 0.074 * (1 - 0.15 * low * low), sy = 0.112, sz = 0.097 * (z < 0 ? 1 - 0.32 * low : 1 - 0.05 * low);
      let d = off;
      if (!off) {
        const f = sm(0.55, 0.85, z);
        d += 0.006 * (G(x, y, z, 0.33, 0.3, 0.88, 0.22) + G(x, y, z, -0.33, 0.3, 0.88, 0.22));          // 눈썹뼈
        d -= 0.011 * (G(x, y, z, 0.36, 0.11, 0.9, 0.16) + G(x, y, z, -0.36, 0.11, 0.9, 0.16));          // 눈두덩
        d += 0.006 * (G(x, y, z, 0.6, -0.1, 0.75, 0.2) + G(x, y, z, -0.6, -0.1, 0.75, 0.2));            // 광대
        d -= 0.004 * (G(x, y, z, 0.82, 0.35, 0.35, 0.2) + G(x, y, z, -0.82, 0.35, 0.35, 0.2));         // 관자놀이
        d += 0.011 * G(x, y, z, 0, -0.8, 0.58, 0.22, 0.18, 0.3);                                       // 턱끝
        d += 0.007 * (G(x, y, z, 0.72, -0.62, 0.25, 0.22) + G(x, y, z, -0.72, -0.62, 0.25, 0.22));       // 턱선 모서리
        const nk = Math.min(1, Math.max(0, (0.28 - y) / 0.42));
        d += f * (0.003 + 0.021 * nk ** 1.6) * Math.exp(-x * x / (0.004 + 0.01 * nk)) * sm(-0.24, -0.13, y); // 콧대·코끝
        d += f * 0.006 * (G(x, y, z, 0.1, -0.17, 0.95, 0.06) + G(x, y, z, -0.1, -0.17, 0.95, 0.06));   // 콧방울
        d += f * 0.0045 * G(x, y, z, 0, -0.36, 0.94, 0.2, 0.06, 0.3);                                  // 윗입술
        d += f * 0.0055 * G(x, y, z, 0, -0.47, 0.92, 0.18, 0.06, 0.3);                                 // 아랫입술
        d -= f * 0.004 * G(x, y, z, 0, -0.41, 0.94, 0.2, 0.018, 0.3);                                  // 입술 사이
        d -= f * 0.0025 * G(x, y, z, 0, -0.27, 0.97, 0.03, 0.06, 0.2);                                 // 인중
      }
      const px = x * sx, py = y * sy, pz = z * sz, l = Math.hypot(px, py, pz);
      return [px + px / l * d, py + py / l * d, pz + pz / l * d];
    };
    const skinC = new THREE.Color(c.skin), lipC = new THREE.Color('#a8625c'), stubC = new THREE.Color('#5e4c46'), browC = new THREE.Color('#1e1612'), redC = new THREE.Color('#c87a68');
    const geo = new THREE.SphereGeometry(1, 96, 72), pos = geo.attributes.position, col = new Float32Array(pos.count * 3), tc = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      pos.setXYZ(i, ...shape(x, y, z));
      const fr = sm(0.5, 0.8, z);
      tc.copy(skinC);
      tc.lerp(redC, 0.25 * (G(x, y, z, 0.55, -0.15, 0.78, 0.22) + G(x, y, z, -0.55, -0.15, 0.78, 0.22) + G(x, y, z, 0, -0.05, 1, 0.12)));
      const lips = fr * (G(x, y, z, 0, -0.36, 0.94, 0.2, 0.05, 0.3) + G(x, y, z, 0, -0.47, 0.92, 0.17, 0.06, 0.3));
      const stub = sm(-0.12, -0.35, y) * sm(0.1, 0.5, z) * (1 - Math.min(1, lips * 1.6)) * (1 - G(x, y, z, 0, -0.2, 1, 0.2, 0.08, 0.3));
      tc.lerp(stubC, 0.42 * stub);
      tc.lerp(lipC, Math.min(1, lips * 1.3) * 0.75);
      const brow = fr * Math.max(0, 1 - Math.abs(y - 0.29) / 0.045) * sm(0.1, 0.18, Math.abs(x)) * (1 - sm(0.5, 0.62, Math.abs(x)));
      tc.lerp(browC, Math.min(1, brow * 1.4));
      tc.lerp(new THREE.Color('#8a6656'), 0.25 * (G(x, y, z, 0.36, 0.03, 0.9, 0.12, 0.05) + G(x, y, z, -0.36, 0.03, 0.9, 0.12, 0.05))); // 눈 밑 그늘
      tc.lerp(new THREE.Color('#5a3c32'), Math.min(0.55, 0.5 * (G(x, y, z, 0.38, 0.16, 0.88, 0.16, 0.09) + G(x, y, z, -0.38, 0.16, 0.88, 0.16, 0.09)))); // 눈두덩 그늘
      tc.lerp(new THREE.Color('#6a463a'), 0.4 * (G(x, y, z, 0.13, -0.2, 0.95, 0.05) + G(x, y, z, -0.13, -0.2, 0.95, 0.05))); // 콧구멍 그늘
      col.set([tc.r, tc.g, tc.b], i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals();
    const skin = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.52, sheen: 0.35, sheenColor: new THREE.Color('#ff8f78'), sheenRoughness: 0.5, clearcoat: 0.12, clearcoatRoughness: 0.6 });
    const H = new THREE.Group(); H.position.set(0, 0.1, 0.004); head.add(H);
    mesh(H, geo, skin);
    // 눈
    const eyeTex = (() => {
      const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128; const g = cv.getContext('2d');
      g.fillStyle = '#f4efe9'; g.fillRect(0, 0, 256, 128);
      const gr = g.createRadialGradient(64, 64, 2, 64, 64, 40); gr.addColorStop(0, '#000'); gr.addColorStop(0.28, '#000'); gr.addColorStop(0.32, '#3b2618'); gr.addColorStop(0.85, '#5a3a22'); gr.addColorStop(1, '#1a0f08');
      g.fillStyle = gr; g.beginPath(); g.ellipse(64, 64, 20, 40, 0, 0, 7); g.fill();
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
    })();
    const eyeM = new THREE.MeshPhysicalMaterial({ map: eyeTex, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.03 });
    const lidM = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(c.skin).multiplyScalar(0.92), roughness: 0.55, sheen: 0.3, sheenColor: new THREE.Color('#ff8f78') });
    this.eyes = []; this.lids = [];
    for (const s of [-1, 1]) {
      const e = new THREE.Group(); e.position.set(s * 0.03, 0.014, 0.0728); H.add(e);
      mesh(e, new THREE.SphereGeometry(0.0118, 24, 16), eyeM);
      this.eyes.push(e);
      const up = mesh(e, new THREE.SphereGeometry(0.0131, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.42), lidM); up.userData = { base: -0.12, shut: 0.85 };
      const lo = mesh(e, new THREE.SphereGeometry(0.0129, 24, 8, 0, Math.PI * 2, Math.PI * 0.68, Math.PI * 0.32), lidM); lo.userData = { base: 0, shut: 0 };
      this.lids.push(up);
      // 귀
      const ear = sph(H, skin, s * 0.075, -0.004, -0.008, 0.011, 0.03, 0.02); ear.rotation.y = s * 0.35;
    }
    for (const s of [-1, 1]) this.eyes[s > 0 ? 1 : 0].rotation.y = -s * 0.04;
    // 입 (말할 때 벌어짐)
    const m = new THREE.Group(); m.position.set(0, -0.045, 0.087); H.add(m);
    this.mouthIn = sph(m, plainMat('#3a1512', 0.9), 0, 0, -0.002, 0.016, 0.0015, 0.006); this.mouthK = 0.005;
    // 머리카락: 같은 머리 모양을 조금 키워 정수리~뒤통수만 덮음
    const hg = new THREE.SphereGeometry(1, 80, 40, 0, Math.PI * 2, 0, Math.PI * 0.5), hp = hg.attributes.position, q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.62), v = new THREE.Vector3();
    for (let i = 0; i < hp.count; i++) {
      v.set(hp.getX(i), hp.getY(i), hp.getZ(i)).applyQuaternion(q);
      hp.setXYZ(i, ...shape(v.x, v.y, v.z, 0.004 + 0.005 * Math.max(0, v.y)));
    }
    hg.computeVertexNormals();
    const strand = (() => {
      const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64; const g = cv.getContext('2d');
      g.fillStyle = 'rgb(128,128,255)'; g.fillRect(0, 0, 256, 64);
      for (let i = 0; i < 400; i++) { const x = Math.random() * 256; g.fillStyle = `rgba(${Math.random() < 0.5 ? 90 : 170},128,255,.5)`; g.fillRect(x, 0, 1 + Math.random(), 64); }
      const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
    })();
    mesh(H, hg, new THREE.MeshPhysicalMaterial({ color: c.hair, roughness: 0.5, normalMap: strand, sheen: 1, sheenColor: new THREE.Color('#6b5848'), sheenRoughness: 0.3 }));
  }

  sync() {
    const p = this.p, J = this.j;
    J.pelvis.position.y = p.y; J.pelvis.rotation.set(p.px, 0, p.pz);
    J.spine.rotation.set(p.sx, p.sy, 0);
    J.head.rotation.set(p.hx, p.hy, p.hz, 'YXZ');
    J.lSh.rotation.set(p.lsx, 0, p.lsz); J.lEl.rotation.x = p.lex;
    J.rSh.rotation.set(p.rsx, 0, p.rsz); J.rEl.rotation.x = p.rex;
    J.lHip.rotation.set(p.lhx, 0, p.lhz); J.lKn.rotation.x = p.lkx;
    J.rHip.rotation.set(p.rhx, 0, p.rhz); J.rKn.rotation.x = p.rkx;
    J.lHand.rotation.set(p.lwx, p.lwy, 0); J.rHand.rotation.set(p.rwx, p.rwy, 0);
    this.mouthIn.scale.y = 0.002 + p.mo * (this.mouthK || 0.013);
    for (const side of ['l', 'r']) {
      const H = this.hands[side], cu = side === 'l' ? p.lc : p.rc;
      H.fingers.forEach((segs, i) => {
        const k = side === 'r' && i === 0 ? cu * (1 - p.rpt) : cu;
        segs[0].rotation.set((i - 1.5) * 0.07 * (1 - k), 0, H.pn * k * 1.45);
        segs[1].rotation.z = H.pn * k * 1.75; segs[2].rotation.z = H.pn * k * 1.1;
      });
      H.thumb[0].rotation.set(-0.55 - cu * 0.25, 0, H.pn * (0.35 + cu * 0.55));
      H.thumb[1].rotation.z = H.pn * cu * 0.5; H.thumb[2].rotation.z = H.pn * cu * 0.7;
    }
  }

  // 1인칭: 머리·목은 카메라에 안 보이게(그림자는 남김)
  firstPerson() {
    for (const n of [this.j.head, this.j.neck]) n.traverse(o => { if (o.isMesh) o.layers.set(1); });
  }
}
