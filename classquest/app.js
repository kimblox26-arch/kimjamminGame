'use strict';
/* 클래스 퀘스트 — 가로형 RPG 학급운영 (로그인·선생님 인증 없음, 데이터는 브라우저에 저장) */
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

/* ---------- 게임 규칙 ---------- */
const STATS = [['지혜','#7cc4ff'],['성실','#7ee08a'],['창의','#ffb86b'],['배려','#ff8fb1'],['체력','#ff6b6b'],['소통','#c49bff']];
const TIERS = [[1,'견습생','#aab4c8'],[10,'모험가','#7ee08a'],[20,'기사','#6cb8ff'],[35,'영웅','#c49bff'],[50,'마스터','#ffc861'],[75,'전설','#ff6b81']];
const BADGES = ['첫걸음 모험가','성실한 탐험가','교실의 수호자','빛나는 영웅','지혜의 마스터','살아있는 전설'];
const ACTS = [
  {icon:'✅',label:'미션 완료',exp:100,stat:'성실'},{icon:'💌',label:'칭찬 카드',exp:50,stat:'배려'},
  {icon:'🎤',label:'발표',exp:30,stat:'소통'},{icon:'📚',label:'독서',exp:40,stat:'지혜'},
  {icon:'💡',label:'아이디어',exp:40,stat:'창의'},{icon:'🏃',label:'운동',exp:40,stat:'체력'}];
const need = lv => 100 + (lv - 1) * 20;
function lvl(exp){ let lv = 1, r = exp; while (r >= need(lv)) { r -= need(lv); lv++; } return {lv, cur:r, need:need(lv)}; }
const tierIdx = lv => TIERS.reduce((a, t, i) => lv >= t[0] ? i : a, 0);

/* ---------- 저장 ---------- */
const KEY = 'classquest.v1';
const mk = name => ({id:Math.random().toString(36).slice(2, 9), name, exp:0, gold:0,
  stats:Object.fromEntries(STATS.map(([k]) => [k, 10])), log:[]});
let db = (() => { try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && d.students) return d; } catch {} return {className:'우리 반', students:[]}; })();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch {} };

function reward(st, a){
  const before = lvl(st.exp).lv;
  st.exp += a.exp; st.gold += Math.round(a.exp / 10);
  st.stats[a.stat] = Math.min(99, st.stats[a.stat] + 2);
  st.log.unshift({t:a.label, e:a.exp}); st.log.length = Math.min(st.log.length, 30);
  return lvl(st.exp).lv > before;
}

/* ---------- 소리 ---------- */
let AC, soundOn = localStorage.getItem('classquest.sound') !== 'off';
function tone(f, d = .08, type = 'square', v = .04, delay = 0){
  if (!soundOn) return;
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    const t = AC.currentTime + delay, o = AC.createOscillator(), g = AC.createGain();
    o.type = type; o.frequency.value = f; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + d);
    o.connect(g).connect(AC.destination); o.start(t); o.stop(t + d);
  } catch {}
}
const blip = () => tone(880, .05, 'square', .025);
const coin = () => { tone(988, .07); tone(1319, .14, 'square', .04, .06); };
const fanfare = () => [523, 659, 784, 1047].forEach((f, i) => tone(f, .2, 'triangle', .08, i * .1));

/* ---------- 가로형 무대 맞춤 (세로 화면이면 90° 회전) ---------- */
const stage = $('#stage');
let S = 1, LW = 1280, LH = 720;
function fit(){
  const rot = innerHeight > innerWidth, aw = rot ? innerHeight : innerWidth, ah = rot ? innerWidth : innerHeight;
  S = Math.min(aw / 1280, ah / 720); LW = aw / S; LH = ah / S;
  stage.style.width = LW + 'px'; stage.style.height = LH + 'px';
  stage.style.transform = `translate(-50%,-50%) ${rot ? 'rotate(90deg) ' : ''}scale(${S})`;
  resizeFx();
}
async function goLandscape(){
  if (!matchMedia('(pointer:coarse)').matches) return;
  try { if (!document.fullscreenElement) await document.documentElement.requestFullscreen({navigationUI:'hide'}); await screen.orientation.lock('landscape'); } catch {}
}

/* ---------- 배경 효과 (별, 반딧불) ---------- */
const fx = $('#fx'), ctx = fx.getContext('2d');
let stars = [], flies = [];
const newFly = any => ({x:Math.random() * LW, y:any ? Math.random() * LH : LH + 10, v:.25 + Math.random() * .5, r:1 + Math.random() * 2, p:Math.random() * 6});
function resizeFx(){
  const k = Math.min(2, S * (devicePixelRatio || 1));
  fx.width = LW * k; fx.height = LH * k; ctx.setTransform(k, 0, 0, k, 0, 0);
  stars = Array.from({length:130}, () => ({x:Math.random() * LW, y:Math.random() * LH * .62, r:Math.random() * 1.4 + .3, p:Math.random() * 6}));
  flies = Array.from({length:26}, () => newFly(true));
}
let active = 'title';
function loop(t){
  if (active === 'title') {
    ctx.clearRect(0, 0, LW, LH); ctx.fillStyle = '#fff';
    for (const s of stars) { ctx.globalAlpha = .35 + .65 * Math.abs(Math.sin(t / 900 + s.p)); ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 7); ctx.fill(); }
    ctx.fillStyle = '#ffd98a';
    for (const f of flies) {
      f.y -= f.v; f.x += Math.sin(t / 1100 + f.p) * .35; if (f.y < -10) Object.assign(f, newFly());
      ctx.globalAlpha = .25 + .45 * (1 + Math.sin(t / 380 + f.p)) / 2;
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r * 2.6, 0, 7); ctx.fill();
      ctx.globalAlpha = Math.min(1, ctx.globalAlpha * 2); ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  requestAnimationFrame(loop);
}

/* ---------- 캐릭터 & 상태창 ---------- */
const SKIN = ['#ffdcb5','#f6c9a0','#ebb98f'], HAIR = ['#2b2340','#5a3a22','#8a4b2a','#c9772f','#3d3d5c','#d94f70'], BODY = ['#4f7bff','#3fbf9b','#ff7a59','#a066ff','#ffb03a','#e0507a'];
const hash = s => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7) >>> 0;
function avatar(st, lv){
  const h = hash(st.id + st.name), ti = tierIdx(lv);
  return `<svg viewBox="0 0 100 100"><ellipse cx="50" cy="93" rx="24" ry="4" fill="rgba(0,0,0,.3)"/>
  <path d="M28 92Q28 62 50 62Q72 62 72 92Z" fill="${BODY[(h >>> 4) % 6]}"/><path d="M44 62h12l-6 10z" fill="#fff" opacity=".7"/>
  <circle cx="50" cy="42" r="22" fill="${SKIN[h % 3]}"/>
  <path d="M27 42Q26 17 50 17Q74 17 73 42Q66 30 54 31Q44 26 36 34Q31 37 27 42Z" fill="${HAIR[(h >>> 2) % 6]}"/>
  <ellipse cx="42" cy="45" rx="2.8" ry="3.4" fill="#23203a"/><ellipse cx="58" cy="45" rx="2.8" ry="3.4" fill="#23203a"/>
  <circle cx="43" cy="44" r="1" fill="#fff"/><circle cx="59" cy="44" r="1" fill="#fff"/>
  <circle cx="36" cy="52" r="3.2" fill="#ff8f8f" opacity=".45"/><circle cx="64" cy="52" r="3.2" fill="#ff8f8f" opacity=".45"/>
  <path d="M45 53Q50 58 55 53" stroke="#b5534f" stroke-width="2" fill="none" stroke-linecap="round"/>
  ${ti >= 3 ? '<path d="M36 21l4-11 6 7 4-9 4 9 6-7 4 11z" fill="#ffd166" stroke="#c98a12" stroke-width="1.5"/>'
    : ti >= 1 ? `<path d="M30 31Q50 15 70 31" stroke="${TIERS[ti][2]}" stroke-width="5" fill="none" stroke-linecap="round"/>` : ''}</svg>`;
}
function cardHTML(st, hint = ''){
  const L = lvl(st.exp), ti = tierIdx(L.lv), t = TIERS[ti];
  return `<div class="sc-head">상태창<small>${hint}</small></div>
  <div class="sc-hero"><div class="avatar">${avatar(st, L.lv)}</div><div class="sc-info">
    <span class="badge">${BADGES[ti]}</span><div class="sc-name">${esc(st.name)}</div>
    <div class="sc-lv"><b>Lv.${L.lv}</b><span class="tier" style="background:${t[2]}">${t[1]}</span></div>
    <div class="expbar"><i data-w="${L.cur / L.need * 100}"></i><span>EXP ${L.cur} / ${L.need}</span></div>
    <div class="sc-gold">💰 ${st.gold.toLocaleString()} 골드</div></div></div>
  <div class="stats">${STATS.map(([k, c]) => `<div class="stat" style="--c:${c}"><label>${k}</label><div class="sb"><i data-w="${Math.min(100, st.stats[k])}"></i></div><b>${st.stats[k]}</b></div>`).join('')}</div>`;
}
function paint(el, st, hint){ // 막대가 이전 값에서 새 값으로 차오르게
  let box = el.querySelector('.sc-inner'); // 떠오르는 글자가 지워지지 않도록 내용은 안쪽 상자에
  if (!box) { box = document.createElement('div'); box.className = 'sc-inner'; el.prepend(box); }
  const prev = [...box.querySelectorAll('i[data-w]')].map(i => i.style.width);
  box.innerHTML = cardHTML(st, hint);
  const bars = [...box.querySelectorAll('i[data-w]')];
  bars.forEach((b, k) => b.style.width = prev[k] || '0%'); el.offsetWidth;
  bars.forEach(b => b.style.width = b.dataset.w + '%');
}
function floater(el, text){
  const f = document.createElement('div'); f.className = 'floater'; f.textContent = text;
  f.style.left = 45 + Math.random() * 30 + '%'; f.style.top = 26 + Math.random() * 10 + '%';
  el.appendChild(f); setTimeout(() => f.remove(), 1000);
}
function lvupFx(el){
  const d = document.createElement('div'); d.className = 'lvup'; d.textContent = 'LEVEL UP!';
  el.appendChild(d); fanfare(); setTimeout(() => d.remove(), 1400);
}

/* ---------- 메인 화면 데모 상태창 ---------- */
const hero = {id:'demo', name:'용감한하늘', exp:2350, gold:1250, stats:{지혜:62, 성실:78, 창의:70, 배려:66, 체력:54, 소통:59}};
const heroCard = $('#heroCard');
heroCard.onclick = () => {
  const gain = 30 + Math.floor(Math.random() * 6) * 10, k = STATS[Math.floor(Math.random() * 6)][0];
  const before = lvl(hero.exp).lv; hero.exp += gain; hero.gold += gain / 10; hero.stats[k] = Math.min(99, hero.stats[k] + 1);
  paint(heroCard, hero, '눌러 보세요'); floater(heroCard, `+${gain} EXP`); coin();
  if (lvl(hero.exp).lv > before) lvupFx(heroCard);
};

/* ---------- 화면 이동 ---------- */
function go(id){
  if (id === 'guide') return $('#guide').classList.remove('hidden');
  $$('.screen').forEach(s => s.classList.toggle('active', s.id === id)); active = id;
  if (id === 'teacher') renderTeacher();
  if (id === 'student') showWho();
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-go]');
  if (b) { blip(); if (b.dataset.go !== 'title') goLandscape(); go(b.dataset.go); }
  if (e.target.closest('[data-close]') || e.target.id === 'guide') $('#guide').classList.add('hidden');
});
let toastT;
function toast(msg){ const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 1800); }

/* ---------- 선생님 대시보드 (인증 없음) ---------- */
let sel = null;
const find = id => db.students.find(s => s.id === id);
function miniCard(st){
  const L = lvl(st.exp), t = TIERS[tierIdx(L.lv)];
  return `<button class="scard${st.id === sel ? ' sel' : ''}" data-id="${st.id}"><div class="avatar">${avatar(st, L.lv)}</div>
  <div class="nm">${esc(st.name)}</div><div class="lvl">Lv.${L.lv} · <span style="color:${t[2]}">${t[1]}</span></div>
  <div class="expbar"><i style="width:${L.cur / L.need * 100}%"></i></div></button>`;
}
function renderRoster(){
  $('#tCount').textContent = `학생 ${db.students.length}명`;
  $('#roster').innerHTML = db.students.length ? db.students.map(miniCard).join('')
    : `<div class="empty">아직 학생이 없어요.<br>왼쪽 아래에서 이름을 입력해 추가하세요.<br><br><button class="tbtn" id="seed">예시 학생 6명 넣기</button></div>`;
}
function renderDetail(){
  const st = find(sel), d = $('#detail');
  if (!st) { d.innerHTML = '<div class="empty">학생을 선택하면<br>상태창과 보상 버튼이 나와요.</div>'; return; }
  d.innerHTML = `<div class="status-card" id="dCard"></div><div class="actions">${ACTS.map((a, i) =>
    `<button class="act" data-act="${i}">${a.icon} ${a.label}<small>+${a.exp} EXP · ${a.stat}↑</small></button>`).join('')}</div>
    <button class="del" id="delBtn">학생 삭제</button>`;
  paint($('#dCard'), st);
}
function renderTeacher(){ $('#className').value = db.className; renderRoster(); renderDetail(); }

$('#className').oninput = e => { db.className = e.target.value.trim() || '우리 반'; save(); };
$('#roster').onclick = e => {
  if (e.target.id === 'seed') {
    db.students = ['김하늘','이서준','박지우','최예린','정도윤','한소율'].map(mk);
    db.students.forEach(st => { for (let i = Math.floor(Math.random() * 14); i--;) reward(st, ACTS[Math.floor(Math.random() * 6)]); st.log = []; });
    save(); return renderTeacher();
  }
  const c = e.target.closest('.scard'); if (!c) return;
  blip(); sel = c.dataset.id; renderRoster(); renderDetail();
};
$('#detail').onclick = e => {
  const st = find(sel); if (!st) return;
  if (e.target.id === 'delBtn') {
    if (!confirm(`${st.name} 학생을 삭제할까요?`)) return;
    db.students = db.students.filter(s => s !== st); sel = null; save(); return renderTeacher();
  }
  const b = e.target.closest('[data-act]'); if (!b) return;
  const a = ACTS[b.dataset.act], up = reward(st, a); save();
  const card = $('#dCard'); paint(card, st); floater(card, `+${a.exp} EXP`); coin();
  if (up) lvupFx(card);
  renderRoster();
};
$('#addForm').onsubmit = e => {
  e.preventDefault(); const inp = $('#addName'), name = inp.value.trim();
  if (!name) return inp.focus();
  const st = mk(name); db.students.push(st); sel = st.id; save(); inp.value = ''; coin(); renderTeacher();
};
$('#allReward').onclick = () => {
  if (!db.students.length) return toast('학생을 먼저 추가하세요');
  let ups = 0;
  db.students.forEach(st => { if (reward(st, {label:'전체 보상', exp:30, stat:STATS[Math.floor(Math.random() * 6)][0]})) ups++; });
  save(); renderTeacher(); coin(); if (ups) fanfare();
  toast(`모두에게 +30 EXP!${ups ? ` (${ups}명 레벨 업)` : ''}`);
};
$$('.tab').forEach(t => t.onclick = () => {
  blip(); $$('.tab').forEach(x => x.classList.toggle('active', x === t));
  $('#roster').classList.toggle('hidden', t.dataset.tab !== 'roster');
  $('#pickPanel').classList.toggle('hidden', t.dataset.tab !== 'pick');
});
$('#pickBtn').onclick = () => {
  const list = db.students; if (!list.length) return toast('학생을 먼저 추가하세요');
  const slot = $('#slot'), total = 18 + Math.floor(Math.random() * 8); let n = 0;
  slot.classList.remove('win');
  (function spin(){
    slot.textContent = list[Math.floor(Math.random() * list.length)].name; tone(500 + n * 25, .04, 'square', .03);
    if (++n < total) setTimeout(spin, 40 + n * n * .9); else { slot.classList.add('win'); fanfare(); }
  })();
};

/* ---------- 학생 화면 ---------- */
function showWho(){
  $('#sTitle').textContent = '누구인가요?'; $('#mine').classList.add('hidden'); $('#whoGrid').classList.remove('hidden');
  $('#whoGrid').innerHTML = db.students.length ? db.students.map(miniCard).join('')
    : `<div class="empty">아직 학생 명단이 없어요.<br>선생님이 먼저 학생을 추가해 주세요.<br><br><button class="tbtn" data-go="teacher">선생님으로 시작</button></div>`;
}
$('#whoGrid').onclick = e => {
  const c = e.target.closest('.scard'); if (!c) return;
  const st = find(c.dataset.id); coin();
  $('#sTitle').textContent = `${st.name}의 상태창`;
  $('#whoGrid').classList.add('hidden'); $('#mine').classList.remove('hidden');
  $('#mine').innerHTML = `<div class="status-card" id="mCard"></div><div class="log"><h4>최근 활동</h4><ul>${
    st.log.length ? st.log.map(l => `<li>${esc(l.t)}<b>+${l.e} EXP</b></li>`).join('') : '<li>아직 기록이 없어요</li>'}</ul></div>`;
  paint($('#mCard'), st);
};
$('#student .back').onclick = e => { // 상태창을 보고 있으면 명단으로, 아니면 메인으로
  if (!$('#mine').classList.contains('hidden')) { e.stopPropagation(); blip(); showWho(); }
};

/* ---------- 가이드 / 아이콘 ---------- */
$('#tierList').innerHTML = TIERS.map((t, i) => `<li><span class="tier" style="background:${t[2]}">${t[1]}</span>Lv ${t[0]}${TIERS[i + 1] ? '–' + (TIERS[i + 1][0] - 1) : '+'}</li>`).join('');
const sndBtn = $('#sndBtn'); sndBtn.textContent = soundOn ? '🔊' : '🔇';
sndBtn.onclick = () => { soundOn = !soundOn; localStorage.setItem('classquest.sound', soundOn ? 'on' : 'off'); sndBtn.textContent = soundOn ? '🔊' : '🔇'; blip(); };
$('#fsBtn').onclick = async () => {
  try { if (document.fullscreenElement) await document.exitFullscreen(); else { await document.documentElement.requestFullscreen(); await screen.orientation.lock('landscape'); } } catch {}
};

addEventListener('resize', fit);
fit(); paint(heroCard, hero, '눌러 보세요'); requestAnimationFrame(loop);
