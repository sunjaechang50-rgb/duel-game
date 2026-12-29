# 맞대결 (임시 이름)
두 컴퓨터로 하는 1대1 브라우저 총싸움. 방 코드로 두 기기 연결, 혼자 하는 훈련장, 무기 8종과 투척 장비 5종, 휴대폰 터치 조작.
- `npm install`, `npm run build` → `dist/index.html` 하나로 묶임. `npm test`로 규칙 점검.
- `src/vitals.js` 체력과 보호막, `items.js` 회복 아이템 (수치는 파일 맨 위).
- `src/maps.js` 맵 목록과 구조, `scenery.js` 맵별 하늘과 배경, `materials.js` 재질, `controls.js` 키와 버튼 배치 설정.
- `src/map.js` 훈련 경기장, `physics.js` 움직임, `combat.js` 명중 판정과 과녁, `view.js` 3D 화면, `sound.js` 소리, `gunsound.js` 총소리와 붕대 소리 계산(총마다 VOICE 수치), `main.js` 입력과 진행.
- `src/weapons.js` 총기 수치표(밸런스는 여기만 고치면 됨), `throwables.js` 투척 장비, `models.js` 총 모양, `touch.js` 터치 조작과 조준 보조.
- `src/body.js` 사람 몸과 자세, `reload.js` 무기별 장전 동작, `punch.js` 맨손 연속 공격, `bot.js` AI 상대(난이도 수치는 LEVELS), `nav.js` AI 길 찾기.
- `src/net.js` 연결(PeerJS 공개 중개 서버 + WebRTC), `remote.js` 상대 움직임, `training.js` 훈련장.
- `src/skills.js` 영웅 6명, 무장 조합, 스킬 수치. `match.js` 라운드 진행, 좁아지는 구역, 막판 중앙 점령전, 강화 셀 시간(방장이 계산).
- 각자 자기 움직임과 체력을 계산한다. 맞았는지는 쏜 쪽이 판정하고, 아이템은 방장이 관리한다.
- 점검: `npx peerjs --port 9107` 같은 로컬 중개 서버를 켜고 주소 뒤에 `#broker=9107`을 붙이면 인터넷 없이 연결된다.

## 가져온 자료
- 총 모양(`src/gunmesh.js`): Quaternius, Ultimate Gun Pack (2019), CC0 1.0. `tools/bake-guns.py`로 만든다.
- 돌격소총 소리: "An M16 Assault Rifle being shot once with crackly tail", serøutōnin//deprivəd, https://freesound.org/s/881733/, CC0 1.0. 경기관총, 지정사수소총, 저격소총, 산탄총 소리도 이것의 높낮이와 길이를 바꿔 만든다.
- 권총 소리: The Pit (https://www.youtube.com/watch?v=EBEybrgF-6o), "TT-33 Shot (5)", smill.and.welson, https://freesound.org/s/884761/, CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). 기관단총, 리볼버 소리도 이것의 높낮이와 길이를 바꿔 만든다.
- 붕대 감는 소리: "Bandage Wrap Heal 2", Frostnox, https://freesound.org/s/796015/, CC BY 4.0. 크기와 높낮이를 바꿔 쓴다.
- 붕대 뜯는 소리: "Tape Bandages Rip", SecureSubset, https://freesound.org/s/800275/, CC0 1.0. 일부만 잘라 쓴다.
CC BY 소리를 쓰는 동안에는 게임 설정 화면의 "가져온 자료"에 있는 출처 표시를 지우면 안 된다.
