// 카메라 권한 추가 (웹뷰의 getUserMedia 요청을 Capacitor 가 안드로이드 권한으로 바꿔 물어봄)
import { readFileSync, writeFileSync } from 'node:fs';
const f = new URL('android/app/src/main/AndroidManifest.xml', import.meta.url);
let s = readFileSync(f, 'utf8');
if (!s.includes('android.permission.CAMERA')) {
  s = s.replace('<uses-permission android:name="android.permission.INTERNET" />',
    '<uses-permission android:name="android.permission.INTERNET" />\n    <uses-permission android:name="android.permission.CAMERA" />\n    <uses-feature android:name="android.hardware.camera" android:required="false" />');
  if (!s.includes('android.permission.CAMERA')) throw new Error('AndroidManifest 수정 실패');
  writeFileSync(f, s);
}
console.log('AndroidManifest: 카메라 권한 OK');
