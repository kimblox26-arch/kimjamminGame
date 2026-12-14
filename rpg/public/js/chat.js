// 채팅 + 온라인 동기화 (WebSocket). 서버가 없으면 오프라인 채팅으로 동작
import { G } from './state.js';
import { pick } from './util.js';

const box = document.getElementById('chat'), log = document.getElementById('chatlog'), input = document.getElementById('chatin');
let ws = null, online = false, myId = null, sendT = 0, lastPos = '', warned = false, started = false;

export const isTyping = e => e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA');
export function openChat() { input.focus(); }

export function initChat() {
  if (started) return;
  started = true;
  box.hidden = false;
  input.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'Enter') { const t = input.value.trim(); input.value = ''; if (t) send(t); input.blur(); }
    else if (e.key === 'Escape') { input.value = ''; input.blur(); }
  });
  input.addEventListener('focus', () => box.classList.add('open'));
  input.addEventListener('blur', () => box.classList.remove('open'));
  addEventListener('keydown', e => {
    if (isTyping(e) || G.mode !== 'play') return;
    if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'KeyT') { e.preventDefault(); input.focus(); }
  });
  sys('💬 Enter 로 채팅. /도움 으로 명령어 보기');
  connect();
}

function connect() {
  if (location.protocol === 'file:') return offline();
  try { ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws'); }
  catch { return offline(); }
  ws.onopen = () => { online = true; ws.send(JSON.stringify({ t: 'hello', name: G.name, look: G.look })); };
  ws.onmessage = e => { try { handle(JSON.parse(e.data)); } catch { /* 잘못된 메시지 */ } };
  ws.onclose = () => {
    if (online) sys('⚠ 서버와 연결이 끊겼다. 다시 연결하는 중…');
    else offline();
    online = false; G.others.clear();
    setTimeout(connect, 8000);
  };
}
function offline() {
  if (warned) return;
  warned = true;
  sys('🌙 오프라인 모드: 다른 플레이어와 채팅하려면 rpg 폴더에서 npm start 로 서버를 실행하세요.');
}

function handle(m) {
  if (m.t === 'welcome') { myId = m.id; sys(`🌟 에테리아 서버에 접속했다! 현재 ${m.n}명 접속 중.`); }
  else if (m.t === 'sys') sys(m.text);
  else if (m.t === 'chat') {
    add(m.name, m.text, m.w ? 'whisper' : m.id === myId ? 'me' : '');
    if (!m.w) G.bubbles.set(m.id === myId ? 'me' : m.id, { text: m.text, t: 5 });
  } else if (m.t === 'players') {
    const seen = new Set();
    for (const [id, name, look, map, x, y, dir, mv] of m.l) {
      seen.add(id);
      let o = G.others.get(id);
      if (!o) { o = { name, look, map, x, y, dir, anim: 0 }; G.others.set(id, o); }
      if (o.map !== map) { o.x = x; o.y = y; }
      Object.assign(o, { name, look, map, tx: x, ty: y, dir, moving: !!mv });
    }
    for (const id of G.others.keys()) if (!seen.has(id)) G.others.delete(id);
  }
}

const LINA_REPLY = ['리나|응? 나한테 한 말이야?', '리나|ㅋㅋ 뭐래', '리나|그건 나도 동의해!', '리나|집중해, {n}! 몬스터 온다!', '리나|…혹시 배고파? 나 육포 있어.', '리나|나중에 마을 돌아가면 그 얘기 하자.'];
function send(text) {
  text = text.slice(0, 120);
  const [cmd, ...rest] = text.split(' ');
  if (cmd === '/도움' || cmd === '/help') return sys('명령어: /누구 (접속자) · /귓 이름 내용 (귓속말) · /지우기 · /좌표');
  if (cmd === '/지우기') { log.innerHTML = ''; return; }
  if (cmd === '/좌표') return sys(`${G.map.name} (${Math.floor(G.p.x / 16)}, ${Math.floor(G.p.y / 16)})`);
  if (cmd === '/누구' || cmd === '/who') return online ? ws.send(JSON.stringify({ t: 'who' })) : sys('오프라인이라 혼자뿐이다.');
  if (cmd === '/귓' || cmd === '/w') return online ? ws.send(JSON.stringify({ t: 'w', to: rest[0], text: rest.slice(1).join(' ') })) : sys('오프라인 모드에서는 귓속말을 보낼 수 없다.');
  if (online) { ws.send(JSON.stringify({ t: 'chat', text })); return; }
  add(G.name, text, 'me');
  G.bubbles.set('me', { text, t: 5 });
  if (G.follower && Math.random() < .5) setTimeout(() => { const [n, t] = pick(LINA_REPLY).replace('{n}', G.name).split('|'); add(n, t, 'npc'); }, 900);
}

export function add(name, text, cls = '') {
  const d = document.createElement('div');
  d.className = 'msg ' + cls;
  const b = document.createElement('b'); b.textContent = name + ': ';
  const s = document.createElement('span'); s.textContent = text;
  d.append(b, s); log.appendChild(d);
  while (log.children.length > 60) log.firstChild.remove();
  log.scrollTop = log.scrollHeight;
  d.dataset.t = Date.now();
}
export function sys(text) {
  const d = document.createElement('div'); d.className = 'msg sys'; d.textContent = text;
  log.appendChild(d); log.scrollTop = log.scrollHeight;
}

export function chatTick(dt) {
  for (const o of G.others.values()) {
    if (o.tx === undefined) continue;
    const k = Math.min(1, dt * 10);
    o.x += (o.tx - o.x) * k; o.y += (o.ty - o.y) * k;
    o.anim = o.moving ? (o.anim || 0) + dt * 9 : 0;
  }
  if (!online || !G.p || ws.readyState !== 1) return;
  sendT -= dt;
  if (sendT > 0) return;
  sendT = .1;
  const p = G.p, s = `${G.mapId},${Math.round(p.x)},${Math.round(p.y)},${p.dir},${p.moving ? 1 : 0}`;
  if (s === lastPos) return;
  lastPos = s;
  ws.send(JSON.stringify({ t: 'pos', map: G.mapId, x: Math.round(p.x), y: Math.round(p.y), dir: p.dir, mv: p.moving ? 1 : 0 }));
}
