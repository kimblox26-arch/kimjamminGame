// WebAudio 실시간 합성: 효과음 + 칩튠 배경음악
import { rng } from './util.js';

let ac = null, master = null, musicGain = null, cur = null, timer = null, step = 0, nextT = 0;
export const audio = { on: true };

export function unlock() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  try {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    master = ac.createGain(); master.gain.value = .5; master.connect(ac.destination);
    musicGain = ac.createGain(); musicGain.gain.value = .32; musicGain.connect(master);
  } catch { ac = null; }
}
export function toggleSound() {
  audio.on = !audio.on;
  if (master) master.gain.value = audio.on ? .5 : 0;
  return audio.on;
}

function tone(freq, dur, type = 'square', vol = .2, slide = 0, t0 = 0, dest = master) {
  if (!ac) return;
  const t = (t0 || ac.currentTime), o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
  o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + .02);
}
function noiseHit(dur, vol = .2, hp = 800, t0 = 0, dest = master) {
  if (!ac) return;
  const t = t0 || ac.currentTime, n = Math.floor(ac.sampleRate * dur), b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = b; f.type = 'highpass'; f.frequency.value = hp; g.gain.value = vol;
  s.connect(f); f.connect(g); g.connect(dest); s.start(t);
}

const SFX = {
  swing: () => noiseHit(.08, .12, 2500),
  hit: () => { tone(180, .08, 'square', .15, .5); noiseHit(.05, .1, 1200); },
  hurt: () => { tone(220, .18, 'sawtooth', .18, .4); },
  coin: () => { tone(988, .06, 'square', .1); tone(1319, .12, 'square', .1, 0, ac.currentTime + .06); },
  item: () => [523, 659, 784].forEach((f, i) => tone(f, .12, 'triangle', .18, 0, ac.currentTime + i * .07)),
  level: () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, .16, 'square', .12, 0, ac.currentTime + i * .08)),
  fire: () => { tone(300, .25, 'sawtooth', .1, .3); noiseHit(.2, .08, 400); },
  heal: () => [660, 880, 1100, 1320].forEach((f, i) => tone(f, .2, 'sine', .14, 0, ac.currentTime + i * .05)),
  quake: () => { tone(70, .5, 'sawtooth', .3, .5); noiseHit(.4, .25, 60); },
  gale: () => noiseHit(.4, .14, 1500),
  frost: () => [1800, 1400, 2200, 1600].forEach((f, i) => tone(f, .25, 'triangle', .08, .7, ac.currentTime + i * .04)),
  star: () => [523, 784, 1047, 1568, 2093].forEach((f, i) => tone(f, .5, 'sine', .14, 0, ac.currentTime + i * .07)),
  talk: () => tone(600 + Math.random() * 200, .03, 'square', .05),
  open: () => { tone(392, .1, 'square', .12); tone(523, .1, 'square', .12, 0, ac.currentTime + .08); tone(784, .2, 'square', .12, 0, ac.currentTime + .16); },
  die: () => { tone(400, .3, 'square', .12, .3); noiseHit(.15, .1, 600); },
  dash: () => noiseHit(.1, .08, 3000),
  menu: () => tone(880, .04, 'square', .06),
  shoot: () => tone(700, .12, 'square', .06, .5),
  boom: () => { noiseHit(.5, .3, 100); tone(60, .6, 'sawtooth', .25, .4); },
  error: () => tone(160, .15, 'square', .1),
};
export function sfx(n) { if (ac && audio.on && SFX[n]) try { SFX[n](); } catch { /* 무시 */ } }

// 곡: 템포, 음계, 코드 진행, 파형
const SONGS = {
  title: { bpm: 84, root: 57, scale: [0, 2, 3, 5, 7, 8, 10], prog: [0, 5, 3, 4], wave: 'triangle', seed: 1 },
  town: { bpm: 104, root: 60, scale: [0, 2, 4, 5, 7, 9, 11], prog: [0, 3, 4, 0], wave: 'square', seed: 2 },
  town2: { bpm: 96, root: 55, scale: [0, 2, 4, 5, 7, 9, 10], prog: [0, 6, 3, 4], wave: 'square', seed: 3 },
  field: { bpm: 120, root: 62, scale: [0, 2, 4, 5, 7, 9, 11], prog: [0, 4, 5, 3], wave: 'square', seed: 4 },
  cave: { bpm: 80, root: 50, scale: [0, 2, 3, 5, 7, 8, 11], prog: [0, 0, 5, 4], wave: 'triangle', seed: 5 },
  desert: { bpm: 100, root: 57, scale: [0, 1, 4, 5, 7, 8, 10], prog: [0, 1, 0, 6], wave: 'square', seed: 6 },
  snow: { bpm: 88, root: 64, scale: [0, 2, 3, 5, 7, 9, 10], prog: [0, 3, 5, 4], wave: 'triangle', seed: 7 },
  castle: { bpm: 92, root: 52, scale: [0, 1, 3, 5, 6, 8, 10], prog: [0, 1, 5, 4], wave: 'sawtooth', seed: 8 },
  boss: { bpm: 152, root: 52, scale: [0, 2, 3, 5, 7, 8, 11], prog: [0, 5, 6, 4], wave: 'sawtooth', seed: 9 },
  ending: { bpm: 72, root: 60, scale: [0, 2, 4, 5, 7, 9, 11], prog: [0, 5, 3, 4], wave: 'triangle', seed: 10 },
};
const hz = m => 440 * Math.pow(2, (m - 69) / 12);

function compose(s) {
  const r = rng(s.seed * 7919), mel = [];
  let deg = 4;
  for (let i = 0; i < 64; i++) {
    if (i % 2 === 1 && r() < .45) { mel.push(null); continue; }
    deg += Math.round((r() - .5) * 4);
    deg = Math.max(0, Math.min(11, deg));
    mel.push(deg);
  }
  return mel;
}

export function music(name) {
  if (!ac || cur === name || !SONGS[name]) return;
  cur = name;
  clearInterval(timer);
  const s = SONGS[name], mel = compose(s), spb = 60 / s.bpm / 2;
  step = 0; nextT = ac.currentTime + .1;
  const deg2m = (d, oct = 0) => s.root + s.scale[d % 7] + 12 * (Math.floor(d / 7) + oct);
  timer = setInterval(() => {
    if (!audio.on) { nextT = ac.currentTime + .1; return; }
    while (nextT < ac.currentTime + .25) {
      const i = step % 64, bar = Math.floor(i / 16), chord = s.prog[bar];
      const m = mel[i];
      if (m !== null) tone(hz(deg2m(m + chord)), spb * 1.6, s.wave, .07, 0, nextT, musicGain);
      if (i % 4 === 0) tone(hz(deg2m(chord, -2)), spb * 3.5, 'triangle', .14, 0, nextT, musicGain);
      if (i % 2 === 0) tone(hz(deg2m(chord + [0, 2, 4, 2][(i / 2) % 4], -1)), spb * .9, 'square', .025, 0, nextT, musicGain);
      if (name === 'boss' || name === 'field') { if (i % 4 === 0) noiseHit(.05, .06, 120, nextT, musicGain); if (i % 8 === 4) noiseHit(.06, .05, 3000, nextT, musicGain); }
      nextT += spb; step++;
    }
  }, 60);
}
