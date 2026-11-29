# Windows 98 공포게임 👻

Windows 98을 그대로 따라 만든 공포 게임 앱입니다. 설치하고 실행하면 진짜 Windows 98처럼 부팅됩니다. 특정 버튼을 누르면 이렇게 진행됩니다.

1. 무서운 사진이 화면을 가득 채우고 이상한 소리가 납니다.
2. 그 장면이 **자동으로 캡쳐되어 바탕화면에 저장**됩니다 (`캡쳐_날짜_시간.png`).
3. **앱이 진짜로 꺼집니다.**
4. 앱이 꺼진 뒤 캡쳐한 사진이 자동으로 열립니다 (끄려면 `main.js`에서 `OPEN_CAPTURE_AFTER_EXIT = false`로 바꾸세요).

## 📱 안드로이드 앱 받기
**https://github.com/kimblox26-arch/kimjamminGame/releases/download/win98horror-latest/Win98Horror.apk**
→ 휴대폰 Chrome 에서 열면 바로 다운로드 → 설치 ("출처를 알 수 없는 앱" 허용 필요).
캡쳐는 갤러리 `Pictures/Windows98` 폴더에 저장되고, 버튼을 누르면 앱이 완전히 종료됩니다.

## 설치 파일 받기 (Windows)
- **설치형:** `Win98Horror-Setup-1.0.0.exe`를 실행하면 바탕화면에 **"Windows 98"** 바로가기가 생깁니다.
- **무설치형:** `Win98Horror-Portable-1.0.0.exe`는 설치 없이 바로 실행됩니다.

설치 파일은 GitHub Actions가 자동으로 만듭니다. GitHub 저장소 → **Actions** → **"Windows 98 공포게임 설치파일 만들기"** → 가장 최근 실행 → 아래쪽 **Artifacts**에서 `Win98Horror-Windows`를 내려받으세요.

> 처음 실행할 때 "Windows의 PC 보호" 창이 뜰 수 있습니다. 서명되지 않은 앱이라서 그렇습니다. **추가 정보 → 실행**을 누르면 됩니다.

## 점프스케어 버튼 (앱이 꺼지는 버튼)
- `냥이 키우기`에서 8번 놀아준 뒤 나오는 **[날 봐]**
- `열지마.exe`의 **[예]** (**[아니요]**도 결국 같은 결과입니다)
- 시작 → **시스템 종료** → **[예]**

`내 컴퓨터`, `내 문서`, `휴지통`, `readme.txt`를 열어 볼수록 화면이 점점 이상해집니다. 시계가 3:33에 멈추고, 화면이 깜빡이고, 파일 이름이 바뀝니다.

## 내 사진과 내 소리 쓰기
`assets/` 폴더에 아래 파일을 넣고 다시 빌드하세요.
- `scary.png` 또는 `scary.jpg` → 점프스케어 사진
- `scream.mp3` → 점프스케어 소리

## 직접 실행하고 빌드하기
```
cd win98horror
npm install
npm start          # 앱 실행 (전체화면, Alt+F4 로 종료)
npm run dist       # Windows 설치 파일 만들기 (Windows PC 에서 실행)
```
`index.html`을 브라우저로 열어도 플레이할 수 있습니다. 다만 브라우저에서는 보안 정책 때문에 창이 닫히지 않을 수 있고, 캡쳐는 다운로드로 저장됩니다.

## 사용한 것
- [98.css](https://github.com/jdan/98.css) (MIT): Windows 98 UI 스타일과 픽셀 폰트
- Electron: 데스크톱 앱
- 소리는 모두 WebAudio로 실시간 합성하고, 그림은 캔버스에 직접 그립니다.

※ 개인 팬 제작 게임입니다. Microsoft 및 Windows와는 관련이 없습니다.
