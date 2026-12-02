// COSMIC IMPACT — 구슬 행성 충돌 실험실
// 설정(위치·속도·재질) → 평형 상태 계산 → 실행. 모든 천체는 실제 사진 색을 가진 구슬 수천 개.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import * as S from './shaders.js';
import { SpacetimeGrid } from './grid.js';
import { Transients } from './fx.js';
import { Sfx } from './audio.js';
import { TX, loadAssets } from './assets.js';
import { U, massOf, classify, fmtMass, fmtKm, fmtSpeed, fmtDuration } from './physics.js';
import { ICONS, iconize } from './icons.js';
import { MarbleSim, makeMarbleMaterial } from './marble/sim.js';

const V3 = THREE.Vector3;
const $ = (id) => document.getElementById(id);
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const rndUnit = (v = new V3()) => { do v.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)); while (v.lengthSq() > 1 || v.lengthSq() < 1e-4); return v.normalize(); };
const _a = new V3(), _b = new V3(), _c = new V3();
const josa = (w, a, b) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return w + (c >= 0 && c <= 11171 && c % 28 ? a : b); };

// ───────────────────────── 렌더러 / 배경 ─────────────────────────
const canvas = $('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
const okGPU = renderer.capabilities.isWebGL2 && renderer.extensions.has('EXT_color_buffer_float');
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, 1, .01, 1e6);
const milkyMat = new THREE.ShaderMaterial({
  uniforms: { tSky: { value: null }, uRot: { value: new THREE.Matrix3() }, uGain: { value: 1.4 } },
  vertexShader: `varying vec3 vDir;void main(){vDir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader: `uniform samplerCube tSky;uniform mat3 uRot;uniform float uGain;varying vec3 vDir;
void main(){vec3 c=textureCube(tSky,normalize(uRot*vDir)).rgb;float l=dot(c,vec3(.3,.5,.2));c=mix(vec3(l),c,.5)*vec3(1.16,1.,.8);gl_FragColor=vec4(pow(c,vec3(1.08))*uGain,1.);}`,
  side: THREE.BackSide, depthWrite: false,
});
const milky = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), milkyMat); milky.renderOrder = -10; milky.frustumCulled = false; milky.visible = false; scene.add(milky);
{
  const B = new V3(-.619, .785, .031).normalize(), T = new V3(-.62, -.12, -.78).normalize();
  const q = new THREE.Quaternion().setFromAxisAngle(T, -1).multiply(new THREE.Quaternion().setFromUnitVectors(B, T));
  milkyMat.uniforms.uRot.value.setFromMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(q.invert()));
  new THREE.CubeTextureLoader().setPath('./textures/milkyway/').load(['px', 'nx', 'py', 'ny', 'pz', 'nz'].map(f => `dark-s_${f}.jpg`), (t) => { t.colorSpace = THREE.SRGBColorSpace; milkyMat.uniforms.tSky.value = t; milky.visible = true; });
}
const starMat = S.makeStarfieldMaterial();
const starfield = (() => {
  const N = 4000, p = new Float32Array(N * 3), c = new Float32Array(N * 3), s = new Float32Array(N), ph = new Float32Array(N), v = new V3();
  for (let i = 0; i < N; i++) {
    rndUnit(v); if (Math.random() < .35) { v.y *= .25; v.normalize(); } p.set([v.x, v.y, v.z], i * 3);
    const t = Math.random(), b = Math.pow(Math.random(), 7) * 2 + .15;
    const col = t < .2 ? [.7, .8, 1.2] : t < .75 ? [1, .97, .92] : t < .92 ? [1.1, .85, .6] : [1.2, .6, .45];
    c.set(col.map(x => x * b), i * 3); s[i] = rand(1, 2.6) * (b > 1 ? 1.5 : 1); ph[i] = Math.random();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aColor', new THREE.BufferAttribute(c, 3));
  g.setAttribute('aSize', new THREE.BufferAttribute(s, 1)); g.setAttribute('aPhase', new THREE.BufferAttribute(ph, 1));
  const pts = new THREE.Points(g, starMat); pts.frustumCulled = false; pts.renderOrder = -9; scene.add(pts); return pts;
})();
const glowTex = S.glowTexture();
const LIGHT_DIR = new V3(2600, 900, 1500).normalize();
const sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: new THREE.Color(3, 2.7, 2.3), blending: THREE.AdditiveBlending, depthWrite: false })); scene.add(sunSprite);

const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
const composer = new EffectComposer(renderer, rt);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .85, .6, 1.0); composer.addPass(bloom);
const grade = new ShaderPass(S.GradeShader); composer.addPass(grade);
composer.addPass(new OutputPass());
const fx = new Transients(scene);
const grid = new SpacetimeGrid(scene); grid.setMode(2);
const sfx = new Sfx();

// 설정 단계용 바닥 격자
const floor = (() => {
  const g = new THREE.BufferGeometry(), pts = [], n = 40;
  for (let i = -n; i <= n; i++) for (let k = -n; k < n; k += 2) pts.push(i, 0, k, i, 0, k + 2, k, 0, i, k + 2, 0, i);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const m = new THREE.ShaderMaterial({
    uniforms: { uA: { value: .55 } },
    vertexShader: `varying vec2 vP;void main(){vP=position.xz/40.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `uniform float uA;varying vec2 vP;void main(){gl_FragColor=vec4(vec3(.45,.65,1.)*(1.-smoothstep(.25,1.,length(vP)))*uA,1.);}`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
  });
  const l = new THREE.LineSegments(g, m); l.frustumCulled = false; scene.add(l); return l;
})();

// ───────────────────────── 구슬 시뮬레이션 ─────────────────────────
const QUALITY = { 2048: '2,048개', 4096: '4,096개', 8192: '8,192개', 16384: '16,384개' };
const MAXSTEPS = { 2048: 24, 4096: 14, 8192: 8, 16384: 4 };
let quality = 0;
try { const q = +localStorage.getItem('marbleQ'); if (QUALITY[q]) quality = q; } catch (e) { /* 저장소 없음 */ }
let sim = null, marbleMat = null;
const qgeo = new THREE.InstancedBufferGeometry();
qgeo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
qgeo.setIndex([0, 1, 2, 0, 2, 3]); qgeo.instanceCount = 0;
const marbles = new THREE.Mesh(qgeo, new THREE.MeshBasicMaterial()); marbles.frustumCulled = false; scene.add(marbles);
function makeSim() {
  if (sim) { for (const t of [...sim.pos, ...sim.vel]) t.dispose(); sim.prop.dispose(); sim.col.dispose(); }
  sim = new MarbleSim(renderer, quality);
  marbleMat = makeMarbleMaterial(sim); marbles.material = marbleMat;
  templates.clear();
}

// ───────────────────────── 재질 (실제 사진 + 내부 층) ─────────────────────────
const IRON = '#8a8075', MANTLE = '#7a3b22', ROCK = '#55504b';
const PM = {
  earth: { name: '지구', map: 'earth', R: 10, gcc: 5.51, layers: [[.55, 11, IRON], [1, 4.4, MANTLE]], spin: .102, tilt: .41 },
  moon: { name: '달', map: 'moon', R: 2.73, gcc: 3.34, layers: [[.22, 7, IRON], [1, 3.3, ROCK]] },
  mars: { name: '화성', map: 'mars', R: 5.32, gcc: 3.93, layers: [[.5, 7.5, IRON], [1, 3.5, '#5e3020']], spin: .099, tilt: .44 },
  venus: { name: '금성', map: 'venus', R: 9.5, gcc: 5.24, layers: [[.55, 10, IRON], [1, 4.4, MANTLE]] },
  mercury: { name: '수성', map: 'mercury', R: 3.83, gcc: 5.43, layers: [[.83, 7.5, IRON], [1, 3.3, ROCK]] },
  io: { name: '이오', map: 'io', R: 2.86, gcc: 3.53, layers: [[.5, 7, IRON], [1, 3.3, '#7a5a2a']] },
  europa: { name: '유로파', map: 'europa', R: 2.45, gcc: 3.01, layers: [[.4, 7, IRON], [.9, 3.3, ROCK], [1, 1, '#c9d6de']] },
  ganymede: { name: '가니메데', map: 'ganymede', R: 4.13, gcc: 1.94, layers: [[.3, 7, IRON], [.6, 3.2, ROCK], [1, 1.1, '#8a8478']] },
  callisto: { name: '칼리스토', map: 'callisto', R: 3.78, gcc: 1.83, layers: [[.5, 3, ROCK], [1, 1.2, '#4a4640']] },
  enceladus: { name: '얼음 위성', map: 'enceladus', R: 2, gcc: 1.6, layers: [[.5, 2.6, ROCK], [1, 1, '#d7e2ea']], coh: .3 },
  jupiter: { name: '목성', map: 'jupiter', R: 112, gcc: 1.33, layers: [[.12, 10, ROCK], [1, 1.1, '#b89a70']], fluid: true, spin: .245, tilt: .05 },
  saturn: { name: '토성', map: 'saturn', R: 94.5, gcc: .69, layers: [[.15, 8, ROCK], [1, .55, '#c9b48a']], fluid: true, spin: .227, tilt: .47 },
  neptune: { name: '해왕성', map: 'neptune', R: 38.9, gcc: 1.64, layers: [[.25, 7, ROCK], [1, 1.2, '#3a5a9a']], fluid: true, spin: .151, tilt: .49 },
  vesta: { name: '베스타형 소행성', map: 'vesta', R: .45, gcc: 3.4, layers: [[.45, 7, IRON], [1, 3, ROCK]] },
  ceres: { name: '세레스형 소행성', map: 'ceres', R: .5, gcc: 2.16, layers: [[1, 2.2, '#3a3836']] },
  phobos: { name: '포보스형 소행성', map: 'phobos', R: .4, gcc: 2.7, layers: [[1, 2.7, '#5a4c40']] },
  deimos: { name: '금속 소행성', map: 'deimos', R: .35, gcc: 7.8, layers: [[1, 7.8, IRON]], tint: [.95, .97, 1.06] },
  comet: { name: '혜성 핵', map: 'callisto', R: .4, gcc: .6, layers: [[1, .6, '#3a3a3c']], coh: .2 },
  lava: { name: '용암 행성', map: 'io', R: 6, gcc: 4.5, layers: [[.5, 8, IRON], [1, 3.5, '#4a2410']], heat: 1.4 },
};
const MAT_ORDER = ['earth', 'mars', 'moon', 'venus', 'mercury', 'io', 'europa', 'ganymede', 'callisto', 'enceladus', 'lava', 'jupiter', 'saturn', 'neptune', 'vesta', 'ceres', 'phobos', 'deimos', 'comet'];

const SAMP = {};
function sampler(key) {
  if (SAMP[key]) return SAMP[key];
  const W = 512, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#777'; g.fillRect(0, 0, W, H);
  try { g.drawImage(key === 'earth' ? TX.earth.day.image : TX.maps[key].image, 0, 0, W, H); } catch (e) { /* 회색 */ }
  const d = g.getImageData(0, 0, W, H).data;
  let cl = null;
  if (key === 'earth') { g.clearRect(0, 0, W, H); try { g.drawImage(TX.earth.clouds.image, 0, 0, W, H); cl = g.getImageData(0, 0, W, H).data; } catch (e) { cl = null; } }
  return (SAMP[key] = (x, y, z, out) => {
    const u = Math.atan2(-z, x) / (2 * Math.PI) + .5, v = .5 - Math.asin(clamp(y, -1, 1)) / Math.PI;
    const o = ((clamp(Math.floor(v * H), 0, H - 1) * W) + (Math.floor(u * W) % W)) * 4;
    out[0] = d[o]; out[1] = d[o + 1]; out[2] = d[o + 2];
    if (cl) { const a = cl[o + 3] / 255 * .55; out[0] += (235 - out[0]) * a; out[1] += (238 - out[1]) * a; out[2] += (242 - out[2]) * a; }
    return out;
  });
}
const hexRGB = (h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b].map(x => Math.round(Math.pow(x, 1 / 2.2) * 255)); };
function hcp(R, s) {
  const r0 = s * 1.002, out = [], lim = R - s * .35, n = Math.ceil(lim / r0) + 2;
  const hx = r0 * Math.sqrt(3), hz = r0 * 2 * Math.sqrt(6) / 3;
  for (let k = -n; k <= n; k++) for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
    const x = r0 * (2 * i + (((j + k) % 2) + 2) % 2), y = hx * (j + ((((k % 2) + 2) % 2) / 3)), z = hz * k;
    if (x * x + y * y + z * z <= lim * lim) out.push(x, y, z);
  }
  return out;
}
function packSphere(R, target) {
  let s = R * Math.cbrt(.74 / target), pts = hcp(R, s);
  for (let it = 0; it < 4 && Math.abs(pts.length / 3 - target) > target * .03; it++) { s *= Math.cbrt(pts.length / 3 / target); pts = hcp(R, s); }
  return { pts, s };
}

// ───────────────────────── 천체 → 구슬 묶음 (템플릿) ─────────────────────────
// 같은 설정의 천체는 평형 계산 결과(템플릿)를 다시 씀
const templates = new Map();
const tkey = (b) => [b.key, b.particles, b.R.toFixed(4), (b.gcc * b.massMul).toFixed(4), b.tilt.toFixed(1)].join('|');
const bodyMass = (b) => massOf(b.R, b.gcc) * b.massMul;
function buildTemplate(b) {
  const def = PM[b.key], R = b.R, M = bodyMass(b);
  const single = b.particles < 7;
  let pts, s;
  if (single) { pts = [0, 0, 0]; s = R; } else ({ pts, s } = packSphere(R, b.particles));
  const n = pts.length / 3;
  const t = { n, s, offs: new Float32Array(n * 3), mass: new Float32Array(n), col: new Uint8Array(n * 4), calibrated: single, fluid: !!def.fluid, coh: def.coh ?? 1, heat: def.heat || 0, R };
  const qLat = new THREE.Quaternion().setFromEuler(new THREE.Euler(rand(0, 6.3), rand(0, 6.3), rand(0, 6.3)));
  const axis = new V3(0, 1, 0).applyAxisAngle(new V3(1, 0, 0), b.tilt * Math.PI / 180);
  const qInv = new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), axis).multiply(new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), rand(0, 6.3))).invert();
  const smp = sampler(def.map), rgb = [0, 0, 0], tint = def.tint || [1, 1, 1];
  const layers = def.layers || [[1, def.gcc, ROCK]], layerRGB = layers.map(l => hexRGB(l[2]));
  const shell = single ? 1 : 1 - 1.7 * s / R;
  const p = new V3(), dir = new V3(); let msum = 0;
  for (let k = 0; k < n; k++) {
    p.set(pts[k * 3], pts[k * 3 + 1], pts[k * 3 + 2]).applyQuaternion(qLat);
    if (!single) p.addScaledVector(rndUnit(_a), s * .02);
    const f = single ? 1 : p.length() / R;
    let li = layers.findIndex(l => f <= l[0]); if (li < 0) li = layers.length - 1;
    t.mass[k] = layers[li][1]; msum += t.mass[k];
    if (f >= shell) {
      if (single) { let r = 0, g2 = 0, bb = 0; for (let q = 0; q < 16; q++) { rndUnit(dir); smp(dir.x, dir.y, dir.z, rgb); r += rgb[0]; g2 += rgb[1]; bb += rgb[2]; } rgb[0] = r / 16; rgb[1] = g2 / 16; rgb[2] = bb / 16; }
      else { dir.copy(p).normalize().applyQuaternion(qInv); smp(dir.x, dir.y, dir.z, rgb); }
    } else { const L = layerRGB[li], j = rand(.82, 1.15); rgb[0] = L[0] * j; rgb[1] = L[1] * j; rgb[2] = L[2] * j; }
    t.col[k * 4] = clamp(rgb[0] * tint[0], 0, 255); t.col[k * 4 + 1] = clamp(rgb[1] * tint[1], 0, 255); t.col[k * 4 + 2] = clamp(rgb[2] * tint[2], 0, 255); t.col[k * 4 + 3] = 255;
    t.offs[k * 3] = p.x; t.offs[k * 3 + 1] = p.y; t.offs[k * 3 + 2] = p.z;
  }
  for (let k = 0; k < n; k++) t.mass[k] *= M / msum;
  return t;
}
const getTemplate = (b) => { const k = tkey(b); let t = templates.get(k); if (!t) templates.set(k, t = buildTemplate(b)); return t; };
const spinVec = (b) => {
  const axis = new V3(0, 1, 0).applyAxisAngle(new V3(1, 0, 0), b.tilt * Math.PI / 180);
  return b.spinH > 0 ? axis.multiplyScalar(2 * Math.PI / (b.spinH * 3600 / U.s)) : axis.multiplyScalar(0);
};

// 설정의 모든 천체를 구슬로 GPU에 씀
const bodies = []; // 실행 중 천체 기록 (이름, 질량, 범위)
function writeBody(bi, b, t, start, withVel, heat) {
  const w = withVel ? spinVec(b) : new V3(), owner = bi;
  for (let k = 0; k < t.n; k++) {
    const i = start + k, i4 = i * 4, ox = t.offs[k * 3], oy = t.offs[k * 3 + 1], oz = t.offs[k * 3 + 2];
    sim.stPos[i4] = b.pos.x + ox; sim.stPos[i4 + 1] = b.pos.y + oy; sim.stPos[i4 + 2] = b.pos.z + oz; sim.stPos[i4 + 3] = t.mass[k];
    const vx = withVel ? b.vel.x + (w.y * oz - w.z * oy) : 0, vy = withVel ? b.vel.y + (w.z * ox - w.x * oz) : 0, vz = withVel ? b.vel.z + (w.x * oy - w.y * ox) : 0;
    sim.stVel[i4] = vx; sim.stVel[i4 + 1] = vy; sim.stVel[i4 + 2] = vz; sim.stVel[i4 + 3] = t.heat || heat;
    sim.propData[i4] = t.s; sim.propData[i4 + 1] = t.fluid ? 0 : 1; sim.propData[i4 + 2] = 0; sim.propData[i4 + 3] = owner + clamp(t.coh, 0, 1) * .9;
    sim.colData[i4] = t.col[k * 4]; sim.colData[i4 + 1] = t.col[k * 4 + 1]; sim.colData[i4 + 2] = t.col[k * 4 + 2]; sim.colData[i4 + 3] = 255;
    sim.owner[i] = owner;
  }
}
function placeAll(withVel) {
  sim.clear(); bodies.length = 0;
  let n = 0, rmax = 0;
  setup.bodies.forEach((b, bi) => {
    const t = getTemplate(b);
    if (n + t.n > sim.cap) return;
    writeBody(bi, b, t, n, withVel, withVel ? -.3 : -1);
    bodies.push({ name: b.name, mass: bodyMass(b), R: b.R, start: n, count: t.n, key: b.key });
    b.start = n; b.count = t.n; n += t.n; rmax = Math.max(rmax, t.s);
  });
  sim.n = n; sim.rmax = rmax;
  sim.P.eps2 = (Math.min(...setup.bodies.map(b => getTemplate(b).s), 1e3) * .7) ** 2;
  sim.write(0, n);
}
function moveBody(bi) {
  const b = setup.bodies[bi], t = getTemplate(b);
  if (b.start === undefined) return;
  for (let k = 0; k < t.n; k++) { const i4 = (b.start + k) * 4; sim.stPos[i4] = b.pos.x + t.offs[k * 3]; sim.stPos[i4 + 1] = b.pos.y + t.offs[k * 3 + 1]; sim.stPos[i4 + 2] = b.pos.z + t.offs[k * 3 + 2]; }
  sim.write(b.start, b.start + t.n);
}

// ───────────────────────── 시나리오 (설정값 묶음) ─────────────────────────
function mkBody(key, o = {}) {
  const d = PM[key];
  return { key, name: o.name || d.name, particles: o.particles ?? 1000, R: o.R ?? d.R, gcc: o.gcc ?? d.gcc, massMul: o.massMul ?? 1, spinH: o.spinH ?? (d.spin ? +(2 * Math.PI / d.spin * U.s / 3600).toFixed(1) : 0), tilt: o.tilt ?? Math.round((d.tilt || 0) * 180 / Math.PI), pos: new V3(...(o.pos || [0, 0, 0])), vel: new V3(...(o.vel || [0, 0, 0])) };
}
const SCENARIOS = [
  { id: 'io', name: '지구와 이오의 충돌', bodies: () => [mkBody('earth', { particles: .75, pos: [0, 0, 0] }), mkBody('io', { particles: .25, pos: [34, 0, -14], vel: [-7.5, 0, 3.2] })] },
  { id: 'theia', name: '달 형성 충돌 (테이아)', bodies: () => [mkBody('earth', { name: '원시 지구', particles: .72, spinH: 0 }), mkBody('mars', { name: '테이아', particles: .28, R: 5.3, pos: [-42, 0, 21], vel: [10.5, 0, 0], spinH: 0, tilt: 0 })] },
  { id: 'earthMoon', name: '지구와 달', bodies: () => [mkBody('earth', { particles: .8 }), mkBody('moon', { particles: .2, pos: [36, 0, 8], vel: [-6, 0, 1.5] })] },
  { id: 'earthMars', name: '지구와 화성 정면충돌 (초고속)', bodies: () => [mkBody('earth', { particles: .7 }), mkBody('mars', { particles: .3, pos: [-70, 0, 2], vel: [75, 0, 0] })] },
  { id: 'twins', name: '쌍둥이 지구 스침 충돌', bodies: () => [mkBody('earth', { particles: .5, pos: [-24, 0, 8], vel: [6, 0, 0] }), mkBody('earth', { name: '지구 2', particles: .5, pos: [24, 0, -8], vel: [-6, 0, 0] })] },
  { id: 'jupiter', name: '목성에 떨어지는 지구', bodies: () => [mkBody('jupiter', { particles: .72 }), mkBody('earth', { particles: .28, pos: [-420, 0, 160], vel: [48, 0, -6] })] },
  { id: 'asteroids', name: '소행성 무리 (뭉쳐서 행성 만들기)', bodies: () => ['vesta', 'ceres', 'phobos', 'enceladus', 'vesta', 'ceres', 'deimos', 'phobos', 'vesta', 'comet'].map((k, i) => { const a = i / 10 * Math.PI * 2, r = 2.4 + (i % 3) * .5; return mkBody(k, { particles: .1, pos: [Math.cos(a) * r, (i % 2 - .5) * .3, Math.sin(a) * r], vel: [-Math.sin(a) * .09 - Math.cos(a) * .03, 0, Math.cos(a) * .09 - Math.sin(a) * .03] }); }) },
  { id: 'custom', name: '빈 설정 (지구 하나)', bodies: () => [mkBody('earth', { particles: .9 })] },
];

// ───────────────────────── 상태 ─────────────────────────
const setup = { bodies: [], sel: 0, height: false, scenario: 'io' };
const st = {
  phase: 'setup', simTime: 0, gMul: 1, speeds: [.1, .25, .5, 1, 2, 4, 8], speedIdx: 3, acc: 0, accuracy: 1, paused: false, effScale: 0,
  cine: true, cineT: 0, shock: true, core: false, followCam: true, hits: 0, escFrac: 0, events: null, queue: [], fps: 60,
};
const G = () => st.gMul;
function applyPhysics() { Object.assign(sim.P, { G: st.gMul, K: 4400 * st.gMul, dt: .005 / Math.sqrt(st.gMul) / st.accuracy }); }

function loadScenario(id) {
  const sc = SCENARIOS.find(s => s.id === id) || SCENARIOS[0]; setup.scenario = sc.id;
  setup.bodies = sc.bodies();
  // 구슬 수는 비율 → 실제 개수
  const budget = sim.cap * .97;
  for (const b of setup.bodies) b.particles = Math.max(1, Math.round(b.particles * budget / 50) * 50);
  setup.sel = 0;
  document.querySelectorAll('#scenarioList button').forEach(b => b.classList.toggle('on', b.dataset.id === sc.id));
  enterSetup(true);
}

// ───────────────────────── 단계: 설정 → 평형 계산 → 실행 ─────────────────────────
let arrowK = 1;
function enterSetup(frame) {
  st.phase = 'setup'; fx.clear(); st.queue = []; clusters = [];
  placeAll(false);
  floor.visible = true;
  const com = setupCOM();
  if (frame) {
    let ext = 0; for (const b of setup.bodies) ext = Math.max(ext, b.pos.distanceTo(com) + b.R);
    cam.target.copy(com); cam.zoomT = cam.dist = ext * 2.6 + 2; cam.pitch = .55;
  }
  const big = setup.bodies.reduce((a, b) => (bodyMass(b) > bodyMass(a) ? b : a), setup.bodies[0]);
  arrowK = big ? (.32 * cam.zoomT) / Math.max(Math.sqrt(G() * bodyMass(big) / (big.R * 3)), 1e-4) : 1;
  floor.scale.setScalar(Math.max(cam.zoomT / 14, .05)); floor.position.set(com.x, 0, com.z);
  document.body.dataset.phase = 'setup';
  renderEditor(); refreshGizmos();
}
function setupCOM() { const c = new V3(); let m = 0; for (const b of setup.bodies) { const w = bodyMass(b); c.addScaledVector(b.pos, w); m += w; } return m ? c.divideScalar(m) : c; }

let calib = null;
function ready() {
  if (!setup.bodies.length) return toast('천체를 하나 이상 추가하세요');
  hideGizmos();
  const todo = [...new Set(setup.bodies.map(tkey))].map(k => templates.get(k) ? [k, setup.bodies.find(b => tkey(b) === k)] : null).filter(Boolean).filter(([k]) => !templates.get(k).calibrated);
  st.phase = 'calib'; document.body.dataset.phase = 'calib';
  calib = { todo, i: 0, step: 0, total: 420 };
  $('calibTxt').textContent = '행성 평형 상태 계산 중 0%';
}
// 천체 하나씩 홀로 두고 자기 중력으로 자리 잡게 함 → 결과를 템플릿에 저장
function calibTick() {
  const c = calib;
  if (c.i >= c.todo.length) { calib = null; startPlay(); return; }
  const [k, b] = c.todo[c.i], t = templates.get(k);
  if (c.step === 0) {
    sim.clear();
    const save = b.pos.clone(); b.pos.set(0, 0, 0);
    writeBody(0, b, t, 0, false, -1); b.pos.copy(save);
    sim.n = t.n; sim.rmax = t.s; sim.P.eps2 = (t.s * .7) ** 2; sim.write(0, t.n);
    sim.P.drag = 6;
  }
  const chunk = Math.max(4, Math.min(40, Math.round(8 * (MAXSTEPS[quality] / 8))));
  sim.step(chunk); c.step += chunk;
  const pct = Math.round((c.i + c.step / c.total) / c.todo.length * 100);
  $('calibTxt').textContent = `행성 평형 상태 계산 중 ${Math.min(pct, 99)}%`;
  if (c.step >= c.total) {
    sim.P.drag = 0; sim.read();
    const P = sim.readPos; let mx = 0, my = 0, mz = 0, m = 0;
    for (let i = 0; i < t.n; i++) { const w = P[i * 4 + 3]; mx += P[i * 4] * w; my += P[i * 4 + 1] * w; mz += P[i * 4 + 2] * w; m += w; }
    mx /= m; my /= m; mz /= m;
    for (let i = 0; i < t.n; i++) { t.offs[i * 3] = P[i * 4] - mx; t.offs[i * 3 + 1] = P[i * 4 + 1] - my; t.offs[i * 3 + 2] = P[i * 4 + 2] - mz; }
    t.calibrated = true; c.i++; c.step = 0;
  }
}
function startPlay() {
  applyPhysics();
  placeAll(true);
  st.phase = 'play'; document.body.dataset.phase = 'play';
  st.simTime = 0; st.acc = 0; st.hits = 0; st.paused = false; setPlayIcon();
  st.events = { moons: 0, ring: false, impacts: [] };
  floor.visible = false; follow = null; lastAnalyze = -1;
  analyze();
  toast('실행 — 시간 배속과 정밀도는 아래에서 바꿀 수 있어요');
}

// ───────────────────────── 덩어리 분석 (CPU) ─────────────────────────
let clusters = [], lastAnalyze = -1, follow = null;
const parent = new Int32Array(16384);
function find(x) { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; }
function analyze() {
  const n = sim.n; if (!n) { clusters = []; return; }
  const pf = follow ? extr(follow) : null;
  sim.read();
  const P = sim.readPos, Vv = sim.readVel, pr = sim.propData;
  let sref = Infinity; for (let i = 0; i < n; i++) if (P[i * 4 + 3] > 0) sref = Math.min(sref, pr[i * 4]);
  for (let i = 0; i < n; i++) parent[i] = i;
  const cell = sref * 2.6, inv = 1 / cell, map = new Map(), big = [];
  for (let i = 0; i < n; i++) {
    if (P[i * 4 + 3] <= 0) continue;
    if (pr[i * 4] > sref * 1.6) { big.push(i); continue; }
    const k = `${Math.floor(P[i * 4] * inv)},${Math.floor(P[i * 4 + 1] * inv)},${Math.floor(P[i * 4 + 2] * inv)}`;
    let a = map.get(k); if (!a) map.set(k, a = []); a.push(i);
  }
  const link = (i, j) => {
    const dx = P[i * 4] - P[j * 4], dy = P[i * 4 + 1] - P[j * 4 + 1], dz = P[i * 4 + 2] - P[j * 4 + 2], R = (pr[i * 4] + pr[j * 4]) * 1.15;
    if (dx * dx + dy * dy + dz * dz < R * R) { const a = find(i), b = find(j); if (a !== b) parent[a] = b; }
  };
  for (const [k, a] of map) {
    const [x, y, z] = k.split(',').map(Number);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
      const b = map.get(`${x + dx},${y + dy},${z + dz}`); if (!b) continue;
      for (const i of a) for (const j of b) if (i < j) link(i, j);
    }
  }
  for (const i of big) for (let j = 0; j < n; j++) if (j !== i && P[j * 4 + 3] > 0) link(i, j);
  const by = new Map();
  for (let i = 0; i < n; i++) {
    const m = P[i * 4 + 3]; if (m <= 0) continue;
    const r = find(i); let c = by.get(r);
    if (!c) by.set(r, c = { n: 0, m: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r3: 0, heat: 0, hmax: 0, own: new Map() });
    c.n++; c.m += m; c.x += P[i * 4] * m; c.y += P[i * 4 + 1] * m; c.z += P[i * 4 + 2] * m;
    c.vx += Vv[i * 4] * m; c.vy += Vv[i * 4 + 1] * m; c.vz += Vv[i * 4 + 2] * m;
    c.r3 += pr[i * 4] ** 3; c.heat += Math.max(Vv[i * 4 + 3], 0) * m; c.hmax = Math.max(c.hmax, Vv[i * 4 + 3]);
    const o = sim.owner[i]; c.own.set(o, (c.own.get(o) || 0) + m);
  }
  const out = [];
  for (const c of by.values()) {
    let best = -1, bm = 0; for (const [o, m] of c.own) if (m > bm) { bm = m; best = o; }
    out.push({ n: c.n, mass: c.m, pos: new V3(c.x / c.m, c.y / c.m, c.z / c.m), vel: new V3(c.vx / c.m, c.vy / c.m, c.vz / c.m), R: Math.cbrt(c.r3 / .74), heat: c.heat / c.m, hmax: c.hmax, owner: best, ownFrac: bm / c.m, own: c.own });
  }
  out.sort((a, b) => b.mass - a.mass);
  if (pf) { let bd = Infinity, bc = null; for (const c of out.slice(0, 30)) { const d = c.pos.distanceTo(pf) / Math.max(c.R, 1e-3); if (d < bd) { bd = d; bc = c; } } follow = bc; }
  clusters = out; lastAnalyze = st.simTime; st.sref = sref;
  if (st.phase === 'play') events(P, n);
}
const isBody = (c) => c.n >= 12 || c.R > (st.sref || 0) * 1.6;
function nameOf(c) { const b = bodies[c.owner]; if (!b) return '천체'; return c.ownFrac > .8 ? b.name : '새 천체'; }
function events(P, n) {
  const L = clusters[0]; if (!L || !st.events) return;
  const g = G(), ev = st.events;
  const bigs = clusters.filter(isBody).slice(0, 12);
  const look = Math.max(.6, st.effScale * .45);
  for (let i = 0; i < bigs.length; i++) for (let j = i + 1; j < bigs.length; j++) {
    const A = bigs[i], B = bigs[j];
    const d = _a.subVectors(B.pos, A.pos), dist = d.length(), v = _b.subVectors(B.vel, A.vel);
    const closing = -d.dot(v) / dist, gap = dist - (A.R + B.R) * .92;
    if (closing <= 0 || gap > closing * look || gap < -(A.R + B.R) * .3) continue;
    const tHit = st.simTime + Math.max(0, gap / closing);
    if (ev.impacts.some(t => Math.abs(t - tHit) < 1.2)) continue;
    ev.impacts.push(tHit);
    const T = A.mass >= B.mass ? A : B, Pp = T === A ? B : A, vrel = v.length(), sinTheta = clamp(closing / Math.max(vrel, 1e-6), 0, 1);
    const vimp = Math.sqrt(vrel * vrel + 2 * g * (T.mass + Pp.mass) * Math.max(0, 1 / (T.R + Pp.R) - 1 / Math.max(dist, T.R + Pp.R)));
    const C = classify({ mass: T.mass, radius: T.R }, { mass: Pp.mass, radius: Pp.R }, vimp, Math.sqrt(1 - sinTheta * sinTheta), g);
    const nrm = d.clone().normalize().multiplyScalar(T === A ? 1 : -1);
    const contact = T.pos.clone().addScaledVector(T.vel, tHit - st.simTime).addScaledVector(nrm, T.R);
    st.queue.push({ t: tHit, fn: () => impactFx(contact, nrm, T, Pp, C) }); st.queue.sort((a, b) => a.t - b.t);
  }
  let moons = 0, ring = 0, esc = 0, mTot = 0;
  for (let k = 1; k < clusters.length; k++) {
    const c = clusters[k]; mTot += c.mass;
    const r = c.pos.distanceTo(L.pos), E = .5 * c.vel.distanceToSquared(L.vel) - g * L.mass / r;
    if (E > 0 && r > L.R * 1.5) { esc += c.mass; continue; }
    const debrisMade = c.ownFrac < .8 || !bodies[c.owner] || c.mass < bodies[c.owner].mass * .6;
    if (c.n >= 25 && debrisMade && r > (L.R + c.R) * 1.3 && E < 0) moons++;
    else if (c.n < 12 && r > L.R * 1.05 && r < L.R * 5 && E < 0) ring += c.n;
  }
  st.escFrac = esc / (L.mass + mTot);
  if (moons > ev.moons) { const m = clusters.find((c, k) => k > 0 && c.n >= 25 && (c.ownFrac < .8 || c.mass < (bodies[c.owner]?.mass || 0) * .6)); toast(`파편이 모여 새 위성이 생겼어요 — 지름 ${fmtKm(m ? m.R * 2 : 0)}`); sfx.whoosh(true); }
  ev.moons = Math.max(ev.moons, moons);
  if (!ev.ring && ring > Math.max(60, n * .04)) { ev.ring = true; toast(`중력에 붙잡힌 파편이 고리를 이뤘어요 (구슬 ${ring.toLocaleString()}개)`); }
  bodies.forEach((b, bi) => {
    if (b.fate || b.count < 30) return;
    let best = null, bm = 0; for (const c of clusters) { const m = c.own.get(bi) || 0; if (m > bm) { bm = m; best = c; } }
    if (!best) return;
    if (bm >= b.mass * .5) { if (best.owner !== bi) { b.fate = 'merged'; toast(`${josa(b.name, '이', '가')} ${josa(nameOf(best), '과', '와')} 합쳐졌어요`); } return; }
    b.fate = 'broken'; toast(`${josa(b.name, '이', '가')} 부서졌어요 — 가장 큰 조각이 원래 질량의 ${Math.round(bm / b.mass * 100)}%`);
  });
}

// ───────────────────────── 충돌 효과 ─────────────────────────
function near(p) { return clamp(1.3 - camera.position.distanceTo(p) / (cam.dist * 3), .15, 1); }
function impactFx(p, n, T, P, C) {
  st.hits++;
  const KE = C.QR * C.M, pw = clamp(Math.log10(KE + 1) / 7, 0, 1), Rs = P.R, ratio = C.QR / C.Qs;
  fx.flash(p, Math.min(Rs * 2.5, T.R * 1.5), new THREE.Color(1, .75, .45).multiplyScalar(.7), .5 + pw * .6);
  fx.shell(p, Rs * .3, T.R * (1.4 + Math.min(ratio, 2)), new THREE.Color(1, .7, .4), 1.2 + pw, T.vel);
  fx.ring(p, n, Rs * .4, T.R * 2.2, new THREE.Color(1, .6, .3), 1.6 + pw, .05);
  const k = near(p); sfx.impact(pw * 1.2, k); if (ratio > .3) sfx.shatter();
  cam.shake = Math.min(2.5, cam.shake + pw * 1.8 * k);
  if (st.cine && (ratio > .05 || Rs > T.R * .25)) st.cineT = Math.max(st.cineT, 1.8);
  const kind = { merge: '합체', graze: '스치고 지나감', accrete: '충돌 (크레이터·분출)', disrupt: '파괴적 충돌', shatter: '완전 분쇄' }[C.type];
  if (isBody(P)) toast(`${kind} · 충돌 속도 ${fmtSpeed(C.v)} · 파괴 문턱의 ${ratio < .01 ? '<1' : Math.round(ratio * 100)}%`);
}

// ───────────────────────── 설정 단계 도구 (화살표·선택 원·예상 궤도) ─────────────────────────
const gizmos = [];
const ARROW_MAT = new THREE.MeshBasicMaterial({ color: 0xff2a1a, depthTest: false, transparent: true, opacity: .9 });
const ARROW_SEL = new THREE.MeshBasicMaterial({ color: 0xff5a30, depthTest: false, transparent: true, opacity: 1 });
const SHAFT = new THREE.CylinderGeometry(1, 1, 1, 12).translate(0, .5, 0), HEAD = new THREE.ConeGeometry(1, 1, 18).translate(0, .5, 0);
const ringTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.strokeStyle = '#ffe14d'; g.lineWidth = 6; g.beginPath(); g.arc(64, 64, 56, 0, Math.PI * 2); g.stroke(); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
const selRing = new THREE.Sprite(new THREE.SpriteMaterial({ map: ringTex, depthTest: false, transparent: true })); selRing.renderOrder = 20; scene.add(selRing);
function hideGizmos() { for (const g of gizmos) g.group.visible = g.path.visible = false; selRing.visible = false; }
function refreshGizmos() {
  while (gizmos.length < setup.bodies.length) {
    const group = new THREE.Group(); const shaft = new THREE.Mesh(SHAFT, ARROW_MAT), head = new THREE.Mesh(HEAD, ARROW_MAT);
    shaft.renderOrder = head.renderOrder = 19; group.add(shaft, head); scene.add(group);
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(500 * 3), 3));
    const path = new THREE.Points(pg, new THREE.PointsMaterial({ color: 0xff4a2a, size: 4.5, sizeAttenuation: false, transparent: true, opacity: .9, depthWrite: false }));
    path.frustumCulled = false; scene.add(path);
    gizmos.push({ group, shaft, head, path });
  }
  gizmos.forEach((g, i) => { const on = st.phase === 'setup' && i < setup.bodies.length; g.group.visible = g.path.visible = on; });
  if (st.phase !== 'setup') { selRing.visible = false; return; }
  const thick = cam.dist * .006;
  setup.bodies.forEach((b, i) => {
    const g = gizmos[i], v = b.vel, len = v.length() * arrowK;
    g.group.position.copy(b.pos);
    g.group.quaternion.setFromUnitVectors(new V3(0, 1, 0), len > 1e-6 ? v.clone().normalize() : new V3(1, 0, 0));
    const hl = Math.min(thick * 7, Math.max(len, thick * 4) * .5), sl = Math.max(len - hl, 0);
    g.shaft.scale.set(thick, sl, thick); g.head.position.y = sl; g.head.scale.set(thick * 3, hl, thick * 3);
    g.shaft.material = g.head.material = i === setup.sel ? ARROW_SEL : ARROW_MAT;
    g.tip = b.pos.clone().addScaledVector(len > 1e-6 ? v.clone().normalize() : new V3(1, 0, 0), sl + hl);
  });
  const s = setup.bodies[setup.sel];
  if (s) { selRing.visible = true; selRing.position.copy(s.pos); selRing.scale.setScalar(s.R * 2.9); } else selRing.visible = false;
  predictPaths();
}
// 모든 천체를 점 질량으로 보고 함께 적분 → 붉은 점선 예상 궤도
function predictPaths() {
  const B = setup.bodies.map(b => ({ p: b.pos.clone(), v: b.vel.clone(), m: bodyMass(b), r: b.R, a: new V3(), n: 0 }));
  if (!B.length) return;
  const g = G(); let vmax = 1e-4; for (const b of B) vmax = Math.max(vmax, b.v.length(), Math.sqrt(g * b.m / (b.r * 3)));
  const h = cam.dist / vmax / 220;
  const arrs = B.map((_, i) => gizmos[i].path.geometry.attributes.position.array);
  let stop = false;
  for (let s = 0; s < 1500 && !stop; s++) {
    for (const a of B) a.a.set(0, 0, 0);
    for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) {
      const A = B[i], C = B[j]; _a.subVectors(C.p, A.p); const d2 = _a.lengthSq();
      if (d2 < (A.r + C.r) ** 2) { stop = true; break; }
      const f = g / (d2 * Math.sqrt(d2)); A.a.addScaledVector(_a, f * C.m); C.a.addScaledVector(_a, -f * A.m);
    }
    for (const a of B) { a.v.addScaledVector(a.a, h); a.p.addScaledVector(a.v, h); }
    if (s % 12 === 0) B.forEach((a, i) => { if (a.n < 500) { a.p.toArray(arrs[i], a.n * 3); a.n++; } });
  }
  B.forEach((a, i) => { const pg = gizmos[i].path.geometry; pg.attributes.position.needsUpdate = true; pg.setDrawRange(0, a.n); });
}

// ───────────────────────── 오른쪽 편집 창 ─────────────────────────
const ed = {};
function renderEditor() {
  const b = setup.bodies[setup.sel];
  $('edName').textContent = b ? `${b.name} (${setup.sel + 1}/${setup.bodies.length})` : '천체 없음';
  $('editor').classList.toggle('empty', !b);
  if (!b) return;
  $('edMat').value = b.key;
  const used = setup.bodies.reduce((s, x) => s + (x === b ? 0 : x.particles), 0);
  const maxP = Math.max(50, Math.floor((sim.cap - used) / 50) * 50);
  setR('edPart', 1, maxP, 1, Math.min(b.particles, maxP), (v) => `${v.toLocaleString()}개`);
  setR('edSize', -1.2, 1.2, .01, Math.log10(b.R / PM[b.key].R), () => fmtKm(b.R * 2));
  setR('edGcc', .3, 20, .05, b.gcc, (v) => `${(+v).toFixed(2)} g/cm³`);
  setR('edMass', .25, 4, .05, b.massMul, (v) => `×${(+v).toFixed(2)} · ${fmtMass(bodyMass(b))}`);
  setR('edSpin', 0, 96, .5, b.spinH, (v) => (+v ? `${v}시간` : '없음'));
  setR('edTilt', 0, 180, 1, b.tilt, (v) => `${v}°`);
  $('edVel').textContent = `속도 ${fmtSpeed(b.vel.length())}`;
}
function setR(id, min, max, step, val, fmt) { const r = $(id); r.min = min; r.max = max; r.step = step; r.value = val; ed[id] = fmt; $(id + 'O').textContent = fmt(r.value); }
function edChange(fn, rebuild = true) { const b = setup.bodies[setup.sel]; if (!b) return; fn(b); if (rebuild) placeAll(false); renderEditor(); refreshGizmos(); }
$('edMat').innerHTML = MAT_ORDER.map(k => `<option value="${k}">${PM[k].name}</option>`).join('');
$('edMat').onchange = (e) => edChange(b => { const d = PM[e.target.value]; b.key = e.target.value; b.name = d.name; b.R = d.R; b.gcc = d.gcc; b.massMul = 1; b.tilt = Math.round((d.tilt || 0) * 180 / Math.PI); b.spinH = d.spin ? +(2 * Math.PI / d.spin * U.s / 3600).toFixed(1) : 0; });
const onR = (id, fn) => { $(id).oninput = (e) => { $(id + 'O').textContent = ed[id](e.target.value); }; $(id).onchange = (e) => edChange(b => fn(b, +e.target.value)); };
onR('edPart', (b, v) => { b.particles = Math.round(v); });
onR('edSize', (b, v) => { b.R = PM[b.key].R * 10 ** v; });
onR('edGcc', (b, v) => { b.gcc = v; });
onR('edMass', (b, v) => { b.massMul = v; });
onR('edSpin', (b, v) => { b.spinH = v; });
onR('edTilt', (b, v) => { b.tilt = v; });
$('edPrev').onclick = () => { if (!setup.bodies.length) return; setup.sel = (setup.sel - 1 + setup.bodies.length) % setup.bodies.length; renderEditor(); refreshGizmos(); };
$('edNext').onclick = () => { if (!setup.bodies.length) return; setup.sel = (setup.sel + 1) % setup.bodies.length; renderEditor(); refreshGizmos(); };
$('edAdd').onclick = () => {
  const used = setup.bodies.reduce((s, x) => s + x.particles, 0);
  if (sim.cap - used < 50) return toast('구슬이 부족해요. 다른 천체의 구슬 수를 줄이거나 계산 설정에서 늘리세요');
  const c = setupCOM(), off = new V3(cam.dist * .35, 0, 0).applyAxisAngle(new V3(0, 1, 0), cam.yaw);
  const b = mkBody('moon', { particles: Math.min(800, Math.floor((sim.cap - used) / 50) * 50), pos: [c.x + off.x, 0, c.z + off.z] });
  b.name = `천체 ${setup.bodies.length + 1}`;
  setup.bodies.push(b); setup.sel = setup.bodies.length - 1; placeAll(false); renderEditor(); refreshGizmos();
};
$('edDel').onclick = () => { if (!setup.bodies.length) return; setup.bodies.splice(setup.sel, 1); setup.sel = Math.max(0, setup.sel - 1); placeAll(false); renderEditor(); refreshGizmos(); };
$('edStop').onclick = () => edChange(b => b.vel.set(0, 0, 0), false);
$('edOrbit').onclick = () => edChange(b => {
  // 가장 무거운 다른 천체를 도는 원궤도 속도로
  const host = setup.bodies.filter(x => x !== b).sort((x, y) => bodyMass(y) - bodyMass(x))[0]; if (!host) return;
  const r = new V3().subVectors(b.pos, host.pos); const d = r.length(); if (d < 1e-6) return;
  const t = new V3(0, 1, 0).cross(r).normalize(); const v = Math.sqrt(G() * (bodyMass(host) + bodyMass(b)) / d);
  b.vel.copy(host.vel).addScaledVector(t, v);
}, false);

// ───────────────────────── 카메라 / 입력 ─────────────────────────
const cam = { target: new V3(), dist: 60, zoomT: 60, yaw: .7, pitch: .45, vy: 0, vp: 0, shake: 0 };
const ndc = new THREE.Vector2(), raycaster = new THREE.Raycaster();
function rayAt(x, y) { ndc.set(x / innerWidth * 2 - 1, -(y / innerHeight) * 2 + 1); raycaster.setFromCamera(ndc, camera); return raycaster.ray.clone(); }
const extr = (c) => c.pos.clone().addScaledVector(c.vel, st.simTime - lastAnalyze);
const focus = () => (follow && clusters.includes(follow) ? follow : clusters[0]) || null;
function toScreen(p) { const v = p.clone().project(camera); return [(v.x * .5 + .5) * innerWidth, (-v.y * .5 + .5) * innerHeight, v.z]; }
function dragPlanePoint(x, y, anchor) {
  const ray = rayAt(x, y), p = new V3();
  if (setup.height) {
    const n = camera.getWorldDirection(new V3()); n.y = 0; if (n.lengthSq() < 1e-6) n.set(0, 0, 1); n.normalize();
    return ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(n, anchor), p) ? p : null;
  }
  return ray.intersectPlane(new THREE.Plane(new V3(0, 1, 0), -anchor.y), p) ? p : null;
}
const ptrs = new Map(); let gesture = null, pinch = null, drag = null;
canvas.addEventListener('pointerdown', (e) => {
  sfx.init(); canvas.setPointerCapture(e.pointerId);
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now() });
  closePanels();
  if (ptrs.size === 2) { drag = null; const [a, b] = [...ptrs.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), z: cam.zoomT, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 }; gesture = 'pinch'; return; }
  if (ptrs.size > 2) return;
  if (e.button === 2 || e.button === 1) { gesture = 'rotate'; return; }
  if (st.phase === 'setup') {
    // 화살표 끝 → 속도, 천체 → 위치
    let best = null, bd = 30;
    setup.bodies.forEach((b, i) => { const g = gizmos[i]; if (!g?.tip) return; const [sx, sy] = toScreen(g.tip); const d = Math.hypot(sx - e.clientX, sy - e.clientY); if (d < bd) { bd = d; best = i; } });
    if (best !== null) { setup.sel = best; drag = { kind: 'vel', i: best }; gesture = 'drag'; renderEditor(); refreshGizmos(); return; }
    const ray = rayAt(e.clientX, e.clientY), hit = new V3(); let bi = -1, bdist = Infinity;
    setup.bodies.forEach((b, i) => { if (ray.intersectSphere(new THREE.Sphere(b.pos, Math.max(b.R * 1.15, cam.dist * .02)), hit)) { const d = hit.distanceTo(ray.origin); if (d < bdist) { bdist = d; bi = i; } } });
    if (bi >= 0) { setup.sel = bi; const b = setup.bodies[bi], p = dragPlanePoint(e.clientX, e.clientY, b.pos); drag = { kind: 'pos', i: bi, off: p ? b.pos.clone().sub(p) : new V3() }; gesture = 'drag'; renderEditor(); refreshGizmos(); return; }
  }
  gesture = 'pending';
});
canvas.addEventListener('pointermove', (e) => {
  const q = ptrs.get(e.pointerId); if (!q) return;
  const dx = e.clientX - q.x, dy = e.clientY - q.y; q.x = e.clientX; q.y = e.clientY;
  if (gesture === 'pinch' && ptrs.size === 2) {
    const [a, b] = [...ptrs.values()];
    cam.zoomT = clamp(pinch.z * pinch.d / Math.max(10, Math.hypot(a.x - b.x, a.y - b.y)), .3, 2e5);
    const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2; cam.yaw -= (cx - pinch.cx) * .005; cam.pitch = clamp(cam.pitch + (cy - pinch.cy) * .005, -1.5, 1.5); pinch.cx = cx; pinch.cy = cy; return;
  }
  if (gesture === 'drag' && drag) {
    const b = setup.bodies[drag.i];
    if (drag.kind === 'pos') { const p = dragPlanePoint(e.clientX, e.clientY, b.pos); if (p) { if (setup.height) b.pos.y = p.y + drag.off.y; else b.pos.set(p.x + drag.off.x, b.pos.y, p.z + drag.off.z); moveBody(drag.i); refreshGizmos(); } }
    else { const anchor = b.pos.clone().addScaledVector(b.vel, arrowK); const p = dragPlanePoint(e.clientX, e.clientY, anchor); if (p) { const nv = p.sub(b.pos).divideScalar(arrowK); if (setup.height) b.vel.y = nv.y; else b.vel.set(nv.x, b.vel.y, nv.z); refreshGizmos(); $('edVel').textContent = `속도 ${fmtSpeed(b.vel.length())}`; } }
    return;
  }
  if (gesture === 'pending' && Math.hypot(e.clientX - q.sx, e.clientY - q.sy) > 6) gesture = 'rotate';
  if (gesture === 'rotate') { cam.yaw -= dx * .006; cam.pitch = clamp(cam.pitch + dy * .006, -1.5, 1.5); cam.vy = -dx * .006; cam.vp = dy * .006; }
});
function endPointer(e) {
  const q = ptrs.get(e.pointerId); if (!q) return;
  ptrs.delete(e.pointerId);
  if (gesture === 'drag') { drag = null; renderEditor(); }
  if (ptrs.size === 0) gesture = null; else if (gesture === 'pinch') gesture = 'none';
}
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);
canvas.addEventListener('wheel', (e) => { e.preventDefault(); cam.zoomT = clamp(cam.zoomT * Math.exp(e.deltaY * .0012), .3, 2e5); }, { passive: false });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('dblclick', (e) => {
  if (st.phase !== 'play') return;
  const ray = rayAt(e.clientX, e.clientY), p = new V3(); let best = null, bd = Infinity;
  for (const c of clusters.slice(0, 40)) if (ray.intersectSphere(new THREE.Sphere(extr(c), Math.max(c.R, cam.dist * .01)), p)) { const d = p.distanceTo(ray.origin); if (d < bd) { bd = d; best = c; } }
  if (best) { follow = best; st.followCam = true; syncToggles(); cam.zoomT = clamp(best.R * 5 + .5, .3, 2e5); toast(`${nameOf(best)} · 지름 ${fmtKm(best.R * 2)} · ${fmtMass(best.mass)}`); }
});
addEventListener('keydown', (e) => {
  if (e.code === 'Space') { e.preventDefault(); if (st.phase === 'setup') ready(); else if (st.phase === 'play') togglePause(); }
  if (e.key === 'c' || e.key === 'C') { st.core = !st.core; syncToggles(); }
});

// ───────────────────────── 화면 UI ─────────────────────────
const thumbs = {};
function makeThumb(defKey, size = 72) {
  const def = PM[defKey], smp = sampler(def.map), c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, size, size);
  const rgb = [0, 0, 0], L = new V3(-.55, .55, .63).normalize(), step = size / 24, R = size * .46, cx = size / 2, tint = def.tint || [1, 1, 1];
  for (let y = step / 2; y < size; y += step * .87) for (let x = step / 2 + ((Math.round(y / (step * .87)) & 1) ? step / 2 : 0); x < size; x += step) {
    const nx = (x - cx) / R, ny = -(y - cx) / R, r2 = nx * nx + ny * ny; if (r2 > 1) continue;
    const nz = Math.sqrt(1 - r2), a = .6;
    smp(nx * Math.cos(a) + nz * Math.sin(a), ny, -nx * Math.sin(a) + nz * Math.cos(a), rgb);
    const sh = Math.max(nx * L.x + ny * L.y + nz * L.z, 0) * .95 + .06, hl = (.55 + .45 * nz) * 1.25;
    g.fillStyle = `rgb(${clamp(rgb[0] * tint[0] * sh * hl, 0, 255) | 0},${clamp(rgb[1] * tint[1] * sh * hl, 0, 255) | 0},${clamp(rgb[2] * tint[2] * sh * hl, 0, 255) | 0})`;
    g.beginPath(); g.arc(x, y, step * .55, 0, Math.PI * 2); g.fill();
  }
  if (def.heat) { g.globalCompositeOperation = 'lighter'; const gr = g.createRadialGradient(cx, cx, 0, cx, cx, R); gr.addColorStop(0, 'rgba(255,150,50,.8)'); gr.addColorStop(1, 'rgba(255,60,0,.1)'); g.fillStyle = gr; g.fillRect(0, 0, size, size); }
  return c.toDataURL('image/png');
}
function renderScenarios() {
  const list = $('scenarioList'); list.innerHTML = '';
  SCENARIOS.forEach(s => {
    const b = document.createElement('button'); b.dataset.id = s.id;
    const k = s.bodies()[0].key, k2 = s.bodies()[1]?.key;
    b.innerHTML = `<span class="pair"><img src="${thumbs[k]}" alt="">${k2 ? `<img src="${thumbs[k2]}" alt="">` : ''}</span><span>${s.name}</span>`;
    b.onclick = () => { loadScenario(s.id); closePanels(); }; list.appendChild(b);
  });
}
function closePanels() { for (const id of ['pMenu', 'pCompute']) $(id).classList.remove('show'); }
const panelBtn = (btn, id) => { $(btn).onclick = () => { const s = !$(id).classList.contains('show'); closePanels(); $(id).classList.toggle('show', s); }; };
panelBtn('bMenu', 'pMenu'); panelBtn('bCompute', 'pCompute');
function setPlayIcon() { $('bPlay').innerHTML = ICONS[st.phase === 'play' && !st.paused ? 'pause' : 'play'] + `<span>${st.phase === 'play' && !st.paused ? '일시정지' : '실행'}</span>`; }
function togglePause() { if (st.phase === 'setup') return ready(); if (st.phase !== 'play') return; st.paused = !st.paused; setPlayIcon(); }
$('bPlay').onclick = togglePause;
$('bSetup').onclick = () => { if (st.phase === 'calib') return; enterSetup(false); setPlayIcon(); };
$('bReady').onclick = ready;
$('bHeight').onclick = () => { setup.height = !setup.height; syncToggles(); };
$('bCam').onclick = () => { st.followCam = !st.followCam; syncToggles(); };
$('bCore').onclick = () => { st.core = !st.core; syncToggles(); };
$('bHide').onclick = () => { document.body.classList.toggle('hideui'); };
$('tShock').onclick = () => { st.shock = !st.shock; syncToggles(); };
$('tCine').onclick = () => { st.cine = !st.cine; syncToggles(); };
$('tSound').onclick = () => { sfx.init(); sfx.on = !sfx.on; syncToggles(); };
$('tGrid').onclick = () => { grid.setMode(grid.mode === 2 ? 0 : grid.mode === 0 ? 1 : 2, 120); syncToggles(); };
function syncToggles() {
  $('bCam').querySelector('span').textContent = `카메라: ${st.followCam ? '따라가기' : '자유'}`;
  $('bCore').querySelector('span').textContent = `핵 단면: ${st.core ? '켬' : '끔'}`;
  $('bHeight').querySelector('span').textContent = `높이 조절: ${setup.height ? '켬' : '끔'}`;
  $('bCam').classList.toggle('on', st.followCam); $('bCore').classList.toggle('on', st.core); $('bHeight').classList.toggle('on', setup.height);
  $('tShock').classList.toggle('on', st.shock); $('tCine').classList.toggle('on', st.cine); $('tSound').classList.toggle('on', sfx.on);
  $('tGrid').classList.toggle('on', grid.mode !== 2); $('tGrid').querySelector('span').textContent = ['시공간 3D', '시공간 평면', '시공간 끔'][grid.mode];
}
const stepper = (id, get, set, fmt) => {
  const el = $(id), out = el.querySelector('b');
  const show = () => { out.textContent = fmt(get()); };
  el.querySelector('.dn').onclick = () => { set(-1); show(); }; el.querySelector('.up').onclick = () => { set(1); show(); }; show();
  return show;
};
const showSpeed = stepper('stSpeed', () => st.speeds[st.speedIdx], (d) => { st.speedIdx = clamp(st.speedIdx + d, 0, st.speeds.length - 1); }, (v) => '×' + v);
stepper('stAcc', () => st.accuracy, (d) => { st.accuracy = clamp(st.accuracy + d, 1, 3); applyPhysics(); }, (v) => ['', '보통', '정밀', '매우 정밀'][v]);
{
  const sel = $('rQuality');
  sel.innerHTML = Object.entries(QUALITY).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
  sel.onchange = () => { quality = +sel.value; try { localStorage.setItem('marbleQ', quality); } catch (e) { /* 무시 */ } makeSim(); resize(); loadScenario(setup.scenario); toast(`최대 구슬 ${QUALITY[quality]}로 바꿨어요`); };
}
const slider = (id, out, get, set, fmt) => { const r = $(id); r.value = get(); $(out).textContent = fmt(get()); r.oninput = () => { set(parseFloat(r.value)); $(out).textContent = fmt(get()); }; };
slider('rG', 'oG', () => st.gMul, v => { st.gMul = v; if (sim) applyPhysics(); }, v => v === 1 ? '실제 값' : '×' + v.toFixed(1));
slider('rBloom', 'oBloom', () => bloom.strength, v => { bloom.strength = v; bloom.enabled = v > 0; }, v => v.toFixed(2));
$('tHelp').onclick = () => { $('help').classList.remove('hide'); closePanels(); };
$('bStart').onclick = () => { $('help').classList.add('hide'); sfx.init(); };
const toastBox = $('toast');
function toast(msg) {
  const d = document.createElement('div'); d.textContent = msg; toastBox.appendChild(d);
  while (toastBox.children.length > 3) toastBox.firstChild.remove();
  setTimeout(() => { d.classList.add('out'); setTimeout(() => d.remove(), 500); }, 2800);
}
function updateUI() {
  $('hudFps').textContent = `FPS ${Math.round(st.fps)}`;
  $('hudN').textContent = `구슬 ${sim.n.toLocaleString()}개 / 최대 ${sim.cap.toLocaleString()}`;
  $('hudG').textContent = '중력: 모든 구슬 쌍 정확 계산';
  if (st.phase !== 'play') return;
  const c = focus();
  if (c) {
    const b = bodies[c.owner];
    $('iName').textContent = nameOf(c);
    $('iSub').textContent = `지름 ${fmtKm(c.R * 2)} · ${fmtMass(c.mass)} · 구슬 ${c.n.toLocaleString()}개` + (c.hmax > 1 ? ' · 녹는 중' : '');
    $('iBar').style.width = (b ? clamp(c.mass / b.mass, 0, 1) * 100 : 100) + '%';
    const t = b && thumbs[b.key], d = $('iDot'); if (t && d.dataset.k !== b.key) { d.src = t; d.dataset.k = b.key; } d.classList.toggle('empty', !t);
  }
  $('sBodies').textContent = clusters.filter(isBody).length;
  $('sDebris').textContent = clusters.reduce((s, x) => s + (isBody(x) ? 0 : x.n), 0).toLocaleString();
  $('sHits').textContent = st.hits; $('sKills').textContent = Math.round(st.escFrac * 100) + '%';
  $('timeInfo').textContent = st.paused ? '정지' : `1초 = ${fmtDuration(st.effScale * U.s)}`;
}

// ───────────────────────── 루프 ─────────────────────────
function updateCamera(dtReal, dt) {
  if (st.phase === 'play' && st.followCam) { const c = focus(); if (c) cam.target.addScaledVector(c.vel, dt).lerp(extr(c), 1 - Math.exp(-dtReal * 2.5)); }
  else if (st.phase === 'setup' && !drag) cam.target.lerp(setupCOM(), 1 - Math.exp(-dtReal * 2));
  if (gesture !== 'rotate' && gesture !== 'pinch') { cam.yaw += cam.vy; cam.pitch = clamp(cam.pitch + cam.vp, -1.5, 1.5); cam.vy *= .92; cam.vp *= .92; }
  cam.dist += (cam.zoomT - cam.dist) * (1 - Math.exp(-dtReal * 6));
  const cp = Math.cos(cam.pitch);
  camera.position.set(cp * Math.sin(cam.yaw), Math.sin(cam.pitch), cp * Math.cos(cam.yaw)).multiplyScalar(cam.dist).add(cam.target);
  camera.lookAt(cam.target);
  if (cam.shake > .01) { const s = cam.shake * cam.dist * .012; camera.position.add(_a.set(rand(-s, s), rand(-s, s), rand(-s, s))); cam.shake *= Math.exp(-dtReal * 3.5); }
  camera.near = clamp(cam.dist * .004, .002, 5); camera.far = Math.max(4e4, cam.dist * 400); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  if (grid.mode !== 2) {
    const gb = st.phase === 'play' ? clusters.slice(0, 16).map(x => ({ alive: true, pos: extr(x), mass: x.mass, radius: x.R })) : setup.bodies.map(b => ({ alive: true, pos: b.pos, mass: bodyMass(b), radius: b.R }));
    grid.update(gb, cam.target, camera.position, G(), cam.dist * .25);
    grid.uniforms.uA.value = grid.mode === 0 ? .1 : .2;
  }
}
function updateVisuals() {
  const u = marbleMat.uniforms;
  u.tPos.value = sim.posTex; u.tVel.value = sim.velTex; u.tVelOld.value = sim.velOldTex; u.uDt.value = sim.P.dt; u.uShock.value = st.shock ? 1 : 0;
  u.uLightV.value.copy(LIGHT_DIR).transformDirection(camera.matrixWorldInverse);
  let k = 0;
  const occ = st.phase === 'play' ? clusters : setup.bodies.map(b => ({ n: 99, pos: b.pos, vel: new V3(), R: b.R }));
  for (const c of occ) { if (k >= 8) break; if (c.n < 30) continue; const p = (st.phase === 'play' ? extr(c) : c.pos.clone()).applyMatrix4(camera.matrixWorldInverse); u.uOcc.value[k++].set(p.x, p.y, p.z, c.R * .86); }
  u.uOccN.value = k;
  const fc = st.phase === 'play' ? focus() : setup.bodies[setup.sel];
  u.uCut.value = st.core && fc && st.phase !== 'calib' ? 1 : 0;
  if (fc) u.uCutC.value.copy(st.phase === 'play' ? extr(fc) : fc.pos).applyMatrix4(camera.matrixWorldInverse);
  qgeo.instanceCount = st.phase === 'calib' ? 0 : sim.n;
  sunSprite.position.copy(camera.position).addScaledVector(LIGHT_DIR, camera.far * .5); sunSprite.scale.setScalar(camera.far * .045);
  starfield.position.copy(camera.position); milky.position.copy(camera.position);
  starfield.scale.setScalar(camera.far * .45); milky.scale.setScalar(camera.far * .9);
  S.GU.uCamPos.value.copy(camera.position);
  grade.uniforms.uTime.value = performance.now() / 1000;
}
function resize() {
  const w = innerWidth, h = innerHeight, pr = Math.min(devicePixelRatio || 1, 2);
  renderer.setPixelRatio(pr); renderer.setSize(w, h, false); composer.setPixelRatio(pr); composer.setSize(w, h);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  if (marbleMat) marbleMat.uniforms.uPx.value = h * pr / (2 * Math.tan(camera.fov * Math.PI / 360));
  starMat.uniforms.uPR.value = pr; grade.uniforms.uAspect.value = w / h;
}
addEventListener('resize', resize);

let last = performance.now(), uiT = 0, anT = 0, gzT = 0;
function frame(now) {
  const dtReal = Math.min(.05, (now - last) / 1000); last = now;
  st.fps = st.fps * .95 + (dtReal > 0 ? 1 / dtReal : 60) * .05;
  let dt = 0;
  if (st.phase === 'calib') calibTick();
  else if (st.phase === 'play') {
    let scale = st.paused ? 0 : st.speeds[st.speedIdx];
    if (st.cineT > 0) { st.cineT -= dtReal; scale *= st.cineT > .5 ? .25 : .25 + (1 - st.cineT / .5) * .75; }
    if (dtReal > 1 / 38) st.cap = Math.max(1, (st.cap || MAXSTEPS[quality]) - 1); else if (dtReal < 1 / 55) st.cap = Math.min(MAXSTEPS[quality], (st.cap || 1) + 1);
    st.acc += dtReal * scale;
    const want = Math.floor(st.acc / sim.P.dt), steps = Math.min(want, st.cap || 1);
    if (want > steps) st.acc = 0; else st.acc -= steps * sim.P.dt;
    if (steps > 0 && sim.n > 0) sim.step(steps);
    dt = steps * sim.P.dt; st.simTime += dt;
    st.effScale = st.effScale * .9 + (dtReal > 0 ? dt / dtReal : 0) * .1;
    while (st.queue.length && st.queue[0].t <= st.simTime) st.queue.shift().fn();
    if (!st.paused && (anT += dtReal) > .3) { anT = 0; analyze(); }
  } else if ((gzT += dtReal) > .1) { gzT = 0; refreshGizmos(); }
  fx.update(dt, dtReal);
  updateCamera(dtReal, dt);
  updateVisuals();
  if ((uiT += dtReal) > .2) { uiT = 0; updateUI(); }
  composer.render();
  requestAnimationFrame(frame);
}

// 처음 실행할 때 이 기기에 맞는 최대 구슬 수를 측정
function benchmark() {
  const time = (q) => {
    quality = q; makeSim();
    setup.bodies = [mkBody('earth', { particles: q * .9 })]; placeAll(true);
    sim.step(1); sim.read();
    const t0 = performance.now(); sim.step(3); sim.read();
    return (performance.now() - t0) / 3;
  };
  let pick = 2048;
  if (time(4096) < 12) { pick = 4096; if (time(8192) < 7) { pick = 8192; if (time(16384) < 7) pick = 16384; } }
  quality = pick; makeSim();
  try { localStorage.setItem('marbleQ', pick); } catch (e) { /* 무시 */ }
}

// ───────────────────────── 시작 ─────────────────────────
iconize();
if (!okGPU) {
  $('loading').querySelector('p').textContent = '이 브라우저는 GPU 실수 텍스처를 지원하지 않아 구슬 물리를 돌릴 수 없어요. 메뉴의 이전 버전을 이용해 주세요.';
} else {
  loadAssets((f) => { $('lprog').style.width = Math.round(f * 100) + '%'; }, renderer, { layers: false }).then(() => {
    if (quality) makeSim(); else benchmark();
    resize();
    $('rQuality').value = quality;
    for (const k of Object.keys(PM)) thumbs[k] = makeThumb(k);
    renderScenarios(); syncToggles(); setPlayIcon();
    loadScenario('io');
    $('loading').classList.add('hide'); $('help').classList.remove('hide');
    requestAnimationFrame(frame);
  });
}
window.__game = { gizmos, floor, marbles, camera, cam, st, setup, sim: () => sim, clusters: () => clusters, loadScenario, ready, analyze, enterSetup };
