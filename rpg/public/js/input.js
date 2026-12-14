// 키보드 + 터치 입력 → 행동 이름으로 변환
const BIND = {
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  Space: 'atk', KeyZ: 'atk', KeyJ: 'atk', KeyE: 'talk', KeyX: 'talk', KeyF: 'talk', ShiftLeft: 'dash', ShiftRight: 'dash', KeyK: 'dash',
  Digit1: 's1', Digit2: 's2', Digit3: 's3', Digit4: 's4', Digit5: 's5', Digit6: 's6',
  Numpad1: 's1', Numpad2: 's2', Numpad3: 's3', Numpad4: 's4', Numpad5: 's5', Numpad6: 's6',
  KeyI: 'menu', Escape: 'esc', Enter: 'enter', NumpadEnter: 'enter', KeyT: 'chat', KeyM: 'mute', KeyQ: 'quest',
};
const held = new Set(), pressed = new Set();
export const stick = { x: 0, y: 0 };
let typing = () => false;

export function initInput(isTyping) {
  typing = isTyping;
  addEventListener('keydown', e => {
    if (typing(e)) return;
    const a = BIND[e.code];
    if (!a) return;
    if (!held.has(a)) pressed.add(a);
    held.add(a);
    if (a !== 'esc' || true) e.preventDefault();
  });
  addEventListener('keyup', e => { const a = BIND[e.code]; if (a) held.delete(a); });
  addEventListener('blur', () => held.clear());
  if (matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window) initTouch();
}
export const down = a => held.has(a);
export const hit = a => pressed.has(a);
export const press = a => { pressed.add(a); };
export function endFrame() { pressed.clear(); }
export function axis() {
  let x = (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0), y = (held.has('down') ? 1 : 0) - (held.has('up') ? 1 : 0);
  if (stick.x || stick.y) { x = stick.x; y = stick.y; }
  const l = Math.hypot(x, y);
  return l > 1 ? { x: x / l, y: y / l } : { x, y };
}

function initTouch() {
  const root = document.getElementById('touch');
  root.hidden = false;
  const pad = root.querySelector('.pad'), knob = root.querySelector('.knob');
  let id = null, ox = 0, oy = 0;
  pad.addEventListener('pointerdown', e => { id = e.pointerId; const r = pad.getBoundingClientRect(); ox = r.left + r.width / 2; oy = r.top + r.height / 2; pad.setPointerCapture(id); move(e); });
  const move = e => {
    if (e.pointerId !== id) return;
    let dx = e.clientX - ox, dy = e.clientY - oy;
    const l = Math.hypot(dx, dy), max = 44;
    if (l > max) { dx = dx / l * max; dy = dy / l * max; }
    stick.x = Math.abs(dx) > 8 ? dx / max : 0; stick.y = Math.abs(dy) > 8 ? dy / max : 0;
    knob.style.transform = `translate(${dx}px,${dy}px)`;
    // 대화창 선택지용 방향 입력
    if (dy < -30 && !held.has('up')) { pressed.add('up'); held.add('up'); } else if (dy > -30) held.delete('up');
    if (dy > 30 && !held.has('down')) { pressed.add('down'); held.add('down'); } else if (dy < 30) held.delete('down');
  };
  pad.addEventListener('pointermove', move);
  const end = e => { if (e.pointerId !== id) return; id = null; stick.x = stick.y = 0; held.delete('up'); held.delete('down'); knob.style.transform = ''; };
  pad.addEventListener('pointerup', end); pad.addEventListener('pointercancel', end);
  for (const b of root.querySelectorAll('[data-a]')) {
    const a = b.dataset.a;
    b.addEventListener('pointerdown', e => { e.preventDefault(); pressed.add(a); held.add(a); b.classList.add('on'); });
    const up = () => { held.delete(a); b.classList.remove('on'); };
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('pointerleave', up);
  }
}
