// 무기: 검·권총·산탄총·AK-47·저격소총·미니건. 1인칭 뷰모델, 히트스캔, 반동, 장전
import * as THREE from 'three';
import { TILE, OPAQUE, lineClear } from '../../abyss/js/world.js';
import { U, WALL_H } from './level.js';
import { play, spin } from './sound.js';
import { particles, addDecal, tracer, muzzleSprite, casing, puff, burst } from './fx.js';
import { hitEnemy, targets, noise } from './enemies.js';
import { wood, cloth, toTex } from './textures.js';

export const WEAPONS = [
  { id: 'sword', slot: 1, name: '검', desc: '조용하다. 휘둘러도 놈들이 깨어나지 않는다.', melee: true, dmg: 55, rate: 0.48, range: 2.6 },
  { id: 'pistol', slot: 2, name: '권총', desc: '믿을 만한 9mm 반자동.', dmg: 28, rate: 0.13, mag: 12, ammo: '9mm', reload: 1.3, spread: 0.012, recoil: 0.03, kick: 0.07, snd: 'pistol', noise: 22 },
  { id: 'shotgun', slot: 3, name: '산탄총', desc: '가까이 오면 끝이다. 한 발씩 장전.', dmg: 13, pellets: 9, rate: 0.85, mag: 6, ammo: 'shell', shell: 0.45, spread: 0.075, recoil: 0.09, kick: 0.16, snd: 'shotgun', noise: 30, pump: true },
  { id: 'ak', slot: 3, name: 'AK-47', desc: '연사. 7.62mm 탄을 먹는다.', dmg: 30, rate: 0.1, mag: 30, ammo: '762', reload: 2.3, spread: 0.022, recoil: 0.022, kick: 0.05, auto: true, snd: 'ak', noise: 30 },
  { id: 'sniper', slot: 3, name: '저격소총', desc: '우클릭 조준경. 여러 놈을 꿰뚫는다.', dmg: 170, rate: 1.2, mag: 5, ammo: '762', reload: 2.8, spread: 0.0008, hip: 0.05, recoil: 0.1, kick: 0.2, pierce: 4, zoom: 4.5, snd: 'sniper', noise: 40 },
  { id: 'axe', slot: 1, name: '소방 도끼', desc: '무겁고 느리지만 한 번에 쪼갠다.', melee: true, dmg: 100, rate: 0.85, range: 2.4, swingT: 0.5 },
  { id: 'revolver', slot: 2, name: '리볼버', desc: '.357 매그넘. 한 발 한 발이 무겁다.', dmg: 72, rate: 0.42, mag: 6, ammo: '357', reload: 2.2, spread: 0.008, recoil: 0.075, kick: 0.15, pierce: 2, snd: 'revolver', noise: 28, flash: 0.42 },
  { id: 'smg', slot: 2, name: '기관단총', desc: '9mm를 빠르게 뿌린다.', dmg: 17, rate: 0.065, mag: 32, ammo: '9mm', reload: 1.7, spread: 0.03, recoil: 0.012, kick: 0.035, auto: true, snd: 'smg', noise: 24, flash: 0.28 },
  { id: 'crossbow', slot: 3, name: '석궁', desc: '소리가 거의 없다. 화살이 여러 놈을 꿰뚫는다.', dmg: 150, rate: 0.3, mag: 1, ammo: 'bolt', reload: 1.6, spread: 0.002, hip: 0.012, recoil: 0.02, kick: 0.05, pierce: 3, snd: 'xbow', noise: 3, flash: 0, tracer: 0xb09060 },
  { id: 'launcher', slot: 3, name: '유탄발사기', desc: '40mm 유탄. 가까이서 쏘면 나도 다친다.', dmg: 170, rate: 0.9, mag: 1, ammo: '40mm', reload: 1.8, spread: 0.004, recoil: 0.09, kick: 0.2, snd: 'launcher', noise: 25, nade: true, flash: 0.45 },
  { id: 'flamer', slot: 3, name: '화염방사기', desc: '가까운 놈들을 모두 태운다. 연료를 많이 먹는다.', dmg: 5, rate: 0.05, ammo: 'gas', belt: true, spinUp: 0.05, range: 7, recoil: 0.002, kick: 0.004, auto: true, snd: 'flame', noise: 22, slow: 0.8, flame: true, flash: 0 },
  { id: 'minigun', slot: 3, name: '미니건', desc: '돌아가기까지 시간이 걸린다. 무겁다.', dmg: 17, rate: 0.045, ammo: 'belt', belt: true, spread: 0.04, recoil: 0.006, kick: 0.012, auto: true, spinUp: 0.7, snd: 'minigun', noise: 35, slow: 0.55 },
];
export const WEAPON = Object.fromEntries(WEAPONS.map(w => [w.id, w]));
export const AMMO = { '9mm': { name: '9mm' }, shell: { name: '산탄' }, '762': { name: '7.62mm' }, belt: { name: '탄띠' }, '357': { name: '.357' }, bolt: { name: '화살' }, '40mm': { name: '유탄' }, gas: { name: '연료' } };
export const SLOT_NAME = { 1: '근접', 2: '보조', 3: '주무기' };

// ───────── 벽·바닥·천장 광선 판정 (DDA, 타일 = 2m) ─────────
export function castWall(L, ox, oy, oz, dx, dy, dz, maxD = 90) {
  let best = { t: maxD, n: null, s: 0 };
  if (dy < -1e-6) { const t = -oy / dy; if (t < best.t) best = { t, n: 'y', s: 1 }; }
  else if (dy > 1e-6) { const t = (WALL_H - oy) / dy; if (t < best.t) best = { t, n: 'y', s: -1 }; }
  let tx = Math.floor(ox / 2), tz = Math.floor(oz / 2);
  const sx = dx > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1;
  const tdx = dx ? Math.abs(2 / dx) : Infinity, tdz = dz ? Math.abs(2 / dz) : Infinity;
  let mx = dx ? (dx > 0 ? (tx + 1) * 2 - ox : ox - tx * 2) / Math.abs(dx) : Infinity;
  let mz = dz ? (dz > 0 ? (tz + 1) * 2 - oz : oz - tz * 2) / Math.abs(dz) : Infinity;
  for (let i = 0; i < 80; i++) {
    let t, n;
    if (mx < mz) { tx += sx; t = mx; mx += tdx; n = 'x'; } else { tz += sz; t = mz; mz += tdz; n = 'z'; }
    if (t >= best.t) break;
    const tile = L.get(tx, tz);
    if (tile === TILE.PILLAR) {
      // 기둥은 1.5m 상자
      const b = slab(ox, oz, dx, dz, tx * 2 + 0.25, tz * 2 + 0.25, tx * 2 + 1.75, tz * 2 + 1.75);
      if (b && b.t < best.t) { best = b; break; }
      continue;
    }
    if (OPAQUE[tile]) { best = { t, n, s: n === 'x' ? -sx : -sz }; break; }
  }
  best.x = ox + dx * best.t; best.y = oy + dy * best.t; best.z = oz + dz * best.t;
  return best;
}
function slab(ox, oz, dx, dz, x0, z0, x1, z1) {
  let tmin = 0, tmax = 1e9, n = 'x', s = 1;
  for (const [o, d, a, b, ax] of [[ox, dx, x0, x1, 'x'], [oz, dz, z0, z1, 'z']]) {
    if (Math.abs(d) < 1e-9) { if (o < a || o > b) return null; continue; }
    let t1 = (a - o) / d, t2 = (b - o) / d, sg = -1;
    if (t1 > t2) { [t1, t2] = [t2, t1]; sg = 1; }
    if (t1 > tmin) { tmin = t1; n = ax; s = sg; }
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }
  return { t: tmin, n, s };
}
function rayCyl(ox, oy, oz, dx, dy, dz, c) {
  const fx = ox - c.x, fz = oz - c.z, a = dx * dx + dz * dz;
  if (a < 1e-9) return null;
  const b = 2 * (fx * dx + fz * dz), cc = fx * fx + fz * fz - c.r * c.r, disc = b * b - 4 * a * cc;
  if (disc < 0) return null;
  const q = Math.sqrt(disc), t1 = (-b - q) / (2 * a), t2 = (-b + q) / (2 * a);
  if (t2 < 0) return null;
  const ts = Math.max(0, t1), y1 = oy + dy * ts, y2 = oy + dy * t2;
  if (y1 >= 0 && y1 <= c.h) return { t: ts, y: y1 };
  if (y1 > c.h && y2 <= c.h) return { t: (c.h - oy) / dy, y: c.h };
  return null;
}

// ───────── 뷰모델 ─────────
const MAT = {};
function mats() {
  if (MAT.metal) return MAT;
  MAT.metal = new THREE.MeshPhongMaterial({ color: 0x4c4c54, shininess: 70, specular: 0x666666 });
  MAT.steel = new THREE.MeshPhongMaterial({ color: 0x6a6a72, shininess: 90, specular: 0x888888 });
  MAT.blade = new THREE.MeshPhongMaterial({ color: 0xb8bcc4, shininess: 120, specular: 0xffffff });
  MAT.black = new THREE.MeshPhongMaterial({ color: 0x2a2a2a, shininess: 30 });
  MAT.wood = new THREE.MeshLambertMaterial({ map: toTex(wood(32), false) });
  MAT.skin = new THREE.MeshLambertMaterial({ color: 0xb08a72 });
  MAT.nail = new THREE.MeshLambertMaterial({ color: 0xd8c0b0 });
  MAT.red = new THREE.MeshLambertMaterial({ color: 0xa02018 });
  MAT.olive = new THREE.MeshPhongMaterial({ color: 0x4a5a32, shininess: 40 });
  MAT.glove = new THREE.MeshLambertMaterial({ color: 0x3a3630 });
  MAT.sleeve = new THREE.MeshLambertMaterial({ map: cloth('#3a4232') });
  MAT.brass = new THREE.MeshPhongMaterial({ color: 0x9a7a30, shininess: 80 });
  MAT.lens = new THREE.MeshBasicMaterial({ color: 0x1a3040 });
  return MAT;
}
function part(g, w, h, d, m, x, y, z, rx = 0, ry = 0, rz = 0) {
  const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  o.position.set(x, y, z); o.rotation.set(rx, ry, rz); g.add(o); return o;
}
function cyl(g, r, len, m, x, y, z, seg = 8) {
  const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg), m);
  o.rotation.x = Math.PI / 2; o.position.set(x, y, z); g.add(o); return o;
}
// 손: 손가락 없는 장갑 + 맨손가락 4개 + 엄지. grip 'v' = 세로 손잡이를 쥠, 'h' = 가로 총열을 받침
function hand(g, x, y, z, ry, grip = 'v', side = 1) {
  const h = new THREE.Group(); h.position.set(x, y, z); h.rotation.y = ry; h.scale.setScalar(1.4); h.userData.arm = true; g.add(h);
  part(h, 0.055, 0.055, 0.07, MAT.glove, 0, 0, 0);
  if (grip === 'v') {
    for (let i = 0; i < 4; i++) {
      const yy = 0.02 - i * 0.0145, ix = i === 0 ? 0.004 : 0;
      part(h, 0.04, 0.011, 0.012, MAT.skin, -0.008 * side + ix, yy, -0.041);
      part(h, 0.012, 0.0105, 0.022, MAT.skin, -0.03 * side + ix, yy, -0.031, 0, 0.25 * side);
      part(h, 0.0085, 0.0085, 0.008, MAT.nail, -0.034 * side + ix, yy, -0.021);
    }
    part(h, 0.013, 0.013, 0.045, MAT.skin, 0.03 * side, 0.026, -0.03, 0.2, -0.35 * side);
  } else {
    for (let i = 0; i < 4; i++) {
      const zz = -0.03 + i * 0.016;
      part(h, 0.012, 0.012, 0.012, MAT.skin, -0.034 * side, 0.006, zz);
      part(h, 0.011, 0.034, 0.012, MAT.skin, -0.036 * side, 0.028, zz, 0, 0, 0.2 * side);
      part(h, 0.008, 0.009, 0.009, MAT.nail, -0.032 * side, 0.047, zz);
    }
    part(h, 0.012, 0.04, 0.013, MAT.skin, 0.032 * side, 0.026, -0.012, 0, 0, -0.25 * side);
  }
  return h;
}
function arm(g, x, y, z, ry, len = 0.34, glove = true, grip = 'v') {
  hand(g, x, y, z, ry, grip, grip === 'h' || ry > -0.2 ? 1 : -1);
  const s = part(g, 0.075, 0.075, len, MAT.sleeve, 0, 0, 0);
  s.userData.arm = true;
  s.position.set(x + Math.sin(ry) * len * 0.5, y - 0.04, z + Math.cos(ry) * len * 0.5);
  s.rotation.set(-0.25, ry, 0);
}
const NADE_G = new THREE.BoxGeometry(0.07, 0.07, 0.1), ARROW_G = new THREE.BoxGeometry(0.012, 0.012, 0.36);
function buildModels() {
  mats();
  const M = {};
  const mk = (id, hip, ads, muzzle) => { const g = new THREE.Group(); M[id] = { g, hip: new THREE.Vector3(...hip), ads: new THREE.Vector3(...ads), muzzle: new THREE.Object3D() }; M[id].muzzle.position.set(...muzzle); g.add(M[id].muzzle); g.visible = false; return M[id]; };
  // 검
  let m = mk('sword', [0.24, -0.27, -0.42], [0.24, -0.27, -0.42], [0, 0.5, 0]);
  const blade = new THREE.Group(); m.g.add(blade); m.blade = blade;
  part(blade, 0.03, 0.14, 0.03, MAT.black, 0, -0.06, 0);
  part(blade, 0.04, 0.03, 0.04, MAT.steel, 0, -0.14, 0);
  part(blade, 0.15, 0.022, 0.035, MAT.steel, 0, 0.02, 0);
  part(blade, 0.012, 0.66, 0.05, MAT.blade, 0, 0.36, 0);
  part(blade, 0.01, 0.07, 0.03, MAT.blade, 0, 0.72, -0.008, 0.5);
  hand(blade, 0, -0.06, 0.004, 0, 'v', 1);
  const sl = part(blade, 0.08, 0.08, 0.3, MAT.sleeve, 0.03, -0.12, 0.17); sl.rotation.x = -0.7; sl.userData.arm = true;
  blade.rotation.set(-0.55, 0, -0.35);
  m.tip = new THREE.Object3D(); m.tip.position.set(0, 0.74, 0); blade.add(m.tip);
  m.base = new THREE.Object3D(); m.base.position.set(0, 0.12, 0); blade.add(m.base);
  // 권총
  m = mk('pistol', [0.15, -0.15, -0.4], [0, -0.052, -0.3], [0, 0.005, -0.13]);
  m.slide = part(m.g, 0.034, 0.034, 0.2, MAT.metal, 0, 0, 0);
  part(m.g, 0.03, 0.025, 0.17, MAT.black, 0, -0.026, 0.005);
  part(m.g, 0.03, 0.11, 0.045, MAT.black, 0, -0.08, 0.06, 0.25);
  part(m.g, 0.006, 0.012, 0.006, MAT.steel, 0, 0.022, -0.09);
  arm(m.g, 0, -0.09, 0.07, 0.25);
  arm(m.g, -0.03, -0.085, 0.05, -0.5);
  // 산탄총
  m = mk('shotgun', [0.15, -0.17, -0.4], [0, -0.07, -0.26], [0, 0.012, -0.62]);
  part(m.g, 0.05, 0.065, 0.22, MAT.metal, 0, 0, 0);
  cyl(m.g, 0.016, 0.52, MAT.metal, 0, 0.012, -0.36);
  cyl(m.g, 0.013, 0.42, MAT.black, 0, -0.022, -0.31);
  m.pump = part(m.g, 0.05, 0.048, 0.14, MAT.wood, 0, -0.024, -0.26);
  part(m.g, 0.045, 0.09, 0.3, MAT.wood, 0, -0.035, 0.25, -0.12);
  part(m.g, 0.006, 0.012, 0.006, MAT.brass, 0, 0.032, -0.6);
  arm(m.g, 0, -0.07, 0.1, 0.2);
  m.leftArm = new THREE.Group(); m.g.add(m.leftArm); arm(m.leftArm, -0.01, -0.06, -0.26, -0.35, 0.45, true, 'h');
  // AK-47
  m = mk('ak', [0.15, -0.17, -0.4], [0, -0.068, -0.24], [0, 0.01, -0.5]);
  part(m.g, 0.05, 0.07, 0.32, MAT.metal, 0, 0, 0);
  part(m.g, 0.046, 0.03, 0.3, MAT.metal, 0, 0.038, -0.02);
  cyl(m.g, 0.011, 0.3, MAT.metal, 0, 0.01, -0.33);
  part(m.g, 0.055, 0.056, 0.18, MAT.wood, 0, -0.005, -0.23);
  part(m.g, 0.008, 0.03, 0.008, MAT.metal, 0, 0.03, -0.44);
  part(m.g, 0.04, 0.085, 0.27, MAT.wood, 0, -0.035, 0.28, -0.1);
  part(m.g, 0.03, 0.08, 0.04, MAT.wood, 0, -0.075, 0.09, 0.3);
  m.mag = new THREE.Group(); m.g.add(m.mag); m.mag.position.set(0, -0.05, -0.05);
  part(m.mag, 0.034, 0.08, 0.055, MAT.metal, 0, -0.04, 0, -0.15);
  part(m.mag, 0.034, 0.08, 0.055, MAT.metal, 0, -0.11, -0.025, -0.45);
  arm(m.g, 0, -0.09, 0.1, 0.25);
  m.leftArm = new THREE.Group(); m.g.add(m.leftArm); arm(m.leftArm, -0.01, -0.04, -0.22, -0.4, 0.45, true, 'h');
  // 저격소총
  m = mk('sniper', [0.15, -0.17, -0.42], [0, -0.115, -0.2], [0, 0.005, -0.78]);
  part(m.g, 0.05, 0.06, 0.32, MAT.metal, 0, 0, 0);
  cyl(m.g, 0.012, 0.62, MAT.metal, 0, 0.005, -0.46);
  cyl(m.g, 0.024, 0.26, MAT.black, 0, 0.065, -0.02, 12);
  cyl(m.g, 0.03, 0.04, MAT.black, 0, 0.065, -0.15, 12);
  part(m.g, 0.04, 0.005, 0.04, MAT.lens, 0, 0.065, 0.115, Math.PI / 2);
  part(m.g, 0.012, 0.035, 0.012, MAT.metal, 0, 0.035, -0.02);
  m.bolt = part(m.g, 0.05, 0.012, 0.012, MAT.steel, 0.04, 0.015, 0.06);
  part(m.g, 0.06, 0.07, 0.4, MAT.wood, 0, -0.03, -0.12);
  part(m.g, 0.045, 0.1, 0.3, MAT.wood, 0, -0.04, 0.28, -0.1);
  m.mag = new THREE.Group(); m.g.add(m.mag); m.mag.position.set(0, -0.06, 0);
  part(m.mag, 0.036, 0.06, 0.07, MAT.metal, 0, -0.03, 0);
  arm(m.g, 0, -0.08, 0.12, 0.25);
  m.leftArm = new THREE.Group(); m.g.add(m.leftArm); arm(m.leftArm, -0.01, -0.07, -0.25, -0.35, 0.45, true, 'h');
  // 미니건
  m = mk('minigun', [0.19, -0.3, -0.42], [0.1, -0.24, -0.36], [0, 0, -0.5]);
  part(m.g, 0.13, 0.13, 0.3, MAT.metal, 0, 0, 0.05);
  part(m.g, 0.12, 0.14, 0.16, MAT.black, -0.13, -0.02, 0.06);
  part(m.g, 0.03, 0.08, 0.03, MAT.black, 0, 0.1, 0.0);
  part(m.g, 0.14, 0.02, 0.02, MAT.black, 0, 0.14, 0.0);
  m.spin = new THREE.Group(); m.spin.position.z = -0.12; m.g.add(m.spin);
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; cyl(m.spin, 0.011, 0.5, MAT.metal, Math.cos(a) * 0.035, Math.sin(a) * 0.035, -0.22, 6); }
  cyl(m.spin, 0.05, 0.03, MAT.steel, 0, 0, -0.1, 12);
  cyl(m.spin, 0.05, 0.03, MAT.steel, 0, 0, -0.42, 12);
  arm(m.g, 0.02, -0.08, 0.16, 0.2);
  arm(m.g, -0.05, 0.12, 0.0, -0.6, 0.34, true, 'h');
  // 소방 도끼
  m = mk('axe', [0.22, -0.4, -0.4], [0.22, -0.4, -0.4], [0, 0.5, 0]);
  const ax = new THREE.Group(); m.g.add(ax); m.blade = ax;
  part(ax, 0.034, 0.7, 0.03, MAT.wood, 0, 0.22, 0);
  part(ax, 0.04, 0.09, 0.034, MAT.red, 0, 0.52, 0);
  part(ax, 0.17, 0.11, 0.016, MAT.red, 0.08, 0.52, 0);
  part(ax, 0.03, 0.13, 0.012, MAT.blade, 0.17, 0.52, 0);
  part(ax, 0.07, 0.035, 0.02, MAT.steel, -0.05, 0.53, 0, 0, 0, 0.2);
  hand(ax, 0, -0.06, 0.004, 0, 'v', 1);
  { const sl2 = part(ax, 0.08, 0.08, 0.3, MAT.sleeve, 0.03, -0.12, 0.17); sl2.rotation.x = -0.7; sl2.userData.arm = true; }
  ax.rotation.set(-0.55, 0, -0.35);
  m.tip = new THREE.Object3D(); m.tip.position.set(0.17, 0.52, 0); ax.add(m.tip);
  m.base = new THREE.Object3D(); m.base.position.set(0, 0.3, 0); ax.add(m.base);
  // 리볼버
  m = mk('revolver', [0.15, -0.15, -0.4], [0, -0.056, -0.3], [0, 0.014, -0.19]);
  part(m.g, 0.03, 0.045, 0.1, MAT.steel, 0, 0, 0.01);
  cyl(m.g, 0.011, 0.17, MAT.steel, 0, 0.014, -0.11);
  part(m.g, 0.012, 0.012, 0.16, MAT.steel, 0, -0.004, -0.1);
  m.drum = new THREE.Group(); m.drum.position.set(0, 0.002, -0.01); m.g.add(m.drum);
  cyl(m.drum, 0.024, 0.045, MAT.metal, 0, 0, 0, 6);
  part(m.g, 0.032, 0.1, 0.042, MAT.wood, 0, -0.072, 0.065, 0.38);
  part(m.g, 0.01, 0.02, 0.012, MAT.black, 0, 0.03, 0.055, -0.4);
  part(m.g, 0.006, 0.012, 0.006, MAT.steel, 0, 0.032, -0.18);
  arm(m.g, 0, -0.09, 0.075, 0.25);
  arm(m.g, -0.03, -0.085, 0.055, -0.5);
  // 기관단총
  m = mk('smg', [0.15, -0.16, -0.4], [0, -0.062, -0.27], [0, 0.012, -0.3]);
  part(m.g, 0.045, 0.06, 0.26, MAT.black, 0, 0, 0);
  cyl(m.g, 0.011, 0.12, MAT.metal, 0, 0.012, -0.18);
  part(m.g, 0.032, 0.085, 0.04, MAT.black, 0, -0.07, 0.07, 0.25);
  part(m.g, 0.01, 0.01, 0.2, MAT.metal, 0.018, 0.0, 0.22); part(m.g, 0.01, 0.01, 0.2, MAT.metal, -0.018, 0.0, 0.22); part(m.g, 0.045, 0.05, 0.01, MAT.metal, 0, -0.01, 0.32);
  part(m.g, 0.01, 0.02, 0.01, MAT.metal, 0, 0.04, -0.1);
  m.mag = new THREE.Group(); m.g.add(m.mag); m.mag.position.set(0, -0.06, -0.06);
  part(m.mag, 0.028, 0.13, 0.034, MAT.metal, 0, -0.05, 0);
  arm(m.g, 0, -0.09, 0.09, 0.25);
  m.leftArm = new THREE.Group(); m.g.add(m.leftArm); arm(m.leftArm, -0.005, -0.1, -0.06, -0.4, 0.4);
  // 석궁
  m = mk('crossbow', [0.15, -0.17, -0.42], [0, -0.075, -0.26], [0, 0.03, -0.42]);
  part(m.g, 0.05, 0.06, 0.5, MAT.wood, 0, 0, -0.02);
  part(m.g, 0.045, 0.1, 0.05, MAT.wood, 0, -0.07, 0.12, 0.3);
  part(m.g, 0.5, 0.022, 0.03, MAT.black, 0, 0.02, -0.26);
  for (const sx of [-1, 1]) { const st = part(m.g, 0.004, 0.004, 0.33, MAT.nail, sx * 0.13, 0.03, -0.13); st.rotation.y = -sx * 0.8; }
  cyl(m.g, 0.016, 0.1, MAT.black, 0, 0.07, -0.02, 8);
  m.arrow = new THREE.Group(); m.g.add(m.arrow);
  part(m.arrow, 0.008, 0.008, 0.36, MAT.wood, 0, 0.038, -0.2); part(m.arrow, 0.014, 0.014, 0.04, MAT.steel, 0, 0.038, -0.39); part(m.arrow, 0.02, 0.012, 0.04, MAT.red, 0, 0.042, -0.03);
  arm(m.g, 0, -0.1, 0.12, 0.25);
  m.leftArm = new THREE.Group(); m.g.add(m.leftArm); arm(m.leftArm, -0.01, -0.05, -0.18, -0.35, 0.45, true, 'h');
  // 유탄발사기
  m = mk('launcher', [0.15, -0.18, -0.4], [0, -0.09, -0.26], [0, 0.02, -0.44]);
  cyl(m.g, 0.036, 0.32, MAT.olive, 0, 0.02, -0.25, 10);
  cyl(m.g, 0.03, 0.02, MAT.black, 0, 0.02, -0.41, 10);
  part(m.g, 0.06, 0.07, 0.14, MAT.metal, 0, 0.0, -0.03);
  part(m.g, 0.05, 0.09, 0.3, MAT.wood, 0, -0.04, 0.2, -0.1);
  part(m.g, 0.03, 0.08, 0.04, MAT.wood, 0, -0.07, 0.05, 0.3);
  part(m.g, 0.03, 0.04, 0.004, MAT.metal, 0, 0.07, -0.12);
  arm(m.g, 0, -0.09, 0.07, 0.25);
  m.leftArm = new THREE.Group(); m.g.add(m.leftArm); arm(m.leftArm, -0.01, -0.03, -0.24, -0.35, 0.45, true, 'h');
  // 화염방사기
  m = mk('flamer', [0.17, -0.21, -0.42], [0.06, -0.15, -0.34], [0, 0.0, -0.58]);
  part(m.g, 0.07, 0.08, 0.3, MAT.metal, 0, 0, 0);
  cyl(m.g, 0.018, 0.32, MAT.black, 0, 0, -0.32, 8);
  cyl(m.g, 0.026, 0.05, MAT.steel, 0, 0, -0.5, 8);
  cyl(m.g, 0.038, 0.24, MAT.red, -0.075, -0.045, 0.06, 10);
  part(m.g, 0.035, 0.09, 0.045, MAT.black, 0, -0.08, 0.08, 0.25);
  part(m.g, 0.03, 0.08, 0.04, MAT.black, 0, -0.07, -0.18, 0.1);
  m.pilot = new THREE.Sprite(new THREE.SpriteMaterial({ map: muzzleSprite().material.map, color: 0x60a0ff, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  m.pilot.scale.setScalar(0.05); m.pilot.position.set(0, -0.02, -0.53); m.g.add(m.pilot);
  arm(m.g, 0, -0.1, 0.1, 0.25);
  arm(m.g, -0.01, -0.09, -0.17, -0.5);
  return M;
}

// 바닥에 떨어진 무기 모형 (팔 제외)
export function worldModel(models, id) {
  const g = models[id].g.clone(true);
  g.visible = true; g.position.set(0, 0, 0); g.rotation.set(0, 0, 0);
  g.traverse(o => { if (o.userData.arm) o.visible = false; });
  return g;
}

// ───────── 무기 관리자 ─────────
export class Arsenal {
  constructor(G) {
    this.G = G;
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(64, 1, 0.01, 10);
    this.amb = new THREE.AmbientLight(0xffffff, 0.5); this.scene.add(this.amb);
    this.sun = new THREE.DirectionalLight(0xfff0d8, 1.6); this.sun.position.set(-1, 2, 1); this.scene.add(this.sun);
    this.fl = new THREE.PointLight(0xffc060, 0, 2, 1); this.fl.position.set(0.1, -0.05, -0.6); this.scene.add(this.fl);
    this.models = buildModels();
    for (const k in this.models) this.scene.add(this.models[k].g);
    this.flash = muzzleSprite(); this.flash.visible = false; this.scene.add(this.flash);
    this.cur = null; this.next = null;
    // 검 궤적
    this.trailN = 12; this.trailH = [];
    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.trailN * 6), 3));
    tg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(this.trailN * 6), 3));
    const idx = []; for (let i = 0; i < this.trailN - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    tg.setIndex(idx);
    this.trail = new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false }));
    this.trail.frustumCulled = false; this.trail.visible = false; this.trail.renderOrder = 5;
    this.scene.add(this.trail);
    this.reset();
  }
  reset() {
    this.cd = 0; this.switchT = 0; this.reloadT = 0; this.reloading = false; this.swing = 0; this.swingDir = 1; this.swingHit = false;
    this.kick = 0; this.kickR = 0; this.bob = 0; this.swayX = 0; this.swayY = 0; this.ads = 0; this.spinV = 0; this.flashT = 0; this.pumpT = 0; this.heat = 0; this.boltT = 0; this.raiseT = 0;
    spin(0);
  }
  get w() { return WEAPON[this.cur]; }
  setSkin(hex) { mats().skin.color.set(hex); }
  select(id, instant = false) {
    const G = this.G;
    if (!G.inv.owned[id] || id === this.cur && !instant) return;
    if (instant || !this.cur) { this.show(id); return; }
    if (this.next === id) return;
    this.next = id; this.switchT = 0.4; this.reloading = false;
    play('switch');
  }
  show(id) {
    for (const k in this.models) this.models[k].g.visible = k === id;
    this.cur = id; this.next = null; this.raiseT = 0.3; this.swing = 0; this.cd = Math.max(this.cd, 0.15);
    if (id !== 'minigun') { this.spinV = 0; spin(0); }
  }
  cycle(dir) {
    const own = WEAPONS.filter(w => this.G.inv.owned[w.id]);
    const i = own.findIndex(w => w.id === (this.next || this.cur));
    this.select(own[(i + dir + own.length) % own.length].id);
  }
  canReload() {
    const w = this.w, inv = this.G.inv;
    return w.mag && !this.reloading && inv.mags[w.id] < w.mag && inv.cons[w.ammo] > 0 && !this.switchT;
  }
  reload() {
    if (!this.canReload()) return;
    const w = this.w;
    this.reloading = true; this.ads = Math.min(this.ads, 0.3);
    this.reloadT = 0; this.reloadLen = w.shell || w.reload;
    play('reload');
  }
  slowFactor() {
    const w = this.w;
    let k = 1;
    if (w?.slow && (this.spinV > 0.05 || this.G.input.fire)) k *= w.slow;
    if (this.ads > 0.5) k *= 0.6;
    return k;
  }
  update(dt, input) {
    const G = this.G, inv = G.inv;
    if (!this.cur) return;
    this.cd -= dt; this.raiseT = Math.max(0, (this.raiseT || 0) - dt);
    if (this.switchT > 0) {
      this.switchT -= dt;
      if (this.switchT <= 0.2 && this.next) this.show(this.next);
      if (this.switchT < 0) this.switchT = 0;
    }
    const w = this.w;
    // 조준
    const wantAds = input.aim && !w.melee && !this.reloading && !this.switchT && !G.p.sprinting;
    this.ads += ((wantAds ? 1 : 0) - this.ads) * Math.min(1, dt * 12);
    // 장전
    if (this.reloading) {
      this.reloadT += dt;
      if (w.shell) {
        if (this.reloadT >= this.reloadLen) {
          this.reloadT = 0;
          inv.mags[w.id]++; inv.cons[w.ammo]--; play('reloadEnd', { vol: 0.6 });
          if (inv.mags[w.id] >= w.mag || inv.cons[w.ammo] <= 0 || input.fire) { this.reloading = false; this.pumpT = 0.4; play('pump'); }
        }
      } else if (this.reloadT >= this.reloadLen) {
        const need = w.mag - inv.mags[w.id], take = Math.min(need, inv.cons[w.ammo]);
        inv.mags[w.id] += take; inv.cons[w.ammo] -= take;
        this.reloading = false; play('reloadEnd');
      }
    }
    // 미니건 회전
    if (w.belt) {
      const want = (input.fire || input.aim && !w.flame) && inv.cons[w.ammo] > 0 && !this.switchT;
      this.spinV = Math.max(0, Math.min(1, this.spinV + (want ? dt / w.spinUp : -dt / 1.2)));
      if (w.id === 'minigun') spin(this.spinV);
    }
    // 발사
    const busy = this.switchT > 0 || this.raiseT > 0.15 || G.p.sprinting && !w.melee && !input.fire;
    if (!busy && this.cd <= 0) {
      if (w.melee) {
        if (input.fire && this.swing <= 0) this.startSwing();
      } else if (w.belt) {
        if (input.fire && this.spinV >= 1) {
          if (inv.cons[w.ammo] > 0) { inv.cons[w.ammo]--; w.flame ? this.flame(w) : this.shoot(w); }
          else { play('empty', { gap: 300 }); this.cd = 0.3; }
        }
      } else if (input.fire && (w.auto || input.firePressed)) {
        const m0 = this.models[this.cur];
        if (this.reloading && w.shell && inv.mags[w.id] > 0) this.reloading = false;
        if (!this.reloading) {
          if (inv.mags[w.id] > 0) { inv.mags[w.id]--; w.nade ? this.lob(w) : this.shoot(w); if (w.pump) this.pumpT = 0.55; if (w.id === 'sniper') this.boltT = 0.9; if (m0.drum) m0.drumT = 0.12; }
          else if (inv.cons[w.ammo] > 0) this.reload();
          else { play('empty', { gap: 250 }); this.cd = 0.25; G.toast(`${AMMO[w.ammo].name} 탄약이 없다`); }
        }
      }
    }
    if (this.swing > 0) this.updateSwing(dt);
    this.updateNades(dt);
    this.animate(dt, input);
  }
  startSwing() {
    this.swing = 1; this.swingHit = false; this.G.shots = (this.G.shots || 0) + 1; this.swingDir *= -1; this.cd = this.w.rate;
    play('swing');
  }
  updateSwing(dt) {
    const prev = this.swing;
    this.swing -= dt / (this.w.swingT || 0.36);
    if (prev > 0.55 && this.swing <= 0.55 && !this.swingHit) { this.swingHit = true; this.meleeHit(); }
    if (this.swing < 0) this.swing = 0;
  }
  updateTrail() {
    const m = this.models[this.cur], on = !!m?.tip && this.swing > 0.05 && this.swing < 0.75;
    if (!on) { this.trailH.length = 0; this.trail.visible = false; return; }
    const a = new THREE.Vector3(), b = new THREE.Vector3();
    m.base.getWorldPosition(a); m.tip.getWorldPosition(b);
    this.trailH.unshift([a, b]);
    if (this.trailH.length > this.trailN) this.trailH.length = this.trailN;
    const P = this.trail.geometry.attributes.position, C = this.trail.geometry.attributes.color;
    for (let i = 0; i < this.trailN; i++) {
      const h = this.trailH[Math.min(i, this.trailH.length - 1)], k = Math.max(0, 1 - i / Math.max(2, this.trailH.length)) * 0.85;
      P.setXYZ(i * 2, h[0].x, h[0].y, h[0].z); P.setXYZ(i * 2 + 1, h[1].x, h[1].y, h[1].z);
      C.setXYZ(i * 2, k * 0.3, k * 0.25, k * 0.25); C.setXYZ(i * 2 + 1, k, k * 0.92, k * 0.85);
    }
    P.needsUpdate = C.needsUpdate = true;
    this.trail.visible = this.trailH.length > 1;
  }
  // 탄피 배출 (월드 좌표)
  eject(red = false, down = false) {
    const G = this.G, o = G.eye(), f = G.lookDir(), cam = G.cam;
    const r = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0), u = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1);
    const pos = o.clone().addScaledVector(f, 0.35).addScaledVector(r, this.ads > 0.5 ? 0.06 : 0.16).addScaledVector(u, -0.1);
    const v = r.clone().multiplyScalar(1.4 + Math.random() * 0.9).addScaledVector(u, down ? -0.5 : 1.4 + Math.random() * 0.8).addScaledVector(f, -0.2 + Math.random() * 0.3);
    v.x += G.p.vx * U; v.z += G.p.vy * U;
    casing(pos, v, red);
  }
  // 유탄: 포물선으로 날아가 닿으면 터진다
  lob(w) {
    const G = this.G, o = G.eye(), f = G.lookDir();
    const mesh = new THREE.Mesh(NADE_G, mats().olive);
    const pos = o.clone().addScaledVector(f, 0.6).add(new THREE.Vector3(0, -0.08, 0));
    mesh.position.copy(pos); G.scene.add(mesh);
    (this.nades ||= []).push({ mesh, v: f.clone().multiplyScalar(26).add(new THREE.Vector3(G.p.vx * U, 1.2, G.p.vy * U)), t: 0, dmg: w.dmg });
    play(w.snd); noise(G, G.p.x, G.p.y, w.noise);
    puff(pos.x, pos.y, pos.z, 0.15, 0.6, 0x9a9a9a, 0.2, 0.3);
    this.afterShot(w);
  }
  updateNades(dt) {
    if (!this.nades?.length) return;
    const G = this.G, M = 1 / U;
    for (const n of this.nades) {
      n.t += dt;
      n.v.y -= 9.8 * dt;
      const p = n.mesh.position, step = n.v.clone().multiplyScalar(dt), len = step.length(), d = step.clone().normalize();
      const wall = castWall(G.L, p.x, p.y, p.z, d.x, d.y, d.z, len + 0.05);
      let hit = wall.t <= len ? wall : null;
      if (!hit) for (const c of targets(G)) { const h = rayCyl(p.x, p.y, p.z, d.x, d.y, d.z, c); if (h && h.t <= len) { hit = { t: h.t }; break; } }
      if (hit || n.t > 6) {
        const t = hit ? Math.max(0, hit.t - 0.1) : 0;
        p.addScaledVector(d, t);
        G.scene.remove(n.mesh); n.done = true;
        G.explode?.(p.x * M, p.z * M, 4.5, n.dmg);
        continue;
      }
      p.add(step); n.mesh.rotation.x += dt * 12;
      if (Math.random() < 0.5) puff(p.x, p.y, p.z, 0.08, 0.5, 0xaaaaaa, 0.1, 0.35);
    }
    this.nades = this.nades.filter(n => !n.done);
  }
  // 화염: 원뿔 안의 적을 태운다
  flame(w) {
    const G = this.G, p = G.p, o = G.eye(), f = G.lookDir(), M = 1 / U;
    const cam = G.cam, right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0), up = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1);
    const mz = o.clone().addScaledVector(f, 0.6).addScaledVector(right, 0.12).addScaledVector(up, -0.15);
    const wall = castWall(G.L, o.x, o.y, o.z, f.x, f.y, f.z, w.range);
    for (let i = 0; i < 3; i++) {
      const dd = Math.min(wall.t, 0.6 + Math.random() * w.range * 0.9);
      const q = mz.clone().addScaledVector(f, dd).addScaledVector(right, (Math.random() - 0.5) * dd * 0.25).addScaledVector(up, (Math.random() - 0.5) * dd * 0.2 + dd * 0.03);
      burst(q.x, q.y, q.z, 0.35 + dd * 0.16, 0.14 + Math.random() * 0.08);
      if (Math.random() < 0.3) puff(q.x, q.y + 0.2, q.z, 0.3 + dd * 0.1, 1.2, 0x2a2420, 0.6, 0.35);
    }
    if (wall.t < w.range && Math.random() < 0.15) addDecal('scorch', wall.x, wall.y, wall.z, wall.n || 'y', wall.s || 1, 0.6);
    for (const e of [...G.enemies]) {
      if (e.ally) continue;
      const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy);
      if (d > w.range * M + e.r) continue;
      let da = Math.atan2(dy, dx) - p.a; da = Math.atan2(Math.sin(da), Math.cos(da));
      if (Math.abs(da) > 0.32 + e.r / Math.max(d, 1) || !lineClear(G.L, p.x, p.y, e.x, e.y)) continue;
      const r = hitEnemy(G, e, w.dmg * (e.def.id === 'b_yeti' ? 1.6 : 1), { dir: [dx, dy], quietFx: true });
      if (r.killed) G.onHit(r);
      if (Math.random() < 0.3) particles(e.x * U, e.ht * 0.6, e.y * U, 3, 0xff8020, 2, 2.5, 0.5);
    }
    for (const pr of G.props) if (!pr.dead && Math.hypot(pr.x - p.x, pr.y - p.y) < w.range * M * 0.8) G.hitProp(pr, w.dmg * 0.5);
    if ((this.flameSnd = (this.flameSnd || 0) - 1) <= 0) { this.flameSnd = 5; play('flame', { gap: 0 }); }
    noise(G, p.x, p.y, w.noise);
    this.cd = w.rate;
    G.shots = (G.shots || 0) + 1;
    G.muzzle(0.06);
  }
  meleeHit() {
    const G = this.G, p = G.p, w = this.w, M = 1 / U;
    let n = 0;
    const list = [...G.enemies].sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y));
    for (const e of list) {
      const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy) - e.r;
      if (d > w.range * M) continue;
      let da = Math.atan2(dy, dx) - p.a; da = Math.atan2(Math.sin(da), Math.cos(da));
      if (Math.abs(da) > 0.75 || !lineClear(G.L, p.x, p.y, e.x, e.y)) continue;
      const head = p.pitch > 0.12 && !e.def.low;
      const r = hitEnemy(G, e, w.dmg * (G.p.sprinting ? 1.3 : 1) * (G.cls?.melee || 1) * (head ? G.cls?.head || 1 : 1), { head, dir: [dx, dy], knock: [dx / (d + 1), dy / (d + 1)], k: 8, y: head ? e.ht - 0.2 : e.ht * 0.6 });
      G.onHit(r);
      play('slash', { gap: 20 });
      puff(e.x * U, e.ht * 0.65, e.y * U, 0.3, 0.4, 0x6a0606, 0.05, 0.85);
      particles(e.x * U, e.ht * 0.6, e.y * U, 18, 0x9a0a0a, 4, 2.5, 0.6);
      G.hitStop = Math.max(G.hitStop || 0, r.killed ? 0.11 : 0.06);
      if (d < 1.6 * M) G.ui.blood?.(r.killed ? 2 : 1);
      if (++n >= 3) break;
    }
    for (const pr of G.props) {
      if (pr.dead) continue;
      const dx = pr.x - p.x, dy = pr.y - p.y;
      if (Math.hypot(dx, dy) < w.range * M + 6 && Math.abs(Math.atan2(Math.sin(Math.atan2(dy, dx) - p.a), Math.cos(Math.atan2(dy, dx) - p.a))) < 0.8) { G.hitProp(pr, w.dmg); n++; }
    }
    if (!n) {
      const o = G.eye(), d = G.lookDir();
      const hit = castWall(G.L, o.x, o.y, o.z, d.x, d.y, d.z, 1.9);
      if (hit.n) { particles(hit.x, hit.y, hit.z, 14, 0xffd070, 4, 2, 0.35); puff(hit.x, hit.y, hit.z, 0.15, 0.4, 0x8a8070, 0.1, 0.5); play('ric', { vol: 0.6 }); G.shake(0.1); G.hitStop = 0.04; }
    } else G.shake(0.15);
  }
  shoot(w) {
    const G = this.G, p = G.p, o = G.eye(), fwd = G.lookDir();
    const cam = G.cam, right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0), up = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1);
    const moving = Math.hypot(p.vx, p.vy) > 5;
    let spread = (w.hip && this.ads < 0.8 ? w.hip : w.spread) * (this.ads > 0.8 ? 0.4 : 1) * (moving ? 1.6 : 1) * (1 + this.heat * 0.6);
    const n = w.pellets || 1;
    const muzzle = o.clone().addScaledVector(fwd, 0.7).addScaledVector(right, this.ads > 0.5 ? 0 : 0.18).addScaledVector(up, -0.14);
    const tg = targets(G).concat(G.props.filter(pr => !pr.dead).map(pr => ({ kind: 'prop', ref: pr, x: pr.x * U, z: pr.y * U, r: pr.r * U, h: pr.h, head: 99 })));
    let hitAny = false;
    for (let k = 0; k < n; k++) {
      const a = Math.random() * Math.PI * 2, rr = Math.sqrt(Math.random()) * spread;
      const d = fwd.clone().addScaledVector(right, Math.cos(a) * rr).addScaledVector(up, Math.sin(a) * rr).normalize();
      const wall = castWall(G.L, o.x, o.y, o.z, d.x, d.y, d.z, 90);
      const hits = [];
      for (const c of tg) { const h = rayCyl(o.x, o.y, o.z, d.x, d.y, d.z, c); if (h && h.t < wall.t) hits.push({ c, ...h }); }
      hits.sort((a, b) => a.t - b.t);
      let pierce = w.pierce || 1, endT = wall.t, dmg = w.dmg;
      for (const h of hits) {
        const px = o.x + d.x * h.t, pz = o.z + d.z * h.t;
        if (h.c.kind === 'enemy') {
          const falloff = w.pellets ? Math.max(0.35, 1 - h.t / 22) : 1;
          const hd = h.y > h.c.head;
          const r = hitEnemy(G, h.c.ref, dmg * falloff * (hd ? G.cls?.head || 1 : 1), { head: hd, x: px, y: h.y, z: pz, dir: [d.x, d.z], knock: [d.x, d.z], k: w.pellets ? 2 : 1 });
          G.onHit(r); hitAny = true;
          puff(px, h.y, pz, 0.22, 0.35, 0x5a0606, 0.05, 0.8);
          dmg *= 0.75;
        } else { G.hitProp(h.c.ref, dmg * (w.pellets ? 1.5 : 1)); hitAny = true; }
        if (--pierce <= 0) { endT = h.t; break; }
      }
      const end = o.clone().addScaledVector(d, endT);
      if (endT === wall.t && wall.n) {
        addDecal('hole', wall.x, wall.y, wall.z, wall.n, wall.s, w.pellets ? 0.09 : 0.12);
        particles(wall.x, wall.y, wall.z, w.pellets ? 2 : 5, 0xffd890, 2.5, 1.5, 0.3);
        particles(wall.x, wall.y, wall.z, 3, 0x777068, 1.5, 1, 0.5);
        if (k < 2) puff(wall.x + (wall.n === 'x' ? wall.s * 0.1 : 0), wall.y + (wall.n === 'y' ? wall.s * 0.1 : 0), wall.z + (wall.n === 'z' ? wall.s * 0.1 : 0), w.pellets ? 0.12 : 0.18, 0.6, 0x8a8070, 0.15, 0.55);
        if (Math.random() < 0.15) play('ric', { dist: wall.t, gap: 120, vol: 0.5 });
      }
      if (k < 3 && (w.id !== 'minigun' || Math.random() < 0.5)) tracer(muzzle, end, w.tracer || (w.id === 'minigun' ? 0xffc060 : 0xffe8a0));
      if (w.id === 'crossbow' && endT === wall.t && wall.n) { const b = new THREE.Mesh(ARROW_G, mats().wood); b.position.copy(end).addScaledVector(d, -0.15); b.lookAt(end); G.scene.add(b); (G.stuck ||= []).push(b); if (G.stuck.length > 20) G.scene.remove(G.stuck.shift()); }
    }
    play(w.snd, { gap: 0 });
    noise(G, p.x, p.y, w.noise);
    // 총구 연기, 탄피, 화면 반동
    this.shotN = (this.shotN || 0) + 1;
    if (w.flash !== 0 && (w.id !== 'minigun' || this.shotN % 3 === 0)) puff(muzzle.x, muzzle.y, muzzle.z, w.pellets ? 0.35 : 0.18, w.pellets ? 1.1 : 0.7, 0x9a9a9a, 0.35, w.pellets ? 0.45 : 0.3);
    if (w.id === 'pistol' || w.id === 'ak' || w.id === 'smg') this.eject();
    else if (w.id === 'minigun') this.eject(false, true);
    this.afterShot(w, hitAny);
  }
  afterShot(w, hitAny) {
    const G = this.G;
    G.fovKick = Math.min(6, (G.fovKick || 0) + w.kick * (w.pellets ? 14 : 9));
    G.shots = (G.shots || 0) + 1;
    G.shotFlash = w.id === 'pistol' ? 0.08 : w.pellets || w.id === 'sniper' ? 0.18 : 0.1;
    this.cd = w.rate;
    this.kick = Math.min(1.2, this.kick + w.kick * 4);
    this.heat = Math.min(1, (this.heat || 0) + (w.auto ? 0.08 : 0.25));
    const rc = w.recoil * (this.ads > 0.8 ? 0.6 : 1);
    G.recoil(rc * (0.8 + Math.random() * 0.4), (Math.random() - 0.5) * rc * 0.6);
    this.flashT = w.flash === 0 ? 0 : w.id === 'minigun' ? 0.035 : 0.06; this.flash.material.rotation = Math.random() * 6.28;
    if (w.flash !== 0) G.muzzle(0.06);
    if (!hitAny && w.id === 'shotgun') G.shake(0.12);
    if (w.id === 'sniper' || w.id === 'shotgun') G.shake(0.2);
  }
  animate(dt, input) {
    const G = this.G, p = G.p, w = this.w, m = this.models[this.cur];
    this.heat = Math.max(0, (this.heat || 0) - dt * 2);
    const sp = Math.hypot(p.vx, p.vy) * U;
    if (sp > 0.3 && p.onGround !== false) this.bob += dt * (p.sprinting ? 13 : 9);
    const bm = Math.min(1, sp / 3.3) * (1 - this.ads * 0.85);
    this.swayX += (-input.dx * 0.0006 - this.swayX) * Math.min(1, dt * 10);
    this.swayY += (input.dy * 0.0006 - this.swayY) * Math.min(1, dt * 10);
    this.kick *= Math.exp(-dt * (w.auto ? 14 : 10));
    const g = m.g;
    g.position.lerpVectors(m.hip, m.ads, this.ads);
    g.position.x += Math.sin(this.bob) * 0.012 * bm + this.swayX;
    g.position.y += -Math.abs(Math.cos(this.bob)) * 0.014 * bm + this.swayY;
    g.position.z += this.kick * 0.05;
    g.rotation.set(this.kick * 0.18, 0, Math.sin(this.bob) * 0.02 * bm);
    if (p.sprinting && !w.melee) { g.rotation.y = 0.6; g.rotation.x -= 0.25; g.position.x += 0.04; }
    // 무기 교체 / 꺼내기
    const low = this.switchT > 0.2 ? (0.4 - this.switchT) / 0.2 : this.raiseT / 0.3;
    g.position.y -= Math.max(0, low) * 0.35;
    g.rotation.x -= Math.max(0, low) * 0.6;
    // 장전 동작
    if (this.reloading) {
      const r = w.shell ? 0.5 : this.reloadT / this.reloadLen, s = Math.sin(Math.min(1, r) * Math.PI);
      g.rotation.x -= s * (w.shell ? 0.15 : 0.45); g.rotation.z += s * 0.5; g.position.y -= s * 0.06;
      if (m.mag) m.mag.position.y = (this.cur === 'ak' ? -0.05 : -0.06) - (r > 0.2 && r < 0.7 ? 0.25 : 0);
      if (m.leftArm) m.leftArm.position.set(r > 0.15 && r < 0.75 ? 0.02 : 0, r > 0.15 && r < 0.75 ? -0.14 : 0, r > 0.15 && r < 0.75 ? 0.18 : 0);
      if (w.shell && m.leftArm) { const k = (this.reloadT / this.reloadLen); m.leftArm.position.set(0, -0.06 * Math.sin(k * Math.PI), 0.2 * Math.sin(k * Math.PI)); }
    } else {
      if (m.mag) m.mag.position.y = this.cur === 'ak' ? -0.05 : -0.06;
      if (m.leftArm) m.leftArm.position.set(0, 0, 0);
    }
    if (m.pump) {
      this.pumpT = Math.max(0, this.pumpT - dt);
      const k = this.pumpT > 0 && this.pumpT < 0.4 ? Math.sin((this.pumpT / 0.4) * Math.PI) : 0;
      m.pump.position.z = -0.26 + k * 0.08;
      if (m.leftArm && !this.reloading) m.leftArm.position.z = k * 0.08;
      if (this.pumpT > 0.38 && this.pumpT - dt <= 0.38) { play('pump', { vol: 0.8 }); if (!this.reloading) this.eject(true); }
    }
    if (m.slide) m.slide.position.z = this.cd > 0 && this.cd > w.rate - 0.06 ? 0.03 : (this.G.inv.mags.pistol === 0 ? 0.03 : 0);
    if (m.bolt) { this.boltT = Math.max(0, (this.boltT || 0) - dt); m.bolt.position.z = 0.06 + (this.boltT > 0.1 && this.boltT < 0.7 ? 0.06 : 0); if (this.boltT > 0.5 && this.boltT - dt <= 0.5) { play('pump', { vol: 0.6 }); this.eject(); } }
    if (m.spin) m.spin.rotation.z += this.spinV * dt * 40;
    if (m.drum && m.drumT > 0) { m.drumT -= dt; m.drum.rotation.z += dt * (Math.PI / 3) / 0.12; }
    if (m.arrow) m.arrow.visible = (this.G.inv.mags.crossbow || 0) > 0 && !(this.reloading && this.reloadT < this.reloadLen * 0.7);
    if (m.pilot) m.pilot.scale.setScalar(0.04 + Math.random() * 0.02 + (this.G.input.fire && this.spinV >= 1 ? 0.03 : 0));
    // 검 휘두르기
    if (m.blade) {
      const s = this.swing, d = this.swingDir;
      if (s > 0) {
        const k = s > 0.55 ? (1 - s) / 0.45 : 1, f = s > 0.55 ? 0 : (0.55 - s) / 0.55;
        // 준비 → 베기 → 복귀
        const sweep = Math.min(1, f * 1.6);
        const back = s < 0.2 ? 1 - s / 0.2 : 0;
        const ax = d > 0 ? 0.32 : -0.1, bx = d > 0 ? -0.28 : 0.42;
        g.position.x = (ax + (bx - ax) * sweep) * (1 - back) + m.hip.x * back;
        g.position.y = -0.12 - sweep * 0.12 * (1 - back) + (m.hip.y + 0.12) * back;
        m.blade.rotation.set(-0.3 - sweep * 1.1 * (1 - back) - 0.55 * back - k * 0.3, 0, (d > 0 ? -1.1 + sweep * 2.4 : 1.2 - sweep * 2.4) * (1 - back) - 0.35 * back);
      } else m.blade.rotation.set(-0.55, 0, -0.35);
    }
    // 총구 화염
    this.flashT -= dt;
    this.flash.visible = this.flashT > 0 && !w.melee;
    if (this.flash.visible) {
      m.muzzle.getWorldPosition(this.flash.position);
      this.flash.scale.setScalar((w.flash || (w.id === 'shotgun' ? 0.5 : w.id === 'pistol' ? 0.26 : w.id === 'sniper' ? 0.55 : 0.36)) * (0.8 + Math.random() * 0.4));
    }
    this.fl.intensity = this.flash.visible ? 6 : 0;
    this.updateTrail();
    // 저격 조준경을 볼 때는 총을 숨긴다
    g.visible = !(this.cur === 'sniper' && this.ads > 0.9);
  }
}
