#!/usr/bin/env bash
# 파도 시뮬레이터 APK 빌드 (Android SDK 불필요: JDK + Python3(Pillow) + Maven Central 라이브러리)
#   사용법: bash wavesim/android/build_apk.sh   →  wavesim/release/wavesim.apk
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
WEB=$(cd "$HERE/.." && pwd)
OUT=${OUT:-$WEB/release}
CACHE=${CACHE:-$HERE/.cache}
KS=${KEYSTORE:-$HERE/.keystore.p12}
mkdir -p "$CACHE" "$OUT"
M=https://repo1.maven.org/maven2
fetch() { [ -s "$CACHE/$2" ] || curl -sSfL --retry 5 --retry-delay 3 -o "$CACHE/$2" "$M/$1/$2"; }
fetch com/google/android/android/4.1.1.4 android-4.1.1.4.jar          # android.jar (컴파일용)
fetch com/jakewharton/android/repackaged/dalvik-dx/16.0.1 dalvik-dx-16.0.1.jar   # dx (class → dex)
fetch com/android/tools/build/apksig/2.3.0 apksig-2.3.0.jar           # 구글 APK 서명 라이브러리
B=$CACHE/build; rm -rf "$B"; mkdir -p "$B/stub" "$B/cls" "$B/tool"
JOPT="-nowarn -Xlint:-options --release 8 -encoding UTF-8"
ACP=$CACHE/android-4.1.1.4.jar
javac $JOPT -cp "$ACP" -d "$B/stub" $(find "$HERE/stubs" -name '*.java')
javac $JOPT -cp "$ACP:$B/stub" -d "$B/cls" $(find "$HERE/src" -name '*.java')
java -cp "$CACHE/dalvik-dx-16.0.1.jar" com.android.dx.command.Main --dex --output="$B/classes.dex" "$B/cls"
python3 "$HERE/tools/mkapk.py" --dex "$B/classes.dex" --www "$WEB" --out "$B/unsigned.apk" --icon-out "$OUT/icon.png"
[ -f "$KS" ] || keytool -genkeypair -keystore "$KS" -storetype PKCS12 -storepass android -keypass android \
  -alias wavesim -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Wave Simulator" >/dev/null 2>&1
javac -nowarn -d "$B/tool" -cp "$CACHE/apksig-2.3.0.jar" "$HERE/tools/Sign.java"
java --add-exports=java.base/sun.security.x509=ALL-UNNAMED --add-exports=java.base/sun.security.pkcs=ALL-UNNAMED --add-exports=java.base/sun.security.util=ALL-UNNAMED -cp "$B/tool:$CACHE/apksig-2.3.0.jar" Sign "$KS" "$B/unsigned.apk" "$OUT/wavesim.apk"
ls -l "$OUT/wavesim.apk"
