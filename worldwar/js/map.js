// Canvas map renderer: camera, detail levels, borders, fronts, labels, armies, effects.
import { lodFor, drawFlag } from './world.js';

const FONT = '"Pretendard","Noto Sans KR","Apple SD Gothic Neo","Malgun Gothic",sans-serif';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rgba = (rgb, a) => `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`;
const smooth = (a, b, v) => clamp((v - a) / (b - a), 0, 1);

export class MapView {
  constructor(canvas, W) {
    this.cv = canvas; this.ctx = canvas.getContext('2d'); this.W = W;
    this.G = null; this.baseOwner = Int16Array.from(W.provs, p => p.c);
    this.cx = 10; this.cy = -30; this.z = 5; this.tcx = 10; this.tcy = -30; this.tz = 5;
    this.vx = 0; this.vy = 0; this.anim = null;
    this.mode = 'menu'; this.sel = -1; this.hover = -1;
    this.fx = []; this.cache = new Map(); this.labels = null; this.labelVer = -1;
    this.onClick = () => {}; this.onHover = () => {};
    // arc bounding boxes
    for (const a of W.arcs) {
      const p = a.lod[3]; let b = [1e9, 1e9, -1e9, -1e9];
      for (let i = 0; i < p.length; i += 2) { b[0] = Math.min(b[0], p[i]); b[1] = Math.min(b[1], p[i + 1]); b[2] = Math.max(b[2], p[i]); b[3] = Math.max(b[3], p[i + 1]); }
      a.bbox = b;
    }
    W.arcs.forEach((a, i) => { a.id = i; for (const q of [a.L, a.R]) if (q >= 0) (W.provs[q].arcs || (W.provs[q].arcs = [])).push(a); });
    this.reach = new Map();
    this.makePatterns();
    this.resize(); addEventListener('resize', () => this.resize());
    this.bindInput();
  }
  get owner() { return this.G ? this.G.owner : this.baseOwner; }
  get ver() { return this.G ? this.G.version : 0; }

  makePatterns() {
    const mk = (s, f) => { const c = document.createElement('canvas'); c.width = c.height = s; f(c.getContext('2d'), s); return c; };
    // fine terrain grain for close zoom
    this.grain = this.ctx.createPattern(mk(256, (g, s) => {
      const d = g.createImageData(s, s), v = new Float32Array(s * s);
      for (let o = 64; o >= 2; o /= 2) {
        const n = s / o, r = new Float32Array((n + 1) * (n + 1)).map(() => Math.random());
        for (let i = 0; i <= n; i++) r[i * (n + 1) + n] = r[i * (n + 1)];
        for (let j = 0; j <= n; j++) r[n * (n + 1) + j] = r[j];
        for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
          const gx = x / o, gy = y / o, ix = Math.floor(gx), iy = Math.floor(gy), fx = gx - ix, fy = gy - iy;
          const a = r[iy * (n + 1) + ix], b = r[iy * (n + 1) + ix + 1], c = r[(iy + 1) * (n + 1) + ix], e = r[(iy + 1) * (n + 1) + ix + 1];
          const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
          v[y * s + x] += (a + (b - a) * sx + (c - a) * sy + (a - b - c + e) * sx * sy) * o / 64;
        }
      }
      for (let i = 0; i < s * s; i++) { const c = clamp(128 + (v[i] - 0.95) * 140, 0, 255); d.data.set([c, c, c, 255], i * 4); }
      g.putImageData(d, 0, 0);
    }), 'repeat');
    // ocean wave glints
    this.waves = this.ctx.createPattern(mk(256, (g, s) => {
      g.strokeStyle = 'rgba(200,230,255,0.55)'; g.lineCap = 'round';
      for (let i = 0; i < 90; i++) {
        const x = Math.random() * s, y = Math.random() * s, l = 4 + Math.random() * 10;
        g.lineWidth = 0.6 + Math.random() * 0.8; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l / 2, y - 2, x + l, y); g.stroke();
      }
    }), 'repeat');
  }
  resize() {
    const dpr = (this.dpr = Math.min(devicePixelRatio || 1, 2));
    this.w = innerWidth; this.h = innerHeight;
    this.cv.width = Math.round(this.w * dpr); this.cv.height = Math.round(this.h * dpr);
    for (const n of ['pol', 'rim']) { const c = this[n] || (this[n] = document.createElement('canvas')); c.width = this.cv.width; c.height = this.cv.height; this[n + 'G'] = c.getContext('2d'); }
    this.vignette = this.ctx.createRadialGradient(this.w * dpr / 2, this.h * dpr / 2, Math.min(this.w, this.h) * dpr * 0.35, this.w * dpr / 2, this.h * dpr / 2, Math.max(this.w, this.h) * dpr * 0.75);
    this.vignette.addColorStop(0, 'rgba(0,0,0,0)'); this.vignette.addColorStop(1, 'rgba(0,5,15,0.55)');
  }
  zmin() { return Math.max(this.w / 360, this.h / (this.W.Y1 - this.W.Y0)); }
  clampCam(o) {
    const z = (o.z = o.z !== undefined ? clamp(o.z, this.zmin(), 320) : o.z);
    const hw = this.w / 2 / z, hh = this.h / 2 / z;
    o.x = clamp(o.x, -180 + hw, 180 - hw); o.y = clamp(o.y, this.W.Y0 + hh, this.W.Y1 - hh);
    return o;
  }
  toWorld(sx, sy) { return [this.cx + (sx - this.w / 2) / this.z, this.cy + (sy - this.h / 2) / this.z]; }
  toScreen(x, y) { return [(x - this.cx) * this.z + this.w / 2, (y - this.cy) * this.z + this.h / 2]; }
  flyTo(x, y, z, dur = 1.6) {
    const t = this.clampCam({ x, y, z });
    this.anim = { t0: performance.now() / 1000, dur, a: { x: this.cx, y: this.cy, z: this.z }, b: t };
  }
  stepCamera(dt) {
    if (this.anim) {
      const { t0, dur, a, b } = this.anim, u = clamp((performance.now() / 1000 - t0) / dur, 0, 1), e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
      const lz = Math.log(a.z) + (Math.log(b.z) - Math.log(a.z)) * e;
      this.z = this.tz = Math.exp(lz); this.cx = this.tcx = a.x + (b.x - a.x) * e; this.cy = this.tcy = a.y + (b.y - a.y) * e;
      if (u >= 1) this.anim = null;
      return;
    }
    if (this.mode === 'menu') this.tcx += dt * 2.2 * (this.drift || 1);
    if (!this.drag) { this.tcx += this.vx * dt; this.tcy += this.vy * dt; const f = Math.exp(-dt * 4); this.vx *= f; this.vy *= f; }
    const t = this.clampCam({ x: this.tcx, y: this.tcy, z: this.tz });
    if (this.mode === 'menu' && Math.abs(t.x - this.tcx) > 1e-6) this.drift = -(this.drift || 1);
    this.tcx = t.x; this.tcy = t.y; this.tz = t.z;
    const k = 1 - Math.exp(-dt * 14), lz = Math.log(this.z) + (Math.log(this.tz) - Math.log(this.z)) * k;
    this.cx += (this.tcx - this.cx) * k; this.cy += (this.tcy - this.cy) * k; this.z = Math.exp(lz);
    const c = this.clampCam({ x: this.cx, y: this.cy, z: this.z }); this.cx = c.x; this.cy = c.y; this.z = c.z;
  }
  zoomAt(sx, sy, f) {
    const [wx, wy] = [this.tcx + (sx - this.w / 2) / this.tz, this.tcy + (sy - this.h / 2) / this.tz];
    this.tz = clamp(this.tz * f, this.zmin(), 320);
    this.tcx = wx - (sx - this.w / 2) / this.tz; this.tcy = wy - (sy - this.h / 2) / this.tz;
    this.anim = null;
  }
  bindInput() {
    const pts = new Map(), cv = this.cv;
    let down = null, pinch = null, last = null;
    cv.addEventListener('pointerdown', e => {
      if (this.mode === 'menu') return;
      cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]);
      this.anim = null; this.vx = this.vy = 0;
      if (pts.size === 1) { down = { x: e.clientX, y: e.clientY, t: performance.now(), moved: 0 }; last = [e.clientX, e.clientY, performance.now()]; this.drag = true; }
      if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]) }; }
    });
    cv.addEventListener('pointermove', e => {
      if (this.mode === 'menu') return;
      if (!pts.has(e.pointerId)) { this.hoverAt(e.clientX, e.clientY); return; }
      const prev = pts.get(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 2 && pinch) {
        const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        this.zoomAt((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, d / pinch.d); pinch.d = d; if (down) down.moved = 99; return;
      }
      const dx = e.clientX - prev[0], dy = e.clientY - prev[1];
      if (down) down.moved += Math.abs(dx) + Math.abs(dy);
      this.tcx -= dx / this.z; this.tcy -= dy / this.z; this.cx -= dx / this.z; this.cy -= dy / this.z;
      const now = performance.now(), ddt = Math.max(1, now - last[2]) / 1000;
      this.vx = -(e.clientX - last[0]) / this.z / ddt * 0.5; this.vy = -(e.clientY - last[1]) / this.z / ddt * 0.5; last = [e.clientX, e.clientY, now];
    });
    const up = e => {
      if (!pts.has(e.pointerId)) return;
      pts.delete(e.pointerId);
      if (pts.size < 2) pinch = null;
      if (pts.size === 0) {
        this.drag = false;
        if (performance.now() - last[2] > 80) this.vx = this.vy = 0;
        if (down && down.moved < 6) { const [x, y] = this.toWorld(e.clientX, e.clientY); this.onClick(x, y, this.W.provAt(x, y)); }
        down = null;
      }
    };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', e => { e.preventDefault(); if (this.mode !== 'menu') this.zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016))); }, { passive: false });
  }
  hoverAt(sx, sy) {
    const [x, y] = this.toWorld(sx, sy), p = this.W.provAt(x, y), c = p ? this.owner[p.id] : -1;
    if (c !== this.hover) { this.hover = c; this.onHover(c); }
    this.cv.style.cursor = c >= 0 ? 'pointer' : 'grab';
  }

  // ---------- geometry caches ----------
  layers(k, view) {
    const { W } = this, o = this.owner, G = this.G, all = k <= 1;
    const key = k + ':' + this.ver;
    if (all && this.cache.has(key)) return this.cache.get(key);
    const vis = W.provs.filter(p => all || (p.bbox[2] > view[0] && p.bbox[0] < view[2] && p.bbox[3] > view[1] && p.bbox[1] < view[3]));
    const L = { land: new Path2D(), own: new Map(), bArcs: [], coast: new Path2D(), inner: new Path2D(), vis };
    for (const p of vis) {
      const path = W.provPath(p, k), c = o[p.id];
      L.land.addPath(path);
      if (!L.own.has(c)) L.own.set(c, new Path2D());
      L.own.get(c).addPath(path);
    }
    for (const a of W.arcs) {
      if (!all && !(a.bbox[2] > view[0] && a.bbox[0] < view[2] && a.bbox[3] > view[1] && a.bbox[1] < view[3])) continue;
      const P = W.arcPath(a, k);
      if (a.R < 0) { L.coast.addPath(P); continue; }
      const ca = o[a.L], cb = o[a.R];
      if (ca === cb) L.inner.addPath(P);
      else L.bArcs.push([a, !!(G && G.war(ca, cb))]);
    }
    if (all) { for (const k2 of this.cache.keys()) if (k2.startsWith(k + ':')) this.cache.delete(k2); this.cache.set(key, L); }
    return L;
  }
  // how far a province has been overrun (0..1), smoothed between daily combat ticks
  shown(id) {
    const G = this.G, a = G.prog[id], b = G.prog0[id], f = G.day - Math.floor(G.day);
    return clamp(a + (a - b) * f, 0, 1);
  }
  sieges(L, k) {
    const G = this.G, o = this.owner, out = [];
    if (!G) return out;
    for (const p of L.vis) {
      if (G.prog[p.id] <= 0 && G.prog0[p.id] <= 0) continue;
      const s = G.sieger[p.id], ow = o[p.id];
      if (s < 0 || !G.war(s, ow)) continue;
      const v = this.shown(p.id); if (v < 0.004) continue;
      let arcs = p.arcs.filter(a => { const q = a.L === p.id ? a.R : a.L; return q >= 0 && G.war(o[q], ow); }), sea = false;
      if (!arcs.length) { // landing from the sea: grow from the coast facing the attackers
        const at = G.tokens.filter(t => t.E === p.id && t.st === 'fight');
        const tx = at.length ? at.reduce((m, t) => m + t.x, 0) / at.length : p.x, ty = at.length ? at.reduce((m, t) => m + t.y, 0) / at.length : p.y;
        const cs = p.arcs.filter(a => a.R < 0).map(a => [a, Math.hypot((a.bbox[0] + a.bbox[2]) / 2 - tx, (a.bbox[1] + a.bbox[3]) / 2 - ty)]);
        const dm = Math.min(...cs.map(c => c[1]));
        arcs = cs.filter(c => c[1] < dm + 1.2).map(c => c[0]); sea = true;
      }
      if (!arcs.length) continue;
      const [r, fx, fy] = this.reachOf(p, arcs);
      out.push({ p, s, v, arcs, sea, w: 2 * v * r, fx, fy });
    }
    return out;
  }
  reachOf(p, arcs) { // farthest point of the province from the attacking edge
    const key = p.id + ':' + arcs.map(a => a.id).join(',');
    let m = this.reach.get(key);
    if (m !== undefined) return m;
    const pts = arcs.map(a => a.lod[2]);
    let best = 0, fx = p.x, fy = p.y, bi = 0, bc = -1; // also find a point well inside that the front reaches last
    const dist = (x, y) => { let d = 1e18; for (const q of pts) for (let j = 0; j < q.length; j += 2) d = Math.min(d, (x - q[j]) ** 2 + (y - q[j + 1]) ** 2); return d; };
    for (const r of p.poly) for (let i = 0; i < r.length; i += 2) best = Math.max(best, dist(r[i], r[i + 1]));
    const b = p.bbox;
    for (let i = 1; i < 12; i++) for (let j = 1; j < 12; j++) {
      const x = b[0] + (b[2] - b[0]) * i / 12, y = b[1] + (b[3] - b[1]) * j / 12;
      if (this.W.provAt(x, y) !== p) continue;
      const d = dist(x, y); best = Math.max(best, d);
      if (d > bc) { bc = d; fx = x; fy = y; }
    }
    m = [Math.sqrt(best) * 1.04 + 0.02, fx, fy];
    if (this.reach.size > 4000) this.reach.clear();
    this.reach.set(key, m); return m;
  }
  computeLabels() {
    const { W } = this, o = this.owner, seen = new Uint8Array(W.provs.length), best = new Map();
    for (const p of W.provs) {
      if (seen[p.id]) continue;
      const c = o[p.id], stack = [p.id]; seen[p.id] = 1;
      let A = 0, X = 0, Y = 0, hasCap = false;
      const cap = this.G ? this.G.C[c].cap : W.countries[c].cap;
      while (stack.length) {
        const q = W.provs[stack.pop()]; A += q.area; X += q.x * q.area; Y += q.y * q.area; if (q.id === cap) hasCap = true;
        for (const n of q.nb) if (!seen[n] && o[n] === c) { seen[n] = 1; stack.push(n); }
      }
      const prev = best.get(c);
      if (!prev || (!prev.cap && (hasCap || prev.A < A))) best.set(c, { c, A, x: X / A, y: Y / A, cap: hasCap });
    }
    // keep the anchor on land owned by the country
    for (const L of best.values()) {
      const p = W.provAt(L.x, L.y);
      if (!p || o[p.id] !== L.c) {
        let bp = null, bd = 1e9;
        for (const q of W.provs) if (o[q.id] === L.c) { const d = Math.hypot(q.x - L.x, q.y - L.y); if (d < bd) { bd = d; bp = q; } }
        if (bp) { L.x = bp.x; L.y = bp.y; }
      }
    }
    this.labels = [...best.values()]; this.labelVer = this.ver;
  }

  // ---------- frame ----------
  draw(dt) {
    this.stepCamera(dt);
    const { ctx, W, dpr } = this, z = this.z, k = lodFor(z), now = performance.now() / 1000, G = this.G;
    const view = [this.cx - this.w / 2 / z, this.cy - this.h / 2 / z, this.cx + this.w / 2 / z, this.cy + this.h / 2 / z];
    if (G && G.dirtyOwners.size) G.dirtyOwners.clear();
    const L = this.layers(k, view);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#030b17'; ctx.fillRect(0, 0, this.cv.width, this.cv.height);
    ctx.setTransform(dpr * z, 0, 0, dpr * z, dpr * (this.w / 2 - this.cx * z), dpr * (this.h / 2 - this.cy * z));
    ctx.imageSmoothingQuality = 'high';
    const H = W.Y1 - W.Y0;
    // ocean
    blit(ctx, W.ocean, view, W);
    if (z > 7) {
      const m = new DOMMatrix().translateSelf(now * 0.15, now * 0.04).scaleSelf(0.012);
      this.waves.setTransform(m); ctx.globalAlpha = 0.12 * smooth(7, 16, z); ctx.fillStyle = this.waves;
      ctx.fillRect(view[0], view[1], view[2] - view[0], view[3] - view[1]); ctx.globalAlpha = 1;
    }
    ctx.lineJoin = ctx.lineCap = 'round';
    if (z > 2.5) { ctx.strokeStyle = `rgba(140,210,255,${0.08 + 0.1 * smooth(3, 20, z)})`; ctx.lineWidth = 7 / z; ctx.stroke(L.coast); ctx.lineWidth = 3 / z; ctx.stroke(L.coast); }
    // land texture
    ctx.save(); ctx.clip(L.land, 'evenodd');
    blit(ctx, z > 8 && W.landHi ? W.landHi : W.landLo, view, W);
    if (z > 12) {
      this.grain.setTransform(new DOMMatrix().scaleSelf(0.01)); ctx.globalCompositeOperation = 'overlay';
      ctx.globalAlpha = 0.45 * smooth(12, 40, z); ctx.fillStyle = this.grain; ctx.fillRect(view[0], view[1], view[2] - view[0], view[3] - view[1]);
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
    ctx.restore();
    // political colours: drawn opaque off-screen (advancing fronts eat into provinces), then blended
    const alpha = this.mode === 'menu' ? 0.4 : 0.66 - 0.24 * smooth(4, 40, z);
    const T = [dpr * z, 0, 0, dpr * z, dpr * (this.w / 2 - this.cx * z), dpr * (this.h / 2 - this.cy * z)];
    const S = this.sieges(L, k), pg = this.polG;
    this.S = new Map(S.map(g => [g.p.id, g]));
    pg.setTransform(1, 0, 0, 1, 0, 0); pg.clearRect(0, 0, this.pol.width, this.pol.height); pg.setTransform(...T);
    for (const [c, P] of L.own) { pg.fillStyle = W.countries[c].color; pg.fill(P, 'evenodd'); }
    pg.lineCap = pg.lineJoin = 'round';
    for (const g of S) {
      pg.save(); pg.clip(W.provPath(g.p, k), 'evenodd');
      pg.strokeStyle = W.countries[g.s].color; pg.lineWidth = g.w;
      for (const a of g.arcs) pg.stroke(W.arcPath(a, k));
      pg.restore();
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = alpha; ctx.drawImage(this.pol, 0, 0); ctx.globalAlpha = 1; ctx.setTransform(...T);
    if (this.mode === 'select' && this.hover >= 0 && L.own.get(this.hover)) { ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.fill(L.own.get(this.hover), 'evenodd'); }
    // borders (arcs being overrun are replaced by the moving front edge)
    const ex = new Set(); for (const g of S) if (!g.sea) for (const a of g.arcs) ex.add(a.id);
    const sig = [...ex].sort((x, y) => x - y).join(',');
    if (this.bL !== L || this.bSig !== sig) {
      const border = new Path2D(), front = new Path2D();
      for (const [a, f] of L.bArcs) { if (ex.has(a.id)) continue; const P = W.arcPath(a, k); border.addPath(P); if (f) front.addPath(P); }
      this.bL = L; this.bSig = sig; this.bP = { border, front };
    }
    const { border, front } = this.bP;
    if (z > 6) { ctx.strokeStyle = `rgba(20,20,20,${0.22 * smooth(6, 14, z)})`; ctx.lineWidth = 0.8 / z; ctx.stroke(L.inner); }
    ctx.strokeStyle = 'rgba(12,12,18,0.9)'; ctx.lineWidth = (z < 5 ? 1.2 : 1.8) / z; ctx.stroke(border);
    if (z > 5) { ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 0.6 / z; ctx.stroke(border); }
    ctx.strokeStyle = 'rgba(8,24,40,0.75)'; ctx.lineWidth = 0.9 / z; ctx.stroke(L.coast);
    if (G) {
      const pulse = 0.55 + 0.35 * Math.sin(now * 5), glow = `rgba(255,60,40,${0.35 * pulse})`, line = 'rgba(255,120,80,0.95)';
      ctx.strokeStyle = glow; ctx.lineWidth = 7 / z; ctx.stroke(front);
      ctx.strokeStyle = line; ctx.lineWidth = 1.8 / z; ctx.stroke(front);
      if (S.length) { // the advancing edge inside each province under attack
        const rg = this.rimG;
        rg.setTransform(1, 0, 0, 1, 0, 0); rg.clearRect(0, 0, this.rim.width, this.rim.height); rg.setTransform(...T);
        rg.lineCap = rg.lineJoin = 'round';
        const ring = (g, wd, color, op) => {
          rg.globalCompositeOperation = op; rg.strokeStyle = color; rg.lineWidth = wd;
          for (const a of g.arcs) rg.stroke(W.arcPath(a, k));
        };
        for (const g of S) {
          rg.save(); rg.clip(W.provPath(g.p, k), 'evenodd');
          ring(g, g.w + 1.8 / z, line, 'source-over');
          if (g.w > 1.8 / z) ring(g, g.w - 1.8 / z, '#000', 'destination-out');
          ring(g, g.w + 7 / z, glow, 'destination-over');
          if (g.w > 7 / z) ring(g, g.w - 7 / z, '#000', 'destination-out');
          rg.restore();
        }
        rg.globalCompositeOperation = 'source-over';
        ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(this.rim, 0, 0); ctx.setTransform(...T);
      }
    }
    const selPath = this.sel >= 0 && L.own.get(this.sel);
    if (selPath) {
      ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 2.4 / z; ctx.shadowColor = '#fff'; ctx.shadowBlur = 12 * dpr;
      ctx.stroke(selPath); ctx.shadowBlur = 0;
    }
    // ---------- screen space ----------
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (this.labelVer !== this.ver && (!this.labels || !this.labelT || now - this.labelT > 0.4)) { this.computeLabels(); this.labelT = now; }
    if (this.mode !== 'menu') this.drawCities(L, z, now);
    this.drawLabels(z);
    if (G && this.mode === 'game') { this.drawTokens(z, now, dt, view); this.drawFx(now, z); }
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = this.vignette; ctx.fillRect(0, 0, this.cv.width, this.cv.height);
  }
  drawCities(L, z, now) {
    const { ctx, W } = this, G = this.G;
    if (z > 22) { // towns
      ctx.fillStyle = 'rgba(255,245,220,0.8)'; ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 1;
      for (const p of L.vis) { const [x, y] = this.toScreen(p.x, p.y); ctx.beginPath(); ctx.arc(x, y, 2.2, 0, 7); ctx.fill(); ctx.stroke(); }
    }
    if (z < 3.2) return;
    const s = clamp(z * 0.5, 4, 9);
    for (const c of W.countries) {
      if (G && !G.C[c.id].alive) continue;
      const cap = W.provs[G ? G.C[c.id].cap : c.cap];
      const [x, y] = this.toScreen(cap.x, cap.y);
      if (x < -20 || y < -20 || x > this.w + 20 || y > this.h + 20) continue;
      star(ctx, x, y, s, s * 0.45); ctx.fillStyle = '#ffd34d'; ctx.fill(); ctx.lineWidth = 1.2; ctx.strokeStyle = 'rgba(40,20,0,0.9)'; ctx.stroke();
    }
  }
  drawLabels(z) {
    const { ctx, W } = this;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const L of this.labels) {
      if (this.G && !this.G.C[L.c].alive) continue;
      const px = Math.sqrt(L.A) * z * 0.2;
      const size = Math.min(px, 34), a = smooth(7, 11, px) * (1 - smooth(110, 220, px));
      if (a <= 0.01) continue;
      const [x, y] = this.toScreen(L.x, L.y);
      if (x < -200 || x > this.w + 200 || y < -50 || y > this.h + 50) continue;
      ctx.font = `800 ${size.toFixed(1)}px ${FONT}`;
      ctx.letterSpacing = (size * 0.08).toFixed(1) + 'px';
      ctx.globalAlpha = a; ctx.lineWidth = Math.max(2, size * 0.18); ctx.strokeStyle = 'rgba(0,0,0,0.65)';
      ctx.strokeText(W.countries[L.c].name, x, y); ctx.fillStyle = '#fff'; ctx.fillText(W.countries[L.c].name, x, y);
    }
    ctx.globalAlpha = 1; ctx.letterSpacing = '0px';
  }
  drawTokens(z, now, dt, view) {
    const { ctx, W } = this, G = this.G, me = G.player, own = this.owner;
    const fw = clamp(8 + z * 0.7, 14, 40), fh = fw * 0.72;
    // dashed routes for armies sent to help another country
    ctx.setLineDash([6, 6]); ctx.lineDashOffset = -now * 18; ctx.lineWidth = 1.6;
    for (const t of G.tokens) {
      if ((t.nat === t.side && t.nat !== me && t.side !== me) || (t.st !== 'move' && t.st !== 'return')) continue;
      if (t.nat === t.side && Math.hypot(t.tx - t.x, t.ty - t.y) * z < 30) continue;
      const [x, y] = this.toScreen(t.x, t.y), [tx, ty] = this.toScreen(t.tx, t.ty);
      ctx.strokeStyle = t.nat !== t.side ? 'rgba(255,215,90,0.85)' : 'rgba(255,255,255,0.45)';
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(tx, ty); ctx.stroke();
      ctx.beginPath(); ctx.arc(tx, ty, 3, 0, 7); ctx.fillStyle = ctx.strokeStyle; ctx.fill();
    }
    ctx.setLineDash([]);
    const list = G.tokens.filter(t => {
      if (t.x < view[0] - 2 || t.x > view[2] + 2 || t.y < view[1] - 2 || t.y > view[3] + 2) return false;
      if (z > 9) return true;
      return t.nat === me || t.side === me || t.nat !== t.side || G.enemies(t.side).length > 0;
    });
    // a flag may only be shown on land of its own side (or at sea), never on enemy land
    const friendly = (t, sx, sy) => {
      const [wx, wy] = this.toWorld(sx, sy);
      if (!W.isLand(wx, wy)) return true;
      const p = W.provAt(wx, wy);
      return !p || !G.war(t.side, own[p.id]);
    };
    // merge same flags standing together, then push overlapping flags apart
    const items = [];
    for (const t of list) {
      if (t._v !== this.ver || Math.abs(t._x - t.x) + Math.abs(t._y - t.y) > 0.12) {
        const p = W.isLand(t.x, t.y) && W.provAt(t.x, t.y);
        t._ok = !p || !G.war(t.side, own[p.id]); t._p = p ? p.id : -1; t._v = this.ver; t._x = t.x; t._y = t.y;
      }
      if (!t._ok) continue;
      let wx = t.x, wy = t.y;
      const g = this.S && this.S.get(t._p);
      if (g && g.s !== t.side) { // front is pushing into this province: stay out of the part already overrun
        let d = 1e18;
        for (const a of g.arcs) { const q = a.lod[2]; for (let j = 0; j < q.length; j += 2) d = Math.min(d, (wx - q[j]) ** 2 + (wy - q[j + 1]) ** 2); }
        if (Math.sqrt(d) < g.w / 2 + fw * 0.6 / z) { const j = ((t.id * 37) % 7 - 3) * 0.05; wx = g.fx + j; wy = g.fy - j; }
      }
      const [x, y] = this.toScreen(wx, wy);
      if (items.some(o => o.t.nat === t.nat && o.t.side === t.side && Math.abs(o.bx - x) < 4 && Math.abs(o.by - y) < 4)) continue;
      items.push({ t, bx: x, by: y, x, y });
    }
    const IW = fw + 4, IH = fh + 4;
    for (let it = 0; it < 4; it++) for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
      const a = items[i], b = items[j], dx = b.x - a.x, dy = b.y - a.y, ox = IW - Math.abs(dx), oy = IH - Math.abs(dy);
      if (ox <= 0 || oy <= 0) continue;
      if (ox < oy) { const s = (dx >= 0 ? 1 : -1) * ox / 2; a.x -= s; b.x += s; } else { const s = (dy >= 0 ? 1 : -1) * oy / 2; a.y -= s; b.y += s; }
    }
    const k = Math.min(1, dt * 8);
    for (const o of items) {
      if ((o.x !== o.bx || o.y !== o.by) && !friendly(o.t, o.x, o.y)) { o.x = o.bx; o.y = o.by; }
      const t = o.t; t.ox = (t.ox || 0) + (o.x - o.bx - (t.ox || 0)) * k; t.oy = (t.oy || 0) + (o.y - o.by - (t.oy || 0)) * k;
      o.x = o.bx + t.ox; o.y = o.by + t.oy;
    }
    items.sort((a, b) => a.y - b.y);
    for (const o of items) {
      const t = o.t, bx = o.x - fw / 2, by = o.y - fh / 2, foreign = t.nat !== t.side;
      ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(bx - 1, by + 1, fw + 3, fh + 3);
      drawFlag(ctx, W, t.nat, bx, by, fw, fh);
      ctx.lineWidth = foreign ? 2 : 1; ctx.strokeStyle = foreign ? '#ffd45a' : 'rgba(255,255,255,0.75)'; ctx.strokeRect(bx - 0.5, by - 0.5, fw + 1, fh + 1);
      if (t.st === 'fight' && z > 5 && Math.random() < dt * 0.9 && this.fx.length < 160) { // shelling on the front ahead
        const e = W.provs[t.E], u = 0.45 + Math.random() * 0.4;
        this.fx.push({ x: t.x + (e.x - t.x) * u + (Math.random() - 0.5) * 0.6, y: t.y + (e.y - t.y) * u + (Math.random() - 0.5) * 0.6, t0: now, s: 0.6 + Math.random() * 0.8 });
      }
    }
  }
  drawFx(now, z) {
    const { ctx } = this;
    this.fx = this.fx.filter(f => now - f.t0 < 1.6);
    for (const f of this.fx) {
      const a = (now - f.t0) / 1.6, [x, y] = this.toScreen(f.x, f.y), r = clamp(z * 0.06, 2.5, 14) * f.s;
      ctx.fillStyle = `rgba(70,70,70,${0.45 * (1 - a)})`; ctx.beginPath(); ctx.arc(x + a * 6, y - a * r * 2.2, r * (0.8 + a * 1.6), 0, 7); ctx.fill();
      if (a < 0.3) {
        const b = a / 0.3, g = ctx.createRadialGradient(x, y, 0, x, y, r * (0.6 + b * 1.2));
        g.addColorStop(0, `rgba(255,250,210,${1 - b})`); g.addColorStop(0.4, `rgba(255,150,40,${0.9 * (1 - b)})`); g.addColorStop(1, 'rgba(255,60,0,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * (0.6 + b * 1.2), 0, 7); ctx.fill();
      }
    }
  }
}

function blit(ctx, img, view, W) { // draw only the visible part of a world-sized image
  const H = W.Y1 - W.Y0, sx = img.width / 360, sy = img.height / H;
  const x0 = clamp(view[0], -180, 180), x1 = clamp(view[2], -180, 180), y0 = clamp(view[1], W.Y0, W.Y1), y1 = clamp(view[3], W.Y0, W.Y1);
  const a = Math.max(0, Math.floor((x0 + 180) * sx) - 1), b = Math.max(0, Math.floor((y0 - W.Y0) * sy) - 1);
  const c = Math.min(img.width, Math.ceil((x1 + 180) * sx) + 1), d = Math.min(img.height, Math.ceil((y1 - W.Y0) * sy) + 1);
  if (c <= a || d <= b) return;
  ctx.drawImage(img, a, b, c - a, d - b, a / sx - 180, b / sy + W.Y0, (c - a) / sx, (d - b) / sy);
}
function star(ctx, x, y, R, r) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r : R; ctx.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
  ctx.closePath();
}
