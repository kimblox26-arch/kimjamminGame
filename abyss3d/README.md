# 심연의 등불: 탈출 (Abyss Lantern: Extraction)

![logo](assets/logo.png)

옛날 3D 게임(PS1 시절) 느낌의 1인칭 공포 **탈출(파밍) 슈터**입니다.
은신처에서 장비를 챙겨 지하로 들어가고, 상자·금고·시체를 뒤져 물건을 모은 뒤 **제한 시간 안에 탈출구로 나와야** 합니다.
죽거나 시간이 다 되면 들고 간 장비와 주운 물건을 **모두 잃습니다**.

## 실행
- 브라우저: 저장소 루트에서 `python3 -m http.server 8080` → `http://localhost:8080/abyss3d/`
- 안드로이드: `releases/abyss-lantern-extraction.apk` 설치 (출처를 알 수 없는 앱 허용 필요, Android 7.0 이상)

## 게임 흐름
1. **은신처** — 장비 탭에서 창고 ↔ 가방을 정리하고, 상인에게 사고팔고, 출격 탭에서 지역을 고른다.
2. **작전 지역 5곳** — 지하 묘지 → 균사 동굴 → 얼음 갱도 → 불지옥 → 공허. 한 번 탈출해야 다음 지역이 열린다.
3. **파밍** — 상자를 열면 물건이 하나씩 드러난다. 가방 칸 수에 맞게 골라 담는다. 금고는 열쇠가 필요하다.
4. **탈출구** — `비상 사다리`는 항상 열려 있고, `화물 엘리베이터`는 발전기를 켜야 열린다(시끄럽다). 탈출구 안에서 6초 버티면 탈출.
5. **결과** — 탈출하면 모든 물건이 창고로, 죽으면 전부 잃는다.

## 조작 (PC)
| 키 | 동작 | 키 | 동작 |
|---|---|---|---|
| WASD / Shift | 이동 / 달리기 | 마우스 | 시점·사격, 우클릭 조준 |
| 1 2 3 · 휠 | 근접 / 보조 / 주무기 | R | 장전 |
| E | 줍기·열기·탈출구·발전기 | Tab / I | 가방 |
| Q / H | 붕대 / 구급상자 | B / F | 건전지 교체 / 손전등 |
| M | 지도 | Esc | 일시정지 |

휴대폰에서는 화면 왼쪽 조이스틱으로 이동하고 오른쪽을 끌어 시점을 돌립니다.

## 옛날 게임 화면
- 낮은 해상도로 그린 뒤 확대 (설정 → 화면 해상도 180~540줄)
- 정점 흔들림(정점 위치를 화면 격자에 맞춤), 4×4 디더링 + 색 단계 줄이기
- 16px 저해상도 텍스처, 12fps 좀비 애니메이션
- 무기 효과: 탄피 배출, 총구 연기·섬광, 벽 먼지, 피 안개, 검 궤적, 타격 정지, 화면 피 튐

## 파일
```
abyss3d/
  index.html, style.css     화면·UI (Galmuri 픽셀 글꼴, OFL)
  js/main.js                렌더러·입력·HUD·화면 전환
  js/game.js                출격·파밍·탈출·저장
  js/items.js               아이템·희귀도·상자·상인·아이콘
  js/ui.js                  은신처·가방·상자·결과 화면
  js/retro.js               옛날 화면 효과 (저해상도·디더링·정점 흔들림)
  js/weapons.js fx.js enemies.js humanoid.js level.js textures.js sound.js
  tools/logo.html           로고·아이콘 생성기
  assets/                   로고, 아이콘
android/                    APK 빌드 (WebView 래퍼, build.sh)
```
지도 생성은 `abyss/js/world.js`(2D 게임)를 함께 씁니다.

## APK 다시 만들기
```
sudo apt install aapt apksigner zipalign dalvik-exchange android-sdk-platform-23 default-jdk
android/build.sh            # → releases/abyss-lantern-extraction.apk
```
서명 키(`android/debug.keystore`)는 처음 빌드할 때 만들어지며 저장소에는 올리지 않습니다.
