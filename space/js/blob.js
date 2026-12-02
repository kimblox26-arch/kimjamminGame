// 덩어리 천체: 여러 개의 '로브(타원체)'가 부드럽게 합쳐진 모양.
// 표면은 실제 탐사선이 찍은 소행성·위성 지도(텍스처 배열)를 로브마다 입힌다.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { ImprovedNoise } from 'three/addons/math/ImprovedNoise.js';
import { GU, NOISE } from './shaders.js';
import { LAYER } from './assets.js';

const V3 = THREE.Vector3;
const noise = new ImprovedNoise();
const rand = (a, b) => a + Math.random() * (b - a);
const ONE = new V3(1, 1, 1);
const MAXL = 10, MAXH = 8;

// 재질: 사진 층, 색 보정, 얼음/금속 정도, 실제 밀도(g/cm³), 조성(행성이 될 때 종류 결정)
export const MATS = {
  rock: { layer: 'vesta', tint: [1, 1, 1], ice: 0, metal: .1, gcc: 3.4, comp: { ice: 0, metal: .1, volc: 0, red: .1 } },
  ice: { layer: 'enceladus', tint: [1, 1, 1.02], ice: 1, metal: 0, gcc: 1.6, comp: { ice: 1, metal: 0, volc: 0, red: 0 } },
  carbon: { layer: 'ceres', tint: [.82, .82, .82], ice: .1, metal: 0, gcc: 2.16, comp: { ice: .2, metal: 0, volc: 0, red: 0 } },
  basalt: { layer: 'mercury', tint: [.86, .88, .93], ice: 0, metal: .15, gcc: 3.0, comp: { ice: 0, metal: .2, volc: .4, red: 0 } },
  lava: { layer: 'io', tint: [1, 1, 1], ice: 0, metal: 0, gcc: 3.5, comp: { ice: 0, metal: 0, volc: 1, red: .2 } },
  sand: { layer: 'phobos', tint: [1.06, .96, .86], ice: 0, metal: 0, gcc: 2.7, comp: { ice: 0, metal: .1, volc: 0, red: .6 } },
  iron: { layer: 'deimos', tint: [.95, .96, 1], ice: 0, metal: 1, gcc: 7.8, comp: { ice: 0, metal: 1, volc: 0, red: 0 } },
  comet: { layer: 'callisto', tint: [.78, .8, .84], ice: .6, metal: 0, gcc: .5, comp: { ice: .8, metal: 0, volc: 0, red: 0 } },
};
export const matFromLayer = (layer, tint = [1, 1, 1], ice = 0, metal = 0) => ({ layer, tint, ice, metal, comp: { ice, metal, volc: layer === 'io' ? 1 : 0, red: layer === 'mars' ? .7 : 0 } });

const TPL = {};
function tpl(detail) {
  if (TPL[detail]) return TPL[detail];
  let g = new THREE.IcosahedronGeometry(1, detail); g.deleteAttribute('normal'); g.deleteAttribute('uv'); g = mergeVertices(g);
  const p = g.attributes.position.array, dirs = new Float32Array(p.length);
  for (let i = 0; i < p.length; i += 3) { const l = Math.hypot(p[i], p[i + 1], p[i + 2]); dirs[i] = p[i] / l; dirs[i + 1] = p[i + 1] / l; dirs[i + 2] = p[i + 2] / l; }
  return (TPL[detail] = { dirs, index: g.index, count: dirs.length / 3 });
}
const detailFor = (R) => (R < .3 ? 7 : R < 1 ? 12 : R < 3 ? 18 : 24);

export function makeLobe(c, r, m, o = {}) {
  const e = o.e ? o.e.clone() : new V3(rand(.9, 1.3), rand(.72, .95), rand(.85, 1.12));
  e.divideScalar(Math.cbrt(e.x * e.y * e.z)); // 부피 보존
  const q = o.q ? o.q.clone() : new THREE.Quaternion().setFromEuler(new THREE.Euler(rand(0, 6.3), rand(0, 6.3), rand(0, 6.3)));
  return { c: c.clone(), r, q, e, m, seed: o.seed ?? rand(0, 100) };
}

// ───── 셰이더 ─────
export const BLOB_MAPS = { value: null };
const VS = /* glsl */`
attribute vec3 aTex;attribute vec3 aTint;attribute vec2 aMat;attribute float aLayer;
varying vec3 vT;varying vec3 vP;varying vec3 vWPos;varying vec3 vWNorm;varying vec3 vTint;varying vec2 vM;flat varying float vLayer;
void main(){vT=aTex;vP=position;vTint=aTint;vM=aMat;vLayer=aLayer;
  vec4 wp=modelMatrix*vec4(position,1.);vWPos=wp.xyz;vWNorm=normalize(mat3(modelMatrix)*normal);
  gl_Position=projectionMatrix*viewMatrix*wp;}`;
const FS = /* glsl */`
precision highp sampler2DArray;
uniform sampler2DArray tMaps;
uniform float uHeat,uNow,uTime,uR;uniform vec4 uHot[${MAXH}];uniform float uHotB[${MAXH}];uniform float uHotK[${MAXH}];uniform int uHotN;
uniform vec3 uLightPos,uLightCol,uCamPos,uFlashPos,uFlashCol;
varying vec3 vT;varying vec3 vP;varying vec3 vWPos;varying vec3 vWNorm;varying vec3 vTint;varying vec2 vM;flat varying float vLayer;
${NOISE}
vec3 bumpN(vec3 n,vec3 pos,float h,float k){
  vec3 dpx=dFdx(pos),dpy=dFdy(pos);float dhx=dFdx(h)*k,dhy=dFdy(h)*k;
  vec3 r1=cross(dpy,n),r2=cross(n,dpx);float det=dot(dpx,r1);
  return normalize(abs(det)*n-sign(det)*(dhx*r1+dhy*r2));
}
void main(){
  // 로브 중심에서 본 방향 → 실제 지도(정거원통도법) 좌표
  vec3 d=normalize(vT);
  vec2 uv=vec2(atan(-d.z,d.x)*.1591549+.5,acos(clamp(d.y,-1.,1.))*.3183099);
  vec2 u2=vec2(fract(uv.x+.5),uv.y);
  vec2 dx=dFdx(uv),dy=dFdy(uv),dx2=dFdx(u2),dy2=dFdy(u2);
  if(dot(dx2,dx2)+dot(dy2,dy2)<dot(dx,dx)+dot(dy,dy)){dx=dx2;dy=dy2;}
  vec3 tex=textureGrad(tMaps,vec3(uv,vLayer),dx,dy).rgb;
  float lum=dot(tex,vec3(.3,.5,.2));
  float lod=clamp(1.4-length(fwidth(vT))*6.,0.,1.);
  float fine=snoise(vT*(9./uR))*lod;
  vec3 alb=tex*vTint*(.94+.12*fine);
  float h=lum*1.6+fine*.12;
  float ice=vM.x,metal=vM.y;
  // 열: 전체 + 충돌 지점 핫스팟
  float heat=uHeat;
  for(int i=0;i<${MAXH};i++){
    if(i>=uHotN)break;
    vec4 hs=uHot[i];float age=max(uNow-uHotB[i],0.);
    float dd=distance(vP,hs.xyz)/hs.w+snoise(vP*1.7/hs.w+hs.xyz)*.28;
    heat=max(heat,uHotK[i]*exp(-age/(2.5+hs.w*1.6))*smoothstep(1.,0.,dd));
  }
  float hm=clamp(heat,0.,1.6);
  vec3 emis=vec3(0.);
  if(hm>.01){
    vec3 u=vP*(2.2/uR);
    float flow=fbm(u*.75+vec3(0.,uTime*.12,0.)+fbm(u*.45-vec3(uTime*.05),2)*.9,4)*.5+.5;
    float cell=pow(1.-abs(snoise(u*1.5+flow*.9)),7.)+pow(1.-abs(snoise(u*3.8-flow)),10.)*.5;
    float crust=smoothstep(.2,1.,1.-hm*.85);
    float glowM=mix(1.,clamp(cell*1.7,0.,1.),crust);
    float fl2=flow*flow;
    emis=lavaRamp(clamp(hm*.3+fl2*.6-crust*.3,0.,.8))*min(hm,1.2)*glowM*mix(.22,1.55,fl2);
    alb=mix(alb,vec3(.05,.037,.032)*(.6+.8*flow),smoothstep(.06,.5,hm));
  }
  vec3 gN=normalize(vWNorm);
  vec3 N=lod>0.?bumpN(gN,vWPos,h,.07*uR*lod*(1.-smoothstep(.3,1.,hm))):gN;
  vec3 L=normalize(uLightPos-vWPos),V=normalize(uCamPos-vWPos),H=normalize(L+V);
  float diff=max(dot(N,L),0.)*smoothstep(-.25,.1,dot(gN,L));
  vec3 col=alb*uLightCol*diff+alb*vec3(.022,.026,.036);
  float sp=mix(.03,.85,metal)+ice*.25;float gl=mix(16.,90.,max(metal,ice));
  col+=uLightCol*sp*pow(max(dot(N,H),0.),gl)*diff*(1.-smoothstep(.1,.5,hm))*mix(vec3(1.),alb*1.6,metal);
  col+=ice*vec3(.2,.42,.6)*pow(1.-max(dot(N,V),0.),2.)*.14*uLightCol*(.3+diff);
  col+=vec3(.22,.32,.55)*pow(1.-max(dot(N,V),0.),4.)*.08;
  vec3 fd=uFlashPos-vWPos;col+=alb*uFlashCol*max(dot(gN,normalize(fd))+.25,0.)/(1.+dot(fd,fd)*.004);
  col+=emis*1.15;
  gl_FragColor=vec4(col,1.);
}`;

export function makeBlobMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      tMaps: BLOB_MAPS,
      uLightPos: GU.uLightPos, uLightCol: GU.uLightCol, uCamPos: GU.uCamPos, uFlashPos: GU.uFlashPos, uFlashCol: GU.uFlashCol, uNow: GU.uNow, uTime: GU.uTime,
      uHeat: { value: 0 }, uR: { value: 1 }, uHot: { value: Array.from({ length: MAXH }, () => new THREE.Vector4(0, 0, 0, 1)) },
      uHotB: { value: new Array(MAXH).fill(-1e5) }, uHotK: { value: new Array(MAXH).fill(0) }, uHotN: { value: 0 },
    },
    vertexShader: VS, fragmentShader: FS, extensions: { derivatives: true },
  });
}
export function syncHot(b) {
  const u = b.mat.uniforms;
  b.hot.forEach((h, i) => { u.uHot.value[i].set(h.p.x, h.p.y, h.p.z, h.r); u.uHotB.value[i] = h.birth; u.uHotK.value[i] = h.k; });
  u.uHotN.value = b.hot.length;
}

// ───── 모양 생성 (부드러운 합집합 SDF를 바깥에서 안쪽으로 레이마칭) ─────
const _m4 = new THREE.Matrix4(), _iq = new THREE.Quaternion();
function prep(lobes) {
  return lobes.map(l => {
    _iq.copy(l.q).invert(); const me = _m4.makeRotationFromQuaternion(_iq).elements;
    return {
      cx: l.c.x, cy: l.c.y, cz: l.c.z, r: l.r, k: .42 * l.r,
      ix: 1 / (l.r * l.e.x), iy: 1 / (l.r * l.e.y), iz: 1 / (l.r * l.e.z), emin: l.r * Math.min(l.e.x, l.e.y, l.e.z),
      a: me[0], b: me[4], c: me[8], d: me[1], e: me[5], f: me[9], g: me[2], h: me[6], i: me[10],
      m: l.m, s: l.seed, rmax: l.r * Math.max(l.e.x, l.e.y, l.e.z), layer: LAYER[l.m.layer] ?? 0,
    };
  });
}
let _lx = 0, _ly = 0, _lz = 0;
function toLobe(P, x, y, z) {
  const dx = x - P.cx, dy = y - P.cy, dz = z - P.cz;
  _lx = P.a * dx + P.b * dy + P.c * dz; _ly = P.d * dx + P.e * dy + P.f * dz; _lz = P.g * dx + P.h * dy + P.i * dz;
}
function sdLobe(P, x, y, z) {
  toLobe(P, x, y, z);
  return (Math.hypot(_lx * P.ix, _ly * P.iy, _lz * P.iz) - 1) * P.emin;
}
function field(L, x, y, z) {
  let f = sdLobe(L[0], x, y, z);
  for (let j = 1; j < L.length; j++) {
    const s = sdLobe(L[j], x, y, z), k = L[j].k, hh = Math.max(k - Math.abs(f - s), 0) / k;
    f = Math.min(f, s) - hh * hh * k * .25;
  }
  return f;
}

export function buildBlob(b) {
  const R = b.radius, det = detailFor(R), T = tpl(det);
  if (!b.geo || b.detail !== det) {
    if (b.geo) b.geo.dispose();
    const g = new THREE.BufferGeometry(); g.setIndex(T.index);
    const n = T.count;
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('aTex', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('aTint', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('aMat', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    g.setAttribute('aLayer', new THREE.BufferAttribute(new Float32Array(n), 1));
    b.geo = g; b.detail = det; if (b.mesh) b.mesh.geometry = g;
  }
  const g = b.geo, L = prep(b.lobes), nl = L.length, dirs = T.dirs;
  const pos = g.attributes.position.array, tex = g.attributes.aTex.array, tn = g.attributes.aTint.array, mt = g.attributes.aMat.array, ly = g.attributes.aLayer.array;
  let bound = 0; for (const P of L) bound = Math.max(bound, Math.hypot(P.cx, P.cy, P.cz) + P.rmax);
  bound = bound * 1.05 + .01;
  // 작은 천체일수록 울퉁불퉁 (중력이 약해 둥글어지지 못함), 녹으면 매끈해짐
  const rough = .16 / (1 + R * .5) * (1 - .8 * Math.min(1, b.heat));
  const eps = R * .002 + 1e-5, sd = new Float32Array(nl);
  let maxT = 0;
  for (let v = 0; v < T.count; v++) {
    const dx = dirs[v * 3], dy = dirs[v * 3 + 1], dz = dirs[v * 3 + 2];
    let t;
    if (nl === 1 && L[0].cx === 0 && L[0].cy === 0 && L[0].cz === 0) {
      const P0 = L[0]; toLobe(P0, dx, dy, dz);
      t = 1 / Math.hypot(_lx * P0.ix, _ly * P0.iy, _lz * P0.iz);
    } else {
      t = bound;
      for (let it = 0; it < 36; it++) {
        const f = field(L, dx * t, dy * t, dz * t);
        if (f < eps) break;
        t -= Math.max(f, eps);
        if (t <= 0) { t = L[0].r * .3; break; }
      }
    }
    const x = dx * t, y = dy * t, z = dz * t;
    let jm = 0, smin = Infinity;
    for (let j = 0; j < nl; j++) { sd[j] = sdLobe(L[j], x, y, z); if (sd[j] < smin) { smin = sd[j]; jm = j; } }
    let w = 0, r1 = 0, g1 = 0, b1 = 0, ic = 0, me = 0;
    for (let j = 0; j < nl; j++) {
      const ww = Math.exp(-(sd[j] - smin) / (.18 * L[j].r + 1e-4)), m = L[j].m;
      w += ww; r1 += m.tint[0] * ww; g1 += m.tint[1] * ww; b1 += m.tint[2] * ww; ic += m.ice * ww; me += m.metal * ww;
    }
    const P = L[jm]; toLobe(P, x, y, z);
    const fq = 1.1 / P.r, sx = _lx * fq + P.s, sy = _ly * fq + P.s * 1.3, sz = _lz * fq - P.s * .7;
    const nn = noise.noise(sx, sy, sz) * .6 + noise.noise(sx * 2.7, sy * 2.7, sz * 2.7) * .28 + noise.noise(sx * 6.3, sy * 6.3, sz * 6.3) * .12;
    t += nn * rough * P.r;
    if (t > maxT) maxT = t;
    const v3 = v * 3;
    pos[v3] = dx * t; pos[v3 + 1] = dy * t; pos[v3 + 2] = dz * t;
    tex[v3] = _lx; tex[v3 + 1] = _ly; tex[v3 + 2] = _lz;
    tn[v3] = r1 / w; tn[v3 + 1] = g1 / w; tn[v3 + 2] = b1 / w;
    mt[v * 2] = ic / w; mt[v * 2 + 1] = me / w; ly[v] = P.layer;
  }
  for (const k of ['position', 'aTex', 'aTint', 'aMat', 'aLayer']) g.attributes[k].needsUpdate = true;
  g.computeVertexNormals();
  g.boundingSphere = new THREE.Sphere(new V3(), maxT);
  b.cr = maxT * .97;
  b.shapeAcc = 0;
  if (b.mat) b.mat.uniforms.uR.value = R;
}

// 서서히 둥글게: 뜨거울수록(녹음), 클수록(자체 중력 → 정역학 평형) 빨리
export function relaxBlob(b, dt) {
  const L = b.lobes, Req = b.radius;
  const hm = Math.min(1.2, b.heat), grav = Math.min(1, Math.max(0, (Req - .6) / 1.4));
  const rate = .003 + hm * .42 + grav * .2;
  const round = rate > .05;
  const l0 = L[0];
  if (L.length === 1 && l0.c.lengthSq() < 1e-8 && Math.abs(l0.r - Req) < 1e-4 && (!round || Math.abs(l0.e.x - 1) + Math.abs(l0.e.y - 1) + Math.abs(l0.e.z - 1) < .003)) return;
  const f = Math.exp(-rate * dt);
  for (const l of L) { l.c.multiplyScalar(f); l.r = Req - (Req - l.r) * f; if (round) l.e.lerp(ONE, 1 - f); }
  for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
    const a = L[i], c = L[j];
    if (a.c.distanceTo(c.c) < .12 * Math.min(a.r, c.r)) {
      const va = a.r ** 3, vc = c.r ** 3;
      a.c.multiplyScalar(va).addScaledVector(c.c, vc).divideScalar(va + vc);
      a.r = Math.min(Req, Math.max(a.r, c.r)); if (vc > va) { a.m = c.m; a.q = c.q; }
      L.splice(j, 1); j--;
    }
  }
  if (L.length === 1 && L[0].c.lengthSq() < 1e-6 * Req * Req) L[0].c.set(0, 0, 0);
  b.shapeAcc += rate * dt * (round ? 1 : 3);
}

// 로브를 월드 구로 (충돌 판정용)
function worldSpheres(b, out) {
  out.length = 0;
  if (b.kind !== 'blob') { out.push([b.pos.x, b.pos.y, b.pos.z, b.cr]); return out; }
  for (const l of b.lobes) {
    const v = l.c.clone().applyQuaternion(b.q).add(b.pos);
    out.push([v.x, v.y, v.z, l.r * Math.max(l.e.x, l.e.y, l.e.z) * .97]);
  }
  return out;
}
const _sa = [], _sb = [];
export const CONTACT = { ok: false, p: new V3(), n: new V3(), a: null };
export function blobNarrow(a, b) {
  const A = worldSpheres(a, _sa), B = worldSpheres(b, _sb);
  let best = -Infinity;
  for (const s of A) for (const t of B) {
    const dx = t[0] - s[0], dy = t[1] - s[1], dz = t[2] - s[2], d = Math.hypot(dx, dy, dz) || 1e-6;
    const pen = s[3] + t[3] - d;
    if (pen > best) { best = pen; const k = s[3] / (s[3] + t[3]); CONTACT.p.set(s[0] + dx * k, s[1] + dy * k, s[2] + dz * k); CONTACT.n.set(dx / d, dy / d, dz / d); }
  }
  CONTACT.ok = best > 0; CONTACT.a = a;
  return CONTACT.ok;
}

// 두 천체 모양 합치기 → A가 결과를 가짐 (com: 새 무게중심)
export function mergeShape(A, B, com, contact, hotR, hotK, now, matOf) {
  const lobes = [], hot = [];
  for (const X of [A, B]) {
    if (X.kind === 'blob') {
      for (const l of X.lobes) lobes.push({ c: l.c.clone().applyQuaternion(X.q).add(X.pos).sub(com), r: l.r, q: X.q.clone().multiply(l.q), e: l.e.clone(), m: l.m, seed: l.seed });
      for (const h of X.hot) hot.push({ p: h.p.clone().applyQuaternion(X.q).add(X.pos).sub(com), r: h.r, k: h.k, birth: h.birth });
    } else {
      lobes.push(makeLobe(X.pos.clone().sub(com), X.radius, matOf(X), { e: ONE }));
    }
  }
  let rmax = 0; for (const l of lobes) rmax = Math.max(rmax, l.r);
  for (let i = lobes.length - 1; i >= 0 && lobes.length > 1; i--) {
    const l = lobes[i]; if (l.r >= rmax * .2) continue;
    let bj = -1, bd = Infinity;
    lobes.forEach((o, j) => { if (j !== i && o.r >= rmax * .2) { const d = o.c.distanceTo(l.c); if (d < bd) { bd = d; bj = j; } } });
    if (bj < 0) continue;
    lobes[bj].r = Math.cbrt(lobes[bj].r ** 3 + l.r ** 3); lobes.splice(i, 1);
  }
  while (lobes.length > MAXL) {
    let bi = 0, bj = 1, bs = Infinity;
    for (let i = 0; i < lobes.length; i++) for (let j = i + 1; j < lobes.length; j++) {
      const s = lobes[i].c.distanceTo(lobes[j].c) / (lobes[i].r + lobes[j].r); if (s < bs) { bs = s; bi = i; bj = j; }
    }
    const a = lobes[bi], c = lobes[bj], va = a.r ** 3, vc = c.r ** 3;
    a.c.multiplyScalar(va).addScaledVector(c.c, vc).divideScalar(va + vc); a.r = Math.cbrt(va + vc);
    if (vc > va) { a.m = c.m; a.q = c.q; }
    lobes.splice(bj, 1);
  }
  if (hotK > .02) hot.push({ p: contact.clone().sub(com), r: hotR, k: hotK, birth: now });
  hot.sort((x, y) => (y.k * Math.exp(-(now - y.birth) * .1)) - (x.k * Math.exp(-(now - x.birth) * .1)));
  A.lobes = lobes; A.hot = hot.slice(0, MAXH); A.q.identity();
}
