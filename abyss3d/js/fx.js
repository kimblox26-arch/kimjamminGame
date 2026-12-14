// 효과: 피·불꽃 입자, 총알 자국·핏자국 데칼, 총구 화염, 예광탄, 폭발
import * as THREE from 'three';
import { decal, flash, glow } from './textures.js';

let scene, pts, pPos, pCol, pVel, pLife, pN = 1400, pi = 0;
let decals = {}, tracers = [], flashes = [];
const DM = new THREE.Matrix4(), DQ = new THREE.Quaternion(), DP = new THREE.Vector3(), DS = new THREE.Vector3(), DE = new THREE.Euler();
const FLASH = flash(), BOOM = glow(255, 160, 60);

export function initFx(sc) {
  scene = sc;
  const g = new THREE.BufferGeometry();
  pPos = new Float32Array(pN * 3).fill(-999); pCol = new Float32Array(pN * 3); pVel = new Float32Array(pN * 3); pLife = new Float32Array(pN);
  g.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
  pts = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.07, vertexColors: true, sizeAttenuation: true }));
  pts.frustumCulled = false;
  scene.add(pts);
  for (const [k, n, blend] of [['hole', 160, false], ['blood', 160, false], ['acid', 60, false], ['scorch', 30, false]]) {
    const m = new THREE.MeshBasicMaterial({ map: decal(k), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, color: k === 'blood' ? 0x7a0808 : 0xffffff, blending: blend ? THREE.AdditiveBlending : THREE.NormalBlending });
    const im = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), m, n);
    im.count = 0; im.frustumCulled = false;
    scene.add(im);
    decals[k] = { im, n, i: 0, used: 0 };
  }
}
export function resetFx() {
  pLife.fill(0); pPos.fill(-999);
  for (const k in decals) { decals[k].im.count = 0; decals[k].i = 0; decals[k].used = 0; }
  for (const t of tracers) scene.remove(t.line);
  for (const f of flashes) scene.remove(f.s);
  tracers = []; flashes = [];
}
export function particles(x, y, z, n, color, spd = 3, up = 1.5, life = 0.6) {
  const c = new THREE.Color(color);
  for (let k = 0; k < n; k++) {
    const i = pi = (pi + 1) % pN, j = i * 3;
    pPos[j] = x; pPos[j + 1] = y; pPos[j + 2] = z;
    pVel[j] = (Math.random() - 0.5) * spd; pVel[j + 1] = Math.random() * up; pVel[j + 2] = (Math.random() - 0.5) * spd;
    const v = 0.7 + Math.random() * 0.3;
    pCol[j] = c.r * v; pCol[j + 1] = c.g * v; pCol[j + 2] = c.b * v;
    pLife[i] = life * (0.5 + Math.random() * 0.7);
  }
}
// normal: 'x'|'z'|'y' 표면 방향, sign: 바깥쪽 방향 부호
export function addDecal(kind, x, y, z, normal, sign = 1, size = 0.18) {
  const d = decals[kind];
  if (!d) return;
  if (normal === 'y') DE.set(-Math.PI / 2 * sign, 0, Math.random() * 6.28);
  else if (normal === 'x') DE.set(0, Math.PI / 2 * sign, Math.random() * 6.28);
  else DE.set(0, sign > 0 ? 0 : Math.PI, Math.random() * 6.28);
  DQ.setFromEuler(DE);
  const off = 0.012;
  DP.set(x + (normal === 'x' ? off * sign : 0), y + (normal === 'y' ? off * sign : 0), z + (normal === 'z' ? off * sign : 0));
  DS.set(size, size, 1);
  DM.compose(DP, DQ, DS);
  d.im.setMatrixAt(d.i, DM);
  d.i = (d.i + 1) % d.n;
  d.used = Math.min(d.n, d.used + 1);
  d.im.count = d.used;
  d.im.instanceMatrix.needsUpdate = true;
}
export function tracer(a, b, color = 0xffe08a) {
  const g = new THREE.BufferGeometry().setFromPoints([a, b]);
  const line = new THREE.Line(g, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
  scene.add(line);
  tracers.push({ line, life: 0.06 });
}
export function burst(x, y, z, size = 1, life = 0.12, tex = BOOM) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  s.position.set(x, y, z); s.scale.set(size, size, 1);
  scene.add(s);
  flashes.push({ s, life, max: life, size });
}
export function muzzleSprite() {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: FLASH, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true, fog: false }));
  s.renderOrder = 10;
  return s;
}
export function updateFx(dt) {
  for (let i = 0; i < pN; i++) {
    if (pLife[i] <= 0) continue;
    const j = i * 3;
    pLife[i] -= dt;
    if (pLife[i] <= 0) { pPos[j + 1] = -999; continue; }
    pVel[j + 1] -= 9 * dt;
    pPos[j] += pVel[j] * dt; pPos[j + 1] += pVel[j + 1] * dt; pPos[j + 2] += pVel[j + 2] * dt;
    if (pPos[j + 1] < 0.01) { pPos[j + 1] = 0.01; pVel[j] *= 0.5; pVel[j + 2] *= 0.5; pVel[j + 1] = 0; }
  }
  pts.geometry.attributes.position.needsUpdate = true;
  pts.geometry.attributes.color.needsUpdate = true;
  for (const t of tracers) { t.life -= dt; t.line.material.opacity = Math.max(0, t.life / 0.06) * 0.8; if (t.life <= 0) { scene.remove(t.line); t.line.geometry.dispose(); t.line.material.dispose(); } }
  tracers = tracers.filter(t => t.life > 0);
  for (const f of flashes) {
    f.life -= dt;
    const k = Math.max(0, f.life / f.max);
    f.s.material.opacity = k; f.s.scale.setScalar(f.size * (1.4 - k * 0.4));
    if (f.life <= 0) { scene.remove(f.s); f.s.material.dispose(); }
  }
  flashes = flashes.filter(f => f.life > 0);
}
