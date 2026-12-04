#!/bin/bash
# 계곡 낚시 APK 만들기 (Ubuntu: apt install aapt apksigner zipalign dalvik-exchange android-sdk-platform-23)
set -e
cd "$(dirname "$0")"
JAR=/usr/lib/android-sdk/platforms/android-23/android.jar
B=build OUT=../apk/valley-fishing.apk
rm -rf $B && mkdir -p $B/assets/js/lib $B/obj ../apk
cp ../index.html ../style.css ../font.css $B/assets/ && cp ../js/*.js $B/assets/js/ && cp ../js/lib/*.js $B/assets/js/lib/
[ -f debug.keystore ] || keytool -genkeypair -keystore debug.keystore -storepass android -keypass android \
  -alias androiddebugkey -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Android Debug,O=Android,C=US"
javac --release 8 -nowarn -classpath $JAR -d $B/obj src/kr/kimjammin/valleyfishing/MainActivity.java
dalvik-exchange --dex --output=$B/classes.dex $B/obj
aapt package -f -0 arsc -M AndroidManifest.xml -S res -A $B/assets -I $JAR -F $B/unsigned.apk
(cd $B && aapt add -f unsigned.apk classes.dex > /dev/null)
zipalign -f -p 4 $B/unsigned.apk $B/aligned.apk
apksigner sign --v4-signing-enabled false --ks debug.keystore --ks-pass pass:android --key-pass pass:android --out $OUT $B/aligned.apk
apksigner verify $OUT && ls -la $OUT
