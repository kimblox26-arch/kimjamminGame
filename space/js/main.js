// COSMIC IMPACT — 행성 충돌 중력 샌드박스
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { ImprovedNoise } from 'three/addons/math/ImprovedNoise.js';
import * as S from './shaders.js';
import { SpacetimeGrid } from './grid.js';
import { Particles, Debris, Transients, Trail, P_GRAV, P_DRAG, P_HOT, P_COLLIDE, P_GROW } from './fx.js';
import { Sfx } from './audio.js';
import { MATS, matFromColors, makeLobe, makeBlobMaterial, syncHot, buildBlob, relaxBlob, blobNarrow, CONTACT, mergeShape } from './blob.js';

const V3 = THREE.Vector3;
const $ = (id) => document.getElementById(id);
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const rndUnit = (v = new V3()) => { do v.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)); while (v.lengthSq() > 1 || v.lengthSq() < 1e-4); return v.normalize(); };
const rndIn = (v = new V3()) => { do v.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)); while (v.lengthSq() > 1); return v; };
const _a = new V3(), _b = new V3(), _c = new V3(), _d = new V3();

// ───────────────────────── 렌더러 / 장면 ─────────────────────────
const canvas = $('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 40000);

const sunLight = new THREE.PointLight(0xfff2e4, 5.2, 0, 0); scene.add(sunLight);
scene.add(new THREE.AmbientLight(0x5060a0, 0.18));
const flashLight = new THREE.PointLight(0xffa860, 0, 0, 2); scene.add(flashLight);

{
  const skyScene = new THREE.Scene();
  skyScene.add(new THREE.Mesh(new THREE.SphereGeometry(20000, 64, 32), S.makeSkyMaterial()));
  const cubeRT = new THREE.WebGLCubeRenderTarget(512, { type: THREE.HalfFloatType });
  new THREE.CubeCamera(1, 30000, cubeRT).update(renderer, skyScene);
  scene.background = cubeRT.texture;
}
const starMat = S.makeStarfieldMaterial();
{
  const N = 7000, p = new Float32Array(N * 3), c = new Float32Array(N * 3), s = new Float32Array(N), ph = new Float32Array(N);
  const v = new V3();
  for (let i = 0; i < N; i++) {
    rndUnit(v);
    if (Math.random() < .35) { v.y *= .25; v.normalize(); } // 은하수 띠 쪽에 몰리게
    v.multiplyScalar(18000); p.set([v.x, v.y, v.z], i * 3);
    const t = Math.random(), b = Math.pow(Math.random(), 6) * 2.5 + .25;
    const col = t < .2 ? [.7, .8, 1.2] : t < .75 ? [1, .97, .92] : t < .92 ? [1.1, .85, .6] : [1.2, .6, .45];
    c.set(col.map(x => x * b), i * 3); s[i] = rand(1.2, 3.2) * (b > 1.2 ? 1.6 : 1); ph[i] = Math.random();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aColor', new THREE.BufferAttribute(c, 3));
  g.setAttribute('aSize', new THREE.BufferAttribute(s, 1)); g.setAttribute('aPhase', new THREE.BufferAttribute(ph, 1));
  var starfield = new THREE.Points(g, starMat); starfield.frustumCulled = false; starfield.renderOrder = -9; scene.add(starfield);
}
// 실제 은하수 전천 사진 (큐브맵) — 파란 색조를 보정하고 은하 중심이 기본 시점에 보이도록 회전
const milkyMat = new THREE.ShaderMaterial({
  uniforms: { tSky: { value: null }, uRot: { value: new THREE.Matrix3() }, uGain: { value: 1.5 } },
  vertexShader: `varying vec3 vDir;void main(){vDir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader: /* glsl */`
uniform samplerCube tSky;uniform mat3 uRot;uniform float uGain;varying vec3 vDir;
void main(){
  vec3 c=textureCube(tSky,normalize(uRot*vDir)).rgb;
  float l=dot(c,vec3(.3,.5,.2));
  c=mix(vec3(l),c,.5)*vec3(1.16,1.,.8);
  c=pow(c,vec3(1.08))*uGain;
  gl_FragColor=vec4(c,1.);
}`,
  side: THREE.BackSide, depthWrite: false,
});
const milky = new THREE.Mesh(new THREE.BoxGeometry(30000, 30000, 30000), milkyMat);
milky.visible = false; milky.renderOrder = -10; milky.frustumCulled = false; scene.add(milky);
function orientSky(roll) {
  const B = new V3(-.619, .785, .031).normalize(), T = new V3(-.62, -.12, -.78).normalize();
  const q = new THREE.Quaternion().setFromAxisAngle(T, roll).multiply(new THREE.Quaternion().setFromUnitVectors(B, T));
  milkyMat.uniforms.uRot.value.setFromMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(q.invert()));
}
orientSky(-1);
new THREE.CubeTextureLoader().setPath('./textures/milkyway/').load(['px', 'nx', 'py', 'ny', 'pz', 'nz'].map(f => `dark-s_${f}.jpg`), (t) => {
  t.colorSpace = THREE.SRGBColorSpace; milkyMat.uniforms.tSky.value = t; milky.visible = true; scene.background = null;
});
const glowTex = S.glowTexture();
const sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: new THREE.Color(3, 2.7, 2.3), blending: THREE.AdditiveBlending, depthWrite: false }));
sunSprite.scale.setScalar(1400); scene.add(sunSprite);
const DEFAULT_LIGHT = new V3(2600, 700, 1500);

// 후처리
const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
const composer = new EffectComposer(renderer, rt);
composer.addPass(new RenderPass(scene, camera));
const lensPass = new ShaderPass(S.LensShader); lensPass.enabled = false; composer.addPass(lensPass);
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.75, 0.5, 1.0); composer.addPass(bloom);
const grade = new ShaderPass(S.GradeShader); composer.addPass(grade);
composer.addPass(new OutputPass());

// 효과 시스템
const sparks = new Particles(scene, 9000, true);
const dust = new Particles(scene, 3000, false);
const fx = new Transients(scene);
const noise = new ImprovedNoise();

function rockGeo(detail, seed, bumpy = .35) {
  let g = new THREE.IcosahedronGeometry(1, detail); g.deleteAttribute('normal'); g.deleteAttribute('uv'); g = mergeVertices(g);
  const p = g.attributes.position, cols = [], v = new V3();
  const sx = rand(.75, 1.15), sy = rand(.65, 1.05), sz = rand(.8, 1.2);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    const n = noise.noise(v.x * 1.5 + seed, v.y * 1.5, v.z * 1.5) * .7 + noise.noise(v.x * 4 + seed, v.y * 4 + 3, v.z * 4) * .3 + noise.noise(v.x * 9, v.y * 9 + seed, v.z * 9) * .1;
    const r = 1 + n * bumpy;
    p.setXYZ(i, v.x * r * sx, v.y * r * sy, v.z * r * sz);
    const sh = clamp(.72 + n * .6 + rand(-.06, .06), .35, 1.1); cols.push(sh, sh, sh);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  g.computeVertexNormals(); return g;
}
function sphereGeo(detail) { let g = new THREE.IcosahedronGeometry(1, detail); g.deleteAttribute('normal'); g.deleteAttribute('uv'); g = mergeVertices(g); g.computeVertexNormals(); return g; }
const ROCKS = Array.from({ length: 10 }, (_, i) => rockGeo(3, i * 7.31 + 1));
const PGEO_HI = sphereGeo(48), PGEO_LO = sphereGeo(18), SHELL = new THREE.IcosahedronGeometry(1, 20);
const debris = new Debris(scene, rockGeo(1, 3.3, .5), 2400);

const grid = new SpacetimeGrid(scene);
const sfx = new Sfx();

// 예상 궤도 / 새총 화살표
const predGeo = new THREE.BufferGeometry(); predGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(600 * 3), 3));
const predLine = new THREE.Points(predGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 4, sizeAttenuation: false, transparent: true, opacity: .85, depthWrite: false }));
predLine.frustumCulled = false; predLine.visible = false; scene.add(predLine);
const arrowGeo = new THREE.BufferGeometry(); arrowGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
const arrow = new THREE.Line(arrowGeo, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: .5 })); arrow.frustumCulled = false; arrow.visible = false; scene.add(arrow);
const aimRing = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 4; g.beginPath(); g.arc(64, 64, 58, 0, Math.PI * 2); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, depthTest: false, opacity: .85 }));
  sp.visible = false; sp.renderOrder = 10; scene.add(sp); return sp;
})();

// ───────────────────────── 데이터 ─────────────────────────
const PT = {
  earth: { ptype: 0, name: '지구', R: 10, M: 3000, sea: .08, atmo: [.32, .56, 1], atmoK: 1, clouds: .6, frag: [0x6a5644, 0x35622c], seed: 2.1, dot: '#3b7fd0' },
  mars: { ptype: 1, name: '화성', R: 7, M: 900, atmo: [.95, .55, .35], atmoK: .4, frag: [0x8a4a2c, 0x5a2c18], dot: '#c0603a' },
  moon: { ptype: 2, name: '달', R: 6, M: 500, frag: [0x8a8783, 0x5c5a58], dot: '#9a9894' },
  gas: { ptype: 3, name: '가스 거인', R: 22, M: 16000, atmo: [.95, .8, .6], atmoK: .6, c: [[.85, .72, .55], [.6, .4, .27], [.96, .93, .86]], frag: [0xb08860, 0x6a4a30], dot: '#c9a27a' },
  icegiant: { ptype: 3, name: '얼음 거인', R: 16, M: 9000, atmo: [.4, .65, 1], atmoK: .8, c: [[.28, .48, .85], [.17, .3, .66], [.62, .8, .97]], frag: [0x4a70b0, 0x203a70], dot: '#4a78d0' },
  lava: { ptype: 4, name: '용암 행성', R: 8.5, M: 2200, atmo: [1, .45, .2], atmoK: .55, frag: [0x2a1f1c, 0x5a1a08], dot: '#e0501a' },
  ice: { ptype: 5, name: '얼음 행성', R: 9, M: 2000, atmo: [.6, .85, 1], atmoK: .55, clouds: .64, cloudCol: [.9, .95, 1], frag: [0xcfe4f0, 0x7fa8c4], dot: '#bfe2f5' },
};

const ITEMS = [
  { id: 'meteor', name: '유성', kind: 'rock', R: .25, M: .002, col: 0xb8b0a4, th: 'radial-gradient(circle at 35% 30%,#eee 0,#b9b2a6 35%,#5a544c 100%)', sz: .5 },
  { id: 'asteroid', name: '소행성', kind: 'rock', R: .7, M: .05, col: 0x8a7a68, th: 'radial-gradient(circle at 35% 30%,#c9b49a 0,#7a6652 45%,#2c241c 100%)', sz: .75 },
  { id: 'iron', name: '철질 운석', kind: 'rock', R: .75, M: .3, col: 0x70747e, metal: true, th: 'radial-gradient(circle at 35% 30%,#fff 0,#8a93a3 30%,#3a3f4a 75%,#111 100%)', sz: .75 },
  { id: 'comet', name: '혜성', kind: 'comet', R: .9, M: .08, col: 0xd8ecff, speedMul: 1.4, th: 'radial-gradient(circle at 40% 40%,#fff 0,#bfe6ff 25%,rgba(80,160,255,.5) 55%,transparent 72%)', sz: .9 },
  { id: 'shower', name: '유성우', kind: 'shower', th: 'radial-gradient(circle at 25% 30%,#ffd08a 0 9%,transparent 11%),radial-gradient(circle at 62% 45%,#ffb060 0 12%,transparent 14%),radial-gradient(circle at 40% 72%,#ffe0a0 0 8%,transparent 10%),radial-gradient(circle at 78% 78%,#ff9a50 0 7%,transparent 9%)', sz: 1 },
  { id: 'giant', name: '거대 소행성', kind: 'rock', R: 2.2, M: 3, col: 0x7a6a5a, th: 'radial-gradient(circle at 35% 30%,#b8a48c 0,#6e5c4a 50%,#211a14 100%)', sz: .95 },
  { id: 'moon', name: '위성', kind: 'planet', preset: 'moon', R: 2.7, M: 37, th: 'radial-gradient(circle at 35% 30%,#ddd 0,#8f8d89 45%,#2b2a29 100%)', sz: 1 },
  { id: 'rogue', name: '떠돌이 행성', kind: 'planet', preset: 'mars', R: 5, M: 320, th: 'radial-gradient(circle at 35% 30%,#f0a070 0,#b4532c 45%,#3a120a 100%)', sz: 1 },
  { id: 'twin', name: '지구형 행성', kind: 'planet', preset: 'earth', R: 8, M: 1800, th: 'radial-gradient(circle at 35% 30%,#bfe 0,#3a7fd0 30%,#2f6a35 55%,#061a3a 100%)', sz: 1 },
  { id: 'gas', name: '가스 거인', kind: 'planet', preset: 'gas', R: 15, M: 9000, th: 'repeating-linear-gradient(170deg,#e2c7a0 0 6px,#a86e48 6px 10px,#f0e4cc 10px 14px)', sz: 1, round: true },
  { id: 'star', name: '항성', kind: 'star', R: 16, M: 40000, col: 0xffd7a0, th: 'radial-gradient(circle,#fff 0,#ffe7a0 30%,#ff9a30 55%,rgba(255,120,20,.3) 70%,transparent 75%)', sz: 1 },
  { id: 'bh', name: '블랙홀', kind: 'bh', M: 12000, th: 'radial-gradient(circle,#000 0 34%,#ffb060 38%,#ff5a10 46%,rgba(255,80,0,.25) 60%,transparent 70%)', sz: 1 },
];

const grad = (a, b, c) => `radial-gradient(circle at 35% 30%,${a} 0,${b} 45%,${c} 100%)`;
const BLOB_ITEMS = [
  { id: 'b_rock', name: '암석 소행성', kind: 'blob', mat: 'rock', R: 1.3, th: grad('#e2ddd4', '#8d877e', '#2c2925'), sz: .9 },
  { id: 'b_ice', name: '얼음 소행성', kind: 'blob', mat: 'ice', R: 1.3, th: grad('#ffffff', '#c6dcef', '#4f6a86'), sz: .9 },
  { id: 'b_carbon', name: '탄소질 소행성', kind: 'blob', mat: 'carbon', R: 1.4, th: grad('#6b625b', '#2e2925', '#0a0908'), sz: .9 },
  { id: 'b_basalt', name: '현무암 소행성', kind: 'blob', mat: 'basalt', R: 1.4, th: grad('#8f97a8', '#3d4250', '#0c0e14'), sz: .9 },
  { id: 'b_lava', name: '용암 덩어리', kind: 'blob', mat: 'lava', R: 1.3, heat: 1.3, th: 'radial-gradient(circle at 40% 40%,#fff1a0 0,#ffb22e 22%,#e0420c 48%,#3a0e05 80%,#120403 100%)', sz: .9 },
  { id: 'b_sand', name: '규산염 소행성', kind: 'blob', mat: 'sand', R: 1.5, th: grad('#f2dcb4', '#a8885e', '#3a2b1a'), sz: .95 },
  { id: 'b_iron', name: '금속 소행성', kind: 'blob', mat: 'iron', R: 1.1, th: 'radial-gradient(circle at 32% 28%,#fff 0,#b8bcc6 22%,#5a5e68 60%,#15171c 100%)', sz: .85 },
  { id: 'b_comet', name: '혜성 핵', kind: 'blob', mat: 'comet', R: 1.2, comet: true, th: 'radial-gradient(circle at 40% 40%,#fff 0,#cfeaff 30%,#5c8fb8 62%,rgba(60,140,255,.25) 80%,transparent 92%)', sz: 1 },
].map(i => ({ ...i, page: 0 }));
{
  const byId = Object.fromEntries(ITEMS.map(i => [i.id, i]));
  const P1 = [{ id: 'b_big', name: '미행성', kind: 'blob', mat: 'rock', R: 3.2, th: grad('#d8d2c8', '#857e74', '#221f1b'), sz: 1 },
    byId.moon, byId.rogue, byId.twin,
    { id: 'icegiant', name: '얼음 거인', kind: 'planet', preset: 'icegiant', R: 12, M: 5200, th: 'repeating-linear-gradient(175deg,#9cc4f0 0 5px,#5a86c8 5px 9px,#c6e0fa 9px 13px)', sz: 1 },
    byId.gas, byId.star, byId.bh].map(i => ({ ...i, page: 1 }));
  const P2 = ['meteor', 'asteroid', 'iron', 'comet', 'shower', 'giant'].map(id => ({ ...byId[id], page: 2 }));
  P2[1].name = '돌 운석';
  ITEMS.length = 0; ITEMS.push(...BLOB_ITEMS, ...P1, ...P2);
}
const PAGES = ['소천체', '행성 · 항성', '충돌 무기'];

// ───────────────────────── 상태 ─────────────────────────
const st = {
  bodies: [], pending: [], queue: [], simTime: 0, gMul: 1,
  speeds: [.1, .25, .5, 1, 2, 4], speedIdx: 3, paused: false,
  item: 0, page: 0, mode: 'throw', launchSpeed: 60, sizeMul: 1, gScene: 1, sandbox: false, ffBoost: 1,
  trails: true, cine: true, cineT: 0, sceneId: 'earthMoon', hits: 0, kills: 0, hq: true,
};
const G = () => st.gMul * st.gScene;
const MAXB = 140;
const cam = { target: new V3(), dist: 55, zoomT: 55, yaw: .7, pitch: .25, vy: 0, vp: 0, follow: null, shake: 0 };

// ───────────────────────── 천체 ─────────────────────────
let bid = 1;
class Body {
  constructor(o) {
    this.id = bid++; this.pos = new V3(); this.vel = new V3(); this.acc = new V3();
    this.alive = true; this.heat = 0; this.damage = 0; this.molten = 0; this.boil = 0; this.atmoLoss = 0;
    this.group = 0; this.ghostUntil = 0; this.noMergeUntil = 0; this.feed = 0; this.pulse = 1;
    this.spinAxis = rndUnit().lerp(new V3(0, 1, 0), .85).normalize(); this.spinRate = rand(.4, 2);
    Object.assign(this, o);
    this.cr = this.kind === 'bh' ? this.radius * 1.6 : this.radius;
  }
}

function makePlanet(key, R, M, o = {}) {
  const pr = PT[key]; R = R ?? pr.R; M = M ?? pr.M;
  const obj = new THREE.Group();
  const mat = S.makePlanetMaterial(pr, R);
  const gas = pr.ptype === 3;
  const geo = gas ? PGEO_HI : (R >= 5 ? PGEO_HI : PGEO_LO).clone();
  const surf = new THREE.Mesh(geo, mat); obj.add(surf); obj.scale.setScalar(R);
  const b = new Body({ kind: 'planet', name: o.name || pr.name, preset: key, pr, ptype: pr.ptype, mass: M, radius: R, breakable: !gas, obj, surf, mat, craters: [], ownGeo: !gas });
  b.spinRate = o.spin ?? rand(.03, .08); b.spinAxis.set(rand(-.25, .25), 1, rand(-.25, .25)).normalize();
  if (pr.clouds) { b.clouds = new THREE.Mesh(SHELL, S.makeCloudMaterial(pr, mat)); b.clouds.scale.setScalar(1.012); surf.add(b.clouds); }
  if (pr.atmoK) { b.atmo = new THREE.Mesh(SHELL, S.makeAtmoMaterial(pr)); b.atmoScale = gas ? 1.06 : 1.1; b.atmo.scale.setScalar(b.atmoScale); b.atmo.renderOrder = 1; obj.add(b.atmo); }
  return b;
}

function rockMat(color, metal, rough = .9) {
  return S.addHeat(new THREE.MeshStandardMaterial({ color, roughness: metal ? .38 : rough, metalness: metal ? .8 : .03, vertexColors: true }), false);
}
function makeRock(kind, R, M, color, o = {}) {
  const obj = new THREE.Group();
  const mat = rockMat(color, o.metal);
  const mesh = new THREE.Mesh(ROCKS[(Math.random() * ROCKS.length) | 0], mat); obj.add(mesh);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: kind === 'comet' ? new THREE.Color(.5, .8, 1.6) : new THREE.Color(2.4, 1.1, .4), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
  glow.scale.setScalar(kind === 'comet' ? 9 : 5); obj.add(glow);
  obj.scale.setScalar(R);
  return new Body({ kind, name: o.name || '소행성', mass: M, radius: R, obj, mesh, mat, glow, color: new THREE.Color(color), metal: o.metal, comet: kind === 'comet' });
}
function makeStar(R, M, color = 0xffd7a0) {
  const obj = new THREE.Group();
  const mat = S.makeStarMaterial(color);
  obj.add(new THREE.Mesh(PGEO_LO, mat));
  const c = new THREE.Color(color);
  const corona = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: c.clone().multiplyScalar(2.2), blending: THREE.AdditiveBlending, depthWrite: false }));
  corona.scale.setScalar(6.5); obj.add(corona);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: c.clone().multiplyScalar(.5), blending: THREE.AdditiveBlending, depthWrite: false }));
  halo.scale.setScalar(22); obj.add(halo);
  obj.scale.setScalar(R);
  return new Body({ kind: 'star', name: '항성', mass: M, radius: R, obj, mat, corona });
}
const BH_HORIZON = new THREE.SphereGeometry(1, 40, 20), BH_DISK = new THREE.RingGeometry(2.3, 9, 160, 6);
function makeBH(M) {
  const rs = M / 7500;
  const obj = new THREE.Group(), core = new THREE.Group(); obj.add(core);
  core.add(new THREE.Mesh(BH_HORIZON, new THREE.MeshBasicMaterial({ color: 0x000000 })));
  const dmat = S.makeDiskMaterial(); dmat.uniforms.uRin.value = 2.3; dmat.uniforms.uRout.value = 9;
  const disk = new THREE.Mesh(BH_DISK, dmat); disk.rotation.x = -Math.PI / 2 + rand(-.35, .35); disk.rotation.y = rand(-.3, .3); disk.renderOrder = 2;
  core.add(disk);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: new THREE.Color(1.2, .5, .15), blending: THREE.AdditiveBlending, depthWrite: false }));
  glow.scale.setScalar(14); core.add(glow);
  core.scale.setScalar(rs);
  const b = new Body({ kind: 'bh', name: '블랙홀', mass: M, radius: rs, obj, core, dmat });
  b.onAbsorb = () => { b.feed = Math.min(3, b.feed + .02); };
  return b;
}
const compOf = (m) => ({ ice: m.ice, metal: m.metal, lum: (m.c1[0] + m.c1[1] + m.c1[2]) / 3, red: m.c1[0] - m.c1[2] });
function makeBlob(mat, R, M, o = {}) {
  const m = typeof mat === 'string' ? MATS[mat] : mat;
  const obj = new THREE.Group(), bmat = makeBlobMaterial();
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), bmat); obj.add(mesh);
  const b = new Body({ kind: 'blob', name: o.name || '소행성', mass: M, radius: R, obj, mesh, mat: bmat, lobes: [makeLobe(new V3(), R, m)], hot: [], q: new THREE.Quaternion(), w: rndUnit().multiplyScalar(rand(.05, .45)), heat: o.heat || 0, comet: !!o.comet, color: new THREE.Color(...m.c1), shapeAcc: 0, comp: compOf(m) });
  buildBlob(b);
  return b;
}
function fragMat(p) {
  if (p.kind === 'blob') return p.lobes[(Math.random() * p.lobes.length) | 0].m;
  const pal = p.pr?.frag || (p.color ? [p.color.getHex(), p.color.clone().multiplyScalar(.55).getHex()] : [0x777777, 0x555555]);
  return matFromColors(pal[0], pal[1], p.comet || p.ptype === 5 ? .8 : 0, p.metal ? 1 : 0);
}
function makeFrag(parent, R, M, heat) {
  return makeBlob(fragMat(parent), R, M, { heat, name: (parent.name || '') + ' 파편' });
}
function setRadius(b, r) {
  b.radius = r; if (b.kind === 'blob') return;
  b.cr = b.kind === 'bh' ? r * 1.6 : r;
  if (b.kind === 'bh') b.core.scale.setScalar(r); else b.obj.scale.setScalar(r);
  if (b.mat?.uniforms?.uBump) b.mat.uniforms.uBump.value = r * .32;
}

function addBody(b) {
  if (st.trails && wantTrail(b)) makeTrail(b);
  scene.add(b.obj); b.obj.position.copy(b.pos);
  st.pending.push(b);
  return b;
}
function wantTrail(b) { return b.kind !== 'blob' || (st.sandbox && b.radius >= .9); }
function makeTrail(b) {
  if (b.trail) return;
  const col = b.kind === 'planet' ? (b.pr.dot || '#8af') : b.kind === 'star' ? '#ffcf70' : b.kind === 'bh' ? '#ff7a30' : b.comet ? '#9fd8ff' : b.kind === 'blob' ? '#cfc6bc' : '#ffb070';
  b.trail = new Trail(scene, col, b.kind === 'planet' || b.kind === 'star' || b.kind === 'bh' ? 220 : 120);
}
function kill(b) {
  if (!b.alive) return;
  b.alive = false;
  scene.remove(b.obj);
  if (b.trail) { b.trail.dispose(); b.trail = null; }
  if (b.ownGeo) b.surf.geometry.dispose();
  if (b.geo) b.geo.dispose();
  b.obj.traverse(o => { if (o.material) o.material.dispose(); });
}
const live = () => st.bodies.filter(b => b.alive);

// 두 천체를 공통 무게중심 원궤도에 배치
function orbit(m, c, r, incl = 0, phase = Math.random() * 6.28) {
  const rel = new V3(Math.cos(phase) * r, 0, Math.sin(phase) * r);
  const t = new V3(-Math.sin(phase), 0, Math.cos(phase));
  const q = new THREE.Quaternion().setFromAxisAngle(new V3(Math.cos(phase), 0, Math.sin(phase)), incl);
  rel.applyQuaternion(q); t.applyQuaternion(q);
  const v = Math.sqrt(G() * (c.mass + m.mass) / r), M = c.mass + m.mass;
  m.pos.copy(c.pos).add(rel);
  m.vel.copy(c.vel).addScaledVector(t, v * c.mass / M);
  c.vel.addScaledVector(t, -v * m.mass / M);
}

// ───────────────────────── 장면 ─────────────────────────
const SCENES = [
  {
    id: 'nursery', name: '☄️ 소행성 성장', ext: 45, dist: 22, sandbox: true, g: 6.5, build() {
      const a = makeBlob('rock', 1.5, 3 * 1.5 ** 3); a.pos.set(-7, .5, 1); a.vel.set(0, .1, -1.3); addBody(a);
      const b = makeBlob('rock', 1.3, 3 * 1.3 ** 3); b.pos.set(6, -.5, -1); b.vel.set(0, -.1, 1.5); addBody(b);
      const c = makeBlob('ice', 1.1, 3 * .55 * 1.1 ** 3); c.pos.set(1, 2, 10); c.vel.set(-1.1, 0, 0); addBody(c);
      return null;
    }
  },
  { id: 'empty', name: '🌌 빈 우주', ext: 45, dist: 26, sandbox: true, g: 6.5, build() { return null; } },
  { id: 'earthMoon', name: '🌍 지구와 달', ext: 110, dist: 55, build() { const e = addBody(makePlanet('earth')); const m = makePlanet('moon', 2.7, 37, { name: '달' }); orbit(m, e, 30, .1); addBody(m); return e; } },
  { id: 'earth', name: '🌎 지구', ext: 90, dist: 42, build() { return addBody(makePlanet('earth')); } },
  { id: 'mars', name: '🔴 화성', ext: 80, dist: 34, build() { const p = addBody(makePlanet('mars')); for (const [r, s] of [[13, .45], [21, .3]]) { const m = makeRock('rock', s, .01, 0x7a6a5c, { name: '위성' }); orbit(m, p, r, rand(-.1, .1)); addBody(m); } return p; } },
  { id: 'moonS', name: '🌕 달', ext: 70, dist: 30, build() { return addBody(makePlanet('moon')); } },
  { id: 'lava', name: '🌋 용암 행성', ext: 90, dist: 40, build() { return addBody(makePlanet('lava')); } },
  { id: 'ice', name: '❄️ 얼음 행성', ext: 90, dist: 42, build() { return addBody(makePlanet('ice')); } },
  {
    id: 'gas', name: '🪐 고리 가스 거인', ext: 220, dist: 120, build() {
      const g = addBody(makePlanet('gas'));
      [['moon', 2.4, 30, 42], ['ice', 3, 40, 64], ['lava', 2.6, 35, 85]].forEach(([k, R, M, r]) => { const m = makePlanet(k, R, M); orbit(m, g, r, rand(-.08, .08)); addBody(m); });
      ringDebris(g, 28, 38, 900, new THREE.Color(.8, .74, .66));
      return g;
    }
  },
  {
    id: 'binary', name: '♊ 쌍둥이 행성', ext: 120, dist: 90, build() {
      const a = addBody(makePlanet('earth')); const b = makePlanet('ice'); orbit(b, a, 48, .05); addBody(b);
      return a;
    }
  },
  {
    id: 'solar', name: '☀️ 미니 태양계', ext: 420, dist: 330, build() {
      const s = addBody(makeStar(15, 40000));
      const e = makePlanet('earth'); orbit(e, s, 140, 0); addBody(e);
      const m = makePlanet('moon', 2.7, 37, { name: '달' }); orbit(m, e, 18, .1); addBody(m);
      [['lava', 70], ['mars', 210], ['icegiant', 320]].forEach(([k, r]) => { const p = makePlanet(k); orbit(p, s, r, rand(-.05, .05)); addBody(p); });
      return e;
    }
  },
  {
    id: 'bh', name: '⚫ 블랙홀', ext: 200, dist: 120, build() {
      const h = addBody(makeBH(12000));
      const e = makePlanet('earth'); orbit(e, h, 85, .15); addBody(e);
      ringDebris(h, 30, 55, 700, new THREE.Color(.7, .6, .55), .2);
      return h;
    }
  },
];

// 고리 파편 (원궤도)
function ringDebris(c, r0, r1, n, color, tilt = 0) {
  const q = new THREE.Quaternion().setFromAxisAngle(new V3(1, 0, 0), tilt);
  for (let i = 0; i < n; i++) {
    const r = rand(r0, r1), a = rand(0, 6.28);
    const p = new V3(Math.cos(a) * r, rand(-.25, .25), Math.sin(a) * r).applyQuaternion(q).add(c.pos);
    const v = new V3(-Math.sin(a), 0, Math.cos(a)).applyQuaternion(q).multiplyScalar(Math.sqrt(G() * c.mass / r)).add(c.vel);
    debris.emit(p, v, rand(.08, .3), color.clone().multiplyScalar(rand(.7, 1.15)), 0, -1e9);
  }
}

function loadScene(id) {
  for (const b of st.bodies) kill(b); for (const b of st.pending) kill(b);
  st.bodies = []; st.pending = []; st.queue = [];
  sparks.clear(); dust.clear(); debris.clear(); fx.clear();
  st.simTime = 0; st.hits = 0; st.kills = 0;
  const sc = SCENES.find(s => s.id === id) || SCENES[0]; st.sceneId = sc.id;
  st.sandbox = !!sc.sandbox; st.gScene = sc.g || 1;
  const focus = sc.build();
  flushPending();
  cam.follow = focus || null; if (focus) cam.target.copy(focus.pos); else cam.target.set(0, 0, 0); cam.zoomT = cam.dist = sc.dist;
  setMode(st.sandbox ? 'throw' : 'launch', true);
  if (st.sandbox !== (ITEMS[st.item].page !== 2)) setPage(st.sandbox ? 0 : 2, true);
  st.ext = sc.ext;
  grid.setMode(grid.mode, sc.ext);
  document.querySelectorAll('#sceneList button').forEach(b => b.classList.toggle('on', b.dataset.id === sc.id));
}
function flushPending() { if (st.pending.length) { st.bodies.push(...st.pending); st.pending = []; } st.bodies = st.bodies.filter(b => b.alive); }

// ───────────────────────── 물리 ─────────────────────────
function gravity() {
  const bs = st.bodies, g = G(), n = bs.length;
  for (const b of bs) b.acc.set(0, 0, 0);
  for (let i = 0; i < n; i++) {
    const a = bs[i]; if (!a.alive) continue;
    for (let j = i + 1; j < n; j++) {
      const b = bs[j]; if (!b.alive) continue;
      const dx = b.pos.x - a.pos.x, dy = b.pos.y - a.pos.y, dz = b.pos.z - a.pos.z;
      const d2 = dx * dx + dy * dy + dz * dz, rr = a.radius + b.radius;
      // 겹치면 균일구 내부 중력(선형)으로 바꿔 특이점 방지
      const inv = d2 < rr * rr ? g / (rr * rr * rr) : g / (d2 * Math.sqrt(d2));
      a.acc.x += dx * inv * b.mass; a.acc.y += dy * inv * b.mass; a.acc.z += dz * inv * b.mass;
      b.acc.x -= dx * inv * a.mass; b.acc.y -= dy * inv * a.mass; b.acc.z -= dz * inv * a.mass;
    }
  }
}
function step(h) {
  gravity();
  for (const b of st.bodies) { if (!b.alive) continue; b.vel.addScaledVector(b.acc, h); b.pos.addScaledVector(b.vel, h); }
  const bs = st.bodies, n = bs.length;
  for (let i = 0; i < n; i++) {
    const a = bs[i];
    for (let j = i + 1; j < n; j++) {
      if (!a.alive) break;
      const b = bs[j]; if (!b.alive) continue;
      if (a.group && a.group === b.group && (st.simTime < a.ghostUntil || st.simTime < b.ghostUntil)) continue;
      const rr = a.cr + b.cr;
      if (a.pos.distanceToSquared(b.pos) < rr * rr) { CONTACT.ok = false; if ((a.kind !== 'blob' && b.kind !== 'blob') || blobNarrow(a, b)) resolve(a, b); }
    }
  }
  flushPending();
}

const _n = new V3(), _vr = new V3();
function resolve(a, b) {
  if (a.kind === 'bh' || b.kind === 'bh') { const h = (a.kind === 'bh' && (b.kind !== 'bh' || a.mass >= b.mass)) ? a : b; return absorb(h, h === a ? b : a); }
  if (a.kind === 'star' || b.kind === 'star') { const s = (a.kind === 'star' && (b.kind !== 'star' || a.mass >= b.mass)) ? a : b; return absorb(s, s === a ? b : a); }
  if (a.kind === 'blob' || b.kind === 'blob') {
    const bl = a.kind === 'blob' ? a : b, o = bl === a ? b : a;
    if (o.kind !== 'planet' || bl.mass >= o.mass) return blobHit(a.mass >= b.mass ? a : b, a.mass >= b.mass ? b : a);
  }
  let big = a.mass >= b.mass ? a : b, sm = big === a ? b : a;
  if (sm.kind === 'planet' && big.kind !== 'planet') { const t = big; big = sm; sm = t; } // 행성을 표적으로
  const n = _n.subVectors(sm.pos, big.pos).normalize();
  const vrel = _vr.subVectors(sm.vel, big.vel);
  const mu = big.mass * sm.mass / (big.mass + sm.mass);
  const KE = .5 * mu * vrel.lengthSq();
  if (big.kind === 'planet') {
    if (big.ptype === 3) return gasHit(big, sm, KE, n.clone(), vrel.clone());
    return planetHit(big, sm, KE, n.clone(), vrel.clone());
  }
  return smallHit(big, sm, KE, n.clone(), vrel.clone());
}

const bindingE = (b) => .6 * G() * b.mass * b.mass / b.radius;
const density = (b) => b.mass / (b.radius ** 3);

function planetHit(P, imp, KE, n, vrel) {
  st.hits++;
  const U = bindingE(P);
  if (imp.kind === 'planet' && imp.mass > .25 * P.mass) {
    const U2 = U + (imp.ptype === 3 ? 0 : bindingE(imp));
    if (KE > .3 * U2 && imp.ptype !== 3) return shatter(P, imp, KE, U2, n, true);
    return mergePlanets(P, imp, n, KE, U);
  }
  const ratio = KE / U;
  P.damage += ratio;
  const contact = P.pos.clone().addScaledVector(n, P.radius);
  if (P.breakable && (ratio > .25 || (P.damage > .6 && ratio > .003))) return shatter(P, imp, KE, U, n, false);
  const M = P.mass + imp.mass;
  P.vel.multiplyScalar(P.mass).addScaledVector(imp.vel, imp.mass).divideScalar(M); P.mass = M;
  if (st.sandbox) setRadius(P, Math.cbrt(P.radius ** 3 + imp.radius ** 3));
  retarget(imp, P);
  kill(imp);
  const theta = clamp(1.7 * Math.pow(ratio, .3), .02, 1.25);
  addCrater(P, n, theta);
  impactFx(contact, n, KE, theta * P.radius, P, vrel, imp);
  if (ratio > .02) giantImpact(P, ratio, contact, n, imp);
}

function giantImpact(P, ratio, contact, n, imp) {
  P.molten = Math.min(1.6, P.molten + ratio * 6);
  P.atmoLoss = Math.min(1, P.atmoLoss + ratio * 4);
  if (P.ptype === 0) P.boil = Math.min(1, P.boil + ratio * 5);
  const k = Math.min(9, 2 + Math.floor(ratio * 45));
  const ejM = imp.mass * .35 + P.mass * ratio * .04, rho = density(P), g = G();
  const gid = bid++;
  const vc = Math.sqrt(g * P.mass / P.radius);
  for (let i = 0; i < k && liveCount() < MAXB; i++) {
    const m = ejM / k * rand(.4, 1.6), r = Math.cbrt(m / rho);
    const t = _a.crossVectors(n, rndUnit(_b)).normalize();
    const dir = n.clone().multiplyScalar(rand(.5, 1)).addScaledVector(t, rand(.4, 1)).normalize();
    const f = makeFrag(P, r, m, 1);
    f.pos.copy(contact).addScaledVector(dir, r * 1.5 + 1);
    f.vel.copy(P.vel).addScaledVector(dir, vc * rand(.75, 1.3));
    f.group = gid; f.ghostUntil = st.simTime + .5;
    addBody(f);
  }
  P.mass -= ejM * .6;
  toast(ratio > .08 ? '💥 거대 충돌! 지표가 녹아내립니다' : '💥 대형 충돌!');
  cine(ratio > .08 ? 1.6 : .9);
}

// 행성 하나(또는 둘)를 파편으로 분쇄
function fragmentBody(X, vcm, ex, blast, gid, ghost, nMax, heat = 1) {
  const rho = density(X);
  let N = Math.min(nMax, Math.max(2, MAXB - liveCount()));
  const w = Array.from({ length: N }, () => Math.pow(Math.random(), 2.2) + .04), sw = w.reduce((s, x) => s + x, 0);
  const out = [];
  for (let i = 0; i < N; i++) {
    const m = X.mass * w[i] / sw * .82, r = Math.cbrt(m / rho) * .95;
    if (r < .22) continue;
    const f = makeFrag(X, r, m, heat);
    f.pos.copy(X.pos).addScaledVector(rndIn(_a), Math.max(0, X.radius - r) * .9);
    const dir = _b.subVectors(f.pos, blast).normalize();
    f.vel.copy(vcm).addScaledVector(dir, ex * rand(.55, 1.35)).addScaledVector(rndUnit(_c), ex * .15);
    f.group = gid; f.ghostUntil = st.simTime + ghost;
    f.spinRate = rand(.1, .9);
    addBody(f); out.push(f);
  }
  // 나머지 질량은 작은 파편 + 불꽃으로
  const col = new THREE.Color(), fm = fragMat(X), pal = [new THREE.Color(...fm.c1).getHex(), new THREE.Color(...fm.c2).getHex()];
  const nd = clamp(X.radius * 45, 10, 650);
  for (let i = 0; i < nd; i++) {
    col.set(pal[i & 1]).multiplyScalar(rand(.7, 1.2));
    const p = _a.copy(X.pos).addScaledVector(rndIn(_c), X.radius * .9);
    const v = _d.subVectors(p, blast).normalize().multiplyScalar(ex * rand(.4, 1.8)).add(vcm).addScaledVector(rndUnit(_c), ex * .3);
    debris.emit(p, v, X.radius * rand(.012, .06), col, rand(.4, 1));
  }
  return out;
}

function shatter(P, imp, KE, U, n, pair) {
  const M = P.mass + imp.mass;
  const vcm = new V3().copy(P.vel).multiplyScalar(P.mass).addScaledVector(imp.vel, imp.mass).divideScalar(M);
  const vesc = Math.sqrt(2 * G() * M / P.radius);
  const ex = clamp(Math.sqrt(2 * Math.max(KE - U, .3 * U) / M), vesc * .85, vesc * 5);
  const contact = P.pos.clone().addScaledVector(n, P.radius);
  const blast = P.pos.clone().addScaledVector(n, P.radius * .45);
  const gid = bid++;
  const center = P.pos.clone(), R = P.radius, pr = P;
  fragmentBody(P, vcm, ex, blast, gid, .5, clamp(Math.round(8 + P.radius * 1.8), 8, 30));
  if (pair) fragmentBody(imp, vcm, ex, blast, gid, .5, clamp(Math.round(6 + imp.radius * 1.4), 6, 20));
  retarget(P, vcm); if (pair) retarget(imp, vcm);
  kill(P); kill(imp);
  st.kills += pair ? 2 : 1;
  shatterFx(center, contact, n, R, ex, vcm, pr);
  toast(pair ? `☠ 두 행성이 동시에 파괴되었습니다!` : `☠ ${P.name} 파괴!`);
}

function tidal(P, B) {
  const ex = Math.sqrt(G() * P.mass / P.radius) * .22;
  const gid = bid++;
  if (P.ptype === 3) {
    // 가스 행성: 가스 흐름으로 찢김
    const c = new THREE.Color(...P.pr.c[0]);
    for (let i = 0; i < 2200; i++) {
      const p = _a.copy(P.pos).addScaledVector(rndIn(_c), P.radius);
      const v = _b.copy(P.vel).addScaledVector(rndUnit(_c), ex * rand(.2, 1.5));
      sparks.emit(p, v, rand(8, 25), P.radius * rand(.15, .4), c.r * .5, c.g * .5, c.b * .5, .6, P_GRAV | P_COLLIDE);
    }
  } else {
    const fr = fragmentBody(P, P.vel, ex, P.pos, gid, 2, clamp(Math.round(6 + P.radius * 1.5), 6, 22));
    for (const f of fr) { f.noMergeUntil = st.simTime + 10; f.heat = .5; }
  }
  retarget(P, P.vel);
  kill(P); st.kills++;
  fx.flash(P.pos, P.radius * 3, new THREE.Color(1, .6, .3), 1);
  toast(`🌀 조석력이 ${P.name}을(를) 찢어 놓았습니다`);
  sfx.shatter(); cine(1.2);
}

function mergePlanets(P, Q, n, KE, U) {
  const M = P.mass + Q.mass;
  P.vel.multiplyScalar(P.mass).addScaledVector(Q.vel, Q.mass).divideScalar(M);
  P.mass = M; setRadius(P, Math.cbrt(P.radius ** 3 + Q.radius ** 3));
  P.molten = 1.6; P.atmoLoss = Math.min(1, P.atmoLoss + .6); P.boil = 1; P.damage += KE / U;
  const contact = P.pos.clone().addScaledVector(n, P.radius);
  retarget(Q, P);
  kill(Q);
  addCrater(P, n, 1.1);
  impactFx(contact, n, KE, P.radius * 1.2, P, n, Q);
  toast(P.ptype === 3 ? `🌀 ${P.name}이(가) ${Q.name}을(를) 삼켰습니다` : '🌋 두 행성이 하나로 합쳐졌습니다');
  cine(1.6);
}

function gasHit(Gp, imp, KE, n, vrel) {
  st.hits++;
  if (imp.kind === 'planet' && imp.mass > .25 * Gp.mass) return mergePlanets(Gp, imp, n, KE, bindingE(Gp));
  const M = Gp.mass + imp.mass;
  Gp.vel.multiplyScalar(Gp.mass).addScaledVector(imp.vel, imp.mass).divideScalar(M); Gp.mass = M;
  const ratio = KE / bindingE(Gp);
  const theta = clamp(1.9 * Math.pow(ratio, .3), .03, 1);
  retarget(imp, Gp);
  kill(imp);
  addCrater(Gp, n, theta);
  const contact = Gp.pos.clone().addScaledVector(n, Gp.radius);
  const pw = clamp(Math.log10(KE + 1) / 6, 0, 1), r = theta * Gp.radius;
  fx.flash(contact, r * 5 + 2, new THREE.Color(1, .75, .45), .5 + pw);
  fx.ring(contact.clone().addScaledVector(n, .1), n, r * .4, r * 4 + 3, new THREE.Color(1, .6, .3), 1.2 + pw);
  const vp = Math.sqrt(G() * Gp.mass / Gp.radius) * .45;
  for (let i = 0; i < 60 + r * 120 && i < 1500; i++) {
    const d = _a.copy(n).addScaledVector(rndUnit(_b), .45).normalize();
    sparks.emit(contact, _c.copy(Gp.vel).addScaledVector(d, vp * rand(.15, 1)), rand(1.5, 4), rand(.3, .9) * (1 + r * .15), 1, .8, .5, 1, P_GRAV | P_HOT | P_COLLIDE);
  }
  for (let i = 0; i < 20 + r * 20 && i < 200; i++) dust.emit(contact, _c.copy(Gp.vel).addScaledVector(_a.copy(n).addScaledVector(rndUnit(_b), .6), rand(1, 4)), rand(3, 7), r * rand(.4, .9) + .5, .16, .1, .07, .85, P_DRAG | P_GROW);
  flashAt(contact, pw); sfx.impact(pw, near(contact)); shake(pw * near(contact));
}

function smallHit(big, sm, KE, n, vrel) {
  const vn = vrel.dot(n);
  if (vn > 0) return; // 이미 멀어지는 중
  const g = G(), speed = vrel.length();
  const vesc = Math.sqrt(2 * g * (big.mass + sm.mass) / (big.radius + sm.radius));
  const mergeOk = st.simTime > big.noMergeUntil && st.simTime > sm.noMergeUntil;
  if (mergeOk && speed < vesc * 1.3 && (big.kind === 'frag' || sm.kind === 'frag')) return mergeSmall(big, sm);
  if (speed > 6 + vesc * 2.5) {
    // 작은 쪽 부서짐
    st.hits++;
    const contact = sm.pos.clone().addScaledVector(n, -sm.radius);
    const j = sm.mass * .6;
    big.vel.addScaledVector(vrel, j / big.mass * .5);
    crumble(sm, contact);
    if (KE > bindingE(big) * 30 && big.radius < 4) crumble(big, contact);
    return;
  }
  // 비탄성 충돌
  const e = .3, inv = 1 / big.mass + 1 / sm.mass;
  const J = -(1 + e) * vn / inv;
  sm.vel.addScaledVector(n, J / sm.mass); big.vel.addScaledVector(n, -J / big.mass);
  const pen = big.cr + sm.cr - big.pos.distanceTo(sm.pos);
  if (pen > 0) { sm.pos.addScaledVector(n, pen * big.mass / (big.mass + sm.mass)); big.pos.addScaledVector(n, -pen * sm.mass / (big.mass + sm.mass)); }
  if (speed > 2) {
    const c = sm.pos.clone().addScaledVector(n, -sm.radius);
    for (let i = 0; i < 6 + speed; i++) sparks.emit(c, _a.copy(big.vel).addScaledVector(rndUnit(_b), speed * rand(.1, .5)), rand(.3, .8), rand(.15, .35), 1, .7, .4, 1, P_HOT);
  }
}
function mergeSmall(big, sm) {
  const M = big.mass + sm.mass;
  big.vel.multiplyScalar(big.mass).addScaledVector(sm.vel, sm.mass).divideScalar(M);
  big.pos.multiplyScalar(big.mass).addScaledVector(sm.pos, sm.mass).divideScalar(M);
  big.mass = M; big.heat = Math.max(big.heat, sm.heat, .25);
  setRadius(big, Math.cbrt(big.radius ** 3 + sm.radius ** 3));
  retarget(sm, big);
  kill(sm);
}
function crumble(b, at) {
  const n = clamp(Math.round(b.radius * 22), 4, 80), col = b.color || new THREE.Color(.5, .5, .5);
  for (let i = 0; i < n; i++) {
    const p = _a.copy(b.pos).addScaledVector(rndIn(_c), b.radius);
    debris.emit(p, _d.copy(b.vel).addScaledVector(rndUnit(_c), rand(1, 6) + b.vel.length() * .1), b.radius * rand(.1, .3), col.clone().multiplyScalar(rand(.7, 1.2)), Math.max(b.heat, .6));
  }
  for (let i = 0; i < 25 + n; i++) sparks.emit(at, _a.copy(b.vel).multiplyScalar(.3).addScaledVector(rndUnit(_b), rand(2, 12)), rand(.4, 1.2), rand(.2, .5), 1, .75, .45, 1, P_HOT);
  fx.flash(at, b.radius * 4 + 1, new THREE.Color(1, .7, .4), .3);
  sfx.impact(.15, near(at));
  retarget(b, b.vel);
  kill(b);
}

// ───── 덩어리 합체 / 분쇄 ─────
function blobHit(S0, O0) {
  const S = S0.kind === 'blob' ? S0 : O0, O = S === S0 ? O0 : S0;
  const M = S.mass + O.mass, g = G();
  const vrel = new V3().subVectors(O.vel, S.vel);
  const KE = .5 * (S.mass * O.mass / M) * vrel.lengthSq(), Q = KE / M;
  const Rm = Math.cbrt(S.radius ** 3 + O.radius ** 3);
  const contact = CONTACT.ok ? CONTACT.p.clone() : S.pos.clone().lerp(O.pos, S.radius / (S.radius + O.radius));
  if (st.simTime < S.noMergeUntil || st.simTime < O.noMergeUntil) {
    const big = S.mass >= O.mass ? S : O, sm = big === S ? O : S;
    return smallHit(big, sm, KE, new V3().subVectors(sm.pos, big.pos).normalize(), new V3().subVectors(sm.vel, big.vel));
  }
  const Qcrit = 260 + 1.2 * g * M / Rm;
  if (Q > Qcrit && O.mass > S.mass * .02) return blobShatter(S, O, KE, Q, Qcrit, contact);
  st.hits++;
  const com = new V3().copy(S.pos).multiplyScalar(S.mass).addScaledVector(O.pos, O.mass).divideScalar(M);
  const vcm = new V3().copy(S.vel).multiplyScalar(S.mass).addScaledVector(O.vel, O.mass).divideScalar(M);
  // 각운동량 보존 → 합쳐진 덩어리의 자전
  const L = new V3(); let Inew = 0;
  for (const X of [S, O]) {
    const r = new V3().subVectors(X.pos, com), v = new V3().subVectors(X.vel, vcm), I = .4 * X.mass * X.radius ** 2;
    L.add(r.clone().cross(v).multiplyScalar(X.mass)); if (X.w) L.addScaledVector(X.w, I);
    Inew += I + X.mass * r.lengthSq();
  }
  const oc = O.comp || compOf(fragMat(O));
  for (const k in S.comp) S.comp[k] = (S.comp[k] * S.mass + oc[k] * O.mass) / M;
  mergeShape(S, O, com, contact, Math.min(S.radius, O.radius) * 1.15 + .2, Math.min(1.6, .2 + Q / 12), st.simTime, fragMat);
  S.heat = Math.min(1.6, (S.heat * S.mass + (O.heat || 0) * O.mass) / M + Math.max(0, Q - 25) / 110 + (O.kind === 'planet' ? O.molten * .5 + .5 : 0));
  S.comet = S.comet && (!O.mass || O.comet || O.mass < S.mass * .3);
  S.w.copy(L.divideScalar(Inew || 1));
  S.pos.copy(com); S.vel.copy(vcm); S.mass = M; S.radius = Rm;
  if (O.kind === 'planet') toast(`🌋 ${O.name}이(가) 삼켜져 녹아내립니다`);
  retarget(O, S); kill(O);
  buildBlob(S); syncHot(S);
  S.obj.position.copy(S.pos); S.mesh.quaternion.copy(S.q);
  mergeFx(contact, Q, KE, Math.min(S.radius, O.radius), S);
}
let mergeToastT = 0;
function mergeFx(p, Q, KE, rs, S) {
  const pw = clamp(Math.log10(KE + 1) / 6, 0, 1), vs = Math.sqrt(Q) * .8 + 1;
  const ns = clamp(Math.round(8 + Q * 1.2 + rs * 14), 8, 700);
  for (let i = 0; i < ns; i++) sparks.emit(p, _a.copy(S.vel).addScaledVector(rndUnit(_b), vs * rand(.2, 1.2)), rand(.4, 1.6), rand(.08, .25) * (1 + rs * .3), 1, .7, .4, .8, P_HOT | P_GRAV);
  const out = new V3().subVectors(p, S.pos).normalize(), m = S.lobes[0].m;
  const nd = clamp(Math.round(Q * .25 + rs * 4), 2, 90), col = new THREE.Color();
  for (let i = 0; i < nd; i++) {
    const d = _a.copy(out).addScaledVector(rndUnit(_b), .8).normalize();
    col.setRGB(...(i & 1 ? m.c1 : m.c2)).multiplyScalar(rand(.8, 1.2));
    debris.emit(_c.copy(S.pos).addScaledVector(d, S.cr * 1.04), _d.copy(S.vel).addScaledVector(d, vs * rand(.3, 1) + 1), rs * rand(.05, .16) + .03, col, rand(.2, .8) * Math.min(1, Q / 40));
  }
  if (Q > 6) for (let i = 0; i < clamp(Q * .6, 3, 120); i++) dust.emit(p, _a.copy(S.vel).addScaledVector(rndUnit(_b), rand(.5, 2.5) * (1 + rs * .3)), rand(2, 5), rs * rand(.4, 1) + .2, .2, .18, .17, .45, P_DRAG | P_GROW);
  if (Q > 18) fx.flash(p, rs * 2 + 1, new THREE.Color(.8, .45, .2), .3 + pw * .4);
  if (Q > 60) fx.ring(p, out, rs * .5, rs * 4 + 2, new THREE.Color(1, .6, .3), 1 + pw);
  flashAt(p, pw * .6);
  const k = near(p); sfx.impact(pw * pw * 1.2 + .05, k); shake(pw * pw * k);
  if (Q > 120) { cine(.8); if (st.simTime - mergeToastT > 4) { mergeToastT = st.simTime; toast('🔥 충돌열로 녹아내립니다'); } }
}
function blobShatter(S, O, KE, Q, Qcrit, contact) {
  st.hits++;
  const M = S.mass + O.mass, Rm = Math.cbrt(S.radius ** 3 + O.radius ** 3);
  const vcm = new V3().copy(S.vel).multiplyScalar(S.mass).addScaledVector(O.vel, O.mass).divideScalar(M);
  const ex = Math.sqrt(2 * Math.max(Q - Qcrit * .5, Q * .25)) * .7, gid = bid++, heat = Math.min(1.4, .3 + Q / 150);
  for (const X of [S, O]) fragmentBody(X, vcm, ex, contact, gid, .5, clamp(Math.round(X.radius * 2.2), 1, 12), heat);
  for (const X of [S, O]) { retarget(X, vcm); kill(X); }
  fx.flash(contact, Rm * 3, new THREE.Color(.9, .5, .22), .7);
  fx.shell(contact, Rm * .5, Rm * 4, new THREE.Color(.7, .4, .18), 1.4, vcm);
  for (let i = 0; i < 80 + Math.min(Rm, 6) * 60; i++) sparks.emit(contact, _a.copy(vcm).addScaledVector(rndUnit(_b), ex * rand(.2, 1.6)), rand(.6, 2.5), rand(.15, .45), 1, .65, .35, .6, P_HOT | P_GRAV);
  flashAt(contact, .8); sfx.impact(.85, near(contact)); shake(near(contact) * 1.2);
  if (Rm > 2.5) { toast('💥 충돌로 산산조각!'); cine(1); }
}
// 성장: 원시 행성 → 행성 → 항성
const PLANET_M = 400, STAR_M = 25000;
function growth() {
  for (const b of st.bodies) {
    if (!b.alive) continue;
    if (b.kind === 'blob' && b.mass >= PLANET_M && b.lobes.length === 1 && b.lobes[0].c.lengthSq() < .02 && b.heat < .9) toPlanet(b);
    else if (b.kind === 'planet' && b.mass >= STAR_M) toStar(b);
  }
  flushPending();
}
function toPlanet(b) {
  const c = b.comp;
  const key = c.ice >= .45 ? 'ice' : c.ice >= .12 ? 'earth' : c.lum < .3 ? 'lava' : c.red > .12 ? 'mars' : 'moon';
  const nm = { ice: '얼음 행성', earth: '바다 행성', lava: '화산 행성', mars: '사막 행성', moon: '암석 행성' }[key];
  const P = makePlanet(key, b.radius, b.mass, { name: '새 ' + nm });
  P.pos.copy(b.pos); P.vel.copy(b.vel); P.molten = Math.min(1.5, b.heat * 1.4 + .35);
  const wl = b.w.length(); if (wl > 1e-4) { P.spinAxis.copy(b.w).divideScalar(wl); P.spinRate = clamp(wl, .02, 1.2); }
  retarget(b, P); kill(b); addBody(P);
  fx.flash(P.pos, P.radius * 2.2, new THREE.Color(.8, .65, .45), .9);
  fx.ring(P.pos, camera.getWorldDirection(new V3()).negate(), P.radius * 1.1, P.radius * 5, new THREE.Color(.55, .75, 1), 1.6, .03);
  toast(`🌍 ${P.name} 탄생!`); sfx.whoosh(true);
}
function toStar(P) {
  const s = makeStar(P.radius * 1.35, P.mass);
  s.pos.copy(P.pos); s.vel.copy(P.vel);
  retarget(P, s); kill(P); addBody(s);
  fx.flash(s.pos, s.radius * 8, new THREE.Color(1.2, 1, .7), 2.5);
  fx.shell(s.pos, s.radius, s.radius * 12, new THREE.Color(1, .8, .5), 3.5, s.vel);
  toast('☀ 핵융합 점화! 새로운 항성 탄생'); sfx.shatter(); cine(2);
}

function absorb(A, X) {
  const M = A.mass + X.mass;
  A.vel.multiplyScalar(A.mass).addScaledVector(X.vel, X.mass).divideScalar(M);
  const big = X.mass > A.mass * .05;
  if (A.kind === 'bh') {
    A.mass = M; setRadius(A, M / 7500);
    A.feed = Math.min(3, A.feed + .4 + X.mass / A.mass * 10);
    const ax = new V3(0, 0, 1).applyQuaternion(A.core.children[1].getWorldQuaternion(new THREE.Quaternion())).normalize();
    const cnt = clamp(X.radius * 120, 40, 1500);
    for (let i = 0; i < cnt; i++) {
      const p = _a.copy(X.pos).addScaledVector(rndIn(_c), X.radius);
      const r = _b.subVectors(p, A.pos); const d = r.length() || 1;
      const t = _c.crossVectors(ax, r).normalize();
      sparks.emit(p, _d.copy(A.vel).addScaledVector(t, Math.sqrt(G() * A.mass / d) * rand(.6, .95)).addScaledVector(r, -.4 / d * 5), rand(2, 6), rand(.2, .6) * (1 + X.radius * .1), 1, .6, .3, 1, P_GRAV | P_HOT | P_COLLIDE);
    }
    if (X.kind === 'bh') { fx.shell(A.pos, A.radius * 2, A.radius * 80, new THREE.Color(.6, .7, 1), 3); toast('🌀 블랙홀 병합! 중력파 발생'); }
    else if (big || X.kind === 'planet') toast(`⚫ 블랙홀이 ${X.name}을(를) 삼켰습니다`);
    sfx.absorb();
  } else {
    // 항성
    A.mass = M; A.pulse = Math.min(2.2, A.pulse + .3 + X.mass / A.mass * 20);
    const n = _n.subVectors(X.pos, A.pos).normalize().clone();
    const c = A.pos.clone().addScaledVector(n, A.radius);
    const cnt = clamp(X.radius * 150, 30, 1800);
    const vs = Math.sqrt(G() * A.mass / A.radius);
    for (let i = 0; i < cnt; i++) {
      const d = _a.copy(n).addScaledVector(rndUnit(_b), .55).normalize();
      sparks.emit(c, _c.copy(A.vel).addScaledVector(d, vs * rand(.1, .6)), rand(1.5, 5), rand(.4, 1.4) * (1 + X.radius * .1), 1.2, .9, .5, 1, P_GRAV | P_HOT | P_COLLIDE);
    }
    fx.ring(c, n, A.radius * .1, A.radius * (.5 + X.radius * .08), new THREE.Color(1, .75, .4), 2);
    if (X.kind === 'planet' || X.kind === 'bh') toast(`☀ 항성이 ${X.name}을(를) 증발시켰습니다`);
    sfx.impact(.6, near(c));
  }
  if (X.kind === 'planet') st.kills++;
  fx.flash(X.pos, X.radius * 3 + 2, new THREE.Color(1, .7, .4), .6);
  retarget(X, A);
  kill(X);
}

// 카메라가 따라가던 천체가 사라지면 대상 교체
function retarget(dead, to) {
  if (cam.follow !== dead) return;
  if (to instanceof Body) cam.follow = to;
  else if (st.sandbox) cam.follow = null;
  else cam.follow = { ghost: true, alive: true, name: dead.name, pos: dead.pos.clone(), vel: to.clone(), radius: dead.radius, destroyed: true };
}

// ───────────────────────── 크레이터 ─────────────────────────
function addCrater(P, nWorld, theta) {
  const d = nWorld.clone().applyQuaternion(P.surf.quaternion.clone().invert()).normalize();
  P.craters.push({ d, theta, birth: st.simTime });
  if (P.craters.length > S.MAXC) P.craters.shift();
  const u = P.mat.uniforms;
  P.craters.forEach((c, i) => { u.uCraters.value[i].set(c.d.x, c.d.y, c.d.z, c.theta); u.uCBirth.value[i] = c.birth; });
  u.uCCount.value = P.craters.length;
  if (theta >= .025 && P.ptype !== 3) deform(P, d, theta);
}
function deform(P, d, theta) {
  const geo = P.surf.geometry, pos = geo.attributes.position, arr = pos.array;
  if (!P.dirs) {
    P.dirs = new Float32Array(arr.length); P.radii = new Float32Array(pos.count).fill(1);
    for (let i = 0; i < pos.count; i++) { _a.fromArray(arr, i * 3).normalize(); _a.toArray(P.dirs, i * 3); }
  }
  const depth = Math.min(theta * .22, .32), rim = depth * .35, cosLim = Math.cos(Math.min(theta * 2.2, Math.PI)), dirs = P.dirs, radii = P.radii;
  for (let i = 0; i < pos.count; i++) {
    const i3 = i * 3, c = dirs[i3] * d.x + dirs[i3 + 1] * d.y + dirs[i3 + 2] * d.z;
    if (c < cosLim) continue;
    const x = Math.acos(Math.min(1, c)) / theta;
    let dr = rim * Math.exp(-(((x - 1) / .28) ** 2));
    if (x < 1) dr -= depth * (1 - x * x);
    dr += (noise.noise(dirs[i3] * 30, dirs[i3 + 1] * 30, dirs[i3 + 2] * 30) * depth * .15) * (x < 1.3 ? 1 : 0);
    radii[i] = Math.max(.35, radii[i] + dr);
    arr[i3] = dirs[i3] * radii[i]; arr[i3 + 1] = dirs[i3 + 1] * radii[i]; arr[i3 + 2] = dirs[i3 + 2] * radii[i];
  }
  pos.needsUpdate = true; geo.computeVertexNormals();
}

// ───────────────────────── 충돌 효과 ─────────────────────────
function near(p) { return clamp(1.3 - camera.position.distanceTo(p) / (cam.dist * 3), .15, 1); }
function shake(k) { cam.shake = Math.min(2.5, cam.shake + k); }
function cine(t) { if (st.cine) st.cineT = Math.max(st.cineT, t); }
function flashAt(p, pw) {
  GU_FLASH.pos.copy(p); GU_FLASH.k = Math.max(GU_FLASH.k, .4 + pw * 3);
  flashLight.position.copy(p); flashLight.intensity = Math.max(flashLight.intensity, 400 + pw * 6000);
}
const GU_FLASH = { pos: S.GU.uFlashPos.value, k: 0 };

function impactFx(contact, n, KE, cr, P, vrel, imp) {
  const pw = clamp(Math.log10(KE + 1) / 6, 0, 1), g = G();
  const hot = new THREE.Color(1, .72, .42);
  fx.flash(contact.clone().addScaledVector(n, cr * .2), Math.min(cr * 2.2 + 1.5, P.radius * 1.1), hot.multiplyScalar(.65), .25 + pw * .5);
  if (cr > .8) fx.flash(contact, Math.min(cr * 1.2, P.radius * .8), new THREE.Color(1, .9, .8), .12);
  fx.ring(contact.clone().addScaledVector(n, .05), n, cr * .5, cr * 5 + 2, new THREE.Color(1, .65, .35), .8 + pw * 1.4, cr > 3 ? .05 : .09);
  if (cr > P.radius * .5) fx.shell(P.pos, P.radius * 1.02, P.radius * 2.4, new THREE.Color(.45, .22, .08), 2.2, P.vel);
  const vesc = Math.sqrt(2 * g * P.mass / P.radius);
  const ns = clamp(30 + cr * 90, 30, 1000);
  for (let i = 0; i < ns; i++) {
    const d = _a.copy(n).addScaledVector(rndUnit(_b), rand(.3, 1.1)).normalize();
    sparks.emit(contact, _c.copy(P.vel).addScaledVector(d, vesc * rand(.08, .75) * (.5 + pw)), rand(.8, 3.2), rand(.15, .45) * (1 + cr * .04), 1, .7, .42, .55, P_GRAV | P_HOT | P_COLLIDE);
  }
  if (imp?.metal) for (let i = 0; i < 80; i++) sparks.emit(contact, _c.copy(P.vel).addScaledVector(_a.copy(n).addScaledVector(rndUnit(_b), .8).normalize(), vesc * rand(.2, .7)), rand(.4, 1.2), rand(.1, .25), 1.6, 1.4, 1.2, 1, P_GRAV | P_HOT);
  const pal = P.pr?.frag || [0x777777, 0x555555], col = new THREE.Color();
  const nd = clamp(Math.round(cr * 22), 0, 260);
  for (let i = 0; i < nd; i++) {
    col.set(pal[i & 1]).multiplyScalar(rand(.6, 1.1));
    const d = _a.copy(n).addScaledVector(rndUnit(_b), rand(.2, .9)).normalize();
    debris.emit(_c.copy(contact).addScaledVector(n, .3), _d.copy(P.vel).addScaledVector(d, vesc * rand(.2, .95)), cr * rand(.02, .1) + .04, col, rand(.15, .65));
  }
  const dc = P.ptype === 0 && P.boil < .5 ? [.3, .29, .28] : P.ptype === 5 ? [.6, .68, .75] : P.ptype === 1 ? [.34, .18, .1] : [.2, .18, .17];
  const nu = clamp(cr * 30, 4, 220);
  for (let i = 0; i < nu; i++) {
    const d = _a.copy(n).addScaledVector(rndUnit(_b), .9).normalize();
    dust.emit(_c.copy(contact).addScaledVector(rndIn(_d), cr * .4), _d.copy(P.vel).addScaledVector(d, rand(.5, 3) * (1 + cr * .35)), rand(2.5, 7), cr * rand(.35, .9) + .3, dc[0], dc[1], dc[2], .55, P_DRAG | P_GROW);
  }
  if (imp?.comet) for (let i = 0; i < 120; i++) dust.emit(contact, _c.copy(P.vel).addScaledVector(_a.copy(n).addScaledVector(rndUnit(_b), .7), rand(2, 9)), rand(2, 5), rand(.6, 1.6), .85, .92, 1, .7, P_DRAG | P_GROW);
  if (P.atmo && P.atmoLoss < .9 && cr > .6) {
    // 대기 속 버섯구름 불덩이
    for (let i = 0; i < cr * 8 && i < 60; i++) sparks.emit(_c.copy(contact).addScaledVector(rndIn(_d), cr * .3), _a.copy(P.vel).addScaledVector(n, rand(1, 4) * (1 + cr * .3)).addScaledVector(rndUnit(_b), rand(.2, 1.5)), rand(1, 2.5), cr * rand(.12, .28), 1, .55, .25, .22, P_HOT | P_DRAG | P_GROW);
  }
  flashAt(contact, pw);
  const k = near(contact);
  sfx.impact(pw * pw * 1.3, k); shake(pw * pw * 1.6 * k);
}

function shatterFx(center, contact, n, R, ex, vcm, P) {
  fx.flash(contact, R * 3.2, new THREE.Color(.9, .5, .22), 1.4);
  fx.flash(center, R * 2.6, new THREE.Color(1.3, 1.1, .9), .3);
  fx.shell(center, R, R * 9, new THREE.Color(.8, .42, .18), 3, vcm);
  fx.shell(center, R * .8, R * 4, new THREE.Color(.7, .55, .4), 1.2, vcm);
  const ax = _a.crossVectors(n, rndUnit(_b)).normalize().clone();
  fx.ring(center, n, R, R * 14, new THREE.Color(.7, .38, .15), 3.2, .035);
  fx.ring(center, ax, R, R * 9, new THREE.Color(.45, .4, .7), 2.4, .04);
  for (let i = 0; i < 2600; i++) {
    const d = rndUnit(_b);
    sparks.emit(_a.copy(center).addScaledVector(d, R * rand(.2, 1)), _c.copy(vcm).addScaledVector(d, ex * rand(.2, 2)), rand(1.5, 6), rand(.2, .7) * (1 + R * .04), 1, .62, .32, .45, P_GRAV | P_HOT | P_COLLIDE);
  }
  const dc = P.ptype === 5 ? [.45, .52, .6] : P.ptype === 1 ? [.26, .13, .07] : [.15, .13, .12];
  for (let i = 0; i < 220; i++) {
    const d = rndUnit(_b);
    dust.emit(_a.copy(center).addScaledVector(d, R * rand(.3, 1.1)), _c.copy(vcm).addScaledVector(d, ex * rand(.08, .5)), rand(6, 14), R * rand(.25, .6), dc[0], dc[1], dc[2], .4, P_DRAG | P_GROW);
  }
  flashAt(center, 1);
  flashLight.intensity = 15000;
  sfx.shatter(); shake(2.5 * near(center)); cine(2.4);
}

// ───────────────────────── 발사 ─────────────────────────
function liveCount() { let n = st.pending.length; for (const b of st.bodies) if (b.alive) n++; return n; }
function createFromItem(it) {
  const k = st.sizeMul, R = (it.R || 1) * k, M = (it.M || 1) * k ** 3;
  if (it.kind === 'planet') return makePlanet(it.preset, R, M, { name: it.name });
  if (it.kind === 'star') return makeStar(R, M, it.col);
  if (it.kind === 'bh') return makeBH(M);
  if (it.kind === 'blob') { const m = MATS[it.mat]; return makeBlob(m, R, 3 * m.rho * R ** 3, { name: it.name, heat: it.heat || 0, comet: it.comet }); }
  const b = makeRock(it.kind, R, M, it.col, { name: it.name, metal: it.metal });
  return b;
}
function spawnProjectile(it, target, tBody, dirOverride) {
  if (liveCount() >= MAXB) { toast('천체가 너무 많아요! ↺ 로 정리하세요'); return; }
  const b = createFromItem(it);
  camera.updateMatrixWorld();
  const right = _a.setFromMatrixColumn(camera.matrixWorld, 0).clone(), up = _b.setFromMatrixColumn(camera.matrixWorld, 1).clone();
  const back = _c.subVectors(camera.position, target).normalize().clone();
  const dir = dirOverride ? dirOverride.clone() : back.addScaledVector(right, (Math.random() < .5 ? -1 : 1) * rand(.35, .75)).addScaledVector(up, rand(-.25, .4)).normalize();
  const big = it.kind === 'planet' || it.kind === 'star' || it.kind === 'bh';
  const dist = 55 + (tBody ? tBody.radius * 2.5 : 0) + b.radius * (big ? 7 : 4);
  b.pos.copy(target).addScaledVector(dir, dist);
  const speed = st.launchSpeed * (it.speedMul || 1);
  b.vel.subVectors(target, b.pos).normalize().multiplyScalar(speed);
  if (tBody) b.vel.add(tBody.vel);
  addBody(b);
  sfx.whoosh(big);
  return b;
}
function fire(sx, sy) {
  const it = ITEMS[st.item];
  const ray = rayAt(sx, sy), hit = pick(ray);
  let target, tBody;
  if (hit) { target = hit.point; tBody = hit.body; }
  else { tBody = focusBody(); target = ray.closestPointToPoint(cam.target, new V3()); }
  if (it.kind === 'shower') {
    const dir = _c.subVectors(camera.position, target).normalize().addScaledVector(_a.setFromMatrixColumn(camera.matrixWorld, 0), rand(-.8, .8)).addScaledVector(_b.setFromMatrixColumn(camera.matrixWorld, 1), rand(.1, .5)).normalize().clone();
    const rr = tBody ? tBody.radius * .8 : 5;
    for (let i = 0; i < 22; i++) {
      st.queue.push({
        t: st.simTime + i * rand(.03, .12), fn: () => {
          const tt = target.clone().addScaledVector(rndIn(_a), rr);
          spawnProjectile(ITEMS.find(x => x.id === (Math.random() < .75 ? 'meteor' : 'asteroid')), tt, tBody, dir.clone().addScaledVector(rndUnit(_b), .06).normalize());
        }
      });
    }
    st.queue.sort((a, b) => a.t - b.t);
    return;
  }
  spawnProjectile(it, target, tBody);
}
function placeOrbit(sx, sy) {
  const F = focusBody(); if (!F) return;
  const ray = rayAt(sx, sy), fwd = camera.getWorldDirection(new V3());
  const pl = new THREE.Plane().setFromNormalAndCoplanarPoint(fwd, F.pos), p = new V3();
  if (!ray.intersectPlane(pl, p)) return;
  const it = ITEMS[st.item]; if (it.kind === 'shower') return toast('유성우는 발사 모드에서 쓰세요');
  const b = createFromItem(it);
  const r = p.sub(F.pos); if (r.length() < (F.radius + b.radius) * 1.3) r.setLength((F.radius + b.radius) * 1.6);
  const t = new V3().crossVectors(fwd, r).normalize();
  const M = F.mass + b.mass, v = Math.sqrt(G() * M / r.length());
  b.pos.copy(F.pos).add(r);
  b.vel.copy(F.vel).addScaledVector(t, v * F.mass / M);
  F.vel.addScaledVector(t, -v * b.mass / M);
  addBody(b); sfx.click();
}

// 새총 예상 궤도 (주요 천체도 함께 적분)
function predict(p0, v0) {
  const srcs = live().filter(b => b.mass >= 1).sort((a, b) => b.mass - a.mass).slice(0, 10).map(b => ({ p: b.pos.clone(), v: b.vel.clone(), m: b.mass, r: b.cr, a: new V3() }));
  const p = p0.clone(), v = v0.clone(), arr = predGeo.attributes.position.array, g = G(), acc = new V3();
  let n = 0; const h = 1 / 50;
  for (let s = 0; s < 1200 && n < 600; s++) {
    for (const a of srcs) a.a.set(0, 0, 0);
    for (let i = 0; i < srcs.length; i++) for (let j = i + 1; j < srcs.length; j++) {
      const A = srcs[i], B = srcs[j]; _a.subVectors(B.p, A.p); const d2 = Math.max(_a.lengthSq(), (A.r + B.r) ** 2);
      const f = g / (d2 * Math.sqrt(d2)); A.a.addScaledVector(_a, f * B.m); B.a.addScaledVector(_a, -f * A.m);
    }
    acc.set(0, 0, 0); let hit = false;
    for (const a of srcs) { _a.subVectors(a.p, p); const d2 = _a.lengthSq(); if (d2 < a.r * a.r) hit = true; acc.addScaledVector(_a, g * a.m / (d2 * Math.sqrt(d2) + 1e-6)); }
    if (hit) break;
    for (const a of srcs) { a.v.addScaledVector(a.a, h); a.p.addScaledVector(a.v, h); }
    v.addScaledVector(acc, h); p.addScaledVector(v, h);
    if (s % 6 === 0) { p.toArray(arr, n * 3); n++; }
  }
  predGeo.attributes.position.needsUpdate = true; predGeo.setDrawRange(0, n); predLine.visible = n > 1;
}

// ───────────────────────── 입력 ─────────────────────────
const ndc = new THREE.Vector2(), raycaster = new THREE.Raycaster();
function rayAt(x, y) { ndc.set(x / innerWidth * 2 - 1, -(y / innerHeight) * 2 + 1); raycaster.setFromCamera(ndc, camera); return raycaster.ray.clone(); }
function pick(ray) {
  let best = null, bd = Infinity; const p = new V3();
  for (const b of st.bodies) {
    if (!b.alive) continue;
    const s = new THREE.Sphere(b.pos, Math.max(b.kind === 'blob' ? b.cr : b.radius, b.kind === 'bh' ? b.radius * 3 : .5));
    if (ray.intersectSphere(s, p)) { const d = p.distanceTo(ray.origin); if (d < bd) { bd = d; best = { body: b, point: p.clone() }; } }
  }
  return best;
}
function focusBody() {
  if (cam.follow && cam.follow.alive && !cam.follow.ghost) return cam.follow;
  let best = null; for (const b of st.bodies) if (b.alive && (!best || b.mass > best.mass)) best = b; return best;
}
function planeAt(x, y, F) {
  const fwd = camera.getWorldDirection(new V3());
  const pl = new THREE.Plane().setFromNormalAndCoplanarPoint(fwd, F ? F.pos : cam.target), p = new V3();
  return rayAt(x, y).intersectPlane(pl, p) ? p : null;
}

const ptrs = new Map();
let gesture = null, holdTimer = 0, autoTimer = 0, pinch = null, thr = null, lastTapT = 0;
function stopAuto() { clearTimeout(holdTimer); clearInterval(autoTimer); autoTimer = 0; }
canvas.addEventListener('pointerdown', (e) => {
  sfx.init();
  canvas.setPointerCapture(e.pointerId);
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now() });
  closePanels();
  if (ptrs.size === 2) {
    stopAuto(); thr = null; predLine.visible = arrow.visible = aimRing.visible = false;
    const [a, b] = [...ptrs.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), z: cam.zoomT, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 }; gesture = 'pinch'; return;
  }
  if (ptrs.size > 2) return;
  if (e.button === 2 || e.button === 1) { gesture = 'rotate'; return; }
  if (st.mode === 'throw') {
    const F = focusBody(); const p = planeAt(e.clientX, e.clientY, F);
    if (p) {
      gesture = 'throw'; thr = { start: p, end: p.clone(), F };
      const it = ITEMS[st.item], r = it.kind === 'bh' ? (it.M * st.sizeMul ** 3) / 7500 * 3 : (it.R || 1) * st.sizeMul;
      aimRing.position.copy(p); aimRing.scale.setScalar(Math.max(r * 2.8, cam.dist * .05)); aimRing.visible = true;
      predict(thr.start, throwVel());
      return;
    }
  }
  gesture = 'pending';
  const it = ITEMS[st.item];
  if (st.mode === 'launch' && (it.kind === 'rock' || it.kind === 'comet' || it.kind === 'shower' || it.kind === 'blob')) {
    holdTimer = setTimeout(() => {
      if (gesture !== 'pending') return;
      gesture = 'auto';
      const fireNow = () => { const q = ptrs.get(e.pointerId); if (q) fire(q.x, q.y); };
      fireNow(); autoTimer = setInterval(fireNow, it.kind === 'shower' ? 600 : 90);
    }, 380);
  }
});
canvas.addEventListener('pointermove', (e) => {
  const q = ptrs.get(e.pointerId); if (!q) return;
  const dx = e.clientX - q.x, dy = e.clientY - q.y; q.x = e.clientX; q.y = e.clientY;
  if (gesture === 'pinch' && ptrs.size === 2) {
    const [a, b] = [...ptrs.values()];
    cam.zoomT = clamp(pinch.z * pinch.d / Math.max(10, Math.hypot(a.x - b.x, a.y - b.y)), 4, 4000);
    const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
    cam.yaw -= (cx - pinch.cx) * .005; cam.pitch = clamp(cam.pitch + (cy - pinch.cy) * .005, -1.5, 1.5); pinch.cx = cx; pinch.cy = cy;
    return;
  }
  if (gesture === 'pending' && Math.hypot(e.clientX - q.sx, e.clientY - q.sy) > 7) { gesture = 'rotate'; clearTimeout(holdTimer); }
  if (gesture === 'rotate') { cam.yaw -= dx * .006; cam.pitch = clamp(cam.pitch + dy * .006, -1.5, 1.5); cam.vy = -dx * .006; cam.vp = dy * .006; }
  if (gesture === 'throw' && thr) {
    const p = planeAt(e.clientX, e.clientY, thr.F); if (!p) return;
    thr.end.copy(p);
    const v = throwVel();
    const arr = arrowGeo.attributes.position.array; thr.start.toArray(arr, 0); _a.copy(thr.start).addScaledVector(v.clone().sub(thr.F?.vel || _b.set(0, 0, 0)), .4).toArray(arr, 3);
    arrowGeo.attributes.position.needsUpdate = true; arrow.visible = true;
    predict(thr.start, v);
  }
});
function throwVel() { const v = new V3().subVectors(thr.start, thr.end).multiplyScalar(3 * st.launchSpeed / 60); if (thr.F) v.add(thr.F.vel); return v; }
function endPointer(e) {
  const q = ptrs.get(e.pointerId); if (!q) return;
  ptrs.delete(e.pointerId);
  if (gesture === 'pending' && performance.now() - q.t < 600) {
    clearTimeout(holdTimer);
    if (st.mode === 'launch') fire(e.clientX, e.clientY);
    else if (st.mode === 'orbit') placeOrbit(e.clientX, e.clientY);
  }
  if (gesture === 'throw' && thr) {
    const it = ITEMS[st.item];
    if (it.kind === 'shower') toast('유성우는 발사 모드에서 쓰세요');
    else if (liveCount() < MAXB) { const b = createFromItem(it); b.pos.copy(thr.start); b.vel.copy(throwVel()); addBody(b); sfx.whoosh(false); }
    thr = null; predLine.visible = arrow.visible = aimRing.visible = false;
  }
  stopAuto();
  if (ptrs.size === 0) gesture = null; else if (gesture === 'pinch') gesture = 'none';
}
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);
canvas.addEventListener('wheel', (e) => { e.preventDefault(); cam.zoomT = clamp(cam.zoomT * Math.exp(e.deltaY * .0012), 4, 4000); }, { passive: false });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('dblclick', (e) => { const h = pick(rayAt(e.clientX, e.clientY)); if (h) setFollow(h.body); });
function setFollow(b) { cam.follow = b; cam.zoomT = clamp(b.radius * 5 + 10, 8, 600); toast(`👁 ${b.name}`); }
addEventListener('keydown', (e) => {
  if (e.code === 'Space') { togglePause(); e.preventDefault(); }
  const n = parseInt(e.key, 10);
  if (n >= 1 && n <= 9) { const l = ITEMS.map((it, i) => [it, i]).filter(([it]) => it.page === st.page)[n - 1]; if (l) selectItem(l[1]); }
  if (e.key === 'r' || e.key === 'R') loadScene(st.sceneId);
});

// ───────────────────────── UI ─────────────────────────
const hotbar = $('hotbar');
function renderHotbar() {
  hotbar.innerHTML = '';
  const arrowBtn = (dir) => { const a = document.createElement('button'); a.className = 'parrow'; a.textContent = dir < 0 ? '‹' : '›'; a.title = '다른 천체 묶음'; a.onclick = () => setPage((st.page + dir + PAGES.length) % PAGES.length); return a; };
  hotbar.appendChild(arrowBtn(-1));
  ITEMS.forEach((it, i) => { if (it.page === st.page) hotbar.appendChild(slotEl(it, i)); });
  hotbar.appendChild(arrowBtn(1));
  markSel();
}
function slotEl(it, i) {
  const d = document.createElement('button'); d.className = 'slot'; d.title = it.name; d.dataset.i = i;
  d.innerHTML = `<div class="c"><div class="th" style="background:${it.th};transform:scale(${it.sz});${it.id === 'bh' ? 'box-shadow:0 0 14px rgba(255,120,30,.6)' : ''}${it.id === 'star' ? 'box-shadow:0 0 18px rgba(255,190,80,.7)' : ''}"></div></div><div class="n">${it.name}</div>`;
  d.onclick = () => selectItem(i);
  return d;
}
function markSel() { hotbar.querySelectorAll('.slot').forEach(c => c.classList.toggle('on', +c.dataset.i === st.item)); }
function setPage(p, quiet) { st.page = p; if (ITEMS[st.item].page !== p) st.item = ITEMS.findIndex(it => it.page === p); renderHotbar(); if (!quiet) { toast(PAGES[p]); sfx.click(); } }
function selectItem(i) { if (!ITEMS[i]) return; st.item = i; if (ITEMS[i].page !== st.page) { st.page = ITEMS[i].page; renderHotbar(); } markSel(); sfx.click(); }

function setMode(m, quiet) {
  st.mode = m; document.querySelectorAll('.mode[data-mode]').forEach(x => x.classList.toggle('on', x.dataset.mode === m));
  if (!quiet) toast({ launch: '💥 발사: 누르면 발사, 꾹 누르면 연사', throw: '🎯 배치: 누르면 놓기, 끌면 던지기 (회전은 우클릭/두 손가락)', orbit: '🪐 궤도: 누른 곳에 원궤도로 배치' }[m]);
}
document.querySelectorAll('.mode[data-mode]').forEach(b => b.onclick = () => setMode(b.dataset.mode));
$('bClear').onclick = () => { for (const b of st.bodies) kill(b); for (const b of st.pending) kill(b); st.bodies = []; st.pending = []; st.queue = []; sparks.clear(); dust.clear(); debris.clear(); fx.clear(); cam.follow = null; toast('🧹 모두 지웠습니다'); };
$('bFocus').onclick = () => {
  const list = live().filter(b => b.kind !== 'rock' && b.kind !== 'comet' && (b.kind !== 'blob' || b.radius > 1)).sort((a, b) => b.mass - a.mass);
  if (!list.length) return;
  const i = list.indexOf(cam.follow); setFollow(list[(i + 1) % list.length]);
};
function togglePause() { st.paused = !st.paused; $('bPause').textContent = st.paused ? '▶' : '❚❚'; }
$('bPause').onclick = togglePause;
function updSpeedLabel() { $('bSpeed').textContent = '×' + +(st.speeds[st.speedIdx] * st.ffBoost).toFixed(1); }
{ // 탭: 배속 순환 / 꾹 누르기: 누르는 동안 점점 빨라짐
  const b = $('bSpeed'); let t0 = 0, held = false, iv = 0;
  b.onpointerdown = () => { t0 = performance.now(); held = false; clearInterval(iv); iv = setInterval(() => { const h = (performance.now() - t0) / 1000; if (h > .3) { held = true; st.ffBoost = Math.min(8, 1 + (h - .3) * 2.5); updSpeedLabel(); } }, 50); };
  const up = () => { if (!iv) return; clearInterval(iv); iv = 0; if (held) st.ffBoost = 1; else st.speedIdx = (st.speedIdx + 1) % st.speeds.length; updSpeedLabel(); };
  b.onpointerup = up; b.onpointercancel = up; b.onpointerleave = () => { if (held) up(); };
}
$('bReset').onclick = () => loadScene(st.sceneId);
const sceneList = $('sceneList');
SCENES.forEach(s => { const b = document.createElement('button'); b.textContent = s.name; b.dataset.id = s.id; b.onclick = () => { loadScene(s.id); closePanels(); }; sceneList.appendChild(b); });
function closePanels() { $('pMenu').classList.remove('show'); $('pSet').classList.remove('show'); }
$('bMenu').onclick = () => { const s = !$('pMenu').classList.contains('show'); closePanels(); $('pMenu').classList.toggle('show', s); };
$('bSet').onclick = () => { const s = !$('pSet').classList.contains('show'); closePanels(); $('pSet').classList.toggle('show', s); };
const tg = (id, fn) => { const b = $(id); b.onclick = () => { const on = fn(); if (on !== undefined) b.classList.toggle('on', on); }; };
tg('tGrid', () => { const m = (grid.mode + 1) % 3; grid.setMode(m, st.ext); $('tGrid').textContent = ['시공간 3D', '시공간 평면', '시공간 끔'][m]; return m !== 2; });
tg('tTrail', () => { st.trails = !st.trails; for (const b of live()) { if (st.trails && wantTrail(b)) makeTrail(b); else if (!st.trails && b.trail) { b.trail.dispose(); b.trail = null; } } return st.trails; });
tg('tCine', () => (st.cine = !st.cine));
tg('tSound', () => { sfx.init(); sfx.on = !sfx.on; return sfx.on; });
tg('tHQ', () => { st.hq = !st.hq; resize(); return st.hq; });
tg('tLabels', () => { $('help').classList.remove('hide'); closePanels(); });
const slider = (id, out, get, set, fmt) => { const r = $(id); r.value = get(); $(out).textContent = fmt(get()); r.oninput = () => { set(parseFloat(r.value)); $(out).textContent = fmt(get()); }; };
slider('rSpeed', 'oSpeed', () => st.launchSpeed, v => st.launchSpeed = v, v => v + ' km/s');
slider('rSize', 'oSize', () => st.sizeMul, v => st.sizeMul = v, v => '×' + v.toFixed(1));
slider('rG', 'oG', () => st.gMul, v => st.gMul = v, v => '×' + v.toFixed(1));
slider('rBloom', 'oBloom', () => bloom.strength, v => bloom.strength = v, v => v.toFixed(2));
$('bStart').onclick = () => { $('help').classList.add('hide'); sfx.init(); };

const toastBox = $('toast');
function toast(msg) {
  const d = document.createElement('div'); d.textContent = msg; toastBox.appendChild(d);
  while (toastBox.children.length > 3) toastBox.firstChild.remove();
  setTimeout(() => { d.classList.add('out'); setTimeout(() => d.remove(), 500); }, 2400);
}

function stageOf(b) {
  if (b.kind === 'bh') return ['블랙홀', 1];
  if (b.kind === 'star') return ['항성', 1];
  if (b.kind === 'planet') return [b.name, clamp(Math.log(b.mass / PLANET_M) / Math.log(STAR_M / PLANET_M), 0, 1)];
  let lo = 1;
  for (const [m, nm] of [[30, '소행성'], [150, '미행성'], [PLANET_M, '원시 행성']]) { if (b.mass < m) return [nm, clamp(Math.log(Math.max(b.mass, 1) / lo) / Math.log(m / lo), 0, 1)]; lo = m; }
  return ['원시 행성', 1];
}
function updateUI() {
  if (st.sandbox) {
    let big = null; for (const b of st.bodies) if (b.alive && (!big || b.mass > big.mass)) big = b;
    const [nm, pr] = big ? stageOf(big) : ['빈 우주', 0];
    $('iName').textContent = nm; $('iPct').textContent = big ? '질량 ' + Math.round(big.mass).toLocaleString() : '천체를 놓아 보세요';
    $('iBar').style.width = (pr * 100) + '%';
    $('iDot').style.background = !big ? '#333' : big.kind === 'star' ? 'radial-gradient(circle,#fff,#fb4 60%,#f60)' : big.kind === 'planet' ? `radial-gradient(circle at 35% 30%,#fff8,${big.pr.dot} 45%,#000 100%)` : big.heat > .4 ? 'radial-gradient(circle at 40% 40%,#ffe08a,#ff6a1a 55%,#3a0c04)' : 'radial-gradient(circle at 35% 30%,#ddd,#777 50%,#222)';
    $('sBodies').textContent = liveCount(); $('sDebris').textContent = debris.n; $('sHits').textContent = st.hits; $('sKills').textContent = st.kills;
    return;
  }
  const f = cam.follow;
  $('iName').textContent = f ? f.name : '-';
  let pct = 1, txt = '';
  if (!f) txt = '-';
  else if (f.destroyed || !f.alive) { pct = 0; txt = '파괴됨'; }
  else if (f.kind === 'planet') { pct = clamp(1 - f.damage / .6, 0, 1); txt = Math.round(pct * 100) + '%'; }
  else if (f.kind === 'star' || f.kind === 'bh') { txt = '질량 ' + Math.round(f.mass).toLocaleString(); }
  else { txt = Math.round(f.mass * 10) / 10 + ''; }
  $('iPct').textContent = txt; $('iBar').style.width = (pct * 100) + '%';
  $('iDot').style.background = f && f.pr ? `radial-gradient(circle at 35% 30%,#fff8,${f.pr.dot} 45%,#000 100%)` : f?.kind === 'bh' ? 'radial-gradient(circle,#000 40%,#f80 60%,transparent 75%)' : f?.kind === 'star' ? 'radial-gradient(circle,#fff,#fb4 60%,#f60)' : '#555';
  $('sBodies').textContent = liveCount(); $('sDebris').textContent = debris.n; $('sHits').textContent = st.hits; $('sKills').textContent = st.kills;
}

// ───────────────────────── 루프 ─────────────────────────
function simulate(dt) {
  // 예약된 발사 (유성우)
  while (st.queue.length && st.queue[0].t <= st.simTime) st.queue.shift().fn();
  flushPending();
  let vmax = 1; for (const b of st.bodies) vmax = Math.max(vmax, b.vel.length());
  const n = clamp(Math.ceil(dt * vmax / .5), Math.ceil(dt * 120), 48), h = dt / n;
  for (let i = 0; i < n; i++) { step(h); st.simTime += h; }
  // 조석 붕괴 (궤도를 스치거나 도는 천체만)
  const g = G();
  for (const P of st.bodies) {
    if (!P.alive || P.kind !== 'planet') continue;
    for (const B of st.bodies) {
      if (!B.alive || B === P || B.mass < 4 * P.mass) continue;
      const d = P.pos.distanceTo(B.pos);
      const rt = P.radius * Math.cbrt(2 * B.mass / P.mass) * (B.kind === 'bh' ? 1.4 : 1.05);
      if (d < rt && d > B.cr + P.radius) {
        const vr = _a.subVectors(P.vel, B.vel).dot(_b.subVectors(B.pos, P.pos).normalize());
        if (vr < .6 * Math.sqrt(g * B.mass / d)) { tidal(P, B); break; }
      }
    }
  }
  flushPending();
  // 멀리 날아간 천체 정리
  const fc = focusBody();
  for (const b of st.bodies) if (b.alive && fc && b !== fc && b.pos.distanceTo(fc.pos) > 9000) kill(b);
  // 냉각 / 대기 진입 / 혜성 꼬리
  const atm = st.bodies.filter(b => b.alive && b.kind === 'planet' && b.atmo && b.atmoLoss < .95);
  const light = S.GU.uLightPos.value;
  for (const b of st.bodies) {
    if (!b.alive) continue;
    b.heat = Math.max(0, b.heat - dt * (b.kind === 'blob' ? .035 / (1 + b.radius * .25) : .35));
    b.molten = Math.max(0, b.molten - dt * .012);
    b.feed = Math.max(0, b.feed - dt * .25);
    b.pulse += (1 - b.pulse) * Math.min(1, dt * .8);
    if (b.kind === 'rock' || b.kind === 'comet' || (b.kind === 'blob' && b.radius < 3)) {
      for (const P of atm) {
        const alt = b.pos.distanceTo(P.pos) - P.radius, th = P.radius * .28;
        if (alt < th) {
          const vs = _a.subVectors(b.vel, P.vel).length();
          const inbound = _a.dot(_d.subVectors(b.pos, P.pos)) < 0;
          if (vs > 8 && inbound) {
            const k = (1 - alt / th) * (1 - P.atmoLoss);
            b.heat = Math.min(1.3, b.heat + dt * vs / 25 * k * 3);
            for (let i = 0; i < 2; i++) sparks.emit(_b.copy(b.pos).addScaledVector(rndIn(_c), b.radius * .6), _c.copy(P.vel).addScaledVector(_a, rand(.05, .3)).addScaledVector(rndUnit(_d), 1), rand(.3, .9), Math.min(b.radius * rand(.7, 1.4) + .15, 2), 1, .55, .25, .6 * k + .1, P_HOT | P_DRAG);
          }
        }
      }
    }
    if (b.comet) {
      const away = _a.subVectors(b.pos, light).normalize();
      for (let i = 0; i < 4; i++) sparks.emit(_b.copy(b.pos).addScaledVector(rndIn(_c), b.radius), _c.copy(b.vel).multiplyScalar(.85).addScaledVector(away, rand(4, 12)).addScaledVector(rndUnit(_d), .8), rand(1.5, 3), b.radius * rand(1, 2.5), .45, .7, 1, .55, P_GROW);
      if (Math.random() < .5) dust.emit(b.pos, _c.copy(b.vel).multiplyScalar(.95).addScaledVector(away, rand(1, 3)), rand(2, 4), b.radius * rand(1, 2), .9, .85, .7, .25, P_GROW);
    }
  }
  // 덩어리 모양 이완 (한 프레임에 최대 2개만 다시 만듦)
  const dirty = [];
  for (const b of st.bodies) if (b.alive && b.kind === 'blob') { relaxBlob(b, dt); if (b.shapeAcc > (b.lobes.length > 3 ? .07 : .035)) dirty.push(b); }
  dirty.sort((x, y) => y.shapeAcc - x.shapeAcc).slice(0, dirty.some(b => b.lobes.length > 3) ? 1 : 2).forEach(buildBlob);
  growth();
  const srcs = st.bodies.filter(b => b.alive && b.mass >= 1).sort((a, b) => b.mass - a.mass).slice(0, 8);
  sparks.update(dt, srcs, g); dust.update(dt, srcs, g); debris.update(dt, srcs, g);
}
debris.onHit = (p, src, size, heat) => {
  if (src.kind === 'bh') { src.feed = Math.min(3, src.feed + .01); return; }
  if (size > .15 && Math.random() < .35) for (let i = 0; i < 4; i++) sparks.emit(p, _a.copy(src.vel).addScaledVector(rndUnit(_b), rand(.5, 3)), rand(.3, .7), size * 2 + .1, 1, .65, .35, .8, P_HOT);
};

const _q = new THREE.Quaternion(), _p = new V3();
function updateVisuals(dtReal, dt) {
  // 광원: 가장 무거운 항성 (없으면 먼 태양)
  let star = null; for (const b of st.bodies) if (b.alive && b.kind === 'star' && (!star || b.mass > star.mass)) star = b;
  const LP = S.GU.uLightPos.value;
  if (star) { LP.copy(star.pos); sunSprite.visible = false; } else { LP.copy(cam.target).add(DEFAULT_LIGHT); sunSprite.visible = true; sunSprite.position.copy(camera.position).addScaledVector(_a.copy(DEFAULT_LIGHT).normalize(), 15000); }
  sunLight.position.copy(LP);
  S.GU.uNow.value = st.simTime; S.GU.uTime.value = st.simTime; S.GU.uCamPos.value.copy(camera.position);
  GU_FLASH.k *= Math.exp(-dtReal * 3.5); S.GU.uFlashCol.value.setRGB(1, .62, .35).multiplyScalar(GU_FLASH.k);
  flashLight.intensity *= Math.exp(-dtReal * 4);
  const bhs = [];
  for (const b of st.bodies) {
    if (!b.alive) continue;
    b.obj.position.copy(b.pos);
    if (b.kind === 'planet') {
      b.surf.rotateOnAxis(b.spinAxis, b.spinRate * dt);
      const u = b.mat.uniforms; u.uMolten.value = b.molten; u.uBoil.value = b.boil;
      if (b.clouds) b.clouds.material.uniforms.uLoss.value = b.atmoLoss;
      if (b.atmo) { const a = b.atmo.material.uniforms; a.uCenter.value.copy(b.pos); a.uR.value = b.radius; a.uRa.value = b.radius * b.atmoScale; a.uK.value = (b.pr.atmoK || 0) * (1 - b.atmoLoss * .8) * (1 + b.molten * .4); }
    } else if (b.kind === 'star') {
      b.mat.uniforms.uPulse.value = b.pulse;
      b.corona.material.color.set(b.mat.uniforms.uColor.value).multiplyScalar(2.2 * b.pulse);
    } else if (b.kind === 'bh') {
      b.dmat.uniforms.uFeed.value = b.feed; bhs.push(b);
    } else if (b.kind === 'blob') {
      const wl = b.w.length(); if (wl > 1e-5 && dt > 0) { _q.setFromAxisAngle(_p.copy(b.w).divideScalar(wl), wl * dt); b.q.premultiply(_q); }
      b.mesh.quaternion.copy(b.q); b.mat.uniforms.uHeat.value = b.heat;
    } else {
      _q.setFromAxisAngle(b.spinAxis, b.spinRate * dt); b.mesh.quaternion.premultiply(_q);
      b.mat.userData.uHeat.value = Math.min(1, b.heat);
      const fr = b.kind === 'frag';
      b.glow.material.opacity = b.kind === 'comet' ? .8 : Math.min(1, b.heat * (fr ? .35 : .9));
      if (b.kind !== 'comet') b.glow.scale.setScalar(fr ? 1.6 + b.heat * 1.8 : 2 + b.heat * 5);
    }
    if (b.trail) b.trail.update(b.pos, dt, .06);
  }
  // 중력 렌즈
  const lu = lensPass.uniforms; let k = 0;
  const tanH = Math.tan(camera.fov * Math.PI / 360);
  for (const b of bhs.sort((a, b) => b.mass - a.mass)) {
    if (k >= 4) break;
    _p.copy(b.pos).applyMatrix4(camera.matrixWorldInverse); if (_p.z > -1) continue;
    const d = -_p.z; _p.copy(b.pos).project(camera);
    lu.uBH.value[k].set(_p.x * .5 + .5, _p.y * .5 + .5, b.radius / (2 * d * tanH), 1); k++;
  }
  lu.uCount.value = k; lensPass.enabled = k > 0;
  starfield.position.copy(camera.position); milky.position.copy(camera.position);
  grade.uniforms.uTime.value = performance.now() / 1000;
}

function updateCamera(dtReal, dt) {
  const f = cam.follow;
  if (f && f.ghost) f.pos.addScaledVector(f.vel, dt);
  if (f && (f.alive || f.ghost)) cam.target.addScaledVector(f.vel, dt).lerp(f.pos, 1 - Math.exp(-dtReal * 4));
  else if (st.sandbox) {
    if (f) cam.follow = null;
    let m = 0; _c.set(0, 0, 0); _d.set(0, 0, 0);
    for (const b of st.bodies) if (b.alive && b.pos.distanceTo(cam.target) < 300) { m += b.mass; _c.addScaledVector(b.pos, b.mass); _d.addScaledVector(b.vel, b.mass); }
    if (m > 0) cam.target.addScaledVector(_d.divideScalar(m), dt).lerp(_c.divideScalar(m), 1 - Math.exp(-dtReal * 1.5));
  }
  if (gesture !== 'rotate' && gesture !== 'pinch') { cam.yaw += cam.vy; cam.pitch = clamp(cam.pitch + cam.vp, -1.5, 1.5); cam.vy *= .92; cam.vp *= .92; }
  cam.dist += (cam.zoomT - cam.dist) * (1 - Math.exp(-dtReal * 6));
  const cp = Math.cos(cam.pitch);
  camera.position.set(cp * Math.sin(cam.yaw), Math.sin(cam.pitch), cp * Math.cos(cam.yaw)).multiplyScalar(cam.dist).add(cam.target);
  camera.lookAt(cam.target);
  if (cam.shake > .01) {
    const s = cam.shake * cam.dist * .012;
    camera.position.add(_a.set(rand(-s, s), rand(-s, s), rand(-s, s)));
    cam.shake *= Math.exp(-dtReal * 3.5);
  }
  camera.near = clamp(cam.dist * .004, .05, 5); camera.far = 40000; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  const fb = focusBody();
  grid.update(st.bodies, cam.target, camera.position, G(), (fb ? fb.radius : 10) * 1.8 + 6);
  grid.uniforms.uA.value = (grid.mode === 0 ? .15 : .26) * (st.sandbox ? (thr ? 1.6 : .4) : 1);
}

function resize() {
  const w = innerWidth, h = innerHeight, pr = Math.min(devicePixelRatio || 1, st.hq ? 2 : 1);
  renderer.setPixelRatio(pr); renderer.setSize(w, h, false);
  composer.setPixelRatio(pr); composer.setSize(w, h);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  const sc = h * pr / (2 * Math.tan(camera.fov * Math.PI / 360));
  sparks.mat.uniforms.uScale.value = dust.mat.uniforms.uScale.value = sc;
  starMat.uniforms.uPR.value = pr;
  lensPass.uniforms.uAspect.value = grade.uniforms.uAspect.value = w / h;
  bloom.enabled = bloom.strength > 0;
}
addEventListener('resize', resize);

let last = performance.now(), uiT = 0;
function frame(now) {
  const dtReal = Math.min(.05, (now - last) / 1000); last = now;
  let scale = st.paused ? 0 : st.speeds[st.speedIdx] * st.ffBoost;
  if (st.cineT > 0) { st.cineT -= dtReal; scale *= st.cineT > .5 ? .2 : .2 + (1 - st.cineT / .5) * .8; }
  const dt = dtReal * scale;
  if (dt > 0) simulate(dt);
  fx.update(dt, dtReal);
  updateCamera(dtReal, dt);
  updateVisuals(dtReal, dt);
  if ((uiT += dtReal) > .12) { uiT = 0; updateUI(); }
  composer.render();
  requestAnimationFrame(frame);
}

resize();
renderHotbar();
loadScene('nursery');
requestAnimationFrame(frame);
window.__game = { orientSky, milkyMat, st, cam, fire, loadScene, ITEMS, selectItem, sparks, dust, fx, debris, bloom, scene, makeBlob, addBody }; // 디버그용
