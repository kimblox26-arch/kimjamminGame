/* 파도 시뮬레이터 - draw.js : 캔버스 2D 그림 (모든 그래픽은 도형으로 직접 그림) */
(function (root) {
'use strict';
const WS = root.WS;
const { S, DX, N, clamp, cell } = WS;
let cv, ctx, W = 0, H = 0, D = 1;
const V = WS.view = { x: 470, y: 5, z: 8 };
const PI = Math.PI;
const sx = x => (x - V.x) * V.z + W / 2;
const sy = y => H / 2 - (y - V.y) * V.z;
WS.sx = sx; WS.sy = sy;
WS.toWorld = (px, py) => ({ x: (px - W / 2) / V.z + V.x, y: (H / 2 - py) / V.z + V.y });
function T(x, y, rot) { ctx.setTransform(D * V.z, 0, 0, -D * V.z, D * sx(x), D * sy(y)); if (rot) ctx.rotate(rot); }
function R0() { ctx.setTransform(D, 0, 0, D, 0, 0); }
function rect(x, y, w, h, c) { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); }
function circ(x, y, r, c) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, 2 * PI); ctx.fill(); }
function line(x0, y0, x1, y1, c, w) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); }
function poly(pts, c) { ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]); ctx.closePath(); ctx.fill(); }
let curP = null;
function text(s, lx, ly, size, col, bold) {          // 현재 로컬 좌표(미터)에 똑바로 선 글자
  const px = size * V.z;
  if (px < 6 || !curP) return;
  const c = Math.cos(curP.r), sn = Math.sin(curP.r);
  const wx = curP.x + lx * c - ly * sn, wy = curP.y + lx * sn + ly * c;
  ctx.setTransform(D, 0, 0, D, D * sx(wx), D * sy(wy)); ctx.rotate(-curP.r);
  ctx.fillStyle = col; ctx.font = (bold ? '700 ' : '600 ') + px.toFixed(1) + 'px sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(s, 0, 0);
  T(curP.x, curP.y, curP.r);
}
function local(x, y, r) { curP = { x, y, r: r || 0 }; T(x, y, r); }
function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const f = v => clamp(Math.round(v * k), 0, 255);
  return 'rgb(' + f(n >> 16) + ',' + f((n >> 8) & 255) + ',' + f(n & 255) + ')';
}

WS.Draw = {
  init(c) { cv = c; ctx = c.getContext('2d'); this.resize(); },
  resize() {
    D = Math.min(window.devicePixelRatio || 1, WS.lowGfx ? 1 : 2);
    W = cv.clientWidth; H = cv.clientHeight;
    cv.width = Math.round(W * D); cv.height = Math.round(H * D);
  },
  size() { return { W, H }; },
  frame() {
    R0();
    sky();
    mountains();
    const xa = V.x - W / 2 / V.z - 20, xb = V.x + W / 2 / V.z + 20;
    pierBack(xa, xb);
    for (const p of WS.props) if (p.x > xa - 15 && p.x < xb + 15 && p.kind !== 'umb') prop(p);
    for (const B of WS.buildings) if (B.x + B.w > xa - 30 && B.x < xb + 30) building(B);
    wires(xa, xb);
    ground(xa, xb);
    for (const p of WS.props) if (p.kind === 'umb' && p.x > xa && p.x < xb) prop(p);
    walls(xa, xb);
    pierFront(xa, xb);
    for (const c of WS.cars) if ((c.st === 'drive' || c.st === 'flee') && c.dir < 0) car(c, 1);
    for (const c of WS.cars) if (!((c.st === 'drive' || c.st === 'flee') && c.dir < 0)) car(c, 0);
    for (const d of WS.debris) if (d.x > xa - 10 && d.x < xb + 10) debris(d);
    for (const p of WS.people) if (!p.hid && p.x > xa && p.x < xb) person(p);
    water(xa, xb);
    particles(xa, xb);
    rings();
    overlay();
  }
};

/* ---------- 하늘·배경 ---------- */
const CLOUDS = [];
for (let k = 0; k < 9; k++) CLOUDS.push({ x: k * 260 + Math.random() * 120, y: 0.08 + Math.random() * 0.25, s: 0.6 + Math.random() * 0.8 });
function sky() {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#3f8fd0'); g.addColorStop(0.6, '#9fd0ee'); g.addColorStop(1, '#dff0f8');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const sxp = W * 0.82, syp = H * 0.16;
  const sg = ctx.createRadialGradient(sxp, syp, 4, sxp, syp, 90);
  sg.addColorStop(0, 'rgba(255,250,220,0.95)'); sg.addColorStop(0.25, 'rgba(255,240,190,0.5)'); sg.addColorStop(1, 'rgba(255,240,190,0)');
  ctx.fillStyle = sg; ctx.fillRect(sxp - 90, syp - 90, 180, 180);
  circ(sxp, syp, 16, '#fff6d8');
  const span = W + 600;
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  for (const c of CLOUDS) {
    const px = ((c.x - V.x * 0.12 + S.t * 1.2) % span + span) % span - 300, py = c.y * H, s = c.s * 26;
    ctx.beginPath();
    ctx.arc(px, py, s, 0, 2 * PI); ctx.arc(px + s * 1.1, py - s * 0.4, s * 1.2, 0, 2 * PI); ctx.arc(px + s * 2.3, py, s * 0.95, 0, 2 * PI);
    ctx.rect(px, py, s * 2.3, s * 0.9); ctx.fill();
  }
}
function mountains() {
  const hz = sy(0) - (sy(0) - H * 0.55) * 0.55;
  const zf = 0.35 + V.z * 0.08;
  for (const [pf, col, amp, off] of [[0.08, '#a9c3d6', 1, 0], [0.18, '#8fb0c4', 0.7, 900]]) {
    ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(0, H);
    for (let px = 0; px <= W + 8; px += 8) {
      const xm = V.x * pf + off + (px - W / 2) / zf;
      const hm = (70 + 45 * Math.sin(xm / 97) + 28 * Math.sin(xm / 41 + 1) + 12 * Math.sin(xm / 17)) * amp;
      ctx.lineTo(px, hz - hm * zf * 0.6);
    }
    ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  }
}

/* ---------- 지형 ---------- */
function range(xa, xb) {
  const i0 = Math.max(0, cell(xa)), i1 = Math.min(N - 1, cell(xb));
  const st = Math.max(1, Math.floor(1 / (V.z * DX)));
  return [i0, i1, st];
}
function ground(xa, xb) {
  const [i0, i1, st] = range(xa, xb);
  const rock = S.rock, sand = S.sand;
  R0();
  const yb = H + 10;
  // 흙/암반
  const g = ctx.createLinearGradient(0, sy(8), 0, sy(-30));
  g.addColorStop(0, '#8a7258'); g.addColorStop(1, '#4e3e30');
  ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(sx(i0 * DX), yb);
  for (let i = i0; i <= i1; i += st) ctx.lineTo(sx((i + 0.5) * DX), sy(rock[i] + sand[i]));
  ctx.lineTo(sx((i1 + 1) * DX), yb); ctx.closePath(); ctx.fill();
  // 지층 무늬
  ctx.strokeStyle = 'rgba(40,28,18,0.18)'; ctx.lineWidth = 1;
  for (const off of [2.5, 6, 11]) {
    ctx.beginPath();
    for (let i = i0; i <= i1; i += st) { const y = sy(rock[i] + sand[i] - off - Math.sin(i * 0.013) * 0.6); i === i0 ? ctx.moveTo(sx(i * DX), y) : ctx.lineTo(sx(i * DX), y); }
    ctx.stroke();
  }
  // 모래층
  const ia = i0, ib = Math.min(i1, cell(620));
  if (ib > ia) {
    ctx.fillStyle = '#e8cf95'; ctx.beginPath();
    let started = false;
    for (let i = ia; i <= ib; i += st) { if (sand[i] < 0.005 && !started) continue; const y = sy(rock[i] + sand[i]); if (!started) { ctx.moveTo(sx(i * DX), y); started = true; } else ctx.lineTo(sx((i + 0.5) * DX), y); }
    for (let i = ib; i >= ia; i -= st) ctx.lineTo(sx((i + 0.5) * DX), sy(rock[i] + Math.min(sand[i], 0)));
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(160,120,60,0.35)';
    if (V.z > 4) for (let i = ia; i <= ib; i += 3) if (sand[i] > 0.15) { const x = sx((i + 0.5) * DX), y0 = sy(rock[i] + sand[i]), y1 = sy(rock[i]); for (let k = 0; k < 2; k++) ctx.fillRect(x + ((i * 7 + k * 13) % 5) - 2, y0 + (y1 - y0) * ((i * 31 + k * 17) % 97) / 97, 1.5, 1.5); }
  }
  // 포장도로 / 잔디
  const pa = Math.max(i0, cell(506)), pb = Math.min(i1, cell(1650));
  if (pb > pa) {
    const th = Math.max(0.35 * V.z, 2);
    ctx.fillStyle = '#5d6166'; ctx.beginPath();
    for (let i = pa; i <= pb; i += st) { const x = sx(i * DX), y = sy(rock[i] + sand[i]); i === pa ? ctx.moveTo(x, y) : ctx.lineTo(x, y); }
    for (let i = pb; i >= pa; i -= st) ctx.lineTo(sx(i * DX), sy(rock[i] + sand[i]) + th);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#a7adb3'; ctx.lineWidth = Math.max(1, 0.08 * V.z); ctx.beginPath();
    for (let i = pa; i <= pb; i += st) { const x = sx(i * DX), y = sy(rock[i] + sand[i]); i === pa ? ctx.moveTo(x, y) : ctx.lineTo(x, y); }
    ctx.stroke();
    if (V.z > 3) { const x = sx(WS.X.road), y = sy(WS.ground(cell(WS.X.road))); rect(x - 1, y - 0.15 * V.z, 2, 0.5 * V.z, '#d9d9d9'); }
  }
  const ga = Math.max(i0, cell(1650));
  if (i1 > ga) {
    const th = Math.max(0.4 * V.z, 2);
    ctx.fillStyle = '#6fae4f'; ctx.beginPath();
    for (let i = ga; i <= i1; i += st) { const x = sx(i * DX), y = sy(rock[i] + sand[i]); i === ga ? ctx.moveTo(x, y) : ctx.lineTo(x, y); }
    for (let i = i1; i >= ga; i -= st) ctx.lineTo(sx(i * DX), sy(rock[i] + sand[i]) + th);
    ctx.closePath(); ctx.fill();
  }
}

/* ---------- 물 ---------- */
let wgrad = null, wgKey = '';
function water(xa, xb) {
  const [i0, i1, st] = range(xa, xb);
  const h = S.h, b = S.b, foam = S.foam, sed = S.sed, mud = S.mud;
  R0();
  const key = sy(3).toFixed(0) + ',' + sy(-18).toFixed(0);
  if (key !== wgKey) {
    wgKey = key; wgrad = ctx.createLinearGradient(0, sy(3), 0, sy(-18));
    wgrad.addColorStop(0, 'rgba(110,200,235,0.70)'); wgrad.addColorStop(0.25, 'rgba(45,140,200,0.80)'); wgrad.addColorStop(1, 'rgba(10,45,95,0.95)');
  }
  const smooth = V.z > 10;
  let i = i0;
  while (i <= i1) {
    while (i <= i1 && h[i] < 0.004) i += st;
    if (i > i1) break;
    const a = i;
    while (i <= i1 && h[i] >= 0.004) i += st;
    const e = Math.min(i - st, i1);
    // 수면
    ctx.beginPath();
    const xs = sx(a * DX);
    ctx.moveTo(xs, sy(b[a]));
    let px = xs, py = sy(b[a] + h[a]);
    ctx.lineTo(px, py);
    for (let k = a; k <= e; k += st) {
      const x = sx((k + 0.5) * DX), y = sy(b[k] + h[k]);
      if (smooth) ctx.quadraticCurveTo(px, py, (px + x) / 2, (py + y) / 2); else ctx.lineTo(x, y);
      px = x; py = y;
    }
    const xe = sx((e + 1) * DX);
    ctx.lineTo(xe, py); ctx.lineTo(xe, sy(b[e]));
    for (let k = e; k >= a; k -= st) ctx.lineTo(sx((k + 0.5) * DX), sy(b[k]));
    ctx.closePath();
    ctx.fillStyle = wgrad; ctx.fill();
    // 흙탕물 (부유사·진흙 농도)
    if (e - a > 2) {
      let any = false;
      const tg = ctx.createLinearGradient(xs, 0, xe, 0);
      const steps = Math.min(24, Math.max(2, Math.ceil((e - a) / 20)));
      for (let s = 0; s <= steps; s++) {
        const k = Math.min(e, a + Math.round((e - a) * s / steps));
        const c = (sed[k] * 6 + mud[k] * 4) / Math.max(h[k], 0.05);
        const al = clamp(c * 2.2, 0, 0.6);
        if (al > 0.03) any = true;
        tg.addColorStop(s / steps, 'rgba(122,96,62,' + al.toFixed(3) + ')');
      }
      if (any) { ctx.fillStyle = tg; ctx.fill(); }
    }
    // 수면선
    ctx.strokeStyle = 'rgba(230,250,255,0.75)'; ctx.lineWidth = Math.max(1, Math.min(2.5, V.z * 0.12));
    ctx.beginPath();
    for (let k = a; k <= e; k += st) { const x = sx((k + 0.5) * DX), y = sy(b[k] + h[k]); k === a ? ctx.moveTo(x, y) : ctx.lineTo(x, y); }
    ctx.stroke();
    // 거품
    ctx.lineCap = 'round';
    for (let bucket = 0; bucket < 3; bucket++) {
      const lo = [0.1, 0.35, 0.7][bucket], hi = [0.35, 0.7, 9][bucket];
      ctx.strokeStyle = ['rgba(255,255,255,0.45)', 'rgba(255,255,255,0.7)', 'rgba(255,255,255,0.92)'][bucket];
      ctx.lineWidth = Math.max(1.5, Math.min(7, V.z * [0.2, 0.3, 0.42][bucket]));
      ctx.beginPath();
      let open = false;
      for (let k = a; k <= e; k += st) {
        const f = foam[k];
        if (f >= lo && f < hi) {
          const x = sx((k + 0.5) * DX), y = sy(b[k] + h[k]) + ctx.lineWidth * 0.3;
          if (!open) { ctx.moveTo(x, y); open = true; } else ctx.lineTo(x, y);
        } else open = false;
      }
      ctx.stroke();
    }
    ctx.lineCap = 'butt';
  }
}

/* ---------- 입자 ---------- */
function particles(xa, xb) {
  R0();
  const z = V.z;
  const P = WS.P;
  ctx.fillStyle = 'rgba(225,245,255,0.9)';
  ctx.beginPath();
  const r = Math.max(1.1, 0.09 * z);
  for (let j = 0; j < P.n; j++) {
    const x = P.x[j]; if (x < xa || x > xb) continue;
    const px = sx(x), py = sy(P.y[j]);
    ctx.moveTo(px + r, py); ctx.arc(px, py, r, 0, 2 * PI);
  }
  ctx.fill();
  const F = WS.FX;
  for (let pass = 0; pass < 2; pass++) {
    if (pass === 1) ctx.globalCompositeOperation = 'lighter';
    for (let j = 0; j < F.n; j++) {
      const x = F.x[j]; if (x < xa || x > xb) continue;
      const k = F.k[j];
      if ((k === 3) !== (pass === 1)) continue;
      const px = sx(x), py = sy(F.y[j]), a = F.life[j] / F.max[j], s = Math.max(1, F.s[j] * z);
      switch (k) {
        case 0: ctx.fillStyle = 'rgba(240,250,255,' + (0.85 * a).toFixed(2) + ')'; ctx.beginPath(); ctx.arc(px, py, s, 0, 2 * PI); ctx.fill(); break;
        case 5: ctx.fillStyle = 'rgba(220,240,250,' + (0.8 * a).toFixed(2) + ')'; ctx.fillRect(px - s, py - s, 2 * s, 2 * s); break;
        case 1: ctx.strokeStyle = 'rgba(200,235,255,' + (0.9 * Math.min(1, a * 2)).toFixed(2) + ')'; ctx.lineWidth = Math.max(1, s * 0.4); ctx.beginPath(); ctx.moveTo(px - s, py); ctx.lineTo(px + s, py - s * 0.6); ctx.stroke(); break;
        case 2: ctx.fillStyle = 'rgba(170,160,150,' + (0.45 * a).toFixed(2) + ')'; ctx.beginPath(); ctx.arc(px, py, s, 0, 2 * PI); ctx.fill(); break;
        case 3: ctx.fillStyle = 'rgba(255,' + (120 + 100 * a | 0) + ',40,' + (0.7 * a).toFixed(2) + ')'; ctx.beginPath(); ctx.arc(px, py, s, 0, 2 * PI); ctx.fill(); break;
        case 4: ctx.fillStyle = 'rgba(55,55,60,' + (0.4 * a).toFixed(2) + ')'; ctx.beginPath(); ctx.arc(px, py, s, 0, 2 * PI); ctx.fill(); break;
        case 6: ctx.fillStyle = 'rgba(220,190,120,' + a.toFixed(2) + ')'; ctx.fillRect(px - 1, py - 1, 2, 2); break;
      }
    }
  }
  ctx.globalCompositeOperation = 'source-over';
}
function rings() {
  const A = WS.alarm;
  if (!A.rings.length) return;
  R0();
  ctx.lineWidth = 2;
  for (const r of A.rings) {
    const age = S.t - r.t, rad = age * 343 * V.z;
    const al = Math.max(0, 0.5 * (1 - age / 2.2));
    ctx.strokeStyle = 'rgba(255,80,60,' + al.toFixed(2) + ')';
    ctx.beginPath(); ctx.arc(sx(r.x), sy(r.y), rad, 0, 2 * PI); ctx.stroke();
  }
}
function overlay() {
  const o = WS.ui && WS.ui.marker;
  if (o && performance.now() - o.t < 6000) {
    R0();
    const px = sx(o.x);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.setLineDash([4, 4]); ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(px, sy(WS.bed(o.x))); ctx.lineTo(px, sy(WS.surf(o.x) + 3)); ctx.stroke(); ctx.setLineDash([]);
    circ(px, sy(WS.surf(o.x)), 4, '#ffeb3b');
  }
  const g = WS.ui && WS.ui.ghost;
  if (g && WS.WT[g.tool]) {
    const def = WS.WT[g.tool], x0 = Math.round((g.x - def.w / 2) / DX) * DX;
    R0(); ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1;
    const gy = WS.ground(cell(g.x));
    ctx.fillRect(sx(x0), sy(gy + def.step), def.w * V.z, def.step * V.z); ctx.strokeRect(sx(x0), sy(gy + def.step), def.w * V.z, def.step * V.z);
  }
}

/* ---------- 구조물(방파벽) ---------- */
function walls(xa, xb) {
  for (const w of WS.walls) {
    if (w.x1 < xa - 10 || w.x0 > xb + 10 || w.st === 'gone') continue;
    const wid = w.x1 - w.x0;
    if (w.type === 'concrete') {
      let px = w.x0, rot = 0;
      if (w.st !== 'up') { px = w.dir > 0 ? w.x1 : w.x0; rot = -w.dir * w.ang; }
      local(px, w.base, rot);
      const ox = w.st !== 'up' ? (w.dir > 0 ? -wid : 0) : 0;
      rect(ox, 0, wid, w.ht, '#a8abad');
      rect(ox, 0, wid, w.embed, '#8e9193');
      rect(ox, w.ht - 0.2, wid, 0.2, '#c3c6c8');
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      for (let y = w.embed + 1; y < w.ht; y += 1) ctx.fillRect(ox, y, wid, 0.05);
      if (w.sup < 0.8 && w.st === 'up') { line(ox + wid * 0.3, 0.2, ox + wid * 0.6, w.ht * 0.4, '#555', 0.05); line(ox + wid * 0.6, w.ht * 0.4, ox + wid * 0.4, w.ht * 0.7, '#555', 0.05); }
    } else if (w.type === 'bag') {
      local(w.x0, w.base, 0);
      for (let k = 0; k < w.n; k++) {
        const y = k * 0.35, off = (k % 2) * 0.375;
        for (let c = 0; c < 2; c++) {
          const x = off + c * 0.75 - (k % 2 ? 0.375 : 0);
          const x0 = Math.max(0, x), x1 = Math.min(wid, x + 0.72);
          if (x1 - x0 < 0.1) continue;
          ctx.fillStyle = (k + c) % 2 ? '#c9b07a' : '#bda46d';
          ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x0, y, x1 - x0, 0.33, 0.12) : ctx.rect(x0, y, x1 - x0, 0.33); ctx.fill();
          line(x0 + 0.1, y + 0.17, x1 - 0.1, y + 0.17, 'rgba(90,70,40,0.35)', 0.03);
        }
      }
    } else if (w.type === 'tetra') {
      local(w.x0, w.base, 0);
      const layers = w.n, cnt = 3;
      for (let l = 0; l < layers; l++) for (let k = 0; k < cnt - l; k++) {
        const cx = 0.7 + k * 1.3 + l * 0.65, cy = 0.75 + l * 1.25;
        tetrapod(cx, cy, 0.8, (k + l) % 2);
      }
    }
  }
}
function tetrapod(cx, cy, s, alt) {
  const c = alt ? '#b9bcbe' : '#a9acae';
  ctx.strokeStyle = c; ctx.lineCap = 'round'; ctx.lineWidth = s * 0.42;
  ctx.beginPath();
  for (const a of [PI / 2, PI / 2 + 2.1, PI / 2 - 2.1]) { ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * s * 0.75, cy + Math.sin(a) * s * 0.75); }
  ctx.stroke();
  circ(cx, cy, s * 0.3, shade('#9fa2a4', 1));
  ctx.lineCap = 'butt';
}

/* ---------- 부두·등대 ---------- */
function pierBack(xa, xb) {
  const pr = WS.pier; if (!pr || pr.x1 < xa || pr.x0 > xb) return;
  local(0, 0, 0);
  for (let x = pr.x0 + 2; x < pr.x1; x += 6) {
    const sec = pr.secs.find(s => x >= s.x0 && x <= s.x1);
    const g = WS.ground(cell(x));
    rect(x - 0.18, g - 1, 0.36, (sec && sec.st === 'ok' ? pr.deck : 2) - g + 1, '#6b5240');
  }
  // 등대
  const lx = 334, by = pr.deck;
  poly([lx - 2, by, lx + 2, by, lx + 1.3, by + 15, lx - 1.3, by + 15], '#f4f4f4');
  for (let k = 0; k < 3; k++) { const y0 = by + 2 + k * 4.5, f = t => 2 - 0.7 * (t - by) / 15; poly([lx - f(y0), y0, lx + f(y0), y0, lx + f(y0 + 2), y0 + 2, lx - f(y0 + 2), y0 + 2], '#d6453b'); }
  rect(lx - 1.6, by + 15, 3.2, 0.4, '#333');
  rect(lx - 1.1, by + 15.4, 2.2, 1.8, 'rgba(255,240,170,0.95)');
  poly([lx - 1.5, by + 17.2, lx + 1.5, by + 17.2, lx, by + 18.6], '#333');
  const a = S.t * 1.3;
  ctx.fillStyle = 'rgba(255,245,190,' + (0.25 + 0.2 * Math.abs(Math.sin(a))).toFixed(2) + ')';
  const dir = Math.cos(a) > 0 ? 1 : -1, len = 14 * Math.abs(Math.cos(a)) + 2;
  poly([lx, by + 16.3, lx + dir * len, by + 17.5, lx + dir * len, by + 15.1], ctx.fillStyle);
}
function pierFront(xa, xb) {
  const pr = WS.pier; if (!pr || pr.x1 < xa || pr.x0 > xb) return;
  local(0, 0, 0);
  for (const s of pr.secs) {
    if (s.st !== 'ok') continue;
    rect(s.x0, pr.deck - 0.35, s.x1 - s.x0, 0.35, '#8a6a4e');
    rect(s.x0, pr.deck - 0.35, s.x1 - s.x0, 0.07, '#6f533c');
    for (let x = s.x0; x < s.x1; x += 2) rect(x, pr.deck, 0.08, 1.0, '#5d4634');
    rect(s.x0, pr.deck + 0.95, s.x1 - s.x0, 0.08, '#5d4634');
  }
}

/* ---------- 소품 ---------- */
const UMB = ['#e53935', '#1e88e5', '#fdd835', '#43a047', '#fb8c00'];
function prop(p) {
  if (p.st === 'gone') return;
  const rot = p.st === 'up' ? 0 : -p.dir * p.ang;
  local(p.x, p.base, rot);
  switch (p.kind) {
    case 'palm': {
      const h = p.h;
      ctx.strokeStyle = '#8b6b47'; ctx.lineWidth = 0.35; ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(0.8, h * 0.5, 0.4, h); ctx.stroke();
      ctx.fillStyle = '#3f8f3a';
      for (let k = 0; k < 6; k++) { const a = k / 6 * PI * 2 + 0.3, sw = Math.sin(S.t * 1.5 + k) * 0.1; ctx.beginPath(); ctx.moveTo(0.4, h); ctx.quadraticCurveTo(0.4 + Math.cos(a) * 2, h + 0.8 + sw, 0.4 + Math.cos(a) * 3.2, h - 0.6 + Math.sin(a) * 0.6); ctx.quadraticCurveTo(0.4 + Math.cos(a) * 1.6, h + 0.2, 0.4, h); ctx.fill(); }
      circ(0.4, h - 0.2, 0.3, '#6b4f2a');
      break;
    }
    case 'tree': case 'pine': {
      const h = p.h;
      rect(-0.2, 0, 0.4, h * 0.5, '#7a5a3a');
      if (p.kind === 'pine') { poly([-2, h * 0.3, 2, h * 0.3, 0, h], '#2f6b3b'); poly([-1.6, h * 0.55, 1.6, h * 0.55, 0, h * 1.1], '#3a7a45'); }
      else { circ(0, h * 0.68, h * 0.3, '#4a9a46'); circ(-h * 0.2, h * 0.55, h * 0.22, '#3f8a3c'); circ(h * 0.2, h * 0.58, h * 0.22, '#55a64f'); }
      break;
    }
    case 'umb': {
      line(0, 0, 0, 2.2, '#eee', 0.08);
      ctx.fillStyle = UMB[p.c % UMB.length]; ctx.beginPath(); ctx.moveTo(-1.3, 1.9); ctx.quadraticCurveTo(0, 2.7, 1.3, 1.9); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.beginPath(); ctx.moveTo(-0.45, 1.98); ctx.quadraticCurveTo(0, 2.55, 0.45, 1.98); ctx.closePath(); ctx.fill();
      break;
    }
    case 'lamp':
      rect(-0.08, 0, 0.16, 6, '#4a4f55'); rect(-0.08, 5.9, 1.2, 0.12, '#4a4f55'); rect(0.8, 5.6, 0.5, 0.3, '#ffe9a0'); break;
    case 'pole':
      rect(-0.13, 0, 0.26, 9, '#6d5a49'); rect(-0.9, 8.4, 1.8, 0.14, '#5b4a3b'); break;
    case 'light':
      rect(-0.08, 0, 0.16, 4.2, '#3d4247'); rect(-0.25, 4.2, 0.5, 1.4, '#2a2d31');
      { const ph = (S.t % 20); circ(0, 5.35, 0.17, ph < 9 ? '#43e05a' : '#244'); circ(0, 4.9, 0.17, ph >= 9 && ph < 11 ? '#ffd54f' : '#443'); circ(0, 4.45, 0.17, ph >= 11 ? '#ff5252' : '#422'); }
      break;
    case 'siren': {
      rect(-0.15, 0, 0.3, 10.5, '#7b8186');
      const on = WS.alarm.on && p.st === 'up';
      const a = on ? Math.sin(S.t * 2.5) * 0.6 : 0;
      for (const s of [-1, 1]) { ctx.save(); ctx.translate(0, 10.6); ctx.rotate(a * s); poly([0, 0.25, s * 1.5, 0.7, s * 1.5, -0.2, 0, -0.25], on ? '#ffca28' : '#cfd3d6'); ctx.restore(); }
      circ(0, 11.4, 0.3, on && (S.t * 3 % 1) < 0.5 ? '#ff3d00' : '#9e9e9e');
      break;
    }
    case 'bench': rect(-0.9, 0.42, 1.8, 0.1, '#8d6e4f'); rect(-0.8, 0, 0.1, 0.42, '#555'); rect(0.7, 0, 0.1, 0.42, '#555'); rect(-0.9, 0.55, 1.8, 0.35, '#8d6e4f'); break;
    case 'slide': line(-1.5, 0, -1.5, 2.2, '#e53935', 0.12); line(-1.5, 2.2, 1.8, 0.2, '#fdd835', 0.25); line(-1.8, 0, -1.5, 2.2, '#888', 0.08); break;
    case 'swing': line(-1.2, 0, -1, 2.5, '#1e88e5', 0.12); line(1.2, 0, 1, 2.5, '#1e88e5', 0.12); line(-1, 2.5, 1, 2.5, '#1e88e5', 0.12);
      { const a = Math.sin(S.t * 2) * 0.4; line(0, 2.5, Math.sin(a) * 1.6, 2.5 - Math.cos(a) * 1.6, '#555', 0.04); rect(Math.sin(a) * 1.6 - 0.25, 2.5 - Math.cos(a) * 1.6 - 0.05, 0.5, 0.08, '#6d4c41'); }
      break;
    case 'parking': for (let k = 0; k <= 5; k++) rect(k * 5.5 - 0.05, -0.02, 0.1, 0.06, '#eee'); break;
  }
}
function wires(xa, xb) {
  const poles = WS.props.filter(p => p.kind === 'pole' && p.st === 'up');
  R0(); ctx.strokeStyle = 'rgba(30,30,30,0.6)'; ctx.lineWidth = 1;
  for (let k = 0; k < poles.length - 1; k++) {
    const a = poles[k], b = poles[k + 1];
    if (b.x < xa || a.x > xb || b.x - a.x > 60) continue;
    for (const dx of [-0.8, 0.8]) {
      const y0 = a.base + 8.5, y1 = b.base + 8.5;
      ctx.beginPath(); ctx.moveTo(sx(a.x + dx), sy(y0)); ctx.quadraticCurveTo(sx((a.x + b.x) / 2 + dx), sy((y0 + y1) / 2 - 1.4), sx(b.x + dx), sy(y1)); ctx.stroke();
    }
  }
}

/* ---------- 건물 ---------- */
function building(B) {
  if (B.st === 'gone') { local(B.x, B.base, 0); rect(0, -0.2, B.w, 0.25, '#9a958c'); return; }
  if (B.st === 'rubble') { rubble(B); return; }
  let px = B.x, rot = 0;
  if (B.st === 'fall' || B.st === 'crumble') { px = B.dir > 0 ? B.x + B.w : B.x; rot = -B.ang; }
  local(px, B.base, rot);
  const ox = B.x - px, w = B.w, h = B.H - B.drop, z = V.z;
  switch (B.type) {
    case 'tower': tower(B, ox); return;
    case 'busstop':
      rect(ox + 0.3, 0, 0.12, 2.6, '#455a64'); rect(ox + w - 0.42, 0, 0.12, 2.6, '#455a64');
      rect(ox, 2.6, w, 0.2, '#37474f'); rect(ox + 0.5, 0.45, w - 1, 0.12, '#8d6e4f'); rect(ox + 0.4, 0.8, w - 0.8, 1.6, 'rgba(180,220,240,0.35)');
      rect(ox + w + 0.3, 0, 0.1, 2.8, '#455a64'); rect(ox + w + 0.05, 2.5, 0.6, 0.6, '#1e88e5'); text('BUS', ox + w + 0.35, 2.8, 0.3, '#fff', 1);
      return;
    case 'life':
      for (const x of [0.3, w - 0.4]) rect(ox + x, 0, 0.12, 2.6, '#8d6e4f');
      line(ox + 0.3, 0.2, ox + w - 0.3, 2.4, '#8d6e4f', 0.08); line(ox + w + 0.3, 0, ox + w - 0.2, 2.6, '#a1887f', 0.1);
      rect(ox, 2.6, w, 0.2, '#8d6e4f'); rect(ox + 0.3, 2.8, w - 0.6, 2.2, '#f5f5f5'); rect(ox + 0.6, 3.6, w - 1.2, 0.9, '#9cc9e6');
      poly([ox - 0.3, 5, ox + w + 0.3, 5, ox + w / 2, 5.9], '#e53935');
      line(ox + w / 2, 5.9, ox + w / 2, 7.2, '#666', 0.06); poly([ox + w / 2, 7.2, ox + w / 2 + 1, 6.9, ox + w / 2, 6.6], '#e53935');
      text('구조대', ox + w / 2, 3.2, 0.42, '#c62828', 1);
      return;
    case 'snack':
      rect(ox, 0, w, 2.6, '#d7b98a'); for (let x = 0.4; x < w; x += 0.8) rect(ox + x, 0, 0.06, 2.6, 'rgba(90,60,30,0.25)');
      rect(ox + 0.6, 1.0, w - 1.2, 1.1, '#5d4037'); rect(ox + 0.4, 0.95, w - 0.8, 0.15, '#8d6e4f');
      for (let k = 0; k < 6; k++) poly([ox - 0.3 + k * (w + 0.6) / 6, 2.6, ox - 0.3 + (k + 1) * (w + 0.6) / 6, 2.6, ox - 0.3 + (k + 1) * (w + 0.6) / 6, 3.4, ox - 0.3 + k * (w + 0.6) / 6, 3.4], k % 2 ? '#fff' : '#e53935');
      rect(ox + 1, 3.4, w - 2, 0.8, '#fdd835'); text('매점', ox + w / 2, 3.8, 0.55, '#c62828', 1);
      return;
    case 'gas':
      rect(ox + 1, 0, 0.5, 5, '#e0e0e0'); rect(ox + 11, 0, 0.5, 5, '#e0e0e0');
      rect(ox - 0.5, 5, 14, 1, '#e53935'); rect(ox - 0.5, 5.75, 14, 0.25, '#fdd835'); text('주유소', ox + 6.5, 5.45, 0.62, '#fff', 1);
      for (const x of [4, 8]) { rect(ox + x, 0, 0.9, 1.7, '#eceff1'); rect(ox + x + 0.15, 1.0, 0.6, 0.45, '#263238'); rect(ox + x - 0.1, 1.7, 1.1, 0.15, '#e53935'); }
      rect(ox + 15, 0, 7, 3.6, '#eceff1'); rect(ox + 15.6, 0.9, 2.8, 2, B.win.length ? '#9cc9e6' : '#9cc9e6'); rect(ox + 19.2, 0, 1.3, 2.2, '#607d8b'); rect(ox + 14.8, 3.6, 7.4, 0.3, '#e53935');
      rect(ox + 13.5, 0, 0.25, 7.5, '#9e9e9e'); rect(ox + 12.5, 7.5, 2.2, 2.4, '#e53935'); text('1,689', ox + 13.6, 8.3, 0.5, '#fff', 1); text('휘발유', ox + 13.6, 9.3, 0.38, '#fff', 0);
      winOverlay(B, ox);
      return;
  }
  // 일반 건물 몸체
  const col = B.col;
  rect(ox, 0, w, h, col);
  rect(ox + w - Math.min(1.2, w * 0.12), 0, Math.min(1.2, w * 0.12), h, 'rgba(0,0,0,0.07)');
  if (B.type !== 'house' && h > 4) for (let f = 1; f < B.fl; f++) if (f * B.fh < h) rect(ox, f * B.fh - 0.12, w, 0.12, 'rgba(0,0,0,0.08)');
  if (B.type === 'factory') {
    for (let k = 0; k < 4; k++) poly([ox + k * w / 4, h, ox + (k + 1) * w / 4, h, ox + (k + 1) * w / 4, h + 2.5], '#8a9aa6');
    rect(ox + w - 5, h, 1.4, 9, '#9e6b56'); rect(ox + w - 5.1, h + 8.6, 1.6, 0.5, '#6d4c41');
    rect(ox + 3, 0, 6, 5, '#7b8790'); for (let y = 0.5; y < 5; y += 0.5) rect(ox + 3, y, 6, 0.05, 'rgba(0,0,0,0.2)');
  }
  // 창문
  if (z > 2.2 && B.cols) {
    for (let f = 0; f < B.fl; f++) {
      const y0 = f * B.fh + 0.9, wh = Math.max(0.6, B.fh - 1.6);
      if (y0 + wh > h) break;
      for (let c = 0; c < B.cols; c++) {
        if (B.type === 'house' && f === 0 && c === 0) continue;
        const k = f * B.cols + c, cx = WS.winX(B, c) - B.x + ox;
        const ww = Math.min(1.5, (w - 1.2) / B.cols - 0.7) * (f === 0 && (B.type === 'store' || B.type === 'cafe' || B.type === 'mall') ? 1.5 : 1);
        const st = B.win[k];
        rect(cx - ww / 2 - 0.08, y0 - 0.08, ww + 0.16, wh + 0.16, 'rgba(70,70,70,0.55)');
        if (st === 2) {
          rect(cx - ww / 2, y0, ww, wh, '#1d262e');
          ctx.fillStyle = 'rgba(170,215,240,0.8)'; ctx.beginPath(); ctx.moveTo(cx - ww / 2, y0 + wh); ctx.lineTo(cx - ww / 2 + ww * 0.3, y0 + wh); ctx.lineTo(cx - ww / 2, y0 + wh * 0.6); ctx.fill();
        } else {
          rect(cx - ww / 2, y0, ww, wh, B.lit[k] ? '#d9ecf7' : '#8fc1df');
          ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.moveTo(cx - ww / 2, y0); ctx.lineTo(cx - ww / 2 + ww * 0.35, y0); ctx.lineTo(cx - ww / 2, y0 + wh * 0.5); ctx.fill();
          if (st === 1) { line(cx - ww * 0.3, y0 + wh * 0.2, cx + ww * 0.1, y0 + wh * 0.55, '#fff', 0.04); line(cx + ww * 0.1, y0 + wh * 0.55, cx + ww * 0.35, y0 + wh * 0.4, '#fff', 0.04); }
        }
        const iw = B.inW - B.base;
        if (iw > y0) rect(cx - ww / 2, y0, ww, Math.min(wh, iw - y0), st === 2 ? 'rgba(70,120,150,0.85)' : 'rgba(60,130,180,0.55)');
      }
    }
  } else if (B.cols && z > 0.8) {
    ctx.fillStyle = 'rgba(80,120,150,0.35)';
    for (let f = 0; f < B.fl; f++) if (f * B.fh + 0.9 < h) ctx.fillRect(ox + 0.6, f * B.fh + 0.9, w - 1.2, Math.max(0.6, B.fh - 1.6));
  }
  // 문
  const dx = ox + (B.type === 'house' ? 0.7 : w / 2 - 0.8), dw = B.type === 'house' ? 1.1 : 1.6;
  if (h > 2.4) {
    rect(dx, 0, dw, 2.2, B.door ? '#22282d' : (B.type === 'fire' ? '#c62828' : B.type === 'house' ? '#7a5236' : '#5f7d8c'));
    if (!B.door && B.type !== 'house') rect(dx + 0.15, 0.2, dw - 0.3, 1.8, 'rgba(160,210,235,0.6)');
  }
  // 유형별 장식
  switch (B.type) {
    case 'house':
      if (h > B.H - 0.5) { ctx.fillStyle = B.roof; ctx.beginPath(); ctx.moveTo(ox - 0.6, h); ctx.lineTo(ox + w / 2, h + 2.6); ctx.lineTo(ox + w + 0.6, h); ctx.fill(); rect(ox + w * 0.68, h + 0.8, 0.6, 1.6, '#8d6e63'); }
      break;
    case 'hotel': case 'apart': case 'office': case 'mall': case 'police': case 'school': case 'hospital': case 'fire': case 'cafe': case 'store': case 'shelter':
      rect(ox - 0.15, h - 0.1, w + 0.3, 0.5, shade(col.length === 7 ? col : '#cccccc', 0.82));
      if (h > B.H - 0.5) {
        if (B.type === 'hotel' || B.type === 'apart' || B.type === 'office') { rect(ox + w * 0.15, h + 0.4, 2.4, 1.8, '#90a4ae'); line(ox + w * 0.8, h + 0.4, ox + w * 0.8, h + 4, '#777', 0.1); }
        if (B.type === 'hospital') { rect(ox + w / 2 - 1.6, h + 0.4, 3.2, 3.2, '#fff'); rect(ox + w / 2 - 0.4, h + 0.8, 0.8, 2.4, '#e53935'); rect(ox + w / 2 - 1.2, h + 1.6, 2.4, 0.8, '#e53935'); }
        if (B.type === 'school') { circ(ox + w / 2, h - 1.3, 0.9, '#fff'); line(ox + w / 2, h - 1.3, ox + w / 2, h - 0.6, '#333', 0.08); line(ox + w / 2, h - 1.3, ox + w / 2 + 0.5, h - 1.3, '#333', 0.08); line(ox + w + 1.5, 0, ox + w + 1.5, 9, '#999', 0.12); rect(ox + w + 1.5, 7.8, 1.6, 1.1, '#fff'); circ(ox + w + 2.3, 8.35, 0.3, '#e53935'); }
        if (B.type === 'shelter') { rect(ox + 1, h + 0.3, 7, 1.6, '#2e7d32'); text('대피소', ox + 4.5, h + 1.1, 0.9, '#fff', 1); }
      }
      if (B.type === 'police') rect(ox, h * 0.7, w, 0.5, '#1e3a8a');
      if (B.type === 'fire') { for (const x of [2.5, 7.5, 12.5]) if (x + 3.5 < w) { rect(ox + x, 0, 3.5, 3.6, '#c62828'); for (let y = 0.6; y < 3.6; y += 0.6) rect(ox + x, y, 3.5, 0.06, 'rgba(0,0,0,0.25)'); } }
      break;
  }
  if (B.sign && h > 3 && B.type !== 'shelter') {
    const sw = Math.min(w - 1, B.sign.length * 1.2 + 1.5), sy0 = B.type === 'hotel' || B.type === 'apart' ? h - 2.4 : Math.min(h - 0.9, B.fh * 1 - 0.55);
    const bg = { hotel: '#0d47a1', apart: '#37474f', hospital: '#fff', school: '#2e7d32', mall: '#ef6c00', police: '#1e3a8a', fire: '#b71c1c', store: '#2e7d32', cafe: '#6d4c41', factory: '#455a64' }[B.type] || '#333';
    rect(ox + w / 2 - sw / 2, sy0 - 0.45, sw, 0.9, bg);
    text(B.sign, ox + w / 2, sy0, 0.62, B.type === 'hospital' ? '#d32f2f' : '#fff', 1);
  }
  if (B.dmg > 0.35 && h > 3) { ctx.strokeStyle = 'rgba(40,30,30,0.6)'; ctx.lineWidth = 0.08; ctx.beginPath(); ctx.moveTo(ox + w * 0.2, 0.3); ctx.lineTo(ox + w * 0.35, h * 0.3); ctx.lineTo(ox + w * 0.25, h * 0.5); if (B.dmg > 0.7) { ctx.moveTo(ox + w * 0.7, 0.2); ctx.lineTo(ox + w * 0.6, h * 0.35); ctx.lineTo(ox + w * 0.75, h * 0.55); } ctx.stroke(); }
}
function winOverlay(B, ox) {
  const iw = B.inW - B.base;
  if (iw > 0.05) rect(ox + 15, 0, 7, Math.min(3.6, iw), 'rgba(60,130,180,0.45)');
}
function tower(B, ox) {
  const w = B.w, h = 15;
  ctx.strokeStyle = '#78909c'; ctx.lineWidth = 0.35;
  ctx.beginPath(); ctx.moveTo(ox + 0.5, 0); ctx.lineTo(ox + 1.2, h); ctx.moveTo(ox + w - 0.5, 0); ctx.lineTo(ox + w - 1.2, h); ctx.stroke();
  ctx.lineWidth = 0.12;
  ctx.beginPath();
  for (let y = 0; y < h; y += 3) { const a = 0.5 + 0.7 * y / h, b = 0.5 + 0.7 * (y + 3) / h; ctx.moveTo(ox + a, y); ctx.lineTo(ox + w - b, y + 3); ctx.moveTo(ox + w - a, y); ctx.lineTo(ox + b, y + 3); }
  ctx.stroke();
  ctx.strokeStyle = '#ffb300'; ctx.lineWidth = 0.15; ctx.beginPath();
  for (let y = 0; y < h; y += 3) { ctx.moveTo(ox + 2, y); ctx.lineTo(ox + w - 2, y + 3); }
  ctx.stroke();
  rect(ox - 0.5, h, w + 1, 0.5, '#546e7a');
  for (let x = -0.5; x <= w + 0.5; x += 1) rect(ox + x, h + 0.5, 0.08, 1.1, '#546e7a');
  rect(ox - 0.5, h + 1.55, w + 1, 0.1, '#546e7a');
  rect(ox + w / 2 - 2.2, 4.5, 4.4, 1.2, '#2e7d32'); text('대피타워', ox + w / 2, 5.1, 0.6, '#fff', 1);
}
function rubble(B) {
  local(B.x, B.base, 0);
  const c = shade(B.col, 0.75);
  ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(-1, 0);
  for (let k = 0; k <= 10; k++) { const x = -1 + (B.w + 2) * k / 10; ctx.lineTo(x, (0.4 + 0.6 * Math.abs(Math.sin(k * 2.3 + B.R * 9))) * B.rubble * Math.sin(PI * k / 10)); }
  ctx.lineTo(B.w + 1, 0); ctx.fill();
  for (let k = 0; k < 5; k++) line(B.w * (0.15 + k * 0.18), 0.2, B.w * (0.2 + k * 0.17), B.rubble * 0.9, '#5d4037', 0.1);
}

/* ---------- 사람 ---------- */
function person(p) {
  const z = V.z;
  const st = p.st;
  let pose = 'stand';
  if (st === 'dead') pose = 'dead';
  else if (st === 'swept') pose = 'swept';
  else if (st === 'fall') pose = 'fallen';
  else if (st === 'roof' || st === 'safe') pose = (p.ph % 9) < 4 ? 'wave' : 'stand';
  else if (st === 'swimout') pose = 'swim';
  else if (st === 'norm') {
    pose = { lie: 'lie', sit: 'sit', guard: 'sit', dig: 'dig', swim: 'tread', surf: p.ride > 0 ? 'surfride' : p.wipe > 0 ? 'swept' : 'paddle', fish: 'fish', play: p.act === 'play' && p.age === 1 ? 'jump' : 'stand' }[p.act] || 'stand';
  }
  if (p.moving && (pose === 'stand' || pose === 'jump')) pose = p.moving > 2.2 ? 'run' : 'walk';
  if (z < 2.2) {
    R0();
    const px = sx(p.x), py = sy(p.y), hp = Math.max(2.5, p.ht * z);
    ctx.fillStyle = pose === 'dead' ? '#6d6d6d' : p.shirt;
    if (pose === 'lie' || pose === 'dead' || pose === 'fallen' || pose === 'swim' || pose === 'paddle') ctx.fillRect(px - hp / 2, py - 1.5, hp, 1.5);
    else ctx.fillRect(px - 1, py - hp, 2, hp);
    return;
  }
  const s = p.ht / 1.7;
  T(p.x, p.y, 0);
  ctx.scale(p.dir * s, s);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const lw = 0.14;
  const skin = p.skin, sh = p.shirt, pa = p.pants;
  const limb = (x0, y0, x1, y1, x2, y2, c, w) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); };
  const head = (x, y) => {
    circ(x, y, 0.13, skin);
    ctx.fillStyle = p.hair; ctx.beginPath(); ctx.arc(x - 0.01, y + 0.02, 0.135, 0.15 * PI, 1.05 * PI); ctx.fill();
    if (p.long) rect(x - 0.15, y - 0.16, 0.08, 0.2, p.hair);
  };
  const ph = p.ph;
  switch (pose) {
    case 'walk': case 'run': {
      const run = pose === 'run', a = Math.sin(ph * (run ? 1.6 : 1.2)) * (run ? 0.75 : 0.45), lean = run ? 0.18 : 0.03;
      const hip = [0, 0.88], sho = [lean, 1.42];
      limb(hip[0], hip[1], Math.sin(-a) * 0.45, 0.45, Math.sin(-a) * 0.5 - (run ? 0.1 : 0), 0.02, pa, lw);
      limb(sho[0], sho[1], sho[0] + Math.sin(a) * 0.32, 1.12, sho[0] + Math.sin(a) * 0.5 + (run ? 0.12 : 0), 0.85 + (run ? 0.12 : 0), sh, lw * 0.8);
      line(hip[0], hip[1], sho[0], sho[1], sh, 0.3);
      limb(hip[0], hip[1], Math.sin(a) * 0.45, 0.45, Math.sin(a) * 0.5 - (run ? 0.1 : 0), 0.02, pa, lw);
      limb(sho[0], sho[1], sho[0] - Math.sin(a) * 0.32, 1.12, sho[0] - Math.sin(a) * 0.5 + (run ? 0.12 : 0), 0.85 + (run ? 0.12 : 0), sh, lw * 0.8);
      head(sho[0] + 0.04, 1.6);
      break;
    }
    case 'jump': {
      const j = Math.abs(Math.sin(ph * 0.8)) * 0.4;
      ctx.translate(0, j);
      limb(0, 0.88, -0.08, 0.45, -0.05, 0.02, pa, lw); limb(0, 0.88, 0.08, 0.45, 0.06, 0.02, pa, lw);
      line(0, 0.88, 0, 1.42, sh, 0.3);
      limb(0, 1.42, 0.1, 1.75, 0.15, 2.05, sh, lw * 0.8); limb(0, 1.42, -0.1, 1.75, -0.12, 2.05, sh, lw * 0.8);
      head(0.02, 1.6);
      break;
    }
    case 'sit': {
      const hy = p.act === 'guard' ? 0.45 : 0.42;
      if (p.act === 'sit' && p.x < 512) { rect(-0.35, 0, 0.06, hy, '#bdbdbd'); rect(0.25, 0, 0.06, hy, '#bdbdbd'); rect(-0.4, hy - 0.05, 0.75, 0.08, p.towel); line(-0.4, hy, -0.55, hy + 0.5, p.towel, 0.08); }
      limb(0, hy, 0.42, hy + 0.02, 0.45, 0.02, pa, lw);
      line(0, hy, -0.05, hy + 0.55, sh, 0.3);
      limb(-0.05, hy + 0.55, 0.15, hy + 0.3, 0.32, hy + 0.3, sh, lw * 0.8);
      head(-0.02, hy + 0.73);
      break;
    }
    case 'lie': case 'dead': case 'fallen': {
      const y = 0.13;
      if (pose === 'lie') rect(-1.0, -0.01, 2.0, 0.05, p.towel);
      line(-0.85, y, -0.05, y + 0.01, pa, lw * 1.1);
      line(-0.05, y + 0.02, 0.55, y + 0.03, sh, 0.28);
      if (pose === 'fallen') { const a = Math.sin(ph * 4) * 0.2; limb(0.5, y + 0.05, 0.7, y + 0.35 + a, 0.85, y + 0.5, sh, lw * 0.8); }
      else line(0.5, y, 0.05, y - 0.02, sh, lw * 0.8);
      head(0.72, y + 0.04);
      break;
    }
    case 'dig': {
      limb(0, 0.35, 0.3, 0.42, 0.28, 0.02, pa, lw); limb(0, 0.35, -0.1, 0.1, 0.2, 0.02, pa, lw);
      line(0, 0.35, 0.22, 0.85, sh, 0.28);
      const a = Math.sin(ph * 3) * 0.1;
      limb(0.22, 0.85, 0.45, 0.6, 0.55, 0.25 + a, sh, lw * 0.8);
      head(0.32, 1.02);
      if (p.dir > 0) { ctx.fillStyle = '#e2c27f'; ctx.beginPath(); ctx.moveTo(0.6, 0); ctx.lineTo(0.8, 0.45); ctx.lineTo(1.4, 0.45); ctx.lineTo(1.6, 0); ctx.fill(); rect(0.85, 0.45, 0.2, 0.25, '#e2c27f'); rect(1.15, 0.45, 0.2, 0.35, '#e2c27f'); }
      break;
    }
    case 'tread': {
      const a = Math.sin(ph * 2) * 0.25;
      line(0, 0.8, 0, 1.42, sh, 0.3);
      limb(0, 1.42, 0.35, 1.3 + a, 0.6, 1.4 + a, skin, lw * 0.8); limb(0, 1.42, -0.35, 1.3 - a, -0.6, 1.4 - a, skin, lw * 0.8);
      limb(0, 0.85, -0.1, 0.45, 0.05, 0.05, pa, lw); limb(0, 0.85, 0.15, 0.5, 0.1, 0.1, pa, lw);
      head(0.02, 1.6);
      break;
    }
    case 'swim': case 'paddle': {
      const bodyY = pose === 'paddle' ? 0.12 : 0.05;
      if (pose === 'paddle') { ctx.fillStyle = '#ffb300'; ctx.beginPath(); ctx.ellipse(0.1, 0.02, 1.2, 0.08, 0, 0, 2 * PI); ctx.fill(); }
      line(-0.85, bodyY, -0.05, bodyY, pa, lw);
      line(-0.05, bodyY, 0.5, bodyY + 0.03, sh, 0.26);
      const a = ph * 2.2;
      limb(0.45, bodyY + 0.05, 0.45 + Math.cos(a) * 0.35, bodyY + Math.sin(a) * 0.35, 0.45 + Math.cos(a) * 0.6, bodyY + Math.sin(a) * 0.55, skin, lw * 0.8);
      head(0.68, bodyY + 0.1);
      break;
    }
    case 'surfride': {
      ctx.fillStyle = '#ffb300'; ctx.beginPath(); ctx.ellipse(0, 0.02, 1.2, 0.08, 0, 0, 2 * PI); ctx.fill();
      limb(-0.05, 0.75, -0.3, 0.4, -0.35, 0.08, pa, lw); limb(-0.05, 0.75, 0.25, 0.42, 0.35, 0.08, pa, lw);
      line(-0.05, 0.75, 0.1, 1.25, sh, 0.3);
      limb(0.1, 1.25, 0.45, 1.3, 0.8, 1.2, skin, lw * 0.8); limb(0.1, 1.25, -0.3, 1.3, -0.65, 1.2, skin, lw * 0.8);
      head(0.15, 1.43);
      break;
    }
    case 'swept': {
      const r = Math.sin(ph * 0.9) * 0.9 + 0.4;
      ctx.rotate(r);
      limb(0, 0.88, 0.25, 0.45, 0.1, 0.05, pa, lw); limb(0, 0.88, -0.2, 0.5, -0.35, 0.15, pa, lw);
      line(0, 0.88, 0, 1.42, sh, 0.3);
      const a = Math.sin(ph * 3) * 0.4;
      limb(0, 1.42, 0.3, 1.7 + a, 0.35, 2.0 + a, skin, lw * 0.8); limb(0, 1.42, -0.3, 1.7 - a, -0.4, 1.95 - a, skin, lw * 0.8);
      head(0.02, 1.6);
      break;
    }
    case 'wave': {
      const a = Math.sin(ph * 2.5) * 0.25;
      limb(0, 0.88, -0.08, 0.45, -0.06, 0.02, pa, lw); limb(0, 0.88, 0.08, 0.45, 0.07, 0.02, pa, lw);
      line(0, 0.88, 0, 1.42, sh, 0.3);
      limb(0, 1.42, 0.25 + a, 1.7, 0.3 + a * 1.5, 2.0, sh, lw * 0.8); limb(0, 1.42, -0.25 - a, 1.7, -0.3 - a * 1.5, 2.0, sh, lw * 0.8);
      head(0.02, 1.6);
      break;
    }
    default: {
      limb(0, 0.88, -0.07, 0.45, -0.06, 0.02, pa, lw); limb(0, 0.88, 0.07, 0.45, 0.07, 0.02, pa, lw);
      line(0, 0.88, 0, 1.42, sh, 0.3);
      if (pose === 'fish') {
        limb(0, 1.4, 0.2, 1.15, 0.4, 1.2, sh, lw * 0.8);
        line(0.4, 1.2, 2.6, 2.8, '#3e2723', 0.05);
        const tipX = p.x + p.dir * 2.6 * s, tipY = p.y + 2.8 * s;
        R0(); ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(sx(tipX), sy(tipY)); ctx.lineTo(sx(tipX + p.dir * 0.4), sy(WS.surf(tipX + p.dir * 0.4))); ctx.stroke();
        T(p.x, p.y, 0); ctx.scale(p.dir * s, s);
        head(0.02, 1.6);
        break;
      }
      const a = p.act === 'work' ? Math.sin(ph * 2) * 0.3 : 0;
      limb(0, 1.42, 0.08, 1.12, 0.12 + a * 0.3, 0.85 + a, sh, lw * 0.8); limb(0, 1.42, -0.08, 1.12, -0.1, 0.85, sh, lw * 0.8);
      head(0.02, 1.6);
    }
  }
  ctx.lineCap = 'butt';
}

/* ---------- 자동차 ---------- */
function car(c, back) {
  if (c.hid > 0) return;
  const px = sx(c.x); if (px < -60 || px > W + 60) return;
  const L = c.len, z = V.z;
  T(c.x, c.y + (back ? 0.3 : 0), c.a);
  ctx.scale(c.dir, 1);
  const body = back ? shade(c.col, 0.78) : c.col;
  if (z < 1.6) { rect(-L / 2, 0.2, L, c.hgt - 0.2, body); return; }
  const wheel = (x) => { circ(x, 0.34, 0.34, '#1b1b1b'); circ(x, 0.34, 0.15, '#9e9e9e'); };
  const win = 'rgba(150,200,230,0.9)';
  if (c.kind === 'bus') {
    rect(-L / 2, 0.3, L, c.hgt - 0.3, body); rect(-L / 2, 0.3, L, 0.5, '#0d47a1');
    for (let x = -L / 2 + 0.6; x < L / 2 - 2; x += 1.6) rect(x, 1.5, 1.3, 1.0, win);
    rect(L / 2 - 1.2, 1.0, 1.0, 1.7, win); rect(L / 2 - 2.6, 0.4, 0.9, 2.2, '#455a64');
    rect(L / 2 - 3.6, 2.65, 2.6, 0.3, '#212121'); wheel(-L / 2 + 1.8); wheel(L / 2 - 1.8);
  } else if (c.kind === 'truck' || c.kind === 'fire') {
    rect(-L / 2, 0.4, L * 0.68, c.hgt - 0.4, c.kind === 'fire' ? body : '#eceff1');
    rect(L / 2 - L * 0.3, 0.4, L * 0.3, c.hgt * 0.8, body);
    rect(L / 2 - L * 0.2, 1.3, L * 0.17, 0.8, win);
    if (c.kind === 'fire') { line(-L / 2, c.hgt + 0.15, L * 0.1, c.hgt + 0.15, '#cfd8dc', 0.18); for (let x = -L / 2 + 0.3; x < L * 0.1; x += 0.6) line(x, c.hgt, x, c.hgt + 0.3, '#cfd8dc', 0.06); rect(-L / 2, 1.2, L * 0.68, 0.18, '#fff'); }
    wheel(-L / 2 + 1.3); wheel(-L / 2 + 2.3); wheel(L / 2 - 1.2);
  } else {
    const hb = c.kind === 'amb' ? 2.1 : 1.0;
    rect(-L / 2, 0.3, L, 0.62, body);
    ctx.fillStyle = body; ctx.beginPath();
    if (c.kind === 'amb') { ctx.rect(-L / 2, 0.9, L * 0.72, hb - 0.9); ctx.moveTo(L * 0.22, 0.9); ctx.lineTo(L * 0.22, hb - 0.1); ctx.lineTo(L * 0.38, 0.95); }
    else { ctx.moveTo(-L * 0.36, 0.9); ctx.lineTo(-L * 0.26, 1.42); ctx.lineTo(L * 0.14, 1.42); ctx.lineTo(L * 0.3, 0.9); }
    ctx.fill();
    if (c.kind === 'amb') { rect(-L / 2, 1.0, L * 0.72, 0.18, '#e53935'); rect(L * 0.24, 1.0, L * 0.12, 0.7, win); circ(-L * 0.1, hb + 0.08, 0.14, WS.alarm.on && (S.t * 4 % 1) < 0.5 ? '#ff1744' : '#b71c1c'); }
    else {
      ctx.fillStyle = win; ctx.beginPath(); ctx.moveTo(-L * 0.31, 0.95); ctx.lineTo(-L * 0.24, 1.33); ctx.lineTo(-L * 0.06, 1.33); ctx.lineTo(-L * 0.06, 0.95); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-L * 0.02, 0.95); ctx.lineTo(-L * 0.02, 1.33); ctx.lineTo(L * 0.12, 1.33); ctx.lineTo(L * 0.25, 0.95); ctx.fill();
    }
    if (c.kind === 'police') { rect(-L / 2, 0.55, L, 0.18, '#1e3a8a'); const on = (S.t * 3 % 1) < 0.5; rect(-0.4, 1.42, 0.4, 0.14, on ? '#ff1744' : '#1565c0'); rect(0, 1.42, 0.4, 0.14, on ? '#1565c0' : '#ff1744'); }
    rect(L / 2 - 0.15, 0.6, 0.15, 0.15, '#fff59d'); rect(-L / 2, 0.6, 0.12, 0.15, (c.st === 'crash' || c.st === 'stall') && (c.blink * 2 % 1) < 0.5 ? '#ffab00' : '#e53935');
    wheel(-L * 0.3); wheel(L * 0.3);
  }
}

/* ---------- 잔해 ---------- */
function debris(d) {
  T(d.x, d.y, d.a);
  const w = d.w, h = d.h;
  switch (d.kind) {
    case 'boat':
      ctx.fillStyle = d.c; ctx.beginPath(); ctx.moveTo(-w / 2, h * 0.1); ctx.lineTo(w / 2 + 0.6, h * 0.6); ctx.lineTo(w / 2 + 0.3, -h * 0.15); ctx.lineTo(-w / 2 + 0.4, -h * 0.5); ctx.closePath(); ctx.fill();
      rect(-w / 2, -0.05, w + 0.5, 0.15, '#1565c0'); rect(-w * 0.25, h * 0.35, w * 0.35, h * 0.7, '#fafafa'); rect(-w * 0.2, h * 0.6, w * 0.12, h * 0.3, '#90caf9');
      line(w * 0.2, h * 0.3, w * 0.2, h * 2, '#5d4037', 0.08);
      break;
    case 'bag': ctx.fillStyle = '#c4aa73'; ctx.beginPath(); ctx.ellipse(0, 0, w / 2, h / 2, 0, 0, 2 * PI); ctx.fill(); break;
    case 'umb': ctx.fillStyle = UMB[(d.c || 0) % UMB.length]; ctx.beginPath(); ctx.moveTo(-w / 2, -h / 2); ctx.quadraticCurveTo(0, h, w / 2, -h / 2); ctx.closePath(); ctx.fill(); line(0, -h, 0, h / 2, '#eee', 0.06); break;
    case 'tree': rect(-w / 2, -0.15, w, 0.3, '#7a5a3a'); circ(w / 2, 0, 1.0, '#4a9a46'); break;
    case 'conc': ctx.fillStyle = shade(d.c && d.c[0] === '#' ? d.c : '#9e9e9e', 0.8); ctx.beginPath(); ctx.moveTo(-w / 2, -h / 2); ctx.lineTo(w / 2, -h / 2 + 0.1); ctx.lineTo(w / 2 - 0.2, h / 2); ctx.lineTo(-w / 2 + 0.3, h / 2 - 0.1); ctx.closePath(); ctx.fill(); break;
    case 'roof': ctx.fillStyle = d.c; ctx.beginPath(); ctx.moveTo(-w / 2, -h / 2); ctx.lineTo(w / 2, -h / 2); ctx.lineTo(0, h / 2); ctx.closePath(); ctx.fill(); break;
    case 'wall': rect(-w / 2, -h / 2, w, h, d.c); rect(-0.3, -0.25, 0.6, 0.5, '#5d7a8c'); break;
    default: rect(-w / 2, -h / 2, w, h, '#8d6e4f'); rect(-w / 2, -h / 2, w, h * 0.3, '#6d4c41');
  }
}

/* ---------- 미니맵 ---------- */
WS.drawMinimap = function (mc) {
  const c = mc.getContext('2d'), w = mc.width, h = mc.height;
  c.clearRect(0, 0, w, h);
  c.fillStyle = 'rgba(10,25,40,0.55)'; c.fillRect(0, 0, w, h);
  const yl = -18, yh = 48, kx = w / WS.L, ky = h / (yh - yl), Y = y => h - (y - yl) * ky;
  c.fillStyle = '#c8a46a'; c.beginPath(); c.moveTo(0, h);
  for (let px = 0; px <= w; px++) { const i = cell(px / kx); c.lineTo(px, Y(S.rock[i] + S.sand[i])); }
  c.lineTo(w, h); c.fill();
  c.fillStyle = 'rgba(160,175,190,0.9)';
  for (const B of WS.buildings) if (B.st === 'ok') c.fillRect(B.x * kx, Y(B.top), Math.max(1, B.w * kx), (B.top - B.base) * ky);
  c.fillStyle = 'rgba(60,160,230,0.9)'; c.beginPath();
  let on = false;
  for (let px = 0; px <= w; px++) {
    const i = cell(px / kx);
    if (S.h[i] > 0.02) { const y0 = Y(S.b[i] + S.h[i]), y1 = Y(S.b[i]); c.rect(px, y0, 1, Math.max(1, y1 - y0)); on = true; }
  }
  if (on) c.fill();
  const v0 = (V.x - W / 2 / V.z) * kx, v1 = (V.x + W / 2 / V.z) * kx;
  c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.strokeRect(v0, 1, Math.max(3, v1 - v0), h - 2);
};

/* ---------- 메인 화면 배경 ---------- */
WS.drawMenuBg = function (c, t) {
  const g = c.getContext('2d'), w = c.width, h = c.height;
  const sk = g.createLinearGradient(0, 0, 0, h);
  sk.addColorStop(0, '#2f7fc4'); sk.addColorStop(0.55, '#9bd0ee'); sk.addColorStop(1, '#d9eef7');
  g.fillStyle = sk; g.fillRect(0, 0, w, h);
  const su = g.createRadialGradient(w * 0.78, h * 0.2, 5, w * 0.78, h * 0.2, h * 0.3);
  su.addColorStop(0, 'rgba(255,248,215,1)'); su.addColorStop(0.2, 'rgba(255,240,190,0.5)'); su.addColorStop(1, 'rgba(255,240,190,0)');
  g.fillStyle = su; g.fillRect(0, 0, w, h);
  const hz = h * 0.62;
  g.fillStyle = '#8fb0c4'; g.beginPath(); g.moveTo(0, hz);
  for (let x = 0; x <= w; x += 10) g.lineTo(x, hz - (30 + 25 * Math.sin(x / 90) + 12 * Math.sin(x / 33)) * h / 700);
  g.lineTo(w, hz); g.fill();
  // 도시
  const R = WS.rng(5);
  for (let x = w * 0.55; x < w; ) {
    const bw = (18 + R() * 40) * h / 700, bh = (60 + R() * 220) * h / 700;
    g.fillStyle = ['#d8e2ea', '#c5d3de', '#e6ecf0', '#b9c9d6'][(R() * 4) | 0];
    g.fillRect(x, hz - bh, bw, bh + 4);
    g.fillStyle = 'rgba(90,140,180,0.45)';
    for (let y = hz - bh + 8; y < hz - 6; y += 12 * h / 700) for (let xx = x + 4; xx < x + bw - 6; xx += 9 * h / 700) g.fillRect(xx, y, 5 * h / 700, 6 * h / 700);
    x += bw + 4;
  }
  // 등대
  const lx = w * 0.12, lb = hz + 4;
  g.fillStyle = '#f4f4f4'; g.beginPath(); g.moveTo(lx - 14 * h / 700, lb); g.lineTo(lx + 14 * h / 700, lb); g.lineTo(lx + 9 * h / 700, lb - 120 * h / 700); g.lineTo(lx - 9 * h / 700, lb - 120 * h / 700); g.fill();
  g.fillStyle = '#d6453b'; for (let k = 0; k < 3; k++) g.fillRect(lx - 12 * h / 700 + k * 1.5 * h / 700, lb - (25 + k * 35) * h / 700, (24 - k * 3) * h / 700, 14 * h / 700);
  g.fillStyle = '#ffe082'; g.fillRect(lx - 8 * h / 700, lb - 136 * h / 700, 16 * h / 700, 14 * h / 700);
  // 바다 (파도)
  for (let L = 0; L < 4; L++) {
    const base = hz + L * h * 0.09, amp = (6 + L * 5) * h / 700, sp = 0.6 + L * 0.35;
    g.fillStyle = ['#5fb4dd', '#3d9bd0', '#2a83bd', '#1d6aa2'][L];
    g.beginPath(); g.moveTo(0, h);
    for (let x = 0; x <= w; x += 6) g.lineTo(x, base + Math.sin(x / (60 + L * 25) + t * sp) * amp + Math.sin(x / 23 - t * sp * 1.7) * amp * 0.3);
    g.lineTo(w, h); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 2; g.beginPath();
    for (let x = 0; x <= w; x += 6) { const y = base + Math.sin(x / (60 + L * 25) + t * sp) * amp + Math.sin(x / 23 - t * sp * 1.7) * amp * 0.3; x ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.stroke();
  }
  // 큰 파도
  const cx = w * 0.3 + Math.sin(t * 0.5) * w * 0.02, cb = h * 0.98, ch = h * 0.42;
  const wg = g.createLinearGradient(0, cb - ch, 0, cb);
  wg.addColorStop(0, '#7fd3f0'); wg.addColorStop(1, '#14578c');
  g.fillStyle = wg; g.beginPath();
  g.moveTo(cx - w * 0.35, cb);
  g.bezierCurveTo(cx - w * 0.15, cb - ch * 0.2, cx - w * 0.05, cb - ch * 1.05, cx + w * 0.08, cb - ch);
  g.bezierCurveTo(cx + w * 0.17, cb - ch * 0.96, cx + w * 0.2, cb - ch * 0.75, cx + w * 0.15, cb - ch * 0.62);
  g.bezierCurveTo(cx + w * 0.11, cb - ch * 0.72, cx + w * 0.05, cb - ch * 0.7, cx + w * 0.04, cb - ch * 0.5);
  g.bezierCurveTo(cx + w * 0.06, cb - ch * 0.25, cx + w * 0.2, cb - ch * 0.1, cx + w * 0.3, cb);
  g.closePath(); g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = Math.max(3, h * 0.012); g.lineCap = 'round';
  g.beginPath(); g.moveTo(cx - w * 0.06, cb - ch * 0.93); g.bezierCurveTo(cx, cb - ch * 1.04, cx + w * 0.12, cb - ch * 1.02, cx + w * 0.16, cb - ch * 0.72); g.stroke();
  g.fillStyle = 'rgba(255,255,255,0.85)';
  for (let k = 0; k < 14; k++) { const a = k / 14 * PI, r = (3 + (k % 3) * 2) * h / 700; g.beginPath(); g.arc(cx + w * 0.1 + Math.cos(a + t) * w * 0.05, cb - ch * 0.98 - Math.sin(a * 3 + t * 2) * ch * 0.08, r, 0, 2 * PI); g.fill(); }
};
})(typeof window !== 'undefined' ? window : globalThis);
