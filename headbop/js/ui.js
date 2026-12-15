// 공통 UI: DOM 헬퍼, 화면 전환(라우터), 토스트, 시트, 하단 내비, 아바타
import { icon } from './icons.js';
import { me, getUser } from './store.js';

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export function h(html) { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; }
export const sleep = ms => new Promise(r => setTimeout(r, ms));

export const screens = {};
const stack = []; let cur = null, app;
export function initRouter(root) {
  app = root;
  addEventListener('popstate', () => {
    if (document.querySelector('.sheet-wrap')) { closeTopSheet(); history.pushState(null, ''); return; }
    if (stack.length > 1) { stack.pop(); const t = stack[stack.length - 1]; show(t.name, t.params, 'back'); }
  });
}
function show(name, params, dir) {
  const old = cur;
  if (old) { old.leave?.(); old.el.classList.add(dir === 'back' ? 'out-back' : 'out'); setTimeout(() => { old.destroy?.(); old.el.remove(); }, 330); }
  const inst = screens[name](params || {});
  inst.el.classList.add('screen', dir === 'back' ? 'in-back' : dir === 'fade' ? 'in-fade' : 'in');
  app.append(inst.el); cur = inst; inst.enter?.();
}
export function go(name, params = {}, opt = {}) {
  if (opt.root) stack.length = 0; else if (opt.replace) stack.pop(); else if (cur) history.pushState(null, '');
  stack.push({ name, params }); show(name, params, opt.root ? 'fade' : 'fwd');
}
export function back(fallback = 'home') { if (stack.length > 1) history.back(); else go(fallback, {}, { root: true }); }
export const appRoot = () => app;

export function toast(msg, ms = 2200) {
  const t = h(`<div class="toast">${esc(msg)}</div>`); app.append(t);
  setTimeout(() => t.classList.add('hide'), ms); setTimeout(() => t.remove(), ms + 400);
}
const sheets = [];
function closeTopSheet() { sheets.pop()?.(); }
export function sheet(title, body, opt = {}) {
  const w = h(`<div class="sheet-wrap"><div class="sheet ${opt.cls || ''}"><div class="sheet-grab"></div><div class="sheet-head"><b>${esc(title)}</b><button class="icon-btn x" aria-label="닫기">${icon('close')}</button></div><div class="sheet-body"></div></div></div>`);
  $('.sheet-body', w).append(body);
  let closed = false;
  const close = () => { if (closed) return; closed = true; const i = sheets.indexOf(close); if (i >= 0) sheets.splice(i, 1); w.classList.add('closing'); setTimeout(() => w.remove(), 260); opt.onClose?.(); };
  w.addEventListener('click', e => { if (e.target === w) close(); });
  $('.x', w).onclick = close; app.append(w); sheets.push(close); return close;
}
export function confirmBox(msg, okLabel = '확인') {
  return new Promise(res => {
    const b = h(`<div class="confirm"><p>${esc(msg)}</p><div class="row"><button class="btn ghost no">취소</button><button class="btn pri yes">${esc(okLabel)}</button></div></div>`);
    const close = sheet('확인', b, { onClose: () => res(false) });
    $('.no', b).onclick = () => close(); $('.yes', b).onclick = () => { res(true); close(); };
  });
}

// 숫자/시간 표시
export function fmtN(n) { n = +n || 0; if (n >= 1e8) return (n / 1e8).toFixed(1).replace(/\.0$/, '') + '억'; if (n >= 1e4) return (n / 1e4).toFixed(1).replace(/\.0$/, '') + '만'; if (n >= 1e3) return (n / 1e3).toFixed(1).replace(/\.0$/, '') + '천'; return String(n); }
export function ago(t) { const s = (Date.now() - t) / 1000; if (s < 60) return '방금 전'; if (s < 3600) return Math.floor(s / 60) + '분 전'; if (s < 86400) return Math.floor(s / 3600) + '시간 전'; if (s < 2592000) return Math.floor(s / 86400) + '일 전'; return Math.floor(s / 2592000) + '개월 전'; }

// 아바타: 사진이 없으면 이름 기반 그라데이션 + 이니셜
const hue = s => [...String(s)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7);
export function avatar(u, size = 40) {
  if (!u) return `<span class="av" style="width:${size}px;height:${size}px"></span>`;
  if (u.avatar) return `<span class="av" style="width:${size}px;height:${size}px"><img src="${u.avatar}" alt=""></span>`;
  const hh = hue(u.id); const ch = esc((u.name || '?').trim().charAt(0).toUpperCase());
  return `<span class="av" style="width:${size}px;height:${size}px;font-size:${size * .42}px;background:linear-gradient(135deg,hsl(${hh} 70% 60%),hsl(${(hh + 60) % 360} 70% 45%))">${ch}</span>`;
}
export const userById = getUser;

// 하단 내비게이션
export function navBar(active) {
  const items = [['home', '홈', 'home'], ['shorts', '쇼츠', 'shorts'], ['create', '', 'plus'], ['subs', '구독', 'subs'], ['me', '내 채널', 'user']];
  const n = h(`<nav class="nav">${items.map(([k, l, ic]) => k === 'create'
    ? `<button class="nav-plus" data-k="create" aria-label="만들기">${icon('plus', 26)}</button>`
    : `<button class="nav-i ${active === k ? 'on' : ''}" data-k="${k}">${k === 'me' ? avatar(me(), 24) : icon(ic, 24)}<span>${l}</span></button>`).join('')}</nav>`);
  n.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const k = b.dataset.k;
    if (k === 'create') return createSheet();
    if (k === active) return;
    if (k === 'me') go('channel', { id: me().id }, { root: true }); else go(k, {}, { root: true });
  });
  return n;
}
export function createSheet() {
  const b = h(`<div class="create-opts">
    <button class="cbig" data-g="editor"><span class="cico">${icon('ai', 28)}</span><b>헤드밥 만들기</b><small>사진과 노래로 AI가 헤드밥을 만들어요</small></button>
    <button class="cbig" data-g="upload"><span class="cico alt">${icon('upload', 28)}</span><b>동영상 올리기</b><small>쇼츠 또는 일반 동영상 업로드</small></button></div>`);
  const close = sheet('만들기', b);
  b.addEventListener('click', e => { const g = e.target.closest('[data-g]')?.dataset.g; if (g) { close(); go(g); } });
}

// 슬라이더 값 채우기 표시
export function paintRange(r) { const p = (r.value - r.min) / (r.max - r.min) * 100; r.style.setProperty('--p', p + '%'); }
