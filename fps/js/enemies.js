// DUSKLINE — 적: 드론 · 중장갑 드론 · 크롤러 + 플라즈마 탄
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { paint, ARENA } from './world.js';

const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3();
const TYPES = {
  drone: { hp: 60, r: 0.55, speed: 6.5, score: 100, scale: 1, eye: [4, 0.25, 0.15] },
  heavy: { hp: 340, r: 0.95, speed: 3.6, score: 400, scale: 1.75, eye: [4, 1.6, 0.2] },
  crawler: { hp: 90, r: 0.7, speed: 4.4, score: 120, scale: 1, eye: [4, 0.25, 0.15] },
};
const lerpAng = (a, b, t) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return a + d * t; };
function raySphere(o, d, c, r) {
  const ox = o.x - c.x, oy = o.y - c.y, oz = o.z - c.z;
  const b = ox * d.x + oy * d.y + oz * d.z, cc = ox * ox + oy * oy + oz * oz - r * r, disc = b * b - cc;
  if (disc < 0) return -1;
  const s = Math.sqrt(disc); let t = -b - s; if (t < 0) t = -b + s;
  return t;
}

export class Enemies {
  constructor(scene, world, fx, sfx) {
    this.scene = scene; this.world = world; this.fx = fx; this.sfx = sfx;
    this.list = []; this.flowT = 0; this.nearDrone = 99;
    this._assets(); this._bolts();
  }
  _assets() {
    const C = h => new THREE.Color(h), body = C(0x3a3f47), acc = C(0xd06a1c), dark = C(0x16181b);
    const P = paint;
    const d = [
      P(new THREE.SphereGeometry(0.42, 20, 12).scale(1, 0.6, 1.12), body),
      P(new THREE.TorusGeometry(0.47, 0.045, 6, 28).rotateX(Math.PI / 2), acc),
      P(new THREE.BoxGeometry(1.5, 0.05, 0.09).rotateY(Math.PI / 4), dark),
      P(new THREE.BoxGeometry(1.5, 0.05, 0.09).rotateY(-Math.PI / 4), dark),
      P(new THREE.CylinderGeometry(0.035, 0.035, 0.32, 8).rotateX(Math.PI / 2).translate(0, -0.17, -0.34), dark),
      P(new THREE.BoxGeometry(0.04, 0.22, 0.3).translate(0, 0.24, 0.22), acc),
      P(new THREE.SphereGeometry(0.17, 14, 8).scale(1, 0.9, 0.5).translate(0, 0.02, -0.4), dark),
    ];
    const rot = [];
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      d.push(P(new THREE.CylinderGeometry(0.1, 0.12, 0.09, 12).translate(sx * 0.53, 0.01, sz * 0.53), dark));
      rot.push(new THREE.CircleGeometry(0.27, 18).rotateX(-Math.PI / 2).translate(sx * 0.53, 0.07, sz * 0.53));
    }
    this.gDrone = mergeGeometries(d); this.gRotor = mergeGeometries(rot);
    this.gEye = new THREE.SphereGeometry(0.11, 12, 8);
    const c = [
      P(new THREE.SphereGeometry(0.5, 16, 10).scale(0.9, 0.5, 1.25), body),
      P(new THREE.BoxGeometry(0.66, 0.12, 0.9).translate(0, 0.22, 0.05), acc),
      P(new THREE.BoxGeometry(0.4, 0.28, 0.34).translate(0, 0.05, -0.66), body),
      P(new THREE.BoxGeometry(0.05, 0.05, 0.22).rotateY(0.3).translate(0.12, -0.08, -0.86), dark),
      P(new THREE.BoxGeometry(0.05, 0.05, 0.22).rotateY(-0.3).translate(-0.12, -0.08, -0.86), dark),
      P(new THREE.CylinderGeometry(0.04, 0.04, 0.4, 6).rotateX(0.5).translate(0, 0.32, 0.4), dark),
    ];
    this.gCrawler = mergeGeometries(c);
    this.gUpper = new THREE.BoxGeometry(0.55, 0.09, 0.09).translate(0.275, 0, 0);
    this.gLower = new THREE.BoxGeometry(0.07, 1.0, 0.07).translate(0, -0.5, 0);
    this.mBody = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.7, roughness: 0.35 });
    this.mEye = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.mRotor = new THREE.MeshBasicMaterial({ color: 0x9aa0a8, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide });
    this.mLeg = new THREE.MeshStandardMaterial({ color: 0x2a2c30, metalness: 0.8, roughness: 0.4 });
  }
  _bolts() {
    const g = new THREE.SphereGeometry(0.09, 8, 6).scale(1, 1, 5);
    const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 1.8, 0.5), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false });
    this.bolts = [];
    for (let i = 0; i < 30; i++) {
      const mesh = new THREE.Mesh(g, m); mesh.visible = false; this.scene.add(mesh);
      this.bolts.push({ m: mesh, pos: new THREE.Vector3(), vel: new THREE.Vector3(), from: new THREE.Vector3(), life: 0, dmg: 0, on: false });
    }
  }
  reset() {
    for (const e of this.list) this._remove(e);
    this.list.length = 0;
    for (const b of this.bolts) { b.on = false; b.m.visible = false; }
  }
  _remove(e) { this.scene.remove(e.g); e.mat.dispose(); e.eyeMat.dispose(); }

  spawn(type, wave) {
    const T = TYPES[type], hp = T.hp * (1 + wave * 0.04);
    const e = {
      type, T, hp, max: hp, dying: false, dieT: 0, pos: new THREE.Vector3(), vel: new THREE.Vector3(),
      fireCd: 1.5 + Math.random() * 2, charge: -1, burst: 0, burstT: 0, flash: 0, seed: Math.random() * 100,
      strafe: Math.random() < 0.5 ? 1 : -1, atkCd: 0.5, walk: 0, lunge: 0, yaw: 0, entering: type !== 'crawler',
    };
    const g = e.g = new THREE.Group();
    e.mat = this.mBody.clone(); e.eyeMat = this.mEye.clone();
    e.eyeBase = new THREE.Color(...T.eye); e.eyeMat.color.copy(e.eyeBase);
    if (type === 'heavy') e.mat.color.setRGB(1.25, 1.05, 0.8);
    const add = (geo, mat, shadow = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = shadow; g.add(m); return m; };
    if (type === 'crawler') {
      add(this.gCrawler, e.mat);
      e.eye = add(this.gEye, e.eyeMat, false); e.eye.position.set(0, 0.08, -0.84); e.eye.scale.setScalar(0.8);
      e.legs = [];
      for (const [sx, sz, ph] of [[1, -0.4, 0], [-1, -0.4, Math.PI], [1, 0.4, Math.PI], [-1, 0.4, 0]]) {
        const hip = new THREE.Group(); hip.position.set(sx * 0.36, 0, sz); hip.scale.x = sx; g.add(hip);
        const up = new THREE.Mesh(this.gUpper, this.mLeg); up.castShadow = true; hip.add(up);
        const lo = new THREE.Mesh(this.gLower, this.mLeg); lo.castShadow = true; lo.position.x = 0.55; up.add(lo);
        e.legs.push({ hip, up, lo, ph });
      }
      const sx = Math.random() < 0.5 ? -1 : 1;
      e.pos.set(sx * (ARENA - 1.5), 0, (Math.random() - 0.5) * 4); e.yaw = sx > 0 ? -Math.PI / 2 : Math.PI / 2;
      this.fx.dust(e.pos, 10); this.sfx.servo(e.pos);
    } else {
      add(this.gDrone, e.mat);
      e.eye = add(this.gEye, e.eyeMat, false); e.eye.position.set(0, 0.02, -0.45);
      add(this.gRotor, this.mRotor, false);
      g.scale.setScalar(T.scale);
      const a = Math.random() * Math.PI * 2;
      e.pos.set(Math.cos(a) * 48, 15 + Math.random() * 5, Math.sin(a) * 48);
    }
    g.position.copy(e.pos);
    this.scene.add(g); this.list.push(e);
    return e;
  }

  update(dt, pl, time, wave) {
    const head = v3.set(pl.pos.x, pl.pos.y + 1.45, pl.pos.z);
    const diff = Math.min(1, wave / 12);
    this.flowT -= dt;
    if (this.flowT <= 0) { this.world.flow(pl.pos.x, pl.pos.z); this.flowT = 0.3; }
    this.nearDrone = 99;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const e = this.list[i];
      if (e.dying) { if (this._fall(e, dt)) { this._remove(e); this.list.splice(i, 1); } continue; }
      if (e.type === 'crawler') this._crawler(e, dt, pl, diff);
      else { this._drone(e, dt, pl, head, time, diff); this.nearDrone = Math.min(this.nearDrone, e.pos.distanceTo(head)); }
      e.flash = Math.max(0, e.flash - dt * 8);
      e.mat.emissive.setScalar(e.flash * 0.7);
      e.eyeMat.color.copy(e.eyeBase).multiplyScalar(1 + (e.charge >= 0 ? e.charge * 9 : 0) + (e.burst ? 4 : 0));
    }
    this._updateBolts(dt, pl);
  }

  _drone(e, dt, pl, head, time, diff) {
    const p = e.pos, T = e.T, heavy = e.type === 'heavy';
    v1.subVectors(head, p); const dist = v1.length() || 1; v1.divideScalar(dist);
    const want = heavy ? 15 : 9 + (e.seed % 5);
    const radial = dist > want + 2 ? 1 : dist < want - 2 ? -0.8 : 0;
    if (Math.random() < dt * 0.3) e.strafe *= -1;
    const hl = Math.hypot(v1.x, v1.z) || 1, tgx = -v1.z / hl * e.strafe, tgz = v1.x / hl * e.strafe;
    let tx = (v1.x * radial + tgx * 0.55) * T.speed, tz = (v1.z * radial + tgz * 0.55) * T.speed;
    let ty = Math.max(this.world.topAt(p.x, p.z) + 2.2 * T.scale, pl.pos.y + 3.2 + Math.sin(time * 0.8 + e.seed) * 1.3);
    if (e.entering) {
      const l = Math.hypot(p.x, p.z) || 1; tx = -p.x / l * T.speed * 1.3; tz = -p.z / l * T.speed * 1.3; ty = Math.max(ty, 9);
      if (Math.abs(p.x) < ARENA - 3 && Math.abs(p.z) < ARENA - 3) e.entering = false;
    }
    for (const o of this.list) {
      if (o === e || o.type === 'crawler' || o.dying) continue;
      const dx = p.x - o.pos.x, dy = p.y - o.pos.y, dz = p.z - o.pos.z, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < 9 && d2 > 1e-4) { const d = Math.sqrt(d2), k = (3 - d) / d * 2.5; tx += dx * k; ty += dy * k * 0.3; tz += dz * k; }
    }
    const k = 1 - Math.exp(-dt * 2.2);
    e.vel.x += (tx - e.vel.x) * k; e.vel.y += ((ty - p.y) * 1.6 - e.vel.y) * k; e.vel.z += (tz - e.vel.z) * k;
    p.addScaledVector(e.vel, dt);
    if (!e.entering) {
      this.world.pushSphere(p, T.r * T.scale * 0.9);
      p.x = Math.max(-ARENA + 1, Math.min(ARENA - 1, p.x)); p.z = Math.max(-ARENA + 1, Math.min(ARENA - 1, p.z));
    }
    e.yaw = lerpAng(e.yaw, Math.atan2(-v1.x, -v1.z), 1 - Math.exp(-dt * 6));
    const fx = -Math.sin(e.yaw), fz = -Math.cos(e.yaw);
    const fwd = e.vel.x * fx + e.vel.z * fz, side = e.vel.x * -fz + e.vel.z * fx;
    e.g.position.set(p.x, p.y + Math.sin(time * 5 + e.seed) * 0.04, p.z);
    e.g.rotation.set(Math.asin(Math.max(-1, Math.min(1, v1.y))) * 0.7 - fwd * 0.03, e.yaw, -side * 0.05, 'YXZ');
    if (e.entering) return;
    if (e.burst > 0) {
      e.burstT -= dt;
      if (e.burstT <= 0) {
        this._fire(e, head, pl, dist, diff); e.burst--; e.burstT = 0.16;
        if (!e.burst) e.fireCd = (heavy ? 2.8 : 2.1 + Math.random() * 1.5) * (1 - diff * 0.45);
      }
    } else if (e.charge >= 0) {
      e.charge += dt;
      if (e.charge >= 0.55) { e.charge = -1; e.burst = heavy ? 3 : 1; e.burstT = 0; }
    } else if ((e.fireCd -= dt) <= 0) {
      if (dist < 40 && !this.world.raycast(p, v1, dist - 0.6, true)) { e.charge = 0; this.sfx.charge(p); }
      else e.fireCd = 0.4;
    }
  }
  _fire(e, head, pl, dist, diff) {
    const sp = e.type === 'heavy' ? 24 : 21, s = e.T.scale;
    const muz = v2.set(0, -0.17 * s, -0.55 * s).applyQuaternion(e.g.quaternion).add(e.pos);
    const tt = dist / sp, acc = 0.9 - diff * 0.45;
    const aim = new THREE.Vector3(
      head.x + pl.vel.x * tt * 0.75 + (Math.random() - 0.5) * acc * 2,
      head.y - 0.15 + (Math.random() - 0.5) * acc,
      head.z + pl.vel.z * tt * 0.75 + (Math.random() - 0.5) * acc * 2);
    const b = this.bolts.find(x => !x.on); if (!b) return;
    b.on = true; b.life = 4; b.dmg = e.type === 'heavy' ? 11 : 12;
    b.pos.copy(muz); b.from.copy(e.pos); b.vel.subVectors(aim, muz).normalize().multiplyScalar(sp);
    b.m.visible = true; b.m.position.copy(muz); b.m.lookAt(aim);
    this.fx.flashAt(muz, 0.6); this.sfx.boltFire(muz);
  }
  _updateBolts(dt, pl) {
    for (const b of this.bolts) {
      if (!b.on) continue;
      b.life -= dt;
      const len = b.vel.length() * dt; v1.copy(b.vel).normalize();
      const h = this.world.raycast(b.pos, v1, len, true);
      let done = b.life <= 0;
      for (let s = 0.5; s <= 1 && !done; s += 0.5) {
        v2.copy(b.pos).addScaledVector(b.vel, dt * s);
        const cy = Math.max(pl.pos.y + 0.25, Math.min(pl.pos.y + 1.6, v2.y));
        const dx = v2.x - pl.pos.x, dy = v2.y - cy, dz = v2.z - pl.pos.z;
        if (dx * dx + dy * dy + dz * dz < 0.25) { this.onHitPlayer?.(b.dmg, b.from); this.fx.sparks(v2, 8, null, [3, 1, 0.4], 4); done = true; }
      }
      if (!done && h) {
        v2.copy(b.pos).addScaledVector(v1, h.t);
        this.fx.sparks(v2, 10, h.n, [3, 1.1, 0.4], 5); this.fx.flashAt(v2, 0.5); this.sfx.boltHit(v2); done = true;
      }
      if (done) { b.on = false; b.m.visible = false; continue; }
      b.pos.addScaledVector(b.vel, dt); b.m.position.copy(b.pos);
      this.fx.trail(b.pos);
    }
  }

  _crawler(e, dt, pl, diff) {
    const p = e.pos, dx = pl.pos.x - p.x, dz = pl.pos.z - p.z, d = Math.hypot(dx, dz) || 1, dy = pl.pos.y - p.y;
    const sp = e.T.speed * (1 + diff * 0.2);
    let tx = 0, tz = 0, face = null;
    e.atkCd -= dt;
    if (d < 1.8 && Math.abs(dy) < 1.4) {
      face = Math.atan2(-dx, -dz);
      if (e.atkCd <= 0) { e.atkCd = 1.15; e.lunge = 1; this.onHitPlayer?.(18, p); this.sfx.claw(p); }
    } else {
      const f = d < 3 ? null : this.world.flowDir(p.x, p.z);
      if (f) { tx = f[0] * sp; tz = f[1] * sp; } else { tx = dx / d * sp; tz = dz / d * sp; }
    }
    for (const o of this.list) {
      if (o === e || o.type !== 'crawler') continue;
      const ox = p.x - o.pos.x, oz = p.z - o.pos.z, d2 = ox * ox + oz * oz;
      if (d2 < 1.44 && d2 > 1e-4) { const q = Math.sqrt(d2), k = (1.2 - q) / q * 4; tx += ox * k; tz += oz * k; }
    }
    const k = 1 - Math.exp(-dt * 6);
    e.vel.x += (tx - e.vel.x) * k; e.vel.z += (tz - e.vel.z) * k;
    p.x += e.vel.x * dt; p.z += e.vel.z * dt;
    this.world.pushCircle(p, 0.45, 0.1, 1.1);
    p.x = Math.max(-ARENA + 0.6, Math.min(ARENA - 0.6, p.x)); p.z = Math.max(-ARENA + 0.6, Math.min(ARENA - 0.6, p.z));
    const v = Math.hypot(e.vel.x, e.vel.z);
    const target = face ?? (v > 0.3 ? Math.atan2(-e.vel.x, -e.vel.z) : e.yaw);
    e.yaw = lerpAng(e.yaw, target, 1 - Math.exp(-dt * 8));
    const w0 = e.walk; e.walk += v * dt * 3.4;
    if (Math.floor(w0 / Math.PI) !== Math.floor(e.walk / Math.PI) && Math.random() < 0.5) this.sfx.clack(p);
    for (const L of e.legs) {
      const ph = e.walk + L.ph;
      L.hip.rotation.y = Math.sin(ph) * 0.4;
      L.up.rotation.z = 0.5 + Math.max(0, Math.cos(ph)) * 0.35 * Math.min(1, v);
      L.lo.rotation.z = -L.up.rotation.z * 0.7;
    }
    e.lunge = Math.max(0, e.lunge - dt * 4);
    const ln = Math.sin(e.lunge * Math.PI) * 0.35;
    e.g.position.set(p.x - Math.sin(e.yaw) * ln, 0.74 + Math.abs(Math.sin(e.walk)) * 0.04, p.z - Math.cos(e.yaw) * ln);
    e.g.rotation.set(-ln * 0.4, e.yaw, Math.sin(e.walk) * 0.03, 'YXZ');
  }

  _fall(e, dt) {
    e.dieT += dt;
    if (e.type === 'crawler') { this._explode(e); return true; }
    e.vel.y -= 14 * dt; e.pos.addScaledVector(e.vel, dt);
    e.g.position.copy(e.pos); e.g.rotation.x += dt * 2.5; e.g.rotation.z += dt * 5 * (e.seed > 50 ? 1 : -1);
    if (Math.random() < 0.7) this.fx.smokeAt(e.pos, 0.6);
    const floor = this.world.groundAt(e.pos.x, e.pos.z, 0.3, e.pos.y + 0.5);
    if (e.pos.y <= floor + 0.3 * e.T.scale || e.dieT > 3) { e.pos.y = Math.max(e.pos.y, floor + 0.3); this._explode(e); return true; }
    return false;
  }
  _explode(e) {
    const s = e.type === 'heavy' ? 1.7 : e.type === 'crawler' ? 0.9 : 1;
    this.fx.explosion(e.pos, s); this.sfx.explosion(e.pos, s);
    this.onExplode?.(e);
  }

  raycast(o, d, max) {
    let best = max, hit = null;
    for (const e of this.list) {
      if (e.dying) continue;
      const s = e.T.scale;
      const tb = raySphere(o, d, e.g.position, e.T.r * s);
      e.g.updateMatrixWorld(); e.eye.getWorldPosition(v2);
      const te = raySphere(o, d, v2, 0.17 * s);
      if (te > 0 && te < best && (tb < 0 || te <= tb + 0.3)) { best = te; hit = { e, t: te, crit: true }; }
      else if (tb > 0 && tb < best) { best = tb; hit = { e, t: tb, crit: false }; }
    }
    return hit;
  }
  damage(e, n, crit, dir) {
    e.hp -= n; e.flash = 1;
    if (dir && e.type !== 'crawler') e.vel.addScaledVector(dir, e.type === 'heavy' ? 0.4 : 1.3);
    if (e.hp > 0) return false;
    e.dying = true; e.charge = -1; e.burst = 0;
    e.eyeMat.color.setScalar(0.05);
    if (e.type !== 'crawler') e.vel.y = Math.max(e.vel.y, 1.5);
    this.onKill?.(e, crit);
    return true;
  }
}
