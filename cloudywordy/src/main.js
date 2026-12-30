// 화면과 진행. 규칙은 rules.js, 연결은 net.js에 있다.
// 방장이 로블록스의 서버 역할을 한다: 규칙은 방장만 돌리고, 손님은 view만 받아 그린다.
import * as R from './rules.js';
import * as D from './daily.js';
import * as P from './progress.js';
import { THEMES, SKINS } from './themedata.js';
import { shareText } from './share.js';
import { ASK } from './config.js';
import { createNet, cleanCode, CODE } from './net.js';

const $ = (id) => document.getElementById(id);
const now = () => Date.now() / 1000;
const rand = (n) => crypto.getRandomValues(new Uint32Array(1))[0] % n;
const params = new URLSearchParams(location.search);
// 이 기기의 날짜
const day = () => { const d = new Date(); return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5); };
const month = () => new Date().getMonth() + 1;
const local = /^(localhost|127\.)/.test(location.hostname) && params.get('broker');

// ---- 이 브라우저에 저장하는 것
const KEY = 'cloudywordy';
let save = { progress: P.newProgress(), plays: {}, mode: 'basic', hard: false };
try {
  const old = JSON.parse(localStorage.getItem(KEY));
  if (old) save = { ...save, ...old, progress: { ...save.progress, ...old.progress } };
} catch { /* 저장할 수 없는 브라우저에서는 이번에만 기억한다 */ }
if (!R.MODES[save.mode]) save.mode = 'basic';
const me = save.progress;
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* 위와 같다 */ } };

let mode = save.mode, play = null, earned = 0, role = '', match = null, seen = null, seenAt = 0;
let typed = '', shown = '', looking = false, wins = [0, 0], counted = false, notice = '', noticeTimer = 0, playedAt = 0, spent = -1, ideas = [];

const net = createNet({
  code(c) {
    $('waitSay').textContent = '친구에게 코드를 알려 주거나 링크를 보내 주세요. 친구가 들어오면 바로 시작해요.';
    $('code').textContent = c; $('code').hidden = $('copy').hidden = false;
  },
  open() { if (role === 'host') begin(); else { net.send({ t: 'hi' }); $('waitSay').textContent = '연결됐어요. 곧 시작해요.'; } },
  message(d) {
    if (role === 'host') { if (d.t !== 'hi' && match) act(1, d.t, d.w); }
    else if (d.t === 'view' && R.MODES[d.v?.mode]) { wins = d.wins; show(d.v); }
    else if (d.t === 'no') complain(d.why);
  },
  close(why) { home(why); },
  fail(why) { home(why); },
}, local ? { host: '127.0.0.1', port: +local, path: '/', secure: false, config: { iceServers: [] } } : {});

// ---- 방장이 하는 일 (로블록스에서는 서버 스크립트)
function begin() {
  counted = false; earned = 0;
  if (role === 'host') match = R.newMatch(mode, now(), save.hard);
  else if (play.kind === 'rush') match = R.newRush(mode, now(), save.hard, rand);
  else if (play.kind === 'solo') match = R.newSolo(mode, now(), save.hard, rand);
  else {
    // 새로고침해도 쓴 기회는 돌아오지 않게, 쓴 단어를 적어 두고 다시 넣는다.
    const old = save.plays[play.key] ??= { words: [], hard: save.hard, day: day() };
    match = R.newTheme(play.word, now(), old.hard);
    for (const w of old.words) R.guess(match, 0, w, rand);
    store();
  }
  share();
}
function act(who, what, word) {
  const w = String(word ?? '').toLowerCase().slice(0, 12);
  let why = '';
  if (what === 'pick') why = R.pick(match, who, w, now());
  else if (what === 'guess') { why = R.guess(match, who, w, rand); if (!why && play?.key) { save.plays[play.key].words.push(w); store(); } }
  else if (what === 'giveup') why = R.giveUp(match, who);
  else if (what === 'again') { if (R.again(match, who) || (role === 'solo' && match.phase === 'end')) { if (play?.kind === 'event') play = nextEvent(play.pack); return begin(); } }
  else return;
  if (why) { if (who === 0) complain(why); else net.send({ t: 'no', why }); return; }
  share();
}
function share() {
  if (match.phase === 'end' && !counted) { counted = true; if (match.winner >= 0) wins[match.winner]++; }
  if (role === 'host') net.send({ t: 'view', v: R.view(match, 1, now()), wins: [wins[1], wins[0]] });
  show(R.view(match, 0, now()));
}
setInterval(() => {
  if (match) { if (R.tick(match, now(), rand)) share(); else if (role === 'host') net.send({ t: 'view', v: R.view(match, 1, now()), wins: [wins[1], wins[0]] }); }
  else if (role === 'guest') net.send({ t: 'hi' });
}, 1000);
const send = (what, word) => { if (role === 'guest') net.send({ t: what, w: word }); else act(0, what, word); };

// ---- 화면
const WHY = {
  word: () => seen.phase === 'pick' ? '정답 풀에 없어서 낼 수 없는 단어예요.' : '사전에 없는 단어예요.',
  same: () => '이미 써 본 단어예요.', short: () => `${len()}글자를 다 채워 주세요.`, late: () => '',
  hit: (at, c) => `하드 모드: ${at}번째 칸에는 ${c}를 써야 해요.`, near: (at, c) => `하드 모드: ${c}를 꼭 넣어야 해요.`, miss: (at, c) => `하드 모드: ${c}는 더 쓸 수 없어요.`,
};
const len = () => R.MODES[seen.mode].len;
const screen = (id) => { for (const s of ['home', 'wait', 'game', 'shop']) $(s).hidden = s !== id; };

function home(why = '') {
  net.close(); role = ''; match = seen = play = null; typed = shown = ''; wins = [0, 0];
  $('end').hidden = $('sure').hidden = true; menu(); screen('home');
  $('homeSay').hidden = !why; $('homeSay').textContent = why;
}
function complain(why) {
  const [kind, at, c] = String(why).split(' ');
  notice = WHY[kind]?.(at, (c || '').toUpperCase()) || ''; if (!notice) return;
  const line = $('mine').querySelector('.typing');
  line?.classList.remove('shake'); void line?.offsetWidth; line?.classList.add('shake');
  tell(notice); draw();
}
function tell(text) { notice = text; clearTimeout(noticeTimer); noticeTimer = setTimeout(() => { notice = ''; draw(); }, 2500); }
// 끝났을 때 한 번만 부른다.
function reward(v) {
  const won = v.result === 'win', kind = play?.kind, gaveUp = v.reason === 'giveup' && !won;
  if (!v.solo) earned = P.finishDuel(me, day(), won, v.rows.length, gaveUp);
  else if (kind === 'rush') earned = P.finishRush(me, day(), v.score);
  else if (kind === 'daily') earned = P.finishDaily(me, play.day, won, v.hard);
  else if (kind === 'event') earned = P.finishEvent(me, play.pack.id, play.pack.words.length, play.pack.bonus, won, v.hard, gaveUp);
  if (play?.key) delete save.plays[play.key];
  store();
}
function show(v) {
  const fresh = !seen || seen.last !== v.last || seen.score !== v.score || seen.phase !== v.phase || v.rows.length !== seen.rows.length || (v.picked && !seen.picked);
  if (fresh) { typed = ''; notice = ''; }
  if (v.rush && v.last && seen && seen.last !== v.last) tell(v.score > seen.score ? `${v.last.toUpperCase()} 맞혔어요!` : `정답은 ${v.last.toUpperCase()}였어요.`);
  if (v.phase === 'end' && seen && seen.phase !== 'end') reward(v);
  // 걸린 시간: 맞힌 순간이나 끝난 순간까지. 이어서 푼 문제는 정확히 알 수 없어서 적지 않는다.
  if (v.phase === 'play' && seen?.phase !== 'play') { playedAt = v.rows.length ? 0 : now(); spent = -1; }
  if (playedAt && spent < 0 && (v.solved || v.phase === 'end')) spent = Math.round(now() - playedAt);
  if (!seen || seen.phase !== v.phase) { looking = false; ideas = []; }
  seen = v; seenAt = now();
  if ($('game').hidden) screen('game');
  draw();
}
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const markClass = (m) => ['m0', 'm1', 'm2'][m] || 'm0';

// 바뀐 줄만 다시 그려서 새로 적은 줄만 움직인다.
function board(box, lines, n) {
  box.style.setProperty('--n', n);
  while (box.children.length > lines.length) box.lastChild.remove();
  lines.forEach((l, y) => {
    const key = JSON.stringify([l, n]);
    if (box.children[y]?.dataset.key === key) return;
    const line = el('div', 'line' + (l.marks ? ' fresh' : '') + (l.typing ? ' typing' : '') + (l.off ? ' off' : ''));
    line.dataset.key = key;
    for (let i = 0; i < n; i++) {
      const t = el('span', 'tile' + (l.marks ? ' ' + markClass(l.marks[i]) : l.word[i] ? ' on' : ''), l.word[i]);
      t.style.setProperty('--i', i); line.append(t);
    }
    // 끝나서 상대 글자가 보일 때는 다시 튀지 않게 한다.
    if (box.children[y]) { if (l.marks && box.children[y].querySelector('.m0,.m1,.m2')) line.classList.remove('fresh'); box.children[y].replaceWith(line); } else box.append(line);
  });
}
function draw() {
  if (!seen) return;
  const v = seen, n = len(), picking = v.phase === 'pick';
  $('game').classList.toggle('solo', v.solo); $('game').classList.toggle('pick', picking);
  $('otherSide').hidden = v.solo || picking;
  const typing = picking ? !v.picked : v.phase === 'play' && !v.solved && v.rows.length < v.limit;
  const lines = picking ? [{ word: typed || shown, typing: true }] : v.rows.map((r) => ({ word: r.word, marks: r.marks }));
  if (!picking) while (lines.length < v.tries) {
    const y = lines.length;
    lines.push({ word: y === v.rows.length && typing ? typed : '', typing: y === v.rows.length, off: y >= v.limit });
  }
  board($('mine'), lines, n);
  board($('theirs'), Array.from({ length: v.tries }, (_, y) => v.otherRows[y] || { word: '' }), n);
  // 단어 추천은 친구와 대결할 때, 단어를 정하는 동안만 쓴다.
  $('hints').hidden = !(picking && !v.picked);
  // 글자를 치면 정답 풀에서 찾고, 비어 있으면 추천한 단어를 보여 준다.
  const found = picking && typed && !ideas.includes(typed) ? R.search(n, typed, 8) : null, list = found ? found.words : ideas, can = picking && R.canPick(typed, n);
  $('give').disabled = !can;
  $('findSay').textContent = can ? `${typed.toUpperCase()}, 낼 수 있는 단어예요.` : typed.length === n ? '정답 풀에 없어서 낼 수 없어요.'
    : !found ? '글자를 치면 낼 수 있는 단어를 찾아 드려요.' : found.total ? `낼 수 있는 단어 ${found.total}개를 찾았어요.` : '이 글자가 들어간 단어가 없어요.';
  if ($('ideas').dataset.key !== list.join()) {
    $('ideas').dataset.key = list.join(); $('ideas').textContent = '';
    for (const w of list) { const b = el('button', '', w); b.type = 'button'; b.onclick = () => { typed = w; notice = ''; draw(); }; $('ideas').append(b); }
  }
  $('suggest').textContent = ideas.length ? '다른 추천' : '단어 추천';
  $('topic').textContent = [play?.title || '', v.hard ? '하드 모드' : ''].filter(Boolean).join(' · ');
  $('score').textContent = v.rush ? `맞힌 단어 ${v.score}개` : v.solo ? '' : `나 ${wins[0]} : ${wins[1]} 상대`;
  $('say').textContent = notice || line(v);
  $('back').hidden = !(v.phase === 'end' && looking); $('keys').hidden = v.phase === 'end';
  $('giveup').hidden = v.phase !== 'play' || v.solved;
  if ($('giveup').hidden) $('sure').hidden = true;                    // 묻는 사이에 끝났을 때
  keys(v, typing);
  clock();
  ending(v);
}
function line(v) {
  if (v.phase === 'pick') return v.picked && v.otherPicked ? '둘 다 정했어요. 곧 시작해요!' : v.picked ? '상대가 단어를 정하고 있어요.' : `상대가 맞힐 ${len()}글자 영어 단어를 정해 주세요.`;
  if (v.phase === 'end') return '';
  if (v.solved) return `${v.rows.length}번에 맞혔어요! 상대가 ${v.rows.length - 1}번 안에 맞히면 져요.`;
  if (v.otherSolved) return `상대가 ${v.otherRows.length}번에 맞혔어요. ${v.limit}번 안에 맞히면 이겨요!`;
  if (v.rows.length >= v.tries) return '기회를 다 썼어요. 상대를 기다리고 있어요.';
  return v.rows.length ? `${v.tries - v.rows.length}번 남았어요.` : `숨은 ${len()}글자 단어를 찾아보세요.`;
}
function clock() {
  if (!seen) return;
  const s = Math.max(0, Math.ceil(seen.left - (now() - seenAt)));
  const t = $('time'); t.style.visibility = seen.phase === 'end' || seen.left > 1e6 ? 'hidden' : '';
  t.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  t.className = s <= 10 ? 'low' : '';
}
setInterval(clock, 250);

function ending(v) {
  $('end').hidden = v.phase !== 'end' || looking;
  if (v.phase !== 'end') { $('shareBox').hidden = true; return; }
  $('endTitle').textContent = v.solo ? (v.result === 'win' ? '맞혔어요!' : '아쉬워요') : { win: '이겼어요!', lose: '졌어요', draw: '무승부' }[v.result];
  const mine = v.rows.length, other = v.otherRows.length;
  $('endWhy').textContent = v.solo ? (v.result === 'win' ? `${mine}번 만에 찾았어요.` : v.reason === 'giveup' ? '이번 문제는 포기했어요.' : v.reason === 'time' ? '시간이 다 됐어요.' : `기회 ${v.tries}번을 다 썼어요.`)
    : v.reason === 'giveup' ? (v.result === 'win' ? '상대가 포기했어요.' : '이번 판은 포기했어요.')
    : v.result === 'draw' ? '둘 다 못 맞혔어요.'
    : v.solved && v.otherSolved ? `나는 ${mine}번, 상대는 ${other}번 만에 맞혔어요.`
    : v.result === 'win' ? `${mine}번 만에 먼저 맞혔어요.` : `상대가 ${other}번 만에 먼저 맞혔어요.`;
  if (v.rush) { $('endTitle').textContent = `${v.score}개 맞혔어요!`; $('endWhy').textContent = `최고 기록은 ${me.rushBest}개예요.`; }
  const words = $('endWords'); words.textContent = '';
  words.append(v.solo ? '정답 ' : '내가 맞힐 단어 ', el('b', '', v.answer));
  if (!v.solo) words.append(el('br'), '상대가 맞힐 단어 ', el('b', '', v.otherAnswer));
  $('again').textContent = v.again ? '상대를 기다리고 있어요' : v.otherAgain ? '상대가 기다려요. 다시 하기' : '다시 하기';
  $('again').disabled = v.again && !v.solo;
  const kind = play?.kind, left = kind === 'event' ? play.pack.words.length - P.eventAt(me, play.pack.id) : 1;
  $('again').hidden = kind === 'daily' || left <= 0;
  if (kind === 'event') $('again').textContent = `다음 문제 (${left}개 남음)`;
  $('earn').textContent = [earned ? `위스프 ${earned}개를 받았어요. 지금 ${me.coins}개예요.` : '',
    kind === 'daily' ? (v.result === 'win' ? `${me.streak}일 연속으로 맞혔어요.` : '연속 기록은 내일 다시 시작해요.') : '',
    kind === 'event' && left <= 0 ? (P.eventAt(me, play.pack.id + '-quit') ? '묶음을 마쳤어요. 포기한 문제가 있어서 보너스는 없어요.' : '이 묶음을 모두 풀었어요!') : ''].filter(Boolean).join(' ');
  $('earn').hidden = !$('earn').textContent;
}

const KEYS = ['qwertyuiop', 'asdfghjkl', '+zxcvbnm-'];
KEYS.forEach((r) => {
  const row = el('div');
  for (const k of r) {
    const b = el('button', 'key' + (/[+-]/.test(k) ? ' wide' : ''), k === '+' ? '입력' : k === '-' ? '지움' : k);
    b.dataset.k = k; b.type = 'button'; row.append(b);
  }
  $('keys').append(row);
});
$('keys').addEventListener('pointerdown', (e) => { const b = e.target.closest('button'); if (b) { e.preventDefault(); press(b.dataset.k); } });
$('keys').addEventListener('mousedown', (e) => e.preventDefault());       // 화면 자판이 초점을 가져가면 실제 Enter가 막힌다
$('keys').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && e.detail === 0) press(b.dataset.k); });  // 키보드로 버튼을 고른 경우
function keys(v, typing) {
  const best = {};
  if (v.phase !== 'pick') for (const r of v.rows) r.marks.forEach((m, i) => { best[r.word[i]] = Math.max(best[r.word[i]] ?? 0, m); });
  for (const b of $('keys').querySelectorAll('button')) {
    const k = b.dataset.k;
    if (/[a-z]/.test(k)) b.className = 'key' + (k in best ? ' ' + markClass(best[k]) : '');
    b.disabled = !typing || (k === '+' && v.phase === 'pick' && !R.canPick(typed, len()));
  }
}
function press(k) {
  if (!seen || seen.phase === 'end') return;
  const picking = seen.phase === 'pick';
  if (picking ? seen.picked : seen.solved || seen.rows.length >= seen.limit) return;
  if (k === '-') typed = typed.slice(0, -1);
  else if (k === '+') {
    if (typed.length < len()) return complain('short');
    if (picking) shown = typed;                       // 내가 낸 단어는 기다리는 동안 보여 준다
    return send(picking ? 'pick' : 'guess', typed);
  } else if (typed.length < len()) typed += k;
  notice = ''; draw();
}
addEventListener('keydown', (e) => {
  if (!$('sure').hidden && e.key === 'Escape') { $('sure').hidden = true; return; }
  if ($('game').hidden || !$('end').hidden || !$('sure').hidden || e.ctrlKey || e.metaKey || e.altKey) return;
  // 한글 입력 상태에서도 되도록 글자 대신 키 위치를 본다.
  const k = e.key === 'Enter' ? '+' : e.key === 'Backspace' ? '-' : /^[a-z]$/i.test(e.key) ? e.key.toLowerCase() : /^Key[A-Z]$/.test(e.code) ? e.code[3].toLowerCase() : '';
  if (!k || (k === '+' && e.target.closest?.('button:focus-visible'))) return;
  e.preventDefault(); press(k);
});

for (const [id, m] of Object.entries(R.MODES)) {
  const b = el('button', '', `${m.name} ${m.len}글자`); b.type = 'button'; b.dataset.id = id;
  b.onclick = () => { mode = save.mode = id; store(); modes(); }; $('modes').append(b);
}
function modes() { $('hard').setAttribute('aria-checked', save.hard); for (const b of $('modes').children) b.setAttribute('aria-pressed', b.dataset.id === mode); }
modes();

function waiting(text) { shown = ''; $('code').hidden = $('copy').hidden = true; $('waitSay').textContent = text; screen('wait'); }
function join(text) {
  const c = cleanCode(text);
  if (c.length !== CODE) { $('homeSay').hidden = false; $('homeSay').textContent = `방 코드 ${CODE}자리를 적어 주세요.`; return; }
  role = 'guest'; waiting('방에 들어가고 있어요.'); net.join(c);
}
$('suggest').onclick = () => { ideas = R.suggest(len(), 5, rand); typed = ''; notice = ''; draw(); };
$('give').onclick = () => press('+');
// ---- 처음 화면과 상점
const DAYS = ['일', '월', '화', '수', '목', '금', '토'];
const is = (name) => name + ((name.charCodeAt(name.length - 1) - 44032) % 28 ? '이에요.' : '예요.');   // 받침에 맞춘다
const packs = () => [D.weekly(day()), D.monthly(new Date().getFullYear(), month())];
function nextEvent(pack) {
  const i = P.eventAt(me, pack.id);
  return { kind: 'event', pack, word: pack.words[i], key: `${pack.id}-${i}`, title: `${pack.name} (${pack.en}) ${i + 1}/${pack.words.length}` };
}
function start(p) { play = p; role = 'solo'; wins = [0, 0]; begin(); }
function menu() {
  const t = day(), theme = D.daily(t), done = me.doneDay >= t, wd = D.weekday(t), next = D.daily(t + 1);
  for (const [k, v] of Object.entries(save.plays)) if (v.day < t - 40 || (k[0] === 'd' && k !== 'd' + t)) delete save.plays[k];
  const got = me.attendDay >= t, n = P.attendNext(me, t), at = (n - 1) % P.ATTEND.length;
  $('stamps').textContent = '';
  P.ATTEND.forEach((c, i) => { const x = el('span', i < at || (i === at && got) ? 'got' : i === at ? 'now' : '', `${i + 1}일`); x.append(el('br'), String(c)); $('stamps').append(x); });
  $('attend').disabled = got; $('attend').textContent = got ? `${n}일째 출석했어요` : `위스프 ${P.ATTEND[at]}개 받기`;
  $('streakChip').textContent = `연속 ${P.streakNow(me, t)}일`; $('streakChip').disabled = true;
  $('coinChip').textContent = `위스프 ${me.coins} · 스킨`;
  $('today').textContent = `${DAYS[wd]}요일, ${theme.name}`;
  $('todaySay').textContent = done ? `${me.doneWon ? '오늘 문제를 맞혔어요!' : '오늘은 아쉽게 놓쳤어요.'} 내일은 ${is(next.name)}` : `${theme.en}에 어울리는 단어예요. 기회는 ${R.THEME_TRIES}번이에요.`;
  $('daily').textContent = done ? '내일 다시 열려요' : save.plays['d' + t]?.words.length ? '이어서 풀기' : `${theme.word.length}글자 문제 풀기`; $('daily').disabled = done;
  $('week').textContent = '';
  for (let i = 1; i <= 7; i++) $('week').append(el('span', i % 7 === wd ? 'now' : '', `${DAYS[i % 7]} ${THEMES[i % 7].name}`));
  $('rushSay').textContent = me.rushBest ? `타임 어택 최고 기록: ${me.rushBest}개` : '타임 어택은 3분 동안 많이 맞히기예요.';
  $('packs').textContent = '';
  packs().forEach((p, i) => {
    const n = P.eventAt(me, p.id), b = el('button', 'pack'); b.type = 'button'; b.dataset.pack = i;
    b.append(el('span', '', `${i ? '이달의' : '이번 주'} ${p.name} (${p.en})`), el('span', '', n >= p.words.length ? '완료' : `${n}/${p.words.length}`));
    b.disabled = n >= p.words.length; b.onclick = () => start(nextEvent(p)); $('packs').append(b);
  });
}
function wearNow() { document.body.dataset.skin = SKINS.some((s) => s.id === me.skin) ? me.skin : 'cloud'; }
function shop() {
  $('wallet').textContent = `내 위스프 ${me.coins}개`;
  $('skins').textContent = '';
  for (const s of SKINS) {
    const box = el('div', 'skin'); box.dataset.skin = s.id;
    const demo = el('div', 'demo'); [['m2', 'A'], ['m1', 'B'], ['m0', 'C']].forEach(([c, x]) => demo.append(el('span', 'tile ' + c, x)));
    const own = me.skins[s.id], sale = P.onSale(s.id, month()), b = el('button', '', me.skin === s.id ? '입는 중' : own ? '입기' : sale ? `위스프 ${s.price}개로 사기` : `${s.season[0]}월에 열려요`);
    b.type = 'button'; b.disabled = me.skin === s.id || (!own && !sale);
    b.onclick = () => {
      const why = own ? '' : P.buy(me, s.id, month());
      if (why) { $('shopSay').textContent = `위스프가 ${s.price - me.coins}개 더 있어야 해요.`; return; }
      P.wear(me, s.id); store(); wearNow(); shop(); $('shopSay').textContent = `${s.name} 스킨을 입었어요.`;
    };
    box.append(demo, el('h3', '', s.name), b); $('skins').append(box);
  }
}
$('attend').onclick = () => { P.attend(me, day()); store(); menu(); };
$('coinChip').onclick = () => { shop(); screen('shop'); scrollTo(0, 0); };
$('shopBack').onclick = () => home();
$('hard').onclick = () => { save.hard = !save.hard; store(); modes(); };
$('solo').onclick = () => start({ kind: 'solo', title: '혼자 연습' });
$('rush').onclick = () => start({ kind: 'rush', title: '타임 어택' });
$('daily').onclick = () => { const t = day(), d = D.daily(t); if (me.doneDay >= t) return menu(); start({ kind: 'daily', day: t, word: d.word, key: 'd' + t, title: `${d.name} (${d.en})` }); };
document.addEventListener('visibilitychange', () => { if (!document.hidden && !$('home').hidden) menu(); });    // 자정이 지났을 수 있다
$('askBox').hidden = !ASK.url;
$('askForm').onsubmit = async (e) => {
  e.preventDefault();
  const text = $('askText').value.trim(); if (!text) return;
  $('askSend').disabled = true; $('askSay').textContent = '보내고 있어요.';
  try {
    // 구글 폼은 답을 읽게 해 주지 않아서, 인터넷이 끊긴 경우만 알 수 있다.
    await fetch(ASK.url, { method: 'POST', mode: 'no-cors', body: new URLSearchParams({ [ASK.text]: text, [ASK.name]: $('askName').value.trim() }) });
    $('askText').value = ''; $('askSay').textContent = '보냈어요. 고마워요!';
    setTimeout(() => { $('askSend').disabled = false; }, 20000);
  } catch { $('askSay').textContent = '보내지 못했어요. 인터넷을 확인하고 다시 눌러 주세요.'; $('askSend').disabled = false; }
};
wearNow(); menu();
$('host').onclick = () => { role = 'host'; waiting('방을 만들고 있어요.'); net.host(); };
$('joinForm').onsubmit = (e) => { e.preventDefault(); $('joinCode').blur(); join($('joinCode').value); };
$('cancel').onclick = $('leave').onclick = $('quit').onclick = () => home();
const SURE = {
  solo: '정답을 보고 이번 문제를 끝내요.', rush: '지금까지 맞힌 단어 수로 끝내요.',
  daily: '오늘 문제는 다시 풀 수 없고, 연속 기록도 끊겨요.', event: '이 문제는 다시 풀 수 없고, 이 묶음의 완료 보너스도 못 받아요.',
};
$('giveup').onclick = () => { $('sureSay').textContent = SURE[play?.kind] || '상대가 이기고, 나는 위스프를 못 받아요.'; $('sure').hidden = false; $('keep').focus(); };
$('keep').onclick = () => { $('sure').hidden = true; };
$('giveNow').onclick = () => { $('sure').hidden = true; send('giveup'); };
$('look').onclick = () => { looking = true; draw(); };
$('back').onclick = () => { looking = false; draw(); };
$('share').onclick = async () => {
  const v = seen, other = v.otherRows.length;
  const result = v.rush ? `${v.score}개 맞혔어요` : v.solo ? (v.solved ? `${v.rows.length}번 만에 맞혔어요` : v.reason === 'giveup' ? '포기했어요' : '못 맞혔어요')
    : `${{ win: '이겼어요', lose: '졌어요', draw: '무승부' }[v.result]} (나 ${v.solved ? v.rows.length + '번' : v.reason === 'giveup' && v.result === 'lose' ? '포기' : '못 맞힘'}, 상대 ${v.otherSolved ? other + '번' : v.reason === 'giveup' && v.result === 'win' ? '포기' : '못 맞힘'})`;
  const text = shareText({ title: `${v.solo ? play.title : '1대1'} ${len()}글자`, hard: v.hard, result, rows: v.rush ? [] : v.rows, seconds: v.rush ? -1 : spent, coins: earned, url: document.body.classList.contains('solo-only') ? '' : location.origin + location.pathname });
  try { await navigator.clipboard.writeText(text); $('share').textContent = '복사했어요'; }
  catch { $('shareBox').hidden = false; $('shareBox').value = text; $('shareBox').select(); $('share').textContent = '아래 글을 복사해 주세요'; }
  setTimeout(() => { $('share').textContent = '결과 복사'; }, 2500);
};
$('again').onclick = () => send('again');
$('copy').onclick = async () => {
  const url = location.origin + location.pathname + location.search + '#' + $('code').textContent;
  try { await navigator.clipboard.writeText(url); $('copy').textContent = '복사했어요'; } catch { $('copy').textContent = '복사가 안 돼요. 코드를 알려 주세요'; }
  setTimeout(() => { $('copy').textContent = '초대 링크 복사'; }, 2000);
};
if (document.body.classList.contains('solo-only')) { /* 다른 기기와 연결할 수 없는 곳 */ }
else if (cleanCode(location.hash).length === CODE) { const c = location.hash; history.replaceState(null, '', location.pathname + location.search); join(c); }
