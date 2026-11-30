# index.html 의 js/css 파일 주소 뒤에 ?v=버전 을 붙여요 (캐시 때문에 예전 파일이 안 보이게)
# 실행: python3 tools/stamp-version.py   (build-apk.sh 가 자동으로 불러요)
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ver = 'x'
m = re.search(r'versionName="([^"]+)"', open(os.path.join(ROOT, 'android/AndroidManifest.xml'), encoding='utf-8').read())
if m:
    ver = m.group(1)
p = os.path.join(ROOT, 'index.html')
s = open(p, encoding='utf-8').read()
# js/… 또는 css/… 로 끝나는 src·href 에 ?v=버전 (이미 있던 ?v= 는 새 값으로)
s = re.sub(r'((?:src|href)="(?:js|css)/[^"?]+)(?:\?v=[^"]*)?"', lambda x: x.group(1) + '?v=' + ver + '"', s)
open(p, 'w', encoding='utf-8').write(s)
print('stamped', ver, s.count('?v=' + ver), 'files')
