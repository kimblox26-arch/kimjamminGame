// 시작점: 렌더러(옛날 화면), 입력(마우스·키보드·터치), HUD, 화면 전환, 지도, 주 루프
import * as THREE from 'three';
import { TS, TILE } from '../../abyss/js/world.js';
import { G, initGame, startRaid, update, bgTick, useSkill, cls, interact, useMed, useBattery, loadSave, writeSave, resetSave, kit, used, capacity, closeLoot, syncArms } from './game.js';
import { WEAPONS, WEAPON, SLOT_NAME, AMMO } from './weapons.js';
import { ITEMS, iconURL } from './items.js';
import { initSound, setVolume, play, ambience } from './sound.js';
import { Retro, patchVertexSnap } from './retro.js';
import { setHooks, openHideout, renderHideout, openLoot, renderLoot, showResult, netChanged } from './ui.js';
import { net, netUpdate, teamStart, beginRaid, setWhere, inRoom, hostRoom, joinRoom, leaveRoom } from './net.js';
import { CLASS, portrait } from './classes.js';

const $ = s => document.querySelector(s);
loadSave();
patchVertexSnap(G.opt.wobble);
const canvas = $('#c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.autoClear = false;
const retro = new Retro(renderer);
const scene = new THREE.Scene();
const cam = new THREE.PerspectiveCamera(72, 1, 0.05, 120);
const touch = matchMedia('(pointer: coarse)').matches;
if (touch) document.body.classList.add('touch');
initGame(scene, cam);

// title | options | help | hideout | loading | play | pause | loot | inv | note | result
let state = 'title', prevState = 'title', showMap = false;

// ───────── 설정 ─────────
function applyOpt() {
  renderer.shadowMap.enabled = G.opt.shadows;
  G.torch.castShadow = G.opt.shadows;
  retro.mat.uniforms.levels.value = G.opt.dither ? 31 : 255;
  retro.mat.uniforms.dither.value = G.opt.dither ? 1 : 0;
  setVolume(G.opt.volume);
  resize();
}
function resize() {
  const w = innerWidth, h = innerHeight;
  retro.setSize(w, h, +G.opt.lines * (touch ? 1 : 1));
  cam.aspect = w / h; cam.updateProjectionMatrix();
  G.arsenal.cam.aspect = w / h; G.arsenal.cam.updateProjectionMatrix();
}
addEventListener('resize', resize);
const bindOpt = (id, key, parse = Number) => {
  const el = $(id);
  if (el.type === 'checkbox') el.checked = G.opt[key]; else el.value = G.opt[key];
  el.addEventListener('input', () => { G.opt[key] = el.type === 'checkbox' ? el.checked : parse(el.value); applyOpt(); writeSave(); });
};
bindOpt('#sens', 'sens'); bindOpt('#lines', 'lines'); bindOpt('#fov', 'fov'); bindOpt('#vol', 'volume'); bindOpt('#shadows', 'shadows'); bindOpt('#dither', 'dither'); bindOpt('#wobble', 'wobble');
applyOpt();
{
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'), d = x.createImageData(128, 128);
  for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
  x.putImageData(d, 0, 0);
  $('#grain').style.background = `url(${c.toDataURL()})`;
}

// ───────── 화면 전환 ─────────
const SCREENS = { title: '#title', options: '#options', help: '#help', hideout: '#hideout', loading: '#loading', pause: '#pause', loot: '#loot', inv: '#loot', note: '#note', result: '#result' };
const RAID = new Set(['play', 'pause', 'loot', 'inv', 'note']);
function lock() { if (!touch) { try { canvas.requestPointerLock?.()?.catch?.(() => {}); } catch { /* 무시 */ } } }
function setState(s) {
  prevState = state; state = s;
  for (const id of new Set(Object.values(SCREENS))) $(id).classList.toggle('hide', SCREENS[s] !== id);
  $('#hud').classList.toggle('hide', !RAID.has(s));
  $('#touch').classList.toggle('hide', !(touch && s === 'play'));
  if (s !== 'play') { I.fire = I.aim = false; I.mx = I.my = 0; for (const k in keys) keys[k] = false; }
  if (s === 'play') lock();
  else if (document.pointerLockElement) document.exitPointerLock();
  if (s !== 'play' && showMap) { showMap = false; $('#map').classList.add('hide'); }
  if (s === 'hideout' || s === 'result') setWhere(s);
}
window.__back = () => {
  if (state === 'play') setState('pause');
  else if (state === 'loot' || state === 'inv') closeLootWin();
  else if (state === 'pause' || state === 'note') setState(state === 'note' && prevState === 'inv' ? 'inv' : 'play');
  else if (state === 'options' || state === 'help') setState(optReturn);
  else if (state === 'hideout') setState('title');
  return true;
};
let optReturn = 'title';
window.__pause = () => { if (state === 'play') setState('pause'); };
document.addEventListener('visibilitychange', () => { if (document.hidden) window.__pause(); });
$('#start').onclick = () => { initSound(); setVolume(G.opt.volume); play('ui'); openHideout('gear'); setState('hideout'); };
$('#optBtn').onclick = () => { optReturn = 'title'; setState('options'); };
$('#helpBtn').onclick = () => { optReturn = 'title'; setState('help'); };
$('#pauseOpt').onclick = () => { optReturn = 'pause'; setState('options'); };
$('#hqMenu').onclick = () => setState('title');
for (const b of document.querySelectorAll('.back')) b.onclick = () => setState(optReturn);
$('#wipe').onclick = () => { if (confirm('저장된 창고·돈·기록을 모두 지울까?')) { resetSave(); play('deny'); } };
$('#resume').onclick = () => setState('play');
$('#giveUp').onclick = () => { if (G.inRaid) { G.hurt(9999, G.p.x, G.p.y, 'quit'); setState('play'); } };
$('#noteClose').onclick = () => setState(prevState === 'inv' || prevState === 'loot' ? prevState : 'play');
$('#resOk').onclick = () => { play('ui'); openHideout('gear'); setState('hideout'); };
canvas.addEventListener('click', () => { if (state === 'play' && !document.pointerLockElement) lock(); });
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && state === 'play' && !touch) setState('pause'); });

const TIPS = ['총소리는 멀리까지 들린다. 검은 들리지 않는다.', '가방이 가득 차면 느려진다. 무엇을 버릴지 골라라.', '금고 열쇠는 상자나 시체에서 나온다.', '그림자는 바라보는 동안 움직이지 않는다.', '죽으면 들고 간 것을 모두 잃는다. 비싼 장비는 신중하게.', '발전기를 돌리면 엘리베이터가 열린다. 그리고 놈들이 몰려온다.'];
setHooks({
  deploy(zi) {
    if (net.client) return;
    launch(zi, net.host && net.members.length > 1 ? teamStart(zi) : null);
  },
  closeLoot: () => closeLootWin(),
});
// 출격: 혼자 또는 함께 (o = 방장이 정한 씨앗·인원)
function launch(zi, o) {
  $('#loadTip').textContent = TIPS[Math.floor(Math.random() * TIPS.length)];
  setState('loading');
  setTimeout(() => {
    startRaid(zi, o ? { seed: o.seed, team: o.team, idx: o.idx, client: !!o.client } : {});
    if (inRoom()) beginRaid(o || { rid: Math.random().toString(36).slice(2, 8) });
    setState('play');
  }, 60);
}
net.onStart = m => {
  if (state === 'hideout' || state === 'title' || state === 'options' || state === 'help') { play('join'); launch(m.zi, { ...m, client: true }); }
};
net.onChange = () => netChanged();
function openLootWin(pr) { openLoot(pr); setState(pr ? 'loot' : 'inv'); }
function closeLootWin() { closeLoot(); setState('play'); }

// ───────── 입력 ─────────
const I = G.input, keys = {};
function moveAxes() {
  if (state !== 'play') return;
  I.my = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
  I.mx = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
  I.sprint = !!(keys.ShiftLeft || keys.ShiftRight);
}
function slotSelect(n) {
  const o = kit().slots[['', 'melee', 'secondary', 'primary'][n]];
  if (o) G.arsenal.select(o.id);
}
addEventListener('keydown', e => {
  if (e.code === 'Tab') e.preventDefault();
  if (state === 'loot' || state === 'inv') { if (['KeyE', 'Tab', 'Escape', 'KeyI'].includes(e.code)) closeLootWin(); return; }
  if (state === 'note') { if (['KeyE', 'Escape', 'Space', 'Enter'].includes(e.code)) $('#noteClose').click(); return; }
  if (state !== 'play' || e.repeat) return;
  keys[e.code] = true; moveAxes();
  if (/^Digit[123]$/.test(e.code)) slotSelect(+e.code.slice(5));
  switch (e.code) {
    case 'KeyR': G.arsenal.reload(); break;
    case 'KeyF': G.flashOn = !G.flashOn; play('click'); break;
    case 'KeyE': interact(); if (G.looting) openLootWin(G.looting); break;
    case 'KeyQ': useMed('bandage'); break;
    case 'KeyH': useMed('medkit'); break;
    case 'KeyB': useBattery(); break;
    case 'KeyZ': useSkill(); break;
    case 'Tab': case 'KeyI': openLootWin(null); break;
    case 'KeyM': showMap = !showMap; $('#map').classList.toggle('hide', !showMap); mapT = 0; break;
  }
});
addEventListener('keyup', e => { keys[e.code] = false; moveAxes(); });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; moveAxes(); I.fire = I.aim = false; });
addEventListener('mousemove', e => { if (document.pointerLockElement && state === 'play') { I.dx += e.movementX; I.dy += e.movementY; } });
addEventListener('mousedown', e => {
  if (state !== 'play' || !document.pointerLockElement) return;
  if (e.button === 0) { I.fire = true; I.firePressed = true; }
  if (e.button === 2) I.aim = true;
});
addEventListener('mouseup', e => { if (e.button === 0) I.fire = false; if (e.button === 2) I.aim = false; });
addEventListener('contextmenu', e => e.preventDefault());
addEventListener('wheel', e => { if (state === 'play') G.arsenal.cycle(e.deltaY > 0 ? 1 : -1); }, { passive: true });

if (touch) {
  const stick = $('#stick'), knob = stick.querySelector('i');
  let sid = null, sx = 0, sy = 0, lid = null, lx = 0, ly = 0, touchRun = false;
  stick.addEventListener('touchstart', e => { const t = e.changedTouches[0]; sid = t.identifier; const r = stick.getBoundingClientRect(); sx = r.left + r.width / 2; sy = r.top + r.height / 2; e.preventDefault(); }, { passive: false });
  addEventListener('touchmove', e => {
    if (state !== 'play') return;
    for (const t of e.changedTouches) {
      if (t.identifier === sid) {
        let dx = t.clientX - sx, dy = t.clientY - sy; const d = Math.hypot(dx, dy), m = 52;
        if (d > m) { dx = dx / d * m; dy = dy / d * m; }
        knob.style.transform = `translate(${dx}px,${dy}px)`;
        I.mx = dx / m; I.my = -dy / m; I.sprint = touchRun && I.my > 0.5;
      } else if (t.identifier === lid) { I.dx += (t.clientX - lx) * 1.6; I.dy += (t.clientY - ly) * 1.6; lx = t.clientX; ly = t.clientY; }
    }
  }, { passive: false });
  addEventListener('touchend', e => {
    for (const t of e.changedTouches) {
      if (t.identifier === sid) { sid = null; I.mx = I.my = 0; knob.style.transform = ''; }
      if (t.identifier === lid) lid = null;
    }
  });
  canvas.addEventListener('touchstart', e => { const t = e.changedTouches[0]; if (t.clientX > innerWidth * 0.35 && lid === null) { lid = t.identifier; lx = t.clientX; ly = t.clientY; } }, { passive: true });
  for (const b of document.querySelectorAll('.tb')) {
    const k = b.dataset.k;
    b.addEventListener('touchstart', e => {
      e.preventDefault(); e.stopPropagation();
      const t = e.changedTouches[0];
      if (k === 'fire') { I.fire = true; I.firePressed = true; if (lid === null) { lid = t.identifier; lx = t.clientX; ly = t.clientY; } }
      else if (k === 'aim') { I.aim = !I.aim; b.classList.toggle('on', I.aim); }
      else if (k === 'reload') G.arsenal.reload();
      else if (k === 'swap') G.arsenal.cycle(1);
      else if (k === 'use') { interact(); if (G.looting) openLootWin(G.looting); }
      else if (k === 'light') { G.flashOn = !G.flashOn; play('click'); }
      else if (k === 'med') { useMed(kit().cons.bandage > 0 ? 'bandage' : 'medkit'); }
      else if (k === 'run') { touchRun = !touchRun; b.classList.toggle('on', touchRun); }
      else if (k === 'inv') openLootWin(null);
      else if (k === 'skill') useSkill();
      else if (k === 'map') { showMap = !showMap; $('#map').classList.toggle('hide', !showMap); mapT = 0; }
      else if (k === 'pause') setState('pause');
    }, { passive: false });
    b.addEventListener('touchend', e => { e.preventDefault(); if (k === 'fire') I.fire = false; }, { passive: false });
  }
}

// ───────── HUD ─────────
const hud = {
  skBox: $('#skillBox'), skIcon: $('#skIcon'), skName: $('#skName'), skI: $('#skI'), skKey: $('#skKey'), team: $('#team'), xLabel: $('#xLabel'),
  arI: $('#arI'), stI: $('#stI'), hpN: $('#hpN'), cond: $('#cond'), ecg: $('#ecg').getContext('2d'),
  mag: $('#mag'), res: $('#res'), wname: $('#wname'), slots: $('#slots'), pouch: $('#pouch'), bagUse: $('#bagUse'),
  timer: $('#timer'), zone: $('#zoneName'), exits: $('#exitList'), prompt: $('#prompt'), xbar: $('#extractBar'), xbarI: $('#extractBar i'),
  boss: $('#bossbar'), bossI: $('#bossbar i'), bossN: $('#bossbar span'), cross: $('#cross'), scope: $('#scope'), dmg: $('#dmg'), flash: $('#flashfx'),
};
const cache = {};
const setText = (k, el, v) => { if (cache[k] !== v) { cache[k] = v; el.textContent = v; } };
const setHTML = (k, el, v) => { if (cache[k] !== v) { cache[k] = v; el.innerHTML = v; } };
const setStyle = (k, el, prop, v) => { if (cache[k] !== v) { cache[k] = v; el.style[prop] = v; } };
let ecgPh = 0, teamT = 0;
function drawEcg(dt, hp) {
  const x = hud.ecg, W = 96, H = 28, col = hp > 60 ? '#4ad860' : hp > 30 ? '#f0c040' : '#ff3a20';
  ecgPh += dt * (hp > 60 ? 1.1 : hp > 30 ? 1.6 : 2.4);
  x.fillStyle = '#031006'; x.fillRect(0, 0, W, H);
  x.fillStyle = '#0a2a10'; for (let i = 0; i < W; i += 8) x.fillRect(i, 0, 1, H);
  x.fillStyle = col;
  let py = H / 2;
  for (let i = 0; i < W; i++) {
    const t = ((i / W) * 2 + ecgPh) % 1;
    let y = H / 2;
    if (G.p.dead) y = H / 2;
    else if (t > 0.30 && t < 0.33) y = H / 2 - 3; else if (t > 0.40 && t < 0.42) y = H / 2 + 4; else if (t > 0.42 && t < 0.45) y = 2; else if (t > 0.45 && t < 0.48) y = H - 4; else if (t > 0.60 && t < 0.66) y = H / 2 - 3;
    const a = Math.min(py, y), b = Math.max(py, y);
    x.fillRect(i, a, 1, Math.max(1, b - a));
    py = y;
  }
}
function updateHud(dt) {
  const p = G.p, k = kit(), ars = G.arsenal, w = ars.w, R = G.raid;
  drawEcg(dt, p.hp);
  const hp = Math.max(0, p.hp);
  setText('hpN', hud.hpN, String(Math.ceil(hp)));
  const cond = p.dead ? ['사망', 'bad'] : hp > 60 ? ['정상', 'ok'] : hp > 30 ? ['주의', 'warn'] : ['위험', 'bad'];
  if (cache.cond !== cond[0]) { cache.cond = cond[0]; hud.cond.textContent = cond[0]; hud.cond.className = cond[1]; }
  const ar = k.slots.armor;
  setStyle('ar', hud.arI, 'width', (ar ? ar.dur / ITEMS[ar.id].dur * 100 : 0).toFixed(0) + '%');
  setStyle('st', hud.stI, 'width', (p.stamina * 100).toFixed(0) + '%');
  if (w) {
    setText('wn', hud.wname, w.name);
    if (w.melee) { setText('mag', hud.mag, '∞'); setText('res', hud.res, ''); }
    else if (w.belt) { setText('mag', hud.mag, String(k.cons[w.ammo] || 0)); setText('res', hud.res, w.id === 'minigun' && ars.spinV < 1 && ars.spinV > 0 ? '회전 중' : AMMO[w.ammo].name); }
    else { setText('mag', hud.mag, String(k.mags[w.id] ?? 0)); setText('res', hud.res, (ars.reloading ? '장전 ' : '') + '/ ' + k.cons[w.ammo]); }
    hud.mag.classList.toggle('low', !w.melee && (w.belt ? (k.cons[w.ammo] || 0) < 60 : (k.mags[w.id] ?? 0) <= Math.ceil(w.mag / 4)));
  } else { setText('wn', hud.wname, '맨손'); setText('mag', hud.mag, '-'); setText('res', hud.res, ''); }
  const sl = ['melee', 'secondary', 'primary'].map((s, i) => { const o = k.slots[s]; return `<span class="${o ? 'own' : ''} ${o && o.id === ars.cur ? 'cur' : ''}">${i + 1} ${o ? WEAPON[o.id].name : SLOT_NAME[i + 1]}</span>`; }).join('');
  setHTML('sl', hud.slots, sl);
  const pc = `${k.cons.bandage}|${k.cons.medkit}|${k.cons.battery}|${Math.ceil(G.battery)}|${G.flashOn}`;
  if (cache.pc !== pc) { cache.pc = pc; hud.pouch.innerHTML = `<span><img src="${iconURL('bandage')}">${k.cons.bandage}<kbd>Q</kbd></span><span><img src="${iconURL('medkit')}">${k.cons.medkit}<kbd>H</kbd></span><span class="${G.battery < 20 ? 'low' : ''}"><img src="${iconURL('battery')}">${G.flashOn ? Math.ceil(G.battery) + '%' : '꺼짐'}<kbd>F</kbd></span>`; }
  setText('bu', hud.bagUse, `가방 ${used()}/${capacity()}칸`);
  // 시간·탈출구
  const left = Math.max(0, R.left), mm = Math.floor(left / 60), ss = Math.floor(left % 60);
  setText('tm', hud.timer, `${mm}:${String(ss).padStart(2, '0')}`);
  hud.timer.classList.toggle('low', left < 60);
  setText('zn', hud.zone, G.zone.name);
  const genOn = G.props.some(q => q.kind === 'generator' && !q.used);
  setHTML('ex', hud.exits, G.exits.map(e => `<div class="${e.open ? 'on' : 'off'}">${e.open ? '▲' : '✕'} ${e.name}${!e.open && R.gen > 0 ? ` (${Math.ceil(R.gen)}초)` : ''}</div>`).join('') + (genOn ? '<div class="gen">⚡ 발전기를 찾아라</div>' : ''));
  const rv = G.reviving, bar = rv ? rv.t / 3 : R.extractT / 6;
  setStyle('xb', hud.xbar, 'display', bar > 0 ? 'block' : 'none');
  if (bar > 0) { setStyle('xbw', hud.xbarI, 'width', Math.min(100, bar * 100).toFixed(0) + '%'); setText('xl', hud.xLabel, rv ? '동료 살리는 중' : '탈출 중'); }
  // 직업 기술
  const C = cls(), cd = p.skillCd || 0;
  if (cache.skc !== C.id) { cache.skc = C.id; hud.skIcon.src = portrait(C.id); hud.skName.textContent = C.skill.name; hud.skName.style.color = C.col; }
  setStyle('ski', hud.skI, 'width', ((1 - cd / C.skill.cd) * 100).toFixed(0) + '%');
  setText('skk', hud.skKey, cd > 0 ? `${Math.ceil(cd)}초` : touch ? '준비됨' : '[Z] 준비됨');
  hud.skBox.classList.toggle('ready', cd <= 0);
  // 동료
  if ((teamT -= dt) <= 0) {
    teamT = 0.25;
    setHTML('tm', hud.team, G.mates.map(a => { const c = CLASS[a.cls] || CLASS.survivor, st = a.dead ? '<em>사망</em>' : a.out ? '<em style="color:#4ad860">탈출</em>' : a.down ? '<em>쓰러짐!</em>' : ''; return `<div class="tm ${a.dead || a.out ? 'out' : ''}"><img src="${portrait(c.id)}"><span style="color:${c.col}">${a.name}</span>${st || `<div class="meter red"><i style="width:${Math.max(0, a.hp / (a.maxHp || 100) * 100).toFixed(0)}%"></i></div>`}</div>`; }).join(''));
  }
  const b = G.boss, showBoss = !!(b && G.bossAwake);
  setStyle('bd', hud.boss, 'display', showBoss ? 'block' : 'none');
  if (showBoss) { setText('bn', hud.bossN, b.def.name); setStyle('bw', hud.bossI, 'width', Math.max(0, b.hp / b.maxHp * 100).toFixed(1) + '%'); }
  setStyle('sc', hud.scope, 'display', ars.cur === 'sniper' && ars.ads > 0.9 ? 'block' : 'none');
  hud.cross.classList.toggle('ads', ars.ads > 0.6);
  G.dmgFx = Math.max(0, (G.dmgFx || 0) - dt * 1.5);
  const lowHp = p.hp < 30 && !p.dead ? 0.35 + Math.sin(performance.now() / 300) * 0.1 : 0;
  setStyle('dm', hud.dmg, 'opacity', Math.min(1, G.dmgFx + lowHp).toFixed(2));
  G.shotFlash = Math.max(0, (G.shotFlash || 0) - dt * 3);
  setStyle('fx', hud.flash, 'opacity', G.shotFlash.toFixed(2));
  canvas.classList.toggle('low', p.hp < 30);
}
function toast(t) {
  const d = document.createElement('div'); d.textContent = t; $('#toasts').prepend(d);
  setTimeout(() => d.remove(), 2400);
  while ($('#toasts').children.length > 4) $('#toasts').lastChild.remove();
}
let bannerT = 0;
G.ui = {
  toast,
  banner(t, s = '', dur = 3) { $('#banner b').textContent = t; $('#banner span').textContent = s; $('#banner').classList.add('on'); bannerT = dur; },
  prompt(t) { setText('pr', hud.prompt, t); },
  hurt(ang, k) {
    G.dmgFx = Math.min(1, (G.dmgFx || 0) + 0.25 + k * 0.5);
    const i = document.createElement('i');
    i.style.transform = `rotate(${(ang + Math.PI / 2) * 180 / Math.PI}deg)`;
    $('#dirs').append(i);
    requestAnimationFrame(() => { i.style.opacity = '0'; });
    setTimeout(() => i.remove(), 1000);
  },
  hitmark(kill) {
    const h = $('#hitm'); h.classList.toggle('kill', !!kill);
    h.style.transition = 'none'; h.style.opacity = '1';
    requestAnimationFrame(() => { h.style.transition = 'opacity 0.25s'; h.style.opacity = '0'; });
  },
  // 근접 공격 때 화면에 튀는 피
  blood(n) {
    const box = $('#bloodfx');
    for (let i = 0; i < n * 3; i++) {
      const d = document.createElement('i'), s = 30 + Math.random() * 90;
      const edge = Math.random() < 0.5;
      d.style.cssText = `width:${s}px;height:${s * (0.7 + Math.random() * 0.6)}px;left:${edge ? Math.random() * 30 : 55 + Math.random() * 40}%;top:${Math.random() * 80}%`;
      box.append(d);
      setTimeout(() => { d.style.opacity = '0'; d.style.transform = 'translateY(30px) scaleY(1.4)'; }, 400 + Math.random() * 500);
      setTimeout(() => d.remove(), 2200);
    }
  },
  note(n) { $('#note h3').textContent = n.title; $('#note p').textContent = n.text; setState('note'); },
  openLoot: pr => openLootWin(pr),
  refreshLoot: () => { if (state === 'loot') renderLoot(); },
  closeLoot: () => { if (state === 'loot' || state === 'inv') closeLootWin(); },
  raidEnd(r) { showResult(r); setState('result'); },
};

// ───────── 지도 ─────────
const mapC = $('#map canvas'), mapX = mapC.getContext('2d');
function drawMap() {
  const L = G.L, s = Math.max(3, Math.min(7, Math.floor(Math.min(innerWidth * 0.85 / L.w, innerHeight * 0.7 / L.h))));
  mapC.width = L.w * s; mapC.height = L.h * s;
  mapX.fillStyle = '#050505'; mapX.fillRect(0, 0, mapC.width, mapC.height);
  for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {
    const i = y * L.w + x;
    if (!L.seen[i]) continue;
    const t = L.tiles[i];
    mapX.fillStyle = t === TILE.WALL ? '#6a5e4c' : t === TILE.WATER ? '#1e3442' : t === TILE.LAVA ? '#7a2a0a' : t === TILE.PIT ? '#000' : t === TILE.PILLAR ? '#3a3630' : L.vis[i] ? '#302a22' : '#1c1915';
    mapX.fillRect(x * s, y * s, s, s);
  }
  // 탈출구는 처음부터 지도에 표시된다 (작전 정보)
  for (const e of G.exits) { mapX.fillStyle = e.open ? '#4ad860' : '#ff4020'; mapX.fillRect(e.tx * s - s, e.ty * s - s, s * 3, s * 3); }
  for (const pr of G.props) if (pr.kind === 'generator' && !pr.used) { mapX.fillStyle = '#f0b040'; mapX.fillRect(pr.x / TS * s - s, pr.y / TS * s - s, s * 2, s * 2); }
  const p = G.p, px = p.x / TS * s, py = p.y / TS * s;
  mapX.fillStyle = '#fff';
  mapX.beginPath(); mapX.moveTo(px + Math.cos(p.a) * s * 2, py + Math.sin(p.a) * s * 2); mapX.lineTo(px + Math.cos(p.a + 2.5) * s * 1.3, py + Math.sin(p.a + 2.5) * s * 1.3); mapX.lineTo(px + Math.cos(p.a - 2.5) * s * 1.3, py + Math.sin(p.a - 2.5) * s * 1.3); mapX.fill();
}

// ───────── 주 루프 ─────────
let last = performance.now(), mapT = 0;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.05, (now - last) / 1000); last = now;
  // 근접 타격 순간 잠깐 느려지는 연출
  if (G.hitStop > 0) { G.hitStop -= dt; if (!G.mates.length) dt *= 0.12; }
  const live = G.inRaid || (G.p?.dead && G.L);
  // 함께하기 중에는 멈춤 화면에서도 세계가 돌아간다
  const runRaid = state === 'play' || state === 'loot' || state === 'inv' || (G.mates.length && RAID.has(state));
  if (runRaid && G.L && G.p && (G.inRaid || G.p.dead)) update(dt);
  bgTick(dt);
  netUpdate(dt);
  if (RAID.has(state) && G.L) {
    updateHud(dt);
    if ((bannerT -= dt) <= 0) $('#banner').classList.remove('on');
    if (showMap && (mapT -= dt) <= 0) { mapT = 0.25; drawMap(); }
  }
  if (RAID.has(state) && G.L && live !== undefined) {
    retro.render(G.p.dead ? [[scene, cam]] : [[scene, cam], [G.arsenal.scene, G.arsenal.cam]]);
  } else { renderer.setRenderTarget(null); renderer.clear(); }
}
requestAnimationFrame(frame);
// 테스트용
window.__G = G;
window.__T = { net, hostRoom, joinRoom, leaveRoom, useSkill, launch, update, startRaid, interact, setState: s => setState(s), getState: () => state, openHideout, renderHideout, syncArms };
