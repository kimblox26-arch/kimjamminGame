// 절차적 텍스처 도구: 이음새 없는 노이즈, 콘크리트, 나무결, 볼록 무늬 노멀맵
import * as THREE from 'three';

export function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

export function tileNoise(N, P, seed) {
  const r = rng(seed), L = Float32Array.from({ length: P * P }, r), out = new Float32Array(N * N);
  for (let y = 0; y < N; y++) {
    const fy = y / N * P, j = Math.floor(fy), ty = fy - j, sy = ty * ty * (3 - 2 * ty), j1 = (j + 1) % P;
    for (let x = 0; x < N; x++) {
      const fx = x / N * P, i = Math.floor(fx), tx = fx - i, sx = tx * tx * (3 - 2 * tx), i1 = (i + 1) % P;
      const a = L[j * P + i], b = L[j * P + i1], c = L[j1 * P + i], d = L[j1 * P + i1];
      const top = a + (b - a) * sx;
      out[y * N + x] = top + ((c + (d - c) * sx) - top) * sy;
    }
  }
  return out;
}
export function tileFbm(N, P0, oct, seed) {
  const out = new Float32Array(N * N); let amp = 0.5, tot = 0;
  for (let o = 0; o < oct; o++) { const n = tileNoise(N, P0 << o, seed + o * 17); for (let i = 0; i < out.length; i++) out[i] += n[i] * amp; tot += amp; amp *= 0.5; }
  for (let i = 0; i < out.length; i++) out[i] /= tot;
  return out;
}
export function dataTex(N, rgba, srgb, M = N) {
  const t = new THREE.DataTexture(rgba, N, M, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
  return t;
}
// 높이 배열 → 노멀맵
export function normalFromHeight(N, H, k, M = N) {
  const out = new Uint8Array(N * M * 4);
  for (let y = 0; y < M; y++) for (let x = 0; x < N; x++) {
    const hx = H[y * N + (x + N - 1) % N] - H[y * N + (x + 1) % N], hy = H[((y + M - 1) % M) * N + x] - H[((y + 1) % M) * N + x];
    const nx = hx * k, ny = hy * k, l = Math.hypot(nx, ny, 1);
    out.set([(nx / l * 0.5 + 0.5) * 255, (ny / l * 0.5 + 0.5) * 255, (0.5 / l + 0.5) * 255, 255], (y * N + x) * 4);
  }
  return dataTex(N, out, false, M);
}
// 콘크리트: 얼룩·흘러내린 자국·작은 구멍
export function concrete(N, base, seed, streaks = 0) {
  const a = tileFbm(N, 4, 5, seed), b = tileFbm(N, 16, 3, seed + 5), r = rng(seed), H = new Float32Array(N * N), col = new Uint8Array(N * N * 4);
  const st = new Float32Array(N);
  for (let i = 0; i < streaks; i++) { const x = r() * N | 0, w = 2 + r() * 10, s = r() * 0.12; for (let j = -w; j <= w; j++) st[(x + j + N) % N] += s * (1 - Math.abs(j) / w); }
  for (let i = 0; i < N * N; i++) {
    const x = i % N, y = i / N | 0;
    let v = base * (0.78 + a[i] * 0.4 + (b[i] - 0.5) * 0.18) * (1 - st[x] * (0.5 + 0.5 * y / N));
    const pit = r() < 0.004 ? 0.55 : 1;
    v *= pit; H[i] = b[i] * 0.6 + a[i] * 0.4 - (pit < 1 ? 0.4 : 0);
    col.set([v * 255, v * 252, v * 246, 255], i * 4);
  }
  return { map: dataTex(N, col, true), normalMap: normalFromHeight(N, H, N / 256 * 1.6) };
}
// 나무결 (책상)
export function wood(N) {
  const n = tileFbm(N, 4, 4, 77), f = tileFbm(N, 32, 2, 78), col = new Uint8Array(N * N * 4);
  for (let i = 0; i < N * N; i++) {
    const x = i % N, y = i / N | 0;
    const g = Math.sin((y / N * 18 + n[i] * 6) * Math.PI * 2) * 0.5 + 0.5, v = 0.55 + g * 0.25 + (f[i] - 0.5) * 0.2;
    col.set([110 * v, 66 * v, 38 * v, 255], i * 4);
  }
  return dataTex(N, col, true);
}
// 볼록볼록 계란판 스펀지
export function eggFoam(N) {
  const H = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) H[y * N + x] = Math.sin(x / N * Math.PI * 16) * Math.sin(y / N * Math.PI * 16);
  return normalFromHeight(N, H, 3);
}
// 가로 줄무늬(알루미늄 가방 표면)
export function ribs(N) {
  const H = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) H[y * N + x] = Math.abs(Math.sin(y / N * Math.PI * 24));
  return normalFromHeight(N, H, 0.8);
}
// 캔버스에 그려서 텍스처로
export function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
export const dotTex = () => canvasTex(64, 64, (g, w) => {
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.4, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, w, w);
});
// 빛줄기(가짜 볼류메트릭): 원뿔 메시용, 아래로 갈수록 옅어짐
export function beamMat(color, inten) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    uniforms: { uC: { value: new THREE.Color(color) }, uI: { value: inten } },
    vertexShader: `varying float vY; varying vec3 vN, vV;
      void main(){ vY = uv.y; vec4 mv = modelViewMatrix * vec4(position, 1.); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 uC; uniform float uI; varying float vY; varying vec3 vN, vV;
      void main(){ float f = pow(abs(dot(normalize(vN), normalize(vV))), 2.); gl_FragColor = vec4(uC * f * pow(vY, 1.6) * uI, 1.); }`,
  });
}
export const FONT = '"Pretendard","Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",sans-serif';
