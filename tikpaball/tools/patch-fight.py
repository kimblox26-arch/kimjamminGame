# 볼파이트 원본(ball_fight_tiktok 의 index.html)을 틱파볼용 fight/index.html 로 바꿔요.
# 실행: python3 tools/patch-fight.py <원본 index.html> fight/index.html
#  - 이름: 볼파이트틱톡 → 볼파틱 2
#  - 카카오톡 오픈채팅 링크·버튼·안내 문구 없애기
#  - 회원가입 없애기 (회원가입은 틱파볼 첫 화면에서만): 가입 버튼·가입 안내 창·빨간 점
#  - 경기가 끝나면 틱파볼(바깥 화면)에 알리기
import os
import re
import sys

src, dst = sys.argv[1], sys.argv[2]
s = open(src, encoding='utf-8').read()


def rep(old, new, count=1):
    global s
    n = s.count(old)
    assert n == count, (old[:80], n)
    s = s.replace(old, new)


def rex(pat, new, count=1):
    global s
    s, n = re.subn(pat, new, s)
    assert n == count, (pat, n)


# 1) 이름
rep('<title>볼 파이트 틱톡</title>', '<title>볼파틱 2</title>')
s = s.replace('볼파이트틱톡', '볼파틱 2').replace('볼파이트 중독', '볼파틱 중독').replace('볼파이트 박사', '볼파틱 박사')

# 2) 카카오톡 오픈채팅
rep('<a class="netkk" href="https://open.kakao.com/o/gi4UJORi" target="_blank" rel="noopener" hidden>오픈채팅</a>', '<a class="netkk" hidden></a>')
rex(r'<div class="kkpop" id="kkpop" hidden>.*?</div></div>(?=<button class="pnbtn")', '<div class="kkpop" id="kkpop" hidden></div>')
rex(r"\+'<div class=\"gkk\">[^']*</a></div>'", '')
rep('<a class="pnkk" href="https://open.kakao.com/o/gi4UJORi" target="_blank" rel="noopener">업데이트 소식·같이 할 사람은 오픈채팅에서 →</a>', '')
rex(r'<div class="kkad" hidden>[^\']*?</a></div>', '<div class="kkad" hidden></div>')
rex(r"\+'<div class=\"prsm achelp\">비밀번호를 까먹었으면 <a [^>]*>운영자 오픈채팅</a>에서 도움을 요청하세요</div>'", '', count=4)
rex(r"<li>비밀번호가 기억 안 나면 <a [^>]*>운영자 오픈채팅</a>에 물어보세요</li>", '')
assert 'open.kakao.com' not in s, '남은 오픈채팅 링크'

# 3) 회원가입 (틱파볼 첫 화면에서만)
rex(r"'<div class=\"prsm\">회원가입하면[^']*'", "''")
rep("(ACX[PID]?'':'<button type=\"button\" class=\"frsm ok\" data-p=\"acv\" data-v=\"make\">회원가입</button>')", "''")
rep('function lgnShow(){\n', 'function lgnShow(){return;\n')
rep("(ACX[PID]?'로그인':'회원가입')", "'로그인'", count=3)
rep("if(pb)pb.classList.toggle('noacc',on);", "if(pb)pb.classList.toggle('noacc',on&&!!ACX[PID]);")

# 4) 남은 버튼·칸은 화면에서 숨겨요 (코드가 찾는 요소라 지우지 않음)
css = '.netkk,.kkbtn,#kkbtn,.kkpop,.kkad,.gkk,.pnkk,.achelp{display:none!important}'
i = s.index('</style>')
s = s[:i] + css + s[i:]

# 5) 경기가 끝나면 틱파볼에 알림
old = "function gameOver(){                 // 한 명이 죽으면 게임 종료\n  if(over)return;\n  over=true;"
rep(old, old + "try{if(window.parent!==window)window.parent.postMessage({tpb:'over',mode:MODE},'*')}catch(_){}")

# 5-1) 만든 사람 표시 (원작자 본인의 새 계정)
rep('<div class="credit">created by ball_fight_tiktok</div>', '<div class="credit">created by @ball_fight_ball_2</div>')
# 5-1b) 개발자(제작자) 표시: 인증 마크 + '개발자'
rep("const rtag=r=>r===true||r==='d'?'<span class=\"devtxt\">제작자</span>'",
    "const rtag=r=>r===true||r==='d'?'<svg class=\"tpbvf\" viewBox=\"0 0 24 24\" aria-label=\"인증\"><circle cx=\"12\" cy=\"12\" r=\"10\" fill=\"#20d5ec\"/><path d=\"M7 12.5l3.2 3.2L17 9\" fill=\"none\" stroke=\"#fff\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/></svg><span class=\"devtxt\">개발자</span>'")

# 5-2) 틱파볼 연결: 프로필 사진·배경, 자동 이름·계정(채팅), 접속 인원·랭킹 보내기 (tools/fight-bridge.js)
bridge = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fight-bridge.js'), encoding='utf-8').read()
m0 = max(re.finditer(r'<script>([\s\S]*?)</script>', s), key=lambda x: len(x.group(1)))
s = s[:m0.end(1)] + '\n' + bridge + s[m0.end(1):]
css2 = ('.tpbhd{position:relative;flex:none;margin:8px 0 2px}'
        '.tpbbn{height:84px;border:3px solid var(--ink);background:#fff;overflow:hidden}'
        '.tpbbn img,.tpbbn video{width:100%;height:100%;object-fit:cover;display:block}'
        '.tpbav{position:relative;width:78px;height:78px;margin:-42px auto 0;border-radius:50%;border:3px solid var(--ink);background:#fff;overflow:hidden}'
        '.tpbav img{width:100%;height:100%;object-fit:cover;display:block}'
        '.tpbid{text-align:center;font:700 13px/1 "Noto Sans KR",sans-serif;color:#555;margin-top:6px}'
        '.upbox .tpbhd{margin-top:12px}'
        # 아래쪽 도움말(캐릭터·상태효과 설명)은 틱파볼의 볼 목록·상태효과 목록으로 옮겨서 숨겨요 · 채팅 버튼은 틱파볼 위쪽 줄로
        '.guide,#guide,.more{display:none!important}.wcbtn{display:none!important}'
        '.tpbvf{width:15px;height:15px;vertical-align:-2px;margin:0 2px 0 3px;flex:none}'
        '.tpblk{color:#1d5cff;text-decoration:underline;word-break:break-all}.ann .tpblk{color:#7fd1ff}'
        # 볼파틱 2 안: 맨 위 아이콘 줄 숨기고 게임 화면을 위로 (메뉴는 볼파틱 위쪽 줄의 버튼으로)
        'html.tpb-in #prbtn,html.tpb-in #acbtn,html.tpb-in #mlbtn,html.tpb-in #cabtn,html.tpb-in #tvbtn,html.tpb-in #blpill,html.tpb-in #shbtn,html.tpb-in #pnbtn,html.tpb-in .frbtn{display:none!important}'
        'html.tpb-in .stage{align-items:flex-start!important}'
        'html.tpb-in .wrap{padding-top:calc(16px + env(safe-area-inset-top,0px))!important;transform:none!important}')
i = s.index('</style>')
s = s[:i] + css2 + s[i:]

# 5-3) 원래 게임의 '옛 버전 자동 새로 고침' 끄기: 볼파틱 2는 앱이 업데이트를 해요.
#      (게임 코드를 game.js 로 옮기면 이 검사가 버전을 잘못 읽어서 볼파이트가 한 번 더 새로 고쳐짐 → 버벅임 · 보낸 메시지가 사라짐)
rep("if(location.protocol==='file:')return;", "return;   // 볼파틱 2: 업데이트는 앱이 함")

# 5-4) 새 관리자 도장(확인용 열쇠) 추가: tools/extra-seals.json 의 열쇠를 원래 열쇠 뒤에 붙여요 (예전 도장도 계속 통해요)
import json
_extra = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'extra-seals.json'), encoding='utf-8'))
if _extra:
    for k in _extra:
        assert re.fullmatch(r'[0-9a-f]{64}', k['x']) and re.fullmatch(r'[0-9a-f]{64}', k['y']), k
    add = ''.join(",['%s','%s']" % (k['x'], k['y']) for k in _extra)
    rex(r"(const PUB=\[\['[0-9a-f]{64}','[0-9a-f]{64}'\](?:,\['[0-9a-f]{64}','[0-9a-f]{64}'\])*)\];", lambda m: m.group(1) + add + '];')

# 5-5) 어드민 패널은 볼파틱 2 개발자 우편함의 버튼으로만 (글자 두 번 누르기 · 도장 있는 폰에서 저절로 뜨기 끄기)
rep("document.addEventListener('pointerdown',e=>{const ic=e.target.closest('.credit');if(!ic)return;",
    "document.addEventListener('pointerdown',e=>{if(document.documentElement.classList.contains('tpb-in'))return;const ic=e.target.closest('.credit');if(!ic)return;")
rep("setTimeout(()=>{try{if(!sgHave()||document.querySelector('.adm'))return;",
    "setTimeout(()=>{try{if(!sgHave()||document.querySelector('.adm')||document.documentElement.classList.contains('tpb-in'))return;")

# 6) 버벅임 줄이기 ①: 아래쪽 줄 맞춤(footLay)을 0.5초 → 2초마다 (크기·버튼 바뀔 때는 바로 맞춰요)
rep('setInterval(lay,500)', 'setInterval(lay,2000)')

# 7) 버벅임 줄이기 ②: 효과음 미리 만들기를 화면 뒤(일꾼, Web Worker)에서 해요. 일꾼을 못 쓰면 원래대로
a = s.index("const SFXE=(()=>{")
b = s.index("/* ---------- 효과음 재생")
sfxe_src = s[a:b]
rep("setTimeout(sfxWarm,0);", """function sfxWarmW(){                  // 틱파볼: 효과음을 일꾼(sfx-worker.js)이 뒤에서 만들어 보내 줌 → 화면이 안 멈춤
  try{const w=new Worker('sfx-worker.js'),L=[];
    for(const k in SFXE.D){const d=SFXE.D[k];for(let v=0;v<d.v;v++){const key=k+'#'+v;if(!SFXR[key]&&!SFXB[key])L.push([k,v])}}
    let ok=false;w.onmessage=e=>{const m=e.data;ok=true;if(m.done){w.terminate();return}if(m.x&&!SFXR[m.key]&&!SFXB[m.key])SFXR[m.key]=m.x};
    w.onerror=()=>{try{w.terminate()}catch(_){}if(!ok)sfxWarm()};w.postMessage(L);
  }catch(_){sfxWarm()}}
setTimeout(sfxWarmW,0);""")

# 8) 버벅임 줄이기 ③: 8MB 한 파일을 나눠요
#  - 큰 게임 코드(<script>)는 game.js 로: 브라우저가 화면을 멈추지 않고 뒤에서 읽고, 다음부터는 저장해 둔 걸 써요
#  - CSS 안에 들어 있던 그림은 img/ 폴더의 파일로: 필요할 때만 불러와요
import base64
import hashlib
import os
out_dir = os.path.dirname(os.path.abspath(dst))
img_dir = os.path.join(out_dir, 'img')
os.makedirs(img_dir, exist_ok=True)
for f in os.listdir(img_dir):
    os.remove(os.path.join(img_dir, f))
EXT = {'jpeg': 'jpg', 'png': 'png', 'webp': 'webp', 'gif': 'gif', 'svg+xml': 'svg'}


def css_img(m):
    kind, data = m.group(1), m.group(2)
    if len(data) < 2000:
        return m.group(0)
    raw = base64.b64decode(data)
    name = hashlib.sha1(raw).hexdigest()[:12] + '.' + EXT.get(kind, 'bin')
    open(os.path.join(img_dir, name), 'wb').write(raw)
    return 'url(img/' + name + ')'


def style_block(m):
    return re.sub(r'url\(\s*["\']?data:image/([a-z+]+);base64,([A-Za-z0-9+/=]+)["\']?\s*\)', css_img, m.group(0))


s = re.sub(r'<style[^>]*>[\s\S]*?</style>', style_block, s)
m = max(re.finditer(r'<script>([\s\S]*?)</script>', s), key=lambda x: len(x.group(1)))
js = m.group(1)
assert len(js) > 1000000 and '</script' not in js
ver = hashlib.sha1(js.encode('utf-8')).hexdigest()[:10]
open(os.path.join(out_dir, 'game.js'), 'w', encoding='utf-8').write(js)
s = s[:m.start()] + '<script src="game.js?v=' + ver + '"></script>' + s[m.end():]

open(os.path.join(out_dir, 'sfx-worker.js'), 'w', encoding='utf-8').write(
    '// 틱파볼: 볼파이트 효과음을 화면 뒤에서 미리 만들어 주는 일꾼 (tools/patch-fight.py 가 game.js 에서 뽑아 만듦)\n' + sfxe_src +
    "onmessage=e=>{for(const [k,v] of e.data){let x=null;try{x=SFXE.render(k,v)}catch(_){}"
    "if(x)postMessage({key:k+'#'+v,x},[x.buffer])}postMessage({done:1})};\n")
open(dst, 'w', encoding='utf-8').write(s)
print('ok', len(s), 'game.js', len(js), 'img', len(os.listdir(img_dir)))
