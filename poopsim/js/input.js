// 키보드 + 가상 조이스틱 입력
export class Input {
  constructor(joy) {
    this.keys = new Set();
    this.jx = 0; this.jy = 0; this.pid = null;
    addEventListener('keydown', e => { this.keys.add(e.code); });
    addEventListener('keyup', e => { this.keys.delete(e.code); });
    addEventListener('blur', () => { this.keys.clear(); this.release(); });

    this.joy = joy; this.knob = joy.querySelector('.knob');
    const R = () => joy.getBoundingClientRect();
    const move = e => {
      const r = R(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, max = r.width * 0.38;
      let dx = e.clientX - cx, dy = e.clientY - cy;
      const d = Math.hypot(dx, dy);
      if (d > max) { dx *= max / d; dy *= max / d; }
      this.jx = dx / max; this.jy = dy / max;
      this.knob.style.transform = `translate(${dx}px, ${dy}px)`;
    };
    joy.addEventListener('pointerdown', e => {
      e.preventDefault(); e.stopPropagation();
      this.pid = e.pointerId; joy.setPointerCapture(e.pointerId); joy.classList.add('active'); move(e);
    });
    joy.addEventListener('pointermove', e => { if (e.pointerId === this.pid) move(e); });
    const up = e => { if (e.pointerId === this.pid) this.release(); };
    joy.addEventListener('pointerup', up);
    joy.addEventListener('pointercancel', up);
  }
  release() {
    this.pid = null; this.jx = this.jy = 0;
    this.knob.style.transform = ''; this.joy.classList.remove('active');
  }
  // 화면 기준 이동 벡터 (x: 오른쪽, z: 아래쪽 = 카메라 쪽)
  move() {
    const k = this.keys;
    let x = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    let z = (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0);
    x += this.jx; z += this.jy;
    let m = Math.hypot(x, z);
    if (m > 1) { x /= m; z /= m; m = 1; }
    if (m < 0.08) return { x: 0, z: 0, m: 0 };
    return { x, z, m, run: k.has('ShiftLeft') || k.has('ShiftRight') };
  }
}
