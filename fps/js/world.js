// DUSKLINE — 월드: 절차적 텍스처 · 하늘 · 레벨 · 충돌 · AI 길찾기 격자
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const ARENA = 35;                       // 벽 안쪽 반경(m)
export const SUN_DIR = new THREE.Vector3(-0.6, 0.21, -0.77).normalize();
export const FOG = new THREE.Color(0.86, 0.43, 0.21);

export function rng(s) {
  return () => {
    s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// 정점색(병합용)
export function paint(g, c, jit = 0) {
  const n = g.attributes.position.count, a = new Float32Array(n * 3);
  const k = 1 + (Math.random() - 0.5) * jit;
  for (let i = 0; i < n; i++) { a[i * 3] = c.r * k; a[i * 3 + 1] = c.g * k; a[i * 3 + 2] = c.b * k; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}

/* ───────────── 절차적 텍스처 ───────────── */
function fbm(s, cells, oct, seed) {
  const r = rng(seed), out = new Float32Array(s * s);
  let amp = 1, tot = 0;
  for (let o = 0; o < oct; o++, cells *= 2, amp *= 0.5) {
    const g = new Float32Array(cells * cells);
    for (let i = 0; i < g.length; i++) g[i] = r();
    for (let y = 0; y < s; y++) {
      const fy = y / s * cells, y0 = fy | 0, ty = fy - y0, sy = ty * ty * (3 - 2 * ty), y1 = (y0 + 1) % cells;
      for (let x = 0; x < s; x++) {
        const fx = x / s * cells, x0 = fx | 0, tx = fx - x0, sx = tx * tx * (3 - 2 * tx), x1 = (x0 + 1) % cells;
        const a = g[y0 * cells + x0], b = g[y0 * cells + x1], c = g[y1 * cells + x0], d = g[y1 * cells + x1];
        const top = a + (b - a) * sx, bot = c + (d - c) * sx;
        out[y * s + x] += amp * (top + (bot - top) * sy);
      }
    }
    tot += amp;
  }
  for (let i = 0; i < out.length; i++) out[i] /= tot;
  return out;
}

function bake(s, col, H, str) {
  const mk = () => { const c = document.createElement('canvas'); c.width = c.height = s; return c; };
  const c1 = mk(), c2 = mk(), x1 = c1.getContext('2d'), x2 = c2.getContext('2d');
  const d1 = x1.createImageData(s, s), d2 = x2.createImageData(s, s);
  str *= s / 512;
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    const i = y * s + x, o = i * 4;
    d1.data[o] = col[i * 3]; d1.data[o + 1] = col[i * 3 + 1]; d1.data[o + 2] = col[i * 3 + 2]; d1.data[o + 3] = 255;
    const dx = H[y * s + (x + 1) % s] - H[y * s + (x + s - 1) % s];
    const dy = H[((y + 1) % s) * s + x] - H[((y + s - 1) % s) * s + x];
    const nx = -dx * str, ny = dy * str, l = Math.hypot(nx, ny, 1);
    d2.data[o] = (nx / l * 0.5 + 0.5) * 255; d2.data[o + 1] = (ny / l * 0.5 + 0.5) * 255;
    d2.data[o + 2] = (0.5 / l + 0.5) * 255; d2.data[o + 3] = 255;
  }
  x1.putImageData(d1, 0, 0); x2.putImageData(d2, 0, 0);
  return [c1, c2];
}

function cracks(s, col, H, r, n) {
  for (let k = 0; k < n; k++) {
    let x = r() * s, y = r() * s, a = r() * 6.283;
    const len = s * (0.15 + r() * 0.4);
    for (let j = 0; j < len; j++) {
      a += (r() - 0.5) * 0.6; x = (x + Math.cos(a) + s) % s; y = (y + Math.sin(a) + s) % s;
      const i = (y | 0) * s + (x | 0);
      col[i * 3] *= 0.5; col[i * 3 + 1] *= 0.5; col[i * 3 + 2] *= 0.5; H[i] -= 1.2;
    }
  }
}

function genAsphalt(s) {
  const a = fbm(s, 4, 5, 11), b = fbm(s, 24, 3, 12), r = rng(13);
  const col = new Float32Array(s * s * 3), H = new Float32Array(s * s);
  for (let i = 0; i < s * s; i++) {
    const g = r();
    const v = 0.42 + (a[i] - 0.5) * 0.5 + (b[i] - 0.5) * 0.25 + (g - 0.5) * 0.22;
    const c = 58 + v * 72 - Math.max(0, (0.36 - a[i]) * 2.5) * 30;
    col[i * 3] = c; col[i * 3 + 1] = c * 0.97; col[i * 3 + 2] = c * 0.93;
    H[i] = b[i] * 0.8 + g * 0.35;
  }
  cracks(s, col, H, r, 16);
  return bake(s, col, H, 1.6);
}

function genConcrete(s) {
  const a = fbm(s, 3, 5, 21), b = fbm(s, 20, 3, 22), st = fbm(s, 48, 2, 23), r = rng(24);
  const col = new Float32Array(s * s * 3), H = new Float32Array(s * s);
  const half = s / 2, q = s / 4, hr = s / 90;
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    const i = y * s + x, g = r();
    let v = 150 + (a[i] - 0.5) * 70 + (b[i] - 0.5) * 26 + (g - 0.5) * 16;
    v -= Math.max(0, st[x] - 0.48) * 2 * 60 * (0.35 + 0.65 * (1 - y / s));       // 흘러내린 얼룩
    let h = b[i] * 0.6 + g * 0.25;
    const sx = Math.min(x % half, half - x % half), sy = Math.min(y % half, half - y % half);
    if (sx < 1 + s / 512 || sy < 1 + s / 512) { v *= 0.7; h -= 0.8; }             // 거푸집 이음새
    const u = ((x - s / 8) % q + q) % q, w = ((y - s / 8) % q + q) % q;
    const du = Math.min(u, q - u), dw = Math.min(w, q - w);
    if (du * du + dw * dw < hr * hr) { v *= 0.45; h -= 1.5; }                       // 타이 구멍
    col[i * 3] = v; col[i * 3 + 1] = v * 0.97; col[i * 3 + 2] = v * 0.91; H[i] = h;
  }
  cracks(s, col, H, r, 5);
  return bake(s, col, H, 1.5);
}

function genContainer(s) {
  const a = fbm(s, 4, 5, 31), b = fbm(s, 16, 4, 32), r = rng(33);
  const col = new Float32Array(s * s * 3), H = new Float32Array(s * s);
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    const i = y * s + x, g = r(), yy = y / s;
    const rib = sstep(-0.35, 0.35, Math.sin(x / s * Math.PI * 18));
    let k = 0.86 + (b[i] - 0.5) * 0.25 + (g - 0.5) * 0.06 + rib * 0.08;
    const rust = sstep(0.62, 0.7, a[i] * 0.7 + b[i] * 0.35 + yy * 0.2);
    k *= 1 - Math.pow(yy, 5) * 0.55;                                             // 하단 흙때
    let cr = 210 * k, cg = 208 * k, cb = 204 * k;
    cr += (150 * k - cr) * rust; cg += (88 * k - cg) * rust; cb += (60 * k - cb) * rust;
    let h = rib + rust * g * 0.15;
    if (yy < 0.03 || yy > 0.97) { cr *= 0.55; cg *= 0.55; cb *= 0.55; h = 1.4; }    // 프레임 레일
    col[i * 3] = cr; col[i * 3 + 1] = cg; col[i * 3 + 2] = cb; H[i] = h;
  }
  return bake(s, col, H, 6);
}

function genCrate(s) {
  const a = fbm(s, 6, 4, 41), r = rng(42);
  const col = new Float32Array(s * s * 3), H = new Float32Array(s * s);
  const bw = s * 0.09;
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    const i = y * s + x, g = r();
    let k = 0.85 + (a[i] - 0.5) * 0.3 + (g - 0.5) * 0.08, h = a[i] * 0.3;
    const edge = Math.min(x, y, s - 1 - x, s - 1 - y);
    if (edge < bw) { k *= 0.8; h = 1; if (edge < 2 || edge > bw - 2) k *= 0.6; }
    else if (y % (s / 4) < 2) { k *= 0.55; h -= 0.6; }
    col[i * 3] = 92 * k; col[i * 3 + 1] = 100 * k; col[i * 3 + 2] = 64 * k; H[i] = h;
  }
  const [c1, c2] = bake(s, col, H, 3);
  const x = c1.getContext('2d');
  x.fillStyle = 'rgba(225,220,190,0.78)'; x.font = `bold ${s * 0.1 | 0}px monospace`; x.textAlign = 'center';
  x.fillText('DL-7  5.56', s / 2, s * 0.47); x.font = `bold ${s * 0.07 | 0}px monospace`; x.fillText('▲ THIS SIDE UP', s / 2, s * 0.64);
  return [c1, c2];
}

function tex(c, srgb, an) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = an;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function glowTexture(size = 64, soft = 2) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const x = c.getContext('2d'), g = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25 / soft, 'rgba(255,255,255,0.6)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(c);
}

/* ───────────── 하늘 ───────────── */
function skyMaterial(sunOn) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { sunDir: { value: SUN_DIR }, sunOn: { value: sunOn } },
    vertexShader: `varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`,
    fragmentShader: `
      uniform vec3 sunDir; uniform float sunOn; varying vec3 vDir;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
      void main(){
        vec3 d = normalize(vDir); float h = d.y; float s = max(dot(d, sunDir), 0.0);
        vec3 zen = vec3(0.03, 0.055, 0.15), mid = vec3(0.3, 0.19, 0.25), hor = vec3(1.0, 0.47, 0.2), gnd = vec3(0.05, 0.04, 0.035);
        vec3 col = h > 0.0 ? mix(hor, mix(mid, zen, smoothstep(0.12, 0.55, h)), smoothstep(0.0, 0.14, h))
                           : mix(hor * 0.6, gnd, smoothstep(0.0, 0.1, -h));
        col = mix(col, col * vec3(0.55, 0.7, 1.25), (1.0 - s) * 0.35 * smoothstep(0.0, 0.3, h));
        col += vec3(1.0, 0.45, 0.15) * pow(s, 6.0) * 0.5 + vec3(1.0, 0.75, 0.45) * pow(s, 48.0) * 0.9;
        if (h > 0.01) {
          vec2 uv = d.xz / (h + 0.08) * vec2(0.5, 1.6);
          float c = noise(uv * 1.3) * 0.55 + noise(uv * 2.9) * 0.3 + noise(uv * 6.1) * 0.15;
          c = smoothstep(0.5, 0.78, c) * smoothstep(0.01, 0.12, h) * (1.0 - smoothstep(0.45, 0.85, h));
          vec3 cc = mix(vec3(0.22, 0.1, 0.14), vec3(1.5, 0.62, 0.3), pow(s, 3.0) * 0.8 + 0.2);
          col = mix(col, cc, c * 0.85);
        }
        col += sunOn * vec3(1.0, 0.8, 0.55) * smoothstep(0.9990, 0.9995, s) * 30.0;
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/* ───────────── 월드 ───────────── */
function boxGeo(w, h, d, s) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) {
    const i = f * 4 + k; uv.setXY(i, uv.getX(i) * dims[f][0] / s, uv.getY(i) * dims[f][1] / s);
  }
  return g;
}

export class World {
  constructor(scene, P, renderer) {
    this.scene = scene; this.colliders = []; this.B = {};
    const s = P.tex, an = P.aniso;
    const T = (gen, sz) => { const [c1, c2] = gen(sz); return { map: tex(c1, true, an), normalMap: tex(c2, false, an) }; };
    const asphalt = T(genAsphalt, s), concrete = T(genConcrete, s), container = T(genContainer, s), crate = T(genCrate, Math.max(128, s / 2));
    const M = o => new THREE.MeshStandardMaterial({ vertexColors: true, ...o });
    this.mats = {
      ground: new THREE.MeshStandardMaterial({ ...asphalt, roughness: 0.93, normalScale: new THREE.Vector2(0.8, 0.8) }),
      concrete: M({ ...concrete, roughness: 0.9 }),
      container: M({ ...container, roughness: 0.55, metalness: 0.4 }),
      crate: M({ ...crate, roughness: 0.82 }),
      metal: M({ roughness: 0.38, metalness: 0.85 }),
      paint: M({ roughness: 0.55, metalness: 0.15 }),
      lamp: new THREE.MeshBasicMaterial({ color: new THREE.Color(7, 4, 1.6), vertexColors: true }),
    };
    this.mats.bgconcrete = this.mats.concrete; this.mats.bgpaint = this.mats.paint; this.mats.bgmetal = this.mats.metal;
    this.glowTex = glowTexture(64);

    scene.fog = new THREE.FogExp2(FOG, 0.0075);
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), skyMaterial(1));
    this.sky.frustumCulled = false; this.sky.renderOrder = 1000;
    scene.add(this.sky);
    const pm = new THREE.PMREMGenerator(renderer), es = new THREE.Scene();
    es.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), skyMaterial(0)));
    this.env = pm.fromScene(es, 0.02).texture; pm.dispose();
    scene.environment = this.env;

    const sun = this.sun = new THREE.DirectionalLight(0xffc49a, 3.2);
    if (P.shadow) {
      sun.castShadow = true; sun.shadow.mapSize.set(P.shadow, P.shadow);
      const R = this.shadowR = P.shadow >= 2048 ? 34 : 26, c = sun.shadow.camera;
      c.left = c.bottom = -R; c.right = c.top = R; c.near = 1; c.far = 170;
      sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;
      this.texel = 2 * R / P.shadow;
      this.L = new THREE.Matrix4().lookAt(new THREE.Vector3(), SUN_DIR.clone().negate(), new THREE.Vector3(0, 1, 0));
      this.Linv = this.L.clone().invert();
    }
    scene.add(sun, sun.target);

    this._level(); this._background(); this._flush(); this._grid();
  }

  _add(b, g, col, jit = 0) {
    if (g.index) g = g.toNonIndexed();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    paint(g, col.isColor ? col : new THREE.Color(col), jit);
    (this.B[b] ||= []).push(g);
  }
  box(b, x, y, z, w, h, d, col, o = {}) {
    const g = boxGeo(w, h, d, o.uv ?? 2.6); g.translate(x, y + h / 2, z);
    this._add(b, g, col, o.jit ?? 0.1);
    if (o.solid !== false) this.colliders.push({ x0: x - w / 2, y0: y, z0: z - d / 2, x1: x + w / 2, y1: y + h, z1: z + d / 2, ns: !!o.ns });
  }
  cyl(b, x, y, z, r, h, col, seg = 12, solid = true) {
    const g = new THREE.CylinderGeometry(r, r, h, seg); g.translate(x, y + h / 2, z); this._add(b, g, col, 0.12);
    if (solid) this.colliders.push({ x0: x - r, y0: y, z0: z - r, x1: x + r, y1: y + h, z1: z + r });
  }

  _level() {
    const A = ARENA, WH = 6.5, T = 1.2, box = this.box.bind(this), cc = 0xb8b2a8, yel = 0xd8a420;
    // 외벽 + 갓 + 기둥
    box('concrete', 0, 0, -A - T / 2, 2 * A + 2 * T, WH, T, cc);
    box('concrete', 0, 0, A + T / 2, 2 * A + 2 * T, WH, T, cc);
    box('concrete', -A - T / 2, 0, 0, T, WH, 2 * A, cc);
    box('concrete', A + T / 2, 0, 0, T, WH, 2 * A, cc);
    box('metal', 0, WH, -A - T / 2, 2 * A + 2.6, 0.25, T + 0.3, 0x4a4d52, { solid: false });
    box('metal', 0, WH, A + T / 2, 2 * A + 2.6, 0.25, T + 0.3, 0x4a4d52, { solid: false });
    box('metal', -A - T / 2, WH, 0, T + 0.3, 0.25, 2 * A, 0x4a4d52, { solid: false });
    box('metal', A + T / 2, WH, 0, T + 0.3, 0.25, 2 * A, 0x4a4d52, { solid: false });
    for (let k = -28; k <= 28; k += 8) {
      box('concrete', k, 0, -A + 0.3, 1.1, WH + 0.5, 0.6, 0xa39d93);
      box('concrete', k, 0, A - 0.3, 1.1, WH + 0.5, 0.6, 0xa39d93);
      if (Math.abs(k) > 4) { box('concrete', -A + 0.3, 0, k, 0.6, WH + 0.5, 1.1, 0xa39d93); box('concrete', A - 0.3, 0, k, 0.6, WH + 0.5, 1.1, 0xa39d93); }
    }
    // 게이트 셔터
    for (const sx of [-1, 1]) {
      box('container', sx * (A - 0.15), 0, 0, 0.3, 5.2, 6.4, 0x8a8f94);
      box('metal', sx * (A - 0.35), 5.2, 0, 0.7, 0.6, 7.4, 0x3a3c40);
      box('paint', sx * (A - 0.4), 0, -3.5, 0.5, 5.8, 0.5, yel);
      box('paint', sx * (A - 0.4), 0, 3.5, 0.5, 5.8, 0.5, yel);
    }
    // 북쪽 벽 배관
    for (const [y, r, c] of [[2.2, 0.22, 0x6b5a48], [2.75, 0.15, 0x4a5560]]) {
      const g = new THREE.CylinderGeometry(r, r, 62, 12); g.rotateZ(Math.PI / 2); g.translate(0, y, -A + 0.9); this._add('metal', g, c);
    }
    for (let x = -30; x <= 30; x += 6) box('metal', x, 1.8, -A + 0.55, 0.12, 1.3, 0.75, 0x2e3034, { solid: false });
    this.colliders.push({ x0: -31, y0: 1.95, z0: -A, x1: 31, y1: 2.95, z1: -A + 1.15, ns: false });

    // 중앙 관제 플랫폼
    box('concrete', 0, 2.7, 0, 14, 0.3, 10, 0xb0aaa0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box('concrete', sx * 6.4, 0, sz * 4.4, 0.7, 2.7, 0.7, 0xa8a298);
    for (const sx of [-1, 1]) for (let i = 1; i <= 10; i++) box('concrete', sx * (7 + (10.5 - i) * 0.4), 0, 0, 0.4, i * 0.3, 2.4, 0xb4aea4, { uv: 1.3 });
    const rail = (x0, z0, x1, z1, y) => {
      const lx = Math.abs(x1 - x0) > Math.abs(z1 - z0), len = Math.hypot(x1 - x0, z1 - z0), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      box('paint', cx, y + 0.95, cz, lx ? len : 0.07, 0.07, lx ? 0.07 : len, yel, { solid: false });
      box('paint', cx, y + 0.5, cz, lx ? len : 0.05, 0.05, lx ? 0.05 : len, yel, { solid: false });
      const n = Math.max(1, Math.round(len / 1.5));
      for (let i = 0; i <= n; i++) box('paint', x0 + (x1 - x0) * i / n, y, z0 + (z1 - z0) * i / n, 0.07, 1, 0.07, yel, { solid: false });
      this.colliders.push({ x0: Math.min(x0, x1) - 0.06, y0: y, z0: Math.min(z0, z1) - 0.06, x1: Math.max(x0, x1) + 0.06, y1: y + 1, z1: Math.max(z0, z1) + 0.06, ns: true });
    };
    rail(-7, 4.95, 7, 4.95, 3); rail(-7, -4.95, 7, -4.95, 3);
    for (const sx of [-1, 1]) { rail(sx * 6.95, -5, sx * 6.95, -1.25, 3); rail(sx * 6.95, 1.25, sx * 6.95, 5, 3); }

    // 컨테이너
    const CC = [0x8c2a1c, 0x1f4a7a, 0x2f5a35, 0xb8631a, 0x6d7378, 0x7a1f2f];
    const L = 6.06, CH = 2.59, W = 2.44;
    for (const [x, z, rot, lv, ci] of [
      [-22, -20, 0, 0, 0], [-22, -20, 0, 1, 1], [-22, -17.4, 0, 0, 2], [20, -23, 1, 0, 3], [22.6, -23, 1, 0, 1], [21.3, -23, 0, 1, 4],
      [22, 19, 0, 0, 2], [22, 19, 0, 1, 5], [-20, 21, 1, 0, 4], [-9, -28, 0, 0, 1], [10, 28, 0, 0, 3], [28, -9, 1, 0, 0],
      [-28, 9, 1, 0, 2], [-28, -10, 1, 0, 5], [28, 12, 1, 0, 4],
    ]) {
      const y = lv * CH;
      box('container', x, y, z, rot ? W : L, CH, rot ? L : W, CC[ci], { jit: 0.15 });
      for (let k = -1.5; k <= 1.5; k++) {           // 문 잠금봉
        const ex = rot ? x + k * 0.5 : x + L / 2 + 0.03, ez = rot ? z + L / 2 + 0.03 : z + k * 0.5;
        box('metal', ex, y + 0.12, ez, 0.04, CH - 0.24, 0.04, 0x55585c, { solid: false });
      }
    }
    // 저지 방호벽
    const sh = new THREE.Shape([[-0.3, 0], [0.3, 0], [0.3, 0.08], [0.12, 0.3], [0.1, 0.85], [-0.1, 0.85], [-0.12, 0.3], [-0.3, 0.08]].map(([a, b]) => new THREE.Vector2(a, b)));
    const jg = new THREE.ExtrudeGeometry(sh, { depth: 2, bevelEnabled: false }); jg.translate(0, 0, -1);
    const juv = jg.attributes.uv; for (let i = 0; i < juv.count; i++) juv.setXY(i, juv.getX(i) * 0.4, juv.getY(i) * 0.4);
    for (const [x, z, r] of [[-13, -9, 0], [-13, -6.9, 0], [13, 9, 0], [13, 6.9, 0], [0, -15, 1], [2.1, -15, 1], [0, 15, 1], [-2.1, 15, 1],
      [-25, -30, 1], [25, 30, 1], [-31, 22, 0], [31, -20, 0], [-6, -22, 1], [6, 22, 1]]) {
      const g = jg.clone(); if (r) g.rotateY(Math.PI / 2); g.translate(x, 0, z); this._add('concrete', g, 0xc9c3b6, 0.1);
      this.colliders.push(r ? { x0: x - 1, y0: 0, z0: z - 0.3, x1: x + 1, y1: 0.85, z1: z + 0.3 } : { x0: x - 0.3, y0: 0, z0: z - 1, x1: x + 0.3, y1: 0.85, z1: z + 1 });
    }
    // 상자
    const crate = (x, y, z, n = 1) => { for (let i = 0; i < n; i++) box('crate', x, y + i * 1.2, z, 1.2, 1.2, 1.2, 0xffffff, { uv: 1.2, jit: 0.15 }); };
    for (const [x, z, n] of [[-12, 12, 2], [-10.7, 12, 1], [14, -12, 1], [14, -13.3, 2], [-31, -31, 2], [-29.7, -31, 1], [31, 31, 1], [-31, 31, 1],
      [5, -11, 1], [-5, 11, 1], [30.5, 3.8, 2], [-30.5, -16, 1], [1.5, 2, 1], [16, 3, 1], [-16, -2, 2]]) crate(x, 0, z, n);
    crate(-2.5, 3, 0.5); crate(3, 3, -1.8);
    // 드럼통
    const BC = [0x9a2a1e, 0x1e4e86, 0xc89a1e, 0x3a5a32];
    for (const [x, z, c] of [[30, -30, 0], [30.7, -30.6, 1], [30.2, -29.3, 0], [-30, 30.5, 2], [-29.4, 29.8, 0], [5.6, -12.6, 3], [-5.6, 12.4, 1],
      [-4, -2.5, 0], [-3.4, -1.9, 2], [17, 4.4, 1], [-17, -4, 3]]) {
      this.cyl('paint', x, 0, z, 0.3, 0.9, BC[c], 14);
      for (const y of [0.3, 0.6]) { const t = new THREE.TorusGeometry(0.3, 0.022, 4, 14); t.rotateX(Math.PI / 2); t.translate(x, y, z); this._add('paint', t, BC[c]); }
    }
    // 가로등
    const cones = [];
    this.glows = [];
    for (const [x, z] of [[-33, -33], [33, -33], [-33, 33], [33, 33], [33, 6.5], [-33, -6.5]]) {
      const dx = -Math.sign(x) * (Math.abs(x) > 30 ? 1 : 0) * 0.7, dz = -Math.sign(z) * (Math.abs(z) > 30 ? 1 : 0) * 0.7;
      this.cyl('metal', x, 0, z, 0.09, 7.6, 0x3a3d42, 8);
      const hx = x + dx * 1.6, hz = z + dz * 1.6;
      box('metal', (x + hx) / 2, 7.45, (z + hz) / 2, Math.abs(hx - x) + 0.1, 0.1, Math.abs(hz - z) + 0.1, 0x3a3d42, { solid: false });
      box('metal', hx, 7.35, hz, 0.7, 0.18, 0.7, 0x2c2e33, { solid: false });
      box('lamp', hx, 7.32, hz, 0.56, 0.02, 0.56, 0xffffff, { solid: false });
      const cg = new THREE.CylinderGeometry(0.3, 2.6, 7.2, 18, 1, true); cg.translate(hx, 7.3 - 3.6, hz); cones.push(cg);
      this.glows.push(new THREE.Vector3(hx, 7.2, hz));
    }
    const cm = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: `varying float vY; varying float vF; void main(){ vY = uv.y; vec4 mv = modelViewMatrix * vec4(position, 1.0); vec3 n = normalize(normalMatrix * normal); vF = abs(dot(n, normalize(-mv.xyz))); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying float vY; varying float vF; void main(){ float a = pow(vY, 1.6) * pow(vF, 2.0) * 0.14; gl_FragColor = vec4(vec3(1.0, 0.6, 0.28) * a, 1.0); }`,
    });
    this.scene.add(new THREE.Mesh(mergeGeometries(cones), cm));
    const sm = new THREE.SpriteMaterial({ map: this.glowTex, color: new THREE.Color(3, 1.7, 0.7), blending: THREE.AdditiveBlending, depthWrite: false });
    for (const p of this.glows) { const sp = new THREE.Sprite(sm); sp.position.copy(p); sp.scale.setScalar(2.6); this.scene.add(sp); }
  }

  _background() {
    const g = new THREE.PlaneGeometry(320, 320); g.rotateX(-Math.PI / 2);
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 320 / 6, uv.getY(i) * 320 / 6);
    const ground = new THREE.Mesh(g, this.mats.ground); ground.receiveShadow = true; this.scene.add(ground);
    const n0 = this.colliders.length, box = this.box.bind(this);
    // 저장 탱크 (해 쪽 실루엣)
    for (const [x, z, r, h] of [[-62, -52, 8, 12], [-82, -30, 6, 10], [-44, -76, 7, 13]]) {
      this.cyl('bgpaint', x, 0, z, r, h, 0xb9b4aa, 28);
      const d = new THREE.SphereGeometry(r, 24, 6, 0, Math.PI * 2, 0, Math.PI / 2); d.scale(1, 0.25, 1); d.translate(x, h, z); this._add('bgpaint', d, 0xb9b4aa);
    }
    // 갠트리 크레인
    for (const [x, z, rot] of [[62, -32, 0.3], [70, 14, -0.2], [-30, -78, 1.2]]) {
      const parts = [];
      const B = (w, h, d, px, py, pz) => { const b = new THREE.BoxGeometry(w, h, d); b.translate(px, py, pz); parts.push(b); };
      for (const sx of [-4, 4]) for (const sz of [-5, 5]) B(0.9, 30, 0.9, sx, 15, sz);
      B(10, 2, 12, 0, 30.5, 0); B(1.6, 1.6, 52, 0, 31.2, -14); B(8.6, 0.6, 0.6, 0, 12, -5); B(8.6, 0.6, 0.6, 0, 12, 5); B(2.5, 2.5, 3, 0, 29, -30);
      const m = mergeGeometries(parts); m.rotateY(rot); m.translate(x, 0, z); this._add('bgpaint', m, 0xc0561c);
      const l = boxGeo(0.5, 0.5, 0.5, 1); l.translate(x, 31.8, z); this._add('lamp', l, new THREE.Color(1, 0.08, 0.05));
    }
    // 창고
    box('bgconcrete', 0, 0, 82, 60, 15, 26, 0x9a958d); box('bgmetal', 0, 15, 82, 61, 1.2, 27, 0x50545a);
    box('bgconcrete', -72, 0, 40, 30, 12, 40, 0x8f8a82); box('bgmetal', -72, 12, 40, 31, 1, 41, 0x50545a);
    box('bgconcrete', 76, 0, 70, 34, 18, 30, 0xa09a90);
    this.colliders.length = n0; // 배경은 충돌 없음
  }

  _flush() {
    for (const [k, list] of Object.entries(this.B)) {
      const g = mergeGeometries(list); list.forEach(x => x.dispose());
      const m = new THREE.Mesh(g, this.mats[k]);
      m.castShadow = !k.startsWith('bg') && k !== 'lamp'; m.receiveShadow = k !== 'lamp';
      m.matrixAutoUpdate = false; this.scene.add(m);
    }
    this.B = {};
  }

  /* ───────────── 길찾기 격자 (1m) ───────────── */
  _grid() {
    const n = this.gn = 74, off = this.goff = 37;
    this.block = new Uint8Array(n * n); this.top = new Float32Array(n * n);
    this.dist = new Int16Array(n * n); this.q = new Int32Array(n * n);
    for (const c of this.colliders) {
      const inf = 0.3;
      for (let z = Math.max(0, Math.floor(c.z0 + off - inf)); z <= Math.min(n - 1, Math.floor(c.z1 + off + inf)); z++)
        for (let x = Math.max(0, Math.floor(c.x0 + off - inf)); x <= Math.min(n - 1, Math.floor(c.x1 + off + inf)); x++) {
          const i = z * n + x;
          if (c.y0 < 1.2 && c.y1 > 0.05) this.block[i] = 1;
          if (c.y1 > this.top[i]) this.top[i] = c.y1;
        }
    }
  }
  cell(x, z) {
    const cx = Math.floor(x + this.goff), cz = Math.floor(z + this.goff);
    return cx < 0 || cz < 0 || cx >= this.gn || cz >= this.gn ? -1 : cz * this.gn + cx;
  }
  topAt(x, z) { const i = this.cell(x, z); return i < 0 ? 0 : this.top[i]; }
  flow(px, pz) {
    const n = this.gn, D = this.dist, Q = this.q, B = this.block; D.fill(-1);
    const s = this.cell(px, pz); if (s < 0) return;
    let h = 0, t = 0; D[s] = 0; Q[t++] = s;
    while (h < t) {
      const i = Q[h++], x = i % n, d = D[i] + 1;
      if (x > 0 && D[i - 1] < 0 && !B[i - 1]) { D[i - 1] = d; Q[t++] = i - 1; }
      if (x < n - 1 && D[i + 1] < 0 && !B[i + 1]) { D[i + 1] = d; Q[t++] = i + 1; }
      if (i >= n && D[i - n] < 0 && !B[i - n]) { D[i - n] = d; Q[t++] = i - n; }
      if (i < n * n - n && D[i + n] < 0 && !B[i + n]) { D[i + n] = d; Q[t++] = i + n; }
    }
  }
  flowDir(x, z) {
    const i = this.cell(x, z); if (i < 0) return null;
    const n = this.gn, D = this.dist, B = this.block, cx = i % n, cz = (i / n) | 0;
    if (D[i] === 0) return null;
    let best = D[i] >= 0 && !B[i] ? D[i] : 1e9, bx = 0, bz = 0;
    for (let oz = -1; oz <= 1; oz++) for (let ox = -1; ox <= 1; ox++) {
      if (!ox && !oz) continue;
      const nx = cx + ox, nz = cz + oz; if (nx < 0 || nz < 0 || nx >= n || nz >= n) continue;
      const j = nz * n + nx; if (D[j] < 0 || B[j]) continue;
      if (ox && oz && (B[cz * n + nx] || B[nz * n + cx])) continue;
      const c = D[j] + (ox && oz ? 0.4 : 0);
      if (c < best) { best = c; bx = ox; bz = oz; }
    }
    if (!bx && !bz) return null;
    const dx = cx + bx + 0.5 - this.goff - x, dz = cz + bz + 0.5 - this.goff - z, l = Math.hypot(dx, dz) || 1;
    return [dx / l, dz / l];
  }

  /* ───────────── 충돌 질의 ───────────── */
  raycast(o, d, max, shots = false) {
    let best = max, hit = null, nx = 0, ny = 0, nz = 0;
    if (d.y < -1e-6) { const t = -o.y / d.y; if (t > 0 && t < best) { best = t; ny = 1; hit = true; } }
    const O = [o.x, o.y, o.z], Dv = [d.x, d.y, d.z];
    for (const c of this.colliders) {
      if (shots && c.ns) continue;
      const lo = [c.x0, c.y0, c.z0], hi = [c.x1, c.y1, c.z1];
      let tmin = -Infinity, tmax = Infinity, ax = -1, sg = 0, miss = false;
      for (let a = 0; a < 3; a++) {
        if (Math.abs(Dv[a]) < 1e-9) { if (O[a] < lo[a] || O[a] > hi[a]) { miss = true; break; } continue; }
        const inv = 1 / Dv[a]; let t1 = (lo[a] - O[a]) * inv, t2 = (hi[a] - O[a]) * inv, s = -1;
        if (t1 > t2) { const k = t1; t1 = t2; t2 = k; s = 1; }
        if (t1 > tmin) { tmin = t1; ax = a; sg = s; }
        if (t2 < tmax) tmax = t2;
        if (tmin > tmax) { miss = true; break; }
      }
      if (miss || tmin < 0 || tmin >= best) continue;
      best = tmin; hit = true; nx = ax === 0 ? sg : 0; ny = ax === 1 ? sg : 0; nz = ax === 2 ? sg : 0;
    }
    return hit ? { t: best, n: new THREE.Vector3(nx, ny, nz) } : null;
  }
  pushCircle(p, r, yLo, yHi) {
    for (const c of this.colliders) {
      if (c.y1 <= yLo || c.y0 >= yHi) continue;
      const qx = clamp(p.x, c.x0, c.x1), qz = clamp(p.z, c.z0, c.z1);
      const dx = p.x - qx, dz = p.z - qz, d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      if (d2 > 1e-8) { const d = Math.sqrt(d2), k = (r - d) / d; p.x += dx * k; p.z += dz * k; }
      else {
        const a = p.x - c.x0, b = c.x1 - p.x, e = p.z - c.z0, f = c.z1 - p.z, m = Math.min(a, b, e, f);
        if (m === a) p.x = c.x0 - r; else if (m === b) p.x = c.x1 + r; else if (m === e) p.z = c.z0 - r; else p.z = c.z1 + r;
      }
    }
  }
  pushSphere(p, r) {
    for (const c of this.colliders) {
      const qx = clamp(p.x, c.x0, c.x1), qy = clamp(p.y, c.y0, c.y1), qz = clamp(p.z, c.z0, c.z1);
      const dx = p.x - qx, dy = p.y - qy, dz = p.z - qz, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 >= r * r) continue;
      if (d2 > 1e-8) { const d = Math.sqrt(d2), k = (r - d) / d; p.x += dx * k; p.y += dy * k; p.z += dz * k; }
      else p.y = c.y1 + r;
    }
    if (p.y < r) p.y = r;
  }
  groundAt(x, z, r, maxY) {
    let g = 0;
    for (const c of this.colliders)
      if (c.y1 <= maxY && c.y1 > g && x + r > c.x0 && x - r < c.x1 && z + r > c.z0 && z - r < c.z1) g = c.y1;
    return g;
  }
  ceilAt(x, z, r, minY) {
    let g = Infinity;
    for (const c of this.colliders)
      if (c.y0 >= minY && c.y0 < g && x + r > c.x0 && x - r < c.x1 && z + r > c.z0 && z - r < c.z1) g = c.y0;
    return g;
  }
  followSun(p) {
    if (!this.L) return;
    const v = this._v ||= new THREE.Vector3();
    v.copy(p).applyMatrix4(this.Linv);
    v.x = Math.round(v.x / this.texel) * this.texel; v.y = Math.round(v.y / this.texel) * this.texel;
    v.applyMatrix4(this.L);
    this.sun.target.position.copy(v); this.sun.position.copy(v).addScaledVector(SUN_DIR, 80);
    this.sun.target.updateMatrixWorld();
  }
}
