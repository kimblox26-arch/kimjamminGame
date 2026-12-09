// DOM UI: HUD · 인벤토리 · 상점 · 고르기 창 · 업그레이드 · 타이밍 바 · 결과 카드 · 메뉴/설정
import { POOP_TYPES, UPGRADES, upgradeCost } from './config.js';
import { state, settings } from './save.js';
import { poopThumb, poopValue } from './poop.js';
import { sound } from './audio.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const fmt = n => n.toLocaleString('ko-KR');
const fmtM = s => s.toFixed(2) + ' m';
const fmtKg = w => (w < 1 ? w.toFixed(2) : w.toFixed(1)) + ' kg';

export function slotHTML(p, extra = '') {
  const T = POOP_TYPES[p.type];
  return `<div class="slot" data-id="${p.id}" style="--glow:${T.glow};--c:${T.ui};border-color:${T.rank ? T.ui + '99' : ''}">
    <span class="tag">${T.name}</span><img src="${poopThumb(p.type, p.seed)}" alt="">
    <span class="s1">${fmtM(p.size)}</span><span class="s2">${fmtKg(p.weight)}</span>${extra}</div>`;
}

// 드래그로 스크롤 (관성 포함)
function dragScroll(area) {
  const inner = area.firstElementChild;
  let y = 0, v = 0, dragging = false, last = 0, lastT = 0, raf = 0, moved = 0;
  const max = () => Math.max(0, inner.scrollHeight - area.clientHeight);
  const apply = () => { inner.style.transform = `translateY(${-y}px)`; };
  const clampBounce = () => { const m = max(); if (y < 0) y *= 0.85; else if (y > m) y = m + (y - m) * 0.85; };
  const loop = () => {
    if (dragging) return;
    y += v; v *= 0.94; const m = max();
    if (y < 0 || y > m) { clampBounce(); v *= 0.6; }
    apply();
    if (Math.abs(v) > 0.1 || y < -0.5 || y > m + 0.5) raf = requestAnimationFrame(loop); else { y = Math.max(0, Math.min(m, y)); apply(); }
  };
  area.addEventListener('pointerdown', e => { dragging = true; moved = 0; last = e.clientY; lastT = performance.now(); v = 0; cancelAnimationFrame(raf); area.classList.add('drag'); });
  addEventListener('pointermove', e => {
    if (!dragging) return; const dy = e.clientY - last; moved += Math.abs(dy); last = e.clientY;
    const now = performance.now(); v = -dy * 16 / Math.max(8, now - lastT); lastT = now;
    const m = max(); y -= (y < 0 || y > m) ? dy * 0.4 : dy; apply();
  });
  addEventListener('pointerup', () => { if (!dragging) return; dragging = false; area.classList.remove('drag'); raf = requestAnimationFrame(loop); });
  area.addEventListener('wheel', e => { v = 0; y = Math.max(0, Math.min(max(), y + e.deltaY)); apply(); }, { passive: true });
  area.addEventListener('click', e => { if (moved > 8) { e.stopPropagation(); e.preventDefault(); } }, true);
  return { reset() { y = 0; v = 0; apply(); } };
}

export class UI {
  constructor(h) {
    this.h = h; // 콜백 모음 (main.js)
    this.coins = $('#coins'); this.hotbar = $('#hotbar');
    this.selected = null; this.overlays = [];
    // 메뉴 버튼
    $$('#menu [data-act]').forEach(b => this.bindBtn(b, () => h.menu(b.dataset.act)));
    $$('#pause [data-act]').forEach(b => this.bindBtn(b, () => h.pauseAct(b.dataset.act)));
    this.bindBtn($('#pauseBtn'), () => h.pause());
    // 상점
    const shop = $('#shop');
    this.bindBtn($('[data-act=sell]', shop), () => this.toggleSell());
    this.bindBtn($('[data-act=sellOne]', shop), () => this.openPicker());
    this.bindBtn($('[data-act=sellAll]', shop), () => h.sellAll());
    this.bindBtn($('[data-act=upgrade]', shop), () => this.openUpgrades());
    $$('[data-close]').forEach(b => this.bindBtn(b, () => this.closeTop(), 'back'));
    // 고르기 창
    this.pickScroll = dragScroll($('#picker .scroll-area'));
    this.upScroll = dragScroll($('#upgrades .scroll-area'));
    $('#picker .pick-grid').addEventListener('click', e => {
      const s = e.target.closest('.slot'); if (!s) return;
      this.select(+s.dataset.id);
    });
    this.bindBtn($('#picker .sell-btn'), () => {
      if (this.selected == null) return;
      const id = this.selected; this.selected = null;
      this.close('picker');
      h.sellOne(id);
    }, null);
    $('#upgrades .up-list').addEventListener('click', e => {
      const b = e.target.closest('.up-btn'); if (!b) return;
      h.buyUpgrade(b.dataset.id);
    });
    // 인벤토리 슬롯 눌러 정보 보기
    this.hotbar.addEventListener('click', e => {
      const s = e.target.closest('.slot[data-id]'); if (!s) return;
      const p = state.inv.find(q => q.id === +s.dataset.id); if (!p) return;
      sound.ui('select');
      this.toast(`${POOP_TYPES[p.type].name} · ${fmtM(p.size)} · ${fmtKg(p.weight)} · 💰${fmt(poopValue(p))}`);
    });
    addEventListener('keydown', e => {
      if (e.code === 'Escape') { if (this.overlays.length) this.closeTop(); else h.pause(); }
    });
  }
  bindBtn(b, fn, snd = 'click') {
    b.addEventListener('pointerenter', () => sound.ui('hover'));
    b.addEventListener('click', e => { e.stopPropagation(); if (b.disabled) return; if (snd) sound.ui(snd); fn(e); });
  }

  // ---------- 화면 전환 ----------
  fade(on) { $('#fade').classList.toggle('on', on); return new Promise(r => setTimeout(r, 520)); }
  show(id, on = true) { $(id).classList.toggle('hidden', !on); }
  loading(p, text) { $('.load-bar i').style.width = (p * 100) + '%'; if (text) $('.load-text').textContent = text; }
  loadingDone() { const l = $('#loading'); l.classList.add('out'); setTimeout(() => l.remove(), 700); }
  setMenuArt(logo, news) { $('.logo-poop').src = logo; $('.news-img').src = news; }

  // ---------- HUD ----------
  refresh(bump = false) {
    this.coins.textContent = fmt(state.coins);
    $('#poopCount').textContent = fmt(state.stats.poops);
    $('#invCount').textContent = state.inv.length;
    if (bump) { const p = $('.coin-pill'); p.classList.remove('bump'); void p.offsetWidth; p.classList.add('bump'); }
  }
  animateCoins(from, to) {
    const t0 = performance.now(), d = 700;
    const step = now => { const k = Math.min(1, (now - t0) / d); this.coins.textContent = fmt(Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3)))); if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step); this.refresh(true); this.coins.textContent = fmt(from);
  }
  renderHotbar() {
    this.hotbar.innerHTML = state.inv.length
      ? state.inv.slice().reverse().map(p => slotHTML(p)).join('')
      : '<div class="slot empty">변기에서 똥을 싸고 꺼내면 여기에 들어와요</div>';
    this.refresh();
  }
  objective(text) { const o = $('#objective'); if (o.textContent !== text) o.textContent = text; }
  setActions(list) { // [{id,label,icon,key,cls,fn}]
    const key = list.map(a => a.id).join(',');
    if (key === this._actKey) return; this._actKey = key;
    const box = $('#actions'); box.innerHTML = '';
    for (const a of list) {
      const b = document.createElement('button'); b.className = 'act-btn ' + (a.cls || '');
      b.innerHTML = `<span>${a.icon}</span>${a.label}${a.key ? `<span class="k">${a.key}</span>` : ''}`;
      this.bindBtn(b, a.fn); box.appendChild(b);
    }
  }
  toast(text, cls = '') {
    const t = document.createElement('div'); t.className = 'toast ' + cls; t.textContent = text;
    $('#toasts').appendChild(t); setTimeout(() => t.remove(), 2700);
  }
  bubble(text, x, y) {
    const b = $('#bubble');
    if (text === null) { b.classList.add('hidden'); return; }
    if (text) { b.textContent = text; b.classList.remove('hidden'); b.style.animation = 'none'; void b.offsetWidth; b.style.animation = ''; }
    if (x != null) { b.style.left = x + 'px'; b.style.top = y + 'px'; }
  }
  joystick(on) { $('#joystick').classList.toggle('off', !on); }
  // 똥이 인벤토리로 날아가는 연출
  flyToInventory(img, x, y) {
    const el = document.createElement('img'); el.src = img; el.className = 'fly';
    el.style.left = x + 'px'; el.style.top = y + 'px'; document.body.appendChild(el);
    const r = this.hotbar.getBoundingClientRect();
    requestAnimationFrame(() => requestAnimationFrame(() => {
      el.style.transform = `translate(${r.left + 44 - x}px, ${r.top + 40 - y}px) scale(.8)`;
    }));
    return new Promise(res => setTimeout(() => { el.remove(); res(); }, 780));
  }
  coinBurst(n = 8) {
    const t = $('.coin-pill').getBoundingClientRect(), cx = innerWidth / 2, cy = innerHeight / 2;
    for (let i = 0; i < n; i++) {
      const c = document.createElement('i'); c.className = 'coin fly-coin';
      const sx = cx + (Math.random() - 0.5) * 160, sy = cy + (Math.random() - 0.5) * 100;
      c.style.left = sx + 'px'; c.style.top = sy + 'px'; document.body.appendChild(c);
      setTimeout(() => { c.style.transform = `translate(${t.left + 22 - sx}px, ${t.top + 20 - sy}px) scale(.7)`; c.style.opacity = '.6'; }, 30 + i * 45);
      setTimeout(() => c.remove(), 800 + i * 45);
    }
  }

  // ---------- 타이밍 바 ----------
  showTiming(onStop) {
    const t = $('#timing'), cur = $('.cursor', t), res = $('.timing-result', t);
    t.classList.remove('hidden'); cur.classList.remove('stop'); res.classList.remove('show'); res.textContent = '';
    $('.timing-hint', t).style.visibility = '';
    this.timing = { pos: -1, dir: 1, run: true, cur };
    let armed = false; setTimeout(() => { armed = true; }, 250);
    const stop = e => {
      if (!armed || !this.timing?.run) return; e?.preventDefault?.();
      this.timing.run = false; cur.classList.add('stop'); $('.timing-hint', t).style.visibility = 'hidden';
      sound.ui('stop'); onStop(this.timing.pos);
    };
    t.onpointerdown = stop;
    this._key = e => { if (e.code === 'Space' || e.code === 'Enter') stop(e); };
    addEventListener('keydown', this._key);
  }
  timingResult(zone) {
    const res = $('#timing .timing-result');
    res.textContent = zone.label; res.style.setProperty('--c', zone.color);
    res.classList.remove('show'); void res.offsetWidth; res.classList.add('show');
    if (zone.id === 'green') sound.ui('perfect');
  }
  hideTiming() { $('#timing').classList.add('hidden'); removeEventListener('keydown', this._key); this.timing = null; }
  updateTiming(dt, speed) {
    const T = this.timing; if (!T || !T.run) return;
    T.pos += T.dir * dt * speed;
    if (T.pos > 1) { T.pos = 2 - T.pos; T.dir = -1; sound.ui('tick'); }
    if (T.pos < -1) { T.pos = -2 - T.pos; T.dir = 1; sound.ui('tick'); }
    T.cur.style.left = ((T.pos + 1) / 2 * 100) + '%';
  }

  // ---------- 결과 카드 ----------
  showResult(p) {
    const T = POOP_TYPES[p.type], r = $('#result'), c = $('.result-card', r);
    c.style.setProperty('--c', T.ui); c.style.setProperty('--g', T.glow);
    $('img', c).src = poopThumb(p.type, p.seed);
    $('.rc-name', c).textContent = T.name;
    $('.rc-w', c).textContent = fmtKg(p.weight); $('.rc-s', c).textContent = fmtM(p.size); $('.rc-v', c).textContent = '💰' + fmt(poopValue(p));
    $('.rc-shine', c).style.display = T.rank >= 2 ? '' : 'none';
    c.classList.remove('out'); r.classList.remove('hidden');
    c.style.animation = 'none'; void c.offsetWidth; c.style.animation = '';
    sound.ui(T.rank >= 2 ? 'reveal' : 'pop');
    clearTimeout(this._rt);
    const hide = () => { c.classList.add('out'); setTimeout(() => r.classList.add('hidden'), 340); r.onpointerdown = null; };
    r.onpointerdown = hide; this._rt = setTimeout(hide, 3600);
  }

  // ---------- 오버레이 공통 ----------
  open(id) {
    const el = $('#' + id); el.classList.remove('hidden', 'closing');
    if (!this.overlays.includes(id)) this.overlays.push(id);
    sound.ui('open');
  }
  close(id) {
    const el = $('#' + id); if (el.classList.contains('hidden')) return;
    el.classList.add('closing'); setTimeout(() => { el.classList.add('hidden'); el.classList.remove('closing'); }, 240);
    this.overlays = this.overlays.filter(o => o !== id);
    if (id === 'shop') this.h.shopClosed();
    if (id === 'pause') this.h.resume();
    sound.ui('close');
  }
  closeTop() { const id = this.overlays[this.overlays.length - 1]; if (id) this.close(id); }
  get blocking() { return this.overlays.length > 0; }

  // ---------- 상점 ----------
  openShop() {
    $('#shop .sub-opts').classList.remove('open'); $('#shop .sell').classList.remove('open');
    this.open('shop');
    const lines = state.inv.length ? ['멍멍! 똥 팔러 왔어? 킁킁… 좋은 냄새!', '멍! 오늘은 어떤 똥이야?', '왈왈! 신선한 똥 삽니다~'] : ['멍멍! 똥이 하나도 없잖아! 변기에 가서 싸 와!', '킁킁… 빈손이네? 멍!'];
    this.type($('#shop .type'), lines[(Math.random() * lines.length) | 0]);
    this.updateShop();
  }
  type(el, text) {
    clearInterval(this._typeT); el.textContent = ''; el.classList.remove('done'); let i = 0;
    this._typeT = setInterval(() => { el.textContent = text.slice(0, ++i); if (i % 2) sound.ui('tick'); if (i >= text.length) { clearInterval(this._typeT); el.classList.add('done'); } }, 38);
  }
  updateShop() {
    const total = state.inv.reduce((s, p) => s + poopValue(p), 0);
    $('#shop .all-val').textContent = state.inv.length ? `${state.inv.length}개 · 💰${fmt(total)}` : '똥 없음';
  }
  toggleSell() {
    const o = $('#shop .sub-opts'), open = !o.classList.contains('open');
    o.classList.toggle('open', open); $('#shop .sell').classList.toggle('open', open);
    this.updateShop();
  }
  openPicker() {
    this.selected = null;
    const g = $('#picker .pick-grid');
    g.innerHTML = state.inv.length ? state.inv.slice().reverse().map(p => slotHTML(p, `<span class="val">💰${fmt(poopValue(p))}</span>`)).join('')
      : '<div class="pick-empty">가지고 있는 똥이 없어요 💩<br>변기에서 똥을 싸고 꺼내 오세요!</div>';
    g.style.display = state.inv.length ? '' : 'block';
    this.select(null); this.pickScroll.reset();
    this.open('picker');
  }
  select(id) {
    this.selected = id;
    $$('#picker .slot').forEach(s => s.classList.toggle('sel', +s.dataset.id === id));
    const btn = $('#picker .sell-btn'), info = $('#picker .pick-info');
    const p = state.inv.find(q => q.id === id);
    btn.disabled = !p;
    if (p) { sound.ui('select'); const T = POOP_TYPES[p.type]; info.innerHTML = `<b style="color:${T.ui}">${T.name}</b> · ${fmtM(p.size)} · ${fmtKg(p.weight)}<br>판매가 <b class="gold">💰${fmt(poopValue(p))}</b> <small>(×${T.mult})</small>`; }
    else info.textContent = '팔 똥을 선택하세요';
  }
  openUpgrades() { this.renderUpgrades(); this.upScroll.reset(); this.open('upgrades'); }
  renderUpgrades(flashId) {
    $('#upgrades .up-coins').textContent = fmt(state.coins);
    $('#upgrades .up-list').innerHTML = UPGRADES.map((u, i) => {
      const lv = state.up[u.id] || 0, max = lv >= u.max, cost = upgradeCost(u, lv);
      return `<div class="up-card ${flashId === u.id ? 'flash' : ''}" style="animation-delay:${flashId ? 0 : i * 0.08}s;${flashId ? 'opacity:1' : ''}">
        <div class="up-ico">${u.icon}</div>
        <div class="up-mid"><div class="up-name">${u.name}</div><div class="up-desc">+${u.per}${u.unit}</div><div class="up-info">${u.info}</div>
          <div class="up-bar"><i style="width:${(lv / u.max) * 100}%"></i></div>
          <div class="up-lv">현재 <b>+${lv * u.per}${u.unit}</b> · Lv.${lv}/${u.max}</div></div>
        <button class="up-btn ${max ? 'max' : state.coins < cost ? 'poor' : ''}" data-id="${u.id}">${max ? 'MAX' : '업그레이드'}${max ? '' : `<small><i class="coin sm"></i>${fmt(cost)}</small>`}</button>
      </div>`;
    }).join('');
  }

  // ---------- 공용 창 ----------
  modal(title, html, onOpen) {
    $('#modal .panel-title').textContent = title; $('#modal .modal-body').innerHTML = html;
    this.open('modal'); onOpen?.($('#modal .modal-body'));
  }
  howto() {
    this.modal('조작법', `<table>
      <tr><td>이동</td><td>왼쪽 <b>조이스틱</b> 또는 <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> / 방향키 · <kbd>Shift</kbd> 달리기</td></tr>
      <tr><td>변기</td><td>변기 앞으로 가면 <b>자동으로 앉아요</b></td></tr>
      <tr><td>힘주기</td><td>커서가 움직일 때 <b>화면 아무 곳이나 터치</b> (<kbd>Space</kbd>)</td></tr>
      <tr><td>구간</td><td><b style="color:#3ddc5a">초록</b> → <b style="color:#ffd23a">노랑</b> → <b style="color:#ff4a3d">빨강</b> → <b>검정</b> 순으로 똥이 작고 평범해져요</td></tr>
      <tr><td>꺼내기</td><td>변기 앞에서 <b>똥꺼내기</b> 버튼 (<kbd>E</kbd>)</td></tr>
      <tr><td>판매</td><td>왼쪽 상점의 <b>똥개</b>에게 다가가세요</td></tr>
      <tr><td>가격</td><td>일반 ×1 · 은 ×3 · 금 ×5 · 피 ×10 · 무지개 ×20</td></tr>
      <tr><td>메뉴</td><td><kbd>Esc</kbd> 일시정지 / 창 닫기</td></tr></table>`);
  }
  settings(apply) {
    const q = ['auto', 'low', 'medium', 'high'], qn = { auto: '자동', low: '낮음', medium: '중간', high: '높음' };
    this.modal('설정', `
      <div class="set-row"><span>그래픽 품질</span><div class="seg-sel" data-k="quality">${q.map(k => `<button data-v="${k}" class="${settings.quality === k ? 'on' : ''}">${qn[k]}</button>`).join('')}</div></div>
      <div class="set-row"><span>효과음</span><input type="range" min="0" max="1" step="0.05" data-k="sfx" value="${settings.sfx}"></div>
      <div class="set-row"><span>음악</span><input type="range" min="0" max="1" step="0.05" data-k="music" value="${settings.music}"></div>
      <div class="set-row"><span>조이스틱 표시</span><div class="seg-sel" data-k="joystick"><button data-v="1" class="${settings.joystick ? 'on' : ''}">켜기</button><button data-v="0" class="${!settings.joystick ? 'on' : ''}">끄기</button></div></div>`,
    body => {
      body.querySelectorAll('.seg-sel').forEach(s => s.addEventListener('click', e => {
        const b = e.target.closest('button'); if (!b) return; sound.ui('click');
        s.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
        settings[s.dataset.k] = s.dataset.k === 'joystick' ? b.dataset.v === '1' : b.dataset.v; apply();
      }));
      body.querySelectorAll('input').forEach(i => i.addEventListener('input', () => { settings[i.dataset.k] = +i.value; apply(); }));
    });
  }
  confirm(title, text, yes) {
    this.modal(title, `<p>${text}</p><div class="confirm-btns"><button data-no>취소</button><button class="danger" data-yes>확인</button></div>`, body => {
      body.querySelector('[data-no]').onclick = () => { sound.ui('back'); this.close('modal'); };
      body.querySelector('[data-yes]').onclick = () => { sound.ui('click'); this.close('modal'); yes(); };
    });
  }
}
