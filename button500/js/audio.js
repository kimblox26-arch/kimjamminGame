// 모든 효과음은 WebAudio로 실시간 합성 (파일 없음)
let ctx = null, master = null, noiseBuf = null, vol = 0.7, wind = null;

export const sfx = {
  init() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      master = ctx.createGain(); master.gain.value = vol; master.connect(ctx.destination);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') ctx.resume();
  },
  setVolume(v) { vol = v; if (master) master.gain.value = v; },

  tone(f, dur, { type = 'sine', gain = 0.3, to = 0, delay = 0, attack = 0.005 } = {}) {
    if (!ctx) return;
    const t0 = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t0);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(master); o.start(t0); o.stop(t0 + dur + 0.05);
  },
  noise(dur, { gain = 0.3, freq = 1000, to = 0, type = 'lowpass', q = 0.8, delay = 0, attack = 0.005 } = {}) {
    if (!ctx) return;
    const t0 = ctx.currentTime + delay, src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = noiseBuf; src.loop = true;
    f.type = type; f.Q.value = q; f.frequency.setValueAtTime(freq, t0);
    if (to) f.frequency.exponentialRampToValueAtTime(to, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f).connect(g).connect(master);
    src.start(t0, Math.random()); src.stop(t0 + dur + 0.05);
  },

  click() { this.tone(660, 0.09, { type: 'triangle', gain: 0.15, to: 1100 }); },
  blip(who) { this.tone(who === 'host' ? 190 + Math.random() * 30 : 330 + Math.random() * 40, 0.045, { type: 'square', gain: 0.035 }); },
  press() {
    this.noise(0.07, { gain: 0.5, freq: 2600, type: 'bandpass' });
    this.tone(150, 0.25, { type: 'square', gain: 0.12, to: 60 });
    this.tone(55, 1.8, { gain: 0.5, to: 28, delay: 0.04 });
  },
  flash() {
    this.noise(1.8, { gain: 0.22, freq: 300, to: 9000, type: 'bandpass', attack: 0.7 });
    this.tone(880, 2.2, { gain: 0.07, attack: 0.9 });
    this.tone(1318, 2.2, { gain: 0.05, attack: 0.9 });
  },
  heartbeat() { this.tone(62, 0.16, { gain: 0.6, to: 40 }); this.tone(56, 0.16, { gain: 0.45, to: 38, delay: 0.22 }); },
  jump() { this.tone(260, 0.16, { gain: 0.1, to: 480 }); this.noise(0.1, { gain: 0.08, freq: 900 }); },
  land() { this.noise(0.14, { gain: 0.2, freq: 450 }); },
  step(run) { this.noise(0.06, { gain: run ? 0.09 : 0.05, freq: 650 + Math.random() * 300 }); },
  slide() { this.noise(0.65, { gain: 0.16, freq: 1400, to: 300, type: 'bandpass' }); },
  thud() { this.noise(0.25, { gain: 0.18, freq: 280 }); },

  startWind() {
    if (!ctx || wind) return;
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    const lfo = ctx.createOscillator(), lg = ctx.createGain();
    src.buffer = noiseBuf; src.loop = true;
    f.type = 'lowpass'; f.frequency.value = 380; f.Q.value = 1.5;
    lfo.frequency.value = 0.07; lg.gain.value = 180; lfo.connect(lg).connect(f.frequency);
    g.gain.setValueAtTime(0.0001, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.09, ctx.currentTime + 3);
    src.connect(f).connect(g).connect(master); src.start(); lfo.start();
    wind = { src, lfo, g };
  },
  stopWind() {
    if (!wind) return;
    const w = wind; wind = null;
    w.g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.3);
    setTimeout(() => { w.src.stop(); w.lfo.stop(); }, 1500);
  },
};
