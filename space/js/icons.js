// 선으로 그린 SVG 아이콘 (이모지 대신)
const S = (d, w = 1.8) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const ICONS = {
  menu: S('<path d="M4 7h16M4 12h16M4 17h16"/>'),
  reset: S('<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3"/><path d="M4.5 4.5v4.2h4.2"/>'),
  gear: S('<circle cx="12" cy="12" r="3.2"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>'),
  pause: S('<path d="M8.5 5v14M15.5 5v14"/>', 2.8),
  play: S('<path d="M7.5 5.5l11 6.5-11 6.5z" fill="currentColor"/>'),
  ff: S('<path d="M4.5 6.5l6.5 5.5-6.5 5.5M12 6.5l6.5 5.5-6.5 5.5"/>', 2.2),
  broom: S('<path d="M19.5 3.5 12 11"/><path d="M12.6 9.8c1.6 1.6 1.8 3.6.6 4.8l-4.6 4.6c-1.6 1.6-4.6.4-5.6-.6s-2.2-4-.6-5.6l4.6-4.6c1.2-1.2 3.2-1 4.8.6z"/><path d="M5 14.5l4.5 4.5M3.6 17.4l3 3"/>'),
  place: S('<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>'),
  launch: S('<circle cx="16.5" cy="7.5" r="3.3"/><path d="M14 10 4 20M10.2 8.4 5.5 13.1M15.6 13.8l-4.7 4.7"/>'),
  orbit: S('<ellipse cx="12" cy="12" rx="9.5" ry="4.3" transform="rotate(-24 12 12)"/><circle cx="12" cy="12" r="2.6"/><circle cx="19.6" cy="8.2" r="1.5" fill="currentColor"/>'),
  eye: S('<path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
  left: S('<path d="M15 4.5 7.5 12l7.5 7.5"/>', 2.4),
  right: S('<path d="M9 4.5l7.5 7.5L9 19.5"/>', 2.4),
  grid: S('<path d="M3 8.5c6-2.2 12-2.2 18 0M3 15.5c6 2.2 12 2.2 18 0M8.5 3c-2.2 6-2.2 12 0 18M15.5 3c2.2 6 2.2 12 0 18"/>'),
  trail: S('<path d="M3 19c5-1 9-5.5 11.5-10.5"/><circle cx="17" cy="6.5" r="2.8"/>'),
  slow: S('<circle cx="12" cy="13.5" r="7.5"/><path d="M12 9.5v4l2.6 2.4M9.5 2.5h5"/>'),
  sound: S('<path d="M4 9.5v5h3.8L13 18.5v-13L7.8 9.5z"/><path d="M16.5 9a4.2 4.2 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11"/>'),
  quality: S('<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M7.5 9v6M10.5 9v6M7.5 12h3M14 9v6h1.6a3 3 0 0 0 0-6z"/>'),
  help: S('<circle cx="12" cy="12" r="9"/><path d="M9.6 9.4a2.5 2.5 0 1 1 3.6 2.3c-.8.4-1.2 1-1.2 1.8M12 16.8v.1"/>'),
  planet: S('<circle cx="12" cy="12" r="5.5"/><path d="M3.2 16.2c-1.2 2.3 5.3.9 10.3-2.3s8.5-7 7.3-9.2c-.6-1-2.6-.9-5 0"/>'),
  rocks: S('<path d="M3.5 16.5 6.5 11l4 .8 2 4-2.8 3.7H6z"/><path d="M14 9.5l2.8-3.3 3.2 1.8-.6 4-3.2 1.2z"/>'),
  impact: S('<path d="M12 2.5l1.7 5 5-1.8-2.9 4.5 4.7 2.2-5.2 1 1.4 5.1-4.4-3-3.7 3.9-.4-5.3-5.2-.7 4.4-2.7L5.3 6.7l5 1.5z"/>'),
  broken: S('<path d="M11 3.1a9 9 0 0 0 0 17.8"/><path d="M11 3.1 9.6 8l2.6 3-2.2 3.6 2 3.4-1 2.9"/><path d="M14.3 3.6a9 9 0 0 1 0 16.8"/>'),
  info: S('<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.6v.1"/>'),
};
export function iconize(root = document) {
  root.querySelectorAll('[data-icon]').forEach(el => { if (!el.querySelector('svg')) el.insertAdjacentHTML('afterbegin', ICONS[el.dataset.icon] || ''); });
}
