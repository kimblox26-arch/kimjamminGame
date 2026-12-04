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
let ENV = null;
function env() {
  if (ENV) return ENV;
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
  const pm = new T.PMREMGenerator(R3);
  ENV = pm.fromScene(sc, 0.015).texture;
  pm.dispose();
  return ENV;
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
  const inst = { sp, grp, fish, U, shadow: sh, mats: [bodyM, finM, pectM, eyeM], H: t.sh.H,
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
// 가이드 (줄이 지나가는 고리) — 낚싯대 아래쪽(-x)
function guides(grp, rAt, list, mat, wrapMat) {
  for (const [y, rg] of list) {
    const br = rAt(y), off = br + 0.006 + rg;
    ring(grp, rg, Math.max(0.0012, rg * 0.13), y, mat, -off, 0);
    // 다리
    const leg = new T.CylinderGeometry(0.0012, 0.0016, off - rg, 6); leg.rotateZ(Math.PI / 2); leg.translate(-(off - rg) / 2 - br * 0.3, 0, 0);
    const l1 = new T.Mesh(leg, mat); l1.position.y = y - rg * 0.4; l1.rotation.z = -0.35; grp.add(l1);
    if (wrapMat) cyl(grp, br + 0.0012, br + 0.001, y - rg * 0.9 - 0.012, y - rg * 0.9 + 0.006, wrapMat, 16);
  }
}
// 스피닝 릴
function reel(grp, y, body, accent, spoolM) {
  const r = new T.Group(); r.position.set(-0.016, y, 0); r.scale.set(1 / ROD_K, 1, 1 / ROD_K); grp.add(r);
  const T_ = texs();
  // 다리와 몸통
  const foot = new T.Mesh(new T.BoxGeometry(0.008, 0.06, 0.012), body); foot.position.set(-0.004, 0.0, 0); r.add(foot);
  const stem = new T.Mesh(new T.BoxGeometry(0.065, 0.014, 0.012), body); stem.position.set(-0.04, -0.005, 0); stem.rotation.z = -0.25; r.add(stem);
  const hb = new T.Mesh(new T.SphereGeometry(0.045, 28, 20), body); hb.scale.set(0.9, 1.15, 0.72); hb.position.set(-0.1, -0.01, 0); r.add(hb);
  const plate = new T.Mesh(new T.CylinderGeometry(0.038, 0.038, 0.012, 32), accent); plate.rotation.x = Math.PI / 2; plate.position.set(-0.1, -0.01, 0.034); r.add(plate);
  // 손잡이
  const sh = new T.Mesh(new T.CylinderGeometry(0.005, 0.005, 0.05, 10), accent); sh.rotation.x = Math.PI / 2; sh.position.set(-0.1, -0.01, 0.055); r.add(sh);
  const arm = new T.Mesh(new T.BoxGeometry(0.012, 0.075, 0.006), accent); arm.position.set(-0.1, -0.045, 0.08); r.add(arm);
  const knob = new T.Mesh(new T.CylinderGeometry(0.011, 0.013, 0.03, 18), body); knob.rotation.x = Math.PI / 2; knob.position.set(-0.1, -0.08, 0.095); r.add(knob);
  // 로터, 스풀(감긴 줄), 베일
  cyl(r, 0.04, 0.034, 0.04, 0.07, body).position.x = -0.1;
  const sp1 = cyl(r, 0.031, 0.031, 0.07, 0.1, spoolM); sp1.position.x = -0.1;
  const lip = cyl(r, 0.036, 0.034, 0.1, 0.108, accent); lip.position.x = -0.1;
  const ln = cyl(r, 0.033, 0.033, 0.074, 0.098, M.phys({ map: T_.line, roughness: 0.3, clearcoat: 0.3 })); ln.position.x = -0.1;
  const bail = new T.Mesh(new T.TorusGeometry(0.041, 0.0022, 8, 40, Math.PI), M.metal(0xe8e8e8, 0.12));
  bail.rotation.x = Math.PI / 2; bail.rotation.z = 0.3; bail.position.set(-0.1, 0.066, 0); r.add(bail);
  return r;
}
const ROD_K = 1.7;
function buildRod(i) {
  const T_ = texs(), grp = new T.Group(), L = 2;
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
      break;
    }
    case 1: { // 글라스 민장대
      const gm = M.phys({ color: 0x2f7a5c, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.04 });
      cyl(grp, 0.023, 0.022, 0, 0.32, M.phys({ map: T_.eva, roughness: 0.9, clearcoat: 0 }));
      cyl(grp, 0.024, 0.024, -0.016, 0.004, chrome);
      cyl(grp, 0.021, 0.02, 0.32, 0.345, chrome);
      blank(grp, 0.33, 1.95, 0.019, 0.0035, gm, [0.75, 1.15, 1.55], chrome);
      cyl(grp, 0.0016, 0.001, 1.95, 2.02, M.phys({ color: 0xf2c230, roughness: 0.6, clearcoat: 0 }), 8);
      break;
    }
    case 2: { // 카본 계류대
      const cm = M.phys({ map: T_.carbon, roughness: 0.3, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.03 });
      cyl(grp, 0.023, 0.022, 0, 0.3, M.phys({ map: T_.cork, roughness: 0.85, clearcoat: 0 }));
      cyl(grp, 0.024, 0.024, -0.016, 0.004, gold);
      cyl(grp, 0.0225, 0.019, 0.3, 0.33, gold);
      blank(grp, 0.32, 1.96, 0.0175, 0.003, cm, [0.74, 1.13, 1.52], gold);
      cyl(grp, 0.0016, 0.001, 1.96, 2.03, M.phys({ color: 0xff6a2a, roughness: 0.6, clearcoat: 0 }), 8);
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
      cyl(grp, 0.017, 0.017, 0.11, 0.25, prem ? M.phys({ map: T_.carbon, roughness: 0.3, clearcoat: 1 }) : gun);
      cyl(grp, 0.019, 0.018, 0.11, 0.135, gm); cyl(grp, 0.018, 0.019, 0.225, 0.25, gm);
      cyl(grp, 0.021, 0.017, 0.25, 0.37, grip);
      cyl(grp, 0.0175, 0.0165, 0.37, 0.385, gm);
      const rAt = blank(grp, 0.38, 2.0, 0.0155, 0.0026, paint);
      const wrap = M.phys({ map: T_.thread, color: prem ? 0xd8aa48 : 0x10161e, roughness: 0.4, clearcoat: 1 });
      guides(grp, rAt, [[0.62, 0.03], [0.9, 0.021], [1.15, 0.014], [1.36, 0.01], [1.55, 0.008], [1.72, 0.007], [1.86, 0.006]], gm, wrap);
      ring(grp, 0.004, 0.0012, 2.0, gm, 0, 0);
      reel(grp, 0.18, prem ? M.phys({ color: 0x15161a, metalness: 0.6, roughness: 0.25, clearcoat: 1 }) : M.metal(0xb9c0c8, 0.25),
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
      break;
    }
  }
  grp.scale.set(ROD_K, 1, ROD_K); // 화면에서 잘 보이게 조금 굵게
  grp.position.y = -L * 0.46; // 가운데를 축으로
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
})();
