// 게임 로직: 플레이어, 몬스터 AI, 전투, 스킬, 대화 실행, 지도 이동, 저장
import { G, DX, DY } from './state.js';
import { getMap, arrival } from './world.js';
import { MAPS } from './data/maps.js';
import { MONS } from './data/monsters.js';
import { NPCS } from './data/npcs.js';
import { ITEMS, SKILLS, SKILL_ORDER } from './data/items.js';
import { QUESTS } from './data/quests.js';
import { LORE } from './data/lore.js';
import { PROLOGUE, BOSS_INTRO, bossDown, onEnter, ENDINGS, CREDITS, linaTalk } from './data/story.js';
import { sfx, music } from './audio.js';
import * as UI from './ui.js';
import * as IN from './input.js';
import { rand, pick, dist, clamp } from './util.js';
import { charFrames, monFrames } from './sprites.js';
import { solid } from './tiles.js';

const SAVE_KEY = 'eteria_save_v1';
export const need = lv => Math.round(10 * Math.pow(lv, 1.8));

// ───────── 스탯 ─────────
export function calc() {
  const it = id => ITEMS[id] || {}, w = it(G.eq.weapon), a = it(G.eq.armor), c = it(G.eq.acc), l = G.lv - 1;
  G.st = {
    maxHp: 40 + l * 9, maxMp: 20 + l * 4 + (c.mp || 0),
    atk: 6 + l * 2 + (w.atk || 0) + (c.atk || 0), def: Math.floor(2 + l * 1.2 + (a.def || 0)),
    spd: 1 + (c.spd || 0), gold: 1 + (c.gold || 0), regen: c.regen || 1,
  };
  if (G.p) { G.p.hp = Math.min(G.p.hp, G.st.maxHp); G.p.mp = Math.min(G.p.mp, G.st.maxMp); }
}

// ───────── 스크립트용 API (대사 속 함수에서 g.xxx 로 사용) ─────────
Object.assign(G, {
  f: k => G.flags[k] || 0,
  set: (k, v = 1) => { G.flags[k] = v; },
  count: id => G.inv[id] || 0,
  has: (id, n = 1) => (G.inv[id] || 0) >= n,
  give(id, n = 1) { G.inv[id] = (G.inv[id] || 0) + n; UI.toast(`${ITEMS[id].icon} ${ITEMS[id].name}${n > 1 ? ' ×' + n : ''} 획득`); questTick(); },
  take(id, n = 1) { G.inv[id] = Math.max(0, (G.inv[id] || 0) - n); if (!G.inv[id]) delete G.inv[id]; },
  addGold(n) { G.gold += n; },
  equip(id) { const t = ITEMS[id].type; G.eq[t] = id; calc(); },
  learn(id) { if (!G.skills.includes(id)) G.skills.push(id); UI.toast(`${SKILLS[id].icon} 스킬 습득: ${SKILLS[id].name}`); sfx('level'); },
  toast: t => UI.toast(t),
  sfx: n => sfx(n),
  heal() { G.p.hp = G.st.maxHp; G.p.mp = G.st.maxMp; },
  shop: id => UI.openShop(id),
  async inn(cost) {
    if (G.gold < cost) { sfx('error'); return talkInline(['골드가 부족하다…']); }
    G.gold -= cost;
    await UI.fade(1); G.heal(); G.respawn = respawnPoint(); save(); await UI.fade(0);
    sfx('heal'); UI.toast('푹 쉬었다! HP·MP 회복 (자동 저장)');
  },
  qs(id) { const q = G.quests[id]; if (!q) return 0; if (q.s === 3) return 3; return qProgress(id) >= qNeed(id) ? 2 : 1; },
  qp: id => qProgress(id),
  startQ(id) { G.quests[id] = { s: 1, n: 0 }; UI.toast(`📜 퀘스트 시작: ${QUESTS[id].title}`); sfx('item'); },
  finishQ(id) {
    const q = QUESTS[id], r = q.reward;
    if (q.type === 'collect') G.take(q.item, q.n);
    if (q.type === 'have') G.take(q.item, 1);
    G.quests[id].s = 3;
    if (r.gold) G.gold += r.gold;
    for (const [it, n] of Object.entries(r.items || {})) G.give(it, n);
    UI.toast(`✅ 퀘스트 완료: ${q.title}`);
    if (r.exp) gainExp(r.exp);
    sfx('level');
  },
});
const qNeed = id => { const q = QUESTS[id]; return q.type === 'flag' ? q.flags.length : q.type === 'have' ? 1 : q.n; };
function qProgress(id) {
  const q = QUESTS[id], s = G.quests[id];
  if (!s) return 0;
  if (q.type === 'collect') return G.count(q.item);
  if (q.type === 'kill') return s.n;
  if (q.type === 'have') return G.count(q.item);
  return q.flags.filter(f => G.f(f)).length;
}
let readyShown = {};
function questTick() {
  for (const id of Object.keys(G.quests)) {
    if (G.quests[id].s === 3) continue;
    const ready = G.qs(id) === 2;
    if (ready && !readyShown[id]) UI.toast(`📜 ${QUESTS[id].title} — 보고하러 가자!`);
    readyShown[id] = ready;
  }
}

// ───────── 대화 실행기 ─────────
let talking = false;
export const isTalking = () => talking;
export async function talk(script) {
  if (talking) return;
  talking = true; G.mode = 'dialog';
  try { await runList(script); } finally {
    UI.hideDialog(); talking = false;
    if (G.mode === 'dialog') G.mode = 'play';
  }
}
async function talkInline(script) { await runList(script); }
async function runList(list) {
  for (const node of list) {
    if (node == null || node === false || node === '') continue;
    if (typeof node === 'function') {
      let r = node(G);
      if (r && r.then) r = await r;
      if (r === 'ENDING') { await ending(); return 'stop'; }
      if (Array.isArray(r) && await runList(r) === 'stop') return 'stop';
    } else if (Array.isArray(node)) { if (await runList(node) === 'stop') return 'stop'; }
    else if (typeof node === 'string') await line(node);
    else if (node.c) {
      const i = await UI.choose(node.c.map(c => c[0]));
      if (await runList(node.c[i][1]) === 'stop') return 'stop';
    }
  }
}
const sub = s => s.replace(/\{n\}/g, G.name);
function line(s) {
  G.mode = 'dialog';
  const k = s.indexOf('|');
  if (k < 0) return UI.showLine('', sub(s), null);
  const who = sub(s.slice(0, k)), text = sub(s.slice(k + 1));
  return UI.showLine(who, text, portraitOf(who));
}
export function portraitOf(who) {
  if (who === G.name) return charFrames(G.look)[0][0];
  const n = Object.values(NPCS).find(n => n.name === who);
  if (n?.look) return charFrames(n.look)[0][0];
  if (n?.cat) return null;
  const m = Object.values(MONS).find(m => m.boss && m.name.includes(who));
  if (m) { const f = monFrames(m); return f.dirs ? f.f[0][0] : f.f[0][0]; }
  return null;
}

// ───────── 새 게임 / 저장 / 불러오기 ─────────
function newPlayer() { return { x: 0, y: 0, dir: 0, anim: 0, moving: false, hp: 40, mp: 20, atkT: 0, swing: 0, iT: 0, dashT: 0, dashCd: 0, cd: {}, kx: 0, ky: 0, hw: 5 }; }
export function newGame(name, look) {
  Object.assign(G, { name, look, lv: 1, exp: 0, gold: 30, inv: { potion: 2 }, eq: { weapon: null, armor: 'cloth', acc: null }, skills: [], flags: {}, quests: {}, lore: {}, opened: {}, playTime: 0 });
  readyShown = {};
  G.p = newPlayer(); calc(); G.heal();
  enterMap('in_haram', null, { x: 4, y: 4 });
  G.respawn = { map: 'dawn', x: 6, y: 6 };
  G.mode = 'play';
  setTimeout(() => talk(PROLOGUE), 400);
}
export function save() {
  if (!G.p) return;
  const d = { name: G.name, look: G.look, lv: G.lv, exp: G.exp, gold: G.gold, inv: G.inv, eq: G.eq, skills: G.skills, flags: G.flags, quests: G.quests,
    lore: G.lore, opened: G.opened, map: G.mapId, x: G.p.x, y: G.p.y, hp: G.p.hp, mp: G.p.mp, respawn: G.respawn, playTime: G.playTime, at: Date.now() };
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(d)); } catch { /* 저장 불가 */ }
}
export function loadInfo() { try { return JSON.parse(localStorage.getItem(SAVE_KEY)); } catch { return null; } }
export function loadGame() {
  const d = loadInfo();
  if (!d) return false;
  Object.assign(G, { name: d.name, look: d.look, lv: d.lv, exp: d.exp, gold: d.gold, inv: d.inv, eq: d.eq, skills: d.skills, flags: d.flags, quests: d.quests,
    lore: d.lore || {}, opened: d.opened || {}, respawn: d.respawn, playTime: d.playTime || 0 });
  G.p = newPlayer(); calc(); G.p.hp = d.hp || G.st.maxHp; G.p.mp = d.mp ?? G.st.maxMp;
  enterMap(d.map, null, null);
  G.p.x = d.x; G.p.y = d.y;
  if (G.follower) { G.follower.x = d.x; G.follower.y = d.y; }
  G.mode = 'play';
  UI.toast(`${G.name}, 다시 만나서 반가워요!`);
  return true;
}
function respawnPoint() {
  const town = MAPS[G.mapId].type === 'interior' ? MAPS[G.mapId].parent : G.mapId;
  const m = getMap(town);
  if (MAPS[town].type !== 'town') return G.respawn;
  const d = m.exits.find(e => MAPS[e.to]?.type === 'interior');
  return { map: town, x: d ? d.ax : m.w >> 1, y: d ? d.ay : m.h >> 1 };
}

// ───────── 지도 이동 ─────────
let moving = false;
export async function go(to, at = null) {
  if (moving) return;
  moving = true; G.mode = 'fade';
  await UI.fade(1);
  const from = G.mapId;
  enterMap(to, from, at);
  await UI.fade(0);
  moving = false; G.mode = 'play';
  const ev = onEnter(to, G);
  if (ev) talk(ev);
}
export function enterMap(id, from, at) {
  const m = getMap(id);
  G.map = m; G.mapId = id;
  const a = at || arrival(m, from);
  G.p.x = a.x * 16 + 8; G.p.y = a.y * 16 + 12;
  G.mons = []; G.shots = []; G.drops = []; G.fx = []; G.texts = []; G.boss = null;
  G.npcs = m.npcs.filter(n => NPCS[n.id]).map(n => ({ id: n.id, d: NPCS[n.id], x: n.x * 16 + 8, y: n.y * 16 + 12, hx: n.x * 16 + 8, hy: n.y * 16 + 12, dir: 0, anim: 0, t: rand(1, 4), vx: 0, vy: 0, wander: MAPS[id].type !== 'interior' && !/shop|smith|gatekeep|guard|azra|dunbalin|ellen|kasim|fortune|lucky|merchant|silva|frozen|pilgrim|linacell|miner/.test(n.id) }));
  const def = MAPS[id];
  if (def.type === 'field') {
    for (let i = 0; i < def.count; i++) spawnMon(pick(def.mons), 150);
    for (const b of [m.boss, m.boss2]) if (b && !G.f('boss_' + b.id) && (!b.req || G.f(b.req))) {
      const mon = makeMon(b.id, b.x * 16 + 8, b.y * 16 + 12); mon.home = true; G.mons.push(mon);
    }
  }
  G.follower = G.f('lina_party') ? { x: G.p.x, y: G.p.y + 10, dir: 0, anim: 0, cd: 1, moving: false } : null;
  if (def.type === 'town') G.respawn = respawnPoint();
  music(m.bgm);
  UI.banner(m.name);
  G.respawnT = 6;
  save();
}

// ───────── 몬스터 ─────────
function makeMon(id, x, y) {
  const d = MONS[id];
  return { d, id, x, y, hp: d.hp, max: d.hp, dir: 0, anim: Math.random() * 4, vx: 0, vy: 0, kx: 0, ky: 0, t: rand(0, 2), cd: rand(1, 2.5), st: 'walk',
    hurtT: 0, frozen: 0, boss: !!d.boss, hw: d.boss ? 10 : 5, aggro: false, pat: -1, patT: 0, seed: Math.random() * 10, wx: 0, wy: 0, barT: 0 };
}
function spawnMon(id, minD = 200) {
  const m = G.map;
  if (!m.spawns.length) return;
  for (let k = 0; k < 20; k++) {
    const i = pick(m.spawns), x = (i % m.w) * 16 + 8, y = Math.floor(i / m.w) * 16 + 12;
    if (Math.hypot(x - G.p.x, y - G.p.y) < minD) continue;
    G.mons.push(makeMon(id, x, y));
    return;
  }
}

// ───────── 충돌 ─────────
function free(x, y, hw, isP) {
  const m = G.map, x0 = Math.floor((x - hw) / 16), x1 = Math.floor((x + hw - .01) / 16), y0 = Math.floor((y - 5) / 16), y1 = Math.floor((y + 1) / 16);
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) if (m.solidAt(tx, ty)) return false;
  if (isP) for (const n of G.npcs) if (visible(n) && Math.hypot(n.x - x, n.y - y) < 10 && Math.hypot(n.x - G.p.x, n.y - G.p.y) >= Math.hypot(n.x - x, n.y - y)) return false;
  return true;
}
function moveEnt(e, dx, dy, ghost = false, isP = false) {
  const hw = e.hw || 5;
  if (ghost) { e.x = clamp(e.x + dx, 8, G.map.w * 16 - 8); e.y = clamp(e.y + dy, 8, G.map.h * 16 - 4); return; }
  let bx = false, by = false;
  if (dx) { if (free(e.x + dx, e.y, hw, isP)) e.x += dx; else bx = true; }
  if (dy) { if (free(e.x, e.y + dy, hw, isP)) e.y += dy; else by = true; }
  // 모서리에 걸리면 살짝 밀어 주기
  if (isP && bx && !dy) for (const s of [4, -4]) if (free(e.x, e.y + s, hw, isP) && free(e.x + dx, e.y + s, hw, isP)) { e.y += Math.sign(s) * Math.min(1, Math.abs(dx)); break; }
  if (isP && by && !dx) for (const s of [4, -4]) if (free(e.x + s, e.y, hw, isP) && free(e.x + s, e.y + dy, hw, isP)) { e.x += Math.sign(s) * Math.min(1, Math.abs(dy)); break; }
  return bx || by;
}
export const visible = n => !n.d.show || n.d.show(G);

// ───────── 갱신 ─────────
let lockMsgT = 0;
export function update(dt) {
  G.time += dt; G.playTime += dt;
  for (const t of G.texts) { t.t -= dt; t.y -= 18 * dt; }
  G.texts = G.texts.filter(t => t.t > 0);
  for (const f of G.fx) { f.x += f.vx * dt; f.y += f.vy * dt; f.vy += (f.g || 0) * dt; f.life -= dt; }
  G.fx = G.fx.filter(f => f.life > 0);
  for (const [k, b] of G.bubbles) { b.t -= dt; if (b.t <= 0) G.bubbles.delete(k); }
  G.shake = Math.max(0, G.shake - dt * 20);
  if (G.mode !== 'play') return;
  updPlayer(dt);
  for (const n of G.npcs) updNpc(n, dt);
  for (const m of G.mons) updMon(m, dt);
  updShots(dt);
  updDrops(dt);
  if (G.follower) updFollower(dt);
  G.mons = G.mons.filter(m => !m.dead);
  // 몬스터 재생성
  const def = MAPS[G.mapId];
  if (def.type === 'field') {
    G.respawnT -= dt;
    if (G.respawnT <= 0) { G.respawnT = 7; if (G.mons.filter(m => !m.boss && !m.minion).length < def.count) spawnMon(pick(def.mons), 220); }
  }
  lockMsgT -= dt;
}

function updPlayer(dt) {
  const p = G.p, st = G.st;
  p.iT -= dt; p.atkT -= dt; p.swing -= dt; p.dashCd -= dt;
  for (const k in p.cd) p.cd[k] -= dt;
  p.mp = Math.min(st.maxMp, p.mp + dt * 1.2 * st.regen);
  const a = IN.axis();
  let sp = 74 * st.spd, vx = a.x * sp, vy = a.y * sp;
  if (p.dashT > 0) { p.dashT -= dt; vx = DX[p.dir] * 230; vy = DY[p.dir] * 230; if (a.x || a.y) { vx = a.x * 230; vy = a.y * 230; } }
  else if (p.atkT > .1) { vx *= .35; vy *= .35; }
  if ((a.x || a.y) && p.atkT <= .1) p.dir = Math.abs(a.x) > Math.abs(a.y) ? (a.x < 0 ? 1 : 2) : (a.y < 0 ? 3 : 0);
  p.moving = !!(a.x || a.y);
  if (p.moving) p.anim += dt * 9; else p.anim = 0;
  const ox = p.x, oy = p.y;
  moveEnt(p, (vx + p.kx) * dt, (vy + p.ky) * dt, false, true);
  p.kx *= Math.pow(.001, dt); p.ky *= Math.pow(.001, dt);
  if (p.dashT > 0 && Math.random() < .6) puff(p.x, p.y - 2, '#e8e0d0', 1);
  // 출구
  const tx = Math.floor(p.x / 16), ty = Math.floor((p.y - 3) / 16);
  for (const e of G.map.exits) {
    if (tx < e.x || ty < e.y || tx >= e.x + e.w || ty >= e.y + e.h) continue;
    if (e.req && !e.req(G)) {
      p.x = ox; p.y = oy;
      const back = { x: e.ax * 16 + 8 - p.x, y: e.ay * 16 + 12 - p.y }, l = Math.hypot(back.x, back.y) || 1;
      p.x += back.x / l * 4; p.y += back.y / l * 4;
      if (lockMsgT <= 0) { lockMsgT = 3; UI.toast('🔒 ' + e.lock); sfx('error'); }
    } else go(e.to);
    return;
  }
  // 행동
  if (IN.hit('atk')) attack();
  if (IN.hit('dash') && p.dashCd <= 0) { p.dashT = .17; p.dashCd = .55; sfx('dash'); }
  for (let i = 0; i < 6; i++) if (IN.hit('s' + (i + 1))) cast(SKILL_ORDER[i]);
  if (IN.hit('talk')) interact();
  // 보스 등장
  for (const m of G.mons) if (m.boss && !m.intro && dist(m, p) < 120) {
    m.intro = true; m.aggro = true; G.boss = m; music('boss');
    if (!G.f('met_' + m.id)) { G.set('met_' + m.id); talk(BOSS_INTRO[m.id]); }
  }
}

function attack() {
  const p = G.p;
  if (p.atkT > 0 || p.dashT > 0) return;
  if (!G.eq.weapon) { UI.toast('무기가 없다! 보른의 대장간에 가 보자.'); p.atkT = .5; return; }
  p.atkT = .3; p.swing = .16; sfx('swing');
  const hx = p.x + DX[p.dir] * 13, hy = p.y - 6 + DY[p.dir] * 11;
  for (const m of G.mons) if (Math.hypot(m.x - hx, m.y - (m.boss ? 14 : 6) - hy) < 15 + m.hw) dmgMon(m, G.st.atk, 1, p);
}

export function cast(id) {
  const p = G.p, s = SKILLS[id];
  if (!G.skills.includes(id)) { UI.toast('아직 배우지 않은 스킬이다.'); return; }
  if ((p.cd[id] || 0) > 0) return;
  if (p.mp < s.mp) { UI.toast('MP가 부족하다!'); sfx('error'); return; }
  p.mp -= s.mp; p.cd[id] = s.cd;
  const atk = G.st.atk, cx = p.x, cy = p.y - 7;
  if (id === 'fire') { G.shots.push({ k: 'fire', fr: 1, x: cx + DX[p.dir] * 6, y: cy + DY[p.dir] * 6, vx: DX[p.dir] * 180, vy: DY[p.dir] * 180, life: 1.1, dmg: atk * 1.4, r: 5 }); sfx('fire'); }
  if (id === 'heal') { p.hp = Math.min(G.st.maxHp, p.hp + Math.round(G.st.maxHp * .4)); burst(cx, cy, '#7dff8a', 22, 50); text('+' + Math.round(G.st.maxHp * .4), cx, cy - 10, '#7dff8a'); sfx('heal'); }
  if (id === 'quake') { G.shake = 8; sfx('quake'); ringFx(cx, cy + 6, 50, '#c8a46a'); for (const m of G.mons) if (Math.hypot(m.x - cx, m.y - cy) < 52 + m.hw) dmgMon(m, atk * 2.2, 2.2, p); }
  if (id === 'gale') { G.shots.push({ k: 'gale', fr: 1, x: cx, y: cy, vx: DX[p.dir] * 120, vy: DY[p.dir] * 120, life: 1.4, dmg: atk * 1.1, r: 10, hit: new Map() }); sfx('gale'); }
  if (id === 'frost') { sfx('frost'); ringFx(cx, cy, 80, '#bfe8ff'); burst(cx, cy, '#e0f8ff', 30, 90); for (const m of G.mons) if (Math.hypot(m.x - cx, m.y - cy) < 82) { dmgMon(m, atk * 1.3, .5, p); if (!m.dead) m.frozen = m.boss ? .9 : 2.8; } }
  if (id === 'star') {
    sfx('star'); G.flash = .6; G.shake = 6;
    for (const m of G.mons) if (Math.hypot(m.x - cx, m.y - cy) < 230) { dmgMon(m, atk * 3.6, 1.5, p); burst(m.x, m.y - 8, '#fff6a0', 10, 60); }
  }
}

function dmgMon(m, base, kb, src) {
  if (m.dead) return;
  const crit = Math.random() < .1;
  let d = Math.max(1, Math.round(base * rand(.88, 1.12) - m.d.def * .5));
  if (crit) d = Math.round(d * 1.6);
  m.hp -= d; m.hurtT = .12; m.aggro = true; m.barT = 3;
  const dx = m.x - src.x, dy = m.y - src.y, l = Math.hypot(dx, dy) || 1, k = (m.boss ? 25 : 150) * kb;
  m.kx = dx / l * k; m.ky = dy / l * k;
  text(crit ? d + '!' : d, m.x, m.y - (m.boss ? 30 : 18), crit ? '#ffd23f' : '#fff');
  burst(m.x, m.y - 6, '#fff', 4, 50);
  sfx('hit');
  if (m.hp <= 0) killMon(m);
}

function killMon(m) {
  m.dead = true;
  burst(m.x, m.y - 6, (m.d.c && m.d.c[0]) || '#ccc', m.boss ? 60 : 14, m.boss ? 120 : 60);
  sfx(m.boss ? 'boom' : 'die');
  if (m.minion) return;
  gainExp(m.d.exp);
  const gold = Math.round(m.d.gold * G.st.gold * rand(.8, 1.2));
  for (let i = 0; i < Math.min(8, Math.ceil(gold / 6)); i++) G.drops.push({ k: 'gold', v: Math.ceil(gold / Math.min(8, Math.ceil(gold / 6))), x: m.x, y: m.y - 4, vx: rand(-40, 40), vy: rand(-40, 40), t: 0 });
  for (const [it, ch] of m.d.drop) if (Math.random() < ch) G.drops.push({ k: 'item', id: it, x: m.x, y: m.y - 4, vx: rand(-30, 30), vy: rand(-30, 30), t: 0 });
  for (const [id, q] of Object.entries(G.quests)) if (q.s !== 3 && QUESTS[id].type === 'kill' && QUESTS[id].mon.includes(m.id)) { q.n++; questTick(); }
  if (m.boss) {
    G.set('boss_' + m.id); G.boss = null; G.shots = G.shots.filter(s => s.fr);
    for (const o of G.mons) if (o.minion) o.dead = true;
    music(G.map.bgm);
    setTimeout(() => { talk(bossDown(m.id, G)).then(() => save()); if (m.id === 'veil' && G.map.boss2) { const b = G.map.boss2; const n = makeMon(b.id, b.x * 16 + 8, b.y * 16 + 12); G.mons.push(n); } }, 700);
  }
}

export function gainExp(n) {
  G.exp += n;
  while (G.exp >= need(G.lv)) {
    G.exp -= need(G.lv); G.lv++; calc(); G.heal();
    UI.toast(`⭐ 레벨 업! Lv.${G.lv}`); sfx('level'); burst(G.p.x, G.p.y - 8, '#ffd23f', 30, 80);
    text('LEVEL UP!', G.p.x, G.p.y - 26, '#ffd23f');
  }
}

export function hurt(dmg, src) {
  const p = G.p;
  if (p.iT > 0 || p.dashT > 0 || G.mode !== 'play') return;
  const d = Math.max(1, Math.round(dmg * rand(.9, 1.1) - G.st.def * .5));
  p.hp -= d; p.iT = .9; G.shake = 5;
  text(d, p.x, p.y - 20, '#ff5a5a'); sfx('hurt');
  if (src) { const dx = p.x - src.x, dy = p.y - src.y, l = Math.hypot(dx, dy) || 1; p.kx = dx / l * 160; p.ky = dy / l * 160; }
  if (p.hp <= 0) die();
}
async function die() {
  G.p.hp = 0; G.mode = 'dead'; sfx('die');
  await UI.death();
  const lost = Math.floor(G.gold * .1); G.gold -= lost;
  G.p.hp = G.st.maxHp; G.p.mp = G.st.maxMp;
  const r = G.respawn || { map: 'dawn', x: 6, y: 6 };
  await go(r.map, { x: r.x, y: r.y });
  UI.toast(`정신을 차렸다… (${lost}G를 잃었다)`);
}

function updMon(m, dt) {
  const p = G.p, d = m.d;
  m.hurtT -= dt; m.barT -= dt; m.anim += dt * (d.ai === 'erratic' ? 10 : 5);
  if (m.frozen > 0) { m.frozen -= dt; moveEnt(m, m.kx * dt, m.ky * dt, d.ghost); m.kx *= .9; m.ky *= .9; return; }
  const dx = p.x - m.x, dy = p.y - m.y, dd = Math.hypot(dx, dy) || 1, ux = dx / dd, uy = dy / dd;
  if (!m.aggro && dd < (m.boss ? 110 : 95)) m.aggro = true;
  if (m.aggro && !m.boss && dd > 300) m.aggro = false;
  let vx = 0, vy = 0;
  const sp = d.spd;
  m.t -= dt; m.cd -= dt;
  const wander = () => { if (m.t <= 0) { m.t = rand(1, 3); const a = rand(0, 6.28), go = Math.random() < .6; m.wx = go ? Math.cos(a) : 0; m.wy = go ? Math.sin(a) : 0; } vx = m.wx * sp * .4; vy = m.wy * sp * .4; };
  const charge = (mult = 3.6) => {
    if (m.st === 'walk') { vx = ux * sp * .8; vy = uy * sp * .8; if (dd < 90 && m.cd <= 0) { m.st = 'wind'; m.t = .45; m.cx = ux; m.cy = uy; } }
    else if (m.st === 'wind') { m.shk = 1; if (m.t <= 0) { m.st = 'dash'; m.t = .38; m.shk = 0; } }
    else if (m.st === 'dash') { vx = m.cx * sp * mult; vy = m.cy * sp * mult; if (Math.random() < .5) puff(m.x, m.y, '#bbb', 1); if (m.t <= 0) { m.st = 'rest'; m.t = .5; m.cd = rand(1.2, 2); } }
    else if (m.t <= 0) m.st = 'walk';
  };
  if (!m.aggro) wander();
  else switch (d.ai) {
    case 'hop':
      if (m.t <= 0) { m.t = rand(.6, 1); m.hop = .28; const a = Math.atan2(dy, dx) + rand(-.4, .4); m.hx = Math.cos(a); m.hy = Math.sin(a); }
      if (m.hop > 0) { m.hop -= dt; vx = m.hx * sp * 2.2; vy = m.hy * sp * 2.2; }
      break;
    case 'chase': vx = ux * sp; vy = uy * sp; break;
    case 'erratic': { const w = Math.sin(G.time * 5 + m.seed) * 1.1; vx = (ux - uy * w) * sp; vy = (uy + ux * w) * sp; break; }
    case 'ranged': {
      const want = dd < 60 ? -1 : dd > 110 ? 1 : 0, s = Math.sin(m.seed + G.time * .8);
      vx = (ux * want - uy * s * .7) * sp; vy = (uy * want + ux * s * .7) * sp;
      if (m.cd <= 0 && dd < 190) { m.cd = rand(1.5, 2.3); bolt(m, Math.atan2(dy, dx), 95, d.atk * .8); sfx('shoot'); }
      break;
    }
    case 'charge': charge(); break;
    case 'boss': {
      if (m.patT <= 0 || m.pat < 0) { m.pat = (m.pat + 1) % d.pat.length; m.patT = m.hp < m.max / 2 ? 2.6 : 3.2; m.fired = 0; m.st = 'walk'; m.cd = .4; }
      m.patT -= dt;
      const P = d.pat[m.pat], rage = m.hp < m.max / 2, ang = Math.atan2(dy, dx);
      if (P === 'chase') { vx = ux * sp * 1.15; vy = uy * sp * 1.15; }
      if (P === 'charge') charge(4.2);
      if (P === 'burst' && m.cd <= 0) { m.cd = rage ? .75 : 1.1; const n = rage ? 16 : 12, o = Math.random(); for (let i = 0; i < n; i++) bolt(m, (i + o) / n * 6.283, 80, d.atk * .75); sfx('shoot'); }
      if (P === 'aim') { vx = ux * sp * .35; vy = uy * sp * .35; if (m.cd <= 0) { m.cd = rage ? .45 : .7; for (const o of rage ? [-.3, -.15, 0, .15, .3] : [-.2, 0, .2]) bolt(m, ang + o, 120, d.atk * .75); sfx('shoot'); } }
      if (P === 'spiral' && m.cd <= 0) { m.cd = rage ? .07 : .1; m.spin = (m.spin || 0) + .33; const arms = rage ? 3 : 2; for (let i = 0; i < arms; i++) bolt(m, m.spin + i * 6.283 / arms, 85, d.atk * .65); }
      if (P === 'summon') { vx = -ux * sp * .5; vy = -uy * sp * .5; if (!m.fired && G.mons.length < 28) { m.fired = 1; for (let i = 0; i < (rage ? 3 : 2); i++) { const a = rand(0, 6.28), mm = makeMon(d.minion, m.x + Math.cos(a) * 28, m.y + Math.sin(a) * 28); mm.aggro = true; mm.minion = true; if (free(mm.x, mm.y, 5)) G.mons.push(mm); } burst(m.x, m.y - 10, '#a060ff', 20, 70); } }
      if (P === 'ring' && m.cd <= 0) { m.cd = rage ? .9 : 1.3; G.shots.push({ k: 'ring', x: m.x, y: m.y - 4, r: 10, life: 2, dmg: d.atk * .9, col: d.bolt, done: false }); G.shake = 4; sfx('quake'); }
      if (P === 'mark' && m.cd <= 0) { m.cd = rage ? .3 : .45; G.shots.push({ k: 'mark', x: p.x + rand(-30, 30), y: p.y - 4 + rand(-30, 30), r: 16, life: .9, max: .9, dmg: d.atk * 1.1, col: d.bolt }); }
      break;
    }
  }
  m.moving = !!(vx || vy);
  if (Math.abs(vx) > Math.abs(vy)) m.dir = vx < 0 ? 1 : 2; else if (vy) m.dir = vy < 0 ? 3 : 0;
  if (vx) m.face = vx < 0 ? 1 : 0;
  moveEnt(m, (vx + m.kx) * dt, (vy + m.ky) * dt, d.ghost);
  const kd = Math.pow(.002, dt); m.kx *= kd; m.ky *= kd;
  if (dd < m.hw + 8 && m.hurtT < 0) hurt(d.atk, m);
}

function bolt(m, a, spd, dmg) {
  G.shots.push({ k: 'bolt', x: m.x, y: m.y - (m.boss ? 14 : 7), vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, life: 3.5, dmg, r: 3, col: m.d.bolt || '#f6a' });
}

function updShots(dt) {
  const p = G.p;
  for (const s of G.shots) {
    s.life -= dt;
    if (s.k === 'ring') { s.r += 95 * dt; if (!s.done && Math.abs(Math.hypot(p.x - s.x, p.y - 4 - s.y) - s.r) < 7) { s.done = true; hurt(s.dmg, s); } if (s.r > 150) s.life = 0; continue; }
    if (s.k === 'mark') { if (s.life <= 0) { burst(s.x, s.y, s.col, 10, 60); if (Math.hypot(p.x - s.x, p.y - 4 - s.y) < s.r) hurt(s.dmg, s); } continue; }
    s.x += s.vx * dt; s.y += s.vy * dt;
    if (s.k === 'fire' && Math.random() < .7) puff(s.x, s.y, Math.random() < .5 ? '#ffb020' : '#ff5a20', 1);
    if (s.k === 'gale' && Math.random() < .6) puff(s.x + rand(-6, 6), s.y + rand(-6, 6), '#e8fff8', 1);
    const tx = Math.floor(s.x / 16), ty = Math.floor((s.y + 6) / 16);
    const tt = tx < 0 || ty < 0 || tx >= G.map.w || ty >= G.map.h ? 5 : G.map.t[ty * G.map.w + tx];
    if (s.k !== 'gale' && solid(tt) && tt !== 3 && tt !== 17 && tt !== 39) { s.life = 0; if (s.k === 'fire') burst(s.x, s.y, '#ff8a2a', 8, 50); continue; }
    if (s.fr) {
      for (const m of G.mons) {
        if (m.dead || Math.hypot(m.x - s.x, m.y - (m.boss ? 14 : 6) - s.y) > s.r + m.hw + 2) continue;
        if (s.k === 'gale') { if ((s.hit.get(m) || 0) > G.time) continue; s.hit.set(m, G.time + .3); dmgMon(m, s.dmg, .6, s); continue; }
        dmgMon(m, s.dmg, s.k === 'arrow' ? .4 : 1, s); s.life = 0;
        if (s.k === 'fire') burst(s.x, s.y, '#ffb020', 10, 60);
        break;
      }
    } else if (Math.hypot(p.x - s.x, p.y - 7 - s.y) < s.r + 5) { hurt(s.dmg, s); s.life = 0; }
  }
  G.shots = G.shots.filter(s => s.life > 0);
}

function updDrops(dt) {
  const p = G.p;
  for (const d of G.drops) {
    d.t += dt;
    const dx = p.x - d.x, dy = p.y - 6 - d.y, l = Math.hypot(dx, dy);
    if (d.t > .4 && l < 48) { d.vx += dx / l * 600 * dt; d.vy += dy / l * 600 * dt; }
    d.vx *= Math.pow(.05, dt); d.vy *= Math.pow(.05, dt);
    d.x += d.vx * dt; d.y += d.vy * dt;
    if (d.t > .3 && l < 8) {
      d.got = true;
      if (d.k === 'gold') { G.gold += d.v; sfx('coin'); } else { G.give(d.id); sfx('item'); }
    }
  }
  G.drops = G.drops.filter(d => !d.got && d.t < 40);
}

function updNpc(n, dt) {
  n.anim = 0;
  if (!n.wander || !visible(n)) return;
  n.t -= dt;
  if (n.t <= 0) { n.t = rand(2, 5); const go = Math.random() < .5, a = rand(0, 6.28); n.vx = go ? Math.cos(a) * 18 : 0; n.vy = go ? Math.sin(a) * 18 : 0; }
  if (Math.hypot(n.x - n.hx, n.y - n.hy) > 20) { const a = Math.atan2(n.hy - n.y, n.hx - n.x); n.vx = Math.cos(a) * 18; n.vy = Math.sin(a) * 18; }
  if (n.vx || n.vy) {
    if (Math.hypot(n.x + n.vx * dt - G.p.x, n.y + n.vy * dt - G.p.y) < 12) { n.vx = n.vy = 0; return; }
    if (moveEnt(n, n.vx * dt, n.vy * dt)) { n.vx = -n.vx; n.vy = -n.vy; }
    n.anim = G.time * 8;
    n.dir = Math.abs(n.vx) > Math.abs(n.vy) ? (n.vx < 0 ? 1 : 2) : (n.vy < 0 ? 3 : 0);
  }
}

function updFollower(dt) {
  const f = G.follower, p = G.p;
  const back = { x: p.x - DX[p.dir] * 16, y: p.y - DY[p.dir] * 14 };
  const dx = back.x - f.x, dy = back.y - f.y, d = Math.hypot(dx, dy);
  if (d > 220) { f.x = p.x; f.y = p.y; }
  f.moving = d > 6;
  if (f.moving) {
    const sp = Math.min(d * 5, 95 * G.st.spd);
    f.x += dx / d * sp * dt; f.y += dy / d * sp * dt; f.anim += dt * 9;
    f.dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 1 : 2) : (dy < 0 ? 3 : 0);
  } else f.anim = 0;
  f.cd -= dt;
  if (f.cd <= 0) {
    let best = null, bd = 130;
    for (const m of G.mons) { const md = Math.hypot(m.x - f.x, m.y - f.y); if (md < bd && m.aggro) { bd = md; best = m; } }
    if (best) {
      f.cd = 1.2;
      const a = Math.atan2(best.y - (best.boss ? 14 : 6) - (f.y - 8), best.x - f.x);
      G.shots.push({ k: 'arrow', fr: 1, x: f.x, y: f.y - 8, vx: Math.cos(a) * 230, vy: Math.sin(a) * 230, life: 1, dmg: 4 + G.lv * 2.2, r: 3, a });
      f.dir = Math.abs(Math.cos(a)) > Math.abs(Math.sin(a)) ? (Math.cos(a) < 0 ? 1 : 2) : (Math.sin(a) < 0 ? 3 : 0);
    } else f.cd = .4;
  }
}

// ───────── 조사 / 대화 ─────────
export function nearNpc() {
  const p = G.p;
  let best = null, bd = 34;
  for (const n of G.npcs) {
    if (!visible(n)) continue;
    const dx = n.x - p.x, dy = n.y - p.y, d = Math.hypot(dx, dy);
    const facing = (dx * DX[p.dir] + dy * DY[p.dir]) / (d || 1);
    if (d < bd && (facing > .3 || d < 16)) { bd = d; best = n; }
  }
  return best;
}
function interact() {
  const p = G.p, n = nearNpc();
  if (n) {
    n.dir = Math.abs(p.x - n.x) > Math.abs(p.y - n.y) ? (p.x < n.x ? 1 : 2) : (p.y < n.y ? 3 : 0);
    sfx('talk');
    return talk([n.d.talk(G)]);
  }
  if (G.follower && Math.hypot(G.follower.x - p.x, G.follower.y - p.y) < 22) return talk(linaTalk(G.mapId, G));
  const tx = Math.floor((p.x + DX[p.dir] * 12) / 16), ty = Math.floor((p.y - 5 + DY[p.dir] * 12) / 16), m = G.map;
  const c = m.chests.find(c => c.x === tx && c.y === ty);
  if (c) {
    if (G.opened[c.key]) return talk(['빈 상자다.']);
    G.opened[c.key] = 1; sfx('open'); G.give(c.item);
    return talk([`상자를 열었다! ${ITEMS[c.item].icon} ${ITEMS[c.item].name}을(를) 얻었다.`]);
  }
  const s = m.signs.find(s => s.x === tx && s.y === ty);
  if (s) return s.lore ? readLore(s.lore) : talk(s.text.split('\n'));
  const i = ty * m.w + tx;
  if (m.books.has(i)) return readLore(m.books.get(i));
  if (m.t[i] === 25) return talk(['먼지 쌓인 책들이 빼곡히 꽂혀 있다.']);
}
function readLore(id) {
  const [title, body] = LORE[id];
  if (!G.lore[id]) { G.lore[id] = 1; UI.toast('📖 기록 추가: ' + title); }
  return talk([`『${title}』`, ...sub(body).split('\n\n')]);
}

// ───────── 엔딩 ─────────
async function ending() {
  const i = await UI.choose(['별이 된다 — 다섯 조각을 이어 별의 심장을 되살린다', '사람으로 남는다 — 네 조각으로 백 년의 봉인을 건다']);
  const k = i === 0 ? 'star' : 'human';
  G.set('end_' + k); G.set('ch', 13);
  music('ending');
  await runList(ENDINGS[k]);
  UI.hideDialog();
  await UI.credits(CREDITS.map(sub));
  G.give('heart');
  G.mode = 'play';
  await go('dawn', { x: 23, y: 8 });
  save();
}

// ───────── 이펙트 ─────────
export function text(s, x, y, col = '#fff') { G.texts.push({ s: String(s), x, y, col, t: .9 }); }
export function puff(x, y, col, n = 1) { for (let i = 0; i < n; i++) G.fx.push({ x, y, vx: rand(-10, 10), vy: rand(-20, -5), life: rand(.2, .5), col, s: 1 }); }
export function burst(x, y, col, n = 10, sp = 60) { for (let i = 0; i < n; i++) { const a = rand(0, 6.28), v = rand(sp * .3, sp); G.fx.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(.3, .7), col, s: Math.random() < .3 ? 2 : 1 }); } }
function ringFx(x, y, r, col) { for (let i = 0; i < 28; i++) { const a = i / 28 * 6.283; G.fx.push({ x: x + Math.cos(a) * 6, y: y + Math.sin(a) * 6, vx: Math.cos(a) * r * 2.4, vy: Math.sin(a) * r * 2.4, life: .4, col, s: 2 }); } }

// 아이템 사용 / 장비 (메뉴에서 호출)
export function useItem(id) {
  const it = ITEMS[id];
  if (!G.has(id)) return;
  if (it.type === 'use') {
    if (it.hp && G.p.hp >= G.st.maxHp && (!it.mp || G.p.mp >= G.st.maxMp)) { UI.toast('이미 가득 차 있다.'); return; }
    G.take(id);
    if (it.hp) G.p.hp = Math.min(G.st.maxHp, G.p.hp + it.hp);
    if (it.mp) G.p.mp = Math.min(G.st.maxMp, G.p.mp + it.mp);
    sfx('heal'); burst(G.p.x, G.p.y - 8, '#7dff8a', 12, 40);
  } else if (['weapon', 'armor', 'acc'].includes(it.type)) { G.equip(id); sfx('item'); }
}
