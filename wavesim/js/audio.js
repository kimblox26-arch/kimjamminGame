/* 파도 시뮬레이터 - audio.js : 모든 소리는 WebAudio로 실시간 합성 */
(function (root) {
'use strict';
const WS = root.WS;
let ac = null, master, noise, ambG, rumbleG, sirenG, muted = false;
const last = {};
function env(g, t, a, peak, d) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
function nz(t, dur, type, freq, q, peak, a, out) {
  const s = ac.createBufferSource(); s.buffer = noise; s.loop = true;
  const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q || 0.7;
  const g = ac.createGain(); env(g, t, a || 0.005, peak, dur);
  s.connect(f).connect(g).connect(out || master);
  s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.1);
  return f;
}
function tone(t, type, f0, f1, dur, peak, a) {
  const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t);
  if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = ac.createGain(); env(g, t, a || 0.004, peak, dur);
  o.connect(g).connect(master); o.start(t); o.stop(t + dur + 0.1);
}
function att(x) {
  if (x == null) return 1;
  const V = WS.view, vw = (WS.Draw.size().W || 800) / V.z;
  const d = Math.abs(x - V.x);
  return Math.max(0, Math.min(1, 1.25 - d / (vw * 0.9))) * Math.min(1, 0.35 + V.z / 10);
}
WS.Audio = {
  init() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ac = new AC();
    master = ac.createGain(); master.gain.value = muted ? 0 : 0.85; master.connect(ac.destination);
    noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const loop = (freq, type) => { const s = ac.createBufferSource(); s.buffer = noise; s.loop = true; const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; const g = ac.createGain(); g.gain.value = 0; s.connect(f).connect(g).connect(master); s.start(); return g; };
    ambG = loop(520, 'lowpass'); rumbleG = loop(110, 'lowpass');
    sirenG = ac.createGain(); sirenG.gain.value = 0; sirenG.connect(master);
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2200; lp.connect(sirenG);
    const lfo = ac.createOscillator(); lfo.frequency.value = 0.2;
    for (const [type, f, a, k] of [['sawtooth', 560, 0.35, 190], ['square', 840, 0.08, 285], ['triangle', 280, 0.3, 95]]) {
      const o = ac.createOscillator(); o.type = type; o.frequency.value = f;
      const lg = ac.createGain(); lg.gain.value = k; lfo.connect(lg).connect(o.frequency);
      const g = ac.createGain(); g.gain.value = a; o.connect(g).connect(lp); o.start();
    }
    lfo.start();
  },
  suspend(s) { if (ac) { if (s) ac.suspend(); else ac.resume(); } },
  mute(m) { muted = m; if (master) master.gain.value = m ? 0 : 0.85; },
  isMuted: () => muted,
  update(surf, flood) {
    if (!ac) return;
    const t = ac.currentTime;
    ambG.gain.setTargetAtTime(0.03 + 0.22 * Math.min(1, surf), t, 0.3);
    rumbleG.gain.setTargetAtTime(Math.min(0.9, flood), t, 0.4);
    let sg = 0;
    if (WS.alarm.on) {
      let dm = 1e9; for (const s of WS.siren()) dm = Math.min(dm, Math.abs(s.x - WS.view.x));
      sg = dm > 1e8 ? 0 : 0.05 + 0.17 * Math.max(0, 1 - dm / 500);
    }
    sirenG.gain.setTargetAtTime(sg, t, 0.25);
  },
  play(n, x, v) {
    if (!ac || muted || ac.state !== 'running') return;
    const now = performance.now();
    const gap = { splash: 110, glass: 60, crash: 150, thud: 90, crack: 120, slip: 300, build: 50, sand: 80, rumble: 400, boom: 500, remove: 80, click: 30 }[n] || 100;
    if (last[n] && now - last[n] < gap) return;
    last[n] = now;
    const a = att(x) * (v == null ? 1 : v);
    if (a < 0.02 && n !== 'click') return;
    const t = ac.currentTime;
    switch (n) {
      case 'splash': nz(t, 0.7, 'bandpass', 700 + Math.random() * 500, 0.6, 0.5 * a, 0.02); nz(t, 0.35, 'lowpass', 220, 0.7, 0.4 * a); break;
      case 'glass': for (let k = 0; k < 4; k++) tone(t + k * 0.03, 'sine', 2600 + Math.random() * 3000, 0, 0.25, 0.12 * a); nz(t, 0.18, 'highpass', 3500, 0.7, 0.3 * a); break;
      case 'crash': nz(t, 0.7, 'lowpass', 900, 0.8, 0.6 * a); tone(t, 'sine', 90, 40, 0.3, 0.5 * a); break;
      case 'rumble': nz(t, 2.8, 'lowpass', 260, 0.8, 0.8 * a, 0.3); tone(t, 'sine', 55, 30, 1.5, 0.5 * a, 0.1); break;
      case 'boom': nz(t, 1.6, 'lowpass', 500, 0.9, 0.9 * a); tone(t, 'sine', 70, 28, 1.2, 0.8 * a); break;
      case 'thud': tone(t, 'sine', 75, 38, 0.22, 0.45 * a); break;
      case 'crack': nz(t, 0.12, 'highpass', 1800, 0.7, 0.35 * a); tone(t, 'square', 140, 60, 0.12, 0.12 * a); break;
      case 'slip': { const f = nz(t, 0.35, 'bandpass', 1500, 2, 0.12 * a, 0.03); f.frequency.exponentialRampToValueAtTime(400, t + 0.3); break; }
      case 'build': tone(t, 'square', 180, 120, 0.08, 0.12); nz(t, 0.08, 'lowpass', 600, 0.7, 0.2); break;
      case 'sand': nz(t, 0.18, 'bandpass', 2500, 0.8, 0.15); break;
      case 'remove': tone(t, 'triangle', 500, 200, 0.12, 0.12); break;
      case 'click': tone(t, 'triangle', 900, 700, 0.05, 0.08); break;
    }
  }
};
WS.hooks.sound = (n, x, v) => WS.Audio.play(n, x, v);
})(typeof window !== 'undefined' ? window : globalThis);
