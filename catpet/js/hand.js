'use strict';
/* 사람 손 (손등 시점) — 손가락 마디, 주름, 손톱, 힘줄, 니트 소매까지 절차적으로 그림 */
const Hand = (() => {
  const { clamp, lerp, mix, css } = U;
  const SK = { base: [236, 188, 160], dark: [190, 124, 102], light: [252, 224, 204], red: [226, 142, 128] };
  const DEG = Math.PI / 180;
  const FING = [
    { mcp: [-0.33, 0.56], a: -7, L: [0.40, 0.24, 0.20], w: [0.185, 0.168, 0.152, 0.138] },
    { mcp: [-0.10, 0.52], a: -1.5, L: [0.45, 0.28, 0.21], w: [0.195, 0.175, 0.158, 0.142] },
    { mcp: [0.13, 0.55], a: 4, L: [0.42, 0.26, 0.20], w: [0.182, 0.165, 0.15, 0.135] },
    { mcp: [0.34, 0.62], a: 11, L: [0.32, 0.19, 0.17], w: [0.158, 0.142, 0.13, 0.118] },
  ];
  const PALM = [[-0.44, 0.60], [-0.40, 0.50], [-0.33, 0.46], [-0.22, 0.45], [-0.10, 0.42], [0.02, 0.44], [0.13, 0.46], [0.25, 0.50], [0.34, 0.54], [0.43, 0.60], [0.46, 0.72], [0.43, 0.95], [0.38, 1.2], [0.34, 1.42], [0.33, 1.7], [-0.27, 1.7], [-0.30, 1.42], [-0.35, 1.22], [-0.42, 1.02], [-0.47, 0.82]];
  const X0 = 1.3, Y0 = 1.45, CW = 2.6, CH = 4.4;
  let cv = null, cx = null, cu = 0, skinTex = null, knitTex = null;

  function ensure(u) {
    if (cv && Math.abs(u - cu) < 0.5) return;
    cu = u; cv = U.canvas(CW * u, CH * u); cx = cv.getContext('2d');
    if (!skinTex) {
      skinTex = U.canvas(96, 96); const tx = skinTex.getContext('2d'), im = tx.createImageData(96, 96), n = U.tileFbm(96, 96, 24, 24, 2, 3);
      for (let i = 0; i < 96 * 96; i++) { const v = n[i] + (Math.random() - 0.5) * 0.3, c = v > 0.5 ? SK.light : SK.dark; im.data[i * 4] = c[0]; im.data[i * 4 + 1] = c[1]; im.data[i * 4 + 2] = c[2]; im.data[i * 4 + 3] = Math.min(255, Math.abs(v - 0.5) * 2 * 160); }
      tx.putImageData(im, 0, 0);
      knitTex = Tex.knit('sleeve', [226, 212, 192], 16, 18);
    }
  }
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  function smooth(c, pts) {
    const n = pts.length, m0 = mid(pts[n - 1], pts[0]); c.beginPath(); c.moveTo(m0[0], m0[1]);
    for (let i = 0; i < n; i++) { const p = pts[i], m = mid(p, pts[(i + 1) % n]); c.quadraticCurveTo(p[0], p[1], m[0], m[1]); }
    c.closePath();
  }
  function blob(c, x, y, r, col, sy = 1) { c.save(); c.translate(x, y); c.scale(1, sy); const g = c.createRadialGradient(0, 0, 0, 0, 0, r); g.addColorStop(0, col); g.addColorStop(1, col.replace(/[\d.]+\)$/, '0)')); c.fillStyle = g; c.fillRect(-r, -r, 2 * r, 2 * r); c.restore(); }
  function chain(base, a0, L, curl, lat) {
    let ang = a0, p = base.slice(), acc = 0; const J = [p.slice()], D = [];
    for (let k = 0; k < L.length; k++) { acc += curl[k]; const l = L[k] * Math.cos(Math.min(acc, 1.5)); ang += lat[k]; const d = [Math.sin(ang), -Math.cos(ang)]; p = [p[0] + d[0] * l, p[1] + d[1] * l]; J.push(p.slice()); D.push(d); }
    return { J, D, acc };
  }
  function outline(J, D, W) {
    const left = [], right = [];
    const pair = (p, d, w) => { const nx = -d[1], ny = d[0]; left.push([p[0] + nx * w / 2, p[1] + ny * w / 2]); right.push([p[0] - nx * w / 2, p[1] - ny * w / 2]); };
    pair([J[0][0] - D[0][0] * 0.14, J[0][1] - D[0][1] * 0.14], D[0], W[0] * 1.05);
    for (let k = 0; k < D.length; k++) {
      const a = J[k], b = J[k + 1], d = D[k];
      if (k > 0) pair(a, [(D[k - 1][0] + d[0]) / 2, (D[k - 1][1] + d[1]) / 2], W[k] * 1.05);
      pair(mid(a, b), d, (W[k] + W[k + 1]) / 2 * 0.95);
    }
    const n = D.length, tip = J[n], d = D[n - 1], r = W[n] / 2, nx = -d[1], ny = d[0], tc = [tip[0] - d[0] * r * 0.5, tip[1] - d[1] * r * 0.5], tp = [];
    for (let i = 0; i <= 8; i++) { const a = Math.PI * i / 8; tp.push([tc[0] + nx * r * Math.cos(a) + d[0] * r * 1.1 * Math.sin(a), tc[1] + ny * r * Math.cos(a) + d[1] * r * 1.1 * Math.sin(a)]); }
    return [...left, ...tp, ...right.reverse()];
  }
  function nail(c, J, D, W, thumb) {
    const n = D.length, d = D[n - 1], Ld = Math.hypot(J[n][0] - J[n - 1][0], J[n][1] - J[n - 1][1]), wt = W[n];
    const nl = clamp(Ld * 0.62 + 0.012, 0.03, 0.16), nw = wt * (thumb ? 0.55 : 0.68), off = thumb ? -wt * 0.14 : 0;
    const te = [J[n][0] + d[0] * wt * 0.22, J[n][1] + d[1] * wt * 0.22];
    c.save(); c.translate(te[0] - d[0] * nl * 0.5 - d[1] * off, te[1] - d[1] * nl * 0.5 + d[0] * off); c.rotate(Math.atan2(d[0], -d[1]));
    const path = () => {
      c.beginPath(); c.moveTo(-nw / 2, nl / 2 - nw * 0.12); c.quadraticCurveTo(-nw / 2, nl / 2, -nw * 0.3, nl / 2); c.lineTo(nw * 0.3, nl / 2);
      c.quadraticCurveTo(nw / 2, nl / 2, nw / 2, nl / 2 - nw * 0.12); c.lineTo(nw * 0.52, -nl / 2 + nw * 0.3);
      c.quadraticCurveTo(nw * 0.45, -nl / 2 - nw * 0.06, 0, -nl / 2 - nw * 0.09); c.quadraticCurveTo(-nw * 0.45, -nl / 2 - nw * 0.06, -nw * 0.52, -nl / 2 + nw * 0.3); c.closePath();
    };
    c.save(); c.translate(0, 0.005); path(); c.fillStyle = 'rgba(150,80,70,0.35)'; c.fill(); c.restore();
    path(); const g = c.createLinearGradient(0, nl / 2, 0, -nl / 2 - nw * 0.09);
    g.addColorStop(0, '#f3d6cc'); g.addColorStop(0.18, '#eebdb3'); g.addColorStop(0.55, '#e8aea4'); g.addColorStop(0.76, '#efc2b6'); g.addColorStop(0.84, '#f8e8de'); g.addColorStop(1, '#fcf5ec');
    c.fillStyle = g; c.fill(); c.save(); c.clip();
    const sg = c.createLinearGradient(-nw / 2, 0, nw / 2, 0); sg.addColorStop(0, 'rgba(140,70,60,0.38)'); sg.addColorStop(0.28, 'rgba(255,255,255,0.08)'); sg.addColorStop(0.55, 'rgba(255,255,255,0)'); sg.addColorStop(1, 'rgba(140,70,60,0.42)');
    c.fillStyle = sg; c.fillRect(-nw, -nl, nw * 2, nl * 2);
    c.fillStyle = 'rgba(255,242,238,0.55)'; c.beginPath(); c.ellipse(0, nl / 2, nw * 0.3, nl * 0.22, 0, Math.PI, 0); c.fill();
    c.strokeStyle = 'rgba(255,252,248,0.6)'; c.lineWidth = 0.006; c.beginPath(); c.moveTo(-nw * 0.5, -nl * 0.22); c.quadraticCurveTo(0, -nl * 0.4, nw * 0.5, -nl * 0.22); c.stroke();
    c.lineCap = 'round'; c.strokeStyle = 'rgba(255,255,255,0.75)'; c.lineWidth = 0.011; c.beginPath(); c.moveTo(-nw * 0.17, nl * 0.3); c.quadraticCurveTo(-nw * 0.22, 0, -nw * 0.12, -nl * 0.35); c.stroke();
    c.strokeStyle = 'rgba(255,255,255,0.22)'; c.lineWidth = 0.032; c.stroke();
    c.fillStyle = 'rgba(255,255,255,0.9)'; c.beginPath(); c.arc(-nw * 0.13, -nl * 0.05, 0.007, 0, 6.283); c.fill();
    c.restore();
    c.strokeStyle = 'rgba(160,80,70,0.55)'; c.lineWidth = 0.007; c.beginPath(); c.moveTo(-nw * 0.47, nl / 2 - nw * 0.06); c.quadraticCurveTo(0, nl / 2 + nw * 0.13, nw * 0.47, nl / 2 - nw * 0.06); c.stroke();
    c.strokeStyle = 'rgba(255,232,218,0.55)'; c.lineWidth = 0.006; c.beginPath(); c.moveTo(-nw * 0.42, nl / 2 + 0.014); c.quadraticCurveTo(0, nl / 2 + nw * 0.22, nw * 0.42, nl / 2 + 0.014); c.stroke();
    c.strokeStyle = 'rgba(170,95,82,0.3)'; c.lineWidth = 0.006;
    for (const s of [-1, 1]) { c.beginPath(); c.moveTo(s * nw * 0.55, nl / 2 - nw * 0.1); c.quadraticCurveTo(s * nw * 0.62, 0, s * nw * 0.56, -nl / 2 + nw * 0.3); c.stroke(); }
    c.restore();
  }
  function drawFinger(c, J, D, W, acc, thumb) {
    const out = outline(J, D, W), n = D.length; smooth(c, out);
    const g = c.createLinearGradient(J[0][0], J[0][1], J[n][0], J[n][1]);
    g.addColorStop(0, css(SK.base)); g.addColorStop(0.7, css(mix(SK.base, SK.red, 0.12))); g.addColorStop(1, css(mix(SK.base, SK.red, 0.3)));
    c.fillStyle = g; c.fill(); c.save(); c.clip();
    c.strokeStyle = 'rgba(160,90,75,0.42)'; c.lineWidth = 0.075; c.stroke();
    c.strokeStyle = 'rgba(120,60,50,0.3)'; c.lineWidth = 0.025; c.stroke();
    c.lineCap = 'round'; c.lineJoin = 'round';
    const hl = (w, a, off) => { c.strokeStyle = `rgba(255,238,224,${a})`; c.lineWidth = w; c.beginPath(); for (let k = 0; k <= n; k++) { const p = J[k], d = D[Math.min(k, n - 1)]; const x = p[0] + d[1] * off, y = p[1] - d[0] * off; k ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke(); };
    hl(W[1] * 0.5, 0.12, 0.02); hl(W[1] * 0.2, 0.16, 0.032);
    for (const [j, cnt, a] of [[1, thumb ? 2 : 4, 0.34], [2, 2, 0.26]]) {
      if (j >= n) continue;
      const p = J[j], d0 = [(D[j - 1][0] + D[j][0]) / 2, (D[j - 1][1] + D[j][1]) / 2], m = Math.hypot(d0[0], d0[1]), d = [d0[0] / m, d0[1] / m], nx = -d[1], ny = d[0], w = W[j];
      blob(c, p[0], p[1], w * 0.6, 'rgba(214,128,112,0.24)');
      c.strokeStyle = `rgba(150,82,70,${a})`; c.lineWidth = 0.0065;
      for (let k = 0; k < cnt; k++) {
        const o = (k - (cnt - 1) / 2) * 0.016, x0 = p[0] + d[0] * o, y0 = p[1] + d[1] * o, s = w * (0.33 - Math.abs(k - (cnt - 1) / 2) * 0.05);
        c.beginPath(); c.moveTo(x0 + nx * s, y0 + ny * s); c.quadraticCurveTo(x0 + d[0] * 0.013, y0 + d[1] * 0.013, x0 - nx * s, y0 - ny * s); c.stroke();
      }
      blob(c, p[0] - d[0] * 0.035, p[1] - d[1] * 0.035, w * 0.3, 'rgba(255,240,230,0.2)');
    }
    c.restore();
    if (acc < 1.3) nail(c, J, D, W, thumb);
  }
  function ik(M, T, a, b, prefLeft) {
    const dx = T[0] - M[0], dy = T[1] - M[1], d = clamp(Math.hypot(dx, dy), Math.abs(a - b) + 1e-3, a + b - 1e-3);
    const base = Math.atan2(dy, dx), k = Math.acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1));
    const opts = [base + k, base - k].map(t => [M[0] + Math.cos(t) * a, M[1] + Math.sin(t) * a]);
    const J = prefLeft ? (opts[0][0] < opts[1][0] ? opts[0] : opts[1]) : opts[0];
    const ex = T[0] - J[0], ey = T[1] - J[1], m = Math.hypot(ex, ey);
    return [J, [J[0] + ex / m * b, J[1] + ey / m * b]];
  }
  // st: {press, pinch, t, lvx, lvy, scratch}
  function render(st) {
    const c = cx, t = st.t, pr = st.press, pi = st.pinch;
    c.lineJoin = 'round';
    // 팔뚝
    c.beginPath(); c.moveTo(-0.3, 1.35); c.quadraticCurveTo(-0.33, 2.0, -0.38, 2.95); c.lineTo(0.44, 2.95); c.quadraticCurveTo(0.39, 2.0, 0.36, 1.35); c.closePath();
    let g = c.createLinearGradient(-0.4, 0, 0.45, 0); g.addColorStop(0, css(SK.dark)); g.addColorStop(0.3, css(mix(SK.base, SK.light, 0.3))); g.addColorStop(0.65, css(SK.base)); g.addColorStop(1, css(mix(SK.dark, SK.base, 0.3)));
    c.fillStyle = g; c.fill(); c.save(); c.clip();
    const fg = c.createLinearGradient(0, 2.1, 0, 2.45); fg.addColorStop(0, 'rgba(110,60,45,0)'); fg.addColorStop(1, 'rgba(110,60,45,0.45)');
    c.fillStyle = fg; c.fillRect(-0.45, 2.1, 0.95, 0.9); c.restore();
    blob(c, 0.33, 1.58, 0.06, 'rgba(255,240,228,0.35)');
    // 손가락 포즈
    const lag = clamp(st.lvx * 0.0045, -7, 7), drag = clamp(st.lvy * 0.00022, -0.12, 0.16);
    const poses = FING.map((F, i) => {
      let curl = [0, 1, 2].map(k => lerp([0.22, 0.42, 0.32][k], [0.05, 0.1, 0.06][k], pr) + 0.05 * Math.sin(t * 0.9 + i * 1.7 + k) + st.scratch * 0.2 * (0.5 + 0.5 * Math.sin(t * 9 + i * 0.9)) * (k > 0 ? 1 : 0.3) - drag * (k ? 1 : 0.5));
      let spread = (i - 1.5) * lerp(1, 2.6, pr) + Math.sin(t * 0.7 + i * 2) * 0.8 - lag * (0.6 + 0.25 * i);
      if (pi > 0) {
        const pc = i === 0 ? [0.45, 0.85, 0.55] : [0.75, 1.15, 0.85];
        curl = curl.map((v, k) => lerp(v, pc[k], pi)); spread = lerp(spread, i === 0 ? -14 : -4 + i * 2, pi);
      }
      const lat = [0, 1, 2].map(k => -clamp(st.lvx * 0.00011, -0.07, 0.07) * (k + 1) * 0.5);
      return chain(F.mcp, (F.a + spread) * DEG, F.L, curl, lat);
    });
    // 엄지
    const idxTip = poses[0].J[3];
    const relax = chain([-0.29, 1.2], -40 * DEG, [0.34, 0.3, 0.26], [0, 0.12 + 0.04 * Math.sin(t * 0.8), 0.1], [8 * DEG, 6 * DEG, 4 * DEG]);
    let TJ = relax.J;
    if (pi > 0) {
      const M = [lerp(relax.J[1][0], -0.45, pi), lerp(relax.J[1][1], 0.68, pi)];
      const [IP, tip] = ik(M, [idxTip[0] + 0.01, idxTip[1] + 0.035], 0.27, 0.24, true);
      TJ = [relax.J[0], M, [lerp(relax.J[2][0], IP[0], pi), lerp(relax.J[2][1], IP[1], pi)], [lerp(relax.J[3][0], tip[0], pi), lerp(relax.J[3][1], tip[1], pi)]];
    }
    const TD = [0, 1, 2].map(k => { const dx = TJ[k + 1][0] - TJ[k][0], dy = TJ[k + 1][1] - TJ[k][1], m = Math.hypot(dx, dy) || 1; return [dx / m, dy / m]; });
    drawFinger(c, TJ, TD, [0.27, 0.235, 0.205, 0.178], 0, true);
    // 손등
    smooth(c, PALM);
    g = c.createLinearGradient(0, 0.42, 0, 1.65); g.addColorStop(0, css(mix(SK.base, SK.red, 0.16))); g.addColorStop(0.35, css(SK.base)); g.addColorStop(1, css(mix(SK.base, SK.light, 0.15)));
    c.fillStyle = g; c.fill(); c.save(); c.clip();
    blob(c, -0.06, 0.88, 0.55, 'rgba(255,238,222,0.32)', 1.2);
    c.strokeStyle = 'rgba(160,90,75,0.3)'; c.lineWidth = 0.13; c.stroke();
    c.lineCap = 'round';
    FING.forEach((F, i) => {
      const ex = 0.02 + (i - 1.5) * 0.07, ey = 1.6;
      c.strokeStyle = 'rgba(255,236,220,0.2)'; c.lineWidth = 0.034; c.beginPath(); c.moveTo(F.mcp[0], F.mcp[1] + 0.04); c.quadraticCurveTo((F.mcp[0] + ex) / 2 - 0.02, 1.0, ex, ey); c.stroke();
      c.strokeStyle = 'rgba(170,100,85,0.12)'; c.lineWidth = 0.02; c.beginPath(); c.moveTo(F.mcp[0] + 0.03, F.mcp[1] + 0.06); c.quadraticCurveTo((F.mcp[0] + ex) / 2 + 0.01, 1.0, ex + 0.03, ey); c.stroke();
    });
    c.strokeStyle = 'rgba(105,120,175,0.15)'; c.lineWidth = 0.022;
    c.beginPath(); c.moveTo(-0.18, 0.72); c.bezierCurveTo(-0.1, 0.95, 0.06, 1.0, 0.02, 1.62); c.stroke();
    c.beginPath(); c.moveTo(0.22, 0.78); c.bezierCurveTo(0.15, 1.05, 0.05, 1.1, 0.03, 1.3); c.stroke();
    FING.forEach((F, i) => {
      if (i < 3) { const a = F.mcp, b = FING[i + 1].mcp; blob(c, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 0.06, 0.07, 'rgba(120,60,50,0.3)'); }
      const k = F.mcp, ww = F.w[0];
      blob(c, k[0], k[1] + 0.02, ww * 0.55, 'rgba(220,130,115,0.2)', 0.7);
      c.fillStyle = 'rgba(255,240,230,0.32)'; c.beginPath(); c.ellipse(k[0] - 0.01, k[1] + 0.01, ww * 0.34, ww * 0.2, 0, 0, 6.283); c.fill();
      c.strokeStyle = 'rgba(150,85,72,0.25)'; c.lineWidth = 0.006;
      for (let q = 0; q < 2; q++) { c.beginPath(); c.arc(k[0], k[1] + 0.07 + q * 0.018, ww * 0.3, 1.2 * Math.PI, 1.8 * Math.PI); c.stroke(); }
    });
    c.restore();
    // 손가락 (새끼 → 검지)
    for (let i = 3; i >= 0; i--) { const p = poses[i], F = FING[i]; drawFinger(c, p.J, p.D, F.w, p.acc, false); }
    // 피부 결
    c.save(); c.globalCompositeOperation = 'source-atop'; c.globalAlpha = 0.35;
    const pat = c.createPattern(skinTex, 'repeat'); pat.setTransform(new DOMMatrix().scale(0.006)); c.fillStyle = pat; c.fillRect(-X0, -Y0, CW, CH); c.restore();
    // 집게 지점
    return pi > 0 ? [lerp(0, (idxTip[0] + TJ[3][0]) / 2, pi), lerp(0, (idxTip[1] + TJ[3][1]) / 2, pi)] : [0, 0];
  }
  function sleeve(ctx, u) {
    const pat = ctx.createPattern(knitTex, 'repeat'); pat.setTransform(new DOMMatrix().scale(0.011));
    ctx.beginPath(); ctx.moveTo(-0.5, 2.42); ctx.quadraticCurveTo(-0.62, 4, -0.85, 12); ctx.lineTo(0.95, 12); ctx.quadraticCurveTo(0.7, 4, 0.57, 2.42); ctx.quadraticCurveTo(0.04, 2.34, -0.5, 2.42); ctx.closePath();
    ctx.fillStyle = pat; ctx.fill();
    ctx.save(); ctx.shadowColor = 'transparent'; ctx.clip();
    const g = ctx.createLinearGradient(-0.75, 0, 0.85, 0); g.addColorStop(0, 'rgba(60,40,25,0.5)'); g.addColorStop(0.3, 'rgba(255,250,240,0.12)'); g.addColorStop(0.6, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(60,40,25,0.55)');
    ctx.fillStyle = g; ctx.fillRect(-1, 2.3, 2, 10);
    ctx.fillStyle = 'rgba(80,60,40,0.18)'; for (let x = -0.6; x < 0.7; x += 0.07) ctx.fillRect(x, 2.42, 0.025, 0.42);
    const g2 = ctx.createLinearGradient(0, 2.4, 0, 2.95); g2.addColorStop(0, 'rgba(255,255,255,0.2)'); g2.addColorStop(0.75, 'rgba(0,0,0,0)'); g2.addColorStop(0.8, 'rgba(60,40,25,0.25)'); g2.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g2; ctx.fillRect(-1, 2.38, 2, 0.6);
    ctx.restore();
    ctx.strokeStyle = 'rgba(236,226,210,0.6)'; ctx.lineWidth = 0.008;
    for (let i = 0; i < 18; i++) { const x = -0.48 + i * 0.058, y = 2.42 - Math.sin(i * 1.7) * 0.01; ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 0.015, y - 0.03, x + 0.005 * Math.sin(i), y - 0.045); ctx.stroke(); }
  }
  // 메인 캔버스에 손 합성
  function draw(ctx, sx, sy, u, ang, st, dpr, shadowOn, alpha = 1) {
    const U2 = u * dpr; ensure(U2);
    cx.setTransform(1, 0, 0, 1, 0, 0); cx.clearRect(0, 0, cv.width, cv.height);
    cx.setTransform(U2, 0, 0, U2, X0 * U2, Y0 * U2);
    const po = render(st), pr = st.press, sc = 1.05 - 0.05 * pr;
    ctx.save(); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.globalAlpha = alpha;
    ctx.translate(sx, sy); ctx.rotate(ang); ctx.scale(st.mirror ? -sc : sc, sc);
    if (shadowOn) { ctx.shadowColor = `rgba(50,25,10,${0.28 + 0.1 * pr})`; ctx.shadowBlur = (5 + 18 * (1 - pr)) * dpr; ctx.shadowOffsetX = (5 + 14 * (1 - pr)) * dpr; ctx.shadowOffsetY = (7 + 18 * (1 - pr)) * dpr; }
    ctx.drawImage(cv, (-X0 - po[0]) * u, (-Y0 - po[1]) * u, CW * u, CH * u);
    ctx.translate(-po[0] * u, -po[1] * u); ctx.scale(u, u); sleeve(ctx, u);
    ctx.restore();
  }
  return { draw };
})();
