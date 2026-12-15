// 쇼츠 피드 / 동영상 보기 / 채널 / 구독 / 업로드
import { h, $, $$, go, back, toast, esc, navBar, avatar, fmtN, ago, sheet, confirmBox, createSheet } from '../ui.js';
import { icon } from '../icons.js';
import { me, getUser, users, allPosts, getPost, deletePost, addView, isSub, toggleSub, subCount, isLiked, toggleLike, likeCount, comments, addComment, settings, uid } from '../store.js';
import { resolveProject, renderProject, aspectOf } from '../engine.js';
import { audio } from '../audio.js';
import { videoCard, videoCardClick } from './home.js';

const urls = new Map();
const videoURL = p => { if (!urls.has(p.id)) urls.set(p.id, URL.createObjectURL(p.video)); return urls.get(p.id); };
const songBufs = new Map();
async function songBuffer(p) { const s = p.project?.song; if (!s?.blob) return null; if (!songBufs.has(p.id)) songBufs.set(p.id, audio.decode(s.blob).catch(() => null)); return songBufs.get(p.id); }

function subBtn(chId, cls = '') {
  if (chId === me()?.id) return '';
  const on = isSub(chId);
  return `<button class="sub-btn ${cls} ${on ? 'on' : ''}" data-sub="${chId}">${on ? icon('bell', 15) + '구독중' : '구독'}</button>`;
}
function handleSub(e) {
  const b = e.target.closest('[data-sub]'); if (!b) return false;
  const id = b.dataset.sub, on = toggleSub(id); toast(on ? `${getUser(id).name} 채널을 구독했어요` : '구독을 취소했어요');
  $$(`[data-sub="${id}"]`).forEach(x => { x.classList.toggle('on', on); x.innerHTML = on ? icon('bell', 15) + '구독중' : '구독'; });
  $$(`[data-subcount="${id}"]`).forEach(x => x.textContent = fmtN(subCount(id)));
  $$(`.sf-plus[data-ch="${id}"]`).forEach(x => x.hidden = on);
  return true;
}
function commentsSheet(post, onChange) {
  const b = h(`<div class="cmt-box"><div class="cmts"></div><form class="cmt-in">${avatar(me(), 32)}<input placeholder="댓글 추가..." maxlength="200"><button aria-label="보내기">${icon('send', 18)}</button></form></div>`);
  const draw = () => { const cs = comments(post.id); $('.cmts', b).innerHTML = cs.length ? cs.map(c => { const u = getUser(c.u) || { name: '알 수 없음', id: 'x' }; return `<div class="cmt">${avatar(u, 32)}<div><small>${esc(u.name)} · ${ago(c.at)}</small><p>${esc(c.t)}</p></div></div>`; }).join('') : '<p class="empty-s">첫 댓글을 남겨보세요</p>'; };
  draw(); sheet(`댓글 ${comments(post.id).length}`, b, { cls: 'tall' });
  $('.cmt-in', b).onsubmit = e => { e.preventDefault(); const i = $('input', b), t = i.value.trim(); if (!t) return; addComment(post.id, t); i.value = ''; draw(); onChange?.(); };
}
async function share(p) {
  const text = `HEADBOP | ${p.title}`;
  try { if (navigator.share) { await navigator.share({ title: 'HEADBOP', text }); return; } await navigator.clipboard.writeText(text); toast('공유 문구를 복사했어요'); } catch { /* 취소 */ }
}

// ---------------- 쇼츠 ----------------
export function shortsScreen({ start, list } = {}) {
  let sound = settings().feedSound;
  const el = h(`<div class="shorts"><header class="sh-top"><b>쇼츠</b><button class="icon-btn snd" aria-label="소리">${icon(sound ? 'vol' : 'mute')}</button></header><div class="sf"></div></div>`);
  el.append(navBar('shorts'));
  const feed = $('.sf', el); let posts = [], active = null, raf, alive = true, io;
  const item = p => {
    const o = getUser(p.owner) || { id: 'x', name: '알 수 없음', handle: 'unknown' }, liked = isLiked(p.id), song = p.project?.song?.name;
    return `<section class="sf-item" data-id="${p.id}">
      <div class="sf-media"><img class="sf-blur" src="${p.thumb}" alt="">${p.video ? `<video playsinline loop ${sound ? '' : 'muted'} preload="metadata" poster="${p.thumb}"></video>` : '<canvas></canvas>'}</div>
      <div class="sf-pause">${icon('play', 54)}</div><div class="sf-hearts"></div>
      <div class="sf-rail">
        <div class="sf-avw"><button class="sf-av" data-ch="${o.id}">${avatar(o, 46)}</button>${o.id !== me().id ? `<button class="sf-plus" data-sub="${o.id}" data-ch="${o.id}" ${isSub(o.id) ? 'hidden' : ''} aria-label="구독">${icon('plus', 14)}</button>` : ''}</div>
        <button class="sf-like ${liked ? 'on' : ''}">${icon(liked ? 'heartF' : 'heart', 30)}<small>${fmtN(likeCount(p))}</small></button>
        <button class="sf-cmt">${icon('comment', 30)}<small>${fmtN(comments(p.id).length)}</small></button>
        <button class="sf-share">${icon('share', 30)}<small>공유</small></button>
      </div>
      <div class="sf-info"><div class="sf-ch"><button class="sf-name" data-ch="${o.id}">@${esc(o.handle)}</button>${subBtn(o.id, 'sm')}</div>
        <p class="sf-title">${esc(p.title)}</p><div class="sf-music">${icon('music', 14)}<span class="mq"><span>${esc(song || 'Headbop 오리지널 비트')} · ${esc(o.name)}</span></span></div></div>
      <div class="sf-prog"><i></i></div></section>`;
  };
  function deactivate() {
    if (!active) return; const { node } = active; const v = $('video', node); if (v) v.pause(); audio.stopSong(); node.classList.remove('paused'); active = null;
  }
  async function activate(node) {
    if (active?.node === node) return; deactivate();
    const p = posts.find(x => x.id === node.dataset.id); if (!p) return;
    const a = active = { node, p, t0: performance.now(), paused: !settings().autoplay };
    addView(p);
    const v = $('video', node);
    if (v) { if (!v.src) v.src = videoURL(p); v.muted = !sound; if (!a.paused) v.play().catch(() => { v.muted = true; v.play().catch(() => { }); }); }
    else {
      a.proj = await resolveProject(p.project, p.id); if (active !== a) return;
      const c = $('canvas', node), ar = aspectOf(a.proj); c.width = 720; c.height = Math.round(720 / ar); a.ctx = c.getContext('2d');
      a.buf = await songBuffer(p); if (active !== a) return;
      if (a.buf && sound && !a.paused) audio.playSong(a.buf, 0);
    }
    node.classList.toggle('paused', a.paused);
  }
  function loop(now) {
    if (!alive) return;
    const a = active;
    if (a?.proj && a.ctx) {
      const pr = a.proj.params; if (!a.paused) a.beats = a.buf && audio.playing ? (audio.songPos() - (a.p.project.song.firstBeat || 0)) * pr.bpm / 60 : (now - a.t0) / 1000 * pr.bpm / 60;
      renderProject(a.ctx, a.proj, a.beats || 0);
      if (!a.paused && pr.drum && !(a.buf && audio.playing) && sound) audio.drums(a.beats, pr.bpm, pr.style);
      $('.sf-prog i', a.node).style.width = ((a.beats || 0) % 16 / 16 * 100) + '%';
    } else if (a) { const v = $('video', a.node); if (v?.duration) $('.sf-prog i', a.node).style.width = (v.currentTime / v.duration * 100) + '%'; }
    raf = requestAnimationFrame(loop);
  }
  function togglePause() {
    const a = active; if (!a) return; a.paused = !a.paused; a.node.classList.toggle('paused', a.paused);
    const v = $('video', a.node);
    if (v) a.paused ? v.pause() : v.play().catch(() => { });
    else if (a.paused) { audio.stopSong(); a.pb = a.beats; } else { a.t0 = performance.now() - (a.pb || 0) * 60000 / a.proj.params.bpm; if (a.buf && sound) audio.playSong(a.buf, 0); audio.resetDrums(); }
  }
  function like(node, force) {
    const p = posts.find(x => x.id === node.dataset.id); if (!p) return;
    if (force && isLiked(p.id)) return;
    const on = toggleLike(p.id), b = $('.sf-like', node); b.classList.toggle('on', on); b.innerHTML = icon(on ? 'heartF' : 'heart', 30) + `<small>${fmtN(likeCount(p))}</small>`;
  }
  let lastTap = 0, tapT;
  feed.addEventListener('click', e => {
    audio.ensure();
    if (handleSub(e)) return;
    const node = e.target.closest('.sf-item'); if (!node) return;
    const ch = e.target.closest('[data-ch]'); if (ch) return go('channel', { id: ch.dataset.ch });
    if (e.target.closest('.sf-like')) return like(node);
    const p = posts.find(x => x.id === node.dataset.id);
    if (e.target.closest('.sf-cmt')) return commentsSheet(p, () => { $('.sf-cmt small', node).textContent = fmtN(comments(p.id).length); });
    if (e.target.closest('.sf-share')) return share(p);
    if (e.target.closest('.sf-media, .sf-pause')) {
      const now = Date.now();
      if (now - lastTap < 280) { clearTimeout(tapT); like(node, true); const r = node.getBoundingClientRect(), hrt = h(`<span class="burst">${icon('heartF', 90)}</span>`); hrt.style.left = (e.clientX - r.left) + 'px'; hrt.style.top = (e.clientY - r.top) + 'px'; $('.sf-hearts', node).append(hrt); setTimeout(() => hrt.remove(), 900); lastTap = 0; }
      else { lastTap = now; tapT = setTimeout(togglePause, 280); }
    }
  });
  $('.snd', el).onclick = () => {
    audio.ensure(); sound = !sound; $('.snd', el).innerHTML = icon(sound ? 'vol' : 'mute');
    const a = active; if (!a) return; const v = $('video', a.node);
    if (v) v.muted = !sound; else if (a.buf) { if (sound && !a.paused) { audio.playSong(a.buf, 0); } else audio.stopSong(); }
  };
  allPosts().then(all => {
    posts = list ? list.map(id => all.find(p => p.id === id)).filter(Boolean) : all.filter(p => p.kind === 'short');
    if (!posts.length) { feed.innerHTML = `<div class="empty"><span class="e-ic">${icon('shorts', 40)}</span><b>아직 쇼츠가 없어요</b><p>첫 헤드밥을 만들어 올려보세요</p><button class="btn pri" data-go>${icon('ai', 18)}헤드밥 만들기</button></div>`; $('[data-go]', feed).onclick = () => go('editor'); return; }
    feed.innerHTML = posts.map(item).join('');
    io = new IntersectionObserver(es => es.forEach(en => { if (en.isIntersecting && en.intersectionRatio > .6) activate(en.target); }), { root: feed, threshold: [.6] });
    $$('.sf-item', feed).forEach(n => io.observe(n));
    if (start) { const n = $(`.sf-item[data-id="${start}"]`, feed); if (n) feed.scrollTop = n.offsetTop; }
  });
  raf = requestAnimationFrame(loop);
  return { el, destroy() { alive = false; cancelAnimationFrame(raf); io?.disconnect(); deactivate(); audio.stopSong(); } };
}

// ---------------- 동영상 보기 ----------------
export function watchScreen({ id }) {
  const el = h(`<div class="watch"><div class="w-player"><button class="icon-btn w-bk" aria-label="뒤로">${icon('back')}</button></div><div class="scroll w-body"></div></div>`);
  let raf, alive = true, st = { paused: false };
  $('.w-bk', el).onclick = () => back();
  (async () => {
    const p = await getPost(id); if (!p || !alive) { $('.w-body', el).innerHTML = '<p class="empty-s">영상을 찾을 수 없어요</p>'; return; }
    addView(p);
    const o = getUser(p.owner) || { id: 'x', name: '알 수 없음', handle: '' }, pl = $('.w-player', el);
    if (p.video) pl.insertAdjacentHTML('afterbegin', `<video src="${videoURL(p)}" controls autoplay playsinline loop></video>`);
    else {
      pl.insertAdjacentHTML('afterbegin', `<canvas></canvas><button class="w-pp" aria-label="재생/정지">${icon('pause', 26)}</button>`);
      const proj = await resolveProject(p.project, p.id), c = $('canvas', pl), x = c.getContext('2d'); c.width = 720; c.height = Math.round(720 / aspectOf(proj));
      const buf = await songBuffer(p); if (buf) audio.playSong(buf, 0);
      let t0 = performance.now(), b = 0;
      const loop = now => { if (!alive) return; if (!st.paused) { b = buf && audio.playing ? (audio.songPos() - (p.project.song.firstBeat || 0)) * proj.params.bpm / 60 : (now - t0) / 1000 * proj.params.bpm / 60; if (proj.params.drum && !buf) audio.drums(b, proj.params.bpm, proj.params.style); } renderProject(x, proj, b); raf = requestAnimationFrame(loop); };
      raf = requestAnimationFrame(loop);
      $('.w-pp', pl).onclick = () => { st.paused = !st.paused; $('.w-pp', pl).innerHTML = icon(st.paused ? 'play' : 'pause', 26); if (st.paused) { audio.stopSong(); st.b = b; } else { t0 = performance.now() - b * 60000 / proj.params.bpm; if (buf) audio.playSong(buf, 0); audio.resetDrums(); } };
    }
    const body = $('.w-body', el);
    const draw = () => {
      const liked = isLiked(p.id);
      body.innerHTML = `<h2 class="w-title">${esc(p.title)}</h2><small class="w-sub">조회수 ${fmtN(p.views)}회 · ${ago(p.created)}</small>
      <div class="w-ch"><button data-ch="${o.id}">${avatar(o, 42)}</button><div class="grow"><b>${esc(o.name)}</b><small>구독자 <span data-subcount="${o.id}">${fmtN(subCount(o.id))}</span>명</small></div>${subBtn(o.id)}</div>
      <div class="w-acts"><button class="pill w-like ${liked ? 'on' : ''}">${icon(liked ? 'heartF' : 'heart', 18)}${fmtN(likeCount(p))}</button><button class="pill w-share">${icon('share', 18)}공유</button>${p.video ? `<a class="pill" download="headbop_${p.id}" href="${videoURL(p)}">${icon('download', 18)}저장</a>` : ''}</div>
      <div class="card w-desc">${esc(p.desc || '설명이 없어요').replace(/\n/g, '<br>')}</div>
      <h4>댓글 ${comments(p.id).length}</h4>
      <form class="cmt-in">${avatar(me(), 32)}<input placeholder="댓글 추가..." maxlength="200"><button aria-label="보내기">${icon('send', 18)}</button></form>
      <div class="cmts">${comments(p.id).map(c => { const u = getUser(c.u) || { name: '?', id: 'x' }; return `<div class="cmt">${avatar(u, 32)}<div><small>${esc(u.name)} · ${ago(c.at)}</small><p>${esc(c.t)}</p></div></div>`; }).reverse().join('')}</div>
      <h4>다음 동영상</h4><div class="vlist next"></div>`;
      allPosts().then(ps => { const nx = $('.next', body); if (nx) nx.innerHTML = ps.filter(x => x.id !== p.id && x.kind === 'video').concat(ps.filter(x => x.id !== p.id && x.kind === 'short')).slice(0, 8).map(videoCard).join(''); });
    };
    draw();
    body.addEventListener('click', e => {
      if (handleSub(e)) return;
      if (e.target.closest('.w-like')) { toggleLike(p.id); return draw(); }
      if (e.target.closest('.w-share')) return share(p);
      if (e.target.closest('.next')) { const vid = e.target.closest('[data-id]')?.dataset.id; if (vid && !e.target.closest('[data-ch]')) return go('watch', { id: vid }, { replace: true }); return videoCardClick(e); }
      const ch = e.target.closest('[data-ch]')?.dataset.ch; if (ch) go('channel', { id: ch });
    });
    body.addEventListener('submit', e => { e.preventDefault(); const i = $('.cmt-in input', body), t = i.value.trim(); if (t) { addComment(p.id, t); draw(); } });
  })();
  return { el, destroy() { alive = false; cancelAnimationFrame(raf); audio.stopSong(); $('video', el)?.pause(); } };
}

// ---------------- 채널 ----------------
export function channelScreen({ id, tab = 'short' }) {
  const u = getUser(id), mine = id === me()?.id;
  if (!u) { const el = h(`<div class="page"><header class="topbar"><button class="icon-btn bk">${icon('back')}</button><b class="tt">채널</b><span></span></header><p class="empty-s">채널을 찾을 수 없어요</p></div>`); $('.bk', el).onclick = () => back(); return { el }; }
  const hue = [...u.id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7);
  const el = h(`<div class="channel">
    <header class="topbar ch-top"><button class="icon-btn bk" aria-label="뒤로">${icon('back')}</button><b class="tt">@${esc(u.handle)}</b>${mine ? `<button class="icon-btn set" aria-label="설정">${icon('settings')}</button>` : '<span></span>'}</header>
    <div class="scroll">
      <div class="ch-banner" style="--h:${hue}"><svg viewBox="0 0 400 120" preserveAspectRatio="none"><path d="M0 80 Q60 30 120 70 T240 60 T400 50 V120 H0z" fill="rgba(0,0,0,.25)"/><path d="M0 95 Q80 60 160 90 T320 80 T400 85 V120 H0z" fill="rgba(0,0,0,.3)"/></svg><div class="ch-eq">${Array.from({ length: 18 }, (_, i) => `<i style="--d:${(i * .13 % .8).toFixed(2)}s"></i>`).join('')}</div></div>
      <div class="ch-head">${avatar(u, 84)}<h2>${esc(u.name)}</h2><small>@${esc(u.handle)} · 구독자 <b data-subcount="${u.id}">${fmtN(subCount(u.id))}</b>명 · 영상 <b class="cnt">0</b>개</small>${u.bio ? `<p>${esc(u.bio)}</p>` : ''}
        <div class="ch-act">${mine ? `<button class="btn ghost ed-prof">${icon('edit', 16)}프로필 편집</button><button class="btn pri mk">${icon('plus', 16)}만들기</button>` : subBtn(u.id, 'lg')}</div></div>
      <div class="seg ch-tabs"><button data-t="short">${icon('shorts', 16)}쇼츠</button><button data-t="video">${icon('film', 16)}동영상</button></div>
      <div class="ch-list"></div>
    </div></div>`);
  el.append(navBar(mine ? 'me' : ''));
  if (mine) $('.bk', el).style.visibility = 'hidden';
  let posts = [];
  const draw = () => {
    $$('.ch-tabs button', el).forEach(b => b.classList.toggle('on', b.dataset.t === tab));
    const ps = posts.filter(p => p.kind === tab), L = $('.ch-list', el);
    if (!ps.length) { L.innerHTML = `<div class="empty sm"><span class="e-ic">${icon(tab === 'short' ? 'shorts' : 'film', 34)}</span><b>${tab === 'short' ? '쇼츠' : '동영상'}가 아직 없어요</b>${mine ? `<button class="btn pri" data-mk>${icon('plus', 16)}올리기</button>` : ''}</div>`; return; }
    L.innerHTML = tab === 'short'
      ? `<div class="grid3">${ps.map(p => `<button class="gthumb" data-id="${p.id}"><img src="${p.thumb}" alt=""><span class="st-v">${icon('play', 12)}${fmtN(p.views)}</span>${mine ? `<span class="gdel" data-del="${p.id}" role="button" aria-label="삭제">${icon('trash', 14)}</span>` : ''}</button>`).join('')}</div>`
      : `<div class="vlist">${ps.map(p => videoCard(p).replace('<div class="vthumb">', `<div class="vthumb">${mine ? `<span class="gdel" data-del="${p.id}" role="button" aria-label="삭제">${icon('trash', 14)}</span>` : ''}`)).join('')}</div>`;
  };
  const load = () => allPosts().then(all => { posts = all.filter(p => p.owner === id); $('.cnt', el).textContent = posts.length; draw(); });
  load();
  el.addEventListener('click', async e => {
    if (handleSub(e)) return;
    const t = e.target.closest('.ch-tabs [data-t]')?.dataset.t; if (t) { tab = t; return draw(); }
    if (e.target.closest('.bk')) return back();
    if (e.target.closest('.set, .ed-prof')) return go('settings');
    if (e.target.closest('.mk, [data-mk]')) return createSheet();
    const del = e.target.closest('[data-del]')?.dataset.del;
    if (del) { e.stopPropagation(); if (await confirmBox('이 영상을 삭제할까요?', '삭제')) { await deletePost(del); toast('삭제했어요'); load(); } return; }
    const pid = e.target.closest('.ch-list [data-id]')?.dataset.id;
    if (pid && !e.target.closest('[data-ch]')) { const ps = posts.filter(p => p.kind === tab); return tab === 'short' ? go('shorts', { start: pid, list: ps.map(p => p.id) }) : go('watch', { id: pid }); }
  });
  return { el };
}

// ---------------- 구독 ----------------
export function subsScreen() {
  const m = me(), subs = (m.subs || []).map(getUser).filter(Boolean);
  const el = h(`<div class="subs"><header class="topbar"><b class="tt l">구독</b><span></span></header><div class="scroll"></div></div>`);
  el.append(navBar('subs'));
  const S = $('.scroll', el);
  allPosts().then(all => {
    const recs = Object.values(users()).filter(u => u.id !== m.id && !(m.subs || []).includes(u.id) && (u.demo || all.some(p => p.owner === u.id)));
    const recHTML = recs.length ? `<h4 class="padx">추천 채널</h4><div class="recs">${recs.map(u => `<div class="rec" data-ch="${u.id}">${avatar(u, 48)}<div class="grow"><b>${esc(u.name)}</b><small>구독자 <span data-subcount="${u.id}">${fmtN(subCount(u.id))}</span>명</small></div>${subBtn(u.id, 'sm')}</div>`).join('')}</div>` : '';
    if (!subs.length) { S.innerHTML = `<div class="empty"><span class="e-ic">${icon('subs', 40)}</span><b>구독한 채널이 없어요</b><p>마음에 드는 채널을 구독하면 새 영상을 여기서 모아볼 수 있어요</p></div>${recHTML}`; return; }
    const ps = all.filter(p => m.subs.includes(p.owner));
    S.innerHTML = `<div class="hscroll sub-avs">${subs.map(u => `<button data-ch="${u.id}">${avatar(u, 56)}<small>${esc(u.name)}</small></button>`).join('')}</div>
      <div class="vlist">${ps.map(videoCard).join('') || '<p class="empty-s">아직 새 영상이 없어요</p>'}</div>${recHTML}`;
  });
  S.addEventListener('click', e => {
    if (handleSub(e)) return;
    const ch = e.target.closest('[data-ch]')?.dataset.ch; if (ch) return go('channel', { id: ch });
    const id = e.target.closest('[data-id]')?.dataset.id; if (id) go('watch', { id });
  });
  return { el };
}

// ---------------- 업로드 ----------------
export function uploadScreen() {
  const el = h(`<div class="page"><header class="topbar"><button class="icon-btn bk">${icon('back')}</button><b class="tt">동영상 올리기</b><span></span></header>
    <div class="scroll pad upload">
      <button class="up-drop"><span class="e-ic">${icon('upload', 36)}</span><b>동영상 선택하기</b><small>MP4 · WEBM · MOV · 세로 영상은 쇼츠로 추천돼요</small></button>
      <video class="up-prev" controls playsinline hidden></video>
      <form class="post-form" hidden>
        <label class="mini">제목</label><input class="inp" name="title" maxlength="60" required>
        <label class="mini">설명</label><textarea class="inp" name="desc" rows="3" maxlength="300" placeholder="영상에 대해 알려주세요"></textarea>
        <label class="mini">올릴 곳</label><div class="seg kind"><button type="button" data-k="short">${icon('shorts', 16)}쇼츠</button><button type="button" data-k="video">${icon('film', 16)}동영상</button></div>
        <button class="btn pri big">${icon('upload', 18)}게시하기</button>
      </form>
      <input type="file" accept="video/*" hidden></div></div>`);
  const fi = $('input[type=file]', el), vid = $('.up-prev', el), form = $('form', el);
  let file = null, kind = 'short', thumb = null;
  const setKind = k => { kind = k; $$('.kind button', el).forEach(b => b.classList.toggle('on', b.dataset.k === k)); };
  $('.bk', el).onclick = () => back();
  $('.up-drop', el).onclick = () => fi.click();
  $('.kind', el).onclick = e => { const k = e.target.closest('[data-k]')?.dataset.k; if (k) setKind(k); };
  fi.onchange = async () => {
    file = fi.files[0]; if (!file) return;
    if (file.size > 400e6) { toast('400MB 이하 영상만 올릴 수 있어요'); file = null; return; }
    vid.src = URL.createObjectURL(file); vid.hidden = false; form.hidden = false; $('.up-drop b', el).textContent = '다른 영상 선택';
    form.elements.title.value = file.name.replace(/\.[^.]+$/, '').slice(0, 60);
    await new Promise(r => { vid.onloadedmetadata = r; vid.onerror = r; });
    setKind(vid.videoHeight >= vid.videoWidth && vid.duration <= 90 ? 'short' : 'video');
    vid.currentTime = Math.min(1, (vid.duration || 2) / 3);
    await new Promise(r => { vid.onseeked = r; setTimeout(r, 1500); });
    try { const c = document.createElement('canvas'); c.width = 270; c.height = Math.round(270 * (vid.videoHeight || 480) / (vid.videoWidth || 270)); c.getContext('2d').drawImage(vid, 0, 0, c.width, c.height); thumb = c.toDataURL('image/jpeg', .75); } catch { thumb = null; }
  };
  form.onsubmit = async e => {
    e.preventDefault(); if (!file) return;
    const post = { id: 'p_' + uid(), owner: me().id, kind, title: form.elements.title.value.trim(), desc: form.elements.desc.value.trim(), created: Date.now(), views: 0, baseLikes: 0, video: file, thumb: thumb || 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==' };
    try { await savePost(post); toast('게시했어요!'); go('channel', { id: me().id, tab: kind }, { replace: true }); } catch (ex) { toast('저장 실패: ' + ex.message); }
  };
  return { el, destroy() { if (vid.src) URL.revokeObjectURL(vid.src); } };
}
