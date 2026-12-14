// 렌더링: 저해상도 버퍼(픽셀) → 화면 확대 + 고해상도 글자 레이어
import { G, DX, DY } from './state.js';
import { tileImg, OVER, ANIM, TS } from './tiles.js';
import { charFrames, monFrames, chestImg, signImg, catFrames, coinImg, bagImg } from './sprites.js';
import { hash, canvas, whiteOf, rand } from './util.js';
import { visible, nearNpc } from './game.js';

const cv = document.getElementById('cv'), ctx = cv.getContext('2d');
const buf = canvas(320, 180), b = buf.getContext('2d');
export const view = { w: 320, h: 180, k: 3, dpr: 1 };

export function resize() {
  const dpr = Math.min(2, devicePixelRatio || 1), W = innerWidth, H = innerHeight;
  const k = Math.max(2, Math.round(Math.min(H / 210, W / 300)));
  Object.assign(view, { k, dpr, w: Math.ceil(W / k), h: Math.ceil(H / k) });
  buf.width = view.w; buf.height = view.h;
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  cv.style.width = W + 'px'; cv.style.height = H + 'px';
}
addEventListener('resize', resize);
resize();

const wx = [];
function weather(type, dt) {
  const { w, h } = view;
  if (!type) { wx.length = 0; return; }
  const want = { snow: 90, sand: 60, leaves: 18, firefly: 24, ember: 40 }[type];
  while (wx.length < want) wx.push({ x: Math.random() * w, y: Math.random() * h, s: Math.random(), p: Math.random() * 6 });
  for (const q of wx) {
    if (type === 'snow') { q.y += (14 + q.s * 20) * dt; q.x += Math.sin(G.time + q.p) * 8 * dt - 6 * dt; }
    if (type === 'sand') { q.x += (90 + q.s * 80) * dt; q.y += Math.sin(G.time * 2 + q.p) * 6 * dt; }
    if (type === 'leaves') { q.y += (10 + q.s * 10) * dt; q.x += Math.sin(G.time * 1.5 + q.p) * 14 * dt; }
    if (type === 'firefly') { q.x += Math.sin(G.time * .7 + q.p) * 8 * dt; q.y += Math.cos(G.time * .9 + q.p * 2) * 8 * dt; }
    if (type === 'ember') { q.y -= (12 + q.s * 16) * dt; q.x += Math.sin(G.time + q.p) * 6 * dt; }
    if (q.y > h) q.y -= h; if (q.y < 0) q.y += h; if (q.x > w) q.x -= w; if (q.x < 0) q.x += w;
    const c = { snow: '#fff', sand: 'rgba(240,210,150,.6)', leaves: q.s < .5 ? '#d8902a' : '#7ab84a', firefly: `rgba(255,240,120,${.4 + .6 * Math.abs(Math.sin(G.time * 2 + q.p))})`, ember: q.s < .5 ? '#ff8a2a' : '#ffd23f' }[type];
    b.fillStyle = c;
    const sz = type === 'sand' ? 3 : type === 'snow' && q.s > .7 ? 2 : 1;
    b.fillRect(q.x | 0, q.y | 0, sz, type === 'leaves' ? 2 : 1);
  }
}
let lastWeather = null;

export function render(dt) {
  const m = G.map;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (!m || !G.p) { ctx.fillStyle = '#0b0816'; ctx.fillRect(0, 0, cv.width, cv.height); return; }
  const { w, h, k, dpr } = view, p = G.p;
  // 카메라
  const mw = m.w * TS, mh = m.h * TS;
  let cx = mw <= w ? (mw - w) / 2 : Math.max(0, Math.min(mw - w, p.x - w / 2));
  let cy = mh <= h ? (mh - h) / 2 : Math.max(0, Math.min(mh - h, p.y - 8 - h / 2));
  if (G.shake > 0) { cx += rand(-G.shake, G.shake) * .5; cy += rand(-G.shake, G.shake) * .5; }
  cx = Math.round(cx); cy = Math.round(cy);
  G.cam.x = cx; G.cam.y = cy;
  b.fillStyle = '#0b0816'; b.fillRect(0, 0, w, h);
  // 타일
  const tx0 = Math.max(0, Math.floor(cx / TS)), ty0 = Math.max(0, Math.floor(cy / TS));
  const tx1 = Math.min(m.w - 1, Math.floor((cx + w) / TS)), ty1 = Math.min(m.h - 1, Math.floor((cy + h) / TS));
  const fr = Math.floor(G.time * 3);
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
    const id = m.t[ty * m.w + tx], v = Math.floor(hash(tx, ty, 3) * 4), X = tx * TS - cx, Y = ty * TS - cy;
    if (OVER.has(id)) b.drawImage(tileImg(m.base, v, 0), X, Y);
    b.drawImage(tileImg(id, v, ANIM.has(id) ? (fr + tx + ty) % 4 : 0), X, Y);
  }
  // 물체 · 개체 정렬
  const list = [];
  for (const c of m.chests) list.push({ y: c.y * TS + 15, d: () => b.drawImage(chestImg(!!G.opened[c.key]), c.x * TS - cx, c.y * TS - cy) });
  for (const s of m.signs) list.push({ y: s.y * TS + 15, d: () => b.drawImage(signImg(), s.x * TS - cx, s.y * TS - cy) });
  for (const n of G.npcs) if (visible(n)) list.push({ y: n.y, d: () => drawNpc(n, cx, cy) });
  for (const mo of G.mons) list.push({ y: mo.y, d: () => drawMon(mo, cx, cy) });
  for (const [, o] of G.others) if (o.map === G.mapId) list.push({ y: o.y, d: () => drawChar(charFrames(o.look), o, cx, cy, false) });
  if (G.follower) list.push({ y: G.follower.y, d: () => drawChar(charFrames(LINA), G.follower, cx, cy, false) });
  list.push({ y: p.y, d: () => { if (p.iT > 0 && Math.floor(G.time * 20) % 2) return; drawChar(charFrames(G.look), p, cx, cy, false); } });
  list.sort((a, c) => a.y - c.y);
  for (const e of list) e.d();
  // 검 휘두르기
  if (p.swing > 0) {
    const a0 = Math.atan2(DY[p.dir], DX[p.dir]), t = 1 - p.swing / .16;
    b.strokeStyle = `rgba(255,255,230,${.9 - t * .5})`; b.lineWidth = 2;
    b.beginPath(); b.arc(p.x - cx, p.y - 7 - cy, 12, a0 - 1.2 + t * .4, a0 + 1.2 * t); b.stroke();
    b.strokeStyle = 'rgba(255,220,120,.5)'; b.lineWidth = 1;
    b.beginPath(); b.arc(p.x - cx, p.y - 7 - cy, 15, a0 - 1 + t * .4, a0 + 1 * t); b.stroke();
  }
  // 떨어진 아이템
  for (const d of G.drops) b.drawImage(d.k === 'gold' ? coinImg() : bagImg(), Math.round(d.x - cx - 4), Math.round(d.y - cy - 4 - Math.abs(Math.sin(d.t * 6)) * 2));
  // 투사체
  for (const s of G.shots) {
    const X = s.x - cx, Y = s.y - cy;
    if (s.k === 'fire') { glow(X, Y, 7, 'rgba(255,140,40,.35)'); b.fillStyle = '#ffd23f'; b.fillRect(X - 2, Y - 2, 4, 4); b.fillStyle = '#fff6c0'; b.fillRect(X - 1, Y - 1, 2, 2); }
    else if (s.k === 'gale') { b.strokeStyle = 'rgba(230,255,250,.8)'; b.lineWidth = 1; for (let i = 0; i < 3; i++) { b.beginPath(); b.arc(X, Y - i * 3, 6 - i * 1.5, G.time * 12 + i, G.time * 12 + i + 4); b.stroke(); } }
    else if (s.k === 'arrow') { b.strokeStyle = '#e8d8b0'; b.lineWidth = 1; b.beginPath(); b.moveTo(X, Y); b.lineTo(X - Math.cos(s.a) * 6, Y - Math.sin(s.a) * 6); b.stroke(); b.fillStyle = '#fff'; b.fillRect(X, Y, 1, 1); }
    else if (s.k === 'bolt') { glow(X, Y, 5, s.col + '66'); b.fillStyle = s.col; b.fillRect(X - 2, Y - 2, 4, 4); b.fillStyle = '#fff'; b.fillRect(X - 1, Y - 1, 1, 1); }
    else if (s.k === 'ring') { b.strokeStyle = s.col; b.globalAlpha = Math.max(0, 1 - s.r / 150); b.lineWidth = 3; b.beginPath(); b.ellipse(X, Y + 4, s.r, s.r * .6, 0, 0, 6.3); b.stroke(); b.globalAlpha = 1; }
    else if (s.k === 'mark') { const t = 1 - s.life / s.max; b.strokeStyle = '#ff4a4a'; b.lineWidth = 1; b.beginPath(); b.ellipse(X, Y + 4, s.r, s.r * .6, 0, 0, 6.3); b.stroke(); b.fillStyle = `rgba(255,80,80,${t * .4})`; b.beginPath(); b.ellipse(X, Y + 4, s.r * t, s.r * .6 * t, 0, 0, 6.3); b.fill(); if (t > .6) { b.fillStyle = s.col; b.fillRect(X - 1, Y - (1 - t) * 120, 3, 8); } }
  }
  // 파티클
  for (const f of G.fx) { b.fillStyle = f.col; b.globalAlpha = Math.min(1, f.life * 3); b.fillRect(Math.round(f.x - cx), Math.round(f.y - cy), f.s, f.s); }
  b.globalAlpha = 1;
  // 어둠
  if (m.dark > 0) {
    const X = p.x - cx, Y = p.y - 8 - cy, g = b.createRadialGradient(X, Y, 20, X, Y, 110);
    g.addColorStop(0, 'rgba(6,4,14,0)'); g.addColorStop(1, `rgba(6,4,14,${m.dark})`);
    b.fillStyle = g; b.fillRect(0, 0, w, h);
    for (const s of G.shots) if (s.k === 'fire' || s.k === 'bolt') glow(s.x - cx, s.y - cy, 14, 'rgba(255,200,120,.12)');
  }
  if (lastWeather !== m.weather) { wx.length = 0; lastWeather = m.weather; }
  weather(m.weather, dt);
  if (G.flash > 0) { b.fillStyle = `rgba(255,250,220,${G.flash})`; b.fillRect(0, 0, w, h); G.flash -= dt * 1.2; }
  if (G.p.hp < G.st.maxHp * .25 && G.mode === 'play') { b.fillStyle = `rgba(200,0,0,${.12 + Math.sin(G.time * 6) * .06})`; b.fillRect(0, 0, w, h); }
  // 확대 출력
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(buf, 0, 0, w * k * dpr, h * k * dpr);
  texts(cx, cy, k * dpr, dpr);
}

function glow(x, y, r, col) { b.fillStyle = col; b.beginPath(); b.arc(x, y, r, 0, 6.3); b.fill(); }
function shadow(x, y, r = 5) { b.fillStyle = 'rgba(0,0,0,.25)'; b.fillRect(x - r, y - 1, r * 2, 2); b.fillRect(x - r + 1, y - 2, r * 2 - 2, 4); }

function drawChar(fr, e, cx, cy, hurt) {
  const f = e.moving ? [1, 0, 2, 0][Math.floor(e.anim) % 4] : 0, img = fr[e.dir || 0][f];
  const X = Math.round(e.x - cx - img.width / 2), Y = Math.round(e.y - cy - img.height + 1);
  shadow(Math.round(e.x - cx), Math.round(e.y - cy), img.width > 20 ? 10 : 5);
  b.drawImage(hurt ? whiteOf(img) : img, X, Y);
}
function drawNpc(n, cx, cy) {
  if (n.d.cat) {
    const fr = catFrames().f[n.vx < 0 ? 1 : 0][Math.floor(G.time * 3) % 2];
    shadow(Math.round(n.x - cx), Math.round(n.y - cy), 4);
    b.drawImage(fr, Math.round(n.x - cx - 8), Math.round(n.y - cy - 15));
    return;
  }
  drawChar(charFrames(n.d.look), { ...n, moving: n.anim > 0 }, cx, cy, false);
}
function drawMon(m, cx, cy) {
  const fr = monFrames(m.d);
  let img;
  if (fr.dirs) img = fr.f[m.dir][m.moving ? [1, 0, 2, 0][Math.floor(m.anim) % 4] : 0];
  else img = fr.f[m.face || 0][Math.floor(m.anim) % 2];
  const bob = m.d.fly ? Math.round(Math.sin(G.time * 4 + m.seed) * 2) - 4 : m.d.ai === 'hop' && m.hop > 0 ? -3 : 0;
  const sh = m.shk ? rand(-1, 1) : 0;
  const X = Math.round(m.x - cx - img.width / 2 + sh), Y = Math.round(m.y - cy - img.height + 1 + bob);
  shadow(Math.round(m.x - cx), Math.round(m.y - cy), m.boss ? 12 : 5);
  if (m.d.ghost) b.globalAlpha = .75;
  b.drawImage(m.hurtT > 0 ? whiteOf(img) : img, X, Y);
  if (m.frozen > 0) { b.globalAlpha = .45; b.drawImage(whiteOf(img), X, Y); }
  b.globalAlpha = 1;
  if (m.st === 'wind') { b.fillStyle = '#ff4a4a'; b.fillRect(Math.round(m.x - cx) - 1, Y - 6, 2, 4); }
  if (!m.boss && m.barT > 0) {
    b.fillStyle = '#1a1420'; b.fillRect(X + img.width / 2 - 7, Y - 4, 14, 3);
    b.fillStyle = '#e04050'; b.fillRect(X + img.width / 2 - 6, Y - 3, Math.max(0, 12 * m.hp / m.max), 1);
  }
}

const LINA = { skin: '#f6d2b0', hair: '#d0482a', shirt: '#3f8a4a', pants: '#5a3a22', long: 1, blush: 1, weapon: '#a3713d', boots: '#5a3a22' };

function texts(cx, cy, K, dpr) {
  const S = (x, y) => [(x - cx) * K, (y - cy) * K];
  ctx.textAlign = 'center'; ctx.lineJoin = 'round';
  const label = (s, x, y, col, size = 11, bg = false) => {
    ctx.font = `bold ${size * dpr}px 'Galmuri11','DungGeunMo',system-ui,sans-serif`;
    if (bg) { const w = ctx.measureText(s).width + 10 * dpr; ctx.fillStyle = 'rgba(10,6,20,.7)'; ctx.fillRect(x - w / 2, y - size * dpr, w, (size + 5) * dpr); }
    ctx.strokeStyle = '#140f1c'; ctx.lineWidth = 3 * dpr; ctx.strokeText(s, x, y); ctx.fillStyle = col; ctx.fillText(s, x, y);
  };
  // 다른 플레이어 이름 + 말풍선
  for (const [id, o] of G.others) if (o.map === G.mapId) { const [x, y] = S(o.x, o.y - 18); label(o.name, x, y, '#9fe0ff', 10); bubble(id, x, y - 14 * dpr, dpr); }
  { const [x, y] = S(G.p.x, G.p.y - 18); bubble('me', x, y, dpr); }
  // 가까운 NPC 이름 + 조사 표시
  const n = G.mode === 'play' ? nearNpc() : null;
  for (const o of G.npcs) if (visible(o) && Math.hypot(o.x - G.p.x, o.y - G.p.y) < 56) { const [x, y] = S(o.x, o.y - 18); label(o.d.name, x, y, o === n ? '#ffe066' : '#e8e0d0', 10); if (o === n) label('E · 대화', x, y - 13 * dpr, '#fff', 9, true); }
  if (G.boss) { const [x, y] = S(G.boss.x, G.boss.y - 36); label('☠', x, y, '#ff5a5a', 12); }
  for (const t of G.texts) { const [x, y] = S(t.x, t.y); ctx.globalAlpha = Math.min(1, t.t * 2); label(t.s, x, y, t.col, t.s.length > 6 ? 12 : 14); }
  ctx.globalAlpha = 1;
}
function bubble(id, x, y, dpr) {
  const bb = G.bubbles.get(id);
  if (!bb) return;
  ctx.font = `${11 * dpr}px 'Galmuri11',system-ui,sans-serif`;
  const s = bb.text.length > 30 ? bb.text.slice(0, 29) + '…' : bb.text, w = ctx.measureText(s).width + 12 * dpr, hh = 18 * dpr;
  ctx.globalAlpha = Math.min(1, bb.t);
  ctx.fillStyle = '#fffbea'; ctx.strokeStyle = '#140f1c'; ctx.lineWidth = 2 * dpr;
  ctx.beginPath(); ctx.roundRect(x - w / 2, y - hh - 6 * dpr, w, hh, 5 * dpr); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#140f1c'; ctx.fillText(s, x, y - 10 * dpr);
  ctx.globalAlpha = 1;
}
