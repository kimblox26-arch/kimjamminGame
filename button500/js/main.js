import * as THREE from 'three';
import { sfx } from './audio.js';
import { Studio } from './studio.js';
import { World } from './world.js';
import { Input } from './input.js';

const $ = s => document.querySelector(s);
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---------- 설정 ----------
const DEF = { volume: 0.7, sens: 1, ctrl: 1, text: 1, shadows: true };
const S = { ...DEF, ...JSON.parse(localStorage.getItem('b500-settings') || '{}') };
const saveSettings = () => localStorage.setItem('b500-settings', JSON.stringify(S));

// ---------- 렌더러 ----------
const canvas = $('#gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = S.shadows;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;

let mode = 'menu', studio = null, world = null;
const input = new Input(canvas);

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h);
  studio?.resize(w, h); world?.resize(w, h);
}
addEventListener('resize', resize); resize();

function applySettings() {
  sfx.setVolume(S.volume);
  document.documentElement.style.setProperty('--cs', S.ctrl);
  if (renderer.shadowMap.enabled !== S.shadows) {
    renderer.shadowMap.enabled = S.shadows;
    for (const sc of [studio?.scene, world?.scene]) sc?.traverse(o => { if (o.material) o.material.needsUpdate = true; });
  }
}
applySettings();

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

// ---------- 메인 → 컷신 → 세계 ----------
let busy = false;
$('#playBtn').addEventListener('click', async () => {
  if (busy) return; busy = true;
  sfx.init(); sfx.click();
  await fade('#000', 1, 900);
  $('#menu').classList.add('hidden');
  studio = new Studio(dialog); resize();
  dialog.cancelled = false;
  mode = 'cutscene';
  await sleep(250);
  fade(null, 0, 1300);
  $('#skipBtn').classList.remove('hidden');
  try { await studio.play(); } catch (e) { /* 건너뛰기 */ }
  $('#skipBtn').classList.add('hidden');
  dialog.hide();

  // 화면이 하얘졌다가 지평선 세계로
  sfx.flash();
  await fade('#fff', 1, 650);
  await sleep(700);
  studio.dispose(); studio = null;
  world = new World(renderer, S); resize();
  world.onState = updateToggles; updateToggles(world.st);
  mode = 'world';
  input.enabled = true;
  startMs = Date.now(); lastSec = -1; updateClock(true);
  $('#hud').classList.remove('hidden');
  $('#hint').classList.remove('gone');
  setTimeout(() => $('#hint').classList.add('gone'), 5000);
  sfx.startWind();
  await fade(null, 0, 2000);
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
  for (const [id, k] of Object.entries(fields)) $('#' + id).value = S[k];
  $('#sShadow').checked = S.shadows;
  $('#sHome').classList.toggle('hidden', mode !== 'world');
  $('#settings').classList.remove('hidden');
  input.enabled = false;
}
function closeSettings() {
  sfx.click(); saveSettings();
  $('#settings').classList.add('hidden');
  input.enabled = mode === 'world';
}
for (const [id, k] of Object.entries(fields)) $('#' + id).addEventListener('input', e => { S[k] = +e.target.value; applySettings(); });
$('#sShadow').addEventListener('change', e => { S.shadows = e.target.checked; applySettings(); });
$('#settingsBtn').addEventListener('click', openSettings);
$('#pauseBtn').addEventListener('click', openSettings);
$('#sClose').addEventListener('click', closeSettings);
$('#settings').addEventListener('pointerdown', e => { if (e.target.id === 'settings') closeSettings(); });
$('#sReset').addEventListener('click', () => { Object.assign(S, DEF); applySettings(); openSettings(); });
$('#sHome').addEventListener('click', async () => {
  closeSettings(); input.enabled = false; busy = true;
  await fade('#000', 1, 700);
  sfx.stopWind();
  world?.dispose(); world = null; mode = 'menu';
  $('#hud').classList.add('hidden'); $('#menu').classList.remove('hidden');
  await fade(null, 0, 700);
  busy = false;
});
addEventListener('keydown', e => { if (e.code === 'Escape') ($('#settings').classList.contains('hidden') ? openSettings : closeSettings)(); });
addEventListener('contextmenu', e => e.preventDefault());

// ---------- 루프 ----------
let last = performance.now();
renderer.setAnimationLoop(now => {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (mode === 'cutscene' && studio) { studio.update(dt); renderer.render(studio.scene, studio.cam); }
  else if (mode === 'world' && world) { world.update(dt, input); renderer.render(world.scene, world.cam); updateClock(); }
});

// 디버그/테스트용
window.__b500 = { get world() { return world; }, get studio() { return studio; }, get mode() { return mode; } };
