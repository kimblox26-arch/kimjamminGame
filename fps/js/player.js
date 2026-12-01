// DUSKLINE — 입력(키보드/마우스/터치) + 플레이어 이동·충돌
import * as THREE from 'three';

export class Input {
  constructor(canvas, root) {
    this.k = {}; this.lx = 0; this.ly = 0; this.mx = 0; this.my = 0;
    this.fire = false; this.ads = false; this.sprint = false; this._jump = false; this._reload = false;
    this.sens = 1; this.lookMul = 1; this.locked = false; this.stickId = null;
    this.touch = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 1;
    addEventListener('keydown', e => {
      this.k[e.code] = true;
      if (e.code === 'Space') { this._jump = true; e.preventDefault(); }
      if (e.code === 'KeyR') this._reload = true;
      this._keys();
    });
    addEventListener('keyup', e => { this.k[e.code] = false; this._keys(); });
    addEventListener('blur', () => { this.k = {}; this.fire = false; this._keys(); });
    canvas.addEventListener('mousedown', e => { if (!this.locked) return; if (e.button === 0) this.fire = true; if (e.button === 2) this.ads = true; });
    addEventListener('mouseup', e => { if (e.button === 0) this.fire = false; if (e.button === 2) this.ads = false; });
    addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('mousemove', e => {
      if (!this.locked) return;
      const k = 0.0021 * this.sens * this.lookMul;
      this.lx += e.movementX * k; this.ly += e.movementY * k;
    });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === canvas;
      if (!this.locked) { this.fire = false; this.ads = false; this.onUnlock?.(); }
    });
    if (this.touch) this._touch(root);
  }
  _keys() {
    if (this.stickId !== null) return;
    const k = this.k;
    this.mx = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0);
    this.my = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0);
    this.sprint = !!(k.ShiftLeft || k.ShiftRight);
  }
  _touch(root) {
    root.classList.add('on');
    const stick = root.querySelector('#stick'), knob = root.querySelector('#knob'), fireB = root.querySelector('#bFire');
    const R = 56, TS = 0.0052;
    let sx = 0, sy = 0, lx = 0, ly = 0;
    this.lookId = null; this.fireId = null;
    root.addEventListener('pointerdown', e => {
      if (e.target !== root) return;
      if (e.clientX < innerWidth * 0.4 && this.stickId === null) {
        this.stickId = e.pointerId; sx = e.clientX; sy = e.clientY;
        stick.style.left = sx + 'px'; stick.style.top = sy + 'px'; stick.classList.add('act');
      } else if (this.lookId === null) { this.lookId = e.pointerId; lx = e.clientX; ly = e.clientY; }
    });
    root.addEventListener('pointermove', e => {
      const id = e.pointerId;
      if (id === this.stickId) {
        let dx = e.clientX - sx, dy = e.clientY - sy; const l = Math.hypot(dx, dy);
        if (l > R) { dx *= R / l; dy *= R / l; }
        knob.style.transform = `translate(${dx}px,${dy}px)`;
        this.mx = dx / R; this.my = -dy / R; this.sprint = this.my > 0.9;
      } else if (id === this.lookId || id === this.fireId) {
        const k = TS * this.sens * this.lookMul;
        this.lx += (e.clientX - lx) * k; this.ly += (e.clientY - ly) * k; lx = e.clientX; ly = e.clientY;
      }
    });
    const up = e => {
      const id = e.pointerId;
      if (id === this.stickId) { this.stickId = null; this.mx = this.my = 0; this.sprint = false; stick.classList.remove('act'); stick.style.left = stick.style.top = ''; knob.style.transform = ''; }
      if (id === this.lookId) this.lookId = null;
      if (id === this.fireId) { this.fireId = null; this.fire = false; fireB.classList.remove('act'); }
    };
    root.addEventListener('pointerup', up); root.addEventListener('pointercancel', up);
    const btn = (sel, fn) => root.querySelector(sel).addEventListener('pointerdown', e => { e.preventDefault(); fn(e); });
    btn('#bFire', e => {
      this.fireId = e.pointerId; lx = e.clientX; ly = e.clientY; this.fire = true; fireB.classList.add('act');
    });
    btn('#bAds', e => { this.ads = !this.ads; e.currentTarget.classList.toggle('act', this.ads); });
    btn('#bReload', () => { this._reload = true; });
    btn('#bJump', () => { this._jump = true; });
  }
  takeLook() { const r = [this.lx, this.ly]; this.lx = this.ly = 0; return r; }
  takeJump() { const j = this._jump; this._jump = false; return j; }
  takeReload() { const r = this._reload; this._reload = false; return r; }
  clear() { this.lx = this.ly = 0; this._jump = this._reload = false; this.fire = false; if (!this.touch) this.ads = false; }
}

const H = 1.75, EYE = 1.62, RAD = 0.35;

export class Player {
  constructor() { this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.reset(); }
  reset() {
    this.pos.set(4, 0, 19); this.vel.set(0, 0, 0);
    this.yaw = 0; this.pitch = 0; this.hp = 100; this.onGround = true; this.hurtT = 99;
    this.bob = 0; this.stepS = 0; this.dip = 0; this.shake = 0; this.recoil = 0; this.tilt = 0;
    this.sprinting = false; this.moving = 0; this.dlx = 0; this.dly = 0;
  }
  update(dt, inp, world, sfx, ads) {
    const [lx, ly] = inp.takeLook();
    this.dlx = lx; this.dly = ly;
    this.yaw -= lx; this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch - ly));

    const mx = inp.mx, my = inp.my, sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    let wx = -sy * my + cy * mx, wz = -cy * my - sy * mx;
    const wl = Math.hypot(wx, wz); if (wl > 1) { wx /= wl; wz /= wl; }
    this.sprinting = inp.sprint && my > 0.5 && !ads && !inp.fire;
    const spd = ads ? 3.0 : this.sprinting ? 7.4 : 5.0;
    const k = 1 - Math.exp(-(this.onGround ? 14 : 2.5) * dt);
    this.vel.x += (wx * spd - this.vel.x) * k; this.vel.z += (wz * spd - this.vel.z) * k;
    if (inp.takeJump() && this.onGround) { this.vel.y = 6.0; this.onGround = false; sfx.step(true); }
    this.vel.y -= 19 * dt;

    const p = this.pos, y0 = p.y, step = this.onGround ? 0.45 : 0.08;
    p.x += this.vel.x * dt; p.z += this.vel.z * dt;
    world.pushCircle(p, RAD, p.y + step, p.y + H);
    p.y += this.vel.y * dt;
    const g = world.groundAt(p.x, p.z, 0.22, Math.max(y0, p.y) + step);
    if (p.y <= g) {
      if (this.vel.y < -8) { this.dip = Math.min(0.22, -this.vel.y * 0.018); sfx.land(); }
      if (this.onGround && g - y0 > 0.05) this.stepS -= g - y0;
      p.y = g; this.vel.y = 0; this.onGround = true;
    } else if (this.onGround && this.vel.y <= 0 && p.y - g < 0.5) {
      this.stepS += p.y - g; p.y = g; this.vel.y = 0;
    } else this.onGround = false;
    const ce = world.ceilAt(p.x, p.z, 0.22, y0 + H - 0.05);
    if (p.y + H > ce) { p.y = ce - H; if (this.vel.y > 0) this.vel.y = 0; }

    this.stepS *= Math.exp(-12 * dt); this.dip *= Math.exp(-7 * dt);
    this.shake *= Math.exp(-6 * dt); this.recoil *= Math.exp(-9 * dt);
    this.tilt += (-mx * 0.018 - this.tilt) * (1 - Math.exp(-8 * dt));
    const hs = Math.hypot(this.vel.x, this.vel.z);
    this.moving = this.onGround ? Math.min(1, hs / 5) : 0;
    if (this.onGround && hs > 0.5) {
      const prev = this.bob; this.bob += hs * dt * 1.75;
      if (Math.floor(prev / Math.PI) !== Math.floor(this.bob / Math.PI)) sfx.step(false, this.sprinting);
    }
    this.hurtT += dt;
    if (this.hurtT > 4.5 && this.hp < 100) this.hp = Math.min(100, this.hp + 14 * dt);
  }
  hurt(n) { this.hp -= n; this.hurtT = 0; this.shake = Math.min(1.2, this.shake + n / 25); }
  applyCamera(cam, adsT) {
    const b = this.moving * (1 - adsT * 0.7), cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
    const bx = Math.cos(this.bob) * 0.03 * b, by = Math.sin(this.bob * 2) * 0.04 * b;
    const s = this.shake;
    cam.position.set(this.pos.x + cy * bx, this.pos.y + EYE + by + this.stepS - this.dip, this.pos.z - sy * bx);
    cam.rotation.set(this.pitch + this.recoil + (Math.random() - 0.5) * s * 0.03, this.yaw + (Math.random() - 0.5) * s * 0.03, this.tilt, 'YXZ');
  }
}
