import test from 'node:test';
import assert from 'node:assert/strict';
import * as tr from '../src/training.js';
import { DT, P, blocked, createPlayer, solidsOf, stepPlayer } from '../src/physics.js';
import { createTargets, hitPart, stepTarget } from '../src/combat.js';
import { createField, stepStations, takeItem } from '../src/items.js';
import { createRemote, moveRemote, packState, receiveState } from '../src/remote.js';
import { createVitals } from '../src/vitals.js';
const solids = solidsOf(tr.boxes), N = tr.stations.length;

test('훈련장의 과녁, 시작 지점, 아이템 자리가 비어 있다', () => {
  for (const q of [...tr.spawns, ...tr.stations]) assert(!blocked(solids, q.x, q.y + 0.01, q.z, P.stand), JSON.stringify(q));
  for (const t of createTargets(tr.targets)) for (let i = 0; i < 1000; i++) { stepTarget(t, 0.03); assert(!blocked(solids, t.x, t.y + 0.01, t.z, P.stand), `${t.id} ${t.x}`); }
  const f = createField(); stepStations(f, tr.stations, 0.1); assert.equal(f.list.length, N);
  takeItem(f, f.list[0].id); stepStations(f, tr.stations, 1); assert.equal(f.list.length, N - 1); stepStations(f, tr.stations, 2.1); assert.equal(f.list.length, N);
});
// 점프할 자리만 정해 주면 이동 코스를 끝까지 갈 수 있는지
function course(slideJump) {
  const p = createPlayer({ x: 12, y: 0, z: 20, yaw: 0 }); let low = false, onLast = false;
  for (let i = 0; i < 10 / DT && p.z > -24; i++) {
    const jump = (p.z < 11.6 && p.z > 11.3) || (p.z < -11.45 && p.z > -12);
    const want = (p.z < 5 && p.z > -1.5) || (slideJump && p.z < -10.7 && p.z > -11.45);
    stepPlayer(p, { fwd: 1, side: 0, jump, low: want, lowPress: want && !low }, solids); low = want;
    if (p.z < -19 && p.z > -21.5 && p.y >= 2) onLast = true;
  }
  return { p, onLast };
}
test('이동 코스는 슬라이딩 점프로 끝까지 통과된다', () => {
  const a = course(true); assert(a.onLast && a.p.z <= -24, JSON.stringify(a.p));
});
test('상대 위치를 부드럽게 잇고, 순서가 바뀌거나 잘못된 값은 버린다', () => {
  const r = createRemote(), p = createPlayer({ x: 0, y: 0, z: 0, yaw: 0 }), v = createVitals();
  const S = 5000;                                             // 보낸 쪽 시계가 5초 빠르다
  for (let i = 0; i < 30; i++) { p.x = i * 0.25; assert(receiveState(r, packState(i + 1, S + i * 33, p, v, 0, 0, true, null), i * 33 + 20)); }
  moveRemote(r, 29 * 33 + 20, 0.016); assert(Math.abs(r.x - (29 * 33 - 100) / 33 * 0.25) < 0.05, String(r.x));
  const n = r.seen;
  assert(!receiveState(r, packState(3, S, p, v, 0, 0, true, null), 2000));
  for (const bad of [{ p: ['a', 0, 0, 0, 0] }, { p: [NaN, 0, 0, 0, 0] }, { v: null }, { ts: '1' }]) assert(!receiveState(r, { ...packState(99, S, p, v, 0, 0, true, null), ...bad }, 2000));
  assert.equal(r.seen, n);
});
test('앉으면 맞는 범위도 낮아진다', () => {
  const at = (x, y, q = {}) => hitPart([x, y, -5], [0, 0, 1], { x: 0, y: 0, z: 0, ...q })?.part;
  assert.equal(at(0, 1.7), 'head'); assert.equal(at(0, 1.7, { h: P.low }), undefined); assert.equal(at(0, 1, { h: P.low }), 'head'); assert.equal(at(0.1, 0.2, { h: P.low }), 'leg');
});
test('부위: 팔, 몸통, 다리를 구분하고, 돌아선 상대도 함께 돌아간다', () => {
  const at = (x, y, q = {}) => hitPart([x, y, -5], [0, 0, 1], { x: 0, y: 0, z: 0, ...q })?.part;
  assert.equal(at(0, 1.2), 'torso'); assert.equal(at(0.3, 1.2), 'arm'); assert.equal(at(-0.3, 1.2), 'arm'); assert.equal(at(0.1, 0.4), 'leg'); assert.equal(at(0.45, 1.2), undefined); assert.equal(at(0, 2), undefined);
  assert.equal(at(0.15, 1.2), 'torso', '팔 뒤에 몸통이 있으면 몸통');
  assert.equal(at(0.5, 1.2, { yaw: Math.PI / 2 }), undefined); assert.equal(at(-0.5, 1.2, { yaw: Math.PI / 2 }), 'arm', '옆에서는 앞으로 뻗은 팔이 보인다');
});
