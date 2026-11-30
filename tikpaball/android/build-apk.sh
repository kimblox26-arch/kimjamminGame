#!/usr/bin/env bash
# 틱파볼 APK 만들기 (Ubuntu): sudo apt-get install aapt zipalign apksigner dalvik-exchange android-sdk-platform-23
# 결과: tikpaball/apk/tikpaball.apk
set -euo pipefail
cd "$(dirname "$0")"
ANDROID_JAR=${ANDROID_JAR:-/usr/lib/android-sdk/platforms/android-23/android.jar}
B=build

# index.html 파일 주소에 버전 붙이기 (캐시 방지)
python3 "$(dirname "$0")/../tools/stamp-version.py"

rm -rf ./build
mkdir -p "$B/assets/www" "$B/classes" "$B/gen"

# 1) 게임 파일을 앱 안(assets/www)에 넣어요
cp -r ../index.html ../css ../js ../assets ../fight "$B/assets/www/"

# 2) 리소스(아이콘·이름) + 매니페스트
aapt2 compile --dir res -o "$B/res.zip"
aapt2 link -I "$ANDROID_JAR" --manifest AndroidManifest.xml -A "$B/assets" --java "$B/gen" -o "$B/base.apk" "$B/res.zip"

# 3) 자바 코드 → classes.dex
javac -nowarn -source 8 -target 8 -bootclasspath "$ANDROID_JAR" -d "$B/classes" \
  src/com/kimjammin/tikpaball/MainActivity.java "$B/gen/com/kimjammin/tikpaball/R.java"
dalvik-exchange --dex --min-sdk-version=21 --output="$B/classes.dex" "$B/classes"
(cd "$B" && zip -q -j base.apk classes.dex)

# 4) 정렬 + 서명 (같은 열쇠로 서명해야 덮어 설치(업데이트)가 돼요)
zipalign -f -p 4 "$B/base.apk" "$B/aligned.apk"
mkdir -p ../apk
apksigner sign --v4-signing-enabled false --ks tikpaball.keystore --ks-pass pass:tikpaball --key-pass pass:tikpaball \
  --out ../apk/tikpaball.apk "$B/aligned.apk"
apksigner verify ../apk/tikpaball.apk
# 다운로드 페이지(download.html)가 보여 줄 버전 · 크기 · 날짜
VER=$(grep -o 'android:versionName="[^"]*"' AndroidManifest.xml | cut -d'"' -f2)
MB=$(python3 -c "import os;print(round(os.path.getsize('../apk/tikpaball.apk')/1048576,1))")
printf '{"version":"%s","mb":%s,"date":"%s"}\n' "$VER" "$MB" "$(date +%Y-%m-%d)" > ../apk/version.json
echo "완료: $(cd .. && pwd)/apk/tikpaball.apk"
