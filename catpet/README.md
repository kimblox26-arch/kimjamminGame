# PET THE CAT (고양이 쓰담쓰담)

고양이의 등을 쓰다듬는 힐링 게임. `catpet/index.html`을 웹 서버로 열면 실사 3D 손·팔이 나오고, 파일로 직접 열면 2D 손으로 대체됩니다.

- 고양이·배경·털은 Canvas 2D로 절차적 생성, 소리는 WebAudio로 합성합니다.
- 3D 팔 모델: `handvr/models/arm.glb` (Andy Woodhead, CC BY 4.0 — `handvr/models/LICENSE.md` 참고)
- 렌더링: three.js (`vendor/three`)
