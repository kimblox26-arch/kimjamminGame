import { loadWorld } from './world.js';
import { MapView } from './map.js';
import { Game, fmtMen, fmtMoney, josa } from './sim.js';

const $ = s => document.querySelector(s);
const ic = id => `<svg><use href="#i-${id}"/></svg>`;
let W, view, G = null, cur = 'loading', cSel = -1, panelT = 0, hudT = 0;

// ---------- small helpers ----------
const flag = (c, cls = 'flag') => {
  const rows = Math.ceil(W.countries.length / 16), col = c % 16, row = Math.floor(c / 16);
  return `<span class="${cls}" style="background-size:1600% ${rows * 100}%;background-position:${col / 15 * 100}% ${row / (rows - 1) * 100}%"></span>`;
};
const name = c => W.countries[c].name;
function show(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.toggle('on', s.id === 's-' + id));
  cur = id;
}
function curtain(fn, card) {
  const c = $('#curtain');
  c.innerHTML = card ? `<div class="card">${card}</div>` : '';
  c.classList.add('on');
  setTimeout(() => { fn(); setTimeout(() => c.classList.remove('on'), card ? 1100 : 150); }, 480);
}
function modal(html, cls = '') {
  const m = $('#modal');
  m.className = 'modal ' + cls; m.innerHTML = html;
  requestAnimationFrame(() => { m.classList.add('open'); $('#backdrop').classList.add('on'); });
  return m;
}
function closeModal() { $('#modal').classList.remove('open'); $('#backdrop').classList.remove('on'); }
function toast(html, kind = '', ms = 3200) {
  const t = document.createElement('div');
  t.className = 'toast ' + kind; t.innerHTML = html; $('#toasts').append(t);
  setTimeout(() => { t.classList.add('gone'); setTimeout(() => t.remove(), 450); }, ms);
  return t;
}
function fitCountry(c, owner) {
  let b = [1e9, 1e9, -1e9, -1e9];
  for (const p of W.provs) if (owner[p.id] === c && p.area > 0.05) { b[0] = Math.min(b[0], p.bbox[0]); b[1] = Math.min(b[1], p.bbox[1]); b[2] = Math.max(b[2], p.bbox[2]); b[3] = Math.max(b[3], p.bbox[3]); }
  const cap = W.provs[G ? G.C[c].cap : W.countries[c].cap];
  if (b[2] - b[0] > 120) b = [cap.x - 25, cap.y - 15, cap.x + 25, cap.y + 15];
  const z = Math.min(innerWidth / ((b[2] - b[0]) * 2.2), innerHeight / ((b[3] - b[1]) * 2.2), 60);
  return [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2, Math.max(z, 4)];
}

// ---------- boot ----------
(async () => {
  W = await loadWorld(p => { $('#loadbar').style.width = p * 100 + '%'; });
  view = new MapView($('#map'), W);
  view.z = view.tz = view.zmin() * 1.25; view.cy = view.tcy = -30;
  let last = performance.now();
  const loop = t => {
    const dt = Math.min(0.05, (t - last) / 1000); last = t;
    if (G) G.update(dt);
    view.draw(dt);
    if (G && cur === 'game') hud(dt);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  setTimeout(() => toMenu(), 300);
})();

// ---------- menu ----------
function toMenu() {
  closeModal(); G = null; view.G = null; view.mode = 'menu'; view.sel = -1;
  ['#cPanel', '#milPanel', '#dipPanel', '#pickPanel'].forEach(s => $(s).classList.remove('open'));
  view.flyTo(view.cx, -30, view.zmin() * 1.25, 1.2);
  show('menu');
}
$('#btnStart').onclick = () => {
  view.mode = 'select'; cSel = -1;
  view.flyTo(15, -35, view.zmin() * 1.9, 1.4);
  show('select');
};
$('#btnBack').onclick = toMenu;
$('#btnHelp').onclick = () => {
  const m = modal(`<h2>${ic('help')}게임 방법</h2><ul class="help">
    <li>나라를 하나 골라 세계 무대에서 살아남고 영토를 넓히세요. 시간은 1초에 5일씩 흐릅니다.</li>
    <li><b>군사력</b> 메뉴에서 병력 징집, 장비 개량, 공장 건설로 나라를 키웁니다.</li>
    <li>지도에서 나라를 누르면 <b>선전포고 · 동맹 · 평화 · 지원</b>을 할 수 있습니다.</li>
    <li>군대는 국기로 표시되며 전선으로 자동 이동해 싸웁니다. 노란 테두리 국기는 다른 나라에서 온 지원군입니다.</li>
    <li>전쟁 중에는 붉은 전선을 따라 국경선이 실시간으로 바뀝니다.</li>
    <li>지도를 확대할수록 지형, 도시, 병사와 전투 효과가 더 자세히 보입니다.</li>
    <li>세계 영토의 절반을 차지하면 승리, 나라가 멸망하면 패배합니다.</li></ul>
    <div class="btns"><button class="btn gold" id="mOk">확인</button></div>`);
  m.querySelector('#mOk').onclick = closeModal;
};
$('#backdrop').onclick = () => { if (!$('#modal').classList.contains('lock')) closeModal(); };

// ---------- country select ----------
function pickPanel(c) {
  const C = W.countries[c], p = $('#pickPanel');
  p.innerHTML = `<div class="phead">${flag(c)}<div><h2>${C.name}</h2><span class="badge">시작 국가 후보</span></div></div>
    <h3>국력</h3>
    <div class="stats">
      <div class="stat">${ic('soldier')}<div><small>병력</small><b>${fmtMen(C.troops)}</b></div></div>
      <div class="stat">${ic('gear')}<div><small>장비 수준</small><b>Lv ${C.tech.toFixed(1)}</b></div></div>
      <div class="stat">${ic('income')}<div><small>경제 규모</small><b>${fmtMoney(C.gdp)}</b></div></div>
      <div class="stat">${ic('map')}<div><small>영토</small><b>${W.provs.filter(q => q.c === c).length}개 지역</b></div></div>
    </div>
    <h3>난이도</h3><p class="muted">${C.gdp > 2000 ? '강대국 — 쉬움' : C.gdp > 300 ? '중견국 — 보통' : '약소국 — 어려움'}</p>
    <div style="height:16px"></div>
    <button class="btn big gold" style="width:100%" id="btnGo">${ic('play')}이 나라로 시작</button>`;
  p.classList.add('open');
  p.querySelector('#btnGo').onclick = () => startGame(c);
}
function startGame(c) {
  curtain(() => {
    G = new Game(W, c); view.G = G; view.mode = 'game'; view.sel = -1;
    G.onNews = onNews; G.onOffer = onOffer; G.onEnd = onEnd;
    $('#news').innerHTML = ''; $('#toasts').innerHTML = '';
    $('#meFlag').outerHTML = flag(c).replace('class="flag"', 'class="flag" id="meFlag"');
    $('#meName').textContent = name(c);
    buildOdo();
    $('#pickPanel').classList.remove('open');
    const [x, y, z] = fitCountry(c, G.owner);
    view.cx = view.tcx = x; view.cy = view.tcy = y; view.z = view.tz = z * 0.35;
    view.flyTo(x, y, z, 2.2);
    show('game'); hud(1);
  }, `${flag(c)}<b>${name(c)}</b><span>2026년 1월 1일 · 전쟁의 시대가 시작됩니다</span>`);
}

// ---------- map interaction ----------
function onMapClick(x, y, p) {
  if (cur === 'select') {
    if (!p) { view.sel = -1; $('#pickPanel').classList.remove('open'); return; }
    view.sel = p.c; pickPanel(p.c);
  } else if (cur === 'game') {
    if (!p) { closeCountry(); return; }
    openCountry(G.owner[p.id]);
  }
}
function openCountry(c) { cSel = c; view.sel = c; renderCountry(); $('#cPanel').classList.add('open'); }
function closeCountry() { cSel = -1; view.sel = -1; $('#cPanel').classList.remove('open'); }
const bindMap = () => { view.onClick = onMapClick; view.onHover = () => {}; };
const iv = setInterval(() => { if (view) { bindMap(); clearInterval(iv); } }, 50);

// ---------- date odometer ----------
let odoCells = [];
function buildOdo() {
  const o = $('#odo'); o.innerHTML = ''; odoCells = [];
  const parts = [[4, '년'], [2, '월'], [2, '일']];
  for (const [n, u] of parts) {
    for (let i = 0; i < n; i++) {
      const d = document.createElement('span'); d.className = 'dg';
      d.innerHTML = '<span><b>0</b><b>0</b></span>'; o.append(d);
      const inner = d.firstChild; odoCells.push({ inner, a: inner.children[0], b: inner.children[1], va: '', vb: '' });
    }
    const s = document.createElement('span'); s.className = 'u'; s.textContent = u; o.append(s);
  }
}
const ymd = d => d.getUTCFullYear() + String(d.getUTCMonth() + 1).padStart(2, '0') + String(d.getUTCDate()).padStart(2, '0');
function odo() {
  const d0 = G.date(), d1 = G.date(G.day + 1), s0 = ymd(d0), s1 = ymd(d1);
  const f = G.day - Math.floor(G.day), e = f < 0.12 ? 0 : (u => u * u * (3 - 2 * u))((f - 0.12) / 0.88);
  odoCells.forEach((c, i) => {
    const a = s0[i], b = s1[i];
    if (c.va !== a) { c.a.textContent = a; c.va = a; }
    if (c.vb !== b) { c.b.textContent = b; c.vb = b; }
    c.inner.style.transform = a === b ? 'translateY(0)' : `translateY(${-e * 50}%)`;
  });
  const dim = new Date(Date.UTC(d0.getUTCFullYear(), d0.getUTCMonth() + 1, 0)).getUTCDate();
  $('#mbar').style.width = ((d0.getUTCDate() - 1 + f) / dim * 100).toFixed(2) + '%';
}

// ---------- HUD ----------
function hud(dt) {
  odo();
  hudT += dt; panelT += dt;
  if (hudT < 0.12) return; hudT = 0;
  const C = G.C[G.player];
  $('#stMoney').textContent = fmtMoney(C.money);
  $('#stIncome').textContent = fmtMoney(G.income(G.player) * 365) + '/년';
  $('#stMen').textContent = fmtMen(C.men);
  $('#stTech').textContent = 'Lv ' + C.tech.toFixed(1);
  $('#stLand').textContent = `${C.count}지역 · ${(C.count / W.provs.length * 100).toFixed(1)}%`;
  if (panelT > 0.5) {
    panelT = 0;
    if ($('#milPanel').classList.contains('open')) renderMil();
    if ($('#dipPanel').classList.contains('open')) renderDip();
    if ($('#cPanel').classList.contains('open')) renderCountry();
  }
}
function togglePause(v = !G.paused) {
  G.paused = v;
  $('#date').classList.toggle('paused', v);
  $('#btnPause').innerHTML = ic(v ? 'play' : 'pause');
}
$('#btnPause').onclick = () => togglePause();
addEventListener('keydown', e => {
  if (!G || cur !== 'game') return;
  if (e.code === 'Space') { e.preventDefault(); togglePause(); }
  if (e.code === 'Escape') pauseMenu();
});
function pauseMenu() {
  togglePause(true);
  const m = modal(`<h2>${ic('pause')}일시정지</h2><div class="btns"><button class="btn gold" id="mRes">계속하기</button><button class="btn" id="mMenu">메인 메뉴</button></div>`);
  m.querySelector('#mRes').onclick = () => { closeModal(); togglePause(false); };
  m.querySelector('#mMenu').onclick = () => curtain(toMenu);
}
$('#zIn').onclick = () => view.zoomAt(innerWidth / 2, innerHeight / 2, 1.8);
$('#zOut').onclick = () => view.zoomAt(innerWidth / 2, innerHeight / 2, 1 / 1.8);
$('#zHome').onclick = () => { const [x, y, z] = fitCountry(G.player, G.owner); view.flyTo(x, y, z, 1.2); };
const sheet = id => { for (const s of ['#milPanel', '#dipPanel']) $(s).classList.toggle('open', s === id ? !$(s).classList.contains('open') : false); };
$('#btnMil').onclick = () => { renderMil(); sheet('#milPanel'); };
$('#btnDip').onclick = () => { renderDip(); sheet('#dipPanel'); };

// ---------- military panel ----------
function renderMil() {
  const c = G.player, C = G.C[c], k = G.recruitStep(c);
  const rc = G.recruitCost(c, k), tc = G.techCost(c), fc = G.factoryCost(c);
  const row = (icon, title, sub, cost, id, can) => `<div class="row"><div class="ic">${ic(icon)}</div><div class="t"><b>${title}</b><small>${sub}</small></div>
    <button class="btn ${can ? 'gold' : ''}" id="${id}" ${can ? '' : 'disabled'}><span class="cost ${can ? '' : 'no'}">${fmtMoney(cost)}</span></button></div>`;
  $('#milPanel').innerHTML = `<h2>${ic('soldier')}군사력 키우기</h2><p class="muted" style="margin:6px 0 12px">보유 자금 <b style="color:var(--gold)">${fmtMoney(C.money)}</b> · 연 수입 ${fmtMoney(G.income(c) * 365)}</p>
    ${row('soldier', `병력 징집 +${fmtMen(k)}`, `현재 ${fmtMen(C.men)} · 많을수록 비싸집니다`, rc, 'aRec', C.money >= rc)}
    ${row('gear', `장비 개량 → Lv ${(C.tech + 0.1).toFixed(1)}`, `현재 Lv ${C.tech.toFixed(1)} · 전투력이 오릅니다`, tc, 'aTech', C.money >= tc && C.tech < 3)}
    ${row('factory', `공장 건설 → 산업 ${(C.ind + 0.1).toFixed(1)}배`, `수입이 10%씩 늘어납니다`, fc, 'aFac', C.money >= fc)}`;
  const done = (ok, msg) => { if (ok) toast(`${ic('plus')}${msg}`, 'good', 1800); renderMil(); };
  const b = id => $('#milPanel').querySelector(id);
  if (b('#aRec')) b('#aRec').onclick = () => done(G.recruit(c, k), `병력 ${fmtMen(k)} 징집 완료`);
  if (b('#aTech')) b('#aTech').onclick = () => done(G.upgradeTech(c), `장비 Lv ${G.C[c].tech.toFixed(1)}`);
  if (b('#aFac')) b('#aFac').onclick = () => done(G.buildFactory(c), '공장 건설 완료');
}

// ---------- diplomacy overview ----------
function chips(list) {
  return list.length ? `<div class="flags">${list.map(c => `<span class="flagchip" data-c="${c}">${flag(c)}${name(c)}</span>`).join('')}</div>` : '<p class="muted">없음</p>';
}
function bindChips(root) { root.querySelectorAll('.flagchip').forEach(e => { e.onclick = () => { const c = +e.dataset.c; const [x, y, z] = fitCountry(c, G.owner); view.flyTo(x, y, z, 1.2); openCountry(c); }; }); }
function renderDip() {
  const c = G.player, wars = [...G.wars.values()].filter(w => w.a !== c && w.b !== c);
  $('#dipPanel').innerHTML = `<h2>${ic('ally')}외교</h2>
    <h3>동맹국</h3>${chips(G.allies(c))}
    <h3>교전국</h3>${chips(G.enemies(c))}
    <h3>세계의 전쟁 (${wars.length})</h3>
    ${wars.length ? wars.map(w => `<div class="flags" style="margin-bottom:6px"><span class="flagchip" data-c="${w.a}">${flag(w.a)}${name(w.a)}</span><span style="color:var(--red);align-self:center">${ic('swords')}</span><span class="flagchip" data-c="${w.b}">${flag(w.b)}${name(w.b)}</span></div>`).join('') : '<p class="muted">지금은 평화롭습니다</p>'}
    <p class="muted" style="margin-top:12px">지도에서 나라를 누르면 외교 행동을 할 수 있습니다.</p>`;
  bindChips($('#dipPanel'));
}

// ---------- country panel ----------
function renderCountry() {
  const c = cSel, me = G.player, C = G.C[c];
  if (c < 0) return;
  const p = $('#cPanel'), isMe = c === me, war = G.war(me, c), ally = G.ally(me, c);
  if (!C.alive) { closeCountry(); return; }
  const badge = isMe ? '<span class="badge me">우리나라</span>' : war ? '<span class="badge war">전쟁 중</span>' : ally ? '<span class="badge ally">동맹국</span>' : '<span class="badge">중립</span>';
  let acts = '';
  if (!isMe) {
    const myWar = G.enemies(me).length > 0, theirWar = G.enemies(c).filter(e => e !== me).length > 0;
    if (war) acts += `<button class="btn green" id="cPeace">${ic('peace')}평화 제안</button><button class="btn ${G.focus[me] === c ? 'on' : ''}" id="cFocus">${ic('target')}${G.focus[me] === c ? '집중 공격 중' : '집중 공격'}</button>`;
    else {
      acts += `<button class="btn red" id="cWar">${ic('swords')}선전포고</button>`;
      if (!ally) acts += `<button class="btn blue" id="cAlly">${ic('ally')}동맹 제안</button>`;
      if (myWar) acts += `<button class="btn ${ally ? 'blue' : ''}" id="cAsk">${ic('ask')}지원 요청</button>`;
      if (theirWar) acts += `<button class="btn" id="cSend1">${ic('send')}병력 10% 지원</button><button class="btn" id="cSend2">${ic('send')}병력 25% 지원</button>`;
      acts += `<button class="btn ${theirWar ? 'wide' : ''}" id="cMoney">${ic('coin')}자금 지원 (${fmtMoney(G.C[me].money * 0.1)})</button>`;
    }
  }
  const foreign = G.tokens.filter(t => t.side === c && t.nat !== c);
  const helpers = [...new Set(foreign.map(t => t.nat))];
  p.innerHTML = `<div class="phead">${flag(c)}<div><h2>${name(c)}</h2>${badge}</div><button class="btn icon sm x" id="cX">${ic('close')}</button></div>
    <h3>국력</h3><div class="stats">
      <div class="stat">${ic('soldier')}<div><small>병력</small><b>${fmtMen(C.men)}</b></div></div>
      <div class="stat">${ic('gear')}<div><small>장비 수준</small><b>Lv ${C.tech.toFixed(1)}</b></div></div>
      <div class="stat">${ic('income')}<div><small>연 수입</small><b>${fmtMoney(G.income(c) * 365)}</b></div></div>
      <div class="stat">${ic('map')}<div><small>영토</small><b>${C.count}개 지역</b></div></div></div>
    ${acts ? `<h3>외교 행동</h3><div class="acts">${acts}</div>` : ''}
    <h3>동맹국</h3>${chips(G.allies(c))}
    <h3>교전국</h3>${chips(G.enemies(c))}
    ${helpers.length ? `<h3>와 있는 지원군</h3>${chips(helpers)}` : ''}`;
  bindChips(p);
  const on = (id, f) => { const e = p.querySelector(id); if (e) e.onclick = f; };
  on('#cX', closeCountry);
  on('#cWar', () => {
    const m = modal(`${flag(c, 'flag big-flag')}<h2>${ic('swords')}선전포고</h2><p>정말 <b>${name(c)}</b>에 선전포고하시겠습니까? ${G.allies(c).length ? `동맹국 ${G.allies(c).map(name).join(', ')}도 함께 참전합니다.` : ''}</p>
      <div class="btns"><button class="btn red" id="mYes">선전포고</button><button class="btn" id="mNo">취소</button></div>`);
    m.querySelector('#mYes').onclick = () => { closeModal(); G.declareWar(me, c); renderCountry(); };
    m.querySelector('#mNo').onclick = closeModal;
  });
  on('#cAlly', () => { const [ok, why] = G.proposeAlliance(me, c); toast(`${flag(c)}${ok ? `${josa(name(c), '이', '가')} 동맹을 수락했습니다` : why === 'cool' ? '아직 다시 제안할 수 없습니다' : `${josa(name(c), '이', '가')} 동맹을 거절했습니다`}`, ok ? 'good' : 'bad'); renderCountry(); });
  on('#cPeace', () => { const [ok] = G.proposePeace(me, c); toast(`${flag(c)}${ok ? `${josa(name(c), '과', '와')} 평화 협정 체결` : `${josa(name(c), '이', '가')} 평화를 거절했습니다`}`, ok ? 'good' : 'bad'); renderCountry(); });
  on('#cFocus', () => { G.focus[me] = G.focus[me] === c ? -1 : c; renderCountry(); });
  on('#cAsk', () => {
    const [ok, why] = G.requestSupport(me, c);
    toast(`${flag(c)}${ok ? (why === 'money' ? `${josa(name(c), '이', '가')} 군사 자금을 보내왔습니다` : `${josa(name(c), '이', '가')} 지원군을 보냅니다`) : why === 'cool' ? '얼마 전에 이미 요청했습니다' : `${josa(name(c), '이', '가')} 지원을 거절했습니다`}`, ok ? 'good' : 'bad');
  });
  on('#cSend1', () => { if (G.sendSupport(me, c, 0.1)) toast(`${flag(c)}${name(c)}에 지원군 출발`, 'good'); renderCountry(); });
  on('#cSend2', () => { if (G.sendSupport(me, c, 0.25)) toast(`${flag(c)}${name(c)}에 지원군 출발`, 'good'); renderCountry(); });
  on('#cMoney', () => { if (G.sendMoney(me, c, G.C[me].money * 0.1)) toast(`${flag(c)}${name(c)}에 자금 지원`, 'good'); renderCountry(); });
}

// ---------- game events ----------
function onNews(n) {
  const box = $('#news'), major = n.flags.some(c => W.countries[c].gdp >= 1000);
  const big = n.mine || n.kind === 'war' || n.kind === 'capture' || major;
  if (!big) return;
  const e = document.createElement('div');
  e.className = `news ${n.kind} ${n.mine ? 'mine' : ''}`;
  e.innerHTML = n.flags.slice(0, 2).map(c => flag(c)).join('') + `<span>${n.text}</span>`;
  box.prepend(e);
  while (box.children.length > 6) box.lastChild.remove();
  setTimeout(() => { e.classList.add('gone'); setTimeout(() => e.remove(), 600); }, n.mine ? 14000 : 9000);
  if (n.mine && (n.kind === 'war' || n.kind === 'support' || n.kind === 'capture')) toast(n.flags.slice(0, 1).map(c => flag(c)).join('') + n.text, n.kind === 'support' ? 'good' : 'bad', 4200);
}
function onOffer(o) {
  const t = toast(`${flag(o.from)}<span>${josa(name(o.from), '이', '가')} 평화를 제안합니다</span><button class="btn green sm" style="width:auto;padding:5px 10px">수락</button><button class="btn sm" style="width:auto;padding:5px 10px">거절</button>`, 'good', 16000);
  const [yes, no] = t.querySelectorAll('button');
  const done = () => { t.classList.add('gone'); setTimeout(() => t.remove(), 450); };
  yes.onclick = () => { o.accept(); done(); };
  no.onclick = () => { o.decline(); done(); };
}
function onEnd(kind) {
  const C = G.C[G.player], d = G.date();
  const when = `${d.getUTCFullYear()}년 ${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일`;
  const win = kind === 'victory';
  if (win) togglePause(true);
  const m = modal(`${flag(G.player, 'flag big-flag')}<h2>${win ? '승리' : '패배'}</h2>
    <p style="text-align:center">${win ? `${when}, ${josa(name(G.player), '이', '가')} 세계의 절반을 차지했습니다.` : `${when}, ${josa(name(G.player), '이', '가')} 멸망했습니다.`}</p>
    <div class="btns">${win ? '<button class="btn gold" id="mCont">계속 플레이</button>' : ''}<button class="btn ${win ? '' : 'gold'}" id="mMenu">메인 메뉴</button></div>`, 'end lock ' + (win ? 'win' : 'lose'));
  m.querySelector('#mMenu').onclick = () => curtain(toMenu);
  if (win) m.querySelector('#mCont').onclick = () => { closeModal(); togglePause(false); };
  void C;
}
