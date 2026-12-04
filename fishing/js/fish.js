'use strict';
// 물고기 종류와 그리기 (물속 그림자 / 잡았을 때 실제 모습)
window.FG = window.FG || {};
(() => {
const FG = window.FG;
const { clamp, lerp, mulberry32, TAU } = FG;

// depth: 사는 수심 범위(0~0.8), kf: 체형 무게 계수, hw: 몸 높이 비율, thick: 몸 두께(높이 대비), hab: 사는 곳
// min/max: 실제 몸길이(cm), won: 자연산 1kg 시세(원, 대략), protect: 멸종위기종이라 놓아줘야 함
FG.SPECIES = [
  { id: 'beodeul', name: '버들치', min: 7, max: 15, won: 20000, w: 26, pts: 10, depth: [0.03, 0.4], kf: 0.9, hw: 0.11, hab: '계곡',
    col: { back: '#4f4c34', side: '#9b9168', belly: '#e9dfc4', fin: '#8f8562' }, pat: 'speckle' },
  { id: 'pirami', name: '피라미', min: 8, max: 17, won: 25000, w: 24, pts: 12, depth: [0.03, 0.45], kf: 0.85, hw: 0.115, hab: '계곡 · 강',
    col: { back: '#55666e', side: '#c9d2d5', belly: '#f4f4f0', fin: '#e39a86' }, pat: 'barsPink', silver: 1 },
  { id: 'galgyeoni', name: '갈겨니', min: 9, max: 20, won: 20000, w: 18, pts: 16, depth: [0.08, 0.55], kf: 0.9, hw: 0.12, hab: '계곡',
    col: { back: '#47533f', side: '#b7bea9', belly: '#f0eee2', fin: '#c8af86' }, pat: 'stripe', silver: 1 },
  { id: 'bluegill', name: '블루길', min: 8, max: 25, won: 3000, w: 12, pts: 20, depth: [0.1, 0.6], kf: 2.3, hw: 0.27, thick: 0.32, hab: '저수지 · 외래종',
    col: { back: '#2f3e3a', side: '#7c8b6c', belly: '#e9b45a', fin: '#4d5a4a' }, pat: 'bluegill', spiny: 1, round: 1 },
  { id: 'bungeo', name: '붕어', min: 10, max: 35, won: 15000, w: 14, pts: 30, depth: [0.15, 0.7], kf: 2.0, hw: 0.2, thick: 0.45, hab: '저수지 · 강',
    col: { back: '#3b3a22', side: '#9c8b4c', belly: '#e3d6a6', fin: '#5d5434' }, pat: 'plain', bigScale: 1 },
  { id: 'kkeokji', name: '꺽지', min: 10, max: 28, won: 40000, w: 12, pts: 35, depth: [0.2, 0.75], kf: 1.25, hw: 0.15, hab: '계곡',
    col: { back: '#34321f', side: '#6c6844', belly: '#bdb38a', fin: '#5a5536' }, pat: 'barsDark', bigMouth: 1, spiny: 1, eyespot: 1, round: 1 },
  { id: 'dongjagae', name: '동자개', min: 12, max: 30, won: 50000, w: 10, pts: 40, depth: [0.25, 0.8], kf: 1.0, hw: 0.125, thick: 0.7, hab: '강',
    col: { back: '#4e3f1c', side: '#b4902e', belly: '#ead99c', fin: '#987829' }, pat: 'blotch', whisker: 4, scaleless: 1, adipose: 1 },
  { id: 'kkeuri', name: '끄리', min: 15, max: 40, won: 8000, w: 9, pts: 45, depth: [0.1, 0.6], kf: 1.0, hw: 0.14, hab: '강',
    col: { back: '#3c5566', side: '#bccbd3', belly: '#f5f4f0', fin: '#d98a74' }, pat: 'barsPink', silver: 1, bigMouth: 1 },
  { id: 'euneo', name: '은어', min: 12, max: 28, won: 60000, w: 8, pts: 55, depth: [0.08, 0.5], kf: 0.9, hw: 0.13, hab: '계곡 · 강 · 바다',
    col: { back: '#5a5a32', side: '#b8b48c', belly: '#f2efe0', fin: '#c9b45a' }, pat: 'ayu', silver: 1, adipose: 1 },
  { id: 'nuchi', name: '누치', min: 20, max: 60, won: 8000, w: 8, pts: 60, depth: [0.25, 0.8], kf: 1.0, hw: 0.13, hab: '강',
    col: { back: '#4d5552', side: '#c3c8c2', belly: '#f3f2ec', fin: '#9aa09a' }, pat: 'plain', silver: 1, whisker: 1, whLen: 0.3 },
  { id: 'bass', name: '배스', min: 20, max: 60, won: 3000, w: 8, pts: 70, depth: [0.2, 0.8], kf: 1.56, hw: 0.19, thick: 0.55, hab: '저수지 · 외래종',
    col: { back: '#33421f', side: '#8a9a5a', belly: '#e8e6c8', fin: '#6e7448' }, pat: 'bass', bigMouth: 1, spiny: 1 },
  { id: 'sancheoneo', name: '산천어', min: 18, max: 40, won: 30000, w: 7, pts: 80, depth: [0.25, 0.85], kf: 1.0, hw: 0.125, hab: '계곡',
    col: { back: '#38453a', side: '#9ba68f', belly: '#f2f0e7', fin: '#7c8975' }, pat: 'parr', adipose: 1, silver: 1 },
  { id: 'songeo', name: '무지개송어', min: 25, max: 60, won: 20000, w: 6, pts: 85, depth: [0.25, 0.85], kf: 1.14, hw: 0.15, hab: '강 · 양식장',
    col: { back: '#3e4a3c', side: '#c4c4b4', belly: '#f4f1ea', fin: '#8c8a78' }, pat: 'rainbow', silver: 1, adipose: 1 },
  { id: 'sogari', name: '쏘가리', min: 18, max: 55, won: 120000, w: 6, pts: 90, depth: [0.35, 0.85], kf: 1.25, hw: 0.14, thick: 0.55, hab: '계곡 · 강',
    col: { back: '#574e2c', side: '#c0a659', belly: '#f0e4ba', fin: '#9c8747' }, pat: 'leopard', bigMouth: 1, spiny: 1, round: 1 },
  { id: 'ingeo', name: '잉어', min: 30, max: 90, won: 10000, w: 5, pts: 110, depth: [0.35, 0.9], kf: 1.47, hw: 0.17, thick: 0.55, hab: '강 · 저수지',
    col: { back: '#463a1f', side: '#b38d42', belly: '#eddcae', fin: '#a0663a' }, pat: 'plain', bigScale: 1, whisker: 2, whLen: 0.35 },
  { id: 'gamulchi', name: '가물치', min: 30, max: 100, won: 30000, w: 4, pts: 140, depth: [0.35, 0.9], kf: 0.93, hw: 0.12, thick: 0.8, hab: '저수지 · 늪',
    col: { back: '#2a2c22', side: '#6f6c4c', belly: '#d8d0b0', fin: '#4a4632' }, pat: 'snake', bigMouth: 1, round: 1, longDorsal: 1, longAnal: 1 },
  { id: 'megi', name: '메기', min: 30, max: 90, won: 20000, w: 4, pts: 150, depth: [0.4, 0.9], kf: 0.8, hw: 0.12, thick: 0.9, hab: '강 · 저수지',
    col: { back: '#2b2e25', side: '#5a5c4a', belly: '#cbc7b0', fin: '#3c3e32' }, pat: 'mottle', whisker: 2, flathead: 1, scaleless: 1, longAnal: 1, round: 1 },
  { id: 'jangeo', name: '뱀장어', min: 40, max: 100, won: 150000, w: 3, pts: 200, depth: [0.45, 0.95], kf: 0.27, hw: 0.06, thick: 0.9, hab: '강 · 바다',
    col: { back: '#2b3020', side: '#56583a', belly: '#d9cfa0', fin: '#3e4230' }, pat: 'plain', eel: 1, scaleless: 1 },
  { id: 'yeolmogeo', name: '열목어', min: 30, max: 80, won: 0, protect: 1, w: 2, pts: 300, depth: [0.45, 0.9], kf: 1.0, hw: 0.13, hab: '계곡 상류 · 천연기념물',
    col: { back: '#46362a', side: '#a08a6c', belly: '#efe2d0', fin: '#8b5a46' }, pat: 'blackdots', adipose: 1, rare: 1 },
  { id: 'cheolgap', name: '철갑상어', min: 60, max: 180, won: 50000, w: 1, pts: 500, depth: [0.55, 0.95], kf: 0.63, hw: 0.11, thick: 0.95, hab: '전설의 물고기',
    col: { back: '#3a3f42', side: '#7d8588', belly: '#e6e4dc', fin: '#4f5558' }, pat: 'sturgeon', sturgeon: 1, scaleless: 1, whisker: 4, rare: 1 },
];
FG.BOOT = { id: 'boot', name: '낡은 부츠', pts: 0, won: 0, boot: 1, kf: 1 };
for (const s of FG.SPECIES) s.seed = s.id.split('').reduce((a, c) => a * 31 + c.charCodeAt(0), 7) >>> 0;

function profile(s) {
  const base = Math.sin(Math.PI * Math.pow(s, 0.7));
  let e = 0.1 + 0.9 * Math.pow(Math.max(base, 0), 0.7);
  if (s > 0.6) e = Math.max(e, 0.2);
  return e;
}
// 뱀장어: 거의 같은 굵기로 길게
const eelProfile = s => (0.45 + 0.55 * Math.pow(Math.min(1, s / 0.12), 0.6)) * (1 - 0.55 * Math.pow(s, 2.5));
const bodyE = (sp, s) => sp.eel ? eelProfile(s) : profile(s);
// 몸 모양 (길이 1 기준): 머리 +x, X 위치와 등/배 쪽 높이. 3D 모형도 같은 모양을 씀
FG.fishShape = function (sp) {
  const H = sp.hw, N = 30, bodyL = 0.8;
  const X = [], TOP = [], BOT = [];
  for (let i = 0; i <= N; i++) {
    const s = i / N, e = bodyE(sp, s);
    const headFlat = sp.flathead ? 1 - 0.25 * (1 - clamp(s / 0.3, 0, 1)) : 1;
    X.push(0.42 - s * bodyL);
    TOP.push(H * e * (1 - 0.08 * s) * headFlat);
    BOT.push(H * e * (1 + (sp.eel ? 0 : 0.16) * Math.sin(Math.PI * Math.min(1, s * 1.4))));
  }
  const nose = sp.sturgeon ? 1.5 : sp.flathead ? 0.5 : sp.eel ? 0.7 : 0.38;
  // 두께 (몸 높이 대비, 꼬리 쪽으로 얇아짐)
  const thick = s => (sp.thick || 0.5) * (sp.flathead && s < 0.3 ? 1.15 : 1) * (1 - 0.45 * Math.pow(s, 1.6));
  return { H, N, X, TOP, BOT, nose, bodyL, thick };
};
// ---------- 잡은 물고기: 옆모습 (머리 +x 방향, 가운데 0,0) ----------
// o: { body, fins, pect, eye, gloss } — 3D 모형 그림(몸 무늬만 / 지느러미만)을 만들 때 일부만 그림
FG.drawRealFish = function (g, sp, len, t, amp = 0.03, o) {
  if (sp.boot) return drawBoot(g, len, t);
  o = Object.assign({ body: true, fins: true, pect: true, eye: true, gloss: true, outline: true, bg: false, scaleK: 1 }, o);
  const sh = FG.fishShape(sp), N = sh.N, H = sh.H * len, bodyL = sh.bodyL * len;
  const X = sh.X.map(v => v * len), TOP = sh.TOP.map(v => v * len), BOT = sh.BOT.map(v => v * len), Y = [];
  for (let i = 0; i <= N; i++) { const s = i / N; Y.push(amp * len * Math.pow(s, 1.8) * Math.sin(t * 7 - s * 4.2)); }
  const at = (arr, s) => { const f = clamp(s, 0, 1) * N, i = Math.min(N - 1, Math.floor(f)); return lerp(arr[i], arr[i + 1], f - i); };
  const P = (s, v) => [at(X, s), at(Y, s) + (v < 0 ? v * at(TOP, s) : v * at(BOT, s))];
  const R = mulberry32(sp.seed);
  const fin = sp.col.fin;
  const finFill = (pts, alpha = 0.78) => {
    g.fillStyle = fin; g.globalAlpha = alpha;
    g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); g.fill();
    g.globalAlpha = 0.35; g.strokeStyle = 'rgba(30,25,15,.6)'; g.lineWidth = Math.max(0.5, len * 0.003);
    const b = pts[0], e = pts[pts.length - 1];
    for (let i = 1; i < pts.length - 1; i++) { g.beginPath(); g.moveTo(b[0] + (e[0] - b[0]) * i / pts.length, b[1] + (e[1] - b[1]) * i / pts.length); g.lineTo(pts[i][0], pts[i][1]); g.stroke(); }
    g.globalAlpha = 1;
  };
  // 등/배를 따라 길게 이어진 지느러미 (s0~s1, 높이 h0→h1)
  const longFin = (side, s0, s1, h0, h1, alpha = 0.8) => {
    const pts = [P(s0, side)];
    const n = 14;
    for (let i = 0; i <= n; i++) { const s = lerp(s0, s1, i / n), [px, py] = P(s, side), hh = H * lerp(h0, h1, i / n) * Math.min(1, i / 2 + 0.2); pts.push([px, py + side * hh]); }
    pts.push(P(s1, side));
    finFill(pts, alpha);
  };
  if (o.fins) {
    // 꼬리지느러미
    const ex = X[N], ey = Y[N], dx = X[N] - X[N - 1], dy = Y[N] - Y[N - 1], dl = Math.hypot(dx, dy) || 1;
    const ux = dx / dl, uy = dy / dl, nx = -uy, ny = ux;
    const Lt = len * (sp.eel ? 0.05 : 0.2), spr = len * (sp.eel ? 0.03 : sp.round ? 0.11 : 0.15), hb = BOT[N];
    g.fillStyle = fin; g.globalAlpha = 0.85;
    g.beginPath();
    g.moveTo(ex - nx * hb, ey - ny * hb);
    if (sp.sturgeon) {
      // 위쪽이 긴 꼬리 (상어처럼)
      g.quadraticCurveTo(ex + ux * Lt * 0.4 - nx * spr * 0.7, ey + uy * Lt * 0.4 - ny * spr * 0.7, ex + ux * Lt * 0.55 - nx * spr * 0.75, ey + uy * Lt * 0.55 - ny * spr * 0.75);
      g.quadraticCurveTo(ex + ux * Lt * 0.62, ey + uy * Lt * 0.62, ex + ux * Lt * 0.75, ey + uy * Lt * 0.75);
      g.quadraticCurveTo(ex + ux * Lt * 1.25 + nx * spr * 0.9, ey + uy * Lt * 1.25 + ny * spr * 0.9, ex + ux * Lt * 1.3 + nx * spr * 1.2, ey + uy * Lt * 1.3 + ny * spr * 1.2);
      g.quadraticCurveTo(ex + ux * Lt * 0.6 + nx * spr * 0.6, ey + uy * Lt * 0.6 + ny * spr * 0.6, ex + nx * hb, ey + ny * hb);
    } else if (sp.round) {
      g.quadraticCurveTo(ex + ux * Lt * 0.6 - nx * spr * 1.2, ey + uy * Lt * 0.6 - ny * spr * 1.2, ex + ux * Lt - nx * spr * 0.4, ey + uy * Lt - ny * spr * 0.4);
      g.quadraticCurveTo(ex + ux * Lt * 1.12, ey + uy * Lt * 1.12, ex + ux * Lt + nx * spr * 0.4, ey + uy * Lt + ny * spr * 0.4);
      g.quadraticCurveTo(ex + ux * Lt * 0.6 + nx * spr * 1.2, ey + uy * Lt * 0.6 + ny * spr * 1.2, ex + nx * hb, ey + ny * hb);
    } else if (sp.eel) {
      g.quadraticCurveTo(ex + ux * Lt * 1.6 - nx * spr * 0.5, ey + uy * Lt * 1.6 - ny * spr * 0.5, ex + ux * Lt * 1.5, ey + uy * Lt * 1.5);
      g.quadraticCurveTo(ex + ux * Lt * 1.6 + nx * spr * 0.5, ey + uy * Lt * 1.6 + ny * spr * 0.5, ex + nx * hb, ey + ny * hb);
    } else {
      g.quadraticCurveTo(ex + ux * Lt * 0.5 - nx * spr * 0.8, ey + uy * Lt * 0.5 - ny * spr * 0.8, ex + ux * Lt - nx * spr, ey + uy * Lt - ny * spr);
      g.quadraticCurveTo(ex + ux * Lt * 0.55, ey + uy * Lt * 0.55, ex + ux * Lt * 0.62, ey + uy * Lt * 0.62);
      g.quadraticCurveTo(ex + ux * Lt * 0.55, ey + uy * Lt * 0.55, ex + ux * Lt + nx * spr, ey + uy * Lt + ny * spr);
      g.quadraticCurveTo(ex + ux * Lt * 0.5 + nx * spr * 0.8, ey + uy * Lt * 0.5 + ny * spr * 0.8, ex + nx * hb, ey + ny * hb);
    }
    g.closePath(); g.fill();
    g.globalAlpha = 0.25; g.strokeStyle = '#1e1a10'; g.lineWidth = Math.max(0.5, len * 0.0035);
    if (!sp.eel) for (let i = -4; i <= 4; i++) { g.beginPath(); g.moveTo(ex, ey); g.lineTo(ex + ux * Lt * (0.85 - Math.abs(i) * 0.02) + nx * spr * i / 4.5, ey + uy * Lt * 0.9 + ny * spr * i / 4.5); g.stroke(); }
    g.globalAlpha = 1;
    // 등지느러미 / 기름지느러미 / 뒷지느러미 / 배지느러미
    if (sp.eel) { longFin(-1, 0.4, 1, 0.22, 0.5, 0.7); longFin(1, 0.52, 1, 0.2, 0.5, 0.7); }
    else if (sp.longDorsal) longFin(-1, 0.3, 0.95, 0.55, 0.6);
    else if (sp.sturgeon) finFill([P(0.72, -1), [at(X, 0.75), at(Y, 0.75) - at(TOP, 0.75) - H * 0.9], [at(X, 0.8), at(Y, 0.8) - at(TOP, 0.8) - H * 0.5], P(0.82, -1)]);
    else if (sp.spiny) {
      const pts = [P(0.22, -1)];
      for (let i = 0; i <= 10; i++) { const s = 0.22 + i * 0.05; const [px, py] = P(s, -1); pts.push([px, py - H * (0.5 + (i % 2) * 0.12) * (i < 6 ? 1 : 0.85) * (sp.hw > 0.2 ? 0.6 : 1)]); }
      pts.push(P(0.74, -1));
      finFill(pts, 0.8);
    } else if (!sp.flathead) {
      const a = sp.whisker ? 0.26 : 0.34;
      finFill([P(a, -1), [at(X, a) - len * 0.02, at(Y, a) - at(TOP, a) - H * 0.85], [at(X, a + 0.1), at(Y, a + 0.1) - at(TOP, a + 0.1) - H * 0.55], P(a + 0.15, -1)]);
    } else {
      finFill([P(0.3, -1), [at(X, 0.31), at(Y, 0.31) - at(TOP, 0.31) - H * 0.35], P(0.36, -1)]);
    }
    if (sp.adipose) { const [px, py] = P(0.8, -1); g.fillStyle = fin; g.globalAlpha = 0.85; g.beginPath(); g.ellipse(px, py, len * 0.025, H * 0.22, 0, Math.PI, 0); g.fill(); g.globalAlpha = 1; }
    if (sp.eel) { /* 위에서 그림 */ }
    else if (sp.longAnal) longFin(1, sp.longDorsal ? 0.52 : 0.42, 0.95, 0.4, 0.35);
    else if (sp.sturgeon) finFill([P(0.76, 1), [at(X, 0.79), at(Y, 0.79) + at(BOT, 0.79) + H * 0.6], P(0.84, 1)]);
    else finFill([P(0.64, 1), [at(X, 0.67), at(Y, 0.67) + at(BOT, 0.67) + H * 0.6], [at(X, 0.76), at(Y, 0.76) + at(BOT, 0.76) + H * 0.35], P(0.79, 1)]);
    if (!sp.eel) { const a = sp.sturgeon ? 0.62 : 0.43; finFill([P(a, 1), [at(X, a + 0.07), at(Y, a + 0.07) + at(BOT, a + 0.07) + H * 0.55], P(a + 0.09, 1)]); }
  }

  // 몸통
  const bodyPath = () => {
    g.beginPath();
    g.moveTo(X[0], Y[0] + BOT[0]);
    g.quadraticCurveTo(X[0] + H * sh.nose, Y[0] + (sp.sturgeon ? H * 0.15 : 0), X[0], Y[0] - TOP[0]);
    for (let i = 1; i <= N; i++) g.lineTo(X[i], Y[i] - TOP[i]);
    for (let i = N; i >= 0; i--) g.lineTo(X[i], Y[i] + BOT[i]);
    g.closePath();
  };
  if (o.body) {
    bodyPath();
    const grd = g.createLinearGradient(0, -H * 1.05, 0, H * 1.15);
    grd.addColorStop(0, sp.col.back); grd.addColorStop(0.32, sp.col.back);
    grd.addColorStop(0.5, sp.col.side); grd.addColorStop(0.78, sp.col.belly); grd.addColorStop(1, sp.col.belly);
    g.fillStyle = grd;
    if (o.bg) g.fillRect(-len * 3, -len * 3, len * 6, len * 6); // 3D 무늬용: 몸 밖도 같은 색으로 채움
    else g.fill();
    g.save(); g.clip();
    // 무늬
    const dot = (s, v, r, c, a) => { const [px, py] = P(s, v); g.fillStyle = c; g.globalAlpha = a; g.beginPath(); g.arc(px, py, r, 0, TAU); g.fill(); };
    const ell = (s, v, rx, ry, c, a, rot = 0) => { const [px, py] = P(s, v); g.fillStyle = c; g.globalAlpha = a; g.beginPath(); g.ellipse(px, py, rx, ry, rot, 0, TAU); g.fill(); };
    const band = (v, w, c, a, s0 = 0.12, s1 = 0.96) => {
      g.strokeStyle = c; g.globalAlpha = a; g.lineWidth = w; g.lineCap = 'round';
      g.beginPath(); for (let s = s0; s <= s1; s += 0.02) { const [px, py] = P(s, v); s === s0 ? g.moveTo(px, py) : g.lineTo(px, py); } g.stroke();
    };
    const bars = (n, s0, ds, c, a, w) => { for (let i = 0; i < n; i++) { const s = s0 + i * ds; const [x0, y0] = P(s, -0.95), [x1, y1] = P(s + 0.02, 0.7); g.strokeStyle = c; g.globalAlpha = a; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); } };
    const scute = (s, v, r) => { const [px, py] = P(s, v); g.globalAlpha = 0.9; g.fillStyle = '#d9d6cb'; g.beginPath(); g.moveTo(px + r, py); g.lineTo(px, py - r * 0.75); g.lineTo(px - r, py); g.lineTo(px, py + r * 0.75); g.closePath(); g.fill(); g.fillStyle = 'rgba(60,60,55,.6)'; g.beginPath(); g.moveTo(px - r, py); g.lineTo(px, py + r * 0.75); g.lineTo(px + r, py); g.closePath(); g.fill(); };
    switch (sp.pat) {
      case 'speckle':
        band(-0.05, H * 0.22, '#3a3424', 0.35);
        for (let i = 0; i < 70; i++) dot(0.08 + R() * 0.88, -0.9 + R() * 1.2, len * (0.004 + R() * 0.007), '#2c2818', 0.55);
        break;
      case 'barsPink':
        ell(0.5, 0.35, len * 0.36, H * 0.35, '#f2a49a', 0.25);
        for (let i = 0; i < 9; i++) { const s = 0.26 + i * 0.075; const [x0, y0] = P(s, -0.75), [x1, y1] = P(s - 0.02, 0.55); g.strokeStyle = '#4f8794'; g.globalAlpha = 0.42; g.lineWidth = len * 0.024; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }
        break;
      case 'stripe':
        band(-0.04, H * 0.24, '#26301f', 0.5);
        band(0.3, H * 0.3, '#d6b46a', 0.18, 0.2, 0.9);
        break;
      case 'barsDark':
        bars(7, 0.2, 0.1, '#1e1c10', 0.33, len * 0.05);
        for (let i = 0; i < 40; i++) dot(0.15 + R() * 0.8, -0.8 + R() * 1.3, len * (0.004 + R() * 0.006), '#1a180c', 0.4);
        break;
      case 'blotch':
        for (let i = 0; i < 5; i++) ell(0.2 + i * 0.17, -0.15 + (i % 2) * 0.15, len * 0.07, H * 0.5, '#2e2410', 0.55, (R() - 0.5) * 0.6);
        break;
      case 'leopard':
        for (let i = 0; i < 55; i++) { const s = 0.1 + R() * 0.86, v = -0.9 + R() * 1.4, r = len * (0.008 + R() * 0.018); ell(s, v, r, r * (0.7 + R() * 0.5), '#2a2412', 0.62, R() * 3); }
        break;
      case 'parr':
        for (let i = 0; i < 8; i++) ell(0.22 + i * 0.09, 0.0, len * 0.028, H * 0.3, '#3d4a5a', 0.45);
        for (let i = 0; i < 26; i++) dot(0.12 + R() * 0.8, -0.85 + R() * 0.55, len * (0.004 + R() * 0.004), '#1c1c18', 0.7);
        band(0.02, H * 0.14, '#d99aa0', 0.18, 0.2, 0.9);
        break;
      case 'mottle':
        for (let i = 0; i < 60; i++) ell(0.05 + R() * 0.92, -0.9 + R() * 1.3, len * (0.01 + R() * 0.025), H * (0.06 + R() * 0.15), R() < 0.75 ? '#1a1c14' : '#8a8c74', 0.3, R() * 3);
        break;
      case 'blackdots':
        band(0.1, H * 0.35, '#b0584a', 0.18, 0.15, 0.9);
        for (let i = 0; i < 110; i++) dot(0.08 + R() * 0.86, -0.92 + R() * 0.95, len * (0.003 + R() * 0.005), '#120e0a', 0.75);
        break;
      case 'plain':
        band(-0.7, H * 0.5, sp.col.back, 0.35, 0.05, 0.98);
        band(0.05, H * 0.5, '#ffffff', 0.08, 0.15, 0.9);
        break;
      case 'ayu':
        band(-0.55, H * 0.45, '#3f3f22', 0.3, 0.05, 0.98);
        ell(0.31, -0.08, len * 0.055, H * 0.3, '#f0c63c', 0.8);
        ell(0.31, -0.08, len * 0.075, H * 0.42, '#f0c63c', 0.25);
        break;
      case 'rainbow':
        band(0.0, H * 0.5, '#e46d7c', 0.5, 0.12, 0.96);
        band(0.0, H * 0.2, '#f19aa2', 0.35, 0.2, 0.9);
        for (let i = 0; i < 140; i++) dot(0.05 + R() * 0.92, -0.95 + R() * 1.25, len * (0.003 + R() * 0.004), '#15120e', 0.8);
        break;
      case 'bass':
        for (let i = 0; i < 16; i++) ell(0.14 + i * 0.052, -0.02 + (R() - 0.5) * 0.2, len * (0.022 + R() * 0.02), H * (0.16 + R() * 0.12), '#1b2410', 0.55, R() - 0.5);
        band(-0.65, H * 0.5, '#24301a', 0.3, 0.05, 0.98);
        for (let i = 0; i < 3; i++) { const [x0, y0] = P(0.06 + i * 0.04, -0.1), [x1, y1] = P(0.17 + i * 0.03, 0.2); g.strokeStyle = '#2a3418'; g.globalAlpha = 0.5; g.lineWidth = len * 0.008; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }
        break;
      case 'bluegill':
        ell(0.32, 0.75, len * 0.16, H * 0.45, '#ef9a3c', 0.45);
        bars(7, 0.24, 0.09, '#1b2620', 0.3, len * 0.045);
        ell(0.21, -0.15, len * 0.03, H * 0.14, '#0a0f14', 0.95);
        ell(0.12, 0.2, len * 0.05, H * 0.12, '#5c87a8', 0.35, 0.4);
        break;
      case 'snake':
        for (let i = 0; i < 10; i++) { ell(0.16 + i * 0.083, -0.38, len * 0.034, H * 0.32, '#141610', 0.6, 0.3); ell(0.2 + i * 0.083, 0.32, len * 0.028, H * 0.25, '#141610', 0.45, -0.3); }
        band(-0.12, H * 0.1, '#141610', 0.5, 0.02, 0.2);
        band(0.25, H * 0.08, '#141610', 0.4, 0.04, 0.2);
        break;
      case 'sturgeon':
        for (let i = 0; i < 160; i++) dot(0.03 + R() * 0.95, -0.95 + R() * 1.6, len * (0.0015 + R() * 0.0025), R() < 0.5 ? '#2a2e30' : '#a0a6a8', 0.5);
        for (let s = 0.2; s < 0.72; s += 0.045) scute(s, -0.93, len * 0.011);
        for (let s = 0.17; s < 0.96; s += 0.028) scute(s, -0.18, len * 0.008);
        for (let s = 0.24; s < 0.62; s += 0.05) scute(s, 0.78, len * 0.008);
        break;
    }
    g.globalAlpha = 1;
    // 비늘
    if (!sp.scaleless) {
      const big = !!sp.bigScale;
      const st = big ? Math.max(0.03, 13 / bodyL) : Math.max(0.018, 7 / bodyL), r = len * (big ? 0.022 : 0.012);
      g.lineWidth = Math.max(0.4, len * (big ? 0.003 : 0.0022));
      for (let s = 0.2; s < 0.95; s += st) for (let v = -0.85; v < 0.85; v += big ? 0.26 : 0.22) {
        const [px, py] = P(s + ((Math.round(v * 10) % 2) ? st / 2 : 0), v);
        g.strokeStyle = `rgba(255,255,255,${(big ? 0.2 : 0.13) * o.scaleK})`; g.beginPath(); g.arc(px, py, r, -1.1, 1.1); g.stroke();
        g.strokeStyle = `rgba(0,0,0,${(big ? 0.16 : 0.09) * o.scaleK})`; g.beginPath(); g.arc(px + len * 0.003, py, r, -1.1, 1.1); g.stroke();
      }
    }
    // 옆줄
    if (!sp.eel) {
      g.strokeStyle = 'rgba(255,255,255,.28)'; g.lineWidth = Math.max(0.6, len * 0.003); g.setLineDash([len * 0.008, len * 0.006]);
      g.beginPath(); for (let s = 0.2; s <= 0.95; s += 0.02) { const [px, py] = P(s, -0.12); s === 0.2 ? g.moveTo(px, py) : g.lineTo(px, py); } g.stroke();
      g.setLineDash([]);
    }
    // 젖은 광택
    if (o.gloss) { band(-0.5, H * 0.32, '#ffffff', 0.16, 0.08, 0.8); band(-0.62, H * 0.08, '#ffffff', 0.35, 0.12, 0.55); }
    // 아가미 뚜껑
    { const gs = sp.eel ? 0.13 : 0.2, [ax, ay] = P(gs, -0.85), [bx, by] = P(gs, 0.85); const [cx, cy] = P(gs + 0.06, 0);
      g.globalAlpha = 1; g.strokeStyle = 'rgba(20,15,10,.35)'; g.lineWidth = Math.max(0.8, len * 0.006);
      g.beginPath(); g.moveTo(ax, ay); g.quadraticCurveTo(cx, cy, bx, by); g.stroke();
      g.strokeStyle = 'rgba(255,255,255,.18)'; g.beginPath(); g.moveTo(ax - len * 0.006, ay); g.quadraticCurveTo(cx - len * 0.006, cy, bx - len * 0.006, by); g.stroke(); }
    if (sp.eyespot) { dot(0.215, -0.05, len * 0.018, '#1e2a3a', 0.85); }
    g.restore();
    // 몸 테두리 (아래쪽 어둡게)
    if (o.outline) { bodyPath(); g.strokeStyle = 'rgba(20,16,10,.35)'; g.lineWidth = Math.max(0.6, len * 0.004); g.stroke(); }
  }
  // 가슴지느러미
  if (o.fins && o.pect) { const [px, py] = P(0.24, 0.35); g.fillStyle = fin; g.globalAlpha = 0.7;
    g.beginPath(); g.ellipse(px - len * 0.035, py + H * 0.1, len * (sp.sturgeon ? 0.08 : 0.06), H * 0.2, 0.5 + Math.sin(t * 9) * 0.25, 0, TAU); g.fill(); g.globalAlpha = 1; }
  // 입
  if (o.body) { g.strokeStyle = 'rgba(30,20,15,.7)'; g.lineWidth = Math.max(0.8, len * 0.005);
    if (sp.sturgeon) { const [mx, my] = P(0.09, 0.85); g.beginPath(); g.ellipse(mx, my, len * 0.012, H * 0.08, 0, 0, Math.PI); g.stroke(); }
    else { const [mx, my] = P(0, 0.1); g.beginPath(); g.moveTo(mx + H * 0.3, my); g.quadraticCurveTo(mx - len * 0.02, my + H * 0.12, mx - len * (sp.bigMouth ? 0.09 : 0.035), my + H * (sp.bigMouth ? 0.05 : 0.1)); g.stroke(); } }
  // 수염
  if (o.fins && sp.whisker) {
    g.strokeStyle = sp.col.back; g.lineWidth = Math.max(0.8, len * 0.006); g.lineCap = 'round'; g.globalAlpha = 1;
    for (let i = 0; i < sp.whisker; i++) {
      if (sp.sturgeon) { // 주둥이 밑에 짧은 수염 4가닥
        const [mx, my] = P(0.0, 0.2), bx = mx + H * (0.25 + i * 0.12), L2 = len * 0.035;
        g.beginPath(); g.moveTo(bx, my); g.quadraticCurveTo(bx - L2 * 0.2, my + L2 * 0.6, bx - L2 * 0.1 + Math.sin(t * 5 + i) * L2 * 0.2, my + L2); g.stroke();
        continue;
      }
      const [mx, my] = P(0.01, 0.05 + i * 0.08);
      const L2 = len * (sp.flathead ? 0.3 - i * 0.12 : 0.13 - i * 0.02) * (sp.whLen || 1), sw = Math.sin(t * 5 + i) * len * 0.02 * (sp.whLen || 1);
      g.beginPath(); g.moveTo(mx, my); g.quadraticCurveTo(mx + L2 * 0.4, my + L2 * 0.4 + sw, mx + L2 * 0.2 - L2 * 0.1, my + L2 * (0.8 + i * 0.1) + sw); g.stroke();
    }
  }
  // 눈
  if (o.eye) { const [ex2, ey2] = P(0.075, -0.3), r = len * (len < 120 ? 0.045 : 0.034) * (sp.flathead ? 0.6 : sp.sturgeon || sp.eel ? 0.5 : 1);
    const ig = g.createRadialGradient(ex2, ey2, r * 0.2, ex2, ey2, r);
    ig.addColorStop(0, '#2a2010'); ig.addColorStop(0.55, '#c9a34a'); ig.addColorStop(1, '#5c4a22');
    g.fillStyle = ig; g.beginPath(); g.arc(ex2, ey2, r, 0, TAU); g.fill();
    g.fillStyle = '#050505'; g.beginPath(); g.arc(ex2 + r * 0.1, ey2, r * 0.55, 0, TAU); g.fill();
    g.fillStyle = 'rgba(255,255,255,.9)'; g.beginPath(); g.arc(ex2 - r * 0.2, ey2 - r * 0.28, r * 0.22, 0, TAU); g.fill(); }
};

function drawBoot(g, len, t) {
  // 왼쪽을 보는 고무 부츠 (높이 = len)
  const h = len, w = len * 0.62;
  g.save(); g.rotate(Math.sin(t * 3) * 0.04);
  g.translate(w * 0.1, 0);
  const path = () => {
    g.beginPath();
    g.moveTo(-w * 0.05, -h * 0.5);                   // 입구 왼쪽
    g.lineTo(w * 0.32, -h * 0.5);                    // 입구 오른쪽
    g.quadraticCurveTo(w * 0.36, -h * 0.05, w * 0.36, h * 0.3);
    g.quadraticCurveTo(w * 0.38, h * 0.48, w * 0.25, h * 0.5);  // 뒤꿈치
    g.lineTo(-w * 0.62, h * 0.5);                    // 밑창
    g.quadraticCurveTo(-w * 0.78, h * 0.48, -w * 0.72, h * 0.32);  // 앞코
    g.quadraticCurveTo(-w * 0.62, h * 0.16, -w * 0.3, h * 0.12);
    g.quadraticCurveTo(-w * 0.08, h * 0.08, -w * 0.06, -h * 0.1);
    g.closePath();
  };
  path();
  const gr = g.createLinearGradient(-w * 0.6, 0, w * 0.4, 0);
  gr.addColorStop(0, '#3e4528'); gr.addColorStop(0.45, '#58603a'); gr.addColorStop(1, '#2c311c');
  g.fillStyle = gr; g.fill();
  g.save(); g.clip();
  g.fillStyle = 'rgba(255,255,255,.14)'; g.fillRect(-w * 0.02, -h * 0.5, w * 0.08, h * 0.75);
  g.fillStyle = 'rgba(70,50,25,.55)';
  for (let i = 0; i < 14; i++) { g.beginPath(); g.ellipse(-w * 0.5 + (i * 37 % 80) / 80 * w * 0.8, h * 0.25 + (i * 13 % 20) / 100 * h, w * 0.06, h * 0.03, 0, 0, TAU); g.fill(); }
  g.fillStyle = '#1c1a12'; g.fillRect(-w, h * 0.43, w * 2, h * 0.1);
  g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = len * 0.01;
  g.beginPath(); g.moveTo(-w * 0.06, -h * 0.38); g.lineTo(w * 0.33, -h * 0.38); g.stroke();
  g.restore();
  path(); g.strokeStyle = 'rgba(10,10,5,.5)'; g.lineWidth = len * 0.012; g.stroke();
  g.fillStyle = '#1b1d12'; g.beginPath(); g.ellipse(w * 0.135, -h * 0.5, w * 0.19, h * 0.035, 0, 0, TAU); g.fill();
  // 물방울
  g.fillStyle = 'rgba(200,225,235,.8)';
  for (let i = 0; i < 3; i++) { const y = ((t * 0.9 + i * 0.33) % 1) * h * 0.5 + h * 0.5; g.beginPath(); g.ellipse(-w * 0.4 + i * w * 0.3, y, 1.6, 2.6, 0, 0, TAU); g.fill(); }
  g.restore();
}

// ---------- 물속 그림자: 위에서 본 모습 (검은색) ----------
FG.drawFishShadow = function (g, x, y, ang, len, phase, amp, sp) {
  g.save(); g.translate(x, y); g.rotate(ang);
  if (sp.boot) {
    g.fillStyle = 'rgba(0,0,0,.95)';
    g.beginPath();
    g.moveTo(-len * 0.5, -len * 0.14); g.lineTo(len * 0.05, -len * 0.16); g.quadraticCurveTo(len * 0.12, -len * 0.18, len * 0.2, -len * 0.3);
    g.lineTo(len * 0.42, -len * 0.3); g.quadraticCurveTo(len * 0.5, -len * 0.05, len * 0.42, len * 0.16);
    g.lineTo(-len * 0.5, len * 0.16); g.quadraticCurveTo(-len * 0.62, 0, -len * 0.5, -len * 0.14); g.fill();
    g.restore(); return;
  }
  const N = 12, Wd = len * (sp.flathead ? 0.115 : 0.095) * (sp.eel ? 0.5 : sp.sturgeon || sp.hw > 0.18 ? 1.12 : 1);
  const L = [], Rr = [];
  let tx = 0, ty = 0, tux = -1, tuy = 0;
  for (let i = 0; i <= N; i++) {
    const s = i / N;
    const cx = len * (0.42 - s * 0.82), cy = amp * len * Math.pow(s, 1.5) * Math.sin(phase - s * 4.5);
    let w = Wd * bodyE(sp, s) * (sp.flathead ? 1.2 - s * 0.4 : 1);
    if (s < 0.08) w *= 0.7 + s * 3.5;
    L.push([cx, cy - w]); Rr.push([cx, cy + w]);
    if (i === N) { tx = cx; ty = cy; }
    if (i === N - 1) { tux = cx; tuy = cy; }
  }
  g.fillStyle = 'rgba(0,0,0,.95)';
  g.beginPath();
  g.moveTo(L[0][0], L[0][1]);
  for (let i = 1; i <= N; i++) g.lineTo(L[i][0], L[i][1]);
  for (let i = N; i >= 0; i--) g.lineTo(Rr[i][0], Rr[i][1]);
  g.closePath(); g.fill();
  g.beginPath(); g.ellipse(L[0][0] - Wd * 0.2, 0 + (L[0][1] + Rr[0][1]) / 2, Wd * 0.7, Wd * 0.75, 0, 0, TAU); g.fill();
  // 꼬리
  const dx = tx - tux, dy = ty - tuy, dl = Math.hypot(dx, dy) || 1, ux = dx / dl, uy = dy / dl;
  const Lt = len * 0.17, spr = len * 0.085;
  g.beginPath(); g.moveTo(tx, ty);
  g.lineTo(tx + ux * Lt - uy * spr, ty + uy * Lt + ux * spr);
  g.quadraticCurveTo(tx + ux * Lt * 0.7, ty + uy * Lt * 0.7, tx + ux * Lt + uy * spr, ty + uy * Lt - ux * spr);
  g.closePath(); g.fill();
  // 가슴지느러미 (파닥파닥)
  const fl = Math.sin(phase * 1.7) * 0.35;
  for (const sd of [-1, 1]) {
    g.save(); g.translate(len * 0.22, sd * Wd * 0.85); g.rotate(sd * (0.9 + fl));
    g.beginPath(); g.ellipse(-len * 0.05, 0, len * 0.06, Wd * 0.35, 0, 0, TAU); g.fill(); g.restore();
  }
  g.restore();
};
})();
