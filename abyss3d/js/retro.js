// 옛날 게임 화면: 저해상도 렌더 → 15비트 색 + 바이어 디더링, 정점 흔들림(PS1 스타일)
import * as THREE from 'three';

// 모든 재질이 컴파일되기 전에 호출해야 한다
export function patchVertexSnap(on) {
  if (!on || THREE.ShaderChunk.project_vertex.includes('RETRO_SNAP')) return;
  THREE.ShaderChunk.project_vertex += `
  // RETRO_SNAP: 화면 격자에 정점을 붙여 흔들리게
  if (gl_Position.w > 0.0) {
    vec2 snapRes = vec2(320.0, 180.0);
    gl_Position.xy = floor(gl_Position.xy / gl_Position.w * snapRes + 0.5) / snapRes * gl_Position.w;
  }`;
}

const VS = `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const FS = `
uniform sampler2D tDiffuse; uniform float levels; uniform float dither; uniform float t;
varying vec2 vUv;
float bayer(vec2 p) {
  int x = int(mod(p.x, 4.0)), y = int(mod(p.y, 4.0)), i = x + y * 4;
  float m[16]; m[0]=0.;m[1]=8.;m[2]=2.;m[3]=10.;m[4]=12.;m[5]=4.;m[6]=14.;m[7]=6.;m[8]=3.;m[9]=11.;m[10]=1.;m[11]=9.;m[12]=15.;m[13]=7.;m[14]=13.;m[15]=5.;
  for (int k = 0; k < 16; k++) if (k == i) return m[k] / 16.0;
  return 0.0;
}
void main() {
  vec3 c = texture2D(tDiffuse, vUv).rgb;
  c = pow(max(c, 0.0), vec3(1.0 / 2.2));
  c += (bayer(gl_FragCoord.xy) - 0.5) * dither / levels;
  c = floor(c * levels + 0.5) / levels;
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`;

export class Retro {
  constructor(renderer) {
    this.r = renderer;
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true });
    this.mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: { tDiffuse: { value: this.rt.texture }, levels: { value: 31 }, dither: { value: 1 }, t: { value: 0 } }, depthTest: false, depthWrite: false });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat);
    this.quad.frustumCulled = false;
    this.scene = new THREE.Scene(); this.scene.add(this.quad);
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  }
  // 세로 해상도(lines) 기준으로 내부 크기를 정한다
  setSize(w, h, lines) {
    const H = Math.min(h, lines), W = Math.round(H * w / h);
    this.r.setPixelRatio(1);
    this.r.setSize(W, H, false);
    this.rt.setSize(W, H);
    return [W, H];
  }
  render(passes) {
    const r = this.r;
    r.setRenderTarget(this.rt);
    r.clear();
    passes.forEach(([s, c], i) => { if (i) r.clearDepth(); r.render(s, c); });
    r.setRenderTarget(null);
    r.render(this.scene, this.cam);
  }
}
