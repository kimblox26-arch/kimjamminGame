// 천문 계산 (저정밀 공식, 관측용으로 충분 — 오차 수 분각 이내)
export const D2R = Math.PI / 180, R2D = 180 / Math.PI;
const norm360 = (x) => ((x % 360) + 360) % 360;
const sind = (x) => Math.sin(x * D2R), cosd = (x) => Math.cos(x * D2R);

export const julian = (ms) => ms / 86400000 + 2440587.5;

// 지방 항성시 (도)
export function lst(jd, lonDeg) {
  const d = jd - 2451545.0, T = d / 36525;
  return norm360(280.46061837 + 360.98564736629 * d + 0.000387933 * T * T + lonDeg);
}

const EPS = 23.43928 * D2R;
export function eclToEqu(lamDeg, betDeg, r = 1) {
  const cb = cosd(betDeg), x = cb * cosd(lamDeg), y = cb * sind(lamDeg), z = sind(betDeg);
  return [x * r, (y * Math.cos(EPS) - z * Math.sin(EPS)) * r, (y * Math.sin(EPS) + z * Math.cos(EPS)) * r];
}
export const vecFromRaDec = (raDeg, decDeg) => {
  const c = cosd(decDeg);
  return [c * cosd(raDeg), c * sind(raDeg), sind(decDeg)];
};
export const raDecFromVec = (v) => {
  const r = Math.hypot(v[0], v[1], v[2]);
  return [norm360(Math.atan2(v[1], v[0]) * R2D), Math.asin(v[2] / r) * R2D];
};

export function sun(jd) {
  const n = jd - 2451545.0;
  const L = 280.46 + 0.9856474 * n, g = 357.528 + 0.9856003 * n;
  const lam = L + 1.915 * sind(g) + 0.02 * sind(2 * g);
  return { v: eclToEqu(lam, 0), lam: norm360(lam) };
}

export function moon(jd) {
  const T = (jd - 2451545.0) / 36525;
  const lam = 218.32 + 481267.881 * T + 6.29 * sind(135.0 + 477198.87 * T) - 1.27 * sind(259.3 - 413335.36 * T)
    + 0.66 * sind(235.7 + 890534.22 * T) + 0.21 * sind(269.9 + 954397.74 * T) - 0.19 * sind(357.5 + 35999.05 * T)
    - 0.11 * sind(186.5 + 966404.03 * T);
  const bet = 5.13 * sind(93.3 + 483202.02 * T) + 0.28 * sind(228.2 + 960400.89 * T)
    - 0.28 * sind(318.3 + 6003.15 * T) - 0.17 * sind(217.6 - 407332.21 * T);
  const par = 0.9508 + 0.0518 * cosd(135.0 + 477198.87 * T) + 0.0095 * cosd(259.3 - 413335.36 * T)
    + 0.0078 * cosd(235.7 + 890534.22 * T) + 0.0028 * cosd(269.9 + 954397.74 * T);
  return { v: eclToEqu(lam, bet), lam: norm360(lam), par, distKm: 6378.14 / sind(par) };
}

// JPL 근사 궤도요소 (1800–2050)
const EL = {
  mercury: [0.38709927, 0.20563593, 7.00497902, 252.2503235, 77.45779628, 48.33076593, 0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081],
  venus: [0.72333566, 0.00677672, 3.39467605, 181.9790995, 131.60246718, 76.67984255, 0.0000039, -0.00004107, -0.0007889, 58517.81538729, 0.00268329, -0.27769418],
  earth: [1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0, 0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0],
  mars: [1.52371034, 0.0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891, 0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343],
  jupiter: [5.202887, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909, -0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106],
  saturn: [9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448, -0.0012506, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794],
};
function helio(name, T) {
  const e0 = EL[name];
  const [a, e, I, L, wb, Om] = e0.slice(0, 6).map((x, i) => x + e0[i + 6] * T);
  const w = wb - Om; let M = norm360(L - wb); if (M > 180) M -= 360;
  let E = M + R2D * e * sind(M);
  for (let k = 0; k < 6; k++) E -= (E - R2D * e * sind(E) - M) / (1 - e * cosd(E));
  const xp = a * (cosd(E) - e), yp = a * Math.sqrt(1 - e * e) * sind(E);
  const cw = cosd(w), sw = sind(w), cO = cosd(Om), sO = sind(Om), cI = cosd(I), sI = sind(I);
  return [
    (cw * cO - sw * sO * cI) * xp + (-sw * cO - cw * sO * cI) * yp,
    (cw * sO + sw * cO * cI) * xp + (-sw * sO + cw * cO * cI) * yp,
    sw * sI * xp + cw * sI * yp,
  ];
}
export const PLANETS = [
  { id: 'mercury', ko: '수성', en: 'Mercury', H: -0.6, k: 0.038, col: [0.85, 0.78, 0.7] },
  { id: 'venus', ko: '금성', en: 'Venus', H: -4.4, k: 0.013, col: [1.0, 0.96, 0.85] },
  { id: 'mars', ko: '화성', en: 'Mars', H: -1.52, k: 0.016, col: [1.0, 0.55, 0.35] },
  { id: 'jupiter', ko: '목성', en: 'Jupiter', H: -9.4, k: 0.005, col: [1.0, 0.92, 0.8] },
  { id: 'saturn', ko: '토성', en: 'Saturn', H: -8.88, k: 0.044, col: [1.0, 0.9, 0.68] },
];
export function planets(jd) {
  const T = (jd - 2451545.0) / 36525;
  const E = helio('earth', T);
  return PLANETS.map((p) => {
    const h = helio(p.id, T);
    const g = [h[0] - E[0], h[1] - E[1], h[2] - E[2]];
    const r = Math.hypot(...h), d = Math.hypot(...g), R = Math.hypot(...E);
    const ph = Math.acos(Math.max(-1, Math.min(1, (r * r + d * d - R * R) / (2 * r * d)))) * R2D;
    const lam = Math.atan2(g[1], g[0]) * R2D, bet = Math.asin(g[2] / d) * R2D;
    return { ...p, v: eclToEqu(lam, bet), mag: p.H + 5 * Math.log10(r * d) + p.k * ph, dist: d, phase: ph };
  });
}

// B-V 색지수 → 표면온도 (Ballesteros 2012) → RGB
export const bvToTemp = (bv) => 4600 * (1 / (0.92 * bv + 1.7) + 1 / (0.92 * bv + 0.62));
export function tempToRGB(T) {
  const t = T / 100; let r, g, b;
  if (t <= 66) { r = 255; g = 99.47 * Math.log(t) - 161.12; } else { r = 329.7 * Math.pow(t - 60, -0.1332); g = 288.12 * Math.pow(t - 60, -0.0755); }
  if (t >= 66) b = 255; else if (t <= 19) b = 0; else b = 138.52 * Math.log(t - 10) - 305.04;
  const c = (x) => Math.max(0, Math.min(255, x)) / 255;
  return [c(r), c(g), c(b)];
}
export function spectral(T) {
  if (T > 30000) return 'O'; if (T > 10000) return 'B'; if (T > 7500) return 'A';
  if (T > 6000) return 'F'; if (T > 5200) return 'G'; if (T > 3700) return 'K'; return 'M';
}
export function moonPhaseName(elong, waxing) {
  const f = (1 - Math.cos(elong * D2R)) / 2;
  if (f < 0.03) return '삭 (그믐)';
  if (f > 0.97) return '보름달';
  if (Math.abs(f - 0.5) < 0.08) return waxing ? '상현달' : '하현달';
  if (f < 0.5) return waxing ? '초승달' : '그믐달';
  return waxing ? '차오르는 달 (상현~보름)' : '기우는 달 (보름~하현)';
}
