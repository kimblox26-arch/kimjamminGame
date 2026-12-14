// 인간형 몬스터: 종류, 감지, 추적, 공격, 특수 능력, 우두머리, 투사체
import * as THREE from 'three';
import { TS, TILE, OPAQUE, SOLID_E, lineClear, flowStep, moveBody, nearFloor } from '../../abyss/js/world.js';
import { buildHumanoid, pose } from './humanoid.js';
import { play } from './sound.js';
import { particles, addDecal, burst } from './fx.js';
import { U } from './level.js';
import { glow } from './textures.js';

const M = 1 / U; // 미터 → 픽셀
export const TYPES = {
  walker: { id: 'walker', name: '감염자', hp: 60, dmg: 12, spd: 1.35, r: 7, h: 1.85, reach: 1.5, atkT: 0.85, cd: 1.3, mode: 'zombie', skin: '#7d8a6a', cloth: '#3d3a34', eye: 0xff3020, scale: 1, score: 10, voice: 'groan' },
  runner: { id: 'runner', name: '질주자', hp: 42, dmg: 9, spd: 4.3, r: 6, h: 1.8, reach: 1.4, atkT: 0.55, cd: 0.8, mode: 'run', skin: '#9a8676', cloth: '#5a2a22', eye: 0xff5a20, scale: 0.97, score: 15, voice: 'scream', mouth: 1 },
  brute: { id: 'brute', name: '도살자', hp: 280, dmg: 30, spd: 1.65, r: 10, h: 2.4, reach: 2.0, atkT: 1.2, cd: 1.8, mode: 'zombie', skin: '#a07a6a', cloth: '#2a2420', eye: 0xffa020, scale: 1.32, wide: 1.35, score: 45, voice: 'growl', heavy: true, charge: true },
  spitter: { id: 'spitter', name: '구토자', hp: 70, dmg: 13, spd: 1.6, r: 7, h: 1.85, reach: 1.5, atkT: 0.9, cd: 2.2, mode: 'zombie', skin: '#7a9a4a', cloth: '#4a5a2a', eye: 0xb0ff30, scale: 1, score: 20, voice: 'groan', mouth: 1, ranged: 'acid' },
  screamer: { id: 'screamer', name: '비명자', hp: 55, dmg: 8, spd: 2.4, r: 6, h: 1.9, reach: 1.4, atkT: 0.6, cd: 1, mode: 'run', skin: '#c8b8a8', cloth: '#d8d0c0', eye: 0xffffff, scale: 1.04, longArms: 1.2, score: 25, voice: 'shriek', mouth: 1, scream: true },
  crawler: { id: 'crawler', name: '기어다니는 것', hp: 36, dmg: 10, spd: 3.1, r: 7, h: 0.65, reach: 1.3, atkT: 0.5, cd: 0.9, mode: 'crawl', skin: '#6a6a5a', cloth: '#2a2a2a', eye: 0xff2020, scale: 1, longArms: 1.3, score: 15, voice: 'growl', low: true },
  skeleton: { id: 'skeleton', name: '해골 병사', hp: 90, dmg: 16, spd: 3.8, r: 6, h: 1.8, reach: 1.5, atkT: 0.5, cd: 0.85, mode: 'run', skin: '#d8d2c0', cloth: '#2e2a3c', eye: 0x40c0ff, scale: 0.95, score: 0, voice: 'growl', summon: true },
  stalker: { id: 'stalker', name: '그림자', hp: 110, dmg: 24, spd: 5.5, r: 7, h: 2.1, reach: 1.6, atkT: 0.5, cd: 1.2, mode: 'run', skin: '#141418', cloth: '#0a0a0c', eye: 0xffffff, scale: 1.13, longArms: 1.3, score: 40, voice: 'whisper', stalker: true },
};
export const BOSSES = {
  crypt: { zone: 'crypt', id: 'b_crypt', name: '묘지기 도살자', hp: 2200, dmg: 32, spd: 2.0, r: 14, h: 3.2, reach: 2.6, atkT: 1.1, cd: 1.2, mode: 'zombie', skin: '#8a6a5a', cloth: '#1e1a18', eye: 0xff2000, scale: 1.75, wide: 1.4, score: 500, voice: 'roar', boss: true, heavy: true, charge: true, moves: ['slam', 'charge', 'summon'], minion: 'walker' },
  fungal: { zone: 'fungal', id: 'b_fungal', name: '숙주', hp: 2500, dmg: 26, spd: 1.7, r: 14, h: 3.1, reach: 2.4, atkT: 1.0, cd: 1.2, mode: 'zombie', skin: '#6a8a3a', cloth: '#3a4a1a', eye: 0xc0ff40, scale: 1.7, wide: 1.5, mouth: 1, score: 600, voice: 'roar', boss: true, heavy: true, moves: ['slam', 'volley', 'summon'], minion: 'spitter' },
  frost: { zone: 'frost', id: 'b_frost', name: '얼어붙은 자', hp: 2700, dmg: 30, spd: 3.2, r: 12, h: 3.0, reach: 2.4, atkT: 0.8, cd: 1.0, mode: 'run', skin: '#b8c8d8', cloth: '#506070', eye: 0x60c0ff, scale: 1.6, longArms: 1.3, score: 700, voice: 'roar', boss: true, heavy: true, charge: true, moves: ['charge', 'slam', 'throw'], minion: 'runner' },
  infernal: { zone: 'infernal', id: 'b_infernal', name: '소각로 관리인', hp: 3200, dmg: 34, spd: 2.0, r: 14, h: 3.3, reach: 2.6, atkT: 1.0, cd: 1.1, mode: 'zombie', skin: '#5a3a2a', cloth: '#2a1a12', eye: 0xff8000, scale: 1.8, wide: 1.5, score: 800, voice: 'roar', boss: true, heavy: true, moves: ['volley', 'slam', 'charge', 'summon'], minion: 'brute', fire: true },
  void: { zone: 'void', id: 'b_void', name: '그것', hp: 3800, dmg: 38, spd: 4.0, r: 12, h: 3.4, reach: 2.6, atkT: 0.7, cd: 0.9, mode: 'run', skin: '#0c0a14', cloth: '#06040a', eye: 0xff00ff, scale: 1.7, longArms: 1.5, score: 1000, voice: 'roar', boss: true, heavy: true, moves: ['blink', 'slam', 'summon', 'volley'], minion: 'stalker', stalker: false },
  // 구역마다 두 번째 보스 (둘 중 하나가 나온다)
  bone: { zone: 'crypt', id: 'b_bone', name: '해골 거인', hp: 2000, dmg: 30, spd: 2.6, r: 13, h: 3.3, reach: 2.6, atkT: 0.9, cd: 1.1, mode: 'run', skin: '#d8d0b8', cloth: '#2a2420', eye: 0x40c0ff, scale: 1.8, score: 550, voice: 'roar', boss: true, heavy: true, crown: 1, moves: ['leap', 'slam', 'ring', 'summon'], minion: 'walker', proj: 'bone', drop: 'axe' },
  brood: { zone: 'fungal', id: 'b_brood', name: '거미 어미', hp: 2300, dmg: 24, spd: 3.4, r: 15, h: 1.5, reach: 2.2, atkT: 0.7, cd: 0.9, mode: 'crawl', skin: '#4a4a32', cloth: '#1a1a10', eye: 0xff3020, scale: 2.3, longArms: 1.6, score: 650, voice: 'roar', boss: true, heavy: true, low: true, mouth: 1, moves: ['summon', 'volley', 'charge', 'summon'], minion: 'crawler', drop: 'smg' },
  yeti: { zone: 'frost', id: 'b_yeti', name: '설인', hp: 3000, dmg: 34, spd: 2.8, r: 15, h: 3.2, reach: 2.8, atkT: 1.0, cd: 1.1, mode: 'zombie', skin: '#e0e4ea', cloth: '#c8ccd4', eye: 0x2080ff, scale: 1.85, wide: 1.6, longArms: 1.25, score: 750, voice: 'roar', boss: true, heavy: true, moves: ['leap', 'throw', 'slam', 'leap'], minion: 'runner', proj: 'ice', drop: 'crossbow' },
  pyre: { zone: 'infernal', id: 'b_pyre', name: '불꽃 사제', hp: 2900, dmg: 30, spd: 2.4, r: 12, h: 3.2, reach: 2.4, atkT: 0.9, cd: 1.0, mode: 'zombie', skin: '#3a2018', cloth: '#7a1a0a', eye: 0xffc020, scale: 1.65, crown: 1, score: 850, voice: 'roar', boss: true, heavy: true, moves: ['ring', 'volley', 'blink', 'summon'], minion: 'spitter', fire: true, drop: 'flamer' },
  choir: { zone: 'void', id: 'b_choir', name: '울부짖는 성가대장', hp: 3600, dmg: 36, spd: 3.4, r: 12, h: 3.6, reach: 2.6, atkT: 0.75, cd: 0.9, mode: 'run', skin: '#d8d0d8', cloth: '#1a0a22', eye: 0xffffff, scale: 1.8, longArms: 1.4, mouth: 1, score: 1100, voice: 'roar', boss: true, heavy: true, moves: ['ring', 'summon', 'blink', 'leap'], minion: 'screamer', proj: 'dark', drop: 'launcher' },
};
const POOL = [
  ['walker', 1, 10], ['crawler', 1, 4], ['runner', 2, 5], ['spitter', 3, 4], ['brute', 5, 2], ['screamer', 6, 2], ['stalker', 9, 1.2],
];
export function pickType(floor) {
  const list = POOL.filter(p => floor >= p[1]);
  let s = list.reduce((a, p) => a + p[2], 0) * Math.random();
  for (const p of list) if ((s -= p[2]) <= 0) return p[0];
  return 'walker';
}

let scene, root, projs = [];
const ACID = glow(150, 255, 60), FIRE = glow(255, 130, 40), DARK = glow(200, 60, 255), ALLY = glow(90, 255, 160), BONE = glow(255, 245, 210), ICE = glow(150, 220, 255);
const PTEX = { acid: ACID, fire: FIRE, dark: DARK, bone: BONE, ice: ICE };
export function initEnemies(sc) { scene = sc; root = new THREE.Group(); scene.add(root); }
export function clearEnemies(G) {
  for (const e of [...G.enemies, ...G.corpses]) root.remove(e.h.root);
  for (const p of projs) scene.remove(p.s);
  G.enemies.length = 0; G.corpses.length = 0; projs = [];
  G.eMap = new Map();
}
export const defOf = id => TYPES[id] || Object.values(BOSSES).find(b => b.id === id);

export function spawnEnemy(G, id, x, y, o = {}) {
  const def = o.def || TYPES[id];
  const f = G.floor, k = def.boss ? 1 + 0.03 * (f - 1) : def.summon ? 1 + 0.05 * (f - 1) : 1 + 0.09 * (f - 1) + (f > 20 ? 0.04 * (f - 20) ** 1.3 : 0);
  const h = buildHumanoid(def, G.opt.shadows);
  h.root.rotation.order = 'YXZ';
  root.add(h.root);
  const mp = def.boss ? 1 + 0.5 * (G.teamN - 1 || 0) : 1; // 여럿이 오면 우두머리가 더 단단하다
  const e = {
    def, h, x, y, r: def.r, ht: (def.low ? 0.7 : 1.82) * def.scale, a: Math.random() * 6.28, hp: def.hp * k * mp, maxHp: def.hp * k * mp, dmg: def.dmg * (1 + 0.05 * (f - 1)),
    state: o.alert ? 'chase' : 'idle', t: Math.random() * 10, walk: 0, move: 0, atk: -1, cd: 0.5, flinch: 0, dead: 0, fallDir: 1,
    lookT: Math.random() * 0.3, losT: 0, los: false, wander: null, chargeT: 0, chargeCd: 3, seen: false, unseenT: 0, moveCd: 2, voiceT: 2 + Math.random() * 6,
    screamed: false, phase: 1, moveName: null, moveT: 0, tg: null, tgT: 0, nid: o.nid ?? (G.nidSeq = (G.nidSeq || 0) + 1),
  };
  G.enemies.push(e);
  G.eMap?.set(e.nid, e);
  if (def.boss) G.boss = e;
  return e;
}

// 아군(소환·지배) 표시: 머리 위 초록 불꽃
export function setAlly(G, e, owner, t, on = true) {
  e.ally = on; e.owner = owner; e.allyT = t;
  if (on && !e.allyMark) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: ALLY, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false })); s.scale.setScalar(0.5); s.position.y = (e.def.low ? 0.9 : 2.15); e.h.root.add(s); e.allyMark = s; }
  if (!on && e.allyMark) { e.h.root.remove(e.allyMark); e.allyMark = null; }
  if (on) { e.state = 'chase'; e.tg = null; e.provoked = true; }
}

// ───────── 대상: 플레이어들(나 + 동료) / 아군 몬스터 ─────────
export function players(G) {
  const out = [];
  if (G.p && G.inRaid && !G.p.dead && !G.p.out) out.push(G.p);
  if (G.mates) for (const m of G.mates) if (!m.dead && !m.out) out.push(m);
  return out;
}
const ZOMBIE = new Set(['walker', 'runner', 'brute', 'spitter', 'screamer', 'crawler']);
function validT(G, e, t) {
  if (!t) return false;
  if (t.def) return t.state !== 'dead' && t.ally !== e.ally;
  if (t.dead || t.out || t.down || t.invis > 0) return false;
  if (t !== G.p && !t.remote) return false;
  return true;
}
function pickTarget(G, e) {
  let best = null, bd = Infinity;
  if (e.ally) {
    for (const o of G.enemies) if (!o.ally && o.state !== 'dead') { const d = Math.hypot(o.x - e.x, o.y - e.y); if (d < 22 * M && d < bd) { bd = d; best = o; } }
    return best;
  }
  for (const pl of players(G)) {
    if (pl.down || pl.invis > 0) continue;
    const d = Math.hypot(pl.x - e.x, pl.y - e.y);
    // 좀비의 왕: 감염자들은 건드리기 전까지 덤비지 않는다
    if (pl.stealth && !e.provoked && ZOMBIE.has(e.def.id) && d > 1.2 * M) continue;
    if (d < bd) { bd = d; best = pl; }
  }
  for (const o of G.enemies) if (o.ally && o.state !== 'dead') { const d = Math.hypot(o.x - e.x, o.y - e.y) * 1.3; if (d < 12 * M && d < bd) { bd = d; best = o; } }
  return best;
}
function ownerOf(G, e) { return e.owner === G.myId || e.owner == null ? (G.p && !G.p.dead ? G.p : null) : G.mates?.find(m => m.id === e.owner && !m.dead); }
// 대상에게 피해: 나 / 동료(네트워크) / 몬스터
function hurtT(G, e, T, dmg, kind, kx = 0, ky = 0) {
  if (T === G.p) { G.hurt(dmg, e.x, e.y, kind); if (kx || ky) G.knock(kx, ky); }
  else if (T.remote) G.net?.hurtMate(T.id, dmg, e.x, e.y, kind, kx, ky);
  else if (T.def) hitEnemy(G, T, dmg, { dir: [T.x - e.x, T.y - e.y], byAlly: e.ally, byEnemy: !e.ally });
}

function alert(G, e, quiet) {
  if (e.state !== 'idle') return;
  e.state = 'chase';
  if (!quiet) play(e.def.voice === 'whisper' ? 'whisper' : e.def.voice, { dist: dist(G, e) * U, gap: 200 });
  if (e.def.scream && !e.screamed) {
    e.screamed = true; e.moveName = 'scream'; e.moveT = 1.6;
    play('shriek', { dist: dist(G, e) * U, vol: 1.4 });
    G.shake(0.3);
    noise(G, e.x, e.y, 30, true);
    for (let i = 0; i < 2 + (G.floor > 10 ? 1 : 0); i++) {
      const s = nearFloor(G.L, e.x, e.y, 5 * M);
      if (s) spawnEnemy(G, 'runner', s.x, s.y, { alert: true });
    }
  }
}
export function noise(G, x, y, meters, quiet = false) {
  if (G.remoteEnemies) { G.net?.noise(x, y, meters); return; }
  const r2 = (meters * M) ** 2;
  for (const e of G.enemies) if (e.state === 'idle' && (e.x - x) ** 2 + (e.y - y) ** 2 < r2) alert(G, e, quiet || Math.random() < 0.6);
}
const dist = (G, e) => Math.hypot(G.p.x - e.x, G.p.y - e.y);
const angDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };

// 대상(플레이어)의 시야 안에 있는가 (그림자 전용)
function inView(G, e, p) {
  const a = Math.atan2(e.y - p.y, e.x - p.x);
  return Math.abs(angDiff(p.a, a)) < 0.85 && lineClear(G.L, p.x, p.y, e.x, e.y);
}

export function hitEnemy(G, e, dmg, o = {}) {
  if (e.state === 'dead') return { killed: false };
  const head = !!o.head;
  const hx = o.x ?? e.x * U, hy = o.y ?? 1.2, hz = o.z ?? e.y * U;
  if (!o.quietFx) {
    particles(hx, hy, hz, head ? 22 : 12, e.def.stalker ? 0x101010 : e.def.summon ? 0xd8d0b8 : 0x8a0a0a, 3, 2, 0.7);
    if (Math.random() < 0.35 && !e.def.summon) addDecal('blood', e.x * U + (Math.random() - 0.5), 0, e.y * U + (Math.random() - 0.5), 'y', 1, 0.5 + Math.random() * 0.6);
  }
  // 손님 쪽: 판정은 방장이 한다
  if (G.remoteEnemies && !o.fromNet) {
    G.net?.hit(e.nid, dmg, o);
    e.flinch = Math.min(1, e.flinch + (e.def.heavy ? dmg / 200 : dmg / 40));
    return { killed: false, head, dmg, remote: true };
  }
  dmg *= head ? (e.def.boss ? 1.6 : 2.3) : 1;
  e.hp -= dmg;
  e.flinch = Math.min(1, e.flinch + (e.def.heavy ? dmg / 200 : dmg / 40));
  if (!e.def.heavy && o.knock) { e.x += o.knock[0] * o.k; e.y += o.knock[1] * o.k; }
  if (!o.byEnemy) e.provoked = true;
  if (e.state === 'idle') alert(G, e);
  if (o.src != null && !e.ally && !o.byAlly) e.lastBy = o.src;
  if (e.def.stalker && e.hp > 0 && Math.random() < 0.25) e.unseenT = 99; // 맞으면 가끔 사라진다
  if (e.hp <= 0) { e.killer = o.byAlly ? 'ally' : o.byEnemy ? 'enemy' : (o.src ?? G.myId ?? 'me'); kill(G, e, o.dir); return { killed: true, head, dmg }; }
  return { killed: false, head, dmg };
}
export function kill(G, e, dir) {
  if (e.state === 'dead' && e.dead) return;
  e.state = 'dead'; e.atk = -1; e.dead = 0.001;
  if (dir) e.fallDir = Math.cos(e.a - Math.atan2(dir[1], dir[0])) < 0 ? 1 : -1;
  if (e.allyMark) { e.h.root.remove(e.allyMark); e.allyMark = null; }
  play(e.def.boss ? 'roar' : 'die', { dist: dist(G, e) * U, vol: e.def.boss ? 1.5 : 1 });
  if (!e.def.summon) addDecal('blood', e.x * U, 0, e.y * U, 'y', 1, 1.2 * e.def.scale + Math.random() * 0.5);
  else particles(e.x * U, 0.8, e.y * U, 30, 0xd8d0b8, 3, 3, 0.8);
  const i = G.enemies.indexOf(e);
  if (i >= 0) G.enemies.splice(i, 1);
  G.eMap?.delete(e.nid);
  G.corpses.push(e);
  if (G.corpses.length > 30) root.remove(G.corpses.shift().h.root);
  if (G.boss === e) G.boss = null;
  if (!e.puppet) G.net?.enemyDied(e);
  G.onKill(e);
}

// 투사체: 맞는지는 각자 자기 플레이어만 판정한다
export function spawnProj(G, kind, sx, sy, sz, vx, vy, vz, dmg) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: PTEX[kind] || DARK, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  s.scale.setScalar(kind === 'acid' ? 0.5 : 0.8);
  s.position.set(sx, sy, sz);
  scene.add(s);
  projs.push({ s, kind, dmg, vx, vz, vy, life: 4, g: 9 });
  play('spit', { dist: Math.hypot(sx - G.p.x * U, sz - G.p.y * U) });
}
function projectile(G, e, kind, tx, ty, speed = 11, dmg = e.dmg) {
  const sx = e.x * U, sz = e.y * U, sy = e.ht * 0.8;
  const dx = tx * U - sx, dz = ty * U - sz, d = Math.hypot(dx, dz) || 1;
  const t = d / speed;
  const v = [dx / t, (1.3 - sy) / t + 4.5 * t, dz / t];
  spawnProj(G, kind, sx, sy, sz, v[0], v[1], v[2], dmg);
  G.net?.proj(kind, sx, sy, sz, v[0], v[1], v[2], dmg);
}
function updateProjs(G, dt) {
  const p = G.p, px = p.x * U, pz = p.y * U, live = G.inRaid && !p.dead && !p.out;
  for (const q of projs) {
    q.life -= dt;
    q.vy -= q.g * dt;
    const s = q.s.position;
    s.x += q.vx * dt; s.y += q.vy * dt; s.z += q.vz * dt;
    let hit = false;
    if (live && (s.x - px) ** 2 + (s.z - pz) ** 2 < 0.45 ** 2 && s.y < 1.9) { G.hurt(q.dmg, s.x * M, s.z * M, q.kind); hit = true; }
    else if (OPAQUE[G.L.get(Math.floor(s.x / 2), Math.floor(s.z / 2))] || s.y < 0.05 || q.life <= 0) hit = true;
    if (hit) {
      q.life = 0;
      const col = q.kind === 'acid' ? 0x70d020 : q.kind === 'fire' ? 0xff7020 : 0xa040ff;
      particles(s.x, Math.max(0.1, s.y), s.z, 14, col, 3, 2, 0.5);
      if (s.y < 0.3) addDecal(q.kind === 'acid' ? 'acid' : 'scorch', s.x, 0, s.z, 'y', 1, 0.9);
      play('splat', { dist: Math.hypot(s.x - px, s.z - pz), gap: 60 });
      if (live && q.kind !== 'acid' && Math.hypot(s.x - px, s.z - pz) < 1.6) G.hurt(q.dmg * 0.5, s.x * M, s.z * M, q.kind);
      scene.remove(q.s); q.s.material.dispose();
    }
  }
  projs = projs.filter(q => q.life > 0);
}

// 여러 플레이어를 향한 흐름장 (가장 가까운 사람 쪽으로)
const DIR8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
export function flowMulti(L, srcs, maxD = 40) {
  L.tag++;
  const q = L.queue, tag = L.tag;
  let h = 0, t = 0;
  for (const s of srcs) {
    const x = Math.floor(s.x / TS), y = Math.floor(s.y / TS);
    if (x < 0 || y < 0 || x >= L.w || y >= L.h) continue;
    const i = y * L.w + x;
    if (L.flowTag[i] === tag) continue;
    L.flow[i] = 0; L.flowTag[i] = tag; q[t++] = i;
  }
  while (h < t) {
    const i = q[h++], x = i % L.w, y = (i / L.w) | 0, d = L.flow[i];
    if (d >= maxD) continue;
    for (const [dx, dy] of DIR8) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= L.w || ny >= L.h) continue;
      const j = ny * L.w + nx;
      if (L.flowTag[j] === tag || SOLID_E[L.tiles[j]]) continue;
      if (dx && dy && (SOLID_E[L.get(x + dx, y)] || SOLID_E[L.get(x, y + dy)])) continue;
      L.flowTag[j] = tag; L.flow[j] = d + 1; q[t++] = j;
    }
  }
}

export function updateEnemies(G, dt) {
  updateProjs(G, dt);
  if (G.remoteEnemies) updatePuppets(G, dt);
  else {
    // 서로 겹치지 않게 밀어내기
    const act = G.enemies.filter(e => e.state !== 'idle');
    for (let i = 0; i < act.length; i++) for (let j = i + 1; j < act.length; j++) {
      const a = act[i], b = act[j], dx = b.x - a.x, dy = b.y - a.y, rr = a.r + b.r, dd = dx * dx + dy * dy;
      if (dd < rr * rr && dd > 0.01) { const d = Math.sqrt(dd), push = (rr - d) / 2; a.x -= dx / d * push; a.y -= dy / d * push; b.x += dx / d * push; b.y += dy / d * push; }
    }
    G.plist = players(G);
    for (const e of [...G.enemies]) updateOne(G, e, dt);
  }
  for (const e of G.corpses) {
    if (e.dead < 1) { e.dead = Math.min(1, e.dead + dt * 2.2); e.h.root.visible = true; pose(e.h, { mode: e.def.mode === 'crawl' ? 'crawl' : 'zombie', walk: 0, move: 0, atk: -1, t: e.t, dead: e.def.mode === 'crawl' ? 0 : e.dead, fallDir: e.fallDir }); }
  }
}

function updateOne(G, e, dt) {
  const L = G.L, def = e.def;
  e.t += dt;
  // 가장 가까운 플레이어와의 거리 (멀리 있고 가만히 있으면 생략)
  let near = Infinity;
  for (const pl of G.plist) near = Math.min(near, Math.hypot(pl.x - e.x, pl.y - e.y));
  const dl = G.p ? Math.hypot(G.p.x - e.x, G.p.y - e.y) : Infinity;
  const far = near > 40 * M && !def.boss && !e.ally;
  e.h.root.visible = dl < 40 * M || def.boss;
  if (far && e.state === 'idle') return;
  // 아군 시간
  if (e.ally && (e.allyT -= dt) <= 0) {
    if (def.summon) { burst(e.x * U, 1, e.y * U, 2, 0.4, ALLY); kill(G, e); return; }
    setAlly(G, e, null, 0, false); e.state = 'chase';
  }
  e.cd -= dt; e.flinch = Math.max(0, e.flinch - dt * 3); e.chargeCd -= dt;
  if ((e.tgT -= dt) <= 0 || !validT(G, e, e.tg)) { e.tgT = 0.4 + Math.random() * 0.2; e.tg = pickTarget(G, e); }
  const p = e.tg;
  let mvx = 0, mvy = 0, spd = def.spd * M * (e.phase === 2 ? 1.25 : 1);
  if (!p && e.state === 'chase' && !e.ally) e.state = 'idle';

  if (e.state === 'idle') {
    e.move = 0;
    if (p && (e.lookT -= dt) <= 0) {
      e.lookT = 0.3 + Math.random() * 0.2;
      const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy);
      const lit = p === G.p ? G.flashOn : p.light;
      const range = (lit ? 18 : 10) * M;
      if ((d < range && lineClear(L, e.x, e.y, p.x, p.y) && (def.stalker || Math.abs(angDiff(e.a, Math.atan2(dy, dx))) < 1.6 || d < 6 * M)) || d < 2.5 * M) alert(G, e);
    }
    // 느린 배회
    if (!e.wander || Math.random() < dt * 0.15) e.wander = Math.random() < 0.5 ? null : { a: Math.random() * 6.28, t: 1 + Math.random() * 2 };
    if (e.wander && (e.wander.t -= dt) > 0) { mvx = Math.cos(e.wander.a) * spd * 0.3; mvy = Math.sin(e.wander.a) * spd * 0.3; e.a += angDiff(e.a, e.wander.a) * Math.min(1, dt * 3); }
    if ((e.voiceT -= dt) <= 0) { e.voiceT = 5 + Math.random() * 9; if (dl < 22 * M) play(def.voice === 'whisper' ? 'whisper' : 'groan', { dist: dl * U, vol: 0.6, gap: 400 }); }
  } else if (e.state === 'chase' && !p) {
    // 아군: 싸울 상대가 없으면 주인을 따라간다
    const o = ownerOf(G, e);
    e.move = 0;
    if (o) {
      const dx = o.x - e.x, dy = o.y - e.y, d = Math.hypot(dx, dy);
      const ta = Math.atan2(dy, dx); e.a += angDiff(e.a, ta) * Math.min(1, dt * 6);
      if (d > 2.5 * M) { mvx = Math.cos(e.a) * spd * 0.9; mvy = Math.sin(e.a) * spd * 0.9; e.move = 1; }
      if (d > 25 * M) { const s = nearFloor(L, o.x, o.y, 2 * M); if (s) { e.x = s.x; e.y = s.y; } }
    }
  } else if (e.state === 'chase') {
    const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy) || 1;
    const isPl = !p.def;
    if ((e.losT -= dt) <= 0) { e.losT = 0.2; e.los = d < 24 * M && lineClear(L, e.x, e.y, p.x, p.y, SOLID_E); }
    let tx = p.x, ty = p.y;
    if (!e.los && isPl) { const s = flowStep(L, e.x, e.y); if (s) { tx = s.x; ty = s.y; } }
    const ta = Math.atan2(ty - e.y, tx - e.x);
    e.a += angDiff(e.a, ta) * Math.min(1, dt * (def.heavy ? 4 : 8));
    if ((e.voiceT -= dt) <= 0) { e.voiceT = 3 + Math.random() * 5; if (dl < 30 * M) play(def.voice === 'whisper' ? 'whisper' : def.voice === 'groan' ? 'groan' : 'growl', { dist: dl * U, vol: 0.8, gap: 300 }); }
    const pr = p.r || 6;

    // 특수 행동 진행 중
    if (e.moveT > 0) {
      e.moveT -= dt;
      if (e.moveName === 'charge') {
        spd *= 3.2;
        mvx = Math.cos(e.a) * spd; mvy = Math.sin(e.a) * spd;
        if (d < (def.reach * def.scale * 0.6) * M + pr && !e.chargeHit) {
          e.chargeHit = true; hurtT(G, e, p, e.dmg * 1.2, 'charge', dx / d * 70, dy / d * 70); if (p === G.p) G.shake(0.6); play('slam', { dist: dl * U, vol: 1.2 });
          e.moveT = 0;
        }
        if (moveBody(L, e, mvx * dt, mvy * dt, SOLID_E)) { e.moveT = 0; play('slam', { dist: dl * U }); e.flinch = 1; }
        mvx = mvy = 0;
      } else if (e.moveName === 'leap') {
        // 포물선으로 뛰어올라 내려찍는다
        const k = 1 - Math.max(0, e.moveT) / e.leapLen;
        const nx = e.lx0 + (e.lx1 - e.lx0) * k, ny = e.ly0 + (e.ly1 - e.ly0) * k;
        moveBody(L, e, nx - e.x, ny - e.y, SOLID_E);
        mvx = mvy = 0;
        if (e.moveT <= 0) {
          G.shake(Math.max(0, 1 - dl / (14 * M)));
          play('slam', { dist: dl * U, vol: 1.6 });
          particles(e.x * U, 0.1, e.y * U, 50, def.proj === 'ice' ? 0xc8e0ff : 0x7a7068, 8, 4, 0.8);
          addDecal('scorch', e.x * U, 0, e.y * U, 'y', 1, 3.5);
          for (const t of [...G.plist, ...G.enemies.filter(o => o.ally)]) { const td = Math.hypot(t.x - e.x, t.y - e.y); if (td < 4 * M) hurtT(G, e, t, e.dmg * 1.4 * (1 - td / (4 * M) * 0.5), 'leap', (t.x - e.x) / (td + 1) * 110, (t.y - e.y) / (td + 1) * 110); }
        }
      } else if (e.moveName === 'blink' && e.moveT <= 0 && isPl) {
        const a = p.a + Math.PI + (Math.random() - 0.5) * 1.5, s = nearFloor(L, p.x + Math.cos(a) * 5 * M, p.y + Math.sin(a) * 5 * M, 2 * M);
        if (s) { burst(e.x * U, 1.5, e.y * U, 3, 0.4, DARK); e.x = s.x; e.y = s.y; burst(e.x * U, 1.5, e.y * U, 3, 0.4, DARK); play('static', { dist: dl * U, vol: 1 }); }
      }
      if (e.moveT <= 0) e.moveName = null;
      e.move = e.moveName === 'charge' ? 1 : 0;
    } else if (e.atk >= 0) {
      const prev = e.atk;
      e.atk += dt / def.atkT;
      if (prev < 0.6 && e.atk >= 0.6) {
        if (e.atkKind === 'melee') {
          const reach = (def.reach * def.scale * 0.75) * M + pr;
          if (d < reach * 1.25) hurtT(G, e, p, e.dmg, 'melee', def.heavy ? dx / d * 40 : 0, def.heavy ? dy / d * 40 : 0);
          if (def.heavy && p === G.p && d < reach * 1.25) G.shake(0.4);
          play(def.heavy ? 'slam' : 'attack', { dist: dl * U });
          if (def.heavy) particles(e.x * U + Math.cos(e.a) * 1.2, 0.1, e.y * U + Math.sin(e.a) * 1.2, 16, 0x6a6058, 4, 2, 0.6);
        } else if (e.atkKind === 'slam') {
          if (dl < 12 * M) G.shake(0.8 * (1 - dl / (12 * M)));
          play('slam', { dist: dl * U, vol: 1.4 });
          const cx = e.x + Math.cos(e.a) * 1.5 * M, cy = e.y + Math.sin(e.a) * 1.5 * M;
          particles(cx * U, 0.1, cy * U, 40, def.fire ? 0xff6020 : 0x7a7068, 7, 3, 0.8);
          addDecal('scorch', cx * U, 0, cy * U, 'y', 1, 3);
          for (const t of [...G.plist, ...G.enemies.filter(o => o.ally)]) if (Math.hypot(t.x - cx, t.y - cy) < 3.4 * M) hurtT(G, e, t, e.dmg * 1.3, 'slam', dx / d * 90, dy / d * 90);
        } else if (e.atkKind === 'acid') {
          projectile(G, e, 'acid', p.x + (p.vx || 0) * 0.3, p.y + (p.vy || 0) * 0.3, 11);
        } else if (e.atkKind === 'volley') {
          const kind = def.proj || (def.fire ? 'fire' : def.id === 'b_void' ? 'dark' : 'acid');
          for (let i = -2; i <= 2; i++) {
            const a = Math.atan2(dy, dx) + i * 0.22;
            projectile(G, e, kind, e.x + Math.cos(a) * d, e.y + Math.sin(a) * d, 12, e.dmg * 0.6);
          }
        } else if (e.atkKind === 'ring') {
          // 사방으로 퍼지는 고리
          const kind = def.proj || (def.fire ? 'fire' : 'dark'), n = e.phase === 2 ? 16 : 12, a0 = Math.random();
          for (let i = 0; i < n; i++) { const a = a0 + i / n * Math.PI * 2; projectile(G, e, kind, e.x + Math.cos(a) * 9 * M, e.y + Math.sin(a) * 9 * M, 10, e.dmg * 0.55); }
          play('roar', { dist: dl * U, vol: 1 });
        } else if (e.atkKind === 'throw') {
          for (let i = 0; i < 3; i++) projectile(G, e, def.proj || 'dark', p.x + (Math.random() - 0.5) * 3 * M, p.y + (Math.random() - 0.5) * 3 * M, 9 + i * 2, e.dmg * 0.7);
        }
      }
      if (e.atk >= 1) { e.atk = -1; e.cd = def.cd * (e.phase === 2 ? 0.7 : 1) * (0.8 + Math.random() * 0.4); }
      e.move = 0;
    } else if (e.flinch > 0.6 && !def.heavy) {
      e.move = 0;
    } else {
      // 공격 결정 (몬스터끼리는 근접만)
      const reach = (def.reach * def.scale * 0.75) * M + pr;
      let started = false;
      if (e.cd <= 0) {
        if (d < reach) { e.atk = 0; e.atkKind = def.boss && Math.random() < 0.4 ? 'slam' : 'melee'; started = true; }
        else if (isPl && def.ranged && e.los && d < 15 * M && d > 3 * M && Math.random() < 0.6) { e.atk = 0; e.atkKind = def.ranged; started = true; play('spit', { dist: dl * U, vol: 0.5 }); }
        else if (isPl && def.boss && e.los && (e.bossCd = (e.bossCd ?? 2) - dt) <= 0) { started = bossMove(G, e, d); }
        else if (isPl && def.charge && !def.boss && e.los && d > 4 * M && d < 13 * M && e.chargeCd <= 0) { e.moveName = 'charge'; e.moveT = 1.3; e.chargeHit = false; e.chargeCd = 6; play('roar', { dist: dl * U, vol: 0.9 }); started = true; }
      }
      if (!started) {
        // 그림자: 보이면 멈추고, 안 보이면 다가오거나 뒤로 순간이동
        if (def.stalker && isPl) {
          const seen = inView(G, e, p);
          if (seen && !e.seen && d < 15 * M && p === G.p) play('static', { vol: 0.5, gap: 1500 });
          e.seen = seen;
          if (seen) { spd = 0; e.unseenT = 0; }
          else if (d > 12 * M && (e.unseenT += dt) > 4 || e.unseenT > 90) {
            e.unseenT = 0;
            const a = p.a + Math.PI + (Math.random() - 0.5), s = nearFloor(L, p.x + Math.cos(a) * 8 * M, p.y + Math.sin(a) * 8 * M, 2 * M);
            if (s) { e.x = s.x; e.y = s.y; if (p === G.p) play('whisper', { dist: 6, vol: 1.2 }); }
          }
        }
        if (d > reach * 0.85) { mvx = Math.cos(e.a) * spd; mvy = Math.sin(e.a) * spd; }
        e.move = spd > 0 && (mvx || mvy) ? 1 : 0;
      }
    }
    if (e.moveName === 'scream') { mvx = mvy = 0; e.move = 0; }
  }
  if (mvx || mvy) {
    moveBody(L, e, mvx * dt, mvy * dt, SOLID_E);
    e.walk += dt * (def.mode === 'run' ? 11 : def.mode === 'crawl' ? 9 : 5) * Math.min(1.6, Math.hypot(mvx, mvy) / (def.spd * M));
  }
  // 용암 위에서는 피해 (우두머리 제외)
  if (!def.boss && L.at(e.x, e.y) === TILE.LAVA) hitEnemy(G, e, 40 * dt, { byEnemy: true, quietFx: true });
  if (e.state === 'dead') return;
  if (def.boss && e.phase === 1 && e.hp < e.maxHp * 0.5) {
    e.phase = 2; play('roar', { vol: 1.6 }); G.shake(0.8); G.banner(`${def.name}이(가) 격노한다!`, 2);
  }
  if (e.h.root.visible) drawEnemy(e, dt);
}
function drawEnemy(e, dt) {
  const h = e.h;
  h.root.position.set(e.x * U, 0, e.y * U);
  h.root.rotation.y = Math.PI / 2 - e.a;
  // 옛날 게임처럼 관절 동작은 초당 12번만 갱신
  if ((e.animT = (e.animT || 0) + dt) >= 1 / 12) {
    e.animT = 0;
    pose(h, { mode: e.def.mode, walk: e.walk, move: e.move || (e.state === 'idle' && e.wander ? 0.4 : 0), atk: e.moveName === 'scream' ? 0.45 : e.atk, flinch: e.flinch, t: e.t, dead: 0 });
    if (e.moveName === 'charge') h.torso.rotation.x = 0.6;
    if (e.moveName === 'leap') { h.torso.rotation.x = -0.3; h.armL.rotation.x = h.armR.rotation.x = -2.6; }
  }
  // 점프: 위치는 매 프레임 (꼭두각시도 스스로 계산)
  e.leapK = e.moveName === 'leap' ? Math.min(1, (e.leapK || 0) + dt / 1.1) : 0;
  h.root.position.y = Math.sin(e.leapK * Math.PI) * 3.5;
}

function bossMove(G, e, d) {
  const def = e.def, mv = def.moves[Math.floor(Math.random() * def.moves.length)];
  e.bossCd = (e.phase === 2 ? 3 : 4.5) + Math.random() * 2;
  if (mv === 'charge' && d > 4 * M) { e.moveName = 'charge'; e.moveT = 1.4; e.chargeHit = false; play('roar', { vol: 1.3 }); return true; }
  if (mv === 'summon') {
    play('roar', { vol: 1.2 }); G.shake(0.4);
    const n = e.phase === 2 ? 4 : 3;
    for (let i = 0; i < n; i++) { const s = nearFloor(G.L, e.x, e.y, 6 * M); if (s) { const m = spawnEnemy(G, def.minion, s.x, s.y, { alert: true }); burst(s.x * U, 1, s.y * U, 2, 0.4, DARK); m.cd = 1; m.provoked = true; } }
    e.moveName = 'scream'; e.moveT = 1.1;
    return true;
  }
  if (mv === 'leap' && d > 3 * M && d < 18 * M && G.L) {
    const t = e.tg || G.p, s = nearFloor(G.L, t.x + (Math.random() - 0.5) * M, t.y + (Math.random() - 0.5) * M, 2 * M);
    if (!s) return false;
    e.moveName = 'leap'; e.leapLen = e.moveT = 1.1; e.lx0 = e.x; e.ly0 = e.y; e.lx1 = s.x; e.ly1 = s.y;
    play('roar', { vol: 1.3 });
    return true;
  }
  if (mv === 'ring') { e.atk = 0; e.atkKind = 'ring'; return true; }
  if (mv === 'blink') { e.moveName = 'blink'; e.moveT = 0.5; burst(e.x * U, 1.5, e.y * U, 3, 0.5, DARK); return true; }
  if (mv === 'volley' || mv === 'throw') { e.atk = 0; e.atkKind = mv; return true; }
  if (mv === 'slam' && d < 7 * M) { e.atk = 0; e.atkKind = 'slam'; return true; }
  return false;
}

// 사격 판정용 원기둥 목록 (아군은 맞지 않는다)
export function targets(G) {
  const out = [];
  for (const e of G.enemies) {
    if (e.ally) continue;
    const s = e.def.scale, low = e.def.low;
    out.push({ kind: 'enemy', ref: e, x: e.x * U, z: e.y * U, r: (low ? 0.5 : 0.33 * (e.def.wide || 1)) * s, h: e.ht, head: low ? 0.42 * s : e.ht - 0.33 * s });
  }
  return out;
}

// ───────── 네트워크: 방장이 보내는 몬스터 상태 / 손님 쪽 꼭두각시 ─────────
const MOVES = ['', 'charge', 'scream', 'blink', 'leap'];
export function snapEnemies(G, full, near) {
  const out = [];
  for (const e of G.enemies) {
    if (!full && e.state === 'idle' && !e.dirty && near && !near.some(m => Math.abs(m.x - e.x) < 45 * M && Math.abs(m.y - e.y) < 45 * M)) continue;
    out.push([e.nid, e.def.id, Math.round(e.x), Math.round(e.y), Math.round(e.a * 100), Math.round(e.hp / e.maxHp * 1000), (e.state !== 'idle' ? 1 : 0) | (e.ally ? 2 : 0) | (e.atk >= 0 ? 4 : 0), Math.round(Math.max(-1, e.atk) * 100), e.move ? 1 : 0, Math.max(0, MOVES.indexOf(e.moveName)), e.flinch > 0.3 ? 1 : 0]);
  }
  return out;
}
export function applySnap(G, arr, full) {
  const seen = full ? new Set() : null;
  for (const s of arr) {
    const [nid, id, x, y, a, hp, fl, atk, mv, mn, fli] = s;
    let e = G.eMap.get(nid);
    if (!e) {
      const def = defOf(id); if (!def) continue;
      e = spawnEnemy(G, id, x, y, { def, nid });
      e.puppet = true; e.a = a / 100;
    }
    seen?.add(nid);
    e.sx = x; e.sy = y; e.sa = a / 100; e.hp = hp / 1000 * e.maxHp;
    e.state = fl & 1 ? 'chase' : 'idle';
    if (!!(fl & 2) !== !!e.ally) setAlly(G, e, null, 99, !!(fl & 2));
    e.atk = atk / 100; e.move = mv; e.moveName = MOVES[mn] || null;
    if (fli) e.flinch = Math.max(e.flinch, 0.6);
  }
  if (full) for (const e of [...G.enemies]) if (!seen.has(e.nid)) { root.remove(e.h.root); G.enemies.splice(G.enemies.indexOf(e), 1); G.eMap.delete(e.nid); if (G.boss === e) G.boss = null; }
}
export function puppetDie(G, nid, fd, killer) {
  const e = G.eMap.get(nid);
  if (!e) return;
  e.fallDir = fd; e.killer = killer;
  kill(G, e);
}
function updatePuppets(G, dt) {
  const k = Math.min(1, dt * 10);
  for (const e of G.enemies) {
    e.t += dt; e.flinch = Math.max(0, e.flinch - dt * 3);
    if (e.sx == null) continue;
    const ox = e.x, oy = e.y;
    e.x += (e.sx - e.x) * k; e.y += (e.sy - e.y) * k;
    if (Math.abs(e.sx - e.x) > 4 * M || Math.abs(e.sy - e.y) > 4 * M) { e.x = e.sx; e.y = e.sy; }
    e.a += angDiff(e.a, e.sa) * k;
    const sp = Math.hypot(e.x - ox, e.y - oy) / Math.max(dt, 1e-3);
    e.walk += dt * (e.def.mode === 'run' ? 11 : e.def.mode === 'crawl' ? 9 : 5) * Math.min(1.6, sp / (e.def.spd * M) + (e.move ? 0.3 : 0));
    const dl = Math.hypot(G.p.x - e.x, G.p.y - e.y);
    e.h.root.visible = dl < 40 * M || e.def.boss;
    if (e.h.root.visible) drawEnemy(e, dt);
  }
}
