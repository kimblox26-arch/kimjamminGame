'use strict';
(() => {
  const $ = s => document.querySelector(s);
  const cv = $('#scene'), ctx = cv.getContext('2d'), fx = $('#fx'), fctx = fx.getContext('2d');
  const menu = $('#menu'), hud = $('#hud'), settings = $('#settings'), toastEl = $('#toast'), hintEl = $('#hint');
  const bgPanel = $('#bgPanel'), catPanel = $('#catPanel'), countEl = $('#countNum'), counter = $('#counter');
  const store = {
    get(k, d) { try { const v = localStorage.getItem('catpet.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('catpet.' + k, JSON.stringify(v)); } catch (e) { /* 저장 불가 환경 */ } },
  };
  const SETTINGS = [
    { key: 'music', label: '배경 음악', desc: '잔잔한 힐링 음악', def: true },
    { key: 'sfx', label: '효과음', desc: '버튼 소리, 털 스치는 소리', def: true },
    { key: 'meow', label: '고양이 울음소리', desc: '야옹~ 하고 대답해요', def: true },
    { key: 'purr', label: '골골송', desc: '기분이 좋으면 골골골', def: true },
    { key: 'hearts', label: '하트 효과', desc: '쓰담할 때마다 하트가 퐁', def: true },
    { key: 'furfx', label: '털 날림', desc: '쓰다듬으면 털이 살짝 날려요', def: true },
    { key: 'dust', label: '햇살 먼지', desc: '공기 중에 반짝이는 먼지', def: true },
    { key: 'shadow', label: '손 그림자', desc: '손이 드리우는 부드러운 그림자', def: true },
    { key: 'hq', label: '고화질 털', desc: '끄면 더 가볍게 움직여요', def: true },
    { key: 'real', label: '실사 3D 그래픽', desc: '끄면 가벼운 그림 모드로 바뀌어요', def: true },
    { key: 'haptic', label: '진동', desc: '모바일에서 쓰담할 때 톡', def: true },
    { key: 'weird', label: '이상한 모드..?', desc: '켜면... 얼굴을 막 만지고 꼬집을 수 있어요', def: false, weird: true },
  ];
  const cfg = {};
  SETTINGS.forEach(s => cfg[s.key] = store.get('set.' + s.key, s.def));
  cfg.volume = store.get('set.volume', 0.8);
  let count = store.get('count', 0), catIdx = U.clamp(store.get('cat', 0), 0, Cat.BREEDS.length - 1), bgIdx = U.clamp(store.get('bg', 0), 0, Scenes.list.length - 1);

  let W = 0, H = 0, DPR = 1, S = 1, CX = 0, CY = 0, T = 0, last = performance.now();
  let cat = null, bgCv = null, bgOld = null, bgT = 1, catOld = null, catT = 1, layer = null, lctx = null;
  let screen = 'menu', camT = 0, camTarget = 0, region = null, petDist = 0, scratchT = 0, hintT = -99, touchLinger = 0;
  const ptr = { x: -999, y: -999, down: false, inside: false, type: 'mouse' };
  const mkH = side => ({ side, x: 0, y: 0, vx: 0, vy: 0, vis: 0, press: 0, pinch: 0, scratch: 0, tx: -999, ty: -999, down: false, id: null, mouse: false,
    linger: 0, region: null, pet: null, petDist: 0, hold: 0, moved: 0, pinchOn: false });
  { const g = document.createElement('canvas'); g.width = g.height = 220; const gc = g.getContext('2d'), id = gc.createImageData(220, 220);
    for (let i = 0; i < id.data.length; i += 4) { const v = 128 + (Math.random() + Math.random() + Math.random() - 1.5) * 120; id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 255; }
    gc.putImageData(id, 0, 0); const el = document.getElementById('grain'); if (el) el.style.backgroundImage = `url(${g.toDataURL()})`; }
  const hands = [mkH('R'), mkH('L')], hand = hands[0]; // 0 = 오른손, 1 = 왼손
  const parts = [], dust = [];

  // ── 레이아웃 ──
  function layout() {
    document.body.classList.toggle('lowfx', !cfg.hq);
    W = innerWidth; H = innerHeight; DPR = Math.min(devicePixelRatio || 1, cfg.hq ? 2 : 1.25);
    cv.width = fx.width = (W * DPR) | 0; cv.height = fx.height = (H * DPR) | 0;
    S = Math.min(W * 0.86 / 1.72, H * 0.6); CX = W * 0.5 - 0.05 * S; CY = H * 0.56;
    layer = null;
  }
  const renderBg = i => Scenes.render(i, W * 1.2, H * 1.2, CX + 0.1 * W, CY + 0.2 * H, S, Math.min(DPR, 1.5));
  function makeCat(i, keep) {
    const c = new Cat(i, S, cfg.hq);
    if (keep) { c.sleep = keep.sleep; c.sleepT = keep.sleepT; c.mood = keep.mood; c.st.eyeL = keep.st.eyeL; c.st.eyeR = keep.st.eyeR; }
    return c;
  }
  // ── 카메라 ──
  function cam() { const e = U.ease.inOut(camT); return { z: U.lerp(0.86, 1, e), sy: U.lerp(H * 0.07, 0, e) }; }
  function applyCam(c, extra = 1) { const { z, sy } = cam(), k = z * extra; c.setTransform(DPR * k, 0, 0, DPR * k, DPR * CX * (1 - k), DPR * (CY * (1 - k) + sy)); }
  const G3 = () => cfg.real && window.World3D && window.World3D.catReady;
  function regionAt(x, y) {
    if (G3()) { const h = window.World3D.hit(x, y); return h ? { r: h.r, lx: 0, ly: 0 } : null; }
    const [wx, wy] = toWorld(x, y); return cat.region((wx - CX) / S, (wy - CY) / S);
  }
  function toWorld(x, y) { const { z, sy } = cam(); return [CX + (x - CX) / z, CY + (y - sy - CY) / z]; }

  // ── 파티클 ──
  const heartImg = (() => {
    const c = U.canvas(96, 96), x = c.getContext('2d'); x.translate(48, 52); x.scale(78, 78);
    x.beginPath(); x.moveTo(0, 0.35); x.bezierCurveTo(-0.1, 0.25, -0.55, 0.05, -0.5, -0.22); x.bezierCurveTo(-0.45, -0.5, -0.1, -0.52, 0, -0.25);
    x.bezierCurveTo(0.1, -0.52, 0.45, -0.5, 0.5, -0.22); x.bezierCurveTo(0.55, 0.05, 0.1, 0.25, 0, 0.35); x.closePath();
    x.shadowColor = 'rgba(255,90,140,0.6)'; x.shadowBlur = 8;
    const g = x.createLinearGradient(0, -0.5, 0, 0.35); g.addColorStop(0, '#ffc2d3'); g.addColorStop(1, '#ff5f8a'); x.fillStyle = g; x.fill();
    x.shadowBlur = 0; x.lineWidth = 0.05; x.strokeStyle = 'rgba(255,255,255,0.95)'; x.stroke();
    x.fillStyle = 'rgba(255,255,255,0.8)'; x.beginPath(); x.ellipse(-0.24, -0.24, 0.11, 0.06, -0.6, 0, 6.283); x.fill();
    return c;
  })();
  const moteImg = (() => { const c = U.canvas(32, 32), x = c.getContext('2d'), g = x.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, 'rgba(255,248,225,0.95)'); g.addColorStop(0.3, 'rgba(255,240,200,0.4)'); g.addColorStop(1, 'rgba(255,240,200,0)'); x.fillStyle = g; x.fillRect(0, 0, 32, 32); return c; })();
  function spawnHearts(x, y, n = 1) {
    if (!cfg.hearts) return;
    for (let i = 0; i < n; i++) parts.push({ k: 'h', x: x + (Math.random() - 0.5) * 30, y: y - 10, vx: (Math.random() - 0.5) * 40, vy: -50 - Math.random() * 40, life: 0, max: 1.6 + Math.random() * 0.6, s: 16 + Math.random() * 14, rot: (Math.random() - 0.5) * 0.6, ph: Math.random() * 6 });
  }
  function spawnFur(x, y, col, n = 1, burst = 0) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, sp = burst * (0.4 + Math.random());
      parts.push({ k: 'f', x: x + (Math.random() - 0.5) * 24, y: y + (Math.random() - 0.5) * 16, vx: Math.cos(a) * sp + (Math.random() - 0.5) * 20, vy: Math.sin(a) * sp - 20 - Math.random() * 25, life: 0, max: 2.4 + Math.random() * 2, len: S * (0.02 + Math.random() * 0.025), rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 3, col, ph: Math.random() * 6 });
    }
  }
  function updParts(dt) {
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i]; p.life += dt; if (p.life > p.max) { parts.splice(i, 1); continue; }
      if (p.k === 'h') { p.vy += 12 * dt; p.vx *= 0.98; p.x += (p.vx + Math.sin(p.life * 4 + p.ph) * 18) * dt; p.y += p.vy * dt; }
      else { p.vx *= 0.97; p.vy = p.vy * 0.97 + 22 * dt; p.x += (p.vx + Math.sin(p.life * 2 + p.ph) * 14) * dt; p.y += p.vy * dt; p.rot += p.vr * dt; }
    }
    if (cfg.dust) {
      while (dust.length < 46) dust.push({ x: Math.random() * W, y: Math.random() * H, vx: (Math.random() - 0.5) * 8, vy: (Math.random() - 0.5) * 6, s: 2 + Math.random() * 5, ph: Math.random() * 6.28 });
      for (const d of dust) {
        d.x += (d.vx + Math.sin(T * 0.3 + d.ph) * 4) * dt; d.y += (d.vy + Math.cos(T * 0.25 + d.ph) * 3) * dt;
        if (d.x < -10) d.x = W + 10; if (d.x > W + 10) d.x = -10; if (d.y < -10) d.y = H + 10; if (d.y > H + 10) d.y = -10;
      }
    }
  }
  function drawParts() {
    for (const p of parts) {
      const a = Math.min(1, p.life * 4) * (1 - Math.max(0, (p.life - p.max * 0.6) / (p.max * 0.4)));
      if (p.k === 'h') {
        const s = p.s * (0.6 + 0.4 * U.ease.back(Math.min(1, p.life * 3)));
        fctx.save(); fctx.globalAlpha = a; fctx.translate(p.x, p.y); fctx.rotate(p.rot + Math.sin(p.life * 3 + p.ph) * 0.15); fctx.drawImage(heartImg, -s / 2, -s / 2, s, s); fctx.restore();
      } else {
        fctx.save(); fctx.globalAlpha = a * 0.9; fctx.translate(p.x, p.y); fctx.rotate(p.rot); fctx.strokeStyle = p.col; fctx.lineWidth = Math.max(0.8, S * 0.0022); fctx.lineCap = 'round';
        fctx.beginPath(); fctx.moveTo(-p.len / 2, 0); fctx.quadraticCurveTo(0, p.len * 0.15, p.len / 2, 0); fctx.stroke(); fctx.restore();
      }
    }
  }
  function drawDust() {
    if (!cfg.dust) return;
    fctx.save(); fctx.globalCompositeOperation = 'screen';
    for (const d of dust) {
      const lightZone = Math.max(0, 1 - Math.hypot(d.x - W * 0.2, d.y - H * 0.2) / (Math.max(W, H) * 0.9));
      fctx.globalAlpha = (0.25 + 0.6 * lightZone) * (0.5 + 0.5 * Math.sin(T * 1.3 + d.ph * 3));
      fctx.drawImage(moteImg, d.x - d.s, d.y - d.s, d.s * 2, d.s * 2);
    }
    fctx.restore();
  }

  // ── UI 도우미 ──
  let toastTimer = 0;
  function toast(msg, ms = 2200) { toastEl.textContent = msg; toastEl.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => toastEl.classList.remove('show'), ms); }
  let hintTimer = 0;
  function hint(msg, ms = 3500) { hintEl.textContent = msg; hintEl.classList.add('on'); clearTimeout(hintTimer); hintTimer = setTimeout(() => hintEl.classList.remove('on'), ms); }
  function flash(x, y) { const f = $('#fader'); f.style.setProperty('--x', x + 'px'); f.style.setProperty('--y', y + 'px'); f.classList.remove('go'); void f.offsetWidth; f.classList.add('go'); }
  function applyAudio() {
    Snd.on.sfx = cfg.sfx; Snd.on.meow = cfg.meow; Snd.on.purr = cfg.purr;
    Snd.setMusic(cfg.music); Snd.setVolume(cfg.volume);
  }
  document.addEventListener('pointerdown', e => {
    const b = e.target.closest('button.glass, .card'); if (!b) return;
    const r = b.getBoundingClientRect(), s = Math.max(r.width, r.height), sp = document.createElement('span');
    sp.className = 'ripple'; sp.style.width = sp.style.height = s + 'px'; sp.style.left = e.clientX - r.left - s / 2 + 'px'; sp.style.top = e.clientY - r.top - s / 2 + 'px';
    b.appendChild(sp); setTimeout(() => sp.remove(), 700);
  }, true);

  // ── 화면 전환 ──
  function goGame() {
    if (screen === 'game') return; screen = 'game';
    Snd.init(); applyAudio(); Snd.ui.pop(); Snd.ui.whoosh();
    menu.classList.add('leave'); menu.classList.remove('show'); setTimeout(() => menu.classList.remove('leave'), 800);
    camTarget = 1; cat.sleepT = 0; cat.yawnT = 1.3; cat.idleMeowT = 6; setTimeout(() => { if (screen === 'game') cat.emit('meow'); }, 1100);
    setTimeout(() => {
      hud.classList.add('show'); document.body.classList.add('game');
      hint(cfg.weird ? '이상한 모드: 얼굴을 꾹 누르고 있으면 꼬집기!' : '등을 드래그해서 쓰다듬기 · 꾹 누르고 있으면 꼬집기 · 오른쪽 클릭이나 두 손가락으로 두 손', 5200);
    }, 600);
  }
  function goMenu() {
    if (screen !== 'game') return; screen = 'menu'; Snd.ui.pop(); Snd.ui.whoosh(); closePanels(); cat.grabEnd(); for (const h of hands) { h.down = false; h.id = null; h.pinchOn = false; h.linger = 0; }
    hud.classList.add('leave'); hud.classList.remove('show'); document.body.classList.remove('game'); setTimeout(() => hud.classList.remove('leave'), 600);
    camTarget = 0; cat.sleepT = 1;
    setTimeout(() => menu.classList.add('show'), 380);
  }
  $('#btnPlay').onclick = goGame;
  $('#btnBack').onclick = goMenu;
  $('#btnSettings').onclick = () => { Snd.init(); applyAudio(); Snd.ui.pop(); settings.classList.add('open'); };
  $('#btnClose').onclick = () => { Snd.ui.soft(); settings.classList.remove('open'); };
  settings.addEventListener('pointerdown', e => { if (e.target === settings) { Snd.ui.soft(); settings.classList.remove('open'); } });

  // ── 설정 ──
  function buildSettings() {
    const rows = $('#rows'); rows.innerHTML = '';
    SETTINGS.forEach((s, i) => {
      const row = document.createElement('div'); row.className = 'row' + (s.weird ? ' weird' : '') + (s.weird && cfg[s.key] ? ' on' : ''); row.style.setProperty('--i', i);
      row.innerHTML = `<div class="lbl"><b>${s.label}</b><small>${s.desc}</small></div><div class="sw${cfg[s.key] ? ' on' : ''}" role="switch" aria-checked="${cfg[s.key]}"></div>`;
      const sw = row.querySelector('.sw');
      sw.onclick = () => {
        cfg[s.key] = !cfg[s.key]; store.set('set.' + s.key, cfg[s.key]);
        sw.classList.toggle('on', cfg[s.key]); sw.setAttribute('aria-checked', cfg[s.key]);
        sw.classList.remove('pulse'); void sw.offsetWidth; sw.classList.add('pulse');
        if (s.weird) row.classList.toggle('on', cfg[s.key]);
        applySetting(s.key); Snd.ui.tick(cfg[s.key]);
      };
      rows.appendChild(row);
    });
    const vr = document.createElement('div'); vr.className = 'row'; vr.style.setProperty('--i', SETTINGS.length);
    vr.innerHTML = `<div class="lbl"><b>전체 볼륨</b><small>소리 크기</small></div><input type="range" min="0" max="1" step="0.01" value="${cfg.volume}">`;
    vr.querySelector('input').oninput = e => { cfg.volume = +e.target.value; store.set('set.volume', cfg.volume); Snd.setVolume(cfg.volume); };
    rows.appendChild(vr);
    const rr = document.createElement('div'); rr.className = 'row'; rr.style.setProperty('--i', SETTINGS.length + 1);
    rr.innerHTML = `<div class="lbl"><b>쓰담 기록 초기화</b><small>지금까지 ${count}번 쓰다듬었어요</small></div><button class="glass btn-reset">초기화</button>`;
    const rb = rr.querySelector('button'); let armed = false;
    rb.onclick = () => {
      if (!armed) { armed = true; rb.textContent = '정말요?'; Snd.ui.soft(); setTimeout(() => { armed = false; rb.textContent = '초기화'; }, 2500); return; }
      count = 0; store.set('count', 0); countEl.textContent = '0'; rb.textContent = '완료!'; rr.querySelector('small').textContent = '지금까지 0번 쓰다듬었어요'; Snd.ui.chime(); armed = false;
    };
    rows.appendChild(rr);
  }
  function applySetting(k) {
    if (['music', 'sfx', 'meow', 'purr'].includes(k)) { Snd.init(); applyAudio(); }
    if (k === 'hq') { layout(); cat = makeCat(cat.bi, cat); bgCv = renderBg(bgIdx); bgThumbs = null; }
    if (k === 'dust' && !cfg.dust) dust.length = 0;
    if (k === 'weird') {
      if (cfg.weird) { Snd.ui.boing(); const m = $('.modal-card'); m.classList.remove('shake'); void m.offsetWidth; m.classList.add('shake'); toast('이상한 모드 ON... 고양이 얼굴을 꾹 눌러보세요'); }
      else { cat.grabEnd(); toast('이상한 모드 OFF'); }
    }
  }

  // ── 배경 / 고양이 고르기 ──
  let bgThumbs = null;
  function closePanels() { bgPanel.classList.remove('open'); catPanel.classList.remove('open'); }
  function fillGrid(panel, items, sel, make, onPick) {
    const grid = panel.querySelector('.grid'); grid.innerHTML = '';
    items.forEach((name, i) => {
      const b = document.createElement('button'); b.className = 'card' + (i === sel ? ' sel' : ''); b.style.setProperty('--i', i);
      const c = U.canvas(264, 168); b.appendChild(c); const sp = document.createElement('span'); sp.textContent = name; b.appendChild(sp);
      b.onclick = e => { e.stopPropagation(); grid.querySelectorAll('.card').forEach(x => x.classList.remove('sel')); b.classList.add('sel'); onPick(i, e); };
      grid.appendChild(b);
      setTimeout(() => { const t = make(i); c.getContext('2d').drawImage(t, 0, 0, 264, 168); }, 60 + i * 50);
    });
  }
  function togglePanel(p) {
    const open = !p.classList.contains('open'); closePanels(); Snd.ui.pop();
    if (!open) return;
    if (p === bgPanel) fillGrid(bgPanel, Scenes.list.map(s => s.name), bgIdx, i => Scenes.render(i, 132, 84, 66 - 2, 84 * 0.56, Math.min(132 * 0.86 / 1.72, 84 * 0.6), 2), pickBg);
    else fillGrid(catPanel, Cat.BREEDS.map(b => b.name), catIdx, i => G3() ? window.World3D.thumb(i, 264, 168) : Cat.thumb(i, 264, 168), pickCat);
    requestAnimationFrame(() => p.classList.add('open'));
  }
  $('#btnBg').onclick = e => { e.stopPropagation(); togglePanel(bgPanel); };
  $('#btnCat').onclick = e => { e.stopPropagation(); togglePanel(catPanel); };
  function pickBg(i, e) {
    closePanels(); if (i === bgIdx) return; bgIdx = i; store.set('bg', i);
    flash(e.clientX, e.clientY); Snd.ui.whoosh(); Snd.ui.sparkle();
    setTimeout(() => { bgOld = bgCv; bgCv = renderBg(i); bgT = 0; }, 120);
    toast(Scenes.list[i].name + '(으)로 옮겼어요', 1600);
  }
  function pickCat(i) {
    closePanels(); if (i === catIdx) return; catIdx = i; store.set('cat', i);
    for (let k = 0; k < 40; k++) spawnFur(CX + (Math.random() - 0.4) * S * 0.9, CY + (Math.random() - 0.5) * S * 0.4, cat.randomFur(), 1, 160);
    catOld = G3() ? null : cat; cat = makeCat(i); cat.sleep = cat.sleepT = 0; cat.st.eyeL = cat.st.eyeR = 1; cat.mood = 0.45; catT = 0;
    Snd.ui.poof(); setTimeout(() => cat.emit('meow'), 450);
    toast(`${Cat.BREEDS[i].name}가 왔어요!`, 1800);
  }

  // ── 입력 ──
  const inGame = () => screen === 'game' && camT > 0.55;
  const blocked = () => settings.classList.contains('open') || bgPanel.classList.contains('open') || catPanel.classList.contains('open');
  const handOf = id => hands.find(h => h.id === id);
  window.addEventListener('pointermove', e => {
    ptr.x = e.clientX; ptr.y = e.clientY; ptr.inside = e.target === cv; ptr.type = e.pointerType;
    const h = handOf(e.pointerId); if (h) { h.tx = e.clientX; h.ty = e.clientY; }
    if (e.pointerType === 'mouse' && !(hands[1].down && hands[1].mouse)) { hands[0].tx = e.clientX; hands[0].ty = e.clientY; }
  });
  cv.addEventListener('contextmenu', e => e.preventDefault());
  document.addEventListener('visibilitychange', () => Snd.pause(document.hidden));
  cv.addEventListener('pointerdown', e => {
    Snd.init(); applyAudio();
    ptr.x = e.clientX; ptr.y = e.clientY; ptr.inside = true; ptr.type = e.pointerType;
    if (blocked()) { closePanels(); Snd.ui.soft(); return; }
    if (!inGame()) return;
    // 마우스: 왼쪽 버튼 = 오른손, 오른쪽 버튼(또는 Shift) = 왼손 / 터치: 손가락마다 한 손
    let h;
    if (e.pointerType === 'mouse') h = e.button === 2 || e.shiftKey ? hands[1] : hands[0];
    else { const free = hands.filter(q => !q.down); if (!free.length) return; h = free.length === 2 ? (e.clientX < W * 0.42 ? hands[1] : hands[0]) : free[0]; }
    if (h.down) return;
    Object.assign(h, { id: e.pointerId, down: true, mouse: e.pointerType === 'mouse', tx: e.clientX, ty: e.clientY, hold: 0, moved: 0 });
    if (h.vis < 0.2) { h.x = h.tx; h.y = h.ty; h.vx = h.vy = 0; }
    try { cv.setPointerCapture(e.pointerId); } catch (err) { /* 무시 */ }
    pressStart(h);
  });
  function pressStart(h) {
    const r = regionAt(h.tx, h.ty);
    if (r && r.r === 'head') {
      if (cfg.weird) { if (!G3() && h === hands[0]) cat.grabStart(r.lx, r.ly); }
      else { cat.refuse(); if (T - hintT > 5) { hintT = T; hint("얼굴은 설정의 '이상한 모드..?'를 켜야 만질 수 있어요", 3200); } }
    } else if (r && r.r !== 'back' && T - hintT > 4) { hintT = T; hint('쓰다듬기는 등만 돼요 · 꾹 누르고 있으면 꼬집기', 2600); }
  }
  function startPinch(h, wx, wy) {
    h.pinchOn = true; cat.emit(Math.random() < 0.5 ? 'nya' : 'mew'); cat.mood = Math.max(0, cat.mood - 0.06);
    if (cfg.furfx) for (let k = 0; k < 3; k++) spawnFur(wx, wy, cat.randomFur(), 1, 60);
  }
  function endPinch(h) { h.pinchOn = false; h.hold = 0; h.moved = 0; Snd.ui.boing(); }
  const up = e => {
    const h = handOf(e.pointerId); if (!h) return;
    h.down = false; h.id = null; if (h.pinchOn) endPinch(h); if (h === hands[0]) cat.grabEnd();
    h.linger = h.mouse && h === hands[1] ? 2.5 : 0.5;
  };
  window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  cv.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') ptr.inside = false; });
  window.addEventListener('keydown', e => { if (e.key === 'Escape') { if (settings.classList.contains('open')) settings.classList.remove('open'); else if (blocked()) closePanels(); else goMenu(); } });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { Snd.setPurr(0, 0); Snd.setRustle(0); } });

  function pet(reg, wx, wy) {
    count++; store.set('count', count); countEl.textContent = count;
    counter.classList.remove('bump'); void counter.offsetWidth; counter.classList.add('bump');
    spawnHearts(wx, wy, 1);
    if (cfg.haptic && navigator.vibrate) try { navigator.vibrate(8); } catch (e) { /* 무시 */ }
    cat.onPet(reg);
    if (count === 10 || count === 30 || count % 50 === 0) { Snd.ui.chime(); spawnHearts(wx, wy, 6); toast(`${count}번 쓰담! ${cat.mood > 0.7 ? '고양이가 무척 행복해해요' : '고양이가 좋아해요'}`); }
  }

  // ── 메인 루프 ──
  function update(dt) {
    T += dt;
    camT += U.clamp(camTarget - camT, -dt / 1.25, dt / 1.25);
    bgT = Math.min(1, bgT + dt / 0.9); if (bgT >= 1) bgOld = null;
    catT = Math.min(1, catT + dt / 0.75); if (catT >= 1) catOld = null;
    const game = inGame(), z = cam().z; let rustle = 0, prim = null;
    for (const h of hands) {
      h.linger = Math.max(0, h.linger - dt);
      const k = 1 - Math.exp(-dt * 26), nx = h.x + (h.tx - h.x) * k, ny = h.y + (h.ty - h.y) * k;
      h.vx = U.lerp(h.vx, (nx - h.x) / dt, Math.min(1, dt * 14)); h.vy = U.lerp(h.vy, (ny - h.y) / dt, Math.min(1, dt * 14));
      h.x = nx; h.y = ny;
      const want = game && !blocked() && (h.down || h.linger > 0 || (h === hands[0] && ptr.type === 'mouse' && ptr.inside && !(hands[1].down && hands[1].mouse)));
      h.vis += U.clamp((want ? 1 : 0) - h.vis, -dt * 3, dt * 5);
      const pressing = h.down && game;
      h.press += U.clamp((pressing ? 1 : 0) - h.press, -dt * 6, dt * 8);
      const [wx, wy] = toWorld(h.x, h.y), hvx = h.vx / (S * z), hvy = h.vy / (S * z), speed = Math.hypot(hvx, hvy);
      h.region = null;
      if (pressing) {
        if (h === hands[0] && cat.grab.on && !G3()) { const [lx, ly] = cat.toHeadLocal((wx - CX) / S, (wy - CY) / S); cat.grabMove(lx, ly); h.region = 'head'; }
        else { const r = regionAt(h.x, h.y); h.region = r ? r.r : null; }
      }
      // 꼬집기: 고양이 위를 꾹 누른 채 잠깐 가만히 있으면
      if (pressing && G3() && h.region && (h.region !== 'head' || cfg.weird) && !h.pinchOn) {
        h.hold += dt; h.moved += speed * dt;
        if (h.hold > 0.42) { if (h.moved < 0.035) startPinch(h, wx, wy); else { h.hold = 0; h.moved = 0; } }
      }
      if (h.pinchOn && !pressing) endPinch(h);
      h.pinch += U.clamp(((h.pinchOn || (h === hands[0] && cat.grab.on && cat.grab.pinch)) ? 1 : 0) - h.pinch, -dt * 5, dt * 6);
      h.pet = !h.pinchOn && (h.region === 'back' || (h.region === 'head' && cfg.weird)) ? h.region : null;
      if (h.pet && !cat.grab.pinch) {
        h.petDist += speed * dt; // 드래그로 움직인 거리만큼만 쓰담으로 셈
        if (h.petDist > 0.32) { h.petDist = 0; pet(h.pet, wx, wy); }
        if (cfg.furfx && Math.random() < speed * dt * 5) spawnFur(wx, wy, cat.randomFur());
        rustle = Math.max(rustle, Math.min(1, speed * 0.8));
        if (!prim) prim = { h, ux: (wx - CX) / S, uy: (wy - CY) / S, hvx, hvy };
      }
    }
    const P0 = prim || { h: null, ux: 0, uy: 0, hvx: 0, hvy: 0 };
    cat.update(dt, { skipFur: G3(), press: !!prim, region: prim ? prim.h.pet : null, weird: cfg.weird, hasHand: hands.some(h => h.vis > 0.3), hx: P0.ux, hy: P0.uy, hvx: P0.hvx, hvy: P0.hvy });
    if (catOld) catOld.update(dt, { press: false, hx: 0, hy: 0, hvx: 0, hvy: 0 });
    Snd.setRustle(rustle);
    const purr = screen === 'game' ? U.clamp(cat.mood * 1.3 - 0.25, 0, 1) * (0.3 + 0.7 * cat.content) : 0;
    Snd.setPurr(purr, cat.breath * 0.5 + 0.5);
    for (const e of cat.events) { if (e === 'boing') Snd.ui.boing(); else Snd.meow(e, cat.B.pitch); }
    cat.events.length = 0; if (catOld) catOld.events.length = 0;
    updParts(dt);
  }
  function drawCatTo(c, target, alpha, scale) {
    if (!layer) { layer = U.canvas(cv.width, cv.height); lctx = layer.getContext('2d'); }
    lctx.setTransform(1, 0, 0, 1, 0, 0); lctx.clearRect(0, 0, layer.width, layer.height);
    applyCam(lctx); lctx.translate(CX, CY); lctx.scale(scale, scale); lctx.translate(-CX, -CY);
    c.shadow(lctx, CX, CY, S); c.draw(lctx, CX, CY, S);
    target.save(); target.setTransform(1, 0, 0, 1, 0, 0); target.globalAlpha = alpha; target.drawImage(layer, 0, 0); target.restore();
  }
  function render() {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.fillStyle = '#1b140f'; ctx.fillRect(0, 0, cv.width, cv.height);
    applyCam(ctx);
    const bx = -0.1 * W, by = -0.2 * H, bw = W * 1.2, bh = H * 1.2;
    if (bgOld) {
      ctx.drawImage(bgOld, bx, by, bw, bh);
      const e = U.ease.out(bgT); applyCam(ctx, 1 + 0.06 * (1 - e)); ctx.globalAlpha = e; ctx.drawImage(bgCv, bx, by, bw, bh); ctx.globalAlpha = 1; applyCam(ctx);
    } else if (bgCv) ctx.drawImage(bgCv, bx, by, bw, bh);
    const g3 = G3(), W3 = window.World3D;
    if (!g3) {
      if (catOld) { drawCatTo(catOld, ctx, 1 - U.ease.out(catT), 1 - 0.15 * catT); drawCatTo(cat, ctx, U.ease.out(catT), 0.88 + 0.12 * U.ease.back(catT)); applyCam(ctx); }
      else { cat.shadow(ctx, CX, CY, S); cat.draw(ctx, CX, CY, S); }
    }
    fctx.setTransform(1, 0, 0, 1, 0, 0); fctx.clearRect(0, 0, fx.width, fx.height);
    applyCam(fctx); drawParts();
    fctx.setTransform(DPR, 0, 0, DPR, 0, 0); drawDust();
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    const hss = hands.map((h, i) => {
      if (h.vis <= 0.01) return null;
      const shx = i ? W * 0.18 : W * 0.82, shy = H * 1.5, ang = Math.atan2(shy - h.y, shx - h.x) - Math.PI / 2 + U.clamp(-h.vx * 0.00012, -0.12, 0.12);
      const ca = Math.cos(-ang), sa = Math.sin(-ang), off = (1 - h.vis) * S * 0.6;
      const st = { press: h.press, pinch: h.pinch, t: T, lvx: h.vx * ca - h.vy * sa, lvy: h.vx * sa + h.vy * ca, scratch: 0, mirror: i === 1 };
      const hs = { x: h.x + off * (i ? -0.5 : 0.5), y: h.y + off, ang, press: h.press, pinch: h.pinch, pinchOn: h.pinchOn, vis: h.vis,
        lag: U.clamp(st.lvx / 120, -10, 10), drag: U.clamp(st.lvy / 900, -1, 1) };
      if (!(g3 && W3.handReady)) Hand.draw(g3 ? fctx : ctx, hs.x, hs.y, S * 0.165, ang, st, DPR, cfg.shadow, Math.min(1, h.vis * 1.6));
      return hs;
    });
    if (g3) {
      const { z, sy } = cam(), pin = hands.some(h => h.pinchOn);
      W3.render({ W, H, dpr: Math.min(DPR, cfg.hq ? 1.5 : 1), hq: cfg.hq, breed: catIdx, t: T, ax: CX + 0.03 * S * z, ay: CY + 0.16 * S * z + sy, k: S * z / W3.UNIT,
        hands: W3.handReady ? hss : null, cat: { mood: cat.mood, content: cat.content, sleep: cat.sleep, grab: cat.grab.on || pin, pinch: cat.grab.pinch || pin, touch: hands.some(h => h.pet) } });
    } else if (W3) W3.hide();
  }
  function frame(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000)); last = now;
    update(dt); render(); requestAnimationFrame(frame);
  }

  // ── 시작 ──
  let rT = 0;
  window.addEventListener('resize', () => {
    clearTimeout(rT); rT = setTimeout(() => {
      const oldW = W; layout(); cat = makeCat(cat.bi, cat); bgCv = renderBg(bgIdx); bgOld = null; catOld = null;
      if (Math.abs(oldW - W) > 80) buildTitle();
    }, 180);
  });
  function buildTitle() {
    const fs = U.clamp(Math.min(W * 0.11, H * 0.13), 44, 104);
    Title.build($('#title'), 'PET THE CAT', fs);
    const sub = $('#sub'); sub.innerHTML = ''; sub.appendChild(Title.plank('A COZY HEALING TIME', fs * 0.26));
  }
  layout();
  cat = makeCat(catIdx); bgCv = renderBg(bgIdx);
  countEl.textContent = count; buildSettings();
  hands[0].x = hands[0].tx = W * 0.7; hands[0].y = hands[0].ty = H * 0.8; hands[1].x = hands[1].tx = W * 0.3; hands[1].y = hands[1].ty = H * 0.8;
  requestAnimationFrame(frame);
  const start = () => { buildTitle(); $('#curtain').classList.add('off'); setTimeout(() => menu.classList.add('show'), 250); };
  let started = false; const go = () => { if (!started) { started = true; start(); } };
  if (document.fonts && document.fonts.load) Promise.all([document.fonts.load('80px "Alfa Slab One"'), document.fonts.load('20px "Jua"')]).then(go, go);
  setTimeout(go, 2200);
  window.__catpet = { get cat() { return cat; }, goGame, goMenu, cfg };
})();
