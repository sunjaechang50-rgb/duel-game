import test from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../src/progress.js';
import * as R from '../src/rules.js';
const start = (forA, forB, mode = 'basic') => { const m = R.newMatch(mode, 0); assert.equal(R.pick(m, 0, forB, 1), ''); assert.equal(R.pick(m, 1, forA, 2), ''); assert.equal(m.phase, 'pick'); assert.equal(R.tick(m, 6.9, () => 0), false); assert.equal(R.tick(m, 7, () => 0), true); return m; };

test('겹치는 글자 표시', () => {
  assert.deepEqual(R.mark('allow', 'local'), [1, 1, 1, 1, 0]);
  assert.deepEqual(R.mark('speed', 'eerie'), [0, 0, 1, 1, 0]);
  assert.deepEqual(R.mark('eerie', 'speed'), [1, 1, 0, 0, 0]);
  assert.deepEqual(R.mark('cloud', 'cloud'), [2, 2, 2, 2, 2]);
});
test('정답 풀에서 찾기', () => {
  const s = R.search(5, 'clo', 20); assert.ok(s.words.includes('cloud') && s.words.every((x) => x.includes('clo') && R.canPick(x, 5)));
  assert.deepEqual(R.search(5, 'cloud', 8), { words: ['cloud'], total: 1 });
  assert.equal(R.search(5, 'zzz', 8).total, 0);
  const l = R.search(6, 'or', 2000).words; assert.ok(l.indexOf('orange') < l.indexOf('forest'));
  assert.ok(R.canGuess('books', 5) && !R.canPick('books', 5));
});
test('단어 정하기', () => {
  const m = R.newMatch('basic', 0);
  assert.equal(R.pick(m, 0, 'zzzzz', 1), 'word');
  assert.equal(R.pick(m, 0, 'rain', 1), 'word');
  assert.equal(R.pick(m, 0, 'cloud', 1), '');
  assert.equal(R.pick(m, 0, 'storm', 1), 'late');
  assert.equal(R.guess(m, 0, 'storm'), 'late');
  assert.equal(m.players[1].secret, 'cloud');
  assert.equal(R.tick(m, 59.9, () => 0), false);
  assert.equal(R.tick(m, 60, () => 0), true);
  assert.equal(m.phase, 'play'); assert.equal(m.players[0].secret.length, 5); assert.equal(m.until, 360);
});
test('남은 시간이 5초보다 짧으면 늘리지 않는다', () => {
  const m = R.newMatch('basic', 0); R.pick(m, 0, 'cloud', 1); R.pick(m, 1, 'storm', 58); assert.equal(m.until, 60);
});
test('상대가 맞히면 더 적은 횟수만 역전된다', () => {
  const m = start('cloud', 'storm');
  for (const w of ['house', 'plant', 'storm']) R.guess(m, 1, w);
  assert.equal(m.phase, 'play'); assert.equal(R.limit(m, 0), 2);
  R.guess(m, 0, 'house'); assert.equal(m.phase, 'play');
  R.guess(m, 0, 'cloud');
  assert.equal(m.winner, 0); assert.equal(m.reason, 'fewer');
});
test('따라잡을 수 없으면 바로 끝난다', () => {
  const m = start('cloud', 'storm');
  R.guess(m, 0, 'house'); R.guess(m, 1, 'house'); R.guess(m, 1, 'storm');
  assert.equal(m.phase, 'end'); assert.equal(m.winner, 1);
});
test('둘 다 실패, 시간 끝, 한 명만 성공', () => {
  const six = ['house', 'plant', 'bread', 'light', 'water', 'money'];
  let m = start('cloud', 'storm'); for (const w of six) { R.guess(m, 0, w); R.guess(m, 1, w); }
  assert.equal(m.winner, -1); assert.equal(m.reason, 'tries');
  m = start('cloud', 'storm'); R.tick(m, 307, () => 0); assert.equal(m.reason, 'time');
  m = start('cloud', 'storm'); for (const w of six) R.guess(m, 0, w); R.guess(m, 1, 'storm');
  assert.equal(m.winner, 1); assert.equal(m.reason, 'only');
});
test('상대 글자와 정답은 끝나기 전에 새지 않는다', () => {
  const m = start('cloud', 'storm'); R.guess(m, 1, 'house');
  const s = JSON.stringify(R.view(m, 0, 3));
  for (const w of ['cloud', 'storm', 'house']) assert.ok(!s.includes(w));
  R.tick(m, 999, () => 0); assert.equal(R.view(m, 0, 999).answer, 'cloud');
});

test('하드 모드', () => {
  const row = (w, secret) => ({ word: w, marks: R.mark(w, secret) });
  const rows = [row('clown', 'cloud')];
  assert.equal(R.hardCheck(rows, 'storm'), 'hit 1 c');
  assert.equal(R.hardCheck(rows, 'clone'), 'miss 5 n');
  assert.equal(R.hardCheck(rows, 'cloud'), '');
  assert.equal(R.hardCheck([row('orbit', 'cloud')], 'plant'), 'near 1 o');
  // 정답에 e가 하나뿐임을 알면 두 개 쓰는 것은 막고 하나는 된다
  assert.equal(R.hardCheck([row('geese', 'house')], 'niece'), 'hit 4 s');
  assert.equal(R.hardCheck([row('eerie', 'beach')], 'bench'), '');
  assert.equal(R.hardCheck([row('eerie', 'peach')], 'melee'), 'miss 1 e');
});
test('하드 모드에서도 정답은 언제나 낼 수 있다', () => {
  let s = 5; const r = (n) => (s = s * 48271 % 2147483647) % n;
  for (let g = 0; g < 3000; g++) { const secret = R.randomWord(5, r), rows = []; for (let i = 0; i < 4; i++) { const w = R.randomWord(5, r); rows.push({ word: w, marks: R.mark(w, secret) }); } assert.equal(R.hardCheck(rows, secret), ''); }
});
test('타임 어택과 테마', () => {
  const m = R.newRush('basic', 0, false, () => 0); const first = m.players[0].secret;
  R.guess(m, 0, first, () => 5); assert.equal(m.score, 1); assert.equal(m.last, first); assert.equal(m.players[0].rows.length, 0); assert.equal(m.phase, 'play');
  R.tick(m, 180, () => 0); assert.equal(m.phase, 'end'); assert.equal(R.view(m, 0, 180).result, 'win');
  const t = R.newTheme('tiger', 0, false); for (const w of ['house', 'plant', 'bread', 'light', 'water']) R.guess(t, 0, w); assert.equal(t.phase, 'end'); assert.equal(t.winner, -1);
});
test('포기하기', () => {
  let m = start('cloud', 'storm'); assert.equal(R.giveUp(m, 0), ''); assert.equal(m.winner, 1); assert.equal(R.view(m, 1, 3).reason, 'giveup'); assert.equal(R.view(m, 0, 3).answer, 'cloud'); assert.equal(R.giveUp(m, 1), 'late');
  m = R.newMatch('basic', 0, false); assert.equal(R.giveUp(m, 0), 'late');                 // 단어를 정하는 동안에는 안 된다
  m = start('cloud', 'storm'); R.guess(m, 0, 'house'); R.guess(m, 1, 'house'); R.guess(m, 0, 'plant'); R.guess(m, 0, 'cloud'); assert.equal(m.phase, 'play'); assert.equal(R.giveUp(m, 0), 'late'); assert.equal(R.giveUp(m, 1), ''); assert.equal(m.winner, 0);
  m = R.newRush('basic', 0, false, () => 0); R.guess(m, 0, m.players[0].secret, () => 5); R.giveUp(m, 0); assert.equal(m.winner, 0);
  m = R.newTheme('tiger', 0, false); R.giveUp(m, 0); assert.equal(m.winner, -1);
});
test('포기해서는 위스프를 모을 수 없다', () => {
  const p = P.newProgress();
  assert.equal(P.finishDuel(p, 1, false, 3, true), 0); assert.equal(P.finishDuel(p, 1, true, 0, false), 0); assert.equal(P.finishDuel(p, 1, false, 1, false), 3); assert.equal(P.finishDuel(p, 1, true, 1, false), 10);
  const q = P.newProgress(); for (let i = 0; i < 5; i++) assert.equal(P.finishEvent(q, 'w', 5, 30, false, false, i === 0), 0);
  const r = P.newProgress(); for (let i = 0; i < 5; i++) assert.equal(P.finishEvent(r, 'w', 5, 30, false, false, false), i === 4 ? 30 : 0);
});
