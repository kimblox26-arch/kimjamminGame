'use strict';
/* 못으로 대충 박아놓은 나무 글자 타이틀 */
const Title = (() => {
  const FONT = '"Alfa Slab One","Black Han Sans","Apple SD Gothic Neo","Malgun Gothic",sans-serif';
  function mk(w, h) { const c = U.canvas(w, h); return [c, c.getContext('2d')]; }
  function woodFace(w, h, r, light = [222, 172, 108], dark = [146, 92, 46]) {
    const [f, x] = mk(w, h), tex = Tex.wood('title', light, dark, 7, 21);
    x.save(); x.translate(w / 2, h / 2); x.rotate((r() - 0.5) * 0.5); const s = Math.max(w, h) / 300;
    x.drawImage(tex, -tex.width * s / 2 + (r() - 0.5) * 80 * s, -tex.height * s / 2 + (r() - 0.5) * 60 * s, tex.width * s, tex.height * s); x.restore();
    return [f, x];
  }
  function bevel(m, w, h, dx, dy, col) {
    const [b, x] = mk(w, h); x.drawImage(m, 0, 0); x.globalCompositeOperation = 'destination-out'; x.drawImage(m, dx, dy);
    x.globalCompositeOperation = 'source-in'; x.fillStyle = col; x.fillRect(0, 0, w, h); return b;
  }
  function nail(x, cx, cy, rr, r) {
    x.strokeStyle = 'rgba(50,25,8,0.55)'; x.lineWidth = rr * 0.12; x.lineCap = 'round';
    for (let k = 0; k < 3; k++) { const a = r() * 6.283, l = rr * (1.4 + r() * 1.4); x.beginPath(); x.moveTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); x.lineTo(cx + Math.cos(a + 0.2) * l, cy + Math.sin(a + 0.2) * l); x.stroke(); }
    x.fillStyle = 'rgba(30,15,5,0.45)'; x.beginPath(); x.ellipse(cx + rr * 0.3, cy + rr * 0.42, rr * 1.12, rr * 1.0, 0, 0, 6.283); x.fill();
    const g = x.createRadialGradient(cx - rr * 0.35, cy - rr * 0.4, rr * 0.1, cx, cy, rr);
    g.addColorStop(0, '#f6f6f2'); g.addColorStop(0.35, '#bdbcb7'); g.addColorStop(0.8, '#6e6c68'); g.addColorStop(1, '#3a3836');
    x.fillStyle = g; x.beginPath(); x.arc(cx, cy, rr, 0, 6.283); x.fill();
    x.strokeStyle = 'rgba(30,28,26,0.8)'; x.lineWidth = rr * 0.14; x.stroke();
    x.strokeStyle = 'rgba(255,255,255,0.35)'; x.lineWidth = rr * 0.08; x.beginPath(); x.arc(cx + rr * 0.15, cy + rr * 0.1, rr * 0.55, 3.6, 5.2); x.stroke();
    x.fillStyle = 'rgba(140,80,40,0.28)'; x.beginPath(); x.arc(cx + (r() - 0.5) * rr, cy + (r() - 0.5) * rr, rr * 0.35, 0, 6.283); x.fill();
  }
  function bentNail(x, cx, cy, rr) {
    x.strokeStyle = 'rgba(30,15,5,0.4)'; x.lineWidth = rr * 0.9; x.lineCap = 'round';
    x.beginPath(); x.moveTo(cx + rr * 0.4, cy + rr * 0.6); x.lineTo(cx + rr * 3.2, cy - rr * 1.2); x.stroke();
    const g = x.createLinearGradient(cx, cy - rr, cx + rr, cy + rr); g.addColorStop(0, '#d8d6d2'); g.addColorStop(1, '#5a5856');
    x.strokeStyle = g; x.lineWidth = rr * 0.6; x.beginPath(); x.moveTo(cx, cy); x.quadraticCurveTo(cx + rr * 1.5, cy - rr * 0.2, cx + rr * 2.6, cy - rr * 1.9); x.stroke();
    x.fillStyle = '#8d8b87'; x.beginPath(); x.ellipse(cx + rr * 2.7, cy - rr * 2.0, rr * 0.9, rr * 0.45, -0.9, 0, 6.283); x.fill();
    x.fillStyle = 'rgba(60,30,10,0.7)'; x.beginPath(); x.arc(cx, cy, rr * 0.3, 0, 6.283); x.fill();
  }
  function findSpot(m, w, h, rr) {
    const d = m.getContext('2d').getImageData(0, 0, w, h).data, A = (x, y) => (x < 0 || y < 0 || x >= w || y >= h) ? 0 : d[((y | 0) * w + (x | 0)) * 4 + 3];
    const ok = (x, y) => { for (let k = 0; k < 8; k++) { const a = k * 0.785; if (A(x + Math.cos(a) * rr * 1.5, y + Math.sin(a) * rr * 1.5) < 200) return false; } return A(x, y) > 200; };
    for (let y = rr * 2; y < h * 0.75; y += 2) for (const ox of [0, -0.08, 0.08, -0.16, 0.16, -0.25, 0.25, -0.33, 0.33]) { const x = w / 2 + ox * w; if (ok(x, y)) return [x, y]; }
    return [w / 2, h / 2];
  }
  function letter(ch, fs, r, opts = {}) {
    const pad = fs * 0.2, mc = mk(1, 1)[1]; mc.font = `${fs}px ${FONT}`;
    const w = Math.ceil(Math.max(fs * 0.5, mc.measureText(ch).width) + pad * 2), h = Math.ceil(fs * 1.15 + pad * 2);
    const [m, mx] = mk(w, h); mx.font = `${fs}px ${FONT}`; mx.textAlign = 'center'; mx.textBaseline = 'middle'; mx.fillStyle = '#000'; mx.fillText(ch, w / 2, h / 2 + fs * 0.04);
    const [f, fx] = woodFace(w, h, r); fx.globalCompositeOperation = 'destination-in'; fx.drawImage(m, 0, 0);
    fx.globalCompositeOperation = 'source-atop';
    fx.drawImage(bevel(m, w, h, fs * 0.03, fs * 0.03, 'rgba(255,236,190,0.75)'), 0, 0);
    fx.drawImage(bevel(m, w, h, -fs * 0.03, -fs * 0.035, 'rgba(70,35,10,0.6)'), 0, 0);
    fx.font = mx.font; fx.textAlign = 'center'; fx.textBaseline = 'middle'; fx.strokeStyle = 'rgba(60,30,10,0.45)'; fx.lineWidth = fs * 0.025; fx.strokeText(ch, w / 2, h / 2 + fs * 0.04);
    fx.strokeStyle = 'rgba(60,30,10,0.18)'; fx.lineWidth = fs * 0.006;
    for (let k = 0; k < 7; k++) { const x0 = r() * w, y0 = r() * h; fx.beginPath(); fx.moveTo(x0, y0); fx.lineTo(x0 + (r() - 0.5) * fs * 0.5, y0 + (r() - 0.5) * fs * 0.15); fx.stroke(); }
    const [o, ox] = mk(w, h), [tm, tx] = mk(w, h); tx.drawImage(m, 0, 0); tx.globalCompositeOperation = 'source-in'; tx.fillStyle = '#4a2a12'; tx.fillRect(0, 0, w, h);
    const th = fs / 100; for (let k = 7; k >= 1; k--) ox.drawImage(tm, k * 0.45 * th, k * 0.75 * th);
    ox.drawImage(f, 0, 0);
    const rr = fs * 0.06, spot = findSpot(m, w, h, rr);
    nail(ox, spot[0], spot[1], rr, r);
    if (opts.extra) { const s2 = [spot[0] + (r() < 0.5 ? -1 : 1) * fs * 0.25, spot[1] + fs * 0.45]; if (m.getContext('2d').getImageData(s2[0] | 0, s2[1] | 0, 1, 1).data[3] > 200) nail(ox, s2[0], s2[1], rr * 0.9, r); }
    if (opts.bent) bentNail(ox, spot[0] + fs * 0.32, spot[1] + fs * 0.1, rr * 0.8);
    return { c: o, w, h, nail: spot };
  }
  function build(el, text, fs) {
    el.innerHTML = ''; const r = U.rng(5), dpr = Math.min(window.devicePixelRatio || 1, 2);
    let i = 0;
    [...text].forEach((ch, idx) => {
      if (ch === ' ') { const sp = document.createElement('span'); sp.style.width = fs * 0.35 + 'px'; el.appendChild(sp); return; }
      const hang = idx === 1, L = letter(ch, fs * dpr, r, { extra: !hang && r() < 0.5, bent: hang });
      const wrap = document.createElement('span'); wrap.className = 'wlw';
      const rot = hang ? 13 : (r() - 0.5) * 12, dy = (r() - 0.5) * fs * 0.16;
      wrap.style.setProperty('--r', rot + 'deg'); wrap.style.setProperty('--dy', dy + 'px'); wrap.style.setProperty('--d', (0.08 + i * 0.11) + 's'); wrap.style.setProperty('--d2', (i * 0.04) + 's');
      L.c.className = 'wl' + (hang ? ' hang' : ''); L.c.style.width = L.w / dpr + 'px'; L.c.style.height = L.h / dpr + 'px';
      L.c.style.transformOrigin = `${L.nail[0] / L.w * 100}% ${L.nail[1] / L.h * 100}%`;
      L.c.style.marginLeft = L.c.style.marginRight = (-fs * 0.17) + 'px';
      wrap.appendChild(L.c); el.appendChild(wrap); i++;
    });
  }
  function plank(text, fs) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2), F = fs * dpr, r = U.rng(9);
    const w = Math.ceil(F * (text.length * 0.95 + 2)), h = Math.ceil(F * 1.9), [c, x] = mk(w, h);
    const pts = []; const pw = w * 0.94, ph = h * 0.62, x0 = (w - pw) / 2, y0 = (h - ph) / 2;
    for (let i = 0; i <= 10; i++) pts.push([x0 + pw * i / 10, y0 + (r() - 0.5) * F * 0.08]);
    pts.push([x0 + pw + F * 0.05, y0 + ph * 0.5]);
    for (let i = 10; i >= 0; i--) pts.push([x0 + pw * i / 10, y0 + ph + (r() - 0.5) * F * 0.08]);
    pts.push([x0 - F * 0.05, y0 + ph * 0.5]);
    const path = () => { x.beginPath(); pts.forEach((p, i) => i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1])); x.closePath(); };
    x.save(); x.translate(F * 0.05, F * 0.09); path(); x.fillStyle = '#3e220e'; x.fill(); x.restore();
    const [f] = woodFace(w, h, r, [200, 150, 96], [128, 80, 40]);
    x.save(); path(); x.clip(); x.drawImage(f, 0, 0);
    const g = x.createLinearGradient(0, y0, 0, y0 + ph); g.addColorStop(0, 'rgba(255,230,190,0.35)'); g.addColorStop(0.15, 'rgba(0,0,0,0)'); g.addColorStop(0.85, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(50,25,8,0.45)'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.font = `${F}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.shadowColor = 'rgba(60,25,5,0.6)'; x.shadowBlur = F * 0.12; x.fillStyle = 'rgba(70,32,10,0.88)'; x.fillText(text, w / 2, h / 2 + F * 0.05);
    x.shadowBlur = 0; x.fillStyle = 'rgba(255,220,170,0.18)'; x.fillText(text, w / 2 - F * 0.02, h / 2 + F * 0.03);
    x.restore(); x.strokeStyle = 'rgba(60,30,10,0.5)'; x.lineWidth = F * 0.03; path(); x.stroke();
    nail(x, x0 + F * 0.55, h / 2, F * 0.09, r); nail(x, x0 + pw - F * 0.55, h / 2 - F * 0.04, F * 0.09, r);
    c.style.width = w / dpr + 'px'; c.style.height = h / dpr + 'px'; c.className = 'plank'; return c;
  }
  return { build, plank };
})();
