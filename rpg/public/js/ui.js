// DOM UI: HUD, 대화창, 선택지, 메뉴, 상점, 알림, 타이틀, 사망/엔딩
import { G } from './state.js';
import { ITEMS, SHOPS, SKILLS, SKILL_ORDER } from './data/items.js';
import { QUESTS } from './data/quests.js';
import { LORE } from './data/lore.js';
import { objective } from './data/story.js';
import { esc } from './util.js';
import { sfx, toggleSound, audio } from './audio.js';
import { charFrames } from './sprites.js';

const $ = s => document.querySelector(s);
const el = { hud: $('#hud'), dlg: $('#dialog'), name: $('#dialog .name'), text: $('#dialog .text'), ch: $('#dialog .choices'), pc: $('#portrait'), toasts: $('#toasts'), banner: $('#banner'), fade: $('#fade'), menu: $('#menu'), shop: $('#shop'), boss: $('#boss'), over: $('#over') };

// ───────── HUD ─────────
let hudCache = {};
export function hud(need) {
  if (!G.p || !G.st) return;
  const p = G.p, st = G.st, set = (k, v, fn) => { if (hudCache[k] !== v) { hudCache[k] = v; fn(v); } };
  el.hud.hidden = G.mode === 'title';
  set('hp', `${Math.ceil(p.hp)}/${st.maxHp}`, v => { $('#hpb i').style.width = (100 * p.hp / st.maxHp) + '%'; $('#hpb span').textContent = 'HP ' + v; });
  set('mp', `${Math.floor(p.mp)}/${st.maxMp}`, v => { $('#mpb i').style.width = (100 * p.mp / st.maxMp) + '%'; $('#mpb span').textContent = 'MP ' + v; });
  set('xp', `${G.exp}/${need(G.lv)}`, () => { $('#xpb i').style.width = (100 * G.exp / need(G.lv)) + '%'; });
  set('lv', G.lv, v => { $('#lvl').textContent = 'Lv.' + v; });
  set('gold', G.gold, v => { $('#gold').textContent = '💰 ' + v + 'G'; });
  set('obj', objective(G), v => { $('#obj').textContent = '★ ' + v; });
  set('area', G.map?.name, v => { $('#area').textContent = v; });
  const sk = SKILL_ORDER.map(id => `${G.skills.includes(id) ? 1 : 0}${Math.max(0, Math.ceil((p.cd[id] || 0) * 10))}${p.mp >= SKILLS[id].mp ? 1 : 0}`).join();
  set('sk', sk, () => {
    $('#skills').innerHTML = SKILL_ORDER.map((id, i) => {
      const s = SKILLS[id], has = G.skills.includes(id), cd = p.cd[id] || 0;
      return `<div class="sk ${has ? '' : 'lock'} ${has && p.mp < s.mp ? 'nomp' : ''}" data-a="s${i + 1}" title="${s.name}"><b>${i + 1}</b>${has ? s.icon : '🔒'}${cd > 0 ? `<i style="height:${Math.min(100, cd / s.cd * 100)}%"></i>` : ''}</div>`;
    }).join('');
  });
  const b = G.boss;
  el.boss.hidden = !b || b.dead;
  if (b && !b.dead) set('boss', `${b.d.name}${Math.ceil(b.hp)}`, () => { $('#boss b').textContent = b.d.name; $('#boss i').style.width = Math.max(0, 100 * b.hp / b.max) + '%'; });
}
export function resetHud() { hudCache = {}; }

export function banner(t) {
  el.banner.textContent = t; el.banner.classList.remove('show'); void el.banner.offsetWidth; el.banner.classList.add('show');
}
export function toast(t) {
  const d = document.createElement('div'); d.className = 'toast'; d.textContent = t;
  el.toasts.appendChild(d);
  while (el.toasts.children.length > 5) el.toasts.firstChild.remove();
  setTimeout(() => d.classList.add('out'), 2600); setTimeout(() => d.remove(), 3200);
}
export function fade(v) { el.fade.style.opacity = v; return new Promise(r => setTimeout(r, 260)); }

// ───────── 대화 ─────────
let lineRes = null, full = '', shown = 0, typeT = null, shownAt = 0, chRes = null, chIdx = 0, chOpts = [];
export function showLine(who, text, portrait) {
  el.dlg.hidden = false; el.ch.innerHTML = ''; el.dlg.classList.toggle('narr', !who);
  el.name.textContent = who; el.name.hidden = !who;
  const pc = el.pc.getContext('2d');
  pc.clearRect(0, 0, 64, 64);
  el.pc.hidden = !portrait;
  if (portrait) { pc.imageSmoothingEnabled = false; pc.drawImage(portrait, 0, 0, 64, 64); }
  full = text; shown = 0; el.text.textContent = ''; shownAt = performance.now();
  clearInterval(typeT);
  typeT = setInterval(() => {
    shown += 2; el.text.textContent = full.slice(0, shown);
    if (shown % 6 === 0) sfx('talk');
    if (shown >= full.length) clearInterval(typeT);
  }, 22);
  return new Promise(r => { lineRes = r; });
}
export function advance() {
  if (chRes) return pickChoice(chIdx);
  if (!lineRes || performance.now() - shownAt < 120) return;
  if (shown < full.length) { shown = full.length; el.text.textContent = full; clearInterval(typeT); return; }
  const r = lineRes; lineRes = null; sfx('menu'); r();
}
export function choose(opts) {
  el.dlg.hidden = false; chOpts = opts; chIdx = 0;
  if (!el.text.textContent) { el.name.hidden = true; el.pc.hidden = true; }
  drawChoices();
  return new Promise(r => { chRes = r; shownAt = performance.now(); });
}
function drawChoices() {
  el.ch.innerHTML = chOpts.map((o, i) => `<button class="${i === chIdx ? 'sel' : ''}" data-i="${i}">${i === chIdx ? '▶ ' : ''}${esc(o)}</button>`).join('');
  el.ch.querySelectorAll('button').forEach(b => b.onclick = e => { e.stopPropagation(); pickChoice(+b.dataset.i); });
}
export function choiceMove(d) { if (!chRes) return; chIdx = (chIdx + d + chOpts.length) % chOpts.length; sfx('menu'); drawChoices(); }
function pickChoice(i) {
  if (performance.now() - shownAt < 150) return;
  const r = chRes; chRes = null; el.ch.innerHTML = ''; sfx('menu'); r(i);
}
export function hideDialog() { el.dlg.hidden = true; clearInterval(typeT); lineRes = null; }
el.dlg.addEventListener('click', () => advance());

// ───────── 상점 ─────────
let shopRes = null;
export function openShop(id) {
  const prev = G.mode; G.mode = 'shop';
  el.shop.hidden = false;
  let tab = 'buy';
  const draw = () => {
    const rows = tab === 'buy'
      ? SHOPS[id].map(k => [k, ITEMS[k].price])
      : Object.keys(G.inv).filter(k => ITEMS[k].price && ITEMS[k].type !== 'key' && !Object.values(G.eq).includes(k)).map(k => [k, Math.floor(ITEMS[k].price / 2)]);
    el.shop.innerHTML = `<div class="win"><h2>🏪 상점 <span class="gold">💰 ${G.gold}G</span></h2>
      <div class="tabs"><button data-t="buy" class="${tab === 'buy' ? 'on' : ''}">사기</button><button data-t="sell" class="${tab === 'sell' ? 'on' : ''}">팔기</button></div>
      <div class="list">${rows.map(([k, pr]) => { const it = ITEMS[k], st = it.atk ? `공격 +${it.atk}` : it.def ? `방어 +${it.def}` : ''; return `<div class="row"><span class="ic">${it.icon}</span><span class="nm">${esc(it.name)} ${G.inv[k] ? `<small>(보유 ${G.inv[k]})</small>` : ''}<small>${esc(it.desc)} ${st}</small></span><button data-k="${k}" ${tab === 'buy' && G.gold < pr ? 'disabled' : ''}>${pr}G</button></div>`; }).join('') || '<p class="empty">팔 수 있는 물건이 없다.</p>'}</div>
      <button class="close">닫기 (Esc)</button></div>`;
    el.shop.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { tab = b.dataset.t; sfx('menu'); draw(); });
    el.shop.querySelectorAll('[data-k]').forEach(b => b.onclick = () => {
      const k = b.dataset.k, it = ITEMS[k];
      if (tab === 'buy') { if (G.gold < it.price) return; G.gold -= it.price; G.inv[k] = (G.inv[k] || 0) + 1; sfx('coin'); if (['weapon', 'armor', 'acc'].includes(it.type)) toast(`${it.name} 구입! 메뉴(I) > 가방에서 장비하자.`); }
      else { G.gold += Math.floor(it.price / 2); G.take(k); sfx('coin'); }
      draw();
    });
    el.shop.querySelector('.close').onclick = closeShop;
  };
  draw();
  return new Promise(r => { shopRes = () => { G.mode = prev; r(); }; });
}
export function closeShop() { el.shop.hidden = true; if (shopRes) { const r = shopRes; shopRes = null; r(); } }

// ───────── 메뉴 ─────────
let mtab = 'status', menuApi = null;
export function openMenu(api, tab) {
  menuApi = api; if (tab) mtab = tab;
  G.mode = 'menu'; el.menu.hidden = false; sfx('menu'); drawMenu();
}
export function closeMenu() { el.menu.hidden = true; G.mode = 'play'; }
export function menuTab(d) { const t = ['status', 'bag', 'quest', 'lore', 'opt']; mtab = t[(t.indexOf(mtab) + d + t.length) % t.length]; sfx('menu'); drawMenu(); }
function drawMenu() {
  const st = G.st, p = G.p, it = id => ITEMS[id];
  const tabs = [['status', '상태'], ['bag', '가방'], ['quest', '퀘스트'], ['lore', '기록'], ['opt', '설정']];
  let body = '';
  if (mtab === 'status') {
    const h = Math.floor(G.playTime / 3600), mi = Math.floor(G.playTime / 60) % 60;
    body = `<div class="stat"><canvas id="mport" width="64" height="64"></canvas><div><h3>${esc(G.name)} <small>Lv.${G.lv}</small></h3>
      <p>HP ${Math.ceil(p.hp)} / ${st.maxHp} · MP ${Math.floor(p.mp)} / ${st.maxMp}</p><p>공격력 ${st.atk} · 방어력 ${st.def} · 이동 ${Math.round(st.spd * 100)}%</p>
      <p>경험치 ${G.exp} / ${menuApi.need(G.lv)} · 💰 ${G.gold}G · 플레이 ${h}시간 ${mi}분</p></div></div>
      <h4>장비</h4><div class="eq">${['weapon', 'armor', 'acc'].map(s => `<div>${{ weapon: '무기', armor: '갑옷', acc: '장신구' }[s]}: ${G.eq[s] ? it(G.eq[s]).icon + ' ' + esc(it(G.eq[s]).name) : '<i>없음</i>'}</div>`).join('')}</div>
      <h4>스킬</h4><div class="skl">${SKILL_ORDER.map((id, i) => `<div class="${G.skills.includes(id) ? '' : 'lock'}">[${i + 1}] ${SKILLS[id].icon} ${SKILLS[id].name} <small>MP ${SKILLS[id].mp} — ${SKILLS[id].desc}</small></div>`).join('')}</div>`;
  } else if (mtab === 'bag') {
    const ids = Object.keys(G.inv).sort((a, b) => 'use weapon armor acc mat key'.indexOf(it(a).type) - 'use weapon armor acc mat key'.indexOf(it(b).type));
    body = `<div class="bag">${ids.map(k => { const x = it(k), eq = Object.values(G.eq).includes(k); return `<button class="item ${eq ? 'eq' : ''}" data-k="${k}"><span class="ic">${x.icon}</span><span>${esc(x.name)}${eq ? ' <b>E</b>' : ''}</span><small>×${G.inv[k]}</small></button>`; }).join('') || '<p class="empty">비어 있다.</p>'}</div><div class="desc" id="idesc">아이템을 누르면 사용/장비합니다.</div>`;
  } else if (mtab === 'quest') {
    const qs = Object.entries(G.quests);
    body = `<div class="q main"><b>★ 메인</b> ${esc(objective(G))}</div>` + (qs.length ? qs.map(([id, q]) => {
      const Q = QUESTS[id], s = G.qs(id);
      const prog = Q.type === 'kill' || Q.type === 'collect' ? ` (${Math.min(G.qp(id), Q.n)}/${Q.n})` : Q.type === 'flag' && Q.flags.length > 1 ? ` (${G.qp(id)}/${Q.flags.length})` : '';
      return `<div class="q ${s === 3 ? 'done' : s === 2 ? 'ready' : ''}"><b>${s === 3 ? '✅' : s === 2 ? '❗' : '📜'} ${esc(Q.title)}${prog}</b><small>${esc(Q.where)} — ${esc(Q.desc)}</small></div>`;
    }).join('') : '<p class="empty">진행 중인 의뢰가 없다. 마을 사람들에게 말을 걸어 보자.</p>');
  } else if (mtab === 'lore') {
    const ids = Object.keys(LORE);
    body = `<p class="small">책장과 비석에서 읽은 기록 (${Object.keys(G.lore).length}/${ids.length})</p><div class="lore">${ids.map(id => G.lore[id] ? `<button data-l="${id}">📖 ${esc(LORE[id][0])}</button>` : '<button disabled>??? </button>').join('')}</div><div class="desc" id="ldesc"></div>`;
  } else {
    body = `<div class="opts"><button data-o="save">💾 지금 저장</button><button data-o="snd">${audio.on ? '🔊 소리 끄기' : '🔇 소리 켜기'} (M)</button><button data-o="title">🏠 타이틀로</button></div>
      <h4>조작법</h4><p class="small">이동: 방향키/WASD · 공격: Z/Space · 대화·조사: E/X · 구르기: Shift · 스킬: 1~6<br>메뉴: I/Esc (←→ 탭 이동) · 채팅: Enter · 소리: M<br>채팅 명령: /도움 · /누구 · /귓 이름 내용</p>`;
  }
  el.menu.innerHTML = `<div class="win"><div class="tabs">${tabs.map(([k, n]) => `<button data-m="${k}" class="${mtab === k ? 'on' : ''}">${n}</button>`).join('')}</div><div class="body">${body}</div><button class="close">닫기 (Esc)</button></div>`;
  el.menu.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { mtab = b.dataset.m; sfx('menu'); drawMenu(); });
  el.menu.querySelector('.close').onclick = closeMenu;
  const mp = $('#mport');
  if (mp) { const c = mp.getContext('2d'); c.imageSmoothingEnabled = false; c.drawImage(charFrames(G.look)[0][0], 0, 0, 64, 64); }
  el.menu.querySelectorAll('[data-k]').forEach(b => {
    b.onmouseenter = () => { const x = it(b.dataset.k); $('#idesc').textContent = `${x.name} — ${x.desc}`; };
    b.onclick = () => { const k = b.dataset.k, x = it(k); if (x.type === 'mat' || x.type === 'key') { $('#idesc').textContent = `${x.name} — ${x.desc}`; return; } menuApi.useItem(k); drawMenu(); };
  });
  el.menu.querySelectorAll('[data-l]').forEach(b => b.onclick = () => { const [t, s] = LORE[b.dataset.l]; $('#ldesc').innerHTML = `<b>${esc(t)}</b><br>${esc(s.replace(/\{n\}/g, G.name)).replace(/\n/g, '<br>')}`; });
  el.menu.querySelectorAll('[data-o]').forEach(b => b.onclick = () => {
    const o = b.dataset.o;
    if (o === 'save') { menuApi.save(); toast('💾 저장했다!'); }
    if (o === 'snd') { toggleSound(); drawMenu(); }
    if (o === 'title') { menuApi.save(); location.reload(); }
  });
}

// ───────── 사망 / 엔딩 ─────────
export function death() {
  el.over.innerHTML = '<div class="dead"><h2>쓰러졌다…</h2><p>별빛이 당신을 마을로 데려갑니다.</p></div>';
  el.over.hidden = false;
  return new Promise(r => setTimeout(() => { el.over.hidden = true; r(); }, 2200));
}
export function credits(lines) {
  el.over.innerHTML = `<div class="credits"><div class="roll">${lines.map(l => `<p>${esc(l) || '&nbsp;'}</p>`).join('')}</div><button>계속하기</button></div>`;
  el.over.hidden = false;
  return new Promise(r => { el.over.querySelector('button').onclick = () => { el.over.hidden = true; r(); }; });
}

// ───────── 타이틀 / 캐릭터 만들기 ─────────
const HAIR = ['#5a3a22', '#1a1a1a', '#e8c070', '#d0482a', '#8a5ad0', '#4ab0e0', '#e8e8e8'];
const SHIRT = ['#3a6ea5', '#a03a3a', '#3a8a4a', '#8a5ad0', '#d08a2a', '#2a2a3a', '#e0e0e0'];
export function title({ hasSave, saveInfo, onNew, onCont }) {
  const t = $('#title');
  t.hidden = false;
  const look = { skin: '#f0c49c', hair: HAIR[0], shirt: SHIRT[0], pants: '#3a3a50', cape: null };
  $('#btnCont').disabled = !hasSave;
  if (hasSave) $('#btnCont').innerHTML = `이어하기 <small>${esc(saveInfo.name)} · Lv.${saveInfo.lv}</small>`;
  const sw = (id, cols, key) => {
    $(id).innerHTML = cols.map(c => `<button style="background:${c}" data-c="${c}"></button>`).join('');
    $(id).querySelectorAll('button').forEach(b => b.onclick = () => { look[key] = b.dataset.c; $(id).querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); prev(); });
    $(id).firstChild.classList.add('on');
  };
  const prev = () => { const c = $('#preview').getContext('2d'); c.imageSmoothingEnabled = false; c.clearRect(0, 0, 96, 96); const f = charFrames(look); c.drawImage(f[Math.floor(Date.now() / 900) % 4 === 3 ? 3 : [0, 2, 1][Math.floor(Date.now() / 900) % 3]][0], 0, 0, 96, 96); };
  sw('#hairs', HAIR, 'hair'); sw('#shirts', SHIRT, 'shirt');
  const pv = setInterval(prev, 300);
  $('#btnNew').onclick = () => { sfx('menu'); $('#tmenu').hidden = true; $('#create').hidden = false; $('#pname').focus(); prev(); };
  $('#btnCont').onclick = () => { clearInterval(pv); t.hidden = true; onCont(); };
  $('#btnStart').onclick = () => {
    const name = $('#pname').value.trim().replace(/[<>]/g, '').slice(0, 10) || '루카';
    clearInterval(pv); t.hidden = true; onNew(name, { ...look });
  };
  $('#pname').onkeydown = e => { if (e.key === 'Enter') $('#btnStart').click(); };
}
