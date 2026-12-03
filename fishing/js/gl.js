'use strict';
// WebGL 렌더러: 하류 물가에서 계곡 위쪽(상류)을 바라보는 카메라
// 1) 산·숲·하늘·먼 물길은 지형 높이장을 광선 추적해서 화면 크기로 한 번 굽는다
// 2) 발밑 계곡 바닥과 물은 매 프레임 화면 픽셀마다 광선을 물 높이(Z=0)와 만나게 해서 그린다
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
// 물길 모양 (world.js의 xcAt, hwAt, blAt, brAt와 같음)
const CH = `
float xcY(float y){ float r = max(1.3 - y, 0.); return 2.05 + 0.06*sin(2.1*y + 0.8) + 0.1*r + 0.0012*r*r + 0.9*sin(r*0.16); }
float hwY(float y){ float q = (y - 2.1)/0.9; return 0.42 + 0.26*exp(-q*q) + 0.05*sin(y*1.7 + 1.); }
float blY(float y){ return 0.75 + 0.35*smoothstep(-4., 2.5, y) + 0.12*sin(y*0.9); }
float brY(float y){ return 0.7 + 0.8*smoothstep(-4., 2.5, y) + 0.2*sin(y*0.7 + 2.); }
`;
const SKY = `
vec3 skyCol(vec3 rd){
  float e = clamp(rd.z, 0., 1.);
  vec3 c = mix(vec3(0.8, 0.84, 0.86), vec3(0.34, 0.53, 0.8), pow(e, 0.5));
  float sd = max(dot(rd, uL), 0.);
  return c + vec3(1.0, 0.93, 0.78)*(pow(sd, 5.)*0.24 + pow(sd, 60.)*0.4);
}
vec3 fogCol(vec3 rd){ return mix(vec3(0.63, 0.7, 0.76), vec3(0.93, 0.9, 0.8), pow(max(dot(rd, uL), 0.), 5.)); }
float fogAmt(float t, float z){ return (1. - exp(-t*0.0105))*mix(1., 0.55, smoothstep(5., 60., z)); }
`;
const FS = `precision highp float;
varying vec2 vUv;
uniform sampler2D uBed, uDepth, uShadow, uBack, uRock, uRockR, uSun;
uniform float uT, uA, uDim, uWW, uLY, uFn;
uniform vec3 uCam, uFw, uUp, uL;
uniform vec4 uRip[12];
uniform vec4 uShR;
${NOISE}${CH}${SKY}
vec2 toT(vec2 w){ return vec2(w.x/uWW, w.y/uLY); }
float shA(vec2 w){ vec2 s = (w - uShR.xy)/uShR.zw; return texture2D(uShadow, s).a*step(0., s.x)*step(s.x, 1.)*step(0., s.y)*step(s.y, 1.); }

// 흐름 맵(두 단계 교차): 늘어남 없이 물결을 하류(+Y)로 흘려보냄
float surf(vec2 p, float spd, float lod){
  float cyc = uT*0.15;
  float p0 = fract(cyc), p1 = fract(cyc + 0.5);
  float w = abs(1.0 - 2.0*p0);
  float L = 6.6667;
  vec2 q = vec2(p.x*17.0, p.y*7.0);
  float a = fbm3(q - vec2(0.0, spd*L*p0));
  float b = fbm3(q + vec2(17.3, 9.1) - vec2(0.0, spd*L*p1));
  float h = mix(a, b, w);
  if (lod > 0.01) {
    vec2 q2 = vec2(p.x*44.0, p.y*19.0);
    float c = fbm2(q2 - vec2(0.0, spd*2.7*L*p0));
    float d = fbm2(q2 + vec2(4.7, 2.2) - vec2(0.0, spd*2.7*L*p1));
    h += 0.45*lod*mix(c, d, w);
  }
  return h;
}
float ripples(vec2 p){
  float h = 0.0;
  for (int i = 0; i < 12; i++){
    vec4 r = uRip[i];
    if (r.w <= 0.0) continue;
    float x = length(p - r.xy) - (0.014 + r.z*0.13);
    h += r.w * sin(x*200.0) * exp(-x*x*800.0) * exp(-r.z*1.7);
  }
  return h;
}
float caustics(vec2 w){
  vec2 q = w*15.0;
  float t = mod(uT, 600.0)*0.7;
  vec2 o = vec2(vn(q*0.6 + vec2(0.0, t*0.35)), vn(q*0.6 + vec2(t*0.3, 4.1)));
  q += (o - 0.5)*1.8 - vec2(0.0, t*0.45);
  float a = 1.0 - abs(vn(q + vec2(t*0.2, 0.0))*2.0 - 1.0);
  float b = 1.0 - abs(vn(q*1.37 + vec2(t*0.35, -t*0.3) + 7.3)*2.0 - 1.0);
  return pow(a, 7.0)*0.45 + pow(b, 7.0)*0.45 + pow(a*b, 4.0)*1.3;
}
// 반사: 반사 광선이 계곡 양옆 숲이나 먼 산에 닿는 곳을 화면으로 되돌려 미리 구운 배경을 읽는다
vec3 reflCol(vec3 P, vec3 Rf){
  vec3 sky = skyCol(Rf);
  float c = xcY(P.y), t = 80.0;
  if (Rf.y < -0.01) t = min(t, (-30.0 - P.y)/Rf.y);
  if (Rf.x < -0.01) t = min(t, (c - hwY(P.y) - blY(P.y) - 1.5 - P.x)/Rf.x);
  if (Rf.x > 0.01) t = min(t, (c + hwY(P.y) + brY(P.y) + 0.6 - P.x)/Rf.x);
  vec3 d = P + Rf*max(t, 0.3) - uCam;
  float zc = dot(d, uFw), yc = dot(d, uUp);
  if (zc < 0.1) return sky;
  vec2 s = vec2(0.5 + d.x*uFn/(zc*uA), 0.5 - yc*uFn/zc);
  if (s.y < 0.0 || s.x < 0.0 || s.x > 1.0) return sky;
  vec3 b = texture2D(uBack, s).rgb;
  return mix(b, sky, smoothstep(0.04, 0.0, s.y));
}
void main(){
  vec2 uv = vUv;
  vec3 ray = normalize(uFw + vec3((uv.x - 0.5)*uA/uFn, 0.0, 0.0) + uUp*((0.5 - uv.y)/uFn));
  vec4 bk = texture2D(uBack, uv);
  vec3 col = bk.rgb;
  if (bk.a < 0.995) {
    float t = -uCam.z/min(ray.z, -0.001);
    vec3 P = uCam + ray*t;
    vec2 wp = P.xy;
    vec4 D = texture2D(uDepth, toT(wp));
    float dep = (D.r - 0.25)/0.75;
    float water = smoothstep(0.0, 0.035, dep);
    float spd = D.b*0.4*7.0;
    float lod = smoothstep(4.2, 1.6, t);
    float e = 0.0012 + t*0.0006;
    float h0 = surf(wp, spd, lod) + ripples(wp);
    float hx = surf(wp + vec2(e, 0.0), spd, lod) + ripples(wp + vec2(e, 0.0));
    float hy = surf(wp + vec2(0.0, e), spd, lod) + ripples(wp + vec2(0.0, e));
    float amp = mix(0.35, 0.85, smoothstep(0.6, 0.0, dep))*(1.0 + D.g*1.6 + D.b*0.8)*water*0.028/e;
    vec3 n = normalize(vec3(-(hx - h0)*amp, -(hy - h0)*amp, 1.0));

    vec2 refr = n.xy*(0.004 + max(dep, 0.0)*0.03)*water;
    vec3 bed = texture2D(uBed, toT(wp + refr)).rgb;
    float vis = texture2D(uSun, toT(wp + refr*0.5)).r;
    float body = shA(wp + refr*1.3);
    vec2 so = -uL.xy/uL.z;
    vec2 sp = wp + refr - so*(0.006 + max(dep, 0.0)*0.05);
    float br = 0.003 + max(dep, 0.0)*0.01;
    float cs = shA(sp)*0.4 + shA(sp + vec2(br, 0.0))*0.15 + shA(sp - vec2(br, 0.0))*0.15 + shA(sp + vec2(0.0, br))*0.15 + shA(sp - vec2(0.0, br))*0.15;
    bed *= 1.0 - cs*0.55*water*(0.35 + 0.65*vis);

    float light = mix(0.5, 1.1, vis);
    float cau = caustics(wp + refr*0.6);
    bed *= 1.0 + cau*0.75*water*(1.0 - smoothstep(0.1, 0.9, dep)*0.75)*vis*mix(0.35, 1.0, lod);

    float cosV = -ray.z;
    vec3 ab = exp(-max(dep, 0.0)*vec3(2.3, 1.05, 1.3)*0.9*mix(1.0, 2.2, 1.0 - cosV));
    vec3 deepC = vec3(0.03, 0.095, 0.08);
    col = mix(bed, bed*ab + deepC*(1.0 - ab), water);
    col = mix(col, col*0.1 + deepC*0.1, clamp(body*0.95, 0.0, 1.0)*water);

    float wet = smoothstep(-0.06, 0.0, dep)*(1.0 - water);
    col *= 1.0 - 0.32*wet;
    col *= light;

    float fn = fbm3(vec2(wp.x*58.0, wp.y*15.0 - mod(uT, 600.0)*2.3));
    float fn2 = vn(vec2(wp.x*160.0, wp.y*60.0 - mod(uT, 600.0)*6.0))*lod;
    float foam = smoothstep(0.4, 0.9, D.g*(0.45 + 0.8*fn) + fn2*0.2*D.g)*water;
    col = mix(col, vec3(0.92, 0.95, 0.94)*mix(0.7, 1.05, vis), foam*0.75);

    // 프레넬 반사 (멀리 볼수록 숲과 하늘이 비침)
    vec3 V = -ray;
    float cosI = clamp(dot(n, V), 0.0, 1.0);
    float F = 0.02 + 0.98*pow(1.0 - cosI, 5.0);
    vec4 rr = texture2D(uRockR, uv + vec2(n.x, -n.y)*0.05);
    vec3 rc = mix(reflCol(P, reflect(ray, n)), rr.rgb, rr.a);
    col = mix(col, rc, clamp(F*1.2 + rr.a*0.12, 0.0, 0.75)*water*(1.0 - foam*0.5));
    float nh = max(dot(n, normalize(uL + V)), 0.0);
    col += vec3(1.0, 0.97, 0.9)*(pow(nh, 500.0)*1.1 + pow(nh, 50.0)*0.04)*water*vis;

    col = mix(col, fogCol(ray), fogAmt(t, 0.0));
    col = mix(col, bk.rgb, bk.a);
  }
  // 큰 바위 (미리 그려 둔 입체 바위)
  vec4 rk = texture2D(uRock, uv);
  col = mix(col, rk.rgb, rk.a);

  col = clamp(col, 0.0, 1.0);
  col = col*col*(3.0 - 2.0*col)*0.22 + col*0.78;
  col *= vec3(1.02, 1.0, 0.97);
  vec2 vv = (uv - 0.5)*vec2(1.0, 1.15);
  col *= 1.0 - dot(vv, vv)*0.35;
  col *= mix(1.0, 0.55, uDim);
  gl_FragColor = vec4(col, 1.0);
}`;

// 계곡 바닥 자갈: 돌마다 둥근 높이, 결, 석영 줄무늬, 돌 사이 모래와 그림자를 계산해 텍스처로 한 번 구워 둔다
const BAKE_FS = `precision highp float;
uniform sampler2D uOver, uDep;
uniform vec2 uSize;
uniform float uWW, uLY;
uniform vec3 uL;
${NOISE}${CH}
// 돌 한 겹. 반환: 높이(세계 단위). id: 돌 번호, lq: 돌 안 좌표, hn: 0~1 높이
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
float bedH(vec2 p, float m, out vec2 id, out vec2 lq, out float hn, out float lay){
  vec2 id1, lq1, id2, lq2, id3, lq3; float hn1, hn2, hn3;
  float a = layer(p, 0.032, 0.36, 0.64, 0.55, id1, lq1, hn1);
  float b = layer(p + vec2(3.7, 1.3), 0.011, 0.32, 0.62, 0.5, id2, lq2, hn2)*0.8;
  float c = 0.0; id3 = vec2(0.0); lq3 = vec2(0.0); hn3 = 0.0;
  if (m > 0.01) c = layer(p + vec2(7.1, 2.9), 0.1, 0.3, 0.6, 0.42, id3, lq3, hn3)*m;
  float s = vn(p*700.0)*0.0003;
  lay = 0.0; id = vec2(-1.0); lq = vec2(0.0); hn = 0.0;
  if (c >= a && c >= b && c > s) { id = id3 + 900.0; lq = lq3; hn = hn3; lay = 3.0; }
  else if (a >= b && a > s) { id = id1; lq = lq1; hn = hn1; lay = 1.0; }
  else if (b > s) { id = id2 + 500.0; lq = lq2; hn = hn2; lay = 2.0; }
  return max(max(max(a, b), c), s);
}
float bedHs(vec2 p, float m){ vec2 a, b; float c, d; return bedH(p, m, a, b, c, d); }
void main(){
  vec2 uv = gl_FragCoord.xy/uSize;
  vec2 p = vec2(uv.x*uWW, uv.y*uLY);
  float dep = (texture2D(uDep, uv).r - 0.25)/0.75;
  float m = smoothstep(0.1, -0.06, dep);
  vec2 id, lq; float hn, lay;
  float h0 = bedH(p, m, id, lq, hn, lay);
  float e = 0.0005;
  float hx = bedHs(p + vec2(e, 0.0), m), hy = bedHs(p + vec2(0.0, e), m);
  vec3 n = normalize(vec3(-(hx - h0)/e, -(hy - h0)/e, 1.0));
  vec2 ld = normalize(uL.xy); float tn = uL.z/length(uL.xy);
  float sh = 0.0;
  for (int k = 1; k <= 3; k++) { float s = float(k)*0.004*(lay > 2.5 ? 3.0 : 1.0); sh = max(sh, clamp((bedHs(p + ld*s, m) - h0 - s*tn)/0.0015, 0.0, 1.0)); }
  float diff = max(dot(n, uL), 0.0)*(1.0 - sh*0.75);
  float k = h21(id*1.37 + 0.5);
  vec3 c = k < 0.3 ? vec3(0.62, 0.6, 0.56) : k < 0.5 ? vec3(0.68, 0.6, 0.48) : k < 0.64 ? vec3(0.42, 0.42, 0.41)
    : k < 0.8 ? vec3(0.54, 0.55, 0.5) : k < 0.92 ? vec3(0.58, 0.48, 0.39) : vec3(0.82, 0.81, 0.77);
  c *= 0.86 + 0.28*h21(id + 7.7);
  c *= 0.86 + 0.26*(vn(p*1100.0 + id*13.0)*0.6 + vn(p*2600.0)*0.4);
  float spk = h21(floor(p*1900.0));
  c *= spk > 0.94 ? 0.62 : spk < 0.03 ? 1.25 : 1.0;
  float va = h21(id + 2.2)*3.14;
  float vein = smoothstep(0.12, 0.0, abs(sin((lq.x*cos(va) + lq.y*sin(va))*4.0 + vn(lq*3.0 + id)*2.0)));
  c = mix(c, vec3(0.88, 0.87, 0.83), vein*step(0.72, h21(id + 9.1))*0.75*step(0.5, lay));
  vec3 sand = mix(vec3(0.64, 0.58, 0.47), vec3(0.5, 0.45, 0.36), vn(p*300.0))*(0.85 + 0.3*vn(p*1500.0));
  if (lay < 0.5) c = sand;
  float ao = lay < 0.5 ? 0.62 : mix(0.5, 1.0, smoothstep(0.0, 0.55, hn));
  float wet = smoothstep(-0.07, 0.0, dep), under = smoothstep(0.0, 0.05, dep);
  c = mix(c, pow(c, vec3(1.25))*0.92, wet);
  // 물속: 금빛 갈색 물때
  float film = smoothstep(0.3, 0.7, vn(p*40.0 + id*0.37))*under*smoothstep(0.3, 0.9, n.z)*step(0.5, lay);
  c = mix(c, c*vec3(1.08, 0.9, 0.62), under*0.55);
  c = mix(c, vec3(0.46, 0.36, 0.17), film*0.5);
  c = mix(c, vec3(0.3, 0.29, 0.2), smoothstep(0.4, 1.0, dep)*0.4);
  // 물 밖: 햇볕에 바랜 밝은 화강암 자갈
  float dry = smoothstep(-0.02, -0.12, dep);
  float right = step(xcY(p.y), p.x);
  c = mix(c, mix(c, vec3(dot(c, vec3(0.333))), 0.45)*1.12 + 0.04, dry*mix(0.6, 1.0, right));
  float lich = smoothstep(0.55, 0.8, vn(p*60.0 + id))*dry*(1.0 - right)*step(2.5, lay);
  c = mix(c, vec3(0.5, 0.52, 0.36), lich*0.5);
  vec3 col = c*(0.42*ao + 0.8*diff*mix(0.75, 1.0, ao));
  vec4 ov = texture2D(uOver, uv);
  gl_FragColor = vec4(clamp(mix(col, ov.rgb*(0.55 + 0.6*max(n.z*diff, 0.3)), ov.a), 0.0, 1.0), 1.0);
}`;

// 산·숲·하늘: 계곡 높이장(산비탈 + 나무 한 그루씩)을 광선 추적
// uMode 0: 화면 배경 (alpha 0 = 발밑 계곡 바닥은 물 셰이더가 그림), 1: 바닥에 지는 산/나무 그림자 지도
const TERR_FS = `precision highp float;
uniform vec3 uCam, uFw, uUp, uL;
uniform float uFn, uA, uWW, uLY, uMode;
uniform vec2 uSize;
${NOISE}${CH}${SKY}
float sp(float x){ return x > 8. ? x : log(1. + exp(x)); }
float smin(float a, float b, float k){ float h = clamp(0.5 + 0.5*(b - a)/k, 0., 1.); return mix(b, a, h) - k*h*(1. - h); }
float fbm4(vec2 p){ float s = 0., a = 0.5; for (int i = 0; i < 4; i++){ s += a*vn(p); p = p*2.03 + vec2(1.7, 9.2); a *= 0.5; } return s/0.9375; }
float fbm6(vec2 p){ float s = 0., a = 0.5; for (int i = 0; i < 6; i++){ s += a*vn(p); p = p*2.01 + vec2(4.7, 1.3); a *= 0.5; } return s/0.984; }
float inWorld(vec2 p){ return step(0., p.x)*step(p.x, uWW)*step(0., p.y)*step(p.y, uLY); }
// 바닥 밖으로 나간 거리 d (양수 = 비탈), side -1 왼쪽, 1 오른쪽
float ground(vec2 p, out float side, out float d, out float rk){
  float c = xcY(p.y), w = hwY(p.y);
  float dl = c - w - blY(p.y) - p.x, dr = p.x - c - w - brY(p.y);
  side = dl > dr ? -1. : 1.; d = max(dl, dr);
  float d0 = max(d, 0.);
  float h;
  if (side < 0.) { // 왼쪽: 완만한 비탈 위 소나무 언덕 (능선이 낮아 하늘이 보임)
    h = 0.09*d0 + 0.32*(sp(d0 - 3.) - 0.0486);
    h = smin(h, 3.8 + 3.5*fbm4(p*0.03 + 1.), 2.5);
  } else {         // 오른쪽: 가파르고 높은 숲 비탈
    h = 0.3*d0 + 0.6*(sp(d0 - 1.) - 0.3133);
    h = smin(h, 18. + 14.*fbm4(p*0.022 + 4.), 5.);
  }
  h *= 0.65 + 0.7*fbm4(p*0.02 + side*3.7);
  // 멀리 겹겹이 보이는 큰 산줄기 (뿌옇게)
  float dc = length(p - vec2(2., 3.9));
  h += 55.*pow(fbm4(p*0.0045 + vec2(7., 2.)), 1.6)*smoothstep(90., 260., dc);
  h += (fbm4(p*0.12 + 5.1) - 0.5)*min(d0, 8.)*0.5;
  h += ((vn(p*1.3) - 0.5)*0.16 + (vn(p*4.) - 0.5)*0.08 + (vn(p*11.) - 0.5)*0.03)*smoothstep(0., 1.5, d0);
  h = max(h, 0.);
  // 바위 절벽 (가파른 비탈)
  rk = smoothstep(0.56, 0.7, fbm4(p*vec2(0.22, 0.12) + 9.))*smoothstep(2., 6., d0);
  h += rk*0.8*fbm4(p*0.9);
  return h;
}
// 숲: 이어진 활엽수 지붕(울퉁불퉁한 수관) 위로 소나무가 원뿔처럼 솟음. info = (수관 안쪽 정도, 소나무?, 나무마다 다른 값)
float treeH(vec2 p, float dens, float pine, float det, out vec3 info){
  vec2 g = p/0.9, gi = floor(g);
  float base = 2.0*smoothstep(0.2, 0.85, dens);
  float best = base*0.78; info = vec3(0.15, 0., 0.4);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++){
    vec2 c = gi + vec2(float(i), float(j));
    if (h21(c + 0.71) > dens) continue;
    vec2 o = h22(c), dv = g - c - 0.2 - 0.6*o;
    float r = 0.45 + 0.3*h21(c + 3.1);
    float an = atan(dv.y, dv.x);
    float pn = step(h21(c + 8.3), pine), hh;
    float q = length(dv)/r;
    if (pn > 0.5) {
      q *= 1. + 0.16*sin(an*7. + c.x*3.) + 0.1*sin(an*13. + c.y*5.);
      if (q >= 1.) continue;
      float H = r*(3.3 + 2.0*h21(c + 5.3))*0.9 + base*0.5;
      float tier = fract((1. - q)*5. + h21(c + 1.9));
      hh = H*(1. - q)*(0.76 + 0.24*tier);
    } else {
      q *= 1. + 0.12*sin(an*5. + c.x*2.) + 0.07*sin(an*11. + c.y);
      if (q >= 1.) continue;
      hh = base*0.7 + r*0.9*(0.75 + 0.7*h21(c + 5.3))*pow(1. - q*q, 0.5);
    }
    if (hh > best){ best = hh; info = vec3(1. - q, pn, h21(c + 2.9)); }
  }
  // 잎뭉치 굴곡 (오목한 곳은 어둡게)
  if (best > 0.) {
    float n = vn(p*4.5)*0.5 + vn(p*11.)*0.32 + vn(p*26.)*0.18;
    best += (n - 0.5)*0.42*det*(info.y > 0.5 ? 0.7 : 1.)*min(best, 1.);
    info.x = mix(info.x, n, 0.55*det);
  }
  return best;
}
// 덤불 (낮고 둥근 잎 더미)
float bushH(vec2 p, float dens, float det){
  vec2 g = p/0.4, gi = floor(g);
  float best = 0.;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++){
    vec2 c = gi + vec2(float(i), float(j));
    if (h21(c + 4.4) > dens) continue;
    float r = 0.4 + 0.35*h21(c + 6.2);
    float q = length(g - c - 0.25 - 0.5*h22(c + 2.))/r;
    if (q < 1.) best = max(best, r*0.32*(0.5 + 0.7*h21(c + 1.3))*pow(1. - q*q, 0.6));
  }
  if (best > 0.) best = max(0., best + (vn(p*9.)*0.6 + vn(p*23.)*0.4 - 0.5)*0.16*det*smoothstep(0., 0.12, best));
  return best;
}
float density(vec2 p, float side, float d, float rk){
  float de = side < 0. ? smoothstep(2.8, 6., d) : smoothstep(0.9, 2.6, d);
  de *= 0.55 + 0.45*smoothstep(0.3, 0.6, vn(p*0.08 + 2.));
  return de*(1. - rk*0.85)*0.95;
}
float Hf(vec2 p, float t, out float gh, out float th, out vec3 info, out float side, out float d, out float rk){
  gh = ground(p, side, d, rk);
  th = 0.; info = vec3(0.6, side < 0. ? 1. : 0., 0.5);
  float det = smoothstep(45., 8., t);
  float de = density(p, side, d, rk);
  if (de > 0.01) {
    float pine = side < 0. ? 0.75 : 0.18 + 0.5*smoothstep(10., 30., d);
    float near = 0.;
    if (t < 75.) near = treeH(p, de, pine, det, info);
    float far = 2.0*smoothstep(0.2, 0.85, de)*(0.78 + 0.3*vn(p*0.9)) + de*0.5*vn(p*2.3);
    th = mix(near, far, smoothstep(45., 75., t));
  }
  // 비탈 아래쪽 덤불
  float bd = (side < 0. ? smoothstep(0.6, 2.5, d) : smoothstep(0.2, 1.2, d))*0.85*smoothstep(0.3, 0.65, vn(p*0.45 + 7.))*(1. - rk);
  if (bd > 0.01 && t < 40.) { float b = bushH(p, bd, det); if (b > th) { th = b; info = vec3(clamp(b*4., 0.2, 1.), 0., 0.3 + 0.4*vn(p*2.)); } }
  return gh + th;
}
float Hs(vec2 p, float t){ float a, b, c, d, e; vec3 f; return Hf(p, t, a, b, f, c, d, e); }
float shadow(vec3 ro, float t0){
  float res = 1., t = 0.03;
  for (int i = 0; i < 44; i++){
    vec3 q = ro + uL*t;
    if (q.z > 120.) break;
    float h = q.z - Hs(q.xy, t0 + t);
    res = min(res, 9.*h/t);
    if (res < 0.01) break;
    t += clamp(h*0.45, 0.04, 5.);
  }
  return clamp(res, 0., 1.);
}
void main(){
  vec2 uv = gl_FragCoord.xy/uSize;
  if (uMode > 0.5) {
    vec3 ro = vec3(uv.x*uWW, uv.y*uLY, 0.004);
    float v = shadow(ro, 0.);
    gl_FragColor = vec4(v, v, v, 1.);
    return;
  }
  vec3 rd = normalize(uFw + vec3((uv.x - 0.5)*uA/uFn, 0., 0.) + uUp*((0.5 - uv.y)/uFn));
  vec3 ro = uCam;
  float t = 0.05, tp = t; bool hit = false;
  for (int i = 0; i < 420; i++){
    vec3 q = ro + rd*t;
    if (q.z > 130. || t > 700.) break;
    float dz = q.z - Hs(q.xy, t);
    if (dz < 0.0012*t) { hit = true; break; }
    tp = t;
    t += max(0.004 + 0.002*t, dz*(dz > 6. ? 0.6 : t < 40. ? 0.15 : 0.32));
  }
  vec3 col; float alpha = 1.;
  if (!hit) {
    col = skyCol(rd);
    if (rd.z > 0.) {
      vec2 cp = rd.xy/(rd.z + 0.1);
      float cl = smoothstep(0.52, 0.9, fbm6(cp*vec2(0.9, 1.6) + vec2(3., 1.)));
      float sd = max(dot(rd, uL), 0.);
      col = mix(col, vec3(0.98, 0.97, 0.95)*(0.88 + 0.2*sd), cl*0.55*smoothstep(0., 0.12, rd.z));
    }
  } else {
    float a = tp, b = t;
    for (int k = 0; k < 7; k++){ float m = (a + b)*0.5; vec3 q = ro + rd*m; if (q.z < Hs(q.xy, m)) b = m; else a = m; }
    t = b;
    vec3 p = ro + rd*t;
    float gh, th, side, d, rk; vec3 info;
    float h = Hf(p.xy, t, gh, th, info, side, d, rk);
    float ep = 0.003 + 0.0015*t;
    vec3 nor = normalize(vec3(Hs(p.xy - vec2(ep, 0.), t) - Hs(p.xy + vec2(ep, 0.), t), Hs(p.xy - vec2(0., ep), t) - Hs(p.xy + vec2(0., ep), t), 2.*ep));
    float sh = shadow(p + nor*0.01, t);
    float sd = max(dot(rd, uL), 0.);
    vec3 alb = vec3(0.5); float ao = 1., tr = 0.;
    float cx = xcY(p.y), wx = hwY(p.y), ex = abs(p.x - cx) - wx;
    bool wat = d <= 0. && ex < 0. && p.z < 0.03;
    if (th > 0.03) {
      alb = info.y > 0.5 ? mix(vec3(0.06, 0.105, 0.05), vec3(0.1, 0.15, 0.065), info.z) : mix(vec3(0.1, 0.16, 0.045), vec3(0.17, 0.23, 0.07), info.z);
      float cl = vn(p.xy*8. + p.z*6.)*0.6 + vn(p.xy*21. + p.z*15.)*0.4;
      alb *= 0.6 + 0.8*cl;
      ao = mix(0.45, 1., info.x)*mix(0.6, 1., clamp(th/3., 0., 1.))*(0.65 + 0.35*cl);
      tr = 1.;
    } else if (d > 0.) {
      vec3 soil = mix(vec3(0.18, 0.15, 0.1), vec3(0.25, 0.21, 0.14), vn(p.xy*3.));
      vec3 grass = mix(vec3(0.12, 0.16, 0.06), vec3(0.23, 0.24, 0.11), vn(p.xy*1.7 + 4.));
      grass *= 0.7 + 0.5*(vn(p.xy*11.)*0.6 + vn(p.xy*37.)*0.4);
      grass = mix(grass, vec3(0.27, 0.26, 0.24)*(0.7 + 0.5*vn(p.xy*40.)), smoothstep(0.82, 0.88, vn(p.xy*13. + 3.))*0.8);  // 풀 사이 작은 바위
      alb = mix(grass, soil, smoothstep(0.4, 0.75, vn(p.xy*0.9 + 2.))*0.6);
      alb *= 0.75 + 0.35*vn(p.xy*2.6 + 9.);
      float rock = max(rk, smoothstep(0.72, 0.5, nor.z));
      vec3 gr = vec3(0.46, 0.45, 0.42)*(0.6 + 0.45*vn(vec2(p.x*4. + p.y*3., p.z*0.7)) + 0.15*vn(p.xy*30.));
      alb = mix(alb, gr, rock);
      ao = mix(0.6, 1., smoothstep(0., 1., nor.z));
    } else if (wat) {
      // 먼 물길
      float dd = clamp(-ex/wx, 0., 1.);
      vec3 bed = vec3(0.4, 0.33, 0.2)*(0.8 + 0.4*vn(p.xy*5.));
      vec3 wc = mix(bed*vec3(0.7, 0.85, 0.75), vec3(0.03, 0.09, 0.08), smoothstep(0.15, 1., dd)*0.65);
      vec3 rf = reflect(rd, normalize(vec3((vn(p.xy*vec2(9., 3.)) - 0.5)*0.15, (vn(p.xy*vec2(3., 9.) + 7.) - 0.5)*0.15, 1.)));
      float fr = 0.02 + 0.98*pow(1. - max(-rd.z, 0.), 5.);
      vec3 rc = mix(vec3(0.08, 0.13, 0.07), skyCol(rf)*0.85, 0.15 + 0.6*smoothstep(0.15, 0.4, rf.z));
      float white = smoothstep(0.62, 0.85, vn(p.xy*vec2(3., 1.2)))*smoothstep(0.5, 0.75, vn(p.xy*0.3 + 3.))*0.6;
      col = mix(wc*mix(0.55, 1.05, sh), rc, clamp(fr*1.1, 0., 0.85)) + white*0.45*vec3(0.95);
      col += vec3(1., 0.96, 0.85)*pow(max(dot(reflect(rd, vec3(0., 0., 1.)), uL), 0.), 300.)*0.8*sh;
    } else {
      // 먼 물가 자갈과 바위
      alb = vec3(0.42, 0.41, 0.39)*(0.65 + 0.45*vn(p.xy*30.) + 0.25*vn(p.xy*110.));
      alb = mix(alb, vec3(0.3, 0.34, 0.16), smoothstep(-0.25, -0.05, d)*0.7*vn(p.xy*4.));
      ao = mix(0.75, 1., smoothstep(0.2, 1., nor.z));
    }
    if (!wat) {
      float dif = (tr > 0.5 ? max(dot(nor, uL)*0.75 + 0.25, 0.) : max(dot(nor, uL), 0.))*sh;
      float sky = 0.5 + 0.5*nor.z;
      float bou = max(dot(nor, normalize(vec3(-uL.xy, 0.))), 0.)*0.25;
      vec3 lin = vec3(1.4, 1.3, 1.1)*dif*1.35 + vec3(0.36, 0.45, 0.6)*sky*ao*1.15 + vec3(0.3, 0.27, 0.18)*bou*ao;
      col = alb*lin;
      col += alb*vec3(1.1, 1.35, 0.5)*pow(sd, 3.)*sh*tr*0.6;
    }
    col = mix(col, fogCol(rd), fogAmt(t, p.z));
    if (inWorld(p.xy) > 0.5) alpha = max(max(smoothstep(0.012, 0.06, p.z), step(0.02, th)), smoothstep(0.35, 0.0, p.y));
  }
  gl_FragColor = vec4(clamp(col, 0., 1.), alpha);
}`;
const R = { ok: false, gl: null, canvas: null, scale: 1, cam: null };
function tex(gl) {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return t;
}
const NAMES = ['uBed', 'uDepth', 'uShadow', 'uBack', 'uRock', 'uRockR', 'uSun', 'uT', 'uA', 'uDim', 'uRip', 'uWW', 'uLY', 'uFn', 'uCam', 'uFw', 'uUp', 'uL', 'uShR'];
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
  const prog = (fs) => {
    const pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
    return pr;
  };
  try {
    const pr = prog(FS);
    gl.useProgram(pr); R.prog = pr; R.mkProg = prog;
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); R.buf = buf;
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    R.u = {}; for (const n of NAMES) R.u[n] = gl.getUniformLocation(pr, n);
    const units = [['tBed', 'uBed'], ['tDepth', 'uDepth'], ['tShadow', 'uShadow'], ['tBack', 'uBack'], ['tRock', 'uRock'], ['tRockR', 'uRockR'], ['tOver', null], ['tSun', 'uSun']];
    units.forEach(([t, u], i) => { gl.activeTexture(gl.TEXTURE0 + i); R[t] = tex(gl); if (u) gl.uniform1i(R.u[u], i); });
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    R.aniso = gl.getExtension('EXT_texture_filter_anisotropic') || gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic');
    R.gl = gl; R.ok = true; R.rip = new Float32Array(48);
    // 아직 굽지 않은 텍스처는 1픽셀로 채워 둠
    const one = (unit, t, v) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(v)); };
    one(3, R.tBack, [0, 0, 0, 0]); one(4, R.tRock, [0, 0, 0, 0]); one(5, R.tRockR, [0, 0, 0, 0]); one(7, R.tSun, [255, 255, 255, 255]);
  } catch (e) {
    console.warn('WebGL 셰이더 실패, 2D로 대체', e);
    R.ok = false;
    const nc = canvas.cloneNode(); canvas.replaceWith(nc); R.canvas = nc; R.ctx2d = nc.getContext('2d');
  }
  return R.ok;
};
// 2의 거듭제곱 크기로 복사 (밉맵을 써서 먼 바닥이 지글거리지 않게)
function pot(src, w, h) {
  if (src.width === w && src.height === h) return src;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, w, h);
  return c;
}
function mipmap(gl) {
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  if (R.aniso) gl.texParameterf(gl.TEXTURE_2D, R.aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(R.aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
}
function upload(unit, t, img, mip) {
  const gl = R.gl;
  gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
  if (mip) mipmap(gl);
}
// 프로그램 P로 텍스처 t(unit)에 w×h를 띠로 나눠 그린다. read = true면 픽셀을 읽어 돌려줌
function renderTo(P, unit, t, w, h, read, band) {
  const gl = R.gl;
  gl.useProgram(P);
  gl.bindBuffer(gl.ARRAY_BUFFER, R.buf);
  const loc = gl.getAttribLocation(P, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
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
// 자갈 바닥을 GPU로 구움
function bake(over) {
  const gl = R.gl;
  try {
    if (!R.bakeP) {
      R.bakeP = R.mkProg(BAKE_FS); R.bakeU = {};
      for (const n of ['uOver', 'uDep', 'uSize', 'uWW', 'uLY', 'uL']) R.bakeU[n] = gl.getUniformLocation(R.bakeP, n);
    }
    const P = R.bakeP, U = R.bakeU;
    upload(6, R.tOver, over, false);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, R.tDepth);
    gl.useProgram(P);
    gl.uniform1i(U.uOver, 6); gl.uniform1i(U.uDep, 1);
    gl.uniform2f(U.uSize, over.width, over.height); gl.uniform1f(U.uWW, FG.WW); gl.uniform1f(U.uLY, FG.LY);
    const L = FG.LIGHT; gl.uniform3f(U.uL, L[0], L[1], L[2]);
    renderTo(P, 0, R.tBed, over.width, over.height, false, 128);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, R.tBed); mipmap(gl);
    return true;
  } catch (e) {
    console.warn('자갈 굽기 실패', e);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.useProgram(R.prog);
    gl.viewport(0, 0, R.canvas.width, R.canvas.height);
    return false;
  }
}
R.setTextures = function (bed, depth) {
  R.bed = bed; R.depth = depth; R.base2d = null;
  if (!R.ok) return;
  upload(1, R.tDepth, depth, true);
  if (!bed.overlay || !bake(bed)) upload(0, R.tBed, pot(bed, 2048, 2048), true);
};
// 산·숲 배경과 바닥 그림자 지도를 굽는다. 돌려줌: { vis: 바닥 햇빛(0~1), mask: 배경이 덮는 화면(알파) }
R.bakeTerrain = function (bw, bh, sw, sh) {
  if (!R.ok || !R.cam) return null;
  const gl = R.gl, c = R.cam;
  try {
    if (!R.terP) {
      R.terP = R.mkProg(TERR_FS); R.terU = {};
      for (const n of ['uCam', 'uFw', 'uUp', 'uL', 'uFn', 'uA', 'uWW', 'uLY', 'uMode', 'uSize']) R.terU[n] = gl.getUniformLocation(R.terP, n);
    }
    const P = R.terP, U = R.terU, L = FG.LIGHT;
    gl.useProgram(P);
    gl.uniform3fv(U.uCam, c.pos); gl.uniform3fv(U.uFw, c.fw); gl.uniform3fv(U.uUp, c.up); gl.uniform3f(U.uL, L[0], L[1], L[2]);
    gl.uniform1f(U.uFn, c.fn); gl.uniform1f(U.uA, bw / bh); gl.uniform1f(U.uWW, FG.WW); gl.uniform1f(U.uLY, FG.LY);
    gl.uniform1f(U.uMode, 1); gl.uniform2f(U.uSize, sw, sh);
    gl.activeTexture(gl.TEXTURE6); const tmp = tex(gl);
    const sp = renderTo(P, 6, tmp, sw, sh, true, 64);
    gl.deleteTexture(tmp);
    const vis = new Float32Array(sw * sh); for (let i = 0; i < vis.length; i++) vis[i] = sp[i * 4] / 255;
    gl.useProgram(P); gl.uniform1f(U.uMode, 0); gl.uniform2f(U.uSize, bw, bh);
    const bp = renderTo(P, 3, R.tBack, bw, bh, true, 32);
    const mask = new Uint8Array(bw * bh); for (let i = 0; i < mask.length; i++) mask[i] = bp[i * 4 + 3];
    return { vis, mask, w: bw, h: bh, sw, sh };
  } catch (e) {
    console.warn('지형 굽기 실패', e);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.useProgram(R.prog);
    gl.viewport(0, 0, R.canvas.width, R.canvas.height);
    return null;
  }
};
const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
// 바닥 햇빛 지도 (0~1, sw×sh, 세계 전체)
R.setSun = function (vis, sw, sh) {
  if (!R.ok) return;
  const gl = R.gl, px = new Uint8Array(sw * sh * 4);
  for (let i = 0; i < vis.length; i++) { const v = Math.round(clamp01(vis[i]) * 255); px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = v; px[i * 4 + 3] = 255; }
  gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, R.tSun);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, sw, sh, 0, gl.RGBA, gl.UNSIGNED_BYTE, px);
};
// WebGL이 없을 때의 배경 그림
R.setBack = function (canvas) {
  R.back = canvas; R.base2d = null;
  if (R.ok) upload(3, R.tBack, canvas, false);
};
R.setRocks = function (rock, refl) {
  R.rock = rock; R.base2d = null;
  if (!R.ok) return;
  upload(4, R.tRock, rock, false); upload(5, R.tRockR, refl, false);
};
// cam: { pos:[x,y,z], fw:[...], up:[...], fn, shR:[x0, y0, w, h] (물고기 그림자 캔버스가 덮는 세계 범위) }
R.setCamera = function (cam) {
  R.cam = cam; R.base2d = null;
  if (!R.ok) return;
  const gl = R.gl, u = R.u, L = FG.LIGHT;
  gl.useProgram(R.prog);
  gl.uniform3fv(u.uCam, cam.pos); gl.uniform3fv(u.uFw, cam.fw); gl.uniform3fv(u.uUp, cam.up); gl.uniform3f(u.uL, L[0], L[1], L[2]);
  gl.uniform1f(u.uFn, cam.fn); gl.uniform1f(u.uWW, FG.WW); gl.uniform1f(u.uLY, FG.LY); gl.uniform4fv(u.uShR, cam.shR);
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
  const t = -c.pos[2] / rz;
  return { Y: c.pos[1] + ry * t, half: 0.5 * A / c.fn * t };
}
// rect: 그림이 덮는 세계 범위 [x0, y0, w, h]
function warp(g, src, rect, w, h, step) {
  const c = R.cam;
  for (let y = 0; y < h; y += step) {
    const r = rowWorldY((y + step / 2) / h); if (!r || r.Y < rect[1] || r.Y > rect[1] + rect[3]) continue;
    const xl = c.pos[0] - r.half, xr = c.pos[0] + r.half;
    g.drawImage(src, (xl - rect[0]) / rect[2] * src.width, (r.Y - rect[1]) / rect[3] * src.height, (xr - xl) / rect[2] * src.width, 1, 0, y, w, step);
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
    const cg = c.getContext('2d'); cg.fillStyle = '#6e7a66'; cg.fillRect(0, 0, w, h);
    warp(cg, flat, [0, 0, FG.WW, FG.LY], w, h, 1);
    if (R.back) cg.drawImage(R.back, 0, 0, w, h);
    if (R.rock) cg.drawImage(R.rock, 0, 0, w, h);
    R.base2d = c;
  }
  g.drawImage(R.base2d, 0, 0);
  g.globalAlpha = 0.8; warp(g, shadowCanvas, R.cam.shR, w, h, 2); g.globalAlpha = 1;
  if (dim > 0) { g.fillStyle = `rgba(0,0,0,${dim * 0.45})`; g.fillRect(0, 0, w, h); }
};
R.invalidate2d = () => { R.base2d = null; };
FG.GLR = R;
})();
