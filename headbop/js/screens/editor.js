// 작업하기(에디터): 사진/부위별 사진, 노래, 슬라이더, 스타일, AI 채팅, 녹화, 게시
import { h, $, $$, back, go, toast, esc, sheet, paintRange, confirmBox } from '../ui.js';
import { icon, ILLUS } from '../icons.js';
import { DEFAULT_PARAMS, DEFAULT_RIG, STYLES, PART_KEYS, clamp, clone, renderProject, detectRig, loadImageFile, blobToCanvas, partBox, aspectOf, thumbOf } from '../engine.js';
import { audio, recordCanvas } from '../audio.js';
import { interpret, SUGGEST, fmtVal, paramName } from '../ai.js';
import { me, settings, idb, savePost, uid } from '../store.js';

const PART_DEF = { bg: { x: .5, y: .5, s: 1 }, body: { x: .5, y: 1.02, s: .95 }, head: { x: .5, y: .55, s: .44 }, handL: { x: .24, y: .76, s: .22 }, handR: { x: .76, y: .76, s: .22 } };
const SLIDERS = [['bpm', '템포', 50, 200], ['bounce', '바운스'], ['tilt', '기울기'], ['hands', '손'], ['snap', '스냅']];

export function editorScreen() {
  const user = me(), cfg = settings();
  const S = { mode: 'photo', params: { ...DEFAULT_PARAMS, bpm: cfg.defaultBpm }, rig: clone(DEFAULT_RIG), image: null, imageBlob: null, parts: {}, sel: 'head', song: null, editPts: false, tap: false, chat: [], title: 'Headbop' };
  const el = h(`<div class="editor">
    <header class="ed-top"><button class="icon-btn bk" aria-label="닫기">${icon('close')}</button><input class="ed-title" value="Headbop" maxlength="30" aria-label="제목"><button class="ai-btn" aria-label="AI">${icon('ai', 18)}<b>AI</b></button></header>
    <div class="seg ed-modes"><button data-m="photo">${icon('image', 16)}한 장 사진</button><button data-m="parts">${icon('layers', 16)}부위별 사진</button></div>
    <div class="stage-wrap"><div class="stage"><canvas></canvas>
      <div class="stage-empty"><div class="se-ill">${ILLUS.photo}</div><button class="btn pri se-pick">${icon('image', 18)}사진 선택하기</button><small class="se-sub">사진을 고르면 AI가 머리와 손을 찾아 움직여요</small></div>
      <div class="beat-dot"></div><div class="stage-badge" hidden></div><div class="cd" hidden></div>
      <div class="rec-ind" hidden><i></i><span>REC</span><b class="rec-t"></b></div></div></div>
    <div class="scroll ed-panel">
      <div class="ed-actions">
        <button class="act pick-photo">${icon('image', 20)}<span>사진 선택하기</span></button>
        <button class="act pick-song">${icon('music', 20)}<span>노래 추가하기</span></button>
        <button class="act edit-pts">${icon('target', 20)}<span>점 편집</span></button>
        <button class="act new-work">${icon('refresh', 20)}<span>새 작업</span></button>
      </div>
      <div class="song-chip" hidden></div>
      <div class="parts-panel card" hidden>
        <div class="part-slots">${PART_KEYS.map(([k, l]) => `<button class="slot" data-k="${k}"><span class="sl-img">${icon('plus', 18)}</span><small>${l}</small></button>`).join('')}</div>
        <div class="pc-row"><b class="pc-name"></b><span class="grow"></span><button class="btn sm up-part">${icon('upload', 16)}올리기</button><button class="btn sm ghost del-part" aria-label="삭제">${icon('trash', 16)}</button></div>
        <div class="pc-ctrl">
          <div class="sl"><label>크기</label><input type="range" class="rng" name="ps" min="5" max="160"><output></output></div>
          <div class="sl"><label>회전</label><input type="range" class="rng" name="pr" min="-45" max="45"><output></output></div>
          <label class="li tgl"><span>${icon('feather', 18)}가장자리 부드럽게</span><input type="checkbox" class="tg" name="pf"></label>
        </div>
        <p class="hint">조각을 미리보기에서 드래그해 이어붙여요. 투명 PNG를 쓰면 가장 자연스러워요.</p>
      </div>
      <div class="pts-panel card" hidden>
        <div class="sl"><label>머리 범위</label><input type="range" class="rng" name="hr" min="6" max="45"><output></output></div>
        <div class="sl"><label>손 범위</label><input type="range" class="rng" name="hdr" min="4" max="25"><output></output></div>
        <div class="pc-row"><button class="btn sm detect">${icon('ai', 16)}AI 위치 다시 찾기</button></div>
        <p class="hint">미리보기의 점(머리, 목, 왼손, 오른손)을 드래그해 맞춰요.</p>
      </div>
      <div class="sliders">${SLIDERS.map(([k, l, a = 0, b = 100]) => `<div class="sl"><label>${l}</label><input type="range" class="rng" data-p="${k}" min="${a}" max="${b}"><output></output></div>`).join('')}</div>
      <div class="chips styles">${STYLES.map(([k, l]) => `<button data-s="${k}">${l}</button>`).join('')}</div>
      <div class="chips toggles"><button data-t="tap">${icon('tap', 16)}탭 템포</button><button data-t="wholeBody">${icon('body', 16)}온몸</button><button data-t="drum">${icon('drum', 16)}드럼</button><button data-t="playing"><span class="pl-ic">${icon('pause', 14)}</span>재생</button></div>
      <div class="ed-bottom"><button class="btn ghost big rec-btn">${icon('download', 18)}영상 저장</button><button class="btn pri big post-btn">${icon('upload', 18)}게시하기</button></div>
    </div>
    <input type="file" accept="image/*" class="f-img" hidden><input type="file" accept="audio/*,.mp3,.m4a,.wav,.ogg" class="f-song" hidden><input type="file" accept="image/*" class="f-part" hidden>
  </div>`);
  const cv = $('.stage canvas', el), cx = cv.getContext('2d'), stage = $('.stage', el), wrap = $('.stage-wrap', el);
  let alive = true, raf, beats = 0, beatOff = 0, last = performance.now(), lastBi = -1, tw = null, recording = false, songResume = 0, drag = null, taps = [];

  // ---------- 레이아웃 ----------
  const hasContent = () => S.mode === 'photo' ? !!S.image : Object.values(S.parts).some(p => p?.img);
  function layout() {
    const a = aspectOf(S), W = wrap.clientWidth - 24, H = wrap.clientHeight - 16; if (W <= 0 || H <= 0) return;
    let w = Math.min(W, H * a), hh = w / a;
    stage.style.width = w + 'px'; stage.style.height = hh + 'px';
    const big = Math.max(w, hh), sc = settings().quality === 'low' ? 1 : Math.min(Math.max(devicePixelRatio || 1, 720 / big), 1080 / big);
    cv.width = Math.round(w * sc); cv.height = Math.round(hh * sc);
  }
  const ro = new ResizeObserver(layout); ro.observe(wrap);

  // ---------- UI 동기화 ----------
  function sync() {
    const p = S.params;
    $$('.sliders input', el).forEach(r => { const k = r.dataset.p; r.value = k === 'bpm' ? Math.round(p.bpm) : Math.round(p[k] * 100); paintRange(r); r.nextElementSibling.textContent = k === 'bpm' ? Math.round(p.bpm) + ' BPM' : r.value + '%'; });
    $$('.styles button', el).forEach(b => b.classList.toggle('on', b.dataset.s === p.style));
    $$('.toggles button', el).forEach(b => b.classList.toggle('on', b.dataset.t === 'tap' ? S.tap : !!p[b.dataset.t]));
    $('.pl-ic', el).innerHTML = icon(p.playing ? 'pause' : 'play', 14);
    $$('.ed-modes button', el).forEach(b => b.classList.toggle('on', b.dataset.m === S.mode));
    el.dataset.mode = S.mode;
    $('.stage-empty', el).hidden = hasContent();
    $('.se-pick', el).innerHTML = S.mode === 'photo' ? icon('image', 18) + '사진 선택하기' : icon('layers', 18) + '부위별 사진 올리기';
    $('.se-sub', el).textContent = S.mode === 'photo' ? '사진을 고르면 AI가 머리와 손을 찾아 움직여요' : '배경, 몸, 머리, 손을 따로 올려 이어붙여요';
    $('.parts-panel', el).hidden = S.mode !== 'parts';
    $('.pts-panel', el).hidden = !(S.mode === 'photo' && S.editPts);
    $('.edit-pts', el).classList.toggle('on', S.editPts);
    $('.edit-pts', el).hidden = S.mode !== 'photo';
    $('.pick-photo span', el).textContent = S.mode === 'photo' ? '사진 선택하기' : '부위 사진 선택';
    // 부위별
    $$('.slot', el).forEach(b => { const pt = S.parts[b.dataset.k]; b.classList.toggle('on', b.dataset.k === S.sel); b.classList.toggle('has', !!pt?.img); $('.sl-img', b).innerHTML = pt?.thumb ? `<img src="${pt.thumb}" alt="">` : icon('plus', 18); });
    const pt = S.parts[S.sel], lbl = PART_KEYS.find(k => k[0] === S.sel)[1];
    $('.pc-name', el).textContent = lbl + (pt?.img ? '' : ' (비어 있음)');
    $('.pc-ctrl', el).hidden = !pt?.img || S.sel === 'bg'; $('.del-part', el).hidden = !pt?.img;
    if (pt?.img) { setR('ps', Math.round(pt.s * 100), '%'); setR('pr', Math.round(pt.rot || 0), '도'); $('[name=pf]', el).checked = !!pt.feather; }
    setR('hr', Math.round(S.rig.head.r * 100), '%'); setR('hdr', Math.round(S.rig.handL.r * 100), '%');
    // 노래
    const sc = $('.song-chip', el); sc.hidden = !S.song;
    if (S.song) sc.innerHTML = `<span class="sc-ic ${S.song.busy ? 'busy' : ''}">${icon('music', 18)}</span><div class="sc-t"><b>${esc(S.song.name)}</b><small>${S.song.busy ? 'AI가 박자를 분석하는 중...' : `AI 분석 ${S.song.bpm} BPM · 박자 동기화됨`}</small></div><button class="icon-btn sc-x" aria-label="노래 빼기">${icon('close', 18)}</button>`;
  }
  function setR(n, v, unit) { const r = $(`[name=${n}]`, el); r.value = v; paintRange(r); r.nextElementSibling.textContent = v + unit; }

  function setParams(ch, anim) {
    const from = { ...S.params }, nums = {};
    for (const [k, v] of Object.entries(ch)) { if (typeof v === 'number' && anim) nums[k] = v; else S.params[k] = v; }
    if (Object.keys(nums).length) tw = { from, to: nums, t0: performance.now() };
    if ('playing' in ch) syncAudio();
    if ('style' in ch || 'drum' in ch) audio.resetDrums();
    sync(); saveDraft();
  }
  function syncAudio() {
    if (S.params.playing && S.song?.buffer && !recording) { if (!audio.playing) audio.playSong(S.song.buffer, songResume); }
    else if (audio.playing && !recording) { songResume = audio.songPos(); audio.stopSong(); }
  }
  let dT; function saveDraft() { clearTimeout(dT); dT = setTimeout(() => idb.put('drafts', { id: user.id, title: S.title, ...serialize() }).catch(() => { }), 700); }
  function serialize() {
    return {
      mode: S.mode, params: { ...S.params, playing: true }, rig: clone(S.rig), imageBlob: S.imageBlob,
      parts: Object.fromEntries(Object.entries(S.parts).filter(([, v]) => v?.img).map(([k, v]) => [k, { blob: v.blob, x: v.x, y: v.y, s: v.s, rot: v.rot || 0, feather: !!v.feather, thumb: v.thumb }])),
      song: S.song?.buffer ? { blob: S.song.blob, name: S.song.name, bpm: S.song.bpm, firstBeat: S.song.firstBeat } : null,
    };
  }
  async function loadDraft() {
    const d = await idb.get('drafts', user.id).catch(() => null); if (!d || !alive) return;
    Object.assign(S, { mode: d.mode || 'photo', rig: d.rig || S.rig, title: d.title || 'Headbop' }); Object.assign(S.params, d.params || {});
    $('.ed-title', el).value = S.title;
    if (d.imageBlob) { S.imageBlob = d.imageBlob; S.image = await blobToCanvas(d.imageBlob); }
    for (const [k, v] of Object.entries(d.parts || {})) S.parts[k] = { ...v, img: await blobToCanvas(v.blob) };
    if (d.song?.blob) { S.song = { ...d.song }; try { S.song.buffer = await audio.decode(d.song.blob); } catch { S.song = null; } }
    layout(); sync(); syncAudio();
    if (hasContent()) toast('이전 작업을 불러왔어요');
  }

  // ---------- 렌더 루프 ----------
  function frame(now) {
    if (!alive) return;
    const dt = Math.min(.1, (now - last) / 1000); last = now; const p = S.params;
    if (tw) { const k = clamp((now - tw.t0) / 550), e = 1 - (1 - k) ** 3; for (const [kk, v] of Object.entries(tw.to)) S.params[kk] = tw.from[kk] + (v - tw.from[kk]) * e; if (k >= 1) { tw = null; } sync(); }
    if (p.playing) {
      if (S.song?.buffer && audio.playing) beats = (audio.songPos() - S.song.firstBeat) * p.bpm / 60 + beatOff;
      else beats += dt * p.bpm / 60;
      if (p.drum) audio.drums(beats, p.bpm, p.style);
    }
    renderProject(cx, S, beats);
    if (!recording) overlay();
    const bi = Math.floor(beats); if (bi !== lastBi && p.playing) { lastBi = bi; const d = $('.beat-dot', el); d.classList.remove('hit'); void d.offsetWidth; d.classList.add('hit'); }
    raf = requestAnimationFrame(frame);
  }
  function overlay() {
    const W = cv.width, H = cv.height, s = W / stage.clientWidth;
    cx.save(); cx.lineWidth = 2 * s; cx.font = `700 ${11 * s}px system-ui,sans-serif`; cx.textAlign = 'center';
    const ac = getComputedStyle(el).getPropertyValue('--ac').trim();
    if (S.mode === 'photo' && S.editPts && S.image) {
      const R = S.rig, pts = [['head', '머리'], ['neck', '목'], ['handL', '왼손'], ['handR', '오른손']];
      for (const [k, l] of pts) {
        const q = R[k], x = q.x * W, y = q.y * H;
        if (q.r) { cx.setLineDash([6 * s, 5 * s]); cx.strokeStyle = 'rgba(255,255,255,.75)'; cx.beginPath(); cx.arc(x, y, q.r * H, 0, 7); cx.stroke(); cx.setLineDash([]); }
        cx.fillStyle = k === 'neck' ? '#ffb35c' : ac; cx.strokeStyle = '#0e1114'; cx.beginPath(); cx.arc(x, y, 8 * s, 0, 7); cx.fill(); cx.stroke();
        cx.fillStyle = 'rgba(14,17,20,.75)'; const tw2 = cx.measureText(l).width + 10 * s; cx.fillRect(x - tw2 / 2, y - 28 * s, tw2, 16 * s); cx.fillStyle = '#fff'; cx.fillText(l, x, y - 16 * s);
      }
      cx.strokeStyle = '#ffb35c'; cx.setLineDash([3 * s, 4 * s]); cx.beginPath(); cx.moveTo(R.head.x * W, R.head.y * H); cx.lineTo(R.neck.x * W, R.neck.y * H); cx.stroke();
    }
    if (S.mode === 'parts') { const pt = S.parts[S.sel]; if (pt?.img && S.sel !== 'bg') { const b = partBox(S.sel, pt, W, H); cx.setLineDash([7 * s, 5 * s]); cx.strokeStyle = ac; cx.strokeRect(b.x, b.y, b.w, b.h); } }
    cx.restore();
  }

  // ---------- 사진 / 부위 / 노래 ----------
  const fImg = $('.f-img', el), fSong = $('.f-song', el), fPart = $('.f-part', el);
  const badge = (t) => { const b = $('.stage-badge', el); b.hidden = !t; if (t) b.innerHTML = `<span class="spin"></span>${esc(t)}`; };
  async function runDetect(silent) {
    if (!S.image) return toast('먼저 사진을 선택해 주세요');
    badge('AI가 머리와 손 위치를 찾는 중'); await new Promise(r => setTimeout(r, 450));
    S.rig = await detectRig(S.image); badge(null); sync(); saveDraft();
    if (!silent) toast('AI가 위치를 찾았어요. 점 편집으로 다듬을 수 있어요');
  }
  fImg.onchange = async () => {
    const f = fImg.files[0]; fImg.value = ''; if (!f) return;
    try { const { canvas, blob } = await loadImageFile(f); S.image = canvas; S.imageBlob = blob; S.mode = 'photo'; layout(); sync(); await runDetect(true); toast('AI가 머리와 손 위치를 찾았어요'); }
    catch (e) { toast(e.message); }
  };
  fPart.onchange = async () => {
    const f = fPart.files[0]; fPart.value = ''; if (!f) return;
    try {
      const { canvas, blob } = await loadImageFile(f, 1024), k = S.sel, t = document.createElement('canvas'); t.width = 96; t.height = Math.round(96 * canvas.height / canvas.width); t.getContext('2d').drawImage(canvas, 0, 0, t.width, t.height);
      S.parts[k] = { ...PART_DEF[k], ...(S.parts[k] || {}), img: canvas, blob, thumb: t.toDataURL('image/png'), feather: S.parts[k]?.feather ?? (f.type === 'image/jpeg' && k !== 'bg') };
      if (k === 'bg') layout();
      const nxt = { bg: 'body', body: 'head', head: 'handL', handL: 'handR' }[k];
      if (nxt && !S.parts[nxt]?.img) S.sel = nxt;
      sync(); saveDraft(); toast(PART_KEYS.find(x => x[0] === k)[1] + ' 조각을 붙였어요');
    } catch (e) { toast(e.message); }
  };
  fSong.onchange = async () => {
    const f = fSong.files[0]; fSong.value = ''; if (!f) return;
    audio.stopSong(); songResume = 0; S.song = { blob: f, name: f.name.replace(/\.[^.]+$/, ''), busy: true }; sync();
    try {
      const buffer = await audio.decode(f); await new Promise(r => setTimeout(r, 300));
      const a = audio.analyze(buffer); Object.assign(S.song, { buffer, bpm: a.bpm, firstBeat: a.firstBeat, busy: false }); beatOff = 0;
      setParams({ bpm: a.bpm, playing: true }, true); syncAudio(); toast(`AI 분석 완료: ${a.bpm} BPM`);
    } catch { S.song = null; sync(); toast('이 음악 파일은 열 수 없어요'); }
  };
  const pickPhoto = () => { audio.ensure(); (S.mode === 'photo' ? fImg : fPart).click(); };
  $('.pick-photo', el).onclick = pickPhoto; $('.se-pick', el).onclick = pickPhoto;
  $('.pick-song', el).onclick = () => { audio.ensure(); fSong.click(); };
  $('.edit-pts', el).onclick = () => { if (!S.image) return toast('먼저 사진을 선택해 주세요'); S.editPts = !S.editPts; sync(); };
  $('.new-work', el).onclick = async () => {
    if (hasContent() && !await confirmBox('지금 작업을 지우고 새로 시작할까요?', '새로 시작')) return;
    audio.stopSong(); Object.assign(S, { mode: S.mode, params: { ...DEFAULT_PARAMS, bpm: settings().defaultBpm }, rig: clone(DEFAULT_RIG), image: null, imageBlob: null, parts: {}, sel: 'bg', song: null, editPts: false });
    songResume = 0; layout(); sync(); saveDraft();
  };
  $('.detect', el).onclick = () => runDetect();
  $('.song-chip', el).onclick = e => { if (e.target.closest('.sc-x')) { audio.stopSong(); S.song = null; songResume = 0; sync(); saveDraft(); } };
  $('.ed-modes', el).onclick = e => { const m = e.target.closest('[data-m]')?.dataset.m; if (!m || m === S.mode) return; S.mode = m; if (m === 'parts' && !S.parts[S.sel]?.img && !Object.keys(S.parts).length) S.sel = 'bg'; layout(); sync(); saveDraft(); };
  $('.part-slots', el).onclick = e => { const k = e.target.closest('[data-k]')?.dataset.k; if (!k) return; if (S.sel === k && !S.parts[k]?.img) { fPart.click(); } S.sel = k; sync(); };
  $('.up-part', el).onclick = () => fPart.click();
  $('.del-part', el).onclick = () => { delete S.parts[S.sel]; if (S.sel === 'bg') layout(); sync(); saveDraft(); };
  $('[name=ps]', el).oninput = e => { const pt = S.parts[S.sel]; if (pt) { pt.s = e.target.value / 100; sync(); saveDraft(); } };
  $('[name=pr]', el).oninput = e => { const pt = S.parts[S.sel]; if (pt) { pt.rot = +e.target.value; sync(); saveDraft(); } };
  $('[name=pf]', el).onchange = e => { const pt = S.parts[S.sel]; if (pt) { pt.feather = e.target.checked; saveDraft(); } };
  $('[name=hr]', el).oninput = e => { S.rig.head.r = e.target.value / 100; sync(); saveDraft(); };
  $('[name=hdr]', el).oninput = e => { S.rig.handL.r = S.rig.handR.r = e.target.value / 100; sync(); saveDraft(); };

  // ---------- 슬라이더 / 스타일 / 토글 ----------
  $('.sliders', el).oninput = e => { const r = e.target, k = r.dataset.p; if (!k) return; tw = null; S.params[k] = k === 'bpm' ? +r.value : r.value / 100; sync(); saveDraft(); };
  $('.styles', el).onclick = e => { const s = e.target.closest('[data-s]')?.dataset.s; if (s) setParams({ style: s }); };
  $('.toggles', el).onclick = e => {
    const t = e.target.closest('[data-t]')?.dataset.t; if (!t) return; audio.ensure();
    if (t === 'tap') { S.tap = !S.tap; taps = []; sync(); if (S.tap) toast('미리보기를 박자에 맞춰 두드려요'); return; }
    setParams({ [t]: !S.params[t] });
  };
  $('.ed-title', el).oninput = e => { S.title = e.target.value; saveDraft(); };

  // ---------- 미리보기 터치: 탭 템포 / 점 편집 / 부위 이동 ----------
  stage.addEventListener('pointerdown', e => {
    if (e.target.closest('.stage-empty')) return; audio.ensure();
    const r = cv.getBoundingClientRect(), u = (e.clientX - r.left) / r.width, v = (e.clientY - r.top) / r.height, A = r.width / r.height;
    if (S.tap) {
      const now = performance.now(); if (taps.length && now - taps[taps.length - 1] > 2000) taps = []; taps.push(now); if (taps.length > 6) taps.shift();
      const rp = h('<i class="ripple"></i>'); rp.style.left = u * 100 + '%'; rp.style.top = v * 100 + '%'; stage.append(rp); setTimeout(() => rp.remove(), 600);
      if (settings().vibrate) navigator.vibrate?.(15); audio.click();
      if (taps.length >= 2) { const iv = (taps[taps.length - 1] - taps[0]) / (taps.length - 1); S.params.bpm = clamp(Math.round(60000 / iv), 50, 200); }
      if (S.song?.buffer && audio.playing) beatOff += Math.round(beats) - beats; else beats = Math.round(beats);
      sync(); saveDraft(); return;
    }
    if (S.mode === 'photo' && S.editPts && S.image) {
      let best = null, bd = .09;
      for (const k of ['head', 'neck', 'handL', 'handR']) { const q = S.rig[k], d = Math.hypot((q.x - u) * A, q.y - v); if (d < bd) { bd = d; best = k; } }
      if (best) drag = { k: best, du: S.rig[best].x - u, dv: S.rig[best].y - v };
    } else if (S.mode === 'parts') {
      const W = cv.width, H = cv.height;
      const hitK = [...PART_KEYS].reverse().map(x => x[0]).find(k => { const pt = S.parts[k]; if (!pt?.img || k === 'bg') return false; const b = partBox(k, pt, W, H); return u * W >= b.x && u * W <= b.x + b.w && v * H >= b.y && v * H <= b.y + b.h; });
      if (hitK) S.sel = hitK; const pt = S.parts[S.sel];
      if (pt?.img && S.sel !== 'bg') drag = { part: S.sel, du: pt.x - u, dv: pt.y - v }; sync();
    }
    if (drag) stage.setPointerCapture(e.pointerId);
  });
  stage.addEventListener('pointermove', e => {
    if (!drag) return; const r = cv.getBoundingClientRect(), u = (e.clientX - r.left) / r.width, v = (e.clientY - r.top) / r.height;
    const o = drag.part ? S.parts[drag.part] : S.rig[drag.k]; o.x = clamp(u + drag.du, -.2, 1.2); o.y = clamp(v + drag.dv, -.2, 1.3);
  });
  const endDrag = () => { if (drag) { drag = null; saveDraft(); } };
  stage.addEventListener('pointerup', endDrag); stage.addEventListener('pointercancel', endDrag);
  stage.addEventListener('wheel', e => { const pt = S.parts[S.sel]; if (S.mode !== 'parts' || !pt?.img || S.sel === 'bg') return; e.preventDefault(); pt.s = clamp(pt.s * (e.deltaY < 0 ? 1.05 : .95), .05, 1.6); sync(); saveDraft(); }, { passive: false });

  // ---------- AI 채팅 ----------
  let aiEl = null;
  function openAI() {
    if (aiEl) return;
    aiEl = h(`<div class="ai-wrap"><div class="ai-panel">
      <div class="ai-head"><span class="ai-av big">${icon('ai', 22)}</span><div class="grow"><b>헤드밥 AI</b><small>원하는 느낌을 말하면 그대로 만들어요</small></div><button class="icon-btn ai-x" aria-label="닫기">${icon('close')}</button></div>
      <div class="ai-msgs"></div>
      <div class="ai-sugg">${SUGGEST.map(s => `<button>${esc(s)}</button>`).join('')}</div>
      <form class="ai-in"><input placeholder="예: 힙합 느낌으로 크게 끄덕여줘" maxlength="200" enterkeyhint="send"><button class="send" aria-label="보내기">${icon('send', 20)}</button></form>
    </div></div>`);
    el.append(aiEl); requestAnimationFrame(() => aiEl.classList.add('open'));
    if (!S.chat.length) S.chat.push({ ai: true, text: `안녕하세요, ${user.name}님! 저는 헤드밥 AI예요.\n원하는 분위기, 템포, 움직임을 적어주시면 그대로 헤드밥을 만들어 드릴게요.` });
    renderChat();
    const close = () => { aiEl.classList.remove('open'); const a = aiEl; aiEl = null; setTimeout(() => a.remove(), 300); };
    aiEl.onclick = e => {
      if (e.target === aiEl || e.target.closest('.ai-x')) return close();
      const sg = e.target.closest('.ai-sugg button'); if (sg) return send(sg.textContent);
      const un = e.target.closest('[data-undo]'); if (un) { const m = S.chat[+un.dataset.undo]; if (m?.undo) { setParams(m.undo, true); m.undone = true; S.chat.push({ ai: true, text: '이전 설정으로 되돌렸어요.' }); renderChat(); } }
    };
    $('.ai-in', aiEl).onsubmit = e => { e.preventDefault(); const i = $('input', aiEl); const t = i.value.trim(); if (t) { i.value = ''; send(t); } };
    aiEl.close = close;
  }
  function renderChat(typing) {
    if (!aiEl) return; const m = $('.ai-msgs', aiEl);
    m.innerHTML = S.chat.map((c, i) => c.ai
      ? `<div class="msg ai"><span class="ai-av">${icon('ai', 16)}</span><div class="bub">${fmtMsg(c.text)}${c.undo && !c.undone ? `<button class="undo" data-undo="${i}">${icon('undo', 14)}되돌리기</button>` : ''}</div></div>`
      : `<div class="msg me"><div class="bub">${esc(c.text)}</div></div>`).join('')
      + (typing ? `<div class="msg ai"><span class="ai-av">${icon('ai', 16)}</span><div class="bub typing"><span class="gen-bars"><i></i><i></i><i></i><i></i><i></i></span>헤드밥 생성 중</div></div>` : '');
    m.scrollTop = m.scrollHeight;
  }
  const fmtMsg = t => { const ls = t.split('\n'), li = ls.filter(l => l.startsWith('- ')), tx = ls.filter(l => !l.startsWith('- ')); return tx.map(esc).join('<br>') + (li.length ? `<ul>${li.map(l => `<li>${esc(l.slice(2))}</li>`).join('')}</ul>` : ''); };
  async function send(text) {
    S.chat.push({ text }); renderChat(true); $('.ai-in button', aiEl).disabled = true;
    await new Promise(r => setTimeout(r, 650 + Math.random() * 500));
    const res = interpret(text, S.params), before = {};
    for (const k of Object.keys(res.changes)) before[k] = S.params[k];
    if (Object.keys(res.changes).length) setParams(res.changes, true);
    let extra = '';
    for (const a of res.actions) {
      if (a === 'sync') { if (S.song?.buffer) { const an = audio.analyze(S.song.buffer); Object.assign(S.song, an); beatOff = 0; before.bpm ??= S.params.bpm; setParams({ bpm: an.bpm, playing: true }, true); extra += `\n노래를 다시 분석해서 ${an.bpm} BPM, 첫 박 위치까지 맞췄어요.`; } else extra += '\n아직 노래가 없어요. 노래 추가하기로 음악을 넣어주시면 박자를 분석해 맞춰 드릴게요.'; }
      if (a === 'detect') { if (S.image) { await runDetect(true); extra += '\n사진에서 머리와 손 위치를 다시 찾았어요.'; } else extra += '\n먼저 사진을 선택해 주세요.'; }
      if (a === 'photo') { extra += '\n사진 선택 창을 열게요.'; setTimeout(pickPhoto, 400); }
      if (a === 'song') { extra += '\n노래 선택 창을 열게요.'; setTimeout(() => fSong.click(), 400); }
      if (a === 'record') { extra += '\n녹화를 시작할게요.'; setTimeout(() => { aiEl?.close(); startRecord(); }, 700); }
      if (a === 'post') { extra += '\n게시 화면을 열게요.'; setTimeout(() => { aiEl?.close(); openPost(); }, 700); }
    }
    let reply = res.reply; if (!res.understood && extra) reply = '';
    S.chat.push({ ai: true, text: (reply + extra).trim() || '완료했어요.', undo: Object.keys(before).length ? before : null });
    if (aiEl) { $('.ai-in button', aiEl).disabled = false; renderChat(); }
  }
  $('.ai-btn', el).onclick = openAI;

  // ---------- 녹화 / 게시 ----------
  async function startRecord() {
    if (!hasContent()) return toast('먼저 사진을 선택해 주세요');
    if (recording) return; audio.ensure();
    const sec = settings().recSec, cd = $('.cd', el); cd.hidden = false;
    for (const n of [3, 2, 1]) { cd.textContent = n; cd.classList.remove('pop'); void cd.offsetWidth; cd.classList.add('pop'); await new Promise(r => setTimeout(r, 650)); }
    cd.hidden = true; recording = true; S.params.playing = true; sync();
    if (S.song?.buffer) { audio.playSong(S.song.buffer, 0); beatOff = 0; }
    const ind = $('.rec-ind', el); ind.hidden = false;
    try {
      const blob = await recordCanvas(cv, sec, p => { $('.rec-t', el).textContent = (sec * (1 - p)).toFixed(1) + '초'; });
      recording = false; ind.hidden = true; syncAudio(); showResult(blob);
    } catch (e) { recording = false; ind.hidden = true; toast(e.message); }
  }
  function showResult(blob) {
    const url = URL.createObjectURL(blob), ext = blob.type.includes('mp4') ? 'mp4' : 'webm';
    const b = h(`<div class="rec-res"><video src="${url}" controls autoplay loop playsinline></video><div class="row"><a class="btn ghost big" download="headbop_${Date.now()}.${ext}" href="${url}">${icon('download', 18)}기기에 저장</a><button class="btn pri big pv">${icon('upload', 18)}이 영상 게시</button></div></div>`);
    const close = sheet('영상 완성', b, { onClose: () => setTimeout(() => URL.revokeObjectURL(url), 1000) });
    $('.pv', b).onclick = () => { close(); openPost(blob); };
  }
  function openPost(videoBlob) {
    if (!hasContent() && !videoBlob) return toast('먼저 사진을 선택해 주세요');
    const b = h(`<form class="post-form">
      <div class="pf-prev"><img src="${thumbOf(S, 200, beats)}" alt=""><span>${videoBlob ? icon('film', 16) + '녹화한 영상' : icon('ai', 16) + '움직이는 헤드밥'}</span></div>
      <label class="mini">제목</label><input class="inp" name="title" maxlength="60" value="${esc(S.title)}">
      <label class="mini">설명</label><textarea class="inp" name="desc" rows="3" maxlength="300" placeholder="영상에 대해 알려주세요">템포 ${Math.round(S.params.bpm)} BPM · ${STYLES.find(s => s[0] === S.params.style)[1]} 스타일</textarea>
      <label class="mini">올릴 곳</label><div class="seg kind"><button type="button" data-k="short" class="on">${icon('shorts', 16)}쇼츠</button><button type="button" data-k="video">${icon('film', 16)}동영상</button></div>
      <button class="btn pri big">${icon('upload', 18)}게시하기</button></form>`);
    let kind = 'short';
    $('.kind', b).onclick = e => { const k = e.target.closest('[data-k]')?.dataset.k; if (!k) return; kind = k; $$('.kind button', b).forEach(x => x.classList.toggle('on', x.dataset.k === k)); };
    const close = sheet('게시하기', b);
    b.onsubmit = async e => {
      e.preventDefault(); const title = b.elements.title.value.trim() || 'Headbop';
      const post = { id: 'p_' + uid(), owner: user.id, kind, title, desc: b.elements.desc.value.trim(), created: Date.now(), views: 0, baseLikes: 0, thumb: thumbOf(S, 270, beats) };
      if (videoBlob) post.video = videoBlob; else post.project = serialize();
      try { await savePost(post); close(); toast('게시했어요!'); go('channel', { id: user.id, tab: kind }); } catch (ex) { toast('저장 공간이 부족해요: ' + ex.message); }
    };
  }
  $('.rec-btn', el).onclick = startRecord;
  $('.post-btn', el).onclick = () => openPost();
  $('.bk', el).onclick = () => back();

  sync();
  return {
    el,
    enter() { layout(); raf = requestAnimationFrame(frame); loadDraft(); },
    leave() { if (S.song) audio.stopSong(); },
    destroy() { alive = false; cancelAnimationFrame(raf); ro.disconnect(); audio.stopSong(); clearTimeout(dT); if (hasContent()) idb.put('drafts', { id: user.id, title: S.title, ...serialize() }).catch(() => { }); },
  };
}
export { fmtVal, paramName };
