// 메뉴 화면: 은신처(장비·창고·상인·출격), 수색 창, 가방, 결과 화면
import { G, setClass, cls, kit, capacity, used, stashUsed, STASH_CAP, SLOT_LABEL, slotFor, toKit, toStash, moveCons, sell, sellCons, buy, traderList, freeKit, kitValue, equip, unequip, lootTake, lootTakeAll, dropFromBag, readNote, useMed, useBattery, writeSave } from './game.js';
import { ITEMS, RARITY, CONS, ZONES, CONTAINERS, iconURL, valueOf, sellPrice, won } from './items.js';
import { WEAPON } from './weapons.js';
import { play } from './sound.js';
import { CLASSES, CLASS, portrait } from './classes.js';
import { net, hostRoom, joinRoom, leaveRoom, inRoom, matesInRaid, updateMe } from './net.js';

const $ = s => document.querySelector(s);
const SLOTS = ['melee', 'secondary', 'primary', 'armor', 'bag'];
let hooks = {};
export function setHooks(h) { hooks = h; }

// ───────── 아이템 칸 ─────────
function tile(o, src, key, extra = '') {
  if (!o) return `<div class="slot empty" data-l="${extra}"></div>`;
  const it = ITEMS[o.id], s = sel && sel.o === o ? ' sel' : '';
  const n = it.cat === 'cons' ? `<span class="n">${o.n}</span>` : it.cat === 'armor' ? `<span class="n">${Math.ceil(o.dur)}</span>` : '';
  const sz = it.size ? `<span class="sz">${'<i></i>'.repeat(it.size)}</span>` : '';
  return `<div class="slot${s}" data-src="${src}" data-k="${key}" style="background-image:url(${iconURL(o.id)})" title="${it.name}">${sz}${n}<span class="rb" style="background:${RARITY[it.r].col}"></span></div>`;
}
function detailHTML(o, acts, note = '') {
  if (!o) return `<div class="info"><p>${note || '아이템을 누르면 자세한 정보가 나온다.'}</p></div>`;
  const it = ITEMS[o.id], w = WEAPON[o.id];
  let stat = `${RARITY[it.r].name} · ${it.size ? `${it.size}칸` : '파우치'} · 가치 ${won(valueOf(o))}`;
  if (w) stat += w.melee ? ` · 피해 ${w.dmg}` : ` · 피해 ${w.dmg}${w.pellets ? '×' + w.pellets : ''} · 탄창 ${w.mag || '탄띠'}`;
  if (it.cat === 'armor') stat += ` · 내구도 ${Math.ceil(o.dur)}/${it.dur}`;
  if (it.cat === 'bag') stat += ` · 가방 +${it.cap}칸`;
  if (it.cat === 'cons') stat += ` · ${o.n}개`;
  return `<div class="icon" style="background-image:url(${iconURL(o.id)})"></div><div class="info"><b style="color:${RARITY[it.r].col}">${it.name}</b><p>${stat}<br>${it.desc}${note ? '<br>' + note : ''}</p></div><div class="acts">${acts.map(([l, f, c]) => `<button class="btn ${c || ''}" data-act="${l}">${l}</button>`).join('')}</div>`;
}
let sel = null, actMap = {};
function bindDetail(el, o, acts, note) {
  el.innerHTML = detailHTML(o, acts, note);
  actMap = Object.fromEntries(acts.map(a => [a[0], a[1]]));
  el.onclick = e => { const b = e.target.closest('[data-act]'); if (b && actMap[b.dataset.act]) { play('ui'); actMap[b.dataset.act](); } };
}
function consTable(mode) {
  const k = kit(), sc = G.save.stashCons;
  return `<table class="cons">${CONS.map(c => {
    const it = ITEMS[c];
    const left = `<td><img src="${iconURL(c)}"> ${it.name}</td><td class="num">${k.cons[c]}<small>/${it.cap}</small></td>`;
    if (mode === 'gear') return `<tr>${left}<td><button class="btn small" data-cons="${c}" data-dir="1">◀</button><button class="btn small" data-cons="${c}" data-dir="-1">▶</button></td><td class="num"><small>창고</small> ${sc[c]}</td></tr>`;
    if (mode === 'raid') return `<tr>${left}<td>${c === 'bandage' || c === 'medkit' || c === 'battery' ? `<button class="btn small" data-use="${c}">사용</button>` : ''}</td></tr>`;
    return '';
  }).join('')}</table>`;
}
function kitHTML(mode) {
  const k = kit();
  return `<div class="sec">장착 <small>위험 부담 ${won(kitValue())}</small></div>
  <div class="equip">${SLOTS.map(s => `<div>${tile(k.slots[s], 'slot', s, SLOT_LABEL[s])}<div class="lbl">${SLOT_LABEL[s]}</div></div>`).join('')}</div>
  <div class="sec">가방 <small>${used()} / ${capacity()}칸</small></div>
  <div class="grid">${k.bag.map((o, i) => tile(o, 'bag', i)).join('') || '<p style="color:#5a5044;grid-column:1/-1">비어 있다</p>'}</div>
  <div class="sec">파우치 <small>칸을 차지하지 않는다</small></div>${consTable(mode)}`;
}
function findObj(src, key) {
  const k = kit();
  if (src === 'slot') return k.slots[key];
  if (src === 'bag') return k.bag[key];
  if (src === 'stash') return G.save.stash[key];
  if (src === 'loot') return G.looting?.loot[key];
  return null;
}

// ───────── 은신처 ─────────
let tab = 'gear', zoneSel = 0, shopSel = null, clsSel = null;
export function openHideout(t = tab) {
  tab = t; sel = null; shopSel = null;
  for (const b of document.querySelectorAll('.tab')) b.classList.toggle('on', b.dataset.tab === tab);
  renderHideout();
}
document.querySelector('.tabs').addEventListener('click', e => { const b = e.target.closest('.tab'); if (b) { play('ui'); openHideout(b.dataset.tab); } });
export function renderHideout() {
  const s = G.save;
  $('#money').textContent = won(s.money);
  const L = $('#leftBody'), R = $('#rightBody');
  if (tab === 'gear') {
    $('#leftTitle').innerHTML = '내 장비 <small>출격할 때 가져간다</small>';
    $('#rightTitle').innerHTML = `창고 <small>${stashUsed()} / ${STASH_CAP}칸</small>`;
    L.innerHTML = kitHTML('gear');
    R.innerHTML = `<div class="grid">${s.stash.map((o, i) => tile(o, 'stash', i)).join('') || '<p style="color:#5a5044;grid-column:1/-1">창고가 비어 있다</p>'}</div>`;
  } else if (tab === 'trader') {
    $('#leftTitle').innerHTML = '상인 「넝마주이」 <small>지역을 열수록 물건이 늘어난다</small>';
    $('#rightTitle').innerHTML = `창고 <small>눌러서 판매</small>`;
    const list = traderList();
    L.innerHTML = `<table class="shop">${list.map((t, i) => `<tr data-shop="${i}" class="${shopSel === i ? 'sel' : ''}"><td><img src="${iconURL(t.id)}"></td><td style="color:${RARITY[ITEMS[t.id].r].col}">${ITEMS[t.id].name}${ITEMS[t.id].cat === 'cons' ? ` ×${ITEMS[t.id].pack}` : ''}</td><td class="p">${won(t.price)}</td></tr>`).join('')}</table>`;
    R.innerHTML = `<div class="grid">${s.stash.map((o, i) => tile(o, 'stash', i)).join('')}</div><div class="sec">창고 소모품</div><table class="cons">${CONS.map(c => `<tr><td><img src="${iconURL(c)}"> ${ITEMS[c].name}</td><td class="num">${s.stashCons[c]}</td><td><button class="btn small" data-sellc="${c}" ${s.stashCons[c] ? '' : 'disabled'}>묶음 판매 ${won(Math.round(ITEMS[c].value * Math.min(ITEMS[c].pack, s.stashCons[c] || ITEMS[c].pack) * 0.85))}</button></td></tr>`).join('')}</table>`;
  } else if (tab === 'class') {
    const cur = cls(), C = CLASS[clsSel] || cur;
    $('#leftTitle').innerHTML = '직업 <small>출격 전에 고른다</small>';
    $('#rightTitle').innerHTML = `${C.name} <small>${C.tag}</small>`;
    L.innerHTML = `<div class="classes">${CLASSES.map(c => `<div class="cls ${c.id === C.id ? 'sel' : ''}" data-cls="${c.id}"><img src="${portrait(c.id)}"><div><b style="color:${c.col}">${c.name}</b><small>${c.tag}</small>${c.id === cur.id ? '<div class="now">● 사용 중</div>' : ''}</div></div>`).join('')}</div>`;
    const bar = (n, v, max, txt) => `<span>${n}</span><div class="meter"><i style="width:${Math.min(100, v / max * 100)}%"></i></div><span>${txt}</span>`;
    R.innerHTML = `<div class="clsBig"><img src="${portrait(C.id)}"><div><h3 style="color:${C.col}">${C.name}</h3><p>${C.desc}</p></div></div>
      <div class="bars">${bar('체력', C.hp, 150, C.hp)}${bar('속도', C.spd * 100 - 70, 40, Math.round(C.spd * 100) + '%')}</div>
      <div class="sec">특성</div><ul class="perks">${C.perks.map(t => `<li>${t}</li>`).join('')}</ul>
      <div class="skillCard"><b>[Z] ${C.skill.name}</b><small>재사용 ${C.skill.cd}초</small><p style="margin:4px 0 0;color:#b8ae98">${C.skill.desc}</p></div>
      <div class="center">${C.id === cur.id ? '<button class="btn big" disabled>사용 중</button>' : `<button id="setCls" class="btn big go">이 직업으로 하기</button>`}</div>`;
  } else if (tab === 'team') {
    $('#leftTitle').innerHTML = '함께하기 <small>최대 4명 · 협동</small>';
    $('#rightTitle').innerHTML = '함께하는 법';
    const st = `<div class="status" id="mpStatus">${net.status || ''}</div>`;
    if (!inRoom()) {
      L.innerHTML = `<div class="mp"><label>내 이름</label><input id="mpName" maxlength="12" value="${(s.name || '').replace(/"/g, '')}" placeholder="이름">
        <label>방 만들기</label><button id="mpHost" class="btn big go">방 만들기</button>
        <label>친구 방에 들어가기</label><div class="row"><input id="mpCode" class="code" maxlength="4" placeholder="CODE" autocomplete="off"><button id="mpJoin" class="btn big">참가</button></div>
        ${st}
        <details><summary>고급: 연결 서버</summary><label>비우면 기본 공개 서버를 쓴다. 직접 띄운 PeerJS 서버 주소 (예: http://192.168.0.10:9000/)</label><input id="mpServer" value="${(G.opt.mpServer || '').replace(/"/g, '')}" placeholder="기본 공개 서버"></details></div>`;
    } else {
      L.innerHTML = `<div class="mp"><label>방 코드 — 친구에게 알려 줘라</label><div class="roomCode">${net.code || '····'}</div>
        <div class="sec">사람들 <small>${net.members.length} / 4</small></div>
        ${net.members.map((m, i) => `<div class="mem"><img src="${portrait(CLASS[m.cls] ? m.cls : 'survivor')}"><b style="color:${(CLASS[m.cls] || CLASS.survivor).col}">${m.name}${m.id === G.myId ? ' (나)' : ''}</b>${i === 0 ? '<span class="host">방장</span>' : ''}<span class="w ${m.where === 'raid' ? 'raid' : ''}">${(CLASS[m.cls] || CLASS.survivor).name} · ${m.where === 'raid' ? '작전 중' : m.where === 'result' ? '결과 확인' : '은신처'}</span></div>`).join('')}
        ${st}<div class="center"><button id="mpLeave" class="btn danger">방 나가기</button></div></div>`;
    }
    R.innerHTML = `<div class="info" style="line-height:1.7;color:#b8ae98">
      <p>▸ 한 명이 <b>방 만들기</b>를 누르고, 나온 4글자 코드를 친구에게 알려 준다.</p>
      <p>▸ 친구는 코드를 넣고 <b>참가</b>. 인터넷만 되면 어디서든 된다.</p>
      <p>▸ 모두 은신처에서 준비하면 <b>방장</b>이 출격 탭에서 지역을 골라 출격한다. 은신처에 있는 사람이 함께 들어간다.</p>
      <p>▸ 전리품은 <b>각자 따로</b> 나온다. 같은 상자를 열어도 서로 다른 물건.</p>
      <p>▸ 체력이 다 떨어지면 <b>쓰러진다</b>. 40초 안에 동료가 다가가 [E]를 누르고 있으면 살아난다.</p>
      <p>▸ 탈출은 각자. 먼저 나가도 동료는 계속 싸운다.</p>
      <p style="color:#8a8070">서로 다른 인터넷(휴대폰 데이터 등)에서는 연결이 느리거나 안 될 수도 있다.</p></div>`;
  } else {
    $('#leftTitle').innerHTML = '작전 지역';
    $('#rightTitle').innerHTML = '출격 준비';
    L.innerHTML = `<div class="zones">${ZONES.map((z, i) => {
      const lock = i + 1 > s.unlocked;
      return `<div class="zone ${lock ? 'lock' : ''} ${zoneSel === i ? 'sel' : ''}" data-zone="${i}"><b>${lock ? '???' : z.name}</b><span class="st">${'☠'.repeat(z.tier)}</span><p>${lock ? `이전 지역에서 한 번 탈출하면 열린다` : `${z.desc}<br>제한 시간 ${z.time / 60}분 · 우두머리 출현 ${Math.round(z.boss * 100)}% · 탈출 ${s.zoneWins[z.id] || 0}회`}</p></div>`;
    }).join('')}</div>`;
    const k = kit(), hasW = k.slots.melee || k.slots.secondary || k.slots.primary;
    const st = s.stats;
    R.innerHTML = `<div class="sec">들고 가는 것</div>
      <div class="equip">${SLOTS.map(sl => `<div>${tile(k.slots[sl], 'slot', sl, SLOT_LABEL[sl])}<div class="lbl">${SLOT_LABEL[sl]}</div></div>`).join('')}</div>
      <p style="margin:8px 0;color:#b8ae98">가방 ${used()}/${capacity()}칸 · 탄약 ${['9mm', 'shell', '762', 'belt', '357', 'bolt', '40mm', 'gas'].filter(c => k.cons[c]).map(c => `${ITEMS[c].name} ${k.cons[c]}`).join(', ') || '없음'} · 붕대 ${k.cons.bandage} · 구급 ${k.cons.medkit}</p>
      <p style="color:#ff8060;margin-bottom:8px">${hasW ? '' : '무기가 없다! '}죽으면 위험 부담 ${won(kitValue())} 만큼을 잃는다.</p>
      <p style="margin-bottom:8px">직업: <b style="color:${cls().col}">${cls().name}</b> · 기술 [Z] ${cls().skill.name}</p>
      <div class="center">${net.client ? `<p style="color:#9ad0ff">방장이 출격하면 함께 들어간다. 장비를 챙기고 기다려라.</p>` : net.host && matesInRaid() ? `<button class="btn big" disabled>동료가 아직 작전 중</button>` : `<button id="deployGo" class="btn big go">▶ ${net.host && net.members.length > 1 ? `함께 출격 (${net.members.filter(m => m.where === 'hideout' || m.id === G.myId).length}명)` : '출격'}: ${ZONES[zoneSel].name}</button>`}${hasW ? '' : '<br><button id="freeKit" class="btn">기본 지급품 받기 (검·권총)</button>'}</div>
      <div class="sec">기록</div>
      <div class="stats"><div>출격 <b>${st.raids}</b></div><div>탈출 <b>${st.extracts}</b></div><div>사망 <b>${st.deaths}</b></div><div>처치 <b>${st.kills}</b></div><div>총 수익 <b>${won(st.earned)}</b></div><div>최고 한탕 <b>${won(st.bestRaid)}</b></div></div>`;
  }
  updateDetail();
}
function updateDetail() {
  const D = $('#detail');
  if (tab === 'trader' && shopSel != null) {
    const t = traderList()[shopSel];
    if (t) { const o = { id: t.id, n: ITEMS[t.id].pack, dur: ITEMS[t.id].dur }; bindDetail(D, o, [[`구매 ${won(t.price)}`, () => { buy(t); renderHideout(); }, 'go']]); return; }
  }
  if (tab === 'class' || tab === 'team') { bindDetail(D, null, [], tab === 'class' ? '직업마다 체력·속도·특성과 [Z] 기술이 다르다. 은신처에서 언제든 바꿀 수 있다.' : '방 코드로 친구와 함께 들어간다. 몬스터는 방장 쪽에서 움직인다.'); return; }
  if (!sel) { bindDetail(D, null, [], tab === 'deploy' ? '지역을 고르고 출격하라. 탈출하면 가져온 것은 모두 창고로 옮길 수 있다.' : tab === 'trader' ? '왼쪽에서 사고, 오른쪽 창고에서 판다.' : '창고의 물건을 누르면 가방에 넣거나 장착할 수 있다. 소모품은 ◀ ▶ 로 옮긴다.'); return; }
  const o = sel.o, it = ITEMS[o.id], acts = [];
  if (sel.src === 'stash') {
    if (tab === 'gear') acts.push([slotFor(o) ? '장착' : '가방에 넣기', () => { toKit(o); sel = null; renderHideout(); }]);
    acts.push([`판매 ${won(sellPrice(o))}`, () => { sell(o); sel = null; renderHideout(); }, 'danger']);
  } else if (sel.src === 'bag') {
    if (slotFor(o)) acts.push(['장착', () => { equip(o); sel = null; renderHideout(); }]);
    acts.push(['창고로', () => { toStash(o); sel = null; renderHideout(); }]);
  } else if (sel.src === 'slot') {
    acts.push(['창고로', () => { unequip(sel.key, G.save.stash); sel = null; renderHideout(); }]);
  }
  if (it.cat === 'note') acts.push(['읽기', () => readNote(o)]);
  bindDetail(D, o, acts);
}
$('#hideout').addEventListener('click', e => {
  const t = e.target;
  const sl = t.closest('.slot[data-src]');
  if (sl) { const o = findObj(sl.dataset.src, sl.dataset.k); sel = o ? { src: sl.dataset.src, key: sl.dataset.k, o } : null; shopSel = null; play('ui'); renderHideout(); return; }
  const c = t.closest('[data-cons]');
  if (c) { moveCons(c.dataset.cons, +c.dataset.dir); renderHideout(); writeSave(); return; }
  const sc = t.closest('[data-sellc]');
  if (sc) { sellCons(sc.dataset.sellc); renderHideout(); return; }
  const sh = t.closest('[data-shop]');
  if (sh) { shopSel = +sh.dataset.shop; sel = null; play('ui'); renderHideout(); return; }
  const z = t.closest('[data-zone]');
  if (z && !z.classList.contains('lock')) { zoneSel = +z.dataset.zone; play('ui'); renderHideout(); return; }
  if (t.id === 'deployGo') { writeSave(); hooks.deploy?.(zoneSel); return; }
  if (t.id === 'freeKit') { freeKit(); renderHideout(); return; }
  const cc = t.closest('[data-cls]');
  if (cc) { clsSel = cc.dataset.cls; play('ui'); renderHideout(); return; }
  if (t.id === 'setCls') { setClass(clsSel); play('skill'); updateMe(); renderHideout(); return; }
  if (t.id === 'mpHost') { saveName(); hostRoom(); renderHideout(); return; }
  if (t.id === 'mpJoin') { saveName(); joinRoom($('#mpCode').value); renderHideout(); return; }
  if (t.id === 'mpLeave') { leaveRoom(); renderHideout(); return; }
});
function saveName() { const n = $('#mpName'); if (n) { G.save.name = n.value.trim().slice(0, 12); writeSave(); } }
$('#hideout').addEventListener('change', e => {
  if (e.target.id === 'mpName') { saveName(); updateMe(); }
  if (e.target.id === 'mpServer') { G.opt.mpServer = e.target.value.trim(); writeSave(); }
});
$('#hideout').addEventListener('keydown', e => { if (e.target.id === 'mpCode' && e.key === 'Enter') $('#mpJoin').click(); e.stopPropagation(); });
// 네트워크 상태가 바뀌면 (입력 중이면 상태 줄만)
export function netChanged() {
  if ($('#hideout').classList.contains('hide')) return;
  if (document.activeElement?.tagName === 'INPUT' && tab === 'team') { const st = $('#mpStatus'); if (st) st.textContent = net.status || ''; return; }
  if (tab === 'team' || tab === 'deploy') renderHideout();
}

// ───────── 수색 창 / 가방 ─────────
let lootSel = null;
export function openLoot(pr) {
  lootSel = null;
  $('#lootPanel').classList.toggle('hide', !pr);
  $('#lootTitle').textContent = pr ? (CONTAINERS[pr.kind]?.name || '상자') : '';
  renderLoot();
}
export function renderLoot() {
  const pr = G.looting;
  if (pr) {
    $('#lootGrid').innerHTML = pr.loot.map((o, i) => i < pr.shown ? tile(o, 'loot', i) : '<div class="slot unk"></div>').join('') || '<p style="color:#5a5044;grid-column:1/-1">아무것도 없다</p>';
  }
  sel = lootSel;
  $('#lootKit').innerHTML = kitHTML('raid');
  $('#lootCap').textContent = `가방 ${used()}/${capacity()}칸`;
  const D = $('#lootDetail');
  if (!lootSel || !lootSel.o) { bindDetail(D, null, [], pr ? '물건이 하나씩 드러난다. 수색 중에도 놈들은 다가온다.' : '가방을 정리한다. 버린 물건은 바닥에 쌓인다.'); return; }
  const o = lootSel.o, it = ITEMS[o.id], acts = [];
  const re = () => { lootSel = null; renderLoot(); };
  if (lootSel.src === 'loot') acts.push(['가져가기', () => { lootTake(o); re(); }, 'go']);
  else if (lootSel.src === 'bag') {
    if (slotFor(o)) acts.push(['장착', () => { equip(o); re(); }]);
    if (it.cat === 'note') acts.push(['읽기', () => readNote(o)]);
    acts.push([pr ? '넣기' : '버리기', () => { dropFromBag(o); re(); }, 'danger']);
  } else if (lootSel.src === 'slot') {
    acts.push(['해제', () => { unequip(lootSel.key); re(); }]);
    acts.push([pr ? '넣기' : '버리기', () => { const k = lootSel.key; if (unequip(k)) { const b = kit().bag; dropFromBag(b[b.length - 1]); } re(); }, 'danger']);
  }
  bindDetail(D, o, acts);
}
$('#loot').addEventListener('click', e => {
  const t = e.target;
  const sl = t.closest('.slot[data-src]');
  if (sl) { const o = findObj(sl.dataset.src, sl.dataset.k); lootSel = o ? { src: sl.dataset.src, key: sl.dataset.k, o } : null; play('ui'); renderLoot(); return; }
  const u = t.closest('[data-use]');
  if (u) { const c = u.dataset.use; if (c === 'battery') useBattery(); else useMed(c); renderLoot(); return; }
  if (t.id === 'takeAll') { lootTakeAll(); lootSel = null; renderLoot(); return; }
  if (t.id === 'lootClose') hooks.closeLoot?.();
});

// ───────── 결과 화면 ─────────
const WHY = { bleed: '쓰러진 채 피를 너무 많이 흘렸다.', melee: '놈들의 손톱이 당신을 찢었다.', charge: '거대한 몸뚱이에 짓밟혔다.', slam: '내려찍는 일격에 뼈가 부서졌다.', acid: '산성 토사물이 살을 녹였다.', fire: '불길에 휩싸였다.', dark: '어둠 덩어리가 당신을 삼켰다.', bone: '날아온 뼛조각에 꿰뚫렸다.', ice: '얼음 덩어리에 머리가 깨졌다.', leap: '하늘에서 떨어진 거구에 깔렸다.', lava: '용암에 발을 들였다.', spike: '바닥의 가시에 꿰뚫렸다.', blast: '폭발에 휘말렸다.', time: '시간이 다 됐다. 출구는 영영 닫혔다.', quit: '작전을 포기했다.' };
export function showResult(r) {
  const t = Math.floor(r.time);
  $('#resTitle').textContent = r.ok ? '탈출 성공' : r.kind === 'time' ? '실종 (MIA)' : '작전 실패 (KIA)';
  $('#resTitle').className = 'ph ' + (r.ok ? 'ok' : 'bad');
  $('#resWhy').textContent = r.ok ? `${r.exit}(으)로 빠져나왔다. 가져온 물건은 은신처에서 정리할 수 있다.` : (WHY[r.kind] || '어둠 속에서 무언가가 당신을 끌고 갔다.') + ' 들고 간 장비를 모두 잃었다.';
  $('#resStats').innerHTML = [['작전 시간', `${Math.floor(t / 60)}분 ${t % 60}초`], ['처치', r.kills], [r.ok ? '새로 얻은 물건' : '잃은 물건', `${r.items.length}개`], [r.ok ? '획득 가치' : '잃은 가치', won(r.value)]].map(([a, b]) => `<div>${a} <b>${b}</b></div>`).join('');
  $('#resItems').innerHTML = r.items.map(o => tile(o, 'res', 0)).join('');
}
