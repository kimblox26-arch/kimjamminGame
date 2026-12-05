'use strict';
// 3D 모형 (three.js): 잡은 물고기 (실제 모양, 계속 파닥파닥) 와 상점 낚싯대 (빙글빙글)
// 3D를 못 쓰는 기기에서는 FG.F3.ok = false → 2D 그림으로 대신 그림
window.FG = window.FG || {};
(() => {
const FG = window.FG, T = window.THREE;
const F3 = { ok: false, yaw: 0.32, bump: 0.06 };
FG.F3 = F3;
if (!T) return;
let R3;
try {
  R3 = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true, powerPreference: 'default' });
  R3.setPixelRatio(1);
  R3.outputEncoding = T.sRGBEncoding;
  R3.toneMapping = T.ACESFilmicToneMapping; R3.toneMappingExposure = 0.95;
  R3.setClearColor(0x000000, 0);
  R3.domElement.addEventListener('webglcontextlost', e => { e.preventDefault(); F3.ok = false; });
  F3.ok = true;
} catch (e) { console.warn('3D 모형을 쓸 수 없어요', e); return; }
const { clamp, lerp, TAU } = FG;
const v2 = new T.Vector2();
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const ctex = (c, srgb = true) => { const t = new T.CanvasTexture(c); if (srgb) t.encoding = T.sRGBEncoding; t.anisotropy = 4; return t; };

// ---------- 주변 빛 (반사용 환경 지도) ----------
const ENVS = new Map(); // 렌더러마다 따로 (WebGL 화면끼리 텍스처를 못 나눔)
function env(r = R3) {
  if (ENVS.has(r)) return ENVS.get(r);
  const sc = new T.Scene();
  const geo = new T.SphereGeometry(10, 48, 24), pos = geo.attributes.position, col = [];
  const sky = new T.Color(0x9cc6e6), hor = new T.Color(0xe8e2cf), gr0 = new T.Color(0x6f7258), gr1 = new T.Color(0x1d2016), c = new T.Color();
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / 10;
    if (y > 0) c.lerpColors(hor, sky, Math.pow(y, 0.6)); else c.lerpColors(gr0, gr1, Math.min(1, -y * 1.8));
    col.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  sc.add(new T.Mesh(geo, new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide })));
  // 사진관 조명판 (매끈한 표면에 길쭉한 반짝임)
  const box = (w, h, x, y, z, k) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(k, k * 0.97, k * 0.92), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); sc.add(m); };
  box(7, 2.6, -3, 6.5, 5, 5); box(2.4, 7, 7.5, 1.5, -1, 2.6); box(9, 1.2, 1, 3.5, -7.5, 1.8); box(5, 1.5, -6, -1, 5, 0.9);
  const pm = new T.PMREMGenerator(r), e = pm.fromScene(sc, 0.015).texture;
  pm.dispose(); geo.dispose();
  ENVS.set(r, e);
  return e;
}
function stageLights(sc) {
  sc.environment = env();
  const key = new T.DirectionalLight(0xfff0d8, 1.1); key.position.set(-2, 4, 3.2); sc.add(key);
  const rim = new T.DirectionalLight(0xbfe0ff, 0.9); rim.position.set(3, 1.6, -4); sc.add(rim);
  const fill = new T.DirectionalLight(0xffffff, 0.15); fill.position.set(1, -1.5, 3); sc.add(fill);
  sc.add(new T.HemisphereLight(0xdfefff, 0x3a3424, 0.12));
}
// 바닥 그림자 (부드러운 동그라미)
let SHADOW_TEX = null;
function shadowMat() {
  if (!SHADOW_TEX) {
    const c = canvas(128, 128), g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(0,0,0,.55)'); gr.addColorStop(0.55, 'rgba(0,0,0,.22)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128); SHADOW_TEX = ctex(c, false);
  }
  return new T.MeshBasicMaterial({ map: SHADOW_TEX, transparent: true, depthWrite: false, toneMapped: false });
}
function renderTo(cv, sc, cam) {
  const w = cv.width, h = cv.height;
  if (w < 2 || h < 2) return;
  R3.getSize(v2);
  if (v2.x !== w || v2.y !== h) R3.setSize(w, h, false);
  R3.render(sc, cam);
  const g = cv.getContext('2d'); g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(R3.domElement, 0, 0); g.restore();
}

// ---------- 물고기 모형 ----------
// 무늬 그림 위치: 길이 1 = PX 픽셀, 물고기 가운데 (CX, CY)
const TW = 1024, TH = 768, PX = TW / 1.36, CX = TW / 2 + 0.07 * PX, CY = TH / 2;
const tmplCache = new Map();
// 휘어짐: 옆으로 C자로 접혔다 펴짐(uC) + 꼬리 쪽으로 흐르는 물결(uW)
const DEFORM = `
uniform float uC; uniform float uW; uniform float uPh;
float fDef(float x) {
  float s = 0.42 - x;
  float c = uC * ((s - 0.42) * (s - 0.42) - 0.075) * 2.6;
  float w = uW * pow(max(s + 0.08, 0.0), 1.7) * sin(uPh - s * 6.5);
  return c + w;
}`;
function deform(mat, U) {
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + DEFORM)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n{ float dd = (fDef(position.x + 0.004) - fDef(position.x - 0.004)) / 0.008; objectNormal.x -= dd * objectNormal.z; }')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.z += fDef(position.x);');
  };
  mat.customProgramCacheKey = () => 'fish-deform';
  return mat;
}
const at = (arr, N, s) => { const f = clamp(s, 0, 1) * N, i = Math.min(N - 1, Math.floor(f)); return lerp(arr[i], arr[i + 1], f - i); };
// 몸통: 고리 여러 개를 이어 붙인 관 모양. 무늬는 옆에서 비춘 그림
function bodyGeo(sp, sh) {
  const N = sh.N, H = sh.H, NR = 44, rings = [];
  const X = s => at(sh.X, N, s), TOP = s => at(sh.TOP, N, s), BOT = s => at(sh.BOT, N, s);
  const Wd = s => sh.thick(s) * (TOP(s) + BOT(s)) / 2;
  const tip = X(0) + 0.5 * H * sh.nose, NOSE = 7;
  for (let j = 0; j < NOSE; j++) { // 주둥이 (둥글게)
    const a = j / NOSE * Math.PI / 2, k = Math.sin(a);
    rings.push({ x: lerp(tip, X(0), 1 - Math.cos(a)), top: TOP(0) * k, bot: BOT(0) * k, w: Wd(0) * k, yc: sp.sturgeon ? -H * 0.08 * Math.cos(a) : 0 });
  }
  const NS = 64;
  for (let k = 0; k <= NS; k++) { const s = Math.pow(k / NS, 1.08); rings.push({ x: X(s), top: TOP(s), bot: BOT(s), w: Wd(s), yc: 0 }); }
  const e = rings[rings.length - 1];
  rings.push({ x: e.x - 0.004, top: e.top * 0.6, bot: e.bot * 0.6, w: e.w * 0.6, yc: 0 }, { x: e.x - 0.006, top: 0, bot: 0, w: 0, yc: 0 });
  const pos = [], uv = [], idx = [];
  for (const r of rings) for (let i = 0; i < NR; i++) {
    const th = i / NR * TAU, c = Math.cos(th), sn = Math.sin(th);
    const y = r.yc + (sn > 0 ? sn * r.top : sn * r.bot), z = Math.sign(c) * Math.pow(Math.abs(c), 0.78) * r.w;
    pos.push(r.x, y, z);
    uv.push((r.x * PX + CX) / TW, 1 - (CY - y * PX) / TH);
  }
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < NR; i++) {
    const a = j * NR + i, b = j * NR + (i + 1) % NR, c = a + NR, d = b + NR;
    idx.push(a, c, b, b, c, d);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
function mirrorZ(g) {
  g.applyMatrix4(new T.Matrix4().makeScale(1, 1, -1));
  const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; }
  return g;
}
let EYE_TEX = null;
function eyeTex() {
  if (EYE_TEX) return EYE_TEX;
  const c = canvas(8, 128), g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 128);
  gr.addColorStop(0, '#020202'); gr.addColorStop(0.34, '#050403'); gr.addColorStop(0.4, '#4a3410'); gr.addColorStop(0.55, '#b8913c');
  gr.addColorStop(0.75, '#a07a2e'); gr.addColorStop(0.9, '#3d2e14'); gr.addColorStop(1, '#2a2418');
  g.fillStyle = gr; g.fillRect(0, 0, 8, 128);
  return (EYE_TEX = ctex(c));
}
// 비늘 오돌토돌 (높이 그림)
function bumpTex(sp, sh) {
  const w = TW / 2, h = TH / 2, c = canvas(w, h), g = c.getContext('2d'), px = PX / 2;
  g.fillStyle = '#808080'; g.fillRect(0, 0, w, h);
  const N = sh.N, P = (s, v) => [(at(sh.X, N, s)) * px + CX / 2, CY / 2 - (v < 0 ? -v * at(sh.TOP, N, s) : -v * at(sh.BOT, N, s)) * px];
  const R = FG.mulberry32(sp.seed + 7);
  if (!sp.scaleless) {
    const big = !!sp.bigScale, st = big ? 0.034 : 0.02, r = (big ? 0.022 : 0.012) * px;
    g.lineWidth = Math.max(1, r * 0.35);
    for (let s = 0.17; s < 0.97; s += st) for (let v = -0.95; v < 0.95; v += big ? 0.22 : 0.17) {
      const [x, y] = P(s + ((Math.round(v * 10) % 2) ? st / 2 : 0), v);
      g.strokeStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.arc(x, y, r, -1.2, 1.2); g.stroke();
      g.strokeStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.arc(x - r * 0.25, y, r, -1.2, 1.2); g.stroke();
    }
  } else {
    for (let i = 0; i < 120; i++) { const [x, y] = P(R(), -1 + R() * 2); g.fillStyle = R() < 0.5 ? 'rgba(255,255,255,.06)' : 'rgba(0,0,0,.06)'; g.beginPath(); g.arc(x, y, px * (0.004 + R() * 0.01), 0, TAU); g.fill(); }
  }
  // 아가미 뚜껑 테두리, 옆줄
  g.lineWidth = px * 0.007; g.strokeStyle = 'rgba(255,255,255,.7)';
  { const gs = sp.eel ? 0.13 : 0.2, [ax, ay] = P(gs, -0.85), [bx, by] = P(gs, 0.85), [cx, cy] = P(gs + 0.06, 0); g.beginPath(); g.moveTo(ax, ay); g.quadraticCurveTo(cx, cy, bx, by); g.stroke(); }
  if (!sp.eel) { g.lineWidth = px * 0.004; g.strokeStyle = 'rgba(0,0,0,.4)'; g.beginPath(); for (let s = 0.2; s <= 0.95; s += 0.02) { const [x, y] = P(s, -0.12); s === 0.2 ? g.moveTo(x, y) : g.lineTo(x, y); } g.stroke(); }
  return ctex(c, false);
}
function pectTex(sp) {
  const c = canvas(128, 64), g = c.getContext('2d');
  g.fillStyle = sp.col.fin; g.globalAlpha = 0.6;
  g.beginPath(); g.ellipse(64, 32, 62, 30, 0, 0, TAU); g.fill();
  g.globalAlpha = 0.35; g.strokeStyle = '#1e1a10'; g.lineWidth = 1.5;
  for (let i = -5; i <= 5; i++) { g.beginPath(); g.moveTo(126, 32); g.lineTo(8, 32 + i * 5.2); g.stroke(); }
  return ctex(c);
}
function template(sp) {
  let t = tmplCache.get(sp.id);
  if (t) { tmplCache.delete(sp.id); tmplCache.set(sp.id, t); return t; }
  const sh = FG.fishShape(sp);
  // 몸 무늬
  const cc = canvas(TW, TH), g = cc.getContext('2d');
  g.translate(CX, CY); FG.drawRealFish(g, sp, PX, 0, 0, { fins: false, pect: false, eye: false, gloss: false, outline: false, bg: true, scaleK: 0.4 });
  // 지느러미 (가운데 판)
  const fc = canvas(TW / 2, TH / 2), fg = fc.getContext('2d');
  fg.scale(0.5, 0.5); fg.translate(CX, CY); FG.drawRealFish(fg, sp, PX, 0, 0, { body: false, pect: false, eye: false });
  const N = sh.N, H = sh.H;
  t = { sp, sh, refs: 0, body: bodyGeo(sp, sh), col: ctex(cc), bump: bumpTex(sp, sh), fin: ctex(fc), pect: pectTex(sp), parts: [] };
  // 지느러미 판
  const fp = new T.PlaneGeometry(TW / PX, TH / PX, 64, 2);
  fp.translate((TW / 2 - CX) / PX, (CY - TH / 2) / PX, 0);
  t.finGeo = fp;
  // 가슴지느러미 (양쪽)
  const rx = sp.sturgeon ? 0.075 : 0.05, ry = H * 0.18, sa = 0.22;
  const ax = at(sh.X, N, sa), ay = -(0.3 * at(sh.BOT, N, sa)), az = sh.thick(sa) * (at(sh.TOP, N, sa) + at(sh.BOT, N, sa)) / 2 * 0.85;
  t.pectGeo = [1, -1].map(sd => {
    const pg = new T.PlaneGeometry(rx * 2, ry * 2, 8, 2);
    pg.translate(-rx, 0, 0); pg.rotateZ(0.5); pg.rotateY(sd * 0.5); pg.translate(ax, ay, sd * az);
    return pg;
  });
  // 눈 (볼록한 유리알)
  const er = 0.029 * (sp.flathead ? 0.65 : sp.sturgeon || sp.eel ? 0.55 : 1), es = 0.075;
  const ex = at(sh.X, N, es), ey = 0.3 * at(sh.TOP, N, es), ez = sh.thick(es) * (at(sh.TOP, N, es) + at(sh.BOT, N, es)) / 2 * 0.96;
  t.eyeGeo = [1, -1].map(sd => {
    const eg = new T.SphereGeometry(er, 28, 14, 0, TAU, 0, Math.PI * 0.42);
    eg.rotateX(Math.PI / 2); eg.rotateY(0.25); eg.translate(ex, ey, ez - er * 0.72);
    return sd > 0 ? eg : mirrorZ(eg);
  });
  t.len = [Math.min(sh.X[N] - 0.25, -0.62), sh.X[0] + 0.5 * H * sh.nose];
  tmplCache.set(sp.id, t);
  // 오래 안 쓴 모형은 지움 (휴대폰 메모리 아끼기)
  for (const [k, o] of tmplCache) { if (tmplCache.size <= 7) break; if (o.refs <= 0 && o !== t) { disposeTmpl(o); tmplCache.delete(k); } }
  return t;
}
function disposeTmpl(t) {
  for (const x of [t.body, t.finGeo, ...t.pectGeo, ...t.eyeGeo, t.col, t.bump, t.fin, t.pect]) x.dispose();
}
// 물고기 한 마리 (모양 + 재질 + 움직임 값)
function makeFishInst(sp) {
  const t = template(sp); t.refs++;
  const U = { uC: { value: 0 }, uW: { value: 0 }, uPh: { value: 0 } };
  const silver = !!sp.silver, slimy = !!sp.scaleless;
  const bodyM = deform(new T.MeshPhysicalMaterial({
    map: t.col, bumpMap: t.bump, bumpScale: F3.bump, roughness: silver ? 0.34 : slimy ? 0.3 : 0.45, metalness: silver ? 0.22 : 0.02,
    clearcoat: 0.7, clearcoatRoughness: slimy ? 0.08 : 0.14, iridescence: silver ? 0.5 : 0.08, iridescenceIOR: 1.35,
    iridescenceThicknessRange: [220, 520], envMapIntensity: silver ? 0.85 : 0.6,
  }), U);
  const finM = deform(new T.MeshStandardMaterial({ map: t.fin, transparent: true, side: T.DoubleSide, depthWrite: false, roughness: 0.45, metalness: 0, alphaTest: 0.02 }), U);
  const pectM = deform(new T.MeshStandardMaterial({ map: t.pect, transparent: true, side: T.DoubleSide, depthWrite: false, roughness: 0.45 }), U);
  const eyeM = deform(new T.MeshPhysicalMaterial({ map: eyeTex(), roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.6 }), U);
  const grp = new T.Group(), fish = new T.Group();
  const body = new T.Mesh(t.body, bodyM); body.renderOrder = 0;
  const fin = new T.Mesh(t.finGeo, finM); fin.renderOrder = 2;
  fish.add(body, fin);
  for (const g of t.pectGeo) { const m = new T.Mesh(g, pectM); m.renderOrder = 3; fish.add(m); }
  for (const g of t.eyeGeo) fish.add(new T.Mesh(g, eyeM));
  // 가운데 맞춤 (주둥이~꼬리 끝)
  fish.position.x = -(t.len[0] + t.len[1]) / 2;
  grp.add(fish);
  const sh = new T.Mesh(new T.PlaneGeometry(1, 1), shadowMat()); sh.rotation.x = -Math.PI / 2; sh.renderOrder = -1;
  const inst = { sp, grp, fish, U, shadow: sh, mats: [bodyM, finM, pectM, eyeM], H: t.sh.H, half: (t.len[1] - t.len[0]) / 2,
    dispose() { for (const m of inst.mats) m.dispose(); sh.geometry.dispose(); sh.material.dispose(); t.refs--; } };
  return inst;
}
// 파닥파닥: 물 밖에서 몸을 C자로 접었다 폈다, 가끔 크게 튐
function flop(inst, t, k = 1) {
  const sp = inst.sp, slow = sp.eel ? 0.6 : 1;
  const burst = 0.55 + 0.45 * Math.pow(Math.sin(t * 0.83 + inst.seed), 2);
  const f = 2.3 * slow + (inst.seed % 1) * 0.4;
  const ph = t * f * TAU;
  inst.U.uC.value = (sp.eel ? 0.55 : 0.26) * k * Math.sin(ph) * burst;
  inst.U.uW.value = (sp.eel ? 0.12 : 0.07) * k * (0.6 + 0.4 * burst);
  inst.U.uPh.value = t * (sp.eel ? 7 : 13);
  const hop = Math.abs(Math.sin(ph / 2)) * burst;
  inst.hop = hop;
  inst.fish.rotation.x = Math.sin(ph * 0.5 + 0.7) * 0.22 * k * burst; // 몸이 옆으로 기울었다 돌아옴
  inst.fish.rotation.z = Math.sin(ph * 0.5) * 0.06 * k;
  return hop;
}

// ---------- 잡았을 때 정보창 ----------
const card = { sc: new T.Scene(), cam: new T.PerspectiveCamera(26, 2, 0.05, 50), inst: null, f: null };
stageLights(card.sc);
F3.drawCard = (cv, f, t) => {
  if (!F3.ok) return false;
  try {
    if (card.f !== f) {
      if (card.inst) { card.sc.remove(card.inst.grp, card.inst.shadow); card.inst.dispose(); }
      card.inst = makeFishInst(f.sp); card.inst.seed = Math.random() * 10; card.f = f;
      card.sc.add(card.inst.grp, card.inst.shadow);
    }
    const I = card.inst, w = cv.width, h = cv.height, asp = w / h;
    const hop = flop(I, t, 1);
    I.grp.rotation.y = Math.PI - F3.yaw + Math.sin(t * 0.7) * 0.16; // 머리가 왼쪽, 살짝 비스듬히
    I.grp.position.y = hop * 0.035;
    const fl = -0.1 - I.H * 1.1;
    I.shadow.position.set(0, fl, 0); I.shadow.scale.set(1.05 - hop * 0.2, 0.32, 1);
    // 화면에 꽉 차게
    const cam = card.cam; cam.aspect = asp; cam.fov = 24; cam.updateProjectionMatrix();
    const half = Math.tan(cam.fov * Math.PI / 360), need = Math.max(0.6 / (half * asp), (I.H * 1.35 + 0.13) / half);
    cam.position.set(0.05, need * 0.18, need); cam.lookAt(0, -0.03, 0);
    renderTo(cv, card.sc, cam);
    return true;
  } catch (e) { console.error(e); F3.ok = false; return false; }
};
F3._tmpl = sp => template(sp);
F3.clearCard = () => { if (card.inst) { card.sc.remove(card.inst.grp, card.inst.shadow); card.inst.dispose(); card.inst = null; card.f = null; } };

// ---------- 정산/결과 화면: 줄지어 지나가는 물고기 ----------
// items: { key, sp, len(px), x, y(px, 몸 가운데), tt }
const par = { sc: new T.Scene(), cam: new T.PerspectiveCamera(22, 2, 1, 20000), map: new Map() };
stageLights(par.sc);
F3.drawParade = (cv, d, items) => {
  if (!F3.ok) return false;
  try {
    const w = cv.width / d, h = cv.height / d, cam = par.cam;
    const D = (h / 2) / Math.tan(cam.fov * Math.PI / 360);
    cam.aspect = w / h; cam.near = D * 0.3; cam.far = D * 3; cam.updateProjectionMatrix();
    cam.position.set(w / 2, -h / 2, D); cam.lookAt(w / 2, -h / 2, 0);
    const seen = new Set();
    for (const it of items) {
      let I = par.map.get(it.key);
      if (!I) { I = makeFishInst(it.sp); I.seed = Math.random() * 10; par.map.set(it.key, I); par.sc.add(I.grp, I.shadow); }
      seen.add(it.key);
      I.grp.visible = I.shadow.visible = true;
      const hop = flop(I, it.tt, 0.85);
      I.grp.scale.setScalar(it.len);
      I.grp.rotation.y = -0.42 + Math.sin(it.tt * 0.9) * 0.12;
      I.grp.position.set(it.x, -it.y + hop * it.len * 0.05, 0);
      I.shadow.scale.set(it.len * (1 - hop * 0.15), it.len * 0.3, 1);
      I.shadow.position.set(it.x, -it.y - it.len * (0.16 + I.H), 0);
    }
    for (const [k, I] of par.map) if (!seen.has(k)) { I.grp.visible = I.shadow.visible = false; }
    renderTo(cv, par.sc, cam);
    return true;
  } catch (e) { console.error(e); F3.ok = false; return false; }
};
F3.clearParade = () => { for (const I of par.map.values()) { par.sc.remove(I.grp, I.shadow); I.dispose(); } par.map.clear(); };

// ---------- 상점: 낚싯대 3D ----------
function noiseTex(w, h, draw, rep, srgb = true) {
  const c = canvas(w, h), g = c.getContext('2d'); draw(g, w, h);
  const t = ctex(c, srgb); t.wrapS = t.wrapT = T.RepeatWrapping; if (rep) t.repeat.set(rep[0], rep[1]); return t;
}
const rnd = FG.mulberry32(12345);
const TX = {};
function texs() {
  if (TX.cork) return TX;
  TX.cork = noiseTex(128, 128, (g, w, h) => {
    g.fillStyle = '#c49a64'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) { g.fillStyle = rnd() < 0.6 ? `rgba(90,55,25,${0.2 + rnd() * 0.4})` : `rgba(240,210,160,${0.2 + rnd() * 0.3})`; g.beginPath(); g.ellipse(rnd() * w, rnd() * h, 0.5 + rnd() * 2.5, 0.5 + rnd() * 1.5, rnd() * 3, 0, TAU); g.fill(); }
  }, [2, 3]);
  TX.eva = noiseTex(64, 64, (g, w, h) => { g.fillStyle = '#1d1f21'; g.fillRect(0, 0, w, h); for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(255,255,255,${rnd() * 0.06})`; g.fillRect(rnd() * w, rnd() * h, 1, 1); } }, [3, 6]);
  TX.carbon = noiseTex(32, 32, (g, w, h) => {
    for (let y = 0; y < h; y += 4) for (let x = 0; x < w; x += 4) { const k = ((x + y) / 4) % 4 < 2; g.fillStyle = k ? '#2a2c30' : '#141518'; g.fillRect(x, y, 4, 4); g.fillStyle = k ? 'rgba(255,255,255,.08)' : 'rgba(255,255,255,.03)'; g.fillRect(x, y, 4, 1); }
  }, [6, 160]);
  TX.bamboo = noiseTex(64, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, '#b88d48'); gr.addColorStop(0.5, '#dcb56c'); gr.addColorStop(1, '#b88d48');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) { g.strokeStyle = `rgba(110,70,25,${rnd() * 0.25})`; g.lineWidth = 0.5 + rnd(); const x = rnd() * w; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + rnd() * 2 - 1, h); g.stroke(); }
    for (let i = 0; i < 25; i++) { g.fillStyle = `rgba(90,60,20,${rnd() * 0.25})`; g.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 6, 1 + rnd() * 3); }
  }, [1, 3]);
  TX.cord = noiseTex(64, 64, (g, w, h) => {
    g.fillStyle = '#3a2a1a'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 4) { g.fillStyle = 'rgba(255,220,170,.18)'; g.fillRect(0, y, w, 1.4); g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(0, y + 3, w, 1); }
  }, [2, 14]);
  TX.burl = noiseTex(256, 256, (g, w, h) => {
    g.fillStyle = '#6a3f1c'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 120; i++) { const x = rnd() * w, y = rnd() * h, r = 4 + rnd() * 26; g.strokeStyle = `rgba(${rnd() < 0.5 ? '40,20,8' : '170,110,55'},${0.2 + rnd() * 0.35})`; g.lineWidth = 1 + rnd() * 2; g.beginPath(); g.ellipse(x, y, r, r * (0.4 + rnd() * 0.6), rnd() * 3, 0, TAU); g.stroke(); }
    for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(30,14,5,.5)'; g.beginPath(); g.arc(rnd() * w, rnd() * h, 1 + rnd() * 2.5, 0, TAU); g.fill(); }
  }, [1, 2]);
  TX.line = noiseTex(16, 64, (g, w, h) => { for (let y = 0; y < h; y += 2) { g.fillStyle = y % 4 ? '#d7e8ee' : '#9fb8c2'; g.fillRect(0, y, w, 2); } }, [8, 6]);
  TX.thread = noiseTex(16, 64, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 3) { g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, y, w, 1); } }, [6, 4], false);
  return TX;
}
const M = {
  phys: o => new T.MeshPhysicalMaterial(Object.assign({ roughness: 0.35, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.08, envMapIntensity: 0.75 }, o)),
  metal: (c, r = 0.22) => new T.MeshStandardMaterial({ color: c, metalness: 1, roughness: r }),
};
function cyl(grp, r0, r1, y0, y1, mat, seg = 28) {
  const g = new T.CylinderGeometry(r1, r0, y1 - y0, seg, 1); g.translate(0, (y0 + y1) / 2, 0);
  const m = new T.Mesh(g, mat); grp.add(m); return m;
}
function ring(grp, r, tube, y, mat, x = 0, z = 0, ax = 'y') {
  const g = new T.TorusGeometry(r, tube, 10, 36);
  if (ax === 'y') g.rotateX(Math.PI / 2);
  const m = new T.Mesh(g, mat); m.position.set(x, y, z); grp.add(m); return m;
}
// 낚싯대 몸통 (끝으로 갈수록 가늘게), 이음매 마다 고리
function blank(grp, y0, y1, r0, r1, mat, joints, jointMat) {
  const segs = joints ? joints.length + 1 : 1, pts = [y0, ...(joints || []), y1];
  const rAt = y => lerp(r0, r1, Math.pow((y - y0) / (y1 - y0), 0.85));
  for (let i = 0; i < segs; i++) {
    const a = pts[i], b = pts[i + 1], step = joints ? 0.0012 : 0;
    cyl(grp, rAt(a), rAt(b) - step, a, b, mat, 20);
    if (joints && i > 0 && jointMat) cyl(grp, rAt(a) + 0.0016, rAt(a) + 0.0012, a - 0.012, a + 0.006, jointMat, 20);
  }
  return rAt;
}
// 두 점을 잇는 가는 막대 (가이드 다리 등)
function seg(grp, x0, y0, x1, y1, r, mat) {
  const d = Math.hypot(x1 - x0, y1 - y0), g = new T.CylinderGeometry(r, r, d, 6);
  const m = new T.Mesh(g, mat); m.position.set((x0 + x1) / 2, (y0 + y1) / 2, 0);
  m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), new T.Vector3((x1 - x0) / d, (y1 - y0) / d, 0)); grp.add(m); return m;
}
// 가이드 (줄이 지나가는 고리): 금속 테 + 안쪽 세라믹 링 + 두 다리, 다리는 실로 감아 붙임 — 낚싯대 아래쪽(-x)
function guides(grp, rAt, list, mat, wrapMat, line) {
  const ins = M.phys({ color: 0x24262a, metalness: 0.5, roughness: 0.1, clearcoat: 1, clearcoatRoughness: 0.02 });
  for (const [y, rg] of list) {
    const br = rAt(y), off = br + 0.004 + rg * 1.15, tb = Math.max(0.0011, rg * 0.12);
    ring(grp, rg, tb, y, mat, -off, 0);
    ring(grp, rg * 0.8, tb * 0.9, y, ins, -off, 0);
    const big = rg > 0.012, lr = Math.max(0.0009, rg * 0.07);
    seg(grp, -off + rg * 0.9, y - rg * 0.15, -br * 0.9, y - rg * (big ? 1.6 : 2.2), lr, mat);
    if (big) seg(grp, -off + rg * 0.9, y + rg * 0.15, -br * 0.9, y + rg * 1.6, lr, mat);
    if (wrapMat) {
      const ws = big ? [y - rg * 1.6, y + rg * 1.6] : [y - rg * 2.2];
      for (const w of ws) cyl(grp, rAt(w) + 0.0011, rAt(w) + 0.001, w - 0.012, w + 0.012, wrapMat, 16);
    }
    if (line) line.push([-off + rg * 0.1, y]);
  }
}
// 스피닝 릴: 몸통, 다리, 로터, 스풀(감긴 줄), 드랙 손잡이, 베일과 라인 롤러, 돌아가는 손잡이
function reel(grp, y, body, accent, spoolM) {
  const r = new T.Group(); r.position.set(-0.016, y, 0); r.scale.set(1 / ROD_K, 1, 1 / ROD_K); r.userData.rigid = true; grp.add(r);
  const T_ = texs(), chrome = M.metal(0xe4e6e8, 0.12);
  const foot = new T.Mesh(new T.BoxGeometry(0.007, 0.075, 0.013), body); r.add(foot);
  const stem = new T.Mesh(new T.CylinderGeometry(0.006, 0.009, 0.06, 12), body); stem.rotation.z = Math.PI / 2 + 0.25; stem.position.set(-0.035, -0.006, 0); r.add(stem);
  const hb = new T.Mesh(new T.SphereGeometry(0.045, 32, 22), body); hb.scale.set(0.9, 1.15, 0.72); hb.position.set(-0.1, -0.01, 0); r.add(hb);
  const plate = new T.Mesh(new T.CylinderGeometry(0.036, 0.038, 0.01, 32), accent); plate.rotation.x = Math.PI / 2; plate.position.set(-0.1, -0.012, 0.032); r.add(plate);
  const cap = new T.Mesh(new T.CylinderGeometry(0.012, 0.014, 0.012, 20), chrome); cap.rotation.x = Math.PI / 2; cap.position.set(-0.1, -0.012, -0.034); r.add(cap);
  // 손잡이 (z축으로 돎)
  const hg = new T.Group(); hg.position.set(-0.1, -0.012, 0.037); r.add(hg); r.userData.handle = hg;
  const sh = new T.Mesh(new T.CylinderGeometry(0.0045, 0.0045, 0.02, 10), accent); sh.rotation.x = Math.PI / 2; sh.position.z = 0.01; hg.add(sh);
  const arm = new T.Mesh(new T.BoxGeometry(0.011, 0.07, 0.005), accent); arm.position.set(0, -0.032, 0.021); hg.add(arm);
  const ks = new T.Mesh(new T.CylinderGeometry(0.0025, 0.0025, 0.012, 8), chrome); ks.rotation.x = Math.PI / 2; ks.position.set(0, -0.064, 0.028); hg.add(ks);
  const knob = new T.Mesh(new T.CylinderGeometry(0.009, 0.011, 0.026, 18), body); knob.rotation.x = Math.PI / 2; knob.position.set(0, -0.064, 0.045); hg.add(knob);
  // 로터, 스풀, 줄, 드랙
  cyl(r, 0.04, 0.034, 0.035, 0.07, body).position.x = -0.1;
  cyl(r, 0.031, 0.031, 0.07, 0.1, spoolM).position.x = -0.1;
  cyl(r, 0.036, 0.034, 0.1, 0.108, accent).position.x = -0.1;
  cyl(r, 0.0325, 0.0325, 0.074, 0.098, M.phys({ map: T_.line, roughness: 0.3, clearcoat: 0.3 })).position.x = -0.1;
  cyl(r, 0.017, 0.015, 0.108, 0.125, accent).position.x = -0.1;
  const dk = cyl(r, 0.0155, 0.0155, 0.112, 0.122, M.phys({ color: 0x0c0c0e, roughness: 0.6, clearcoat: 0 }), 12); dk.position.x = -0.1;
  // 베일 (반원 철사) + 라인 롤러
  const bail = new T.Mesh(new T.TorusGeometry(0.041, 0.0022, 8, 40, Math.PI), chrome);
  bail.rotation.x = Math.PI / 2; bail.rotation.z = 0.3; bail.position.set(-0.1, 0.066, 0); r.add(bail);
  const roll = new T.Mesh(new T.CylinderGeometry(0.0045, 0.0045, 0.01, 12), chrome); roll.position.set(-0.1 + 0.041 * Math.cos(0.3), 0.066, -0.041 * Math.sin(0.3)); r.add(roll);
  return r;
}
const ROD_K = 1.7;
// 낚싯대 모형: 아래(손잡이 끝)가 y=0, 끝이 y≈2. meta = 끝 높이, 줄이 지나는 길(릴 → 가이드 → 끝)
function buildRodModel(i) {
  const T_ = texs(), grp = new T.Group(), meta = { tipY: 2, line: [], reel: null };
  const gold = M.metal(0xd8aa48, 0.2), chrome = M.metal(0xdcdfe3, 0.1), gun = M.metal(0x3b3f45, 0.32);
  switch (i) {
    case 0: { // 대나무
      const bm = M.phys({ map: T_.bamboo, roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.3 });
      cyl(grp, 0.025, 0.025, 0, 0.3, M.phys({ map: T_.cord, roughness: 0.85, clearcoat: 0 }));
      cyl(grp, 0.027, 0.027, -0.012, 0.004, M.phys({ color: 0x2a1c10, roughness: 0.6 }));
      const rAt = blank(grp, 0.3, 1.92, 0.024, 0.0045, bm);
      const node = M.phys({ color: 0x8a6428, roughness: 0.5, clearcoat: 0.3 });
      for (let y = 0.36; y < 1.86; y += 0.19) ring(grp, rAt(y) + 0.0005, Math.max(0.0012, rAt(y) * 0.16), y, node);
      cyl(grp, 0.0015, 0.001, 1.92, 1.99, M.phys({ color: 0xd8382e, roughness: 0.6, clearcoat: 0 }), 8);
      meta.tipY = 1.99;
      break;
    }
    case 1: { // 글라스 민장대
      const gm = M.phys({ color: 0x2f7a5c, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.04 });
      cyl(grp, 0.023, 0.022, 0, 0.32, M.phys({ map: T_.eva, roughness: 0.9, clearcoat: 0 }));
      cyl(grp, 0.024, 0.024, -0.016, 0.004, chrome);
      cyl(grp, 0.021, 0.02, 0.32, 0.345, chrome);
      blank(grp, 0.33, 1.95, 0.019, 0.0035, gm, [0.75, 1.15, 1.55], chrome);
      cyl(grp, 0.0016, 0.001, 1.95, 2.02, M.phys({ color: 0xf2c230, roughness: 0.6, clearcoat: 0 }), 8);
      meta.tipY = 2.02;
      break;
    }
    case 2: { // 카본 계류대
      const cm = M.phys({ map: T_.carbon, roughness: 0.3, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.03 });
      cyl(grp, 0.023, 0.022, 0, 0.3, M.phys({ map: T_.cork, roughness: 0.85, clearcoat: 0 }));
      cyl(grp, 0.024, 0.024, -0.016, 0.004, gold);
      cyl(grp, 0.0225, 0.019, 0.3, 0.33, gold);
      blank(grp, 0.32, 1.96, 0.0175, 0.003, cm, [0.74, 1.13, 1.52], gold);
      cyl(grp, 0.0016, 0.001, 1.96, 2.03, M.phys({ color: 0xff6a2a, roughness: 0.6, clearcoat: 0 }), 8);
      meta.tipY = 2.03;
      break;
    }
    case 3: case 4: { // 스피닝 루어 세트 / 고탄성 카본 루어 세트
      const prem = i === 4;
      const paint = prem ? M.phys({ color: 0x6e1422, metalness: 0.45, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.02 })
        : M.phys({ color: 0x1f4f8e, metalness: 0.4, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.05 });
      const gm = prem ? gold : chrome;
      const grip = prem ? M.phys({ map: T_.eva, roughness: 0.85, clearcoat: 0 }) : M.phys({ map: T_.cork, roughness: 0.85, clearcoat: 0 });
      cyl(grp, 0.022, 0.021, 0, 0.11, grip);
      cyl(grp, 0.023, 0.023, -0.012, 0.004, prem ? gold : gun);
      // 릴 시트 (릴 다리를 조이는 나사)
      cyl(grp, 0.017, 0.017, 0.11, 0.25, prem ? M.phys({ map: T_.carbon, roughness: 0.3, clearcoat: 1 }) : gun);
      cyl(grp, 0.019, 0.018, 0.11, 0.135, gm); cyl(grp, 0.018, 0.019, 0.225, 0.25, gm);
      for (let k = 0; k < 6; k++) ring(grp, 0.0186, 0.0011, 0.115 + k * 0.0035, gm);
      cyl(grp, 0.021, 0.017, 0.25, 0.37, grip);
      cyl(grp, 0.0175, 0.0165, 0.37, 0.385, gm);
      const rAt = blank(grp, 0.38, 2.0, 0.0155, 0.0026, paint);
      const wrap = M.phys({ map: T_.thread, color: prem ? 0xd8aa48 : 0x10161e, roughness: 0.4, clearcoat: 1 });
      cyl(grp, 0.0158, 0.0154, 0.385, 0.42, wrap); // 훅 키퍼 자리 장식 실
      meta.line.push([-0.016 - 0.1 / ROD_K + 0.034 / ROD_K, 0.18 + 0.09]);
      guides(grp, rAt, [[0.62, 0.03], [0.9, 0.021], [1.15, 0.014], [1.36, 0.01], [1.55, 0.008], [1.72, 0.007], [1.86, 0.006]], gm, wrap, meta.line);
      ring(grp, 0.004, 0.0012, 2.0, gm, -0.003, 0);
      cyl(grp, 0.003, 0.0028, 1.985, 2.0, gm, 10);
      meta.tipY = 2.0;
      meta.reel = reel(grp, 0.18, prem ? M.phys({ color: 0x15161a, metalness: 0.6, roughness: 0.25, clearcoat: 1 }) : M.metal(0xb9c0c8, 0.25),
        prem ? gold : M.phys({ color: 0x14161a, roughness: 0.4, clearcoat: 1 }), prem ? M.metal(0xc99a3a, 0.18) : M.metal(0x8b949e, 0.2));
      break;
    }
    default: { // 수제 명품 계류대
      const lac = M.phys({ color: 0x3a1608, roughness: 0.18, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.01 });
      cyl(grp, 0.025, 0.023, 0, 0.34, M.phys({ map: T_.burl, roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.03 }));
      cyl(grp, 0.026, 0.026, -0.02, 0.004, gold);
      cyl(grp, 0.0235, 0.02, 0.34, 0.37, gold);
      const rAt = blank(grp, 0.36, 1.97, 0.018, 0.0032, lac, [0.76, 1.16, 1.56], gold);
      const silk = M.phys({ map: T_.thread, color: 0xa3121c, roughness: 0.45, clearcoat: 1 });
      for (const y of [0.76, 1.16, 1.56]) { cyl(grp, rAt(y) + 0.0022, rAt(y) + 0.0018, y + 0.008, y + 0.045, silk, 18); cyl(grp, rAt(y) + 0.0024, rAt(y) + 0.0024, y + 0.045, y + 0.05, gold, 18); }
      cyl(grp, 0.0215, 0.02, 0.37, 0.42, silk);
      cyl(grp, 0.0016, 0.001, 1.97, 2.04, M.phys({ color: 0xe8c040, roughness: 0.4 }), 8);
      meta.tipY = 2.04;
      break;
    }
  }
  meta.line.push([0, meta.tipY]);
  return { grp, meta };
}
function buildRod(i) {
  const { grp } = buildRodModel(i);
  grp.scale.set(ROD_K, 1, ROD_K); // 화면에서 잘 보이게 조금 굵게
  grp.position.y = -2 * 0.46; // 가운데를 축으로
  const outer = new T.Group(), spin = new T.Group();
  spin.add(grp); outer.add(spin);
  return { outer, spin };
}
const rodV = { sc: new T.Scene(), cam: new T.PerspectiveCamera(30, 1.4, 0.05, 50), rods: [], cur: -1, ang: 0, vel: 0.7, drag: null };
stageLights(rodV.sc);
F3.drawRod = (cv, i, dt) => {
  if (!F3.ok) return false;
  try {
    if (!rodV.rods[i]) rodV.rods[i] = buildRod(i);
    for (const [k, r] of rodV.rods.entries()) if (r) { if (k === i && r.outer.parent !== rodV.sc) rodV.sc.add(r.outer); if (k !== i && r.outer.parent) rodV.sc.remove(r.outer); }
    if (rodV.cur !== i) { rodV.cur = i; rodV.vel = 3.2; }
    const R = rodV.rods[i];
    if (!rodV.drag) { rodV.vel = lerp(rodV.vel, 0.75, Math.min(1, dt * 1.5)); rodV.ang += rodV.vel * dt; }
    R.spin.rotation.y = rodV.ang;
    R.outer.rotation.set(0.0, 0, -1.0);
    R.outer.rotation.x = -0.35 + Math.sin(rodV.ang * 0.4) * 0.05;
    R.outer.position.set(0, 0, 0);
    const cam = rodV.cam, asp = cv.width / cv.height; cam.aspect = asp; cam.updateProjectionMatrix();
    const half = Math.tan(cam.fov * Math.PI / 360), need = Math.max(1.0 / (half * asp), 0.56 / half);
    cam.position.set(-0.08, 0.1, need); cam.lookAt(-0.08, -0.02, 0);
    renderTo(cv, rodV.sc, cam);
    return true;
  } catch (e) { console.error(e); F3.ok = false; return false; }
};
// 손가락/마우스로 돌려 보기
F3.rodDrag = (dx, end) => {
  if (end) { rodV.drag = null; return; }
  rodV.drag = true; rodV.ang += dx * 0.012; rodV.vel = clamp(dx * 0.6, -6, 6);
};

// ---------- 게임 화면: 손에 든 낚싯대 + 끌어올린 물고기 (물 그림 위에 겹친 3D 층) ----------
// 게임 세계 (X 오른쪽, Y 가까운 쪽, Z 위) → three (x, y 위, z 가까운 쪽)
const GAME_TH = 1.7; // 게임 화면에서는 손에 든 느낌이 나게 굵게
const g2t = (X, Y, Z) => new T.Vector3(X, Z, Y);
const t2g = v => ({ X: v.x, Y: v.z, Z: v.y });
// 낚싯대 휨: 끝으로 갈수록 많이 휨 (각도 = uB × (s/L)^2.5)
const BEND = `
uniform float uB; uniform vec2 uD; uniform float uL;
float rbA(float s) { float m = clamp(s / uL, 0.0, 1.2); return uB * m * m * sqrt(m); }
vec2 rbP(float s) {
  if (s <= 0.0) return vec2(0.0, s);
  vec2 p = vec2(0.0); float ds = s / 10.0;
  for (int i = 0; i < 10; i++) { float ph = rbA((float(i) + 0.5) * ds); p += vec2(sin(ph), cos(ph)) * ds; }
  return p;
}`;
function bendMat(mat, U) {
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + BEND)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
{ float ph = rbA(position.y), c = cos(ph), s = sin(ph); float nd = dot(objectNormal.xz, uD), ny = objectNormal.y;
  vec2 pp = objectNormal.xz - nd * uD; float d2 = nd * c + ny * s; objectNormal = vec3(pp.x + d2 * uD.x, ny * c - nd * s, pp.y + d2 * uD.y); }`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
{ float ph = rbA(position.y), c = cos(ph), s = sin(ph); vec2 P = rbP(position.y); float od = dot(position.xz, uD);
  vec2 pp = position.xz - od * uD; float dd = P.x + od * c; transformed = vec3(pp.x + dd * uD.x, P.y - od * s, pp.y + dd * uD.y); }`);
  };
  mat.customProgramCacheKey = () => 'rod-bend';
}
const rbA = (s, B, L) => B * Math.pow(clamp(s / L, 0, 1.2), 2.5);
function rbPt(x, y, B, D, L, out) { // 낚싯대 안의 점 (z=0) → 휜 뒤 위치
  let px = 0, py = y;
  if (y > 0) { py = 0; const n = 24, ds = y / n; for (let i = 0; i < n; i++) { const ph = rbA((i + 0.5) * ds, B, L); px += Math.sin(ph) * ds; py += Math.cos(ph) * ds; } }
  const ph = rbA(y, B, L), c = Math.cos(ph), s = Math.sin(ph), od = x * D.x, dd = px + od * c;
  return out.set(x - od * D.x + dd * D.x, py - od * s, -od * D.y + dd * D.y);
}
function gameRod(i) {
  const { grp, meta } = buildRodModel(i), TH = GAME_TH;
  grp.scale.set(ROD_K * TH, 1, ROD_K * TH); grp.updateMatrixWorld(true);
  const root = new T.Group(), body = new T.Group(), U = { uB: { value: 0 }, uD: { value: new T.Vector2(-1, 0) }, uL: { value: meta.tipY } };
  root.add(body);
  const rigid = [], meshes = [], mats = new Set();
  const inRigid = o => { for (let p = o; p; p = p.parent) if (p.userData.rigid) return true; return false; };
  grp.traverse(o => { if (o.userData.rigid) rigid.push(o); else if (o.isMesh && !inRigid(o)) meshes.push(o); });
  // 모양을 낚싯대 좌표로 굳힘 → 꼭짓점마다 휨 계산
  for (const m of meshes) { const g = m.geometry.clone(); g.applyMatrix4(m.matrixWorld); m.geometry.dispose(); body.add(new T.Mesh(g, m.material)); mats.add(m.material); }
  for (const mt of mats) bendMat(mt, U);
  { const all = new Set(); root.traverse(o => { if (o.material) all.add(o.material); }); for (const mt of all) if (mt.envMapIntensity != null) mt.envMapIntensity *= 0.55; }
  for (const r of rigid) { r.matrixWorld.decompose(r.position, r.quaternion, r.scale); r.scale.setScalar(TH); r.removeFromParent(); root.add(r); }
  const R = { root, U, meta, handle: meta.reel ? meta.reel.userData.handle : null, line: null, mats };
  if (meta.line.length > 1) {
    const lg = new T.BufferGeometry(); lg.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(meta.line.length * 3), 3));
    R.line = new T.Line(lg, new T.LineBasicMaterial({ color: 0xeef3ee, transparent: true, opacity: 0.85, toneMapped: false }));
    R.line.frustumCulled = false; root.add(R.line);
  }
  root.traverse(o => { if (o.isMesh) o.frustumCulled = false; });
  return R;
}
function disposeObj(o) {
  o.traverse(c => { if (c.geometry) c.geometry.dispose(); if (c.material) c.material.dispose(); });
}

// ---------- 찌, 낚싯줄, 던질 곳 표시 (게임 화면 3D) ----------
const WATER = new T.Plane(new T.Vector3(0, 1, 0), 0); // 물 아래는 안 보이게 자름
// 찌: 위에서부터 빨강 꼭지, 검은 띠, 노랑, 흰 몸통, 아래 다리. 원점 = 가만히 떠 있을 때 물 높이, 꼭지 끝 = +FLOAT_TOP
const FLOAT_TOP = 0.0185;
function buildFloat() {
  const g = new T.Group();
  const paint = (c, e = 0) => new T.MeshPhysicalMaterial({ color: c, emissive: c, emissiveIntensity: e, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.08, clippingPlanes: [WATER] });
  const part = (geo, mat, y) => { const m = new T.Mesh(geo, mat); m.position.y = y; g.add(m); return m; };
  const ar = 0.0017;
  part(new T.CylinderGeometry(ar * 0.7, ar, 0.0099, 14), paint(0xff3d14, 0.35), 0.0136);
  part(new T.SphereGeometry(ar * 0.7, 12, 8, 0, TAU, 0, Math.PI / 2), paint(0xff3d14, 0.35), 0.0185);
  part(new T.CylinderGeometry(ar, ar, 0.0028, 14), paint(0x111111), 0.00725);
  part(new T.CylinderGeometry(ar, ar, 0.0078, 14), paint(0xffd23a, 0.15), 0.0020);
  const body = part(new T.SphereGeometry(0.0045, 24, 16), paint(0xf6f6f0), -0.0128); body.scale.set(1, 2.45, 1);
  part(new T.CylinderGeometry(0.0007, 0.0009, 0.009, 8), paint(0x3a3a36), -0.0275);
  g.traverse(o => { if (o.isMesh) o.frustumCulled = false; });
  return g;
}
// 낚싯줄: 화면에서 일정한 굵기의 띠 (카메라를 향함)
const LN = 28;
function buildLine() {
  const geo = new T.BufferGeometry(), idx = [];
  geo.setAttribute('position', new T.Float32BufferAttribute(new Float32Array((LN + 1) * 6), 3));
  for (let i = 0; i < LN; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  geo.setIndex(idx);
  const m = new T.Mesh(geo, new T.MeshBasicMaterial({ color: 0xeef2ea, transparent: true, opacity: 0.85, side: T.DoubleSide, depthWrite: false, toneMapped: false }));
  m.frustumCulled = false; m.renderOrder = 5;
  return m;
}
const _a = new T.Vector3(), _b = new T.Vector3(), _c = new T.Vector3(), _t = new T.Vector3(), _s = new T.Vector3(), _fw = new T.Vector3();
const linePts = Array.from({ length: LN + 1 }, () => new T.Vector3());
function setLine(m, A, B, sag, px, cam, H, fn) {
  _c.addVectors(A, B).multiplyScalar(0.5); _c.y -= sag * 2; // 2차 곡선의 조절점 (가운데가 sag 만큼 처짐)
  for (let i = 0; i <= LN; i++) {
    const u = i / LN, a = (1 - u) * (1 - u), b = 2 * (1 - u) * u, c = u * u;
    linePts[i].set(a * A.x + b * _c.x + c * B.x, a * A.y + b * _c.y + c * B.y, a * A.z + b * _c.z + c * B.z);
  }
  cam.getWorldDirection(_fw);
  const pa = m.geometry.attributes.position;
  for (let i = 0; i <= LN; i++) {
    const P = linePts[i];
    _t.subVectors(linePts[Math.min(LN, i + 1)], linePts[Math.max(0, i - 1)]);
    _a.subVectors(P, cam.position);
    const zc = Math.max(0.02, _a.dot(_fw)), w = px * zc / (H * fn) / 2;
    _s.crossVectors(_t, _a).normalize().multiplyScalar(w);
    pa.setXYZ(i * 2, P.x + _s.x, P.y + _s.y, P.z + _s.z); pa.setXYZ(i * 2 + 1, P.x - _s.x, P.y - _s.y, P.z - _s.z);
  }
  pa.needsUpdate = true;
}
// 던질 곳 표시: 물 위 동그라미 + 날아갈 길 (점선)
function buildAim() {
  const g = new T.Group();
  const mat = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false, side: T.DoubleSide });
  const ring = new T.Mesh(new T.RingGeometry(0.78, 1, 48).rotateX(-Math.PI / 2), mat); ring.renderOrder = 4;
  const ring2 = new T.Mesh(new T.RingGeometry(0.42, 0.52, 40).rotateX(-Math.PI / 2), mat); ring2.renderOrder = 4;
  const dot = new T.Mesh(new T.CircleGeometry(0.14, 20).rotateX(-Math.PI / 2), mat); dot.renderOrder = 4;
  const mark = new T.Group(); mark.add(ring, ring2, dot); g.add(mark);
  const dg = new T.SphereGeometry(1, 10, 8), dots = [];
  for (let i = 0; i < 18; i++) { const d = new T.Mesh(dg, mat); d.renderOrder = 4; g.add(d); dots.push(d); }
  g.traverse(o => { if (o.isMesh) o.frustumCulled = false; });
  return { g, mark, ring, ring2, mat, dots };
}
const GM = { r: null, sc: null, cam: null, rodI: -1, rod: null, fish: null, fkey: null, piv: null, lost: false };
const _v = new T.Vector3(), _m = new T.Matrix4(), UP = new T.Vector3(0, 1, 0);
F3.gameInit = cv => {
  if (GM.r) return true;
  if (!F3.ok) return false;
  try {
    const r = new T.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, powerPreference: 'default' });
    r.outputEncoding = T.sRGBEncoding; r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.05; r.setClearColor(0, 0);
    cv.addEventListener('webglcontextlost', e => { e.preventDefault(); GM.lost = true; });
    const sc = new T.Scene(); sc.environment = env(r);
    const L = FG.LIGHT, sun = new T.DirectionalLight(0xfff0da, 1.35); sun.position.set(L[0], L[2], L[1]); sc.add(sun);
    const sky = new T.DirectionalLight(0xbcdcff, 0.45); sky.position.set(0.6, 0.5, -0.8); sc.add(sky);
    sc.add(new T.HemisphereLight(0xdcecff, 0x46553a, 0.5));
    r.localClippingEnabled = true;
    const flt = buildFloat(), line = buildLine(), aim = buildAim();
    sc.add(flt, line, aim.g);
    Object.assign(GM, { r, sc, cam: new T.PerspectiveCamera(50, 1, 0.01, 20), flt, line, aim });
    return true;
  } catch (e) { console.warn('게임 3D 층을 쓸 수 없어요', e); return false; }
};
// o = { W, H, pr, cam: {X,Y,Z,pitch,fn}, rod: {i, base, tip, bend:[X,Y,Z], reel, roll} | null, fish: {key, sp, mouth, len, spin, swing, t} | null }
// 돌려줌: { tip (휜 낚싯대 끝, 게임 좌표), spine: [밑→끝 점들] }
F3.gameFrame = o => {
  if (!GM.r || GM.lost) return null;
  try {
    const r = GM.r, c = o.cam, cam = GM.cam;
    if (r.getPixelRatio() !== o.pr) r.setPixelRatio(o.pr);
    r.getSize(v2); if (v2.x !== o.W || v2.y !== o.H) r.setSize(o.W, o.H, false);
    cam.fov = 2 * Math.atan(0.5 / c.fn) * 180 / Math.PI; cam.aspect = o.W / o.H; cam.updateProjectionMatrix();
    const sp = Math.sin(c.pitch), cp = Math.cos(c.pitch);
    cam.position.set(c.X, c.Z, c.Y); cam.up.set(0, cp, -sp); cam.lookAt(c.X, c.Z - sp, c.Y - cp);
    let out = null;
    // 낚싯대
    if (o.rod) {
      if (GM.rodI !== o.rod.i) {
        if (GM.rod) { GM.sc.remove(GM.rod.root); disposeObj(GM.rod.root); }
        GM.rod = gameRod(o.rod.i); GM.rodI = o.rod.i; GM.sc.add(GM.rod.root);
      }
      const R = GM.rod, b = g2t(o.rod.base.X, o.rod.base.Y, o.rod.base.Z), t = g2t(o.rod.tip.X, o.rod.tip.Y, o.rod.tip.Z);
      const Ym = t.clone().sub(b), len = Ym.length(); Ym.divideScalar(len);
      const Xm = UP.clone().addScaledVector(Ym, -Ym.y).normalize();
      if (o.rod.roll) Xm.applyAxisAngle(Ym, o.rod.roll);
      const Zm = Xm.clone().cross(Ym);
      R.root.quaternion.setFromRotationMatrix(_m.makeBasis(Xm, Ym, Zm));
      R.root.position.copy(b); R.root.scale.setScalar(len / R.meta.tipY);
      R.root.visible = true;
      const bv = g2t(o.rod.bend[0], o.rod.bend[1], o.rod.bend[2]), bx = bv.dot(Xm), bz = bv.dot(Zm), bm = Math.hypot(bx, bz);
      if (bm > 1e-5) R.U.uD.value.set(bx / bm, bz / bm);
      R.U.uB.value = Math.min(1.7, bm);
      if (R.handle) R.handle.rotation.z = -o.rod.reel;
      R.root.updateMatrixWorld(true);
      const B = R.U.uB.value, D = R.U.uD.value, L = R.meta.tipY;
      if (R.line) {
        const pa = R.line.geometry.attributes.position;
        R.meta.line.forEach(([x, y], k) => { rbPt(x * ROD_K * GAME_TH, k || !R.handle ? y : R.meta.line[0][1] + (y - R.meta.line[0][1]), B, D, L, _v); pa.setXYZ(k, _v.x, _v.y, _v.z); });
        pa.needsUpdate = true;
      }
      const spine = [];
      for (let k = 0; k <= 8; k++) { rbPt(0, L * k / 8, B, D, L, _v); spine.push(t2g(_v.applyMatrix4(R.root.matrixWorld))); }
      out = { tip: spine[8], spine };
    } else if (GM.rod) GM.rod.root.visible = false;
    // 끌어올린 물고기 (입에 줄이 걸려 매달림)
    const f = o.fish;
    if (!f || GM.fkey !== f.key) {
      if (GM.fish) { GM.sc.remove(GM.piv); GM.fish.dispose(); GM.fish = null; GM.piv = null; GM.fkey = null; }
      if (f) {
        const I = makeFishInst(f.sp); I.seed = Math.random() * 10;
        const piv = new T.Group(); piv.add(I.grp); GM.sc.add(piv);
        I.grp.rotation.z = Math.PI / 2; I.grp.position.y = -I.half;
        I.grp.traverse(m => { if (m.isMesh) m.frustumCulled = false; });
        Object.assign(GM, { fish: I, piv, fkey: f.key });
      }
    }
    if (f && GM.fish) {
      const I = GM.fish, P = GM.piv;
      P.position.copy(g2t(f.mouth.X, f.mouth.Y, f.mouth.Z));
      P.scale.setScalar(f.len / (2 * I.half));
      P.rotation.set(f.tilt || 0, f.spin || 0, f.swing || 0, 'YXZ');
      flop(I, f.t, f.k == null ? 1 : f.k);
    }
    // 찌 (top: 꼭지 끝 위치. hang: 낚싯대 끝에 매달림)
    const tipV = out && out.tip ? g2t(out.tip.X, out.tip.Y, out.tip.Z) : null;
    const fo = o.float;
    GM.flt.visible = !!(fo && (fo.top || (fo.hang && tipV)));
    if (GM.flt.visible) {
      if (fo.hang) _c.set(tipV.x, tipV.y - fo.hang, tipV.z); else _c.copy(g2t(fo.top.X, fo.top.Y, fo.top.Z));
      // 멀리 있어도 잘 보이게 (화면에서 최소 크기)
      cam.getWorldDirection(_fw); _a.subVectors(_c, cam.position);
      const k = Math.max(1, (fo.minPx || 46) / (0.05 * o.H * c.fn / Math.max(0.05, _a.dot(_fw))));
      GM.flt.scale.setScalar(k);
      GM.flt.position.set(_c.x, _c.y - FLOAT_TOP * k, _c.z);
      GM.flt.rotation.set(fo.tiltX || 0, 0, fo.tiltZ || 0);
    }
    // 낚싯줄 (낚싯대 끝 → 찌/물고기)
    const ln = o.line;
    GM.line.visible = !!(ln && tipV);
    if (GM.line.visible) {
      if (ln.hang) _b.set(tipV.x, tipV.y - ln.hang, tipV.z); else _b.copy(g2t(ln.to.X, ln.to.Y, ln.to.Z));
      const d = tipV.distanceTo(_b);
      setLine(GM.line, tipV, _b, (ln.sag || 0) * Math.min(0.045, d * 0.12), ln.red ? 2.6 : 1.25, cam, o.H, c.fn);
      GM.line.material.color.setHex(ln.red ? 0xff2a18 : 0xeef2ea); GM.line.material.opacity = ln.red ? 1 : 0.85;
    }
    // 던질 곳 표시
    const am = o.aim, AM = GM.aim;
    AM.g.visible = !!(am && tipV);
    if (AM.g.visible) {
      const k = 1 + Math.sin(am.t * 6) * 0.08, R0 = 0.03 * (am.big ? 1.15 : 1);
      AM.mark.position.set(am.X, 0.002, am.Y); AM.mark.scale.setScalar(R0 * k);
      AM.ring2.rotation.y = am.t * 1.5;
      AM.mat.color.setHex(am.ok ? 0xfff6c8 : 0xff6a5a); AM.mat.opacity = am.ok ? 0.9 : 0.75;
      _b.set(am.X, 0, am.Y); const n = AM.dots.length, ph = (am.t * 1.4) % 1;
      AM.dots.forEach((dm, i) => {
        const u = (i + ph) / n; dm.position.lerpVectors(tipV, _b, u); dm.position.y += 4 * am.peak * u * (1 - u);
        _a.subVectors(dm.position, cam.position); dm.scale.setScalar(Math.max(0.0012, 2.2 * _a.length() / (o.H * c.fn)));
      });
    }
    r.render(GM.sc, cam);
    return out || {};
  } catch (e) { console.error(e); GM.lost = true; return null; }
};
F3.gameClear = () => { if (GM.r && !GM.lost) { GM.r.clear(); } };

// ---------- 아이콘 등에 쓰는 한 장 그림: 물고기를 원하는 자세로 ----------
F3.pose = (cv, sp, o = {}) => {
  if (!F3.ok) return false;
  const sc = new T.Scene(); stageLights(sc);
  const I = makeFishInst(sp); I.seed = o.seed || 1; sc.add(I.grp);
  flop(I, o.t || 0, o.k == null ? 1 : o.k);
  I.grp.rotation.set(o.rx || 0, o.ry == null ? Math.PI - F3.yaw : o.ry, o.rz || 0);
  const cam = new T.PerspectiveCamera(o.fov || 24, cv.width / cv.height, 0.05, 50);
  cam.position.set(0, o.camY || 0, o.dist || 3.2); cam.lookAt(0, 0, 0);
  renderTo(cv, sc, cam);
  sc.remove(I.grp); I.dispose();
  return true;
};
})();
