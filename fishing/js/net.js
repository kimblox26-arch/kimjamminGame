'use strict';
// 온라인: Firebase 실시간 데이터베이스 (무료 Spark 요금제, 동시 접속 100명까지)
//  rank/{아이디}   랭킹 (이름, 누적 수익, 승/전)
//  lobby           대결 상대를 기다리는 사람 1명
//  match/{아이디}  "이 방으로 오세요" 알림
//  rooms/{방}      대결 중인 두 사람의 돈 (a, b), 시작/끝 시각
window.FG = window.FG || {};
(() => {
const FG = window.FG;
// 앱에 기본으로 넣을 Firebase 주소 (비워 두면 설정에서 입력한 주소를 씀)
// 예: 'https://my-fishing-default-rtdb.asia-southeast1.firebasedatabase.app'
FG.FIREBASE_URL = '';
const DUR = FG.DUEL_MS || 180000, READY = 4500, STALE = 15000;
const Net = {};
Net.url = custom => {
  let u = (custom || '').trim() || FG.FIREBASE_URL;
  if (!u) return '';
  if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
  return u.replace(/\/+$/, '');
};
Net.valid = u => /^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)*\.(firebaseio\.com|firebasedatabase\.app)$/i.test(u);
let app = null, db = null, curUrl = '', offT = 0, users = 0, offset = 0;
function getDb(url) {
  if (!window.firebase) throw new Error('Firebase 라이브러리가 없어요');
  if (db && curUrl === url) return db;
  if (app) { try { app.delete(); } catch (e) { /* 무시 */ } }
  app = window.firebase.initializeApp({ databaseURL: url }, 'kjm' + Date.now());
  db = app.database(); curUrl = url;
  db.ref('.info/serverTimeOffset').on('value', s => { offset = s.val() || 0; });
  return db;
}
// 안 쓸 때는 연결을 끊어서 동시 접속 자리(100명)를 아낌
function use(url) { const d = getDb(url); clearTimeout(offT); users++; d.goOnline(); return d; }
function done() {
  users = Math.max(0, users - 1); clearTimeout(offT);
  const d = db; if (!users && d) offT = setTimeout(() => { if (!users) d.goOffline(); }, 20000);
}
const now = () => Date.now() + offset;
const TS = () => window.firebase.database.ServerValue.TIMESTAMP;
const limit = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
const num = (v, max) => Math.max(0, Math.min(max, Math.round(+v || 0)));
const nm = v => String(v || '낚시꾼').replace(/[<>&"'`\\]/g, '').slice(0, 12);

Net.rank = url => {
  let d; try { d = use(url); } catch (e) { return Promise.reject(e); }
  return limit(d.ref('rank').orderByChild('earned').limitToLast(50).once('value'), 9000).then(s => {
    const list = [];
    s.forEach(c => { const v = c.val() || {}; list.push({ id: String(c.key).slice(0, 6), name: nm(v.name), earned: num(v.earned, 1e12), wins: num(v.wins, 1e6), duels: num(v.duels, 1e6) }); });
    return list.sort((a, b) => b.earned - a.earned);
  }).finally(done);
};
Net.submit = (url, p) => {
  let d; try { d = use(url); } catch (e) { return Promise.reject(e); }
  return limit(d.ref('rank/' + p.id).set({ name: nm(p.name), earned: num(p.earned, 1e12), best: num(p.best, 1e12), wins: num(p.wins, 1e6), duels: num(p.duels, 1e6), t: TS() }), 9000).finally(done);
};

// 대결: on = { queued, match({opp, in, dur}), score({me, opp, oppCatch, oppValue}), end({result, me, opp, left}), close(실패) }
Net.duel = (url, me, on) => {
  let d;
  try { d = use(url); } catch (e) { setTimeout(() => on.close && on.close(true), 0); return { send() {}, close() {} }; }
  const lobby = d.ref('lobby'), myMatch = d.ref('match/' + me.id), conn = d.ref('.info/connected');
  let closed = false, waiting = false, roomRef = null, side = '', oside = '', hb = 0, joinT = 0, endT = 0;
  let matched = false, ended = false, lastN = 0, oppMoney = 0;
  const mine = { money: 0, n: 0 };
  const noop = () => {};
  const onConn = s => { if (s.val()) clearTimeout(connT); };
  const connT = setTimeout(() => fail(true), 10000);
  conn.on('value', onConn);

  function fail(noConn) { if (closed) return; const cb = on.close; api.close(); if (cb) cb(noConn); }
  function find() {
    if (closed) return;
    let taken = null;
    lobby.transaction(cur => {
      taken = null;
      if (cur && cur.id && cur.id !== me.id && now() - (cur.t || 0) < STALE) { taken = cur; return null; }
      return { id: me.id, name: nm(me.name), rod: me.rod | 0, t: now() };
    }, (err, ok) => {
      if (closed) return;
      if (err || !ok) { setTimeout(find, 1500); return; }
      if (taken) makeRoom(taken);
      else {
        waiting = true;
        lobby.on('value', noop); // 기다리는 동안 값을 들고 있어야 확인이 정확함
        lobby.onDisconnect().remove();
        hb = setInterval(() => lobby.transaction(cur => (cur && cur.id === me.id) ? Object.assign({}, cur, { t: now() }) : undefined, null, false), 4000);
        myMatch.on('value', onMatch);
        if (on.queued) on.queued();
      }
    }, false);
  }
  function stopWaiting() {
    if (!waiting) return;
    waiting = false; clearInterval(hb);
    lobby.onDisconnect().cancel();
    return lobby.transaction(cur => (cur && cur.id === me.id) ? null : undefined, () => lobby.off('value', noop), false);
  }
  function onMatch(s) {
    const v = s.val();
    if (!v || !v.room || closed || roomRef) return;
    myMatch.off('value', onMatch); myMatch.remove();
    stopWaiting();
    join(v.room, 'a');
  }
  function makeRoom(o) {
    const ref = d.ref('rooms').push(), t0 = now() + READY;
    ref.set({ a: { id: o.id, name: nm(o.name), rod: o.rod | 0, money: 0, n: 0 }, b: { id: me.id, name: nm(me.name), rod: me.rod | 0, money: 0, n: 0 },
      startAt: t0, endAt: t0 + DUR, t: TS() })
      .then(() => d.ref('match/' + o.id).set({ room: ref.key, t: now() }))
      .then(() => { if (!closed) join(ref.key, 'b'); })
      .catch(() => fail(true));
  }
  function join(key, s) {
    side = s; oside = s === 'a' ? 'b' : 'a';
    roomRef = d.ref('rooms/' + key);
    roomRef.child(side + '/left').onDisconnect().set(true);
    roomRef.child(side + '/on').set(true);
    roomRef.on('value', onRoom);
    // 상대가 안 들어오면 (앱을 끈 사람) 다시 찾기
    joinT = setTimeout(() => { if (!matched && !closed) { leaveRoom(true); find(); } }, 8000);
  }
  function leaveRoom(remove) {
    if (!roomRef) return;
    roomRef.off('value', onRoom);
    roomRef.child(side + '/left').onDisconnect().cancel();
    if (remove) roomRef.remove().catch(noop);
    roomRef = null;
  }
  function onRoom(snap) {
    const v = snap.val();
    if (!v || closed) return;
    const o = v[oside] || {}, m = v[side] || {};
    if (!matched && o.on && m.on) {
      matched = true; clearTimeout(joinT);
      on.match({ opp: { name: nm(o.name), rod: o.rod | 0 }, in: Math.max(1500, v.startAt - now()), dur: v.endAt - v.startAt });
      // 시간이 끝나고 잠깐 뒤 (마지막 점수가 도착할 시간) 결과 판정
      endT = setTimeout(finish, Math.max(0, v.endAt - now()) + 2500);
    }
    if (!matched || ended) return;
    const om = num(o.money, 1e9);
    if ((o.n | 0) > lastN) { lastN = o.n | 0; oppMoney = om; on.score({ me: mine.money, opp: om, oppCatch: o.last ? { name: nm(o.last.name), cm: +o.last.cm || 0 } : null, oppValue: o.last ? num(o.last.value, 1e9) : 0 }); }
    else if (om !== oppMoney) { oppMoney = om; on.score({ me: mine.money, opp: om }); }
    if (o.left) { ended = true; clearTimeout(endT); on.end({ result: 'win', me: mine.money, opp: oppMoney, left: true }); }
  }
  function finish() {
    if (ended || closed) return;
    ended = true;
    on.end({ result: mine.money > oppMoney ? 'win' : mine.money < oppMoney ? 'lose' : 'draw', me: mine.money, opp: oppMoney });
  }
  const api = {
    send(m) {
      if (!roomRef || closed) return;
      if (m.t === 'catch') {
        mine.money += num(m.value, 5e6); mine.n++;
        roomRef.child(side).update({ money: mine.money, n: mine.n, last: { name: nm(m.name), cm: +m.cm || 0, value: num(m.value, 5e6) } });
        on.score({ me: mine.money, opp: oppMoney });
      } else if (m.t === 'leave') { ended = true; roomRef.child(side + '/left').set(true); }
    },
    close() {
      if (closed) return;
      closed = true;
      clearTimeout(connT); clearTimeout(joinT); clearTimeout(endT); clearInterval(hb);
      conn.off('value', onConn); myMatch.off('value', onMatch);
      stopWaiting();
      if (roomRef) {
        if (matched && !ended) roomRef.child(side + '/left').set(true);
        const r = roomRef; leaveRoom(false);
        if (ended || !matched) setTimeout(() => r.remove().catch(noop), 4000);
      }
      done();
    },
  };
  myMatch.remove().then(find, find);
  return api;
};
FG.Net = Net;
})();
