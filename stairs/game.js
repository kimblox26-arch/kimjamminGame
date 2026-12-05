'use strict';
// SKY STAIRS — 하늘 계단 (끝없는 계단 오르기 모드)
// 방향전환/오르기 두 버튼으로 지그재그 계단을 오른다. 자동 매크로 · 광고 제거 지원.
(() => {
  const $ = (id) => document.getElementById(id);
  const cv = $('cv'), ctx = cv.getContext('2d');

  // ---------- 저장 ----------
  const store = {
    get(k, d) { try { const v = localStorage.getItem('stairs.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem('stairs.' + k, JSON.stringify(v)); } catch { /* 저장 불가 무시 */ } },
  };
  const cfg = {
    adFree: store.get('adFree', false),
    auto: false, // 매크로는 매번 직접 켜기
    speed: store.get('speed', 8),
    restart: store.get('restart', true),
    sound: store.get('sound', true),
  };
  const rec = { best: store.get('best', 0), bestAuto: store.get('bestAuto', 0), coins: store.get('coins', 0), games: 0 };

  // ---------- 소리 (WebAudio 합성) ----------
  let ac = null;
  function tone(freq, dur, type = 'square', vol = 0.05, to = 0) {
    if (!cfg.sound) return;
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
      o.type = type; o.frequency.setValueAtTime(freq, t);
      if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur + 0.02);
    } catch { /* 오디오 미지원 */ }
  }
  const sfx = {
    step: () => tone(S.p % 2 ? 660 : 590, 0.05, 'triangle', 0.06),
    turn: () => tone(440, 0.07, 'triangle', 0.06, 700),
    coin: () => { tone(988, 0.07, 'square', 0.04); setTimeout(() => tone(1319, 0.12, 'square', 0.04), 60); },
    mile: () => [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.12, 'square', 0.04), i * 70)),
    fall: () => tone(500, 0.6, 'sawtooth', 0.05, 60),
  };

  // ---------- 상태 ----------
  const STEP_H = 0.5;              // 계단 한 칸 높이 (가로 1칸 기준)
  const S = { phase: 'title', stairs: [], p: 0, dir: 1, score: 0, gauge: 1, started: false, revived: false,
    runCoins: 0, usedAuto: false, px: 0, py: 0, camX: 0, camY: 0, step: 0, hop: 0, fall: null, prevDir: 1,
    genDir: 1, genRun: 0, autoAcc: 0, deadT: 0, overShown: false, newBest: false, fx: [], flash: 0, flashTxt: '' };

  function reset() {
    Object.assign(S, { stairs: [{ x: 0, coin: false }], p: 0, dir: 1, score: 0, gauge: 1, started: false, revived: false,
      runCoins: 0, usedAuto: cfg.auto, px: 0, py: 0, camX: 0, camY: 0, step: 0, hop: 0, fall: null, prevDir: 1,
      genDir: 1, genRun: -2, autoAcc: 0, deadT: 0, overShown: false, newBest: false, fx: [], flash: 0 });
    gen(80);
  }

  // 지그재그 계단 생성: 같은 방향으로 1~8칸 이어지다가 꺾인다
  function gen(n) {
    const s = S.stairs;
    while (s.length < n) {
      if ((S.genRun >= 1 && Math.random() < 0.35) || S.genRun >= 8) { S.genDir = -S.genDir; S.genRun = 0; }
      S.genRun++;
      s.push({ x: s[s.length - 1].x + S.genDir, coin: s.length > 6 && Math.random() < 0.06 });
    }
  }

  const drain = () => 0.2 + Math.min(S.score, 1200) * 0.0005; // 초당 게이지 감소량
  const needTurn = () => S.stairs[S.p + 1].x - S.stairs[S.p].x !== S.dir;

  // turn=true: 방향전환 후 한 칸, false: 지금 방향으로 한 칸
  function act(turn) {
    if (S.phase === 'title') start();
    if (S.phase !== 'play') return;
    S.prevDir = S.dir;
    if (turn) S.dir = -S.dir;
    gen(S.p + 80);
    const next = S.stairs[S.p + 1];
    if (next.x - S.stairs[S.p].x !== S.dir) return die(false);
    S.p++; S.score++; S.step++; S.hop = 1; S.started = true;
    S.gauge = Math.min(1, S.gauge + 0.12);
    if (next.coin) {
      next.coin = false; S.runCoins++; rec.coins++; sfx.coin();
      S.fx.push({ x: next.x, y: S.p * STEP_H + 1.3, t: 0, txt: '+1 🪙' });
    } else (turn ? sfx.turn : sfx.step)();
    if (S.score % 100 === 0) { S.flash = 1; S.flashTxt = S.score + '!'; sfx.mile(); }
  }

  function die(timeout) {
    S.phase = 'dead'; S.deadT = 0; S.overShown = false;
    if (timeout) S.prevDir = S.dir;
    S.fall = { x: S.px, y: S.py, vx: timeout ? 0 : S.dir * 2.4, vy: timeout ? 1 : 4.5, rot: 0 };
    sfx.fall();
    const k = S.usedAuto ? 'bestAuto' : 'best';
    if (S.score > rec[k]) { rec[k] = S.score; S.newBest = true; store.set(k, rec[k]); }
    store.set('coins', rec.coins);
  }

  function start() {
    rec.games++;
    reset();
    S.phase = 'play';
    $('title').classList.add('hidden');
    $('over').classList.add('hidden');
  }

  function revive() {
    S.phase = 'play'; S.fall = null; S.dir = S.prevDir; S.gauge = 1; S.started = false; S.revived = true;
    S.px = S.stairs[S.p].x; S.py = S.p * STEP_H; S.autoAcc = 0;
    $('over').classList.add('hidden');
  }

  function goHome() {
    reset(); S.phase = 'title';
    $('over').classList.add('hidden');
    $('title').classList.remove('hidden');
  }

  // 3판마다 전면 광고 (광고 제거 시 생략)
  const withInterstitial = (cb) => (!cfg.adFree && rec.games % 3 === 0) ? showAd('inter', cb) : cb();
  const retry = () => { $('over').classList.add('hidden'); withInterstitial(start); };

  // ---------- 자동 매크로 ----------
  function runMacro(dt) {
    if (!cfg.auto || S.phase !== 'play' || adOpen) return;
    S.usedAuto = true;
    S.autoAcc = Math.min(S.autoAcc + dt * cfg.speed, 3);
    while (S.autoAcc >= 1 && S.phase === 'play') { S.autoAcc -= 1; act(needTurn()); }
  }

  function setAuto(on) {
    cfg.auto = on;
    $('sAuto').checked = on;
    $('autoBtn').classList.toggle('on', on);
    $('autoBadge').classList.toggle('hidden', !on);
    if (on && S.phase === 'title') start();
    if (on && S.phase === 'play') S.usedAuto = true;
    syncHud(true);
  }

  // ---------- 광고 (자체 홍보) ----------
  const HOUSE_ADS = [
    { i: '✈️', t: 'FREE FREELY', x: '설계도로 직접 만든 비행기로 20km 하늘을 날아보세요', href: '../' },
    { i: '🖐', t: 'HAND VR', x: '웹캠으로 내 손을 그대로 게임 속에!', href: '../handvr/' },
  ];
  let adOpen = false, adIdx = 0;
  function showAd(kind, done) {
    if (cfg.adFree) return done();
    adOpen = true;
    const a = HOUSE_ADS[adIdx++ % HOUSE_ADS.length];
    const link = $('adLink');
    link.href = a.href;
    link.innerHTML = `<div class="ai">${a.i}</div><div class="at">${a.t}</div><div class="ax">${a.x}</div>`;
    const btn = $('adClose');
    let left = kind === 'reward' ? 5 : 3;
    $('adHint').textContent = kind === 'reward' ? '광고가 끝나면 이어할 수 있어요 · 설정에서 광고 제거 가능' : '설정에서 광고를 끌 수 있어요';
    btn.disabled = true; btn.textContent = left;
    $('ad').classList.remove('hidden');
    const close = () => { clearInterval(timer); adOpen = false; $('ad').classList.add('hidden'); btn.onclick = null; done(); };
    const timer = setInterval(() => {
      if (cfg.adFree) return close(); // 광고 도중 광고 제거를 켜면 바로 닫힘
      if (--left > 0) { btn.textContent = left; return; }
      clearInterval(timer);
      btn.disabled = false; btn.textContent = kind === 'reward' ? '▶ 이어하기' : '닫기 ✕';
      btn.onclick = close;
      if (cfg.auto && cfg.restart) close();
    }, 1000);
  }
  let bannerIdx = 0;
  function rotateBanner() {
    const a = HOUSE_ADS[bannerIdx++ % HOUSE_ADS.length];
    const l = $('bannerLink');
    l.href = a.href; l.textContent = `${a.i} ${a.t} — ${a.x}`;
  }
  function applyAdFree() {
    document.body.classList.toggle('adfree', cfg.adFree);
    $('reviveBtn').textContent = cfg.adFree ? '▶ 이어하기 (광고 없음)' : '📺 광고 보고 이어하기';
    resize();
  }

  // ---------- HUD ----------
  let shownScore = -1;
  function syncHud(force) {
    if (force || shownScore !== S.score) { $('score').textContent = shownScore = S.score; }
    const k = cfg.auto ? 'bestAuto' : 'best';
    $('best').textContent = Math.max(rec[k], (S.usedAuto ? 'bestAuto' : 'best') === k ? S.score : 0);
    $('bestLabel').textContent = cfg.auto ? '🤖 최고' : '최고';
    $('coins').textContent = rec.coins;
    const g = Math.max(0, S.gauge), fill = $('gaugeFill');
    fill.style.width = (g * 100).toFixed(1) + '%';
    fill.style.background = g > 0.5 ? '#2ecc71' : g > 0.25 ? '#fcc419' : '#fa5252';
  }
  function showOver() {
    S.overShown = true;
    $('oScore').textContent = S.score;
    $('oBest').textContent = S.usedAuto ? rec.bestAuto : rec.best;
    $('oBestLabel').textContent = S.usedAuto ? '🤖 매크로 최고 기록' : '최고 기록';
    $('oCoins').textContent = S.runCoins;
    $('oNew').classList.toggle('hidden', !S.newBest);
    $('reviveBtn').classList.toggle('hidden', S.revived);
    $('over').classList.remove('hidden');
  }

  // ---------- 업데이트 ----------
  function update(dt) {
    runMacro(dt);
    if (S.phase === 'play' && S.started && !adOpen) {
      S.gauge -= dt * drain();
      if (S.gauge <= 0) { S.gauge = 0; die(true); }
    }
    const tx = S.stairs[S.p].x, ty = S.p * STEP_H;
    if (S.fall) {
      const f = S.fall;
      f.vy -= 22 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.rot += (f.vx >= 0 ? 1 : -1) * 9 * dt;
    } else {
      const k = 1 - Math.exp(-dt * 30);
      S.px += (tx - S.px) * k; S.py += (ty - S.py) * k;
    }
    const ck = 1 - Math.exp(-dt * 5);
    S.camX += (S.px - S.camX) * ck; S.camY += (S.py - S.camY) * ck;
    S.hop = Math.max(0, S.hop - dt * 8);
    S.flash = Math.max(0, S.flash - dt * 0.8);
    for (const e of S.fx) e.t += dt;
    S.fx = S.fx.filter((e) => e.t < 0.9);

    if (S.phase === 'dead' && !adOpen) {
      S.deadT += dt;
      if (S.deadT > 0.8 && !S.overShown) showOver();
      if (cfg.auto && cfg.restart && S.deadT > 2) retry();
    }
    syncHud();
  }

  // ---------- 그리기 ----------
  let W = 0, H = 0, U = 40, dpr = 1;
  const ANCHOR = 0.6; // 캐릭터 발 위치 (화면 높이 비율)
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = innerWidth; H = innerHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    U = Math.min(W / 8, H / 13);
  }
  const sx = (x, f = 1) => W / 2 + (x - S.camX * f) * U;
  const sy = (y, f = 1) => H * ANCHOR - (y - S.camY * f) * U;

  // 높이(계단 수)에 따라 하늘색이 낮 → 노을 → 밤 → 우주로 바뀐다
  const SKY = [
    [0, [110, 190, 255], [214, 240, 255]],
    [120, [255, 140, 100], [255, 214, 160]],
    [260, [70, 50, 130], [230, 120, 140]],
    [420, [12, 16, 50], [45, 35, 100]],
    [700, [2, 3, 12], [14, 18, 48]],
  ];
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp01 = (v) => Math.max(0, Math.min(1, v));
  function skyAt(alt) {
    let i = 0;
    while (i < SKY.length - 2 && alt > SKY[i + 1][0]) i++;
    const [a0, t0, b0] = SKY[i], [a1, t1, b1] = SKY[i + 1];
    const t = clamp01((alt - a0) / (a1 - a0));
    const mix = (c0, c1) => `rgb(${c0.map((v, j) => Math.round(lerp(v, c1[j], t))).join(',')})`;
    return [mix(t0, t1), mix(b0, b1)];
  }

  const rnd = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  const STARS = Array.from({ length: 140 }, () => ({ x: rnd(), y: rnd(), r: rnd() * 1.6 + 0.4, p: rnd() * 6 }));
  const CLOUDS = Array.from({ length: 40 }, () => ({ x: (rnd() - 0.5) * 40, y: 3 + rnd() * 90, s: 0.8 + rnd() * 1.4 }));
  const CITY = Array.from({ length: 36 }, (_, i) => ({ x: -18 + i + rnd() * 0.4, w: 0.7 + rnd() * 0.6, h: 1 + rnd() * 4.5 }));

  function drawBackground(t) {
    const alt = S.camY / STEP_H;
    const [top, bot] = skyAt(alt);
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, top); g.addColorStop(1, bot);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

    const starA = clamp01((alt - 180) / 220);
    if (starA > 0) {
      for (const s of STARS) {
        const y = ((s.y * H + S.camY * U * 0.04) % H + H) % H;
        ctx.globalAlpha = starA * (0.55 + 0.45 * Math.sin(t * 2 + s.p));
        ctx.fillStyle = '#fff';
        ctx.fillRect(s.x * W, y, s.r, s.r);
      }
      ctx.globalAlpha = 1;
    }
    // 고리 행성 (우주 구간)
    const pa = clamp01((alt - 450) / 200);
    if (pa > 0) {
      const px = W * 0.78, py = H * 0.28 + ((S.camY * 0.02) % 20), r = Math.min(W, H) * 0.13;
      ctx.globalAlpha = pa;
      const pg = ctx.createRadialGradient(px - r * 0.4, py - r * 0.4, r * 0.1, px, py, r);
      pg.addColorStop(0, '#ffd8a8'); pg.addColorStop(1, '#d9480f');
      ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255,230,200,.7)'; ctx.lineWidth = r * 0.08;
      ctx.beginPath(); ctx.ellipse(px, py, r * 1.7, r * 0.35, -0.35, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = 1;
    }
    // 구름 (시차 0.5)
    const cloudA = clamp01(1 - (alt - 150) / 250) * 0.85;
    if (cloudA > 0) {
      ctx.fillStyle = `rgba(255,255,255,${cloudA})`;
      for (const c of CLOUDS) {
        const x = sx(c.x, 0.5), y = sy(c.y, 0.5), r = U * 0.6 * c.s;
        if (y < -r * 2 || y > H + r * 2) continue;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2); ctx.arc(x + r, y + r * 0.2, r * 0.8, 0, Math.PI * 2);
        ctx.arc(x - r, y + r * 0.25, r * 0.7, 0, Math.PI * 2); ctx.fill();
      }
    }
    // 도시 실루엣 (시차 0.35) + 땅
    const base = sy(-0.3, 0.35);
    if (base < H + 10) {
      ctx.fillStyle = 'rgba(60,80,130,.55)';
      for (const b of CITY) {
        const x = sx(b.x, 0.35), w = b.w * U, h = b.h * U;
        ctx.fillRect(x, base - h, w, h + H);
      }
    }
    const gy = sy(-0.35);
    if (gy < H) {
      ctx.fillStyle = '#69db7c'; ctx.fillRect(0, gy, W, H - gy);
      ctx.fillStyle = '#40c057'; ctx.fillRect(0, gy, W, U * 0.15);
    }
  }

  function rr(x, y, w, h, r) {
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h);
    ctx.fill();
  }

  function drawStairs(t) {
    const from = Math.max(0, S.p - 18), to = Math.min(S.stairs.length, S.p + 30);
    const w = U * 0.96, th = U * 0.36;
    for (let i = from; i < to; i++) {
      const st = S.stairs[i], x = sx(st.x), y = sy(i * STEP_H);
      if (y < -U || y > H + U) continue;
      const h = (25 + i * 0.5) % 360;
      ctx.fillStyle = `hsl(${h},45%,38%)`; rr(x - w / 2, y, w, th, U * 0.08);
      ctx.fillStyle = `hsl(${h},70%,${i % 2 ? 66 : 72}%)`; rr(x - w / 2, y - U * 0.02, w, U * 0.16, U * 0.06);
      if (st.coin) {
        const cy = y - U * 0.5 + Math.sin(t * 4 + i) * U * 0.06, cw = Math.abs(Math.cos(t * 3 + i)) * U * 0.2 + U * 0.04;
        ctx.fillStyle = '#fcc419'; ctx.beginPath(); ctx.ellipse(x, cy, cw, U * 0.22, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff3bf'; ctx.beginPath(); ctx.ellipse(x - cw * 0.3, cy - U * 0.06, cw * 0.25, U * 0.08, 0, 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  function ell(x, y, rx, ry) { ctx.beginPath(); ctx.ellipse(x, y, Math.abs(rx), Math.abs(ry), 0, 0, Math.PI * 2); ctx.fill(); }

  // 주인공: 동글동글한 주황 등반가 (목도리 + 새싹)
  function drawHero(t) {
    const f = S.fall;
    const x = sx(f ? f.x : S.px), y = sy(f ? f.y : S.py) - (f ? 0 : S.hop * U * 0.12);
    const s = U * 0.7, lift = s * 0.07;
    ctx.save();
    ctx.translate(x, y);
    if (f) ctx.rotate(f.rot);
    ctx.scale(S.dir, 1);
    // 목도리 꼬리 (뒤쪽으로 펄럭)
    ctx.fillStyle = '#e03131';
    ctx.beginPath();
    ctx.moveTo(-s * 0.2, -s * 0.5);
    for (let k = 0; k <= 4; k++) ctx.lineTo(-s * 0.2 - k * s * 0.13, -s * 0.5 + Math.sin(t * 14 - k) * s * 0.05 * k);
    for (let k = 4; k >= 0; k--) ctx.lineTo(-s * 0.2 - k * s * 0.13, -s * 0.38 + Math.sin(t * 14 - k) * s * 0.05 * k);
    ctx.fill();
    // 다리
    ctx.fillStyle = '#343a40';
    ell(-s * 0.16, -s * 0.07 - (S.step % 2 ? lift : 0), s * 0.13, s * 0.08);
    ell(s * 0.17, -s * 0.07 - (S.step % 2 ? 0 : lift), s * 0.13, s * 0.08);
    // 몸
    ctx.fillStyle = '#ff7a45'; ell(0, -s * 0.5, s * 0.42, s * 0.42);
    ctx.fillStyle = '#ffe8d6'; ell(s * 0.1, -s * 0.4, s * 0.24, s * 0.2);
    // 목도리
    ctx.fillStyle = '#e03131'; rr(-s * 0.36, -s * 0.55, s * 0.72, s * 0.12, s * 0.06);
    // 새싹
    ctx.strokeStyle = '#2b8a3e'; ctx.lineWidth = s * 0.05;
    ctx.beginPath(); ctx.moveTo(0, -s * 0.9); ctx.lineTo(0, -s * 1.03); ctx.stroke();
    ctx.fillStyle = '#51cf66'; ell(s * 0.08, -s * 1.06, s * 0.09, s * 0.05); ell(-s * 0.07, -s * 1.04, s * 0.07, s * 0.04);
    // 눈
    if (f) {
      ctx.strokeStyle = '#212529'; ctx.lineWidth = s * 0.05;
      for (const ex of [s * 0.12, s * 0.3]) {
        ctx.beginPath(); ctx.moveTo(ex - s * 0.05, -s * 0.72); ctx.lineTo(ex + s * 0.05, -s * 0.62);
        ctx.moveTo(ex + s * 0.05, -s * 0.72); ctx.lineTo(ex - s * 0.05, -s * 0.62); ctx.stroke();
      }
    } else {
      ctx.fillStyle = '#fff'; ell(s * 0.12, -s * 0.67, s * 0.09, s * 0.11); ell(s * 0.3, -s * 0.66, s * 0.075, s * 0.1);
      ctx.fillStyle = '#212529'; ell(s * 0.15, -s * 0.66, s * 0.045, s * 0.06); ell(s * 0.32, -s * 0.65, s * 0.04, s * 0.055);
      ctx.fillStyle = 'rgba(255,107,107,.6)'; ell(s * 0.33, -s * 0.5, s * 0.06, s * 0.035);
    }
    ctx.restore();
  }

  function drawFx() {
    ctx.textAlign = 'center';
    for (const e of S.fx) {
      ctx.globalAlpha = 1 - e.t / 0.9;
      ctx.font = `900 ${U * 0.4}px system-ui`;
      ctx.fillStyle = '#fff3bf';
      ctx.fillText(e.txt, sx(e.x), sy(e.y + e.t * 1.2));
    }
    if (S.flash > 0) {
      ctx.globalAlpha = S.flash;
      ctx.font = `900 ${U * 1.6}px system-ui`;
      ctx.fillStyle = '#fff'; ctx.strokeStyle = 'rgba(232,89,12,.9)'; ctx.lineWidth = U * 0.12;
      const y = H * 0.38 - (1 - S.flash) * U;
      ctx.strokeText(S.flashTxt, W / 2, y); ctx.fillText(S.flashTxt, W / 2, y);
    }
    ctx.globalAlpha = 1;
  }

  function render(t) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawBackground(t);
    drawStairs(t);
    drawHero(t);
    drawFx();
  }

  // ---------- 입력 ----------
  const settingsOpen = () => !$('settings').classList.contains('hidden');
  function press(turn, el) {
    if (adOpen || settingsOpen()) return;
    act(turn);
    if (el) { el.classList.add('down'); setTimeout(() => el.classList.remove('down'), 80); }
  }
  for (const [id, turn] of [['turnBtn', true], ['climbBtn', false]]) {
    $(id).addEventListener('pointerdown', (e) => { e.preventDefault(); press(turn, e.currentTarget); });
  }
  cv.addEventListener('pointerdown', (e) => { if (S.phase !== 'dead') press(e.clientX < W / 2, null); });
  addEventListener('keydown', (e) => {
    if (e.repeat || adOpen) return;
    const k = e.key.toLowerCase();
    if (settingsOpen()) { if (k === 'escape') closeSettings(); return; }
    if (k === 'arrowleft' || k === 'f') { e.preventDefault(); press(true, $('turnBtn')); }
    else if (k === 'arrowright' || k === 'j' || k === ' ') { e.preventDefault(); press(false, $('climbBtn')); }
    else if (k === 'm') setAuto(!cfg.auto);
    else if (k === 'escape') openSettings();
    else if (k === 'enter' && S.phase === 'dead' && S.overShown) retry();
  });

  // 오버 화면 버튼
  $('reviveBtn').onclick = () => { $('over').classList.add('hidden'); showAd('reward', revive); };
  $('retryBtn').onclick = retry;
  $('homeBtn').onclick = () => { $('over').classList.add('hidden'); withInterstitial(goHome); };

  // 설정
  function openSettings() {
    $('sAdFree').checked = cfg.adFree; $('sAuto').checked = cfg.auto; $('sRestart').checked = cfg.restart;
    $('sSound').checked = cfg.sound; $('sSpd').value = cfg.speed; $('sSpdVal').textContent = cfg.speed;
    $('settings').classList.remove('hidden');
  }
  function closeSettings() { $('settings').classList.add('hidden'); }
  $('setBtn').onclick = openSettings;
  $('sClose').onclick = closeSettings;
  $('settings').addEventListener('pointerdown', (e) => { if (e.target.id === 'settings') closeSettings(); });
  $('autoBtn').onclick = () => setAuto(!cfg.auto);
  $('sAdFree').onchange = (e) => { cfg.adFree = e.target.checked; store.set('adFree', cfg.adFree); applyAdFree(); };
  $('sAuto').onchange = (e) => { closeSettings(); setAuto(e.target.checked); };
  $('sRestart').onchange = (e) => { cfg.restart = e.target.checked; store.set('restart', cfg.restart); };
  $('sSound').onchange = (e) => { cfg.sound = e.target.checked; store.set('sound', cfg.sound); };
  $('sSpd').oninput = (e) => {
    cfg.speed = +e.target.value; store.set('speed', cfg.speed);
    $('sSpdVal').textContent = $('autoSpd').textContent = cfg.speed;
  };

  // ---------- 시작 ----------
  addEventListener('resize', resize);
  $('autoSpd').textContent = cfg.speed;
  reset();
  applyAdFree();
  rotateBanner(); setInterval(rotateBanner, 8000);
  syncHud(true);

  // 테스트/디버그용 핸들
  window.__stairs = { S, cfg, rec, act, setAuto };

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    update(dt); render(now / 1000);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
