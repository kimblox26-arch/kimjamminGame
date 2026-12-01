/* 파도 시뮬레이터 - main.js : 화면 전환, 입력, 카메라, 게임 모드, 안내 메시지 */
(function () {
'use strict';
const WS = window.WS;
const { S, G, DX, clamp } = WS;
const $ = id => document.getElementById(id);
const V = WS.view;
const cv = $('view'), menuBg = $('menuBg'), mini = $('mini');
WS.Draw.init(cv);
const UI = WS.ui = { marker: null, ghost: null };
const game = { state: 'menu', mode: null, paused: false, speed: 1, tool: 'view', follow: false, launched: false, alarmAuto: 0,
  dryT: 0, floods: 0, bestDry: 0, noteSeen: {}, hudT: 0, miniT: 0, tArr: 0 };

/* ---------- 안내 메시지 (과학 설명) ---------- */
const NOTES = {
  wallHit: '파도가 벽에 부딪히면 운동에너지가 위치에너지로 바뀌어 물이 위로 솟구쳤다가 떨어집니다.',
  scour: '세굴: 떨어지는 물과 되돌아가는 흐름이 벽 아래 모래를 파내고 있습니다. 기초가 드러나면 위험합니다.',
  wallScour: '벽 기초 아래 모래가 파여 받침을 잃은 벽이 기울어 무너집니다!',
  wallPush: '수압과 파도 충격력이 벽의 무게(저항 모멘트)를 넘어 벽이 넘어갑니다!',
  bagFail: '모래주머니가 물살에 밀리거나 아래 모래가 파여 떨어져 나갑니다.',
  tetra: '테트라포드는 틈새로 물을 흩어 파도 에너지를 줄이고 바닥이 파이는 것을 막습니다.',
  roadAlarm: '도로가 침수되었습니다! 경보가 울리고 사람들이 높은 곳으로 대피합니다.',
  alarm: '경보 발령! 소리는 초속 343 m로 퍼지고, 소리를 들은 사람부터 높은 곳으로 대피합니다.',
  slip: '젖은 노면은 마찰력이 줄어 달리던 사람이 미끄러져 넘어집니다.',
  carSlip: '물 위에서는 타이어 마찰이 줄어 제동 거리가 길어집니다.',
  carCrashWet: '젖은 도로에서 제때 멈추지 못한 차가 앞차를 추돌했습니다.',
  carCrash: '추돌 사고가 났습니다.',
  carStall: '수심 30 cm: 흡기구로 물이 들어가 자동차 시동이 꺼졌습니다.',
  carFloat: '수심 약 60 cm면 자동차도 부력으로 떠올라 물살에 떠내려갑니다.',
  swept: '수심 × 유속이 약 0.6 m²/s를 넘으면 어른도 버티지 못하고 휩쓸립니다.',
  drown: '물에 휩쓸려 오래 잠기면 숨을 쉬지 못해 익사합니다.',
  window: '창문이 깨졌습니다: 수압 p = ρgh (수심 1 m마다 약 9.8 kPa) + 흐름의 동압 ½ρu²',
  collapse: '건물 붕괴: 흐르는 물의 항력 F = ½ρC·u²·A 가 구조물의 강도를 넘었습니다.',
  houseGone: '가벼운 목조 건물이 물살에 밀려 부서져 떠내려갑니다.',
  fire: '주유소가 부서져 흘러나온 기름에 불이 붙었습니다. 기름은 물보다 가벼워 물 위에서 탑니다.',
  pier: '부두 상판이 파도에 들려 부서졌습니다.',
  boat: '계류줄이 끊어진 배가 떠내려갑니다.',
  drawback: '바닷물이 빠져나갑니다! 쓰나미의 골(낮은 부분)이 먼저 도착하면 해안선이 뒤로 물러납니다.',
  tsSpeed: '쓰나미 속도 c = √(g·h): 수심 16 m에서 약 45 km/h. 얕아질수록 느려지고 대신 높아집니다.',
  backwash: '되돌아가는 물(역류)이 잔해와 사람을 바다로 끌고 갑니다.',
  second: '제2파가 다가옵니다. 쓰나미는 한 번이 아니라 여러 번 밀려옵니다.',
  beachRetreat: '밀려온 물을 피해 사람들이 자리를 옮깁니다.',
  surf: '서퍼가 파도의 비탈면을 타고 내려갑니다. 파도의 속도가 곧 서퍼의 속도입니다.',
  rescued: '떠내려가던 사람이 건물 옥상으로 올라가 살아났습니다.',
  safe: '사람들이 대피소에 도착하기 시작했습니다.',
  roadWet: '도로에 물이 들어왔습니다.',
  swimOut: '파도가 높아져 수영하던 사람들이 물 밖으로 나옵니다.'
};
const ALERT = { roadAlarm: 1, alarm: 1, wallScour: 1, wallPush: 1, drown: 1, collapse: 1, fire: 1, drawback: 1, second: 1 };
function toast(msg, alert) {
  const box = $('toast');
  const d = document.createElement('div');
  d.textContent = msg; if (alert) d.className = 'alert';
  box.appendChild(d);
  while (box.children.length > (innerHeight < 450 ? 2 : 3)) box.removeChild(box.firstChild);
  setTimeout(() => d.remove(), 6500);
}
WS.hooks.note = (k) => {
  if (game.noteSeen[k] || !NOTES[k] || game.state !== 'game') return;
  game.noteSeen[k] = 1;
  toast(NOTES[k], ALERT[k]);
};

/* ---------- 화면 전환 ---------- */
function show(id, on) { $(id).classList.toggle('hidden', !on); }
function toMenu() {
  game.state = 'menu';
  $('menu').style.display = 'flex'; show('hud', false);
  WS.stopAlarm && WS.alarm.on && WS.stopAlarm();
}
function startGame(mode) {
  WS.Audio.init(); WS.Audio.play('click');
  $('loading').classList.add('show');
  setTimeout(() => {
    game.mode = mode; game.noteSeen = {}; game.launched = false; game.alarmAuto = 0; game.dryT = 0; game.floods = 0; game.bestDry = 0;
    game.follow = false; game.paused = false; game.speed = 1; game.front = 0;
    setupWorld(mode);
    $('menu').style.display = 'none'; show('hud', true); $('loading').classList.remove('show');
    show('tsCtrl', mode === 'tsunami'); show('dfCtrl', mode === 'defense');
    $('sWave').value = S.H; $('vWave').textContent = S.H.toFixed(1) + ' m';
    $('sTs').value = game.tsH || 10; $('vTs').textContent = $('sTs').value + ' m';
    $('bLaunch').disabled = false; $('bLaunch').textContent = '쓰나미 발생';
    updButtons(); setTool(mode === 'defense' ? 'bag' : 'view');
    game.state = 'game';
    toast(mode === 'defense' ? '파도 막기: 파도 높이를 올리면 물이 도로(회색 포장)까지 넘어옵니다. 해변에 구조물을 쌓아 막아보세요.' : '쓰나미: 높이를 정하고 [쓰나미 발생]을 누르세요. 바다 끝에서 생긴 쓰나미가 해안에 닿기까지 시간이 걸립니다.');
  }, 30);
}
function setupWorld(mode) {
  WS.reset({ H: mode === 'defense' ? 2.5 : 1.0 });
  WS.resetCity();
  WS.waterOnly(42);                       // 파도가 해안에 닿도록 미리 계산
  if (mode === 'tsunami') { WS.build('concrete', 503); WS.build('concrete', 503); }
  WS.resetPeople(mode);
  S.hmax.fill(0); S.umax.fill(0); S.coastMax = 0; S.maxU = 0; S.inund = 0;
  const { W } = WS.Draw.size();
  const Hs = WS.Draw.size().H;
  if (mode === 'defense') { V.z = clamp(W / 110, 5, 16); V.x = 468; V.y = 1 + 0.16 * Hs / V.z; }
  else { V.z = clamp(W / 330, 2, 8); V.x = 545; V.y = 12; }
  let t = 0; for (let i = 0; i < WS.N && (i + 0.5) * DX < 425; i++) t += DX / Math.sqrt(G * Math.max(0.3, S.h[i]));
  game.tArr = t;
  clampCam();
}

/* ---------- 버튼 ---------- */
$('btnDefense').onclick = () => startGame('defense');
$('btnTsunami').onclick = () => startGame('tsunami');
$('bHome').onclick = () => { WS.Audio.play('click'); toMenu(); };
$('bPause').onclick = () => { game.paused = !game.paused; updButtons(); };
$('bSpeed').onclick = () => { game.speed = game.speed === 1 ? 2 : game.speed === 2 ? 0.25 : 1; updButtons(); };
$('bSound').onclick = () => { WS.Audio.init(); WS.Audio.mute(!WS.Audio.isMuted()); updButtons(); };
$('bReset').onclick = () => startGame(game.mode);
$('bHelp').onclick = () => show('help', $('help').classList.contains('hidden'));
$('bHelpClose').onclick = () => show('help', false);
$('sWave').oninput = e => { S.H = +e.target.value; $('vWave').textContent = S.H.toFixed(1) + ' m'; };
$('sTs').oninput = e => { game.tsH = +e.target.value; $('vTs').textContent = e.target.value + ' m'; };
$('bLaunch').onclick = () => {
  if (game.launched && WS.tsunamiPhase() < 230) return;
  WS.launchTsunami(+$('sTs').value);
  game.launched = true; game.alarmAuto = S.t + 3;
  $('bLaunch').disabled = true; $('bLaunch').textContent = '진행 중';
  WS.Audio.play('click');
  WS.hooks.note('tsSpeed');
};
const alarmBtn = () => { if (WS.alarm.on) WS.stopAlarm(); else WS.startAlarm('manual'); updButtons(); };
$('bAlarm').onclick = alarmBtn; $('bAlarm2').onclick = alarmBtn;
$('bFollow').onclick = () => { game.follow = !game.follow; updButtons(); };
function updButtons() {
  $('bPause').classList.toggle('paused', game.paused);
  $('bSpeed').textContent = game.speed === 0.25 ? '¼x' : game.speed + 'x';
  $('bSound').classList.toggle('muted', WS.Audio.isMuted());
  for (const id of ['bAlarm', 'bAlarm2']) { $(id).classList.toggle('on', WS.alarm.on); $(id).textContent = WS.alarm.on ? '경보 끄기' : '경보'; }
  $('bFollow').classList.toggle('on', game.follow);
}
function setTool(t) {
  game.tool = t;
  for (const b of document.querySelectorAll('.tool')) b.classList.toggle('on', b.dataset.tool === t);
  UI.ghost = null;
}
for (const b of document.querySelectorAll('.tool')) b.onclick = () => { setTool(b.dataset.tool); WS.Audio.play('click'); };

/* ---------- 카메라·입력 ---------- */
function clampCam() {
  const { W, H } = WS.Draw.size();
  const zmin = Math.max(W / WS.L, 0.4);
  V.z = clamp(V.z, zmin, 45);
  const hw = W / 2 / V.z;
  V.x = hw * 2 >= WS.L ? WS.L / 2 : clamp(V.x, hw, WS.L - hw);
  V.y = clamp(V.y, -14 + H / 2 / V.z * 0.4, 60);
}
function zoomAt(px, py, k) {
  const a = WS.toWorld(px, py);
  V.z *= k; clampCam();
  const b = WS.toWorld(px, py);
  V.x += a.x - b.x; V.y += a.y - b.y; clampCam();
}
const ptrs = new Map();
let pinch = null, dragged = false;
cv.addEventListener('pointerdown', e => {
  WS.Audio.init();
  cv.setPointerCapture(e.pointerId);
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now() });
  if (ptrs.size === 1) dragged = false;
  if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 }; dragged = true; }
});
cv.addEventListener('pointermove', e => {
  const p = ptrs.get(e.pointerId);
  if (!p) {
    if (e.pointerType === 'mouse' && WS.WT[game.tool] && game.state === 'game') { const w = WS.toWorld(e.clientX, e.clientY); UI.ghost = { tool: game.tool, x: w.x }; }
    return;
  }
  const dx = e.clientX - p.x, dy = e.clientY - p.y;
  p.x = e.clientX; p.y = e.clientY;
  if (ptrs.size === 1) {
    if (Math.hypot(p.x - p.x0, p.y - p.y0) > 8) dragged = true;
    if (dragged) { V.x -= dx / V.z; V.y += dy / V.z; game.follow = false; updButtons(); clampCam(); }
  } else if (ptrs.size === 2 && pinch) {
    const [a, b] = [...ptrs.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    V.x -= (mx - pinch.mx) / V.z; V.y += (my - pinch.my) / V.z;
    zoomAt(mx, my, d / Math.max(10, pinch.d));
    pinch = { d, mx, my };
  }
});
const endPtr = e => {
  const p = ptrs.get(e.pointerId);
  if (!p) return;
  ptrs.delete(e.pointerId);
  if (ptrs.size < 2) pinch = null;
  if (!dragged && ptrs.size === 0 && performance.now() - p.t < 600) tap(e.clientX, e.clientY);
};
cv.addEventListener('pointerup', endPtr);
cv.addEventListener('pointercancel', e => { ptrs.delete(e.pointerId); pinch = null; });
cv.addEventListener('wheel', e => { e.preventDefault(); zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * 0.0015)); }, { passive: false });
window.addEventListener('keydown', e => {
  if (game.state !== 'game') return;
  const k = e.key, st = 60 / V.z;
  if (k === 'ArrowLeft' || k === 'a') V.x -= st; else if (k === 'ArrowRight' || k === 'd') V.x += st;
  else if (k === 'ArrowUp' || k === 'w') V.y += st; else if (k === 'ArrowDown' || k === 's') V.y -= st;
  else if (k === '+' || k === '=') zoomAt(innerWidth / 2, innerHeight / 2, 1.2); else if (k === '-') zoomAt(innerWidth / 2, innerHeight / 2, 1 / 1.2);
  else if (k === ' ') { game.paused = !game.paused; updButtons(); }
  clampCam();
});
const miniGo = e => { const r = mini.getBoundingClientRect(); V.x = (e.clientX - r.left) / r.width * WS.L; game.follow = false; updButtons(); clampCam(); };
mini.addEventListener('pointerdown', e => { mini.setPointerCapture(e.pointerId); miniGo(e); });
mini.addEventListener('pointermove', e => { if (e.buttons) miniGo(e); });
window.addEventListener('resize', () => { WS.Draw.resize(); clampCam(); sizeMenu(); });
function tap(px, py) {
  if (game.state !== 'game') return;
  const w = WS.toWorld(px, py);
  const t = game.tool;
  if (t === 'view') { observe(w.x, px, py); return; }
  let msg = null;
  if (t === 'sand') msg = (w.x < 330 || w.x > 600) ? '여기에는 사용할 수 없습니다' : WS.addSand(w.x, 0.5);
  else if (t === 'remove') msg = WS.remove(w.x);
  else msg = WS.build(t, w.x);
  if (msg) toast(msg);
}
function observe(x, px, py) {
  UI.marker = { x, t: performance.now() };
  const i = WS.cell(x), h = S.h[i], u = h > 0.01 ? S.hu[i] / h : 0, g = WS.ground(i);
  const el = $('info');
  let s = '<b>위치 ' + (x - WS.X.shore).toFixed(0) + ' m</b> (해안선 기준)<br>지면 높이 ' + g.toFixed(2) + ' m';
  if (h > 0.01) {
    s += '<br>수심 h = ' + h.toFixed(2) + ' m<br>유속 u = ' + Math.abs(u).toFixed(2) + ' m/s ' + (u > 0.05 ? '(육지 쪽)' : u < -0.05 ? '(바다 쪽)' : '') +
      '<br>파속 √(gh) = ' + Math.sqrt(G * h).toFixed(1) + ' m/s<br>프루드 수 = ' + (Math.abs(u) / Math.sqrt(G * h)).toFixed(2) +
      '<br>바닥 수압 ρgh = ' + (9.81 * h).toFixed(1) + ' kPa<br>동압 ½ρu² = ' + (0.5 * u * u).toFixed(2) + ' kPa<br>수심×유속 = ' + (h * Math.abs(u)).toFixed(2) + ' m²/s';
  } else s += '<br>물 없음';
  if (S.sand[i] > 0.01) s += '<br>모래층 두께 ' + S.sand[i].toFixed(2) + ' m';
  el.innerHTML = s; el.classList.remove('hidden');
  const r = el.getBoundingClientRect();
  el.style.left = clamp(px + 12, 4, innerWidth - r.width - 4) + 'px';
  el.style.top = clamp(py - r.height - 12, 52, innerHeight - r.height - 4) + 'px';
  clearTimeout(observe.tm); observe.tm = setTimeout(() => el.classList.add('hidden'), 6000);
}

/* ---------- 모드 진행 ---------- */
function modeLogic(dt) {
  const A = WS.alarm;
  if (game.mode === 'defense') {
    if (S.roadVol > 0.4) {
      if (game.dryT > 3) { game.floods++; WS.hooks.note('roadWet'); }
      game.dryT = 0;
      if (!A.on) { WS.startAlarm('road'); updButtons(); }
    } else {
      game.dryT += dt;
      game.front = Math.max(S.front, (game.front || 0) - dt * 0.4);
      game.bestDry = Math.max(game.bestDry, game.dryT);
      if (A.on && A.reason !== 'manual' && game.dryT > 25 && S.roadVol < 0.05) { WS.stopAlarm(); updButtons(); }
    }
  } else {
    const ph = WS.tsunamiPhase();
    if (ph >= 0) {
      if (!A.on && game.alarmAuto && S.t > game.alarmAuto) { game.alarmAuto = 0; WS.startAlarm('ts'); updButtons(); }
      if (ph > 10 && ph < 80 && S.h[WS.cell(418)] < 0.02) WS.hooks.note('drawback');
      if (ph > 135 && ph < 150) WS.hooks.note('second');
      if (ph > 70) { let q = 0; for (let i = WS.IROAD; i < WS.IROAD + 400; i++) q += S.hu[i]; if (q < -300) WS.hooks.note('backwash'); }
      if (ph > 240) { $('bLaunch').disabled = false; $('bLaunch').textContent = '다시 발생'; }
    }
  }
  if (A.on !== game.lastAlarm) { game.lastAlarm = A.on; updButtons(); }
}
const fmt = s => (s >= 60 ? Math.floor(s / 60) + '분 ' : '') + Math.floor(s % 60) + '초';
function hud() {
  const st = WS.stat;
  let s = '';
  if (game.mode === 'defense') {
    const wet = S.roadVol > 0.4;
    s += '<div class="t">파도 막기</div>';
    s += '도로: ' + (wet ? '<span class="warn">침수 (최대 ' + (S.roadMax * 100).toFixed(0) + ' cm)</span>' : '<span class="ok">안전</span>') + '<br>';
    s += '무침수 시간: ' + fmt(game.dryT) + '<br>최고 기록: ' + fmt(game.bestDry) + '<br>침수 횟수: ' + game.floods + '<br>';
    const up = WS.walls.filter(w => w.st === 'up').length, down = WS.walls.filter(w => w.st !== 'up').length;
    s += '구조물: ' + up + '개' + (down ? ' <span class="warn">(무너짐 ' + down + ')</span>' : '') + '<br>';
    s += wet ? '' : '물 도달: 도로 ' + Math.max(0, WS.X.road - game.front).toFixed(1) + ' m 앞';
  } else {
    const ph = WS.tsunamiPhase();
    s += '<div class="t">쓰나미</div>';
    if (ph < 0) s += '대기 중<br>';
    else if (S.inund < 5 && ph < 120) s += '<span class="warn">해안 도달까지 약 ' + Math.max(0, Math.round(game.tArr + 14 - ph)) + '초</span><br>';
    else s += '<span class="warn">침수 진행 ' + fmt(ph) + '</span><br>';
    s += '최고 수위: ' + S.coastMax.toFixed(1) + ' m · 최대 유속: ' + S.maxU.toFixed(1) + ' m/s<br>';
    s += '침수 거리: ' + S.inund.toFixed(0) + ' m<br>';
    s += '대피 완료: ' + st.safe + '명 · <span class="warn">사망: ' + st.dead + '명</span><br>';
    s += '휩쓸림: ' + st.swept + ' · 건물 붕괴: ' + st.col + '<br>깨진 창문: ' + st.win + ' · 떠내려간 차: ' + st.cars;
  }
  $('stats').innerHTML = s;
}

/* ---------- 루프 ---------- */
function sizeMenu() { const r = menuBg.getBoundingClientRect(); menuBg.width = r.width; menuBg.height = r.height; }
sizeMenu();
let last = performance.now(), slowT = 0;
function loop(now) {
  requestAnimationFrame(loop);
  let dt = (now - last) / 1000; last = now;
  if (dt > 0.1) dt = 0.1;
  if (game.state === 'menu') { WS.drawMenuBg(menuBg, now / 1000); return; }
  if (!game.paused) {
    const n = game.speed > 1 ? 2 : 1, sdt = Math.min(dt, 1 / 30) * game.speed / n;
    for (let k = 0; k < n; k++) { WS.simFrame(sdt); WS.cityFrame(sdt); WS.peopleFrame(sdt); modeLogic(sdt); }
  }
  if (game.follow) {
    const { W } = WS.Draw.size();
    let tx = Math.max(S.wetEnd, 440) - W / V.z * 0.3;
    V.x += (tx - V.x) * Math.min(1, dt * 2); clampCam();
  }
  const t0 = performance.now();
  WS.Draw.frame();
  const ft = performance.now() - t0;
  slowT = ft > 28 ? slowT + dt : Math.max(0, slowT - dt);
  if (slowT > 3 && !WS.lowGfx) { WS.lowGfx = true; WS.Draw.resize(); }
  // 소리: 화면 안 파도 세기, 육지 위 흐름
  const { W } = WS.Draw.size();
  const i0 = WS.cell(V.x - W / 2 / V.z), i1 = WS.cell(V.x + W / 2 / V.z);
  let surf = 0, flood = 0;
  for (let i = i0; i <= i1; i += 4) { surf += S.foam[i]; if (i > WS.IROAD && S.h[i] > 0.2) flood += S.h[i] * Math.abs(S.hu[i] / S.h[i]); }
  WS.Audio.update(surf / 40, flood / 400);
  game.hudT -= dt; if (game.hudT <= 0) { game.hudT = 0.25; hud(); }
  game.miniT -= dt; if (game.miniT <= 0) { game.miniT = 0.2; WS.drawMinimap(mini); }
}
requestAnimationFrame(loop);
document.addEventListener('visibilitychange', () => WS.Audio.suspend(document.hidden));
window.onAndroidBack = () => {
  if (!$('help').classList.contains('hidden')) { show('help', false); return; }
  if (game.state === 'game') toMenu();
  else if (window.AndroidApp) window.AndroidApp.exit();
};
})();
