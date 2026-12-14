// 던전: 타일, 방 템플릿을 이어 붙인 층 생성, 시야(FOV), 추적 흐름장, 충돌
import { ROOM_IDX } from './content.js';
import { ri, pick, chance } from './core.js';

export const TS = 32;
export const TILE = { VOID: 0, FLOOR: 1, WALL: 2, PILLAR: 3, WATER: 4, LAVA: 5, SPIKES: 6, PIT: 7, GRASS: 8, BRAZIER: 9, RUBBLE: 10, STAIRS: 11, CARPET: 12 };
const T = TILE;
const CH = { '#': T.WALL, '.': T.FLOOR, ',': T.GRASS, r: T.RUBBLE, P: T.PILLAR, '~': T.WATER, L: T.LAVA, '^': T.SPIKES, O: T.PIT, T: T.BRAZIER, '=': T.CARPET };
const MARK = { E: 'enemy', C: 'chest', B: 'barrel', X: 'xbarrel', S: 'shrine', K: 'shop', H: 'boss', '@': 'start', Q: 'lore' };

const flag = list => { const a = new Uint8Array(16); for (const t of list) a[t] = 1; return a; };
export const OPAQUE = flag([T.VOID, T.WALL, T.PILLAR]);
export const SOLID_P = flag([T.VOID, T.WALL, T.PILLAR, T.BRAZIER, T.PIT]);
export const SOLID_DASH = flag([T.VOID, T.WALL, T.PILLAR, T.BRAZIER]);
export const SOLID_E = flag([T.VOID, T.WALL, T.PILLAR, T.BRAZIER, T.PIT, T.LAVA]);
export const SOLID_PROJ = flag([T.VOID, T.WALL, T.PILLAR, T.BRAZIER]);
export const WALK = flag([T.FLOOR, T.GRASS, T.RUBBLE, T.CARPET, T.WATER, T.SPIKES, T.STAIRS]);

export class Level {
  constructor(w, h) {
    this.w = w; this.h = h;
    const n = w * h;
    this.tiles = new Uint8Array(n);
    this.seen = new Uint8Array(n);
    this.vis = new Uint8Array(n);
    this.noise = new Uint8Array(n).map(() => (Math.random() * 256) | 0);
    this.room = new Int16Array(n).fill(-1);
    this.flow = new Int16Array(n);
    this.flowTag = new Uint32Array(n);
    this.tag = 0;
    this.queue = new Int32Array(n);
    this.rooms = [];
    this.spawns = [];
    this.lights = [];
    this.visList = [];
    this.dirty = true;
  }
  get(x, y) { return x < 0 || y < 0 || x >= this.w || y >= this.h ? T.VOID : this.tiles[y * this.w + x]; }
  set(x, y, t) { if (x >= 0 && y >= 0 && x < this.w && y < this.h) { this.tiles[y * this.w + x] = t; this.dirty = true; } }
  at(px, py) { return this.get(Math.floor(px / TS), Math.floor(py / TS)); }
}

function pickTemplate(type, biome) {
  const by = ROOM_IDX[type] || {};
  const pool = chance(0.7) && by[biome]?.length ? by[biome] : [...(by[biome] || []), ...(by.any || [])];
  return pick(pool.length ? pool : Object.values(by).flat());
}

function overlaps(rooms, x, y, w, h, gap = 2) {
  for (const r of rooms) if (x < r.x + r.w + gap && x + w + gap > r.x && y < r.y + r.h + gap && y + h + gap > r.y) return true;
  return false;
}

function stamp(L, tpl, ox, oy, idx) {
  let best = null, bd = 1e9;
  const cx = tpl.w / 2, cy = tpl.h / 2, marks = [];
  for (let y = 0; y < tpl.h; y++) {
    const row = tpl.m[y];
    for (let x = 0; x < tpl.w; x++) {
      const c = row[x];
      if (c === ' ') continue;
      const tx = ox + x, ty = oy + y;
      let t = CH[c];
      if (t === undefined) {
        t = c === 'S' || c === 'K' ? T.CARPET : T.FLOOR;
        marks.push({ type: MARK[c], x: tx, y: ty, room: idx });
      }
      L.set(tx, ty, t);
      if (t !== T.WALL) L.room[ty * L.w + tx] = idx;
      if (WALK[t]) {
        const d = Math.abs(x - cx) + Math.abs(y - cy);
        if (d < bd) { bd = d; best = [tx, ty]; }
      }
    }
  }
  L.spawns.push(...marks);
  return best;
}

function carve(L, ax, ay, bx, by) {
  const w = chance(0.25) ? 3 : 2;
  const pts = [];
  const hf = chance(0.5);
  const sx = Math.sign(bx - ax) || 1, sy = Math.sign(by - ay) || 1;
  if (hf) { for (let x = ax; x !== bx + sx; x += sx) pts.push([x, ay]); for (let y = ay; y !== by + sy; y += sy) pts.push([bx, y]); }
  else { for (let y = ay; y !== by + sy; y += sy) pts.push([ax, y]); for (let x = ax; x !== bx + sx; x += sx) pts.push([x, by]); }
  const o = -Math.floor((w - 1) / 2);
  for (const [x, y] of pts) for (let dy = 0; dy < w; dy++) for (let dx = 0; dx < w; dx++) {
    const t = L.get(x + dx + o, y + dy + o);
    if (t === T.VOID || t === T.WALL || t === T.PILLAR || t === T.LAVA || t === T.PIT || t === T.BRAZIER || t === T.SPIKES) L.set(x + dx + o, y + dy + o, T.FLOOR);
  }
}

export function generateLevel(info) {
  for (let i = 0; i < 30; i++) {
    const L = tryGenerate(info);
    if (L) return L;
  }
  throw new Error('층 생성 실패');
}

function tryGenerate(info) {
  const size = 92 + Math.min(44, info.floor * 2);
  const L = new Level(size, size);
  const want = [];
  if (info.boss) want.push('boss');
  want.push('start');
  const nCombat = 7 + Math.min(9, Math.floor(info.floor / 2)) + ri(0, 2);
  for (let i = 0; i < nCombat; i++) want.push('combat');
  want.push('treasure');
  if (chance(0.5)) want.push('treasure');
  if (info.shop) want.push('shop');
  if (chance(0.65)) want.push('shrine');
  want.push('lore');
  if (chance(0.4)) want.push('lore');

  for (const type of want) {
    const tpl = pickTemplate(type, info.biome);
    let pos = null;
    if (type === 'start' && L.rooms.length) {
      // 보스 방에서 가장 먼 위치
      let bestD = -1;
      const b = L.rooms[0];
      for (let k = 0; k < 80; k++) {
        const x = ri(2, size - tpl.w - 2), y = ri(2, size - tpl.h - 2);
        if (overlaps(L.rooms, x, y, tpl.w, tpl.h)) continue;
        const d = Math.hypot(x - b.x, y - b.y);
        if (d > bestD) { bestD = d; pos = [x, y]; }
      }
    } else {
      for (let k = 0; k < 250 && !pos; k++) {
        const x = ri(2, size - tpl.w - 2), y = ri(2, size - tpl.h - 2);
        if (!overlaps(L.rooms, x, y, tpl.w, tpl.h)) pos = [x, y];
      }
    }
    if (!pos) { if (type === 'combat' || type === 'treasure' || type === 'lore') continue; return null; }
    const idx = L.rooms.length;
    const room = { x: pos[0], y: pos[1], w: tpl.w, h: tpl.h, type, tpl: tpl.id, idx, cleared: false };
    L.rooms.push(room);
    const a = stamp(L, tpl, pos[0], pos[1], idx);
    if (!a) return null;
    room.ax = a[0]; room.ay = a[1];
  }

  // 최소 신장 트리 + 여분 연결로 통로를 판다
  const R = L.rooms, inTree = [0], rest = R.slice(1).map(r => r.idx), edges = [];
  while (rest.length) {
    let best = null, bd = 1e9;
    for (const i of inTree) for (const j of rest) {
      const d = Math.hypot(R[i].ax - R[j].ax, R[i].ay - R[j].ay);
      if (d < bd) { bd = d; best = [i, j]; }
    }
    edges.push(best);
    inTree.push(best[1]);
    rest.splice(rest.indexOf(best[1]), 1);
  }
  for (const r of R) if (chance(0.3)) {
    const other = R.filter(o => o !== r).sort((a, b) => Math.hypot(a.ax - r.ax, a.ay - r.ay) - Math.hypot(b.ax - r.ax, b.ay - r.ay))[1];
    if (other) edges.push([r.idx, other.idx]);
  }
  for (const [i, j] of edges) carve(L, R[i].ax, R[i].ay, R[j].ax, R[j].ay);

  // 바닥 주변 공백을 벽으로
  for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {
    if (L.get(x, y) !== T.VOID) continue;
    let near = false;
    for (let dy = -1; dy <= 1 && !near; dy++) for (let dx = -1; dx <= 1; dx++) {
      const t = L.get(x + dx, y + dy);
      if (t !== T.VOID && t !== T.WALL) { near = true; break; }
    }
    if (near) L.set(x, y, T.WALL);
  }

  const start = R.find(r => r.type === 'start');
  if (!start) return null;
  L.start = start;
  // 도달성 검사 + 거리
  const dist = bfs(L, start.ax, start.ay, WALK_OR_LAVA);
  for (const r of R) if (dist[r.ay * L.w + r.ax] < 0) return null;
  if (info.boss) {
    L.bossRoom = R.find(r => r.type === 'boss');
    if (!L.bossRoom) return null;
  } else {
    let far = null, fd = -1;
    for (const r of R) if (r.type === 'combat') { const d = dist[r.ay * L.w + r.ax]; if (d > fd) { fd = d; far = r; } }
    if (!far) return null;
    L.set(far.ax, far.ay, T.STAIRS);
    L.stairs = { x: far.ax, y: far.ay };
  }
  for (let i = 0; i < L.tiles.length; i++) if (L.tiles[i] === T.BRAZIER) L.lights.push({ x: (i % L.w) * TS + TS / 2, y: Math.floor(i / L.w) * TS + TS / 2, r: 5, c: [255, 170, 80] });
  return L;
}

const WALK_OR_LAVA = flag([T.FLOOR, T.GRASS, T.RUBBLE, T.CARPET, T.WATER, T.SPIKES, T.STAIRS, T.LAVA]);
function bfs(L, sx, sy, pass) {
  const d = new Int32Array(L.w * L.h).fill(-1), q = L.queue;
  let h = 0, t = 0;
  d[sy * L.w + sx] = 0; q[t++] = sy * L.w + sx;
  while (h < t) {
    const i = q[h++], x = i % L.w, y = (i / L.w) | 0;
    for (const [dx, dy] of DIR4) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= L.w || ny >= L.h) continue;
      const j = ny * L.w + nx;
      if (d[j] < 0 && pass[L.tiles[j]]) { d[j] = d[i] + 1; q[t++] = j; }
    }
  }
  return d;
}
const DIR4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const DIR8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

// ───────────── 시야: 등불 반경 안에서 브레젠험 시선 검사 ─────────────
function losTiles(L, x0, y0, x1, y1) {
  let dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1, err = dx + dy;
  let x = x0, y = y0;
  while (true) {
    if (x === x1 && y === y1) return true;
    if ((x !== x0 || y !== y0) && OPAQUE[L.get(x, y)]) return false;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x += sx; }
    if (e2 <= dx) { err += dx; y += sy; }
  }
}
export function computeFov(L, px, py, radius) {
  for (const i of L.visList) L.vis[i] = 0;
  L.visList.length = 0;
  const r = Math.ceil(radius), r2 = radius * radius;
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (dx * dx + dy * dy > r2) continue;
    const x = px + dx, y = py + dy;
    if (x < 0 || y < 0 || x >= L.w || y >= L.h) continue;
    if (losTiles(L, px, py, x, y) || losTiles(L, x, y, px, py)) {
      const i = y * L.w + x;
      L.vis[i] = 1; L.seen[i] = 1; L.visList.push(i);
    }
  }
}

// 픽셀 좌표 두 점 사이 시선이 트였는지
export function lineClear(L, x0, y0, x1, y1, solid = OPAQUE) {
  const d = Math.hypot(x1 - x0, y1 - y0), n = Math.ceil(d / 12);
  for (let i = 1; i < n; i++) {
    const t = i / n;
    if (solid[L.at(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t)]) return false;
  }
  return true;
}

// ───────────── 추적 흐름장: 플레이어로부터 BFS 거리 ─────────────
export function computeFlow(L, sx, sy, maxD = 30) {
  L.tag++;
  const q = L.queue, tag = L.tag;
  let h = 0, t = 0;
  const s = sy * L.w + sx;
  L.flow[s] = 0; L.flowTag[s] = tag; q[t++] = s;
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
// 흐름장을 따라 다음 칸 중심 좌표를 돌려준다 (없으면 null)
export function flowStep(L, px, py) {
  const x = Math.floor(px / TS), y = Math.floor(py / TS);
  const i = y * L.w + x;
  if (L.flowTag[i] !== L.tag) return null;
  let best = null, bd = L.flow[i];
  for (const [dx, dy] of DIR8) {
    const nx = x + dx, ny = y + dy, j = ny * L.w + nx;
    if (nx < 0 || ny < 0 || nx >= L.w || ny >= L.h || L.flowTag[j] !== L.tag) continue;
    if (dx && dy && (SOLID_E[L.get(x + dx, y)] || SOLID_E[L.get(x, y + dy)])) continue;
    if (L.flow[j] < bd) { bd = L.flow[j]; best = [nx, ny]; }
  }
  return best ? { x: best[0] * TS + TS / 2, y: best[1] * TS + TS / 2 } : null;
}

// ───────────── 원 vs 타일 충돌 ─────────────
function resolve(L, e, solid) {
  const r = e.r;
  const x0 = Math.floor((e.x - r) / TS), x1 = Math.floor((e.x + r) / TS);
  const y0 = Math.floor((e.y - r) / TS), y1 = Math.floor((e.y + r) / TS);
  let hit = false;
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
    if (!solid[L.get(tx, ty)]) continue;
    const cx = Math.max(tx * TS, Math.min(e.x, tx * TS + TS));
    const cy = Math.max(ty * TS, Math.min(e.y, ty * TS + TS));
    const dx = e.x - cx, dy = e.y - cy, dd = dx * dx + dy * dy;
    if (dd >= r * r) continue;
    hit = true;
    if (dd > 1e-6) {
      const d = Math.sqrt(dd), push = r - d;
      e.x += (dx / d) * push; e.y += (dy / d) * push;
    } else {
      // 중심이 타일 안: 가장 가까운 면으로 밀어냄
      const l = e.x - tx * TS, rr = tx * TS + TS - e.x, t = e.y - ty * TS, b = ty * TS + TS - e.y;
      const m = Math.min(l, rr, t, b);
      if (m === l) e.x = tx * TS - r; else if (m === rr) e.x = tx * TS + TS + r; else if (m === t) e.y = ty * TS - r; else e.y = ty * TS + TS + r;
    }
  }
  return hit;
}
export function moveBody(L, e, dx, dy, solid) {
  let hit = false;
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 10));
  for (let s = 0; s < steps; s++) {
    e.x += dx / steps; if (resolve(L, e, solid)) hit = true;
    e.y += dy / steps; if (resolve(L, e, solid)) hit = true;
  }
  return hit;
}

// 방 안의 임의 바닥 칸 (적 추가 배치용)
export function randomFloorIn(L, room, solid = SOLID_E) {
  for (let k = 0; k < 60; k++) {
    const x = ri(room.x, room.x + room.w - 1), y = ri(room.y, room.y + room.h - 1);
    const t = L.get(x, y);
    if (!solid[t] && t !== T.SPIKES && L.room[y * L.w + x] === room.idx) return { x: x * TS + TS / 2, y: y * TS + TS / 2 };
  }
  return null;
}
export function nearFloor(L, px, py, rad, solid = SOLID_E) {
  for (let k = 0; k < 40; k++) {
    const a = Math.random() * Math.PI * 2, d = Math.random() * rad;
    const x = px + Math.cos(a) * d, y = py + Math.sin(a) * d;
    const tx = Math.floor(x / TS), ty = Math.floor(y / TS);
    if (!solid[L.get(tx, ty)] && !solid[L.get(tx + 1, ty)] && !solid[L.get(tx - 1, ty)] && !solid[L.get(tx, ty + 1)] && !solid[L.get(tx, ty - 1)]) return { x: tx * TS + TS / 2, y: ty * TS + TS / 2 };
  }
  return null;
}
