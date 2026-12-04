// 컷신: 사회자 / 플레이어 / 5억년 버튼이 있는 스튜디오
import * as THREE from 'three';
import { Human } from './human.js';
import { sfx } from './audio.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const ease = t => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
const lerpAng = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

function textTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
const FONT = '"Pretendard","Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",sans-serif';

export class Studio {
  constructor(ui) {
    this.ui = ui;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#05060b');
    this.scene.fog = new THREE.Fog('#05060b', 10, 26);
    this.cam = new THREE.PerspectiveCamera(42, 1, 0.05, 80);
    this.look = V(0, 1.1, 0);
    this.time = 0; this.timers = []; this.dead = false; this.shake = 0; this.heart = -1;
    this.camTw = null;
    this.build();
  }

  build() {
    const s = this.scene;
    s.add(new THREE.HemisphereLight('#7f8cff', '#150812', 0.5));
    s.add(new THREE.AmbientLight('#ffffff', 0.12));

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ color: '#08090f', roughness: 0.6 }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -0.12; floor.receiveShadow = true; s.add(floor);
    const stage = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.4, 0.12, 64), new THREE.MeshStandardMaterial({ color: '#1b1d2c', roughness: 0.32, metalness: 0.35 }));
    stage.position.y = -0.06; stage.receiveShadow = true; s.add(stage);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(4.3, 0.03, 8, 96), new THREE.MeshBasicMaterial({ color: '#ff3b5c' }));
    ring.rotation.x = Math.PI / 2; ring.position.y = -0.02; s.add(ring);

    // 뒤쪽 대형 스크린
    const scr = textTex(1024, 480, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#1a0b2e'); gr.addColorStop(1, '#050512');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.shadowColor = '#ff2a3a'; g.shadowBlur = 40; g.fillStyle = '#fff';
      g.font = `900 150px ${FONT}`; g.fillText('5억년 버튼', w / 2, h * 0.44);
      g.shadowBlur = 0; g.fillStyle = '#ffd34d'; g.font = `700 54px ${FONT}`; g.fillText('₩ 100,000,000', w / 2, h * 0.78);
    });
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(8, 3.75), new THREE.MeshBasicMaterial({ map: scr }));
    screen.position.set(0, 2.7, -4.2); s.add(screen);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(8.4, 4.15, 0.1), new THREE.MeshStandardMaterial({ color: '#2b2d38', roughness: 0.4, metalness: 0.7 }));
    frame.position.set(0, 2.7, -4.27); s.add(frame);
    // 반짝이는 전구
    this.bulbMats = [new THREE.MeshBasicMaterial({ color: '#ffd36b' }), new THREE.MeshBasicMaterial({ color: '#5a3c14' })];
    this.bulbs = [];
    const bg = new THREE.SphereGeometry(0.06, 8, 6);
    for (let i = 0; i < 26; i++) for (const y of [0.55, 4.85]) {
      const b = new THREE.Mesh(bg, this.bulbMats[i % 2]); b.position.set(-4.05 + i * 0.324, y, -4.15); s.add(b); this.bulbs.push(b);
    }

    // 조명
    const spot = (x, y, z, tx, ty, tz, color, inten, angle, shadow) => {
      const l = new THREE.SpotLight(color, inten, 0, angle, 0.45, 1.2);
      l.position.set(x, y, z); l.target.position.set(tx, ty, tz); s.add(l, l.target);
      if (shadow) { l.castShadow = true; l.shadow.mapSize.set(1024, 1024); l.shadow.bias = -0.0004; }
      return l;
    };
    this.keySpot = spot(0, 7, 2.5, 0, 0.8, 0, '#ffffff', 90, 0.42, true);
    spot(3, 6.5, 3.5, 2.0, 1, 0.7, '#ffe2c0', 55, 0.32, false);
    spot(-3, 6.5, 3.5, -2.0, 1, 0.8, '#c8dcff', 55, 0.32, false);
    spot(0, 5, -3, 0, 1, 0, '#ff4060', 30, 0.6, false);

    // 받침대 + 버튼
    const ped = new THREE.Group(); s.add(ped);
    const pm = (geo, m, y) => { const o = new THREE.Mesh(geo, m); o.position.y = y; o.castShadow = o.receiveShadow = true; ped.add(o); return o; };
    pm(new THREE.CylinderGeometry(0.28, 0.34, 0.95, 40), new THREE.MeshStandardMaterial({ color: '#e9eaf0', roughness: 0.25, metalness: 0.1 }), 0.475);
    pm(new THREE.CylinderGeometry(0.36, 0.36, 0.06, 40), new THREE.MeshStandardMaterial({ color: '#2a2c34', roughness: 0.3, metalness: 0.8 }), 0.98);
    pm(new THREE.CylinderGeometry(0.17, 0.19, 0.05, 40), new THREE.MeshStandardMaterial({ color: '#15161b', roughness: 0.4, metalness: 0.5 }), 1.035);
    this.domeMat = new THREE.MeshStandardMaterial({ color: '#e0141e', roughness: 0.22, emissive: '#3a0003' });
    this.dome = pm(new THREE.SphereGeometry(0.14, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), this.domeMat, 1.055);
    this.dome.scale.y = 0.7;
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.12), new THREE.MeshStandardMaterial({
      roughness: 0.3, metalness: 0.6, map: textTex(256, 90, (g, w, h) => {
        g.fillStyle = '#c9a24a'; g.fillRect(0, 0, w, h); g.fillStyle = '#3b2a05';
        g.font = `900 56px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('5억년', w / 2, h / 2 + 3);
      }),
    }));
    plate.position.set(0, 0.72, 0.315); plate.rotation.x = -0.06; ped.add(plate);
    this.glow = new THREE.PointLight('#ff2030', 1.5, 3, 2); this.glow.position.set(0, 1.25, 0); s.add(this.glow);

    // 인물
    this.host = new Human({ shirt: '#1d2340', pants: '#1d2340', shoes: '#111111', hair: '#3a2518', suit: true, mic: true });
    this.host.root.position.set(2.0, 0, 0.7); this.host.root.rotation.y = -0.95; this.host.act = 'mic';
    this.player = new Human();
    this.player.root.position.set(-2.0, 0, 0.85); this.player.root.rotation.y = 1.0;
    for (const h of [this.host, this.player]) { h.yaw = h.root.rotation.y; s.add(h.root); }
  }

  resize(w, h) { this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }

  // ---- 스크립트 도우미 ----
  wait(sec) {
    if (this.dead) return Promise.reject(new Error('skip'));
    return new Promise((res, rej) => this.timers.push({ at: this.time + sec, res, rej }));
  }
  camTo(pos, look, dur = 0) {
    const to = { p: V(...pos), l: V(...look) };
    if (dur <= 0) { this.cam.position.copy(to.p); this.look.copy(to.l); this.camTw = null; return; }
    this.camTw = { from: { p: this.cam.position.clone(), l: this.look.clone() }, to, t: 0, dur };
  }
  walkTo(h, x, z, dur, yawEnd) {
    h.walk = { from: h.root.position.clone(), to: V(x, 0, z), t: 0, dur, yawEnd };
    return this.wait(dur);
  }
  stop() {
    this.dead = true; this.heart = -1;
    for (const t of this.timers) t.rej(new Error('skip'));
    this.timers = [];
  }

  async play() {
    const P = this.player, H = this.host, ui = this.ui;
    this.camTo([0, 2.5, 8.2], [0, 1.25, 0], 0);
    this.camTo([0, 1.9, 6.3], [0, 1.15, 0], 3.2);
    await this.wait(2.3);

    // 사회자
    H.setAct('talk');
    this.camTo([0.85, 1.62, 3.1], [2.0, 1.5, 0.7], 1.4);
    await this.wait(1.1);
    await ui.say('사회자', '이 버튼을 누르면 1억을 받는대신 텅 빈 세계에서 홀로 5억년을 있으셔야 합니다.', { who: 'host' });
    H.setAct('present');
    this.camTo([0.3, 1.55, 3.6], [0, 1.1, 0.2], 1.2);
    await ui.say('사회자', '버튼을 누르시겠습니까?', { who: 'host' });
    H.setAct('mic');

    // 플레이어 고민
    ui.hide();
    this.camTo([-1.1, 1.58, 3.1], [-2.0, 1.45, 0.85], 1.2);
    await this.wait(0.6);
    P.setAct('think');
    await this.wait(0.9);
    await ui.say('플레이어', '음……', { who: 'player', hold: 1.3 });
    await ui.say('플레이어', '…………', { who: 'player', hold: 1.6 });
    P.setAct('nod');
    await ui.say('플레이어', '네, 누르겠습니다.', { who: 'player' });
    P.setAct('idle'); ui.hide();

    // 버튼 앞으로 걸어감
    this.camTo([-0.5, 1.65, 4.3], [-0.8, 1.0, 0.3], 1.2);
    await this.walkTo(P, -0.64, 0.06, 2.1, Math.PI / 2);
    await this.wait(0.4);

    // 손을 뻗다가… 멈춤
    this.camTo([0.05, 1.32, 1.5], [-0.25, 0.98, 0.05], 1.6);
    P.blend = 1.5; P.setAct('reach');
    await this.wait(1.7);
    P.blend = 6; P.setAct('hesitate');
    this.heart = this.time;
    await this.wait(0.5);
    await ui.say('플레이어', '……', { who: 'player', hold: 2.4 });
    ui.hide();
    await this.wait(0.5);

    // 누름!
    this.heart = -1;
    P.blend = 16; P.setAct('press');
    await this.wait(0.14);
    this.pressed = true; this.shake = 0.06;
    sfx.press();
    await this.wait(0.35);
  }

  update(dt) {
    this.time += dt;
    const t = this.time;
    for (let i = this.timers.length - 1; i >= 0; i--) {
      if (t >= this.timers[i].at) { const tm = this.timers[i]; this.timers.splice(i, 1); tm.res(); }
    }
    if (this.heart >= 0 && t - this.heart >= 0) { sfx.heartbeat(); this.heart = t + 0.85; }

    // 카메라
    if (this.camTw) {
      const c = this.camTw; c.t += dt; const k = ease(Math.min(1, c.t / c.dur));
      this.cam.position.lerpVectors(c.from.p, c.to.p, k); this.look.lerpVectors(c.from.l, c.to.l, k);
      if (c.t >= c.dur) this.camTw = null;
    }
    const lk = this.look.clone();
    lk.x += Math.sin(t * 0.7) * 0.012; lk.y += Math.sin(t * 0.9) * 0.01;
    if (this.shake > 0) { lk.x += (Math.random() - 0.5) * this.shake; lk.y += (Math.random() - 0.5) * this.shake; this.shake *= Math.exp(-dt * 6); }
    this.cam.lookAt(lk);

    // 인물
    for (const h of [this.host, this.player]) {
      if (h.walk) {
        const w = h.walk; w.t += dt; const k = Math.min(1, w.t / w.dur);
        h.root.position.lerpVectors(w.from, w.to, k);
        h.yaw = Math.atan2(w.to.x - w.from.x, w.to.z - w.from.z);
        h.setAct('walk'); h.ph += dt * 9;
        if (k >= 1) { h.walk = null; h.setAct('idle'); if (w.yawEnd !== undefined) h.yaw = w.yawEnd; }
      }
      h.root.rotation.y = lerpAng(h.root.rotation.y, h.yaw, 1 - Math.exp(-dt * 6));
      h.tick(dt);
    }

    // 버튼·전구
    const bi = Math.floor(t * 3) % 2;
    this.bulbs.forEach((b, i) => { b.material = this.bulbMats[(i + bi) % 2]; });
    const dy = this.pressed ? 1.025 : 1.055;
    this.dome.position.y += (dy - this.dome.position.y) * (1 - Math.exp(-dt * 30));
    if (this.pressed) {
      this.domeMat.emissive.lerp(new THREE.Color('#ff2a2a'), 1 - Math.exp(-dt * 8));
      this.glow.intensity += (12 - this.glow.intensity) * (1 - Math.exp(-dt * 6));
    } else this.glow.intensity = 1.3 + Math.sin(t * 3) * 0.4;
  }

  dispose() {
    this.stop();
    this.scene.traverse(o => { if (o.geometry) o.geometry.dispose(); });
  }
}
