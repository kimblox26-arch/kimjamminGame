// 5억년의 방: 끝이 보이지 않는 어두운 콘크리트 홀 (1인칭)
// 천장 등 169개는 셰이더에서 직접 계산하고, 내 근처 등 하나만 진짜 조명(그림자)으로 바꿔 끼움
import * as THREE from 'three';
import { Human } from './human.js';
import { sfx } from './audio.js';
import { concrete, rng, canvasTex, dotTex } from './tex.js';

const SP = 16, HN = 6, N = HN * 2 + 1, HALF = SP * HN + 8, CEIL = 10, LY = 8.4, LANG = 0.9, LPEN = 0.5, LAMP_I = 160;
const PR = 0.6, BODY = 0.3;
const PILLARS = [];
for (const x of [-88, -56, -24, 24, 56, 88]) for (const z of [-88, -56, -24, 24, 56, 88]) PILLARS.push([x, z]);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerpAng = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

export class World {
  constructor(renderer, settings, Q, owned = {}) {
    this.S = settings; this.Q = Q; this.owned = {};
    const s = this.scene = new THREE.Scene();
    s.background = new THREE.Color('#010103');
    s.fog = new THREE.FogExp2('#010103', 0.024);
    this.cam = new THREE.PerspectiveCamera(72, 1, 0.04, 300); s.add(this.cam);
    this.t = 0; this.mult = 1;

    // 천장 등 밝기 표 (꺼진 등, 깜빡이는 등)
    const r = rng(500);
    this.lampBase = new Float32Array(N * N); this.lampVal = new Float32Array(N * N); this.flick = [];
    for (let i = 0; i < N * N; i++) {
      const v = r();
      this.lampBase[i] = v < 0.12 ? 0 : 0.8 + r() * 0.3;
      if (v >= 0.12 && v < 0.19) this.flick.push(i);
    }
    const c0 = HN * N + HN; this.lampBase[c0] = 1; this.flick = this.flick.filter(i => i !== c0);
    this.lampVal.set(this.lampBase);
    this.lampTex = new THREE.DataTexture(this.lampVal, N, N, THREE.RedFormat, THREE.FloatType); this.lampTex.needsUpdate = true;
    this.U = {
      uLampTex: { value: this.lampTex }, uSkip: { value: new THREE.Vector2(99, 99) }, uLampI: { value: LAMP_I },
      uLampC: { value: new THREE.Color('#e4ebff') }, uCos: { value: new THREE.Vector2(Math.cos(LANG), Math.cos(LANG * (1 - LPEN))) },
    };
    s.add(new THREE.HemisphereLight('#5a6488', '#0a0a0c', 0.045));

    // 바닥 (매끈한 콘크리트, 6m마다 이음매)
    const fl = concrete(Q.tex, 0.36, 21);
    const d = fl.map.image.data, n = Q.tex;
    for (let i = 0; i < n * n; i++) { const x = i % n, y = i / n | 0; if (x < 2 || y < 2) for (let k = 0; k < 3; k++) d[i * 4 + k] *= 0.45; }
    for (const t of Object.values(fl)) t.repeat.set(HALF * 2 / 6, HALF * 2 / 6);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), this.patch(new THREE.MeshStandardMaterial({ ...fl, roughness: 0.42, normalScale: new THREE.Vector2(0.5, 0.5) })));
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; s.add(floor);
    // 벽·천장
    const wl = concrete(Q.tex, 0.42, 33, 60);
    for (const t of Object.values(wl)) t.repeat.set(HALF * 2 / 8, CEIL / 8);
    const wm = this.patch(new THREE.MeshStandardMaterial({ ...wl, roughness: 0.9 }));
    for (const [x, z, ry] of [[0, -HALF, 0], [0, HALF, Math.PI], [-HALF, 0, Math.PI / 2], [HALF, 0, -Math.PI / 2]]) {
      const w = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, CEIL), wm); w.position.set(x, CEIL / 2, z); w.rotation.y = ry; w.receiveShadow = true; s.add(w);
    }
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), new THREE.MeshStandardMaterial({ color: '#0c0c0e', roughness: 1 }));
    ceil.rotation.x = Math.PI / 2; ceil.position.y = CEIL; s.add(ceil);

    // 기둥 + 노란 경고 띠
    const pc = concrete(Q.tex / 2, 0.45, 41, 20);
    for (const t of Object.values(pc)) t.repeat.set(1, 6);
    const pil = new THREE.InstancedMesh(new THREE.BoxGeometry(PR * 2, CEIL, PR * 2), this.patch(new THREE.MeshStandardMaterial({ ...pc, roughness: 0.85 })), PILLARS.length);
    const stripe = canvasTex(256, 64, (g, w, h) => {
      g.fillStyle = '#d9a514'; g.fillRect(0, 0, w, h); g.fillStyle = '#151515';
      for (let x = -h; x < w; x += 64) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + 32, h); g.lineTo(x + 32 + h, 0); g.lineTo(x + h, 0); g.fill(); }
    });
    const band = new THREE.InstancedMesh(new THREE.BoxGeometry(PR * 2 + 0.02, 0.9, PR * 2 + 0.02), this.patch(new THREE.MeshStandardMaterial({ map: stripe, roughness: 0.7 })), PILLARS.length);
    const m4 = new THREE.Matrix4();
    PILLARS.forEach(([x, z], i) => { pil.setMatrixAt(i, m4.makeTranslation(x, CEIL / 2, z)); band.setMatrixAt(i, m4.makeTranslation(x, 0.45, z)); });
    pil.castShadow = pil.receiveShadow = band.receiveShadow = true; s.add(pil, band);

    // 천장 등 기구 + 희미한 빛줄기
    const house = new THREE.InstancedMesh(new THREE.BoxGeometry(1.8, 0.14, 0.5), new THREE.MeshStandardMaterial({ color: '#2b2d30', roughness: 0.5, metalness: 0.6 }), N * N);
    this.panel = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.6, 0.36).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff' }), N * N);
    const cord = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.01, 0.01, CEIL - LY), new THREE.MeshBasicMaterial({ color: '#050505' }), N * N * 2);
    const bl = LY, bg = new THREE.CylinderGeometry(0.5, Math.tan(LANG) * bl * 0.8, bl, 32, 1, true); bg.translate(0, -bl / 2, 0);
    this.beamI = new THREE.InstancedBufferAttribute(new Float32Array(N * N), 1); bg.setAttribute('aI', this.beamI);
    this.beams = new THREE.InstancedMesh(bg, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uC: { value: new THREE.Color('#9fb4ff') } },
      vertexShader: `attribute float aI; varying float vY, vI; varying vec3 vN, vV;
        void main(){ vY = uv.y; vec4 mv = viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.);
          vN = normalize((viewMatrix * vec4(normal, 0.)).xyz); vV = normalize(-mv.xyz); vI = aI * exp(-length(mv.xyz) * .03); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform vec3 uC; varying float vY, vI; varying vec3 vN, vV;
        void main(){ float f = pow(abs(dot(normalize(vN), normalize(vV))), 2.); gl_FragColor = vec4(uC * f * pow(vY, 2.) * vI * .022, 1.); }`,
    }), N * N);
    this.panel.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(N * N * 3), 3);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i, x = (i - HN) * SP, z = (j - HN) * SP;
      house.setMatrixAt(k, m4.makeTranslation(x, LY + 0.07, z));
      this.panel.setMatrixAt(k, m4.makeTranslation(x, LY - 0.002, z));
      this.beams.setMatrixAt(k, m4.makeTranslation(x, LY, z));
      for (const s2 of [0, 1]) cord.setMatrixAt(k * 2 + s2, m4.makeTranslation(x + (s2 ? 0.75 : -0.75), (CEIL + LY) / 2, z));
    }
    for (const o of [house, this.panel, cord, this.beams]) { o.frustumCulled = false; s.add(o); }

    // 내 근처 등 = 진짜 조명 (그림자)
    const L = this.near = new THREE.SpotLight('#e4ebff', LAMP_I, 0, LANG, LPEN, 2);
    L.castShadow = true; L.shadow.mapSize.set(Q.shadow, Q.shadow); L.shadow.bias = -0.0004; L.shadow.normalBias = 0.03;
    L.shadow.camera.near = 1; L.shadow.camera.far = 30; L.shadow.camera.layers.enable(1);
    s.add(L, L.target);
    this.nearIdx = -1;

    // 손전등
    const F = this.flash = new THREE.SpotLight('#fff3dc', 0, 45, 0.36, 0.55, 2);
    F.position.set(0.18, -0.2, 0); F.target.position.set(0, -0.3, -6); this.cam.add(F, F.target);
    this.flashOn = false;

    // 공기 중 먼지
    if (Q.dust) {
      const M = 240, pos = new Float32Array(M * 3);
      for (let i = 0; i < M * 3; i++) pos[i] = (Math.random() - 0.5) * 16;
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      this.dust = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.025, color: new THREE.Color(0.7, 0.75, 0.9), map: dotTex(), transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }));
      this.dust.frustumCulled = false; s.add(this.dust);
    }

    this.player = new Human({ shirt: '#3a4656', pants: '#23252b', shoes: '#cfcfcf' });
    this.player.firstPerson();
    this.player.root.traverse(o => { if (o.isMesh) o.castShadow = true; });
    s.add(this.player.root);

    this.st = { pos: new THREE.Vector3(0, 0, -3), vx: 0, vz: 0, vy: 0, air: false, mode: 'stand', run: false, slideT: 0 };
    this.yaw = 0; this.pitch = 0.02; this.bodyYaw = 0; this.autoPitch = null;
    this.dip = 0; this.dipV = 0; this.roll = 0; this.fov = 72; this.lastStep = 0;
    this.onState = null; this._v = new THREE.Vector3();
    this.items = {}; this.solids = [];
    this.setOwned(owned, true);
  }

  // 표준 재질에 천장 등 격자 조명을 더함
  patch(m) {
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, this.U);
      sh.vertexShader = 'varying vec3 vWP;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
        vec4 wp4 = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
          wp4 = instanceMatrix * wp4;
        #endif
        vWP = (modelMatrix * wp4).xyz;`);
      sh.fragmentShader = 'varying vec3 vWP; uniform sampler2D uLampTex; uniform vec2 uSkip, uCos; uniform float uLampI; uniform vec3 uLampC;\n' +
        sh.fragmentShader.replace('#include <lights_fragment_begin>', `#include <lights_fragment_begin>
        {
          vec2 g = floor(vWP.xz / ${SP}. + .5);
          vec3 upV = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz);
          for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
            vec2 c = g + vec2(float(i), float(j));
            if (abs(c.x) > ${HN}.5 || abs(c.y) > ${HN}.5 || all(equal(c, uSkip))) continue;
            float li = texelFetch(uLampTex, ivec2(c + ${HN}.), 0).r;
            if (li < .001) continue;
            vec3 lv = (viewMatrix * vec4(c.x * ${SP}., ${LY}, c.y * ${SP}., 1.)).xyz - geometryPosition;
            float d = length(lv);
            IncidentLight dl; dl.direction = lv / d; dl.visible = true;
            dl.color = uLampC * (uLampI * li) * smoothstep(uCos.x, uCos.y, dot(dl.direction, upV)) / max(d * d, .01);
            RE_Direct(dl, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
          }
        }`);
    };
    m.customProgramCacheKey = () => 'hall-grid';
    return m;
  }

  // 상점에서 산 것 반영 (업그레이드 수치 + 물건 놓기)
  setOwned(owned, initial = false) {
    const fresh = Object.keys(owned).filter(k => owned[k] && !this.owned[k]);
    this.owned = { ...owned };
    this.mult = owned.bright ? 1.9 : 1;
    const spot = { radio: [2.2, -1.2], lantern: [-2.2, -1.6], ball: [0.6, -0.8] };
    for (const id of fresh) {
      if (!spot[id]) continue;
      let x, z;
      if (initial) [x, z] = spot[id];
      else { x = this.st.pos.x + Math.sin(this.bodyYaw) * 1.6; z = this.st.pos.z + Math.cos(this.bodyYaw) * 1.6; }
      this.addItem(id, x, z);
    }
    if (fresh.includes('flash') && !initial) this.action('flash');
  }

  addItem(id, x, z) {
    const g = new THREE.Group(), s = this.scene;
    const M = (c, r = 0.5, m = 0) => this.patch(new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m }));
    const add = (geo, mat, px, py, pz) => { const o = new THREE.Mesh(geo, mat); o.position.set(px, py, pz); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
    g.position.set(clamp(x, -HALF + 1, HALF - 1), 0, clamp(z, -HALF + 1, HALF - 1));
    if (id === 'radio') {
      add(new THREE.BoxGeometry(0.38, 0.22, 0.13), M('#6b2f22', 0.55), 0, 0.11, 0);
      add(new THREE.CylinderGeometry(0.07, 0.07, 0.01, 32).rotateX(Math.PI / 2), M('#1b1b1b', 0.9), -0.08, 0.11, 0.066);
      add(new THREE.PlaneGeometry(0.12, 0.05), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.3, 0.4) }), 0.1, 0.14, 0.066);
      add(new THREE.CylinderGeometry(0.004, 0.004, 0.45), M('#cccccc', 0.2, 1), 0.15, 0.4, -0.03).rotation.z = -0.35;
      g.rotation.y = Math.atan2(this.st.pos.x - g.position.x, this.st.pos.z - g.position.z);
      sfx.radioOn();
    } else if (id === 'lantern') {
      add(new THREE.CylinderGeometry(0.1, 0.11, 0.05, 24), M('#2a2a2a', 0.4, 0.7), 0, 0.025, 0);
      add(new THREE.CylinderGeometry(0.075, 0.075, 0.2, 24), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 2.0, 0.9) }), 0, 0.15, 0);
      add(new THREE.ConeGeometry(0.11, 0.08, 24), M('#2a2a2a', 0.4, 0.7), 0, 0.29, 0);
      add(new THREE.TorusGeometry(0.05, 0.006, 8, 24, Math.PI), M('#2a2a2a', 0.4, 0.7), 0, 0.33, 0);
      const pl = new THREE.PointLight('#ffb466', 4, 16, 2); pl.position.y = 0.4; g.add(pl);
    } else if (id === 'ball') {
      const tex = canvasTex(256, 128, (c, w, h) => {
        c.fillStyle = '#e8e8e8'; c.fillRect(0, 0, w, h); c.fillStyle = '#c8202b';
        for (let i = 0; i < 4; i++) c.fillRect(i * 64, 0, 32, h);
      });
      const b = add(new THREE.SphereGeometry(0.11, 32, 20), this.patch(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.4 })), 0, 0.11, 0);
      this.ball = { g, b, v: new THREE.Vector3(), y: 0.11 };
    }
    s.add(g);
    this.items[id] = g;
    if (id !== 'ball') this.solids.push([g.position.x, g.position.z, 0.28]);
  }

  resize(w, h) { this.aspect = w / h; this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }

  action(a) {
    const st = this.st;
    switch (a) {
      case 'jump':
        if (st.mode === 'prone' || st.mode === 'lie') { st.mode = 'stand'; this.autoPitch = 0; sfx.thud(); }
        else if (!st.air && st.mode === 'stand') { st.vy = this.owned.jump ? 9.2 : 6.8; st.air = true; sfx.jump(); }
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
        if (!st.air) { st.mode = st.mode === 'lie' ? 'stand' : 'lie'; this.autoPitch = st.mode === 'lie' ? 1.2 : 0; sfx.thud(); }
        break;
      case 'run': st.run = !st.run; break;
      case 'flash': if (this.owned.flash) { this.flashOn = !this.flashOn; sfx.toggle(); } break;
    }
    st.flash = this.flashOn;
    this.onState?.(st);
  }

  // 기둥·벽·물건에 막힘
  collide(p, r) {
    p.x = clamp(p.x, -HALF + r, HALF - r); p.z = clamp(p.z, -HALF + r, HALF - r);
    for (const [x, z] of PILLARS) {
      const dx = p.x - x, dz = p.z - z, m = PR + r;
      if (Math.abs(dx) < m && Math.abs(dz) < m) {
        if (m - Math.abs(dx) < m - Math.abs(dz)) p.x = x + Math.sign(dx) * m; else p.z = z + Math.sign(dz) * m;
        return true;
      }
    }
    for (const [x, z, rr] of this.solids) {
      const dx = p.x - x, dz = p.z - z, dd = Math.hypot(dx, dz), m = rr + r;
      if (dd < m && dd > 1e-4) { p.x = x + dx / dd * m; p.z = z + dz / dd * m; return true; }
    }
    return false;
  }

  update(dt, input) {
    const st = this.st, P = this.player, S = this.S;
    this.t += dt;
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
    const boost = this.owned.shoes ? 1.35 : 1;

    if (st.mode === 'slide') {
      const k = Math.exp(-dt * 1.5); st.vx *= k; st.vz *= k;
      st.slideT -= dt;
      if (st.slideT <= 0) { st.mode = 'stand'; this.onState?.(st); }
    } else {
      const speed = (st.mode === 'lie' ? 0 : st.mode === 'prone' ? 0.9 : running ? 7.5 : 3.2) * boost;
      const k = 1 - Math.exp(-dt * (st.air ? 2.5 : 10));
      st.vx += (dx * speed * m - st.vx) * k; st.vz += (dz * speed * m - st.vz) * k;
    }
    if (st.mode !== 'lie') {
      const diff = Math.atan2(Math.sin(this.yaw - this.bodyYaw), Math.cos(this.yaw - this.bodyYaw));
      if (m > 0.1 || Math.abs(diff) > 0.8 || st.mode === 'prone') this.bodyYaw = lerpAng(this.bodyYaw, this.yaw, 1 - Math.exp(-dt * (st.mode === 'prone' ? 3 : 9)));
    }
    st.pos.x += st.vx * dt; st.pos.z += st.vz * dt;
    if (this.collide(st.pos, BODY) && st.mode === 'slide') { st.vx *= 0.3; st.vz *= 0.3; }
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
    else if (sp > 5) { act = 'run'; P.ph += dt * sp * 1.95 / boost; }
    else { act = 'walk'; P.ph += dt * sp * 2.9 / boost; }
    P.setAct(act);
    P.blend = act === 'walk' || act === 'run' ? 14 : act === 'prone' || act === 'lie' ? 5 : 10;
    P.root.position.copy(st.pos); P.root.rotation.y = this.bodyYaw;
    P.tick(dt);
    if ((act === 'walk' || act === 'run' || (act === 'prone' && sp > 0.2)) && Math.floor(P.ph / Math.PI) !== this.lastStep) {
      this.lastStep = Math.floor(P.ph / Math.PI); sfx.step(act === 'run');
    }

    // 1인칭 카메라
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

    this.updateLamps();
    this.updateItems(dt, sp);
    if (this.dust) {
      const a = this.dust.geometry.attributes.position, c = this.cam.position;
      for (let i = 0; i < a.count; i++) {
        let x = a.getX(i) + dt * 0.12, y = a.getY(i) + Math.sin(this.t + i) * dt * 0.04, z = a.getZ(i) + dt * 0.05;
        x = c.x + ((x - c.x + 8) % 16 + 16) % 16 - 8; y = c.y + ((y - c.y + 8) % 16 + 16) % 16 - 8; z = c.z + ((z - c.z + 8) % 16 + 16) % 16 - 8;
        a.setXYZ(i, x, y, z);
      }
      a.needsUpdate = true;
    }
  }

  updateLamps() {
    const t = this.t, v = this.lampVal, b = this.lampBase, mult = this.mult;
    for (const i of this.flick) {
      const f = Math.sin(t * 13.7 + i * 7.1) + Math.sin(t * 31.3 + i * 3.3) * 0.6 + Math.sin(t * 1.3 + i) * 0.9;
      v[i] = f > 1.25 ? b[i] * 0.06 : b[i];
    }
    this.lampTex.needsUpdate = true;
    this.U.uLampI.value = LAMP_I * mult;
    const col = this.panel.instanceColor.array, bi = this.beamI.array;
    for (let i = 0; i < N * N; i++) {
      const k = v[i] * mult;
      col[i * 3] = 4.2 * k + 0.02; col[i * 3 + 1] = 4.5 * k + 0.02; col[i * 3 + 2] = 5 * k + 0.025;
      bi[i] = k;
    }
    this.panel.instanceColor.needsUpdate = true; this.beamI.needsUpdate = true;
    // 가장 가까운 등을 진짜 조명으로
    const p = this.st.pos, gx = clamp(Math.round(p.x / SP), -HN, HN), gz = clamp(Math.round(p.z / SP), -HN, HN);
    const idx = (gz + HN) * N + gx + HN, L = this.near;
    if (idx !== this.nearIdx) {
      this.nearIdx = idx; this.U.uSkip.value.set(gx, gz);
      L.position.set(gx * SP, LY, gz * SP); L.target.position.set(gx * SP, 0, gz * SP); L.target.updateMatrixWorld();
    }
    const was = L.intensity;
    L.intensity = LAMP_I * mult * v[idx];
    if (this.flick.includes(idx) && (was > 1) !== (L.intensity > 1)) sfx.buzz();
    this.flash.intensity += ((this.flashOn ? 38 : 0) - this.flash.intensity) * 0.5;
  }

  updateItems(dt, sp) {
    const B = this.ball, p = this.st.pos;
    if (B) {
      const q = B.g.position, v = B.v;
      const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz);
      if (d < 0.45 && B.y < 0.6 + p.y && d > 1e-3) { // 차기
        const pw = Math.max(sp, 1.5) * (this.st.mode === 'slide' ? 1.8 : 1.35);
        v.set(dx / d * pw + this.st.vx * 0.3, 2 + sp * 0.35, dz / d * pw + this.st.vz * 0.3);
        q.x = p.x + dx / d * 0.46; q.z = p.z + dz / d * 0.46; sfx.kick();
      }
      v.y -= 15 * dt; B.y += v.y * dt;
      if (B.y < 0.11) { B.y = 0.11; if (v.y < -1.2) sfx.bounce(-v.y); v.y = -v.y * 0.55; if (Math.abs(v.y) < 0.6) v.y = 0; }
      const fr = B.y <= 0.111 ? Math.exp(-dt * 0.9) : 1; v.x *= fr; v.z *= fr;
      const ox = q.x, oz = q.z;
      q.x += v.x * dt; q.z += v.z * dt;
      const pos = { x: q.x, z: q.z };
      if (this.collide(pos, 0.11)) { // 튕겨 나옴
        if (Math.abs(pos.x - q.x) > 1e-4) v.x = -v.x * 0.6;
        if (Math.abs(pos.z - q.z) > 1e-4) v.z = -v.z * 0.6;
        q.x = pos.x; q.z = pos.z; sfx.bounce(Math.hypot(v.x, v.z));
      }
      B.b.position.y = B.y;
      const mx = q.x - ox, mz = q.z - oz, ml = Math.hypot(mx, mz);
      if (ml > 1e-5) B.b.rotateOnWorldAxis(this._v.set(mz / ml, 0, -mx / ml), ml / 0.11);
    }
    if (this.items.radio) {
      const r = this.items.radio.position, d = Math.hypot(r.x - p.x, r.z - p.z);
      sfx.radioLevel(0.5 * clamp(1 - d / 30, 0, 1) ** 2);
    }
  }

  dispose() {
    sfx.radioOff();
    this.scene.traverse(o => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) for (const k of ['map', 'normalMap']) o.material[k]?.dispose();
    });
    this.lampTex.dispose();
  }
}
