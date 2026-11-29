# 볼파이트 원본(ball_fight_tiktok 의 index.html)을 틱파볼용 fight/index.html 로 바꿔요.
# 실행: python3 tools/patch-fight.py <원본 index.html> fight/index.html
#  - 이름: 볼파이트틱톡 → 틱파볼
#  - 카카오톡 오픈채팅 링크·버튼·안내 문구 없애기
#  - 회원가입 없애기 (회원가입은 틱파볼 첫 화면에서만): 가입 버튼·가입 안내 창·빨간 점
#  - 경기가 끝나면 틱파볼(바깥 화면)에 알리기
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
rep('<title>볼 파이트 틱톡</title>', '<title>틱파볼</title>')
s = s.replace('볼파이트틱톡', '틱파볼').replace('볼파이트 중독', '틱파볼 중독').replace('볼파이트 박사', '틱파볼 박사')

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

open(dst, 'w', encoding='utf-8').write(s)
print('ok', len(s))
