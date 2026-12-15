// 로딩 화면: 신스웨이브 배경 + 떠다니는 음표 + 비트에 맞춰 끄덕이는 마스코트 + 진행 링/바
import { h, $ } from '../ui.js';
import { mascot } from '../icons.js';

const TIPS = ['사진 한 장만 있어도 AI가 머리와 손 위치를 찾아 움직여요.', '노래를 넣으면 AI가 BPM을 분석해서 박자에 딱 맞춰요.', '부위별로 사진을 올리면 그림이 일그러지지 않게 이어붙여 움직여요.', '오른쪽 위 AI 버튼을 눌러 "힙합 느낌으로 크게"처럼 말해보세요.', '탭 템포를 켜고 화면을 박자에 맞춰 두드리면 템포가 맞춰져요.', '만든 헤드밥은 쇼츠로 바로 게시할 수 있어요.'];

export function loadingScreen({ tasks, minMs = 3800, onDone }) {
  const el = h(`<div class="loading">
    <canvas class="ld-bg"></canvas>
    <div class="ld-center">
      <div class="ld-ring-wrap">
        <svg class="ld-ring" viewBox="0 0 220 220">
          <defs><linearGradient id="ldg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" style="stop-color:var(--ac)"/><stop offset="1" style="stop-color:var(--ac2)"/></linearGradient></defs>
          <circle class="o1" cx="110" cy="110" r="104" />
          <circle class="o2" cx="110" cy="110" r="96" />
          <circle class="trk" cx="110" cy="110" r="86" />
          <circle class="bar" cx="110" cy="110" r="86" pathLength="100" stroke-dasharray="100" stroke-dashoffset="100"/>
          <g class="orb"><circle cx="110" cy="6" r="5"/></g>
          <g class="orb o-b"><circle cx="110" cy="14" r="3.5"/></g>
        </svg>
        <div class="ld-pulse"></div><div class="ld-pulse p2"></div>
        <div class="ld-mascot">${mascot('bob')}</div>
      </div>
      <h1 class="ld-logo">${'HEADBOP'.split('').map((c, i) => `<span style="--i:${i}">${c}</span>`).join('')}</h1>
      <p class="ld-sub"><b>AI</b> 헤드밥 자동 생성기</p>
      <div class="ld-eq">${Array.from({ length: 28 }, (_, i) => `<i style="--d:${(i * 0.137 % 0.9).toFixed(2)}s;--h:${30 + (i * 37 % 70)}%"></i>`).join('')}</div>
      <div class="ld-prog"><div class="ld-fill"><span class="ld-shine"></span></div></div>
      <div class="ld-meta"><span class="ld-step">시작하는 중</span><span class="ld-pct">0%</span></div>
      <p class="ld-tip"></p>
    </div>
    <div class="ld-flash"></div>
  </div>`);
  const cv = $('.ld-bg', el), x = cv.getContext('2d');
  let raf, alive = true, shown = 0, target = 0, done = false;
  const t0 = performance.now(), BPM = 110;
  const notes = Array.from({ length: 16 }, () => ({ x: Math.random(), y: Math.random(), s: .6 + Math.random() * .9, v: .02 + Math.random() * .05, r: Math.random() * 6, k: Math.random() * 3 | 0 }));
  const stars = Array.from({ length: 90 }, () => ({ x: Math.random(), y: Math.random() * .6, z: Math.random() }));
  function note(cx, cy, s, k, col) {
    x.save(); x.translate(cx, cy); x.scale(s, s); x.fillStyle = x.strokeStyle = col; x.lineWidth = 2.4; x.lineCap = 'round';
    if (k === 2) { // 두 개 묶음 음표
      for (const ox of [0, 22]) { x.beginPath(); x.ellipse(ox, 0, 7, 5, -.4, 0, 7); x.fill(); x.beginPath(); x.moveTo(ox + 6, -2); x.lineTo(ox + 6, -30); x.stroke(); }
      x.lineWidth = 5; x.beginPath(); x.moveTo(6, -30); x.lineTo(28, -34); x.stroke();
    } else {
      x.beginPath(); x.ellipse(0, 0, 7, 5, -.4, 0, 7); x.fill(); x.beginPath(); x.moveTo(6, -2); x.lineTo(6, -32); x.stroke();
      if (k === 1) { x.beginPath(); x.moveTo(6, -32); x.quadraticCurveTo(18, -24, 14, -12); x.stroke(); }
    }
    x.restore();
  }
  function frame(now) {
    if (!alive) return;
    const W = cv.width = cv.clientWidth * Math.min(devicePixelRatio, 2), H = cv.height = cv.clientHeight * Math.min(devicePixelRatio, 2);
    const t = (now - t0) / 1000, beat = t * BPM / 60, pulse = Math.pow(1 - (beat % 1), 3);
    const cs = getComputedStyle(el), ac = cs.getPropertyValue('--ac').trim() || '#5ee6eb', ac2 = cs.getPropertyValue('--ac2').trim() || '#8a7bff';
    let g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0d0f14'); g.addColorStop(.55, '#1a1530'); g.addColorStop(1, '#0b0c10'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    for (const s of stars) { x.globalAlpha = .25 + .6 * Math.abs(Math.sin(t * (1 + s.z * 2) + s.x * 9)); x.fillStyle = '#fff'; x.fillRect(s.x * W, s.y * H, 1 + s.z * 1.6, 1 + s.z * 1.6); }
    // 지평선 태양
    const hy = H * .62, sr = Math.min(W, H) * .22;
    x.globalAlpha = .85; g = x.createLinearGradient(0, hy - sr, 0, hy); g.addColorStop(0, ac); g.addColorStop(1, ac2); x.fillStyle = g;
    x.save(); x.beginPath(); x.arc(W / 2, hy, sr, Math.PI, 0); x.clip(); x.fillRect(0, hy - sr, W, sr);
    x.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 7; i++) { const yy = hy - sr * (i / 7) ** .9 * .9; x.fillRect(0, yy - i * .8 - 1, W, 2 + i * .9); } x.restore();
    x.globalAlpha = .25 + pulse * .25; g = x.createRadialGradient(W / 2, hy, 0, W / 2, hy, sr * 2.4); g.addColorStop(0, ac); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    // 원근 그리드 바닥
    x.globalAlpha = 1; x.fillStyle = '#0b0a14'; x.fillRect(0, hy, W, H - hy);
    x.strokeStyle = ac2; x.lineWidth = 1.2 * (W / cv.clientWidth);
    for (let i = -14; i <= 14; i++) { x.globalAlpha = .5; x.beginPath(); x.moveTo(W / 2 + i * W * .02, hy); x.lineTo(W / 2 + i * W * .22, H); x.stroke(); }
    const sp = (t * .6) % 1;
    for (let i = 0; i < 14; i++) { const z = (i + sp) / 14, yy = hy + (H - hy) * z * z; x.globalAlpha = .15 + z * .6; x.beginPath(); x.moveTo(0, yy); x.lineTo(W, yy); x.stroke(); }
    // 음파
    x.globalAlpha = .55; x.strokeStyle = ac; x.lineWidth = 2 * (W / cv.clientWidth); x.beginPath();
    for (let i = 0; i <= 80; i++) { const px = i / 80 * W, a = Math.sin(i * .35 + t * 5) * Math.sin(i * .07 + t) * (8 + pulse * 22) * (W / cv.clientWidth); i ? x.lineTo(px, hy + a) : x.moveTo(px, hy + a); } x.stroke();
    // 떠다니는 음표
    for (const n of notes) { n.y -= n.v / 60; if (n.y < -.1) { n.y = 1.05; n.x = Math.random(); } x.globalAlpha = .18 + .5 * Math.sin(Math.PI * Math.min(1, Math.max(0, n.y))); note(n.x * W + Math.sin(t + n.r) * 14, n.y * H, n.s * (W / cv.clientWidth) * (1 + pulse * .12), n.k, n.k ? ac : ac2); }
    x.globalAlpha = 1;
    // 진행도 부드럽게
    const tf = Math.min(1, (now - t0) / minMs); const lim = Math.min(target, tf < 1 ? .15 + .85 * tf : 1);
    shown += (lim - shown) * .08; if (lim >= 1 && shown > .995) shown = 1;
    $('.bar', el).style.strokeDashoffset = 100 - shown * 100;
    $('.ld-fill', el).style.width = (shown * 100).toFixed(1) + '%';
    $('.ld-pct', el).textContent = Math.round(shown * 100) + '%';
    el.style.setProperty('--pulse', pulse.toFixed(3));
    if (shown === 1 && !done) finish();
    raf = requestAnimationFrame(frame);
  }
  let ti = 0; const tipEl = $('.ld-tip', el);
  const nextTip = () => { tipEl.classList.remove('show'); setTimeout(() => { tipEl.textContent = 'TIP  ' + TIPS[ti++ % TIPS.length]; tipEl.classList.add('show'); }, 250); };
  nextTip(); const tipTimer = setInterval(nextTip, 2600);
  async function run() {
    const total = tasks.reduce((a, t) => a + (t.w || 1), 0); let acc = 0;
    for (const t of tasks) {
      $('.ld-step', el).textContent = t.label;
      try { await t.run(); } catch (e) { console.warn(t.label, e); }
      acc += t.w || 1; target = acc / total; await new Promise(r => setTimeout(r, 120));
    }
    $('.ld-step', el).textContent = '준비 완료';
  }
  function finish() { done = true; el.classList.add('done'); setTimeout(() => onDone?.(), 900); }
  return {
    el,
    enter() { raf = requestAnimationFrame(frame); run(); },
    destroy() { alive = false; cancelAnimationFrame(raf); clearInterval(tipTimer); },
  };
}
