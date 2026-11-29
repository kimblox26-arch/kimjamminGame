# Windows 98 (컴퓨터 게임) 💾

실제 Windows 98처럼 생긴 가상 컴퓨터 게임이에요. 기본 앱들이 들어 있고, 인터넷도 쓸 수 있어요. 겉보기엔 평범한 Windows 98 흉내 게임이고, **종료할 때만 분위기가 바뀌어요.**

## 들어 있는 기본 앱
- **Internet Explorer** — 실제 사이트(Google·YouTube·네이버 등) 접속
- **내 사진(갤러리)** — 사진이 날짜와 함께 들어 있어요. 삭제하면 **게임 안에서만** 지워지고 다시 켜도 그대로예요.
- **내 문서** — 파일이 들어 있어요. 열어서 읽거나 (게임 안에서만) 삭제할 수 있어요.
- **메모장 · 계산기 · 그림판 · 지뢰 찾기 · 미디어 플레이어** — 실제로 동작해요.
- **내 컴퓨터 · 휴지통 · 제어판** — 바탕화면 오른쪽 클릭 메뉴, 작업표시줄 볼륨/달력도 있어요.
- 소리: 클릭·메뉴·알림·경고·오류·시작음·종료음 등 Windows 98 느낌으로 실시간 합성.

> ⚠️ **갤러리와 문서는 게임 안의 예시 파일이에요.** 실제 폰의 사진·파일을 가져오거나 지우지 않아요. (실제 개인 파일을 읽고 지우는 건 안전상 넣지 않았어요.)

## 종료 화면
시작 → **시스템 종료** → 예 를 누르면: Windows 로고가 뒤틀리며 **"꼭 다시 널 데리고 올거야"** → 자동 캡쳐 → **블루스크린(BSOD)** → 화면이 꺼지고 **앱이 진짜로 종료돼요.**
- 종료한 뒤 다시 켜면 **잠금 화면("나가지 마")**이 나와요. **이 게임만** 잠깁니다(폰이나 다른 앱엔 영향 없음). 풀려면 **왼쪽 맨 위 모서리를 빠르게 3번** 누르거나, 앱 데이터를 삭제하세요.
- 캡쳐: PC는 바탕화면, 안드로이드는 갤러리 `Pictures/Windows98` 폴더에 저장돼요.

## 받기
- **안드로이드:** https://github.com/kimblox26-arch/kimjamminGame/releases/download/win98horror-latest/Win98Horror.apk
  → Chrome에서 열면 다운로드 → 설치 ("출처를 알 수 없는 앱" 허용 필요).
- **Windows:** 같은 [릴리스 페이지](https://github.com/kimblox26-arch/kimjamminGame/releases/tag/win98horror-latest)에서 `Win98Horror-Setup-1.0.0.exe`(설치형) 또는 `Win98Horror-Portable-1.0.0.exe`(무설치)를 받으세요.

설치 파일은 GitHub Actions가 자동으로 만들어요.

## 안 넣은 기능
- **앱이 스스로 삭제되는 기능은 넣지 않았어요.** 스스로를 지우고 숨는 프로그램은 백신이 '바이러스'로 막고, 안전상 만들 수 없어요. 대신 종료 장면이 으스스하게 연출되도록만 했어요 (실제로 지워지는 건 없어요).

## 직접 빌드
```
cd win98horror
npm install
npm start          # PC 앱 실행
npm run dist       # Windows 설치 파일 (Windows PC 에서)
# 안드로이드 APK 는 android/ 폴더에서 gradle assembleDebug
```
`index.html`을 브라우저로 열어도 플레이할 수 있어요.

## 사용한 것
- [98.css](https://github.com/jdan/98.css) (MIT): Windows 98 UI와 픽셀 폰트
- Electron(PC 앱), Android WebView(안드로이드 앱)
- 소리는 WebAudio로 실시간 합성

※ 개인 팬 제작 게임입니다. Microsoft 및 Windows와 관련이 없습니다.
