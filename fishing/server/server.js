'use strict';
// 계곡 낚시 서버
//  - 게임 파일 제공 (fishing/ 폴더)
//  - GET /api/rank : 누적 수익 랭킹, POST /api/score : 내 기록 올리기
//  - /ws : 실시간 1:1 대결 (매칭 → 4초 뒤 시작 → 180초 → 더 많이 번 사람이 승리)
const http = require('http'), fs = require('fs'), path = require('path');
const { WebSocketServer } = require('ws');

const PORT = +process.env.PORT || 8080;
const ROOT = path.join(__dirname, '..');
const DATA = process.env.DATA_FILE || path.join(__dirname, 'data.json');
const READY_MS = 4000, DUEL_MS = +process.env.DUEL_MS || 180000, MAX_CATCH = 1000000;

// ---------- 기록 저장 ----------
let db = { players: {} };
try { db = JSON.parse(fs.readFileSync(DATA, 'utf8')); if (!db.players) db.players = {}; } catch (e) { /* 처음 실행 */ }
let dirty = false;
setInterval(() => { if (dirty) { dirty = false; fs.writeFile(DATA, JSON.stringify(db), () => {}); } }, 5000).unref();
const cleanName = s => String(s || '').replace(/[<>&"'`\\\u0000-\u001f]/g, '').trim().slice(0, 12) || '낚시꾼';
const num = (v, max) => Math.max(0, Math.min(max, Math.floor(+v || 0)));
const validId = id => typeof id === 'string' && /^[a-z0-9]{8,40}$/i.test(id);
function player(id) {
  return db.players[id] || (db.players[id] = { name: '낚시꾼', earned: 0, best: 0, wins: 0, duels: 0 });
}
function ranking() {
  return Object.entries(db.players).filter(([, p]) => p.earned > 0 || p.duels > 0)
    .sort((a, b) => b[1].earned - a[1].earned).slice(0, 50)
    .map(([id, p]) => ({ id: id.slice(0, 6), name: p.name, earned: p.earned, best: p.best, wins: p.wins, duels: p.duels }));
}

// ---------- HTTP ----------
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.json': 'application/json', '.apk': 'application/vnd.android.package-archive' };
function send(res, code, body, type = 'application/json; charset=utf-8') {
  res.writeHead(code, { 'Content-Type': type, 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type', 'Cache-Control': 'no-store' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (req.method === 'OPTIONS') return send(res, 204, '');
  if (url.pathname === '/api/health') return send(res, 200, { ok: true, players: Object.keys(db.players).length });
  if (url.pathname === '/api/rank' && req.method === 'GET') return send(res, 200, { list: ranking() });
  if (url.pathname === '/api/score' && req.method === 'POST') {
    let body = '';
    req.on('data', c => { body += c; if (body.length > 2000) req.destroy(); });
    req.on('end', () => {
      let o; try { o = JSON.parse(body); } catch (e) { return send(res, 400, { error: 'json' }); }
      if (!validId(o.id)) return send(res, 400, { error: 'id' });
      const p = player(o.id);
      p.name = cleanName(o.name);
      p.earned = Math.max(p.earned, num(o.earned, 1e12));
      p.best = Math.max(p.best, num(o.best, 1e10));
      dirty = true;
      const rank = Object.values(db.players).filter(q => q.earned > p.earned).length + 1;
      send(res, 200, { ok: true, rank });
    });
    return;
  }
  // 게임 파일
  let f = decodeURIComponent(url.pathname);
  if (f.endsWith('/')) f += 'index.html';
  const file = path.normalize(path.join(ROOT, f));
  if (!file.startsWith(ROOT + path.sep) || file.startsWith(__dirname)) return send(res, 404, 'not found', 'text/plain');
  fs.readFile(file, (err, data) => {
    if (err) return send(res, 404, 'not found', 'text/plain');
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Access-Control-Allow-Origin': '*' });
    res.end(data);
  });
});

// ---------- 실시간 대결 ----------
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 4096 });
let queue = [];
const out = (ws, o) => { if (ws.readyState === 1) ws.send(JSON.stringify(o)); };
function unqueue(ws) { queue = queue.filter(q => q !== ws); }
function startRoom(a, b) {
  const room = { a, b, start: Date.now() + READY_MS, over: false };
  room.end = room.start + DUEL_MS;
  for (const [me, op] of [[a, b], [b, a]]) {
    me.room = room; me.money = 0; me.count = 0;
    out(me, { t: 'match', opp: { name: op.name, rod: op.rod }, in: READY_MS, dur: DUEL_MS });
  }
  room.timer = setTimeout(() => endRoom(room, null), READY_MS + DUEL_MS + 1500);
}
function endRoom(room, leaver) {
  if (room.over) return;
  room.over = true; clearTimeout(room.timer);
  for (const [me, op] of [[room.a, room.b], [room.b, room.a]]) {
    let result = me.money > op.money ? 'win' : me.money < op.money ? 'lose' : 'draw';
    if (leaver) result = leaver === me ? 'lose' : 'win';
    if (validId(me.pid)) { const p = player(me.pid); p.duels++; if (result === 'win') p.wins++; dirty = true; }
    out(me, { t: 'end', result, me: me.money, opp: op.money, left: !!leaver && leaver !== me });
    me.room = null;
  }
}
wss.on('connection', ws => {
  ws.alive = true; ws.name = '낚시꾼'; ws.rod = 0; ws.room = null;
  ws.on('pong', () => { ws.alive = true; });
  ws.on('message', raw => {
    let m; try { m = JSON.parse(raw); } catch (e) { return; }
    if (m.t === 'hello') {
      ws.name = cleanName(m.name); ws.rod = num(m.rod, 20);
      if (validId(m.id)) { ws.pid = m.id; player(m.id).name = ws.name; dirty = true; }
    } else if (m.t === 'find') {
      if (ws.room) return;
      unqueue(ws);
      queue = queue.filter(q => q.readyState === 1);
      const op = queue.find(q => q.pid !== ws.pid || !ws.pid);
      if (op) { unqueue(op); startRoom(op, ws); } else { queue.push(ws); out(ws, { t: 'queued' }); }
    } else if (m.t === 'cancel') {
      unqueue(ws);
    } else if (m.t === 'catch') {
      const r = ws.room, now = Date.now();
      if (!r || r.over || now < r.start - 500 || now > r.end + 1500) return;
      ws.money += num(m.value, MAX_CATCH); ws.count++;
      const op = r.a === ws ? r.b : r.a;
      const info = { name: String(m.name || '').slice(0, 8), cm: Math.round((+m.cm || 0) * 10) / 10 };
      out(ws, { t: 'score', me: ws.money, opp: op.money });
      out(op, { t: 'score', me: op.money, opp: ws.money, oppCatch: info, oppValue: num(m.value, MAX_CATCH) });
    } else if (m.t === 'leave') {
      if (ws.room) endRoom(ws.room, ws);
    }
  });
  ws.on('close', () => { unqueue(ws); if (ws.room) endRoom(ws.room, ws); });
});
setInterval(() => {
  for (const ws of wss.clients) { if (!ws.alive) { ws.terminate(); continue; } ws.alive = false; ws.ping(); }
}, 25000).unref();

server.listen(PORT, () => console.log(`계곡 낚시 서버: http://localhost:${PORT}  (대결 /ws, 랭킹 /api/rank)`));
