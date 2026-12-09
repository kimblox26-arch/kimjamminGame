// 상점 주인 "똥개" (시바견 스타일)
import * as THREE from 'three';
import { labelTexture } from './textures.js';

export class Dog {
  constructor() {
    this.root = new THREE.Group();
    const P = o => new THREE.MeshPhysicalMaterial(o);
    const fur = P({ color: 0xc97a34, roughness: 0.85, sheen: 1, sheenColor: 0xffc890, sheenRoughness: 0.5 });
    const cream = P({ color: 0xf3e3c8, roughness: 0.9, sheen: 1, sheenColor: 0xffffff, sheenRoughness: 0.6 });
    const black = P({ color: 0x111111, roughness: 0.15, clearcoat: 1 });
    const pink = P({ color: 0xe0707a, roughness: 0.35, clearcoat: 0.6 });
    const red = P({ color: 0xc62020, roughness: 0.5 }), gold = P({ color: 0xffc23a, metalness: 1, roughness: 0.25 });
    const add = (par, geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; par.add(m); return m; };
    const grp = (par, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); par.add(g); return g; };
    const sph = (r, w = 24, h = 16) => new THREE.SphereGeometry(r, w, h);

    this.bodyG = grp(this.root, 0, 0, 0);
    const body = add(this.bodyG, new THREE.CapsuleGeometry(0.155, 0.32, 8, 20), fur, 0, 0.4, 0); body.rotation.x = Math.PI / 2;
    add(this.bodyG, sph(0.13), cream, 0, 0.36, 0.17).scale.set(1, 1.1, 0.9);
    // 다리
    this.legs = [];
    for (const [x, z] of [[0.09, 0.17], [-0.09, 0.17], [0.09, -0.17], [-0.09, -0.17]]) {
      const lg = grp(this.bodyG, x, 0.33, z);
      add(lg, new THREE.CapsuleGeometry(0.045, 0.2, 6, 12), fur, 0, -0.15, 0);
      add(lg, sph(0.05), cream, 0, -0.3, 0.015).scale.set(1, 0.6, 1.3);
      this.legs.push(lg);
    }
    // 목/머리
    this.neck = grp(this.bodyG, 0, 0.5, 0.2);
    add(this.neck, new THREE.TorusGeometry(0.085, 0.022, 10, 24), red, 0, 0.0, 0).rotation.x = Math.PI / 2 - 0.4;
    add(this.neck, new THREE.CylinderGeometry(0.025, 0.025, 0.008, 16), gold, 0, -0.06, 0.08).rotation.x = Math.PI / 2;
    this.head = grp(this.neck, 0, 0.12, 0.06);
    add(this.head, sph(0.135, 32, 24), fur).scale.set(1, 0.95, 0.95);
    add(this.head, sph(0.1), cream, 0, -0.04, 0.07).scale.set(1.1, 0.7, 1);
    const snout = add(this.head, sph(0.07), cream, 0, -0.035, 0.13); snout.scale.set(0.9, 0.7, 1.1);
    add(this.head, sph(0.026), black, 0, -0.015, 0.205).scale.set(1.2, 0.85, 0.8);
    this.jaw = grp(this.head, 0, -0.065, 0.07);
    add(this.jaw, sph(0.05), cream, 0, -0.005, 0.06).scale.set(1, 0.45, 1.1);
    this.tongue = add(this.jaw, sph(0.03), pink, 0, -0.01, 0.1); this.tongue.scale.set(0.9, 0.3, 1.4);
    for (const s of [-1, 1]) {
      add(this.head, sph(0.022), black, s * 0.055, 0.03, 0.115);
      add(this.head, sph(0.007), P({ color: 0xffffff, emissive: 0xffffff }), s * 0.05, 0.038, 0.135);
      add(this.head, sph(0.014), cream, s * 0.05, 0.075, 0.105);
      const ear = add(this.head, new THREE.ConeGeometry(0.05, 0.11, 4), fur, s * 0.075, 0.13, -0.01);
      ear.rotation.set(-0.15, Math.PI / 4, s * -0.35); ear.scale.set(1, 1, 0.45);
      add(ear, new THREE.ConeGeometry(0.03, 0.07, 4), pink, 0, -0.01, 0.012).scale.set(1, 1, 0.5);
    }
    // 꼬리 (말린 꼬리)
    this.tail = grp(this.bodyG, 0, 0.5, -0.22);
    const tl = add(this.tail, new THREE.TorusGeometry(0.075, 0.035, 10, 20, Math.PI * 1.5), fur, 0, 0.08, -0.02);
    tl.rotation.set(0, Math.PI / 2, 0);
    // 이름표
    const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: labelTexture('똥개', { bg: 'rgba(20,24,30,.8)', fg: '#ffd23a', size: 46, w: 200, h: 80, border: '#ffd23a' }), depthTest: true }));
    tag.scale.set(0.45, 0.18, 1); tag.position.set(0, 1.05, 0); this.root.add(tag);
    this.t = 0; this.barkT = 0; this.excite = 0;
  }
  bark() { this.barkT = 0.65; this.excite = 1; }
  update(dt, playerPos) {
    this.t += dt; const t = this.t;
    const wp = this.root.position, dx = playerPos.x - wp.x, dz = playerPos.z - wp.z, d = Math.hypot(dx, dz);
    const near = d < 4.5;
    this.excite = Math.max(near ? 0.5 : 0, this.excite - dt * 0.3);
    this.tail.rotation.y = Math.sin(t * (6 + this.excite * 14)) * (0.3 + this.excite * 0.4);
    this.bodyG.scale.y = 1 + Math.sin(t * (this.excite > 0.4 ? 9 : 2.5)) * 0.012;
    // 플레이어 바라보기
    const want = near ? Math.atan2(dx, dz) - this.root.rotation.y : Math.sin(t * 0.3) * 0.4;
    const yaw = Math.max(-0.9, Math.min(0.9, Math.atan2(Math.sin(want), Math.cos(want))));
    this.neck.rotation.y += (yaw - this.neck.rotation.y) * (1 - Math.exp(-dt * 5));
    this.head.rotation.z = Math.sin(t * 1.3) * 0.08 + (near ? 0.12 : 0);
    // 짖기 / 헥헥
    let jaw = this.excite > 0.4 ? 0.15 + Math.abs(Math.sin(t * 10)) * 0.12 : 0.05;
    if (this.barkT > 0) {
      this.barkT -= dt; const k = this.barkT % 0.3;
      jaw = k > 0.12 ? 0.55 : 0.1; this.head.rotation.x = -(k > 0.12 ? 0.25 : 0);
      this.bodyG.position.y = k > 0.12 ? 0.02 : 0;
    } else { this.head.rotation.x *= 0.9; this.bodyG.position.y *= 0.8; }
    this.jaw.rotation.x += (jaw - this.jaw.rotation.x) * (1 - Math.exp(-dt * 20));
    this.tongue.visible = this.excite > 0.4 || this.barkT > 0;
  }
  headWorld(v = new THREE.Vector3()) { return this.head.getWorldPosition(v); }
}
