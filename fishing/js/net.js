'use strict';
// 서버 연결: 랭킹 읽기/올리기, 실시간 대결 (server/server.js)
window.FG = window.FG || {};
(() => {
const FG = window.FG;
// 앱에 기본으로 넣을 서버 주소 (비워 두면 설정에서 입력한 주소, 웹으로 열었으면 그 서버)
FG.SERVER_DEFAULT = '';
const Net = {};
Net.base = custom => {
  let u = (custom || '').trim() || FG.SERVER_DEFAULT || (/^https?:$/.test(location.protocol) ? location.origin : '');
  if (!u) return '';
  if (!/^https?:\/\//i.test(u)) u = (/^(localhost|\d+\.\d+\.\d+\.\d+)(:|$)/.test(u) ? 'http://' : 'https://') + u;
  return u.replace(/\/+$/, '');
};
function req(url, opt, ms = 8000) {
  const ac = typeof AbortController === 'function' ? new AbortController() : null;
  const to = setTimeout(() => ac && ac.abort(), ms);
  return fetch(url, Object.assign({ cache: 'no-store', signal: ac && ac.signal }, opt))
    .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .finally(() => clearTimeout(to));
}
Net.rank = base => req(base + '/api/rank').then(o => o.list || []);
Net.submit = (base, p) => req(base + '/api/score', { method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ id: p.id, name: p.name, earned: p.earned, best: p.best }) });
// 대결: on = { queued, match, score, end, close }
Net.duel = (base, me, on) => {
  let ws, closed = false;
  try { ws = new WebSocket(base.replace(/^http/, 'ws') + '/ws'); } catch (e) { setTimeout(() => on.close && on.close(true), 0); return { send() {}, close() {} }; }
  const send = o => { if (ws.readyState === 1) ws.send(JSON.stringify(o)); };
  let opened = false;
  const to = setTimeout(() => { if (!opened) { closed = true; try { ws.close(); } catch (e) { /* 무시 */ } on.close && on.close(true); } }, 10000);
  ws.onopen = () => { opened = true; clearTimeout(to); send({ t: 'hello', id: me.id, name: me.name, rod: me.rod }); send({ t: 'find' }); };
  ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch (er) { return; } if (on[m.t]) on[m.t](m); };
  ws.onclose = () => { clearTimeout(to); if (!closed) { closed = true; on.close && on.close(!opened); } };
  return {
    send,
    close() { closed = true; try { send({ t: 'cancel' }); ws.close(); } catch (e) { /* 무시 */ } },
  };
};
FG.Net = Net;
})();
