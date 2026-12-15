// 오디오: 노래 재생, AI 박자(BPM) 분석, 드럼 합성, 녹화용 스트림
const PAT = {
  steady: ['x.......x.......', '....x.......x...', 'x.x.x.x.x.x.x.x.'],
  double: ['x.x.....x.x.....', '....x.......x...', 'xxxxxxxxxxxxxxxx'],
  swing: ['x.....x.x.......', '....x.......x...', 'x.x.x.x.x.x.x.x.'],
  side: ['x.......x..x....', '....x.......x...', '..x...x...x...x.'],
};
class AudioEngine {
  ensure() {
    if (!this.ctx) {
      const C = window.AudioContext || window.webkitAudioContext; const c = this.ctx = new C();
      this.master = c.createGain(); this.master.connect(c.destination);
      this.dest = c.createMediaStreamDestination ? c.createMediaStreamDestination() : null; if (this.dest) this.master.connect(this.dest);
      const nb = this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }
  async decode(blob) { const ab = await blob.arrayBuffer(); const c = this.ensure(); return new Promise((res, rej) => c.decodeAudioData(ab, res, rej)); }
  // 에너지 변화(onset) 자기상관으로 BPM + 첫 박 위치 추정
  analyze(buf) {
    const sr = buf.sampleRate, a = buf.getChannelData(0), b = buf.numberOfChannels > 1 ? buf.getChannelData(1) : null;
    const hop = 512, start = Math.min(Math.floor(sr * 2), Math.floor(a.length / 4)), len = Math.min(a.length - start, sr * 40), n = Math.floor(len / hop);
    if (n < 200) return { bpm: 108, firstBeat: 0 };
    const env = new Float32Array(n); let prev = 0, mean = 0;
    for (let i = 0; i < n; i++) { let e = 0; const o = start + i * hop; for (let j = 0; j < hop; j++) { const v = a[o + j] + (b ? b[o + j] : 0); e += v * v; } e = Math.sqrt(e / hop); env[i] = Math.max(0, e - prev); prev = e; mean += env[i]; }
    mean /= n; for (let i = 0; i < n; i++) env[i] = Math.max(0, env[i] - mean * .5);
    const fps = sr / hop; let best = 108, bs = -1;
    for (let bpm = 70; bpm <= 180; bpm += .5) {
      const lag = fps * 60 / bpm; let s = 0;
      for (let i = 0; i + lag * 2 < n; i++) s += env[i] * (env[Math.round(i + lag)] + .5 * env[Math.round(i + lag * 2)]);
      s *= Math.exp(-.5 * (Math.log2(bpm / 112) / .7) ** 2);
      if (s > bs) { bs = s; best = bpm; }
    }
    const lag = fps * 60 / best; let bo = 0, bv = -1;
    for (let off = 0; off < lag; off++) { let s = 0; for (let k = off; k < n; k += lag) s += env[Math.round(k)]; if (s > bv) { bv = s; bo = off; } }
    const firstBeat = (start / sr + bo / fps) % (60 / best);
    return { bpm: Math.round(best), firstBeat };
  }
  playSong(buffer, at = 0) {
    this.stopSong(); const c = this.ensure(), s = c.createBufferSource(); s.buffer = buffer; s.loop = true;
    const g = c.createGain(); g.gain.value = .9; s.connect(g).connect(this.master); s.start(0, at % buffer.duration);
    this.src = s; this.t0 = c.currentTime - at; this.dur = buffer.duration;
  }
  stopSong() { try { this.src?.stop(); } catch { /* 이미 정지 */ } this.src = null; }
  songPos() { return this.src ? (this.ctx.currentTime - this.t0) % this.dur : 0; }
  get playing() { return !!this.src; }
  // 박자 시계에 맞춰 드럼 예약 (매 프레임 호출)
  drums(beats, bpm, style) {
    const c = this.ensure(), spb = 60 / bpm, pat = PAT[style] || PAT.steady, now = c.currentTime;
    const cur = beats * 4; if (this.step == null || Math.abs(this.step - cur) > 6) this.step = Math.ceil(cur);
    while (this.step < (beats + .12 / spb) * 4) {
      const st = this.step, i = ((st % 16) + 16) % 16; let t = now + (st / 4 - beats) * spb;
      if (style === 'swing' && st % 2 === 1) t += spb / 12;
      if (t >= now - .01) { if (pat[0][i] === 'x') this.kick(t); if (pat[1][i] === 'x') this.snare(t); if (pat[2][i] === 'x') this.hat(t, i % 4 === 0 ? .5 : .3); }
      this.step++;
    }
  }
  resetDrums() { this.step = null; }
  env(t, peak, dec) { const g = this.ctx.createGain(); g.gain.setValueAtTime(peak, t); g.gain.exponentialRampToValueAtTime(.001, t + dec); g.connect(this.master); return g; }
  kick(t) { const o = this.ctx.createOscillator(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + .14); o.connect(this.env(t, .9, .32)); o.start(t); o.stop(t + .35); }
  snare(t) {
    const n = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(); n.buffer = this.noise; f.type = 'highpass'; f.frequency.value = 1400; n.connect(f).connect(this.env(t, .45, .18)); n.start(t); n.stop(t + .2);
    const o = this.ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = 190; o.connect(this.env(t, .3, .09)); o.start(t); o.stop(t + .1);
  }
  hat(t, v) { const n = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(); n.buffer = this.noise; f.type = 'highpass'; f.frequency.value = 7500; n.connect(f).connect(this.env(t, v * .35, .05)); n.start(t, Math.random() * .5); n.stop(t + .06); }
  click() { const c = this.ensure(), t = c.currentTime, o = c.createOscillator(); o.frequency.value = 1800; o.connect(this.env(t, .25, .04)); o.start(t); o.stop(t + .05); }
}
export const audio = new AudioEngine();

// 캔버스(+소리) 녹화 → Blob
export function recordCanvas(canvas, sec, onProg) {
  return new Promise((res, rej) => {
    if (!window.MediaRecorder || !canvas.captureStream) return rej(new Error('이 브라우저는 영상 녹화를 지원하지 않아요.'));
    const stream = canvas.captureStream(30); audio.ensure();
    audio.dest?.stream.getAudioTracks().forEach(t => stream.addTrack(t));
    const types = ['video/mp4;codecs=avc1,mp4a', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
    const mimeType = types.find(t => MediaRecorder.isTypeSupported(t)) || '';
    const rec = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 5e6 }), chunks = [];
    rec.ondataavailable = e => e.data.size && chunks.push(e.data);
    rec.onstop = () => res(new Blob(chunks, { type: rec.mimeType || 'video/webm' }));
    rec.onerror = e => rej(e.error || new Error('녹화 실패'));
    rec.start(250); const t0 = performance.now();
    const tick = () => { const p = (performance.now() - t0) / (sec * 1000); onProg?.(Math.min(1, p)); if (p >= 1) rec.stop(); else requestAnimationFrame(tick); };
    tick();
  });
}
