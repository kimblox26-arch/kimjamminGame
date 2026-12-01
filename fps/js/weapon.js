// DUSKLINE — 1인칭 소총: 뷰모델 · 사격 · 반동 · 조준 · 재장전
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { glowTexture } from './world.js';

const V = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
const ease = t => t * t * (3 - 2 * t);
export const MAG = 30, MAX_RES = 300, RELOAD = 1.8, RPM_DT = 0.092, DMG = 24;

function starTexture() {
  const s = 128, c = document.createElement('canvas'); c.width = c.height = s;
  const x = c.getContext('2d'); x.translate(s / 2, s / 2);
  const g = x.createRadialGradient(0, 0, 0, 0, 0, s / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.2, 'rgba(255,220,160,0.8)'); g.addColorStop(1, 'rgba(255,140,40,0)');
  x.fillStyle = g;
  for (let i = 0; i < 7; i++) {
    x.rotate(Math.PI * 2 / 7); x.beginPath();
    x.moveTo(-s * 0.06, 0); x.lineTo(0, -s * (0.32 + (i % 2) * 0.16)); x.lineTo(s * 0.06, 0); x.fill();
  }
  x.beginPath(); x.arc(0, 0, s * 0.16, 0, 7); x.fill();
  return new THREE.CanvasTexture(c);
}

export class Weapon {
  constructor(vmScene, sfx) {
    this.sfx = sfx;
    this.g = new THREE.Group(); vmScene.add(this.g);
    this.hip = new THREE.Vector3(0.16, -0.185, -0.42);
    this.adsP = new THREE.Vector3(0, -0.0755, -0.235);
    this.muzzle = new THREE.Vector3(0, 0.012, -0.6);
    this._build(vmScene);
    this.reset();
  }
  _build(vmScene) {
    const M = (c, r, m) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
    const mats = { poly: M(0x24272c, 0.55, 0.15), metal: M(0x3c4046, 0.32, 0.9), tan: M(0x8b7b5a, 0.7, 0.05), sleeve: M(0x2b3124, 1, 0), glove: M(0x1d1e1f, 0.75, 0.05) };
    const parts = { poly: [], metal: [], tan: [], sleeve: [], glove: [] };
    const B = (k, w, h, d, x, y, z, rx = 0) => { const g = new THREE.BoxGeometry(w, h, d); if (rx) g.rotateX(rx); g.translate(x, y, z); parts[k].push(g); };
    const C = (k, r, len, x, y, z, seg = 12) => { const g = new THREE.CylinderGeometry(r, r, len, seg); g.rotateX(Math.PI / 2); g.translate(x, y, z); parts[k].push(g); };
    const arm = (k, a, b, r) => {
      const d = b.clone().sub(a), g = new THREE.CapsuleGeometry(r, d.length(), 4, 10);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Y, d.clone().normalize()));
      g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); parts[k].push(g);
    };
    B('poly', 0.052, 0.062, 0.32, 0, 0, -0.02);                // 리시버
    B('metal', 0.03, 0.014, 0.36, 0, 0.038, -0.06);            // 상부 레일
    for (let i = 0; i < 9; i++) B('metal', 0.032, 0.004, 0.01, 0, 0.046, -0.2 + i * 0.035);
    B('tan', 0.058, 0.062, 0.24, 0, 0.004, -0.29);              // 핸드가드
    for (let i = 0; i < 4; i++) B('poly', 0.06, 0.008, 0.03, 0, 0.004 + (i % 2 ? 0.02 : -0.02), -0.22 - i * 0.045);
    B('poly', 0.03, 0.085, 0.035, 0, -0.07, -0.3);              // 수직 손잡이
    C('metal', 0.011, 0.14, 0, 0.012, -0.47);                   // 총열
    C('metal', 0.018, 0.06, 0, 0.012, -0.55, 8);                // 소염기
    B('poly', 0.036, 0.11, 0.05, 0, -0.075, 0.075, -0.32);      // 손잡이
    B('poly', 0.042, 0.06, 0.2, 0, -0.012, 0.23);               // 개머리
    B('poly', 0.046, 0.1, 0.03, 0, -0.025, 0.335);
    B('metal', 0.012, 0.02, 0.05, 0.032, 0.012, 0.03);          // 장전 손잡이
    B('metal', 0.006, 0.03, 0.04, -0.028, -0.005, 0.0);         // 탄창 멈치
    B('metal', 0.028, 0.016, 0.05, 0, 0.052, -0.06);            // 사이트 마운트
    for (const z of [-0.0275, -0.0925]) { const t = new THREE.TorusGeometry(0.021, 0.004, 6, 20); t.translate(0, 0.0755, z); parts.metal.push(t); }
    arm('sleeve', new THREE.Vector3(0.02, -0.1, 0.11), new THREE.Vector3(0.21, -0.42, 0.42), 0.044);
    B('glove', 0.056, 0.075, 0.07, 0.006, -0.075, 0.07, -0.32);
    arm('sleeve', new THREE.Vector3(-0.012, -0.075, -0.29), new THREE.Vector3(-0.24, -0.4, -0.02), 0.042);
    B('glove', 0.062, 0.06, 0.08, -0.006, -0.07, -0.3);
    B('glove', 0.02, 0.03, 0.07, 0.03, -0.03, -0.3);            // 엄지
    for (const k in parts) this.g.add(new THREE.Mesh(mergeGeometries(parts[k]), mats[k]));
    // 도트 사이트 튜브 (안쪽도 보이게)
    const tm = mats.metal.clone(); tm.side = THREE.DoubleSide;
    const tube = new THREE.CylinderGeometry(0.021, 0.021, 0.065, 20, 1, true); tube.rotateX(Math.PI / 2); tube.translate(0, 0.0755, -0.06);
    this.g.add(new THREE.Mesh(tube, tm));
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.0016, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(8, 0.4, 0.25) }));
    dot.position.set(0, 0.0755, -0.08); this.g.add(dot);
    const glass = new THREE.Mesh(new THREE.CircleGeometry(0.02, 20), new THREE.MeshBasicMaterial({ color: 0x7fc8ff, transparent: true, opacity: 0.12, depthWrite: false }));
    glass.position.set(0, 0.0755, -0.092); this.g.add(glass);
    // 탄창
    const mg = new THREE.BoxGeometry(0.03, 0.15, 0.065); mg.rotateX(0.22);
    const base = new THREE.BoxGeometry(0.036, 0.012, 0.075); base.translate(0, -0.075, 0); base.rotateX(0.22);
    this.magM = new THREE.Mesh(mergeGeometries([mg, base]), mats.poly);
    this.magY = -0.1; this.magM.position.set(0, this.magY, -0.085); this.g.add(this.magM);
    // 총구 화염
    const fm = new THREE.MeshBasicMaterial({ map: starTexture(), color: new THREE.Color(5, 3, 1.4), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    const fg = [new THREE.PlaneGeometry(0.17, 0.17)];
    for (const r of [0, Math.PI / 2]) { const p = new THREE.PlaneGeometry(0.09, 0.22); p.rotateX(Math.PI / 2); p.rotateZ(r); p.translate(0, 0, -0.08); fg.push(p); }
    this.flash = new THREE.Mesh(mergeGeometries(fg), fm);
    this.flash.position.copy(this.muzzle); this.g.add(this.flash);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(64), color: new THREE.Color(2.5, 1.4, 0.6), blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.scale.setScalar(0.35); this.flash.add(glow);
    this.light = new THREE.PointLight(0xffaa55, 0, 1.5, 2); this.light.position.set(0, 0.02, -0.5); this.g.add(this.light);
  }
  reset() {
    this.mag = MAG; this.reserve = 210; this.cd = 0; this.reloadT = -1; this.adsT = 0; this.sprT = 0;
    this.bloom = 0; this.kick = 0; this.kickR = 0; this.swX = 0; this.swY = 0; this.flashT = 0; this.shots = 0; this.hits = 0;
    this.magM.position.y = this.magY; this.flash.visible = false;
  }
  startReload() {
    if (this.reloadT >= 0 || this.mag >= MAG || this.reserve <= 0) return;
    this.reloadT = 0; this.sfx.magOut();
  }
  spread(pl) {
    const a = this.adsT;
    return 0.026 * (1 - a) + 0.0025 * a + pl.moving * 0.022 * (1 - a * 0.7) + (pl.onGround ? 0 : 0.04) + this.bloom;
  }
  update(dt, inp, pl, cam, time) {
    const shots = [];
    const wantAds = inp.ads && this.reloadT < 0 && !pl.sprinting;
    this.adsT = Math.max(0, Math.min(1, this.adsT + (wantAds ? dt : -dt) / 0.16));
    this.sprT = Math.max(0, Math.min(1, this.sprT + (pl.sprinting ? dt : -dt) / 0.2));
    this.cd -= dt;
    if (inp.takeReload()) this.startReload();
    if (this.reloadT >= 0) {
      const t0 = this.reloadT, t = this.reloadT += dt;
      if (t0 < 1.0 && t >= 1.0) this.sfx.magIn();
      if (t0 < 1.5 && t >= 1.5) this.sfx.bolt();
      if (t >= RELOAD) { const n = Math.min(MAG - this.mag, this.reserve); this.mag += n; this.reserve -= n; this.reloadT = -1; }
    }
    if (inp.fire && this.reloadT < 0 && this.sprT < 0.3) {
      if (this.mag <= 0) {
        if (this.reserve > 0) this.startReload();
        else if (this.cd <= 0) { this.sfx.empty(); this.cd = 0.25; }
      } else while (this.cd <= 0 && this.mag > 0) { this.cd += RPM_DT; this._shoot(shots, pl, cam); }
    }
    if (this.cd < 0) this.cd = 0;
    this.bloom = Math.max(0, this.bloom - dt * 0.1);
    this._animate(dt, pl, time);
    return shots;
  }
  _shoot(shots, pl, cam) {
    this.mag--; this.shots++;
    const s = this.spread(pl), r = Math.sqrt(Math.random()) * s, th = Math.random() * Math.PI * 2;
    const e = cam.matrixWorld.elements, a = Math.cos(th) * r, b = Math.sin(th) * r;
    shots.push(new THREE.Vector3(-e[8] + e[0] * a + e[4] * b, -e[9] + e[1] * a + e[5] * b, -e[10] + e[2] * a + e[6] * b).normalize());
    const ad = this.adsT;
    this.bloom = Math.min(0.03, this.bloom + 0.0045 * (1 - ad * 0.6));
    const kick = 0.011 * (1 - ad * 0.35);
    pl.pitch += kick * 0.55; pl.recoil += kick * 0.6; pl.yaw += (Math.random() - 0.5) * 0.006;
    this.kick += 0.028 * (1 - ad * 0.55); this.kickR += 0.07 * (1 - ad * 0.6);
    this.flashT = 0.045;
    this.sfx.shot();
  }
  _animate(dt, pl, time) {
    const a = ease(this.adsT), sp = ease(this.sprT), na = 1 - a * 0.8;
    this.kick *= Math.exp(-dt * 16); this.kickR *= Math.exp(-dt * 12);
    const f = 1 - Math.exp(-dt * 10);
    this.swX += (Math.max(-0.03, Math.min(0.03, pl.dlx * 0.9)) - this.swX) * f;
    this.swY += (Math.max(-0.03, Math.min(0.03, -pl.dly * 0.9)) - this.swY) * f;
    const P = V.copy(this.hip).lerp(this.adsP, a), bob = pl.moving * (1 - a * 0.85);
    P.x += Math.cos(pl.bob) * 0.011 * bob - this.swX * na - sp * 0.04;
    P.y += -Math.abs(Math.sin(pl.bob)) * 0.012 * bob - this.swY * na + Math.sin(time * 1.6) * 0.0025 * (1 - a) - sp * 0.03;
    P.z += this.kick;
    let rx = this.kickR - sp * 0.3, ry = sp * 0.7 + this.swX * 1.5 * na, rz = sp * 0.25 + this.swX * 2 * na;
    if (this.reloadT >= 0) {
      const t = this.reloadT / RELOAD, k = ease(Math.min(1, Math.min(t, 1 - t) * 5));
      rx -= 0.45 * k; rz += 0.5 * k; P.y -= 0.05 * k; P.x -= 0.03 * k;
      const m = t < 0.12 ? 0 : t < 0.32 ? (t - 0.12) / 0.2 : t < 0.48 ? 1 : t < 0.56 ? 1 - (t - 0.48) / 0.08 : 0;
      this.magM.position.y = this.magY - ease(m) * 0.28;
    } else this.magM.position.y = this.magY;
    this.g.position.copy(P); this.g.rotation.set(rx, ry, rz);
    this.flashT -= dt;
    const on = this.flashT > 0;
    this.flash.visible = on; this.light.intensity = on ? 0.5 : 0;
    if (on) { this.flash.rotation.z = Math.random() * 6.28; this.flash.scale.setScalar(0.8 + Math.random() * 0.5); }
  }
  muzzleWorld(cam, out) {
    this.g.updateMatrix();
    return out.copy(this.muzzle).applyMatrix4(this.g.matrix).applyMatrix4(cam.matrixWorld);
  }
}
