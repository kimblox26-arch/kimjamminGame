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
    { x: 0.31, y: 0.44, r: 0.15, a: 0.36 },
    { x: 0.5, y: 0.36, r: 0.17, a: 0.46 },
    { x: 0.69, y: 0.47, r: 0.14, a: 0.36 },
  ];
  // [u, v, 반지름(세로 기준), 물 위로 나옴?]
  const spots = [
    [0.08, 0.30, 0.06, 1], [0.17, 0.24, 0.05, 1], [0.27, 0.21, 0.045, 1], [0.39, 0.25, 0.055, 1],
    [0.55, 0.205, 0.05, 1], [0.64, 0.27, 0.06, 1], [0.77, 0.22, 0.05, 1], [0.88, 0.29, 0.065, 1], [0.96, 0.22, 0.05, 1],
    [0.2, 0.46, 0.04, 1], [0.44, 0.43, 0.035, 1], [0.8, 0.5, 0.04, 1],
    [0.6, 0.52, 0.028, 0], [0.13, 0.6, 0.035, 0], [0.9, 0.62, 0.035, 0],
  ];
  T.boulders = spots.map(([x, y, r, dry]) => ({
    x, y, r, dry: !!dry, seed: Math.floor(R() * 1e9),
    h: [2, 3, 4, 5, 7].map(k => ({ k, a: (0.05 + R() * 0.1) / (k * 0.45), p: R() * TAU })),
  }));
}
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
  return clamp(f, 0, 1);
}
// 물살 속도 (세로 길이 단위 / 초, +x 방향)
function flowAt(x, y) {
  const d = depthAt(x, y);
  return d <= 0 ? 0 : 0.05 + 0.08 * (1 - smooth(0, 0.6, d));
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
    D[i + 2] = 0; D[i + 3] = 255;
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
  g.save();
  if ('filter' in g) g.filter = `blur(${Math.max(1, r * 0.14)}px)`;
  g.fillStyle = `rgba(14,10,6,${opt.shadow || 0.5})`;
  blobPath(g, x + r * 0.2, y + r * 0.26, r * 1.06, mulberry32(s1), 16, 0.2, asp, rot); g.fill();
  g.restore();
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
    if (pass === 0) { if ('filter' in g) g.filter = 'blur(2px)'; g.translate(L * 0.06, L * 0.08); }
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

FG.genBed = function (bw, bh) {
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
    D[i] = clamp(col[0] * k + gr * 16, 0, 255); D[i + 1] = clamp(col[1] * k + gr * 16, 0, 255); D[i + 2] = clamp(col[2] * k + gr * 16, 0, 255); D[i + 3] = 255;
  }
  bg.putImageData(img, 0, 0);
  g.imageSmoothingEnabled = true; g.drawImage(bc, 0, 0, bw, bh);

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
  const count = Math.round(bw * bh / 260);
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
  for (let i = 0; i < 150; i++) {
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
    const [x, y] = P(bo.x, bo.y), r = bo.r * S;
    const Rb = mulberry32(bo.seed);
    const col = [[132, 128, 120], [118, 112, 104], [140, 130, 114], [108, 110, 112]][bo.seed % 4];
    // 바위 모양을 수심 함수와 같은 모양으로
    g.save();
    if ('filter' in g) g.filter = `blur(${r * 0.16}px)`;
    g.fillStyle = 'rgba(10,8,5,.55)';
    g.beginPath();
    for (let i = 0; i <= 48; i++) { const a = i / 48 * TAU, rr = bRad(bo, a) * S * 1.04; const px = x + r * 0.18 + Math.cos(a) * rr, py = y + r * 0.24 + Math.sin(a) * rr; i ? g.lineTo(px, py) : g.moveTo(px, py); }
    g.fill(); g.restore();
    g.save();
    g.beginPath();
    for (let i = 0; i <= 64; i++) { const a = i / 64 * TAU, rr = bRad(bo, a) * S; const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr; i ? g.lineTo(px, py) : g.moveTo(px, py); }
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
  for (let i = 0; i < bw / 26; i++) {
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
  for (let i = 0; i < bw / 40; i++) {
    const u = R(); const [x, y] = P(u, T.bankTop(u) - 0.005 + R() * 0.012);
    rock(g, x, y, S * (0.008 + R() * 0.016), R, { moss: 1, algae: true, shadow: 0.5 });
  }
  // 7) 앞쪽 자갈밭 (드문 풀, 큰 돌)
  for (let i = 0; i < bw / 45; i++) {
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
  return c;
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
  for (let i = 0; i < w / 70; i++) {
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
