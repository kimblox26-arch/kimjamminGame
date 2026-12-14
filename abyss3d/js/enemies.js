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
  stalker: { id: 'stalker', name: '그림자', hp: 110, dmg: 24, spd: 5.5, r: 7, h: 2.1, reach: 1.6, atkT: 0.5, cd: 1.2, mode: 'run', skin: '#141418', cloth: '#0a0a0c', eye: 0xffffff, scale: 1.13, longArms: 1.3, score: 40, voice: 'whisper', stalker: true },
};
export const BOSSES = {
  crypt: { id: 'b_crypt', name: '묘지기 도살자', hp: 2200, dmg: 32, spd: 2.0, r: 14, h: 3.2, reach: 2.6, atkT: 1.1, cd: 1.2, mode: 'zombie', skin: '#8a6a5a', cloth: '#1e1a18', eye: 0xff2000, scale: 1.75, wide: 1.4, score: 500, voice: 'roar', boss: true, heavy: true, charge: true, moves: ['slam', 'charge', 'summon'], minion: 'walker' },
  fungal: { id: 'b_fungal', name: '숙주', hp: 2500, dmg: 26, spd: 1.7, r: 14, h: 3.1, reach: 2.4, atkT: 1.0, cd: 1.2, mode: 'zombie', skin: '#6a8a3a', cloth: '#3a4a1a', eye: 0xc0ff40, scale: 1.7, wide: 1.5, mouth: 1, score: 600, voice: 'roar', boss: true, heavy: true, moves: ['slam', 'volley', 'summon'], minion: 'spitter' },
  frost: { id: 'b_frost', name: '얼어붙은 자', hp: 2700, dmg: 30, spd: 3.2, r: 12, h: 3.0, reach: 2.4, atkT: 0.8, cd: 1.0, mode: 'run', skin: '#b8c8d8', cloth: '#506070', eye: 0x60c0ff, scale: 1.6, longArms: 1.3, score: 700, voice: 'roar', boss: true, heavy: true, charge: true, moves: ['charge', 'slam', 'throw'], minion: 'runner' },
  infernal: { id: 'b_infernal', name: '소각로 관리인', hp: 3200, dmg: 34, spd: 2.0, r: 14, h: 3.3, reach: 2.6, atkT: 1.0, cd: 1.1, mode: 'zombie', skin: '#5a3a2a', cloth: '#2a1a12', eye: 0xff8000, scale: 1.8, wide: 1.5, score: 800, voice: 'roar', boss: true, heavy: true, moves: ['volley', 'slam', 'charge', 'summon'], minion: 'brute', fire: true },
  void: { id: 'b_void', name: '그것', hp: 3800, dmg: 38, spd: 4.0, r: 12, h: 3.4, reach: 2.6, atkT: 0.7, cd: 0.9, mode: 'run', skin: '#0c0a14', cloth: '#06040a', eye: 0xff00ff, scale: 1.7, longArms: 1.5, score: 1000, voice: 'roar', boss: true, heavy: true, moves: ['blink', 'slam', 'summon', 'volley'], minion: 'stalker', stalker: false },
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
const ACID = glow(150, 255, 60), FIRE = glow(255, 130, 40), DARK = glow(200, 60, 255);
export function initEnemies(sc) { scene = sc; root = new THREE.Group(); scene.add(root); }
export function clearEnemies(G) {
  for (const e of [...G.enemies, ...G.corpses]) root.remove(e.h.root);
  for (const p of projs) scene.remove(p.s);
  G.enemies.length = 0; G.corpses.length = 0; projs = [];
}

export function spawnEnemy(G, id, x, y, o = {}) {
  const def = o.def || TYPES[id];
  const f = G.floor, k = def.boss ? 1 + 0.03 * (f - 1) : 1 + 0.09 * (f - 1) + (f > 20 ? 0.04 * (f - 20) ** 1.3 : 0);
  const h = buildHumanoid(def, G.opt.shadows);
  h.root.rotation.order = 'YXZ';
  root.add(h.root);
  const e = {
    def, h, x, y, r: def.r, ht: (def.low ? 0.7 : 1.82) * def.scale, a: Math.random() * 6.28, hp: def.hp * k * (def.boss ? 1 : 1), maxHp: def.hp * k, dmg: def.dmg * (1 + 0.05 * (f - 1)),
    state: o.alert ? 'chase' : 'idle', t: Math.random() * 10, walk: 0, move: 0, atk: -1, cd: 0.5, flinch: 0, dead: 0, fallDir: 1,
    lookT: Math.random() * 0.3, losT: 0, los: false, wander: null, chargeT: 0, chargeCd: 3, seen: false, unseenT: 0, moveCd: 2, voiceT: 2 + Math.random() * 6,
    screamed: false, phase: 1, moveName: null, moveT: 0,
  };
  G.enemies.push(e);
  if (def.boss) G.boss = e;
  return e;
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
  const r2 = (meters * M) ** 2;
  for (const e of G.enemies) if (e.state === 'idle' && (e.x - x) ** 2 + (e.y - y) ** 2 < r2) alert(G, e, quiet || Math.random() < 0.6);
}
const dist = (G, e) => Math.hypot(G.p.x - e.x, G.p.y - e.y);
const angDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };

// 플레이어 시야 안에 있는가 (그림자 전용)
function inView(G, e) {
  const p = G.p, a = Math.atan2(e.y - p.y, e.x - p.x);
  return Math.abs(angDiff(p.a, a)) < 0.85 && lineClear(G.L, p.x, p.y, e.x, e.y);
}

export function hitEnemy(G, e, dmg, o = {}) {
  if (e.state === 'dead') return { killed: false };
  const head = !!o.head;
  dmg *= head ? (e.def.boss ? 1.6 : 2.3) : 1;
  e.hp -= dmg;
  const hx = o.x ?? e.x * U, hy = o.y ?? 1.2, hz = o.z ?? e.y * U;
  particles(hx, hy, hz, head ? 22 : 12, e.def.stalker ? 0x101010 : 0x8a0a0a, 3, 2, 0.7);
  if (Math.random() < 0.35) addDecal('blood', e.x * U + (Math.random() - 0.5), 0, e.y * U + (Math.random() - 0.5), 'y', 1, 0.5 + Math.random() * 0.6);
  e.flinch = Math.min(1, e.flinch + (e.def.heavy ? dmg / 200 : dmg / 40));
  if (!e.def.heavy && o.knock) { e.x += o.knock[0] * o.k; e.y += o.knock[1] * o.k; }
  if (e.state === 'idle') alert(G, e);
  if (e.def.stalker && e.hp > 0 && Math.random() < 0.25) e.unseenT = 99; // 맞으면 가끔 사라진다
  if (e.hp <= 0) { kill(G, e, o.dir); return { killed: true, head, dmg }; }
  return { killed: false, head, dmg };
}
function kill(G, e, dir) {
  e.state = 'dead'; e.atk = -1; e.dead = 0.001;
  if (dir) e.fallDir = Math.cos(e.a - Math.atan2(dir[1], dir[0])) < 0 ? 1 : -1;
  play(e.def.boss ? 'roar' : 'die', { dist: dist(G, e) * U, vol: e.def.boss ? 1.5 : 1 });
  addDecal('blood', e.x * U, 0, e.y * U, 'y', 1, 1.2 * e.def.scale + Math.random() * 0.5);
  G.enemies.splice(G.enemies.indexOf(e), 1);
  G.corpses.push(e);
  if (G.corpses.length > 30) root.remove(G.corpses.shift().h.root);
  if (G.boss === e) G.boss = null;
  G.onKill(e);
}

function projectile(G, e, kind, tx, ty, speed = 11, dmg = e.dmg) {
  const sx = e.x * U, sz = e.y * U, sy = e.ht * 0.8;
  const dx = tx * U - sx, dz = ty * U - sz, d = Math.hypot(dx, dz) || 1;
  const t = d / speed;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: kind === 'acid' ? ACID : kind === 'fire' ? FIRE : DARK, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  s.scale.setScalar(kind === 'acid' ? 0.5 : 0.8);
  s.position.set(sx, sy, sz);
  scene.add(s);
  projs.push({ s, kind, dmg, vx: dx / t, vz: dz / t, vy: (1.3 - sy) / t + 4.5 * t, life: 4, g: 9 });
  play('spit', { dist: dist(G, e) * U });
}
function updateProjs(G, dt) {
  const p = G.p, px = p.x * U, pz = p.y * U;
  for (const q of projs) {
    q.life -= dt;
    q.vy -= q.g * dt;
    const s = q.s.position;
    s.x += q.vx * dt; s.y += q.vy * dt; s.z += q.vz * dt;
    let hit = false;
    if ((s.x - px) ** 2 + (s.z - pz) ** 2 < 0.45 ** 2 && s.y < 1.9) { G.hurt(q.dmg, s.x * M, s.z * M, q.kind); hit = true; }
    else if (OPAQUE[G.L.get(Math.floor(s.x / 2), Math.floor(s.z / 2))] || s.y < 0.05 || q.life <= 0) hit = true;
    if (hit) {
      q.life = 0;
      const col = q.kind === 'acid' ? 0x70d020 : q.kind === 'fire' ? 0xff7020 : 0xa040ff;
      particles(s.x, Math.max(0.1, s.y), s.z, 14, col, 3, 2, 0.5);
      if (s.y < 0.3) addDecal(q.kind === 'acid' ? 'acid' : 'scorch', s.x, 0, s.z, 'y', 1, 0.9);
      play('splat', { dist: Math.hypot(s.x - px, s.z - pz), gap: 60 });
      // 바닥에 떨어진 곳 근처에 있으면 튀는 피해
      if (q.kind !== 'acid' && Math.hypot(s.x - px, s.z - pz) < 1.6 && !q.hitP) G.hurt(q.dmg * 0.5, s.x * M, s.z * M, q.kind);
      scene.remove(q.s); q.s.material.dispose();
    }
  }
  projs = projs.filter(q => q.life > 0);
}

export function updateEnemies(G, dt) {
  const L = G.L, p = G.p;
  updateProjs(G, dt);
  // 서로 겹치지 않게 밀어내기
  const act = G.enemies.filter(e => e.state !== 'idle');
  for (let i = 0; i < act.length; i++) for (let j = i + 1; j < act.length; j++) {
    const a = act[i], b = act[j], dx = b.x - a.x, dy = b.y - a.y, rr = a.r + b.r, dd = dx * dx + dy * dy;
    if (dd < rr * rr && dd > 0.01) { const d = Math.sqrt(dd), push = (rr - d) / 2; a.x -= dx / d * push; a.y -= dy / d * push; b.x += dx / d * push; b.y += dy / d * push; }
  }
  for (const e of [...G.enemies]) updateOne(G, e, dt);
  for (const e of G.corpses) {
    if (e.dead < 1) { e.dead = Math.min(1, e.dead + dt * 2.2); e.h.root.visible = true; pose(e.h, { mode: e.def.mode === 'crawl' ? 'crawl' : 'zombie', walk: 0, move: 0, atk: -1, t: e.t, dead: e.def.mode === 'crawl' ? 0 : e.dead, fallDir: e.fallDir }); }
  }
}

function updateOne(G, e, dt) {
  const L = G.L, p = G.p, def = e.def;
  e.t += dt;
  const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy);
  const far = d > 40 * M && !def.boss;
  e.h.root.visible = !far;
  if (far && e.state === 'idle') return;
  e.cd -= dt; e.flinch = Math.max(0, e.flinch - dt * 3); e.chargeCd -= dt;
  let mvx = 0, mvy = 0, spd = def.spd * M * (e.phase === 2 ? 1.25 : 1);
  if (G.p.dead) e.state = e.state === 'chase' ? 'idle' : e.state;

  if (e.state === 'idle') {
    e.move = 0;
    if ((e.lookT -= dt) <= 0) {
      e.lookT = 0.3 + Math.random() * 0.2;
      const range = (G.flashOn ? 18 : 10) * M;
      if ((d < range && lineClear(L, e.x, e.y, p.x, p.y) && (def.stalker || Math.abs(angDiff(e.a, Math.atan2(dy, dx))) < 1.6 || d < 6 * M)) || d < 2.5 * M) alert(G, e);
    }
    // 느린 배회
    if (!e.wander || Math.random() < dt * 0.15) {
      e.wander = Math.random() < 0.5 ? null : { a: Math.random() * 6.28, t: 1 + Math.random() * 2 };
    }
    if (e.wander && (e.wander.t -= dt) > 0) { mvx = Math.cos(e.wander.a) * spd * 0.3; mvy = Math.sin(e.wander.a) * spd * 0.3; e.a += angDiff(e.a, e.wander.a) * Math.min(1, dt * 3); }
    if ((e.voiceT -= dt) <= 0) { e.voiceT = 5 + Math.random() * 9; if (d < 22 * M) play(def.voice === 'whisper' ? 'whisper' : 'groan', { dist: d * U, vol: 0.6, gap: 400 }); }
  } else if (e.state === 'chase') {
    if ((e.losT -= dt) <= 0) { e.losT = 0.2; e.los = d < 24 * M && lineClear(L, e.x, e.y, p.x, p.y, SOLID_E); }
    let tx = p.x, ty = p.y;
    if (!e.los) { const s = flowStep(L, e.x, e.y); if (s) { tx = s.x; ty = s.y; } }
    const ta = Math.atan2(ty - e.y, tx - e.x);
    e.a += angDiff(e.a, ta) * Math.min(1, dt * (def.heavy ? 4 : 8));
    if ((e.voiceT -= dt) <= 0) { e.voiceT = 3 + Math.random() * 5; play(def.voice === 'whisper' ? 'whisper' : def.voice === 'groan' ? 'groan' : 'growl', { dist: d * U, vol: 0.8, gap: 300 }); }

    // 특수 행동 진행 중
    if (e.moveT > 0) {
      e.moveT -= dt;
      if (e.moveName === 'charge') {
        spd *= 3.2;
        mvx = Math.cos(e.a) * spd; mvy = Math.sin(e.a) * spd;
        if (d < (def.reach * def.scale * 0.6) * M + p.r && !e.chargeHit) {
          e.chargeHit = true; G.hurt(e.dmg * 1.2, e.x, e.y, 'charge'); G.knock(dx / d * 70, dy / d * 70); G.shake(0.6); play('slam', { vol: 1.2 });
          e.moveT = 0;
        }
        if (moveBody(L, e, mvx * dt, mvy * dt, SOLID_E)) { e.moveT = 0; G.shake(0.4); play('slam', { dist: d * U }); e.flinch = 1; }
        mvx = mvy = 0;
      } else if (e.moveName === 'blink' && e.moveT <= 0) {
        const a = p.a + Math.PI + (Math.random() - 0.5) * 1.5, s = nearFloor(L, p.x + Math.cos(a) * 5 * M, p.y + Math.sin(a) * 5 * M, 2 * M);
        if (s) { burst(e.x * U, 1.5, e.y * U, 3, 0.4, DARK); e.x = s.x; e.y = s.y; burst(e.x * U, 1.5, e.y * U, 3, 0.4, DARK); play('static', { vol: 1 }); }
      }
      if (e.moveT <= 0) e.moveName = null;
      e.move = e.moveName === 'charge' ? 1 : 0;
    } else if (e.atk >= 0) {
      const prev = e.atk;
      e.atk += dt / def.atkT;
      if (prev < 0.6 && e.atk >= 0.6) {
        if (e.atkKind === 'melee') {
          const reach = (def.reach * def.scale * 0.75) * M + p.r;
          if (d < reach * 1.25) {
            G.hurt(e.dmg, e.x, e.y, 'melee');
            if (def.heavy) { G.knock(dx / d * 40, dy / d * 40); G.shake(0.4); }
          }
          play(def.heavy ? 'slam' : 'attack', { dist: d * U });
          if (def.heavy) { particles(e.x * U + Math.cos(e.a) * 1.2, 0.1, e.y * U + Math.sin(e.a) * 1.2, 16, 0x6a6058, 4, 2, 0.6); }
        } else if (e.atkKind === 'slam') {
          G.shake(0.8); play('slam', { dist: d * U, vol: 1.4 });
          const cx = e.x + Math.cos(e.a) * 1.5 * M, cy = e.y + Math.sin(e.a) * 1.5 * M;
          particles(cx * U, 0.1, cy * U, 40, def.fire ? 0xff6020 : 0x7a7068, 7, 3, 0.8);
          addDecal('scorch', cx * U, 0, cy * U, 'y', 1, 3);
          if (Math.hypot(p.x - cx, p.y - cy) < 3.4 * M) { G.hurt(e.dmg * 1.3, cx, cy, 'slam'); G.knock(dx / d * 90, dy / d * 90); }
        } else if (e.atkKind === 'acid') {
          projectile(G, e, 'acid', p.x + p.vx * 0.3, p.y + p.vy * 0.3, 11);
        } else if (e.atkKind === 'volley') {
          const kind = def.fire ? 'fire' : def.id === 'b_void' ? 'dark' : 'acid';
          for (let i = -2; i <= 2; i++) {
            const a = Math.atan2(dy, dx) + i * 0.22;
            projectile(G, e, kind, e.x + Math.cos(a) * d, e.y + Math.sin(a) * d, 12, e.dmg * 0.6);
          }
        } else if (e.atkKind === 'throw') {
          for (let i = 0; i < 3; i++) projectile(G, e, 'dark', p.x + (Math.random() - 0.5) * 3 * M, p.y + (Math.random() - 0.5) * 3 * M, 9 + i * 2, e.dmg * 0.7);
        }
      }
      if (e.atk >= 1) { e.atk = -1; e.cd = def.cd * (e.phase === 2 ? 0.7 : 1) * (0.8 + Math.random() * 0.4); }
      e.move = 0;
    } else if (e.flinch > 0.6 && !def.heavy) {
      e.move = 0;
    } else {
      // 공격 결정
      const reach = (def.reach * def.scale * 0.75) * M + p.r;
      let started = false;
      if (e.cd <= 0) {
        if (d < reach) { e.atk = 0; e.atkKind = def.boss && Math.random() < 0.4 ? 'slam' : 'melee'; started = true; }
        else if (def.ranged && e.los && d < 15 * M && d > 3 * M && Math.random() < 0.6) { e.atk = 0; e.atkKind = def.ranged; started = true; play('spit', { dist: d * U, vol: 0.5 }); }
        else if (def.boss && e.los && (e.bossCd = (e.bossCd ?? 2) - dt) <= 0) { started = bossMove(G, e, d); }
        else if (def.charge && !def.boss && e.los && d > 4 * M && d < 13 * M && e.chargeCd <= 0) { e.moveName = 'charge'; e.moveT = 1.3; e.chargeHit = false; e.chargeCd = 6; play('roar', { dist: d * U, vol: 0.9 }); started = true; }
      }
      if (!started) {
        // 그림자: 보이면 멈추고, 안 보이면 다가오거나 뒤로 순간이동
        if (def.stalker) {
          const seen = inView(G, e);
          if (seen && !e.seen && d < 15 * M) play('static', { vol: 0.5, gap: 1500 });
          e.seen = seen;
          if (seen) { spd = 0; e.unseenT = 0; }
          else if (d > 12 * M && (e.unseenT += dt) > 4 || e.unseenT > 90) {
            e.unseenT = 0;
            const a = p.a + Math.PI + (Math.random() - 0.5), s = nearFloor(L, p.x + Math.cos(a) * 8 * M, p.y + Math.sin(a) * 8 * M, 2 * M);
            if (s) { e.x = s.x; e.y = s.y; play('whisper', { dist: 6, vol: 1.2 }); }
          }
        }
        if (d > reach * 0.85) { mvx = Math.cos(e.a) * spd; mvy = Math.sin(e.a) * spd; }
        e.move = spd > 0 && (mvx || mvy) ? 1 : 0;
      }
    }
    if (e.moveName === 'scream') { mvx = mvy = 0; e.move = 0; }
  }
  if (mvx || mvy) {
    // 너무 빠르면 흐름장 경로를 잃지 않게 작은 단위로
    moveBody(L, e, mvx * dt, mvy * dt, SOLID_E);
    e.walk += dt * (def.mode === 'run' ? 11 : def.mode === 'crawl' ? 9 : 5) * Math.min(1.6, Math.hypot(mvx, mvy) / (def.spd * M));
  }
  // 용암 위에서는 피해 (우두머리 제외)
  if (!def.boss && L.at(e.x, e.y) === TILE.LAVA) hitEnemy(G, e, 40 * dt, {});
  if (e.state === 'dead') return;
  if (def.boss && e.phase === 1 && e.hp < e.maxHp * 0.5) {
    e.phase = 2; play('roar', { vol: 1.6 }); G.shake(0.8); G.banner(`${def.name}이(가) 격노한다!`, 2);
  }
  // 모델
  if (!far) {
    const h = e.h;
    h.root.position.set(e.x * U, 0, e.y * U);
    h.root.rotation.y = Math.PI / 2 - e.a;
    // 옛날 게임처럼 관절 동작은 초당 12번만 갱신
    if ((e.animT = (e.animT || 0) + dt) >= 1 / 12) {
      e.animT = 0;
      pose(h, { mode: def.mode, walk: e.walk, move: e.move || (e.state === 'idle' && e.wander ? 0.4 : 0), atk: e.moveName === 'scream' ? 0.45 : e.atk, flinch: e.flinch, t: e.t, dead: 0 });
      if (e.moveName === 'charge') h.torso.rotation.x = 0.6;
    }
  }
}

function bossMove(G, e, d) {
  const def = e.def, mv = def.moves[Math.floor(Math.random() * def.moves.length)];
  e.bossCd = (e.phase === 2 ? 3 : 4.5) + Math.random() * 2;
  if (mv === 'charge' && d > 4 * M) { e.moveName = 'charge'; e.moveT = 1.4; e.chargeHit = false; play('roar', { vol: 1.3 }); return true; }
  if (mv === 'summon') {
    play('roar', { vol: 1.2 }); G.shake(0.4);
    const n = e.phase === 2 ? 4 : 3;
    for (let i = 0; i < n; i++) { const s = nearFloor(G.L, e.x, e.y, 6 * M); if (s) { const m = spawnEnemy(G, def.minion, s.x, s.y, { alert: true }); burst(s.x * U, 1, s.y * U, 2, 0.4, DARK); m.cd = 1; } }
    e.moveName = 'scream'; e.moveT = 1.1;
    return true;
  }
  if (mv === 'blink') { e.moveName = 'blink'; e.moveT = 0.5; burst(e.x * U, 1.5, e.y * U, 3, 0.5, DARK); return true; }
  if (mv === 'volley' || mv === 'throw') { e.atk = 0; e.atkKind = mv; return true; }
  if (mv === 'slam' && d < 7 * M) { e.atk = 0; e.atkKind = 'slam'; return true; }
  return false;
}

// 사격 판정용 원기둥 목록
export function targets(G) {
  const out = [];
  for (const e of G.enemies) {
    const s = e.def.scale, low = e.def.low;
    out.push({ kind: 'enemy', ref: e, x: e.x * U, z: e.y * U, r: (low ? 0.5 : 0.33 * (e.def.wide || 1)) * s, h: e.ht, head: low ? 0.42 : e.ht - 0.33 * s });
  }
  return out;
}
