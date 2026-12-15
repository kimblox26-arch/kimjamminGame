// 앱 전체에서 쓰는 SVG 아이콘 (이모티콘 대신 직접 그린 선 아이콘)
const F = 'fill="currentColor" stroke="none"';
const P = {
  home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  shorts: '<rect x="6" y="2.5" width="12" height="19" rx="3.5"/><path d="M10.5 9.2l4 2.8-4 2.8z" ' + F + '/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  subs: '<path d="M7 3h10M5 6h14"/><rect x="3" y="9" width="18" height="12" rx="2.5"/><path d="M10.5 12.5l4 2.5-4 2.5z" ' + F + '/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5"/>',
  settings: '<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
  help: '<circle cx="12" cy="12" r="9.5"/><path d="M9.3 9.2a2.8 2.8 0 1 1 3.9 2.6c-.8.4-1.2.9-1.2 1.7v.6"/><circle cx="12" cy="17.2" r=".6" ' + F + '/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9.5 9"/>',
  music: '<path d="M9 18V6l11-2.5v12"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="15.5" r="3"/>',
  layers: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',
  ai: '<path d="M11 3.5l1.9 5.1 5.1 1.9-5.1 1.9L11 17.5l-1.9-5.1L4 10.5l5.1-1.9z"/><path d="M18.5 15l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z"/>',
  send: '<path d="M4 12l16-8-6 16-2.6-6.4z"/><path d="M11.4 13.6L20 4"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  heart: '<path d="M12 20s-7.5-4.6-9.2-9.3A5 5 0 0 1 12 7.2a5 5 0 0 1 9.2 3.5C19.5 15.4 12 20 12 20z"/>',
  heartF: '<path d="M12 20s-7.5-4.6-9.2-9.3A5 5 0 0 1 12 7.2a5 5 0 0 1 9.2 3.5C19.5 15.4 12 20 12 20z" ' + F + '/>',
  comment: '<path d="M4 5h16v11H10l-5 4v-4H4z"/>',
  share: '<path d="M14 4l7 7-7 7v-4c-6 0-9 2-11 6 1-7 4-11 11-12z"/>',
  play: '<path d="M7 4.5l12.5 7.5L7 19.5z" ' + F + '/>',
  pause: '<rect x="6" y="4.5" width="4" height="15" rx="1" ' + F + '/><rect x="14" y="4.5" width="4" height="15" rx="1" ' + F + '/>',
  rec: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4.5" ' + F + '/>',
  download: '<path d="M12 3v12M7 10l5 5 5-5M4 20h16"/>',
  upload: '<path d="M12 20V8M7 13l5-5 5 5M4 4h16"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
  drum: '<ellipse cx="12" cy="11" rx="8" ry="3"/><path d="M4 11v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"/><path d="M3 3l7 6M21 3l-7 6"/>',
  tap: '<circle cx="12" cy="12" r="2.2" ' + F + '/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="9.5" opacity=".45"/>',
  body: '<circle cx="12" cy="4.5" r="2.5"/><path d="M12 7.5v7M6 10.5l6-2 6 2M8.5 21l3.5-6.5 3.5 6.5"/>',
  target: '<circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="2"/><path d="M12 1.5v4M12 18.5v4M1.5 12h4M18.5 12h4"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3.5 7l8.5 6 8.5-6"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  eye: '<path d="M2 12s3.8-7 10-7 10 7 10 7-3.8 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeOff: '<path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.2 0 10 7 10 7a17 17 0 0 1-3.2 4M6.6 6.6C3.7 8.4 2 12 2 12s3.8 7 10 7a9.6 9.6 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
  logout: '<path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10"/>',
  vol: '<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16.5 9a4 4 0 0 1 0 6M19 6.5a7.5 7.5 0 0 1 0 11"/>',
  mute: '<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 9.5l5 5M22 9.5l-5 5"/>',
  bell: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/>',
  film: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M7.5 4v16M16.5 4v16M3 9h4.5M3 15h4.5M16.5 9H21M16.5 15H21"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.3-4.3"/>',
  refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>',
  dots: '<circle cx="5" cy="12" r="1.6" ' + F + '/><circle cx="12" cy="12" r="1.6" ' + F + '/><circle cx="19" cy="12" r="1.6" ' + F + '/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
  move: '<path d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3"/>',
  palette: '<path d="M12 3a9 9 0 1 0 0 18c1.2 0 2-.8 2-1.8 0-1.4-1.2-1.6-1.2-2.7 0-1 .8-1.5 1.8-1.5H17a4 4 0 0 0 4-4C21 6.5 17 3 12 3z"/><circle cx="7.5" cy="11" r="1.2" ' + F + '/><circle cx="10" cy="7" r="1.2" ' + F + '/><circle cx="15" cy="7" r="1.2" ' + F + '/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  info: '<circle cx="12" cy="12" r="9.5"/><path d="M12 11v6"/><circle cx="12" cy="7.5" r=".7" ' + F + '/>',
  wave: '<path d="M2 12h2l2-5 3 10 3-14 3 16 3-11 2 4h2"/>',
  feather: '<ellipse cx="12" cy="12" rx="8" ry="6" stroke-dasharray="2.5 2.5"/><ellipse cx="12" cy="12" rx="4" ry="3"/>',
  rotate: '<path d="M4 12a8 8 0 1 0 2.3-5.7"/><path d="M4 4v5h5"/>',
  size: '<path d="M4 9V4h5M20 15v5h-5M4 4l7 7M20 20l-7-7"/>',
  guest: '<circle cx="12" cy="8" r="4" stroke-dasharray="3 2"/><path d="M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5" stroke-dasharray="3 2"/>',
  grid: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
  vibrate: '<rect x="8" y="3" width="8" height="18" rx="2"/><path d="M4 8v8M20 8v8M2 10v4M22 10v4"/>',
};

export function icon(n, s = 22, cls = '') {
  return `<svg class="ic ${cls}" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n] || ''}</svg>`;
}

// 헤드폰 낀 캐릭터 마스코트 (로딩/로그인/홈 로고)
export function mascot(cls = '') {
  return `<svg class="mascot ${cls}" viewBox="0 0 120 120" aria-hidden="true">
  <defs><linearGradient id="mgA" x1="0" y1="0" x2="1" y2="1"><stop offset="0" style="stop-color:var(--ac)"/><stop offset="1" style="stop-color:var(--ac2)"/></linearGradient></defs>
  <g class="m-waves" fill="none" stroke="url(#mgA)" stroke-width="3" stroke-linecap="round">
    <path class="w1" d="M12 54q-5 10 0 20"/><path class="w2" d="M5 48q-8 16 0 32"/>
    <path class="w1" d="M108 54q5 10 0 20"/><path class="w2" d="M115 48q8 16 0 32"/>
  </g>
  <g class="m-head">
    <path d="M30 56L24 32l15 9 2-24 13 17 7-21 7 21 13-15-1 22 15-7-5 24z" fill="#2b3138" stroke="#0e1114" stroke-width="3" stroke-linejoin="round"/>
    <ellipse cx="60" cy="64" rx="29" ry="31" fill="#f3dccb" stroke="#0e1114" stroke-width="3"/>
    <path d="M32 58l6-14 6 9 5-12 6 10 5-12 5 12 6-10 4 11 6-8 5 15c-6-10-16-15-30-15s-24 5-30 14z" fill="#2b3138" stroke="#0e1114" stroke-width="3" stroke-linejoin="round"/>
    <path d="M45 66q5-6 10 0M65 66q5-6 10 0" fill="none" stroke="#0e1114" stroke-width="3.2" stroke-linecap="round"/>
    <ellipse cx="43" cy="75" rx="5" ry="3" fill="#ff9aa8" opacity=".6"/><ellipse cx="77" cy="75" rx="5" ry="3" fill="#ff9aa8" opacity=".6"/>
    <path d="M53 79q7 7 14 0" fill="#7a2f3a" stroke="#0e1114" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M27 62a33 36 0 0 1 66 0" fill="none" stroke="#0e1114" stroke-width="10" stroke-linecap="round"/>
    <path d="M27 62a33 36 0 0 1 66 0" fill="none" stroke="url(#mgA)" stroke-width="5" stroke-linecap="round"/>
    <rect x="17" y="54" width="15" height="25" rx="7" fill="url(#mgA)" stroke="#0e1114" stroke-width="3"/>
    <rect x="88" y="54" width="15" height="25" rx="7" fill="url(#mgA)" stroke="#0e1114" stroke-width="3"/>
  </g></svg>`;
}

// 하는방법 화면용 일러스트
export const ILLUS = {
  photo: `<svg viewBox="0 0 160 110"><rect x="30" y="8" width="100" height="94" rx="10" fill="#1c2024" stroke="var(--ac)" stroke-width="3"/><circle cx="80" cy="46" r="18" fill="#f3dccb" stroke="#0e1114" stroke-width="3"/><path d="M62 44l4-14 7 7 7-11 6 11 8-6 1 13" fill="#2b3138" stroke="#0e1114" stroke-width="3" stroke-linejoin="round"/><path d="M48 102c3-20 16-30 32-30s29 10 32 30" fill="#3a4148" stroke="#0e1114" stroke-width="3"/><circle cx="124" cy="14" r="12" fill="var(--ac)"/><path d="M124 8v12M118 14h12" stroke="#10363a" stroke-width="3" stroke-linecap="round"/></svg>`,
  parts: `<svg viewBox="0 0 160 110"><rect x="18" y="62" width="44" height="40" rx="8" fill="#3a4148" stroke="var(--ac)" stroke-width="2.5" stroke-dasharray="5 4"/><circle cx="80" cy="30" r="18" fill="#f3dccb" stroke="var(--ac)" stroke-width="2.5" stroke-dasharray="5 4"/><circle cx="126" cy="78" r="14" fill="#f3dccb" stroke="var(--ac)" stroke-width="2.5" stroke-dasharray="5 4"/><path d="M62 80h10M98 40l14 26M70 52l-18 10" stroke="var(--ac2)" stroke-width="3" stroke-linecap="round"/><path d="M68 78l6 2-6 3M108 60l4 6-7 0M56 56l-4 6 7 0" fill="var(--ac2)"/></svg>`,
  song: `<svg viewBox="0 0 160 110"><path d="M10 70h12l6-22 8 40 8-54 8 64 8-48 8 30 8-12h12" fill="none" stroke="var(--ac)" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/><path d="M118 74V30l26-6v40" fill="none" stroke="#eef2f5" stroke-width="4"/><ellipse cx="112" cy="76" rx="8" ry="6" fill="#eef2f5"/><ellipse cx="138" cy="66" rx="8" ry="6" fill="#eef2f5"/><rect x="18" y="88" width="64" height="16" rx="8" fill="var(--ac2)"/><text x="50" y="100" text-anchor="middle" font-size="10" font-weight="700" fill="#fff">108 BPM</text></svg>`,
  sliders: `<svg viewBox="0 0 160 110"><g stroke-linecap="round"><path d="M20 22h120M20 48h120M20 74h120M20 100h120" stroke="#3a4047" stroke-width="6"/><path d="M20 22h50M20 48h86M20 74h34M20 100h100" stroke="var(--ac)" stroke-width="6"/></g><circle cx="70" cy="22" r="8" fill="var(--ac)" stroke="#0e1114" stroke-width="3"/><circle cx="106" cy="48" r="8" fill="var(--ac)" stroke="#0e1114" stroke-width="3"/><circle cx="54" cy="74" r="8" fill="var(--ac)" stroke="#0e1114" stroke-width="3"/><circle cx="120" cy="100" r="8" fill="var(--ac)" stroke="#0e1114" stroke-width="3"/></svg>`,
  ai: `<svg viewBox="0 0 160 110"><rect x="12" y="12" width="96" height="34" rx="14" fill="#2d3238" stroke="#4a525b" stroke-width="2"/><rect x="24" y="24" width="60" height="5" rx="2.5" fill="#97a1ab"/><rect x="24" y="33" width="38" height="5" rx="2.5" fill="#97a1ab"/><rect x="52" y="58" width="96" height="40" rx="14" fill="var(--ac)"/><rect x="64" y="70" width="70" height="5" rx="2.5" fill="#10363a"/><rect x="64" y="80" width="46" height="5" rx="2.5" fill="#10363a"/><path d="M130 18l3 8 8 3-8 3-3 8-3-8-8-3 8-3z" fill="var(--ac2)"/></svg>`,
  post: `<svg viewBox="0 0 160 110"><rect x="56" y="4" width="50" height="100" rx="10" fill="#1c2024" stroke="#eef2f5" stroke-width="3"/><circle cx="81" cy="48" r="14" fill="var(--ac)"/><path d="M77 41l10 7-10 7z" fill="#10363a"/><path d="M116 30c10 0 18 8 18 18M116 20c16 0 28 12 28 28" fill="none" stroke="var(--ac2)" stroke-width="3" stroke-linecap="round"/><path d="M20 70l12-12 12 12M32 58v30" fill="none" stroke="var(--ac)" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
};
