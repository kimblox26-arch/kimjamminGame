/* 파도 시뮬레이터 - city.js
   건물·시설: 흐르는 물의 항력 F = ½ρCd·u²·h + 정수압 차이로 손상 → 붕괴
   창문: 수압 p = ρgh + ½ρu² 가 유리 강도를 넘으면 깨짐 → 실내 침수
   잔해: 부력(밀도<1 이면 뜸)·항력으로 떠내려가고 건물에 부딪혀 피해를 줌 */
(function (root) {
'use strict';
const WS = root.WS;
const { G, DX, N, RHO, S, clamp, cell } = WS;
const rand = WS.rand;

const T = WS.BTYPES = {
  house:   { cap: 13e3, wood: 1, fh: 3.0 },
  life:    { cap: 5e3, wood: 1, fh: 2.6 },
  snack:   { cap: 6e3, wood: 1, fh: 3.0, sign: '매점' },
  busstop: { cap: 5e3, wood: 1, fh: 2.6 },
  cafe:    { cap: 45e3, fh: 3.4, sign: '카페' },
  store:   { cap: 45e3, fh: 4.0, sign: '편의점' },
  gas:     { cap: 35e3, fh: 5.2, sign: '주유소' },
  hotel:   { cap: 750e3, fh: 3.3, sign: 'HOTEL', refuge: 1 },
  apart:   { cap: 700e3, fh: 2.9, refuge: 1, sign: '아파트' },
  office:  { cap: 520e3, fh: 3.6, refuge: 1 },
  hospital:{ cap: 480e3, fh: 3.6, sign: '병원', refuge: 1 },
  school:  { cap: 320e3, fh: 3.6, sign: '학교', refuge: 1 },
  mall:    { cap: 220e3, fh: 4.5, sign: '마트' },
  police:  { cap: 220e3, fh: 3.5, sign: '경찰서' },
  fire:    { cap: 220e3, fh: 4.5, sign: '소방서' },
  factory: { cap: 140e3, fh: 7.5, sign: '수산물 가공' },
  tower:   { cap: 950e3, fh: 15, cd: 0.35, refuge: 1, sign: '대피타워' },
  shelter: { cap: 500e3, fh: 3.5, sign: '대피소', refuge: 2 }
};
const LAYOUT = [
  ['life', 466, 4, 1], ['snack', 492, 8, 1],
  ['hotel', 516, 26, 12], ['cafe', 548, 10, 2], ['store', 562, 10, 1], ['house', 576, 9, 2], ['house', 589, 9, 2],
  ['busstop', 603, 6, 1], ['apart', 616, 20, 15], ['gas', 672, 22, 1], ['house', 699, 9, 2], ['house', 712, 9, 1],
  ['school', 727, 34, 4], ['tower', 767, 8, 1], ['hospital', 783, 28, 6], ['house', 866, 9, 2], ['house', 879, 10, 1],
  ['house', 893, 9, 2], ['fire', 908, 18, 2], ['mall', 932, 32, 3], ['office', 970, 16, 8], ['house', 992, 9, 2],
  ['store', 1005, 10, 1], ['apart', 1020, 22, 12], ['police', 1048, 18, 3], ['house', 1072, 9, 2], ['house', 1085, 9, 2],
  ['house', 1098, 10, 1], ['cafe', 1112, 10, 2], ['factory', 1130, 44, 1], ['house', 1182, 9, 2], ['house', 1195, 9, 1],
  ['apart', 1210, 20, 10], ['house', 1236, 9, 2], ['school', 1252, 30, 3], ['house', 1290, 9, 2], ['house', 1303, 10, 2],
  ['store', 1318, 10, 1], ['office', 1335, 14, 6], ['house', 1356, 9, 2], ['house', 1369, 9, 1], ['house', 1382, 10, 2],
  ['apart', 1398, 22, 14], ['house', 1426, 9, 2], ['house', 1440, 9, 2], ['cafe', 1454, 10, 2], ['house', 1470, 10, 1],
  ['house', 1484, 9, 2], ['mall', 1500, 28, 2], ['house', 1535, 9, 2], ['house', 1548, 9, 1], ['house', 1562, 10, 2],
  ['house', 1578, 9, 2], ['house', 1592, 9, 2], ['house', 1606, 10, 1], ['shelter', 1890, 30, 2],
  ['house', 1935, 9, 1], ['house', 1950, 9, 2]
];
const WALLC = ['#efe3cf', '#e2d3b8', '#f3ece0', '#d7dfe3', '#ead2c8', '#e9dcc0', '#d9e4d3', '#e8d0b0'];
const ROOFC = ['#b5483a', '#4f6d8a', '#6b4e3a', '#7a8a52', '#a2563c', '#38556e'];
const TOWERC = ['#c9d3dc', '#d8cfc2', '#bfc8cf', '#e0d6c6', '#cbd5cf'];

WS.buildings = []; WS.props = []; WS.debris = []; WS.fires = []; WS.pier = null;
WS.stat = {};

function gmin(x0, x1) { let g = 1e9; for (let i = cell(x0); i <= cell(x1); i++) g = Math.min(g, WS.ground(i)); return g; }

WS.resetCity = function () {
  const R = WS.rng(4242);
  WS.buildings.length = 0; WS.props.length = 0; WS.debris.length = 0; WS.fires.length = 0;
  WS.stat = { win: 0, col: 0, dead: 0, safe: 0, swept: 0, cars: 0 };
  for (const [type, x, w, fl] of LAYOUT) {
    const t = T[type];
    const fh = t.fh, base = gmin(x, x + w);
    const tall = ['hotel', 'apart', 'office', 'hospital', 'school', 'mall', 'police', 'fire', 'shelter'].includes(type);
    let cols = Math.max(1, Math.floor((w - 1.2) / 2.6));
    if (type === 'tower' || type === 'busstop' || type === 'gas' || type === 'life') cols = type === 'life' ? 1 : 0;
    if (type === 'factory') cols = 6;
    const B = {
      type, t, x, w, fl, fh, base, H: fl * fh, cap: t.cap * (0.85 + R() * 0.3), cd: t.cd || 1.5, wood: !!t.wood,
      refuge: !!t.refuge, cols, win: new Uint8Array(fl * cols), thr: new Float32Array(fl * cols), door: 0, inW: base,
      st: 'ok', ang: 0, av: 0, ct: 0, dmg: 0, drop: 0, dir: 1, F: 0, sign: t.sign || '', R: R(),
      col: tall ? TOWERC[(R() * TOWERC.length) | 0] : WALLC[(R() * WALLC.length) | 0],
      roof: ROOFC[(R() * ROOFC.length) | 0], spots: 0, rubble: 0, lit: new Uint8Array(fl * cols)
    };
    if (type === 'hotel') B.col = '#f1efe9';
    if (type === 'hospital') B.col = '#f4f6f7';
    if (type === 'fire') B.col = '#e7e1d8';
    if (type === 'police') B.col = '#e8edf2';
    for (let k = 0; k < B.thr.length; k++) { B.thr[k] = 7000 + R() * 9000; B.lit[k] = R() < 0.35 ? 1 : 0; }
    B.top = type === 'tower' ? base + 15 : base + B.H;
    B.capP = type === 'tower' ? 60 : type === 'shelter' ? 999 : fl * 18;
    WS.buildings.push(B);
  }
  // 소품: 나무, 가로등, 전봇대, 신호등, 사이렌, 파라솔, 벤치, 놀이터
  const P = (kind, x, o) => WS.props.push(Object.assign({ kind, x, st: 'up', ang: 0, av: 0, dir: 1, base: WS.ground(cell(x)), t: 0 }, o || {}));
  for (const x of [474, 488, 503, 509, 545, 560]) P('palm', x, { h: 7 + R() * 3, cap: 2200 });
  for (const [x, c] of [[476, 0], [481, 1], [486, 2], [497, 3], [505, 4]]) P('umb', x, { c, cap: 250 });
  for (let x = 820; x < 862; x += 8) P('tree', x + R() * 3, { h: 6 + R() * 3, cap: 3500 });
  for (const x of [652, 760, 905, 1068, 1180, 1250, 1350, 1466, 1528, 1620]) P('tree', x, { h: 5 + R() * 3, cap: 3500 });
  for (let x = 1660; x < 1995; x += 9 + R() * 10) if (x < 1880 || x > 1925) P('pine', x, { h: 7 + R() * 5, cap: 9000 });
  P('bench', 826, { cap: 1500 }); P('bench', 846, { cap: 1500 }); P('slide', 836, { cap: 2500 }); P('swing', 854, { cap: 2500 });
  for (let x = 520; x < 1640; x += 36) P('lamp', x + 8, { cap: 2500 });
  for (let x = 530; x < 1650; x += 48) P('pole', x, { cap: 6000 });
  P('light', 612, { cap: 2500 }); P('light', 1012, { cap: 2500 });
  for (const x of [500, 765, 1065, 1405, 1875]) P('siren', x, { cap: 12000 });
  P('parking', 641, { w: 27, cap: 1e12 });
  WS.props.forEach(p => { p.base = WS.ground(cell(p.x)); });
  // 부두
  const secs = [];
  for (let x = 330; x < 446; x += 8) secs.push({ x0: x, x1: Math.min(446, x + 8), st: 'ok' });
  WS.pier = { x0: 330, x1: 446, deck: 4.0, secs };
  // 정박한 어선
  for (const [x, c] of [[352, '#e8eef2'], [372, '#f2d6a2'], [392, '#cfe3ea']]) WS.addDebris({ kind: 'boat', x, y: 0.4, w: 7, h: 1.6, dens: 0.3, moor: x, c });
};

/* ---------- 잔해 ---------- */
WS.addDebris = function (o) {
  if (WS.debris.length > 380) { const k = WS.debris.findIndex(d => d.kind !== 'boat'); WS.debris.splice(k < 0 ? 0 : k, 1); }
  WS.debris.push(Object.assign({ vx: 0, vy: 0, a: 0, va: 0, c: '#8d6e4f', t: 0, gr: 0 }, o));
};
function blockingBuilding(x, yb) {
  for (const B of WS.buildings) {
    if (B.st !== 'ok' || B.type === 'tower' || B.type === 'busstop' || B.type === 'life' || B.type === 'gas') continue;
    if (x > B.x && x < B.x + B.w && yb < B.top - 0.5) return B;
  }
  return null;
}
WS.blockingBuilding = blockingBuilding;
function updateDebris(dt) {
  const h = S.h, hu = S.hu, b = S.b;
  for (let k = WS.debris.length - 1; k >= 0; k--) {
    const d = WS.debris[k];
    d.t += dt;
    const i = cell(d.x), hw = h[i], gnd = b[i], surf = gnd + hw;
    const hh = d.h * 0.5, bot = d.y - hh;
    const sub = hw > 0.02 ? clamp((surf - bot) / d.h, 0, 1) : 0;
    const u = hw > 0.02 ? hu[i] / hw : 0;
    d.vy += (-G + G * sub / d.dens) * dt;
    d.vy *= 1 - Math.min(1, 3 * sub * dt);
    d.vx += (u - d.vx) * Math.min(1, sub * 2.2 * dt / Math.max(0.6, d.dens));
    if (d.moor != null) {
      if (Math.abs(u) > 2.2 || surf > 3.5) { d.moor = null; WS.note('boat', d.x); }
      else d.vx += (d.moor - d.x) * 0.4 * dt - d.vx * 0.5 * dt;
    }
    if (d.gr && sub < 0.2) d.vx *= 1 - Math.min(1, 6 * dt);
    let nx = d.x + d.vx * dt;
    const j = cell(nx);
    if (b[j] > bot + 0.45 && j !== i) { d.vx *= -0.2; nx = d.x; }
    const B = Math.abs(d.vx) > 0.3 ? blockingBuilding(nx, bot) : null;
    if (B) {
      const m = d.dens * 1000 * d.w * d.h, imp = m * Math.abs(d.vx);
      if (imp > 3000) { B.dmg += imp / B.cap * 0.05; hitWindow(B, d.y); WS.snd('thud', nx, Math.min(1, imp / 30000)); }
      d.vx *= -0.15; nx = d.x;
    }
    d.x = nx;
    d.y += d.vy * dt;
    const gn = b[cell(d.x)];
    if (d.y - hh < gn) { d.y = gn + hh; if (d.vy < 0) d.vy = -d.vy * 0.15; d.gr = 1; } else d.gr = sub > 0.1 ? 0 : d.gr;
    if (sub > 0.05 && d.kind !== 'boat') d.va += (rand() - 0.5) * Math.abs(u) * 2 * dt;
    d.va *= 1 - Math.min(1, 1.5 * dt);
    if (d.gr && sub < 0.3) { const tgt = Math.round(d.a / Math.PI) * Math.PI; d.a += (tgt - d.a) * Math.min(1, 3 * dt); d.va *= 0.8; }
    if (d.kind === 'boat' && sub > 0) d.a += (-(WS.surf(d.x + 2) - WS.surf(d.x - 2)) / 4 * 0.6 - d.a) * Math.min(1, 3 * dt);
    d.a += d.va * dt;
    if (d.x < 2 || d.x > WS.L - 2) WS.debris.splice(k, 1);
  }
}

/* ---------- 건물 ---------- */
function surfAt(i) { return S.h[i] > 0.01 ? S.h[i] + S.b[i] : -99; }
function shards(x, y, n) {
  for (let k = 0; k < n; k++) WS.fx(1, x + (rand() - 0.5) * 1.2, y + rand() * 1.2, (rand() - 0.5) * 5, rand() * 3, 2 + rand() * 2, 0.08 + rand() * 0.12);
}
function winX(B, c) { return B.x + 0.6 + (c + 0.5) * (B.w - 1.2) / B.cols; }
WS.winX = winX;
function breakWin(B, k) {
  if (B.win[k] === 2) return;
  B.win[k] = 2; WS.stat.win++;
  const f = (k / B.cols) | 0, c = k % B.cols;
  shards(winX(B, c), B.base + f * B.fh + 1.0, 8);
  WS.snd('glass', winX(B, c), 0.8);
  WS.note('window', B.x);
}
function hitWindow(B, y) {
  if (!B.cols) return;
  const f = clamp(Math.floor((y - B.base) / B.fh), 0, B.fl - 1), c = (rand() * B.cols) | 0;
  breakWin(B, f * B.cols + c);
}
function collapse(B) {
  if (B.st !== 'ok') return;
  B.st = B.wood || B.H < 6 ? 'fall' : 'crumble';
  B.ct = 0; B.av = 0; B.dir = B.F >= 0 ? 1 : -1;
  WS.stat.col++;
  WS.snd(B.wood ? 'crash' : 'rumble', B.x + B.w / 2, 1);
  WS.note(B.wood ? 'houseGone' : 'collapse', B.x);
  if (B.type === 'gas') { WS.fires.push({ x: B.x + B.w / 2, life: 70 + rand() * 30, t: 0 }); WS.note('fire', B.x); WS.snd('boom', B.x, 1); }
}
WS.collapse = collapse;
function updateBuilding(B, dt) {
  if (B.st === 'ok') {
    const iL = cell(B.x - 0.6), iR = cell(B.x + B.w + 0.6);
    const eL = surfAt(iL), eR = surfAt(iR), eM = surfAt(cell(B.x + B.w / 2));
    const dL = Math.max(0, eL - B.base), dR = Math.max(0, eR - B.base);
    const eta = Math.max(eL, eR, eM);
    if (eta < B.base + 0.02 && B.inW <= B.base + 0.01) { B.F = 0; return; }
    let q = 0, hs = 0;
    for (let i = iL; i <= iR; i += 3) if (S.h[i] > 0.05) { q += S.hu[i]; hs += S.h[i]; }
    const u = hs > 0 ? q / hs : 0, d = Math.max(dL, dR);
    const F = 0.5 * RHO * B.cd * u * Math.abs(u) * d + 0.15 * RHO * G * (dL * dL - dR * dR);
    B.F = F;
    if (Math.abs(F) > B.cap) B.dmg += (Math.abs(F) / B.cap - 1) * dt * 1.2 + 0.1 * dt;
    if (B.dmg >= 1) { collapse(B); return; }
    // 물보라: 빠른 흐름이 건물 벽을 때림 (시각 효과)
    if (Math.abs(u) > 2.2 && d > 0.4 && rand() < dt * Math.abs(u) * 3) {
      const fx = u > 0 ? B.x : B.x + B.w, sy = (u > 0 ? eL : eR);
      for (let k = 0; k < 4; k++) WS.fx(0, fx - Math.sign(u) * 0.3, sy, -Math.sign(u) * rand() * 2, Math.abs(u) * (0.6 + rand() * 0.6), 0.8, 0.08 + rand() * 0.12);
    }
    // 창문 (수압 p = ρgh + ½ρu²)
    if (B.cols) {
      const pdyn = 0.5 * RHO * u * u;
      for (let f = 0; f < B.fl; f++) {
        const yb = B.base + f * B.fh + 0.9;
        if (yb > eta) break;
        const p = RHO * G * (eta - yb) + pdyn - RHO * G * Math.max(0, B.inW - yb);
        for (let c = 0; c < B.cols; c++) {
          const k = f * B.cols + c;
          if (B.win[k] === 2) continue;
          if (p > B.thr[k]) { if (rand() < dt * 2.5) breakWin(B, k); }
          else if (p > B.thr[k] * 0.65 && !B.win[k]) B.win[k] = 1;
        }
      }
    }
    if (!B.door && eta - B.base > 0.6) { B.door = 1; WS.snd('thud', B.x, 0.4); }
    // 실내 침수: 깨진 창·문을 통해 물이 들어오고 나감
    let open = B.door ? 1 : 0;
    const lv = Math.max(eta, B.inW);
    for (let f = 0; f < B.fl && B.cols; f++) {
      if (B.base + f * B.fh + 0.9 > lv) break;
      for (let c = 0; c < B.cols; c++) if (B.win[f * B.cols + c] === 2) open++;
    }
    const k = 0.04 + 0.5 * Math.min(1, open / 3);
    const target = Math.max(B.base, eta);
    B.inW += (Math.min(target, B.base + B.H) - B.inW) * Math.min(1, k * dt);
  } else if (B.st === 'fall') {
    B.ct += dt;
    B.av += 2.2 * dt; B.ang += B.av * dt * B.dir;
    if (Math.abs(B.ang) > 0.55) breakUp(B);
  } else if (B.st === 'crumble') {
    B.ct += dt;
    if (B.ct < 1.6) B.ang = B.dir * 0.09 * (B.ct / 1.6);
    else {
      const p = Math.min(1, (B.ct - 1.6) / 3.2);
      B.drop = p * p * (B.H - 2.2);
      if (rand() < dt * 9) {
        const x = B.x + rand() * B.w, y = B.base + B.H - B.drop;
        WS.addDebris({ kind: 'conc', x, y, w: 1 + rand() * 2.5, h: 0.6 + rand() * 1.2, dens: 2.2, c: B.col, vx: (rand() - 0.5) * 4, vy: rand() * 2, va: (rand() - 0.5) * 3 });
        for (let k = 0; k < 3; k++) WS.fx(2, x, y - rand() * 3, (rand() - 0.5) * 3, rand(), 3 + rand() * 3, 0.8 + rand() * 1.2);
      }
      if (p >= 1) { B.st = 'rubble'; B.rubble = 2.2; }
    }
  }
}
function breakUp(B) {
  B.st = 'gone';
  const n = Math.min(14, 4 + B.fl * 3 + (B.w / 4) | 0);
  const sy = WS.surf(B.x + B.w / 2);
  for (let k = 0; k < n; k++) {
    const kind = k < 2 ? 'roof' : rand() < 0.5 ? 'wall' : 'plank';
    const w = kind === 'plank' ? 2 + rand() * 3 : 2 + rand() * 3, h = kind === 'plank' ? 0.25 : 1 + rand() * 1.5;
    WS.addDebris({ kind, x: B.x + rand() * B.w, y: Math.max(sy, B.base + rand() * B.H), w, h, dens: 0.45 + rand() * 0.3,
      c: kind === 'roof' ? B.roof : B.col, vx: B.dir * (1 + rand() * 3), vy: rand() * 2, a: (rand() - 0.5), va: (rand() - 0.5) * 2 });
  }
  for (let k = 0; k < 10; k++) WS.fx(2, B.x + rand() * B.w, B.base + rand() * B.H, (rand() - 0.5) * 2, rand(), 2 + rand() * 2, 0.6 + rand());
}

/* ---------- 소품 ---------- */
function updateProps(dt) {
  for (const p of WS.props) {
    if (p.kind === 'parking') continue;
    if (p.st === 'up') {
      const i = cell(p.x), hw = S.h[i];
      if (hw < 0.1) continue;
      const u = S.hu[i] / hw, load = 0.5 * RHO * u * u * Math.min(hw, 3) * (p.kind === 'umb' ? 0.4 : 1);
      if (load > p.cap) { p.t += dt; if (p.t > 0.4) { p.st = 'fall'; p.dir = u > 0 ? 1 : -1; p.av = 0.2; WS.snd('crack', p.x, 0.5); } }
    } else if (p.st === 'fall') {
      p.av += 3 * dt; p.ang += p.av * dt;
      if (p.ang > 1.45) {
        p.ang = 1.5; p.st = 'down';
        if (p.kind === 'palm' || p.kind === 'tree' || p.kind === 'umb' || p.kind === 'bench' || p.kind === 'pine') {
          const ph = p.h || 2;
          WS.addDebris({ kind: p.kind === 'umb' ? 'umb' : p.kind === 'bench' ? 'plank' : 'tree', x: p.x + p.dir * ph / 2, y: p.base + 0.5,
            w: p.kind === 'umb' ? 2.2 : ph, h: p.kind === 'umb' ? 0.5 : 0.6, dens: 0.5, c: p.c, vx: p.dir, a: 0 });
          p.st = 'gone';
        }
      }
    }
  }
}

/* ---------- 부두 ---------- */
function updatePier() {
  const pr = WS.pier;
  for (let k = 1; k < pr.secs.length; k++) {
    const s = pr.secs[k];
    if (s.st !== 'ok') continue;
    const i = cell((s.x0 + s.x1) / 2), sf = S.h[i] + S.b[i], u = S.h[i] > 0.05 ? S.hu[i] / S.h[i] : 0;
    if ((sf > pr.deck - 0.3 && Math.abs(u) > 2.4) || sf > pr.deck + 1.2) {
      s.st = 'gone';
      for (let j = 0; j < 4; j++) WS.addDebris({ kind: 'plank', x: s.x0 + rand() * 8, y: pr.deck, w: 2 + rand() * 2, h: 0.25, dens: 0.5, vx: u * 0.5, va: rand() - 0.5 });
      WS.snd('crack', s.x0, 0.7); WS.note('pier', s.x0);
    }
  }
}
WS.pierDeckAt = function (x) {
  const pr = WS.pier;
  if (!pr || x < pr.x0 || x > pr.x1) return null;
  for (const s of pr.secs) if (x >= s.x0 && x <= s.x1) return s.st === 'ok' ? pr.deck : null;
  return null;
};

/* ---------- 화재 ---------- */
function updateFires(dt) {
  for (let k = WS.fires.length - 1; k >= 0; k--) {
    const f = WS.fires[k];
    f.t += dt;
    const i = cell(f.x);
    if (S.h[i] > 0.1) f.x += (S.hu[i] / S.h[i]) * 0.7 * dt;
    const y = WS.surf(f.x);
    const k2 = f.t < f.life - 10 ? 1 : Math.max(0, (f.life - f.t) / 10);
    for (let j = 0; j < 3; j++) if (rand() < k2) WS.fx(3, f.x + (rand() - 0.5) * 6, y + rand() * 0.5, (rand() - 0.5) * 0.6, 1.5 + rand() * 2, 0.6 + rand() * 0.6, 0.5 + rand() * 0.8);
    if (rand() < k2 * 0.8) WS.fx(4, f.x + (rand() - 0.5) * 4, y + 2 + rand() * 2, 0, 1 + rand(), 5 + rand() * 4, 1 + rand());
    if (f.t > f.life) WS.fires.splice(k, 1);
  }
}

WS.cityFrame = function (dt) {
  for (const B of WS.buildings) if (B.st !== 'gone' && B.st !== 'rubble') updateBuilding(B, dt);
  updateProps(dt);
  updatePier();
  updateDebris(dt);
  updateFires(dt);
};
WS.siren = function () { return WS.props.filter(p => p.kind === 'siren' && p.st === 'up'); };
})(typeof window !== 'undefined' ? window : globalThis);
