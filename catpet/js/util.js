'use strict';
/* 공용 수학/노이즈/도형 유틸 */
const U = (() => {
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const lerp = (a, b, t) => a + (b - a) * t;
  const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  function rng(seed) {
    let s = (Math.imul(seed | 0, 2654435761) >>> 0) || 12345;
    return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  }
  const P = new Uint8Array(512);
  { const r = rng(7), p = []; for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) { const j = (r() * (i + 1)) | 0; const t = p[i]; p[i] = p[j]; p[j] = t; }
    for (let i = 0; i < 512; i++) P[i] = p[i & 255]; }
  function noise(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y); let u = x - xi, v = y - yi;
    const X = xi & 255, Y = yi & 255;
    const a = P[X + P[Y]], b = P[X + 1 + P[Y]], c = P[X + P[Y + 1]], d = P[X + 1 + P[Y + 1]];
    u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
    const ab = a + (b - a) * u, cd = c + (d - c) * u;
    return (ab + (cd - ab) * v) / 255;
  }
  function fbm(x, y, o = 4) {
    let s = 0, a = 0.5, n = 0;
    for (let i = 0; i < o; i++) { s += a * noise(x, y); n += a; a *= 0.5; x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; }
    return s / n;
  }
  // 이음새 없는(타일링) fbm 배열
  function tileFbm(w, h, cx, cy, oct, seed) {
    const out = new Float32Array(w * h); let amp = 1, tot = 0;
    for (let o = 0; o < oct; o++) {
      const gx = cx << o, gy = cy << o, r = rng(seed * 31 + o * 101), g = new Float32Array(gx * gy);
      for (let i = 0; i < g.length; i++) g[i] = r();
      for (let y = 0; y < h; y++) {
        const fy = y / h * gy, j0 = Math.floor(fy), j1 = (j0 + 1) % gy; let ty = fy - j0; ty = ty * ty * (3 - 2 * ty);
        for (let x = 0; x < w; x++) {
          const fx = x / w * gx, i0 = Math.floor(fx), i1 = (i0 + 1) % gx; let tx = fx - i0; tx = tx * tx * (3 - 2 * tx);
          const a = g[j0 * gx + i0], b = g[j0 * gx + i1], c = g[j1 * gx + i0], d = g[j1 * gx + i1];
          const ab = a + (b - a) * tx, cd = c + (d - c) * tx;
          out[y * w + x] += amp * (ab + (cd - ab) * ty);
        }
      }
      tot += amp; amp *= 0.5;
    }
    for (let i = 0; i < out.length; i++) out[i] /= tot;
    return out;
  }
  // Catmull-Rom 스플라인
  function spline(pts, closed, n = 8) {
    const out = [], L = pts.length, cnt = closed ? L : L - 1;
    const g = i => closed ? pts[(i + L) % L] : pts[clamp(i, 0, L - 1)];
    for (let i = 0; i < cnt; i++) {
      const p0 = g(i - 1), p1 = g(i), p2 = g(i + 1), p3 = g(i + 2);
      for (let k = 0; k < n; k++) {
        const t = k / n, t2 = t * t, t3 = t2 * t, o = [];
        for (let c = 0; c < 2; c++) o[c] = 0.5 * (2 * p1[c] + (-p0[c] + p2[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2 + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * t3);
        out.push(o);
      }
    }
    if (!closed) out.push(pts[L - 1].slice());
    return out;
  }
  function inPoly(pts, x, y) {
    let c = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const a = pts[i], b = pts[j];
      if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
    }
    return c;
  }
  function nearest(pts, x, y) {
    let best = 1e9, bx = 0, by = 0;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const ax = pts[j][0], ay = pts[j][1], ex = pts[i][0] - ax, ey = pts[i][1] - ay;
      const t = clamp(((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey + 1e-12), 0, 1);
      const px = ax + ex * t, py = ay + ey * t, d = (x - px) * (x - px) + (y - py) * (y - py);
      if (d < best) { best = d; bx = px; by = py; }
    }
    return { d: Math.sqrt(best), x: bx, y: by };
  }
  // 열린 폴리라인 최근접점 (t: 0..1 전체 길이 비율, seg: 세그먼트 번호, f: 세그 내부 비율)
  function polyNear(pts, x, y) {
    let best = 1e9, bt = 0, bs = 0, bf = 0, side = 0, tot = 0; const lens = [];
    for (let i = 0; i < pts.length - 1; i++) { const l = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]); lens.push(l); tot += l; }
    let acc = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const ax = pts[i][0], ay = pts[i][1], ex = pts[i + 1][0] - ax, ey = pts[i + 1][1] - ay;
      const f = clamp(((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey + 1e-12), 0, 1);
      const px = ax + ex * f, py = ay + ey * f, d = Math.hypot(x - px, y - py);
      if (d < best) { best = d; bs = i; bf = f; bt = (acc + lens[i] * f) / tot; side = Math.sign(ex * (y - ay) - ey * (x - ax)); }
      acc += lens[i];
    }
    return { d: best, t: bt, seg: bs, f: bf, side };
  }
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const css = (c, a = 1) => a >= 1 ? `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})` : `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
  const ease = {
    inOut: t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2,
    out: t => 1 - Math.pow(1 - t, 3),
    back: t => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
  };
  return { clamp, lerp, sstep, rng, noise, fbm, tileFbm, spline, inPoly, nearest, polyNear, mix, mul, css, canvas, ease };
})();
