// 조이스틱 · 행동 버튼 · 키보드 · 화면 드래그(시점)
export class Input {
  constructor(canvas) {
    this.enabled = false;
    this.keys = new Set();
    this.stick = { x: 0, y: 0 };
    this.queue = [];
    this.runHeld = false;
    this.lookD = { dx: 0, dy: 0 };

    // 조이스틱
    const base = document.getElementById('stick'), knob = document.getElementById('knob');
    let sid = null;
    const moveStick = e => {
      const r = base.getBoundingClientRect(), R = r.width / 2;
      let x = e.clientX - (r.left + R), y = e.clientY - (r.top + R);
      const d = Math.hypot(x, y), m = R * 0.62;
      if (d > m) { x *= m / d; y *= m / d; }
      knob.style.transform = `translate(${x}px, ${y}px)`;
      this.stick.x = x / m; this.stick.y = -y / m;
    };
    base.addEventListener('pointerdown', e => { sid = e.pointerId; base.setPointerCapture(sid); moveStick(e); e.preventDefault(); });
    base.addEventListener('pointermove', e => { if (e.pointerId === sid) moveStick(e); });
    const endStick = e => { if (e.pointerId !== sid) return; sid = null; this.stick.x = this.stick.y = 0; knob.style.transform = ''; };
    base.addEventListener('pointerup', endStick); base.addEventListener('pointercancel', endStick);

    // 행동 버튼
    for (const b of document.querySelectorAll('[data-act]')) {
      b.addEventListener('pointerdown', e => {
        e.preventDefault(); b.classList.add('down');
        if (this.enabled) this.queue.push(b.dataset.act);
      });
      const up = () => b.classList.remove('down');
      b.addEventListener('pointerup', up); b.addEventListener('pointerleave', up); b.addEventListener('pointercancel', up);
    }

    // 시점: 터치는 드래그, 마우스는 클릭하면 포인터 고정(FPS 방식). 고정이 안 되면 드래그로 동작
    const looks = new Map();
    const locked = () => document.pointerLockElement === canvas;
    canvas.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse' && this.enabled && !locked()) canvas.requestPointerLock?.()?.catch?.(() => {});
      looks.set(e.pointerId, { x: e.clientX, y: e.clientY }); canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', e => {
      if (locked()) { this.lookD.dx += e.movementX; this.lookD.dy += e.movementY; return; }
      const p = looks.get(e.pointerId); if (!p) return;
      this.lookD.dx += e.clientX - p.x; this.lookD.dy += e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    });
    const endLook = e => looks.delete(e.pointerId);
    canvas.addEventListener('pointerup', endLook); canvas.addEventListener('pointercancel', endLook);

    // 키보드
    const KEY_ACT = { Space: 'jump', KeyC: 'slide', ControlLeft: 'slide', KeyZ: 'prone', KeyX: 'lie', KeyR: 'run', KeyF: 'flash' };
    addEventListener('keydown', e => {
      if (!this.enabled) return;
      if (e.code.startsWith('Shift')) this.runHeld = true;
      if (KEY_ACT[e.code]) { if (!e.repeat) this.queue.push(KEY_ACT[e.code]); e.preventDefault(); }
      this.keys.add(e.code);
    });
    addEventListener('keyup', e => { if (e.code.startsWith('Shift')) this.runHeld = false; this.keys.delete(e.code); });
    addEventListener('blur', () => { this.keys.clear(); this.runHeld = false; });
  }

  move() {
    if (!this.enabled) return { x: 0, y: 0 };
    const k = this.keys, has = (...c) => c.some(x => k.has(x));
    let x = this.stick.x, y = this.stick.y;
    if (has('KeyA', 'ArrowLeft')) x -= 1;
    if (has('KeyD', 'ArrowRight')) x += 1;
    if (has('KeyW', 'ArrowUp')) y += 1;
    if (has('KeyS', 'ArrowDown')) y -= 1;
    const m = Math.hypot(x, y);
    return m > 1 ? { x: x / m, y: y / m } : { x, y };
  }
  consume() { const q = this.queue; this.queue = []; return this.enabled ? q : []; }
  takeLook() { const d = this.lookD; this.lookD = { dx: 0, dy: 0 }; return this.enabled ? d : { dx: 0, dy: 0 }; }
}
