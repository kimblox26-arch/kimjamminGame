// 화장실 + 똥 상점 월드 구성
import * as THREE from 'three';
import { ROOM, TOILET, SHOP, DOG, DOOR, POOP_TYPES, TYPE_ORDER } from './config.js';
import * as TX from './textures.js';
import { Mirror } from './mirror.js';
import { makePoopMesh } from './poop.js';

const V3 = THREE.Vector3;

function roundedBox(w, h, d, r = 0.03, seg = 3) {
  const s = new THREE.Shape(), x = -(w / 2 - r), y = -(h / 2 - r), W = w - 2 * r, H = h - 2 * r, rr = Math.min(r, W / 2, H / 2) * 0.999;
  s.moveTo(x, y + rr); s.lineTo(x, y + H - rr); s.quadraticCurveTo(x, y + H, x + rr, y + H); s.lineTo(x + W - rr, y + H);
  s.quadraticCurveTo(x + W, y + H, x + W, y + H - rr); s.lineTo(x + W, y + rr); s.quadraticCurveTo(x + W, y, x + W - rr, y); s.lineTo(x + rr, y); s.quadraticCurveTo(x, y, x, y + rr);
  const g = new THREE.ExtrudeGeometry(s, { depth: d - 2 * r, bevelEnabled: true, bevelThickness: r, bevelSize: r, bevelSegments: seg, curveSegments: 6 });
  g.center(); g.computeVertexNormals(); return g;
}

export function buildWorld(scene, renderer, q) {
  const W = { colliders: [], updaters: [], shadowLights: [], panels: [] };
  const add = (geo, mat, x = 0, y = 0, z = 0, parent = scene, { cast = true, receive = true } = {}) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = receive; parent.add(m); return m;
  };
  const grp = (x = 0, y = 0, z = 0, parent = scene) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const col = (x0, z0, x1, z1) => W.colliders.push({ x0, z0, x1, z1 });
  const rep = (set, rx, ry, extra = {}) => {
    const o = { roughness: 1, metalness: 0, ...extra };
    for (const k of ['map', 'normalMap', 'roughnessMap']) if (set[k]) { o[k] = set[k].clone(); o[k].repeat.set(rx, ry); o[k].needsUpdate = true; }
    return new THREE.MeshStandardMaterial(o);
  };
  const P = o => new THREE.MeshPhysicalMaterial(o);
  const chrome = P({ color: 0xf2f2f2, metalness: 1, roughness: 0.07 });
  const brushed = P({ color: 0xc8cacc, metalness: 1, roughness: 0.32 });
  const porcelain = P({ color: 0xf6f6f3, roughness: 0.1, clearcoat: 1, clearcoatRoughness: 0.04 });
  const white = new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.5 });

  // ---------- 방 ----------
  const RW = ROOM.x1 - ROOM.x0, RD = ROOM.z1 - ROOM.z0, cx = (ROOM.x0 + ROOM.x1) / 2, cz = (ROOM.z0 + ROOM.z1) / 2;
  const floorT = TX.tiles({ cols: 2, rows: 2, base: [176, 170, 162], vary: 14, grout: '#56524d', gw: 5, marble: true, gloss: 55, seed: 2 });
  const floorMat = rep(floorT, RW / 1.2, RD / 1.2, { envMapIntensity: 0.9 }); floorMat.normalScale.set(0.7, 0.7);
  add(new THREE.PlaneGeometry(RW, RD), floorMat, cx, 0, cz).rotation.x = -Math.PI / 2;
  const wallT = TX.tiles({ cols: 4, rows: 8, base: [236, 238, 235], vary: 6, grout: '#b5b9b5', gw: 4, marble: false, gloss: 22, seed: 5 });
  const paintT = TX.paint('#c9d6d0');
  const TH = 1.4;
  const wall = (len, x, z, ry) => {
    const g = grp(x, 0, z); g.rotation.y = ry;
    add(new THREE.PlaneGeometry(len, TH), rep(wallT, len / 0.6, TH / 0.6, { envMapIntensity: 1.1 }), 0, TH / 2, 0, g, { cast: false });
    add(new THREE.PlaneGeometry(len, ROOM.h - TH), rep(paintT, len / 2, 1, { roughness: 0.85 }), 0, (ROOM.h + TH) / 2, 0, g, { cast: false });
    add(box(len, 0.05, 0.03), porcelain, 0, TH, 0.01, g);
    add(box(len, 0.1, 0.025), new THREE.MeshStandardMaterial({ color: 0x3d3a37, roughness: 0.5 }), 0, 0.05, 0.012, g);
    return g;
  };
  wall(RW, cx, ROOM.z0, 0); wall(RW, cx, ROOM.z1, Math.PI);
  wall(RD, ROOM.x0, cz, Math.PI / 2); wall(RD, ROOM.x1, cz, -Math.PI / 2);
  const ceil = add(new THREE.PlaneGeometry(RW, RD), rep(TX.paint('#eef0ee', 8), RW / 3, RD / 3, { roughness: 0.95 }), cx, ROOM.h, cz, scene, { cast: false });
  ceil.rotation.x = Math.PI / 2;

  // ---------- 조명 ----------
  scene.add(new THREE.HemisphereLight(0xf0f4ff, 0x5c5048, 0.35));
  const panelMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff6ea, emissiveIntensity: 2.6 });
  const lamp = (x, z, intensity, shadow) => {
    add(box(1.3, 0.05, 0.62), brushed, x, ROOM.h - 0.02, z, scene, { cast: false });
    const pm = add(box(1.2, 0.02, 0.54), panelMat.clone(), x, ROOM.h - 0.05, z, scene, { cast: false, receive: false });
    W.panels.push(pm);
    const s = new THREE.SpotLight(0xfff1df, intensity, 0, 1.2, 0.85, 2);
    s.position.set(x, ROOM.h - 0.1, z); s.target.position.set(x, 0, z + 0.3); scene.add(s, s.target);
    if (shadow) { s.castShadow = true; s.shadow.bias = -0.0004; s.shadow.normalBias = 0.02; s.shadow.radius = 4; s.shadow.camera.near = 0.3; s.shadow.camera.far = 8; W.shadowLights.push(s); }
    pm.userData.light = s; pm.userData.base = intensity;
    return s;
  };
  lamp(TOILET.x, TOILET.z + 2.2, 26, true);
  lamp(SHOP.x, SHOP.z + 2.4, 24, true);
  lamp(-3, -1.2, 14, false);
  lamp(4.8, 1.8, 14, false);
  lamp(-6.5, 3.6, 12, false);
  lamp(0.5, 5.5, 10, false);
  // 깜빡이는 형광등 하나 (오래된 화장실 느낌)
  const flick = W.panels[3];
  W.updaters.push((dt, t) => {
    const on = !(Math.sin(t * 0.7) > 0.93 && Math.random() < 0.5);
    flick.material.emissiveIntensity = on ? 2.6 : 0.2; flick.userData.light.intensity = on ? 14 : 1.5;
  });

  // ---------- 창문 (왼쪽 벽) ----------
  const win = grp(ROOM.x0 + 0.02, 1.75, -1.6); win.rotation.y = Math.PI / 2;
  add(new THREE.PlaneGeometry(3.2, 1.5), new THREE.MeshBasicMaterial({ map: TX.outdoorView(), color: 0xdddddd }), 0, 0, 0, win, { cast: false, receive: false });
  for (const [w, h, x, y] of [[3.36, 0.09, 0, 0.79], [3.36, 0.09, 0, -0.79], [0.09, 1.6, 1.64, 0], [0.09, 1.6, -1.64, 0], [0.05, 1.5, 0, 0], [3.2, 0.05, 0, 0]])
    add(box(w, h, 0.08), white, x, y, 0.03, win);
  add(box(3.5, 0.05, 0.22), white, 0, -0.84, 0.1, win);
  const sun = new THREE.DirectionalLight(0xfff0d8, 1.1); sun.position.set(ROOM.x0 - 3, 4, -1.6); sun.target.position.set(ROOM.x0 + 4, 0, -2); scene.add(sun, sun.target);

  // ---------- 변기 ----------
  const T = grp(TOILET.x, 0, TOILET.z);
  const prof = [[0.001, 0], [0.12, 0], [0.126, 0.02], [0.13, 0.12], [0.15, 0.22], [0.183, 0.33], [0.2, 0.378], [0.199, 0.393], [0.19, 0.4], [0.176, 0.396], [0.162, 0.355], [0.125, 0.28], [0.085, 0.225], [0.05, 0.195], [0.001, 0.188]].map(p => new THREE.Vector2(p[0], p[1]));
  const bowlGeo = new THREE.LatheGeometry(prof, 64);
  const bowl = add(bowlGeo, P({ color: 0xf6f6f3, roughness: 0.1, clearcoat: 1, clearcoatRoughness: 0.04, side: THREE.DoubleSide }), 0, 0, 0.05, T); bowl.scale.z = 1.28;
  const water = add(new THREE.CircleGeometry(0.128, 48), P({ color: 0x7fc6dc, roughness: 0.02, transparent: true, opacity: 0.55, clearcoat: 1, depthWrite: false }), 0, 0.255, 0.05, T, { cast: false });
  water.rotation.x = -Math.PI / 2; water.scale.y = 1.28; water.renderOrder = 2;
  add(new THREE.CircleGeometry(0.045, 24), new THREE.MeshBasicMaterial({ color: 0x1b2a30 }), 0, 0.2, 0.0, T, { cast: false }).rotation.x = -Math.PI / 2;
  const seat = add(new THREE.TorusGeometry(0.158, 0.026, 14, 56), P({ color: 0xfafafa, roughness: 0.25, clearcoat: 0.6 }), 0, 0.418, 0.05, T);
  seat.rotation.x = Math.PI / 2; seat.scale.set(1, 1.26, 0.55);
  const lid = add(new THREE.CylinderGeometry(0.19, 0.19, 0.022, 48), P({ color: 0xfafafa, roughness: 0.25, clearcoat: 0.6 }), 0, 0.66, -0.2, T);
  lid.rotation.x = -Math.PI / 2 + 0.14; lid.scale.z = 1.22;
  add(box(0.2, 0.14, 0.16), porcelain, 0, 0.36, -0.24, T);
  add(roundedBox(0.46, 0.4, 0.2, 0.035), porcelain, 0, 0.62, -0.34, T);
  add(roundedBox(0.49, 0.045, 0.23, 0.018), porcelain, 0, 0.835, -0.34, T);
  const lever = add(box(0.07, 0.016, 0.02), chrome, -0.16, 0.76, -0.23, T); lever.rotation.z = 0.1;
  add(new THREE.CylinderGeometry(0.018, 0.018, 0.02, 16), chrome, -0.2, 0.76, -0.235, T).rotation.x = Math.PI / 2;
  // 탱크 위 여분 휴지
  const paperMat = new THREE.MeshStandardMaterial({ color: 0xfbfbf8, roughness: 0.92 });
  add(new THREE.CylinderGeometry(0.058, 0.058, 0.105, 32), paperMat, 0.12, 0.91, -0.34, T);
  W.toilet = {
    group: T, water,
    bowl: new V3(TOILET.x, 0.245, TOILET.z + 0.05),
    seat: new V3(TOILET.x, 0, TOILET.z + 0.06),
    front: new V3(TOILET.x, 0, TOILET.z + 0.72),
  };
  col(TOILET.x - 0.27, ROOM.z0, TOILET.x + 0.27, TOILET.z + 0.32);

  // ---------- 칸막이 + 잠긴 칸들 ----------
  const lam = P({ color: 0x6d8796, roughness: 0.38, clearcoat: 0.35 });
  const px = TOILET.x + 0.75, fz = -3.9, stallW = 1.5, nSt = 3;
  for (let i = 0; i <= nSt; i++) { const x = px + i * stallW; add(box(0.035, 1.95, ROOM.z0 * -1 + fz), lam, x, 0.15 + 0.975, (ROOM.z0 + fz) / 2); add(box(0.06, 0.15, 0.06), chrome, x, 0.075, fz); }
  col(px - 0.06, ROOM.z0, px + 0.06, fz + 0.05);
  col(px, fz - 0.08, px + nSt * stallW, fz + 0.08);
  const lockTex = TX.labelTexture('🔒 사용중', { bg: '#b71c1c', size: 40, w: 256, h: 80 });
  W.stallDoors = [];
  for (let i = 0; i < nSt; i++) {
    const x = px + i * stallW + stallW / 2;
    add(box(stallW - 0.06, 1.75, 0.035), lam, x, 0.15 + 0.875 + 0.1, fz);
    add(box(0.03, 0.03, 0.06), chrome, x + 0.55, 1.05, fz + 0.04);
    const ind = add(new THREE.PlaneGeometry(0.22, 0.07), new THREE.MeshStandardMaterial({ map: lockTex, emissive: 0xff2020, emissiveIntensity: 0.35, emissiveMap: lockTex }), x + 0.5, 1.2, fz + 0.02, scene, { cast: false });
    ind.userData = {};
    W.stallDoors.push(new V3(x, 0, fz + 0.4));
  }
  add(new THREE.CylinderGeometry(0.02, 0.02, nSt * stallW + 0.1, 12), chrome, px + nSt * stallW / 2, 2.14, fz).rotation.z = Math.PI / 2;
  // 가운데 칸: 문 아래로 누군가의 신발이 보인다
  const shoeM = new THREE.MeshStandardMaterial({ color: 0x5a3220, roughness: 0.4 });
  for (const s of [-1, 1]) add(roundedBox(0.1, 0.07, 0.26, 0.025), shoeM, px + stallW * 1.5 + s * 0.1, 0.035, fz - 0.35);
  // 휴지 (변기 오른쪽 칸막이에 걸림)
  const hx = px - 0.03;
  add(box(0.02, 0.06, 0.2), chrome, hx, 0.73, TOILET.z + 0.35);
  for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.008, 0.008, 0.08, 8), chrome, hx - 0.04, 0.73, TOILET.z + 0.35 + s * 0.075).rotation.z = Math.PI / 2;
  const roll = add(new THREE.CylinderGeometry(0.062, 0.062, 0.11, 40), paperMat, hx - 0.075, 0.72, TOILET.z + 0.35); roll.rotation.x = Math.PI / 2;
  add(new THREE.CylinderGeometry(0.021, 0.021, 0.112, 20, 1, true), new THREE.MeshStandardMaterial({ color: 0x9a7a55, side: THREE.DoubleSide }), hx - 0.075, 0.72, TOILET.z + 0.35).rotation.x = Math.PI / 2;
  const sheetG = new THREE.PlaneGeometry(0.105, 0.2, 1, 6); sheetG.translate(0, -0.1, 0);
  const sp = sheetG.attributes.position; for (let i = 0; i < sp.count; i++) sp.setZ(i, Math.sin(-sp.getY(i) * 12) * 0.006);
  sheetG.computeVertexNormals();
  const sheet = add(sheetG, new THREE.MeshStandardMaterial({ color: 0xfbfbf8, roughness: 0.95, side: THREE.DoubleSide }), hx - 0.137, 0.72, TOILET.z + 0.35); sheet.rotation.y = -Math.PI / 2;
  W.updaters.push((dt, t) => { sheet.rotation.z = Math.sin(t * 1.7) * 0.03; });
  // 대걸레 양동이 구석
  const bucket = add(new THREE.CylinderGeometry(0.2, 0.17, 0.32, 24), P({ color: 0xf2c200, roughness: 0.4 }), px + nSt * stallW + 0.55, 0.16, ROOM.z0 + 0.5);
  add(new THREE.CylinderGeometry(0.015, 0.015, 1.5, 8), new THREE.MeshStandardMaterial({ color: 0x8a6a40 }), bucket.position.x + 0.05, 0.75, bucket.position.z, scene).rotation.z = 0.15;
  col(px + nSt * stallW, ROOM.z0, ROOM.x1, ROOM.z0 + 0.8);

  // ---------- 세면대 + 거울 (변기 왼쪽) ----------
  const SX = TOILET.x - 1.95;
  const S = grp(SX, 0, ROOM.z0);
  add(new THREE.LatheGeometry([[0.11, 0], [0.075, 0.05], [0.058, 0.4], [0.075, 0.62], [0.13, 0.7]].map(p => new THREE.Vector2(...p)), 40), porcelain, 0, 0, 0.24, S);
  const basin = add(new THREE.LatheGeometry([[0.001, 0.66], [0.12, 0.665], [0.22, 0.74], [0.255, 0.835], [0.25, 0.86], [0.228, 0.858], [0.205, 0.8], [0.12, 0.745], [0.04, 0.725], [0.001, 0.72]].map(p => new THREE.Vector2(...p)), 56), P({ color: 0xf6f6f3, roughness: 0.1, clearcoat: 1, side: THREE.DoubleSide }), 0, 0, 0.27, S);
  basin.scale.set(1.25, 1, 0.82);
  add(roundedBox(0.66, 0.12, 0.08, 0.02), porcelain, 0, 0.9, 0.05, S);
  add(new THREE.CylinderGeometry(0.022, 0.026, 0.12, 20), chrome, 0, 0.92, 0.1, S);
  const spout = add(new THREE.TorusGeometry(0.06, 0.013, 12, 24, Math.PI / 2), chrome, 0, 0.98, 0.16, S); spout.rotation.y = -Math.PI / 2;
  for (const s of [-1, 1]) { add(new THREE.CylinderGeometry(0.018, 0.022, 0.05, 16), chrome, s * 0.11, 0.9, 0.1, S); add(box(0.07, 0.012, 0.012), chrome, s * 0.11, 0.93, 0.1, S); }
  add(new THREE.CircleGeometry(0.018, 16), chrome, 0, 0.73, 0.27, S, { cast: false }).rotation.x = -Math.PI / 2;
  col(SX - 0.34, ROOM.z0, SX + 0.34, ROOM.z0 + 0.52);
  const mirror = new Mirror(0.86, 1.05, q.mirror); mirror.position.set(SX, 1.62, ROOM.z0 + 0.025); scene.add(mirror); W.mirror = mirror;
  for (const [w, h, x, y] of [[0.96, 0.05, 0, 0.55], [0.96, 0.05, 0, -0.55], [0.05, 1.15, 0.455, 0], [0.05, 1.15, -0.455, 0]]) add(box(w, h, 0.04), brushed, SX + x, 1.62 + y, ROOM.z0 + 0.03);
  add(box(0.7, 0.05, 0.08), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff4e0, emissiveIntensity: 0.9 }), SX, 2.24, ROOM.z0 + 0.06, scene, { cast: false });
  const vl = new THREE.PointLight(0xfff0dd, 2, 3, 2); vl.position.set(SX, 2.1, ROOM.z0 + 0.4); scene.add(vl);
  // 비누, 핸드드라이어, 쓰레기통
  add(roundedBox(0.09, 0.16, 0.07, 0.02), P({ color: 0xffffff, roughness: 0.3, clearcoat: 1 }), SX + 0.6, 1.25, ROOM.z0 + 0.04);
  add(new THREE.CylinderGeometry(0.03, 0.03, 0.05, 16), P({ color: 0x55c2a0, transmission: 0, roughness: 0.2 }), SX + 0.6, 1.2, ROOM.z0 + 0.07);
  add(roundedBox(0.3, 0.26, 0.18, 0.06), P({ color: 0xe9ebec, roughness: 0.3, clearcoat: 0.8 }), SX - 0.95, 1.2, ROOM.z0 + 0.1);
  add(new THREE.CylinderGeometry(0.035, 0.04, 0.05, 16), chrome, SX - 0.95, 1.05, ROOM.z0 + 0.12);
  add(new THREE.CylinderGeometry(0.18, 0.16, 0.6, 32, 1, true), brushed, SX - 0.95, 0.3, ROOM.z0 + 0.35).material.side = THREE.DoubleSide;
  add(new THREE.CylinderGeometry(0.19, 0.19, 0.04, 32), brushed, SX - 0.95, 0.61, ROOM.z0 + 0.35);
  col(SX - 1.15, ROOM.z0, SX - 0.75, ROOM.z0 + 0.55);

  // ---------- 미끄럼 주의 표지판 ----------
  const wet = grp(TOILET.x - 0.6, 0, -1.9); wet.rotation.y = 0.4;
  const wetTex = TX.labelTexture('⚠ 미끄럼 주의', { bg: '#ffcc00', fg: '#222', size: 30, w: 256, h: 300, radius: 20 });
  for (const s of [-1, 1]) { const pnl = add(box(0.3, 0.6, 0.015), P({ color: 0xffcc00, map: wetTex, roughness: 0.4, clearcoat: 0.5 }), 0, 0.3, s * 0.08, wet); pnl.rotation.x = s * 0.22; if (s < 0) pnl.rotation.y = Math.PI; }
  col(wet.position.x - 0.22, wet.position.z - 0.22, wet.position.x + 0.22, wet.position.z + 0.22);

  // ---------- 출입문 (잠김) ----------
  const D = grp(ROOM.x1 - 0.03, 0, DOOR.z); D.rotation.y = -Math.PI / 2;
  const doorWood = TX.wood({ planks: 1, base: [120, 78, 48], seed: 31, gap: false });
  add(box(1.0, 2.1, 0.05), new THREE.MeshStandardMaterial({ map: doorWood.map, normalMap: doorWood.normalMap, roughness: 0.55 }), 0, 1.05, 0, D);
  for (const [w, h, x, y] of [[1.16, 0.08, 0, 2.14], [0.08, 2.14, 0.54, 1.07], [0.08, 2.14, -0.54, 1.07]]) add(box(w, h, 0.09), white, x, y, 0.01, D);
  add(box(0.14, 0.022, 0.03), chrome, -0.33, 1.0, 0.05, D); add(new THREE.CylinderGeometry(0.03, 0.03, 0.02, 20), chrome, -0.38, 1.0, 0.035, D).rotation.x = Math.PI / 2;
  add(new THREE.PlaneGeometry(0.34, 0.11), new THREE.MeshStandardMaterial({ map: TX.labelTexture('🔒 잠김', { bg: '#b71c1c', size: 46, w: 256, h: 84 }), emissive: 0x401010 }), -0.36, 1.25, 0.03, D, { cast: false });
  add(new THREE.PlaneGeometry(0.5, 0.18), new THREE.MeshBasicMaterial({ map: TX.labelTexture('EXIT 출구', { bg: '#0c8a3c', size: 44, w: 256, h: 92, radius: 8 }), color: 0xbbbbbb }), 0, 2.4, 0.05, D, { cast: false });
  W.door = new V3(ROOM.x1 - 0.6, 0, DOOR.z);

  // ---------- 똥 상점 (화장실 왼쪽) ----------
  const turf = TX.grass();
  const mat = add(new THREE.PlaneGeometry(7.6, 4.2), rep(turf, 5, 3, { roughness: 0.95 }), -8.9, 0.006, ROOM.z0 + 2.1, scene, { cast: false }); mat.rotation.x = -Math.PI / 2;
  const daisyW = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 }), daisyY = new THREE.MeshStandardMaterial({ color: 0xffb300 });
  const R = TX.rng(77);
  for (let i = 0; i < 26; i++) {
    const x = -12.4 + R() * 7.2, z = ROOM.z0 + 0.3 + R() * 3.8; if (Math.abs(x - SHOP.x) < 1.5 && z < ROOM.z0 + 1.3) continue;
    const d = add(new THREE.CircleGeometry(0.035, 8), daisyW, x, 0.012, z, scene, { cast: false }); d.rotation.x = -Math.PI / 2;
    add(new THREE.CircleGeometry(0.013, 8), daisyY, x, 0.014, z, scene, { cast: false }).rotation.x = -Math.PI / 2;
  }
  const S2 = grp(SHOP.x, 0, SHOP.z);
  const plank = TX.wood({ planks: 6, base: [184, 124, 70], seed: 12 });
  const woodM = new THREE.MeshStandardMaterial({ map: plank.map, normalMap: plank.normalMap, roughness: 0.75 });
  const topWood = TX.wood({ planks: 2, base: [200, 140, 82], seed: 14 });
  const woodTop = new THREE.MeshStandardMaterial({ map: topWood.map, normalMap: topWood.normalMap, roughness: 0.6 });
  const darkWood = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.7 });
  add(box(2.3, 0.92, 0.72), woodM, 0, 0.5, 0, S2);
  add(roundedBox(2.6, 0.075, 0.95, 0.02), woodTop, 0, 0.995, 0.06, S2);
  for (const [x, z] of [[-1.05, 0.3], [1.05, 0.3], [-1.05, -0.3], [1.05, -0.3]]) add(box(0.12, 0.06, 0.12), darkWood, x, 0.03, z, S2);
  for (const s of [-1, 1]) add(box(0.11, 2.75, 0.11), new THREE.MeshStandardMaterial({ color: 0x8b5a2b, map: plank.map, roughness: 0.7 }), s * 1.13, 1.375, -0.28, S2);
  const signM = new THREE.MeshStandardMaterial({ map: TX.signTexture('똥 삽니다'), roughness: 0.6 });
  add(box(3.0, 0.78, 0.09), [woodM, woodM, woodM, woodM, signM, woodM], 0, 2.62, -0.24, S2);
  // 전구 줄
  const bulbs = [];
  const wire = new THREE.CatmullRomCurve3([new V3(-1.4, 2.22, -0.18), new V3(-0.7, 2.06, -0.15), new V3(0, 2.02, -0.14), new V3(0.7, 2.06, -0.15), new V3(1.4, 2.22, -0.18)]);
  add(new THREE.TubeGeometry(wire, 40, 0.006, 6), new THREE.MeshStandardMaterial({ color: 0x222222 }), 0, 0, 0, S2, { cast: false });
  for (let i = 0; i <= 11; i++) {
    const p = wire.getPoint(i / 11);
    const b = add(new THREE.SphereGeometry(0.03, 12, 8), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: [0xffb040, 0xff6080, 0x80d0ff, 0xa0ff70][i % 4], emissiveIntensity: 3 }), p.x, p.y - 0.04, p.z, S2, { cast: false });
    bulbs.push(b);
  }
  const shopGlow = new THREE.PointLight(0xffc070, 4, 5, 2); shopGlow.position.set(0, 1.9, 0.6); S2.add(shopGlow);
  W.updaters.push((dt, t) => bulbs.forEach((b, i) => { b.material.emissiveIntensity = 2.2 + Math.sin(t * 3 + i * 1.3) * 1.2; }));
  // 가랜드 깃발
  const flagCols = [0x7ac943, 0xff6fa5, 0xffd23a, 0x9b6bff, 0x40c4ff];
  const flagShape = new THREE.Shape(); flagShape.moveTo(-0.08, 0); flagShape.lineTo(0.08, 0); flagShape.lineTo(0, -0.17); flagShape.closePath();
  const flagGeo = new THREE.ShapeGeometry(flagShape), flags = [];
  for (let i = 0; i < 12; i++) {
    const x = -1.05 + i * 0.19, y = 0.93 - Math.sin((i / 11) * Math.PI) * 0.06;
    const f = add(flagGeo, new THREE.MeshStandardMaterial({ color: flagCols[i % 5], roughness: 0.9, side: THREE.DoubleSide }), x, y, 0.4, S2);
    flags.push(f);
  }
  W.updaters.push((dt, t) => flags.forEach((f, i) => { f.rotation.x = Math.sin(t * 2 + i) * 0.12; }));
  // 카운터 위: 동전 유리병, 진열된 금똥/무지개똥, 종
  const jar = add(new THREE.CylinderGeometry(0.13, 0.12, 0.3, 32, 1, true), P({ color: 0xffffff, roughness: 0.02, transparent: true, opacity: 0.22, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false }), -0.75, 1.18, 0.12, S2, { cast: false });
  jar.renderOrder = 3;
  add(new THREE.CylinderGeometry(0.135, 0.135, 0.03, 32), darkWood, -0.75, 1.345, 0.12, S2);
  const coinM = P({ color: 0xffc23a, metalness: 1, roughness: 0.25 });
  for (let i = 0; i < 26; i++) { const c = add(new THREE.CylinderGeometry(0.03, 0.03, 0.008, 16), coinM, -0.75 + (R() - 0.5) * 0.17, 1.04 + (i / 26) * 0.14 + R() * 0.02, 0.12 + (R() - 0.5) * 0.17, S2); c.rotation.set(R() * 0.8, 0, R() * 0.8); }
  add(roundedBox(0.4, 0.06, 0.3, 0.025), P({ color: 0x8b1020, roughness: 0.7, sheen: 1, sheenColor: 0xff5060 }), 0.08, 1.06, 0.12, S2);
  const gp = makePoopMesh('gold', 7); gp.scale.setScalar(0.2); gp.position.set(0.08, 1.09, 0.12); S2.add(gp);
  const rp = makePoopMesh('rainbow', 3); rp.scale.setScalar(0.14); rp.position.set(0.5, 1.035, 0.2); S2.add(rp);
  W.updaters.push((dt) => { gp.rotation.y += dt * 0.8; rp.rotation.y -= dt * 0.6; });
  add(new THREE.SphereGeometry(0.06, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), coinM, 0.9, 1.035, 0.25, S2);
  add(new THREE.SphereGeometry(0.012, 12, 8), coinM, 0.9, 1.1, 0.25, S2);
  col(SHOP.x - 1.35, ROOM.z0, SHOP.x + 1.35, SHOP.z + 0.55);
  // 똥 상자들 (레몬 상자처럼)
  const crateWood = TX.wood({ planks: 3, base: [190, 140, 85], seed: 41 });
  const crateM = new THREE.MeshStandardMaterial({ map: crateWood.map, normalMap: crateWood.normalMap, roughness: 0.8 });
  const crate = (x, y, z, ry, fill) => {
    const c = grp(x, y, z); c.rotation.y = ry;
    add(box(0.72, 0.03, 0.5), crateM, 0, 0.02, 0, c);
    for (const s of [-1, 1]) { add(box(0.72, 0.36, 0.03), crateM, 0, 0.2, s * 0.235, c); add(box(0.03, 0.36, 0.5), crateM, s * 0.345, 0.2, 0, c); }
    if (fill) for (let i = 0; i < 9; i++) { const p = makePoopMesh('normal', i + 2); p.scale.setScalar(0.13 + R() * 0.04); p.position.set(-0.24 + (i % 3) * 0.24 + (R() - 0.5) * 0.05, 0.25 + R() * 0.04, -0.14 + ((i / 3) | 0) * 0.14); p.rotation.set((R() - 0.5) * 0.4, R() * 6, (R() - 0.5) * 0.4); c.add(p); }
  };
  crate(-11.75, 0, ROOM.z0 + 0.6, 0.05, false); crate(-11.75, 0.38, ROOM.z0 + 0.62, -0.08, true);
  crate(-11.1, 0, ROOM.z0 + 1.35, 0.25, true); crate(-11.95, 0, ROOM.z0 + 1.45, -0.15, true);
  col(-12.45, ROOM.z0, -10.65, ROOM.z0 + 1.85);
  // 가격표 입간판 (FRESH 자리)
  const B = grp(-5.75, 0, -2.75); B.rotation.y = -0.45;
  const boardM = new THREE.MeshStandardMaterial({ map: TX.priceBoardTexture(TYPE_ORDER.map(k => POOP_TYPES[k])), roughness: 0.7 });
  const frameM = new THREE.MeshStandardMaterial({ color: 0xa0522d, roughness: 0.6 });
  for (const s of [1, -1]) {
    const pg = grp(0, 0.47, s * 0.11, B); pg.rotation.x = s * 0.2;
    add(box(0.66, 0.95, 0.03), frameM, 0, 0, 0, pg);
    if (s > 0) add(new THREE.PlaneGeometry(0.58, 0.82), boardM, 0, 0, 0.017, pg, { cast: false });
  }
  col(-6.15, -3.15, -5.35, -2.35);
  // 화분
  const plant = (x, z, sc = 1) => {
    const g = grp(x, 0, z); g.scale.setScalar(sc);
    add(new THREE.CylinderGeometry(0.2, 0.15, 0.36, 24), new THREE.MeshStandardMaterial({ color: 0xb5562e, roughness: 0.8 }), 0, 0.18, 0, g);
    add(new THREE.CylinderGeometry(0.19, 0.19, 0.02, 24), new THREE.MeshStandardMaterial({ color: 0x3a2a1a }), 0, 0.35, 0, g);
    add(new THREE.CylinderGeometry(0.02, 0.03, 0.8, 8), darkWood, 0, 0.75, 0, g);
    const leaf = new THREE.MeshStandardMaterial({ color: 0x2f7a32, roughness: 0.6, flatShading: true });
    for (let i = 0; i < 6; i++) add(new THREE.IcosahedronGeometry(0.2 + R() * 0.08, 1), leaf, (R() - 0.5) * 0.35, 1.0 + R() * 0.45, (R() - 0.5) * 0.35, g);
    col(x - 0.25 * sc, z - 0.25 * sc, x + 0.25 * sc, z + 0.25 * sc);
  };
  plant(-12.4, -0.6); plant(-4.9, ROOM.z0 + 0.4, 0.9); plant(7.4, 3.6, 1.1);
  // 벤치 (화장실 앞 대기 의자)
  const bench = grp(7.35, 0, -1.6); bench.rotation.y = -Math.PI / 2;
  add(roundedBox(1.6, 0.06, 0.42, 0.02), woodTop, 0, 0.45, 0, bench);
  for (const s of [-1, 1]) add(box(0.05, 0.45, 0.38), brushed, s * 0.7, 0.225, 0, bench);
  col(7.1, -2.45, 7.6, -0.75);

  W.dogPos = new V3(DOG.x, 0, DOG.z);
  W.update = (dt, t) => W.updaters.forEach(f => f(dt, t));
  return W;
}
