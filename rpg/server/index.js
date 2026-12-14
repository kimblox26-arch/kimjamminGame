// 에테리아 서버: 정적 파일 + 실시간 채팅/위치 동기화 (의존성 없음)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { acceptUpgrade } from './ws.js';

const PORT = +process.env.PORT || 8090;
const PUB = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.ico': 'image/x-icon' };

const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  const file = path.normalize(path.join(PUB, p));
  if (!file.startsWith(PUB)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (e, data) => {
    if (e) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache' });
    res.end(data);
  });
});

const clients = new Map();
let nextId = 1;
const COLOR = /^#[0-9a-f]{3,6}$/i;
const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, n);
const BAD = ['씨발', '시발', 'ㅅㅂ', '병신', 'ㅂㅅ', '좆', '개새끼', 'fuck', 'shit'];
const filter = s => BAD.reduce((t, w) => t.split(w).join('♡'.repeat(w.length)), s);
const send = (c, m) => c.ws.send(JSON.stringify(m));
const all = m => { const s = JSON.stringify(m); for (const c of clients.values()) if (c.name) c.ws.send(s); };

server.on('upgrade', (req, socket) => {
  if (new URL(req.url, 'http://x').pathname !== '/ws' || clients.size >= 200) return socket.destroy();
  acceptUpgrade(req, socket, ws => {
    const c = { id: nextId++, ws, name: '', look: {}, map: '', x: 0, y: 0, dir: 0, mv: 0, last: 0, burst: 0 };
    clients.set(c.id, c);
    ws.on('message', raw => {
      let m;
      try { m = JSON.parse(raw); } catch { return; }
      if (m.t === 'hello' && !c.name) {
        c.name = clean(m.name, 10) || '모험가';
        for (const k of ['skin', 'hair', 'shirt', 'pants']) if (COLOR.test(m.look?.[k])) c.look[k] = m.look[k];
        send(c, { t: 'welcome', id: c.id, n: [...clients.values()].filter(x => x.name).length });
        all({ t: 'sys', text: `✨ ${c.name} 님이 에테리아에 도착했습니다.` });
      } else if (!c.name) return;
      else if (m.t === 'pos') {
        c.map = clean(m.map, 20); c.x = +m.x || 0; c.y = +m.y || 0; c.dir = (m.dir | 0) & 3; c.mv = m.mv ? 1 : 0;
      } else if (m.t === 'chat' || m.t === 'w') {
        const now = Date.now();
        c.burst = Math.max(0, c.burst - (now - c.last) / 1500) + 1; c.last = now;
        if (c.burst > 5) return send(c, { t: 'sys', text: '⚠ 채팅이 너무 빠릅니다. 잠시 후 다시 시도하세요.' });
        const text = filter(clean(m.text, 120));
        if (!text) return;
        if (m.t === 'chat') return all({ t: 'chat', id: c.id, name: c.name, text });
        const to = [...clients.values()].find(x => x.name === clean(m.to, 10));
        if (!to) return send(c, { t: 'sys', text: `'${clean(m.to, 10)}' 님을 찾을 수 없습니다.` });
        send(to, { t: 'chat', id: c.id, name: `${c.name} → 나`, text, w: 1 });
        send(c, { t: 'chat', id: c.id, name: `나 → ${to.name}`, text, w: 1 });
      } else if (m.t === 'who') {
        const names = [...clients.values()].filter(x => x.name).map(x => x.name);
        send(c, { t: 'sys', text: `접속 중 (${names.length}명): ${names.join(', ')}` });
      }
    });
    ws.on('close', () => {
      clients.delete(c.id);
      if (c.name) all({ t: 'sys', text: `🌙 ${c.name} 님이 떠났습니다.` });
    });
  });
});

// 같은 지도에 있는 다른 플레이어 위치를 10Hz로 전송
setInterval(() => {
  const list = [...clients.values()].filter(c => c.name && c.map);
  for (const c of list) {
    const l = list.filter(o => o !== c && o.map === c.map).map(o => [o.id, o.name, o.look, o.map, o.x, o.y, o.dir, o.mv]);
    if (l.length || c.hadOthers) send(c, { t: 'players', l });
    c.hadOthers = l.length > 0;
  }
}, 100);

server.listen(PORT, () => console.log(`🌟 에테리아 서버 실행 중 → http://localhost:${PORT}`));
