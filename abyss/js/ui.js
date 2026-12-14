// 화면 UI(DOM): HUD, 타이틀, 직업 선택, 레벨업, 인벤토리, 상점, 고서, 도감, 영혼 제단, 결과
import { G, newRun, takePerk, equipItem, unequip, scrapItem, itemValue, buy, buyPotion, reroll, shopPrice, potionPrice, rerollPrice, endRun, BAG_MAX } from './game.js';
import { CLASSES, ITEM, RARITY, STAT_LABEL, FX_LABEL, ABIL_LABEL, MONSTERS, BOSSES, LORE, LORE_BY, ACHIEVEMENTS, META, BIOMES, MON } from './content.js';
import { meta, saveMeta, codexStats, achProgress, resetMeta } from './save.js';
import { sfx, audio, initAudio, stopMusic, playMusic } from './core.js';

const $ = s => document.querySelector(s);
const modal = () => $('#modal');
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let onClose = null;

export function open(html, cls = '', close = null) {
  const m = modal();
  m.className = 'show ' + cls;
  m.innerHTML = `<div class="panel">${html}</div>`;
  onClose = close;
  document.body.classList.add('modal-open');
}
export function close() {
  modal().className = '';
  modal().innerHTML = '';
  document.body.classList.remove('modal-open');
  const f = onClose; onClose = null;
  if (f) f();
}
export const isOpen = () => modal().classList.contains('show');
export const closeable = () => !!onClose;

// 버튼 위임
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  initAudio();
  sfx('click');
  const a = b.dataset.act, v = b.dataset.v;
  ACTIONS[a]?.(v, b);
});

// ───────────────────────── 아이템/특성 표시 ─────────────────────────
function statLines(stats = {}) {
  return Object.entries(stats).map(([k, v]) => {
    const [n, f] = STAT_LABEL[k] || [k, x => x];
    const neg = (k === 'dashCdPct' || k === 'skillCdPct') ? v < 0 : v < 0;
    return `<div class="st ${neg ? 'neg' : ''}">${n} ${f(v)}</div>`;
  }).join('');
}
const fxLines = fx => (fx || []).map(f => `<div class="fx">✦ ${FX_LABEL[f.id]?.(f) || f.id}</div>`).join('');
const SLOT_KO = { weapon: '무기', armor: '방어구', charm: '장신구' };
export function itemHtml(id, extra = '') {
  const it = ITEM.get(id);
  if (!it) return '';
  const R = RARITY[it.rarity];
  return `<div class="item" style="--rc:${R.color}">
    <div class="iname">${esc(it.name)}</div>
    <div class="imeta">${R.name} ${SLOT_KO[it.slot]} · Lv.${it.lvl}</div>
    ${statLines(it.stats)}${fxLines(it.fx)}
    <div class="idesc">${esc(it.desc)}</div>${extra}</div>`;
}
const icon = it => (it.slot === 'weapon' ? '⚔️' : it.slot === 'armor' ? '🛡️' : '💍');

// ───────────────────────── HUD ─────────────────────────
let hudCache = {};
function setText(sel, v) { if (hudCache[sel] !== v) { hudCache[sel] = v; $(sel).textContent = v; } }
function setW(sel, v) { const k = sel + 'w'; v = Math.round(v * 1000) / 10; if (hudCache[k] !== v) { hudCache[k] = v; $(sel).style.width = v + '%'; } }
export function updateHUD() {
  const p = G.p;
  if (!p) return;
  const s = p.st;
  setW('#hpFill', Math.max(0, p.hp) / s.maxHp);
  setW('#shieldFill', Math.min(1, p.shield / s.maxHp));
  setText('#hpText', `${Math.ceil(Math.max(0, p.hp))} / ${s.maxHp}`);
  setW('#xpFill', p.xp / p.xpNext);
  setText('#lvl', `Lv.${p.level}`);
  setText('#gold', `${p.gold}`);
  setText('#pots', `${p.potions}/${p.maxPotions}`);
  setText('#floorLbl', `${G.floor}층 · ${BIOMES[G.info.biome].name}`);
  setText('#kills', `${G.run.kills}`);
  const cd = (sel, t, max) => { const v = Math.max(0, t) / max; setW(sel, v); };
  cd('#cdSkill', p.skillT, s.skillCd);
  cd('#cdDash', p.dashT, s.dashCd);
  const b = G.boss;
  const bb = $('#bossbar');
  if (b && !b.dead) {
    bb.style.display = 'block';
    setText('#bossName', b.name + (b.enraged ? ' · 격노' : ''));
    setW('#bossFill', Math.max(0, b.hp) / b.maxHp);
  } else if (bb.style.display !== 'none') bb.style.display = 'none';
}
export function resetHUD() { hudCache = {}; }

export function toast(msg, color = '#fff') {
  const el = document.createElement('div');
  el.className = 'toast';
  el.style.color = color;
  el.textContent = msg;
  const box = $('#toasts');
  box.appendChild(el);
  while (box.children.length > 5) box.firstChild.remove();
  setTimeout(() => el.classList.add('out'), 2600);
  setTimeout(() => el.remove(), 3200);
}
export function floorBanner(title, sub) {
  const b = $('#banner');
  b.innerHTML = `<div class="bt">${esc(title)}</div><div class="bs">${esc(sub)}</div>`;
  b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
}
export function hurtFlash() {
  const h = $('#hurt');
  h.classList.remove('on'); void h.offsetWidth; h.classList.add('on');
}

// ───────────────────────── 타이틀 ─────────────────────────
export function showTitle() {
  G.state = 'title';
  document.body.classList.add('title');
  const cs = codexStats();
  open(`
    <div class="logo"><span class="lamp">🏮</span><h1>심연의 등불</h1><div class="sub">ABYSS LANTERN</div></div>
    <div class="menu">
      <button class="big" data-act="classes">모험 시작</button>
      <button data-act="altar">영혼 제단 <small>💠 ${meta.shards}</small></button>
      <button data-act="codex" data-v="mon">도감 <small>${cs.mon}/${cs.monTotal}</small></button>
      <button data-act="codex" data-v="ach">업적 <small>${cs.ach}/${cs.achTotal}</small></button>
      <button data-act="help">조작법</button>
      <button data-act="settings">설정</button>
    </div>
    <div class="foot">최고 기록 ${meta.best}층 · 모험 ${meta.runs}회 · 처치 ${meta.kills}</div>`, 'title-panel');
}
function showClasses() {
  const cards = Object.entries(CLASSES).map(([k, c]) => `
    <button class="card cls" data-act="start" data-v="${k}" style="--cc:${c.color}">
      <div class="cicon">${c.icon}</div><div class="cname">${c.name}</div>
      <div class="cdesc">${c.desc}</div>
      <div class="cstat">체력 ${c.hp} · 공격 ${c.dmg} · 속도 ${c.speed}${meta.wins[k] ? ` · 🏆${meta.wins[k]}` : ''}</div>
    </button>`).join('');
  open(`<h2>직업 선택</h2><div class="cards four">${cards}</div><button data-act="title">뒤로</button>`);
}
function showHelp() {
  open(`<h2>조작법</h2>
  <div class="help">
    <p><b>이동</b> WASD / 방향키 · <b>조준</b> 마우스</p>
    <p><b>공격</b> 왼쪽 클릭 (누르고 있기) · <b>스킬</b> 오른쪽 클릭 / E</p>
    <p><b>대시</b> Space / Shift (무적, 구덩이를 건널 수 있음)</p>
    <p><b>물약</b> Q · <b>인벤토리</b> Tab / I · <b>지도</b> M · <b>일시정지</b> Esc</p>
    <p><b>모바일</b> 왼쪽 드래그로 이동, 오른쪽 버튼으로 공격·스킬·대시·물약. 적을 자동 조준합니다.</p>
    <hr>
    <p>🏮 등불이 비추는 곳만 보입니다. 화로와 용암도 빛을 냅니다.</p>
    <p>💀 4층마다 수호자(보스)가 기다립니다. 20층의 「심연의 눈」을 쓰러뜨리면 승리, 이후 무한 심연이 열립니다.</p>
    <p>🎁 상자·정예 적·보스가 장비를 떨어뜨립니다. 빨간 통은 폭발합니다.</p>
    <p>📜 고서를 읽으면 이야기가 이어집니다. 도감과 업적을 채우고 영혼석으로 영구 강화를 사세요.</p>
  </div><button data-act="title">뒤로</button>`);
}
function showSettings() {
  open(`<h2>설정</h2>
    <div class="menu">
      <button data-act="toggleSound">효과음: ${audio.on ? '켬' : '끔'}</button>
      <button data-act="toggleMusic">음악: ${audio.music ? '켬' : '끔'}</button>
      <button data-act="reset" class="danger">기록 초기화</button>
    </div><button data-act="title">뒤로</button>`);
}

// ───────────────────────── 영혼 제단 ─────────────────────────
function showAltar() {
  const rows = META.map(m => {
    const lv = meta.up[m.id] || 0, max = lv >= m.max, cost = m.cost[lv];
    return `<div class="row"><div><b>${m.name}</b> <span class="dim">${lv}/${m.max}</span><div class="dim">${m.desc}</div></div>
      <button ${max || meta.shards < cost ? 'disabled' : ''} data-act="upgrade" data-v="${m.id}">${max ? '완료' : `💠 ${cost}`}</button></div>`;
  }).join('');
  open(`<h2>영혼 제단</h2><div class="dim">보유 영혼석 💠 <b>${meta.shards}</b> — 모험이 끝날 때마다, 업적을 달성할 때마다 얻습니다.</div>
    <div class="list">${rows}</div><button data-act="title">뒤로</button>`);
}

// ───────────────────────── 도감 ─────────────────────────
const PER = 24;
const AI_KO = { melee: '근접', swarm: '떼', tank: '거구', charger: '돌진', ranged: '원거리', caster: '주술', summoner: '소환', bomber: '자폭', turret: '포탑', blinker: '순간이동' };
const TIER_KO = ['', '일반', '정예', '고대', '군주'];
function showCodex(tab = 'mon', page = 0, sel = null) {
  const tabs = [['mon', '몬스터'], ['boss', '보스'], ['item', '아이템'], ['lore', '고서'], ['ach', '업적']];
  let list, cell, detail = '';
  switch (tab) {
    case 'mon': list = MONSTERS; cell = m => meta.mon[m.id] ? `<span style="color:${m.color}">●</span> ${esc(m.name)}` : '???'; break;
    case 'boss': list = BOSSES; cell = b => meta.boss[b.id] ? `💀 ${esc(b.name)}` : '???'; break;
    case 'item': list = [...ITEM.values()]; cell = i => meta.items[i.id] ? `<span style="color:${RARITY[i.rarity].color}">${icon(i)} ${esc(i.name)}</span>` : '???'; break;
    case 'lore': list = LORE; cell = l => meta.lore[l.id] ? `📜 ${esc(l.title)}` : '???'; break;
    case 'ach': list = ACHIEVEMENTS; cell = a => `${meta.ach[a.id] ? '🏆' : '·'} ${esc(a.name)}`; break;
  }
  const found = list.filter(x => tab === 'ach' ? meta.ach[x.id] : tab === 'mon' ? meta.mon[x.id] : tab === 'boss' ? meta.boss[x.id] : tab === 'item' ? meta.items[x.id] : meta.lore[x.id]).length;
  const pages = Math.ceil(list.length / PER);
  page = Math.max(0, Math.min(pages - 1, page));
  const slice = list.slice(page * PER, page * PER + PER);
  if (sel) {
    const x = list.find(y => y.id === sel);
    if (tab === 'mon' && meta.mon[sel]) detail = `<div class="detail"><b style="color:${x.color}">${esc(x.name)}</b><div class="dim">${BIOMES[x.biome].name} · ${TIER_KO[x.tier]} · ${AI_KO[x.ai]} · 처치 ${meta.mon[sel]}</div>
      <div>체력 ${x.hp} · 공격 ${x.dmg} · 속도 ${x.spd}</div>${x.abil ? `<div class="fx">${x.abil.map(a => ABIL_LABEL[a]).join(' · ')}</div>` : ''}<p class="idesc">${esc(x.lore)}</p></div>`;
    if (tab === 'boss' && meta.boss[sel]) detail = `<div class="detail"><b style="color:${x.color}">${esc(x.name)}</b><div class="dim">${BIOMES[x.biome].name} · 토벌 ${meta.boss[sel]}회</div><p class="idesc">${esc(x.lore)}</p></div>`;
    if (tab === 'item' && meta.items[sel]) detail = `<div class="detail">${itemHtml(sel)}</div>`;
    if (tab === 'lore' && meta.lore[sel]) detail = `<div class="detail"><b>${esc(x.title)}</b><div class="dim">${esc(x.cat)}</div><p class="lore">${esc(x.text).replace(/ \/ /g, '<br>')}</p></div>`;
    if (tab === 'ach') detail = `<div class="detail"><b>${esc(x.name)}</b><div>${esc(x.desc)}</div><div class="dim">진행 ${Math.min(achProgress(x), x.n)} / ${x.n} · 보상 💠${x.reward}</div></div>`;
  }
  open(`<h2>도감</h2>
    <div class="tabs">${tabs.map(([k, n]) => `<button class="${k === tab ? 'on' : ''}" data-act="codex" data-v="${k}">${n}</button>`).join('')}</div>
    <div class="dim">${found} / ${list.length} 발견 · ${page + 1}/${pages}쪽</div>
    <div class="grid">${slice.map(x => `<button class="cell" data-act="codexSel" data-v="${tab}|${page}|${x.id}">${cell(x)}</button>`).join('')}</div>
    ${detail}
    <div class="pager"><button data-act="codexPage" data-v="${tab}|0">«</button><button data-act="codexPage" data-v="${tab}|${page - 1}">‹</button>
    <button data-act="codexPage" data-v="${tab}|${page + 1}">›</button><button data-act="codexPage" data-v="${tab}|${pages - 1}">»</button></div>
    <button data-act="title">뒤로</button>`, 'wide');
}

// ───────────────────────── 레벨업 ─────────────────────────
let curPerks = [];
export function showLevelUp(perks) {
  curPerks = perks;
  const cards = perks.map((k, i) => `
    <button class="card perk r-${k.rarity}" data-act="perk" data-v="${i}">
      <div class="pname">${esc(k.name)}${k.pact ? ' <span class="tag">계약</span>' : ''}</div>
      <div class="prar">${RARITY[k.rarity].name}</div>${statLines(k.stats)}${fxLines(k.fx)}
      <div class="key">${i + 1}</div></button>`).join('');
  open(`<h2>레벨 ${G.p.level}!</h2><div class="dim">특성을 하나 고르세요</div>
    <div class="cards">${cards || '<div>더 고를 특성이 없습니다</div>'}</div>
    ${perks.length ? '' : '<button data-act="perk" data-v="-1">체력 회복</button>'}`);
}
export function pickPerkKey(i) { if (G.state === 'levelup' && (curPerks[i] || (i === -1 && !curPerks.length))) ACTIONS.perk(String(i)); }

// ───────────────────────── 인벤토리 ─────────────────────────
let invSel = null;
export function openInventory() {
  G.state = 'inv';
  invSel = null;
  renderInv();
}
function renderInv(msg = '') {
  const p = G.p, s = p.st;
  const slots = [['weapon', '무기'], ['armor', '방어구'], ['charm1', '장신구 1'], ['charm2', '장신구 2']].map(([k, n]) => {
    const it = p.equip[k] && ITEM.get(p.equip[k]);
    return `<button class="slot ${invSel === 'e:' + k ? 'sel' : ''}" data-act="invSel" data-v="e:${k}" style="--rc:${it ? RARITY[it.rarity].color : '#444'}">
      <span class="sn">${n}</span><span class="si">${it ? esc(it.name) : '— 비어 있음 —'}</span></button>`;
  }).join('');
  const bag = [];
  for (let i = 0; i < BAG_MAX; i++) {
    const id = p.bag[i], it = id && ITEM.get(id);
    bag.push(`<button class="bagc ${invSel === 'b:' + i ? 'sel' : ''}" ${it ? `data-act="invSel" data-v="b:${i}"` : 'disabled'} style="--rc:${it ? RARITY[it.rarity].color : '#333'}" title="${it ? esc(it.name) : ''}">${it ? icon(it) : ''}</button>`);
  }
  let det = '<div class="dim">아이템을 선택하세요</div>';
  if (invSel) {
    const [t, v] = invSel.split(':');
    if (t === 'b') {
      const id = p.bag[+v], it = ITEM.get(id);
      if (it) {
        const cur = it.slot === 'charm' ? [p.equip.charm1, p.equip.charm2] : [p.equip[it.slot]];
        const cmp = cur.filter(Boolean).map(c => `<div class="cmp">장착 중: <span style="color:${RARITY[ITEM.get(c).rarity].color}">${esc(ITEM.get(c).name)}</span>${statLines(ITEM.get(c).stats)}${fxLines(ITEM.get(c).fx)}</div>`).join('');
        const eq = it.slot === 'charm'
          ? `<button data-act="equip" data-v="${v}|charm1">장착 (1)</button><button data-act="equip" data-v="${v}|charm2">장착 (2)</button>`
          : `<button data-act="equip" data-v="${v}|">장착</button>`;
        det = itemHtml(id) + `<div class="btns">${eq}<button data-act="scrap" data-v="${v}" class="danger">분해 (+${Math.round(itemValue(id) * 0.3)}G)</button></div>` + cmp;
      }
    } else {
      const id = p.equip[v];
      if (id) det = itemHtml(id) + `<div class="btns"><button data-act="unequip" data-v="${v}">해제</button></div>`;
    }
  }
  const st = [
    ['체력', `${Math.ceil(p.hp)}/${s.maxHp}`], ['공격력', s.dmg.toFixed(1)], ['공격 속도', s.atkSpd.toFixed(2) + '/초'], ['치명타', `${Math.round(s.crit * 100)}% ×${s.critDmg.toFixed(2)}`],
    ['방어력', Math.round(s.armor)], ['이동 속도', Math.round(s.speed)], ['투사체', `+${s.proj}`], ['관통', `+${s.pierce}`], ['범위', `${Math.round(s.area * 100)}%`],
    ['흡수', `${(s.lifesteal * 100).toFixed(1)}%`], ['재생', `${s.regen.toFixed(1)}/초`], ['등불', s.light.toFixed(1)], ['스킬 쿨', `${s.skillCd.toFixed(1)}초`], ['대시 쿨', `${s.dashCd.toFixed(2)}초`],
    ['골드', `${Math.round(s.gold * 100)}%`], ['경험치', `${Math.round(s.xp * 100)}%`],
  ].map(([a, b]) => `<div><span class="dim">${a}</span> ${b}</div>`).join('');
  const fx = Object.entries(p.fx).map(([k, f]) => `<div class="fx">✦ ${FX_LABEL[k]?.(f)}</div>`).join('');
  const perks = p.perks.filter(k => k !== 'blessing').length;
  open(`<h2>인벤토리 <small class="dim">💰 ${p.gold} · 특성 ${perks}개</small></h2>
    <div class="inv">
      <div class="col"><div class="slots">${slots}</div><div class="bag">${bag.join('')}</div><div class="stats">${st}</div>${fx}</div>
      <div class="col det">${msg ? `<div class="msg">${msg}</div>` : ''}${det}</div>
    </div><button data-act="close">닫기 (Tab)</button>`, 'wide', () => { if (G.state === 'inv') G.state = 'play'; });
}

// ───────────────────────── 상점 ─────────────────────────
let curShop = null;
export function openShop(shop) {
  curShop = shop;
  renderShop();
}
function renderShop(msg = '') {
  const p = G.p, s = curShop;
  const items = s.stock.map((x, i) => {
    const price = shopPrice(x.id);
    return `<div class="shopi ${x.sold ? 'sold' : ''}">${itemHtml(x.id)}
      <button ${x.sold || p.gold < price ? 'disabled' : ''} data-act="buy" data-v="${i}">${x.sold ? '판매됨' : `💰 ${price}`}</button></div>`;
  }).join('');
  open(`<h2>떠돌이 상인 <small class="dim">💰 ${p.gold}</small></h2>
    <div class="dim">"어둠 속에서도 장사는 계속되지. 천천히 골라."</div>
    ${msg ? `<div class="msg">${msg}</div>` : ''}
    <div class="shop">${items}</div>
    <div class="btns">
      <button data-act="buyPot" ${p.gold < potionPrice() ? 'disabled' : ''}>물약 (${p.potions}/${p.maxPotions}) 💰 ${potionPrice()}</button>
      <button data-act="reroll" ${p.gold < rerollPrice(s) ? 'disabled' : ''}>새로고침 💰 ${rerollPrice(s)}</button>
      <button data-act="openInvShop">인벤토리</button>
      <button data-act="close">떠나기</button>
    </div>`, 'wide', () => { G.state = 'play'; });
}

// ───────────────────────── 고서 ─────────────────────────
export function openLore(id, isNew) {
  const l = LORE_BY.get(id);
  open(`<div class="book"><div class="dim">${esc(l.cat)}${isNew ? ' · ✨ 새로운 기록' : ''}</div><h2>${esc(l.title)}</h2>
    <p class="lore">${esc(l.text).replace(/ \/ /g, '<br>')}</p></div><button data-act="close">덮기</button>`, '', () => { G.state = 'play'; });
}

// ───────────────────────── 일시정지 / 결과 ─────────────────────────
export function showPause() {
  G.state = 'pause';
  const r = G.run, p = G.p;
  open(`<h2>일시정지</h2><div class="dim">${G.floor}층 · Lv.${p.level} · 처치 ${r.kills} · ${CLASSES[p.cls].name}</div>
    <div class="menu">
      <button class="big" data-act="close">계속하기</button>
      <button data-act="openInv">인벤토리</button>
      <button data-act="help2">조작법</button>
      <button data-act="toggleSound2">효과음: ${audio.on ? '켬' : '끔'}</button>
      <button data-act="toggleMusic2">음악: ${audio.music ? '켬' : '끔'}</button>
      <button data-act="giveUp" class="danger">모험 포기</button>
    </div>`, '', () => { if (G.state === 'pause') G.state = 'play'; });
}
export function showEnd(s) {
  stopMusic();
  const mm = Math.floor(s.time / 60), ss = Math.floor(s.time % 60);
  setTimeout(() => open(`<h2>${s.won ? '🏆 심연을 정복했다' : '💀 등불이 꺼졌다'}</h2>
    <div class="summary">
      <div>직업</div><div>${CLASSES[s.cls].name}</div><div>도달 층</div><div>${s.floor}층</div><div>레벨</div><div>${s.level}</div>
      <div>처치</div><div>${s.kills}</div><div>보스</div><div>${s.bosses}</div><div>획득 골드</div><div>${s.gold}</div>
      <div>시간</div><div>${mm}분 ${ss}초</div><div>새 업적</div><div>${s.ach}</div>
    </div>
    <div class="shards">💠 영혼석 +${s.shards} <span class="dim">(보유 ${meta.shards})</span></div>
    <div class="menu"><button class="big" data-act="classes">다시 도전</button><button data-act="altar">영혼 제단</button><button data-act="title">타이틀로</button></div>`), s.won ? 200 : 1200);
}
export function showVictory() {
  open(`<h2>🏆 심연의 눈이 감겼다</h2><p class="lore">${esc(LORE_BY.get('l0020')?.text || '')}</p>
    <div class="dim">여기서 귀환하면 승리가 기록됩니다. 무한 심연으로 내려가면 끝없이 강해지는 적과 싸웁니다 (언제든 쓰러지면 기록은 남습니다).</div>
    <div class="menu"><button class="big" data-act="endless">무한 심연으로</button><button data-act="retire">귀환 (승리)</button></div>`);
}

// ───────────────────────── 버튼 동작 ─────────────────────────
const ACTIONS = {
  title: () => showTitle(),
  classes: () => showClasses(),
  help: () => showHelp(),
  settings: () => showSettings(),
  altar: () => showAltar(),
  codex: v => showCodex(v, 0),
  codexPage: v => { const [t, p] = v.split('|'); showCodex(t, +p); },
  codexSel: v => { const [t, p, id] = v.split('|'); showCodex(t, +p, id); },
  start: v => {
    close();
    document.body.classList.remove('title');
    resetHUD();
    newRun(v);
  },
  upgrade: v => {
    const m = META.find(x => x.id === v), lv = meta.up[v] || 0, cost = m.cost[lv];
    if (lv < m.max && meta.shards >= cost) { meta.shards -= cost; meta.up[v] = lv + 1; saveMeta(true); sfx('buy'); }
    showAltar();
  },
  toggleSound: () => { audio.on = !audio.on; meta.settings.sound = audio.on; saveMeta(); showSettings(); },
  toggleMusic: () => { audio.music = !audio.music; meta.settings.music = audio.music; saveMeta(); if (!audio.music) stopMusic(); showSettings(); },
  toggleSound2: () => { audio.on = !audio.on; meta.settings.sound = audio.on; saveMeta(); onClose = null; showPause(); },
  toggleMusic2: () => { audio.music = !audio.music; meta.settings.music = audio.music; saveMeta(); if (!audio.music) stopMusic(); else playMusic(BIOMES[G.info.biome].music); onClose = null; showPause(); },
  reset: () => { if (confirm('모든 기록과 영혼석이 사라집니다. 초기화할까요?')) { resetMeta(); showTitle(); } },
  perk: v => {
    const i = +v, k = curPerks[i];
    close();
    takePerk(k ? k.id : null);
    G.state = 'play';
  },
  close: () => close(),
  openInv: () => { onClose = null; openInventory(); },
  openInvShop: () => { invSel = null; renderInvFromShop(); },
  help2: () => { onClose = null; open(`<h2>조작법</h2><div class="help"><p>WASD 이동 · 마우스 조준 · 좌클릭 공격 · 우클릭/E 스킬 · Space 대시 · Q 물약 · Tab 인벤토리 · M 지도</p></div><button data-act="pause">뒤로</button>`); },
  pause: () => showPause(),
  giveUp: () => { if (confirm('모험을 포기할까요? (영혼석은 지급됩니다)')) { onClose = null; close(); G.state = 'dead'; endRun(false); } },
  invSel: v => { invSel = v; G.state === 'shop' ? renderInvFromShop() : renderInv(); },
  equip: v => { const [i, slot] = v.split('|'); equipItem(+i, slot || undefined); invSel = null; sfx('item'); G.state === 'shop' ? renderInvFromShop() : renderInv(); },
  unequip: v => { const ok = unequip(v); invSel = null; const m = ok ? '' : '가방이 가득 찼습니다'; G.state === 'shop' ? renderInvFromShop(m) : renderInv(m); },
  scrap: v => { const g = scrapItem(+v); invSel = null; const m = `분해하여 ${g}G를 얻었다`; G.state === 'shop' ? renderInvFromShop(m) : renderInv(m); },
  buy: v => {
    const r = buy(curShop, +v);
    if (r === 'ok') sfx('buy'); else sfx('deny');
    renderShop(r === 'bag' ? '가방이 가득 찼습니다' : r === 'gold' ? '골드가 부족합니다' : '');
  },
  buyPot: () => { const r = buyPotion(); sfx(r === 'ok' ? 'buy' : 'deny'); renderShop(r === 'full' ? '물약이 가득 찼습니다' : ''); },
  reroll: () => { const r = reroll(curShop); sfx(r === 'ok' ? 'buy' : 'deny'); renderShop(); },
  backShop: () => renderShop(),
  endless: () => { close(); G.state = 'play'; toast('무한 심연이 열렸다. 계단으로 내려가라.', '#c9a0ff'); },
  retire: () => { close(); G.state = 'dead'; endRun(true); },
};
// 상점 안에서 여는 인벤토리 (닫으면 상점으로 돌아감)
function renderInvFromShop(msg = '') {
  renderInv(msg);
  onClose = null;
  const btn = modal().querySelector('[data-act="close"]');
  if (btn) { btn.dataset.act = 'backShop'; btn.textContent = '상점으로'; }
}
export { invSel };
