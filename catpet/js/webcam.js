// 웹캠 손 인식 → 화면 속 손 조종 (handvr 의 MediaPipe 추적기 재사용)
// 펼친 손 = 고양이에 손을 얹고 쓰다듬기, 반쯤 구부림 = 손가락으로 긁어주기, 주먹 = 손 떼기
import { Tracker } from '../../handvr/js/tracking.js';

const box = document.getElementById('camBox'), video = document.createElement('video');
video.playsInline = true; video.muted = true; video.autoplay = true; box.querySelector('.cam-view').prepend(video);
const dots = box.querySelector('canvas'), dx = dots.getContext('2d'), msg = box.querySelector('.cam-msg');
const tr = new Tracker(video);
const state = { on: false, ready: false, hand: null, lost: 0 };
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
let raf = 0, sm = null, lastSeen = 0;

function say(t) { msg.textContent = t; }
async function start() {
  if (state.on) return; state.on = true; box.classList.add('on'); say('카메라 켜는 중…');
  try {
    await tr.startCamera(); say('손 인식 준비 중… (처음엔 조금 걸려요)');
    if (!tr.hands && !tr.workerReady) await tr.loadHands();
    state.ready = true; say('손바닥을 펴서 화면 쪽으로 보여주세요');
    loop();
  } catch (e) {
    console.warn(e); state.on = false; box.classList.remove('on');
    const why = e.name === 'NotAllowedError' ? '카메라 권한이 거부됐어요' : e.name === 'NotFoundError' ? '카메라를 찾지 못했어요'
      : location.protocol === 'file:' ? '파일로 열면 카메라를 쓸 수 없어요 (웹 서버로 열어 주세요)' : '카메라를 켜지 못했어요';
    window.dispatchEvent(new CustomEvent('camerror', { detail: why }));
  }
}
function stop() {
  state.on = false; state.ready = false; state.hand = null; cancelAnimationFrame(raf); box.classList.remove('on');
  const s = video.srcObject; if (s) s.getTracks().forEach(t => t.stop()); video.srcObject = null;
}
function loop() {
  if (!state.on) return;
  raf = requestAnimationFrame(loop);
  const now = performance.now();
  if (tr.update(now)) process(tr.handResult, now);
  if (state.hand && now - lastSeen > 350) { state.hand = null; sm = null; say('손이 안 보여요 — 카메라 앞에 손을 보여주세요'); }
}
function process(res, now) {
  const all = res && res.landmarks; if (!all || !all.length) return;
  // 가장 큰 손 하나
  let lm = all[0], best = 0;
  for (const l of all) { const s = dist(l[0], l[9]); if (s > best) { best = s; lm = l; } }
  const ar = video.videoWidth / Math.max(1, video.videoHeight);
  const P = i => ({ x: 1 - lm[i].x, y: lm[i].y }); // 거울 모드
  const curls = [0, 1, 2, 3, 4].map(f => {
    const tip = [4, 8, 12, 16, 20][f], mcp = [2, 5, 9, 13, 17][f], w = lm[0];
    const r = (Math.hypot((lm[tip].x - w.x) * ar, lm[tip].y - w.y)) / Math.max(1e-4, Math.hypot((lm[mcp].x - w.x) * ar, lm[mcp].y - w.y));
    return f === 0 ? Math.min(1, Math.max(0, (1.75 - r) / 0.5)) : Math.min(1, Math.max(0, (1.85 - r) / 0.85));
  });
  const open = 1 - (curls[1] + curls[2] + curls[3] + curls[4]) / 4;
  const w = P(0), m = P(9), c = { x: (w.x + m.x * 3) / 4, y: (w.y + m.y * 3) / 4 };
  // 카메라 가운데 70% 를 화면 전체로
  const sx = Math.min(1.05, Math.max(-0.05, (c.x - 0.15) / 0.7)), sy = Math.min(1.1, Math.max(-0.05, (c.y - 0.12) / 0.7));
  const ang = Math.atan2((m.x - w.x) * ar, -(m.y - w.y));
  const k = sm ? 0.55 : 1;
  sm = sm || { x: sx, y: sy, ang, open, curls: curls.slice() };
  sm.x += (sx - sm.x) * k; sm.y += (sy - sm.y) * k; sm.ang += (ang - sm.ang) * k; sm.open += (open - sm.open) * 0.5;
  for (let i = 0; i < 5; i++) sm.curls[i] += (curls[i] - sm.curls[i]) * 0.5;
  const touch = sm.open > 0.25, scratch = sm.open < 0.62 && touch ? 1 : 0;
  state.hand = { x: sm.x, y: sm.y, ang: sm.ang, touch, scratch, curls: sm.curls };
  if (!lastSeen || now - lastSeen > 350) say(touch ? '쓰다듬는 중 — 주먹을 쥐면 손을 떼요' : '손을 펴면 고양이를 쓰다듬어요');
  lastSeen = now;
  // 미리보기 위 관절 점
  dots.width = dots.clientWidth; dots.height = dots.clientHeight;
  dx.fillStyle = touch ? '#ffd2e0' : '#ffffff';
  for (let i = 0; i < 21; i++) { const p = P(i); dx.beginPath(); dx.arc(p.x * dots.width, p.y * dots.height, 2.2, 0, 6.283); dx.fill(); }
}
window.Webcam = { start, stop, state };
