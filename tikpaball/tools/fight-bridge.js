
/* ===== 볼파틱 2 연결 (tools/fight-bridge.js — tools/patch-fight.py 가 game.js 끝에 붙여요) =====
   바깥 볼파틱 2 화면(틱파볼 앱)과 메시지로 이어져요.
   - 내 프로필 창 위쪽에 볼파틱 계정의 사진·배경 (설정 안 했으면 하얀색, 다른 사람도 하얀색)
   - 볼파이트 이름 = 볼파틱 프로필 닉네임 (채팅에도 이 이름) · 볼파틱 개발자 계정이면 개발자 표시
   - 볼파틱 계정으로 볼파이트 계정을 만들어 채팅이 되게 · 비밀번호도 같이 바뀜
   - 접속 인원 · 전체 채팅에 나온 사람 · 전적 · 안 읽은 채팅/편지를 바깥으로 보냄
   - 버그 제보: 저장소 d.tb 에 올림 → 개발자가 관리자 도장으로 승인하면 그 사람 폰에서 코인이 들어감
   - 개발자 편지: 볼파이트 우편함(d.ml)에 관리자 도장을 찍어 보냄 */
(function () {
  if (window.parent === window) return;
  document.documentElement.classList.add('tpb-in');   // 볼파틱 2 안: 맨 위 아이콘 줄은 볼파틱 위쪽 줄의 메뉴 버튼으로 (게임 화면이 위로 올라감)
  let ME = null, REC = {}, ALL = {}, TB = [], busy = false;
  let SEEN = {}; try { SEEN = JSON.parse(localStorage.getItem('tpbSeen') || '{}') || {}; } catch (_) { }
  let PAID = []; try { PAID = JSON.parse(localStorage.getItem('tpbPaid') || '[]') || []; } catch (_) { }
  const post = m => { try { window.parent.postMessage(m, '*'); } catch (_) { } };
  const E = s => netEsc(String(s || ''));
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  // 1) 프로필 창 위쪽: 배경 + 동그란 사진 (내 것만 볼파틱에서, 다른 사람은 하얀색)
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

  // 2) 볼파이트의 '비밀번호 바꾸기' · '이름 바꾸기'는 볼파틱 창에서 (두 계정이 같이 가도록)
  document.addEventListener('click', e => {
    if (!ME || !e.target.closest) return;
    const pw = e.target.closest('[data-p="acv"][data-v="change"]'), nm = e.target.closest('.prmodal [data-p="edit"]');
    if (pw) { e.stopPropagation(); e.preventDefault(); post({ tpb: 'pw' }); }
    else if (nm) { e.stopPropagation(); e.preventDefault(); prHide(); post({ tpb: 'nick' }); }
  }, true);

  // 3) 이름 · 개발자 표시 · 계정 맞추기
  function cleanNick(s, max) {
    let n = String(s || '').replace(/_/g, ' ').replace(/[^0-9A-Za-z가-힣ㄱ-ㅎㅏ-ㅣ !?.~()]/g, '').replace(/\s+/g, ' ').trim();
    n = [...n].slice(0, max).join('').trim();
    if (!n || !/[0-9A-Za-z가-힣ㄱ-ㅎㅏ-ㅣ]/.test(n)) return '';
    const mc = modCheck(n); return mc.bad || mc.pi ? '' : n;
  }
  const LSg = k => { try { return localStorage.getItem(k); } catch (_) { return null; } }, LSs = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (_) { } };
  async function acct() {
    if (!ME || busy) return; busy = true;
    try {
      const dev = !!ME.dev || (NET.me.dev && sgHave());
      const n = cleanNick(ME.nick, dev ? 20 : 10);
      if (n && (n !== NET.me.name || dev !== !!NET.me.dev)) { nameSync(n, dev, false); try { prRender(); } catch (_) { } }
      const k = ME.key, ready = typeof CLD !== 'undefined' && CLD.last > 0;
      if (!k || !accPwOk(k) || !ready) return;
      // 다시 깔았을 때: 같은 볼파틱 계정이 쓰던 볼파이트 아이디가 있으면 그 아이디로 돌아감 (채팅 색·전적·친구 그대로)
      if (ME.tag && LSg('tpbClaim') !== ME.tag) { await reclaim(); return; }
      // 예전 열쇠로 되찾은 계정은 새 열쇠로 바꿔 둠
      if (ACC && LSg('tpbRekey')) { await accMake(k); LSs('tpbK', k); LSs('tpbRekey', null); return; }
      const mine = LSg('tpbK');
      // 이 아이디에 이미 다른 비밀번호 계정이 있으면 건드리지 않음
      const make = (!ACC && !ACX[PID]) || (ACC && mine && mine !== k);
      if (make) { await accMake(k); LSs('tpbK', k); try { prRender(); } catch (_) { } }
    } catch (_) { } finally { busy = false; }
  }
  // 저장소에서 내 표시(tk: 볼파틱 열쇠에서 만든 표시, 열쇠 자체는 아님)가 붙은 계정을 찾아 로그인
  async function reclaim() {
    const mark = () => LSs('tpbClaim', ME.tag);
    if (NET.match || NET.room || NET.state !== 'idle') return;
    const me0 = ALL[PID]; if (me0 && me0.tk === ME.tag) return mark();
    const old1 = (a, b) => ALL[a].c - ALL[b].c;   // 가장 먼저 만든 계정(원래 아이디)부터
    // 표시가 붙은 계정(원래 아이디)을 먼저: 새 열쇠 → (아직 안 바뀌었으면) 예전 열쇠
    const tagged = Object.keys(ALL).filter(id => id !== PID && ALL[id].tk === ME.tag).sort(old1), C = [];
    for (const id of tagged) { C.push([id, ME.key]); if (ME.legacy) C.push([id, ME.legacy]); }
    if (!tagged.length && ME.legacy && Array.isArray(ME.names)) {   // 표시 붙은 계정이 아직 없을 때만: 개발자 예전 계정을 이름으로 찾기
      const nm = new Set(ME.names);
      Object.keys(ALL).filter(id => id !== PID && !ALL[id].tk && nm.has(ALL[id].n)).sort(old1).slice(0, 2).forEach(id => C.push([id, ME.legacy]));
    }
    for (const [id, pw] of C.slice(0, 3)) {
      if (await accLogin(id, pw) === '') { if (pw !== ME.key) LSs('tpbRekey', '1'); LSs('tpbK', ME.key); mark(); setTimeout(() => location.reload(), 300); return; }
    }
    mark();
  }
  // 내 계정 프로필에 표시를 붙여 저장소에 올림
  const apf0 = accProf;
  accProf = function () { const p = apf0(); try { if (ME && ME.tag && ACC) p.tk = ME.tag; } catch (_) { } return p; };
  setInterval(acct, 3000);

  // 4) 저장소를 받을 때마다: 전적 기억 · 버그 제보 목록 · 승인된 내 제보 보상
  const tbOk = x => x && x.ok && typeof x.ok === 'object' && typeof x.ok.s === 'string' && sgOk(['tb', x.i, x.p, x.ok.v | 0], x.ok.s);
  const ap0 = accPull;
  accPull = function (d) {
    ap0(d);
    try {   // 저장소의 모든 계정: [승, 패, 이름, 개발자] → 볼파이트 온라인 랭킹 (볼파틱 1 기록 그대로)
      const m = {}, a = {}; if (d.ac && typeof d.ac === 'object') for (const id in d.ac) { const p = d.ac[id] && d.ac[id].p; if (p && typeof p === 'object' && FRID.test(id)) { m[id] = [p.w | 0, p.l | 0, String(p.n || p.pn || '').slice(0, NMX), p.dv || p.pdv ? 1 : 0]; a[id] = { tk: typeof p.tk === 'string' ? p.tk : '', n: String(p.n || p.pn || ''), c: +d.ac[id].c || +d.ac[id].u || 0 }; } } REC = m; ALL = a;
    } catch (_) { }
    try {
      TB = Array.isArray(d.tb) ? d.tb.filter(x => x && typeof x.i === 'string' && FRID.test(x.p)) : [];
      for (const x of TB) if (x.p === PID && tbOk(x) && !PAID.includes(x.i)) {
        PAID.push(x.i); if (PAID.length > 200) PAID = PAID.slice(-200);
        try { localStorage.setItem('tpbPaid', JSON.stringify(PAID)); } catch (_) { }
        post({ tpb: 'bugpay', i: x.i, v: x.ok.v | 0, m: String(x.m || '').slice(0, 60) });
      }
      if (ME && ME.dev) post({ tpb: 'bugs', sg: sgHave(), list: TB.map(x => ({ i: x.i, p: x.p, h: x.h || '', n: x.n || '', m: x.m || '', t: +x.t || 0, ok: tbOk(x) ? (x.ok.v | 0) : 0 })) });
    } catch (_) { }
  };

  // 5) 저장소 고치기 (관리자 편지와 같은 방식 · 이 폰의 자동 저장과 겹치지 않게)
  async function cldEdit(key, fn, cap) {
    for (let i = 0; i < 60 && CLD.busy; i++) await sleep(150);
    if (CLD.busy) return '저장소가 바빠요 · 잠시 뒤 다시 해 주세요';
    CLD.busy = true;
    try {
      const d = await cldFetch(); if (!Array.isArray(d[key])) d[key] = [];
      const why = fn(d[key]); if (why) return why;
      const now = Date.now(); d[key] = d[key].filter(m => m && typeof m === 'object' && (+m.x || 0) > now).slice(-cap);
      const r = await fetch(CLD_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d), signal: cldTO(15000) });
      if (!r.ok) return '저장소가 거절했어요 (오류 ' + r.status + ')';
      try { cldPull(d); } catch (_) { } return '';
    } catch (e) { return '저장소에 연결하지 못했어요'; }
    finally { CLD.busy = false; if (CLD.again) { CLD.again = false; cldSoon(); } }
  }
  const needSg = () => sgHave() ? '' : '이 폰에 관리자 도장이 없어요';

  // 5-1) 개발자만 채팅에 링크: 링크가 든 말은 관리자 도장을 찍은 '공지'로 보내요.
  //      (보통 채팅은 볼파틱 1 폰들이 링크를 ***로 가려요. 도장 찍힌 공지는 볼파틱 1·2 모두 그대로 보여요 · 80글자까지)
  const ws0 = wcSend;
  const DEVMARK = '✅ ';
  wcSend = function () {
    try {
      const inp = wcEl && wcEl.querySelector('.wcin'), t = inp ? String(inp.value || '').replace(/\s+/g, ' ').trim() : '';
      const mc = t ? modCheck(t) : null;
      if (ME && ME.dev && mc && mc.pi && !mc.bad) {
        if (!sgHave()) { netToast('링크는 관리자 도장이 있어야 보낼 수 있어요 (개발자 우편함에서 도장 넣기)'); return; }
        if ([...t].length > 80) { netToast('링크가 든 말은 80글자까지 보낼 수 있어요 (지금 ' + [...t].length + '글자)'); return; }
        if (!PRES.hub && !(PRES.conn && PRES.conn.open)) { netToast('아직 서버에 연결 중이에요'); return; }
        inp.value = ''; annSend(t); netToast('링크를 공지로 보냈어요'); return;
      }
      // 개발자 표시: 볼파틱 1은 인증 마크를 못 그려서, 개발자 말 앞에 ✅를 붙여 보내요 (볼파틱 2에서는 ✅ 대신 원래 인증 마크)
      if (ME && ME.dev && inp && t && !t.startsWith(DEVMARK.trim()) && !(mc && (mc.pi || mc.bad))) inp.value = DEVMARK + t;
    } catch (_) { }
    return ws0.apply(this, arguments);
  };
  const DEVMARK_RE = /^✅\s?/;
  // 공지 속 링크는 눌러서 열 수 있게 (볼파틱 2 화면에서)
  const URL_RE = /((?:https?:\/\/)?(?:[a-z0-9-]+\.)+(?:com|net|io|kr|me|gg|app|org|dev|link|ly|gd)(?:\/[^\s<]*)?)/gi;
  const linkText = m => { let o = '', i = 0; String(m).replace(URL_RE, (u, _g, at) => { o += E(String(m).slice(i, at)) + '<a class="tpblk" href="' + E(/^https?:/i.test(u) ? u : 'https://' + u) + '" target="_blank" rel="noopener">' + E(u) + '</a>'; i = at + u.length; return u; }); return o + E(String(m).slice(i)); };
  const wl0 = wcLine;
  wcLine = function (x) {
    if (x && x.k === 'u' && x.dev && typeof x.m === 'string' && DEVMARK_RE.test(x.m)) x = Object.assign({}, x, { m: x.m.replace(DEVMARK_RE, '') });   // 볼파틱 2: ✅는 숨기고 인증 마크로
    if (x && x.k === 'ann') { const tf = new Date(x.t).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' }); return '<div class="wcl wcsys"><b>공지</b> ' + linkText(x.m) + '<i>' + tf + '</i></div>'; }
    return wl0(x);
  };
  const as0 = annShow;
  annShow = function (m) { as0(m); try { const el = [...document.querySelectorAll('.ann')].pop(); if (el && URL_RE.test(String(m))) { URL_RE.lastIndex = 0; el.innerHTML = '<b>공지</b>' + linkText(String(m).slice(0, 80)); el.style.pointerEvents = 'auto'; } URL_RE.lastIndex = 0; } catch (_) { } };

  // 6) 바깥으로 보내기: 접속 인원 · 최근 채팅한 사람(= 플레이 중) · 랭킹 · 안 읽은 채팅/편지
  // 메뉴(맨 위 아이콘 줄) 상태: 빨간 점 · 안 읽은 편지 · 내 볼
  const UI_IDS = ['prbtn', 'frbtn', 'acbtn', 'mlbtn', 'cabtn', 'tvbtn', 'shbtn', 'pnbtn'];
  function uiState() {
    const o = {};
    for (const id of UI_IDS) { const e = document.getElementById(id) || document.querySelector('.' + id); o[id] = !!(e && (e.classList.contains('new') || e.classList.contains('noacc'))); }
    try { o.mail = mlUnread(); } catch (_) { o.mail = 0; }
    try { o.bl = ((document.querySelector('#blpill .bln') || {}).textContent || '').trim(); } catch (_) { o.bl = ''; }
    return o;
  }
  function tick() {
    // 개발자는 채팅 칸에 80글자까지 (링크 공지는 80글자까지라서 · 원래 칸은 70글자에서 잘려 링크가 깨졌어요)
    try { const inp = wcEl && wcEl.querySelector('.wcin'); if (inp) { const mx = ME && ME.dev ? 80 : 70; if (inp.maxLength !== mx) inp.maxLength = mx; } } catch (_) { }
    const now = Date.now(), recent = {};
    let ch = false;
    for (const x of (WC && WC.L) || []) {
      if (x.k !== 'u' || !x.p) continue;
      const s = SEEN[x.p]; if (!s || s.t < x.t) { SEEN[x.p] = { n: x.n, t: x.t, dev: x.dev ? 1 : 0 }; ch = true; }
      if (now - x.t < 30 * 60000 && x.p !== PID) recent[x.p] = { id: x.p, n: x.n, t: x.t, dev: !!x.dev };
    }
    if (ch) { const ks = Object.keys(SEEN); if (ks.length > 300) ks.sort((a, b) => SEEN[a].t - SEEN[b].t).slice(0, ks.length - 300).forEach(k => delete SEEN[k]); try { localStorage.setItem('tpbSeen', JSON.stringify(SEEN)); } catch (_) { } }
    const rec = id => REC[id] || (FRX && FRX.rc && FRX.rc[id] ? [FRX.rc[id][0] | 0, FRX.rc[id][1] | 0] : null);
    const ids = new Set([...Object.keys(REC), ...Object.keys(SEEN)]); ids.delete(PID);
    const rank = [...ids].map(id => { const r = rec(id), n = (REC[id] && REC[id][2]) || (SEEN[id] && SEEN[id].n) || ''; return r && n && r[0] + r[1] > 0 ? { id, n, dev: !!((REC[id] && REC[id][3]) || (SEEN[id] && SEEN[id].dev)), w: r[0], l: r[1] } : null; }).filter(Boolean);
    if (NET.me.name) rank.push({ id: PID, n: NET.me.name, dev: !!NET.me.dev, w: PROF.w | 0, l: PROF.l | 0, me: 1 });
    rank.sort((a, b) => b.w - a.w || a.l - b.l);
    let mail = 0; try { mail = mlUnread(); } catch (_) { }
    post({
      tpb: 'live', on: !!(PRES.hub || (PRES.conn && PRES.conn.open)), n: PRES.n | 0,
      playing: Object.values(recent).sort((a, b) => b.t - a.t).slice(0, 20),
      rank: rank.slice(0, 100), me: { id: PID, n: NET.me.name || '', acc: !!ACC },
      chatNew: !!(wcBtn && wcBtn.classList.contains('new')), chatOpen: wcOpen(), mail, sg: sgHave(), sgOld: (() => { try { return sgHave() && SG.d && SG.d.i < 2; } catch (_) { return false; } })(), ui: uiState(),   // sgOld: 원래 볼파이트 도장(볼파틱 1도 받음)
    });
  }
  setInterval(tick, 3000);

  // 7) 볼파틱에서 오는 요청
  const REPLY = { bug: 'bugsent', bugok: 'bugdone', bugdel: 'bugdone', letter: 'lettersent', sgset: 'sgres', v1in: 'v1res' };
  window.addEventListener('message', e => {
    if (e.source !== window.parent || !e.data || typeof e.data.tpb !== 'string') return;
    // 무슨 일이 있어도 답을 보내요 (답이 없으면 바깥 화면이 계속 기다림)
    handle(e.data).catch(err => { try { console.error('[볼파틱 연결]', err); } catch (_) { } const r = REPLY[e.data.tpb]; if (r) post({ tpb: r, ok: false, why: '문제가 생겼어요: ' + ((err && err.message) || err) }); });
  });
  async function handle(d) {
    if (d.tpb === 'me') { ME = d; acct(); try { prRender(); } catch (_) { } tick(); return; }
    if (d.tpb === 'chat') { try { if (wcOpen()) wcHide(); else wcShow(); } catch (_) { } tick(); return; }
    if (d.tpb === 'mail') { try { mlShow(); } catch (_) { } return; }
    // 밴 풀기: 개발자 + 도장 있는 폰. 내 아이디(또는 적은 아이디)의 추방을 해제해요
    if (d.tpb === 'unban') {
      if (!ME || !ME.dev) { post({ tpb: 'unbanres', ok: false, why: '개발자만 할 수 있어요' }); return; }
      if (!sgHave()) { post({ tpb: 'unbanres', ok: false, why: '이 폰에 관리자 도장이 없어요' }); return; }
      const id = /^[A-Z2-9]{6}$/.test(String(d.id || '').toUpperCase()) ? String(d.id).toUpperCase() : PID;
      try {
        const now = Date.now();
        if (id === PID) {   // 내 폰: regKick 은 자기 자신을 막아서, 직접 도장을 찍어 풀어요
          const sig = await SG.sign(sgMsg('k', PID, 0, now, ''));
          if (!sig) { post({ tpb: 'unbanres', ok: false, why: '도장을 찍지 못했어요' }); return; }
          PEN.kb = 0; PEN.ku = now; PEN.kr = ''; PEN.ks = sig; penSave();
          REG[PID] = regSelf(); regChg.add(PID); regSave(); regFlush(); cldSoon();
          kickCheck(); const ov = document.querySelector('.kickov'); if (ov) ov.remove();
        } else { regKick(id, 0); }   // 다른 아이디: 원래 기능
        post({ tpb: 'unbanres', ok: true, id });
      } catch (e) { post({ tpb: 'unbanres', ok: false, why: '문제가 생겼어요' }); }
      return;
    }
    // 어드민 패널: 볼파틱 2 개발자 우편함 버튼으로만 열어요 (개발자 계정 + 도장 있는 폰)
    if (d.tpb === 'admin') {
      if (!ME || !ME.dev) return;
      if (!sgHave()) { netToast('이 폰에 관리자 도장이 없어요'); return; }
      ADM_OK = true; const w = document.querySelector('.adm');
      if (w && w._expand && w.classList.contains('min')) w._expand(true); else openAdmin();
      return;
    }
    if (d.tpb === 'ui') {   // 볼파틱 메뉴에서 누른 버튼 열기
      const id = String(d.id || '');
      if (id === 'pnbtn') { const b = document.getElementById('pnbtn'); if (b) b.click(); }
      else if (UI_IDS.includes(id)) { uiOpenT = 0; uiOpen(id); }
      setTimeout(tick, 300); return;
    }
    if (d.tpb === 'sync') { try { cldSync(false); } catch (_) { } return; }
    // 볼파틱 1 기록 가져오기: 아이디 + 옮기기 코드(= 그 계정 비밀번호)로 로그인 → 이 폰이 그 아이디가 됨
    if (d.tpb === 'v1in') {
      const id = String(d.id || '').toUpperCase().replace(/[^A-Z0-9]/g, ''), raw = String(d.code || '').trim(), code = raw.toUpperCase().replace(/[\s-]/g, '');
      const pw = /^[A-Z2-9]{10}$/.test(code) ? code : raw;   // 옮기기 코드(10자리)는 대소문자·띄어쓰기 상관없이, 원래 비밀번호는 그대로
      let why = '';
      if (!FRID.test(id)) why = '아이디 6자리를 넣어 주세요';
      else if (!pw) why = '옮기기 코드를 넣어 주세요';
      else if (NET.match || NET.room || NET.state !== 'idle') why = '경기·방·매칭 중에는 가져올 수 없어요';
      if (!why) { why = await accLogin(id, pw); if (why && pw !== raw && /틀렸/.test(why)) why = await accLogin(id, raw); }
      let name = ''; if (!why) try { name = localStorage.getItem('bftNick') || ''; } catch (_) { }
      post({ tpb: 'v1res', ok: !why, why, name, id });
      if (!why && id !== PID) setTimeout(() => location.reload(), 400);
      return;
    }
    // 버그 제보 올리기 (누구나): 30일 보관 · 저장소에는 60개까지
    if (d.tpb === 'bug') {
      const x = { i: 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), p: PID, h: String(d.h || '').slice(0, 24), n: String(d.n || '').slice(0, 30), m: String(d.m || '').slice(0, 300), t: Date.now(), x: Date.now() + 30 * 864e5 };
      const why = await cldEdit('tb', L => { L.push(x); }, 60);
      post({ tpb: 'bugsent', id: d.id, ok: !why, why, i: x.i }); return;
    }
    // 개발자: 승인(관리자 도장) · 지우기
    if (d.tpb === 'bugok' || d.tpb === 'bugdel') {
      let why = d.tpb === 'bugok' ? needSg() : '';
      if (!why) {
        let sig = null; const v = Math.max(1, Math.min(1000, d.v | 0));
        if (d.tpb === 'bugok') { const t = TB.find(x => x.i === d.i); if (!t) why = '제보를 찾을 수 없어요'; else { try { sig = await SG.sign(sgMsg('tb', t.i, t.p, v)); } catch (_) { } if (!sig) why = '도장을 찍지 못했어요'; } }
        if (!why) why = await cldEdit('tb', L => { const j = L.findIndex(x => x && x.i === d.i); if (j < 0) return '이미 지워진 제보예요'; if (d.tpb === 'bugdel') L.splice(j, 1); else L[j].ok = { v, s: sig }; }, 60);
      }
      post({ tpb: 'bugdone', i: d.i, ok: !why, why }); return;
    }
    // 개발자 편지: 볼파이트 우편함 (관리자 편지와 똑같이 도장을 찍어서)
    if (d.tpb === 'letter') {
      let why = needSg();
      const h = String(d.h || '').trim().slice(0, 30), bd = String(d.b || '').replace(/\r/g, '').trim().slice(0, 300);
      if (!why && !h) why = '제목을 넣어 주세요';
      let to = '*';
      if (!why && d.to === 'in') to = '@in';
      else if (!why && d.to === 'ids') { const L = String(d.ids || '').toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean); if (!L.length) why = '받을 사람 아이디를 넣어 주세요'; else if (L.some(x => !/^[A-Z2-9]{6}$/.test(x))) why = '아이디는 6자리예요 (영어 대문자·숫자)'; else to = [...new Set(L)].slice(0, 50).join(','); }
      if (!why) {
        const t = Date.now(), days = Math.max(1, Math.min(365, d.days | 0 || 30)), m = { i: 'm' + t.toString(36) + Math.random().toString(36).slice(2, 6), t, x: t + days * 864e5, to, h, b: bd };
        const v = Math.max(0, Math.min(BL_MAX, d.v | 0)); if (v > 0) m.v = v;
        let sig = null; try { sig = await SG.sign(sgMsg(...mlSig(m))); } catch (_) { }
        if (!sig) why = '도장을 찍지 못했어요';
        else { m.s = sig; why = await cldEdit('ml', L => { L.push(m); }, 100); if (!why) try { mlConfirm(m, 2); } catch (_) { } }
      }
      post({ tpb: 'lettersent', ok: !why, why }); return;
    }
    // 관리자 도장 넣기 (개발자 폰에 한 번)
    if (d.tpb === 'sgset') {
      let ok = false; try { ok = !!(SG.set && SG.set(String(d.code || '').trim()) && await SG.test()); if (!ok) SG.clear(); } catch (_) { ok = false; }
      post({ tpb: 'sgres', ok }); tick(); return;
    }
  }
  post({ tpb: 'ready' });
})();
