// 아주 작은 트윈/대기 도우미 (게임 루프에서 update 호출)
export const ease = {
  linear: t => t,
  inOut: t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  out: t => 1 - Math.pow(1 - t, 3),
  in: t => t * t * t,
  back: t => { const c = 1.70158, c3 = c + 1; return 1 + c3 * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); },
};

export class Tweens {
  constructor() { this.list = []; }
  tween(dur, fn, e = ease.inOut) {
    return new Promise(res => this.list.push({ t: 0, dur: Math.max(dur, 1e-4), fn, e, res }));
  }
  wait(dur) { return this.tween(dur, () => {}); }
  update(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const w = this.list[i];
      w.t += dt;
      const k = Math.min(w.t / w.dur, 1);
      w.fn(w.e(k), k);
      if (k >= 1) { this.list.splice(i, 1); w.res(); }
    }
  }
}
