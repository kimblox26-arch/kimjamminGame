
/* ===== 틱파볼 연결 (tools/fight-bridge.js — tools/patch-fight.py 가 game.js 끝에 붙여요) =====
   바깥 틱파볼 화면과 메시지로 이어져요.
   - 틱파볼 계정의 사진·배경을 볼파이트 프로필 창에 보여 줘요 (설정 안 했으면 하얀색, 다른 사람도 하얀색)
   - 처음 들어오면 틱파볼 닉네임을 볼파이트 이름으로 정하고, 틱파볼 계정으로 볼파이트 계정을 만들어서 채팅이 되게 해요
   - 틱파볼에서 비밀번호를 바꾸면 볼파이트 계정 비밀번호도 같이 바뀌어요
   - 접속 인원 · 전체 채팅에 나온 사람 · 그 사람들의 전적을 틱파볼(메인 화면 · 랭킹)로 보내요 */
(function () {
  if (window.parent === window) return;
  let ME = null, REC = {}, busy = false;
  let SEEN = {}; try { SEEN = JSON.parse(localStorage.getItem('tpbSeen') || '{}') || {}; } catch (_) { }
  const post = m => { try { window.parent.postMessage(m, '*'); } catch (_) { } };
  const E = s => netEsc(String(s || ''));

  // 1) 프로필 창 위쪽: 배경 + 동그란 사진 (내 것만 틱파볼에서, 다른 사람은 하얀색)
  function head(isMe) {
    const u = isMe && ME ? ME : {};
    const bn = u.banner ? (u.bk === 'video' ? '<video src="' + E(u.banner) + '" autoplay muted loop playsinline></video>' : '<img src="' + E(u.banner) + '" alt="">') : '';
    return '<div class="tpbhd"><div class="tpbbn">' + bn + '</div><div class="tpbav">' + (u.avatar ? '<img src="' + E(u.avatar) + '" alt="">' : '') + '</div>'
      + (isMe && u.handle ? '<div class="tpbid">@' + E(u.handle) + '</div>' : '') + '</div>';
  }
  const pr0 = prRender;
  prRender = function () { pr0(); try { if (prOpen()) { const b = prEl.querySelector('.prin'); if (b && !b.querySelector('.tpbhd')) b.insertAdjacentHTML('afterbegin', head(true)); } } catch (_) { } };
  const up0 = upRender;
  upRender = function () { up0(); try { const t = upEl.querySelector('.rtt'); if (t) t.insertAdjacentHTML('afterend', head(upEl._id === PID)); } catch (_) { } };

  // 2) 볼파이트 '비밀번호 바꾸기' → 틱파볼 비밀번호 바꾸기 창 (두 비밀번호가 같이 가도록)
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-p="acv"][data-v="change"]');
    if (!b || !ME) return; e.stopPropagation(); e.preventDefault(); post({ tpb: 'pw' });
  }, true);

  // 3) 이름 · 계정 맞추기
  function cleanNick(s) {
    let n = String(s || '').replace(/[^0-9A-Za-z가-힣ㄱ-ㅎㅏ-ㅣ !?.~()]/g, '').replace(/\s+/g, ' ').trim();
    n = [...n].slice(0, 10).join('').trim();
    if (!n || !/[0-9A-Za-z가-힣ㄱ-ㅎㅏ-ㅣ]/.test(n)) return '';
    const mc = modCheck(n); return mc.bad || mc.pi ? '' : n;
  }
  async function acct() {
    if (!ME || busy) return; busy = true;
    try {
      if (!NET.me.name) { const n = cleanNick(ME.nick); if (n) { nameSync(n, false, false); try { prRender(); } catch (_) { } } }
      let mine = null; try { mine = localStorage.getItem('tpbK'); } catch (_) { }
      const k = ME.key;
      // 저장소를 한 번 받아 본 뒤에만 (이 아이디에 이미 다른 비밀번호 계정이 있으면 건드리지 않음)
      if (k && accPwOk(k) && typeof CLD !== 'undefined' && CLD.last > 0) {
        const make = (!ACC && !ACX[PID]) || (ACC && mine && mine !== k);
        if (make) { await accMake(k); try { localStorage.setItem('tpbK', k); } catch (_) { } try { prRender(); } catch (_) { } }
      }
    } catch (_) { }
    busy = false;
  }
  setInterval(acct, 3000);

  // 4) 전적: 저장소를 받을 때마다 아이디별 승·패를 기억
  const ap0 = accPull;
  accPull = function (d) {
    ap0(d);
    try { const m = {}; if (d.ac && typeof d.ac === 'object') for (const id in d.ac) { const p = d.ac[id] && d.ac[id].p; if (p && typeof p === 'object') m[id] = [p.w | 0, p.l | 0]; } REC = m; } catch (_) { }
  };

  // 5) 틱파볼로 보내기: 접속 인원 · 최근 채팅한 사람(= 플레이 중) · 랭킹
  function tick() {
    const now = Date.now(), recent = {};
    let ch = false;
    for (const x of (WC && WC.L) || []) {
      if (x.k !== 'u' || !x.p) continue;
      const s = SEEN[x.p]; if (!s || s.t < x.t) { SEEN[x.p] = { n: x.n, t: x.t, dev: x.dev ? 1 : 0 }; ch = true; }
      if (now - x.t < 30 * 60000 && x.p !== PID) recent[x.p] = { id: x.p, n: x.n, t: x.t, dev: !!x.dev };
    }
    if (ch) { const ks = Object.keys(SEEN); if (ks.length > 300) ks.sort((a, b) => SEEN[a].t - SEEN[b].t).slice(0, ks.length - 300).forEach(k => delete SEEN[k]); try { localStorage.setItem('tpbSeen', JSON.stringify(SEEN)); } catch (_) { } }
    const rec = id => REC[id] || (FRX && FRX.rc && FRX.rc[id] ? [FRX.rc[id][0] | 0, FRX.rc[id][1] | 0] : null);
    const rank = Object.keys(SEEN).map(id => { const r = rec(id); return r ? { id, n: SEEN[id].n, dev: !!SEEN[id].dev, w: r[0], l: r[1] } : null; }).filter(Boolean);
    if (NET.me.name) rank.push({ id: PID, n: NET.me.name, dev: !!NET.me.dev, w: PROF.w | 0, l: PROF.l | 0, me: 1 });
    rank.sort((a, b) => b.w - a.w || a.l - b.l);
    post({
      tpb: 'live', on: !!(PRES.hub || (PRES.conn && PRES.conn.open)), n: PRES.n | 0,
      playing: Object.values(recent).sort((a, b) => b.t - a.t).slice(0, 20),
      rank: rank.slice(0, 100), me: { id: PID, n: NET.me.name || '', acc: !!ACC },
    });
  }
  setInterval(tick, 3000);

  // 6) 틱파볼에서 오는 내 정보
  window.addEventListener('message', e => {
    if (e.source !== window.parent || !e.data || e.data.tpb !== 'me') return;
    ME = e.data; acct(); try { prRender(); } catch (_) { } tick();
  });
  post({ tpb: 'ready' });
})();
