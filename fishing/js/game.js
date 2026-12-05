'use strict';
// 계곡 낚시 — 게임 진행, 입력(아케이드 스틱), 소리, 화면
(() => {
const FG = window.FG;
const { clamp, lerp, TAU } = FG;
const rand = (a, b) => a + Math.random() * (b - a);
const angDiff = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
const $ = id => document.getElementById(id);

// ---------- 설정과 내 기록 ----------
const SKEY = 'kjm-valley-settings-v1', PKEY = 'kjm-valley-profile-v1';
const loadJ = k => { try { return JSON.parse(localStorage.getItem(k)) || {}; } catch (e) { return {}; } };
const S = Object.assign({ unit: 'kg', sound: true, vibe: true, name: '', named: false, fb: '', ctrl: 'auto' }, loadJ(SKEY));
delete S.server;
const saveS = () => { try { localStorage.setItem(SKEY, JSON.stringify(S)); } catch (e) { /* 저장 불가 */ } };
const rid = () => Array.from({ length: 16 }, () => '0123456789abcdef'[Math.floor(Math.random() * 16)]).join('');
// money 보유 금액, earned 누적 수익(랭킹), best 혼자 모드 한 판 최고, rod 쓰는 낚싯대, owned 가진 낚싯대
const P = Object.assign({ id: '', money: 0, earned: 0, best: 0, wins: 0, duels: 0, rod: 0, owned: [0] }, loadJ(PKEY));
if (!P.id) P.id = rid();
// 랜덤 이름 (이름 정하기 화면에서 주사위)
const NAME_A = ['느긋한', '번개', '조용한', '용감한', '졸린', '행운의', '은빛', '새벽', '대물', '전설의', '꼼꼼한', '씩씩한'];
const NAME_B = ['쏘가리', '낚시꾼', '수달', '물총새', '피라미', '꺽지', '왜가리', '산천어', '붕어', '메기', '은어', '가물치'];
const randName = () => NAME_A[Math.floor(Math.random() * NAME_A.length)] + NAME_B[Math.floor(Math.random() * NAME_B.length)] + Math.floor(Math.random() * 90 + 10);
if (!S.name) S.name = randName();
const saveP = () => { try { localStorage.setItem(PKEY, JSON.stringify(P)); } catch (e) { /* 저장 불가 */ } };
saveP(); saveS();
const cleanName = v => String(v || '').replace(/[<>&"'`\\]/g, '').trim().slice(0, 12);
const fmtW = kg => S.unit === 'g' ? `${Math.round(kg * 1000).toLocaleString('ko-KR')} g` : `${kg < 1 ? kg.toFixed(3) : kg.toFixed(2)} kg`;
// 자세한 무게/길이 (정보창)
const fmtWd = kg => kg < 1 ? [`${Math.round(kg * 1000).toLocaleString('ko-KR')} g`, `${kg.toFixed(3)} kg`] : [`${kg.toFixed(3)} kg`, `${Math.round(kg * 1000).toLocaleString('ko-KR')} g`];
const fmtWon = n => `${Math.round(n).toLocaleString('ko-KR')}원`;
// 낚싯대 (가격은 실제 시중 가격대)
// reel: 필요한 릴 감기 속도를 줄임, hold: 놓치는 속도를 줄임, luck: 큰 물고기·귀한 물고기, cast: 던지는 거리
const RODS = [
  { name: '대나무 낚싯대', price: 15000, note: '처음 받은 기본 대', reel: 0, hold: 0, luck: 0, cast: 0, col: '#9a7440' },
  { name: '글라스 민장대 3.6m', price: 38000, note: '가볍고 튼튼한 입문용', reel: 0.1, hold: 0.1, luck: 0.1, cast: 0.08, col: '#2f6f55' },
  { name: '카본 계류대 4.5m', price: 129000, note: '계곡 전용, 손맛이 좋아요', reel: 0.2, hold: 0.2, luck: 0.22, cast: 0.15, col: '#2a2d31' },
  { name: '스피닝 루어 세트', price: 289000, note: '릴이 달려 큰 고기도 거뜬', reel: 0.3, hold: 0.3, luck: 0.36, cast: 0.25, col: '#1d4d86' },
  { name: '고탄성 카본 루어 세트', price: 690000, note: '대물 쏘가리용 고급 장비', reel: 0.4, hold: 0.42, luck: 0.52, cast: 0.3, col: '#7a1f2b' },
  { name: '수제 명품 계류대', price: 1580000, note: '장인이 만든 한정품', reel: 0.5, hold: 0.55, luck: 0.7, cast: 0.35, col: '#5e3d12' },
];
const ROD = () => RODS[P.rod] || RODS[0];

// ---------- 캔버스 ----------
const R = FG.GLR;
R.init($('gl'));
const fxc = $('fx'), fx = fxc.getContext('2d');
const shc = document.createElement('canvas'), shx = shc.getContext('2d');
let W = 0, H = 0, DPR = 1, K = 1, quality = 1;
const A = FG.WW; // 세계: X 0..A (하류 방향), Y 0..1 (먼 쪽 → 가까운 쪽), Z 위
const dep = (X, Y) => FG.depthAt(X / A, Y);
const flow = (X, Y) => FG.flowAt(X / A, Y);
const ROD_X = A / 2 + 0.08; // 낚싯대 끝의 기본 자리 (오른손잡이처럼 가운데보다 조금 오른쪽에서 들고 있음)
const TIP_Y = 0.73, TIP_Z = 0.13, ENTRY_Y = 0.72, STEP = 0.007, FISH_N = 14;
const glScale = () => Math.min(DPR, 1.5) * quality;

// ---------- 카메라 (물가에 서서 비스듬히 내려다봄) ----------
const CAM = { X: A / 2, Y: 1.2, Z: 0.55, pitch: 38 * Math.PI / 180, fov: 50 * Math.PI / 180 };
CAM.fw = [0, -Math.cos(CAM.pitch), -Math.sin(CAM.pitch)];
CAM.up = [0, -Math.sin(CAM.pitch), Math.cos(CAM.pitch)];
CAM.fn0 = CAM.fn = 0.5 / Math.tan(CAM.fov / 2);
// 세계 좌표 → 화면 (CSS 픽셀). s = 그 자리에서 세계 1단위의 픽셀 수
function project(X, Y, Z = 0) {
  const dx = X - CAM.X, dy = Y - CAM.Y, dz = Z - CAM.Z;
  const zc = Math.max(0.05, dy * CAM.fw[1] + dz * CAM.fw[2]), yc = dy * CAM.up[1] + dz * CAM.up[2];
  const s = CAM.fn * H / zc;
  return { x: W / 2 + dx * s, y: H / 2 - yc * s, s, zc };
}
// 물 위 한 점에서 바닥면이 세로로 눌려 보이는 비율
const squash = Y => { const dy = CAM.Y - Y; return CAM.Z / Math.hypot(dy, CAM.Z); };
const onScreen = (X, Y, m = 0) => { const p = project(X, Y); return p.x > m && p.x < W - m && p.y > m && p.y < H - m; };
const SUN = [-FG.LIGHT[0] / FG.LIGHT[2], -FG.LIGHT[1] / FG.LIGHT[2]];
// 큰 바위 뒤에 가려지는지 (바위 깊이 지도로 확인)
let rockL = null;
function hidden(p) {
  if (!rockL || !rockL.zbuf) return false;
  const x = Math.floor((0.5 + (p.x / W - 0.5) * rockL.cx) * rockL.w), y = Math.floor((0.5 + (p.y / H - 0.5) * rockL.cy) * rockL.h);
  if (x < 0 || y < 0 || x >= rockL.w || y >= rockL.h) return false;
  return rockL.zbuf[y * rockL.w + x] < p.zc - 0.004;
}
const FS = 1.35; // 물고기를 조금 크게 보이게 // 높이 Z인 물체의 그림자가 땅에서 밀리는 방향 (Z당)

// ---------- 상태 ----------
const G = {
  mode: 'menu', state: 'idle', paused: false, t: 0,
  rodX: ROD_X, rodAz: -0.28, tipBack: 0, tipVel: 0, reelAngle: 0, raise: 0, timeScale: 1,
  aim: { X: ROD_X, Y: 0.4 }, aimT: 0, aimArm: false, aimPtr: false,
  bendV: [0, 0, -0.08], bendVel: [0, 0, 0], tip3: null,
  bob: { X: 0, Y: 0, z: 0, dip: 0, under: false, show: false, moveT: 0, land: null },
  fish: [], boots: [], leaves: [], specks: [], ripples: [], parts: [], striders: [], fall: [],
  interested: null, waitT: 0, fight: null, lift: null, cast: null, lostT: 0,
  money: 0, oppMoney: 0, kind: 'solo', duel: null, net: null, catches: [], timeLeft: 0, lastBeep: 99, stateT: 0,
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
  slow() { noise(1.9, 0.14, 'bandpass', 900, 150, 0, 1.3); tone(92, 1.7, 'sine', 0.13, 52); },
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
let prevAct = false, prevStart = false, prevSelect = false, wheelAcc = 0, mouseDown = false, gest = null, touchAct = false, touchTap = false;
const rep = { x: { v: 0, t: 0 }, y: { v: 0, t: 0 } };
addEventListener('keydown', e => {
  if (e.target && e.target.tagName === 'INPUT') { if (e.key === 'Enter' || e.key === 'Escape') e.target.blur(); return; }
  initAudio();
  if (['Space', 'Enter', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
  keys.add(e.code);
});
addEventListener('keyup', e => keys.delete(e.code));
// PC 버전 (윈도우 프로그램): F11 = 전체 화면 (브라우저에서는 브라우저가 알아서 함)
addEventListener('keydown', e => {
  const N = window.Neutralino;
  if (e.code !== 'F11' || !N || !N.window) return;
  e.preventDefault();
  N.window.isFullScreen().then(f => f ? N.window.exitFullScreen() : N.window.setFullScreen()).catch(() => {});
});
addEventListener('blur', () => { keys.clear(); mouseDown = false; });
addEventListener('wheel', e => { if (G.mode === 'play') { e.preventDefault(); if (e.deltaY) wheelAcc += clamp(Math.abs(e.deltaY) / 50, 1, 4); } }, { passive: false });
const gStart = (x, y) => {
  initAudio();
  // 던지기 전: 물 위를 누르고 끌어서 던질 곳을 정하고, 떼면 던짐
  if (G.mode === 'play' && !G.paused && (G.state === 'ready' || G.state === 'aiming')) {
    const p = screenToWater(x, y);
    if (p) { G.aimPtr = true; Object.assign(G.aim, p); aimClamp(G.aim); setState('aiming'); G.aimT = 1; sfx.tick(); return; }
  }
  mouseDown = true; gest = { x, y, h: null, acc: 0 };
};
const gEnd = () => {
  mouseDown = false;
  if (G.aimPtr) { G.aimPtr = false; if (G.mode === 'play' && G.state === 'aiming' && !G.paused) startWindup(); }
};
const gMove = (x, y) => {
  if (G.aimPtr) { const p = screenToWater(x, y); if (p) { Object.assign(G.aim, p); aimClamp(G.aim); } return; }
  if (!mouseDown || !gest) return;
  const dx = x - gest.x, dy = y - gest.y; if (dx * dx + dy * dy < 64) return;
  const h = Math.atan2(dy, dx);
  if (gest.h !== null) { gest.acc += angDiff(h, gest.h); while (Math.abs(gest.acc) >= Math.PI / 4) { wheelAcc += 1; gest.acc -= Math.sign(gest.acc) * Math.PI / 4; } }
  gest.h = h; gest.x = x; gest.y = y;
};
fxc.addEventListener('mousedown', e => { if (e.button === 0) gStart(e.clientX, e.clientY); });
addEventListener('mousemove', e => gMove(e.clientX, e.clientY));
addEventListener('mouseup', gEnd);
fxc.addEventListener('touchstart', e => { e.preventDefault(); gStart(e.touches[0].clientX, e.touches[0].clientY); }, { passive: false });
fxc.addEventListener('touchmove', e => { e.preventDefault(); gMove(e.touches[0].clientX, e.touches[0].clientY); }, { passive: false });
fxc.addEventListener('touchend', e => { if (!e.touches.length) gEnd(); });
addEventListener('gamepadconnected', () => { sfx.tick(); updatePadInfo(); });
addEventListener('gamepaddisconnected', () => updatePadInfo());

// ---------- 터치 조작 (컨트롤러 없이) ----------
const touchUI = { on: null, crank: null, crankA: 0 };
function touchMode() {
  if (S.ctrl === 'touch') return true;
  if (S.ctrl === 'pad') return false;
  return (('ontouchstart' in window) || navigator.maxTouchPoints > 0) && !inp.pads.length;
}
{
  const act = $('t-act'), crank = $('t-crank');
  const down = e => { e.preventDefault(); initAudio(); touchAct = true; touchTap = true; act.classList.add('down'); act.setPointerCapture && act.setPointerCapture(e.pointerId); };
  const up = () => { touchAct = false; act.classList.remove('down'); };
  act.addEventListener('pointerdown', down); act.addEventListener('pointerup', up); act.addEventListener('pointercancel', up); act.addEventListener('lostpointercapture', up);
  $('t-pause').addEventListener('pointerdown', e => { e.preventDefault(); if (G.mode === 'play' && !G.paused && G.state !== 'over') pauseGame(); });
  // 원판을 손가락으로 빙글빙글: 45도마다 1칸 (스틱 돌리기와 같음)
  const ang = e => { const r = crank.getBoundingClientRect(); return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)); };
  crank.addEventListener('pointerdown', e => { e.preventDefault(); initAudio(); crank.setPointerCapture(e.pointerId); touchUI.crank = { a: ang(e), acc: 0 }; crank.classList.add('down'); });
  crank.addEventListener('pointermove', e => {
    const c = touchUI.crank; if (!c) return;
    const a = ang(e), da = angDiff(a, c.a); c.a = a; c.acc += da; touchUI.crankA += da;
    while (Math.abs(c.acc) >= Math.PI / 4) { wheelAcc += 1; c.acc -= Math.sign(c.acc) * Math.PI / 4; }
    $('t-knob').style.transform = `rotate(${touchUI.crankA}rad)`;
  });
  const cup = () => { touchUI.crank = null; crank.classList.remove('down'); };
  crank.addEventListener('pointerup', cup); crank.addEventListener('pointercancel', cup);
}
function updateTouch() {
  const on = touchMode() && G.mode === 'play';
  if (on !== touchUI.on) { touchUI.on = on; document.body.classList.toggle('touch', on); }
  if (!on) return;
  const st = G.state, f = G.interested;
  const lbl = st === 'ready' ? '던지기' : st === 'aiming' ? '놓으면 던짐' : st === 'waiting' ? (f && f.st === 'bite' ? '챔질!' : '챔질') : st === 'fight' ? '감는 중' : st === 'lifting' ? '확인' : '';
  setT($('t-act-l'), 'tact', lbl);
  const box = $('touch');
  if (box.dataset.st !== st) box.dataset.st = st;
  box.classList.toggle('bite', !!(f && f.st === 'bite'));
}
// 안드로이드 앱: 자바 쪽에서 받은 게임패드 상태 ("축,축,..|0101...")
function nativePad() {
  if (!window.AndroidPad) return null;
  let st = ''; try { st = window.AndroidPad.state(); } catch (e) { return null; }
  if (!st) return null;
  const [ax, bt] = st.split('|');
  return { id: '게임패드 (안드로이드)', index: 9, connected: true, mapping: 'standard', axes: ax.split(',').map(Number),
    buttons: [...bt].map(c => ({ pressed: c === '1', value: c === '1' ? 1 : 0 })) };
}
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
  const gps = [...(navigator.getGamepads ? navigator.getGamepads() : [])];
  const nat = nativePad(); if (nat) gps.push(nat);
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
  if (keys.has('Space') || keys.has('Enter') || keys.has('KeyZ') || keys.has('KeyJ') || mouseDown || touchAct || touchTap) act = true;
  touchTap = false; // 아주 짧게 톡 눌러도 한 번은 눌린 것으로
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
    if (X < 0.03 || X > A - 0.03 || !onScreen(X, Y, 20)) continue;
    const d = dep(X, Y); if (d >= dmin && d <= dmax) return { X, Y };
  }
  return null;
}
function pickSpecies(filter) {
  const list = FG.SPECIES.filter(filter || (() => true));
  if (!list.length) return FG.SPECIES[0];
  // 좋은 낚싯대일수록 귀한(점수 높은) 물고기가 잘 걸림
  const wt = s => s.w * Math.pow(s.pts / 10, ROD().luck * 0.6);
  let r = Math.random() * list.reduce((a, s) => a + wt(s), 0);
  for (const s of list) { r -= wt(s); if (r <= 0) return s; }
  return list[0];
}
// 화면 속 크기(len)도 실제 몸길이에 비례
function makeFish(sp, X, Y) {
  const sizeN = Math.pow(Math.random(), 1.7 / (1 + ROD().luck * 0.8));
  const cm = Math.round(lerp(sp.min, sp.max, sizeN) * 100) / 100;
  // 실제 길이-무게 관계 (체형 계수 × 길이³, 개체마다 살짝 다름)
  const kg = 1.1e-5 * sp.kf * cm * cm * cm * rand(0.92, 1.08);
  const value = sp.protect ? 0 : Math.round(kg * (sp.won || 0) / 10) * 10;
  const p = clamp((Math.log10(kg) - Math.log10(0.002)) / (Math.log10(5) - Math.log10(0.002)), 0, 1);
  return { sp, cm, kg, value, p, sizeN, X, Y, a: Math.PI + rand(-0.3, 0.3), v: 0, st: 'hold', timer: rand(0.5, 4), tx: X, ty: Y,
    phase: rand(0, TAU), amp: 0.05, alpha: 0, len: cm * 3.2, req: 0.5 + 2.1 * Math.pow(p, 1.4), cruise: lerp(0.09, 0.05, p) * rand(0.8, 1.2), cool: 0, dart: 0, appA: 0 };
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
  if (Math.random() < 0.5) { // 여울 턱에서 생기는 거품 방울
    const Y = rand(0.2, 0.72);
    return { X: FG.lipAt(Y) * A + rand(-0.01, 0.2), Y, t: 0, life: rand(1.5, 4), r: rand(0.6, 1.8) };
  }
  const dry = FG.T.boulders.filter(b => b.dry);
  const b = dry[Math.floor(Math.random() * dry.length)];
  const X = b.x * A + b.r * rand(0.7, 1.3), Y = b.y + rand(-b.r, b.r) * 0.9;
  return { X, Y, t: 0, life: rand(1.5, 4), r: rand(0.6, 1.8) };
}
function newStrider() {
  for (let i = 0; i < 60; i++) {
    const pt = randWater(0.05, 0.45); if (!pt) break;
    if (flow(pt.X, pt.Y) < 0.1) return { X: pt.X, Y: pt.Y, a: rand(0, TAU), vX: 0, vY: 0, t: rand(0.3, 2), leg: rand(0, TAU) };
  }
  return { X: A / 2, Y: 0.6, a: 0, vX: 0, vY: 0, t: 1, leg: 0 };
}
function updateNature(dt) {
  for (const s of G.striders) {
    if ((s.t -= dt) <= 0) {
      s.t = rand(0.5, 2.6); s.a = rand(0, TAU); const sp = rand(0.12, 0.3);
      s.vX = Math.cos(s.a) * sp; s.vY = Math.sin(s.a) * sp; addRipple(s.X, s.Y, 0.05);
    }
    const nX = s.X + (s.vX + flow(s.X, s.Y) * 0.4) * dt, nY = s.Y + s.vY * dt;
    if (dep(nX, nY) > 0.04 && flow(nX, nY) < 0.12) { s.X = nX; s.Y = nY; } else { s.vX *= -1; s.vY *= -1; s.a += Math.PI; }
    const k = Math.exp(-dt * 4); s.vX *= k; s.vY *= k;
  }
  if (Math.random() < dt * 0.1) {
    const pt = randWater(0.03, 1);
    if (pt) G.fall.push({ X: pt.X - 0.03, Y: pt.Y, Z: rand(0.3, 0.42), a: rand(0, TAU), va: rand(-2, 2), s: rand(5, 8), ph: rand(0, TAU), c: LEAF_COLS[Math.floor(Math.random() * LEAF_COLS.length)] });
  }
  for (let i = G.fall.length - 1; i >= 0; i--) {
    const l = G.fall[i]; l.ph += dt;
    l.Z -= dt * (0.05 + 0.02 * Math.sin(l.ph * 3)); l.X += (0.012 + Math.sin(l.ph * 1.7) * 0.03) * dt; l.a += l.va * dt;
    if (l.Z <= 0) {
      G.fall.splice(i, 1);
      if (dep(l.X, l.Y) > 0.01) { addRipple(l.X, l.Y, 0.08); G.leaves.push({ X: l.X, Y: l.Y, a: l.a, va: rand(-0.6, 0.6), s: l.s, c: l.c }); if (G.leaves.length > 14) G.leaves.shift(); }
    }
  }
}
function initWorld() {
  G.striders = []; G.fall = [];
  for (let i = 0; i < 5; i++) G.striders.push(newStrider());
  G.fish = []; G.boots = []; G.leaves = []; G.specks = []; G.ripples = []; G.parts = [];
  for (let i = 0; i < FISH_N; i++) spawnFish();
  for (const f of G.fish) f.alpha = 1;
  for (let i = 0; i < 3; i++) spawnBoot();
  for (let i = 0; i < 9; i++) G.leaves.push(newLeaf(true));
  for (let i = 0; i < 80; i++) { const s = newSpeck(); s.t = rand(0, s.life); G.specks.push(s); }
  G.interested = null;
}
function addRipple(X, Y, amp) { G.ripples.push({ X, Y, age: 0, amp: amp * 0.75 }); if (G.ripples.length > 24) G.ripples.shift(); }
function splash(X, Y, n, pow = 1, Z = 0) {
  for (let i = 0; i < n; i++) {
    const a = rand(0, TAU), s = rand(0.025, 0.11) * pow;
    G.parts.push({ X, Y, Z, vX: Math.cos(a) * s, vY: Math.sin(a) * s, vZ: rand(0.1, 0.32) * pow, r: rand(0.0013, 0.0033) * (0.7 + pow * 0.3), t: 0, life: 2 });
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
    const off = f.len / 800 * FS * 0.42;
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
    const off = f.len / 800 * FS * 0.5;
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
  updateNature(dt);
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
    p.X += p.vX * dt; p.Y += p.vY * dt; p.Z += p.vZ * dt; p.vZ -= 1.1 * dt;
    if (p.Z < 0 || p.t > p.life) G.parts.splice(i, 1);
  }
}

// ---------- 낚싯대 ----------
// 낚싯대 끝 (raise: 물고기를 건져 올릴 때 낚싯대를 위로 듦 0→1)
// rodAz: 낚싯대가 가리키는 방향 (던질 곳/찌/물고기 쪽으로 돌아감)
const tipPos = () => {
  const Y = TIP_Y + G.tipBack, Z = TIP_Z + G.tipBack * 0.6, r = G.raise;
  // 위로 들면서 화면 가운데 쪽으로 살짝 기울임 (매달린 물고기가 낚싯대에 안 겹치게)
  const b = rodBase(), vx = G.rodX - b.X, vy = Y - b.Y, vz = Z - b.Z, hl = Math.hypot(vx, vy), L = Math.hypot(hl, vz);
  const az = G.rodAz - r * 0.3, el = Math.atan2(vz, hl) + r * 0.95;
  return { X: b.X + Math.sin(az) * Math.cos(el) * L, Y: b.Y - Math.cos(az) * Math.cos(el) * L, Z: b.Z + Math.sin(el) * L };
};
const entry = () => ({ X: G.rodX, Y: ENTRY_Y });

// ---------- 게임 진행 ----------
function setState(s) { G.state = s; G.stateT = 0; if (s === 'ready') G.aimArm = false; }
function clearFishing() {
  G.bob.show = false; G.fight = null; G.lift = null;
  if (G.interested) { G.interested.st = 'hold'; G.interested = null; }
  for (const f of G.fish) if (f.st === 'hooked') f.st = 'hold';
}
// kind: 'solo' 혼자 돈 모으기 (시간 없음), 'duel' 대결 (duel = { opp, startAt, endAt, dur })
function startGame(kind, duel) {
  hideCard(true);
  G.mode = 'play'; G.kind = kind; G.duel = duel || null; G.paused = false; G.money = 0; G.oppMoney = 0; G.catches = [];
  G.lastBeep = 99; G.cd = 0; G.duelRes = null; G.timeLeft = duel ? duel.dur / 1000 : 0;
  G.rodX = ROD_X; G.rodAz = -0.28; G.tipBack = 0; G.tipVel = 0; G.aimPtr = false; G.aimArm = false;
  G.aim = aimClamp({ X: ROD_X - 0.04, Y: 0.42 });
  clearFishing();
  document.body.classList.add('playing'); document.body.classList.toggle('duel', kind === 'duel');
  $('p-quit').textContent = kind === 'duel' ? '기권하기' : '그만하기';
  $('o-name').textContent = duel ? duel.opp.name : '';
  UI.show(null);
  setState('intro');
  updateHud(true);
  sfx.select();
}
function goHome() {
  if (G.net) { G.net.close(); G.net = null; }
  G.mode = 'menu'; G.paused = false; hideCard(true);
  document.body.classList.remove('playing', 'duel');
  clearFishing(); touchAct = false; updateTouch();
  UI.show('scr-main');
}
function pauseGame() { G.paused = true; UI.show('scr-pause'); sfx.tick(); }
function resumeGame() { G.paused = false; UI.show(null); sfx.select(); }
const netUrl = () => FG.Net.url(S.fb);
function submitScore() {
  const url = netUrl();
  if (!url) return Promise.resolve(null);
  return FG.Net.submit(url, { id: P.id, name: S.name, earned: P.earned, best: P.best, wins: P.wins, duels: P.duels }).catch(() => null);
}
// 혼자 모드 그만하기 → 잡은 물고기 정산 화면
function quitSolo() {
  clearFishing(); hideCard(true);
  P.best = Math.max(P.best, G.money); saveP(); submitScore();
  G.mode = 'menu'; G.paused = false;
  document.body.classList.remove('playing', 'duel');
  UI.show('scr-tally');
  startTally();
}
// 대결 끝: res = 서버 결과 { result, me, opp, left } (없으면 잠깐 기다렸다가 내 계산으로)
function endGame(res, note) {
  if (res) G.duelRes = res;
  if (note) G.endNote = note;
  if (G.state === 'over') return;
  setState('over'); G.overT = performance.now(); G.paused = false; UI.show(null);
  if (res && res.left) banner('WIN!', 1600, 'hit', '상대가 나갔어요');
  else if (res && res.forfeit) banner('기권', 1400, 'miss', '대결을 포기했어요');
  else banner('TIME UP!', 1600, 'end', '시간 종료');
  sfx.gong(); rumble(0.5, 0.5, 400);
  if (G.fight && G.fight.f.st === 'hooked') { G.fight.f.st = 'hold'; }
  clearFishing();
  setTimeout(showDuelResult, 1700);
}
function showDuelResult() {
  if (G.mode !== 'play' || G.state !== 'over') return;
  if (!G.duelRes && G.net && performance.now() - G.overT < 5000) { setTimeout(showDuelResult, 300); return; }
  const r = G.duelRes || { result: G.money > G.oppMoney ? 'win' : G.money < G.oppMoney ? 'lose' : 'draw', me: G.money, opp: G.oppMoney };
  if (G.net) { G.net.close(); G.net = null; }
  P.duels++; if (r.result === 'win') P.wins++; saveP(); submitScore();
  const st = $('r-rank');
  st.textContent = { win: '승리!', lose: '패배', draw: '무승부' }[r.result]; st.className = 'stamp s-' + r.result;
  $('r-me').textContent = fmtWon(r.me); $('r-opp').textContent = fmtWon(r.opp);
  $('r-oname').textContent = G.duel ? G.duel.opp.name : '상대';
  $('r-note').textContent = G.endNote || (r.left ? '상대가 대결에서 나갔어요' : r.forfeit ? '기권했어요' : `${G.catches.filter(c => !c.boot).length}마리를 잡았어요 · 번 돈은 보유 금액에 들어갔어요`);
  G.endNote = '';
  document.body.classList.remove('playing', 'duel');
  G.mode = 'menu';
  UI.show('scr-result');
  startParade(parade, G.catches.filter(c => !c.boot), 1.0, true);
}
function quitGame() {
  if (G.kind === 'duel') {
    if (G.net) G.net.send({ t: 'leave' });
    endGame({ result: 'lose', me: G.money, opp: G.oppMoney, forfeit: true });
  } else quitSolo();
}

// ---------- 던질 곳 정하기 (스틱/방향키로 표시를 움직이고, 놓으면 던짐) ----------
const aimReach = () => 0.25 + 0.62 * (1 + ROD().cast); // 낚싯대가 좋을수록 멀리
function aimClamp(a) {
  const b = rodBase();
  a.X = clamp(a.X, 0.06, A - 0.06); a.Y = clamp(a.Y, 0.1, ENTRY_Y - 0.07);
  let dx = a.X - b.X, dy = a.Y - b.Y, d = Math.hypot(dx, dy), az = Math.atan2(dx, -dy);
  const azc = clamp(az, -1.15, 0.9), dm = aimReach();
  if (azc !== az || d > dm) { d = Math.min(d, dm); a.X = b.X + Math.sin(azc) * d; a.Y = b.Y - Math.cos(azc) * d; a.Y = Math.min(a.Y, ENTRY_Y - 0.07); }
  return a;
}
const aimOk = () => dep(G.aim.X, G.aim.Y) > 0.04;
// 화면 위 한 점 → 물 위 위치 (손가락/마우스로 정할 때)
function screenToWater(x, y) {
  const dxn = (x - W / 2) / (CAM.fn * H), dyn = -(y - H / 2) / (CAM.fn * H);
  const dY = CAM.fw[1] + CAM.up[1] * dyn, dZ = CAM.fw[2] + CAM.up[2] * dyn;
  if (dZ > -0.01) return null;
  const t = -CAM.Z / dZ;
  return { X: CAM.X + dxn * t, Y: CAM.Y + dY * t };
}
function startWindup() { setState('windup'); G.aimPtr = false; }
function cast() {
  const tip = tipPos();
  let tx = G.aim.X + rand(-0.008, 0.008), ty = G.aim.Y + rand(-0.008, 0.008);
  // 물이 아닌 곳이면 낚싯대 쪽으로 당겨서 물을 찾음
  const dx = tip.X - tx, dy = tip.Y - ty, d0 = Math.hypot(dx, dy) || 1;
  for (let i = 0; i < 80 && dep(tx, ty) < 0.04; i++) { tx += dx / d0 * 0.01; ty += dy / d0 * 0.01; }
  const k = clamp(Math.hypot(tx - tip.X, ty - tip.Y) / 0.8, 0, 1);
  G.cast = { x0: tip.X, y0: tip.Y, z0: tip.Z - 0.04, x1: tx, y1: Math.min(ty, ENTRY_Y), t: 0, dur: 0.4 + k * 0.5, peak: 0.06 + k * 0.18 };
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
  banner('MISS', 1300, 'miss', text); sfx.escape(); addRipple(f.X, f.Y, 0.35);
}
function hook(f, boot) {
  const E = entry();
  const r = Math.hypot(G.bob.X - E.X, G.bob.Y - E.Y), th = Math.atan2(G.bob.Y - E.Y, G.bob.X - E.X);
  G.fight = { f, boot: !!boot, r, th, thv: 0, req: f.req, meter: 0, under: 0, surge: 0, nextSurge: rand(1.2, 2.5), ripT: 0, rumT: 0,
    grace: (boot ? 3 : 1.8 - 1.6 * f.p) + ROD().hold * 1.5, fill: (boot ? 0.1 : 0.15 + 0.85 * f.p) * (1 - ROD().hold) };
  if (!boot) { f.st = 'hooked'; G.interested = null; }
  G.bob.show = false;
  setState('fight');
  banner('HIT!', 1100, 'hit', boot ? '뭔가 걸렸다?' : '걸렸다!');
  sfx.splash(0.6); addRipple(G.bob.X, G.bob.Y, 0.9); splash(G.bob.X, G.bob.Y, 12, 0.6);
  rumble(0.9, 0.9, 260);
}
function escapeFish() {
  const F = G.fight, f = F.f;
  if (F.boot) { G.boots.push({ X: f.X, Y: f.Y, a: f.a, len: f.len }); }
  else { f.st = 'flee'; f.timer = 2.5; f.cool = 12; f.fleeA = F.th; }
  G.fight = null; setState('lost');
  banner('MISS', 1300, 'miss', '놓쳤다...'); sfx.escape(); rumble(1, 0.3, 300);
  addRipple(f.X, f.Y, 0.6);
}
function liftFish() {
  const F = G.fight, f = F.f;
  if (F.boot) { /* 부츠는 이미 목록에서 빠짐 */ } else G.fish.splice(G.fish.indexOf(f), 1);
  G.lift = { f, t: 0, X: f.X, Y: f.Y, boot: F.boot, shown: false, up: false };
  G.fight = null; setState('lifting');
  sfx.splash(0.8); addRipple(f.X, f.Y, 0.9); splash(f.X, f.Y, 12 + f.p * 14, 0.8);
  rumble(0.5, 0.7, 200);
  // 잡자마자 보유 금액에 더함 (앱을 꺼도 남음)
  const value = F.boot ? 0 : f.value || 0;
  G.money += value; P.money += value; P.earned += value; saveP();
  G.catches.push({ name: f.sp.name, cm: f.cm, kg: f.kg, value, boot: F.boot, protect: !F.boot && !!f.sp.protect });
  G.lift.pts = value;
  if (G.kind === 'duel' && G.net && !F.boot) G.net.send({ t: 'catch', name: f.sp.name, cm: f.cm, value });
}

// 건져 올리기 순서 (게임 시간): 수면에서 버팀 → 하늘로 솟구침 (슬로우 모션) → 떨어져 낚싯대 끝에 매달림 → 정보창
const LIFT = { up: 0.1, top: 0.6, drop: 0.84, card: 0.9 };
const liftScale = t => t < 0.08 ? 1 : t < 0.15 ? lerp(1, 0.24, (t - 0.08) / 0.07) : t < 0.56 ? 0.24 : t < 0.76 ? lerp(0.24, 1, (t - 0.56) / 0.2) : 1;
function update(rdt) {
  pollInput(rdt);
  const ts = G.mode === 'play' && G.state === 'lifting' && G.lift ? liftScale(G.lift.t) : 1;
  if (ts !== G.timeScale) { if ((ts < 0.8) !== (G.timeScale < 0.8)) document.body.classList.toggle('slowmo', ts < 0.8); G.timeScale = ts; }
  const dt = rdt * ts;
  updateTouch();
  if (G.mode !== 'play') touchAct = false;
  G.t += dt;
  if (inp.selectPressed) { const on = dbg.style.display !== 'block'; dbg.style.display = on ? 'block' : 'none'; }
  if (dbg.style.display === 'block') updateDebug();
  updateAmbience(dt);
  updateWorld(dt);
  updateCard(rdt);
  updateMatch();
  // 대결 시간은 일시정지 중에도 흐름 (상대와 같은 시계)
  if (G.mode === 'play' && G.kind === 'duel' && G.duel && G.state !== 'over') {
    G.timeLeft = Math.max(0, (G.duel.endAt - performance.now()) / 1000);
    if (G.state !== 'intro') {
      const sec = Math.ceil(G.timeLeft);
      if (sec <= 5 && sec >= 1 && sec !== G.lastBeep) { G.lastBeep = sec; sfx.beep(); }
      if (G.timeLeft <= 0) endGame();
    }
  }
  if (G.mode !== 'play' || G.paused) { UI.handle(); updateRod(dt); if (G.mode === 'play') updateHud(false); return; }
  if (inp.startPressed && G.state !== 'over') { pauseGame(); return; }
  G.stateT += dt;
  const B = G.bob;
  B.dip = Math.max(0, B.dip - dt * 3);
  switch (G.state) {
    case 'intro':
      if (G.duel) {
        const left = (G.duel.startAt - performance.now()) / 1000, n = Math.ceil(left);
        if (n >= 1 && n <= 3 && n !== G.cd) { G.cd = n; banner(String(n), 800, 'start'); sfx.beep(); }
        if (left <= 0) { setState('ready'); banner('START!', 900, 'start', '시작'); }
      } else if (G.stateT > 0.9) { setState('ready'); banner('START!', 900, 'start', '시작'); }
      break;
    case 'ready':
      if (inp.dir < 0) G.aimArm = true; // 감던 스틱을 한 번 놓은 뒤부터 조준
      if (G.aimArm && inp.dir >= 0) { setState('aiming'); G.aimT = 0; sfx.tick(); }
      else if (inp.actPressed && !G.aimPtr) startWindup(); // 버튼: 지금 표시된 곳으로 바로 던짐
      break;
    case 'aiming': // 스틱을 누르고 있는 동안 던질 곳 표시가 움직임 (위: 멀리, 아래: 가까이, 왼쪽/오른쪽: 방향)
      if (G.aimPtr) break;
      if (inp.dir >= 0) {
        G.aimT += rdt;
        const a = inp.dir * Math.PI / 4, sp = 0.26 + 0.42 * Math.min(1, G.aimT / 0.8);
        G.aim.X += Math.sin(a) * sp * rdt; G.aim.Y -= Math.cos(a) * sp * rdt; aimClamp(G.aim);
        if (inp.actPressed) startWindup();
      } else if (G.aimT >= 0.12) startWindup(); // 놓으면 던짐
      else setState('ready'); // 아주 짧게 톡: 조금만 옮김
      break;
    case 'windup': // 낚싯대를 뒤로 젖혔다가
      if (G.stateT >= 0.2) cast();
      break;
    case 'flying': {
      const c = G.cast; c.t += dt;
      const u = Math.min(1, c.t / c.dur);
      B.X = lerp(c.x0, c.x1, u); B.Y = lerp(c.y0, c.y1, u); B.z = 4 * c.peak * u * (1 - u) + (1 - u) * c.z0;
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
      G.raise = Math.max(G.raise, 1 - Math.pow(1 - clamp(L.t / 0.5, 0, 1), 3));
      if (!L.up && L.t >= LIFT.up) { // 물 밖으로 확!
        L.up = true; const f = L.f;
        sfx.splash(1.6); sfx.slow(); addRipple(L.X, L.Y, 1.6); splash(L.X, L.Y, 40 + f.p * 40, 1.7); rumble(1, 0.8, 380);
      }
      if (!L.shown && L.t >= LIFT.card) { L.shown = true; showCard(L.f, L.pts, L.boot); sfx.catch(!L.boot && (L.f.sp.rare || L.f.p > 0.75)); }
      if (L.up && L.t < 1.4 && Math.random() < dt * 45) { // 몸에서 떨어지는 물방울
        const p = liftPos(L), lw = liftLen(L.f);
        G.parts.push({ X: p.X + rand(-0.12, 0.12) * lw, Y: p.Y + rand(-0.05, 0.05) * lw, Z: p.Z - lw * rand(0.1, 0.9), vX: rand(-0.03, 0.03), vY: rand(-0.03, 0.03), vZ: rand(-0.05, 0.04), r: rand(0.0012, 0.003), t: 0, life: 3 });
      }
      if (L.t > LIFT.card + 2.6 || (L.t > LIFT.card + 0.45 && inp.actPressed)) { hideCard(); G.lift = null; setState('ready'); }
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
  // 낚싯대가 던질 곳 / 찌 / 물고기 쪽을 향함
  { const b = rodBase(), st = G.state, F = G.fight;
    const P = st === 'ready' || st === 'aiming' || st === 'windup' ? G.aim : st === 'flying' && G.cast ? { X: G.cast.x1, Y: G.cast.y1 }
      : st === 'waiting' && G.bob.show ? G.bob : st === 'fight' && F ? F.f : null;
    if (P) { const az = clamp(Math.atan2(P.X - b.X, b.Y - P.Y), -1.15, 0.9); G.rodAz += angDiff(az, G.rodAz) * Math.min(1, dt * (st === 'aiming' ? 9 : 4)); } }
  const tb = G.state === 'windup' ? 0.085 * clamp(G.stateT / 0.12, 0, 1) : G.state === 'aiming' ? 0.012 : 0;
  G.tipVel += (-(G.tipBack - tb) * 140 - G.tipVel * 11) * dt;
  G.tipBack += G.tipVel * dt;
  if (G.state !== 'lifting') G.raise = Math.max(0, G.raise - dt * 1.4);
  // 3D 낚싯대 휨 (게임 좌표 방향, 크기 = 끝이 꺾이는 각도). 기본은 무게로 살짝 처짐
  const tw = tipPos(), bend = [0, 0, -0.08];
  let dir = null, amt = 0;
  if (G.state === 'fight' && G.fight) {
    const f = G.fight.f, r = clamp(inp.rate / 8 / (G.fight.req || 1), 0, 1.2);
    dir = [f.X - tw.X, f.Y - tw.Y, -tw.Z]; amt = 0.5 + 0.6 * r + 0.06 * Math.sin(G.t * 23) * r;
  } else if (G.state === 'waiting' && G.bob.show) {
    const B = G.bob; dir = [B.X - tw.X, B.Y - tw.Y, -tw.Z]; amt = B.under ? 0.4 : 0.1;
  } else if (G.state === 'lifting' && G.lift) {
    const m = liftPos(G.lift); dir = [m.X - tw.X, m.Y - tw.Y, m.Z - tw.Z]; amt = liftLoad(G.lift);
  }
  if (dir) { const l = Math.hypot(dir[0], dir[1], dir[2]) || 1; for (let k = 0; k < 3; k++) bend[k] += dir[k] / l * amt; }
  bend[1] -= G.tipVel * 0.06; bend[2] -= G.tipVel * 0.1; // 던질 때 낚싯대 끝이 늦게 따라오며 휘청
  for (let k = 0; k < 3; k++) { G.bendVel[k] += ((bend[k] - G.bendV[k]) * 160 - G.bendVel[k] * 14) * dt; G.bendV[k] += G.bendVel[k] * dt; }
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
  const req = f.req * (1 - ROD().reel) * (surging ? 1.25 : 1);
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
  const k = shc.height, sc = k / 800 * FS;
  shx.setTransform(1, 0, 0, 1, 0, 0); shx.clearRect(0, 0, shc.width, shc.height);
  for (const b of G.boots) FG.drawFishShadow(shx, b.X * k, b.Y * k, b.a, b.len * sc, 0, 0, FG.BOOT);
  if (G.fight && G.fight.boot) { const f = G.fight.f; FG.drawFishShadow(shx, f.X * k, f.Y * k, f.a, f.len * sc, 0, 0, FG.BOOT); }
  for (const f of G.fish) {
    shx.globalAlpha = f.alpha;
    FG.drawFishShadow(shx, f.X * k, f.Y * k, f.a, f.len * sc, f.phase, f.amp, f.sp);
  }
  shx.globalAlpha = 1;
}
const groundShadow = (X, Y, Z) => project(X + SUN[0] * Z, Y + SUN[1] * Z, 0);
const rodBase = () => ({ X: G.rodX + 0.07, Y: 0.975, Z: 0.1 });
function rodGeom() {
  const tw = tipPos(), bw = rodBase();
  const tp = project(tw.X, tw.Y, tw.Z), bp = project(bw.X, bw.Y, bw.Z);
  const T = { x: tp.x, y: tp.y }, B = { x: bp.x, y: bp.y };
  let bend = 0, toward = { x: 0, y: -1 };
  if (G.state === 'fight' && G.fight) {
    const f = G.fight.f, fp = project(f.X, f.Y, 0);
    toward = { x: fp.x - T.x, y: fp.y - T.y }; const l = Math.hypot(toward.x, toward.y) || 1; toward.x /= l; toward.y /= l;
    bend = 0.45 + 0.4 * clamp(inp.rate / 8 / (G.fight.req || 1), 0, 1.2);
  }
  const L = Math.hypot(T.x - B.x, T.y - B.y);
  const Tb = { x: T.x + toward.x * bend * L * 0.06, y: T.y + toward.y * bend * L * 0.06 + bend * L * 0.05 };
  const C = { x: lerp(B.x, T.x, 0.55) + toward.x * bend * L * 0.1 - L * 0.02, y: lerp(B.y, T.y, 0.55) + toward.y * bend * L * 0.05 };
  return { B, C, T: Tb, L, tw, bw };
}
const qpt = (g, u) => ({ x: (1 - u) * (1 - u) * g.B.x + 2 * (1 - u) * u * g.C.x + u * u * g.T.x, y: (1 - u) * (1 - u) * g.B.y + 2 * (1 - u) * u * g.C.y + u * u * g.T.y });
function drawRodShadow(g) {
  fx.save();
  if ('filter' in fx) fx.filter = `blur(${3 * K}px)`;
  fx.strokeStyle = 'rgba(0,0,0,.3)'; fx.lineCap = 'round';
  const N = g.spine ? g.spine.length - 1 : 12; let prev = null;
  for (let i = 0; i <= N; i++) {
    const u = i / N, w = g.spine ? g.spine[i] : { X: lerp(g.bw.X, g.tw.X, u), Y: lerp(g.bw.Y, g.tw.Y, u), Z: lerp(g.bw.Z, g.tw.Z, u) };
    const p = groundShadow(w.X, w.Y, w.Z);
    if (prev) { fx.lineWidth = lerp(10, 2, u) * K; fx.beginPath(); fx.moveTo(prev.x, prev.y); fx.lineTo(p.x, p.y); fx.stroke(); }
    prev = p;
  }
  fx.restore();
}
function drawRod() {
  const g = rodGeom(), N = 26;
  const pts = []; for (let i = 0; i <= N; i++) pts.push(qpt(g, i / N));
  // 릴
  const ru = 0.2, rp = qpt(g, ru), rp2 = qpt(g, ru + 0.02);
  let ax = rp2.x - rp.x, ay = rp2.y - rp.y; const al = Math.hypot(ax, ay) || 1; ax /= al; ay /= al;
  fx.save(); fx.translate(rp.x, rp.y); fx.rotate(Math.atan2(ay, ax));
  const sw = 34 * K, sh = 24 * K;
  fx.fillStyle = 'rgba(0,0,0,.3)'; fx.beginPath(); fx.ellipse(6 * K, 12 * K, sw * 0.7, sh * 0.8, 0, 0, TAU); fx.fill();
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
  const wAt = u => u < 0.16 ? 19 * K : lerp(12, 2.6, (u - 0.16) / 0.84) * K;
  for (let i = 0; i < N; i++) {
    const u = i / N, p = pts[i], q = pts[i + 1];
    fx.strokeStyle = u < 0.16 ? '#9c7646' : ROD().col; fx.lineWidth = wAt(u); // 낚싯대마다 색이 다름
    fx.beginPath(); fx.moveTo(p.x, p.y); fx.lineTo(q.x, q.y); fx.stroke();
  }
  for (let i = 0; i < N; i++) {
    const u = i / N, p = pts[i], q = pts[i + 1], w = wAt(u), o = w * 0.22;
    fx.strokeStyle = u < 0.16 ? 'rgba(236,206,150,.45)' : 'rgba(170,190,205,.5)'; fx.lineWidth = w * 0.25;
    fx.beginPath(); fx.moveTo(p.x - o, p.y - o * 0.3); fx.lineTo(q.x - o, q.y - o * 0.3); fx.stroke();
  }
  for (let i = 0; i < 26; i++) { const u = (i * 0.618) % 1 * 0.16, p = qpt(g, u); fx.fillStyle = 'rgba(70,45,20,.55)'; fx.fillRect(p.x + ((i * 7) % 11 - 5) * K, p.y, 1.4 * K, 1.4 * K); }
  // 가이드(줄 고리)
  for (const u of [0.4, 0.55, 0.68, 0.78, 0.86, 0.93, 0.995]) {
    const p = qpt(g, u), r = lerp(6, 2.2, (u - 0.4) / 0.6) * K;
    fx.strokeStyle = '#c9cdd1'; fx.lineWidth = Math.max(1, 1.4 * K);
    fx.beginPath(); fx.ellipse(p.x - r * 0.9, p.y, r, r * 0.8, 0, 0, TAU); fx.stroke();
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
const HANG = 0.055;
function lineEnd() {
  const B = G.bob;
  if (G.state === 'fight' && G.fight) { const f = G.fight.f; return { X: f.X, Y: f.Y, Z: 0, sag: 0 }; }
  if (B.show) return { X: B.X, Y: B.Y, Z: B.z + floatH(B), sag: G.state === 'waiting' ? 1 : 0.15 };
  if (G.state === 'lifting' && G.lift) { const p = liftPos(G.lift); return { X: p.X, Y: p.Y, Z: p.Z, sag: 0 }; }
  if (G.state === 'ready' || G.state === 'aiming' || G.state === 'windup' || G.state === 'intro') { const t = G.tip3 || tipPos(); return { X: t.X, Y: t.Y, Z: t.Z - HANG, sag: 0, hang: true }; }
  return null;
}
function drawLine(g, in3d) {
  const E = lineEnd(); if (!E) return;
  const end = project(E.X, E.Y, E.Z), T = g.T;
  const sag = E.sag * Math.min(40 * K, Math.hypot(end.x - T.x, end.y - T.y) * 0.1);
  const mx = (T.x + end.x) / 2, my = (T.y + end.y) / 2 + sag;
  // 물/땅 위 그림자
  const ts = groundShadow(g.tw.X, g.tw.Y, g.tw.Z), es = groundShadow(E.X, E.Y, E.Z);
  fx.save();
  fx.strokeStyle = 'rgba(0,0,0,.16)'; fx.lineWidth = 1.4 * K;
  fx.beginPath(); fx.moveTo(ts.x, ts.y); fx.lineTo(es.x, es.y); fx.stroke();
  if (in3d) { fx.restore(); return; } // 줄은 3D 층에서 그림 (여기서는 그림자만)
  const col = lineColor();
  if (col === 'red') { fx.shadowColor = 'rgba(255,40,20,.9)'; fx.shadowBlur = 8 * K; fx.strokeStyle = '#ff2a18'; fx.lineWidth = 2.4 * K; }
  else { fx.strokeStyle = 'rgba(236,240,234,.8)'; fx.lineWidth = 1.1 * K; }
  fx.beginPath(); fx.moveTo(T.x, T.y); fx.quadraticCurveTo(mx, my, end.x, end.y); fx.stroke();
  fx.restore();
  if (E.hang) drawFloat(end.x, end.y, end.s, 0, 'hang');
}
// 찌: 물 위로 나온 높이 (세계 단위)
const floatH = B => B.z > 0 ? 0 : 0.018 * (1 - B.dip * 0.6);
const fUnit = s => Math.max(3.2 * K, s * 0.011);
function floatShape(x, yTop, u) {
  // 위에서부터: 빨간 꼭지, 검은 띠, 노란 몸통 위, 흰 몸통, 아래 다리
  const aw = u * 0.32, bw = u * 0.78;
  fx.fillStyle = '#ff3d14'; fx.fillRect(x - aw / 2, yTop, aw, u * 0.9);
  fx.fillStyle = '#111'; fx.fillRect(x - aw / 2, yTop + u * 0.9, aw, u * 0.25);
  fx.fillStyle = '#ffd23a'; fx.fillRect(x - aw / 2, yTop + u * 1.15, aw, u * 0.7);
  const by = yTop + u * 1.85;
  const gr = fx.createLinearGradient(x - bw / 2, 0, x + bw / 2, 0);
  gr.addColorStop(0, '#9a9d96'); gr.addColorStop(0.35, '#ffffff'); gr.addColorStop(1, '#a9aca5');
  fx.fillStyle = gr; fx.beginPath(); fx.ellipse(x, by + u * 1.0, bw / 2, u * 1.0, 0, 0, TAU); fx.fill();
  fx.fillStyle = '#3a3a36'; fx.fillRect(x - aw * 0.3, by + u * 2.0, aw * 0.6, u * 0.7);
  fx.fillStyle = 'rgba(255,255,255,.7)'; fx.fillRect(x - aw / 2, yTop + u * 0.1, aw * 0.35, u * 0.6);
}
function drawFloat(x, y, s, dip, mode) {
  const u = fUnit(s);
  if (mode === 'hang') { floatShape(x, y + 2 * K, u); return; }
  if (mode === 'air') { floatShape(x, y - u * 1.4, u); return; }
  // 물에 떠 있음: y는 수면 위치. 수면 위만 보이게 자르기
  const sq = squash(G.bob.Y);
  fx.strokeStyle = 'rgba(255,255,255,.32)'; fx.lineWidth = 1;
  fx.beginPath(); fx.ellipse(x, y, u * 1.5, u * 1.5 * sq, 0, 0, TAU); fx.stroke();
  if (mode === 'under') {
    fx.fillStyle = 'rgba(200,60,20,.35)'; fx.beginPath(); fx.ellipse(x, y + u * 0.3, u * 0.5, u * 0.35, 0, 0, TAU); fx.fill();
    return;
  }
  const vis = u * 2.1 * (1 - dip * 0.65);
  fx.save(); fx.beginPath(); fx.rect(x - u * 2, y - u * 6, u * 4, u * 6); fx.clip();
  floatShape(x, y - vis, u);
  fx.restore();
  fx.fillStyle = 'rgba(255,255,255,.4)'; fx.beginPath(); fx.ellipse(x, y, u * 0.55, u * 0.55 * sq, 0, 0, TAU); fx.fill();
}
function drawBobber(in3d) {
  const B = G.bob;
  if (!B.show || G.state === 'fight') return;
  if (B.z > 0.001) {
    const sh = groundShadow(B.X, B.Y, B.z), u = fUnit(sh.s);
    fx.fillStyle = 'rgba(0,0,0,.22)'; fx.beginPath(); fx.ellipse(sh.x, sh.y, u * 0.6, u * 1.2 * squash(B.Y), 0, 0, TAU); fx.fill();
    const p = project(B.X, B.Y, B.z); if (!in3d && !hidden(p)) drawFloat(p.x, p.y, p.s, 0, 'air');
  } else if (in3d) {
    // 3D 찌 둘레의 물 테두리만
    const p = project(B.X, B.Y, 0), u = fUnit(p.s), sq = squash(B.Y);
    if (!hidden(p)) { fx.strokeStyle = 'rgba(255,255,255,.3)'; fx.lineWidth = 1; fx.beginPath(); fx.ellipse(p.x, p.y, u * 1.5, u * 1.5 * sq, 0, 0, TAU); fx.stroke(); }
  } else {
    const p = project(B.X, B.Y, 0); if (!hidden(p)) drawFloat(p.x, p.y, p.s, B.dip, B.under ? 'under' : 'float');
  }
}
// 끌어올리는 물고기: 줄이 묶인 입 위치 (세계)
const liftLen = f => clamp(0.03 + f.cm * 0.0028, 0.055, 0.22); // 3D 물고기 길이 (세계 단위)
function liftPos(L) {
  if (L.t < LIFT.up) { const k = L.t * 70; return { X: L.X + Math.sin(k) * 0.003, Y: L.Y, Z: 0 }; }
  const t = tipPos(), ln = 0.05, lw = liftLen(L.f);
  const top = { X: lerp(t.X, A / 2, 0.25), Y: t.Y - 0.06, Z: t.Z + 0.03 + lw * 0.3 };
  if (L.t < LIFT.top) { // 던져 올린 공처럼 점점 느려지며 솟구침
    const u = (L.t - LIFT.up) / (LIFT.top - LIFT.up), e = 1 - (1 - u) * (1 - u), a = (1 - e) * (1 - e), b = 2 * (1 - e) * e, c = e * e;
    const m = { X: lerp(L.X, top.X, 0.3), Y: lerp(L.Y, top.Y, 0.3), Z: top.Z * 0.95 };
    return { X: a * L.X + b * m.X + c * top.X, Y: a * L.Y + b * m.Y + c * top.Y, Z: b * m.Z + c * top.Z };
  }
  const hang = { X: t.X, Y: t.Y, Z: t.Z - ln };
  if (L.t < LIFT.drop) { const u = (L.t - LIFT.top) / (LIFT.drop - LIFT.top), e = u * u; return { X: lerp(top.X, hang.X, e), Y: lerp(top.Y, hang.Y, e), Z: lerp(top.Z, hang.Z, e) }; }
  const th = liftSwing(L);
  return { X: hang.X + Math.sin(th) * ln, Y: hang.Y, Z: hang.Z + (1 - Math.cos(th)) * ln };
}
// 매달린 뒤 흔들림 (진자)
const liftSwing = L => { const u = Math.max(0, L.t - LIFT.drop); return 0.45 * Math.exp(-2.2 * u) * Math.sin(u * 7.5) + Math.sin(G.t * 1.7) * 0.06; };
// 낚싯대에 걸리는 힘 (휨 정도)
function liftLoad(L) {
  const t = L.t, w = clamp((L.f.kg || 0.3) / 2.5, 0, 1);
  if (t < LIFT.up) return 1.05 + w * 0.4;
  if (t < LIFT.top) return lerp(1 + w * 0.3, 0.12, (t - LIFT.up) / (LIFT.top - LIFT.up));
  if (t < LIFT.drop) return 0.1;
  return 0.28 + w * 0.4;
}
// 3D 층에 넘길 값
let ROLL3 = 0.9;
function frame3() {
  const L = G.lift, live = L && !L.boot && G.state === 'lifting' && L.t >= LIFT.up;
  let fish = null;
  if (live) {
    const sw = L.t < LIFT.drop ? Math.sin(L.t * 9) * 0.12 : liftSwing(L);
    fish = { key: L, sp: L.f.sp, mouth: liftPos(L), len: liftLen(L.f), spin: 0.15 + Math.sin(G.t * 1.3) * 0.45, swing: sw, tilt: -0.3, t: G.t * 1.15, k: 1 };
  }
  // 찌와 줄
  const B = G.bob, E = lineEnd(), st = G.state;
  let float = null;
  if (E && E.hang) float = { hang: HANG };
  else if (B.show && st !== 'fight') {
    const p = project(B.X, B.Y, 0), air = B.z > 0.001;
    if (air || !hidden(p)) float = { top: { X: B.X, Y: B.Y, Z: air ? B.z + 0.018 : B.under ? 0.003 : floatH(B) }, tiltX: air ? 0 : Math.sin(G.t * 2.1) * 0.06, tiltZ: air ? 0 : Math.sin(G.t * 1.7) * 0.06 };
  }
  const line = E ? { to: E, hang: E.hang ? HANG : 0, sag: E.sag, red: lineColor() === 'red' } : null;
  const aim = st === 'ready' || st === 'aiming' || st === 'windup' ? { X: G.aim.X, Y: G.aim.Y, ok: aimOk(), t: G.t, big: st === 'aiming', peak: 0.06 + clamp(Math.hypot(G.aim.X - G.rodX, G.aim.Y - TIP_Y) / 0.8, 0, 1) * 0.18 } : null;
  return { W, H, pr: Math.min(DPR, 2), cam: CAM, rod: { i: P.rod, base: rodBase(), tip: tipPos(), bend: G.bendV, reel: G.reelAngle, roll: ROLL3 }, fish, float, line, aim };
}
// 3D를 못 쓰는 기기: 던질 곳 표시를 2D로
function drawAim2D(g) {
  const st = G.state; if (st !== 'ready' && st !== 'aiming' && st !== 'windup') return;
  const a = G.aim, p = project(a.X, a.Y, 0), r = 0.03 * p.s * (st === 'aiming' ? 1.15 : 1) * (1 + Math.sin(G.t * 6) * 0.08), ok = aimOk();
  fx.save();
  fx.strokeStyle = ok ? 'rgba(255,246,200,.9)' : 'rgba(255,106,90,.8)'; fx.fillStyle = fx.strokeStyle; fx.lineWidth = Math.max(1.5, r * 0.2);
  fx.beginPath(); fx.ellipse(p.x, p.y, r, r * squash(a.Y), 0, 0, TAU); fx.stroke();
  fx.beginPath(); fx.ellipse(p.x, p.y, r * 0.15, r * 0.15 * squash(a.Y), 0, 0, TAU); fx.fill();
  const t = tipPos(), pk = 0.06 + clamp(Math.hypot(a.X - t.X, a.Y - t.Y) / 0.8, 0, 1) * 0.18, ph = (G.t * 1.4) % 1;
  for (let i = 0; i < 18; i++) { const u = (i + ph) / 18, q = project(lerp(t.X, a.X, u), lerp(t.Y, a.Y, u), lerp(t.Z, 0, u) + 4 * pk * u * (1 - u)); fx.beginPath(); fx.arc(q.x, q.y, 2.2, 0, TAU); fx.fill(); }
  fx.restore();
}
function drawLift(in3d) {
  const L = G.lift; if (!L) return;
  const w = liftPos(L), p = project(w.X, w.Y, w.Z), f = L.f, use3 = in3d && !L.boot;
  const lw = use3 ? liftLen(f) : f.len / 800 * FS * 1.1 * (1 + Math.min(1, L.t / 0.6) * 0.25), len = lw * p.s;
  const sw = use3 ? 0 : Math.sin(G.t * 5) * 0.25;
  if (L.t >= LIFT.up) {
    const sp = groundShadow(w.X, w.Y, Math.max(0, w.Z - lw * 0.5)), sl = lw * sp.s;
    fx.save();
    fx.fillStyle = `rgba(0,0,0,${clamp(0.3 - w.Z * 0.5, 0.08, 0.25)})`;
    if ('filter' in fx) fx.filter = `blur(${4 * K}px)`;
    fx.beginPath(); fx.ellipse(sp.x, sp.y, sl * 0.16, sl * 0.4 * squash(w.Y), sw, 0, TAU); fx.fill();
    fx.restore();
  }
  if (use3) return;
  fx.save();
  fx.translate(p.x, p.y);
  fx.rotate(-Math.PI / 2 + sw);
  fx.translate(-len * 0.42, 0);
  FG.drawRealFish(fx, f.sp, len, G.t * 1.4, 0.07);
  fx.restore();
}
function drawLeaves() {
  for (const l of G.leaves) {
    const p = project(l.X, l.Y), s = l.s / 800 * p.s * 1.3, q = squash(l.Y);
    if (p.x < -20 || p.x > W + 20 || hidden(p)) continue;
    fx.save(); fx.translate(p.x, p.y); fx.scale(1, q);
    fx.globalAlpha = 0.22; FG.drawLeaf(fx, s * 0.4, s * 0.9, s, l.a, [0, 0, 0], 1);
    fx.globalAlpha = 1; FG.drawLeaf(fx, 0, 0, s, l.a, l.c, 0.95);
    fx.restore();
  }
}
function drawSpecks() {
  for (const s of G.specks) {
    const a = Math.min(1, s.t / 0.4, (s.life - s.t) / 0.6) * 0.7;
    if (a <= 0 || dep(s.X, s.Y) < 0.02) continue;
    const p = project(s.X, s.Y), r = s.r / 800 * p.s;
    if (hidden(p)) continue;
    fx.fillStyle = `rgba(240,248,245,${a})`;
    fx.beginPath(); fx.ellipse(p.x, p.y, r, r * squash(s.Y), 0, 0, TAU); fx.fill();
  }
}
function drawParticles() {
  for (const q of G.parts) {
    const a = clamp(1 - q.t / 1.2, 0, 1), p = project(q.X, q.Y, q.Z), r = Math.max(0.6, q.r * p.s);
    if (hidden(p)) continue;
    const sh = groundShadow(q.X, q.Y, q.Z);
    fx.fillStyle = `rgba(0,0,0,${0.1 * a})`; fx.beginPath(); fx.arc(sh.x, sh.y, r, 0, TAU); fx.fill();
    fx.fillStyle = `rgba(225,240,245,${0.85 * a})`; fx.beginPath(); fx.arc(p.x, p.y, r, 0, TAU); fx.fill();
    fx.fillStyle = `rgba(255,255,255,${a})`; fx.beginPath(); fx.arc(p.x - r * 0.3, p.y - r * 0.3, r * 0.35, 0, TAU); fx.fill();
  }
}
// 소금쟁이: 물 위 다리 자국이 바닥에 동그란 그림자(밝은 테두리)로 비친다
const STRIDER_LEGS = [[0.55, 0.28], [0.55, -0.28], [-0.05, 1.05], [-0.05, -1.05], [-0.85, 0.9], [-0.85, -0.9]];
function drawStriders() {
  const S = 0.009;
  for (const s of G.striders) {
    const p = project(s.X, s.Y); if (hidden(p) || p.x < -10 || p.x > W + 10) continue;
    const sq = squash(s.Y), c = Math.cos(s.a), sn = Math.sin(s.a), d = Math.max(0.01, dep(s.X, s.Y) * 0.12);
    const foot = ([fx_, fy_], dx = 0, dy = 0) => project(s.X + (fx_ * c - fy_ * sn) * S + dx, s.Y + (fx_ * sn + fy_ * c) * S + dy);
    const rr = Math.max(1.4, 0.0028 * p.s);
    for (const L of STRIDER_LEGS) {
      const q = foot(L, SUN[0] * d, SUN[1] * d);
      fx.fillStyle = 'rgba(0,0,0,.42)'; fx.beginPath(); fx.ellipse(q.x, q.y, rr, rr * sq, 0, 0, TAU); fx.fill();
      fx.strokeStyle = 'rgba(255,250,225,.4)'; fx.lineWidth = Math.max(0.8, rr * 0.35); fx.beginPath(); fx.ellipse(q.x, q.y, rr * 1.15, rr * 1.15 * sq, 0, 0, TAU); fx.stroke();
    }
    const bs = project(s.X + SUN[0] * d, s.Y + SUN[1] * d);
    fx.fillStyle = 'rgba(0,0,0,.3)'; fx.beginPath(); fx.ellipse(bs.x, bs.y, rr * 1.6, rr * 0.7 * sq, s.a, 0, TAU); fx.fill();
    fx.strokeStyle = 'rgba(30,26,20,.85)'; fx.lineWidth = Math.max(0.6, 0.0007 * p.s);
    for (const L of STRIDER_LEGS) { const q = foot(L); fx.beginPath(); fx.moveTo(p.x, p.y); fx.lineTo(q.x, q.y); fx.stroke(); fx.fillStyle = 'rgba(255,255,255,.35)'; fx.fillRect(q.x - 0.7, q.y - 0.5, 1.4, 1); }
    fx.lineWidth = Math.max(1.4, 0.0018 * p.s); fx.lineCap = 'round';
    const h1 = foot([0.45, 0]), t1 = foot([-0.5, 0]);
    fx.beginPath(); fx.moveTo(h1.x, h1.y); fx.lineTo(t1.x, t1.y); fx.stroke();
  }
}
function drawFallingLeaves() {
  for (const l of G.fall) {
    const p = project(l.X, l.Y, l.Z); if (hidden(p)) continue;
    const sh = groundShadow(l.X, l.Y, l.Z), s = l.s / 800 * p.s * 1.3, flip = 0.25 + 0.75 * Math.abs(Math.cos(l.ph * 2.6));
    fx.save(); fx.globalAlpha = 0.16; fx.translate(sh.x, sh.y); fx.scale(1, squash(l.Y)); FG.drawLeaf(fx, 0, 0, s, l.a, [0, 0, 0], 1); fx.restore();
    fx.save(); fx.translate(p.x, p.y); fx.rotate(Math.sin(l.ph * 1.7) * 0.6); fx.scale(1, flip); FG.drawLeaf(fx, 0, 0, s, l.a, l.c, 0.95); fx.restore();
  }
}
// 숲 사이로 비스듬히 내려오는 빛줄기 (아주 옅게)
function drawRays() {
  fx.save(); fx.globalCompositeOperation = 'screen';
  for (let i = 0; i < 4; i++) {
    const x0 = W * (0.04 + i * 0.24) + Math.sin(G.t * 0.07 + i) * W * 0.02, w = W * (0.04 + 0.025 * (i % 3));
    const a = 0.03 + 0.022 * Math.sin(G.t * 0.21 + i * 1.7), dx = H * 0.55;
    const gr = fx.createLinearGradient(x0, 0, x0 + dx * 0.6, H * 0.85);
    gr.addColorStop(0, `rgba(255,244,210,${a})`); gr.addColorStop(1, 'rgba(255,244,210,0)');
    fx.fillStyle = gr; fx.beginPath(); fx.moveTo(x0, 0); fx.lineTo(x0 + w, 0); fx.lineTo(x0 + w * 2 + dx, H * 0.85); fx.lineTo(x0 + dx, H * 0.85); fx.closePath(); fx.fill();
  }
  fx.restore();
}
let frameAcc = 0, frameN = 0, r3dirty = false;
const g3 = FG.F3.ok && FG.F3.gameInit($('r3'));
function render(dt) {
  // 해상도 바꾸기는 그리기 직전에 (바꾼 프레임이 검게 비지 않게)
  if (G.resizeGL) { G.resizeGL = false; R.resize(W, H, glScale()); }
  drawShadows();
  R.render(G.t, W / H, shc, G.ripples, G.mode === 'menu' ? 0.12 : G.paused ? 0.35 : 0);
  fx.setTransform(DPR, 0, 0, DPR, 0, 0);
  fx.clearRect(0, 0, W, H);
  drawSpecks();
  drawStriders();
  drawLeaves();
  drawParticles();
  drawFallingLeaves();
  drawRays();
  if (G.mode === 'play' && G.state !== 'over') {
    const g = rodGeom();
    // 3D 낚싯대/물고기 (안 되면 2D 그림)
    const o3 = g3 ? FG.F3.gameFrame(frame3()) : null;
    G.tip3 = o3 && o3.tip || null;
    if (G.tip3) { const tp = project(G.tip3.X, G.tip3.Y, G.tip3.Z); g.T = { x: tp.x, y: tp.y }; g.tw = G.tip3; g.spine = o3.spine; }
    r3dirty = !!o3;
    drawRodShadow(g);
    drawBobber(!!o3);
    drawLift(!!o3);
    drawLine(g, !!o3);
    if (!o3) { drawAim2D(g); drawRod(); }
  } else if (r3dirty) { r3dirty = false; FG.F3.gameClear(); }
  drawCardFish();
  drawParade(parade, dt); drawParade(tallyP, dt); updateTally(dt);
  drawShop(dt);
  // 느리면 물 해상도를 낮춤
  frameAcc += dt; frameN++;
  if (frameN >= 90) {
    if (frameAcc / frameN > 1 / 38 && quality > 0.5) { quality = Math.max(0.5, quality - 0.15); G.resizeGL = true; }
    frameAcc = 0; frameN = 0;
  }
}

// ---------- 결과 화면: 잡은 물고기 행진 (왼쪽에서 나와 오른쪽으로 헤엄쳐 감) ----------
function mkParade(id, screen) { const c = $(id); return { c, ctx: c.getContext('2d'), list: [], t: 0, on: false, screen, gap: 1, loop: false }; }
const parade = mkParade('parade', 'scr-result'), tallyP = mkParade('tally-c', 'scr-tally');
function startParade(pr, list, gap, loop) {
  pr.list = list.map((c, i) => ({ c, sp: FG.SPECIES.find(s => s.name === c.name) || FG.SPECIES[0], delay: i * gap }));
  pr.t = 0; pr.on = true; pr.gap = gap; pr.loop = loop;
  if (FG.F3.ok) FG.F3.clearParade();
  const r = pr.c.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1);
  pr.c.width = Math.round((r.width || 800) * d); pr.c.height = Math.round((r.height || 150) * d); pr.d = d;
}
// 물고기 크기: 길이에 비례하되 차이가 너무 크지 않게 (화면에 맞게)
const plen = (c, w, h) => { const hi = Math.min(150, w * 0.26, h * 1.4); return clamp(60 + c.cm * 1.6, hi * 0.58, hi); };
const STEP_T = 0.42; // 한 칸 움직이는 시간 (나머지는 멈춰 있음)
// 하나씩 끊어서 나옴: 새 물고기가 왼쪽에서 들어오면 줄 전체가 한 칸씩 오른쪽으로 밀림. 물고기 사이 간격은 늘 같음
function paradeLayout(pr, w, h) {
  const n = pr.list.length, lens = pr.list.map(it => plen(it.c, w, h)), avg = lens.reduce((a, b) => a + b, 0) / n;
  const GAP = Math.max(24, w * 0.03), X0 = Math.max(14, w * 0.02);
  let k = Math.floor(pr.t / pr.gap) + 1; // 지금까지 나온 수 (결과 화면은 다 나온 뒤에도 빈 칸으로 계속 밀어냄)
  if (!pr.loop) k = Math.min(k, n);
  const p = pr.loop || k < n || pr.t < (n - 1) * pr.gap + STEP_T ? clamp((pr.t - (k - 1) * pr.gap) / STEP_T, 0, 1) : 1;
  const e = p < 1 ? 1 - Math.pow(1 - p, 3) : 1;
  const wd = m => m < n ? lens[m] : avg;
  const xAt = (i, s) => { let x = X0; for (let m = s - 1; m > i; m--) x += wd(m) + GAP; return x + lens[i] / 2; };
  const out = [];
  for (let i = 0; i < Math.min(k, n); i++) {
    const from = i === k - 1 ? -lens[i] * 0.6 : xAt(i, k - 1), x = lerp(from, xAt(i, k), e);
    out.push({ it: pr.list[i], len: lens[i], x, tt: pr.t - i * pr.gap, moving: e < 1 });
  }
  return out;
}
function drawParade(pr, dt) {
  if (!pr.on) return;
  if (!UI.cur || UI.cur.id !== pr.screen) { pr.on = false; return; }
  pr.t += dt;
  const g = pr.ctx, d = pr.d, w = pr.c.width / d, h = pr.c.height / d;
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, pr.c.width, pr.c.height);
  g.setTransform(d, 0, 0, d, 0, 0);
  g.textAlign = 'center'; g.lineJoin = 'round';
  if (!pr.list.length) {
    g.fillStyle = 'rgba(255,255,255,.8)'; g.font = '17px "Jua", sans-serif';
    g.fillText('잡은 물고기가 없어요', w / 2, h / 2 + 6); return;
  }
  let L = paradeLayout(pr, w, h);
  // 결과 화면: 마지막 물고기까지 오른쪽으로 다 나가면 처음부터 다시
  if (pr.loop && L.length === pr.list.length && L[L.length - 1].x - L[L.length - 1].len / 2 > w + 10) { pr.t = 0; L = paradeLayout(pr, w, h); }
  const vis = L.filter(o => o.x - o.len / 2 < w + 10 && o.x + o.len / 2 > -10);
  const in3d = FG.F3.ok && vis.length && FG.F3.drawParade(pr.c, d, vis.map(o => ({ key: o.it, sp: o.it.sp, len: o.len, x: o.x, y: h * 0.42, tt: o.tt })));
  for (const o of vis) {
    const c = o.it.c, x = o.x, len = o.len;
    if (!in3d) {
      const y = h * 0.4 + Math.sin(o.tt * 2.2) * 3;
      g.save();
      g.fillStyle = 'rgba(0,0,0,.2)'; g.beginPath(); g.ellipse(x, h * 0.4 + len * 0.13 + 8, len * 0.42, 4, 0, 0, TAU); g.fill();
      g.translate(x, y); g.rotate(Math.sin(o.tt * 3) * 0.05);
      FG.drawRealFish(g, o.it.sp, len, o.tt * 1.3, 0.06);
      g.restore();
    }
    g.save();
    g.font = '15px "Jua", sans-serif'; g.strokeStyle = 'rgba(8,20,32,.85)'; g.lineWidth = 4;
    g.strokeText(c.name, x, h - 30); g.fillStyle = '#fff'; g.fillText(c.name, x, h - 30);
    const v = c.protect ? '방생 0원' : `+${fmtWon(c.value || 0)}`;
    g.font = '13px "Jua", sans-serif';
    g.strokeText(`${c.cm.toFixed(1)}cm · ${v}`, x, h - 12); g.fillStyle = '#ffe27a'; g.fillText(`${c.cm.toFixed(1)}cm · ${v}`, x, h - 12);
    const st = starsOfCatch(c); g.font = '12px sans-serif'; g.fillStyle = starCol(st); g.strokeText('★'.repeat(st), x, h - 50); g.fillText('★'.repeat(st), x, h - 50);
    g.restore();
  }
}
// 정산: 물고기가 하나씩 나올 때마다 총 수익이 올라감
const tally = { list: [], idx: 0, total: 0, disp: 0, done: true, gap: 1, sum: 0 };
function startTally() {
  const list = G.catches.filter(c => !c.boot);
  Object.assign(tally, { list, idx: 0, total: 0, disp: 0, done: false, gap: clamp(9 / Math.max(1, list.length), 0.7, 1.05), sum: list.reduce((a, c) => a + (c.value || 0), 0) });
  startParade(tallyP, list, tally.gap, false);
  $('t-total').textContent = fmtWon(0); $('t-cur').textContent = '';
  $('t-count').textContent = list.length ? `0 / ${list.length}마리` : '';
  $('t-btns').classList.remove('show'); $('t-skip').classList.remove('hide');
  if (!list.length) finishTally(); else UI.refresh();
}
function tallyText() {
  $('t-total').textContent = fmtWon(Math.floor(tally.disp / 10) * 10);
  $('t-count').textContent = `${tally.idx} / ${tally.list.length}마리`;
}
function updateTally(dt) {
  if (tally.done || !UI.cur || UI.cur.id !== 'scr-tally') return;
  while (tally.idx < tally.list.length && tallyP.t >= tally.idx * tallyP.gap + STEP_T) { // 물고기가 제자리에 멈출 때
    const c = tally.list[tally.idx++]; tally.total += c.value || 0;
    $('t-cur').textContent = `${c.name} ${c.cm.toFixed(1)}cm · ${fmtW(c.kg)}  ${c.protect ? '방생' : '+' + fmtWon(c.value || 0)}`;
    $('t-cur').classList.remove('pop'); void $('t-cur').offsetWidth; $('t-cur').classList.add('pop');
    sfx.tick();
  }
  const gap = tally.total - tally.disp;
  tally.disp += gap * Math.min(1, dt * 4) + Math.sign(gap) * Math.min(Math.abs(gap), 30 * dt);
  tallyText();
  if (tally.idx >= tally.list.length && Math.abs(tally.total - tally.disp) < 1) finishTally();
}
function skipTally() {
  if (tally.done) return;
  // 아직 안 나온 물고기는 한 번에 다 나온 모습으로
  tallyP.t = Math.max(tallyP.t, (tallyP.list.length - 1) * tallyP.gap + STEP_T);
  tally.idx = tally.list.length; tally.total = tally.disp = tally.sum;
  $('t-cur').textContent = '';
  finishTally();
}
function finishTally() {
  tally.done = true; tally.disp = tally.total = tally.sum; if (tally.list.length) tallyText();
  $('t-btns').classList.add('show'); $('t-skip').classList.add('hide');
  if (tally.list.length) sfx.catch(true);
  UI.refresh(document.querySelector('#t-btns .primary'));
}

// ---------- 잡은 물고기 정보창 ----------
const card = { el: $('card'), c: $('cardc'), on: false, vis: 0, f: null, t: 0 };
card.ctx = card.c.getContext('2d');
// 별: 값이 비쌀수록 많음 (1 하양, 2 하늘, 3 노랑, 4 빨강, 5 무지개). 방생하는 물고기는 원래 시세로 계산
const starsOfValue = (v) => v >= 200000 ? 5 : v >= 50000 ? 4 : v >= 10000 ? 3 : v >= 1000 ? 2 : 1;
const starsOfCatch = c => starsOfValue(c.protect ? c.kg * 30000 : c.value || 0);
const STAR_COLS = ['#ffffff', '#ffffff', '#8fd8ff', '#ffd84a', '#ff5a5a', '#ff9ef0'];
const starCol = n => STAR_COLS[n] || '#fff';
const TIER_NAME = ['', '보통', '좋음', '귀함', '아주 귀함', '전설'];
function showCard(f, pts, boot) {
  card.f = f; card.t = 0; card.on = true; card.vis = 4.2;
  $('c-name').textContent = f.sp.name;
  $('c-hab').textContent = boot ? '' : f.sp.hab || '';
  const [w1, w2] = boot ? [fmtW(f.kg || 0.9), ''] : fmtWd(f.kg);
  $('c-w').textContent = w1; $('c-w2').textContent = w2;
  $('c-l').textContent = boot ? '28 cm' : `${f.cm.toFixed(2)} cm`; $('c-l2').textContent = boot ? '' : `${Math.round(f.cm * 10)} mm`;
  $('c-k').textContent = boot ? '-' : f.sp.protect ? '판매 금지' : fmtWon(f.sp.won);
  $('c-pts').textContent = boot ? '쓸모없는 부츠... 0원' : f.sp.protect ? '멸종위기종이라 놓아줬어요 · 0원' : `+${fmtWon(pts)}`;
  const n = boot ? 0 : starsOfValue(f.sp.protect ? f.kg * 30000 : pts);
  $('c-stars').innerHTML = boot ? '' : [0, 1, 2, 3, 4].map(i => `<i class="${i < n ? '' : 'off'}">★</i>`).join('') + `<span>${TIER_NAME[n]}</span>`;
  card.el.dataset.tier = n;
  card.el.querySelector('.ribbon').textContent = boot ? '...?' : f.sp.protect ? '방생' : n >= 5 ? 'LEGEND!' : f.sp.rare ? 'RARE!' : 'GET!';
  card.el.classList.toggle('isbig', !boot && f.sizeN > 0.8);
  card.el.classList.toggle('rare', !boot && !!f.sp.rare);
  card.el.classList.toggle('boot', !!boot);
  const r = card.c.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1);
  card.c.width = Math.round((r.width || 390) * d); card.c.height = Math.round((r.height || 190) * d); card.d = d;
  card.el.classList.add('show');
}
function hideCard(now) { card.el.classList.remove('show'); card.on = false; if (now) card.vis = 0; }
// 정보창이 사라지면 3D 모형도 정리
function updateCard(dt) { if (card.vis > 0) { card.vis -= dt; card.t += dt; if (card.vis <= 0 && FG.F3.ok) FG.F3.clearCard(); } }
function drawCardFish() {
  if (card.vis <= 0 || !card.f) return;
  const g = card.ctx, d = card.d || 1, w = card.c.width / d, h = card.c.height / d, f = card.f;
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, card.c.width, card.c.height);
  g.setTransform(d, 0, 0, d, 0, 0);
  if (f.sp.boot) { g.translate(w / 2, h / 2 + 6); FG.drawRealFish(g, f.sp, h * 0.72, card.t); return; }
  if (FG.F3.ok && FG.F3.drawCard(card.c, f, card.t)) return;
  const len = Math.min(w * 0.8, clamp(56 + f.cm * 3, 80, 230));
  g.translate(w / 2 + len * 0.08, h / 2 + Math.sin(card.t * 2.2) * 3);
  g.scale(-1, 1); // 머리가 왼쪽
  g.rotate(Math.sin(card.t * 1.6) * 0.04);
  FG.drawRealFish(g, f.sp, len, card.t, 0.045);
}

// ---------- HUD ----------
const hud = { score: $('h-score'), count: $('h-count'), time: $('h-time'), timer: $('hud-timer'),
  opp: $('o-money'), spin: document.querySelector('#reel .spin'), spinA: 0, spinT: 0,
  reel: $('reel'), fill: document.querySelector('#reel .fill'), mark: document.querySelector('#reel .mark'), rv: $('reel-val'), need: $('reel-need'), hint: $('hint') };
const last = {};
const setT = (el, key, v) => { if (last[key] !== v) { last[key] = v; el.textContent = v; } };
function hintText() {
  const f = G.interested;
  if (touchUI.on) switch (G.state) {
    case 'ready': return '물 위를 눌러 끌어서 던질 곳을 정하고, 손을 떼면 던져요';
    case 'aiming': return aimOk() ? '손을 떼면 던져요' : '거기는 물이 아니에요';
    case 'waiting':
      if (f && f.st === 'bite') return '지금! 챔질 버튼!';
      if (f && f.st === 'nibble') return '톡톡... 아직 참아요';
      return '찌를 지켜보세요   ·   오른쪽 원판을 돌리면 줄이 감겨요';
    case 'fight':
      if (G.fight.meter > 0) return '더 빨리 돌려요! 놓치겠어요!';
      return '오른쪽 원판을 손가락으로 빙글빙글 돌려요!';
  }
  switch (G.state) {
    case 'intro': return '';
    case 'ready': return '스틱으로 던질 곳을 정하고 놓으면 던져요   ·   버튼: 바로 던지기';
    case 'aiming': return aimOk() ? '놓으면 던져요   ·   위: 멀리  아래: 가까이  왼쪽/오른쪽: 방향' : '거기는 물이 아니에요';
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
  setT(hud.score, 'score', fmtWon(G.money));
  setT(hud.count, 'count', `${G.catches.filter(c => !c.boot).length}마리`);
  if (G.kind === 'duel') {
    setT(hud.time, 'time', String(Math.ceil(G.timeLeft)));
    hud.timer.classList.toggle('warn', G.timeLeft <= 10 && G.state !== 'intro');
    setT(hud.opp, 'opp', fmtWon(G.oppMoney));
  }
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
    const now = performance.now(); hud.spinA += rps * 360 * Math.min(0.1, (now - hud.spinT) / 1000); hud.spinT = now;
    hud.spin.style.transform = `rotate(${hud.spinA % 360}deg)`;
    setT(hud.need, 'need', `노란 선보다 빠르게 돌리세요 (${req.toFixed(1)} 바퀴/초 이상)`);
  }
}
let bannerTO = 0, toastTO = 0;
function toast(text) {
  const t = $('toast'); t.textContent = text; t.classList.add('show');
  clearTimeout(toastTO); toastTO = setTimeout(() => t.classList.remove('show'), 2600);
}
// kind: hit / miss / start / end, sub: 아래 작은 글
function banner(text, ms, kind, sub) {
  const b = $('banner');
  b.querySelector('.bt').textContent = text; b.querySelector('.bs').textContent = sub || '';
  b.className = ''; void b.offsetWidth; b.className = 'show' + (kind ? ' k-' + kind : '');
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
    if (id === 'scr-shop') renderShop();
    if (id === 'scr-rank') showRank();
    if (id === 'scr-name') openName();
    next.classList.add('active');
    UI.refresh(next.querySelector('[data-first]'));
  }
};
// 지금 보이는 고를 수 있는 것들을 다시 모음 (focusEl 에 맞춤)
UI.refresh = function (focusEl) {
  if (!UI.cur) return;
  const prev = UI.items[UI.idx];
  UI.items = [...UI.cur.querySelectorAll('[data-nav]')].filter(el => el.offsetParent !== null);
  const i = UI.items.indexOf(focusEl || prev);
  UI.idx = Math.max(0, i);
  UI.setFocus(UI.idx);
};
UI.setFocus = function (i) {
  if (!UI.items.length) return;
  UI.idx = (i + UI.items.length) % UI.items.length;
  UI.items.forEach((el, k) => el.classList.toggle('focus', k === UI.idx));
  const el = UI.items[UI.idx];
  if (el && el.closest('.shop')) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  if (el && el.dataset.rod) showRodInfo(+el.dataset.rod);
};
UI.handle = function () {
  if (!UI.cur) return;
  const id = UI.cur.id;
  if (inp.navY && (id === 'scr-how' || id === 'scr-rank')) UI.cur.querySelector('.panel').scrollBy({ top: inp.navY * 140, behavior: 'smooth' });
  else if (inp.navY) { UI.setFocus(UI.idx + inp.navY); sfx.tick(); }
  if (inp.navX && id === 'scr-mode') { UI.setFocus(UI.idx + inp.navX); sfx.tick(); }
  const el = UI.items[UI.idx];
  const typing = el && (el.dataset.key === 'name' || el.dataset.key === 'fb');
  if (inp.navX && el && el.dataset.key && !typing) changeSetting(el.dataset.key, inp.navX, false);
  if (inp.actPressed && el) {
    if (typing) el.querySelector('input').focus();
    else if (el.dataset.key) changeSetting(el.dataset.key, 1, true);
    else if (el.dataset.rod) shopAct(+el.dataset.rod);
    else doAct(el.dataset.act);
  }
  if (inp.startPressed) {
    if (id === 'scr-pause') resumeGame();
    else if (id === 'scr-match') { doAct('cancelMatch'); }
    else if (id === 'scr-name') { if (S.named) { UI.show(nameBack); sfx.tick(); } }
    else if (['scr-how', 'scr-set', 'scr-shop', 'scr-rank', 'scr-mode'].includes(id)) { UI.show('scr-main'); sfx.tick(); }
  }
};
function doAct(act) {
  sfx.select();
  switch (act) {
    case 'play': UI.show('scr-mode'); break;
    case 'solo': startGame('solo'); break;
    case 'duel': startMatch(); break;
    case 'cancelMatch': cancelMatch(); UI.show('scr-mode'); break;
    case 'shop': UI.show('scr-shop'); break;
    case 'rank': UI.show('scr-rank'); break;
    case 'how': UI.show('scr-how'); break;
    case 'set': UI.show('scr-set'); break;
    case 'back': UI.show('scr-main'); break;
    case 'resume': resumeGame(); break;
    case 'quit': quitGame(); break;
    case 'skip': skipTally(); break;
    case 'home': goHome(); break;
    case 'name': nameBack = UI.cur ? UI.cur.id : 'scr-main'; UI.show('scr-name'); break;
    case 'randName': $('in-name').value = randName(); break;
    case 'nameOk': confirmName(); break;
  }
}
const OPTS = {
  ctrl: [['auto', '자동'], ['touch', '터치'], ['pad', '컨트롤러']],
  unit: [['kg', 'kg'], ['g', 'g']],
  sound: [[true, '켜기'], [false, '끄기']],
  vibe: [[true, '켜기'], [false, '끄기']],
};
const keyOf = { ctrl: 'ctrl', unit: 'unit', sound: 'sound', vibe: 'vibe' };
function changeSetting(key, dir, cycle) {
  const opts = OPTS[key], k = keyOf[key];
  if (!opts) return;
  let i = opts.findIndex(o => o[0] === S[k]);
  i = cycle ? (i + 1) % opts.length : clamp(i + dir, 0, opts.length - 1);
  S[k] = opts[i][0];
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
  $('set-name').textContent = S.name;
  if (document.activeElement !== $('in-fb')) $('in-fb').value = S.fb;
  const u = netUrl();
  $('fb-state').textContent = !u ? '주소를 넣으면 랭킹과 대결이 켜져요' : FG.Net.valid(u) ? '' : '주소 모양이 이상해요 (…firebaseio.com / …firebasedatabase.app)';
}
$('in-fb').addEventListener('change', e => { S.fb = e.target.value.trim(); saveS(); renderSettings(); });

// ---------- 이름 정하기 ----------
let nameBack = 'scr-main';
function openName() { $('in-name').value = S.name; $('name-err').textContent = ''; }
function confirmName() {
  const v = cleanName($('in-name').value);
  if (v.length < 2) { $('name-err').textContent = '2글자 이상 써 주세요'; sfx.escape(); return; }
  const changed = v !== S.name;
  S.name = v; S.named = true; saveS(); sfx.catch(true);
  if (changed) submitScore();
  toast(`${v} 님, 반가워요!`);
  UI.show(nameBack === 'scr-name' ? 'scr-main' : nameBack);
}
$('in-name').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); confirmName(); } });
$('b-quit').addEventListener('click', e => { initAudio(); e.currentTarget.blur(); if (G.mode === 'play' && G.state !== 'over') quitGame(); });
document.querySelectorAll('[data-nav]').forEach(el => {
  el.setAttribute('tabindex', '-1');
  el.addEventListener('mouseenter', () => { const i = UI.items.indexOf(el); if (i >= 0 && i !== UI.idx) UI.setFocus(i); });
  if (el.dataset.act) el.addEventListener('click', e => { initAudio(); e.currentTarget.blur(); doAct(el.dataset.act); });
});
function updateMainInfo() { $('m-money').textContent = fmtWon(P.money); $('m-rod').textContent = ROD().name; $('m-name').textContent = S.name; updatePadInfo(); }

// ---------- 상점 ----------
const STAT_KEYS = [['reel', '감기'], ['hold', '버티기'], ['luck', '행운'], ['cast', '던지기']];
const STAT_MAX = { reel: 0.5, hold: 0.55, luck: 0.7, cast: 0.35 };
function renderShop() {
  $('s-money').textContent = fmtWon(P.money);
  const box = $('shop-list'); box.innerHTML = '';
  showRodInfo(P.rod);
  RODS.forEach((r, i) => {
    const own = P.owned.includes(i), use = P.rod === i;
    const el = document.createElement('div');
    el.className = 'rod' + (use ? ' using' : own ? ' owned' : P.money >= r.price ? ' can' : ' lack');
    el.dataset.nav = ''; el.dataset.rod = i; if (use) el.dataset.first = '';
    el.innerHTML = '<i class="sw"></i><div class="rn"><b></b><span></span></div><div class="stats"></div><div class="rp"></div>';
    el.querySelector('.sw').style.background = r.col;
    el.querySelector('b').textContent = r.name; el.querySelector('.rn span').textContent = i === 0 ? `${r.note} · 시가 ${fmtWon(r.price)}` : r.note;
    el.querySelector('.stats').innerHTML = STAT_KEYS.map(([k, l]) => `<div><span>${l}</span><em><u style="width:${Math.round(8 + 92 * r[k] / STAT_MAX[k])}%"></u></em></div>`).join('');
    el.querySelector('.rp').textContent = use ? '사용 중' : own ? '장착하기' : fmtWon(r.price);
    // 터치: 처음 누르면 3D로 보여 주고, 한 번 더 누르면 구매/장착
    el.addEventListener('pointerdown', e => { el._pre = shopV.sel; el._pt = e.pointerType; });
    el.addEventListener('click', () => {
      initAudio();
      if (el._pt === 'touch' && el._pre !== i) { const k = UI.items.indexOf(el); if (k >= 0) UI.setFocus(k); sfx.tick(); return; }
      shopAct(i);
    });
    el.addEventListener('mouseenter', () => { const k = UI.items.indexOf(el); if (k >= 0 && k !== UI.idx) UI.setFocus(k); });
    box.appendChild(el);
  });
}
// 왼쪽 3D 진열대: 고른 낚싯대가 빙글빙글
const rodc = $('rodc'), shopV = { sel: 0, drag: null };
function sizeRodStage() {
  const r = rodc.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1);
  if (r.width < 2) return;
  const w = Math.round(r.width * d), h = Math.round(r.height * d);
  if (rodc.width !== w || rodc.height !== h) { rodc.width = w; rodc.height = h; }
}
function showRodInfo(i) {
  shopV.sel = i; const r = RODS[i];
  $('rs-name').textContent = r.name;
  $('rs-price').textContent = P.owned.includes(i) ? (P.rod === i ? '사용 중' : '가지고 있음') : fmtWon(r.price);
  $('rs-note').textContent = r.note;
  $('rs-stats').innerHTML = STAT_KEYS.map(([k, l]) => `<div><span>${l}</span><em><u style="width:${Math.round(8 + 92 * r[k] / STAT_MAX[k])}%"></u></em></div>`).join('');
}
function drawShop(dt) {
  if (!UI.cur || UI.cur.id !== 'scr-shop') return;
  sizeRodStage();
  if (!FG.F3.ok || !FG.F3.drawRod(rodc, shopV.sel, dt)) $('scr-shop').classList.add('no3d');
}
rodc.addEventListener('pointerdown', e => { shopV.drag = e.clientX; rodc.setPointerCapture(e.pointerId); });
rodc.addEventListener('pointermove', e => { if (shopV.drag === null) return; FG.F3.rodDrag && FG.F3.rodDrag(e.clientX - shopV.drag); shopV.drag = e.clientX; });
const dragEnd = () => { if (shopV.drag !== null) { shopV.drag = null; FG.F3.rodDrag && FG.F3.rodDrag(0, true); } };
rodc.addEventListener('pointerup', dragEnd); rodc.addEventListener('pointercancel', dragEnd);
function shopAct(i) {
  const r = RODS[i];
  if (P.owned.includes(i)) { if (P.rod !== i) { P.rod = i; sfx.select(); toast(`${r.name} 장착!`); } }
  else if (P.money >= r.price) { P.money -= r.price; P.owned.push(i); P.rod = i; sfx.catch(true); toast(`${r.name} 구매 완료!`); }
  else { sfx.escape(); toast(`${fmtWon(r.price - P.money)} 더 필요해요`); return; }
  saveP(); renderShop(); UI.refresh(document.querySelector(`#shop-list [data-rod="${i}"]`)); showRodInfo(i);
}

// ---------- 랭킹 ----------
function showRank() {
  const st = $('rank-status');
  $('rank-list').innerHTML = ''; st.textContent = '불러오는 중...';
  const mine = { id: P.id.slice(0, 6), name: S.name, earned: P.earned, wins: P.wins, duels: P.duels };
  const local = msg => { st.textContent = msg; fillRank([mine]); };
  const url = netUrl();
  if (!url) return local('Firebase 주소가 없어 내 기록만 보여요 (설정 → Firebase 주소)');
  submitScore().then(() => FG.Net.rank(url)).then(list => {
    if (!UI.cur || UI.cur.id !== 'scr-rank') return;
    st.textContent = list.length ? '누적 수익 순위' : '아직 기록이 없어요';
    fillRank(list);
  }).catch(() => local('Firebase에 연결할 수 없어 내 기록만 보여요'));
}
function fillRank(list) {
  const ol = $('rank-list'); ol.innerHTML = '';
  const head = document.createElement('li'); head.className = 'head';
  for (const t of ['순위', '이름', '누적 수익', '대결']) { const sp = document.createElement('span'); sp.textContent = t; head.appendChild(sp); }
  ol.appendChild(head);
  list.forEach((r, i) => {
    const li = document.createElement('li'); if (r.id === P.id.slice(0, 6)) li.className = 'me';
    for (const t of [String(i + 1), r.name, fmtWon(r.earned || 0), `${r.wins || 0}승 / ${r.duels || 0}전`]) {
      const sp = document.createElement('span'); sp.textContent = t; li.appendChild(sp);
    }
    ol.appendChild(li);
  });
}

// ---------- 대결 매칭 ----------
function startMatch() {
  if (G.net) { G.net.close(); G.net = null; }
  UI.show('scr-match');
  const box = $('scr-match'); box.classList.remove('found', 'fail');
  $('mt-me').textContent = S.name; $('mt-opp').textContent = '?'; $('mt-cancel').textContent = '취소'; $('mt-time').textContent = '';
  const url = netUrl();
  G.matchT0 = performance.now(); G.matching = true;
  if (!url) return matchFail('Firebase 주소가 없어요. 설정 → Firebase 주소를 입력해 주세요.');
  $('mt-status').textContent = '연결하는 중...';
  const net = FG.Net.duel(url, { id: P.id, name: S.name, rod: P.rod }, {
    queued() { if (G.net === net) $('mt-status').textContent = '상대를 찾는 중...'; },
    match(m) {
      if (G.net !== net) return;
      G.matching = false; box.classList.add('found');
      $('mt-opp').textContent = m.opp.name; $('mt-status').textContent = '상대를 찾았어요!'; $('mt-time').textContent = '';
      sfx.catch(true);
      const now = performance.now();
      const duel = { opp: m.opp, startAt: now + m.in, endAt: now + m.in + m.dur, dur: m.dur };
      setTimeout(() => { if (G.net === net && UI.cur && UI.cur.id === 'scr-match') startGame('duel', duel); }, 1800);
    },
    score(m) {
      if (G.net !== net) return;
      G.oppMoney = m.opp;
      if (m.oppCatch) toast(`${G.duel ? G.duel.opp.name : '상대'}: ${m.oppCatch.name} ${m.oppCatch.cm}cm  +${fmtWon(m.oppValue || 0)}`);
    },
    end(m) {
      if (G.net !== net) return;
      if (G.mode === 'play' && G.kind === 'duel') endGame(m);
      else { G.net = null; net.close(); matchFail('상대가 나갔어요. 다시 찾아 주세요.'); }
    },
    close(failed) {
      if (G.net !== net) return;
      G.net = null;
      if (G.mode === 'play' && G.kind === 'duel') { if (G.state !== 'over') endGame(null, '연결이 끊겨 내 기록으로 판정했어요'); }
      else if (UI.cur && UI.cur.id === 'scr-match') matchFail(failed ? 'Firebase에 연결할 수 없어요. 인터넷과 주소를 확인해 주세요.' : '연결이 끊겼어요.');
    },
  });
  G.net = net;
}
function matchFail(msg) {
  G.matching = false; $('scr-match').classList.add('fail');
  $('mt-status').textContent = msg; $('mt-time').textContent = ''; $('mt-cancel').textContent = '뒤로';
  sfx.escape();
}
function cancelMatch() { G.matching = false; if (G.net) { G.net.close(); G.net = null; } }
function updateMatch() {
  if (G.matching && UI.cur && UI.cur.id === 'scr-match') setT($('mt-time'), 'mt', `${Math.floor((performance.now() - G.matchT0) / 1000)}초째 찾는 중`);
}
function updatePadInfo() {
  const gps = navigator.getGamepads ? [...navigator.getGamepads()].filter(p => p && p.connected) : [];
  const nat = nativePad(); if (nat) gps.push(nat);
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
  W = innerWidth; H = innerHeight; DPR = Math.min(2, devicePixelRatio || 1); K = clamp(H / 800, 0.6, 1.6);
  fxc.width = Math.round(W * DPR); fxc.height = Math.round(H * DPR);
  shc.width = 1400; shc.height = Math.round(1400 / A);
  // 구운 장면보다 화면이 더 넓으면 살짝 확대해서 맞춤
  CAM.fn = CAM.fn0 * Math.max(1, (W / H) / FG.BAKE.aspect);
  R.resize(W, H, glScale());
  R.setCamera({ pos: [CAM.X, CAM.Y, CAM.Z], fw: CAM.fw, up: CAM.up, fn: CAM.fn, ww: A });
  const cr = R.crop(W / H);
  rockL = Object.assign({ cx: cr[0], cy: cr[1] }, R.zbuf);
  if (R.invalidate2d) R.invalidate2d();
  initWorld();
  G.rodX = ROD_X;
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
// 시작: 지형을 만들고 구운 장면 그림을 푼 뒤 화면을 띄움
const loadBar = $('load-fill');
const setLoad = v => { if (loadBar) loadBar.style.width = Math.round(v * 100) + '%'; };
const nap = () => new Promise(r => setTimeout(r, 16));
(async () => {
  await nap();
  FG.genTerrain(A);
  setLoad(0.25); await nap();
  R.setTextures(FG.genDepthTex(512, Math.round(512 / A)));
  setLoad(0.4); await nap();
  try { await R.loadBake(FG.BAKE, f => setLoad(0.4 + f * 0.55)); } catch (e) { console.error(e); }
  lastSize = `${innerWidth}x${innerHeight}`;
  layout();
  setLoad(1); await nap();
  if (S.named) UI.show('scr-main'); else { nameBack = 'scr-main'; UI.show('scr-name'); }
  $('loading').classList.add('done');
  lastT = performance.now();
  requestAnimationFrame(frame);
})();
window.__fishing = { G, inp, S, UI, P, T: { showCard, makeFish, startGame, quitSolo, liftFish, hook, frame3 } };
})();
