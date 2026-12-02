// 실사 3D 손·팔 (handvr 의 조각 모델 arm.glb + PBR 텍스처 재사용, CC BY 4.0 — handvr/models/LICENSE.md)
// 메인 2D 장면 위에 투명 WebGL 캔버스로 겹쳐 그린다. 그림자는 바닥 평면(ShadowMaterial)에 떨어진다.
import * as THREE from 'three';
import { loadHandRigs, setSkinTone } from '../../handvr/js/hand-rig.js';

const FN = ['thumb', 'index-finger', 'middle-finger', 'ring-finger', 'pinky-finger'];
const CHAIN = FN.map((n, f) => (f === 0 ? ['thumb-metacarpal', 'thumb-phalanx-proximal', 'thumb-phalanx-distal', 'thumb-tip']
  : [`${n}-phalanx-proximal`, `${n}-phalanx-intermediate`, `${n}-phalanx-distal`, `${n}-tip`]));
const FOV = 34, CAT_M = 0.55; // 고양이 1단위 = 0.45 m
const V = () => new THREE.Vector3();

const canvas = document.createElement('canvas');
canvas.id = 'hand3d';
document.getElementById('scene').after(canvas);
const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, premultipliedAlpha: true });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.setClearColor(0x000000, 0);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 20);
scene.add(new THREE.HemisphereLight(0xfff1de, 0x6b4a36, 1.25));
const key = new THREE.DirectionalLight(0xffe6c8, 2.6);
key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.radius = 6; key.shadow.bias = -0.0005; key.shadow.normalBias = 0.01;
Object.assign(key.shadow.camera, { left: -0.35, right: 0.35, top: 0.35, bottom: -0.35, near: 0.05, far: 3 });
scene.add(key, key.target);
const rim = new THREE.DirectionalLight(0xcfe0ff, 0.7); rim.position.set(-1, 1, -0.5); scene.add(rim);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.ShadowMaterial({ opacity: 0.3, color: 0x3a1e0c }));
floor.receiveShadow = true; scene.add(floor);

let rig = null, bindJ = null, ready = false, lastT = performance.now();
const arm = { toS: V() };

loadHandRigs().then(r => {
  rig = r.R; setSkinTone('light');
  rig.mesh.material.map && (rig.mesh.material.map.anisotropy = 8);
  scene.add(rig.group);
  const P = rig.bindP; bindJ = [P.wrist.clone()];
  CHAIN.forEach(ch => ch.forEach(n => bindJ.push(P[n].clone())));
  ready = true; window.Hand3D.ready = true;
}).catch(e => console.warn('3D 손 로드 실패 → 2D 손 사용', e));

// 바인드 손 좌표계 → 목표 좌표계 회전
const _m1 = new THREE.Matrix4(), _m2 = new THREE.Matrix4();
function basis(m, F, L) { return m.makeBasis(F, L, V().crossVectors(F, L)); }
function screenRay(x, y, W, H) { return V().set(x / W * 2 - 1, -(y / H * 2 - 1), 0.5).unproject(camera).normalize(); }

function render(o) {
  if (!ready) return false;
  const now = performance.now(), dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
  const { W, H, dpr } = o;
  if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
    renderer.setPixelRatio(dpr); renderer.setSize(W, H, false); camera.aspect = W / H; camera.updateProjectionMatrix();
  }
  canvas.style.opacity = o.vis;
  // 고양이 화면 크기 → 카메라에서 바닥까지 거리
  const D = H * CAT_M / (2 * o.S * Math.tan(FOV * Math.PI / 360));
  floor.position.set(0, 0, -D);
  const ray = screenRay(o.x, o.y, W, H), P = ray.clone().multiplyScalar(D / -ray.z);
  // 손 방향: 화면에서 어깨 반대쪽, 손끝은 살짝 바닥으로
  const a = o.ang, pitch = (16 - 9 * o.press) * Math.PI / 180;
  const F = V().set(Math.sin(a), Math.cos(a), 0).multiplyScalar(Math.cos(pitch)).add(V().set(0, 0, -Math.sin(pitch))).normalize();
  const Ub = rig.Ub, s = Math.sign(V().crossVectors(rig.Fb, rig.Lb).dot(Ub)) || 1;
  const Ut = V().set(0, 0, -1).addScaledVector(F, F.z).normalize();
  const N = Ut.clone().multiplyScalar(s), L = V().crossVectors(N, F).normalize();
  const R = new THREE.Matrix4().multiplyMatrices(basis(_m1, F, L), basis(_m2, rig.Fb, rig.Lb).transpose());
  const q = new THREE.Quaternion().setFromRotationMatrix(R);
  // 손가락 배(중지 둘째 마디)가 커서 지점에 닿도록
  const lift = 0.004 + 0.035 * (1 - o.press);
  const contact = V().lerpVectors(bindJ[10], bindJ[11], 0.5).sub(bindJ[0]).applyQuaternion(q);
  const Wp = P.clone().sub(contact).add(V().set(0, 0, lift + 0.009));
  const J = bindJ.map(p => p.clone().sub(bindJ[0]).applyQuaternion(q).add(Wp));
  // 손가락 포즈 (바인드 각도 + 굽힘)
  const t = o.t, pose = { fingers: [null], thumb: null }, B = rig.bindAng;
  for (let f = 1; f < 5; f++) {
    const b = B.fingers[f], w = Math.sin(t * 0.9 + f * 1.7), sc = o.scratch * (0.5 + 0.5 * Math.sin(t * 9 + f * 0.9));
    const curl = 1 - o.press * 0.75, pin = o.pinch * (f === 1 ? 0.8 : 1.3);
    pose.fingers[f] = {
      a: b.a + (f - 2.5) * (2 + 3 * o.press) + w * 1.2 - o.lag * (0.6 + 0.25 * f),
      m: b.m + 6 * curl + 3 * w + pin * 30 - o.drag * 6,
      p: b.p + 16 * curl + 4 * w + sc * 18 + pin * 55 - o.drag * 10,
      d: b.d + 10 * curl + 3 * w + sc * 10 + pin * 35 - o.drag * 6,
    };
  }
  pose.thumb = { dir: B.thumb.dir.clone(), t1: B.thumb.t1 + 8 + o.pinch * 25 + Math.sin(t * 0.8) * 3, t2: B.thumb.t2 + 6 + o.pinch * 20 };
  // 어깨: 화면 오른쪽 아래 밖, 바닥보다 카메라 쪽으로
  const sr = screenRay(W * 1.05, H * 1.55, W, H), Sh = sr.multiplyScalar(D * 0.62 / -sr.z);
  arm.toS.subVectors(Sh, J[0]);
  rig.update(J, bindJ, pose, arm, dt, null, true);
  // 조명: 왼쪽 위 창에서 들어오는 빛, 그림자 범위는 손 주변만
  key.target.position.copy(P); key.position.copy(P).add(V().set(-0.55, 0.75, 1.3));
  key.shadow.camera.updateProjectionMatrix();
  renderer.render(scene, camera);
  return true;
}
function hide() { canvas.style.opacity = 0; }
window.Hand3D = { ready: false, render, hide };
