// 메인 화면 / 설정 / 하는방법
import { h, $, $$, go, back, toast, esc, navBar, avatar, fmtN, ago, sheet, confirmBox, paintRange } from '../ui.js';
import { icon, mascot, ILLUS } from '../icons.js';
import { me, settings, setSetting, updateUser, logout, allPosts, getUser, resetAll } from '../store.js';
import { resolveProject, renderProject, aspectOf } from '../engine.js';

export function homeScreen() {
  const u = me();
  const el = h(`<div class="home">
    <header class="topbar"><div class="brand">${mascot('bob tiny')}<b>HEADBOP</b></div><button class="av-btn">${avatar(u, 34)}</button></header>
    <div class="scroll">
      <section class="hero">
        <div class="hero-txt"><small>안녕하세요, ${esc(u.name)}님</small><h2>사진 한 장이<br><em>비트</em>를 타기 시작해요</h2><p>AI가 머리와 손을 찾아 노래 박자에 맞춰 움직여요.</p></div>
        <div class="hero-prev"><canvas></canvas><span class="hero-bpm">${icon('music', 14)}<b>108</b> BPM</span></div>
      </section>
      <div class="main-btns">
        <button class="mb pri" data-g="editor"><span class="mb-ic">${icon('ai', 30)}</span><span class="mb-t"><b>작업하기</b><small>사진, 노래, AI로 헤드밥 만들기</small></span><span class="mb-go">${icon('back', 20)}</span></button>
        <div class="mb-row">
          <button class="mb" data-g="settings"><span class="mb-ic s">${icon('settings', 26)}</span><b>설정</b><small>계정 · 테마 · 녹화</small></button>
          <button class="mb" data-g="howto"><span class="mb-ic s">${icon('help', 26)}</span><b>하는방법</b><small>처음이라면 여기부터</small></button>
        </div>
      </div>
      <section class="sec"><div class="sec-h"><b>인기 쇼츠</b><button class="link" data-g="shorts">모두 보기</button></div><div class="hscroll shorts-row"></div></section>
      <section class="sec"><div class="sec-h"><b>동영상</b></div><div class="vlist"></div></section>
    </div></div>`);
  el.append(navBar('home'));
  el.addEventListener('click', e => {
    const g = e.target.closest('[data-g]')?.dataset.g; if (g) return go(g);
    if (e.target.closest('.av-btn')) go('channel', { id: u.id }, { root: true });
  });
  // 히어로 미리보기 (실시간 헤드밥 렌더)
  let raf, alive = true, proj;
  const cv = $('.hero-prev canvas', el), cx = cv.getContext('2d');
  resolveProject({ mode: 'photo', demo: { seed: 11, pal: 0 }, params: { bpm: 108 } }, 'hero').then(p => { proj = p; cv.width = 300; cv.height = Math.round(300 / aspectOf(p)); });
  const t0 = performance.now();
  const loop = now => { if (!alive) return; if (proj) renderProject(cx, proj, (now - t0) / 1000 * 108 / 60); raf = requestAnimationFrame(loop); };
  raf = requestAnimationFrame(loop);
  allPosts().then(ps => {
    const shorts = ps.filter(p => p.kind === 'short').slice(0, 10), vids = ps.filter(p => p.kind === 'video').slice(0, 8);
    $('.shorts-row', el).innerHTML = shorts.map(p => `<button class="sthumb" data-id="${p.id}"><img src="${p.thumb}" alt=""><span class="st-t">${esc(p.title)}</span><span class="st-v">${icon('play', 12)}${fmtN(p.views)}</span></button>`).join('') || '<p class="empty-s">아직 쇼츠가 없어요</p>';
    $('.vlist', el).innerHTML = vids.map(p => videoCard(p)).join('') || '<p class="empty-s">아직 동영상이 없어요</p>';
    $('.shorts-row', el).onclick = e => { const id = e.target.closest('[data-id]')?.dataset.id; if (id) go('shorts', { start: id, list: shorts.map(p => p.id) }); };
    $('.vlist', el).onclick = videoCardClick;
  });
  return { el, destroy() { alive = false; cancelAnimationFrame(raf); } };
}
export function videoCard(p) {
  const o = getUser(p.owner) || { name: '알 수 없음', id: 'x' };
  return `<div class="vcard" data-id="${p.id}"><div class="vthumb"><img src="${p.thumb}" alt="">${p.kind === 'short' ? `<span class="vbadge">${icon('shorts', 12)}쇼츠</span>` : ''}</div>
   <div class="vmeta"><button class="vav" data-ch="${o.id}">${avatar(o, 36)}</button><div><b>${esc(p.title)}</b><small>${esc(o.name)} · 조회수 ${fmtN(p.views)}회 · ${ago(p.created)}</small></div></div></div>`;
}
export function videoCardClick(e) {
  const ch = e.target.closest('[data-ch]')?.dataset.ch; if (ch) return go('channel', { id: ch });
  const id = e.target.closest('[data-id]')?.dataset.id; if (id) go('watch', { id });
}

export function settingsScreen() {
  const s = settings(); let u = me();
  const COLORS = ['#5ee6eb', '#ff7ab6', '#b6f36a', '#ffb35c', '#a58bff'];
  const el = h(`<div class="page">
    <header class="topbar"><button class="icon-btn bk">${icon('back')}</button><b class="tt">설정</b><span></span></header>
    <div class="scroll pad">
      <div class="card prof"><button class="prof-av">${avatar(u, 64)}<span class="cam">${icon('edit', 14)}</span></button>
        <div class="grow"><label class="mini">닉네임</label><input class="inp" name="name" value="${esc(u.name)}" maxlength="20"><label class="mini">채널 소개</label><input class="inp" name="bio" value="${esc(u.bio || '')}" maxlength="60" placeholder="채널을 소개해 주세요"></div></div>
      <button class="btn pri save-prof">${icon('check', 18)}프로필 저장</button>
      <h4>테마 색상</h4><div class="card swatches">${COLORS.map(c => `<button class="sw ${c === s.accent ? 'on' : ''}" data-c="${c}" style="--c:${c}"></button>`).join('')}</div>
      <h4>작업</h4><div class="card list">
        <div class="li"><span>${icon('music', 20)}기본 템포</span><b class="bpmv">${s.defaultBpm} BPM</b></div>
        <input type="range" class="rng" min="60" max="180" value="${s.defaultBpm}" name="defaultBpm">
        <div class="li"><span>${icon('rec', 20)}녹화 길이</span><div class="seg mini-seg rec">${[5, 8, 15, 30].map(v => `<button data-v="${v}" class="${v === s.recSec ? 'on' : ''}">${v}초</button>`).join('')}</div></div>
        <div class="li"><span>${icon('film', 20)}미리보기 화질</span><div class="seg mini-seg q">${[['low', '절약'], ['high', '고화질']].map(([v, l]) => `<button data-v="${v}" class="${v === s.quality ? 'on' : ''}">${l}</button>`).join('')}</div></div>
      </div>
      <h4>피드</h4><div class="card list">
        <label class="li"><span>${icon('play', 20)}쇼츠 자동 재생</span><input type="checkbox" class="tg" name="autoplay" ${s.autoplay ? 'checked' : ''}></label>
        <label class="li"><span>${icon('vol', 20)}쇼츠 소리 켜고 시작</span><input type="checkbox" class="tg" name="feedSound" ${s.feedSound ? 'checked' : ''}></label>
        <label class="li"><span>${icon('vibrate', 20)}진동 피드백</span><input type="checkbox" class="tg" name="vibrate" ${s.vibrate ? 'checked' : ''}></label>
      </div>
      <h4>계정</h4><div class="card list">
        <div class="li"><span>${icon('mail', 20)}이메일</span><small>${esc(u.email.endsWith('@guest.local') ? '게스트 계정' : u.email)}</small></div>
        <button class="li act logout"><span>${icon('logout', 20)}로그아웃</span></button>
        <button class="li act danger reset"><span>${icon('trash', 20)}앱 데이터 모두 초기화</span></button>
      </div>
      <p class="ver">HEADBOP 1.0 · AI 헤드밥 자동 생성기</p>
    </div></div>`);
  $('.bk', el).onclick = () => back();
  const avIn = h('<input type="file" accept="image/*" hidden>'); el.append(avIn);
  $('.prof-av', el).onclick = () => avIn.click();
  avIn.onchange = async () => {
    const f = avIn.files[0]; if (!f) return; const bmp = await createImageBitmap(f); const c = document.createElement('canvas'); c.width = c.height = 160;
    const sc = Math.max(160 / bmp.width, 160 / bmp.height); c.getContext('2d').drawImage(bmp, (160 - bmp.width * sc) / 2, (160 - bmp.height * sc) / 2, bmp.width * sc, bmp.height * sc);
    u = updateUser(u.id, { avatar: c.toDataURL('image/jpeg', .85) }); $('.prof-av', el).innerHTML = avatar(u, 64) + `<span class="cam">${icon('edit', 14)}</span>`; toast('프로필 사진을 바꿨어요');
  };
  $('.save-prof', el).onclick = () => { const n = $('[name=name]', el).value.trim(); if (!n) return toast('닉네임을 입력해 주세요'); updateUser(u.id, { name: n, bio: $('[name=bio]', el).value.trim() }); toast('저장했어요'); };
  $('.swatches', el).onclick = e => { const c = e.target.closest('[data-c]')?.dataset.c; if (!c) return; setSetting('accent', c); $$('.sw', el).forEach(b => b.classList.toggle('on', b.dataset.c === c)); };
  const r = $('.rng', el); paintRange(r); r.oninput = () => { paintRange(r); $('.bpmv', el).textContent = r.value + ' BPM'; setSetting('defaultBpm', +r.value); };
  const segs = (sel, key, num) => { $(sel, el).onclick = e => { const v = e.target.closest('[data-v]')?.dataset.v; if (!v) return; setSetting(key, num ? +v : v); $$(sel + ' button', el).forEach(b => b.classList.toggle('on', b.dataset.v === v)); }; };
  segs('.rec', 'recSec', true); segs('.q', 'quality');
  $$('.tg', el).forEach(t => t.onchange = () => setSetting(t.name, t.checked));
  $('.logout', el).onclick = async () => { if (await confirmBox('로그아웃할까요?', '로그아웃')) { logout(); go('auth', {}, { root: true }); } };
  $('.reset', el).onclick = async () => { if (await confirmBox('모든 계정, 영상, 설정이 삭제돼요. 계속할까요?', '초기화')) { await resetAll(); location.reload(); } };
  return { el };
}

export function howtoScreen() {
  const steps = [
    ['photo', '사진 선택하기', '작업하기에서 <b>사진 선택하기</b>를 눌러 캐릭터나 인물 사진을 골라요. AI가 얼굴과 손 위치를 자동으로 찾아줘요. 위치가 어긋나면 <b>점 편집</b>으로 직접 옮길 수 있어요.'],
    ['parts', '부위별로 이어붙이기', '<b>부위별 사진</b> 탭에서 배경, 몸, 머리, 왼손, 오른손을 따로 올려요. 조각들을 이어붙여 움직이기 때문에 그림이 늘어나거나 일그러지지 않아요. 투명 PNG가 가장 자연스럽고, 일반 사진은 <b>가장자리 부드럽게</b>를 켜세요.'],
    ['song', '노래 추가하기', '<b>노래 추가하기</b>로 음악 파일을 넣으면 AI가 BPM과 첫 박 위치를 분석해서 템포를 자동으로 맞춰요. 노래가 없으면 <b>드럼</b>을 켜서 비트를 만들 수 있어요.'],
    ['sliders', '움직임 다듬기', '<b>템포</b> 박자 속도, <b>바운스</b> 끄덕임 크기, <b>기울기</b> 고개 각도, <b>손</b> 손 움직임, <b>스냅</b> 박자를 딱딱 끊는 정도예요. 스타일은 기본, 더블, 스윙, 좌우 중에 골라요.'],
    ['ai', 'AI에게 부탁하기', '작업 화면 오른쪽 위 <b>AI</b> 버튼을 눌러 원하는 느낌을 적어요. "힙합 느낌으로 크게 끄덕여줘", "120 BPM 좌우로", "손은 가만히" 처럼 말하면 그대로 만들어져요.'],
    ['post', '저장하고 게시하기', '<b>영상 저장</b>으로 동영상 파일을 만들거나 <b>게시하기</b>로 쇼츠/동영상에 바로 올려요. 다른 채널을 <b>구독</b>하면 구독 탭에서 새 영상을 모아볼 수 있어요.'],
  ];
  const el = h(`<div class="page">
    <header class="topbar"><button class="icon-btn bk">${icon('back')}</button><b class="tt">하는방법</b><span></span></header>
    <div class="scroll pad howto">
      <div class="steps-dots">${steps.map((_, i) => `<i class="${i ? '' : 'on'}"></i>`).join('')}</div>
      <div class="steps">${steps.map(([il, t, d], i) => `<article class="step"><div class="ill">${ILLUS[il]}</div><span class="num">STEP ${i + 1}</span><h3>${t}</h3><p>${d}</p></article>`).join('')}</div>
      <h4>자주 묻는 질문</h4>
      <details class="card faq"><summary>사진이 움직일 때 배경이 같이 늘어나요</summary><p>한 장 사진 모드는 머리 주변을 부드럽게 변형해요. 점 편집에서 머리 원 크기를 줄이거나, 부위별 사진 모드를 쓰면 배경이 전혀 변하지 않아요.</p></details>
      <details class="card faq"><summary>BPM이 노래와 조금 안 맞아요</summary><p>탭 템포를 켜고 미리보기를 박자에 맞춰 4번 이상 두드리면 정확하게 맞춰져요. 템포 슬라이더로 미세 조정도 가능해요.</p></details>
      <details class="card faq"><summary>영상은 어디에 저장되나요?</summary><p>영상 저장을 누르면 기기에 동영상 파일로 내려받아져요. 게시한 영상은 이 기기의 앱 저장소에 보관돼요.</p></details>
      <button class="btn pri big go-ed">${icon('ai', 20)}지금 만들러 가기</button>
    </div></div>`);
  $('.bk', el).onclick = () => back();
  $('.go-ed', el).onclick = () => go('editor', {}, { replace: true });
  const st = $('.steps', el); st.onscroll = () => { const i = Math.round(st.scrollLeft / st.clientWidth); $$('.steps-dots i', el).forEach((d, j) => d.classList.toggle('on', i === j)); };
  return { el };
}
