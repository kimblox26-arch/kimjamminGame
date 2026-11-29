# Windows 98 (컴퓨터 게임) 💾

실제 Windows 98처럼 생긴 가상 컴퓨터 게임이에요. 기본 앱들이 들어 있고, 인터넷도 쓸 수 있어요. 겉보기엔 평범한 Windows 98 흉내 게임이고, **종료할 때만 분위기가 바뀌어요.**

## 들어 있는 기본 앱
- **Internet Explorer** — 주소창에 주소나 검색어를 넣어 Google·YouTube·네이버 등 **실제 사이트**에 들어갈 수 있어요.
- **메모장** — 글을 쓸 수 있어요.
- **계산기** — 실제로 계산돼요.
- **그림판** — 색을 골라 그림을 그려요.
- **지뢰 찾기** — 진짜로 플레이할 수 있어요. (깃발: 길게 누르기 또는 "깃발 모드")
- **내 컴퓨터 / 휴지통 / 제어판** — Windows 98처럼 꾸며져 있어요.

> 인터넷: PC 앱에서는 창 안에서 바로 사이트가 열리고, 휴대폰에서는 기본 브라우저로 열려요.

## 종료 화면
시작 → **시스템 종료** → 예 를 누르면, Windows 로고가 뒤틀리면서 **"나가지 마"** 글씨가 뜨고, 그 장면이 자동으로 캡쳐된 다음 **앱이 진짜로 꺼져요.**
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
