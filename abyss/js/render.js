// 렌더링: 타일, 개체, 등불 조명, 입자, 미니맵
import { G } from './game.js';
import { TS, TILE } from './world.js';
import { BIOMES, CLASSES, RARITY, ITEM } from './content.js';
import { TAU, clamp } from './core.js';

let cv, ctx, lc, lctx, spr, warm, W = 0, H = 0, dpr = 1, mini, mctx, mapCv, mapCtx, mapImg, miniT = 0;

export function initRender(canvas) {
  cv = canvas; ctx = cv.getContext('2d');
  lc = document.createElement('canvas'); lctx = lc.getContext('2d');
  spr = glowSprite(255, 255, 255);
  warm = glowSprite(255, 150, 60);
  mini = document.getElementById('mini'); mctx = mini.getContext('2d');
  mapCv = document.createElement('canvas'); mapCtx = mapCv.getContext('2d');
  addEventListener('resize', resize);
  resize();
}
function glowSprite(r, g, b) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'), gr = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, `rgba(${r},${g},${b},1)`); gr.addColorStop(0.5, `rgba(${r},${g},${b},0.92)`);
  gr.addColorStop(0.78, `rgba(${r},${g},${b},0.45)`); gr.addColorStop(1, `rgba(${r},${g},${b},0)`);
  x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
  return c;
}
export function resize() {
  dpr = Math.min(2, devicePixelRatio || 1);
  W = innerWidth; H = innerHeight;
  cv.width = W * dpr; cv.height = H * dpr;
  lc.width = Math.ceil(W / 2); lc.height = Math.ceil(H / 2);
  G.view.W = W; G.view.H = H;
  G.view.zoom = clamp(Math.min(W / (TS * 24), H / (TS * 15)), 0.72, 2.4);
}

export function render() {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);
  const L = G.L;
  if (!L || !G.p) return;
  const B = BIOMES[G.info.biome], z = G.view.zoom, cam = G.cam;
  const sx = (Math.random() - 0.5) * cam.shake, sy = (Math.random() - 0.5) * cam.shake;
  const ox = W / 2 - (cam.x + sx) * z, oy = H / 2 - (cam.y + sy) * z;
  const toS = (x, y) => [x * z + ox, y * z + oy];
  ctx.setTransform(dpr * z, 0, 0, dpr * z, dpr * ox, dpr * oy);
  const x0 = Math.max(0, Math.floor(-ox / z / TS) - 1), y0 = Math.max(0, Math.floor(-oy / z / TS) - 1);
  const x1 = Math.min(L.w - 1, Math.ceil((W - ox) / z / TS) + 1), y1 = Math.min(L.h - 1, Math.ceil((H - oy) / z / TS) + 1);
  drawTiles(L, B, x0, y0, x1, y1);
  const vis = (x, y) => L.vis[Math.floor(y / TS) * L.w + Math.floor(x / TS)];
  const seen = (x, y) => L.seen[Math.floor(y / TS) * L.w + Math.floor(x / TS)];
  for (const zn of G.zones) if (zn.kind !== 'tele') drawZone(zn);
  for (const o of G.props) if (seen(o.x, o.y)) drawProp(o, B);
  for (const k of G.pickups) if (vis(k.x, k.y)) drawPickup(k);
  for (const a of G.allies) drawAlly(a);
  const ents = G.enemies.filter(e => vis(e.x, e.y) || e === G.boss);
  ents.sort((a, b) => a.y - b.y);
  let playerDrawn = false;
  for (const e of ents) {
    if (!playerDrawn && e.y > G.p.y) { drawPlayer(G.p); playerDrawn = true; }
    drawEnemy(e);
  }
  if (!playerDrawn) drawPlayer(G.p);
  for (const b of G.projs) if (b.owner === 'p') drawProj(b);
  drawParts(false);

  // ── 조명 ──
  const lw = lc.width, lh = lc.height, hs = 0.5;
  lctx.globalCompositeOperation = 'source-over';
  lctx.fillStyle = `rgba(2,2,6,${B.dark})`;
  lctx.fillRect(0, 0, lw, lh);
  lctx.globalCompositeOperation = 'destination-out';
  const light = (x, y, r, a = 1) => {
    const [px, py] = toS(x, y), rr = r * z;
    if (px + rr < 0 || py + rr < 0 || px - rr > W || py - rr > H) return;
    lctx.globalAlpha = a;
    lctx.drawImage(spr, (px - rr) * hs, (py - rr) * hs, rr * 2 * hs, rr * 2 * hs);
  };
  const p = G.p, fl = 1 + Math.sin(G.time * 9) * 0.02 + Math.sin(G.time * 23) * 0.015;
  light(p.x, p.y, p.st.light * TS * 1.15 * fl, 1);
  light(p.x, p.y, p.st.light * TS * 0.6, 1);
  for (const l of L.lights) if (seen(l.x, l.y)) light(l.x, l.y, l.r * TS * (1 + Math.sin(G.time * 7 + l.x) * 0.04), 0.85);
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
    const i = ty * L.w + tx;
    if (!L.vis[i]) continue;
    const t = L.tiles[i];
    if (t === TILE.LAVA && (L.noise[i] & 3) === 0) light(tx * TS + 16, ty * TS + 16, 70, 0.5);
    if (t === TILE.STAIRS) light(tx * TS + 16, ty * TS + 16, 110, 0.8);
  }
  for (const b of G.projs) light(b.x, b.y, b.owner === 'e' ? 34 : 46, 0.5);
  for (const q of G.parts) if (q.kind === 'flash') light(q.x, q.y, q.r * 2, q.life / q.max);
  for (const o of G.props) if ((o.kind === 'shrine' && !o.used) || o.kind === 'shop' || o.kind === 'lore') light(o.x, o.y, 90, 0.6);
  for (const k of G.pickups) if (k.kind === 'item') light(k.x, k.y, 40, 0.6);
  if (G.boss) light(G.boss.x, G.boss.y, 120, 0.6);
  lctx.globalAlpha = 1;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(lc, 0, 0, cv.width, cv.height);

  // ── 따뜻한 빛 (가산 합성) ──
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.globalCompositeOperation = 'lighter';
  const glow = (x, y, r, a) => { const [px, py] = toS(x, y), rr = r * z; ctx.globalAlpha = a; ctx.drawImage(warm, px - rr, py - rr, rr * 2, rr * 2); };
  glow(p.x + Math.cos(p.aim + 1.6) * 9, p.y + Math.sin(p.aim + 1.6) * 9, 60 * fl, 0.22);
  for (const l of L.lights) if (vis(l.x, l.y)) glow(l.x, l.y - 6, 70, 0.3 + Math.sin(G.time * 11 + l.y) * 0.05);
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
    const i = ty * L.w + tx;
    if (L.vis[i] && L.tiles[i] === TILE.LAVA && (L.noise[i] & 1)) glow(tx * TS + 16, ty * TS + 16, 40, 0.18);
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';

  // ── 조명 위에 그릴 것: 경고 장판, 적 탄환, 글자 ──
  ctx.setTransform(dpr * z, 0, 0, dpr * z, dpr * ox, dpr * oy);
  for (const zn of G.zones) if (zn.kind === 'tele') drawZone(zn);
  for (const e of ents) if (e.state === 'wind' && (e.ai === 'charger' || e.boss)) drawChargeLine(e);
  for (const b of G.projs) if (b.owner === 'e') drawProj(b);
  drawParts(true);
  for (const t of G.texts) {
    ctx.globalAlpha = Math.min(1, t.life * 2.5);
    ctx.font = `bold ${t.size}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.8)';
    ctx.strokeText(t.text, t.x, t.y);
    ctx.fillStyle = t.color;
    ctx.fillText(t.text, t.x, t.y);
  }
  ctx.globalAlpha = 1;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (G.bigMap) drawBigMap();
}

// ───────────────────────── 타일 ─────────────────────────
function drawTiles(L, B, x0, y0, x1, y1) {
  const t0 = G.time, up = t0 % 2.4 < 0.9;
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
    const i = ty * L.w + tx;
    if (!L.seen[i]) continue;
    const t = L.tiles[i], n = L.noise[i], px = tx * TS, py = ty * TS;
    const floor = () => {
      ctx.fillStyle = n & 1 ? B.floor : B.floor2;
      ctx.fillRect(px, py, TS + 0.5, TS + 0.5);
      if (n < 26) { ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(px + (n % 9) + 6, py + 8); ctx.lineTo(px + 16, py + 18); ctx.lineTo(px + 22, py + 16 + (n % 7)); ctx.stroke(); }
      else if (n > 238) { ctx.fillStyle = 'rgba(255,255,255,0.05)'; ctx.fillRect(px + (n % 20) + 4, py + (n % 13) + 8, 5, 4); }
    };
    switch (t) {
      case TILE.FLOOR: floor(); break;
      case TILE.RUBBLE:
        floor();
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        for (let k = 0; k < 3; k++) ctx.fillRect(px + ((n * (k + 3)) % 24) + 3, py + ((n * (k + 7)) % 22) + 4, 5, 4);
        ctx.fillStyle = B.wallTop;
        for (let k = 0; k < 3; k++) ctx.fillRect(px + ((n * (k + 3)) % 24) + 3, py + ((n * (k + 7)) % 22) + 3, 4, 3);
        break;
      case TILE.GRASS:
        ctx.fillStyle = B.grass; ctx.fillRect(px, py, TS + 0.5, TS + 0.5);
        ctx.strokeStyle = 'rgba(160,220,140,0.25)'; ctx.lineWidth = 1.2; ctx.beginPath();
        for (let k = 0; k < 4; k++) { const gx = px + ((n * (k + 1) * 7) % 28) + 2, gy = py + ((n * (k + 3) * 5) % 24) + 6; ctx.moveTo(gx, gy); ctx.lineTo(gx + Math.sin(t0 * 2 + gx) * 2, gy - 6); }
        ctx.stroke();
        break;
      case TILE.CARPET:
        ctx.fillStyle = '#4c2430'; ctx.fillRect(px, py, TS + 0.5, TS + 0.5);
        ctx.strokeStyle = 'rgba(230,180,90,0.35)'; ctx.lineWidth = 1.5; ctx.strokeRect(px + 3, py + 3, TS - 6, TS - 6);
        break;
      case TILE.WATER: {
        ctx.fillStyle = B.water; ctx.fillRect(px, py, TS + 0.5, TS + 0.5);
        ctx.strokeStyle = 'rgba(200,230,255,0.18)'; ctx.lineWidth = 1.5; ctx.beginPath();
        const w = Math.sin(t0 * 2 + tx * 0.9 + ty * 0.6) * 4;
        ctx.moveTo(px + 4, py + 12 + w); ctx.quadraticCurveTo(px + 16, py + 6 + w, px + 28, py + 12 + w); ctx.stroke();
        break;
      }
      case TILE.LAVA: {
        const pulse = Math.sin(t0 * 2.5 + n) * 0.5 + 0.5;
        ctx.fillStyle = `rgb(${180 + pulse * 40},${50 + pulse * 30},20)`; ctx.fillRect(px, py, TS + 0.5, TS + 0.5);
        ctx.fillStyle = `rgba(255,${180 + pulse * 60},80,0.7)`;
        const bx = px + ((n * 7) % 22) + 5, by = py + ((n * 13) % 22) + 5, br = 2 + ((t0 * 2 + n) % 3);
        ctx.beginPath(); ctx.arc(bx, by, br, 0, TAU); ctx.fill();
        break;
      }
      case TILE.PIT: {
        ctx.fillStyle = '#050508'; ctx.fillRect(px, py, TS + 0.5, TS + 0.5);
        if (L.get(tx, ty - 1) !== TILE.PIT) { ctx.fillStyle = B.wall; ctx.fillRect(px, py, TS + 0.5, 8); ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.fillRect(px, py + 8, TS + 0.5, 4); }
        if ((n & 15) === 3) { ctx.fillStyle = 'rgba(200,180,255,0.5)'; ctx.fillRect(px + (n % 24) + 4, py + 18, 1.5, 1.5); }
        break;
      }
      case TILE.SPIKES:
        floor();
        ctx.fillStyle = up ? '#c9c9d2' : 'rgba(0,0,0,0.35)';
        for (let k = 0; k < 4; k++) {
          const sx2 = px + 6 + (k % 2) * 14, sy2 = py + 8 + Math.floor(k / 2) * 14;
          if (up) { ctx.beginPath(); ctx.moveTo(sx2 - 4, sy2 + 5); ctx.lineTo(sx2, sy2 - 5); ctx.lineTo(sx2 + 4, sy2 + 5); ctx.fill(); }
          else ctx.fillRect(sx2 - 2, sy2 - 1, 4, 3);
        }
        break;
      case TILE.WALL: {
        const below = L.get(tx, ty + 1);
        ctx.fillStyle = B.wallTop; ctx.fillRect(px, py, TS + 0.5, TS + 0.5);
        ctx.fillStyle = 'rgba(0,0,0,0.18)';
        ctx.fillRect(px, py + 15, TS + 0.5, 1.5); ctx.fillRect(px + (ty & 1 ? 8 : 22), py, 1.5, 15); ctx.fillRect(px + (ty & 1 ? 22 : 8), py + 16, 1.5, 16);
        if (L.get(tx, ty - 1) !== TILE.WALL) { ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(px, py, TS + 0.5, 2); }
        if (below !== TILE.WALL && below !== TILE.VOID) {
          ctx.fillStyle = B.wall; ctx.fillRect(px, py + 14, TS + 0.5, TS - 13.5);
          ctx.fillStyle = 'rgba(0,0,0,0.25)';
          ctx.fillRect(px, py + 14, TS + 0.5, 2);
          if (n & 1) ctx.fillRect(px + 15, py + 16, 2, TS - 16); else ctx.fillRect(px + 7, py + 16, 2, TS - 16);
          ctx.fillRect(px, py + 23, TS + 0.5, 1.5);
        } else if (n < 40) { ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fillRect(px + 4, py + 4, 10, 8); }
        break;
      }
      case TILE.PILLAR:
        floor();
        ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(px + 16, py + 27, 12, 5, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = B.wall; ctx.fillRect(px + 6, py + 6, 20, 21);
        ctx.fillStyle = B.wallTop; ctx.fillRect(px + 4, py + 1, 24, 9);
        ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fillRect(px + 8, py + 10, 4, 16);
        break;
      case TILE.BRAZIER: {
        floor();
        ctx.fillStyle = '#2a2420'; ctx.fillRect(px + 12, py + 16, 8, 12);
        ctx.fillStyle = '#4a3a2e'; ctx.beginPath(); ctx.ellipse(px + 16, py + 16, 11, 5, 0, 0, TAU); ctx.fill();
        const f = Math.sin(t0 * 14 + n) * 2;
        ctx.fillStyle = '#ff7a2a'; ctx.beginPath(); ctx.moveTo(px + 8, py + 15); ctx.quadraticCurveTo(px + 16, py - 6 + f, px + 24, py + 15); ctx.fill();
        ctx.fillStyle = '#ffd56a'; ctx.beginPath(); ctx.moveTo(px + 12, py + 15); ctx.quadraticCurveTo(px + 16, py + 2 - f, px + 20, py + 15); ctx.fill();
        break;
      }
      case TILE.STAIRS:
        ctx.fillStyle = '#111'; ctx.fillRect(px, py, TS + 0.5, TS + 0.5);
        for (let k = 0; k < 4; k++) { ctx.fillStyle = `rgba(${200 - k * 40},${180 - k * 40},${120 - k * 25},1)`; ctx.fillRect(px + 2 + k * 2, py + 3 + k * 7, TS - 4 - k * 4, 5); }
        ctx.strokeStyle = `rgba(255,220,120,${0.5 + Math.sin(t0 * 4) * 0.3})`; ctx.lineWidth = 2; ctx.strokeRect(px + 1, py + 1, TS - 2, TS - 2);
        break;
    }
    if (!L.vis[i]) { ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(px, py, TS + 0.5, TS + 0.5); }
  }
}

// ───────────────────────── 개체 ─────────────────────────
function shadow(x, y, r) { ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(x, y + r * 0.85, r * 0.95, r * 0.4, 0, 0, TAU); ctx.fill(); }
function poly(n, r, rot = 0, inner = 0) {
  ctx.beginPath();
  const k = inner ? n * 2 : n;
  for (let i = 0; i < k; i++) {
    const a = rot + (i / k) * TAU, rr = inner && i % 2 ? inner : r;
    i ? ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  ctx.closePath();
}
function eyes(r, face, col = '#fff') {
  const ex = Math.cos(face) * r * 0.35, ey = Math.sin(face) * r * 0.25 - r * 0.15;
  for (const s of [-1, 1]) {
    const px = ex + Math.cos(face + Math.PI / 2) * r * 0.3 * s, py = ey + Math.sin(face + Math.PI / 2) * r * 0.2 * s;
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(px, py, r * 0.17, 0, TAU); ctx.fill();
    ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(px + Math.cos(face) * r * 0.06, py + Math.sin(face) * r * 0.06, r * 0.08, 0, TAU); ctx.fill();
  }
}

function drawEnemy(e) {
  const r = e.r, p = G.p;
  shadow(e.x, e.y, r);
  ctx.save();
  ctx.translate(e.x, e.y);
  ctx.globalAlpha = e.alpha ?? 1;
  const bob = e.spd > 0 ? Math.sin(e.anim * 8) * 1.2 : 0;
  ctx.translate(0, bob);
  if (e.elite) { ctx.strokeStyle = `rgba(255,210,80,${0.5 + Math.sin(e.anim * 5) * 0.3})`; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(0, 0, r + 4, 0, TAU); ctx.stroke(); }
  const fuse = e.state === 'fuse' && Math.floor(e.t * 16) % 2 === 0;
  const col = e.flash > 0 || fuse ? '#ffffff' : e.st.freeze > 0 ? '#bfe8ff' : e.color;
  ctx.fillStyle = col;
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = 2;
  const f = e.face;
  let eyed = true;
  switch (e.shape) {
    case 'square': ctx.beginPath(); ctx.roundRect(-r, -r, r * 2, r * 2, r * 0.35); ctx.fill(); ctx.stroke(); break;
    case 'tri': poly(3, r * 1.15, f); ctx.fill(); ctx.stroke(); break;
    case 'diamond': poly(4, r * 1.15, 0); ctx.fill(); ctx.stroke(); break;
    case 'hex': poly(6, r * 1.05, Math.PI / 6); ctx.fill(); ctx.stroke(); break;
    case 'star': poly(5, r * 1.2, e.anim, r * 0.6); ctx.fill(); ctx.stroke(); break;
    case 'blob': {
      ctx.beginPath();
      for (let i = 0; i <= 16; i++) { const a = (i / 16) * TAU, rr = r * (1 + Math.sin(a * 3 + e.anim * 4) * 0.08); i ? ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr * 0.9) : ctx.moveTo(rr, 0); }
      ctx.fill(); ctx.stroke();
      break;
    }
    case 'eye': {
      ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#f4f0e8'; ctx.beginPath(); ctx.arc(0, 0, r * 0.7, 0, TAU); ctx.fill();
      const a = Math.atan2(p.y - e.y, p.x - e.x);
      ctx.fillStyle = e.flash > 0 ? '#fff' : e.color; ctx.beginPath(); ctx.arc(Math.cos(a) * r * 0.3, Math.sin(a) * r * 0.3, r * 0.38, 0, TAU); ctx.fill();
      ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(Math.cos(a) * r * 0.38, Math.sin(a) * r * 0.38, r * 0.18, 0, TAU); ctx.fill();
      eyed = false;
      break;
    }
    case 'skull': {
      ctx.beginPath(); ctx.arc(0, -r * 0.15, r * 0.9, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillRect(-r * 0.5, r * 0.4, r, r * 0.45);
      ctx.fillStyle = '#111';
      ctx.beginPath(); ctx.arc(-r * 0.35, -r * 0.15, r * 0.24, 0, TAU); ctx.arc(r * 0.35, -r * 0.15, r * 0.24, 0, TAU); ctx.fill();
      ctx.fillStyle = e.enraged ? '#ff3a2a' : '#ffcc55';
      ctx.beginPath(); ctx.arc(-r * 0.35, -r * 0.15, r * 0.08, 0, TAU); ctx.arc(r * 0.35, -r * 0.15, r * 0.08, 0, TAU); ctx.fill();
      ctx.fillStyle = '#111'; for (let k = -1; k <= 1; k++) ctx.fillRect(k * r * 0.25 - 1, r * 0.45, 2, r * 0.35);
      eyed = false;
      break;
    }
    case 'bat': {
      const fl = Math.sin(e.anim * 20) * 0.5;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-r * 1.8, -r * (0.6 + fl)); ctx.lineTo(-r * 1.1, r * 0.3); ctx.lineTo(-r * 0.4, r * 0.1);
      ctx.lineTo(r * 0.4, r * 0.1); ctx.lineTo(r * 1.1, r * 0.3); ctx.lineTo(r * 1.8, -r * (0.6 + fl)); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.arc(0, 0, r * 0.7, 0, TAU); ctx.fill(); ctx.stroke();
      break;
    }
    case 'spider': {
      ctx.strokeStyle = col; ctx.lineWidth = 1.6;
      for (let k = 0; k < 8; k++) {
        const s = k < 4 ? -1 : 1, a = ((k % 4) - 1.5) * 0.45 + (s < 0 ? Math.PI : 0), w = Math.sin(e.anim * 14 + k) * 0.15;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a + w) * r * 1.1, Math.sin(a + w) * r * 1.1 - r * 0.3); ctx.lineTo(Math.cos(a + w) * r * 1.6, Math.sin(a + w) * r * 1.6 + r * 0.3); ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, r * 0.85, 0, TAU); ctx.fill(); ctx.stroke();
      break;
    }
    default: ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill(); ctx.stroke();
  }
  if (eyed) eyes(r, f, e.enraged ? '#ffb0a0' : '#fff');
  if (e.shield > 0) { ctx.strokeStyle = 'rgba(150,210,255,0.7)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, r + 3, 0, TAU); ctx.stroke(); }
  if (e.st.chill > 0 || e.st.freeze > 0) { ctx.fillStyle = 'rgba(160,220,255,0.3)'; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill(); }
  if (e.st.poison > 0) { ctx.fillStyle = 'rgba(120,230,90,0.22)'; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill(); }
  ctx.restore();
  if (!e.boss && e.hp < e.maxHp && !e.hidden) {
    const w = Math.max(20, r * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(e.x - w / 2, e.y - r - 10, w, 4);
    ctx.fillStyle = e.elite ? '#ffcc44' : '#ff5a5a'; ctx.fillRect(e.x - w / 2, e.y - r - 10, (w * Math.max(0, e.hp)) / e.maxHp, 4);
  }
}

function drawChargeLine(e) {
  const a = e.ca ?? e.face, len = e.boss ? 420 : 300;
  ctx.save();
  ctx.translate(e.x, e.y); ctx.rotate(a);
  ctx.fillStyle = `rgba(255,60,40,${0.18 + Math.sin(G.time * 20) * 0.08})`;
  ctx.fillRect(0, -e.r, len, e.r * 2);
  ctx.strokeStyle = 'rgba(255,90,70,0.6)'; ctx.lineWidth = 1.5; ctx.strokeRect(0, -e.r, len, e.r * 2);
  ctx.restore();
}

function drawPlayer(p) {
  const c = CLASSES[p.cls];
  if (p.inv > 0 && p.dashing <= 0 && Math.floor(G.time * 20) % 2 === 0) return;
  shadow(p.x, p.y, p.r);
  const bob = p.moving ? Math.abs(Math.sin(p.walk * 3)) * 2 : 0;
  ctx.save();
  ctx.translate(p.x, p.y - bob);
  // 망토
  ctx.fillStyle = '#2a2230';
  ctx.beginPath(); ctx.arc(-Math.cos(p.aim) * 3, -Math.sin(p.aim) * 3 + 2, p.r + 1, 0, TAU); ctx.fill();
  // 몸
  ctx.fillStyle = c.color; ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(0, 0, p.r, 0, TAU); ctx.fill(); ctx.stroke();
  // 무기
  ctx.save(); ctx.rotate(p.aim);
  const atk = Math.max(0, p.atkT * p.st.atkSpd);
  switch (c.attack) {
    case 'slash': ctx.fillStyle = '#e8e8f0'; ctx.fillRect(p.r - 2, -2 + atk * 6, 18, 4); ctx.fillStyle = '#8a6a3a'; ctx.fillRect(p.r - 6, -3 + atk * 6, 5, 6); break;
    case 'arrow': ctx.strokeStyle = '#a07a4a'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(p.r - 4, 0, 11, -1.2, 1.2); ctx.stroke(); ctx.strokeStyle = '#ddd'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(p.r - 4 + Math.cos(-1.2) * 11 - atk * 5, Math.sin(-1.2) * 11); ctx.lineTo(p.r - 4 + Math.cos(1.2) * 11 - atk * 5, Math.sin(1.2) * 11); ctx.stroke(); break;
    case 'orb': ctx.strokeStyle = '#7a5a3a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(p.r - 4, 6); ctx.lineTo(p.r + 14, 6); ctx.stroke(); ctx.fillStyle = '#9fd0ff'; ctx.beginPath(); ctx.arc(p.r + 15, 6, 4 + Math.sin(G.time * 6), 0, TAU); ctx.fill(); break;
    case 'flask': ctx.fillStyle = '#d98cff'; ctx.beginPath(); ctx.arc(p.r + 4, 4, 5, 0, TAU); ctx.fill(); ctx.fillStyle = '#ddd'; ctx.fillRect(p.r + 2, -3, 4, 4); break;
  }
  ctx.restore();
  eyes(p.r, p.aim);
  // 등불
  const lx = Math.cos(p.aim + 1.6) * 10, ly = Math.sin(p.aim + 1.6) * 10 + 2;
  ctx.fillStyle = '#3a2a1a'; ctx.fillRect(lx - 3, ly - 4, 6, 8);
  ctx.fillStyle = '#ffd56a'; ctx.fillRect(lx - 2, ly - 2, 4, 4);
  ctx.restore();
  if (p.shield > 0) { ctx.strokeStyle = 'rgba(140,210,255,0.8)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p.x, p.y, p.r + 5, 0, TAU); ctx.stroke(); }
  if (p.fx.orbit) {
    const n = p.fx.orbit.pw;
    for (let i = 0; i < n; i++) {
      const a = p.orbA + (i / n) * TAU, x = p.x + Math.cos(a) * 56, y = p.y + Math.sin(a) * 56;
      ctx.save(); ctx.translate(x, y); ctx.rotate(a * 3);
      ctx.fillStyle = '#e8f0ff'; poly(4, 9, 0, 3); ctx.fill();
      ctx.restore();
    }
  }
}

function drawAlly(a) {
  shadow(a.x, a.y, a.r);
  ctx.save(); ctx.translate(a.x, a.y);
  ctx.fillStyle = '#5a3a6a'; ctx.fillRect(-9, -4, 18, 12);
  ctx.rotate(a.aim || 0);
  ctx.fillStyle = '#d98cff'; ctx.fillRect(0, -3, 14, 6);
  ctx.beginPath(); ctx.arc(0, 0, 7, 0, TAU); ctx.fill();
  ctx.restore();
  ctx.fillStyle = 'rgba(217,140,255,0.6)'; ctx.fillRect(a.x - 10, a.y + 12, 20 * Math.min(1, a.life / 8), 2);
}

function drawProp(o, B) {
  ctx.save(); ctx.translate(o.x, o.y);
  switch (o.kind) {
    case 'chest':
      shadow(0, 0, 12);
      ctx.fillStyle = o.tier ? '#c99a3a' : '#7a5230'; ctx.fillRect(-12, -8, 24, 16);
      ctx.fillStyle = o.tier ? '#ffd56a' : '#a07040'; ctx.fillRect(-12, -10, 24, 6);
      ctx.fillStyle = '#ffd56a'; ctx.fillRect(-2, -4, 4, 5);
      ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 1.5; ctx.strokeRect(-12, -10, 24, 18);
      break;
    case 'barrel':
      shadow(0, 0, 11);
      ctx.fillStyle = o.flash > 0 ? '#fff' : o.xpl ? '#a8322a' : '#7a5a3a';
      ctx.beginPath(); ctx.ellipse(0, 0, 10, 12, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(-10, -6, 20, 2); ctx.fillRect(-10, 4, 20, 2);
      if (o.xpl) { ctx.fillStyle = '#ffd56a'; ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('!', 0, 4); }
      break;
    case 'shrine': {
      shadow(0, 0, 14);
      ctx.fillStyle = B.wallTop; ctx.fillRect(-10, -6, 20, 16);
      ctx.fillStyle = B.wall; ctx.fillRect(-13, 8, 26, 5);
      const c = o.used ? '#555' : `hsl(${(G.time * 60) % 360},80%,75%)`;
      ctx.fillStyle = c; ctx.beginPath(); ctx.arc(0, -14 + Math.sin(G.time * 2) * 2, 6, 0, TAU); ctx.fill();
      break;
    }
    case 'shop':
      shadow(0, 0, 13);
      ctx.fillStyle = '#5a4a6a'; ctx.beginPath(); ctx.arc(0, 0, 13, 0, TAU); ctx.fill();
      ctx.fillStyle = '#e8c870'; ctx.beginPath(); ctx.moveTo(-14, -6); ctx.lineTo(0, -24); ctx.lineTo(14, -6); ctx.fill();
      ctx.fillStyle = '#ffd56a'; ctx.beginPath(); ctx.arc(-4, -2, 2, 0, TAU); ctx.arc(4, -2, 2, 0, TAU); ctx.fill();
      ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#ffd56a'; ctx.fillText('상점', 0, -28);
      break;
    case 'lore':
      ctx.fillStyle = '#3a2a20'; ctx.fillRect(-10, 0, 20, 10);
      ctx.fillStyle = '#e8dcc0'; ctx.fillRect(-11, -6 + Math.sin(G.time * 2) * 1.5, 22, 8);
      ctx.fillStyle = '#8a6a4a'; ctx.fillRect(-1, -6 + Math.sin(G.time * 2) * 1.5, 2, 8);
      break;
  }
  ctx.restore();
}

function drawPickup(k) {
  const bob = Math.sin(G.time * 5 + k.x) * 2;
  switch (k.kind) {
    case 'gold': ctx.fillStyle = '#ffd54a'; ctx.beginPath(); ctx.arc(k.x, k.y + bob, 4, 0, TAU); ctx.fill(); ctx.fillStyle = '#fff3a0'; ctx.fillRect(k.x - 1, k.y + bob - 2, 2, 2); break;
    case 'xp': ctx.fillStyle = '#7ae0ff'; ctx.save(); ctx.translate(k.x, k.y + bob); poly(4, 4.5, G.time * 3); ctx.fill(); ctx.restore(); break;
    case 'heart': ctx.fillStyle = '#ff5a7a'; ctx.font = '14px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('♥', k.x, k.y + bob + 5); break;
    case 'potion': ctx.fillStyle = '#ff5a7a'; ctx.beginPath(); ctx.arc(k.x, k.y + bob + 2, 5, 0, TAU); ctx.fill(); ctx.fillStyle = '#ddd'; ctx.fillRect(k.x - 2, k.y + bob - 6, 4, 4); break;
    case 'item': {
      const it = ITEM.get(k.item), col = RARITY[it.rarity].color;
      ctx.strokeStyle = col; ctx.lineWidth = 2;
      ctx.globalAlpha = 0.4 + Math.sin(G.time * 4) * 0.2;
      ctx.beginPath(); ctx.moveTo(k.x, k.y - 40); ctx.lineTo(k.x, k.y); ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = col;
      ctx.save(); ctx.translate(k.x, k.y + bob); ctx.rotate(Math.PI / 4); ctx.fillRect(-6, -6, 12, 12); ctx.restore();
      ctx.fillStyle = '#fff'; ctx.font = '9px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(it.slot === 'weapon' ? '⚔' : it.slot === 'armor' ? '⛨' : '◆', k.x, k.y + bob + 3);
      break;
    }
  }
}

function drawProj(b) {
  ctx.save();
  ctx.translate(b.x, b.y);
  const a = Math.atan2(b.vy, b.vx);
  switch (b.kind) {
    case 'arrow': ctx.rotate(a); ctx.strokeStyle = b.color; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-12, 0); ctx.lineTo(4, 0); ctx.stroke(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(6, 0); ctx.lineTo(1, -3); ctx.lineTo(1, 3); ctx.fill(); break;
    case 'wave': ctx.rotate(a); ctx.strokeStyle = b.color; ctx.lineWidth = 3; ctx.globalAlpha = Math.min(1, b.life * 3); ctx.beginPath(); ctx.arc(-6, 0, 12, -1.1, 1.1); ctx.stroke(); break;
    case 'flask': {
      const t = 1 - b.life / b.T, h = Math.sin(t * Math.PI) * 30;
      ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(0, 4, 5, 2, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = b.color; ctx.beginPath(); ctx.arc(0, -h, 6, 0, TAU); ctx.fill();
      ctx.fillStyle = '#eee'; ctx.fillRect(-2, -h - 9, 4, 4);
      break;
    }
    case 'blade': ctx.rotate(G.time * 20); ctx.fillStyle = b.color; poly(4, 7, 0, 2.5); ctx.fill(); break;
    default:
      ctx.fillStyle = b.color; ctx.beginPath(); ctx.arc(0, 0, b.r + 1.5, 0, TAU); ctx.fill();
      ctx.fillStyle = b.owner === 'e' ? 'rgba(255,255,255,0.85)' : '#fff'; ctx.beginPath(); ctx.arc(0, 0, b.r * 0.5, 0, TAU); ctx.fill();
      if (b.owner === 'e') { ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(0, 0, b.r + 1.5, 0, TAU); ctx.stroke(); }
  }
  ctx.restore();
}

function drawZone(z) {
  const k = z.t / z.T;
  if (z.kind === 'tele') {
    ctx.fillStyle = hexA(z.color, 0.12 + k * 0.18);
    ctx.beginPath(); ctx.arc(z.x, z.y, z.r, 0, TAU); ctx.fill();
    ctx.fillStyle = hexA(z.color, 0.35);
    ctx.beginPath(); ctx.arc(z.x, z.y, z.r * k, 0, TAU); ctx.fill();
    ctx.strokeStyle = hexA(z.color, 0.8); ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(z.x, z.y, z.r, 0, TAU); ctx.stroke();
  } else {
    ctx.fillStyle = z.kind === 'fire' ? `rgba(255,120,40,${0.3 * (1 - k * 0.5)})` : `rgba(120,220,80,${0.28 * (1 - k * 0.5)})`;
    ctx.beginPath(); ctx.arc(z.x, z.y, z.r, 0, TAU); ctx.fill();
  }
}
const hexCache = {};
function hexA(c, a) {
  if (c.startsWith('#')) {
    const v = hexCache[c] || (hexCache[c] = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)));
    return `rgba(${v[0]},${v[1]},${v[2]},${a})`;
  }
  return c;
}

function drawParts(top) {
  for (const q of G.parts) {
    const k = q.life / q.max;
    const isTop = q.kind === 'ring' || q.kind === 'slash' || q.kind === 'bolt';
    if (isTop !== top) continue;
    ctx.globalAlpha = Math.max(0, Math.min(1, k * 1.5));
    switch (q.kind) {
      case 'dot': ctx.fillStyle = q.color; ctx.fillRect(q.x - q.size / 2, q.y - q.size / 2, q.size, q.size); break;
      case 'shard': ctx.fillStyle = q.color; ctx.fillRect(q.x - q.size / 2, q.y - q.size / 4, q.size, q.size / 2); break;
      case 'smoke': ctx.fillStyle = q.color; ctx.beginPath(); ctx.arc(q.x, q.y, q.size * (2 - k), 0, TAU); ctx.fill(); break;
      case 'ring': ctx.strokeStyle = q.color; ctx.lineWidth = 3 * k + 1; ctx.beginPath(); ctx.arc(q.x, q.y, q.r * (1.1 - k * 0.5), 0, TAU); ctx.stroke(); break;
      case 'slash': {
        ctx.strokeStyle = q.color; ctx.lineWidth = 6 * k + 1;
        const sw = q.size >= TAU ? TAU : q.size;
        ctx.beginPath(); ctx.arc(q.x, q.y, q.r * (0.7 + (1 - k) * 0.3), q.a - sw / 2, q.a + sw / 2); ctx.stroke();
        break;
      }
      case 'bolt': {
        ctx.strokeStyle = q.color; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.moveTo(q.x, q.y);
        for (let i = 1; i < 6; i++) { const t = i / 6; ctx.lineTo(q.x + (q.x2 - q.x) * t + (Math.random() - 0.5) * 16, q.y + (q.y2 - q.y) * t + (Math.random() - 0.5) * 16); }
        ctx.lineTo(q.x2, q.y2); ctx.stroke();
        break;
      }
      case 'flash': break;
    }
  }
  ctx.globalAlpha = 1;
}

// ───────────────────────── 미니맵 ─────────────────────────
const MAPC = { [TILE.WALL]: [110, 105, 125], [TILE.FLOOR]: [52, 50, 60], [TILE.RUBBLE]: [52, 50, 60], [TILE.GRASS]: [50, 75, 50], [TILE.CARPET]: [90, 40, 50],
  [TILE.WATER]: [40, 80, 130], [TILE.LAVA]: [220, 90, 30], [TILE.SPIKES]: [90, 90, 100], [TILE.PIT]: [8, 8, 12], [TILE.PILLAR]: [110, 105, 125], [TILE.BRAZIER]: [255, 170, 60], [TILE.STAIRS]: [255, 220, 100] };
function buildMap() {
  const L = G.L;
  if (mapCv.width !== L.w || mapCv.height !== L.h) { mapCv.width = L.w; mapCv.height = L.h; mapImg = mapCtx.createImageData(L.w, L.h); }
  const d = mapImg.data;
  for (let i = 0; i < L.tiles.length; i++) {
    const c = L.seen[i] ? MAPC[L.tiles[i]] : null;
    const o = i * 4;
    if (c) { d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255; } else d[o + 3] = 0;
  }
  mapCtx.putImageData(mapImg, 0, 0);
}
export function drawMini(dt) {
  if (!G.L) return;
  if ((miniT -= dt) > 0) return;
  miniT = 0.2;
  buildMap();
  const L = G.L, s = mini.width, p = G.p;
  mctx.clearRect(0, 0, s, s);
  const view = 56, scale = s / view;
  const cx = p.x / TS - view / 2, cy = p.y / TS - view / 2;
  mctx.imageSmoothingEnabled = false;
  mctx.drawImage(mapCv, cx, cy, view, view, 0, 0, s, s);
  const dotAt = (x, y, c, r = 2.5) => { mctx.fillStyle = c; mctx.beginPath(); mctx.arc((x / TS - cx) * scale, (y / TS - cy) * scale, r, 0, TAU); mctx.fill(); };
  for (const o of G.props) if (L.seen[Math.floor(o.y / TS) * L.w + Math.floor(o.x / TS)]) dotAt(o.x, o.y, o.kind === 'shop' ? '#ffd54a' : o.kind === 'chest' ? '#e8a040' : o.kind === 'shrine' ? '#fff2b0' : o.kind === 'lore' ? '#e8dcc0' : '#7a5a3a', 2);
  for (const e of G.enemies) if (L.vis[Math.floor(e.y / TS) * L.w + Math.floor(e.x / TS)]) dotAt(e.x, e.y, e.boss ? '#ff3a3a' : '#ff7a6a', e.boss ? 4 : 1.8);
  dotAt(p.x, p.y, '#fff', 3);
}
function drawBigMap() {
  const L = G.L, s = Math.min(W, H) * 0.85, x = (W - s) / 2, y = (H - s) / 2;
  buildMap();
  ctx.fillStyle = 'rgba(0,0,0,0.75)'; ctx.fillRect(0, 0, W, H);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(mapCv, x, y, s, s);
  const sc = s / L.w, p = G.p;
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x + (p.x / TS) * sc, y + (p.y / TS) * sc, 4, 0, TAU); ctx.fill();
  ctx.fillStyle = '#ddd'; ctx.font = '14px system-ui'; ctx.textAlign = 'center'; ctx.fillText('지도 (M 닫기)', W / 2, y - 8);
}
