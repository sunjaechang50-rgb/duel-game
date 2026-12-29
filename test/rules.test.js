import test from 'node:test';
import assert from 'node:assert/strict';
import { DT, P, blocked, createPlayer, eyeY, solidsOf, stepPlayer } from '../src/physics.js';
import { HEROES, SKILLS, createBarrier, createSkill, startSkill, stepSkill } from '../src/skills.js';
import { M, createMatch, packMatch, receiveMatch, stepMatch, zoneRadius } from '../src/match.js';
import { trace } from '../src/combat.js';
import { MAPS } from '../src/maps.js';
import { WEAPONS } from '../src/weapons.js';
import { THROWS } from '../src/throwables.js';
import { createField, stepCore, stepField } from '../src/items.js';
import { createVitals, damage, stepVitals } from '../src/vitals.js';
import { createRemote, packState, receiveState, moveRemote } from '../src/remote.js';

const floor = { x: 0, z: 0, y: -1, h: 1, w: 80, d: 80 };
const use = (s, p, solids, sec, cutAt = Infinity) => { const ev = []; for (let t = 0; t < sec; t += DT) { const r = stepSkill(s, p, DT, t >= cutAt); if (r.event) ev.push([r.event, t]); stepPlayer(p, { fwd: 0, side: 0, scale: r.scale, force: r.force }, solids, DT); } return ev; };

test('영웅마다 무장이 둘이고, 주 무기는 서로 겹치지 않는다', () => {
  const all = Object.values(HEROES).flatMap((h) => { assert.equal(h.loads.length, 2); assert(SKILLS[h.skill]); return h.loads; });
  for (const l of all) { assert.equal(WEAPONS[l.primary].slot, 0); assert.equal(WEAPONS[l.secondary].slot, 1); assert(THROWS[l.throwable]); }
  assert.equal(new Set(all.map((l) => l.primary)).size, 6);
});
test('와이어: 지붕 끝에 걸면 3m 위로 올라가고, 맞으면 끊기며, 너무 멀면 못 건다', () => {
  const solids = solidsOf([floor, { x: 0, z: -14, y: 0, w: 8, d: 6, h: 5 }]);
  const cast = () => { const p = createPlayer({ x: 0, y: 0, z: 0, yaw: 0 }); p.pitch = Math.atan2(4.7 - 1.62, 11); return p; };
  const p = cast(), s = createSkill('wire'); assert.equal(startSkill(s, p, [p.x, eyeY(p), p.z], solids), 'ok'); assert.equal(startSkill(s, p, [0, 1.6, 0], solids), 'busy');
  let top = 0; for (let t = 0; t < 2.5; t += DT) { const r = stepSkill(s, p, DT); stepPlayer(p, { fwd: 1, side: 0, force: r.force }, solids, DT); top = Math.max(top, p.y); assert(!blocked(solids, p.x, p.y + 1e-6, p.z, p.h - 2e-6)); }
  assert(top >= 5, `높이 ${top}`); assert.equal(startSkill(s, p, [0, 1.6, 0], solids), 'cd');
  const q = cast(), c = createSkill('wire'); startSkill(c, q, [q.x, eyeY(q), q.z], solids); const ev = use(c, q, solids, 1, 0.4); assert(ev.some(([e, t]) => e === 'end' && t < 0.45)); assert(q.y < 4);
  const far = cast(); far.yaw = Math.PI; far.pitch = 0.3; assert.equal(startSkill(createSkill('wire'), far, [0, 1.6, 0], solids), 'far');
});
test('돌진: 준비 시간 동안은 거의 못 움직이고, 그 뒤 약 6m를 간다', () => {
  const solids = solidsOf([floor]), p = createPlayer({ x: 0, y: 0, z: 0, yaw: 0 }), s = createSkill('dash'); startSkill(s, p, [0, 1.6, 0], solids);
  use(s, p, solids, 0.33); assert(Math.abs(p.z) < 0.2); p.yaw = 1.5; use(s, p, solids, 0.8);
  assert(p.z < -5.5 && p.z > -7.2, `${p.z}`); assert(Math.abs(p.x) < 0.1, '방향은 준비할 때 정해진다');
});
test('방벽: 0.4초 뒤부터 양쪽 총알을 막고, 부서지거나 7초가 지나면 사라진다', () => {
  for (const yaw of [0, 0.8, 2.5, -1.9]) {
    const solids = solidsOf([floor]), p = createPlayer({ x: 3, y: 0, z: 2, yaw }), b = createBarrier(p, solids, 1, true); solids.barriers = [b];
    const f = [-Math.sin(yaw), 0, -Math.cos(yaw)], foe = { x: 3 + f[0] * 10, y: 0, z: 2 + f[2] * 10, h: 1.8, hp: 100 };
    const go = () => trace([3, 1.2, 2], f, [foe], solids), back = () => trace([foe.x, 1.2, foe.z], f.map((v) => -v), [{ ...p, hp: 100 }], solids);
    assert.equal(go().target, foe); b.age = 0.5; assert.equal(go().barrier, b); assert(Math.abs(go().dist - 1.8) < 0.1); assert.equal(back().barrier, b); assert(go().normal[0] * f[0] + go().normal[2] * f[2] < -0.99);
    const side = [f[2], 0, -f[0]]; assert.equal(trace([3 + side[0] * 2.7, 1.2, 2 + side[2] * 2.7], f, [], solids).barrier, null);
    b.hp = 0; assert.equal(go().target, foe); b.hp = 9; b.age = 7.1; assert.equal(go().target, foe);
  }
});
test('라운드: 준비, 싸움, 결과를 거쳐 5번 먼저 이기면 끝나고, 동시에 쓰러지면 다시 한다', () => {
  const m = createMatch(), on = { ready: [true, true], dead: [false, false], again: [false, false] };
  const run = (sec, o = {}) => { const out = []; for (let t = 0; t < sec; t += DT) { const e = stepMatch(m, DT, { ...on, ...o }); if (e) out.push(e); } return out; };
  assert.deepEqual(run(1, { ready: [true, false] }), []); assert.deepEqual(run(1), ['prep']); assert.deepEqual(run(M.prep), ['fight']);
  assert.deepEqual(run(1, { dead: [true, true] }), ['end']); assert.deepEqual(m.score, [0, 0]); assert.equal(m.winner, -1);
  for (let i = 1; i <= 5; i++) { run(M.end + M.prep + 0.2); assert.equal(m.ph, 'fight'); run(0.5, { dead: [false, true] }); assert.deepEqual(m.score, [i, 0]); }
  assert.deepEqual(run(M.end + 1), ['over']); assert.deepEqual(run(3, { again: [true, false] }), []); assert.deepEqual(run(1, { again: [true, true] }), ['prep']); assert.deepEqual(m.score, [0, 0]);
});
test('손님은 순서가 뒤바뀐 옛 라운드 소식과 이상한 값을 버린다', () => {
  const h = createMatch(), g = createMatch(); Object.assign(h, { ph: 'prep', q: 1, round: 1, t: 8 }); const old = packMatch(h); assert(receiveMatch(g, old));
  Object.assign(h, { ph: 'fight', q: 2 }); assert(receiveMatch(g, packMatch(h))); assert(!receiveMatch(g, old)); assert.equal(g.ph, 'fight'); assert(!receiveMatch(g, { ...packMatch(h), q: 9, s: [99, 0] })); assert.equal(g.q, 2);
});
test('구역은 40초부터 좁아져 115초에 사라진다', () => {
  assert.equal(zoneRadius(39, 30), 30); assert(zoneRadius(60, 30) < 30 && zoneRadius(60, 30) > M.small); assert.equal(Math.round(zoneRadius(80, 30)), M.small); assert.equal(zoneRadius(120, 30), 0);
});
test('강화 셀은 중앙에 하나만 나오고, 보호막 150은 저절로 다시 차지 않는다', () => {
  const f = createField(); let n = 0; for (let t = 0; t < 60; t += 0.1) n += stepCore(f, { x: 0, y: 1, z: 0 }, 25, 35, 0.1); assert.equal(n, 1);
  f.list.length = 0; for (let t = 0; t < 34; t += 0.1) n += stepCore(f, { x: 0, y: 1, z: 0 }, 25, 35, 0.1); assert.equal(n, 1);
  for (let i = 0; i < 200; i++) { const q = createField(); stepField(q, [{ x: 1, y: 0, z: 1 }], 4); assert(q.list.every((e) => e.kind !== 'core')); }
  const v = createVitals(); v.shield = 150; damage(v, 20); for (let i = 0; i < 2000; i++) stepVitals(v, 0.01); assert.equal(v.shield, 130);
  v.hp = 0; for (let i = 0; i < 1000; i++) assert(!stepVitals(v, 0.01, false)); assert.equal(v.hp, 0);
});
for (const [id, m] of Object.entries(MAPS)) test(`${id}: 점프대로 3m 넘게 뜨고, 강화 셀 자리에 설 수 있다`, () => {
  for (const q of m.pads) { const p = createPlayer({ ...q, yaw: 0 }); assert(!blocked(m.solids, q.x, q.y + 0.01, q.z, P.stand)); let top = 0; for (let i = 0; i < 100; i++) { stepPlayer(p, { fwd: 0, side: 0 }, m.solids); top = Math.max(top, p.y); } assert(top - q.y > 3, `${top}`); }
  assert(!blocked(m.solids, 0, m.core + 0.01, 0, P.stand)); assert(blocked(m.solids, 0, m.core - 0.05, 0, 1));
});
test('상대의 영웅, 스킬, 회복 종류가 전해지고 이상한 값은 무시한다', () => {
  const p = createPlayer({ x: 0, y: 0, z: 0, yaw: 0 }), v = createVitals(), r = createRemote(); v.shield = 150;
  assert(receiveState(r, JSON.parse(JSON.stringify(packState(1, 0, p, v, 1, 0, true, 'bandage', 'smg', { hero: 'rush', round: 3, phase: 'wind', anchor: [1, 2, 3], again: true }))), 0)); moveRemote(r, 500, 0.01);
  assert.equal(r.hero, 'rush'); assert.equal(r.shield, 150); assert.equal(r.using, 'bandage'); assert(r.wind && !r.go && r.again); assert.deepEqual(r.anchor, [1, 2, 3]); assert.equal(r.round, 3);
  assert(receiveState(r, { ...packState(2, 5, p, v, 1, 0, true, null, 'smg', {}), h: '__proto__', a: ['x', 1, 2] }, 5)); assert.equal(r.hero, 'rush'); assert.equal(r.anchor, null);
});
