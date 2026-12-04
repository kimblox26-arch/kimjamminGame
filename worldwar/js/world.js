// Loads data/world.json (provinces as shared arcs) and the image assets.
export const LOD_SCALE = [6, 18, 55]; // px per map unit where the next detail level starts
export const lodFor = z => (z < LOD_SCALE[0] ? 0 : z < LOD_SCALE[1] ? 1 : z < LOD_SCALE[2] ? 2 : 3);

const img = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });

export async function loadWorld(progress = () => {}) {
  progress(0.05);
  const raw = await (await fetch('data/world.json')).json();
  progress(0.35);
  const [flags, landLo, ocean] = await Promise.all([img('data/flags.png'), img('data/land-lo.jpg'), img('data/ocean.jpg')]);
  progress(0.6);
  const Q = raw.q, Y0 = raw.y0, Y1 = raw.y1;
  const arcs = raw.arcs.map((a, i) => {
    const lv = raw.lv[i], n = a.length / 2, xs = new Float32Array(n), ys = new Float32Array(n);
    let x = 0, y = 0;
    for (let k = 0; k < n; k++) { x += a[2 * k]; y += a[2 * k + 1]; xs[k] = x / Q - 180; ys[k] = y / Q + Y0; }
    const lod = [0, 1, 2, 3].map(L => {
      const o = [];
      for (let k = 0; k < n; k++) if (k === 0 || k === n - 1 || +lv[k] <= L) o.push(xs[k], ys[k]);
      return new Float32Array(o);
    });
    return { lod, L: -1, R: -1, path: [] };
  });
  const countries = raw.c.map((c, i) => ({
    id: i, code: c.k, name: c.n, color: c.c, rgb: [1, 3, 5].map(o => parseInt(c.c.slice(o, o + 2), 16)),
    cap: c.cap, gdp: c.g, troops: c.t, tech: c.q,
  }));
  const provs = raw.p.map((p, i) => {
    for (const ring of p.r) for (const r of ring) {
      const a = arcs[r < 0 ? ~r : r];
      if (a.L < 0) a.L = i; else if (a.L !== i) a.R = i;
    }
    return { id: i, c: p.c, rings: p.r, x: p.x, y: p.y, area: p.a, nb: p.n, sea: p.s, path: [], coast: false };
  });
  for (const a of arcs) if (a.R < 0 && a.L >= 0) provs[a.L].coast = true;
  // bbox + polygon points (detail level 2) for hit testing
  for (const p of provs) {
    let b = [1e9, 1e9, -1e9, -1e9];
    p.poly = p.rings.map(ring => {
      const o = [];
      for (const r of ring) {
        const pts = arcs[r < 0 ? ~r : r].lod[2], n = pts.length / 2;
        for (let k = 1; k < n; k++) { const j = r < 0 ? n - 1 - k : k; o.push(pts[2 * j], pts[2 * j + 1]); }
      }
      for (let k = 0; k < o.length; k += 2) { b[0] = Math.min(b[0], o[k]); b[1] = Math.min(b[1], o[k + 1]); b[2] = Math.max(b[2], o[k]); b[3] = Math.max(b[3], o[k + 1]); }
      return o;
    });
    p.bbox = b;
  }
  const W = { arcs, provs, countries, Y0, Y1, flags, landLo, landHi: null, ocean };
  // province value: share of the original country's economy (capital counts more)
  const wsum = countries.map(() => 0);
  provs.forEach(p => { p.w = countries[p.c].cap === p.id ? 4 : 1; wsum[p.c] += p.w; });
  provs.forEach(p => { p.value = countries[p.c].gdp * p.w / wsum[p.c]; });
  // spatial grid for hit tests
  const G = 6, grid = new Map();
  provs.forEach(p => {
    for (let gx = Math.floor(p.bbox[0] / G); gx <= Math.floor(p.bbox[2] / G); gx++)
      for (let gy = Math.floor(p.bbox[1] / G); gy <= Math.floor(p.bbox[3] / G); gy++) {
        const k = gx * 1000 + gy; (grid.get(k) || grid.set(k, []).get(k)).push(p);
      }
  });
  W.provAt = (x, y) => {
    for (const p of grid.get(Math.floor(x / G) * 1000 + Math.floor(y / G)) || []) {
      if (x < p.bbox[0] || x > p.bbox[2] || y < p.bbox[1] || y > p.bbox[3]) continue;
      let ins = false;
      for (const r of p.poly) for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
        const yi = r[i + 1], yj = r[j + 1];
        if ((yi > y) !== (yj > y) && x < (r[j] - r[i]) * (y - yi) / (yj - yi) + r[i]) ins = !ins;
      }
      if (ins) return p;
    }
    return null;
  };
  W.provPath = (p, k) => p.path[k] || (p.path[k] = ringsPath(p.rings, arcs, k));
  W.arcPath = (a, k) => {
    if (a.path[k]) return a.path[k];
    const P = new Path2D(), pts = a.lod[k];
    P.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) P.lineTo(pts[i], pts[i + 1]);
    return (a.path[k] = P);
  };
  // land mask raster for "is this point at sea" checks
  const MW = 1440, MH = Math.round(MW * (Y1 - Y0) / 360), mc = document.createElement('canvas');
  mc.width = MW; mc.height = MH;
  const mg = mc.getContext('2d');
  mg.setTransform(MW / 360, 0, 0, MH / (Y1 - Y0), 180 * MW / 360, -Y0 * MH / (Y1 - Y0));
  const landPath = new Path2D();
  provs.forEach(p => landPath.addPath(W.provPath(p, 1)));
  mg.fill(landPath, 'evenodd');
  const md = mg.getImageData(0, 0, MW, MH).data, mask = new Uint8Array(MW * MH);
  for (let i = 0; i < mask.length; i++) mask[i] = md[i * 4 + 3] > 100 ? 1 : 0;
  W.isLand = (x, y) => {
    const i = Math.floor((x + 180) * MW / 360), j = Math.floor((y - Y0) * MH / (Y1 - Y0));
    return i >= 0 && j >= 0 && i < MW && j < MH && mask[j * MW + i] === 1;
  };
  progress(0.8);
  img('data/land.jpg').then(i => { W.landHi = i; });
  progress(1);
  return W;
}

function ringsPath(rings, arcs, k) {
  const P = new Path2D();
  for (const ring of rings) {
    let first = true;
    for (const r of ring) {
      const pts = arcs[r < 0 ? ~r : r].lod[k], n = pts.length / 2;
      for (let i = first ? 0 : 1; i < n; i++) {
        const j = r < 0 ? n - 1 - i : i;
        if (first && i === 0) P.moveTo(pts[2 * j], pts[2 * j + 1]); else P.lineTo(pts[2 * j], pts[2 * j + 1]);
      }
      first = false;
    }
    P.closePath();
  }
  return P;
}

// flags atlas: 96x72 cells, 16 per row
export function drawFlag(ctx, W, c, x, y, w, h) {
  ctx.drawImage(W.flags, (c % 16) * 96, Math.floor(c / 16) * 72, 96, 72, x, y, w, h);
}
export function flagCSS(c) {
  return `background-position:${-(c % 16) * 100}% ${-Math.floor(c / 16) * 100}%`;
}
