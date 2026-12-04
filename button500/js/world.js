// 끝없는 지평선 세계 + 플레이어 조작
import * as THREE from 'three';
import { Human } from './human.js';
import { sfx } from './audio.js';

const TILE = 16;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerpAng = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

function groundTexture(renderer) {
  const N = 512, c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d');
  g.fillStyle = '#cfc7b6'; g.fillRect(0, 0, N, N);
  // 부드러운 얼룩 (타일 경계가 이어지도록 9칸 반복)
  for (let i = 0; i < 40; i++) {
    const x = Math.random() * N, y = Math.random() * N, r = 30 + Math.random() * 90, l = Math.random() < 0.5;
    for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) {
      const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
      gr.addColorStop(0, l ? 'rgba(255,250,238,0.22)' : 'rgba(120,108,88,0.14)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
    }
  }
  const img = g.getImageData(0, 0, N, N), d = img.data;
  for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - 0.5) * 22; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
  g.putImageData(img, 0, 0);
  for (let i = 0; i < 260; i++) { // 작은 자갈
    const v = 85 + Math.random() * 50;
    g.fillStyle = `rgba(${v | 0},${v * 0.93 | 0},${v * 0.82 | 0},${0.35 + Math.random() * 0.4})`;
    g.beginPath(); g.ellipse(Math.random() * N, Math.random() * N, 1 + Math.random() * 2.5, 1 + Math.random() * 2, Math.random() * 3, 0, 7); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return t;
}

export class World {
  constructor(renderer, settings) {
    this.S = settings;
    const s = this.scene = new THREE.Scene();
    const HORIZON = new THREE.Color('#dfe7ee');
    s.fog = new THREE.Fog(HORIZON, 60, 1500);
    this.cam = new THREE.PerspectiveCamera(60, 1, 0.1, 4000);

    // 하늘
    this.sunDir = new THREE.Vector3(0.45, 0.55, -0.7).normalize();
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(3000, 32, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { sun: { value: this.sunDir }, top: { value: new THREE.Color('#3b78d8') }, hor: { value: HORIZON } },
      vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
      fragmentShader: `uniform vec3 sun, top, hor; varying vec3 vD;
        void main(){ float h = max(vD.y, 0.);
          vec3 c = mix(hor, top, pow(h, 0.45));
          float sd = max(dot(normalize(vD), sun), 0.);
          c += vec3(1.,.9,.7) * (pow(sd, 900.) * 3. + pow(sd, 12.) * .25);
          gl_FragColor = vec4(c, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.sky.renderOrder = -1; s.add(this.sky);

    // 땅 (플레이어를 따라다니며 텍스처만 밀어서 끝없이 이어짐)
    this.tex = groundTexture(renderer);
    const SIZE = 6000;
    this.tex.repeat.set(SIZE / TILE, SIZE / TILE);
    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(SIZE, SIZE), new THREE.MeshStandardMaterial({ map: this.tex, roughness: 0.95 }));
    this.ground.rotation.x = -Math.PI / 2; this.ground.receiveShadow = true; s.add(this.ground);

    s.add(new THREE.HemisphereLight('#d6e6ff', '#b7a88c', 1.3));
    this.sun = new THREE.DirectionalLight('#fff3df', 2.6);
    this.sun.castShadow = true;
    const sc = this.sun.shadow.camera; sc.left = sc.bottom = -10; sc.right = sc.top = 10; sc.near = 1; sc.far = 120;
    this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.02;
    s.add(this.sun, this.sun.target);

    this.player = new Human();
    s.add(this.player.root);

    this.st = { pos: new THREE.Vector3(), vx: 0, vz: 0, vy: 0, air: false, mode: 'stand', run: false, slideT: 0 };
    this.yaw = 0; this.pitch = 0.18; this.dist = 5.2;
    this.camTgt = new THREE.Vector3(0, 1.45, 0);
    this.lastStep = 0;
    this.onState = null;
  }

  resize(w, h) { this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }

  action(a) {
    const st = this.st;
    switch (a) {
      case 'jump':
        if (st.mode === 'prone' || st.mode === 'lie') { st.mode = 'stand'; sfx.thud(); }
        else if (!st.air && st.mode === 'stand') { st.vy = 7.2; st.air = true; sfx.jump(); }
        break;
      case 'slide':
        if (!st.air && st.mode === 'stand') {
          const sp = Math.max(Math.hypot(st.vx, st.vz) * 1.15, 7.5), y = this.player.root.rotation.y;
          st.vx = Math.sin(y) * sp; st.vz = Math.cos(y) * sp;
          st.mode = 'slide'; st.slideT = 0.85; sfx.slide();
        }
        break;
      case 'prone': if (!st.air) { st.mode = st.mode === 'prone' ? 'stand' : 'prone'; sfx.thud(); } break;
      case 'lie': if (!st.air) { st.mode = st.mode === 'lie' ? 'stand' : 'lie'; sfx.thud(); } break;
      case 'run': st.run = !st.run; break;
    }
    if (this.onState) this.onState(st);
  }

  update(dt, input) {
    const st = this.st, P = this.player, S = this.S;
    const lk = input.takeLook();
    this.yaw -= lk.dx * 0.005 * S.sens;
    this.pitch = clamp(this.pitch + lk.dy * 0.004 * S.sens, -0.3, 1.25);
    this.dist = clamp(this.dist + input.takeZoom(), 2.5, 14);
    for (const a of input.consume()) this.action(a);

    const mv = input.move(), m = Math.min(1, Math.hypot(mv.x, mv.y));
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    const dx = fx * mv.y - fz * mv.x, dz = fz * mv.y + fx * mv.x;
    const running = st.run || input.runHeld;

    if (st.mode === 'slide') {
      const k = Math.exp(-dt * 1.6); st.vx *= k; st.vz *= k;
      st.slideT -= dt;
      if (st.slideT <= 0) { st.mode = 'stand'; if (this.onState) this.onState(st); }
    } else {
      const speed = st.mode === 'lie' ? 0 : st.mode === 'prone' ? 0.9 : running ? 7.5 : 3.2;
      const acc = st.air ? 2.5 : 10, k = 1 - Math.exp(-dt * acc);
      st.vx += (dx * speed * m - st.vx) * k; st.vz += (dz * speed * m - st.vz) * k;
      if (m > 0.1 && st.mode !== 'lie') {
        P.root.rotation.y = lerpAng(P.root.rotation.y, Math.atan2(dx, dz), 1 - Math.exp(-dt * (st.mode === 'prone' ? 4 : 11)));
      }
    }
    st.pos.x += st.vx * dt; st.pos.z += st.vz * dt;
    if (st.air || st.vy > 0) {
      st.vy -= 22 * dt; st.pos.y += st.vy * dt;
      if (st.pos.y <= 0) { st.pos.y = 0; if (st.vy < -3) sfx.land(); st.vy = 0; st.air = false; }
    }
    P.root.position.copy(st.pos);

    // 애니메이션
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
    P.blend = act === 'walk' || act === 'run' ? 14 : act === 'prone' || act === 'lie' ? 6 : 10;
    P.tick(dt);
    if ((act === 'walk' || act === 'run') && Math.floor(P.ph / Math.PI) !== this.lastStep) {
      this.lastStep = Math.floor(P.ph / Math.PI); sfx.step(act === 'run');
    }

    // 카메라
    const low = st.mode === 'prone' || st.mode === 'lie';
    const ty = st.pos.y + (low ? 0.55 : st.mode === 'slide' ? 0.9 : 1.45);
    const ck = 1 - Math.exp(-dt * 10);
    this.camTgt.x += (st.pos.x - this.camTgt.x) * ck;
    this.camTgt.z += (st.pos.z - this.camTgt.z) * ck;
    this.camTgt.y += (ty - this.camTgt.y) * (1 - Math.exp(-dt * 5));
    const cp = Math.cos(this.pitch), d = this.dist;
    this.cam.position.set(this.camTgt.x - fx * d * cp, Math.max(0.25, this.camTgt.y + d * Math.sin(this.pitch)), this.camTgt.z - fz * d * cp);
    this.cam.lookAt(this.camTgt);

    // 끝없는 땅, 하늘, 해 그림자
    this.ground.position.set(st.pos.x, 0, st.pos.z);
    this.tex.offset.set(st.pos.x / TILE, -st.pos.z / TILE);
    this.sky.position.copy(this.cam.position);
    this.sun.position.set(st.pos.x + this.sunDir.x * 50, this.sunDir.y * 50, st.pos.z + this.sunDir.z * 50);
    this.sun.target.position.copy(st.pos); this.sun.target.updateMatrixWorld();
  }

  dispose() { this.scene.traverse(o => { if (o.geometry) o.geometry.dispose(); }); this.tex.dispose(); }
}
