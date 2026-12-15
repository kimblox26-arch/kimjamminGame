// 헤드밥 애니메이션 엔진
//  - 한 장 사진: WebGL 메시 워프 (머리/손/몸 영역을 박자에 맞춰 변형)
//  - 부위별 사진: 각 조각을 강체 변환으로 이어붙여 그림 자체는 변형되지 않음
export const DEFAULT_PARAMS = { bpm: 108, bounce: .6, tilt: .4, hands: .6, snap: .6, style: 'steady', wholeBody: true, drum: false, playing: true };
export const DEFAULT_RIG = { head: { x: .5, y: .32, r: .17 }, neck: { x: .5, y: .5 }, handL: { x: .28, y: .74, r: .1 }, handR: { x: .72, y: .74, r: .1 } };
export const STYLES = [['steady', '기본'], ['double', '더블'], ['swing', '스윙'], ['side', '좌우']];
export const PART_KEYS = [['bg', '배경'], ['body', '몸'], ['head', '머리'], ['handL', '왼손'], ['handR', '오른손']];
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const clone = o => JSON.parse(JSON.stringify(o));

const hit = (x, g, k) => Math.pow(Math.sin(Math.PI * Math.pow(clamp(x), g)), k);
const frac = x => x - Math.floor(x);

// 박자(beats: 연속 박 수) → 각 부위의 움직임
export function pose(p, beats) {
  const g = 1 - .72 * p.snap, k = 1 + p.snap * 1.6, b = beats, i = Math.floor(b), ph = b - i;
  let dip = 0, side = 0, dir = 1, hl, hr;
  if (p.style === 'double') { const d = b * 2; dip = hit(frac(d), g, k); dir = Math.floor(d) % 2 ? -.6 : 1; hl = hr = dip; }
  else if (p.style === 'swing') { dip = ph < 2 / 3 ? hit(ph * 1.5, g, k) : .55 * hit((ph - 2 / 3) * 3, g, k); dir = i % 2 ? -1 : 1; hl = hit(frac(b + .1), g, k); hr = hit(frac(b + .6), g, k); }
  else if (p.style === 'side') { const c = Math.cos(Math.PI * b); side = Math.sign(c) * Math.pow(Math.abs(c), 1 - .6 * p.snap); dip = .45 * hit(ph, g, k); hl = hit(frac(b), g, k); hr = hit(frac(b + .5), g, k); }
  else { dip = hit(ph, g, k); hl = hit(frac(b - .06), g, k); hr = hit(frac(b - .06), g, k); }
  const B = p.bounce, T = p.tilt, H = p.hands;
  return {
    dip, side,
    head: { dx: side * T * .05, dy: dip * B * .055, rot: p.style === 'side' ? side * T * .22 : dip * T * .16 * dir, sq: 1 - dip * B * .05 },
    body: p.wholeBody ? { dx: side * T * .012, dy: dip * B * .02 } : { dx: 0, dy: 0 },
    hand: { L: { dx: side * H * .012, dy: -hl * H * .045 }, R: { dx: side * H * .012, dy: -hr * H * .045 } },
  };
}

// ---------------- WebGL 워프 ----------------
const VS = `attribute vec2 a; varying vec2 vUv;
uniform float A; uniform vec3 uHead; uniform vec2 uNeck; uniform vec4 uHT;
uniform vec3 uL; uniform vec3 uR; uniform vec4 uHD; uniform vec2 uBody;
void main(){ vUv=a; vec2 q=vec2(a.x*A,a.y);
 vec2 hc=vec2(uHead.x*A,uHead.y), nk=vec2(uNeck.x*A,uNeck.y);
 float eh=length((q-hc)/vec2(uHead.z*1.0,uHead.z*1.12));
 float wh=1.-smoothstep(.8,1.45,eh);
 vec2 v=q-nk; v.y*=uHT.w; float c=cos(uHT.z), s=sin(uHT.z); v=vec2(c*v.x-s*v.y, s*v.x+c*v.y);
 vec2 d=wh*(v+nk+uHT.xy-q);
 float wl=1.-smoothstep(.45,1.35,length(q-vec2(uL.x*A,uL.y))/uL.z);
 float wr=1.-smoothstep(.45,1.35,length(q-vec2(uR.x*A,uR.y))/uR.z);
 d+=wl*uHD.xy+wr*uHD.zw;
 d+=uBody*(1.-a.y)*smoothstep(1.,.75,a.y);
 float e=smoothstep(0.,.035,min(min(a.x,1.-a.x),min(a.y,1.-a.y))); d*=e;
 vec2 p=(q+d)/vec2(A,1.); gl_Position=vec4(p.x*2.-1.,1.-p.y*2.,0.,1.); }`;
const FS = `precision mediump float; varying vec2 vUv; uniform sampler2D t; void main(){ gl_FragColor=texture2D(t,vUv); }`;

class Warp {
  constructor() {
    const c = this.c = document.createElement('canvas'); c.width = c.height = 2;
    const gl = this.gl = c.getContext('webgl', { premultipliedAlpha: false, preserveDrawingBuffer: true, antialias: true });
    if (!gl) { this.fail = true; return; }
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    const pr = this.pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr); gl.useProgram(pr);
    const N = 56, v = [], ix = [];
    for (let y = 0; y <= N; y++) for (let x = 0; x <= N; x++) v.push(x / N, y / N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * (N + 1) + x; ix.push(i, i + 1, i + N + 1, i + 1, i + N + 2, i + N + 1); }
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    this.n = ix.length; this.u = {}; for (const k of ['A', 'uHead', 'uNeck', 'uHT', 'uL', 'uR', 'uHD', 'uBody', 't']) this.u[k] = gl.getUniformLocation(pr, k);
    this.texs = new WeakMap();
  }
  tex(img) {
    const gl = this.gl; let t = this.texs.get(img);
    if (!t) { t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); for (const [p, val] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, p, val); this.texs.set(img, t); }
    gl.bindTexture(gl.TEXTURE_2D, t);
  }
  draw(img, rig, P, w, h) {
    const gl = this.gl, c = this.c, u = this.u;
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    gl.viewport(0, 0, w, h); gl.clearColor(.11, .12, .14, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    this.tex(img);
    const A = w / h;
    gl.uniform1f(u.A, A); gl.uniform1i(u.t, 0);
    gl.uniform3f(u.uHead, rig.head.x, rig.head.y, rig.head.r); gl.uniform2f(u.uNeck, rig.neck.x, rig.neck.y);
    gl.uniform4f(u.uHT, P.head.dx, P.head.dy, P.head.rot, P.head.sq);
    gl.uniform3f(u.uL, rig.handL.x, rig.handL.y, rig.handL.r); gl.uniform3f(u.uR, rig.handR.x, rig.handR.y, rig.handR.r);
    gl.uniform4f(u.uHD, P.hand.L.dx, P.hand.L.dy, P.hand.R.dx, P.hand.R.dy); gl.uniform2f(u.uBody, P.body.dx, P.body.dy);
    gl.drawElements(gl.TRIANGLES, this.n, gl.UNSIGNED_SHORT, 0);
    return c;
  }
}
let warp;
export function getWarp() { if (!warp) { try { warp = new Warp(); } catch (e) { console.warn(e); warp = { fail: true }; } } return warp; }

// ---------------- 부위별 합성 ----------------
const featherCache = new WeakMap();
function feathered(img) {
  let c = featherCache.get(img); if (c) return c;
  c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d');
  x.drawImage(img, 0, 0); x.globalCompositeOperation = 'destination-in';
  x.setTransform(c.width / 2, 0, 0, c.height / 2, c.width / 2, c.height / 2);
  const g = x.createRadialGradient(0, 0, .55, 0, 0, 1); g.addColorStop(0, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(-1, -1, 2, 2); featherCache.set(img, c); return c;
}
export function coverDraw(x, img, W, H) {
  const s = Math.max(W / img.width, H / img.height), w = img.width * s, h = img.height * s;
  x.drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
}
// 부위의 기본(움직이지 않은) 사각형: 에디터 선택 표시용
export function partBox(k, pt, W, H) {
  const w = pt.s * W, h = w * pt.img.height / pt.img.width, x = pt.x * W, y = pt.y * H;
  return k === 'head' || k === 'body' ? { x: x - w / 2, y: y - h, w, h } : { x: x - w / 2, y: y - h / 2, w, h };
}
function drawParts(x, parts, P, W, H) {
  for (const [k] of PART_KEYS) {
    const pt = parts[k]; if (!pt?.img) continue;
    const src = pt.feather ? feathered(pt.img) : pt.img;
    x.save();
    if (k === 'bg') { coverDraw(x, src, W, H); x.restore(); continue; }
    const w = pt.s * W, h = w * src.height / src.width;
    let px = pt.x * W, py = pt.y * H, rot = (pt.rot || 0) * Math.PI / 180, sy = 1, anchor = -h / 2;
    if (k === 'head') { px += (P.head.dx + P.body.dx) * H; py += (P.head.dy + P.body.dy * (1 - pt.y)) * H; rot += P.head.rot; sy = P.head.sq; anchor = -h; }
    else if (k === 'body') { px += P.body.dx * H * .5; sy = 1 - P.body.dy * (1 - (py - h) / H) * H / Math.max(h, 1); anchor = -h; }
    else { const d = P.hand[k === 'handL' ? 'L' : 'R']; px += d.dx * H + P.body.dx * H; py += d.dy * H + P.body.dy * (1 - pt.y) * H; }
    x.translate(px, py); x.rotate(rot); x.scale(1, sy); x.drawImage(src, -w / 2, anchor, w, h);
    x.restore();
  }
}

// 프로젝트 한 프레임 그리기 (2D 캔버스 대상)
export function renderProject(x, proj, beats) {
  const W = x.canvas.width, H = x.canvas.height, P = pose(proj.params, beats);
  x.fillStyle = '#1c1f23'; x.fillRect(0, 0, W, H);
  if (proj.mode === 'parts') { drawParts(x, proj.parts || {}, P, W, H); return P; }
  if (!proj.image) return P;
  const w = getWarp();
  if (!w.fail) x.drawImage(w.draw(proj.image, proj.rig, P, W, H), 0, 0, W, H);
  else { x.save(); x.translate(0, P.head.dy * H * .5); x.drawImage(proj.image, 0, 0, W, H); x.restore(); }
  return P;
}

// ---------------- 데모 그림 (직접 그린 캐릭터) ----------------
export const PALS = [
  { bg: ['#4a5058', '#1b1e22'], ac: '#5ee6eb', hair: '#e9edf1', skin: '#f1dccb', cloth: '#17191d', line: '#0c0e10' },
  { bg: ['#4a3360', '#141018'], ac: '#ff7ab6', hair: '#2b1f3a', skin: '#f6d7c3', cloth: '#5b3c7a', line: '#120c18' },
  { bg: ['#284a60', '#0d161d'], ac: '#ffb35c', hair: '#f2a541', skin: '#e9c3a5', cloth: '#1d4e6b', line: '#0a1218' },
  { bg: ['#33482f', '#0f150e'], ac: '#b6f36a', hair: '#1f1f22', skin: '#f0cfb6', cloth: '#e4e6e8', line: '#0b0d0b' },
];
const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const demoCache = new Map();
export function demoImage(seed, pi) {
  const key = seed + '_' + pi; if (demoCache.has(key)) return demoCache.get(key);
  const W = 600, H = 750, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d'), P = PALS[pi % PALS.length], R = rng(seed), L = P.line, TAU = Math.PI * 2;
  let g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, P.bg[0]); g.addColorStop(1, P.bg[1]); x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.fillStyle = P.ac;
  for (let i = 0; i < 5; i++) { x.globalAlpha = .05 + R() * .05; const sx = R() * W * 1.4; x.beginPath(); x.moveTo(sx, 0); x.lineTo(sx + 50 + R() * 90, 0); x.lineTo(sx - 180, H); x.lineTo(sx - 260, H); x.fill(); }
  for (let i = 0; i < 16; i++) { x.globalAlpha = .05 + R() * .12; x.beginPath(); x.arc(R() * W, R() * H * .7, 5 + R() * 26, 0, TAU); x.fill(); }
  x.globalAlpha = 1; x.lineJoin = x.lineCap = 'round'; x.strokeStyle = L; x.lineWidth = 6;
  const hx = W * .5, hy = H * .35, hr = H * .125;
  // 몸 (후드티)
  x.fillStyle = P.cloth; x.beginPath(); x.moveTo(W * .02, H); x.bezierCurveTo(W * .05, H * .72, W * .2, H * .6, W * .38, H * .565); x.lineTo(W * .62, H * .565); x.bezierCurveTo(W * .8, H * .6, W * .95, H * .72, W * .98, H); x.closePath(); x.fill(); x.stroke();
  x.beginPath(); x.moveTo(W * .35, H * .57); x.quadraticCurveTo(W * .5, H * .7, W * .65, H * .57); x.stroke();
  x.strokeStyle = P.ac; x.lineWidth = 4; x.beginPath(); x.moveTo(W * .5, H * .64); x.lineTo(W * .5, H); x.stroke();
  x.beginPath(); x.moveTo(W * .44, H * .63); x.lineTo(W * .42, H * .76); x.moveTo(W * .56, H * .63); x.lineTo(W * .58, H * .76); x.stroke();
  x.strokeStyle = L; x.lineWidth = 6;
  // 목
  x.fillStyle = P.skin; x.beginPath(); x.rect(W * .445, H * .43, W * .11, H * .15); x.fill(); x.stroke();
  x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(W * .448, H * .44, W * .104, H * .05);
  // 머리
  x.fillStyle = P.skin; x.beginPath(); x.ellipse(hx, hy, hr * .92, hr * 1.06, 0, 0, TAU); x.fill(); x.stroke();
  x.save(); x.beginPath(); x.ellipse(hx, hy, hr * .92, hr * 1.06, 0, 0, TAU); x.clip(); x.fillStyle = 'rgba(40,20,40,.13)'; x.fillRect(hx + hr * .25, hy - hr * 2, hr * 2, hr * 4); x.restore();
  // 눈
  const ey = hy + hr * .14, ex = hr * .38;
  for (const s of [-1, 1]) {
    x.fillStyle = '#fff'; x.beginPath(); x.ellipse(hx + s * ex, ey, hr * .21, hr * .16, 0, 0, TAU); x.fill(); x.lineWidth = 4; x.stroke();
    x.fillStyle = P.ac; x.beginPath(); x.ellipse(hx + s * ex, ey + 2, hr * .11, hr * .14, 0, 0, TAU); x.fill();
    x.fillStyle = L; x.beginPath(); x.arc(hx + s * ex, ey + 3, hr * .05, 0, TAU); x.fill();
    x.fillStyle = '#fff'; x.beginPath(); x.arc(hx + s * ex - hr * .04, ey - hr * .03, hr * .03, 0, TAU); x.fill();
    x.lineWidth = 6; x.beginPath(); x.moveTo(hx + s * hr * .2, ey - hr * .3); x.lineTo(hx + s * hr * .6, ey - hr * .36 + R() * 6); x.stroke();
  }
  x.lineWidth = 5; x.beginPath(); x.moveTo(hx - hr * .17, hy + hr * .55); x.quadraticCurveTo(hx, hy + hr * (.6 + R() * .12), hx + hr * .17, hy + hr * .55); x.stroke(); x.lineWidth = 6;
  // 머리카락 (뾰족)
  const n = 8 + (R() * 5 | 0); x.fillStyle = P.hair; x.beginPath();
  x.moveTo(hx - hr * .98, hy + hr * .05);
  for (let i = 0; i <= n; i++) {
    const a = Math.PI * (1.02 + .96 * i / n), ro = hr * (1.3 + R() * .45), am = Math.PI * (1.02 + .96 * (i + .5) / n);
    x.lineTo(hx + Math.cos(a) * ro, hy - hr * .1 + Math.sin(a) * ro * 1.05);
    if (i < n) x.lineTo(hx + Math.cos(am) * hr * .98, hy - hr * .1 + Math.sin(am) * hr * 1.02);
  }
  x.lineTo(hx + hr * .98, hy + hr * .05);
  for (let i = 0; i <= 6; i++) { const fx = hx + hr * (.9 - i * .3); x.lineTo(fx, hy - hr * (i % 2 ? .45 : .1)); }
  x.closePath(); x.fill(); x.stroke();
  // 헤드폰
  x.lineWidth = 16; x.beginPath(); x.ellipse(hx, hy - hr * .05, hr * 1.13, hr * 1.18, 0, Math.PI * 1.06, Math.PI * 1.94); x.stroke();
  x.strokeStyle = P.ac; x.lineWidth = 9; x.stroke(); x.strokeStyle = L; x.lineWidth = 6;
  for (const s of [-1, 1]) { x.fillStyle = P.ac; x.beginPath(); x.roundRect(hx + s * hr * 1.02 - hr * .2, hy - hr * .28, hr * .4, hr * .66, hr * .16); x.fill(); x.stroke(); }
  // 팔 + 손
  for (const s of [-1, 1]) {
    const px = W * (.5 + s * .23), py = H * .74;
    x.fillStyle = P.cloth; x.beginPath(); x.moveTo(px - s * 30, H); x.lineTo(px - s * 10 - 34, py + 40); x.lineTo(px - s * 10 + 34, py + 40); x.lineTo(px + s * 80, H); x.closePath(); x.fill(); x.stroke();
    x.fillStyle = P.skin; x.beginPath(); x.ellipse(px, py + 6, hr * .42, hr * .48, 0, 0, TAU); x.fill(); x.stroke();
    for (let f = 0; f < 4; f++) { x.beginPath(); x.roundRect(px - hr * .4 + f * hr * .2, py - hr * .52, hr * .19, hr * .42, 8); x.fill(); x.lineWidth = 4; x.stroke(); }
    x.lineWidth = 6;
  }
  // 빛나는 구슬
  const ox = W * (R() > .5 ? .82 : .18), oy = H * .52; g = x.createRadialGradient(ox, oy, 0, ox, oy, 70);
  g.addColorStop(0, '#fff'); g.addColorStop(.2, P.ac); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.beginPath(); x.arc(ox, oy, 70, 0, TAU); x.fill();
  const out = { image: c, rig: { head: { x: .5, y: hy / H, r: .2 }, neck: { x: .5, y: .58 }, handL: { x: .27, y: .73, r: .1 }, handR: { x: .73, y: .73, r: .1 } } };
  demoCache.set(key, out); return out;
}

// ---------------- "AI" 위치 찾기 (얼굴/손) ----------------
export async function detectRig(img) {
  const rig = clone(DEFAULT_RIG);
  const iw = img.width, ih = img.height, A = iw / ih;
  try {
    if ('FaceDetector' in window) {
      const f = await new window.FaceDetector({ fastMode: true, maxDetectedFaces: 1 }).detect(img);
      if (f[0]) { const b = f[0].boundingBox; rig.head = { x: (b.x + b.width / 2) / iw, y: (b.y + b.height * .45) / ih, r: b.height / ih * .85 }; rig.neck = { x: rig.head.x, y: Math.min(.95, rig.head.y + rig.head.r * 1.3) }; return rig; }
    }
  } catch { /* 지원 안 함 */ }
  const S = 72, w = Math.max(8, Math.round(S * Math.min(A, 2))), h = Math.round(w / A), c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h).data, lum = new Float32Array(w * h), skin = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const r = d[i * 4], gg = d[i * 4 + 1], b = d[i * 4 + 2]; lum[i] = r * .3 + gg * .59 + b * .11;
    skin[i] = r > 95 && gg > 40 && b > 20 && r > gg && r > b && r - Math.min(gg, b) > 15 && Math.abs(r - gg) > 12 ? 1 : 0;
  }
  const score = (fx, fy, sx, sy, cx, cy) => {
    let sw = 0, ax = 0, ay = 0, cnt = 0;
    for (let y = 1; y < h - 1; y++) for (let xx = 1; xx < w - 1; xx++) {
      const u = xx / w, v = y / h; if (!fx(u, v)) continue;
      const i = y * w + xx, e = Math.abs(lum[i + 1] - lum[i - 1]) + Math.abs(lum[i + w] - lum[i - w]);
      const pr = Math.exp(-((u - cx) ** 2) / (2 * sx * sx) - ((v - cy) ** 2) / (2 * sy * sy));
      const s = (skin[i] * 3 + e / 60) * pr; if (s <= 0) continue; sw += s; ax += u * s; ay += v * s; cnt += skin[i];
    }
    return sw > 0 ? { x: ax / sw, y: ay / sw, skin: cnt } : null;
  };
  const hd = score((u, v) => v < .7, 0, .2, .18, .5, .32);
  if (hd) { rig.head = { x: clamp(hd.x, .15, .85), y: clamp(hd.y, .12, .65), r: .17 }; rig.neck = { x: rig.head.x, y: clamp(rig.head.y + .2, .2, .95) }; }
  const l = score((u, v) => v > .5 && u < .5, 0, .16, .16, .28, .75), r = score((u, v) => v > .5 && u > .5, 0, .16, .16, .72, .75);
  if (l) rig.handL = { x: clamp(l.x, .08, .48), y: clamp(l.y, .5, .93), r: .1 };
  if (r) rig.handR = { x: clamp(r.x, .52, .92), y: clamp(r.y, .5, .93), r: .1 };
  return rig;
}

// 파일 → 축소된 이미지 캔버스 + Blob
export async function loadImageFile(file, max = 1280) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('이미지를 열 수 없어요')); i.src = url; });
    const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const type = file.type === 'image/jpeg' ? 'image/jpeg' : 'image/png';
    const blob = await new Promise(r => c.toBlob(r, type, .92));
    return { canvas: c, blob };
  } finally { URL.revokeObjectURL(url); }
}
export async function blobToCanvas(blob) { const bmp = await createImageBitmap(blob); const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height; c.getContext('2d').drawImage(bmp, 0, 0); bmp.close?.(); return c; }

// 저장된 프로젝트 → 렌더 가능한 형태
const resolved = new Map();
export async function resolveProject(proj, key) {
  if (key && resolved.has(key)) return resolved.get(key);
  const out = { mode: proj.mode, params: { ...DEFAULT_PARAMS, ...proj.params }, rig: proj.rig || clone(DEFAULT_RIG), parts: {}, song: proj.song || null };
  if (proj.demo) { const d = demoImage(proj.demo.seed, proj.demo.pal); out.image = d.image; out.rig = d.rig; }
  else if (proj.imageBlob) out.image = await blobToCanvas(proj.imageBlob);
  if (proj.parts) for (const [k, v] of Object.entries(proj.parts)) if (v?.blob) out.parts[k] = { ...v, img: await blobToCanvas(v.blob) };
  if (key) resolved.set(key, out);
  return out;
}
export function aspectOf(proj) {
  if (proj.mode === 'parts') { const bg = proj.parts?.bg?.img; return bg ? bg.width / bg.height : .8; }
  return proj.image ? proj.image.width / proj.image.height : .8;
}
// 썸네일 (dataURL)
export function thumbOf(proj, w = 270, beats = .2) {
  const a = aspectOf(proj), c = document.createElement('canvas'); c.width = w; c.height = Math.round(w / a);
  renderProject(c.getContext('2d'), proj, beats); return c.toDataURL('image/jpeg', .75);
}
