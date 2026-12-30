# Cloudywordy (웹 v1.1)
영어 단어 맞히기. 1대1에서는 서로 상대가 맞힐 단어를 정하고, 5분 안에 더 적은 횟수로 맞힌 사람이 이긴다(같으면 먼저 맞힌 사람).
- `npm install`, `node tools/words.mjs`(단어 목록), `node build.mjs` → `dist/index.html`(전체), `dist/solo.html`(혼자 연습만).
- `npm test` 규칙 점검. `LUAU=luau경로 npm test`면 웹과 로블록스 규칙이 같은지도 비교한다.
- `CHROME=크롬경로 node tools/play.mjs` 브라우저 두 개로 대결을 끝까지 해 본다.

## 로블록스로 옮길 때
| 웹 | 로블록스 | 상태 |
| --- | --- | --- |
| `src/rules.js` | `roblox/CloudyRules.luau` (ServerScriptService) | 완성. 같은 상황 8,800개에서 결과가 같음 |
| `src/worddata.js` | `roblox/CloudyWords.luau` (규칙 옆에) | 완성. 같은 도구가 함께 만듦 |
| `src/net.js`와 `main.js`의 "방장이 하는 일" | 서버 Script + RemoteEvent 하나 | 새로 작성 |
| `main.js`의 "화면", `index.html` | LocalScript + ScreenGui | 새로 작성. `view`를 받아 그리기만 하면 됨 |

- 방장이 서버 역할이다. 받는 것은 `pick`, `guess`, `again`(단어 하나), 보내는 것은 `view`와 `no`(이유)뿐이다. RemoteEvent로 그대로 바꾼다.
- 서버는 `R.view(match, 번호, 시각)`만 각자에게 보낸다. 상대 글자와 정답은 끝나기 전에 들어가지 않는다.
- 시각은 `os.clock()`, 난수는 `function(n) return rng:NextInteger(0, n - 1) end`.
- 플레이어 번호는 웹 0, 1 / 로블록스 1, 2. 무승부는 웹 -1 / 로블록스 0.
- `require("./CloudyWords")`는 `require(script.Parent.CloudyWords)`로 바꾼다.

## 가져온 자료
단어 목록: SCOWL과 ENABLE(퍼블릭 도메인, `data/enable1.txt`). 정답용(A)과 입력용을 나누는 기준은 `tools/words.mjs`, 글자 수별 난이도 계산은 `tools/difficulty.mjs`. `WORDS-LICENSE.txt`의 저작권 표시를 게임과 함께 둔다(웹은 처음 화면의 "단어 목록 출처"). 글꼴: Jua (Google Fonts).
