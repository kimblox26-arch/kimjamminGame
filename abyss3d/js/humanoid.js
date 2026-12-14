// 상자 관절로 만든 인간형 몬스터 모델과 절차적 애니메이션
import * as THREE from 'three';
import { skin, cloth, face } from './textures.js';
import { mergeGeometries } from '../../vendor/three/addons/utils/BufferGeometryUtils.js';

const geoCache = new Map();
function box(w, h, d, oy = 0) {
  const k = `${w},${h},${d},${oy}`;
  if (!geoCache.has(k)) { const g = new THREE.BoxGeometry(w, h, d); g.translate(0, oy, 0); geoCache.set(k, g); }
  return geoCache.get(k);
}
// 팔 + 손바닥 + 손가락 4개 + 엄지를 한 덩어리로 (그리기 호출을 늘리지 않는다)
function armGeo(long, claw, sx) {
  const k = `arm${long},${claw},${sx}`;
  if (geoCache.has(k)) return geoCache.get(k);
  const parts = [];
  const add = (w, h, d, x, y, z, rx = 0, rz = 0) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(0, -h / 2, 0); g.rotateX(rx); g.rotateZ(rz); g.translate(x, y, z); parts.push(g); };
  const L = 0.66 * long, fl = claw ? 0.15 : 0.09;
  add(0.13, L, 0.13, 0, 0, 0);                      // 팔
  add(0.11, 0.09, 0.07, 0, -L, 0.005);              // 손바닥
  for (let i = 0; i < 4; i++) {                     // 손가락 (마디 두 개, 안쪽으로 굽음)
    const x = (-0.039 + i * 0.026) * sx, len = fl * (i === 0 || i === 3 ? 0.82 : 1);
    add(0.02, len * 0.55, 0.024, x, -L - 0.085, 0.018, -0.25);
    add(0.018, len * 0.5, 0.02, x, -L - 0.08 - len * 0.5, 0.032, -0.75);
  }
  add(0.022, 0.07, 0.024, -0.062 * sx, -L - 0.03, 0.03, -0.6, -0.5 * sx);  // 엄지
  const m = mergeGeometries(parts);
  parts.forEach(g => g.dispose());
  geoCache.set(k, m);
  return m;
}
const matCache = new Map();
function mats(def) {
  if (matCache.has(def.id)) return matCache.get(def.id);
  const sk = new THREE.MeshLambertMaterial({ map: skin(def.skin, 0.8, 16) });
  const cl = new THREE.MeshLambertMaterial({ map: cloth(def.cloth, 16) });
  const fc = new THREE.MeshLambertMaterial({ map: face(def.skin, def.mouth || 0) });
  const eye = new THREE.MeshBasicMaterial({ color: def.eye, fog: false });
  const m = { sk, cl, head: [sk, sk, sk, sk, fc, sk], eye };
  matCache.set(def.id, m);
  return m;
}

export function buildHumanoid(def, shadows = false) {
  const m = mats(def);
  const root = new THREE.Group();
  const hips = new THREE.Group(); hips.position.y = 0.9; root.add(hips);
  const torso = new THREE.Group(); hips.add(torso);
  const body = new THREE.Mesh(box(0.48 * (def.wide || 1), 0.62, 0.27 * (def.wide || 1), 0.31), m.cl); torso.add(body);
  const neck = new THREE.Group(); neck.position.y = 0.62; torso.add(neck);
  const head = new THREE.Mesh(box(0.26, 0.28, 0.26, 0.16), m.head); neck.add(head);
  for (const sx of [-1, 1]) {
    const e = new THREE.Mesh(box(0.055, 0.03, 0.01), m.eye); e.position.set(0.06 * sx, 0.19, 0.133); neck.add(e);
  }
  // 왕관 (직업 '왕' 들)
  if (def.crown) {
    const cm = m.crown || (m.crown = new THREE.MeshLambertMaterial({ color: def.crown, emissive: def.crown, emissiveIntensity: 0.25 }));
    const band = new THREE.Mesh(box(0.3, 0.06, 0.3, 0.33), cm); neck.add(band);
    for (const [px, pz] of [[-0.12, 0.12], [0, 0.13], [0.12, 0.12], [-0.12, -0.12], [0.12, -0.12]]) { const t = new THREE.Mesh(box(0.05, 0.08, 0.05, 0.4), cm); t.position.set(px, 0, pz); neck.add(t); }
  }
  const arm = sx => {
    const g = new THREE.Group(); g.position.set(0.31 * sx * (def.wide || 1), 0.57, 0); torso.add(g);
    const a = new THREE.Mesh(armGeo(def.longArms || 1, !def.id.startsWith('cls_') && def.id !== 'body', sx), m.sk); g.add(a);
    return g;
  };
  const leg = sx => {
    const g = new THREE.Group(); g.position.set(0.13 * sx, 0, 0); hips.add(g);
    const l = new THREE.Mesh(box(0.17, 0.9, 0.18, -0.45), m.cl); g.add(l);
    return g;
  };
  const h = { root, hips, torso, neck, armL: arm(-1), armR: arm(1), legL: leg(-1), legR: leg(1), scale: def.scale };
  root.scale.setScalar(def.scale);
  root.traverse(o => { if (o.isMesh) { o.castShadow = shadows; o.receiveShadow = false; } });
  return h;
}

// st: { mode: 'zombie'|'run'|'crawl', walk(위상), move(0~1), atk(0~1 공격 진행, -1=없음), flinch, t, dead(0~1) }
export function pose(h, st) {
  const w = st.walk, mv = st.move, t = st.t;
  const sw = Math.sin(w), cw = Math.cos(w);
  if (st.mode === 'crawl') {
    h.hips.position.y = 0.32;
    h.torso.rotation.x = 1.35;
    h.neck.rotation.x = -1.2 + Math.sin(t * 3) * 0.1;
    h.legL.rotation.x = 1.45 + sw * 0.15 * mv; h.legR.rotation.x = 1.45 - sw * 0.15 * mv;
    h.armL.rotation.x = -1.5 + sw * 0.7 * mv; h.armR.rotation.x = -1.5 - sw * 0.7 * mv;
    h.armL.rotation.z = 0; h.armR.rotation.z = 0;
  } else {
    h.hips.position.y = 0.9 + Math.abs(cw) * 0.04 * mv;
    const lean = st.mode === 'run' ? 0.35 * mv : 0.12;
    h.torso.rotation.x = lean + (st.flinch || 0) * -0.6;
    h.torso.rotation.z = st.mode === 'zombie' ? Math.sin(t * 0.8) * 0.08 : 0;
    h.neck.rotation.x = st.mode === 'zombie' ? 0.25 : -0.2 * mv;
    h.neck.rotation.z = Math.sin(t * 0.6 + 1) * 0.15;
    const stride = st.mode === 'run' ? 0.9 : 0.5;
    h.legL.rotation.x = sw * stride * mv; h.legR.rotation.x = -sw * stride * mv;
    if (st.mode === 'zombie') {
      h.armL.rotation.x = -1.35 + sw * 0.15 + Math.sin(t * 1.3) * 0.08; h.armR.rotation.x = -1.45 - sw * 0.15 + Math.sin(t * 1.1) * 0.08;
      h.armL.rotation.z = 0.1; h.armR.rotation.z = -0.1;
    } else {
      h.armL.rotation.x = -sw * 1.0 * mv - 0.2; h.armR.rotation.x = sw * 1.0 * mv - 0.2;
      h.armL.rotation.z = 0.15; h.armR.rotation.z = -0.15;
    }
  }
  if (st.atk >= 0) {
    // 팔을 높이 들었다가 내려찍기
    const a = st.atk, up = a < 0.6 ? a / 0.6 : 1 - (a - 0.6) / 0.4;
    const x = -1.2 - up * 1.6 + (a > 0.6 ? (a - 0.6) * 4 : 0);
    if (st.mode !== 'crawl') { h.armL.rotation.x = x; h.armR.rotation.x = x - 0.2; h.torso.rotation.x += (a > 0.6 ? 0.4 : -0.15); }
    else { h.armL.rotation.x = -2.2 + up; h.armR.rotation.x = -2.2 + up; }
  }
  if (st.dead > 0) {
    const d = Math.min(1, st.dead);
    h.root.rotation.x = -d * (Math.PI / 2) * (st.fallDir || 1);
    h.root.position.y = 0.12 * d * h.scale;
    h.armL.rotation.x = -2.8 * d; h.armR.rotation.x = -2.6 * d; h.armL.rotation.z = 0.6 * d; h.armR.rotation.z = -0.5 * d;
    h.legL.rotation.x = 0.2 * d; h.legR.rotation.x = -0.1 * d;
    h.neck.rotation.z = 0.6 * d;
  }
}
