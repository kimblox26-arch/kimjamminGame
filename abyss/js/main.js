// 진입점: 초기화와 메인 루프
import { G, update } from './game.js';
import { initRender, render, drawMini } from './render.js';
import { initInput, endFrame, pressed, initAudio, audio } from './core.js';
import * as UI from './ui.js';
import { loadMeta, meta } from './save.js';

loadMeta();
audio.on = meta.settings.sound !== false;
audio.music = meta.settings.music !== false;

const canvas = document.getElementById('game');
initInput(canvas);
initRender(canvas);
addEventListener('pointerdown', initAudio);
addEventListener('keydown', initAudio);
document.getElementById('tInv').addEventListener('click', () => { if (G.state === 'play') UI.openInventory(); });
document.getElementById('tPause').addEventListener('click', () => { if (G.state === 'play') UI.showPause(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && G.state === 'play') UI.showPause(); });
UI.showTitle();

function handleKeys() {
  if (pressed('Escape')) {
    if (UI.isOpen() && ['inv', 'shop', 'lore', 'pause'].includes(G.state)) { UI.close(); if (['inv', 'shop', 'lore', 'pause'].includes(G.state)) G.state = 'play'; }
    else if (G.state === 'play') UI.showPause();
  }
  if (pressed('Tab') || pressed('i')) {
    if (G.state === 'play') UI.openInventory();
    else if (G.state === 'inv') UI.close();
  }
  if (pressed('m') && G.state === 'play') G.bigMap = !G.bigMap;
  if (G.state === 'levelup') for (let k = 1; k <= 3; k++) if (pressed(String(k))) UI.pickPerkKey(k - 1);
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  handleKeys();
  if (G.state === 'play') update(dt);
  if (G.L && G.p) {
    render();
    drawMini(dt);
    UI.updateHUD();
  }
  endFrame();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
