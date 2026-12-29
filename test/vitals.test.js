import test from 'node:test';
import assert from 'node:assert/strict';
import { solids, itemSpots } from '../src/map.js';
import { P, blocked, createPlayer } from '../src/physics.js';
import { V, createVitals, damage, stepVitals } from '../src/vitals.js';
import { RULES, createBag, createField, pickUp, stepBag, stepField, useItem } from '../src/items.js';
import { createTargets, stepReturnFire } from '../src/combat.js';
const wait = (v, s) => { let r = false; for (let i = 0; i < s * 100; i++) r = stepVitals(v, 0.01) || r; return r; };

test('보호막이 먼저 깎이고 넘친 피해만 체력으로 간다', () => {
  const v = createVitals(); damage(v, 65); assert.deepEqual([v.shield, v.hp], [10, 100]);
  const r = damage(v, 40); assert(r.broke); assert.deepEqual([v.shield, v.hp], [0, 70]);
});
test('보호막도 체력도 저절로 차지 않는다', () => {
  const v = createVitals(); damage(v, 40); wait(v, 60); assert.deepEqual([v.shield, v.hp], [35, 100]); damage(v, 85); wait(v, 60); assert.deepEqual([v.shield, v.hp], [0, 50]);
});
test('쓰러지면 부활하면서 모두 가득 차고 잠깐 보호받는다', () => {
  const v = createVitals(); assert(damage(v, 500).down); assert.equal(v.hp, 0); assert(wait(v, 2.6));
  assert.deepEqual([v.shield, v.hp], [75, 100]); assert.equal(damage(v, 10), null); wait(v, 1.6); assert(damage(v, 10));
});
test('아이템 자리는 양쪽 모두 비어 있고 바닥이 있다', () => {
  for (const s of itemSpots) for (const m of [1, -1]) {
    assert(!blocked(solids, s.x * m, s.y + 0.01, s.z * m, P.stand)); assert(blocked(solids, s.x * m, s.y - 0.05, s.z * m, 1)); }
});
test('아이템은 일정 시간마다 대칭으로 나오고 한도를 넘지 않는다', () => {
  const f = createField(), kinds = new Set(), spots = new Set();
  for (let i = 0; i < 60000; i++) {
    stepField(f, itemSpots, 0.02); assert(f.list.length <= RULES.maxPairs * 2);
    for (const q of f.list) { kinds.add(q.kind); spots.add(q.spot); }
    if (i % 1500 === 0) f.list = [];
  }
  assert.deepEqual([...kinds], ['mid']); assert.equal(spots.size, itemSpots.length);
  const g = createField(); stepField(g, itemSpots, RULES.first + 0.01); const [a, b] = g.list;
  assert(a.x === -b.x && a.z === -b.z && a.kind === b.kind);
});
test('줍기, 사용, 취소, 가득 찼을 때', () => {
  const f = { timer: 9, nextId: 9, list: [{ id: 1, spot: 0, kind: 'bandage', x: 0, y: 0, z: 0 }] };
  const bag = { ...createBag(), cell: 0, bandage: 0 }, v = createVitals(); assert.equal(pickUp(f, bag, { x: 0.5, y: 0, z: 0 }), 'bandage'); assert.equal(f.list.length, 0);
  assert.equal(useItem(bag, 'bandage', v), 'full'); damage(v, 125);
  assert.equal(useItem(bag, 'cell', v), 'none'); assert.equal(useItem(bag, 'bandage', v), 'start');
  assert.equal(useItem(bag, 'bandage', v), 'cancel'); assert.equal(bag.bandage, 1);
  useItem(bag, 'bandage', v); assert.equal(stepBag(bag, v, 4.4), null); assert.equal(stepBag(bag, v, 0.2), 'bandage');
  assert.equal(v.hp, 75); assert.equal(v.shield, 0); assert.equal(bag.bandage, 0);
});
test('반격은 보일 때만 하고 벽 너머로는 쏘지 않는다', () => {
  const fire = (x, z, px, pz) => { const [t] = createTargets([{ x, y: 0, z, armed: true }]); const p = createPlayer({ x: px, y: 0, z: pz, yaw: 0 });
    let n = 0; for (let i = 0; i < 500; i++) if (stepReturnFire(t, p, solids, 0.01)) n++; return n; };
  assert.equal(fire(14, 20, 14, 26), 5); assert.equal(fire(0, 16, 0, 24), 0);
});
test('회복과 보호막 충전을 마치면 잠깐 다른 행동을 못 하고, 곧 풀린다', () => {
  for (const [kind, low] of [['cell', 0.4], ['bandage', 0.6]]) {
    const bag = createBag(), v = createVitals(); v.hp = 20; v.shield = 10; assert.equal(useItem(bag, kind, v), 'start'); while (!stepBag(bag, v, 0.01)); assert(bag.after > low); assert.equal(useItem(bag, kind, v), 'wait');
    for (let i = 0; i < 80; i++) stepBag(bag, v, 0.01); assert.equal(useItem(bag, kind, v), 'start');
  }
});
