/* 파도 시뮬레이터 - sim.js
   물   : 1차원 천수 방정식(Shallow Water Equations). HLL 수치 유속 + 정수압 재구성(Audusse)
          → 질량 보존, 젖음/마름 경계, 벽 반사. 왼쪽 경계에서 리만 불변량으로 파도/쓰나미 생성.
   모래 : 바닥 전단응력에 의한 침식·퇴적, 부유사 이동, 안식각 사태, 떨어지는 물의 충격 세굴
   구조물: 모래주머니 / 콘크리트 벽 / 테트라포드 - 수압·충격력에 의한 전도, 기초 세굴에 의한 붕괴
   물보라: 벽에 막힌 흐름의 일부가 위로 솟구쳐 포물선을 그리며 떨어짐 (물의 양은 보존) */
(function (root) {
'use strict';
const WS = root.WS = root.WS || {};
const G = 9.81, DX = 0.5, N = 4000, L = N * DX, RHO = 1000, CFL = 0.42, WIND = 3, PV = 0.016;
Object.assign(WS, { G, DX, N, L, RHO, WIND });
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const sstep = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
function rng(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0; let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = rng(20261201);
Object.assign(WS, { clamp, sstep, rng, rand });
WS.hooks = { sound() {}, note() {} };
WS.snd = (n, x, v) => WS.hooks.sound(n, x, v);
WS.note = (k, x) => WS.hooks.note(k, x);
WS.X = { shore: 425, sandEnd: 506, road: 512, cityEnd: 1650, hillTop: 1850 };
const IROAD = Math.round(WS.X.road / DX);
const cell = x => { const i = Math.floor(x / DX); return i < 0 ? 0 : i >= N ? N - 1 : i; };
WS.cell = cell; WS.IROAD = IROAD;

const F64 = n => new Float64Array(n), F32 = n => new Float32Array(n);
const S = WS.S = {
  h: F64(N), hu: F64(N), b: F64(N), rock: F64(N), sand: F64(N), sed: F64(N), mud: F64(N),
  n2: F32(N), nx: F32(N), armor: new Uint8Array(N), mask: new Uint8Array(N),
  foam: F32(N), foam2: F32(N), hmax: F32(N), umax: F32(N),
  fh: F64(N + 1), fL: F64(N + 1), fR: F64(N + 1), fs: F64(N + 1), fm: F64(N + 1),
  eV: F64(N + 1), eU: F32(N + 1), eD: new Int8Array(N + 1), imp: F32(N + 1),
  t: 0, H: 1.5, tsT: -1, tsA: 0, h0: 16, smax: 15, gh: 16, gu: 0,
  roadVol: 0, roadMax: 0, wetEnd: 0, coastMax: 0, maxU: 0, maxLvl: 0, inund: 0
};
const EM = 600, emK = new Int32Array(EM), emD = new Int8Array(EM), emV = F64(EM), emU = F32(EM), emH = F32(EM);
let emN = 0;
WS.walls = [];
let wallId = 0;

/* ---------------- 지형 ---------------- */
function groundProfile(x) {
  if (x < 120) return -16;
  if (x < 425) return -0.3532 * Math.pow(425 - x, 2 / 3);           // Dean 평형 해빈 단면 h = A·x^(2/3)
  if (x < 488) return (x - 425) * 0.03;                              // 해변 경사 1:33
  if (x < 506) return 1.89 + 0.45 * sstep((x - 488) / 18);           // 해빈 둔덕(berm)
  if (x < 1650) return 2.4 + 3.6 * (x - 506) / 1144 + 0.25 * Math.sin((x - 506) / 70);
  if (x < 1850) return 6.0 + 34.3 * sstep((x - 1650) / 200);         // 언덕
  return 40.3 + 0.6 * Math.sin((x - 1850) / 23);
}
WS.groundProfile = groundProfile;

WS.reset = function (opt) {
  opt = opt || {};
  for (const k of ['h', 'hu', 'sed', 'mud', 'foam', 'foam2', 'hmax', 'umax', 'eV', 'eU', 'eD', 'imp']) S[k].fill(0);
  for (let i = 0; i < N; i++) {
    const x = (i + 0.5) * DX, g = groundProfile(x);
    let sd = 0, n = 0.025;
    if (x < 506) sd = x < 120 ? 1.2 : 2.5;
    else n = x < 1650 ? 0.06 : 0.045;
    S.rock[i] = g - sd; S.sand[i] = sd; S.n2[i] = n * n;
  }
  WS.walls.length = 0;
  rebuildBed();
  for (let i = 0; i < N; i++) if ((i + 0.5) * DX < 425 && S.b[i] < 0) S.h[i] = -S.b[i];
  S.h0 = -S.b[0];
  S.t = 0; S.tsT = -1; S.tsA = 0; S.H = opt.H != null ? opt.H : 1.5;
  S.smax = Math.sqrt(G * S.h0) + 2;
  S.roadVol = S.roadMax = S.coastMax = S.maxU = S.maxLvl = S.inund = 0;
  P.n = 0; FX.n = 0;
};

/* ---------------- 파도 입력 ---------------- */
function tsunamiEta(s, A) {
  if (s < 0) return 0;
  let e = 0;
  if (s < 10) e = -0.35 * A * Math.sin(Math.PI * s / 10);          // 물이 먼저 빠짐(골 선행)
  else if (s < 20) e = A * sstep((s - 10) / 10);
  else if (s < 50) e = A * (1 - 0.15 * (s - 20) / 30);
  else if (s < 90) e = 0.85 * A * (1 - sstep((s - 50) / 40));
  const s2 = s - 140;                                                  // 제2파
  if (s2 > 0 && s2 < 70) e += 0.5 * A * Math.pow(Math.sin(Math.PI * s2 / 70), 2);
  return e;
}
WS.waveEta = function (t) {
  const H = S.H;
  let e = 0;
  if (H > 0) {
    const w = 2 * Math.PI;                                             // 너울 주기 10~14.5초, 폭풍 해일로 평균 수위 상승(0.12H)
    e = 0.12 * H + 0.5 * H * (0.55 * Math.sin(w * t / 10) + 0.3 * Math.sin(w * t / 12.2 + 1.7) + 0.15 * Math.sin(w * t / 14.5 + 4.1));
  }
  if (S.tsT >= 0) e += tsunamiEta(t - S.tsT, S.tsA);
  return e;
};
WS.tsunamiPhase = function () { return S.tsT < 0 ? -1 : S.t - S.tsT; };
WS.launchTsunami = function (heightAtCoast) {
  S.tsT = S.t; S.tsA = 0.5 * heightAtCoast + 0.0085 * heightAtCoast * heightAtCoast;
  S.coastMax = 0; S.maxU = 0; S.maxLvl = 0; S.inund = 0; S.hmax.fill(0); S.umax.fill(0);
};

function ghost() {
  const h0 = S.h0, eta = WS.waveEta(S.t);
  const hT = Math.max(0.5, h0 + eta), c0 = Math.sqrt(G * h0), cT = Math.sqrt(G * hT);
  const Rp = 2 * (cT - c0) + 2 * cT;                 // 들어오는 리만 불변량 u + 2c
  const hI = S.h[0], uI = hI > 1e-3 ? S.hu[0] / hI : 0;
  const Rm = uI - 2 * Math.sqrt(G * hI);             // 나가는 리만 불변량 u - 2c (반사파 흡수)
  const cg = Math.max(0, (Rp - Rm) / 4);
  S.gh = cg * cg / G; S.gu = (Rp + Rm) / 2;
}

function addEmit(k, d, v, u, h) {
  if (emN >= EM || v <= 0) return;
  emK[emN] = k; emD[emN] = d; emV[emN] = v; emU[emN] = u; emH[emN] = h; emN++;
}

/* ---------------- 천수 방정식 1스텝 ---------------- */
function step(dt) {
  const h = S.h, hu = S.hu, b = S.b, fh = S.fh, fL = S.fL, fR = S.fR, fs = S.fs, fm = S.fm, sed = S.sed, mud = S.mud, nx = S.nx;
  ghost();
  const hd = 1e-5;
  let smax = 0.5;
  emN = 0;
  for (let k = 0; k <= N; k++) {
    let hL, uL, bL, hR, uR, bR, sL0 = 0, mL0 = 0, sR0 = 0, mR0 = 0;
    if (k === 0) { hL = S.gh; uL = S.gu; bL = b[0]; }
    else {
      const j = k - 1; hL = h[j]; bL = b[j];
      if (hL > hd) { const iv = 1 / hL; uL = hu[j] * iv; sL0 = sed[j] * iv; mL0 = mud[j] * iv; } else uL = 0;
    }
    if (k === N) { hR = h[N - 1]; bR = b[N - 1]; uR = hR > hd ? -hu[N - 1] / hR : 0; }
    else {
      hR = h[k]; bR = b[k];
      if (hR > hd) { const iv = 1 / hR; uR = hu[k] * iv; sR0 = sed[k] * iv; mR0 = mud[k] * iv; } else uR = 0;
    }
    if (hL <= hd && hR <= hd) { fh[k] = 0; fL[k] = 0; fR[k] = 0; fs[k] = 0; fm[k] = 0; continue; }
    const bs = bL > bR ? bL : bR;
    let hLs = hL + bL - bs; if (hLs < 0) hLs = 0;
    let hRs = hR + bR - bs; if (hRs < 0) hRs = 0;
    let F0 = 0, F1 = 0;
    if (hLs > hd || hRs > hd) {
      const cL = Math.sqrt(G * hLs), cR = Math.sqrt(G * hRs);
      let sL, sR;
      if (hLs <= hd) { sL = uR - 2 * cR; sR = uR + cR; }
      else if (hRs <= hd) { sL = uL - cL; sR = uL + 2 * cL; }
      else { sL = Math.min(uL - cL, uR - cR); sR = Math.max(uL + cL, uR + cR); }
      const qL = hLs * uL, qR = hRs * uR;
      const gL = qL * uL + 0.5 * G * hLs * hLs, gR = qR * uR + 0.5 * G * hRs * hRs;
      if (sL >= 0) { F0 = qL; F1 = gL; }
      else if (sR <= 0) { F0 = qR; F1 = gR; }
      else {
        const iv = 1 / (sR - sL);
        F0 = (sR * qL - sL * qR + sL * sR * (hRs - hLs)) * iv;
        F1 = (sR * gL - sL * gR + sL * sR * (qR - qL)) * iv;
      }
      const a = -sL > sR ? -sL : sR;
      if (a > smax) smax = a;
    }
    fh[k] = F0;
    fL[k] = F1 + 0.5 * G * (hL * hL - hLs * hLs);
    fR[k] = F1 + 0.5 * G * (hR * hR - hRs * hRs);
    fs[k] = F0 > 0 ? F0 * sL0 : F0 * sR0;
    fm[k] = F0 > 0 ? F0 * mL0 : F0 * mR0;
    // 벽 충돌 → 물보라 (막힌 흐름의 일부가 위로 솟구침)
    if (k > 0 && k < N) {
      if (uL > 0.35 && hL > 0.04 && bR > bL + 0.2) {
        const beta = 1 - hLs / hL;
        if (beta > 0.25) addEmit(k, 1, (nx[k] > 0 ? 0.08 : 0.3) * beta * hL * uL * dt, uL, hL);
      } else if (uR < -0.35 && hR > 0.04 && bL > bR + 0.2) {
        const beta = 1 - hRs / hR;
        if (beta > 0.25) addEmit(k, -1, (nx[k - 1] > 0 ? 0.08 : 0.3) * beta * hR * -uR * dt, -uR, hR);
      }
    }
  }
  const r = dt / DX, n2 = S.n2;
  for (let i = 0; i < N; i++) {
    const dfh = fh[i + 1] - fh[i];
    if (h[i] === 0 && dfh === 0) continue;
    let nh = h[i] - r * dfh;
    let nq = hu[i] - r * (fL[i + 1] - fR[i]);
    let ns = sed[i] - r * (fs[i + 1] - fs[i]);
    let nm = mud[i] - r * (fm[i + 1] - fm[i]);
    if (nh < 1e-4) {
      if (nh < 0) nh = 0;
      nq = 0;
      if (nh === 0) { if (ns > 0) S.sand[i] += ns; ns = 0; nm = 0; }
    } else {
      const au = Math.abs(nq / nh);
      nq /= 1 + dt * G * (n2[i] + nx[i]) * au / (nh * Math.cbrt(nh));   // Manning 마찰 (반암시적)
      const lim = 22 * nh;
      if (nq > lim) nq = lim; else if (nq < -lim) nq = -lim;
    }
    h[i] = nh; hu[i] = nq; sed[i] = ns > 0 ? ns : 0; mud[i] = nm > 0 ? nm : 0;
  }
  for (let e = 0; e < emN; e++) {
    const k = emK[e], d = emD[e], c = d > 0 ? k - 1 : k;
    let v = emV[e];
    const cap = h[c] * DX * 0.4;
    if (v > cap) v = cap;
    if (v <= 0) continue;
    const dh = v / DX, u = hu[c] / h[c];
    h[c] -= dh; hu[c] -= dh * u;
    S.eV[k] += v; S.eD[k] = d;
    if (emU[e] > S.eU[k]) S.eU[k] = emU[e];
    const P = RHO * emH[e] * emU[e] * emU[e];
    if (P > S.imp[k]) S.imp[k] = P;
    // 벽 앞 세굴: 반사파와 벽면을 타고 떨어지는 물(downrush)이 벽 바로 앞 모래를 파냄
    const q = emH[e] * emU[e] * emU[e] * dt;
    for (let j = 0; j < 3; j++) {
      const i = c - d * j;
      if (i < 0 || i >= N || S.sand[i] <= 0 || S.armor[i] || S.mask[i]) continue;
      const dz = Math.min(S.sand[i], KTOE * q * (j === 0 ? 1 : j === 1 ? 0.6 : 0.3));
      const o = clamp(c - d * (4 + j), 0, N - 1);                    // 되돌아가는 물이 바다 쪽으로 운반
      S.sand[i] -= dz; if (S.h[o] > 0.02) S.sed[o] += dz; else S.sand[o] += dz;
    }
  }
  S.smax = smax;
}

/* ---------------- 모래 ---------------- */
const M_ERO = 0.05, USC2 = 2.5e-4, WSET = 0.03, KIMP = 5e-4, KTOE = 0.05;
function sediment(dt) {
  const h = S.h, hu = S.hu, sand = S.sand, sed = S.sed, mud = S.mud, n2 = S.n2, armor = S.armor, mask = S.mask;
  for (let i = 0; i < N; i++) {
    const hi = h[i];
    if (hi < 0.02) { if (hi === 0 && sed[i] > 0) { sand[i] += sed[i]; sed[i] = 0; } continue; }
    const u = hu[i] / hi;
    if (sand[i] > 0 && !armor[i] && !mask[i]) {
      const us2 = G * n2[i] / Math.cbrt(hi) * u * u;               // 마찰속도² = Cf·u²
      if (us2 > USC2) { const E = Math.min(sand[i], M_ERO * (us2 - USC2) * dt); sand[i] -= E; sed[i] += E; }
    }
    if (sed[i] > 0) {
      let D = WSET * sed[i] / hi * dt;                               // 침강 퇴적 ws·C
      const over = sed[i] - 0.25 * hi; if (over > D) D = over;
      if (D > sed[i]) D = sed[i];
      sed[i] -= D; sand[i] += D;
    }
    if (i >= IROAD) { const au = Math.abs(u); mud[i] += 0.0015 * hi * (au > 1 ? 1 : au) * dt; }
    if (mud[i] > 0) mud[i] *= 1 - 0.006 * dt;
  }
}
function avalanche() {
  const rock = S.rock, sand = S.sand, h = S.h, mask = S.mask, armor = S.armor;
  const i1 = IROAD + 200;
  for (let i = 0; i < i1; i++) {
    if (mask[i] || mask[i + 1] || armor[i] || armor[i + 1]) continue;
    const d = rock[i] + sand[i] - rock[i + 1] - sand[i + 1];
    const lim = (h[i] > 0.02 || h[i + 1] > 0.02 ? 0.45 : 0.7) * DX;   // 안식각 (물속이 더 완만)
    if (d > lim) { const m = Math.min(sand[i], (d - lim) * 0.5); sand[i] -= m; sand[i + 1] += m; }
    else if (-d > lim) { const m = Math.min(sand[i + 1], (-d - lim) * 0.5); sand[i + 1] -= m; sand[i] += m; }
  }
}
WS.ground = i => S.rock[i] + S.sand[i];

/* ---------------- 구조물 ---------------- */
const WT = WS.WT = {
  bag: { w: 1.5, step: 0.35, max: 12, embed: 0, name: '모래주머니' },
  concrete: { w: 1.0, step: 1.0, max: 8, embed: 0.5, name: '콘크리트 벽' },
  tetra: { w: 4.0, step: 1.9, max: 2, embed: 0, name: '테트라포드' }
};
function rebuildBed() {
  const b = S.b, rock = S.rock, sand = S.sand, nx = S.nx, armor = S.armor, mask = S.mask;
  for (let i = 0; i < N; i++) b[i] = rock[i] + sand[i];
  nx.fill(0); armor.fill(0); mask.fill(0);
  for (const w of WS.walls) {
    if (w.st === 'gone') continue;
    if (w.st === 'down') {
      for (let i = w.li0; i <= w.li1; i++) if (i >= 0 && i < N && w.lz > b[i]) b[i] = w.lz;
      continue;
    }
    const tet = w.type === 'tetra';
    const top = w.base + (w.st === 'tilt' ? w.ht * Math.cos(w.ang) : w.ht) * (tet ? 0.55 : 1);
    for (let i = w.i0; i <= w.i1; i++) {
      if (top > b[i]) b[i] = top;
      if (tet) nx[i] = 0.025; else mask[i] = 1;
    }
    if (tet) for (let i = w.i0 - 2; i <= w.i1 + 2; i++) if (i >= 0 && i < N) armor[i] = 1;
  }
}
WS.rebuildBed = rebuildBed;

function wallAt(x0, x1) {
  for (const w of WS.walls) if (w.st !== 'gone' && w.x0 < x1 && w.x1 > x0) return w;
  return null;
}
WS.wallAt = wallAt;
WS.build = function (type, x) {
  if (x < 330 || x > 600) return '여기에는 설치할 수 없습니다 (해변~해안도로 사이)';
  const def = WT[type];
  if (type === 'sand') return WS.addSand(x, 0.5);
  const x0 = Math.round((x - def.w / 2) / DX) * DX, x1 = x0 + def.w;
  const i0 = Math.round(x0 / DX), i1 = Math.round(x1 / DX) - 1;
  const ex = wallAt(x0 + 0.01, x1 - 0.01);
  if (ex) {
    if (ex.st !== 'up') return '무너진 구조물입니다. 철거 후 다시 지으세요';
    if (ex.type !== type) return '다른 구조물이 있습니다';
    if (ex.n >= WT[type].max) return '더 높일 수 없습니다';
    ex.n++; ex.ht = ex.embed + ex.n * WT[type].step;
    rebuildBed(); WS.snd('build', x); return null;
  }
  let gmin = 1e9;
  for (let i = i0; i <= i1; i++) gmin = Math.min(gmin, WS.ground(i));
  if (gmin < -3) return '너무 깊은 바다입니다';
  for (const B of (WS.buildings || [])) if (B.st !== 'gone' && B.x < x1 && B.x + B.w > x0) return '건물이 있는 곳입니다';
  const w = { id: ++wallId, type, x0, x1, i0, i1, n: 1, embed: def.embed, base: gmin - def.embed, ht: def.embed + def.step,
    st: 'up', ang: 0, av: 0, dir: 1, sup: 1, dmg: 0, bagT: 0 };
  // 설치 자리의 물은 바다 쪽으로 밀어냄
  for (let i = i0; i <= i1; i++) { if (i0 > 0) S.h[i0 - 1] += S.h[i]; S.h[i] = 0; S.hu[i] = 0; }
  WS.walls.push(w);
  rebuildBed();
  WS.snd('build', x);
  if (type === 'tetra') WS.note('tetra');
  return null;
};
WS.addSand = function (x, amt) {
  for (let i = cell(x - 2.5); i <= cell(x + 2.5); i++) {
    if (S.mask[i]) continue;
    const t = ((i + 0.5) * DX - x) / 2.5;
    const add = amt * 0.5 * (1 + Math.cos(Math.PI * clamp(t, -1, 1)));
    if (S.h[i] > 0) S.h[Math.max(0, i - 6)] += Math.min(S.h[i], add);
    S.sand[i] += add;
  }
  rebuildBed(); WS.snd('sand', x);
  return null;
};
WS.remove = function (x) {
  const w = wallAt(x - 0.6, x + 0.6);
  if (w) { w.st = 'gone'; WS.walls.splice(WS.walls.indexOf(w), 1); rebuildBed(); WS.snd('remove', x); return null; }
  if (x < 330 || x > 600) return '여기에는 사용할 수 없습니다';
  const i = cell(x);
  if (S.sand[i] < 0.05) return '파낼 모래가 없습니다';
  for (let k = cell(x - 2); k <= cell(x + 2); k++) {
    if (S.mask[k]) continue;
    const t = ((k + 0.5) * DX - x) / 2;
    S.sand[k] = Math.max(0, S.sand[k] - 0.5 * 0.5 * (1 + Math.cos(Math.PI * clamp(t, -1, 1))));
  }
  rebuildBed(); WS.snd('sand', x);
  return null;
};
function surfAt(i) { return S.h[i] > 0.005 ? S.h[i] + S.b[i] : -99; }

WS.updateWalls = function (dt) {
  let changed = false;
  for (let wi = WS.walls.length - 1; wi >= 0; wi--) {
    const w = WS.walls[wi];
    if (w.st === 'up') {
      const iL = Math.max(1, w.i0 - 1), iR = Math.min(N - 2, w.i1 + 1);
      const gL = Math.min(WS.ground(iL), WS.ground(iL - 1)), gR = Math.min(WS.ground(iR), WS.ground(iR + 1));
      if (w.type === 'tetra') {                                       // 테트라포드는 세굴 구멍으로 가라앉으며 계속 보호
        const gm = Math.min(gL, gR);
        if (gm < w.base - 0.3) { w.base -= 0.2 * dt; changed = true; }
        continue;
      }
      const dL = Math.max(0, surfAt(iL) - w.base), dR = Math.max(0, surfAt(iR) - w.base);
      let F = 0.5 * RHO * G * (dL * dL - dR * dR);                      // 정수압 차이
      F += 1.4 * (S.imp[w.i0] - S.imp[w.i1 + 1]);                        // 파도 충격력 ~ ρ·h·u²
      w.F = F;
      const wid = w.x1 - w.x0;
      const uL = w.base - gL, uR = w.base - gR;                          // + 이면 기초 아래가 파임
      const um = Math.max(uL, uR);
      if (w.type === 'concrete') {
        const Wt = 2400 * G * wid * w.ht;
        const Mres = Wt * wid / 2 + 9000 * G * w.embed * w.embed;
        const Mdrv = Math.abs(F) * Math.max(0.3, Math.min(w.ht, Math.max(dL, dR)) / 3);
        if (Mdrv > Mres) { w.dmg += (Mdrv / Mres - 1) * dt * 1.5; w.fd = F > 0 ? 1 : -1; }
        if (um > 0.03) { w.sup -= (um - 0.03) * 0.5 * dt; w.ud = uL > uR ? -1 : 1; if (w.sup < 0.7) WS.note('scour', w.x0); }
        else if (w.sup < 1) w.sup = Math.min(1, w.sup + 0.01 * dt);
        if (w.sup <= 0 || w.dmg >= 1) {
          w.st = 'tilt'; w.dir = w.sup <= 0 ? w.ud : w.fd; w.av = 0.15;
          WS.snd('crack', w.x0, 1); WS.note(w.sup <= 0 ? 'wallScour' : 'wallPush', w.x0);
        }
      } else {                                                             // 모래주머니
        const Wt = 1700 * G * wid * w.ht * 0.85;
        w.bagT -= dt;
        const top = w.base + w.ht, over = Math.max(0, Math.max(surfAt(iL), surfAt(iR)) - top);
        const slide = Math.abs(F) > 0.45 * Wt;
        const wash = over > 0.15 && Math.abs(S.imp[w.i0] + S.imp[w.i1 + 1]) > 3000;
        const sink = um > 0.12;
        if ((slide || wash || sink) && w.bagT <= 0) {
          w.n--; w.ht = w.n * WT.bag.step; w.bagT = sink && !slide ? 1.2 : 0.45;
          const d = F >= 0 ? 1 : -1;
          WS.addDebris && WS.addDebris({ kind: 'bag', x: d > 0 ? w.x1 + 0.3 : w.x0 - 0.3, y: top, w: 0.7, h: 0.3, dens: 1.5,
            vx: d * (1 + rand() * 2), vy: 1 });
          if (sink) w.base = Math.max(w.base - 0.15, Math.min(gL, gR));
          WS.snd('thud', w.x0, 0.6); WS.note('bagFail', w.x0);
          changed = true;
          if (w.n <= 0) { WS.walls.splice(wi, 1); continue; }
        }
      }
    } else if (w.st === 'tilt') {
      w.av += (G / Math.max(1.5, w.ht)) * Math.sin(w.ang + 0.06) * 1.6 * dt;
      w.ang += w.av * dt;
      changed = true;
      if (w.ang >= Math.PI / 2 - 0.08) {
        w.ang = Math.PI / 2; w.st = 'down';
        const len = w.ht, th = w.x1 - w.x0;
        let a, c;
        if (w.dir > 0) { a = w.x1; c = w.x1 + len; } else { a = w.x0 - len; c = w.x0; }
        w.li0 = cell(a); w.li1 = cell(c - 0.01);
        let g = -1e9;
        for (let i = w.li0; i <= w.li1; i++) g = Math.max(g, WS.ground(i));
        w.lz = Math.min(g, w.base + 0.6) + th;
        w.lx0 = a; w.lx1 = c;
        WS.snd('crash', w.x0, 1);
      }
    }
  }
  if (changed) rebuildBed();
};

/* ---------------- 물보라 입자 (질량 보존) ---------------- */
const PC = 2600;
const P = WS.P = { n: 0, x: F32(PC), y: F32(PC), vx: F32(PC), vy: F32(PC) };
function spawnSpray() {
  const eV = S.eV, eU = S.eU, eD = S.eD, h = S.h, b = S.b;
  let total = 0, tx = 0;
  for (let k = 1; k < N; k++) {
    let v = eV[k];
    if (v < PV) continue;
    const d = eD[k], c = d > 0 ? k - 1 : k, U = Math.max(eU[k], 0.6), hc = h[c];
    total += v; tx = k * DX;
    while (v >= PV) {
      if (P.n >= PC) { h[c] += v / DX; v = 0; break; }
      const j = P.n++;
      P.x[j] = k * DX - d * (0.05 + 0.25 * rand());
      P.y[j] = b[c] + hc + 0.25 * rand();
      P.vy[j] = (0.85 + 0.75 * rand()) * U + 0.6 * Math.sqrt(G * hc) * rand();
      P.vx[j] = d * U * (0.5 * rand() - 0.3);
      v -= PV;
      if (rand() < 0.35) WS.fx(0, P.x[j], P.y[j], P.vx[j] * 0.6 + (rand() - 0.5), P.vy[j] * (0.6 + 0.6 * rand()), 0.6 + rand() * 0.8, 0.05 + rand() * 0.1);
    }
    eV[k] = v;
    eU[k] *= 0.6;
  }
  if (total > 0.05) { WS.snd('splash', tx, Math.min(1, total * 0.8)); WS.note('wallHit', tx); }
}
function deposit(i, vol, vx, vy) {
  const dh = vol / DX;
  S.h[i] += dh; S.hu[i] += dh * vx * 0.5;
  S.foam[i] = Math.min(1.4, S.foam[i] + vol * 8);
  if (S.sand[i] > 0 && !S.armor[i] && !S.mask[i] && S.h[i] < 0.7) {          // 떨어지는 물에 의한 충격 세굴
    const e = Math.min(S.sand[i], KIMP * vol * (vx * vx + vy * vy) / DX * (1 - S.h[i] / 0.7));
    S.sand[i] -= e; S.sed[i] += e;
    if (e > 0.0004 && rand() < 0.3) WS.fx(6, (i + 0.5) * DX, S.b[i] + S.h[i], (rand() - 0.5) * 3, 1 + rand() * 2, 0.8, 0.06);
  }
}
function updateSpray(dt) {
  const h = S.h, b = S.b;
  let n = P.n;
  for (let j = 0; j < n; j++) {
    let vx = P.vx[j], vy = P.vy[j] - G * dt;
    vx += (WIND - vx) * 0.12 * dt;
    const x0 = P.x[j], y0 = P.y[j];
    let x = x0 + vx * dt, y = y0 + vy * dt;
    if (x < 0.5 || x > L - 0.5) { n--; P.x[j] = P.x[n]; P.y[j] = P.y[n]; P.vx[j] = P.vx[n]; P.vy[j] = P.vy[n]; j--; continue; }
    const i = (x / DX) | 0, i0 = (x0 / DX) | 0;
    if (i !== i0 && b[i] > y0) {                       // 벽 옆면에 부딪힘 → 튕겨 위로 타고 오름
      vx = -0.25 * vx; x = x0;
      if (y <= b[i0] + h[i0]) { deposit(i0, PV, vx, vy); n--; P.x[j] = P.x[n]; P.y[j] = P.y[n]; P.vx[j] = P.vx[n]; P.vy[j] = P.vy[n]; j--; continue; }
    } else if (y <= b[i] + h[i]) {
      deposit(i, PV, vx, vy);
      n--; P.x[j] = P.x[n]; P.y[j] = P.y[n]; P.vx[j] = P.vx[n]; P.vy[j] = P.vy[n]; j--; continue;
    }
    P.x[j] = x; P.y[j] = y; P.vx[j] = vx; P.vy[j] = vy;
  }
  P.n = n;
}

/* ---------------- 거품 ---------------- */
function foamUpdate(dt) {
  const foam = S.foam, f2 = S.foam2, h = S.h, hu = S.hu, b = S.b;
  const dec = 1 - 0.4 * dt;
  f2[0] = 0; f2[N - 1] = 0;
  for (let i = 1; i < N - 1; i++) {
    const hi = h[i];
    if (hi < 0.01) { f2[i] = 0; continue; }
    const u = hu[i] / hi;
    const xs = i - u * dt / DX, i0 = Math.floor(xs), fr = xs - i0;
    let v = (i0 >= 0 && i0 < N - 1) ? foam[i0] * (1 - fr) + foam[i0 + 1] * fr : 0;
    if (h[i - 1] > 0.01 && h[i + 1] > 0.01) {
      const s = ((h[i - 1] + b[i - 1]) - (h[i + 1] + b[i + 1])) / (2 * DX) * (u > 0 ? 1 : -1);
      const au = u > 0 ? u : -u;
      if (s > 0.15 && au > 0.5) {
        v += (s - 0.15) * 5 * dt * au;
        if (rand() < (s - 0.15) * au * dt * 6) WS.fx(0, (i + 0.5) * DX, hi + b[i] + 0.1, u * 0.8, 0.8 + rand() * 2, 0.6, 0.06 + rand() * 0.08);
      }
      if (au > 2.5 && hi < 4) v += 0.25 * dt * (au - 2.5);
    }
    f2[i] = v > 1.3 ? 1.3 : v * dec;
  }
  S.foam = f2; S.foam2 = foam;
}

/* ---------------- 시각 효과 입자 ---------------- */
const FXC = 3000;
const FX = WS.FX = { n: 0, k: new Uint8Array(FXC), x: F32(FXC), y: F32(FXC), vx: F32(FXC), vy: F32(FXC), life: F32(FXC), max: F32(FXC), s: F32(FXC) };
// 0 물방울, 1 유리 파편, 2 먼지, 3 불꽃, 4 연기, 5 물튀김(차), 6 모래알
WS.fx = function (k, x, y, vx, vy, life, s) {
  if (FX.n >= FXC) return;
  const j = FX.n++;
  FX.k[j] = k; FX.x[j] = x; FX.y[j] = y; FX.vx[j] = vx; FX.vy[j] = vy; FX.life[j] = life; FX.max[j] = life; FX.s[j] = s;
};
function updateFX(dt) {
  let n = FX.n;
  const h = S.h, b = S.b, hu = S.hu;
  for (let j = 0; j < n; j++) {
    let life = FX.life[j] - dt;
    const k = FX.k[j];
    let x = FX.x[j], y = FX.y[j], vx = FX.vx[j], vy = FX.vy[j];
    const i = cell(x), top = b[i] + h[i];
    if (k === 0 || k === 5 || k === 6) {
      vy -= G * dt; vx += (WIND - vx) * 0.3 * dt;
      if (y < top && vy < 0) life = 0;
    } else if (k === 1) {
      vy -= G * dt;
      if (y < top) {
        if (h[i] > 0.05) { vx += (hu[i] / h[i] - vx) * 2 * dt; vy *= 0.85; }
        else { vx = 0; vy = 0; y = top; }
      }
    } else if (k === 2) { vy = vy * (1 - dt) + 0.2 * dt; vx *= 1 - dt; FX.s[j] += dt * 1.2; }
    else if (k === 3) { vy += 2.5 * dt; FX.s[j] *= 1 - 0.8 * dt; vx += (WIND * 0.4 - vx) * dt; }
    else if (k === 4) { vy = vy * (1 - 0.3 * dt) + 0.6 * dt; vx += (WIND * 0.6 - vx) * 0.4 * dt; FX.s[j] += dt * 0.9; }
    x += vx * dt; y += vy * dt;
    if (life <= 0 || x < 0 || x > L) {
      n--; FX.k[j] = FX.k[n]; FX.x[j] = FX.x[n]; FX.y[j] = FX.y[n]; FX.vx[j] = FX.vx[n]; FX.vy[j] = FX.vy[n];
      FX.life[j] = FX.life[n]; FX.max[j] = FX.max[n]; FX.s[j] = FX.s[n]; j--; continue;
    }
    FX.x[j] = x; FX.y[j] = y; FX.vx[j] = vx; FX.vy[j] = vy; FX.life[j] = life;
  }
  FX.n = n;
}

/* ---------------- 통계 ---------------- */
function stats() {
  const h = S.h, hu = S.hu, b = S.b, hmax = S.hmax, umax = S.umax;
  let road = 0, rd = 0, wet = 0;
  for (let i = 0; i < N; i++) {
    const hh = h[i];
    if (hh < 0.01) continue;
    wet = i;
    if (i >= IROAD) {
      road += hh * DX; if (hh > rd) rd = hh;
      const u = Math.abs(hu[i] / hh);
      if (hh > hmax[i]) hmax[i] = hh;
      if (u > umax[i]) umax[i] = u;
      if (hh > 0.1) {
        if (u > S.maxU && hh > 0.3) S.maxU = u;
        const x = (i + 0.5) * DX - WS.X.road; if (x > S.inund) S.inund = x;
      }
    }
  }
  const ic = IROAD - 30;
  for (let i = ic - 20; i < ic + 20; i++) { const lv = h[i] + b[i]; if (h[i] > 0.01 && lv > S.coastMax) S.coastMax = lv; }
  S.roadVol = road; S.roadMax = rd; S.wetEnd = (wet + 0.5) * DX;
  let f = cell(WS.X.shore), dry = 0;                    // 파도가 올라온 최전선
  for (let i = f; i < IROAD + 4; i++) { if (h[i] < 0.01) { if (++dry > 3) break; } else { dry = 0; f = i; } }
  S.front = (f + 0.5) * DX;
}

/* ---------------- 프레임 ---------------- */
WS.simFrame = function (dt) {
  S.imp.fill(0);
  let t = 0, it = 0;
  while (t < dt - 1e-9 && it < 40) {
    let sdt = CFL * DX / S.smax;
    if (sdt > dt - t) sdt = dt - t;
    if (sdt > 0.02) sdt = 0.02;
    step(sdt);
    S.t += sdt; t += sdt; it++;
  }
  sediment(dt);
  avalanche();
  WS.updateWalls(dt);
  rebuildBed();
  spawnSpray();
  updateSpray(dt);
  foamUpdate(dt);
  updateFX(dt);
  stats();
};
WS.waterOnly = function (dt) {               // 미리 돌리기(로딩) 용
  let t = 0;
  while (t < dt - 1e-9) {
    let sdt = Math.min(CFL * DX / S.smax, dt - t, 0.02);
    step(sdt); S.t += sdt; t += sdt;
  }
  for (let k = 0; k <= N; k++) S.eV[k] = 0;
};
WS.surf = function (x) {                     // 수면(또는 지면) 높이, 선형 보간
  const f = x / DX - 0.5, i = Math.floor(f), t = f - i;
  const a = clamp(i, 0, N - 1), c = clamp(i + 1, 0, N - 1);
  return (S.b[a] + S.h[a]) * (1 - t) + (S.b[c] + S.h[c]) * t;
};
WS.depth = x => S.h[cell(x)];
WS.vel = x => { const i = cell(x); return S.h[i] > 0.01 ? S.hu[i] / S.h[i] : 0; };
WS.bed = x => S.b[cell(x)];
})(typeof window !== 'undefined' ? window : globalThis);
