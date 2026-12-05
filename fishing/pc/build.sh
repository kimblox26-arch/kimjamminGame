#!/bin/bash
# PC(윈도우) 버전 만들기
#  Neutralino: 작은 실행 파일 하나 (화면은 윈도우에 들어 있는 Edge WebView2 가 그림)
#  필요: node, npm, zip, 인터넷 (Neutralino 실행 파일을 GitHub 에서 받음)
set -e
cd "$(dirname "$0")"
OUT=$PWD
W=$(mktemp -d)
trap 'rm -rf "$W"' EXIT
cp neutralino.config.json "$W/"
mkdir -p "$W/resources/js/lib"
cp ../index.html ../style.css ../font.css ../favicon.png "$W/resources/"
cp ../js/*.js "$W/resources/js/"
cp ../js/lib/*.js "$W/resources/js/lib/"
cd "$W"
npx -y @neutralinojs/neu@11.8.0 update
# 창 기능(전체 화면 F11)을 쓰려고 Neutralino 연결 스크립트를 넣음
sed -i 's|<script src="js/world.js"></script>|<script src="js/neutralino.js"></script>\n<script>try { Neutralino.init(); } catch (e) {}</script>\n<script src="js/world.js"></script>|' resources/index.html
npx -y @neutralinojs/neu@11.8.0 build
EXE=dist/valley-fishing/valley-fishing-win_x64.exe
# 실행 파일 아이콘 바꾸기
npm i --no-save --silent resedit@2 >/dev/null
node "$OUT/seticon.js" "$EXE" "$OUT/app.ico"
# 압축 파일 안 이름은 영어로 (윈도우 압축 풀기에서 한글 이름이 깨지지 않게)
D=pkg/ValleyFishing
mkdir -p $D
cp "$EXE" $D/ValleyFishing.exe
cp dist/valley-fishing/resources.neu $D/  # 게임 파일 (exe 옆에 있어야 함)
printf '\xef\xbb\xbf' > $D/README.txt; cat "$OUT/README.txt" >> $D/README.txt
rm -f "$OUT/valley-fishing-win.zip"
(cd pkg && zip -qr -9 "$OUT/valley-fishing-win.zip" ValleyFishing)
ls -la "$OUT/valley-fishing-win.zip"
