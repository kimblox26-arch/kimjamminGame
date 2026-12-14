// 타일 정의 + 절차적 픽셀아트 타일
import { canvas, rng, shade } from './util.js';

export const TS = 16;
export const T = {
  GRASS: 0, FLOWER: 1, PATH: 2, WATER: 3, TREE: 4, WALL: 5, WOOD: 6, ROOF: 7, DOOR: 8, SAND: 9,
  CACTUS: 10, SNOW: 11, PINE: 12, ICE: 13, CAVE: 14, ROCK: 15, CRYSTAL: 16, LAVA: 17, BRIDGE: 18, DARK: 19,
  DWALL: 20, FENCE: 21, HWALL: 22, WINDOW: 23, TABLE: 24, SHELF: 25, BED: 26, STAIRS: 27, TALL: 28, STONE: 29,
  FOUNTAIN: 30, CARPET: 31, BUSH: 32, DEADTREE: 33, RUIN: 34, TORCH: 35, ALTAR: 36, COUNTER: 37, ROOF2: 38, VOID: 39,
  SANDWALL: 40, WASTE: 41, PALM: 42,
};
const S = T;
const SOLID = new Set([S.WATER, S.TREE, S.WALL, S.ROOF, S.CACTUS, S.PINE, S.ROCK, S.CRYSTAL, S.LAVA, S.DWALL, S.FENCE, S.HWALL,
  S.WINDOW, S.TABLE, S.SHELF, S.BED, S.FOUNTAIN, S.BUSH, S.DEADTREE, S.RUIN, S.TORCH, S.ALTAR, S.COUNTER, S.ROOF2, S.VOID, S.SANDWALL, S.PALM]);
// 배경 없이 그려지고 아래에 바닥 타일이 깔리는 타일
export const OVER = new Set([S.TREE, S.CACTUS, S.PINE, S.ROCK, S.CRYSTAL, S.BUSH, S.DEADTREE, S.FENCE, S.RUIN, S.TORCH, S.ALTAR, S.PALM]);
export const ANIM = new Set([S.WATER, S.LAVA, S.TORCH, S.FOUNTAIN]);
export const solid = id => SOLID.has(id);
export const FLOORISH = id => !SOLID.has(id);

const cache = new Map();
export function tileImg(id, v = 0, f = 0) {
  const k = id * 64 + v * 4 + f;
  let c = cache.get(k);
  if (!c) { c = draw(id, v, f); cache.set(k, c); }
  return c;
}

function draw(id, v, f) {
  const c = canvas(TS, TS), x = c.getContext('2d'), r = rng(id * 977 + v * 131 + 7);
  const R = (a, b, w, h, col) => { x.fillStyle = col; x.fillRect(a, b, w, h); };
  const P = (a, b, col) => R(a, b, 1, 1, col);
  const speck = (base, cols, n, sz = 1) => { R(0, 0, 16, 16, base); for (let i = 0; i < n; i++) R((r() * 16) | 0, (r() * 16) | 0, sz, sz, cols[(r() * cols.length) | 0]); };
  const circ = (cx, cy, rad, col) => { for (let yy = -rad; yy <= rad; yy++) for (let xx = -rad; xx <= rad; xx++) if (xx * xx + yy * yy <= rad * rad + rad * .6) P(cx + xx, cy + yy, col); };
  const bricks = (base, mortar, h = 4) => {
    R(0, 0, 16, 16, base);
    for (let y = 0; y < 16; y += h) { R(0, y + h - 1, 16, 1, mortar); const o = (y / h) % 2 ? 4 : 0; for (let xx = o; xx < 16; xx += 8) R(xx, y, 1, h - 1, mortar); }
    for (let i = 0; i < 6; i++) P((r() * 16) | 0, (r() * 16) | 0, shade(base, .12));
  };
  switch (id) {
    case S.GRASS: speck('#5c9e3c', ['#6db84b', '#4c8a32', '#78c257'], 14); for (let i = 0; i < 4; i++) { const a = (r() * 15) | 0, b = (r() * 14) | 0; R(a, b, 1, 2, '#4a8530'); } break;
    case S.FLOWER: draw0(x, S.GRASS, v); for (let i = 0; i < 3; i++) { const a = 2 + ((r() * 12) | 0), b = 2 + ((r() * 12) | 0), col = ['#ff6b8a', '#ffe066', '#fff', '#c89bff'][(r() * 4) | 0]; P(a, b, col); P(a + 1, b, col); P(a, b + 1, col); P(a + 1, b + 1, '#ffd23f'); } break;
    case S.TALL: draw0(x, S.GRASS, v); for (let i = 0; i < 7; i++) { const a = (r() * 15) | 0, b = 3 + ((r() * 10) | 0); R(a, b, 1, 3, '#3f7a28'); P(a, b - 1, '#86cc5e'); } break;
    case S.PATH: speck('#c8a46a', ['#b6915a', '#d9b884', '#a98352'], 16); break;
    case S.SAND: speck('#e4c87c', ['#d5b666', '#f0da9c', '#cdaa5c'], 14); if (v === 1) { R(3, 9, 5, 1, '#d1b064'); R(9, 4, 4, 1, '#d1b064'); } break;
    case S.SNOW: speck('#eef3f9', ['#dbe5f0', '#ffffff', '#cfdceb'], 12); break;
    case S.ICE: R(0, 0, 16, 16, '#a9d9f2'); for (let i = 0; i < 3; i++) { const a = (r() * 12) | 0; for (let k = 0; k < 4; k++) P(a + k, 12 - k - i * 4 + 4, '#e4f6ff'); } P(3, 3, '#fff'); break;
    case S.CAVE: speck('#4b4139', ['#3b332d', '#5a4f45', '#443a33'], 18); break;
    case S.DARK: R(0, 0, 16, 16, '#2b2535'); R(0, 0, 16, 1, '#362e43'); R(0, 0, 1, 16, '#362e43'); R(8, 8, 8, 1, '#231e2c'); for (let i = 0; i < 4; i++) P((r() * 16) | 0, (r() * 16) | 0, '#3d3449'); break;
    case S.WASTE: speck('#4a3f50', ['#3d3343', '#574b5e', '#5e3f4a'], 16); break;
    case S.STONE: R(0, 0, 16, 16, '#aaa59c'); R(0, 7, 16, 1, '#8f8a81'); R(7, 0, 1, 7, '#8f8a81'); R(12, 8, 1, 8, '#8f8a81'); R(3, 8, 1, 8, '#8f8a81'); for (let i = 0; i < 5; i++) P((r() * 16) | 0, (r() * 16) | 0, '#bdb8ae'); break;
    case S.WOOD: R(0, 0, 16, 16, '#a3713d'); for (let y = 3; y < 16; y += 4) R(0, y, 16, 1, '#87592c'); R(5 + v, 0, 1, 3, '#87592c'); R(11, 4, 1, 3, '#87592c'); R(2, 8, 1, 3, '#87592c'); P(9, 13, '#b8834a'); break;
    case S.CARPET: R(0, 0, 16, 16, '#8a2636'); R(1, 0, 1, 16, '#d9a93f'); R(14, 0, 1, 16, '#d9a93f'); for (let y = 2; y < 16; y += 6) { P(7, y, '#d9a93f'); P(8, y, '#d9a93f'); P(7, y + 1, '#d9a93f'); P(8, y + 1, '#d9a93f'); } break;
    case S.WATER: case S.LAVA: {
      const lava = id === S.LAVA;
      R(0, 0, 16, 16, lava ? '#c8380c' : '#3576c8');
      for (let i = 0; i < 5; i++) { const yy = (i * 4 + f * 1 + v) % 16, xx = (i * 7 + f * 2 + v * 3) % 16; R(xx, yy, 4, 1, lava ? '#ff9a2a' : '#5f9be6'); P((xx + 2) % 16, (yy + 1) % 16, lava ? '#ffd35a' : '#9fc6ff'); }
      if (lava && f % 2) circ((v * 5 + 4) % 12 + 2, (v * 3 + 6) % 12 + 2, 1, '#ffd35a');
      break;
    }
    case S.BRIDGE: R(0, 0, 16, 16, '#3576c8'); R(0, 1, 16, 14, '#8d5f2f'); for (let xx = 0; xx < 16; xx += 4) R(xx, 1, 1, 14, '#6b441e'); R(0, 1, 16, 1, '#b07a42'); R(0, 14, 16, 1, '#5a3818'); break;
    case S.VOID: R(0, 0, 16, 16, '#09060f'); for (let i = 0; i < 3; i++) P((r() * 16) | 0, (r() * 16) | 0, ['#3a1f5a', '#5a2f7a', '#21123a'][i]); break;
    case S.TREE: R(7, 10, 3, 6, '#6b4423'); P(7, 15, '#4e2f14'); circ(8, 7, 6, '#2b7a2e'); circ(7, 6, 4, '#3d9a3a'); circ(6, 5, 2, '#5cba4c'); for (let i = 0; i < 5; i++) P(3 + ((r() * 10) | 0), 3 + ((r() * 8) | 0), '#1f5d22'); break;
    case S.PALM: R(7, 6, 2, 10, '#8a6a3a'); P(7, 9, '#6b4f28'); P(8, 12, '#6b4f28'); for (const [dx, dy] of [[-5, 1], [5, 1], [-3, -2], [3, -2], [0, -4]]) for (let k = 0; k < 4; k++) P(8 + Math.round(dx * k / 3), 5 + Math.round(dy * k / 3) + (k > 2 ? 1 : 0), '#3e9a3a'); circ(8, 5, 1, '#2d7a2a'); break;
    case S.BUSH: circ(8, 10, 5, '#2f7f30'); circ(7, 9, 3, '#46a33f'); P(5, 8, '#6cc45a'); P(10, 12, '#e04050'); P(6, 12, '#e04050'); break;
    case S.PINE: R(7, 12, 2, 4, '#5a3a1e'); for (let y = 0; y < 12; y++) { const w = Math.floor(y / 1.6) + 1; R(8 - w, y + 1, w * 2, 1, y % 4 === 3 ? '#1f4a33' : '#2d5e40'); if (y % 4 === 0) R(8 - w, y + 1, w, 1, '#e9f2f7'); } break;
    case S.DEADTREE: R(7, 6, 2, 10, '#4a3a33'); R(4, 4, 1, 4, '#4a3a33'); R(4, 7, 3, 1, '#4a3a33'); R(10, 3, 1, 5, '#4a3a33'); R(9, 7, 2, 1, '#4a3a33'); R(6, 2, 1, 4, '#4a3a33'); P(12, 2, '#4a3a33'); P(11, 3, '#4a3a33'); break;
    case S.CACTUS: R(6, 3, 4, 13, '#3b8f3b'); R(7, 3, 1, 13, '#5bb35b'); R(2, 6, 2, 5, '#3b8f3b'); R(2, 10, 4, 2, '#3b8f3b'); R(12, 4, 2, 6, '#3b8f3b'); R(10, 9, 3, 2, '#3b8f3b'); P(8, 6, '#e0f0c0'); P(8, 11, '#e0f0c0'); break;
    case S.ROCK: circ(8, 10, 5, '#77706a'); circ(7, 9, 3, '#8c857e'); P(5, 7, '#a59e96'); R(4, 14, 9, 1, '#4c4641'); P(10, 11, '#5f5953'); break;
    case S.CRYSTAL: for (const [cx, h, col] of [[5, 9, '#4fb6e8'], [9, 12, '#7fe3ff'], [12, 7, '#3c95d0']]) { R(cx - 1, 15 - h, 3, h, col); P(cx, 14 - h, col); P(cx - 1, 15 - h + 1, '#d8f8ff'); } break;
    case S.RUIN: R(4, 3, 8, 13, '#c9a26b'); R(3, 2, 10, 2, '#b08850'); R(5, 4, 1, 11, '#ddb984'); R(9, 8, 3, 2, '#a07a45'); R(10, 2, 3, 2, '#e4c87c'); break;
    case S.TORCH: R(7, 7, 2, 9, '#5a3a1e'); R(6, 6, 4, 2, '#3a2a1a'); { const fl = [[8, 2], [7, 3], [8, 3], [9, 3], [7, 4], [8, 4], [9, 4], [8, 5]]; for (const [a, b] of fl) P(a + (f % 2 && b < 4 ? 1 : 0) - (f === 2 && b === 2 ? 1 : 0), b, b < 4 ? '#ffe066' : '#ff8a2a'); } break;
    case S.ALTAR: R(2, 8, 12, 8, '#8f8a99'); R(1, 7, 14, 2, '#b3aec0'); R(3, 10, 10, 1, '#6e6a78'); circ(8, 4, 2, '#ffe680'); P(8, 4, '#fff'); break;
    case S.FENCE: R(0, 6, 16, 2, '#9b6b3a'); R(0, 11, 16, 2, '#9b6b3a'); R(2, 4, 2, 11, '#7d5228'); R(12, 4, 2, 11, '#7d5228'); P(2, 4, '#b88a52'); P(12, 4, '#b88a52'); break;
    case S.WALL: bricks('#8a8a90', '#66666c'); break;
    case S.DWALL: bricks('#3e3449', '#231d2b'); R(0, 0, 16, 1, '#54476a'); break;
    case S.SANDWALL: bricks('#c69e66', '#9d7a48', 5); break;
    case S.HWALL: R(0, 0, 16, 16, '#dccbaa'); R(0, 0, 2, 16, '#8a5a2c'); R(14, 0, 2, 16, '#8a5a2c'); R(0, 14, 16, 2, '#8a5a2c'); for (let i = 0; i < 4; i++) P(3 + ((r() * 10) | 0), (r() * 13) | 0, '#cdbb98'); break;
    case S.WINDOW: draw0(x, S.HWALL, 0); R(4, 3, 8, 8, '#5a3a1e'); R(5, 4, 6, 6, '#7ab8e8'); R(7, 4, 1, 6, '#5a3a1e'); R(5, 6, 6, 1, '#5a3a1e'); P(5, 4, '#d8f0ff'); R(3, 11, 10, 1, '#8a5a2c'); break;
    case S.DOOR: draw0(x, S.HWALL, 0); R(3, 2, 10, 14, '#6b4423'); R(4, 3, 8, 13, '#8a5a2c'); R(7, 3, 1, 13, '#6b4423'); P(10, 9, '#ffd23f'); R(3, 1, 10, 1, '#4e2f14'); break;
    case S.ROOF: case S.ROOF2: {
      const b = id === S.ROOF ? '#3d5ca8' : '#b0413e';
      R(0, 0, 16, 16, b); for (let y = 0; y < 16; y += 4) { R(0, y + 3, 16, 1, shade(b, -.35)); const o = (y / 4) % 2 ? 0 : 4; for (let xx = o; xx < 16; xx += 8) R(xx, y, 1, 3, shade(b, -.2)); R(0, y, 16, 1, shade(b, .15)); }
      break;
    }
    case S.TABLE: draw0(x, S.WOOD, 0); R(1, 4, 14, 8, '#7b4a22'); R(1, 4, 14, 2, '#9a6332'); R(2, 12, 2, 3, '#5a3415'); R(12, 12, 2, 3, '#5a3415'); P(5, 6, '#ffe0a0'); P(6, 6, '#e8e8e8'); break;
    case S.COUNTER: draw0(x, S.WOOD, 0); R(0, 3, 16, 11, '#6e4220'); R(0, 3, 16, 3, '#a8733e'); R(0, 13, 16, 1, '#4a2a12'); break;
    case S.SHELF: draw0(x, S.HWALL, 0); R(1, 1, 14, 15, '#5a3a1e'); for (let y = 2; y < 15; y += 5) { for (let xx = 2; xx < 14; xx += 2) R(xx, y, 2, 4, ['#a33', '#36a', '#3a5', '#da3', '#839', '#d74'][(r() * 6) | 0]); R(1, y + 4, 14, 1, '#3a2410'); } break;
    case S.BED: draw0(x, S.WOOD, 0); R(2, 1, 12, 14, '#6b4423'); R(3, 2, 10, 4, '#f2f2f2'); R(3, 6, 10, 8, '#b33a4a'); R(3, 6, 10, 1, '#d4586a'); break;
    case S.STAIRS: R(0, 0, 16, 16, '#4a4550'); for (let y = 0; y < 16; y += 4) { R(0, y, 16, 3, '#7a7580'); R(0, y, 16, 1, '#9a95a0'); } break;
    case S.FOUNTAIN: draw0(x, S.STONE, 0); circ(8, 8, 7, '#8f8a81'); circ(8, 8, 6, '#4d8fd8'); circ(8, 8, 2, '#c9c4ba'); P(8, 4 + (f % 2), '#bfe0ff'); P(7, 5 - (f % 2), '#9fc6ff'); P(9, 5, '#9fc6ff'); break;
  }
  return c;
}
// 다른 타일 그림을 배경으로 먼저 깔기
function draw0(x, id, v) { x.drawImage(tileImg(id, v, 0), 0, 0); }
