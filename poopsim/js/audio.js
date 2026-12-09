// 모든 소리를 WebAudio로 실시간 합성 (파일 없음). 화장실 타일 잔향 포함.
const rand = (a, b) => a + Math.random() * (b - a);

class Sound {
  constructor() { this.ctx = null; this.sfxVol = 0.9; this.musicVol = 0.45; this.music = null; }

  init() {
    if (this.ctx) { this.ctx.state === 'suspended' && this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const c = this.ctx = new AC();
    this.master = c.createGain();
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
    this.master.connect(comp); comp.connect(c.destination);
    this.sfx = c.createGain(); this.sfx.gain.value = this.sfxVol; this.sfx.connect(this.master);
    this.mus = c.createGain(); this.mus.gain.value = this.musicVol; this.mus.connect(this.master);
    // 화장실 잔향 (밝고 긴 타일 반사)
    const len = c.sampleRate * 1.7, ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
      for (let k = 0; k < 14; k++) { const p = (rand(0.004, 0.07) * c.sampleRate) | 0; d[p] += rand(-0.8, 0.8); }
    }
    const conv = c.createConvolver(); conv.buffer = ir;
    this.wet = c.createGain(); this.wet.gain.value = 0.55; this.wet.connect(conv);
    const rv = c.createGain(); rv.gain.value = 0.6; conv.connect(rv); rv.connect(this.sfx);
    const nb = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), nd = nb.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    this.nbuf = nb;
  }
  setVolumes(sfx, music) {
    this.sfxVol = sfx; this.musicVol = music;
    if (this.ctx) { this.sfx.gain.setTargetAtTime(sfx, this.ctx.currentTime, 0.05); this.mus.gain.setTargetAtTime(music, this.ctx.currentTime, 0.05); }
  }
  get t() { return this.ctx.currentTime; }
  ok() { return this.ctx && this.ctx.state === 'running'; }

  // ---------- 기본 부품 ----------
  osc(type, f, t) { const o = this.ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); return o; }
  gain(v = 0) { const g = this.ctx.createGain(); g.gain.value = v; return g; }
  filt(type, f, Q = 1) { const b = this.ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = Q; return b; }
  noise(t, dur) { const s = this.ctx.createBufferSource(); s.buffer = this.nbuf; s.loop = true; s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.1); return s; }
  out(node, wet = 0.3, pan = 0) {
    let n = node;
    if (pan && this.ctx.createStereoPanner) { const p = this.ctx.createStereoPanner(); p.pan.value = pan; node.connect(p); n = p; }
    n.connect(this.sfx);
    if (wet > 0) { const w = this.gain(wet); n.connect(w); w.connect(this.wet); }
  }
  env(param, t, a, peak, d, end = 0.0001) {
    param.setValueAtTime(0.0001, t); param.exponentialRampToValueAtTime(peak, t + a); param.exponentialRampToValueAtTime(end, t + a + d);
  }
  chain(...n) { for (let i = 0; i < n.length - 1; i++) n[i].connect(n[i + 1]); return n[n.length - 1]; }

  // ---------- 발걸음 (구두 + 타일) ----------
  step(vol = 1) {
    if (!this.ok()) return; const t = this.t;
    const n = this.noise(t, 0.12), b = this.filt('bandpass', rand(1700, 2700), 1.3), g = this.gain();
    this.env(g.gain, t, 0.003, 0.35 * vol, 0.07); this.out(this.chain(n, b, g), 0.35);
    const o = this.osc('sine', rand(110, 140), t), g2 = this.gain();
    o.frequency.exponentialRampToValueAtTime(55, t + 0.07); this.env(g2.gain, t, 0.004, 0.35 * vol, 0.08);
    this.out(this.chain(o, g2), 0.2); o.start(t); o.stop(t + 0.15);
  }

  // ---------- 힘주는 소리 "끄으으응" (포먼트 음성 합성) ----------
  grunt(dur = 1, power = 1) {
    if (!this.ok()) return; const t = this.t + 0.02, f0 = rand(92, 118);
    const src = this.osc('sawtooth', f0, t);
    src.frequency.linearRampToValueAtTime(f0 * (1.25 + power * 0.15), t + dur * 0.75);
    src.frequency.linearRampToValueAtTime(f0 * 1.05, t + dur);
    const vib = this.osc('sine', rand(5, 7), t), vg = this.gain(f0 * 0.035); vib.connect(vg); vg.connect(src.frequency);
    const shake = this.osc('triangle', rand(17, 23), t), sg = this.gain(f0 * 0.05 * power); shake.connect(sg); sg.connect(src.frequency);
    const sum = this.gain(1);
    for (const [f, q, a] of [[340, 6, 1], [1150, 9, 0.4], [2500, 12, 0.18], [3400, 14, 0.08]]) {
      const b = this.filt('bandpass', f, q), g = this.gain(a); src.connect(b); b.connect(g); g.connect(sum);
    }
    const lp = this.filt('lowpass', 2600, 0.7); lp.frequency.setValueAtTime(2600, t); lp.frequency.linearRampToValueAtTime(900, t + dur); // 끝은 "응"
    const env = this.gain();
    env.gain.setValueAtTime(0.0001, t); env.gain.exponentialRampToValueAtTime(0.5 * power, t + 0.07);
    env.gain.linearRampToValueAtTime(0.62 * power, t + dur * 0.8); env.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.12);
    const trem = this.osc('sine', rand(7, 10), t), tg = this.gain(0.12 * power); trem.connect(tg); tg.connect(env.gain);
    sum.connect(lp); lp.connect(env);
    const br = this.noise(t, dur), bb = this.filt('bandpass', 1500, 0.8), bg = this.gain(0.06); this.chain(br, bb, bg, env);
    this.out(env, 0.55);
    const k = this.noise(t - 0.015, 0.05), kh = this.filt('highpass', 2500), kg = this.gain(); this.env(kg.gain, t - 0.015, 0.002, 0.25, 0.03);
    this.out(this.chain(k, kh, kg), 0.3);
    for (const o of [src, vib, shake, trem]) { o.start(t); o.stop(t + dur + 0.2); }
  }
  sigh() { // "후우~"
    if (!this.ok()) return; const t = this.t;
    const n = this.noise(t, 1.2), b = this.filt('bandpass', 900, 1.2), g = this.gain();
    b.frequency.setValueAtTime(1300, t); b.frequency.exponentialRampToValueAtTime(500, t + 1);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.35, t + 0.15); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);
    this.out(this.chain(n, b, g), 0.45);
  }

  // ---------- 방귀 ----------
  fart(dur = 0.7, power = 1) {
    if (!this.ok()) return; const t = this.t;
    const o = this.osc('sawtooth', 80, t), N = 48, fc = new Float32Array(N), ac = new Float32Array(160);
    let f = rand(70, 95); for (let i = 0; i < N; i++) { f = Math.max(45, Math.min(150, f + rand(-14, 14))); fc[i] = f; }
    for (let i = 0; i < ac.length; i++) ac[i] = Math.random() < 0.12 ? rand(0, 0.2) : rand(0.5, 1);
    o.frequency.setValueCurveAtTime(fc, t, dur);
    const lp = this.filt('lowpass', 520, 5), am = this.gain(0); am.gain.setValueCurveAtTime(ac, t, dur);
    const env = this.gain(); env.gain.setValueAtTime(0.0001, t); env.gain.exponentialRampToValueAtTime(0.75 * power, t + 0.02);
    env.gain.setValueAtTime(0.7 * power, t + dur * 0.8); env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    this.chain(o, lp, am, env);
    const n = this.noise(t, dur), nb = this.filt('bandpass', 260, 1.4), ng = this.gain(0.5); this.chain(n, nb, ng, am);
    this.out(env, 0.5); o.start(t); o.stop(t + dur + 0.05);
  }
  // ---------- 뿌지직 (나오는 소리) ----------
  squish(dur = 0.8, size = 0.5) {
    if (!this.ok()) return; const t = this.t;
    const n = this.noise(t, dur), b = this.filt('bandpass', 800, 2.2), gate = this.gain(0), env = this.gain();
    b.frequency.setValueAtTime(950, t); b.frequency.exponentialRampToValueAtTime(380, t + dur);
    const gc = new Float32Array(Math.max(16, (dur * 80) | 0)); for (let i = 0; i < gc.length; i++) gc[i] = Math.random() < 0.45 ? rand(0.3, 1) : 0;
    gate.gain.setValueCurveAtTime(gc, t, dur);
    env.gain.setValueAtTime(0.0001, t); env.gain.exponentialRampToValueAtTime(0.5 + size * 0.4, t + 0.05); env.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.05);
    this.out(this.chain(n, b, gate, this.filt('lowpass', 2200), env), 0.5);
    const o = this.osc('sine', 70, t), og = this.gain(); o.frequency.linearRampToValueAtTime(110, t + dur);
    this.env(og.gain, t, 0.08, 0.25, dur); this.out(this.chain(o, og), 0.3); o.start(t); o.stop(t + dur + 0.1);
  }
  // ---------- 퐁당 ----------
  plop(size = 0.2) {
    if (!this.ok()) return; const t = this.t, s = Math.max(0, Math.min(1, (size - 0.03) / 0.37));
    const n = this.noise(t, 0.6), hp = this.filt('highpass', 500), bp = this.filt('bandpass', 2400 - s * 900, 0.7), g = this.gain();
    bp.frequency.exponentialRampToValueAtTime(900, t + 0.3);
    this.env(g.gain, t, 0.004, 0.45 + s * 0.4, 0.25 + s * 0.3); this.out(this.chain(n, hp, bp, g), 0.5);
    const f = 520 - s * 270, o = this.osc('sine', f * 0.7, t + 0.012), og = this.gain();
    o.frequency.exponentialRampToValueAtTime(f * 2, t + 0.1);
    this.env(og.gain, t + 0.012, 0.004, 0.7, 0.13); this.out(this.chain(o, og), 0.45); o.start(t); o.stop(t + 0.3);
    for (let i = 0; i < 3 + s * 5; i++) this.drip(t + rand(0.08, 0.55), rand(0.05, 0.16));
  }
  drip(t = this.t, v = 0.12) {
    if (!this.ok()) return; const f = rand(900, 2000), o = this.osc('sine', f, t), g = this.gain();
    o.frequency.exponentialRampToValueAtTime(f * 1.7, t + 0.045); this.env(g.gain, t, 0.002, v, 0.06);
    this.out(this.chain(o, g), 0.7); o.start(t); o.stop(t + 0.12);
  }
  // ---------- 물 내림 ----------
  flush() {
    if (!this.ok()) return; const t = this.t;
    this.click(t, 0.4, 900);
    const n = this.noise(t, 3.6), bp = this.filt('bandpass', 350, 0.9), g = this.gain();
    bp.frequency.setValueAtTime(350, t); bp.frequency.linearRampToValueAtTime(950, t + 0.5); bp.frequency.linearRampToValueAtTime(600, t + 2); bp.frequency.linearRampToValueAtTime(280, t + 3.4);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 0.35); g.gain.setValueAtTime(0.45, t + 1.8); g.gain.exponentialRampToValueAtTime(0.0001, t + 3.5);
    this.out(this.chain(n, bp, g), 0.4);
    const r = this.noise(t, 3), lp = this.filt('lowpass', 220), rg = this.gain(); rg.gain.setValueAtTime(0.0001, t); rg.gain.exponentialRampToValueAtTime(0.45, t + 0.4); rg.gain.exponentialRampToValueAtTime(0.0001, t + 3);
    this.out(this.chain(r, lp, rg), 0.2);
    for (let i = 0; i < 14; i++) { const bt = t + rand(1.3, 3.2), f = rand(180, 480), o = this.osc('sine', f, bt), og = this.gain(); o.frequency.exponentialRampToValueAtTime(f * 2.2, bt + 0.08); this.env(og.gain, bt, 0.005, rand(0.08, 0.2), 0.09); this.out(this.chain(o, og), 0.5); o.start(bt); o.stop(bt + 0.2); }
    const h = this.noise(t + 2.5, 3.5), hh = this.filt('highpass', 3500), hg = this.gain(); hg.gain.setValueAtTime(0.0001, t + 2.5); hg.gain.exponentialRampToValueAtTime(0.05, t + 3); hg.gain.exponentialRampToValueAtTime(0.0001, t + 6);
    this.out(this.chain(h, hh, hg), 0.3);
  }
  click(t = this.t, v = 0.3, f = 2500) {
    const n = this.noise(t, 0.05), b = this.filt('bandpass', f, 5), g = this.gain(); this.env(g.gain, t, 0.001, v, 0.04); this.out(this.chain(n, b, g), 0.3);
  }
  // ---------- 개 짖는 소리 ----------
  bark(n = 2) {
    if (!this.ok()) return;
    for (let k = 0; k < n; k++) {
      const t = this.t + k * 0.3 + rand(0, 0.03), o = this.osc('sawtooth', 430, t), sum = this.gain(1);
      o.frequency.linearRampToValueAtTime(rand(620, 700), t + 0.03); o.frequency.exponentialRampToValueAtTime(rand(300, 340), t + 0.17);
      for (const [f, q, a] of [[820, 2.5, 1], [1750, 4, 0.55], [3000, 6, 0.2]]) { const b = this.filt('bandpass', f, q), g = this.gain(a); o.connect(b); b.connect(g); g.connect(sum); }
      const nn = this.noise(t, 0.2), nb = this.filt('bandpass', 1500, 1), ng = this.gain(0.3); this.chain(nn, nb, ng, sum);
      const env = this.gain(); env.gain.setValueAtTime(0.0001, t); env.gain.exponentialRampToValueAtTime(0.8, t + 0.012); env.gain.exponentialRampToValueAtTime(0.35, t + 0.07); env.gain.exponentialRampToValueAtTime(0.0001, t + 0.21);
      sum.connect(env); this.out(env, 0.35, -0.2); o.start(t); o.stop(t + 0.25);
    }
  }
  // ---------- 문 덜컹 (잠김) / 노크 ----------
  rattle() {
    if (!this.ok()) return; const t = this.t;
    for (let i = 0; i < 6; i++) { const tt = t + i * 0.075 + rand(0, 0.02); this.click(tt, rand(0.25, 0.45), rand(2300, 3300));
      const o = this.osc('sine', rand(120, 160), tt), g = this.gain(); this.env(g.gain, tt, 0.002, 0.3, 0.06); this.out(this.chain(o, g), 0.4); o.start(tt); o.stop(tt + 0.1); }
  }
  knock() {
    if (!this.ok()) return; const t = this.t;
    for (let i = 0; i < 3; i++) { const tt = t + i * 0.18, n = this.noise(tt, 0.08), lp = this.filt('lowpass', 800, 2), g = this.gain(); this.env(g.gain, tt, 0.002, 0.6, 0.07); this.out(this.chain(n, lp, g), 0.5);
      const o = this.osc('sine', 170, tt), og = this.gain(); this.env(og.gain, tt, 0.002, 0.4, 0.08); this.out(this.chain(o, og), 0.4); o.start(tt); o.stop(tt + 0.12); }
  }
  // ---------- 변기 시트 / 옷 / 집기 ----------
  seat() { if (!this.ok()) return; const t = this.t; this.click(t, 0.35, 1200); const o = this.osc('triangle', 210, t), g = this.gain(); this.env(g.gain, t, 0.003, 0.25, 0.12); this.out(this.chain(o, g), 0.4); o.start(t); o.stop(t + 0.2); }
  rustle(d = 0.4) { if (!this.ok()) return; const t = this.t, n = this.noise(t, d), b = this.filt('bandpass', 3200, 0.9), g = this.gain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12, t + d * 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t + d); this.out(this.chain(n, b, g), 0.3); }
  squelch() {
    if (!this.ok()) return; const t = this.t, n = this.noise(t, 0.35), b = this.filt('bandpass', 600, 3), g = this.gain();
    b.frequency.exponentialRampToValueAtTime(1600, t + 0.25); this.env(g.gain, t, 0.02, 0.5, 0.3); this.out(this.chain(n, b, g), 0.45);
    this.drip(t + 0.05, 0.15); this.drip(t + 0.2, 0.1);
  }
  // ---------- UI ----------
  ui(kind) {
    if (!this.ok()) return; const t = this.t;
    const tone = (f, f2, d, v, type = 'sine', at = t) => { const o = this.osc(type, f, at), g = this.gain(); if (f2) o.frequency.exponentialRampToValueAtTime(f2, at + d); this.env(g.gain, at, 0.004, v, d); this.out(this.chain(o, g), 0.12); o.start(at); o.stop(at + d + 0.05); };
    switch (kind) {
      case 'hover': tone(1800, 2000, 0.03, 0.04); break;
      case 'click': tone(700, 1100, 0.07, 0.22); this.click(t, 0.08, 4000); break;
      case 'back': tone(900, 500, 0.09, 0.18); break;
      case 'open': { const n = this.noise(t, 0.35), b = this.filt('bandpass', 400, 1.5), g = this.gain(); b.frequency.exponentialRampToValueAtTime(2400, t + 0.3); this.env(g.gain, t, 0.08, 0.2, 0.25); this.out(this.chain(n, b, g), 0.2); tone(520, 780, 0.18, 0.1, 'triangle'); break; }
      case 'close': { const n = this.noise(t, 0.3), b = this.filt('bandpass', 2000, 1.5), g = this.gain(); b.frequency.exponentialRampToValueAtTime(300, t + 0.25); this.env(g.gain, t, 0.05, 0.16, 0.2); this.out(this.chain(n, b, g), 0.2); break; }
      case 'select': tone(1200, 1500, 0.06, 0.15, 'triangle'); break;
      case 'error': tone(180, 140, 0.2, 0.25, 'square'); break;
      case 'tick': tone(2200, 0, 0.02, 0.05); break;
      case 'stop': tone(1400, 0, 0.25, 0.3, 'triangle'); break;
      case 'perfect': [0, 4, 7, 12].forEach((s, i) => tone(784 * Math.pow(2, s / 12), 0, 0.3, 0.18, 'triangle', t + i * 0.07)); break;
      case 'coin': [1318, 1976, 2637, 3136].forEach((f, i) => tone(f, 0, 0.5 - i * 0.08, 0.16, 'sine', t + (i > 1 ? 0.09 : 0))); this.click(t, 0.25, 5000); break;
      case 'upgrade': [0, 4, 7, 12, 16].forEach((s, i) => tone(523 * Math.pow(2, s / 12), 0, 0.35, 0.16, 'triangle', t + i * 0.06)); break;
      case 'reveal': [0, 7, 12, 19, 24].forEach((s, i) => tone(660 * Math.pow(2, s / 12), 0, 0.6, 0.12, 'sine', t + i * 0.09)); break;
      case 'pop': tone(400, 900, 0.1, 0.25); break;
      case 'start': [0, 5, 9, 12].forEach((s, i) => tone(392 * Math.pow(2, s / 12), 0, 0.4, 0.15, 'triangle', t + i * 0.08)); break;
    }
  }

  // ---------- 환경음: 형광등 웅웅 + 물방울 ----------
  ambience(on) {
    if (!this.ctx) return;
    if (on && !this.amb) {
      const t = this.t, g = this.gain(0); g.gain.setTargetAtTime(0.022, t, 1);
      const o1 = this.osc('sine', 120, t), o2 = this.osc('sine', 240, t), g2 = this.gain(0.4);
      o1.connect(g); o2.connect(g2); g2.connect(g);
      const n = this.noise(t, 99999), lp = this.filt('lowpass', 400), ng = this.gain(0.5); this.chain(n, lp, ng, g);
      g.connect(this.sfx); o1.start(); o2.start();
      const loop = () => { this.drip(this.t, rand(0.03, 0.08)); this.amb.timer = setTimeout(loop, rand(3500, 9000)); };
      this.amb = { g, nodes: [o1, o2, n], timer: setTimeout(loop, 3000) };
    } else if (!on && this.amb) {
      const a = this.amb; this.amb = null; clearTimeout(a.timer);
      a.g.gain.setTargetAtTime(0, this.t, 0.3); setTimeout(() => a.nodes.forEach(n => { try { n.stop(); } catch {} }), 1500);
    }
  }

  // ---------- 배경 음악 (로파이 코드 루프) ----------
  startMusic(level = 1) {
    if (!this.ctx) return;
    this.musicLevel = level;
    if (this.music) { this.music.bus.gain.setTargetAtTime(level, this.t, 0.5); return; }
    const bus = this.gain(0); bus.gain.setTargetAtTime(level, this.t, 0.8);
    const lp = this.filt('lowpass', 2200, 0.5); bus.connect(lp); lp.connect(this.mus);
    const chords = [[60, 64, 67, 71], [57, 60, 64, 67], [53, 57, 60, 64], [55, 59, 62, 65]];
    const mf = m => 440 * Math.pow(2, (m - 69) / 12), bar = 3.2;
    let next = this.t + 0.1, i = 0;
    const note = (f, at, d, v, type) => { const o = this.osc(type, f, at), g = this.gain(); g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(v, at + Math.min(0.4, d * 0.3)); g.gain.exponentialRampToValueAtTime(0.0001, at + d); o.connect(g); g.connect(bus); o.start(at); o.stop(at + d + 0.05); };
    const sched = () => {
      while (next < this.t + 1.5) {
        const ch = chords[i % 4];
        ch.forEach(m => { note(mf(m), next, bar, 0.035, 'triangle'); note(mf(m) * 1.004, next, bar, 0.025, 'sine'); });
        note(mf(ch[0] - 24), next, bar * 0.9, 0.09, 'sine');
        for (let s = 0; s < 8; s++) if (Math.random() < 0.6) note(mf(ch[(Math.random() * 4) | 0] + 12), next + s * bar / 8, 0.5, 0.03, 'sine');
        for (let s = 0; s < 4; s++) { const at = next + s * bar / 4, n = this.noise(at, 0.05), h = this.filt('highpass', 7000), g = this.gain(); g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.02, at + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.04); this.chain(n, h, g, bus); }
        next += bar; i++;
      }
    };
    sched();
    this.music = { bus, timer: setInterval(sched, 400) };
  }
}

export const sound = new Sound();
