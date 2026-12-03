'use strict';
/* 털 한 올 한 올을 시뮬레이션하는 고양이 (옆으로 누운 자세) */
const Cat = (() => {
  const { clamp, lerp, sstep, mix } = U;
  const BREEDS = [
    { id: 'cheese', name: '치즈 태비', pat: 'tabby', base: [226, 146, 74], dark: [172, 86, 34], light: [246, 206, 150], belly: [250, 232, 204], whiteBelly: 0, eye: [[214, 212, 92], [146, 148, 40]], nose: [214, 126, 112], pitch: 1.0 },
    { id: 'mackerel', name: '고등어', pat: 'tabby', base: [146, 138, 124], dark: [46, 40, 36], light: [204, 194, 176], belly: [244, 240, 232], whiteBelly: 0.85, eye: [[176, 206, 96], [96, 136, 40]], nose: [196, 112, 104], pitch: 1.05 },
    { id: 'calico', name: '삼색이', pat: 'calico', base: [248, 244, 238], orange: [222, 140, 62], black: [46, 38, 34], dark: [150, 80, 30], eye: [[224, 196, 84], [170, 120, 30]], nose: [232, 150, 150], pitch: 1.12 },
    { id: 'tuxedo', name: '턱시도', pat: 'tux', base: [30, 28, 30], white: [246, 244, 240], eye: [[206, 214, 90], [120, 150, 40]], nose: [214, 140, 140], pitch: 0.98 },
    { id: 'russian', name: '러시안 블루', pat: 'solid', base: [118, 128, 142], shade: [92, 100, 114], tip: [200, 208, 220], eye: [[130, 206, 120], [36, 120, 66]], nose: [98, 100, 112], pitch: 1.0 },
    { id: 'siamese', name: '샴', pat: 'point', base: [240, 228, 206], point: [84, 60, 48], eye: [[160, 206, 248], [44, 96, 176]], nose: [86, 64, 58], pitch: 1.15 },
    { id: 'persian', name: '페르시안', pat: 'solid', base: [248, 245, 240], shade: [222, 214, 204], tip: [255, 255, 255], fur: 1.7, eye: [[236, 168, 76], [166, 94, 30]], nose: [232, 158, 160], pitch: 0.92 },
    { id: 'black', name: '까망이', pat: 'solid', base: [34, 30, 32], shade: [26, 22, 24], tip: [78, 68, 66], eye: [[236, 196, 64], [176, 114, 20]], nose: [54, 44, 44], pitch: 1.02 },
  ];
  BREEDS.push(Object.assign({}, BREEDS[3], { id: 'bicolor', name: '회색 얼룩이', base: [118, 116, 120], eye: [[214, 200, 120], [150, 130, 50]] }));
  const BODY_PTS = [[-0.30, -0.25], [-0.13, -0.305], [0.07, -0.318], [0.26, -0.29], [0.40, -0.22], [0.50, -0.10], [0.535, 0.03], [0.50, 0.145], [0.40, 0.215], [0.2, 0.238], [0, 0.243], [-0.2, 0.238], [-0.34, 0.205], [-0.425, 0.11], [-0.445, -0.01], [-0.405, -0.15]];
  const HEAD_C = [-0.43, -0.2], NECK = [-0.36, -0.1], HS = 0.7;
  const HEAD_PTS = [[-0.17, -0.07], [-0.12, -0.14], [0, -0.165], [0.12, -0.14], [0.17, -0.07], [0.205, 0.03], [0.17, 0.10], [0.09, 0.155], [0, 0.17], [-0.09, 0.155], [-0.17, 0.10], [-0.205, 0.03]];
  const esc = p => [-0.11 + (p[0] + 0.11) * 0.84, -0.09 + (p[1] + 0.09) * 0.84];
  const EAR_L = [[-0.185, -0.04], [-0.19, -0.17], [-0.175, -0.29], [-0.15, -0.315], [-0.11, -0.255], [-0.035, -0.15], [-0.10, -0.08]].map(esc);
  const EAR_IN_L = [[-0.163, -0.075], [-0.168, -0.18], [-0.158, -0.272], [-0.12, -0.235], [-0.065, -0.155], [-0.11, -0.105]].map(esc);
  const EAR_B = [-0.11, -0.12];
  const mir = pts => pts.map(p => [-p[0], p[1]]);
  const LEGS = [
    { far: 1, pts: [[-0.27, 0.16], [-0.33, 0.212]], w: [0.055, 0.048], paw: 0.042 },
    { far: 1, pts: [[0.16, 0.17], [0.08, 0.22]], w: [0.06, 0.045], paw: 0.042 },
    { far: 0, pts: [[-0.34, 0.145], [-0.44, 0.205]], w: [0.06, 0.052], paw: 0.05 },
    { far: 0, pts: [[0.33, 0.15], [0.22, 0.222]], w: [0.07, 0.05], paw: 0.047 },
  ];
  const TAIL_B = [0.47, 0.13], TN = 16, TSEG = 0.04, tailW = t => 0.046 - 0.01 * t;
  const bodyPoly = U.spline(BODY_PTS, true, 8), headPoly = U.spline(HEAD_PTS, true, 6);
  const earPoly = [U.spline(EAR_L, true, 5), U.spline(mir(EAR_L), true, 5)];
  const earIn = [U.spline(EAR_IN_L, true, 5), U.spline(mir(EAR_IN_L), true, 5)];
  const MOUTH = { meow: [0.95, 0.75], mew: [0.4, 0.45], mrrp: [0.5, 0.2], nya: [0.62, 0.85], yawn: [1.5, 1] };
  // 몸통 x 위치별 위/아래 경계
  const RANGE = (() => {
    const out = [];
    for (let i = 0; i <= 220; i++) {
      const x = -0.5 + i * 0.005; let mn = 1, mx = -1;
      for (let a = 0, b = bodyPoly.length - 1; a < bodyPoly.length; b = a++) {
        const p = bodyPoly[a], q = bodyPoly[b];
        if ((p[0] > x) !== (q[0] > x)) { const y = p[1] + (q[1] - p[1]) * (x - p[0]) / (q[0] - p[0]); mn = Math.min(mn, y); mx = Math.max(mx, y); }
      }
      out.push(mn < mx ? [mn, mx] : [-0.1, 0.1]);
    }
    return out;
  })();
  const range = x => RANGE[clamp(Math.round((x + 0.5) / 0.005), 0, 220)];

  // ── 무늬 ──
  function furColor(B, part, x, y, o) {
    const n1 = U.fbm(x * 5 + 11, y * 5 + 3, 3);
    let c = B.base, d = 0, white = 0;
    const lx = o.lx || 0, ly = o.ly || 0, ax = Math.abs(lx);
    if (B.pat === 'tabby') {
      if (part === 'body') {
        const v = o.v; c = mix(B.base, B.light, sstep(0.45, 0.95, v) * 0.8);
        d = sstep(0.25, 0.85, Math.sin(x * 34 + n1 * 5 + Math.sin(y * 9) * 1.2 + v * 2.2)) * (1 - sstep(0.5, 0.82, v)) * 0.9;
        d = Math.max(d, (1 - sstep(0.04, 0.15, v)) * 0.85);
        const td = Math.hypot(x - 0.33, y - 0.02); if (td < 0.17) d = Math.max(d, sstep(0.4, 0.9, Math.sin(td * 60 + n1 * 4)) * 0.75 * (1 - v * 0.6));
        if (v > 0.78) c = mix(c, B.belly, sstep(0.78, 1, v) * 0.8);
        white = sstep(0.7, 0.9, v + (n1 - 0.5) * 0.15) * B.whiteBelly;
      } else if (part === 'head') {
        if (ly < -0.045) { const m = Math.min(ax, Math.abs(ax - 0.045)); d = (1 - sstep(0.005, 0.013, m)) * sstep(-0.17, -0.13, ly) * 0.9; }
        if (ax > 0.1 && ly > -0.04 && ly < 0.08) { const m = Math.min(Math.abs(ly - (0.0 + (ax - 0.1) * 0.35)), Math.abs(ly - (0.05 + (ax - 0.11) * 0.3))); d = Math.max(d, (1 - sstep(0.004, 0.012, m)) * 0.8); }
        if (Math.hypot(ax - 0.073, ly + 0.013) < 0.058) c = mix(c, B.light, 0.5);
        if (ly > 0.04 && ax < 0.085 + (ly - 0.04) * 0.5) { c = mix(c, B.light, 0.75); white = B.whiteBelly; d *= 0.3; }
        if (ly > 0.12) c = mix(c, B.belly, 0.8);
      } else if (part === 'ear') { d = 0.3; }
      else if (part === 'tail') { const t = o.t; d = sstep(0.1, 0.7, Math.sin(t * 34 + n1 * 2)) * (0.45 + 0.5 * t); if (t > 0.88) d = Math.max(d, 0.9); }
      else if (part === 'leg') { d = sstep(0.3, 0.9, Math.sin(y * 45 + n1 * 3)) * 0.55 * (1 - o.t * 0.6); c = mix(B.base, B.light, 0.35 + o.t * 0.3); white = sstep(0.68, 0.85, o.t) * B.whiteBelly; }
      c = mix(c, B.dark, d);
    } else if (B.pat === 'calico') {
      let up = 0;
      if (part === 'body') up = 1 - sstep(0.45, 0.72, o.v + (n1 - 0.5) * 0.4);
      else if (part === 'head') up = (ly < 0.0 && !(ax < 0.03 + (ly + 0.1) * 0.25 && ly > -0.1)) ? 1 : 0;
      else if (part === 'ear' || part === 'tail') up = 1;
      else up = 0.1;
      const p1 = U.fbm(x * 3 + 5, y * 3 + 1, 3), p2 = U.fbm(x * 3.4 - 20, y * 3.4 + 9, 3);
      let pc = p2 > 0.55 ? B.black : p1 > 0.4 ? B.orange : B.base;
      if (part === 'ear') pc = lx < 0 ? B.orange : B.black;
      if (pc === B.orange) pc = mix(pc, B.dark, sstep(0.3, 0.9, Math.sin(x * 34 + n1 * 5)) * 0.35);
      c = mix(B.base, pc, sstep(0.3, 0.7, up));
    } else if (B.pat === 'tux') {
      let w = 0;
      if (part === 'body') w = sstep(0.55, 0.68, o.v + (n1 - 0.5) * 0.18) * (x < 0.38 ? 1 : 0.4) + (x < -0.3 ? sstep(0.25, 0.4, o.v) * sstep(-0.3, -0.4, x) : 0);
      else if (part === 'head') w = (ly > 0.03 && ax < 0.1 + (ly - 0.03) * 0.7) || (ly > -0.07 && ax < 0.01 + (ly + 0.07) * 0.32) ? 1 : 0;
      else if (part === 'leg') w = sstep(0.68, 0.8, o.t);
      c = mix(B.base, B.white, clamp(w, 0, 1));
    } else if (B.pat === 'point') {
      let p = 0;
      if (part === 'body') p = 0.12 + 0.2 * (1 - o.v);
      else if (part === 'head') p = 1 - sstep(0.07, 0.15, Math.hypot(lx / 1.15, ly - 0.06));
      else if (part === 'ear') p = 1;
      else if (part === 'leg') p = sstep(0.2, 0.75, o.t);
      else if (part === 'tail') p = 0.15 + 0.85 * sstep(0.0, 0.35, o.t);
      c = mix(B.base, B.point, clamp(p, 0, 0.95));
    } else {
      c = mix(B.base, B.shade, n1 * 0.6);
      if (part === 'body' && o.v > 0.8 && B.id === 'persian') c = mix(c, [255, 252, 248], 0.5);
    }
    if (white > 0) c = mix(c, [246, 243, 236], white);
    return c;
  }

  // 아핀 행렬 [a,b,c,d,e,f] : x' = a x + c y + e, y' = b x + d y + f
  const ap = (M, x, y) => [M[0] * x + M[2] * y + M[4], M[1] * x + M[3] * y + M[5]];

  class Cat {
    constructor(bi, S, hq) {
      this.bi = bi; this.B = BREEDS[bi]; this.S = S; this.hq = hq; this.t = 0;
      this.st = { eyeL: 0, eyeR: 0, pupil: 0.4, lookX: 0, lookY: 0, mouth: 0, earL: 0, earR: 0, headRot: 0.1, headX: 0, headY: 0.02, whisk: 0 };
      this.mood = 0.35; this.content = 0; this.sleep = 1; this.sleepT = 1; this.blinkT = 2; this.blink = 0; this.slowBlink = 0;
      this.breathPh = 0; this.breath = 0; this.mouthT = 0; this.mouthDur = 1; this.mouthAmp = 0; this.yawn = 0; this.meowCool = 0;
      this.tail = { amp: 0.03, freq: 0.3, ph: 0, agit: 0, flick: 0 };
      this.legRot = new Float32Array(4); this.kick = 0; this.knead = 0; this.bellyT = 0; this.surprise = 0; this.shake = 0; this.dodge = 0;
      this.earTw = [0, 0]; this.earTwT = 3;
      this.grab = { on: false, ax: 0, ay: 0, dx: 0, dy: 0, vx: 0, vy: 0, pinch: false, k: 70, hold: 0, moved: 0, tx: 0, ty: 0 };
      this.yawnT = 30 + Math.random() * 30; this.idleMeowT = 25 + Math.random() * 25;
      this.events = []; this.Ml = [[], [], [], []]; this.TP = []; this.TT = [];
      for (let i = 0; i <= TN; i++) { this.TP.push([0, 0]); this.TT.push([1, 0]); }
      this.build();
      this.computeT(); this.computeTail();
    }
    build() {
      const B = this.B, r = U.rng(99 + this.bi * 31), S = this.S, fur = B.fur || 1;
      const dens = Math.min((this.hq ? 1 / 15 : 1 / 34) * S * S, this.hq ? 36000 : 16000);
      this.wU = Math.max(0.75, 1.05 * S / 600) / S;
      const raw = [], sums = {};
      const acc = (k, c) => { const s = sums[k] || (sums[k] = [0, 0, 0, 0]); s[0] += c[0]; s[1] += c[1]; s[2] += c[2]; s[3]++; };
      const push = (part, group, ox, oy, dx, dy, len, col, br, sk) => {
        const rr = 0.94 + 0.12 * r();
        if (B.tip && r() < 0.3) col = mix(col, B.tip, 0.4);
        let c = [col[0] * br * rr, col[1] * br * rr, col[2] * br * rr];
        acc(sk, c);
        const layer = r() < 0.4 ? 0 : 1;
        if (layer === 0) { c = [c[0] * 0.86, c[1] * 0.86, c[2] * 0.86]; len *= 1.1; }
        const q = v => clamp(Math.round(v / 11) * 11, 0, 255);
        c = [q(c[0]), q(c[1]), q(c[2])];
        const m = Math.hypot(dx, dy) || 1;
        raw.push({ part, group, ox, oy, dx: dx / m, dy: dy / m, len, curl: (r() - 0.5) * 0.3, ph: r() * 6.283, c, layer, key: group * 1e10 + layer * 1e9 + c[0] * 1e6 + c[1] * 1e3 + c[2] });
      };
      const rot = (dx, dy, a) => { const c = Math.cos(a), s = Math.sin(a); return [dx * c - dy * s, dx * s + dy * c]; };
      // 몸통
      let n = Math.round(1.04 * 0.58 * dens);
      for (let i = 0; i < n; i++) {
        const x = lerp(-0.47, 0.57, r()), y = lerp(-0.33, 0.25, r());
        if (!U.inPoly(bodyPoly, x, y)) continue;
        if (((x - HEAD_C[0]) / (0.19 * HS)) ** 2 + ((y - HEAD_C[1]) / (0.16 * HS)) ** 2 < 0.7) continue;
        const [top, bot] = range(x), v = clamp((y - top) / (bot - top), 0, 1);
        let dx = 1, dy = 0.12 + 0.9 * v * v;
        const chest = sstep(-0.24, -0.4, x); dx = lerp(dx, -0.35, chest * 0.85); dy = lerp(dy, 1, chest * 0.85);
        const fl = (U.fbm(x * 7 + 3, y * 7 - 5, 2) - 0.5) * 0.9; { const c0 = Math.cos(fl), s0 = Math.sin(fl); const nx = dx * c0 - dy * s0; dy = dx * s0 + dy * c0; dx = nx; }
        const td = Math.hypot(x - 0.33, y - 0.02); if (td < 0.18) { const w = (1 - td / 0.18) * 0.7; dx = lerp(dx, 0.5, w); dy = lerp(dy, 1, w); }
        const nr = U.nearest(bodyPoly, x, y);
        let edge = 0; if (nr.d < 0.04) { edge = 1 - nr.d / 0.04; const nx = (nr.x - x) / (nr.d + 1e-6), ny0 = (nr.y - y) / (nr.d + 1e-6), dn = dx * nx + dy * ny0; if (dn > 0) { dx -= nx * dn * edge * 0.8; dy -= ny0 * dn * edge * 0.8; } }
        const m = Math.hypot(dx, dy); [dx, dy] = rot(dx / m, dy / m, (r() - 0.5) * 0.22);
        const len = (0.021 + 0.012 * v * v + 0.006 * sstep(0.85, 1, v)) * fur * (0.75 + 0.5 * r()) * (1 - 0.35 * edge);
        const ny = v * 2 - 1, nz = Math.sqrt(Math.max(0, 1 - ny * ny * 0.9));
        let br = 0.5 + 0.62 * Math.max(0, -ny * 0.55 + nz * 0.8) + 0.13 * Math.exp(-(((v - 0.2) / 0.1) ** 2));
        br *= 1 - 0.28 * sstep(0.82, 1, v);
        push(0, 1, x, y, dx, dy, len, furColor(B, 'body', x, y, { v }), br, v < 0.5 ? 'bt' : 'bb');
      }
      // 머리 (머리 로컬 좌표)
      n = Math.round(0.44 * 0.36 * dens * 0.75);
      for (let i = 0; i < n; i++) {
        const lx = lerp(-0.22, 0.22, r()), ly = lerp(-0.18, 0.18, r());
        if (!U.inPoly(headPoly, lx, ly)) continue;
        const rr = Math.hypot(lx / 0.2, ly / 0.17), ax = Math.abs(lx);
        let dx = lx, dy = ly - 0.04; const dd = Math.hypot(dx, dy) + 1e-6; dx /= dd; dy /= dd;
        if (ly > -0.01 && ax > 0.1) { dx = lerp(dx, Math.sign(lx), 0.5); dy = lerp(dy, 0.7, 0.5); }
        const nr = U.nearest(headPoly, lx, ly);
        if (nr.d < 0.025) { const e = (1 - nr.d / 0.025) * 1.2 / (nr.d + 1e-6); dx += (nr.x - lx) * e; dy += (nr.y - ly) * e; }
        [dx, dy] = rot(dx, dy, (r() - 0.5) * 0.25);
        let len = (0.01 + 0.012 * sstep(0.45, 1.0, rr)) * fur * (0.8 + 0.4 * r());
        len += 0.014 * fur * sstep(0.1, 0.2, ax) * sstep(-0.03, 0.05, ly);
        if (ly > 0.03 && ax < 0.08) len *= 0.6;
        const nx = lx / 0.21, ny = ly / 0.18, nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
        const br = 0.52 + 0.6 * Math.max(0, -0.35 * nx - 0.5 * ny + 0.8 * nz);
        push(1, 5, lx, ly, dx, dy, len, furColor(B, 'head', HEAD_C[0] + lx, HEAD_C[1] + ly, { lx, ly }), br, 'h');
      }
      // 귀 테두리
      for (let s = 0; s < 2; s++) {
        const bx = s ? -EAR_B[0] : EAR_B[0], tip = esc([-0.15, -0.315]); if (s) tip[0] = -tip[0];
        n = Math.round(0.17 * 0.3 * dens * 0.8);
        for (let i = 0; i < n; i++) {
          const lx = s ? lerp(0.02, 0.2, r()) : lerp(-0.2, -0.02, r()), ly = lerp(-0.33, -0.03, r());
          if (!U.inPoly(earPoly[s], lx, ly) || U.inPoly(earIn[s], lx, ly) || U.inPoly(headPoly, lx, ly * 1.04)) continue;
          const len = 0.011 * fur * (0.7 + 0.6 * r());
          push(2 + s, 4, lx - bx, ly - EAR_B[1], tip[0] - lx + (r() - 0.5) * 0.04, tip[1] - ly, len, furColor(B, 'ear', 0, 0, { lx, ly }), 0.72 + 0.2 * r(), 'e');
        }
      }
      // 다리
      LEGS.forEach((L, li) => {
        const P = L.pts, pv = P[0], last = P[P.length - 1], prev = P[P.length - 2];
        const ld = [last[0] - prev[0], last[1] - prev[1]], lm = Math.hypot(ld[0], ld[1]); ld[0] /= lm; ld[1] /= lm;
        const pc = [last[0] + ld[0] * L.paw * 0.35, last[1] + ld[1] * L.paw * 0.35];
        L.pc = pc; L.ld = ld;
        let x0 = 1, x1 = -1, y0 = 1, y1 = -1; P.forEach(p => { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); });
        x0 -= 0.11; x1 += 0.11; y0 -= 0.05; y1 += 0.09;
        n = Math.round((x1 - x0) * (y1 - y0) * dens * 1.1);
        for (let i = 0; i < n; i++) {
          const x = lerp(x0, x1, r()), y = lerp(y0, y1, r());
          const pn = U.polyNear(P, x, y), w = lerp(L.w[pn.seg], L.w[pn.seg + 1], pn.f);
          const ex = x - pc[0], ey = y - pc[1], al = ex * ld[0] + ey * ld[1], ac2 = -ex * ld[1] + ey * ld[0];
          const inPaw = (al / (L.paw * 1.35)) ** 2 + (ac2 / (L.paw * 0.95)) ** 2 < 1;
          if (pn.d > w && !inPaw) continue;
          const sg = P[pn.seg], sg2 = P[pn.seg + 1]; let dx = sg2[0] - sg[0], dy = sg2[1] - sg[1];
          const side = inPaw ? ac2 / (L.paw * 0.95) : pn.side * pn.d / w;
          const m = Math.hypot(dx, dy); dx /= m; dy /= m; dx += -dy * side * 0.4; dy += dx * side * 0.4;
          const t = inPaw ? 1 : pn.t;
          let br = (0.62 + 0.35 * (1 - side * side) - 0.08 * side) * (L.far ? 0.74 : 1);
          push(4 + li, L.far ? 0 : 3, x - pv[0], y - pv[1], dx, dy, 0.011 * fur * (0.75 + 0.5 * r()), furColor(B, 'leg', x, y, { t }), br, 'l');
        }
      });
      // 꼬리 (t, w 좌표)
      n = Math.round(0.64 * 0.1 * dens);
      for (let i = 0; i < n; i++) {
        const t = r(), wm = tailW(t) * 1.08, w = (r() * 2 - 1) * wm, k = w / wm;
        const br = 0.62 + 0.42 * (1 - k * k) - 0.1 * k;
        push(8, 2, t, w, 1, k * 0.45 + (r() - 0.5) * 0.2, (0.024 + 0.01 * t) * fur * (0.7 + 0.6 * r()), furColor(B, 'tail', 0, 0, { t }), br, 't');
      }
      raw.sort((a, b) => a.key - b.key);
      const N = this.N = raw.length;
      const F = () => new Float32Array(N);
      this.part = new Uint8Array(N); this.ox = F(); this.oy = F(); this.ddx = F(); this.ddy = F(); this.len = F(); this.curl = F(); this.ph = F();
      this.offx = F(); this.offy = F(); this.vlx = F(); this.vly = F(); this.wx = F(); this.wy = F(); this.wdx = F(); this.wdy = F();
      this.groups = []; let g = null, b = null;
      raw.forEach((s, i) => {
        this.part[i] = s.part; this.ox[i] = s.ox; this.oy[i] = s.oy; this.ddx[i] = s.dx; this.ddy[i] = s.dy; this.len[i] = s.len; this.curl[i] = s.curl; this.ph[i] = s.ph;
        if (!g || g.id !== s.group) { g = { id: s.group, batches: [] }; this.groups.push(g); b = null; }
        if (!b || b.key !== s.key) { b = { key: s.key, s: i, e: i + 1, col: U.css(s.c), w: this.wU * (s.layer ? 0.9 : 1.35) }; g.batches.push(b); } else b.e = i + 1;
      });
      for (let id = 0; id < 6; id++) if (!this.groups.find(q => q.id === id)) this.groups.push({ id, batches: [] });
      this.groups.sort((a, c) => a.id - c.id);
      const avg = k => { const s = sums[k]; return s ? [s[0] / s[3] * 0.8, s[1] / s[3] * 0.8, s[2] / s[3] * 0.8] : [100, 90, 80]; };
      this.under = { bt: avg('bt'), bb: avg('bb'), h: avg('h'), e: avg('e'), l: avg('l'), t: avg('t') };
    }
    // ── 변환 ──
    computeT() {
      const s = this.st, br = this.breath;
      const sy = 1 + br * 0.016, sx = 1 + br * 0.005;
      this.Mb = [sx, 0, 0, sy, 0, 0.2 - 0.2 * sy];
      const hr = s.headRot, c = Math.cos(hr), sn = Math.sin(hr), rx = HEAD_C[0] - NECK[0], ry = HEAD_C[1] - NECK[1];
      this.Mh = [c * HS, sn * HS, -sn * HS, c * HS, NECK[0] + c * rx - sn * ry + s.headX, NECK[1] + sn * rx + c * ry + s.headY + br * 0.006];
      const Mb = this.Mb;
      LEGS.forEach((L, i) => {
        const a = this.legRot[i], ca = Math.cos(a), sa = Math.sin(a), p = L.pts[0];
        const N = [ca, sa, -sa, ca, p[0], p[1]];
        this.Ml[i] = [Mb[0] * N[0] + Mb[2] * N[1], Mb[1] * N[0] + Mb[3] * N[1], Mb[0] * N[2] + Mb[2] * N[3], Mb[1] * N[2] + Mb[3] * N[3],
          Mb[0] * N[4] + Mb[2] * N[5] + Mb[4], Mb[1] * N[4] + Mb[3] * N[5] + Mb[5]];
      });
      this.er = [s.earL, s.earR].map(a => [Math.cos(a), Math.sin(a)]);
      const g = this.grab; this.hasG = Math.abs(g.dx) + Math.abs(g.dy) > 1e-4;
    }
    computeTail() {
      const T = this.tail, b = ap(this.Mb, TAIL_B[0], TAIL_B[1]);
      let a = 2.25 + Math.sin(T.ph) * T.amp * 0.3 - T.flick * 0.3, x = b[0], y = b[1];
      this.TP[0][0] = x; this.TP[0][1] = y;
      for (let i = 0; i < TN; i++) {
        const k = i / (TN - 1);
        a += 0.075 + this.sleep * 0.01 + Math.sin(T.ph - i * 0.38) * T.amp * k * 0.55 + Math.sin(this.t * 13 - i * 0.6) * T.flick * k * 0.12;
        x += Math.cos(a) * TSEG; y += Math.sin(a) * TSEG; this.TP[i + 1][0] = x; this.TP[i + 1][1] = y;
      }
      for (let i = 0; i <= TN; i++) {
        const p = this.TP[Math.min(i, TN - 1)], q = this.TP[Math.min(i, TN - 1) + 1], dx = q[0] - p[0], dy = q[1] - p[1], m = Math.hypot(dx, dy);
        this.TT[i][0] = dx / m; this.TT[i][1] = dy / m;
      }
    }
    // 머리 로컬 → 월드 (이상한 모드 변형 포함)
    warp(x, y) {
      if (!this.hasG) return [x, y];
      const g = this.grab, ex = x - g.ax, ey = y - g.ay, f = Math.exp(-(ex * ex + ey * ey) * g.k);
      return [x + g.dx * f, y + g.dy * f];
    }
    toHeadLocal(x, y) { const M = this.Mh, ex = x - M[4], ey = y - M[5], k = 1 / (HS * HS); return [(M[0] * ex + M[1] * ey) * k, (M[2] * ex + M[3] * ey) * k]; }
    headWorld() { return [this.Mh[4], this.Mh[5]]; }
    emit(k) {
      if (this.sleep > 0.5 && k !== 'yawn') return;
      this.events.push(k); const m = MOUTH[k];
      if (m) { this.mouthT = m[0]; this.mouthDur = m[0]; this.mouthAmp = m[1]; }
      this.meowCool = 1.8;
    }
    // ── 행동/표정 ──
    behave(dt, inp) {
      const s = this.st, T = this.tail, t = this.t, g = this.grab;
      this.sleep = lerp(this.sleep, this.sleepT, dt * 1.6);
      const awake = 1 - this.sleep;
      this.breathPh += dt * (this.sleep > 0.5 ? 1.35 : 1.9 + this.content * 0.15); this.breath = Math.sin(this.breathPh);
      const reg = inp.press ? inp.region : null;
      const petting = reg && (reg !== 'head' || inp.weird) && !g.pinch ? 1 : 0;
      this.content = lerp(this.content, petting * awake, dt * (petting ? 1.3 : 0.35));
      this.mood = clamp(this.mood + (petting ? dt * 0.09 : -dt * 0.01), 0, 1);
      this.meowCool -= dt;
      // 배 → 뒷발 차기
      if (reg === 'belly') this.bellyT += dt; else this.bellyT = Math.max(0, this.bellyT - dt * 0.5);
      if (false) { this.kick = 1.1; this.emit('mrrp'); this.bellyT = 0.6; }
      if (this.kick > 0) { this.kick -= dt; const k = Math.max(0, this.kick), e = Math.min(1, k * 3); this.legRot[3] = Math.sin(k * 38) * 0.17 * e; this.legRot[1] = Math.sin(k * 38 + 1.5) * 0.1 * e; }
      else { this.legRot[3] *= 0.9; this.legRot[1] *= 0.9; }
      // 꾹꾹이
      this.knead = lerp(this.knead, petting && reg === 'back' && this.mood > 0.45 ? 1 : 0, dt * 2);
      this.legRot[2] = Math.sin(t * 5) * 0.07 * this.knead; this.legRot[0] = Math.sin(t * 5 + 3.14) * 0.06 * this.knead;
      // 꼬리
      T.agit = reg === 'tail' ? Math.min(1, T.agit + dt * 1.3) : Math.max(0, T.agit - dt * 0.4);
      T.flick = Math.max(0, T.flick - dt * 2.5);
      const ampT = this.sleep > 0.5 ? 0.02 : 0.05 + this.content * 0.08 + T.agit * 0.22;
      T.amp = lerp(T.amp, ampT, dt * 2); T.freq = lerp(T.freq, (0.3 + T.agit * 1.5 + this.content * 0.1) * (this.sleep > 0.5 ? 0.5 : 1), dt * 2);
      T.ph += dt * T.freq * 6.283;
      // 깜빡임
      this.blinkT -= dt;
      if (this.blinkT <= 0) { this.blink = 1; this.blinkT = 2 + Math.random() * 4.5; if (this.mood > 0.55 && Math.random() < 0.35) this.slowBlink = 1.8; }
      let bv = 0;
      if (this.blink > 0) { this.blink -= dt / 0.17; bv = Math.sin(clamp(1 - this.blink, 0, 1) * Math.PI); }
      if (this.slowBlink > 0) { this.slowBlink -= dt; bv = Math.max(bv, Math.sin(clamp(1 - this.slowBlink / 1.8, 0, 1) * Math.PI)); }
      // 하품 / 혼자 야옹
      if (awake > 0.6) {
        this.yawnT -= dt; if (this.yawnT < 0 && !petting) { this.yawn = 1.6; this.emit('yawn'); this.yawnT = 40 + Math.random() * 40; }
        this.idleMeowT -= dt; if (this.idleMeowT < 0) { if (!petting && this.mood < 0.5) this.emit(Math.random() < 0.6 ? 'meow' : 'mew'); this.idleMeowT = 25 + Math.random() * 30; }
      }
      this.yawn = Math.max(0, this.yawn - dt);
      // 이상한 모드: 잡기/꼬집기
      if (g.on) {
        g.hold += dt;
        if (!g.pinch && g.hold > 0.3 && g.moved < 0.012) { g.pinch = true; g.k = 1 / (0.075 * 0.075); this.surprise = 1; this.emit('nya'); }
        const max = g.pinch ? 0.17 : 0.07, d = Math.hypot(g.tx, g.ty), sc = d > 1e-6 ? max * Math.tanh(d / max) / d : 0;
        const nx = g.tx * sc, ny = g.ty * sc;
        g.vx = (nx - g.dx) / Math.max(dt, 1e-3) * 0.4; g.vy = (ny - g.dy) / Math.max(dt, 1e-3) * 0.4;
        g.dx = lerp(g.dx, nx, Math.min(1, dt * 22)); g.dy = lerp(g.dy, ny, Math.min(1, dt * 22));
      } else {
        const sd = Math.min(dt, 1 / 60);
        for (let k = 0; k < Math.ceil(dt / sd); k++) { g.vx += (-300 * g.dx - 7 * g.vx) * sd; g.vy += (-300 * g.dy - 7 * g.vy) * sd; g.dx += g.vx * sd; g.dy += g.vy * sd; }
      }
      this.surprise = Math.max(0, this.surprise - dt * (g.on && g.pinch ? 0 : 0.8));
      this.shake = Math.max(0, this.shake - dt * 1.4);
      this.dodge = Math.max(0, this.dodge - dt * 1.5);
      // 시선
      let lx = 0, ly = 0;
      if (inp.hasHand) { const hw = this.headWorld(); lx = clamp((inp.hx - hw[0]) / 0.45, -1, 1); ly = clamp((inp.hy - hw[1]) / 0.35, -1, 1); }
      else { lx = Math.sin(t * 0.23) * 0.4; ly = Math.sin(t * 0.17) * 0.2; }
      s.lookX = lerp(s.lookX, lx, dt * 5); s.lookY = lerp(s.lookY, ly, dt * 5);
      // 눈
      let open = 1 - this.content * (0.5 + 0.4 * this.mood);
      open = Math.min(open, 1 - bv) * (1 - this.sleep);
      if (this.yawn > 0) open *= 0.1;
      let oL = open, oR = open;
      if (this.surprise > 0) { oL = lerp(oL, 1.22, this.surprise); oR = lerp(oR, 1.22, this.surprise); }
      if (g.on && g.pinch) { if (g.ax < 0) oL = 0.12; else oR = 0.12; }
      s.eyeL = lerp(s.eyeL, oL, Math.min(1, dt * 14)); s.eyeR = lerp(s.eyeR, oR, Math.min(1, dt * 14));
      const pT = this.surprise > 0.1 ? 1 : 0.38 + (inp.hasHand && !petting ? Math.min(0.4, Math.hypot(inp.hvx, inp.hvy) * 0.3) : 0) - this.content * 0.15;
      s.pupil = lerp(s.pupil, pT, dt * 4);
      // 머리
      const near = inp.hasHand && Math.hypot(inp.hx - this.Mh[4], inp.hy - this.Mh[5]) < 0.4 ? 1 : 0;
      const lean = petting && reg === 'back' && inp.hx < -0.1 ? 0.06 : 0;
      const hrT = this.sleep * 0.14 + awake * (s.lookX * 0.07 - this.content * 0.04 - lean) + Math.sin(t * 32) * this.shake * 0.14 + this.dodge * 0.12;
      s.headRot = lerp(s.headRot, hrT, dt * 5);
      s.headX = lerp(s.headX, this.dodge * 0.035 + (g.on ? g.dx * 0.15 : 0), dt * 6);
      s.headY = lerp(s.headY, this.sleep * 0.025 + s.lookY * 0.01 * awake, dt * 4);
      // 귀
      this.earTwT -= dt;
      if (this.earTwT < 0) { this.earTw[(Math.random() * 2) | 0] = 1; this.earTwT = 2.5 + Math.random() * 5; }
      this.earTw[0] = Math.max(0, this.earTw[0] - dt * 5); this.earTw[1] = Math.max(0, this.earTw[1] - dt * 5);
      const flat = Math.max(this.surprise * 0.55, T.agit * 0.25, this.yawn > 0 ? 0.3 : 0, this.dodge * 0.4);
      const eb = 0.08 * this.content + flat - this.sleep * 0.05;
      s.earL = lerp(s.earL, -(eb + Math.sin(this.earTw[0] * 9) * 0.25 * this.earTw[0]), dt * 9);
      s.earR = lerp(s.earR, eb + Math.sin(this.earTw[1] * 9) * 0.25 * this.earTw[1], dt * 9);
      s.whisk = lerp(s.whisk, near * awake * 0.5 - this.content * 0.1, dt * 3);
      // 입
      if (this.mouthT > 0) { this.mouthT -= dt; const p = 1 - this.mouthT / this.mouthDur; s.mouth = this.mouthAmp * Math.sin(clamp(p, 0, 1) * Math.PI) ** 0.7; }
      else s.mouth = lerp(s.mouth, g.on && g.pinch ? 0.25 : 0, dt * 8);
    }
    onPet(region) {
      this.mood = Math.min(1, this.mood + 0.03);
      if (this.meowCool > 0) return;
      const r = Math.random();
      if (region === 'tail') { if (r < 0.3) { this.emit(r < 0.15 ? 'mew' : 'mrrp'); this.tail.flick = 1; } }
      else if (r < 0.15) this.emit(this.mood > 0.6 ? 'mrrp' : 'meow');
    }
    refuse() { this.dodge = 1; if (this.meowCool <= 0 && Math.random() < 0.5) this.emit('mew'); }
    grabStart(lx, ly) { const g = this.grab; Object.assign(g, { on: true, ax: lx, ay: ly, pinch: false, k: 1 / (0.12 * 0.12), hold: 0, moved: 0, tx: 0, ty: 0 }); this.surprise = Math.max(this.surprise, 0.25); }
    grabMove(lx, ly) { const g = this.grab; if (!g.on) return; const tx = lx - g.ax, ty = ly - g.ay; g.moved = Math.max(g.moved, Math.hypot(tx, ty)); g.tx = tx; g.ty = ty; }
    grabEnd() {
      const g = this.grab; if (!g.on) return; g.on = false;
      if (g.pinch) { this.events.push('boing'); this.shake = 1; this.emit('mew'); this.surprise = 0.6; }
      g.pinch = false;
    }
    // ── 업데이트 (털 물리) ──
    update(dt, inp) {
      this.t += dt; this.behave(dt, inp); this.computeT(); this.computeTail();
      if (inp.skipFur) return;
      const { part, ox, oy, ddx, ddy, len, offx, offy, vlx, vly, wx, wy, wdx, wdy } = this;
      const Mb = this.Mb, Mh = this.Mh, Ml = this.Ml, TP = this.TP, TT = this.TT, er = this.er, g = this.grab, hasG = this.hasG;
      const press = inp.press && !g.on, R2 = 0.075 * 0.075, hx = inp.hx, hy = inp.hy;
      const hvx = clamp(inp.hvx, -4, 4), hvy = clamp(inp.hvy, -4, 4), sdt = Math.min(dt, 1 / 30), K = 55, C = 8.5;
      for (let i = 0, N = this.N; i < N; i++) {
        const p = part[i], L = len[i]; let X, Y, DX, DY;
        if (p === 0) { X = Mb[0] * ox[i] + Mb[4]; Y = Mb[3] * oy[i] + Mb[5]; DX = ddx[i] * L; DY = ddy[i] * L; }
        else if (p === 8) {
          const tt = ox[i] * TN, i0 = Math.min(TN - 1, tt | 0), f = tt - i0, a = TP[i0], b = TP[i0 + 1], tg = TT[i0], w = oy[i];
          X = a[0] + (b[0] - a[0]) * f - tg[1] * w; Y = a[1] + (b[1] - a[1]) * f + tg[0] * w;
          DX = (tg[0] * ddx[i] - tg[1] * ddy[i]) * L; DY = (tg[1] * ddx[i] + tg[0] * ddy[i]) * L;
        } else if (p <= 3) {
          let x = ox[i], y = oy[i], dx = ddx[i], dy = ddy[i];
          if (p > 1) { const e = er[p - 2], bx = p === 2 ? EAR_B[0] : -EAR_B[0]; const nx = bx + e[0] * x - e[1] * y, ny = EAR_B[1] + e[1] * x + e[0] * y; x = nx; y = ny; const ndx = e[0] * dx - e[1] * dy; dy = e[1] * dx + e[0] * dy; dx = ndx; }
          let tx = x + dx * L, ty = y + dy * L;
          if (hasG) {
            let ex = x - g.ax, ey = y - g.ay, f = Math.exp(-(ex * ex + ey * ey) * g.k); x += g.dx * f; y += g.dy * f;
            ex = tx - g.ax; ey = ty - g.ay; f = Math.exp(-(ex * ex + ey * ey) * g.k); tx += g.dx * f; ty += g.dy * f;
          }
          X = Mh[0] * x + Mh[2] * y + Mh[4]; Y = Mh[1] * x + Mh[3] * y + Mh[5];
          DX = Mh[0] * tx + Mh[2] * ty + Mh[4] - X; DY = Mh[1] * tx + Mh[3] * ty + Mh[5] - Y;
        } else {
          const M = Ml[p - 4]; X = M[0] * ox[i] + M[2] * oy[i] + M[4]; Y = M[1] * ox[i] + M[3] * oy[i] + M[5];
          DX = (M[0] * ddx[i] + M[2] * ddy[i]) * L; DY = (M[1] * ddx[i] + M[3] * ddy[i]) * L;
        }
        wx[i] = X; wy[i] = Y; wdx[i] = DX; wdy[i] = DY;
        let fx = 0, fy = 0, hit = false;
        if (press) {
          const ex = X - hx, ey = Y - hy, d2 = ex * ex + ey * ey;
          if (d2 < R2) {
            hit = true; const f = 1 - d2 / R2; fx = hvx * f * 1.3 + ex * f * 6; fy = hvy * f * 1.3 + ey * f * 6;
            const along = (hvx * DX + hvy * DY) / (L + 1e-6);
            if (along < 0) { const m = -along * f * 0.9 * ((i & 1) ? 1 : -1) / (L + 1e-6); fx += -DY * m; fy += DX * m; }
          }
        }
        let o1 = offx[i], o2 = offy[i], v1 = vlx[i], v2 = vly[i];
        if (!hit && o1 * o1 + o2 * o2 < 1e-10 && v1 * v1 + v2 * v2 < 1e-10) continue;
        v1 += (fx - o1 * K - v1 * C) * sdt; v2 += (fy - o2 * K - v2 * C) * sdt;
        o1 += v1 * sdt; o2 += v2 * sdt;
        const lim = L * 1.4, m2 = o1 * o1 + o2 * o2; if (m2 > lim * lim) { const sc = lim / Math.sqrt(m2); o1 *= sc; o2 *= sc; }
        offx[i] = o1; offy[i] = o2; vlx[i] = v1; vly[i] = v2;
      }
    }
    // 털 하나 랜덤 색 (날리는 털 파티클)
    randomFur() { const g = this.groups[2]; if (!g.batches.length) return 'rgb(200,180,160)'; return g.batches[(Math.random() * g.batches.length) | 0].col; }
    // ── 피격 판정 ──
    region(x, y) {
      const [lx, ly] = this.toHeadLocal(x, y);
      if ((lx / 0.215) ** 2 + ((ly - 0.005) / 0.185) ** 2 < 1) return { r: 'head', lx, ly };
      if (ly < -0.05 && ly > -0.32 && Math.abs(lx) > 0.02 && Math.abs(lx) < 0.2 && (U.inPoly(earPoly[0], lx, ly) || U.inPoly(earPoly[1], lx, ly))) return { r: 'head', lx, ly };
      for (const li of [2, 3]) if (this.legHit(li, x, y)) return { r: 'paw' };
      const Mb = this.Mb, bx = x / Mb[0], by = (y - Mb[5]) / Mb[3];
      if (U.inPoly(bodyPoly, bx, by)) { const [top, bot] = range(bx), v = (by - top) / (bot - top); return { r: v < 0.6 ? 'back' : 'side' }; }
      for (let i = 0; i < TN; i++) {
        const a = this.TP[i], b = this.TP[i + 1], ex = b[0] - a[0], ey = b[1] - a[1];
        const f = clamp(((x - a[0]) * ex + (y - a[1]) * ey) / (ex * ex + ey * ey), 0, 1);
        if (Math.hypot(x - a[0] - ex * f, y - a[1] - ey * f) < tailW(i / TN) + 0.02) return { r: 'tail' };
      }
      for (const li of [0, 1]) if (this.legHit(li, x, y)) return { r: 'paw' };
      return null;
    }
    legHit(li, x, y) {
      const L = LEGS[li], M = this.Ml[li], pts = L.pts.map(p => ap(M, p[0] - L.pts[0][0], p[1] - L.pts[0][1]));
      const pn = U.polyNear(pts, x, y); return pn.d < L.w[Math.min(L.w.length - 1, pn.seg + 1)] + 0.03;
    }
    // ── 그리기 ──
    sp(x, y) { return [this.X0 + x * this.SS, this.Y0 + y * this.SS]; }
    hp(lx, ly) { const w = this.warp(lx, ly), M = this.Mh; return this.sp(M[0] * w[0] + M[2] * w[1] + M[4], M[1] * w[0] + M[3] * w[1] + M[5]); }
    ep(side, x, y) { const e = this.er[side], bx = side ? -EAR_B[0] : EAR_B[0], ex = x - bx, ey = y - EAR_B[1]; return this.hp(bx + e[0] * ex - e[1] * ey, EAR_B[1] + e[1] * ex + e[0] * ey); }
    shadow(ctx, X0, Y0, SS) {
      this.X0 = X0; this.Y0 = Y0; this.SS = SS;
      ctx.save(); ctx.globalCompositeOperation = 'multiply';
      const blob = (x, y, rx, ry, a) => { ctx.save(); ctx.translate(X0 + x * SS, Y0 + y * SS); ctx.scale(1, ry / rx); const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx * SS); g.addColorStop(0, `rgba(60,35,20,${a})`); g.addColorStop(0.6, `rgba(60,35,20,${a * 0.5})`); g.addColorStop(1, 'rgba(60,35,20,0)'); ctx.fillStyle = g; ctx.fillRect(-rx * SS, -rx * SS, rx * SS * 2, rx * SS * 2); ctx.restore(); };
      blob(0.04, 0.2, 0.66, 0.16, 0.6); blob(0.02, 0.235, 0.5, 0.05, 0.6);
      LEGS.forEach(L => blob(L.pc[0] + 0.01, L.pc[1] + 0.03, 0.08, 0.035, 0.4));
      ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(60,35,20,0.16)';
      for (const w of [0.12, 0.08]) { ctx.lineWidth = w * SS; ctx.beginPath(); this.TP.forEach((p, i) => { const q = this.sp(p[0] + 0.015, p[1] + 0.03); i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]); }); ctx.stroke(); }
      ctx.restore();
    }
    draw(ctx, X0, Y0, SS) {
      this.X0 = X0; this.Y0 = Y0; this.SS = SS;
      const { wx, wy, wdx, wdy, offx, offy, curl, ph } = this, t = this.t;
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (const g of this.groups) {
        this.drawUnder(ctx, g.id);
        for (const b of g.batches) {
          ctx.strokeStyle = b.col; ctx.lineWidth = b.w * SS; ctx.beginPath();
          for (let i = b.s; i < b.e; i++) {
            const rx = wx[i], ry = wy[i], dx = wdx[i], dy = wdy[i], o1 = offx[i], o2 = offy[i];
            const sw = Math.sin(t * 1.7 + ph[i]) * 0.07, cu = curl[i];
            ctx.moveTo(X0 + rx * SS, Y0 + ry * SS);
            ctx.quadraticCurveTo(X0 + (rx + dx * 0.5 - dy * cu + o1 * 0.35) * SS, Y0 + (ry + dy * 0.5 + dx * cu + o2 * 0.35) * SS,
              X0 + (rx + dx + o1 - dy * sw) * SS, Y0 + (ry + dy + o2 + dx * sw) * SS);
          }
          ctx.stroke();
        }
        this.drawAfter(ctx, g.id);
      }
    }
    legPath(ctx, li, col) {
      const L = LEGS[li], M = this.Ml[li], p0 = L.pts[0], SS = this.SS;
      const P = L.pts.map(p => this.sp(...ap(M, p[0] - p0[0], p[1] - p0[1])));
      ctx.strokeStyle = col; ctx.fillStyle = col;
      for (let i = 0; i < P.length - 1; i++) { const a = i ? P[i] : [U.lerp(P[0][0], P[1][0], 0.35), U.lerp(P[0][1], P[1][1], 0.35)]; ctx.lineWidth = (L.w[i] + L.w[i + 1]) * SS * 0.9; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(P[i + 1][0], P[i + 1][1]); ctx.stroke(); }
      const c = this.sp(...ap(M, L.pc[0] - p0[0], L.pc[1] - p0[1])), a = Math.atan2(M[1] * L.ld[0] + M[3] * L.ld[1], M[0] * L.ld[0] + M[2] * L.ld[1]);
      ctx.beginPath(); ctx.ellipse(c[0], c[1], L.paw * 1.3 * SS, L.paw * 0.9 * SS, a, 0, 6.283); ctx.fill();
      return { c, a };
    }
    drawUnder(ctx, id) {
      const u = this.under, SS = this.SS;
      ctx.lineCap = 'round';
      if (id === 0) { this.legPath(ctx, 0, U.css(U.mul(u.l, 0.75))); this.legPath(ctx, 1, U.css(U.mul(u.l, 0.75))); }
      else if (id === 2) {
        ctx.strokeStyle = U.css(u.t);
        for (let i = 0; i < TN; i++) { const a = this.sp(...this.TP[i]), b = this.sp(...this.TP[i + 1]); ctx.lineWidth = tailW(i / TN) * 1.9 * SS; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); }
      } else if (id === 1) {
        const Mb = this.Mb; ctx.beginPath(); bodyPoly.forEach((p, i) => { const q = this.sp(p[0] * Mb[0], Mb[5] + p[1] * Mb[3]); i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]); }); ctx.closePath();
        const g = ctx.createLinearGradient(0, this.Y0 - 0.31 * SS, 0, this.Y0 + 0.24 * SS); g.addColorStop(0, U.css(U.mul(u.bt, 1.1))); g.addColorStop(0.45, U.css(U.mix(u.bt, u.bb, 0.5))); g.addColorStop(1, U.css(U.mul(u.bb, 0.62)));
        ctx.fillStyle = g; ctx.fill();
      } else if (id === 3) { this.legPath(ctx, 2, U.css(u.l)); this.legPath(ctx, 3, U.css(u.l)); }
      else if (id === 4) {
        const B = this.B, dk = B.id === 'black' || B.id === 'tux' || B.id === 'russian';
        for (let s = 0; s < 2; s++) {
          ctx.beginPath(); earPoly[s].forEach((p, i) => { const q = this.ep(s, p[0], p[1]); i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]); }); ctx.closePath();
          ctx.fillStyle = U.css(u.e); ctx.fill();
          ctx.beginPath(); earIn[s].forEach((p, i) => { const q = this.ep(s, p[0], p[1]); i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]); }); ctx.closePath();
          const b = this.ep(s, s ? 0.1 : -0.1, -0.11), tp = this.ep(s, s ? 0.15 : -0.15, -0.28);
          const g = ctx.createLinearGradient(b[0], b[1], tp[0], tp[1]);
          g.addColorStop(0, dk ? 'rgb(120,86,92)' : 'rgb(196,120,124)'); g.addColorStop(0.5, dk ? 'rgb(160,118,124)' : 'rgb(236,170,168)'); g.addColorStop(1, dk ? 'rgb(110,84,88)' : 'rgb(210,140,140)');
          ctx.fillStyle = g; ctx.fill();
          ctx.save(); ctx.clip(); ctx.strokeStyle = 'rgba(80,30,30,0.25)'; ctx.lineWidth = 0.006 * SS;
          const m = this.ep(s, s ? 0.07 : -0.07, -0.14); ctx.beginPath(); ctx.moveTo(m[0], m[1]); const m2 = this.ep(s, s ? 0.14 : -0.14, -0.26); ctx.quadraticCurveTo((m[0] + m2[0]) / 2 + (s ? -1 : 1) * 0.01 * SS, (m[1] + m2[1]) / 2, m2[0], m2[1]); ctx.stroke(); ctx.restore();
        }
      } else if (id === 5) {
        ctx.beginPath(); headPoly.forEach((p, i) => { const q = this.hp(p[0], p[1]); i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]); }); ctx.closePath();
        const c = this.hp(-0.04, -0.05), g = ctx.createRadialGradient(c[0], c[1], 0, c[0], c[1], 0.24 * SS);
        g.addColorStop(0, U.css(U.mul(u.h, 1.15))); g.addColorStop(1, U.css(U.mul(u.h, 0.8))); ctx.fillStyle = g; ctx.fill();
      }
    }
    drawAfter(ctx, id) {
      const SS = this.SS;
      if (id === 1) {
        const Mb = this.Mb; ctx.save(); ctx.beginPath(); bodyPoly.forEach((p, i) => { const q = this.sp(p[0] * Mb[0], Mb[5] + p[1] * Mb[3]); i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]); }); ctx.closePath(); ctx.clip();
        const hl = this.sp(-0.05, -0.2), g = ctx.createRadialGradient(hl[0], hl[1], 0, hl[0], hl[1], 0.5 * SS);
        g.addColorStop(0, 'rgba(255,244,225,0.16)'); g.addColorStop(1, 'rgba(255,244,225,0)'); ctx.fillStyle = g; ctx.fillRect(this.X0 - SS, this.Y0 - SS, 2 * SS, 2 * SS);
        const sg = ctx.createLinearGradient(0, this.Y0 - 0.05 * SS, 0, this.Y0 + 0.25 * SS); sg.addColorStop(0, 'rgba(40,22,10,0)'); sg.addColorStop(1, 'rgba(40,22,10,0.42)');
        ctx.fillStyle = sg; ctx.fillRect(this.X0 - SS, this.Y0 - 0.05 * SS, 2 * SS, 0.4 * SS);
        const th = this.sp(0.31, 0.05), tg = ctx.createRadialGradient(th[0] - 0.05 * SS, th[1] - 0.06 * SS, 0, th[0], th[1], 0.2 * SS);
        tg.addColorStop(0, 'rgba(255,240,220,0.1)'); tg.addColorStop(0.75, 'rgba(0,0,0,0)'); tg.addColorStop(1, 'rgba(40,20,10,0.16)'); ctx.fillStyle = tg; ctx.fillRect(th[0] - 0.2 * SS, th[1] - 0.2 * SS, 0.4 * SS, 0.4 * SS);
        ctx.restore();
      }
      if (id === 3) {
        for (const li of [2, 3]) {
          const L = LEGS[li], M = this.Ml[li], p0 = L.pts[0], c = this.sp(...ap(M, L.pc[0] - p0[0], L.pc[1] - p0[1]));
          const a = Math.atan2(M[1] * L.ld[0] + M[3] * L.ld[1], M[0] * L.ld[0] + M[2] * L.ld[1]), ca = Math.cos(a), sa = Math.sin(a), pr = L.paw * SS;
          const spread = li === 2 ? this.knead : 0;
          if (spread > 0.3) {
            ctx.fillStyle = `rgba(214,150,150,${(spread - 0.3) * 0.5})`;
            for (let k = -1.5; k <= 1.5; k++) { const ox = ca * pr * 1.25 - sa * k * pr * 0.42 * (1 + spread * 0.3), oy = sa * pr * 1.25 + ca * k * pr * 0.42 * (1 + spread * 0.3); ctx.beginPath(); ctx.ellipse(c[0] + ox, c[1] + oy, pr * 0.2, pr * 0.16, a, 0, 6.283); ctx.fill(); }
          }
          ctx.strokeStyle = 'rgba(40,25,15,0.38)'; ctx.lineWidth = Math.max(1, 0.004 * SS);
          for (const k of [-1, 0, 1]) {
            const off = k * pr * 0.4 * (1 + spread * 0.3);
            ctx.beginPath(); ctx.moveTo(c[0] + ca * pr * 0.55 - sa * off, c[1] + sa * pr * 0.55 + ca * off); ctx.lineTo(c[0] + ca * pr * 1.3 - sa * off * 1.15, c[1] + sa * pr * 1.3 + ca * off * 1.15); ctx.stroke();
          }
        }
      } else if (id === 4) {
        ctx.strokeStyle = 'rgba(250,246,240,0.6)'; ctx.lineWidth = Math.max(0.6, 0.0018 * SS);
        for (let s = 0; s < 2; s++) for (let k = 0; k < 7; k++) {
          const sg = s ? 1 : -1, bx = sg * (0.07 + k * 0.012), by = -0.12 - k * 0.006;
          const a = this.ep(s, bx, by), m = this.ep(s, bx + sg * 0.03, by - 0.05 - k * 0.004), e = this.ep(s, bx + sg * (0.02 + k * 0.006), by - 0.09 - k * 0.008);
          ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.quadraticCurveTo(m[0], m[1], e[0], e[1]); ctx.stroke();
        }
      } else if (id === 5) this.face(ctx);
    }
    face(ctx) {
      const B = this.B, s = this.st, SS = this.SS * HS, t = this.t, P = (x, y) => this.hp(x, y);
      const light = B.id === 'black' || B.id === 'tux' ? 0.12 : 0.2;
      // 입가 볼록함
      for (const sd of [-1, 1]) { const c = P(sd * 0.032, 0.09); const g = ctx.createRadialGradient(c[0], c[1] - 0.01 * SS, 0, c[0], c[1], 0.042 * SS); g.addColorStop(0, `rgba(255,255,255,${light})`); g.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(c[0], c[1], 0.042 * SS, 0, 6.283); ctx.fill(); }
      { const c = P(0, 0.13); const g = ctx.createRadialGradient(c[0], c[1], 0, c[0], c[1], 0.05 * SS); g.addColorStop(0, 'rgba(40,20,10,0.2)'); g.addColorStop(1, 'rgba(40,20,10,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(c[0], c[1], 0.05 * SS, 0, 6.283); ctx.fill(); }
      this.eye(ctx, -1); this.eye(ctx, 1);
      // 코
      const nc = B.nose, nTop = U.css(U.mix(nc, [255, 255, 255], 0.18)), nBot = U.css(U.mul(nc, 0.78));
      const n1 = P(-0.026, 0.044), n2 = P(0, 0.037), n3 = P(0.026, 0.044), n4 = P(0.023, 0.056), n5 = P(0.004, 0.07), n6 = P(0, 0.073), n7 = P(-0.004, 0.07), n8 = P(-0.023, 0.056);
      ctx.beginPath(); ctx.moveTo(n1[0], n1[1]); ctx.quadraticCurveTo(n2[0], n2[1], n3[0], n3[1]); ctx.quadraticCurveTo(n4[0], n4[1], n5[0], n5[1]); ctx.quadraticCurveTo(n6[0], n6[1], n7[0], n7[1]); ctx.quadraticCurveTo(n8[0], n8[1], n1[0], n1[1]); ctx.closePath();
      const ng = ctx.createLinearGradient(0, n2[1], 0, n6[1]); ng.addColorStop(0, nTop); ng.addColorStop(1, nBot); ctx.fillStyle = ng; ctx.fill();
      ctx.strokeStyle = 'rgba(40,20,20,0.35)'; ctx.lineWidth = 0.003 * SS; ctx.stroke();
      ctx.fillStyle = 'rgba(30,12,12,0.55)';
      for (const sd of [-1, 1]) { const a = P(sd * 0.014, 0.062), b = P(sd * 0.006, 0.066); ctx.beginPath(); ctx.ellipse((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0.0065 * SS, 0.0032 * SS, sd * 0.5 + s.headRot, 0, 6.283); ctx.fill(); }
      { const h = P(-0.006, 0.047); ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.beginPath(); ctx.ellipse(h[0], h[1], 0.009 * SS, 0.004 * SS, s.headRot, 0, 6.283); ctx.fill(); }
      // 입
      const mo = s.mouth, line = 'rgba(45,25,22,0.85)';
      if (mo > 0.03) {
        const top = 0.084, bot = 0.09 + 0.075 * mo, wd = 0.026 + 0.012 * mo;
        const a = P(-wd, top + 0.004), b = P(0, top - 0.004), c = P(wd, top + 0.004), d = P(wd * 0.9, bot), e = P(0, bot), f = P(-wd * 0.9, bot);
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.quadraticCurveTo(b[0], b[1], c[0], c[1]); ctx.quadraticCurveTo(d[0], d[1], e[0], e[1]); ctx.quadraticCurveTo(f[0], f[1], a[0], a[1]); ctx.closePath();
        const mg = ctx.createLinearGradient(0, b[1], 0, e[1]); mg.addColorStop(0, '#3a1214'); mg.addColorStop(1, '#8a3038'); ctx.fillStyle = mg; ctx.fill();
        const tc = P(0, bot - 0.012 * mo); ctx.fillStyle = '#e8838f'; ctx.beginPath(); ctx.ellipse(tc[0], tc[1], wd * 0.62 * SS, 0.017 * mo * SS, s.headRot, 0, 6.283); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.beginPath(); ctx.ellipse(tc[0] - 0.006 * SS, tc[1] - 0.004 * SS * mo, wd * 0.25 * SS, 0.005 * mo * SS, s.headRot, 0, 6.283); ctx.fill();
        ctx.fillStyle = '#fbf8f2';
        for (const sd of [-1, 1]) { const f1 = P(sd * wd * 0.72, top + 0.002), f2 = P(sd * wd * 0.5, top + 0.002), f3 = P(sd * wd * 0.63, top + 0.004 + 0.014 * mo); ctx.beginPath(); ctx.moveTo(f1[0], f1[1]); ctx.lineTo(f2[0], f2[1]); ctx.lineTo(f3[0], f3[1]); ctx.fill(); }
        ctx.strokeStyle = line; ctx.lineWidth = 0.004 * SS; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.quadraticCurveTo(b[0], b[1], c[0], c[1]); ctx.quadraticCurveTo(d[0], d[1], e[0], e[1]); ctx.quadraticCurveTo(f[0], f[1], a[0], a[1]); ctx.stroke();
      } else {
        ctx.strokeStyle = line; ctx.lineWidth = 0.0042 * SS; ctx.lineCap = 'round';
        const a = P(0, 0.073), b = P(0, 0.087); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]);
        for (const sd of [-1, 1]) { const c = P(sd * 0.013, 0.098), d = P(sd * 0.032, 0.093); ctx.moveTo(b[0], b[1]); ctx.quadraticCurveTo(c[0], c[1], d[0], d[1]); }
        ctx.stroke();
      }
      // 수염 자국 + 수염
      ctx.fillStyle = 'rgba(40,25,20,0.35)';
      for (const sd of [-1, 1]) for (let r = 0; r < 3; r++) for (let k = 0; k < 3; k++) { const d = P(sd * (0.022 + k * 0.011 + r * 0.003), 0.08 + r * 0.008); ctx.beginPath(); ctx.arc(d[0], d[1], 0.0026 * SS, 0, 6.283); ctx.fill(); }
      const wl = B.id === 'black' ? 'rgba(240,236,230,0.9)' : 'rgba(255,255,255,0.88)';
      for (const sd of [-1, 1]) for (let k = 0; k < 5; k++) {
        const sx = sd * (0.04 + k * 0.004), sy = 0.081 + k * 0.0068;
        const a = (sd > 0 ? (-0.24 + k * 0.13) : (Math.PI + 0.24 - k * 0.13)) - sd * s.whisk * 0.3 + Math.sin(t * 2.1 + k * 1.3 + sd) * 0.025;
        const L = 0.2 + 0.025 * Math.sin(k * 2.3 + sd);
        const a0 = P(sx, sy), m = P(sx + Math.cos(a) * L * 0.5, sy + Math.sin(a) * L * 0.5 + 0.012), e = P(sx + Math.cos(a) * L, sy + Math.sin(a) * L + 0.035);
        if (B.id === 'persian' || B.id === 'siamese' || B.id === 'calico') { ctx.strokeStyle = 'rgba(80,60,50,0.22)'; ctx.lineWidth = 0.004 * SS; ctx.beginPath(); ctx.moveTo(a0[0], a0[1] + 1); ctx.quadraticCurveTo(m[0], m[1] + 1, e[0], e[1] + 1); ctx.stroke(); }
        ctx.strokeStyle = wl; ctx.lineWidth = Math.max(0.7, 0.0028 * SS); ctx.beginPath(); ctx.moveTo(a0[0], a0[1]); ctx.quadraticCurveTo(m[0], m[1], e[0], e[1]); ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = Math.max(0.6, 0.002 * SS);
      for (const sd of [-1, 1]) for (let k = 0; k < 3; k++) { const a = P(sd * (0.05 + k * 0.012), -0.058 - k * 0.003), m = P(sd * (0.07 + k * 0.02), -0.1 - k * 0.01), e = P(sd * (0.09 + k * 0.03), -0.115 - k * 0.008); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.quadraticCurveTo(m[0], m[1], e[0], e[1]); ctx.stroke(); }
      // 꼬집힌 자국
      const g = this.grab;
      if (g.on && g.pinch) {
        const c = P(g.ax, g.ay); ctx.strokeStyle = 'rgba(60,30,20,0.35)'; ctx.lineWidth = 0.004 * SS;
        for (let k = -1; k <= 1; k++) { ctx.beginPath(); ctx.arc(c[0] + k * 0.012 * SS, c[1], 0.02 * SS, -2.4, -0.7); ctx.stroke(); }
        ctx.fillStyle = 'rgba(255,140,150,0.25)'; ctx.beginPath(); ctx.arc(c[0], c[1], 0.035 * SS, 0, 6.283); ctx.fill();
      }
    }
    eye(ctx, sd) {
      const B = this.B, s = this.st, SS = this.SS * HS, P = (x, y) => this.hp(x, y);
      const cx = sd * 0.073, cy = -0.012, rx = 0.044, ry = 0.034, tilt = sd * 0.16, ct = Math.cos(tilt), st = Math.sin(tilt);
      const op = sd < 0 ? s.eyeL : s.eyeR, o = Math.min(op, 1), big = Math.max(1, op);
      const up = [], lo = [], N = 14;
      for (let i = 0; i <= N; i++) {
        const u = -1 + 2 * i / N, xx = u * rx * (1 + (big - 1) * 0.3), q = Math.sqrt(1 - u * u);
        const mid = ry * 0.22, yl = lerp(mid, q * ry * 0.82 * big, 0.35 + 0.65 * o), yu0 = -q * ry * (1 + 0.14 * u * sd) * big, yu = lerp(mid - 0.002 - q * 0.004, yu0, o);
        up.push(P(cx + xx * ct - yu * st, cy + xx * st + yu * ct)); lo.push(P(cx + xx * ct - yl * st, cy + xx * st + yl * ct));
      }
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      if (o < 0.12) {
        ctx.strokeStyle = 'rgba(25,15,12,0.9)'; ctx.lineWidth = 0.0065 * SS; ctx.beginPath(); lo.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.stroke();
        return;
      }
      const path = () => { ctx.beginPath(); up.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); for (let i = N; i >= 0; i--) ctx.lineTo(lo[i][0], lo[i][1]); ctx.closePath(); };
      ctx.save(); path(); ctx.clip();
      const ic = P(cx + s.lookX * 0.011, cy + 0.002 + s.lookY * 0.007), ir = rx * 0.98 * SS * big;
      ctx.fillStyle = '#1a120c'; ctx.fillRect(ic[0] - ir * 2, ic[1] - ir * 2, ir * 4, ir * 4);
      const e0 = B.eye[0], e1 = B.eye[1];
      const g = ctx.createRadialGradient(ic[0], ic[1], 0, ic[0], ic[1], ir);
      g.addColorStop(0, U.css(U.mix(e0, [255, 250, 220], 0.25))); g.addColorStop(0.5, U.css(e0)); g.addColorStop(0.86, U.css(e1)); g.addColorStop(1, U.css(U.mul(e1, 0.45)));
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(ic[0], ic[1], ir, 0, 6.283); ctx.fill();
      ctx.lineWidth = Math.max(0.5, ir * 0.03);
      for (let k = 0; k < 28; k++) { const a = k / 28 * 6.283 + (k % 3) * 0.05; ctx.strokeStyle = k % 2 ? 'rgba(255,255,230,0.14)' : 'rgba(40,30,10,0.16)'; ctx.beginPath(); ctx.moveTo(ic[0] + Math.cos(a) * ir * 0.3, ic[1] + Math.sin(a) * ir * 0.3); ctx.lineTo(ic[0] + Math.cos(a) * ir * 0.92, ic[1] + Math.sin(a) * ir * 0.92); ctx.stroke(); }
      const pu = s.pupil, pw = ir * (0.1 + 0.62 * pu * pu), phh = ir * (0.8 + 0.12 * pu);
      ctx.fillStyle = '#070505'; ctx.beginPath(); ctx.ellipse(ic[0], ic[1], pw, phh, s.headRot, 0, 6.283); ctx.fill();
      const lg = ctx.createLinearGradient(0, ic[1] - ir * 1.1, 0, ic[1] + ir * 0.2); lg.addColorStop(0, 'rgba(0,0,0,0.6)'); lg.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = lg; ctx.fillRect(ic[0] - ir * 2, ic[1] - ir * 2, ir * 4, ir * 3);
      ctx.fillStyle = 'rgba(255,255,255,0.92)'; ctx.beginPath(); ctx.ellipse(ic[0] - ir * 0.36, ic[1] - ir * 0.38, ir * 0.2, ir * 0.15, -0.5, 0, 6.283); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); ctx.arc(ic[0] + ir * 0.3, ic[1] + ir * 0.33, ir * 0.07, 0, 6.283); ctx.fill();
      const rg = ctx.createRadialGradient(ic[0] + ir * 0.2, ic[1] + ir * 0.3, 0, ic[0] + ir * 0.2, ic[1] + ir * 0.3, ir * 0.8); rg.addColorStop(0, 'rgba(255,255,240,0.18)'); rg.addColorStop(1, 'rgba(255,255,240,0)'); ctx.fillStyle = rg; ctx.fillRect(ic[0] - ir, ic[1] - ir, ir * 2, ir * 2);
      ctx.restore();
      ctx.strokeStyle = 'rgba(22,14,10,0.9)'; ctx.lineWidth = 0.0042 * SS; path(); ctx.stroke();
      ctx.lineWidth = 0.0062 * SS; ctx.beginPath(); up.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.stroke();
      const ex = P(cx - sd * rx * 1.25, cy + 0.018); ctx.lineWidth = 0.004 * SS; ctx.beginPath(); ctx.moveTo(sd < 0 ? up[N][0] : up[0][0], sd < 0 ? up[N][1] : up[0][1]); ctx.lineTo(ex[0], ex[1]); ctx.stroke();
    }
    static thumb(bi, w, h) {
      const c = U.canvas(w, h), x = c.getContext('2d'), S = Math.min(w / 1.3, h / 0.85);
      const cat = new Cat(bi, S, false); cat.sleep = 0; cat.sleepT = 0; cat.st.eyeL = cat.st.eyeR = 1;
      cat.update(0.016, { press: false, hx: 0, hy: 0, hvx: 0, hvy: 0 }); cat.st.eyeL = cat.st.eyeR = 1; cat.computeT();
      const X0 = w / 2 + 0.02 * S, Y0 = h / 2 + 0.06 * S; cat.shadow(x, X0, Y0, S); cat.draw(x, X0, Y0, S); return c;
    }
  }
  Cat.BREEDS = BREEDS;
  return Cat;
})();
