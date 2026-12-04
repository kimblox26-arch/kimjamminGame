// Builds ../data/world.json: countries split into provinces, stored as a shared-arc topology.
// Source: Natural Earth 1:50m via world-atlas (public domain). Run: node build-map.mjs
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const topo = require('world-atlas/countries-50m.json');
const tc = require('topojson-client');
const { Delaunay } = require('d3-delaunay');
const pc = require('polygon-clipping');
const iso = require('i18n-iso-countries');

let seed = 20261204;
const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
const D2R = Math.PI / 180, LATMIN = -60, LATMAX = 84;
const proj = ([lon, lat]) => {
  lat = Math.max(LATMIN, Math.min(LATMAX, lat));
  return [lon, -1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * lat * D2R)) / D2R];
};
const YMIN = proj([0, LATMAX])[1], YMAX = proj([0, LATMIN])[1];

// ---------- countries ----------
const DEP = { GL: 'DK', FO: 'DK', PR: 'US', GU: 'US', MP: 'US', VI: 'US', AS: 'US', NC: 'FR', PF: 'FR', TF: 'FR', PM: 'FR', WF: 'FR', BL: 'FR', MF: 'FR',
  FK: 'GB', GS: 'GB', BM: 'GB', KY: 'GB', TC: 'GB', VG: 'GB', JE: 'GB', GG: 'GB', IM: 'GB', IO: 'GB', SH: 'GB', AI: 'GB', MS: 'GB', PN: 'GB',
  HK: 'CN', MO: 'CN', AX: 'FI', NF: 'AU', HM: 'AU', CW: 'NL', AW: 'NL', SX: 'NL', AQ: null };
const NAMED = { Somaliland: 'SO', 'N. Cyprus': 'CY', 'Siachen Glacier': 'IN', Kosovo: 'XK', 'Indian Ocean Ter.': null };
const ko = new Intl.DisplayNames(['ko'], { type: 'region' });
const NAME_FIX = { XK: '코소보', PS: '팔레스타인', CD: '콩고민주공화국', CG: '콩고', CF: '중앙아프리카', BA: '보스니아', DO: '도미니카공화국', AE: '아랍에미리트', SS: '남수단', EH: '서사하라', MK: '북마케도니아', VA: '바티칸', TL: '동티모르', KP: '북한', KR: '대한민국', US: '미국', GB: '영국' };

const box = (a, b) => [[[a, -90], [b, -90], [b, 90], [a, 90], [a, -90]]];
function fixDateline(p) {
  if (!p.some(r => r.some((q, i) => i && Math.abs(q[0] - r[i - 1][0]) > 180))) return [p];
  const u = p.map(r => r.map(([x, y]) => [x < 0 ? x + 360 : x, y]));
  return [...pc.intersection(u, box(0, 180)), ...pc.intersection(u, box(180, 360)).map(q => q.map(r => r.map(([x, y]) => [x - 360, y])))];
}
const feats = tc.feature(topo, topo.objects.countries).features;
const C = new Map(); // code -> {code, polys(lon/lat), km2}
for (const f of feats) {
  let code = f.id ? iso.numericToAlpha2(f.id) : NAMED[f.properties.name];
  if (code === undefined) code = NAMED[f.properties.name];
  if (!code) continue;
  if (code in DEP) { code = DEP[code]; if (!code) continue; }
  const g = f.geometry; if (!g) continue;
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  if (!C.has(code)) C.set(code, { code, polys: [], fid: [] });
  const c = C.get(code);
  for (const p of polys) if (p[0].some(q => q[1] > LATMIN + 0.5)) c.polys.push(...fixDateline(p));
  c.fid.push(f);
}
const km2 = poly => { // equal-area shoelace (x=lon rad, y=sin lat)
  let s = 0;
  poly.forEach((ring, i) => {
    let a = 0;
    for (let j = 0, k = ring.length - 1; j < ring.length; k = j++)
      a += (ring[k][0] - ring[j][0]) * D2R * (Math.sin(ring[k][1] * D2R) + Math.sin(ring[j][1] * D2R)) / 2;
    s += (i ? -1 : 1) * Math.abs(a);
  });
  return s * 6371 * 6371;
};
for (const c of C.values()) c.km2 = c.polys.reduce((s, p) => s + km2(p), 0);
// tiny countries: merge into a land neighbour, or drop islands
const nb = tc.neighbors(topo.objects.countries.geometries);
const featCode = new Map();
feats.forEach((f, i) => { for (const c of C.values()) if (c.fid.includes(f)) featCode.set(i, c.code); });
for (const c of [...C.values()].sort((a, b) => a.km2 - b.km2)) {
  if (c.km2 >= 600) break;
  const idx = feats.findIndex(f => c.fid.includes(f));
  const ns = [...new Set(nb[idx].map(i => featCode.get(i)).filter(k => k && k !== c.code && C.has(k)))];
  if (ns.length && c.km2 < 600) { const t = C.get(ns.sort((a, b) => C.get(b).km2 - C.get(a).km2)[0]); t.polys.push(...c.polys); }
  else if (c.km2 >= 250) continue;
  C.delete(c.code);
  for (const [i, k] of featCode) if (k === c.code) featCode.delete(i);
}
const countries = [...C.values()].sort((a, b) => b.km2 - a.km2);
console.log('countries', countries.length);

// ---------- seeds + provinces ----------
const ringArea = r => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] - r[i][0]) * (r[j][1] + r[i][1]); return Math.abs(a / 2); };
const polyArea = p => p.reduce((s, r, i) => s + (i ? -1 : 1) * ringArea(r), 0);
const pip = (x, y, rings) => {
  let ins = false;
  for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) ins = !ins;
  }
  return ins;
};
const bboxOf = rings => { let a = [1e9, 1e9, -1e9, -1e9]; for (const r of rings) for (const [x, y] of r) { a[0] = Math.min(a[0], x); a[1] = Math.min(a[1], y); a[2] = Math.max(a[2], x); a[3] = Math.max(a[3], y); } return a; };
function seedsFor(poly, k) {
  const bb = bboxOf(poly), S = [], want = Math.max(300, 80 * k);
  for (let t = 0; S.length < want && t < want * 400; t++) {
    const x = bb[0] + rnd() * (bb[2] - bb[0]), y = bb[1] + rnd() * (bb[3] - bb[1]);
    if (pip(x, y, poly)) S.push([x, y]);
  }
  if (!S.length) S.push(poly[0][0]);
  const seeds = [S[Math.floor(rnd() * S.length)]];
  const dmin = S.map(p => (p[0] - seeds[0][0]) ** 2 + (p[1] - seeds[0][1]) ** 2);
  while (seeds.length < k) {
    let bi = 0; for (let i = 1; i < S.length; i++) if (dmin[i] > dmin[bi]) bi = i;
    seeds.push(S[bi]);
    S.forEach((p, i) => { dmin[i] = Math.min(dmin[i], (p[0] - S[bi][0]) ** 2 + (p[1] - S[bi][1]) ** 2); });
  }
  for (let it = 0; it < 6; it++) {
    const acc = seeds.map(() => [0, 0, 0, null]);
    for (const p of S) {
      let bi = 0, bd = 1e18;
      seeds.forEach((s, i) => { const d = (p[0] - s[0]) ** 2 + (p[1] - s[1]) ** 2; if (d < bd) { bd = d; bi = i; } });
      const a = acc[bi]; a[0] += p[0]; a[1] += p[1]; a[2]++; a[3] = p;
    }
    seeds.forEach((s, i) => {
      const a = acc[i]; if (!a[2]) return;
      const m = [a[0] / a[2], a[1] / a[2]];
      seeds[i] = pip(m[0], m[1], poly) ? m : a[3];
    });
  }
  return seeds;
}

const provs = []; // {c, mp}
countries.forEach((c, ci) => {
  c.pp = c.polys.map(p => p.map(r => r.map(proj)));
  const A = c.pp.reduce((s, p) => s + polyArea(p), 0);
  c.area = A;
  const n = Math.max(1, Math.min(110, Math.round(1 + Math.pow(A / 0.9, 0.6))));
  const per = A / n;
  let seeds = [];
  const parts = c.pp.map(p => [p, polyArea(p)]).sort((a, b) => b[1] - a[1]);
  for (const [p, a] of parts) if (a >= 0.35 * per || (a > 2.5 && a > 0.12 * per)) seeds.push(...seedsFor(p, Math.max(1, Math.round(a / per))));
  if (!seeds.length) seeds = seedsFor(parts[0][0], 1);
  if (seeds.length === 1) { provs.push({ c: ci, mp: c.pp }); return; }
  const bb = bboxOf(c.pp.flat());
  const vor = Delaunay.from(seeds).voronoi([bb[0] - 1, bb[1] - 1, bb[2] + 1, bb[3] + 1]);
  seeds.forEach((s, i) => {
    const cell = vor.cellPolygon(i); if (!cell) return;
    const mp = pc.intersection([cell], c.pp);
    if (mp.length) provs.push({ c: ci, mp });
  });
});
console.log('provinces', provs.length);

// ---------- weld vertices ----------
const EPS = 1e-7, V = [], vgrid = new Map();
const vkey = (x, y) => Math.round(x / 1e-6) + ',' + Math.round(y / 1e-6);
function vid(x, y) {
  const gx = Math.round(x / 1e-6), gy = Math.round(y / 1e-6);
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
    const l = vgrid.get((gx + dx) + ',' + (gy + dy));
    if (l) for (const i of l) if (Math.abs(V[i][0] - x) < EPS && Math.abs(V[i][1] - y) < EPS) return i;
  }
  V.push([x, y]); const k = vkey(x, y);
  (vgrid.get(k) || vgrid.set(k, []).get(k)).push(V.length - 1);
  return V.length - 1;
}
for (const p of provs) p.rings = p.mp.flat().map(r => r.slice(0, -1).map(([x, y]) => vid(x, y)));
// ---------- split edges at T-junctions ----------
const G = 0.25, cg = new Map();
V.forEach(([x, y], i) => { const k = Math.floor(x / G) + ',' + Math.floor(y / G); (cg.get(k) || cg.set(k, []).get(k)).push(i); });
let tj = 0;
for (const p of provs) p.rings = p.rings.map(r => {
  const out = [];
  for (let i = 0; i < r.length; i++) {
    const a = r[i], b = r[(i + 1) % r.length]; out.push(a);
    const [ax, ay] = V[a], [bx, by] = V[b], dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
    if (!L2) continue;
    const ins = [];
    for (let gx = Math.floor((Math.min(ax, bx) - EPS) / G); gx <= Math.floor((Math.max(ax, bx) + EPS) / G); gx++)
      for (let gy = Math.floor((Math.min(ay, by) - EPS) / G); gy <= Math.floor((Math.max(ay, by) + EPS) / G); gy++)
        for (const v of cg.get(gx + ',' + gy) || []) {
          if (v === a || v === b) continue;
          const t = ((V[v][0] - ax) * dx + (V[v][1] - ay) * dy) / L2;
          if (t <= 1e-9 || t >= 1 - 1e-9) continue;
          const ex = ax + t * dx - V[v][0], ey = ay + t * dy - V[v][1];
          if (ex * ex + ey * ey < 4 * EPS * EPS) ins.push([t, v]);
        }
    ins.sort((u, w) => u[0] - w[0]).forEach(([, v]) => out.push(v)); tj += ins.length;
  }
  return out;
}).map(r => {
  let ch = true;
  while (ch && r.length >= 3) {
    ch = false;
    for (let i = 0; i < r.length && r.length >= 3; i++) {
      const a = r[i], b = r[(i + 1) % r.length], c = r[(i + 2) % r.length];
      if (a === b) { r.splice((i + 1) % r.length, 1); ch = true; break; }
      if (a === c) { r.splice(Math.max((i + 1) % r.length, (i + 2) % r.length), 1); r.splice(Math.min((i + 1) % r.length, (i + 2) % r.length), 1); ch = true; break; }
    }
  }
  return r;
}).filter(r => r.length >= 3);
console.log('vertices', V.length, 't-junctions', tj);

// ---------- topology: shared arcs ----------
const ek = (a, b) => a < b ? a * 1048576 + b : b * 1048576 + a;
const E = new Map(), inc = new Map();
provs.forEach((p, pi) => p.rings.forEach(r => r.forEach((a, i) => {
  const b = r[(i + 1) % r.length], k = ek(a, b);
  let e = E.get(k);
  if (!e) { E.set(k, e = { a, b, P: [] }); for (const v of [a, b]) (inc.get(v) || inc.set(v, []).get(v)).push(k); }
  if (!e.P.includes(pi)) e.P.push(pi);
})));
const pairKey = k => E.get(k).P.slice(0, 2).sort((x, y) => x - y).join(',');
const isJ = v => { const l = inc.get(v); return l.length !== 2 || pairKey(l[0]) !== pairKey(l[1]); };
const J = new Set(); for (const v of inc.keys()) if (isJ(v)) J.add(v);
const arcs = [], edgeArc = new Map();
function follow(v0, k0) {
  const pts = [v0]; let v = v0, k = k0;
  for (;;) {
    const e = E.get(k), w = e.a === v ? e.b : e.a;
    edgeArc.set(k, [arcs.length, v]); pts.push(w);
    if (J.has(w) || w === v0) break;
    const l = inc.get(w); k = l[0] === k ? l[1] : l[0]; v = w;
  }
  const P = E.get(k0).P;
  arcs.push({ pts, L: P[0], R: P.length > 1 ? P[1] : -1 });
}
for (const v of J) for (const k of inc.get(v)) if (!edgeArc.has(k)) follow(v, k);
for (const [k, e] of E) if (!edgeArc.has(k)) { J.add(e.a); follow(e.a, k); }
for (const p of provs) p.refs = p.rings.map(r => {
  let i0 = r.findIndex(v => J.has(v)), refs = [];
  const rr = r.slice(i0).concat(r.slice(0, i0));
  for (let i = 0; i < rr.length;) {
    const [ai, from] = edgeArc.get(ek(rr[i], rr[(i + 1) % rr.length]));
    refs.push(from === rr[i] ? ai : ~ai); i += arcs[ai].pts.length - 1;
    if (i > rr.length) throw new Error('ring/arc mismatch');
  }
  return refs;
});
console.log('arcs', arcs.length);

// ---------- Visvalingam importance -> LOD levels ----------
const THR = [0.5 / 36, 0.5 / 324, 0.5 / 3025, 0.5 / 160000];
const tri = (a, b, c) => Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2;
function importance(pts) {
  const n = pts.length, A = new Array(n).fill(Infinity), prev = [], next = [];
  for (let i = 0; i < n; i++) { prev[i] = i - 1; next[i] = i + 1; }
  const alive = new Set(); for (let i = 1; i < n - 1; i++) alive.add(i);
  const cur = i => tri(pts[prev[i]], pts[i], pts[next[i]]);
  const area = new Array(n); for (const i of alive) area[i] = cur(i);
  let last = 0;
  while (alive.size) {
    let m = -1; for (const i of alive) if (m < 0 || area[i] < area[m]) m = i;
    last = Math.max(last, area[m]); A[m] = last; alive.delete(m);
    const p = prev[m], q = next[m]; next[p] = q; prev[q] = p;
    if (alive.has(p)) area[p] = cur(p); if (alive.has(q)) area[q] = cur(q);
  }
  return A;
}
const Q = 200, enc = [], lv = [];
arcs.forEach(a => {
  const pts = a.pts.map(v => V[v]);
  const imp = importance(pts);
  if (a.pts[0] === a.pts[a.pts.length - 1]) { // closed loop: keep 2 extra points always
    const best = imp.map((x, i) => [x, i]).slice(1, -1).sort((x, y) => y[0] - x[0]).slice(0, 2);
    for (const [, i] of best) imp[i] = Infinity;
  }
  let px = null, py = null; const out = [], L = [];
  pts.forEach(([x, y], i) => {
    if (imp[i] < THR[3]) return;
    const qx = Math.round((x + 180) * Q), qy = Math.round((y - YMIN) * Q);
    const end = i === 0 || i === pts.length - 1;
    if (!end && qx === px && qy === py) return;
    out.push(px === null ? qx : qx - px, py === null ? qy : qy - py);
    L.push(imp[i] >= THR[0] ? 0 : imp[i] >= THR[1] ? 1 : imp[i] >= THR[2] ? 2 : 3);
    px = qx; py = qy;
  });
  enc.push(out); lv.push(L.join(''));
});

// ---------- centers (pole of inaccessibility, coarse) ----------
const segDist = (x, y, a, b) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy;
  const t = L2 ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / L2)) : 0;
  return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy);
};
provs.forEach(p => {
  const rings = p.rings.map(r => r.map(v => V[v]));
  p.vr = rings;
  // largest outer ring piece is what we care about
  const big = p.mp.map(poly => [poly, polyArea(poly)]).sort((a, b) => b[1] - a[1])[0][0];
  let bb = bboxOf(big), best = null, bd = -1;
  for (let pass = 0; pass < 3; pass++) {
    const N = 14;
    for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
      const x = bb[0] + (bb[2] - bb[0]) * i / N, y = bb[1] + (bb[3] - bb[1]) * j / N;
      if (!pip(x, y, rings)) continue;
      let d = 1e9; for (const r of rings) for (let k = 0; k < r.length; k++) d = Math.min(d, segDist(x, y, r[k], r[(k + 1) % r.length]));
      if (d > bd) { bd = d; best = [x, y]; }
    }
    if (!best) { best = big[0][0]; break; }
    const w = (bb[2] - bb[0]) / 7, h = (bb[3] - bb[1]) / 7;
    bb = [best[0] - w, best[1] - h, best[0] + w, best[1] + h];
  }
  p.center = best;
  p.area = p.mp.reduce((s, q) => s + polyArea(q), 0);
});

// ---------- adjacency ----------
const land = provs.map(() => new Set()), sea = provs.map(() => new Map());
arcs.forEach(a => { if (a.R >= 0 && a.L !== a.R) { land[a.L].add(a.R); land[a.R].add(a.L); } });
const SD = 2.4, sg = new Map();
arcs.forEach(a => { if (a.R >= 0) return; for (const v of a.pts) { const [x, y] = V[v]; const k = Math.floor(x / SD) + ',' + Math.floor(y / SD); (sg.get(k) || sg.set(k, []).get(k)).push([x, y, a.L]); } });
for (const [k, list] of sg) {
  const [gx, gy] = k.split(',').map(Number);
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
    const o = sg.get((gx + dx) + ',' + (gy + dy)); if (!o) continue;
    for (const [x, y, p] of list) for (const [x2, y2, q] of o) {
      if (p >= q || land[p].has(q)) continue;
      const d = Math.hypot(x - x2, y - y2); if (d > SD) continue;
      if (!sea[p].has(q) || sea[p].get(q) > d) { sea[p].set(q, d); sea[q].set(p, d); }
    }
  }
}
const seaN = provs.map(() => new Set());
sea.forEach((m, p) => [...m].sort((a, b) => a[1] - b[1]).slice(0, 4).forEach(([q]) => { seaN[p].add(q); seaN[q].add(p); }));

// ---------- capitals, colors, stats ----------
const CAP = 'US-77.04,38.9 CN116.4,39.9 RU37.6,55.75 IN77.2,28.6 GB-0.13,51.5 FR2.35,48.86 DE13.4,52.52 JP139.7,35.68 KR126.98,37.57 KP125.75,39.03 IT12.5,41.9 CA-75.7,45.42 AU149.13,-35.28 BR-47.88,-15.79 MX-99.13,19.43 TR32.85,39.93 SA46.7,24.7 IR51.39,35.69 IL35.21,31.77 EG31.24,30.04 PK73.05,33.68 ID106.85,-6.2 UA30.52,50.45 PL21.01,52.23 ES-3.7,40.42 TW121.56,25.04 VN105.85,21.03 TH100.5,13.75 NG7.49,9.06 ZA28.19,-25.75 AR-58.38,-34.6 CO-74.07,4.71 SE18.07,59.33 NO10.75,59.91 NL4.9,52.37 BE4.35,50.85 CH7.45,46.95 GR23.73,37.98 DZ3.06,36.75 MA-6.84,34.02 ET38.75,9.03 MM96.13,19.75 SY36.29,33.51 IQ44.37,33.31 AF69.18,34.53 AE54.37,24.45 FI24.94,60.17 PH120.98,14.6 MY101.69,3.14 CL-70.67,-33.45 PE-77.04,-12.05 VE-66.9,10.49 KZ71.43,51.13 CU-82.37,23.11 PT-9.14,38.72 AT16.37,48.21 CZ14.42,50.08 HU19.04,47.5 RO26.1,44.43 BY27.56,53.9 DK12.57,55.68 IE-6.26,53.35 MN106.92,47.92 BD90.41,23.81 NP85.32,27.72 LK79.86,6.93 KE36.82,-1.29 TZ35.74,-6.16 CD15.27,-4.32 AO13.23,-8.84 SD32.53,15.5 LY13.19,32.89 TN10.18,36.81 NZ174.78,-41.29 BO-68.15,-16.5 EC-78.47,-0.18 UZ69.24,41.3 RS20.46,44.82 BG23.32,42.7 GE44.8,41.72 AZ49.87,40.41 AM44.51,40.18 JO35.93,31.95 LB35.5,33.89 YE44.21,15.37 OM58.41,23.59 KW47.98,29.38 QA51.53,25.29 SG103.82,1.35 KH104.92,11.56 LA102.63,17.97';
const capLL = Object.fromEntries(CAP.split(' ').map(s => { const m = s.match(/^([A-Z]{2})(-?[\d.]+),(-?[\d.]+)$/); return [m[1], [+m[2], +m[3]]]; }));
const STATS = 'US28000,1330,1.6 CN18500,2035,1.35 RU2000,1150,1.3 IN3900,1450,1.15 GB3500,145,1.45 FR3100,205,1.45 DE4600,180,1.4 JP4100,247,1.45 KR1800,500,1.4 KP25,1280,0.8 IT2300,165,1.3 CA2200,68,1.35 AU1800,58,1.4 BR2200,366,1.05 MX1850,277,1.0 TR1100,355,1.2 SA1100,257,1.2 IR400,610,1.0 IL520,170,1.55 EG400,440,1.0 PK370,650,1.0 ID1400,400,1.0 UA180,900,1.15 PL850,200,1.25 ES1600,122,1.3 TW800,170,1.35 VN450,480,1.0 TH520,360,1.0 NG250,230,0.85 ZA380,73,1.0 AR650,72,1.0 CO360,290,0.95 SE600,25,1.4 NO500,25,1.4 NL1100,35,1.35 BE650,25,1.3 CH900,20,1.35 GR240,140,1.15 DZ260,140,1.0 MA150,195,0.95 ET160,160,0.85 MM65,400,0.85 SY20,170,0.8 IQ260,190,0.9 AF15,150,0.7 AE520,65,1.3 FI300,25,1.35 PH450,145,0.95 MY420,113,1.0 SG520,51,1.3 CL330,70,1.05 PE270,80,0.95 VE100,120,0.85 KZ260,40,0.95 CU100,50,0.85 PT290,27,1.25 AT520,23,1.3 CZ340,27,1.25 HU220,32,1.2 RO350,70,1.15 BY70,48,1.05 DK410,15,1.35 IE550,8,1.25 BD450,165,0.85';
const st = Object.fromEntries(STATS.split(' ').map(s => { const m = s.match(/^([A-Z]{2})([\d.]+),([\d.]+),([\d.]+)$/); return [m[1], [+m[2], +m[3], +m[4]]]; }));
const PAL = ['#d64541', '#f08a24', '#f2c12e', '#8cc63f', '#2e9e5b', '#1a9e9e', '#3a8fd9', '#3c5bd6', '#6a4cc9', '#a64cc9', '#d94c9c', '#f08fb0', '#a0693c', '#7d8b2a', '#6b8299', '#ff7a5c'];
const cn = countries.map(() => new Set());
provs.forEach((p, i) => { for (const q of [...land[i], ...seaN[i]]) if (provs[q].c !== p.c) cn[p.c].add(provs[q].c); });
const col = [], used = PAL.map(() => 0);
const hexRGB = h => [1, 3, 5].map(o => parseInt(h.slice(o, o + 2), 16));
const cdist = (a, b) => { const x = hexRGB(PAL[a]), y = hexRGB(PAL[b]); return Math.hypot((x[0] - y[0]) * 0.9, (x[1] - y[1]) * 1.2, (x[2] - y[2]) * 0.8); };
countries.map((c, i) => i).sort((a, b) => cn[b].size - cn[a].size).forEach(i => {
  const nbc = [...cn[i]].map(j => col[j]).filter(x => x !== undefined);
  let pick = 0, bs = -1e9;
  PAL.forEach((_, k) => { const d = Math.min(150, ...nbc.map(n => cdist(k, n))); const sc = d - used[k] * 1.5 + rnd(); if (sc > bs) { bs = sc; pick = k; } });
  col[i] = pick; used[pick]++;
});
const jitter = (hex, f) => '#' + [1, 3, 5].map(o => Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(o, o + 2), 16) * f)))).map(v => v.toString(16).padStart(2, '0')).join('');

const outC = countries.map((c, ci) => {
  const mine = provs.map((p, i) => [p, i]).filter(([p]) => p.c === ci);
  let cap = -1;
  if (capLL[c.code]) {
    const [x, y] = proj(capLL[c.code]);
    const hit = mine.find(([p]) => pip(x, y, p.vr));
    cap = hit ? hit[1] : mine.sort((a, b) => Math.hypot(a[0].center[0] - x, a[0].center[1] - y) - Math.hypot(b[0].center[0] - x, b[0].center[1] - y))[0][1];
  } else cap = mine.sort((a, b) => b[0].area - a[0].area)[0][1];
  const s = st[c.code] || [Math.round(6 + Math.sqrt(c.km2) * 0.05), Math.round(6 + Math.sqrt(c.km2) * 0.03), 0.85];
  const name = NAME_FIX[c.code] || ko.of(c.code) || c.code;
  return { k: c.code, n: name, c: jitter(PAL[col[ci]], 0.9 + rnd() * 0.2), cap, g: s[0], t: s[1], q: s[2] };
});
const r2 = v => Math.round(v * 100) / 100;
const out = {
  q: Q, y0: r2(YMIN), y1: r2(YMAX), arcs: enc, lv,
  c: outC,
  p: provs.map((p, i) => ({ c: p.c, r: p.refs, x: r2(p.center[0]), y: r2(p.center[1]), a: r2(p.area), n: [...land[i]], s: [...seaN[i]].filter(q => !land[i].has(q)) })),
};
fs.mkdirSync(new URL('../data/', import.meta.url), { recursive: true });
fs.writeFileSync(new URL('../data/world.json', import.meta.url), JSON.stringify(out));
console.log('written', (JSON.stringify(out).length / 1e6).toFixed(2), 'MB');
