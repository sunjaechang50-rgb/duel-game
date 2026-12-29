import test from 'node:test';
import assert from 'node:assert/strict';
import { solids, spawns, targetSpots } from '../src/map.js';
import { DT, P, blocked, createPlayer, stepPlayer } from '../src/physics.js';
import { createTargets, shoot, stepTarget } from '../src/combat.js';

const go = (p, sec, i = {}) => { let top = p.y; for (let n = 0; n < Math.round(sec / DT); n++) {
  stepPlayer(p, { fwd: 0, side: 0, ...i, jump: i.jump && n === 0, lowPress: i.low && n === 0 }, solids); top = Math.max(top, p.y); } return top; };

test('시작 지점과 과녁 자리가 비어 있고 바닥 위에 있다', () => {
  for (const s of spawns) assert(!blocked(solids, s.x, s.y, s.z, P.stand));
  for (const t of createTargets(targetSpots)) for (let i = 0; i < 1500; i++) {
    stepTarget(t, 0.02);
    assert(!blocked(solids, t.x, t.y + 0.01, t.z, P.stand), `과녁 ${t.id} 겹침 ${t.x},${t.z}`);
    assert(blocked(solids, t.x, t.y - 0.05, t.z, P.stand), `과녁 ${t.id} 공중`);
  }
});
test('달리기 속도와 점프 높이', () => {
  const p = createPlayer({ x: 14, y: 0, z: 26, yaw: 0 });
  go(p, 0.5, { fwd: 1 }); assert(Math.abs(Math.hypot(p.vx, p.vz) - P.run) < 0.01);
  const q = createPlayer(spawns[0]); const top = go(q, 1, { jump: true });
  assert(top > 1.55 && top < 1.75, String(top)); assert(q.grounded);
});
test('슬라이딩은 달리기보다 멀리, 슬라이딩 점프는 더 멀리 간다', () => {
  const run = () => { const p = createPlayer({ x: -11, y: 0, z: 24, yaw: 0 }); go(p, 0.3, { fwd: 1 }); return p; };
  const a = run(), b = run(), c = run(), z = a.z;
  go(a, 0.7, { fwd: 1 }); go(b, 0.7, { fwd: 1, low: true });
  go(c, 0.05, { fwd: 1, low: true }); go(c, 0.65, { fwd: 1, jump: true });
  assert(b.z < a.z - 0.2, `${z - a.z} ${z - b.z}`); assert(c.z < b.z, `${z - b.z} ${z - c.z}`);
  go(b, 1); assert.equal(b.h, P.stand);
});
test('계단을 걸어서 오르고 내려온다', () => {
  const p = createPlayer({ x: 3.0 - 1.5, y: 0, z: 9, yaw: 0 });
  go(p, 0.9, { fwd: 1 }); assert.equal(p.y, 1.5);
  p.yaw = Math.PI; go(p, 0.95, { fwd: 1 }); assert.equal(p.y, 0);
  const q = createPlayer({ x: -16, y: 0, z: 21, yaw: 0 }); go(q, 1.5, { fwd: 1 }); assert.equal(q.y, 2.4);
});
test('무작위로 움직여도 벽에 끼거나 밖으로 나가지 않는다', () => {
  let seed = 7; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 40; k++) {
    const p = createPlayer(spawns[k % 2]); let i = {};
    for (let n = 0; n < 6000; n++) {
      if (n % 25 === 0) { p.yaw += (r() - 0.5) * 2; i = { fwd: r() < 0.8 ? 1 : -1, side: Math.round(r() * 2 - 1), low: r() < 0.3 }; }
      stepPlayer(p, { ...i, jump: r() < 0.03, lowPress: i.low && n % 25 === 0 }, solids);
      assert(Math.abs(p.x) < 18 && Math.abs(p.z) < 28 && p.y >= 0, `밖 ${p.x},${p.y},${p.z}`);
      assert(!blocked(solids, p.x, p.y + 1e-6, p.z, p.h - 2e-6), `끼임 ${p.x},${p.y},${p.z}`);
    }
  }
});
test('총알은 머리와 몸을 구분하고 벽을 뚫지 않는다', () => {
  const t = createTargets([{ x: 14, y: 0, z: 20 }]);
  const at = (y) => shoot([14, 1.62, 26], 0, Math.atan2(y - 1.62, 6), 0, t, solids);
  assert.equal(at(1.6).part, 'head'); assert.equal(at(1.1).part, 'torso'); assert.equal(at(0.5).part, 'leg'); assert.equal(at(2.2).target, null);
  const b = createTargets([{ x: 0, y: 0, z: 16 }]);
  assert.equal(shoot([0, 1.62, 24], 0, 0, 0, b, solids).target, null);
});
