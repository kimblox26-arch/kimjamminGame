// 절차적 픽셀 캐릭터/몬스터 스프라이트 (16x16, 보스는 2배)
import { canvas, outline, flipH, scaleUp, shade } from './util.js';

const cache = new Map();
const key = o => JSON.stringify(o);

// 사람형: frames[dir][f] (dir 0아래 1왼 2오른 3위, f 0정지 1·2걷기)
export function charFrames(look) {
  const k = 'c' + key(look);
  if (cache.has(k)) return cache.get(k);
  const out = [[], [], [], []];
  for (let f = 0; f < 3; f++) {
    out[0][f] = outline(drawChar(look, 0, f));
    out[3][f] = outline(drawChar(look, 3, f));
    out[2][f] = outline(drawChar(look, 2, f));
    out[1][f] = flipH(out[2][f]);
  }
  const res = look.big ? out.map(d => d.map(c => scaleUp(c, 2))) : out;
  cache.set(k, res);
  return res;
}

function drawChar(L, dir, f) {
  const c = canvas(16, 16), x = c.getContext('2d');
  const R = (a, b, w, h, col) => { if (!col) return; x.fillStyle = col; x.fillRect(a, b, w, h); };
  const P = (a, b, col) => R(a, b, 1, 1, col);
  const skin = L.skin || '#f0c49c', hair = L.hair || '#5a3a22', shirt = L.shirt || '#3a6ea5', pants = L.pants || '#3a3a50';
  const boots = L.boots || '#3a2618', eye = L.eye || '#1a1420';
  const st = f === 0 ? 0 : f === 1 ? 1 : -1; // 걸음
  const bob = f === 0 ? 0 : 0;
  // 망토
  if (L.cape && dir !== 0) R(dir === 3 ? 4 : 4, 8, dir === 3 ? 8 : 3, 7, L.cape);
  if (L.cape && dir === 0) { R(3, 8, 1, 6, L.cape); R(12, 8, 1, 6, L.cape); }
  // 다리
  if (L.robe) {
    R(4, 8, 8, 7, shirt); R(4, 14, 8, 1, shade(shirt, -.3));
    if (dir === 0 || dir === 3) { R(5, 15, 2, 1, boots); R(9, 15, 2, 1, boots); } else R(7, 15, 3, 1, boots);
  } else if (dir === 0 || dir === 3) {
    R(5, 12, 2, 3 - (st === 1 ? 1 : 0), pants); R(9, 12, 2, 3 - (st === -1 ? 1 : 0), pants);
    R(5, 15 - (st === 1 ? 1 : 0), 2, 1, boots); R(9, 15 - (st === -1 ? 1 : 0), 2, 1, boots);
  } else {
    const a = st === 1 ? 1 : st === -1 ? -1 : 0;
    R(6 + a, 12, 2, 3, pants); R(8 - a, 12, 2, 3, shade(pants, -.2));
    R(6 + a, 15, 2, 1, boots); R(8 - a, 15, 2, 1, boots);
  }
  // 몸통
  const by = 8 + bob;
  if (dir === 0 || dir === 3) {
    R(4, by, 8, 4, shirt); R(4, by + 3, 8, 1, L.belt || shade(shirt, -.35));
    const sw = st;
    R(3, by + (sw === 1 ? 0 : 0), 1, 3, shirt); R(12, by, 1, 3, shirt);
    P(3, by + 3 - (sw === 1 ? 1 : 0), skin); P(12, by + 3 - (sw === -1 ? 1 : 0), skin);
    if (L.armor) { R(5, by, 6, 2, L.armor); P(4, by, shade(L.armor, .3)); P(11, by, shade(L.armor, .3)); }
  } else {
    R(5, by, 6, 4, shirt); R(5, by + 3, 6, 1, L.belt || shade(shirt, -.35));
    const a = st === 1 ? 1 : st === -1 ? -1 : 0;
    R(7 + a, by + 1, 2, 3, shade(shirt, -.15)); P(7 + a, by + 4, skin); P(8 + a, by + 4, skin);
    if (L.armor) R(6, by, 4, 2, L.armor);
  }
  // 머리
  const hy = 1 + bob;
  if (dir === 0) {
    R(5, hy + 2, 6, 5, skin); R(4, hy + 3, 1, 3, skin); R(11, hy + 3, 1, 3, skin);
    if (!L.bald) { R(4, hy, 8, 3, hair); R(4, hy + 3, 1, 2, hair); R(11, hy + 3, 1, 2, hair); P(5, hy + 3, hair); if (L.long) { R(3, hy + 3, 1, 6, hair); R(12, hy + 3, 1, 6, hair); } }
    P(6, hy + 4, eye); P(9, hy + 4, eye);
    if (L.blush) { P(5, hy + 5, '#f09a9a'); P(10, hy + 5, '#f09a9a'); }
    if (L.beard) { R(5, hy + 5, 6, 3, L.beard); P(6, hy + 4, eye); }
    else P(7, hy + 6, shade(skin, -.25)), P(8, hy + 6, shade(skin, -.25));
  } else if (dir === 3) {
    R(4, hy, 8, 7, L.bald ? skin : hair); R(4, hy + 3, 1, 3, L.bald ? skin : hair);
    if (L.long) R(4, hy + 6, 8, 3, hair);
  } else {
    R(6, hy + 2, 6, 5, skin); P(12, hy + 4, skin);
    if (!L.bald) { R(5, hy, 7, 2, hair); R(5, hy + 2, 3, 5, hair); P(8, hy + 2, hair); if (L.long) R(4, hy + 3, 3, 6, hair); }
    P(10, hy + 4, eye);
    if (L.beard) R(8, hy + 5, 4, 3, L.beard);
  }
  // 모자
  const hc = L.hatc || '#6a3fa0';
  if (L.hat === 'wizard') { R(3, hy, 10, 1, hc); R(5, hy - 1, 6, 1, hc); R(6, hy - 2, 4, 1, hc); R(7, hy - 3, 2, 1, hc); P(8, hy - 1, '#ffe066'); }
  else if (L.hat === 'hood') { R(4, hy - 1, 8, 3, hc); if (dir !== 0) R(dir === 3 ? 4 : 5, hy, dir === 3 ? 8 : 3, 6, hc); else { R(4, hy + 2, 1, 4, hc); R(11, hy + 2, 1, 4, hc); } }
  else if (L.hat === 'helm') { R(4, hy - 1, 8, 4, hc); R(4, hy + 2, 8, 1, shade(hc, -.3)); if (dir === 0) { R(5, hy + 3, 6, 1, shade(hc, -.4)); P(6, hy + 4, L.eye || '#ff3a3a'); P(9, hy + 4, L.eye || '#ff3a3a'); } P(8, hy - 2, L.plume || hc); }
  else if (L.hat === 'crown') { R(5, hy - 1, 6, 2, '#ffd23f'); P(5, hy - 2, '#ffd23f'); P(8, hy - 2, '#ffd23f'); P(10, hy - 2, '#ffd23f'); P(7, hy - 1, '#e04050'); }
  else if (L.hat === 'band') { R(4, hy + 1, 8, 1, hc); }
  else if (L.hat === 'cap') { R(4, hy - 1, 8, 2, hc); if (dir === 0) R(4, hy + 1, 8, 1, shade(hc, -.3)); if (dir === 2) R(11, hy + 1, 3, 1, hc); }
  else if (L.hat === 'turban') { R(4, hy - 1, 8, 3, hc); P(8, hy, '#e04050'); }
  else if (L.hat === 'ears') { P(4, hy - 1, hair); P(11, hy - 1, hair); P(3, hy - 2, hair); P(12, hy - 2, hair); }
  if (L.horns) { P(4, hy - 1, L.horns); P(3, hy - 2, L.horns); P(11, hy - 1, L.horns); P(12, hy - 2, L.horns); }
  if (L.bandage) for (let y = 1; y < 15; y += 3) R(4, y, 8, 1, shade(skin, -.2));
  if (L.weapon && dir !== 3) { const wx = dir === 1 ? 2 : dir === 2 ? 11 : 13; R(wx, 6, 1, 7, L.weapon); P(wx, 12, '#5a3a1e'); }
  return c;
}

// 몬스터: { dirs:true, f:[dir][f] } 또는 { f:[[오른쪽들],[왼쪽들]] }
export function monFrames(def) {
  const k = 'm' + def.id;
  if (cache.has(k)) return cache.get(k);
  let res;
  if (def.kind === 'human') {
    res = { dirs: true, f: charFrames({ ...def.look, big: def.boss ? 1 : 0 }) };
  } else {
    const fr = [0, 1].map(f => outline(DRAW[def.kind](def.c || [], f)));
    let right = fr, left = fr.map(flipH);
    if (def.boss) { right = right.map(c => scaleUp(c, 2)); left = left.map(c => scaleUp(c, 2)); }
    res = { dirs: false, f: [right, left] };
  }
  cache.set(k, res);
  return res;
}

function ctx16() { const c = canvas(16, 16), x = c.getContext('2d'); const R = (a, b, w, h, col) => { x.fillStyle = col; x.fillRect(a, b, w, h); }; return { c, x, R, P: (a, b, col) => R(a, b, 1, 1, col) }; }
const ell = (R, cx, cy, rx, ry, col) => { for (let y = -ry; y <= ry; y++) { const w = Math.round(rx * Math.sqrt(1 - (y * y) / (ry * ry + .01))); R(cx - w, cy + y, w * 2 + 1, 1, col); } };

const DRAW = {
  blob([a = '#5c5', b = '#2a2'], f) {
    const { c, R, P } = ctx16();
    const rx = f ? 7 : 6, ry = f ? 4 : 5, cy = f ? 11 : 10;
    ell(R, 8, cy, rx, ry, b); ell(R, 8, cy - 1, rx - 1, ry - 1, a);
    P(5, cy - 3, '#fff'); P(6, cy - 3, '#fff');
    R(9, cy - 1, 1, 2, '#1a1420'); R(12 - (f ? 0 : 1), cy - 1, 1, 2, '#1a1420');
    return c;
  },
  shroom([a = '#c33', b = '#f5e6c8'], f) {
    const { c, R, P } = ctx16();
    R(5, 9, 6, 6, b); R(5, 15, 2, 1, b); R(9, 15, 2, 1, b);
    if (f) { P(5, 15, '#0000'); }
    ell(R, 8, 6 + f, 7, 4, a); P(4, 5 + f, '#fff'); P(10, 4 + f, '#fff'); P(7, 7 + f, '#fff'); P(12, 6 + f, '#fff');
    P(9, 11, '#1a1420'); P(11, 11, '#1a1420'); R(9, 13, 3, 1, shade(b, -.3));
    return c;
  },
  bat([a = '#5a3a7a', b = '#9a5aba'], f) {
    const { c, R, P } = ctx16();
    ell(R, 8, 8, 3, 3, a); P(6, 5, a); P(10, 5, a);
    if (f) { R(1, 5, 5, 2, b); R(10, 5, 5, 2, b); R(0, 4, 2, 1, b); R(14, 4, 2, 1, b); }
    else { R(1, 8, 5, 2, b); R(10, 8, 5, 2, b); R(0, 10, 2, 1, b); R(14, 10, 2, 1, b); }
    P(7, 8, '#ff4040'); P(9, 8, '#ff4040'); P(8, 10, '#fff');
    return c;
  },
  wisp([a = '#9ff', b = '#3bd'], f) {
    const { c, R, P } = ctx16();
    ell(R, 8, 8, 4, 4, b); ell(R, 8, 8, 3, 3, a); R(7, 12, 2, 2 + f, b); P(8, 14 + f, b); P(6 + f, 13, b);
    P(7, 7, '#fff'); P(9, 7, '#1a1420'); P(6, 7, '#1a1420');
    return c;
  },
  ghost([a = '#dde', b = '#99b'], f) {
    const { c, R, P } = ctx16();
    ell(R, 8, 7, 5, 5, a); R(3, 7, 11, 6, a);
    for (let i = 0; i < 4; i++) R(3 + i * 3 + f, 13, 2, 2, a);
    R(5, 6, 2, 3, '#1a1420'); R(9, 6, 2, 3, '#1a1420'); R(7, 10, 2, 2, b);
    return c;
  },
  wolf([a = '#777', b = '#555'], f) {
    const { c, R, P } = ctx16();
    R(2, 7, 9, 5, a); R(2, 11, 9, 1, b); R(10, 5, 5, 5, a); R(14, 7, 2, 2, b); P(11, 4, a); P(13, 4, a); P(12, 6, '#ffd23f');
    R(0, 6 + f, 3, 2, a);
    const l = f ? 1 : 0; R(3 + l, 12, 2, 3, b); R(8 - l, 12, 2, 3, b); R(5 - l, 12, 1, 3, a); R(10 + l, 12, 1, 3, a);
    P(15, 9, '#fff');
    return c;
  },
  scorp([a = '#b5651d', b = '#7a3f10'], f) {
    const { c, R, P } = ctx16();
    ell(R, 7, 11, 5, 2, a); R(1, 9, 3, 2, b); R(10, 9, 4, 2, a); R(13, 7, 3, 2, b); R(13, 11, 3, 2, b);
    R(2, 5 + f, 2, 4, a); R(3, 3 + f, 3, 2, a); R(5, 4 + f, 2, 2, '#ff4'); // 꼬리 침
    for (let i = 0; i < 3; i++) R(4 + i * 3 + (f && i % 2 ? 1 : 0), 13, 1, 2, b);
    P(12, 10, '#1a1420');
    return c;
  },
  golem([a = '#8a8580', b = '#5a5550', e = '#7fe3ff'], f) {
    const { c, R, P } = ctx16();
    R(3, 4, 10, 8, a); R(1, 5, 3, 6 + f, b); R(12, 5, 3, 6 - f, b); R(5, 1, 6, 4, a); R(4, 12, 3, 4, b); R(9, 12, 3, 4, b);
    P(6, 2, e); P(9, 2, e); R(6, 7, 4, 2, e); P(4, 5, shade(a, .3)); P(10, 9, shade(a, -.3));
    return c;
  },
  treant([a = '#5a3a1e', b = '#2b7a2e'], f) {
    const { c, R, P } = ctx16();
    ell(R, 8, 4, 7, 4, b); P(3, 2, shade(b, .3)); P(12, 3, shade(b, -.3));
    R(5, 6, 6, 8, a); R(2, 7 + f, 3, 2, a); R(11, 7 - f, 3, 2, a); R(1, 9 + f, 1, 2, a); R(14, 9 - f, 1, 2, a);
    R(4, 14, 3, 2, a); R(9, 14, 3, 2, a);
    P(6, 8, '#ff5a2a'); P(9, 8, '#ff5a2a'); R(6, 11, 4, 1, '#1a1420');
    return c;
  },
  wyrm([a = '#7ab8e8', b = '#3a78b8'], f) {
    const { c, R, P } = ctx16();
    ell(R, 7, 9, 4, 3, a); R(10, 5, 3, 5, a); R(11, 3, 4, 3, a); P(14, 4, '#fff'); P(13, 4, '#1a1420');
    if (f) { R(2, 2, 6, 2, b); R(1, 4, 4, 2, b); } else { R(2, 7, 6, 2, b); R(0, 9, 4, 2, b); }
    R(1, 11, 4, 1, a); R(0, 12, 2, 1, a); R(5, 12, 2, 3, b); R(8, 12, 2, 3, b);
    return c;
  },
  shadow([a = '#2a1a3a', b = '#8a2aff'], f) {
    const { c, R, P } = ctx16();
    ell(R, 8, 8, 6, 6 + f, a); R(2, 12, 12, 3, a);
    for (let i = 0; i < 5; i++) P(2 + i * 3 - f, 15, a);
    R(5, 6, 2, 2, b); R(9, 6, 2, 2, b); P(5, 6, '#fff'); P(9, 6, '#fff'); R(6, 10, 4, 1, b);
    R(3, 1 - f, 1, 3, b); R(12, 1 - f, 1, 3, b);
    return c;
  },
};

// 아이템/오브젝트
export function chestImg(open) {
  const k = 'chest' + open;
  if (cache.has(k)) return cache.get(k);
  const { c, R, P } = ctx16();
  R(2, 6, 12, 9, '#8a5a2c'); R(2, 6, 12, 1, '#b07a42'); R(2, 10, 12, 1, '#5a3415'); R(2, 6, 1, 9, '#d9a93f'); R(13, 6, 1, 9, '#d9a93f');
  if (open) { R(2, 3, 12, 3, '#6b4423'); R(3, 6, 10, 2, '#1a1420'); P(6, 7, '#ffd23f'); P(9, 7, '#ffd23f'); }
  else { R(2, 4, 12, 3, '#a3713d'); R(7, 8, 2, 3, '#ffd23f'); }
  const o = outline(c);
  cache.set(k, o);
  return o;
}
export function signImg() {
  if (cache.has('sign')) return cache.get('sign');
  const { c, R } = ctx16();
  R(7, 9, 2, 7, '#6b4423'); R(2, 3, 12, 7, '#a3713d'); R(2, 3, 12, 1, '#c08a50'); R(4, 5, 8, 1, '#5a3415'); R(4, 7, 6, 1, '#5a3415');
  const o = outline(c);
  cache.set('sign', o);
  return o;
}
export function catFrames() {
  if (cache.has('cat')) return cache.get('cat');
  const fr = [0, 1].map(f => {
    const { c, R, P } = ctx16();
    R(4, 9, 7, 4, '#f0a040'); R(9, 6, 5, 5, '#f0a040'); P(9, 5, '#f0a040'); P(13, 5, '#f0a040'); P(10, 8, '#1a1420'); P(12, 8, '#1a1420');
    R(1, 7 - f, 2, 4, '#f0a040'); R(4, 13, 1, 2 - f, '#c07020'); R(9, 13, 1, 2 - (1 - f), '#c07020'); R(6, 9, 1, 4, '#c07020');
    return outline(c);
  });
  const r = { dirs: false, f: [fr, fr.map(flipH)] };
  cache.set('cat', r);
  return r;
}
export function coinImg() {
  if (cache.has('coin')) return cache.get('coin');
  const c = canvas(8, 8), x = c.getContext('2d');
  x.fillStyle = '#b8860b'; x.fillRect(1, 1, 6, 6); x.fillStyle = '#ffd23f'; x.fillRect(2, 1, 4, 6); x.fillRect(1, 2, 6, 4); x.fillStyle = '#fff6a0'; x.fillRect(3, 2, 1, 2);
  cache.set('coin', c);
  return c;
}
export function bagImg() {
  if (cache.has('bag')) return cache.get('bag');
  const c = canvas(8, 8), x = c.getContext('2d');
  x.fillStyle = '#8a5a2c'; x.fillRect(1, 3, 6, 5); x.fillRect(2, 2, 4, 1); x.fillStyle = '#e8d8b0'; x.fillRect(3, 1, 2, 1); x.fillStyle = '#ffe066'; x.fillRect(3, 5, 2, 1);
  cache.set('bag', outline(c));
  return c;
}
