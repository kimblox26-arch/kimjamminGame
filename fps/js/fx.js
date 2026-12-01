// DUSKLINE — 이펙트(파티클·탄흔·예광탄·탄피·섬광) + 합성 사운드
import * as THREE from 'three';
import { glowTexture } from './world.js';

const VS = `attribute float size; attribute float alpha; attribute vec3 color; uniform float scale;
varying vec3 vC; varying float vA;
void main(){ vC = color; vA = alpha; vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = clamp(size * scale / max(0.1, -mv.z), 1.0, 256.0); gl_Position = projectionMatrix * mv; }`;
const FS_ADD = `uniform sampler2D map; varying vec3 vC; varying float vA;
void main(){ float t = texture2D(map, gl_PointCoord).a; gl_FragColor = vec4(vC * t * vA, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const FS_NRM = `uniform sampler2D map; varying vec3 vC; varying float vA;
void main(){ float t = texture2D(map, gl_PointCoord).a; gl_FragColor = vec4(vC, t * vA);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

function smokeTexture() {
  const s = 64, c = document.createElement('canvas'); c.width = c.height = s;
  const x = c.getContext('2d');
  for (let i = 0; i < 9; i++) {
    const px = s / 2 + (Math.random() - 0.5) * s * 0.35, py = s / 2 + (Math.random() - 0.5) * s * 0.35, r = s * (0.18 + Math.random() * 0.15);
    const g = x.createRadialGradient(px, py, 0, px, py, r);
    g.addColorStop(0, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, s, s);
  }
  return new THREE.CanvasTexture(c);
}

class Particles {
  constructor(max, additive, map) {
    this.max = max; this.n = 0;
    const F = n => new Float32Array(n);
    this.pos = F(max * 3); this.col = F(max * 3); this.size = F(max); this.alpha = F(max);
    this.vel = F(max * 3); this.life = F(max); this.ml = F(max); this.grow = F(max); this.drag = F(max); this.grav = F(max); this.a0 = F(max); this.fin = F(max);
    const g = this.geo = new THREE.BufferGeometry();
    const A = (k, a, n) => g.setAttribute(k, new THREE.BufferAttribute(a, n).setUsage(THREE.DynamicDrawUsage));
    A('position', this.pos, 3); A('color', this.col, 3); A('size', this.size, 1); A('alpha', this.alpha, 1);
    this.mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: map }, scale: { value: 500 } }, vertexShader: VS, fragmentShader: additive ? FS_ADD : FS_NRM,
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false;
    g.setDrawRange(0, 0);
  }
  emit(p, vx, vy, vz, life, size, grow, c, a, drag, grav, fin = 0) {
    if (this.n >= this.max) return;
    const i = this.n++, j = i * 3;
    this.pos[j] = p.x; this.pos[j + 1] = p.y; this.pos[j + 2] = p.z;
    this.vel[j] = vx; this.vel[j + 1] = vy; this.vel[j + 2] = vz;
    this.col[j] = c[0]; this.col[j + 1] = c[1]; this.col[j + 2] = c[2];
    this.life[i] = this.ml[i] = life; this.size[i] = size; this.grow[i] = grow; this.a0[i] = a; this.alpha[i] = fin ? 0 : a;
    this.drag[i] = drag; this.grav[i] = grav; this.fin[i] = fin;
  }
  _copy(f, t) {
    for (const k of ['pos', 'vel', 'col']) { const a = this[k]; a[t * 3] = a[f * 3]; a[t * 3 + 1] = a[f * 3 + 1]; a[t * 3 + 2] = a[f * 3 + 2]; }
    for (const k of ['size', 'alpha', 'life', 'ml', 'grow', 'drag', 'grav', 'a0', 'fin']) this[k][t] = this[k][f];
  }
  update(dt, scale) {
    let n = this.n;
    for (let i = 0; i < n;) {
      if ((this.life[i] -= dt) <= 0) { this._copy(--n, i); continue; }
      const j = i * 3, dr = Math.exp(-this.drag[i] * dt);
      this.vel[j + 1] -= this.grav[i] * dt;
      this.vel[j] *= dr; this.vel[j + 1] *= dr; this.vel[j + 2] *= dr;
      this.pos[j] += this.vel[j] * dt; this.pos[j + 1] += this.vel[j + 1] * dt; this.pos[j + 2] += this.vel[j + 2] * dt;
      this.size[i] += this.grow[i] * dt;
      const t = this.life[i] / this.ml[i];
      this.alpha[i] = this.a0[i] * (this.fin[i] ? t * Math.min(1, (1 - t) * 6) : t);
      i++;
    }
    this.n = n; this.geo.setDrawRange(0, n); this.mat.uniforms.scale.value = scale;
    if (n) for (const k of ['position', 'color', 'size', 'alpha']) this.geo.attributes[k].needsUpdate = true;
  }
  clear() { this.n = 0; this.geo.setDrawRange(0, 0); }
}

const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _s = new THREE.Vector3(), _v = new THREE.Vector3();
const Z = new THREE.Vector3(0, 0, 1), R = (a = 1) => (Math.random() - 0.5) * 2 * a;

export class FX {
  constructor(scene, P) {
    this.P = P; this.k = P.particles;
    const glow = glowTexture(64);
    this.add = new Particles(Math.round(700 * P.particles), true, glow);
    this.smk = new Particles(Math.round(320 * P.particles), false, smokeTexture());
    scene.add(this.add.points, this.smk.points);
    // 탄흔
    const hc = document.createElement('canvas'); hc.width = hc.height = 32;
    const hx = hc.getContext('2d'), hg = hx.createRadialGradient(16, 16, 0, 16, 16, 16);
    hg.addColorStop(0, 'rgba(8,6,5,1)'); hg.addColorStop(0.3, 'rgba(20,16,14,0.9)'); hg.addColorStop(0.6, 'rgba(40,34,30,0.35)'); hg.addColorStop(1, 'rgba(40,34,30,0)');
    hx.fillStyle = hg; hx.fillRect(0, 0, 32, 32);
    this.decals = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.13, 0.13), new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(hc), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 64);
    this.decals.frustumCulled = false; this.di = 0;
    _m.makeScale(0, 0, 0); for (let i = 0; i < 64; i++) this.decals.setMatrixAt(i, _m);
    scene.add(this.decals);
    // 탄피
    this.cas = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.028, 6), new THREE.MeshStandardMaterial({ color: 0xc89a40, metalness: 1, roughness: 0.3 }), 24);
    this.cas.frustumCulled = false; this.ci = 0; this.casings = [];
    for (let i = 0; i < 24; i++) { this.cas.setMatrixAt(i, _m); this.casings.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), life: 0, floor: 0, b: 0 }); }
    scene.add(this.cas);
    // 예광탄
    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 0, 1, -0.5, 0, 0, 0.5, 0, 1, -0.5, 0, 1, 0, -0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 0, 0, 0.5, 1, 0, -0.5, 1], 3));
    const tm = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 3.2, 1.4), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    this.tr = [];
    for (let i = 0; i < 10; i++) { const m = new THREE.Mesh(tg, tm); m.visible = false; m.frustumCulled = false; scene.add(m); this.tr.push({ m, a: new THREE.Vector3(), d: new THREE.Vector3(), dist: 0, trav: 0 }); }
    this.ti = 0;
    // 섬광 조명 (개수 고정: 셰이더 재컴파일 방지)
    if (P.lights) {
      this.fl = new THREE.PointLight(0xffa850, 0, 10, 2); this.bl = new THREE.PointLight(0xff7a33, 0, 26, 2);
      scene.add(this.fl, this.bl);
    }
    // 부유 먼지
    if (P.particles >= 0.8) {
      const n = 110, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), size = new Float32Array(n), al = new Float32Array(n);
      for (let i = 0; i < n; i++) { pos[i * 3] = R(12); pos[i * 3 + 1] = Math.random() * 8; pos[i * 3 + 2] = R(12); col.set([1, 0.72, 0.45], i * 3); size[i] = 0.035; al[i] = 0.25 + Math.random() * 0.35; }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.setAttribute('size', new THREE.BufferAttribute(size, 1)); g.setAttribute('alpha', new THREE.BufferAttribute(al, 1));
      this.motes = new THREE.Points(g, this.add.mat); this.motes.frustumCulled = false; scene.add(this.motes);
    }
  }
  reset() {
    this.add.clear(); this.smk.clear();
    _m.makeScale(0, 0, 0);
    for (let i = 0; i < 64; i++) this.decals.setMatrixAt(i, _m);
    for (let i = 0; i < 24; i++) { this.cas.setMatrixAt(i, _m); this.casings[i].life = 0; }
    this.decals.instanceMatrix.needsUpdate = this.cas.instanceMatrix.needsUpdate = true;
    for (const t of this.tr) t.m.visible = false;
  }
  update(dt, cam, heightPx) {
    const sc = heightPx / (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2));
    this.add.update(dt, sc); this.smk.update(dt, sc);
    for (const t of this.tr) {
      if (!t.m.visible) continue;
      t.trav += 340 * dt;
      const head = Math.min(t.trav, t.dist), tail = Math.max(0, head - 5);
      if (tail >= t.dist) { t.m.visible = false; continue; }
      t.m.position.copy(t.a).addScaledVector(t.d, tail); t.m.scale.set(0.022, 0.022, Math.max(0.01, head - tail));
    }
    let cu = false;
    for (let i = 0; i < 24; i++) {
      const c = this.casings[i]; if (c.life <= 0) continue;
      c.life -= dt; cu = true;
      if (c.life <= 0) { _m.makeScale(0, 0, 0); this.cas.setMatrixAt(i, _m); continue; }
      c.v.y -= 9.8 * dt; c.p.addScaledVector(c.v, dt);
      if (c.p.y < c.floor + 0.006 && c.v.y < 0) {
        c.p.y = c.floor + 0.006; c.v.y *= -0.35; c.v.x *= 0.55; c.v.z *= 0.55; c.r.x = Math.PI / 2;
        if (c.b++ === 0 && this.onTink) this.onTink(c.p);
      } else { c.r.x += dt * 25; c.r.y += dt * 13; }
      _m.compose(c.p, _q.setFromEuler(c.r), _s.set(1, 1, 1)); this.cas.setMatrixAt(i, _m);
    }
    if (cu) this.cas.instanceMatrix.needsUpdate = true;
    if (this.fl) { this.fl.intensity *= Math.exp(-dt * 45); this.bl.intensity *= Math.exp(-dt * 5); }
    if (this.motes) {
      const p = this.motes.geometry.attributes.position, a = p.array, t = performance.now() * 0.0003;
      for (let i = 0; i < a.length; i += 3) {
        a[i] += Math.sin(t + i) * dt * 0.15; a[i + 1] += Math.cos(t * 1.3 + i) * dt * 0.08; a[i + 2] += dt * 0.12;
        a[i] = cam.position.x + ((a[i] - cam.position.x + 36) % 24 + 24) % 24 - 12;
        a[i + 2] = cam.position.z + ((a[i + 2] - cam.position.z + 36) % 24 + 24) % 24 - 12;
        a[i + 1] = ((a[i + 1] % 8) + 8) % 8;
      }
      p.needsUpdate = true;
    }
  }
  sparks(p, n, nrm, c, sp) {
    n = Math.ceil(n * this.k);
    for (let i = 0; i < n; i++) {
      let vx = R(), vy = R(), vz = R();
      if (nrm) { vx += nrm.x * 1.4; vy += nrm.y * 1.4 + 0.3; vz += nrm.z * 1.4; }
      const s = sp * (0.4 + Math.random());
      this.add.emit(p, vx * s, vy * s, vz * s, 0.15 + Math.random() * 0.25, 0.05, -0.1, c, 1, 2, 9);
    }
    this.add.emit(p, 0, 0, 0, 0.06, 0.5, 2, [c[0] * 0.6, c[1] * 0.6, c[2] * 0.6], 1, 0, 0);
  }
  impactWorld(p, n) {
    this.sparks(p, 5, n, [2.6, 1.6, 0.7], 3.5);
    for (let i = 0; i < 2; i++) this.smk.emit(p, n.x * 0.8 + R(0.3), n.y * 0.8 + 0.2, n.z * 0.8 + R(0.3), 0.7 + Math.random() * 0.4, 0.15, 0.9, [0.45, 0.4, 0.36], 0.55, 2, -0.2, 1);
    if (n.y > 0.5 || Math.random() < 0.85) this.decal(p, n);
  }
  impactEnemy(p, crit) {
    this.sparks(p, crit ? 12 : 7, null, crit ? [4, 0.8, 0.3] : [3, 2.2, 1], 5);
  }
  decal(p, n) {
    _q.setFromUnitVectors(Z, n); _q2.setFromAxisAngle(Z, Math.random() * 6.28); _q.multiply(_q2);
    const k = 0.8 + Math.random() * 0.5;
    _m.compose(_v.copy(p).addScaledVector(n, 0.01), _q, _s.set(k, k, k));
    this.decals.setMatrixAt(this.di, _m); this.di = (this.di + 1) % 64; this.decals.instanceMatrix.needsUpdate = true;
  }
  muzzle(p) {
    if (this.fl) { this.fl.position.copy(p); this.fl.intensity = 28; }
    if (Math.random() < 0.5) this.smk.emit(p, R(0.2), 0.3, R(0.2), 0.5, 0.08, 0.5, [0.6, 0.58, 0.55], 0.3, 2, -0.3, 1);
  }
  flashAt(p, s) { if (this.fl) { this.fl.position.copy(p); this.fl.intensity = Math.max(this.fl.intensity, 20 * s); } }
  trail(p) { this.add.emit(p, R(0.2), R(0.2), R(0.2), 0.16, 0.22, -0.8, [2.2, 0.6, 0.2], 0.9, 0, 0); }
  smokeAt(p, s) { this.smk.emit(p, R(0.3), 0.6, R(0.3), 1.2, 0.3 * s, 1.2 * s, [0.12, 0.11, 0.1], 0.6, 1, -0.5, 1); }
  dust(p, n) {
    for (let i = 0; i < n * this.k; i++)
      this.smk.emit(_v.set(p.x + R(0.8), p.y + 0.2, p.z + R(0.8)), R(1.5), Math.random() * 0.8, R(1.5), 1 + Math.random(), 0.4, 1.2, [0.5, 0.42, 0.34], 0.5, 1.5, -0.2, 1);
  }
  explosion(p, s) {
    const k = this.k;
    for (let i = 0; i < 16 * k * s; i++) this.add.emit(p, R(3) * s, R(3) * s + 1, R(3) * s, 0.35 + Math.random() * 0.35, 0.7 * s, 2.5 * s, [3, 1.3 + Math.random() * 0.6, 0.35], 1, 3, -1);
    for (let i = 0; i < 26 * k * s; i++) { const v = 6 + Math.random() * 10; this.add.emit(p, R() * v, Math.random() * v, R() * v, 0.4 + Math.random() * 0.6, 0.06, -0.05, [3, 1.8, 0.7], 1, 1.5, 12); }
    for (let i = 0; i < 12 * k * s; i++) this.smk.emit(_v.set(p.x + R(0.5), p.y + R(0.3), p.z + R(0.5)), R(1.5) * s, 1 + Math.random() * 1.5, R(1.5) * s, 2 + Math.random() * 1.5, 0.9 * s, 1.6 * s, [0.09, 0.085, 0.08], 0.85, 1.2, -0.6, 1);
    for (let i = 0; i < 10 * k * s; i++) { const v = 4 + Math.random() * 6; this.smk.emit(p, R() * v, 2 + Math.random() * v, R() * v, 1 + Math.random() * 0.6, 0.07, 0, [0.06, 0.06, 0.06], 1, 0.6, 14); }
    this.add.emit(p, 0, 0, 0, 0.12, 3.5 * s, 6, [4, 2.2, 1], 1, 0, 0);
    if (this.bl) { this.bl.position.copy(p); this.bl.intensity = 260 * s; }
  }
  tracer(a, b) {
    const t = this.tr[this.ti]; this.ti = (this.ti + 1) % this.tr.length;
    t.a.copy(a); t.d.subVectors(b, a); t.dist = t.d.length(); t.d.divideScalar(t.dist || 1); t.trav = 0;
    if (t.dist < 2) return;
    t.m.quaternion.setFromUnitVectors(Z, t.d); t.m.visible = true; t.m.scale.set(0.022, 0.022, 0.01); t.m.position.copy(a);
  }
  casing(p, v, floor) {
    const c = this.casings[this.ci]; this.ci = (this.ci + 1) % 24;
    c.p.copy(p); c.v.copy(v); c.r.set(0, 0, Math.PI / 2); c.life = 2.2; c.floor = floor; c.b = 0;
  }
}

/* ───────────── 사운드 (WebAudio 실시간 합성) ───────────── */
export class Sfx {
  constructor() { this.ctx = null; this.L = new THREE.Vector3(); this.yaw = 0; this.vol = 0.8; }
  init() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const c = this.ctx = new AC();
    this.master = c.createGain(); this.master.gain.value = this.vol;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
    this.master.connect(comp); comp.connect(c.destination);
    const len = c.sampleRate * 2, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
    // 바람 + 드론 웅웅
    const wn = this._src(true), wf = c.createBiquadFilter(); wf.type = 'lowpass'; wf.frequency.value = 380;
    const wg = c.createGain(); wg.gain.value = 0.05; wn.connect(wf); wf.connect(wg); wg.connect(this.master); wn.start();
    this.humG = c.createGain(); this.humG.gain.value = 0;
    const hf = c.createBiquadFilter(); hf.type = 'lowpass'; hf.frequency.value = 520; hf.connect(this.humG); this.humG.connect(this.master);
    for (const f of [96, 99.5, 192]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(hf); o.start(); }
  }
  _src(loop) { const s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf; s.loop = !!loop; if (!loop) s.playbackRate.value = 0.8 + Math.random() * 0.4; return s; }
  _out(pos, ref = 7) {
    const c = this.ctx, g = c.createGain();
    if (!pos) { g.connect(this.master); return g; }
    const dx = pos.x - this.L.x, dy = pos.y - this.L.y, dz = pos.z - this.L.z, d = Math.hypot(dx, dy, dz) || 1;
    g.gain.value = 1 / (1 + Math.max(0, d - 1) / ref);
    if (c.createStereoPanner) {
      const p = c.createStereoPanner(), rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
      p.pan.value = Math.max(-1, Math.min(1, (dx * rx + dz * rz) / d)) * 0.8; g.connect(p); p.connect(this.master);
    } else g.connect(this.master);
    return g;
  }
  _noise(o, { type = 'bandpass', f = 1000, f1 = f, q = 1, g = 0.5, a = 0.002, d = 0.1, delay = 0 }) {
    const c = this.ctx, t = c.currentTime + delay, s = this._src(), fl = c.createBiquadFilter(), gn = c.createGain();
    fl.type = type; fl.frequency.setValueAtTime(f, t); fl.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + d); fl.Q.value = q;
    gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(g, t + a); gn.gain.exponentialRampToValueAtTime(0.0008, t + a + d);
    s.connect(fl); fl.connect(gn); gn.connect(o); s.start(t, Math.random() * 1.5); s.stop(t + a + d + 0.05);
  }
  _tone(o, { type = 'sine', f = 440, f1 = f, g = 0.3, a = 0.002, d = 0.1, delay = 0 }) {
    const c = this.ctx, t = c.currentTime + delay, s = c.createOscillator(), gn = c.createGain();
    s.type = type; s.frequency.setValueAtTime(f, t); s.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + a + d);
    gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(g, t + a); gn.gain.exponentialRampToValueAtTime(0.0008, t + a + d);
    s.connect(gn); gn.connect(o); s.start(t); s.stop(t + a + d + 0.05);
  }
  get ok() { return this.ctx && this.ctx.state === 'running'; }
  listen(p, yaw) { this.L.copy(p); this.yaw = yaw; }
  hum(d) { if (this.ok) this.humG.gain.setTargetAtTime(d < 40 ? 0.05 / (1 + d * 0.25) : 0, this.ctx.currentTime, 0.1); }
  shot() {
    if (!this.ok) return; const o = this._out();
    this._noise(o, { f: 2200, f1: 700, q: 0.8, g: 0.9, d: 0.09 });
    this._noise(o, { type: 'lowpass', f: 900, f1: 120, g: 0.9, d: 0.22 });
    this._tone(o, { f: 140, f1: 45, g: 0.7, d: 0.09 });
    this._noise(o, { type: 'lowpass', f: 1600, f1: 300, g: 0.12, a: 0.02, d: 0.5 });
  }
  empty() { if (this.ok) this._noise(this._out(), { type: 'highpass', f: 3000, q: 2, g: 0.3, d: 0.03 }); }
  magOut() { if (this.ok) { const o = this._out(); this._noise(o, { f: 1800, q: 4, g: 0.35, d: 0.05 }); this._noise(o, { f: 900, q: 3, g: 0.25, d: 0.08, delay: 0.12 }); } }
  magIn() { if (this.ok) { const o = this._out(); this._noise(o, { f: 1400, q: 5, g: 0.5, d: 0.05 }); this._tone(o, { type: 'square', f: 260, f1: 180, g: 0.06, d: 0.04 }); } }
  bolt() { if (this.ok) { const o = this._out(); this._noise(o, { f: 2600, q: 6, g: 0.45, d: 0.04 }); this._noise(o, { f: 3400, q: 6, g: 0.45, d: 0.05, delay: 0.09 }); } }
  hit(crit) { if (this.ok) { const o = this._out(); this._tone(o, { type: 'triangle', f: crit ? 2100 : 1500, f1: crit ? 1700 : 1300, g: 0.18, d: 0.06 }); this._noise(o, { type: 'highpass', f: 5000, g: 0.15, d: 0.03 }); } }
  kill() { if (this.ok) { const o = this._out(); this._tone(o, { type: 'triangle', f: 880, g: 0.16, d: 0.08 }); this._tone(o, { type: 'triangle', f: 1320, g: 0.16, d: 0.14, delay: 0.07 }); } }
  charge(p) { if (this.ok) this._tone(this._out(p, 6), { type: 'sawtooth', f: 280, f1: 1100, g: 0.07, a: 0.4, d: 0.12 }); }
  boltFire(p) { if (this.ok) { const o = this._out(p, 6); this._tone(o, { type: 'sawtooth', f: 1200, f1: 180, g: 0.2, d: 0.2 }); this._noise(o, { f: 3000, f1: 800, q: 2, g: 0.2, d: 0.12 }); } }
  boltHit(p) { if (this.ok) this._noise(this._out(p, 5), { type: 'lowpass', f: 2400, f1: 300, g: 0.35, d: 0.18 }); }
  explosion(p, s) {
    if (!this.ok) return; const o = this._out(p, 14);
    this._noise(o, { type: 'lowpass', f: 1400, f1: 80, g: 1, a: 0.005, d: 0.9 * s });
    this._tone(o, { f: 80, f1: 28, g: 0.9, d: 0.6 });
    this._noise(o, { f: 3000, f1: 600, q: 0.7, g: 0.25, d: 0.25 });
  }
  step(jump, sprint) { if (this.ok) this._noise(this._out(), { type: 'lowpass', f: jump ? 400 : 650 + Math.random() * 200, g: sprint ? 0.2 : 0.13, d: 0.06 }); }
  land() { if (this.ok) { const o = this._out(); this._noise(o, { type: 'lowpass', f: 380, g: 0.45, d: 0.12 }); this._tone(o, { f: 90, f1: 50, g: 0.3, d: 0.1 }); } }
  hurt() { if (this.ok) { const o = this._out(); this._noise(o, { type: 'lowpass', f: 700, f1: 150, g: 0.6, d: 0.2 }); this._tone(o, { f: 190, f1: 80, g: 0.3, d: 0.2 }); } }
  clack(p) { if (this.ok) this._noise(this._out(p, 4), { f: 2400 + Math.random() * 800, q: 8, g: 0.3, d: 0.03 }); }
  claw(p) { if (this.ok) { const o = this._out(p, 4); this._noise(o, { f: 3500, f1: 900, q: 3, g: 0.5, d: 0.12 }); this._tone(o, { type: 'square', f: 150, f1: 60, g: 0.12, d: 0.1 }); } }
  servo(p) { if (this.ok) this._tone(this._out(p, 8), { type: 'sawtooth', f: 120, f1: 420, g: 0.08, a: 0.1, d: 0.4 }); }
  tink(p) { if (this.ok) this._tone(this._out(p, 2), { type: 'triangle', f: 4200 + Math.random() * 1500, g: 0.03, d: 0.05 }); }
  pickup() { if (this.ok) { const o = this._out(); this._tone(o, { type: 'triangle', f: 660, g: 0.15, d: 0.08 }); this._tone(o, { type: 'triangle', f: 990, g: 0.15, d: 0.12, delay: 0.08 }); } }
  wave() { if (this.ok) { const o = this._out(); [330, 440, 660].forEach((f, i) => this._tone(o, { type: 'sawtooth', f, g: 0.07, d: 0.3, delay: i * 0.12 })); } }
}
