import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../src/rules.js';
const start = (forA, forB, mode = 'basic') => { const m = R.newMatch(mode, 0); assert.equal(R.pick(m, 0, forB, 1), ''); assert.equal(R.pick(m, 1, forA, 2), ''); assert.equal(m.phase, 'pick'); assert.equal(R.tick(m, 6.9, () => 0), false); assert.equal(R.tick(m, 7, () => 0), true); return m; };

test('겹치는 글자 표시', () => {
  assert.deepEqual(R.mark('allow', 'local'), [1, 1, 1, 1, 0]);
  assert.deepEqual(R.mark('speed', 'eerie'), [0, 0, 1, 1, 0]);
  assert.deepEqual(R.mark('eerie', 'speed'), [1, 1, 0, 0, 0]);
  assert.deepEqual(R.mark('cloud', 'cloud'), [2, 2, 2, 2, 2]);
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
