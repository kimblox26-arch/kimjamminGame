// 함께하기: 방 코드로 모이는 협동 멀티플레이 (PeerJS / WebRTC)
// 방장이 몬스터·발전기를 맡고, 손님은 자기 몸과 전리품을 맡는다 (전리품은 각자 따로)
import * as THREE from 'three';
import { Peer } from 'peerjs';
import { G, activateGen, doSkill, writeSave } from './game.js';
import { snapEnemies, applySnap, puppetDie, spawnProj, noise as enemyNoise, hitEnemy } from './enemies.js';
import { CLASS, avatarDef } from './classes.js';
import { buildHumanoid, pose } from './humanoid.js';
import { worldModel, WEAPON, castWall } from './weapons.js';
import { play } from './sound.js';
import { U } from './level.js';
import { tracer, burst, particles } from './fx.js';
import { toTex } from './textures.js';

const PREFIX = 'abysslantern-x1-', VERSION = 1, MAX = 4;
const CODE_CH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const M = 1 / U;
const N = {
  peer: null, host: false, client: false, code: '', status: '', conns: new Map(), hostConn: null,
  members: [], rid: null, av: new Map(), onChange: null, onStart: null, stT: 0, esT: 0, fullT: 0, noiseT: 0, noiseQ: null, lastShots: 0,
};
G.net = N;
G.mates = [];
export const net = N;

// ───────── 방 만들기 / 참가 / 나가기 ─────────
function peerOpts() {
  const s = (G.opt.mpServer || '').trim();
  if (!s) return { debug: 0 };
  try {
    const u = new URL(/^https?:\/\//.test(s) ? s : 'https://' + s);
    return { debug: 0, host: u.hostname, port: +u.port || (u.protocol === 'https:' ? 443 : 80), path: u.pathname || '/', secure: u.protocol === 'https:' };
  } catch { return { debug: 0 }; }
}
const myName = () => G.save.name || (G.save.name = '생존자' + Math.floor(100 + Math.random() * 900));
const meInfo = () => ({ id: G.myId, name: myName(), cls: G.save.cls, where: N.where || 'hideout' });
function setStatus(s) { N.status = s; N.onChange?.(); }

export function hostRoom() {
  leaveRoom(true);
  const code = Array.from({ length: 4 }, () => CODE_CH[Math.floor(Math.random() * CODE_CH.length)]).join('');
  setStatus('방을 여는 중…');
  const peer = N.peer = new Peer(PREFIX + code, peerOpts());
  peer.on('open', id => {
    G.myId = id; N.host = true; N.code = code;
    N.members = [meInfo()];
    setStatus(''); play('join');
  });
  peer.on('connection', conn => {
    conn.on('open', () => {
      if (N.conns.size >= MAX - 1) { conn.send({ t: 'deny', why: '방이 가득 찼다' }); setTimeout(() => conn.close(), 300); return; }
      N.conns.set(conn.peer, conn);
    });
    conn.on('data', m => onHostMsg(conn.peer, m));
    conn.on('close', () => dropMember(conn.peer));
    conn.on('error', () => dropMember(conn.peer));
  });
  peer.on('error', e => {
    if (e.type === 'unavailable-id') { hostRoom(); return; }
    setStatus(errText(e)); if (!N.host) leaveRoom(true);
  });
  peer.on('disconnected', () => { if (N.host) try { peer.reconnect(); } catch { /* 무시 */ } });
}
export function joinRoom(code) {
  code = (code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length !== 4) { setStatus('방 코드는 4글자다'); return; }
  leaveRoom(true);
  setStatus('방을 찾는 중…');
  const peer = N.peer = new Peer(peerOpts());
  const to = setTimeout(() => { if (!N.client) { setStatus('연결 시간이 초과됐다'); leaveRoom(true); } }, 15000);
  peer.on('open', id => {
    G.myId = id;
    const conn = peer.connect(PREFIX + code, { reliable: true, serialization: 'json' });
    conn.on('open', () => { clearTimeout(to); N.hostConn = conn; N.client = true; N.code = code; conn.send({ t: 'hello', v: VERSION, ...meInfo() }); setStatus(''); play('join'); });
    conn.on('data', m => onClientMsg(m));
    conn.on('close', () => hostLost());
    conn.on('error', () => hostLost());
  });
  peer.on('error', e => { clearTimeout(to); setStatus(errText(e)); leaveRoom(true); });
}
function errText(e) {
  return e.type === 'peer-unavailable' ? '그런 방이 없다' : e.type === 'network' || e.type === 'server-error' || e.type === 'socket-error' ? '연결 서버에 닿지 않는다 (인터넷 확인)' : e.type === 'browser-incompatible' ? '이 기기는 함께하기를 지원하지 않는다' : '연결 오류: ' + e.type;
}
export function leaveRoom(quiet) {
  if (N.peer) { try { N.peer.destroy(); } catch { /* 무시 */ } }
  N.peer = null; N.host = N.client = false; N.code = ''; N.conns.clear(); N.hostConn = null; N.members = []; N.rid = null;
  clearAvatars();
  G.myId = 'me';
  if (G.remoteEnemies) G.remoteEnemies = false;
  if (!quiet) setStatus('');
  N.onChange?.();
}
export const inRoom = () => N.host || N.client;
function hostLost() {
  if (!N.client) return;
  const wasRaid = G.remoteEnemies;
  leaveRoom(true);
  // 손님 쪽에서 방장이 사라지면 몬스터를 직접 움직인다
  if (wasRaid && G.inRaid) { for (const e of G.enemies) { e.puppet = false; e.sx = null; } G.ui.banner?.('방장과 연결이 끊겼다', '이제 혼자다', 3); }
  setStatus('방장과 연결이 끊겼다');
}
function dropMember(id) {
  if (!N.conns.has(id) && !N.members.some(m => m.id === id)) return;
  N.conns.delete(id);
  const m = N.members.find(q => q.id === id);
  N.members = N.members.filter(q => q.id !== id);
  removeAvatar(id);
  if (m && G.inRaid) G.ui.toast?.(`${m.name}의 연결이 끊겼다`);
  broadcast({ t: 'members', list: N.members });
  N.onChange?.();
}

// ───────── 보내기 ─────────
export function send(m) {
  if (N.client) { try { N.hostConn?.send(m); } catch { /* 무시 */ } }
  else if (N.host) onHostMsg(G.myId, m);
}
export function broadcast(m, except) {
  if (!N.host) return;
  for (const [id, c] of N.conns) if (id !== except && c.open) { try { c.send(m); } catch { /* 무시 */ } }
}
function sendTo(id, m) {
  if (id === G.myId) { onClientMsg(m); return; }
  if (N.host) { const c = N.conns.get(id); if (c?.open) c.send(m); }
  else send({ ...m, to: id });
}
// 내 위치(은신처/작전/결과)가 바뀌었다
export function setWhere(w) {
  N.where = w;
  if (N.client) send({ t: 'me', ...meInfo() });
  else if (N.host) { const me = N.members.find(m => m.id === G.myId); if (me) Object.assign(me, meInfo()); broadcast({ t: 'members', list: N.members }); N.onChange?.(); }
}
export function updateMe() { if (inRoom()) setWhere(N.where || 'hideout'); }

// ───────── 받기: 방장 ─────────
function onHostMsg(from, m) {
  if (m.to && m.to !== G.myId) { const c = N.conns.get(m.to); if (c?.open) c.send({ ...m, from }); return; }
  switch (m.t) {
    case 'hello': {
      if (m.v !== VERSION) { N.conns.get(from)?.send({ t: 'deny', why: '게임 버전이 다르다' }); return; }
      N.members = N.members.filter(q => q.id !== from);
      N.members.push({ id: from, name: String(m.name).slice(0, 12), cls: CLASS[m.cls] ? m.cls : 'survivor', where: m.where });
      broadcast({ t: 'members', list: N.members });
      play('join'); G.ui.toast?.(`${m.name}이(가) 들어왔다`);
      N.onChange?.();
      break;
    }
    case 'me': { const q = N.members.find(x => x.id === from); if (q) { q.name = String(m.name).slice(0, 12); q.cls = CLASS[m.cls] ? m.cls : q.cls; q.where = m.where; } broadcast({ t: 'members', list: N.members }); N.onChange?.(); break; }
    case 'st': if (from !== G.myId) { onState(from, m); broadcast({ ...m, id: from }, from); } break;
    case 'hit': { const e = G.eMap?.get(m.nid); if (e && m.rid === N.rid) hitEnemy(G, e, m.dmg, { head: m.head, dir: m.dir, knock: m.knock, k: m.k, src: from, fromNet: true }); break; }
    case 'noise': if (m.rid === N.rid && G.L) enemyNoise(G, m.x, m.y, m.m, true); break;
    case 'gen': if (m.rid === N.rid || from === G.myId) activateGen(true); break;
    case 'skill': if (m.rid === N.rid) doSkill(m.id, m.x, m.y, m.a, from); break;
    case 'revive': case 'heal': case 'hurt': onClientMsg(m); break;
  }
}
// ───────── 받기: 손님 (방장이 보낸 것) ─────────
function onClientMsg(m) {
  switch (m.t) {
    case 'deny': setStatus(m.why); leaveRoom(true); setStatus(m.why); break;
    case 'members': N.members = m.list; N.onChange?.(); break;
    case 'start': N.onStart?.(m); break;
    case 'st': onState(m.id, m); break;
    case 'es': if (G.remoteEnemies && m.rid === N.rid && G.L) applySnap(G, m.e, m.f); break;
    case 'die': if (G.remoteEnemies && m.rid === N.rid) puppetDie(G, m.nid, m.fd, m.k); break;
    case 'pj': if (G.remoteEnemies && m.rid === N.rid && G.L) spawnProj(G, m.k, m.p[0], m.p[1], m.p[2], m.p[3], m.p[4], m.p[5], m.d); break;
    case 'gen': if (G.remoteEnemies && m.rid === N.rid) activateGen(true); break;
    case 'hurt': if (G.inRaid && m.rid === N.rid) { G.hurt(m.d, m.sx, m.sy, m.k); if (m.kx || m.ky) G.knock(m.kx, m.ky); } break;
    case 'revive': if (m.rid === N.rid) G.revived?.(); break;
    case 'heal': if (m.rid === N.rid) G.healBy?.(m.n); break;
  }
}

// ───────── 출격 (방장) ─────────
export function teamStart(zi) {
  const ids = N.members.filter(m => m.id !== G.myId && m.where === 'hideout').map(m => m.id);
  const seed = Math.floor(Math.random() * 2 ** 31), rid = Math.random().toString(36).slice(2, 8);
  const team = ids.length + 1;
  ids.forEach((id, i) => sendTo(id, { t: 'start', zi, seed, rid, team, idx: i + 1 }));
  return { zi, seed, rid, team, idx: 0 };
}
export function beginRaid(o) {
  N.rid = o.rid; clearAvatars();
  N.where = 'raid'; N.lastShots = G.shots || 0;
  if (N.client) send({ t: 'me', ...meInfo() }); else setWhere('raid');
}
export function matesBusy() { return N.host && [...N.av.values()].some(a => !a.out && !a.dead && a.rid === N.rid && Date.now() - a.last < 5000); }

// ───────── 동료 아바타 ─────────
const tagTex = (name, col) => {
  const c = document.createElement('canvas'); c.width = 128; c.height = 20; const x = c.getContext('2d');
  x.font = '12px Galmuri, sans-serif'; x.textAlign = 'center'; x.fillStyle = '#000a'; x.fillRect(64 - x.measureText(name).width / 2 - 4, 2, x.measureText(name).width + 8, 16);
  x.fillStyle = col; x.fillText(name, 64, 14);
  return toTex(c, false);
};
function onState(id, m) {
  if (id === G.myId) return;
  let a = N.av.get(id);
  const mem = N.members.find(q => q.id === id);
  if (!a || a.cls !== m.c) {
    if (a) removeAvatar(id);
    const C = CLASS[m.c] || CLASS.survivor;
    const h = buildHumanoid(avatarDef(C), G.opt.shadows); h.root.rotation.order = 'YXZ';
    const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: tagTex(mem?.name || '동료', C.col), depthTest: false, transparent: true, fog: false }));
    tag.scale.set(1.6, 0.25, 1); tag.position.y = 2.35; tag.renderOrder = 998; h.root.add(tag);
    a = { id, remote: true, r: 6, cls: m.c, h, tag, x: m.x, y: m.y, a: m.a, vx: 0, vy: 0, walk: 0, t: 0, gun: null, gunId: null, sh: m.sh, swingT: 0, last: Date.now(), name: mem?.name || '동료' };
    N.av.set(id, a);
    G.scene?.add(h.root);
  }
  a.last = Date.now(); a.rid = m.rid;
  a.tx = m.x; a.ty = m.y; a.ta = m.a; a.pitch = m.pi; a.hp = m.hp; a.maxHp = m.mh; a.down = !!m.dn; a.dead = !!m.dd; a.out = !!m.o; a.invis = m.iv ? 1 : 0; a.light = !!m.l; a.sp = m.sp;
  a.name = mem?.name || a.name;
  if (a.gunId !== m.w) {
    if (a.gun) a.h.armR.remove(a.gun);
    a.gun = null; a.gunId = m.w;
    if (m.w && G.arsenal.models[m.w]) { a.gun = worldModel(G.arsenal.models, m.w); a.gun.scale.setScalar(1.7); a.gun.position.set(0, -0.62, 0.08); a.gun.rotation.set(-Math.PI / 2, 0, 0); a.h.armR.add(a.gun); }
  }
  if (m.sh !== a.sh) { const n = Math.min(3, (m.sh - a.sh + 1e6) % 1e6); a.sh = m.sh; if (a.rid === N.rid && G.inRaid !== undefined) remoteShot(a, n); }
  refreshMates();
}
function remoteShot(a, n) {
  const w = WEAPON[a.gunId];
  if (!w || !G.L || !G.p) return;
  const d = Math.hypot(a.x - G.p.x, a.y - G.p.y) * U;
  if (w.melee) { a.swingT = 0.3; play('swing', { dist: d }); return; }
  play(w.snd, { dist: d, gap: 30 });
  const ca = Math.cos(a.a), sa = Math.sin(a.a), cp = Math.cos(a.pitch || 0), sp = Math.sin(a.pitch || 0);
  const o = new THREE.Vector3(a.x * U + ca * 0.6, 1.35, a.y * U + sa * 0.6);
  burst(o.x, o.y, o.z, 0.5, 0.06);
  for (let i = 0; i < Math.min(n, 2); i++) {
    const dir = new THREE.Vector3(ca * cp, sp, sa * cp).add(new THREE.Vector3((Math.random() - 0.5) * 0.03, (Math.random() - 0.5) * 0.03, (Math.random() - 0.5) * 0.03)).normalize();
    const hit = castWall(G.L, o.x, o.y, o.z, dir.x, dir.y, dir.z, 60);
    tracer(o.clone(), o.clone().addScaledVector(dir, Math.min(60, hit?.t ?? 60)));
  }
}
function refreshMates() { G.mates = [...N.av.values()].filter(a => a.rid === N.rid && N.rid); }
function removeAvatar(id) { const a = N.av.get(id); if (a) { a.h.root.parent?.remove(a.h.root); N.av.delete(id); } refreshMates(); }
function clearAvatars() { for (const id of [...N.av.keys()]) removeAvatar(id); G.mates = []; }

export function matesAlive() { return G.mates.filter(a => !a.dead && !a.out && !a.down && Date.now() - a.last < 6000).length; }
export function matesInRaid() { return G.mates.filter(a => !a.dead && !a.out && Date.now() - a.last < 6000).length; }

// ───────── 게임 쪽에서 부르는 것 ─────────
Object.assign(N, {
  send, broadcast,
  matesAlive, matesInRaid,
  hurtMate(id, d, sx, sy, k, kx, ky) { sendTo(id, { t: 'hurt', rid: N.rid, d, sx: Math.round(sx), sy: Math.round(sy), k, kx, ky }); },
  hit(nid, dmg, o) { send({ t: 'hit', rid: N.rid, nid, dmg, head: !!o.head, dir: o.dir, knock: o.knock, k: o.k }); },
  noise(x, y, m) { if (!N.noiseQ || m > N.noiseQ.m) N.noiseQ = { x: Math.round(x), y: Math.round(y), m }; },
  proj(k, sx, sy, sz, vx, vy, vz, d) { if (G.mates.length) broadcast({ t: 'pj', rid: N.rid, k, p: [sx, sy, sz, vx, vy, vz].map(v => Math.round(v * 100) / 100), d }); },
  enemyDied(e) { if (N.host && G.mates.length) broadcast({ t: 'die', rid: N.rid, nid: e.nid, fd: e.fallDir, k: e.killer }); },
  left(why) { N.where = 'result'; sendState(true); },
  revive(id) { sendTo(id, { t: 'revive', rid: N.rid }); },
  healMate(id, n) { sendTo(id, { t: 'heal', rid: N.rid, n }); },
  sendState: f => sendState(f),
});
const origSend = N.send;
N.send = m => origSend({ rid: N.rid, ...m });

function sendState(force) {
  if (!inRoom() || !G.p || !N.rid) return;
  const p = G.p;
  const m = { t: 'st', rid: N.rid, c: G.save.cls, x: Math.round(p.x), y: Math.round(p.y), a: Math.round(p.a * 100) / 100, pi: Math.round(p.pitch * 100) / 100, w: G.arsenal.cur, hp: Math.round(p.hp), mh: p.maxHp, dn: p.down ? 1 : 0, dd: p.dead ? 1 : 0, o: p.out || !G.inRaid && !p.dead ? 1 : 0, iv: p.invis > 0 ? 1 : 0, l: G.flashOn ? 1 : 0, sh: (G.shots || 0) % 1e6, sp: p.sprinting ? 1 : 0 };
  if (N.client) send(m); else { broadcast({ ...m, id: G.myId }); }
}

// 매 프레임 (main 이 부른다)
export function netUpdate(dt) {
  if (!inRoom()) return;
  const live = N.rid && G.L && G.p;
  if (live && (G.inRaid || G.p.dead || G.p.out) && (N.stT -= dt) <= 0) { N.stT = 1 / 12; sendState(); }
  // 손님: 총소리 등을 방장에게 (묶어서)
  if (N.client && N.noiseQ && (N.noiseT -= dt) <= 0) { N.noiseT = 0.2; send({ t: 'noise', rid: N.rid, ...N.noiseQ }); N.noiseQ = null; }
  // 방장: 몬스터 상태
  if (N.host && live && G.mates.length && (N.esT -= dt) <= 0) {
    N.esT = 0.1;
    const full = (N.fullT -= 0.1) <= 0; if (full) N.fullT = 2;
    for (const a of G.mates) {
      if (a.out || a.dead) continue;
      const c = N.conns.get(a.id); if (!c?.open) continue;
      try { c.send({ t: 'es', rid: N.rid, f: full ? 1 : 0, e: snapEnemies(G, full, [a]) }); } catch { /* 무시 */ }
    }
  }
  // 아바타 움직임
  for (const a of N.av.values()) {
    if (a.rid !== N.rid || !N.rid || a.out || a.invis && !a.down) { a.h.root.visible = false; continue; }
    a.h.root.visible = true;
    const k = Math.min(1, dt * 12), ox = a.x, oy = a.y;
    if (a.tx != null) { a.x += (a.tx - a.x) * k; a.y += (a.ty - a.y) * k; if (Math.abs(a.tx - a.x) > 3 * M) { a.x = a.tx; a.y = a.ty; } }
    let da = (a.ta ?? a.a) - a.a; da = Math.atan2(Math.sin(da), Math.cos(da)); a.a += da * k;
    a.vx = (a.x - ox) / Math.max(dt, 1e-3); a.vy = (a.y - oy) / Math.max(dt, 1e-3);
    const sp = Math.hypot(a.vx, a.vy) * U;
    a.walk += dt * (a.sp ? 11 : 8) * Math.min(1.4, sp / 3); a.t += dt;
    a.swingT = Math.max(0, a.swingT - dt);
    const h = a.h;
    h.root.position.set(a.x * U, 0, a.y * U);
    h.root.rotation.y = Math.PI / 2 - a.a;
    pose(h, { mode: a.down ? 'crawl' : 'run', walk: a.walk, move: a.down || a.dead ? 0 : Math.min(1, sp / 2.5), atk: -1, t: a.t, dead: a.dead ? 1 : 0, fallDir: 1 });
    if (!a.down && !a.dead) {
      h.torso.rotation.x = 0.05;
      h.armR.rotation.x = a.swingT > 0 ? -2.6 + (0.3 - a.swingT) * 9 : -1.45 - (a.pitch || 0) * 0.8; h.armR.rotation.z = 0;
      if (a.gunId && !WEAPON[a.gunId]?.melee) { h.armL.rotation.x = -1.3 - (a.pitch || 0) * 0.8; h.armL.rotation.z = -0.5; }
    }
    a.tag.material.opacity = a.down ? 0.6 + Math.sin(a.t * 8) * 0.4 : 1;
  }
}
