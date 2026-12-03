// 실사 3D 장면: 셸(겹겹이 쌓은 껍질) 방식 털로 그린 앉은 고양이(뒤에서 내려다본 모습) + 조각 모델 손·팔.
// 2D 배경 캔버스 위에 투명 WebGL 캔버스로 겹친다. 팔 모델: handvr/models (CC BY 4.0).
import * as THREE from 'three';
import { loadHandRigs, setSkinTone } from '../../handvr/js/hand-rig.js';

const MOBILE = matchMedia('(pointer: coarse)').matches;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const FOV = 30, EL = 47 * Math.PI / 180, UNIT = 0.5; // 2D 배경 1단위 = 0.5 m

// ── 품종 (Cat.BREEDS 순서와 같음) ──
const L = c => c.map(v => Math.pow(v / 255, 2.2));
const BREEDS = [
  { pat: 0, c0: [208, 122, 52], c1: [146, 66, 22], c2: [242, 204, 156], tip: [1.15, 1.1, 1.02], len: 0.012, dens: 640 },
  { pat: 0, c0: [134, 126, 114], c1: [38, 34, 30], c2: [222, 216, 206], tip: [1.25, 1.22, 1.18], len: 0.011, dens: 680 },
  { pat: 2, c0: [210, 126, 54], c1: [36, 30, 28], c2: [244, 240, 234], tip: [1.05, 1.05, 1.05], len: 0.012, dens: 640 },
  { pat: 3, c0: [24, 22, 24], c1: [16, 15, 16], c2: [242, 240, 236], tip: [1.7, 1.6, 1.55], len: 0.011, dens: 680 },
  { pat: 4, c0: [108, 118, 134], c1: [84, 92, 106], c2: [150, 160, 174], tip: [1.55, 1.55, 1.6], len: 0.01, dens: 760 },
  { pat: 5, c0: [234, 220, 196], c1: [74, 52, 40], c2: [244, 236, 220], tip: [1.04, 1.04, 1.04], len: 0.01, dens: 720 },
  { pat: 4, c0: [242, 238, 232], c1: [214, 206, 194], c2: [250, 248, 244], tip: [1.04, 1.04, 1.05], len: 0.024, dens: 380 },
  { pat: 4, c0: [22, 20, 22], c1: [16, 14, 16], c2: [40, 36, 36], tip: [1.8, 1.6, 1.5], len: 0.011, dens: 700 },
  { pat: 1, c0: [120, 118, 122], c1: [62, 60, 64], c2: [242, 240, 236], tip: [1.15, 1.15, 1.15], len: 0.012, dens: 640 },
];

// ── 렌더러 ──
const canvas = document.createElement('canvas'); canvas.id = 'gl';
document.getElementById('scene').after(canvas);
const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.08;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.setClearColor(0, 0);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 30);
scene.add(new THREE.HemisphereLight(0xfff2e2, 0x6e5040, 1.15));
const key = new THREE.DirectionalLight(0xfff0dc, 2.5); key.position.set(-0.85, 1.7, 1.05); key.castShadow = true;
key.shadow.mapSize.set(MOBILE ? 1024 : 2048, MOBILE ? 1024 : 2048); key.shadow.radius = 4; key.shadow.bias = -0.0004; key.shadow.normalBias = 0.003;
Object.assign(key.shadow.camera, { left: -0.6, right: 0.6, top: 0.6, bottom: -0.6, near: 0.5, far: 4.5 });
const fill = new THREE.DirectionalLight(0xdfe6ff, 0.45); fill.position.set(1.3, 0.8, 0.5);
const rim = new THREE.DirectionalLight(0xfff0dc, 1.2); rim.position.set(0.4, 0.9, -1.5);
scene.add(key, fill, rim);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.ShadowMaterial({ opacity: 0.42, color: 0x2a1406 }));
floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
const contact = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(20,10,4,0.7)'); g.addColorStop(0.55, 'rgba(20,10,4,0.35)'); g.addColorStop(1, 'rgba(20,10,4,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.34), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, toneMapped: false }));
  m.rotation.x = -Math.PI / 2; m.position.set(0, 0.0015, 0.005); m.scale.set(1, 1.15, 1); scene.add(m); return m;
})();

// ── 고양이 모양 (부호 거리 함수) ──
function ell(x, y, z, cx, cy, cz, rx, ry, rz) {
  const a = (x - cx) / rx, b = (y - cy) / ry, c = (z - cz) / rz, k0 = Math.sqrt(a * a + b * b + c * c), k1 = Math.sqrt(a * a / (rx * rx) + b * b / (ry * ry) + c * c / (rz * rz));
  return k1 > 1e-9 ? k0 * (k0 - 1) / k1 : -Math.min(rx, ry, rz);
}
function cap(x, y, z, ax, ay, az, bx, by, bz, ra, rb) {
  const px = x - ax, py = y - ay, pz = z - az, ex = bx - ax, ey = by - ay, ez = bz - az;
  const h = clamp((px * ex + py * ey + pz * ez) / (ex * ex + ey * ey + ez * ez), 0, 1);
  return Math.hypot(px - ex * h, py - ey * h, pz - ez * h) - lerp(ra, rb, h);
}
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const EAR = (() => {
  const b = V(0.033, 0.348, -0.082), t = V(0.054, 0.4, -0.09), u = t.clone().sub(b).normalize();
  const f0 = V(0.45, 0.1, -1).normalize(), f = f0.sub(u.clone().multiplyScalar(f0.dot(u))).normalize();
  return { b, t, u, f, s: V().crossVectors(u, f), len: b.distanceTo(t) };
})();
function earSD(x, y, z) { // x 는 |x| (좌우 대칭)
  const e = EAR, px = x - e.b.x, py = y - e.b.y, pz = z - e.b.z;
  const lu = px * e.u.x + py * e.u.y + pz * e.u.z, ls = px * e.s.x + py * e.s.y + pz * e.s.z, lf = (px * e.f.x + py * e.f.y + pz * e.f.z) / 0.34;
  const h = clamp(lu / e.len, 0, 1);
  return (Math.hypot(ls, lf, lu - h * e.len) - lerp(0.023, 0.0035, h)) * 0.34;
}
const PART = { b: 0, h: 0, e: 0 }, HSC = 1.12, HC_Y = 0.309;
const headW = p => V(p.x * HSC, HC_Y + (p.y - 0.318) * HSC, -0.085 + (p.z + 0.085) * HSC);
function catSD(x, y, z) {
  const ax = Math.abs(x);
  let b = smin(ell(x, y, z, 0, 0.085, 0.03, 0.094, 0.086, 0.1), ell(x, y, z, 0, 0.16, -0.01, 0.084, 0.106, 0.086), 0.045);
  b = smin(b, ell(x, y, z, 0, 0.224, -0.038, 0.065, 0.07, 0.068), 0.04);
  b = smin(b, ell(ax, y, z, 0.068, 0.068, -0.004, 0.05, 0.066, 0.09), 0.035);
  b = smin(b, ell(ax, y, z, 0.031, 0.244, -0.034, 0.034, 0.04, 0.04), 0.03);
  b = smin(b, cap(x, y, z, 0, 0.25, -0.05, 0, 0.296, -0.072, 0.045, 0.04), 0.03);
  b = smin(b, cap(ax, y, z, 0.031, 0.2, -0.08, 0.029, 0.018, -0.098, 0.021, 0.016), 0.02);
  b = smin(b, ell(ax, y, z, 0.029, 0.013, -0.113, 0.019, 0.013, 0.025), 0.015);
  b = smin(b, ell(ax, y, z, 0.068, 0.012, -0.064, 0.021, 0.012, 0.042), 0.02);
  const qx = x / HSC, qa = ax / HSC, qy = 0.318 + (y - HC_Y) / HSC, qz = -0.085 + (z + 0.085) / HSC;
  let h = smin(ell(qx, qy, qz, 0, 0.318, -0.085, 0.056, 0.049, 0.054), ell(qa, qy, qz, 0.03, 0.3, -0.104, 0.034, 0.03, 0.034), 0.02);
  h = smin(h, ell(qx, qy, qz, 0, 0.297, -0.135, 0.022, 0.018, 0.018), 0.015) * HSC;
  const e = earSD(qa, qy, qz) * HSC;
  PART.b = b; PART.h = h; PART.e = e;
  return Math.max(smin(b, smin(h, e, 0.012), 0.025), -y);
}

// 표면 망(surface nets)으로 매끈한 메쉬 만들기
function surfaceNets(fn, b0, b1, h) {
  const nx = Math.ceil((b1[0] - b0[0]) / h) + 1, ny = Math.ceil((b1[1] - b0[1]) / h) + 1, nz = Math.ceil((b1[2] - b0[2]) / h) + 1;
  const F = new Float32Array(nx * ny * nz); let o = 0;
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, o++) F[o] = fn(b0[0] + i * h, b0[1] + j * h, b0[2] + k * h);
  const id = (i, j, k) => i + nx * (j + ny * k), cnx = nx - 1, cny = ny - 1, cid = (i, j, k) => i + cnx * (j + cny * k);
  const cell = new Int32Array(cnx * cny * (nz - 1)).fill(-1), pos = [], cv = new Float32Array(8);
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < cny; j++) for (let i = 0; i < cnx; i++) {
    let m = 0;
    for (let c = 0; c < 8; c++) { const v = F[id(i + (c & 1), j + ((c >> 1) & 1), k + ((c >> 2) & 1))]; cv[c] = v; if (v < 0) m |= 1 << c; }
    if (m === 0 || m === 255) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [a, b] of E) {
      if (((m >> a) & 1) === ((m >> b) & 1)) continue;
      const t = cv[a] / (cv[a] - cv[b]);
      sx += (a & 1) + ((b & 1) - (a & 1)) * t; sy += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; sz += ((a >> 2) & 1) + (((b >> 2) & 1) - ((a >> 2) & 1)) * t; n++;
    }
    cell[cid(i, j, k)] = pos.length / 3;
    pos.push(b0[0] + (i + sx / n) * h, b0[1] + (j + sy / n) * h, b0[2] + (k + sz / n) * h);
  }
  const ind = [], quad = (a, b, c, d, flip) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) ind.push(a, c, b, a, d, c); else ind.push(a, b, c, a, c, d);
  };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const v0 = F[id(i, j, k)] < 0;
    if (v0 !== (F[id(i + 1, j, k)] < 0)) quad(cell[cid(i, j - 1, k - 1)], cell[cid(i, j, k - 1)], cell[cid(i, j, k)], cell[cid(i, j - 1, k)], !v0);
    if (v0 !== (F[id(i, j + 1, k)] < 0)) quad(cell[cid(i - 1, j, k - 1)], cell[cid(i - 1, j, k)], cell[cid(i, j, k)], cell[cid(i, j, k - 1)], !v0);
    if (v0 !== (F[id(i, j, k + 1)] < 0)) quad(cell[cid(i - 1, j - 1, k)], cell[cid(i, j - 1, k)], cell[cid(i, j, k)], cell[cid(i - 1, j, k)], !v0);
  }
  return { pos: new Float32Array(pos), ind };
}
function grad(fn, x, y, z, e = 0.0015) {
  const g = V(fn(x + e, y, z) - fn(x - e, y, z), fn(x, y + e, z) - fn(x, y - e, z), fn(x, y, z + e) - fn(x, y, z - e));
  return g.lengthSq() > 0 ? g.normalize() : V(0, 1, 0);
}

function buildBody(hq) {
  const { pos, ind } = surfaceNets(catSD, [-0.135, -0.004, -0.17], [0.135, 0.425, 0.15], hq ? 0.0042 : 0.0058);
  const n = pos.length / 3, nor = new Float32Array(n * 3), aW = new Float32Array(n * 4), aFur = new Float32Array(n), aT = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
    for (let it = 0; it < 2; it++) { const d = catSD(x, y, z), g = grad(catSD, x, y, z); x -= g.x * d; y -= g.y * d; z -= g.z * d; }
    const g = grad(catSD, x, y, z); catSD(x, y, z);
    pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z; nor[i * 3] = g.x; nor[i * 3 + 1] = g.y; nor[i * 3 + 2] = g.z;
    const he = Math.min(PART.h, PART.e), wH = sstep(0.012, -0.012, he - PART.b), wE = sstep(0.006, -0.004, PART.e - PART.h) * wH;
    aW[i * 4] = wH; aW[i * 4 + 1] = x < 0 ? wE : 0; aW[i * 4 + 2] = x > 0 ? wE : 0; aW[i * 4 + 3] = (1 - wH) * sstep(0.04, 0.1, y) * sstep(0.27, 0.2, y);
    aFur[i] = lerp(1, 0.6, wH) * lerp(1, 0.32, wE) * lerp(0.5, 1, sstep(0, 0.05, y)) * (1 + 0.3 * sstep(-0.06, -0.11, z) * (1 - wH));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('aRest', new THREE.BufferAttribute(pos.slice(), 3)); g.setAttribute('aW', new THREE.BufferAttribute(aW, 4));
  g.setAttribute('aFur', new THREE.BufferAttribute(aFur, 1)); g.setAttribute('aT', new THREE.BufferAttribute(aT, 1));
  g.setIndex(n > 65535 ? new THREE.Uint32BufferAttribute(ind, 1) : new THREE.Uint16BufferAttribute(ind, 1));
  g.computeBoundingSphere(); g.boundingSphere.radius += 0.05;
  return g;
}

// ── 꼬리 (매 프레임 CPU 에서 휘어 그림) ──
const TS = 40, TR = 12, TL = 0.27;
const tail = { pts: [], rad: [], geo: null };
function buildTailGeo() {
  const n = (TS + 1) * TR, g = new THREE.BufferGeometry(), rest = new Float32Array(n * 3), aT = new Float32Array(n), ind = [];
  for (let s = 0; s <= TS; s++) for (let r = 0; r < TR; r++) {
    const i = s * TR + r, a = r / TR * Math.PI * 2;
    rest[i * 3] = 3 + Math.cos(a) * 0.016; rest[i * 3 + 1] = Math.sin(a) * 0.016; rest[i * 3 + 2] = s / TS * TL; aT[i] = Math.max(0.002, s / TS);
    if (s < TS) { const a0 = i, a1 = s * TR + (r + 1) % TR, b0 = a0 + TR, b1 = a1 + TR; ind.push(a0, b0, a1, a1, b0, b1); }
  }
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('aRest', new THREE.BufferAttribute(rest, 3)); g.setAttribute('aT', new THREE.BufferAttribute(aT, 1));
  g.setAttribute('aW', new THREE.BufferAttribute(new Float32Array(n * 4), 4)); g.setAttribute('aFur', new THREE.BufferAttribute(new Float32Array(n).fill(1.15), 1));
  g.setIndex(ind); g.boundingSphere = new THREE.Sphere(V(0, 0.05, 0.1), 0.45);
  return g;
}
function updateTail(sweep, tipLift, wave, t) {
  const P = tail.pts, R = tail.rad, ds = TL / TS;
  let x = 0, y = 0.05, z = 0.095, yaw = 0, pitch = -0.6;
  for (let s = 0; s <= TS; s++) {
    const u = s / TS;
    P[s] = V(x, y, z);
    const r = lerp(0.0175, 0.0115, u) * (u > 0.93 ? Math.sqrt(Math.max(0.05, 1 - ((u - 0.93) / 0.07) ** 2)) : 1);
    R[s] = r;
    yaw += (sweep * sstep(0.08, 0.9, u) * 3.4 + Math.sin(t * 1.6 - u * 5) * wave * u) * ds / TL;
    pitch = u < 0.18 ? lerp(-0.6, 0, u / 0.18) : tipLift * sstep(0.62, 1, u);
    x += Math.sin(yaw) * Math.cos(pitch) * ds; z += Math.cos(yaw) * Math.cos(pitch) * ds; y += Math.sin(pitch) * ds;
    y = Math.max(y, lerp(0.0175, 0.0115, u) + 0.001);
  }
  const pa = tail.geo.attributes.position.array, na = tail.geo.attributes.normal.array, up = V(0, 1, 0), T = V(), N = V(), B = V();
  for (let s = 0; s <= TS; s++) {
    T.subVectors(P[Math.min(TS, s + 1)], P[Math.max(0, s - 1)]).normalize();
    N.copy(up).addScaledVector(T, -T.dot(up)).normalize(); B.crossVectors(T, N);
    for (let r = 0; r < TR; r++) {
      const a = r / TR * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a), i = (s * TR + r) * 3;
      const nx = N.x * sn + B.x * c, ny = N.y * sn + B.y * c, nz = N.z * sn + B.z * c;
      pa[i] = P[s].x + nx * R[s]; pa[i + 1] = P[s].y + ny * R[s]; pa[i + 2] = P[s].z + nz * R[s];
      na[i] = nx; na[i + 1] = ny; na[i + 2] = nz;
    }
  }
  tail.geo.attributes.position.needsUpdate = true; tail.geo.attributes.normal.needsUpdate = true;
}
function tailSD(x, y, z) {
  const P = tail.pts; let d = 1;
  for (let s = 0; s < TS; s += 2) { const a = P[s], b = P[Math.min(TS, s + 2)]; d = Math.min(d, cap(x, y, z, a.x, a.y, a.z, b.x, b.y, b.z, tail.rad[s], tail.rad[Math.min(TS, s + 2)])); }
  return d;
}

// ── 털 재질 ──
const Uf = {
  uHeadM: { value: new THREE.Matrix3() }, uNeck: { value: V(0, 0.262, -0.055) },
  uEarML: { value: new THREE.Matrix3() }, uEarMR: { value: new THREE.Matrix3() },
  uEarBL: { value: headW(V(-EAR.b.x, EAR.b.y, EAR.b.z)) }, uEarBR: { value: headW(EAR.b) },
  uBreath: { value: 0 }, uFurLen: { value: 0.012 }, uPress: { value: 0 }, uHandR: { value: 0.05 },
  uHand: { value: V(0, -1, 0) }, uHandV: { value: V() }, uComb: { value: V(0, -1, 0.45) },
  uC0: { value: V() }, uC1: { value: V() }, uC2: { value: V() }, uTip: { value: V(1, 1, 1) }, uPat: { value: 0 }, uDens: { value: 640 },
};
const GLSL_COMMON = `
uniform vec3 uC0, uC1, uC2, uTip; uniform float uPat, uDens;
varying vec3 vBase, vComb, vViewComb; varying float vH, vT, vFur; varying vec4 vW;
float ss(float a, float b, float x) { float t = clamp((x - a) / (b - a), 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
float h13(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
vec3 h33(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float vn(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h13(i), h13(i + vec3(1, 0, 0)), f.x), mix(h13(i + vec3(0, 1, 0)), h13(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(h13(i + vec3(0, 0, 1)), h13(i + vec3(1, 0, 1)), f.x), mix(h13(i + vec3(0, 1, 1)), h13(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
float fbm(vec3 p) { return 0.55 * vn(p) + 0.3 * vn(p * 2.03 + 7.1) + 0.15 * vn(p * 4.01 + 3.7); }
vec3 coat(vec3 p) {
  float tl = step(0.001, vT), hd = vW.x * (1.0 - tl), ear = max(vW.y, vW.z);
  float n1 = fbm(p * 9.0 + 2.0), n2 = fbm(p * 30.0);
  vec3 c = uC0;
  float paws = (1.0 - ss(0.012, 0.045, p.y)) * (1.0 - tl);
  float chest = ss(-0.07, -0.115, p.z) * (1.0 - ss(0.2, 0.26, p.y)) * (1.0 - hd) * (1.0 - tl);
  float muzzle = ss(-0.112, -0.14, p.z) * hd;
  if (uPat < 0.5) { // tabby
    float w = sin(p.y * 128.0 + abs(p.x) * 46.0 + n1 * 6.0 + fbm(p * 22.0) * 2.0);
    float st = ss(0.15, 0.85, w) * (1.0 - hd) * (1.0 - tl) * ss(0.02, 0.06, p.y);
    float hs = ss(0.4, 0.95, sin(abs(p.x) * 170.0 + n1 * 2.0)) * hd * ss(0.3, 0.345, p.y) * (1.0 - muzzle);
    float dors = exp(-pow(p.x / 0.016, 2.0)) * ss(0.07, 0.13, p.y) * (1.0 - hd) * (1.0 - tl) * 0.35;
    float ring = ss(0.1, 0.75, sin(vT * 46.0 + 1.0)) * tl + ss(0.86, 0.9, vT);
    float dk = max(max(st * 0.9, hs * 0.8), max(dors, ring * 0.9));
    c = mix(uC0, uC1, dk * (0.35 + 0.3 * n2));
    c = mix(c, uC2, clamp(paws + chest + muzzle * 0.8, 0.0, 1.0) * 0.85);
  } else if (uPat < 1.5) { // gray-white bicolor
    float pch = ss(0.42, 0.5, fbm(p * 4.5 + vec3(3.0, 1.0, 0.0)) + 0.18 * ss(0.0, 0.08, -p.x) * ss(0.05, 0.17, p.y) - 0.25 * ss(0.17, 0.24, p.y));
    float gray = max(max(hd * (1.0 - muzzle) * (1.0 - ss(0.27, 0.25, p.y)), ear), max(pch * (1.0 - chest), tl * ss(0.04, 0.12, vT)));
    float ring = ss(0.2, 0.8, sin(vT * 44.0)) * tl * ss(0.15, 0.3, vT);
    c = mix(uC2, mix(uC0, uC1, ring * 0.8), gray);
  } else if (uPat < 2.5) { // calico
    float o = ss(0.5, 0.56, fbm(p * 6.0 + 11.0)), b = ss(0.52, 0.58, fbm(p * 5.0 + 23.0));
    c = mix(uC2, uC0, o * (1.0 - paws) * (1.0 - chest));
    c = mix(c, uC1, b * (1.0 - paws) * (1.0 - chest) * (1.0 - muzzle) * (1.0 - hd * 0.7));
    c = mix(c, uC0, max(ear, tl * ss(0.3, 0.5, vT)));
  } else if (uPat < 3.5) { // tuxedo
    c = mix(uC0, uC2, clamp(paws + chest + muzzle, 0.0, 1.0));
  } else if (uPat < 4.5) { // solid
    c = mix(uC0, uC1, n1);
  } else { // colorpoint
    float pt = max(max(ear, muzzle * 1.2), max(paws, tl * ss(0.0, 0.5, vT)));
    pt = max(pt, hd * 0.25);
    c = mix(mix(uC0, uC2, n1 * 0.5), uC1, clamp(pt, 0.0, 1.0));
  }
  return c * (0.9 + 0.2 * n2);
}`;
function furMaterial(skin) {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff });
  if (!skin) m.alphaToCoverage = true;
  m.defines = skin ? { SKIN: '' } : {};
  m.customProgramCacheKey = () => (skin ? 'furskin' : 'furshell');
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, Uf);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      attribute vec3 aRest; attribute vec4 aW; attribute float aFur, aT;
      #ifdef SKIN
      const float aLayer = 0.0;
      #else
      attribute float aLayer;
      #endif
      uniform mat3 uHeadM, uEarML, uEarMR; uniform vec3 uNeck, uEarBL, uEarBR, uHand, uHandV, uComb;
      uniform float uBreath, uFurLen, uPress, uHandR;
      varying vec3 vBase, vComb, vViewComb; varying float vH, vT, vFur; varying vec4 vW;`)
      .replace('#include <beginnormal_vertex>', `
      vec3 dP = position, dN = normal;
      vBase = aRest; vW = aW; vT = aT; vFur = aFur; vH = aLayer;
      dP.x *= 1.0 + uBreath * 0.022 * aW.w; dP.z = -0.01 + (dP.z + 0.01) * (1.0 + uBreath * 0.016 * aW.w);
      vec3 q = uEarML * (dP - uEarBL) + uEarBL; dP = mix(dP, q, aW.y); dN = normalize(mix(dN, uEarML * dN, aW.y));
      q = uEarMR * (dP - uEarBR) + uEarBR; dP = mix(dP, q, aW.z); dN = normalize(mix(dN, uEarMR * dN, aW.z));
      q = uHeadM * (dP - uNeck) + uNeck; dP = mix(dP, q, aW.x); dN = normalize(mix(dN, uHeadM * dN, aW.x));
      vec3 dh = dP - uHand; float fall = exp(-dot(dh, dh) / (uHandR * uHandR)) * uPress;
      dP -= dN * fall * 0.005;
      float fl = uFurLen * aFur * (1.0 - 0.72 * fall);
      vec3 comb = uComb - dN * dot(uComb, dN), hv = (uHandV - dN * dot(uHandV, dN)) * fall;
      dP += dN * (aLayer * fl) + (comb * 0.62 + hv * 1.5) * (aLayer * aLayer * fl);
      vComb = normalize(comb * 0.62 + hv * 1.5 + dN * 1e-3); vViewComb = normalMatrix * vComb;
      vec3 objectNormal = dN;`)
      .replace('#include <begin_vertex>', 'vec3 transformed = dP;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + GLSL_COMMON)
      .replace('#include <color_fragment>', `
      vec3 cq = vBase * uDens / max(vFur, 0.6), ci = floor(cq), cf = fract(cq);
      float sh = h13(ci + 7.13), sl = 0.42 + 0.36 * sh; float guard = 0.0;
      #ifndef SKIN
      vec3 cq2 = vBase * uDens * 1.37 / max(vFur, 0.6) + 0.5, ci2 = floor(cq2), cf2 = fract(cq2);
      float sh2 = h13(ci2 + 3.7), sl2 = 0.38 + 0.36 * sh2;
      float d1 = length(cf - (0.25 + 0.5 * h33(ci))) / max(1e-3, 1.0 - vH / sl);
      float d2 = length(cf2 - (0.25 + 0.5 * h33(ci2 + 9.0))) / max(1e-3, 1.0 - vH / sl2);
      float r1 = vH < sl ? d1 : 9.0, r2 = vH < sl2 ? d2 : 9.0;
      vec3 cq3 = vBase * uDens * 0.62 / max(vFur, 0.6) + 0.27, ci3 = floor(cq3), cf3 = fract(cq3);
      float sh3 = h13(ci3 + 5.3), sl3 = 0.78 + 0.22 * h13(ci3 + 1.1);
      float d3 = length(cf3 - (0.3 + 0.4 * h33(ci3 + 4.0))) / max(1e-3, 1.0 - vH / sl3) * 1.75;
      float r3 = (vH < sl3 && sh3 < 0.42) ? d3 : 9.0;
      float dd = min(min(r1, r2), r3); float aa = fwidth(dd) + 1e-3; if (r3 <= min(r1, r2)) { guard = 1.0; sh = sh3; }
      float cov = 1.0 - smoothstep(0.42 - aa, 0.42 + aa, dd);
      if (cov < 0.02) discard;
      diffuseColor.a = cov; if (r2 < r1) sh = sh2;
      #endif
      vec3 col = coat(vBase) * (0.82 + 0.36 * sh);
      vec3 Tt = normalize(vComb + 1e-4), sp = vBase * 950.0, qq = sp - Tt * dot(sp, Tt) * 0.94;
      col *= 0.84 + 0.32 * vn(qq * 0.55);
      float tlA = step(0.001, vT);
      col *= mix(0.5, 1.0, ss(0.0, 0.07, vBase.y) * (1.0 - tlA) + tlA);
      col *= 1.0 - 0.22 * (1.0 - abs(vW.x * 2.0 - 1.0)) * (1.0 - tlA);
      #ifdef SKIN
      col *= 0.3;
      #else
      col *= mix(0.32, 1.0, ss(0.0, 0.85, vH));
      col = mix(col, col * uTip, ss(0.45, 0.8, vH / max(0.5, guard * 0.9 + 0.75)) * (0.6 + 0.4 * guard));
      #endif
      diffuseColor.rgb = col;`)
      .replace('#include <opaque_fragment>', `
      float rimF = 1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0);
      outgoingLight += diffuseColor.rgb * pow(rimF, 3.0) * (0.2 + 0.7 * vH) * 0.9;
      #if NUM_DIR_LIGHTS > 0
      vec3 Hh = normalize(directionalLights[0].direction + normalize(vViewPosition));
      vec3 Tv = normalize(vViewComb);
      float t1 = dot(normalize(Tv + normal * 0.12), Hh), t2 = dot(normalize(Tv - normal * 0.18), Hh);
      float kk1 = pow(sqrt(max(0.0, 1.0 - t1 * t1)), 90.0), kk2 = pow(sqrt(max(0.0, 1.0 - t2 * t2)), 22.0);
      float ndl = clamp(dot(normal, directionalLights[0].direction) * 0.5 + 0.5, 0.0, 1.0);
      outgoingLight += directionalLights[0].color * ndl * (kk1 * 0.07 + kk2 * 0.09 * diffuseColor.rgb) * (0.25 + vH);
      #endif
      outgoingLight += vec3(0.9, 0.32, 0.24) * max(vW.y, vW.z) * pow(rimF, 1.6) * 0.3;
      #include <opaque_fragment>`);
  };
  return m;
}

// ── 고양이 메쉬 ──
let SHELLS = MOBILE ? 18 : 30;
const catGroup = new THREE.Group(); scene.add(catGroup);
const skinMat = furMaterial(true), shellMat = furMaterial(false);
let bodySkin = null, bodyShell = null, tailSkin = null, tailShell = null, builtHQ = null;
function shellGeo(base) {
  const g = new THREE.InstancedBufferGeometry();
  for (const k in base.attributes) g.setAttribute(k, base.attributes[k]);
  g.setIndex(base.index); g.boundingSphere = base.boundingSphere;
  const ly = new Float32Array(SHELLS); for (let i = 0; i < SHELLS; i++) ly[i] = (i + 1) / SHELLS;
  g.setAttribute('aLayer', new THREE.InstancedBufferAttribute(ly, 1)); g.instanceCount = SHELLS;
  return g;
}
function buildCat(hq) {
  if (builtHQ === hq) return; builtHQ = hq; SHELLS = hq ? (MOBILE ? 24 : 40) : (MOBILE ? 14 : 22);
  catGroup.clear();
  const bg = buildBody(hq);
  if (!tail.geo) tail.geo = buildTailGeo();
  bodySkin = new THREE.Mesh(bg, skinMat); bodySkin.castShadow = bodySkin.receiveShadow = true;
  bodyShell = new THREE.Mesh(shellGeo(bg), shellMat); bodyShell.receiveShadow = true;
  tailSkin = new THREE.Mesh(tail.geo, skinMat); tailSkin.castShadow = tailSkin.receiveShadow = true;
  tailShell = new THREE.Mesh(shellGeo(tail.geo), shellMat); tailShell.receiveShadow = true;
  bodyShell.renderOrder = tailShell.renderOrder = 1;
  catGroup.add(bodySkin, bodyShell, tailSkin, tailShell, whiskers);
}
const whiskers = (() => {
  const pts = [];
  for (const sd of [-1, 1]) for (let k = 0; k < 6; k++) {
    const a = headW(V(sd * 0.019, 0.299 - k * 0.0028, -0.128 + k * 0.001)), len = 0.07 + 0.012 * Math.sin(k * 2.3), dir = V(sd, -0.05 - k * 0.06, 0.42 - k * 0.05).normalize();
    let prev = a;
    for (let j = 1; j <= 8; j++) { const u = j / 8, p = a.clone().addScaledVector(dir, len * u); p.y -= 0.014 * u * u; pts.push(prev, p); prev = p; }
  }
  const g = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xf6f2ea, transparent: true, opacity: 0.8 }));
  g.matrixAutoUpdate = false; return g;
})();
let breed = -1;
function applyBreed(i) {
  const b = BREEDS[i] || BREEDS[0]; breed = i;
  Uf.uC0.value.fromArray(L(b.c0)); Uf.uC1.value.fromArray(L(b.c1)); Uf.uC2.value.fromArray(L(b.c2)); Uf.uTip.value.fromArray(b.tip);
  Uf.uPat.value = b.pat; Uf.uFurLen.value = b.len * 1.3; Uf.uDens.value = b.dens;
}

// ── 동작 ──
const A = { yaw: 0, pitch: 0, roll: 0, earL: 0, earR: 0, flat: 0, twL: 0, twR: 0, nextTw: 2, sweep: -0.9, tip: 0.25, wave: 0.25, squash: 0, swap: 1, swapTo: -1, breath: 0, t: 0 };
const _m4 = new THREE.Matrix4(), _m4b = new THREE.Matrix4();
function earMatrix(out, side, swivel, flat) {
  const u = V(EAR.u.x * side, EAR.u.y, EAR.u.z);
  _m4.makeRotationAxis(u, swivel * side);
  _m4b.makeRotationAxis(V(0, 0, 1), -flat * 0.9 * side); _m4.premultiply(_m4b);
  _m4b.makeRotationAxis(V(1, 0, 0), -flat * 0.35); _m4.premultiply(_m4b);
  out.setFromMatrix4(_m4);
}
function animate(dt, c) {
  A.t += dt; const t = A.t;
  const content = c.content || 0, mood = c.mood || 0, sleep = c.sleep || 0, pinch = c.pinch ? 1 : 0, grab = c.grab ? 1 : 0;
  // 머리: 평소엔 두리번, 쓰다듬으면 고개를 살짝 들고 손 쪽으로
  let yawT = Math.sin(t * 0.21) * 0.32 + Math.sin(t * 0.53 + 1) * 0.12, pitchT = Math.sin(t * 0.17) * 0.06;
  if (c.touch) { yawT = yawT * 0.3 + clamp((c.hx || 0) * 3, -0.35, 0.35) * 0.5; pitchT = -0.12 * content; }
  pitchT += sleep * 0.38 - content * 0.06; yawT *= 1 - sleep * 0.8;
  const kk = 1 - Math.exp(-dt * (grab ? 10 : 2.2));
  A.yaw += (yawT - A.yaw) * kk; A.pitch += (pitchT - A.pitch) * kk; A.roll += ((c.touch ? 0.08 * content : 0) - A.roll) * kk;
  A.squash += (pinch * 0.12 - A.squash) * (1 - Math.exp(-dt * 12));
  const hq = new THREE.Quaternion().setFromEuler(new THREE.Euler(A.pitch, A.yaw, A.roll, 'YXZ'));
  _m4.makeRotationFromQuaternion(hq).scale(V(1 + A.squash * 0.5, 1 - A.squash, 1 + A.squash * 0.3));
  Uf.uHeadM.value.setFromMatrix4(_m4);
  { const n = Uf.uNeck.value; whiskers.matrix.makeTranslation(n.x, n.y, n.z).multiply(_m4).multiply(_m4b.makeTranslation(-n.x, -n.y, -n.z)); }
  // 귀: 가끔 쫑긋, 편안하면 살짝 옆으로, 꼬집으면 납작
  A.nextTw -= dt;
  if (A.nextTw < 0) { A.nextTw = 2 + Math.random() * 5; if (Math.random() < 0.5) A.twL = 1; else A.twR = 1; }
  A.twL = Math.max(0, A.twL - dt * 4); A.twR = Math.max(0, A.twR - dt * 4);
  const flatT = Math.max(grab * 0.9, content * 0.25 + sleep * 0.3);
  A.flat += (flatT - A.flat) * (1 - Math.exp(-dt * 6));
  const tw = x => Math.sin(Math.min(1, x) * Math.PI);
  earMatrix(Uf.uEarML.value, -1, 0.15 + tw(A.twL) * 0.7, A.flat);
  earMatrix(Uf.uEarMR.value, 1, 0.15 + tw(A.twR) * 0.7, A.flat);
  // 숨
  A.breath = Math.sin(t * Math.PI * 2 * (sleep > 0.5 ? 0.28 : 0.42));
  Uf.uBreath.value = A.breath * (1 + content * 0.3);
  // 꼬리: 느리게 바닥을 쓸고, 기분 좋으면 끝을 살짝 말아 올림, 꼬집으면 탁탁
  const sweepT = -0.95 + Math.sin(t * 0.37) * 0.22 + Math.sin(t * 0.9) * 0.06 + pinch * Math.sin(t * 7) * 0.35;
  A.sweep += (sweepT - A.sweep) * (1 - Math.exp(-dt * 3));
  A.tip += ((0.25 + 0.3 * Math.max(0, Math.sin(t * 0.6)) * (0.4 + mood) + grab * 0.5) - A.tip) * (1 - Math.exp(-dt * 2.5));
  A.wave = 0.25 + grab * 0.8 + (1 - sleep) * 0.15;
  updateTail(A.sweep, A.tip, A.wave, t);
}

// ── 손·팔 ──
const FN = ['thumb', 'index-finger', 'middle-finger', 'ring-finger', 'pinky-finger'];
const CHAIN = FN.map((n, f) => (f === 0 ? ['thumb-metacarpal', 'thumb-phalanx-proximal', 'thumb-phalanx-distal', 'thumb-tip']
  : [`${n}-phalanx-proximal`, `${n}-phalanx-intermediate`, `${n}-phalanx-distal`, `${n}-tip`]));
let rig = null, bindJ = null;
const arm = { toS: V() }, H = { P: V(0, 0.2, 0.1), N: V(0, 1, 0), F: V(0, 0, -1), ok: false, lastP: V(), vel: V() };
loadHandRigs().then(r => {
  rig = r.R; setSkinTone('light');
  if (rig.mesh.material.map) rig.mesh.material.map.anisotropy = 8;
  rig.mesh.castShadow = true; scene.add(rig.group);
  const P = rig.bindP; bindJ = [P.wrist.clone()]; CHAIN.forEach(ch => ch.forEach(n => bindJ.push(P[n].clone())));
  api.handReady = true;
}).catch(e => console.warn('3D 손 로드 실패 → 2D 손 사용', e));

// 화면 좌표 → 광선 → 고양이 표면 (거리 함수 레이마칭)
const ray = new THREE.Raycaster(), _ndc = new THREE.Vector2();
let vw = 1, vh = 1;
function screenRay(x, y) { _ndc.set(x / vw * 2 - 1, -(y / vh * 2 - 1)); ray.setFromCamera(_ndc, camera); return ray.ray; }
const sceneSD = (x, y, z) => Math.min(catSD(x, y, z), tailSD(x, y, z));
function march(x, y) {
  const r = screenRay(x, y), o = r.origin, d = r.direction, fur = Uf.uFurLen.value * 0.55;
  let t = Math.max(0, o.distanceTo(V(0, 0.2, 0)) - 0.5);
  for (let i = 0; i < 90; i++) {
    const px = o.x + d.x * t, py = o.y + d.y * t, pz = o.z + d.z * t;
    if (py < 0) break;
    const s = sceneSD(px, py, pz) - fur;
    if (s < 0.0007) return V(px, py, pz);
    t += Math.max(0.0008, s * 0.9); if (t > 40) break;
  }
  return null;
}
function classify(p) {
  const td = tailSD(p.x, p.y, p.z); catSD(p.x, p.y, p.z);
  if (td < Math.min(PART.b, PART.h, PART.e) - 0.002) return 'tail';
  if (Math.min(PART.h, PART.e) < PART.b - 0.004) return 'head';
  return p.y > 0.05 ? 'back' : 'side';
}
function hit(x, y) {
  if (!bodySkin) return null;
  const p = march(x, y); if (!p) return null;
  const n = grad(sceneSD, p.x, p.y, p.z);
  return { r: classify(p), p, n };
}

function placeHand(o, dt) {
  const h = o.hand, k = 1 - Math.exp(-dt * 14);
  // 목표 접촉점과 표면 법선
  let P, N; const hh = hit(h.x, h.y);
  if (hh) { P = hh.p; N = hh.n; }
  else { const r = screenRay(h.x, h.y); const t = -r.origin.y / Math.min(-1e-4, r.direction.y); P = r.origin.clone().addScaledVector(r.direction, t); N = V(0, 1, 0); }
  if (!H.ok) { H.P.copy(P); H.N.copy(N); H.ok = true; }
  H.P.lerp(P, Math.min(1, k * 1.6)); H.N.lerp(N, k).normalize();
  // 손가락 방향: 화면의 ang 방향을 표면 접평면에 투영
  const a = h.ang, sx = h.x + Math.sin(a) * 40, sy = h.y - Math.cos(a) * 40, r2 = screenRay(sx, sy);
  const den = r2.direction.dot(H.N); let Ft;
  if (Math.abs(den) > 1e-4) { const t = H.P.clone().sub(r2.origin).dot(H.N) / den; Ft = r2.origin.clone().addScaledVector(r2.direction, t).sub(H.P); }
  else Ft = V(0, 0, -1);
  Ft.addScaledVector(H.N, -Ft.dot(H.N)).normalize();
  if (!isFinite(Ft.x) || Ft.lengthSq() < 0.5) Ft.set(0, 0, -1);
  const pitch = (10 - 6 * h.press) * Math.PI / 180;
  const F = Ft.clone().multiplyScalar(Math.cos(pitch)).addScaledVector(H.N, -Math.sin(pitch)).normalize();
  const s = Math.sign(V().crossVectors(rig.Fb, rig.Lb).dot(rig.Ub)) || 1;
  const Ut = H.N.clone().negate().addScaledVector(F, F.dot(H.N)).normalize();
  const Nn = Ut.multiplyScalar(s), Ln = V().crossVectors(Nn, F).normalize();
  const R = new THREE.Matrix4().multiplyMatrices(_m4.makeBasis(F, Ln, V().crossVectors(F, Ln)), _m4b.makeBasis(rig.Fb, rig.Lb, V().crossVectors(rig.Fb, rig.Lb)).transpose());
  const q = new THREE.Quaternion().setFromRotationMatrix(R);
  const fur = hh ? Uf.uFurLen.value * (1 - 0.6 * h.press) : 0;
  const lift = 0.009 + fur + 0.035 * (1 - h.press);
  const cp = V().lerpVectors(bindJ[9], bindJ[10], 0.5).sub(bindJ[0]).applyQuaternion(q);
  const Wp = H.P.clone().sub(cp).addScaledVector(H.N, lift);
  const J = bindJ.map(p => p.clone().sub(bindJ[0]).applyQuaternion(q).add(Wp));
  // 손가락 자세
  const t = o.t, pose = { fingers: [null], thumb: null }, B = rig.bindAng, cu = h.curls;
  for (let f = 1; f < 5; f++) {
    const b = B.fingers[f], w = Math.sin(t * 0.9 + f * 1.7), sc = h.scratch * (0.5 + 0.5 * Math.sin(t * 9 + f * 0.9));
    const curl = cu ? cu[f] : 0.35 * (1 - h.press), wrap = hh ? 8 * h.press : 0;
    pose.fingers[f] = {
      a: b.a + (f - 2.5) * (2 + 3 * h.press) + w * 1.2 - h.lag * (0.6 + 0.25 * f),
      m: b.m + 22 * curl + 3 * w + wrap + h.pinch * 30 - h.drag * 6,
      p: b.p + 48 * curl + 4 * w + wrap * 1.4 + sc * 18 + h.pinch * 55 - h.drag * 10,
      d: b.d + 30 * curl + 3 * w + wrap + sc * 10 + h.pinch * 35 - h.drag * 6,
    };
  }
  const c0 = cu ? cu[0] : 0.3;
  pose.thumb = { dir: B.thumb.dir.clone(), t1: B.thumb.t1 + 25 * c0 + h.pinch * 25 + Math.sin(t * 0.8) * 3, t2: B.thumb.t2 + 18 * c0 + h.pinch * 20 };
  const sr = screenRay(vw * 0.98, vh * 1.28), Sh = sr.origin.clone().addScaledVector(sr.direction, camera.position.length() * 0.82);
  arm.toS.subVectors(Sh, J[0]);
  rig.update(J, bindJ, pose, arm, dt, null, true);
  // 털 반응 (손 위치·속도)
  const cpW = H.P;
  H.vel.subVectors(cpW, H.lastP).divideScalar(Math.max(dt, 1e-3)); H.lastP.copy(cpW);
  Uf.uHand.value.copy(cpW);
  const v = H.vel.clone().multiplyScalar(1 / 0.5); if (v.length() > 1) v.normalize();
  Uf.uHandV.value.lerp(v, 1 - Math.exp(-dt * 10));
  Uf.uPress.value += ((hh ? h.press : 0) - Uf.uPress.value) * (1 - Math.exp(-dt * 12));
}

// ── 그리기 ──
let lastT = performance.now(), last = null;
function setView(W, H0, dpr, ax, ay, kpx) {
  vw = W; vh = H0;
  if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H0 * dpr)) { renderer.setPixelRatio(dpr); renderer.setSize(W, H0, false); }
  camera.aspect = W / H0;
  const dist = (H0 / 2) / (Math.tan(FOV * Math.PI / 360) * kpx);
  camera.position.set(0, Math.sin(EL) * dist, Math.cos(EL) * dist); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
  camera.updateProjectionMatrix();
  const e = camera.projectionMatrix.elements; e[8] = -(ax / W * 2 - 1); e[9] = (ay / H0 * 2 - 1);
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
}
function render(o) {
  if (!bodySkin) return false;
  const now = performance.now(), dt = Math.min(0.05, (now - lastT) / 1000); lastT = now; last = o;
  buildCat(!!o.hq);
  if (breed < 0) applyBreed(o.breed);
  else if (o.breed !== breed && A.swapTo !== o.breed) { A.swapTo = o.breed; A.swap = 0; }
  if (A.swap < 1) { const p = A.swap; A.swap = Math.min(1, A.swap + dt / 0.55); if (p < 0.5 && A.swap >= 0.5) applyBreed(A.swapTo); }
  const sc = 1 - 0.18 * Math.sin(Math.PI * A.swap) * (A.swap < 1 ? 1 : 0); catGroup.scale.set(sc, sc * (1 + 0.06 * Math.sin(Math.PI * A.swap * 2) * (A.swap < 1)), sc);
  setView(o.W, o.H, o.dpr, o.ax, o.ay, o.k);
  animate(dt, Object.assign({ hx: H.P.x }, o.cat));
  const showHand = rig && o.hand && o.hand.vis > 0.01;
  if (rig) { rig.group.visible = !!showHand; if (showHand) placeHand(o, dt); else Uf.uPress.value *= Math.exp(-dt * 8); }
  canvas.style.opacity = 1;
  renderer.render(scene, camera);
  return true;
}
function hide() { canvas.style.opacity = 0; }
// 고양이 고르기 썸네일
function thumb(i, w, h) {
  const out = document.createElement('canvas'); out.width = w; out.height = h;
  if (!bodySkin) return out;
  const keep = breed, vis = rig ? rig.group.visible : false, pr = renderer.getPixelRatio(), size = renderer.getSize(new THREE.Vector2());
  applyBreed(i); if (rig) rig.group.visible = false;
  const s = catGroup.scale.clone(); catGroup.scale.set(1, 1, 1); Uf.uPress.value = 0;
  renderer.setPixelRatio(1); renderer.setSize(w, h, false);
  setView(w, h, 1, w / 2, h * 0.84, h * 1.55);
  renderer.render(scene, camera);
  out.getContext('2d').drawImage(canvas, 0, 0, w, h);
  applyBreed(keep); catGroup.scale.copy(s); if (rig) rig.group.visible = vis;
  renderer.setPixelRatio(pr); renderer.setSize(size.x, size.y, false);
  if (last) { setView(last.W, last.H, last.dpr, last.ax, last.ay, last.k); renderer.render(scene, camera); }
  return out;
}

const api = window.World3D = { catReady: false, handReady: false, render, hide, hit, thumb, UNIT };
try {
  buildCat(true); applyBreed(0); breed = -1; animate(0.016, { content: 0, mood: 0.5, sleep: 0, earSnd: 0, hx: 0 });
  api.catReady = true;
} catch (e) { console.warn('3D 고양이 생성 실패 → 2D', e); }
