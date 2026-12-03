# PET THE CAT (고양이 쓰담쓰담)

고양이의 등을 쓰다듬는 힐링 게임. 뒤에서 내려다본, 앉아 있는 실사풍 3D 고양이를 마우스나 손가락으로 등을 꾹 누른 채 드래그해서 쓰다듬습니다.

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

- 고양이: 부호 거리 함수로 모양을 만들고 표면 망(surface nets)으로 메쉬화, 셸(껍질 여러 겹) 방식 털 셰이더로 렌더링. 손이 닿은 곳은 털이 눌리고 손 방향으로 눕습니다.
- 배경: Canvas 2D 절차적 텍스처 + 피사계 심도·필름 그레인. 소리는 WebAudio 합성.
- 3D 팔 모델: `handvr/models/arm.glb` (Andy Woodhead, CC BY 4.0 — `handvr/models/LICENSE.md` 참고)
- 렌더링: three.js (`vendor/three`)
