'use strict';
// WebGL 렌더러
// 1) 처음 한 번: 계곡 전체(자갈 한 알 한 알, 큰 바위, 건너편 숲과 나무)를 진짜 3D 높이 지형으로 광선 추적해
//    햇빛·그림자·나뭇잎 그늘·주변광 가림까지 계산한 장면 그림과, 물에 비칠 거울 장면을 구워 둔다.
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
// ---------- 매 프레임: 물 ----------
const FS = `precision highp float;
varying vec2 vUv;
uniform sampler2D uScene, uRefl, uDepth, uShadow, uSun;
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
  vec4 sc = texture2D(uScene, uv);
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
    vec4 b = texture2D(uScene, uv + duv);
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
    vec3 rc = texture2D(uRefl, uv + vec2(n.x, -n.y)*0.045).rgb;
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

// ---------- 처음 한 번: 3D 장면 광선 추적 ----------
// uMode 0 화면 장면, 1 바닥 햇빛 지도(세계 좌표), 2 바위 깊이(가림 판정용), 3 물에 비친 거울 장면
const SCENE_FS = `precision highp float;
uniform sampler2D uDep, uOver, uRockH;
uniform vec3 uCam, uFw, uUp, uL;
uniform float uFn, uA, uWW, uMode;
uniform vec2 uSize, uRockSz;
uniform vec4 uRockC[16];
${NOISE}
float fbm4(vec2 p){ float s = 0., a = 0.5; for (int i = 0; i < 4; i++){ s += a*vn(p); p = p*2.03 + vec2(1.7, 9.2); a *= 0.5; } return s/0.9375; }
const float TC = 0.42;   // 나무 칸
const float DS = 0.2;    // 물 깊이 (보이는 깊이, 굴절로 얕아 보임)
float bankTop(float u){ return 0.15 + 0.03*sin(u*6.1 + 1.3) + 0.018*sin(u*13.7 + 0.4) + 0.007*sin(u*31. + 2.); }
float bankBot(float u){ return 0.775 + 0.022*sin(u*5.3 + 2.1) + 0.012*sin(u*15.1) + 0.005*sin(u*37. + 1.); }
float bankD(vec2 p){ return -p.y + 0.03*sin(p.x*2.7 + 1.) + 0.015*sin(p.x*6.9 + 2.); }
float bankBase(vec2 p, float d){
  float s = 0.07 + 0.07*vn(vec2(p.x*1.3, 3.7));
  float h = s*smoothstep(0.05, 0.27, d + (vn(p*5.) - 0.5)*0.06);
  h += 0.0042*log(1. + exp((d - 0.27)/0.06));
  h += (fbm4(p*2.3) - 0.5)*0.07*smoothstep(0.06, 0.35, d);
  return h;
}
float depS(vec2 p){ return (texture2D(uDep, vec2(clamp(p.x/uWW, 0., 1.), clamp(p.y, 0., 1.))).r - 0.25)/0.75; }
// 큰 지형: 물속 바닥, 양쪽 물가 비탈, 건너편 둑
float macro(vec2 p, out float dep, out float d){
  float u = p.x/uWW;
  dep = depS(p);
  float ef = bankTop(u) - p.y, en = p.y - bankBot(u);
  float z = -max(dep, 0.)*DS + max(ef, 0.)*0.07 + max(en, 0.)*0.12;
  d = bankD(p);
  if (d > 0.) z += bankBase(p, d);
  return z;
}
// ---- 자갈 한 겹 ----
float layer(vec2 p, float cell, float rmin, float rmax, float hk, out vec2 id, out vec2 lq, out float hn){
  vec2 g = p/cell, gi = floor(g);
  float best = 0.0; id = vec2(-99.0); lq = vec2(0.0); hn = 0.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 c = gi + vec2(float(i), float(j));
    vec2 r = h22(c), r2 = h22(c + 17.17);
    if (r2.x < 0.07) continue;
    vec2 q = g - (c + 0.5 + (r - 0.5)*0.6);
    float a = r2.y*6.2832, ca = cos(a), sa = sin(a);
    vec2 qr = vec2(ca*q.x + sa*q.y, -sa*q.x + ca*q.y);
    float rad = mix(rmin, rmax, h21(c + 3.3));
    qr.y /= mix(0.58, 1.0, h21(c + 5.1));
    float an = atan(qr.y, qr.x);
    float d = length(qr)/rad*(1.0 + 0.06*sin(an*2.0 + r.x*6.28) + 0.04*sin(an*3.0 + r.y*6.28));
    if (d < 1.0) {
      float n = pow(1.0 - d*d, 0.6);
      float hh = n*rad*hk*mix(0.7, 1.0, r.y);
      if (hh > best) { best = hh; id = c; lq = qr/rad; hn = n; }
    }
  }
  return best*cell;
}
float pebbles(vec2 p, float m, out vec2 id, out vec2 lq, out float hn, out float lay){
  vec2 id1, lq1, id2, lq2, id3, lq3; float hn1, hn2, hn3;
  float a = layer(p, 0.032, 0.36, 0.64, 0.6, id1, lq1, hn1);
  float b = layer(p + vec2(3.7, 1.3), 0.011, 0.32, 0.62, 0.55, id2, lq2, hn2)*0.8;
  float c = 0.0; id3 = vec2(0.0); lq3 = vec2(0.0); hn3 = 0.0;
  if (m > 0.01) c = layer(p + vec2(7.1, 2.9), 0.09, 0.3, 0.58, 0.45, id3, lq3, hn3)*m;
  float s = vn(p*700.0)*0.0004;
  lay = 0.0; id = vec2(-1.0); lq = vec2(0.0); hn = 0.0;
  if (c >= a && c >= b && c > s) { id = id3 + 900.0; lq = lq3; hn = hn3; lay = 3.0; }
  else if (a >= b && a > s) { id = id1; lq = lq1; hn = hn1; lay = 1.0; }
  else if (b > s) { id = id2 + 500.0; lq = lq2; hn = hn2; lay = 2.0; }
  return max(max(max(a, b), c), s) - 0.003;
}
// ---- 큰 바위 (자바스크립트가 만든 16비트 높이 지도, 직접 쌍선형 보간) ----
float rdec(vec2 i){ vec4 t = texture2D(uRockH, (i + 0.5)/uRockSz); return t.a > 0.5 ? (t.r*65280. + t.g*255.)/65535.*0.25 - 0.06 : -0.06; }
float rockH(vec2 p, out float idx){
  idx = 0.;
  if (p.y < -0.02 || p.y > 1.02 || p.x < -0.02 || p.x > uWW + 0.02) return -1.;
  vec2 q = vec2(p.x/uWW, p.y)*uRockSz - 0.5, i = floor(q), f = fract(q);
  vec4 c = texture2D(uRockH, (i + 0.5)/uRockSz);
  if (c.a < 0.5 && texture2D(uRockH, (i + 1.5)/uRockSz).a < 0.5) return -1.;
  idx = floor(c.b*255. + 0.5);
  float h = mix(mix(rdec(i), rdec(i + vec2(1., 0.)), f.x), mix(rdec(i + vec2(0., 1.)), rdec(i + vec2(1., 1.)), f.x), f.y);
  if (h > -0.005) h += (vn(p*230.) - 0.5)*0.0006 + (vn(p*80.) - 0.5)*0.0018 + (vn(p*30.) - 0.5)*0.003;
  return h;
}
// ---- 숲 ----
vec3 trunk(vec2 c){
  vec2 o = (c + 0.3 + 0.4*h22(c + 11.3))*TC;
  float r = 0.026 + 0.05*h21(c + 1.7)*h21(c + 2.9) + 0.012*h21(c + 4.1);
  float on = step(h21(c + 0.31), 0.7)*step(0.3 + 0.08*sin(o.x*2.3 + 1.), bankD(o));
  return vec3(o, r*on);
}
// 숲 바닥 위에 얹히는 것: 뿌리 둔덕, 이끼 바위, 고사리 덤불. typ 2 바위, 3 덤불
float forestAdd(vec2 p, float d, float det, out float typ, out vec3 inf){
  typ = 0.; inf = vec3(0.);
  float h = 0.;
  vec2 ci = floor(p/TC); vec3 tr = trunk(ci);
  if (tr.z > 0.) {
    vec2 dv = p - tr.xy; float dt = length(dv), an = atan(dv.y, dv.x);
    float rt = pow(abs(cos(an*2.5 + ci.x*1.7)), 6.);
    float m = 1.4*tr.z*exp(-max(dt - tr.z, 0.)/(tr.z*(0.35 + 1.1*rt)));
    h += m; inf.x = m/tr.z;
  }
  h += (vn(p*90.)*0.6 + vn(p*230.)*0.4 - 0.5)*0.008*smoothstep(0.03, 0.12, d)*det;
  float base = h;
  vec2 g = p/0.32, gi = floor(g); float rb = 0., rr = 1., near = 0.; vec2 rid = vec2(0.);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++){
    vec2 c = gi + vec2(float(i), float(j));
    if (h21(c + 5.5) > 0.42) continue;
    vec2 ow = (c + 0.5 + (h22(c + 3.) - 0.5)*0.5)*0.32;
    float dd = bankD(ow);
    if (dd < 0.05 || dd > 1.4) continue;
    float r = 0.04 + 0.07*h21(c + 2.2)*h21(c + 4.4) + 0.025*h21(c + 6.6);
    vec2 q = (p - ow)/r; float a = h21(c + 8.)*6.28, ca = cos(a), sa = sin(a);
    q = vec2(ca*q.x + sa*q.y, -sa*q.x + ca*q.y); q.y *= 1.3;
    float an = atan(q.y, q.x), L = length(q)*(1. + 0.09*sin(an*3. + c.x*2.) + 0.05*sin(an*5. + c.y*3.));
    near = max(near, smoothstep(1.45, 1.0, L));
    if (L < 1.) { float hh = r*(0.3 + 0.22*h21(c + 9.))*pow(1. - L*L, 0.45); if (hh > rb) { rb = hh; rid = c; rr = r; } }
  }
  if (rb > 0.) rb += ((vn(p*38.) - 0.5)*0.012 + (vn(p*120.) - 0.5)*0.004)*det*smoothstep(0., 0.01, rb);
  float bh = 0.;
  float fd = smoothstep(0.08, 0.3, d)*smoothstep(0.3, 0.62, vn(p*1.7 + 4.))*0.9;
  if (fd > 0.01) {
    vec2 g2 = p/0.11, gj = floor(g2);
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++){
      vec2 c = gj + vec2(float(i), float(j));
      if (h21(c + 4.4) > fd) continue;
      float r = 0.5 + 0.45*h21(c + 6.2);
      float q = length(g2 - c - 0.25 - 0.5*h22(c + 2.))/r;
      if (q < 1.) bh = max(bh, 0.065*r*(0.4 + 0.7*h21(c + 1.3))*pow(1. - q*q, 0.7));
    }
    if (bh > 0.) bh = max(0., bh + (vn(p*45.) - 0.5)*0.012*det*smoothstep(0., 0.02, bh));
  }
  h = base; inf.y = near;
  if (rb > 0.002 && base + rb*0.92 > h) { h = base + rb*0.92; typ = 2.; inf = vec3(inf.x, rb/rr, h21(rid)); }
  if (bh > 0.002 && base + bh > h) { h = base + bh; typ = 3.; inf = vec3(inf.x, bh, vn(p*3.)); }
  return h;
}
// ---- 전체 높이 ----  typ 0 땅(자갈·흙), 1 큰 바위, 2 숲 바위, 3 덤불
float Hf(vec2 p, float det, out float typ, out vec3 inf){
  float dep, d; float z = macro(p, dep, d);
  typ = 0.; inf = vec3(0.);
  float pa = 1. - smoothstep(0.02, 0.1, d);
  if (pa > 0.01 && det > 0.5) { vec2 a, b; float c, e; z += pebbles(p, smoothstep(0.1, -0.06, dep), a, b, c, e)*pa; }
  if (d > 0.02) { float ft; vec3 fi; float fa = forestAdd(p, d, det, ft, fi); z += fa; typ = ft; inf = fi; }
  float ri; float rh = rockH(p, ri);
  if (rh > z) { z = rh; typ = 1.; inf = vec3(ri, 0., 0.); }
  return z;
}
float Hs(vec2 p){ float a; vec3 b; return Hf(p, 1., a, b); }
float Hc(vec2 p){ float a; vec3 b; return Hf(p, 0., a, b); }
// 광선 진행용: 위쪽 경계를 먼저 보고 멀면 크게 건너뜀
float Hm(vec3 q){
  float dep, d; float z = macro(q.xy, dep, d), ri;
  float ub = z + (d > 0.02 ? 0.2 : 0.028);
  ub = max(ub, rockH(q.xy, ri) + 0.003);
  if (q.z > ub + 0.003) return ub;
  return Hs(q.xy);
}
// ---- 햇빛 ----
float canopy(vec3 p){
  vec2 q = p.xy + uL.xy*(2.1 - p.z)/uL.z;
  float cover = mix(0.36, 0.52, smoothstep(0.05, -0.5, p.y));
  cover = mix(cover, 0.24, smoothstep(0.78, 0.95, p.y));
  q += vec2(0.37, 0.71);
  float n = vn(q*5.)*0.24 + vn(q*11. + 3.)*0.3 + vn(q*24. + 7.)*0.26 + vn(q*52. + 1.)*0.2;
  float thr = mix(0.62, 0.4, cover);
  return 1. - smoothstep(thr - 0.03, thr + 0.03, n);
}
float trunkSh(vec3 p){
  vec2 d = normalize(uL.xy), o = p.xy;
  float smax = (2.1 - p.z)*length(uL.xy)/uL.z;
  vec2 g = o/TC, c = floor(g);
  vec2 st = vec2(d.x > 0. ? 1. : -1., d.y > 0. ? 1. : -1.);
  vec2 dd = vec2(abs(d.x) < 1e-5 ? 1e-5*st.x : d.x, abs(d.y) < 1e-5 ? 1e-5*st.y : d.y);
  vec2 tM = (c + max(st, 0.) - g)/dd, tD = abs(1./dd);
  float sh = 1.;
  for (int i = 0; i < 18; i++){
    vec3 tr = trunk(c);
    if (tr.z > 0.) {
      vec2 oc = o - tr.xy; float b = dot(oc, d);
      if (b < 0. && -b < smax) {
        float perp = sqrt(max(dot(oc, oc) - b*b, 0.)), pen = 0.004 + 0.018*(-b);
        sh = min(sh, mix(1., smoothstep(tr.z - pen, tr.z + pen, perp), 0.75*smoothstep(smax, smax*0.55, -b)));
      }
    }
    if (min(tM.x, tM.y)*TC > smax) break;
    if (tM.x < tM.y) { tM.x += tD.x; c.x += st.x; } else { tM.y += tD.y; c.y += st.y; }
  }
  return sh;
}
// 지형이 드리우는 부드러운 그림자 (자갈끼리, 바위, 둑)
float hShadow(vec3 ro, float det){
  float res = 1., t = 0.0012;
  for (int i = 0; i < 30; i++){
    vec3 q = ro + uL*t;
    if (q.z > 0.45) break;
    float h = q.z - (det > 0.5 ? Hs(q.xy) : Hc(q.xy));
    res = min(res, 10.*h/t);
    if (res < 0.02) break;
    t += clamp(h*0.6, 0.0012, 0.06);
  }
  return clamp(res, 0., 1.);
}
float trunkRay(vec3 ro, vec3 rd, out vec3 tc){
  float l2 = length(rd.xy); vec2 d = rd.xy/max(l2, 1e-5), o = ro.xy;
  tc = vec3(0.);
  if (d.y > -0.05) return 1e3;
  float s0 = max(0., (o.y + 0.25)/(-d.y));
  vec2 g = (o + d*s0)/TC, c = floor(g);
  vec2 st = vec2(d.x > 0. ? 1. : -1., d.y > 0. ? 1. : -1.);
  vec2 dd = vec2(abs(d.x) < 1e-5 ? 1e-5*st.x : d.x, abs(d.y) < 1e-5 ? 1e-5*st.y : d.y);
  vec2 tM = (c + max(st, 0.) - g)/dd, tD = abs(1./dd);
  for (int i = 0; i < 22; i++){
    vec3 tr = trunk(c);
    if (tr.z > 0.) {
      vec2 oc = o - tr.xy; float b = dot(oc, d), h = b*b - dot(oc, oc) + tr.z*tr.z;
      if (h > 0.) { float s = -b - sqrt(h); if (s > 0.) { tc = tr; return s/l2; } }
    }
    if (tM.x < tM.y) { tM.x += tD.x; c.x += st.x; } else { tM.y += tD.y; c.y += st.y; }
  }
  return 1e3;
}
vec2 leaves(vec2 p, float sc){
  vec2 lg = p/sc, li = floor(lg); vec2 best = vec2(0.);
  for (int j = 0; j <= 1; j++) for (int i = 0; i <= 1; i++){
    vec2 c = li + vec2(float(i), float(j)), dv = lg - c - h22(c + 9.)*0.9 + 0.45;
    float a = h21(c + 3.)*6.28; dv = vec2(cos(a)*dv.x + sin(a)*dv.y, -sin(a)*dv.x + cos(a)*dv.y);
    float v = 1. - length(dv*vec2(1., 2.2));
    if (v > best.x) best = vec2(v, h21(c + 5.));
  }
  return best;
}
// 3방향 투영 노이즈 (가파른 면에서도 늘어나지 않게)
float tri(vec3 p, vec3 n, float f){
  vec3 w = n*n; w /= (w.x + w.y + w.z);
  return vn(p.xy*f)*w.z + vn(p.xz*f + 3.1)*w.y + vn(p.yz*f + 7.7)*w.x;
}
float tri3(vec3 p, vec3 n, float f){ return tri(p, n, f)*0.57 + tri(p, n, f*2.03)*0.29 + tri(p, n, f*4.1)*0.14; }
const vec3 SUNC = vec3(1.02, 0.95, 0.81);
const vec3 AMB = vec3(0.33, 0.39, 0.42);
// ---- 표면 색 ----
vec3 shadeHit(vec3 p, vec3 rd, float t){
  float typ; vec3 inf;
  float h = Hf(p.xy, 1., typ, inf);
  float e = 0.0005 + 0.0002*t;
  vec3 n = normalize(vec3(Hs(p.xy - vec2(e, 0.)) - Hs(p.xy + vec2(e, 0.)), Hs(p.xy - vec2(0., e)) - Hs(p.xy + vec2(0., e)), 2.*e));
  float dep, d; float mz = macro(p.xy, dep, d);
  float sh = hShadow(p + n*0.0006, 1.);
  float vis = canopy(p)*trunkSh(p);
  // 주변광 가림: 둘레 높이를 재어 움푹한 곳은 어둡게
  float occ = 0.;
  for (int k = 0; k < 6; k++){
    float a = float(k)*1.047 + 0.3, r = k < 3 ? 0.005 : 0.016;
    occ += clamp((Hs(p.xy + vec2(cos(a), sin(a))*r) - p.z)/r*0.7, 0., 1.);
  }
  float ao = 1. - occ/6.*0.85;
  vec3 alb = vec3(0.5); float trl = 0., spec = 0., wv = 1.;
  float u = p.x/uWW;
  if (typ > 2.5) {
    vec2 tp2 = vec2(p.x, p.y - p.z*2.2);
    vec2 lf = leaves(tp2, 0.013), lf2 = leaves(tp2*1.7 + 3.1, 0.013);
    float cl = max(clamp(lf.x, 0., 1.), clamp(lf2.x, 0., 1.)*0.8);
    float lid = lf.x > lf2.x ? lf.y : lf2.y;
    alb = mix(vec3(0.075, 0.12, 0.045), vec3(0.17, 0.23, 0.08), inf.z*0.6 + lid*0.4)*(0.45 + 0.9*smoothstep(0., 0.5, cl));
    n = normalize(n + vec3((lf.y - 0.5)*0.8, (fract(lf.y*7.3) - 0.5)*0.8, 0.)*smoothstep(0., 0.3, cl));
    ao *= mix(0.35, 1., smoothstep(0., 0.12, inf.y))*(0.55 + 0.45*cl);
    trl = 1.;
  } else if (typ > 1.5) {
    float gn = vn(p.xy*55.)*0.5 + vn(p.xy*160.)*0.3 + vn(vec2(p.x*20. + p.z*30., p.y*20.))*0.2;
    alb = mix(vec3(0.43, 0.42, 0.39), vec3(0.58, 0.57, 0.53), inf.z)*(0.72 + 0.5*gn);
    float moss = smoothstep(0.55, 0.9, n.z + (vn(p.xy*14.) - 0.5)*0.5)*smoothstep(0.2, 0.6, vn(p.xy*4. + inf.z*9.) + 0.25);
    alb = mix(alb, vec3(0.16, 0.24, 0.06)*(0.75 + 0.6*vn(p.xy*90.)), moss*0.9);
    alb = mix(alb, vec3(0.62, 0.64, 0.56), smoothstep(0.72, 0.8, vn(p.xy*30. + 5.))*0.4*(1. - moss));
  } else if (typ > 0.5) {
    // 큰 화강암 바위: 운모 반짝이, 지의류, 이끼, 갈라진 틈, 물에 젖은 아랫단
    vec4 rc = uRockC[0];
    for (int k = 0; k < 16; k++) if (float(k) == inf.x - 1.) rc = uRockC[k];
    vec3 rp = vec3(p.xy, max(p.z, 0.)) + rc.a;
    float m1 = tri3(rp, n, 30.), m2 = tri(rp, n, 170.);
    float mica = smoothstep(0.8, 0.92, tri(rp, n, 700.))*0.18 - smoothstep(0.84, 0.94, tri(rp + 5., n, 520.))*0.22;
    float g1 = tri(rp + 2., n, 380.);
    alb = rc.rgb*0.92*(0.66 + 0.52*m1 + (m2 - 0.5)*0.18 + mica);
    alb *= 1. - smoothstep(0.68, 0.8, g1)*0.32 + smoothstep(0.24, 0.14, g1)*0.12;
    alb *= 1. - smoothstep(0.45, 0.8, vn(vec2((rp.x + rp.y)*30., rp.z*3.5)))*0.28*(1. - n.z*n.z);
    alb *= 1. - smoothstep(0.7, 0.85, tri(rp + 9., n, 60.))*0.35*smoothstep(0.3, 0.7, tri(rp, n, 7.));
    float lich = smoothstep(0.6, 0.72, tri3(rp + 7., n, 24.))*smoothstep(0.2, 0.6, n.z);
    alb = mix(alb, vec3(0.74, 0.76, 0.68), lich*0.5);
    float moss = smoothstep(0.64, 0.74, tri3(rp + 3., n, 13.))*smoothstep(0.55, 0.85, n.z);
    alb = mix(alb, vec3(0.3, 0.34, 0.18), moss*0.45);
    float crack = smoothstep(0.965, 0.995, 1. - abs(tri(rp, n, 48.)*2. - 1.))*0.5*smoothstep(0.5, 0.75, tri(rp, n, 9.));
    float wet = smoothstep(0.014 + 0.008*vn(p.xy*70.), 0., p.z);
    alb *= (1. - crack*0.45)*(1. - wet*0.45);
    ao *= 1. - crack*0.3;
    spec = 0.05 + wet*0.5;
  } else {
    // 자갈 (화강암 위주) 과 모래
    vec2 id, lq; float hn, lay;
    float m = smoothstep(0.1, -0.06, dep);
    pebbles(p.xy, m, id, lq, hn, lay);
    float k = h21(id*1.37 + 0.5);
    vec3 c = k < 0.32 ? vec3(0.62, 0.61, 0.58) : k < 0.5 ? vec3(0.66, 0.61, 0.53) : k < 0.64 ? vec3(0.4, 0.41, 0.41)
      : k < 0.8 ? vec3(0.53, 0.54, 0.51) : k < 0.9 ? vec3(0.57, 0.5, 0.44) : vec3(0.8, 0.8, 0.77);
    c *= 0.84 + 0.3*h21(id + 7.7);
    c *= 0.88 + 0.22*(vn(p.xy*420.0 + id*13.0)*0.7 + vn(p.xy*1100.0)*0.3);
    c *= mix(vec3(1.), vec3(1.05, 1.0, 0.92), h21(id + 4.4))*(0.94 + 0.12*vn(lq*2.5 + id));
    float spk = h21(floor(p.xy*1500.0));
    c *= spk > 0.97 ? 0.8 : spk < 0.015 ? 1.12 : 1.0;
    float va = h21(id + 2.2)*3.14;
    float vein = smoothstep(0.12, 0.0, abs(sin((lq.x*cos(va) + lq.y*sin(va))*4.0 + vn(lq*3.0 + id)*2.0)));
    c = mix(c, vec3(0.88, 0.87, 0.83), vein*step(0.72, h21(id + 9.1))*0.75*step(0.5, lay));
    vec3 sand = mix(vec3(0.62, 0.58, 0.5), vec3(0.48, 0.45, 0.38), vn(p.xy*300.0))*(0.85 + 0.3*vn(p.xy*1500.0));
    if (lay < 0.5) c = sand;
    float wet = smoothstep(-0.07, 0.0, dep), under = smoothstep(0.0, 0.05, dep);
    c = mix(c, pow(c, vec3(1.25))*0.9, wet);
    float film = smoothstep(0.3, 0.7, vn(p.xy*40.0 + id*0.37))*under*smoothstep(0.3, 0.9, n.z)*step(0.5, lay);
    c = mix(c, c*vec3(1.06, 0.92, 0.66), under*0.5);
    c = mix(c, vec3(0.44, 0.36, 0.18), film*0.45);
    c = mix(c, vec3(0.3, 0.29, 0.2), smoothstep(0.4, 1.0, dep)*0.4);
    float dry = smoothstep(-0.02, -0.12, dep), near = step(0.5, p.y);
    c = mix(c, mix(c, vec3(dot(c, vec3(0.333))), 0.45)*1.1 + 0.035, dry*mix(0.65, 1.0, near));
    // 건너편 자갈밭: 이끼와 풀 포기
    float ef = bankTop(u) - p.y;
    float gp = smoothstep(0.01, 0.07, ef)*smoothstep(0.35, 0.65, vn(p.xy*9.) + (1. - hn)*0.3*step(0.5, lay) + (lay < 0.5 ? 0.25 : 0.));
    c = mix(c, mix(vec3(0.17, 0.24, 0.07), vec3(0.3, 0.34, 0.12), vn(p.xy*60.))*(0.7 + 0.6*vn(p.xy*vec2(400., 120.))), gp*0.85);
    c = mix(c, vec3(0.46, 0.5, 0.32), smoothstep(0.55, 0.8, vn(p.xy*60.0 + id))*dry*(1.0 - near)*step(0.5, lay)*0.45);
    alb = c;
    spec = wet*(1. - under)*0.35*step(0.5, lay);
    // 숲 바닥으로 이어짐
    float fw = smoothstep(0.02, 0.1, d + (vn(p.xy*18.) - 0.5)*0.04);
    if (fw > 0.) {
      vec2 pq = vec2(p.x, p.y - p.z*2.2);
      vec2 lfa = leaves(pq, 0.011);
      float lc = lfa.y;
      vec3 litter = lc < 0.3 ? vec3(0.36, 0.25, 0.14) : lc < 0.55 ? vec3(0.27, 0.19, 0.11) : lc < 0.75 ? vec3(0.42, 0.33, 0.19) : vec3(0.2, 0.16, 0.11);
      litter *= (0.75 + 0.5*vn(pq*240.))*mix(0.55, 1., smoothstep(-0.1, 0.25, lfa.x));
      vec3 soil = vec3(0.2, 0.16, 0.11)*(0.8 + 0.4*vn(pq*40.));
      vec3 moss = mix(vec3(0.13, 0.2, 0.05), vec3(0.24, 0.31, 0.08), vn(pq*25.))*(0.75 + 0.5*vn(pq*130.));
      vec3 grass = mix(vec3(0.17, 0.23, 0.07), vec3(0.3, 0.33, 0.13), vn(pq*60.))*(0.7 + 0.6*vn(pq*vec2(400., 120.)));
      vec3 fa = mix(litter, soil, smoothstep(0.55, 0.8, vn(pq*7.))*0.6);
      fa = mix(fa, moss, smoothstep(0.45, 0.7, vn(pq*3.5 + 2.) + (n.z - 0.8)*0.6)*0.85);
      fa = mix(fa, grass, smoothstep(0.08, 0.16, d)*smoothstep(0.24, 0.1, d)*smoothstep(0.35, 0.6, vn(pq*6.)));
      fa = mix(fa, vec3(0.18, 0.16, 0.12), smoothstep(0.3, 1.2, inf.x)*0.6);
      alb = mix(alb, fa, fw);
      ao *= 1. - 0.35*smoothstep(0.2, 1.3, inf.x)*fw - 0.45*inf.y*fw;
      spec *= 1. - fw;
    }
    // 그려 둔 낙엽과 나뭇가지
    if (p.y > bankTop(u) + 0.01 && p.y < 1.) { vec4 ov = texture2D(uOver, vec2(u, p.y)); alb = mix(alb, ov.rgb, ov.a); }
  }
  float dif = trl > 0.5 ? max(dot(n, uL)*0.7 + 0.3, 0.) : max(dot(n, uL), 0.);
  float sun = sh*vis;
  vec3 lin = SUNC*dif*sun + AMB*(0.55 + 0.45*n.z)*ao + vec3(0.2, 0.18, 0.12)*ao*(0.5 - 0.5*n.z) + vec3(0.07, 0.07, 0.05)*ao;
  vec3 col = alb*lin;
  col += alb*vec3(0.8, 1.1, 0.35)*(0.2 + 0.45*max(-dot(n, uL), 0.))*vis*trl;
  col += vec3(1., 0.97, 0.9)*pow(max(dot(reflect(rd, n), uL), 0.), 30.)*spec*sun*0.8;
  col = mix(col, vec3(0.36, 0.44, 0.42), smoothstep(1.5, 3.2, t)*0.3);
  return col;
}
vec3 shadeTrunk(vec3 p, vec3 tc, vec3 rd, float t){
  vec2 nr = normalize(p.xy - tc.xy), tg = vec2(-nr.y, nr.x);
  float an = atan(nr.y, nr.x), u = an*tc.z;
  vec2 ci = floor(tc.xy/TC);
  float sp = h21(ci + 7.7);
  float d1, d2; float zb = macro(tc.xy, d1, d2), hz = p.z - zb;
  float sc = sp < 0.5 ? 1. : 0.6;
  float r1 = vn(vec2(u*70.*sc, p.z*5.)), r2 = vn(vec2((u + 0.002)*70.*sc, p.z*5.));
  vec3 n = normalize(vec3(nr + tg*(r2 - r1)*3.5, (vn(vec2(u*70.*sc, p.z*5. + 0.05)) - r1)*0.6));
  float crev = smoothstep(0.3, 0.7, r1*0.6 + vn(vec2(u*160., p.z*14.))*0.4);
  vec3 bark = sp < 0.5 ? mix(vec3(0.25, 0.17, 0.12), vec3(0.54, 0.38, 0.26), crev) : mix(vec3(0.22, 0.21, 0.19), vec3(0.52, 0.5, 0.45), crev);
  float lich = smoothstep(0.62, 0.78, vn(vec2(u*30., p.z*3.) + ci*7.))*step(0.5, sp);
  bark = mix(bark, vec3(0.55, 0.58, 0.5), lich*0.5);
  float mo = smoothstep(0.24, 0.0, hz + (vn(vec2(u*25., p.z*6.)) - 0.5)*0.12)*(0.35 + 0.65*smoothstep(-0.4, 0.7, nr.y));
  bark = mix(bark, vec3(0.14, 0.21, 0.05)*(0.7 + 0.6*vn(vec2(u*90., p.z*25.))), mo*0.85);
  float vis = canopy(p)*trunkSh(p + vec3(nr*0.01, 0.));
  float ao = 0.55 + 0.45*smoothstep(0.0, 0.25, hz);
  vec3 lin = SUNC*max(dot(n, uL), 0.)*vis + AMB*(0.75 + 0.2*n.z)*ao + vec3(0.18, 0.16, 0.11)*ao;
  vec3 col = bark*lin;
  float rim = pow(1. - abs(dot(n.xy, -normalize(rd.xy))), 3.)*max(dot(normalize(n.xy), normalize(uL.xy)), 0.);
  col += vec3(1., 0.95, 0.8)*rim*0.35*vis;
  return mix(col, vec3(0.36, 0.44, 0.42), smoothstep(1.5, 3.2, t)*0.3);
}
// 잎 사이로 보이는 하늘 (물에 비친 모습)
vec3 skyCanopy(vec3 ro, vec3 rd){
  float tz = (2.1 - ro.z)/max(rd.z, 0.02);
  vec2 q = ro.xy + rd.xy*tz + vec2(0.37, 0.71);
  float cover = mix(0.4, 0.6, smoothstep(0.2, -1.2, q.y - 0.37));
  float n = vn(q*5.)*0.24 + vn(q*11. + 3.)*0.3 + vn(q*24. + 7.)*0.26 + vn(q*52. + 1.)*0.2;
  float thr = mix(0.62, 0.4, cover);
  float gap = 1. - smoothstep(thr - 0.05, thr + 0.05, n);
  vec3 sky = mix(vec3(0.86, 0.9, 0.92), vec3(0.52, 0.66, 0.84), clamp(rd.z, 0., 1.))*1.15;
  float sd = max(dot(rd, uL), 0.);
  vec3 lv = mix(vec3(0.05, 0.08, 0.035), vec3(0.2, 0.3, 0.07), vn(q*30.)*0.6 + pow(sd, 3.)*0.6);
  return mix(lv, sky, gap);
}
// 광선 추적: 맞은 곳 t, kind 1 지형 2 나무줄기 0 없음
float trace(vec3 ro, vec3 rd, float t0, float tmax, out float kind, out vec3 tc){
  float tt = trunkRay(ro, rd, tc);
  float t = t0, tp = t; kind = 0.;
  for (int i = 0; i < 400; i++){
    if (t > tt || t > tmax) break;
    vec3 q = ro + rd*t;
    float dz = q.z - Hm(q);
    if (dz < 0.00025*t) { kind = 1.; break; }
    tp = t; t += dz > 0.05 ? dz*0.9 : max(0.0005, dz*0.45);
  }
  if (kind > 0.5) {
    float a = tp, b = t;
    for (int k = 0; k < 8; k++){ float m = (a + b)*0.5; vec3 q = ro + rd*m; if (q.z < Hs(q.xy)) b = m; else a = m; }
    return b;
  }
  if (tt < 999. && tt <= tmax) { kind = 2.; return tt; }
  return tmax;
}
void main(){
  vec2 fc = gl_FragCoord.xy/uSize;
  if (uMode > 0.5 && uMode < 1.5) {
    float dep, d; vec2 xy = vec2(fc.x*uWW, fc.y);
    vec3 p = vec3(xy, max(macro(xy, dep, d), 0.) + 0.002);
    float v = canopy(p)*trunkSh(p)*(p.y < 0.45 ? hShadow(p + vec3(0., 0., 0.003), 0.) : 1.);
    gl_FragColor = vec4(v, v, v, 1.);
    return;
  }
  vec3 rd = normalize(uFw + vec3((fc.x - 0.5)*uA/uFn, 0., 0.) + uUp*((0.5 - fc.y)/uFn));
  vec3 ro = uCam;
  float kind; vec3 tc; vec3 col; float alpha = 1.;
  if (uMode > 2.5) {
    // 물에 비친 장면: 물 표면에서 위로 꺾인 광선
    float tw = -ro.z/min(rd.z, -1e-4);
    vec3 P = ro + rd*tw, rm = vec3(rd.xy, -rd.z);
    float t = trace(P, rm, 0.002, 3.5, kind, tc);
    if (kind > 1.5) col = shadeTrunk(P + rm*t, tc, rm, t + tw);
    else if (kind > 0.5) col = shadeHit(P + rm*t, rm, t + tw);
    else col = skyCanopy(P, rm);
    gl_FragColor = vec4(col, 1.);
    return;
  }
  float t0 = max(0.05, (ro.z - 0.5)/max(-rd.z, 1e-4));
  float t = trace(ro, rd, t0, 8., kind, tc);
  vec3 p = ro + rd*t;
  if (uMode > 1.5) {
    // 물 위로 나온 것까지의 깊이 (16비트)
    float zc = dot(p - ro, uFw);
    bool above = kind > 0.5 && (kind > 1.5 || p.z > 0.002);
    float v = floor(clamp(zc/4., 0., 1.)*65535. + 0.5);
    gl_FragColor = above ? vec4(floor(v/256.)/255., mod(v, 256.)/255., 1., 1.) : vec4(1., 1., 0., 1.);
    return;
  }
  if (kind > 1.5) col = shadeTrunk(p, tc, rd, t);
  else if (kind > 0.5) {
    col = shadeHit(p, rd, t);
    if (p.z < 0.0015) alpha = clamp(-p.z/0.3, 0., 0.98);
  } else col = vec3(0.1, 0.13, 0.09);
  gl_FragColor = vec4(clamp(col, 0., 4.), alpha);
}`;
const R = { ok: false, gl: null, canvas: null, scale: 1, cam: null };
function tex(gl, nearest) {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  const f = nearest ? gl.NEAREST : gl.LINEAR;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return t;
}
const NAMES = ['uScene', 'uRefl', 'uDepth', 'uShadow', 'uSun', 'uT', 'uA', 'uDim', 'uRip', 'uWW', 'uFn', 'uCam', 'uFw', 'uUp', 'uL'];
function to2d() {
  R.ok = false;
  const nc = R.canvas.cloneNode(); R.canvas.replaceWith(nc); R.canvas = nc; R.ctx2d = nc.getContext('2d');
}
R.init = function (canvas) {
  R.canvas = canvas;
  let gl = null;
  try { gl = canvas.getContext('webgl', { antialias: false, alpha: false, premultipliedAlpha: false, preserveDrawingBuffer: false }); } catch (e) { gl = null; }
  if (!gl) { R.ctx2d = canvas.getContext('2d'); return false; }
  const sh = (type, src) => {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  R.mkProg = fs => {
    const pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
    return pr;
  };
  try {
    const pr = R.mkProg(FS);
    gl.useProgram(pr); R.prog = pr;
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); R.buf = buf;
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    R.u = {}; for (const n of NAMES) R.u[n] = gl.getUniformLocation(pr, n);
    R.tScene = tex(gl); R.tDepth = tex(gl); R.tShadow = tex(gl); R.tRefl = tex(gl); R.tRockH = tex(gl, true); R.tOver = tex(gl); R.tSun = tex(gl);
    gl.uniform1i(R.u.uScene, 0); gl.uniform1i(R.u.uDepth, 1); gl.uniform1i(R.u.uShadow, 2); gl.uniform1i(R.u.uRefl, 3); gl.uniform1i(R.u.uSun, 7);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    R.gl = gl; R.ok = true; R.rip = new Float32Array(48);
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
// 셰이더를 텍스처에 띠로 나눠 그림 (한 번에 오래 걸려 GPU가 멈추지 않게)
function renderTo(P, unit, t, w, h, band, read) {
  const gl = R.gl;
  gl.useProgram(P);
  gl.bindBuffer(gl.ARRAY_BUFFER, R.buf);
  const loc = gl.getAttribLocation(P, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
  const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  let px = null;
  if (ok) {
    gl.viewport(0, 0, w, h); gl.enable(gl.SCISSOR_TEST);
    for (let y = 0; y < h; y += band) { gl.scissor(0, y, w, band); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
    gl.disable(gl.SCISSOR_TEST);
    if (read) { px = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); }
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb);
  gl.useProgram(R.prog);
  const ml = gl.getAttribLocation(R.prog, 'p'); gl.enableVertexAttribArray(ml); gl.vertexAttribPointer(ml, 2, gl.FLOAT, false, 0, 0);
  gl.viewport(0, 0, R.canvas.width, R.canvas.height);
  if (!ok) throw new Error('framebuffer');
  return px;
}
// over: 낙엽 그림 캔버스, depth: 수심 캔버스
R.setTextures = function (over, depth) {
  R.bed = over; R.depth = depth; R.base2d = null;
  if (!R.ok) return;
  upload(1, R.tDepth, depth); upload(6, R.tOver, over);
};
R.setBack = function (back) { R.back = back; R.base2d = null; };
R.setRocks = function (rock) { R.rock = rock; R.base2d = null; };
// 3D 장면을 굽는다. 성공하면 가림 판정용 깊이 { zbuf, w, h }, 실패하면 null (그러면 2D로 바뀜)
R.bakeScene = function (w, h, aspect, rockTex, zw, zh) {
  if (!R.ok || !R.cam) return null;
  const gl = R.gl, c = R.cam, L = FG.LIGHT;
  try {
    if (!R.scP) {
      R.scP = R.mkProg(SCENE_FS); R.scU = {};
      for (const n of ['uDep', 'uOver', 'uRockH', 'uCam', 'uFw', 'uUp', 'uL', 'uFn', 'uA', 'uWW', 'uMode', 'uSize', 'uRockSz', 'uRockC']) R.scU[n] = gl.getUniformLocation(R.scP, n);
    }
    const P = R.scP, U = R.scU;
    upload(4, R.tRockH, rockTex.img);
    gl.useProgram(P);
    gl.uniform1i(U.uDep, 1); gl.uniform1i(U.uOver, 6); gl.uniform1i(U.uRockH, 4);
    gl.uniform3fv(U.uCam, c.pos); gl.uniform3fv(U.uFw, c.fw); gl.uniform3fv(U.uUp, c.up); gl.uniform3f(U.uL, L[0], L[1], L[2]);
    gl.uniform1f(U.uFn, c.fn); gl.uniform1f(U.uA, aspect); gl.uniform1f(U.uWW, c.ww);
    gl.uniform2f(U.uRockSz, rockTex.img.width, rockTex.img.height);
    const rc = new Float32Array(64);
    rockTex.info.forEach((r, i) => { if (i < 16) { rc[i * 4] = r.base[0]; rc[i * 4 + 1] = r.base[1]; rc[i * 4 + 2] = r.base[2]; rc[i * 4 + 3] = r.sd; } });
    gl.uniform4fv(U.uRockC, rc);
    const pass = (mode, unit, t, pw, ph, band, read) => {
      gl.useProgram(P); gl.uniform1f(U.uMode, mode); gl.uniform2f(U.uSize, pw, ph);
      return renderTo(P, unit, t, pw, ph, band, read);
    };
    pass(1, 7, R.tSun, 1024, 512, 64);
    // 가장자리가 매끈하도록 크게 그려서 줄여 씀
    const ss = FG.SS || Math.max(1, Math.min(2, Math.sqrt(3.0e6 / (w * h)), Math.floor(gl.getParameter(gl.MAX_TEXTURE_SIZE) / Math.max(w, h))));
    pass(0, 0, R.tScene, Math.round(w * ss), Math.round(h * ss), 8);
    if (ss > 1) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, R.tScene); }
    pass(3, 3, R.tRefl, Math.max(2, w >> 1), Math.max(2, h >> 1), 16);
    const zt = tex(gl, true);
    const px = pass(2, 5, zt, zw, zh, 16, true);
    gl.deleteTexture(zt);
    const zbuf = new Float32Array(zw * zh);
    for (let i = 0; i < zbuf.length; i++) zbuf[i] = px[i * 4 + 2] > 127 ? (px[i * 4] * 256 + px[i * 4 + 1]) / 65535 * 4 : 1e9;
    return { zbuf, w: zw, h: zh };
  } catch (e) {
    console.warn('3D 장면 굽기 실패, 2D로 대체', e);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    to2d();
    return null;
  }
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
  gl.useProgram(R.prog);
  gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, R.tShadow);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, shadowCanvas);
  R.rip.fill(0);
  for (let i = 0; i < Math.min(12, ripples.length); i++) {
    const r = ripples[ripples.length - 1 - i];
    R.rip[i * 4] = r.X; R.rip[i * 4 + 1] = r.Y; R.rip[i * 4 + 2] = r.age; R.rip[i * 4 + 3] = r.amp;
  }
  gl.uniform4fv(R.u.uRip, R.rip);
  gl.uniform1f(R.u.uT, t); gl.uniform1f(R.u.uA, aspect); gl.uniform1f(R.u.uDim, dim);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
};

// ---------- WebGL이 없을 때: 바닥 그림을 줄마다 원근으로 늘려 붙임 ----------
function rowWorldY(v) {
  const c = R.cam, A = R.canvas.width / R.canvas.height, b = (0.5 - v) / c.fn;
  const ry = c.fw[1] + c.up[1] * b, rz = c.fw[2] + c.up[2] * b;
  if (rz >= -1e-4) return null;
  const t = -c.pos[2] / rz, zc = 1; // 광선 길이는 정규화하지 않아도 평면 교점은 같다
  return { Y: c.pos[1] + ry * t, half: 0.5 * A / c.fn * t * zc };
}
function warp(g, src, w, h, step) {
  const c = R.cam;
  for (let y = 0; y < h; y += step) {
    const r = rowWorldY((y + step / 2) / h); if (!r || r.Y < 0 || r.Y > 1) continue;
    const xl = c.pos[0] - r.half, xr = c.pos[0] + r.half;
    g.drawImage(src, xl / c.ww * src.width, r.Y * src.height, (xr - xl) / c.ww * src.width, 1, 0, y, w, step);
  }
}
R.render2d = function (shadowCanvas, dim) {
  const g = R.ctx2d; if (!g || !R.bed || !R.cam) return;
  const w = R.canvas.width, h = R.canvas.height;
  if (!R.base2d) {
    const tint = document.createElement('canvas'); tint.width = R.depth.width; tint.height = R.depth.height;
    const tg = tint.getContext('2d'); tg.drawImage(R.depth, 0, 0);
    const id = tg.getImageData(0, 0, tint.width, tint.height);
    for (let i = 0; i < id.data.length; i += 4) {
      const d = (id.data[i] / 255 - 0.25) / 0.75;
      id.data[i] = 8; id.data[i + 1] = 40; id.data[i + 2] = 38; id.data[i + 3] = d > 0 ? Math.min(220, 60 + d * 220) : 0;
    }
    tg.putImageData(id, 0, 0);
    const flat = document.createElement('canvas'); flat.width = R.bed.width; flat.height = R.bed.height;
    const fg = flat.getContext('2d'); fg.drawImage(R.bed, 0, 0); fg.drawImage(tint, 0, 0, flat.width, flat.height);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const cg = c.getContext('2d'); cg.fillStyle = '#1c2418'; cg.fillRect(0, 0, w, h);
    warp(cg, flat, w, h, 1);
    cg.drawImage(R.back, 0, 0, w, h * R.cam.backH);
    if (R.rock) cg.drawImage(R.rock, 0, 0, w, h);
    R.base2d = c;
  }
  g.drawImage(R.base2d, 0, 0);
  g.globalAlpha = 0.8; warp(g, shadowCanvas, w, h, 2); g.globalAlpha = 1;
  if (dim > 0) { g.fillStyle = `rgba(0,0,0,${dim * 0.45})`; g.fillRect(0, 0, w, h); }
};
R.invalidate2d = () => { R.base2d = null; };
FG.GLR = R;
})();
