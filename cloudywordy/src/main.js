// 화면과 진행. 규칙은 rules.js, 연결은 net.js에 있다.
// 방장이 로블록스의 서버 역할을 한다: 규칙은 방장만 돌리고, 손님은 view만 받아 그린다.
import * as R from './rules.js';
import { createNet, cleanCode, CODE } from './net.js';

const $ = (id) => document.getElementById(id);
const now = () => Date.now() / 1000;
const rand = (n) => crypto.getRandomValues(new Uint32Array(1))[0] % n;
const params = new URLSearchParams(location.search);
const local = /^(localhost|127\.)/.test(location.hostname) && params.get('broker');

let mode = 'basic', role = '', match = null, seen = null, seenAt = 0;
let typed = '', shown = '', looking = false, wins = [0, 0], counted = false, notice = '', noticeTimer = 0;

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
  match = role === 'solo' ? R.newSolo(mode, now(), rand) : R.newMatch(mode, now());
  counted = false;
  share();
}
function act(who, what, word) {
  const w = String(word ?? '').toLowerCase().slice(0, 12);
  let why = '';
  if (what === 'pick') why = R.pick(match, who, w, now());
  else if (what === 'guess') why = R.guess(match, who, w);
  else if (what === 'again') { if (R.again(match, who) || (role === 'solo' && match.phase === 'end')) return begin(); }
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
  word: () => seen.phase === 'pick' ? '문제로 낼 수 없는 단어예요. 다른 단어로 해 주세요.' : '사전에 없는 단어예요.',
  same: () => '이미 써 본 단어예요.', short: () => `${len()}글자를 다 채워 주세요.`, late: () => '',
};
const len = () => R.MODES[seen.mode].len;
const screen = (id) => { for (const s of ['home', 'wait', 'game']) $(s).hidden = s !== id; };

function home(why = '') {
  net.close(); role = ''; match = seen = null; typed = shown = ''; wins = [0, 0];
  $('end').hidden = true; screen('home');
  $('homeSay').hidden = !why; $('homeSay').textContent = why;
}
function complain(why) {
  notice = WHY[why]?.() || ''; if (!notice) return;
  const line = $('mine').querySelector('.typing');
  line?.classList.remove('shake'); void line?.offsetWidth; line?.classList.add('shake');
  clearTimeout(noticeTimer); noticeTimer = setTimeout(() => { notice = ''; draw(); }, 2500);
  draw();
}
function show(v) {
  const fresh = !seen || seen.phase !== v.phase || v.rows.length !== seen.rows.length || (v.picked && !seen.picked);
  if (fresh) { typed = ''; notice = ''; }
  if (!seen || seen.phase !== v.phase) looking = false;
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
  if (!picking) while (lines.length < R.TRIES) {
    const y = lines.length;
    lines.push({ word: y === v.rows.length && typing ? typed : '', typing: y === v.rows.length, off: y >= v.limit });
  }
  board($('mine'), lines, n);
  board($('theirs'), Array.from({ length: R.TRIES }, (_, y) => v.otherRows[y] || { word: '' }), n);
  $('score').textContent = v.solo ? '' : `나 ${wins[0]} : ${wins[1]} 상대`;
  $('say').textContent = notice || line(v);
  $('back').hidden = !(v.phase === 'end' && looking); $('keys').hidden = v.phase === 'end';
  keys(v, typing);
  clock();
  ending(v);
}
function line(v) {
  if (v.phase === 'pick') return v.picked && v.otherPicked ? '둘 다 정했어요. 곧 시작해요!' : v.picked ? '상대가 단어를 정하고 있어요.' : `상대가 맞힐 ${len()}글자 영어 단어를 정해 주세요.`;
  if (v.phase === 'end') return '';
  if (v.solved) return `${v.rows.length}번에 맞혔어요! 상대가 ${v.rows.length - 1}번 안에 맞히면 져요.`;
  if (v.otherSolved) return `상대가 ${v.otherRows.length}번에 맞혔어요. ${v.limit}번 안에 맞히면 이겨요!`;
  if (v.rows.length >= R.TRIES) return '기회를 다 썼어요. 상대를 기다리고 있어요.';
  return v.rows.length ? `${R.TRIES - v.rows.length}번 남았어요.` : `숨은 ${len()}글자 단어를 찾아보세요.`;
}
function clock() {
  if (!seen) return;
  const s = Math.max(0, Math.ceil(seen.left - (now() - seenAt)));
  const t = $('time'); t.style.visibility = seen.phase === 'end' ? 'hidden' : '';
  t.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  t.className = s <= 10 ? 'low' : '';
}
setInterval(clock, 250);

function ending(v) {
  $('end').hidden = v.phase !== 'end' || looking;
  if (v.phase !== 'end') return;
  $('endTitle').textContent = v.solo ? (v.result === 'win' ? '맞혔어요!' : '아쉬워요') : { win: '이겼어요!', lose: '졌어요', draw: '무승부' }[v.result];
  const mine = v.rows.length, other = v.otherRows.length;
  $('endWhy').textContent = v.solo ? (v.result === 'win' ? `${mine}번 만에 찾았어요.` : v.reason === 'time' ? '시간이 다 됐어요.' : '기회 6번을 다 썼어요.')
    : v.result === 'draw' ? '둘 다 못 맞혔어요.'
    : v.solved && v.otherSolved ? `나는 ${mine}번, 상대는 ${other}번 만에 맞혔어요.`
    : v.result === 'win' ? `${mine}번 만에 먼저 맞혔어요.` : `상대가 ${other}번 만에 먼저 맞혔어요.`;
  const words = $('endWords'); words.textContent = '';
  words.append(v.solo ? '정답 ' : '내가 맞힐 단어 ', el('b', '', v.answer));
  if (!v.solo) words.append(el('br'), '상대가 맞힐 단어 ', el('b', '', v.otherAnswer));
  $('again').textContent = v.again ? '상대를 기다리고 있어요' : v.otherAgain ? '상대가 기다려요. 다시 하기' : '다시 하기';
  $('again').disabled = v.again;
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
    b.disabled = !typing;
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
  if ($('game').hidden || !$('end').hidden || e.ctrlKey || e.metaKey || e.altKey) return;
  // 한글 입력 상태에서도 되도록 글자 대신 키 위치를 본다.
  const k = e.key === 'Enter' ? '+' : e.key === 'Backspace' ? '-' : /^[a-z]$/i.test(e.key) ? e.key.toLowerCase() : /^Key[A-Z]$/.test(e.code) ? e.code[3].toLowerCase() : '';
  if (!k || (k === '+' && e.target.closest?.('button:focus-visible'))) return;
  e.preventDefault(); press(k);
});

for (const [id, m] of Object.entries(R.MODES)) {
  const b = el('button', '', `${m.name} ${m.len}글자`); b.type = 'button'; b.dataset.id = id;
  b.onclick = () => { mode = id; modes(); }; $('modes').append(b);
}
function modes() { for (const b of $('modes').children) b.setAttribute('aria-pressed', b.dataset.id === mode); }
modes();

function waiting(text) { shown = ''; $('code').hidden = $('copy').hidden = true; $('waitSay').textContent = text; screen('wait'); }
function join(text) {
  const c = cleanCode(text);
  if (c.length !== CODE) { $('homeSay').hidden = false; $('homeSay').textContent = `방 코드 ${CODE}자리를 적어 주세요.`; return; }
  role = 'guest'; waiting('방에 들어가고 있어요.'); net.join(c);
}
$('solo').onclick = () => { role = 'solo'; begin(); };
$('host').onclick = () => { role = 'host'; waiting('방을 만들고 있어요.'); net.host(); };
$('joinForm').onsubmit = (e) => { e.preventDefault(); $('joinCode').blur(); join($('joinCode').value); };
$('cancel').onclick = $('leave').onclick = $('quit').onclick = () => home();
$('look').onclick = () => { looking = true; draw(); };
$('back').onclick = () => { looking = false; draw(); };
$('again').onclick = () => send('again');
$('copy').onclick = async () => {
  const url = location.origin + location.pathname + location.search + '#' + $('code').textContent;
  try { await navigator.clipboard.writeText(url); $('copy').textContent = '복사했어요'; } catch { $('copy').textContent = '복사가 안 돼요. 코드를 알려 주세요'; }
  setTimeout(() => { $('copy').textContent = '초대 링크 복사'; }, 2000);
};
if (document.body.classList.contains('solo-only')) { /* 다른 기기와 연결할 수 없는 곳 */ }
else if (cleanCode(location.hash).length === CODE) { const c = location.hash; history.replaceState(null, '', location.pathname + location.search); join(c); }
