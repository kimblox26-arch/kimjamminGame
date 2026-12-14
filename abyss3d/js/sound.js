// 공포 분위기 사운드: 모두 WebAudio 실시간 합성 (외부 파일 없음)
let ac = null, master = null, amb = null, nbuf = null, spinOsc = null, spinGain = null;
export const snd = { vol: 0.8 };
const last = {};

export function initSound() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  try {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    master = ac.createGain(); master.gain.value = snd.vol; master.connect(ac.destination);
    amb = ac.createGain(); amb.gain.value = 0; amb.connect(master);
    nbuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    const d = nbuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  } catch { ac = null; }
}
export function setVolume(v) { snd.vol = v; if (master) master.gain.value = v; }

function out(pan = 0, vol = 1) {
  const g = ac.createGain(); g.gain.value = vol;
  if (ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); p.connect(master); }
  else g.connect(master);
  return g;
}
function tone(dst, f, dur, type = 'sine', vol = 0.2, f2 = 0, at = 0, attack = 0.005) {
  const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(10, f2), t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(dst); o.start(t); o.stop(t + dur + 0.05);
  return o;
}
function noise(dst, dur, vol = 0.3, type = 'lowpass', freq = 1000, q = 0.7, at = 0, f2 = 0, attack = 0.002) {
  const t = ac.currentTime + at, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = nbuf; f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
  if (f2) f.frequency.exponentialRampToValueAtTime(f2, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(dst); s.start(t, Math.random()); s.stop(t + dur + 0.05);
}
// 사람 목소리 같은 신음: 톱니파를 포먼트 필터 두 개에 통과
function voice(dst, f, dur, vol, f2, form = [700, 1200], at = 0) {
  const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain();
  o.type = 'sawtooth'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  const vib = ac.createOscillator(), vg = ac.createGain(); vib.frequency.value = 5 + Math.random() * 4; vg.gain.value = f * 0.04; vib.connect(vg); vg.connect(o.frequency);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.08); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  for (const ff of form) { const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = ff; bp.Q.value = 5; o.connect(bp); bp.connect(g); }
  g.connect(dst); o.start(t); vib.start(t); o.stop(t + dur + 0.05); vib.stop(t + dur + 0.05);
}

// name: 효과음 이름, o.dist: 거리(m), o.pan: 좌우(-1~1)
export function play(name, o = {}) {
  if (!ac) return;
  const now = performance.now();
  const gap = o.gap ?? 30;
  if (last[name] && now - last[name] < gap) return;
  last[name] = now;
  const dist = o.dist || 0;
  const v = (o.vol ?? 1) / (1 + dist * 0.12);
  if (v < 0.02) return;
  const d = out(o.pan || 0, v);
  const r = Math.random();
  switch (name) {
    case 'pistol': noise(d, 0.25, 0.9, 'lowpass', 3000, 0.7, 0, 400); tone(d, 160, 0.15, 'sine', 0.6, 50); break;
    case 'shotgun': noise(d, 0.55, 1.1, 'lowpass', 2200, 0.7, 0, 200); tone(d, 90, 0.35, 'sine', 0.9, 35); break;
    case 'ak': noise(d, 0.2, 0.8, 'lowpass', 2600, 0.8, 0, 500); tone(d, 120, 0.12, 'square', 0.25, 50); break;
    case 'sniper': noise(d, 0.9, 1.1, 'lowpass', 4000, 0.6, 0, 150); tone(d, 70, 0.6, 'sine', 1, 30); noise(d, 1.6, 0.2, 'bandpass', 300, 1, 0.2); break;
    case 'minigun': noise(d, 0.09, 0.55, 'lowpass', 2800, 0.8, 0, 800); tone(d, 100, 0.07, 'square', 0.18, 60); break;
    case 'revolver': noise(d, 0.45, 1.1, 'lowpass', 2600, 0.7, 0, 250); tone(d, 110, 0.3, 'sine', 0.9, 40); noise(d, 0.08, 0.3, 'highpass', 4000, 1, 0.02); break;
    case 'smg': noise(d, 0.12, 0.6, 'lowpass', 3200, 0.8, 0, 700); tone(d, 150, 0.06, 'square', 0.15, 70); break;
    case 'xbow': noise(d, 0.12, 0.45, 'bandpass', 1400, 2, 0, 300); tone(d, 220, 0.1, 'triangle', 0.25, 90); break;
    case 'launcher': noise(d, 0.35, 0.8, 'lowpass', 900, 0.7, 0, 150); tone(d, 75, 0.25, 'sine', 0.8, 40); break;
    case 'flame': noise(d, 0.35, 0.45, 'lowpass', 700 + r * 300, 0.6); noise(d, 0.25, 0.15, 'bandpass', 2400, 1, 0.05); break;
    case 'swing': noise(d, 0.22, 0.35, 'bandpass', 900, 1.5, 0, 3500); break;
    case 'slash': noise(d, 0.15, 0.6, 'bandpass', 1800, 1, 0, 600); noise(d, 0.2, 0.5, 'lowpass', 400); break;
    case 'flesh': noise(d, 0.12, 0.5, 'lowpass', 700 + r * 300); tone(d, 120, 0.08, 'sine', 0.3, 60); break;
    case 'head': noise(d, 0.15, 0.7, 'lowpass', 1500); tone(d, 900, 0.06, 'square', 0.15, 300); break;
    case 'ric': tone(d, 2400 + r * 1500, 0.18, 'sine', 0.12, 1200 + r * 500); noise(d, 0.05, 0.3, 'highpass', 3000); break;
    case 'empty': tone(d, 1800, 0.03, 'square', 0.15); break;
    case 'reload': noise(d, 0.06, 0.4, 'highpass', 2000); noise(d, 0.08, 0.4, 'bandpass', 1200, 2, 0.35); break;
    case 'reloadEnd': noise(d, 0.07, 0.5, 'bandpass', 900, 2); tone(d, 600, 0.04, 'square', 0.1, 0, 0.05); break;
    case 'pump': noise(d, 0.1, 0.5, 'bandpass', 700, 2); noise(d, 0.1, 0.5, 'bandpass', 1100, 2, 0.15); break;
    case 'switch': noise(d, 0.08, 0.3, 'bandpass', 1500, 2); break;
    case 'pickup': tone(d, 700, 0.08, 'triangle', 0.25); tone(d, 1050, 0.12, 'triangle', 0.2, 0, 0.07); break;
    case 'weapon': [330, 440, 660].forEach((f, i) => tone(d, f, 0.25, 'triangle', 0.2, 0, i * 0.07)); noise(d, 0.15, 0.4, 'bandpass', 900, 2); break;
    case 'heal': tone(d, 400, 0.4, 'sine', 0.25, 800); break;
    case 'skill': tone(d, 220, 0.5, 'sawtooth', 0.12, 880); tone(d, 330, 0.5, 'triangle', 0.15, 1320, 0.05); break;
    case 'summon': noise(d, 1.2, 0.5, 'lowpass', 300, 2, 0, 80, 0.3); for (let i = 0; i < 6; i++) tone(d, 900 + i * 140, 0.04, 'square', 0.08, 300, 0.15 + i * 0.09); break;
    case 'blink': noise(d, 0.5, 0.45, 'bandpass', 600, 3, 0, 3000, 0.02); tone(d, 1200, 0.3, 'sine', 0.12, 150); break;
    case 'mark': tone(d, 1400, 0.15, 'sine', 0.2); tone(d, 1400, 0.15, 'sine', 0.15, 0, 0.2); tone(d, 2100, 0.3, 'sine', 0.12, 0, 0.4); break;
    case 'revive': tone(d, 300, 0.6, 'triangle', 0.2, 900); tone(d, 600, 0.6, 'sine', 0.15, 1200, 0.2); break;
    case 'join': tone(d, 660, 0.1, 'square', 0.12); tone(d, 990, 0.15, 'square', 0.12, 0, 0.1); break;
    case 'light': tone(d, 2200, 0.02, 'square', 0.1); break;
    case 'step': noise(d, 0.09, 0.22 + r * 0.1, 'lowpass', 300 + r * 200); break;
    case 'water': noise(d, 0.2, 0.25, 'bandpass', 600 + r * 400, 2); break;
    case 'groan': voice(d, 90 + r * 40, 1.2 + r * 0.6, 0.35, 60 + r * 20, [500 + r * 200, 900 + r * 300]); break;
    case 'growl': voice(d, 70 + r * 20, 0.7, 0.4, 50, [400, 800]); noise(d, 0.6, 0.15, 'bandpass', 300, 1); break;
    case 'scream': voice(d, 380 + r * 120, 1.1, 0.45, 220, [1000, 2400]); noise(d, 1, 0.2, 'bandpass', 2200, 1); break;
    case 'shriek': voice(d, 700 + r * 200, 1.6, 0.5, 400, [1400, 3000]); voice(d, 900, 1.4, 0.3, 500, [1800, 3200], 0.1); break;
    case 'attack': voice(d, 160 + r * 40, 0.35, 0.4, 90, [700, 1300]); break;
    case 'die': voice(d, 140 + r * 40, 0.9, 0.35, 50, [600, 1000]); noise(d, 0.3, 0.3, 'lowpass', 300, 1, 0.3); break;
    case 'spit': noise(d, 0.3, 0.5, 'bandpass', 900, 3, 0, 400); voice(d, 200, 0.3, 0.2, 120, [500, 900]); break;
    case 'splat': noise(d, 0.2, 0.4, 'lowpass', 600); break;
    case 'hurt': voice(d, 180 + r * 30, 0.3, 0.5, 120, [600, 1100]); noise(d, 0.15, 0.4, 'lowpass', 500); break;
    case 'explode': noise(d, 1.4, 1.2, 'lowpass', 1200, 0.7, 0, 80); tone(d, 60, 1, 'sine', 1, 25); break;
    case 'slam': noise(d, 0.6, 1, 'lowpass', 500, 0.7, 0, 60); tone(d, 50, 0.5, 'sine', 0.9, 25); break;
    case 'crate': noise(d, 0.3, 0.6, 'bandpass', 500, 1.5); noise(d, 0.2, 0.4, 'bandpass', 1200, 2, 0.1); break;
    case 'note': noise(d, 0.25, 0.3, 'highpass', 2500); break;
    case 'door': noise(d, 1.2, 0.4, 'bandpass', 220, 4, 0, 160); tone(d, 90, 1, 'sawtooth', 0.08, 70); break;
    case 'heart': tone(d, 55, 0.12, 'sine', 0.8, 40); tone(d, 50, 0.14, 'sine', 0.6, 35, 0.18); break;
    case 'static': noise(d, 0.5, 0.25, 'bandpass', 3000, 0.5); break;
    case 'whisper': noise(d, 1.6, 0.18, 'bandpass', 2500 + r * 1500, 6, 0, 1500, 0.4); break;
    case 'roar': voice(d, 60, 2, 0.7, 40, [300, 600]); noise(d, 2, 0.4, 'lowpass', 400); break;
    case 'stinger': {
      const k = Math.floor(r * 4);
      if (k === 0) { tone(d, 2000, 2.5, 'sine', 0.06, 1900); tone(d, 2130, 2.5, 'sine', 0.06, 2050); }
      else if (k === 1) { noise(d, 0.4, 0.5, 'bandpass', 400, 6); noise(d, 0.3, 0.4, 'bandpass', 900, 8, 0.3); }
      else if (k === 2) voice(d, 500, 2.5, 0.15, 300, [1200, 2600]);
      else { for (let i = 0; i < 4; i++) noise(d, 0.12, 0.35, 'lowpass', 500, 1, i * 0.35); }
      break;
    }
    case 'death': tone(d, 220, 2.5, 'sawtooth', 0.15, 40); noise(d, 2.5, 0.4, 'lowpass', 600, 1, 0, 80); break;
    case 'exit': [262, 196, 131].forEach((f, i) => tone(d, f, 0.8, 'triangle', 0.2, 0, i * 0.25)); break;
    case 'click': tone(d, 900, 0.03, 'square', 0.08); break;
    case 'shell': tone(d, 3200 + r * 1200, 0.06, 'triangle', 0.08, 2600); tone(d, 4200 + r * 800, 0.04, 'triangle', 0.05, 0, 0.07); break;
    case 'tick': tone(d, 1400 + r * 200, 0.03, 'square', 0.06); break;
    case 'search': noise(d, 0.35, 0.25, 'bandpass', 1500 + r * 800, 3); break;
    case 'bag': noise(d, 0.18, 0.4, 'bandpass', 2500, 1.5, 0, 900); tone(d, 300, 0.05, 'triangle', 0.1, 0, 0.12); break;
    case 'cash': [880, 1320].forEach((f, i) => tone(d, f, 0.12, 'square', 0.1, 0, i * 0.08)); noise(d, 0.15, 0.2, 'highpass', 4000, 1, 0.05); break;
    case 'deny': tone(d, 160, 0.18, 'square', 0.15, 120); break;
    case 'ui': tone(d, 660, 0.03, 'square', 0.07); break;
    case 'alarm': [0, 0.45].forEach(t => tone(d, 880, 0.3, 'square', 0.12, 660, t)); break;
    case 'gen': noise(d, 2.5, 0.6, 'lowpass', 220, 2, 0, 120, 0.8); tone(d, 50, 2.5, 'sawtooth', 0.12, 60); break;
    case 'extract': [392, 523, 659, 784].forEach((f, i) => tone(d, f, 0.5, 'triangle', 0.2, 0, i * 0.15)); break;
    case 'lock': noise(d, 0.08, 0.5, 'bandpass', 1800, 4); noise(d, 0.12, 0.5, 'bandpass', 900, 4, 0.12); break;
  }
}

// 미니건 회전음
export function spin(level) {
  if (!ac) return;
  if (level > 0 && !spinOsc) {
    spinOsc = ac.createOscillator(); spinGain = ac.createGain();
    spinOsc.type = 'sawtooth'; spinGain.gain.value = 0;
    const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
    spinOsc.connect(f); f.connect(spinGain); spinGain.connect(master); spinOsc.start();
  }
  if (spinOsc) {
    spinOsc.frequency.setTargetAtTime(60 + level * 260, ac.currentTime, 0.05);
    spinGain.gain.setTargetAtTime(level * 0.12, ac.currentTime, 0.05);
    if (level <= 0) { const o = spinOsc; spinOsc = null; setTimeout(() => { try { o.stop(); } catch { /* 정지됨 */ } }, 300); }
  }
}

// 배경: 낮은 드론 + 바람 + 가끔 들려오는 섬뜩한 소리
let ambNodes = [], stingT = null;
export function ambience(root = 45, on = true) {
  if (!ac) return;
  for (const n of ambNodes) try { n.stop(); } catch { /* 정지됨 */ }
  ambNodes = [];
  clearTimeout(stingT);
  amb.gain.cancelScheduledValues(ac.currentTime);
  if (!on) { amb.gain.value = 0; return; }
  amb.gain.setValueAtTime(0, ac.currentTime); amb.gain.linearRampToValueAtTime(0.5, ac.currentTime + 4);
  for (const [m, type, v] of [[1, 'sawtooth', 0.05], [1.007, 'sawtooth', 0.05], [1.5, 'sine', 0.08], [0.5, 'sine', 0.2]]) {
    const o = ac.createOscillator(), g = ac.createGain(), f = ac.createBiquadFilter(), l = ac.createOscillator(), lg = ac.createGain();
    o.type = type; o.frequency.value = root * m; f.type = 'lowpass'; f.frequency.value = 180; g.gain.value = v;
    l.frequency.value = 0.05 + Math.random() * 0.08; lg.gain.value = v * 0.8; l.connect(lg); lg.connect(g.gain);
    o.connect(f); f.connect(g); g.connect(amb); o.start(); l.start();
    ambNodes.push(o, l);
  }
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), l = ac.createOscillator(), lg = ac.createGain();
  s.buffer = nbuf; s.loop = true; f.type = 'bandpass'; f.frequency.value = 400; f.Q.value = 0.8; g.gain.value = 0.06;
  l.frequency.value = 0.07; lg.gain.value = 250; l.connect(lg); lg.connect(f.frequency);
  s.connect(f); f.connect(g); g.connect(amb); s.start(); l.start();
  ambNodes.push(s, l);
  const sting = () => { play('stinger', { dist: 6 + Math.random() * 20, pan: Math.random() * 2 - 1, vol: 0.8 }); stingT = setTimeout(sting, 14000 + Math.random() * 26000); };
  stingT = setTimeout(sting, 9000);
}
