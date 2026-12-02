// 실제 물리 단위와 충돌 법칙
// 게임 단위: 길이 1 = 637.1 km (지구 반지름 = 10), 질량 1 = 1.991e21 kg (지구 = 3000), 시간 1 = 1395 s, G = 1
// → 이 단위에서 만유인력 상수 G가 정확히 1이 되도록 시간 단위를 정했다 (지구 탈출속도 11.2 km/s 그대로).
export const U = { km: 637.1, kg: 1.991e21, s: 1395.2 };
U.kms = U.km / U.s;                 // 속도 1 = 0.4566 km/s
U.acc = U.km * 1000 / U.s ** 2;     // 가속도 1 = 0.327 m/s²
export const C_LIGHT = 299792.458 / U.kms; // 빛의 속도 (게임 단위)

export const RHO = (gcc) => 0.13 * gcc;                  // g/cm³ → 게임 밀도 (지구 5.51 → 0.716)
export const massOf = (R, gcc) => RHO(gcc) * 4.18879 * R ** 3;
export const gccOf = (b) => b.mass / (4.18879 * b.radius ** 3) / 0.13;
export const MELT_Q = 4.8;          // 암석을 녹이는 비에너지 ≈ 1 MJ/kg (게임 단위)

// 충돌 결과 분류 — Leinhardt & Stewart (2012) 스케일링 법칙을 단순화
//  merge  : 상호 탈출속도보다 느림 → 완전 합체
//  graze  : 비스듬히 빠르게 → 스치고 지나감 (hit-and-run)
//  accrete: 표적이 질량을 얻지만 일부가 튀어나감 (크레이터)
//  disrupt: 표적이 크게 깎이거나 부서짐
//  shatter: 완전 분쇄 (가장 큰 덩어리 < 전체의 10%)
export function classify(T, P, v, sinB, G) {
  const M = T.mass + P.mass, mu = T.mass * P.mass / M, g = Math.max(P.mass / T.mass, 1e-6);
  const vesc = Math.sqrt(2 * G * M / (T.radius + P.radius));
  const QR = .5 * mu * v * v / M;
  const Rc1 = Math.cbrt(M / (4.18879 * .13));             // 밀도 1 g/cm³일 때의 합친 반지름
  let Qs = 1.9 * .8 * Math.PI * .13 * G * Rc1 * Rc1;        // 중력 지배 영역 파괴 문턱 Q*RD (c* = 1.9)
  Qs *= Math.pow((1 + g) ** 2 / (4 * g), .852);             // 질량비 보정 (작은 충돌체일수록 문턱↑)
  let Mlr = QR < 1.8 * Qs ? M * (1 - QR / (2 * Qs)) : M * .1 * Math.pow(QR / (1.8 * Qs), -1.5);
  Mlr = Math.max(0, Math.min(M, Mlr));
  const bcrit = T.radius / (T.radius + P.radius);
  let type;
  if (v <= vesc) type = 'merge';
  else if (sinB > bcrit && Mlr >= T.mass) type = 'graze';
  else if (Mlr >= T.mass) type = 'accrete';
  else if (Mlr > .1 * M) type = 'disrupt';
  else type = 'shatter';
  return { M, mu, vesc, QR, Qs, Mlr, type, v };
}

// 최종 크레이터 반지름(라디안) — Collins, Melosh & Marcus (2005) π-스케일링
export function craterAngle(T, P, v, sinTheta, G) {
  const L = 2 * P.radius * U.km * 1000;                       // 충돌체 지름 (m)
  const vi = Math.max(v, 1e-3) * U.kms * 1000;                // 충돌 속도 (m/s)
  const g = Math.max(G * T.mass / T.radius ** 2 * U.acc, 1e-4); // 표면 중력 (m/s²)
  const rp = gccOf(P), rt = gccOf(T);
  const Dtc = 1.161 * Math.cbrt(rp / rt) * L ** .78 * vi ** .44 * g ** -.22 * Math.cbrt(Math.max(.15, sinTheta));
  const Dc = 3200 * 9.81 / g;                                 // 단순/복합 크레이터 경계
  const D = 1.25 * Dtc < Dc ? 1.25 * Dtc : 1.17 * Dtc ** 1.13 / Dc ** .13;
  return Math.min(D / 2 / (T.radius * U.km * 1000), 1.3);
}

// 로슈 한계 (유체/잔해더미 2.44, 단단한 천체 1.26)
export const rocheLimit = (B, P, fluid) => (fluid ? 2.44 : 1.26) * P.radius * Math.cbrt(B.mass / P.mass);

// ── 표시용 ──
const SUP = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
export function sci(x, d = 1) {
  if (!isFinite(x) || x <= 0) return '0';
  const e = Math.floor(Math.log10(x)), m = x / 10 ** e;
  return `${m.toFixed(d)}×10${String(e).split('').map(c => SUP[c]).join('')}`;
}
export const fmtMass = (m) => sci(m * U.kg) + ' kg';
export const fmtKm = (r) => Math.round(r * U.km).toLocaleString() + ' km';
export const fmtSpeed = (v) => (v * U.kms).toFixed(v * U.kms < 10 ? 2 : 1) + ' km/s';
export function fmtDuration(sec) {
  if (sec < 90) return Math.round(sec) + '초';
  if (sec < 5400) return Math.round(sec / 60) + '분';
  if (sec < 172800) return (sec / 3600).toFixed(sec < 36000 ? 1 : 0) + '시간';
  return (sec / 86400).toFixed(1) + '일';
}
