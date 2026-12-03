import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SKY } from '../data/sky.js';
import * as A from './astro.js';

const { D2R, R2D } = A;
const $ = (s) => document.querySelector(s);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ───────────────────────── 상태 ─────────────────────────
const LOCS = [
  { name: '서울', lat: 37.5665, lon: 126.978, tz: 9 },
  { name: '부산', lat: 35.1796, lon: 129.0756, tz: 9 },
  { name: '제주 한라산', lat: 33.3617, lon: 126.5292, tz: 9 },
  { name: '강원 영월 (별마로천문대)', lat: 37.1975, lon: 128.4878, tz: 9 },
  { name: '도쿄', lat: 35.6762, lon: 139.6503, tz: 9 },
  { name: '뉴욕', lat: 40.7128, lon: -74.006, tz: -5 },
  { name: '런던', lat: 51.5074, lon: -0.1278, tz: 0 },
  { name: '시드니 (남반구)', lat: -33.8688, lon: 151.2093, tz: 10 },
  { name: '칠레 아타카마 사막', lat: -24.627, lon: -70.404, tz: -4 },
  { name: '적도 (싱가포르)', lat: 1.3521, lon: 103.8198, tz: 8 },
  { name: '북극점', lat: 89.99, lon: 0, tz: 0 },
];
const S = {
  loc: { ...LOCS[0] },
  time: Date.now(), speed: 1, paused: false,
  az: 180, alt: 32, fov: 80, taz: 180, talt: 32, tfov: 80, vaz: 0, valt: 0,
  show: { lines: true, cnames: true, snames: true, azgrid: false, eqgrid: false, ground: true, atmo: true, mw: true, planets: true, meteors: true, dso: true },
  bortle: 3, sel: null, selCon: -1,
};
try { Object.assign(S.show, JSON.parse(localStorage.getItem('stel.show') || '{}')); } catch {}
try { const b = +localStorage.getItem('stel.bortle'); if (b >= 1 && b <= 9) S.bortle = b; } catch {}

// ───────────────────────── 렌더러 ─────────────────────────
const canvas = $('#gl'), lab = $('#labels'), lc = lab.getContext('2d');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
const DPR = Math.min(window.devicePixelRatio || 1, 2);
renderer.setPixelRatio(DPR);
renderer.setClearColor(0x000000, 1);
const scene = new THREE.Scene();
const cam = new THREE.Camera();
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, cam));
composer.addPass(new OutputPass());

let W = 0, H = 0, K = 1;
const U = {
  uView: { value: new THREE.Matrix3() }, uEq: { value: new THREE.Matrix3() },
  uK: { value: 1 }, uRes: { value: new THREE.Vector2(1, 1) }, uPR: { value: DPR }, uTime: { value: 0 },
  uSun: { value: new THREE.Vector3(0, -1, 0) }, uMoon: { value: new THREE.Vector3(0, -1, 0) }, uMoonL: { value: 0 },
  uLim: { value: 6.5 }, uGround: { value: 1 }, uAtmo: { value: 1 }, uLP: { value: 0.2 }, uExt: { value: 1 },
  uTwinkle: { value: 1 }, uScale: { value: 1 }, uDay: { value: 0 },
};

const GLSL_COMMON = /* glsl */`
uniform mat3 uView; uniform mat3 uEq; uniform float uK; uniform vec2 uRes; uniform float uPR; uniform float uTime;
uniform vec3 uSun; uniform vec3 uMoon; uniform float uMoonL; uniform float uAtmo; uniform float uLP; uniform float uGround; uniform float uDay;
#define OFF vec4(9.0, 9.0, 9.0, 1.0)
vec2 stereo(vec3 c) { return c.xy / (1.0 - c.z) * uK; }
float hash11(float p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
float hash31(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float noise1(float x) { float i = floor(x), f = fract(x); return mix(hash11(i), hash11(i + 1.0), f * f * (3.0 - 2.0 * f)); }
float noise3(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash31(i), hash31(i + vec3(1,0,0)), f.x), mix(hash31(i + vec3(0,1,0)), hash31(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash31(i + vec3(0,0,1)), hash31(i + vec3(1,0,1)), f.x), mix(hash31(i + vec3(0,1,1)), hash31(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm3(vec3 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * noise3(p); p *= 2.03; a *= 0.5; } return s; }
`;
const GLSL_FRAG = /* glsl */`
vec3 fragDir() {
  vec2 p = (gl_FragCoord.xy - uRes * 0.5) / uK; float r2 = dot(p, p);
  return transpose(uView) * vec3(2.0 * p, r2 - 1.0) / (1.0 + r2);
}
// 대기 산란 근사: 낮 하늘 · 박명 · 밤하늘(대기광·광공해·달빛)
vec3 atmosphere(vec3 d) {
  vec3 s = uSun; float sa = degrees(asin(clamp(s.y, -1.0, 1.0)));
  float y = max(d.y, 0.0), mu = dot(d, s);
  float dayF = smoothstep(-4.0, 9.0, sa);
  vec3 day = mix(vec3(0.035, 0.13, 0.42), vec3(0.36, 0.55, 0.82), pow(1.0 - y, 5.0));
  day *= 0.45 + 0.55 * smoothstep(-2.0, 30.0, sa);
  day += vec3(1.0, 0.82, 0.58) * (pow(max(mu, 0.0), 6.0) * 0.22 + pow(max(mu, 0.0), 90.0) * 0.9) * smoothstep(-3.0, 4.0, sa);
  day += vec3(0.9, 0.45, 0.18) * exp(-y * 9.0) * (1.0 - smoothstep(2.0, 18.0, sa)) * 0.6 * (0.35 + 0.65 * max(mu, 0.0));
  vec2 hz = normalize(d.xz + 1e-5), sz = normalize(s.xz + 1e-5);
  float toward = dot(hz, sz) * 0.5 + 0.5;
  float twI = smoothstep(-18.0, -1.0, sa);
  vec3 tw = vec3(0.003, 0.0065, 0.03) * (1.0 - 0.5 * y) * pow(smoothstep(-18.0, -4.0, sa), 1.6) * 5.0;
  tw += vec3(1.0, 0.32, 0.08) * exp(-y * 8.0) * pow(toward, 3.0) * twI * twI * 0.9;
  tw += vec3(1.0, 0.65, 0.3) * exp(-y * 3.5) * pow(toward, 6.0) * twI * twI * 0.25;
  tw += vec3(0.32, 0.16, 0.36) * exp(-y * 12.0) * (1.0 - toward) * twI * twI * 0.35;
  vec3 night = vec3(0.0011, 0.0016, 0.0042) + vec3(0.0035, 0.0065, 0.0042) * exp(-y * 5.0);
  night += uLP * (vec3(0.07, 0.042, 0.022) * exp(-y * 3.2) + vec3(0.006, 0.0065, 0.01));
  night += uMoonL * (vec3(0.012, 0.022, 0.05) * (0.5 + 0.5 * exp(-y * 2.0)) + vec3(0.06, 0.07, 0.09) * pow(max(dot(d, uMoon), 0.0), 24.0));
  return mix(night + tw, day, dayF) * uAtmo;
}
`;
const smat = (o) => new THREE.ShaderMaterial({
  uniforms: { ...U, ...(o.uniforms || {}) }, vertexShader: GLSL_COMMON + o.vs, fragmentShader: GLSL_COMMON + GLSL_FRAG + o.fs,
  transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: o.blending ?? THREE.AdditiveBlending,
  extensions: { derivatives: true },
});
const addMesh = (m, order) => { m.frustumCulled = false; m.renderOrder = order; scene.add(m); return m; };
const FS_VS = 'void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }';

// ───────────────────────── 은하수 텍스처 ─────────────────────────
function buildMilkyWay() {
  const w = 2048, h = 1024, c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
  const lv = [0.13, 0.17, 0.21, 0.25, 0.3];
  SKY.mw.forEach((polys, li) => {
    g.fillStyle = `rgba(255,255,255,${lv[li]})`;
    for (const ring of polys) {
      const pts = []; let prev = null;
      for (let i = 0; i < ring.length; i += 2) {
        let lon = ring[i] / 10; const lat = ring[i + 1] / 10;
        if (prev !== null) { while (lon - prev > 180) lon -= 360; while (lon - prev < -180) lon += 360; }
        prev = lon; pts.push(lon, lat);
      }
      for (const off of [-360, 0, 360]) {
        g.beginPath();
        for (let i = 0; i < pts.length; i += 2) {
          const x = ((pts[i] + off + 360) / 360) * w - w, y = ((90 - pts[i + 1]) / 180) * h;
          i ? g.lineTo(x, y) : g.moveTo(x, y);
        }
        g.closePath(); g.fill('evenodd');
      }
    }
  });
  // 부드럽게: 축소-확대 블러 + 원본 일부 합성
  const blur = (src, f) => {
    const t = document.createElement('canvas'); t.width = w / f; t.height = h / f;
    const tg = t.getContext('2d'); tg.imageSmoothingQuality = 'high'; tg.drawImage(src, 0, 0, t.width, t.height);
    return t;
  };
  const out = document.createElement('canvas'); out.width = w; out.height = h;
  const og = out.getContext('2d'); og.imageSmoothingQuality = 'high';
  og.globalAlpha = 0.8; og.drawImage(blur(blur(blur(c, 4), 2), 2), 0, 0, w, h);
  og.globalCompositeOperation = 'lighter';
  og.globalAlpha = 0.45; og.drawImage(blur(blur(c, 2), 2), 0, 0, w, h);
  og.globalAlpha = 0.18; og.drawImage(blur(c, 2), 0, 0, w, h);
  const tex = new THREE.CanvasTexture(out);
  tex.wrapS = THREE.RepeatWrapping; tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;
  return tex;
}

// ───────────────────────── 하늘(배경) ─────────────────────────
const GC = A.vecFromRaDec(266.405, -28.936);
const skyMat = smat({
  blending: THREE.NoBlending,
  uniforms: { uMW: { value: buildMilkyWay() }, uMWB: { value: 1 }, uGC: { value: new THREE.Vector3(...GC) } },
  vs: FS_VS,
  fs: /* glsl */`
  uniform sampler2D uMW; uniform float uMWB; uniform vec3 uGC;
  void main() {
    vec3 d = normalize(fragDir());
    vec3 col = atmosphere(d);
    if (uMWB > 0.001) {
      vec3 e = transpose(uEq) * d;
      vec2 uv = vec2(fract(atan(e.y, e.x) / 6.2831853 + 1.0), 0.5 + asin(clamp(e.z, -1.0, 1.0)) / 3.1415927);
      float m = texture2D(uMW, uv).r;
      float n = fbm3(e * 22.0), n2 = fbm3(e * 70.0 + 3.0);
      float gc = max(dot(e, uGC), 0.0);
      m = pow(m, 1.7) * (0.35 + 1.1 * n * (0.6 + 0.8 * n2));
      m *= 1.0 + 2.2 * pow(gc, 8.0);
      vec3 mc = mix(vec3(0.62, 0.7, 1.0), vec3(1.0, 0.86, 0.66), smoothstep(0.3, 0.95, gc));
      float sa = max(d.y, 0.0);
      float ext = uAtmo > 0.5 ? exp(-0.28 * (1.0 / (sa + 0.03 * exp(-12.0 * sa)) - 1.0)) : 1.0;
      if (uGround > 0.5 && d.y < 0.0) ext = 0.0;
      col += mc * m * uMWB * 0.085 * ext;
      // 아주 희미한 배경 성운광
      col += vec3(0.0015, 0.0012, 0.002) * n2 * uMWB * ext;
    }
    gl_FragColor = vec4(col, 1.0);
  }`,
});
addMesh(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), skyMat), 0);

// ───────────────────────── 별 ─────────────────────────
function starColor(bv) {
  const c = A.tempToRGB(A.bvToTemp(bv)); const m = Math.max(...c);
  const l = (c[0] + c[1] + c[2]) / 3;
  return c.map((x) => clamp(l + (x / m - l) * 1.35, 0.05, 1));
}
const STAR_VS = /* glsl */`
attribute float aMag; attribute vec3 aCol; attribute float aSeed;
uniform float uLim, uExt, uTwinkle, uScale;
varying vec3 vCol; varying float vSz; varying float vCore; varying float vHalo; varying float vSpike;
void main() {
  vec3 h = uEq * position; vec3 c = uView * h;
  if (c.z > 0.93 || (uGround > 0.5 && h.y < -0.004)) { gl_Position = OFF; gl_PointSize = 0.0; return; }
  float sa = max(h.y, 0.0);
  float X = min(1.0 / (sa + 0.025 * exp(-11.0 * sa)), 38.0);
  float m = aMag + uExt * 0.21 * (X - 1.0);
  if (aSeed >= 0.0) m += uTwinkle * (0.05 + 0.012 * X) * (0.6 * sin(uTime * (5.0 + aSeed * 9.0) + aSeed * 60.0) + 0.4 * sin(uTime * (11.0 + aSeed * 5.0) + aSeed * 21.0));
  float rel = uLim - m;
  if (rel < -0.3) { gl_Position = OFF; gl_PointSize = 0.0; return; }
  gl_Position = vec4(stereo(c) / (uRes * 0.5), 0.0, 1.0);
  float r = max(rel, 0.0);
  float a = smoothstep(-0.3, 1.0, rel);
  vSz = clamp((4.0 + 1.6 * r + 0.32 * r * r) * uScale, 3.0, 90.0) * uPR;
  gl_PointSize = vSz;
  vCore = (0.55 + 0.12 * r) * uScale * uPR;
  vHalo = smoothstep(2.5, 9.0, r) * 0.55;
  vSpike = smoothstep(6.5, 10.5, r) * 0.5;
  vec3 red = mix(vec3(1.0), vec3(1.0, 0.68, 0.42), clamp((X - 1.0) / 14.0, 0.0, 1.0) * uExt);
  vCol = aCol * red * a * (0.35 + 0.65 * smoothstep(0.0, 4.0, r));
}`;
const STAR_FS = /* glsl */`
varying vec3 vCol; varying float vSz; varying float vCore; varying float vHalo; varying float vSpike;
void main() {
  vec2 d = (gl_PointCoord - 0.5) * vSz; float r2 = dot(d, d);
  float rn = sqrt(r2) / (0.5 * vSz);
  if (rn > 1.0) discard;
  float core = exp(-r2 / (2.0 * vCore * vCore)) * 2.2;
  float glow = exp(-rn * 6.0) * 0.55 + vHalo * (exp(-rn * 3.0) + 0.6 * exp(-rn * 9.0));
  vec2 q = abs(d) / (0.5 * vSz);
  float sp = vSpike * (exp(-q.y * 90.0) * (1.0 - q.x) + exp(-q.x * 90.0) * (1.0 - q.y)) ;
  float fall = 1.0 - smoothstep(0.75, 1.0, rn);
  gl_FragColor = vec4(vCol * (core + glow + sp) * fall, 1.0);
}`;
const starU = { uLim: U.uLim, uExt: U.uExt, uTwinkle: U.uTwinkle, uScale: U.uScale };
const NS = SKY.stars.length / 5;
const STAR = { pos: new Float32Array(NS * 3), mag: new Float32Array(NS), hip: new Int32Array(NS), bv: new Float32Array(NS), ra: new Float32Array(NS), dec: new Float32Array(NS) };
{
  const col = new Float32Array(NS * 3), seed = new Float32Array(NS);
  for (let i = 0; i < NS; i++) {
    const ra = SKY.stars[i * 5] / 100, dec = SKY.stars[i * 5 + 1] / 100, bv = SKY.stars[i * 5 + 3] / 100;
    STAR.pos.set(A.vecFromRaDec(ra, dec), i * 3);
    STAR.mag[i] = SKY.stars[i * 5 + 2] / 100; STAR.bv[i] = bv; STAR.hip[i] = SKY.stars[i * 5 + 4]; STAR.ra[i] = ra; STAR.dec[i] = dec;
    col.set(starColor(bv), i * 3); seed[i] = Math.random();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(STAR.pos, 3));
  g.setAttribute('aMag', new THREE.BufferAttribute(STAR.mag, 1));
  g.setAttribute('aCol', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  addMesh(new THREE.Points(g, smat({ uniforms: starU, vs: STAR_VS, fs: STAR_FS })), 3);
}
const HIP2I = new Map(); for (let i = 0; i < NS; i++) HIP2I.set(STAR.hip[i], i);

// 행성 (같은 별 셰이더, 위치는 매 프레임 갱신)
const PL = { pos: new Float32Array(15), mag: new Float32Array(5), col: new Float32Array(15), data: [] };
const plGeo = new THREE.BufferGeometry();
plGeo.setAttribute('position', new THREE.BufferAttribute(PL.pos, 3));
plGeo.setAttribute('aMag', new THREE.BufferAttribute(PL.mag, 1));
plGeo.setAttribute('aCol', new THREE.BufferAttribute(PL.col, 3));
plGeo.setAttribute('aSeed', new THREE.BufferAttribute(new Float32Array(5).fill(-1), 1));
A.PLANETS.forEach((p, i) => PL.col.set(p.col, i * 3));
const plPoints = addMesh(new THREE.Points(plGeo, smat({ uniforms: starU, vs: STAR_VS, fs: STAR_FS })), 4);

// ───────────────────────── 성운·성단·은하 (메시에) ─────────────────────────
const DSO_TYPE = { sfr: 1, pos: 3, gg: 0, g: 0, s: 0, s0: 0, sd: 0, i: 0, e: 0, oc: 3, gc: 4, pn: 2, en: 1, rn: 1, bn: 1, sn: 1, snr: 1, ds: 3, '*': 3, '**': 3, 'oc,en': 1 };
const DSO_KO = { M1: '게 성운', M8: '석호 성운', M11: '들오리 성단', M13: '헤라클레스 대성단', M16: '독수리 성운', M17: '오메가 성운', M20: '삼렬 성운', M27: '아령 성운', M31: '안드로메다 은하', M33: '삼각형자리 은하', M42: '오리온 대성운', M44: '프레세페 (벌집 성단)', M45: '플레이아데스 (좀생이별)', M51: '소용돌이 은하', M57: '고리 성운', M81: '보데 은하', M82: '시가 은하', M101: '바람개비 은하', M104: '솜브레로 은하', M87: '처녀자리 A', M6: '나비 성단', M7: '프톨레마이오스 성단', M24: '궁수자리 별구름', M22: '궁수자리 구상성단', M4: '전갈자리 구상성단', M64: '검은눈 은하', M97: '올빼미 성운', M78: '오리온 반사성운', M35: '쌍둥이자리 산개성단', M39: '백조자리 산개성단' };
const DSO = SKY.dso.map((d) => ({ id: d[0], ra: d[1], dec: d[2], type: d[3], mag: +d[4] || 9, dim: +d[5] || 5, alt: d[6], ko: DSO_KO[d[0]] || '', v: A.vecFromRaDec(d[1], d[2]) }));
{
  const n = DSO.length, pos = new Float32Array(n * 3), aT = new Float32Array(n), aS = new Float32Array(n), aM = new Float32Array(n), aR = new Float32Array(n);
  DSO.forEach((d, i) => { pos.set(d.v, i * 3); aT[i] = DSO_TYPE[d.type] ?? 0; aS[i] = d.dim; aM[i] = d.mag; aR[i] = Math.random(); });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  [['aT', aT], ['aS', aS], ['aM', aM], ['aR', aR]].forEach(([k, v]) => g.setAttribute(k, new THREE.BufferAttribute(v, 1)));
  const m = smat({
    uniforms: { uLim: U.uLim, uDsoOn: { value: 1 } },
    vs: /* glsl */`
    attribute float aT, aS, aM, aR; uniform float uLim, uDsoOn;
    varying float vT, vR, vI, vSz;
    void main() {
      vec3 h = uEq * position; vec3 c = uView * h;
      if (uDsoOn < 0.5 || c.z > 0.9 || (uGround > 0.5 && h.y < 0.0)) { gl_Position = OFF; gl_PointSize = 0.0; return; }
      gl_Position = vec4(stereo(c) / (uRes * 0.5), 0.0, 1.0);
      float px = radians(aS / 60.0) * uK / (1.0 - c.z) * (aT < 0.5 ? 1.5 : 2.2);
      vSz = clamp(px, 2.0, 900.0);
      float vis = smoothstep(-1.5, 1.5, uLim + 1.2 - aM) * smoothstep(4.0, 22.0, vSz);
      vI = vis * (0.55 + 0.45 * smoothstep(5.0, 3.0, aM)) * (0.25 + 0.75 * smoothstep(0.0, 0.25, h.y));
      if (vI < 0.003) { gl_Position = OFF; gl_PointSize = 0.0; return; }
      gl_PointSize = vSz; vT = aT; vR = aR;
    }`,
    fs: /* glsl */`
    varying float vT, vR, vI, vSz;
    void main() {
      vec2 p = gl_PointCoord * 2.0 - 1.0;
      float an = vR * 6.2831; mat2 rot = mat2(cos(an), -sin(an), sin(an), cos(an));
      vec3 col; float v;
      if (vT < 0.5) { // 은하: 타원 + 밝은 핵 + 나선 결
        vec2 q = rot * p; q.y *= 2.8 + vR * 1.5; float r = length(q);
        float arm = 0.75 + 0.25 * sin(atan(q.y, q.x) * 2.0 + r * 9.0);
        v = exp(-r * 4.0) * arm * 0.4 + exp(-r * r * 60.0) * 0.7;
        col = mix(vec3(0.75, 0.82, 1.0), vec3(1.0, 0.9, 0.75), exp(-r * 4.0));
      } else if (vT < 1.5) { // 발광 성운: 붉은 수소 + 청록 산소
        vec3 s = vec3(p * 2.2, vR * 10.0); float n = fbm3(s), n2 = fbm3(s * 2.0 + 5.0);
        float r = length(p); v = smoothstep(1.0, 0.1, r) * pow(n, 2.0) * 1.6;
        col = mix(vec3(1.0, 0.32, 0.42), vec3(0.4, 0.95, 0.9), smoothstep(0.45, 0.75, n2) * smoothstep(0.9, 0.2, r));
      } else if (vT < 2.5) { // 행성상 성운: 고리
        float r = length(p); v = exp(-pow((r - 0.42) * 7.0, 2.0)) * 0.9 + exp(-r * 10.0) * 0.3;
        col = mix(vec3(0.4, 0.9, 1.0), vec3(1.0, 0.45, 0.45), smoothstep(0.35, 0.6, r));
      } else if (vT < 3.5) { // 산개성단: 은은한 빛무리
        float r = length(p); v = exp(-r * 3.0) * 0.12; col = vec3(0.75, 0.85, 1.0);
      } else { // 구상성단: 조밀한 공 + 알갱이
        float r = length(p); float gr = hash31(floor(vec3(gl_PointCoord * vSz * 0.5, vR * 50.0)));
        v = exp(-r * 5.0) * (0.6 + 0.8 * step(0.82, gr)) * 0.8; col = vec3(1.0, 0.93, 0.8);
      }
      float edge = smoothstep(1.0, 0.75, length(p));
      gl_FragColor = vec4(col * v * vI * edge * 0.9, 1.0);
    }`,
  });
  DSO.mat = m;
  addMesh(new THREE.Points(g, m), 2);
}

// ───────────────────────── 두꺼운 선 (별자리선 · 격자) ─────────────────────────
const LINE_VS = /* glsl */`
attribute vec3 aB; attribute float aEnd; attribute float aSide; attribute float aCon;
uniform mat3 uFrame; uniform float uWidth; uniform float uSel;
varying float vD; varying float vW; varying float vA; varying float vSel;
void main() {
  vec3 ha = uFrame * position, hb = uFrame * aB;
  vec3 ca = uView * ha, cb = uView * hb;
  if (ca.z > 0.9 || cb.z > 0.9) { gl_Position = OFF; return; }
  vec2 pa = stereo(ca), pb = stereo(cb);
  vec2 dir = pb - pa; float L = length(dir); dir = L > 1e-4 ? dir / L : vec2(1.0, 0.0);
  vec2 nrm = vec2(-dir.y, dir.x);
  vSel = 1.0 - step(0.5, abs(aCon - uSel));
  vW = (uWidth + vSel * 0.9) * 0.5 * uPR;
  vD = aSide * (vW + 1.0);
  gl_Position = vec4((mix(pa, pb, aEnd) + nrm * vD) / (uRes * 0.5), 0.0, 1.0);
  vec3 h = mix(ha, hb, aEnd);
  vA = uGround > 0.5 ? smoothstep(-0.01, 0.05, h.y) : 1.0;
}`;
const LINE_FS = /* glsl */`
uniform vec3 uColor; uniform vec3 uSelColor; uniform float uAlpha;
varying float vD; varying float vW; varying float vA; varying float vSel;
void main() {
  float a = clamp(vW + 0.5 - abs(vD), 0.0, 1.0) * vA * uAlpha;
  vec3 c = mix(uColor, uSelColor, vSel) * (1.0 + vSel * 0.5);
  gl_FragColor = vec4(c * a, 1.0);
}`;
function slerpV(a, b, t) {
  const d = Math.acos(clamp(a[0] * b[0] + a[1] * b[1] + a[2] * b[2], -1, 1));
  if (d < 1e-6) return a.slice();
  const s = Math.sin(d), wa = Math.sin((1 - t) * d) / s, wb = Math.sin(t * d) / s;
  return [a[0] * wa + b[0] * wb, a[1] * wa + b[1] * wb, a[2] * wa + b[2] * wb];
}
function buildLines(segs, opt) { // segs: [[vecA, vecB, conIdx]]
  const P = [], B = [], E = [], Sd = [], C = [], I = []; let n = 0;
  for (const [a0, b0, ci] of segs) {
    const ang = Math.acos(clamp(a0[0] * b0[0] + a0[1] * b0[1] + a0[2] * b0[2], -1, 1));
    let a = a0, b = b0;
    if (opt.gap) { const g = Math.min(opt.gap * D2R / ang, 0.3); a = slerpV(a0, b0, g); b = slerpV(a0, b0, 1 - g); }
    const k = Math.max(1, Math.ceil(ang * R2D / (opt.step || 2)));
    for (let j = 0; j < k; j++) {
      const p = slerpV(a, b, j / k), q = slerpV(a, b, (j + 1) / k);
      for (const [e, s] of [[0, -1], [0, 1], [1, -1], [1, 1]]) { P.push(...p); B.push(...q); E.push(e); Sd.push(s); C.push(ci); }
      I.push(n, n + 1, n + 2, n + 2, n + 1, n + 3); n += 4;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('aB', new THREE.Float32BufferAttribute(B, 3));
  g.setAttribute('aEnd', new THREE.Float32BufferAttribute(E, 1));
  g.setAttribute('aSide', new THREE.Float32BufferAttribute(Sd, 1));
  g.setAttribute('aCon', new THREE.Float32BufferAttribute(C, 1));
  g.setIndex(I);
  const mat = smat({
    uniforms: { uFrame: opt.frame, uWidth: { value: opt.width }, uSel: { value: -1 }, uColor: { value: new THREE.Color(...opt.color) }, uSelColor: { value: new THREE.Color(1.0, 0.78, 0.38) }, uAlpha: { value: 1 } },
    vs: LINE_VS, fs: LINE_FS,
  });
  return addMesh(new THREE.Mesh(g, mat), opt.order ?? 5);
}
const CONS = SKY.cons.map((c, i) => ({ ...c, idx: i, v: A.vecFromRaDec(c.ra, c.dec) }));
const conLines = buildLines(CONS.flatMap((c, ci) => c.l.flatMap((ln) => {
  const out = []; for (let i = 0; i + 3 < ln.length; i += 2) out.push([A.vecFromRaDec(ln[i], ln[i + 1]), A.vecFromRaDec(ln[i + 2], ln[i + 3]), ci]);
  return out;
})), { frame: U.uEq, width: 1.25, gap: 0.75, color: [0.2, 0.36, 0.62] });
// 별자리 중심 (선의 꼭짓점 평균) — 라벨 위치 보정
CONS.forEach((c) => {
  const s = [0, 0, 0]; let n = 0;
  c.l.forEach((ln) => { for (let i = 0; i < ln.length; i += 2) { const v = A.vecFromRaDec(ln[i], ln[i + 1]); s[0] += v[0]; s[1] += v[1]; s[2] += v[2]; n++; } });
  if (n) { const r = Math.hypot(...s); if (r > 0.3 * n) c.v = s.map((x) => x / r); }
  const [ra, dec] = A.raDecFromVec(c.v); c.ra = ra; c.dec = dec;
});

const altazV = (alt, az) => [Math.cos(alt * D2R) * Math.sin(az * D2R), Math.sin(alt * D2R), -Math.cos(alt * D2R) * Math.cos(az * D2R)];
function gridSegs(toV, latStep, lonStep) {
  const s = [];
  for (let la = -90 + latStep; la < 90; la += latStep) for (let lo = 0; lo < 360; lo += 5) s.push([toV(la, lo), toV(la, lo + 5), la === 0 ? 1 : 0]);
  for (let lo = 0; lo < 360; lo += lonStep) for (let la = -85; la < 85; la += 5) s.push([toV(la, lo), toV(la + 5, lo), 0]);
  return s;
}
const azGrid = buildLines(gridSegs((la, lo) => altazV(la, lo), 10, 15), { frame: { value: new THREE.Matrix3() }, width: 0.9, step: 5, color: [0.16, 0.3, 0.2], order: 1 });
azGrid.material.uniforms.uSel.value = 1; azGrid.material.uniforms.uSelColor.value.setRGB(0.25, 0.55, 0.35);
const eqGrid = buildLines(gridSegs((la, lo) => A.vecFromRaDec(lo, la), 10, 15), { frame: U.uEq, width: 0.9, step: 5, color: [0.13, 0.22, 0.42], order: 1 });
eqGrid.material.uniforms.uSel.value = 1; eqGrid.material.uniforms.uSelColor.value.setRGB(0.25, 0.4, 0.75);
const eclSegs = []; for (let l = 0; l < 360; l += 3) eclSegs.push([A.eclToEqu(l, 0), A.eclToEqu(l + 3, 0), 0]);
const eclLine = buildLines(eclSegs, { frame: U.uEq, width: 1.0, step: 3, color: [0.45, 0.32, 0.12], order: 1 });
const horLine = buildLines(Array.from({ length: 72 }, (_, i) => [altazV(0, i * 5), altazV(0, i * 5 + 5), 0]), { frame: azGrid.material.uniforms.uFrame, width: 1.2, step: 5, color: [0.32, 0.26, 0.18], order: 7 });

// ───────────────────────── 해 · 달 ─────────────────────────
const DISC_VS = /* glsl */`
uniform vec3 uDir; uniform float uAng; uniform float uGlow;
varying vec2 vUv;
void main() {
  vec3 c = uView * uDir;
  if (c.z > 0.9) { gl_Position = OFF; return; }
  float rpx = max(radians(uAng) * uK / (1.0 - c.z), 1.5 * uPR);
  vUv = position.xy * uGlow;
  gl_Position = vec4((stereo(c) + position.xy * rpx * uGlow) / (uRes * 0.5), 0.0, 1.0);
}`;
const moonMat = smat({
  uniforms: { uDir: U.uMoon, uAng: { value: 0.26 }, uGlow: { value: 6.0 }, uL: { value: new THREE.Vector3(0, 0, 1) }, uB: { value: 1 }, uTint: { value: new THREE.Vector3(1, 1, 1) } },
  vs: DISC_VS,
  fs: /* glsl */`
  uniform vec3 uL; uniform float uB; uniform vec3 uTint; uniform float uGlow;
  varying vec2 vUv;
  float mare(vec2 q, vec2 c, float r) { return smoothstep(r, r * 0.55, length((q - c) * vec2(1.0, 1.15))); }
  void main() {
    vec2 q = vUv; float r = length(q);
    float aa = fwidth(r) * 1.5;
    float disk = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, r);
    vec3 n = vec3(q, sqrt(max(0.0, 1.0 - r * r)));
    float mu0 = dot(n, uL), mu = n.z;
    float ls = mu0 > 0.0 ? 2.0 * mu0 / (mu0 + mu + 1e-3) : 0.0;
    float term = smoothstep(-0.04, 0.06, mu0);
    vec2 qq = q + (fbm3(vec3(q * 3.0, 1.0)) - 0.5) * 0.12;
    float m = 0.0;
    m = max(m, mare(qq, vec2(-0.33, 0.45), 0.30)); m = max(m, mare(qq, vec2(0.18, 0.42), 0.19));
    m = max(m, mare(qq, vec2(0.33, 0.12), 0.23)); m = max(m, mare(qq, vec2(0.72, 0.30), 0.13));
    m = max(m, mare(qq, vec2(0.62, -0.18), 0.17)); m = max(m, mare(qq, vec2(0.40, -0.32), 0.11));
    m = max(m, mare(qq, vec2(-0.62, 0.05), 0.38)); m = max(m, mare(qq, vec2(-0.2, -0.38), 0.19));
    m = max(m, mare(qq, vec2(-0.52, -0.40), 0.11)); m = max(m, mare(qq, vec2(0.0, 0.74), 0.12) * 0.7);
    float cr = fbm3(vec3(q * 14.0, 4.0)), cr2 = fbm3(vec3(q * 40.0, 9.0));
    float alb = 0.82 - 0.36 * m + (cr - 0.5) * 0.22 + (cr2 - 0.5) * 0.12;
    vec2 ty = q - vec2(-0.12, -0.72); float tyR = length(ty);
    alb += exp(-tyR * 40.0) * 0.5 + 0.05 * exp(-tyR * 4.0) * (0.5 + 0.5 * sin(atan(ty.y, ty.x) * 13.0));
    vec3 surf = vec3(1.0, 0.97, 0.91) * alb * ls * term * 1.25 + vec3(0.06, 0.08, 0.12) * alb * 0.05 * (1.0 - term);
    float glow = exp(-(r - 1.0) * 2.5) * 0.06 + exp(-(r - 1.0) * 0.9) * 0.012;
    vec3 col = surf * disk * uB + vec3(0.8, 0.85, 1.0) * glow * (1.0 - disk) * uB * (0.25 + 0.75 * max(uL.z, 0.0));
    float fall = 1.0 - smoothstep(0.6 * uGlow, uGlow, r);
    gl_FragColor = vec4(col * uTint * fall, disk * 0.92);
  }`,
});
moonMat.blending = THREE.CustomBlending; moonMat.blendSrc = THREE.OneFactor; moonMat.blendDst = THREE.OneMinusSrcAlphaFactor;
const moonMesh = addMesh(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), moonMat), 6);
const sunMat = smat({
  uniforms: { uDir: U.uSun, uAng: { value: 0.27 }, uGlow: { value: 14.0 }, uTint: { value: new THREE.Vector3(1, 1, 1) } },
  vs: DISC_VS,
  fs: /* glsl */`
  uniform vec3 uTint; uniform float uGlow; varying vec2 vUv;
  void main() {
    float r = length(vUv), aa = fwidth(r) * 1.5;
    float disk = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, r);
    float limb = 0.6 + 0.4 * sqrt(max(0.0, 1.0 - r * r));
    vec3 col = vec3(1.0, 0.93, 0.8) * disk * limb * 6.0;
    col += vec3(1.0, 0.8, 0.55) * (exp(-(r - 1.0) * 1.1) * 0.35 + exp(-(r - 1.0) * 0.25) * 0.08) * (1.0 - disk);
    float fall = 1.0 - smoothstep(0.5 * uGlow, uGlow, r);
    gl_FragColor = vec4(col * uTint * fall, 1.0);
  }`,
});
const sunMesh = addMesh(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), sunMat), 6);

// ───────────────────────── 지면 (원경 산맥 + 근경 숲) ─────────────────────────
const groundMat = smat({
  blending: THREE.NormalBlending,
  vs: FS_VS,
  fs: /* glsl */`
  float fbm1(float x) { float s = 0.0, a = 0.5; for (int i = 0; i < 6; i++) { s += a * noise1(x); x *= 2.07; a *= 0.5; } return s; }
  float farH(float az) { float x = az * 9.0; float m = fbm1(x + 11.0);
    return radians(0.6 + 5.5 * pow(m, 2.2) + 2.5 * smoothstep(0.55, 0.8, noise1(az * 2.0 + 3.0)) * m); }
  float nearH(float az) { float x = az * 40.0;
    float base = 0.25 + 1.4 * pow(fbm1(az * 5.0 + 50.0), 1.5);
    float trees = smoothstep(0.35, 0.6, noise1(az * 3.0 + 7.0));
    float crown = pow(abs(sin(x * 3.1 + noise1(x) * 2.0)), 0.6) * (0.6 + 0.8 * noise1(x * 4.0)) * 1.6;
    float spire = pow(max(0.0, sin(x * 1.37 + 2.0 * noise1(x * 0.5))), 18.0) * 2.2;
    return radians(base + trees * (crown + spire * noise1(x * 0.3 + 2.0))); }
  void main() {
    vec3 d = normalize(fragDir());
    float alt = asin(clamp(d.y, -1.0, 1.0));
    float az = atan(d.x, -d.z);
    float hF = farH(az), hN = nearH(az);
    float aa = fwidth(alt) * 1.2 + 1e-5;
    float inFar = 1.0 - smoothstep(hF - aa, hF + aa, alt);
    float inNear = 1.0 - smoothstep(hN - aa, hN + aa, alt);
    float cover = max(inFar, inNear);
    if (cover < 0.002) discard;
    vec3 hz = atmosphere(normalize(vec3(d.x, 0.02, d.z)));
    float dayF = uDay;
    float amb = 0.0025 + 0.06 * dayF + 0.004 * uMoonL + 0.012 * uLP;
    vec3 nearC = vec3(0.05, 0.075, 0.04) * amb * 8.0 * (0.9 + 0.2 * noise3(vec3(az * 60.0, alt * 60.0, 0.0)) + 0.08 * noise1(az * 300.0));
    nearC *= 0.55 + 0.45 * smoothstep(-0.5, 0.02, alt);
    nearC = mix(nearC, hz * 0.35, 0.18 * smoothstep(-0.1, 0.02, alt) * dayF);
    vec3 farC = mix(vec3(0.09, 0.11, 0.14) * amb * 6.0, hz, 0.55 + 0.25 * smoothstep(0.0, hF + 1e-4, alt) * smoothstep(-0.02, 0.0, alt));
    // 먼 산 능선 아래 마을 불빛
    float cell = floor(az * 90.0), ph = hash11(cell * 7.3);
    vec2 lp = vec2(fract(az * 90.0) - 0.5, (alt - (hF * (0.15 + 0.6 * hash11(cell * 3.1)) - radians(0.15))) * 90.0 / 6.2831 * 6.0);
    float lit = step(0.84, ph) * exp(-dot(lp, lp) * 60.0) * (1.0 - dayF) * (0.6 + 0.4 * sin(uTime * 2.0 + ph * 40.0) * 0.2);
    farC += vec3(1.0, 0.62, 0.3) * lit * (0.3 + uLP * 1.2);
    vec3 col = mix(farC, nearC, inNear);
    // 지평선 안개
    col = mix(col, hz * 0.9, exp(-max(alt, 0.0) * 30.0) * 0.25 * (1.0 - inNear));
    gl_FragColor = vec4(col, cover);
  }`,
});
const groundMesh = addMesh(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), groundMat), 8);

// ───────────────────────── 이름 사전 ─────────────────────────
const CON_BY_ID = Object.fromEntries(CONS.map((c) => [c.id, c]));
const conIdx = (id) => { const c = CON_BY_ID[id] || CON_BY_ID[id === 'Ser' ? 'Ser1' : id]; return c ? c.idx : -1; };
const NAMED = [];
for (const [hip, n] of Object.entries(SKY.names)) {
  const i = HIP2I.get(+hip); if (i === undefined) continue;
  const [ko, en, desig, con] = n;
  NAMED.push({ i, ko, en, desig, con, mag: STAR.mag[i] });
}
NAMED.sort((a, b) => a.mag - b.mag);
const NAME_OF = new Map(NAMED.map((n) => [n.i, n]));

// ───────────────────────── 시간 · 좌표 ─────────────────────────
const Rr = new THREE.Vector3(), Uu = new THREE.Vector3(), Ff = new THREE.Vector3();
const EQ = new THREE.Matrix3();
const tmpV = new THREE.Vector3();
const eqToHor = (v, out = new THREE.Vector3()) => out.set(v[0], v[1], v[2]).applyMatrix3(EQ);
function updateMatrices(jd) {
  const L = A.lst(jd, S.loc.lon) * D2R, la = S.loc.lat * D2R;
  const Am = new THREE.Matrix3().set(0, 1, 0, Math.cos(la), 0, Math.sin(la), Math.sin(la), 0, -Math.cos(la));
  const Ut = new THREE.Matrix3().set(Math.cos(L), Math.sin(L), 0, -Math.sin(L), Math.cos(L), 0, 0, 0, 1);
  EQ.copy(Am).multiply(Ut); U.uEq.value.copy(EQ);
  const az = S.az * D2R, al = S.alt * D2R;
  Ff.set(Math.cos(al) * Math.sin(az), Math.sin(al), -Math.cos(al) * Math.cos(az));
  Rr.set(Math.cos(az), 0, Math.sin(az)); Uu.crossVectors(Rr, Ff);
  U.uView.value.set(Rr.x, Rr.y, Rr.z, Uu.x, Uu.y, Uu.z, -Ff.x, -Ff.y, -Ff.z);
}
function project(h) { // 수평좌표 단위벡터 → 화면(CSS px)
  const cx = Rr.dot(h), cy = Uu.dot(h), cz = -Ff.dot(h);
  if (cz > 0.9) return null;
  const s = K / (1 - cz);
  return [W / 2 + cx * s, H / 2 - cy * s];
}
function unproject(x, y) {
  const px = (x - W / 2) / K, py = -(y - H / 2) / K, r2 = px * px + py * py;
  const c = [2 * px / (1 + r2), 2 * py / (1 + r2), (r2 - 1) / (1 + r2)];
  return new THREE.Vector3().addScaledVector(Rr, c[0]).addScaledVector(Uu, c[1]).addScaledVector(Ff, -c[2]);
}
const toAltAz = (h) => [Math.asin(clamp(h.y, -1, 1)) * R2D, ((Math.atan2(h.x, -h.z) * R2D) + 360) % 360];

// ───────────────────────── 매 프레임 천체 계산 ─────────────────────────
const SOL = { sun: null, moon: null, planets: [], sunH: new THREE.Vector3(), moonH: new THREE.Vector3(), illum: 0, elong: 0, waxing: true };
function updateBodies(jd) {
  const su = A.sun(jd), mo = A.moon(jd);
  SOL.sun = su; SOL.moon = mo;
  eqToHor(su.v, SOL.sunH);
  eqToHor(mo.v, SOL.moonH);
  // 달 시차 보정 (지평선 근처에서 최대 ~1°)
  const p = mo.par * D2R * Math.cos(Math.asin(clamp(SOL.moonH.y, -1, 1)));
  const altM = Math.asin(clamp(SOL.moonH.y, -1, 1)) - p, hz = Math.hypot(SOL.moonH.x, SOL.moonH.z) || 1;
  SOL.moonH.set(SOL.moonH.x / hz * Math.cos(altM), Math.sin(altM), SOL.moonH.z / hz * Math.cos(altM));
  SOL.elong = Math.acos(clamp(su.v[0] * mo.v[0] + su.v[1] * mo.v[1] + su.v[2] * mo.v[2], -1, 1)) * R2D;
  SOL.illum = (1 - Math.cos(SOL.elong * D2R)) / 2;
  SOL.waxing = ((mo.lam - su.lam + 360) % 360) < 180;
  SOL.planets = A.planets(jd);
  SOL.planets.forEach((pl, i) => { PL.mag[i] = S.show.planets ? pl.mag : 99; });
  for (let i = 0; i < 5; i++) { const v = SOL.planets[i].v, d = SOL.planets[i].dist; PL.pos[i * 3] = v[0] / d; PL.pos[i * 3 + 1] = v[1] / d; PL.pos[i * 3 + 2] = v[2] / d; }
  plGeo.attributes.position.needsUpdate = true; plGeo.attributes.aMag.needsUpdate = true;
}
const extTint = (y) => { // 대기 소광에 의한 붉어짐
  if (!S.show.atmo) return [1, 1, 1];
  const sa = Math.max(y, 0), X = Math.min(1 / (sa + 0.025 * Math.exp(-11 * sa)), 38);
  const t = clamp((X - 1) / 14, 0, 1), k = Math.pow(10, -0.4 * 0.2 * (X - 1));
  return [k, k * (1 - 0.35 * t), k * (1 - 0.6 * t)];
};

// ───────────────────────── 리사이즈 ─────────────────────────
function resize() {
  W = innerWidth; H = innerHeight;
  renderer.setSize(W, H, false); composer.setSize(W, H);
  lab.width = W * DPR; lab.height = H * DPR; lab.style.width = W + 'px'; lab.style.height = H + 'px';
  U.uRes.value.set(W * DPR, H * DPR);
}
addEventListener('resize', resize); resize();
const fovFull = () => (W > H ? S.fov * W / H : S.fov); // 화면의 긴 축 기준 시야각
function updateK() { // 짧은 축이 S.fov 만큼 보이도록
  const half = Math.min(W, H) / 2;
  K = half / Math.tan(Math.min(S.fov, 235) * D2R / 4);
  U.uK.value = K * DPR;
}

// ───────────────────────── 라벨 오버레이 ─────────────────────────
const FONT = '"Noto Sans KR","Apple SD Gothic Neo","Malgun Gothic",system-ui,sans-serif';
const CARD = [['북', 'N', 0], ['북동', 'NE', 45], ['동', 'E', 90], ['남동', 'SE', 135], ['남', 'S', 180], ['남서', 'SW', 225], ['서', 'W', 270], ['북서', 'NW', 315]];
const meteors = []; let meteorClock = 0;
function drawLabels(now, dt, vis) {
  const g = lc; g.setTransform(DPR, 0, 0, DPR, 0, 0); g.clearRect(0, 0, W, H);
  g.textBaseline = 'middle';
  const night = vis.night, groundOn = S.show.ground;
  const aboveOK = (h) => !groundOn || h.y > -0.01;
  // 유성
  if (S.show.meteors && night > 0.3) {
    meteorClock -= dt;
    if (meteorClock <= 0) {
      meteorClock = 2.5 + Math.random() * 7;
      const alt = 20 + Math.random() * 60, az = Math.random() * 360, dir = Math.random() * Math.PI * 2;
      meteors.push({ alt, az, dir, len: 6 + Math.random() * 14, life: 0, dur: 0.5 + Math.random() * 0.8, b: 0.5 + Math.random() * 0.5 });
    }
  }
  g.globalCompositeOperation = 'lighter';
  for (let k = meteors.length - 1; k >= 0; k--) {
    const m = meteors[k]; m.life += dt; const t = m.life / m.dur;
    if (t >= 1) { meteors.splice(k, 1); continue; }
    const head = (t) => { const a = m.alt + Math.sin(m.dir) * m.len * t, z = m.az + Math.cos(m.dir) * m.len * t / Math.max(0.2, Math.cos(m.alt * D2R)); return project(new THREE.Vector3(...altazV(a, z))); };
    const p1 = head(t), p0 = head(Math.max(0, t - 0.35));
    if (!p1 || !p0) continue;
    const a = Math.sin(Math.PI * t) * m.b * night;
    const gr = g.createLinearGradient(p0[0], p0[1], p1[0], p1[1]);
    gr.addColorStop(0, 'rgba(160,200,255,0)'); gr.addColorStop(1, `rgba(235,245,255,${a})`);
    g.strokeStyle = gr; g.lineWidth = 1.6; g.lineCap = 'round';
    g.beginPath(); g.moveTo(p0[0], p0[1]); g.lineTo(p1[0], p1[1]); g.stroke();
    g.fillStyle = `rgba(255,255,255,${a})`; g.beginPath(); g.arc(p1[0], p1[1], 1.6, 0, 7); g.fill();
  }
  g.globalCompositeOperation = 'source-over';
  const fade = (h) => clamp((h.y + 0.01) / 0.06, 0, 1);
  // 별자리 이름
  if (S.show.cnames) {
    g.font = `500 ${S.fov < 40 ? 15 : 13}px ${FONT}`; g.textAlign = 'center';
    for (const c of CONS) {
      if (c.id === 'Ser2') continue;
      const h = eqToHor(c.v, tmpV); if (!aboveOK(h)) continue;
      const p = project(h); if (!p || p[0] < -80 || p[0] > W + 80 || p[1] < -20 || p[1] > H + 20) continue;
      const sel = c.idx === S.selCon;
      const a = (groundOn ? fade(h) : 1) * (sel ? 1 : 0.78) * (0.18 + 0.82 * night);
      g.fillStyle = sel ? `rgba(255,205,120,${a})` : `rgba(140,180,240,${a})`;
      g.letterSpacing = '2px';
      g.fillText(c.id === 'Ser1' ? '뱀자리' : c.ko, p[0], p[1]);
      if (S.fov < 70) { g.font = `400 10px ${FONT}`; g.fillStyle = `rgba(140,180,240,${a * 0.6})`; g.fillText(c.en.toUpperCase(), p[0], p[1] + 14); g.font = `500 ${S.fov < 40 ? 15 : 13}px ${FONT}`; }
      g.letterSpacing = '0px';
    }
  }
  // 별 이름
  if (S.show.snames) {
    const lim = Math.min(U.uLim.value - 1.5, 1.6 + 3.2 * Math.log10(Math.max(1, 100 / S.fov)));
    g.font = `400 12px ${FONT}`; g.textAlign = 'left';
    for (const n of NAMED) {
      if (n.mag > lim) break;
      if (!n.ko && !n.en) continue;
      const i = n.i, h = tmpV.set(STAR.pos[i * 3], STAR.pos[i * 3 + 1], STAR.pos[i * 3 + 2]).applyMatrix3(EQ);
      if (!aboveOK(h)) continue;
      const p = project(h); if (!p || p[0] < -40 || p[0] > W + 40 || p[1] < -20 || p[1] > H + 20) continue;
      const a = (groundOn ? fade(h) : 1) * smooth(lim + 0.01, lim - 0.6, n.mag) * 0.9 * (0.3 + 0.7 * night);
      g.fillStyle = `rgba(225,232,245,${a})`;
      const off = 7 + Math.max(0, 3 - n.mag) * 1.6;
      g.fillText(n.ko || n.en, p[0] + off, p[1] - off * 0.6);
    }
  }
  // DSO 라벨
  if (S.show.dso && S.fov < 45) {
    g.font = `400 11px ${FONT}`; g.textAlign = 'left';
    for (const d of DSO) {
      if (d.mag > U.uLim.value + 1.5) continue;
      const h = eqToHor(d.v, tmpV); if (!aboveOK(h)) continue;
      const p = project(h); if (!p || p[0] < 0 || p[0] > W || p[1] < 0 || p[1] > H) continue;
      g.fillStyle = 'rgba(170,220,200,0.75)';
      g.fillText(d.id + (d.ko ? ' ' + d.ko : ''), p[0] + 10, p[1] + 10);
    }
  }
  // 행성 · 해 · 달 라벨
  g.font = `500 13px ${FONT}`; g.textAlign = 'left';
  const body = (h, txt, col) => { if (!aboveOK(h)) return; const p = project(h); if (!p) return; g.fillStyle = col; g.fillText(txt, p[0] + 12, p[1] - 10); };
  if (S.show.planets) SOL.planets.forEach((pl) => body(eqToHor(pl.v.map((x) => x / pl.dist), tmpV), pl.ko, `rgba(255,214,150,${0.5 + 0.4 * night})`));
  body(SOL.moonH, '달', 'rgba(235,235,225,0.85)');
  body(SOL.sunH, '태양', 'rgba(255,220,150,0.9)');
  // 방위
  g.textAlign = 'center';
  for (const [ko, en, az] of CARD) {
    const p = project(new THREE.Vector3(...altazV(groundOn ? 0.6 : 0, az))); if (!p) continue;
    const main = az % 90 === 0;
    g.font = `${main ? 700 : 500} ${main ? 17 : 12}px ${FONT}`;
    g.fillStyle = main ? (az === 0 ? 'rgba(255,120,100,0.95)' : 'rgba(255,190,120,0.9)') : 'rgba(255,190,120,0.55)';
    g.fillText(ko, p[0], p[1] - 14);
    g.font = `500 9px ${FONT}`; g.fillStyle = 'rgba(255,200,150,0.45)'; g.fillText(en, p[0], p[1] + 2 - 14 + 14);
  }
  // 선택 표시
  if (S.sel) {
    const h = selHor(S.sel); const p = h && project(h);
    if (p) {
      const r = 14 + Math.sin(now * 3) * 1.5, rot = now * 0.8;
      g.strokeStyle = 'rgba(255,200,110,0.9)'; g.lineWidth = 1.5;
      for (let k = 0; k < 4; k++) { g.beginPath(); g.arc(p[0], p[1], r, rot + k * Math.PI / 2 + 0.25, rot + k * Math.PI / 2 + Math.PI / 2 - 0.25); g.stroke(); }
    }
  }
}

// ───────────────────────── 선택 · 정보창 ─────────────────────────
function selHor(sel) {
  if (sel.kind === 'star') return tmpV.set(STAR.pos[sel.i * 3], STAR.pos[sel.i * 3 + 1], STAR.pos[sel.i * 3 + 2]).applyMatrix3(EQ).clone();
  if (sel.kind === 'planet') { const pl = SOL.planets[sel.i]; return eqToHor(pl.v.map((x) => x / pl.dist)); }
  if (sel.kind === 'moon') return SOL.moonH.clone();
  if (sel.kind === 'sun') return SOL.sunH.clone();
  if (sel.kind === 'dso') return eqToHor(DSO[sel.i].v);
  if (sel.kind === 'con') return eqToHor(CONS[sel.i].v);
  return null;
}
const fmtRA = (ra) => { const h = ra / 15, hh = Math.floor(h), m = (h - hh) * 60, mm = Math.floor(m), ss = Math.round((m - mm) * 60); return `${hh}h ${String(mm).padStart(2, '0')}m ${String(ss % 60).padStart(2, '0')}s`; };
const fmtDeg = (d) => { const s = d < 0 ? '−' : '+', a = Math.abs(d), dd = Math.floor(a), m = Math.round((a - dd) * 60); return `${s}${dd}° ${String(m % 60).padStart(2, '0')}′`; };
const azName = (az) => ['북', '북북동', '북동', '동북동', '동', '동남동', '남동', '남남동', '남', '남남서', '남서', '서남서', '서', '서북서', '북서', '북북서'][Math.round(az / 22.5) % 16];
function infoHTML(sel) {
  const h = selHor(sel); const [alt, az] = toAltAz(h);
  const rows = []; let title = '', sub = '', badge = '';
  const altaz = () => rows.push(['고도 / 방위', `${alt.toFixed(1)}° / ${az.toFixed(1)}° (${azName(az)})${alt < 0 ? ' · 지평선 아래' : ''}`]);
  if (sel.kind === 'star') {
    const i = sel.i, n = NAME_OF.get(i), T = A.bvToTemp(STAR.bv[i]);
    const con = n && CON_BY_ID[n.con === 'Ser' ? 'Ser1' : n.con];
    title = n ? (n.ko || n.en || `${n.desig} ${con ? con.ko : n.con}`) : `HIP ${STAR.hip[i]}`;
    sub = [n && n.en && n.en !== title ? n.en : '', n && n.desig ? `${n.desig} ${con ? con.gen || con.en : n.con}` : ''].filter(Boolean).join(' · ');
    badge = '항성';
    if (con) rows.push(['별자리', con.id === 'Ser1' ? '뱀자리' : con.ko]);
    rows.push(['겉보기 등급', STAR.mag[i].toFixed(2)]);
    rows.push(['분광형 · 표면온도', `${A.spectral(T)}형 · 약 ${Math.round(T / 100) * 100} K`]);
    rows.push(['색지수 (B−V)', STAR.bv[i].toFixed(2)]);
    rows.push(['적경 / 적위 (J2000)', `${fmtRA(STAR.ra[i])} / ${fmtDeg(STAR.dec[i])}`]);
    altaz(); rows.push(['카탈로그', `HIP ${STAR.hip[i]}`]);
    sel.color = starColor(STAR.bv[i]);
  } else if (sel.kind === 'planet') {
    const pl = SOL.planets[sel.i]; const [ra, dec] = A.raDecFromVec(pl.v);
    title = pl.ko; sub = pl.en; badge = '행성';
    rows.push(['겉보기 등급', pl.mag.toFixed(2)]);
    rows.push(['지구로부터 거리', `${pl.dist.toFixed(3)} AU (${(pl.dist * 149.6).toFixed(1)} 백만 km)`]);
    rows.push(['빛이 오는 시간', `${(pl.dist * 499 / 60).toFixed(1)} 분`]);
    rows.push(['적경 / 적위', `${fmtRA(ra)} / ${fmtDeg(dec)}`]); altaz();
    sel.color = pl.col;
  } else if (sel.kind === 'moon') {
    const [ra, dec] = A.raDecFromVec(SOL.moon.v);
    title = '달'; sub = 'Moon'; badge = '위성';
    rows.push(['위상', A.moonPhaseName(SOL.elong, SOL.waxing)]);
    rows.push(['밝은 면', `${(SOL.illum * 100).toFixed(0)} %`]);
    const age = ((SOL.moon.lam - SOL.sun.lam + 360) % 360) / 360 * 29.53;
    rows.push(['월령', `약 ${age.toFixed(1)} 일`]);
    rows.push(['거리', `${Math.round(SOL.moon.distKm).toLocaleString()} km`]);
    rows.push(['적경 / 적위', `${fmtRA(ra)} / ${fmtDeg(dec)}`]); altaz();
    sel.color = [0.9, 0.9, 0.85];
  } else if (sel.kind === 'sun') {
    const [ra, dec] = A.raDecFromVec(SOL.sun.v);
    title = '태양'; sub = 'Sun'; badge = '항성 (G2V)';
    rows.push(['겉보기 등급', '−26.74']); rows.push(['적경 / 적위', `${fmtRA(ra)} / ${fmtDeg(dec)}`]); altaz();
    rows.push(['⚠️', '망원경·쌍안경으로 절대 직접 보지 마세요']);
    sel.color = [1, 0.85, 0.5];
  } else if (sel.kind === 'dso') {
    const d = DSO[sel.i];
    title = d.ko || d.alt || d.id; sub = [d.id, d.alt && d.alt !== title ? d.alt : ''].filter(Boolean).join(' · ');
    badge = { 0: '은하', 1: '성운', 2: '행성상 성운', 3: '산개성단', 4: '구상성단' }[DSO_TYPE[d.type] ?? 0];
    rows.push(['겉보기 등급', String(d.mag)]); rows.push(['크기', `약 ${d.dim}′`]);
    rows.push(['적경 / 적위', `${fmtRA(d.ra)} / ${fmtDeg(d.dec)}`]); altaz();
    sel.color = [0.6, 0.9, 0.85];
  } else if (sel.kind === 'con') {
    const c = CONS[sel.i]; title = c.id === 'Ser1' ? '뱀자리' : c.ko; sub = `${c.en} · ${c.id.replace(/\d/, '')}`; badge = '별자리';
    const stars = NAMED.filter((n) => n.con === c.id.replace(/\d/, '') && (n.ko || n.en)).slice(0, 4).map((n) => n.ko || n.en);
    if (stars.length) rows.push(['주요 별', stars.join(', ')]);
    altaz(); sel.color = [0.55, 0.7, 1];
  }
  const c = (sel.color || [1, 1, 1]).map((x) => Math.round(x * 255)).join(',');
  return `<div class="ic-head"><span class="ic-dot" style="--c:rgb(${c})"></span><div><div class="ic-badge">${badge}</div><h2>${title}</h2><div class="ic-sub">${sub}</div></div></div>
    <dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;
}
function select(sel, fly = false) {
  S.sel = sel;
  S.selCon = -1;
  if (sel && sel.kind === 'star') { const n = NAME_OF.get(sel.i); if (n) S.selCon = conIdx(n.con); }
  if (sel && sel.kind === 'con') S.selCon = sel.i;
  conLines.material.uniforms.uSel.value = S.selCon;
  $('#info').classList.toggle('open', !!sel);
  if (sel) $('#info-body').innerHTML = infoHTML(sel);
  if (sel && fly) {
    const h = selHor(sel); let [alt, az] = toAltAz(h);
    if (alt < 0 && S.show.ground) { toast('지금은 지평선 아래에 있어요 · 시간을 돌리거나 지면(G)을 꺼 보세요'); alt = 8; }
    S.taz = S.az + ((az - S.az + 540) % 360) - 180; S.talt = clamp(alt, -10, 89);
    if (sel.kind === 'con') S.tfov = Math.min(S.fov, 70); else S.tfov = Math.min(S.fov, sel.kind === 'dso' ? 8 : 40);
  }
}
function pick(x, y) {
  let best = null, bd = 18 * 18;
  const consider = (h, kind, i, bonus = 0) => {
    if (S.show.ground && h.y < -0.01) return;
    const p = project(h); if (!p) return;
    const d = (p[0] - x) ** 2 + (p[1] - y) ** 2 - bonus;
    if (d < bd) { bd = d; best = { kind, i }; }
  };
  const lim = U.uLim.value;
  for (let i = 0; i < NS; i++) {
    const m = STAR.mag[i]; if (m > lim) continue;
    consider(tmpV.set(STAR.pos[i * 3], STAR.pos[i * 3 + 1], STAR.pos[i * 3 + 2]).applyMatrix3(EQ), 'star', i, (lim - m) * 25);
  }
  if (S.show.planets) SOL.planets.forEach((pl, i) => consider(eqToHor(pl.v.map((v) => v / pl.dist)), 'planet', i, 400));
  consider(SOL.moonH, 'moon', 0, 900);
  consider(SOL.sunH, 'sun', 0, 900);
  if (S.show.dso) DSO.forEach((d, i) => { if (d.mag < lim + 1.5 && S.fov < 60) consider(eqToHor(d.v), 'dso', i, 60); });
  return best;
}

// ───────────────────────── 입력 ─────────────────────────
const pointers = new Map(); let drag = null, pinch0 = 0, fov0 = 0, moved = 0;
canvas.style.touchAction = 'none';
lab.addEventListener('pointerdown', (e) => {
  lab.setPointerCapture(e.pointerId); pointers.set(e.pointerId, [e.clientX, e.clientY]);
  if (pointers.size === 1) { drag = { x: e.clientX, y: e.clientY, t: performance.now() }; moved = 0; S.vaz = S.valt = 0; }
  if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinch0 = Math.hypot(a[0] - b[0], a[1] - b[1]); fov0 = S.tfov; }
  hideIntro();
});
lab.addEventListener('pointermove', (e) => {
  if (!pointers.has(e.pointerId)) return;
  pointers.set(e.pointerId, [e.clientX, e.clientY]);
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()]; const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
    if (pinch0 > 0) S.tfov = clamp(fov0 * pinch0 / d, 1, 200); moved = 99; return;
  }
  if (!drag) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY;
  moved += Math.abs(dx) + Math.abs(dy);
  const k = 2 / K * R2D;
  const daz = -dx * k / Math.max(0.25, Math.cos(S.alt * D2R)) * (S.alt > 80 ? 0.6 : 1), dalt = dy * k;
  S.taz += daz; S.talt = clamp(S.talt + dalt, -30, 90); S.az = S.taz; S.alt = S.talt;
  const now = performance.now(), dt = Math.max(1, now - drag.t); drag.t = now;
  S.vaz = daz / dt * 16; S.valt = dalt / dt * 16;
});
const endPtr = (e) => {
  pointers.delete(e.pointerId);
  if (pointers.size === 0 && drag) {
    if (moved < 6) { const p = pick(e.clientX, e.clientY); select(p); if (!p) S.vaz = S.valt = 0; }
    drag = null; pinch0 = 0;
  }
};
lab.addEventListener('pointerup', endPtr); lab.addEventListener('pointercancel', endPtr);
lab.addEventListener('dblclick', (e) => { const p = pick(e.clientX, e.clientY); if (p) select(p, true); });
lab.addEventListener('wheel', (e) => {
  e.preventDefault(); hideIntro();
  S.tfov = clamp(S.tfov * Math.pow(1.0015, e.deltaY), 1, 200);
}, { passive: false });

// ───────────────────────── UI ─────────────────────────
const SPEEDS = [-604800, -86400, -10800, -3600, -600, -60, -10, -1, 1, 10, 60, 600, 3600, 10800, 86400, 604800];
const speedLabel = (s) => {
  const a = Math.abs(s), sign = s < 0 ? '−' : '';
  if (a === 1) return s < 0 ? '역행 ×1' : '실시간';
  if (a < 60) return `${sign}${a}초/초`; if (a < 3600) return `${sign}${a / 60}분/초`;
  if (a < 86400) return `${sign}${a / 3600}시간/초`; if (a < 604800) return `${sign}${a / 86400}일/초`; return `${sign}1주/초`;
};
function setSpeed(dir) {
  let i = SPEEDS.indexOf(S.speed); if (i < 0) i = 8;
  i = clamp(i + dir, 0, SPEEDS.length - 1); S.speed = SPEEDS[i]; S.paused = false; refreshTimeUI();
}
function refreshTimeUI() {
  $('#speed').textContent = S.paused ? '일시정지' : speedLabel(S.speed);
  $('#t-play').innerHTML = S.paused ? ICON.play : ICON.pause;
}
const pad = (n) => String(n).padStart(2, '0');
const localDate = () => new Date(S.time + S.loc.tz * 3600e3);
const WD = ['일', '월', '화', '수', '목', '금', '토'];
function refreshClock() {
  const d = localDate();
  $('#clock-time').textContent = `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
  $('#clock-date').textContent = `${d.getUTCFullYear()}년 ${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일 (${WD[d.getUTCDay()]})`;
  $('#clock-loc').textContent = `${S.loc.name} · ${Math.abs(S.loc.lat).toFixed(2)}°${S.loc.lat >= 0 ? 'N' : 'S'} ${Math.abs(S.loc.lon).toFixed(2)}°${S.loc.lon >= 0 ? 'E' : 'W'} · UTC${S.loc.tz >= 0 ? '+' : ''}${S.loc.tz}`;
  const fv = $('#fov'); if (fv) fv.textContent = `시야 ${fovFull().toFixed(fovFull() < 10 ? 1 : 0)}°`;
}
const ICON = {
  lines: '<svg viewBox="0 0 24 24"><path d="M4 18 9 9l6 4 5-8" fill="none" stroke="currentColor" stroke-width="1.6"/><g fill="currentColor"><circle cx="4" cy="18" r="1.8"/><circle cx="9" cy="9" r="1.8"/><circle cx="15" cy="13" r="1.8"/><circle cx="20" cy="5" r="1.8"/></g></svg>',
  cnames: '<svg viewBox="0 0 24 24"><text x="12" y="16.5" text-anchor="middle" font-size="13" font-weight="700" fill="currentColor" font-family="sans-serif">가</text></svg>',
  snames: '<svg viewBox="0 0 24 24"><path d="M8 3.5l1.6 3.4 3.7.5-2.7 2.6.7 3.7L8 11.9l-3.3 1.8.7-3.7L2.7 7.4l3.7-.5z" fill="currentColor"/><path d="M13 16h8M13 19.5h6" stroke="currentColor" stroke-width="1.6"/></svg>',
  azgrid: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M2 17q10-6 20 0M4 12q8-4 16 0"/><path d="M12 3v17M6 5l2 15M18 5l-2 15"/></svg>',
  eqgrid: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18M5 7.5h14M5 16.5h14"/></svg>',
  ground: '<svg viewBox="0 0 24 24"><path d="M1 20l6-9 4 5 3-4 9 8z" fill="currentColor"/></svg>',
  atmo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M3 15a9 9 0 0 1 18 0"/><path d="M6 15a6 6 0 0 1 12 0" opacity=".6"/><path d="M2 19h20"/></svg>',
  mw: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M12 12c2-2 5 0 3.5 3S9 18 7 15s0-9 5-9.5 9 4 7 9"/></svg>',
  planets: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="12" cy="12" r="5" fill="currentColor"/><ellipse cx="12" cy="12" rx="10.5" ry="3.6" transform="rotate(-20 12 12)"/></svg>',
  meteors: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M3 3l11 11M8 2l8 8M2 9l7 7"/><circle cx="17.5" cy="17.5" r="3" fill="currentColor"/></svg>',
  dso: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><ellipse cx="12" cy="12" rx="10" ry="4.5" transform="rotate(-30 12 12)"/><circle cx="12" cy="12" r="2.2" fill="currentColor"/></svg>',
  rew: '<svg viewBox="0 0 24 24"><path d="M11 6v12l-8.5-6zM21 6v12l-8.5-6z" fill="currentColor"/></svg>',
  fwd: '<svg viewBox="0 0 24 24"><path d="M13 6v12l8.5-6zM3 6v12l8.5-6z" fill="currentColor"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M7 5v14l12-7z" fill="currentColor"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor"/></svg>',
};
const TOGGLES = [
  ['lines', '별자리 선', 'C'], ['cnames', '별자리 이름', 'V'], ['snames', '별 이름', 'N'], ['planets', '행성 · 달', 'P'],
  ['dso', '성운 · 은하', 'D'], ['mw', '은하수', 'M'], ['azgrid', '방위 격자', 'Z'], ['eqgrid', '적도 격자 · 황도', 'E'],
  ['ground', '지면', 'G'], ['atmo', '대기', 'A'], ['meteors', '유성', 'R'],
];
const bar = $('#toggles');
for (const [k, label, key] of TOGGLES) {
  const b = document.createElement('button'); b.className = 'tb'; b.dataset.k = k;
  b.innerHTML = ICON[k] + `<span class="tip">${label} <kbd>${key}</kbd></span>`;
  b.setAttribute('aria-label', label);
  b.onclick = () => toggle(k); bar.appendChild(b);
}
function toggle(k, v) {
  S.show[k] = v ?? !S.show[k];
  try { localStorage.setItem('stel.show', JSON.stringify(S.show)); } catch {}
  applyShow(); toast(`${TOGGLES.find((t) => t[0] === k)[1]} ${S.show[k] ? '켜짐' : '꺼짐'}`);
}
function applyShow() {
  document.querySelectorAll('.tb').forEach((b) => b.classList.toggle('on', !!S.show[b.dataset.k]));
  azGrid.visible = S.show.azgrid; eqGrid.visible = eclLine.visible = S.show.eqgrid;
  groundMesh.visible = S.show.ground; horLine.visible = !S.show.ground && S.show.azgrid;
  plPoints.visible = S.show.planets; DSO.mat.uniforms.uDsoOn.value = S.show.dso ? 1 : 0;
  U.uGround.value = S.show.ground ? 1 : 0; U.uAtmo.value = S.show.atmo ? 1 : 0; U.uExt.value = S.show.atmo ? 1 : 0;
}
applyShow();
$('#t-rew').innerHTML = ICON.rew; $('#t-fwd').innerHTML = ICON.fwd;
$('#t-rew').onclick = () => setSpeed(-1); $('#t-fwd').onclick = () => setSpeed(1);
$('#t-play').onclick = () => { S.paused = !S.paused; refreshTimeUI(); };
$('#t-now').onclick = () => { S.time = Date.now(); S.speed = 1; S.paused = false; refreshTimeUI(); toast('현재 시각으로 이동'); };
$('#info-close').onclick = () => select(null);
$('#info-go').onclick = () => S.sel && select(S.sel, true);

// 장소 · 광공해 · 날짜
const locSel = $('#loc');
LOCS.forEach((l, i) => { const o = document.createElement('option'); o.value = i; o.textContent = l.name; locSel.appendChild(o); });
const gpsOpt = document.createElement('option'); gpsOpt.value = 'gps'; gpsOpt.textContent = '📍 내 위치 (GPS)'; locSel.appendChild(gpsOpt);
locSel.onchange = () => {
  if (locSel.value === 'gps') {
    if (!navigator.geolocation) return toast('이 브라우저는 위치 정보를 지원하지 않아요');
    navigator.geolocation.getCurrentPosition((p) => {
      S.loc = { name: '내 위치', lat: p.coords.latitude, lon: p.coords.longitude, tz: -new Date().getTimezoneOffset() / 60 };
      toast('현재 위치로 설정했어요'); refreshClock();
    }, () => toast('위치 권한이 거부되었어요'));
  } else { S.loc = { ...LOCS[+locSel.value] }; toast(`${S.loc.name}(으)로 이동`); }
};
const BORTLE = ['', '완벽한 암흑 하늘', '매우 어두운 하늘', '시골 하늘', '시골 · 교외 경계', '교외 하늘', '밝은 교외', '교외 · 도시 경계', '도시 하늘', '대도시 중심'];
const lp = $('#lp');
const setLP = () => { S.bortle = +lp.value; $('#lp-label').textContent = `${S.bortle} · ${BORTLE[S.bortle]}`; try { localStorage.setItem('stel.bortle', S.bortle); } catch {} };
lp.value = S.bortle; lp.oninput = setLP; setLP();
$('#dt').onchange = (e) => { const v = e.target.value; if (!v) return; S.time = Date.parse(v + 'Z') - S.loc.tz * 3600e3; S.paused = false; S.speed = 1; refreshTimeUI(); };
$('#settings-btn').onclick = () => {
  const p = $('#settings'); p.classList.toggle('open');
  const d = localDate(); $('#dt').value = `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
};
document.querySelectorAll('[data-jump]').forEach((b) => b.onclick = () => {
  const d = localDate(); const h = +b.dataset.jump;
  const t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), h) - S.loc.tz * 3600e3;
  S.time = t + (h < 12 && d.getUTCHours() >= 12 ? 86400e3 : 0); toast(b.textContent + ' 으로 이동');
});
$('#fs-btn').onclick = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.());

// 검색
const searchIdx = [
  ...CONS.filter((c) => c.id !== 'Ser2').map((c) => ({ t: c.id === 'Ser1' ? '뱀자리' : c.ko, e: c.en, sel: { kind: 'con', i: c.idx } })),
  ...NAMED.filter((n) => n.ko || n.en).map((n) => ({ t: n.ko || n.en, e: n.en, sel: { kind: 'star', i: n.i } })),
  ...A.PLANETS.map((p, i) => ({ t: p.ko, e: p.en, sel: { kind: 'planet', i } })),
  { t: '달', e: 'Moon', sel: { kind: 'moon', i: 0 } }, { t: '태양', e: 'Sun', sel: { kind: 'sun', i: 0 } },
  ...DSO.map((d, i) => ({ t: d.ko ? `${d.id} ${d.ko}` : d.id, e: d.alt, sel: { kind: 'dso', i } })),
];
const sIn = $('#search'), sRes = $('#search-res');
const norm = (s) => (s || '').toLowerCase().replace(/\s|자리$/g, '');
sIn.oninput = () => {
  const q = norm(sIn.value); sRes.innerHTML = '';
  if (!q) return;
  const hits = searchIdx.filter((x) => norm(x.t).includes(q) || norm(x.e).includes(q)).slice(0, 8);
  hits.forEach((h, k) => {
    const li = document.createElement('li'); li.innerHTML = `<b>${h.t}</b><span>${h.e && h.e !== h.t ? h.e : ''}</span>`;
    li.onclick = () => { select(h.sel, true); sIn.value = ''; sRes.innerHTML = ''; sIn.blur(); };
    if (k === 0) li.classList.add('act'); sRes.appendChild(li);
  });
};
sIn.onkeydown = (e) => { if (e.key === 'Enter') sRes.querySelector('li')?.click(); if (e.key === 'Escape') { sIn.value = ''; sRes.innerHTML = ''; sIn.blur(); } e.stopPropagation(); };

const KEYMAP = Object.fromEntries(TOGGLES.map(([k, , key]) => [key.toLowerCase(), k]));
addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
  const k = e.key.toLowerCase();
  if (KEYMAP[k]) return toggle(KEYMAP[k]);
  if (k === ' ') { S.paused = !S.paused; refreshTimeUI(); e.preventDefault(); }
  else if (k === 'l') setSpeed(1); else if (k === 'j') setSpeed(-1);
  else if (k === 'k') { S.speed = 1; S.paused = false; refreshTimeUI(); }
  else if (k === '8') $('#t-now').click();
  else if (k === '/') { sIn.focus(); e.preventDefault(); }
  else if (k === 'escape') select(null);
  else if (k === 'f') $('#fs-btn').click();
  else if (k === 'arrowleft') S.taz -= S.fov * 0.15; else if (k === 'arrowright') S.taz += S.fov * 0.15;
  else if (k === 'arrowup') S.talt = clamp(S.talt + S.fov * 0.1, -30, 90); else if (k === 'arrowdown') S.talt = clamp(S.talt - S.fov * 0.1, -30, 90);
  else if (k === 'pageup' || k === '+' || k === '=') S.tfov = clamp(S.tfov / 1.25, 1, 200);
  else if (k === 'pagedown' || k === '-') S.tfov = clamp(S.tfov * 1.25, 1, 200);
  hideIntro();
});

let toastT = 0;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 1800); }
let introOn = true;
function hideIntro() { if (!introOn) return; introOn = false; $('#intro').classList.add('hide'); }
setTimeout(hideIntro, 4200);

// 낮이면 오늘 밤 21시로
{
  updateMatrices(A.julian(S.time)); updateBodies(A.julian(S.time));
  if (SOL.sunH.y > -0.1) {
    const d = localDate(); S.time = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 21) - S.loc.tz * 3600e3;
    if (S.time < Date.now() - 3 * 3600e3) S.time += 86400e3;
    setTimeout(() => toast('지금은 낮이라 오늘 밤 21시 하늘을 보여드려요 · [지금] 버튼으로 현재 시각'), 4400);
  }
}
refreshTimeUI();

// ───────────────────────── 메인 루프 ─────────────────────────
let last = performance.now(), infoT = 0, clockT = 0;
function frame(nowMs) {
  const dt = Math.min(0.1, (nowMs - last) / 1000); last = nowMs;
  const now = nowMs / 1000;
  if (!S.paused) S.time += dt * 1000 * S.speed;
  // 카메라 관성 · 부드러운 이동
  if (!drag) { S.taz += S.vaz; S.talt = clamp(S.talt + S.valt, -30, 90); S.vaz *= 0.92; S.valt *= 0.92; }
  const e = 1 - Math.exp(-dt * 7);
  S.az += (S.taz - S.az) * e; S.alt += (S.talt - S.alt) * e; S.fov += (S.tfov - S.fov) * e;
  updateK();
  const jd = A.julian(S.time);
  updateMatrices(jd); updateBodies(jd);
  // 하늘 밝기 → 한계등급
  const sunAlt = Math.asin(clamp(SOL.sunH.y, -1, 1)) * R2D;
  const moonUp = clamp(SOL.moonH.y * 5, 0, 1);
  const moonL = SOL.illum * moonUp;
  const nelm = 7.0 - (S.bortle - 1) * 0.42;
  let lim = nelm - moonL * 1.1;
  const atmo = S.show.atmo;
  if (atmo) {
    lim = lim + (2.2 - lim) * smooth(-18, -6, sunAlt);
    lim = lim + (-3.5 - lim) * smooth(-6, 3, sunAlt);
  } else lim = 6.8;
  const zoomBoost = 2.6 * Math.log10(Math.max(1, 70 / S.fov));
  U.uLim.value = lim + zoomBoost;
  U.uScale.value = clamp(1 + 0.05 * zoomBoost, 1, 1.3);
  U.uLP.value = atmo ? ((S.bortle - 1) / 8) ** 1.6 * 0.9 : 0;
  U.uMoonL.value = atmo ? moonL : 0;
  U.uDay.value = atmo ? smooth(-8, 8, sunAlt) : 0;
  U.uTime.value = now;
  U.uTwinkle.value = atmo ? 1 : 0;
  skyMat.uniforms.uMWB.value = S.show.mw ? clamp((lim - 3.6) / 2.6, 0, 1) * (atmo ? 1 : 1.2) : 0;
  const night = atmo ? 1 - smooth(-15, -4, sunAlt) : 1;
  conLines.material.uniforms.uAlpha.value = S.show.lines ? 0.2 + 0.8 * night : 0;
  conLines.visible = S.show.lines || S.selCon >= 0;
  if (!S.show.lines) conLines.material.uniforms.uAlpha.value = 1;
  // 해 · 달 셰이더 입력
  U.uSun.value.copy(SOL.sunH); U.uMoon.value.copy(SOL.moonH);
  sunMat.uniforms.uTint.value.set(...extTint(SOL.sunH.y));
  sunMesh.visible = !(S.show.ground && SOL.sunH.y < -0.02);
  moonMesh.visible = !(S.show.ground && SOL.moonH.y < -0.02) && S.show.planets;
  const mt = extTint(SOL.moonH.y);
  moonMat.uniforms.uTint.value.set(...mt);
  moonMat.uniforms.uB.value = atmo ? 1.0 - 0.55 * smooth(-6, 10, sunAlt) : 1;
  moonMat.uniforms.uAng.value = 0.2725 * (384400 / SOL.moon.distKm) * 0.9 + 0.025;
  {
    // 화면상의 태양 방향 → 달 조명 벡터
    const pm = project(SOL.moonH), ps = project(tmpV.copy(SOL.moonH).lerp(SOL.sunH, 0.02).normalize());
    let dx = 1, dy = 0;
    if (pm && ps) { dx = ps[0] - pm[0]; dy = -(ps[1] - pm[1]); const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l; }
    const ph = Math.PI - SOL.elong * D2R;
    moonMat.uniforms.uL.value.set(dx * Math.sin(ph), dy * Math.sin(ph), Math.cos(ph));
  }
  composer.render();
  drawLabels(now, dt, { night });
  if ((clockT -= dt) <= 0) { clockT = 0.2; refreshClock(); }
  if (S.sel && (infoT -= dt) <= 0) { infoT = 0.5; $('#info-body').innerHTML = infoHTML(S.sel); }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
window.__stel = { S, select, toggle, U, DSO, CONS };
