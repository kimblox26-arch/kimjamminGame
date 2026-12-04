// 하늘: 대기 산란 느낌의 그라데이션 + 해 + 흘러가는 구름 (선형 HDR 값)
export const SKY_GLSL = /* glsl */`
uniform vec3 uSun;
uniform float uTime;
float sk_h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float sk_n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(sk_h(i), sk_h(i + vec2(1, 0)), f.x), mix(sk_h(i + vec2(0, 1)), sk_h(i + vec2(1, 1)), f.x), f.y); }
float sk_fbm(vec2 p){ float v = 0., a = .5; for (int i = 0; i < 6; i++) { v += a * sk_n(p); p = p * 2.03 + vec2(1.7, 9.2); a *= .5; } return v; }

vec3 skyBase(vec3 d){
  float h = max(d.y, 0.);
  float sd = max(dot(d, uSun), 0.);
  vec3 zen = vec3(0.045, 0.16, 0.48), hor = vec3(0.50, 0.62, 0.78);
  vec3 c = mix(hor, zen, pow(h, 0.42));
  c += vec3(0.95, 0.55, 0.28) * pow(sd, 5.) * 0.32 * (1. - h * .6);   // 해 쪽 따뜻한 빛
  c += vec3(1.0, 0.82, 0.58) * pow(sd, 48.) * 0.9;                    // 해 주변 광륜
  c += vec3(0.22, 0.2, 0.18) * exp(-h * 22.);                           // 지평선의 밝은 띠
  return c;
}
vec3 skyCol(vec3 d){
  vec3 c = skyBase(d);
  if (d.y > 0.) {
    vec2 uv = d.xz / (d.y + 0.06) * 0.9 + vec2(uTime * 0.0035, uTime * 0.0012);
    float n = sk_fbm(uv);
    float cov = smoothstep(0.5, 0.78, n);
    float sh = sk_fbm(uv + uSun.xz * 0.09);
    float lit = clamp(0.62 + (n - sh) * 3.2, 0.28, 1.25);
    float sd = max(dot(d, uSun), 0.);
    vec3 cc = mix(vec3(0.38, 0.43, 0.55), vec3(1.25, 1.17, 1.05), lit) + vec3(1., .8, .55) * pow(sd, 8.) * 0.8;
    c = mix(c, cc, cov * smoothstep(0.0, 0.22, d.y) * 0.92);
  }
  float sd = dot(d, uSun);
  c += vec3(1.0, 0.9, 0.75) * smoothstep(0.99955, 0.99975, sd) * 60.;  // 해
  return c;
}`;

export const SKY_VERT = 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position.z = gl_Position.w * 0.99999; }';
export const SKY_FRAG = SKY_GLSL + `
varying vec3 vD;
void main(){ gl_FragColor = vec4(skyCol(normalize(vD)), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
