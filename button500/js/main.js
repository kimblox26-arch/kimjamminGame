import * as THREE from 'three';
import { sfx } from './audio.js';
import { Studio } from './studio.js';
import { World } from './world.js';
import { Input } from './input.js';
import { Post, QUALITY } from './post.js';

const $ = s => document.querySelector(s);
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---------- 설정 ----------
const mobile = matchMedia('(pointer: coarse)').matches;
const DEF = { volume: 0.7, sens: 1, ctrl: 1, text: 1, shadows: true, quality: mobile ? 'medium' : 'high' };
const S = { ...DEF, ...JSON.parse(localStorage.getItem('b500-settings') || '{}') };
if (!QUALITY[S.quality]) S.quality = DEF.quality;
const saveSettings = () => localStorage.setItem('b500-settings', JSON.stringify(S));
const Q = () => QUALITY[S.quality];

// ---------- 렌더러 ----------
const canvas = $('#gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = S.shadows;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;
const post = new Post(renderer);
post.setQuality(S.quality);

let mode = 'menu', studio = null, world = null;
const input = new Input(canvas);

function resize() {
  const w = innerWidth, h = innerHeight;
  post.setSize(w, h);
  studio?.resize(w, h); world?.resize(w, h);
}
addEventListener('resize', resize);

function applySettings() {
  sfx.setVolume(S.volume);
  document.documentElement.style.setProperty('--cs', S.ctrl);
  if (renderer.shadowMap.enabled !== S.shadows) {
    renderer.shadowMap.enabled = S.shadows;
    for (const sc of [studio?.scene, world?.scene]) sc?.traverse(o => { if (o.material) o.material.needsUpdate = true; });
  }
  if (post.q !== QUALITY[S.quality]) { post.setQuality(S.quality); resize(); }
  for (const b of document.querySelectorAll('[data-q]')) b.classList.toggle('on', b.dataset.q === S.quality);
}

// ---------- 화면 전환(페이드) ----------
const fadeEl = $('#fade');
function fade(color, to, ms) {
  if (color) fadeEl.style.background = color;
  fadeEl.style.transition = `opacity ${ms}ms ease`;
  fadeEl.style.opacity = to;
  return sleep(ms);
}

// ---------- 대사창 ----------
const dialog = {
  el: $('#dialog'), nameEl: $('#dialog .name'), textEl: $('#dialog .text'),
  cancelled: false, cur: null,
  say(name, text, opt = {}) {
    if (this.cancelled) return Promise.reject(new Error('skip'));
    this.el.classList.remove('hidden', 'done');
    this.el.dataset.who = opt.who || '';
    this.nameEl.textContent = name; this.textEl.textContent = '';
    return new Promise((res, rej) => {
      const c = this.cur = { res, rej, text, i: 0, timer: 0 };
      const hold = (opt.hold ?? 1.3 + text.length * 0.035) / Math.sqrt(S.text);
      const step = () => {
        if (c.i >= text.length) { this.el.classList.add('done'); c.timer = setTimeout(() => this.finish(), hold * 1000); return; }
        const ch = text[c.i++];
        this.textEl.textContent = text.slice(0, c.i);
        if (ch.trim() && c.i % 2) sfx.blip(opt.who);
        c.timer = setTimeout(step, (ch === '.' || ch === ',' || ch === '?' ? 220 : 45) / S.text);
      };
      step();
    });
  },
  tap() {
    const c = this.cur; if (!c) return;
    clearTimeout(c.timer);
    if (c.i < c.text.length) {
      c.i = c.text.length; this.textEl.textContent = c.text; this.el.classList.add('done');
      c.timer = setTimeout(() => this.finish(), 900);
    } else this.finish();
  },
  finish() { const c = this.cur; if (!c) return; clearTimeout(c.timer); this.cur = null; c.res(); },
  hide() { this.el.classList.add('hidden'); },
  cancel() {
    this.cancelled = true;
    if (this.cur) { clearTimeout(this.cur.timer); this.cur.rej(new Error('skip')); this.cur = null; }
    this.hide();
  },
};
dialog.el.addEventListener('pointerdown', () => dialog.tap());

// ---------- 시계: 5억년에서 실제 1초씩 줄어듦 ----------
const YEAR = 31536000n, TOTAL = 500000000n * YEAR;
let startMs = 0, lastSec = -1;
const pad = n => String(n).padStart(2, '0');
function koYears(n) {
  const e = n / 100000000n, m = (n % 100000000n) / 10000n, r = n % 10000n, out = [];
  if (e) out.push(`${e}억`); if (m) out.push(`${m}만`); if (r || !out.length) out.push(`${r}`);
  return out.join(' ') + '년';
}
function updateClock(force) {
  const sec = Math.floor((Date.now() - startMs) / 1000);
  if (sec === lastSec && !force) return;
  lastSec = sec;
  const left = TOTAL - BigInt(Math.max(0, sec));
  const rem = left % YEAR, d = rem / 86400n, h = (rem % 86400n) / 3600n, mi = (rem % 3600n) / 60n, s = rem % 60n;
  $('#clockValue').textContent = koYears(left / YEAR);
  $('#clockSub').textContent = `${d}일 ${pad(h)}시간 ${pad(mi)}분 ${pad(s)}초`;
}

// ---------- 메인 화면 ----------
function showMenu() {
  studio?.dispose();
  studio = new Studio(dialog, renderer, Q()); resize();
  mode = 'menu';
  $('#menu').classList.remove('hidden');
}

let busy = false;
$('#playBtn').addEventListener('click', async () => {
  if (busy) return; busy = true;
  sfx.init(); sfx.click();
  await fade('#000', 1, 900);
  $('#menu').classList.add('hidden');
  dialog.cancelled = false;
  mode = 'cutscene';
  const run = studio.play();
  await sleep(300);
  fade(null, 0, 1300);
  $('#skipBtn').classList.remove('hidden');
  try { await run; } catch (e) { /* 건너뛰기 */ }
  $('#skipBtn').classList.add('hidden');
  dialog.hide();

  // 화면이 하얘졌다가 지평선 세계로
  sfx.flash();
  await fade('#fff', 1, 650);
  await sleep(150);
  studio.dispose(); studio = null;
  world = new World(renderer, S, Q()); resize();
  world.onState = updateToggles; updateToggles(world.st);
  mode = 'world';
  await sleep(500);
  input.enabled = true;
  startMs = Date.now(); lastSec = -1; updateClock(true);
  $('#hud').classList.remove('hidden');
  $('#hint').classList.remove('gone');
  setTimeout(() => $('#hint').classList.add('gone'), 6000);
  sfx.startWind();
  await fade(null, 0, 2200);
  busy = false;
});

$('#skipBtn').addEventListener('click', () => { sfx.click(); dialog.cancel(); studio?.stop(); });

function updateToggles(st) {
  for (const b of document.querySelectorAll('[data-act]')) {
    const a = b.dataset.act;
    b.classList.toggle('on', (a === 'run' && st.run) || a === st.mode);
  }
}

// ---------- 설정 창 ----------
const fields = { sVol: 'volume', sSens: 'sens', sCtrl: 'ctrl', sText: 'text' };
function openSettings() {
  sfx.init(); sfx.click();
  document.exitPointerLock?.();
  for (const [id, k] of Object.entries(fields)) $('#' + id).value = S[k];
  $('#sShadow').checked = S.shadows;
  $('#sHome').classList.toggle('hidden', mode !== 'world');
  $('#settings').classList.remove('hidden');
  input.enabled = false;
  applySettings();
}
function closeSettings() {
  sfx.click(); saveSettings();
  $('#settings').classList.add('hidden');
  input.enabled = mode === 'world';
}
for (const [id, k] of Object.entries(fields)) $('#' + id).addEventListener('input', e => { S[k] = +e.target.value; applySettings(); });
$('#sShadow').addEventListener('change', e => { S.shadows = e.target.checked; applySettings(); });
for (const b of document.querySelectorAll('[data-q]')) b.addEventListener('click', () => { S.quality = b.dataset.q; sfx.click(); applySettings(); });
$('#settingsBtn').addEventListener('click', openSettings);
$('#pauseBtn').addEventListener('click', openSettings);
$('#sClose').addEventListener('click', closeSettings);
$('#settings').addEventListener('pointerdown', e => { if (e.target.id === 'settings') closeSettings(); });
$('#sReset').addEventListener('click', () => { Object.assign(S, DEF); applySettings(); openSettings(); });
$('#sHome').addEventListener('click', async () => {
  closeSettings(); input.enabled = false; busy = true;
  await fade('#000', 1, 700);
  sfx.stopWind();
  world?.dispose(); world = null;
  $('#hud').classList.add('hidden');
  showMenu();
  await fade(null, 0, 900);
  busy = false;
});
addEventListener('keydown', e => { if (e.code === 'Escape' && !busy) ($('#settings').classList.contains('hidden') ? openSettings : closeSettings)(); });
addEventListener('contextmenu', e => e.preventDefault());

// ---------- 루프 ----------
applySettings();
showMenu();
setTimeout(() => fade(null, 0, 1400), 200);
let last = performance.now();
renderer.setAnimationLoop(now => {
  const dt = Math.min(0.05, (now - last) / 1000) * (window.__speed || 1); last = now;
  if (studio && (mode === 'menu' || mode === 'cutscene')) {
    studio.update(dt);
    post.dark = studio.tension;
    post.render(studio.scene, studio.cam, dt, { bloom: 0.38, threshold: 1.1, vig: 0.65, exposure: 1 });
  } else if (mode === 'world' && world) {
    world.update(dt, input);
    post.dark = 0;
    post.render(world.scene, world.cam, dt, { bloom: 0.45, threshold: 1.6, vig: 0.42, exposure: 0.95, sat: 1.12 });
    updateClock();
  }
});

// 테스트용
window.__b500 = { get world() { return world; }, get studio() { return studio; }, get mode() { return mode; } };
