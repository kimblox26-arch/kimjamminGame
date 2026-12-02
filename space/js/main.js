// COSMIC IMPACT — 실제 물리 법칙과 실제 탐사선 사진으로 만든 행성 형성·충돌 샌드박스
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
import { MATS, matFromLayer, makeLobe, makeBlobMaterial, syncHot, buildBlob, relaxBlob, blobNarrow, CONTACT, mergeShape, BLOB_MAPS } from './blob.js';
import { TX, loadAssets } from './assets.js';
import { U, massOf, MELT_Q, classify, craterAngle, fmtMass, fmtKm, fmtSpeed, fmtDuration } from './physics.js';
import { ICONS, iconize } from './icons.js';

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
const camera = new THREE.PerspectiveCamera(55, 1, 0.01, 1e6);

const sunLight = new THREE.PointLight(0xfff2e4, 5.2, 0, 0); scene.add(sunLight);
scene.add(new THREE.AmbientLight(0x5060a0, 0.12));
const flashLight = new THREE.PointLight(0xffa860, 0, 0, 2); scene.add(flashLight);

// 실제 은하수 전천 사진 (큐브맵) — 색 보정 후 은하 중심이 기본 시점에 보이도록 회전
const milkyMat = new THREE.ShaderMaterial({
  uniforms: { tSky: { value: null }, uRot: { value: new THREE.Matrix3() }, uGain: { value: 1.5 } },
  vertexShader: `varying vec3 vDir;void main(){vDir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader: /* glsl */`
uniform samplerCube tSky;uniform mat3 uRot;uniform float uGain;varying vec3 vDir;
void main(){
  vec3 c=textureCube(tSky,normalize(uRot*vDir)).rgb;
  float l=dot(c,vec3(.3,.5,.2));
  c=mix(vec3(l),c,.5)*vec3(1.16,1.,.8);
  gl_FragColor=vec4(pow(c,vec3(1.08))*uGain,1.);
}`,
  side: THREE.BackSide, depthWrite: false,
});
const milky = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), milkyMat);
milky.renderOrder = -10; milky.frustumCulled = false; milky.visible = false; scene.add(milky);
{
  const B = new V3(-.619, .785, .031).normalize(), T = new V3(-.62, -.12, -.78).normalize();
  const q = new THREE.Quaternion().setFromAxisAngle(T, -1).multiply(new THREE.Quaternion().setFromUnitVectors(B, T));
  milkyMat.uniforms.uRot.value.setFromMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(q.invert()));
  new THREE.CubeTextureLoader().setPath('./textures/milkyway/').load(['px', 'nx', 'py', 'ny', 'pz', 'nz'].map(f => `dark-s_${f}.jpg`), (t) => {
    t.colorSpace = THREE.SRGBColorSpace; milkyMat.uniforms.tSky.value = t; milky.visible = true;
  });
}
const starMat = S.makeStarfieldMaterial();
const starfield = (() => {
  const N = 4500, p = new Float32Array(N * 3), c = new Float32Array(N * 3), s = new Float32Array(N), ph = new Float32Array(N), v = new V3();
  for (let i = 0; i < N; i++) {
    rndUnit(v); if (Math.random() < .35) { v.y *= .25; v.normalize(); }
    p.set([v.x, v.y, v.z], i * 3);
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
const sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: new THREE.Color(3, 2.7, 2.3), blending: THREE.AdditiveBlending, depthWrite: false }));
scene.add(sunSprite);
const DEFAULT_LIGHT = new V3(2600, 700, 1500).normalize();

// 후처리
const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
const composer = new EffectComposer(renderer, rt);
composer.addPass(new RenderPass(scene, camera));
const lensPass = new ShaderPass(S.LensShader); lensPass.enabled = false; composer.addPass(lensPass);
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.7, 0.5, 1.1); composer.addPass(bloom);
const grade = new ShaderPass(S.GradeShader); composer.addPass(grade);
composer.addPass(new OutputPass());

const sparks = new Particles(scene, 9000, true);
const dust = new Particles(scene, 3000, false);
const fx = new Transients(scene);
const noise = new ImprovedNoise();

function rockGeo(detail, seed, bumpy = .35) {
  let g = new THREE.IcosahedronGeometry(1, detail); g.deleteAttribute('normal'); g.deleteAttribute('uv'); g = mergeVertices(g);
  const p = g.attributes.position, cols = [], uvs = [], v = new V3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    uvs.push(Math.atan2(-v.z, v.x) / (2 * Math.PI) + .5, .5 + Math.asin(clamp(v.y, -1, 1)) / Math.PI);
    const n = noise.noise(v.x * 1.5 + seed, v.y * 1.5, v.z * 1.5) * .7 + noise.noise(v.x * 4 + seed, v.y * 4 + 3, v.z * 4) * .3;
    const r = 1 + n * bumpy;
    p.setXYZ(i, v.x * r, v.y * r * .8, v.z * r);
    const sh = clamp(.85 + n * .4, .5, 1.1); cols.push(sh, sh, sh);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.computeVertexNormals(); return g;
}
function sphereGeo(detail) { let g = new THREE.IcosahedronGeometry(1, detail); g.deleteAttribute('normal'); g.deleteAttribute('uv'); g = mergeVertices(g); g.computeVertexNormals(); return g; }
const PGEO_HI = sphereGeo(56), PGEO_LO = sphereGeo(22), SHELL = new THREE.IcosahedronGeometry(1, 24);
const debris = new Debris(scene, rockGeo(1, 3.3, .5), 2400);
const grid = new SpacetimeGrid(scene);
const sfx = new Sfx();

// 예상 궤도(점) / 던지는 방향 / 놓을 위치 원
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

// ───────────────────────── 실제 천체 데이터 ─────────────────────────
// R: 반지름(게임 단위, 1 = 637 km), gcc: 실제 평균 밀도(g/cm³), spin: 자전 각속도(rad/게임초), tilt: 자전축 기울기(rad)
const PT = {
  earth: { name: '지구', map: 'earth', earth: true, ptype: 0, R: 10, gcc: 5.51, atmo: [.32, .56, 1], atmoK: 1, clouds: true, frag: ['moon', [.95, .88, .8]], tilt: .41, spin: .102 },
  moon: { name: '달', map: 'moon', ptype: 2, R: 2.73, gcc: 3.34, frag: ['moon'], tilt: .03, spin: .0037, bump: .14 },
  mercury: { name: '수성', map: 'mercury', ptype: 2, R: 3.83, gcc: 5.43, frag: ['mercury'], tilt: 0, spin: .0016, bump: .14 },
  mars: { name: '화성', map: 'mars', ptype: 1, R: 5.32, gcc: 3.93, atmo: [.95, .55, .35], atmoK: .35, frag: ['mars'], tilt: .44, spin: .099 },
  venus: { name: '금성', map: 'venus', ptype: 1, R: 9.5, gcc: 5.24, atmo: [1, .82, .5], atmoK: 1.4, frag: ['mercury', [1, .85, .65]], tilt: 3.1, spin: .0004 },
  io: { name: '이오', map: 'io', ptype: 4, R: 2.86, gcc: 3.53, frag: ['io'], spin: .057, bump: .12 },
  europa: { name: '유로파', map: 'europa', ptype: 5, R: 2.45, gcc: 3.01, frag: ['europa', [1, 1, 1], .8], spin: .028, bump: .1 },
  ganymede: { name: '가니메데', map: 'ganymede', ptype: 2, R: 4.13, gcc: 1.94, frag: ['ganymede', [1, 1, 1], .5], spin: .014, bump: .12 },
  callisto: { name: '칼리스토', map: 'callisto', ptype: 2, R: 3.78, gcc: 1.83, frag: ['callisto', [1, 1, 1], .5], spin: .006, bump: .12 },
  jupiter: { name: '목성', map: 'jupiter', ptype: 3, R: 112, gcc: 1.33, atmo: [.95, .85, .7], atmoK: .5, tilt: .05, spin: .245 },
  saturn: { name: '토성', map: 'saturn', ptype: 3, R: 94.5, gcc: .69, atmo: [.95, .88, .7], atmoK: .45, ring: true, tilt: .47, spin: .227 },
  uranus: { name: '천왕성', map: 'uranus', ptype: 3, R: 40.1, gcc: 1.27, atmo: [.6, .85, .95], atmoK: .6, tilt: 1.71, spin: .141 },
  neptune: { name: '해왕성', map: 'neptune', ptype: 3, R: 38.9, gcc: 1.64, atmo: [.4, .6, 1], atmoK: .7, tilt: .49, spin: .151 },
};
const PRESET_ITEM = (key) => ({ id: 'p_' + key, name: PT[key].name, kind: 'planet', preset: key, R: PT[key].R });
const ITEMS = [
  // 소천체: 실제 소행성 유형 (크기 약 250 km)
  { id: 'b_rock', name: 'S형 암석 소행성', kind: 'blob', mat: 'rock', R: .45, page: 0, note: '베스타 사진' },
  { id: 'b_carbon', name: 'C형 탄소질 소행성', kind: 'blob', mat: 'carbon', R: .5, page: 0, note: '세레스 사진' },
  { id: 'b_basalt', name: '현무암 소행성', kind: 'blob', mat: 'basalt', R: .42, page: 0, note: '수성 사진' },
  { id: 'b_sand', name: '규산염 소행성', kind: 'blob', mat: 'sand', R: .4, page: 0, note: '포보스 사진' },
  { id: 'b_iron', name: 'M형 금속 소행성', kind: 'blob', mat: 'iron', R: .35, page: 0, note: '데이모스 사진' },
  { id: 'b_ice', name: '얼음 미행성', kind: 'blob', mat: 'ice', R: .45, page: 0, note: '엔켈라두스 사진' },
  { id: 'b_comet', name: '혜성 핵', kind: 'blob', mat: 'comet', R: .4, comet: true, page: 0, note: '칼리스토 사진' },
  { id: 'b_lava', name: '용암 덩어리', kind: 'blob', mat: 'lava', R: .42, heat: 1.3, page: 0, note: '이오 사진' },
  // 행성 · 위성 · 항성 (실제 크기와 밀도)
  { id: 'b_big', name: '미행성', kind: 'blob', mat: 'rock', R: 1.2, page: 1 },
  ...['moon', 'io', 'europa', 'mercury', 'mars', 'venus', 'earth', 'neptune', 'saturn', 'jupiter'].map(k => ({ ...PRESET_ITEM(k), page: 1 })),
  { id: 'star', name: '적색왜성', kind: 'star', R: 168, M: 1.22e8, col: 0xff9a5c, page: 1, note: '프록시마 센타우리 크기·질량' },
  { id: 'bh', name: '원시 블랙홀', kind: 'bh', M: 30000, page: 1, note: '지구 10배 질량, 사건의 지평선 확대 표시' },
  // 충돌체 (행성에 던지기)
  { id: 'meteor', name: '유성체', kind: 'blob', mat: 'rock', R: .1, page: 2 },
  { id: 'asteroid', name: '소행성', kind: 'blob', mat: 'carbon', R: .3, page: 2 },
  { id: 'iron', name: '철 운석', kind: 'blob', mat: 'iron', R: .3, page: 2 },
  { id: 'comet', name: '혜성', kind: 'blob', mat: 'comet', R: .4, comet: true, speedMul: 1.6, page: 2 },
  { id: 'shower', name: '유성우', kind: 'shower', page: 2 },
  { id: 'giant', name: '거대 소행성', kind: 'blob', mat: 'basalt', R: 1, page: 2 },
];
const PAGES = ['소천체', '행성 · 위성 · 항성', '충돌체'];

// ───────────────────────── 상태 ─────────────────────────
const st = {
  bodies: [], pending: [], queue: [], simTime: 0, gMul: 1, accOK: false, tdyn: 1,
  speeds: [.1, .25, .5, 1, 2, 4, 8, 16, 32, 64], speedIdx: 3, paused: false, ffBoost: 1,
  item: 0, page: 0, mode: 'throw', launchSpeed: 44, sizeMul: 1, sandbox: false,
  trails: true, cine: true, cineT: 0, sceneId: 'nursery', hits: 0, kills: 0, hq: true, ext: 50,
};
const G = () => st.gMul;
const MAXB = 140;
const PLANET_R = 1.6, STAR_M = 8e7; // 둥근 행성으로 인정하는 반지름(1000 km), 수소 핵융합 점화 질량(태양의 8%)
const cam = { target: new V3(), dist: 55, zoomT: 55, yaw: .7, pitch: .25, vy: 0, vp: 0, follow: null, shake: 0 };

// ───────────────────────── 천체 ─────────────────────────
let bid = 1;
class Body {
  constructor(o) {
    this.id = bid++; this.pos = new V3(); this.prev = new V3(); this.vel = new V3(); this.acc = new V3(); this.w = new V3();
    this.alive = true; this.heat = 0; this.damage = 0; this.molten = 0; this.boil = 0; this.atmoLoss = 0;
    this.group = 0; this.ghostUntil = 0; this.noMergeUntil = 0; this.tidalSafeUntil = 0; this.feed = 0; this.pulse = 1;
    Object.assign(this, o);
    this.cr = this.kind === 'bh' ? this.radius * 1.6 : this.radius;
  }
}
const spinVec = (tilt, rate) => new V3(0, 1, 0).applyAxisAngle(new V3(1, 0, 0), tilt || 0).multiplyScalar(rate || 0);

function makePlanet(key, R, M, o = {}) {
  const pr = PT[key]; R = R ?? pr.R; M = M ?? massOf(R, pr.gcc);
  const obj = new THREE.Group();
  const tx = pr.earth ? { map: TX.earth.day, spec: TX.earth.spec, night: TX.earth.night, norm: TX.earth.norm } : { map: TX.maps[pr.map] };
  const mat = S.makePlanetMaterial(pr, R, tx);
  const gas = pr.ptype === 3;
  const geo = gas ? PGEO_HI : (R >= 3 ? PGEO_HI : PGEO_LO).clone();
  const surf = new THREE.Mesh(geo, mat); obj.add(surf); obj.scale.setScalar(R);
  const b = new Body({ kind: 'planet', name: o.name || pr.name, preset: key, pr, ptype: pr.ptype, mass: M, radius: R, obj, surf, mat, craters: [], ownGeo: !gas });
  b.w.copy(spinVec(pr.tilt, pr.spin ?? .05));
  if (pr.clouds) { b.clouds = new THREE.Mesh(SHELL, S.makeCloudMaterial(pr, mat, TX.earth.clouds)); b.clouds.scale.setScalar(1.01); surf.add(b.clouds); }
  if (pr.atmoK) { b.atmo = new THREE.Mesh(SHELL, S.makeAtmoMaterial(pr)); b.atmoScale = gas ? 1.04 : pr.ptype === 1 && pr.atmoK > 1 ? 1.08 : 1.1; b.atmo.scale.setScalar(b.atmoScale); b.atmo.renderOrder = 1; obj.add(b.atmo); }
  if (pr.ring) {
    b.ring = new THREE.Mesh(new THREE.RingGeometry(1.24, 2.27, 160, 1), S.makeSaturnRingMaterial(TX.ring, 1.24, 2.27));
    b.ring.quaternion.setFromUnitVectors(new V3(0, 0, 1), b.w.clone().normalize()); b.ring.renderOrder = 2; obj.add(b.ring);
  }
  return b;
}
const compOf = (m) => ({ ...(m.comp || { ice: m.ice || 0, metal: m.metal || 0, volc: 0, red: 0 }) });
function makeBlob(mat, R, M, o = {}) {
  const m = typeof mat === 'string' ? MATS[mat] : mat;
  const obj = new THREE.Group(), bmat = makeBlobMaterial();
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), bmat); obj.add(mesh);
  const b = new Body({ kind: 'blob', name: o.name || '소행성', mass: M, radius: R, obj, mesh, mat: bmat, lobes: [makeLobe(new V3(), R, m)], hot: [], q: new THREE.Quaternion(), heat: o.heat || 0, comet: !!o.comet, tint: new THREE.Color(...m.tint), shapeAcc: 0, comp: compOf(m), layer: m.layer });
  b.w.copy(rndUnit()).multiplyScalar(rand(.02, .3));
  buildBlob(b);
  return b;
}
function fragMat(p) {
  if (p.kind === 'blob') return p.lobes[(Math.random() * p.lobes.length) | 0].m;
  if (p.kind === 'planet') { const f = p.pr.frag || ['moon']; return matFromLayer(f[0], f[1] || [1, 1, 1], f[2] || 0, 0); }
  return MATS.rock;
}
const makeFrag = (parent, R, M, heat) => makeBlob(fragMat(parent), R, M, { heat, name: (parent.name || '') + ' 파편' });
function makeStar(R, M, color = 0xffd7a0, name = '항성') {
  const obj = new THREE.Group();
  const mat = S.makeStarMaterial(color, TX.maps.sun);
  obj.add(new THREE.Mesh(PGEO_LO, mat));
  const c = new THREE.Color(color);
  const corona = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: c.clone().multiplyScalar(2.2), blending: THREE.AdditiveBlending, depthWrite: false }));
  corona.scale.setScalar(6.5); obj.add(corona);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: c.clone().multiplyScalar(.5), blending: THREE.AdditiveBlending, depthWrite: false }));
  halo.scale.setScalar(22); obj.add(halo);
  obj.scale.setScalar(R);
  const b = new Body({ kind: 'star', name, mass: M, radius: R, obj, mat, corona });
  b.w.set(0, .05, 0);
  return b;
}
const BH_HORIZON = new THREE.SphereGeometry(1, 40, 20), BH_DISK = new THREE.RingGeometry(2.3, 9, 160, 6);
const bhRadius = (M) => 1.6 * Math.cbrt(M / 12000); // 실제 반지름은 수 cm — 보이도록 확대
function makeBH(M) {
  const rs = bhRadius(M);
  const obj = new THREE.Group(), core = new THREE.Group(); obj.add(core);
  core.add(new THREE.Mesh(BH_HORIZON, new THREE.MeshBasicMaterial({ color: 0x000000 })));
  const dmat = S.makeDiskMaterial(); dmat.uniforms.uRin.value = 2.3; dmat.uniforms.uRout.value = 9;
  const disk = new THREE.Mesh(BH_DISK, dmat); disk.rotation.x = -Math.PI / 2 + rand(-.35, .35); disk.rotation.y = rand(-.3, .3); disk.renderOrder = 2;
  core.add(disk);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: new THREE.Color(1.2, .5, .15), blending: THREE.AdditiveBlending, depthWrite: false }));
  glow.scale.setScalar(14); core.add(glow);
  core.scale.setScalar(rs);
  const b = new Body({ kind: 'bh', name: '원시 블랙홀', mass: M, radius: rs, obj, core, dmat });
  b.onAbsorb = () => { b.feed = Math.min(3, b.feed + .02); };
  return b;
}
function setRadius(b, r) {
  b.radius = r; if (b.kind === 'blob') return;
  b.cr = b.kind === 'bh' ? r * 1.6 : r;
  if (b.kind === 'bh') b.core.scale.setScalar(r); else b.obj.scale.setScalar(r);
  if (b.mat?.uniforms?.uBump) b.mat.uniforms.uBump.value = r * (b.pr?.bump ?? .1);
}
function addBody(b) {
  if (st.trails && wantTrail(b)) makeTrail(b);
  b.prev.copy(b.pos);
  scene.add(b.obj); b.obj.position.copy(b.pos);
  st.pending.push(b); st.accOK = false;
  return b;
}
function wantTrail(b) { return b.kind !== 'blob' || (st.sandbox && b.radius >= .2) || b.radius >= 1; }
function makeTrail(b) {
  if (b.trail) return;
  const col = b.kind === 'planet' ? '#8ab4ff' : b.kind === 'star' ? '#ffcf70' : b.kind === 'bh' ? '#ff7a30' : b.comet ? '#9fd8ff' : '#cfc6bc';
  b.trail = new Trail(scene, col, b.kind === 'blob' ? 140 : 220);
}
function kill(b) {
  if (!b.alive) return;
  b.alive = false; st.accOK = false;
  scene.remove(b.obj);
  if (b.trail) { b.trail.dispose(); b.trail = null; }
  if (b.ownGeo) b.surf.geometry.dispose();
  if (b.geo) b.geo.dispose();
  if (b.ring) b.ring.geometry.dispose();
  b.obj.traverse(o => { if (o.material) o.material.dispose(); });
}
const live = () => st.bodies.filter(b => b.alive);
function liveCount() { let n = st.pending.length; for (const b of st.bodies) if (b.alive) n++; return n; }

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
const blobItem = (mat, R, o = {}) => { const m = MATS[mat]; return makeBlob(m, R, massOf(R, m.gcc), o); };

// ───────────────────────── 장면 ─────────────────────────
const SCENES = [
  {
    id: 'nursery', name: '소행성 성장', thumb: 'b_rock', ext: 12, dist: 6.5, sandbox: true, speed: 6, build() {
      const a = blobItem('rock', .45); a.pos.set(-2.1, .1, .4); a.vel.set(0, 0, -.05); addBody(a);
      const b = blobItem('carbon', .42); b.pos.set(2, -.1, -.3); b.vel.set(0, 0, .06); addBody(b);
      const c = blobItem('ice', .36); c.pos.set(.3, .5, 3.1); c.vel.set(-.05, 0, 0); addBody(c);
      return null;
    }
  },
  { id: 'empty', name: '빈 우주', thumb: 'b_carbon', ext: 12, dist: 7, sandbox: true, speed: 6, build() { return null; } },
  {
    id: 'earthMoon', name: '지구와 달 (거리 1/20)', thumb: 'p_earth', ext: 110, dist: 55, build() {
      const e = addBody(makePlanet('earth')); const m = makePlanet('moon'); orbit(m, e, 30, .09); addBody(m); return e;
    }
  },
  { id: 'earth', name: '지구', thumb: 'p_earth', ext: 90, dist: 42, build() { return addBody(makePlanet('earth')); } },
  { id: 'moonS', name: '달', thumb: 'p_moon', ext: 25, dist: 11, build() { return addBody(makePlanet('moon')); } },
  { id: 'mars', name: '화성', thumb: 'p_mars', ext: 50, dist: 23, build() { return addBody(makePlanet('mars')); } },
  { id: 'venus', name: '금성', thumb: 'p_venus', ext: 80, dist: 40, build() { return addBody(makePlanet('venus')); } },
  { id: 'mercury', name: '수성', thumb: 'p_mercury', ext: 35, dist: 16, build() { return addBody(makePlanet('mercury')); } },
  {
    id: 'jupiter', name: '목성과 갈릴레이 위성 (실제 거리)', thumb: 'p_jupiter', ext: 1600, dist: 520, speed: 7, build() {
      const j = addBody(makePlanet('jupiter'));
      [['io', 662], ['europa', 1053], ['ganymede', 1679], ['callisto', 2953]].forEach(([k, r]) => { const m = makePlanet(k); orbit(m, j, r, rand(-.01, .01)); addBody(m); });
      return j;
    }
  },
  {
    id: 'saturn', name: '토성과 고리', thumb: 'p_saturn', ext: 900, dist: 380, speed: 6, build() {
      const s = addBody(makePlanet('saturn'));
      const e = blobItem('ice', .4, { name: '엔켈라두스' }); orbit(e, s, 374, 0); addBody(e);
      return s;
    }
  },
  {
    id: 'binary', name: '지구와 화성 쌍성계 (가상)', thumb: 'p_mars', ext: 120, dist: 80, build() {
      const a = addBody(makePlanet('earth')); const b = makePlanet('mars'); orbit(b, a, 45, .05); addBody(b); return a;
    }
  },
  {
    id: 'bh', name: '원시 블랙홀', thumb: 'bh', ext: 200, dist: 120, build() {
      const h = addBody(makeBH(30000));
      const e = makePlanet('earth'); orbit(e, h, 85, .15); addBody(e);
      ringDebris(h, 30, 55, 700, .2);
      return h;
    }
  },
];
function ringDebris(c, r0, r1, n, tilt = 0) {
  const q = new THREE.Quaternion().setFromAxisAngle(new V3(1, 0, 0), tilt), col = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const r = rand(r0, r1), a = rand(0, 6.28);
    const p = new V3(Math.cos(a) * r, rand(-.25, .25), Math.sin(a) * r).applyQuaternion(q).add(c.pos);
    const v = new V3(-Math.sin(a), 0, Math.cos(a)).applyQuaternion(q).multiplyScalar(Math.sqrt(G() * c.mass / r)).add(c.vel);
    debris.emit(p, v, rand(.08, .3), col.setRGB(.8, .74, .66).multiplyScalar(rand(.7, 1.15)), 0, -1e9);
  }
}

function loadScene(id) {
  for (const b of st.bodies) kill(b); for (const b of st.pending) kill(b);
  st.bodies = []; st.pending = []; st.queue = [];
  sparks.clear(); dust.clear(); debris.clear(); fx.clear();
  st.simTime = 0; st.hits = 0; st.kills = 0;
  const sc = SCENES.find(s => s.id === id) || SCENES[0]; st.sceneId = sc.id;
  st.sandbox = !!sc.sandbox;
  st.launchSpeed = st.sandbox ? 4 : 44; syncSliders();
  st.speedIdx = sc.speed ?? 3; st.ffBoost = 1; updSpeedLabel();
  const focus = sc.build();
  flushPending();
  cam.follow = focus || null; if (focus) cam.target.copy(focus.pos); else cam.target.set(0, 0, 0); cam.zoomT = cam.dist = sc.dist;
  setMode(st.sandbox ? 'throw' : 'launch', true);
  if (st.sandbox !== (ITEMS[st.item].page !== 2)) setPage(st.sandbox ? 0 : 2, true);
  st.ext = sc.ext;
  grid.setMode(grid.mode, sc.ext);
  document.querySelectorAll('#sceneList button').forEach(b => b.classList.toggle('on', b.dataset.id === sc.id));
}
function flushPending() {
  if (st.pending.length) { st.bodies.push(...st.pending); st.pending = []; st.accOK = false; }
  if (st.bodies.some(b => !b.alive)) st.bodies = st.bodies.filter(b => b.alive);
}

// ───────────────────────── 물리 엔진 ─────────────────────────
// 만유인력 (N체). 겹칠 때는 균일 구 내부 중력(선형)으로 특이점 방지. 동시에 최소 역학 시간을 구해 적분 간격을 정한다.
function gravity() {
  const bs = st.bodies, g = G(), n = bs.length;
  let tmin = Infinity;
  for (const b of bs) b.acc.set(0, 0, 0);
  for (let i = 0; i < n; i++) {
    const a = bs[i]; if (!a.alive) continue;
    for (let j = i + 1; j < n; j++) {
      const b = bs[j]; if (!b.alive) continue;
      const dx = b.pos.x - a.pos.x, dy = b.pos.y - a.pos.y, dz = b.pos.z - a.pos.z;
      const d2 = dx * dx + dy * dy + dz * dz, rr = a.radius + b.radius;
      const dd = Math.max(d2, rr * rr), inv = g / (dd * Math.sqrt(dd));
      a.acc.x += dx * inv * b.mass; a.acc.y += dy * inv * b.mass; a.acc.z += dz * inv * b.mass;
      b.acc.x -= dx * inv * a.mass; b.acc.y -= dy * inv * a.mass; b.acc.z -= dz * inv * a.mass;
      const t2 = dd * Math.sqrt(dd) / (g * (a.mass + b.mass) + 1e-20);
      if (t2 < tmin) tmin = t2;
    }
  }
  st.tdyn = Math.sqrt(tmin); st.accOK = true;
}
// 속도 베를레(킥-드리프트-킥) 적분 — 에너지가 오래 보존되어 궤도가 안정적
function step(h) {
  if (!st.accOK) gravity();
  for (const b of st.bodies) { if (!b.alive) continue; b.vel.addScaledVector(b.acc, h * .5); b.prev.copy(b.pos); b.pos.addScaledVector(b.vel, h); }
  collide();
  flushPending();
  gravity();
  for (const b of st.bodies) if (b.alive) b.vel.addScaledVector(b.acc, h * .5);
}
// 연속 충돌 검출: 한 간격 동안 지나간 경로로 판정 (빠른 천체가 뚫고 지나가지 않음)
const _r0 = new V3(), _dv = new V3(), _pa = new V3(), _pb = new V3();
function collide() {
  const bs = st.bodies, n = bs.length;
  for (let i = 0; i < n; i++) {
    const a = bs[i];
    for (let j = i + 1; j < n; j++) {
      if (!a.alive) break;
      const b = bs[j]; if (!b.alive) continue;
      const rr = a.cr + b.cr;
      _r0.subVectors(a.prev, b.prev);
      _dv.set(a.pos.x - b.pos.x - _r0.x, a.pos.y - b.pos.y - _r0.y, a.pos.z - b.pos.z - _r0.z);
      const dd = _dv.lengthSq();
      let t = 1;
      if (dd > 1e-16) t = clamp(-_r0.dot(_dv) / dd, 0, 1);
      const cx = _r0.x + _dv.x * t, cy = _r0.y + _dv.y * t, cz = _r0.z + _dv.z * t;
      if (cx * cx + cy * cy + cz * cz >= rr * rr) continue;
      if (a.group && a.group === b.group && (st.simTime < a.ghostUntil || st.simTime < b.ghostUntil)) continue;
      // 처음 닿은 순간으로 되돌림
      let tc = t;
      if (dd > 1e-16) { const B = _r0.dot(_dv), C = _r0.lengthSq() - rr * rr, disc = B * B - dd * C; if (disc >= 0) tc = clamp((-B - Math.sqrt(disc)) / dd, 0, t); }
      _pa.copy(a.pos); _pb.copy(b.pos);
      if (tc < 1) { a.pos.lerpVectors(a.prev, _pa, tc); b.pos.lerpVectors(b.prev, _pb, tc); }
      CONTACT.ok = false;
      if (a.kind === 'blob' || b.kind === 'blob') {
        let hit = blobNarrow(a, b);
        if (!hit && tc < 1) { a.pos.lerpVectors(a.prev, _pa, t); b.pos.lerpVectors(b.prev, _pb, t); hit = blobNarrow(a, b); }
        if (!hit) { a.pos.copy(_pa); b.pos.copy(_pb); continue; }
      }
      resolve(a, b);
    }
  }
}

function resolve(a, b) {
  if (a.kind === 'bh' || b.kind === 'bh') { const h = (a.kind === 'bh' && (b.kind !== 'bh' || a.mass >= b.mass)) ? a : b; return absorb(h, h === a ? b : a); }
  if (a.kind === 'star' || b.kind === 'star') { const s = (a.kind === 'star' && (b.kind !== 'star' || a.mass >= b.mass)) ? a : b; return absorb(s, s === a ? b : a); }
  impact(a, b);
}

// 운동량·각운동량 보존
function conserve(T, P) {
  const M = T.mass + P.mass;
  const com = new V3().copy(T.pos).multiplyScalar(T.mass).addScaledVector(P.pos, P.mass).divideScalar(M);
  const vcm = new V3().copy(T.vel).multiplyScalar(T.mass).addScaledVector(P.vel, P.mass).divideScalar(M);
  const L = new V3(); let Isys = 0;
  for (const X of [T, P]) {
    const r = X.pos.clone().sub(com), v = X.vel.clone().sub(vcm), Ix = .4 * X.mass * X.radius ** 2;
    L.add(r.clone().cross(v).multiplyScalar(X.mass)); L.addScaledVector(X.w, Ix);
    Isys += Ix + X.mass * r.lengthSq();
  }
  return { com, vcm, L, Isys, M };
}

function impact(a, b) {
  const T = a.mass >= b.mass ? a : b, P = T === a ? b : a, g = G();
  const n = CONTACT.ok ? CONTACT.n.clone().multiplyScalar(CONTACT.a === T ? 1 : -1) : new V3().subVectors(P.pos, T.pos).normalize();
  const vrel = new V3().subVectors(P.vel, T.vel), v = vrel.length(), vn = vrel.dot(n);
  if (vn > 0 && P.pos.distanceTo(T.pos) > (T.radius + P.radius) * .7) return; // 이미 멀어지는 중
  const sinTheta = v > 1e-9 ? clamp(-vn / v, 0, 1) : 1;   // 수평면 기준 충돌각
  const sinB = Math.sqrt(1 - sinTheta * sinTheta);         // 충돌 매개변수 b/(R1+R2)
  const contact = CONTACT.ok ? CONTACT.p.clone() : T.pos.clone().addScaledVector(n, T.radius);
  if (st.simTime < T.noMergeUntil || st.simTime < P.noMergeUntil) return bounce(T, P, n, contact, .3);
  const C = classify(T, P, v, sinB, g);
  st.hits++;
  if (T.kind === 'planet' && T.ptype === 3 && C.type !== 'shatter') return gasAbsorb(T, P, C, n, contact, sinTheta);
  if (C.type === 'graze') return graze(T, P, C, n, contact);
  if (C.type === 'merge' || C.type === 'accrete') return accrete(T, P, C, n, contact, sinTheta);
  return disrupt(T, P, C, n, contact);
}

// 반발 충돌 (반발계수 e, 마찰로 자전 변화)
function bounce(T, P, n, contact, e, mu = .3) {
  const rT = contact.clone().sub(T.pos), rP = contact.clone().sub(P.pos);
  const vT = T.vel.clone().add(T.w.clone().cross(rT)), vP = P.vel.clone().add(P.w.clone().cross(rP));
  const vr = vP.sub(vT), vn = vr.dot(n);
  const iT = 1 / T.mass, iP = 1 / P.mass, M = T.mass + P.mass;
  if (vn < 0) {
    const jn = -(1 + e) * vn / (iT + iP);
    P.vel.addScaledVector(n, jn * iP); T.vel.addScaledVector(n, -jn * iT);
    const vt = vr.clone().addScaledVector(n, -vn), vtl = vt.length();
    if (vtl > 1e-6) {
      const tdir = vt.divideScalar(vtl), jt = Math.min(mu * jn, vtl / ((iT + iP) * 3.5));
      P.vel.addScaledVector(tdir, -jt * iP); T.vel.addScaledVector(tdir, jt * iT);
      const J = tdir.clone().multiplyScalar(-jt);
      P.w.add(rP.clone().cross(J).divideScalar(.4 * P.mass * P.radius ** 2));
      T.w.add(rT.clone().cross(J.negate()).divideScalar(.4 * T.mass * T.radius ** 2));
    }
  }
  const pen = (T.cr + P.cr) - T.pos.distanceTo(P.pos);
  if (pen > 0) { P.pos.addScaledVector(n, pen * T.mass / M); T.pos.addScaledVector(n, -pen * P.mass / M); }
}

// 합체 / 부분 강착 (크레이터 + 튀어나간 물질)
function accrete(T, P, C, n, contact, sinTheta) {
  const g = G(), ej = C.type === 'accrete' ? Math.max(0, C.M - C.Mlr) : 0;
  const heatAdd = C.QR / MELT_Q * .5;
  if (T.kind === 'planet') {
    const theta = craterAngle(T, P, C.v, sinTheta, g);
    const { com, vcm, L, M } = conserve(T, P);
    const m0 = T.mass; T.mass = M - ej;
    setRadius(T, T.radius * Math.cbrt(T.mass / m0));
    T.pos.copy(com); T.vel.copy(vcm); T.w.copy(L.divideScalar(.4 * T.mass * T.radius ** 2));
    T.molten = Math.min(1.6, T.molten + heatAdd);
    if (T.pr.earth) T.boil = Math.min(1, T.boil + Math.max(0, heatAdd - .12) * 1.5);
    T.atmoLoss = Math.min(1, T.atmoLoss + clamp(C.QR / (g * T.mass / T.radius) * 1.5, 0, 1));
    T.damage += C.QR / C.Qs;
    addCrater(T, n, theta);
    impactFx(contact, n, C, theta * T.radius, T, P);
    if (ej > 0) spawnEjecta(T, P, ej, contact, n);
    report(T, P, C, theta);
    retarget(P, T); kill(P);
  } else {
    blobMerge(T, P, C, contact);
    if (ej > 0) { const m0 = T.mass; T.mass -= ej; T.radius *= Math.cbrt(T.mass / m0); buildBlob(T); spawnEjecta(T, P, ej, contact, n); }
    report(T, P, C, 0);
  }
}
function blobMerge(S, O, C, contact) {
  const { com, vcm, L, Isys, M } = conserve(S, O);
  const oc = O.comp || compOf(fragMat(O));
  for (const k in S.comp) S.comp[k] = (S.comp[k] * S.mass + (oc[k] || 0) * O.mass) / M;
  const local = .5 * C.mu * C.v * C.v / Math.min(S.mass, O.mass);   // 충돌 지점에 몰리는 비에너지
  mergeShape(S, O, com, contact, Math.min(S.radius, O.radius) * 1.15, clamp(local / MELT_Q, 0, 1.6), st.simTime, fragMat);
  S.heat = Math.min(1.6, (S.heat * S.mass + Math.max(O.heat || 0, O.molten || 0) * O.mass) / M + C.QR / MELT_Q * .5);
  S.comet = S.comet && (O.comet || O.mass < S.mass * .3);
  S.w.copy(L.divideScalar(Isys || 1));
  S.pos.copy(com); S.vel.copy(vcm); S.mass = M; S.radius = Math.cbrt(S.radius ** 3 + O.radius ** 3);
  retarget(O, S); kill(O);
  buildBlob(S); syncHot(S);
  S.obj.position.copy(S.pos); S.mesh.quaternion.copy(S.q);
  mergeFx(contact, C, Math.min(S.radius, O.radius), S);
}
// 스치고 지나감 (hit-and-run)
function graze(T, P, C, n, contact) {
  bounce(T, P, n, contact, .45, .25);
  const strip = P.mass * clamp((C.v / C.vesc - 1) * .05, 0, .3);
  if (strip > P.mass * .01) {
    const m0 = P.mass; P.mass -= strip; const r = P.radius * Math.cbrt(P.mass / m0);
    if (P.kind === 'blob') { P.radius = r; buildBlob(P); } else setRadius(P, r);
    spawnEjecta(P, T, strip, contact, n.clone().negate());
  }
  const local = .5 * C.mu * C.v * C.v / P.mass;
  P.heat = Math.min(1.6, (P.heat || 0) + local / MELT_Q * .25);
  if (T.kind === 'planet') addCrater(T, n, craterAngle(T, P, C.v, .2, G()) * .6);
  else if (T.kind === 'blob') { T.hot.push({ p: contact.clone().sub(T.pos).applyQuaternion(T.q.clone().invert()), r: P.radius, k: clamp(local / MELT_Q, 0, 1.4), birth: st.simTime }); if (T.hot.length > 8) T.hot.shift(); syncHot(T); }
  mergeFx(contact, C, P.radius, T.kind === 'blob' ? T : null);
  report(T, P, C, 0);
}
// 파괴 / 분쇄: 가장 큰 잔해 + 거듭제곱 분포의 파편들
function disrupt(T, P, C, n, contact) {
  const { com, vcm, M } = conserve(T, P);
  const heat = Math.min(1.6, C.QR / MELT_Q * .6);
  const vex = Math.max(C.vesc * .9, Math.sqrt(Math.max(0, 2 * (C.QR - .5 * C.Qs))) * .6);
  const gid = bid++, Rc = Math.cbrt(T.radius ** 3 + P.radius ** 3);
  const planetSurvives = T.kind === 'planet' && C.Mlr >= .5 * T.mass;
  if (planetSurvives) {
    const m0 = T.mass; T.mass = C.Mlr; setRadius(T, T.radius * Math.cbrt(C.Mlr / m0));
    T.pos.copy(com); T.vel.copy(vcm);
    T.molten = 1.6; T.boil = 1; T.atmoLoss = Math.min(1, T.atmoLoss + .7); T.damage += C.QR / C.Qs;
    addCrater(T, n, 1.25);
    impactFx(contact, n, C, T.radius * 1.2, T, P);
    retarget(P, T); kill(P);
  } else {
    let rem = null;
    if (C.Mlr > M * .02) {
      const R = Rc * Math.cbrt(C.Mlr / M), mt = fragMat(T), mp = fragMat(P);
      rem = makeBlob(mt, R, C.Mlr, { heat: Math.max(heat, .7), name: (T.name || '') + ' 잔해' });
      rem.lobes = [makeLobe(new V3(-R * .22, 0, 0), R * .85, mt), makeLobe(new V3(R * .3, R * .1, 0), R * .65, mp)];
      buildBlob(rem);
      rem.pos.copy(com); rem.vel.copy(vcm); rem.group = gid; rem.ghostUntil = st.simTime + .6;
      addBody(rem);
    }
    if (T.kind === 'planet') st.kills++;
    retarget(T, rem || vcm); retarget(P, rem || vcm);
    kill(T); kill(P);
  }
  spawnFragments(T, P, Math.max(0, M - C.Mlr), com, vcm, vex, contact, gid, heat, Rc);
  if (Rc > 1.2 || T.kind === 'planet') shatterFx(com, contact, n, Rc, vex, vcm, T);
  else mergeFx(contact, C, Rc, null);
  report(T, P, C, 0);
}
function spawnFragments(T, P, mass, center, vcm, vex, blast, gid, heat, Rc) {
  if (mass <= 0) return;
  const rho = (T.mass + P.mass) / (T.radius ** 3 + P.radius ** 3);
  let N = clamp(Math.round(4 + Math.cbrt(mass / rho) * 5), 3, 22);
  N = Math.min(N, Math.max(0, MAXB - liveCount()));
  const w = Array.from({ length: N }, () => Math.pow(Math.random(), 2.5) + .02), sw = w.reduce((s, x) => s + x, 0);
  for (let i = 0; i < N; i++) {
    const m = mass * .75 * w[i] / sw, r = Math.cbrt(m / rho);
    if (r < .05) continue;
    const src = Math.random() < T.mass / (T.mass + P.mass) ? T : P;
    const f = makeFrag(src, r, m, heat * rand(.6, 1.1));
    f.pos.copy(center).addScaledVector(rndIn(_a), Math.max(0, Rc - r) * .85);
    const dir = _b.subVectors(f.pos, blast).normalize();
    f.vel.copy(vcm).addScaledVector(dir, vex * rand(.5, 1.5)).addScaledVector(rndUnit(_c), vex * .2);
    f.group = gid; f.ghostUntil = st.simTime + .6;
    addBody(f);
  }
  const nd = clamp(Math.round(Rc * 60), 20, 600), col = new THREE.Color();
  for (let i = 0; i < nd; i++) {
    const src = i & 1 ? T : P; col.copy(src.tint || new THREE.Color(.8, .78, .75)).multiplyScalar(rand(.6, 1));
    const p = _a.copy(center).addScaledVector(rndIn(_c), Rc * .9);
    const v = _d.subVectors(p, blast).normalize().multiplyScalar(vex * rand(.4, 1.8)).add(vcm).addScaledVector(rndUnit(_c), vex * .3);
    debris.emit(p, v, Rc * rand(.012, .05) + .01, col, rand(.4, 1));
  }
}
// 크레이터에서 튀어나간 물질: 대부분 탈출속도보다 느려 다시 떨어진다
function spawnEjecta(T, P, mass, contact, n) {
  const g = G(), vesc = Math.sqrt(2 * g * T.mass / T.radius), rho = P.mass / P.radius ** 3 || 1;
  const big = Math.min(5, Math.max(0, MAXB - liveCount())), gid = bid++;
  for (let i = 0; i < big; i++) {
    const m = mass * .1 * rand(.4, 1.6), r = Math.cbrt(m / rho);
    if (r < .05) continue;
    const d = _a.copy(n).addScaledVector(rndUnit(_b), .7).normalize();
    const f = makeFrag(Math.random() < .5 ? T : P, r, m, rand(.4, 1));
    f.pos.copy(contact).addScaledVector(d, r * 1.6 + T.radius * .02);
    f.vel.copy(T.vel).addScaledVector(d, vesc * rand(.5, 1.15));
    f.group = gid; f.ghostUntil = st.simTime + .4;
    addBody(f);
  }
  const nd = clamp(Math.round(Math.cbrt(mass / rho) * 40), 6, 260), col = new THREE.Color();
  for (let i = 0; i < nd; i++) {
    col.copy((Math.random() < .5 ? T : P).tint || new THREE.Color(.8, .76, .7)).multiplyScalar(rand(.6, 1));
    const d = _a.copy(n).addScaledVector(rndUnit(_b), rand(.2, .9)).normalize();
    debris.emit(_c.copy(contact).addScaledVector(n, .05 + T.radius * .01), _d.copy(T.vel).addScaledVector(d, vesc * rand(.2, 1.05)), Math.cbrt(mass / rho) * rand(.02, .08) + .01, col, rand(.3, 1));
  }
}
// 가스 행성: 단단한 표면이 없어 삼킨다
function gasAbsorb(T, P, C, n, contact, sinTheta) {
  const { com, vcm, L, M } = conserve(T, P);
  T.mass = M; T.pos.copy(com); T.vel.copy(vcm); T.w.copy(L.divideScalar(.4 * M * T.radius ** 2));
  const theta = clamp(craterAngle(T, P, C.v, sinTheta, G()) * 1.5, .02, 1);
  retarget(P, T); kill(P);
  addCrater(T, n, theta);
  const pw = clamp(Math.log10(C.QR * C.M + 1) / 7, 0, 1), r = theta * T.radius;
  fx.flash(contact, r * 3 + 1, new THREE.Color(.9, .65, .4), .4 + pw);
  fx.ring(contact.clone().addScaledVector(n, .1), n, r * .4, r * 4 + 2, new THREE.Color(1, .6, .3), 1.2 + pw);
  const vp = Math.sqrt(G() * T.mass / T.radius) * .3;
  for (let i = 0; i < 60 + r * 40 && i < 1200; i++) {
    const d = _a.copy(n).addScaledVector(rndUnit(_b), .45).normalize();
    sparks.emit(contact, _c.copy(T.vel).addScaledVector(d, vp * rand(.15, 1)), rand(1.5, 4), rand(.3, .9) * (1 + r * .05), 1, .8, .5, .8, P_GRAV | P_HOT | P_COLLIDE);
  }
  flashAt(contact, pw); sfx.impact(pw, near(contact)); shake(pw * near(contact));
  report(T, P, C, theta);
}

function absorb(A, X) {
  const { vcm, M } = conserve(A, X);
  A.vel.copy(vcm);
  const big = X.mass > A.mass * .05;
  if (A.kind === 'bh') {
    A.mass = M; setRadius(A, bhRadius(M));
    A.feed = Math.min(3, A.feed + .4 + X.mass / A.mass * 10);
    const ax = new V3(0, 0, 1).applyQuaternion(A.core.children[1].getWorldQuaternion(new THREE.Quaternion())).normalize();
    const cnt = clamp(X.radius * 120, 40, 1500);
    for (let i = 0; i < cnt; i++) {
      const p = _a.copy(X.pos).addScaledVector(rndIn(_c), X.radius);
      const r = _b.subVectors(p, A.pos), d = r.length() || 1;
      const t = _c.crossVectors(ax, r).normalize();
      sparks.emit(p, _d.copy(A.vel).addScaledVector(t, Math.sqrt(G() * A.mass / d) * rand(.6, .95)).addScaledVector(r, -2 / d), rand(2, 6), rand(.2, .6) * (1 + X.radius * .1), 1, .6, .3, 1, P_GRAV | P_HOT | P_COLLIDE);
    }
    if (X.kind === 'bh') { fx.shell(A.pos, A.radius * 2, A.radius * 80, new THREE.Color(.6, .7, 1), 3); toast('블랙홀 병합 — 중력파 방출'); }
    else if (big || X.kind === 'planet') toast(`블랙홀이 ${X.name}을(를) 삼켰습니다`);
    sfx.absorb();
  } else {
    A.mass = M; A.pulse = Math.min(2.2, A.pulse + .3 + X.mass / A.mass * 20);
    const n = new V3().subVectors(X.pos, A.pos).normalize();
    const c = A.pos.clone().addScaledVector(n, A.radius);
    const cnt = clamp(X.radius * 150, 30, 1800), vs = Math.sqrt(G() * A.mass / A.radius) * .1;
    for (let i = 0; i < cnt; i++) {
      const d = _a.copy(n).addScaledVector(rndUnit(_b), .55).normalize();
      sparks.emit(c, _c.copy(A.vel).addScaledVector(d, vs * rand(.1, .6)), rand(1.5, 5), rand(.4, 1.4) * (1 + X.radius * .1), 1.2, .9, .5, 1, P_GRAV | P_HOT | P_COLLIDE);
    }
    fx.ring(c, n, A.radius * .02, A.radius * (.1 + X.radius / A.radius * 2), new THREE.Color(1, .75, .4), 2);
    if (X.kind === 'planet' || X.kind === 'bh') toast(`${A.name}이(가) ${X.name}을(를) 증발시켰습니다`);
    sfx.impact(.6, near(c));
  }
  if (X.kind === 'planet') st.kills++;
  fx.flash(X.pos, X.radius * 3 + .5, new THREE.Color(1, .7, .4), .6);
  retarget(X, A); kill(X);
}

// 조석 붕괴: 로슈 한계 안쪽을 스치거나 도는 천체 (곧장 떨어지는 천체는 부서지기 전에 충돌)
function tidalCheck() {
  const g = G();
  for (const P of st.bodies) {
    if (!P.alive || (P.kind !== 'planet' && P.kind !== 'blob') || st.simTime < P.tidalSafeUntil) continue;
    if (P.kind === 'blob' && P.radius < .12) continue;
    const k = P.kind === 'blob' ? (P.heat > .5 ? 2.44 : 1.52) : (P.molten > .5 ? 2.44 : 1.26);
    for (const B of st.bodies) {
      if (!B.alive || B === P || B.mass < 4 * P.mass) continue;
      const d = P.pos.distanceTo(B.pos), rl = k * P.radius * Math.cbrt(B.mass / P.mass);
      if (d < rl && d > B.cr + P.cr) {
        const vr = _a.subVectors(P.vel, B.vel).dot(_b.subVectors(B.pos, P.pos).normalize());
        if (vr < .6 * Math.sqrt(g * B.mass / d)) { tidal(P, B); break; }
      }
    }
  }
  flushPending();
}
function tidal(P, B) {
  const ex = Math.sqrt(G() * P.mass / P.radius) * .22, gid = bid++;
  if (P.ptype === 3) {
    for (let i = 0; i < 2000; i++) {
      const p = _a.copy(P.pos).addScaledVector(rndIn(_c), P.radius);
      sparks.emit(p, _b.copy(P.vel).addScaledVector(rndUnit(_c), ex * rand(.2, 1.5)), rand(8, 25), P.radius * rand(.05, .15), .45, .4, .35, .6, P_GRAV | P_COLLIDE);
    }
  } else {
    const rho = P.mass / P.radius ** 3;
    let N = clamp(Math.round(5 + P.radius * 4), 5, 16); N = Math.min(N, Math.max(0, MAXB - liveCount()));
    const w = Array.from({ length: N }, () => Math.random() + .3), sw = w.reduce((s, x) => s + x, 0);
    const along = new V3().subVectors(P.pos, B.pos).normalize();
    for (let i = 0; i < N; i++) {
      const m = P.mass * w[i] / sw, r = Math.cbrt(m / rho);
      const f = makeFrag(P, r, m, Math.max(P.heat || 0, P.molten || 0, .2));
      const off = N > 1 ? (i / (N - 1) - .5) * 2 : 0;
      f.pos.copy(P.pos).addScaledVector(along, off * P.radius * 1.2).addScaledVector(rndIn(_a), P.radius * .3);
      f.vel.copy(P.vel).addScaledVector(along, off * ex).addScaledVector(rndUnit(_b), ex * .2);
      f.group = gid; f.ghostUntil = st.simTime + 1.5; f.noMergeUntil = st.simTime + 10; f.tidalSafeUntil = st.simTime + 10;
      addBody(f);
    }
  }
  retarget(P, P.vel);
  if (P.kind === 'planet') st.kills++;
  kill(P);
  fx.flash(P.pos, P.radius * 3, new THREE.Color(1, .6, .3), 1);
  if (P.radius > .4) { toast(`조석력(로슈 한계)이 ${P.name}을(를) 찢었습니다`); sfx.shatter(); cine(1.2); }
}

// 성장: 둥근 행성 → 항성 점화
function growth() {
  for (const b of st.bodies) {
    if (!b.alive) continue;
    if (b.kind === 'blob' && b.radius >= PLANET_R && b.lobes.length === 1 && b.lobes[0].c.lengthSq() < .02 && b.heat < .9) toPlanet(b);
    else if ((b.kind === 'planet' || b.kind === 'blob') && b.mass >= STAR_M) toStar(b);
  }
  flushPending();
}
function toPlanet(b) {
  const c = b.comp;
  const key = c.ice >= .45 ? 'europa' : c.ice >= .12 ? 'earth' : c.volc >= .4 ? 'io' : c.red >= .35 ? 'mars' : c.metal >= .5 ? 'mercury' : 'moon';
  const kind = { europa: '얼음', earth: '바다', io: '화산', mars: '사막', mercury: '금속', moon: '암석' }[key];
  const P = makePlanet(key, b.radius, b.mass, { name: `새 ${b.radius < 3.2 ? '왜행성' : '행성'} (${kind}형)` });
  P.pos.copy(b.pos); P.vel.copy(b.vel); P.w.copy(b.w); P.molten = Math.min(1.5, b.heat * 1.4 + .35);
  retarget(b, P); kill(b); addBody(P);
  fx.flash(P.pos, P.radius * 2.2, new THREE.Color(.8, .65, .45), .9);
  fx.ring(P.pos, camera.getWorldDirection(new V3()).negate(), P.radius * 1.1, P.radius * 5, new THREE.Color(.55, .75, 1), 1.6, .03);
  toast(`${P.name} 탄생 — 자체 중력으로 둥글어졌습니다`); sfx.whoosh(true);
}
function toStar(P) {
  const s = makeStar(P.radius * 1.35, P.mass, 0xffa060, '새 항성');
  s.pos.copy(P.pos); s.vel.copy(P.vel);
  retarget(P, s); kill(P); addBody(s);
  fx.flash(s.pos, s.radius * 8, new THREE.Color(1.2, 1, .7), 2.5);
  fx.shell(s.pos, s.radius, s.radius * 12, new THREE.Color(1, .8, .5), 3.5, s.vel);
  toast('수소 핵융합 점화 — 새로운 항성 탄생'); sfx.shatter(); cine(2);
}

// 카메라가 따라가던 천체가 사라지면 대상 교체
function retarget(dead, to) {
  if (cam.follow !== dead) return;
  if (to instanceof Body) cam.follow = to;
  else if (st.sandbox) cam.follow = null;
  else cam.follow = { ghost: true, alive: true, name: dead.name, pos: dead.pos.clone(), vel: to.clone(), radius: dead.radius, mass: dead.mass, destroyed: true };
}

// ───────────────────────── 크레이터 ─────────────────────────
function addCrater(P, nWorld, theta) {
  const d = nWorld.clone().applyQuaternion(P.surf.quaternion.clone().invert()).normalize();
  P.craters.push({ d, theta, birth: st.simTime });
  if (P.craters.length > S.MAXC) P.craters.shift();
  const u = P.mat.uniforms;
  P.craters.forEach((c, i) => { u.uCraters.value[i].set(c.d.x, c.d.y, c.d.z, c.theta); u.uCBirth.value[i] = c.birth; });
  u.uCCount.value = P.craters.length;
  if (theta >= .02 && P.ptype !== 3) deform(P, d, theta);
}
function deform(P, d, theta) {
  const geo = P.surf.geometry, pos = geo.attributes.position, arr = pos.array;
  if (!P.dirs) {
    P.dirs = new Float32Array(arr.length); P.radii = new Float32Array(pos.count).fill(1);
    for (let i = 0; i < pos.count; i++) { _a.fromArray(arr, i * 3).normalize(); _a.toArray(P.dirs, i * 3); }
  }
  // 깊이/지름 비: 작은 크레이터 ≈ 0.2, 큰 분지는 얕아짐
  const depth = Math.min(theta * .2, .1 + theta * .06), rim = depth * .35, cosLim = Math.cos(Math.min(theta * 2.2, Math.PI)), dirs = P.dirs, radii = P.radii;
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
const GU_FLASH = { pos: S.GU.uFlashPos.value, k: 0 };
function flashAt(p, pw) {
  GU_FLASH.pos.copy(p); GU_FLASH.k = Math.max(GU_FLASH.k, .4 + pw * 3);
  flashLight.position.copy(p); flashLight.intensity = Math.max(flashLight.intensity, 400 + pw * 6000);
}
function impactFx(contact, n, C, cr, P, imp) {
  const KE = C.QR * C.M, pw = clamp(Math.log10(KE + 1) / 6, 0, 1), g = G();
  const hot = new THREE.Color(1, .72, .42);
  fx.flash(contact.clone().addScaledVector(n, cr * .2), Math.min(cr * 2.2 + .5, P.radius * 1.1), hot.multiplyScalar(.65), .25 + pw * .5);
  if (cr > .5) fx.flash(contact, Math.min(cr * 1.2, P.radius * .8), new THREE.Color(1, .9, .8), .12);
  fx.ring(contact.clone().addScaledVector(n, .02), n, cr * .5, cr * 5 + .5, new THREE.Color(1, .65, .35), .8 + pw * 1.4, cr > 3 ? .05 : .09);
  if (cr > P.radius * .5) fx.shell(P.pos, P.radius * 1.02, P.radius * 2.4, new THREE.Color(.45, .22, .08), 2.2, P.vel);
  const vesc = Math.sqrt(2 * g * P.mass / P.radius);
  const ns = clamp(30 + cr * 90, 30, 1000);
  for (let i = 0; i < ns; i++) {
    const d = _a.copy(n).addScaledVector(rndUnit(_b), rand(.3, 1.1)).normalize();
    sparks.emit(contact, _c.copy(P.vel).addScaledVector(d, vesc * rand(.08, .75) * (.5 + pw)), rand(.8, 3.2), rand(.1, .4) * (1 + cr * .04) * Math.min(1, P.radius / 4 + .3), 1, .7, .42, .55, P_GRAV | P_HOT | P_COLLIDE);
  }
  if (imp?.comp?.metal > .5) for (let i = 0; i < 80; i++) sparks.emit(contact, _c.copy(P.vel).addScaledVector(_a.copy(n).addScaledVector(rndUnit(_b), .8).normalize(), vesc * rand(.2, .7)), rand(.4, 1.2), rand(.05, .2), 1.6, 1.4, 1.2, 1, P_GRAV | P_HOT);
  const dc = P.pr?.earth && P.boil < .5 ? [.3, .29, .28] : P.ptype === 5 ? [.6, .68, .75] : P.ptype === 1 ? [.34, .18, .1] : [.2, .18, .17];
  const nu = clamp(cr * 30, 4, 220);
  for (let i = 0; i < nu; i++) {
    const d = _a.copy(n).addScaledVector(rndUnit(_b), .9).normalize();
    dust.emit(_c.copy(contact).addScaledVector(rndIn(_d), cr * .4), _d.copy(P.vel).addScaledVector(d, rand(.5, 3) * (1 + cr * .35)), rand(2.5, 7), cr * rand(.35, .9) + .1, dc[0], dc[1], dc[2], .55, P_DRAG | P_GROW);
  }
  if (imp?.comet) for (let i = 0; i < 120; i++) dust.emit(contact, _c.copy(P.vel).addScaledVector(_a.copy(n).addScaledVector(rndUnit(_b), .7), rand(2, 9)), rand(2, 5), rand(.3, 1.2), .85, .92, 1, .7, P_DRAG | P_GROW);
  if (P.atmo && P.atmoLoss < .9 && cr > .6) {
    for (let i = 0; i < cr * 8 && i < 60; i++) sparks.emit(_c.copy(contact).addScaledVector(rndIn(_d), cr * .3), _a.copy(P.vel).addScaledVector(n, rand(1, 4) * (1 + cr * .3)).addScaledVector(rndUnit(_b), rand(.2, 1.5)), rand(1, 2.5), cr * rand(.12, .28), 1, .55, .25, .22, P_HOT | P_DRAG | P_GROW);
  }
  flashAt(contact, pw);
  const k = near(contact);
  sfx.impact(pw * pw * 1.3, k); shake(pw * pw * 1.6 * k);
}
let mergeToastT = -99;
function mergeFx(p, C, rs, S) {
  const KE = C.QR * C.M, Q = C.QR, pw = clamp(Math.log10(KE + 1) / 6, 0, 1), vs = Math.sqrt(Q) + .05;
  const base = S ? S.vel : new V3();
  const ns = clamp(Math.round(6 + Q * 30 + rs * 20), 6, 700);
  for (let i = 0; i < ns; i++) sparks.emit(p, _a.copy(base).addScaledVector(rndUnit(_b), vs * rand(.2, 1.2)), rand(.4, 1.6), rand(.03, .12) * (1 + rs * .6), 1, .7, .4, .8, P_HOT | P_GRAV);
  if (S) {
    const out = new V3().subVectors(p, S.pos).normalize(), col = new THREE.Color();
    const nd = clamp(Math.round(Q * 8 + rs * 10), 2, 90);
    for (let i = 0; i < nd; i++) {
      const d = _a.copy(out).addScaledVector(rndUnit(_b), .8).normalize();
      col.copy(S.tint).multiplyScalar(rand(.7, 1));
      debris.emit(_c.copy(S.pos).addScaledVector(d, S.cr * 1.04), _d.copy(S.vel).addScaledVector(d, vs * rand(.3, 1) + .05), rs * rand(.04, .12) + .005, col, rand(.2, .8) * Math.min(1, Q / 2));
    }
  }
  if (Q > .2) for (let i = 0; i < clamp(Q * 20, 3, 120); i++) dust.emit(p, _a.copy(base).addScaledVector(rndUnit(_b), rand(.1, .6) * (1 + rs)), rand(2, 5), rs * rand(.4, 1) + .05, .2, .18, .17, .45, P_DRAG | P_GROW);
  if (Q > 1) fx.flash(p, rs * 2 + .3, new THREE.Color(.8, .45, .2), .3 + pw * .4);
  if (Q > 3 && S) fx.ring(p, new V3().subVectors(p, S.pos).normalize(), rs * .5, rs * 4 + .5, new THREE.Color(1, .6, .3), 1 + pw);
  flashAt(p, pw * .6);
  const k = near(p); sfx.impact(pw * pw * 1.2 + .05, k); shake(pw * pw * k);
  if (Q > MELT_Q && S) { cine(.8); if (st.simTime - mergeToastT > 4) { mergeToastT = st.simTime; toast('충돌 에너지로 녹아내립니다'); } }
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
    sparks.emit(_a.copy(center).addScaledVector(d, R * rand(.2, 1)), _c.copy(vcm).addScaledVector(d, ex * rand(.2, 2)), rand(1.5, 6), rand(.2, .7) * (R * .04 + .2), 1, .62, .32, .45, P_GRAV | P_HOT | P_COLLIDE);
  }
  const dc = P.ptype === 5 ? [.45, .52, .6] : P.ptype === 1 ? [.26, .13, .07] : [.15, .13, .12];
  for (let i = 0; i < 220; i++) {
    const d = rndUnit(_b);
    dust.emit(_a.copy(center).addScaledVector(d, R * rand(.3, 1.1)), _c.copy(vcm).addScaledVector(d, ex * rand(.08, .5)), rand(6, 14), R * rand(.25, .6), dc[0], dc[1], dc[2], .4, P_DRAG | P_GROW);
  }
  flashAt(center, 1); flashLight.intensity = 15000;
  sfx.shatter(); shake(2.5 * near(center)); cine(2.4);
}
// 충돌 결과를 실제 단위로 알려줌
let reportT = -99;
function report(T, P, C, theta) {
  const sizeOK = T.radius > .15 && (P.radius > .15 || T.kind === 'planet');
  if (!sizeOK || (st.simTime - reportT < 1.5 && C.type !== 'shatter' && C.type !== 'disrupt')) return;
  reportT = st.simTime;
  const v = fmtSpeed(C.v);
  const msg = {
    merge: `합체 · 충돌 속도 ${v} (탈출속도 ${fmtSpeed(C.vesc)} 이하)`,
    accrete: T.kind === 'planet' ? `충돌 · ${v} · 크레이터 지름 ${fmtKm(theta * T.radius * 2)}` : `부분 강착 · ${v} · ${Math.max(1, Math.round((1 - C.Mlr / C.M) * 100))}%가 튕겨 나감`,
    graze: `스치고 지나감 (hit-and-run) · ${v}`,
    disrupt: `파괴적 충돌 · ${v} · 가장 큰 덩어리 ${Math.round(C.Mlr / C.M * 100)}%`,
    shatter: `완전 분쇄 · ${v} · 에너지가 파괴 문턱의 ${(C.QR / C.Qs).toFixed(1)}배`,
  }[C.type];
  toast(msg);
}

// ───────────────────────── 발사 ─────────────────────────
function createFromItem(it) {
  const k = st.sizeMul;
  if (it.kind === 'planet') { const pr = PT[it.preset]; const R = pr.R * k; return makePlanet(it.preset, R, massOf(R, pr.gcc)); }
  if (it.kind === 'star') return makeStar(it.R * k, it.M * k ** 3, it.col, it.name);
  if (it.kind === 'bh') return makeBH(it.M * k ** 3);
  const m = MATS[it.mat], R = it.R * k;
  return makeBlob(m, R, massOf(R, m.gcc), { name: it.name, heat: it.heat || 0, comet: it.comet });
}
const itemRadius = (it) => it.kind === 'bh' ? bhRadius(it.M * st.sizeMul ** 3) * 3 : (it.R || PT[it.preset]?.R || 1) * st.sizeMul;
function spawnProjectile(it, target, tBody, dirOverride) {
  if (liveCount() >= MAXB) { toast('천체가 너무 많아요. 지우기를 눌러 정리하세요'); return; }
  const b = createFromItem(it);
  camera.updateMatrixWorld();
  const right = _a.setFromMatrixColumn(camera.matrixWorld, 0).clone(), up = _b.setFromMatrixColumn(camera.matrixWorld, 1).clone();
  const back = _c.subVectors(camera.position, target).normalize().clone();
  const dir = dirOverride ? dirOverride.clone() : back.addScaledVector(right, (Math.random() < .5 ? -1 : 1) * rand(.35, .75)).addScaledVector(up, rand(-.25, .4)).normalize();
  const big = b.kind !== 'blob';
  const dist = Math.max(cam.dist * 1.2, 6) + (tBody ? tBody.radius * 2.5 : 0) + b.radius * (big ? 7 : 4);
  b.pos.copy(target).addScaledVector(dir, dist);
  b.vel.subVectors(target, b.pos).normalize().multiplyScalar(st.launchSpeed * (it.speedMul || 1));
  if (tBody) b.vel.add(tBody.vel);
  addBody(b); sfx.whoosh(big);
  return b;
}
function fire(sx, sy) {
  const it = ITEMS[st.item];
  const ray = rayAt(sx, sy), hit = pick(ray);
  let target, tBody;
  if (hit) { target = hit.point; tBody = hit.body; } else { tBody = focusBody(); target = ray.closestPointToPoint(cam.target, new V3()); }
  if (it.kind === 'shower') {
    const dir = _c.subVectors(camera.position, target).normalize().addScaledVector(_a.setFromMatrixColumn(camera.matrixWorld, 0), rand(-.8, .8)).addScaledVector(_b.setFromMatrixColumn(camera.matrixWorld, 1), rand(.1, .5)).normalize().clone();
    const rr = tBody ? tBody.radius * .8 : 3;
    for (let i = 0; i < 18; i++) st.queue.push({ t: st.simTime + i * rand(.02, .08), fn: () => spawnProjectile(ITEMS.find(x => x.id === (Math.random() < .75 ? 'meteor' : 'asteroid')), target.clone().addScaledVector(rndIn(_a), rr), tBody, dir.clone().addScaledVector(rndUnit(_b), .06).normalize()) });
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
  toast(`원궤도 속도 ${fmtSpeed(v)} · 주기 ${fmtDuration(2 * Math.PI * r.length() / v * U.s)}`);
}
// 던지기 예상 궤도 (주요 천체도 함께 적분)
function predict(p0, v0) {
  const srcs = live().filter(b => b.mass > 1e-4).sort((a, b) => b.mass - a.mass).slice(0, 10).map(b => ({ p: b.pos.clone(), v: b.vel.clone(), m: b.mass, r: b.cr, a: new V3() }));
  const p = p0.clone(), v = v0.clone(), arr = predGeo.attributes.position.array, g = G(), acc = new V3();
  const vref = Math.max(v.length(), Math.sqrt(g * (srcs[0]?.m || 1e-3) / Math.max(cam.dist, 1e-3)), 1e-4);
  const h = clamp(cam.dist / vref / 300, 1e-4, 2);
  let n = 0;
  for (let s = 0; s < 1800 && n < 600; s++) {
    for (const a of srcs) a.a.set(0, 0, 0);
    for (let i = 0; i < srcs.length; i++) for (let j = i + 1; j < srcs.length; j++) {
      const A = srcs[i], B = srcs[j]; _a.subVectors(B.p, A.p); const d2 = Math.max(_a.lengthSq(), (A.r + B.r) ** 2);
      const f = g / (d2 * Math.sqrt(d2)); A.a.addScaledVector(_a, f * B.m); B.a.addScaledVector(_a, -f * A.m);
    }
    acc.set(0, 0, 0); let hit = false;
    for (const a of srcs) { _a.subVectors(a.p, p); const d2 = _a.lengthSq(); if (d2 < a.r * a.r) hit = true; acc.addScaledVector(_a, g * a.m / (d2 * Math.sqrt(d2) + 1e-12)); }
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
    const s = new THREE.Sphere(b.pos, Math.max(b.kind === 'blob' ? b.cr : b.radius, b.kind === 'bh' ? b.radius * 3 : cam.dist * .01));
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
let gesture = null, holdTimer = 0, autoTimer = 0, pinch = null, thr = null;
function stopAuto() { clearTimeout(holdTimer); clearInterval(autoTimer); autoTimer = 0; }
// 던지는 세기: 화면 크기에 맞는 궤도 속도 규모 (작은 소행성도 큰 행성도 자연스럽게)
function throwScale() {
  const F = focusBody(), m = F ? F.mass : 1e-3;
  const vc = Math.sqrt(G() * m / Math.max(cam.dist / 3, 1e-3));
  return Math.max(2 * vc, .02) / cam.dist * (st.launchSpeed / (st.sandbox ? 4 : 44));
}
function throwVel() { const v = new V3().subVectors(thr.start, thr.end).multiplyScalar(throwScale()); if (thr.F) v.add(thr.F.vel); return v; }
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
      aimRing.position.copy(p); aimRing.scale.setScalar(Math.max(itemRadius(ITEMS[st.item]) * 2.8, cam.dist * .05)); aimRing.visible = true;
      predict(thr.start, throwVel());
      return;
    }
  }
  gesture = 'pending';
  const it = ITEMS[st.item];
  if (st.mode === 'launch' && (it.kind === 'blob' || it.kind === 'shower')) {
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
    cam.zoomT = clamp(pinch.z * pinch.d / Math.max(10, Math.hypot(a.x - b.x, a.y - b.y)), .5, 2e5);
    const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
    cam.yaw -= (cx - pinch.cx) * .005; cam.pitch = clamp(cam.pitch + (cy - pinch.cy) * .005, -1.5, 1.5); pinch.cx = cx; pinch.cy = cy;
    return;
  }
  if (gesture === 'pending' && Math.hypot(e.clientX - q.sx, e.clientY - q.sy) > 7) { gesture = 'rotate'; clearTimeout(holdTimer); }
  if (gesture === 'rotate') { cam.yaw -= dx * .006; cam.pitch = clamp(cam.pitch + dy * .006, -1.5, 1.5); cam.vy = -dx * .006; cam.vp = dy * .006; }
  if (gesture === 'throw' && thr) {
    const p = planeAt(e.clientX, e.clientY, thr.F); if (!p) return;
    thr.end.copy(p);
    const arr = arrowGeo.attributes.position.array; thr.start.toArray(arr, 0); _a.copy(thr.start).addScaledVector(thr.start.clone().sub(thr.end), 1).toArray(arr, 3);
    arrowGeo.attributes.position.needsUpdate = true; arrow.visible = true;
    predict(thr.start, throwVel());
  }
});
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
    else if (liveCount() < MAXB) {
      const b = createFromItem(it); b.pos.copy(thr.start); b.vel.copy(throwVel()); addBody(b); sfx.whoosh(false);
      const rel = thr.F ? b.vel.clone().sub(thr.F.vel).length() : b.vel.length();
      if (rel > 1e-4) toast(`속도 ${fmtSpeed(rel)}`);
    }
    thr = null; predLine.visible = arrow.visible = aimRing.visible = false;
  }
  stopAuto();
  if (ptrs.size === 0) gesture = null; else if (gesture === 'pinch') gesture = 'none';
}
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);
canvas.addEventListener('wheel', (e) => { e.preventDefault(); cam.zoomT = clamp(cam.zoomT * Math.exp(e.deltaY * .0012), .5, 2e5); }, { passive: false });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('dblclick', (e) => { const h = pick(rayAt(e.clientX, e.clientY)); if (h) setFollow(h.body); });
function setFollow(b) { cam.follow = b; cam.zoomT = clamp((b.kind === 'blob' ? b.cr : b.radius) * 5 + .5, .8, 2e5); toast(`${b.name} · 지름 ${fmtKm(b.radius * 2)} · ${fmtMass(b.mass)}`); }
addEventListener('keydown', (e) => {
  if (e.code === 'Space') { togglePause(); e.preventDefault(); }
  const n = parseInt(e.key, 10);
  if (n >= 1 && n <= 9) { const l = ITEMS.map((it, i) => [it, i]).filter(([it]) => it.page === st.page)[n - 1]; if (l) selectItem(l[1]); }
  if (e.key === 'r' || e.key === 'R') loadScene(st.sceneId);
});

// ───────────────────────── 화면 UI ─────────────────────────
const thumbs = {};
const hotbar = $('hotbar');
function renderHotbar() {
  hotbar.innerHTML = '';
  const arrowBtn = (dir) => { const a = document.createElement('button'); a.className = 'parrow'; a.innerHTML = ICONS[dir < 0 ? 'left' : 'right']; a.title = '다른 천체 묶음'; a.setAttribute('aria-label', a.title); a.onclick = () => setPage((st.page + dir + PAGES.length) % PAGES.length); return a; };
  hotbar.appendChild(arrowBtn(-1));
  ITEMS.forEach((it, i) => { if (it.page === st.page) hotbar.appendChild(slotEl(it, i)); });
  hotbar.appendChild(arrowBtn(1));
  markSel();
}
function itemInfo(it) {
  if (it.kind === 'shower') return '작은 유성체 18개가 한꺼번에';
  if (it.kind === 'bh') return it.note;
  const R = it.R ?? PT[it.preset].R, gcc = it.kind === 'planet' ? PT[it.preset].gcc : it.kind === 'blob' ? MATS[it.mat].gcc : null;
  return `지름 ${fmtKm(R * 2)}` + (gcc ? ` · 밀도 ${gcc} g/cm³` : '') + (it.note ? ` · ${it.note}` : '');
}
function slotEl(it, i) {
  const d = document.createElement('button'); d.className = 'slot'; d.title = `${it.name} — ${itemInfo(it)}`; d.dataset.i = i;
  const src = thumbs[it.id];
  d.innerHTML = `<div class="c">${src ? `<img class="th" src="${src}" alt="">` : it.kind === 'shower' ? `<div class="th shower">${ICONS.impact}</div>` : '<div class="th ph"></div>'}</div><div class="n">${it.name}</div>`;
  d.onclick = () => selectItem(i);
  return d;
}
function markSel() { hotbar.querySelectorAll('.slot').forEach(c => c.classList.toggle('on', +c.dataset.i === st.item)); }
function setPage(p, quiet) { st.page = p; if (ITEMS[st.item].page !== p) st.item = ITEMS.findIndex(it => it.page === p); renderHotbar(); if (!quiet) { toast(PAGES[p]); sfx.click(); } }
function selectItem(i) { if (!ITEMS[i]) return; st.item = i; if (ITEMS[i].page !== st.page) { st.page = ITEMS[i].page; renderHotbar(); } markSel(); sfx.click(); }
function setMode(m, quiet) {
  st.mode = m; document.querySelectorAll('.mode[data-mode]').forEach(x => x.classList.toggle('on', x.dataset.mode === m));
  if (!quiet) toast({ launch: '발사: 누르면 발사, 꾹 누르면 연사', throw: '배치: 누르면 놓기, 끌면 던지기 (회전은 우클릭이나 두 손가락)', orbit: '궤도: 누른 곳에 원궤도로 배치' }[m]);
}
document.querySelectorAll('.mode[data-mode]').forEach(b => b.onclick = () => setMode(b.dataset.mode));
$('bClear').onclick = () => { for (const b of st.bodies) kill(b); for (const b of st.pending) kill(b); st.bodies = []; st.pending = []; st.queue = []; sparks.clear(); dust.clear(); debris.clear(); fx.clear(); cam.follow = null; toast('모두 지웠습니다'); };
$('bFocus').onclick = () => {
  const list = live().filter(b => b.kind !== 'blob' || b.radius > .3).sort((a, b) => b.mass - a.mass);
  if (!list.length) return;
  const i = list.indexOf(cam.follow); setFollow(list[(i + 1) % list.length]);
};
function togglePause() { st.paused = !st.paused; $('bPause').innerHTML = ICONS[st.paused ? 'play' : 'pause']; }
$('bPause').onclick = togglePause;
function updSpeedLabel() { $('speedTxt').textContent = '×' + +(st.speeds[st.speedIdx] * st.ffBoost).toFixed(2); }
{ // 탭: 배속 순환 / 꾹 누르기: 누르는 동안 점점 빨라짐
  const b = $('bSpeed'); let t0 = 0, held = false, iv = 0;
  b.onpointerdown = () => { t0 = performance.now(); held = false; clearInterval(iv); iv = setInterval(() => { const h = (performance.now() - t0) / 1000; if (h > .3) { held = true; st.ffBoost = Math.min(8, 1 + (h - .3) * 2.5); updSpeedLabel(); } }, 50); };
  const up = () => { if (!iv) return; clearInterval(iv); iv = 0; if (held) st.ffBoost = 1; else st.speedIdx = (st.speedIdx + 1) % st.speeds.length; updSpeedLabel(); };
  b.onpointerup = up; b.onpointercancel = up; b.onpointerleave = () => { if (held) up(); };
}
$('bReset').onclick = () => loadScene(st.sceneId);
function renderScenes() {
  const list = $('sceneList'); list.innerHTML = '';
  SCENES.forEach(s => {
    const b = document.createElement('button'); b.dataset.id = s.id;
    b.innerHTML = `${thumbs[s.thumb] ? `<img src="${thumbs[s.thumb]}" alt="">` : '<span class="ph"></span>'}<span>${s.name}</span>`;
    b.onclick = () => { loadScene(s.id); closePanels(); };
    list.appendChild(b);
  });
}
function closePanels() { $('pMenu').classList.remove('show'); $('pSet').classList.remove('show'); }
$('bMenu').onclick = () => { const s = !$('pMenu').classList.contains('show'); closePanels(); $('pMenu').classList.toggle('show', s); };
$('bSet').onclick = () => { const s = !$('pSet').classList.contains('show'); closePanels(); $('pSet').classList.toggle('show', s); };
const tg = (id, fn) => { const b = $(id); b.onclick = () => { const on = fn(); if (on !== undefined) b.classList.toggle('on', on); }; };
tg('tGrid', () => { const m = (grid.mode + 1) % 3; grid.setMode(m, st.ext); $('tGrid').querySelector('span').textContent = ['시공간 3D', '시공간 평면', '시공간 끔'][m]; return m !== 2; });
tg('tTrail', () => { st.trails = !st.trails; for (const b of live()) { if (st.trails && wantTrail(b)) makeTrail(b); else if (!st.trails && b.trail) { b.trail.dispose(); b.trail = null; } } return st.trails; });
tg('tCine', () => (st.cine = !st.cine));
tg('tSound', () => { sfx.init(); sfx.on = !sfx.on; return sfx.on; });
tg('tHQ', () => { st.hq = !st.hq; resize(); return st.hq; });
tg('tHelp', () => { $('help').classList.remove('hide'); closePanels(); });
const sliders = [];
const slider = (id, out, get, set, fmt) => { const r = $(id); const sync = () => { r.value = get(); $(out).textContent = fmt(get()); }; sync(); sliders.push(sync); r.oninput = () => { set(parseFloat(r.value)); $(out).textContent = fmt(get()); }; };
function syncSliders() { sliders.forEach(f => f()); }
slider('rSpeed', 'oSpeed', () => st.launchSpeed, v => st.launchSpeed = v, v => fmtSpeed(v));
slider('rSize', 'oSize', () => st.sizeMul, v => st.sizeMul = v, v => '×' + v.toFixed(1));
slider('rG', 'oG', () => st.gMul, v => { st.gMul = v; st.accOK = false; }, v => v === 1 ? '실제 값' : '×' + v.toFixed(1));
slider('rBloom', 'oBloom', () => bloom.strength, v => bloom.strength = v, v => v.toFixed(2));
$('bStart').onclick = () => { $('help').classList.add('hide'); sfx.init(); };

const toastBox = $('toast');
function toast(msg) {
  const d = document.createElement('div'); d.textContent = msg; toastBox.appendChild(d);
  while (toastBox.children.length > 3) toastBox.firstChild.remove();
  setTimeout(() => { d.classList.add('out'); setTimeout(() => d.remove(), 500); }, 2600);
}
function stageOf(b) {
  if (b.kind === 'bh') return ['블랙홀', 1];
  if (b.kind === 'star') return [b.name, 1];
  if (b.kind === 'planet') return [b.name, clamp(Math.log(b.mass / massOf(PLANET_R, 3)) / Math.log(STAR_M / massOf(PLANET_R, 3)), 0, 1)];
  let lo = .05;
  for (const [r, nm] of [[.3, '소행성'], [.8, '미행성'], [PLANET_R, '원시 행성']]) { if (b.radius < r) return [nm, clamp(Math.log(Math.max(b.radius, .05) / lo) / Math.log(r / lo), 0, 1)]; lo = r; }
  return ['원시 행성', 1];
}
function thumbOf(b) {
  if (!b) return '';
  if (b.kind === 'planet') return thumbs['p_' + b.preset] || '';
  if (b.kind === 'star') return thumbs.star || '';
  if (b.kind === 'bh') return thumbs.bh || '';
  const it = ITEMS.find(i => i.kind === 'blob' && MATS[i.mat]?.layer === b.layer); return thumbs[it?.id] || thumbs.b_rock || '';
}
let lastDot = null;
function setDot(src) { if (src !== lastDot) { lastDot = src; const d = $('iDot'); if (src) d.src = src; d.classList.toggle('empty', !src); } }
let curScale = 1;
function updateUI() {
  let b = null, name = '-', pct = 0, txt = '';
  if (st.sandbox) {
    for (const x of st.bodies) if (x.alive && (!b || x.mass > b.mass)) b = x;
    if (b) { const [nm, pr] = stageOf(b); name = nm; pct = pr; } else { name = '빈 우주'; txt = '천체를 놓아 보세요'; }
  } else {
    b = cam.follow;
    if (b && (b.destroyed || !b.alive)) { name = b.name; txt = '파괴됨'; b = null; }
    else if (b) { name = b.name; pct = b.kind === 'planet' ? clamp(1 - b.damage, 0, 1) : 1; }
  }
  if (b) txt = `지름 ${fmtKm(b.radius * 2)} · ${fmtMass(b.mass)}`;
  $('iName').textContent = name; $('iSub').textContent = txt; $('iBar').style.width = (pct * 100) + '%';
  setDot(thumbOf(b));
  $('sBodies').textContent = liveCount(); $('sDebris').textContent = debris.n; $('sHits').textContent = st.hits; $('sKills').textContent = st.kills;
  $('timeInfo').textContent = st.paused ? '정지' : `1초 = ${fmtDuration(curScale * U.s)}`;
}

// ───────────────────────── 루프 ─────────────────────────
function simulate(dt) {
  while (st.queue.length && st.queue[0].t <= st.simTime) st.queue.shift().fn();
  flushPending();
  if (!st.accOK) gravity();
  // 적분 간격: 가장 짧은 궤도·낙하 시간의 2% 이하
  const hmax = clamp(st.tdyn * .02, 1e-4, 1 / 30);
  const n = clamp(Math.ceil(dt / hmax), 1, 96), h = dt / n;
  for (let i = 0; i < n; i++) { step(h); st.simTime += h; }
  tidalCheck();
  const fc = focusBody();
  for (const b of st.bodies) if (b.alive && fc && b !== fc && b.pos.distanceTo(fc.pos) > Math.max(9000, fc.radius * 200)) kill(b);
  // 냉각 / 대기 진입 발광 / 혜성 꼬리
  const atm = st.bodies.filter(b => b.alive && b.kind === 'planet' && b.atmo && b.atmoLoss < .95);
  const light = S.GU.uLightPos.value;
  for (const b of st.bodies) {
    if (!b.alive) continue;
    b.heat = Math.max(0, b.heat - dt * (b.kind === 'blob' ? .035 / (1 + b.radius * .25) : .35));
    b.molten = Math.max(0, b.molten - dt * .012 / (1 + b.radius * .02));
    b.feed = Math.max(0, b.feed - dt * .25);
    b.pulse += (1 - b.pulse) * Math.min(1, dt * .8);
    if (b.kind === 'blob' && b.radius < 3) {
      for (const P of atm) {
        const alt = b.pos.distanceTo(P.pos) - P.radius, th = P.radius * .1;
        if (alt < th) {
          const vs = _a.subVectors(b.vel, P.vel).length();
          const inbound = _a.dot(_d.subVectors(b.pos, P.pos)) < 0;
          if (vs > 8 && inbound) {
            const k = (1 - alt / th) * (1 - P.atmoLoss);
            b.heat = Math.min(1.3, b.heat + dt * vs / 25 * k * 3);
            for (let i = 0; i < 2; i++) sparks.emit(_b.copy(b.pos).addScaledVector(rndIn(_c), b.radius * .6), _c.copy(P.vel).addScaledVector(_a, rand(.05, .3)).addScaledVector(rndUnit(_d), .3), rand(.3, .9), Math.min(b.radius * rand(.7, 1.4) + .05, 2), 1, .55, .25, .6 * k + .1, P_HOT | P_DRAG);
          }
        }
      }
    }
    if (b.comet) {
      const away = _a.subVectors(b.pos, light).normalize();
      for (let i = 0; i < 4; i++) sparks.emit(_b.copy(b.pos).addScaledVector(rndIn(_c), b.radius), _c.copy(b.vel).multiplyScalar(.85).addScaledVector(away, rand(1, 3) * (.5 + b.radius)).addScaledVector(rndUnit(_d), .2), rand(1.5, 3), b.radius * rand(1, 2.5), .45, .7, 1, .55, P_GROW);
      if (Math.random() < .5) dust.emit(b.pos, _c.copy(b.vel).multiplyScalar(.95).addScaledVector(away, rand(.3, 1) * (.5 + b.radius)), rand(2, 4), b.radius * rand(1, 2), .9, .85, .7, .25, P_GROW);
    }
  }
  const dirty = [];
  for (const b of st.bodies) if (b.alive && b.kind === 'blob') { relaxBlob(b, dt); if (b.shapeAcc > (b.lobes.length > 3 ? .07 : .035)) dirty.push(b); }
  dirty.sort((x, y) => y.shapeAcc - x.shapeAcc).slice(0, dirty.some(b => b.lobes.length > 3) ? 1 : 2).forEach(buildBlob);
  growth();
  const srcs = st.bodies.filter(b => b.alive && b.mass >= 1e-3).sort((a, b) => b.mass - a.mass).slice(0, 8);
  sparks.update(dt, srcs, G()); dust.update(dt, srcs, G()); debris.update(dt, srcs, G());
}
debris.onHit = (p, src, size) => {
  if (src.kind === 'bh') { src.feed = Math.min(3, src.feed + .01); return; }
  if (size > .05 && Math.random() < .35) for (let i = 0; i < 4; i++) sparks.emit(p, _a.copy(src.vel).addScaledVector(rndUnit(_b), rand(.1, .6) * Math.sqrt(G() * src.mass / src.radius) * .1), rand(.3, .7), size * 2 + .02, 1, .65, .35, .8, P_HOT);
};

const _q = new THREE.Quaternion(), _p = new V3();
function updateVisuals(dtReal, dt) {
  let star = null; for (const b of st.bodies) if (b.alive && b.kind === 'star' && (!star || b.mass > star.mass)) star = b;
  const LP = S.GU.uLightPos.value;
  if (star) { LP.copy(star.pos); sunSprite.visible = false; }
  else { LP.copy(cam.target).addScaledVector(DEFAULT_LIGHT, Math.max(3000, cam.dist * 60)); sunSprite.visible = true; sunSprite.position.copy(camera.position).addScaledVector(DEFAULT_LIGHT, camera.far * .5); sunSprite.scale.setScalar(camera.far * .045); }
  sunLight.position.copy(LP);
  S.GU.uNow.value = st.simTime; S.GU.uTime.value = st.simTime; S.GU.uCamPos.value.copy(camera.position);
  GU_FLASH.k *= Math.exp(-dtReal * 3.5); S.GU.uFlashCol.value.setRGB(1, .62, .35).multiplyScalar(GU_FLASH.k);
  flashLight.intensity *= Math.exp(-dtReal * 4);
  const bhs = [];
  for (const b of st.bodies) {
    if (!b.alive) continue;
    b.obj.position.copy(b.pos);
    updateBodyVisual(b, dt);
    if (b.kind === 'bh') bhs.push(b);
    if (b.trail) b.trail.update(b.pos, dt, .06);
  }
  const lu = lensPass.uniforms; let k = 0;
  const tanH = Math.tan(camera.fov * Math.PI / 360);
  for (const b of bhs.sort((a, b) => b.mass - a.mass)) {
    if (k >= 4) break;
    _p.copy(b.pos).applyMatrix4(camera.matrixWorldInverse); if (_p.z > -1e-3) continue;
    const d = -_p.z; _p.copy(b.pos).project(camera);
    lu.uBH.value[k].set(_p.x * .5 + .5, _p.y * .5 + .5, b.radius / (2 * d * tanH), 1); k++;
  }
  lu.uCount.value = k; lensPass.enabled = k > 0;
  starfield.position.copy(camera.position); milky.position.copy(camera.position);
  starfield.scale.setScalar(camera.far * .45); milky.scale.setScalar(camera.far * .9);
  grade.uniforms.uTime.value = performance.now() / 1000;
}
// 천체 하나의 회전·유니폼 갱신 (썸네일 렌더에서도 사용)
function updateBodyVisual(b, dt) {
  const wl = b.w.length();
  if (b.kind === 'planet') {
    if (wl > 1e-6 && dt > 0) { _q.setFromAxisAngle(_p.copy(b.w).divideScalar(wl), wl * dt); b.surf.quaternion.premultiply(_q); }
    const u = b.mat.uniforms; u.uMolten.value = b.molten; u.uBoil.value = b.boil;
    if (b.clouds) b.clouds.material.uniforms.uLoss.value = b.atmoLoss;
    if (b.atmo) { const a = b.atmo.material.uniforms; a.uCenter.value.copy(b.pos); a.uR.value = b.radius; a.uRa.value = b.radius * b.atmoScale; a.uK.value = (b.pr.atmoK || 0) * (1 - b.atmoLoss * .8) * (1 + b.molten * .4); }
    if (b.ring) { const r = b.ring.material.uniforms; r.uCenter.value.copy(b.pos); r.uPR.value = b.radius; }
  } else if (b.kind === 'blob') {
    if (wl > 1e-6 && dt > 0) { _q.setFromAxisAngle(_p.copy(b.w).divideScalar(wl), wl * dt); b.q.premultiply(_q); }
    b.mesh.quaternion.copy(b.q); b.mat.uniforms.uHeat.value = b.heat;
  } else if (b.kind === 'star') {
    b.obj.children[0].rotation.y += .05 * dt;
    b.mat.uniforms.uPulse.value = b.pulse;
    b.corona.material.color.set(b.mat.uniforms.uColor.value).multiplyScalar(2.2 * b.pulse);
  } else if (b.kind === 'bh') b.dmat.uniforms.uFeed.value = b.feed;
}

function updateCamera(dtReal, dt) {
  const f = cam.follow;
  if (f && f.ghost) f.pos.addScaledVector(f.vel, dt);
  if (f && (f.alive || f.ghost)) cam.target.addScaledVector(f.vel, dt).lerp(f.pos, 1 - Math.exp(-dtReal * 4));
  else if (st.sandbox) {
    if (f) cam.follow = null;
    let m = 0; _c.set(0, 0, 0); _d.set(0, 0, 0);
    for (const b of st.bodies) if (b.alive && b.pos.distanceTo(cam.target) < cam.dist * 40) { m += b.mass; _c.addScaledVector(b.pos, b.mass); _d.addScaledVector(b.vel, b.mass); }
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
  camera.near = clamp(cam.dist * .004, .002, 5); camera.far = Math.max(4e4, cam.dist * 400); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  const fb = focusBody();
  grid.update(st.bodies, cam.target, camera.position, G(), (fb ? fb.radius : 1) * 1.8 + cam.dist * .1);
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
  curScale = scale;
  const dt = dtReal * scale;
  if (dt > 0) simulate(dt);
  fx.update(dt, dtReal);
  updateCamera(dtReal, dt);
  updateVisuals(dtReal, dt);
  if ((uiT += dtReal) > .12) { uiT = 0; updateUI(); }
  composer.render();
  requestAnimationFrame(frame);
}

// ───────────────────────── 썸네일: 실제 사진 텍스처로 그린 천체 그림 ─────────────────────────
function createFromItemRaw(it) {
  if (it.kind === 'planet') return makePlanet(it.preset);
  if (it.kind === 'star') return makeStar(it.R, it.M, it.col, it.name);
  if (it.kind === 'bh') return makeBH(it.M);
  const m = MATS[it.mat]; return makeBlob(m, it.R, massOf(it.R, m.gcc), { heat: it.heat || 0 });
}
function makeThumbs() {
  const SZ = 192, OUT = 96;
  const canFloat = renderer.capabilities.isWebGL2 && renderer.extensions.has('EXT_color_buffer_float');
  const rtT = new THREE.WebGLRenderTarget(SZ, SZ, { type: canFloat ? THREE.FloatType : THREE.UnsignedByteType });
  const scn = new THREE.Scene(), camT = new THREE.PerspectiveCamera(30, 1, .001, 1e7);
  scn.add(new THREE.AmbientLight(0x5060a0, .12)); const tl = new THREE.PointLight(0xfff2e4, 5.2, 0, 0); scn.add(tl);
  const buf = canFloat ? new Float32Array(SZ * SZ * 4) : new Uint8Array(SZ * SZ * 4);
  const cv = document.createElement('canvas'); cv.width = cv.height = OUT; const g2 = cv.getContext('2d'); const img = g2.createImageData(OUT, OUT);
  const save = { L: S.GU.uLightPos.value.clone(), C: S.GU.uCamPos.value.clone(), F: S.GU.uFlashCol.value.clone() };
  S.GU.uFlashCol.value.setRGB(0, 0, 0);
  const aces = (x) => clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0, 1);
  const enc = (x) => Math.round(255 * (x <= .0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - .055));
  const list = [...ITEMS.filter(i => i.kind !== 'shower').map(i => [i.id, () => createFromItemRaw(i)]), ...Object.keys(PT).filter(k => !ITEMS.some(i => i.id === 'p_' + k)).map(k => ['p_' + k, () => makePlanet(k)])];
  for (const [id, make] of list) {
    const b = make(); scn.add(b.obj); b.obj.position.set(0, 0, 0); b.pos.set(0, 0, 0);
    updateBodyVisual(b, 0);
    if (b.kind === 'planet') b.surf.rotation.y = 2.2;
    const r = b.kind === 'bh' ? b.radius * 8 : b.kind === 'star' ? b.radius * 1.25 : (b.kind === 'blob' ? b.cr : b.radius) * (b.ring ? 2.3 : 1.12);
    const dist = r / Math.sin(15 * Math.PI / 180);
    camT.position.set(0, r * .2, dist); camT.lookAt(0, 0, 0); camT.near = dist * .01; camT.far = dist * 10; camT.updateProjectionMatrix();
    S.GU.uCamPos.value.copy(camT.position); S.GU.uLightPos.value.set(-1.4, .9, 1.6).multiplyScalar(dist * 80); tl.position.copy(S.GU.uLightPos.value);
    renderer.setRenderTarget(rtT); renderer.setClearColor(0x000000, 1); renderer.clear(); renderer.render(scn, camT);
    renderer.readRenderTargetPixels(rtT, 0, 0, SZ, SZ, buf);
    for (let y = 0; y < OUT; y++) for (let x = 0; x < OUT; x++) {
      const o = ((OUT - 1 - y) * OUT + x) * 4;
      for (let c = 0; c < 3; c++) {
        let s = 0; for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) s += buf[((y * 2 + dy) * SZ + x * 2 + dx) * 4 + c];
        s /= 4; img.data[o + c] = canFloat ? enc(aces(s * 1.05 / .6)) : s;
      }
      img.data[o + 3] = 255;
    }
    g2.putImageData(img, 0, 0); thumbs[id] = cv.toDataURL('image/png');
    scn.remove(b.obj); kill(b);
  }
  renderer.setRenderTarget(null); rtT.dispose();
  S.GU.uLightPos.value.copy(save.L); S.GU.uCamPos.value.copy(save.C); S.GU.uFlashCol.value.copy(save.F);
}

// ───────────────────────── 시작 ─────────────────────────
iconize();
$('bPause').innerHTML = ICONS.pause;
resize();
loadAssets((f) => { $('lprog').style.width = Math.round(f * 100) + '%'; }, renderer).then(() => {
  BLOB_MAPS.value = TX.layers;
  debris.mesh.material.map = TX.maps.vesta; debris.mesh.material.needsUpdate = true;
  try { makeThumbs(); } catch (e) { console.warn('썸네일 생성 실패', e); }
  renderHotbar(); renderScenes();
  loadScene('nursery');
  $('loading').classList.add('hide');
  $('help').classList.remove('hide');
  requestAnimationFrame(frame);
});
window.__game = { st, cam, fire, loadScene, ITEMS, selectItem, makeBlob, addBody, blobItem, makePlanet, thumbs, MATS, massOf };
