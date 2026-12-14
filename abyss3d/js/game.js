// 게임 상태와 규칙: 층 생성, 플레이어 이동, 손전등, 아이템, 상호작용, 공포 연출, 우두머리, 저장
import * as THREE from 'three';
import { TS, TILE, SOLID_P, generateLevel, computeFlow, computeFov, moveBody, nearFloor, lineClear, randomFloorIn } from '../../abyss/js/world.js';
import { floorInfo, LORE, STORY } from '../../abyss/js/content.js';
import { buildLevel, U, WALL_H } from './level.js';
import { play, ambience } from './sound.js';
import { initFx, resetFx, updateFx, particles, addDecal, burst } from './fx.js';
import { initEnemies, clearEnemies, spawnEnemy, updateEnemies, hitEnemy, noise, pickType, TYPES, BOSSES } from './enemies.js';
import { Arsenal, WEAPONS, WEAPON, AMMO, worldModel } from './weapons.js';
import { buildHumanoid, pose } from './humanoid.js';
import { wood, redBarrel, medkit, paper, rust, glow, toTex, sign } from './textures.js';

const M = 1 / U, T = TILE;
export const BIOME_NAME = { crypt: '버려진 지하 묘지', fungal: '곰팡이 핀 하수도', frost: '냉동 저장고', infernal: '소각로', void: '공허' };
const BIOME_MUSIC = { crypt: 41, fungal: 46, frost: 52, infernal: 38, void: 33 };
const SAVE_KEY = 'abyss3d.v1';

export const G = {
  opt: { sens: 1, quality: 0.6, volume: 0.8, shadows: false, fov: 72 },
  enemies: [], corpses: [], props: [], pickups: [],
  input: { mx: 0, my: 0, dx: 0, dy: 0, fire: false, firePressed: false, aim: false, sprint: false },
  save: { best: 0, bestScore: 0, story: 0, runs: 0 },
  ui: {},
};

export function loadSave() {
  try { Object.assign(G.save, JSON.parse(localStorage.getItem(SAVE_KEY) || '{}')); } catch { /* 손상된 저장 무시 */ }
  if (G.save.opt) Object.assign(G.opt, G.save.opt);
}
export function writeSave() {
  G.save.opt = G.opt;
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(G.save)); } catch { /* 저장 불가 */ }
}

// ───────── 초기화 (장면, 손전등) ─────────
export function initGame(scene, cam) {
  G.scene = scene; G.cam = cam;
  G.amb = new THREE.AmbientLight(0x2a2630, 1.2); scene.add(G.amb);
  G.hemi = new THREE.HemisphereLight(0x3a3448, 0x0a0806, 0.6); scene.add(G.hemi);
  G.torch = new THREE.SpotLight(0xfff2d8, 40, 28, 0.5, 0.55, 1.6);
  G.torch.position.set(0.15, -0.1, 0.1);
  cam.add(G.torch);
  G.torch.target.position.set(0, 0, -5); cam.add(G.torch.target);
  G.torch.shadow.mapSize.set(512, 512); G.torch.shadow.camera.near = 0.3; G.torch.shadow.bias = -0.002;
  G.muzzleLight = new THREE.PointLight(0xffb050, 0, 10, 1.5); scene.add(G.muzzleLight);
  G.blastLight = new THREE.PointLight(0xff8030, 0, 16, 1.5); scene.add(G.blastLight);
  scene.add(cam);
  scene.fog = new THREE.FogExp2(0x050406, 0.075);
  scene.background = new THREE.Color(0x020203);
  initFx(scene);
  initEnemies(scene);
  G.arsenal = new Arsenal(G);
}

export function newRun() {
  G.p = { x: 0, y: 0, r: 6, a: 0, pitch: 0, vx: 0, vy: 0, hp: 100, maxHp: 100, armor: 0, stamina: 1, sprinting: false, dead: false, bob: 0, stepT: 0, rec: 0, healT: 0, burnT: 0, spikeT: 0, knx: 0, kny: 0 };
  G.inv = { owned: { sword: true, pistol: true }, mags: { pistol: 12 }, ammo: { '9mm': 48, shell: 0, '762': 0, belt: 0 }, medkits: 1, batteries: 1, notes: [] };
  for (const w of WEAPONS) if (w.mag && G.inv.mags[w.id] == null) G.inv.mags[w.id] = 0;
  G.stats = { kills: 0, heads: 0, shots: 0, score: 0, time: 0, floors: 0, bosses: 0 };
  G.flashOn = true; G.battery = 100;
  G.won = false;
  G.save.runs++;
  G.arsenal.reset(); G.arsenal.cur = null;
  G.arsenal.select('pistol', true);
  enterFloor(1);
}

// ───────── 층 ─────────
function clearFloor() {
  if (G.lv) { G.scene.remove(G.lv.root); G.lv.dispose(); G.lv = null; }
  clearEnemies(G);
  for (const pr of G.props) G.scene.remove(pr.mesh);
  for (const pk of G.pickups) G.scene.remove(pk.mesh);
  if (G.ghost) { G.scene.remove(G.ghost.h.root); G.ghost = null; }
  G.props = []; G.pickups = []; G.boss = null; G.bossAwake = false;
  resetFx();
}
export function enterFloor(n) {
  clearFloor();
  G.floor = n;
  G.info = floorInfo(n);
  let L = null;
  for (let k = 0; k < 50 && !L; k++) L = generateLevel(G.info);
  G.L = L;
  G.lv = buildLevel(L, G.info.biome, { shadows: G.opt.shadows });
  G.scene.add(G.lv.root);
  const pal = G.lv.tex.pal;
  G.scene.fog.color.setHex(pal.fog);
  G.scene.fog.density = n > 20 ? 0.085 : 0.07 + G.info.act * 0.003;
  G.amb.color.setHex(pal.amb);
  const p = G.p;
  p.x = L.start.ax * TS + TS / 2; p.y = L.start.ay * TS + TS / 2;
  p.vx = p.vy = 0; p.pitch = 0;
  // 시작 방에서 가장 열린 방향을 바라본다
  let best = 0, ba = 0;
  for (let a = 0; a < 6.28; a += 0.4) { let d = 0; while (d < 12 && !SOLID_P[L.at(p.x + Math.cos(a) * d * TS, p.y + Math.sin(a) * d * TS)]) d++; if (d > best) { best = d; ba = a; } }
  p.a = ba;
  G.flowT = 0; G.fovT = 0;
  G.exit = null;
  G.scareT = 20 + Math.random() * 20;
  G.floorT = 0;
  // 배치
  for (const s of L.spawns) {
    const x = s.x * TS + TS / 2, y = s.y * TS + TS / 2;
    switch (s.type) {
      case 'enemy': if (Math.random() < Math.min(0.85, 0.45 + n * 0.03)) spawnEnemy(G, pickType(n), x, y); break;
      case 'chest': addProp('chest', x, y); break;
      case 'barrel': addProp(Math.random() < 0.5 ? 'crate' : 'cabinet', x, y); break;
      case 'xbarrel': addProp('xbarrel', x, y); break;
      case 'shrine': addProp('aid', x, y); break;
      case 'shop': addProp('locker', x, y); break;
      case 'lore': addProp('note', x, y); break;
      case 'boss': if (G.info.boss && !G.boss) spawnBoss(x, y); break;
    }
  }
  // 층이 깊어질수록 추가 몬스터
  const extra = Math.floor(n * 0.8) + 2;
  const rooms = L.rooms.filter(r => r.type === 'combat');
  for (let i = 0; i < extra && rooms.length; i++) {
    const r = rooms[Math.floor(Math.random() * rooms.length)], s = randomFloorIn(L, r);
    if (s && Math.hypot(s.x - p.x, s.y - p.y) > 12 * M) spawnEnemy(G, pickType(n), s.x, s.y);
  }
  // 한 층의 몬스터 수 상한
  const cap = Math.min(70, 24 + n * 2);
  while (G.enemies.filter(e => !e.def.boss).length > cap) { const i = Math.floor(Math.random() * G.enemies.length), e = G.enemies[i]; if (e.def.boss) continue; e.h.root.parent?.remove(e.h.root); G.enemies.splice(i, 1); }
  // 시작 방 근처의 적은 치운다 (첫 몇 초는 숨 돌릴 틈)
  for (const e of [...G.enemies]) if (!e.def.boss && Math.hypot(e.x - p.x, e.y - p.y) < 9 * M) { G.scene.remove(e.h.root); e.h.root.parent?.remove(e.h.root); G.enemies.splice(G.enemies.indexOf(e), 1); }
  if (G.info.boss && !G.boss && L.bossRoom) spawnBoss(L.bossRoom.ax * TS + TS / 2, L.bossRoom.ay * TS + TS / 2);
  if (!G.info.boss && L.stairs) { G.lv.addExit(L.stairs.x, L.stairs.y); G.exit = { x: L.stairs.x * TS + TS / 2, y: L.stairs.y * TS + TS / 2 }; }
  computeFlow(L, Math.floor(p.x / TS), Math.floor(p.y / TS), 40);
  ambience(BIOME_MUSIC[G.info.biome], true);
  G.stats.floors = Math.max(G.stats.floors, n);
  if (n > G.save.best) { G.save.best = n; writeSave(); }
  G.ui.banner?.(`지하 ${n}층`, BIOME_NAME[G.info.biome] + (G.info.boss ? ' — 무언가 거대한 것이 있다' : ''), 3.5);
  G.ui.floorChanged?.();
}

function spawnBoss(x, y) {
  const def = BOSSES[G.info.biome];
  const e = spawnEnemy(G, null, x, y, { def });
  if (G.floor > 20) { e.hp *= 1.3; e.maxHp *= 1.3; }
  G.boss = e;
}

// ───────── 소품 ─────────
const PROPMAT = {};
function propMat(k) {
  if (PROPMAT[k]) return PROPMAT[k];
  const L = (o) => new THREE.MeshLambertMaterial(o);
  const m = {
    crate: L({ map: toTex(wood(32), false) }),
    chest: L({ color: 0x4a5a3a }),
    chestLid: L({ color: 0x3a4a2e }),
    xbarrel: L({ map: toTex(redBarrel(32), false) }),
    metal: L({ map: toTex(rust(), false) }),
    aid: L({ map: toTex(medkit(32), false) }),
    note: L({ map: toTex(paper('', 32), false), side: THREE.DoubleSide }),
    locker: L({ color: 0x3a4652 }),
    ammo9mm: L({ color: 0x5a6a3a }), ammoshell: L({ color: 0x8a2a1a }), ammo762: L({ color: 0x6a4a2a }), ammobelt: L({ color: 0x2a3a2a }),
    battery: L({ color: 0xd8b020 }), armor: L({ color: 0x2a3448 }),
    glowY: new THREE.SpriteMaterial({ map: glow(255, 220, 120), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }),
    glowG: new THREE.SpriteMaterial({ map: glow(90, 255, 120), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }),
  };
  Object.assign(PROPMAT, m);
  return PROPMAT[k];
}
const BOXG = new THREE.BoxGeometry(1, 1, 1), CYLG = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);
function addProp(kind, x, y) {
  const g = new THREE.Group(), P = propMat;
  const pr = { kind, x, y, r: 9, h: 1, hp: 30, mesh: g, used: false, dead: false, solid: true };
  const mesh = (geo, m, sx, sy, sz, px = 0, py = 0, pz = 0) => { const o = new THREE.Mesh(geo, m); o.scale.set(sx, sy, sz); o.position.set(px, py, pz); o.castShadow = G.opt.shadows; g.add(o); return o; };
  switch (kind) {
    case 'crate': mesh(BOXG, P('crate'), 0.9, 0.9, 0.9, 0, 0.45); pr.hp = 20; pr.h = 0.9; g.rotation.y = Math.random() * 6; break;
    case 'cabinet': mesh(BOXG, P('metal'), 0.8, 1.4, 0.6, 0, 0.7); pr.hp = 45; pr.h = 1.4; g.rotation.y = Math.random() * 6; break;
    case 'chest':
      mesh(BOXG, P('chest'), 1.1, 0.55, 0.7, 0, 0.28); pr.lid = mesh(BOXG, P('chestLid'), 1.12, 0.12, 0.72, 0, 0.6);
      mesh(BOXG, P('metal'), 0.12, 0.1, 0.05, 0, 0.45, 0.36);
      pr.hp = 1e9; pr.h = 0.7; pr.use = '보급 상자 열기'; g.rotation.y = Math.random() < 0.5 ? 0 : Math.PI / 2;
      { const s = new THREE.Sprite(P('glowY')); s.scale.set(1.2, 0.6, 1); s.position.y = 0.4; g.add(s); pr.glow = s; }
      break;
    case 'xbarrel': mesh(CYLG, P('xbarrel'), 0.75, 1.1, 0.75, 0, 0.55); pr.hp = 15; pr.h = 1.1; pr.r = 7; break;
    case 'aid':
      mesh(BOXG, P('locker'), 0.9, 1.6, 0.5, 0, 0.8); mesh(BOXG, P('aid'), 0.6, 0.6, 0.06, 0, 1.1, 0.26);
      pr.hp = 1e9; pr.h = 1.6; pr.use = '구급함 사용 (체력 완전 회복)';
      { const s = new THREE.Sprite(P('glowG')); s.scale.set(1.4, 1.4, 1); s.position.set(0, 1.1, 0.3); g.add(s); pr.glow = s; }
      break;
    case 'locker':
      mesh(BOXG, P('locker'), 1.2, 2.0, 0.6, 0, 1.0); mesh(BOXG, P('metal'), 1.1, 0.3, 0.05, 0, 1.6, 0.31);
      for (let i = -1; i <= 1; i += 2) mesh(BOXG, P('metal'), 0.03, 1.6, 0.05, i * 0.3, 1.0, 0.31);
      pr.hp = 1e9; pr.h = 2; pr.use = '무기 보관함 열기';
      { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: toTex(sign('ARMORY', '#ffb030'), false), fog: true })); s.scale.set(1, 0.38, 1); s.position.set(0, 2.25, 0); g.add(s); }
      break;
    case 'note':
      { const o = mesh(new THREE.PlaneGeometry(0.4, 0.5), P('note'), 1, 1, 1, 0, 0.02, 0); o.rotation.set(-Math.PI / 2, 0, Math.random() * 6); }
      { const s = new THREE.Sprite(P('glowY')); s.scale.set(0.8, 0.8, 1); s.position.y = 0.15; g.add(s); pr.glow = s; }
      pr.hp = 1e9; pr.h = 0.1; pr.solid = false; pr.use = '쪽지 읽기';
      break;
  }
  // 상자형 소품은 벽 쪽을 등지게
  if (kind === 'aid' || kind === 'locker') {
    const tx = Math.floor(x / TS), ty = Math.floor(y / TS);
    let best = 0;
    for (const [dx, dy, ry] of [[0, 1, Math.PI], [0, -1, 0], [1, 0, -Math.PI / 2], [-1, 0, Math.PI / 2]]) if (G.L.get(tx + dx, ty + dy) === T.WALL) { best = ry; break; }
    g.rotation.y = best;
  }
  g.position.set(x * U, 0, y * U);
  G.scene.add(g);
  G.props.push(pr);
  return pr;
}

// 소품 피해 (상자 부수기, 드럼통 폭발)
G.hitProp = (pr, dmg) => {
  if (pr.dead || pr.hp > 1e8) return;
  pr.hp -= dmg;
  particles(pr.x * U, pr.h * 0.6, pr.y * U, 6, pr.kind === 'crate' ? 0x8a6a40 : 0x888888, 2.5, 2, 0.5);
  play(pr.kind === 'xbarrel' || pr.kind === 'cabinet' ? 'ric' : 'crate', { dist: dist(pr) * U, gap: 60, vol: 0.6 });
  if (pr.hp > 0) return;
  pr.dead = true;
  G.scene.remove(pr.mesh);
  if (pr.kind === 'xbarrel') setTimeout(() => explode(pr.x, pr.y, 4.2, 110), 60);
  else {
    play('crate', { dist: dist(pr) * U, vol: 1.2 });
    particles(pr.x * U, 0.5, pr.y * U, 24, pr.kind === 'crate' ? 0x7a5a30 : 0x666666, 4, 3, 0.8);
    if (Math.random() < 0.55) dropLoot(pr.x, pr.y, 'small');
  }
};
const dist = o => Math.hypot(o.x - G.p.x, o.y - G.p.y);

function explode(x, y, radius, dmg) {
  if (!G.L) return;
  const r = radius * M;
  burst(x * U, 1, y * U, radius * 1.6, 0.35);
  particles(x * U, 0.6, y * U, 60, 0xff8020, 9, 6, 0.7);
  particles(x * U, 0.6, y * U, 30, 0x333333, 5, 4, 1.4);
  addDecal('scorch', x * U, 0, y * U, 'y', 1, radius * 1.1);
  const d = dist({ x, y });
  play('explode', { dist: d * U, vol: 1.6 });
  G.shake(Math.max(0, 1.2 - d * U / 14));
  G.blastT = 0.25; G.blastLight.position.set(x * U, 1.5, y * U);
  noise(G, x, y, 30);
  for (const e of [...G.enemies]) {
    const de = Math.hypot(e.x - x, e.y - y);
    if (de < r + e.r && lineClear(G.L, x, y, e.x, e.y)) {
      const res = hitEnemy(G, e, dmg * (1 - de / (r + e.r) * 0.6) * (e.def.boss ? 0.5 : 1), { dir: [e.x - x, e.y - y], knock: [(e.x - x) / (de + 1), (e.y - y) / (de + 1)], k: 30 });
      G.onHit(res, true);
    }
  }
  if (d < r && lineClear(G.L, x, y, G.p.x, G.p.y)) { G.hurt(dmg * 0.45 * (1 - d / r * 0.6), x, y, 'blast'); G.knock((G.p.x - x) / (d + 1) * 120, (G.p.y - y) / (d + 1) * 120); }
  for (const pr of G.props) if (!pr.dead && pr !== null && Math.hypot(pr.x - x, pr.y - y) < r) G.hitProp(pr, dmg * 0.6);
}

// ───────── 떨어진 아이템 ─────────
function pickupMesh(kind) {
  const g = new THREE.Group(), P = propMat;
  const add = (geo, m, sx, sy, sz, py = 0) => { const o = new THREE.Mesh(geo, m); o.scale.set(sx, sy, sz); o.position.y = py; g.add(o); return o; };
  if (kind.startsWith('ammo:')) { const a = kind.slice(5); add(BOXG, P('ammo' + a), 0.32, 0.2, 0.22); add(BOXG, P('metal'), 0.1, 0.04, 0.05, 0.12); }
  else if (kind === 'medkit') add(BOXG, P('aid'), 0.36, 0.22, 0.26);
  else if (kind === 'battery') { add(CYLG, P('battery'), 0.1, 0.24, 0.1); add(CYLG, P('metal'), 0.05, 0.03, 0.05, 0.13); }
  else if (kind === 'armor') { add(BOXG, P('armor'), 0.45, 0.5, 0.15); add(BOXG, P('armor'), 0.12, 0.1, 0.16, 0.28); }
  else if (kind.startsWith('weapon:')) { const m = worldModel(G.arsenal.models, kind.slice(7)); m.scale.setScalar(2.2); m.rotation.y = Math.PI / 2; g.add(m); }
  const s = new THREE.Sprite(P('glowY')); s.scale.set(0.8, 0.8, 1); g.add(s);
  return g;
}
function addPickup(kind, x, y) {
  const s = nearFloor(G.L, x, y, 0.8 * M, SOLID_P) || { x, y };
  const mesh = pickupMesh(kind);
  mesh.position.set(s.x * U, 0.35, s.y * U);
  G.scene.add(mesh);
  G.pickups.push({ kind, x: s.x, y: s.y, mesh, t: Math.random() * 6 });
}
function nextWeapon() {
  const order = ['shotgun', 'ak', 'sniper', 'minigun'], minF = { shotgun: 1, ak: 2, sniper: 4, minigun: 6 };
  return order.find(id => !G.inv.owned[id] && G.floor >= minF[id] && !G.pickups.some(p => p.kind === 'weapon:' + id));
}
function ammoKind() {
  const owned = WEAPONS.filter(w => G.inv.owned[w.id] && w.ammo);
  // 가장 부족한 탄을 우선
  owned.sort((a, b) => G.inv.ammo[a.ammo] / AMMO[a.ammo].max - G.inv.ammo[b.ammo] / AMMO[b.ammo].max);
  return owned.length ? (Math.random() < 0.7 ? owned[0].ammo : owned[Math.floor(Math.random() * owned.length)].ammo) : '9mm';
}
function dropLoot(x, y, tier) {
  const r = Math.random();
  if (tier === 'small') {
    if (r < 0.55) addPickup('ammo:' + ammoKind(), x, y);
    else if (r < 0.75) addPickup('battery', x, y);
    else if (r < 0.92) addPickup('medkit', x, y);
    else addPickup('armor', x, y);
  } else if (tier === 'chest') {
    const w = nextWeapon();
    if (w && Math.random() < 0.4) addPickup('weapon:' + w, x, y);
    addPickup('ammo:' + ammoKind(), x, y); addPickup('ammo:' + ammoKind(), x, y);
    addPickup(Math.random() < 0.5 ? 'medkit' : 'battery', x, y);
    if (Math.random() < 0.3) addPickup('armor', x, y);
  } else if (tier === 'boss') {
    const w = nextWeapon(); if (w) addPickup('weapon:' + w, x, y);
    for (let i = 0; i < 3; i++) addPickup('ammo:' + ammoKind(), x, y);
    addPickup('medkit', x, y); addPickup('medkit', x, y); addPickup('armor', x, y); addPickup('battery', x, y);
  }
}
function collect(pk) {
  const inv = G.inv, k = pk.kind;
  if (k.startsWith('ammo:')) {
    const a = k.slice(5);
    if (inv.ammo[a] >= AMMO[a].max) return false;
    const n = Math.round(AMMO[a].pick * (0.8 + Math.random() * 0.5));
    inv.ammo[a] = Math.min(AMMO[a].max, inv.ammo[a] + n);
    G.toast(`${AMMO[a].name} 탄약 +${n}`); play('pickup');
  } else if (k === 'medkit') {
    if (inv.medkits >= 5) return false;
    inv.medkits++; G.toast('구급상자 +1  [Q] 사용'); play('pickup');
  } else if (k === 'battery') {
    if (inv.batteries >= 5) return false;
    inv.batteries++; G.toast('건전지 +1'); play('pickup');
    if (G.battery < 30) useBattery();
  } else if (k === 'armor') {
    if (G.p.armor >= 100) return false;
    G.p.armor = Math.min(100, G.p.armor + 50); G.toast('방탄조끼 +50'); play('pickup');
  } else if (k.startsWith('weapon:')) {
    const id = k.slice(7), w = WEAPON[id];
    inv.owned[id] = true;
    if (w.mag) inv.mags[id] = w.mag;
    inv.ammo[w.ammo] = Math.min(AMMO[w.ammo].max, inv.ammo[w.ammo] + AMMO[w.ammo].pick * 2);
    G.ui.banner?.(`${w.name} 획득`, `[${w.slot}] ${w.desc}`, 3);
    play('weapon');
    G.arsenal.select(id);
  }
  return true;
}
function useBattery() {
  if (G.inv.batteries <= 0 || G.battery >= 95) return;
  G.inv.batteries--; G.battery = 100; play('light'); G.toast('손전등 건전지 교체');
}
export function useMedkit() {
  const p = G.p;
  if (G.inv.medkits <= 0 || p.hp >= p.maxHp || p.healT > 0 || p.dead) return;
  G.inv.medkits--; p.healT = 0.8; play('heal');
}

// ───────── 상호작용 ─────────
function interactable() {
  const p = G.p;
  let best = null, bd = 2.2 * M;
  for (const pr of G.props) {
    if (pr.dead || !pr.use || pr.used) continue;
    const d = dist(pr);
    if (d > bd) continue;
    let da = Math.atan2(pr.y - p.y, pr.x - p.x) - p.a; da = Math.atan2(Math.sin(da), Math.cos(da));
    if (Math.abs(da) < 1.0 || d < 0.9 * M) { best = pr; bd = d; }
  }
  if (G.exit && dist(G.exit) < 1.6 * M) return { exit: true, use: G.floor === 20 && !G.won ? '지상으로 나가기' : '비상구로 내려가기' };
  return best;
}
export function interact() {
  const it = interactable();
  if (!it || G.p.dead) return;
  if (it.exit) { descend(); return; }
  const pr = it;
  switch (pr.kind) {
    case 'chest':
      pr.used = true; play('crate', { vol: 1 }); play('pickup');
      pr.lid.position.set(0, 0.75, -0.3); pr.lid.rotation.x = -1.2;
      if (pr.glow) pr.glow.visible = false;
      dropLoot(pr.x, pr.y, 'chest');
      maybeScare('chest');
      break;
    case 'aid':
      if (G.p.hp >= G.p.maxHp) { G.toast('이미 체력이 가득하다'); return; }
      pr.used = true; G.p.hp = G.p.maxHp; play('heal'); G.ui.flash?.('#2aff6a', 0.3);
      if (pr.glow) pr.glow.visible = false;
      G.toast('체력 완전 회복');
      break;
    case 'locker': {
      pr.used = true; play('door'); play('pickup');
      const w = nextWeapon() || ['shotgun', 'ak', 'sniper', 'minigun'].find(id => !G.inv.owned[id]);
      if (w) addPickup('weapon:' + w, pr.x, pr.y);
      for (const ww of WEAPONS) if (G.inv.owned[ww.id] && ww.ammo) G.inv.ammo[ww.ammo] = Math.min(AMMO[ww.ammo].max, G.inv.ammo[ww.ammo] + AMMO[ww.ammo].pick * 2);
      G.toast('보관함: 탄약 보급');
      break;
    }
    case 'note': {
      pr.used = true; G.scene.remove(pr.mesh); pr.dead = true;
      let note;
      if (G.save.story < STORY.length && Math.random() < 0.7) note = STORY[G.save.story++];
      else note = LORE[Math.floor(Math.random() * LORE.length)];
      G.inv.notes.push(note); writeSave();
      play('note');
      G.ui.note?.(note);
      maybeScare('note');
      break;
    }
  }
}
function descend() {
  play('exit');
  G.stats.score += 100 * G.floor;
  if (G.floor === 20 && !G.won) { G.won = true; G.save.wins = (G.save.wins || 0) + 1; writeSave(); G.ui.victory?.(); return; }
  enterFloor(G.floor + 1);
}
export function continueEndless() { enterFloor(21); }

// ───────── 공포 연출 ─────────
function maybeScare(why) {
  if (Math.random() > (why === 'note' ? 0.3 : 0.18) || G.floor < 2) return;
  const p = G.p, a = p.a + Math.PI;
  const s = nearFloor(G.L, p.x + Math.cos(a) * 4 * M, p.y + Math.sin(a) * 4 * M, 2 * M);
  if (!s) return;
  setTimeout(() => {
    if (!G.L || G.p.dead) return;
    play('stinger', { vol: 1.2 });
    const n = 1 + (G.floor > 6 ? 1 : 0);
    for (let i = 0; i < n; i++) spawnEnemy(G, G.floor > 3 && Math.random() < 0.5 ? 'runner' : 'crawler', s.x, s.y, { alert: true });
  }, 700);
}
function scareEvent(dt) {
  if ((G.scareT -= dt) > 0) return;
  G.scareT = 22 + Math.random() * 35;
  const p = G.p, r = Math.random();
  if (r < 0.2) { G.flicker = 1.6; play('static', { vol: 0.8 }); }
  else if (r < 0.38) play('whisper', { pan: Math.random() < 0.5 ? -0.9 : 0.9, vol: 0.9 });
  else if (r < 0.52) play('scream', { dist: 25, vol: 1.2 });
  else if (r < 0.66) { let k = 0; const step = () => { if (k++ < 4 && G.L) { play('step', { dist: 3, pan: 0 }); setTimeout(step, 420); } }; step(); }
  else if (r < 0.78) play('door', { dist: 12, vol: 1 });
  else if (G.floor >= 2) {
    // 복도 끝에 서 있는 형체
    for (let k = 0; k < 20; k++) {
      const a = p.a + (Math.random() - 0.5) * 0.6, d = (11 + Math.random() * 7) * M;
      const x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d;
      if (SOLID_P[G.L.at(x, y)] || !lineClear(G.L, p.x, p.y, x, y)) continue;
      const h = buildHumanoid(TYPES.stalker);
      h.root.rotation.order = 'YXZ';
      h.root.position.set(x * U, 0, y * U); h.root.rotation.y = Math.PI / 2 - Math.atan2(p.y - y, p.x - x);
      pose(h, { mode: 'zombie', walk: 0, move: 0, atk: -1, t: 0, dead: 0 });
      h.armL.rotation.x = 0; h.armR.rotation.x = 0;
      G.scene.add(h.root);
      G.ghost = { h, x, y, t: 2.2 };
      play('stinger', { vol: 0.7 });
      break;
    }
  }
}

// ───────── 플레이어 콜백 ─────────
G.hurt = (dmg, sx, sy, kind) => {
  const p = G.p;
  if (p.dead) return;
  let d = dmg;
  if (p.armor > 0) { const ab = Math.min(p.armor, d * 0.6); p.armor -= ab; d -= ab; }
  p.hp -= d;
  play('hurt', { gap: 120 });
  G.ui.hurt?.(Math.atan2(sy - p.y, sx - p.x) - p.a, Math.min(1, d / 30), kind);
  G.shake(Math.min(0.5, d / 40));
  if (p.hp <= 0) die(kind);
};
G.knock = (kx, ky) => { G.p.knx += kx; G.p.kny += ky; };
G.shake = v => { G.shakeV = Math.max(G.shakeV || 0, v); };
G.toast = (t) => G.ui.toast?.(t);
G.banner = (t, s) => G.ui.banner?.(t, '', s);
G.recoil = (up, side) => { G.p.pitch += up; G.p.a += side; G.p.rec += up; };
G.muzzle = t => { G.muzzleT = t; };
G.eye = () => G.cam.getWorldPosition(new THREE.Vector3());
G.lookDir = () => G.cam.getWorldDirection(new THREE.Vector3());
G.onHit = (r, quiet) => {
  if (!r || r.dmg == null) return;
  G.ui.hitmark?.(r.killed, r.head);
  if (r.head && !quiet) play('head', { gap: 40 });
  else if (!quiet) play('flesh', { gap: 40, vol: 0.7 });
};
G.onKill = e => {
  G.stats.kills++; G.stats.score += e.def.score * (1 + G.floor * 0.1);
  if (Math.random() < (e.def.boss ? 0 : e.def.heavy ? 0.6 : 0.18)) dropLoot(e.x, e.y, 'small');
  if (e.def.boss) {
    G.stats.bosses++;
    G.ui.banner?.(`${e.def.name} 처치`, '비상구가 열렸다', 4);
    dropLoot(e.x, e.y, 'boss');
    const L = G.L, tx = Math.floor(e.x / TS), ty = Math.floor(e.y / TS);
    const s = nearFloor(L, e.x, e.y, 3 * M, SOLID_P) || { x: e.x, y: e.y };
    G.lv.addExit(Math.floor(s.x / TS), Math.floor(s.y / TS));
    G.exit = { x: Math.floor(s.x / TS) * TS + TS / 2, y: Math.floor(s.y / TS) * TS + TS / 2 };
    void tx; void ty;
    for (const m of [...G.enemies]) hitEnemy(G, m, 9999, {});
    ambience(BIOME_MUSIC[G.info.biome], true);
  }
};
function die(kind) {
  const p = G.p;
  p.dead = true; p.hp = 0;
  play('death');
  G.arsenal.reset();
  G.stats.score = Math.round(G.stats.score);
  if (G.stats.score > G.save.bestScore) G.save.bestScore = G.stats.score;
  writeSave();
  G.deathT = 0;
  G.ui.death?.(kind);
}

// ───────── 매 프레임 ─────────
export function update(dt) {
  const p = G.p, L = G.L, inp = G.input;
  G.stats.time += dt; G.floorT += dt;
  if (!p.dead) updatePlayer(dt);
  else { G.deathT += dt; p.pitch += (-0.2 - p.pitch) * dt; }
  G.arsenal.update(dt, p.dead ? { ...inp, fire: false, aim: false } : inp);
  inp.firePressed = false;
  // 추적 흐름장과 지도 시야
  if ((G.flowT -= dt) <= 0) { G.flowT = 0.25; computeFlow(L, Math.floor(p.x / TS), Math.floor(p.y / TS), 40); }
  if ((G.fovT -= dt) <= 0) { G.fovT = 0.2; computeFov(L, Math.floor(p.x / TS), Math.floor(p.y / TS), 9); }
  updateEnemies(G, dt);
  // 우두머리 깨어남
  if (G.boss && !G.bossAwake) {
    const b = G.boss, inRoom = L.bossRoom && L.room[Math.floor(p.y / TS) * L.w + Math.floor(p.x / TS)] === L.bossRoom.idx;
    if (inRoom || b.state !== 'idle' || dist(b) < 12 * M) {
      G.bossAwake = true; b.state = 'chase';
      play('roar', { vol: 1.6 }); G.shake(0.6);
      ambience(BIOME_MUSIC[G.info.biome] - 12, true);
      G.ui.banner?.(b.def.name, '', 3);
    }
  }
  // 아이템 줍기
  for (const pk of G.pickups) {
    pk.t += dt;
    pk.mesh.position.y = 0.35 + Math.sin(pk.t * 2.5) * 0.06;
    pk.mesh.rotation.y += dt * 1.2;
    if (!p.dead && dist(pk) < 1.1 * M && collect(pk)) { pk.got = true; G.scene.remove(pk.mesh); }
  }
  G.pickups = G.pickups.filter(pk => !pk.got);
  for (const pr of G.props) if (pr.glow && pr.glow.visible) pr.glow.material.opacity = 0.5 + Math.sin(G.stats.time * 3 + pr.x) * 0.3;
  // 유령 형체: 다가가거나 시간이 지나면 사라진다
  if (G.ghost) {
    const gh = G.ghost;
    gh.t -= dt;
    if (gh.t <= 0 || dist(gh) < 7 * M) { G.scene.remove(gh.h.root); G.ghost = null; play('static', { vol: 0.4 }); G.flicker = Math.max(G.flicker || 0, 0.3); }
  }
  if (!p.dead) scareEvent(dt);
  updateFx(dt);
  G.lv.update(dt, G.cam.position);
  updateCamera(dt);
  // 프롬프트
  const it = !p.dead && interactable();
  G.ui.prompt?.(it ? `[E] ${it.use}` : '');
}

function updatePlayer(dt) {
  const p = G.p, L = G.L, inp = G.input, ars = G.arsenal;
  // 시점
  const sens = 0.0022 * G.opt.sens * (ars.ads > 0.5 ? (ars.cur === 'sniper' ? 0.25 : 0.6) : 1);
  p.a += inp.dx * sens; p.pitch -= inp.dy * sens;
  // 반동 일부 회복
  const rr = p.rec * Math.min(1, dt * 5); p.rec -= rr; p.pitch -= rr * 0.55;
  p.pitch = Math.max(-1.45, Math.min(1.45, p.pitch));
  inp.dx = inp.dy = 0;
  // 이동
  const tile = L.at(p.x, p.y);
  const fwd = inp.my, side = inp.mx, len = Math.hypot(fwd, side) || 1;
  const wantSprint = inp.sprint && fwd > 0.3 && p.stamina > 0.05 && !(ars.ads > 0.5);
  p.sprinting = wantSprint && (p.sprinting || p.stamina > 0.2);
  let speed = (p.sprinting ? 5.6 : 3.4) * M * ars.slowFactor();
  if (tile === T.WATER) speed *= 0.6;
  const ca = Math.cos(p.a), sa = Math.sin(p.a);
  const tvx = (ca * fwd - sa * side) / Math.max(1, len) * speed, tvy = (sa * fwd + ca * side) / Math.max(1, len) * speed;
  const acc = Math.min(1, dt * 10);
  p.vx += (tvx - p.vx) * acc; p.vy += (tvy - p.vy) * acc;
  p.stamina = Math.max(0, Math.min(1, p.stamina + (p.sprinting ? -dt / 5 : dt / 7)));
  const kx = p.knx * dt * 6, ky = p.kny * dt * 6; p.knx -= kx; p.kny -= ky;
  moveBody(L, p, p.vx * dt + kx, p.vy * dt + ky, SOLID_P);
  for (const pr of G.props) {
    if (pr.dead || !pr.solid) continue;
    const dx = p.x - pr.x, dy = p.y - pr.y, d = Math.hypot(dx, dy), rr2 = p.r + pr.r;
    if (d < rr2 && d > 0.01) { p.x = pr.x + dx / d * rr2; p.y = pr.y + dy / d * rr2; }
  }
  // 발소리
  const sp = Math.hypot(p.vx, p.vy) * U;
  if (sp > 0.5) {
    p.bob += dt * (p.sprinting ? 13 : 9);
    if ((p.stepT -= dt * sp) <= 0) { p.stepT = 1.35; play(tile === T.WATER ? 'water' : 'step', { vol: p.sprinting ? 0.6 : 0.35, gap: 100 }); if (p.sprinting) noise(G, p.x, p.y, 7, true); }
  }
  // 바닥 위험
  if (tile === T.LAVA) { if ((p.burnT -= dt) <= 0) { p.burnT = 0.35; G.hurt(7, p.x, p.y, 'lava'); } }
  if (tile === T.SPIKES && (G.lv && (G.stats.time % 2.4) < 0.9)) { if ((p.spikeT -= dt) <= 0) { p.spikeT = 0.8; G.hurt(12, p.x, p.y, 'spike'); } }
  // 치료
  if (p.healT > 0) { const k = Math.min(p.healT, dt); p.healT -= k; p.hp = Math.min(p.maxHp, p.hp + 50 * k / 0.8); }
  // 손전등
  if (G.flashOn) {
    G.battery = Math.max(0, G.battery - dt * 0.38);
    if (G.battery <= 0 && G.inv.batteries > 0) useBattery();
  }
  if (G.flicker > 0) G.flicker -= dt;
  // 체력이 낮으면 심장 소리
  if (p.hp < 30 && (G.heartT = (G.heartT || 0) - dt) <= 0) { G.heartT = 0.4 + p.hp / 60; play('heart', { vol: 0.9 }); }
}

function updateCamera(dt) {
  const p = G.p, cam = G.cam, ars = G.arsenal;
  const bobK = Math.min(1, Math.hypot(p.vx, p.vy) * U / 3.4) * (1 - ars.ads * 0.8);
  let eyeH = 1.6 + Math.sin(p.bob * 2) * 0.035 * bobK;
  if (p.dead) eyeH = Math.max(0.3, 1.6 - G.deathT * 2.5);
  cam.position.set(p.x * U, eyeH, p.y * U);
  G.shakeV = Math.max(0, (G.shakeV || 0) - dt * 2);
  const sh = G.shakeV * G.shakeV * 0.08;
  cam.rotation.set(p.pitch + (Math.random() - 0.5) * sh, -p.a - Math.PI / 2 + (Math.random() - 0.5) * sh, p.dead ? Math.min(1.2, G.deathT * 2) : Math.sin(p.bob) * 0.006 * bobK, 'YXZ');
  // 시야각 (조준)
  const w = ars.w, zoom = w?.zoom && ars.ads > 0.9 ? w.zoom : 1 + ars.ads * 0.25;
  const fov = G.opt.fov / zoom * (p.sprinting ? 1.06 : 1);
  if (Math.abs(cam.fov - fov) > 0.05) { cam.fov += (fov - cam.fov) * Math.min(1, dt * 14); cam.updateProjectionMatrix(); }
  // 손전등 밝기: 건전지, 깜빡임
  let k = G.flashOn ? 1 : 0;
  if (G.flashOn && G.battery < 20) k *= 0.35 + G.battery / 20 * 0.65 - (Math.random() < 0.04 ? 0.4 : 0);
  if (G.flashOn && G.battery <= 0) k = 0.08;
  if (G.flicker > 0) k *= Math.random() < 0.5 ? 0 : 0.3;
  G.torch.intensity = 45 * Math.max(0, k);
  ars.amb.intensity = 0.35 + 0.6 * Math.max(0, k);
  ars.sun.intensity = 0.6 + 1.8 * Math.max(0, k);
  // 총구·폭발 불빛
  G.muzzleT = Math.max(0, (G.muzzleT || 0) - dt);
  G.muzzleLight.intensity = G.muzzleT > 0 ? 14 : 0;
  if (G.muzzleT > 0) G.muzzleLight.position.copy(cam.position).addScaledVector(G.lookDir(), 0.8);
  G.blastT = Math.max(0, (G.blastT || 0) - dt);
  G.blastLight.intensity = G.blastT * 300;
}
