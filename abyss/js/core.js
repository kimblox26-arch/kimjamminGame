// 공용 도구: 수학·난수·입력·사운드
export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const d2 = (ax, ay, bx, by) => (ax - bx) ** 2 + (ay - by) ** 2;
export const ri = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
export const rf = (a, b) => a + Math.random() * (b - a);
export const pick = a => a[Math.floor(Math.random() * a.length)];
export const chance = p => Math.random() < p;
export function wpick(list, w) {
  let t = 0;
  for (const it of list) t += w(it);
  let r = Math.random() * t;
  for (const it of list) if ((r -= w(it)) <= 0) return it;
  return list[list.length - 1];
}
export function angDiff(a, b) {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}

// ───────────────────────── 입력 ─────────────────────────
export const input = {
  keys: new Set(), pressed: new Set(),
  mx: 0, my: 0, mdown: false, rdown: false, mclick: false,
  touch: false, stick: { x: 0, y: 0, id: null }, tAtk: false, tSkill: false, tDash: false, tPot: false,
};
export function initInput(canvas) {
  addEventListener('keydown', e => {
    if (e.repeat) return;
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    input.keys.add(k);
    input.pressed.add(k);
    if (['Tab', ' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key) && document.activeElement === document.body) e.preventDefault();
  });
  addEventListener('keyup', e => input.keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key));
  addEventListener('blur', () => { input.keys.clear(); input.mdown = input.rdown = false; });
  canvas.addEventListener('mousemove', e => { input.mx = e.clientX; input.my = e.clientY; input.touch = false; });
  canvas.addEventListener('mousedown', e => { if (e.button === 0) input.mdown = true; if (e.button === 2) input.rdown = true; input.touch = false; });
  addEventListener('mouseup', e => { if (e.button === 0) input.mdown = false; if (e.button === 2) input.rdown = false; });
  canvas.addEventListener('contextmenu', e => e.preventDefault());

  // 터치: 왼쪽 절반 = 가상 조이스틱, 오른쪽 버튼
  if (matchMedia('(pointer: coarse)').matches) { input.touch = true; document.body.classList.add('touch'); }
  const stickEl = document.getElementById('stick'), knob = document.getElementById('knob');
  let ox = 0, oy = 0;
  canvas.addEventListener('touchstart', e => {
    input.touch = true;
    document.body.classList.add('touch');
    for (const t of e.changedTouches) {
      if (t.clientX < innerWidth * 0.55 && input.stick.id === null) {
        input.stick.id = t.identifier; ox = t.clientX; oy = t.clientY;
        stickEl.style.display = 'block';
        stickEl.style.left = ox - 60 + 'px'; stickEl.style.top = oy - 60 + 'px';
        knob.style.transform = 'translate(0,0)';
      }
    }
    e.preventDefault();
  }, { passive: false });
  canvas.addEventListener('touchmove', e => {
    for (const t of e.changedTouches) if (t.identifier === input.stick.id) {
      let dx = t.clientX - ox, dy = t.clientY - oy;
      const l = Math.hypot(dx, dy), m = 50;
      if (l > m) { dx = (dx / l) * m; dy = (dy / l) * m; }
      input.stick.x = dx / m; input.stick.y = dy / m;
      knob.style.transform = `translate(${dx}px,${dy}px)`;
    }
    e.preventDefault();
  }, { passive: false });
  const end = e => {
    for (const t of e.changedTouches) if (t.identifier === input.stick.id) {
      input.stick.id = null; input.stick.x = input.stick.y = 0; stickEl.style.display = 'none';
    }
  };
  canvas.addEventListener('touchend', end);
  canvas.addEventListener('touchcancel', end);
  const bind = (id, key) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('touchstart', e => { input[key] = true; input.touch = true; el.classList.add('on'); e.preventDefault(); e.stopPropagation(); }, { passive: false });
    const up = e => { input[key] = false; el.classList.remove('on'); e.preventDefault(); };
    el.addEventListener('touchend', up); el.addEventListener('touchcancel', up);
  };
  bind('tAtk', 'tAtk'); bind('tSkill', 'tSkill'); bind('tDash', 'tDash'); bind('tPot', 'tPot');
}
export const pressed = k => input.pressed.has(k);
export const held = k => input.keys.has(k);
export function endFrame() { input.pressed.clear(); }

// ───────────────────────── 사운드 (WebAudio 합성) ─────────────────────────
let ac = null, master = null, musicGain = null, noiseBuf = null;
export const audio = { on: true, music: true };
const last = {};
export function initAudio() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  try {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    master = ac.createGain(); master.gain.value = 0.5; master.connect(ac.destination);
    musicGain = ac.createGain(); musicGain.gain.value = 0; musicGain.connect(master);
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  } catch { ac = null; }
}
function tone(f, dur, type = 'square', vol = 0.2, f2 = null, delay = 0) {
  const t = ac.currentTime + delay;
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur, vol = 0.3, freq = 1200, q = 1, delay = 0, type = 'lowpass') {
  const t = ac.currentTime + delay;
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = noiseBuf; f.type = type; f.frequency.value = freq; f.Q.value = q;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f); f.connect(g); g.connect(master); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
}
export function sfx(name, v = 1) {
  if (!ac || !audio.on) return;
  const now = performance.now();
  if (last[name] && now - last[name] < 35) return;
  last[name] = now;
  switch (name) {
    case 'slash': noise(0.12, 0.25 * v, 2400, 2, 0, 'bandpass'); break;
    case 'arrow': tone(900, 0.08, 'triangle', 0.12 * v, 400); break;
    case 'orb': tone(320, 0.18, 'sine', 0.16 * v, 640); break;
    case 'flask': tone(500, 0.1, 'triangle', 0.1 * v, 250); break;
    case 'hit': noise(0.08, 0.2 * v, 900); tone(180, 0.06, 'square', 0.06 * v, 90); break;
    case 'crit': noise(0.1, 0.3 * v, 1800); tone(660, 0.1, 'square', 0.08 * v, 1320); break;
    case 'kill': tone(220, 0.15, 'square', 0.1 * v, 60); noise(0.15, 0.15 * v, 600); break;
    case 'hurt': tone(160, 0.2, 'sawtooth', 0.2 * v, 60); noise(0.15, 0.2 * v, 500); break;
    case 'explode': noise(0.5, 0.5 * v, 400); tone(90, 0.4, 'sine', 0.35 * v, 30); break;
    case 'coin': tone(1300, 0.06, 'square', 0.06 * v); tone(1750, 0.08, 'square', 0.06 * v, null, 0.05); break;
    case 'xp': tone(800 + Math.random() * 300, 0.05, 'sine', 0.05 * v); break;
    case 'level': [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.18, 'triangle', 0.14, null, i * 0.08)); break;
    case 'dash': noise(0.18, 0.18 * v, 1500, 1, 0, 'highpass'); break;
    case 'chest': [392, 523, 659].forEach((f, i) => tone(f, 0.15, 'triangle', 0.12, null, i * 0.06)); break;
    case 'item': tone(880, 0.12, 'sine', 0.12); tone(1320, 0.2, 'sine', 0.1, null, 0.08); break;
    case 'legend': [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.3, 'sine', 0.12, null, i * 0.07)); break;
    case 'potion': tone(400, 0.3, 'sine', 0.15, 900); break;
    case 'shrine': [330, 415, 494, 659].forEach((f, i) => tone(f, 0.5, 'sine', 0.08, null, i * 0.1)); break;
    case 'stairs': tone(300, 0.5, 'triangle', 0.15, 80); noise(0.6, 0.1, 300); break;
    case 'boss': tone(55, 1.2, 'sawtooth', 0.3, 40); noise(1, 0.2, 200); break;
    case 'zap': noise(0.12, 0.2 * v, 4000, 3, 0, 'bandpass'); tone(1200, 0.08, 'sawtooth', 0.06 * v, 300); break;
    case 'freeze': tone(1500, 0.25, 'sine', 0.1, 600); noise(0.2, 0.1, 5000, 1, 0, 'highpass'); break;
    case 'eshoot': tone(260, 0.1, 'square', 0.05 * v, 520); break;
    case 'tele': tone(140, 0.4, 'sine', 0.1, 280); break;
    case 'click': tone(700, 0.04, 'square', 0.06); break;
    case 'buy': tone(1000, 0.06, 'square', 0.08); tone(1500, 0.1, 'square', 0.08, null, 0.06); break;
    case 'deny': tone(150, 0.15, 'square', 0.1); break;
    case 'death': [392, 330, 262, 196].forEach((f, i) => tone(f, 0.4, 'triangle', 0.15, null, i * 0.18)); break;
    case 'win': [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) => tone(f, 0.3, 'triangle', 0.14, null, i * 0.12)); break;
  }
}

// 배경 음악: 생물군마다 다른 근음의 저음 드론 + 느린 아르페지오
let musicNodes = [], arpTimer = null;
export function playMusic(root) {
  if (!ac) return;
  stopMusic();
  if (!audio.music) return;
  musicGain.gain.cancelScheduledValues(ac.currentTime);
  musicGain.gain.setValueAtTime(0, ac.currentTime);
  musicGain.gain.linearRampToValueAtTime(0.16, ac.currentTime + 3);
  for (const [mul, type, vol] of [[1, 'sine', 0.5], [1.5, 'triangle', 0.18], [2.01, 'sine', 0.12]]) {
    const o = ac.createOscillator(), g = ac.createGain(), lfo = ac.createOscillator(), lg = ac.createGain();
    o.type = type; o.frequency.value = root * mul; g.gain.value = vol;
    lfo.frequency.value = 0.07 + Math.random() * 0.1; lg.gain.value = vol * 0.6;
    lfo.connect(lg); lg.connect(g.gain); o.connect(g); g.connect(musicGain);
    o.start(); lfo.start();
    musicNodes.push(o, lfo);
  }
  const scale = [0, 3, 5, 7, 10, 12, 15];
  arpTimer = setInterval(() => {
    if (!audio.music || Math.random() < 0.35) return;
    const f = root * 4 * 2 ** (scale[Math.floor(Math.random() * scale.length)] / 12);
    const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
    o.type = 'sine'; o.frequency.value = f;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.05, t + 0.05); g.gain.exponentialRampToValueAtTime(0.001, t + 2.2);
    o.connect(g); g.connect(musicGain); o.start(t); o.stop(t + 2.3);
  }, 900);
}
export function stopMusic() {
  for (const n of musicNodes) try { n.stop(); } catch { /* 이미 정지 */ }
  musicNodes = [];
  clearInterval(arpTimer);
}
