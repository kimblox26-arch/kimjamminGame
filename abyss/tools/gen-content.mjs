#!/usr/bin/env node
// 심연의 등불 — 콘텐츠 생성기
// 사용법:  node abyss/tools/gen-content.mjs
// 고정 시드로 결정적으로 생성합니다 (같은 코드 → 같은 data/*.js).
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'data');
mkdirSync(OUT, { recursive: true });

// ───────────────────────── 공용 도구 ─────────────────────────
let seed = 0x5eed1214;
function rnd() {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const flt = (a, b) => a + rnd() * (b - a);
const pick = a => a[Math.floor(rnd() * a.length)];
const chance = p => rnd() < p;
const r2 = v => Math.round(v * 100) / 100;
const r3 = v => Math.round(v * 1000) / 1000;
const pad = (n, l = 4) => String(n).padStart(l, '0');
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
function wpick(o) {
  let t = 0;
  for (const k in o) t += o[k];
  let r = rnd() * t;
  for (const k in o) if ((r -= o[k]) <= 0) return k;
  return Object.keys(o)[0];
}
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
// 한국어 조사: 받침 유무
function batchim(w) {
  const c = w.charCodeAt(w.length - 1);
  if (c < 0xac00 || c > 0xd7a3) return false;
  return (c - 0xac00) % 28 !== 0;
}
const josa = (w, a, b) => w + (batchim(w) ? a : b);
const eun = w => josa(w, '은', '는');
const iga = w => josa(w, '이', '가');
const eul = w => josa(w, '을', '를');
const wa = w => josa(w, '과', '와');

function obj(o) {
  const lines = Object.entries(o)
    .filter(([, v]) => v !== undefined && v !== null)
    .map(([k, v]) => `    ${k}: ${JSON.stringify(v)},`);
  return `  {\n${lines.join('\n')}\n  },`;
}
const stats = {};
function writeModule(file, note, entries) {
  const text =
    `// 자동 생성 파일 — tools/gen-content.mjs 로 다시 만들 수 있습니다. 직접 고치지 마세요.\n` +
    `// ${note}\nexport default [\n${entries.join('\n')}\n];\n`;
  writeFileSync(join(OUT, file), text);
  stats[file] = text.split('\n').length - 1;
}

const BIOMES = ['crypt', 'fungal', 'frost', 'infernal', 'void'];
const BIOME_KO = { crypt: '잊힌 지하묘지', fungal: '버섯 동굴', frost: '얼어붙은 회랑', infernal: '용암 심장부', void: '별빛 심연' };

// ═════════════════════════ 1. 방 템플릿 ═════════════════════════
// 기호: # 벽  . 바닥  , 풀  r 잔해  P 기둥  ~ 물  L 용암  ^ 가시  O 구덩이  T 화로  = 양탄자
//       E 적  C 상자  B 통  X 폭발통  S 제단  K 상인  H 보스  @ 시작  Q 고서
const WALKABLE = new Set(['.', ',', 'r', '~', '^', '=', 'E', 'C', 'B', 'X', 'S', 'K', 'H', '@', 'Q']);

function maskFor(kind, w, h) {
  const m = Array.from({ length: h }, () => Array(w).fill(false));
  const cx = (w - 1) / 2, cy = (h - 1) / 2;
  const set = f => { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) m[y][x] = f(x, y); };
  switch (kind) {
    case 'rect': set(() => true); break;
    case 'ellipse': set((x, y) => ((x - cx) / (cx + 0.6)) ** 2 + ((y - cy) / (cy + 0.6)) ** 2 <= 1); break;
    case 'octagon': {
      const c = Math.floor(Math.min(w, h) / 3.2);
      set((x, y) => x + y >= c && w - 1 - x + y >= c && x + (h - 1 - y) >= c && w - 1 - x + (h - 1 - y) >= c);
      break;
    }
    case 'diamond': set((x, y) => Math.abs(x - cx) / (cx + 0.7) + Math.abs(y - cy) / (cy + 0.7) <= 1.08); break;
    case 'cross': {
      const aw = Math.max(1.5, w * flt(0.16, 0.26)), ah = Math.max(1.5, h * flt(0.16, 0.26));
      set((x, y) => Math.abs(x - cx) <= aw || Math.abs(y - cy) <= ah);
      break;
    }
    case 'L': {
      const qx = chance(0.5), qy = chance(0.5);
      const sx = Math.floor(w * flt(0.38, 0.52)), sy = Math.floor(h * flt(0.38, 0.52));
      set((x, y) => !((qx ? x < sx : x >= w - sx) && (qy ? y < sy : y >= h - sy)));
      break;
    }
    case 'U': {
      const nw = Math.max(1, Math.floor(w * 0.34)), nh = Math.max(1, Math.floor(h * 0.45));
      const x0 = Math.floor((w - nw) / 2), top = chance(0.5);
      set((x, y) => !(x >= x0 && x < x0 + nw && (top ? y < nh : y >= h - nh)));
      break;
    }
    case 'donut': {
      const iw = Math.max(1, Math.floor(w * flt(0.18, 0.32))), ih = Math.max(1, Math.floor(h * flt(0.18, 0.32)));
      set((x, y) => !(Math.abs(x - cx) < iw / 2 + 0.1 && Math.abs(y - cy) < ih / 2 + 0.1));
      break;
    }
    case 'cave': {
      let g = Array.from({ length: h }, () => Array.from({ length: w }, () => chance(0.6)));
      for (let it = 0; it < 4; it++) {
        g = g.map((row, y) => row.map((v, x) => {
          let n = 0;
          for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
            if (!dx && !dy) continue;
            if (g[y + dy]?.[x + dx]) n++;
          }
          return n >= 5 || (v && n >= 4);
        }));
      }
      // 가장 큰 연결 영역만 남김
      const id = Array.from({ length: h }, () => Array(w).fill(-1));
      let best = -1, bestN = 0, cur = 0;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        if (!g[y][x] || id[y][x] >= 0) continue;
        let n = 0; const st = [[x, y]]; id[y][x] = cur;
        while (st.length) {
          const [px, py] = st.pop(); n++;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nx = px + dx, ny = py + dy;
            if (g[ny]?.[nx] && id[ny][nx] < 0) { id[ny][nx] = cur; st.push([nx, ny]); }
          }
        }
        if (n > bestN) { bestN = n; best = cur; }
        cur++;
      }
      if (bestN < w * h * 0.42) return null;
      set((x, y) => id[y][x] === best);
      break;
    }
  }
  return m;
}

function inner(c, x, y, d = 1) {
  for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) {
    const v = c[y + dy]?.[x + dx];
    if (v === undefined || v === ' ') return false;
  }
  return true;
}
function eachCell(c, f) { for (let y = 0; y < c.length; y++) for (let x = 0; x < c[0].length; x++) if (c[y][x] !== ' ') f(x, y); }
function floorCells(c, d = 0) {
  const out = [];
  eachCell(c, (x, y) => { if (c[y][x] === '.' && (d === 0 || inner(c, x, y, d))) out.push([x, y]); });
  return out;
}
function blob(c, cx, cy, rad, ch, on = '.') {
  eachCell(c, (x, y) => {
    const d = Math.hypot(x - cx, y - cy) + rnd() * 0.9;
    if (d <= rad && c[y][x] === on) c[y][x] = ch;
  });
}

const FEAT = {
  pillarsGrid(c) {
    const s = pick([3, 3, 4, 4, 5]), ox = int(0, s - 1), oy = int(0, s - 1);
    eachCell(c, (x, y) => { if (x % s === ox && y % s === oy && inner(c, x, y, 1) && c[y][x] === '.') c[y][x] = 'P'; });
  },
  pillarsRing(c) {
    const h = c.length, w = c[0].length, cx = (w - 1) / 2, cy = (h - 1) / 2;
    const n = int(4, 10), rx = cx * flt(0.45, 0.7), ry = cy * flt(0.45, 0.7), a0 = rnd() * 6.28;
    for (let i = 0; i < n; i++) {
      const a = a0 + (i / n) * Math.PI * 2;
      const x = Math.round(cx + Math.cos(a) * rx), y = Math.round(cy + Math.sin(a) * ry);
      if (c[y]?.[x] === '.' && inner(c, x, y, 1)) c[y][x] = pick(['P', 'P', 'P', 'T']);
    }
  },
  pool(c, ch) {
    const h = c.length, w = c[0].length;
    const n = int(1, 3);
    for (let i = 0; i < n; i++) blob(c, int(1, w - 2), int(1, h - 2), flt(1.2, Math.max(1.6, Math.min(w, h) / 4)), ch);
  },
  centerPool(c, ch) {
    const h = c.length, w = c[0].length;
    blob(c, (w - 1) / 2, (h - 1) / 2, flt(1.2, Math.min(w, h) / 3.4), ch);
  },
  river(c, ch) {
    const h = c.length, w = c[0].length, vert = chance(0.5);
    const len = vert ? w : h, span = vert ? h : w;
    const p = int(2, len - 3), wd = int(1, 2), bridges = new Set();
    const nb = int(1, 2);
    for (let i = 0; i < nb; i++) { const b = int(1, span - 2); bridges.add(b); bridges.add(b + 1); }
    for (let s = 0; s < span; s++) {
      if (bridges.has(s)) continue;
      for (let k = 0; k < wd; k++) {
        const x = vert ? p + k : s, y = vert ? s : p + k;
        if (c[y]?.[x] === '.') c[y][x] = ch;
      }
    }
  },
  moat(c, ch) {
    const h = c.length, w = c[0].length, cx = (w - 1) / 2, cy = (h - 1) / 2;
    const r0 = flt(0.38, 0.5), r1 = r0 + flt(0.12, 0.2), nb = int(2, 4), a0 = rnd() * 6.28;
    eachCell(c, (x, y) => {
      const d = Math.hypot((x - cx) / (cx + 1), (y - cy) / (cy + 1));
      if (d < r0 || d > r1 || c[y][x] !== '.') return;
      const a = Math.atan2(y - cy, x - cx);
      for (let i = 0; i < nb; i++) {
        let da = Math.abs(((a - a0 - (i / nb) * Math.PI * 2) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI);
        if (da < 0.32) return;
      }
      c[y][x] = ch;
    });
  },
  strips(c, ch) {
    const h = c.length, w = c[0].length, vert = chance(0.5), n = int(1, 3);
    for (let i = 0; i < n; i++) {
      const p = vert ? int(1, w - 2) : int(1, h - 2);
      const a = int(0, (vert ? h : w) / 3), b = int(((vert ? h : w) * 2) / 3, (vert ? h : w) - 1);
      for (let s = a; s <= b; s++) {
        const x = vert ? p : s, y = vert ? s : p;
        if (c[y]?.[x] === '.') c[y][x] = ch;
      }
    }
  },
  scatter(c, ch, p) { eachCell(c, (x, y) => { if (c[y][x] === '.' && chance(p)) c[y][x] = ch; }); },
  corners(c, ch) {
    const h = c.length, w = c[0].length;
    for (const [x, y] of [[1, 1], [w - 2, 1], [1, h - 2], [w - 2, h - 2]]) if (c[y]?.[x] === '.' && inner(c, x, y, 1)) c[y][x] = ch;
  },
  partition(c) {
    const h = c.length, w = c[0].length, vert = chance(0.5);
    const p = vert ? int(Math.floor(w / 3), Math.ceil((2 * w) / 3) - 1) : int(Math.floor(h / 3), Math.ceil((2 * h) / 3) - 1);
    const span = vert ? h : w, gaps = new Set();
    const ng = int(1, 2);
    for (let i = 0; i < ng; i++) { const g = int(1, span - 3); gaps.add(g); gaps.add(g + 1); gaps.add(g + 2); }
    for (let s = 0; s < span; s++) {
      if (gaps.has(s)) continue;
      const x = vert ? p : s, y = vert ? s : p;
      if (c[y]?.[x] === '.') c[y][x] = '#';
    }
  },
};

const BF = {
  crypt: { pillars: 3, ring: 2, spikes: 3, pit: 2, water: 1, lava: 0.2, grass: 0.3, rubble: 3, partition: 2, brazier: 3 },
  fungal: { pillars: 1, ring: 1, spikes: 1, pit: 1, water: 3, lava: 0, grass: 5, rubble: 1, partition: 1, brazier: 1 },
  frost: { pillars: 2, ring: 2, spikes: 2, pit: 2, water: 3, lava: 0, grass: 0.2, rubble: 2, partition: 2, brazier: 2 },
  infernal: { pillars: 2, ring: 1, spikes: 2, pit: 1, water: 0, lava: 5, grass: 0, rubble: 3, partition: 1, brazier: 2 },
  void: { pillars: 3, ring: 3, spikes: 1, pit: 5, water: 1, lava: 1, grass: 0, rubble: 1, partition: 1, brazier: 1 },
  any: { pillars: 2, ring: 1, spikes: 2, pit: 1, water: 2, lava: 1, grass: 1, rubble: 2, partition: 1, brazier: 2 },
};
const SHAPES = {
  crypt: { rect: 5, octagon: 3, cross: 2, L: 2, U: 1, donut: 2, ellipse: 1, diamond: 1, cave: 0.5 },
  fungal: { rect: 1, octagon: 1, cross: 1, L: 1, U: 1, donut: 1, ellipse: 3, diamond: 1, cave: 6 },
  frost: { rect: 3, octagon: 2, cross: 1, L: 2, U: 1, donut: 2, ellipse: 2, diamond: 1, cave: 4 },
  infernal: { rect: 2, octagon: 2, cross: 2, L: 2, U: 1, donut: 2, ellipse: 2, diamond: 2, cave: 3 },
  void: { rect: 2, octagon: 3, cross: 3, L: 1, U: 1, donut: 3, ellipse: 3, diamond: 4, cave: 1 },
  any: { rect: 4, octagon: 2, cross: 2, L: 2, U: 2, donut: 2, ellipse: 2, diamond: 1, cave: 2 },
};

function applyFeature(c, f) {
  switch (f) {
    case 'pillars': (chance(0.6) ? FEAT.pillarsGrid : FEAT.pillarsRing)(c); break;
    case 'ring': FEAT.pillarsRing(c); break;
    case 'spikes': chance(0.6) ? FEAT.strips(c, '^') : FEAT.scatter(c, '^', 0.07); break;
    case 'pit': pick([FEAT.pool, FEAT.centerPool, FEAT.strips])(c, 'O'); break;
    case 'water': pick([FEAT.pool, FEAT.river, FEAT.moat, FEAT.centerPool])(c, '~'); break;
    case 'lava': pick([FEAT.pool, FEAT.river, FEAT.moat, FEAT.centerPool])(c, 'L'); break;
    case 'grass': chance(0.5) ? FEAT.pool(c, ',') : FEAT.scatter(c, ',', 0.25); break;
    case 'rubble': FEAT.scatter(c, 'r', flt(0.03, 0.08)); break;
    case 'partition': FEAT.partition(c); break;
    case 'brazier': FEAT.corners(c, 'T'); break;
  }
}

function mirror(c) {
  const w = c[0].length;
  for (const row of c) for (let x = Math.ceil(w / 2); x < w; x++) {
    const src = row[w - 1 - x];
    if (row[x] !== ' ' && src !== ' ') row[x] = src;
  }
}

function placeMarks(c, ch, n, d = 0) {
  let cells = shuffle(floorCells(c, d));
  let placed = 0;
  const used = [];
  for (const [x, y] of cells) {
    if (placed >= n) break;
    if (used.some(([ux, uy]) => Math.abs(ux - x) + Math.abs(uy - y) < 3)) continue;
    c[y][x] = ch; used.push([x, y]); placed++;
  }
  return placed;
}
function center(c, ch) {
  const h = c.length, w = c[0].length, cx = Math.floor((w - 1) / 2), cy = Math.floor((h - 1) / 2);
  let best = null, bd = 1e9;
  eachCell(c, (x, y) => {
    if (!WALKABLE.has(c[y][x])) return;
    const d = Math.abs(x - cx) + Math.abs(y - cy);
    if (d < bd) { bd = d; best = [x, y]; }
  });
  if (best) c[best[1]][best[0]] = ch;
  return best;
}

function validate(c) {
  let total = 0, walk = 0, start = null;
  eachCell(c, (x, y) => { total++; if (WALKABLE.has(c[y][x])) { walk++; if (!start) start = [x, y]; } });
  if (!start || walk < total * 0.42) return false;
  const seen = new Set([start.join()]), st = [start];
  while (st.length) {
    const [x, y] = st.pop();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy, k = nx + ',' + ny;
      if (!seen.has(k) && WALKABLE.has(c[ny]?.[nx])) { seen.add(k); st.push([nx, ny]); }
    }
  }
  return seen.size === walk;
}

function finalize(c) {
  const h = c.length, w = c[0].length;
  const out = Array.from({ length: h + 2 }, () => Array(w + 2).fill(' '));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out[y + 1][x + 1] = c[y][x];
  for (let y = 0; y < h + 2; y++) for (let x = 0; x < w + 2; x++) {
    if (out[y][x] !== ' ') continue;
    let near = false;
    for (let dy = -1; dy <= 1 && !near; dy++) for (let dx = -1; dx <= 1; dx++) {
      const v = out[y + dy]?.[x + dx];
      if (v && v !== ' ' && v !== '#') { near = true; break; }
    }
    if (near) out[y][x] = '#';
  }
  // 빈 가장자리 행/열 잘라내기
  let rows = out.map(r => r.join(''));
  while (rows.length && !rows[0].trim()) rows.shift();
  while (rows.length && !rows[rows.length - 1].trim()) rows.pop();
  let l = Math.min(...rows.map(r => r.search(/\S/)));
  let r = Math.max(...rows.map(r => r.trimEnd().length));
  return rows.map(row => row.slice(l, r).padEnd(r - l, ' '));
}

const ROOM_SPEC = {
  start: { n: 140, w: [5, 9], h: [5, 7], shapes: { rect: 3, octagon: 2, ellipse: 1 }, feats: [0, 1], safe: true },
  combat: { n: 2700, w: [7, 21], h: [5, 15], feats: [1, 3] },
  treasure: { n: 320, w: [5, 11], h: [5, 9], feats: [0, 2] },
  shrine: { n: 160, w: [7, 11], h: [7, 9], shapes: { rect: 2, octagon: 3, ellipse: 2, diamond: 1, cross: 1 }, feats: [0, 1], safe: true },
  shop: { n: 110, w: [9, 13], h: [7, 9], shapes: { rect: 4, octagon: 2 }, feats: [0, 0], safe: true },
  lore: { n: 170, w: [5, 9], h: [5, 7], shapes: { rect: 3, octagon: 2, ellipse: 2, cross: 1 }, feats: [0, 1], safe: true },
  boss: { n: 220, w: [21, 29], h: [17, 23], shapes: { ellipse: 3, octagon: 4, rect: 2, diamond: 1, cave: 1 }, feats: [1, 2] },
};
const SAFE_FEATS = ['rubble', 'brazier', 'grass', 'pillars'];

function genRoom(type, biome) {
  const spec = ROOM_SPEC[type];
  for (let tries = 0; tries < 60; tries++) {
    const w = int(spec.w[0], spec.w[1]), h = int(spec.h[0], spec.h[1]);
    const kind = wpick(spec.shapes || SHAPES[biome]);
    const m = maskFor(kind, w, h);
    if (!m) continue;
    const c = m.map(r => r.map(v => (v ? '.' : ' ')));
    const nf = int(spec.feats[0], spec.feats[1]);
    for (let i = 0; i < nf; i++) {
      let f = wpick(BF[biome]);
      if (spec.safe && !SAFE_FEATS.includes(f)) f = pick(SAFE_FEATS);
      if (type === 'boss' && (f === 'partition')) f = 'ring';
      applyFeature(c, f);
    }
    if (chance(type === 'boss' ? 0.7 : 0.35)) mirror(c);
    if (type === 'boss' && chance(0.7)) FEAT.corners(c, 'T');
    switch (type) {
      case 'start': center(c, '@'); if (chance(0.5)) FEAT.corners(c, 'T'); break;
      case 'combat': {
        const area = floorCells(c).length;
        placeMarks(c, 'E', Math.max(2, Math.min(9, Math.round(area / 20))), 0);
        if (chance(0.5)) placeMarks(c, 'B', int(1, 4));
        if (chance(0.3)) placeMarks(c, 'X', int(1, 2));
        if (chance(0.08)) placeMarks(c, 'C', 1, 1);
        break;
      }
      case 'treasure':
        placeMarks(c, 'C', int(1, 3), 1);
        if (chance(0.6)) placeMarks(c, 'E', int(1, 3));
        if (chance(0.4)) placeMarks(c, 'B', int(1, 3));
        break;
      case 'shrine': {
        const p = center(c, 'S');
        if (p) for (let d = 1; d <= 2; d++) for (const [dx, dy] of [[d, 0], [-d, 0], [0, d], [0, -d]]) if (c[p[1] + dy]?.[p[0] + dx] === '.') c[p[1] + dy][p[0] + dx] = '=';
        FEAT.corners(c, 'T');
        break;
      }
      case 'shop': {
        const h2 = c.length, w2 = c[0].length;
        for (let y = 1; y < h2 - 1; y++) for (let x = 1; x < w2 - 1; x++) if (c[y][x] === '.' && inner(c, x, y, 1)) c[y][x] = '=';
        center(c, 'K');
        FEAT.corners(c, 'T');
        if (chance(0.6)) placeMarks(c, 'B', int(1, 3));
        break;
      }
      case 'lore': center(c, 'Q'); if (chance(0.7)) FEAT.corners(c, 'T'); FEAT.scatter(c, 'r', 0.05); break;
      case 'boss': center(c, 'H'); break;
    }
    if (!validate(c)) continue;
    return finalize(c);
  }
  return null;
}

function genRooms() {
  const byBiome = Object.fromEntries([...BIOMES, 'any'].map(b => [b, []]));
  const seen = new Set();
  let id = 0;
  for (const type of Object.keys(ROOM_SPEC)) {
    let made = 0, guard = 0;
    while (made < ROOM_SPEC[type].n && guard++ < ROOM_SPEC[type].n * 4) {
      const biome = chance(0.22) ? 'any' : pick(BIOMES);
      const rows = genRoom(type, biome);
      if (!rows) continue;
      const key = rows.join('|');
      if (seen.has(key)) continue;
      seen.add(key);
      byBiome[biome].push({ id: 'r' + pad(++id, 5), t: type, b: biome, rows });
      made++;
    }
  }
  for (const b of Object.keys(byBiome)) {
    const entries = byBiome[b].map(r =>
      `  {id:${JSON.stringify(r.id)},t:${JSON.stringify(r.t)},b:${JSON.stringify(r.b)},w:${r.rows[0].length},h:${r.rows.length},m:[\n` +
      r.rows.map(s => `    ${JSON.stringify(s)},`).join('\n') + `\n  ]},`);
    writeModule(`rooms-${b}.js`, `방 템플릿 (${b === 'any' ? '공용' : BIOME_KO[b]}) ${entries.length}개`, entries);
  }
  return id;
}

// ═════════════════════════ 2. 몬스터 ═════════════════════════
const ARCH = [
  { k: 'skel', n: '해골 병사', ai: 'melee', hp: 28, dmg: 8, spd: 72, r: 11, shape: 'skull', xp: 4, g: 2, l: 72 },
  { k: 'ghoul', n: '구울', ai: 'melee', hp: 34, dmg: 9, spd: 86, r: 12, shape: 'blob', xp: 5, g: 2, l: 45 },
  { k: 'wolf', n: '늑대', ai: 'melee', hp: 22, dmg: 7, spd: 116, r: 11, shape: 'tri', xp: 4, g: 1, l: 50 },
  { k: 'slime', n: '슬라임', ai: 'melee', hp: 30, dmg: 7, spd: 58, r: 13, shape: 'blob', xp: 4, g: 2, l: 58, abil: ['split'] },
  { k: 'wraith', n: '망령 기사', ai: 'melee', hp: 60, dmg: 12, spd: 70, r: 13, shape: 'square', xp: 8, g: 4, l: 40, abil: ['armored'] },
  { k: 'spider', n: '거미', ai: 'swarm', hp: 12, dmg: 5, spd: 124, r: 8, shape: 'spider', xp: 2, g: 1, l: 35 },
  { k: 'bat', n: '박쥐', ai: 'swarm', hp: 9, dmg: 4, spd: 138, r: 8, shape: 'bat', xp: 2, g: 1, l: 38 },
  { k: 'rat', n: '쥐떼', ai: 'swarm', hp: 10, dmg: 4, spd: 128, r: 7, shape: 'circle', xp: 1, g: 1, l: 42 },
  { k: 'golem', n: '골렘', ai: 'tank', hp: 140, dmg: 18, spd: 44, r: 18, shape: 'hex', xp: 14, g: 6, l: 50 },
  { k: 'ogre', n: '오우거', ai: 'tank', hp: 110, dmg: 16, spd: 54, r: 17, shape: 'circle', xp: 12, g: 6, l: 46 },
  { k: 'boar', n: '멧돼지', ai: 'charger', hp: 45, dmg: 14, spd: 80, r: 13, shape: 'tri', xp: 7, g: 3, l: 44 },
  { k: 'lizard', n: '뿔도마뱀', ai: 'charger', hp: 38, dmg: 12, spd: 90, r: 12, shape: 'diamond', xp: 6, g: 3, l: 52 },
  { k: 'archer', n: '해골 궁수', ai: 'ranged', hp: 22, dmg: 8, spd: 70, r: 11, shape: 'skull', xp: 5, g: 3, l: 68, proj: { spd: 260, r: 5, n: 1, sp: 0 } },
  { k: 'spitter', n: '가시 뿜개', ai: 'ranged', hp: 30, dmg: 7, spd: 54, r: 12, shape: 'star', xp: 5, g: 2, l: 55, proj: { spd: 220, r: 5, n: 3, sp: 0.25 } },
  { k: 'goblin', n: '고블린 투척수', ai: 'ranged', hp: 24, dmg: 9, spd: 94, r: 10, shape: 'tri', xp: 5, g: 4, l: 48, proj: { spd: 240, r: 6, n: 1, sp: 0 } },
  { k: 'witch', n: '마녀', ai: 'caster', hp: 30, dmg: 9, spd: 64, r: 11, shape: 'diamond', xp: 7, g: 4, l: 50, proj: { spd: 150, r: 7, n: 8, sp: 0, ring: true } },
  { k: 'eye', n: '눈알 망령', ai: 'caster', hp: 26, dmg: 8, spd: 74, r: 12, shape: 'eye', xp: 6, g: 3, l: 62, proj: { spd: 140, r: 7, n: 1, sp: 0, homing: 1.6 } },
  { k: 'necro', n: '사령술사', ai: 'summoner', hp: 36, dmg: 7, spd: 60, r: 12, shape: 'diamond', xp: 9, g: 5, l: 36, proj: { spd: 180, r: 6, n: 1, sp: 0 }, sum: 'skel' },
  { k: 'queen', n: '여왕 거미', ai: 'summoner', hp: 70, dmg: 10, spd: 50, r: 16, shape: 'spider', xp: 12, g: 6, l: 30, sum: 'spider' },
  { k: 'shroom', n: '폭탄 버섯', ai: 'bomber', hp: 18, dmg: 20, spd: 94, r: 11, shape: 'blob', xp: 4, g: 2, l: 55 },
  { k: 'wisp', n: '도깨비불', ai: 'bomber', hp: 12, dmg: 16, spd: 128, r: 9, shape: 'star', xp: 3, g: 2, l: 70 },
  { k: 'crystal', n: '수정 포탑', ai: 'turret', hp: 50, dmg: 7, spd: 0, r: 13, shape: 'diamond', xp: 7, g: 4, l: 66, proj: { spd: 170, r: 6, n: 2, sp: 0 } },
  { k: 'totem', n: '토템', ai: 'turret', hp: 60, dmg: 8, spd: 0, r: 13, shape: 'square', xp: 7, g: 4, l: 44, proj: { spd: 150, r: 7, n: 4, sp: 0 } },
  { k: 'assassin', n: '그림자 암살자', ai: 'blinker', hp: 32, dmg: 13, spd: 104, r: 11, shape: 'tri', xp: 8, g: 5, l: 28 },
  { k: 'phantom', n: '환영', ai: 'blinker', hp: 26, dmg: 10, spd: 90, r: 11, shape: 'eye', xp: 7, g: 4, l: 74 },
];
const BIO = {
  crypt: { adj: ['썩은', '저주받은', '무덤', '납골당', '망자의', '녹슨'], hue: [255, 300], sat: [8, 30], abil: ['regen', 'armored', 'leech'] },
  fungal: { adj: ['포자', '독버섯', '이끼', '균사', '부패한', '늪지'], hue: [80, 150], sat: [35, 60], abil: ['poisonTouch', 'split', 'deathBlast'] },
  frost: { adj: ['서리', '얼음', '눈보라', '빙결', '혹한의', '창백한'], hue: [185, 215], sat: [40, 70], abil: ['chillTouch', 'armored', 'shield'] },
  infernal: { adj: ['불타는', '용암', '잿더미', '화염', '유황', '그을린'], hue: [0, 35], sat: [65, 90], abil: ['burnTouch', 'deathBlast', 'enrage'] },
  void: { adj: ['공허', '별빛', '환영', '심연', '허공의', '뒤틀린'], hue: [230, 290], sat: [45, 80], abil: ['blink', 'enrage', 'leech', 'shield'] },
};
const TIER = [
  { p: '', hp: 1, dmg: 1, xp: 1, r: 1 },
  { p: '정예 ', hp: 1.8, dmg: 1.3, xp: 2, r: 1.08 },
  { p: '고대 ', hp: 2.9, dmg: 1.65, xp: 3.4, r: 1.16 },
  { p: '군주 ', hp: 4.4, dmg: 2.05, xp: 5, r: 1.25 },
];
const EXTRA_ABIL = ['fast', 'regen', 'armored', 'enrage', 'shield', 'leech'];
const ARCH_LORE = {
  skel: ['잠들지 못한 병사들이 녹슨 칼을 쥐고 끝나지 않은 순찰을 돈다.', '뼈마디가 삐걱대는 소리가 들리면 이미 늦은 것이다.'],
  ghoul: ['시체를 탐하는 굶주린 것들. 등불 냄새를 맡으면 미친 듯이 달려든다.', '한때 광부였다는 소문이 있지만, 그들의 눈에는 이제 허기뿐이다.'],
  wolf: ['무리를 잃은 늑대는 어둠 속에서 더 사나워진다.', '발소리 없이 다가와 등 뒤를 노린다.'],
  slime: ['베면 둘이 되고, 또 베면 넷이 된다. 끝을 보려면 인내가 필요하다.', '바닥에 흘린 등불 기름을 먹고 자랐다고 한다.'],
  wraith: ['맹세를 지키지 못한 기사의 갑옷이 홀로 걷는다.', '갑옷 틈새로 차가운 바람만이 새어 나온다.'],
  spider: ['천장에서 떨어지는 실을 조심하라.', '작지만 수가 많다. 언제나 수가 많다.'],
  bat: ['빛을 싫어하면서도 등불 주위를 맴돈다.', '날갯짓 소리가 비명처럼 울린다.'],
  rat: ['한 마리를 보았다면 백 마리가 숨어 있다.', '무엇이든 갉아먹는다. 뼈까지도.'],
  golem: ['고대 석공들이 남긴 문지기. 명령을 내린 자는 오래전에 죽었다.', '느리지만, 한 번 내려치면 바닥이 갈라진다.'],
  ogre: ['굶주린 거인은 자신보다 작은 모든 것을 식량으로 본다.', '몽둥이에 말라붙은 것이 무엇인지 묻지 마라.'],
  boar: ['콧김을 내뿜으면 곧 돌진한다. 옆으로 피하라.', '벽에 머리를 박고도 멀쩡히 일어선다.'],
  lizard: ['뿔을 낮추는 것이 돌격의 신호다.', '비늘 사이에 광석 가루가 박혀 반짝인다.'],
  archer: ['죽어서도 시위를 당기는 법은 잊지 않았다.', '화살 끝에는 오래된 녹과 저주가 묻어 있다.'],
  spitter: ['몸에 돋은 가시를 사방으로 쏘아낸다.', '숨을 크게 들이쉬는 순간을 노려라.'],
  goblin: ['훔친 물건을 던지는 것을 무엇보다 좋아한다.', '금화를 보면 전투도 잊는다.'],
  witch: ['원을 그리며 퍼지는 저주를 읊조린다.', '그녀의 주문에는 언제나 일정한 틈이 있다.'],
  eye: ['보는 것만으로 저주를 거는 떠다니는 눈.', '그 시선은 벽 너머까지 따라온다.'],
  necro: ['죽은 자를 일으켜 세우는 금지된 학문의 끝.', '그를 먼저 쓰러뜨리지 않으면 시체는 끝없이 일어난다.'],
  queen: ['알을 품은 여왕은 무리를 위해서라면 무엇이든 한다.', '둥지 깊은 곳에서 끝없이 새끼를 낳는다.'],
  shroom: ['가까이 다가오면 부풀어 오르다 터진다.', '포자 구름 속에서 소리 없이 굴러온다.'],
  wisp: ['길 잃은 영혼이 불꽃이 되어 떠돈다.', '등불을 동족으로 착각하고 달려든다.'],
  crystal: ['스스로 빛을 모아 쏘아내는 살아있는 광석.', '깨뜨리면 맑은 종소리가 난다.'],
  totem: ['잊힌 부족이 세운 수호상. 아직도 침입자를 기억한다.', '네 방향을 동시에 바라본다.'],
  assassin: ['그림자에서 그림자로 건너뛴다.', '숨소리가 들리면 이미 등 뒤에 있다.'],
  phantom: ['실체와 환영의 경계에서 깜빡인다.', '거울에 비친 자신이 웃고 있다면 도망쳐라.'],
};
const BIOME_LORE = {
  crypt: ['지하묘지의 냉기가 그 몸에 배어 있다.', '묘비의 이름은 이미 지워졌다.', '향 냄새와 먼지가 함께 풍긴다.'],
  fungal: ['몸 곳곳에 버섯이 피어 있다.', '숨 쉴 때마다 포자가 흩날린다.', '축축한 이끼가 발자국을 지운다.'],
  frost: ['스치기만 해도 손끝이 얼어붙는다.', '입김이 하얗게 얼어 떨어진다.', '얼음 속에 갇혔던 것이 깨어났다.'],
  infernal: ['몸에서 유황 냄새와 열기가 피어오른다.', '용암의 맥박에 맞춰 숨을 쉰다.', '닿는 것마다 그을음을 남긴다.'],
  void: ['별빛이 그 몸을 통과해 흩어진다.', '존재가 가끔 흐릿해진다.', '공허의 속삭임이 귓가에 맴돈다.'],
};
const TIER_LORE = ['', '무리를 이끄는 정예 개체다.', '수백 년을 살아남은 고대의 개체다.', '심연의 왕좌를 섬기는 군주급 개체다.'];

function hsl(h, s, l) { return `hsl(${Math.round(h)},${Math.round(s)}%,${Math.round(l)}%)`; }

function genMonsters() {
  const list = [];
  const usedNames = new Set();
  let id = 0;
  for (const b of BIOMES) for (const a of ARCH) for (let t = 0; t < 4; t++) {
    const nv = chance(0.45) ? 2 : 1;
    const adjs = shuffle([...BIO[b].adj]);
    for (let v = 0; v < nv; v++) {
      const adj = adjs[v];
      const name = `${TIER[t].p}${adj} ${a.n}`;
      if (usedNames.has(name)) continue;
      usedNames.add(name);
      const T = TIER[t], j = () => flt(0.88, 1.12);
      const abil = [...(a.abil || [])];
      const nab = t === 0 ? (chance(0.3) ? 1 : 0) : t === 1 ? (chance(0.6) ? 1 : 0) : t === 2 ? 1 + (chance(0.4) ? 1 : 0) : 2;
      for (let i = 0; i < nab; i++) {
        const ab = chance(0.75) ? pick(BIO[b].abil) : pick(EXTRA_ABIL);
        if (!abil.includes(ab) && !(ab === 'split' && a.ai !== 'melee')) abil.push(ab);
      }
      const hue = flt(BIO[b].hue[0], BIO[b].hue[1]);
      const m = {
        id: 'm' + pad(++id),
        name,
        arch: a.k,
        biome: b,
        tier: t + 1,
        ai: a.ai,
        shape: a.shape,
        hp: Math.round(a.hp * T.hp * j()),
        dmg: Math.round(a.dmg * T.dmg * j()),
        spd: Math.round(a.spd * flt(0.92, 1.08) * (abil.includes('fast') ? 1.3 : 1)),
        r: Math.round(a.r * T.r),
        color: hsl(hue, flt(BIO[b].sat[0], BIO[b].sat[1]), a.l + flt(-6, 6)),
        xp: Math.max(1, Math.round(a.xp * T.xp)),
        gold: Math.max(1, Math.round(a.g * T.xp * flt(0.8, 1.2))),
        atkCd: r2((a.ai === 'turret' ? 1.6 : a.ai === 'caster' ? 2.4 : a.ai === 'summoner' ? 5 : 1.8) * flt(0.85, 1.15) / (1 + t * 0.08)),
        proj: a.proj ? { ...a.proj, n: a.proj.n + (t >= 2 && !a.proj.homing ? (a.proj.ring ? 4 : 1) : 0), spd: Math.round(a.proj.spd * (1 + t * 0.06)) } : undefined,
        abil: abil.length ? abil : undefined,
        summon: a.sum,
        lore: `${pick(ARCH_LORE[a.k])} ${pick(BIOME_LORE[b])}${t ? ' ' + TIER_LORE[t] : ''}`,
      };
      list.push(m);
    }
  }
  // summon: 같은 생물군의 1티어 개체 id 로 치환
  for (const m of list) if (m.summon) {
    const tgt = list.find(x => x.arch === m.summon && x.biome === m.biome && x.tier === 1);
    m.summon = tgt ? tgt.id : undefined;
  }
  writeModule('monsters.js', `몬스터 ${list.length}종 (생물군 5 × 원형 ${ARCH.length} × 등급 4 + 변종)`, list.map(obj));
  return list;
}

// ═════════════════════════ 3. 보스 ═════════════════════════
const BOSS_FIXED = [
  { name: '뼈의 군주 모르가스', biome: 'crypt', shape: 'skull', color: '#d9cfb8', hp: 1300, dmg: 15, spd: 70, r: 30,
    pats: [{ id: 'radial', n: 16, spd: 170 }, { id: 'summon', arch: 'skel', n: 4 }, { id: 'slam', r: 110 }, { id: 'aimed', n: 5, spd: 240 }],
    lore: '지하묘지를 세운 왕의 근위대장. 왕이 죽은 뒤에도 무덤을 지키라는 마지막 명령을 수행하고 있다.' },
  { name: '포자 어머니 실바', biome: 'fungal', shape: 'blob', color: '#7fc46a', hp: 1700, dmg: 17, spd: 55, r: 34,
    pats: [{ id: 'spiral', n: 3, spd: 150 }, { id: 'summon', arch: 'shroom', n: 5 }, { id: 'rain', n: 7, fx: 'poison' }, { id: 'radial', n: 20, spd: 140 }],
    lore: '동굴 전체가 그녀의 몸이다. 우리가 걸어온 길은 그녀의 혈관이었다.' },
  { name: '서리 거인 이스바르', biome: 'frost', shape: 'hex', color: '#9fd8ff', hp: 2200, dmg: 20, spd: 75, r: 36,
    pats: [{ id: 'charge', n: 3 }, { id: 'aimed', n: 7, spd: 260, fx: 'chill' }, { id: 'wave', n: 2 }, { id: 'slam', r: 130 }],
    lore: '얼어붙은 회랑을 처음 판 거인. 녹지 않는 심장을 가졌다고 전해진다.' },
  { name: '용암 군주 이그니르', biome: 'infernal', shape: 'star', color: '#ff7a3a', hp: 2800, dmg: 23, spd: 80, r: 36,
    pats: [{ id: 'rain', n: 10, fx: 'burn' }, { id: 'radial', n: 24, spd: 190 }, { id: 'charge', n: 2 }, { id: 'spiral', n: 4, spd: 180 }],
    lore: '심연의 불씨를 삼킨 왕. 그가 숨을 쉴 때마다 용암이 솟는다.' },
  { name: '심연의 눈 노크테스', biome: 'void', shape: 'eye', color: '#b48cff', hp: 3600, dmg: 26, spd: 90, r: 38,
    pats: [{ id: 'spiral', n: 5, spd: 170 }, { id: 'wave', n: 3 }, { id: 'blink', n: 18 }, { id: 'summon', arch: 'phantom', n: 4 }, { id: 'aimed', n: 9, spd: 280 }],
    lore: '등불지기들이 봉인한 원초의 어둠. 모든 빛을 삼키려 눈을 뜬다.' },
];
const BOSS_BASE = ['군주', '파수꾼', '여왕', '집행자', '거상', '포식자', '예언자', '기사단장', '망령왕', '짐승', '대사제', '사냥꾼'];
const BOSS_EPI = ['끝없는', '굶주린', '잊혀진', '울부짖는', '눈먼', '타락한', '불멸의', '찢긴', '고요한', '광기의', '왕관 쓴', '이름 없는'];
const BOSS_ARCH = { crypt: ['skel', 'wraith', 'archer'], fungal: ['shroom', 'slime', 'spider'], frost: ['wolf', 'crystal', 'golem'], infernal: ['wisp', 'lizard', 'goblin'], void: ['phantom', 'assassin', 'eye'] };
const PATS = ['radial', 'spiral', 'aimed', 'charge', 'slam', 'summon', 'rain', 'wave', 'blink'];

function genBosses(mons) {
  const sumId = (biome, arch) => (mons.find(m => m.biome === biome && m.arch === arch && m.tier === 1) || mons[0]).id;
  const out = [];
  BOSS_FIXED.forEach((b, i) => {
    out.push({
      id: 'b' + pad(i + 1, 2), name: b.name, biome: b.biome, act: i + 1, shape: b.shape, color: b.color,
      hp: b.hp, dmg: b.dmg, spd: b.spd, r: b.r, xp: 120 + i * 60, gold: 100 + i * 50,
      pats: b.pats.map(p => (p.arch ? { id: p.id, mon: sumId(b.biome, p.arch), n: p.n } : p)),
      lore: b.lore,
    });
  });
  const used = new Set(out.map(b => b.name));
  let n = out.length;
  while (out.length < 60) {
    const biome = pick(BIOMES);
    const name = `${pick(BOSS_EPI)} ${pick(BIO[biome].adj)} ${pick(BOSS_BASE)}`;
    if (used.has(name)) continue;
    used.add(name);
    const pats = shuffle([...PATS]).slice(0, int(3, 5)).map(id => {
      switch (id) {
        case 'radial': return { id, n: int(14, 26), spd: int(150, 210) };
        case 'spiral': return { id, n: int(2, 5), spd: int(140, 190) };
        case 'aimed': return { id, n: int(3, 9), spd: int(220, 300) };
        case 'charge': return { id, n: int(2, 3) };
        case 'slam': return { id, r: int(100, 140) };
        case 'summon': return { id, mon: sumId(biome, pick(BOSS_ARCH[biome])), n: int(3, 5) };
        case 'rain': return { id, n: int(6, 11), fx: pick(['burn', 'poison', 'chill', null]) || undefined };
        case 'wave': return { id, n: int(2, 3) };
        case 'blink': return { id, n: int(12, 20) };
      }
    });
    const hue = flt(BIO[biome].hue[0], BIO[biome].hue[1]);
    out.push({
      id: 'b' + pad(++n, 2), name, biome, act: 0, shape: pick(['skull', 'blob', 'hex', 'star', 'eye', 'diamond', 'spider']),
      color: hsl(hue, flt(50, 85), flt(55, 70)), hp: int(1800, 3200), dmg: int(18, 28), spd: int(60, 95), r: int(30, 40),
      xp: int(200, 400), gold: int(150, 300), pats,
      lore: `${BIOME_KO[biome]}의 가장 깊은 곳에서 깨어난 ${name}. ${pick(BIOME_LORE[biome])} ${pick(['끝없는 심연에서만 모습을 드러낸다.', '등불지기의 기록에도 이름만 남아 있다.', '쓰러뜨린 자는 아무도 돌아오지 못했다.', '그것이 지나간 자리에는 빛이 남지 않는다.'])}`,
    });
  }
  writeModule('bosses.js', `보스 ${out.length}종 (장 보스 5 + 무한 심연 보스)`, out.map(obj));
  return out;
}

// ═════════════════════════ 4. 아이템 ═════════════════════════
const MAT = [[1, '녹슨'], [1, '낡은'], [2, '철'], [3, '강철'], [4, '은'], [5, '흑철'], [6, '흑요석'], [7, '미스릴'], [8, '용뼈'], [9, '별철'], [10, '심연']];
const CHARM_MAT = [[1, '나무'], [1, '뼈'], [2, '구리'], [3, '청동'], [4, '은'], [5, '금'], [6, '호박'], [7, '월장석'], [8, '백금'], [9, '성운'], [10, '심연']];
const BASES = {
  weapon: [['검', { dmg: 3 }], ['장검', { dmg: 5, atkSpdPct: -0.06 }], ['단검', { dmg: 2, atkSpdPct: 0.12 }], ['도끼', { dmg: 6, atkSpdPct: -0.08 }],
    ['전투 망치', { dmg: 7, atkSpdPct: -0.12, areaPct: 0.12 }], ['창', { dmg: 4, areaPct: 0.06 }], ['활', { dmg: 3, atkSpdPct: 0.06 }], ['장궁', { dmg: 5 }],
    ['쇠뇌', { dmg: 6, atkSpdPct: -0.1, pierce: 1 }], ['지팡이', { dmg: 3, areaPct: 0.1 }], ['마도서', { dmg: 2, skillCdPct: 0.08 }], ['낫', { dmg: 5, critPct: 0.03 }],
    ['채찍', { dmg: 3, areaPct: 0.15 }], ['완드', { dmg: 2, atkSpdPct: 0.1 }], ['플라스크 띠', { dmg: 3, areaPct: 0.12 }], ['레이피어', { dmg: 3, critPct: 0.05 }], ['철퇴', { dmg: 6, atkSpdPct: -0.06 }]],
  armor: [['로브', { maxHp: 4, skillCdPct: 0.04 }], ['가죽 갑옷', { maxHp: 8, armor: 1 }], ['사슬 갑옷', { maxHp: 10, armor: 3, speedPct: -0.02 }],
    ['판금 갑옷', { maxHp: 14, armor: 5, speedPct: -0.05 }], ['망토', { maxHp: 5, speedPct: 0.04 }], ['비늘 갑옷', { maxHp: 12, armor: 3 }],
    ['외투', { maxHp: 7, armor: 1, regen: 0.2 }], ['흉갑', { maxHp: 11, armor: 4 }], ['수도복', { maxHp: 6, xpPct: 0.05 }], ['사냥꾼 조끼', { maxHp: 7, critPct: 0.02 }]],
  charm: [['반지', { critPct: 0.02 }], ['부적', { maxHp: 5 }], ['목걸이', { regen: 0.3 }], ['보석', { dmgPct: 0.03 }], ['깃털', { speedPct: 0.03 }],
    ['송곳니', { lifesteal: 0.01 }], ['인장', { goldPct: 0.08 }], ['등불 조각', { light: 0.6 }], ['룬석', { skillCdPct: 0.04 }], ['구슬', { xpPct: 0.06 }], ['방울', { magnet: 20 }], ['메달', { armor: 2 }]],
};
const AFF = {
  dmg: { w: { weapon: 5, armor: 0.5, charm: 2 }, v: L => 1 + L * 1.1, int: true, pre: ['날카로운', '예리한', '잔혹한', '파괴적인'] },
  dmgPct: { w: { weapon: 4, armor: 1, charm: 3 }, v: L => 0.04 + L * 0.012, pre: ['맹렬한', '강력한', '분노한'] },
  atkSpdPct: { w: { weapon: 4, armor: 1, charm: 3 }, v: L => 0.04 + L * 0.01, pre: ['재빠른', '민첩한', '신속한'] },
  critPct: { w: { weapon: 3, armor: 1, charm: 3 }, v: L => 0.02 + L * 0.005, pre: ['정밀한', '노련한'] },
  critDmgPct: { w: { weapon: 3, armor: 0.5, charm: 2 }, v: L => 0.1 + L * 0.03, pre: ['치명적인', '잔인한'] },
  maxHp: { w: { weapon: 1, armor: 5, charm: 3 }, v: L => 6 + L * 4, int: true, pre: ['튼튼한', '강인한', '거대한'] },
  armor: { w: { weapon: 0.5, armor: 5, charm: 2 }, v: L => 1 + L * 1.1, int: true, pre: ['단단한', '견고한', '철벽의'] },
  speedPct: { w: { weapon: 1, armor: 3, charm: 3 }, v: L => 0.03 + L * 0.006, pre: ['가벼운', '바람 같은'] },
  regen: { w: { weapon: 0.5, armor: 3, charm: 3 }, v: L => 0.3 + L * 0.12, pre: ['생명의', '회복의'], d: 2 },
  lifesteal: { w: { weapon: 2, armor: 0.5, charm: 2 }, v: L => 0.01 + L * 0.003, pre: ['갈증의', '흡혈귀의'] },
  light: { w: { weapon: 0.5, armor: 1, charm: 3 }, v: L => 0.5 + L * 0.12, pre: ['빛나는', '찬란한'], d: 2 },
  goldPct: { w: { weapon: 1, armor: 1, charm: 3 }, v: L => 0.08 + L * 0.025, pre: ['탐욕스러운', '부유한'] },
  xpPct: { w: { weapon: 1, armor: 1, charm: 3 }, v: L => 0.05 + L * 0.015, pre: ['현명한', '학자의'] },
  proj: { w: { weapon: 1.2, armor: 0, charm: 0.4 }, v: () => 1, int: true, minL: 3, fixed: true, pre: ['분열하는', '쌍둥이'] },
  pierce: { w: { weapon: 1.5, armor: 0, charm: 0.5 }, v: () => 1, int: true, minL: 2, fixed: true, pre: ['관통하는', '꿰뚫는'] },
  areaPct: { w: { weapon: 3, armor: 0.5, charm: 2 }, v: L => 0.06 + L * 0.015, pre: ['광활한', '넓은'] },
  dashCdPct: { w: { weapon: 0.5, armor: 2, charm: 2 }, v: L => 0.05 + L * 0.01, pre: ['날렵한', '유령 같은'] },
  skillCdPct: { w: { weapon: 2, armor: 2, charm: 2 }, v: L => 0.05 + L * 0.012, pre: ['숙련된', '명상하는'] },
  thorns: { w: { weapon: 0, armor: 3, charm: 1 }, v: L => 3 + L * 2, int: true, pre: ['가시 돋친', '앙갚음의'] },
  magnet: { w: { weapon: 0.3, armor: 1, charm: 2 }, v: L => 15 + L * 5, int: true, pre: ['끌어당기는'] },
  luck: { w: { weapon: 0.3, armor: 0.5, charm: 1.5 }, v: L => 1 + Math.floor(L / 3), int: true, fixed: true, pre: ['행운의', '축복받은'] },
};
const FX = {
  burn: { w: 3, word: '화염의', roll: L => ({ ch: r2(flt(0.1, 0.25)), pw: Math.round(3 + L * 1.6) }) },
  poison: { w: 3, word: '맹독의', roll: L => ({ ch: r2(flt(0.15, 0.3)), pw: Math.round(2 + L * 1.1) }) },
  chill: { w: 2, word: '서리의', roll: () => ({ ch: r2(flt(0.15, 0.3)), pw: 0.4 }) },
  freeze: { w: 1, word: '빙결의', roll: () => ({ ch: r2(flt(0.04, 0.09)), pw: 1 }) },
  chain: { w: 2, word: '번개의', roll: L => ({ ch: r2(flt(0.1, 0.2)), pw: Math.round(6 + L * 2.2) }) },
  explode: { w: 2, word: '폭발의', roll: L => ({ ch: r2(flt(0.2, 0.4)), pw: Math.round(8 + L * 3) }) },
  vamp: { w: 2, word: '흡혈의', roll: L => ({ ch: 1, pw: r2(1 + L * 0.5) }) },
  execute: { w: 1.5, word: '처형자의', roll: () => ({ ch: 1, pw: r2(flt(0.2, 0.5)) }) },
  orbit: { w: 1, word: '칼날 폭풍의', roll: L => ({ ch: 1, pw: L >= 6 ? 2 : 1 }) },
  nova: { w: 1.5, word: '돌풍의', roll: () => ({ ch: 1, pw: int(6, 10) }) },
  shield: { w: 1.5, word: '수호자의', roll: L => ({ ch: 1, pw: Math.round(10 + L * 5) }) },
  bolt: { w: 2, word: '마탄의', roll: L => ({ ch: r2(flt(0.1, 0.25)), pw: Math.round(6 + L * 2) }) },
  midas: { w: 1.5, word: '황금의', roll: L => ({ ch: r2(flt(0.1, 0.3)), pw: Math.round(2 + L) }) },
};
const RARITY = { common: { w: 30, n: 1, m: 1, fx: 0 }, magic: { w: 30, n: 2, m: 1.1, fx: 0.1 }, rare: { w: 22, n: 3, m: 1.2, fx: 0.5 }, epic: { w: 13, n: 4, m: 1.35, fx: 1 }, legendary: { w: 5, n: 4, m: 1.6, fx: 2 } };
const LEG_A = ['잿빛', '여명의', '망각의', '별의', '피의', '침묵의', '영원의', '무명의', '폭풍의', '서리', '황혼의', '첫', '마지막', '왕의', '잃어버린', '깨어진', '맹세한', '꺼지지 않는', '심연의', '달빛'];
const LEG_B = ['맹세', '눈물', '송곳니', '노래', '심장', '왕관', '그림자', '약속', '숨결', '칼날', '기도', '파편', '속삭임', '불꽃', '메아리', '등불', '날개', '서약', '잔향', '꿈'];
const DESC = {
  weapon: ['날 위에 오래된 룬이 희미하게 빛난다.', '누군가 손잡이에 이름을 새기다 말았다.', '쥐는 순간 손에 착 감긴다.', '무게 중심이 절묘하다.', '피 냄새가 아직 가시지 않았다.',
    '전장에서 주운 것치고는 상태가 좋다.', '휘두를 때마다 낮은 울음이 들린다.', '대장장이의 낙인이 찍혀 있다.', '날이 빛을 머금고 있다.', '등불 빛에 비추면 무늬가 떠오른다.',
    '이 무기의 전 주인은 돌아오지 못했다.', '심연의 습기에도 녹슬지 않았다.', '손때가 묻어 반들거린다.', '전설 속 장인의 작품을 흉내 냈다.', '끝이 살짝 휘어 있다.'],
  armor: ['안감에 누군가의 기도문이 수놓아져 있다.', '여러 번 기운 흔적이 있다.', '생각보다 가볍다.', '긁힌 자국 하나하나가 생존의 증거다.', '어깨에 낡은 문장이 새겨져 있다.',
    '입으면 묘하게 따뜻하다.', '지하묘지의 먼지가 배어 있다.', '등불 기름 냄새가 난다.', '이음새가 단단하다.', '전 주인의 체온이 남아 있는 듯하다.',
    '화살 구멍이 하나 나 있다.', '움직임을 거의 방해하지 않는다.', '기사단의 보급품이었다.', '어둠 속에서도 희미하게 반짝인다.', '안쪽에 작은 주머니가 달려 있다.'],
  charm: ['가만히 쥐고 있으면 맥박이 느껴진다.', '작은 목소리로 무언가를 속삭인다.', '빛을 받으면 무지개색으로 번진다.', '오래된 소원이 담겨 있다.', '차갑지만 불쾌하지 않다.',
    '등불지기들이 행운의 상징으로 지니던 것이다.', '줄이 몇 번이나 끊어졌다 이어졌다.', '아이의 손재주로 만든 듯 서툴다.', '이름 모를 신의 표식이 새겨져 있다.', '흔들면 맑은 소리가 난다.',
    '심연 바닥에서 건져 올렸다.', '보는 각도에 따라 색이 변한다.', '누군가의 마지막 선물이었다.', '어둠 속에서 은은하게 빛난다.', '만지면 마음이 차분해진다.'],
};

function fmtStat(k, v) { return AFF[k]?.int ? Math.round(v) : AFF[k]?.d ? r2(v) : r3(v); }

function genItems() {
  const list = [], names = new Set();
  let id = 0, guard = 0;
  const TARGET = 3300;
  while (list.length < TARGET && guard++ < TARGET * 6) {
    const slot = wpick({ weapon: 4, armor: 3, charm: 3 });
    const lvl = int(1, 10);
    const rarity = wpick(Object.fromEntries(Object.entries(RARITY).map(([k, v]) => [k, v.w])));
    const R = RARITY[rarity];
    const [bname, bstats] = pick(BASES[slot]);
    const mats = (slot === 'charm' ? CHARM_MAT : MAT).filter(([l]) => Math.abs(l - lvl) <= 1);
    const mat = pick(mats)[1];
    const st = {};
    for (const [k, v] of Object.entries(bstats)) {
      const scale = k === 'dmg' ? 1 + lvl * 0.35 : k === 'maxHp' ? 1 + lvl * 0.4 : k === 'armor' ? 1 + lvl * 0.3 : 1;
      st[k] = (st[k] || 0) + v * scale;
    }
    const pool = Object.fromEntries(Object.entries(AFF).filter(([, a]) => a.w[slot] > 0 && (a.minL || 0) <= lvl && !(a.fixed && rarity === 'common')).map(([k, a]) => [k, a.w[slot]]));
    const affs = [];
    for (let i = 0; i < R.n + (rarity === 'legendary' && chance(0.5) ? 1 : 0); i++) {
      const k = wpick(pool);
      delete pool[k];
      affs.push(k);
      const a = AFF[k];
      st[k] = (st[k] || 0) + (a.fixed ? a.v(lvl) : a.v(lvl) * R.m * flt(0.85, 1.15));
    }
    for (const k in st) { st[k] = fmtStat(k, st[k]); if (!st[k]) delete st[k]; }
    const nfx = Math.floor(R.fx) + (chance(R.fx % 1) ? 1 : 0);
    const fx = [], fpool = Object.fromEntries(Object.entries(FX).map(([k, v]) => [k, v.w]));
    for (let i = 0; i < nfx; i++) { const k = wpick(fpool); delete fpool[k]; fx.push({ id: k, ...FX[k].roll(lvl) }); }
    let name;
    if (rarity === 'legendary') name = `「${pick(LEG_A)} ${pick(LEG_B)}」 ${bname}`;
    else name = `${fx.length ? FX[fx[0].id].word + ' ' : ''}${pick(AFF[affs[0]].pre)} ${mat} ${bname}`;
    if (names.has(name)) continue;
    names.add(name);
    let desc = `${pick(DESC[slot])} ${pick(DESC[slot])}`;
    if (rarity === 'legendary') desc = `${name.match(/「(.+)」/)[1]}에 얽힌 전설이 전해진다. ${pick(DESC[slot])}`;
    list.push({ id: 'i' + pad(++id), name, slot, rarity, lvl, stats: st, fx: fx.length ? fx : undefined, desc });
  }
  const by = s => list.filter(i => i.slot === s).map(obj);
  writeModule('items-weapon.js', `무기 ${by('weapon').length}종`, by('weapon'));
  writeModule('items-armor.js', `방어구 ${by('armor').length}종`, by('armor'));
  writeModule('items-charm.js', `장신구 ${by('charm').length}종`, by('charm'));
  return list;
}

// ═════════════════════════ 5. 특성(레벨업) ═════════════════════════
const PF = [
  ['dmgPct', '힘', [0.08, 0.1, 0.12, 0.15, 0.18, 0.22]], ['atkSpdPct', '신속', [0.08, 0.1, 0.12, 0.14, 0.17, 0.2]],
  ['maxHp', '활력', [15, 20, 25, 30, 40, 50]], ['armor', '강철 피부', [3, 4, 5, 6, 8, 10]],
  ['speedPct', '질주', [0.05, 0.06, 0.07, 0.08, 0.1, 0.12]], ['critPct', '눈썰미', [0.04, 0.05, 0.06, 0.07, 0.08, 0.1]],
  ['critDmgPct', '급소 찌르기', [0.15, 0.2, 0.25, 0.3, 0.4, 0.5]], ['regen', '재생', [0.5, 0.7, 0.9, 1.2, 1.5, 2]],
  ['lifesteal', '피의 갈증', [0.02, 0.025, 0.03, 0.035, 0.04, 0.05]], ['light', '등불 심지', [0.6, 0.8, 1, 1.2, 1.4, 1.6]],
  ['goldPct', '탐욕', [0.15, 0.2, 0.25, 0.3, 0.35, 0.45]], ['xpPct', '통찰', [0.1, 0.12, 0.15, 0.18, 0.22, 0.26]],
  ['areaPct', '확장', [0.1, 0.12, 0.14, 0.16, 0.2, 0.25]], ['dashCdPct', '바람걸음', [0.08, 0.1, 0.12, 0.14, 0.16, 0.2]],
  ['skillCdPct', '집중', [0.08, 0.1, 0.12, 0.14, 0.16, 0.2]], ['thorns', '가시 갑주', [5, 8, 11, 14, 18, 24]],
  ['magnet', '자석', [30, 40, 50, 60, 70, 80]], ['dmg', '근력', [2, 3, 4, 5, 7, 9]],
  ['proj', '분열', [1, 1, 1]], ['pierce', '관통', [1, 1, 1]], ['luck', '행운', [1, 1, 2]],
];
const PFX = {
  burn: ['불꽃 손길', i => ({ ch: r2(0.1 + i * 0.05), pw: 4 + i * 4 })], poison: ['독 묻은 칼날', i => ({ ch: r2(0.15 + i * 0.05), pw: 3 + i * 3 })],
  chill: ['한기', i => ({ ch: r2(0.15 + i * 0.06), pw: 0.4 })], freeze: ['절대 영도', i => ({ ch: r2(0.04 + i * 0.02), pw: 1 })],
  chain: ['연쇄 번개', i => ({ ch: r2(0.1 + i * 0.05), pw: 8 + i * 6 })], explode: ['시체 폭발', i => ({ ch: r2(0.2 + i * 0.1), pw: 10 + i * 8 })],
  vamp: ['포식', i => ({ ch: 1, pw: 1 + i })], execute: ['처형', i => ({ ch: 1, pw: r2(0.2 + i * 0.12) })],
  orbit: ['회전 칼날', () => ({ ch: 1, pw: 1 })], nova: ['돌풍 대시', i => ({ ch: 1, pw: 6 + i * 2 })],
  shield: ['수호 결계', i => ({ ch: 1, pw: 12 + i * 10 })], bolt: ['마탄', i => ({ ch: r2(0.12 + i * 0.05), pw: 8 + i * 5 })],
  midas: ['미다스의 손', i => ({ ch: r2(0.12 + i * 0.06), pw: 3 + i * 2 })],
};
const PACT_A = ['피', '그림자', '폭풍', '잿불', '서리', '별', '망령', '늑대', '용', '까마귀', '뱀', '거인', '달', '태양', '심연', '해골', '독수리', '곰', '여우', '사자'];
const PACT_B = ['계약', '서약', '낙인', '축복', '저주', '맹세', '각인', '의식', '비전', '혈맹'];

function genPerks() {
  const out = [];
  let id = 0;
  for (const [stat, name, vals] of PF) {
    vals.forEach((v, i) => {
      out.push({ id: 'p' + pad(++id), name: `${name} ${ROMAN[i]}`, rarity: i < 2 ? 'common' : i < 4 ? 'rare' : 'epic', minLvl: ['proj', 'pierce', 'luck'].includes(stat) ? 3 + i * 5 : 1 + i * 3, stats: { [stat]: v } });
    });
  }
  for (const [fx, [name, f]] of Object.entries(PFX)) {
    const ranks = fx === 'orbit' ? 3 : 4;
    for (let i = 0; i < ranks; i++) out.push({ id: 'p' + pad(++id), name: `${name} ${ROMAN[i]}`, rarity: i < 1 ? 'rare' : 'epic', minLvl: 2 + i * 4, fx: [{ id: fx, ...f(i) }] });
  }
  const used = new Set();
  const plus = PF.filter(p => !['proj', 'pierce', 'luck'].includes(p[0]));
  while (out.length < 420) {
    const tier = int(0, 3);
    const name = `${pick(PACT_A)}의 ${pick(PACT_B)} ${ROMAN[tier]}`;
    if (used.has(name)) continue;
    used.add(name);
    const [a, b, c] = shuffle([...plus]);
    const st = {};
    st[a[0]] = a[2][Math.min(5, tier + 2)] * 1.6;
    st[b[0]] = b[2][tier];
    st[c[0]] = -c[2][tier] * 0.8;
    for (const k in st) st[k] = fmtStat(k, st[k]);
    const p = { id: 'p' + pad(++id), name, rarity: tier >= 2 ? 'epic' : 'rare', minLvl: 3 + tier * 4, stats: st, pact: true };
    if (chance(0.35)) { const fk = pick(Object.keys(PFX)); p.fx = [{ id: fk, ...PFX[fk][1](Math.min(tier, 2)) }]; }
    out.push(p);
  }
  writeModule('perks.js', `레벨업 특성 ${out.length}개`, out.map(obj));
  return out;
}

// ═════════════════════════ 6. 고서(로어) ═════════════════════════
const STORY = [
  '나는 마지막 등불지기다. 심연의 문이 다시 열렸고, 나는 등불을 들고 내려간다.',
  '지하묘지의 첫 계단은 생각보다 얕았다. 하지만 바람이 아래에서 위로 불어온다. 무언가 숨을 쉬고 있다.',
  '해골 병사들이 순찰을 돈다. 그들은 왕의 근위대였다. 왕은 무엇을 지키라고 명령했을까?',
  '모르가스의 이름을 묘비에서 보았다. "죽어서도 문을 지키리라." 문이란 무엇인가.',
  '버섯 동굴은 따뜻하다. 너무 따뜻하다. 벽이 맥박치는 것을 느낀다.',
  '포자가 등불 빛을 먹는다. 기름을 아껴야 한다. 빛이 꺼지면 길도 사라진다.',
  '실바는 어머니라 불렸다. 처음 이 동굴에 들어온 등불지기들이 길을 잃었을 때 그들을 품어주었다고 한다.',
  '품어주었다는 말의 뜻을 이제 알겠다. 그녀의 뿌리 속에 녹슨 등불들이 박혀 있었다.',
  '얼어붙은 회랑. 숨이 얼어 떨어지는 소리가 들린다. 등불의 온기만이 나를 지켜준다.',
  '얼음 속에 사람들이 갇혀 있다. 모두 등불을 들고 있다. 모두 아래를 향하고 있다.',
  '이스바르는 회랑을 판 거인이다. 그는 무언가를 막기 위해 스스로를 얼렸다고 한다.',
  '거인의 심장은 녹지 않았다. 하지만 그 심장에서 들리는 소리는 경고였다. "내려가지 마라."',
  '용암 심장부. 이곳의 열기는 아래에서 올라온다. 심연은 차가울 것이라 생각했는데.',
  '이그니르는 불씨를 삼켰다. 첫 번째 등불의 불씨를. 그래서 등불지기들은 다시 불을 피울 수 없었다.',
  '불씨를 되찾았다. 등불이 전보다 밝게 타오른다. 이제 마지막 문이 보인다.',
  '별빛 심연. 발밑에 별이 있다. 위가 아래이고 아래가 위다.',
  '노크테스. 원초의 어둠. 그것은 악하지 않다. 단지 모든 빛이 자신에게서 훔쳐간 것이라 믿을 뿐이다.',
  '첫 번째 등불지기는 어둠에게서 빛을 빌렸다. 돌려주겠다고 약속했다. 그 약속은 지켜지지 않았다.',
  '나는 결정해야 한다. 등불을 돌려줄 것인가, 아니면 어둠의 눈을 감길 것인가.',
  '눈이 감겼다. 심연은 고요하다. 하지만 아래로 이어지는 계단이 하나 더 있다. 끝없이.',
];
const J = {
  who: ['광부', '순례자', '도굴꾼', '기사', '견습 마법사', '연금술사', '사냥꾼', '수도승', '음유시인', '탈영병', '지도 제작자', '등불지기', '용병', '약초꾼', '학자'],
  saw: ['벽에 새겨진 손자국', '꺼진 등불 열두 개', '거꾸로 매달린 종', '물에 비친 낯선 별', '끝없이 이어진 계단', '스스로 움직이는 그림자', '핏자국이 이어진 통로', '뼈로 쌓은 제단',
    '얼음 속에 잠든 개', '빛나는 버섯 군락', '깨진 거울 조각', '누군가 남긴 빵 한 조각', '녹아내린 갑옷', '이름이 지워진 묘비', '바닥에 그려진 원', '천장에서 떨어지는 모래'],
  feel: ['손이 떨린다.', '배가 고프다.', '등불 기름이 얼마 남지 않았다.', '누군가 따라오는 것 같다.', '집이 그립다.', '이상하게도 두렵지 않다.', '머리가 아프다.', '노랫소리가 들린다.',
    '발목의 상처가 덧났다.', '동료의 이름이 기억나지 않는다.', '잠들면 안 된다.', '빛이 조금 흔들린다.'],
  adv: ['돌아가야 한다.', '조금만 더 내려가 보자.', '여기서 쉬어 가기로 했다.', '오른쪽 통로는 피해야 한다.', '이 일지를 발견한 자는 내 몫까지 살아라.', '불을 꺼뜨리지 마라.',
    '상인을 믿어라. 그는 이상하지만 정직하다.', '제단에 기도하면 힘이 솟는다.', '빨간 통은 터진다. 조심하라.', '가시 바닥은 숨을 쉰다. 박자를 세라.'],
  place: ['지하묘지', '버섯 동굴', '얼어붙은 회랑', '용암 심장부', '별빛 심연', '무너진 예배당', '잊힌 도서관', '수몰된 광산', '거인의 계단', '등불지기의 탑'],
  era: ['첫 번째 등불의 시대', '긴 겨울의 해', '붉은 달의 세기', '침묵의 왕조', '봉인의 시대', '재의 연대', '두 번째 불씨의 해', '별이 떨어진 밤', '대홍수 이후', '왕이 사라진 해'],
  ruler: ['등불왕 아르덴', '여왕 세리스', '대사제 오르반', '석공장 브라흐', '마법사 일레아', '기사단장 카스', '연금술사 모로', '거인 이스바르', '어머니 실바', '왕자 테오'],
  deed: ['심연의 문을 봉인했다', '첫 등불을 밝혔다', '지하묘지를 세웠다', '거인과 맹약을 맺었다', '불씨를 둘로 나누었다', '별을 땅에 묻었다', '도서관을 불태웠다',
    '얼음 회랑을 팠다', '용암의 강을 다스렸다', '어둠과 거래했다', '모든 등불을 꺼버렸다', '왕관을 심연에 던졌다'],
  after: ['그 대가로 이름을 잃었다.', '그 후로 해가 짧아졌다.', '백성들은 그를 잊었다.', '그 빛은 아직도 꺼지지 않았다.', '아무도 그 이유를 알지 못한다.', '그날 이후 문지기가 생겼다.',
    '그 대가는 후손들이 치렀다.', '노래만이 그날을 기억한다.', '심연은 그 이름을 기억한다.', '그리고 다시는 돌아오지 않았다.'],
  noun: ['등불', '어둠', '별', '뼈', '불씨', '거울', '계단', '문', '왕관', '노래', '그림자', '바람', '눈', '심장', '서약', '얼음', '포자', '재', '피', '길'],
  verb: ['잠든다', '노래한다', '기다린다', '타오른다', '부서진다', '속삭인다', '흐른다', '돌아온다', '사라진다', '깨어난다'],
};
function genLore() {
  const out = [];
  STORY.forEach((t, i) => out.push({ id: 'l' + pad(i + 1), cat: '등불지기의 기록', title: `등불지기의 기록 ${i + 1}`, text: t, story: i + 1 }));
  const used = new Set();
  const counters = {};
  const mk = cat => { counters[cat] = (counters[cat] || 0) + 1; return counters[cat]; };
  while (out.length < 1700) {
    const kind = pick(['journal', 'journal', 'inscription', 'chronicle', 'song', 'note', 'letter']);
    let cat, title, text;
    switch (kind) {
      case 'journal': {
        const who = pick(J.who), day = int(1, 99);
        cat = '모험가의 일지';
        text = `${day}일째. ${pick(J.place)}에서 ${eul(pick(J.saw))} 보았다. ${pick(J.feel)} ${pick(J.adv)}`;
        title = `${who}의 일지 #${mk(cat)}`;
        break;
      }
      case 'inscription': {
        const n = pick(J.noun);
        cat = '비문';
        text = `${iga(n)} ${pick(J.verb)}. ${eul(pick(J.noun))} ${pick(['지켜라', '찾지 마라', '두려워 마라', '잊지 마라', '깨우지 마라'])}. ${pick(J.adv)}`;
        title = `${pick(J.place)}의 비문 #${mk(cat)}`;
        break;
      }
      case 'chronicle': {
        const ru = pick(J.ruler);
        cat = '연대기';
        text = `${pick(J.era)}, ${eun(ru)} ${pick(J.deed)}. ${pick(J.after)} ${pick(J.place)}의 기록은 거기서 끊겨 있다.`;
        title = `연대기 단편 #${mk(cat)}`;
        break;
      }
      case 'song': {
        const a = pick(J.noun), b = pick(J.noun);
        cat = '노래';
        text = `${iga(a)} ${pick(J.verb)}, ${iga(b)} ${pick(J.verb)}. / ${pick(J.place)}의 밤은 길고, / ${eun(pick(J.noun))} 끝내 ${pick(J.verb)}.`;
        title = `${pick(J.who)}의 노래 #${mk(cat)}`;
        break;
      }
      case 'note': {
        const a = pick(ARCH), b = pick(BIOMES);
        cat = '연구 노트';
        text = `${BIOME_KO[b]}의 ${a.n}에 관하여. ${pick(ARCH_LORE[a.k])} ${pick(BIOME_LORE[b])} ${pick(['더 많은 표본이 필요하다.', '등불 빛에 반응한다.', '약점은 아직 모른다.', '무리 지어 다닌다.', '혼자 있을 때 가장 위험하다.'])}`;
        title = `${pick(J.who)}의 연구 노트 #${mk(cat)}`;
        break;
      }
      case 'letter': {
        cat = '부치지 못한 편지';
        text = `사랑하는 ${pick(['어머니', '형', '누이', '딸', '아들', '친구', '스승님', '당신'])}에게. 나는 지금 ${pick(J.place)}에 있어요. ${pick(J.feel)} ${eul(pick(J.saw))} 보았어요. ${pick(['꼭 돌아갈게요.', '날 기다리지 마세요.', '등불을 창가에 두세요.', '이 편지가 닿기를.', '미안해요.'])}`;
        title = `부치지 못한 편지 #${mk(cat)}`;
        break;
      }
    }
    if (used.has(text)) continue;
    used.add(text);
    out.push({ id: 'l' + pad(out.length + 1), cat, title, text });
  }
  writeModule('lore.js', `고서 ${out.length}편 (주요 이야기 ${STORY.length} + 단편)`, out.map(obj));
  return out;
}

// ═════════════════════════ 7. 업적 ═════════════════════════
function genAchievements(mons, bosses) {
  const out = [];
  let id = 0;
  const add = (name, desc, type, n, ref, reward) => out.push({ id: 'a' + pad(++id), name, desc, type, n, ref, reward });
  [10, 25, 50, 100, 200, 350, 500, 750, 1000, 1500, 2000, 3000, 5000, 7500, 10000, 15000, 25000].forEach((n, i) => add(`학살자 ${ROMAN[i % 7]}${i >= 7 ? '+' : ''}`, `적 ${n}마리 처치`, 'kills', n, undefined, 5 + i * 3));
  for (let f = 2; f <= 50; f++) add(`${f}층 도달`, `심연 ${f}층에 도달`, 'floor', f, undefined, f % 4 === 0 ? 15 : 4);
  for (let l = 5; l <= 60; l += 1) add(`레벨 ${l}`, `한 번의 모험에서 레벨 ${l} 달성`, 'level', l, undefined, Math.ceil(l / 5));
  [100, 250, 500, 1000, 2000, 3500, 5000, 7500, 10000, 15000, 20000, 30000, 50000, 75000, 100000].forEach((n, i) => add(`황금 수집가 ${ROMAN[i % 7]}${i >= 7 ? '+' : ''}`, `누적 골드 ${n} 획득`, 'gold', n, undefined, 4 + i * 2));
  for (let n = 5; n <= 1000; n += n < 50 ? 5 : n < 200 ? 25 : 100) add(`수집가 (${n})`, `서로 다른 아이템 ${n}종 발견`, 'items', n, undefined, 3 + Math.floor(n / 25));
  const RK = { common: '일반', magic: '마법', rare: '희귀', epic: '영웅', legendary: '전설' };
  for (const r of Object.keys(RK)) [1, 5, 10, 25, 50, 100, 200].forEach(n => add(`${RK[r]} 감정사 (${n})`, `${RK[r]} 아이템 ${n}종 발견`, 'rarity', n, r, r === 'legendary' ? 10 + n : 3 + Math.floor(n / 10)));
  [1, 5, 10, 20, 40, 60, 80, 100, 150, 200, 300, 400, 600, 800, 1000, 1300, 1700].forEach(n => add(`독서가 (${n})`, `고서 ${n}편 발견`, 'lore', n, undefined, 3 + Math.floor(n / 40)));
  [5, 10, 20, 40, 60, 80, 100, 150, 200, 300, 400, 500, 600, 700, 800].forEach(n => add(`도감 작성자 (${n})`, `서로 다른 몬스터 ${n}종 처치`, 'species', n, undefined, 4 + Math.floor(n / 25)));
  for (const m of mons) {
    if (m.tier > 2 && !chance(0.5)) continue;
    const n = m.tier === 1 ? 25 : m.tier === 2 ? 15 : 5;
    add(`${m.name} 사냥꾼`, `${m.name} ${n}마리 처치`, 'killMon', n, m.id, 2 + m.tier);
  }
  for (const b of bosses) add(`${b.name} 토벌`, `${eul(b.name)} 쓰러뜨림`, 'boss', 1, b.id, b.act ? 20 : 12);
  for (const [k, n] of [['knight', '기사'], ['ranger', '레인저'], ['mage', '마법사'], ['alchemist', '연금술사']]) add(`${n}의 승리`, `${n}로 20층 정복`, 'win', 1, k, 60);
  [1, 5, 10, 25, 50, 100, 200].forEach(n => add(`끈기 (${n})`, `모험 ${n}회 시작`, 'runs', n, undefined, 2 + Math.floor(n / 10)));
  writeModule('achievements.js', `업적 ${out.length}개`, out.map(obj));
}

// ═════════════════════════ 실행 ═════════════════════════
const nRooms = genRooms();
const mons = genMonsters();
const bosses = genBosses(mons);
genItems();
genPerks();
genLore();
genAchievements(mons, bosses);
const total = Object.values(stats).reduce((a, b) => a + b, 0);
for (const [f, n] of Object.entries(stats)) console.log(`${f.padEnd(22)} ${String(n).padStart(7)} 줄`);
console.log(`방 ${nRooms}개 · 합계 ${total} 줄`);
