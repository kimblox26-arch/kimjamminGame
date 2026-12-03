'use strict';
/* 모든 소리는 WebAudio 로 실시간 합성 (울음소리, 골골송, 털 스치는 소리, 배경음악, UI) */
const Snd = (() => {
  let ac = null, master, sfxBus, voiceBus, musicBus, verbIn, noiseBuf, purrGain, purrLfo, rustleGain, musicTimer = null;
  const on = { music: true, sfx: true, meow: true, purr: true };
  let volume = 0.8, nextChordT = 0, chordIdx = 0;

  function impulse(sec) {
    const len = (ac.sampleRate * sec) | 0, b = ac.createBuffer(2, len, ac.sampleRate);
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
    return b;
  }
  function init() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    ac = new AC();
    master = ac.createGain(); master.gain.value = volume;
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 3;
    master.connect(comp); comp.connect(ac.destination);
    const verb = ac.createConvolver(); verb.buffer = impulse(3);
    verbIn = ac.createGain(); const vOut = ac.createGain(); vOut.gain.value = 0.3;
    verbIn.connect(verb); verb.connect(vOut); vOut.connect(master);
    const bus = (send, g = 1) => { const b = ac.createGain(); b.gain.value = g; b.connect(master); const s = ac.createGain(); s.gain.value = send; b.connect(s); s.connect(verbIn); return b; };
    sfxBus = bus(0.2); voiceBus = bus(0.35); musicBus = bus(0.9, 0);
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    { const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    setupPurr(); setupRustle(); setMusic(on.music);
  }
  function setupPurr() {
    const src = ac.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420; lp.Q.value = 0.7;
    const pk = ac.createBiquadFilter(); pk.type = 'peaking'; pk.frequency.value = 130; pk.gain.value = 12; pk.Q.value = 1;
    const am = ac.createGain(); am.gain.value = 0;
    purrLfo = ac.createOscillator(); purrLfo.frequency.value = 25;
    const sh = ac.createWaveShaper(), cv = new Float32Array(256);
    for (let i = 0; i < 256; i++) { const x = i / 127.5 - 1; cv[i] = Math.pow(Math.max(0, x), 1.6); }
    sh.curve = cv; purrLfo.connect(sh); sh.connect(am.gain);
    purrGain = ac.createGain(); purrGain.gain.value = 0;
    src.connect(lp); lp.connect(pk); pk.connect(am); am.connect(purrGain); purrGain.connect(master);
    src.start(); purrLfo.start();
  }
  function setPurr(level, breath) {
    if (!ac) return;
    const v = on.purr ? level * (0.55 + 0.45 * breath) * 0.95 : 0;
    purrGain.gain.setTargetAtTime(v, ac.currentTime, 0.08);
    purrLfo.frequency.setTargetAtTime(breath > 0.5 ? 23.5 : 27, ac.currentTime, 0.2);
  }
  function setupRustle() {
    const src = ac.createBufferSource(); src.buffer = noiseBuf; src.loop = true; src.playbackRate.value = 0.7;
    const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1300;
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 6500;
    rustleGain = ac.createGain(); rustleGain.gain.value = 0;
    src.connect(hp); hp.connect(lp); lp.connect(rustleGain); rustleGain.connect(sfxBus); src.start();
  }
  function setRustle(v) { if (!ac) return; rustleGain.gain.setTargetAtTime(on.sfx ? Math.min(0.11, v * 0.09) : 0, ac.currentTime, 0.05); }

  // ── 고양이 울음: 성대 펄스(배음) + 지터 + 세 포먼트(F1·F2·F3)가 '므-이-아-오' 로 움직이는 입 모양 ──
  // 각 곡선은 [시간(초), 값]. f = 음높이, F1~F3 = 포먼트, o = 입 벌림(0 닫힘 'm' ~ 1 활짝)
  const MEOWS = {
    meow: { d: 0.92, g: 0.55, f: [[0, 520], [0.12, 700], [0.38, 770], [0.65, 690], [0.92, 430]],
      F1: [[0, 420], [0.1, 620], [0.32, 1050], [0.62, 960], [0.92, 560]], F2: [[0, 1950], [0.1, 2150], [0.32, 1750], [0.62, 1450], [0.92, 950]],
      F3: [[0, 3300], [0.3, 3500], [0.92, 2700]], o: [[0, 0.05], [0.07, 0.55], [0.25, 1], [0.66, 0.85], [0.92, 0.12]] },
    meow2: { d: 1.25, g: 0.5, rough: 0.5, f: [[0, 430], [0.2, 610], [0.55, 650], [0.95, 560], [1.25, 360]],
      F1: [[0, 380], [0.15, 700], [0.5, 1000], [0.95, 820], [1.25, 480]], F2: [[0, 1800], [0.15, 2000], [0.5, 1600], [0.95, 1200], [1.25, 850]],
      F3: [[0, 3100], [0.5, 3300], [1.25, 2600]], o: [[0, 0.05], [0.12, 0.6], [0.4, 1], [0.95, 0.75], [1.25, 0.08]] },
    mew: { d: 0.42, g: 0.45, f: [[0, 820], [0.1, 1080], [0.42, 760]],
      F1: [[0, 700], [0.1, 1100], [0.42, 800]], F2: [[0, 2200], [0.1, 2300], [0.42, 1700]], F3: [[0, 3600], [0.42, 3200]], o: [[0, 0.2], [0.05, 0.9], [0.3, 0.8], [0.42, 0.1]] },
    nya: { d: 0.6, g: 0.6, rough: 0.35, f: [[0, 760], [0.07, 1120], [0.3, 980], [0.6, 560]],
      F1: [[0, 600], [0.07, 1250], [0.35, 1100], [0.6, 700]], F2: [[0, 2300], [0.07, 1900], [0.6, 1150]], F3: [[0, 3500], [0.6, 2900]], o: [[0, 0.3], [0.04, 1], [0.4, 0.9], [0.6, 0.1]] },
    mrrp: { d: 0.5, g: 0.5, trill: 1, f: [[0, 300], [0.22, 440], [0.5, 390]],
      F1: [[0, 350], [0.25, 650], [0.5, 480]], F2: [[0, 1500], [0.25, 1700], [0.5, 1300]], F3: [[0, 2800], [0.5, 2700]], o: [[0, 0.15], [0.2, 0.5], [0.5, 0.2]] },
    yawn: { d: 1.4, g: 0.3, breathy: 1, f: [[0, 360], [0.45, 560], [1.4, 280]],
      F1: [[0, 400], [0.5, 1000], [1.4, 450]], F2: [[0, 1500], [0.5, 1400], [1.4, 900]], F3: [[0, 2800], [1.4, 2500]], o: [[0, 0.2], [0.5, 1], [1.4, 0.1]] },
  };
  let glottal = null;
  function curve(param, pts, t0, mul, add = 0) { param.setValueAtTime(pts[0][1] * mul + add, t0); for (let i = 1; i < pts.length; i++) param.linearRampToValueAtTime(pts[i][1] * mul + add, t0 + pts[i][0]); }
  function meow(kind = 'meow', pitch = 1) {
    if (!ac || !on.meow) return;
    if (kind === 'meow' && Math.random() < 0.35) kind = 'meow2';
    const M = MEOWS[kind]; if (!M) return;
    if (!glottal) { // 성대 펄스 스펙트럼: 배음이 -12dB/oct 로 줄고 짝수 배음이 약간 약함
      const n = 48, re = new Float32Array(n), im = new Float32Array(n);
      for (let k = 1; k < n; k++) im[k] = Math.pow(k, -1.25) * (k % 2 ? 1 : 0.75);
      glottal = ac.createPeriodicWave(re, im);
    }
    const sp = 0.95 + Math.random() * 0.1, t = ac.currentTime + 0.02, p = pitch * (0.93 + Math.random() * 0.14), d = M.d * sp, end = t + d + 0.08;
    const sc = pts => pts.map(([a, v]) => [a * sp, v]);
    const o = ac.createOscillator(); o.setPeriodicWave(glottal); curve(o.frequency, sc(M.f), t, p);
    // 비브라토 + 불규칙한 떨림(지터)
    const vib = ac.createOscillator(); vib.frequency.value = 5 + Math.random() * 2.5;
    const vg = ac.createGain(); vg.gain.value = 7 * p; vib.connect(vg); vg.connect(o.frequency);
    const jn = ac.createBufferSource(); jn.buffer = noiseBuf; const jl = ac.createBiquadFilter(); jl.type = 'lowpass'; jl.frequency.value = 45;
    const jg = ac.createGain(); jg.gain.value = 40 * p * (1 + (M.rough || 0) * 2); jn.connect(jl); jl.connect(jg); jg.connect(o.frequency);
    // 거친 소리: 성대 진동을 70Hz 로 약간 흔듦
    const src = ac.createGain(); src.gain.value = 1; o.connect(src);
    if (M.rough) { const r = ac.createOscillator(); r.frequency.value = 62 + Math.random() * 20; const rg = ac.createGain(); rg.gain.value = 0.35 * M.rough; r.connect(rg); rg.connect(src.gain); r.start(t); r.stop(end); }
    // 숨소리(기식음): 성대 소리와 같은 포먼트를 통과
    const ns = ac.createBufferSource(); ns.buffer = noiseBuf; const nh = ac.createBiquadFilter(); nh.type = 'highpass'; nh.frequency.value = 900;
    const ng = ac.createGain(); ng.gain.setValueAtTime(M.breathy ? 0.5 : 0.05, t); ng.gain.linearRampToValueAtTime(M.breathy ? 0.6 : 0.16, t + d);
    ns.connect(nh); nh.connect(ng);
    // 입 모양: 포먼트 3개 병렬 + 입 벌림에 따른 저역통과·음량
    const mouth = ac.createBiquadFilter(); mouth.type = 'lowpass'; mouth.Q.value = 0.7; curve(mouth.frequency, sc(M.o), t, 5200, 450);
    [[M.F1, 110, 1.0], [M.F2, 170, 0.55], [M.F3, 260, 0.28]].forEach(([F, bw, g]) => {
      const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; curve(bp.frequency, sc(F), t, p > 1.15 ? 1.08 : 1);
      bp.Q.value = (F[1] ? F[1][1] : F[0][1]) / bw;
      const gg = ac.createGain(); gg.gain.value = g * 3.2; src.connect(bp); ng.connect(bp); bp.connect(gg); gg.connect(mouth);
    });
    const env = ac.createGain(); curve(env.gain, sc(M.o).map(([a, v]) => [a, Math.max(0.0001, Math.pow(v, 0.8))]), t, M.g);
    env.gain.linearRampToValueAtTime(0.0001, t + d + 0.06);
    mouth.connect(env);
    if (M.trill) {
      const tr = ac.createOscillator(); tr.frequency.value = 28; const tg = ac.createGain();
      tg.gain.setValueAtTime(0.5 * M.g, t); tg.gain.linearRampToValueAtTime(0, t + 0.25 * sp);
      tr.connect(tg); tg.connect(env.gain); tr.start(t); tr.stop(end);
    }
    const out = ac.createGain(); out.gain.value = 0.62; env.connect(out); out.connect(voiceBus);
    jn.loop = ns.loop = true;
    o.start(t); vib.start(t); jn.start(t, Math.random() * 2); ns.start(t, Math.random() * 2);
    for (const n of [o, vib, jn, ns]) n.stop(end);
  }

  // ── UI / 효과음 ──
  const ok = () => ac && on.sfx;
  function tone(type, f0, f1, dur, g, when = 0) {
    const t = ac.currentTime + when, o = ac.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.7);
    const e = ac.createGain(); e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(g, t + 0.008); e.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(e); e.connect(sfxBus); o.start(t); o.stop(t + dur + 0.05);
  }
  function nz(freq, q, dur, g, when = 0, to) {
    const t = ac.currentTime + when, s = ac.createBufferSource(); s.buffer = noiseBuf;
    const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(freq, t);
    if (to) { f.frequency.exponentialRampToValueAtTime(to, t + dur * 0.5); f.frequency.exponentialRampToValueAtTime(freq * 1.2, t + dur); }
    const e = ac.createGain(); e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(g, t + (to ? dur * 0.4 : 0.004)); e.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(e); e.connect(sfxBus); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  const ui = {
    pop() { if (!ok()) return; tone('sine', 520, 900, 0.14, 0.22); tone('triangle', 1040, 1500, 0.08, 0.05); },
    soft() { if (!ok()) return; tone('sine', 700, 600, 0.1, 0.12); },
    tick(v) { if (!ok()) return; tone('triangle', v ? 1400 : 900, v ? 1900 : 650, 0.07, 0.13); nz(4200, 2, 0.03, 0.07); },
    whoosh() { if (!ok()) return; nz(350, 0.9, 0.75, 0.22, 0, 2400); },
    chime() { if (!ok()) return; [1318.5, 1975.5, 2637].forEach((f, i) => tone('sine', f, f, 1.5, 0.07, i * 0.07)); },
    sparkle() { if (!ok()) return; [2093, 2637, 3136].forEach((f, i) => tone('sine', f, f * 1.01, 0.5, 0.035, i * 0.05)); },
    thunk() { if (!ok()) return; tone('sine', 170, 70, 0.2, 0.35); nz(1800, 1.3, 0.05, 0.16); },
    poof() { if (!ok()) return; nz(900, 0.6, 0.45, 0.2, 0, 3000); tone('sine', 300, 900, 0.25, 0.08); },
    boing() {
      if (!ok()) return; const t = ac.currentTime, o = ac.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(160, t); o.frequency.exponentialRampToValueAtTime(420, t + 0.12); o.frequency.exponentialRampToValueAtTime(240, t + 0.5);
      const l = ac.createOscillator(); l.frequency.value = 16; const lg = ac.createGain(); lg.gain.setValueAtTime(70, t); lg.gain.exponentialRampToValueAtTime(1, t + 0.5);
      l.connect(lg); lg.connect(o.frequency);
      const e = ac.createGain(); e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(0.25, t + 0.02); e.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
      o.connect(e); e.connect(sfxBus); o.start(t); l.start(t); o.stop(t + 0.6); l.stop(t + 0.6);
    },
  };

  // ── 잔잔한 배경 음악 (패드 + 뮤직박스) ──
  const CHORDS = [[53, 57, 60, 64, 41], [52, 55, 59, 62, 40], [50, 53, 57, 60, 38], [48, 52, 55, 59, 36]];
  const MEL = [72, 74, 76, 79, 81, 84, 86];
  const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
  function pad(f, t, dur, g) {
    [0, 6].forEach((det, k) => {
      const o = ac.createOscillator(); o.type = k ? 'triangle' : 'sine'; o.frequency.value = f; o.detune.value = det - 3;
      const lp = ac.createBiquadFilter(); lp.frequency.value = 1300;
      const e = ac.createGain(), gg = g * (k ? 0.45 : 1);
      e.gain.setValueAtTime(0.0001, t); e.gain.linearRampToValueAtTime(gg, t + 1.8);
      e.gain.setValueAtTime(gg, t + dur - 0.2); e.gain.linearRampToValueAtTime(0.0001, t + dur + 2.2);
      o.connect(lp); lp.connect(e); e.connect(musicBus); o.start(t); o.stop(t + dur + 2.4);
    });
  }
  function bell(f, t, g) {
    const o = ac.createOscillator(); o.frequency.value = f;
    const m = ac.createOscillator(); m.frequency.value = f * 2;
    const mg = ac.createGain(); mg.gain.setValueAtTime(f * 1.1, t); mg.gain.exponentialRampToValueAtTime(f * 0.04, t + 1.2);
    m.connect(mg); mg.connect(o.frequency);
    const e = ac.createGain(); e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(g, t + 0.01); e.gain.exponentialRampToValueAtTime(0.0001, t + 2.6);
    o.connect(e); e.connect(musicBus); o.start(t); m.start(t); o.stop(t + 2.7); m.stop(t + 2.7);
  }
  function schedule() {
    const now = ac.currentTime; if (nextChordT < now) nextChordT = now + 0.1;
    while (nextChordT < now + 1.0) {
      const C = CHORDS[chordIdx % 4], T = nextChordT, D = 4.8;
      C.forEach((m, i) => pad(mtof(m), T, D, i === 4 ? 0.05 : 0.026));
      for (let k = 0; k < 8; k++) if (Math.random() < 0.5) bell(mtof(MEL[(Math.random() * MEL.length) | 0]), T + k * 0.6 + Math.random() * 0.04, 0.025 + Math.random() * 0.02);
      chordIdx++; nextChordT += D;
    }
  }
  function setMusic(v) {
    on.music = v; if (!ac) return;
    musicBus.gain.setTargetAtTime(v ? 0.6 : 0, ac.currentTime, 0.6);
    if (v && !musicTimer) { schedule(); musicTimer = setInterval(schedule, 300); }
    if (!v && musicTimer) { clearInterval(musicTimer); musicTimer = null; }
  }
  function setVolume(v) { volume = v; if (ac) master.gain.setTargetAtTime(v, ac.currentTime, 0.05); }
  function pause(p) { if (ac) { if (p) ac.suspend(); else ac.resume(); } }
  return { init, on, meow, pause, setPurr, setRustle, ui, setMusic, setVolume, get ready() { return !!ac; } };
})();
