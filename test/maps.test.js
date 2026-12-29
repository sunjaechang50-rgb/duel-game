import test from 'node:test';
import assert from 'node:assert/strict';
import { MAPS } from '../src/maps.js';
import { DT, P, blocked, createPlayer, rayWorld, stepPlayer } from '../src/physics.js';
import { createTargets, stepTarget } from '../src/combat.js';
import { THROWS, createThrown, stepThrown } from '../src/throwables.js';
for (const [id, m] of Object.entries(MAPS)) {
  const inside = (x, z) => (m.ring ? Math.hypot(x, z) < m.ring : blocked(m.solids, x, -0.5, z, 0.4));
  test(`${id}: 시작 지점, 아이템, 과녁 자리가 비어 있고 바닥이 있다`, () => {
    const ok = (x, y, z, what) => { assert(inside(x, z), `${what} 밖`); assert(!blocked(m.solids, x, y + 0.01, z, P.stand), `${what} 겹침 ${x},${y},${z}`); assert(blocked(m.solids, x, y - 0.05, z, 1), `${what} 공중 ${x},${y},${z}`); };
    m.spawns.forEach((s) => ok(s.x, s.y, s.z, '시작'));
    m.items.forEach((s, i) => { ok(s.x, s.y, s.z, `아이템${i}`); ok(-s.x, s.y, -s.z, `아이템${i}'`); });
    for (const t of createTargets(m.targets)) for (let i = 0; i < 700; i++) { stepTarget(t, 0.03); ok(t.x, t.y, t.z, `과녁${t.id}`); }
  });
  test(`${id}: 시작 지점끼리 서로 보이지 않는다`, () => {
    const h = rayWorld([m.spawns[0].x, 1.6, m.spawns[0].z], [0, 0, -1], m.solids); assert(h.t < m.spawns[0].z * 2);
  });
  test(`${id}: 무작위로 뛰고 벽을 타도 끼거나 나가지 않는다`, () => {
    let seed = 11; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    let top = 0; const seen = new Set();
    for (let k = 0; k < 24; k++) {
      const p = createPlayer(m.spawns[k % 2]); let i = {};
      for (let n = 0; n < 5000; n++) {
        if (n % 40 === 0) { p.yaw += (r() - 0.5) * 2; i = { fwd: r() < 0.9 ? 1 : -1, side: Math.round(r() * 2 - 1), low: r() < 0.2 }; }
        stepPlayer(p, { ...i, jump: r() < 0.03, lowPress: i.low && n % 40 === 0 }, m.solids);
        assert(inside(p.x, p.z) && p.y > -0.01, `밖 ${p.x},${p.y},${p.z}`);
        assert(!blocked(m.solids, p.x, p.y + 1e-6, p.z, p.h - 2e-6), `끼임 ${p.x},${p.y},${p.z}`);
        top = Math.max(top, p.y); seen.add(`${Math.round(p.x / 6)},${Math.round(p.z / 6)}`);
      }
    }
    assert(top < 12, `너무 높이 ${top}`); assert(seen.size > 15, `갈 수 있는 곳 ${seen.size}`);
  });
  test(`${id}: 투척물이 맵 안에 남는다`, () => {
    for (let a = 0; a < 40; a++) { const s = m.spawns[a % 2], g = createThrown(Object.keys(THROWS)[a % 5], [s.x, 1.6, s.z], a * 0.4, 0.3, true); let n = 0; while (!stepThrown(g, m.solids, DT)) assert(n++ < 500); assert(inside(g.p[0], g.p[2]) && g.p[1] > 0, `${g.p}`); }
  });
}
test('벽 타기: 3m 벽은 오르고 5m 벽은 못 오른다. 조준 중에는 타지 않는다', () => {
  const go = (h, aim) => { const s = [{ min: [-9, -1, -9], max: [9, 0, 9] }, { min: [-3, 0, -6], max: [3, h, -2] }], p = createPlayer({ x: 0, y: 0, z: 1, yaw: 0 }); for (let i = 0; i < 260; i++) stepPlayer(p, { fwd: 1, side: 0, jump: i === 30, aim }, s); return p; };
  assert(go(3).y >= 3 || go(3).z < -6); assert(go(5).z > -2); assert(go(3, true).z > -2);
});
test('벽 타기: 점프를 눌러야 오르고, 휴대폰 방식은 벽을 보고 밀기만 해도 오르며, 옆으로 스치면 오르지 않는다', () => {
  const s = [{ min: [-9, -1, -9], max: [9, 0, 9] }, { min: [-3, 0, -6], max: [3, 3, -2] }], go = (o, yaw = 0) => { const p = createPlayer({ x: 0, y: 0, z: 0, yaw }); let top = 0; for (let i = 0; i < 200; i++) { stepPlayer(p, { fwd: 1, side: 0, ...o(i) }, s); top = Math.max(top, p.y); } return top; };
  assert.equal(go(() => ({})), 0); assert(go((i) => ({ jump: i === 60 })) >= 3); assert(go(() => ({ auto: true })) >= 3); assert(go(() => ({ auto: true }), 1.3) < 0.1);
});
test('슬라이딩 속도는 달리기보다 살짝만 빠르다', () => {
  const s = [{ min: [-90, -1, -90], max: [90, 0, 90] }], p = createPlayer({ x: 0, y: 0, z: 80, yaw: 0 }); let top = 0;
  for (let i = 0; i < 300; i++) { stepPlayer(p, { fwd: 1, side: 0, low: i >= 100, lowPress: i === 100 }, s); top = Math.max(top, Math.hypot(p.vx, p.vz)); } assert(top > P.run * 1.05 && top <= P.run * 1.2 + 1e-9, `${top}`);
});
