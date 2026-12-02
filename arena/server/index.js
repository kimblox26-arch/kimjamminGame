// 배틀 아레나 서버: 정적 파일 + WebSocket + 서버 권위 시뮬레이션
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { acceptUpgrade } from './ws.js';

const PUB = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const PORT = process.env.PORT || 3000;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' };

// ---- 게임 상수 ----
const W = 1600, H = 1000, R = 18, SPEED = 230, HP = 100;
const BULLET_SPEED = 750, BULLET_LIFE = 0.9, DMG = 20, FIRE_CD = 0.18;
const DASH_TIME = 0.15, DASH_MUL = 3.2, DASH_CD = 1.5, RESPAWN = 3, SHIELD = 1.5;
const MAX_PLAYERS = 8, TICK = 1 / 30;
const WALLS = [
  [300, 200, 160, 40], [1140, 200, 160, 40], [300, 760, 160, 40], [1140, 760, 160, 40],
  [740, 440, 120, 120], [150, 450, 40, 100], [1410, 450, 40, 100],
  [560, 120, 40, 180], [1000, 700, 40, 180],
];
const COLORS = ['#ff4d6d', '#4dabff', '#5ee07a', '#ffc94d', '#c77dff', '#ff8c42', '#3ee6d0', '#f78fb3'];

const rooms = new Map();

function newCode() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  let c;
  do c = Array.from({ length: 4 }, () => A[Math.random() * A.length | 0]).join(''); while (rooms.has(c));
  return c;
}

function hitsWall(x, y, r) {
  if (x < r || y < r || x > W - r || y > H - r) return true;
  return WALLS.some(([wx, wy, ww, wh]) => {
    const cx = Math.max(wx, Math.min(x, wx + ww)), cy = Math.max(wy, Math.min(y, wy + wh));
    return (x - cx) ** 2 + (y - cy) ** 2 < r * r;
  });
}

function spawn(p) {
  for (let i = 0; i < 50; i++) {
    const x = 60 + Math.random() * (W - 120), y = 60 + Math.random() * (H - 120);
    if (!hitsWall(x, y, R + 10)) { p.x = x; p.y = y; break; }
  }
  p.hp = HP; p.dead = false; p.shield = SHIELD;
}

function freeColor(room) {
  const used = new Set([...room.players.values()].map(p => p.color));
  return COLORS.find(c => !used.has(c)) || COLORS[0];
}

function join(sock, name, code) {
  code = (code || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
  let room = code && rooms.get(code);
  if (code && !room) return sock.send(JSON.stringify({ t: 'err', msg: '방을 찾을 수 없어요: ' + code }));
  if (!room) { room = { code: newCode(), players: new Map(), bullets: [], feed: [], nextId: 1 }; rooms.set(room.code, room); }
  if (room.players.size >= MAX_PLAYERS) return sock.send(JSON.stringify({ t: 'err', msg: '방이 꽉 찼어요 (최대 8명)' }));
  const p = {
    id: room.nextId++, sock, name: String(name || '플레이어').replace(/[<>]/g, '').slice(0, 10) || '플레이어',
    color: freeColor(room), x: 0, y: 0, a: 0, kills: 0, deaths: 0, fireCd: 0, dashCd: 0, dashT: 0,
    in: { mx: 0, my: 0, a: 0, s: false, d: false }, respawnT: 0,
  };
  spawn(p);
  room.players.set(p.id, p);
  sock.room = room; sock.player = p;
  sock.send(JSON.stringify({ t: 'welcome', id: p.id, room: room.code, W, H, R, walls: WALLS }));
  room.feed.push(`${p.name} 입장`);
}

function leave(sock) {
  const { room, player } = sock;
  if (!room) return;
  room.players.delete(player.id);
  room.feed.push(`${player.name} 퇴장`);
  if (!room.players.size) rooms.delete(room.code);
}

function step(room, dt) {
  for (const p of room.players.values()) {
    if (p.dead) {
      if ((p.respawnT -= dt) <= 0) spawn(p);
      continue;
    }
    p.fireCd -= dt; p.dashCd -= dt; p.dashT -= dt; p.shield -= dt;
    const i = p.in;
    let mx = +i.mx || 0, my = +i.my || 0;
    const len = Math.hypot(mx, my);
    if (len > 1) { mx /= len; my /= len; }
    if (i.d && p.dashCd <= 0 && len > 0.1) { p.dashT = DASH_TIME; p.dashCd = DASH_CD; }
    const sp = SPEED * (p.dashT > 0 ? DASH_MUL : 1) * dt;
    if (!hitsWall(p.x + mx * sp, p.y, R)) p.x += mx * sp;
    if (!hitsWall(p.x, p.y + my * sp, R)) p.y += my * sp;
    p.a = +i.a || 0;
    if (i.s && p.fireCd <= 0) {
      p.fireCd = FIRE_CD;
      const c = Math.cos(p.a), s = Math.sin(p.a);
      room.bullets.push({ x: p.x + c * (R + 4), y: p.y + s * (R + 4), vx: c * BULLET_SPEED, vy: s * BULLET_SPEED, life: BULLET_LIFE, owner: p.id, color: p.color });
    }
  }
  room.bullets = room.bullets.filter(b => {
    b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
    if (b.life <= 0 || hitsWall(b.x, b.y, 3)) return false;
    for (const p of room.players.values()) {
      if (p.dead || p.id === b.owner || (p.x - b.x) ** 2 + (p.y - b.y) ** 2 > (R + 4) ** 2) continue;
      if (p.shield > 0) return false;
      p.hp -= DMG;
      if (p.hp <= 0) {
        p.dead = true; p.respawnT = RESPAWN; p.deaths++;
        const k = room.players.get(b.owner);
        if (k) { k.kills++; room.feed.push(`${k.name} ➜ ${p.name}`); }
      }
      return false;
    }
    return true;
  });
}

function broadcast(room) {
  const msg = JSON.stringify({
    t: 'st',
    p: [...room.players.values()].map(p => [p.id, Math.round(p.x), Math.round(p.y), +p.a.toFixed(2), p.hp, p.dead ? 1 : 0, p.kills, p.deaths, p.name, p.color, p.shield > 0 ? 1 : 0, Math.ceil(p.respawnT)]),
    b: room.bullets.map(b => [Math.round(b.x), Math.round(b.y), b.color]),
    f: room.feed.splice(0),
  });
  for (const p of room.players.values()) p.sock.send(msg);
}

setInterval(() => { for (const r of rooms.values()) { step(r, TICK); broadcast(r); } }, TICK * 1000);

const server = http.createServer((req, res) => {
  let f = decodeURIComponent(req.url.split('?')[0]);
  if (f === '/') f = '/index.html';
  const fp = path.join(PUB, path.normalize(f));
  if (!fp.startsWith(PUB)) { res.writeHead(403); return res.end(); }
  fs.readFile(fp, (err, data) => {
    if (err) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(fp)] || 'application/octet-stream' });
    res.end(data);
  });
});

server.on('upgrade', (req, socket) => acceptUpgrade(req, socket, sock => {
  sock.on('message', raw => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (m.t === 'join' && !sock.room) join(sock, m.name, m.room);
    else if (m.t === 'in' && sock.player) sock.player.in = m;
  });
  sock.on('close', () => leave(sock));
}));

server.listen(PORT, () => console.log(`배틀 아레나 실행 중 → http://localhost:${PORT}`));
