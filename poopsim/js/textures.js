// 절차적(코드로 그리는) 텍스처 + 반사용 환경맵
import * as THREE from 'three';

export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function cvs(w, h = w) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }

export function toTex(c, rx = 1, ry = 1, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// 높이맵(흑백) → 노멀맵
export function heightToNormal(hc, strength = 3) {
  const w = hc.width, h = hc.height;
  const s = hc.getContext('2d').getImageData(0, 0, w, h).data;
  const [c, g] = cvs(w, h); const img = g.createImageData(w, h), d = img.data;
  const H = (x, y) => s[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (H(x + 1, y) - H(x - 1, y)) * strength, dy = (H(x, y + 1) - H(x, y - 1)) * strength;
    const l = Math.hypot(dx, dy, 1), i = (y * w + x) * 4;
    d[i] = (-dx / l * 0.5 + 0.5) * 255; d[i + 1] = (dy / l * 0.5 + 0.5) * 255; d[i + 2] = (1 / l * 0.5 + 0.5) * 255; d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0); return c;
}

function speckle(g, w, h, n, r, col, a, R) {
  for (let i = 0; i < n; i++) { g.fillStyle = col(R()); g.globalAlpha = a * R(); g.beginPath(); g.arc(R() * w, R() * h, r * (0.3 + R()), 0, 7); g.fill(); }
  g.globalAlpha = 1;
}

// 타일 (바닥/벽)
export function tiles({ size = 512, cols = 4, rows = 4, base = [205, 200, 192], vary = 10, grout = '#8d877e', gw = 5, marble = true, seed = 1, gloss = 40 }) {
  const R = rng(seed);
  const [c, g] = cvs(size), [hc, hg] = cvs(size), [rc, rg] = cvs(size);
  g.fillStyle = grout; g.fillRect(0, 0, size, size);
  hg.fillStyle = '#000'; hg.fillRect(0, 0, size, size);
  rg.fillStyle = '#e6e6e6'; rg.fillRect(0, 0, size, size);
  const tw = size / cols, th = size / rows;
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const off = (rows > cols * 1.5 && y % 2) ? tw / 2 : 0; // 벽돌식 어긋남
    for (const ox of off ? [-tw + off, off] : [0]) {
      const X = x * tw + ox + gw / 2, Y = y * th + gw / 2, W = tw - gw, Hh = th - gw;
      const v = (R() - 0.5) * vary;
      g.fillStyle = `rgb(${base[0] + v},${base[1] + v},${base[2] + v})`;
      g.fillRect(X, Y, W, Hh);
      if (marble) {
        g.save(); g.beginPath(); g.rect(X, Y, W, Hh); g.clip();
        for (let k = 0; k < 6; k++) {
          g.strokeStyle = `rgba(120,115,110,${0.05 + R() * 0.08})`; g.lineWidth = 0.6 + R() * 1.6;
          g.beginPath(); let px = X + R() * W, py = Y; g.moveTo(px, py);
          for (let s = 0; s < 8; s++) { px += (R() - 0.5) * W * 0.4; py += Hh / 8; g.lineTo(px, py); }
          g.stroke();
        }
        speckle(g, size, size, 0, 1, () => '#000', 0, R);
        g.restore();
      }
      // 높이: 가장자리 둥근 경사
      const grd = 6;
      for (let k = 0; k < grd; k++) { const c2 = Math.round(90 + (165 * k) / grd); hg.fillStyle = `rgb(${c2},${c2},${c2})`; hg.fillRect(X + k, Y + k, W - 2 * k, Hh - 2 * k); }
      rg.fillStyle = `rgb(${gloss + R() * 20},${gloss + R() * 20},${gloss + R() * 20})`; rg.fillRect(X, Y, W, Hh);
    }
  }
  speckle(g, size, size, 900, 1.2, R2 => (R2 > 0.5 ? '#fff' : '#555'), 0.12, R);
  return { map: toTex(c), normalMap: toTex(heightToNormal(hc, 4), 1, 1, false), roughnessMap: toTex(rc, 1, 1, false) };
}

// 나무 판자 (가로 결)
export function wood({ w = 512, h = 512, planks = 4, base = [176, 118, 66], seed = 3, gap = true }) {
  const R = rng(seed);
  const [c, g] = cvs(w, h), [hc, hg] = cvs(w, h);
  const ph = h / planks;
  hg.fillStyle = '#fff'; hg.fillRect(0, 0, w, h);
  for (let p = 0; p < planks; p++) {
    const v = (R() - 0.5) * 30, y0 = p * ph;
    g.fillStyle = `rgb(${base[0] + v},${base[1] + v * 0.8},${base[2] + v * 0.6})`; g.fillRect(0, y0, w, ph);
    for (let k = 0; k < 40; k++) {
      const yy = y0 + R() * ph, amp = 1 + R() * 4, fr = 0.005 + R() * 0.02, ph0 = R() * 9;
      g.strokeStyle = R() > 0.5 ? `rgba(90,50,20,${0.08 + R() * 0.18})` : `rgba(255,220,170,${0.05 + R() * 0.1})`;
      g.lineWidth = 0.5 + R() * 2; g.beginPath();
      for (let x = 0; x <= w; x += 8) { const yv = yy + Math.sin(x * fr + ph0) * amp; x ? g.lineTo(x, yv) : g.moveTo(x, yv); }
      g.stroke();
    }
    for (let k = 0; k < (R() * 2 | 0); k++) { // 옹이
      const kx = R() * w, ky = y0 + ph * (0.3 + R() * 0.4);
      for (let r = 14; r > 2; r -= 3) { g.strokeStyle = `rgba(80,40,15,${0.25})`; g.beginPath(); g.ellipse(kx, ky, r * 1.8, r * 0.7, 0, 0, 7); g.stroke(); }
    }
    if (gap) { g.fillStyle = 'rgba(40,20,8,.85)'; g.fillRect(0, y0, w, 3); hg.fillStyle = '#000'; hg.fillRect(0, y0, w, 4); }
    for (const nx of [18, w - 18]) { // 못
      g.fillStyle = '#4a3a2c'; g.beginPath(); g.arc(nx, y0 + ph / 2, 4, 0, 7); g.fill();
      g.fillStyle = 'rgba(255,255,255,.3)'; g.beginPath(); g.arc(nx - 1, y0 + ph / 2 - 1, 1.5, 0, 7); g.fill();
    }
  }
  return { map: toTex(c), normalMap: toTex(heightToNormal(hc, 2), 1, 1, false) };
}

// 나무 간판에 글씨
export function signTexture(text, { w = 1024, h = 280, color = '#ffe14a', font = '"Black Han Sans","Jua","Noto Sans KR",sans-serif' } = {}) {
  const { map } = wood({ w, h, planks: 2, base: [196, 136, 78], seed: 11 });
  const [c, g] = cvs(w, h);
  g.drawImage(map.image, 0, 0);
  const grd = g.createRadialGradient(w / 2, h / 2, 50, w / 2, h / 2, w * 0.6);
  grd.addColorStop(0, 'rgba(0,0,0,0)'); grd.addColorStop(1, 'rgba(40,20,5,.35)'); g.fillStyle = grd; g.fillRect(0, 0, w, h);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `900 ${h * 0.56}px ${font}`;
  g.lineJoin = 'round';
  g.fillStyle = 'rgba(40,20,5,.55)'; g.fillText(text, w / 2 + 8, h / 2 + 12);
  g.lineWidth = 18; g.strokeStyle = '#6b3d12'; g.strokeText(text, w / 2, h / 2 + 4);
  g.fillStyle = color; g.fillText(text, w / 2, h / 2 + 4);
  g.fillStyle = 'rgba(255,255,255,.35)'; g.font = `900 ${h * 0.56}px ${font}`;
  g.save(); g.beginPath(); g.rect(0, 0, w, h * 0.42); g.clip(); g.fillText(text, w / 2, h / 2 + 4); g.restore();
  return toTex(c);
}

// 가격표 입간판
export function priceBoardTexture(types) {
  const w = 512, h = 720; const [c, g] = cvs(w, h);
  g.fillStyle = '#f4ecd8'; g.fillRect(0, 0, w, h);
  const R = rng(5); speckle(g, w, h, 600, 2, () => '#b9a47c', 0.15, R);
  g.strokeStyle = '#8a5a2b'; g.lineWidth = 22; g.strokeRect(11, 11, w - 22, h - 22);
  g.fillStyle = '#ff8a1f'; g.beginPath(); g.arc(w / 2, 150, 105, 0, 7); g.fill();
  g.fillStyle = '#ffb35a'; g.beginPath(); g.arc(w / 2 - 25, 120, 40, 0, 7); g.fill();
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff';
  g.font = '900 64px "Black Han Sans","Noto Sans KR",sans-serif'; g.fillText('똥 가격', w / 2, 140);
  g.font = '700 26px "Noto Sans KR",sans-serif'; g.fillText('FRESH POOP', w / 2, 195);
  let y = 300;
  for (const t of types) {
    g.fillStyle = t.ui; g.strokeStyle = '#3b2a1a'; g.lineWidth = 3;
    g.beginPath(); g.arc(70, y, 22, 0, 7); g.fill(); g.stroke();
    g.textAlign = 'left'; g.fillStyle = '#3b2a1a'; g.font = '800 40px "Noto Sans KR",sans-serif'; g.fillText(t.name, 110, y + 2);
    g.textAlign = 'right'; g.fillStyle = '#c4361d'; g.font = '900 46px "Black Han Sans","Noto Sans KR",sans-serif'; g.fillText('×' + t.mult, w - 50, y + 2);
    g.strokeStyle = 'rgba(59,42,26,.25)'; g.lineWidth = 2; g.setLineDash([6, 8]); g.beginPath(); g.moveTo(50, y + 38); g.lineTo(w - 50, y + 38); g.stroke(); g.setLineDash([]);
    y += 82;
  }
  return toTex(c);
}

// 글씨 라벨 (표지판/스프라이트)
export function labelTexture(text, { w = 256, h = 96, bg = '#c62828', fg = '#fff', size = 48, radius = 14, border = null } = {}) {
  const [c, g] = cvs(w, h);
  g.fillStyle = bg; g.beginPath(); g.roundRect(4, 4, w - 8, h - 8, radius); g.fill();
  if (border) { g.strokeStyle = border; g.lineWidth = 6; g.stroke(); }
  g.fillStyle = fg; g.font = `900 ${size}px "Noto Sans KR",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, w / 2, h / 2 + 2);
  return toTex(c);
}

// 페인트 벽 (미세한 얼룩)
export function paint(base = '#cfd8d3', seed = 7) {
  const R = rng(seed); const [c, g] = cvs(256);
  g.fillStyle = base; g.fillRect(0, 0, 256, 256);
  speckle(g, 256, 256, 500, 6, r => (r > 0.5 ? '#fff' : '#000'), 0.03, R);
  const [hc, hg] = cvs(256); hg.fillStyle = '#808080'; hg.fillRect(0, 0, 256, 256);
  speckle(hg, 256, 256, 3000, 1.5, r => (r > 0.5 ? '#aaa' : '#555'), 0.6, R);
  return { map: toTex(c), normalMap: toTex(heightToNormal(hc, 1), 1, 1, false) };
}

// 인조잔디
export function grass() {
  const R = rng(9); const [c, g] = cvs(512), [hc, hg] = cvs(512);
  g.fillStyle = '#3f8f2a'; g.fillRect(0, 0, 512, 512); hg.fillStyle = '#000'; hg.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 14000; i++) {
    const x = R() * 512, y = R() * 512, l = 4 + R() * 9, a = (R() - 0.5) * 0.8;
    const v = R(); g.strokeStyle = `rgb(${50 + v * 60},${120 + v * 80},${30 + v * 30})`; g.lineWidth = 1.3;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.sin(a) * l, y - Math.cos(a) * l); g.stroke();
    hg.strokeStyle = `rgb(${v * 255},${v * 255},${v * 255})`; hg.beginPath(); hg.moveTo(x, y); hg.lineTo(x + Math.sin(a) * l, y - Math.cos(a) * l); hg.stroke();
  }
  return { map: toTex(c), normalMap: toTex(heightToNormal(hc, 3), 1, 1, false) };
}

// 창밖 풍경
export function outdoorView() {
  const w = 1024, h = 512; const [c, g] = cvs(w, h); const R = rng(21);
  const sky = g.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#3f8fe0'); sky.addColorStop(0.7, '#a8d4f5'); sky.addColorStop(1, '#d9eefc');
  g.fillStyle = sky; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(255,255,255,.9)';
  for (let i = 0; i < 7; i++) { const cx = R() * w, cy = 40 + R() * 150; for (let k = 0; k < 7; k++) { g.beginPath(); g.arc(cx + (R() - 0.5) * 140, cy + (R() - 0.5) * 30, 20 + R() * 30, 0, 7); g.fill(); } }
  g.fillStyle = '#7aa4c4'; g.fillRect(80, 230, 120, 200); g.fillRect(760, 250, 160, 200);
  for (let i = 0; i < 40; i++) { const x = R() * w, y = 330 + R() * 80; g.fillStyle = `rgb(${40 + R() * 40},${110 + R() * 60},${40 + R() * 30})`; g.beginPath(); g.arc(x, y, 40 + R() * 50, 0, 7); g.fill(); }
  g.fillStyle = '#6dbb3c'; g.fillRect(0, 420, w, 92);
  return toTex(c, 1, 1, true);
}

// 똥 표면 거칠기용 노이즈
export function blotchNoise(seed = 4) {
  const R = rng(seed); const [c, g] = cvs(256);
  g.fillStyle = '#808080'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1600; i++) { const v = R() * 255 | 0; g.fillStyle = `rgba(${v},${v},${v},.35)`; g.beginPath(); g.arc(R() * 256, R() * 256, 1 + R() * 6, 0, 7); g.fill(); }
  for (let i = 0; i < 90; i++) { g.strokeStyle = 'rgba(30,30,30,.5)'; g.lineWidth = 1 + R() * 2; g.beginPath(); const x = R() * 256, y = R() * 256; g.moveTo(x, y); g.lineTo(x + (R() - 0.5) * 30, y + (R() - 0.5) * 8); g.stroke(); }
  return toTex(c, 2, 2, false);
}

// 둥근 파티클 스프라이트
export function dotTexture(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)') {
  const [c, g] = cvs(64); const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, inner); grd.addColorStop(0.45, inner); grd.addColorStop(1, outer);
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64); return toTex(c);
}
export function starTexture() {
  const [c, g] = cvs(64); g.translate(32, 32); g.fillStyle = '#fff';
  g.beginPath(); for (let i = 0; i < 8; i++) { const r = i % 2 ? 6 : 30, a = (i / 8) * Math.PI * 2; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.fill();
  const grd = g.createRadialGradient(0, 0, 0, 0, 0, 14); grd.addColorStop(0, '#fff'); grd.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = grd; g.beginPath(); g.arc(0, 0, 14, 0, 7); g.fill();
  return toTex(c);
}
export function stinkTexture() {
  const [c, g] = cvs(64, 128); g.strokeStyle = 'rgba(140,200,60,.9)'; g.lineWidth = 6; g.lineCap = 'round';
  g.beginPath(); for (let y = 120; y > 8; y -= 4) g.lineTo(32 + Math.sin(y * 0.09) * 14, y); g.stroke();
  return toTex(c);
}

// 반사용 환경맵: 밝은 실내 조명 상자
export function makeEnvironment(renderer) {
  const s = new THREE.Scene();
  const room = new THREE.Mesh(new THREE.BoxGeometry(12, 6, 12), new THREE.MeshStandardMaterial({ color: 0x8a8f94, side: THREE.BackSide, roughness: 1 }));
  room.position.y = 2; s.add(room);
  const lm = c => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(6) });
  const add = (w, h, d, x, y, z, c = 0xfff4e6) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), lm(c)); m.position.set(x, y, z); s.add(m); };
  add(3, 0.1, 1.2, 0, 4.9, 0); add(3, 0.1, 1.2, 0, 4.9, -3.5); add(0.1, 2, 3, -5.9, 2.5, 0, 0xcfe6ff); add(2, 1.5, 0.1, 2, 2, 5.9, 0xffe0b8);
  s.add(new THREE.HemisphereLight(0xffffff, 0x444444, 2));
  const pm = new THREE.PMREMGenerator(renderer);
  const tex = pm.fromScene(s, 0.035).texture; pm.dispose();
  return tex;
}
