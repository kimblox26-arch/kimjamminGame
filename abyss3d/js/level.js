// 2D 타일 지도(abyss 던전 생성기)를 3D 공간으로 쌓는다: 벽·바닥·천장·기둥·물·용암·가시·화로·조명
import * as THREE from 'three';
import { TS, TILE } from '../../abyss/js/world.js';
import { biomeTextures, toTex, glow, sign } from './textures.js';

export const U = 2 / TS;          // 픽셀 → 미터 (타일 하나 = 2m)
export const WALL_H = 3;
const T = TILE;
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S1 = new THREE.Vector3(1, 1, 1);
const Q_UP = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
const Q_DOWN = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0));
const Q_ID = new THREE.Quaternion();
const GLOW_FIRE = glow(255, 150, 60), GLOW_BULB = glow(255, 230, 170), GLOW_EXIT = glow(80, 255, 120);
const hash = (x, y) => { let h = (x * 374761393 + y * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

export function buildLevel(L, biome, opts = {}) {
  const tex = biomeTextures(biome);
  const root = new THREE.Group();
  const owned = { geo: [], mat: [] };
  const mat = (m) => { owned.mat.push(m); return m; };
  const geo = (g) => { owned.geo.push(g); return g; };
  const lam = (map, extra = {}) => mat(new THREE.MeshLambertMaterial({ map, ...extra }));
  const shadows = !!opts.shadows;

  const W = { w0: [], w1: [], blood: [] }, graf = tex.graffiti.map(() => []);
  const F = { floor: [], blood: [], moss: [], rubble: [], carpet: [], water: [], lava: [], pit: [] };
  const ceil = [], pillars = [], drums = [], spikes = [];
  const isOpen = t => t !== T.WALL && t !== T.VOID;
  for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {
    const t = L.get(x, y);
    if (t === T.VOID) continue;
    const h = hash(x, y);
    if (t === T.WALL) {
      if (!(isOpen(L.get(x + 1, y)) || isOpen(L.get(x - 1, y)) || isOpen(L.get(x, y + 1)) || isOpen(L.get(x, y - 1)))) continue;
      if (h < 0.022) graf[Math.floor(hash(y, x) * graf.length)].push([x, y]);
      else if (h < 0.12) W.blood.push([x, y]);
      else (h < 0.56 ? W.w0 : W.w1).push([x, y]);
      continue;
    }
    ceil.push([x, y]);
    switch (t) {
      case T.GRASS: F.moss.push([x, y]); break;
      case T.RUBBLE: F.rubble.push([x, y]); break;
      case T.CARPET: F.carpet.push([x, y]); break;
      case T.WATER: F.water.push([x, y]); break;
      case T.LAVA: F.lava.push([x, y]); break;
      case T.PIT: F.pit.push([x, y]); break;
      default: (h < 0.06 ? F.blood : F.floor).push([x, y]);
    }
    if (t === T.PILLAR) pillars.push([x, y]);
    if (t === T.BRAZIER) drums.push([x, y]);
    if (t === T.SPIKES) spikes.push([x, y]);
  }

  const add = (m, cast = false) => { m.castShadow = shadows && cast; m.receiveShadow = shadows; root.add(m); return m; };
  const instanced = (g, m, list, place, cast) => {
    if (!list.length) return null;
    const im = new THREE.InstancedMesh(g, m, list.length);
    list.forEach((it, i) => { place(it); im.setMatrixAt(i, M); });
    im.instanceMatrix.needsUpdate = true;
    im.computeBoundingSphere();
    return add(im, cast);
  };
  const boxG = geo(new THREE.BoxGeometry(2, WALL_H, 2));
  const wallAt = ([x, y]) => M.compose(P.set(x * 2 + 1, WALL_H / 2, y * 2 + 1), Q_ID, S1);
  instanced(boxG, lam(tex.wall[0]), W.w0, wallAt, true);
  instanced(boxG, lam(tex.wall[1]), W.w1, wallAt, true);
  instanced(boxG, lam(tex.wallBlood), W.blood, wallAt, true);
  graf.forEach((list, i) => instanced(boxG, lam(tex.graffiti[i]), list, wallAt, true));

  const planeG = geo(new THREE.PlaneGeometry(2, 2));
  const floorAt = yy => ([x, y]) => M.compose(P.set(x * 2 + 1, yy, y * 2 + 1), Q_UP, S1);
  instanced(planeG, lam(tex.floor), F.floor, floorAt(0));
  instanced(planeG, lam(tex.floorBlood), F.blood, floorAt(0));
  instanced(planeG, lam(tex.moss), F.moss, floorAt(0));
  instanced(planeG, lam(tex.rubble), F.rubble, floorAt(0));
  instanced(planeG, lam(tex.carpet), F.carpet, floorAt(0));
  const waterM = lam(tex.water, { transparent: true, opacity: 0.88, emissive: 0x05080a });
  instanced(planeG, waterM, F.water, floorAt(-0.1));
  const lavaM = mat(new THREE.MeshBasicMaterial({ map: tex.lava, color: 0xffffff }));
  instanced(planeG, lavaM, F.lava, floorAt(-0.15));
  instanced(planeG, mat(new THREE.MeshBasicMaterial({ color: 0x000000 })), F.pit, floorAt(-0.02));
  instanced(planeG, lam(tex.ceil), ceil, ([x, y]) => M.compose(P.set(x * 2 + 1, WALL_H, y * 2 + 1), Q_DOWN, S1));
  instanced(geo(new THREE.BoxGeometry(1.5, WALL_H, 1.5)), lam(tex.pillar), pillars, wallAt, true);

  // 가시 함정 (한 덩어리로 위아래 움직임)
  const spikeList = [];
  for (const [x, y] of spikes) for (let k = 0; k < 5; k++) spikeList.push([x * 2 + 0.4 + (k % 3) * 0.6, y * 2 + 0.5 + Math.floor(k / 3) * 1 + (k % 2) * 0.2]);
  const spikeMesh = instanced(geo(new THREE.ConeGeometry(0.09, 0.55, 4)), lam(null, { color: 0x9a9aa2 }), spikeList, ([x, z]) => M.compose(P.set(x, 0.27, z), Q_ID, S1), true);

  // 조명 목록: 화로(불), 매달린 전구, 출구
  const lamps = [];
  const rustM = lam(tex.rust);
  const drumG = geo(new THREE.CylinderGeometry(0.38, 0.38, 0.9, 10));
  const fireMat = mat(new THREE.SpriteMaterial({ map: GLOW_FIRE, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, transparent: true }));
  const fires = [];
  for (const [x, y] of drums) {
    const d = add(new THREE.Mesh(drumG, rustM), true);
    d.position.set(x * 2 + 1, 0.45, y * 2 + 1);
    const s = new THREE.Sprite(fireMat);
    s.position.set(x * 2 + 1, 1.05, y * 2 + 1); s.scale.set(0.9, 1.1, 1);
    root.add(s); fires.push(s);
    lamps.push({ x: x * 2 + 1, y: 1.4, z: y * 2 + 1, color: 0xff9a4a, power: 9, range: 13, kind: 'fire', ph: Math.random() * 10 });
  }
  // 매달린 전구: 방마다 확률적으로
  const bulbMat = mat(new THREE.MeshBasicMaterial({ color: 0xfff0c0, fog: false }));
  const bulbG = geo(new THREE.SphereGeometry(0.09, 6, 5));
  const cordM = mat(new THREE.LineBasicMaterial({ color: 0x111111 }));
  const bulbs = [];
  for (const r of L.rooms) {
    if (r.type !== 'start' && Math.random() > 0.45) continue;
    const x = r.ax * 2 + 1, z = r.ay * 2 + 1, len = 0.6 + Math.random() * 0.5;
    const g = new THREE.Group(); g.position.set(x, WALL_H, z);
    const cg = geo(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -len, 0)]));
    g.add(new THREE.Line(cg, cordM));
    const b = new THREE.Mesh(bulbG, bulbMat); b.position.y = -len; g.add(b);
    const s = new THREE.Sprite(mat(new THREE.SpriteMaterial({ map: GLOW_BULB, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.7 })));
    s.scale.set(0.8, 0.8, 1); s.position.y = -len; g.add(s);
    root.add(g);
    const lamp = { x, y: WALL_H - len, z, color: 0xffe6b0, power: 7, range: 12, kind: Math.random() < 0.35 ? 'broken' : 'bulb', ph: Math.random() * 10, swing: g, bulb: b, glow: s, len };
    lamps.push(lamp); bulbs.push(lamp);
  }
  // 용암 일부가 붉은 빛을 낸다
  for (const [x, y] of F.lava) if (hash(x + 7, y) < 0.15) lamps.push({ x: x * 2 + 1, y: 0.6, z: y * 2 + 1, color: 0xff5a1a, power: 5, range: 9, kind: 'lava', ph: Math.random() * 10 });

  // 조명 풀: 가까운 조명 몇 개에만 실제 PointLight를 배정 (셰이더 재컴파일 방지 위해 개수 고정)
  const pool = [];
  for (let i = 0; i < 6; i++) { const l = new THREE.PointLight(0xffffff, 0, 12, 2); root.add(l); pool.push(l); }
  let assignT = 0, assigned = [];

  const exitParts = [];
  function addExit(tx, ty, label = '▼ 비상구', on = true) {
    const x = tx * 2 + 1, z = ty * 2 + 1;
    const hatch = new THREE.Mesh(planeG, mat(new THREE.MeshBasicMaterial({ map: toTex(sign(label), false) })));
    hatch.position.set(x, 0.02, z); hatch.quaternion.copy(Q_UP); hatch.scale.set(0.8, 0.8, 1);
    const frame = new THREE.Mesh(geo(new THREE.BoxGeometry(1.9, 0.12, 1.9)), lam(null, { color: 0x3a4a3a }));
    frame.position.set(x, 0.0, z);
    const beamM = mat(new THREE.MeshBasicMaterial({ color: 0x3aff6a, transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    const beam = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.5, 0.8, WALL_H, 8, 1, true)), beamM);
    beam.position.set(x, WALL_H / 2, z);
    const sm = mat(new THREE.SpriteMaterial({ map: GLOW_EXIT, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    const s = new THREE.Sprite(sm);
    s.position.set(x, 0.4, z); s.scale.set(2.2, 1.2, 1);
    for (const o of [hatch, frame, beam, s]) { root.add(o); exitParts.push(o); }
    const lamp = { x, y: 1.2, z, color: 0x3aff6a, power: 8, range: 12, kind: 'steady', ph: 0 };
    lamps.push(lamp);
    assignT = 0;
    const set = v => { const c = v ? 0x3aff6a : 0xff3020; beamM.color.setHex(c); sm.color.setHex(v ? 0xffffff : 0xff4020); lamp.color = c; lamp.power = v ? 8 : 4; };
    set(on);
    return { set };
  }

  let t = 0;
  function update(dt, cam) {
    t += dt;
    tex.water.offset.set(t * 0.03, t * 0.02);
    tex.lava.offset.set(t * 0.02, -t * 0.015);
    if (spikeMesh) spikeMesh.position.y = t % 2.4 < 0.9 ? 0 : -0.5;
    for (const f of fires) { const k = 1 + Math.sin(t * 13 + f.position.x) * 0.08 + Math.sin(t * 31 + f.position.z) * 0.05; f.scale.set(0.9 * k, 1.15 * k, 1); }
    for (const b of bulbs) {
      b.swing.rotation.z = Math.sin(t * 0.9 + b.ph) * 0.06;
      b.swing.rotation.x = Math.cos(t * 0.7 + b.ph) * 0.05;
    }
    for (const e of exitParts) if (e.isSprite) e.material.opacity = 0.7 + Math.sin(t * 3) * 0.25;
    if ((assignT -= dt) <= 0) {
      assignT = 0.3;
      assigned = lamps.map(l => [l, (l.x - cam.x) ** 2 + (l.z - cam.z) ** 2]).filter(a => a[1] < 30 * 30).sort((a, b) => a[1] - b[1]).slice(0, pool.length).map(a => a[0]);
    }
    pool.forEach((pl, i) => {
      const l = assigned[i];
      if (!l) { pl.intensity = 0; return; }
      pl.position.set(l.x, l.y, l.z);
      pl.color.setHex(l.color);
      pl.distance = l.range;
      let k = 1;
      if (l.kind === 'fire') k = 0.8 + Math.sin(t * 12 + l.ph) * 0.12 + Math.sin(t * 27 + l.ph) * 0.08;
      else if (l.kind === 'lava') k = 0.75 + Math.sin(t * 2 + l.ph) * 0.25;
      else if (l.kind === 'broken') { const s = Math.sin(t * 7 + l.ph) + Math.sin(t * 23 + l.ph * 3); k = s > 1.2 ? 0 : s > 0.9 ? 0.3 : 1; }
      if (l.bulb) { l.bulb.visible = k > 0.1; l.glow.visible = k > 0.1; }
      pl.intensity = l.power * k;
    });
  }
  function dispose() {
    for (const g of owned.geo) g.dispose();
    for (const m of owned.mat) { if (m.map) m.map.dispose(); m.dispose(); }
    for (const k in tex) { const v = tex[k]; if (Array.isArray(v)) v.forEach(x => x.dispose?.()); else v?.dispose?.(); }
  }
  return { root, tex, lamps, update, addExit, dispose };
}
