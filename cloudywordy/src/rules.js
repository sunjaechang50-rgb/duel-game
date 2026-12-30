// Cloudywordy 규칙. 화면, 통신, 시계를 모른다(시각과 난수는 밖에서 받는다).
// roblox/CloudyRules.luau와 함수 이름, 순서, 결과가 똑같다. 한쪽을 고치면 다른 쪽도 고치고 npm test로 확인한다.
import { WORDS } from './worddata.js';

export const TRIES = 6, THEME_TRIES = 5, PICK_TIME = 60, READY_TIME = 5, PLAY_TIME = 300, RUSH_TIME = 180, NO_LIMIT = 1e9;           // 시간은 초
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
// 정답 풀(pickable): 문제로 나오고 친구에게 낼 수 있는 단어. 입력 풀(guessable): 추측할 때 쓸 수 있는 모든 단어
const pickable = {}, guessable = {};
for (const n of [4, 5, 6]) {
  pickable[n] = split(WORDS[n].A, n, Object.create(null));
  guessable[n] = split(WORDS[n].C, n, split(WORDS[n].B, n, split(WORDS[n].A, n, Object.create(null))));
}
export const canPick = (word, len) => pickable[len][word] === true;
export const canGuess = (word, len) => guessable[len][word] === true;
// rand(n)은 0 이상 n 미만의 정수
export function randomWord(len, rand) {
  const a = WORDS[len].A, i = rand(a.length / len) * len;
  return a.slice(i, i + len);
}

// 정답 풀에서 찾기. text로 시작하는 단어가 먼저, 중간에 들어 있는 단어가 다음. 앞에서 n개와 전체 개수
export function search(len, text, n) {
  const a = WORDS[len].A, first = [], later = [];
  for (let i = 0; i < a.length; i += len) {
    const word = a.slice(i, i + len), at = word.indexOf(text);
    if (at === 0) first.push(word);
    else if (at > 0) later.push(word);
  }
  const words = [];
  for (const x of first) if (words.length < n) words.push(x);
  for (const x of later) if (words.length < n) words.push(x);
  return { words, total: first.length + later.length };
}

// 친구에게 낼 단어 추천. 서로 다른 단어 n개
export function suggest(len, n, rand) {
  const out = [];
  while (out.length < n) {
    const word = randomWord(len, rand);
    let isNew = true;
    for (const x of out) if (x === word) isNew = false;
    if (isNew) out.push(word);
  }
  return out;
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
export function newMatch(mode, now, hard) {
  return { mode, hard, tries: TRIES, time: PLAY_TIME, rush: false, score: 0, last: '', solo: false, phase: 'pick', until: now + PICK_TIME, players: [player(), player()], winner: -1, reason: '' };
}
export function newSolo(mode, now, hard, rand) {
  const m = newMatch(mode, now, hard);
  m.solo = true;
  m.players[0].secret = randomWord(MODES[mode].len, rand);
  return begin(m, now);
}
// 타임 어택: 정해진 시간 동안 맞힌 단어 수를 센다.
export function newRush(mode, now, hard, rand) {
  const m = newSolo(mode, now, hard, rand);
  m.rush = true; m.time = RUSH_TIME;
  return begin(m, now);
}
// 테마 데이와 이벤트: 주제를 알려 주는 대신 기회가 하나 적고, 시간 제한이 없다.
export function newTheme(word, now, hard) {
  let mode = 'basic';
  if (word.length === MODES.short.len) mode = 'short';
  if (word.length === MODES.long.len) mode = 'long';
  const m = newMatch(mode, now, hard);
  m.solo = true; m.tries = THEME_TRIES; m.time = NO_LIMIT;
  m.players[0].secret = word;
  return begin(m, now);
}
function begin(m, now) { m.phase = 'play'; m.until = now + m.time; return m; }

// 하드 모드. 어긴 규칙을 '종류 자리 글자'로 돌려준다(자리는 1부터). 지켰으면 ''.
// hit: 자리까지 맞은 글자는 그 자리에. near: 자리가 다른 글자도 꼭 넣기. miss: 없다고 나온 글자는 못 쓰기.
export function hardCheck(rows, word) {
  const count = (text, c) => { let n = 0; for (let i = 0; i < text.length; i++) if (text[i] === c) n += 1; return n; };
  for (const r of rows) for (let i = 0; i < word.length; i++) if (r.marks[i] === HIT && word[i] !== r.word[i]) return `hit ${i + 1} ${r.word[i]}`;
  for (const r of rows) for (let i = 0; i < word.length; i++) {
    const c = r.word[i]; let need = 0;
    for (let k = 0; k < word.length; k++) if (r.word[k] === c && r.marks[k] !== MISS) need += 1;
    if (count(word, c) < need) return `near ${i + 1} ${c}`;
    // 회색이 하나라도 있으면 그 글자의 개수를 정확히 안다
    if (r.marks[i] === MISS && count(word, c) > need) return `miss ${i + 1} ${c}`;
  }
  return '';
}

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
export function guess(m, who, word, rand) {
  const p = m.players[who];
  if (m.phase !== 'play' || p.solved || p.rows.length >= m.tries) return 'late';
  if (!canGuess(word, MODES[m.mode].len)) return 'word';
  for (const r of p.rows) if (r.word === word) return 'same';
  if (m.hard) { const why = hardCheck(p.rows, word); if (why !== '') return why; }
  p.rows.push({ word, marks: mark(word, p.secret) });
  p.solved = word === p.secret;
  if (m.rush) {
    if (p.solved || p.rows.length >= m.tries) {
      if (p.solved) m.score += 1;
      m.last = p.secret;
      p.rows = []; p.solved = false; p.secret = randomWord(MODES[m.mode].len, rand);
    }
    return '';
  }
  judge(m);
  return '';
}
// 상대가 먼저 맞혔을 때, 이기려면 몇 번째 안에 맞혀야 하는지
export function limit(m, who) {
  const other = m.players[1 - who];
  return !m.solo && other.solved ? other.rows.length - 1 : m.tries;
}
function finish(m, winner, reason) { m.phase = 'end'; m.winner = winner; m.reason = reason; }
// 더 적은 횟수가 이기고, 횟수가 같으면 먼저 맞힌 쪽이 이긴다.
function judge(m) {
  if (m.solo) {
    if (m.players[0].solved) finish(m, 0, 'solved');
    else if (m.players[0].rows.length >= m.tries) finish(m, -1, 'tries');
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
    if (me.solved && other.rows.length >= me.rows.length - 1) { finish(m, i, other.rows.length >= m.tries ? 'only' : 'fewer'); return; }
  }
  if (a.rows.length >= m.tries && b.rows.length >= m.tries) finish(m, -1, 'tries');
}
// 포기하기. 대결은 상대가 이긴다. 이미 맞혔으면 포기할 수 없다.
export function giveUp(m, who) {
  if (m.phase !== 'play' || m.players[who].solved) return 'late';
  let winner = -1;
  if (!m.solo) winner = 1 - who;
  else if (m.rush && m.score > 0) winner = 0;                        // 타임 어택은 지금까지 맞힌 만큼 인정한다
  finish(m, winner, 'giveup');
  return '';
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
    if (m.rush) { finish(m, m.score > 0 ? 0 : -1, 'time'); return true; }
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
    mode: m.mode, hard: m.hard, tries: m.tries, rush: m.rush, score: m.score, last: m.last, solo: m.solo, phase: m.phase, left: Math.max(0, m.until - now), limit: limit(m, who),
    picked: other.secret !== '', otherPicked: me.secret !== '', solved: me.solved, otherSolved: other.solved,
    rows: me.rows.slice(), otherRows: other.rows.map((r) => ({ word: end ? r.word : '', marks: r.marks })),
    result: end ? result : '', reason: m.reason, again: me.again, otherAgain: other.again,
    answer: end ? me.secret : '', otherAnswer: end ? other.secret : '',
  };
}
