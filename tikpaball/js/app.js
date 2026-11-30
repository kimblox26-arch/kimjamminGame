'use strict';
// ===== 로딩 / 로그인 / 메인(랭킹·영상·홈·프로필) / 프로필 편집 =====
function seed() {
  // 예전 버전의 AI 상대 정리
  Object.keys(D.users).filter(id => id.startsWith('bot_')).forEach(id => { D.users[id] = undefined; });
  for (const id in D.users) if (!D.users[id]) Reflect.deleteProperty(D.users, id);
  for (const id in D.skills) if (String(D.skills[id].owner).startsWith('bot_')) Reflect.deleteProperty(D.skills, id);
  if (!D.users[DEV_UID]) {
    D.users[DEV_UID] = { uid: DEV_UID, handle: DEV_HANDLE, nick: 'ball_fight_tiktok_2', email: '', age: 0, avatar: '', banner: null, bio: '', coins: 0, wins: 0, losses: 0, subs: [], following: [], equipped: [], created: Date.now() };
  }
  const dv = D.users[DEV_UID]; dv.dev = true; dv.verified = true; dv.banned = false; dv.handle = DEV_HANDLE; if (!dv.nick || dv.nick === '초록모자' || dv.nick === 'ball_fight_ball_2') dv.nick = 'ball_fight_tiktok_2'; // 예전 개발자 이름 → ball_fight_tiktok_2
  if (dv.avatar === 'assets/greencap.jpg') dv.avatar = ''; if (dv.banner && dv.banner.kind === 'url') dv.banner = null; if (String(dv.bio || '').startsWith('팔로워 10만')) dv.bio = '';
  if (!NET.ok) { D.users[DEV_UID].pw = DEV_HASH; save('users', 'skills'); }
}

// 로고: 글자는 하나씩 튀어나오고, 마지막 숫자는 초록 배지 ('볼파틱 2')
function logoHTML(d0 = 0) {
  const m = /^(.*?)\s*(\d+)$/.exec(T), w = m ? m[1] : T, n = m ? m[2] : '';
  return [...w].map((c, i) => `<span style="--d:${d0 + i * .06}s">${c === ' ' ? '&nbsp;' : esc(c)}</span>`).join('') + (n ? `<span class="lg-2" style="--d:${d0 + w.length * .06 + .1}s">${esc(n)}</span>` : '');
}

// --- 로딩 ---
screen('loading', el => {
  el.innerHTML = `<div class="load"><canvas class="load-cv"></canvas>
    <h1 class="logo">${logoHTML(.55)}</h1>
    <div class="load-info"><div class="load-bar"><i></i></div><div class="load-row"><span class="load-tip">불러오는 중</span><span class="load-pct">0%</span></div></div>
    <div class="welcome"></div><button class="btn-start">${ic('play', 20)} 플레이</button></div>`;
  const bar = $('.load-bar i', el), pct = $('.load-pct', el), tip = $('.load-tip', el); let prog = 0, target = 5; const t0 = performance.now();
  const stopAnim = boxAnim($('.load-cv', el), { fill: () => prog / 100 });
  const iv = setInterval(() => { prog = Math.min(target, prog + Math.max(.4, (target - prog) * .1)); bar.style.width = prog + '%'; pct.textContent = Math.floor(prog) + '%'; if (prog >= 100) { clearInterval(iv); done(); } }, 30);
  const stepTo = (t, s) => { target = t; tip.textContent = s; };
  (async () => {
    try {
      applySettings();
      stepTo(25, '저장소 여는 중'); await withTimeout(IDB.open(), 3000);
      stepTo(45, '글꼴 불러오는 중'); await withTimeout(document.fonts && document.fonts.ready, 1500);
      stepTo(70, '온라인에 연결하는 중'); await connectNet(8000);
      stepTo(88, '실시간 대결 연결하는 중'); await withTimeout(LIVE.init(), 6000);
      seed();
    } catch (e) { }
    await new Promise(r => setTimeout(r, Math.max(0, 1800 - (performance.now() - t0))));
    stepTo(100, NET.ok ? '온라인 연결됨' : '준비 완료');
  })();
  function done() {
    el.querySelector('.load').classList.add('loaded');
    const w = $('.welcome', el), txt = `'${T}'에 오신 것을 환영합니다`;
    w.innerHTML = [...txt].map((c, i) => `<span style="--d:${i * .035}s">${c === ' ' ? '&nbsp;' : esc(c)}</span>`).join('');
    setTimeout(() => $('.btn-start', el).classList.add('show'), txt.length * 35 + 300);
    // 시작하면 항상 로그인·회원가입 화면으로
    $('.btn-start', el).onclick = () => { AUD.o(); applySettings(); const u = me(); if (u && !u.banned) { LIVE.hello(u); return reset('main', { tab: 'home', welcome: true }, 'portal'); } setSession(null); go('auth', {}, 'zoom'); };
  }
  el._leave = () => { clearInterval(iv); stopAnim(); };
});

const floatBalls = () => `<div class="float-balls">${Array.from({ length: 7 }, (_, i) => `<i style="--x:${rnd(5, 90)}%;--s:${rint(30, 80)}px;--d:${rnd(0, 6)}s;--t:${rnd(7, 13)}s;--c:${pick(['#25F4EE', '#FE2C55', '#FFD700', '#7CFF6B', '#b46bff'])}"></i>`).join('')}</div>`;
screen('auth', el => {
  el.innerHTML = `<div class="auth">${floatBalls()}<h1 class="logo sm au-logo">${logoHTML()}</h1><p class="muted">틱톡 프로필로 싸우는 공 배틀</p><div class="au-arena"><canvas></canvas></div>
    <div class="auth-btns"><button class="btn-main" data-go="login">${ic('user', 20)} 로그인</button><button class="btn-sec" data-go="signup">${ic('plus', 20)} 회원가입</button>
    <div class="or"><span>또는</span></div><div class="g-btn-box"></div></div></div>`;
  $$('[data-go]', el).forEach(b => b.onclick = () => go(b.dataset.go));
  googleButton($('.g-btn-box', el));
  el._leave = arenaAnim($('.au-arena canvas', el), ballPics(3), .13);
});
async function quickLogin() {
  try {
    const snap = await NET.db.collection('data/users/' + NET.cid).get();
    const accts = snap.docs.map(d => ({ uid: d.id, pv: d.data() })).filter(a => D.users[a.uid] && !D.users[a.uid].banned);
    if (!accts.length) return toast('이 계정으로 만든 게임 아이디가 없어요. 먼저 회원가입을 해주세요');
    const pickA = a => { Object.assign(D.users[a.uid], a.pv); enter(D.users[a.uid]); };
    if (accts.length === 1) return pickA(accts[0]);
    sheet('어떤 아이디로 들어갈까요?', accts.map(a => ({ label: '@' + esc(D.users[a.uid].handle), fn: () => pickA(a) })));
  } catch (e) { toast('간편 로그인을 할 수 없어요'); }
}
function googleButton(box) {
  // claude.ai 게임 페이지에서는 구글 로그인 스크립트를 불러올 수 없어서, 지금 로그인한 계정으로 바로 들어가요
  if (NET.ok && NET.cid) { box.innerHTML = `<button class="btn-google">${ic('user', 20)} 지금 계정으로 간편 로그인</button>`; $('button', box).onclick = quickLogin; return; }
  const id = BB_CONFIG.GOOGLE_CLIENT_ID;
  box.innerHTML = `<button class="btn-google">${ic('google', 20)} Google 계정으로 로그인</button>`;
  if (!id) { $('button', box).onclick = () => toast('구글 로그인은 js/config.js 에 GOOGLE_CLIENT_ID 를 넣으면 켜져요'); return; }
  loadScript('https://accounts.google.com/gsi/client').then(() => {
    google.accounts.id.initialize({ client_id: id, callback: r => onGoogle(r.credential) });
    box.innerHTML = ''; google.accounts.id.renderButton(box, { theme: 'filled_black', size: 'large', shape: 'pill', text: 'signin_with', width: 280 });
  }).catch(() => { $('button', box).onclick = () => toast('구글 로그인을 불러오지 못했어요'); });
}
function onGoogle(cred) {
  try {
    const b = cred.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'), pl = JSON.parse(decodeURIComponent(escape(atob(b))));
    const u = Object.values(D.users).find(x => x.google === pl.sub || (pl.email && x.email === pl.email));
    if (u) { if (u.banned) return toast('밴된 계정이에요'); u.google = pl.sub; save('users'); return enter(u); }
    toast('처음이시네요! 첫 화면에서 회원가입을 먼저 해주세요');
    reset('auth', {}, 'fade');
  } catch (e) { toast('구글 로그인에 실패했어요'); }
}
// 볼파이트 계정 열쇠: 로그인·가입·비밀번호 변경 때 입력한 비밀번호로 만들어서 이 기기에만 저장
async function setFightKey(uid, pw) { const m = LS.get('fks', {}); m[uid] = await sha(uid + ':fight:' + pw); LS.set('fks', m); }
function enter(u) { setSession(u.uid); LIVE.hello(u); AUD.sfx('enter'); reset('main', { tab: 'home', welcome: true }, 'portal'); }
function welcomeFx(root) { // 로그인하고 메인화면에 들어갈 때
  const u = me(), cols = ['#FE2C55', '#25F4EE', '#ffd43b', '#51cf66', '#7048e8'];
  const fx = h(`<div class="wfx"><div class="wfx-c"><div class="wfx-ring"></div><div class="wfx-ring r2"></div><div class="wfx-dots">${Array.from({ length: 18 }, (_, i) => `<i style="--a:${i * 20}deg;--c:${cols[i % 5]};--d:${.15 + (i % 3) * .05}s"></i>`).join('')}</div>${avImg(u, 'wfx-av')}</div><b class="wfx-t">${esc(u.nick)}님 환영해요</b><small class="wfx-s">@${esc(u.handle)}</small></div>`);
  root.appendChild(fx); setTimeout(() => fx.classList.add('out'), 1500); setTimeout(() => fx.remove(), 2100);
}

screen('login', el => {
  el.innerHTML = `<div class="auth form">${floatBalls()}<div class="hdr clear"><button class="icon-btn" data-back>${ic('back')}</button><h2>로그인</h2><span></span></div>
    <div class="auth-card"><label class="lbl">아이디 (틱톡 아이디)</label><input class="inp" id="li-h" placeholder="틱톡 아이디" autocomplete="username" autocapitalize="off">
    <label class="lbl">비밀번호</label><input class="inp" id="li-p" type="password" autocomplete="current-password"><div class="err" id="li-e"></div>
    <button class="btn-main w100" id="li-go">로그인</button><div class="or"><span>또는</span></div><div class="g-btn-box"></div></div></div>`;
  googleButton($('.g-btn-box', el));
  const doIt = async () => {
    const e = $('#li-e', el), hv = $('#li-h', el).value.trim(), u = byHandle(hv) || (['ballfighttiktok2', 'ballfightball2'].includes(hv.toLowerCase().replace(/[._@]/g, '')) ? D.users[DEV_UID] : null);
    if (!u) return e.textContent = '없는 아이디예요';
    const hash = await sha(u.uid + ':' + $('#li-p', el).value);
    if (u.uid === DEV_UID) { if (hash !== DEV_HASH) return e.textContent = '비밀번호가 틀렸어요'; }
    else if (NET.ok) { const pv = await getPriv(u.uid); if (!pv) return e.textContent = '이 Claude 계정에서 만든 아이디가 아니에요'; if (hash !== pv.pw) return e.textContent = '비밀번호가 틀렸어요'; Object.assign(u, pv); }
    else if (hash !== u.pw) return e.textContent = '비밀번호가 틀렸어요';
    if (u.banned) return e.textContent = '밴된 계정이에요';
    await setFightKey(u.uid, $('#li-p', el).value);
    enter(u);
  };
  $('#li-go', el).onclick = doIt; $('#li-p', el).onkeydown = e => { if (e.key === 'Enter') doIt(); };
});

screen('signup', (el, p) => {
  const g = p.google || {};
  el.innerHTML = `<div class="auth form">${floatBalls()}<div class="hdr clear"><button class="icon-btn" data-back>${ic('back')}</button><h2>회원가입</h2><span></span></div>
    <div class="auth-card scroll-y">
    <label class="lbl">나이</label><input class="inp" id="su-a" type="number" min="1" max="120" inputmode="numeric">
    <label class="lbl">이메일</label><input class="inp" id="su-e" type="email" value="${esc(g.email || '')}" autocomplete="email">
    <label class="lbl">비밀번호 <small class="muted">6자 이상</small></label><input class="inp" id="su-p" type="password" autocomplete="new-password">
    <label class="lbl">아이디 <small class="muted">본인 틱톡 아이디와 똑같이!</small></label><div class="at-inp"><span>@</span><input class="inp" id="su-h" autocapitalize="off" placeholder="tiktok_id"></div><div class="hint" id="su-hh"></div>
    <label class="lbl">닉네임</label><input class="inp" id="su-n" maxlength="30">
    <div class="err" id="su-err"></div><button class="btn-main w100" id="su-go">가입하기</button></div></div>`;
  const hh = $('#su-hh', el);
  $('#su-h', el).oninput = e => { const v = e.target.value.trim(); const er = v ? handleErr(v) : ''; hh.textContent = v ? (er || `사용 가능해요 · tiktok.com/@${v}`) : ''; hh.className = 'hint ' + (er ? 'bad' : 'good'); };
  $('#su-go', el).onclick = async () => {
    const age = +$('#su-a', el).value, email = $('#su-e', el).value.trim(), pw = $('#su-p', el).value, hd = $('#su-h', el).value.trim().replace(/^@/, ''), nick = $('#su-n', el).value.trim(), err = $('#su-err', el);
    if (!age || age < 1 || age > 120) return err.textContent = '나이를 확인해주세요';
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return err.textContent = '이메일을 확인해주세요';
    if (Object.values(D.users).some(u => u.email && u.email.toLowerCase() === email.toLowerCase())) return err.textContent = '이미 가입된 이메일이에요';
    if (pw.length < 6) return err.textContent = '비밀번호는 6자 이상이어야 해요';
    const he = handleErr(hd); if (he) return err.textContent = he;
    if (!nick) return err.textContent = '닉네임을 입력해주세요';
    const uid = 'u_' + uid6(), priv = { age, email, pw: await sha(uid + ':' + pw) }; if (g.sub) priv.google = g.sub;
    const u = newUser({ uid, handle: hd, nick, ...priv }); setPriv(uid, priv); await setFightKey(uid, pw);
    if (g.pic) fetchAvatar(g.pic, u);
    enter(u);
  };
});
async function fetchAvatar(url, u, notify) {
  try {
    const r = await fetch(url); if (!r.ok) throw 0; const b = await r.blob(); if (!b.type.startsWith('image')) throw 0;
    u.avatar = await squareData(URL.createObjectURL(b)); save('users'); if (notify) { toast('프로필 사진을 불러왔어요'); refresh(); }
  } catch (e) { if (notify) toast('사진을 불러오지 못했어요. 직접 올려주세요'); }
}
function squareData(src, n = 200) {
  return new Promise((res, rej) => {
    const i = new Image(); i.crossOrigin = 'anonymous';
    i.onload = () => { const c = document.createElement('canvas'); c.width = c.height = n; const s = Math.min(i.width, i.height); c.getContext('2d').drawImage(i, (i.width - s) / 2, (i.height - s) / 2, s, s, 0, 0, n, n); res(c.toDataURL('image/jpeg', .85)); };
    i.onerror = rej; i.src = src;
  });
}

// --- 메인 (하단 목록) ---
const TABS = [['rank', '랭킹', 'trophy'], ['feed', '영상', 'clapper'], ['create', '', 'plus'], ['home', '홈', 'home'], ['profile', '프로필', 'user']];
const TAB_R = {};
screen('main', (el, p) => {
  el.innerHTML = `<div class="tab-content"></div><nav class="tabbar">${TABS.map(([k, l, i]) => k === 'create' ? `<button class="tb-create" data-t="create"><span>${ic('plus', 26)}</span></button>` : `<button class="tb tb-${k}" data-t="${k}">${ic(i, 24)}<small>${l}</small></button>`).join('')}<i class="tb-ind"></i></nav>`;
  $$('.tabbar button', el).forEach(b => b.onclick = () => b.dataset.t === 'create' ? go('create', {}, 'up') : switchTab(el, b.dataset.t));
  el._leave = () => { const pg = $('.page:last-child', el); pg && pg._leave && pg._leave(); };
  switchTab(el, p.tab || 'home', true);
  if (p.welcome) { delete p.welcome; welcomeFx(el); }
  setTimeout(() => { if (me()) fightHost(true); }, 2500);
  const pv = LS.get('v1pending', null); if (pv && me() && !me().v1) setTimeout(() => v1Import(pv), 900);
});
// 볼파틱 1 기록 가져오기: 볼파틱 1 안내 창에 나온 아이디 + 옮기기 코드
function v1Import(pre = {}) {
  const u = me(); if (!u) return;
  const m = modal(`<h3 class="m-title">${ic('upload')} 볼파틱 1 기록 가져오기</h3>
    <p class="m-sub">볼파틱 1을 열면 나오는 안내 창의 <b>아이디</b>와 <b>옮기기 코드</b>를 넣어 주세요. 볼파틱 1에서 쓰던 비밀번호를 넣어도 돼요.</p>
    <label class="lbl">아이디 (6자리)</label><input class="inp" id="v1-id" maxlength="6" autocapitalize="characters" autocomplete="off" value="${esc(pre.id || '')}" placeholder="예: HT424P">
    <label class="lbl">옮기기 코드</label><input class="inp" id="v1-c" maxlength="24" autocapitalize="characters" autocomplete="off" value="${esc(pre.code || '')}" placeholder="10자리 코드">
    <div class="err" id="v1-e"></div>
    <div class="row2"><button class="btn-ghost" data-c>취소</button><button class="btn-main" id="v1-go">가져오기</button></div>
    <p class="muted sm">이름·전적·많이 쓴 캐릭터·볼·상점·업적·해금·친구·랭킹 기록이 옮겨져요. (1대1 대화 기록은 안 옮겨져요)</p>`);
  $('[data-c]', m).onclick = () => { LS.set('v1pending', null); m.close(); };
  $('#v1-go', m).onclick = async () => {
    const e = $('#v1-e', m), b = $('#v1-go', m), id = $('#v1-id', m).value.trim(), code = $('#v1-c', m).value.trim();
    if (!/^[A-Za-z2-9]{6}$/.test(id)) return e.textContent = '아이디 6자리를 넣어 주세요';
    if (!code) return e.textContent = '옮기기 코드를 넣어 주세요';
    b.disabled = true; b.textContent = '가져오는 중...'; e.textContent = '';
    const r = await fightAsk({ tpb: 'v1in', id, code }, 'v1res', 30000);
    b.disabled = false; b.textContent = '가져오기';
    if (!r || !r.ok) return e.textContent = (r && r.why) || '볼파이트 서버에 연결하지 못했어요. 잠시 뒤 다시 해 주세요';
    const nm = String(r.name || '').trim();
    u.v1 = r.id; if (nm) u.nick = nm.slice(0, 30);   // 볼파틱 1 이름을 그대로 (채팅·랭킹 이름)
    save('users'); LS.set('v1pending', null); FIGHT.ready = false; m.close();
    AUD.sfx('tada'); toast('볼파틱 1 기록을 가져왔어요!'); refresh();
  };
}
function switchTab(el, t, first) {
  if (el._tab === t && !first) return;
  const pi = TABS.findIndex(x => x[0] === el._tab), ni = TABS.findIndex(x => x[0] === t), tc = $('.tab-content', el), old = tc.lastElementChild;
  if (old && old._leave) old._leave();
  const page = h(`<div class="page page-${t}"></div>`); tc.appendChild(page);
  el._tab = t; el._p.tab = t; TAB_R[t](page);
  if (old) { if (!first) { const r = ni > pi; old.style.animation = `${r ? 'tabOutL' : 'tabOutR'} .35s forwards`; page.style.animation = `${r ? 'tabInR' : 'tabInL'} .35s`; setTimeout(() => old.remove(), 350); } else old.remove(); }
  $$('.tabbar button', el).forEach(b => b.classList.toggle('on', b.dataset.t === t));
  $('.tabbar', el).classList.toggle('light', t === 'profile');
  requestAnimationFrame(() => { const b = $(`.tabbar [data-t="${t}"]`, el), ind = $('.tb-ind', el); if (b && ind) ind.style.transform = `translateX(${b.offsetLeft + b.offsetWidth / 2 - 14}px)`; });
}

// 홈 = 메인 화면 (볼파이트처럼: 흰 바탕 · 검은 테두리 · 각진 버튼)
TAB_R.home = page => {
  const u = me(), recs = D.recs.filter(r => r.uid === u.uid).slice(0, 4);
  const games = (u.wins || 0) + (u.losses || 0), rate = games ? Math.round(u.wins / games * 100) + '%' : '-';
  page.innerHTML = `<div class="hm2">
    <div class="hm2-top"><button class="hm2-me" data-prof>${avImg(u, 'hm2-av')}<span class="hm2-who"><b>${nameHTML(u)}</b><small>@${esc(u.handle)}</small></span></button>
      <span class="bf-pill" title="코인">${COIN}<b>${coinText(u)}</b></span>
      <button class="hm2-ic hm2-mail" data-fxmail aria-label="우편함">${ic('mail', 24)}<em hidden></em></button>
      ${isDev(u) ? `<button class="hm2-ic" data-mail aria-label="개발자 우편함">${ic('bug', 24)}${unreadMail() ? '<em class="hm2-dot"></em>' : ''}</button>` : ''}
      <button class="hm2-ic" data-set aria-label="설정">${ic('sliders', 24)}</button></div>
    <h1 class="hm2-logo">${logoHTML()}</h1>
    <div class="hm2-arena"><canvas class="hm2-cv"></canvas><span class="hm2-mode">메인</span><span class="hm2-on"><i></i><b>${FIGHT.live ? FIGHT.live.n : '-'}</b>명 접속 중</span></div>
    <div class="hm2-btns"><button class="bf-start" id="hm-fight">볼파이트 ${ic('play', 18)}</button><button class="bf-gray" id="hm-play">실시간 대결</button></div>
    <div class="bf-sec">볼파이트 플레이 중</div>
    <div class="hm2-play"></div>
    <div class="bf-sec">내 전적</div>
    <div class="bf-grid4"><div><b>${games}</b><small>판</small></div><div><b>${u.wins || 0}</b><small>승</small></div><div><b>${u.losses || 0}</b><small>패</small></div><div><b>${rate}</b><small>승률</small></div></div>
    <div class="bf-rows"><div class="bf-row"><span>볼파이트</span><b>${u.fights || 0}판</b></div></div>
    ${u.v1 ? `<div class="v1-ok">${ic('check', 16)} 볼파틱 1 기록을 가져왔어요 <small>아이디 ${esc(u.v1)}</small></div>` : `<button class="bf-box v1-btn" data-v1>${ic('upload', 22)}<b>볼파틱 1 기록 가져오기</b><small>아이디와 옮기기 코드를 넣으면 전적·볼·랭킹이 그대로 와요</small></button>`}
    ${recs.length ? `<div class="bf-sec">최근 대결 <button class="bf-mini" data-more>전체 보기</button></div><div class="hm2-recs">${recs.map(r => { const o = D.users[r.opp]; return `<button class="hm2-rec" data-rec="${r.id}"><img src="${r.thumb}" alt=""><span class="wl ${r.win ? 'w' : 'l'}">${r.win ? '승' : '패'}</span><small>${r.practice ? 'AI 연습' : 'vs ' + esc(o ? o.nick : '?')}</small></button>`; }).join('')}</div>` : ''}
    <div class="hm2-foot"><span>내 아이디 ${esc(u.handle)}</span><span>${esc(T)}</span></div>
  </div>`;
  const stopAnim = arenaAnim($('.hm2-cv', page), ballPics(4));
  const onFx = () => renderPlaying(page); onFx();
  document.addEventListener('fxlive', onFx);
  page._leave = () => { stopAnim(); document.removeEventListener('fxlive', onFx); };
  $('[data-prof]', page).onclick = () => switchTab(page.closest('.screen'), 'profile');
  $('[data-set]', page).onclick = () => go('settings');
  const mb = $('[data-mail]', page); if (mb) mb.onclick = () => go('mailbox');
  $('[data-fxmail]', page).onclick = () => { go('fight', {}, 'zoom'); setTimeout(() => fightPost({ tpb: 'mail' }), 400); };
  const v1b = $('[data-v1]', page); if (v1b) v1b.onclick = () => v1Import();
  $('#hm-play', page).onclick = () => go('match', {}, 'zoom');
  $('#hm-fight', page).onclick = () => go('fight', {}, 'zoom');
  const more = $('[data-more]', page); if (more) more.onclick = () => { page.closest('.screen')._p.pt = 'recs'; switchTab(page.closest('.screen'), 'profile'); };
  $$('[data-rec]', page).forEach(b => b.onclick = () => { const r = D.recs.find(z => z.id === b.dataset.rec); if (r) go('upload', { key: r.key, kind: 'video' }); });
};
// 메인 화면 경기장: 검은 테두리 상자 안에서 프로필 공들이 튀어요 (볼파이트 경기장처럼)
// 경기장에 띄울 볼 그림 n개 (무작위)
function ballPics(n) {
  const L = BALLS.filter(b => b.img).sort(() => Math.random() - .5).slice(0, n);
  return L.map(b => ({ src: b.img, c: b.color }));
}
function arenaAnim(cv, pics, rr = .085) {
  const x = cv.getContext('2d'), DPR = Math.min(2, window.devicePixelRatio || 1); let W = 0, raf = 0, last = performance.now();
  const cols = ['#3b82f6', '#ef4444', '#22a447', '#f59e0b'];
  const balls = pics.slice(0, 4).map((q, i) => {
    const im = new Image(); im.src = q.src;
    return { im, c: q.c || cols[i], x: .25 + .5 * (i % 2), y: .3 + .4 * (i >> 1), vx: (i % 2 ? -1 : 1) * (.32 + i * .04), vy: (i >> 1 ? -1 : 1) * (.27 + i * .03), s: 1 };
  });
  if (balls.length < 2) balls.push({ im: null, c: cols[1], x: .7, y: .65, vx: -.3, vy: -.36, s: 1 });
  const f = now => {
    const dt = Math.min(.033, (now - last) / 1000); last = now;
    const w = cv.clientWidth; if (w && w !== W) { W = w; cv.width = cv.height = Math.round(w * DPR); }
    if (!W) { raf = requestAnimationFrame(f); return; }
    const S = cv.width, r = rr; x.clearRect(0, 0, S, S);
    for (const b of balls) {
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.x < r) { b.x = r; b.vx = Math.abs(b.vx); b.s = .8; } else if (b.x > 1 - r) { b.x = 1 - r; b.vx = -Math.abs(b.vx); b.s = .8; }
      if (b.y < r) { b.y = r; b.vy = Math.abs(b.vy); b.s = .8; } else if (b.y > 1 - r) { b.y = 1 - r; b.vy = -Math.abs(b.vy); b.s = .8; }
      b.s += (1 - b.s) * .2;
    }
    for (let i = 0; i < balls.length; i++) for (let j = i + 1; j < balls.length; j++) {
      const a = balls[i], c = balls[j], dx = c.x - a.x, dy = c.y - a.y, d = Math.hypot(dx, dy);
      if (d < r * 2 && d > 0) { const nx = dx / d, ny = dy / d, va = a.vx * nx + a.vy * ny, vc = c.vx * nx + c.vy * ny; if (va - vc > 0) { a.vx += (vc - va) * nx; a.vy += (vc - va) * ny; c.vx += (va - vc) * nx; c.vy += (va - vc) * ny; a.s = c.s = .85; } }
    }
    for (const b of balls) {
      const R = r * S * b.s; x.save(); x.translate(b.x * S, b.y * S);
      x.beginPath(); x.arc(0, 0, R, 0, 7); x.fillStyle = '#fff'; x.fill(); x.save(); x.clip();
      if (b.im && b.im.complete && b.im.naturalWidth) x.drawImage(b.im, -R, -R, R * 2, R * 2);
      x.restore(); x.lineWidth = Math.max(2, S * .012); x.strokeStyle = b.c; x.stroke(); x.restore();
    }
    raf = requestAnimationFrame(f);
  };
  raf = requestAnimationFrame(f);
  return () => cancelAnimationFrame(raf);
}

// 랭킹: 빈 자리는 '없음'
TAB_R.rank = page => {
  const u = me(), white = avatarSrc({});
  page._rs = page._rs || 'tpb';
  const seg = () => $('.pg-title', page).insertAdjacentHTML('afterend', `<div class="seg2 rk-seg"><button data-rs="tpb" class="${page._rs === 'tpb' ? 'on' : ''}">${esc(T)}</button><button data-rs="fx" class="${page._rs === 'fx' ? 'on' : ''}">볼파이트 온라인</button></div>`);
  let fxSig = '';
  const render = () => { if (page._rs === 'fx') { fxSig = JSON.stringify(FIGHT.live && FIGHT.live.rank); renderFxRank(page); } else renderTpb(); seg(); };
  const renderTpb = () => {
    const list = Object.values(D.users).filter(x => !x.banned).sort((a, b) => b.wins - a.wins || b.coins - a.coins);
    const st = x => `<span class="rk-st">${x.wins}승 <i>·</i> ${COIN}${coinText(x)}</span>`;
    const ban = x => isDev(u) && x.uid !== u.uid ? `<button class="mini-ban" data-ban="${esc(x.handle)}">${ic('ban', 12)} 밴</button>` : '';
    const pd = (x, cls, pos, d) => `<div class="pd ${cls} ${x ? '' : 'none'}" ${x ? `data-u="${x.uid}"` : ''} style="--d:${d}s">${pos === 1 ? `<span class="crown">${ic('crown', 30)}</span>` : ''}
      <div class="pd-av"><img src="${x ? avatarSrc(x) : white}" alt=""><span class="pd-n">${pos}</span></div>
      <div class="pd-name">${x ? nameHTML(x) : '없음'}</div><small>${x ? '@' + esc(x.handle) : '&nbsp;'}</small>${x ? st(x) : '<span class="rk-st">&nbsp;</span>'}${x ? ban(x) : ''}<div class="pd-base">${pos}</div></div>`;
    const rows = [];
    for (let i = 3; i < Math.max(10, list.length); i++) {
      const x = list[i];
      rows.push(x ? `<div class="rk ${x.uid === u.uid ? 'me' : ''}" data-u="${x.uid}"><span class="rk-n">${i + 1}</span>${avImg(x, 'av-xs')}<div class="rk-nm"><div>${nameHTML(x)}</div><small>@${esc(x.handle)}</small></div>${st(x)}${ban(x)}</div>`
        : `<div class="rk none"><span class="rk-n">${i + 1}</span><img class="av-xs" src="${white}" alt=""><div class="rk-nm"><div class="muted">없음</div></div></div>`);
    }
    page.innerHTML = `<div class="rank"><h1 class="pg-title">${ic('trophy', 24)} 랭킹</h1><div class="podium">${pd(list[1], 'silver', 2, .2)}${pd(list[0], 'gold', 1, 0)}${pd(list[2], 'bronze', 3, .4)}</div><div class="rk-list">${rows.join('')}</div></div>`;
  };
  page.onclick = e => {
    const s = e.target.closest('[data-rs]'); if (s) { page._rs = s.dataset.rs; return render(); }
    if (e.target.closest('[data-fxgo]')) return go('fight', {}, 'zoom');
    const b = e.target.closest('[data-ban]'); if (b) return banModal(b.dataset.ban, render);
    const r = e.target.closest('[data-u]'); if (r && r.dataset.u !== u.uid) go('user', { uid: r.dataset.u });
  };
  render();
  const live = () => { if (page.isConnected) render(); else document.removeEventListener('netchange', live); };
  document.addEventListener('netchange', live);
  const fx = () => { if (!page.isConnected) return document.removeEventListener('fxlive', fx); if (page._rs === 'fx' && JSON.stringify(FIGHT.live && FIGHT.live.rank) !== fxSig) render(); };
  document.addEventListener('fxlive', fx);
};
// 볼파이트 온라인 랭킹: 볼파이트 전체 채팅에 나온 사람들의 온라인 전적
function renderFxRank(page) {
  const L = (FIGHT.live && FIGHT.live.rank) || [];
  const badge = x => x.dev ? `${BADGE}<span class="devtag">개발자</span>` : '';
  const row = (x, i) => `<div class="rk fx ${x.me ? 'me' : ''} ${i < 3 ? 'top t' + (i + 1) : ''}"><span class="rk-n">${i + 1}</span><span class="fx-av"></span><div class="rk-nm"><div><span class="nm">${esc(x.n)}</span>${badge(x)}${x.me ? '<em class="fx-me">나</em>' : ''}</div><small>${x.w + x.l}판 · 승률 ${x.w + x.l ? Math.round(x.w / (x.w + x.l) * 100) + '%' : '-'}</small></div><span class="rk-st">${x.w}승 <i>·</i> ${x.l}패</span></div>`;
  const note = FIGHT.live ? `볼파이트 계정이 있는 모든 플레이어 (볼파틱 1 기록 그대로) · 지금 <b>${FIGHT.live.n}</b>명 접속 중` : '볼파이트에 연결하는 중이에요…';
  page.innerHTML = `<div class="rank"><h1 class="pg-title">${ic('trophy', 24)} 랭킹</h1><div class="fx-note">${note}</div><div class="rk-list">${L.length ? L.map(row).join('') : `<p class="pg-empty muted">아직 랭킹 정보를 받는 중이에요.<br>볼파이트 서버에 연결되면 모든 플레이어 순위가 보여요.</p><button class="bf-gray fx-go" data-fxgo>볼파이트 하러 가기</button>`}</div></div>`;
}
// 홈: 볼파이트에서 지금 플레이 중인 사람 (최근 30분 안에 전체 채팅을 한 사람)
function renderPlaying(page) {
  const box = $('.hm2-play', page), cnt = $('.hm2-on b', page); if (!box) return;
  const d = FIGHT.live;
  if (cnt) cnt.textContent = d ? d.n : '-';
  const mb = $('.hm2-mail em', page); if (mb) { mb.hidden = !(d && d.mail); mb.textContent = d && d.mail > 9 ? '9+' : (d ? d.mail : ''); }
  if (!d) { box.innerHTML = '<p class="hm2-pe">볼파이트에 연결하는 중…</p>'; return; }
  const L = d.playing || [];
  box.innerHTML = L.length ? L.map(x => `<span class="hm2-pc"><i></i>${esc(x.n)}${x.dev ? BADGE : ''}</span>`).join('') : '<p class="hm2-pe">지금 채팅하는 사람이 없어요</p>';
}
TAB_R.feed = page => renderFeedTab(page);

// 프로필 (틱톡 스타일)
function profileView(root, x, self) {
  const u = me(), posts = D.posts.filter(p => p.uid === x.uid), subbed = x.subs.includes(u.uid), hideF = !self && x.hideFollow, locked = !self && x.private;
  const tabs = self ? [['posts', 'grid'], ['recs', 'lock'], ['saved', 'bookmark'], ['liked', 'heart']] : [['posts', 'grid']];
  const games = (x.wins || 0) + (x.losses || 0);
  root.innerHTML = `<div class="pf2">
    <div class="pf2-bar">${self ? `<button class="bf-sq" data-edit aria-label="프로필 편집">${ic('pencil', 20)}</button>` : `<button class="bf-sq" data-back aria-label="뒤로">${ic('back', 20)}</button>`}<b>프로필</b>${self ? `<button class="bf-sq" data-menu aria-label="메뉴">${ic('menu', 20)}</button>` : `<button class="bf-sq" data-more aria-label="더 보기">${ic('dots', 20)}</button>`}</div>
    <div class="pf2-card"><div class="pf2-ban"><div class="banner"><div class="banner-media"></div></div></div>
      <div class="pf2-head">${avImg(x, 'pf2-av')}<div class="pf2-nm"><div class="pf2-name">${nameHTML(x)}</div><div class="pf2-id">@${esc(x.handle)} <button class="bf-mini" data-copy>복사</button></div></div></div>
      <div class="pf2-bio">${esc(x.bio || (self ? '자기소개를 적어 보세요' : '')).replace(/\n/g, '<br>')}</div>
      <div class="bf-grid4 pf2-st"><div><b>${hideF ? '-' : fmtN(x.following.length)}</b><small>구독중</small></div><div><b>${hideF ? '-' : fmtN(x.subs.length)}</b><small>구독자</small></div><div><b>${fmtN(userLikes(x))}</b><small>좋아요</small></div><div><b>${x.wins || 0}</b><small>승 / ${games}판</small></div></div>
      ${self ? `<div class="pf2-acts"><button class="bf-gray" data-edit>프로필 편집</button><button class="bf-wbtn" data-copy>틱톡 링크 복사</button></div>` : `<div class="pf2-acts"><button class="${subbed ? 'bf-wbtn' : 'bf-start'} sm" data-sub>${subbed ? '구독중' : '구독'}</button><button class="bf-wbtn" data-rep>${ic('flag', 16)} 신고</button>${isDev(u) ? `<button class="bf-wbtn" data-verify>${ic('check', 16)} ${x.verified ? '인증 빼기' : '인증 주기'}</button><button class="bf-red" data-ban>${ic('ban', 16)} 밴</button>` : ''}</div>`}</div>
    <div class="ptabs pf2-tabs">${tabs.map(([k, i]) => `<button data-pt="${k}" class="pt-${k}">${ic(i, 22)}</button>`).join('')}<i class="pt-ind" style="width:${100 / tabs.length}%"></i></div><div class="pgrid"></div></div>`;
  mountBanner($('.pf2-ban', root), x);
  const grid = $('.pgrid', root);
  const setPT = k => {
    root._pt = k; const i = tabs.findIndex(t => t[0] === k);
    $$('.ptabs button', root).forEach(b => b.classList.toggle('on', b.dataset.pt === k)); $('.pt-ind', root).style.transform = `translateX(${i * 100}%)`;
    let items;
    if (k === 'recs') { const rs = D.recs.filter(r => r.uid === x.uid); grid.innerHTML = rs.map(r => `<div class="gi rec-gi" data-rec="${r.id}"><img src="${r.thumb}" alt=""><span class="wl ${r.win ? 'w' : 'l'}">${r.win ? '승' : '패'}</span><span class="gi-v">${ic('lock', 12)} ${fmtDur(r.dur)}</span></div>`).join('') || '<p class="muted pg-empty">플레이하면 영상이 자동 저장돼요 (나만 보기)</p>'; return; }
    if (locked) { grid.innerHTML = `<p class="muted pg-empty">${ic('lock', 28)}<br>비공개 계정이에요</p>`; grid._ids = []; return; }
    if (k === 'posts') items = posts; if (k === 'saved') items = D.posts.filter(p => p.saves.includes(x.uid)); if (k === 'liked') items = D.posts.filter(p => p.likes.includes(x.uid));
    items = items.filter(p => D.users[p.uid] && !D.users[p.uid].banned);
    grid.innerHTML = items.map(p => `<div class="gi" data-p="${p.id}"><img src="${p.thumb}" alt=""><span class="gi-v">${ic('play', 12)} ${fmtN(p.views)}</span>${p.type === 'video' ? `<span class="gi-t">${ic('film', 12)}</span>` : ''}</div>`).join('') || `<p class="muted pg-empty">${{ posts: '아직 올린 영상이 없어요', saved: '저장한 영상이 없어요', liked: '좋아요한 영상이 없어요' }[k]}</p>`;
    grid._ids = items.map(p => p.id);
  };
  root.onclick = async e => {
    const t = e.target.closest('[data-pt]'); if (t) return setPT(t.dataset.pt);
    const g = e.target.closest('[data-p]'); if (g) return go('viewer', { ids: grid._ids, start: g.dataset.p });
    const r = e.target.closest('[data-rec]'); if (r) { const rc = D.recs.find(z => z.id === r.dataset.rec); return go('upload', { key: rc.key, kind: 'video' }); }
    if (e.target.closest('[data-edit]')) return go('edit');
    if (e.target.closest('[data-copy]')) return navigator.clipboard.writeText(`tiktok.com/@${x.handle}`).then(() => toast('링크를 복사했어요'), () => toast('복사하지 못했어요'));
    if (e.target.closest('[data-menu]')) return sheet('', [{ label: '설정', fn: () => go('settings') }, { label: '비밀번호 바꾸기', fn: () => changePw(me()) }, { label: '로그아웃', danger: true, fn: logout }]);
    if (e.target.closest('[data-verify]')) return verifyModal(x.handle, () => profileView(root, x, self));
    if (e.target.closest('[data-sub]')) { toggleSub(x); return profileView(root, x, self); }
    if (e.target.closest('[data-rep]') || e.target.closest('[data-more]')) return reportUser(x);
    if (e.target.closest('[data-ban]')) return banModal(x.handle, () => back());
  };
  setPT(root._pt || 'posts');
}
TAB_R.profile = page => { page.classList.add('light-page'); const sc = page.closest('.screen'); if (sc && sc._p.pt) { page._pt = sc._p.pt; delete sc._p.pt; } profileView(page, me(), true); };
screen('user', (el, p) => { const x = D.users[p.uid]; el.classList.add('light-page'); el.innerHTML = '<div class="scroll"></div>'; if (!x) return back(); if (x.uid === me().uid) return profileView($('.scroll', el), x, true); profileView($('.scroll', el), x, false); });
async function logout() { if (await ask('로그아웃 할까요?', '로그아웃', true)) { setSession(null); LIVE.hello(null); toast('로그아웃했어요'); reset('auth', {}, 'fade'); } }

// 프로필 편집 (보내준 사진 스타일)
screen('edit', el => {
  const u = me(); el.classList.add('light-page');
  el.innerHTML = `<div class="scroll ep"><div class="ph ep-ph" style="--tint:${defTint(u)}"><div class="banner"><div class="banner-media"></div></div>
      <button class="glass ep-back" data-back>${ic('back', 22)}</button><button class="glass ep-bg">배경 변경</button></div>
    <div class="ep-sheet"><div class="ep-av" data-photo>${avImg(u)}<span class="ep-cam">${ic('camera', 36)}</span></div><div class="ep-avtxt" data-photo>사진 변경</div>
    <div class="ep-card"><div class="ep-row" data-f="nick"><span>이름</span><b>${esc(u.nick)}</b>${ic('chevR', 20)}</div>
      <div class="ep-row" data-f="handle"><span>아이디</span><b>${esc(u.handle)}</b>${ic('chevR', 20)}</div>
      <div class="ep-row" data-copy><span></span><b>tiktok.com/@${esc(u.handle)}</b>${ic('copy', 20)}</div></div>
    <div class="ep-label">기본 정보</div>
    <div class="ep-card"><div class="ep-row top" data-f="bio"><span>자기소개</span><b class="pre">${esc(u.bio || '자기소개 추가')}</b>${ic('chevR', 20)}</div></div>
    <button class="ep-logout">${ic('logout', 18)} 로그아웃</button></div></div>`;
  mountBanner($('.ph', el), u);
  $$('[data-photo]', el).forEach(b => b.onclick = async () => { const f = await pickFile('image/*'); if (!f) return; u.avatar = await squareData(URL.createObjectURL(f)); save('users'); toast('프로필 사진을 바꿨어요'); refresh(); });
  $$('[data-f]', el).forEach(r => r.onclick = () => go('field', { f: r.dataset.f }));
  $('[data-copy]', el).onclick = () => navigator.clipboard.writeText(`tiktok.com/@${u.handle}`).then(() => toast('링크를 복사했어요'), () => toast('복사하지 못했어요'));
  $('.ep-logout', el).onclick = logout;
  $('.ep-bg', el).onclick = () => sheet('배경 변경', [
    { label: '사진 업로드', fn: () => uploadBanner(u) },
    { label: '내 게시물에서 선택', fn: () => pickPostBanner(u) },
    { label: '삭제', danger: true, fn: () => setBanner(u, null) },
  ]);
});
function setBanner(u, b) { const old = u.banner; if (old && old.kind === 'image' && old.key && old.key.startsWith('b_')) IDB.del(old.key); u.banner = b; save('users'); toast(b ? '배경을 바꿨어요' : '배경을 삭제했어요'); refresh(); }
async function uploadBanner(u) {
  const f = await pickFile('image/*,video/*'); if (!f) return; if (f.size > 20e6) return toast('20MB 이하만 올릴 수 있어요');
  const key = await putBlob(f, 'b'); setBanner(u, { kind: f.type.startsWith('video') ? 'video' : 'image', key });
  const asset = await shareBlob(key); if (asset && u.banner && u.banner.key === key) { u.banner.asset = asset; save('users'); }
}
function pickPostBanner(u) {
  const ps = D.posts.filter(p => p.uid === u.uid);
  const m = modal(`<h3 class="m-title">게시물 선택</h3><div class="pick-grid"><button class="pick-gal" data-gal>${ic('image', 28)}<small>갤러리에서 선택</small></button>${ps.map(p => `<button data-p="${p.id}"><img src="${p.thumb}" alt=""><small>${esc(p.title)}</small></button>`).join('')}</div>${ps.length ? '' : '<p class="muted sm">아직 올린 영상이 없어요. 갤러리에서 사진이나 동영상을 고를 수 있어요</p>'}`);
  $('[data-gal]', m).onclick = () => { m.close(); uploadBanner(u); };
  $$('[data-p]', m).forEach(b => b.onclick = () => { const p = ps.find(x => x.id === b.dataset.p); m.close(); setBanner(u, { kind: p.kind, key: p.key, asset: p.asset }); });
}
screen('field', (el, p) => {
  const u = me(), F = { nick: ['이름', u.nick, 30], handle: ['아이디', u.handle, 24], bio: ['자기소개', u.bio, 80] }[p.f];
  el.classList.add('light-page');
  el.innerHTML = `<div class="hdr light"><button class="icon-btn" data-back>${ic('back')}</button><h2>${F[0]}</h2><button class="hdr-save">저장</button></div>
    <div class="fd">${p.f === 'bio' ? `<textarea class="inp" maxlength="${F[2]}" rows="4">${esc(F[1])}</textarea>` : `<input class="inp" maxlength="${F[2]}" value="${esc(F[1])}" autocapitalize="off">`}
    <div class="fd-cnt"></div><div class="err"></div>${p.f === 'handle' ? '<p class="muted sm">아이디는 반드시 본인의 틱톡 아이디와 똑같아야 해요. 다른 사람과 중복될 수 없어요.</p>' : ''}</div>`;
  const i = $('.inp', el), cnt = $('.fd-cnt', el), er = $('.err', el);
  const up = () => { cnt.textContent = `${i.value.length}/${F[2]}`; er.textContent = p.f === 'handle' ? handleErr(i.value, u.uid) : ''; };
  i.oninput = up; up(); i.focus();
  $('.hdr-save', el).onclick = () => {
    const v = p.f === 'bio' ? i.value.trim() : i.value.trim().replace(p.f === 'handle' ? /^@/ : /^$/, '');
    if (p.f === 'nick' && !v) return er.textContent = '이름을 입력해주세요';
    if (p.f === 'handle') { const e = handleErr(v, u.uid); if (e) return er.textContent = e; }
    u[p.f] = v; save('users'); toast('저장했어요'); back();
  };
});

// 볼 목록: 왼쪽 위 목록 버튼 → 왼쪽에서 나오는 창 (볼 그림 + 이름), 누르면 볼 정보
let BD_TAB = 'balls';
function ballDrawer() {
  const L = BALLS.filter(b => b.img);
  const fxIc = x => x.icon.startsWith('<') ? x.icon : esc(x.icon);
  const lists = {
    balls: () => L.map((b, i) => `<button class="bd-it" data-b="${b.cls}" style="--c:${b.color};--d:${i * .025}s"><img src="${b.img}" alt=""><span><b>${esc(b.name)}</b><small>${esc(b.tag)}</small></span>${ic('chevR', 18)}</button>`).join(''),
    fx: () => EFFECTS.map((x, i) => `<div class="bd-fx" data-fx style="--c:${x.c};--d:${i * .02}s"><button class="bd-fxh"><span class="bd-fxi">${fxIc(x)}</span><span class="bd-fxn"><b>${esc(x.n)}</b><small class="${x.tag === '버프' ? 'buf' : 'deb'}">${esc(x.tag)}</small></span>${ic('chevR', 18)}</button>
      <div class="bd-fxb"><p>${esc(x.d)}</p>${x.src ? `<p class="bd-fxs"><b>걸리는 경우</b> ${esc(x.src)}</p>` : ''}</div></div>`).join(''),
  };
  const m = h(`<div class="bd-bg"><aside class="bd"><div class="bd-h"><b>목록</b><button class="bf-sq" data-x aria-label="닫기">${ic('x', 18)}</button></div>
    <div class="seg2 bd-tabs"><button data-bt="balls">볼 ${L.length}</button><button data-bt="fx">상태효과 ${EFFECTS.length}</button></div>
    <div class="bd-list"></div></aside></div>`);
  const setTab = t => { BD_TAB = t; $$('[data-bt]', m).forEach(b => b.classList.toggle('on', b.dataset.bt === t)); const ls = $('.bd-list', m); ls.innerHTML = lists[t](); ls.scrollTop = 0; };
  setTab(BD_TAB);
  $('#modal-root').appendChild(m);
  const close = () => { if (m._c) return; m._c = 1; m.classList.add('out'); setTimeout(() => m.remove(), 260); };
  m.close = close;
  m.addEventListener('click', e => {
    if (e.target === m || e.target.closest('[data-x]')) return close();
    const t = e.target.closest('[data-bt]'); if (t) return setTab(t.dataset.bt);
    const f = e.target.closest('[data-fx]'); if (f) return f.classList.toggle('open');
    const b = e.target.closest('[data-b]'); if (b) { close(); go('ball', { cls: b.dataset.b }); }
  });
}
screen('ball', (el, p) => {
  const L = BALLS.filter(b => b.img), i = L.findIndex(x => x.cls === p.cls), b = L[i];
  if (!b) { el.innerHTML = ''; return setTimeout(back, 0); }
  const chips = b.chips.length ? b.chips : [`HP ${b.hp}`, `이동속도 ${b.speed}`].concat(b.cd ? [`스킬 쿨타임 ${b.cd}초`] : []);
  const prev = L[(i - 1 + L.length) % L.length], next = L[(i + 1) % L.length];
  const sk = s => `<div class="bi-sk"><div class="bi-skh"><b>${esc(s.n)}</b>${s.p ? `<span>${esc(s.p)}</span>` : ''}</div>${s.d ? `<p>${esc(s.d)}</p>` : ''}
    ${s.subs.length ? `<div class="bi-subs">${s.subs.map(x => `<div class="bi-sub"><i style="background:${x.c || b.color}"></i><div><b>${esc(x.n)}</b>${x.p ? `<em>${esc(x.p)}</em>` : ''}${x.d ? `<p>${esc(x.d)}</p>` : ''}</div></div>`).join('')}</div>` : ''}</div>`;
  el.innerHTML = `<div class="hdr"><button class="icon-btn" data-back aria-label="뒤로">${ic('back')}</button><h2>볼 정보</h2><button class="icon-btn" data-list aria-label="볼 목록">${ic('menu')}</button></div>
    <div class="scroll bi"><div class="bi-top" style="--c:${b.color}"><div class="bi-ball"><img src="${b.img}" alt=""></div><h1>${esc(b.name)}</h1><p>${esc(b.tag)}</p>
      <div class="bi-chips">${chips.map(c => `<span>${esc(c)}</span>`).join('')}</div></div>
      <div class="bi-body"><div class="bf-sec">스킬 ${b.skills.length}개</div>${b.skills.length ? b.skills.map(sk).join('') : '<p class="bi-none">스킬이 없는 공이에요</p>'}
      <button class="bf-start bi-go" data-fight>볼파이트 하러 가기 ${ic('play', 18)}</button>
      <div class="bi-nav"><button class="bf-wbtn" data-to="${prev.cls}">${ic('back', 16)} ${esc(prev.name)}</button><button class="bf-wbtn" data-to="${next.cls}">${esc(next.name)} ${ic('chevR', 16)}</button></div></div></div>`;
  $('[data-list]', el).onclick = ballDrawer;
  $('[data-fight]', el).onclick = () => { const pv = NAV.stack[NAV.stack.length - 1]; if (pv && pv.name === 'fight') back(); else go('fight', {}, 'zoom'); };
  $$('[data-to]', el).forEach(t => t.onclick = () => { NAV.cur.p = { cls: t.dataset.to }; show('ball', { cls: t.dataset.to }, 'fade'); });
});

// 볼파이트: 캐릭터 공 대전 (fight/ 폴더의 게임을 화면 안에 띄워요)
const FIGHT = { host: null, live: null, bugs: null, wait: [], ready: false };
// 볼파이트에 보내기 (아직 준비 전이면 준비되면 보냄)
function fightPost(m) {
  const h = fightHost(true), fr = $('iframe', h);
  if (FIGHT.ready) { try { fr.contentWindow.postMessage(m, '*'); } catch (e) { } } else FIGHT.wait.push(m);
}
// 볼파이트에 부탁하고 답을 기다림 (답이 없으면 null)
function fightAsk(m, reply, ms = 20000) {
  return new Promise(res => {
    const on = e => { if (e.data && e.data.tpb === reply) { window.removeEventListener('message', on); clearTimeout(t); res(e.data); } };
    const t = setTimeout(() => { window.removeEventListener('message', on); res(null); }, ms);
    window.addEventListener('message', on); fightPost(m);
  });
}
function fightHost(pre) {
  if (FIGHT.host) return FIGHT.host;
  const host = h(`<div id="fight-host" hidden><iframe class="fight-fr" src="fight/index.html" title="볼파이트" allow="autoplay; fullscreen; camera; microphone; clipboard-write"></iframe>
    <div class="fight-load"><div class="fl-box"><i></i><i></i></div><b>볼파이트 불러오는 중</b></div></div>`);
  if (pre) { host.classList.add('pre'); host.hidden = false; } // 미리 불러오기: 안 보이게 띄워 둠
  document.body.appendChild(host);
  const fr = $('iframe', host);
  fr.addEventListener('load', () => setTimeout(() => {
    host.classList.add('ready');
    if (host.classList.contains('pre')) { host.classList.remove('pre'); if (!NAV.cur || NAV.cur.name !== 'fight') host.hidden = true; }
  }, 150), { once: true });
  window.addEventListener('message', e => {
    if (e.source !== fr.contentWindow || !e.data) return; const d = e.data;
    if (d.tpb === 'over') { const u = me(); if (!u) return; u.fights = (u.fights || 0) + 1; save('users'); }
    else if (d.tpb === 'ready') { FIGHT.ready = true; fightSendMe(); FIGHT.wait.splice(0).forEach(fightPost); }
    else if (d.tpb === 'live') { FIGHT.live = d; document.dispatchEvent(new Event('fxlive')); fightDots(); }
    else if (d.tpb === 'pw') { const u = me(); if (u) changePw(u); }
    else if (d.tpb === 'nick') go('field', { f: 'nick' });
    else if (d.tpb === 'bugs') { FIGHT.bugs = d.list || []; document.dispatchEvent(new Event('fxbugs')); }
    else if (d.tpb === 'bugpay') bugPaid(d);
  });
  document.addEventListener('pwchange', fightSendMe);
  return FIGHT.host = host;
}
// 볼파이트에 내 볼파틱 2 정보 보내기: 닉네임(첫 이름) · 사진 · 배경 · 계정 열쇠(틱파볼 비밀번호에서 만듦 → 볼파이트 채팅용 계정)
async function fightSendMe() {
  const h = FIGHT.host, u = me(); if (!h || !u) return;
  const fr = $('iframe', h); let key = '', tag = '', legacy = '', banner = null, bk = 'image';
  try {
    const pw = u.pw || (NET.ok ? ((await getPriv(u.uid)) || {}).pw : '') || '', fk = LS.get('fks', {})[u.uid];
    const old = pw ? 'tp' + (await sha(u.uid + ':fight:' + pw)).slice(0, 16) : '';   // 예전 방식 (저장된 비밀번호 확인값에서)
    if (fk) { key = 'tp' + fk.slice(0, 16); tag = (await sha('tag:' + key)).slice(0, 12); if (isDev(u)) legacy = old; } else key = old;
    if (u.banner) { banner = u.banner.kind === 'url' ? u.banner.src : await mediaSrc(u.banner); bk = u.banner.kind === 'video' ? 'video' : 'image'; }
  } catch (e) { }
  try { fr.contentWindow.postMessage({ tpb: 'me', nick: u.nick, handle: u.handle, avatar: u.avatar || '', banner, bk, key, tag, legacy, names: isDev(u) ? ['ball fight ball 2', 'ball fight tiktok 2'] : [], dev: isDev(u) }, '*'); } catch (e) { }
}
// 볼파이트 위쪽 줄의 채팅 버튼: 안 읽은 채팅이 있으면 빨간 점 · 열려 있으면 검정
function fightDots() {
  const b = $('.fb-chat'), d = FIGHT.live; if (!b || !d) return;
  b.classList.toggle('on', !!d.chatOpen); $('em', b).hidden = !d.chatNew;
  const ui = d.ui || {}, any = FM_ITEMS.some(([id]) => id === 'mlbtn' ? ui.mail > 0 : ui[id]);
  const mb = $('.fb-menu em'); if (mb) mb.hidden = !any;
  $$('#fm-panel [data-ui]').forEach(x => {
    const id = x.dataset.ui, em = $('em', x);
    if (id === 'mlbtn') { em.hidden = !(ui.mail > 0); em.textContent = ui.mail > 9 ? '9+' : (ui.mail || ''); em.classList.toggle('n', true); }
    else em.hidden = !ui[id];
    if (id === 'shbtn' && ui.bl) $('b', x).textContent = `상점 · 볼 ${ui.bl}`;
  });
}
screen('fight', el => {
  el.innerHTML = `<div class="fight"><div class="fight-bar"><div class="fb-l"><button class="bf-sq" data-back aria-label="메인으로">${ic('back', 20)}</button><button class="bf-sq" data-balls aria-label="볼 목록">${ic('menu', 20)}</button><button class="bf-sq fb-menu" data-fmenu aria-label="메뉴">${ic('apps', 20)}<em hidden></em></button></div><b class="fight-t">볼파이트</b><div class="fb-r"><button class="bf-sq fb-chat" data-chat aria-label="전체 채팅">${ic('comment', 20)}<em hidden></em></button></div></div></div>`;
  $('[data-balls]', el).onclick = ballDrawer;
  $('[data-chat]', el).onclick = () => fightPost({ tpb: 'chat' });
  $('[data-fmenu]', el).onclick = () => fightMenu();
  fightDots();
  const host = fightHost(); host.classList.remove('pre'); host.hidden = false; fightSendMe();
  el._leave = () => { host.hidden = true; fightMenu(false); };
});
// 볼파이트 메뉴: 원래 게임 맨 위 아이콘 줄의 버튼들 (프로필 · 친구 · 업적 · 우편함 · 출석 · 관전 · 상점 · 패치노트)
const FM_ITEMS = [['prbtn', '프로필', 'user'], ['frbtn', '친구', 'users'], ['acbtn', '업적', 'trophy'], ['mlbtn', '우편함', 'mail'], ['cabtn', '출석', 'check'], ['tvbtn', '관전', 'eye'], ['shbtn', '상점', 'diamond'], ['pnbtn', '패치노트', 'text']];
function fightMenu(open) {
  let pn = $('#fm-panel');
  if (open === undefined) open = !pn;
  if (!open) { if (pn) { pn.classList.add('out'); pn.id = ''; setTimeout(() => pn.remove(), 200); } $$('.fb-menu').forEach(b => b.classList.remove('on')); return; }
  if (pn) return;
  pn = h(`<div id="fm-panel" class="fm-panel">${FM_ITEMS.map(([id, l, i]) => `<button class="fm-it" data-ui="${id}">${ic(i, 22)}<b>${l}</b><em hidden></em></button>`).join('')}</div>`);
  document.body.appendChild(pn); $$('.fb-menu').forEach(b => b.classList.add('on'));
  pn.onclick = e => { const b = e.target.closest('[data-ui]'); if (!b) return; fightPost({ tpb: 'ui', id: b.dataset.ui }); fightMenu(false); };
  fightDots();
}
// 메뉴를 연 채로 게임(아래 화면)을 누르면 닫기
window.addEventListener('blur', () => { if ($('#fm-panel')) setTimeout(() => { if (document.activeElement && document.activeElement.tagName === 'IFRAME') fightMenu(false); }, 0); });
document.addEventListener('pointerdown', e => { if ($('#fm-panel') && !e.target.closest('#fm-panel,.fb-menu')) fightMenu(false); });

// --- 시작 ---
window.addEventListener('load', () => {
  show('loading', {}, 'none');
  const v1 = location.hash.match(/^#v1=([A-Za-z2-9]{6})-([A-Za-z0-9]{6,20})$/);
  if (v1) { LS.set('v1pending', { id: v1[1].toUpperCase(), code: v1[2] }); history.replaceState(null, '', location.pathname + location.search); }
  const hv = location.hash.match(/^#v=(.+)/);
  if (hv) window._openPost = hv[1];
});
