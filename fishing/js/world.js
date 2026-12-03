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
// 세계 좌표: X 0..WW (왼쪽 → 오른쪽), Y 0..LY (먼 상류 → 발밑 하류, 물은 +Y로 흐름), Z 위. 1단위 ≈ 3m
// 카메라는 하류 쪽에서 계곡 위쪽(상류)을 바라본다. 물길 함수는 gl.js의 GLSL과 똑같이 유지한다.
FG.WW = 4.4; FG.LY = 3.0;
const T = { A: 4.4, L: 3.0, boulders: [] };
const xcAt = y => { const r = Math.max(1.3 - y, 0); return 2.05 + 0.06 * Math.sin(2.1 * y + 0.8) + 0.1 * r + 0.0012 * r * r + 0.9 * Math.sin(r * 0.16); };
const hwAt = y => { const q = (y - 2.1) / 0.9; return 0.42 + 0.26 * Math.exp(-q * q) + 0.05 * Math.sin(y * 1.7 + 1); };
const blAt = y => 0.75 + 0.35 * smooth(-4, 2.5, y) + 0.12 * Math.sin(y * 0.9);
const brAt = y => 0.7 + 0.8 * smooth(-4, 2.5, y) + 0.2 * Math.sin(y * 0.7 + 2);
function bRad(b, ang) { let s = 1; for (const h of b.h) s += h.a * Math.sin(h.k * ang + h.p); return b.r * s; }
FG.bRad = bRad;

function genTerrain() {
  const R = mulberry32(20261203);
  // [X, Y, 반지름, 물 위로 나옴?, 높이, 납작함]
  const spots = [
    [1.0, 2.5, 0.3, 1, 0.15, 0.85], [0.85, 1.8, 0.27, 1, 0.2, 0.6], [1.22, 1.13, 0.2, 1, 0.13, 0.75], [0.42, 2.2, 0.2, 1, 0.12, 0.5],
    [2.64, 1.72, 0.12, 1, 0.11, 0.15], [1.7, 0.98, 0.085, 1, 0.07, 0.2],
    [3.15, 2.55, 0.12, 1, 0.075, 0.3], [3.6, 1.5, 0.17, 1, 0.12, 0.45],
    [2.0, 2.3, 0.06, 0], [1.62, 1.6, 0.07, 0], [2.32, 2.75, 0.05, 0], [2.3, 1.35, 0.06, 0],
  ];
  T.boulders = spots.map(([x, y, r, dry, ht, flat]) => ({
    x, y, r, dry: !!dry, big: !!ht, ht: ht || 0, flat: flat || 0, seed: Math.floor(R() * 1e9),
    h: [2, 3, 4, 5, 7].map(k => ({ k, a: (0.05 + R() * 0.1) / (k * (ht ? 0.7 : 0.45)), p: R() * TAU })),
  }));
}
// 여울 턱 (Y). 이보다 상류(위쪽)는 얕고 빠르다
const lipAt = x => 1.25 + 0.05 * Math.sin(x * 4.3 + 1) + 0.02 * Math.sin(x * 11);
FG.lipAt = lipAt;
function riffle(x, y) { return smooth(lipAt(x) + 0.04, lipAt(x) - 0.12, y); }
function depthAt(x, y) {
  const c = xcAt(y), h = hwAt(y), dx = x - c, e = h - Math.abs(dx);
  let d;
  if (e < 0) d = e * 2.2;
  else {
    const v = Math.abs(dx) / h, prof = Math.pow(1 - v * v, 0.55);
    const q = (y - 2.0) / 0.55;
    const pool = 0.5 * Math.exp(-q * q) * (1 + 0.35 * clamp(-dx / h, -1, 1));
    d = prof * (0.2 + 0.07 * Math.sin(y * 3.1 + 0.4) + pool);
    const sx = (x - 1.78) / 0.2, sy = (y - 2.6) / 0.16;
    d += 0.08 * Math.exp(-sx * sx - sy * sy) * Math.min(1, e * 8);
    d *= 1 - 0.62 * riffle(x, y);
  }
  for (const bo of T.boulders) {
    const dx = x - bo.x, dy = y - bo.y;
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
    const dx = x - bo.x; let dy = y - bo.y;
    dy = dy > 0 ? dy / 1.9 : dy / 0.9; // 하류(+Y)로 늘어진 거품
    const e = Math.max(0, Math.hypot(dx * 1.3, dy) - bo.r * 0.92);
    f = Math.max(f, Math.exp(-e / 0.012) * (bo.dry ? 0.85 : 0.2));
  }
  f = Math.max(f, smooth(0.05, 0.0, d) * 0.35);
  // 여울: 턱에서 하얗게 부서지고, 아래로 거품 줄이 길게 흘러감
  const ly = y - lipAt(x), wv = 0.6 + 0.4 * vnoise(x * 32, 3.1);
  f = Math.max(f, Math.exp(-Math.pow((ly + 0.006) / 0.03, 2)) * wv);
  if (ly > 0 && ly < 0.8) f = Math.max(f, smooth(0.5, 0.78, vnoise(x * 60, ly * 6)) * Math.exp(-ly / 0.22) * 0.75);
  f = Math.max(f, riffle(x, y) * smooth(0.48, 0.75, fbm(x * 26, y * 11, 3)) * 0.55);
  return clamp(f, 0, 1);
}
// 물살 속도 (세계 단위 / 초, +Y 방향)
function flowAt(x, y) {
  const d = depthAt(x, y);
  if (d <= 0) return 0;
  const ly = y - lipAt(x);
  return (0.05 + 0.08 * (1 - smooth(0, 0.6, d))) * (1 + 1.3 * riffle(x, y)) + 0.09 * Math.exp(-Math.pow((ly - 0.03) / 0.08, 2));
}
Object.assign(FG, { T, genTerrain, depthAt, foamAt, flowAt, xcAt, hwAt, blAt, brAt });

// ---------- 수심/거품 텍스처 ----------
FG.genDepthTex = function (dw, dh) {
  const c = document.createElement('canvas'); c.width = dw; c.height = dh;
  const g = c.getContext('2d'), img = g.createImageData(dw, dh), D = img.data;
  for (let y = 0; y < dh; y++) for (let x = 0; x < dw; x++) {
    const X = (x + 0.5) / dw * T.A, Y = (y + 0.5) / dh * T.L, d = depthAt(X, Y), i = (y * dw + x) * 4;
    D[i] = clamp(0.25 + d * 0.75, 0, 1) * 255;
    D[i + 1] = foamAt(X, Y, d) * 255;
    D[i + 2] = clamp(flowAt(X, Y) / 0.4, 0, 1) * 255; D[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c;
};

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
// ov = true: GPU가 자갈을 굽고, 이 그림은 풀·흙·낙엽·나뭇가지만 반투명으로 얹는다
// ---------- 강바닥/물가 텍스처 ----------
// ov = true: GPU가 자갈을 굽고, 이 그림은 풀·흙·낙엽·나뭇가지만 반투명으로 얹는다
FG.genBed = function (bw, bh, ov) {
  const A = T.A, L = T.L, S = bh / L;
  const c = document.createElement('canvas'); c.width = bw; c.height = bh;
  const g = c.getContext('2d');
  // 1) 바탕 (반 해상도 픽셀 단위)
  const hw2 = Math.ceil(bw / 2), hh2 = Math.ceil(bh / 2);
  const bc = document.createElement('canvas'); bc.width = hw2; bc.height = hh2;
  const bg = bc.getContext('2d'), img = bg.createImageData(hw2, hh2), D = img.data;
  const BED = [150, 122, 80], BED2 = [118, 100, 70], SILT = [84, 80, 58];
  const GRASS = [92, 112, 46], GRASS2 = [132, 136, 70], SOIL = [96, 80, 56], MOSS = [66, 88, 38];
  const GRAV = [196, 192, 182], GRAV2 = [160, 156, 146];
  for (let y = 0; y < hh2; y++) for (let x = 0; x < hw2; x++) {
    const X = (x + 0.5) / hw2 * A, Y = (y + 0.5) / hh2 * L, d = depthAt(X, Y);
    const n1 = fbm(X * 4, Y * 4, 4), n2 = fbm(X * 19 + 5, Y * 19, 3), gr = hash2(x * 7 + 1, y * 13 + 5) - 0.5;
    let col, a = 255;
    if (d > 0) {
      col = mixC(BED, BED2, smooth(0.3, 0.7, n1));
      col = mixC(col, SILT, smooth(0.4, 0.8, d) * 0.6);
      a = 0;
    } else {
      const cx = xcAt(Y), e = Math.abs(X - cx) - hwAt(Y), left = X < cx;
      const veg = left ? smooth(0.12, 0.62, e / blAt(Y) + (n1 - 0.5) * 0.7) : smooth(0.78, 1.02, e / brAt(Y) + (n1 - 0.5) * 0.45);
      col = mixC(GRAV, GRAV2, smooth(0.3, 0.7, n1));
      let v = mixC(GRASS, GRASS2, smooth(0.45, 0.75, n2));
      v = mixC(v, SOIL, smooth(0.55, 0.75, fbm(X * 9 + 3, Y * 9, 3)) * 0.7);
      v = mixC(v, MOSS, smooth(0.6, 0.8, n1) * 0.5);
      col = mixC(col, v, veg);
      a = veg * 255;
    }
    const k = 0.86 + n2 * 0.28, i = (y * hw2 + x) * 4;
    D[i] = clamp(col[0] * k + gr * 18, 0, 255); D[i + 1] = clamp(col[1] * k + gr * 18, 0, 255); D[i + 2] = clamp(col[2] * k + gr * 18, 0, 255);
    D[i + 3] = ov ? a : 255;
  }
  bg.putImageData(img, 0, 0);
  g.imageSmoothingEnabled = true; g.drawImage(bc, 0, 0, bw, bh);
  // 정사각 좌표(1단위 = S픽셀)로 그리고 가로만 눌러 담는다
  g.setTransform(bw / A / S, 0, 0, 1, 0, 0);
  const R = mulberry32(777);
  const P = (X, Y) => [X * S, Y * S];
  const landE = (X, Y) => Math.abs(X - xcAt(Y)) - hwAt(Y);
  // 2) 물속 낙엽·나뭇가지
  for (let i = 0; i < 70; i++) {
    const X = 0.8 + R() * 2.8, Y = R() * L, d = depthAt(X, Y); if (d <= 0.04) continue;
    const [x, y] = P(X, Y);
    leaf(g, x, y, S * (0.018 + R() * 0.016), R() * TAU, [80 + R() * 40, 56 + R() * 25, 28 + R() * 15], 0.8);
  }
  const branch = (pts, w) => {
    g.lineCap = 'round'; g.lineJoin = 'round';
    g.strokeStyle = 'rgba(10,8,5,.35)'; g.lineWidth = w * 1.4;
    g.beginPath(); pts.forEach(([X, Y], i) => { const [x, y] = P(X, Y); i ? g.lineTo(x + w * 0.5, y + w * 0.6) : g.moveTo(x + w * 0.5, y + w * 0.6); }); g.stroke();
    for (const [lw, col] of [[w, '#3d2e20'], [w * 0.7, '#5a4430'], [w * 0.3, '#7a6248']]) {
      g.strokeStyle = col; g.lineWidth = lw;
      g.beginPath(); pts.forEach(([X, Y], i) => { const [x, y] = P(X, Y); const o = (w - lw) * -0.25; i ? g.lineTo(x + o, y + o) : g.moveTo(x + o, y + o); }); g.stroke();
    }
  };
  branch([[2.3, 2.15], [2.36, 2.2], [2.42, 2.21], [2.5, 2.26]], S * 0.016);
  branch([[1.7, 1.45], [1.74, 1.5], [1.73, 1.56]], S * 0.011);
  branch([[3.0, 2.2], [3.12, 2.24], [3.2, 2.3]], S * 0.014);

  // 3) 자갈 (WebGL이 없을 때만 그림으로)
  const count = ov ? 0 : Math.round(A * L * S * S / 420);
  for (let i = 0; i < count; i++) {
    const X = R() * A, Y = R() * L, d = depthAt(X, Y);
    if (d <= 0 && landE(X, Y) > (X < xcAt(Y) ? 0.5 : 1.1)) continue;
    const big = Math.pow(R(), 3);
    const [x, y] = P(X, Y);
    pebble(g, x, y, S * (0.008 + big * 0.03), R, d <= 0, d > 0.1);
  }
  // 4) 큰 바위 밑 그늘 (입체 바위는 따로 그린다)
  for (const bo of T.boulders) {
    if (!bo.big) continue;
    const [x, y] = P(bo.x, bo.y), r = bo.r * S;
    const sg = g.createRadialGradient(x, y, r * 0.6, x, y, r * 1.2);
    sg.addColorStop(0, 'rgba(10,9,6,.6)'); sg.addColorStop(0.8, 'rgba(10,9,6,.25)'); sg.addColorStop(1, 'rgba(10,9,6,0)');
    g.fillStyle = sg; g.beginPath(); g.arc(x, y, r * 1.2, 0, TAU); g.fill();
  }
  // 5) 왼쪽 물가: 풀포기, 고사리, 낙엽 / 오른쪽 자갈밭: 드문 풀과 낙엽
  for (let i = 0; i < 2600; i++) {
    const X = R() * A, Y = R() * L, e = landE(X, Y), left = X < xcAt(Y);
    if (e < 0.02) continue;
    const f = left ? e / blAt(Y) : e / brAt(Y);
    const p = left ? smooth(0.05, 0.5, f) : smooth(0.7, 1.0, f) * 0.8 + 0.04;
    if (R() > p) continue;
    const [x, y] = P(X, Y);
    grass(g, x, y, S * (0.03 + R() * 0.045), R, !left && R() < 0.6);
  }
  for (let i = 0; i < 60; i++) {
    const X = R() * A, Y = R() * L, e = landE(X, Y);
    if (X > xcAt(Y) || e < 0.3) continue;
    const [x, y] = P(X, Y);
    fern(g, x, y, R() * TAU, S * (0.08 + R() * 0.08), R);
  }
  for (let i = 0; i < 500; i++) {
    const X = R() * A, Y = R() * L; if (landE(X, Y) < 0.04) continue;
    const [x, y] = P(X, Y);
    const cc = [[150, 92, 40], [176, 122, 44], [118, 70, 34], [150, 136, 62], [96, 62, 30], [128, 110, 50]][Math.floor(R() * 6)];
    leaf(g, x, y, S * (0.014 + R() * 0.014), R() * TAU, cc.map(c => c * (0.8 + R() * 0.3)), 0.9);
  }
  c.overlay = !!ov;
  return c;
};

// ---------- 큰 바위 (입체): 높이 지도를 카메라 광선으로 추적해서 한 번만 그려 둔다 ----------
const LIGHT = (() => { const v = [-0.38, -0.3, 0.87], l = Math.hypot(...v); return v.map(c => c / l); })();
FG.LIGHT = LIGHT;
function rockHeightFn(b) {
  const cx = b.x, cy = b.y, sd = (b.seed % 997) * 0.37, ta = b.seed % 628 / 100;
  return (x, y) => {
    const dx = x - cx, dy = y - cy, rr = Math.hypot(dx, dy) / bRad(b, Math.atan2(dy, dx));
    if (rr >= 1.2) return -0.05;
    const dome = rr < 1 ? Math.pow(1 - Math.pow(rr, 2.4), 0.42) : -(rr - 1) * 1.5;
    // 너럭바위: 윗면이 넓고 비스듬히 기운 판
    const slab = (rr < 1 ? Math.min(1, (1 - rr) * 4.5) * (0.88 + 0.12 * (1 - rr)) : -(rr - 1) * 3) * (1 + 0.28 * ((dx * Math.cos(ta) + dy * Math.sin(ta)) / b.r));
    const prof = lerp(dome, slab, b.flat || 0);
    const nx = dx / b.r, ny = dy / b.r;
    const lump = (fbm(nx * 1.3 + sd, ny * 1.3, 3) - 0.5) * 0.55;
    const fine = (fbm(nx * 5 + sd, ny * 5 + 3, 2) - 0.5) * 0.1;
    return b.ht * (prof * (1 + lump) + fine * Math.min(1, Math.max(0, prof) * 3)) - 0.006;
  };
}
// sun: { vis, sw, sh } 바닥 햇빛 지도(산·나무 그림자). 바위 그림자를 여기에 더해 넣는다
FG.genRockLayers = function (w, h, cam, sun) {
  const fw = cam.fw, up = cam.up, O = cam.pos, asp = w / h;
  const sw = sun ? sun.sw : 0, sh = sun ? sun.sh : 0, rsh = sun ? new Float32Array(sw * sh).fill(1) : null;
  const visAt = (X, Y) => {
    if (!sun) return 1;
    const fx = clamp(X / T.A * sw - 0.5, 0, sw - 1.001), fy = clamp(Y / T.L * sh - 0.5, 0, sh - 1.001), i = fx | 0, j = fy | 0, u = fx - i, v = fy - j, k = j * sw + i, V = sun.vis;
    return (V[k] * (1 - u) + V[k + 1] * u) * (1 - v) + (V[k + sw] * (1 - u) + V[k + sw + 1] * u) * v;
  };
  const mk = () => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const rockC = mk(), reflC = mk();
  const rI = rockC.getContext('2d').createImageData(w, h), fI = reflC.getContext('2d').createImageData(w, h);
  const zbuf = new Float32Array(w * h).fill(1e9);
  const ray = (px, py) => { const a = (px / w - 0.5) * asp / cam.fn, bb = (0.5 - py / h) / cam.fn; return [a, fw[1] + up[1] * bb, fw[2] + up[2] * bb]; };
  const proj = (X, Y, Z) => { const dx = X - O[0], dy = Y - O[1], dz = Z - O[2], zc = dy * fw[1] + dz * fw[2], yc = dy * up[1] + dz * up[2];
    return [w / 2 + dx * cam.fn * h / zc, h / 2 - yc * cam.fn * h / zc]; };
  for (const b of T.boulders.filter(q => q.big)) {
    const H = rockHeightFn(b), cx = b.x, cy = b.y, E = b.r * 1.3, N = 300, cell = 2 * E / N;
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
    // 바위가 바닥에 드리우는 그림자 (햇빛 쪽으로 높이 지도를 따라가 봄)
    if (sun) {
      const sx = -LIGHT[0] / LIGHT[2] * top, sy = -LIGHT[1] / LIGHT[2] * top;
      const i0 = Math.max(0, Math.floor((cx - E + Math.min(0, sx)) / T.A * sw)), i1 = Math.min(sw - 1, Math.ceil((cx + E + Math.max(0, sx)) / T.A * sw));
      const j0 = Math.max(0, Math.floor((cy - E + Math.min(0, sy)) / T.L * sh)), j1 = Math.min(sh - 1, Math.ceil((cy + E + Math.max(0, sy)) / T.L * sh));
      const smax = top / LIGHT[2];
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const X = (i + 0.5) / sw * T.A, Y = (j + 0.5) / sh * T.L;
        let res = 1;
        for (let k = 1; k <= 16; k++) {
          const s = smax * k / 16, z = LIGHT[2] * s, hh = hAt(X + LIGHT[0] * s, Y + LIGHT[1] * s);
          res = Math.min(res, clamp((z - hh) / (0.004 + s * 0.06) + 0.5, 0, 1));
          if (res <= 0) break;
        }
        const q = j * sw + i; rsh[q] = Math.min(rsh[q], res);
      }
    }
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
    const base = [[0.74, 0.72, 0.67], [0.78, 0.75, 0.69], [0.7, 0.7, 0.67]][b.seed % 3];
    const shade = (X, Y, Z, d) => {
      const e = cell * 1.2;
      const det = (x, y) => (fbm(x * 160 + sd, y * 160, 2) - 0.5) * 0.0012;
      const gx = (hAt(X + e, Y) + det(X + e, Y) - hAt(X - e, Y) - det(X - e, Y)) / (2 * e);
      const gy = (hAt(X, Y + e) + det(X, Y + e) - hAt(X, Y - e) - det(X, Y - e)) / (2 * e);
      const nl = Math.hypot(gx, gy, 1), n = [-gx / nl, -gy / nl, 1 / nl];
      const dl = Math.hypot(d[0], d[1], d[2]), v = [-d[0] / dl, -d[1] / dl, -d[2] / dl];
      const q = Z * 30;
      const m1 = fbm(X * 30 + sd + q, Y * 30 - q, 3), m2 = vnoise(X * 170 + sd + q * 5, Y * 170 - q * 5);
      const mica = smooth(0.8, 0.92, vnoise(X * 600 + sd, Y * 600 + q * 30)) * 0.18 - smooth(0.84, 0.94, vnoise(X * 500 + 9, Y * 500 - q * 20)) * 0.08;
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
      const lit = lerp(0.5, 1.1, visAt(X, Y));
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
  if (sun) for (let i = 0; i < rsh.length; i++) sun.vis[i] *= 0.12 + 0.88 * rsh[i];
  return { rock: rockC, refl: reflC, zbuf, w, h };
};

// ---------- WebGL이 없을 때의 배경: 하늘, 겹겹이 산 능선, 숲 (edge = 발밑 세계가 끝나는 화면 높이) ----------
FG.genBackdrop2D = function (w, h, edge) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  const sky = g.createLinearGradient(0, 0, 0, edge);
  sky.addColorStop(0, '#5d8cc6'); sky.addColorStop(1, '#d3dadc');
  g.fillStyle = sky; g.fillRect(0, 0, w, edge + 2);
  const layers = [[0.42, 0.22, [150, 168, 176], 0.004], [0.62, 0.2, [104, 128, 112], 0.007], [0.82, 0.16, [62, 88, 52], 0.012], [0.97, 0.1, [42, 64, 34], 0.03]];
  layers.forEach(([b, amp, col, f], li) => {
    g.beginPath(); g.moveTo(0, h);
    for (let x = 0; x <= w; x += 4) {
      const u = x / w, side = Math.pow(Math.abs(u - 0.55) * 2, 2) * edge * 0.35 * (u > 0.55 ? 1.6 : 0.8);
      g.lineTo(x, edge * b - fbm(x * f, li * 7.3, 4) * edge * amp * 2 - side);
    }
    g.lineTo(w, h); g.closePath();
    const gr = g.createLinearGradient(0, edge * (b - amp * 2), 0, edge * 1.05);
    gr.addColorStop(0, rgb(col)); gr.addColorStop(1, rgb(col.map(v => v * 0.75)));
    g.fillStyle = gr; g.fill();
  });
  // 아래쪽은 발밑 물가와 자연스럽게 섞이도록 투명하게
  g.globalCompositeOperation = 'destination-in';
  const fade = g.createLinearGradient(0, edge * 0.98, 0, edge * 1.06);
  fade.addColorStop(0, 'rgba(0,0,0,1)'); fade.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = fade; g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'source-over';
  return c;
};
})();
