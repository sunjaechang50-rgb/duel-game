// Cloudywordy 규칙. 화면, 통신, 시계를 모른다(시각과 난수는 밖에서 받는다).
// roblox/CloudyRules.luau와 함수 이름, 순서, 결과가 똑같다. 한쪽을 고치면 다른 쪽도 고치고 npm test로 확인한다.
import { WORDS } from './worddata.js';

export const TRIES = 6, PICK_TIME = 60, READY_TIME = 5, PLAY_TIME = 300;           // 시간은 초
export const MODES = {
  basic: { name: '기본', len: 5 },
  short: { name: '짧게', len: 4 },
  long: { name: '길게', len: 6 },
};
export const MISS = 0, NEAR = 1, HIT = 2;

function split(text, len, into) {
  for (let i = 0; i < text.length; i += len) into[text.slice(i, i + len)] = true;
  return into;
}
const pickable = {}, guessable = {};
for (const n of [4, 5, 6]) {
  pickable[n] = split(WORDS[n].B, n, split(WORDS[n].A, n, Object.create(null)));
  guessable[n] = split(WORDS[n].C, n, split(WORDS[n].B, n, split(WORDS[n].A, n, Object.create(null))));
}
export const canPick = (word, len) => pickable[len][word] === true;
export const canGuess = (word, len) => guessable[len][word] === true;
// rand(n)은 0 이상 n 미만의 정수
export function randomWord(len, rand) {
  const a = WORDS[len].A, i = rand(a.length / len) * len;
  return a.slice(i, i + len);
}

// 같은 글자가 여러 번 나올 때는 정답에 있는 개수만큼만 표시한다.
export function mark(guess, secret) {
  const marks = [], left = {};
  for (let i = 0; i < secret.length; i++) {
    marks[i] = MISS;
    if (guess[i] === secret[i]) marks[i] = HIT;
    else left[secret[i]] = (left[secret[i]] || 0) + 1;
  }
  for (let i = 0; i < secret.length; i++) {
    if (marks[i] === MISS && (left[guess[i]] || 0) > 0) { marks[i] = NEAR; left[guess[i]] -= 1; }
  }
  return marks;
}

// players[i].secret은 i가 맞힐 단어(상대가 정한 단어)
const player = () => ({ secret: '', rows: [], solved: false, again: false });
export function newMatch(mode, now) {
  return { mode, solo: false, phase: 'pick', until: now + PICK_TIME, players: [player(), player()], winner: -1, reason: '' };
}
export function newSolo(mode, now, rand) {
  const m = newMatch(mode, now);
  m.solo = true;
  m.players[0].secret = randomWord(MODES[mode].len, rand);
  return begin(m, now);
}
function begin(m, now) { m.phase = 'play'; m.until = now + PLAY_TIME; return m; }

// 아래 함수들은 문제가 있으면 이유를, 잘됐으면 ''을 돌려준다.
export function pick(m, who, word, now) {
  const other = m.players[1 - who];
  if (m.phase !== 'pick' || other.secret !== '') return 'late';
  if (!canPick(word, MODES[m.mode].len)) return 'word';
  other.secret = word;
  // 둘 다 정했으면 READY_TIME 뒤에 시작한다. 시작은 tick이 한다.
  if (m.players[who].secret !== '') m.until = Math.min(m.until, now + READY_TIME);
  return '';
}
export function guess(m, who, word) {
  const p = m.players[who];
  if (m.phase !== 'play' || p.solved || p.rows.length >= TRIES) return 'late';
  if (!canGuess(word, MODES[m.mode].len)) return 'word';
  for (const r of p.rows) if (r.word === word) return 'same';
  p.rows.push({ word, marks: mark(word, p.secret) });
  p.solved = word === p.secret;
  judge(m);
  return '';
}
// 상대가 먼저 맞혔을 때, 이기려면 몇 번째 안에 맞혀야 하는지
export function limit(m, who) {
  const other = m.players[1 - who];
  return !m.solo && other.solved ? other.rows.length - 1 : TRIES;
}
function finish(m, winner, reason) { m.phase = 'end'; m.winner = winner; m.reason = reason; }
// 더 적은 횟수가 이기고, 횟수가 같으면 먼저 맞힌 쪽이 이긴다.
function judge(m) {
  if (m.solo) {
    if (m.players[0].solved) finish(m, 0, 'solved');
    else if (m.players[0].rows.length >= TRIES) finish(m, -1, 'tries');
    return;
  }
  const a = m.players[0], b = m.players[1];
  if (a.solved && b.solved) {
    // 여기까지 왔다면 나중에 맞힌 쪽의 횟수가 더 적다(아니면 이미 끝났다).
    finish(m, a.rows.length < b.rows.length ? 0 : 1, 'fewer');
    return;
  }
  for (let i = 0; i < 2; i++) {
    const me = m.players[i], other = m.players[1 - i];
    if (me.solved && other.rows.length >= me.rows.length - 1) { finish(m, i, other.rows.length >= TRIES ? 'only' : 'fewer'); return; }
  }
  if (a.rows.length >= TRIES && b.rows.length >= TRIES) finish(m, -1, 'tries');
}
export function tick(m, now, rand) {
  if (now < m.until) return false;
  if (m.phase === 'pick') {
    for (const p of m.players) if (p.secret === '') p.secret = randomWord(MODES[m.mode].len, rand);
    begin(m, now);
    return true;
  }
  if (m.phase === 'play') {
    const a = m.players[0], b = m.players[1];
    finish(m, a.solved ? 0 : b.solved ? 1 : -1, a.solved || b.solved ? 'only' : 'time');
    return true;
  }
  return false;
}
// 다시 하기. 둘 다 누르면 true
export function again(m, who) {
  if (m.phase !== 'end') return false;
  m.players[who].again = true;
  return m.players[0].again && m.players[1].again;
}

// who에게 보여도 되는 것만 담는다. 상대가 쓴 글자와 정답은 끝난 뒤에만 넣는다.
export function view(m, who, now) {
  const me = m.players[who], other = m.players[1 - who], end = m.phase === 'end';
  const result = m.winner === -1 ? 'draw' : m.winner === who ? 'win' : 'lose';
  return {
    mode: m.mode, solo: m.solo, phase: m.phase, left: Math.max(0, m.until - now), limit: limit(m, who),
    picked: other.secret !== '', otherPicked: me.secret !== '', solved: me.solved, otherSolved: other.solved,
    rows: me.rows.slice(), otherRows: other.rows.map((r) => ({ word: end ? r.word : '', marks: r.marks })),
    result: end ? result : '', reason: m.reason, again: me.again, otherAgain: other.again,
    answer: end ? me.secret : '', otherAnswer: end ? other.secret : '',
  };
}
