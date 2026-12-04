// 스튜디오: 메인 화면 배경(3D 버튼) + 1인칭 컷신
import * as THREE from 'three';
import { Human } from './human.js';
import { sfx } from './audio.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const ease = t => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
const hdr = (r, g, b) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b) });
const FONT = '"Pretendard","Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",sans-serif';

function textTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
function dotTex() {
  return textTex(64, 64, (g, w) => {
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.4, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, w);
  });
}
// 빛줄기(가짜 볼류메트릭): 위에서 아래로 옅어지는 원뿔
function beamMat(color, inten) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uC: { value: new THREE.Color(color) }, uI: { value: inten } },
    vertexShader: `varying float vY; varying vec3 vN, vV;
      void main(){ vY = uv.y; vec4 mv = modelViewMatrix * vec4(position, 1.); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 uC; uniform float uI; varying float vY; varying vec3 vN, vV;
      void main(){ float f = pow(abs(dot(normalize(vN), normalize(vV))), 2.); gl_FragColor = vec4(uC * f * pow(vY, 1.6) * uI, 1.); }`,
  });
}

export class Studio {
  constructor(ui, renderer, Q) {
    this.ui = ui; this.Q = Q;
    const s = this.scene = new THREE.Scene();
    s.background = new THREE.Color('#030308');
    s.fog = new THREE.FogExp2('#030308', 0.045);
    this.cam = new THREE.PerspectiveCamera(50, 1, 0.03, 80);
    this.time = 0; this.timers = []; this.dead = false; this.shake = 0; this.heart = -1;
    this.mode = 'menu'; this.tension = 0; this.nod = 0;
    this.lookT = V(0, 1.2, 0); this.lookCur = V(0, 1.2, 0); this.lookSpeed = 3; this.lookHand = false;
    this.root = new THREE.Group(); s.add(this.root);
    this.build();
    // 반사용 환경맵: 무대 앞 공중에서 본 스튜디오
    this.root.position.set(0, -1.6, -1.6);
    const pm = new THREE.PMREMGenerator(renderer);
    this.env = pm.fromScene(s, 0.02, 0.1, 60); pm.dispose();
    this.root.position.set(0, 0, 0);
    s.environment = this.env.texture;
    this.addPeople();
  }

  build() {
    const R = this.root;
    R.add(new THREE.HemisphereLight('#6f7cff', '#1a0810', 0.25));
    const floor = new THREE.Mesh(new THREE.CircleGeometry(40, 64), new THREE.MeshStandardMaterial({ color: '#07080d', roughness: 0.22, metalness: 0.6 }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -0.12; floor.receiveShadow = true; R.add(floor);
    const stage = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.4, 0.12, 96), new THREE.MeshPhysicalMaterial({ color: '#12141f', roughness: 0.18, metalness: 0.4, clearcoat: 1, clearcoatRoughness: 0.08 }));
    stage.position.y = -0.06; stage.receiveShadow = true; R.add(stage);
    for (const [r, y, c] of [[4.3, -0.02, [5, 0.35, 0.9]], [2.2, 0.002, [0.4, 0.9, 3.5]]]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.022, 8, 160), hdr(...c));
      ring.rotation.x = Math.PI / 2; ring.position.y = y; R.add(ring);
    }

    // 대형 스크린
    const scr = textTex(1536, 720, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#16081f'); gr.addColorStop(1, '#03030a');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(255,60,90,.12)'; g.lineWidth = 2;
      for (let x = 0; x < w; x += 48) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
      for (let y = 0; y < h; y += 48) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.shadowColor = '#ff1f3d'; g.shadowBlur = 60; g.fillStyle = '#fff';
      g.font = `900 230px ${FONT}`; g.fillText('5억년 버튼', w / 2, h * 0.43);
      g.shadowBlur = 25; g.shadowColor = '#ffb300'; g.fillStyle = '#ffd34d'; g.font = `800 82px ${FONT}`;
      g.fillText('₩ 100,000,000', w / 2, h * 0.79);
    });
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(8, 3.75), new THREE.MeshBasicMaterial({ map: scr, color: new THREE.Color(1.25, 1.25, 1.25) }));
    screen.position.set(0, 2.75, -4.2); R.add(screen);
    const metal = new THREE.MeshStandardMaterial({ color: '#2b2d38', roughness: 0.3, metalness: 0.9 });
    const frame = new THREE.Mesh(new THREE.BoxGeometry(8.5, 4.25, 0.12), metal);
    frame.position.set(0, 2.75, -4.28); R.add(frame);
    this.bulbOn = hdr(5, 3.2, 1.1); this.bulbOff = hdr(0.25, 0.12, 0.03);
    this.bulbs = [];
    const bg = new THREE.SphereGeometry(0.055, 12, 8);
    for (let i = 0; i < 28; i++) for (const y of [0.6, 4.9]) {
      const b = new THREE.Mesh(bg, this.bulbOn); b.position.set(-4.1 + i * (8.2 / 27), y, -4.18); R.add(b); this.bulbs.push(b);
    }
    // 양옆 LED 기둥
    for (let i = 0; i < 6; i++) for (const s of [-1, 1]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.07, 5, 0.07), i % 2 ? hdr(0.3, 1.2, 4) : hdr(4, 0.3, 1.4));
      bar.position.set(s * (5 + i * 0.55), 2.5, -3.6 + i * 0.9); R.add(bar);
    }

    // 조명 + 빛줄기
    this.beams = [];
    const spot = (pos, tgt, color, inten, angle, shadow, beam) => {
      const l = new THREE.SpotLight(color, inten, 0, angle, 0.5, 1.3);
      l.position.copy(pos); l.target.position.copy(tgt); R.add(l, l.target);
      if (shadow) { l.castShadow = true; l.shadow.mapSize.set(this.Q.shadow, this.Q.shadow); l.shadow.bias = -0.0003; l.shadow.camera.layers.enable(1); }
      if (beam) {
        const len = pos.distanceTo(tgt) * 1.05, rad = Math.tan(angle) * len;
        const geo = new THREE.CylinderGeometry(0.06, rad, len, 40, 1, true); geo.translate(0, -len / 2, 0);
        const m = new THREE.Mesh(geo, beamMat(color, beam)); m.position.copy(pos); R.add(m);
        const b = { m, l, pos, tgt }; this.beams.push(b); this.aimBeam(b);
      }
      return l;
    };
    this.key = spot(V(0, 7.5, 1.2), V(0, 0.6, 0), '#fff4e6', 32, 0.3, true, 0.07);
    spot(V(3.5, 6.5, 3), V(1.3, 1.2, -0.3), '#ffd9b0', 40, 0.22, true, 0.05);
    spot(V(-2.5, 6.5, 5), V(0, 1.2, 2.0), '#cfe0ff', 50, 0.32, false, 0);
    this.movers = [spot(V(-4, 6.8, -3.5), V(-1, 0, 0), '#ff2d6a', 60, 0.16, false, 0.07), spot(V(4, 6.8, -3.5), V(1, 0, 0), '#3d7bff', 60, 0.16, false, 0.07)];

    // 받침대 + 버튼
    const ped = new THREE.Group(); R.add(ped);
    const pm = (geo, m, y) => { const o = new THREE.Mesh(geo, m); o.position.y = y; o.castShadow = o.receiveShadow = true; ped.add(o); return o; };
    pm(new THREE.CylinderGeometry(0.27, 0.34, 0.95, 64), new THREE.MeshPhysicalMaterial({ color: '#eceef3', roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.1 }), 0.475);
    pm(new THREE.CylinderGeometry(0.37, 0.37, 0.05, 64), metal, 0.97);
    pm(new THREE.CylinderGeometry(0.36, 0.33, 0.03, 64), metal, 0.01);
    pm(new THREE.TorusGeometry(0.168, 0.016, 12, 64), new THREE.MeshStandardMaterial({ color: '#c9ccd6', roughness: 0.15, metalness: 1 }), 1.01).rotation.x = Math.PI / 2;
    pm(new THREE.CylinderGeometry(0.17, 0.185, 0.045, 64), new THREE.MeshStandardMaterial({ color: '#111216', roughness: 0.35, metalness: 0.6 }), 1.017);
    this.domeMat = new THREE.MeshPhysicalMaterial({ color: '#d0101c', roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.04, emissive: '#ff1020', emissiveIntensity: 0.06 });
    this.dome = pm(new THREE.SphereGeometry(0.14, 64, 32, 0, Math.PI * 2, 0, Math.PI / 2), this.domeMat, 1.04);
    this.dome.scale.y = 0.72;
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.12), new THREE.MeshStandardMaterial({
      roughness: 0.25, metalness: 0.85, map: textTex(256, 90, (g, w, h) => {
        const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#f3d27a'); gr.addColorStop(1, '#a5781f');
        g.fillStyle = gr; g.fillRect(0, 0, w, h); g.fillStyle = '#3b2a05';
        g.font = `900 56px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('5억년', w / 2, h / 2 + 3);
      }),
    }));
    plate.position.set(0, 0.74, 0.312); plate.rotation.x = -0.07; ped.add(plate);
    this.glow = new THREE.PointLight('#ff1a2a', 0.25, 4, 2); this.glow.position.set(0, 1.62, 0.05); R.add(this.glow);

    // 떠다니는 먼지(빛줄기 속에서 반짝임)
    const N = this.Q.dust ? 500 : 150, pos = new Float32Array(N * 3), col = new Float32Array(N * 3);
    this.dust = [];
    for (let i = 0; i < N; i++) {
      const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * 2.2, y = Math.random() * 6;
      const x = Math.sin(a) * r, z = Math.cos(a) * r + 0.4;
      this.dust.push([x, y, z, Math.random() * 6.28]);
      const b = 0.25 + 0.9 * Math.max(0, 1 - Math.hypot(x, z - 0.5) / (0.4 + y * 0.12));
      col.set([b, b * 0.95, b * 0.85], i * 3);
    }
    const dg = new THREE.BufferGeometry();
    dg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); dg.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.dustPts = new THREE.Points(dg, new THREE.PointsMaterial({ size: 0.022, map: dotTex(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    R.add(this.dustPts);
  }

  aimBeam(b) {
    const dir = b.l.target.position.clone().sub(b.l.position).normalize();
    b.m.position.copy(b.l.position);
    b.m.quaternion.setFromUnitVectors(V(0, -1, 0), dir);
  }

  addPeople() {
    this.host = new Human({ shirt: '#1b2138', pants: '#1b2138', shoes: '#0c0c0c', hair: '#2e1c12', skin: '#e9b896', suit: true, mic: true });
    this.host.root.position.set(1.25, 0, -0.3); this.host.root.rotation.y = -0.48; this.host.act = 'mic';
    this.player = new Human();
    this.player.root.position.set(0, 0, 2.1); this.player.root.rotation.y = Math.PI;
    this.player.firstPerson();
    for (const h of [this.host, this.player]) { h.root.visible = false; this.root.add(h.root); }
  }

  resize(w, h) { this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }

  wait(sec) {
    if (this.dead) return Promise.reject(new Error('skip'));
    return new Promise((res, rej) => this.timers.push({ at: this.time + sec, res, rej }));
  }
  lookTo(x, y, z, speed = 2.5) { this.lookT.set(x, y, z); this.lookSpeed = speed; this.lookHand = false; }
  walkTo(h, x, z, dur) { h.walk = { from: h.root.position.clone(), to: V(x, 0, z), t: 0, dur }; return this.wait(dur); }
  tween(dur, fn) { // 0→1 진행값으로 fn 호출
    const tw = { t: 0, dur, fn }; (this.tweens ||= []).push(tw); return this.wait(dur);
  }
  stop() {
    this.dead = true; this.heart = -1; this.tension = 0;
    for (const t of this.timers) t.rej(new Error('skip'));
    this.timers = [];
  }

  async play() {
    const P = this.player, H = this.host, ui = this.ui;
    this.mode = 'cut';
    for (const h of [H, P]) h.root.visible = true;
    this.cam.fov = 62; this.cam.updateProjectionMatrix();
    H.look = V(); // 매 프레임 플레이어 눈을 봄
    this.lookCur.set(0, 2.9, -4); this.lookTo(0, 2.6, -4.2, 1);
    await this.wait(1.6);

    // 사회자
    this.lookTo(1.25, 1.62, -0.3, 1.6);
    await this.wait(1.1);
    H.setAct('talk'); H.talk = 1;
    await ui.say('사회자', '이 버튼을 누르면 1억을 받는대신 텅 빈 세계에서 홀로 5억년을 있으셔야 합니다.', { who: 'host' });
    H.setAct('present');
    this.lookTo(0.15, 1.1, 0, 1.4);
    await this.wait(0.7);
    await ui.say('사회자', '버튼을 누르시겠습니까?', { who: 'host' });
    H.talk = 0; H.setAct('mic');
    this.lookTo(1.25, 1.6, -0.3, 1.5);
    ui.hide();
    await this.wait(1.0);

    // 고민
    this.lookTo(0, 1.1, 0, 0.9);
    await this.wait(1.3);
    this.lookTo(-1.6, 1.3, -1.0, 0.6);
    await ui.say('플레이어', '음……', { who: 'player', hold: 1.4 });
    P.setAct('fidget'); this.lookHand = true; this.lookSpeed = 1.2;
    await ui.say('플레이어', '…………', { who: 'player', hold: 2.0 });
    P.setAct('idle');
    this.lookTo(1.25, 1.62, -0.3, 2);
    await this.wait(0.8);
    this.nodT = 0;
    await ui.say('플레이어', '네, 누르겠습니다.', { who: 'player' });
    ui.hide();

    // 버튼 앞으로
    this.lookTo(0, 1.15, 0, 1.6);
    await this.walkTo(P, 0, 0.56, 2.4);
    P.setAct('point');
    await this.wait(0.3);

    // 손을 뻗다가… 멈춤
    const tgt = V(), from = P.j.rHand.getWorldPosition(V()).add(V(0, -0.1, -0.05));
    const hover = V(0.0, 1.25, 0.03), press = V(0, 1.145, 0.0);
    P.ik = { target: tgt.copy(from), w: 0 };
    this.lookTo(0.02, 1.12, 0.02, 1.2);
    await this.tween(2.2, k => { const e = ease(k); P.ik.w = Math.min(1, k * 3); tgt.lerpVectors(from, hover, e); });
    this.tremble = true; this.heart = this.time;
    await this.tween(0.9, k => { this.tension = k * 0.55; tgt.y = hover.y + ease(k) * 0.04; });
    await ui.say('플레이어', '……', { who: 'player', hold: 2.4 });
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
    if (this.tweens) for (let i = this.tweens.length - 1; i >= 0; i--) {
      const tw = this.tweens[i]; tw.t += dt; tw.fn(Math.min(1, tw.t / tw.dur));
      if (tw.t >= tw.dur) this.tweens.splice(i, 1);
    }
    if (this.heart >= 0 && t >= this.heart) { sfx.heartbeat(); this.heart = t + 0.8; }

    // 조명 움직임·전구·먼지
    this.movers.forEach((l, i) => {
      l.target.position.set(Math.sin(t * 0.37 + i * 2.1) * 2.2, 0, Math.cos(t * 0.29 + i) * 1.6 + 0.6);
    });
    for (const b of this.beams) this.aimBeam(b);
    const bi = Math.floor(t * 3) % 2;
    this.bulbs.forEach((b, i) => { b.material = (i + bi) % 2 ? this.bulbOn : this.bulbOff; });
    const pa = this.dustPts.geometry.attributes.position;
    this.dust.forEach(([x, y, z, ph], i) => {
      pa.setXYZ(i, x + Math.sin(t * 0.21 + ph) * 0.25, (y + t * 0.04) % 6, z + Math.cos(t * 0.17 + ph) * 0.25);
    });
    pa.needsUpdate = true;

    // 버튼
    const dy = this.pressed ? 1.012 : 1.04;
    this.dome.position.y += (dy - this.dome.position.y) * (1 - Math.exp(-dt * 30));
    if (this.pressed) {
      this.domeMat.emissiveIntensity += (4 - this.domeMat.emissiveIntensity) * (1 - Math.exp(-dt * 5));
      this.glow.intensity += (5 - this.glow.intensity) * (1 - Math.exp(-dt * 5));
    } else {
      this.domeMat.emissiveIntensity = 0.08 + 0.05 * Math.sin(t * 3);
      this.glow.intensity = 0.25 + Math.sin(t * 3) * 0.1;
    }

    if (this.mode === 'menu') {
      const a = 0.3 + Math.sin(t * 0.13) * 0.45, d = this.cam.aspect < 1 ? 1.12 + (1 - this.cam.aspect) * 2.3 : 1.12;
      this.cam.position.set(Math.sin(a) * d, 1.5 + Math.sin(t * 0.2) * 0.03, Math.cos(a) * d);
      this.cam.lookAt(0, 0.66, 0);
      return;
    }

    // 인물
    const P = this.player, H = this.host;
    if (P.walk) {
      const w = P.walk; w.t += dt; const k = Math.min(1, w.t / w.dur);
      P.root.position.lerpVectors(w.from, w.to, k);
      P.setAct('walk'); P.ph += dt * 7.5;
      if (k >= 1) { P.walk = null; P.setAct('idle'); }
    }
    if (this.tremble) P.ik.target.add(V(Math.sin(t * 29) * 0.0012, Math.sin(t * 23) * 0.0012, Math.sin(t * 19) * 0.001));
    H.look.copy(this.cam.position);
    for (const h of [H, P]) h.tick(dt);

    // 1인칭 카메라: 플레이어 눈 위치에서, 정해 둔 곳을 부드럽게 바라봄
    P.root.updateMatrixWorld(true);
    const eye = P.j.head.localToWorld(V(0, 0.1, 0.15));
    this.cam.position.copy(eye);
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
