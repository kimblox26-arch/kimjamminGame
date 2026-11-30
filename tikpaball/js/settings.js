'use strict';
// ===== 설정 =====
const SET_DEF = { sfx: true, vol: 80, click: true, skillSnd: true, countSnd: true, dmgNum: true, shake: true, trail: true, autoRec: true, recQ: 'mid', reduceMotion: false, fontSize: 'mid', autoplay: true, muteVideo: false, dataSaver: false };
const SET = Object.assign({}, SET_DEF, LS.get('settings', {}));
function setOpt(k, v) { SET[k] = v; LS.set('settings', SET); applySettings(); }
function applySettings() {
  document.body.classList.toggle('reduce-motion', !!SET.reduceMotion);
  const a = $('#app'); if (a) a.style.zoom = { sm: .92, mid: 1, lg: 1.1 }[SET.fontSize] || 1;
  if (AUD.master) AUD.master.gain.value = SET.sfx ? SET.vol / 100 * .9 : 0;
}
const coinText = u => u.inf ? '무한' : fmtN(u.coins);
function spend(u, n) { if (u.inf) return true; if (u.coins < n) return false; u.coins -= n; return true; }

const stSw = (k, label, sub, on) => `<label class="st-row"><div class="st-t"><b>${label}</b>${sub ? `<small>${sub}</small>` : ''}</div><input type="checkbox" class="switch" data-set="${k}" ${(on ?? SET[k]) ? 'checked' : ''}></label>`;
const stNav = (id, label, icn, val = '', cls = '') => `<button class="st-row ${cls}" data-nav="${id}">${ic(icn, 20)}<div class="st-t"><b>${label}</b></div><span class="st-val">${val}</span>${ic('chevR', 18)}</button>`;
const stSeg = (k, label, opts) => `<div class="st-row"><div class="st-t"><b>${label}</b></div><div class="st-seg">${opts.map(([v, n]) => `<button data-seg="${k}" data-v="${v}" class="${SET[k] === v ? 'on' : ''}">${n}</button>`).join('')}</div></div>`;
const stRng = (k, label) => `<div class="st-row"><div class="st-t"><b>${label}</b></div><input type="range" class="st-rng" min="0" max="100" data-rng="${k}" value="${SET[k]}"><span class="st-val">${SET[k]}</span></div>`;
const stGroup = (title, rows) => `<div class="st-g">${title ? `<div class="st-h">${title}</div>` : ''}<div class="st-card">${rows.join('')}</div></div>`;
function bindSettings(el, onNav, onUser) {
  el.addEventListener('change', e => {
    const t = e.target;
    if (t.dataset.set) { if (t.dataset.set.startsWith('u.')) onUser(t.dataset.set.slice(2), t.checked); else setOpt(t.dataset.set, t.checked); }
  });
  el.addEventListener('input', e => { const t = e.target; if (t.dataset.rng) { setOpt(t.dataset.rng, +t.value); t.nextElementSibling.textContent = t.value; } });
  el.addEventListener('click', e => {
    const s = e.target.closest('[data-seg]'); if (s) { setOpt(s.dataset.seg, s.dataset.v); $$(`[data-seg="${s.dataset.seg}"]`, el).forEach(b => b.classList.toggle('on', b === s)); return; }
    const n = e.target.closest('[data-nav]'); if (n) onNav(n.dataset.nav);
  });
}

screen('settings', el => {
  const u = me(), recs = D.recs.filter(r => r.uid === u.uid);
  el.innerHTML = `<div class="hdr light"><button class="icon-btn" data-back>${ic('back')}</button><h2>설정</h2><span></span></div><div class="scroll st">
    ${stGroup('계정', [stNav('edit', '프로필 편집', 'pencil'), stNav('pw', '비밀번호 변경', 'lock'), stNav('privacy', '개인정보', 'eye'), stNav('v1', '볼파틱 1 기록 가져오기', 'upload', u.v1 ? '완료' : '')])}
    ${stGroup('소리', [stSw('sfx', '효과음'), stRng('vol', '효과음 크기'), stSw('skillSnd', '스킬 소리'), stSw('countSnd', '카운트다운 소리')])}
    ${stGroup('게임', [stSw('dmgNum', '피해 숫자 보이기'), stSw('shake', '화면 흔들림'), stSw('trail', '공 꼬리 효과'), stSw('autoRec', '플레이 자동 녹화'), stSeg('recQ', '녹화 화질', [['low', '낮음'], ['mid', '보통'], ['high', '높음']])])}
    ${stGroup('화면', [stSw('reduceMotion', '애니메이션 줄이기'), stSeg('fontSize', '글자 크기', [['sm', '작게'], ['mid', '보통'], ['lg', '크게']])])}
    ${stGroup('영상', [stSw('autoplay', '영상 자동 재생'), stSw('muteVideo', '소리 끄고 시작'), stSw('dataSaver', '데이터 절약', '영상을 누를 때만 재생해요')])}
    ${stGroup('도움', [stNav('bug', '버그 제보', 'bug', `${COIN} +${BUG_REWARD}`)])}
    ${stGroup('저장 공간', [`<div class="st-row"><div class="st-t"><b>플레이 영상</b><small>${recs.length}개 저장됨</small></div><button class="st-btn" data-clear>모두 지우기</button></div>`])}
    ${isDev(u) ? stGroup('개발자', [stNav('mailbox', '개발자 우편함', 'mail', unreadMail() || ''), stNav('ban', '플레이어 밴', 'ban'), stNav('verify', '인증마크 주기', 'check')]) : ''}
    ${stGroup('정보', [`<div class="st-row"><div class="st-t"><b>게임</b></div><span class="st-val">${esc(T)}</span></div>`, `<div class="st-row"><div class="st-t"><b>버전</b></div><span class="st-val">1</span></div>`, `<div class="st-row"><div class="st-t"><b>온라인</b></div><span class="st-val">${NET.ok ? '연결됨' : '이 기기에만 저장'}</span></div>`])}
    <button class="st-logout">${ic('logout', 18)} 로그아웃</button></div>`;
  bindSettings(el, id => {
    if (id === 'edit') go('edit'); if (id === 'privacy') go('privacy'); if (id === 'pw') changePw(u);
    if (id === 'v1') return v1Import(); if (id === 'mailbox') go('mailbox'); if (id === 'bug') bugReport(u); if (id === 'ban') banModal(''); if (id === 'verify') verifyModal('');
  });
  $('[data-clear]', el).onclick = async () => {
    if (!recs.length) return toast('지울 영상이 없어요');
    if (!await ask(`플레이 영상 ${recs.length}개를 모두 지울까요?`, '지우기', true)) return;
    recs.forEach(r => { if (!D.posts.some(p => p.key === r.key)) IDB.del(r.key); }); D.recs = D.recs.filter(r => r.uid !== u.uid); save('recs'); toast('지웠어요'); refresh();
  };
  $('.st-logout', el).onclick = logout;
});

screen('privacy', el => {
  const u = me(); let taps = 0;
  el.innerHTML = `<div class="hdr light"><button class="icon-btn" data-back>${ic('back')}</button><h2 class="pv-title">개인정보</h2><span></span></div><div class="scroll st">
    ${stGroup('', [stSw('u.private', '비공개 계정', '다른 사람이 내 영상을 볼 수 없어요', u.private), stSw('u.hideFollow', '구독 수 숨기기', '다른 사람에게 구독중·구독자 수를 숨겨요', u.hideFollow)])}
    ${stGroup('내 정보', [`<div class="st-row"><div class="st-t"><b>아이디</b></div><span class="st-val">@${esc(u.handle)}</span></div>`, `<div class="st-row"><div class="st-t"><b>이메일</b></div><span class="st-val">${esc(u.email || '-')}</span></div>`, `<div class="st-row"><div class="st-t"><b>나이</b></div><span class="st-val">${u.age || '-'}</span></div>`])}
    <div class="st-g hack-g" hidden>${`<div class="st-card">${stNav('hack', '해킹', 'wand')}</div>`}</div></div>`;
  // 숨겨진 해킹 메뉴: '개인정보' 제목을 5번 누르면 나타나요
  $('.pv-title', el).onclick = () => { if (++taps >= 5) $('.hack-g', el).hidden = false; };
  bindSettings(el, id => { if (id === 'hack') hackLogin(); }, (k, v) => { u[k] = v; save('users'); toast('저장했어요'); });
});
function hackLogin() {
  const m = modal(`<h3 class="m-title">${ic('lock')} 해킹</h3><input class="inp" id="hk-p" type="password" placeholder="비밀번호"><div class="err" id="hk-e"></div><div class="row2"><button class="btn-ghost" data-c>취소</button><button class="btn-main" id="hk-ok">확인</button></div>`);
  $('[data-c]', m).onclick = () => m.close();
  $('#hk-ok', m).onclick = async () => { if (await sha(DEV_UID + ':' + $('#hk-p', m).value) !== DEV_HASH) return $('#hk-e', m).textContent = '비밀번호가 틀렸어요'; m.close(); go('hack'); };
}
screen('hack', el => {
  const u = me();
  el.innerHTML = `<div class="hdr light"><button class="icon-btn" data-back>${ic('back')}</button><h2>해킹</h2><span></span></div><div class="scroll st">
    ${stGroup('', [stSw('u.inf', '돈 무한', '켜면 코인을 마음껏 쓸 수 있어요', u.inf)])}
    <p class="st-note">지금 코인: <b class="hk-c">${coinText(u)}</b></p></div>`;
  bindSettings(el, () => { }, (k, v) => { u[k] = v; save('users'); AUD.sfx('coin'); $('.hk-c', el).textContent = coinText(u); toast(v ? '돈 무한 켜짐' : '돈 무한 꺼짐'); });
});
function changePw(u) {
  if (u.uid === DEV_UID) return toast('개발자 비밀번호는 바꿀 수 없어요');
  const m = modal(`<h3 class="m-title">${ic('lock')} 비밀번호 변경</h3><input class="inp" id="pw0" type="password" placeholder="지금 비밀번호"><input class="inp" id="pw1" type="password" placeholder="새 비밀번호 (6자 이상)" style="margin-top:8px"><input class="inp" id="pw2" type="password" placeholder="새 비밀번호 확인" style="margin-top:8px"><div class="err" id="pwe"></div><div class="row2"><button class="btn-ghost" data-c>취소</button><button class="btn-main" id="pwok">바꾸기</button></div>`);
  $('[data-c]', m).onclick = () => m.close();
  $('#pwok', m).onclick = async () => {
    const e = $('#pwe', m), a = $('#pw0', m).value, b = $('#pw1', m).value;
    const cur = NET.ok ? (await getPriv(u.uid) || {}).pw : u.pw;
    if (await sha(u.uid + ':' + a) !== cur) return e.textContent = '지금 비밀번호가 틀렸어요';
    if (b.length < 6) return e.textContent = '새 비밀번호는 6자 이상이어야 해요';
    if (b !== $('#pw2', m).value) return e.textContent = '새 비밀번호가 서로 달라요';
    u.pw = await sha(u.uid + ':' + b); await setFightKey(u.uid, b);
    if (NET.ok) setPriv(u.uid, { pw: u.pw, email: u.email || '', age: u.age || 0 }); else save('users');
    m.close(); toast('비밀번호를 바꿨어요'); document.dispatchEvent(new Event('pwchange'));
  };
}
function verifyModal(handle = '', onDone) {
  if (!isDev(me())) return;
  const m = modal(`<h3 class="m-title">${BADGE} 인증마크 주기</h3><label class="lbl">아이디</label><input class="inp" id="vf-h" value="${esc(handle)}" placeholder="틱톡 아이디" autocomplete="off"><div class="bn-who"></div><div class="row2"><button class="btn-ghost" data-c>취소</button><button class="btn-main" id="vf-ok">인증마크 주기</button></div>`);
  const hi = $('#vf-h', m), ok = $('#vf-ok', m), who = $('.bn-who', m);
  const upd = () => { const t = byHandle(hi.value); who.innerHTML = t ? `${avImg(t, 'av-xs')}<span>${nameHTML(t)}</span>` : (hi.value ? '<span class="muted">없는 아이디예요</span>' : ''); ok.textContent = t && t.verified ? '인증마크 빼기' : '인증마크 주기'; };
  hi.oninput = upd; upd(); $('[data-c]', m).onclick = () => m.close();
  ok.onclick = () => { const t = byHandle(hi.value); if (!t) return toast('아이디를 확인해주세요'); if (isDev(t)) return toast('개발자는 이미 인증돼 있어요'); t.verified = !t.verified; save('users'); m.close(); toast(t.verified ? `@${t.handle} 님에게 인증마크를 줬어요` : `@${t.handle} 님의 인증마크를 뺐어요`); onDone && onDone(); };
}

// ===== 버그 제보 → 볼파이트 저장소 → 개발자가 승인하면 코인 =====
// 볼파틱 2는 서버가 없어서, 제보는 볼파이트 저장소(d.tb)를 통해 개발자 폰으로 가요.
// 승인은 관리자 도장(볼파이트 관리자 도장)으로 찍어서, 다른 사람이 가짜로 승인할 수 없어요.
const BUG_REWARD = 10, BUG_GAP = 10 * 60 * 1000; // 같은 사람은 10분에 한 번
const unreadMail = () => (FIGHT.bugs || []).filter(b => !b.ok).length;
function bugReport(u) {
  const last = D.bugs.filter(b => b.uid === u.uid).sort((a, b) => b.t - a.t)[0];
  const m = modal(`<h3 class="m-title">${ic('bug')} 버그 제보</h3><p class="m-sub">개발자가 확인하고 승인하면 ${COIN} ${BUG_REWARD}코인을 드려요.</p>
    <div class="bug-who">${avImg(u, 'av-xs')}<span>${nameHTML(u)}</span><small class="muted">@${esc(u.handle)}</small></div>
    <textarea class="inp" id="bg-t" maxlength="300" rows="5" placeholder="어디서 어떤 문제가 생겼는지 적어주세요"></textarea><div class="err" id="bg-e"></div>
    <div class="row2"><button class="btn-ghost" data-c>취소</button><button class="btn-main" id="bg-ok">제보하기</button></div>`);
  $('[data-c]', m).onclick = () => m.close();
  $('#bg-ok', m).onclick = async () => {
    const t = $('#bg-t', m).value.trim(), e = $('#bg-e', m), ok = $('#bg-ok', m);
    if (t.length < 5) return e.textContent = '5자 이상 적어주세요';
    if (last && Date.now() - last.t < BUG_GAP) return e.textContent = `제보는 10분에 한 번 할 수 있어요 (${Math.ceil((BUG_GAP - (Date.now() - last.t)) / 60000)}분 남음)`;
    ok.disabled = true; ok.textContent = '보내는 중...'; e.textContent = '';
    const r = await fightAsk({ tpb: 'bug', h: u.handle, n: u.nick, m: t }, 'bugsent');
    if (!r || !r.ok) { ok.disabled = false; ok.textContent = '제보하기'; return e.textContent = (r && r.why) || '볼파이트 서버에 연결하지 못했어요. 잠시 뒤 다시 해 주세요'; }
    D.bugs.unshift({ id: 'b_' + uid6(), cid: r.i, uid: u.uid, text: t, t: Date.now(), st: 'wait' });
    save('bugs'); m.close(); toast('제보를 보냈어요! 개발자가 승인하면 코인이 들어와요');
  };
}
// 승인된 내 제보: 코인 받기 (볼파이트가 저장소에서 도장을 확인한 뒤 알려 줘요)
function bugPaid(d) {
  const u = me(); if (!u) return;
  u.coins += d.v; const b = D.bugs.find(x => x.cid === d.i); if (b) b.st = 'ok';
  save('users', 'bugs'); AUD.sfx('coin'); toast(`버그 제보가 승인됐어요! ${COIN} ${d.v}코인을 받았어요`);
}

screen('mailbox', (el, p) => {
  const u = me(); if (!isDev(u)) return back();
  p.tab = p.tab || 'bugs';
  fightHost(true); fightPost({ tpb: 'sync' });
  const seal = () => FIGHT.live && FIGHT.live.sg;
  const sealBox = () => seal() ? '' : `<div class="ml-seal">${ic('lock', 18)}<div><b>이 폰에 관리자 도장이 없어요</b><small>승인과 편지에는 볼파이트 관리자 도장이 필요해요. 도장 코드를 한 번 넣어 주세요.</small>
    <div class="ml-sealrow"><input class="inp" id="sg-c" type="password" placeholder="도장 코드" autocomplete="off"><button class="btn-main" id="sg-ok">넣기</button></div><div class="err" id="sg-e"></div>
    <button class="ml-new" data-newseal>${ic('plus', 14)} 도장 코드를 못 찾겠으면: 새 도장 만들기</button></div></div>`;
  const render = () => {
    const bugs = FIGHT.bugs, reps = D.reports;
    const who = id => { const x = D.users[id]; return x ? `${avImg(x, 'av-xs')}<div class="ml-who"><span>${nameHTML(x)}</span><small>@${esc(x.handle)}</small></div>` : `<img class="av-xs" src="${avatarSrc({})}" alt=""><div class="ml-who"><span class="muted">탈퇴한 사용자</span></div>`; };
    let body = '';
    if (p.tab === 'bugs') {
      body = !bugs ? `<div class="empty">${ic('mail', 44)}<p>볼파이트 서버에서 제보를 불러오는 중…</p></div>`
        : bugs.length ? bugs.slice().sort((a, b) => b.t - a.t).map(b => `<div class="ml ${b.ok ? '' : 'new'}" data-i="${esc(b.i)}"><div class="ml-top"><img class="av-xs" src="${avatarSrc({})}" alt=""><div class="ml-who"><span>${esc(b.n || '?')}</span><small>@${esc(b.h || '?')} · 볼파이트 ${esc(b.p)}</small></div><small class="muted">${ago(b.t)}</small></div>
          <p class="ml-text">${esc(b.m)}</p><div class="ml-acts">${b.ok ? `<small class="ml-okd">${ic('check', 14)} 승인함 · ${b.ok}코인</small>` : `<button class="sa ml-yes" data-ok>${ic('check', 14)} 승인 (+${BUG_REWARD}코인)</button>`}<button class="sa" data-del>지우기</button></div></div>`).join('')
          : `<div class="empty">${ic('mail', 44)}<p>버그 제보가 없어요</p></div>`;
    } else if (p.tab === 'letter') {
      body = `<div class="ml-form"><label class="lbl">받는 사람</label><div class="seg2 ml-to">${[['all', '모두'], ['in', '로그인한 사람'], ['ids', '아이디']].map(([k, l]) => `<button data-to="${k}" class="${(p.to || 'all') === k ? 'on' : ''}">${l}</button>`).join('')}</div>
        ${(p.to || 'all') === 'ids' ? '<input class="inp" id="lt-ids" placeholder="볼파이트 아이디 6자리 (여러 명은 쉼표로)" autocapitalize="characters">' : ''}
        <label class="lbl">제목</label><input class="inp" id="lt-h" maxlength="30" placeholder="편지 제목">
        <label class="lbl">내용</label><textarea class="inp" id="lt-b" maxlength="300" rows="5" placeholder="플레이어들에게 보낼 말"></textarea>
        <div class="ml-two"><div><label class="lbl">볼 선물 <small class="muted">없으면 0</small></label><input class="inp" id="lt-v" type="number" min="0" value="0" inputmode="numeric"></div><div><label class="lbl">보관 기간(일)</label><input class="inp" id="lt-d" type="number" min="1" max="365" value="30" inputmode="numeric"></div></div>
        <div class="err" id="lt-e"></div><button class="btn-main w100" id="lt-go">${ic('send', 18)} 우편함으로 보내기</button>
        <p class="muted sm">편지는 볼파이트 우편함(✉)으로 가요. ${FIGHT.live && FIGHT.live.sgOld ? '지금 도장은 원래 볼파이트 도장이라 <b>볼파틱 1·2 모두</b> 받아요.' : '지금 도장은 새 도장이라 <b>볼파틱 2에서만</b> 받아요 (볼파틱 1은 원래 도장으로 보낸 편지만 보여요).'}</p></div>`;
    } else {
      body = reps.map(r => { const t = D.users[r.to]; return `<div class="ml" data-rid="${r.id}"><div class="ml-top">${who(r.from)}<small class="muted">${ago(r.t)}</small></div><p class="ml-text"><b>@${esc(t ? t.handle : '?')}</b> 신고 · ${esc(r.reason)}${r.detail ? '<br>' + esc(r.detail) : ''}</p><div class="ml-acts">${t ? `<button class="sa" data-ban="${esc(t.handle)}">${ic('ban', 14)} 밴</button>` : ''}<button class="sa" data-rdel>지우기</button></div></div>`; }).join('') || `<div class="empty">${ic('mail', 44)}<p>신고가 없어요</p></div>`;
    }
    el.innerHTML = `<div class="hdr light"><button class="icon-btn" data-back>${ic('back')}</button><h2>개발자 우편함</h2>${seal() ? `<button class="ml-adm" data-adm>${ic('sliders', 16)} 어드민</button>` : '<span></span>'}</div>
      <div class="seg2 ml-tabs">${[['bugs', `버그 제보${unreadMail() ? ` <em class="ml-n">${unreadMail()}</em>` : ''}`], ['letter', '편지 쓰기'], ['reports', `신고 ${reps.length}`]].map(([k, l]) => `<button data-t="${k}" class="${p.tab === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      <div class="scroll ml-list">${p.tab !== 'reports' ? sealBox() : ''}${body}${seal() && p.tab === 'letter' ? `<button class="ml-new ml-new2" data-newseal>${ic('plus', 14)} 새 도장 만들기</button><button class="ml-new ml-new2" data-unban>${ic('ban', 14)} 추방(밴) 풀기</button>` : ''}</div>`;
  };
  el.onclick = async e => {
    const t = e.target.closest('[data-t]'); if (t) { p.tab = t.dataset.t; return render(); }
    const to = e.target.closest('[data-to]'); if (to) { p.to = to.dataset.to; return render(); }
    if (e.target.closest('[data-newseal]')) return makeSeal();
    if (e.target.closest('[data-adm]')) { go('fight', {}, 'zoom'); setTimeout(() => fightPost({ tpb: 'admin' }), 500); return; }
    if (e.target.closest('[data-unban]')) return unbanModal();
    if (e.target.closest('#sg-ok')) {
      const r = await fightAsk({ tpb: 'sgset', code: $('#sg-c', el).value }, 'sgres');
      if (r && r.ok) { if (FIGHT.live) FIGHT.live.sg = true; toast('관리자 도장을 이 폰에 넣었어요'); render(); } else $('#sg-e', el).textContent = '도장 코드가 맞지 않아요';
      return;
    }
    const card = e.target.closest('[data-i]');
    if (card && (e.target.closest('[data-ok]') || e.target.closest('[data-del]'))) {
      const okk = !!e.target.closest('[data-ok]'), btn = e.target.closest('button'); btn.disabled = true;
      const r = await fightAsk({ tpb: okk ? 'bugok' : 'bugdel', i: card.dataset.i, v: BUG_REWARD }, 'bugdone');
      if (r && r.ok) { toast(okk ? '승인했어요. 그 사람이 볼파이트에 접속하면 코인이 들어가요' : '지웠어요'); fightPost({ tpb: 'sync' }); }
      else { btn.disabled = false; toast((r && r.why) || '볼파이트 서버에 연결하지 못했어요'); }
      return;
    }
    if (e.target.closest('#lt-go')) {
      const er = $('#lt-e', el), btn = $('#lt-go', el); er.textContent = '';
      btn.disabled = true;
      const r = await fightAsk({ tpb: 'letter', to: p.to || 'all', ids: ($('#lt-ids', el) || {}).value || '', h: $('#lt-h', el).value, b: $('#lt-b', el).value, v: +$('#lt-v', el).value || 0, days: +$('#lt-d', el).value || 30 }, 'lettersent', 30000);
      btn.disabled = false;
      if (r && r.ok) { toast('편지를 보냈어요'); $('#lt-h', el).value = ''; $('#lt-b', el).value = ''; $('#lt-v', el).value = 0; }
      else er.textContent = (r && r.why) || '볼파이트 서버에 연결하지 못했어요';
      return;
    }
    const rc = e.target.closest('[data-rid]');
    if (rc && e.target.closest('[data-rdel]')) { D.reports = D.reports.filter(x => x.id !== rc.dataset.rid); save('reports'); return render(); }
    const bn = e.target.closest('[data-ban]'); if (bn) return banModal(bn.dataset.ban, render);
  };
  render();
  const pend = LS.get('sealPending', null);
  if (pend && !seal()) fightAsk({ tpb: 'sgset', code: pend.code }, 'sgres').then(r => { if (r && r.ok) { LS.set('sealPending', null); if (FIGHT.live) FIGHT.live.sg = true; toast('새 도장을 이 폰에 넣었어요!'); render(); } });
  const live = () => { if (!el.isConnected) return document.removeEventListener('fxbugs', live); if (p.tab === 'bugs') render(); };
  document.addEventListener('fxbugs', live);
  const live2 = () => { if (!el.isConnected) return document.removeEventListener('fxlive', live2); if (p.tab !== 'reports' && !!el._sg !== !!seal()) { el._sg = seal(); render(); } };
  el._sg = seal(); document.addEventListener('fxlive', live2);
});

// ===== 새 관리자 도장 만들기 =====
// 폰 안에서 P-256 도장(전자 서명 열쇠)을 만들어요. 도장 코드(비밀)는 이 폰에만 두고 적어 두게 하고,
// 확인용 열쇠(공개해도 되는 것)만 개발에 넣어 달라고 보내요. 열쇠가 들어간 새 앱이 나오면 우편함을 열 때 자동으로 넣어져요.
async function makeSeal() {
  const old = LS.get('sealPending', null);
  if (old && !(await ask('전에 만든 새 도장이 아직 앱에 안 들어갔어요. 새로 만들면 전에 만든 건 못 써요. 새로 만들까요?', '새로 만들기', true))) return showSeal(old);
  if (!window.crypto || !crypto.subtle) return toast('이 화면에서는 도장을 만들 수 없어요 (앱이나 https 주소에서 해 주세요)');
  try {
    const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    const j = await crypto.subtle.exportKey('jwk', kp.privateKey);
    const hex = b => [...Uint8Array.from(atob(b.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - b.length % 4) % 4)), c => c.charCodeAt(0))].map(x => x.toString(16).padStart(2, '0')).join('');
    if (!/^[A-Za-z0-9_-]{43}$/.test(j.d)) throw new Error('bad key');
    const sp = { code: 'BFT-' + j.d, pub: 'PUB-' + hex(j.x) + hex(j.y), t: Date.now() };
    LS.set('sealPending', sp); showSeal(sp);
  } catch (e) { toast('도장을 만들지 못했어요'); }
}
function showSeal(sp) {
  const m = modal(`<h3 class="m-title">${ic('lock')} 새 도장</h3>
    <div class="seal-box warn"><b>① 도장 코드 (비밀!)</b><small>꼭 메모장 같은 곳에 적어 두세요. 아무한테도 보내지 마세요. 이 코드가 있으면 누구나 관리자 일을 할 수 있어요.</small><code>${esc(sp.code)}</code><button class="sa" data-cp="code">${ic('copy', 14)} 복사</button></div>
    <div class="seal-box"><b>② 확인용 열쇠 (보내도 괜찮아요)</b><small>이건 Claude에게 보내 주세요. 게임에 넣어서 새 앱을 만들어 줄 거예요. 새 앱으로 업데이트한 뒤 개발자 우편함을 열면 도장이 자동으로 들어가요.</small><code>${esc(sp.pub)}</code><button class="sa" data-cp="pub">${ic('copy', 14)} 복사</button></div>
    <p class="muted sm">예전 도장도 계속 쓸 수 있어요. 새 도장은 볼파틱 2에서만 통해요(볼파틱 1은 예전 도장만).</p>
    <button class="btn-main w100" data-c>확인</button>`);
  $('[data-c]', m).onclick = () => m.close();
  $$('[data-cp]', m).forEach(b => b.onclick = () => navigator.clipboard.writeText(sp[b.dataset.cp]).then(() => toast('복사했어요'), () => toast('길게 눌러서 복사해 주세요')));
}

// 추방(밴) 풀기: 내 폰 또는 적은 볼파이트 아이디의 추방을 해제 (관리자 도장 필요)
function unbanModal() {
  const m = modal(`<h3 class="m-title">${ic('ban')} 추방(밴) 풀기</h3>
    <p class="m-sub">볼파이트 아이디를 넣으면 그 사람의 추방이 풀려요. 비워 두면 <b>이 폰</b>의 추방이 풀려요.</p>
    <input class="inp" id="ub-id" maxlength="6" autocapitalize="characters" autocomplete="off" placeholder="아이디 6자리 (비우면 내 폰)">
    <div class="err" id="ub-e"></div>
    <div class="row2"><button class="btn-ghost" data-c>취소</button><button class="btn-main" id="ub-go">풀기</button></div>`);
  $('[data-c]', m).onclick = () => m.close();
  $('#ub-go', m).onclick = async () => {
    const e = $('#ub-e', m), b = $('#ub-go', m), id = $('#ub-id', m).value.trim().toUpperCase();
    if (id && !/^[A-Z2-9]{6}$/.test(id)) return e.textContent = '아이디는 6자리예요 (영어 대문자·숫자)';
    b.disabled = true; b.textContent = '푸는 중...'; e.textContent = '';
    fightHost(true); const r = await fightAsk({ tpb: 'unban', id }, 'unbanres', 20000);
    b.disabled = false; b.textContent = '풀기';
    if (r && r.ok) { m.close(); toast(`추방을 풀었어요 (${esc(r.id)})`); }
    else e.textContent = (r && r.why) || '볼파이트 서버에 연결하지 못했어요';
  };
}
