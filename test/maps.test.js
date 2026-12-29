import test from 'node:test';
import assert from 'node:assert/strict';
import { MAPS } from '../src/maps.js';
import { DT, P, RING_TOP, blocked, createPlayer, rayWorld, solidsOf, stepPlayer } from '../src/physics.js';
import { createTargets, stepTarget } from '../src/combat.js';
import { THROWS, createThrown, stepThrown } from '../src/throwables.js';
for (const [id, m] of Object.entries(MAPS)) {
  const inside = (x, z) => (m.ring ? Math.hypot(x, z) < m.rim : m.boxes.some((b) => (b.y < 0 || b.edge) && Math.abs(x - b.x) <= b.w / 2 && Math.abs(z - b.z) <= b.d / 2));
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

test('콜로세움: 둥근 벽 위 앞길에 올라서고 걸을 수 있으며, 그 바깥으로는 못 나간다. 아래에서는 벽이 그대로 막는다', () => {
  const s = MAPS.colosseum.solids, p = createPlayer({ x: 17, y: 4.6, z: 0, yaw: -Math.PI / 2 });
  for (let i = 0; i < 240; i++) stepPlayer(p, { fwd: 1, side: 0 }, s); assert.equal(p.y, RING_TOP); assert(p.grounded && Math.hypot(p.x, p.z) > 19.5 && Math.hypot(p.x, p.z) < 20.6, `${p.x}`);
  assert(blocked(s, 19, 3, 0, 1) && !blocked(s, 19, 4, 0, P.stand) && blocked(s, 21, 4, 0, 1));
  const down = rayWorld([19, 5.6, 0], [0, -1, 0], s); assert(Math.abs(down.t - 1.6) < 1e-9);
  assert(Math.abs(rayWorld([0, 5, 0], [1, 0, 0], s).t - 20.6) < 1e-9);
  for (let i = 0; i < 360; i++) { p.yaw = Math.PI / 2; stepPlayer(p, { fwd: 1, side: 0 }, s); if (p.x < 17) break; } assert(p.x < 17.1);
});
test('맵 안의 지붕과 벽 위는 모두 설 수 있다. 막힌 곳은 가장 바깥 면뿐이다', () => {
  for (const [id, m] of Object.entries(MAPS)) for (const b of m.boxes) {
    if (b.y < 0 || b.edge === 'sheer' || b.w < 0.9 || b.d < 0.9) continue;
    let free = false; for (let i = -4; i <= 4 && !free; i++) for (let j = -4; j <= 4 && !free; j++) free = !blocked(m.solids, b.x + (i / 8) * b.w, b.y + b.h + 0.01, b.z + (j / 8) * b.d, P.stand);
    const covered = m.boxes.some((q) => q !== b && q.y < b.y + b.h + P.stand && q.y + q.h > b.y + b.h && Math.abs(q.x - b.x) < (q.w + b.w) / 2 && Math.abs(q.z - b.z) < (q.d + b.d) / 2);
    assert(free || covered, `${id} ${JSON.stringify(b)}`);
  }
  const s = MAPS.island.solids, p = createPlayer({ x: 18.5, y: 4.6, z: 0, yaw: -Math.PI / 2 }); for (let i = 0; i < 240; i++) stepPlayer(p, { fwd: 1, side: 0, jump: i === 60 }, s); assert.equal(p.y, 4.5); assert(p.x < 19);
});
const F = { x: 0, z: 0, w: 80, d: 80, y: -1, h: 1 }, W = { x: 0, z: -6, w: 40, d: 6, y: 0, h: 3.4 };
const rush = (boxes, input, sec = 3) => { const s = solidsOf([F, ...boxes]), p = createPlayer({ x: 0, y: 0, z: 1, yaw: 0 }); let climbed = 0, best = 0, at = null; for (let i = 0; i < sec / DT; i++) { stepPlayer(p, { fwd: 1, side: 0, ...input(p, i) }, s); climbed += p.climbing; best = Math.max(best, p.y); if (at === null && p.grounded && p.y >= 3.39) at = i * DT; } return { p, climbed, best, at }; };
test('계단은 걷든 뛰든 벽으로 여기지 않는다', () => {
  const st = [...Array.from({ length: 8 }, (_, i) => ({ x: 0, z: -2 - i * 0.6, w: 6, d: 0.6, y: 0, h: 0.4 * (i + 1) })), { x: 0, z: -12, w: 6, d: 9, y: 0, h: 3.2 }];
  for (const jump of [() => false, (p, i) => i === 45, (p) => p.grounded, (p, i) => i % 17 === 0]) for (const auto of [false, true]) { const r = rush(st, (p, i) => ({ jump: jump(p, i), auto })); assert.equal(r.climbed, 0); assert(r.best >= 3.19, `${r.best}`); }
});
test('벽을 오르다 튀어나온 턱이나 좁은 단을 만나도 이어서 끝까지 오른다. 넓은 지붕은 막는다', () => {
  const jump = (p) => ({ jump: p.z < -2 && p.grounded && p.y < 0.05 });
  for (const lip of [{ x: 0, z: -2.85, w: 40, d: 0.3, y: 2, h: 0.3 }, { x: 0, z: -2.75, w: 40, d: 0.5, y: 2.2, h: 0.4 }, { x: 0, z: -2.8, w: 40, d: 0.4, y: 3, h: 0.4 }, { x: 0, z: -5.7, w: 40, d: 6, y: 0, h: 1.8 }]) { const r = rush([W, lip], jump); assert(r.at !== null && r.at < 2.3, JSON.stringify([lip, r.at, r.best])); }
  assert(rush([W, { x: 0, z: -1, w: 40, d: 4, y: 2.2, h: 0.4 }], jump).best < 1);
});
test('벽 타기는 너그럽다: 비스듬히 보거나, 키를 잠깐 놓치거나, 뛰는 때가 달라도 오르고, 달리던 속도를 이어받는다', () => {
  const s = solidsOf([F, W]);
  for (const yaw of [0, 0.5, 1, -1.1]) for (const at of [2.2, 1.2, 0.4]) { const p = createPlayer({ x: 0, y: 0, z: 1, yaw }); let ok = false, jumped = false, n = 0; for (let i = 0; i < 480 && !ok; i++) { const j = !jumped && p.z < -2.62 + at; jumped ||= j; if (p.climbing) n++; stepPlayer(p, { fwd: n > 10 && n < 20 ? 0 : 1, side: 0, jump: j }, s); ok = p.grounded && p.y > 3.39; } assert(ok, `${yaw} ${at}`); if (yaw === 0) assert(Math.hypot(p.vx, p.vz) > 4.5); }
});
