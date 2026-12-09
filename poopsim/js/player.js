// 플레이어 캐릭터: 관절 리그 + 걷기/앉기/힘주기/꺼내기 애니메이션
import * as THREE from 'three';

const lerp = (a, b, k) => a + (b - a) * k;
const KEYS = ['rootY', 'spineX', 'spineZ', 'neckX', 'neckY', 'shLX', 'shLZ', 'shRX', 'shRZ', 'elL', 'elR', 'hipLX', 'hipRX', 'hipLZ', 'hipRZ', 'kneeL', 'kneeR', 'footL', 'footR'];
const zero = () => Object.fromEntries(KEYS.map(k => [k, 0]));

export class Player {
  constructor() {
    this.root = new THREE.Group();
    this.body = new THREE.Group(); this.root.add(this.body);
    const M = (o, P = THREE.MeshStandardMaterial) => new P(o);
    this.skin = M({ color: 0xe9b894, roughness: 0.55, sheen: 0.4, sheenColor: 0xff9e80, clearcoat: 0.08 }, THREE.MeshPhysicalMaterial);
    this.faceSkin = this.skin.clone(); this.baseFace = this.faceSkin.color.clone();
    const shirt = M({ color: 0x2f6eb5, roughness: 0.85 }), pants = M({ color: 0x27324a, roughness: 0.8 });
    const shoe = M({ color: 0x1d1d22, roughness: 0.35 }), sole = M({ color: 0xeeeeee, roughness: 0.6 });
    const hair = M({ color: 0x24170f, roughness: 0.55 }, THREE.MeshPhysicalMaterial);
    const white = M({ color: 0xffffff, roughness: 0.15 }), dark = M({ color: 0x1a1410, roughness: 0.1 });
    const add = (parent, geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m; };
    const grp = (parent, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
    const cap = (r, l) => new THREE.CapsuleGeometry(r, l, 6, 16);

    this.hips = grp(this.body, 0, 0.92, 0);
    add(this.hips, cap(0.135, 0.14), pants).rotation.z = Math.PI / 2;
    this.spine = grp(this.hips, 0, 0.04, 0);
    const torso = add(this.spine, cap(0.165, 0.28), shirt, 0, 0.25, 0); torso.scale.set(1.18, 1, 0.78);
    add(this.spine, new THREE.TorusGeometry(0.07, 0.018, 8, 20), shirt, 0, 0.47, 0).rotation.x = Math.PI / 2;
    // 셔츠 로고 (작은 똥 마크)
    const logo = add(this.spine, new THREE.CircleGeometry(0.045, 20), M({ color: 0xffd23a, roughness: 0.6 }), 0, 0.33, 0.131); logo.castShadow = false;
    this.neck = grp(this.spine, 0, 0.5, 0);
    add(this.neck, new THREE.CylinderGeometry(0.05, 0.055, 0.1, 12), this.skin, 0, 0.03, 0);
    this.head = grp(this.neck, 0, 0.15, 0.01);
    add(this.head, new THREE.SphereGeometry(0.12, 32, 24), this.faceSkin).scale.set(0.95, 1.08, 1);
    add(this.head, new THREE.SphereGeometry(0.129, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.42), hair, 0, 0.012, 0).rotation.x = 0.32;
    add(this.head, new THREE.SphereGeometry(0.127, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.62), hair, 0, 0.0, -0.004).rotation.x = -1.0;
    for (const s of [-1, 0, 1]) add(this.head, new THREE.SphereGeometry(0.045, 12, 8), hair, s * 0.045, 0.1, 0.075 - Math.abs(s) * 0.01).scale.set(1.1, 0.5, 0.8);
    for (const s of [-1, 1]) {
      add(this.head, new THREE.SphereGeometry(0.028, 12, 8), this.faceSkin, s * 0.118, 0, 0).scale.set(0.5, 1, 0.8);
      const eye = grp(this.head, s * 0.043, 0.018, 0.1);
      add(eye, new THREE.SphereGeometry(0.021, 16, 12), white).scale.set(1, 1, 0.6);
      add(eye, new THREE.SphereGeometry(0.012, 12, 8), dark, 0, 0, 0.012);
      (s < 0 ? (this.eyeR = eye) : (this.eyeL = eye));
      const brow = add(this.head, new THREE.BoxGeometry(0.045, 0.01, 0.01), hair, s * 0.045, 0.058, 0.108);
      (s < 0 ? (this.browR = brow) : (this.browL = brow));
    }
    add(this.head, new THREE.SphereGeometry(0.018, 12, 8), this.faceSkin, 0, -0.01, 0.122).scale.set(1, 0.9, 0.9);
    this.mouth = add(this.head, new THREE.TorusGeometry(0.024, 0.006, 8, 16, Math.PI), M({ color: 0x8a3a30, roughness: 0.5 }), 0, -0.05, 0.11);
    this.mouth.rotation.z = Math.PI;
    // 팔
    this.arm = {};
    for (const [s, k] of [[1, 'L'], [-1, 'R']]) {
      const sh = grp(this.spine, s * 0.215, 0.42, 0);
      add(sh, cap(0.052, 0.18), shirt, 0, -0.12, 0);
      const el = grp(sh, 0, -0.27, 0);
      add(el, cap(0.043, 0.17), this.skin, 0, -0.11, 0);
      const hand = grp(el, 0, -0.25, 0.005);
      add(hand, new THREE.SphereGeometry(0.048, 16, 12), this.skin).scale.set(0.75, 1, 0.55);
      this.arm[k] = { sh, el, hand };
    }
    // 다리
    this.leg = {};
    for (const [s, k] of [[1, 'L'], [-1, 'R']]) {
      const hip = grp(this.hips, s * 0.088, -0.02, 0);
      add(hip, cap(0.075, 0.3), pants, 0, -0.21, 0);
      const knee = grp(hip, 0, -0.44, 0);
      add(knee, cap(0.06, 0.3), pants, 0, -0.21, 0);
      const foot = grp(knee, 0, -0.44, 0);
      add(foot, new THREE.BoxGeometry(0.1, 0.07, 0.24), shoe, 0, 0.0, 0.045);
      add(foot, new THREE.BoxGeometry(0.104, 0.022, 0.25), sole, 0, -0.035, 0.045);
      this.leg[k] = { hip, knee, foot };
    }
    this.cur = zero(); this.mode = 'stand'; this.speed = 0; this.phase = 0; this.t = 0;
    this.red = 0; this.squint = 0; this.lastStep = 0;
    this.onStep = null;
  }
  setMode(m) { this.mode = m; }

  target(dt) {
    const p = zero(), t = this.t;
    const breath = Math.sin(t * 2.2) * 0.02;
    p.shLZ = 0.09; p.shRZ = -0.09; p.elL = p.elR = -0.12; p.spineX = breath;
    if (this.mode === 'stand' || this.mode === 'cheer') {
      const a = Math.min(1, this.speed / 2.4);
      if (a > 0.02) {
        this.phase += dt * (5 + this.speed * 2.2);
        const s = Math.sin(this.phase), c = Math.cos(this.phase);
        p.hipLX = -s * 0.55 * a; p.hipRX = s * 0.55 * a;
        p.kneeL = (0.15 + 0.75 * Math.max(0, c)) * a; p.kneeR = (0.15 + 0.75 * Math.max(0, -c)) * a;
        p.footL = -0.2 * a * Math.max(0, -s); p.footR = -0.2 * a * Math.max(0, s);
        p.shLX = s * 0.5 * a; p.shRX = -s * 0.5 * a; p.elL = p.elR = -0.35 * a - 0.1;
        p.rootY = -Math.abs(c) * 0.035 * a; p.spineX = 0.06 * a; p.spineZ = s * 0.03 * a; p.neckY = -s * 0.04 * a;
        const stepIdx = Math.floor((this.phase + Math.PI / 2) / Math.PI);
        if (stepIdx !== this.lastStep) { this.lastStep = stepIdx; this.onStep?.(a); }
      }
      if (this.mode === 'cheer') { const w = Math.sin(t * 12) * 0.2; p.shLZ = 2.5 + w; p.shRZ = -2.5 - w; p.elL = p.elR = -0.3; p.rootY = Math.abs(Math.sin(t * 7)) * 0.06; }
    } else if (this.mode === 'sit' || this.mode === 'strain' || this.mode === 'relief') {
      p.rootY = this.sitY ?? -0.42; p.hipLX = p.hipRX = -1.52; p.kneeL = p.kneeR = 1.5; p.hipLZ = 0.1; p.hipRZ = -0.1;
      p.shLX = p.shRX = -0.55; p.elL = p.elR = -1.0; p.spineX = 0.12 + breath;
      if (this.mode === 'strain') {
        const sh = Math.sin(t * 47) * 0.02 + Math.sin(t * 31) * 0.015;
        p.spineX = 0.42 + sh; p.neckX = 0.2; p.shLX = p.shRX = -1.05; p.elL = p.elR = -1.7; p.shLZ = 0.25; p.shRZ = -0.25; p.spineZ = sh;
      }
      if (this.mode === 'relief') { p.spineX = -0.12; p.neckX = -0.3; p.shLZ = 0.35; p.shRZ = -0.35; p.shLX = p.shRX = -0.3; p.elL = p.elR = -0.4; }
    } else if (this.mode === 'pull') {
      p.spineX = 1.2; p.hipLX = p.hipRX = -0.42; p.kneeL = p.kneeR = 0.55; p.footL = p.footR = -0.13; p.rootY = -0.12;
      p.shRX = -1.55 + Math.sin(t * 9) * 0.05; p.elR = -0.15; p.shLX = -0.95; p.elL = -0.6; p.neckX = -0.5;
    }
    return p;
  }

  update(dt) {
    this.t += dt;
    const tg = this.target(dt), k = 1 - Math.exp(-dt * (this.mode === 'stand' ? 14 : 7));
    for (const key of KEYS) this.cur[key] = lerp(this.cur[key], tg[key], k);
    const c = this.cur;
    this.body.position.y = c.rootY;
    this.spine.rotation.set(c.spineX, 0, c.spineZ);
    this.neck.rotation.set(c.neckX, c.neckY, 0);
    this.arm.L.sh.rotation.set(c.shLX, 0, c.shLZ); this.arm.R.sh.rotation.set(c.shRX, 0, c.shRZ);
    this.arm.L.el.rotation.x = c.elL; this.arm.R.el.rotation.x = c.elR;
    this.leg.L.hip.rotation.set(c.hipLX, 0, c.hipLZ); this.leg.R.hip.rotation.set(c.hipRX, 0, c.hipRZ);
    this.leg.L.knee.rotation.x = c.kneeL; this.leg.R.knee.rotation.x = c.kneeR;
    this.leg.L.foot.rotation.x = c.footL - c.hipLX - c.kneeL; this.leg.R.foot.rotation.x = c.footR - c.hipRX - c.kneeR;
    if (this.mode === 'sit' || this.mode === 'strain' || this.mode === 'relief') { this.leg.L.foot.rotation.x = 0.02; this.leg.R.foot.rotation.x = 0.02; }
    // 얼굴 표정
    const strain = this.mode === 'strain';
    this.red = lerp(this.red, strain ? 1 : 0, 1 - Math.exp(-dt * (strain ? 1.2 : 3)));
    this.squint = lerp(this.squint, strain ? 1 : this.mode === 'relief' ? 0.6 : 0, 1 - Math.exp(-dt * 8));
    this.faceSkin.color.copy(this.baseFace).lerp(new THREE.Color(0xd8402c), this.red * 0.75);
    const blink = (this.t % 3.7) < 0.12 ? 0.1 : 1;
    const ey = Math.min(blink, 1 - this.squint * 0.85);
    this.eyeL.scale.y = this.eyeR.scale.y = ey;
    this.browL.rotation.z = -this.squint * 0.4; this.browR.rotation.z = this.squint * 0.4;
    this.browL.position.y = this.browR.position.y = 0.058 - this.squint * 0.012;
    this.mouth.scale.set(1 + this.squint * 0.4, strain ? -0.6 : this.mode === 'relief' ? 1.4 : 1, 1);
    this.mouth.position.y = strain ? -0.058 : -0.05;
  }
  handWorld(v = new THREE.Vector3()) { return this.arm.R.hand.getWorldPosition(v); }
  headWorld(v = new THREE.Vector3()) { return this.head.getWorldPosition(v); }
}
