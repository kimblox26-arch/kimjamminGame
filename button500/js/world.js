// 끝없는 소금 사막 지평선 (1인칭)
import * as THREE from 'three';
import { Human } from './human.js';
import { sfx } from './audio.js';
import { SKY_GLSL, SKY_VERT, SKY_FRAG } from './sky.js';

const TILE = 9; // 바닥 텍스처 한 장이 덮는 크기(m)
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerpAng = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// 이어 붙여도 이음새가 없는 값 노이즈 (0~1)
function tileNoise(N, P, seed) {
  const r = rng(seed), L = Float32Array.from({ length: P * P }, r), out = new Float32Array(N * N);
  for (let y = 0; y < N; y++) {
    const fy = y / N * P, j = Math.floor(fy), ty = fy - j, sy = ty * ty * (3 - 2 * ty), j1 = (j + 1) % P;
    for (let x = 0; x < N; x++) {
      const fx = x / N * P, i = Math.floor(fx), tx = fx - i, sx = tx * tx * (3 - 2 * tx), i1 = (i + 1) % P;
      const a = L[j * P + i], b = L[j * P + i1], c = L[j1 * P + i], d = L[j1 * P + i1];
      out[y * N + x] = (a + (b - a) * sx) + ((c + (d - c) * sx) - (a + (b - a) * sx)) * sy;
    }
  }
  return out;
}
function tileFbm(N, P0, oct, seed) {
  const out = new Float32Array(N * N); let amp = 0.5, tot = 0;
  for (let o = 0; o < oct; o++) { const n = tileNoise(N, P0 << o, seed + o * 17); for (let i = 0; i < out.length; i++) out[i] += n[i] * amp; tot += amp; amp *= 0.5; }
  for (let i = 0; i < out.length; i++) out[i] /= tot;
  return out;
}
function dataTex(N, rgba, srgb) {
  const t = new THREE.DataTexture(rgba, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
  return t;
}

// 소금 사막: 다각형 소금 결정 테두리(볼록한 선) + 미세한 거칠기
function saltTextures(N, renderer) {
  const C = 8, r = rng(11), pts = [], shade = [];
  for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) { pts.push([i + 0.12 + 0.76 * r(), j + 0.12 + 0.76 * r()]); shade.push(r()); }
  const fine = tileFbm(N, 16, 4, 3), mid = tileFbm(N, 4, 3, 9);
  const H = new Float32Array(N * N), A = new Float32Array(N * N), Rg = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const px = x / N * C, py = y / N * C, ci = Math.floor(px), cj = Math.floor(py);
    let f1 = 9, f2 = 9, id = 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const cx = ci + di, cy = cj + dj, wx = (cx + C) % C, wy = (cy + C) % C, p = pts[wy * C + wx];
      const d = Math.hypot(px - (p[0] + cx - wx), py - (p[1] + cy - wy));
      if (d < f1) { f2 = f1; f1 = d; id = wy * C + wx; } else if (d < f2) f2 = d;
    }
    const k = y * N + x, e = f2 - f1, n = fine[k], m = mid[k];
    const ridge = Math.exp(-e * e / 0.004), crack = Math.exp(-e * e / 0.00022);
    H[k] = ridge * 0.9 - crack * 0.35 + n * 0.35 + (1 - f1) * 0.08;
    A[k] = 0.9 - m * 0.07 - shade[id] * 0.05 + ridge * 0.07 - crack * 0.16 + (n - 0.5) * 0.08;
    Rg[k] = 0.92 - ridge * 0.25 + (n - 0.5) * 0.15;
  }
  const col = new Uint8Array(N * N * 4), nor = new Uint8Array(N * N * 4), rou = new Uint8Array(N * N * 4);
  const ks = N / 256 * 2.2;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const k = y * N + x, o = k * 4, a = A[k];
    col.set([a * 247, a * 241, a * 230, 255], o);
    const hx = H[y * N + (x + N - 1) % N] - H[y * N + (x + 1) % N], hy = H[((y + N - 1) % N) * N + x] - H[((y + 1) % N) * N + x];
    let nx = hx * ks, ny = hy * ks; const l = Math.hypot(nx, ny, 1); nx /= l; ny /= l;
    nor.set([(nx * 0.5 + 0.5) * 255, (ny * 0.5 + 0.5) * 255, (0.5 / l + 0.5) * 255, 255], o);
    rou.set([0, clamp(Rg[k], 0, 1) * 255, 0, 255], o);
  }
  const an = renderer.capabilities.getMaxAnisotropy();
  const out = { map: dataTex(N, col, true), normalMap: dataTex(N, nor), roughnessMap: dataTex(N, rou) };
  for (const t of Object.values(out)) t.anisotropy = an;
  // 넓은 범위 변화(젖은 웅덩이·얼룩)용 노이즈
  const M = 256, n1 = tileFbm(M, 4, 5, 21), n2 = tileFbm(M, 8, 4, 33), mac = new Uint8Array(M * M * 4);
  for (let i = 0; i < M * M; i++) mac.set([n1[i] * 255, n2[i] * 255, 0, 255], i * 4);
  out.macro = dataTex(M, mac);
  return out;
}

export class World {
  constructor(renderer, settings, Q) {
    this.S = settings; this.Q = Q;
    const s = this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(72, 1, 0.04, 8000);
    this.sunDir = new THREE.Vector3(0.62, 0.36, 0.7).normalize();
    this.U = { uSun: { value: this.sunDir }, uTime: { value: 0 }, uFog: { value: 1 / 1500 } };

    // 하늘
    const skyMat = () => new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: this.U, vertexShader: SKY_VERT, fragmentShader: SKY_FRAG });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(5000, 48, 24), skyMat());
    this.sky.renderOrder = -1; this.sky.frustumCulled = false; s.add(this.sky);

    // 환경광/반사: 하늘 + 아래쪽 소금 바닥에서 튀어오는 빛
    const envScene = new THREE.Scene();
    envScene.add(new THREE.Mesh(new THREE.SphereGeometry(100, 48, 24), skyMat()));
    const bounce = new THREE.Mesh(new THREE.CircleGeometry(400, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.62, 0.6, 0.57) }));
    bounce.rotation.x = -Math.PI / 2; bounce.position.y = -3; envScene.add(bounce);
    const pm = new THREE.PMREMGenerator(renderer);
    this.env = pm.fromScene(envScene, 0, 0.1, 1000); pm.dispose();
    s.environment = this.env.texture;

    // 땅
    const T = this.T = saltTextures(Q.tex, renderer);
    const SIZE = 8000;
    for (const k of ['map', 'normalMap', 'roughnessMap']) T[k].repeat.set(SIZE / TILE, SIZE / TILE);
    const gm = new THREE.MeshStandardMaterial({ map: T.map, normalMap: T.normalMap, roughnessMap: T.roughnessMap, roughness: 1, normalScale: new THREE.Vector2(1.3, 1.3) });
    gm.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, this.U, { uMac: { value: T.macro } });
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWP;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.)).xyz;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vWP; uniform sampler2D uMac; uniform float uFog;\n${SKY_GLSL}`)
        .replace('#include <map_fragment>', `#include <map_fragment>
          vec2 mc = texture2D(uMac, vWP.xz / 260.).rg, mc2 = texture2D(uMac, vWP.xz / 61. + .37).rg;
          float macro = mc.r * .65 + mc2.g * .35;
          float wet = smoothstep(.6, .645, macro), damp = smoothstep(.5, .6, macro);
          diffuseColor.rgb *= mix(.93, 1.05, mc2.r) * (1. - damp * .12);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.42, .46, .52), wet);`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor * (1. - damp * .25), .035, wet);')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          normal = normalize(mix(normal, normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz), wet * .94));`)
        .replace('#include <fog_fragment>', `
          vec3 fv = vWP - cameraPosition; float fd = length(fv) * uFog;
          gl_FragColor.rgb = mix(gl_FragColor.rgb, skyBase(normalize(vec3(fv.x, 0., fv.z))), 1. - exp(-fd * fd));`);
    };
    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(SIZE, SIZE), gm);
    this.ground.rotation.x = -Math.PI / 2; this.ground.receiveShadow = true; s.add(this.ground);

    // 해
    this.sun = new THREE.DirectionalLight('#fff0d8', 3.2);
    this.sun.castShadow = true;
    const sc = this.sun.shadow.camera; sc.left = sc.bottom = -12; sc.right = sc.top = 12; sc.near = 1; sc.far = 150;
    sc.layers.enable(1);
    this.sun.shadow.mapSize.set(Q.shadow, Q.shadow); this.sun.shadow.bias = -0.0003; this.sun.shadow.normalBias = 0.025;
    s.add(this.sun, this.sun.target);

    // 공기 중 먼지 (햇빛에 반짝)
    if (Q.dust) {
      const N = 260, pos = new Float32Array(N * 3);
      for (let i = 0; i < N * 3; i++) pos[i] = (Math.random() - 0.5) * 24;
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const c = document.createElement('canvas'); c.width = c.height = 32;
      const x = c.getContext('2d'), gr = x.createRadialGradient(16, 16, 0, 16, 16, 16);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
      this.dust = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.03, color: new THREE.Color(1.6, 1.45, 1.2), map: new THREE.CanvasTexture(c), transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
      this.dust.frustumCulled = false; s.add(this.dust);
    }

    this.player = new Human();
    this.player.firstPerson();
    s.add(this.player.root);

    this.st = { pos: new THREE.Vector3(), vx: 0, vz: 0, vy: 0, air: false, mode: 'stand', run: false, slideT: 0 };
    this.yaw = 0; this.pitch = 0.02; this.bodyYaw = 0; this.autoPitch = null;
    this.dip = 0; this.dipV = 0; this.roll = 0; this.fov = 72; this.lastStep = 0; this.t = 0;
    this.onState = null; this._v = new THREE.Vector3();
  }

  resize(w, h) { this.aspect = w / h; this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }

  action(a) {
    const st = this.st;
    switch (a) {
      case 'jump':
        if (st.mode === 'prone' || st.mode === 'lie') { st.mode = 'stand'; this.autoPitch = 0; sfx.thud(); }
        else if (!st.air && st.mode === 'stand') { st.vy = 6.8; st.air = true; sfx.jump(); }
        break;
      case 'slide':
        if (!st.air && st.mode === 'stand') {
          const sp = Math.max(Math.hypot(st.vx, st.vz) * 1.15, 7.5);
          st.vx = Math.sin(this.bodyYaw) * sp; st.vz = Math.cos(this.bodyYaw) * sp;
          st.mode = 'slide'; st.slideT = 0.9; sfx.slide();
        }
        break;
      case 'prone': if (!st.air) { st.mode = st.mode === 'prone' ? 'stand' : 'prone'; this.autoPitch = 0; sfx.thud(); } break;
      case 'lie':
        if (!st.air) {
          st.mode = st.mode === 'lie' ? 'stand' : 'lie';
          this.autoPitch = st.mode === 'lie' ? 1.2 : 0; sfx.thud();
        }
        break;
      case 'run': st.run = !st.run; break;
    }
    this.onState?.(st);
  }

  update(dt, input) {
    const st = this.st, P = this.player, S = this.S;
    this.t += dt; this.U.uTime.value = this.t;
    const lk = input.takeLook();
    this.yaw -= lk.dx * 0.0032 * S.sens; this.pitch -= lk.dy * 0.0032 * S.sens;
    for (const a of input.consume()) this.action(a);
    if (this.autoPitch !== null) {
      this.pitch += (this.autoPitch - this.pitch) * (1 - Math.exp(-dt * 3));
      if (Math.abs(this.autoPitch - this.pitch) < 0.02 || lk.dy) this.autoPitch = null;
    }
    const [pmin, pmax] = st.mode === 'lie' ? [0.05, 1.52] : st.mode === 'prone' ? [-0.7, 0.75] : [-1.45, 1.45];
    this.pitch = clamp(this.pitch, pmin, pmax);

    const mv = input.move(), m = Math.min(1, Math.hypot(mv.x, mv.y));
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    const dx = fx * mv.y - fz * mv.x, dz = fz * mv.y + fx * mv.x;
    const running = (st.run || input.runHeld) && mv.y > 0.2;

    if (st.mode === 'slide') {
      const k = Math.exp(-dt * 1.5); st.vx *= k; st.vz *= k;
      st.slideT -= dt;
      if (st.slideT <= 0) { st.mode = 'stand'; this.onState?.(st); }
    } else {
      const speed = st.mode === 'lie' ? 0 : st.mode === 'prone' ? 0.9 : running ? 7.5 : 3.2;
      const k = 1 - Math.exp(-dt * (st.air ? 2.5 : 10));
      st.vx += (dx * speed * m - st.vx) * k; st.vz += (dz * speed * m - st.vz) * k;
    }
    // 몸은 보는 쪽을 따라감 (누워 있을 땐 그대로)
    if (st.mode !== 'lie') {
      const diff = Math.atan2(Math.sin(this.yaw - this.bodyYaw), Math.cos(this.yaw - this.bodyYaw));
      if (m > 0.1 || Math.abs(diff) > 0.8 || st.mode === 'prone') this.bodyYaw = lerpAng(this.bodyYaw, this.yaw, 1 - Math.exp(-dt * (st.mode === 'prone' ? 3 : 9)));
    }
    st.pos.x += st.vx * dt; st.pos.z += st.vz * dt;
    if (st.air || st.vy > 0) {
      st.vy -= 20 * dt; st.pos.y += st.vy * dt;
      if (st.pos.y <= 0) { st.pos.y = 0; if (st.vy < -3) { sfx.land(); this.dipV = st.vy * 0.09; } st.vy = 0; st.air = false; }
    }

    // 몸 애니메이션
    const sp = Math.hypot(st.vx, st.vz);
    let act;
    if (st.air) act = 'jump';
    else if (st.mode === 'slide') act = 'slide';
    else if (st.mode === 'prone') { act = 'prone'; P.amt = Math.min(1, sp / 0.8); P.ph += dt * sp * 6; }
    else if (st.mode === 'lie') act = 'lie';
    else if (sp < 0.25) act = 'idle';
    else if (sp > 5) { act = 'run'; P.ph += dt * sp * 1.95; }
    else { act = 'walk'; P.ph += dt * sp * 2.9; }
    P.setAct(act);
    P.blend = act === 'walk' || act === 'run' ? 14 : act === 'prone' || act === 'lie' ? 5 : 10;
    P.root.position.copy(st.pos); P.root.rotation.y = this.bodyYaw;
    P.tick(dt);
    if ((act === 'walk' || act === 'run' || (act === 'prone' && sp > 0.2)) && Math.floor(P.ph / Math.PI) !== this.lastStep) {
      this.lastStep = Math.floor(P.ph / Math.PI); sfx.step(act === 'run');
    }

    // 1인칭 카메라: 내 눈 위치
    P.root.updateMatrixWorld(true);
    const eye = P.j.head.localToWorld(this._v.set(0, 0.1, 0.15));
    this.dipV += (-this.dip * 90 - this.dipV * 13) * dt; this.dip += this.dipV * dt;
    this.cam.position.set(eye.x, Math.max(0.14, eye.y + this.dip), eye.z);
    this.roll += ((st.mode === 'slide' ? 0.09 : 0) - this.roll) * (1 - Math.exp(-dt * 6));
    this.cam.rotation.set(this.pitch, this.yaw + Math.PI, this.roll, 'YXZ');
    const base = this.aspect < 1 ? 88 : 72;
    const fov = base + (st.mode === 'slide' ? 14 : act === 'run' ? 8 : 0);
    this.fov += (fov - this.fov) * (1 - Math.exp(-dt * 5));
    if (Math.abs(this.cam.fov - this.fov) > 0.01) { this.cam.fov = this.fov; this.cam.updateProjectionMatrix(); }

    // 끝없는 땅·하늘·해 그림자
    const p = st.pos;
    this.ground.position.set(p.x, 0, p.z);
    for (const k of ['map', 'normalMap', 'roughnessMap']) this.T[k].offset.set(p.x / TILE, -p.z / TILE);
    this.sky.position.copy(this.cam.position);
    this.sun.position.set(p.x + this.sunDir.x * 60, this.sunDir.y * 60, p.z + this.sunDir.z * 60);
    this.sun.target.position.copy(p); this.sun.target.updateMatrixWorld();
    if (this.dust) {
      const a = this.dust.geometry.attributes.position, c = this.cam.position;
      for (let i = 0; i < a.count; i++) {
        let x = a.getX(i) + dt * 0.35, y = a.getY(i) + Math.sin(this.t + i) * dt * 0.05, z = a.getZ(i) + dt * 0.12;
        x = c.x + ((x - c.x + 12) % 24 + 24) % 24 - 12; y = c.y + ((y - c.y + 12) % 24 + 24) % 24 - 12; z = c.z + ((z - c.z + 12) % 24 + 24) % 24 - 12;
        a.setXYZ(i, x, y, z);
      }
      a.needsUpdate = true;
    }
  }

  dispose() {
    this.scene.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    for (const t of Object.values(this.T)) t.dispose();
    this.env.dispose();
  }
}
