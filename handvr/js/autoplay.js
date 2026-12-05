// 자동 플레이 (봇): 카메라·AI 없이 가짜 손 인식 결과를 만들어 화면 속 손이 저절로 움직이게 한다.
// Tracker 와 같은 모양(update/handResult/video …)이라 main.js 의 손 처리 과정을 그대로 탄다.
// 결과 형식은 MediaPipe HandLandmarker 와 같다: landmarks(카메라 영상 0~1), worldLandmarks(m, x 오른쪽·y 아래·z 멀어짐)

const W = 640, H = 480;
const F = (W / 2) / Math.tan((62 * Math.PI / 180) / 2); // hands.js 의 WEBCAM_HFOV 와 같은 초점거리

// 손가락: [뿌리 위치(x, y), 벌림 각도(rad), 마디 길이 3개]  — 오른손, 손바닥이 카메라를 봄
const FING = [
  [[0.028, -0.085], 0.10, [0.039, 0.024, 0.021]], // 검지
  [[0.006, -0.090], 0.00, [0.044, 0.028, 0.023]], // 중지
  [[-0.015, -0.083], -0.09, [0.041, 0.027, 0.022]], // 약지
  [[-0.033, -0.071], -0.20, [0.033, 0.020, 0.019]], // 새끼
];

// 동작: 손가락 굽힘 [엄지, 검지, 중지, 약지, 새끼] (0 = 펴짐, 1 = 접힘)
const GESTURES = [
  { name: '🖐 손바닥', c: [0, 0, 0, 0, 0] },
  { name: '✊ 주먹', c: [1, 1, 1, 1, 1] },
  { name: '☝️ 검지', c: [1, 0, 1, 1, 1] },
  { name: '✌️ 브이', c: [1, 0, 0, 1, 1] },
  { name: '👍 엄지척', c: [0, 1, 1, 1, 1], thumbsUp: true },
  { name: '🤏 집기', c: [0.55, 0.55, 0.1, 0.1, 0.1] },
  { name: '🤟 사랑해', c: [0, 0, 1, 1, 0] },
  { name: '👋 손 흔들기', c: [0, 0, 0, 0, 0], wave: true },
  { name: '🎹 피아노', c: [0.2, 0.3, 0.3, 0.3, 0.3], piano: true },
  { name: '🔢 숫자 세기', c: [1, 1, 1, 1, 1], count: true },
];
const HOLD = 2.6; // 동작 하나 길이(초)

const lerp = (a, b, k) => a + (b - a) * k;
const smooth = k => k * k * (3 - 2 * k);

// 3D 벡터 도우미 (배열 [x, y, z])
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
function rotY(v, a) { const c = Math.cos(a), s = Math.sin(a); return [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c]; }
function rotX(v, a) { const c = Math.cos(a), s = Math.sin(a); return [v[0], v[1] * c - v[2] * s, v[1] * s + v[2] * c]; }
function rotZ(v, a) { const c = Math.cos(a), s = Math.sin(a); return [v[0] * c - v[1] * s, v[0] * s + v[1] * c, v[2]]; }

// 오른손 21 관절 (손목 원점, m). curl: 손가락별 굽힘 0~1
function buildRightHand(curl) {
  const P = Array.from({ length: 21 }, () => [0, 0, 0]);
  // 엄지: 손목 옆에서 바깥·위로, 접으면 손바닥 앞(카메라 쪽, -z)을 지나 새끼 쪽으로
  const t = curl[0];
  P[1] = [0.022, -0.022, -0.008];
  let dir = [lerp(0.72, 0.15, t), lerp(-0.66, -0.55, t), lerp(-0.2, -0.82, t)];
  const tl = [0.035, 0.031, 0.026];
  let p = P[1];
  for (let j = 0; j < 3; j++) {
    const n = Math.hypot(...dir); dir = mul(dir, 1 / n);
    p = add(p, mul(dir, tl[j]));
    P[2 + j] = p;
    // 끝 마디로 갈수록 손바닥 쪽으로 더 꺾음
    dir = add(rotZ(dir, t * 0.55), [0, 0, -t * 0.35]);
  }
  // 네 손가락: 손바닥 평면에서 위(-y)로 뻗고, 굽히면 손바닥 쪽(-z)으로 말림
  FING.forEach(([[bx, by], spread, len], f) => {
    const k = curl[f + 1];
    const base = 5 + f * 4;
    P[base] = [bx, by, 0];
    const sp = spread * (1 - k * 0.8);
    const flex = [k * 1.45, k * 1.65, k * 1.0]; // MCP, PIP, DIP 각도(rad)
    let ang = 0, q = P[base];
    for (let j = 0; j < 3; j++) {
      ang += flex[j];
      const d = [Math.sin(sp) * Math.cos(ang), -Math.cos(sp) * Math.cos(ang), -Math.sin(ang)];
      q = add(q, mul(d, len[j]));
      P[base + 1 + j] = q;
    }
  });
  return P;
}

export class AutoTracker {
  constructor() {
    this.auto = true;
    this.video = { videoWidth: W, videoHeight: H };
    this.ready = true;
    this.mode = '자동';
    this.handResult = null;
    this.poseResult = null;
    this.frame = 0;
    this.rate = 30;
    this.interval = 33;
    this.label = '';
    this._next = 0;
    this._t0 = performance.now();
    this._prevCurl = { L: GESTURES[0].c, R: GESTURES[0].c };
  }

  update(now) {
    if (now < this._next) return false;
    this._next = now + 33;
    this.frame++;
    this.handResult = this.make(Math.max(0, now - this._t0) / 1000);
    return true;
  }

  // 한 손(side)의 굽힘·자세를 시간 t(초)에 맞춰 정한다. 왼손은 반 박자 늦게 다른 동작
  pose(t, side) {
    const off = side === 'L' ? HOLD * 0.5 + GESTURES.length * HOLD * 0.37 : 0;
    const tt = t + off;
    const idx = Math.floor(tt / HOLD) % GESTURES.length;
    const g = GESTURES[idx], prev = GESTURES[(idx + GESTURES.length - 1) % GESTURES.length];
    const ph = (tt % HOLD) / HOLD;
    const k = smooth(Math.min(1, ph / 0.3)); // 앞 30% 동안 이전 동작 → 이번 동작
    let target = g.c;
    if (g.piano) { // 손가락이 차례로 건반을 누름
      target = g.c.map((v, i) => (i === 0 ? v : v + 0.45 * Math.max(0, Math.sin(tt * 9 - i * 1.3))));
    } else if (g.count) { // 1 → 5 손가락 펴기
      const n = Math.min(5, Math.floor(ph * 6));
      const order = [1, 2, 3, 4, 0];
      target = [1, 1, 1, 1, 1];
      for (let i = 0; i < n; i++) target[order[i]] = 0;
    }
    const curl = target.map((v, i) => lerp(prev.c[i], v, k));
    // 손 위치: 천천히 8자, 흔들기는 좌우로 빠르게
    const sx = side === 'R' ? 1 : -1;
    let yaw = 0.25 * Math.sin(tt * 0.7), pitch = 0.15 * Math.sin(tt * 0.9 + 1), roll = 0.12 * Math.sin(tt * 0.5);
    if (g.wave) roll += 0.45 * Math.sin(tt * 8) * k;
    if (g.thumbsUp) roll -= 1.45 * k; // 손을 옆으로 세워 엄지가 위로 (왼손은 아래에서 거울로 뒤집힘)
    return {
      name: g.name, curl, yaw, pitch, roll,
      x: 0.5 - sx * (0.2 + 0.05 * Math.sin(tt * 0.6)),
      y: 0.58 + 0.07 * Math.sin(tt * 1.2 + (side === 'R' ? 0 : 2)),
      z: 0.5 + 0.06 * Math.sin(tt * 0.45),
    };
  }

  make(t) {
    const res = { landmarks: [], worldLandmarks: [], handedness: [] };
    const names = [];
    for (const side of ['R', 'L']) {
      const p = this.pose(t, side);
      names.push(`${side === 'R' ? '오른손' : '왼손'} ${p.name}`);
      let pts = buildRightHand(p.curl);
      // 손목 기준 회전 → 손바닥 중심(중지 뿌리)을 원점으로
      pts = pts.map(v => rotY(rotX(rotZ(v, p.roll), p.pitch), p.yaw));
      if (side === 'L') pts = pts.map(v => [-v[0], v[1], v[2]]); // 왼손 = 오른손 거울상
      const c = pts[9];
      const wl = pts.map(v => ({ x: v[0] - c[0], y: v[1] - c[1], z: v[2] - c[2] }));
      // 카메라 영상 좌표: 중지 뿌리가 (x, y), 거리 z m 에 오도록 원근 투영
      const lm = wl.map(v => {
        const zz = p.z + v.z;
        return { x: p.x + (v.x * F / zz) / W, y: p.y + (v.y * F / zz) / H, z: v.z };
      });
      res.landmarks.push(lm);
      res.worldLandmarks.push(wl);
      res.handedness.push([{ categoryName: side === 'R' ? 'Right' : 'Left', score: 0.95 }]);
    }
    this.label = names.join(' · ');
    return res;
  }
}
