// 게임 규칙: 은신처(창고·장비·상인), 작전(파밍·상자 수색·탈출구·제한 시간), 플레이어, 손전등, 공포 연출, 저장
import * as THREE from 'three';
import { TS, TILE, SOLID_P, generateLevel, computeFlow, computeFov, moveBody, nearFloor, lineClear, randomFloorIn } from '../../abyss/js/world.js';
import { floorInfo, LORE, STORY } from '../../abyss/js/content.js';
import { buildLevel, U } from './level.js';
import { play, ambience } from './sound.js';
import { initFx, resetFx, updateFx, particles, addDecal, burst, setShellSound } from './fx.js';
import { initEnemies, clearEnemies, spawnEnemy, updateEnemies, hitEnemy, noise, pickType, TYPES, BOSSES, setAlly, flowMulti, players } from './enemies.js';
import { CLASS } from './classes.js';
import { Arsenal, WEAPON, worldModel } from './weapons.js';
import { buildHumanoid, pose } from './humanoid.js';
import { ITEMS, CONS, ZONES, CONTAINERS, TRADER, inst, rollLoot, valueOf, sellPrice, iconURL } from './items.js';
import { wood, redBarrel, medkit, rust, glow, toTex, sign } from './textures.js';

const M = 1 / U, T = TILE;
export const BIOME_NAME = Object.fromEntries(ZONES.map(z => [z.id, z.name]));
const BIOME_MUSIC = { crypt: 41, fungal: 46, frost: 52, infernal: 38, void: 33 };
const SAVE_KEY = 'abyss3d.extract.v1';
const SLOTS = ['melee', 'secondary', 'primary', 'armor', 'bag'];
export const SLOT_LABEL = { melee: '근접', secondary: '보조', primary: '주무기', armor: '방탄', bag: '가방' };
export const STASH_CAP = 120;
export const cls = () => CLASS[G.save?.cls] || CLASS.survivor;
export function setClass(id) { if (!CLASS[id] || G.inRaid) return; G.save.cls = id; G.cls = cls(); writeSave(); }
// 같은 씨앗이면 모두에게 같은 지도가 나온다 (함께하기)
function seeded(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

export const G = {
  opt: { sens: 1, lines: 240, volume: 0.8, shadows: false, fov: 72, wobble: true, dither: true },
  enemies: [], corpses: [], props: [], pickups: [], exits: [],
  input: { mx: 0, my: 0, dx: 0, dy: 0, fire: false, firePressed: false, aim: false, sprint: false },
  save: null, ui: {}, inRaid: false,
};

// ───────── 저장 ─────────
function emptyKit() { return { slots: { melee: null, secondary: null, primary: null, armor: null, bag: null }, bag: [], cons: Object.fromEntries(CONS.map(c => [c, 0])) }; }
function newSave() {
  const kit = emptyKit();
  kit.slots.melee = inst('sword'); kit.slots.secondary = inst('pistol', { mag: 12 });
  Object.assign(kit.cons, { '9mm': 48, bandage: 2, battery: 1 });
  return { cls: 'survivor', name: '', money: 15000, kit, stash: [inst('bag1'), inst('can'), inst('tape')], stashCons: Object.fromEntries(CONS.map(c => [c, 0])), stats: { raids: 0, extracts: 0, deaths: 0, kills: 0, earned: 0, bestRaid: 0 }, unlocked: 1, story: 0, zoneWins: {} };
}
export function loadSave() {
  let s = null;
  try { s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); } catch { /* 손상된 저장 무시 */ }
  G.save = s && s.kit ? s : newSave();
  for (const c of CONS) { G.save.kit.cons[c] ??= 0; G.save.stashCons[c] ??= 0; }
  if (G.save.opt) Object.assign(G.opt, G.save.opt);
  G.save.cls ??= 'survivor'; G.save.name ??= '';
  G.cls = cls();
}
export function writeSave() {
  writeBackMags();
  G.save.opt = G.opt;
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(G.save)); } catch { /* 저장 불가 */ }
}
export function resetSave() { G.save = newSave(); G.cls = cls(); syncArms(); writeSave(); }

// ───────── 가방·장비 계산 ─────────
export const kit = () => G.save.kit;
export const capacity = (k = kit()) => 4 + (k.slots.bag ? ITEMS[k.slots.bag.id].cap : 0) + (cls().bag || 0);
export const used = (k = kit()) => k.bag.reduce((a, o) => a + ITEMS[o.id].size, 0);
export const stashUsed = () => G.save.stash.reduce((a, o) => a + ITEMS[o.id].size, 0);
export function slotFor(o) {
  const it = ITEMS[o.id];
  if (it.cat === 'weapon') return WEAPON[o.id].slot === 1 ? 'melee' : WEAPON[o.id].slot === 2 ? 'secondary' : 'primary';
  if (it.cat === 'armor') return 'armor';
  if (it.cat === 'bag') return 'bag';
  return null;
}
// 무기 장전 수는 인스턴스에 보관; 작전 중에는 inv.mags 로 빠르게 접근
export function syncArms() {
  const k = kit();
  k.owned = {}; k.mags = k.mags || {};
  for (const s of ['melee', 'secondary', 'primary']) { const o = k.slots[s]; if (o) { k.owned[o.id] = true; if (k.mags[o.id] == null) k.mags[o.id] = o.mag || 0; } }
  for (const id in k.mags) if (!k.owned[id]) delete k.mags[id];
  G.inv = k;
  const a = G.arsenal;
  if (a && (!a.cur || !k.owned[a.cur])) { a.cur = null; const id = k.slots.primary?.id || k.slots.secondary?.id || k.slots.melee?.id; for (const m in a.models) a.models[m].g.visible = false; if (id) a.select(id, true); }
}
function writeBackMags() {
  const k = G.save?.kit;
  if (!k?.mags) return;
  for (const s of ['melee', 'secondary', 'primary']) { const o = k.slots[s]; if (o && k.mags[o.id] != null) o.mag = k.mags[o.id]; }
}
function unequipMag(o) { const k = kit(); if (k.mags && k.mags[o.id] != null) { o.mag = k.mags[o.id]; delete k.mags[o.id]; } }

// 소모품을 파우치에 넣는다. 남은 수를 돌려준다
function addCons(id, n) {
  const k = kit(), cap = ITEMS[id].cap, room = Math.max(0, cap - k.cons[id]), t = Math.min(room, n);
  k.cons[id] += t;
  return n - t;
}
// 아이템 하나를 가져간다 (장착 슬롯이 비어 있으면 바로 장착)
export function take(o) {
  const k = kit(), it = ITEMS[o.id];
  if (it.cat === 'cons') {
    const left = addCons(o.id, o.n);
    if (left === o.n) { G.toast(`${it.name}: 파우치가 가득 찼다`); return false; }
    G.toast(`${it.name} +${o.n - left}`);
    o.n = left;
    return left === 0;
  }
  const sl = slotFor(o);
  if (sl && !k.slots[sl]) { k.slots[sl] = o; o.fir = G.inRaid; syncArms(); G.toast(`${it.name} 장착`); if (it.cat === 'weapon') play('weapon'); return true; }
  if (used() + it.size > capacity()) { G.toast('가방이 가득 찼다'); play('deny'); return false; }
  o.fir = G.inRaid;
  k.bag.push(o);
  return true;
}
// 가방의 아이템을 장착 (원래 장비는 가방으로, 안 들어가면 바닥/창고로)
export function equip(o, from = kit().bag) {
  const k = kit(), sl = slotFor(o);
  if (!sl) return false;
  const old = k.slots[sl], i = from.indexOf(o);
  if (i < 0) return false;
  if (sl === 'bag' && from === k.bag) {
    const newCap = 4 + ITEMS[o.id].cap;
    if (used() - ITEMS[o.id].size + (old ? ITEMS[old.id].size : 0) > newCap) { G.toast('새 가방에 다 들어가지 않는다'); play('deny'); return false; }
  }
  from.splice(i, 1);
  if (old && sl !== 'armor' && sl !== 'bag') unequipMag(old);
  k.slots[sl] = o;
  if (old) {
    if (from === k.bag && used() + ITEMS[old.id].size <= capacity()) k.bag.push(old);
    else if (from === k.bag) dropItem(old);
    else from.push(old);
  }
  syncArms();
  play(ITEMS[o.id].cat === 'weapon' ? 'weapon' : 'bag');
  return true;
}
// 장착 해제 → 가방 (또는 창고)
export function unequip(sl, to) {
  const k = kit(), o = k.slots[sl];
  if (!o) return false;
  if (sl === 'bag' && k.bag.length && !to) { G.toast('가방을 먼저 비워야 한다'); play('deny'); return false; }
  if (sl === 'bag' && to && k.bag.length) {
    if (stashUsed() + used() + ITEMS[o.id].size > STASH_CAP) { G.toast('창고가 가득 찼다'); return false; }
    to.push(...k.bag); k.bag.length = 0;
  }
  if (!to) {
    if (used() + ITEMS[o.id].size > capacity()) { G.toast('가방에 자리가 없다'); play('deny'); return false; }
    to = k.bag;
  } else if (to === G.save.stash && stashUsed() + ITEMS[o.id].size > STASH_CAP) { G.toast('창고가 가득 찼다'); return false; }
  if (sl !== 'armor' && sl !== 'bag') unequipMag(o);
  k.slots[sl] = null; to.push(o);
  syncArms();
  play('bag');
  return true;
}

// ───────── 은신처: 창고·상인 ─────────
export function toKit(o) {
  const s = G.save.stash, i = s.indexOf(o), sl = slotFor(o);
  if (i < 0) return;
  if (sl && !kit().slots[sl]) { s.splice(i, 1); kit().slots[sl] = o; syncArms(); play('bag'); return; }
  if (sl) { equip(o, s); return; }
  if (used() + ITEMS[o.id].size > capacity()) { G.toast('가방이 가득 찼다'); play('deny'); return; }
  s.splice(i, 1); kit().bag.push(o); play('bag');
}
export function toStash(o) {
  const k = kit(), i = k.bag.indexOf(o);
  if (i < 0) return;
  if (stashUsed() + ITEMS[o.id].size > STASH_CAP) { G.toast('창고가 가득 찼다'); play('deny'); return; }
  k.bag.splice(i, 1); delete o.fir; G.save.stash.push(o); play('bag');
}
export function moveCons(id, dir) {
  const it = ITEMS[id], k = kit(), sc = G.save.stashCons, n = it.pack;
  if (dir > 0) { const t = Math.min(n, sc[id], it.cap - k.cons[id]); if (t <= 0) { play('deny'); return; } sc[id] -= t; k.cons[id] += t; }
  else { const t = Math.min(n, k.cons[id]); if (t <= 0) { play('deny'); return; } k.cons[id] -= t; sc[id] += t; }
  play('ui');
}
export function sell(o, from = G.save.stash) {
  const i = from.indexOf(o);
  if (i < 0) return;
  from.splice(i, 1);
  G.save.money += sellPrice(o);
  play('cash'); writeSave();
}
export function sellCons(id) {
  const it = ITEMS[id], sc = G.save.stashCons, n = Math.min(it.pack, sc[id]);
  if (n <= 0) return;
  sc[id] -= n; G.save.money += Math.round(it.value * n * 0.85); play('cash'); writeSave();
}
export function buy(entry) {
  const s = G.save, it = ITEMS[entry.id];
  if (s.money < entry.price) { G.toast('돈이 부족하다'); play('deny'); return; }
  const o = inst(entry.id);
  if (it.cat === 'cons') s.stashCons[entry.id] += it.pack;
  else { if (stashUsed() + it.size > STASH_CAP) { G.toast('창고가 가득 찼다'); play('deny'); return; } if (it.cat === 'weapon' && WEAPON[o.id].mag) o.mag = WEAPON[o.id].mag; s.stash.push(o); }
  s.money -= entry.price; play('cash'); writeSave();
}
export const traderList = () => TRADER.filter(t => t.unlock <= G.save.unlocked);
export function freeKit() {
  const k = kit();
  if (k.slots.melee || k.slots.secondary || k.slots.primary) return false;
  k.slots.melee = inst('sword'); k.slots.secondary = inst('pistol', { mag: 12 });
  k.cons['9mm'] = Math.max(k.cons['9mm'], 24); k.cons.bandage = Math.max(k.cons.bandage, 1);
  syncArms(); play('bag'); writeSave();
  return true;
}
export const kitValue = () => { const k = kit(); return [...SLOTS.map(s => k.slots[s]).filter(Boolean), ...k.bag].reduce((a, o) => a + valueOf(o), 0) + CONS.reduce((a, c) => a + ITEMS[c].value * k.cons[c], 0); };

// ───────── 초기화 ─────────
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
  setShellSound((p, red) => play('shell', { dist: Math.hypot(p.x - G.cam.position.x, p.z - G.cam.position.z), vol: red ? 0.5 : 0.7, gap: 25 }));
  initEnemies(scene);
  G.arsenal = new Arsenal(G);
  syncArms();
}

// ───────── 작전 시작 ─────────
function clearRaid() {
  if (G.lv) { G.scene.remove(G.lv.root); G.lv.dispose(); G.lv = null; }
  clearEnemies(G);
  for (const pr of G.props) if (pr.mesh) G.scene.remove(pr.mesh);
  for (const pk of G.pickups) G.scene.remove(pk.mesh);
  if (G.ghost) { G.scene.remove(G.ghost.h.root); G.ghost = null; }
  G.props = []; G.pickups = []; G.exits = []; G.boss = null; G.bossAwake = false; G.looting = null;
  for (const m of G.marks || []) G.scene.remove(m.s);
  G.marks = []; G.nidSeq = 0; G.remoteEnemies = false; G.reviving = null;
  resetFx();
}
export function startRaid(zi, o = {}) {
  clearRaid();
  G.teamN = o.team || 1;
  G.cls = cls();
  G.arsenal?.setSkin(G.cls.look?.skin || '#b08a72');
  const R0 = Math.random;
  Math.random = seeded(o.seed ?? Math.floor(R0() * 2 ** 31));
  try { buildRaid(zi); } finally { Math.random = R0; }
  const z = G.zone, L = G.L, p = G.p;
  // 손님: 몬스터는 방장이 보내 준다
  if (o.client) { clearEnemies(G); G.boss = null; G.remoteEnemies = true; }
  else if (G.teamN > 1) {
    // 여럿이면 몬스터가 늘어난다
    const combat = L.rooms.filter(r => r.type === 'combat' || r.type === 'normal');
    const extra = Math.round(G.enemies.length * 0.35 * (G.teamN - 1));
    for (let i = 0; i < extra && combat.length; i++) { const s = randomFloorIn(L, combat[Math.floor(Math.random() * combat.length)]); if (s && Math.hypot(s.x - p.x, s.y - p.y) > 14 * M) spawnEnemy(G, pickType(z.floor), s.x, s.y); }
  }
  // 함께 들어가면 출발 위치를 조금씩 비킨다
  if (o.idx) { const s = nearFloor(L, p.x + Math.cos(o.idx * 2.1) * 1.2 * M, p.y + Math.sin(o.idx * 2.1) * 1.2 * M, 1.5 * M); if (s) { p.x = s.x; p.y = s.y; } }
  flowMulti(L, [p], 40);
  ambience(BIOME_MUSIC[z.id], true);
  G.ui.banner?.(z.name, `${G.cls.name} · 탈출구 ${G.exits.length}곳 · 제한 시간 ${Math.round(z.time / 60)}분${G.teamN > 1 ? ` · ${G.teamN}명` : ''}${G.boss || o.client ? ' · 거대한 무언가가 있을지도 모른다' : ''}`, 4);
}
function buildRaid(zi) {
  const z = ZONES[zi];
  G.zone = z; G.zi = zi; G.floor = z.floor;
  G.info = { ...floorInfo(z.floor), boss: false, biome: z.id };
  let L = null;
  for (let k = 0; k < 60 && !L; k++) L = generateLevel(G.info);
  G.L = L;
  G.lv = buildLevel(L, z.id, { shadows: G.opt.shadows });
  G.scene.add(G.lv.root);
  const pal = G.lv.tex.pal;
  G.scene.fog.color.setHex(pal.fog);
  G.scene.fog.density = 0.068 + z.tier * 0.004;
  G.amb.color.setHex(pal.amb);
  const C = G.cls;
  G.p = { x: L.start.ax * TS + TS / 2, y: L.start.ay * TS + TS / 2, r: 6, a: 0, pitch: 0, vx: 0, vy: 0, hp: C.hp, maxHp: C.hp, stealth: !!C.stealth, invis: 0, buffT: 0, skillCd: 0, down: false, downT: 0, light: true, stamina: 1, sprinting: false, dead: false, bob: 0, stepT: 0, rec: 0, healT: 0, healR: 0, burnT: 0, spikeT: 0, knx: 0, kny: 0 };
  const p = G.p;
  let best = 0, ba = 0;
  for (let a = 0; a < 6.28; a += 0.4) { let d = 0; while (d < 12 && !SOLID_P[L.at(p.x + Math.cos(a) * d * TS, p.y + Math.sin(a) * d * TS)]) d++; if (d > best) { best = d; ba = a; } }
  p.a = ba;
  G.raid = { t: 0, left: z.time, kills: 0, found: 0, heads: 0, extractT: 0, gen: 0 };
  G.flowT = 0; G.fovT = 0; G.scareT = 25 + Math.random() * 20;
  G.flashOn = true; G.battery = 100;
  G.inRaid = true;
  G.save.stats.raids++;
  writeSave();
  G.arsenal.reset();
  const a = G.arsenal; a.cur = null; for (const m in a.models) a.models[m].g.visible = false;
  syncArms();
  // 배치
  for (const s of L.spawns) {
    const x = s.x * TS + TS / 2, y = s.y * TS + TS / 2;
    switch (s.type) {
      case 'enemy': if (Math.random() < 0.5 + z.tier * 0.06) spawnEnemy(G, pickType(z.floor), x, y); break;
      case 'chest': addProp(z.tier >= 2 && Math.random() < 0.22 ? 'safe' : 'chest', x, y); break;
      case 'barrel': addProp(Math.random() < 0.45 ? 'cabinet' : 'crate', x, y); break;
      case 'xbarrel': addProp('xbarrel', x, y); break;
      case 'shrine': addProp('medbox', x, y); break;
      case 'shop': addProp('locker', x, y); break;
      case 'lore': addProp('body', x, y); break;
    }
  }
  // 방마다 추가 상자와 흩어진 물건
  for (const r of L.rooms) {
    if (r.type === 'start') continue;
    if (Math.random() < 0.6) { const s = randomFloorIn(L, r); if (s && Math.hypot(s.x - p.x, s.y - p.y) > 3 * M) addProp(Math.random() < 0.5 ? 'crate' : 'cabinet', s.x, s.y); }
    if (Math.random() < 0.55) { const s = randomFloorIn(L, r); if (s) addLoose(rollLoot('corpse', z.tier)[0] || inst('can'), s.x, s.y); }
  }
  const combat = L.rooms.filter(r => r.type === 'combat');
  for (let i = 0; i < 3 + z.tier * 2 && combat.length; i++) {
    const r = combat[Math.floor(Math.random() * combat.length)], s = randomFloorIn(L, r);
    if (s && Math.hypot(s.x - p.x, s.y - p.y) > 14 * M) spawnEnemy(G, pickType(z.floor), s.x, s.y);
  }
  const cap = 16 + z.tier * 9;
  while (G.enemies.length > cap) { const i = Math.floor(Math.random() * G.enemies.length); G.enemies[i].h.root.parent?.remove(G.enemies[i].h.root); G.enemies.splice(i, 1); }
  for (const e of [...G.enemies]) if (Math.hypot(e.x - p.x, e.y - p.y) < 10 * M) { e.h.root.parent?.remove(e.h.root); G.enemies.splice(G.enemies.indexOf(e), 1); }
  // 탈출구: 비상 사다리(열림) + 화물 엘리베이터(발전기 필요)
  const far = (r, f) => Math.hypot(r.ax - f.x, r.ay - f.y);
  const st = { x: L.start.ax, y: L.start.ay };
  if (L.stairs) G.exits.push({ name: '비상 사다리', tx: L.stairs.x, ty: L.stairs.y, open: true, h: G.lv.addExit(L.stairs.x, L.stairs.y, '▲ 탈출', true) });
  const rest = L.rooms.filter(r => r.type !== 'start' && (!L.stairs || far(r, L.stairs) > 18)).sort((a, b) => far(b, st) - far(a, st));
  const er = rest.find(r => far(r, st) > 16);
  if (er) {
    const ex = { name: '화물 엘리베이터', tx: er.ax, ty: er.ay, open: false, power: true, h: G.lv.addExit(er.ax, er.ay, '▲ 엘리베이터', false) };
    G.exits.push(ex);
    const gr = L.rooms.filter(r => r !== er && r.type !== 'start' && far(r, { x: er.ax, y: er.ay }) > 12 && far(r, st) > 8);
    const g = gr[Math.floor(Math.random() * gr.length)], s = g && randomFloorIn(L, g);
    if (s) addProp('generator', s.x, s.y); else { ex.open = true; ex.h.set(true); }
  }
  // 우두머리
  if (Math.random() < z.boss) {
    const br = combat.filter(r => far(r, st) > 14).sort(() => Math.random() - 0.5)[0];
    if (br) G.boss = spawnEnemy(G, null, br.ax * TS + TS / 2, br.ay * TS + TS / 2, { def: (bl => bl[Math.floor(Math.random() * bl.length)])(Object.values(BOSSES).filter(b => b.zone === z.id)) });
  }
}

// ───────── 소품 (상자, 드럼통, 발전기 등) ─────────
const PROPMAT = {};
function propMat(k) {
  if (PROPMAT.crate) return PROPMAT[k];
  const L = (o) => new THREE.MeshLambertMaterial(o);
  Object.assign(PROPMAT, {
    crate: L({ map: toTex(wood(16), false) }),
    chest: L({ color: 0x4a5a3a }), chestLid: L({ color: 0x3a4a2e }),
    xbarrel: L({ map: toTex(redBarrel(16), false) }),
    metal: L({ map: toTex(rust(16), false) }),
    white: L({ color: 0xb8b8b0 }), aid: L({ map: toTex(medkit(16), false) }),
    locker: L({ color: 0x3a4652 }), safe: L({ color: 0x2a2c30 }), dial: L({ color: 0xa8a8a0 }),
    yellow: L({ color: 0xc8a020 }), sack: L({ color: 0x4a3e2e }),
    glowY: new THREE.SpriteMaterial({ map: glow(255, 220, 120), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }),
    glowG: new THREE.SpriteMaterial({ map: glow(90, 255, 120), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }),
  });
  return PROPMAT[k];
}
const BOXG = new THREE.BoxGeometry(1, 1, 1), CYLG = new THREE.CylinderGeometry(0.5, 0.5, 1, 7);
const BODYDEF = { id: 'body', skin: '#8a7a6a', cloth: '#4a4a3a', eye: 0x000000, scale: 1 };
function addProp(kind, x, y) {
  const g = new THREE.Group(), P = propMat;
  const pr = { kind, x, y, r: 9, h: 1, hp: 1e9, mesh: g, used: false, dead: false, solid: true, loot: null, shown: 0, searchT: 0 };
  const mesh = (geo, m, sx, sy, sz, px = 0, py = 0, pz = 0) => { const o = new THREE.Mesh(geo, m); o.scale.set(sx, sy, sz); o.position.set(px, py, pz); g.add(o); return o; };
  const C = CONTAINERS[kind];
  if (C) { pr.use = C.name + ' 뒤지기'; pr.container = true; }
  switch (kind) {
    case 'crate': mesh(BOXG, P('crate'), 0.9, 0.9, 0.9, 0, 0.45); pr.h = 0.9; g.rotation.y = Math.random() * 6; break;
    case 'cabinet': mesh(BOXG, P('metal'), 0.8, 1.4, 0.6, 0, 0.7); mesh(BOXG, P('dial'), 0.04, 0.2, 0.04, 0.3, 0.8, 0.31); pr.h = 1.4; g.rotation.y = Math.random() * 6; break;
    case 'chest':
      mesh(BOXG, P('chest'), 1.1, 0.55, 0.7, 0, 0.28); pr.lid = mesh(BOXG, P('chestLid'), 1.12, 0.12, 0.72, 0, 0.6);
      mesh(BOXG, P('metal'), 0.12, 0.1, 0.05, 0, 0.45, 0.36); pr.h = 0.7; g.rotation.y = Math.random() < 0.5 ? 0 : Math.PI / 2;
      { const s = new THREE.Sprite(P('glowY')); s.scale.set(1.2, 0.6, 1); s.position.y = 0.4; g.add(s); pr.glow = s; }
      break;
    case 'safe': mesh(BOXG, P('safe'), 0.9, 1.0, 0.8, 0, 0.5); mesh(CYLG, P('dial'), 0.22, 0.05, 0.22, 0, 0.6, 0.42).rotation.x = Math.PI / 2; pr.h = 1; pr.locked = true; pr.use = '금고 열기 (열쇠 필요)'; break;
    case 'xbarrel': mesh(CYLG, P('xbarrel'), 0.75, 1.1, 0.75, 0, 0.55); pr.hp = 15; pr.h = 1.1; pr.r = 7; break;
    case 'medbox':
      mesh(BOXG, P('white'), 0.9, 1.6, 0.5, 0, 0.8); mesh(BOXG, P('aid'), 0.6, 0.6, 0.06, 0, 1.1, 0.26); pr.h = 1.6;
      { const s = new THREE.Sprite(P('glowG')); s.scale.set(1.2, 1.2, 1); s.position.set(0, 1.1, 0.3); g.add(s); pr.glow = s; }
      break;
    case 'locker':
      mesh(BOXG, P('locker'), 1.2, 2.0, 0.6, 0, 1.0); mesh(BOXG, P('metal'), 1.1, 0.3, 0.05, 0, 1.6, 0.31);
      for (let i = -1; i <= 1; i += 2) mesh(BOXG, P('metal'), 0.03, 1.6, 0.05, i * 0.3, 1.0, 0.31);
      pr.h = 2;
      { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: toTex(sign('ARMORY', '#ffb030'), false) })); s.scale.set(1, 0.38, 1); s.position.set(0, 2.25, 0); g.add(s); }
      break;
    case 'generator':
      mesh(BOXG, P('yellow'), 1.3, 0.9, 0.8, 0, 0.45); mesh(BOXG, P('metal'), 1.1, 0.4, 0.6, 0, 1.05); mesh(CYLG, P('metal'), 0.12, 0.6, 0.12, 0.4, 1.4);
      { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: toTex(sign('POWER', '#ff4020'), false) })); s.scale.set(0.9, 0.34, 1); s.position.set(0, 1.7, 0); g.add(s); }
      pr.h = 1.3; pr.use = '발전기 가동 (엘리베이터 전원)'; g.rotation.y = Math.random() * 6;
      break;
    case 'body': {
      const h = buildHumanoid(BODYDEF); h.root.rotation.order = 'YXZ';
      pose(h, { mode: 'zombie', walk: 0, move: 0, atk: -1, t: 0, dead: 1, fallDir: 1 });
      h.root.rotation.y = Math.random() * 6; g.add(h.root);
      pr.solid = false; pr.h = 0.3;
      { const s = new THREE.Sprite(P('glowY')); s.scale.set(0.9, 0.9, 1); s.position.y = 0.2; g.add(s); pr.glow = s; }
      break;
    }
    case 'pile': mesh(BOXG, P('sack'), 0.5, 0.25, 0.4, 0, 0.12); pr.solid = false; pr.h = 0.3; break;
  }
  if (kind === 'medbox' || kind === 'locker' || kind === 'safe') {
    const tx = Math.floor(x / TS), ty = Math.floor(y / TS);
    for (const [dx, dy, ry] of [[0, 1, Math.PI], [0, -1, 0], [1, 0, -Math.PI / 2], [-1, 0, Math.PI / 2]]) if (G.L.get(tx + dx, ty + dy) === T.WALL) { g.rotation.y = ry; break; }
  }
  g.position.set(x * U, 0, y * U);
  G.scene.add(g);
  G.props.push(pr);
  return pr;
}
function addCorpseLoot(e) {
  const loot = rollLoot(e.def.boss ? 'boss' : 'corpse', G.zone.tier);
  if (e.def.boss) loot.unshift(inst(e.def.drop || ['ak', 'sniper', 'minigun'][Math.min(2, Math.floor(G.zone.tier / 2))]));
  if (!loot.length) return;
  const pr = { kind: e.def.boss ? 'boss' : 'corpse', x: e.x, y: e.y, r: 9, h: 0.3, hp: 1e9, mesh: null, used: false, dead: false, solid: false, loot, shown: 0, searchT: 0, container: true, use: e.def.boss ? `${e.def.name}의 시체 뒤지기` : '시체 뒤지기' };
  if (e.def.boss) { const g = new THREE.Group(), s = new THREE.Sprite(propMat('glowY')); s.scale.set(1.6, 1.6, 1); s.position.y = 0.3; g.add(s); g.position.set(e.x * U, 0, e.y * U); G.scene.add(g); pr.mesh = g; pr.glow = s; }
  G.props.push(pr);
}
// 바닥에 내려놓기: 가까운 무더기에 합친다
export function dropItem(o) {
  const p = G.p;
  let pile = G.props.find(pr => pr.kind === 'pile' && !pr.dead && Math.hypot(pr.x - p.x, pr.y - p.y) < 1.2 * M);
  if (!pile) { pile = addProp('pile', p.x + Math.cos(p.a) * 12, p.y + Math.sin(p.a) * 12); pile.loot = []; pile.use = '바닥의 물건 줍기'; pile.container = true; }
  pile.loot.push(o); pile.shown = pile.loot.length; pile.used = false;
  play('bag');
}
export function dropFromBag(o) {
  const b = kit().bag, i = b.indexOf(o);
  if (i < 0) return;
  b.splice(i, 1);
  if (G.looting) { G.looting.loot.push(o); G.looting.shown = G.looting.loot.length; G.looting.used = false; play('bag'); } else dropItem(o);
}

// 흩어진 물건: 아이콘을 그린 스프라이트 (옛날 게임처럼)
const iconTex = {};
function addLoose(o, x, y) {
  let mesh;
  if (ITEMS[o.id].cat === 'weapon') { mesh = new THREE.Group(); const m = worldModel(G.arsenal.models, o.id); m.scale.setScalar(2.2); m.rotation.y = Math.PI / 2; mesh.add(m); }
  else {
    if (!iconTex[o.id]) { const img = new Image(), t = new THREE.Texture(img); img.onload = () => { t.needsUpdate = true; }; img.src = iconURL(o.id); t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.colorSpace = THREE.SRGBColorSpace; iconTex[o.id] = t; }
    mesh = new THREE.Sprite(new THREE.SpriteMaterial({ map: iconTex[o.id], transparent: true, alphaTest: 0.5 }));
    mesh.scale.set(0.45, 0.45, 1);
  }
  const s = new THREE.Sprite(propMat('glowY')); s.scale.set(0.7, 0.7, 1); s.position.y = -0.15;
  const g = new THREE.Group(); g.add(mesh); g.add(s);
  g.position.set(x * U, 0.35, y * U);
  G.scene.add(g);
  G.pickups.push({ item: o, x, y, mesh: g, t: Math.random() * 6 });
}

// 소품 피해 (드럼통 폭발)
G.hitProp = (pr, dmg) => {
  if (pr.dead || pr.hp > 1e8) return;
  pr.hp -= dmg;
  particles(pr.x * U, pr.h * 0.6, pr.y * U, 6, 0x888888, 2.5, 2, 0.5);
  if (pr.hp > 0) return;
  pr.dead = true;
  G.scene.remove(pr.mesh);
  if (pr.kind === 'xbarrel') setTimeout(() => explode(pr.x, pr.y, 4.2, 110), 60);
};
const dist = o => Math.hypot(o.x - G.p.x, o.y - G.p.y);
G.explode = (x, y, r, d) => explode(x, y, r, d);
function explode(x, y, radius, dmg) {
  if (!G.L || !G.inRaid) return;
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
    if (de < r + e.r && lineClear(G.L, x, y, e.x, e.y)) G.onHit(hitEnemy(G, e, dmg * (1 - de / (r + e.r) * 0.6) * (e.def.boss ? 0.5 : 1), { dir: [e.x - x, e.y - y], knock: [(e.x - x) / (de + 1), (e.y - y) / (de + 1)], k: 30 }), true);
  }
  if (d < r && lineClear(G.L, x, y, G.p.x, G.p.y)) { G.hurt(dmg * 0.45 * (1 - d / r * 0.6), x, y, 'blast'); G.knock((G.p.x - x) / (d + 1) * 120, (G.p.y - y) / (d + 1) * 120); }
  for (const pr of G.props) if (!pr.dead && Math.hypot(pr.x - x, pr.y - y) < r) G.hitProp(pr, dmg * 0.6);
}

// ───────── 상호작용 ─────────
function interactable() {
  const p = G.p;
  for (const m of G.mates || []) if (m.down && !m.dead && !m.out && Math.hypot(m.x - p.x, m.y - p.y) < 1.8 * M) return { mate: m, use: `${m.name} 살리기 (가만히 있기)` };
  for (const ex of G.exits) if (Math.hypot(ex.tx * TS + TS / 2 - p.x, ex.ty * TS + TS / 2 - p.y) < 1.6 * M) return { exit: ex, use: ex.open ? `${ex.name}: 그대로 서 있으면 탈출` : `${ex.name}: 전원이 없다 — 발전기를 찾아라` };
  let best = null, bd = 2.2 * M;
  for (const pk of G.pickups) { const d = dist(pk); if (d < 1.4 * M && d < bd) { best = { pick: pk, use: `줍기: ${ITEMS[pk.item.id].name}${pk.item.n > 1 ? ' ×' + pk.item.n : ''}` }; bd = d; } }
  if (best) return best;
  bd = 2.2 * M;
  for (const pr of G.props) {
    if (pr.dead || !pr.use || pr.used) continue;
    const d = dist(pr);
    if (d > bd) continue;
    let da = Math.atan2(pr.y - p.y, pr.x - p.x) - p.a; da = Math.atan2(Math.sin(da), Math.cos(da));
    if (Math.abs(da) < 1.0 || d < 1.0 * M) { best = pr; bd = d; }
  }
  return best;
}
export function interact() {
  const it = interactable();
  if (!it || G.p.dead || G.p.down) return;
  if (it.mate) { G.reviving = { id: it.mate.id, t: 0 }; play('heal'); return; }
  if (it.exit) { if (!it.exit.open) play('deny'); return; }
  if (it.pick) {
    const pk = it.pick;
    if (take(pk.item)) { G.scene.remove(pk.mesh); G.pickups.splice(G.pickups.indexOf(pk), 1); G.raid.found += valueOf(pk.item); play('pickup'); }
    return;
  }
  const pr = it;
  if (pr.kind === 'generator') { activateGen(); return; }
  if (pr.locked) {
    const k = kit(), key = k.bag.find(o => o.id === 'key');
    if (!key && !G.cls.lockpick) { G.toast('금고 열쇠가 필요하다'); play('lock'); return; }
    if (key) { k.bag.splice(k.bag.indexOf(key), 1); G.toast('열쇠로 금고를 열었다'); }
    else { pr.searchT = -3.5; G.toast('자물쇠를 따는 중…'); }
    pr.locked = false; pr.use = '금고 뒤지기'; play('lock');
  }
  if (pr.container) openContainer(pr);
}
// 발전기: 함께하기에서는 방장이 켜고 모두에게 알린다
export function activateGen(fromNet) {
  const pr = G.props.find(q => q.kind === 'generator');
  if (!pr || pr.used) return;
  if (G.remoteEnemies && !fromNet) { G.net?.send({ t: 'gen' }); }
  pr.used = true; G.raid.gen = 20; play('gen', { vol: 1.2, dist: dist(pr) * U });
  if (!G.remoteEnemies) { noise(G, pr.x, pr.y, 40); if (!fromNet || G.net?.host) G.net?.broadcast?.({ t: 'gen' }); }
  G.ui.banner?.('발전기 가동', '엘리베이터에 전원이 들어오기까지 20초. 소리가 놈들을 부른다.', 3);
}
function openContainer(pr) {
  if (!pr.loot) {
    pr.loot = rollLoot(pr.kind, G.zone.tier);
    pr.loot.forEach(o => { if (o.id === 'note') o.lore = pickLore(); });
    pr.shown = 0;
  }
  if (pr.lid) { pr.lid.position.set(0, 0.75, -0.3); pr.lid.rotation.x = -1.2; }
  if (pr.glow) pr.glow.visible = false;
  play(pr.kind === 'body' || pr.kind === 'corpse' || pr.kind === 'boss' ? 'search' : 'crate');
  G.looting = pr;
  G.ui.openLoot?.(pr);
  if (pr.kind === 'chest' || pr.kind === 'locker') maybeScare();
}
function pickLore() {
  if (G.save.story < STORY.length && Math.random() < 0.6) return LORE.indexOf(STORY[G.save.story]);
  return Math.floor(Math.random() * LORE.length);
}
export function readNote(o) {
  const n = LORE[o.lore ?? 0];
  if (n.story && n.story > G.save.story) G.save.story = n.story;
  play('note');
  G.ui.note?.(n);
}
// 수색 창에서 하나 가져오기
export function lootTake(o) {
  const pr = G.looting;
  if (!pr) return;
  const v = valueOf(o), whole = take(o);
  if (whole) { pr.loot.splice(pr.loot.indexOf(o), 1); G.raid.found += v; }
  if (whole || ITEMS[o.id].cat === 'cons') play('bag');
  pr.shown = Math.min(pr.shown, pr.loot.length);
  if (!pr.loot.length) { pr.used = true; if (pr.kind === 'pile') { pr.dead = true; G.scene.remove(pr.mesh); } }
}
export function lootTakeAll() {
  const pr = G.looting;
  if (!pr) return;
  for (const o of pr.loot.slice(0, pr.shown).sort((a, b) => valueOf(b) / Math.max(1, ITEMS[b.id].size) - valueOf(a) / Math.max(1, ITEMS[a.id].size))) {
    const sl = slotFor(o);
    if (ITEMS[o.id].cat !== 'cons' && used() + ITEMS[o.id].size > capacity() && !(sl && !kit().slots[sl])) continue;
    lootTake(o);
  }
}
export function closeLoot() { G.looting = null; }

// ───────── 탈출 / 사망 ─────────
function extract(ex) {
  const k = kit();
  writeBackMags();
  const found = [...SLOTS.map(s => k.slots[s]).filter(Boolean), ...k.bag].filter(o => o.fir);
  const v = found.reduce((a, o) => a + valueOf(o), 0);
  for (const o of found) delete o.fir;
  const s = G.save.stats;
  s.extracts++; s.earned += v; s.bestRaid = Math.max(s.bestRaid, v); s.kills += G.raid.kills;
  G.save.zoneWins[G.zone.id] = (G.save.zoneWins[G.zone.id] || 0) + 1;
  G.save.unlocked = Math.max(G.save.unlocked, Math.min(ZONES.length, G.zi + 2));
  G.inRaid = false; G.looting = null; G.p.out = true;
  G.net?.left('extract');
  writeSave();
  play('extract');
  ambience(0, false);
  G.ui.raidEnd?.({ ok: true, exit: ex.name, items: found, value: v, kills: G.raid.kills, time: G.raid.t });
}
function die(kind) {
  const p = G.p;
  if (p.dead) return;
  p.dead = true; p.hp = 0; p.down = false;
  G.net?.left('dead');
  play('death');
  G.arsenal.reset();
  const k = kit();
  const lost = [...SLOTS.map(s => k.slots[s]).filter(Boolean), ...k.bag];
  const v = kitValue();
  G.save.kit = emptyKit();
  G.save.stats.deaths++; G.save.stats.kills += G.raid.kills;
  G.inRaid = false; G.looting = null;
  G.ui.closeLoot?.();
  syncArms();
  writeSave();
  G.deathT = 0;
  setTimeout(() => { ambience(0, false); G.ui.raidEnd?.({ ok: false, kind, items: lost, value: v, kills: G.raid.kills, time: G.raid.t }); }, 1800);
}

// ───────── 공포 연출 ─────────
function maybeScare() {
  if (Math.random() > 0.18 || G.remoteEnemies) return;
  const p = G.p, a = p.a + Math.PI;
  const s = nearFloor(G.L, p.x + Math.cos(a) * 4 * M, p.y + Math.sin(a) * 4 * M, 2 * M);
  if (!s) return;
  setTimeout(() => {
    if (!G.inRaid || G.p.dead) return;
    play('stinger', { vol: 1.2 });
    spawnEnemy(G, G.zone.tier > 1 && Math.random() < 0.5 ? 'runner' : 'crawler', s.x, s.y, { alert: true });
  }, 900);
}
function scareEvent(dt) {
  if ((G.scareT -= dt) > 0) return;
  G.scareT = 22 + Math.random() * 35;
  const p = G.p, r = Math.random();
  if (r < 0.2) { G.flicker = 1.6; play('static', { vol: 0.8 }); }
  else if (r < 0.38) play('whisper', { pan: Math.random() < 0.5 ? -0.9 : 0.9, vol: 0.9 });
  else if (r < 0.52) play('scream', { dist: 25, vol: 1.2 });
  else if (r < 0.66) { let k = 0; const step = () => { if (k++ < 4 && G.inRaid) { play('step', { dist: 3 }); setTimeout(step, 420); } }; step(); }
  else if (r < 0.78) play('door', { dist: 12, vol: 1 });
  else {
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

// ───────── 콜백 ─────────
G.hurt = (dmg, sx, sy, kind) => {
  const p = G.p;
  if (p.dead || !G.inRaid || p.down) return;
  let d = dmg;
  if (G.cls.meleeTaken && (kind === 'melee' || kind === 'charge' || kind === 'slam')) d *= G.cls.meleeTaken;
  const ar = kit().slots.armor;
  if (ar && ar.dur > 0) { const ab = Math.min(ar.dur, d * ITEMS[ar.id].absorb); ar.dur -= ab; d -= ab; if (ar.dur <= 0) G.toast('방탄조끼가 부서졌다'); }
  p.hp -= d;
  play('hurt', { gap: 120 });
  G.ui.hurt?.(Math.atan2(sy - p.y, sx - p.x) - p.a, Math.min(1, d / 30), kind);
  G.shake(Math.min(0.5, d / 40));
  if (G.looting && d > 3) G.ui.closeLoot?.();
  if (p.hp <= 0) {
    // 함께하기: 살아 있는 동료가 있으면 쓰러진다
    if (kind !== 'quit' && kind !== 'time' && G.net?.matesAlive()) { p.down = true; p.hp = 0; p.downT = 40; p.downKind = kind; G.looting = null; play('death'); G.ui.banner?.('쓰러졌다', '동료가 살려줄 때까지 버텨라 (40초)', 3); G.net.sendState(true); }
    else die(kind);
  }
};
// 동료가 살려 줬다
G.revived = () => { const p = G.p; if (!p.down) return; p.down = false; p.hp = 35; play('revive'); G.ui.banner?.('다시 일어섰다', '', 2); syncArms(); };
G.healBy = n => { const p = G.p; if (!G.inRaid || p.dead || p.down) return; p.hp = Math.min(p.maxHp, p.hp + n); particles(p.x * U, 1, p.y * U, 16, 0x60ff90, 2, 2, 0.6); play('heal'); };
G.knock = (kx, ky) => { G.p.knx += kx; G.p.kny += ky; };
G.shake = v => { G.shakeV = Math.max(G.shakeV || 0, v); };
G.toast = t => G.ui.toast?.(t);
G.banner = (t, s) => G.ui.banner?.(t, '', s);
G.recoil = (up, side) => { const k = G.cls?.recoil || 1; up *= k; side *= k; G.p.pitch += up; G.p.a += side; G.p.rec += up; };
G.muzzle = t => { G.muzzleT = t; };
G.eye = () => G.cam.getWorldPosition(new THREE.Vector3());
G.lookDir = () => G.cam.getWorldDirection(new THREE.Vector3());
G.onHit = (r, quiet) => {
  if (!r || r.dmg == null) return;
  if (r.head) G.raid.heads++;
  G.ui.hitmark?.(r.killed, r.head);
  if (!quiet) play(r.head ? 'head' : 'flesh', { gap: 40, vol: r.head ? 1 : 0.7 });
};
G.onKill = e => {
  if (!G.inRaid || e.def.summon || e.ally) return;
  if (e.killer === (G.myId ?? 'me')) {
    G.raid.kills++;
    const heal = (G.cls.killHeal || 0) + (G.cls.meleeKillHeal && G.arsenal.w?.melee ? G.cls.meleeKillHeal : 0);
    if (heal && !G.p.dead && !G.p.down) G.p.hp = Math.min(G.p.maxHp, G.p.hp + heal);
  }
  addCorpseLoot(e);
  if (e.def.boss) { G.ui.banner?.(`${e.def.name} 처치`, '시체에서 귀한 것이 빛난다', 4); ambience(BIOME_MUSIC[G.zone.id], true); }
};
export function useMed(id) {
  const p = G.p, k = kit();
  if (!G.inRaid || p.dead || k.cons[id] <= 0 || p.healT > 0) return;
  if (p.hp >= p.maxHp) { G.toast('체력이 가득하다'); return; }
  if (p.down) return;
  k.cons[id]--; p.healT = id === 'medkit' ? 2 : 1.2; p.healR = (id === 'medkit' ? 60 : 25) * (G.cls[id] || 1) / p.healT; play('heal');
}
export function useBattery() {
  const k = kit();
  if (k.cons.battery <= 0 || G.battery >= 95) return;
  k.cons.battery--; G.battery = 100; play('light'); G.toast('손전등 건전지 교체');
}

// ───────── 매 프레임 ─────────
export function update(dt) {
  const p = G.p, L = G.L, inp = G.input, R = G.raid;
  G._ticked = true;
  if (!p.dead) { R.t += dt; R.left -= dt; }
  if (!p.dead && !p.down) updatePlayer(dt);
  else if (p.down) updateDown(dt);
  else { G.deathT += dt; p.pitch += (-0.2 - p.pitch) * dt; }
  G.arsenal.update(dt, p.dead || p.down || G.looting ? { ...inp, fire: false, aim: false, firePressed: false } : inp);
  inp.firePressed = false;
  p.light = G.flashOn;
  p.skillCd = Math.max(0, p.skillCd - dt); p.invis = Math.max(0, p.invis - dt); p.buffT = Math.max(0, p.buffT - dt);
  if ((G.flowT -= dt) <= 0) { G.flowT = 0.25; flowMulti(L, players(G), 40); }
  updateMarks(dt);
  if (G.reviving) {
    const m = G.mates?.find(q => q.id === G.reviving.id);
    if (!m || !m.down || p.down || p.dead || Math.hypot(m.x - p.x, m.y - p.y) > 2.2 * M) G.reviving = null;
    else if ((G.reviving.t += dt * (G.cls.revive || 1)) >= 3) { G.net?.revive(m.id); G.reviving = null; play('revive'); G.toast(`${m.name}을(를) 살렸다`); }
  }
  if ((G.fovT -= dt) <= 0) { G.fovT = 0.2; computeFov(L, Math.floor(p.x / TS), Math.floor(p.y / TS), 9); }
  updateEnemies(G, dt);
  if (G.boss && !G.bossAwake && (G.boss.state !== 'idle' || dist(G.boss) < 12 * M)) {
    G.bossAwake = true; G.boss.state = 'chase';
    play('roar', { vol: 1.6 }); G.shake(0.6);
    ambience(BIOME_MUSIC[G.zone.id] - 12, true);
    G.ui.banner?.(G.boss.def.name, '', 3);
  }
  // 수색 중: 하나씩 드러난다
  const lt = G.looting;
  if (lt) {
    if (dist(lt) > 2.6 * M || p.dead) G.ui.closeLoot?.();
    else if (lt.shown < lt.loot.length && (lt.searchT += dt) >= 0.55 / (G.cls.search || 1)) { lt.searchT = 0; lt.shown++; play('tick'); G.ui.refreshLoot?.(); }
  }
  // 흩어진 물건: 소모품은 밟으면 줍는다
  for (const pk of G.pickups) {
    pk.t += dt;
    pk.mesh.position.y = 0.35 + Math.sin(pk.t * 2.5) * 0.05;
    if (pk.mesh.children[0].isGroup) pk.mesh.children[0].rotation.y += dt;
    if (!p.dead && ITEMS[pk.item.id].cat === 'cons' && dist(pk) < 0.9 * M && take(pk.item)) { pk.got = true; G.scene.remove(pk.mesh); play('pickup'); }
  }
  G.pickups = G.pickups.filter(pk => !pk.got);
  for (const pr of G.props) if (pr.glow && pr.glow.visible) pr.glow.material.opacity = 0.5 + Math.sin(R.t * 3 + pr.x) * 0.3;
  if (G.ghost) {
    const gh = G.ghost;
    gh.t -= dt;
    if (gh.t <= 0 || dist(gh) < 7 * M) { G.scene.remove(gh.h.root); G.ghost = null; play('static', { vol: 0.4 }); G.flicker = Math.max(G.flicker || 0, 0.3); }
  }
  // 발전기
  if (R.gen > 0) {
    R.gen -= dt;
    if ((G.genSnd = (G.genSnd || 0) - dt) <= 0) { G.genSnd = 2.3; const g = G.props.find(q => q.kind === 'generator'); play('gen', { dist: g ? dist(g) * U : 0, vol: 0.8 }); if (g) noise(G, g.x, g.y, 25, true); }
    if (R.gen <= 0) { for (const ex of G.exits) if (ex.power && !ex.open) { ex.open = true; ex.h.set(true); } G.ui.banner?.('전원 공급 완료', '화물 엘리베이터가 움직인다', 3); play('door'); }
  }
  // 탈출
  if (!p.dead && !p.down) {
    const ex = G.exits.find(e => e.open && Math.hypot(e.tx * TS + TS / 2 - p.x, e.ty * TS + TS / 2 - p.y) < 1.5 * M);
    if (ex) { if (R.extractT === 0) play('alarm', { vol: 0.5 }); R.extractT += dt; if (R.extractT >= 6) { R.extractT = 0; extract(ex); return; } }
    else R.extractT = 0;
    if (R.left <= 60 && R.left + dt > 60) { play('alarm'); G.ui.banner?.('1분 남았다', '탈출구로 가라', 2.5); }
    if (R.left <= 0) die('time');
    scareEvent(dt);
  }
  updateFx(dt);
  G.lv.update(dt, G.cam.position);
  updateCamera(dt);
  const it = !p.dead && !p.down && !G.looting && interactable();
  G.ui.prompt?.(p.down ? `쓰러짐 — 동료를 기다린다 ${Math.ceil(p.downT)}초` : it ? `[E] ${it.use}` : '');
}
// 쓰러진 상태: 피를 흘리며 동료를 기다린다
function updateDown(dt) {
  const p = G.p, R = G.raid;
  p.vx = p.vy = 0; p.downT -= dt;
  p.a += G.input.dx * 0.0022 * G.opt.sens; G.input.dx = G.input.dy = 0;
  if (p.downT <= 0 || !G.net?.matesAlive()) { p.down = false; die(p.downKind || 'bleed'); return; }
  if (R.left <= 0) { p.down = false; die('time'); }
}

// 방장이 죽거나 탈출해도, 동료가 남아 있으면 세계는 계속 돌아간다
export function bgTick(dt) {
  if (G._ticked) { G._ticked = false; return; }
  if (G.inRaid || !G.L || !G.net?.host || !G.net.matesInRaid()) return;
  const R = G.raid;
  R.t += dt; R.left -= dt;
  if ((G.flowT -= dt) <= 0) { G.flowT = 0.25; flowMulti(G.L, players(G), 40); }
  updateEnemies(G, dt);
  if (R.gen > 0) { R.gen -= dt; if (R.gen <= 0) for (const ex of G.exits) if (ex.power) ex.open = true; }
}

// ───────── 직업 기술 (Z) ─────────
export function useSkill() {
  const p = G.p, C = G.cls, sk = C.skill;
  if (!G.inRaid || p.dead || p.down) return;
  if (p.skillCd > 0) { play('deny'); G.toast(`${sk.name}: ${Math.ceil(p.skillCd)}초 뒤 사용 가능`); return; }
  p.skillCd = sk.cd;
  const at = (col, n = 30) => particles(p.x * U, 1, p.y * U, n, col, 4, 3, 0.8);
  switch (sk.id) {
    case 'adrenaline': p.buffT = 8; p.stamina = 1; play('skill'); play('heart', { vol: 1 }); G.fovKick = -6; break;
    case 'summon':
      play('summon'); G.shake(0.3); at(0xd8d0b8, 40);
      skillNet('summon', p.x, p.y, p.a);
      break;
    case 'dominate':
      play('roar', { vol: 1.3 }); G.shake(0.5); at(0x90ff60, 50);
      skillNet('dominate', p.x, p.y, p.a);
      break;
    case 'blink': {
      const ca = Math.cos(p.a), sa = Math.sin(p.a);
      let d = 0; while (d < 8 * M && !SOLID_P[G.L.at(p.x + ca * (d + 8), p.y + sa * (d + 8))]) d += 4;
      burst(p.x * U, 1.2, p.y * U, 2.5, 0.4, glow(170, 60, 255));
      p.x += ca * d; p.y += sa * d; p.invis = 5;
      burst(p.x * U, 1.2, p.y * U, 2.5, 0.4, glow(170, 60, 255));
      play('blink'); G.fovKick = 10;
      for (const e of G.enemies) if (e.tg === p) e.tg = null;
      break;
    }
    case 'mark':
      play('mark');
      for (const e of G.enemies) if (!e.ally && Math.hypot(e.x - p.x, e.y - p.y) < 30 * M) addMark(e, 0xff3020, 8, '!');
      break;
    case 'treasure': {
      play('mark'); let n = 0;
      for (const pr of G.props) {
        if (!pr.container || pr.used || pr.dead || Math.hypot(pr.x - p.x, pr.y - p.y) > 25 * M) continue;
        if (!pr.loot) { pr.loot = rollLoot(pr.kind, G.zone.tier); pr.loot.forEach(o => { if (o.id === 'note') o.lore = pickLore(); }); pr.shown = 0; }
        const best = pr.loot.reduce((a, o) => Math.max(a, ITEMS[o.id].r), -1);
        if (best < 0) continue;
        addMark({ x: pr.x, y: pr.y, ht: 1.2 }, best >= 3 ? 0xff60ff : best >= 2 ? 0xffc030 : 0x9a9a9a, 12, best >= 2 ? '$' : '·'); n++;
      }
      G.toast(n ? `${n}곳에서 무언가 느껴진다` : '근처에 아무것도 없다');
      break;
    }
    case 'heal':
      play('heal'); at(0x60ff90, 40);
      p.hp = Math.min(p.maxHp, p.hp + 40);
      for (const m of G.mates || []) if (!m.dead && !m.out && !m.down && Math.hypot(m.x - p.x, m.y - p.y) < 8 * M) G.net?.healMate(m.id, 40);
      break;
  }
  G.ui.skill?.();
}
// 몬스터를 만드는 기술은 방장 세계에서 실행된다
function skillNet(id, x, y, a) { if (G.remoteEnemies) G.net?.send({ t: 'skill', id, x, y, a }); else doSkill(id, x, y, a, G.myId ?? 'me'); }
export function doSkill(id, x, y, a, owner) {
  if (!G.L) return;
  if (id === 'summon') {
    for (let i = 0, n = 0; i < 9 && n < 3; i++) {
      const aa = a + (i - 1) * 0.9 + (i > 2 ? Math.PI : 0), s = nearFloor(G.L, x + Math.cos(aa) * 2 * M, y + Math.sin(aa) * 2 * M, 1.2 * M);
      if (!s || Math.hypot(s.x - x, s.y - y) < 1.2 * M) continue;
      n++;
      const e = spawnEnemy(G, 'skeleton', s.x, s.y, { alert: true });
      setAlly(G, e, owner, 25); e.a = a;
      burst(s.x * U, 0.6, s.y * U, 1.6, 0.4, glow(120, 220, 255));
    }
  } else if (id === 'dominate') {
    for (const e of G.enemies) {
      if (e.ally || e.def.boss || e.def.summon || e.def.id === 'stalker' || Math.hypot(e.x - x, e.y - y) > 12 * M) continue;
      setAlly(G, e, owner, 15);
      burst(e.x * U, 1.6, e.y * U, 1, 0.3, glow(120, 255, 80));
    }
  }
}
// 벽 너머로 보이는 표식
const markTex = {};
function addMark(ref, col, t, ch) {
  const k = col + ch;
  if (!markTex[k]) {
    const c = document.createElement('canvas'); c.width = c.height = 16; const x = c.getContext('2d');
    x.fillStyle = '#000'; x.fillRect(4, 0, 8, 12); x.fillStyle = '#' + col.toString(16).padStart(6, '0'); x.fillRect(5, 1, 6, 10);
    x.fillStyle = '#000'; x.font = 'bold 10px monospace'; x.textAlign = 'center'; x.fillText(ch, 8, 9);
    x.fillStyle = '#' + col.toString(16).padStart(6, '0'); x.fillRect(7, 12, 2, 3);
    markTex[k] = toTex(c, false);
  }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: markTex[k], depthTest: false, depthWrite: false, transparent: true, fog: false }));
  s.renderOrder = 999; s.scale.set(0.45, 0.45, 1);
  G.scene.add(s);
  G.marks.push({ s, ref, t });
}
function updateMarks(dt) {
  if (!G.marks.length) return;
  for (const m of G.marks) {
    m.t -= dt;
    const r = m.ref;
    if (r.state === 'dead') m.t = 0;
    m.s.position.set(r.x * U, (r.ht || 1.8) + 0.5 + Math.sin(G.raid.t * 4) * 0.05, r.y * U);
    m.s.material.opacity = Math.min(1, m.t);
    if (m.t <= 0) G.scene.remove(m.s);
  }
  G.marks = G.marks.filter(m => m.t > 0);
}

function updatePlayer(dt) {
  const p = G.p, L = G.L, inp = G.input, ars = G.arsenal;
  const sens = 0.0022 * G.opt.sens * (ars.ads > 0.5 ? (ars.cur === 'sniper' ? 0.25 : 0.6) : 1);
  p.a += inp.dx * sens; p.pitch -= inp.dy * sens;
  const rr = p.rec * Math.min(1, dt * 5); p.rec -= rr; p.pitch -= rr * 0.55;
  p.pitch = Math.max(-1.45, Math.min(1.45, p.pitch));
  inp.dx = inp.dy = 0;
  const tile = L.at(p.x, p.y);
  const fwd = G.looting ? 0 : inp.my, side = G.looting ? 0 : inp.mx, len = Math.hypot(fwd, side) || 1;
  const wantSprint = inp.sprint && fwd > 0.3 && p.stamina > 0.05 && !(ars.ads > 0.5);
  p.sprinting = wantSprint && (p.sprinting || p.stamina > 0.2);
  // 가방이 무거우면 느려진다
  const load = used() / Math.max(1, capacity());
  let speed = (p.sprinting ? 5.6 : 3.4) * M * ars.slowFactor() * (1 - load * 0.15) * (G.cls.spd || 1) * (p.buffT > 0 ? 1.25 : 1);
  if (tile === T.WATER) speed *= 0.6;
  const ca = Math.cos(p.a), sa = Math.sin(p.a);
  const tvx = (ca * fwd - sa * side) / Math.max(1, len) * speed, tvy = (sa * fwd + ca * side) / Math.max(1, len) * speed;
  const acc = Math.min(1, dt * 10);
  p.vx += (tvx - p.vx) * acc; p.vy += (tvy - p.vy) * acc;
  p.stamina = Math.max(0, Math.min(1, p.stamina + (p.sprinting ? (p.buffT > 0 ? 0 : -dt / 5 * (G.cls.stamina || 1)) : dt / 7)));
  const kx = p.knx * dt * 6, ky = p.kny * dt * 6; p.knx -= kx; p.kny -= ky;
  moveBody(L, p, p.vx * dt + kx, p.vy * dt + ky, SOLID_P);
  for (const pr of G.props) {
    if (pr.dead || !pr.solid) continue;
    const dx = p.x - pr.x, dy = p.y - pr.y, d = Math.hypot(dx, dy), r2 = p.r + pr.r;
    if (d < r2 && d > 0.01) { p.x = pr.x + dx / d * r2; p.y = pr.y + dy / d * r2; }
  }
  const sp = Math.hypot(p.vx, p.vy) * U;
  if (sp > 0.5) {
    p.bob += dt * (p.sprinting ? 13 : 9);
    if ((p.stepT -= dt * sp) <= 0) { p.stepT = 1.35; play(tile === T.WATER ? 'water' : 'step', { vol: p.sprinting ? 0.6 : 0.35, gap: 100 }); if (p.sprinting && !G.cls.quiet) noise(G, p.x, p.y, 7, true); }
  }
  if (tile === T.LAVA && (p.burnT -= dt) <= 0) { p.burnT = 0.35; G.hurt(7, p.x, p.y, 'lava'); }
  if (tile === T.SPIKES && (G.raid.t % 2.4) < 0.9 && (p.spikeT -= dt) <= 0) { p.spikeT = 0.8; G.hurt(12, p.x, p.y, 'spike'); }
  if (p.healT > 0) { const k = Math.min(p.healT, dt); p.healT -= k; p.hp = Math.min(p.maxHp, p.hp + p.healR * k); }
  if (G.flashOn) { G.battery = Math.max(0, G.battery - dt * 0.3 * (G.cls.battery || 1)); if (G.battery <= 0) useBattery(); }
  if (G.flicker > 0) G.flicker -= dt;
  if (p.hp < 30 && (G.heartT = (G.heartT || 0) - dt) <= 0) { G.heartT = 0.4 + p.hp / 60; play('heart', { vol: 0.9 }); }
}

function updateCamera(dt) {
  const p = G.p, cam = G.cam, ars = G.arsenal;
  const bobK = Math.min(1, Math.hypot(p.vx, p.vy) * U / 3.4) * (1 - ars.ads * 0.8);
  let eyeH = 1.6 + Math.sin(p.bob * 2) * 0.035 * bobK;
  if (p.dead) eyeH = Math.max(0.3, 1.6 - G.deathT * 2.5);
  else if (p.down) eyeH = 0.45;
  cam.position.set(p.x * U, eyeH, p.y * U);
  G.shakeV = Math.max(0, (G.shakeV || 0) - dt * 2);
  const sh = G.shakeV * G.shakeV * 0.08;
  cam.rotation.set(p.pitch + (Math.random() - 0.5) * sh, -p.a - Math.PI / 2 + (Math.random() - 0.5) * sh, p.dead ? Math.min(1.2, G.deathT * 2) : Math.sin(p.bob) * 0.006 * bobK, 'YXZ');
  const w = ars.w, zoom = w?.zoom && ars.ads > 0.9 ? w.zoom : 1 + ars.ads * 0.25;
  G.fovKick = Math.max(0, (G.fovKick || 0) - dt * 30);
  const fov = G.opt.fov / zoom * (p.sprinting ? 1.06 : 1) - G.fovKick;
  if (Math.abs(cam.fov - fov) > 0.05) { cam.fov += (fov - cam.fov) * Math.min(1, dt * 18); cam.updateProjectionMatrix(); }
  let k = G.flashOn ? 1 : 0;
  if (G.flashOn && G.battery < 20) k *= 0.35 + G.battery / 20 * 0.65 - (Math.random() < 0.04 ? 0.4 : 0);
  if (G.flashOn && G.battery <= 0) k = 0.08;
  if (G.flicker > 0) k *= Math.random() < 0.5 ? 0 : 0.3;
  G.torch.intensity = 45 * Math.max(0, k);
  ars.amb.intensity = 0.35 + 0.6 * Math.max(0, k);
  ars.sun.intensity = 0.6 + 1.8 * Math.max(0, k);
  G.muzzleT = Math.max(0, (G.muzzleT || 0) - dt);
  G.muzzleLight.intensity = G.muzzleT > 0 ? 18 : 0;
  if (G.muzzleT > 0) G.muzzleLight.position.copy(cam.position).addScaledVector(G.lookDir(), 0.8);
  G.blastT = Math.max(0, (G.blastT || 0) - dt);
  G.blastLight.intensity = G.blastT * 300;
}
