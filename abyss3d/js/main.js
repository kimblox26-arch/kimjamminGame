// 시작점: 렌더러, 입력(마우스·키보드·터치), HUD, 메뉴, 지도, 주 루프
import * as THREE from 'three';
import { TS, TILE } from '../../abyss/js/world.js';
import { G, initGame, newRun, update, interact, useMedkit, continueEndless, loadSave, writeSave, BIOME_NAME, enterFloor } from './game.js';
import { WEAPONS, WEAPON, AMMO } from './weapons.js';
import { initSound, setVolume, play, ambience } from './sound.js';

const $ = s => document.querySelector(s);
const canvas = $('#c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.autoClear = false;
const scene = new THREE.Scene();
const cam = new THREE.PerspectiveCamera(72, 1, 0.05, 120);
const touch = matchMedia('(pointer: coarse)').matches;
if (touch) document.body.classList.add('touch');

loadSave();
initGame(scene, cam);
let state = 'title'; // title | play | pause | inv | note | dead | win
let showMap = false;

// ───────── 설정 ─────────
function applyOpt() {
  renderer.setPixelRatio(G.opt.quality * (touch ? Math.min(2, devicePixelRatio) * 0.6 : 1));
  renderer.shadowMap.enabled = G.opt.shadows;
  G.torch.castShadow = G.opt.shadows;
  setVolume(G.opt.volume);
  resize();
}
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  cam.aspect = w / h; cam.updateProjectionMatrix();
  G.arsenal.cam.aspect = w / h; G.arsenal.cam.updateProjectionMatrix();
}
addEventListener('resize', resize);
const bindOpt = (id, key, parse = Number) => {
  const el = $(id);
  if (el.type === 'checkbox') el.checked = G.opt[key]; else el.value = G.opt[key];
  el.addEventListener('input', () => { G.opt[key] = el.type === 'checkbox' ? el.checked : parse(el.value); applyOpt(); writeSave(); if (key === 'fov') cam.fov = G.opt.fov; });
};
bindOpt('#sens', 'sens'); bindOpt('#quality', 'quality'); bindOpt('#fov', 'fov'); bindOpt('#vol', 'volume'); bindOpt('#shadows', 'shadows');
applyOpt();

// 필름 그레인 텍스처
{
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'), d = x.createImageData(128, 128);
  for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
  x.putImageData(d, 0, 0);
  $('#grain').style.background = `url(${c.toDataURL()})`;
}

// ───────── 화면 전환 ─────────
const screens = ['#title', '#pause', '#inv', '#note', '#death', '#victory'];
function showScreen(id) { for (const s of screens) $(s).classList.toggle('hide', s !== id); }
function lock() { if (!touch) canvas.requestPointerLock?.()?.catch?.(() => {}); }
function setState(s) {
  state = s;
  $('#hud').classList.toggle('hide', s === 'title');
  $('#touch').classList.toggle('hide', !(touch && s === 'play'));
  showScreen({ title: '#title', pause: '#pause', inv: '#inv', note: '#note', dead: '#death', win: '#victory' }[s] || null);
  if (s === 'play') lock();
  else if (document.pointerLockElement) document.exitPointerLock();
}
function bestText() {
  const s = G.save;
  $('#best').textContent = s.best ? `최고 기록: 지하 ${s.best}층 · 최고 점수 ${s.bestScore}${s.wins ? ` · 탈출 ${s.wins}회` : ''}` : '';
}
bestText();
$('#start').onclick = () => { initSound(); setVolume(G.opt.volume); newRun(); setState('play'); };
$('#resume').onclick = () => setState('play');
$('#toTitle').onclick = $('#deathTitle').onclick = $('#winTitle').onclick = () => { ambience(0, false); bestText(); setState('title'); };
$('#retry').onclick = () => { newRun(); setState('play'); };
$('#endless').onclick = () => { continueEndless(); setState('play'); };
$('#invClose').onclick = () => setState('play');
$('#noteClose').onclick = () => setState('play');
canvas.addEventListener('click', () => { if (state === 'play' && !document.pointerLockElement) lock(); });
document.addEventListener('pointerlockchange', () => {
  if (!document.pointerLockElement && state === 'play' && !touch) setState('pause');
});

// ───────── 입력 ─────────
const I = G.input, keys = {};
function moveAxes() {
  I.my = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
  I.mx = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
  I.sprint = !!(keys.ShiftLeft || keys.ShiftRight);
}
addEventListener('keydown', e => {
  if (e.code === 'Tab') e.preventDefault();
  if (state === 'inv' && (e.code === 'Tab' || e.code === 'KeyI')) { setState('play'); return; }
  if (state === 'note' && (e.code === 'KeyE' || e.code === 'Space' || e.code === 'Enter')) { setState('play'); return; }
  if (state !== 'play') return;
  if (e.repeat) return;
  keys[e.code] = true; moveAxes();
  const ars = G.arsenal;
  if (e.code.startsWith('Digit')) { const w = WEAPONS.find(w => w.slot === +e.code.slice(5)); if (w) ars.select(w.id); }
  switch (e.code) {
    case 'KeyR': ars.reload(); break;
    case 'KeyF': G.flashOn = !G.flashOn; play('click'); break;
    case 'KeyE': interact(); break;
    case 'KeyQ': case 'KeyH': useMedkit(); break;
    case 'KeyB': if (G.inv.batteries > 0 && G.battery < 95) { G.inv.batteries--; G.battery = 100; play('light'); toast('손전등 건전지 교체'); } break;
    case 'Tab': case 'KeyI': openInv(); break;
    case 'KeyM': showMap = !showMap; $('#map').classList.toggle('hide', !showMap); break;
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

// 터치: 왼쪽 막대로 이동, 화면 오른쪽 끌기로 시점, 버튼
if (touch) {
  const stick = $('#stick'), knob = stick.querySelector('i');
  let sid = null, sx = 0, sy = 0, lid = null, lx = 0, ly = 0;
  stick.addEventListener('touchstart', e => { const t = e.changedTouches[0]; sid = t.identifier; const r = stick.getBoundingClientRect(); sx = r.left + r.width / 2; sy = r.top + r.height / 2; e.preventDefault(); }, { passive: false });
  addEventListener('touchmove', e => {
    for (const t of e.changedTouches) {
      if (t.identifier === sid) {
        let dx = t.clientX - sx, dy = t.clientY - sy; const d = Math.hypot(dx, dy), m = 55;
        if (d > m) { dx = dx / d * m; dy = dy / d * m; }
        knob.style.transform = `translate(${dx}px,${dy}px)`;
        I.mx = dx / m; I.my = -dy / m;
        if (I.my > 0.95 && touchRun) I.sprint = true;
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
  let touchRun = false;
  for (const b of document.querySelectorAll('.tb')) {
    const k = b.dataset.k;
    b.addEventListener('touchstart', e => {
      e.preventDefault(); e.stopPropagation();
      const t = e.changedTouches[0];
      if (k === 'fire') { I.fire = true; I.firePressed = true; lid = lid ?? t.identifier; lx = t.clientX; ly = t.clientY; }
      else if (k === 'aim') { I.aim = !I.aim; b.classList.toggle('on', I.aim); }
      else if (k === 'reload') G.arsenal.reload();
      else if (k === 'swap') G.arsenal.cycle(1);
      else if (k === 'use') interact();
      else if (k === 'light') { G.flashOn = !G.flashOn; play('click'); }
      else if (k === 'med') useMedkit();
      else if (k === 'run') { touchRun = !touchRun; I.sprint = touchRun; b.classList.toggle('on', touchRun); }
      else if (k === 'inv') openInv();
      else if (k === 'map') { showMap = !showMap; $('#map').classList.toggle('hide', !showMap); }
      else if (k === 'pause') setState('pause');
    }, { passive: false });
    b.addEventListener('touchend', e => { e.preventDefault(); if (k === 'fire') { I.fire = false; } }, { passive: false });
  }
}

// ───────── HUD ─────────
const hud = {
  hpI: $('.bar.hp i'), arI: $('.bar.ar i'), stI: $('.bar.st i'), hpN: $('#hpN'), arN: $('#arN'),
  mag: $('#mag'), res: $('#res'), wname: $('#wname'), slots: $('#slots'), items: $('#items'), floor: $('#floor'), prompt: $('#prompt'),
  boss: $('#bossbar'), bossI: $('#bossbar i'), bossN: $('#bossbar span'), cross: $('#cross'), scope: $('#scope'), dmg: $('#dmg'),
};
const cache = {};
const setText = (k, el, v) => { if (cache[k] !== v) { cache[k] = v; el.textContent = v; } };
const setStyle = (k, el, prop, v) => { if (cache[k] !== v) { cache[k] = v; el.style[prop] = v; } };
function updateHud(dt) {
  const p = G.p, inv = G.inv, ars = G.arsenal, w = ars.w;
  setStyle('hp', hud.hpI, 'width', Math.max(0, p.hp / p.maxHp * 100).toFixed(1) + '%');
  setText('hpN', hud.hpN, String(Math.ceil(Math.max(0, p.hp))));
  setStyle('ar', hud.arI, 'width', p.armor.toFixed(0) + '%');
  setText('arN', hud.arN, String(Math.ceil(p.armor)));
  setStyle('st', hud.stI, 'width', (p.stamina * 100).toFixed(0) + '%');
  if (w) {
    setText('wn', hud.wname, w.name);
    if (w.melee) { setText('mag', hud.mag, '—'); setText('res', hud.res, ''); }
    else if (w.belt) { setText('mag', hud.mag, String(inv.ammo.belt)); setText('res', hud.res, ars.spinV < 1 && ars.spinV > 0 ? '회전 중' : '탄띠'); }
    else { setText('mag', hud.mag, String(inv.mags[w.id])); setText('res', hud.res, (ars.reloading ? '장전 중 ' : '') + '/ ' + inv.ammo[w.ammo]); }
    hud.mag.classList.toggle('low', !w.melee && (w.belt ? inv.ammo.belt < 60 : inv.mags[w.id] <= Math.ceil(w.mag / 4)));
  }
  const sl = WEAPONS.map(x => `${x.slot}${inv.owned[x.id] ? (x.id === ars.cur ? 'c' : 'o') : 'x'}`).join();
  if (cache.sl !== sl) { cache.sl = sl; hud.slots.innerHTML = WEAPONS.map(x => `<span class="${inv.owned[x.id] ? 'own' : ''} ${x.id === ars.cur ? 'cur' : ''}">${x.slot} ${inv.owned[x.id] ? x.name : '???'}</span>`).join(''); }
  const it = `${inv.medkits}|${inv.batteries}|${Math.ceil(G.battery)}|${G.flashOn}`;
  if (cache.it !== it) { cache.it = it; hud.items.innerHTML = `<span>✚ 구급 ${inv.medkits}</span><span>▮ 건전지 ${inv.batteries}</span><span class="${G.battery < 20 ? 'low' : ''}">손전등 ${G.flashOn ? Math.ceil(G.battery) + '%' : '꺼짐'}</span>`; }
  setText('fl', hud.floor, `지하 ${G.floor}층 · ${BIOME_NAME[G.info.biome]} · 처치 ${G.stats.kills}`);
  // 우두머리 체력
  const b = G.boss;
  const showBoss = !!(b && G.bossAwake);
  setStyle('bd', hud.boss, 'display', showBoss ? 'block' : 'none');
  if (showBoss) { setText('bn', hud.bossN, b.def.name); setStyle('bw', hud.bossI, 'width', Math.max(0, b.hp / b.maxHp * 100).toFixed(1) + '%'); }
  // 조준
  const scoped = ars.cur === 'sniper' && ars.ads > 0.9;
  setStyle('sc', hud.scope, 'display', scoped ? 'block' : 'none');
  hud.cross.classList.toggle('ads', ars.ads > 0.6 || !!w?.melee && false);
  // 피해 붉은 화면
  G.dmgFx = Math.max(0, (G.dmgFx || 0) - dt * 1.5);
  const lowHp = p.hp < 30 && !p.dead ? 0.35 + Math.sin(performance.now() / 300) * 0.1 : 0;
  setStyle('dm', hud.dmg, 'opacity', Math.min(1, G.dmgFx + lowHp).toFixed(2));
  canvas.classList.toggle('low', p.hp < 30);
}
let toastN = 0;
function toast(t) {
  const d = document.createElement('div'); d.textContent = t; $('#toasts').prepend(d);
  if (++toastN > 40) toastN = 0;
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
  flash(col, t) { hud.dmg.style.background = `radial-gradient(ellipse at center, transparent 30%, ${col} 100%)`; G.dmgFx = 0.6; setTimeout(() => { hud.dmg.style.background = ''; }, t * 1000 + 300); },
  note(n) { $('#note h3').textContent = n.title; $('#note p').textContent = n.text; setState('note'); },
  death(kind) { setTimeout(() => { fillStats('#deathStats'); $('#deathWhy').textContent = DEATH[kind] || '어둠 속에서 무언가가 당신을 끌고 갔다.'; bestText(); setState('dead'); }, 1800); },
  victory() { fillStats('#winStats'); setState('win'); },
  floorChanged() { cache.fl = null; },
};
const DEATH = { melee: '놈들의 손톱이 당신을 찢었다.', charge: '거대한 몸뚱이에 짓밟혔다.', slam: '내려찍는 일격에 뼈가 부서졌다.', acid: '산성 토사물이 살을 녹였다.', fire: '불길에 휩싸였다.', dark: '어둠 덩어리가 당신을 삼켰다.', lava: '용암에 발을 들였다.', spike: '바닥의 가시에 꿰뚫렸다.', blast: '폭발에 휘말렸다.' };
function fillStats(sel) {
  const s = G.stats, t = Math.floor(s.time);
  $(sel).innerHTML = [['도달한 층', `지하 ${G.floor}층`], ['처치', s.kills], ['헤드샷', s.heads], ['우두머리', s.bosses], ['시간', `${Math.floor(t / 60)}분 ${t % 60}초`], ['점수', Math.round(s.score)]].map(([a, b]) => `<div>${a} <b>${b}</b></div>`).join('');
}
const _onHit = G.onHit;
G.onHit = (r, q) => { if (r?.head) G.stats.heads++; _onHit(r, q); };

// ───────── 인벤토리 ─────────
function openInv() {
  const inv = G.inv, ars = G.arsenal;
  $('#invW').innerHTML = WEAPONS.map(w => {
    const own = inv.owned[w.id];
    const am = w.melee ? '탄약 필요 없음' : w.belt ? `탄띠 ${inv.ammo.belt}` : `${inv.mags[w.id]} / ${inv.ammo[w.ammo]} (${AMMO[w.ammo].name})`;
    return `<div class="card ${own ? '' : 'lock'} ${w.id === ars.cur ? 'cur' : ''}" data-w="${w.id}"><b>[${w.slot}] ${own ? w.name : '???'}</b>${own ? w.desc + '<br>' + am : '아직 찾지 못했다'}</div>`;
  }).join('');
  $('#invI').innerHTML = `<div class="card" data-i="med"><b>✚ 구급상자 ×${inv.medkits}</b>눌러서 사용 (체력 +50)</div>`
    + `<div class="card" data-i="bat"><b>▮ 건전지 ×${inv.batteries}</b>손전등 ${Math.ceil(G.battery)}% — 눌러서 교체</div>`
    + `<div class="card"><b>방탄조끼 ${Math.ceil(G.p.armor)}</b>받는 피해의 60%를 대신 막는다</div>`
    + Object.entries(AMMO).map(([k, a]) => `<div class="card"><b>${a.name}</b>${inv.ammo[k]} / ${a.max}</div>`).join('');
  $('#invN').innerHTML = inv.notes.length ? inv.notes.map((n, i) => `<div data-n="${i}">${n.title}</div>`).join('') : '<div>아직 없다</div>';
  for (const c of document.querySelectorAll('#invW .card')) c.onclick = () => { if (inv.owned[c.dataset.w]) { ars.select(c.dataset.w); setState('play'); } };
  for (const c of document.querySelectorAll('#invI .card[data-i]')) c.onclick = () => {
    if (c.dataset.i === 'med') useMedkit();
    else if (inv.batteries > 0 && G.battery < 95) { inv.batteries--; G.battery = 100; play('light'); }
    openInv();
  };
  for (const c of document.querySelectorAll('#invN div[data-n]')) c.onclick = () => G.ui.note(inv.notes[+c.dataset.n]);
  setState('inv');
}

// ───────── 지도 ─────────
const mapC = $('#map canvas'), mapX = mapC.getContext('2d');
function drawMap() {
  const L = G.L, s = Math.max(3, Math.min(8, Math.floor(Math.min(innerWidth * 0.9 / L.w, innerHeight * 0.82 / L.h))));
  mapC.width = L.w * s; mapC.height = L.h * s;
  mapX.fillStyle = '#050505'; mapX.fillRect(0, 0, mapC.width, mapC.height);
  for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {
    const i = y * L.w + x;
    if (!L.seen[i]) continue;
    const t = L.tiles[i];
    mapX.fillStyle = t === TILE.WALL ? '#5a554c' : t === TILE.WATER ? '#1e3442' : t === TILE.LAVA ? '#7a2a0a' : t === TILE.PIT ? '#000' : t === TILE.PILLAR ? '#3a3630' : L.vis[i] ? '#2e2b26' : '#1c1a17';
    mapX.fillRect(x * s, y * s, s, s);
  }
  if (G.exit && L.seen[Math.floor(G.exit.y / TS) * L.w + Math.floor(G.exit.x / TS)]) { mapX.fillStyle = '#3aff6a'; mapX.fillRect(G.exit.x / TS * s - s, G.exit.y / TS * s - s, s * 2, s * 2); }
  for (const pr of G.props) if (!pr.dead && !pr.used && pr.use && L.seen[Math.floor(pr.y / TS) * L.w + Math.floor(pr.x / TS)]) { mapX.fillStyle = pr.kind === 'aid' ? '#2ad860' : pr.kind === 'locker' ? '#ffb030' : '#d8c890'; mapX.fillRect(pr.x / TS * s - s / 2, pr.y / TS * s - s / 2, s, s); }
  const p = G.p, px = p.x / TS * s, py = p.y / TS * s;
  mapX.fillStyle = '#ff4030';
  mapX.beginPath(); mapX.moveTo(px + Math.cos(p.a) * s * 1.6, py + Math.sin(p.a) * s * 1.6); mapX.lineTo(px + Math.cos(p.a + 2.5) * s, py + Math.sin(p.a + 2.5) * s); mapX.lineTo(px + Math.cos(p.a - 2.5) * s, py + Math.sin(p.a - 2.5) * s); mapX.fill();
}

// ───────── 주 루프 ─────────
let last = performance.now(), mapT = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (state === 'play' && G.L) {
    update(dt);
    if (G.p.dead && state === 'play') { /* 죽음 화면은 game.js 가 띄운다 */ }
  }
  if (G.L && state !== 'title') {
    updateHud(dt);
    if ((bannerT -= dt) <= 0) $('#banner').classList.remove('on');
    if (showMap && (mapT -= dt) <= 0) { mapT = 0.25; drawMap(); }
  }
  renderer.clear();
  if (G.L) {
    renderer.render(scene, cam);
    renderer.clearDepth();
    if (state !== 'title' && !G.p.dead) renderer.render(G.arsenal.scene, G.arsenal.cam);
  }
}
requestAnimationFrame(frame);
// 디버그·테스트용
window.__G = G;
window.__T = { update, enterFloor, newRun, interact, setState: s => setState(s), getState: () => state };
