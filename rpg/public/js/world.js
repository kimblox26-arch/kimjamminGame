// 지도 생성: 마을(ASCII), 실내(방 생성기), 필드(절차 생성)
import { MAPS } from './data/maps.js';
import { T, solid } from './tiles.js';
import { rng, noise, hash } from './util.js';

const built = new Map();
export function getMap(id) {
  if (!built.has(id)) {
    const def = MAPS[id];
    const m = def.type === 'town' ? buildTown(def) : def.type === 'interior' ? buildInterior(def) : buildField(def);
    Object.assign(m, { id, def, name: def.name, bgm: def.bgm || MAPS[def.parent]?.bgm || 'town', dark: def.dark || 0, weather: def.weather || null });
    m.solidAt = (tx, ty) => tx < 0 || ty < 0 || tx >= m.w || ty >= m.h || solid(m.t[ty * m.w + tx]) || m.block.has(ty * m.w + tx);
    built.set(id, m);
  }
  return built.get(id);
}

const LEG = { ',': T.FLOWER, '"': T.TALL, '=': T.PATH, '~': T.WATER, T: T.TREE, B: T.BUSH, '#': T.WALL, r: T.ROOF, R: T.ROOF2, h: T.HWALL, w: T.WINDOW,
  D: T.DOOR, f: T.FENCE, o: T.STONE, F: T.FOUNTAIN, b: T.BRIDGE, '*': T.SNOW, P: T.PINE, C: T.CACTUS, k: T.ROCK, X: T.SANDWALL, i: T.ICE, p: T.PALM, s: T.SAND, '>': T.PATH };

function empty(w, h, base) {
  return { w, h, base, t: new Uint8Array(w * h).fill(base), exits: [], npcs: [], chests: [], signs: [], books: new Map(), block: new Set(), spawns: [] };
}

function buildTown(def) {
  const rows = def.ascii, h = rows.length, w = rows[0].length, base = T[def.base];
  const m = empty(w, h, base);
  let di = 0, si = 0, ci = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const ch = rows[y][x] || '.', i = y * w + x;
    if (/[0-9]/.test(ch)) { m.npcs.push({ id: def.marks[ch], x, y }); continue; }
    if (ch === '?') { m.signs.push({ x, y, text: def.signs[si++] }); m.block.add(i); continue; }
    if (ch === '$') { m.chests.push({ x, y, item: def.chests[ci], key: def.id + ':' + ci++ }); m.block.add(i); continue; }
    if (LEG[ch] !== undefined) m.t[i] = LEG[ch];
    if (ch === 'D') m.exits.push({ x, y, w: 1, h: 1, to: def.doors[di++], ax: x, ay: y + 1 });
  }
  // '>' 묶음 = 가장자리 출구
  const seen = new Uint8Array(w * h);
  let gi = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (rows[y][x] !== '>' || seen[y * w + x]) continue;
    const st = [[x, y]], cells = [];
    seen[y * w + x] = 1;
    while (st.length) {
      const [cx, cy] = st.pop(); cells.push([cx, cy]);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx, ny = cy + dy;
        if (nx >= 0 && ny >= 0 && nx < w && ny < h && !seen[ny * w + nx] && rows[ny][nx] === '>') { seen[ny * w + nx] = 1; st.push([nx, ny]); }
      }
    }
    const xs = cells.map(c => c[0]), ys = cells.map(c => c[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const mx = Math.round((x0 + x1) / 2), my = Math.round((y0 + y1) / 2);
    const [ix, iy] = y0 === 0 ? [0, 2] : y1 === h - 1 ? [0, -2] : x0 === 0 ? [2, 0] : [-2, 0];
    m.exits.push({ x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1, to: def.exitTo[gi], req: def.exitReq?.[gi], lock: def.exitLock?.[gi], ax: mx + ix, ay: my + iy });
    gi++;
  }
  return m;
}

function buildInterior(def) {
  const { w, h, kind } = def;
  const floor = kind === 'temple' || kind === 'hall' ? T.STONE : T.WOOD;
  const m = empty(w, h, floor);
  const set = (x, y, id) => { m.t[y * w + x] = id; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (y < 2 || x === 0 || x === w - 1 || y === h - 1) set(x, y, T.HWALL);
  for (let x = 2; x < w - 2; x += 3) set(x, 1, T.WINDOW);
  for (const [id, x, y] of def.npcs || []) m.npcs.push({ id, x, y });
  const dx = Math.floor(w / 2);
  set(dx, h - 1, T.DOOR);
  m.exits.push({ x: dx, y: h - 1, w: 1, h: 1, to: def.parent, ax: dx, ay: h - 2 });
  (def.books || []).forEach((b, i) => { const x = 1 + i * 2 + (i * 2 + 1 >= dx ? 1 : 0); set(x, 1, T.SHELF); m.books.set(1 * w + x, b); });
  for (let x = 1 + (def.books || []).length * 2; x < w - 1; x += 4) if (m.t[w + x] === T.HWALL && x !== dx) set(x, 1, T.SHELF);
  if (kind === 'house') { set(w - 2, 2, T.BED); set(w - 3, h - 3, T.TABLE); for (let y = 3; y < h - 1; y++) set(dx, y, T.CARPET); }
  if (kind === 'shop' || kind === 'smith') { for (let x = 2; x < w - 2; x++) set(x, 3, T.COUNTER); set(w - 2, 2, kind === 'smith' ? T.TABLE : T.SHELF); if (kind === 'shop') { set(1, h - 2, T.BED); set(1, h - 3, T.BED); } }
  if (kind === 'temple') { for (let y = 3; y < h - 1; y++) set(dx, y, T.CARPET); set(dx, 2, T.ALTAR); set(1, 2, T.TORCH); set(w - 2, 2, T.TORCH); }
  if (kind === 'hall') { for (let y = 2; y < h - 1; y++) set(dx, y, T.CARPET); set(2, 2, T.TORCH); set(w - 3, 2, T.TORCH); for (let y = 4; y < h - 2; y += 2) { set(2, y, T.TABLE); set(w - 3, y, T.TABLE); } }
  return m;
}

const B = {
  forest: { base: T.GRASS, alt: [T.FLOWER, T.TALL, T.TALL], obs: [T.TREE, T.TREE, T.TREE, T.BUSH], water: T.WATER, border: T.TREE, path: T.PATH, dens: .42, wet: .26 },
  deep: { base: T.GRASS, alt: [T.TALL], obs: [T.TREE, T.TREE, T.DEADTREE, T.BUSH], water: T.WATER, border: T.TREE, path: T.PATH, dens: .46, wet: .22 },
  hills: { base: T.GRASS, alt: [T.TALL, T.FLOWER], obs: [T.ROCK, T.ROCK, T.TREE], water: T.WATER, border: T.ROCK, path: T.PATH, dens: .36, wet: .18 },
  cave: { base: T.CAVE, alt: [], obs: [T.ROCK, T.ROCK, T.CRYSTAL], water: T.WATER, border: T.ROCK, path: T.STONE, dens: .48, wet: .14 },
  desert: { base: T.SAND, alt: [], obs: [T.CACTUS, T.ROCK, T.RUIN, T.CACTUS, T.PALM], water: T.WATER, border: T.SANDWALL, path: T.PATH, dens: .26, wet: .1 },
  ruins: { base: T.SAND, alt: [], obs: [T.SANDWALL, T.SANDWALL, T.RUIN], water: T.VOID, border: T.SANDWALL, path: T.STONE, dens: .46, wet: .14 },
  snow: { base: T.SNOW, alt: [], obs: [T.PINE, T.PINE, T.ROCK], water: T.ICE, border: T.PINE, path: T.PATH, dens: .38, wet: .24 },
  peak: { base: T.SNOW, alt: [T.ICE], obs: [T.ROCK, T.PINE, T.CRYSTAL], water: T.ICE, border: T.ROCK, path: T.PATH, dens: .44, wet: .22 },
  waste: { base: T.WASTE, alt: [], obs: [T.DEADTREE, T.ROCK, T.ROCK], water: T.LAVA, border: T.ROCK, path: T.STONE, dens: .34, wet: .2 },
  castle: { base: T.DARK, alt: [], obs: [T.DWALL, T.DWALL, T.DWALL, T.DWALL, T.DWALL, T.TORCH], water: T.VOID, border: T.DWALL, path: T.CARPET, dens: .46, wet: .16 },
};

function buildField(def) {
  const bi = B[def.biome], { w, h, seed } = def, R = rng(seed);
  const m = empty(w, h, bi.base);
  const n1 = noise(seed, 5), n2 = noise(seed + 99, 8), n3 = noise(seed + 7, 2.5);
  const I = (x, y) => y * w + x;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let id = bi.base;
    const a = n1(x, y) * .65 + n3(x, y) * .35, b = n2(x, y);
    if (x < 2 || y < 2 || x >= w - 2 || y >= h - 2) id = bi.border;
    else if (b < bi.wet) id = bi.water;
    else if (a > 1 - bi.dens) id = bi.obs[Math.floor(hash(x, y, seed) * bi.obs.length)];
    else if (bi.alt.length && hash(x, y, seed + 1) < .14) id = bi.alt[Math.floor(hash(y, x, seed) * bi.alt.length)];
    m.t[I(x, y)] = id;
  }
  const inb = (x, y) => x >= 2 && y >= 2 && x < w - 2 && y < h - 2;
  const setPath = (x, y) => {
    if (!inb(x, y)) return;
    const i = I(x, y), id = m.t[i];
    m.t[i] = id === T.WATER ? T.BRIDGE : bi.path;
  };
  const clear = (cx, cy, r, id = bi.base) => {
    for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++)
      if (inb(x, y) && (x - cx) ** 2 + (y - cy) ** 2 <= r * r + r) { const i = I(x, y); if (solid(m.t[i]) || m.t[i] === bi.water) m.t[i] = id; }
  };
  const carve = (a, b) => {
    let x = a.x, y = a.y, g = 0;
    while ((x !== b.x || y !== b.y) && g++ < 3000) {
      const ddx = b.x - x, ddy = b.y - y;
      if (R() < .22) { if (Math.abs(ddx) > Math.abs(ddy)) y += R() < .5 ? 1 : -1; else x += R() < .5 ? 1 : -1; }
      else if (ddx && (!ddy || R() < Math.abs(ddx) / (Math.abs(ddx) + Math.abs(ddy)))) x += Math.sign(ddx);
      else y += Math.sign(ddy);
      x = Math.max(2, Math.min(w - 4, x)); y = Math.max(2, Math.min(h - 4, y));
      setPath(x, y); setPath(x + 1, y); setPath(x, y + 1); setPath(x + 1, y + 1);
    }
  };
  const hub = { x: w >> 1, y: h >> 1 };
  const sidePt = (side, at = .5, inset = 3) => {
    if (side === 'N') return { x: Math.round(at * w), y: inset };
    if (side === 'S') return { x: Math.round(at * w), y: h - 1 - inset };
    if (side === 'W') return { x: inset, y: Math.round(at * h) };
    if (side === 'E') return { x: w - 1 - inset, y: Math.round(at * h) };
    return { ...hub };
  };
  const arr = {};
  for (const e of def.exits) {
    const p = sidePt(e.side, e.at, 3);
    p.x = Math.max(4, Math.min(w - 5, p.x)); p.y = Math.max(4, Math.min(h - 5, p.y));
    const vert = e.side === 'N' || e.side === 'S';
    let rect;
    if (vert) {
      const y0 = e.side === 'N' ? 0 : h - 1;
      for (let x = p.x - 1; x <= p.x + 1; x++) for (let y = 0; y < 3; y++) m.t[I(x, e.side === 'N' ? y : h - 1 - y)] = bi.path;
      rect = { x: p.x - 1, y: y0, w: 3, h: 1 };
    } else {
      const x0 = e.side === 'W' ? 0 : w - 1;
      for (let y = p.y - 1; y <= p.y + 1; y++) for (let x = 0; x < 3; x++) m.t[I(e.side === 'W' ? x : w - 1 - x, y)] = bi.path;
      rect = { x: x0, y: p.y - 1, w: 1, h: 3 };
    }
    clear(p.x, p.y, 2);
    m.exits.push({ ...rect, to: e.to, req: e.req, lock: e.lock, ax: p.x, ay: p.y });
    arr[e.side] = p;
  }
  clear(hub.x, hub.y, 3);
  for (const p of Object.values(arr)) carve(p, hub);
  const bossPt = b => { const p = b.side === 'C' ? { ...hub } : sidePt(b.side, .5, 10); clear(p.x, p.y, 6); carve(hub, p); return { id: b.id, req: b.req, x: p.x, y: p.y }; };
  if (def.boss) { m.boss = bossPt(def.boss); if (def.boss.side === 'C') { hub.y += 0; } }
  if (def.boss2) m.boss2 = bossPt(def.boss2);
  const where = k => {
    if (k === 'hub') return { x: hub.x + 2, y: hub.y + 1 };
    if (k === 'boss1' && m.boss) return { x: m.boss.x + 4, y: m.boss.y - 3 };
    const p = arr[k] || sidePt(k, .5, 6);
    const q = { x: p.x, y: p.y };
    if (k === 'N') q.y += 3; if (k === 'S') q.y -= 3; if (k === 'W') q.x += 3; if (k === 'E') q.x -= 3;
    if (!arr[k]) carve(q, hub);
    return { x: q.x + (k === 'N' || k === 'S' ? 2 : 0), y: q.y + (k === 'W' || k === 'E' ? 2 : 0) };
  };
  for (const [id, k] of def.npcs || []) { const p = where(k); clear(p.x, p.y, 1); m.npcs.push({ id, x: p.x, y: p.y }); }
  for (const [lore, k] of def.notes || []) { const p = where(k); p.x -= 4; clear(p.x, p.y, 1); m.signs.push({ x: p.x, y: p.y, lore }); m.block.add(I(p.x, p.y)); }
  // 도달 가능 영역
  const start = Object.values(arr)[0] || hub, reach = new Uint8Array(w * h), st = [I(start.x, start.y)];
  reach[st[0]] = 1;
  while (st.length) {
    const i = st.pop(), x = i % w, y = (i / w) | 0;
    for (const j of [i - 1, i + 1, i - w, i + w]) {
      const jx = j % w, jy = (j / w) | 0;
      if (Math.abs(jx - x) + Math.abs(jy - y) !== 1 || j < 0 || j >= w * h || reach[j] || solid(m.t[j])) continue;
      reach[j] = 1; st.push(j);
    }
  }
  const far = (x, y, d) => Object.values(arr).every(p => Math.abs(p.x - x) + Math.abs(p.y - y) > d);
  const taken = [];
  (def.chests || []).forEach((item, ci) => {
    for (let k = 0; k < 800; k++) {
      const x = 3 + Math.floor(R() * (w - 6)), y = 3 + Math.floor(R() * (h - 6)), i = I(x, y);
      if (!reach[i] || m.t[i] === bi.path || !far(x, y, 10) || taken.some(t => Math.abs(t.x - x) + Math.abs(t.y - y) < 8)) continue;
      if (m.npcs.some(n => Math.abs(n.x - x) + Math.abs(n.y - y) < 3)) continue;
      taken.push({ x, y }); m.chests.push({ x, y, item, key: def.id + ':' + ci }); m.block.add(i);
      break;
    }
  });
  for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) {
    const i = I(x, y);
    if (!reach[i] || m.block.has(i) || !far(x, y, 9)) continue;
    if (m.boss && Math.hypot(m.boss.x - x, m.boss.y - y) < 9) continue;
    if (m.boss2 && Math.hypot(m.boss2.x - x, m.boss2.y - y) < 9) continue;
    m.spawns.push(i);
  }
  m.hub = hub;
  return m;
}

// 다른 지도에서 들어올 때의 도착 지점(타일)
export function arrival(m, from) {
  const e = m.exits.find(e => e.to === from);
  if (e) return { x: e.ax, y: e.ay };
  if (m.hub) return { ...m.hub };
  const e0 = m.exits[0];
  return e0 ? { x: e0.ax, y: e0.ay } : { x: m.w >> 1, y: m.h >> 1 };
}
