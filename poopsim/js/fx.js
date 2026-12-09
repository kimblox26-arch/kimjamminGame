// 파티클 효과: 물튀김, 땀, 냄새, 반짝이
import * as THREE from 'three';
import { dotTexture, starTexture, stinkTexture } from './textures.js';

export class FX {
  constructor(scene) {
    this.scene = scene; this.list = [];
    this.tex = { dot: dotTexture(), star: starTexture(), stink: stinkTexture() };
  }
  spawn({ tex = 'dot', pos, vel = new THREE.Vector3(), color = 0xffffff, size = 0.05, life = 1, grav = 0, grow = 0, opacity = 1, additive = false, drag = 0 }) {
    const m = new THREE.SpriteMaterial({ map: this.tex[tex], color, transparent: true, opacity, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });
    const s = new THREE.Sprite(m); s.position.copy(pos); s.scale.setScalar(size); this.scene.add(s);
    this.list.push({ s, vel: vel.clone(), life, max: life, grav, grow, size, opacity, drag });
  }
  splash(p, n = 22, power = 1) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, sp = (0.4 + Math.random() * 0.9) * power;
      this.spawn({ pos: p.clone().add(new THREE.Vector3(0, 0.02, 0)), vel: new THREE.Vector3(Math.cos(a) * sp * 0.5, 1 + Math.random() * 1.4 * power, Math.sin(a) * sp * 0.5), color: 0xcfefff, size: 0.018 + Math.random() * 0.02, life: 0.6 + Math.random() * 0.3, grav: 6, opacity: 0.85 });
    }
  }
  sweat(head) {
    const side = Math.random() < 0.5 ? -1 : 1;
    this.spawn({ pos: head.clone().add(new THREE.Vector3(side * 0.1, 0.06, 0.05)), vel: new THREE.Vector3(side * 0.3, 0.4, 0.1), color: 0x8fd6ff, size: 0.03, life: 0.7, grav: 3 });
  }
  stink(p) {
    this.spawn({ tex: 'stink', pos: p.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.15, 0.1, (Math.random() - 0.5) * 0.1)), vel: new THREE.Vector3(0, 0.25, 0), color: 0x9adf4a, size: 0.14, life: 2.2, grow: 0.06, opacity: 0.55 });
  }
  sparkle(p, color = 0xffe680, r = 0.2) {
    this.spawn({ tex: 'star', pos: p.clone().add(new THREE.Vector3((Math.random() - 0.5) * r, Math.random() * r, (Math.random() - 0.5) * r)), vel: new THREE.Vector3(0, 0.15, 0), color, size: 0.06 + Math.random() * 0.05, life: 0.9, additive: true });
  }
  burst(p, color, n = 30) {
    for (let i = 0; i < n; i++) {
      const v = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.8 + 0.2, Math.random() - 0.5).normalize().multiplyScalar(1 + Math.random() * 1.5);
      this.spawn({ tex: 'star', pos: p, vel: v, color, size: 0.07, life: 0.9 + Math.random() * 0.4, grav: 1.5, additive: true, drag: 2 });
    }
  }
  update(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i]; p.life -= dt;
      if (p.life <= 0) { this.scene.remove(p.s); p.s.material.dispose(); this.list.splice(i, 1); continue; }
      p.vel.y -= p.grav * dt; if (p.drag) p.vel.multiplyScalar(1 - Math.min(1, p.drag * dt));
      p.s.position.addScaledVector(p.vel, dt);
      p.s.scale.setScalar(p.size + p.grow * (p.max - p.life));
      p.s.material.opacity = p.opacity * Math.min(1, p.life / (p.max * 0.4));
    }
  }
}
