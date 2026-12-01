// WebAudio 실시간 합성 효과음
export class Sfx {
  constructor() { this.ctx = null; this.on = true; this.last = 0; }
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const c = this.ctx = new AC();
    this.out = c.createDynamicsCompressor(); this.out.threshold.value = -14; this.out.ratio.value = 6;
    this.master = c.createGain(); this.master.gain.value = .7;
    this.out.connect(this.master).connect(c.destination);
    const len = c.sampleRate * 3; this.noise = c.createBuffer(1, len, c.sampleRate);
    const d = this.noise.getChannelData(0); let b = 0;
    for (let i = 0; i < len; i++) { b = b * .97 + (Math.random() * 2 - 1) * .3; d[i] = b; } // 갈색 노이즈
  }
  _noise(dur, f0, f1, gain, q = .7, type = 'lowpass') {
    const c = this.ctx, t = c.currentTime;
    const s = c.createBufferSource(); s.buffer = this.noise; s.playbackRate.value = .8 + Math.random() * .4;
    const f = c.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + .012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.out); s.start(t, Math.random() * 1.5); s.stop(t + dur + .05);
  }
  _tone(dur, f0, f1, gain, type = 'sine') {
    const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + .02); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.out); o.start(t); o.stop(t + dur + .05);
  }
  ok() { return this.on && this.ctx && this.ctx.state === 'running'; }
  // power: 0~1
  impact(power, near = 1) {
    if (!this.ok()) return;
    const now = performance.now(); if (now - this.last < 35 && power < .4) return; this.last = now;
    const p = Math.min(1, power) * near;
    this._noise(.25 + p * 3.5, 400 + p * 2500, 40, .15 + p * .8);
    this._tone(.3 + p * 2.5, 70 + p * 40, 22, .1 + p * .6);
    if (p > .3) this._noise(.15, 3000, 600, p * .25, 1, 'bandpass');
  }
  shatter() {
    if (!this.ok()) return;
    this._noise(6, 1800, 30, 1); this._tone(5, 55, 18, .9); this._noise(1.2, 5000, 300, .35, 1.2, 'bandpass');
    setTimeout(() => this.ok() && this._noise(4, 300, 25, .5), 400);
  }
  whoosh(big) { if (!this.ok()) return; this._noise(big ? 1.2 : .45, 300, big ? 2500 : 1800, big ? .25 : .1, 2, 'bandpass'); }
  absorb() { if (!this.ok()) return; this._tone(1.6, 180, 30, .35, 'sawtooth'); this._noise(1.4, 900, 60, .3); }
  click() { if (!this.ok()) return; this._tone(.08, 900, 600, .06, 'triangle'); }
}
