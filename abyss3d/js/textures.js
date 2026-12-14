// 절차적 저해상도 텍스처 (2010년대 인디 게임 느낌: 작은 캔버스 + 최근접 필터)
import * as THREE from 'three';

let seed = 12345;
const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
export const reseed = v => { seed = (v % 2147483646) + 1; };
const cl = v => (v < 0 ? 0 : v > 255 ? 255 : v | 0);
const rgb = (c, k = 1) => `rgb(${cl(c[0] * k)},${cl(c[1] * k)},${cl(c[2] * k)})`;
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
export function toTex(c, repeat = true) {
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestMipmapLinearFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
function grain(x, w, h, amt) {
  const im = x.getImageData(0, 0, w, h), d = im.data;
  for (let i = 0; i < d.length; i += 4) { const n = (R() - 0.5) * amt; d[i] = cl(d[i] + n); d[i + 1] = cl(d[i + 1] + n); d[i + 2] = cl(d[i + 2] + n); }
  x.putImageData(im, 0, 0);
}
function grime(x, w, h, k = 0.35) {
  const g = x.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, `rgba(0,0,0,${k * 0.6})`); g.addColorStop(0.25, 'rgba(0,0,0,0)'); g.addColorStop(0.8, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${k})`);
  x.fillStyle = g; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 5; i++) { x.fillStyle = `rgba(0,0,0,${0.08 + R() * 0.1})`; const sx = R() * w; x.fillRect(sx, 0, 1 + R() * 3, h * (0.3 + R() * 0.7)); }
}
function splat(x, cx, cy, r, col, drip = true) {
  x.fillStyle = col;
  for (let i = 0; i < 9; i++) { const a = R() * 6.28, d = R() * r; x.beginPath(); x.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, r * (0.2 + R() * 0.45), 0, 6.28); x.fill(); }
  if (drip) for (let i = 0; i < 4; i++) x.fillRect(cx + (R() - 0.5) * r * 1.6, cy, 1 + (R() * 2 | 0), r * (1 + R() * 3));
}
export function bloodify(src, amt = 3, col = 'rgba(110,8,8,0.85)') {
  const [c, x] = canvas(src.width, src.height);
  x.drawImage(src, 0, 0);
  for (let i = 0; i < amt; i++) splat(x, R() * c.width, R() * c.height * 0.8, 3 + R() * 7, col);
  if (R() < 0.5) { x.fillStyle = col; x.save(); x.translate(R() * c.width, c.height * (0.3 + R() * 0.4)); x.rotate(R() - 0.5); x.fillRect(0, 0, c.width * 0.6, 3 + R() * 3); x.restore(); }
  if (R() < 0.35) hand(x, R() * c.width * 0.7 + 6, c.height * (0.3 + R() * 0.3), col);
  return c;
}
function hand(x, cx, cy, col) {
  x.fillStyle = col;
  x.fillRect(cx, cy, 7, 8);
  for (let f = 0; f < 4; f++) x.fillRect(cx + f * 2, cy - 5 - (f === 1 || f === 2 ? 1 : 0), 1.5, 6);
  x.fillRect(cx + 7, cy + 1, 3, 2);
}
export function graffiti(src, text) {
  const [c, x] = canvas(src.width, src.height);
  x.drawImage(src, 0, 0);
  x.save();
  x.translate(c.width / 2, c.height * 0.45);
  x.rotate((R() - 0.5) * 0.25);
  x.font = `bold ${Math.min(22, Math.floor((c.width * 1.6) / text.length))}px serif`;
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillStyle = 'rgba(120,6,6,0.92)';
  x.fillText(text, 0, 0);
  for (let i = 0; i < 6; i++) x.fillRect((R() - 0.5) * c.width * 0.8, 6, 1.4, 4 + R() * 16);
  x.restore();
  return c;
}

// ───────────── 벽 ─────────────
function brick(p, w = 64, h = 96) {
  const [c, x] = canvas(w, h);
  x.fillStyle = rgb(p.b, 0.55); x.fillRect(0, 0, w, h);
  const bh = 8, bw = 16;
  for (let r = 0; r * bh < h; r++) for (let k = -1; k * bw < w; k++) {
    const ox = (r % 2) * (bw / 2);
    x.fillStyle = rgb(p.b, 0.78 + R() * 0.38);
    x.fillRect(k * bw + ox + 1, r * bh + 1, bw - 2, bh - 2);
    if (R() < 0.08) { x.fillStyle = rgb(p.b, 0.5); x.fillRect(k * bw + ox + 3, r * bh + 2, 4, 3); }
  }
  grain(x, w, h, 28); grime(x, w, h);
  return c;
}
function concrete(p, w = 64, h = 96) {
  const [c, x] = canvas(w, h);
  x.fillStyle = rgb(p.b); x.fillRect(0, 0, w, h);
  grain(x, w, h, 34);
  x.fillStyle = rgb(p.b, 0.7); x.fillRect(0, h / 3, w, 1); x.fillRect(0, (h * 2) / 3, w, 1); x.fillRect(w / 2, 0, 1, h);
  x.strokeStyle = rgb(p.b, 0.55); x.lineWidth = 1;
  for (let i = 0; i < 3; i++) { x.beginPath(); let px = R() * w, py = R() * h; x.moveTo(px, py); for (let k = 0; k < 5; k++) { px += (R() - 0.5) * 12; py += R() * 10; x.lineTo(px, py); } x.stroke(); }
  if (p.moss) for (let i = 0; i < 8; i++) { x.fillStyle = `rgba(${60 + R() * 30},${90 + R() * 40},40,0.55)`; x.beginPath(); x.arc(R() * w, h - R() * h * 0.4, 3 + R() * 7, 0, 6.28); x.fill(); }
  grime(x, w, h, 0.45);
  return c;
}
function tiles(p, w = 64, h = 96, n = 8) {
  const [c, x] = canvas(w, h);
  x.fillStyle = rgb(p.b, 0.5); x.fillRect(0, 0, w, h);
  for (let ty = 0; ty < h; ty += n) for (let tx = 0; tx < w; tx += n) {
    if (R() < 0.04) continue;
    x.fillStyle = rgb(p.b, 0.85 + R() * 0.25); x.fillRect(tx + 0.5, ty + 0.5, n - 1, n - 1);
    if (R() < 0.06) { x.strokeStyle = rgb(p.b, 0.45); x.beginPath(); x.moveTo(tx + R() * n, ty); x.lineTo(tx + R() * n, ty + n); x.stroke(); }
  }
  grain(x, w, h, 20); grime(x, w, h, 0.5);
  return c;
}
function metal(p, w = 64, h = 96) {
  const [c, x] = canvas(w, h);
  x.fillStyle = rgb(p.b); x.fillRect(0, 0, w, h);
  grain(x, w, h, 22);
  x.fillStyle = rgb(p.b, 0.6);
  for (let y = 0; y < h; y += 32) x.fillRect(0, y, w, 2);
  x.fillRect(0, 0, 2, h); x.fillRect(w / 2, 0, 2, h);
  x.fillStyle = rgb(p.b, 1.3);
  for (let y = 4; y < h; y += 32) for (let k = 6; k < w; k += 12) x.fillRect(k, y, 2, 2);
  for (let i = 0; i < 10; i++) { x.fillStyle = `rgba(${120 + R() * 40},${50 + R() * 20},20,${0.3 + R() * 0.3})`; x.beginPath(); x.arc(R() * w, R() * h, 2 + R() * 6, 0, 6.28); x.fill(); }
  grime(x, w, h, 0.5);
  return c;
}

// ───────────── 바닥 / 천장 ─────────────
function slabs(p, w = 64) {
  const [c, x] = canvas(w, w);
  x.fillStyle = rgb(p.b, 0.5); x.fillRect(0, 0, w, w);
  const cells = [[0, 0, 32, 32], [32, 0, 32, 20], [32, 20, 32, 44], [0, 32, 32, 32]];
  for (const [a, b, cw, ch] of cells) { x.fillStyle = rgb(p.b, 0.8 + R() * 0.35); x.fillRect(a + 1, b + 1, cw - 2, ch - 2); }
  grain(x, w, w, 30);
  for (let i = 0; i < 4; i++) { x.fillStyle = `rgba(0,0,0,${0.1 + R() * 0.15})`; x.beginPath(); x.arc(R() * w, R() * w, 4 + R() * 10, 0, 6.28); x.fill(); }
  return c;
}
function grate(p, w = 64) {
  const [c, x] = canvas(w, w);
  x.fillStyle = rgb(p.b, 0.4); x.fillRect(0, 0, w, w);
  x.fillStyle = rgb(p.b, 1);
  for (let y = 0; y < w; y += 8) for (let k = 0; k < w; k += 8) { x.fillRect(k + 1, y + 1, 6, 2); x.fillRect(k + ((y / 8) % 2 ? 1 : 4), y + 3, 3, 4); }
  grain(x, w, w, 26);
  return c;
}
function ceiling(p, w = 64) {
  const [c, x] = canvas(w, w);
  x.fillStyle = rgb(p.b, 0.55); x.fillRect(0, 0, w, w);
  grain(x, w, w, 24);
  x.fillStyle = rgb(p.b, 0.35); x.fillRect(0, w / 2, w, 3); x.fillRect(w / 2, 0, 3, w);
  for (let i = 0; i < 3; i++) { x.fillStyle = 'rgba(40,30,20,0.25)'; x.beginPath(); x.arc(R() * w, R() * w, 5 + R() * 9, 0, 6.28); x.fill(); }
  return c;
}
function liquid(a, b, w = 64) {
  const [c, x] = canvas(w, w);
  x.fillStyle = rgb(a); x.fillRect(0, 0, w, w);
  for (let i = 0; i < 40; i++) { x.fillStyle = rgb(R() < 0.5 ? a : b, 0.8 + R() * 0.4); x.beginPath(); x.ellipse(R() * w, R() * w, 3 + R() * 8, 2 + R() * 4, R() * 3, 0, 6.28); x.fill(); }
  grain(x, w, w, 20);
  return c;
}
function carpet(w = 64) {
  const [c, x] = canvas(w, w);
  x.fillStyle = '#4a1a1e'; x.fillRect(0, 0, w, w);
  x.strokeStyle = '#8a6a2a'; x.lineWidth = 2; x.strokeRect(4, 4, w - 8, w - 8);
  grain(x, w, w, 30);
  return c;
}
function moss(p, w = 64) {
  const c = slabs(p, w), x = c.getContext('2d');
  for (let i = 0; i < 30; i++) { x.fillStyle = `rgba(${50 + R() * 40},${80 + R() * 50},${30 + R() * 20},0.7)`; x.beginPath(); x.arc(R() * w, R() * w, 2 + R() * 6, 0, 6.28); x.fill(); }
  return c;
}
export function rust(w = 32) {
  const [c, x] = canvas(w, w);
  x.fillStyle = '#5a3a28'; x.fillRect(0, 0, w, w);
  grain(x, w, w, 40);
  x.fillStyle = 'rgba(0,0,0,0.35)'; x.fillRect(0, 6, w, 2); x.fillRect(0, w - 8, w, 2);
  return c;
}
export function redBarrel(w = 32) {
  const [c, x] = canvas(w, w);
  x.fillStyle = '#8a1a14'; x.fillRect(0, 0, w, w);
  grain(x, w, w, 30);
  x.fillStyle = '#e8c020'; x.fillRect(0, 12, w, 6);
  x.fillStyle = '#111'; x.font = 'bold 6px sans-serif'; x.fillText('위험', 4, 17);
  return c;
}
export function wood(w = 32) {
  const [c, x] = canvas(w, w);
  x.fillStyle = '#6a4a2a'; x.fillRect(0, 0, w, w);
  for (let y = 0; y < w; y += 8) { x.fillStyle = rgb([106, 74, 42], 0.8 + R() * 0.3); x.fillRect(0, y + 1, w, 6); }
  x.fillStyle = 'rgba(0,0,0,0.4)'; x.fillRect(0, 0, w, 2); x.fillRect(0, w - 2, w, 2); x.fillRect(0, 0, 2, w); x.fillRect(w - 2, 0, 2, w);
  grain(x, w, w, 24);
  return c;
}
export function paper(text, w = 32) {
  const [c, x] = canvas(w, w);
  x.fillStyle = '#d8cfb0'; x.fillRect(0, 0, w, w);
  x.fillStyle = 'rgba(40,30,20,0.6)';
  for (let y = 5; y < w - 3; y += 4) x.fillRect(4, y, w - 8 - R() * 8, 1);
  grain(x, w, w, 18);
  return c;
}
export function medkit(w = 32) {
  const [c, x] = canvas(w, w);
  x.fillStyle = '#e8e8e0'; x.fillRect(0, 0, w, w);
  x.fillStyle = '#c01818'; x.fillRect(w / 2 - 3, 6, 6, w - 12); x.fillRect(6, w / 2 - 3, w - 12, 6);
  grain(x, w, w, 14);
  return c;
}
export function sign(text, color = '#3aff6a', w = 64, h = 24) {
  const [c, x] = canvas(w, h);
  x.fillStyle = '#081208'; x.fillRect(0, 0, w, h);
  x.fillStyle = color; x.font = 'bold 13px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(text, w / 2, h / 2 + 1);
  return c;
}
export function glow(r = 255, g = 200, b = 120) {
  const [c, x] = canvas(64, 64), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, `rgba(${r},${g},${b},1)`); gr.addColorStop(0.3, `rgba(${r},${g},${b},0.6)`); gr.addColorStop(1, `rgba(${r},${g},${b},0)`);
  x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
export function flash() {
  const [c, x] = canvas(64, 64);
  x.translate(32, 32);
  for (let i = 0; i < 7; i++) {
    x.rotate((Math.PI * 2) / 7 + R() * 0.3);
    const gr = x.createLinearGradient(0, 0, 30, 0);
    gr.addColorStop(0, 'rgba(255,240,180,1)'); gr.addColorStop(1, 'rgba(255,140,40,0)');
    x.fillStyle = gr; x.beginPath(); x.moveTo(0, -4); x.lineTo(28 + R() * 4, 0); x.lineTo(0, 4); x.fill();
  }
  const gr = x.createRadialGradient(0, 0, 0, 0, 0, 14);
  gr.addColorStop(0, 'rgba(255,255,230,1)'); gr.addColorStop(1, 'rgba(255,180,60,0)');
  x.fillStyle = gr; x.beginPath(); x.arc(0, 0, 14, 0, 6.28); x.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
export function decal(kind) {
  const [c, x] = canvas(32, 32);
  if (kind === 'hole') {
    x.fillStyle = 'rgba(0,0,0,0.6)'; x.beginPath(); x.arc(16, 16, 9, 0, 6.28); x.fill();
    x.fillStyle = 'rgba(0,0,0,0.95)'; x.beginPath(); x.arc(16, 16, 4, 0, 6.28); x.fill();
  } else if (kind === 'scorch') {
    const gr = x.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(0,0,0,0.9)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
  } else {
    splat(x, 16, 14, 8, kind === 'acid' ? 'rgba(80,160,20,0.9)' : 'rgba(255,255,255,0.95)', false);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// 인간형 몬스터 피부/옷/얼굴
export function skin(hex, blood = 0.5, w = 32) {
  const [c, x] = canvas(w, w);
  x.fillStyle = hex; x.fillRect(0, 0, w, w);
  grain(x, w, w, 40);
  for (let i = 0; i < 6; i++) { x.fillStyle = `rgba(${40 + R() * 40},${10 + R() * 20},${20 + R() * 30},0.35)`; x.beginPath(); x.arc(R() * w, R() * w, 2 + R() * 4, 0, 6.28); x.fill(); }
  if (R() < blood) for (let i = 0; i < 3; i++) splat(x, R() * w, R() * w, 2 + R() * 4, 'rgba(110,8,8,0.9)');
  return toTex(c, false);
}
export function cloth(hex, w = 32) {
  const [c, x] = canvas(w, w);
  x.fillStyle = hex; x.fillRect(0, 0, w, w);
  grain(x, w, w, 30);
  for (let i = 0; i < 4; i++) { x.fillStyle = 'rgba(0,0,0,0.5)'; x.fillRect(R() * w, R() * w, 2 + R() * 6, 1 + R() * 4); }
  for (let i = 0; i < 2; i++) splat(x, R() * w, R() * w, 2 + R() * 4, 'rgba(90,6,6,0.85)');
  return toTex(c, false);
}
export function face(hex, kind = 0, w = 32) {
  const [c, x] = canvas(w, w);
  x.fillStyle = hex; x.fillRect(0, 0, w, w);
  grain(x, w, w, 40);
  x.fillStyle = '#0a0606';
  x.fillRect(6, 9, 7, 6); x.fillRect(19, 9, 7, 6);
  if (kind === 1) { x.fillRect(9, 19, 14, 11); x.fillStyle = '#d8d0b8'; for (let i = 0; i < 5; i++) x.fillRect(10 + i * 3, 19, 2, 3); }
  else { x.fillRect(11, 20, 10, 7); x.fillStyle = '#c8c0a8'; x.fillRect(12, 20, 2, 2); x.fillRect(17, 20, 2, 2); }
  splat(x, 8 + R() * 16, 24, 3, 'rgba(110,8,8,0.9)');
  return toTex(c, false);
}

// ───────────── 생물군별 세트 ─────────────
const PAL = {
  crypt: { wall: 'brick', wc: [118, 106, 96], fl: 'slabs', fc: [96, 90, 84], cc: [70, 66, 62], fog: 0x050406, amb: 0x2a2630 },
  fungal: { wall: 'concrete', wc: [92, 104, 86], moss: true, fl: 'moss', fc: [74, 82, 68], cc: [60, 66, 56], fog: 0x040705, amb: 0x223026 },
  frost: { wall: 'tiles', wc: [170, 186, 198], fl: 'tiles', fc: [130, 146, 160], cc: [110, 120, 130], fog: 0x05070a, amb: 0x26303c },
  infernal: { wall: 'metal', wc: [122, 72, 50], fl: 'grate', fc: [96, 70, 56], cc: [70, 50, 42], fog: 0x0a0403, amb: 0x3a2018 },
  void: { wall: 'tiles', wc: [80, 66, 120], fl: 'slabs', fc: [56, 50, 84], cc: [40, 36, 60], fog: 0x050310, amb: 0x241e3a },
};
const WORDS = ['도망쳐', '뒤를 봐', '나가', '여기 있어', '불을 끄지 마', '살려줘', '아래로', '그것이 본다'];
export function biomeTextures(biome) {
  const P = PAL[biome];
  reseed(biome.length * 999 + 7);
  const W = { brick, concrete, tiles, metal }[P.wall];
  const w1 = W({ b: P.wc, moss: P.moss }), w2 = W({ b: P.wc.map(v => v * 0.9), moss: P.moss });
  const f = P.fl === 'slabs' ? slabs({ b: P.fc }) : P.fl === 'moss' ? moss({ b: P.fc }) : P.fl === 'grate' ? grate({ b: P.fc }) : tiles({ b: P.fc }, 64, 64, 16);
  return {
    pal: P,
    wall: [toTex(w1), toTex(w2)],
    wallBlood: toTex(bloodify(w1, 4)),
    graffiti: WORDS.map(t => toTex(graffiti(w2, t))),
    floor: toTex(f),
    floorBlood: toTex(bloodify(f, 3, 'rgba(90,6,6,0.8)')),
    ceil: toTex(ceiling({ b: P.cc })),
    pillar: toTex(W({ b: P.wc.map(v => v * 0.8), moss: P.moss })),
    moss: toTex(moss({ b: P.fc })),
    rubble: toTex(bloodify(slabs({ b: P.fc.map(v => v * 0.8) }), 1, 'rgba(0,0,0,0.5)')),
    carpet: toTex(carpet()),
    water: toTex(liquid([30, 50, 60], [50, 80, 90])),
    lava: toTex(liquid([230, 90, 20], [255, 190, 60])),
    rust: toTex(rust()),
  };
}
