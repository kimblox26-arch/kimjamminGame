'use strict';
// WebGL 물 렌더러: 흐르는 물결, 굴절, 물속 빛무늬(커스틱), 흡수, 거품, 반사, 나뭇잎 그늘
window.FG = window.FG || {};
(() => {
const FG = window.FG;
const VS = `attribute vec2 p; varying vec2 vUv;
void main(){ vUv = vec2(p.x*0.5+0.5, 0.5-p.y*0.5); gl_Position = vec4(p, 0.0, 1.0); }`;
const FS = `precision highp float;
varying vec2 vUv;
uniform sampler2D uBed, uDepth, uShadow;
uniform float uT, uA, uDim;
uniform vec4 uRip[12];

float h21(vec2 p){ vec3 p3 = fract(vec3(p.xyx)*0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y)*p3.z); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.0-2.0*f);
  return mix(mix(h21(i), h21(i+vec2(1.,0.)), u.x), mix(h21(i+vec2(0.,1.)), h21(i+vec2(1.,1.)), u.x), u.y); }
float fbm3(vec2 p){ float s = 0.5*vn(p); p = p*2.07 + vec2(3.1,7.7); s += 0.25*vn(p); p = p*2.03 + vec2(5.3,1.9); s += 0.125*vn(p); return s/0.875; }
float fbm2(vec2 p){ float s = 0.6*vn(p); p = p*2.11 + vec2(1.3,4.7); s += 0.4*vn(p); return s; }

// 흐름 맵(두 단계 교차)으로 늘어남 없이 물결을 하류(+x)로 흘려보냄
float surf(vec2 p, float spd){
  float cyc = uT*0.15;
  float p0 = fract(cyc), p1 = fract(cyc + 0.5);
  float w = abs(1.0 - 2.0*p0);
  float L = 6.6667;
  vec2 q = vec2(p.x*uA*7.0, p.y*17.0);
  float a = fbm3(q - vec2(spd*L*p0, 0.0));
  float b = fbm3(q + vec2(17.3, 9.1) - vec2(spd*L*p1, 0.0));
  float h = mix(a, b, w);
  vec2 q2 = vec2(p.x*uA*19.0, p.y*44.0);
  float c = fbm2(q2 - vec2(spd*2.7*L*p0, 0.0));
  float d = fbm2(q2 + vec2(4.7, 2.2) - vec2(spd*2.7*L*p1, 0.0));
  return h + 0.45*mix(c, d, w);
}
float ripples(vec2 p){
  float h = 0.0;
  for (int i = 0; i < 12; i++){
    vec4 r = uRip[i];
    if (r.w <= 0.0) continue;
    float d = length((p - r.xy)*vec2(uA, 1.0));
    float x = d - (0.012 + r.z*0.11);
    h += r.w * sin(x*230.0) * exp(-x*x*1100.0) * exp(-r.z*1.7);
  }
  return h;
}
float caustics(vec2 uv){
  vec2 q = uv*vec2(uA, 1.0)*15.0;
  float t = mod(uT, 600.0)*0.7;
  vec2 w = vec2(vn(q*0.6 + vec2(t*0.35, 0.0)), vn(q*0.6 + vec2(4.1, t*0.3)));
  q += (w - 0.5)*1.8 - vec2(t*0.45, 0.0);
  float a = 1.0 - abs(vn(q + vec2(0.0, t*0.2))*2.0 - 1.0);
  float b = 1.0 - abs(vn(q*1.37 + vec2(-t*0.3, t*0.35) + 7.3)*2.0 - 1.0);
  return pow(a, 7.0)*0.45 + pow(b, 7.0)*0.45 + pow(a*b, 4.0)*1.3;
}
void main(){
  vec2 uv = vUv;
  vec4 D = texture2D(uDepth, uv);
  float dep = (D.r - 0.25)/0.75;
  float water = smoothstep(0.0, 0.035, dep);
  float spd = (0.05 + 0.08*(1.0 - smoothstep(0.0, 0.6, dep)))*7.0;
  vec2 e = vec2(1.0/900.0, 0.0);
  float h0 = surf(uv, spd) + ripples(uv);
  float hx = surf(uv + e.xy, spd) + ripples(uv + e.xy);
  float hy = surf(uv + e.yx, spd) + ripples(uv + e.yx);
  float amp = mix(0.45, 1.15, smoothstep(0.6, 0.0, dep)) * water;
  vec3 n = normalize(vec3(-(hx - h0)*24.0*amp, -(hy - h0)*24.0*amp, 1.0));

  vec2 refr = n.xy*(0.004 + max(dep, 0.0)*0.02)*water;
  vec3 bed = texture2D(uBed, uv + refr).rgb;
  float body = texture2D(uShadow, uv + refr*1.3).a;
  vec2 so = vec2(0.005, 0.009)*(0.4 + max(dep, 0.0)*2.2);
  float br = 0.002 + max(dep, 0.0)*0.006;
  vec2 sp = uv + refr + so;
  float cs = texture2D(uShadow, sp).a*0.4
    + texture2D(uShadow, sp + vec2(br, 0.0)).a*0.15 + texture2D(uShadow, sp - vec2(br, 0.0)).a*0.15
    + texture2D(uShadow, sp + vec2(0.0, br)).a*0.15 + texture2D(uShadow, sp - vec2(0.0, br)).a*0.15;
  bed *= 1.0 - cs*0.5*water;

  float canopy = smoothstep(0.28, 0.72, fbm3(uv*vec2(uA, 1.0)*2.4 + vec2(uT*0.012, sin(uT*0.21)*0.04)));
  canopy = mix(canopy, 0.35, smoothstep(0.2, 0.0, uv.y)*0.6);
  float light = mix(0.6, 1.12, canopy);
  float cau = caustics(uv + refr*0.6);
  bed *= 1.0 + cau*0.7*water*(1.0 - smoothstep(0.1, 0.9, dep)*0.75)*(0.35 + 0.65*canopy);

  vec3 ab = exp(-max(dep, 0.0)*vec3(3.0, 1.35, 1.25)*1.45);
  vec3 deepC = vec3(0.025, 0.1, 0.09);
  vec3 col = mix(bed, bed*ab + deepC*(1.0 - ab), water);
  col = mix(col, col*0.1 + deepC*0.1, clamp(body*0.95, 0.0, 1.0)*water);

  float wet = smoothstep(-0.06, 0.0, dep)*(1.0 - water);
  col *= 1.0 - 0.32*wet;
  col *= light;

  float fn = fbm3(vec2(uv.x*uA*15.0 - mod(uT, 600.0)*2.3, uv.y*58.0));
  float fn2 = vn(vec2(uv.x*uA*60.0 - mod(uT, 600.0)*6.0, uv.y*160.0));
  float foam = smoothstep(0.5, 0.95, D.g*(0.45 + 0.8*fn) + fn2*0.18*D.g)*water;
  col = mix(col, vec3(0.88, 0.93, 0.92)*mix(0.7, 1.0, canopy), foam*0.55);

  vec3 sky = vec3(0.72, 0.84, 0.88);
  float fres = 0.02 + 0.4*pow(1.0 - n.z, 1.4);
  col = mix(col, sky*light, fres*water);
  vec3 Lv = normalize(vec3(-0.35, -0.55, 0.76));
  vec3 Hv = normalize(Lv + vec3(0.0, 0.0, 1.0));
  float nh = max(dot(n, Hv), 0.0);
  col += vec3(1.0, 0.97, 0.9)*(pow(nh, 300.0)*1.5 + pow(nh, 40.0)*0.06)*water*smoothstep(0.4, 0.9, canopy);

  col = clamp(col, 0.0, 1.0);
  col = col*col*(3.0 - 2.0*col)*0.25 + col*0.75;
  col *= vec3(1.02, 1.0, 0.97);
  vec2 vv = (uv - 0.5)*vec2(1.1, 1.25);
  col *= 1.0 - dot(vv, vv)*0.6;
  col *= mix(1.0, 0.55, uDim);
  gl_FragColor = vec4(col, 1.0);
}`;

const R = { ok: false, gl: null, canvas: null, scale: 1 };
function tex(gl) {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return t;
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
  try {
    const pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
    gl.useProgram(pr);
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    R.u = {}; for (const n of ['uBed', 'uDepth', 'uShadow', 'uT', 'uA', 'uDim', 'uRip']) R.u[n] = gl.getUniformLocation(pr, n);
    R.tBed = tex(gl); R.tDepth = tex(gl); R.tShadow = tex(gl);
    gl.uniform1i(R.u.uBed, 0); gl.uniform1i(R.u.uDepth, 1); gl.uniform1i(R.u.uShadow, 2);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    R.gl = gl; R.ok = true; R.rip = new Float32Array(48);
  } catch (e) {
    console.warn('WebGL 셰이더 실패, 2D로 대체', e);
    R.ok = false;
    const nc = canvas.cloneNode(); canvas.replaceWith(nc); R.canvas = nc; R.ctx2d = nc.getContext('2d');
  }
  return R.ok;
};
R.setTextures = function (bed, depth) {
  R.bed = bed; R.depth = depth;
  if (!R.ok) return;
  const gl = R.gl;
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, R.tBed); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bed);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, R.tDepth); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, depth);
};
R.resize = function (w, h, scale) {
  R.scale = scale;
  R.canvas.width = Math.max(2, Math.round(w * scale)); R.canvas.height = Math.max(2, Math.round(h * scale));
  if (R.ok) R.gl.viewport(0, 0, R.canvas.width, R.canvas.height);
};
// ripples: [{x,y(uv), age, amp}]
R.render = function (t, aspect, shadowCanvas, ripples, dim) {
  if (!R.ok) return R.render2d(shadowCanvas, dim);
  const gl = R.gl;
  gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, R.tShadow);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, shadowCanvas);
  R.rip.fill(0);
  for (let i = 0; i < Math.min(12, ripples.length); i++) {
    const r = ripples[ripples.length - 1 - i];
    R.rip[i * 4] = r.u; R.rip[i * 4 + 1] = r.v; R.rip[i * 4 + 2] = r.age; R.rip[i * 4 + 3] = r.amp;
  }
  gl.uniform4fv(R.u.uRip, R.rip);
  gl.uniform1f(R.u.uT, t); gl.uniform1f(R.u.uA, aspect); gl.uniform1f(R.u.uDim, dim);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
};
// WebGL이 없을 때: 텍스처 + 단순한 물 색
R.render2d = function (shadowCanvas, dim) {
  const g = R.ctx2d; if (!g || !R.bed) return;
  const w = R.canvas.width, h = R.canvas.height;
  if (!R.base2d) {
    const c = document.createElement('canvas'); c.width = R.depth.width; c.height = R.depth.height;
    const cg = c.getContext('2d'); cg.drawImage(R.depth, 0, 0);
    const id = cg.getImageData(0, 0, c.width, c.height);
    for (let i = 0; i < id.data.length; i += 4) {
      const d = (id.data[i] / 255 - 0.25) / 0.75;
      id.data[i] = 8; id.data[i + 1] = 40; id.data[i + 2] = 38; id.data[i + 3] = d > 0 ? Math.min(220, 60 + d * 220) : 0;
    }
    cg.putImageData(id, 0, 0);
    R.base2d = c;
  }
  g.drawImage(R.bed, 0, 0, w, h);
  g.drawImage(R.base2d, 0, 0, w, h);
  g.globalAlpha = 0.8; g.drawImage(shadowCanvas, 0, 0, w, h); g.globalAlpha = 1;
  if (dim > 0) { g.fillStyle = `rgba(0,0,0,${dim * 0.45})`; g.fillRect(0, 0, w, h); }
};
R.invalidate2d = () => { R.base2d = null; };
FG.GLR = R;
})();
