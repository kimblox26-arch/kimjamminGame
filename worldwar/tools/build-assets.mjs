// Builds textures + flag atlas with headless Chromium: node build-assets.mjs [previewPath]
// Blue Marble imagery: NASA (public domain), shipped in the three-globe package. Flags: flag-icons (MIT).
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const nm = new URL('./node_modules/', import.meta.url);
const data = new URL('../data/', import.meta.url);
const world = JSON.parse(fs.readFileSync(new URL('world.json', data)));
const b64 = p => fs.readFileSync(p).toString('base64');
const flags = world.c.map(c => { try { return b64(new URL(`flag-icons/flags/4x3/${c.k.toLowerCase()}.svg`, nm)); } catch { return null; } });
const browser = await chromium.launch();
const page = await browser.newPage();
const res = await page.evaluate(async ({ world, bm, topoImg, flags, preview }) => {
  const load = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const D2R = Math.PI / 180, { q: Q, y0, y1 } = world;
  // decode arcs
  const arcs = world.arcs.map(a => { const o = []; let x = 0, y = 0; for (let i = 0; i < a.length; i += 2) { x += a[i]; y += a[i + 1]; o.push([x / Q - 180, y / Q + y0]); } return o; });
  const ringPts = refs => { const o = []; for (const r of refs) { const a = r >= 0 ? arcs[r] : arcs[~r].slice().reverse(); o.push(...(o.length ? a.slice(1) : a)); } return o; };
  const landPath = (W, H) => {
    const sx = W / 360, sy = H / (y1 - y0), p = new Path2D();
    for (const pr of world.p) for (const r of pr.r) { ringPts(r).forEach(([x, y], i) => p[i ? 'lineTo' : 'moveTo']((x + 180) * sx, (y - y0) * sy)); p.closePath(); }
    return p;
  };
  const reproject = (img, W, H) => {
    const c = mk(W, H), g = c.getContext('2d');
    for (let j = 0; j < H; j++) {
      const Y = y0 + (j + 0.5) / H * (y1 - y0), m = -Y * D2R / 1.25;
      const lat = (Math.atan(Math.exp(m)) - Math.PI / 4) / 0.4 / D2R;
      const sr = Math.min(img.height - 1, Math.max(0, Math.floor((90 - lat) / 180 * img.height)));
      g.drawImage(img, 0, sr, img.width, 1, 0, j, W, 1);
    }
    return c;
  };
  const pullPush = src => {
    const lv = [src];
    while (lv[lv.length - 1].width > 8) { const p = lv[lv.length - 1], c = mk(Math.ceil(p.width / 2), Math.ceil(p.height / 2)), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(p, 0, 0, c.width, c.height); lv.push(c); }
    let r = null;
    for (let i = lv.length - 1; i >= 0; i--) {
      const c = mk(lv[i].width, lv[i].height), g = c.getContext('2d');
      if (r) g.drawImage(r, 0, 0, c.width, c.height); else { g.fillStyle = '#334'; g.fillRect(0, 0, c.width, c.height); }
      for (let k = 0; k < 3; k++) g.drawImage(lv[i], 0, 0);
      r = c;
    }
    return r;
  };
  const masked = (img, W, H, path, mode, lw) => {
    const c = mk(W, H), g = c.getContext('2d');
    g.drawImage(img, 0, 0, W, H);
    const m = mk(W, H), mg = m.getContext('2d');
    if (mode === 'land') { mg.fill(path, 'evenodd'); mg.globalCompositeOperation = 'destination-out'; mg.lineWidth = lw; mg.stroke(path); }
    else { mg.fillRect(0, 0, W, H); mg.globalCompositeOperation = 'destination-out'; mg.fill(path, 'evenodd'); mg.lineWidth = lw; mg.stroke(path); }
    g.globalCompositeOperation = 'destination-in'; g.drawImage(m, 0, 0);
    return pullPush(c);
  };
  const out = {};
  const src = await load('data:image/jpeg;base64,' + bm), topo = await load('data:image/png;base64,' + topoImg);
  const W = 4096, H = Math.round(W * (y1 - y0) / 360);
  const base = reproject(src, W, H);
  // hillshade from the height map
  const hc = reproject(topo, W, H), hd = hc.getContext('2d').getImageData(0, 0, W, H).data;
  const bg = base.getContext('2d'), bd = bg.getImageData(0, 0, W, H), px = bd.data;
  const h = i => hd[i * 4];
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x, dx = h(i + 1) - h(i - 1), dy = h(i + W) - h(i - W);
    const s = Math.max(0.62, Math.min(1.3, 1 + (-dx * 0.7 - dy * 0.7) * 0.018));
    for (let k = 0; k < 3; k++) px[i * 4 + k] = Math.min(255, px[i * 4 + k] * s * 1.06 + 4);
  }
  bg.putImageData(bd, 0, 0);
  const land = masked(base, W, H, landPath(W, H), 'land', 3);
  out.land = land.toDataURL('image/jpeg', 0.86);
  const lo = mk(1024, Math.round(H / 4)), lg = lo.getContext('2d'); lg.imageSmoothingQuality = 'high'; lg.drawImage(land, 0, 0, lo.width, lo.height);
  out.landLo = lo.toDataURL('image/jpeg', 0.88);
  const oW = 2048, oH = Math.round(H / 2), raw = reproject(src, oW, oH);
  out.ocean = masked(raw, oW, oH, landPath(oW, oH), 'ocean', 3).toDataURL('image/jpeg', 0.85);
  // flag atlas 96x72 cells
  const FW = 96, FH = 72, cols = 16, atlas = mk(cols * FW, Math.ceil(flags.length / cols) * FH), ag = atlas.getContext('2d');
  for (let i = 0; i < flags.length; i++) {
    const x = (i % cols) * FW, y = Math.floor(i / cols) * FH;
    if (flags[i]) { try { ag.drawImage(await load('data:image/svg+xml;base64,' + flags[i]), x, y, FW, FH); continue; } catch {} }
    ag.fillStyle = world.c[i].c; ag.fillRect(x, y, FW, FH);
  }
  out.flags = atlas.toDataURL('image/png');
  if (preview) { // debug: provinces over texture
    const c = mk(2400, Math.round(2400 * (y1 - y0) / 360)), g = c.getContext('2d'), sx = c.width / 360, sy = c.height / (y1 - y0);
    g.drawImage(raw, 0, 0, c.width, c.height);
    const pth = r => { const p = new Path2D(); ringPts(r).forEach(([x, y], i) => p[i ? 'lineTo' : 'moveTo']((x + 180) * sx, (y - y0) * sy)); p.closePath(); return p; };
    world.p.forEach(pr => { g.fillStyle = world.c[pr.c].c; for (const r of pr.r) g.fill(pth(r)); });
    g.lineWidth = 0.5; g.strokeStyle = 'rgba(0,0,0,.35)'; world.p.forEach(pr => { for (const r of pr.r) g.stroke(pth(r)); });
    g.lineWidth = 1.2; g.strokeStyle = '#000';
    world.arcs.forEach((_, i) => { /* country borders */ });
    out.preview = c.toDataURL('image/png');
  }
  return out;
}, { world, bm: b64(new URL('three-globe/example/img/earth-blue-marble.jpg', nm)), topoImg: b64(new URL('three-globe/example/img/earth-topology.png', nm)), flags, preview: !!process.argv[2] });
await browser.close();
const save = (url, file) => fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
save(res.land, new URL('land.jpg', data)); save(res.landLo, new URL('land-lo.jpg', data));
save(res.ocean, new URL('ocean.jpg', data)); save(res.flags, new URL('flags.png', data));
if (res.preview) save(res.preview, process.argv[2]);
for (const f of fs.readdirSync(data)) console.log(f, (fs.statSync(new URL(f, data)).size / 1e6).toFixed(2), 'MB');
