# PET THE CAT (고양이 쓰담쓰담)

고양이의 등을 쓰다듬는 힐링 게임. 뒤에서 내려다본, 앉아 있는 실사풍 3D 고양이를 마우스나 손가락으로 등을 꾹 누른 채 드래그해서 쓰다듬습니다.

## 조작

- **쓰다듬기**: 고양이 등을 누른 채 드래그 (오른손)
- **두 손**: 마우스 오른쪽 버튼(또는 Shift+드래그)은 왼손 · 터치 화면은 두 손가락으로 양손
- **꼬집기**: 고양이를 누른 채 0.4초쯤 가만히 있으면 손가락으로 집어 당김 (얼굴은 '이상한 모드..?'에서만)

## 안드로이드 앱 (APK)

- 다운로드: https://github.com/kimblox26-arch/kimjamminGame/releases/download/catpet-apk/catpet.apk
- 휴대폰에서 받아 설치합니다 ('출처를 알 수 없는 앱' 설치 허용 필요). 게임 파일을 고치고 이 브랜치에 푸시하면 GitHub Actions(`.github/workflows/catpet-apk.yml`)가 새 APK 를 같은 주소에 다시 올립니다.
- 앱 소스: `catpet-android/` (전체 화면 WebView 가 앱 안의 게임 파일을 엽니다)

## 실행

```
# 저장소 최상위 폴더에서
python3 -m http.server 8080
# 브라우저(Chrome/Edge 권장)
http://localhost:8080/catpet/
```

- 3D 고양이·손은 웹 서버(`http://localhost` 또는 `https://`)로 열어야 동작합니다. 파일을 직접 열면 2D 그림 모드로 실행됩니다.
- 사양이 낮은 기기에서는 설정의 **고화질 털** 또는 **실사 3D 그래픽**을 끄면 가벼워집니다.

## 만든 방식

- 고양이: 부호 거리 함수로 모양을 만들고 표면 망(surface nets)으로 메쉬화, 털을 한 가닥씩(최대 20만 가닥) 인스턴싱해 그리고 Kajiya-Kay 이방성 하이라이트로 음영. 3D 그루밍 맵에 쓰다듬은 방향이 남아서 털결이 그쪽으로 눕고, 역방향으로 쓸면 털이 일어나며 시간이 지나면 천천히 돌아옵니다. 꼬집으면 피부가 늘어났다가 출렁이며 돌아갑니다.
- 배경: Canvas 2D 절차적 텍스처 + 피사계 심도·필름 그레인. 소리는 WebAudio 합성.
- 3D 팔 모델: `handvr/models/arm.glb` (Andy Woodhead, CC BY 4.0 — `handvr/models/LICENSE.md` 참고)
- 렌더링: three.js (`vendor/three`)
