// 시각 효과: 불꽃/먼지 입자, 인스턴스 파편 암석, 섬광, 충격파, 궤적
import * as THREE from 'three';
import { makePointsMaterial, makeRingMaterial, makeShellMaterial, makeTrailMaterial, addHeat, glowTexture } from './shaders.js';

const _v = new THREE.Vector3();

// 중력원 목록에서 가속도 + 충돌 검사 (충돌 시 해당 천체 반환)
function gravAt(x, y, z, srcs, G, out) {
  let ax = 0, ay = 0, az = 0, hit = null;
  for (const s of srcs) {
    const dx = s.pos.x - x, dy = s.pos.y - y, dz = s.pos.z - z;
    const r2 = dx * dx + dy * dy + dz * dz;
    const cr = s.cr;
    if (r2 < cr * cr) hit = s;
    const inv = G * s.mass / ((r2 + 0.25) * Math.sqrt(r2 + 0.25));
    ax += dx * inv; ay += dy * inv; az += dz * inv;
  }
  out[0] = ax; out[1] = ay; out[2] = az;
  return hit;
}
const _acc = [0, 0, 0];

// 입자 플래그
export const P_GRAV = 1, P_DRAG = 2, P_HOT = 4, P_COLLIDE = 8, P_GROW = 16;

export class Particles {
  constructor(scene, cap, additive) {
    this.cap = cap; this.n = 0;
    this.pos = new Float32Array(cap * 3); this.col = new Float32Array(cap * 4); this.size = new Float32Array(cap);
    this.vel = new Float32Array(cap * 3); this.life = new Float32Array(cap); this.max = new Float32Array(cap);
    this.base = new Float32Array(cap * 4); this.s0 = new Float32Array(cap); this.flags = new Uint8Array(cap);
    const g = new THREE.BufferGeometry();
    this.aPos = new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage);
    this.aCol = new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage);
    this.aSize = new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.aPos); g.setAttribute('aColor', this.aCol); g.setAttribute('aSize', this.aSize);
    this.mat = makePointsMaterial(additive);
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = additive ? 3 : 2;
    scene.add(this.points);
  }
  emit(p, v, life, size, r, g, b, a, flags) {
    if (this.n >= this.cap) return;
    const i = this.n++, i3 = i * 3, i4 = i * 4;
    this.pos[i3] = p.x; this.pos[i3 + 1] = p.y; this.pos[i3 + 2] = p.z;
    this.vel[i3] = v.x; this.vel[i3 + 1] = v.y; this.vel[i3 + 2] = v.z;
    this.life[i] = 0; this.max[i] = life; this.s0[i] = size; this.size[i] = size;
    this.base[i4] = r; this.base[i4 + 1] = g; this.base[i4 + 2] = b; this.base[i4 + 3] = a;
    this.flags[i] = flags;
  }
  kill(i) {
    const j = --this.n;
    if (i === j) return;
    const i3 = i * 3, j3 = j * 3, i4 = i * 4, j4 = j * 4;
    for (let k = 0; k < 3; k++) { this.pos[i3 + k] = this.pos[j3 + k]; this.vel[i3 + k] = this.vel[j3 + k]; }
    for (let k = 0; k < 4; k++) { this.base[i4 + k] = this.base[j4 + k]; this.col[i4 + k] = this.col[j4 + k]; }
    this.life[i] = this.life[j]; this.max[i] = this.max[j]; this.s0[i] = this.s0[j]; this.flags[i] = this.flags[j]; this.size[i] = this.size[j];
  }
  update(dt, srcs, G) {
    for (let i = 0; i < this.n; i++) {
      this.life[i] += dt;
      const t = this.life[i] / this.max[i];
      if (t >= 1) { this.kill(i); i--; continue; }
      const f = this.flags[i], i3 = i * 3, i4 = i * 4;
      if (f & (P_GRAV | P_COLLIDE)) {
        const hit = gravAt(this.pos[i3], this.pos[i3 + 1], this.pos[i3 + 2], srcs, G, _acc);
        if ((f & P_COLLIDE) && hit) { if (hit.onAbsorb) hit.onAbsorb(); this.kill(i); i--; continue; }
        if (f & P_GRAV) { this.vel[i3] += _acc[0] * dt; this.vel[i3 + 1] += _acc[1] * dt; this.vel[i3 + 2] += _acc[2] * dt; }
      }
      if (f & P_DRAG) { const d = Math.exp(-dt * 1.2); this.vel[i3] *= d; this.vel[i3 + 1] *= d; this.vel[i3 + 2] *= d; }
      this.pos[i3] += this.vel[i3] * dt; this.pos[i3 + 1] += this.vel[i3 + 1] * dt; this.pos[i3 + 2] += this.vel[i3 + 2] * dt;
      const fade = 1 - t;
      if (f & P_HOT) {
        // 백열 → 주황 → 빨강 으로 식음
        const h = Math.max(0, 1 - t * 1.4);
        this.col[i4] = this.base[i4] * (0.9 + h * 0.6);
        this.col[i4 + 1] = this.base[i4 + 1] * (0.25 + h * 0.9);
        this.col[i4 + 2] = this.base[i4 + 2] * (0.05 + h * h * 1.0);
        this.col[i4 + 3] = this.base[i4 + 3] * fade * fade;
      } else {
        this.col[i4] = this.base[i4]; this.col[i4 + 1] = this.base[i4 + 1]; this.col[i4 + 2] = this.base[i4 + 2];
        this.col[i4 + 3] = this.base[i4 + 3] * Math.min(1, t * 8) * fade;
      }
      this.size[i] = (f & P_GROW) ? this.s0[i] * (1 + t * 3) : this.s0[i] * (0.4 + 0.6 * fade);
    }
    this.points.geometry.setDrawRange(0, this.n);
    this.aPos.needsUpdate = this.aCol.needsUpdate = this.aSize.needsUpdate = true;
  }
  clear() { this.n = 0; }
}

// 인스턴스 파편 암석 (가벼운 물리)
export class Debris {
  constructor(scene, geo, cap) {
    this.cap = cap; this.n = 0;
    const mat = addHeat(new THREE.MeshStandardMaterial({ roughness: .92, metalness: .05, vertexColors: true }), true);
    this.mesh = new THREE.InstancedMesh(geo, mat, cap);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.heat = new Float32Array(cap);
    this.aHeat = new THREE.InstancedBufferAttribute(this.heat, 1).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aHeat', this.aHeat);
    for (let i = 0; i < cap; i++) this.mesh.setColorAt(i, new THREE.Color(1, 1, 1));
    this.mesh.frustumCulled = false; this.mesh.count = 0;
    scene.add(this.mesh);
    this.p = new Float32Array(cap * 3); this.v = new Float32Array(cap * 3); this.rot = new Float32Array(cap * 3); this.w = new Float32Array(cap * 3);
    this.s = new Float32Array(cap); this.life = new Float32Array(cap); this.cols = new Float32Array(cap * 3);
    this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(); this.sc = new THREE.Vector3(); this.c = new THREE.Color();
    this.onHit = null;
  }
  emit(p, v, size, color, heat, life0 = 0) {
    let i;
    if (this.n < this.cap) i = this.n++;
    else i = (Math.random() * this.cap) | 0; // 가득 차면 임의 교체
    const i3 = i * 3;
    this.p[i3] = p.x; this.p[i3 + 1] = p.y; this.p[i3 + 2] = p.z;
    this.v[i3] = v.x; this.v[i3 + 1] = v.y; this.v[i3 + 2] = v.z;
    for (let k = 0; k < 3; k++) { this.rot[i3 + k] = Math.random() * 6.28; this.w[i3 + k] = (Math.random() - .5) * 8; }
    this.s[i] = size; this.life[i] = life0; this.heat[i] = heat;
    this.cols[i3] = color.r; this.cols[i3 + 1] = color.g; this.cols[i3 + 2] = color.b;
    this.mesh.setColorAt(i, color);
  }
  kill(i) {
    const j = --this.n; if (i === j) return;
    const i3 = i * 3, j3 = j * 3;
    for (let k = 0; k < 3; k++) { this.p[i3 + k] = this.p[j3 + k]; this.v[i3 + k] = this.v[j3 + k]; this.rot[i3 + k] = this.rot[j3 + k]; this.w[i3 + k] = this.w[j3 + k]; this.cols[i3 + k] = this.cols[j3 + k]; }
    this.s[i] = this.s[j]; this.life[i] = this.life[j]; this.heat[i] = this.heat[j];
    this.c.setRGB(this.cols[i3], this.cols[i3 + 1], this.cols[i3 + 2]); this.mesh.setColorAt(i, this.c);
  }
  update(dt, srcs, G) {
    const MAXLIFE = 90;
    for (let i = 0; i < this.n; i++) {
      const i3 = i * 3;
      this.life[i] += dt;
      if (this.life[i] > MAXLIFE) { this.kill(i); i--; continue; }
      const hit = gravAt(this.p[i3], this.p[i3 + 1], this.p[i3 + 2], srcs, G, _acc);
      if (hit) {
        if (this.onHit) this.onHit(_v.set(this.p[i3], this.p[i3 + 1], this.p[i3 + 2]), hit, this.s[i], this.heat[i]);
        this.kill(i); i--; continue;
      }
      this.v[i3] += _acc[0] * dt; this.v[i3 + 1] += _acc[1] * dt; this.v[i3 + 2] += _acc[2] * dt;
      for (let k = 0; k < 3; k++) { this.p[i3 + k] += this.v[i3 + k] * dt; this.rot[i3 + k] += this.w[i3 + k] * dt; }
      this.heat[i] = Math.max(0, this.heat[i] - dt * 0.12);
      const fade = this.life[i] > MAXLIFE - 3 ? (MAXLIFE - this.life[i]) / 3 : 1;
      this.e.set(this.rot[i3], this.rot[i3 + 1], this.rot[i3 + 2]); this.q.setFromEuler(this.e);
      this.sc.setScalar(this.s[i] * fade);
      this.m.compose(_v.set(this.p[i3], this.p[i3 + 1], this.p[i3 + 2]), this.q, this.sc);
      this.mesh.setMatrixAt(i, this.m);
    }
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.aHeat.needsUpdate = true;
  }
  clear() { this.n = 0; this.mesh.count = 0; }
}

// 짧게 사는 효과들 (섬광 스프라이트, 충격파 링, 구형 충격파)
export class Transients {
  constructor(scene) {
    this.scene = scene; this.list = [];
    this.tex = glowTexture();
    this.planeGeo = new THREE.PlaneGeometry(2, 2);
    this.sphereGeo = new THREE.SphereGeometry(1, 48, 24);
  }
  flash(pos, size, color, dur) {
    const m = new THREE.SpriteMaterial({ map: this.tex, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
    const s = new THREE.Sprite(m); s.position.copy(pos); s.renderOrder = 5;
    this.scene.add(s);
    this.list.push({ o: s, t: 0, dur, real: true, upd: (k) => { const e = 1 - k; s.scale.setScalar(size * (0.6 + k * 1.4)); m.opacity = e * e; } });
  }
  ring(pos, normal, r0, r1, color, dur, width = .08) {
    const mat = makeRingMaterial(); mat.uniforms.uColor.value.set(color); mat.uniforms.uW.value = width;
    const m = new THREE.Mesh(this.planeGeo, mat); m.position.copy(pos);
    m.quaternion.setFromUnitVectors(_v.set(0, 0, 1), normal);
    this.scene.add(m);
    this.list.push({ o: m, t: 0, dur, upd: (k) => { const e = 1 - Math.pow(1 - k, 3); m.scale.setScalar(r0 + (r1 - r0) * e); mat.uniforms.uA.value = (1 - k) * (1 - k) * 1.6; } });
  }
  shell(pos, r0, r1, color, dur, follow) {
    const mat = makeShellMaterial(); mat.uniforms.uColor.value.set(color);
    const m = new THREE.Mesh(this.sphereGeo, mat); m.position.copy(pos);
    this.scene.add(m);
    const vel = follow ? follow.clone() : null;
    this.list.push({ o: m, t: 0, dur, upd: (k, dt) => { if (vel) m.position.addScaledVector(vel, dt); const e = 1 - Math.pow(1 - k, 2.5); m.scale.setScalar(r0 + (r1 - r0) * e); mat.uniforms.uA.value = (1 - k) * 1.4; } });
  }
  // 섬광은 실제 시간, 충격파는 시뮬레이션 시간으로 진행
  update(dt, dtReal) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const x = this.list[i]; x.t += x.real ? dtReal : dt;
      const k = Math.min(1, x.t / x.dur);
      x.upd(k, dt);
      if (k >= 1) { this.scene.remove(x.o); x.o.material.dispose(); this.list.splice(i, 1); }
    }
  }
  clear() { for (const x of this.list) { this.scene.remove(x.o); x.o.material.dispose(); } this.list = []; }
}

// 천체 궤적
export class Trail {
  constructor(scene, color, n = 160) {
    this.n = n; this.count = 0; this.acc = 0;
    this.pos = new Float32Array(n * 3);
    const t = new Float32Array(n); for (let i = 0; i < n; i++) t[i] = i / (n - 1);
    const g = new THREE.BufferGeometry();
    this.attr = new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.attr); g.setAttribute('aT', new THREE.BufferAttribute(t, 1));
    this.line = new THREE.Line(g, makeTrailMaterial(color));
    this.line.frustumCulled = false;
    scene.add(this.line);
    this.scene = scene;
  }
  // 오래된 점이 배열 앞쪽에 오도록 유지(aT=0 쪽이 투명)
  update(p, dt, interval) {
    this.acc += dt;
    const n = this.n;
    if (this.count === 0) { for (let i = 0; i < n; i++) { this.pos[i * 3] = p.x; this.pos[i * 3 + 1] = p.y; this.pos[i * 3 + 2] = p.z; } this.count = 1; }
    if (this.acc >= interval) {
      this.acc = 0;
      this.pos.copyWithin(0, 3);
    }
    this.pos[(n - 1) * 3] = p.x; this.pos[(n - 1) * 3 + 1] = p.y; this.pos[(n - 1) * 3 + 2] = p.z;
    this.attr.needsUpdate = true;
  }
  dispose() { this.scene.remove(this.line); this.line.geometry.dispose(); this.line.material.dispose(); }
}
