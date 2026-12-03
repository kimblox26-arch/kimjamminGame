'use strict';
// 빙글빙글 낚시왕 — 아케이드 스틱(게임패드)용 낚시 게임
// 버튼 꾹 → 떼기: 캐스팅 / 스틱 빙글빙글: 릴 감기
(() => {
const cv = document.getElementById('game');
const ctx = cv.getContext('2d');
const dbgEl = document.getElementById('dbg');
const FONT = '"Malgun Gothic","Apple SD Gothic Neo","Noto Sans KR",system-ui,sans-serif';

const MAXD = 50;        // 화면에 보이는 최대 거리 (m)
const MAXDEPTH = 14;    // 화면에 보이는 최대 수심 (m)
const LINE_MAX = 54;    // 이보다 멀어지면 줄이 다 풀림
const FISH_N = 11;
const STEP_LEN = 0.2;   // 스틱 1칸(45°) 회전당 감기는 길이 (m)

// ---------- 유틸 ----------
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const f = v => Math.round(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt);
  return `rgb(${f(r)},${f(g)},${f(b)})`;
}
function rrect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function txt(s, x, y, size, color = '#fff', align = 'left', stroke = true, weight = 800) {
  ctx.font = `${weight} ${Math.round(size)}px ${FONT}`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  if (stroke) { ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(2, size / 6); ctx.strokeStyle = 'rgba(0,25,45,.85)'; ctx.strokeText(s, x, y); }
  ctx.fillStyle = color; ctx.fillText(s, x, y);
}
let seed = 7;
const srand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// ---------- 물고기 종류 ----------
const SPECIES = [
  { id: 'pirami',   name: '피라미',     min: 8,  max: 16,  w: 30,  str: 0.12, minX: 2,  dmin: 0.05, dmax: 0.5, sense: 5,   caution: 0.10, pts: 10,   body: '#b9c8d6', belly: '#eef3f8', fin: '#e07b6a', pat: 'line' },
  { id: 'bluegill', name: '블루길',     min: 10, max: 24,  w: 22,  str: 0.22, minX: 3,  dmin: 0.2,  dmax: 0.7, sense: 5,   caution: 0.15, pts: 15,   body: '#5d7a6a', belly: '#f0b45a', fin: '#3d5a7a', pat: 'bars', tall: 1.5 },
  { id: 'crucian',  name: '붕어',       min: 15, max: 38,  w: 22,  str: 0.30, minX: 4,  dmin: 0.4,  dmax: 0.95, sense: 5.5, caution: 0.25, pts: 25,  body: '#b08a3e', belly: '#e8d49a', fin: '#8a6a2e', pat: 'scales', tall: 1.3 },
  { id: 'bass',     name: '배스',       min: 25, max: 60,  w: 14,  str: 0.50, minX: 7,  dmin: 0.2,  dmax: 0.8, sense: 7,   caution: 0.20, pts: 60,   body: '#5c7d3a', belly: '#dfe6c0', fin: '#4a6630', pat: 'blotch' },
  { id: 'trout',    name: '무지개송어', min: 25, max: 65,  w: 11,  str: 0.50, minX: 9,  dmin: 0.1,  dmax: 0.6, sense: 6,   caution: 0.35, pts: 70,   body: '#8fa3a8', belly: '#f3e7e0', fin: '#7a8c90', pat: 'rainbow' },
  { id: 'carp',     name: '잉어',       min: 40, max: 95,  w: 8,   str: 0.70, minX: 12, dmin: 0.5,  dmax: 1,   sense: 6,   caution: 0.45, pts: 120,  body: '#9a7b3a', belly: '#e3cc8a', fin: '#7a5a26', pat: 'scales', tall: 1.25, whisker: 1 },
  { id: 'catfish',  name: '메기',       min: 40, max: 110, w: 7,   str: 0.75, minX: 15, dmin: 0.8,  dmax: 1,   sense: 5,   caution: 0.30, pts: 140,  body: '#4a4a42', belly: '#a9a58f', fin: '#3a3a33', pat: 'mottle', whisker: 2, flat: 1 },
  { id: 'sturgeon', name: '철갑상어',   min: 80, max: 190, w: 2.5, str: 0.92, minX: 25, dmin: 0.85, dmax: 1,   sense: 6,   caution: 0.50, pts: 400,  body: '#6a7480', belly: '#c9ced4', fin: '#56606a', pat: 'plates', slim: 1 },
  { id: 'golden',   name: '황금 잉어',  min: 60, max: 120, w: 0.8, str: 1.00, minX: 30, dmin: 0.4,  dmax: 1,   sense: 7,   caution: 0.60, pts: 1500, body: '#f2c230', belly: '#fff0a0', fin: '#e8a010', pat: 'gold', tall: 1.25, whisker: 1, legend: true },
];
for (const s of SPECIES) { s.dark = shade(s.body, -0.35); s.top = shade(s.body, -0.2); }

// ---------- 화면 배치 ----------
let W = 0, H = 0, DPR = 1, waterY = 0, shoreX = 0, ppmX = 1, ppmY = 1, K = 1, dockY = 0;
const sx = x => shoreX + x * ppmX;
const sy = d => waterY + d * ppmY;
const wxOf = px => (px - shoreX) / ppmX;
const wyOf = py => (py - waterY) / ppmY;
const bottomAt = x => clamp(0.9 + x * 0.31 + Math.sin(x * 0.37) * 0.45 + Math.sin(x * 0.13 + 1) * 0.6, 0.3, MAXDEPTH - 0.35);

const scene = { weeds: [], rocks: [], hills1: [], hills2: [], rays: [], clouds: [] };
function buildScenery() {
  seed = 11;
  scene.weeds = []; scene.rocks = [];
  for (let x = -4; x < MAXD + 3; x += 0.8 + srand() * 1.6) {
    scene.weeds.push({ x, h: 0.6 + srand() * 1.8, c: srand(), ph: srand() * 6, n: 1 + Math.floor(srand() * 3) });
  }
  for (let i = 0; i < 9; i++) scene.rocks.push({ x: srand() * MAXD, r: 0.3 + srand() * 0.7, c: srand() });
  scene.hills1 = []; scene.hills2 = [];
  for (let i = 0; i <= 40; i++) {
    const x = i / 40;
    scene.hills1.push(0.5 + 0.35 * Math.sin(x * 7 + 1) + 0.15 * Math.sin(x * 19));
    scene.hills2.push(0.4 + 0.3 * Math.sin(x * 5 + 3) + 0.2 * Math.sin(x * 13 + 2));
  }
  scene.rays = [0.22, 0.38, 0.55, 0.7, 0.86].map(f => ({ f, w: 0.03 + srand() * 0.05, ph: srand() * 6 }));
  if (!scene.clouds.length) for (let i = 0; i < 5; i++) scene.clouds.push({ x: srand(), y: 0.05 + srand() * 0.18, s: 0.6 + srand() * 0.8, v: 0.004 + srand() * 0.006 });
}
function resize() {
  DPR = Math.min(2, window.devicePixelRatio || 1);
  W = innerWidth; H = innerHeight;
  cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
  cv.style.width = W + 'px'; cv.style.height = H + 'px';
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  waterY = Math.round(H * 0.36);
  shoreX = Math.max(120, Math.round(W * 0.17));
  ppmX = (W - shoreX - 24) / MAXD;
  ppmY = (H - waterY - 14) / MAXDEPTH;
  K = clamp(Math.min(W / 1280, H / 800) * 1.15, 0.6, 1.4);
  dockY = waterY - 16 * K;
  buildScenery();
}
addEventListener('resize', resize);
resize();

// ---------- 사운드 (WebAudio 합성) ----------
let AC = null, master = null, noiseBuf = null;
function initAudio() {
  if (AC) { if (AC.state === 'suspended') AC.resume(); return; }
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    master = AC.createGain(); master.gain.value = 0.55; master.connect(AC.destination);
    noiseBuf = AC.createBuffer(1, AC.sampleRate, AC.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // 잔잔한 물결 소리
    const src = AC.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    const f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 380;
    const g = AC.createGain(); g.gain.value = 0.05;
    const lfo = AC.createOscillator(); lfo.frequency.value = 0.15;
    const lg = AC.createGain(); lg.gain.value = 0.025;
    lfo.connect(lg).connect(g.gain); lfo.start();
    src.connect(f).connect(g).connect(master); src.start();
  } catch (e) { AC = null; }
}
function tone(freq, dur, type = 'sine', vol = 0.2, slide = null, delay = 0) {
  if (!AC) return;
  const t = AC.currentTime + delay;
  const o = AC.createOscillator(), g = AC.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master); o.start(t); o.stop(t + dur + 0.05);
}
function noise(dur, vol, type, f0, f1 = null, delay = 0) {
  if (!AC) return;
  const t = AC.currentTime + delay;
  const s = AC.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
  const f = AC.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(f0, t);
  if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = AC.createGain();
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(master); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
}
let lastClick = 0;
const sfx = {
  click() { if (!AC || AC.currentTime - lastClick < 0.03) return; lastClick = AC.currentTime; tone(1700 + Math.random() * 400, 0.025, 'square', 0.035); },
  whoosh() { noise(0.45, 0.22, 'bandpass', 500, 2600); },
  splash(big) { noise(big ? 0.7 : 0.4, big ? 0.4 : 0.28, 'lowpass', 2600, 300); tone(220, 0.15, 'sine', 0.08, 90); },
  nibble() { tone(540, 0.07, 'sine', 0.13, 380); },
  bite() { tone(880, 0.1, 'square', 0.1); tone(1320, 0.16, 'square', 0.1, null, 0.09); },
  run() { tone(95, 0.3, 'sawtooth', 0.13, 55); },
  snap() { noise(0.25, 0.5, 'highpass', 3000, 800); tone(1500, 0.3, 'triangle', 0.14, 200); },
  fail() { tone(330, 0.22, 'triangle', 0.12, 220); tone(247, 0.35, 'triangle', 0.12, 160, 0.18); },
  catch(legend) {
    const ns = legend ? [523, 659, 784, 1047, 1319, 1568] : [523, 659, 784, 1047];
    ns.forEach((f, i) => tone(f, 0.25, 'triangle', 0.15, null, i * 0.09));
    if (legend) ns.forEach((f, i) => tone(f * 1.5, 0.3, 'sine', 0.06, null, 0.6 + i * 0.07));
  },
  ui() { tone(660, 0.06, 'sine', 0.1); },
};

// ---------- 입력 ----------
// 스틱(8방향)이 한 방향으로 계속 돌면 '릴 감기 칸(step)'이 쌓인다. 45° = 1칸, 한 바퀴 = 8칸.
const inp = {
  dir: -1, lastDir: -1, sign: 0, steps: 0, rate: 0,
  act: false, actPressed: false, actReleased: false, startPressed: false, selectPressed: false,
  pads: [], padName: '',
};
const keys = new Set();
let prevAct = false, prevStart = false, prevSelect = false;
let wheelAcc = 0, mouseDown = false, gestAcc = 0, gestLast = null, gestHead = null;

addEventListener('keydown', e => {
  initAudio();
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
  keys.add(e.code);
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => { keys.clear(); mouseDown = false; });
addEventListener('wheel', e => { e.preventDefault(); if (e.deltaY !== 0) wheelAcc += clamp(Math.abs(e.deltaY) / 50, 1, 4); }, { passive: false });
function gestStart(x, y) { initAudio(); mouseDown = true; gestLast = { x, y }; gestHead = null; gestAcc = 0; }
function gestMove(x, y) {
  // 화면에 원을 그리면 릴 감기 (마우스 드래그 / 터치)
  if (!mouseDown || !gestLast) return;
  const dx = x - gestLast.x, dy = y - gestLast.y;
  if (dx * dx + dy * dy < 64) return;
  const h = Math.atan2(dy, dx);
  if (gestHead !== null) {
    let d = h - gestHead; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
    gestAcc += d;
    while (Math.abs(gestAcc) >= Math.PI / 4) { wheelAcc += 1; gestAcc -= Math.sign(gestAcc) * Math.PI / 4; }
  }
  gestHead = h; gestLast = { x, y };
}
cv.addEventListener('mousedown', e => { if (e.button === 0) gestStart(e.clientX, e.clientY); });
addEventListener('mousemove', e => gestMove(e.clientX, e.clientY));
addEventListener('mouseup', () => { mouseDown = false; });
cv.addEventListener('touchstart', e => { e.preventDefault(); const t = e.touches[0]; gestStart(t.clientX, t.clientY); }, { passive: false });
cv.addEventListener('touchmove', e => { e.preventDefault(); const t = e.touches[0]; gestMove(t.clientX, t.clientY); }, { passive: false });
cv.addEventListener('touchend', e => { if (!e.touches.length) mouseDown = false; });

addEventListener('gamepadconnected', e => {
  addMsg('컨트롤러 연결됨!', W / 2, H * 0.2, 30, '#aef');
  sfx.ui();
});
addEventListener('gamepaddisconnected', () => addMsg('컨트롤러 연결 끊김', W / 2, H * 0.2, 26, '#fbb'));

function xyToDir(x, y, th = 0.5) {
  if (Math.hypot(x, y) < th) return -1;
  const a = Math.atan2(x, -y);              // 위 = 0, 시계 방향 +
  return ((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8; // 0=↑ 1=↗ 2=→ 3=↘ 4=↓ 5=↙ 6=← 7=↖
}
function padDir(p) {
  const b = i => p.buttons[i] && p.buttons[i].pressed;
  // 1) 십자키 버튼 (XInput / standard 매핑: 12↑ 13↓ 14← 15→)
  if (p.buttons.length > 15) {
    const x = (b(15) ? 1 : 0) - (b(14) ? 1 : 0), y = (b(13) ? 1 : 0) - (b(12) ? 1 : 0);
    if (x || y) return xyToDir(x, y);
  }
  // 2) 왼쪽 아날로그 축
  let d = xyToDir(p.axes[0] || 0, p.axes[1] || 0);
  if (d >= 0) return d;
  // 3) 오른쪽 아날로그 축 (standard 매핑일 때만)
  if (p.mapping === 'standard' && p.axes.length >= 4) { d = xyToDir(p.axes[2], p.axes[3]); if (d >= 0) return d; }
  // 4) DirectInput 햇(hat) 스위치 (보통 axes[9]: -1=↑ … 1=↖, 쉬면 1.28)
  if (p.mapping !== 'standard' && p.axes.length >= 10) {
    const v = p.axes[9];
    if (v >= -1.05 && v <= 1.05) return clamp(Math.round((v + 1) / (2 / 7)), 0, 7);
  }
  return -1;
}
function pollInput(dt) {
  let dir = -1, act = false, start = false, select = false;
  inp.pads = [];
  const gps = navigator.getGamepads ? navigator.getGamepads() : [];
  for (const p of gps) {
    if (!p || !p.connected) continue;
    inp.pads.push(p);
    if (dir < 0) dir = padDir(p);
    p.buttons.forEach((bt, i) => {
      if (!bt.pressed) return;
      if (i === 9) start = true;
      else if (i === 8) select = true;
      else if (i < 12 || i > 16) act = true; // 십자키(12~15)·홈(16) 빼고 전부 '액션 버튼'
    });
  }
  inp.padName = inp.pads.length ? inp.pads[0].id : '';
  if (dir < 0) {
    const kx = (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0) - (keys.has('ArrowLeft') || keys.has('KeyA') ? 1 : 0);
    const ky = (keys.has('ArrowDown') || keys.has('KeyS') ? 1 : 0) - (keys.has('ArrowUp') || keys.has('KeyW') ? 1 : 0);
    if (kx || ky) dir = xyToDir(kx, ky);
  }
  if (keys.has('Space') || keys.has('Enter') || keys.has('KeyZ') || keys.has('KeyJ') || mouseDown) act = true;
  if (keys.has('Escape') || keys.has('KeyP')) start = true;
  if (keys.has('Backquote') || keys.has('F2')) select = true;

  // 회전 감지
  let steps = 0;
  if (dir !== inp.dir) {
    if (dir >= 0 && inp.lastDir >= 0) {
      let d = ((dir - inp.lastDir) % 8 + 8) % 8; if (d > 4) d -= 8; // -3..4
      if (d !== 0 && Math.abs(d) <= 2) {
        const sg = Math.sign(d);
        if (sg === inp.sign) steps += Math.abs(d); // 같은 방향으로 계속 돌릴 때만 감김 (좌우 흔들기 방지)
        else inp.sign = sg;
      } else if (Math.abs(d) >= 3) inp.sign = 0;
    }
    if (dir >= 0) inp.lastDir = dir;
    inp.dir = dir;
  }
  steps += wheelAcc; wheelAcc = 0;
  inp.steps = steps;
  const TAU = 0.35;
  inp.rate = inp.rate * Math.exp(-dt / TAU) + steps / TAU; // 초당 칸 수 (8칸 = 1바퀴)
  if (steps > 0) { G.reelAngle += steps * Math.PI / 4; if (G.state !== 'title') sfx.click(); }

  inp.act = act;
  inp.actPressed = act && !prevAct; inp.actReleased = !act && prevAct;
  inp.startPressed = start && !prevStart; inp.selectPressed = select && !prevSelect;
  prevAct = act; prevStart = start; prevSelect = select;
  if (inp.actPressed || inp.startPressed) initAudio();
}
let lastRumble = 0;
function rumble(strong, weak, ms) {
  const now = performance.now();
  if (now - lastRumble < 90) return;
  lastRumble = now;
  for (const p of inp.pads) {
    const va = p.vibrationActuator;
    if (va && va.playEffect) va.playEffect('dual-rumble', { startDelay: 0, duration: ms, strongMagnitude: clamp(strong, 0, 1), weakMagnitude: clamp(weak, 0, 1) }).catch(() => {});
  }
}

// ---------- 기록 ----------
const SAVE_KEY = 'kjm-fishing-best-v1';
function loadBest() { try { return JSON.parse(localStorage.getItem(SAVE_KEY)) || {}; } catch (e) { return {}; } }
function saveBest() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(G.best)); } catch (e) { /* 저장 불가 */ } }

// ---------- 게임 상태 ----------
const G = {
  state: 'title', t: 0, score: 0, catches: 0, best: loadBest(), paused: false, debug: false,
  power: 0, chargeT: 0, rodA: -1.05, tip: { x: 0, y: 0 }, reelAngle: 0,
  lure: { x: 0, y: 0, x0: 0, y0: 0, x1: 0, peak: 0, flyT: 0, flyDur: 1, moveT: 0, twitch: 0 },
  fish: [], interested: null, waitT: 0, fight: null, card: null, lostT: 0, lostMsg: '',
  msgs: [], parts: [], ripples: [], bubbles: [],
};

function pickSpecies(maxX) {
  const list = SPECIES.filter(s => s.minX <= maxX);
  let tot = list.reduce((a, s) => a + s.w, 0), r = Math.random() * tot;
  for (const s of list) { r -= s.w; if (r <= 0) return s; }
  return list[0];
}
function makeFish(sp, x) {
  const sizeN = Math.pow(Math.random(), 1.8);
  const f = {
    sp, sizeN, cm: Math.round(lerp(sp.min, sp.max, sizeN)), x, y: 1, dir: Math.random() < 0.5 ? -1 : 1,
    base: rand(0.5, 1.1) * (sp.legend ? 1.4 : 1), speed: 0.8, tt: 0, ty: 1, wig: Math.random() * 6,
    state: 'swim', cool: 0, alpha: 0, side: 1, minX: Math.max(1.5, sp.minX * 0.7),
  };
  f.ty = f.y = depthTarget(f);
  return f;
}
function depthTarget(f) {
  const b = bottomAt(f.x);
  return clamp(b * rand(f.sp.dmin, f.sp.dmax), 0.4, b - 0.3);
}
function spawnFish() {
  const sp = pickSpecies(MAXD);
  G.fish.push(makeFish(sp, rand(sp.minX, MAXD)));
}
for (let i = 0; i < FISH_N; i++) spawnFish();

function addMsg(text, x, y, size, color = '#fff', life = 1.4, vy = -30) { G.msgs.push({ text, x, y, size: size * K, color, t: 0, life, vy }); }
function splash(x, y, n, power = 1) {
  for (let i = 0; i < n; i++) G.parts.push({ x: x + rand(-6, 6), y, vx: rand(-90, 90) * power * K, vy: rand(-260, -90) * power * K, r: rand(1.5, 3.5) * K, life: rand(0.5, 0.9), t: 0, c: 'rgba(225,245,255,.9)' });
  G.ripples.push({ x, t: 0, max: 50 * power * K });
}
function sparkle(x, y, n) {
  for (let i = 0; i < n; i++) G.parts.push({ x, y, vx: rand(-120, 120) * K, vy: rand(-160, 40) * K, r: rand(1.5, 3) * K, life: rand(0.6, 1.2), t: 0, c: '#ffe680', grav: 0.2 });
}

function rodTip() {
  const k = K, hx = shoreX - 24 * k, hy = dockY - 34 * k;
  const L = 100 * k, bend = G.fight ? G.fight.tension * 0.75 : (G.lure.twitch > 0 ? 0.15 : 0);
  const a = G.rodA;
  return { bx: hx, by: hy, cx: hx + Math.cos(a) * L * 0.55, cy: hy + Math.sin(a) * L * 0.55, x: hx + Math.cos(a + bend) * L, y: hy + Math.sin(a + bend) * L };
}

// ---------- 상태 전환 ----------
function toIdle() {
  G.state = 'idle'; G.fight = null; G.card = null;
  if (G.interested) { G.interested.state = 'swim'; G.interested.cool = 3; G.interested = null; }
}
function cast() {
  const L = G.lure, tip = G.tip;
  L.x0 = wxOf(tip.x); L.y0 = wyOf(tip.y);
  L.x1 = 4 + G.power * (MAXD - 8);
  L.peak = 2 + G.power * 5;
  L.flyDur = 0.55 + G.power * 0.7;
  L.flyT = 0; L.x = L.x0; L.y = L.y0;
  G.state = 'flying';
  sfx.whoosh();
}
function setInterest(f) {
  f.state = 'interest'; f.side = f.x >= G.lure.x ? 1 : -1;
  G.interested = f; G.waitT = 0;
}
function forceInterest() {
  const L = G.lure;
  let best = null, bd = 1e9;
  for (const f of G.fish) {
    if (f.state !== 'swim' || f.cool > 0) continue;
    const d = Math.hypot(f.x - L.x, f.y - L.y);
    if (d < 16 && d < bd) { bd = d; best = f; }
  }
  if (!best) {
    const sp = pickSpecies(L.x + 2);
    best = makeFish(sp, clamp(L.x + (Math.random() < 0.5 ? -7 : 7), sp.minX, MAXD));
    G.fish.push(best);
  }
  setInterest(best);
}
function spook(f, text) {
  f.state = 'flee'; f.fleeT = 2.5; f.cool = 8; f.dir = f.x >= G.lure.x ? 1 : -1;
  G.interested = null; G.waitT = 0;
  addMsg(text, W / 2, H * 0.28, 30, '#ffd0a0', 1.8);
  sfx.fail();
}
function hook(f) {
  f.state = 'hooked'; G.interested = null;
  G.fight = { f, stamina: 1, phase: 'rest', phT: 1.0, tension: 0.35, brk: 0, ty: G.lure.y, rumT: 0 };
  G.state = 'fight';
  addMsg('걸렸다!', W / 2, H * 0.26, 54, '#ffe14d', 1.4, -20);
  addMsg('스틱을 빙글빙글 돌려 감아라!', W / 2, H * 0.26 + 50 * K, 26, '#fff', 1.8, -20);
  sfx.splash(true); sfx.bite();
  if (G.lure.y < 2) splash(sx(G.lure.x), waterY, 14, 1.2);
  rumble(1, 1, 300);
}
function snapLine(text) {
  const f = G.fight.f;
  f.state = 'flee'; f.fleeT = 3; f.cool = 10; f.dir = 1;
  G.fight = null; G.state = 'lost'; G.lostT = 0; G.lostMsg = text;
  sfx.snap(); sfx.fail();
  rumble(1, 0.4, 400);
}
function catchFish() {
  const F = G.fight, f = F.f, sp = f.sp;
  const kg = 0.000012 * Math.pow(f.cm, 3) * (sp.tall ? 1.25 : 1) * (sp.slim ? 0.75 : 1);
  const pts = Math.round(sp.pts * (0.7 + 0.6 * f.sizeN));
  const prev = G.best[sp.id];
  const isNew = !prev || f.cm > prev;
  if (isNew) { G.best[sp.id] = f.cm; saveBest(); }
  G.score += pts; G.catches++;
  G.card = { f, kg, pts, isNew, first: !prev, t: 0 };
  G.fish.splice(G.fish.indexOf(f), 1);
  G.fight = null; G.state = 'caught';
  splash(sx(0.3), waterY, 18, 1.3); sfx.splash(true); sfx.catch(sp.legend);
  if (sp.legend) sparkle(W / 2, H / 2, 60);
  rumble(0.6, 0.8, 350);
}

// ---------- 업데이트 ----------
function update(dt) {
  pollInput(dt);
  G.t += dt;
  if (inp.selectPressed) { G.debug = !G.debug; dbgEl.style.display = G.debug ? 'block' : 'none'; }
  if (G.debug) updateDebug();
  if (G.state === 'title') {
    updateWorld(dt);
    if (inp.actPressed || inp.startPressed) { sfx.ui(); toIdle(); }
    return;
  }
  if (inp.startPressed) { G.paused = !G.paused; sfx.ui(); }
  if (G.paused) return;
  updateWorld(dt);

  const L = G.lure;
  L.twitch = Math.max(0, L.twitch - dt * 4);
  let rodTarget = -1.05;
  switch (G.state) {
    case 'idle':
      if (inp.actPressed) { G.state = 'charging'; G.chargeT = 0; G.power = 0; }
      break;
    case 'charging':
      G.chargeT += dt;
      G.power = 0.5 - 0.5 * Math.cos(G.chargeT * Math.PI / 0.9); // 0→1→0 왕복
      rodTarget = -1.05 - G.power * 0.95;
      if (!inp.act) cast();
      break;
    case 'flying': {
      rodTarget = -0.5;
      L.flyT += dt;
      const u = Math.min(1, L.flyT / L.flyDur);
      L.x = lerp(L.x0, L.x1, u);
      L.y = lerp(L.y0, 0, u) - 4 * L.peak * u * (1 - u);
      if (u >= 1) {
        L.y = 0.05; G.state = 'waiting'; G.waitT = 0; L.moveT = 1;
        splash(sx(L.x), waterY, 10, 0.8); sfx.splash(false);
      }
      break;
    }
    case 'waiting':
      rodTarget = -0.75;
      updateWaiting(dt);
      break;
    case 'fight':
      rodTarget = -0.95;
      updateFight(dt);
      break;
    case 'caught':
      rodTarget = -1.25;
      G.card.t += dt;
      if (G.card.t > 0.6 && inp.actPressed) { sfx.ui(); toIdle(); }
      break;
    case 'lost':
      rodTarget = -0.8;
      G.lostT += dt;
      if (G.lostT > 2.4 || (G.lostT > 0.6 && inp.actPressed)) toIdle();
      break;
  }
  G.rodA += (rodTarget - G.rodA) * Math.min(1, dt * (G.state === 'flying' ? 18 : 8));
  G.tip = rodTip();
}

function updateWaiting(dt) {
  const L = G.lure;
  const bot = bottomAt(L.x) - 0.3;
  if (L.y < bot) L.y = Math.min(bot, L.y + 1.4 * dt);
  if (L.y > bot) L.y = bot;
  if (inp.steps > 0) {
    L.x -= inp.steps * STEP_LEN;
    L.y = Math.max(0.3, L.y - inp.steps * 0.07);
    L.moveT = 0.7;
    if (Math.random() < 0.3) G.bubbles.push({ x: sx(L.x), y: sy(L.y), r: rand(1.5, 3) * K, vy: rand(30, 60) * K });
  }
  L.moveT = Math.max(0, L.moveT - dt);
  if (L.x <= 0.6) { addMsg('루어를 다 감았어요', W / 2, H * 0.3, 24, '#cfe'); toIdle(); return; }
  G.waitT += dt;

  const f = G.interested;
  if (!f) {
    const moving = L.moveT > 0;
    for (const c of G.fish) {
      if (c.state !== 'swim' || c.cool > 0) continue;
      const d = Math.hypot(c.x - L.x, (c.y - L.y) * 1.6);
      if (d < c.sp.sense * (moving ? 1.4 : 1) && Math.random() < dt * 0.45 * (1 - c.sp.caution * 0.6) * (moving ? 1.6 : 1)) { setInterest(c); break; }
    }
    if (!G.interested && G.waitT > 7) forceInterest();
    return;
  }
  const hx = L.x + 0.45 * f.side, hy = L.y;
  if (f.state === 'interest') {
    const dx = hx - f.x, dy = hy - f.y, d = Math.hypot(dx, dy);
    if (d > 0.01) { const m = Math.min(d, 1.4 * dt); f.x += dx / d * m; f.y += dy / d * m; }
    f.dir = L.x >= f.x ? 1 : -1;
    if (d < 0.25) { f.state = 'nibble'; f.nibbles = 1 + Math.floor(Math.random() * (1 + f.sp.caution * 4)); f.nt = rand(0.4, 1.1); }
    else if (Math.hypot(f.x - L.x, f.y - L.y) > f.sp.sense * 2.2) { f.state = 'swim'; f.cool = 3; G.interested = null; }
    return;
  }
  // 입질 중: 루어 옆에 붙어 있음
  f.x += (hx + Math.sin(G.t * 9) * 0.06 - f.x) * Math.min(1, dt * 6);
  f.y += (hy - f.y) * Math.min(1, dt * 6);
  f.dir = -f.side;
  if (f.state === 'nibble') {
    if (inp.actPressed) { spook(f, '너무 빨랐어요! 물고기가 놀랐다'); return; }
    f.nt -= dt;
    if (f.nt <= 0) {
      if (f.nibbles > 0) {
        f.nibbles--; f.nt = rand(0.55, 1.4);
        L.twitch = 1; sfx.nibble(); rumble(0, 0.35, 80);
        addMsg('톡', sx(L.x) + 14 * K, sy(L.y) - 18 * K, 18, '#fff', 0.6, -40);
      } else {
        f.state = 'bite'; f.bt = Math.max(0.6, 1.05 - f.sp.caution * 0.5);
        L.twitch = 2; L.y = Math.min(bottomAt(L.x) - 0.3, L.y + 0.25);
        sfx.bite(); rumble(0.8, 0.7, 250);
        addMsg('!', sx(L.x), sy(L.y) - 40 * K, 64, '#ff4d4d', 0.9, -20);
      }
    }
  } else if (f.state === 'bite') {
    if (inp.actPressed || inp.steps > 0) hook(f);
    else if ((f.bt -= dt) <= 0) spook(f, '미끼만 먹고 도망갔다…');
  }
}

function updateFight(dt) {
  const F = G.fight, f = F.f, sp = f.sp, L = G.lure;
  const sizeK = 0.8 + 0.45 * f.sizeN;
  const s = Math.min(1.15, sp.str * sizeK) * (0.3 + 0.7 * F.stamina);
  F.phT -= dt;
  if (F.phT <= 0) {
    if (F.phase === 'run') { F.phase = 'rest'; F.phT = rand(1.0, 2.8); F.ty = bottomAt(L.x) * 0.45; }
    else if (F.phase === 'rest') {
      if (F.stamina > 0.12 && Math.random() < 0.5 + 0.4 * sp.str) {
        F.phase = 'warn'; F.phT = 0.5; sfx.run(); rumble(0.6 * sp.str, 0.3, 200);
        addMsg('물고기가 저항한다! 잠깐 멈춰!', W / 2, H * 0.3, 28, '#ff8a6a', 1.4, -15);
      } else F.phT = rand(0.8, 2.0);
    } else if (F.phase === 'warn') {
      F.phase = 'run'; F.phT = rand(0.8, 2.4) * (0.5 + F.stamina);
      F.ty = bottomAt(L.x) * rand(0.6, 0.95);
    }
  }
  const running = F.phase === 'run';
  const r = inp.rate;
  const pull = running ? s * 3.0 : F.phase === 'warn' ? s * 0.8 : s * 0.45;
  const reel = inp.steps * STEP_LEN * (running ? 0.45 : 1);
  L.x += pull * dt - reel;
  if (L.x < 4) F.ty = 0.4;
  L.y += (F.ty - L.y) * Math.min(1, dt * 0.9);
  L.y = clamp(L.y, 0.25, bottomAt(L.x) - 0.2);
  f.x = L.x; f.y = L.y;
  f.dir = F.stamina < 0.15 && !running ? -1 : 1;
  f.wig += dt * (running ? 22 : 9);

  let T = running ? 0.32 + 0.55 * s : F.phase === 'warn' ? 0.2 + 0.3 * s : 0.08 + 0.18 * s;
  T += r * (running ? 0.012 + 0.026 * s : 0.008 + 0.014 * s);
  F.tension += (T - F.tension) * Math.min(1, dt * (T > F.tension ? 3.2 : 2.2));
  F.tension = Math.max(0, F.tension);
  F.stamina = Math.max(0, F.stamina - dt * (0.025 + 0.11 * Math.min(1, F.tension)) / (0.45 + sp.str * sizeK * 0.9));

  F.rumT -= dt;
  if (F.rumT <= 0 && (running || F.tension > 0.75)) { F.rumT = 0.15; rumble(running ? 0.55 * s : 0, clamp(F.tension * 0.6, 0, 1), 140); }
  if (running && L.y < 1.3 && Math.random() < dt * 6) splash(sx(L.x), waterY, 5, 0.7);
  if (Math.random() < dt * 3) G.bubbles.push({ x: sx(L.x), y: sy(L.y), r: rand(1.5, 3.5) * K, vy: rand(30, 70) * K });

  if (F.tension >= 1) F.brk += dt; else F.brk = Math.max(0, F.brk - dt * 2);
  if (F.brk > 0.3) { snapLine('줄이 끊어졌다!'); return; }
  if (L.x > LINE_MAX) { snapLine('줄이 다 풀려버렸다!'); return; }
  if (L.x <= 0.5) catchFish();
}

function updateWorld(dt) {
  for (let i = G.fish.length - 1; i >= 0; i--) {
    const f = G.fish[i];
    f.alpha = Math.min(1, f.alpha + dt * 0.7);
    f.cool = Math.max(0, f.cool - dt);
    if (f.state === 'swim') {
      f.wig += dt * 6 * f.speed;
      f.tt -= dt;
      if (f.tt <= 0) { f.tt = rand(2, 6); f.ty = depthTarget(f); if (Math.random() < 0.3) f.dir *= -1; f.speed = f.base * rand(0.5, 1.3); }
      f.x += f.dir * f.speed * dt;
      if (f.x < f.minX) { f.x = f.minX; f.dir = 1; }
      if (f.x > MAXD + 1) { f.x = MAXD + 1; f.dir = -1; }
      f.y += (f.ty - f.y) * Math.min(1, dt * 0.6);
      f.y = clamp(f.y, 0.35, bottomAt(f.x) - 0.25);
    } else if (f.state === 'flee') {
      f.wig += dt * 20;
      f.x += f.dir * f.base * 3.5 * dt;
      f.y = clamp(f.y + dt * 0.5, 0.35, bottomAt(f.x) - 0.25);
      if ((f.fleeT -= dt) <= 0) { f.state = 'swim'; f.tt = 0; }
      if (f.x > MAXD + 6 || f.x < -1) G.fish.splice(i, 1);
    } else if (f.state === 'interest' || f.state === 'nibble' || f.state === 'bite') {
      f.wig += dt * 8;
      if (G.state !== 'waiting' && G.interested === f) { f.state = 'swim'; G.interested = null; }
    }
  }
  if (G.fish.length < FISH_N && Math.random() < dt * 0.5) spawnFish();

  for (let i = G.parts.length - 1; i >= 0; i--) {
    const p = G.parts[i];
    p.t += dt; p.vy += 900 * K * (p.grav ?? 1) * dt; p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.t > p.life || (p.grav === undefined && p.y > waterY + 4 && p.vy > 0)) G.parts.splice(i, 1);
  }
  for (let i = G.ripples.length - 1; i >= 0; i--) if ((G.ripples[i].t += dt) > 1.2) G.ripples.splice(i, 1);
  if (Math.random() < dt * 2.5) {
    const w = scene.weeds[Math.floor(Math.random() * scene.weeds.length)];
    G.bubbles.push({ x: sx(w.x), y: sy(bottomAt(w.x)) - 4, r: rand(1, 2.5) * K, vy: rand(20, 45) * K });
  }
  for (let i = G.bubbles.length - 1; i >= 0; i--) {
    const b = G.bubbles[i];
    b.y -= b.vy * dt; b.x += Math.sin(G.t * 3 + b.r * 7) * 0.3;
    if (b.y < waterY + 2) G.bubbles.splice(i, 1);
  }
  for (let i = G.msgs.length - 1; i >= 0; i--) {
    const m = G.msgs[i];
    m.t += dt; m.y += m.vy * dt;
    if (m.t > m.life) G.msgs.splice(i, 1);
  }
  for (const c of scene.clouds) { c.x += c.v * dt; if (c.x > 1.2) c.x = -0.25; }
}

// ---------- 그리기 ----------
function drawFish(x, y, len, sp, dir, wig, alpha = 1) {
  ctx.save();
  ctx.translate(x, y); ctx.scale(dir, 1);
  ctx.globalAlpha *= alpha;
  const h = len * 0.34 * (sp.tall || 1) * (sp.flat ? 0.8 : 1) * (sp.slim ? 0.68 : 1);
  const tw = Math.sin(wig) * len * 0.09;
  ctx.fillStyle = sp.fin;
  // 꼬리
  ctx.beginPath();
  ctx.moveTo(-len * 0.4, 0);
  ctx.lineTo(-len * 0.66, -h * (sp.slim ? 0.75 : 0.55) + tw);
  ctx.lineTo(-len * 0.58, tw * 0.5);
  ctx.lineTo(-len * 0.66, h * 0.55 + tw);
  ctx.closePath(); ctx.fill();
  // 등지느러미
  ctx.beginPath();
  ctx.moveTo(-len * 0.18, -h * 0.4);
  ctx.quadraticCurveTo(-len * 0.02, -h * 0.9, len * 0.12, -h * 0.42);
  ctx.fill();
  // 몸통
  const g = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
  g.addColorStop(0, sp.top); g.addColorStop(0.45, sp.body); g.addColorStop(1, sp.belly);
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.ellipse(0, 0, len * 0.48, h / 2, 0, 0, Math.PI * 2); ctx.fill();
  // 무늬
  ctx.save(); ctx.clip();
  ctx.fillStyle = sp.dark; ctx.strokeStyle = sp.dark;
  switch (sp.pat) {
    case 'line': ctx.globalAlpha *= 0.5; ctx.fillRect(-len * 0.45, -h * 0.06, len * 0.9, h * 0.1); break;
    case 'bars': ctx.globalAlpha *= 0.35; for (let i = -3; i <= 2; i++) ctx.fillRect(i * len * 0.12, -h, len * 0.05, h * 2); break;
    case 'scales':
      ctx.globalAlpha *= 0.25; ctx.lineWidth = Math.max(0.6, len * 0.012);
      for (let i = -4; i <= 3; i++) for (let j = -1; j <= 1; j++) { ctx.beginPath(); ctx.arc(i * len * 0.09 + (j & 1) * len * 0.045, j * h * 0.26, len * 0.05, -1.2, 1.2); ctx.stroke(); }
      break;
    case 'blotch': ctx.globalAlpha *= 0.55; for (let i = -4; i <= 3; i++) { ctx.beginPath(); ctx.ellipse(i * len * 0.1, Math.sin(i * 2.1) * h * 0.06, len * 0.06, h * 0.12, 0, 0, 7); ctx.fill(); } break;
    case 'rainbow':
      ctx.globalAlpha *= 0.7; ctx.fillStyle = '#e46a8c'; ctx.fillRect(-len * 0.45, -h * 0.08, len * 0.9, h * 0.18);
      ctx.fillStyle = sp.dark; for (let i = 0; i < 14; i++) { ctx.beginPath(); ctx.arc(((i * 37) % 80 - 40) / 100 * len, -h * 0.2 - (i % 3) * h * 0.08, len * 0.012 + 0.5, 0, 7); ctx.fill(); }
      break;
    case 'mottle': ctx.globalAlpha *= 0.4; for (let i = 0; i < 10; i++) { ctx.beginPath(); ctx.ellipse(((i * 29) % 90 - 45) / 100 * len, ((i * 17) % 40 - 25) / 100 * h, len * 0.05, h * 0.1, i, 0, 7); ctx.fill(); } break;
    case 'plates': ctx.fillStyle = '#dfe4ea'; ctx.globalAlpha *= 0.8; for (let i = -4; i <= 3; i++) { ctx.beginPath(); const px = i * len * 0.1; ctx.moveTo(px, -h * 0.5); ctx.lineTo(px + len * 0.03, -h * 0.32); ctx.lineTo(px - len * 0.03, -h * 0.32); ctx.fill(); } break;
    case 'gold':
      ctx.globalAlpha *= 0.6; ctx.fillStyle = '#fffbe0';
      ctx.beginPath(); ctx.ellipse(-len * 0.05, -h * 0.18, len * 0.3, h * 0.08, -0.1, 0, 7); ctx.fill();
      ctx.globalAlpha *= 0.5; ctx.strokeStyle = '#c98a00'; ctx.lineWidth = Math.max(0.6, len * 0.01);
      for (let i = -4; i <= 3; i++) for (let j = -1; j <= 1; j++) { ctx.beginPath(); ctx.arc(i * len * 0.09 + (j & 1) * len * 0.045, j * h * 0.26, len * 0.05, -1.2, 1.2); ctx.stroke(); }
      break;
  }
  ctx.restore();
  // 가슴지느러미
  ctx.fillStyle = sp.fin; ctx.globalAlpha *= 0.85;
  ctx.beginPath(); ctx.ellipse(len * 0.12, h * 0.15, len * 0.08, h * 0.12, 0.6 + Math.sin(wig * 1.3) * 0.3, 0, 7); ctx.fill();
  ctx.globalAlpha /= 0.85;
  // 눈
  const er = Math.max(1.4, len * 0.045);
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(len * 0.31, -h * 0.1, er, 0, 7); ctx.fill();
  ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(len * 0.32, -h * 0.1, er * 0.6, 0, 7); ctx.fill();
  // 수염
  if (sp.whisker) {
    ctx.strokeStyle = sp.dark; ctx.lineWidth = Math.max(0.8, len * 0.012);
    for (let i = 0; i < sp.whisker; i++) {
      ctx.beginPath(); ctx.moveTo(len * 0.44, h * 0.05);
      ctx.quadraticCurveTo(len * (0.58 + i * 0.08), h * (0.15 + i * 0.1) + Math.sin(wig + i) * 2, len * (0.6 + i * 0.12), h * (0.35 + i * 0.15));
      ctx.stroke();
    }
  }
  ctx.restore();
}
const fishLen = cm => (12 + cm * 0.5) * K;

function drawSky() {
  const g = ctx.createLinearGradient(0, 0, 0, waterY);
  g.addColorStop(0, '#5fb4ec'); g.addColorStop(1, '#d6f1fb');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, waterY + 2);
  // 해
  const sxp = W * 0.82, syp = waterY * 0.28;
  const sg = ctx.createRadialGradient(sxp, syp, 0, sxp, syp, 90 * K);
  sg.addColorStop(0, 'rgba(255,250,210,1)'); sg.addColorStop(0.25, 'rgba(255,240,170,.9)'); sg.addColorStop(1, 'rgba(255,240,170,0)');
  ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(sxp, syp, 90 * K, 0, 7); ctx.fill();
  // 구름
  ctx.fillStyle = 'rgba(255,255,255,.9)';
  for (const c of scene.clouds) {
    const x = c.x * W, y = c.y * H, s = c.s * 30 * K;
    ctx.beginPath();
    ctx.ellipse(x, y, s * 1.6, s * 0.7, 0, 0, 7); ctx.ellipse(x + s, y - s * 0.4, s, s * 0.8, 0, 0, 7);
    ctx.ellipse(x - s * 0.9, y - s * 0.2, s * 0.8, s * 0.6, 0, 0, 7); ctx.ellipse(x + s * 2, y + s * 0.1, s * 0.9, s * 0.5, 0, 0, 7);
    ctx.fill();
  }
  // 먼 산
  const hill = (arr, hgt, col) => {
    ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(0, waterY);
    arr.forEach((v, i) => ctx.lineTo(i / (arr.length - 1) * W, waterY - v * hgt));
    ctx.lineTo(W, waterY); ctx.fill();
  };
  hill(scene.hills1, waterY * 0.38, '#8fbfae');
  hill(scene.hills2, waterY * 0.22, '#5f9c7d');
}
function waveY(x, t) { return waterY + Math.sin(x * 0.03 + t * 1.6) * 2 * K + Math.sin(x * 0.011 - t * 0.9) * 2.2 * K; }
function drawWater(t) {
  const g = ctx.createLinearGradient(0, waterY, 0, H);
  g.addColorStop(0, '#3a95c7'); g.addColorStop(0.35, '#1d6a99'); g.addColorStop(1, '#0a2f4d');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.moveTo(0, H);
  for (let x = 0; x <= W; x += 12) ctx.lineTo(x, waveY(x, t));
  ctx.lineTo(W, H); ctx.fill();
  // 빛줄기
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (const r of scene.rays) {
    const a = 0.05 + 0.04 * Math.sin(t * 0.7 + r.ph);
    const x = r.f * W, w = r.w * W;
    const rg = ctx.createLinearGradient(0, waterY, 0, H * 0.9);
    rg.addColorStop(0, `rgba(180,230,255,${a})`); rg.addColorStop(1, 'rgba(180,230,255,0)');
    ctx.fillStyle = rg;
    ctx.beginPath(); ctx.moveTo(x, waterY); ctx.lineTo(x + w, waterY); ctx.lineTo(x + w * 2.5 - W * 0.08, H * 0.9); ctx.lineTo(x - W * 0.08, H * 0.9); ctx.fill();
  }
  ctx.restore();
  // 바닥
  const bg = ctx.createLinearGradient(0, waterY, 0, H);
  bg.addColorStop(0, '#9c8659'); bg.addColorStop(1, '#4a3d28');
  ctx.fillStyle = bg;
  ctx.beginPath(); ctx.moveTo(0, H);
  for (let px = 0; px <= W; px += 8) ctx.lineTo(px, sy(bottomAt(wxOf(px))));
  ctx.lineTo(W, H); ctx.fill();
  for (const r of scene.rocks) {
    ctx.fillStyle = r.c > 0.5 ? '#6d6a63' : '#57544e';
    ctx.beginPath(); ctx.ellipse(sx(r.x), sy(bottomAt(r.x)) + 2, r.r * ppmX * 0.9, r.r * ppmY * 0.55, 0, Math.PI, 0); ctx.fill();
  }
  // 수초
  ctx.lineCap = 'round';
  for (const w of scene.weeds) {
    const bx = sx(w.x), by = sy(bottomAt(w.x)), hh = w.h * ppmY;
    ctx.strokeStyle = w.c > 0.6 ? '#3f8f4a' : w.c > 0.3 ? '#2f7a3e' : '#4f9a3a';
    ctx.lineWidth = 3 * K;
    for (let i = 0; i < w.n; i++) {
      const sw = Math.sin(t * 1.3 + w.ph + i) * 10 * K;
      ctx.beginPath(); ctx.moveTo(bx + i * 4 * K, by);
      ctx.quadraticCurveTo(bx + i * 4 * K + sw * 0.5, by - hh * 0.5, bx + i * 4 * K + sw, by - hh * (0.75 + i * 0.12));
      ctx.stroke();
    }
  }
}
function drawSurface(t) {
  ctx.strokeStyle = 'rgba(235,250,255,.75)'; ctx.lineWidth = 2 * K;
  ctx.beginPath();
  for (let x = 0; x <= W; x += 12) x ? ctx.lineTo(x, waveY(x, t)) : ctx.moveTo(x, waveY(x, t));
  ctx.stroke();
  for (const r of G.ripples) {
    const u = r.t / 1.2;
    ctx.strokeStyle = `rgba(255,255,255,${0.7 * (1 - u)})`; ctx.lineWidth = 1.5 * K;
    ctx.beginPath(); ctx.ellipse(r.x, waterY + 1, r.max * u + 4, (r.max * u + 4) * 0.18, 0, 0, 7); ctx.stroke();
  }
}
function drawShore() {
  // 왼쪽 언덕
  const gx = shoreX * 0.5;
  ctx.fillStyle = '#7a5b3a';
  ctx.beginPath(); ctx.moveTo(0, waterY - 40 * K);
  ctx.quadraticCurveTo(gx * 0.8, waterY - 40 * K, gx, waterY + 10 * K);
  ctx.lineTo(gx * 1.2, sy(bottomAt(wxOf(gx * 1.2)))); ctx.lineTo(0, H); ctx.fill();
  ctx.fillStyle = '#5daa45';
  ctx.beginPath(); ctx.moveTo(0, waterY - 48 * K);
  ctx.quadraticCurveTo(gx * 0.8, waterY - 50 * K, gx + 4 * K, waterY - 2 * K);
  ctx.lineTo(gx - 6 * K, waterY + 2 * K);
  ctx.quadraticCurveTo(gx * 0.7, waterY - 34 * K, 0, waterY - 34 * K); ctx.fill();
  // 부두
  const x0 = shoreX * 0.32, x1 = shoreX + 6 * K, th = 8 * K;
  ctx.fillStyle = '#5a3d24';
  for (let px = x0 + 20 * K; px < x1; px += 38 * K) ctx.fillRect(px, dockY, 7 * K, sy(bottomAt(wxOf(px))) - dockY);
  ctx.fillStyle = '#a5763f'; ctx.fillRect(x0, dockY, x1 - x0, th);
  ctx.fillStyle = '#c08a4c'; ctx.fillRect(x0, dockY, x1 - x0, 2.5 * K);
  ctx.strokeStyle = '#7d5530'; ctx.lineWidth = 1;
  for (let px = x0; px < x1; px += 16 * K) { ctx.beginPath(); ctx.moveTo(px, dockY); ctx.lineTo(px, dockY + th); ctx.stroke(); }
}
function drawPlayerAndRod() {
  const k = K, px = shoreX - 40 * k, fy = dockY;
  const tip = G.tip;
  // 다리
  ctx.strokeStyle = '#2c3e66'; ctx.lineWidth = 6 * k; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(px - 5 * k, fy - 1); ctx.lineTo(px - 2 * k, fy - 22 * k); ctx.moveTo(px + 6 * k, fy - 1); ctx.lineTo(px + 3 * k, fy - 22 * k); ctx.stroke();
  // 몸
  ctx.fillStyle = '#e8702a'; rrect(px - 10 * k, fy - 48 * k, 20 * k, 28 * k, 6 * k); ctx.fill();
  ctx.fillStyle = '#c75a1c'; ctx.fillRect(px - 10 * k, fy - 34 * k, 20 * k, 3 * k);
  // 머리 + 모자
  ctx.fillStyle = '#f2c9a0'; ctx.beginPath(); ctx.arc(px + 2 * k, fy - 57 * k, 9 * k, 0, 7); ctx.fill();
  ctx.fillStyle = '#2d5fa8';
  ctx.beginPath(); ctx.arc(px + 2 * k, fy - 59 * k, 9.5 * k, Math.PI, 0); ctx.fill();
  ctx.fillRect(px + 2 * k, fy - 61 * k, 14 * k, 3 * k);
  ctx.fillStyle = '#222'; ctx.beginPath(); ctx.arc(px + 7 * k, fy - 56 * k, 1.4 * k, 0, 7); ctx.fill();
  // 낚싯대
  ctx.strokeStyle = '#3a2a1a'; ctx.lineCap = 'round';
  ctx.lineWidth = 3.2 * k;
  ctx.beginPath(); ctx.moveTo(tip.bx - Math.cos(G.rodA) * 18 * k, tip.by - Math.sin(G.rodA) * 18 * k);
  ctx.lineTo(tip.bx, tip.by); ctx.stroke();
  ctx.lineWidth = 2 * k;
  ctx.beginPath(); ctx.moveTo(tip.bx, tip.by); ctx.quadraticCurveTo(tip.cx, tip.cy, tip.x, tip.y); ctx.stroke();
  // 팔
  ctx.strokeStyle = '#f2c9a0'; ctx.lineWidth = 5 * k;
  ctx.beginPath(); ctx.moveTo(px + 4 * k, fy - 42 * k); ctx.lineTo(tip.bx, tip.by); ctx.stroke();
  // 릴 (스틱을 돌리면 같이 돈다)
  const rx = tip.bx - Math.cos(G.rodA) * 6 * k, ry = tip.by - Math.sin(G.rodA) * 6 * k + 6 * k;
  ctx.fillStyle = '#9aa3ad'; ctx.beginPath(); ctx.arc(rx, ry, 6 * k, 0, 7); ctx.fill();
  ctx.strokeStyle = '#333'; ctx.lineWidth = 2 * k;
  const ra = G.reelAngle;
  ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx + Math.cos(ra) * 9 * k, ry + Math.sin(ra) * 9 * k); ctx.stroke();
  ctx.fillStyle = '#d33'; ctx.beginPath(); ctx.arc(rx + Math.cos(ra) * 9 * k, ry + Math.sin(ra) * 9 * k, 2.4 * k, 0, 7); ctx.fill();
}
function drawLure(x, y) {
  const k = K;
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = '#ff3b3b'; ctx.beginPath(); ctx.ellipse(0, 0, 5 * k, 3 * k, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(-2 * k, -0.8 * k, 2 * k, 1.2 * k, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = '#ccc'; ctx.lineWidth = 1.2 * k;
  ctx.beginPath(); ctx.moveTo(4 * k, 1 * k); ctx.lineTo(7 * k, 5 * k); ctx.arc(5.5 * k, 5 * k, 1.5 * k, 0, Math.PI); ctx.stroke();
  ctx.restore();
}
function drawLineAndLure(t) {
  const tip = G.tip, L = G.lure, st = G.state;
  ctx.lineWidth = 1.2 * K;
  if (st === 'title' || st === 'idle' || st === 'charging' || st === 'caught') {
    const lx = tip.x, ly = tip.y + 22 * K + Math.sin(t * 2) * 1.5;
    ctx.strokeStyle = 'rgba(255,255,255,.8)';
    ctx.beginPath(); ctx.moveTo(tip.x, tip.y); ctx.lineTo(lx, ly); ctx.stroke();
    if (st === 'caught' && G.card) {
      const f = G.card.f;
      drawFish(lx, ly + fishLen(f.cm) * 0.3, fishLen(f.cm) * 0.7, f.sp, 1, t * 10, 1);
    } else drawLure(lx, ly);
    return;
  }
  if (st === 'lost') {
    ctx.strokeStyle = 'rgba(255,255,255,.7)';
    ctx.beginPath(); ctx.moveTo(tip.x, tip.y); ctx.quadraticCurveTo(tip.x + 6 * K, tip.y + 20 * K, tip.x - 4 * K, tip.y + 34 * K); ctx.stroke();
    return;
  }
  const tw = L.twitch > 0 ? Math.sin(t * 60) * L.twitch * 2 * K : 0;
  const lx = sx(L.x), ly = sy(L.y) + tw;
  const tension = G.fight ? clamp(G.fight.tension, 0, 1) : 0.15;
  const sag = (st === 'flying' ? 10 : (1 - tension) * 45) * K;
  const surfX = lerp(tip.x, lx, 0.92);
  ctx.strokeStyle = G.fight ? `rgb(255,${Math.round(255 - tension * 200)},${Math.round(255 - tension * 220)})` : 'rgba(255,255,255,.85)';
  ctx.beginPath(); ctx.moveTo(tip.x, tip.y);
  ctx.quadraticCurveTo((tip.x + lx) / 2, Math.min(waterY, (tip.y + Math.min(ly, waterY)) / 2 + sag), ly > waterY ? surfX : lx, ly > waterY ? waterY : ly);
  if (ly > waterY) ctx.lineTo(lx, ly);
  ctx.stroke();
  if (!G.fight) drawLure(lx, ly);
}
function drawFishes(t) {
  for (const f of G.fish) {
    const len = fishLen(f.cm);
    let a = f.alpha;
    if (f.x > MAXD + 0.5) a *= clamp(1 - (f.x - MAXD - 0.5) / 2, 0, 1);
    const x = sx(f.x), y = sy(f.y) + Math.sin(f.wig * 0.3) * 2;
    if (f.state === 'hooked') {
      const F = G.fight;
      drawFish(x - f.dir * len * 0.3, y + Math.sin(f.wig * 0.5) * 3 * K, len, f.sp, f.dir, f.wig, a);
      if (F && F.phase === 'run') { ctx.fillStyle = 'rgba(255,80,60,.9)'; txt('!!', x, y - len * 0.5 - 10 * K, 22 * K, '#ff6a50', 'center'); }
    } else drawFish(x, y, len, f.sp, f.dir, f.wig, a);
    if (f.sp.legend && Math.random() < 0.08) G.parts.push({ x: x + rand(-len / 2, len / 2), y: y + rand(-8, 8), vx: 0, vy: -20 * K, r: 1.6 * K, life: 0.6, t: 0, c: '#fff3a0', grav: 0 });
  }
  for (const b of G.bubbles) {
    ctx.strokeStyle = 'rgba(220,245,255,.7)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 7); ctx.stroke();
  }
}
function drawParticles() {
  for (const p of G.parts) {
    ctx.globalAlpha = clamp(1 - p.t / p.life, 0, 1);
    ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// ---------- HUD ----------
const DIR_ARROWS = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'];
function drawStickWidget() {
  const r = 34 * K, cx = 18 * K + r, cy = H - 18 * K - r - 22 * K;
  ctx.fillStyle = 'rgba(0,20,40,.55)'; rrect(cx - r - 10 * K, cy - r - 10 * K, r * 2 + 20 * K + 110 * K, r * 2 + 44 * K, 12 * K); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 2 * K;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.stroke();
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4 - Math.PI / 2;
    const on = inp.dir === i;
    ctx.fillStyle = on ? '#ffe14d' : 'rgba(255,255,255,.35)';
    ctx.beginPath(); ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, (on ? 6 : 3.5) * K, 0, 7); ctx.fill();
  }
  const a = inp.dir >= 0 ? inp.dir * Math.PI / 4 - Math.PI / 2 : 0;
  const bx = inp.dir >= 0 ? cx + Math.cos(a) * r * 0.6 : cx, by = inp.dir >= 0 ? cy + Math.sin(a) * r * 0.6 : cy;
  ctx.strokeStyle = '#222'; ctx.lineWidth = 4 * K; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(bx, by); ctx.stroke();
  ctx.fillStyle = '#e03a3a'; ctx.beginPath(); ctx.arc(bx, by, 11 * K, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.beginPath(); ctx.arc(bx - 3 * K, by - 3 * K, 3.5 * K, 0, 7); ctx.fill();
  // 릴 회전 속도
  const rps = inp.rate / 8;
  const rx = cx + r + 52 * K;
  ctx.save(); ctx.translate(rx, cy - 6 * K); ctx.rotate(G.reelAngle);
  ctx.strokeStyle = '#cfd6de'; ctx.lineWidth = 3 * K;
  ctx.beginPath(); ctx.arc(0, 0, 18 * K, 0, 7); ctx.stroke();
  for (let i = 0; i < 4; i++) { ctx.rotate(Math.PI / 2); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(18 * K, 0); ctx.stroke(); }
  ctx.restore();
  txt(`${rps.toFixed(1)} 바퀴/초`, rx, cy + 24 * K, 13 * K, rps > 0.3 ? '#ffe14d' : '#cde', 'center');
  txt('스틱', cx, cy + r + 18 * K, 13 * K, '#cde', 'center');
}
function hintText() {
  const f = G.interested;
  switch (G.state) {
    case 'idle': return '버튼을 꾹 눌렀다가 떼면 낚싯줄을 던져요!';
    case 'charging': return `지금 떼면 던집니다 — 파워 ${Math.round(G.power * 100)}%`;
    case 'flying': return '휘이익~';
    case 'waiting':
      if (f && f.state === 'bite') return '지금이야! 버튼을 눌러 챔질!';
      if (f && f.state === 'nibble') return '톡톡… 입질이다! 아직 참아!';
      if (f) return '물고기가 다가온다…';
      return '기다리는 중… 스틱을 돌리면 루어가 움직여 물고기를 유혹해요';
    case 'fight':
      return G.fight.phase === 'run' ? '물고기가 도망간다! 장력이 빨간색이면 돌리지 마!' : '스틱을 빙글빙글 돌려서 릴을 감아라!';
    case 'caught': return '버튼을 눌러 계속';
    case 'lost': return G.lostMsg;
  }
  return '';
}
function drawHUD(t) {
  // 점수
  ctx.fillStyle = 'rgba(0,20,40,.55)'; rrect(12 * K, 12 * K, 190 * K, 84 * K, 12 * K); ctx.fill();
  txt(`점수 ${G.score}`, 26 * K, 34 * K, 22 * K, '#ffe14d');
  txt(`잡은 물고기 ${G.catches}마리`, 26 * K, 60 * K, 15 * K, '#fff', 'left', true, 700);
  txt(`도감 ${Object.keys(G.best).length} / ${SPECIES.length}`, 26 * K, 81 * K, 15 * K, '#bfe', 'left', true, 700);
  // 컨트롤러 상태
  const ok = inp.pads.length > 0;
  txt(ok ? '🎮 컨트롤러 연결됨' : '🎮 컨트롤러: 버튼을 한 번 눌러 주세요', W - 14 * K, 26 * K, 14 * K, ok ? '#9f9' : '#fdb', 'right', true, 700);
  txt('START 일시정지 · SELECT 입력 확인', W - 14 * K, 46 * K, 12 * K, '#def', 'right', true, 600);

  // 거리 / 수심
  if (G.state === 'waiting' || G.state === 'fight') {
    const L = G.lure;
    txt(`거리 ${L.x.toFixed(1)} m · 수심 ${L.y.toFixed(1)} m`, W - 14 * K, 68 * K, 14 * K, '#fff', 'right', true, 700);
  }

  // 캐스팅 파워
  if (G.state === 'charging') {
    const bx = shoreX - 80 * K, by = dockY - 150 * K, bw = 16 * K, bh = 100 * K;
    ctx.fillStyle = 'rgba(0,0,0,.5)'; rrect(bx - 3, by - 3, bw + 6, bh + 6, 6); ctx.fill();
    const g = ctx.createLinearGradient(0, by + bh, 0, by);
    g.addColorStop(0, '#4cd964'); g.addColorStop(0.6, '#ffd60a'); g.addColorStop(1, '#ff3b30');
    ctx.fillStyle = g; ctx.fillRect(bx, by + bh * (1 - G.power), bw, bh * G.power);
    txt('파워', bx + bw / 2, by - 14 * K, 13 * K, '#fff', 'center');
  }

  // 장력 게이지
  if (G.state === 'fight' && G.fight) {
    const F = G.fight, bw = Math.min(W * 0.5, 420 * K), bh = 22 * K, bx = (W - bw) / 2, by = 18 * K;
    ctx.fillStyle = 'rgba(0,20,40,.65)'; rrect(bx - 10 * K, by - 8 * K, bw + 20 * K, 78 * K, 12 * K); ctx.fill();
    const g = ctx.createLinearGradient(bx, 0, bx + bw, 0);
    g.addColorStop(0, '#4cd964'); g.addColorStop(0.6, '#ffd60a'); g.addColorStop(0.85, '#ff9500'); g.addColorStop(1, '#ff3b30');
    ctx.fillStyle = 'rgba(255,255,255,.15)'; ctx.fillRect(bx, by, bw, bh);
    ctx.fillStyle = g; ctx.fillRect(bx, by, bw * clamp(F.tension, 0, 1), bh);
    ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 1.5; ctx.strokeRect(bx, by, bw, bh);
    ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.fillRect(bx + bw * 0.85, by, 2, bh);
    const danger = F.tension > 0.85;
    txt(danger ? '⚠ 장력 위험! 돌리지 마!' : '낚싯줄 장력', W / 2, by + bh / 2, 14 * K, danger && Math.sin(t * 20) > 0 ? '#ff5' : '#fff', 'center');
    // 물고기 체력
    const sw = bw * 0.6, sxp = (W - sw) / 2, syp = by + bh + 14 * K;
    ctx.fillStyle = 'rgba(255,255,255,.15)'; ctx.fillRect(sxp, syp, sw, 9 * K);
    ctx.fillStyle = '#5ac8fa'; ctx.fillRect(sxp, syp, sw * F.stamina, 9 * K);
    txt('물고기 힘', W / 2, syp + 22 * K, 12 * K, '#cde', 'center', true, 700);
    if (danger) { ctx.fillStyle = `rgba(255,0,0,${0.12 + 0.08 * Math.sin(t * 20)})`; ctx.fillRect(0, 0, W, H); }
  }

  drawStickWidget();

  // 안내
  const h = hintText();
  if (h) {
    const fs = 20 * K;
    ctx.font = `800 ${fs}px ${FONT}`;
    const tw = ctx.measureText(h).width;
    const flash = G.interested && G.interested.state === 'bite';
    ctx.fillStyle = flash ? (Math.sin(t * 25) > 0 ? 'rgba(220,30,30,.85)' : 'rgba(120,0,0,.85)') : 'rgba(0,20,40,.6)';
    rrect(W / 2 - tw / 2 - 18 * K, H - 56 * K, tw + 36 * K, 40 * K, 20 * K); ctx.fill();
    txt(h, W / 2, H - 36 * K, fs, '#fff', 'center', false);
  }

  for (const m of G.msgs) {
    ctx.globalAlpha = clamp(1.6 * (1 - m.t / m.life), 0, 1);
    const sc = m.t < 0.15 ? 0.6 + m.t / 0.15 * 0.4 : 1;
    txt(m.text, m.x, m.y, m.size * sc, m.color, 'center');
  }
  ctx.globalAlpha = 1;
}
function drawCard(t) {
  const c = G.card; if (!c) return;
  const f = c.f, sp = f.sp;
  ctx.fillStyle = 'rgba(0,15,30,.45)'; ctx.fillRect(0, 0, W, H);
  const u = Math.min(1, c.t / 0.35), s = 1 + 2.2 * Math.pow(u - 1, 3) + 1.2 * Math.pow(u - 1, 2); // easeOutBack 근사
  const cw = Math.min(W - 32, 470 * K), ch = 340 * K;
  ctx.save(); ctx.translate(W / 2, H / 2); ctx.scale(s, s);
  if (sp.legend) {
    ctx.save(); ctx.rotate(t * 0.5);
    for (let i = 0; i < 12; i++) { ctx.rotate(Math.PI / 6); ctx.fillStyle = 'rgba(255,220,80,.25)'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(W, -40 * K); ctx.lineTo(W, 40 * K); ctx.fill(); }
    ctx.restore();
  }
  ctx.fillStyle = 'rgba(255,251,238,.97)'; rrect(-cw / 2, -ch / 2, cw, ch, 18 * K); ctx.fill();
  ctx.strokeStyle = sp.legend ? '#e8a010' : '#2d7fb8'; ctx.lineWidth = 5 * K; ctx.stroke();
  txt(sp.legend ? '★ 전설의 물고기! ★' : '잡았다!', 0, -ch / 2 + 34 * K, 32 * K, sp.legend ? '#e8a010' : '#2d7fb8', 'center', false, 900);
  const len = Math.min(cw * 0.62, (70 + f.cm * 1.3) * K);
  drawFish(0, -18 * K, len, sp, 1, t * 6, 1);
  txt(sp.name, 0, 58 * K, 30 * K, '#1c2a3a', 'center', false, 900);
  txt(`길이 ${f.cm} cm  ·  무게 ${c.kg < 1 ? Math.round(c.kg * 1000) + ' g' : c.kg.toFixed(2) + ' kg'}`, 0, 92 * K, 17 * K, '#3a4a5a', 'center', false, 700);
  txt(`+${c.pts} 점`, 0, 122 * K, 24 * K, '#e0522a', 'center', false, 900);
  if (c.isNew) txt(c.first ? `새로운 물고기 발견! (도감 ${Object.keys(G.best).length}/${SPECIES.length})` : '최고 기록 갱신!', 0, -ch / 2 + 66 * K, 15 * K, '#2a9a4a', 'center', false, 800);
  if (c.t > 0.6 && Math.sin(t * 6) > -0.3) txt('버튼을 눌러 계속', 0, ch / 2 - 18 * K, 14 * K, '#667', 'center', false, 700);
  ctx.restore();
}
function drawTitle(t) {
  ctx.fillStyle = 'rgba(0,25,50,.45)'; ctx.fillRect(0, 0, W, H);
  const y0 = H * 0.2 + Math.sin(t * 2) * 4;
  txt('빙글빙글 낚시왕', W / 2, y0, 64 * K, '#ffe14d', 'center');
  txt('아케이드 스틱으로 즐기는 물고기 잡기', W / 2, y0 + 52 * K, 20 * K, '#e6f6ff', 'center', true, 700);
  const lines = [
    ['🔴 버튼 꾹 → 떼기', '낚싯줄 던지기 (오래 누르면 파워 조절)'],
    ['🕹 스틱 빙글빙글', '릴 감기 (한 방향으로 계속 돌리기)'],
    ['❗ 가 뜨면', '버튼을 눌러 챔질!'],
    ['장력 게이지가 빨개지면', '잠깐 멈췄다가 다시 감기'],
    ['START / SELECT', '일시정지 / 입력 확인 화면'],
  ];
  const bw = Math.min(W - 32, 560 * K), bx = (W - bw) / 2, by = y0 + 86 * K, lh = 34 * K;
  ctx.fillStyle = 'rgba(0,20,40,.7)'; rrect(bx, by, bw, lh * lines.length + 24 * K, 16 * K); ctx.fill();
  lines.forEach(([a, b], i) => {
    const y = by + 12 * K + lh * i + lh / 2;
    txt(a, bx + 20 * K, y, 17 * K, '#ffe14d', 'left', false, 800);
    txt(b, bx + bw - 20 * K, y, 15 * K, '#fff', 'right', false, 600);
  });
  const ok = inp.pads.length > 0;
  const yb = by + lh * lines.length + 70 * K;
  if (Math.sin(t * 4) > -0.4) txt(ok ? '아무 버튼이나 눌러 시작!' : '컨트롤러 버튼을 눌러 시작! (키보드: Space)', W / 2, yb, 26 * K, '#fff', 'center');
  txt(ok ? `연결됨: ${inp.padName.slice(0, 48)}` : '컨트롤러가 안 보이면 버튼을 한 번 눌러 주세요 (브라우저 보안 규칙)', W / 2, yb + 36 * K, 13 * K, ok ? '#9f9' : '#fdb', 'center', true, 600);
  if (!AC) txt('소리를 켜려면 화면을 한 번 클릭하세요', W / 2, yb + 58 * K, 13 * K, '#cde', 'center', true, 600);
  txt('키보드: Space 던지기 · 방향키 돌리기 · 마우스 휠 / 화면에 원 그리기 = 릴 감기', W / 2, H - 18 * K, 12 * K, '#cde', 'center', true, 600);
}
function render() {
  const t = G.t;
  ctx.clearRect(0, 0, W, H);
  drawSky();
  drawWater(t);
  drawFishes(t);
  drawShore();
  drawPlayerAndRod();
  drawLineAndLure(t);
  drawSurface(t);
  drawParticles();
  if (G.state === 'title') { drawTitle(t); return; }
  drawHUD(t);
  drawCard(t);
  if (G.paused) {
    ctx.fillStyle = 'rgba(0,10,25,.6)'; ctx.fillRect(0, 0, W, H);
    txt('일시정지', W / 2, H / 2 - 10 * K, 48 * K, '#fff', 'center');
    txt('START 버튼 (또는 Esc) 으로 계속', W / 2, H / 2 + 36 * K, 18 * K, '#cde', 'center');
  }
}

// ---------- 입력 확인 (SELECT) ----------
function updateDebug() {
  let s = '[입력 확인]  SELECT / ` 키로 닫기\n';
  if (!inp.pads.length) s += '게임패드 없음 — 컨트롤러 버튼을 한 번 눌러 보세요\n';
  for (const p of inp.pads) {
    s += `#${p.index} ${p.id}\n  매핑: ${p.mapping || '(없음)'}\n`;
    s += '  축: ' + p.axes.map((v, i) => `${i}:${v.toFixed(2)}`).join(' ') + '\n';
    s += '  눌린 버튼: ' + (p.buttons.map((b, i) => b.pressed ? i : null).filter(v => v !== null).join(', ') || '-') + '\n';
  }
  s += `스틱 방향: ${inp.dir >= 0 ? DIR_ARROWS[inp.dir] : '중앙'}   회전: ${(inp.rate / 8).toFixed(2)} 바퀴/초   액션: ${inp.act ? 'ON' : 'off'}`;
  dbgEl.textContent = s;
}

// ---------- 루프 ----------
let last = performance.now();
G.tip = rodTip();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  update(dt);
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
window.__fishing = { G, inp }; // 디버그용
})();
