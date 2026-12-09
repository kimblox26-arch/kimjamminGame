// 똥 3D 모델 생성 · 재질 · 확률 · 썸네일
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { POOP_TYPES, TYPE_ORDER, ZONES } from './config.js';
import { rng, blotchNoise, makeEnvironment } from './textures.js';

const geoCache = new Map();

// 소프트아이스크림처럼 감긴 똥 (높이 1로 정규화)
export function poopGeometry(seed = 1) {
  const key = seed % 24;
  if (geoCache.has(key)) return geoCache.get(key);
  const R = rng(key * 7919 + 13);
  const turns = 2.3 + R() * 0.7, R0 = 0.4 + R() * 0.07, tube0 = 0.2 + R() * 0.03, H = 0.62 + R() * 0.1;
  const segs = 220, rad = 22, ph = R() * 6.28;
  const bump = [R() * 6, R() * 6, R() * 6];
  const C = [], T = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, a = ph + t * turns * Math.PI * 2;
    let r = R0 * Math.pow(1 - t, 0.85) + 0.015;
    let y = tube0 * 0.75 + t * H;
    if (t > 0.86) { const k = (t - 0.86) / 0.14; y += k * k * 0.16; r *= 1 - k * 0.6; } // 끝이 살짝 위로 말림
    C.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r));
  }
  for (let i = 0; i <= segs; i++) T.push(C[Math.min(i + 1, segs)].clone().sub(C[Math.max(i - 1, 0)]).normalize());
  const pos = [], nor = [], uv = [], col = [], idx = [];
  const color = new THREE.Color();
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, c = C[i], tg = T[i];
    const out = new THREE.Vector3(c.x, 0, c.z).normalize();
    if (out.lengthSq() < 0.5) out.set(1, 0, 0);
    const N = out.clone().sub(tg.clone().multiplyScalar(out.dot(tg))).normalize();
    const B = new THREE.Vector3().crossVectors(tg, N);
    let tr = tube0 * (1 - 0.55 * t);
    tr *= 1 + 0.07 * Math.sin(t * 57 + bump[0]) + 0.04 * Math.sin(t * 131 + bump[1]);
    if (t > 0.8) tr *= Math.sqrt(Math.max(0, 1 - (t - 0.8) / 0.2)) * 0.85 + 0.15 * (1 - (t - 0.8) / 0.2);
    color.setHSL((t * 1.1 + 0.02) % 1, 0.9, 0.55);
    for (let j = 0; j <= rad; j++) {
      const ang = (j / rad) * Math.PI * 2;
      const d = N.clone().multiplyScalar(Math.cos(ang)).add(B.clone().multiplyScalar(Math.sin(ang)));
      const wob = 1 + 0.05 * Math.sin(ang * 3 + t * 40 + bump[2]);
      const p = c.clone().addScaledVector(d, tr * wob);
      if (p.y < 0.02) p.y = 0.02 + (p.y - 0.02) * 0.15; // 바닥은 납작하게
      pos.push(p.x, p.y, p.z); nor.push(d.x, d.y, d.z); uv.push(t * 6, j / rad);
      col.push(color.r, color.g, color.b);
    }
  }
  for (let i = 0; i < segs; i++) for (let j = 0; j < rad; j++) {
    const a = i * (rad + 1) + j, b = a + rad + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g1 = new THREE.BufferGeometry();
  g1.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g1.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g1.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g1.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g1.setIndex(idx);
  // 가운데 채우는 덩어리
  const g2 = new THREE.SphereGeometry(R0 * 0.95, 24, 14);
  g2.scale(1, 0.55, 1); g2.translate(0, tube0 * 0.9, 0);
  const c2 = []; for (let i = 0; i < g2.attributes.position.count; i++) { color.setHSL(0.02, 0.9, 0.55); c2.push(color.r, color.g, color.b); }
  g2.setAttribute('color', new THREE.Float32BufferAttribute(c2, 3));
  const g = mergeGeometries([g1, g2]);
  g.computeBoundingBox();
  const bb = g.boundingBox, s = 1 / (bb.max.y - bb.min.y);
  g.translate(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2);
  g.scale(s, s, s);
  g.computeBoundingSphere();
  geoCache.set(key, g);
  return g;
}

let bumpTex = null;
const matCache = {};
export function poopMaterial(type) {
  if (matCache[type]) return matCache[type];
  bumpTex ??= blotchNoise(4);
  let m;
  switch (type) {
    case 'silver':
      m = new THREE.MeshPhysicalMaterial({ color: 0xdde3ea, metalness: 1, roughness: 0.2, clearcoat: 0.6, bumpMap: bumpTex, bumpScale: 0.4 }); break;
    case 'gold':
      m = new THREE.MeshPhysicalMaterial({ color: 0xf0a818, metalness: 1, roughness: 0.22, clearcoat: 0.4, emissive: 0x2a1600, bumpMap: bumpTex, bumpScale: 0.35 }); break;
    case 'blood':
      m = new THREE.MeshPhysicalMaterial({ color: 0x6e0606, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.15, emissive: 0x2a0000, sheen: 0.6, sheenColor: 0xff3030, bumpMap: bumpTex, bumpScale: 0.8 }); break;
    case 'rainbow':
      m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.3, metalness: 0, clearcoat: 0.5, clearcoatRoughness: 0.2, bumpMap: bumpTex, bumpScale: 0.3 });
      m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vColor.rgb * 0.35;'); };
      break;
    default:
      m = new THREE.MeshPhysicalMaterial({ color: 0x4b2a10, roughness: 0.5, clearcoat: 0.55, clearcoatRoughness: 0.4, sheen: 0.3, sheenColor: 0x7a4a20, bumpMap: bumpTex, bumpScale: 1.2 });
  }
  matCache[type] = m;
  return m;
}

export function makePoopMesh(type, seed) {
  const m = new THREE.Mesh(poopGeometry(seed), poopMaterial(type));
  m.castShadow = true; m.receiveShadow = true;
  return m;
}

// 화면에 보이는 크기 (변기 안에 들어가도록 제한)
export const visualScale = size => 0.075 + Math.min(1, (size - 0.03) / 0.37) * 0.11;

// 타이밍 위치 → 똥 결과
export function zoneOf(p) {
  const a = Math.abs(p);
  return ZONES.find(z => a <= z.max) || ZONES[ZONES.length - 1];
}
export function rollPoop(p, luckPct, id) {
  const a = Math.abs(p), zi = ZONES.findIndex(z => a <= z.max), zone = ZONES[zi];
  const inner = zi ? ZONES[zi - 1].max : 0;
  const close = 1 - (a - inner) / (zone.max - inner); // 구간 안에서 가운데에 가까울수록 1
  let total = 0; for (const t of TYPE_ORDER) total += zone.weights[t];
  let r = Math.random() * total, type = 'normal';
  for (const t of TYPE_ORDER) { r -= zone.weights[t]; if (r <= 0) { type = t; break; } }
  let ti = TYPE_ORDER.indexOf(type);
  if (Math.random() < luckPct / 100 && ti < TYPE_ORDER.length - 1) ti++; // 행운: 한 단계 업
  type = TYPE_ORDER[ti];
  const size = +(zone.size[0] + (zone.size[1] - zone.size[0]) * Math.max(0, Math.min(1, close)) * (0.85 + Math.random() * 0.15)).toFixed(3);
  const weight = +(0.6 * Math.pow(size / 0.2, 2) * POOP_TYPES[type].density * (0.9 + Math.random() * 0.2)).toFixed(3);
  return { id, type, size, weight, seed: (Math.random() * 1e6) | 0, zone: zone.id };
}
export const poopValue = p => Math.max(1, Math.round(8 + p.weight * 40)) * POOP_TYPES[p.type].mult;

// UI용 썸네일 (별도의 작은 렌더러)
let T = null;
const thumbCache = new Map();
export function poopThumb(type, seed) {
  const key = type + ':' + (seed % 24);
  if (thumbCache.has(key)) return thumbCache.get(key);
  if (!T) {
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 192;
    const r = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 0.95; r.outputColorSpace = THREE.SRGBColorSpace;
    const scene = new THREE.Scene(); scene.environment = makeEnvironment(r);
    const key1 = new THREE.DirectionalLight(0xfff2e0, 2.6); key1.position.set(1.5, 2.5, 2); scene.add(key1);
    const rim = new THREE.DirectionalLight(0xbfd8ff, 2); rim.position.set(-2, 1.5, -2); scene.add(rim);
    const cam = new THREE.PerspectiveCamera(32, 1, 0.1, 20); cam.position.set(0, 1.05, 2.35); cam.lookAt(0, 0.44, 0);
    T = { r, scene, cam, canvas };
  }
  const mesh = makePoopMesh(type, seed); mesh.rotation.y = 0.6;
  T.scene.add(mesh); T.r.render(T.scene, T.cam); T.scene.remove(mesh);
  const url = T.canvas.toDataURL('image/png');
  thumbCache.set(key, url);
  return url;
}
