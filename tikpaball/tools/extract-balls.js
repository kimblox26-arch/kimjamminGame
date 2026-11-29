// 볼파이트(fight/index.html)에서 볼 목록(이름·설명·스킬)과 볼 그림을 뽑아 틱파볼 메인 화면용으로 저장해요.
// 실행: node tools/extract-balls.js   (tikpaball 폴더에서, playwright 필요)
// 결과: js/balls.js, assets/balls/<이름>.<확장자>
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  await p.goto('file://' + path.join(ROOT, 'fight/index.html')); await p.waitForTimeout(2500);
  const list = await p.evaluate(() => INFO.map(c => {
    const el = document.createElement('div'); el.className = 'ball ' + c.cls; document.body.appendChild(el);
    const bg = getComputedStyle(el).backgroundImage; el.remove();
    const m = /url\("?([^")]+)"?\)/.exec(bg);
    const sk = s => ({ n: s.n, p: s.p || '', d: s.d || '', subs: (s.subs || []).map(x => ({ c: x.c || '', n: x.n, p: x.p || '', d: x.d || '' })) });
    const st = (typeof STATS !== 'undefined' && STATS[c.kind]) || {};
    return { kind: c.kind, cls: c.cls, name: c.name, color: c.color, tag: c.tag || '', chips: c.chips || [], hp: st.max || 0, speed: st.speed || 0, cd: st.cooldown || 0, skills: (c.skills || []).map(sk), img: m ? m[1] : '' };
  }));
  await b.close();
  const dir = path.join(ROOT, 'assets/balls'); fs.mkdirSync(dir, { recursive: true });
  const out = list.map(c => {
    let img = '';
    const m = /^data:image\/([a-z+]+);base64,(.+)$/.exec(c.img);
    if (m) { const ext = m[1] === 'jpeg' ? 'jpg' : m[1] === 'svg+xml' ? 'svg' : m[1]; img = `assets/balls/${c.cls}.${ext}`; fs.writeFileSync(path.join(ROOT, img), Buffer.from(m[2], 'base64')); }
    else if (c.img.startsWith('file://')) { const f = decodeURIComponent(new URL(c.img).pathname); img = `assets/balls/${c.cls}${path.extname(f)}`; fs.copyFileSync(f, path.join(ROOT, img)); }  // 그림이 fight/img/ 파일로 빠진 뒤
    return { ...c, img };
  });
  fs.writeFileSync(path.join(ROOT, 'js/balls.js'), "'use strict';\n// 볼파이트 볼 목록 (tools/extract-balls.js 로 fight/index.html 에서 뽑아 만든 파일이에요. 직접 고치지 마세요)\nconst BALLS = " + JSON.stringify(out, null, 1) + ';\n');
  console.log(out.map(c => `${c.name} ${c.img || '(그림 없음)'} 스킬 ${c.skills.length}`).join('\n'));
})();
