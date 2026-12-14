// 게임 규칙: 모험·층 진행, 플레이어, 적 AI, 보스 패턴, 전투, 전리품, 상호작용
import { TAU, clamp, ri, rf, pick, chance, wpick, angDiff, input, pressed, held, sfx, playMusic } from './core.js';
import { TS, TILE, generateLevel, computeFov, computeFlow, flowStep, lineClear, moveBody, SOLID_P, SOLID_DASH, SOLID_E, SOLID_PROJ, randomFloorIn, nearFloor } from './world.js';
import { CLASSES, BIOMES, floorInfo, MON, BOSSES, MON_IDX, ITEM, ITEM_IDX, PERKS, RARITY, RARITY_ORDER, META, STORY, LORE } from './content.js';
import { meta, saveMeta, recordKill, recordItem, recordLore, recordBoss, checkAch, addGold } from './save.js';
import * as UI from './ui.js';

export const G = {
  state: 'title', floor: 1, info: null, L: null, p: null,
  enemies: [], projs: [], pickups: [], props: [], zones: [], allies: [], parts: [], texts: [],
  cam: { x: 0, y: 0, shake: 0, zoom: 1 }, view: { W: 800, H: 600, zoom: 1 },
  time: 0, hitstop: 0, boss: null, run: null, levelUps: 0, achT: 0, lastTile: -1, fovT: 0, victoryT: 0,
};
const BAG_MAX = 16;

// ═════════════════════ 모험 / 층 ═════════════════════
export function newRun(cls) {
  G.p = makePlayer(cls);
  G.run = { cls, kills: 0, gold: 0, bosses: 0, start: performance.now(), dmg: 0, revive: meta.up.revive ? 1 : 0, won: false, items: 0 };
  meta.runs++;
  saveMeta();
  enterFloor(1);
}

export function enterFloor(f) {
  G.floor = f;
  G.info = floorInfo(f);
  const L = (G.L = generateLevel(G.info));
  G.enemies = []; G.projs = []; G.pickups = []; G.props = []; G.zones = []; G.allies = []; G.parts = []; G.texts = [];
  G.boss = null; G.lastTile = -1; G.victoryT = 0;
  const p = G.p;
  p.x = L.start.ax * TS + TS / 2; p.y = L.start.ay * TS + TS / 2; p.safeX = p.x; p.safeY = p.y;
  p.inv = 1.2;
  G.cam.x = p.x; G.cam.y = p.y;
  let storyGiven = false;
  for (const s of L.spawns) {
    const room = L.rooms[s.room], x = s.x * TS + TS / 2, y = s.y * TS + TS / 2;
    switch (s.type) {
      case 'enemy': if (room.type !== 'start') spawnEnemy(pickMonster(), x, y); break;
      case 'chest': G.props.push({ kind: 'chest', x, y, r: 13, tier: room.type === 'treasure' ? 1 : 0 }); break;
      case 'barrel': G.props.push({ kind: 'barrel', x, y, r: 11, hp: 12 }); break;
      case 'xbarrel': G.props.push({ kind: 'barrel', x, y, r: 11, hp: 8, xpl: true }); break;
      case 'shrine': G.props.push({ kind: 'shrine', x, y, r: 16 }); break;
      case 'shop': G.props.push({ kind: 'shop', x, y, r: 14, stock: shopStock(), rerolls: 0 }); break;
      case 'lore': {
        let id;
        if (!storyGiven && f <= STORY.length) { id = STORY[f - 1].id; storyGiven = true; }
        else { const fresh = LORE.filter(l => !l.story && !meta.lore[l.id]); id = (fresh.length ? pick(fresh) : pick(LORE)).id; }
        G.props.push({ kind: 'lore', x, y, r: 12, id });
        break;
      }
      case 'boss': spawnBoss(x, y); break;
    }
  }
  // 층이 깊을수록 전투 방에 적 추가
  const extra = Math.min(6, Math.floor(f * 0.35));
  for (const room of L.rooms) if (room.type === 'combat') for (let i = 0; i < extra; i++) {
    const pos = randomFloorIn(L, room);
    if (pos) spawnEnemy(pickMonster(), pos.x, pos.y);
  }
  const tx = Math.floor(p.x / TS), ty = Math.floor(p.y / TS);
  computeFlow(L, tx, ty, 32);
  computeFov(L, tx, ty, p.st.light + 0.5);
  G.state = 'play';
  UI.floorBanner(`${f}층`, BIOMES[G.info.biome].name + (G.info.boss ? ' · 수호자의 방' : G.info.endless ? ' · 무한 심연' : ''));
  playMusic(BIOMES[G.info.biome].music * (G.info.boss ? 0.9 : 1));
  if (f > meta.best) { meta.best = f; saveMeta(); }
  achCheck();
}

function pickMonster() {
  const info = G.info;
  let biome = info.biome;
  if (info.endless && chance(0.3)) biome = pick(Object.keys(MON_IDX));
  const tiers = [];
  for (let t = 1; t <= info.maxTier; t++) tiers.push(t);
  const t = wpick(tiers, t => [0, 6, 3, 1.6, 1][t]);
  return pick(MON_IDX[biome][t]);
}

// ═════════════════════ 플레이어 ═════════════════════
function makePlayer(cls) {
  const c = CLASSES[cls];
  const p = {
    cls, x: 0, y: 0, r: 11, hp: 1, level: 1, xp: 0, xpNext: xpCurve(1), gold: 25 * (meta.up.gold || 0),
    potions: 1 + (meta.up.potion || 0), maxPotions: 3 + (meta.up.potion || 0),
    equip: { weapon: null, armor: null, charm1: null, charm2: null }, bag: [], perks: [],
    atkT: 0, skillT: 0, dashT: 0, dashing: 0, dashDx: 0, dashDy: 0, inv: 0, aim: 0, moving: false,
    shield: 0, shieldT: 0, burnT: 0, burnDps: 0, poisonT: 0, poisonDps: 0, chillT: 0, lavaT: 0, spikeT: 0,
    orbA: 0, orbHit: new Map(), walk: 0, color: c.color, potionsUsed: 0,
  };
  recalc(p);
  p.hp = p.st.maxHp;
  return p;
}
const xpCurve = l => Math.round(12 + 8 * l + 1.6 * l * l);

export function recalc(p) {
  const c = CLASSES[p.cls];
  const add = {}, fx = {};
  const addStats = st => { for (const k in st) add[k] = (add[k] || 0) + st[k]; };
  const addFx = list => {
    for (const f of list || []) {
      const cur = fx[f.id] || { ch: 0, pw: 0 };
      cur.ch = f.ch >= 1 ? 1 : 1 - (1 - cur.ch) * (1 - f.ch);
      cur.pw = f.id === 'chill' || f.id === 'freeze' ? Math.max(cur.pw, f.pw) : cur.pw + f.pw;
      fx[f.id] = cur;
    }
  };
  for (const s of Object.values(p.equip)) if (s) { const it = ITEM.get(s); addStats(it.stats); addFx(it.fx); }
  for (const id of p.perks) { const pk = PERKS_BY.get(id); if (pk) { addStats(pk.stats || {}); addFx(pk.fx); } }
  for (const m of META) if (m.stats && meta.up[m.id]) for (const k in m.stats) add[k] = (add[k] || 0) + m.stats[k] * meta.up[m.id];
  const g = k => add[k] || 0;
  const oldMax = p.st?.maxHp;
  p.st = {
    maxHp: Math.max(10, Math.round(c.hp + g('maxHp'))),
    dmg: Math.max(1, (c.dmg + g('dmg')) * (1 + g('dmgPct'))),
    atkSpd: c.atkSpd * Math.max(0.3, 1 + g('atkSpdPct')),
    speed: c.speed * clamp(1 + g('speedPct'), 0.5, 1.8),
    armor: Math.max(0, c.armor + g('armor')),
    crit: clamp(0.05 + g('critPct'), 0, 0.95),
    critDmg: 1.5 + g('critDmgPct'),
    light: Math.max(3, 6.5 + g('light')),
    lifesteal: clamp(g('lifesteal'), 0, 0.3),
    regen: g('regen'),
    dashCd: 1.1 * Math.max(0.35, 1 - g('dashCdPct')),
    skillCd: c.skillCd * Math.max(0.3, 1 - g('skillCdPct')),
    gold: Math.max(0.2, 1 + g('goldPct')), xp: Math.max(0.2, 1 + g('xpPct')),
    proj: Math.max(0, Math.round(g('proj'))), pierce: Math.max(0, Math.round(g('pierce'))),
    area: Math.max(0.4, 1 + g('areaPct')), thorns: Math.max(0, g('thorns')), magnet: 70 + g('magnet'), luck: g('luck'),
  };
  p.fx = fx;
  if (oldMax && p.st.maxHp > oldMax) p.hp += p.st.maxHp - oldMax;
  p.hp = Math.min(p.hp, p.st.maxHp);
}
const PERKS_BY = new Map(PERKS.map(p => [p.id, p]));

function heal(v) {
  const p = G.p;
  if (v <= 0 || p.hp >= p.st.maxHp) return;
  p.hp = Math.min(p.st.maxHp, p.hp + v);
}

export function mouseWorld() {
  const v = G.view;
  return { x: G.cam.x + (input.mx - v.W / 2) / v.zoom, y: G.cam.y + (input.my - v.H / 2) / v.zoom };
}

function nearestEnemy(x, y, maxD, needLos = true) {
  let best = null, bd = maxD * maxD;
  for (const e of G.enemies) {
    if (e.dead || e.hidden) continue;
    const d = (e.x - x) ** 2 + (e.y - y) ** 2;
    if (d < bd && (!needLos || lineClear(G.L, x, y, e.x, e.y, SOLID_PROJ))) { bd = d; best = e; }
  }
  return best;
}

function updatePlayer(dt) {
  const p = G.p, s = p.st, L = G.L;
  p.atkT -= dt; p.skillT -= dt; p.dashT -= dt; p.inv -= dt; p.shieldT -= dt;
  // 이동 입력
  let mx = 0, my = 0;
  if (held('w') || held('ArrowUp')) my -= 1;
  if (held('s') || held('ArrowDown')) my += 1;
  if (held('a') || held('ArrowLeft')) mx -= 1;
  if (held('d') || held('ArrowRight')) mx += 1;
  mx += input.stick.x; my += input.stick.y;
  const ml = Math.hypot(mx, my);
  if (ml > 1) { mx /= ml; my /= ml; }
  p.moving = ml > 0.15;
  // 조준
  let target = null;
  if (input.touch) {
    target = nearestEnemy(p.x, p.y, 430);
    if (target) p.aim = Math.atan2(target.y - p.y, target.x - p.x);
    else if (p.moving) p.aim = Math.atan2(my, mx);
  } else {
    const m = mouseWorld();
    p.aim = Math.atan2(m.y - p.y, m.x - p.x);
    target = m;
  }
  // 대시
  if ((pressed(' ') || pressed('Shift') || input.tDash) && p.dashT <= 0) {
    input.tDash = false;
    const a = p.moving ? Math.atan2(my, mx) : p.aim;
    p.dashDx = Math.cos(a); p.dashDy = Math.sin(a);
    p.dashing = 0.17; p.dashT = s.dashCd; p.inv = Math.max(p.inv, 0.22);
    sfx('dash');
    for (let i = 0; i < 8; i++) part(p.x, p.y, rf(-40, 40), rf(-40, 40), 0.35, 4, 'rgba(200,220,255,0.7)', 'smoke');
    if (p.fx.nova) for (let i = 0; i < p.fx.nova.pw; i++) shoot('p', p.x, p.y, (i / p.fx.nova.pw) * TAU, 420, { dmg: s.dmg * 0.6, r: 5, kind: 'blade', life: 0.55, pierce: 1, color: '#cfe8ff' });
  }
  const tile = L.at(p.x, p.y);
  let spd = s.speed * (tile === TILE.WATER ? 0.62 : 1) * (p.chillT > 0 ? 0.6 : 1);
  if (p.dashing > 0) {
    p.dashing -= dt;
    moveBody(L, p, p.dashDx * 560 * dt, p.dashDy * 560 * dt, SOLID_DASH);
    if (Math.random() < 0.6) part(p.x, p.y, 0, 0, 0.25, p.r * 0.9, 'rgba(160,190,255,0.35)', 'dot');
    if (p.dashing <= 0 && L.at(p.x, p.y) === TILE.PIT) fallInPit();
  } else {
    moveBody(L, p, mx * spd * dt, my * spd * dt, SOLID_P);
    if (L.at(p.x, p.y) === TILE.PIT) fallInPit();
  }
  pushFromProps(p);
  if (p.moving) p.walk += dt * spd * 0.06;
  const t2 = L.at(p.x, p.y);
  if (t2 !== TILE.PIT && t2 !== TILE.LAVA) { p.safeX = p.x; p.safeY = p.y; }
  // 지형 피해
  if (p.dashing <= 0) {
    if (t2 === TILE.LAVA && (p.lavaT -= dt) <= 0) { p.lavaT = 0.5; hurtPlayer(7 * G.info.dmgMult, null, 'burn', true); }
    if (t2 === TILE.SPIKES && spikesUp() && (p.spikeT -= dt) <= 0) { p.spikeT = 0.7; hurtPlayer(8 * G.info.dmgMult, null, null, true); }
  }
  // 상태이상
  if (p.burnT > 0) { p.burnT -= dt; p.hp -= p.burnDps * dt; if (Math.random() < 0.3) part(p.x + rf(-6, 6), p.y, rf(-10, 10), -40, 0.4, 3, '#ff8a3a', 'dot'); }
  if (p.poisonT > 0) { p.poisonT -= dt; p.hp -= p.poisonDps * dt; if (Math.random() < 0.2) part(p.x + rf(-6, 6), p.y, 0, -25, 0.5, 3, '#8fe36a', 'dot'); }
  if (p.chillT > 0) p.chillT -= dt;
  if (p.hp <= 0) return playerDeath();
  if (s.regen) heal(s.regen * dt);
  if (p.fx.shield && p.shieldT <= 0) { p.shieldT = 10; p.shield = Math.max(p.shield, p.fx.shield.pw); }
  // 공격 / 스킬 / 물약
  if ((input.mdown || held('j') || input.tAtk || (input.touch && target && autoFire())) && p.atkT <= 0) playerAttack(p, target);
  if ((input.rdown || pressed('e') || pressed('k') || input.tSkill) && p.skillT <= 0) { input.tSkill = false; playerSkill(p, target); }
  if ((pressed('q') || input.tPot) && p.potions > 0 && p.hp < s.maxHp) {
    input.tPot = false;
    p.potions--; p.potionsUsed++;
    heal(s.maxHp * 0.45);
    sfx('potion');
    burst(p.x, p.y, '#ff5a7a', 14, 90, 0.6, 3);
    floatText(p.x, p.y - 20, '+회복', '#7dffa0', 14);
  }
  // 회전 칼날
  if (p.fx.orbit) {
    const n = p.fx.orbit.pw;
    p.orbA += dt * 3.4;
    for (let i = 0; i < n; i++) {
      const a = p.orbA + (i / n) * TAU, ox = p.x + Math.cos(a) * 56, oy = p.y + Math.sin(a) * 56;
      for (const e of G.enemies) {
        if (e.dead || (e.x - ox) ** 2 + (e.y - oy) ** 2 > (e.r + 12) ** 2) continue;
        const k = (p.orbHit.get(e) || 0);
        if (G.time - k < 0.4) continue;
        p.orbHit.set(e, G.time);
        damageEnemy(e, s.dmg * 0.5, { src: 'orbit', kb: a, kbF: 120 });
      }
    }
  }
}
// 터치: 공격 버튼이 없을 때 가까운 적이 있으면 자동 공격
function autoFire() { return !!nearestEnemy(G.p.x, G.p.y, 380); }
const spikesUp = () => G.time % 2.4 < 0.9;

function fallInPit() {
  const p = G.p;
  burst(p.x, p.y, '#000', 12, 60, 0.5, 4);
  p.x = p.safeX; p.y = p.safeY;
  p.dashing = 0;
  hurtPlayer(p.st.maxHp * 0.1, null, null, true);
  floatText(p.x, p.y - 24, '추락!', '#aaa', 14);
}

function pushFromProps(e) {
  for (const o of G.props) {
    if (o.kind !== 'barrel' && o.kind !== 'shop' && o.kind !== 'shrine') continue;
    const dx = e.x - o.x, dy = e.y - o.y, rr = e.r + o.r, dd = dx * dx + dy * dy;
    if (dd < rr * rr && dd > 0.01) { const d = Math.sqrt(dd); e.x = o.x + (dx / d) * rr; e.y = o.y + (dy / d) * rr; }
  }
}

function playerAttack(p, target) {
  const s = p.st, c = CLASSES[p.cls], a = p.aim;
  p.atkT = 1 / s.atkSpd;
  const n = 1 + s.proj;
  switch (c.attack) {
    case 'slash': {
      const range = c.range * s.area, arc = 2.1;
      for (const e of G.enemies) {
        if (e.dead || e.hidden) continue;
        const d = Math.hypot(e.x - p.x, e.y - p.y);
        if (d < range + e.r && Math.abs(angDiff(a, Math.atan2(e.y - p.y, e.x - p.x))) < arc / 2 + (d < 24 ? 1 : 0)) damageEnemy(e, s.dmg, { src: 'atk', kb: a, kbF: 230 });
      }
      hitProps(p.x, p.y, range, a, arc, s.dmg);
      G.parts.push({ kind: 'slash', x: p.x, y: p.y, a, r: range, life: 0.16, max: 0.16, color: '#fff4d0', size: arc });
      for (let i = 1; i < n; i++) shoot('p', p.x, p.y, a + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.22, 440, { dmg: s.dmg * 0.6, r: 9, kind: 'wave', life: 0.5, pierce: 2 + s.pierce, color: '#ffe9a8' });
      sfx('slash');
      break;
    }
    case 'arrow':
      for (let i = 0; i < n; i++) shoot('p', p.x, p.y, a + (i - (n - 1) / 2) * 0.1, 650, { dmg: s.dmg, r: 4, kind: 'arrow', life: 0.85, pierce: s.pierce, color: '#e8ffd0' });
      sfx('arrow');
      break;
    case 'orb':
      for (let i = 0; i < n; i++) shoot('p', p.x, p.y, a + (i - (n - 1) / 2) * 0.16, 400, { dmg: s.dmg, r: 7, kind: 'orb', life: 1.1, pierce: s.pierce, aoe: 46 * s.area, color: '#9fc8ff' });
      sfx('orb');
      break;
    case 'flask': {
      let tx, ty;
      if (target && target.x !== undefined) { tx = target.x; ty = target.y; } else { tx = p.x + Math.cos(a) * 200; ty = p.y + Math.sin(a) * 200; }
      let d = Math.hypot(tx - p.x, ty - p.y);
      if (d > 300) { tx = p.x + ((tx - p.x) / d) * 300; ty = p.y + ((ty - p.y) / d) * 300; d = 300; }
      for (let i = 0; i < n; i++) {
        const ox = i ? rf(-40, 40) : 0, oy = i ? rf(-40, 40) : 0;
        const ang = Math.atan2(ty + oy - p.y, tx + ox - p.x), dd = Math.hypot(tx + ox - p.x, ty + oy - p.y);
        shoot('p', p.x, p.y, ang, Math.max(120, dd / 0.42), { dmg: s.dmg, r: 6, kind: 'flask', life: 0.42, aoe: 60 * s.area, lob: true, color: '#d98cff' });
      }
      sfx('flask');
      break;
    }
  }
  if (p.fx.bolt && Math.random() < p.fx.bolt.ch) shoot('p', p.x, p.y, a + rf(-0.6, 0.6), 340, { dmg: p.fx.bolt.pw, r: 5, kind: 'bolt', life: 1.6, homing: 5, color: '#ff9cf0' });
}

function playerSkill(p, target) {
  const s = p.st, c = CLASSES[p.cls];
  p.skillT = s.skillCd;
  switch (c.skill) {
    case 'whirl': {
      const R = 100 * s.area;
      for (const e of G.enemies) if (!e.dead && Math.hypot(e.x - p.x, e.y - p.y) < R + e.r) damageEnemy(e, s.dmg * 2.4, { src: 'skill', kb: Math.atan2(e.y - p.y, e.x - p.x), kbF: 420 });
      hitProps(p.x, p.y, R, 0, TAU, s.dmg * 2);
      p.inv = Math.max(p.inv, 0.35);
      G.parts.push({ kind: 'ring', x: p.x, y: p.y, r: R, life: 0.35, max: 0.35, color: '#ffe9a8' });
      G.parts.push({ kind: 'slash', x: p.x, y: p.y, a: p.aim, r: R, life: 0.25, max: 0.25, color: '#fff', size: TAU });
      shake(7); sfx('slash'); sfx('explode', 0.4);
      break;
    }
    case 'volley':
      for (let i = 0; i < 9; i++) shoot('p', p.x, p.y, p.aim + (i - 4) * 0.15, 620, { dmg: s.dmg * 0.75, r: 4, kind: 'arrow', life: 0.9, pierce: s.pierce + 2, color: '#d8ff9a' });
      sfx('arrow'); sfx('zap', 0.5);
      break;
    case 'frostnova': {
      const R = 150 * s.area;
      for (const e of G.enemies) if (!e.dead && Math.hypot(e.x - p.x, e.y - p.y) < R + e.r) {
        damageEnemy(e, s.dmg * 1.4, { src: 'skill', kb: Math.atan2(e.y - p.y, e.x - p.x), kbF: 200 });
        if (!e.dead) e.st.freeze = e.boss ? 0.5 : 1.6;
      }
      G.parts.push({ kind: 'ring', x: p.x, y: p.y, r: R, life: 0.45, max: 0.45, color: '#bfe8ff' });
      burst(p.x, p.y, '#cfeeff', 30, 260, 0.6, 3, 'shard');
      shake(5); sfx('freeze');
      break;
    }
    case 'turret': {
      const t = target && target.x !== undefined && Math.hypot(target.x - p.x, target.y - p.y) < 160 ? target : p;
      const pos = nearFloor(G.L, t.x, t.y, 20, SOLID_P) || { x: p.x, y: p.y };
      G.allies.push({ kind: 'turret', x: pos.x, y: pos.y, r: 10, life: 8 + s.area * 2, fireT: 0 });
      burst(pos.x, pos.y, '#d98cff', 16, 120, 0.5, 3);
      sfx('chest');
      break;
    }
  }
}

export function hurtPlayer(dmg, src, fx, env = false) {
  const p = G.p;
  if (G.state !== 'play' || (!env && (p.inv > 0 || p.dashing > 0))) return;
  let d = dmg * (1 - p.st.armor / (p.st.armor + 40));
  if (p.shield > 0) { const a = Math.min(p.shield, d); p.shield -= a; d -= a; floatText(p.x, p.y - 26, '보호막', '#9fd8ff', 11); }
  if (d > 0) {
    p.hp -= d;
    floatText(p.x, p.y - 20, Math.round(d), '#ff5a5a', 13);
    UI.hurtFlash();
    sfx('hurt');
  }
  if (!env) p.inv = 0.5;
  shake(5);
  if (src && !src.dead && p.st.thorns && src.hp !== undefined) damageEnemy(src, p.st.thorns, { src: 'thorns', crit: false });
  if (fx === 'burn') { p.burnT = 3; p.burnDps = 3 * G.info.dmgMult; }
  if (fx === 'poison') { p.poisonT = 4; p.poisonDps = Math.min(p.poisonDps + 2 * G.info.dmgMult, 12 * G.info.dmgMult); }
  if (fx === 'chill') p.chillT = 1.6;
  if (p.hp <= 0) playerDeath();
}

function playerDeath() {
  const p = G.p;
  if (G.state !== 'play') return;
  if (G.run.revive > 0) {
    G.run.revive--;
    p.hp = p.st.maxHp * 0.5; p.inv = 2; p.burnT = p.poisonT = 0;
    burst(p.x, p.y, '#ffd27a', 50, 260, 1, 4);
    explode(p.x, p.y, 140, p.st.dmg * 3, 'p');
    UI.toast('두 번째 불씨가 타오른다!', '#ffd27a');
    return;
  }
  p.hp = 0;
  G.state = 'dead';
  sfx('death');
  endRun(false);
}

export function endRun(won) {
  const r = G.run;
  const shards = Math.round(G.floor * 4 + r.kills / 8 + r.bosses * 15 + (won ? 50 : 0));
  meta.shards += shards;
  if (won) meta.wins[r.cls] = (meta.wins[r.cls] || 0) + 1;
  saveMeta(true);
  const got = achCheck();
  UI.showEnd({ won, floor: G.floor, level: G.p.level, kills: r.kills, gold: r.gold, bosses: r.bosses, time: (performance.now() - r.start) / 1000, shards, cls: r.cls, ach: got.length });
}

// ═════════════════════ 경험치 / 특성 ═════════════════════
function gainXp(v) {
  const p = G.p;
  p.xp += v * p.st.xp;
  while (p.xp >= p.xpNext) {
    p.xp -= p.xpNext;
    p.level++;
    p.xpNext = xpCurve(p.level);
    G.levelUps++;
    heal(p.st.maxHp * 0.2);
    sfx('level');
    burst(p.x, p.y, '#ffe27a', 26, 180, 0.8, 3);
    floatText(p.x, p.y - 30, `레벨 ${p.level}!`, '#ffe27a', 18);
  }
}
export function rollPerks(n = 3) {
  const p = G.p;
  const pool = PERKS.filter(k => k.minLvl <= p.level && !p.perks.includes(k.id));
  const out = [];
  const w = k => ({ common: 10, rare: 5, epic: 2 }[k.rarity] || 1) * (k.pact ? 0.5 : 1);
  while (out.length < n && pool.length) {
    const k = wpick(pool, w);
    out.push(k);
    pool.splice(pool.indexOf(k), 1);
  }
  return out;
}
export function takePerk(id) {
  const p = G.p;
  if (id) p.perks.push(id);
  else heal(p.st.maxHp * 0.3);
  recalc(p);
  G.levelUps = Math.max(0, G.levelUps - 1);
  achCheck();
}

function achCheck() {
  const got = checkAch({ floor: G.floor, level: G.p?.level });
  for (const a of got) UI.toast(`🏆 업적: ${a.name} (+${a.reward} 영혼석)`, '#ffd27a');
  return got;
}

// ═════════════════════ 적 ═════════════════════
function spawnEnemy(def, x, y, o = {}) {
  const info = G.info;
  const elite = o.elite ?? (!o.minion && chance(0.05 + G.floor * 0.004));
  const hpM = info.hpMult * (elite ? 2.6 : 1) * (o.hpMul || 1);
  const e = {
    def, name: (elite ? '★ ' : '') + def.name, x, y, r: def.r * (elite ? 1.25 : 1) * (o.rMul || 1),
    hp: def.hp * hpM, maxHp: def.hp * hpM, dmg: def.dmg * info.dmgMult * (elite ? 1.3 : 1), spd: def.spd, ai: def.ai, color: def.color, shape: def.shape,
    vx: 0, vy: 0, face: rf(0, TAU), state: 'idle', t: 0, atkT: rf(0.5, def.atkCd + 0.5), aggro: !!o.aggro, touchT: 0, losT: 0, los: false,
    st: { burn: 0, burnDps: 0, poison: 0, poisonDps: 0, chill: 0, freeze: 0, dotAcc: 0 }, flash: 0, elite, abil: new Set(def.abil || []),
    shield: 0, summons: 0, minion: !!o.minion, split: o.split || 0, anim: rf(0, 10), wander: rf(0, TAU), strafe: chance(0.5) ? 1 : -1, spin: 0, alpha: 1,
  };
  if (e.abil.has('shield')) e.shield = e.maxHp * 0.3;
  G.enemies.push(e);
  return e;
}

function spawnBoss(x, y) {
  let def;
  if (!G.info.endless) def = BOSSES.find(b => b.act === G.info.act + 1);
  if (!def) { const pool = BOSSES.filter(b => !b.act && b.biome === G.info.biome); def = pick(pool.length ? pool : BOSSES.filter(b => !b.act)); }
  const m = G.info.endless ? G.info.hpMult / 4 : 1 + 0.15 * G.info.act;
  const e = spawnEnemy({ ...def, ai: 'boss', atkCd: 1 }, x, y, { elite: false });
  e.boss = true; e.name = def.name;
  e.hp = e.maxHp = def.hp * m;
  e.dmg = def.dmg * G.info.dmgMult * 0.8;
  e.pats = def.pats; e.pi = 0; e.idleT = 1.5; e.cur = null;
  e.room = G.L.bossRoom;
  return e;
}

function killEnemy(e) {
  if (e.dead) return;
  e.dead = true;
  const p = G.p;
  G.run.kills++;
  if (!e.minion || chance(0.5)) recordKill(e.def.id);
  burst(e.x, e.y, e.color, e.boss ? 80 : 14, e.boss ? 320 : 150, 0.7, 3);
  if (e.boss) {
    for (let i = 0; i < 4; i++) G.zones.push({ kind: 'tele', x: e.x + rf(-50, 50), y: e.y + rf(-50, 50), r: 40, t: 0, T: 0.2 + i * 0.25, color: e.color, cb: z => { burst(z.x, z.y, '#fff', 30, 260, 0.6, 4); shake(10); sfx('explode'); } });
  }
  sfx('kill', e.boss ? 1 : 0.6);
  dropLoot(e);
  if (p.fx.explode && Math.random() < p.fx.explode.ch) explode(e.x, e.y, 70, p.fx.explode.pw * (1 + G.floor * 0.05), 'p');
  if (p.fx.vamp) heal(p.fx.vamp.pw);
  if (p.fx.midas && Math.random() < p.fx.midas.ch) spawnPickup('gold', e.x, e.y, p.fx.midas.pw);
  if (e.abil.has('split') && e.split < 2) for (let i = 0; i < 2; i++) {
    const c = spawnEnemy(e.def, e.x + rf(-8, 8), e.y + rf(-8, 8), { minion: true, split: e.split + 1, hpMul: 0.4, rMul: 0.7 ** (e.split + 1), aggro: true, elite: false });
    c.vx = rf(-200, 200); c.vy = rf(-200, 200);
  }
  if (e.abil.has('deathBlast')) G.zones.push({ kind: 'tele', x: e.x, y: e.y, r: 64, t: 0, T: 0.7, color: '#ff7a3a', cb: z => explode(z.x, z.y, z.r, e.dmg * 1.2, 'e') });
  if (e.parent) e.parent.summons--;
  if (e.boss) bossDefeated(e);
}

function bossDefeated(e) {
  const L = G.L;
  G.run.bosses++;
  recordBoss(e.def.id);
  G.boss = null;
  shake(18);
  G.hitstop = 0.25;
  sfx('boss');
  const room = L.bossRoom;
  L.set(room.ax, room.ay, TILE.STAIRS);
  L.stairs = { x: room.ax, y: room.ay };
  for (let i = 0; i < 3; i++) spawnPickup('item', e.x + rf(-30, 30), e.y + rf(-30, 30), 0, rollItem(2 + (i === 0 ? 1 : 0)));
  spawnPickup('potion', e.x, e.y + 20, 1);
  for (let i = 0; i < 10; i++) spawnPickup('gold', e.x, e.y, Math.round(e.def.gold / 10));
  UI.toast(`${e.name} 토벌! 계단이 나타났다.`, '#ffd27a');
  if (G.floor === 20 && !G.run.won) { G.run.won = true; G.victoryT = 3; }
  achCheck();
}

function eShoot(e, a, o = {}) {
  const pj = e.def.proj || { spd: 180, r: 6 };
  const fx = e.abil.has('burnTouch') ? 'burn' : e.abil.has('poisonTouch') ? 'poison' : e.abil.has('chillTouch') ? 'chill' : o.fx;
  shoot('e', e.x, e.y, a, (o.spd || pj.spd) * (e.enraged ? 1.15 : 1), { dmg: o.dmg || e.dmg * 0.85, r: o.r || pj.r, life: o.life || 3.5, homing: o.homing ?? pj.homing, color: o.color || e.color, fx, kind: 'eb' });
}

function seek(e, spd, dt, tx, ty) {
  const p = G.p;
  tx ??= p.x; ty ??= p.y;
  let gx = tx, gy = ty;
  const d = Math.hypot(tx - e.x, ty - e.y);
  if (!(e.los && d < 260) && d > 30) {
    const st = flowStep(G.L, e.x, e.y);
    if (st) { gx = st.x; gy = st.y; }
  }
  const a = Math.atan2(gy - e.y, gx - e.x);
  e.face = a;
  moveBody(G.L, e, Math.cos(a) * spd * dt, Math.sin(a) * spd * dt, SOLID_E);
}
function moveDir(e, a, spd, dt) { return moveBody(G.L, e, Math.cos(a) * spd * dt, Math.sin(a) * spd * dt, SOLID_E); }

function updateEnemy(e, dt) {
  const p = G.p, L = G.L;
  const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy), ap = Math.atan2(dy, dx);
  e.anim += dt; e.flash -= dt; e.touchT -= dt; e.atkT -= dt;
  // 상태이상
  const st = e.st;
  if (st.burn > 0) { st.burn -= dt; dot(e, st.burnDps * dt, '#ff9a4a'); if (Math.random() < 0.25) part(e.x + rf(-e.r, e.r) * 0.6, e.y, rf(-10, 10), -50, 0.4, 3, '#ff8a3a', 'dot'); }
  if (st.poison > 0) { st.poison -= dt; dot(e, st.poisonDps * dt, '#8fe36a'); if (st.poison <= 0) st.poisonDps = 0; }
  if (e.dead) return;
  if (st.chill > 0) st.chill -= dt;
  if (e.abil.has('regen') && e.hp < e.maxHp) e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.015 * dt);
  if (!e.enraged && e.hp < e.maxHp * 0.5 && (e.abil.has('enrage') || e.boss)) {
    e.enraged = true;
    floatText(e.x, e.y - e.r - 10, '격노!', '#ff5a3a', e.boss ? 20 : 12);
    if (e.boss) { shake(10); sfx('boss'); }
  }
  // 넉백
  if (e.vx || e.vy) {
    moveBody(L, e, e.vx * dt, e.vy * dt, SOLID_E);
    const k = Math.exp(-9 * dt);
    e.vx *= k; e.vy *= k;
    if (Math.abs(e.vx) + Math.abs(e.vy) < 5) e.vx = e.vy = 0;
  }
  if (st.freeze > 0) { st.freeze -= dt; return; }
  if ((e.losT -= dt) <= 0) { e.losT = 0.2 + Math.random() * 0.1; e.los = lineClear(L, e.x, e.y, p.x, p.y, SOLID_PROJ); }
  // 인지
  if (!e.aggro) {
    const i = Math.floor(e.y / TS) * L.w + Math.floor(e.x / TS);
    if ((d < 330 && L.vis[i] && e.los) || d < 90) {
      e.aggro = true;
      if (!e.boss) floatText(e.x, e.y - e.r - 8, '!', '#ffcc33', 14);
    } else {
      if (e.spd > 0 && e.ai !== 'boss') {
        e.wander += rf(-1.5, 1.5) * dt;
        if (moveDir(e, e.wander, e.spd * 0.25, dt)) e.wander += Math.PI * 0.7;
      }
      return;
    }
  }
  if (e.boss) {
    if (!G.boss) {
      const ri = L.room[Math.floor(p.y / TS) * L.w + Math.floor(p.x / TS)];
      if (ri !== e.room.idx && d > 260) return;
      G.boss = e;
      sfx('boss');
      shake(8);
      UI.toast(`${e.name}`, '#ff6a5a');
    }
    return updateBoss(e, dt, d, ap);
  }
  const slow = (st.chill > 0 ? 0.55 : 1) * (e.enraged ? 1.35 : 1);
  const spd = e.spd * slow;
  switch (e.ai) {
    case 'melee': seek(e, spd, dt); break;
    case 'swarm': {
      seek(e, spd, dt);
      moveDir(e, ap + Math.PI / 2, Math.sin(e.anim * 6) * spd * 0.5, dt);
      break;
    }
    case 'tank':
      if (e.state === 'wind') {
        e.t -= dt;
        if (e.t <= 0) {
          e.state = 'idle';
          const R = 95;
          if (Math.hypot(p.x - e.x, p.y - e.y) < R + p.r) hurtPlayer(e.dmg * 1.5, e);
          G.parts.push({ kind: 'ring', x: e.x, y: e.y, r: R, life: 0.35, max: 0.35, color: e.color });
          burst(e.x, e.y, '#bbb', 18, 200, 0.5, 4, 'smoke');
          shake(6); sfx('explode', 0.5);
          e.atkT = 2.6;
        }
      } else {
        seek(e, spd, dt);
        if (d < 85 && e.atkT <= 0) { e.state = 'wind'; e.t = 0.8; G.zones.push({ kind: 'tele', x: e.x, y: e.y, r: 95, t: 0, T: 0.8, color: '#ff5050', follow: e }); }
      }
      break;
    case 'charger':
      if (e.state === 'wind') {
        e.t -= dt;
        if (e.t <= 0) { e.state = 'charge'; e.t = 0.6; }
      } else if (e.state === 'charge') {
        e.t -= dt;
        if (moveDir(e, e.ca, 480 * slow, dt)) { e.state = 'stun'; e.t = 0.8; shake(4); burst(e.x, e.y, '#ccc', 10, 120, 0.4, 3, 'smoke'); sfx('hit'); }
        if (Math.random() < 0.5) part(e.x, e.y, 0, 0, 0.3, e.r * 0.8, 'rgba(200,200,200,0.25)', 'dot');
        if (e.t <= 0) { e.state = 'idle'; e.atkT = e.def.atkCd * 1.4; }
      } else if (e.state === 'stun') {
        e.t -= dt; if (e.t <= 0) { e.state = 'idle'; e.atkT = 1; }
      } else {
        seek(e, spd, dt);
        if (e.los && d < 300 && e.atkT <= 0) { e.state = 'wind'; e.t = 0.65; e.ca = ap; }
      }
      break;
    case 'ranged': case 'caster': {
      const pref = e.ai === 'caster' ? 230 : 200;
      if (!e.los || d > pref + 70) seek(e, spd, dt);
      else if (d < pref - 60) moveDir(e, ap + Math.PI, spd * 0.8, dt);
      else { if (moveDir(e, ap + (Math.PI / 2) * e.strafe, spd * 0.5, dt) || chance(dt * 0.4)) e.strafe *= -1; }
      e.face = ap;
      if (e.los && d < 450 && e.atkT <= 0) {
        e.atkT = e.def.atkCd * (e.enraged ? 0.7 : 1);
        const pj = e.def.proj;
        if (pj.ring) { const off = rf(0, TAU); for (let i = 0; i < pj.n; i++) eShoot(e, off + (i / pj.n) * TAU); }
        else for (let i = 0; i < pj.n; i++) eShoot(e, ap + (i - (pj.n - 1) / 2) * (pj.sp || 0.12));
        sfx('eshoot');
      }
      break;
    }
    case 'summoner':
      if (!e.los || d > 320) seek(e, spd, dt);
      else if (d < 220) moveDir(e, ap + Math.PI, spd * 0.8, dt);
      e.face = ap;
      if (e.atkT <= 0 && e.los && d < 480) {
        e.atkT = e.def.atkCd;
        const sm = e.def.summon && MON.get(e.def.summon);
        if (sm && e.summons < 5) {
          for (let i = 0; i < 2; i++) {
            const pos = nearFloor(L, e.x, e.y, 50);
            if (!pos) continue;
            const c = spawnEnemy(sm, pos.x, pos.y, { minion: true, aggro: true, elite: false, hpMul: 0.7 });
            c.parent = e; e.summons++;
            burst(pos.x, pos.y, e.color, 10, 90, 0.5, 3);
          }
          sfx('tele');
        } else if (e.def.proj) { eShoot(e, ap); sfx('eshoot'); }
      }
      break;
    case 'bomber':
      if (e.state === 'fuse') {
        e.t -= dt;
        if (e.t <= 0) { explode(e.x, e.y, 72, e.dmg * 1.6, 'e'); e.noLoot = false; killEnemy(e); }
      } else {
        seek(e, spd * 1.05, dt);
        if (d < 48) { e.state = 'fuse'; e.t = 0.55; G.zones.push({ kind: 'tele', x: e.x, y: e.y, r: 72, t: 0, T: 0.55, color: '#ff7a3a', follow: e }); }
      }
      break;
    case 'turret':
      e.face = ap;
      if (e.los && d < 480 && e.atkT <= 0) {
        e.atkT = e.def.atkCd / 3 * (e.enraged ? 0.7 : 1);
        e.spin += 0.45;
        const n = e.def.proj.n;
        for (let i = 0; i < n; i++) eShoot(e, e.spin + (i / n) * TAU);
        sfx('eshoot', 0.6);
      }
      break;
    case 'blinker':
      if (e.state === 'fade') {
        e.t -= dt; e.alpha = Math.max(0, e.t / 0.4);
        if (e.t <= 0) {
          const pos = nearFloor(L, p.x - Math.cos(p.aim) * 70, p.y - Math.sin(p.aim) * 70, 40);
          if (pos) { e.x = pos.x; e.y = pos.y; }
          e.state = 'appear'; e.t = 0.35; e.hidden = false;
          burst(e.x, e.y, e.color, 12, 120, 0.4, 3);
        }
      } else if (e.state === 'appear') {
        e.t -= dt; e.alpha = 1 - e.t / 0.35;
        if (e.t <= 0) { e.state = 'idle'; e.alpha = 1; }
      } else {
        seek(e, spd, dt);
        if (e.atkT <= 0 && d < 360 && e.los) { e.state = 'fade'; e.t = 0.4; e.hidden = true; e.atkT = 3.5; sfx('tele'); }
      }
      break;
  }
  // 접촉 피해
  if (d < e.r + p.r + 2 && e.touchT <= 0 && e.ai !== 'bomber' && !e.hidden && e.state !== 'stun') {
    e.touchT = 0.8;
    const fx = e.abil.has('burnTouch') ? 'burn' : e.abil.has('poisonTouch') ? 'poison' : e.abil.has('chillTouch') ? 'chill' : null;
    hurtPlayer(e.dmg * (e.state === 'charge' ? 1.5 : 1), e, fx);
    if (e.abil.has('leech')) e.hp = Math.min(e.maxHp, e.hp + e.dmg);
  }
  // 지형 피해 (가시)
  if (L.at(e.x, e.y) === TILE.SPIKES && spikesUp() && (e.spikeT = (e.spikeT || 0) - dt) <= 0) { e.spikeT = 0.7; dot(e, 8 * G.info.dmgMult, '#ccc'); }
}

function dot(e, v, color) {
  e.hp -= v;
  e.st.dotAcc += v;
  if (e.st.dotAcc > 4) { floatText(e.x + rf(-6, 6), e.y - e.r, Math.round(e.st.dotAcc), color, 10); e.st.dotAcc = 0; }
  if (e.hp <= 0) killEnemy(e);
}

// ═════════════════════ 보스 패턴 ═════════════════════
function updateBoss(e, dt, d, ap) {
  const p = G.p, rage = e.enraged ? 1.3 : 1;
  e.face = ap;
  if (!e.cur) {
    e.idleT -= dt * rage;
    if (d > 90) seek(e, e.spd * 0.7 * rage, dt);
    if (e.idleT <= 0) {
      const pat = e.pats[e.pi++ % e.pats.length];
      e.cur = { ...pat, t: 0, k: 0 };
      e.idleT = e.enraged ? 0.8 : 1.3;
    }
  } else {
    const c = e.cur;
    c.t += dt * rage;
    const n = Math.round((c.n || 1) * (e.enraged ? 1.3 : 1));
    switch (c.id) {
      case 'radial':
        if (c.k < 3 && c.t >= c.k * 0.45) {
          for (let i = 0; i < n; i++) eShoot(e, (i + c.k * 0.5) / n * TAU + e.spin, { spd: c.spd, r: 7 });
          c.k++; sfx('eshoot');
        }
        if (c.t > 1.4) e.cur = null;
        break;
      case 'spiral':
        if (c.t >= c.k * 0.09) {
          e.spin += 0.23;
          for (let i = 0; i < c.n; i++) eShoot(e, e.spin + (i / c.n) * TAU, { spd: c.spd, r: 6 });
          c.k++;
          if (c.k % 3 === 0) sfx('eshoot', 0.5);
        }
        if (c.t > 2.6) e.cur = null;
        break;
      case 'aimed':
        if (c.k < 3 && c.t >= c.k * 0.5) {
          for (let i = 0; i < n; i++) eShoot(e, ap + (i - (n - 1) / 2) * 0.11, { spd: c.spd, r: 6, fx: c.fx });
          c.k++; sfx('eshoot');
        }
        if (c.t > 1.5) e.cur = null;
        break;
      case 'charge':
        if (c.phase === undefined) { c.phase = 'wind'; c.pt = 0.6; c.ca = ap; c.k = 0; }
        c.pt -= dt * rage;
        if (c.phase === 'wind') { e.state = 'wind'; e.ca = c.ca; if (c.pt <= 0) { c.phase = 'go'; c.pt = 0.55; e.state = 'charge'; } }
        else if (c.phase === 'go') {
          if (moveDir(e, c.ca, 540, dt)) { c.pt = 0; shake(8); sfx('explode', 0.5); for (let i = 0; i < 10; i++) eShoot(e, c.ca + Math.PI + rf(-1, 1), { spd: rf(120, 200), r: 6 }); }
          if (c.pt <= 0) { c.phase = 'rest'; c.pt = 0.35; e.state = 'idle'; }
        } else if (c.pt <= 0) {
          if (++c.k >= c.n) e.cur = null;
          else { c.phase = 'wind'; c.pt = 0.5; c.ca = ap; }
        }
        break;
      case 'slam':
        if (!c.tx) {
          c.tx = p.x; c.ty = p.y;
          G.zones.push({ kind: 'tele', x: c.tx, y: c.ty, r: c.r, t: 0, T: 0.9 / rage, color: '#ff5050' });
          e.hidden = true; e.alpha = 0.3;
        }
        if (c.t >= 0.9 && !c.done) {
          c.done = true; e.hidden = false; e.alpha = 1;
          const pos = nearFloor(G.L, c.tx, c.ty, 30) || c;
          e.x = pos.x ?? e.x; e.y = pos.y ?? e.y;
          if (Math.hypot(p.x - c.tx, p.y - c.ty) < c.r + p.r) hurtPlayer(e.dmg * 1.4, e);
          G.parts.push({ kind: 'ring', x: c.tx, y: c.ty, r: c.r, life: 0.4, max: 0.4, color: e.color });
          for (let i = 0; i < 16; i++) eShoot(e, (i / 16) * TAU, { spd: 170, r: 6 });
          shake(14); sfx('explode');
        }
        if (c.t > 1.4) e.cur = null;
        break;
      case 'summon':
        if (!c.done && c.t > 0.6) {
          c.done = true;
          const def = MON.get(c.mon);
          if (def) for (let i = 0; i < c.n; i++) {
            const pos = nearFloor(G.L, e.x, e.y, 120);
            if (pos) { spawnEnemy(def, pos.x, pos.y, { minion: true, aggro: true, elite: false }); burst(pos.x, pos.y, e.color, 10, 100, 0.5, 3); }
          }
          sfx('tele');
        }
        if (c.t > 1.1) e.cur = null;
        break;
      case 'rain':
        if (!c.done) {
          c.done = true;
          for (let i = 0; i < n; i++) {
            const a = rf(0, TAU), r = i === 0 ? 0 : rf(30, 200);
            const x = p.x + Math.cos(a) * r, y = p.y + Math.sin(a) * r;
            const fx = c.fx;
            G.zones.push({ kind: 'tele', x, y, r: 48, t: 0, T: 1 + i * 0.07, color: fx === 'poison' ? '#8fe36a' : fx === 'chill' ? '#9fd8ff' : '#ff7a3a',
              cb: z => { explode(z.x, z.y, z.r, e.dmg * 0.9, 'e', fx); if (fx === 'burn' || fx === 'poison') G.zones.push({ kind: fx === 'burn' ? 'fire' : 'poison', x: z.x, y: z.y, r: 40, t: 0, T: 3, owner: 'e', dmg: e.dmg * 0.25, tick: 0 }); } });
          }
        }
        if (c.t > 1.8) e.cur = null;
        break;
      case 'wave':
        if (c.k < c.n && c.t >= c.k * 0.9) {
          c.k++;
          const a = ap, nx = -Math.sin(a), ny = Math.cos(a), gap = ri(-7, 7);
          for (let i = -12; i <= 12; i++) {
            if (Math.abs(i - gap) <= 1) continue;
            const ox = e.x + nx * i * 26 - Math.cos(a) * 20, oy = e.y + ny * i * 26 - Math.sin(a) * 20;
            shoot('e', ox, oy, a, 150, { dmg: e.dmg * 0.8, r: 7, life: 5, color: e.color, kind: 'eb', ghost: 0.25 });
          }
          sfx('eshoot');
        }
        if (c.t > c.n * 0.9 + 0.5) e.cur = null;
        break;
      case 'blink':
        if (!c.phase) { c.phase = 1; e.hidden = true; sfx('tele'); }
        e.alpha = c.phase === 1 ? Math.max(0, 1 - c.t / 0.4) : Math.min(1, (c.t - 0.4) / 0.3);
        if (c.phase === 1 && c.t >= 0.4) {
          c.phase = 2;
          const pos = randomFloorIn(G.L, e.room);
          if (pos && Math.hypot(pos.x - p.x, pos.y - p.y) > 140) { e.x = pos.x; e.y = pos.y; }
          e.hidden = false;
          const off = rf(0, TAU);
          for (let i = 0; i < n; i++) eShoot(e, off + (i / n) * TAU, { spd: 160, r: 7 });
          burst(e.x, e.y, e.color, 20, 160, 0.5, 3);
        }
        if (c.t > 1.1) { e.cur = null; e.alpha = 1; }
        break;
      default: e.cur = null;
    }
  }
  if (d < e.r + p.r && e.touchT <= 0 && !e.hidden) { e.touchT = 0.8; hurtPlayer(e.dmg, e); }
}

// ═════════════════════ 피해 / 효과 ═════════════════════
export function damageEnemy(e, base, o = {}) {
  if (e.dead) return;
  const p = G.p, s = p.st, fx = p.fx;
  let dmg = base, crit = false;
  if (o.crit !== false && Math.random() < s.crit) { crit = true; dmg *= s.critDmg; }
  if (fx.execute && e.hp < e.maxHp * 0.3) dmg *= 1 + fx.execute.pw;
  if (e.abil.has('armored')) dmg *= 0.7;
  if (e.shield > 0) { const a = Math.min(e.shield, dmg); e.shield -= a; dmg -= a; if (e.shield <= 0) burst(e.x, e.y, '#9fd8ff', 12, 140, 0.4, 3, 'shard'); }
  e.hp -= dmg;
  e.flash = 0.1;
  if (!e.aggro) e.aggro = true;
  G.run.dmg += dmg;
  if (s.lifesteal && o.src !== 'thorns') heal(Math.min(dmg * s.lifesteal, s.maxHp * 0.05));
  if (o.kb !== undefined && !e.boss && e.spd > 0) {
    const f = (o.kbF || 150) * (12 / e.r);
    e.vx += Math.cos(o.kb) * f; e.vy += Math.sin(o.kb) * f;
  }
  floatText(e.x + rf(-6, 6), e.y - e.r - 4, Math.round(dmg), crit ? '#ffd54a' : '#ffffff', crit ? 17 : 12);
  if (dmg > 0) part(e.x, e.y, rf(-60, 60), rf(-60, 60), 0.25, 3, e.color, 'dot');
  if (crit) { G.hitstop = Math.max(G.hitstop, 0.035); sfx('crit'); } else sfx('hit', 0.7);
  if (o.src === 'atk' || o.src === 'skill' || o.src === 'proj') {
    if (fx.burn && Math.random() < fx.burn.ch) { e.st.burn = 3; e.st.burnDps = Math.max(e.st.burnDps, fx.burn.pw); }
    if (fx.poison && Math.random() < fx.poison.ch) { e.st.poison = 4; e.st.poisonDps = Math.min(e.st.poisonDps + fx.poison.pw, fx.poison.pw * 5); }
    if (fx.chill && Math.random() < fx.chill.ch) e.st.chill = 2;
    if (fx.freeze && Math.random() < fx.freeze.ch && !e.boss) { e.st.freeze = 1.1; sfx('freeze'); }
    if (fx.chain && Math.random() < fx.chain.ch) chainLightning(e, fx.chain.pw);
  }
  if (e.abil.has('blink') && !e.boss && Math.random() < 0.15 && e.hp > 0) {
    const pos = nearFloor(G.L, e.x, e.y, 120);
    if (pos) { burst(e.x, e.y, e.color, 8, 80, 0.3, 3); e.x = pos.x; e.y = pos.y; }
  }
  if (e.hp <= 0) killEnemy(e);
}

function chainLightning(src, pw) {
  let cur = src;
  const hit = new Set([src]);
  for (let i = 0; i < 3; i++) {
    let best = null, bd = 170 * 170;
    for (const e of G.enemies) {
      if (e.dead || hit.has(e)) continue;
      const d = (e.x - cur.x) ** 2 + (e.y - cur.y) ** 2;
      if (d < bd) { bd = d; best = e; }
    }
    if (!best) break;
    G.parts.push({ kind: 'bolt', x: cur.x, y: cur.y, x2: best.x, y2: best.y, life: 0.18, max: 0.18, color: '#bfe4ff' });
    hit.add(best);
    damageEnemy(best, pw * (1 + G.floor * 0.04), { src: 'chain', crit: false });
    cur = best;
  }
  sfx('zap');
}

export function explode(x, y, r, dmg, owner, fx) {
  burst(x, y, owner === 'e' ? '#ff6a4a' : '#ffcf6a', 26, r * 3, 0.5, 4);
  burst(x, y, 'rgba(90,80,80,0.6)', 10, r * 1.2, 0.9, 7, 'smoke');
  G.parts.push({ kind: 'ring', x, y, r, life: 0.3, max: 0.3, color: owner === 'e' ? '#ff8a6a' : '#ffe08a' });
  G.parts.push({ kind: 'flash', x, y, r: r * 1.4, life: 0.15, max: 0.15 });
  shake(Math.min(12, r / 8));
  sfx('explode', Math.min(1, r / 90));
  if (owner === 'p' || owner === 'x') {
    for (const e of G.enemies) if (!e.dead && Math.hypot(e.x - x, e.y - y) < r + e.r) damageEnemy(e, dmg, { src: 'aoe', kb: Math.atan2(e.y - y, e.x - x), kbF: 260 });
    hitProps(x, y, r, 0, TAU, dmg);
  }
  if (owner === 'e' || owner === 'x') {
    const p = G.p;
    if (Math.hypot(p.x - x, p.y - y) < r + p.r) hurtPlayer(owner === 'x' ? dmg * 0.4 : dmg, null, fx);
  }
}

function hitProps(x, y, r, a, arc, dmg) {
  for (const o of G.props) {
    if (o.kind !== 'barrel' || o.dead) continue;
    const d = Math.hypot(o.x - x, o.y - y);
    if (d > r + o.r) continue;
    if (arc < TAU && Math.abs(angDiff(a, Math.atan2(o.y - y, o.x - x))) > arc / 2 + 0.3) continue;
    hitBarrel(o, dmg);
  }
}
function hitBarrel(o, dmg) {
  if (o.dead) return;
  o.hp -= dmg; o.flash = 0.1;
  if (o.hp > 0) return;
  o.dead = true;
  burst(o.x, o.y, '#8a6a4a', 14, 140, 0.6, 4, 'shard');
  sfx('hit');
  if (o.xpl) setTimeout(() => G.state !== 'title' && explode(o.x, o.y, 85, 28 * G.info.dmgMult + G.p.st.dmg, 'x'), 120);
  else {
    if (chance(0.55)) spawnPickup('gold', o.x, o.y, ri(1, 3) + G.floor);
    if (chance(0.08)) spawnPickup('heart', o.x, o.y, 1);
  }
}

// ═════════════════════ 투사체 ═════════════════════
function shoot(owner, x, y, a, spd, o) {
  const pj = { owner, x, y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, spd, r: 5, life: 2, pierce: 0, hit: null, ...o };
  if (pj.lob) { pj.sx = x; pj.sy = y; pj.T = pj.life; }
  G.projs.push(pj);
  return pj;
}

function updateProjs(dt) {
  const L = G.L, p = G.p;
  for (const b of G.projs) {
    if (b.dead) continue;
    b.life -= dt;
    if (b.homing) {
      const tgt = b.owner === 'e' ? p : nearestEnemy(b.x, b.y, 400, false);
      if (tgt) {
        const cur = Math.atan2(b.vy, b.vx), want = Math.atan2(tgt.y - b.y, tgt.x - b.x);
        const na = cur + clamp(angDiff(cur, want), -b.homing * dt, b.homing * dt);
        b.vx = Math.cos(na) * b.spd; b.vy = Math.sin(na) * b.spd;
      }
    }
    b.x += b.vx * dt; b.y += b.vy * dt;
    if (b.ghost > 0) b.ghost -= dt;
    else if (SOLID_PROJ[L.at(b.x, b.y)]) {
      b.dead = true;
      if (b.kind === 'orb' || b.kind === 'flask') projBoom(b);
      else burst(b.x - b.vx * dt, b.y - b.vy * dt, b.color, 5, 80, 0.25, 2);
      continue;
    }
    if (b.lob) { if (b.life <= 0) { b.dead = true; projBoom(b); } continue; }
    if (b.life <= 0) { b.dead = true; if (b.kind === 'orb') projBoom(b); continue; }
    if (b.owner === 'p') {
      for (const e of G.enemies) {
        if (e.dead || e.hidden) continue;
        if ((e.x - b.x) ** 2 + (e.y - b.y) ** 2 > (e.r + b.r) ** 2) continue;
        if (b.hit?.has(e)) continue;
        (b.hit ??= new Set()).add(e);
        if (b.kind === 'orb') projBoom(b, e);
        else damageEnemy(e, b.dmg, { src: b.kind === 'bolt' ? 'bolt' : 'proj', kb: Math.atan2(b.vy, b.vx), kbF: b.kind === 'arrow' ? 90 : 140 });
        if (b.pierce-- <= 0) { b.dead = true; break; }
      }
      if (!b.dead) for (const o of G.props) if (o.kind === 'barrel' && !o.dead && (o.x - b.x) ** 2 + (o.y - b.y) ** 2 < (o.r + b.r) ** 2) { hitBarrel(o, b.dmg); if (b.kind !== 'wave') b.dead = true; break; }
    } else if (b.owner === 'e') {
      if ((p.x - b.x) ** 2 + (p.y - b.y) ** 2 < (p.r + b.r - 2) ** 2) {
        if (p.dashing > 0 || p.inv > 0) continue;
        b.dead = true;
        hurtPlayer(b.dmg, null, b.fx);
        burst(b.x, b.y, b.color, 6, 90, 0.3, 2);
      }
    }
  }
  G.projs = G.projs.filter(b => !b.dead);
}
function projBoom(b, direct) {
  if (b.kind === 'orb') {
    explode(b.x, b.y, b.aoe, b.dmg * 0.75, 'p');
    if (direct && !direct.dead) damageEnemy(direct, b.dmg * 0.4, { src: 'proj', crit: false });
  } else if (b.kind === 'flask') {
    explode(b.x, b.y, b.aoe, b.dmg, 'p');
    G.zones.push({ kind: 'poison', x: b.x, y: b.y, r: b.aoe * 0.8, t: 0, T: 3, owner: 'p', dmg: b.dmg * 0.22, tick: 0 });
  }
}

// ═════════════════════ 장판 / 아군 ═════════════════════
function updateZones(dt) {
  const p = G.p;
  for (const z of G.zones) {
    z.t += dt;
    if (z.follow) { z.x = z.follow.x; z.y = z.follow.y; if (z.follow.dead) z.t = z.T; }
    if (z.kind === 'poison' || z.kind === 'fire') {
      if ((z.tick -= dt) <= 0) {
        z.tick = 0.4;
        if (z.owner === 'p') { for (const e of G.enemies) if (!e.dead && Math.hypot(e.x - z.x, e.y - z.y) < z.r + e.r * 0.5) { damageEnemy(e, z.dmg, { src: 'zone', crit: false }); e.st.poison = Math.max(e.st.poison, 1); } }
        else if (Math.hypot(p.x - z.x, p.y - z.y) < z.r) hurtPlayer(z.dmg, null, z.kind === 'fire' ? 'burn' : 'poison', true);
      }
      if (Math.random() < 0.3) part(z.x + rf(-z.r, z.r) * 0.7, z.y + rf(-z.r, z.r) * 0.7, 0, -20, 0.6, 3, z.kind === 'fire' ? '#ff8a3a' : '#9fe36a', 'dot');
    }
    if (z.t >= z.T) { z.dead = true; if (z.cb) z.cb(z); }
  }
  G.zones = G.zones.filter(z => !z.dead);
  for (const a of G.allies) {
    a.life -= dt; a.fireT -= dt;
    if (a.fireT <= 0) {
      const t = nearestEnemy(a.x, a.y, 380);
      if (t) {
        a.fireT = 0.35;
        a.aim = Math.atan2(t.y - a.y, t.x - a.x);
        shoot('p', a.x, a.y, a.aim, 520, { dmg: p.st.dmg * 0.55, r: 4, kind: 'pellet', life: 0.9, color: '#e8b0ff' });
        sfx('arrow', 0.4);
      }
    }
    if (a.life <= 0) { a.dead = true; burst(a.x, a.y, '#d98cff', 12, 100, 0.4, 3); }
  }
  G.allies = G.allies.filter(a => !a.dead);
}

// ═════════════════════ 전리품 ═════════════════════
export function rollItem(bonus = 0, lvl = G.info.itemLvl) {
  const luck = G.p.st.luck + bonus;
  const w = { common: Math.max(5, 50 - luck * 8), magic: 30, rare: 14 + luck * 4, epic: 4 + luck * 2.5 + G.floor * 0.2, legendary: 0.8 + luck * 0.8 + G.floor * 0.08 };
  const r = wpick(RARITY_ORDER, k => w[k]);
  const L = clamp(lvl + ri(-2, 1), 1, 10);
  for (let d = 0; d < 10; d++) {
    const pool = (ITEM_IDX[r][L - d] || []).concat(ITEM_IDX[r][L + d] || []);
    if (pool.length) return pick(pool).id;
  }
  return pick([...ITEM.keys()]);
}

function spawnPickup(kind, x, y, v, item) {
  const a = rf(0, TAU), s = rf(60, 170);
  G.pickups.push({ kind, x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, v, item, t: 0, r: kind === 'item' ? 10 : 5 });
}

function dropLoot(e) {
  const d = e.def, p = G.p;
  const xp = d.xp * (1 + 0.15 * (G.floor - 1)) * (e.elite ? 3 : 1) * (e.minion ? 0.4 : 1);
  const orbs = Math.min(6, Math.max(1, Math.round(xp / 6)));
  for (let i = 0; i < orbs; i++) spawnPickup('xp', e.x, e.y, xp / orbs);
  if (chance(e.minion ? 0.2 : 0.6) || e.elite) {
    const g = Math.max(1, Math.round(d.gold * (1 + G.floor * 0.12) * (e.elite ? 3 : 1)));
    const n = Math.min(5, Math.ceil(g / 6));
    for (let i = 0; i < n; i++) spawnPickup('gold', e.x, e.y, Math.ceil(g / n));
  }
  if (chance(0.035 + (p.hp < p.st.maxHp * 0.3 ? 0.04 : 0))) spawnPickup('heart', e.x, e.y, 1);
  if (!e.boss && chance(e.elite ? 0.4 : e.minion ? 0.004 : 0.022)) spawnPickup('item', e.x, e.y, 0, rollItem(e.elite ? 1 : 0));
  if (chance(e.elite ? 0.2 : 0.008)) spawnPickup('potion', e.x, e.y, 1);
}

function updatePickups(dt) {
  const p = G.p;
  for (const k of G.pickups) {
    k.t += dt;
    const dx = p.x - k.x, dy = p.y - k.y, d = Math.hypot(dx, dy);
    const mag = k.kind === 'item' ? 0 : k.kind === 'xp' ? p.st.magnet * 1.6 : p.st.magnet;
    if (k.t > 0.35 && d < mag) { const f = 900 * dt; k.vx += (dx / d) * f; k.vy += (dy / d) * f; }
    const fr = Math.exp(-4 * dt);
    k.vx *= fr; k.vy *= fr;
    moveBody(G.L, k, k.vx * dt, k.vy * dt, SOLID_PROJ);
    if (k.t < 0.3 || d > p.r + k.r + 4) continue;
    switch (k.kind) {
      case 'gold': { const v = Math.round(k.v * p.st.gold); p.gold += v; G.run.gold += v; addGold(v); sfx('coin'); floatText(k.x, k.y - 8, `+${v}G`, '#ffd54a', 11); k.dead = true; break; }
      case 'xp': gainXp(k.v); sfx('xp'); k.dead = true; break;
      case 'heart': heal(p.st.maxHp * 0.15); sfx('potion'); floatText(k.x, k.y - 8, '+체력', '#ff7a9a', 12); k.dead = true; break;
      case 'potion':
        if (p.potions < p.maxPotions) { p.potions++; sfx('potion'); UI.toast('물약을 얻었다', '#ff7a9a'); k.dead = true; }
        break;
      case 'item':
        if (p.bag.length >= BAG_MAX) { if (!k.warned || G.time - k.warned > 3) { k.warned = G.time; UI.toast('가방이 가득 찼다 (Tab: 인벤토리)', '#ff8a8a'); } break; }
        giveItem(k.item);
        k.dead = true;
        break;
    }
  }
  G.pickups = G.pickups.filter(k => !k.dead);
}
function giveItem(id) {
  const it = ITEM.get(id), p = G.p;
  p.bag.push(id);
  G.run.items++;
  const isNew = recordItem(id);
  sfx(it.rarity === 'legendary' ? 'legend' : 'item');
  UI.toast(`${isNew ? '✨ 새 발견! ' : ''}${it.name}`, RARITY[it.rarity].color);
  // 빈 칸이면 자동 장착
  const slot = it.slot === 'charm' ? (!p.equip.charm1 ? 'charm1' : !p.equip.charm2 ? 'charm2' : null) : !p.equip[it.slot] ? it.slot : null;
  if (slot) equipItem(p.bag.length - 1, slot);
}

export function equipItem(bagIdx, slotOverride) {
  const p = G.p, id = p.bag[bagIdx];
  if (!id) return;
  const it = ITEM.get(id);
  let slot = slotOverride || it.slot;
  if (it.slot === 'charm' && !slotOverride) slot = !p.equip.charm1 ? 'charm1' : !p.equip.charm2 ? 'charm2' : 'charm1';
  const old = p.equip[slot];
  p.equip[slot] = id;
  p.bag.splice(bagIdx, 1);
  if (old) p.bag.push(old);
  recalc(p);
}
export function unequip(slot) {
  const p = G.p;
  if (!p.equip[slot] || p.bag.length >= BAG_MAX) return false;
  p.bag.push(p.equip[slot]);
  p.equip[slot] = null;
  recalc(p);
  return true;
}
export const itemValue = id => { const it = ITEM.get(id); return Math.round(RARITY[it.rarity].price * (1 + it.lvl * 0.25)); };
export function scrapItem(bagIdx) {
  const p = G.p, id = p.bag[bagIdx];
  if (!id) return 0;
  const v = Math.round(itemValue(id) * 0.3);
  p.bag.splice(bagIdx, 1);
  p.gold += v;
  sfx('coin');
  return v;
}

// ═════════════════════ 상점 / 제단 / 고서 / 상자 ═════════════════════
function shopStock() {
  const out = [];
  for (let i = 0; i < 4; i++) out.push({ id: rollItem(1, G.info.itemLvl + 1) });
  return out;
}
export function shopPrice(id) { return Math.round(itemValue(id) * (1 + G.floor * 0.03)); }
export const potionPrice = () => 35 + G.floor * 4;
export const rerollPrice = shop => 20 + shop.rerolls * 15 + G.floor * 2;
export function buy(shop, i) {
  const p = G.p, s = shop.stock[i];
  if (!s || s.sold) return 'none';
  const price = shopPrice(s.id);
  if (p.gold < price) return 'gold';
  if (p.bag.length >= BAG_MAX) return 'bag';
  p.gold -= price;
  s.sold = true;
  giveItem(s.id);
  return 'ok';
}
export function buyPotion() {
  const p = G.p, price = potionPrice();
  if (p.gold < price) return 'gold';
  if (p.potions >= p.maxPotions) return 'full';
  p.gold -= price; p.potions++;
  return 'ok';
}
export function reroll(shop) {
  const p = G.p, price = rerollPrice(shop);
  if (p.gold < price) return 'gold';
  p.gold -= price; shop.rerolls++;
  shop.stock = shopStock();
  return 'ok';
}

const BLESSINGS = [
  ['생명의 축복', '최대 체력 +15, 완전 회복', p => { p.bonusPerk('maxHp', 15); p.hp = p.st.maxHp; }],
  ['힘의 축복', '공격력 +10%', p => p.bonusPerk('dmgPct', 0.1)],
  ['속도의 축복', '공격 속도 +10%', p => p.bonusPerk('atkSpdPct', 0.1)],
  ['빛의 축복', '등불 반경 +1, 치명타 +5%', p => { p.bonusPerk('light', 1); p.bonusPerk('critPct', 0.05); }],
  ['황금의 축복', '골드 +', p => { const v = 40 + G.floor * 15; p.gold += v; G.run.gold += v; }],
  ['지혜의 축복', '즉시 레벨 업', p => gainXp((p.xpNext - p.xp) / p.st.xp + 1)],
  ['불씨의 축복', '물약 +2', p => { p.potions = Math.min(p.maxPotions, p.potions + 2); }],
];
function useShrine(o) {
  const p = G.p;
  o.used = true;
  p.bonusPerk = (k, v) => { p.blessings = p.blessings || {}; p.blessings[k] = (p.blessings[k] || 0) + v; };
  const [name, desc, f] = pick(BLESSINGS);
  f(p);
  if (p.blessings) applyBlessings(p);
  sfx('shrine');
  burst(o.x, o.y, '#fff2b0', 40, 200, 1, 3);
  UI.toast(`${name} — ${desc}`, '#fff2b0');
}
function applyBlessings(p) {
  // 축복은 숨은 특성으로 저장 (recalc가 반영하도록 가상의 특성 id 사용)
  const id = 'blessing';
  PERKS_BY.set(id, { id, stats: p.blessings });
  if (!p.perks.includes(id)) p.perks.push(id);
  recalc(p);
}

function updateProps(dt) {
  const p = G.p;
  for (const o of G.props) {
    if (o.dead) continue;
    o.flash = (o.flash || 0) - dt;
    const d = Math.hypot(p.x - o.x, p.y - o.y);
    const near = d < p.r + o.r + 8;
    switch (o.kind) {
      case 'chest':
        if (near) {
          o.dead = true;
          sfx('chest');
          burst(o.x, o.y, '#ffd54a', 24, 160, 0.7, 3);
          const n = 1 + (o.tier && chance(0.5) ? 1 : 0);
          for (let i = 0; i < n; i++) spawnPickup('item', o.x, o.y, 0, rollItem(o.tier));
          for (let i = 0; i < 3 + o.tier * 3; i++) spawnPickup('gold', o.x, o.y, ri(2, 5) + G.floor);
          if (chance(0.25)) spawnPickup('potion', o.x, o.y, 1);
        }
        break;
      case 'shrine':
        if (near && !o.used) useShrine(o);
        break;
      case 'shop':
        if (near && !o.open) { o.open = true; G.state = 'shop'; UI.openShop(o); }
        if (!near && d > p.r + o.r + 30) o.open = false;
        break;
      case 'lore':
        if (near && !o.read) {
          o.read = true;
          const isNew = recordLore(o.id);
          sfx('item');
          G.state = 'lore';
          UI.openLore(o.id, isNew);
        }
        break;
    }
  }
  G.props = G.props.filter(o => !o.dead);
}

// ═════════════════════ 입자 / 글자 ═════════════════════
export function part(x, y, vx, vy, life, size, color, kind = 'dot') {
  if (G.parts.length > 700) return;
  G.parts.push({ x, y, vx, vy, life, max: life, size, color, kind });
}
export function burst(x, y, color, n, spd, life, size, kind = 'dot') {
  for (let i = 0; i < n; i++) {
    const a = rf(0, TAU), s = rf(0.2, 1) * spd;
    part(x, y, Math.cos(a) * s, Math.sin(a) * s, life * rf(0.6, 1.2), size * rf(0.6, 1.3), color, kind);
  }
}
export function floatText(x, y, text, color, size = 12) {
  if (G.texts.length > 80) G.texts.shift();
  G.texts.push({ x, y, text, color, size, life: 0.8, vy: -50 });
}
const shake = v => { G.cam.shake = Math.max(G.cam.shake, v); };

function updateFx(dt) {
  for (const q of G.parts) {
    q.life -= dt;
    if (q.vx !== undefined) {
      q.x += q.vx * dt; q.y += q.vy * dt;
      const k = Math.exp(-(q.kind === 'smoke' ? 2 : 4) * dt);
      q.vx *= k; q.vy *= k;
      if (q.kind === 'shard') q.vy += 200 * dt;
    }
  }
  G.parts = G.parts.filter(q => q.life > 0);
  for (const t of G.texts) { t.life -= dt; t.y += t.vy * dt; t.vy *= Math.exp(-3 * dt); }
  G.texts = G.texts.filter(t => t.life > 0);
}

// ═════════════════════ 메인 업데이트 ═════════════════════
export function update(dt) {
  G.time += dt;
  if (G.hitstop > 0) { G.hitstop -= dt; updateFx(dt * 0.3); return; }
  const p = G.p, L = G.L;
  updatePlayer(dt);
  if (G.state !== 'play') return;
  const tx = Math.floor(p.x / TS), ty = Math.floor(p.y / TS), ti = ty * L.w + tx;
  if (ti !== G.lastTile) { G.lastTile = ti; computeFlow(L, tx, ty, 32); computeFov(L, tx, ty, p.st.light + 0.5); }
  // 적 업데이트 (가까운 적만)
  for (const e of G.enemies) {
    if (e.dead) continue;
    if (!e.aggro && Math.abs(e.x - p.x) + Math.abs(e.y - p.y) > 900) continue;
    updateEnemy(e, dt);
  }
  // 적끼리 밀어내기
  const act = G.enemies.filter(e => !e.dead && e.aggro && e.spd > 0);
  for (let i = 0; i < act.length; i++) for (let j = i + 1; j < act.length; j++) {
    const a = act[i], b = act[j], dx = b.x - a.x, dy = b.y - a.y, rr = a.r + b.r, dd = dx * dx + dy * dy;
    if (dd < rr * rr && dd > 0.01) {
      const d = Math.sqrt(dd), push = (rr - d) * 0.5, nx = dx / d, ny = dy / d;
      if (!a.boss) { a.x -= nx * push; a.y -= ny * push; }
      if (!b.boss) { b.x += nx * push; b.y += ny * push; }
    }
  }
  for (const e of act) pushFromProps(e);
  G.enemies = G.enemies.filter(e => !e.dead);
  updateProjs(dt);
  updateZones(dt);
  updatePickups(dt);
  updateProps(dt);
  updateFx(dt);
  // 계단
  if (G.state === 'play' && L.get(tx, ty) === TILE.STAIRS && !G.victoryT) {
    sfx('stairs');
    if (G.run.won && G.floor === 20 && !G.run.endlessAsked) { G.run.endlessAsked = true; G.state = 'victory'; UI.showVictory(); return; }
    enterFloor(G.floor + 1);
    return;
  }
  if (G.victoryT > 0 && (G.victoryT -= dt) <= 0) { G.victoryT = 0; G.state = 'victory'; G.run.endlessAsked = true; sfx('win'); UI.showVictory(); return; }
  if ((G.achT -= dt) <= 0) { G.achT = 3; achCheck(); }
  // 레벨업 대기
  if (G.levelUps > 0 && G.state === 'play') { G.state = 'levelup'; UI.showLevelUp(rollPerks()); }
  // 카메라
  const look = input.touch ? 0 : 50;
  const cx = p.x + Math.cos(p.aim) * look, cy = p.y + Math.sin(p.aim) * look;
  const k = 1 - Math.exp(-8 * dt);
  G.cam.x += (cx - G.cam.x) * k; G.cam.y += (cy - G.cam.y) * k;
  G.cam.shake *= Math.exp(-10 * dt);
}
export { BAG_MAX };
