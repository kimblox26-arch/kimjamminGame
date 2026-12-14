// 시작점: 입력 → 갱신 → 렌더 루프
import { G } from './state.js';
import * as IN from './input.js';
import * as UI from './ui.js';
import { render } from './render.js';
import * as GM from './game.js';
import { update, newGame, loadGame, loadInfo, save, need, useItem } from './game.js';
import { initChat, isTyping, openChat, chatTick } from './chat.js';
import { unlock, music, toggleSound } from './audio.js';

IN.initInput(isTyping);
const wake = () => { unlock(); music(G.map?.bgm || 'title'); };
addEventListener('pointerdown', wake);
addEventListener('keydown', wake);

const api = { need, useItem, save };
const info = loadInfo();
UI.title({
  hasSave: !!info, saveInfo: info,
  onNew: (name, look) => { wake(); newGame(name, look); initChat(); },
  onCont: () => { wake(); loadGame(); initChat(); },
});

function input() {
  const m = G.mode;
  if (m === 'dialog') {
    if (IN.hit('atk') || IN.hit('talk') || IN.hit('enter')) UI.advance();
    if (IN.hit('up')) UI.choiceMove(-1);
    if (IN.hit('down')) UI.choiceMove(1);
  } else if (m === 'play') {
    if (IN.hit('menu') || IN.hit('esc')) UI.openMenu(api);
    else if (IN.hit('quest')) UI.openMenu(api, 'quest');
    if (IN.hit('enter') || IN.hit('chat')) openChat();
    if (IN.hit('mute')) UI.toast(toggleSound() ? '🔊 소리 켬' : '🔇 소리 끔');
  } else if (m === 'menu') {
    if (IN.hit('menu') || IN.hit('esc')) UI.closeMenu();
    if (IN.hit('left')) UI.menuTab(-1);
    if (IN.hit('right')) UI.menuTab(1);
  } else if (m === 'shop') {
    if (IN.hit('esc') || IN.hit('menu')) UI.closeShop();
  }
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000);
  last = now;
  input();
  update(dt);
  chatTick(dt);
  render(dt);
  UI.hud(need);
  IN.endFrame();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
addEventListener('beforeunload', () => { if (G.p && G.mode !== 'title') save(); });
window.G = G; window.GM = GM; // 디버그용 (콘솔에서 확인)
