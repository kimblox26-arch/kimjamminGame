'use strict';
// WebGL 물 렌더러 (비스듬히 내려다보는 카메라)
// 화면 픽셀마다 카메라 광선을 물 높이(Z=0)와 만나게 해서 계곡 바닥, 물결, 굴절, 빛무늬, 반사를 그린다.
window.FG = window.FG || {};
(() => {
const FG = window.FG;
const VS = `attribute vec2 p; varying vec2 vUv;
void main(){ vUv = vec2(p.x*0.5+0.5, 0.5-p.y*0.5); gl_Position = vec4(p, 0.0, 1.0); }`;
const FS = `precision highp float;
varying vec2 vUv;
uniform sampler2D uBed, uDepth, uShadow, uBack, uRock, uRockR, uSun;
uniform float uT, uA, uDim, uWW, uFn, uBackH, uWallY;
uniform vec3 uCam, uFw, uUp;
uniform vec4 uRip[12];

float h21(vec2 p){ vec3 p3 = fract(vec3(p.xyx)*0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y)*p3.z); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.0-2.0*f);
  return mix(mix(h21(i), h21(i+vec2(1.,0.)), u.x), mix(h21(i+vec2(0.,1.)), h21(i+vec2(1.,1.)), u.x), u.y); }
float fbm3(vec2 p){ float s = 0.5*vn(p); p = p*2.07 + vec2(3.1,7.7); s += 0.25*vn(p); p = p*2.03 + vec2(5.3,1.9); s += 0.125*vn(p); return s/0.875; }
float fbm2(vec2 p){ float s = 0.6*vn(p); p = p*2.11 + vec2(1.3,4.7); s += 0.4*vn(p); return s; }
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
// 반사: 반사된 광선이 건너편 숲(세로 벽)에 닿는 곳을 화면으로 되돌려 배경을 읽는다
vec3 reflCol(vec3 P, vec3 Rf){
  vec3 over = mix(vec3(0.07, 0.10, 0.07), vec3(0.55, 0.64, 0.62), smoothstep(0.62, 0.9, vn(vec2(Rf.x*5.0 + 3.0, Rf.y*5.0))));
  if (Rf.y > -0.03) return over;
  vec3 Q = P + Rf*((uWallY - P.y)/Rf.y);
  vec3 d = Q - uCam;
  float zc = dot(d, uFw), yc = dot(d, uUp);
  vec2 s = vec2(0.5 + d.x*uFn/(zc*uA), 0.5 - yc*uFn/zc);
  if (s.y < 0.0) return over;
  vec4 b = texture2D(uBack, vec2(clamp(s.x, 0.0, 1.0), clamp(s.y/uBackH, 0.0, 1.0)));
  vec3 c = mix(vec3(0.16, 0.18, 0.12), b.rgb, b.a);
  return mix(c, over, smoothstep(0.07, 0.0, s.y));
}
void main(){
  vec2 uv = vUv;
  vec3 ray = normalize(uFw + vec3((uv.x - 0.5)*uA/uFn, 0.0, 0.0) + uUp*((0.5 - uv.y)/uFn));
  float t = -uCam.z/min(ray.z, -0.001);
  vec3 P = uCam + ray*t;
  vec2 wp = P.xy;
  vec2 tuv = toT(vec2(wp.x, clamp(wp.y, 0.0, 1.0)));
  vec4 D = texture2D(uDepth, tuv);
  float dep = (D.r - 0.25)/0.75;
  float water = smoothstep(0.0, 0.035, dep)*step(0.0, wp.y);
  float spd = D.b*0.4*7.0;
  float lod = smoothstep(1.45, 0.75, t);
  float e = 0.0012 + t*0.0006;
  float h0 = surf(wp, spd, lod) + ripples(wp);
  float hx = surf(wp + vec2(e, 0.0), spd, lod) + ripples(wp + vec2(e, 0.0));
  float hy = surf(wp + vec2(0.0, e), spd, lod) + ripples(wp + vec2(0.0, e));
  float amp = mix(0.35, 0.85, smoothstep(0.6, 0.0, dep))*(1.0 + D.g*1.6 + D.b*0.8)*water*0.028/e;
  vec3 n = normalize(vec3(-(hx - h0)*amp, -(hy - h0)*amp, 1.0));

  vec2 refr = n.xy*(0.004 + max(dep, 0.0)*0.02)*water;
  vec3 bed = texture2D(uBed, toT(vec2(wp.x, max(wp.y, 0.0)) + refr)).rgb;
  float body = texture2D(uShadow, toT(wp + refr*1.3)).a;
  vec2 sp = wp + refr - vec2(0.0069, 0.0063)*(0.4 + max(dep, 0.0)*2.2);
  float br = 0.002 + max(dep, 0.0)*0.006;
  float cs = texture2D(uShadow, toT(sp)).a*0.4
    + texture2D(uShadow, toT(sp + vec2(br, 0.0))).a*0.15 + texture2D(uShadow, toT(sp - vec2(br, 0.0))).a*0.15
    + texture2D(uShadow, toT(sp + vec2(0.0, br))).a*0.15 + texture2D(uShadow, toT(sp - vec2(0.0, br))).a*0.15;
  bed *= 1.0 - cs*0.5*water;

  // 나뭇잎 사이로 드는 햇빛 (미리 구운 햇빛 지도, 잎이 흔들려 살짝 일렁임)
  vec2 sw = 0.0025*vec2(sin(uT*0.8 + wp.y*9.0) + 0.5*sin(uT*1.9 + wp.x*23.0), cos(uT*0.6 + wp.x*7.0));
  float canopy = texture2D(uSun, toT(vec2(wp.x, clamp(wp.y, 0.0, 1.0)) + sw)).r;
  float light = mix(0.56, 1.12, canopy);
  float cau = caustics(wp + refr*0.6);
  bed *= 1.0 + cau*0.7*water*(1.0 - smoothstep(0.1, 0.9, dep)*0.75)*(0.35 + 0.65*canopy)*mix(0.4, 1.0, lod);

  float cosV = -ray.z;
  vec3 ab = exp(-max(dep, 0.0)*vec3(2.6, 1.15, 1.45)*0.9*mix(1.0, 2.0, 1.0 - cosV));
  vec3 deepC = vec3(0.03, 0.085, 0.065);
  vec3 col = mix(bed, bed*ab + deepC*(1.0 - ab), water);
  col = mix(col, col*0.1 + deepC*0.1, clamp(body*0.95, 0.0, 1.0)*water);

  float wet = smoothstep(-0.06, 0.0, dep)*(1.0 - water);
  col *= 1.0 - 0.32*wet;
  col *= light;

  float fn = fbm3(vec2(wp.x*15.0 - mod(uT, 600.0)*2.3, wp.y*58.0));
  float fn2 = vn(vec2(wp.x*60.0 - mod(uT, 600.0)*6.0, wp.y*160.0))*lod;
  float foam = smoothstep(0.4, 0.9, D.g*(0.45 + 0.8*fn) + fn2*0.2*D.g)*water;
  col = mix(col, vec3(0.9, 0.94, 0.93)*mix(0.72, 1.0, canopy), foam*0.72);

  // 프레넬 반사 (멀리 볼수록 숲이 비침)
  vec3 V = -ray;
  float cosI = clamp(dot(n, V), 0.0, 1.0);
  float F = 0.02 + 0.98*pow(1.0 - cosI, 5.0);
  vec4 rr = texture2D(uRockR, uv + vec2(n.x, -n.y)*0.05);
  vec3 rc = mix(reflCol(P, reflect(ray, n))*mix(0.85, 1.05, canopy), rr.rgb, rr.a);
  col = mix(col, rc, clamp(F*1.25 + rr.a*0.12, 0.0, 0.6)*water*(1.0 - foam*0.5));
  vec3 Lv = normalize(vec3(-0.55, -0.5, 0.8));
  float nh = max(dot(n, normalize(Lv + V)), 0.0);
  col += vec3(1.0, 0.97, 0.9)*(pow(nh, 400.0)*0.9 + pow(nh, 40.0)*0.03)*water*smoothstep(0.4, 0.9, canopy);

  // 먼 곳은 살짝 뿌옇게
  col = mix(col, vec3(0.42, 0.5, 0.45), smoothstep(0.9, 1.7, t)*0.12);

  // 화면 위쪽: 건너편 숲
  if (uv.y < uBackH) {
    vec4 bk = texture2D(uBack, vec2(uv.x, uv.y/uBackH));
    col = mix(col, bk.rgb, bk.a);
  }
  // 큰 바위 (미리 그려 둔 입체 바위)
  vec4 rk = texture2D(uRock, uv);
  col = mix(col, rk.rgb*mix(0.8, 1.04, canopy), rk.a);

  col = clamp(col, 0.0, 1.0);
  col = col*col*(3.0 - 2.0*col)*0.25 + col*0.75;
  col = mix(vec3(dot(col, vec3(0.3, 0.55, 0.15))), col, 0.9);
  col *= vec3(1.02, 1.0, 0.97);
  vec2 vv = (uv - 0.5)*vec2(1.1, 1.25);
  col *= 1.0 - dot(vv, vv)*0.6;
  col *= mix(1.0, 0.55, uDim);
  gl_FragColor = vec4(col, 1.0);
}`;

// 계곡 바닥 자갈: 돌마다 둥근 높이, 결, 석영 줄무늬, 돌 사이 모래와 그림자를 계산해 텍스처로 한 번 구워 둔다
const BAKE_FS = `precision highp float;
uniform sampler2D uOver, uDep;
uniform vec2 uSize;
uniform float uWW;
uniform vec3 uL;
float h21(vec2 p){ vec3 p3 = fract(vec3(p.xyx)*0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y)*p3.z); }
vec2 h22(vec2 p){ vec3 p3 = fract(vec3(p.xyx)*vec3(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz)*p3.zy); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.0-2.0*f);
  return mix(mix(h21(i), h21(i+vec2(1.,0.)), u.x), mix(h21(i+vec2(0.,1.)), h21(i+vec2(1.,1.)), u.x), u.y); }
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
  if (m > 0.01) c = layer(p + vec2(7.1, 2.9), 0.09, 0.3, 0.58, 0.42, id3, lq3, hn3)*m;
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
  vec2 p = vec2(uv.x*uWW, uv.y);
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
  // 화강암 위주의 자갈 (회백색, 베이지, 짙은 회색, 드물게 붉은 돌)
  float k = h21(id*1.37 + 0.5);
  vec3 c = k < 0.32 ? vec3(0.62, 0.61, 0.58) : k < 0.5 ? vec3(0.66, 0.61, 0.53) : k < 0.64 ? vec3(0.4, 0.41, 0.41)
    : k < 0.8 ? vec3(0.53, 0.54, 0.51) : k < 0.9 ? vec3(0.57, 0.5, 0.44) : vec3(0.8, 0.8, 0.77);
  c *= 0.84 + 0.3*h21(id + 7.7);
  c *= 0.86 + 0.26*(vn(p*1100.0 + id*13.0)*0.6 + vn(p*2600.0)*0.4);
  float spk = h21(floor(p*1900.0));
  c *= spk > 0.94 ? 0.62 : spk < 0.03 ? 1.25 : 1.0;
  float va = h21(id + 2.2)*3.14;
  float vein = smoothstep(0.12, 0.0, abs(sin((lq.x*cos(va) + lq.y*sin(va))*4.0 + vn(lq*3.0 + id)*2.0)));
  c = mix(c, vec3(0.88, 0.87, 0.83), vein*step(0.72, h21(id + 9.1))*0.75*step(0.5, lay));
  vec3 sand = mix(vec3(0.62, 0.58, 0.5), vec3(0.48, 0.45, 0.38), vn(p*300.0))*(0.85 + 0.3*vn(p*1500.0));
  if (lay < 0.5) c = sand;
  float ao = lay < 0.5 ? 0.6 : mix(0.48, 1.0, smoothstep(0.0, 0.55, hn));
  float wet = smoothstep(-0.07, 0.0, dep), under = smoothstep(0.0, 0.05, dep);
  c = mix(c, pow(c, vec3(1.25))*0.92, wet);
  // 물속: 금빛 갈색 물때
  float film = smoothstep(0.3, 0.7, vn(p*40.0 + id*0.37))*under*smoothstep(0.3, 0.9, n.z)*step(0.5, lay);
  c = mix(c, c*vec3(1.06, 0.92, 0.66), under*0.5);
  c = mix(c, vec3(0.44, 0.36, 0.18), film*0.45);
  c = mix(c, vec3(0.3, 0.29, 0.2), smoothstep(0.4, 1.0, dep)*0.4);
  // 물 밖: 햇볕에 바랜 밝은 화강암 자갈, 건너편은 이끼와 지의류
  float dry = smoothstep(-0.02, -0.12, dep), near = step(0.5, uv.y);
  c = mix(c, mix(c, vec3(dot(c, vec3(0.333))), 0.45)*1.1 + 0.035, dry*mix(0.65, 1.0, near));
  float lich = smoothstep(0.55, 0.8, vn(p*60.0 + id))*dry*(1.0 - near)*step(0.5, lay);
  c = mix(c, vec3(0.46, 0.5, 0.32), lich*0.45);
  vec3 col = c*(0.42*ao + 0.8*diff*mix(0.75, 1.0, ao));
  vec4 ov = texture2D(uOver, uv);
  gl_FragColor = vec4(clamp(mix(col, ov.rgb*(0.6 + 0.55*max(n.z*diff, 0.3)), ov.a), 0.0, 1.0), 1.0);
}`;
// 건너편 물가 숲: 높이 지형(비탈·이끼 바위·덤불·뿌리) + 나무줄기를 광선 추적으로 그리고,
// 나뭇잎 그늘과 줄기 그림자로 바닥 햇빛 지도(uMode 1)도 만든다
const FOREST_FS = `precision highp float;
uniform sampler2D uBed;
uniform vec3 uCam, uFw, uUp, uL;
uniform float uFn, uA, uWW, uBackH, uMode;
uniform vec2 uSize;
float h21(vec2 p){ vec3 p3 = fract(vec3(p.xyx)*0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y)*p3.z); }
vec2 h22(vec2 p){ vec3 p3 = fract(vec3(p.xyx)*vec3(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz)*p3.zy); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.0-2.0*f);
  return mix(mix(h21(i), h21(i+vec2(1.,0.)), u.x), mix(h21(i+vec2(0.,1.)), h21(i+vec2(1.,1.)), u.x), u.y); }
float fbm4(vec2 p){ float s = 0., a = 0.5; for (int i = 0; i < 4; i++){ s += a*vn(p); p = p*2.03 + vec2(1.7, 9.2); a *= 0.5; } return s/0.9375; }
const float TC = 0.42;
// 물가에서 뒤로 떨어진 거리
float bankD(vec2 p){ return -p.y + 0.03*sin(p.x*2.7 + 1.) + 0.015*sin(p.x*6.9 + 2.); }
float bankBase(vec2 p, float d){
  float s = 0.07 + 0.07*vn(vec2(p.x*1.3, 3.7));
  float h = s*smoothstep(0.05, 0.27, d + (vn(p*5.) - 0.5)*0.06);
  h += 0.0042*log(1. + exp((d - 0.27)/0.06));
  h += (fbm4(p*2.3) - 0.5)*0.07*smoothstep(0.06, 0.35, d);
  return h;
}
// 칸마다 나무 한 그루: xy 중심, z 반지름 (0 = 없음)
vec3 trunk(vec2 c){
  vec2 o = (c + 0.3 + 0.4*h22(c + 11.3))*TC;
  float r = 0.026 + 0.05*h21(c + 1.7)*h21(c + 2.9) + 0.012*h21(c + 4.1);
  float on = step(h21(c + 0.31), 0.7)*step(0.3 + 0.08*sin(o.x*2.3 + 1.), bankD(o));
  return vec3(o, r*on);
}
// 높이. typ 0 땅, 1 바위, 2 덤불. inf: 뿌리 둔덕, 바위 높이 비율, 칸 값
float Hf(vec2 p, float det, out float typ, out vec3 inf){
  typ = 0.; inf = vec3(0.);
  float d = bankD(p);
  if (d < 0.) return 0.;
  float h = bankBase(p, d);
  // 줄기 밑동 뿌리
  vec2 ci = floor(p/TC); vec3 tr = trunk(ci);
  if (tr.z > 0.) {
    vec2 dv = p - tr.xy; float dt = length(dv), an = atan(dv.y, dv.x);
    float rt = pow(abs(cos(an*2.5 + ci.x*1.7)), 6.);
    float m = 1.4*tr.z*exp(-max(dt - tr.z, 0.)/(tr.z*(0.35 + 1.1*rt)));
    h += m; inf.x = m/tr.z;
  }
  // 풀과 잔뿌리 결
  float gm = smoothstep(0.03, 0.12, d);
  h += (vn(p*90.)*0.6 + vn(p*230.)*0.4 - 0.5)*0.008*gm*det;
  float base = h;
  // 이끼 낀 바위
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
  // 덤불·고사리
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
  if (rb > 0.002 && base + rb*0.92 > h) { h = base + rb*0.92; typ = 1.; inf = vec3(inf.x, rb/rr, h21(rid)); }
  if (bh > 0.002 && base + bh > h) { h = base + bh; typ = 2.; inf = vec3(inf.x, bh, vn(p*3.)); }
  return h;
}
float Hs(vec2 p){ float a; vec3 b; return Hf(p, 1., a, b); }
// 잎 무늬 (모양은 그림자/색으로만): x 잎 안쪽 정도, y 잎마다 다른 값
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
// 나뭇잎 그늘 (해 쪽으로 올려다본 잎 지붕의 틈)
float canopy(vec3 p){
  vec2 q = p.xy + uL.xy*(2.1 - p.z)/uL.z;
  float cover = mix(0.36, 0.52, smoothstep(0.05, -0.5, p.y));
  cover = mix(cover, 0.24, smoothstep(0.78, 0.95, p.y));
  q += vec2(0.37, 0.71);
  float n = vn(q*5.)*0.24 + vn(q*11. + 3.)*0.3 + vn(q*24. + 7.)*0.26 + vn(q*52. + 1.)*0.2;
  float thr = mix(0.62, 0.4, cover);
  return 1. - smoothstep(thr - 0.03, thr + 0.03, n);
}
// 나무줄기 그림자 (해 쪽으로 2D 칸 따라가기)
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
// 지형(둑·바위·덤불)이 드리우는 그림자
float hShadow(vec3 ro){
  float res = 1., t = 0.006;
  for (int i = 0; i < 24; i++){
    vec3 q = ro + uL*t;
    if (q.z > 0.42) break;
    float h = q.z - Hs(q.xy);
    res = min(res, 9.*h/t);
    if (res < 0.02) break;
    t += clamp(h*0.6, 0.006, 0.08);
  }
  return clamp(res, 0., 1.);
}
float sunVis(vec3 p, float hs){ return canopy(p)*trunkSh(p)*hs; }
// 카메라 광선이 처음 닿는 나무줄기
float trunkRay(vec3 ro, vec3 rd, out vec3 tc){
  float l2 = length(rd.xy); vec2 d = rd.xy/l2, o = ro.xy;
  float s0 = max(0., (o.y + 0.25)/max(-d.y, 1e-4));
  vec2 g = (o + d*s0)/TC, c = floor(g);
  vec2 st = vec2(d.x > 0. ? 1. : -1., d.y > 0. ? 1. : -1.);
  vec2 dd = vec2(abs(d.x) < 1e-5 ? 1e-5*st.x : d.x, abs(d.y) < 1e-5 ? 1e-5*st.y : d.y);
  vec2 tM = (c + max(st, 0.) - g)/dd, tD = abs(1./dd);
  tc = vec3(0.);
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
void main(){
  vec2 fc = gl_FragCoord.xy/uSize;
  vec3 SUNC = vec3(1.4, 1.29, 1.08), AMB = vec3(0.44, 0.52, 0.5);
  if (uMode > 0.5) {
    vec3 p = vec3(fc.x*uWW, fc.y, 0.002);
    float v = sunVis(p, p.y < 0.45 ? hShadow(p + vec3(0., 0., 0.003)) : 1.);
    gl_FragColor = vec4(v, v, v, 1.);
    return;
  }
  vec2 uv = vec2(fc.x, fc.y*uBackH);
  vec3 rd = normalize(uFw + vec3((uv.x - 0.5)*uA/uFn, 0., 0.) + uUp*((0.5 - uv.y)/uFn));
  vec3 ro = uCam;
  float tw = -ro.z/min(rd.z, -1e-4);
  if (ro.y + rd.y*tw > 0.02) { gl_FragColor = vec4(0.); return; }
  vec3 tc; float tt = trunkRay(ro, rd, tc);
  float t = (ro.y - 0.04)/max(-rd.y, 1e-4), tp = t; bool hit = false;
  for (int i = 0; i < 320; i++){
    if (t > tt) break;
    vec3 q = ro + rd*t;
    float dz = q.z - Hs(q.xy);
    if (dz < 0.0004*t) { hit = true; break; }
    tp = t; t += dz > 0.2 ? dz*1.2 : max(0.0008, dz*0.36);
  }
  vec3 col; float alpha = 1.;
  if (hit) {
    float a = tp, b = t;
    for (int k = 0; k < 6; k++){ float m = (a + b)*0.5; vec3 q = ro + rd*m; if (q.z < Hs(q.xy)) b = m; else a = m; }
    t = b;
    vec3 p = ro + rd*t;
    float typ; vec3 inf;
    float h = Hf(p.xy, 1., typ, inf);
    float e = 0.0012 + 0.0004*t;
    vec3 n = normalize(vec3(Hs(p.xy - vec2(e, 0.)) - Hs(p.xy + vec2(e, 0.)), Hs(p.xy - vec2(0., e)) - Hs(p.xy + vec2(0., e)), 2.*e));
    float d = bankD(p.xy);
    float vis = sunVis(p, hShadow(p + n*0.003));
    vec3 alb; float ao = 1., trl = 0., wv = 1.;
    if (typ > 1.5) {
      // 덤불 잎: 역광에 비치는 연두빛
      vec2 tp2 = vec2(p.x, p.y - p.z*2.2);
      vec2 lf = leaves(tp2, 0.013), lf2 = leaves(tp2*1.7 + 3.1, 0.013);
      float cl = max(clamp(lf.x, 0., 1.), clamp(lf2.x, 0., 1.)*0.8);
      float lid = lf.x > lf2.x ? lf.y : lf2.y;
      alb = mix(vec3(0.09, 0.15, 0.045), vec3(0.22, 0.3, 0.08), inf.z*0.6 + lid*0.4)*(0.45 + 0.9*smoothstep(0., 0.5, cl));
      n = normalize(n + vec3((lf.y - 0.5)*0.8, (fract(lf.y*7.3) - 0.5)*0.8, 0.)*smoothstep(0., 0.3, cl));
      alb = mix(alb, vec3(0.3, 0.28, 0.1), smoothstep(0.75, 0.9, vn(p.xy*45.))*0.5);
      ao = mix(0.35, 1., smoothstep(0., 0.12, inf.y))*(0.55 + 0.45*cl);
      trl = 1.;
    } else if (typ > 0.5) {
      // 화강암 바위: 윗면 이끼, 지의류 얼룩
      float gn = vn(p.xy*55.)*0.5 + vn(p.xy*160.)*0.3 + vn(vec2(p.x*20. + p.z*30., p.y*20.))*0.2;
      alb = mix(vec3(0.43, 0.42, 0.39), vec3(0.58, 0.57, 0.53), inf.z)*(0.72 + 0.5*gn);
      float moss = smoothstep(0.55, 0.9, n.z + (vn(p.xy*14.) - 0.5)*0.5)*smoothstep(0.2, 0.6, vn(p.xy*4. + inf.z*9.) + 0.25);
      alb = mix(alb, vec3(0.16, 0.24, 0.06)*(0.75 + 0.6*vn(p.xy*90.)), moss*0.9);
      alb = mix(alb, vec3(0.62, 0.64, 0.56), smoothstep(0.72, 0.8, vn(p.xy*30. + 5.))*0.4*(1. - moss));
      ao = mix(0.45, 1., smoothstep(0.0, 0.5, inf.y));
    } else {
      // 흙, 낙엽, 이끼, 풀 (물가 쪽은 강바닥 자갈과 이어짐)
      vec2 pq = vec2(p.x, p.y - p.z*2.2);
      float lc = h21(floor(pq*vec2(55., 75.) + floor(vn(pq*9.)*3.)));
      vec3 litter = lc < 0.3 ? vec3(0.36, 0.25, 0.14) : lc < 0.55 ? vec3(0.27, 0.19, 0.11) : lc < 0.75 ? vec3(0.42, 0.33, 0.19) : vec3(0.2, 0.16, 0.11);
      litter *= 0.75 + 0.5*vn(pq*240.);
      vec3 soil = vec3(0.2, 0.16, 0.11)*(0.8 + 0.4*vn(pq*40.));
      vec3 moss = mix(vec3(0.13, 0.2, 0.05), vec3(0.24, 0.31, 0.08), vn(pq*25.))*(0.75 + 0.5*vn(pq*130.));
      vec3 grass = mix(vec3(0.17, 0.23, 0.07), vec3(0.3, 0.33, 0.13), vn(pq*60.))*(0.7 + 0.6*vn(pq*vec2(400., 120.)));
      alb = mix(litter, soil, smoothstep(0.55, 0.8, vn(pq*7.))*0.6);
      alb = mix(alb, moss, smoothstep(0.45, 0.7, vn(pq*3.5 + 2.) + (n.z - 0.8)*0.6)*0.85);
      alb = mix(alb, grass, smoothstep(0.08, 0.16, d)*smoothstep(0.24, 0.1, d)*smoothstep(0.35, 0.6, vn(pq*6.)));
      alb = mix(alb, vec3(0.18, 0.16, 0.12), smoothstep(0.3, 1.2, inf.x)*0.6);   // 뿌리
      ao = mix(0.55, 1., smoothstep(0.4, 0.95, n.z))*(1. - 0.35*smoothstep(0.2, 1.3, inf.x))*(1. - 0.5*inf.y);
      wv = smoothstep(0.03, 0.1, d + (vn(p.xy*18.) - 0.5)*0.04);
    }
    float dif = trl > 0.5 ? max(dot(n, uL)*0.7 + 0.3, 0.) : max(dot(n, uL), 0.);
    vec3 lin = SUNC*dif*vis + AMB*(0.55 + 0.45*n.z)*ao + vec3(0.14, 0.13, 0.09)*ao;
    col = alb*lin;
    col += alb*vec3(0.9, 1.25, 0.35)*(0.25 + 0.6*max(-dot(n, uL), 0.))*vis*trl;
    if (wv < 1.) col = mix(texture2D(uBed, vec2(p.x/uWW, clamp(-p.y, 0.002, 0.14))).rgb*mix(0.56, 1.12, vis), col, wv);
    alpha = smoothstep(0.004, -0.03, p.y);
  } else if (tt < 999.) {
    // 나무줄기: 세로 껍질 골, 아래쪽 그늘진 면에 이끼
    vec3 p = ro + rd*tt;
    vec2 nr = normalize(p.xy - tc.xy), tg = vec2(-nr.y, nr.x);
    float an = atan(nr.y, nr.x), u = an*tc.z;
    vec2 ci = floor(tc.xy/TC);
    float sp = h21(ci + 7.7);
    float zb = bankBase(tc.xy, bankD(tc.xy)), hz = p.z - zb;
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
    col = bark*lin;
    float rim = pow(1. - abs(dot(n.xy, -normalize(rd.xy))), 3.)*max(dot(normalize(n.xy), normalize(uL.xy)), 0.);
    col += vec3(1., 0.95, 0.8)*rim*0.35*canopy(p);
  } else {
    col = vec3(0.1, 0.13, 0.09);
  }
  float tx = hit ? t : min(tt, 4.);
  col = mix(col, vec3(0.36, 0.44, 0.42), smoothstep(1.5, 3.2, tx)*0.3);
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
const NAMES = ['uSun', 'uBed', 'uDepth', 'uShadow', 'uBack', 'uT', 'uA', 'uDim', 'uRip', 'uWW', 'uFn', 'uBackH', 'uWallY', 'uCam', 'uFw', 'uUp', 'uRock', 'uRockR'];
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
  try {
    const pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
    gl.useProgram(pr); R.prog = pr; R.buf = null;
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); R.buf = buf; R.sh = sh;
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    R.u = {}; for (const n of NAMES) R.u[n] = gl.getUniformLocation(pr, n);
    R.tBed = tex(gl); R.tDepth = tex(gl); R.tShadow = tex(gl); R.tBack = tex(gl); R.tRock = tex(gl); R.tRockR = tex(gl);
    R.tSun = tex(gl); gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, R.tSun);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([190, 190, 190, 255]));
    gl.uniform1i(R.u.uSun, 7); gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(R.u.uBed, 0); gl.uniform1i(R.u.uDepth, 1); gl.uniform1i(R.u.uShadow, 2); gl.uniform1i(R.u.uBack, 3); gl.uniform1i(R.u.uRock, 4); gl.uniform1i(R.u.uRockR, 5);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    R.aniso = gl.getExtension('EXT_texture_filter_anisotropic') || gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic');
    R.gl = gl; R.ok = true; R.rip = new Float32Array(48);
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
function upload(unit, t, img, mip) {
  const gl = R.gl;
  gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
  if (mip) {
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    if (R.aniso) gl.texParameterf(gl.TEXTURE_2D, R.aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(R.aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
  }
}
// 자갈 바닥을 GPU로 구움 (2048x1024, 띠로 나눠 그려서 한 번에 오래 걸리지 않게)
function bake(over) {
  const gl = R.gl, W2 = 2048, H2 = 1024;
  try {
    if (!R.bakeP) {
      const pr = gl.createProgram();
      gl.attachShader(pr, R.sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, R.sh(gl.FRAGMENT_SHADER, BAKE_FS));
      gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
      R.bakeP = pr; R.bakeU = {}; for (const n of ['uOver', 'uDep', 'uSize', 'uWW', 'uL']) R.bakeU[n] = gl.getUniformLocation(pr, n);
      gl.activeTexture(gl.TEXTURE6); R.tOver = tex(gl);
    }
    const P = R.bakeP, U = R.bakeU;
    gl.useProgram(P);
    gl.bindBuffer(gl.ARRAY_BUFFER, R.buf);
    const loc = gl.getAttribLocation(P, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    upload(6, R.tOver, pot(over, W2, H2), false);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, R.tDepth);
    gl.uniform1i(U.uOver, 6); gl.uniform1i(U.uDep, 1);
    gl.uniform2f(U.uSize, W2, H2); gl.uniform1f(U.uWW, R.cam ? R.cam.ww : 2.2);
    const L = FG.LIGHT || [-0.55, -0.5, 0.8]; gl.uniform3f(U.uL, L[0], L[1], L[2]);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, R.tBed);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, W2, H2, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, R.tBed, 0);
    const okFb = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    if (okFb) {
      gl.viewport(0, 0, W2, H2); gl.enable(gl.SCISSOR_TEST);
      for (let y = 0; y < H2; y += 128) { gl.scissor(0, y, W2, 128); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
      gl.disable(gl.SCISSOR_TEST);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb);
    gl.useProgram(R.prog);
    const ml = gl.getAttribLocation(R.prog, 'p'); gl.enableVertexAttribArray(ml); gl.vertexAttribPointer(ml, 2, gl.FLOAT, false, 0, 0);
    gl.viewport(0, 0, R.canvas.width, R.canvas.height);
    if (!okFb) return false;
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, R.tBed);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    if (R.aniso) gl.texParameterf(gl.TEXTURE_2D, R.aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(R.aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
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
  upload(1, R.tDepth, pot(depth, 512, 256), true);
  if (!bed.overlay || !bake(bed)) upload(0, R.tBed, pot(bed, 2048, 1024), true);
};
// 그림으로 그린 배경 (WebGL 숲 굽기가 안 될 때)
R.setBack = function (back) {
  R.back = back; R.base2d = null;
  if (R.ok) upload(3, R.tBack, back, false);
};
// 셰이더를 텍스처에 띠로 나눠 그림
function renderTo(P, unit, t, w, h, band) {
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
  if (ok) {
    gl.viewport(0, 0, w, h); gl.enable(gl.SCISSOR_TEST);
    for (let y = 0; y < h; y += band) { gl.scissor(0, y, w, band); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
    gl.disable(gl.SCISSOR_TEST);
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb);
  gl.useProgram(R.prog);
  const ml = gl.getAttribLocation(R.prog, 'p'); gl.enableVertexAttribArray(ml); gl.vertexAttribPointer(ml, 2, gl.FLOAT, false, 0, 0);
  gl.viewport(0, 0, R.canvas.width, R.canvas.height);
  if (!ok) throw new Error('framebuffer');
}
// 건너편 숲(화면 위쪽 bw×bh)과 바닥 햇빛 지도를 GPU로 굽는다. 실패하면 false
R.bakeForest = function (bw, bh, aspect) {
  if (!R.ok || !R.cam) return false;
  const gl = R.gl, c = R.cam, L = FG.LIGHT;
  try {
    if (!R.forP) {
      const pr = gl.createProgram();
      gl.attachShader(pr, R.sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, R.sh(gl.FRAGMENT_SHADER, FOREST_FS));
      gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
      R.forP = pr; R.forU = {};
      for (const n of ['uBed', 'uCam', 'uFw', 'uUp', 'uL', 'uFn', 'uA', 'uWW', 'uBackH', 'uMode', 'uSize']) R.forU[n] = gl.getUniformLocation(pr, n);
    }
    const P = R.forP, U = R.forU;
    gl.useProgram(P);
    gl.uniform1i(U.uBed, 0);
    gl.uniform3fv(U.uCam, c.pos); gl.uniform3fv(U.uFw, c.fw); gl.uniform3fv(U.uUp, c.up); gl.uniform3f(U.uL, L[0], L[1], L[2]);
    gl.uniform1f(U.uFn, c.fn); gl.uniform1f(U.uA, aspect); gl.uniform1f(U.uWW, c.ww); gl.uniform1f(U.uBackH, c.backH);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, R.tBed);
    if (!R.sunDone) {
      gl.useProgram(P); gl.uniform1f(U.uMode, 1); gl.uniform2f(U.uSize, 1024, 512);
      renderTo(P, 7, R.tSun, 1024, 512, 64);
      R.sunDone = true;
    }
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, R.tBed);
    gl.useProgram(P); gl.uniform1f(U.uMode, 0); gl.uniform2f(U.uSize, bw, bh);
    renderTo(P, 3, R.tBack, bw, bh, 32);
    R.back = null;
    return true;
  } catch (e) {
    console.warn('숲 굽기 실패', e);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.useProgram(R.prog);
    gl.viewport(0, 0, R.canvas.width, R.canvas.height);
    return false;
  }
};
R.setRocks = function (rock, refl) {
  R.rock = rock; R.base2d = null;
  if (!R.ok) return;
  upload(4, R.tRock, rock, false); upload(5, R.tRockR, refl, false);
};
// cam: { pos:[x,y,z], fw:[...], up:[...], fn, ww, wallY, backH }
R.setCamera = function (cam) {
  R.cam = cam; R.base2d = null;
  if (!R.ok) return;
  const gl = R.gl, u = R.u;
  gl.uniform3fv(u.uCam, cam.pos); gl.uniform3fv(u.uFw, cam.fw); gl.uniform3fv(u.uUp, cam.up);
  gl.uniform1f(u.uFn, cam.fn); gl.uniform1f(u.uWW, cam.ww); gl.uniform1f(u.uWallY, cam.wallY); gl.uniform1f(u.uBackH, cam.backH);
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
