'use strict';
// WebGL 렌더러
// 1) 계곡 전체(자갈, 큰 바위, 숲과 나무)를 3D로 광선 추적한 장면은 tools/bake.js 로 미리 구워 js/bake.js 에 담아 둠.
// 2) 매 프레임: 그 위에 흐르는 물(굴절, 물빛 무늬, 거품, 반사, 물고기 그림자)만 덧그린다.
window.FG = window.FG || {};
(() => {
const FG = window.FG;
const VS = `attribute vec2 p; varying vec2 vUv;
void main(){ vUv = vec2(p.x*0.5+0.5, 0.5-p.y*0.5); gl_Position = vec4(p, 0.0, 1.0); }`;
const NOISE = `
float h21(vec2 p){ vec3 p3 = fract(vec3(p.xyx)*0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y)*p3.z); }
vec2 h22(vec2 p){ vec3 p3 = fract(vec3(p.xyx)*vec3(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz)*p3.zy); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.0-2.0*f);
  return mix(mix(h21(i), h21(i+vec2(1.,0.)), u.x), mix(h21(i+vec2(0.,1.)), h21(i+vec2(1.,1.)), u.x), u.y); }
float fbm3(vec2 p){ float s = 0.5*vn(p); p = p*2.07 + vec2(3.1,7.7); s += 0.25*vn(p); p = p*2.03 + vec2(5.3,1.9); s += 0.125*vn(p); return s/0.875; }
float fbm2(vec2 p){ float s = 0.6*vn(p); p = p*2.11 + vec2(1.3,4.7); s += 0.4*vn(p); return s; }
`;
FG.GLSL_NOISE = NOISE;
// ---------- 매 프레임: 물 ----------
const FS = `precision highp float;
varying vec2 vUv;
uniform sampler2D uScene, uAlpha, uRefl, uDepth, uShadow, uSun;
uniform vec2 uCrop; // 구운 장면에서 화면이 차지하는 비율
uniform float uT, uA, uDim, uWW, uFn;
uniform vec3 uCam, uFw, uUp, uL;
uniform vec4 uRip[12];
${NOISE}
vec2 toT(vec2 w){ return vec2(w.x/uWW, w.y); }
// 흐름 맵(두 단계 교차): 늘어남 없이 물결을 하류(+X)로 흘려보냄
float surf(vec2 p, float spd, float lod){
  float cyc = uT*0.15;
  float p0 = fract(cyc), p1 = fract(cyc + 0.5);
  float w = abs(1.0 - 2.0*p0);
  float L = 6.6667;
  vec2 q = vec2(p.x*7.0, p.y*17.0);
  float a = fbm3(q - vec2(spd*L*p0, 0.0));
  float b = fbm3(q + vec2(17.3, 9.1) - vec2(spd*L*p1, 0.0));
  float h = mix(a, b, w);
  if (lod > 0.01) {
    vec2 q2 = vec2(p.x*19.0, p.y*44.0);
    float c = fbm2(q2 - vec2(spd*2.7*L*p0, 0.0));
    float d = fbm2(q2 + vec2(4.7, 2.2) - vec2(spd*2.7*L*p1, 0.0));
    h += 0.45*lod*mix(c, d, w);
  }
  return h;
}
float ripples(vec2 p){
  float h = 0.0;
  for (int i = 0; i < 12; i++){
    vec4 r = uRip[i];
    if (r.w <= 0.0) continue;
    float x = length(p - r.xy) - (0.012 + r.z*0.11);
    h += r.w * sin(x*230.0) * exp(-x*x*1100.0) * exp(-r.z*1.7);
  }
  return h;
}
float caustics(vec2 w){
  vec2 q = w*15.0;
  float t = mod(uT, 600.0)*0.7;
  vec2 o = vec2(vn(q*0.6 + vec2(t*0.35, 0.0)), vn(q*0.6 + vec2(4.1, t*0.3)));
  q += (o - 0.5)*1.8 - vec2(t*0.45, 0.0);
  float a = 1.0 - abs(vn(q + vec2(0.0, t*0.2))*2.0 - 1.0);
  float b = 1.0 - abs(vn(q*1.37 + vec2(-t*0.3, t*0.35) + 7.3)*2.0 - 1.0);
  return pow(a, 7.0)*0.45 + pow(b, 7.0)*0.45 + pow(a*b, 4.0)*1.3;
}
vec3 aces(vec3 x){ return clamp((x*(2.51*x + 0.03))/(x*(2.43*x + 0.59) + 0.14), 0.0, 1.0); }
void main(){
  vec2 uv = vUv;
  vec3 ray = normalize(uFw + vec3((uv.x - 0.5)*uA/uFn, 0.0, 0.0) + uUp*((0.5 - uv.y)/uFn));
  vec2 suv = 0.5 + (uv - 0.5)*uCrop;
  vec4 sc = vec4(texture2D(uScene, suv).rgb, texture2D(uAlpha, suv).r);
  vec3 col = sc.rgb;
  float t = -uCam.z/min(ray.z, -0.001);
  vec3 P = uCam + ray*t;
  vec2 wp = P.xy;
  vec4 D = texture2D(uDepth, toT(vec2(wp.x, clamp(wp.y, 0.0, 1.0))));
  float dep = (D.r - 0.25)/0.75;
  float water = smoothstep(0.0, 0.035, dep)*step(0.0, wp.y)*step(wp.y, 1.0)*(1.0 - step(0.995, sc.a));
  if (water > 0.0) {
    float spd = D.b*0.4*7.0;
    float lod = smoothstep(1.45, 0.75, t);
    float e = 0.0012 + t*0.0006;
    float h0 = surf(wp, spd, lod) + ripples(wp);
    float hx = surf(wp + vec2(e, 0.0), spd, lod) + ripples(wp + vec2(e, 0.0));
    float hy = surf(wp + vec2(0.0, e), spd, lod) + ripples(wp + vec2(0.0, e));
    float amp = mix(0.35, 0.85, smoothstep(0.6, 0.0, dep))*(1.0 + D.g*1.6 + D.b*0.8)*0.028/e;
    vec3 n = normalize(vec3(-(hx - h0)*amp, -(hy - h0)*amp, 1.0));
    // 굴절: 물결에 따라 바닥이 일렁임
    vec2 refr = n.xy*(0.004 + max(dep, 0.0)*0.02);
    float zc = dot(P - uCam, uFw);
    vec2 duv = vec2(refr.x/uA, -refr.y*0.75)*uFn/zc;
    vec2 su2 = suv + duv*uCrop;
    vec4 b = vec4(texture2D(uScene, su2).rgb, texture2D(uAlpha, su2).r);
    if (b.a > 0.995) b = sc;
    vec3 bed = b.rgb;
    vec2 bp = wp + ray.xy/max(-ray.z, 0.08)*b.a*0.3 + refr;
    // 물고기 몸(물 위에서 보이는 검은 그림자)과 바닥에 진 그림자
    float body = texture2D(uShadow, toT(wp + refr*1.3)).a;
    vec2 sp = bp - vec2(0.0069, 0.0063)*(0.4 + max(dep, 0.0)*2.2);
    float br = 0.002 + max(dep, 0.0)*0.006;
    float cs = texture2D(uShadow, toT(sp)).a*0.4
      + texture2D(uShadow, toT(sp + vec2(br, 0.0))).a*0.15 + texture2D(uShadow, toT(sp - vec2(br, 0.0))).a*0.15
      + texture2D(uShadow, toT(sp + vec2(0.0, br))).a*0.15 + texture2D(uShadow, toT(sp - vec2(0.0, br))).a*0.15;
    // 나뭇잎 사이 햇빛 (잎이 흔들려 살짝 일렁임)
    vec2 sw = 0.0025*vec2(sin(uT*0.8 + wp.y*9.0) + 0.5*sin(uT*1.9 + wp.x*23.0), cos(uT*0.6 + wp.x*7.0));
    float sunB = texture2D(uSun, toT(vec2(bp.x, clamp(bp.y, 0.0, 1.0)) + sw)).r;
    float sunS = texture2D(uSun, toT(vec2(wp.x, clamp(wp.y, 0.0, 1.0)) + sw)).r;
    bed *= 1.0 - cs*0.55*(0.4 + 0.6*sunB);
    float cau = caustics(bp);
    bed *= 1.0 + cau*0.85*(1.0 - smoothstep(0.1, 0.9, dep)*0.7)*sunB*mix(0.4, 1.0, lod);
    float cosV = -ray.z;
    vec3 ab = exp(-max(dep, 0.0)*vec3(2.6, 1.15, 1.45)*0.9*mix(1.0, 2.0, 1.0 - cosV));
    vec3 deepC = vec3(0.03, 0.085, 0.065)*mix(0.7, 1.15, sunS);
    vec3 wc = bed*ab + deepC*(1.0 - ab);
    wc = mix(wc, wc*0.1 + deepC*0.1, clamp(body*0.95, 0.0, 1.0));
    float fn = fbm3(vec2(wp.x*15.0 - mod(uT, 600.0)*2.3, wp.y*58.0));
    float fn2 = vn(vec2(wp.x*60.0 - mod(uT, 600.0)*6.0, wp.y*160.0))*lod;
    float foam = smoothstep(0.4, 0.9, D.g*(0.45 + 0.8*fn) + fn2*0.2*D.g);
    wc = mix(wc, vec3(0.92, 0.95, 0.94)*mix(0.62, 1.1, sunS), foam*0.72);
    // 프레넬 반사 (구워 둔 거울 장면: 바위, 물가, 나무, 잎 사이 하늘)
    vec3 V = -ray;
    float cosI = clamp(dot(n, V), 0.0, 1.0);
    float F = 0.02 + 0.98*pow(1.0 - cosI, 5.0);
    vec3 rc = texture2D(uRefl, suv + vec2(n.x, -n.y)*0.045*uCrop).rgb;
    wc = mix(wc, rc, clamp(F*1.3 + 0.03, 0.0, 0.65)*(1.0 - foam*0.5));
    float nh = max(dot(n, normalize(uL + V)), 0.0);
    wc += vec3(1.0, 0.97, 0.9)*(pow(nh, 400.0)*1.1 + pow(nh, 40.0)*0.04)*smoothstep(0.3, 0.9, sunS);
    col = mix(col, wc, water);
  }
  // 사진처럼: 필름 톤, 약간 낮은 채도, 비네트
  col = aces(col*0.92);
  col = mix(vec3(dot(col, vec3(0.3, 0.55, 0.15))), col, 0.92);
  col *= vec3(1.02, 1.0, 0.97);
  vec2 vv = (uv - 0.5)*vec2(1.1, 1.25);
  col *= 1.0 - dot(vv, vv)*0.55;
  col *= mix(1.0, 0.55, uDim);
  gl_FragColor = vec4(col, 1.0);
}`;

// ---------- 3D 장면은 미리 구워 둔 그림 (js/bake.js, tools/bake.js 로 만듦) ----------
// 폰에서는 무거운 광선 추적을 하지 않고 그림만 올려서 바로 시작한다.
const R = { ok: false, gl: null, canvas: null, scale: 1, cam: null, bake: null };
function tex(gl) {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return t;
}
const NAMES = ['uScene', 'uAlpha', 'uRefl', 'uDepth', 'uShadow', 'uSun', 'uCrop', 'uT', 'uA', 'uDim', 'uRip', 'uWW', 'uFn', 'uCam', 'uFw', 'uUp', 'uL'];
function to2d() {
  R.ok = false; R.base2d = null;
  const nc = R.canvas.cloneNode(); R.canvas.replaceWith(nc); R.canvas = nc; R.ctx2d = nc.getContext('2d');
}
R.init = function (canvas) {
  R.canvas = canvas;
  let gl = null;
  try { gl = canvas.getContext('webgl', { antialias: false, alpha: false, premultipliedAlpha: false, preserveDrawingBuffer: false, powerPreference: 'high-performance' }); } catch (e) { gl = null; }
  if (!gl) { R.ctx2d = canvas.getContext('2d'); return false; }
  const sh = (type, src) => {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  try {
    const pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
    gl.useProgram(pr); R.prog = pr;
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    R.u = {}; for (const n of NAMES) R.u[n] = gl.getUniformLocation(pr, n);
    R.tScene = tex(gl); R.tDepth = tex(gl); R.tShadow = tex(gl); R.tRefl = tex(gl); R.tAlpha = tex(gl); R.tSun = tex(gl);
    gl.uniform1i(R.u.uScene, 0); gl.uniform1i(R.u.uDepth, 1); gl.uniform1i(R.u.uShadow, 2); gl.uniform1i(R.u.uRefl, 3); gl.uniform1i(R.u.uAlpha, 4); gl.uniform1i(R.u.uSun, 7);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    R.gl = gl; R.ok = true; R.rip = new Float32Array(48);
    // 앱이 뒤로 갔다 오는 등으로 GPU를 잃으면 2D 그림으로 계속
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); if (R.ok) { console.warn('WebGL 끊김, 2D로 계속'); to2d(); } });
  } catch (e) {
    console.warn('WebGL 셰이더 실패, 2D로 대체', e);
    to2d();
  }
  return R.ok;
};
function upload(unit, t, img) {
  const gl = R.gl;
  gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
}
// 구운 그림들을 풀어서 올린다. onStep(0..1) 진행률
R.loadBake = function (B, onStep) {
  const keys = ['scene', 'alpha', 'refl', 'sun', 'z'];
  let n = 0;
  const load = src => new Promise((ok, no) => {
    const i = new Image();
    i.onload = () => { n++; if (onStep) onStep(n / keys.length); ok(i); };
    i.onerror = () => no(new Error('그림을 못 읽음'));
    i.src = src;
  });
  return Promise.all(keys.map(k => load(B[k]))).then(([scene, alpha, refl, sun, z]) => {
    R.bake = { B, scene, alpha, refl, sun };
    // 물 위로 나온 바위·나무까지의 깊이 (물고기·찌가 그 뒤로 숨는지 판정)
    const c = document.createElement('canvas'); c.width = z.width; c.height = z.height;
    const g = c.getContext('2d'); g.drawImage(z, 0, 0);
    const px = g.getImageData(0, 0, z.width, z.height).data, zb = new Float32Array(z.width * z.height);
    for (let i = 0; i < zb.length; i++) zb[i] = px[i * 4 + 2] > 127 ? (px[i * 4] * 256 + px[i * 4 + 1]) / 65535 * 4 : 1e9;
    R.zbuf = { zbuf: zb, w: z.width, h: z.height };
    if (R.ok) { upload(0, R.tScene, scene); upload(4, R.tAlpha, alpha); upload(3, R.tRefl, refl); upload(7, R.tSun, sun); }
  });
};
// 구운 장면 그림에서 지금 화면이 차지하는 비율 [가로, 세로]
R.crop = function (aspect) {
  if (!R.bake || !R.cam) return [1, 1];
  const B = R.bake.B, fn = R.cam.fn;
  return [aspect * B.fn / (fn * B.aspect), B.fn / fn];
};
R.setTextures = function (depth) {
  if (R.ok) upload(1, R.tDepth, depth);
};
// cam: { pos:[x,y,z], fw:[...], up:[...], fn, ww }
R.setCamera = function (cam) {
  R.cam = cam; R.base2d = null;
  if (!R.ok) return;
  const gl = R.gl, u = R.u, L = FG.LIGHT;
  gl.useProgram(R.prog);
  gl.uniform3fv(u.uCam, cam.pos); gl.uniform3fv(u.uFw, cam.fw); gl.uniform3fv(u.uUp, cam.up); gl.uniform3f(u.uL, L[0], L[1], L[2]);
  gl.uniform1f(u.uFn, cam.fn); gl.uniform1f(u.uWW, cam.ww);
};
R.resize = function (w, h, scale) {
  R.scale = scale;
  R.canvas.width = Math.max(2, Math.round(w * scale)); R.canvas.height = Math.max(2, Math.round(h * scale));
  if (R.ok) R.gl.viewport(0, 0, R.canvas.width, R.canvas.height);
  R.base2d = null;
};
// ripples: [{X, Y(세계 좌표), age, amp}]
R.render = function (t, aspect, shadowCanvas, ripples, dim) {
  if (!R.ok) return R.render2d(shadowCanvas, dim);
  const gl = R.gl;
  if (gl.isContextLost()) return;
  gl.useProgram(R.prog);
  gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, R.tShadow);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, shadowCanvas);
  R.rip.fill(0);
  for (let i = 0; i < Math.min(12, ripples.length); i++) {
    const r = ripples[ripples.length - 1 - i];
    R.rip[i * 4] = r.X; R.rip[i * 4 + 1] = r.Y; R.rip[i * 4 + 2] = r.age; R.rip[i * 4 + 3] = r.amp;
  }
  const cr = R.crop(aspect);
  gl.uniform4fv(R.u.uRip, R.rip);
  gl.uniform2f(R.u.uCrop, cr[0], cr[1]);
  gl.uniform1f(R.u.uT, t); gl.uniform1f(R.u.uA, aspect); gl.uniform1f(R.u.uDim, dim);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
};

// ---------- WebGL이 없을 때: 구운 장면에 물빛만 입혀 그림 ----------
function rowWorldY(v) {
  const c = R.cam, A = R.canvas.width / R.canvas.height, b = (0.5 - v) / c.fn;
  const ry = c.fw[1] + c.up[1] * b, rz = c.fw[2] + c.up[2] * b;
  if (rz >= -1e-4) return null;
  const t = -c.pos[2] / rz;
  return { Y: c.pos[1] + ry * t, half: 0.5 * A / c.fn * t };
}
function warp(g, src, w, h, step) {
  const c = R.cam;
  for (let y = 0; y < h; y += step) {
    const r = rowWorldY((y + step / 2) / h); if (!r || r.Y < 0 || r.Y > 1) continue;
    const xl = c.pos[0] - r.half, xr = c.pos[0] + r.half;
    g.drawImage(src, xl / c.ww * src.width, r.Y * src.height, (xr - xl) / c.ww * src.width, 1, 0, y, w, step);
  }
}
const aces = x => Math.min(1, Math.max(0, (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14)));
function flat2d() {
  const b = R.bake, w = b.scene.width >> 1, h = b.scene.height >> 1;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.drawImage(b.alpha, 0, 0, w, h); const al = g.getImageData(0, 0, w, h).data;
  g.drawImage(b.scene, 0, 0, w, h); const id = g.getImageData(0, 0, w, h), d = id.data;
  for (let i = 0; i < d.length; i += 4) {
    let r = d[i] / 255, gg = d[i + 1] / 255, bb = d[i + 2] / 255;
    const a = al[i] / 255;
    if (a < 0.995) {
      const dp = a * 0.3 * 3, er = Math.exp(-dp * 2.6), eg = Math.exp(-dp * 1.15), eb = Math.exp(-dp * 1.45);
      r = r * er + 0.03 * (1 - er) + 0.05; gg = gg * eg + 0.085 * (1 - eg) + 0.06; bb = bb * eb + 0.065 * (1 - eb) + 0.06;
    }
    r = aces(r * 0.92); gg = aces(gg * 0.92); bb = aces(bb * 0.92);
    const l = r * 0.3 + gg * 0.55 + bb * 0.15;
    d[i] = (l + (r - l) * 0.92) * 1.02 * 255; d[i + 1] = (l + (gg - l) * 0.92) * 255; d[i + 2] = (l + (bb - l) * 0.92) * 0.97 * 255;
  }
  g.putImageData(id, 0, 0);
  return c;
}
R.render2d = function (shadowCanvas, dim) {
  const g = R.ctx2d; if (!g || !R.bake || !R.cam) return;
  const w = R.canvas.width, h = R.canvas.height;
  if (!R.base2d) {
    if (!R.flat) R.flat = flat2d();
    const F = R.flat, [cx, cy] = R.crop(w / h);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    c.getContext('2d').drawImage(F, (0.5 - cx / 2) * F.width, (0.5 - cy / 2) * F.height, cx * F.width, cy * F.height, 0, 0, w, h);
    R.base2d = c;
  }
  g.drawImage(R.base2d, 0, 0);
  g.globalAlpha = 0.8; warp(g, shadowCanvas, w, h, 2); g.globalAlpha = 1;
  if (dim > 0) { g.fillStyle = `rgba(0,0,0,${dim * 0.45})`; g.fillRect(0, 0, w, h); }
};
R.invalidate2d = () => { R.base2d = null; };
FG.GLR = R;
})();
