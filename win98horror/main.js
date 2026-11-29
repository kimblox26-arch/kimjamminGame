// Windows 98 공포게임 - 데스크톱 앱 (Electron)
const { app, BrowserWindow, ipcMain, shell } = require('electron');
const path = require('path');
const fs = require('fs');

const OPEN_CAPTURE_AFTER_EXIT = true; // 앱이 꺼진 뒤 캡쳐 사진을 자동으로 띄울지
let win, lastShot = null;

function createWindow() {
  win = new BrowserWindow({
    fullscreen: true,
    backgroundColor: '#000000',
    title: 'Windows 98',
    icon: path.join(__dirname, 'build', 'icon.png'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      autoplayPolicy: 'no-user-gesture-required',
      webviewTag: true,   // 게임 속 인터넷 익스플로러에서 실제 사이트 보기
    },
  });
  win.setMenu(null);
  win.loadFile('index.html');
}

// 캡쳐 저장 위치: 바탕화면 → 사진 → 홈 폴더 순서로 시도
function saveDir() {
  for (const k of ['desktop', 'pictures', 'home']) {
    try { const d = app.getPath(k); if (fs.existsSync(d)) return d; } catch (e) {}
  }
  return app.getPath('temp');
}

// 지금 화면(점프스케어 장면)을 그대로 캡쳐해서 PNG 로 저장
ipcMain.handle('capture', async (_e, name) => {
  const img = await win.webContents.capturePage();
  const file = path.join(saveDir(), String(name).replace(/[\\/:*?"<>|]/g, '_'));
  fs.writeFileSync(file, img.toPNG());
  lastShot = file;
  return file;
});

// 점프스케어가 끝나면 앱을 진짜로 종료
ipcMain.on('quit', async () => {
  if (win && !win.isDestroyed()) win.destroy();
  if (OPEN_CAPTURE_AFTER_EXIT && lastShot) { try { await shell.openPath(lastShot); } catch (e) {} }
  app.exit(0);
});

app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
