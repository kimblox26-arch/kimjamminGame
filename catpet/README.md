# PET THE CAT (고양이 쓰담쓰담)

고양이의 등을 쓰다듬는 힐링 게임. 뒤에서 내려다본, 앉아 있는 실사풍 3D 고양이를 마우스·터치 또는 **웹캠으로 인식한 내 손**으로 쓰다듬습니다.

## 실행

```
# 저장소 최상위 폴더에서
python3 -m http.server 8080
# 브라우저(Chrome/Edge 권장)
http://localhost:8080/catpet/
```

- 3D 고양이·손과 카메라 손 인식은 웹 서버(`http://localhost` 또는 `https://`)로 열어야 동작합니다. 파일을 직접 열면 2D 그림 모드로 실행됩니다.
- 카메라 손 인식: 설정 → **카메라 손 인식** 켜기. 손바닥을 펴서 카메라에 보여주면 화면 속 손이 따라 움직이며 쓰다듬고, 손가락을 반쯤 구부리면 긁어주고, 주먹을 쥐면 손을 뗍니다. 손 인식 AI(MediaPipe)는 처음 켤 때 인터넷에서 받으며, 카메라 영상은 기기 밖으로 보내지 않습니다.
- 사양이 낮은 기기에서는 설정의 **고화질 털** 또는 **실사 3D 그래픽**을 끄면 가벼워집니다.

## 만든 방식

- 고양이: 부호 거리 함수로 모양을 만들고 표면 망(surface nets)으로 메쉬화, 셸(껍질 여러 겹) 방식 털 셰이더로 렌더링. 손이 닿은 곳은 털이 눌리고 손 방향으로 눕습니다.
- 배경: Canvas 2D 절차적 텍스처 + 피사계 심도·필름 그레인. 소리는 WebAudio 합성.
- 3D 팔 모델: `handvr/models/arm.glb` (Andy Woodhead, CC BY 4.0 — `handvr/models/LICENSE.md` 참고)
- 손 인식: `handvr/js/tracking.js` (MediaPipe Tasks Vision)
- 렌더링: three.js (`vendor/three`)
