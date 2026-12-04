// 장면 굽기: node tools/bake.js [rows] [ss]  →  js/bake.js
// 무거운 3D 광선 추적을 여기서 한 번만 하고, 결과 그림을 게임에 넣어 폰에서는 바로 뜨게 한다.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..'), TMP = path.join(require('os').tmpdir(), 'fishing-bake');
const rows = +(process.argv[2] || 1080), ss = +(process.argv[3] || 2), aspect = 2.4;
(async () => {
  fs.mkdirSync(TMP, { recursive: true });
  const b = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
  const pg = await b.newPage();
  pg.on('console', m => console.log('[page]', m.text().slice(0, 300)));
  pg.on('pageerror', e => console.log('[err]', e.message));
  await pg.goto('file://' + path.join(__dirname, 'bake.html'));
  const cam = { X: 1.1, Y: 1.2, Z: 0.55, pitch: 38 * Math.PI / 180, fov: 50 * Math.PI / 180 };
  const r = await pg.evaluate(o => window.bake(o), { aspect, rows, ss, cam });
  await b.close();
  console.log('times(ms)', r.t);
  for (const k of ['sun', 'scene', 'refl', 'z']) fs.writeFileSync(path.join(TMP, k + '.raw'), Buffer.from(r[k], 'base64'));
  fs.writeFileSync(path.join(TMP, 'meta.json'), JSON.stringify({ w: r.w, h: r.h, rw: r.rw, rh: r.rh, sw: r.sw, sh: r.sh, aspect, fn: r.fn, cam }));
  execFileSync('python3', [path.join(__dirname, 'encode.py'), TMP, path.join(ROOT, 'js', 'bake.js')], { stdio: 'inherit' });
})();
