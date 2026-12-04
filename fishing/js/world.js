'use strict';
// 계곡 지형: 수심 함수, 바위, 강바닥 텍스처(절차적 생성)
window.FG = window.FG || {};
(() => {
const FG = window.FG;
const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function hash2(x, y) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y, o = 4) {
  let s = 0, a = 0.5, n = 0;
  for (let i = 0; i < o; i++) { s += a * vnoise(x, y); n += a; x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; a *= 0.5; }
  return s / n;
}
Object.assign(FG, { clamp, lerp, smooth, mulberry32, hash2, vnoise, fbm, TAU });

// ---------- 지형 ----------
// 좌표: u = 0..1 (가로), v = 0..1 (세로, 아래로 +). 거리 계산은 가로에 A(=가로/세로)를 곱한 등방 좌표.
FG.WW = 2.2; // 세계 가로 길이 (세로 = 1)
const T = { A: 2.2, boulders: [], pools: [] };
T.bankTop = x => 0.15 + 0.03 * Math.sin(x * 6.1 + 1.3) + 0.018 * Math.sin(x * 13.7 + 0.4) + 0.007 * Math.sin(x * 31 + 2);
T.bankBot = x => 0.775 + 0.022 * Math.sin(x * 5.3 + 2.1) + 0.012 * Math.sin(x * 15.1) + 0.005 * Math.sin(x * 37 + 1);
function bRad(b, ang) { let s = 1; for (const h of b.h) s += h.a * Math.sin(h.k * ang + h.p); return b.r * s; }
FG.bRad = bRad;

function genTerrain(A) {
  T.A = A;
  const R = mulberry32(20261203);
  T.pools = [
    { x: 0.37, y: 0.46, r: 0.13, a: 0.38 },
    { x: 0.5, y: 0.36, r: 0.17, a: 0.46 },
    { x: 0.69, y: 0.47, r: 0.14, a: 0.36 },
  ];
  // [u, v, 반지름(세로 기준), 물 위로 나옴?, 큰 바위 높이]
  const spots = [
    [0.08, 0.30, 0.06, 1, 0.042], [0.17, 0.24, 0.05, 1, 0.036], [0.27, 0.21, 0.045, 1, 0.03], [0.39, 0.25, 0.055, 1, 0.04],
    [0.53, 0.205, 0.05, 1, 0.035], [0.77, 0.22, 0.05, 1, 0.036], [0.88, 0.29, 0.065, 1, 0.048], [0.96, 0.22, 0.05, 1, 0.035],
    [0.33, 0.885, 0.042, 1, 0.03], [0.69, 0.865, 0.05, 1, 0.036],
    [0.335, 0.285, 0.075, 1, 0.075], [0.605, 0.3, 0.07, 1, 0.07], [0.765, 0.56, 0.095, 1, 0.1],
    [0.6, 0.52, 0.028, 0], [0.13, 0.6, 0.035, 0], [0.9, 0.62, 0.035, 0],
  ];
  T.boulders = spots.map(([x, y, r, dry, ht]) => ({
    x, y, r, dry: !!dry, big: !!ht, ht: ht || 0, seed: Math.floor(R() * 1e9),
    h: [2, 3, 4, 5, 7].map(k => ({ k, a: (0.05 + R() * 0.1) / (k * (ht ? 0.7 : 0.45)), p: R() * TAU })),
  }));
}
// 여울 턱 위치 (u). 이보다 상류는 얕고 빠르다
const lipAt = y => 0.255 + 0.018 * Math.sin(y * 9 + 1) + 0.008 * Math.sin(y * 23);
FG.lipAt = lipAt;
function riffle(x, y) { return smooth(lipAt(y) + 0.015, lipAt(y) - 0.035, x); }
function depthAt(x, y) {
  const A = T.A, t = T.bankTop(x), b = T.bankBot(x);
  let d;
  if (y < t) d = (y - t) * 4;
  else if (y > b) d = (b - y) * 4;
  else {
    const v = (y - t) / (b - t);
    d = Math.pow(Math.sin(Math.PI * v), 0.55) * (0.32 + 0.06 * Math.sin(x * 9.1 + 0.5)) * (1 - 0.22 * v);
    const edge = Math.min(1, d * 6);
    for (const p of T.pools) { const dx = (x - p.x) * A, dy = y - p.y; d += p.a * Math.exp(-(dx * dx + dy * dy) / (p.r * p.r)) * edge; }
    d *= 1 - 0.62 * riffle(x, y);
  }
  for (const bo of T.boulders) {
    const dx = (x - bo.x) * A, dy = y - bo.y;
    if (Math.abs(dx) > bo.r * 1.5 + 0.12 || Math.abs(dy) > bo.r * 1.5 + 0.12) continue;
    const dist = Math.hypot(dx, dy), rad = bRad(bo, Math.atan2(dy, dx));
    if (bo.dry) {
      if (dist < rad) d = Math.min(d, -(1 - dist / rad) * 0.5 - 0.02);
      else d = Math.min(d, (dist - rad) * 3.2);
    } else if (dist < rad) d = Math.min(d, 0.05 + 0.12 * (dist / rad));
  }
  return clamp(d, -1, 1);
}
function foamAt(x, y, d) {
  if (d <= 0) return 0;
  let f = 0;
  for (const bo of T.boulders) {
    let dx = (x - bo.x) * T.A; const dy = y - bo.y;
    dx = dx > 0 ? dx / 1.9 : dx / 0.9; // 하류(+x)로 늘어진 거품
    const e = Math.max(0, Math.hypot(dx, dy * 1.3) - bo.r * 0.92);
    f = Math.max(f, Math.exp(-e / 0.008) * (bo.dry ? 0.85 : 0.2));
  }
  f = Math.max(f, smooth(0.05, 0.0, d) * 0.35);
  // 여울: 턱에서 하얗게 부서지고, 아래로 거품 줄이 길게 흘러감
  const lx = (x - lipAt(y)) * T.A, wv = 0.6 + 0.4 * vnoise(y * 45, 3.1);
  f = Math.max(f, Math.exp(-Math.pow((lx + 0.004) / 0.022, 2)) * wv);
  if (lx > 0 && lx < 0.5) f = Math.max(f, smooth(0.5, 0.78, vnoise(lx * 7, y * 70)) * Math.exp(-lx / 0.16) * 0.75);
  f = Math.max(f, riffle(x, y) * smooth(0.48, 0.75, fbm(x * T.A * 24, y * 34, 3)) * 0.55);
  return clamp(f, 0, 1);
}
// 물살 속도 (세로 길이 단위 / 초, +x 방향)
function flowAt(x, y) {
  const d = depthAt(x, y);
  if (d <= 0) return 0;
  const lx = (x - lipAt(y)) * T.A;
  return (0.05 + 0.08 * (1 - smooth(0, 0.6, d))) * (1 + 1.3 * riffle(x, y)) + 0.09 * Math.exp(-Math.pow((lx - 0.03) / 0.07, 2));
}
Object.assign(FG, { T, genTerrain, depthAt, foamAt, flowAt });

// ---------- 수심/거품 텍스처 ----------
FG.genDepthTex = function (dw, dh) {
  const c = document.createElement('canvas'); c.width = dw; c.height = dh;
  const g = c.getContext('2d'), img = g.createImageData(dw, dh), D = img.data;
  for (let y = 0; y < dh; y++) for (let x = 0; x < dw; x++) {
    const u = (x + 0.5) / dw, v = (y + 0.5) / dh, d = depthAt(u, v), i = (y * dw + x) * 4;
    D[i] = clamp(0.25 + d * 0.75, 0, 1) * 255;
    D[i + 1] = foamAt(u, v, d) * 255;
    D[i + 2] = clamp(flowAt(u, v) / 0.4, 0, 1) * 255; D[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c;
};

// ---------- 강바닥/물가 텍스처 ----------
const rgb = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const shadeC = (c, k) => k < 0 ? c.map(v => v * (1 + k)) : c.map(v => v + (255 - v) * k);
const mixC = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const PAL = [[124, 118, 108], [132, 110, 84], [82, 80, 76], [146, 124, 88], [170, 162, 146], [104, 100, 94], [124, 94, 72], [110, 102, 88], [94, 88, 78], [140, 132, 118]];

function blobPath(g, cx, cy, r, R, n = 14, rough = 0.18, asp = 1, rot = 0) {
  const pts = [];
  const ph = [R() * TAU, R() * TAU, R() * TAU];
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU;
    const k = 1 + rough * (0.55 * Math.sin(a * 2 + ph[0]) + 0.3 * Math.sin(a * 3 + ph[1]) + 0.15 * Math.sin(a * 5 + ph[2]));
    const lx = Math.cos(a) * r * k, ly = Math.sin(a) * r * k * asp;
    pts.push([cx + lx * Math.cos(rot) - ly * Math.sin(rot), cy + lx * Math.sin(rot) + ly * Math.cos(rot)]);
  }
  g.beginPath();
  for (let i = 0; i < n; i++) {
    const p = pts[i], q = pts[(i + 1) % n];
    const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
    if (i === 0) g.moveTo(mx, my); else g.quadraticCurveTo(p[0], p[1], mx, my);
  }
  const p = pts[0], q = pts[1];
  g.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
  g.closePath();
}
function pebble(g, x, y, r, R, dry, wet) {
  let c = PAL[Math.floor(R() * PAL.length)].map(v => v * (0.85 + R() * 0.3));
  if (dry) c = c.map(v => v * 0.75 + 58);
  if (wet) c = mixC(c, [96, 98, 66], 0.35 + R() * 0.2);
  const rot = R() * Math.PI, asp = 0.55 + R() * 0.45;
  g.fillStyle = `rgba(22,16,10,${dry ? 0.22 : 0.3})`;
  g.beginPath(); g.ellipse(x + r * 0.22, y + r * 0.28, r * 1.1, r * asp * 1.12, rot, 0, TAU); g.fill();
  const gr = g.createRadialGradient(x - r * 0.38, y - r * 0.42, r * 0.08, x, y, r * 1.15);
  gr.addColorStop(0, rgb(shadeC(c, 0.2))); gr.addColorStop(0.6, rgb(c)); gr.addColorStop(1, rgb(shadeC(c, -0.38)));
  g.fillStyle = gr;
  g.beginPath(); g.ellipse(x, y, r, r * asp, rot, 0, TAU); g.fill();
  if (r > 6) {
    for (let i = 0; i < r * 0.8; i++) {
      const a = R() * TAU, d = Math.sqrt(R()) * r * 0.8;
      g.fillStyle = R() < 0.5 ? 'rgba(255,255,255,.18)' : 'rgba(0,0,0,.18)';
      g.fillRect(x + Math.cos(a) * d, y + Math.sin(a) * d * asp, 1.2, 1.2);
    }
  }
}
function rock(g, x, y, r, R, opt = {}) {
  const base = opt.col || PAL[Math.floor(R() * 6)].map(v => v * (0.8 + R() * 0.25));
  const asp = opt.asp || (0.7 + R() * 0.3), rot = R() * Math.PI;
  const s1 = Math.floor(R() * 1e9);
  // 그림자
  // (흐림 필터는 느려서 가장자리로 갈수록 옅어지는 그라데이션으로 부드럽게)
  const sx = x + r * 0.2, sy = y + r * 0.26, sa = opt.shadow || 0.5;
  const sgr = g.createRadialGradient(sx, sy, r * 0.3, sx, sy, r * 1.25);
  sgr.addColorStop(0, `rgba(14,10,6,${sa})`); sgr.addColorStop(0.7, `rgba(14,10,6,${sa * 0.75})`); sgr.addColorStop(1, 'rgba(14,10,6,0)');
  g.fillStyle = sgr;
  blobPath(g, sx, sy, r * 1.22, mulberry32(s1), 16, 0.2, asp, rot); g.fill();
  // 몸체
  const gr = g.createRadialGradient(x - r * 0.4, y - r * 0.45, r * 0.1, x, y, r * 1.2);
  gr.addColorStop(0, rgb(shadeC(base, 0.3))); gr.addColorStop(0.5, rgb(base)); gr.addColorStop(1, rgb(shadeC(base, -0.55)));
  g.save();
  blobPath(g, x, y, r, mulberry32(s1), 16, 0.2, asp, rot);
  g.fillStyle = gr; g.fill(); g.clip();
  // 면(facet)
  for (let i = 0; i < 5; i++) {
    const a = R() * TAU, d = R() * r * 0.6, fr = r * (0.25 + R() * 0.35);
    const fx = x + Math.cos(a) * d, fy = y + Math.sin(a) * d;
    const lit = (-Math.cos(a) - Math.sin(a)) * 0.5;
    g.fillStyle = lit > 0 ? `rgba(255,255,255,${0.05 + lit * 0.1})` : `rgba(0,0,0,${0.06 - lit * 0.12})`;
    blobPath(g, fx, fy, fr, R, 10, 0.3, 0.8, R() * 3); g.fill();
  }
  // 알갱이
  for (let i = 0; i < r * r * 0.12; i++) {
    const a = R() * TAU, d = Math.sqrt(R()) * r;
    g.fillStyle = R() < 0.5 ? 'rgba(255,255,255,.14)' : 'rgba(0,0,0,.16)';
    const s = R() * 1.8 + 0.6; g.fillRect(x + Math.cos(a) * d, y + Math.sin(a) * d, s, s);
  }
  // 금
  g.strokeStyle = 'rgba(20,16,12,.35)'; g.lineWidth = Math.max(0.8, r * 0.025);
  for (let i = 0; i < 2 + r / 25; i++) {
    let cx = x + (R() - 0.5) * r, cy = y + (R() - 0.5) * r, a = R() * TAU;
    g.beginPath(); g.moveTo(cx, cy);
    for (let j = 0; j < 5; j++) { a += (R() - 0.5) * 1.2; cx += Math.cos(a) * r * 0.15; cy += Math.sin(a) * r * 0.15; g.lineTo(cx, cy); }
    g.stroke();
  }
  // 이끼 / 물때
  if (opt.moss) {
    for (let i = 0; i < r * r * 0.13 * opt.moss; i++) {
      const a = R() * TAU, d = Math.sqrt(R()) * r;
      const mx = x + Math.cos(a) * d, my = y + Math.sin(a) * d;
      const side = ((mx - x) + (my - y)) / r; // 왼쪽 위쪽(빛 받는 쪽)에 이끼 많이
      if (side > 0.2 + R() * 0.5) continue;
      const n = vnoise(mx * 0.05 + s1 % 97, my * 0.05);
      if (n < 0.45) continue;
      const gcol = opt.algae ? [64 + R() * 24, 72 + R() * 24, 46 + R() * 16] : [56 + R() * 30, 72 + R() * 30, 36 + R() * 16];
      g.fillStyle = rgb(gcol, 0.55); g.beginPath(); g.arc(mx, my, 0.8 + R() * 2.4, 0, TAU); g.fill();
    }
  }
  if (opt.lichen) {
    for (let i = 0; i < r * 0.5; i++) {
      const a = R() * TAU, d = Math.sqrt(R()) * r * 0.85;
      g.fillStyle = `rgba(${200 + R() * 30},${205 + R() * 30},${180 + R() * 20},${0.25 + R() * 0.25})`;
      g.beginPath(); g.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, 1 + R() * r * 0.06, 0, TAU); g.fill();
    }
  }
  g.restore();
  // 테두리 하이라이트 / 어두운 아랫면
  g.save();
  blobPath(g, x, y, r, mulberry32(s1), 16, 0.2, asp, rot); g.clip();
  g.lineWidth = r * 0.12;
  g.strokeStyle = 'rgba(0,0,0,.25)';
  blobPath(g, x + r * 0.06, y + r * 0.08, r, mulberry32(s1), 16, 0.2, asp, rot); g.stroke();
  g.restore();
}
function leaf(g, x, y, s, a, c, alpha = 1) {
  g.save(); g.translate(x, y); g.rotate(a);
  g.fillStyle = rgb(c, alpha);
  g.beginPath(); g.moveTo(-s, 0); g.quadraticCurveTo(-s * 0.2, -s * 0.55, s, 0); g.quadraticCurveTo(-s * 0.2, s * 0.55, -s, 0); g.fill();
  g.strokeStyle = rgb(shadeC(c, -0.35), alpha * 0.7); g.lineWidth = Math.max(0.5, s * 0.06);
  g.beginPath(); g.moveTo(-s * 1.15, 0); g.lineTo(s * 0.9, 0); g.stroke();
  g.restore();
}
FG.drawLeaf = leaf;
function fern(g, x, y, ang, L, R) {
  const segs = 16, curl = (R() - 0.5) * 0.9;
  const pts = []; let px = x, py = y, a = ang;
  for (let i = 0; i <= segs; i++) { pts.push([px, py, a]); px += Math.cos(a) * L / segs; py += Math.sin(a) * L / segs; a += curl / segs; }
  const base = [42 + R() * 30, 84 + R() * 40, 26 + R() * 18];
  for (const pass of [0, 1]) {
    g.save();
    if (pass === 0) { g.globalAlpha = 0.6; g.translate(L * 0.06, L * 0.08); }
    for (let i = 1; i < segs; i++) {
      const [qx, qy, qa] = pts[i], s = i / segs;
      const ll = L * 0.24 * Math.sin(Math.PI * Math.min(1, s * 1.05 + 0.04));
      for (const side of [-1, 1]) {
        const la = qa + side * (1.15 - s * 0.35);
        const lit = side * Math.sin(la + 0.8) * 0.25;
        g.fillStyle = pass === 0 ? 'rgba(0,0,0,.35)' : rgb(shadeC(base, lit + (R() - 0.5) * 0.15));
        g.beginPath(); g.ellipse(qx + Math.cos(la) * ll / 2, qy + Math.sin(la) * ll / 2, ll / 2, ll * 0.17, la, 0, TAU); g.fill();
      }
    }
    if (pass === 1) {
      g.strokeStyle = rgb(shadeC(base, -0.4)); g.lineWidth = Math.max(0.8, L * 0.015);
      g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.stroke();
    }
    g.restore();
  }
}
function grass(g, x, y, L, R, dry) {
  const n = 8 + Math.floor(R() * 12);
  for (let i = 0; i < n; i++) {
    const a = R() * TAU, l = L * (0.5 + R() * 0.6), bend = (R() - 0.5) * 0.8;
    const c = dry ? [150 + R() * 40, 150 + R() * 30, 80 + R() * 30] : [60 + R() * 60, 100 + R() * 60, 30 + R() * 30];
    g.strokeStyle = rgb(c, 0.9); g.lineWidth = 0.8 + R() * 1.2;
    g.beginPath(); g.moveTo(x, y);
    g.quadraticCurveTo(x + Math.cos(a) * l * 0.5, y + Math.sin(a) * l * 0.5, x + Math.cos(a + bend) * l, y + Math.sin(a + bend) * l);
    g.stroke();
  }
}

// ov = true: 돌/자갈은 GPU에서 따로 만들고, 여기서는 그 위에 얹을 것(낙엽, 풀, 건너편 흙)만 그린다
FG.genBed = function (bw, bh, ov) {
  const A = T.A, S = bh;
  const c = document.createElement('canvas'); c.width = bw; c.height = bh;
  const g = c.getContext('2d');
  // 1) 바탕 (반 해상도 픽셀 단위)
  const hw = Math.ceil(bw / 2), hh = Math.ceil(bh / 2);
  const bc = document.createElement('canvas'); bc.width = hw; bc.height = hh;
  const bg = bc.getContext('2d'), img = bg.createImageData(hw, hh), D = img.data;
  const GRAVEL = [126, 116, 98], SAND = [150, 134, 104], SILT = [92, 88, 70], ALGAE = [84, 100, 58];
  const SOIL = [70, 56, 38], MOSS = [62, 88, 38], DMOSS = [40, 58, 28], LITTER = [112, 82, 46];
  const BEACH = [178, 170, 154], BEACH2 = [148, 140, 126];
  for (let y = 0; y < hh; y++) for (let x = 0; x < hw; x++) {
    const u = (x + 0.5) / hw, v = (y + 0.5) / hh, d = depthAt(u, v);
    const n1 = fbm(u * A * 9, v * 9, 4), n2 = fbm(u * A * 42 + 5, v * 42, 3), gr = hash2(x * 7 + 1, y * 13 + 5) - 0.5;
    let col;
    if (d > 0) {
      col = mixC(GRAVEL, SAND, smooth(0.3, 0.7, d + (n1 - 0.5) * 0.5));
      col = mixC(col, SILT, smooth(0.45, 0.85, d));
      col = mixC(col, ALGAE, clamp((n1 - 0.52) * 2.2, 0, 1) * clamp(d * 3, 0, 0.8));
    } else if (v < 0.5) {
      col = mixC(SOIL, MOSS, smooth(0.35, 0.65, n1));
      col = mixC(col, DMOSS, smooth(0.55, 0.8, n2) * 0.7);
      col = mixC(col, LITTER, smooth(0.6, 0.75, fbm(u * A * 20 + 3, v * 20, 3)) * 0.8);
    } else {
      col = mixC(BEACH, BEACH2, smooth(0.3, 0.7, n1));
    }
    const k = 0.88 + n2 * 0.24;
    const i = (y * hw + x) * 4;
    D[i] = clamp(col[0] * k + gr * 16, 0, 255); D[i + 1] = clamp(col[1] * k + gr * 16, 0, 255); D[i + 2] = clamp(col[2] * k + gr * 16, 0, 255);
    const tb = T.bankTop(u); D[i + 3] = ov === 2 ? 0 : ov ? (v < tb ? smooth(tb - 0.004, tb - 0.045, v) * 255 : 0) : 255;
  }
  bg.putImageData(img, 0, 0);
  g.imageSmoothingEnabled = true; g.drawImage(bc, 0, 0, bw, bh);
  // 정사각 좌표로 그리고 가로만 눌러 담는다 (텍스처 크기를 2의 거듭제곱으로 유지)
  const BW = A * bh; g.setTransform(bw / BW, 0, 0, 1, 0, 0); bw = BW;

  const R = mulberry32(777);
  const P = (u, v) => [u * bw, v * bh];
  // 2) 물속 낙엽·나뭇가지
  for (let i = 0; i < 40; i++) {
    const u = R(), v = R(), d = depthAt(u, v); if (d <= 0.05) continue;
    const [x, y] = P(u, v);
    leaf(g, x, y, S * (0.006 + R() * 0.006), R() * TAU, [70 + R() * 40, 48 + R() * 25, 26 + R() * 15], 0.85);
  }
  const branch = (pts, w) => {
    g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
    if ('filter' in g) g.filter = 'blur(3px)';
    g.strokeStyle = 'rgba(10,8,5,.45)'; g.lineWidth = w * 1.1;
    g.beginPath(); pts.forEach(([u, v], i) => { const [x, y] = P(u, v); i ? g.lineTo(x + w * 0.4, y + w * 0.5) : g.moveTo(x + w * 0.4, y + w * 0.5); }); g.stroke();
    g.restore();
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (const [lw, col] of [[w, '#3d2e20'], [w * 0.7, '#5a4430'], [w * 0.3, '#7a6248']]) {
      g.strokeStyle = col; g.lineWidth = lw;
      g.beginPath(); pts.forEach(([u, v], i) => { const [x, y] = P(u, v); const o = (w - lw) * -0.25; i ? g.lineTo(x + o, y + o) : g.moveTo(x + o, y + o); }); g.stroke();
    }
  };
  branch([[0.53, 0.6], [0.555, 0.585], [0.58, 0.582], [0.6, 0.57]], S * 0.011);
  branch([[0.24, 0.35], [0.26, 0.36], [0.28, 0.357]], S * 0.008);

  // 3) 자갈
  const count = ov ? 0 : Math.round(bw * bh / 260);
  for (let i = 0; i < count; i++) {
    const u = R(), v = R(), d = depthAt(u, v);
    let p;
    if (d > 0) p = d < 0.42 ? 1 : 0.4; else if (v > 0.5) p = 1; else p = 0.12;
    if (R() > p) continue;
    const big = Math.pow(R(), 3);
    const r = S * (0.0026 + big * 0.012) * (d > 0.42 ? 0.75 : 1);
    const [x, y] = P(u, v);
    pebble(g, x, y, r, R, d <= 0 && v > 0.5, d > 0.25);
  }
  // 4) 중간 돌
  for (let i = 0; i < (ov ? 0 : 150); i++) {
    const u = R(), v = R(), d = depthAt(u, v);
    if (d < -0.15 && v < 0.5 && R() < 0.6) continue;
    const [x, y] = P(u, v);
    const dry = d <= 0;
    rock(g, x, y, S * (0.012 + Math.pow(R(), 2) * 0.03), R, {
      moss: dry && v < 0.5 ? 1 : d > 0.15 ? 0.6 : 0, algae: d > 0, lichen: dry && v > 0.5,
      col: dry && v > 0.5 ? PAL[Math.floor(R() * 5)].map(c => c * 0.7 + 60) : undefined, shadow: 0.45,
    });
  }
  // 5) 큰 바위
  for (const bo of T.boulders) {
    if (ov && !bo.big) continue;
    if (ov === 2) continue; // 3D로 그릴 때는 진짜 그림자가 생긴다
    const [x, y] = P(bo.x, bo.y), r = bo.r * S;
    const Rb = mulberry32(bo.seed);
    if (ov) { // 입체 바위 밑에는 부드러운 접촉 그림자만
      g.save(); g.translate(x + bo.ht * S * 0.45, y + bo.ht * S * 0.4);
      const sg = g.createRadialGradient(0, 0, r * 0.5, 0, 0, r * 1.3);
      sg.addColorStop(0, 'rgba(8,10,6,.55)'); sg.addColorStop(0.75, 'rgba(8,10,6,.28)'); sg.addColorStop(1, 'rgba(8,10,6,0)');
      g.fillStyle = sg; g.beginPath(); g.arc(0, 0, r * 1.3, 0, TAU); g.fill(); g.restore();
      continue;
    }
    const col = [[132, 128, 120], [118, 112, 104], [140, 130, 114], [108, 110, 112]][bo.seed % 4];
    // 바위 모양을 수심 함수와 같은 모양으로
    g.save();
    if ('filter' in g) g.filter = `blur(${r * 0.16}px)`;
    g.fillStyle = 'rgba(10,8,5,.55)';
    g.beginPath();
    for (let i = 0; i <= 48; i++) { const a = i / 48 * TAU, rr = bRad(bo, a) * S * (bo.big ? 1.1 : 1.04); const px = x + (bo.big ? bo.ht * S * 0.5 : r * 0.18) + Math.cos(a) * rr, py = y + (bo.big ? bo.ht * S * 0.45 : r * 0.24) + Math.sin(a) * rr; i ? g.lineTo(px, py) : g.moveTo(px, py); }
    g.fill(); g.restore();
    g.save();
    g.beginPath();
    for (let i = 0; i <= 64; i++) { const a = i / 64 * TAU, rr = bRad(bo, a) * S * (bo.big ? 1.08 : 1); const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr; i ? g.lineTo(px, py) : g.moveTo(px, py); }
    const grd = g.createRadialGradient(x - r * 0.42, y - r * 0.48, r * 0.1, x, y, r * 1.25);
    grd.addColorStop(0, rgb(shadeC(col, 0.38))); grd.addColorStop(0.45, rgb(col)); grd.addColorStop(1, rgb(shadeC(col, -0.6)));
    g.fillStyle = grd; g.fill(); g.clip();
    for (let i = 0; i < 9; i++) {
      const a = Rb() * TAU, d = Rb() * r * 0.65, fr = r * (0.22 + Rb() * 0.3);
      const fx = x + Math.cos(a) * d, fy = y + Math.sin(a) * d, lit = (-Math.cos(a) - Math.sin(a)) * 0.5;
      g.fillStyle = lit > 0 ? `rgba(255,250,240,${0.05 + lit * 0.1})` : `rgba(0,0,0,${0.05 - lit * 0.14})`;
      blobPath(g, fx, fy, fr, Rb, 9, 0.35, 0.75, Rb() * 3); g.fill();
    }
    for (let i = 0; i < r * r * 0.1; i++) {
      const a = Rb() * TAU, d = Math.sqrt(Rb()) * r;
      g.fillStyle = Rb() < 0.5 ? 'rgba(255,255,255,.12)' : 'rgba(0,0,0,.15)';
      const s = Rb() * 2 + 0.6; g.fillRect(x + Math.cos(a) * d, y + Math.sin(a) * d, s, s);
    }
    g.strokeStyle = 'rgba(25,20,15,.4)'; g.lineWidth = Math.max(1, r * 0.02);
    for (let i = 0; i < 4; i++) {
      let cx = x + (Rb() - 0.5) * r, cy = y + (Rb() - 0.5) * r, a = Rb() * TAU;
      g.beginPath(); g.moveTo(cx, cy);
      for (let j = 0; j < 7; j++) { a += (Rb() - 0.5) * 1.0; cx += Math.cos(a) * r * 0.12; cy += Math.sin(a) * r * 0.12; g.lineTo(cx, cy); }
      g.stroke();
    }
    // 이끼 (물 위 바위) / 물때 (잠긴 바위)
    for (let i = 0; i < r * r * (bo.dry ? 0.22 : 0.25); i++) {
      const a = Rb() * TAU, d = Math.sqrt(Rb()) * r * 1.05;
      const mx = x + Math.cos(a) * d, my = y + Math.sin(a) * d;
      const n = vnoise(mx * 0.04 + bo.seed % 50, my * 0.04);
      if (bo.dry ? (n < 0.5 || (mx - x + my - y) / r > 0.1) : n < 0.35) continue;
      const gc = bo.dry ? [52 + Rb() * 30, 66 + Rb() * 30, 34 + Rb() * 14] : [62 + Rb() * 18, 66 + Rb() * 18, 46 + Rb() * 12];
      g.fillStyle = rgb(gc, bo.dry ? 0.6 : 0.45); g.beginPath(); g.arc(mx, my, 0.8 + Rb() * 2.6, 0, TAU); g.fill();
    }
    if (bo.dry) for (let i = 0; i < r * 0.4; i++) {
      const a = Rb() * TAU, d = Math.sqrt(Rb()) * r * 0.8;
      g.fillStyle = `rgba(${205 + Rb() * 30},${210 + Rb() * 25},${185 + Rb() * 20},${0.2 + Rb() * 0.25})`;
      g.beginPath(); g.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, 1 + Rb() * r * 0.05, 0, TAU); g.fill();
    }
    g.restore();
  }
  // 6) 건너편 숲 바닥 (고사리, 풀, 낙엽, 이끼 낀 돌)
  for (let i = 0; i < (ov ? 0 : bw / 26); i++) {
    const u = R(); const top = T.bankTop(u);
    const v = R() * (top - 0.035);
    const [x, y] = P(u, v);
    rock(g, x, y, S * (0.012 + R() * 0.025), R, { moss: 1.4, shadow: 0.55 });
  }
  for (let i = 0; i < bw * 0.3; i++) {
    const u = R(), v = R() * (T.bankTop(u) - 0.01); const [x, y] = P(u, v);
    const cc = [[150, 92, 40], [176, 122, 44], [118, 70, 34], [150, 136, 62], [96, 62, 30], [128, 110, 50]][Math.floor(R() * 6)];
    leaf(g, x, y, S * (0.005 + R() * 0.006), R() * TAU, cc.map(c => c * (0.8 + R() * 0.3)), 0.9);
  }
  for (let i = 0; i < bw / 22; i++) {
    const u = R(), v = R() * (T.bankTop(u) - 0.005); const [x, y] = P(u, v);
    grass(g, x, y, S * (0.012 + R() * 0.018), R, false);
  }
  for (let i = 0; i < bw / 90; i++) {
    const u = R(), v = R() * (T.bankTop(u) - 0.02); const [x, y] = P(u, v);
    fern(g, x, y, Math.PI * 0.5 + (R() - 0.5) * 2.4, S * (0.04 + R() * 0.05), R);
  }
  // 물가 경계의 이끼 낀 돌
  for (let i = 0; i < (ov ? 0 : bw / 40); i++) {
    const u = R(); const [x, y] = P(u, T.bankTop(u) - 0.005 + R() * 0.012);
    rock(g, x, y, S * (0.008 + R() * 0.016), R, { moss: 1, algae: true, shadow: 0.5 });
  }
  // 7) 앞쪽 자갈밭 (드문 풀, 큰 돌)
  for (let i = 0; i < (ov ? 0 : bw / 45); i++) {
    const u = R(), b = T.bankBot(u), v = b + 0.02 + R() * (1 - b);
    const [x, y] = P(u, v);
    rock(g, x, y, S * (0.015 + R() * 0.03), R, { lichen: true, col: PAL[Math.floor(R() * 5)].map(c => c * 0.7 + 62), shadow: 0.42 });
  }
  for (let i = 0; i < bw / 60; i++) {
    const u = R(), b = T.bankBot(u), v = b + 0.04 + R() * (1 - b);
    const [x, y] = P(u, v);
    grass(g, x, y, S * (0.01 + R() * 0.014), R, R() < 0.5);
  }
  for (let i = 0; i < 60; i++) {
    const u = R(), b = T.bankBot(u), v = b + 0.01 + R() * (1 - b); const [x, y] = P(u, v);
    leaf(g, x, y, S * (0.005 + R() * 0.005), R() * TAU, [170 + R() * 40, 120 + R() * 40, 50 + R() * 20], 0.85);
  }
  c.overlay = !!ov;
  return c;
};

// ---------- 큰 바위 (입체): 높이 지도를 카메라 광선으로 추적해서 한 번만 그려 둔다 ----------
const LIGHT = (() => { const v = [-0.55, -0.5, 0.8], l = Math.hypot(...v); return v.map(c => c / l); })();
FG.LIGHT = LIGHT;
function rockHeightFn(b) {
  const cx = b.x * T.A, cy = b.y, sd = (b.seed % 997) * 0.37;
  return (x, y) => {
    const dx = x - cx, dy = y - cy, rr = Math.hypot(dx, dy) / bRad(b, Math.atan2(dy, dx));
    if (rr >= 1.2) return -0.05;
    const prof = rr < 1 ? Math.pow(1 - Math.pow(rr, 2.4), 0.42) : -(rr - 1) * 1.5;
    const nx = dx / b.r, ny = dy / b.r;
    const lump = (fbm(nx * 1.3 + sd, ny * 1.3, 3) - 0.5) * 0.55;
    const fine = (fbm(nx * 5 + sd, ny * 5 + 3, 2) - 0.5) * 0.1;
    return b.ht * (prof * (1 + lump) + fine * Math.min(1, Math.max(0, prof) * 3)) - 0.006;
  };
}
// 큰 바위 높이 지도 (세계 X 0..A, Y 0..1). R,G = 16비트 높이, B = 바위 번호+1, A = 바위 근처
FG.genRockHeightTex = function (w, h) {
  const A = T.A, c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'), img = g.createImageData(w, h), D = img.data, info = [];
  const big = T.boulders.filter(q => q.big);
  big.forEach((b, k) => {
    const H = rockHeightFn(b), cx = b.x * A, cy = b.y, E = b.r * 1.45;
    info.push({ base: [[0.68, 0.66, 0.61], [0.72, 0.69, 0.63], [0.63, 0.63, 0.6]][b.seed % 3], sd: (b.seed % 997) * 0.37 });
    const x0 = Math.max(0, Math.floor((cx - E) / A * w)), x1 = Math.min(w - 1, Math.ceil((cx + E) / A * w));
    const y0 = Math.max(0, Math.floor((cy - E) * h)), y1 = Math.min(h - 1, Math.ceil((cy + E) * h));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const X = (x + 0.5) / w * A, Y = (y + 0.5) / h, v = H(X, Y), i = (y * w + x) * 4;
      const old = D[i + 3] ? (D[i] * 256 + D[i + 1]) / 65535 * 0.25 - 0.06 : -1;
      if (v <= old) continue;
      const q = Math.round(clamp((v + 0.06) / 0.25, 0, 1) * 65535);
      D[i] = q >> 8; D[i + 1] = q & 255; D[i + 2] = k + 1; D[i + 3] = 255;
    }
  });
  g.putImageData(img, 0, 0);
  return { canvas: c, img, info };
};
FG.genRockLayers = function (w, h, cam) {
  const A = T.A, fw = cam.fw, up = cam.up, O = cam.pos, asp = w / h;
  const mk = () => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const rockC = mk(), reflC = mk();
  const rI = rockC.getContext('2d').createImageData(w, h), fI = reflC.getContext('2d').createImageData(w, h);
  const zbuf = new Float32Array(w * h).fill(1e9);
  const ray = (px, py) => { const a = (px / w - 0.5) * asp / cam.fn, bb = (0.5 - py / h) / cam.fn; return [a, fw[1] + up[1] * bb, fw[2] + up[2] * bb]; };
  const proj = (X, Y, Z) => { const dx = X - O[0], dy = Y - O[1], dz = Z - O[2], zc = dy * fw[1] + dz * fw[2], yc = dy * up[1] + dz * up[2];
    return [w / 2 + dx * cam.fn * h / zc, h / 2 - yc * cam.fn * h / zc]; };
  for (const b of T.boulders.filter(q => q.big)) {
    const H = rockHeightFn(b), cx = b.x * A, cy = b.y, E = b.r * 1.3, N = 300, cell = 2 * E / N;
    const hm = new Float32Array((N + 1) * (N + 1)); let top = 0;
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const v = H(cx - E + i * cell, cy - E + j * cell); hm[j * (N + 1) + i] = v; if (v > top) top = v; }
    top += 0.004;
    const hAt = (x, y) => {
      const fx = (x - cx + E) / cell, fy = (y - cy + E) / cell;
      if (fx < 0 || fy < 0 || fx >= N || fy >= N) return -0.05;
      const i = fx | 0, j = fy | 0, u = fx - i, v = fy - j, k = j * (N + 1) + i;
      return (hm[k] * (1 - u) + hm[k + 1] * u) * (1 - v) + (hm[k + N + 1] * (1 - u) + hm[k + N + 2] * u) * v;
    };
    const box = [cx - E, cy - E, -0.03, cx + E, cy + E, top];
    const slab = (o, d) => {
      let t0 = 0, t1 = 1e9;
      for (let k = 0; k < 3; k++) {
        if (Math.abs(d[k]) < 1e-9) { if (o[k] < box[k] || o[k] > box[k + 3]) return null; continue; }
        let a = (box[k] - o[k]) / d[k], c = (box[k + 3] - o[k]) / d[k]; if (a > c) [a, c] = [c, a];
        t0 = Math.max(t0, a); t1 = Math.min(t1, c); if (t0 > t1) return null;
      }
      return [t0, t1];
    };
    const march = (o, d) => {
      const r = slab(o, d); if (!r) return null;
      const S = 90, dt = (r[1] - r[0]) / S; let tp = r[0];
      if (o[2] + d[2] * tp < hAt(o[0] + d[0] * tp, o[1] + d[1] * tp)) return null;
      for (let s = 1; s <= S; s++) {
        const t = r[0] + dt * s, X = o[0] + d[0] * t, Y = o[1] + d[1] * t, Z = o[2] + d[2] * t;
        if (Z < hAt(X, Y)) {
          let lo = tp, hi = t;
          for (let k = 0; k < 8; k++) { const m = (lo + hi) / 2; if (o[2] + d[2] * m < hAt(o[0] + d[0] * m, o[1] + d[1] * m)) hi = m; else lo = m; }
          return [hi, o[0] + d[0] * hi, o[1] + d[1] * hi, o[2] + d[2] * hi];
        }
        tp = t;
      }
      return null;
    };
    const sd = (b.seed % 997) * 0.37;
    const base = [[0.68, 0.66, 0.61], [0.72, 0.69, 0.63], [0.63, 0.63, 0.6]][b.seed % 3];
    const shade = (X, Y, Z, d) => {
      const e = cell * 1.2;
      const det = (x, y) => (fbm(x * 260 + sd, y * 260, 2) - 0.5) * 0.0016;
      const gx = (hAt(X + e, Y) + det(X + e, Y) - hAt(X - e, Y) - det(X - e, Y)) / (2 * e);
      const gy = (hAt(X, Y + e) + det(X, Y + e) - hAt(X, Y - e) - det(X, Y - e)) / (2 * e);
      const nl = Math.hypot(gx, gy, 1), n = [-gx / nl, -gy / nl, 1 / nl];
      const dl = Math.hypot(d[0], d[1], d[2]), v = [-d[0] / dl, -d[1] / dl, -d[2] / dl];
      const q = Z * 30;
      const m1 = fbm(X * 30 + sd + q, Y * 30 - q, 3), m2 = vnoise(X * 170 + sd + q * 5, Y * 170 - q * 5);
      const mica = smooth(0.78, 0.9, vnoise(X * 900 + sd, Y * 900 + q * 30)) * 0.35 - smooth(0.82, 0.92, vnoise(X * 700 + 9, Y * 700 - q * 20)) * 0.12;
      let alb = base.map(c => c * (0.82 + 0.3 * m1 + (m2 - 0.5) * 0.16 - mica));
      const lich = smooth(0.6, 0.72, fbm(X * 24 + sd + 7, Y * 24 + q, 3)) * smooth(0.2, 0.6, n[2]);
      alb = alb.map((c, i) => lerp(c, [0.78, 0.79, 0.72][i], lich * 0.35));
      const moss = smooth(0.64, 0.74, fbm(X * 13 + sd + 3, Y * 13 + q * 0.4, 3)) * smooth(0.55, 0.85, n[2]);
      alb = alb.map((c, i) => lerp(c, [0.3, 0.34, 0.18][i], moss * 0.4));
      const cr = 1 - Math.abs(vnoise(X * 48 + sd, Y * 48 + q * 1.6) * 2 - 1);
      const crack = smooth(0.955, 0.995, cr) * 0.6;
      const wet = smooth(0.014 + 0.008 * vnoise(X * 70, Y * 70), 0, Z);
      alb = alb.map((c, i) => c * (1 - crack * 0.45) * (1 - wet * 0.5) * (i === 1 ? 1 + wet * 0.05 : 1));
      const diff = Math.max(0, n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]);
      const can = smooth(0.3, 0.7, fbm(X * 2.4 + 5, Y * 2.4, 3)), lit = lerp(0.55, 1.1, can);
      const sky = 0.5 + 0.5 * n[2], ao = 0.5 + 0.5 * clamp(Z / b.ht + 0.1, 0, 1);
      const bounce = Math.max(0, n[1]) * (0.12 + 0.14 * (1 - clamp(Z / b.ht, 0, 1)));
      const rl = 2 * diff, rx = rl * n[0] - LIGHT[0], ry = rl * n[1] - LIGHT[1], rz = rl * n[2] - LIGHT[2];
      const sp = Math.pow(Math.max(0, rx * v[0] + ry * v[1] + rz * v[2]), 14) * (0.04 + wet * 0.45) * lit;
      const SUNC = [1.08, 1.02, 0.9], SKYC = [0.5, 0.58, 0.6], BNC = [0.35, 0.55, 0.5];
      return alb.map((c, i) => c * (SUNC[i] * diff * lit * (1 - crack * 0.3) + SKYC[i] * sky * 0.7 * ao + BNC[i] * bounce) + sp);
    };
    // 화면에서 바위가 차지하는 범위
    const bbox = (mir) => {
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      for (const X of [box[0], box[3]]) for (const Y of [box[1], box[4]]) for (const Z of [box[2], box[5]]) {
        const [sx, sy] = proj(X, Y, mir ? -Z : Z); x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
      }
      return [clamp(Math.floor(x0) - 2, 0, w), clamp(Math.floor(y0) - 2, 0, h), clamp(Math.ceil(x1) + 2, 0, w), clamp(Math.ceil(y1) + 2, 0, h)];
    };
    const sample = (px, py, mir) => {
      const d = ray(px, py);
      let o = O, dd = d;
      if (mir) {
        if (d[2] >= 0) return null;
        const t = -O[2] / d[2]; o = [O[0] + d[0] * t, O[1] + d[1] * t, 0];
        if (hAt(o[0], o[1]) > 0) return null;
        dd = [d[0], d[1], -d[2]];
      }
      const hit = march(o, dd); if (!hit) return null;
      const [t, X, Y, Z] = hit;
      if (Z < 0) return null;
      const c = shade(X, Y, Z, dd);
      return { c, a: smooth(0, 0.0035, Z), z: t };
    };
    for (const mir of [false, true]) {
      const [x0, y0, x1, y1] = bbox(mir), D = mir ? fI.data : rI.data;
      const bw = x1 - x0, bh = y1 - y0; if (bw <= 0 || bh <= 0) continue;
      const am = new Float32Array(bw * bh);
      const put = (px, py, rgb, a) => {
        const i = (py * w + px) * 4, a0 = D[i + 3] / 255, na = a + a0 * (1 - a);
        if (na <= 0) return;
        for (let k = 0; k < 3; k++) D[i + k] = clamp(((rgb[k] * 255) * a + D[i + k] * a0 * (1 - a)) / na, 0, 255);
        D[i + 3] = na * 255;
      };
      for (let py = y0; py < y1; py++) for (let px = x0; px < x1; px++) {
        const r = sample(px + 0.5, py + 0.5, mir); if (!r) continue;
        am[(py - y0) * bw + px - x0] = r.a;
        put(px, py, r.c, r.a);
        if (!mir) { const zi = py * w + px; zbuf[zi] = Math.min(zbuf[zi], r.z); }
      }
      // 가장자리만 4배 표본으로 매끈하게
      for (let py = y0 + 1; py < y1 - 1; py++) for (let px = x0 + 1; px < x1 - 1; px++) {
        const k = (py - y0) * bw + px - x0, a = am[k];
        if (a === am[k - 1] && a === am[k + 1] && a === am[k - bw] && a === am[k + bw]) continue;
        let cs = [0, 0, 0], as = 0;
        for (const [ox, oy] of [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]) {
          const r = sample(px + ox, py + oy, mir); if (!r) continue;
          as += r.a / 4; for (let c = 0; c < 3; c++) cs[c] += r.c[c] * r.a / 4;
        }
        const i = (py * w + px) * 4;
        if (as <= 0) { D[i + 3] = 0; continue; }
        for (let c = 0; c < 3; c++) D[i + c] = clamp(cs[c] / as * 255, 0, 255);
        D[i + 3] = as * 255;
      }
    }
  }
  rockC.getContext('2d').putImageData(rI, 0, 0); reflC.getContext('2d').putImageData(fI, 0, 0);
  return { rock: rockC, refl: reflC, zbuf, w, h };
};

// ---------- 건너편 숲 (화면 위쪽, 비스듬히 보이는 물가와 나무) ----------
FG.genBackdrop = function (w, h, edge) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'), img = g.createImageData(w, h), D = img.data;
  const R = mulberry32(4242);
  const trunks = [];
  for (let x = R() * 40; x < w; x += 35 + R() * 90) trunks.push({ x, w: 5 + R() * 16, b: edge * (0.55 + R() * 0.35), c: 0.7 + R() * 0.5 });
  for (let y = 0; y < h; y++) {
    const yy = y / edge;
    for (let x = 0; x < w; x++) {
      const xs = x / w * 1600;
      const n1 = fbm(xs * 0.012, yy * 5, 4), n2 = fbm(xs * 0.05, yy * 20, 3), n3 = vnoise(xs * 0.35, y * 0.35);
      const shrub = smooth(0.38, 0.62, n1 + (yy - 0.55) * 0.6);
      let col = mixC([16, 24, 16], [36, 46, 28], n2);
      for (const t of trunks) {
        if (y < t.b && Math.abs(x - t.x) < t.w / 2) {
          const k = (x - t.x) / t.w + 0.5;
          const bark = 0.75 + 0.25 * vnoise(x * 0.8, y * 0.06);
          col = mixC([86, 80, 68], [40, 36, 30], k).map(v => v * bark * t.c);
        }
      }
      const lit = smooth(0.3, 0.85, n2) * (0.55 + 0.45 * n3);
      const leaves = mixC([34, 56, 22], [112, 136, 56], lit);
      col = mixC(col, leaves, shrub);
      const ground = mixC([52, 62, 32], [92, 98, 54], n2);
      col = mixC(col, ground, smooth(0.82, 1.02, yy + (n1 - 0.5) * 0.15) * 0.85);
      const i = (y * w + x) * 4, gr = (hash2(x, y) - 0.5) * 10;
      D[i] = clamp(col[0] + gr, 0, 255); D[i + 1] = clamp(col[1] + gr, 0, 255); D[i + 2] = clamp(col[2] + gr, 0, 255); D[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  // 물가 바위
  for (let i = 0; i < 0; i++) { // (알록달록한 작은 돌은 빼고 입체 바위로 대신)
    const x = R() * w, y = edge * (0.86 + R() * 0.16);
    rock(g, x, y, edge * (0.04 + R() * 0.07), R, { moss: 1.2, asp: 0.55, shadow: 0.6 });
  }
  // 아래쪽은 물가 땅과 자연스럽게 섞이도록 투명하게
  g.globalCompositeOperation = 'destination-in';
  const fade = g.createLinearGradient(0, edge - h * 0.06, 0, h);
  fade.addColorStop(0, 'rgba(0,0,0,1)'); fade.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = fade; g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'source-over';
  return c;
};
})();
