'use strict';
/* 절차적 텍스처 + 배경 장면 (고양이 침대, 캣타워, 의자, 식탁, 바닥, 침대, 소파, 창가, 잔디밭) */
const Tex = (() => {
  const cache = {};
  function img(key, w, h, fn) {
    if (cache[key]) return cache[key];
    const c = U.canvas(w, h), x = c.getContext('2d'), im = x.createImageData(w, h), d = im.data;
    fn(d, w, h); x.putImageData(im, 0, 0); return (cache[key] = c);
  }
  function wood(key, light, dark, rings = 9, seed = 1) {
    return img('w_' + key, 512, 256, (d, w, h) => {
      const warp = U.tileFbm(w, h, 2, 6, 4, seed), fib = U.tileFbm(w, h, 4, 96, 2, seed + 1);
      for (let i = 0; i < w * h; i++) {
        const y = (i / w) | 0, r = y / h * rings + warp[i] * 2.6, v = 0.5 + 0.5 * Math.sin(r * 6.2832);
        const t = U.clamp(0.5 * Math.pow(v, 3) + 0.5 * fib[i] + 0.15 * warp[i] - 0.15, 0, 1);
        d[i * 4] = light[0] + (dark[0] - light[0]) * t; d[i * 4 + 1] = light[1] + (dark[1] - light[1]) * t;
        d[i * 4 + 2] = light[2] + (dark[2] - light[2]) * t; d[i * 4 + 3] = 255;
      }
    });
  }
  function planks(key, light, dark, vertical, ph = 128, seed = 3) {
    if (cache['p_' + key]) return cache['p_' + key];
    const wt = wood(key, light, dark, 9, seed), S = 1024, c = U.canvas(S, S), x = c.getContext('2d'), r = U.rng(seed);
    if (vertical) { x.translate(S, 0); x.rotate(Math.PI / 2); }
    const plank = (px, y, len) => {
      { const sw = Math.min(500, len * 0.6), sh = Math.min(250, ph * 0.9); x.drawImage(wt, r() * (512 - sw), r() * (256 - sh), sw, sh, px, y, len, ph); }
      x.fillStyle = r() < 0.5 ? `rgba(70,35,10,${r() * 0.16})` : `rgba(255,235,205,${r() * 0.12})`; x.fillRect(px, y, len, ph);
      x.fillStyle = 'rgba(35,18,6,0.55)'; x.fillRect(px, y, 2, ph); x.fillRect(px, y + ph - 2, len, 2);
      x.fillStyle = 'rgba(255,240,220,0.16)'; x.fillRect(px + 2, y, len - 2, 1.5);
    };
    for (let y = 0; y < S; y += ph) {
      const n = 2 + ((r() * 2) | 0), br = Array.from({ length: n }, () => r() * S).sort((a, b) => a - b);
      for (let i = 0; i < n; i++) { const s = br[i], e = i < n - 1 ? br[i + 1] : br[0] + S; plank(s, y, e - s); if (e > S) plank(s - S, y, e - s); }
    }
    return (cache['p_' + key] = c);
  }
  function fabric(key, col, weave = 0.07, nz = 0.1, seed = 5, size = 128) {
    return img('f_' + key, size, size, (d, w, h) => {
      const n = U.tileFbm(w, h, 16, 16, 2, seed);
      for (let i = 0; i < w * h; i++) {
        const x = i % w, y = (i / w) | 0, wv = Math.sin(x * Math.PI / 2) * Math.sin(y * Math.PI / 2);
        const b = 1 + weave * wv + nz * (n[i] - 0.5) * 2 + (Math.random() - 0.5) * 0.05;
        d[i * 4] = col[0] * b; d[i * 4 + 1] = col[1] * b; d[i * 4 + 2] = col[2] * b; d[i * 4 + 3] = 255;
      }
    });
  }
  function carpet(key, col, seed = 9) {
    return img('c_' + key, 128, 128, (d, w, h) => {
      const n = U.tileFbm(w, h, 32, 32, 2, seed), m = U.tileFbm(w, h, 4, 4, 2, seed + 4);
      for (let i = 0; i < w * h; i++) {
        const b = 0.78 + 0.38 * n[i] + 0.12 * (m[i] - 0.5) + (Math.random() - 0.5) * 0.12;
        d[i * 4] = col[0] * b; d[i * 4 + 1] = col[1] * b; d[i * 4 + 2] = col[2] * b; d[i * 4 + 3] = 255;
      }
    });
  }
  function knit(key, col, w = 16, h = 18) {
    if (cache['k_' + key]) return cache['k_' + key];
    const c = U.canvas(w, h * 2), x = c.getContext('2d');
    x.fillStyle = U.css(U.mul(col, 0.55)); x.fillRect(0, 0, w, h * 2);
    for (let row = 0; row < 3; row++) for (const s of [-1, 1]) {
      const cx = w / 2 + s * w * 0.22 + (row % 2 ? 0 : 0), cy = row * h - h * 0.0;
      const g = x.createLinearGradient(cx - w * 0.25, cy, cx + w * 0.25, cy);
      g.addColorStop(0, U.css(U.mul(col, 0.8))); g.addColorStop(0.5, U.css(U.mix(col, [255, 255, 255], 0.12))); g.addColorStop(1, U.css(U.mul(col, 0.72)));
      x.fillStyle = g; x.beginPath(); x.ellipse(cx, cy, w * 0.24, h * 0.62, s * 0.5, 0, 6.283); x.fill();
    }
    return (cache['k_' + key] = c);
  }
  // 원근 평면 (행 단위 패턴 변환)
  function plane(ctx, im, x0, x1, yTop, yBot, sTop, vx, scale, offV = 0) {
    const pat = ctx.createPattern(im, 'repeat'); let v = offV; const step = 2;
    for (let y = yTop; y < yBot; y += step) {
      const t = (y - yTop) / (yBot - yTop), s = (sTop + (1 - sTop) * t) * scale;
      pat.setTransform(new DOMMatrix([s, 0, 0, s, vx, y - s * v]));
      ctx.fillStyle = pat; ctx.fillRect(x0, y, x1 - x0, step + 0.6); v += step / s;
    }
  }
  function patFill(ctx, im, scale, ox = 0, oy = 0, rot = 0) {
    const p = ctx.createPattern(im, 'repeat'); p.setTransform(new DOMMatrix().translate(ox, oy).rotate(rot).scale(scale)); return p;
  }
  // 사진 같은 바깥 바닥: 보도블록, 시멘트
  function paving() {
    return img('paving', 512, 512, (d, w, h) => {
      const n = U.tileFbm(w, h, 32, 32, 3, 21), m = U.tileFbm(w, h, 8, 8, 2, 22), BW = 128, BH = 64;
      for (let i = 0; i < w * h; i++) {
        const x = i % w, y = (i / w) | 0, row = (y / BH) | 0, ox = (x + (row % 2) * 64) % w, col = (ox / BW) | 0;
        const u = ox - col * BW, v = y - row * BH, e = Math.min(u, v, BW - 1 - u, BH - 1 - v);
        const hb = Math.sin((row * 7 + col * 13) * 12.9898) * 43758.5453, bh = hb - Math.floor(hb);
        let r, g, b;
        if (e < 3) { const moss = m[i] > 0.55 ? 1 : 0; r = 52 + 20 * moss; g = 50 + 38 * moss; b = 44 + 6 * moss; }
        else {
          const k = (0.82 + 0.26 * bh) * (0.86 + 0.32 * n[i]) * (e < 7 ? 1 + (u < v ? 0.08 : -0.1) * (7 - e) / 4 : 1) + (Math.random() - 0.5) * 0.08;
          r = 132 * k; g = 130 * k; b = 124 * k;
        }
        d[i * 4] = r; d[i * 4 + 1] = g; d[i * 4 + 2] = b; d[i * 4 + 3] = 255;
      }
    });
  }
  function concrete() {
    return img('concrete', 512, 512, (d, w, h) => {
      const a = U.tileFbm(w, h, 4, 4, 4, 31), n = U.tileFbm(w, h, 48, 48, 2, 32), sw = U.tileFbm(w, h, 12, 12, 3, 33);
      for (let i = 0; i < w * h; i++) {
        const stain = 0.45 * U.sstep(0.5, 0.85, a[i]), sp = Math.random() < 0.012 ? (Math.random() < 0.5 ? 0.7 : 1.25) : 1;
        const k = (1 - 0.42 * stain) * (0.88 + 0.24 * n[i]) * (0.94 + 0.12 * Math.sin(sw[i] * 40)) * sp + (Math.random() - 0.5) * 0.1;
        d[i * 4] = 124 * k; d[i * 4 + 1] = 114 * k; d[i * 4 + 2] = 100 * k; d[i * 4 + 3] = 255;
      }
    });
  }
  return { wood, planks, fabric, carpet, knit, plane, patFill, paving, concrete, cache };
})();

const Scenes = (() => {
  const { lerp, css, mix, mul, rng } = U;
  // ── 공용 그리기 도우미 ──
  function radial(c, x, y, r, stops, sx = 1, sy = 1, op) {
    c.save(); if (op) c.globalCompositeOperation = op; c.translate(x, y); c.scale(sx, sy);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, r); stops.forEach(s => g.addColorStop(s[0], s[1]));
    c.fillStyle = g; c.fillRect(-r, -r, 2 * r, 2 * r); c.restore();
  }
  function rrect(c, x, y, w, h, r) { c.beginPath(); c.roundRect ? c.roundRect(x, y, w, h, r) : c.rect(x, y, w, h); }
  function lin(c, x0, y0, x1, y1, stops) { const g = c.createLinearGradient(x0, y0, x1, y1); stops.forEach(s => g.addColorStop(s[0], s[1])); return g; }
  function vignette(c, W, H, a = 0.42) {
    const g = c.createRadialGradient(W / 2, H * 0.55, Math.min(W, H) * 0.3, W / 2, H * 0.55, Math.hypot(W, H) * 0.62);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(24,12,4,${a})`); c.fillStyle = g; c.fillRect(0, 0, W, H);
  }
  function folds(c, x0, y0, x1, y1, n, len, seed, a = 0.1) {
    const r = rng(seed);
    for (let i = 0; i < n; i++) {
      const x = lerp(x0, x1, r()), y = lerp(y0, y1, r()), ang = (r() - 0.5) * 1.4 + (r() < 0.5 ? 0 : 1.57), l = len * (0.5 + r()), w = len * (0.06 + r() * 0.05);
      c.save(); c.translate(x, y); c.rotate(ang);
      for (const [dy, col] of [[-w * 0.55, `rgba(255,255,255,${a * 1.3})`], [w * 0.55, `rgba(60,40,30,${a})`]]) {
        c.save(); c.translate(0, dy); c.scale(l / w, 1);
        const g = c.createRadialGradient(0, 0, 0, 0, 0, w); g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = g; c.fillRect(-w, -w, 2 * w, 2 * w); c.restore();
      }
      c.restore();
    }
  }
  function sunPatch(c, x, y, w, h, sk, a = 0.3) {
    c.save(); c.globalCompositeOperation = 'screen';
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
      const px = x + i * w * 0.52 + j * sk * 0.52, py = y + j * h * 0.52;
      c.beginPath(); c.moveTo(px, py); c.lineTo(px + w * 0.47, py); c.lineTo(px + w * 0.47 + sk * 0.47, py + h * 0.47); c.lineTo(px + sk * 0.47, py + h * 0.47); c.closePath();
      c.fillStyle = lin(c, px, py, px + sk, py + h, [[0, `rgba(255,214,150,${a})`], [1, `rgba(255,200,130,${a * 0.6})`]]); c.fill();
    }
    c.restore();
  }
  function beams(c, x, y, ang, len, w, n, a = 0.07) {
    c.save(); c.globalCompositeOperation = 'screen'; c.translate(x, y); c.rotate(ang); const r = rng(77);
    for (let i = 0; i < n; i++) {
      const off = (i - n / 2) * w * 0.7 + r() * w * 0.3, bw = w * (0.3 + r() * 0.5);
      c.fillStyle = lin(c, 0, 0, len, 0, [[0, `rgba(255,236,200,${a})`], [1, 'rgba(255,236,200,0)']]);
      c.beginPath(); c.moveTo(0, off); c.lineTo(len, off - bw); c.lineTo(len, off + bw * 1.4); c.lineTo(0, off + bw * 0.25); c.fill();
    }
    c.restore();
  }
  function outside(c, x, y, w, h, seed = 4) {
    c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); const r = rng(seed);
    c.fillStyle = lin(c, 0, y, 0, y + h, [[0, '#8ec5ef'], [0.6, '#cfe6f3'], [1, '#f4ead6']]); c.fillRect(x, y, w, h);
    for (let i = 0; i < 9; i++) radial(c, x + r() * w, y + r() * h * 0.45, w * (0.06 + r() * 0.08), [[0, 'rgba(255,255,255,0.85)'], [1, 'rgba(255,255,255,0)']], 1.8, 0.7);
    for (let i = 0; i < 70; i++) {
      const tx = x + r() * w, ty = y + h * (0.55 + r() * 0.5), tr = w * (0.03 + r() * 0.07);
      radial(c, tx, ty, tr, [[0, `rgba(${70 + r() * 60},${130 + r() * 50},${60 + r() * 30},0.75)`], [1, 'rgba(90,140,80,0)']]);
    }
    radial(c, x + w * 0.2, y + h * 0.15, w * 0.5, [[0, 'rgba(255,250,225,0.9)'], [1, 'rgba(255,250,225,0)']]);
    c.restore();
  }
  function plant(c, x, y, s, seed = 2) {
    const r = rng(seed);
    radial(c, x + s * 0.15, y + s * 0.2, s * 0.75, [[0, 'rgba(30,15,5,0.45)'], [1, 'rgba(30,15,5,0)']], 1, 0.7);
    c.fillStyle = lin(c, x - s * 0.5, 0, x + s * 0.5, 0, [[0, '#8f4a2b'], [0.4, '#c8724a'], [1, '#7a3c22']]);
    c.beginPath(); c.ellipse(x, y, s * 0.5, s * 0.36, 0, 0, 6.283); c.fill();
    c.fillStyle = '#3d2618'; c.beginPath(); c.ellipse(x, y, s * 0.42, s * 0.29, 0, 0, 6.283); c.fill();
    for (let i = 0; i < 11; i++) {
      const a = r() * 6.283, l = s * (0.7 + r() * 0.6), w = l * 0.38, lx = x + Math.cos(a) * l * 0.55, ly = y + Math.sin(a) * l * 0.45;
      c.save(); c.translate(lx, ly); c.rotate(a);
      c.fillStyle = lin(c, 0, -w, 0, w, [[0, '#2f6b33'], [0.5, '#4f9a4a'], [1, '#24542a']]);
      c.beginPath(); c.moveTo(-l * 0.5, 0); c.quadraticCurveTo(0, -w, l * 0.5, 0); c.quadraticCurveTo(0, w, -l * 0.5, 0); c.fill();
      c.strokeStyle = 'rgba(200,240,180,0.35)'; c.lineWidth = s * 0.015; c.beginPath(); c.moveTo(-l * 0.5, 0); c.lineTo(l * 0.45, 0); c.stroke();
      c.restore();
    }
  }
  function wall(c, W, y0, y1, col, seed = 6) {
    c.fillStyle = lin(c, 0, y0, 0, y1, [[0, css(mul(col, 0.86))], [1, css(col)]]); c.fillRect(0, y0, W, y1 - y0);
    c.save(); c.globalAlpha = 0.22; c.fillStyle = Tex.patFill(c, Tex.fabric('wall' + seed, col, 0.02, 0.18, seed), 2); c.fillRect(0, y0, W, y1 - y0); c.restore();
  }
  function plushStrokes(c, n, pick, seed) {
    const r = rng(seed), buckets = {};
    for (let i = 0; i < n; i++) {
      const s = pick(r); if (!s) continue; const k = s.col; (buckets[k] || (buckets[k] = [])).push(s);
    }
    c.lineCap = 'round';
    for (const k in buckets) {
      c.strokeStyle = k; c.lineWidth = buckets[k][0].w; c.beginPath();
      for (const s of buckets[k]) { c.moveTo(s.x, s.y); c.quadraticCurveTo(s.x + s.dx * 0.5 + s.dy * 0.2, s.y + s.dy * 0.5 - s.dx * 0.2, s.x + s.dx, s.y + s.dy); }
      c.stroke();
    }
  }
  const q = (v, s = 10) => Math.round(v / s) * s;
  const qc = (cc, a) => `rgba(${q(cc[0])},${q(cc[1])},${q(cc[2])},${a})`;

  // ── 장면들 ──
  const list = [
    { id: 'catbed', name: '고양이 침대', draw(c, W, H, cx, cy, S) {
      Tex.plane(c, Tex.planks('oak', [214, 168, 118], [150, 98, 58], true), 0, W, 0, H, 0.6, W / 2, S / 560);
      sunPatch(c, cx - 1.9 * S, cy - 1.1 * S, S * 1.1, S * 0.8, S * 0.5);
      const bx = cx + 0.03 * S, by = cy + 0.05 * S, R1x = 1.36 * S, R1y = 0.78 * S, R0x = 1.06 * S, R0y = 0.57 * S;
      radial(c, bx + 0.08 * S, by + 0.14 * S, R1x * 1.08, [[0, 'rgba(30,15,5,0.55)'], [0.75, 'rgba(30,15,5,0.3)'], [1, 'rgba(30,15,5,0)']], 1, 0.6);
      c.beginPath(); c.ellipse(bx, by, R1x, R1y, 0, 0, 6.283); c.ellipse(bx, by, R0x, R0y, 0, 0, 6.283, true);
      c.fillStyle = lin(c, 0, by - R1y, 0, by + R1y, [[0, '#efe4d4'], [1, '#bfa98f']]); c.fill();
      c.save(); c.beginPath(); c.ellipse(bx, by, R0x, R0y, 0, 0, 6.283); c.clip();
      c.fillStyle = Tex.patFill(c, Tex.fabric('cush', [226, 196, 188], 0.08, 0.12), 1.4); c.fillRect(bx - R0x, by - R0y, R0x * 2, R0y * 2);
      radial(c, bx, by + R0y * 0.1, R0x * 1.12, [[0, 'rgba(90,50,40,0.18)'], [0.62, 'rgba(90,50,40,0.05)'], [0.8, 'rgba(60,30,20,0.25)'], [0.89, 'rgba(40,20,10,0.55)'], [1, 'rgba(40,20,10,0.6)']], 1, R0y / R0x);
      c.restore();
      plushStrokes(c, Math.min(26000, (S * S * 1.4) / 20), r => {
        const th = r() * 6.283, k = r(), rx = lerp(R0x * 0.98, R1x, k), ry = lerp(R0y * 0.98, R1y, k);
        const x = bx + Math.cos(th) * rx, y = by + Math.sin(th) * ry, crest = 1 - Math.abs(k - 0.45) * 1.6;
        const br = (0.7 + 0.25 * crest - 0.18 * Math.sin(th) * (k < 0.45 ? -1 : 1) * 0.6) * (0.9 + r() * 0.2);
        const a = th + (r() - 0.5) * 1.2, l = S * 0.032 * (0.7 + r() * 0.6);
        return { x, y, dx: Math.cos(a) * l, dy: Math.sin(a) * l * 0.7, w: Math.max(1, S * 0.004), col: qc(mul([246, 238, 226], Math.min(1.05, br)), 0.9) };
      }, 11);
      vignette(c, W, H, 0.4);
    } },
    { id: 'tower', name: '캣타워', draw(c, W, H, cx, cy, S) {
      wall(c, W, 0, H, [222, 210, 194]);
      const wx0 = cx - 2.2 * S, wx1 = cx - 0.2 * S, wy1 = cy - 0.62 * S;
      outside(c, wx0, 0, wx1 - wx0, wy1, 8);
      c.strokeStyle = '#f4efe6'; c.lineWidth = S * 0.06; c.strokeRect(wx0, -S * 0.1, wx1 - wx0, wy1 + S * 0.1);
      c.lineWidth = S * 0.035; c.beginPath(); c.moveTo((wx0 + wx1) / 2, 0); c.lineTo((wx0 + wx1) / 2, wy1); c.stroke();
      beams(c, wx0 + (wx1 - wx0) * 0.3, wy1 * 0.4, 0.75, S * 3.4, S * 0.5, 7);
      // 스크래쳐 기둥
      const px = cx + 1.3 * S, pw = 0.32 * S;
      c.fillStyle = lin(c, px, 0, px + pw, 0, [[0, '#7a5a34'], [0.35, '#d4b07a'], [0.6, '#c39b62'], [1, '#5e4224']]); c.fillRect(px, 0, pw, H);
      c.strokeStyle = 'rgba(70,45,20,0.45)'; c.lineWidth = S * 0.008;
      for (let y = 0; y < H; y += S * 0.03) { c.beginPath(); c.moveTo(px, y); c.lineTo(px + pw, y + S * 0.025); c.stroke(); }
      c.strokeStyle = 'rgba(255,240,200,0.18)'; for (let y = S * 0.012; y < H; y += S * 0.03) { c.beginPath(); c.moveTo(px + pw * 0.2, y); c.lineTo(px + pw * 0.6, y + S * 0.012); c.stroke(); }
      // 플랫폼
      const ty = cy - 0.62 * S, by2 = cy + 0.66 * S;
      const path = () => { c.beginPath(); c.moveTo(cx - 1.2 * S, ty); c.lineTo(cx + 1.12 * S, ty); c.quadraticCurveTo(cx + 1.3 * S, ty, cx + 1.32 * S, ty + 0.15 * S); c.lineTo(cx + 1.4 * S, by2 - 0.1 * S); c.quadraticCurveTo(cx + 1.4 * S, by2, cx + 1.25 * S, by2); c.lineTo(cx - 1.35 * S, by2); c.quadraticCurveTo(cx - 1.5 * S, by2, cx - 1.48 * S, by2 - 0.1 * S); c.lineTo(cx - 1.38 * S, ty + 0.15 * S); c.quadraticCurveTo(cx - 1.36 * S, ty, cx - 1.2 * S, ty); c.closePath(); };
      c.save(); c.translate(0, 0.14 * S); path(); c.fillStyle = Tex.patFill(c, Tex.carpet('twr2', [150, 136, 120]), S / 420); c.fill();
      c.fillStyle = 'rgba(30,20,10,0.4)'; c.fill(); c.restore();
      radial(c, cx, by2 + 0.5 * S, S * 1.6, [[0, 'rgba(20,10,5,0.5)'], [1, 'rgba(20,10,5,0)']], 1, 0.25);
      path(); c.fillStyle = Tex.patFill(c, Tex.carpet('twr', [204, 190, 172]), S / 420); c.fill();
      c.save(); path(); c.clip();
      c.fillStyle = lin(c, 0, ty, 0, by2, [[0, 'rgba(255,250,240,0.18)'], [1, 'rgba(60,40,20,0.12)']]); c.fillRect(0, ty, W, by2 - ty);
      c.restore();
      // 매달린 털공
      const tx = cx + 1.0 * S, tyb = cy - 0.75 * S;
      c.strokeStyle = 'rgba(240,230,220,0.9)'; c.lineWidth = S * 0.005; c.beginPath(); c.moveTo(tx - 0.05 * S, 0); c.quadraticCurveTo(tx + 0.02 * S, tyb * 0.5, tx, tyb); c.stroke();
      radial(c, tx + 0.05 * S, tyb + 0.17 * S, 0.1 * S, [[0, 'rgba(30,15,5,0.35)'], [1, 'rgba(30,15,5,0)']], 1.3, 0.6);
      plushStrokes(c, 1400, r => { const a = r() * 6.283, d = r() * 0.06 * S; const x = tx + Math.cos(a) * d, y = tyb + Math.sin(a) * d, b = 0.75 + 0.35 * (-Math.sin(a) * 0.5 + 0.5) * (1 - d / (0.06 * S)); return { x, y, dx: Math.cos(a) * 0.03 * S, dy: Math.sin(a) * 0.03 * S, w: Math.max(1, S * 0.004), col: qc(mul([226, 80, 92], b), 0.95) }; }, 5);
      vignette(c, W, H, 0.38);
    } },
    { id: 'chair', name: '의자', draw(c, W, H, cx, cy, S) {
      wall(c, W, 0, H, [208, 218, 206], 8);
      c.fillStyle = 'rgba(255,255,255,0.25)'; c.fillRect(0, cy + 0.2 * S, W, S * 0.02);
      Tex.plane(c, Tex.planks('fl2', [196, 150, 104], [130, 86, 50], true, 128, 4), 0, W, cy + 0.82 * S, H, 0.75, W / 2, S / 560);
      const wd = Tex.wood('chair', [176, 114, 64], [112, 64, 30], 7, 12);
      const woodFill = (sc = 1) => Tex.patFill(c, wd, S / 900 * sc, 0, 0, 0);
      // 등받이
      const post = (x0, y0, y1, w) => { c.fillStyle = woodFill(); c.fillRect(x0, y0, w, y1 - y0); c.fillStyle = lin(c, x0, 0, x0 + w, 0, [[0, 'rgba(40,20,5,0.55)'], [0.35, 'rgba(255,230,190,0.25)'], [0.55, 'rgba(0,0,0,0)'], [1, 'rgba(40,20,5,0.6)']]); c.fillRect(x0, y0, w, y1 - y0); };
      const top = cy - 1.25 * S, seatB = cy - 0.46 * S;
      for (let i = 0; i < 7; i++) post(cx - 1.0 * S + i * 0.33 * S, top + 0.15 * S, seatB + 0.05 * S, 0.07 * S);
      post(cx - 1.3 * S, top - 0.4 * S, seatB + 0.1 * S, 0.13 * S); post(cx + 1.17 * S, top - 0.4 * S, seatB + 0.1 * S, 0.13 * S);
      c.save(); rrect(c, cx - 1.36 * S, top - 0.05 * S, 2.72 * S, 0.24 * S, 0.08 * S); c.fillStyle = woodFill(); c.fill();
      c.fillStyle = lin(c, 0, top - 0.05 * S, 0, top + 0.19 * S, [[0, 'rgba(255,230,190,0.3)'], [0.4, 'rgba(0,0,0,0)'], [1, 'rgba(40,20,5,0.5)']]); c.fill(); c.restore();
      // 좌판
      const sb = seatB, sf = cy + 0.74 * S;
      const seat = (ins = 0) => { c.beginPath(); c.moveTo(cx - 1.32 * S + ins, sb + ins); c.lineTo(cx + 1.32 * S - ins, sb + ins); c.lineTo(cx + 1.48 * S - ins, sf - ins); c.lineTo(cx - 1.48 * S + ins, sf - ins); c.closePath(); };
      for (const lx of [cx - 1.38 * S, cx + 1.26 * S]) post(lx, sf, H + 10, 0.12 * S);
      c.fillStyle = woodFill(); c.fillRect(cx - 1.5 * S, sf - 2, 3 * S, 0.12 * S); c.fillStyle = 'rgba(40,20,5,0.45)'; c.fillRect(cx - 1.5 * S, sf - 2, 3 * S, 0.12 * S);
      seat(); c.fillStyle = woodFill(); c.fill();
      // 쿠션
      const cu = () => rrect(c, cx - 1.3 * S, sb + 0.03 * S, 2.6 * S, sf - sb - 0.1 * S, 0.16 * S);
      c.save(); c.translate(0.03 * S, 0.06 * S); cu(); c.fillStyle = 'rgba(30,15,5,0.4)'; c.fill(); c.restore();
      cu(); c.fillStyle = '#efe2cf'; c.fill(); c.save(); cu(); c.clip();
      c.fillStyle = Tex.patFill(c, Tex.fabric('chk', [236, 226, 210], 0.06, 0.1), 1.3); c.fillRect(0, sb, W, sf - sb);
      c.globalAlpha = 0.28; c.fillStyle = '#b8504a'; const st = 0.24 * S;
      for (let x = cx - 1.3 * S; x < cx + 1.3 * S; x += st) c.fillRect(x, sb, st * 0.42, sf - sb);
      for (let y = sb; y < sf; y += st) c.fillRect(cx - 1.3 * S, y, 2.6 * S, st * 0.42);
      c.globalAlpha = 1;
      radial(c, cx, (sb + sf) / 2, 1.4 * S, [[0, 'rgba(255,255,255,0.12)'], [0.75, 'rgba(0,0,0,0)'], [1, 'rgba(50,25,10,0.45)']], 1, 0.45);
      c.restore();
      c.strokeStyle = 'rgba(255,250,240,0.5)'; c.lineWidth = S * 0.012; cu(); c.stroke();
      vignette(c, W, H, 0.42);
    } },
    { id: 'table', name: '식탁', draw(c, W, H, cx, cy, S) {
      const ty = cy - 0.98 * S;
      wall(c, W, 0, ty, [232, 214, 190], 3);
      radial(c, cx - 0.3 * S, -0.2 * S, 1.6 * S, [[0, 'rgba(255,214,150,0.75)'], [1, 'rgba(255,214,150,0)']], 1.4, 0.8);
      Tex.plane(c, Tex.planks('walnut', [158, 104, 66], [84, 50, 28], false, 160, 7), 0, W, ty, H, 0.72, W / 2, S / 500);
      c.fillStyle = lin(c, 0, ty, 0, ty + 0.06 * S, [[0, 'rgba(255,230,190,0.4)'], [1, 'rgba(0,0,0,0)']]); c.fillRect(0, ty, W, 0.06 * S);
      radial(c, cx - 0.2 * S, ty + 0.4 * S, 2 * S, [[0, 'rgba(255,200,130,0.25)'], [1, 'rgba(255,200,130,0)']], 1.3, 0.6, 'screen');
      // 테이블 러너
      const ry0 = cy - 0.5 * S, ry1 = cy + 0.62 * S;
      c.fillStyle = 'rgba(30,15,5,0.3)'; c.fillRect(0, ry0 + 0.03 * S, W, ry1 - ry0 + 0.02 * S);
      c.fillStyle = Tex.patFill(c, Tex.fabric('linen', [230, 222, 204], 0.09, 0.14, 8), 1.6); c.fillRect(0, ry0, W, ry1 - ry0);
      c.fillStyle = 'rgba(120,140,110,0.5)'; for (const y of [ry0 + 0.06 * S, ry1 - 0.09 * S]) c.fillRect(0, y, W, 0.025 * S);
      folds(c, 0, ry0, W, ry1, 10, S * 0.6, 3, 0.07);
      // 머그컵
      const mx = cx - 1.45 * S, my = cy - 0.76 * S, mr = 0.15 * S;
      radial(c, mx + 0.06 * S, my + 0.08 * S, mr * 1.5, [[0, 'rgba(20,10,5,0.5)'], [1, 'rgba(20,10,5,0)']], 1, 0.6);
      c.lineWidth = mr * 0.22; c.strokeStyle = '#eae6e0'; c.beginPath(); c.ellipse(mx + mr * 1.05, my + mr * 0.15, mr * 0.38, mr * 0.3, 0, 0, 6.283); c.stroke();
      c.fillStyle = lin(c, mx - mr, 0, mx + mr, 0, [[0, '#d8d4ce'], [0.3, '#fbfaf8'], [1, '#bdb8b1']]); c.beginPath(); c.ellipse(mx, my, mr, mr * 0.85, 0, 0, 6.283); c.fill();
      c.fillStyle = '#4a2b17'; c.beginPath(); c.ellipse(mx, my, mr * 0.82, mr * 0.68, 0, 0, 6.283); c.fill();
      radial(c, mx - mr * 0.2, my - mr * 0.15, mr * 0.6, [[0, 'rgba(210,160,110,0.55)'], [1, 'rgba(160,100,60,0)']]);
      // 접시 + 쿠키
      const px = cx + 1.45 * S, py = cy - 0.72 * S, pr = 0.26 * S;
      radial(c, px + 0.05 * S, py + 0.07 * S, pr * 1.2, [[0, 'rgba(20,10,5,0.45)'], [1, 'rgba(20,10,5,0)']], 1, 0.6);
      c.fillStyle = lin(c, 0, py - pr, 0, py + pr, [[0, '#ffffff'], [1, '#d9d6d1']]); c.beginPath(); c.ellipse(px, py, pr, pr * 0.7, 0, 0, 6.283); c.fill();
      c.strokeStyle = 'rgba(150,150,150,0.35)'; c.lineWidth = 2; c.beginPath(); c.ellipse(px, py, pr * 0.72, pr * 0.5, 0, 0, 6.283); c.stroke();
      const r = rng(4);
      for (let i = 0; i < 3; i++) {
        const kx = px + (i - 1) * pr * 0.42, ky = py + (i % 2 ? -1 : 1) * pr * 0.12, kr = pr * 0.3;
        c.fillStyle = lin(c, kx - kr, ky - kr, kx + kr, ky + kr, [[0, '#e0a965'], [1, '#a8672e']]); c.beginPath(); c.ellipse(kx, ky, kr, kr * 0.8, 0, 0, 6.283); c.fill();
        c.fillStyle = '#4a2814'; for (let k = 0; k < 6; k++) { c.beginPath(); c.arc(kx + (r() - 0.5) * kr * 1.3, ky + (r() - 0.5) * kr, kr * 0.09, 0, 6.283); c.fill(); }
      }
      vignette(c, W, H, 0.45);
    } },
    { id: 'floor', name: '바닥', draw(c, W, H, cx, cy, S) {
      Tex.plane(c, Tex.planks('maple', [226, 190, 146], [176, 130, 86], true, 128, 9), 0, W, 0, H, 0.55, W / 2, S / 520);
      sunPatch(c, cx - 2.1 * S, cy - 0.7 * S, S * 1.6, S * 1.0, S * 0.7, 0.34);
      const rx = cx + 0.03 * S, ry = cy + 0.06 * S, Rx = 1.3 * S, Ry = 0.7 * S;
      radial(c, rx + 0.03 * S, ry + 0.05 * S, Rx * 1.05, [[0, 'rgba(30,15,5,0.4)'], [0.85, 'rgba(30,15,5,0.25)'], [1, 'rgba(30,15,5,0)']], 1, Ry / Rx);
      const cols = [[236, 226, 208], [204, 160, 150], [176, 188, 160], [236, 226, 208], [214, 186, 140]];
      const ringW = 0.07 * S, n = Math.ceil(Rx / ringW);
      for (let k = 0; k < n; k++) {
        const kx = Rx - k * ringW, ky = kx * Ry / Rx; if (kx <= 0) break;
        c.fillStyle = Tex.patFill(c, Tex.knit('rug' + (k % cols.length), cols[k % cols.length]), S / 900); c.beginPath(); c.ellipse(rx, ry, kx, ky, 0, 0, 6.283); c.fill();
        c.strokeStyle = 'rgba(60,40,30,0.25)'; c.lineWidth = 1.5; c.stroke();
      }
      radial(c, rx, ry, Rx, [[0, 'rgba(255,255,255,0.08)'], [0.85, 'rgba(0,0,0,0)'], [1, 'rgba(40,20,10,0.25)']], 1, Ry / Rx);
      plant(c, cx - 1.9 * S, cy - 0.95 * S, 0.45 * S);
      vignette(c, W, H, 0.42);
    } },
    { id: 'bed', name: '침대', draw(c, W, H, cx, cy, S) {
      const hb = cy - 1.2 * S;
      c.fillStyle = Tex.patFill(c, Tex.fabric('hb', [150, 140, 132], 0.05, 0.14, 3), 1.5); c.fillRect(0, 0, W, hb + 0.1 * S);
      c.fillStyle = 'rgba(30,20,15,0.25)'; c.fillRect(0, 0, W, hb + 0.1 * S);
      for (let y = 0.2 * S; y < hb; y += 0.32 * S) for (let x = (Math.round(y / (0.32 * S)) % 2) * 0.25 * S; x < W; x += 0.5 * S) {
        radial(c, x, y, 0.09 * S, [[0, 'rgba(20,10,5,0.45)'], [1, 'rgba(20,10,5,0)']]); c.fillStyle = '#6d635c'; c.beginPath(); c.arc(x, y, 0.018 * S, 0, 6.283); c.fill();
      }
      radial(c, W, 0, S * 1.8, [[0, 'rgba(255,200,120,0.55)'], [1, 'rgba(255,200,120,0)']], 1, 1, 'screen');
      c.fillStyle = lin(c, 0, hb, 0, H, [[0, '#e9e4dc'], [1, '#f7f3ec']]); c.fillRect(0, hb, W, H - hb);
      c.save(); c.globalAlpha = 0.5; c.fillStyle = Tex.patFill(c, Tex.fabric('duvet', [250, 246, 240], 0.04, 0.08, 6), 1.5); c.fillRect(0, hb, W, H - hb); c.restore();
      folds(c, 0, hb, W, H, 40, S * 0.9, 9, 0.12);
      for (const [px, rot] of [[cx - 0.75 * S, -0.04], [cx + 0.75 * S, 0.05]]) {
        const py = cy - 0.95 * S; c.save(); c.translate(px, py); c.rotate(rot);
        c.fillStyle = 'rgba(40,25,15,0.25)'; rrect(c, -0.62 * S + 0.04 * S, -0.3 * S + 0.08 * S, 1.24 * S, 0.6 * S, 0.24 * S); c.fill();
        rrect(c, -0.62 * S, -0.3 * S, 1.24 * S, 0.6 * S, 0.24 * S); c.fillStyle = '#fbf9f5'; c.fill();
        c.save(); c.clip(); radial(c, 0, -0.05 * S, 0.8 * S, [[0, 'rgba(255,255,255,0.6)'], [0.7, 'rgba(0,0,0,0)'], [1, 'rgba(80,60,50,0.35)']], 1, 0.5);
        folds(c, -0.5 * S, -0.25 * S, 0.5 * S, 0.25 * S, 6, S * 0.25, 2 + rot * 100, 0.1); c.restore();
        c.strokeStyle = 'rgba(200,190,180,0.6)'; c.lineWidth = S * 0.008; c.stroke(); c.restore();
      }
      const ky = cy + 0.75 * S;
      c.save(); c.translate(0, ky); c.rotate(-0.04);
      c.fillStyle = 'rgba(40,25,15,0.25)'; c.fillRect(-W * 0.1, -0.04 * S, W * 1.3, 0.1 * S);
      c.fillStyle = Tex.patFill(c, Tex.knit('throw', [214, 168, 92]), S / 700); c.fillRect(-W * 0.1, 0, W * 1.3, H);
      c.fillStyle = lin(c, 0, 0, 0, 0.3 * S, [[0, 'rgba(255,240,210,0.3)'], [1, 'rgba(0,0,0,0)']]); c.fillRect(-W * 0.1, 0, W * 1.3, 0.3 * S); c.restore();
      vignette(c, W, H, 0.4);
    } },
    { id: 'sofa', name: '소파', draw(c, W, H, cx, cy, S) {
      const col = [112, 140, 128], fab = Tex.fabric('velvet', col, 0.03, 0.2, 4);
      c.fillStyle = Tex.patFill(c, fab, 1.5); c.fillRect(0, 0, W, H);
      const by = cy - 0.56 * S;
      for (const [x0, x1] of [[-0.2 * W, cx + 0.05 * S], [cx + 0.05 * S, W * 1.2]]) {
        c.save(); rrect(c, x0, -0.4 * S, x1 - x0, by + 0.42 * S, 0.3 * S); c.clip();
        c.fillStyle = lin(c, 0, 0, 0, by, [[0, 'rgba(0,0,0,0.25)'], [0.55, 'rgba(255,255,255,0.12)'], [0.85, 'rgba(0,0,0,0.05)'], [1, 'rgba(0,0,0,0.45)']]); c.fillRect(x0, -0.4 * S, x1 - x0, by + 0.5 * S);
        c.restore();
        radial(c, x1, by * 0.5, 0.12 * S, [[0, 'rgba(10,20,15,0.5)'], [1, 'rgba(10,20,15,0)']], 0.6, by / (0.12 * S));
      }
      c.fillStyle = lin(c, 0, by - 0.05 * S, 0, by + 0.2 * S, [[0, 'rgba(10,20,15,0.6)'], [1, 'rgba(10,20,15,0)']]); c.fillRect(0, by - 0.05 * S, W, 0.25 * S);
      c.fillStyle = lin(c, 0, by, 0, H, [[0, 'rgba(255,255,255,0.08)'], [0.7, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,0.3)']]); c.fillRect(0, by, W, H - by);
      const seam = cx + 0.05 * S; c.fillStyle = lin(c, seam - 0.05 * S, 0, seam + 0.05 * S, 0, [[0, 'rgba(0,0,0,0)'], [0.5, 'rgba(10,20,15,0.5)'], [1, 'rgba(0,0,0,0)']]); c.fillRect(seam - 0.05 * S, by, 0.1 * S, H);
      folds(c, 0, by, W, H, 14, S * 0.5, 4, 0.06);
      const ax = cx - 1.55 * S;
      c.fillStyle = lin(c, ax - 0.6 * S, 0, ax, 0, [[0, 'rgba(0,0,0,0.4)'], [0.6, 'rgba(255,255,255,0.12)'], [1, 'rgba(0,0,0,0.5)']]); c.fillRect(-W * 0.2, 0, ax + W * 0.2, H);
      c.save(); c.translate(cx + 1.5 * S, cy - 0.68 * S); c.rotate(0.35);
      c.fillStyle = 'rgba(20,30,25,0.35)'; rrect(c, -0.4 * S + 0.05 * S, -0.3 * S + 0.07 * S, 0.8 * S, 0.6 * S, 0.18 * S); c.fill();
      rrect(c, -0.4 * S, -0.3 * S, 0.8 * S, 0.6 * S, 0.18 * S); c.fillStyle = Tex.patFill(c, Tex.knit('pil', [236, 222, 196]), S / 800); c.fill();
      c.save(); c.clip(); radial(c, 0, 0, 0.55 * S, [[0, 'rgba(255,255,255,0.2)'], [0.7, 'rgba(0,0,0,0)'], [1, 'rgba(40,30,20,0.4)']], 1, 0.75); c.restore(); c.restore();
      vignette(c, W, H, 0.45);
    } },
    { id: 'window', name: '창가', draw(c, W, H, cx, cy, S) {
      const sy = cy - 0.64 * S;
      outside(c, 0, 0, W, sy, 12);
      c.fillStyle = '#f2ede4'; const fw = S * 0.07;
      for (const x of [W * 0.06, W * 0.36, W * 0.66, W * 0.94]) { c.fillRect(x - fw / 2, 0, fw, sy); c.fillStyle = 'rgba(0,0,0,0.12)'; c.fillRect(x + fw / 2, 0, fw * 0.2, sy); c.fillStyle = '#f2ede4'; }
      c.fillRect(0, sy * 0.45 - fw / 2, W, fw);
      for (const [x0, dir] of [[0, 1], [W, -1]]) {
        c.save(); c.translate(x0, 0); c.scale(dir, 1);
        c.fillStyle = lin(c, 0, 0, W * 0.16, 0, [[0, 'rgba(250,246,238,0.95)'], [1, 'rgba(250,246,238,0.25)']]); c.fillRect(0, 0, W * 0.16, sy + 0.1 * S);
        for (let i = 0; i < 6; i++) { c.fillStyle = 'rgba(160,140,120,0.12)'; c.fillRect(i * W * 0.026, 0, W * 0.008, sy); }
        c.restore();
      }
      Tex.plane(c, Tex.planks('sill', [244, 240, 232], [214, 206, 194], false, 256, 2), 0, W, sy, H, 0.85, W / 2, S / 500);
      c.fillStyle = lin(c, 0, sy, 0, sy + 0.1 * S, [[0, 'rgba(60,50,40,0.35)'], [1, 'rgba(0,0,0,0)']]); c.fillRect(0, sy, W, 0.1 * S);
      const cu = () => rrect(c, cx - 1.42 * S, cy - 0.5 * S, 2.84 * S, 1.18 * S, 0.12 * S);
      c.save(); c.translate(0.03 * S, 0.05 * S); cu(); c.fillStyle = 'rgba(40,30,20,0.3)'; c.fill(); c.restore();
      cu(); c.fillStyle = Tex.patFill(c, Tex.fabric('pad', [206, 212, 220], 0.08, 0.1, 2), 1.5); c.fill();
      c.save(); cu(); c.clip(); radial(c, cx, cy + 0.1 * S, 1.5 * S, [[0, 'rgba(255,255,255,0.15)'], [0.8, 'rgba(0,0,0,0)'], [1, 'rgba(40,40,60,0.3)']], 1, 0.45); c.restore();
      beams(c, -0.1 * W, -0.1 * H, 0.6, Math.hypot(W, H) * 1.1, S * 0.6, 8, 0.08);
      plant(c, cx + 1.85 * S, cy - 0.5 * S, 0.4 * S, 6);
      vignette(c, W, H, 0.32);
    } },
    { id: 'street', name: '보도블록', draw(c, W, H, cx, cy, S) {
      Tex.plane(c, Tex.paving(), 0, W, 0, H, 0.55, W / 2, S / 330);
      sunPatch(c, cx - 2.0 * S, cy - 1.0 * S, S * 1.8, S * 1.1, S * 0.6, 0.22);
      vignette(c, W, H, 0.5);
    } },
    { id: 'yard', name: '시멘트 마당', draw(c, W, H, cx, cy, S) {
      Tex.plane(c, Tex.concrete(), 0, W, 0, H, 0.55, W / 2, S / 560);
      radial(c, cx + 1.6 * S, cy - 0.9 * S, S * 1.6, [[0, 'rgba(20,14,8,0.4)'], [1, 'rgba(20,14,8,0)']], 1, 0.6);
      vignette(c, W, H, 0.55);
    } },
    { id: 'grass', name: '잔디밭', draw(c, W, H, cx, cy, S) {
      c.fillStyle = lin(c, 0, 0, 0, H, [[0, '#5d8a3c'], [1, '#76a44a']]); c.fillRect(0, 0, W, H);
      const r = rng(21);
      plushStrokes(c, Math.min(42000, W * H / 22), rr => {
        const x = rr() * W, y = rr() * H, l = S * (0.03 + rr() * 0.04) * (0.6 + 0.4 * y / H), a = -1.57 + (rr() - 0.5) * 0.9;
        const b = 0.75 + rr() * 0.45 + 0.15 * (U.fbm(x / S * 2, y / S * 2, 2) - 0.5) * 2;
        return { x, y, dx: Math.cos(a) * l, dy: Math.sin(a) * l, w: Math.max(1, S * 0.006), col: qc(mul([96, 150, 62], b), 0.9) };
      }, 3);
      // 피크닉 담요
      c.save(); c.translate(cx + 0.02 * S, cy + 0.06 * S); c.rotate(-0.05);
      const bl = () => rrect(c, -1.45 * S, -0.72 * S, 2.9 * S, 1.48 * S, 0.06 * S);
      c.save(); c.translate(0.04 * S, 0.06 * S); bl(); c.fillStyle = 'rgba(20,40,10,0.4)'; c.fill(); c.restore();
      bl(); c.fillStyle = '#f6efe6'; c.fill(); c.save(); bl(); c.clip();
      c.fillStyle = Tex.patFill(c, Tex.fabric('pic', [246, 239, 230], 0.08, 0.08), 1.5); c.fillRect(-1.5 * S, -0.8 * S, 3 * S, 1.6 * S);
      c.globalAlpha = 0.33; c.fillStyle = '#c2443c'; const st = 0.18 * S;
      for (let x = -1.5 * S; x < 1.5 * S; x += st) c.fillRect(x, -0.8 * S, st * 0.5, 1.6 * S);
      for (let y = -0.8 * S; y < 0.8 * S; y += st) c.fillRect(-1.5 * S, y, 3 * S, st * 0.5);
      c.globalAlpha = 1; folds(c, -1.4 * S, -0.7 * S, 1.4 * S, 0.7 * S, 10, S * 0.6, 7, 0.08); c.restore(); c.restore();
      for (let i = 0; i < 60; i++) {
        const x = r() * W, y = r() * H; if (Math.abs(x - cx) < 1.55 * S && Math.abs(y - cy) < 0.85 * S) continue;
        const fr = S * (0.018 + r() * 0.012);
        c.fillStyle = 'rgba(255,255,255,0.95)'; for (let k = 0; k < 8; k++) { const a = k * 0.785; c.beginPath(); c.ellipse(x + Math.cos(a) * fr, y + Math.sin(a) * fr, fr * 0.75, fr * 0.3, a, 0, 6.283); c.fill(); }
        c.fillStyle = '#f2c230'; c.beginPath(); c.arc(x, y, fr * 0.45, 0, 6.283); c.fill();
      }
      c.save(); c.globalCompositeOperation = 'multiply';
      for (let i = 0; i < 26; i++) radial(c, r() * W, r() * H * 0.6, S * (0.2 + r() * 0.4), [[0, 'rgba(60,90,60,0.35)'], [1, 'rgba(255,255,255,0)']], 1.4, 0.8);
      c.restore();
      radial(c, W * 0.15, -0.1 * H, Math.max(W, H) * 0.8, [[0, 'rgba(255,240,190,0.45)'], [1, 'rgba(255,240,190,0)']], 1, 1, 'screen');
      vignette(c, W, H, 0.35);
    } },
  ];
  function render(idx, W, H, cx, cy, S, scale) {
    const c = U.canvas(W * scale, H * scale), x = c.getContext('2d');
    x.scale(scale, scale); list[idx].draw(x, W, H, cx, cy, S);
    if (W < 300) return c;
    // 사진 같은 후처리: 피사계 심도(고양이 주변만 선명) + 따뜻한 색보정 + 필름 그레인
    const w = c.width, h = c.height, k = scale, b = U.canvas(w, h), bx = b.getContext('2d');
    bx.filter = `blur(${Math.max(1.5, S * k * 0.011)}px)`; bx.drawImage(c, 0, 0); bx.filter = 'none';
    bx.globalCompositeOperation = 'destination-out'; bx.translate(cx * k, cy * k); bx.scale(1, 0.62);
    const g = bx.createRadialGradient(0, 0, 0, 0, 0, S * k * 1.9); g.addColorStop(0, '#000'); g.addColorStop(0.42, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)');
    bx.fillStyle = g; bx.fillRect(-w * 2, -h * 3, w * 4, h * 6);
    x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(b, 0, 0);
    x.globalCompositeOperation = 'soft-light'; x.fillStyle = 'rgba(255,196,140,0.22)'; x.fillRect(0, 0, w, h);
    x.globalCompositeOperation = 'overlay'; x.globalAlpha = 0.07; x.fillStyle = x.createPattern(grain(), 'repeat'); x.fillRect(0, 0, w, h);
    x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
    return c;
  }
  let grainC = null;
  function grain() {
    if (grainC) return grainC;
    grainC = U.canvas(160, 160); const gx = grainC.getContext('2d'), im = gx.createImageData(160, 160);
    for (let i = 0; i < im.data.length; i += 4) { const v = 128 + (Math.random() + Math.random() - 1) * 120; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; }
    gx.putImageData(im, 0, 0); return grainC;
  }
  return { list, render };
})();
