'use strict';
// 계곡 낚시 — 게임 진행, 입력(아케이드 스틱), 소리, 화면
(() => {
const FG = window.FG;
const { clamp, lerp, TAU } = FG;
const rand = (a, b) => a + Math.random() * (b - a);
const angDiff = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
const $ = id => document.getElementById(id);

// ---------- 설정 ----------
const SKEY = 'kjm-valley-settings-v1', BKEY = 'kjm-valley-best-v1';
const S = Object.assign({ timeMode: '60', custom: 120, unit: 'kg', sound: true, vibe: true },
  (() => { try { return JSON.parse(localStorage.getItem(SKEY)) || {}; } catch (e) { return {}; } })());
const saveS = () => { try { localStorage.setItem(SKEY, JSON.stringify(S)); } catch (e) { /* 저장 불가 */ } };
const TIME_OPTS = [['30', '30초'], ['60', '1분'], ['180', '3분'], ['600', '10분'], ['custom', '직접 설정']];
const timeLimit = () => S.timeMode === 'custom' ? S.custom : +S.timeMode;
const fmtTime = s => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const fmtW = kg => S.unit === 'g' ? `${Math.round(kg * 1000).toLocaleString('ko-KR')} g` : `${kg < 1 ? kg.toFixed(3) : kg.toFixed(2)} kg`;
const timeLabel = () => S.timeMode === 'custom' ? fmtTime(S.custom) : TIME_OPTS.find(o => o[0] === S.timeMode)[1];

// ---------- 캔버스 ----------
const R = FG.GLR;
R.init($('gl'));
const fxc = $('fx'), fx = fxc.getContext('2d');
const shc = document.createElement('canvas'), shx = shc.getContext('2d');
let W = 0, H = 0, DPR = 1, A = 1.6, K = 1, quality = 1;
const dep = (X, Y) => FG.depthAt(X / A, Y);
const flow = (X, Y) => FG.flowAt(X / A, Y);
const SLOTS = [0.13, 0.37, 0.61, 0.85];
const TIP_Y = 0.70, ENTRY_Y = 0.715, STEP = 0.007, FISH_N = 14;
const glScale = () => Math.min(DPR, 1.25) * quality;

// ---------- 상태 ----------
const G = {
  mode: 'menu', state: 'idle', paused: false, t: 0,
  slot: 0, rodX: 0.13, tipBack: 0, tipVel: 0, power: 0, chargeT: 0, reelAngle: 0,
  bob: { X: 0, Y: 0, z: 0, dip: 0, under: false, show: false, moveT: 0, land: null },
  fish: [], boots: [], leaves: [], specks: [], ripples: [], parts: [],
  interested: null, waitT: 0, fight: null, lift: null, cast: null, lostT: 0,
  score: 0, catches: [], timeLeft: 60, lastBeep: 99, stateT: 0,
};

// ---------- 소리 ----------
let AC = null, master = null, nbuf = null, amb = null, ambT = 0, birdT = 3;
function initAudio() {
  if (AC) { if (AC.state === 'suspended') AC.resume(); return; }
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    master = AC.createGain(); master.gain.value = S.sound ? 0.7 : 0; master.connect(AC.destination);
    nbuf = AC.createBuffer(1, AC.sampleRate * 2, AC.sampleRate);
    const d = nbuf.getChannelData(0); let b = 0;
    for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b = (b + 0.02 * w) / 1.02; d[i] = w * 0.6 + b * 3; }
    const mk = (type, f, q, gain) => {
      const s = AC.createBufferSource(); s.buffer = nbuf; s.loop = true;
      const fl = AC.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
      const g = AC.createGain(); g.gain.value = gain;
      s.connect(fl).connect(g).connect(master); s.start(0, Math.random());
      return { g, fl };
    };
    amb = { low: mk('lowpass', 300, 0.5, 0.08), mid: mk('bandpass', 950, 0.7, 0.04), hi: mk('highpass', 3800, 0.3, 0.012) };
  } catch (e) { AC = null; }
}
function setSoundOn() { if (master) master.gain.setTargetAtTime(S.sound ? 0.7 : 0, AC.currentTime, 0.1); }
function tone(f, dur, type = 'sine', vol = 0.15, slide = null, delay = 0) {
  if (!AC || !S.sound) return;
  const t = AC.currentTime + delay, o = AC.createOscillator(), g = AC.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master); o.start(t); o.stop(t + dur + 0.05);
}
function noise(dur, vol, type, f0, f1 = null, delay = 0, q = 0.8) {
  if (!AC || !S.sound) return;
  const t = AC.currentTime + delay, s = AC.createBufferSource(); s.buffer = nbuf;
  const f = AC.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t);
  if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = AC.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(master); s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05);
}
let lastClick = 0;
const sfx = {
  click() { if (!AC || AC.currentTime - lastClick < 0.035) return; lastClick = AC.currentTime; noise(0.025, 0.12, 'highpass', 4000); tone(2400, 0.015, 'square', 0.015); },
  whoosh() { noise(0.4, 0.2, 'bandpass', 500, 2400, 0, 1.2); },
  plop() { tone(520, 0.12, 'sine', 0.18, 130); noise(0.18, 0.12, 'lowpass', 1800, 300); },
  nibble() { tone(700, 0.05, 'sine', 0.07, 320); },
  bite() { tone(320, 0.25, 'sine', 0.2, 85); noise(0.25, 0.15, 'lowpass', 1200, 200); },
  splash(big = 1) { noise(0.35 + big * 0.35, 0.18 + big * 0.2, 'lowpass', 3000, 250); noise(0.3, 0.08 * big, 'highpass', 5000, null, 0.05); },
  escape() { tone(520, 0.3, 'triangle', 0.1, 170); tone(180, 0.4, 'sine', 0.1, 90, 0.1); },
  catch(rare) { const ns = rare ? [523, 659, 784, 988, 1175] : [587, 740, 880]; ns.forEach((f, i) => { tone(f, 0.35, 'triangle', 0.1, null, i * 0.08); tone(f * 2, 0.2, 'sine', 0.03, null, i * 0.08); }); },
  tick() { tone(880, 0.035, 'sine', 0.06); },
  select() { tone(660, 0.07, 'sine', 0.08); tone(990, 0.12, 'sine', 0.07, null, 0.06); },
  beep() { tone(1000, 0.09, 'sine', 0.09); },
  gong() { tone(220, 1.6, 'sine', 0.16); tone(331, 1.3, 'sine', 0.08); tone(441, 1.0, 'sine', 0.05); },
};
function updateAmbience(dt) {
  if (!amb || !S.sound) return;
  if ((ambT -= dt) <= 0) {
    ambT = 0.05 + Math.random() * 0.1;
    const t = AC.currentTime;
    amb.mid.g.gain.setTargetAtTime(0.02 + Math.random() * 0.06, t, 0.04);
    amb.mid.fl.frequency.setTargetAtTime(650 + Math.random() * 800, t, 0.06);
  }
  if ((birdT -= dt) <= 0) {
    birdT = 5 + Math.random() * 10;
    const n = 2 + Math.floor(Math.random() * 4), base = 2600 + Math.random() * 1800;
    for (let i = 0; i < n; i++) tone(base * (0.9 + Math.random() * 0.25), 0.07 + Math.random() * 0.05, 'sine', 0.03, base * (1.15 + Math.random() * 0.35), i * 0.12);
  }
}

// ---------- 입력 ----------
const inp = { dir: -1, lastDir: -1, sign: 0, steps: 0, rate: 0, act: false, actPressed: false, startPressed: false, selectPressed: false,
  navX: 0, navY: 0, edgeX: 0, pads: [], padName: '' };
const keys = new Set();
let prevAct = false, prevStart = false, prevSelect = false, wheelAcc = 0, mouseDown = false, gest = null;
const rep = { x: { v: 0, t: 0 }, y: { v: 0, t: 0 } };
addEventListener('keydown', e => {
  initAudio();
  if (['Space', 'Enter', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
  keys.add(e.code);
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => { keys.clear(); mouseDown = false; });
addEventListener('wheel', e => { if (G.mode === 'play') { e.preventDefault(); if (e.deltaY) wheelAcc += clamp(Math.abs(e.deltaY) / 50, 1, 4); } }, { passive: false });
const gStart = (x, y) => { initAudio(); mouseDown = true; gest = { x, y, h: null, acc: 0 }; };
const gMove = (x, y) => {
  if (!mouseDown || !gest) return;
  const dx = x - gest.x, dy = y - gest.y; if (dx * dx + dy * dy < 64) return;
  const h = Math.atan2(dy, dx);
  if (gest.h !== null) { gest.acc += angDiff(h, gest.h); while (Math.abs(gest.acc) >= Math.PI / 4) { wheelAcc += 1; gest.acc -= Math.sign(gest.acc) * Math.PI / 4; } }
  gest.h = h; gest.x = x; gest.y = y;
};
fxc.addEventListener('mousedown', e => { if (e.button === 0) gStart(e.clientX, e.clientY); });
addEventListener('mousemove', e => gMove(e.clientX, e.clientY));
addEventListener('mouseup', () => { mouseDown = false; });
fxc.addEventListener('touchstart', e => { e.preventDefault(); gStart(e.touches[0].clientX, e.touches[0].clientY); }, { passive: false });
fxc.addEventListener('touchmove', e => { e.preventDefault(); gMove(e.touches[0].clientX, e.touches[0].clientY); }, { passive: false });
fxc.addEventListener('touchend', e => { if (!e.touches.length) mouseDown = false; });
addEventListener('gamepadconnected', () => { sfx.tick(); updatePadInfo(); });
addEventListener('gamepaddisconnected', () => updatePadInfo());

function xyToDir(x, y) {
  if (Math.hypot(x, y) < 0.5) return -1;
  return ((Math.round(Math.atan2(x, -y) / (Math.PI / 4)) % 8) + 8) % 8; // 0=위, 시계방향
}
function padDir(p) {
  const b = i => p.buttons[i] && p.buttons[i].pressed;
  if (p.buttons.length > 15) {
    const x = (b(15) ? 1 : 0) - (b(14) ? 1 : 0), y = (b(13) ? 1 : 0) - (b(12) ? 1 : 0);
    if (x || y) return xyToDir(x, y);
  }
  let d = xyToDir(p.axes[0] || 0, p.axes[1] || 0); if (d >= 0) return d;
  if (p.mapping === 'standard' && p.axes.length >= 4) { d = xyToDir(p.axes[2], p.axes[3]); if (d >= 0) return d; }
  if (p.mapping !== 'standard' && p.axes.length >= 10) { const v = p.axes[9]; if (v >= -1.05 && v <= 1.05) return clamp(Math.round((v + 1) / (2 / 7)), 0, 7); }
  return -1;
}
function repeatEdge(r, v, dt) {
  if (v !== r.v) { r.v = v; r.t = 0; return v; }
  if (!v) return 0;
  r.t += dt; if (r.t > 0.4) { r.t -= 0.1; return v; }
  return 0;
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
      if (i === 9) start = true; else if (i === 8) select = true; else if (i < 12 || i > 16) act = true;
    });
  }
  inp.padName = inp.pads.length ? inp.pads[0].id : '';
  if (dir < 0) {
    const kx = (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0) - (keys.has('ArrowLeft') || keys.has('KeyA') ? 1 : 0);
    const ky = (keys.has('ArrowDown') || keys.has('KeyS') ? 1 : 0) - (keys.has('ArrowUp') || keys.has('KeyW') ? 1 : 0);
    if (kx || ky) dir = xyToDir(kx, ky);
  }
  if (keys.has('Space') || keys.has('Enter') || keys.has('KeyZ') || keys.has('KeyJ') || mouseDown) act = true;
  if (keys.has('Escape') || keys.has('KeyP') || keys.has('Backspace')) start = true;
  if (keys.has('Backquote') || keys.has('F2')) select = true;

  // 회전 감지: 같은 방향으로 한 칸(45도)씩 돌 때마다 1칸. 한 바퀴 = 8칸
  let steps = 0;
  if (dir !== inp.dir) {
    if (dir >= 0 && inp.lastDir >= 0) {
      let d = ((dir - inp.lastDir) % 8 + 8) % 8; if (d > 4) d -= 8;
      if (d !== 0 && Math.abs(d) <= 2) { const sg = Math.sign(d); if (sg === inp.sign) steps += Math.abs(d); else inp.sign = sg; }
      else if (Math.abs(d) >= 3) inp.sign = 0;
    }
    if (dir >= 0) inp.lastDir = dir;
    inp.dir = dir;
  }
  steps += wheelAcc; wheelAcc = 0;
  inp.steps = steps;
  inp.rate = inp.rate * Math.exp(-dt / 0.35) + steps / 0.35;
  if (steps > 0) { G.reelAngle += steps * Math.PI / 4; if (G.mode === 'play') sfx.click(); }
  const nx = dir < 0 ? 0 : [5, 6, 7].includes(dir) ? -1 : [1, 2, 3].includes(dir) ? 1 : 0;
  const ny = dir < 0 ? 0 : [7, 0, 1].includes(dir) ? -1 : [3, 4, 5].includes(dir) ? 1 : 0;
  inp.edgeX = nx !== rep.x.v ? nx : 0;
  inp.navX = repeatEdge(rep.x, nx, dt); inp.navY = repeatEdge(rep.y, ny, dt);
  inp.act = act; inp.actPressed = act && !prevAct;
  inp.startPressed = start && !prevStart; inp.selectPressed = select && !prevSelect;
  prevAct = act; prevStart = start; prevSelect = select;
  if (inp.actPressed || inp.startPressed) initAudio();
}
let lastRumble = 0;
function rumble(strong, weak, ms) {
  if (!S.vibe) return;
  const now = performance.now(); if (now - lastRumble < 90) return; lastRumble = now;
  for (const p of inp.pads) { const va = p.vibrationActuator; if (va && va.playEffect) va.playEffect('dual-rumble', { startDelay: 0, duration: ms, strongMagnitude: clamp(strong, 0, 1), weakMagnitude: clamp(weak, 0, 1) }).catch(() => {}); }
}

// ---------- 세상 (물고기, 부츠, 나뭇잎) ----------
function randWater(dmin, dmax, near, rad = 0.4) {
  for (let i = 0; i < 80; i++) {
    const X = near ? near.X + rand(-rad, rad) : rand(0.03, A - 0.03), Y = near ? near.Y + rand(-rad * 0.6, rad * 0.6) : rand(0.12, 0.78);
    if (X < 0.03 || X > A - 0.03) continue;
    const d = dep(X, Y); if (d >= dmin && d <= dmax) return { X, Y };
  }
  return null;
}
function pickSpecies(filter) {
  const list = FG.SPECIES.filter(filter || (() => true));
  if (!list.length) return FG.SPECIES[0];
  let r = Math.random() * list.reduce((a, s) => a + s.w, 0);
  for (const s of list) { r -= s.w; if (r <= 0) return s; }
  return list[0];
}
function makeFish(sp, X, Y) {
  const sizeN = Math.pow(Math.random(), 1.7);
  const cm = Math.round(lerp(sp.min, sp.max, sizeN) * 10) / 10;
  const kg = 1.1e-5 * sp.kf * cm * cm * cm;
  const p = clamp((Math.log10(kg) - Math.log10(0.002)) / (Math.log10(5) - Math.log10(0.002)), 0, 1);
  return { sp, cm, kg, p, sizeN, X, Y, a: Math.PI + rand(-0.3, 0.3), v: 0, st: 'hold', timer: rand(0.5, 4), tx: X, ty: Y,
    phase: rand(0, TAU), amp: 0.05, alpha: 0, len: 24 + cm * 1.9, req: 0.5 + 2.1 * Math.pow(p, 1.4), cruise: lerp(0.09, 0.05, p) * rand(0.8, 1.2), cool: 0, dart: 0, appA: 0 };
}
function spawnFish() {
  const sp = pickSpecies();
  const pt = randWater(sp.depth[0], sp.depth[1]);
  if (pt) G.fish.push(makeFish(sp, pt.X, pt.Y));
}
function spawnBoot() {
  const pt = randWater(0.15, 0.9);
  if (pt) G.boots.push({ X: pt.X, Y: pt.Y, a: rand(0, TAU), len: rand(30, 38) });
}
const LEAF_COLS = [[176, 118, 40], [150, 86, 36], [196, 150, 52], [120, 132, 52], [168, 70, 40]];
function newLeaf(anywhere) {
  const pt = randWater(0.05, 1, null) || { X: 0, Y: 0.45 };
  return { X: anywhere ? pt.X : -0.03, Y: pt.Y, a: rand(0, TAU), va: rand(-0.6, 0.6), s: rand(5, 9), c: LEAF_COLS[Math.floor(Math.random() * LEAF_COLS.length)] };
}
function newSpeck() {
  const dry = FG.T.boulders.filter(b => b.dry);
  const b = dry[Math.floor(Math.random() * dry.length)];
  const X = b.x * A + b.r * rand(0.7, 1.3), Y = b.y + rand(-b.r, b.r) * 0.9;
  return { X, Y, t: 0, life: rand(1.5, 4), r: rand(0.6, 1.8) };
}
function initWorld() {
  G.fish = []; G.boots = []; G.leaves = []; G.specks = []; G.ripples = []; G.parts = [];
  for (let i = 0; i < FISH_N; i++) spawnFish();
  for (const f of G.fish) f.alpha = 1;
  for (let i = 0; i < 3; i++) spawnBoot();
  for (let i = 0; i < 9; i++) G.leaves.push(newLeaf(true));
  for (let i = 0; i < 80; i++) { const s = newSpeck(); s.t = rand(0, s.life); G.specks.push(s); }
  G.interested = null;
}
function addRipple(X, Y, amp) { G.ripples.push({ X, Y, age: 0, amp }); if (G.ripples.length > 24) G.ripples.shift(); }
function splash(X, Y, n, pow = 1) {
  const x = X * H, y = Y * H;
  for (let i = 0; i < n; i++) {
    const a = rand(0, TAU), s = rand(20, 90) * pow * K;
    G.parts.push({ x, y, z: 0, vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.7, vz: rand(80, 260) * pow * K, r: rand(1, 2.6) * K * (0.7 + pow * 0.3), t: 0, life: 2 });
  }
}
function pickTarget(f) {
  const pt = randWater(f.sp.depth[0], f.sp.depth[1], { X: f.X, Y: f.Y }, 0.35) || randWater(f.sp.depth[0], f.sp.depth[1]);
  if (pt) { f.tx = pt.X; f.ty = pt.Y; f.st = 'move'; }
}

function updateFish(f, dt) {
  f.alpha = Math.min(1, f.alpha + dt * 0.6);
  f.cool = Math.max(0, f.cool - dt);
  if (f.st === 'hooked') return;
  const fl = flow(f.X, f.Y);
  const B = G.bob;
  if (f.st === 'nibble' || f.st === 'bite') {
    const off = f.len / 800 * 0.42;
    const tx = B.X + Math.cos(f.appA) * off, ty = B.Y + Math.sin(f.appA) * off;
    f.X += (tx - f.X) * Math.min(1, dt * 5); f.Y += (ty - f.Y) * Math.min(1, dt * 5);
    f.a += angDiff(Math.atan2(B.Y - f.Y, B.X - f.X), f.a) * Math.min(1, dt * 6);
    f.v = 0.02; f.phase += dt * (f.st === 'bite' ? 22 : 10); f.amp = 0.08;
    return;
  }
  let spd = 0, desired = f.a;
  if (f.st === 'hold') {
    desired = Math.PI + Math.sin(G.t * 0.7 + f.phase * 0.1) * 0.15;
    spd = fl * 0.92 + 0.004;
    if ((f.timer -= dt) <= 0) pickTarget(f);
  } else if (f.st === 'move') {
    const dx = f.tx - f.X, dy = f.ty - f.Y;
    desired = Math.atan2(dy, dx); spd = f.cruise + fl * 0.5;
    if (Math.hypot(dx, dy) < 0.03) { f.st = 'hold'; f.timer = rand(1.5, 6); }
    if (f.p < 0.45 && Math.random() < dt * 0.3) { f.dart = 0.3; desired += rand(-1, 1); }
  } else if (f.st === 'interest') {
    const off = f.len / 800 * 0.5;
    const tx = B.X + Math.cos(f.appA) * off, ty = B.Y + Math.sin(f.appA) * off;
    const dx = tx - f.X, dy = ty - f.Y, d = Math.hypot(dx, dy);
    desired = Math.atan2(dy, dx); spd = lerp(0.05, 0.11, Math.min(1, d * 8)) + fl;
    if (d < 0.015) { f.st = 'nibble'; f.nibbles = 1 + Math.floor(Math.random() * (2 + f.p * 2)); f.nt = rand(0.5, 1.2); }
  } else if (f.st === 'flee') {
    desired = f.fleeA; spd = 0.4 + fl;
    if ((f.timer -= dt) <= 0) { f.st = 'hold'; f.timer = rand(1, 3); }
  }
  if (f.dart > 0) { f.dart -= dt; spd += 0.3; }
  const tr = (f.st === 'flee' || f.dart > 0 ? 7 : 2.4) * (1.2 - f.p * 0.5);
  f.a += clamp(angDiff(desired, f.a), -tr * dt, tr * dt);
  f.v += (spd - f.v) * Math.min(1, dt * 3);
  const nX = f.X + Math.cos(f.a) * f.v * dt + fl * dt, nY = f.Y + Math.sin(f.a) * f.v * dt;
  const d = dep(nX, nY);
  if (d < Math.max(0.035, f.sp.depth[0] * 0.5) || nX < 0.02 || nX > A - 0.02) {
    if (f.st === 'flee') f.fleeA += 2; else if (f.st !== 'interest') pickTarget(f);
  } else { f.X = nX; f.Y = nY; }
  f.phase += dt * (5 + f.v * 70);
  f.amp = clamp(0.04 + f.v * 0.8, 0.04, 0.17);
}

function updateWorld(dt) {
  for (const f of G.fish) updateFish(f, dt);
  if (G.fish.length < FISH_N && Math.random() < dt * 0.4) { spawnFish(); }
  if (G.boots.length < 3 && Math.random() < dt * 0.05) spawnBoot();
  // 가끔 물고기가 수면을 톡 건드림
  if (Math.random() < dt * 0.25 && G.fish.length) { const f = G.fish[Math.floor(Math.random() * G.fish.length)]; if (f.st === 'hold' || f.st === 'move') addRipple(f.X + 0.01, f.Y, 0.12); }
  for (let i = G.ripples.length - 1; i >= 0; i--) {
    const r = G.ripples[i]; r.age += dt; r.X += flow(r.X, r.Y) * dt * 0.8;
    if (r.age > 2.2) G.ripples.splice(i, 1);
  }
  for (const l of G.leaves) {
    const fl = flow(l.X, l.Y);
    const nX = l.X + (fl * 0.95 + 0.004) * dt, nY = l.Y + Math.sin(G.t * 0.8 + l.s) * 0.004 * dt;
    if (dep(nX, nY) > 0.01) { l.X = nX; l.Y = nY; } else { l.Y += (0.47 - l.Y) * dt * 0.5; }
    l.a += l.va * dt * (0.4 + fl * 8);
    if (l.X > A + 0.04) Object.assign(l, newLeaf(false));
  }
  for (let i = 0; i < G.specks.length; i++) {
    const s = G.specks[i]; s.t += dt; s.X += flow(s.X, s.Y) * 1.15 * dt; s.Y += Math.sin(G.t * 2 + i) * 0.003 * dt;
    if (s.t > s.life || s.X > A + 0.02) G.specks[i] = newSpeck();
  }
  for (let i = G.parts.length - 1; i >= 0; i--) {
    const p = G.parts[i]; p.t += dt;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vz -= 900 * K * dt;
    if (p.z < 0 || p.t > p.life) G.parts.splice(i, 1);
  }
}

// ---------- 낚싯대 ----------
const tipPos = () => ({ X: G.rodX, Y: TIP_Y + G.tipBack });
const entry = () => ({ X: G.rodX, Y: ENTRY_Y });

// ---------- 게임 진행 ----------
function setState(s) { G.state = s; G.stateT = 0; }
function startGame() {
  hideCard(true);
  G.mode = 'play'; G.paused = false; G.score = 0; G.catches = []; G.timeLeft = timeLimit(); G.lastBeep = 99;
  G.slot = 0; G.rodX = SLOTS[0] * A; G.tipBack = 0; G.tipVel = 0;
  G.bob.show = false; G.fight = null; G.lift = null;
  if (G.interested) { G.interested.st = 'hold'; G.interested = null; }
  for (const f of G.fish) if (f.st === 'hooked') f.st = 'hold';
  document.body.classList.add('playing');
  UI.show(null);
  setState('intro');
  updateHud(true);
  sfx.select();
}
function goHome() {
  G.mode = 'menu'; G.paused = false; hideCard(true);
  document.body.classList.remove('playing');
  G.bob.show = false; G.fight = null; G.lift = null;
  if (G.interested) { G.interested.st = 'hold'; G.interested = null; }
  for (const f of G.fish) if (f.st === 'hooked') f.st = 'hold';
  UI.show('scr-main');
}
function pauseGame() { G.paused = true; UI.show('scr-pause'); sfx.tick(); }
function resumeGame() { G.paused = false; UI.show(null); sfx.select(); }
function endGame() {
  setState('over'); banner('시간 종료', 1600); sfx.gong(); rumble(0.5, 0.5, 400);
  if (G.fight && G.fight.f.st === 'hooked') { G.fight.f.st = 'hold'; }
  G.fight = null; G.bob.show = false;
  if (G.interested) { G.interested.st = 'hold'; G.interested = null; }
  setTimeout(() => {
    if (G.mode !== 'play' || G.state !== 'over') return;
    const fishes = G.catches.filter(c => !c.boot);
    const total = fishes.reduce((a, c) => a + c.kg, 0);
    const best = fishes.reduce((m, c) => (!m || c.kg > m.kg) ? c : m, null);
    $('r-score').textContent = G.score;
    $('r-count').textContent = `${fishes.length}마리`;
    $('r-weight').textContent = fmtW(total);
    $('r-best').textContent = best ? `${best.name}  ${best.cm.toFixed(1)} cm  ${fmtW(best.kg)}` : '없음';
    let hi = 0; try { hi = +localStorage.getItem(BKEY) || 0; } catch (e) { /* 저장 불가 */ }
    if (G.score > hi) { try { localStorage.setItem(BKEY, G.score); } catch (e) { /* 저장 불가 */ } $('r-high').textContent = G.score > 0 ? '최고 기록 달성!' : ''; }
    else $('r-high').textContent = `최고 기록 ${hi}점`;
    document.body.classList.remove('playing');
    G.mode = 'menu';
    UI.show('scr-result');
  }, 1700);
}

function cast() {
  const tip = tipPos();
  const dist = lerp(0.1, 0.52, G.power);
  const tx = tip.X + rand(-0.015, 0.015);
  let ty = Math.max(tip.Y - dist, 0.17);
  for (let i = 0; i < 60 && dep(tx, ty) < 0.04; i++) ty += 0.01;
  G.cast = { x0: tip.X, y0: tip.Y, x1: tx, y1: Math.min(ty, ENTRY_Y), t: 0, dur: 0.45 + G.power * 0.45, peak: 0.05 + G.power * 0.12 };
  G.bob.show = true; G.bob.under = false; G.bob.dip = 0;
  G.tipVel = -2.6;
  setState('flying'); sfx.whoosh();
}
function setInterest(f) {
  f.st = 'interest'; f.appA = Math.atan2(f.Y - G.bob.Y, f.X - G.bob.X);
  G.interested = f; G.waitT = 0;
}
function bobDepth() { return dep(G.bob.X, G.bob.Y); }
function suits(sp, d) { return d >= sp.depth[0] - 0.12 && d <= sp.depth[1] + 0.15; }
function forceInterest() {
  const B = G.bob, bd = bobDepth();
  let best = null, bdist = 1e9;
  for (const f of G.fish) {
    if (f.st !== 'hold' && f.st !== 'move' || f.cool > 0 || !suits(f.sp, bd)) continue;
    const d = Math.hypot(f.X - B.X, f.Y - B.Y);
    if (d < 0.55 && d < bdist) { bdist = d; best = f; }
  }
  if (!best) {
    const sp = pickSpecies(s => suits(s, bd));
    const pt = randWater(Math.max(0.03, sp.depth[0] - 0.1), 1, B, 0.3);
    if (!pt) return;
    best = makeFish(sp, pt.X, pt.Y); G.fish.push(best);
  }
  setInterest(best);
}
function spook(f, text) {
  f.st = 'flee'; f.timer = 2.2; f.cool = 8; f.fleeA = Math.atan2(f.Y - G.bob.Y, f.X - G.bob.X);
  G.interested = null; G.waitT = 0; G.bob.under = false;
  banner(text, 1300); sfx.escape(); addRipple(f.X, f.Y, 0.35);
}
function hook(f, boot) {
  const E = entry();
  const r = Math.hypot(G.bob.X - E.X, G.bob.Y - E.Y), th = Math.atan2(G.bob.Y - E.Y, G.bob.X - E.X);
  G.fight = { f, boot: !!boot, r, th, thv: 0, req: f.req, meter: 0, under: 0, surge: 0, nextSurge: rand(1.2, 2.5), ripT: 0, rumT: 0,
    grace: boot ? 3 : 1.8 - 1.6 * f.p, fill: boot ? 0.1 : 0.15 + 0.85 * f.p };
  if (!boot) { f.st = 'hooked'; G.interested = null; }
  G.bob.show = false;
  setState('fight');
  banner(boot ? '뭔가 걸렸다' : '걸렸다!', 1100);
  sfx.splash(0.6); addRipple(G.bob.X, G.bob.Y, 0.9); splash(G.bob.X, G.bob.Y, 12, 0.6);
  rumble(0.9, 0.9, 260);
}
function escapeFish() {
  const F = G.fight, f = F.f;
  if (F.boot) { G.boots.push({ X: f.X, Y: f.Y, a: f.a, len: f.len }); }
  else { f.st = 'flee'; f.timer = 2.5; f.cool = 12; f.fleeA = F.th; }
  G.fight = null; setState('lost');
  banner('놓쳤다...', 1300); sfx.escape(); rumble(1, 0.3, 300);
  addRipple(f.X, f.Y, 0.6);
}
function liftFish() {
  const F = G.fight, f = F.f;
  if (F.boot) { /* 부츠는 이미 목록에서 빠짐 */ } else G.fish.splice(G.fish.indexOf(f), 1);
  G.lift = { f, t: 0, X: f.X, Y: f.Y, boot: F.boot, shown: false };
  G.fight = null; setState('lifting');
  sfx.splash(1.3); addRipple(f.X, f.Y, 1.3); splash(f.X, f.Y, 26 + f.p * 30, 1.2);
  rumble(0.7, 0.9, 350);
  const pts = F.boot ? 0 : Math.round(f.sp.pts * (0.6 + 0.8 * f.sizeN));
  G.score += pts;
  G.catches.push({ name: f.sp.name, cm: f.cm, kg: f.kg, boot: F.boot });
  G.lift.pts = pts;
}

function update(dt) {
  pollInput(dt);
  G.t += dt;
  if (inp.selectPressed) { const on = dbg.style.display !== 'block'; dbg.style.display = on ? 'block' : 'none'; }
  if (dbg.style.display === 'block') updateDebug();
  updateAmbience(dt);
  updateWorld(dt);
  updateCard(dt);
  if (G.mode !== 'play' || G.paused) { UI.handle(); updateRod(dt); return; }
  if (inp.startPressed && G.state !== 'over') { pauseGame(); return; }
  G.stateT += dt;

  if (!['intro', 'over'].includes(G.state)) {
    G.timeLeft -= dt;
    const sec = Math.ceil(G.timeLeft);
    if (sec <= 5 && sec >= 1 && sec !== G.lastBeep) { G.lastBeep = sec; sfx.beep(); }
    if (G.timeLeft <= 0) { G.timeLeft = 0; endGame(); }
  }
  const B = G.bob;
  B.dip = Math.max(0, B.dip - dt * 3);
  switch (G.state) {
    case 'intro':
      if (G.stateT > 0.9) { setState('ready'); banner('시작', 900); }
      break;
    case 'ready':
      if (inp.edgeX && inp.rate < 5) {
        const ns = clamp(G.slot + inp.edgeX, 0, 3);
        if (ns !== G.slot) { G.slot = ns; sfx.tick(); }
      }
      if (inp.actPressed) { setState('charging'); G.chargeT = 0; G.power = 0; }
      break;
    case 'charging':
      G.chargeT += dt;
      G.power = 0.5 - 0.5 * Math.cos(G.chargeT * Math.PI / 1.0);
      if (!inp.act) cast();
      break;
    case 'flying': {
      const c = G.cast; c.t += dt;
      const u = Math.min(1, c.t / c.dur);
      B.X = lerp(c.x0, c.x1, u); B.Y = lerp(c.y0, c.y1, u); B.z = 4 * c.peak * u * (1 - u) + (1 - u) * 0.02;
      if (u >= 1) {
        B.z = 0; B.land = { X: B.X, Y: B.Y }; B.moveT = 0.5;
        addRipple(B.X, B.Y, 0.8); splash(B.X, B.Y, 8, 0.45); sfx.plop();
        setState('waiting'); G.waitT = 0;
      }
      break;
    }
    case 'waiting': updateWaiting(dt); break;
    case 'fight': updateFight(dt); break;
    case 'lifting': {
      const L = G.lift; L.t += dt;
      if (!L.shown && L.t >= 0.3) { L.shown = true; showCard(L.f, L.pts, L.boot); sfx.catch(!L.boot && (L.f.sp.rare || L.f.p > 0.75)); }
      if (L.t < 0.9 && Math.random() < dt * 30) {
        const p = liftScreen(L);
        G.parts.push({ x: p.x + rand(-6, 6) * K, y: p.y + rand(0, 10) * K, z: p.z * 0.6, vx: rand(-15, 15), vy: rand(-5, 5), vz: rand(-30, 10), r: rand(1, 2.2) * K, t: 0, life: 2 });
      }
      if (L.t > 3.3 || (L.t > 1.2 && inp.actPressed)) { hideCard(); G.lift = null; setState('ready'); }
      break;
    }
    case 'lost':
      if (G.stateT > 1.3) setState('ready');
      break;
  }
  updateRod(dt);
  updateHud(false);
}
function updateRod(dt) {
  const target = SLOTS[G.slot] * A;
  G.rodX += (target - G.rodX) * Math.min(1, dt * 7);
  const tb = G.state === 'charging' ? G.power * 0.075 : 0;
  G.tipVel += (-(G.tipBack - tb) * 140 - G.tipVel * 11) * dt;
  G.tipBack += G.tipVel * dt;
}
function updateWaiting(dt) {
  const B = G.bob;
  G.waitT += dt;
  const fl = flow(B.X, B.Y);
  const nx = B.X + fl * 0.22 * dt;
  if (!B.under && dep(nx, B.Y) > 0.03 && Math.abs(nx - B.land.X) < 0.1) B.X = nx;
  if (Math.random() < dt * 0.4) addRipple(B.X, B.Y, 0.08);
  if (inp.steps > 0) {
    const E = entry(), dx = E.X - B.X, dy = E.Y - B.Y, d = Math.hypot(dx, dy);
    const m = Math.min(d, inp.steps * STEP);
    B.X += dx / d * m; B.Y += dy / d * m; B.moveT = 0.6; B.land = { X: B.X, Y: B.Y };
    if (Math.random() < 0.25) addRipple(B.X, B.Y, 0.1);
    for (let i = 0; i < G.boots.length; i++) {
      const b = G.boots[i];
      if (Math.hypot(b.X - B.X, b.Y - B.Y) < 0.035 && !G.interested) {
        G.boots.splice(i, 1);
        const kg = rand(0.6, 1.3);
        hook({ sp: FG.BOOT, cm: rand(25, 31), kg, p: 0.25, sizeN: 0, X: b.X, Y: b.Y, a: b.a, len: b.len, req: 0.6, phase: 0, amp: 0 }, true);
        return;
      }
    }
    if (d - m < 0.03) {
      B.show = false;
      if (G.interested) { G.interested.st = 'hold'; G.interested.cool = 3; G.interested = null; }
      setState('ready'); return;
    }
  }
  B.moveT = Math.max(0, B.moveT - dt);
  const f = G.interested;
  if (!f) {
    const bd = bobDepth(), moving = B.moveT > 0;
    for (const c of G.fish) {
      if ((c.st !== 'hold' && c.st !== 'move') || c.cool > 0 || !suits(c.sp, bd)) continue;
      const d = Math.hypot(c.X - B.X, c.Y - B.Y), sense = (0.13 + c.p * 0.06) * (moving ? 1.35 : 1);
      if (d < sense && Math.random() < dt * 0.4 * (1 - c.p * 0.4) * (moving ? 1.5 : 1)) { setInterest(c); break; }
    }
    if (!G.interested && G.waitT > 6) forceInterest();
    return;
  }
  if (Math.hypot(f.X - B.X, f.Y - B.Y) > 0.6) { f.st = 'hold'; f.cool = 3; G.interested = null; return; }
  if (f.st === 'nibble') {
    if (inp.actPressed) { spook(f, '너무 빨랐어요'); return; }
    if ((f.nt -= dt) <= 0) {
      if (f.nibbles > 0) {
        f.nibbles--; f.nt = rand(0.6, 1.5);
        B.dip = 0.6; addRipple(B.X, B.Y, 0.25); sfx.nibble(); rumble(0, 0.3, 70);
      } else {
        f.st = 'bite'; f.bt = Math.max(0.6, 1.1 - f.p * 0.4);
        B.under = true; B.dip = 1; addRipple(B.X, B.Y, 0.6); sfx.bite(); rumble(0.7, 0.6, 220);
      }
    }
  } else if (f.st === 'bite') {
    if (inp.actPressed || inp.steps > 0) hook(f, false);
    else if ((f.bt -= dt) <= 0) spook(f, '미끼만 먹고 도망갔다');
  }
}
function updateFight(dt) {
  const F = G.fight, f = F.f, E = entry();
  const rps = inp.rate / 8;
  if (!F.boot) {
    if ((F.nextSurge -= dt) <= 0 && F.surge <= 0) {
      F.surge = rand(0.8, 1.6) * (0.6 + f.p); F.nextSurge = rand(2, 4.5) - f.p * 1.2;
      F.thv += rand(-1.2, 1.2); sfx.splash(0.3 + f.p * 0.5);
      if (f.p > 0.3) splash(f.X, f.Y, 6 + f.p * 12, 0.6);
    }
    if (F.surge > 0) F.surge -= dt;
  }
  const surging = F.surge > 0;
  const req = f.req * (surging ? 1.25 : 1);
  F.req = req;
  const pull = req * 8 * STEP * (F.boot ? 0.6 : 1);
  let r = F.r + pull * dt - inp.steps * STEP;
  if (!F.boot) { F.thv += rand(-1, 1) * 2.2 * dt; F.thv *= 1 - dt * 0.8; F.thv = clamp(F.thv, -0.7 - f.p * 0.5, 0.7 + f.p * 0.5); }
  let th = clamp(F.th + F.thv * dt * (surging ? 2 : 1), -Math.PI / 2 - 1.15, -Math.PI / 2 + 1.15);
  r = Math.max(0, r);
  let nX = E.X + Math.cos(th) * r, nY = E.Y + Math.sin(th) * r;
  if (dep(nX, nY) < 0.03) {
    th = F.th; F.thv *= -0.5;
    nX = E.X + Math.cos(th) * r; nY = E.Y + Math.sin(th) * r;
    if (dep(nX, nY) < 0.03) { r = Math.min(r, F.r); nX = E.X + Math.cos(th) * r; nY = E.Y + Math.sin(th) * r; }
  }
  F.r = r; F.th = th; f.X = nX; f.Y = nY;
  f.a = th + Math.sin(G.t * 9) * 0.35 * (surging ? 1.5 : 1);
  f.phase += dt * (surging ? 26 : 16); f.amp = F.boot ? 0 : 0.17;
  if (rps < req) { F.under += dt; if (F.under > F.grace) F.meter += F.fill * (1 - rps / req) * dt * (surging ? 1.3 : 1); }
  else { F.under = 0; F.meter -= 0.6 * dt; }
  F.meter = clamp(F.meter, 0, 1);
  if ((F.ripT -= dt) <= 0) { F.ripT = surging ? 0.18 : 0.45; addRipple(f.X, f.Y, F.boot ? 0.15 : 0.25 + f.p * 0.5 * (surging ? 1.5 : 1)); }
  if ((F.rumT -= dt) <= 0) { F.rumT = 0.15; if (surging || F.meter > 0) rumble(surging ? 0.4 + f.p * 0.4 : 0, clamp(F.meter, 0.1, 1), 140); }
  if (F.meter >= 1) escapeFish();
  else if (F.r < 0.03) liftFish();
}

// ---------- 화면 그리기 ----------
const dbg = $('dbg');
function drawShadows() {
  const s = shc.width / W, k = H * s, sc = H / 800 * s;
  shx.setTransform(1, 0, 0, 1, 0, 0); shx.clearRect(0, 0, shc.width, shc.height);
  for (const b of G.boots) FG.drawFishShadow(shx, b.X * k, b.Y * k, b.a, b.len * sc, 0, 0, FG.BOOT);
  if (G.fight && G.fight.boot) { const f = G.fight.f; FG.drawFishShadow(shx, f.X * k, f.Y * k, f.a, f.len * sc, 0, 0, FG.BOOT); }
  for (const f of G.fish) {
    shx.globalAlpha = f.alpha;
    FG.drawFishShadow(shx, f.X * k, f.Y * k, f.a, f.len * sc, f.phase, f.amp, f.sp);
  }
  shx.globalAlpha = 1;
}
function rodGeom() {
  const tip = tipPos();
  const T = { x: tip.X * H, y: tip.Y * H }, B = { x: (G.rodX + 0.05) * H, y: 1.06 * H };
  let bend = 0, toward = { x: 0, y: -1 };
  if (G.state === 'fight' && G.fight) {
    const f = G.fight.f;
    toward = { x: f.X * H - T.x, y: f.Y * H - T.y }; const l = Math.hypot(toward.x, toward.y) || 1; toward.x /= l; toward.y /= l;
    bend = 0.45 + 0.4 * clamp(inp.rate / 8 / (G.fight.req || 1), 0, 1.2);
  }
  const L = Math.hypot(T.x - B.x, T.y - B.y);
  const Tb = { x: T.x + toward.x * bend * L * 0.06, y: T.y + toward.y * bend * L * 0.06 + bend * L * 0.03 };
  const C = { x: lerp(B.x, T.x, 0.55) + toward.x * bend * L * 0.1, y: lerp(B.y, T.y, 0.55) + toward.y * bend * L * 0.05 };
  return { B, C, T: Tb, L };
}
const qpt = (g, u) => ({ x: (1 - u) * (1 - u) * g.B.x + 2 * (1 - u) * u * g.C.x + u * u * g.T.x, y: (1 - u) * (1 - u) * g.B.y + 2 * (1 - u) * u * g.C.y + u * u * g.T.y });
function drawRod() {
  const g = rodGeom(), N = 26;
  const pts = []; for (let i = 0; i <= N; i++) pts.push(qpt(g, i / N));
  // 그림자 (끝으로 갈수록 높이 떠 있어서 멀리 떨어짐)
  fx.save();
  if ('filter' in fx) fx.filter = `blur(${3 * K}px)`;
  fx.strokeStyle = 'rgba(0,0,0,.32)'; fx.lineCap = 'round';
  for (let i = 0; i < N; i++) {
    const u = i / N, o = (0.25 + u) * 0.05 * H;
    fx.lineWidth = lerp(12, 2.5, u) * K;
    fx.beginPath(); fx.moveTo(pts[i].x + o * 0.6, pts[i].y + o * 0.4); fx.lineTo(pts[i + 1].x + o * 0.6, pts[i + 1].y + o * 0.4); fx.stroke();
  }
  fx.restore();
  // 릴
  const ru = 0.24, rp = qpt(g, ru), rp2 = qpt(g, ru + 0.02);
  let ax = rp2.x - rp.x, ay = rp2.y - rp.y; const al = Math.hypot(ax, ay) || 1; ax /= al; ay /= al;
  const nx = -ay, ny = ax;
  fx.save(); fx.translate(rp.x, rp.y); fx.rotate(Math.atan2(ay, ax));
  const sw = 34 * K, sh = 24 * K;
  fx.fillStyle = 'rgba(0,0,0,.35)'; fx.beginPath(); fx.ellipse(6 * K, 10 * K, sw * 0.7, sh * 0.8, 0, 0, TAU); fx.fill();
  const bg = fx.createLinearGradient(0, -sh, 0, sh); bg.addColorStop(0, '#5b6168'); bg.addColorStop(0.5, '#23272b'); bg.addColorStop(1, '#0e1012');
  fx.fillStyle = bg; fx.beginPath(); fx.ellipse(-2 * K, sh * 0.25, sw * 0.55, sh * 0.75, 0, 0, TAU); fx.fill();
  const sg = fx.createLinearGradient(0, -sh * 0.9, 0, sh * 0.2);
  sg.addColorStop(0, '#e9e3cf'); sg.addColorStop(0.45, '#b9a879'); sg.addColorStop(1, '#5b4f33');
  fx.fillStyle = sg; fx.beginPath(); fx.roundRect ? fx.roundRect(sw * 0.1, -sh * 0.95, sw * 0.75, sh * 1.1, 4 * K) : fx.rect(sw * 0.1, -sh * 0.95, sw * 0.75, sh * 1.1); fx.fill();
  fx.strokeStyle = 'rgba(255,255,255,.35)'; fx.lineWidth = 0.6;
  for (let i = 0; i < 9; i++) { const x = sw * 0.15 + i * sw * 0.075; fx.beginPath(); fx.moveTo(x, -sh * 0.85); fx.lineTo(x, sh * 0.05); fx.stroke(); }
  // 손잡이 (스틱을 돌리면 같이 돈다)
  const ra = G.reelAngle, arm = 16 * K, kx = Math.cos(ra) * arm, depth = Math.sin(ra);
  fx.strokeStyle = '#2a2d31'; fx.lineWidth = 3.5 * K; fx.lineCap = 'round';
  fx.beginPath(); fx.moveTo(-2 * K, sh * 0.95); fx.lineTo(-2 * K + kx, sh * 1.05 + 4 * K); fx.stroke();
  const kr = (5 + depth * 1.6) * K;
  const kg = fx.createRadialGradient(-2 * K + kx - kr * 0.3, sh * 1.05 + 4 * K - kr * 0.3, 1, -2 * K + kx, sh * 1.05 + 4 * K, kr);
  kg.addColorStop(0, '#6d5a3c'); kg.addColorStop(1, '#2a2016');
  fx.fillStyle = kg; fx.beginPath(); fx.arc(-2 * K + kx, sh * 1.05 + 4 * K, kr, 0, TAU); fx.fill();
  fx.restore();
  // 손잡이(코르크)와 대
  fx.lineCap = 'round';
  const wAt = u => u < 0.2 ? 20 * K : lerp(12, 3, (u - 0.2) / 0.8) * K;
  for (let i = 0; i < N; i++) {
    const u = i / N, p = pts[i], q = pts[i + 1];
    fx.strokeStyle = u < 0.2 ? '#9c7646' : '#14181b'; fx.lineWidth = wAt(u);
    fx.beginPath(); fx.moveTo(p.x, p.y); fx.lineTo(q.x, q.y); fx.stroke();
  }
  for (let i = 0; i < N; i++) {
    const u = i / N, p = pts[i], q = pts[i + 1], w = wAt(u), o = w * 0.22;
    fx.strokeStyle = u < 0.2 ? 'rgba(236,206,150,.45)' : 'rgba(170,190,205,.5)'; fx.lineWidth = w * 0.25;
    fx.beginPath(); fx.moveTo(p.x - o, p.y - o * 0.3); fx.lineTo(q.x - o, q.y - o * 0.3); fx.stroke();
  }
  for (let i = 0; i < 26; i++) { const u = (i * 0.618) % 1 * 0.2, p = qpt(g, u); fx.fillStyle = 'rgba(70,45,20,.55)'; fx.fillRect(p.x + ((i * 7) % 11 - 5) * K, p.y, 1.4 * K, 1.4 * K); }
  // 가이드(줄 고리)
  for (const u of [0.42, 0.56, 0.68, 0.78, 0.86, 0.93, 0.995]) {
    const p = qpt(g, u), r = lerp(7, 2.5, (u - 0.4) / 0.6) * K;
    fx.strokeStyle = '#c9cdd1'; fx.lineWidth = Math.max(1, 1.6 * K);
    fx.beginPath(); fx.arc(p.x - r * 0.9, p.y, r, 0, TAU); fx.stroke();
    fx.fillStyle = '#7a8086'; fx.fillRect(p.x - r * 0.4, p.y - 1, r * 0.8, 2);
  }
  return g;
}
function lineColor() {
  const F = G.fight;
  if (G.state === 'fight' && F && F.meter > 0) {
    const freq = 1.5 + 15 * F.meter;
    return Math.sin(G.t * TAU * freq) > 0 ? 'red' : 'white';
  }
  return 'white';
}
function drawLine(g) {
  let end = null, bow = 0;
  const B = G.bob;
  if (G.state === 'fight' && G.fight) { const f = G.fight.f; end = { x: f.X * H, y: f.Y * H }; }
  else if (B.show) { end = { x: B.X * H, y: (B.Y - B.z * 0.9) * H }; bow = G.state === 'waiting' ? 1 : 0.2; }
  else if (G.state === 'lifting' && G.lift) { const p = liftScreen(G.lift); end = { x: p.x, y: p.y - p.z }; }
  else if (G.state === 'ready' || G.state === 'charging' || G.state === 'intro') {
    end = { x: g.T.x + 2 * K, y: g.T.y + 26 * K };
  }
  if (!end) return;
  const T = g.T;
  const mx = (T.x + end.x) / 2 + bow * Math.min(60, Math.abs(end.y - T.y) * 0.12) * K, my = (T.y + end.y) / 2;
  const col = lineColor();
  fx.save();
  fx.strokeStyle = 'rgba(0,0,0,.18)'; fx.lineWidth = 1.5 * K;
  fx.beginPath(); fx.moveTo(T.x + 0.04 * H, T.y + 0.03 * H); fx.quadraticCurveTo(mx + 6 * K, my + 8 * K, end.x + 3 * K, end.y + 4 * K); fx.stroke();
  if (col === 'red') { fx.shadowColor = 'rgba(255,40,20,.9)'; fx.shadowBlur = 8 * K; fx.strokeStyle = '#ff2a18'; fx.lineWidth = 2.4 * K; }
  else { fx.strokeStyle = 'rgba(236,240,234,.82)'; fx.lineWidth = 1.2 * K; }
  fx.beginPath(); fx.moveTo(T.x, T.y); fx.quadraticCurveTo(mx, my, end.x, end.y); fx.stroke();
  fx.restore();
  if (G.state === 'ready' || G.state === 'charging' || G.state === 'intro') drawBobber(end.x, end.y, 1, 0, false, 0.4);
}
function drawBobber(x, y, scale, dip, under, shadowOff) {
  const r = 5.5 * K * scale * (1 - dip * 0.35);
  if (under) {
    fx.fillStyle = 'rgba(160,40,20,.35)'; fx.beginPath(); fx.arc(x, y, r * 0.8, 0, TAU); fx.fill();
    return;
  }
  fx.fillStyle = 'rgba(0,0,0,.28)'; fx.beginPath(); fx.ellipse(x + r * (0.5 + shadowOff * 10), y + r * (0.6 + shadowOff * 14), r * 1.05, r * 0.9, 0, 0, TAU); fx.fill();
  if (shadowOff === 0) { fx.strokeStyle = 'rgba(255,255,255,.35)'; fx.lineWidth = 1; fx.beginPath(); fx.arc(x, y, r * 1.6, 0, TAU); fx.stroke(); }
  const gw = fx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
  gw.addColorStop(0, '#ffffff'); gw.addColorStop(1, '#b9bdb8');
  fx.fillStyle = gw; fx.beginPath(); fx.arc(x, y, r, 0, TAU); fx.fill();
  const gr = fx.createRadialGradient(x - r * 0.25, y - r * 0.25, r * 0.05, x, y, r * 0.65);
  gr.addColorStop(0, '#ff9a6a'); gr.addColorStop(0.6, '#ff4a1c'); gr.addColorStop(1, '#a8240c');
  fx.fillStyle = gr; fx.beginPath(); fx.arc(x, y, r * 0.64, 0, TAU); fx.fill();
  fx.fillStyle = '#111'; fx.beginPath(); fx.arc(x, y, r * 0.16, 0, TAU); fx.fill();
  fx.fillStyle = 'rgba(255,255,255,.85)'; fx.beginPath(); fx.arc(x - r * 0.38, y - r * 0.38, r * 0.18, 0, TAU); fx.fill();
}
function liftScreen(L) {
  const u = Math.min(1, L.t / 0.6), e = 1 - Math.pow(1 - u, 3);
  const g = rodGeom();
  const x = lerp(L.X * H, g.T.x, e * 0.6), y = lerp(L.Y * H, g.T.y + 60 * K, e * 0.6);
  return { x, y, z: e * 70 * K };
}
function drawLift() {
  const L = G.lift; if (!L || L.t > 3.4) return;
  const p = liftScreen(L), f = L.f;
  const len = f.len * H / 800 * 1.15 * (1 + Math.min(1, L.t / 0.6) * 0.25);
  const sw = Math.sin(G.t * 5) * 0.25;
  fx.save();
  fx.fillStyle = 'rgba(0,0,0,.25)';
  if ('filter' in fx) fx.filter = `blur(${4 * K}px)`;
  fx.beginPath(); fx.ellipse(p.x + p.z * 0.5, p.y + p.z * 0.35 + len * 0.4, len * 0.18, len * 0.45, sw, 0, TAU); fx.fill();
  fx.restore();
  fx.save();
  fx.translate(p.x, p.y - p.z);
  fx.rotate(-Math.PI / 2 + sw);
  fx.translate(-len * 0.42, 0);
  FG.drawRealFish(fx, f.sp, len, G.t * 1.4, 0.07);
  fx.restore();
}
function drawLeaves() {
  for (const l of G.leaves) {
    const x = l.X * H, y = l.Y * H, s = l.s * K;
    fx.save(); fx.globalAlpha = 0.25;
    FG.drawLeaf(fx, x + 3 * K, y + 5 * K, s, l.a, [0, 0, 0], 1);
    fx.restore();
    FG.drawLeaf(fx, x, y, s, l.a, l.c, 0.95);
  }
}
function drawSpecks() {
  for (const s of G.specks) {
    const a = Math.min(1, s.t / 0.4, (s.life - s.t) / 0.6) * 0.75;
    if (a <= 0 || dep(s.X, s.Y) < 0.02) continue;
    fx.fillStyle = `rgba(240,248,245,${a})`;
    fx.beginPath(); fx.arc(s.X * H, s.Y * H, s.r * K, 0, TAU); fx.fill();
  }
}
function drawParticles() {
  for (const p of G.parts) {
    const a = clamp(1 - p.t / 1.2, 0, 1);
    fx.fillStyle = `rgba(0,0,0,${0.12 * a})`; fx.beginPath(); fx.arc(p.x + p.z * 0.3, p.y + p.z * 0.2, p.r, 0, TAU); fx.fill();
    fx.fillStyle = `rgba(225,240,245,${0.9 * a})`; fx.beginPath(); fx.arc(p.x, p.y - p.z, p.r, 0, TAU); fx.fill();
    fx.fillStyle = `rgba(255,255,255,${a})`; fx.beginPath(); fx.arc(p.x - p.r * 0.3, p.y - p.z - p.r * 0.3, p.r * 0.35, 0, TAU); fx.fill();
  }
}
let frameAcc = 0, frameN = 0;
function render(dt) {
  drawShadows();
  const rips = G.ripples.map(r => ({ u: r.X / A, v: r.Y, age: r.age, amp: r.amp }));
  R.render(G.t, A, shc, rips, G.mode === 'menu' ? 0.12 : G.paused ? 0.35 : 0);
  fx.setTransform(DPR, 0, 0, DPR, 0, 0);
  fx.clearRect(0, 0, W, H);
  drawSpecks();
  drawLeaves();
  if (G.mode === 'play' && G.state !== 'over') {
    const g = rodGeom();
    drawLine(g);
    const B = G.bob;
    if (B.show && G.state !== 'fight') drawBobber(B.X * H, (B.Y - B.z * 0.9) * H, 1 + B.z * 4, B.dip, B.under, B.z);
    drawLift();
    drawRod();
  }
  drawParticles();
  drawCardFish();
  // 느리면 물 해상도를 낮춤
  frameAcc += dt; frameN++;
  if (frameN >= 90) {
    if (frameAcc / frameN > 1 / 38 && quality > 0.5) { quality = Math.max(0.5, quality - 0.15); R.resize(W, H, glScale()); }
    frameAcc = 0; frameN = 0;
  }
}

// ---------- 잡은 물고기 정보창 ----------
const card = { el: $('card'), c: $('cardc'), on: false, vis: 0, f: null, t: 0 };
card.ctx = card.c.getContext('2d');
function showCard(f, pts, boot) {
  card.f = f; card.t = 0; card.on = true; card.vis = 4;
  $('c-name').textContent = f.sp.name;
  $('c-w').textContent = fmtW(f.kg);
  $('c-l').textContent = `${f.cm.toFixed(1)} cm`;
  $('c-pts').textContent = boot ? '쓸모없는 부츠... 0점' : (f.sp.rare ? `귀한 물고기!  +${pts}점` : `+${pts}점`);
  const r = card.c.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1);
  card.c.width = Math.round((r.width || 390) * d); card.c.height = Math.round((r.height || 190) * d); card.d = d;
  card.el.classList.add('show');
}
function hideCard(now) { card.el.classList.remove('show'); card.on = false; if (now) card.vis = 0; }
function updateCard(dt) { if (card.vis > 0) { card.vis -= dt; card.t += dt; } }
function drawCardFish() {
  if (card.vis <= 0 || !card.f) return;
  const g = card.ctx, d = card.d || 1, w = card.c.width / d, h = card.c.height / d, f = card.f;
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, card.c.width, card.c.height);
  g.setTransform(d, 0, 0, d, 0, 0);
  if (f.sp.boot) { g.translate(w / 2, h / 2 + 6); FG.drawRealFish(g, f.sp, h * 0.72, card.t); return; }
  const len = Math.min(w * 0.8, clamp(80 + f.cm * 4.2, 110, 330));
  g.translate(w / 2 + len * 0.08, h / 2 + Math.sin(card.t * 2.2) * 3);
  g.scale(-1, 1); // 머리가 왼쪽
  g.rotate(Math.sin(card.t * 1.6) * 0.04);
  FG.drawRealFish(g, f.sp, len, card.t, 0.045);
}

// ---------- HUD ----------
const hud = { score: $('h-score'), count: $('h-count'), time: $('h-time'), timer: $('hud-timer'), slots: [...document.querySelectorAll('#h-slots i')],
  reel: $('reel'), fill: document.querySelector('#reel .fill'), mark: document.querySelector('#reel .mark'), rv: $('reel-val'), need: $('reel-need'), hint: $('hint') };
const last = {};
const setT = (el, key, v) => { if (last[key] !== v) { last[key] = v; el.textContent = v; } };
function hintText() {
  const f = G.interested;
  switch (G.state) {
    case 'intro': return '';
    case 'ready': return '버튼을 꾹 눌렀다 떼면 던지기   ·   스틱 왼쪽/오른쪽: 자리 옮기기';
    case 'charging': return `떼면 던집니다   힘 ${Math.round(G.power * 100)}%`;
    case 'flying': return '';
    case 'waiting':
      if (f && f.st === 'bite') return '지금! 버튼을 눌러요!';
      if (f && f.st === 'nibble') return '톡톡... 아직 참아요';
      return '찌를 지켜보세요   ·   스틱을 돌리면 줄이 감겨요';
    case 'fight':
      if (G.fight.meter > 0) return '더 빨리 돌려요! 놓치겠어요!';
      return G.fight.boot ? '무거워요... 계속 돌려서 감아요' : '스틱을 빙글빙글 돌려서 감아요!';
    case 'lifting': return '';
    case 'lost': return '';
  }
  return '';
}
function updateHud(force) {
  setT(hud.score, 'score', String(G.score));
  setT(hud.count, 'count', `${G.catches.filter(c => !c.boot).length}마리`);
  setT(hud.time, 'time', fmtTime(G.timeLeft));
  hud.timer.classList.toggle('warn', G.timeLeft <= 10 && G.mode === 'play');
  hud.slots.forEach((el, i) => el.classList.toggle('on', i === G.slot));
  const h = hintText();
  setT(hud.hint, 'hint', h);
  hud.hint.classList.toggle('alert', !!(G.interested && G.interested.st === 'bite') || !!(G.fight && G.fight.meter > 0.3));
  const fight = G.state === 'fight' && G.fight;
  hud.reel.classList.toggle('show', !!fight);
  if (fight) {
    const rps = inp.rate / 8, MAX = 3.5, req = G.fight.req;
    hud.fill.style.width = `${Math.min(1, rps / MAX) * 100}%`;
    hud.fill.classList.toggle('low', rps < req);
    hud.mark.style.left = `${Math.min(1, req / MAX) * 100}%`;
    setT(hud.rv, 'rv', `${rps.toFixed(1)} 바퀴/초`);
    setT(hud.need, 'need', `흰 선보다 빠르게 돌리세요 (${req.toFixed(1)} 바퀴/초 이상)`);
  }
}
let bannerTO = 0;
function banner(text, ms) {
  const b = $('banner'); b.textContent = text; b.classList.add('show');
  clearTimeout(bannerTO); bannerTO = setTimeout(() => b.classList.remove('show'), ms);
}

// ---------- 메뉴 화면 ----------
const UI = { cur: null, items: [], idx: 0 };
UI.show = function (id) {
  const next = id ? $(id) : null;
  if (UI.cur === next) return;
  if (UI.cur) { const old = UI.cur; old.classList.remove('active'); old.classList.add('leave'); setTimeout(() => old.classList.remove('leave'), 700); }
  UI.cur = next;
  if (next) {
    if (id === 'scr-set') renderSettings();
    if (id === 'scr-main') updateMainInfo();
    next.classList.add('active');
    UI.items = [...next.querySelectorAll('[data-nav]')];
    UI.setFocus(0);
  }
};
UI.setFocus = function (i) {
  if (!UI.items.length) return;
  UI.idx = (i + UI.items.length) % UI.items.length;
  UI.items.forEach((el, k) => el.classList.toggle('focus', k === UI.idx));
};
UI.handle = function () {
  if (!UI.cur) return;
  if (inp.navY && UI.cur.id === 'scr-how') { UI.cur.querySelector('.panel').scrollBy({ top: inp.navY * 140, behavior: 'smooth' }); }
  else if (inp.navY) { UI.setFocus(UI.idx + inp.navY); sfx.tick(); }
  const el = UI.items[UI.idx];
  if (inp.navX && el && el.dataset.key) changeSetting(el.dataset.key, inp.navX, false);
  if (inp.actPressed && el) { if (el.dataset.key) changeSetting(el.dataset.key, 1, true); else doAct(el.dataset.act); }
  if (inp.startPressed) {
    if (UI.cur.id === 'scr-pause') resumeGame();
    else if (UI.cur.id === 'scr-how' || UI.cur.id === 'scr-set') { UI.show('scr-main'); sfx.tick(); }
  }
};
function doAct(act) {
  sfx.select();
  switch (act) {
    case 'play': case 'restart': startGame(); break;
    case 'how': UI.show('scr-how'); break;
    case 'set': UI.show('scr-set'); break;
    case 'back': UI.show('scr-main'); break;
    case 'resume': resumeGame(); break;
    case 'home': goHome(); break;
  }
}
const OPTS = {
  time: TIME_OPTS,
  unit: [['kg', 'kg'], ['g', 'g']],
  sound: [[true, '켜기'], [false, '끄기']],
  vibe: [[true, '켜기'], [false, '끄기']],
};
const keyOf = { time: 'timeMode', unit: 'unit', sound: 'sound', vibe: 'vibe' };
function changeSetting(key, dir, cycle) {
  if (key === 'custom') {
    S.custom = clamp(S.custom + (cycle ? 10 : dir * 10), 10, 3600); S.timeMode = 'custom';
  } else {
    const opts = OPTS[key], k = keyOf[key];
    let i = opts.findIndex(o => o[0] === S[k]);
    i = cycle ? (i + 1) % opts.length : clamp(i + dir, 0, opts.length - 1);
    S[k] = opts[i][0];
  }
  if (key === 'sound') setSoundOn();
  saveS(); renderSettings(); sfx.tick();
}
function renderSettings() {
  for (const box of document.querySelectorAll('[data-opts]')) {
    const key = box.dataset.opts, k = keyOf[key];
    if (!box.children.length) {
      for (const [v, label] of OPTS[key]) {
        const c = document.createElement('span'); c.className = 'chip'; c.textContent = label; c.dataset.v = String(v);
        c.addEventListener('click', () => { S[k] = v; if (key === 'sound') setSoundOn(); saveS(); renderSettings(); sfx.tick(); });
        box.appendChild(c);
      }
    }
    for (const c of box.children) c.classList.toggle('on', c.dataset.v === String(S[k]));
  }
  $('custom-val').textContent = fmtTime(S.custom);
  document.querySelector('[data-key="custom"]').classList.toggle('disabled', S.timeMode !== 'custom');
}
document.querySelectorAll('.sb').forEach(b => b.addEventListener('click', e => { initAudio(); changeSetting('custom', +b.dataset.step, false); e.currentTarget.blur(); }));
document.querySelectorAll('[data-nav]').forEach(el => {
  el.setAttribute('tabindex', '-1');
  el.addEventListener('mouseenter', () => { const i = UI.items.indexOf(el); if (i >= 0 && i !== UI.idx) UI.setFocus(i); });
  if (el.dataset.act) el.addEventListener('click', e => { initAudio(); e.currentTarget.blur(); doAct(el.dataset.act); });
});
function updateMainInfo() { $('m-time').textContent = `제한 시간 ${timeLabel()}`; updatePadInfo(); }
function updatePadInfo() {
  const gps = navigator.getGamepads ? [...navigator.getGamepads()].filter(p => p && p.connected) : [];
  $('m-pad').textContent = gps.length ? `컨트롤러 연결됨: ${gps[0].id.slice(0, 50)}   ·   스틱 위/아래로 고르고 버튼으로 결정`
    : '컨트롤러가 안 보이면 버튼을 한 번 눌러 주세요   ·   키보드: 방향키와 Space';
}
function updateDebug() {
  let s = '[입력 확인]  SELECT 또는 ` 키로 닫기\n';
  if (!inp.pads.length) s += '게임패드 없음 - 컨트롤러 버튼을 한 번 눌러 보세요\n';
  for (const p of inp.pads) {
    s += `#${p.index} ${p.id}\n  매핑: ${p.mapping || '(없음)'}\n`;
    s += '  축: ' + p.axes.map((v, i) => `${i}:${v.toFixed(2)}`).join(' ') + '\n';
    s += '  눌린 버튼: ' + (p.buttons.map((b, i) => b.pressed ? i : null).filter(v => v !== null).join(', ') || '-') + '\n';
  }
  const names = ['위', '오른쪽 위', '오른쪽', '오른쪽 아래', '아래', '왼쪽 아래', '왼쪽', '왼쪽 위'];
  s += `스틱 방향: ${inp.dir >= 0 ? names[inp.dir] : '가운데'}   회전: ${(inp.rate / 8).toFixed(2)} 바퀴/초   버튼: ${inp.act ? '누름' : '-'}`;
  dbg.textContent = s;
}

// ---------- 시작 ----------
function layout() {
  W = innerWidth; H = innerHeight; DPR = Math.min(2, devicePixelRatio || 1); A = W / H; K = clamp(H / 800, 0.6, 1.6);
  fxc.width = Math.round(W * DPR); fxc.height = Math.round(H * DPR);
  shc.width = Math.max(2, Math.round(W * 0.75)); shc.height = Math.max(2, Math.round(H * 0.75));
  R.resize(W, H, glScale());
  FG.genTerrain(A);
  const bw = Math.round(clamp(W * Math.min(DPR, 1.5), 900, 2200)), bh = Math.round(bw / A);
  const dw = 480, dh = Math.max(2, Math.round(480 / A));
  R.setTextures(FG.genBed(bw, bh), FG.genDepthTex(dw, dh));
  if (R.invalidate2d) R.invalidate2d();
  initWorld();
  G.rodX = SLOTS[G.slot] * A;
  if (G.mode === 'play' && !['over', 'intro'].includes(G.state)) {
    G.fight = null; G.lift = null; G.bob.show = false; hideCard(true); setState('ready');
  }
}
let resizeTO = 0, lastSize = '';
addEventListener('resize', () => {
  clearTimeout(resizeTO);
  resizeTO = setTimeout(() => { const s = `${innerWidth}x${innerHeight}`; if (s !== lastSize) { lastSize = s; layout(); } }, 300);
});
let lastT = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
  requestAnimationFrame(frame);
  try { update(dt); render(dt); } catch (e) { console.error(e); }
}
requestAnimationFrame(() => setTimeout(() => {
  lastSize = `${innerWidth}x${innerHeight}`;
  layout();
  UI.show('scr-main');
  $('loading').classList.add('done');
  lastT = performance.now();
  requestAnimationFrame(frame);
}, 30));
window.__fishing = { G, inp, S, UI };
})();
