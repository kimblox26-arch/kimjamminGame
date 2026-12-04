// 모든 효과음은 WebAudio로 실시간 합성 (파일 없음)
let ctx = null, master = null, noiseBuf = null, vol = 0.7, wind = null, radio = null;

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
  buzz() { this.tone(100, 0.09, { type: 'sawtooth', gain: 0.03 }); this.noise(0.07, { gain: 0.06, freq: 3200, type: 'bandpass', q: 3 }); },
  latch() { this.noise(0.035, { gain: 0.32, freq: 4200, type: 'bandpass', q: 2.5 }); this.tone(2300, 0.04, { type: 'square', gain: 0.025, to: 1500 }); },
  caseDown() { this.noise(0.2, { gain: 0.32, freq: 240 }); this.tone(95, 0.22, { gain: 0.3, to: 48 }); this.noise(0.05, { gain: 0.12, freq: 3000, type: 'bandpass', delay: 0.01 }); },
  creak() { this.tone(210, 0.7, { type: 'sawtooth', gain: 0.012, to: 160, attack: 0.15 }); this.noise(0.6, { gain: 0.03, freq: 1800, to: 900, type: 'bandpass', q: 6, attack: 0.1 }); },
  scrape(d = 0.8) { this.noise(d, { gain: 0.07, freq: 1100, to: 500, type: 'bandpass', q: 1.2, attack: 0.08 }); },
  coin() { this.tone(988, 0.08, { type: 'square', gain: 0.05 }); this.tone(1319, 0.3, { type: 'square', gain: 0.05, delay: 0.07 }); },
  deny() { this.tone(140, 0.18, { type: 'square', gain: 0.06, to: 110 }); },
  kick() { this.noise(0.08, { gain: 0.3, freq: 700 }); this.tone(120, 0.12, { gain: 0.25, to: 60 }); },
  bounce(v) { this.tone(160, 0.08, { gain: Math.min(0.25, v * 0.05), to: 80 }); },
  toggle() { this.noise(0.03, { gain: 0.2, freq: 2500, type: 'bandpass' }); },

  // 넓은 공간의 낮은 웅웅거림 (형광등·환기구)
  startAmb() {
    if (!ctx || wind) return;
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    const lfo = ctx.createOscillator(), lg = ctx.createGain(), hum = ctx.createOscillator(), hg = ctx.createGain();
    src.buffer = noiseBuf; src.loop = true;
    f.type = 'lowpass'; f.frequency.value = 220; f.Q.value = 2;
    lfo.frequency.value = 0.05; lg.gain.value = 90; lfo.connect(lg).connect(f.frequency);
    hum.frequency.value = 60; hum.type = 'sine'; hg.gain.value = 0.25; hum.connect(hg).connect(g);
    g.gain.setValueAtTime(0.0001, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.1, ctx.currentTime + 4);
    src.connect(f).connect(g).connect(master); src.start(); lfo.start(); hum.start();
    wind = { src, lfo, hum, g };
  },
  stopAmb() {
    if (!wind) return;
    const w = wind; wind = null;
    w.g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.3);
    setTimeout(() => { w.src.stop(); w.lfo.stop(); w.hum?.stop(); }, 1500);
  },
  // 라디오: 잔잔한 피아노 아르페지오를 반복 (거리에 따라 볼륨)
  radioOn() {
    if (!ctx || radio) return;
    const g = ctx.createGain(); g.gain.value = 0; g.connect(master);
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1400; f.Q.value = 0.6; f.connect(g);
    const chords = [[57, 60, 64, 67], [53, 57, 60, 64], [55, 59, 62, 65], [52, 55, 59, 62]];
    let step = 0, next = ctx.currentTime + 0.1;
    const tick = () => {
      while (next < ctx.currentTime + 0.4) {
        const ch = chords[Math.floor(step / 8) % 4], n = ch[[0, 1, 2, 3, 2, 1, 2, 3][step % 8]] + 12;
        const o = ctx.createOscillator(), e = ctx.createGain();
        o.type = 'triangle'; o.frequency.value = 440 * Math.pow(2, (n - 69) / 12);
        e.gain.setValueAtTime(0.0001, next); e.gain.exponentialRampToValueAtTime(0.18, next + 0.01); e.gain.exponentialRampToValueAtTime(0.0001, next + 0.9);
        o.connect(e).connect(f); o.start(next); o.stop(next + 1);
        step++; next += 0.32;
      }
    };
    radio = { g, id: setInterval(tick, 100) }; tick();
  },
  radioLevel(v) { if (radio) radio.g.gain.setTargetAtTime(v, ctx.currentTime, 0.1); },
  radioOff() { if (!radio) return; clearInterval(radio.id); radio.g.gain.setTargetAtTime(0, ctx.currentTime, 0.1); radio = null; },

};
