// 비밀방: 메인 화면 배경(열린 서류가방 속 버튼) + 1인칭 컷신
// 어두운 콘크리트 방, 책상 위 매달린 전등 하나. 의문의 남자가 서류가방을 책상에 올려 열고, 돌려서 내 앞으로 밀어 준다.
import * as THREE from 'three';
import { Human } from './human.js';
import { sfx } from './audio.js';
import { concrete, wood, eggFoam, ribs, canvasTex, dotTex, beamMat, FONT } from './tex.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const ease = t => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
const DESK = 0.76, CW = 0.44, CD = 0.32, CH = 0.075, LH = 0.035, LID_OPEN = -1.6;
const SPOT = 7, GRIP = V(0, -0.075, 0.02);

export class Room {
  constructor(ui, renderer, Q) {
    this.ui = ui; this.Q = Q;
    const s = this.scene = new THREE.Scene();
    s.background = new THREE.Color('#010102');
    s.fog = new THREE.FogExp2('#010102', 0.09);
    this.cam = new THREE.PerspectiveCamera(50, 1, 0.02, 40);
    this.time = 0; this.timers = []; this.tweens = []; this.dead = false; this.shake = 0; this.heart = -1;
    this.mode = 'menu'; this.tension = 0; this.lampK = 1;
    this.lookT = V(0, 1.3, -1); this.lookCur = V(0, 1.3, -1); this.lookSpeed = 3; this.lookHand = false;
    this.hold = { r: null, l: null };
    this.root = new THREE.Group(); s.add(this.root);
    this.buildRoom(); this.buildCase();
    this.setCaseFinal();
    // 가방 금속에 비칠 환경맵: 가방 위치에서 본 방
    this.root.position.set(0, -1.0, -0.2); this.root.updateMatrixWorld(true);
    const pm = new THREE.PMREMGenerator(renderer);
    this.env = pm.fromScene(s, 0.01, 0.05, 30); pm.dispose();
    this.root.position.set(0, 0, 0);
    s.environment = this.env.texture;
    this.addPeople();
  }

  buildRoom() {
    const R = this.root, tx = this.Q.tex;
    R.add(new THREE.HemisphereLight('#7f8cff', '#120a06', 0.05));
    const tq = Math.min(tx, 512), fl = concrete(tq, 0.2, 3), wl = concrete(tq, 0.3, 9, 50);
    const rep = (T, x, y) => { const o = {}; for (const k in T) { o[k] = T[k].clone(); o[k].repeat.set(x, y); o[k].needsUpdate = true; } return o; };
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), new THREE.MeshStandardMaterial({ ...rep(fl, 3, 3), roughness: 0.78, normalScale: new THREE.Vector2(0.7, 0.7) }));
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; R.add(floor);
    const wm = new THREE.MeshStandardMaterial({ ...rep(wl, 2.4, 1), roughness: 0.92 });
    for (const [x, z, ry, w] of [[0, -2.6, 0, 7], [0, 3.4, Math.PI, 7], [-3.5, 0.4, Math.PI / 2, 6], [3.5, 0.4, -Math.PI / 2, 6]]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 3.1), wm); m.position.set(x, 1.55, z); m.rotation.y = ry; m.receiveShadow = true; R.add(m);
    }
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(7, 6), new THREE.MeshStandardMaterial({ color: '#141414', roughness: 1 }));
    ceil.rotation.x = Math.PI / 2; ceil.position.set(0, 3.1, 0.4); R.add(ceil);
    // 천장 배관
    const pipeM = new THREE.MeshStandardMaterial({ color: '#2a2b2d', roughness: 0.5, metalness: 0.8 });
    for (const [x, r] of [[-1.6, 0.06], [-1.35, 0.035], [2.2, 0.08]]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 6, 16), pipeM); p.rotation.x = Math.PI / 2; p.position.set(x, 2.92, 0.4); R.add(p);
    }

    // 뒤쪽 철문: 살짝 열린 틈으로 차가운 빛
    const door = new THREE.Group(); door.position.set(1.7, 0, -2.58); R.add(door);
    const dm = new THREE.MeshStandardMaterial({ color: '#30353a', roughness: 0.55, metalness: 0.7 });
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.05, 2.15, 0.06), new THREE.MeshStandardMaterial({ color: '#16181a', roughness: 0.6, metalness: 0.6 }));
    frame.position.y = 1.075; door.add(frame);
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.04, 0.05), dm); leaf.position.set(-0.03, 1.02, 0.05); leaf.rotation.y = 0.05; door.add(leaf);
    const crack = new THREE.Mesh(new THREE.PlaneGeometry(0.018, 2.02), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.25, 0.38, 0.75) }));
    crack.position.set(0.44, 1.02, 0.07); door.add(crack);
    const rim = new THREE.PointLight('#8fb0ff', 1.6, 5, 2); rim.position.set(1.4, 1.6, -2.2); R.add(rim);
    // 구석의 철제 캐비닛, 의자
    const cab = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.8, 0.5), new THREE.MeshStandardMaterial({ color: '#3b3f36', roughness: 0.6, metalness: 0.5 }));
    cab.position.set(-2.6, 0.9, -2.3); cab.castShadow = cab.receiveShadow = true; R.add(cab);
    for (let i = 0; i < 3; i++) { const d = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.025, 0.02), pipeM); d.position.set(-2.6, 1.45 - i * 0.55, -2.04); R.add(d); }

    // 책상
    const desk = new THREE.Group(); R.add(desk);
    const wd = wood(512); wd.repeat.set(1, 1.6);
    const top = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.045, 0.8), new THREE.MeshPhysicalMaterial({ map: wd, roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.35 }));
    top.position.y = DESK - 0.0225; top.castShadow = top.receiveShadow = true; desk.add(top);
    const legM = new THREE.MeshStandardMaterial({ color: '#1b1c1e', roughness: 0.4, metalness: 0.8 });
    for (const x of [-0.7, 0.7]) for (const z of [-0.35, 0.35]) {
      const l = new THREE.Mesh(new THREE.BoxGeometry(0.045, DESK - 0.045, 0.045), legM); l.position.set(x, (DESK - 0.045) / 2, z); l.castShadow = true; desk.add(l);
    }
    const panel = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.42, 0.02), new THREE.MeshStandardMaterial({ map: wd, roughness: 0.6 }));
    panel.position.set(0, DESK - 0.27, 0.33); panel.castShadow = panel.receiveShadow = true; desk.add(panel);

    // 매달린 전등 (살짝 흔들림)
    const lamp = this.lamp = new THREE.Group(); lamp.position.set(0, 3.1, 0.05); R.add(lamp);
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 1.0, 6), legM); cord.position.y = -0.5; lamp.add(cord);
    const shadeG = new THREE.LatheGeometry([[0.03, 0], [0.06, -0.03], [0.12, -0.1], [0.26, -0.2], [0.28, -0.215]].map(([x, y]) => new THREE.Vector2(x, y)), 48);
    const shade = new THREE.Mesh(shadeG, new THREE.MeshStandardMaterial({ color: '#2a3a30', roughness: 0.4, metalness: 0.7, side: THREE.FrontSide }));
    const inner = new THREE.Mesh(shadeG, new THREE.MeshStandardMaterial({ color: '#e8e2d0', roughness: 0.6, side: THREE.BackSide, emissive: '#ffcf8a', emissiveIntensity: 0 }));
    for (const o of [shade, inner]) { o.position.y = -1.0; o.castShadow = o === shade; lamp.add(o); }
    this.shadeIn = inner.material;
    this.bulbMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 4.4, 2.4) });
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.045, 20, 14), this.bulbMat); bulb.position.y = -1.12; bulb.scale.y = 1.25; lamp.add(bulb);
    const sp = this.spot = new THREE.SpotLight('#ffd7a3', SPOT, 0, 0.82, 0.55, 2);
    sp.position.set(0, -1.1, 0); sp.target.position.set(0, -3.1, 0); lamp.add(sp, sp.target);
    sp.castShadow = true; sp.shadow.mapSize.set(this.Q.shadow, this.Q.shadow); sp.shadow.bias = -0.0002; sp.shadow.normalBias = 0.015;
    sp.shadow.camera.near = 0.1; sp.shadow.camera.far = 5; sp.shadow.camera.layers.enable(1);
    this.fill = new THREE.PointLight('#ffcf96', 0.35, 6, 2); this.fill.position.y = -1.05; lamp.add(this.fill);
    const len = 2.0, beam = new THREE.CylinderGeometry(0.2, Math.tan(0.82) * len, len, 48, 1, true); beam.translate(0, -len / 2, 0);
    this.beam = new THREE.Mesh(beam, beamMat('#ffcf96', 0.05)); this.beam.position.y = -1.12; lamp.add(this.beam);

    // 불빛 속 먼지
    const N = this.Q.dust ? 400 : 120, pos = new Float32Array(N * 3);
    this.dust = [];
    for (let i = 0; i < N; i++) {
      const a = Math.random() * 6.28, y = Math.random() * 2, r = Math.sqrt(Math.random()) * (0.2 + y * 0.9);
      this.dust.push([Math.sin(a) * r, y + 0.1, Math.cos(a) * r + 0.05, Math.random() * 6.28]);
    }
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.dustMat = new THREE.PointsMaterial({ size: 0.012, map: dotTex(), color: new THREE.Color(1.6, 1.35, 1.0), transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending });
    this.dustPts = new THREE.Points(dg, this.dustMat); this.dustPts.frustumCulled = false; R.add(this.dustPts);
  }

  // 알루미늄 서류가방: root(위치·방향) → tilt(경첩 모서리 기준 세우기) → body
  buildCase() {
    const root = this.caseRoot = new THREE.Group(), tilt = this.caseTilt = new THREE.Group(), body = new THREE.Group();
    this.root.add(root); root.add(tilt); tilt.add(body); body.position.z = CD / 2;
    const rb = ribs(256); rb.repeat.set(1, 1);
    const al = new THREE.MeshStandardMaterial({ color: '#a4a8ae', metalness: 1, roughness: 0.5, normalMap: rb, normalScale: new THREE.Vector2(0.35, 0.35) });
    const trim = new THREE.MeshStandardMaterial({ color: '#141414', roughness: 0.55 });
    const chrome = new THREE.MeshStandardMaterial({ color: '#e6e8ec', metalness: 1, roughness: 0.12 });
    const box = (p, w, h, d, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; p.add(o); return o; };
    const shell = (p, h, y0) => {
      box(p, CW, 0.005, CD, al, 0, y0, 0);
      for (const s of [-1, 1]) { box(p, CW, h, 0.006, al, 0, y0 + h / 2 * Math.sign(h), s * (CD / 2 - 0.003)); box(p, 0.006, h, CD, al, s * (CW / 2 - 0.003), y0 + h / 2 * Math.sign(h), 0); }
      for (const s of [-1, 1]) { box(p, CW + 0.004, 0.008, 0.01, trim, 0, y0 + h, s * CD / 2); box(p, 0.01, 0.008, CD + 0.004, trim, s * CW / 2, y0 + h, 0); }
    };
    shell(body, CH, 0.0025);
    // 안쪽: 검은 스펀지 + 버튼
    const foamN = eggFoam(256); foamN.repeat.set(2, 1.5);
    box(body, CW - 0.014, 0.055, CD - 0.014, new THREE.MeshStandardMaterial({ color: '#0c0c0e', roughness: 1 }), 0, 0.0325, 0);
    const bm = new THREE.MeshStandardMaterial({ color: '#17181b', roughness: 0.35, metalness: 0.7 });
    const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.08, 0.012, 48), bm); housing.position.y = 0.066; body.add(housing);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.066, 0.007, 12, 64), chrome); ring.rotation.x = Math.PI / 2; ring.position.y = 0.072; body.add(ring);
    this.domeMat = new THREE.MeshPhysicalMaterial({ color: '#c40d18', roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.14, emissive: '#ff1222', emissiveIntensity: 0.05 });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(0.058, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), this.domeMat);
    this.dome.scale.y = 0.72; this.dome.position.y = 0.07; this.dome.castShadow = true; body.add(this.dome);
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.036), new THREE.MeshStandardMaterial({
      roughness: 0.28, metalness: 0.9, map: canvasTex(256, 78, (g, w, h) => {
        const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#f0cf78'); gr.addColorStop(1, '#9e7320');
        g.fillStyle = gr; g.fillRect(0, 0, w, h); g.fillStyle = '#2e2104';
        g.font = `900 50px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('5억년', w / 2, h / 2 + 3);
      }),
    }));
    plate.rotation.x = -Math.PI / 2; plate.position.set(0, 0.0605, 0.115); body.add(plate);
    this.glow = new THREE.PointLight('#ff1a2a', 0, 1.5, 2); this.glow.position.set(0, 0.16, 0); body.add(this.glow);
    // 뚜껑 (경첩: 뒤쪽 모서리)
    const lid = this.lid = new THREE.Group(); lid.position.set(0, CH + 0.005, -CD / 2); body.add(lid);
    const lb = new THREE.Group(); lb.position.z = CD / 2; lid.add(lb);
    shell(lb, LH, LH);
    const lf = new THREE.Mesh(new THREE.PlaneGeometry(CW - 0.014, CD - 0.014), new THREE.MeshStandardMaterial({ color: '#1a1a1c', roughness: 1, normalMap: foamN, normalScale: new THREE.Vector2(1.4, 1.4) }));
    lf.rotation.x = Math.PI / 2; lf.position.y = 0.008; lb.add(lf);
    for (const x of [-0.15, 0.15]) { const h = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.05, 12), chrome); h.rotation.z = Math.PI / 2; h.position.set(x, 0, -0.002); lid.add(h); }
    // 손잡이 + 잠금쇠 (앞면)
    const hm = new THREE.MeshPhysicalMaterial({ color: '#111', roughness: 0.45, sheen: 0.5, sheenColor: new THREE.Color('#555') });
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.011, 12, 32, Math.PI), hm);
    handle.rotation.x = Math.PI / 2; handle.position.set(0, CH * 0.62, CD / 2 + 0.004); handle.scale.set(1, 0.75, 1); handle.castShadow = true; body.add(handle);
    for (const s of [-1, 1]) box(body, 0.022, 0.026, 0.014, chrome, s * 0.055, CH * 0.62, CD / 2 + 0.006);
    this.latches = [];
    for (const s of [1, -1]) {
      const lp = new THREE.Group(); lp.position.set(s * 0.14, CH - 0.014, CD / 2 + 0.006); body.add(lp);
      box(lp, 0.036, 0.034, 0.008, chrome, 0, 0.017, 0.002);
      this.latches.push(lp);
    }
    // 손이 잡을 지점들
    const mk = (p, x, y, z) => { const o = new THREE.Object3D(); o.position.set(x, y, z); p.add(o); return o; };
    this.mk = {
      grip: mk(body, 0, CH * 0.62, CD / 2 + 0.05),
      latchA: mk(body, 0.14, CH + 0.012, CD / 2 + 0.014), latchB: mk(body, -0.14, CH + 0.012, CD / 2 + 0.014),
      lidA: mk(lb, 0.12, LH + 0.012, CD / 2 + 0.01), lidB: mk(lb, -0.12, LH + 0.012, CD / 2 + 0.01),
      cornerF: mk(body, 0.2, CH + 0.012, 0.14), cornerB: mk(body, 0.2, CH + 0.012, -0.14),
      backA: mk(body, 0.14, CH * 0.6, -CD / 2 - 0.015), backB: mk(body, -0.14, CH * 0.6, -CD / 2 - 0.015),
      top: mk(body, 0, 0.112, 0),
    };
    this.cs = { yaw: 0, tilt: 0, pivot: V(), lid: 0, latch: 0 };
  }

  applyCase() {
    const c = this.cs;
    this.caseRoot.position.copy(c.pivot); this.caseRoot.rotation.y = c.yaw;
    this.caseTilt.rotation.x = c.tilt; this.lid.rotation.x = c.lid;
    for (const l of this.latches) l.rotation.x = c.latch;
    this.caseRoot.updateMatrixWorld(true);
  }
  // 가방 가운데(바닥 기준)가 center에 오게 (눕혀진 상태)
  setCenter(center) { const c = this.cs; c.pivot.set(center.x - Math.sin(c.yaw) * CD / 2, center.y, center.z - Math.cos(c.yaw) * CD / 2); }
  getCenter() { const c = this.cs; return V(c.pivot.x + Math.sin(c.yaw) * CD / 2, c.pivot.y, c.pivot.z + Math.cos(c.yaw) * CD / 2); }
  // 손잡이가 grip 위치에 오게
  setByGrip(grip) {
    this.cs.pivot.set(0, 0, 0); this.applyCase();
    this.cs.pivot.copy(grip).sub(this.mk.grip.getWorldPosition(V()));
  }
  setCaseFinal() { Object.assign(this.cs, { yaw: 0, tilt: 0, lid: LID_OPEN, latch: 1.1 }); this.setCenter(V(0, DESK, 0.2)); this.applyCase(); }
  buttonTop() { return this.mk.top.getWorldPosition(V()); }

  addPeople() {
    this.man = new Human({ real: true, suit: true, shirt: '#1d1e24', pants: '#1d1e24', shoes: '#0b0b0b', hair: '#16100c', skin: '#bf9482' });
    const bounce = new THREE.PointLight('#ffc89a', 0.35, 2.2, 2); bounce.position.set(0, 0.95, -0.25); this.root.add(bounce); this.bounce = bounce;
    this.man.root.position.set(0, 0, -0.62);
    this.player = new Human({ shirt: '#3a4656', pants: '#23252b', shoes: '#cfcfcf' });
    this.player.root.position.set(0, 0, 0.66); this.player.root.rotation.y = Math.PI;
    this.player.firstPerson();
    for (const h of [this.man, this.player]) { h.root.visible = false; this.root.add(h.root); h.root.traverse(o => { if (o.isMesh) o.castShadow = true; }); }
  }

  resize(w, h) { this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }

  wait(sec) {
    if (this.dead) return Promise.reject(new Error('skip'));
    return new Promise((res, rej) => this.timers.push({ at: this.time + sec, res, rej }));
  }
  tween(dur, fn) { this.tweens.push({ t: 0, dur, fn }); return this.wait(dur); }
  lookTo(x, y, z, speed = 2.5) { this.lookT.set(x, y, z); this.lookSpeed = speed; this.lookHand = false; }
  // 남자의 손: 가방의 지점(mk 이름)이나 고정 위치를 잡음
  grab(side, what, pt = GRIP, w = 1, dur = 0.5) {
    const H = this.man, key = side === 'r' ? 'ikR' : 'ikL';
    const ik = H[key] ||= { target: V(), w: 0 };
    ik.pt = pt; ik.corr = null; this.hold[side] = what;
    H.over ||= {};
    if (w > 0) H.over[side + 'c'] = what === 'grip' ? 1 : what instanceof THREE.Vector3 ? 0.15 : 0.4; else delete H.over[side + 'c'];
    if (what instanceof THREE.Vector3) ik.target.copy(what);
    const w0 = ik.w;
    return this.tween(dur, k => { ik.w = w0 + (w - w0) * ease(k); });
  }
  release(side, dur = 0.5) { this.hold[side] = null; return this.grab(side, null, this.man[side === 'r' ? 'ikR' : 'ikL']?.pt, 0, dur); }
  stop() {
    this.dead = true; this.heart = -1; this.tension = 0;
    for (const t of this.timers) t.rej(new Error('skip'));
    this.timers = [];
  }

  async flicker() {
    for (const [on, d] of [[1, 0.05], [0, 0.18], [0.7, 0.06], [0, 0.45], [1, 0.08], [0.2, 0.07], [1, 0]]) {
      this.lampK = on; if (on) sfx.buzz?.(); if (d) await this.wait(d);
    }
  }

  async play() {
    const P = this.player, H = this.man, ui = this.ui, cs = this.cs;
    this.mode = 'cut';
    for (const h of [H, P]) h.root.visible = true;
    this.cam.fov = 58; this.cam.updateProjectionMatrix();
    // 처음: 남자가 가방을 오른손에 들고 서 있음
    Object.assign(cs, { yaw: Math.PI / 2, tilt: -Math.PI / 2, lid: 0, latch: 0 });
    const hang = V(-0.27, 0.87, -0.58);
    this.setByGrip(hang); this.applyCase();
    H.ikR = { target: hang.clone(), w: 1, pt: GRIP }; this.hold.r = 'grip'; H.over = { rc: 1 };
    H.look = V(0, 1.6, 1.5); this.manLook = 'player';
    this.lampK = 0;
    this.lookCur.set(0, 1.0, -1); this.lookTo(0, 1.45, -0.6, 1);
    await this.wait(1.0);
    await this.flicker();
    await this.wait(1.4);

    // 가방을 들어 책상 위에 세움
    this.manLook = V(0, DESK, -0.1);
    H.setAct('lean'); H.amt = 1.25;
    this.lookTo(0, 1.0, -0.3, 1.6);
    const p0 = this.mk.grip.getWorldPosition(V()), p1 = V(-0.2, 1.3, -0.32), p2 = V(0, DESK + 0.37, 0.02);
    await this.tween(1.7, k => {
      const e = ease(k), a = (1 - e) * (1 - e), b = 2 * (1 - e) * e, c = e * e;
      cs.yaw = Math.PI / 2 + Math.PI / 2 * Math.min(1, e * 1.3);
      this.setByGrip(V().addScaledVector(p0, a).addScaledVector(p1, b).addScaledVector(p2, c));
    });
    sfx.thud();
    // 내 쪽으로 눕힘 (경첩 모서리를 축으로)
    const piv = cs.pivot.clone();
    await this.tween(0.9, k => { cs.tilt = -Math.PI / 2 * (1 - ease(k)); cs.pivot.copy(piv); });
    sfx.caseDown?.(); this.shake = 0.008;
    await this.wait(0.3);

    // 잠금쇠 딸깍, 딸깍
    this.grab('l', 'latchB', null, 1, 0.45);
    await this.grab('r', 'latchA', null, 1, 0.45);
    await this.wait(0.15);
    await this.tween(0.12, k => { this.latches[0].rotation.x = k * 1.1; }); sfx.latch?.();
    await this.wait(0.18);
    await this.tween(0.12, k => { cs.latch = k * 1.1; }); sfx.latch?.();
    await this.wait(0.3);
    // 뚜껑을 연다 (내 쪽에서는 안이 안 보임)
    this.grab('l', 'lidB', null, 1, 0.3);
    await this.grab('r', 'lidA', null, 1, 0.3);
    sfx.creak?.();
    this.manLook = V(0, DESK + 0.1, -0.1);
    await this.tween(1.5, k => { cs.lid = LID_OPEN * ease(k); });
    this.release('l', 0.5); await this.release('r', 0.5);
    H.amt = 1; this.manLook = V(0, DESK, -0.2);
    await this.wait(1.0);
    // 나를 한 번 보고
    this.manLook = 'player';
    await this.wait(0.9);

    // 가방을 두 번에 나눠 반 바퀴 돌림 (오른손으로 모서리를 끌어당김)
    this.manLook = V(0, DESK, -0.1);
    this.grab('l', V(0.42, DESK + 0.01, -0.3), GRIP, 1, 0.5);
    const C = this.getCenter();
    for (let i = 0; i < 2; i++) {
      await this.grab('r', i ? 'cornerB' : 'cornerF', null, 1, 0.4);
      const y0 = cs.yaw;
      sfx.scrape?.(0.8);
      await this.tween(0.85, k => { cs.yaw = y0 - Math.PI / 2 * ease(k); this.setCenter(C); });
      if (!i) await this.release('r', 0.25);
    }
    // 내 앞으로 쭉 밀어 줌
    this.grab('l', 'backA', null, 1, 0.35);
    await this.grab('r', 'backB', null, 1, 0.35);
    H.amt = 1.45;
    sfx.scrape?.(1.1);
    const z0 = C.z;
    await this.tween(0.55, k => { C.z = z0 + 0.16 * ease(k); this.setCenter(C); });
    this.release('l', 0.3); this.release('r', 0.3);
    H.amt = 1;
    const z1 = C.z;
    await this.tween(0.6, k => { C.z = z1 + (0.2 - z1) * (1 - (1 - k) * (1 - k)); this.setCenter(C); });
    H.setAct('idle');
    this.manLook = 'player';
    this.lookTo(0, 0.86, 0.15, 1.5);
    await this.wait(1.6);

    // 대사
    this.lookTo(0, 1.6, -0.62, 1.4);
    await this.wait(0.9);
    H.talk = 1;
    await ui.say('의문의 남자', '이 버튼을 누르면 1억을 받는대신 텅 빈 세계에서 홀로 5억년을 있으셔야 합니다.', { who: 'host' });
    H.setAct('present');
    this.lookTo(0, 0.9, 0.18, 1.4);
    await this.wait(0.7);
    await ui.say('의문의 남자', '버튼을 누르시겠습니까?', { who: 'host' });
    H.talk = 0; H.setAct('idle');
    this.lookTo(0, 1.6, -0.62, 1.5);
    ui.hide();
    await this.wait(1.0);

    // 고민
    this.lookTo(0, 0.9, 0.2, 0.9);
    await this.wait(1.3);
    this.lookTo(-1.6, 1.2, -1.6, 0.6);
    await ui.say('나', '음……', { who: 'player', hold: 1.4 });
    P.setAct('fidget'); this.lookHand = true; this.lookSpeed = 1.2;
    await ui.say('나', '…………', { who: 'player', hold: 2.0 });
    P.setAct('idle');
    this.lookTo(0, 1.6, -0.62, 2);
    await this.wait(0.8);
    this.nodT = 0;
    await ui.say('나', '네, 누르겠습니다.', { who: 'player' });
    ui.hide();

    // 손을 뻗다가… 멈춤
    const top = this.buttonTop();
    P.setAct('point');
    await this.wait(0.3);
    const tgt = V(), from = P.j.rHand.getWorldPosition(V()).add(V(0, -0.1, -0.05));
    const hover = top.clone().add(V(0.01, 0.1, 0.03)), press = top.clone().add(V(0, -0.012, 0));
    P.ikR = { target: tgt.copy(from), w: 0 };
    this.lookTo(top.x, top.y, top.z, 1.2);
    await this.tween(2.2, k => { P.ikR.w = Math.min(1, k * 3); tgt.lerpVectors(from, hover, ease(k)); });
    this.tremble = true; this.heart = this.time;
    await this.tween(0.9, k => { this.tension = k * 0.55; tgt.y = hover.y + ease(k) * 0.03; });
    await ui.say('나', '……', { who: 'player', hold: 2.4 });
    ui.hide();
    await this.wait(0.4);

    // 누름!
    this.heart = -1; this.tremble = false;
    const st = tgt.clone();
    await this.tween(0.16, k => tgt.lerpVectors(st, press, k * k));
    this.pressed = true; this.shake = 0.05; this.tension = 0;
    sfx.press();
    await this.wait(0.4);
  }

  update(dt) {
    this.time += dt;
    const t = this.time;
    for (let i = this.timers.length - 1; i >= 0; i--) {
      if (t >= this.timers[i].at) { const tm = this.timers[i]; this.timers.splice(i, 1); tm.res(); }
    }
    for (let i = this.tweens.length - 1; i >= 0; i--) {
      const tw = this.tweens[i]; tw.t += dt; tw.fn(Math.min(1, tw.t / tw.dur));
      if (tw.t >= tw.dur) this.tweens.splice(i, 1);
    }
    if (this.heart >= 0 && t >= this.heart) { sfx.heartbeat(); this.heart = t + 0.8; }

    // 전등: 흔들림·밝기
    this.lamp.rotation.set(Math.sin(t * 0.37) * 0.012, 0, Math.sin(t * 0.5) * 0.018);
    const k = this.lampK * (1 - 0.04 * Math.max(0, Math.sin(t * 23) * Math.sin(t * 3.1)));
    this.spot.intensity = SPOT * k; this.fill.intensity = 0.35 * k; this.bounce.intensity = 0.35 * k;
    this.bulbMat.color.setRGB(0.06 + 6 * k, 0.04 + 4.4 * k, 0.02 + 2.4 * k);
    this.shadeIn.emissiveIntensity = 0.5 * k;
    this.beam.material.uniforms.uI.value = 0.05 * k; this.dustMat.opacity = 0.6 * k;
    const pa = this.dustPts.geometry.attributes.position;
    this.dust.forEach(([x, y, z, ph], i) => pa.setXYZ(i, x + Math.sin(t * 0.21 + ph) * 0.1, 0.1 + (y + t * 0.025) % 2, z + Math.cos(t * 0.17 + ph) * 0.1));
    pa.needsUpdate = true;

    // 버튼
    this.applyCase();
    const dy = this.pressed ? 0.058 : 0.07;
    this.dome.position.y += (dy - this.dome.position.y) * (1 - Math.exp(-dt * 30));
    if (this.pressed) {
      this.domeMat.emissiveIntensity += (2.5 - this.domeMat.emissiveIntensity) * (1 - Math.exp(-dt * 5));
      this.glow.intensity += (1.5 - this.glow.intensity) * (1 - Math.exp(-dt * 5));
    } else {
      this.domeMat.emissiveIntensity = 0.06 + 0.05 * Math.sin(t * 2.4);
      this.glow.intensity = 0.04 + 0.03 * Math.sin(t * 2.4);
    }

    if (this.mode === 'menu') {
      const a = 0.35 + Math.sin(t * 0.11) * 0.5, d = this.cam.aspect < 1 ? 0.62 + (1 - this.cam.aspect) * 1.1 : 0.62;
      this.cam.position.set(Math.sin(a) * d, 1.2 + Math.sin(t * 0.2) * 0.02, 0.2 + Math.cos(a) * d);
      this.cam.lookAt(0, 0.86 - (this.cam.aspect < 1 ? 0.1 : 0.04), 0.14);
      return;
    }

    // 인물
    const P = this.player, H = this.man;
    for (const side of ['r', 'l']) {
      const h = this.hold[side], ik = side === 'r' ? H.ikR : H.ikL;
      if (h && ik && typeof h === 'string') this.mk[h].getWorldPosition(ik.target);
    }
    if (this.tremble) P.ikR.target.add(V(Math.sin(t * 29) * 0.0012, Math.sin(t * 23) * 0.0012, Math.sin(t * 19) * 0.001));
    if (this.manLook === 'player') H.look.copy(this.cam.position); else if (this.manLook) H.look.copy(this.manLook);
    for (const h of [H, P]) h.tick(dt);

    // 1인칭 카메라: 내 눈 위치에서 정해 둔 곳을 부드럽게 바라봄
    P.root.updateMatrixWorld(true);
    this.cam.position.copy(P.j.head.localToWorld(V(0, 0.1, 0.15)));
    if (this.lookHand) this.lookT.copy(P.j.rHand.getWorldPosition(V()));
    this.lookCur.lerp(this.lookT, 1 - Math.exp(-dt * this.lookSpeed));
    const lk = this.lookCur.clone();
    lk.x += Math.sin(t * 0.7) * 0.01; lk.y += Math.sin(t * 1.1) * 0.008;
    if (this.shake > 0) { lk.x += (Math.random() - 0.5) * this.shake; lk.y += (Math.random() - 0.5) * this.shake; this.shake *= Math.exp(-dt * 6); }
    this.cam.lookAt(lk);
    if (this.nodT !== undefined) {
      this.nodT += dt;
      this.cam.rotateX(-0.16 * Math.max(0, Math.sin(this.nodT * 7)) * Math.max(0, 1 - this.nodT * 0.6));
    }
  }

  dispose() {
    this.stop();
    this.env.dispose();
    this.scene.traverse(o => { if (o.geometry) o.geometry.dispose(); });
  }
}
