/* 파도 시뮬레이터 - people.js
   사람: 각자 하던 일(일광욕·수영·서핑·낚시·산책·쇼핑...)을 하다가 경보음(음속 343 m/s로 퍼짐)을 듣고
         가까운 높은 건물(수직 대피)이나 언덕 대피소로 도망. 젖은 노면에서 미끄러지고,
         수심×유속이 기준(성인 약 0.6 m²/s)을 넘으면 휩쓸리며, 오래 잠기면 익사.
   자동차: 앞차 따라가기, 젖은 노면에서 제동력 감소(미끄러짐·추돌), 수심 30 cm 시동 꺼짐, 60 cm 부력으로 떠내려감 */
(function (root) {
'use strict';
const WS = root.WS;
const { G, DX, S, clamp, cell } = WS;
const rand = WS.rand;
const SKIN = ['#f3cfae', '#e6b48f', '#cf9670', '#a8714d', '#7a4f33', '#f6dcc2'];
const HAIR = ['#2b1d14', '#4a3020', '#151515', '#7a5230', '#b8893f', '#5a3a2a'];
const SHIRT = ['#e53935', '#1e88e5', '#43a047', '#fdd835', '#8e24aa', '#fb8c00', '#00acc1', '#f5f5f5', '#3949ab', '#d81b60', '#6d4c41', '#26a69a'];
const PANTS = ['#1a237e', '#263238', '#4e342e', '#37474f', '#5d4037', '#212121', '#78909c', '#283593'];
const CARC = ['#d32f2f', '#1565c0', '#f5f5f5', '#212121', '#9e9e9e', '#2e7d32', '#f9a825', '#6a1b9a', '#455a64', '#bf360c'];
WS.people = []; WS.cars = []; WS.refs = [];
WS.alarm = { on: false, t0: 0, rings: [], dryT: 0 };
const pick = (R, a) => a[(R() * a.length) | 0];

function mk(R, o) {
  const age = o.age != null ? o.age : (R() < 0.12 ? 2 : 1);
  const p = Object.assign({
    x: o.x, y: 0, vx: 0, dir: R() < 0.5 ? -1 : 1, age,
    ht: age === 0 ? 1.1 + R() * 0.3 : age === 2 ? 1.55 + R() * 0.1 : 1.58 + R() * 0.3,
    skin: pick(R, SKIN), hair: age === 2 ? '#d5d5d5' : pick(R, HAIR), shirt: pick(R, SHIRT), pants: pick(R, PANTS), long: R() < 0.45,
    act: 'walk', st: 'norm', x0: o.x - 15, x1: o.x + 15, hx: o.x, tx: o.x, mv: null,
    spd: age === 0 ? 2.4 + R() * 0.6 : age === 2 ? 1.3 + R() * 0.4 : 3.2 + R() * 1.3, ws: age === 2 ? 0.8 : 1.1 + R() * 0.4,
    ph: R() * 10, t: R() * 4, breath: 1, under: 0, alarmAt: Infinity, ref: null, bld: null, fl: 0,
    pier: 0, hid: 0, dead: 0, ride: 0, wipe: 0, towel: pick(R, SHIRT), moving: 0, pose: 'stand'
  }, o);
  if (p.act === 'swim' || p.act === 'surf') p.shirt = p.act === 'surf' ? '#111' : p.shirt;
  WS.people.push(p);
  return p;
}
WS.resetPeople = function (mode) {
  const R = WS.rng(mode === 'tsunami' ? 99 : 7);
  WS.people.length = 0; WS.cars.length = 0;
  const A = WS.alarm; A.on = false; A.rings.length = 0; A.dryT = 0; A.t0 = 0;
  WS.refs = WS.buildings.filter(B => B.refuge && B.type !== 'shelter').map(B => ({ B, x: B.x + B.w / 2, cap: B.capP, n: 0 }));
  WS.refs.push({ B: null, hill: 1, x: 1884, cap: 1e9, n: 0 });
  // 해변
  for (const x of [473, 479, 483, 490, 499, 503]) mk(R, { x, act: 'lie', age: 1 });
  for (const x of [476.6, 481.4, 486.4, 497.6]) mk(R, { x, act: 'sit' });
  for (let k = 0; k < 4; k++) mk(R, { x: 465 + R() * 40, act: 'walk', x0: 458, x1: 508 });
  mk(R, { x: 469, act: 'dig', age: 0 }); mk(R, { x: 471.2, act: 'dig', age: 0, dir: -1 });
  mk(R, { x: 481.5, act: 'play', age: 1, x0: 480, x1: 483 }); mk(R, { x: 486.5, act: 'play', age: 1, x0: 485, x1: 488 });
  mk(R, { x: 468, act: 'guard', age: 1, shirt: '#e53935', pants: '#e53935' });
  mk(R, { x: 495.5, act: 'vend', age: 1, shirt: '#f5f5f5' });
  mk(R, { x: 450, act: 'jog', x0: 440, x1: 508, age: 1 });
  for (const x of [411, 414, 417, 420, 422.5]) mk(R, { x, act: 'swim', age: R() < 0.3 ? 0 : 1 });
  for (const x of [372, 386, 397]) mk(R, { x, act: 'surf', age: 1 });
  // 부두
  for (const x of [352, 366, 381, 404, 421]) mk(R, { x, act: 'fish', pier: 1, age: R() < 0.3 ? 2 : 1, dir: -1 });
  mk(R, { x: 400, act: 'walk', pier: 1, x0: 340, x1: 444 }); mk(R, { x: 430, act: 'walk', pier: 1, x0: 340, x1: 444 });
  // 도시
  for (let k = 0; k < 38; k++) { const c = 510 + R() * 1130, r = 20 + R() * 60; mk(R, { x: c, act: 'walk', x0: Math.max(508, c - r), x1: Math.min(1645, c + r) }); }
  for (let k = 0; k < 5; k++) { const c = 560 + R() * 1000; mk(R, { x: c, act: 'jog', x0: Math.max(508, c - 160), x1: Math.min(1645, c + 160), age: 1 }); }
  for (const x of [604, 605.6, 607.2, 608.6]) mk(R, { x, act: 'wait' });
  for (const x of [544.8, 546.6]) mk(R, { x, act: 'sit', dir: 1 });
  const shops = WS.buildings.filter(B => ['store', 'cafe', 'mall'].includes(B.type));
  for (let k = 0; k < 7; k++) { const B = pick(R, shops); mk(R, { x: B.x + B.w / 2, act: 'shop', x0: B.x - 30, x1: B.x + B.w + 30, sb: B }); }
  mk(R, { x: 826.5, act: 'sit' }); mk(R, { x: 846.5, act: 'sit', age: 2 });
  for (let k = 0; k < 6; k++) mk(R, { x: 830 + R() * 28, act: 'play', age: 0, x0: 828, x1: 860 });
  mk(R, { x: 681, act: 'work', age: 1, shirt: '#f57c00' });
  for (let k = 0; k < 8; k++) mk(R, { x: 730 + R() * 28, act: 'play', age: 0, x0: 728, x1: 760 });
  mk(R, { x: 790, act: 'stand', shirt: '#f5f5f5' }); mk(R, { x: 793, act: 'stand', age: 2 });
  mk(R, { x: 1760, act: 'walk', x0: 1700, x1: 1990 }); mk(R, { x: 1930, act: 'walk', x0: 1880, x1: 1990 });
  // 건물 안
  for (const B of WS.buildings) {
    if (['tower', 'busstop', 'gas', 'life', 'snack', 'shelter'].includes(B.type)) continue;
    const n = B.type === 'house' ? 1 + (R() < 0.6 ? 1 : 0) : Math.min(12, 2 + Math.round(B.fl * 1.2));
    for (let k = 0; k < n; k++) mk(R, { x: B.x + 1 + R() * (B.w - 2), act: 'inside', st: 'inside', hid: 1, bld: B, fl: (R() * B.fl) | 0 });
  }
  for (const p of WS.people) p.y = groundY(p);
  // 차
  const car = (o) => { const c = Object.assign({ x: 0, y: 0, v: 0, dir: 1, kind: 'car', len: 4.3, hgt: 1.45, col: pick(R, CARC), st: 'drive', tv: 9 + R() * 4,
    a: 0, va: 0, vy: 0, dens: 0.55, hid: 0, stopT: 0, blink: 0, sub: 0 }, o); c.y = WS.bed(c.x); WS.cars.push(c); return c; };
  for (let k = 0; k < 12; k++) { const d = R() < 0.5 ? 1 : -1; car({ x: 530 + k * 92 + R() * 40, dir: d }); }
  car({ x: 760, dir: 1, kind: 'bus', len: 11, hgt: 3.0, col: '#1e88e5', tv: 9 });
  car({ x: 1300, dir: -1, kind: 'truck', len: 7.5, hgt: 2.8, col: '#eceff1', tv: 8 });
  for (const x of [643.5, 649, 654.5, 660, 665.5]) car({ x, st: 'park', dir: R() < 0.5 ? 1 : -1 });
  car({ x: 913, st: 'park', kind: 'fire', len: 8, hgt: 3.0, col: '#c62828' });
  car({ x: 789, st: 'park', kind: 'amb', len: 5.4, hgt: 2.3, col: '#fafafa' });
  car({ x: 1053, st: 'park', kind: 'police', len: 4.6, hgt: 1.5, col: '#fafafa' });
  for (const x of [598, 723, 1093, 1300]) car({ x, st: 'park', dir: R() < 0.5 ? 1 : -1 });
};

function groundY(p) {
  if (p.pier) { const d = WS.pierDeckAt(p.x); if (d != null) return d; }
  if (p.act === 'guard' && p.st === 'norm') return WS.bed(468) + 2.6;
  return WS.bed(p.x);
}

/* ---------- 경보 ---------- */
WS.startAlarm = function (why) {
  const A = WS.alarm;
  if (A.on) return;
  A.on = true; A.t0 = S.t; A.dryT = 0; A.reason = why;
  const sir = WS.siren();
  for (const p of WS.people) {
    if (p.dead) continue;
    let dm = 1e9;
    for (const s of sir) dm = Math.min(dm, Math.abs(s.x - p.x));
    if (dm > 1e8) dm = 700;
    let react = 0.8 + rand() * 3.2;
    if (p.st === 'inside') react += 2 + rand() * 5;
    if (p.age === 2) react += 2 + rand() * 3;
    if (rand() < 0.08) react += 8 + rand() * 10;
    p.alarmAt = S.t + dm / 343 + react;
  }
  for (const c of WS.cars) if (c.st === 'drive') c.alarmAt = S.t + 3 + rand() * 6;
  WS.snd('sirenOn'); WS.note(why === 'road' ? 'roadAlarm' : 'alarm');
};
WS.stopAlarm = function () {
  const A = WS.alarm;
  if (!A.on) return;
  A.on = false; WS.snd('sirenOff');
  for (const p of WS.people) {
    p.alarmAt = Infinity;
    if (['flee', 'roof', 'safe', 'climb'].includes(p.st) && !p.dead) {
      if (p.ref) p.ref.n = Math.max(0, p.ref.n - 1);
      p.ref = null;
      if (p.st === 'roof' || p.st === 'climb') { p.st = 'down'; p.hid = 1; p.t = 2 + rand() * 4; } else p.st = 'ret';
    }
  }
  for (const c of WS.cars) if (c.st === 'flee' || c.st === 'safe') { c.st = 'drive'; c.tv = 9 + rand() * 4; }
};
function chooseRef(p) {
  let best = null, bt = Infinity;
  for (const r of WS.refs) {
    if (r.B && r.B.st !== 'ok') continue;
    if (r.n >= r.cap) continue;
    const d = r.x - p.x;
    let tt = Math.abs(d) / p.spd + (r.B ? (r.B.type === 'tower' ? 8 : r.B.fl * 2.2) : 25);
    if (d < 0) tt *= 1.7;
    tt *= 0.8 + rand() * 0.4;
    if (tt < bt) { bt = tt; best = r; }
  }
  if (best) best.n++;
  p.ref = best;
}
function startFlee(p) {
  p.alarmAt = Infinity;
  if (p.st === 'inside') {
    const B = p.bld;
    if (B.refuge && B.st === 'ok') { p.st = 'climb'; p.t = (B.fl - p.fl) * 2.2 + 2 + rand() * 3; p.ref = WS.refs.find(r => r.B === B) || null; if (p.ref) p.ref.n++; return; }
    p.x = B.x + B.w / 2 + (rand() - 0.5) * 2; p.hid = 0; p.y = WS.bed(p.x);
  }
  if (p.act === 'swim' || p.act === 'surf') { p.st = 'swimout'; return; }
  if (p.st === 'norm' || p.st === 'inside' || p.st === 'ret') { p.st = 'flee'; chooseRef(p); }
}

/* ---------- 사람 업데이트 ---------- */
function water(p) {
  const i = cell(p.x), hw = S.h[i];
  if (hw < 0.015) return null;
  const sf = S.b[i] + hw;
  return { d: sf - p.y, u: S.hu[i] / hw, sf, hw, i };
}
function die(p) {
  if (p.dead) return;
  p.dead = 1; p.st = 'dead'; p.hid = 0; WS.stat.dead++;
  if (p.ref) { p.ref.n = Math.max(0, p.ref.n - 1); p.ref = null; }
  WS.note('drown', p.x);
}
function sweep(p) {
  if (p.dead) return;
  if (p.ref) { p.ref.n = Math.max(0, p.ref.n - 1); p.ref = null; }
  p.st = 'swept'; p.hid = 0; p.pier = 0; p.under = 0; p.vx = WS.vel(p.x) * 0.5; p.calm = 0;
  if (!p.wasSwept && p.act !== 'swim' && p.act !== 'surf') { p.wasSwept = 1; WS.stat.swept++; WS.note('swept', p.x); }
}
function walkTo(p, tx, sp, dt) {
  const d = tx - p.x;
  if (Math.abs(d) < 0.15) { p.moving = 0; return true; }
  p.dir = d > 0 ? 1 : -1;
  const st = Math.min(Math.abs(d), sp * dt);
  let nx = p.x + p.dir * st;
  if (p.pier && WS.pierDeckAt(nx) == null && nx < WS.pier.x1) nx = p.x;
  p.x = nx; p.moving = sp; p.ph += sp * dt * 2.2;
  return Math.abs(tx - p.x) < 0.15;
}
function landHazard(p, dt) {
  const w = water(p);
  if (!w || w.d < 0.015) return false;
  const au = Math.abs(w.u), lim = p.age === 0 ? 0.3 : p.age === 2 ? 0.4 : 0.6;
  if (w.d * au > lim || w.d > p.ht * 0.72) {
    if (au > 0.6 || w.d > p.ht * 0.85) { sweep(p); return true; }
  }
  if (p.st !== 'fall') {
    p.x += w.u * dt * Math.min(1, w.d / 0.5) * 0.6;
    if (p.moving > 1 && rand() < dt * (0.12 + 0.45 * Math.min(1, au)) * (p.moving > 2 ? 1.4 : 0.7)) {
      p.prev = p.st; p.st = 'fall'; p.t = 1.2 + rand() * 1.8;
      WS.snd('slip', p.x, 0.5); WS.note('slip', p.x);
    }
  }
  return false;
}
function updatePerson(p, dt) {
  if (p.st === 'dead') {
    const w = water(p);
    if (w && w.hw > 0.08) { p.x += (w.u - 0) * dt * 0.9; p.y += (w.sf - 0.15 - p.y) * Math.min(1, 4 * dt); }
    else { const g = WS.bed(p.x); p.y += (g - p.y) * Math.min(1, 6 * dt); }
    p.x = clamp(p.x, 1, WS.L - 1);
    return;
  }
  if (p.st === 'inside') {
    const B = p.bld;
    if (B.st !== 'ok') { p.x = B.x + rand() * B.w; p.y = WS.surf(p.x); sweep(p); return; }
    const fy = B.base + p.fl * B.fh;
    if (B.inW > fy + 1.3) {
      if (p.fl < B.fl - 1) { p.t -= dt; if (p.t < -3) { p.fl++; p.t = 0; } }
      else { p.breath -= dt / 20; if (p.breath <= 0) { p.x = B.x + rand() * B.w; die(p); p.y = B.inW; } }
    }
    if (S.t >= p.alarmAt) startFlee(p);
    return;
  }
  if (p.st === 'climb' || p.st === 'down') {
    const B = p.ref && p.ref.B || p.bld;
    p.t -= dt;
    if (B && B.st !== 'ok') { p.x = B.x + rand() * B.w; p.y = WS.surf(p.x); sweep(p); return; }
    if (p.t <= 0) {
      if (p.st === 'climb' && B) { p.st = 'roof'; p.hid = 0; p.x = B.x + 0.8 + rand() * (B.w - 1.6); p.y = B.top; p.dir = -1; }
      else { p.st = 'ret'; p.hid = 0; if (B) { p.x = B.x + B.w / 2; } p.y = WS.bed(p.x); }
    }
    return;
  }
  if (p.st === 'roof') {
    const B = p.ref && p.ref.B || p.bld;
    if (!B || B.st !== 'ok') { p.y = WS.surf(p.x); sweep(p); return; }
    p.y = B.top; p.ph += dt * 6;
    const w = water(p); if (w && w.sf > B.top + 1.0) sweep(p);
    return;
  }
  if (p.st === 'swept') {
    const i = cell(p.x), hw = S.h[i];
    if (hw < 0.06) { p.st = 'fall'; p.t = 2 + rand() * 2; p.prev = WS.alarm.on ? 'flee' : 'ret'; p.y = WS.bed(p.x); return; }
    const u = S.hu[i] / hw, sf = S.b[i] + hw;
    p.vx += (u - p.vx) * Math.min(1, 1.6 * dt) + (rand() - 0.5) * 0.4 * dt;
    const turb = clamp((Math.abs(u) - 0.8) / 3.5, 0, 1) + Math.min(0.5, S.foam[i] * 0.4);
    if (p.under) { if (rand() < dt * (1.3 - turb)) p.under = 0; }
    else if (rand() < dt * turb * 0.9) p.under = 1;
    p.breath += p.under ? -dt / (8 + 10 * (1 - Math.min(1, turb))) : dt / 5;
    if (p.breath > 1) p.breath = 1;
    if (p.breath <= 0) { die(p); return; }
    let nx = p.x + p.vx * dt;
    const j = cell(nx);
    if (S.b[j] > sf - 0.3 && j !== i) { nx = p.x; p.vx *= -0.2; }
    const B = WS.blockingBuilding(nx, p.y);
    if (B) {
      nx = p.x; p.vx *= -0.1;
      if (B.refuge && B.top - sf < 3.5 && B.top - sf > -0.5 && rand() < dt * 0.8) { p.st = 'roof'; p.ref = WS.refs.find(r => r.B === B) || null; p.x = B.x + 1 + rand() * (B.w - 2); p.y = B.top; WS.note('rescued', p.x); return; }
    }
    p.x = clamp(nx, 1, WS.L - 1);
    p.y += (sf - (p.under ? p.ht * 0.95 : p.ht * 0.42) - p.y) * Math.min(1, 5 * dt);
    p.ph += dt * 5;
    const d = sf - WS.bed(p.x);
    if (d < p.ht * 0.45 && Math.abs(u) < 1.0 && !p.under) { p.st = WS.alarm.on ? 'flee' : 'ret'; p.under = 0; if (p.st === 'flee') chooseRef(p); }
    else if (Math.abs(u) < 0.7 && !p.under) { p.calm += dt; if (p.calm > 2.5) { p.st = (p.act === 'swim' || p.act === 'surf') && !WS.alarm.on ? 'norm' : 'swimout'; } }
    else p.calm = 0;
    return;
  }
  if (p.st === 'swimout' || (p.st === 'norm' && (p.act === 'swim' || p.act === 'surf'))) { updateSwimmer(p, dt); return; }
  // 땅 위
  const gy = groundY(p);
  if (p.pier && WS.pierDeckAt(p.x) == null) { p.pier = 0; p.y = WS.surf(p.x); sweep(p); return; }
  p.y += (gy - p.y) * Math.min(1, 14 * dt);
  if (Math.abs(gy - p.y) > 2.5) p.y = gy;
  p.moving = 0;
  if (p.st === 'fall') { p.t -= dt; if (landHazard(p, dt)) return; if (p.t <= 0) { p.st = p.prev || 'norm'; if (p.st === 'flee' && !p.ref) chooseRef(p); } return; }
  if (S.t >= p.alarmAt && (p.st === 'norm' || p.st === 'ret')) startFlee(p);
  if (p.st === 'flee') {
    const r = p.ref;
    if (!r || (r.B && r.B.st !== 'ok')) chooseRef(p);
    const ref = p.ref;
    if (ref) {
      let tx = ref.B ? clamp(p.x, ref.B.x + 1, ref.B.x + ref.B.w - 1) : ref.x + (p.ph % 7);
      const wet = water(p);
      const sp = p.spd * (wet && wet.d > 0.02 ? 0.6 : 1);
      if (walkTo(p, tx, sp, dt)) {
        if (ref.B) { p.st = 'climb'; p.hid = 1; p.t = (ref.B.type === 'tower' ? 6 : ref.B.fl * 2.2) + rand() * 2; }
        else { p.st = 'safe'; WS.note('safe', p.x); }
      }
    }
    landHazard(p, dt);
    return;
  }
  if (p.st === 'ret') {
    if (walkTo(p, p.hx, p.ws, dt)) { p.st = 'norm'; if (p.act === 'inside') { p.st = 'inside'; p.hid = 1; } }
    landHazard(p, dt);
    return;
  }
  if (p.st === 'safe') { p.ph += dt; landHazard(p, dt); return; }
  // 평상시 활동
  const w = water(p);
  if (w && w.d > 0.03 && !WS.alarm.on && ['lie', 'sit', 'dig', 'play', 'walk', 'jog', 'vend', 'wait'].includes(p.act) && p.x < WS.X.road + 30) {
    if (p.mv == null) { p.mv = Math.min(p.x + 5 + rand() * 6, WS.X.road + 20); WS.note('beachRetreat', p.x); }
  }
  if (p.mv != null) {
    if (walkTo(p, p.mv, p.ws * 1.6, dt)) { const s = p.mv - p.hx; p.hx += s; p.x0 += s; p.x1 += s; p.mv = null; }
    landHazard(p, dt);
    return;
  }
  switch (p.act) {
    case 'walk': case 'jog': {
      const sp = p.act === 'jog' ? 2.6 : p.ws;
      if (p.t > 0) { p.t -= dt; break; }
      if (walkTo(p, p.tx, sp, dt)) { p.tx = p.x0 + rand() * (p.x1 - p.x0); p.t = p.act === 'jog' ? 0 : rand() * 4; }
      break;
    }
    case 'play': {
      p.ph += dt * 6;
      if (p.t > 0) { p.t -= dt; break; }
      if (walkTo(p, p.tx, p.age === 0 ? 2.5 : 1.5, dt)) { p.tx = p.x0 + rand() * (p.x1 - p.x0); p.t = rand() * 1.5; }
      break;
    }
    case 'shop': {
      if (p.hid) { p.t -= dt; if (p.t <= 0) { p.hid = 0; p.tx = p.x0 + rand() * (p.x1 - p.x0); } break; }
      if (walkTo(p, p.tx, p.ws, dt)) {
        if (rand() < 0.5 && p.sb && p.sb.st === 'ok') { p.hid = 1; p.t = 4 + rand() * 8; p.x = p.sb.x + p.sb.w / 2; p.tx = p.x; }
        else p.tx = p.x0 + rand() * (p.x1 - p.x0);
      }
      break;
    }
    default: p.ph += dt;
  }
  landHazard(p, dt);
}
function updateSwimmer(p, dt) {
  const i = cell(p.x), hw = S.h[i], sf = S.b[i] + hw, g = S.b[i];
  const u = hw > 0.02 ? S.hu[i] / hw : 0;
  p.ph += dt * 3;
  if (S.t >= p.alarmAt && p.st === 'norm') { p.alarmAt = Infinity; p.st = 'swimout'; }
  if (p.act === 'swim' && p.st === 'norm' && S.H > 3.2) { p.st = 'swimout'; WS.note('swimOut', p.x); }
  if (hw < p.ht * 0.5) {                                   // 발이 닿음 → 걸어 나감
    p.y += (g - p.y) * Math.min(1, 6 * dt);
    if (p.st === 'swimout') {
      if (WS.alarm.on) { p.st = 'flee'; p.act = 'walk'; chooseRef(p); }
      else { p.st = 'norm'; p.act = 'walk'; p.x0 = 462; p.x1 = 508; p.hx = 485; p.tx = 470 + rand() * 30; }
    }
    else walkTo(p, p.hx, 0.6, dt);
    return;
  }
  const turb = Math.abs(u) > 1.6 ? (Math.abs(u) - 1.6) : 0;
  if (turb > 0.6 && rand() < dt * turb * 0.6 && p.act !== 'surf') { sweep(p); return; }
  if (p.act === 'surf' && p.st === 'norm') {
    if (p.wipe > 0) { p.wipe -= dt; p.x += u * dt * 0.8; }
    else if (p.ride > 0) {
      p.ride -= dt; p.x += (Math.sqrt(G * hw) * 0.85 + u * 0.3) * dt; p.dir = 1;
      if (hw < 1.1 || p.ride <= 0) { p.ride = 0; p.wipe = 1.5; for (let k = 0; k < 6; k++) WS.fx(0, p.x, sf, (rand() - 0.3) * 3, 1 + rand() * 2, 0.7, 0.08); }
    } else {
      p.dir = -1;
      if (u > 0.8 && hw > 1.5 && rand() < dt * 1.5) { p.ride = 3 + rand() * 4; WS.note('surf', p.x); }
      else { const d = p.hx - p.x; p.x += clamp(d, -0.7, 0.7) * dt + u * dt * 0.3; }
    }
    p.y = sf - 0.1;
    return;
  }
  if (p.st === 'swimout') { p.x += (1.0 + u * 0.7) * dt; p.dir = 1; p.moving = 1; }
  else { p.x += (u * 0.35 + (p.hx - p.x) * 0.15) * dt; }
  p.y += (sf - p.ht * 0.82 - p.y) * Math.min(1, 6 * dt);
}

/* ---------- 자동차 ---------- */
const ROAD0 = 516, ROAD1 = 1640;
function updateCars(dt) {
  const cars = WS.cars;
  for (const c of cars) {
    if (c.hid > 0) {
      c.hid -= dt;
      if (c.hid <= 0) { if (WS.alarm.on) { c.hid = 5; continue; } c.dir = -c.dir; c.x = c.dir > 0 ? ROAD0 : ROAD1; c.v = 4; c.y = WS.bed(c.x); }
      continue;
    }
    const i = cell(c.x), hw = S.h[i], sf = S.b[i] + hw;
    const d = hw > 0.02 ? sf - c.y : 0, u = hw > 0.02 ? S.hu[i] / hw : 0;
    if (c.st === 'float' || c.st === 'wreck') { floatCar(c, dt, hw, sf, u); continue; }
    if (d > (c.kind === 'bus' || c.kind === 'truck' || c.kind === 'fire' ? 1.1 : 0.55)) {
      c.st = 'float'; c.dens = 0.5; c.vx = c.v * c.dir; WS.stat.cars++; WS.note('carFloat', c.x); WS.snd('splash', c.x, 0.5);
      if (c.kind !== 'bus') ejectDriver(c);
      continue;
    }
    if (d > 0.3 && (c.st === 'drive' || c.st === 'flee')) { c.st = 'stall'; WS.note('carStall', c.x); ejectDriver(c); }
    if (WS.alarm.on && c.st === 'drive' && S.t >= (c.alarmAt || 0)) { c.st = 'flee'; if (c.dir < 0) { c.dir = 1; c.v = 0; } c.tv = 13; }
    if (c.st === 'park' || c.st === 'safe') { c.y = WS.bed(c.x); continue; }
    if (c.st === 'stall' || c.st === 'crash') { c.v = Math.max(0, c.v - 4 * dt); c.x += c.v * c.dir * dt; c.y = WS.bed(c.x); c.blink += dt; continue; }
    // 운전: 앞차 따라가기
    let gap = 1e9, ahead = null;
    for (const o of cars) {
      if (o === c || o.hid > 0 || o.st === 'float' && o.y > WS.bed(o.x) + 1) continue;
      if (o.dir !== c.dir && (o.st === 'drive' || o.st === 'flee')) continue;
      const g = (o.x - c.x) * c.dir - (c.len + o.len) / 2;
      if (g > -1.5 && g < gap) { gap = g; ahead = o; }
    }
    const wet = d > 0.02;
    const grip = wet ? 0.3 : 1;
    let want = c.tv * (wet ? 0.7 : 1);
    if (c.kind === 'bus' && !WS.alarm.on) {
      if (c.stopT > 0) { c.stopT -= dt; want = 0; }
      else if (Math.abs(c.x - 606) < 1.2 && c.v < 9 && c.lastStop !== Math.floor(S.t / 30)) { c.stopT = 6; c.lastStop = Math.floor(S.t / 30); }
      else if (Math.abs(c.x - 606) < 25 && (606 - c.x) * c.dir > 0) want = Math.min(want, 2 + Math.abs(c.x - 606) * 0.4);
    }
    if (c.st === 'flee' && c.x > 1650) want = 8;
    want = Math.min(want, Math.max(0, (gap - 2) * 1.1));
    const acc = clamp((want - c.v) * 2.2, -8 * grip, 2.6);
    c.v = Math.max(0, c.v + acc * dt);
    if (wet && c.v > 3 && rand() < dt * 4) WS.fx(5, c.x - c.dir * c.len * 0.3, c.y + 0.2, -c.dir * (1 + rand() * 2), 1 + rand() * 1.5, 0.6, 0.08);
    if (wet && acc < -2.5) WS.note('carSlip', c.x);
    if (ahead && gap < 0.05 && c.v > 1.5) {
      c.st = 'crash'; c.blink = 0; if (ahead.st === 'drive' || ahead.st === 'flee') ahead.st = 'crash';
      WS.snd('crash', c.x, 0.5); WS.note(wet ? 'carCrashWet' : 'carCrash', c.x);
      c.v *= 0.3;
    }
    c.x += c.v * c.dir * dt;
    c.y = WS.bed(c.x) + (c.x > 1650 ? 0 : 0);
    if (c.st === 'flee') {
      if (c.x > 1990 - (c.slot || 0)) { c.st = 'safe'; c.v = 0; }
      if (!c.slot) { c.slot = 4 + (WS.cars.filter(o => o.slot).length) * 6.5; }
    } else if (c.x > ROAD1 && c.dir > 0 || c.x < ROAD0 && c.dir < 0) { c.hid = 3 + rand() * 6; }
  }
}
function ejectDriver(c) {
  if (c.noDriver) return;
  c.noDriver = 1;
  const p = mk(WS.rand, { x: c.x, act: 'walk', st: WS.alarm.on ? 'flee' : 'ret', hx: Math.min(1640, c.x + 40) });
  p.y = WS.bed(c.x);
  if (p.st === 'flee') chooseRef(p);
}
function floatCar(c, dt, hw, sf, u) {
  const hh = c.hgt * 0.5, bot = c.y - hh * 0.2;
  const sub = hw > 0.02 ? clamp((sf - bot) / c.hgt, 0, 1) : 0;
  c.sub = sub;
  if (sub > 0.3) c.dens = Math.min(1.35, c.dens + 0.01 * dt);
  c.vy += (-G + G * sub / c.dens) * dt;
  c.vy *= 1 - Math.min(1, 3 * sub * dt);
  c.vx += (u - c.vx) * Math.min(1, sub * 1.6 * dt);
  const g0 = WS.bed(c.x);
  if (c.y <= g0 + 0.01 && sub < 0.4) c.vx *= 1 - Math.min(1, 5 * dt);
  let nx = c.x + c.vx * dt;
  if (WS.bed(nx) > bot + 0.6) { c.vx *= -0.2; nx = c.x; }
  const B = Math.abs(c.vx) > 0.4 ? WS.blockingBuilding(nx + Math.sign(c.vx) * c.len / 2, bot) : null;
  if (B) {
    const imp = 1200 * Math.abs(c.vx);
    if (imp > 2500) { B.dmg += imp / B.cap * 0.05; WS.snd('thud', nx, Math.min(1, imp / 15000)); if (B.cols) { const f = clamp(Math.floor((c.y - B.base) / B.fh), 0, B.fl - 1), k = f * B.cols + ((rand() * B.cols) | 0); if (B.win[k] < 2) { B.win[k] = 2; WS.stat.win++; WS.snd('glass', nx, 0.6); } } }
    c.vx *= -0.15; nx = c.x;
  }
  c.x = clamp(nx, 3, WS.L - 3);
  c.y += c.vy * dt;
  const gn = WS.bed(c.x);
  if (c.y < gn) { c.y = gn; if (c.vy < 0) c.vy = 0; }
  c.va += (rand() - 0.5) * Math.abs(u) * sub * dt * 1.5 - c.a * sub * 0.8 * dt;
  c.va *= 1 - Math.min(1, 1.2 * dt);
  if (sub < 0.1 && c.y <= gn + 0.05) { c.a *= 1 - Math.min(1, 2 * dt); c.va *= 0.5; if (c.st === 'float' && hw < 0.05) c.st = 'wreck'; }
  c.a += c.va * dt;
}

WS.peopleFrame = function (dt) {
  for (const p of WS.people) updatePerson(p, dt);
  updateCars(dt);
  const A = WS.alarm;
  if (A.on) {
    if (!A.lastRing || S.t - A.lastRing > 1.6) { A.lastRing = S.t; for (const s of WS.siren()) A.rings.push({ x: s.x, y: s.base + 11, t: S.t }); }
  }
  for (let k = A.rings.length - 1; k >= 0; k--) if (S.t - A.rings[k].t > 2.2) A.rings.splice(k, 1);
  let safe = 0, inside = 0;
  for (const p of WS.people) { if (p.st === 'safe' || p.st === 'roof') safe++; if (p.st === 'inside' || p.st === 'climb') inside++; }
  WS.stat.safe = safe; WS.stat.inside = inside; WS.stat.total = WS.people.length;
};
})(typeof window !== 'undefined' ? window : globalThis);
