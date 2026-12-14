#!/usr/bin/env bash
# 심연의 등불: 탈출 — APK 빌드 (Ubuntu: apt install aapt apksigner zipalign dalvik-exchange android-sdk-platform-23 default-jdk)
# 사용법: android/build.sh [출력.apk]   (esbuild 는 npx 로 받는다)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; A="$ROOT/android"; B="$A/build"
OUT="${1:-$ROOT/releases/abyss-lantern-extraction.apk}"
JAR="${ANDROID_JAR:-/usr/lib/android-sdk/platforms/android-23/android.jar}"
KS="${KEYSTORE:-$A/debug.keystore}"
rm -rf "$B"; mkdir -p "$B/assets/www/js" "$B/obj" "$B/dex" "$B/res"
cp -r "$A/res/." "$B/res/"

# 1) 웹 파일: 하나의 JS 로 묶는다
npx --yes esbuild@0.24 "$ROOT/abyss3d/js/main.js" --bundle --format=esm --minify --target=es2020 \
  --alias:three="$ROOT/vendor/three/three.module.min.js" --alias:peerjs="$ROOT/vendor/peerjs/peerjs.esm.js" --outfile="$B/assets/www/js/game.js" --log-level=warning
cp -r "$ROOT/abyss3d/style.css" "$ROOT/abyss3d/fonts" "$ROOT/abyss3d/assets" "$B/assets/www/"
sed -e '/<script type="importmap">/,/<\/script>/d' -e 's#<script type="module" src="js/main.js"></script>#<script type="module" src="js/game.js"></script>#' \
  "$ROOT/abyss3d/index.html" > "$B/assets/www/index.html"
grep -q 'js/game.js' "$B/assets/www/index.html"

# 2) 아이콘
for d in mdpi:48 hdpi:72 xhdpi:96 xxhdpi:144 xxxhdpi:192; do
  mkdir -p "$B/res/mipmap-${d%%:*}"; cp "$A/icons/ic${d##*:}.png" "$B/res/mipmap-${d%%:*}/ic_launcher.png"
done

# 3) 리소스·자바·dex
aapt package -f -M "$A/AndroidManifest.xml" -S "$B/res" -I "$JAR" -F "$B/base.apk" -A "$B/assets" --min-sdk-version 24 --target-sdk-version 34
javac -nowarn -Xlint:-options -source 8 -target 8 -bootclasspath "$JAR" -classpath "$JAR" -d "$B/obj" $(find "$A/src" -name '*.java')
dalvik-exchange --dex --min-sdk-version=24 --output="$B/dex/classes.dex" "$B/obj"
(cd "$B/dex" && aapt add "$B/base.apk" classes.dex >/dev/null)

# 4) 정렬·서명
[ -f "$KS" ] || keytool -genkeypair -keystore "$KS" -storepass android -keypass android -alias abyss -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Abyss Lantern" >/dev/null 2>&1
zipalign -f -p 4 "$B/base.apk" "$B/aligned.apk"
mkdir -p "$(dirname "$OUT")"
apksigner sign --ks "$KS" --ks-pass pass:android --key-pass pass:android --ks-key-alias abyss --min-sdk-version 24 --out "$OUT" "$B/aligned.apk"
apksigner verify "$OUT" && echo "APK: $OUT ($(du -h "$OUT" | cut -f1))"
