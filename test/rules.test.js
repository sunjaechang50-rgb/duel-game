import test from 'node:test';
import assert from 'node:assert/strict';
import { DT, P, canSlide, blocked, createPlayer, eyeY, solidsOf, stepPlayer } from '../src/physics.js';
import { HEROES, SKILLS, casting, cloaked, createSkill, createWall, inIce, startSkill, stepSkill, wallSpot } from '../src/skills.js';
import { M, contested, createMatch, holder, outside, packMatch, receiveMatch, stepMatch, zoneRadius } from '../src/match.js';
import { castHook, createTargets, pullTarget, shoveTarget, stepTarget, stepBullet, trace } from '../src/combat.js';
import { MAPS } from '../src/maps.js';
import { WEAPONS } from '../src/weapons.js';
import { THROWS, blastDamage, createThrown, stepThrown } from '../src/throwables.js';
import { createBag, createField, stepCore, stepField } from '../src/items.js';
import { V, createVitals, damage, stepVitals } from '../src/vitals.js';
import { createRemote, packState, receiveState, moveRemote } from '../src/remote.js';

const floor = { x: 0, z: 0, y: -1, h: 1, w: 80, d: 80 };
const use = (s, p, solids, sec, cutAt = Infinity) => { const ev = []; for (let t = 0; t < sec; t += DT) { const r = stepSkill(s, p, DT, t >= cutAt); if (r.event) ev.push([r.event, t]); stepPlayer(p, { fwd: 0, side: 0, scale: r.scale, force: r.force, rope: r.rope }, solids, DT); } return ev; };

test('영웅 6명마다 무장이 둘이고, 한 영웅의 두 무장은 주 무기가 다르다', () => {
  const all = Object.values(HEROES).flatMap((h) => { assert.equal(h.loads.length, 2); assert(SKILLS[h.skill]); return h.loads; });
  for (const l of all) { assert.equal(WEAPONS[l.primary].slot, 0); assert.equal(WEAPONS[l.secondary].slot, 1); assert(THROWS[l.throwable]); }
  assert.equal(all.length, 12); assert.equal(new Set(all.map((l) => l.primary)).size, 6); for (const h of Object.values(HEROES)) assert.notEqual(h.loads[0].primary, h.loads[1].primary);
});
test('와이어: 지붕 끝에 걸면 3m 위로 올라가고, 맞으면 끊기며, 너무 멀면 못 건다', () => {
  const solids = solidsOf([floor, { x: 0, z: -14, y: 0, w: 8, d: 6, h: 5 }]);
  const cast = () => { const p = createPlayer({ x: 0, y: 0, z: 0, yaw: 0 }); p.pitch = Math.atan2(4.7 - 1.62, 11); return p; };
  const p = cast(), s = createSkill('wire'); assert.equal(startSkill(s, p, [p.x, eyeY(p), p.z], solids), 'ok'); assert.equal(startSkill(s, p, [0, 1.6, 0], solids), 'busy');
  let top = 0; for (let t = 0; t < 2.5; t += DT) { const r = stepSkill(s, p, DT); stepPlayer(p, { fwd: 1, side: 0, force: r.force, rope: r.rope }, solids, DT); top = Math.max(top, p.y); assert(!blocked(solids, p.x, p.y + 1e-6, p.z, p.h - 2e-6)); }
  assert(top >= 5, `높이 ${top}`); assert.equal(startSkill(s, p, [0, 1.6, 0], solids), 'cd');
  const q = cast(), c = createSkill('wire'); startSkill(c, q, [q.x, eyeY(q), q.z], solids); const ev = use(c, q, solids, 1, 0.4); assert(ev.some(([e, t]) => e === 'end' && t < 0.45)); assert(q.y < 4);
  const far = cast(); far.yaw = Math.PI; far.pitch = 0.3; assert.equal(startSkill(createSkill('wire'), far, [0, 1.6, 0], solids), 'far');
});
test('돌진: 준비 시간 동안은 거의 못 움직이고, 그 뒤 약 5m를 간다', () => {
  const solids = solidsOf([floor]), p = createPlayer({ x: 0, y: 0, z: 0, yaw: 0 }), s = createSkill('dash'); startSkill(s, p, [0, 1.6, 0], solids);
  use(s, p, solids, 0.16); assert(Math.abs(p.z) < 0.2); p.yaw = 1.5; use(s, p, solids, 0.8);
  assert(p.z < -4.6 && p.z > -6.2, `${p.z}`); assert(Math.abs(p.x) < 0.1, '방향은 준비할 때 정해진다');
});
test('얼음 장벽: 양쪽 총알을 막고, 맞은 기둥만 부서지며, 7초가 지나면 사라진다', () => {
  for (const yaw of [0, 0.8, 2.5, -1.9]) {
    const solids = solidsOf([floor]), p = createPlayer({ x: 3, y: 0, z: 2, yaw }), wall = createWall(wallSpot(p, solids, 8), solids, true), b = wall[2]; solids.barriers = wall; assert.equal(wall.length, 5);
    const f = [-Math.sin(yaw), 0, -Math.cos(yaw)], foe = { x: 3 + f[0] * 10, y: 0, z: 2 + f[2] * 10, h: 1.8, hp: 100 }, age = (t) => wall.forEach((q) => { q.age = t; });
    const go = () => trace([3, 1.2, 2], f, [foe], solids), back = () => trace([foe.x, 1.2, foe.z], f.map((v) => -v), [{ ...p, hp: 100 }], solids);
    assert.equal(go().target, foe); age(0.2); assert.equal(go().barrier, b); assert(Math.abs(go().dist - 1.8) < 0.1); assert.equal(back().barrier, b); assert(go().normal[0] * f[0] + go().normal[2] * f[2] < -0.99);
    // 걸어서 못 지나가고, 비스듬히 밀어도 얼음 속에 들어가지 않는다
    const walk = (sec, dir) => { const q = createPlayer({ x: 3, y: 0, z: 2, yaw: yaw + dir }); for (let t = 0; t < sec; t += DT) { stepPlayer(q, { fwd: 1, side: 0 }, solids); assert(!inIce(solids, [q.x, q.y + 0.9, q.z], P.half - 0.02)); } return (q.x - 3) * f[0] + (q.z - 2) * f[2]; };
    assert(walk(1.5, 0) < 1.5); walk(1.2, 0.7); walk(1.2, -0.5);
    b.hp = 0; assert.equal(go().target, foe); assert(walk(1.5, 0) > 6, '부서진 틈으로 지나간다'); b.hp = 9; age(7.1); assert.equal(go().target, foe);
  }
});
test('얼음 장벽: 투척물을 막고, 얼음 위에 설 수 있으며, 솟아나는 자리에 있던 사람은 밀려난다', () => {
  const solids = solidsOf([floor]), p = createPlayer({ x: 0, y: 0, z: 0, yaw: 0 }), wall = createWall(wallSpot(p, solids, 8), solids, true); solids.barriers = wall; wall.forEach((b) => { b.age = 1; });
  const g = createThrown('smoke', [0, 1.5, 0], 0, 0, true); for (let i = 0; i < 100; i++) stepThrown(g, solids, DT); assert(g.p[2] > -1.8, `${g.p}`);
  const top = createPlayer({ x: 0, y: 4, z: -2.2, yaw: 0 }); for (let i = 0; i < 120; i++) stepPlayer(top, { fwd: 0, side: 0 }, solids); assert.equal(top.y, SKILLS.wall.h); assert(top.grounded);
  const mid = createPlayer({ x: 0.3, y: 0, z: -2.4, yaw: 0 }); stepPlayer(mid, { fwd: 0, side: 0 }, solids); assert(!inIce(solids, [mid.x, 0.9, mid.z], P.half - 0.02)); assert(blastDamage([0, 0.3, -4], { x: 0, y: 0, z: 0, h: 1.8 }, solids) === 0);
});
test('라운드: 준비, 싸움, 결과를 거쳐 3번 먼저 이기면 끝나고, 동시에 쓰러지면 점령전으로 다시 가린다', () => {
  const m = createMatch(), on = { ready: [true, true], dead: [false, false], again: [false, false] };
  const run = (sec, o = {}) => { const out = []; for (let t = 0; t < sec; t += DT) { const e = stepMatch(m, DT, { ...on, ...o }); if (e) out.push(e); } return out; };
  assert.deepEqual(run(1, { ready: [true, false] }), []); assert.deepEqual(run(1), ['prep']); assert.deepEqual(run(M.prep), ['fight']);
  assert.deepEqual(run(1, { dead: [true, true] }), ['end']); assert.deepEqual(m.score, [0, 0]); assert.equal(m.winner, -1);
  run(M.end + 0.1); assert(m.tie && m.ph === 'prep' && m.t <= M.tiePrep); run(M.tiePrep); assert(m.ph === 'fight' && m.el >= M.cap); run(0.5, { dead: [true, true] }); run(M.end + M.tiePrep + 0.2); assert(m.tie); run(0.5, { dead: [false, true] }); assert.deepEqual(m.score, [1, 0]); m.score = [0, 0]; m.ph = 'end'; m.t = 0; m.winner = 0;
  run(M.prep + 0.1); assert(!m.tie && m.el < 1);  m.ph = 'end'; m.t = M.end; m.winner = 0;
  for (let i = 1; i <= M.win; i++) { run(M.end + M.prep + 0.2); assert.equal(m.ph, 'fight'); run(0.5, { dead: [false, true] }); assert.deepEqual(m.score, [i, 0]); }
  assert.deepEqual(run(M.end + 1), ['over']); assert.deepEqual(run(3, { again: [true, false] }), []); assert.deepEqual(run(1, { again: [true, true] }), ['prep']); assert.deepEqual(m.score, [0, 0]);
});
test('손님은 순서가 뒤바뀐 옛 라운드 소식과 이상한 값을 버린다', () => {
  const h = createMatch(), g = createMatch(); Object.assign(h, { ph: 'prep', q: 1, round: 1, t: 8 }); const old = packMatch(h); assert(receiveMatch(g, old));
  Object.assign(h, { ph: 'fight', q: 2 }); assert(receiveMatch(g, packMatch(h))); assert(!receiveMatch(g, old)); assert.equal(g.ph, 'fight'); assert(!receiveMatch(g, { ...packMatch(h), q: 9, s: [99, 0] })); assert.equal(g.q, 2);
});
test('구역은 40초부터 좁아지고, 추가 시간에는 점령 구역까지만 좁아진다', () => {
  assert.equal(zoneRadius(39, 30), 30); assert(zoneRadius(60, 30) < 30 && zoneRadius(60, 30) > M.small); assert.equal(Math.round(zoneRadius(80, 30)), M.small); assert.equal(zoneRadius(M.end0, 30), M.small); assert.equal(zoneRadius(200, 30), M.point);
});
test('강화 셀은 중앙에 하나만 나오고, 늘어난 보호막은 저절로 다시 차지 않는다', () => {
  const f = createField(); let n = 0; for (let t = 0; t < 60; t += 0.1) n += stepCore(f, { x: 0, y: 1, z: 0 }, 25, 35, 0.1); assert.equal(n, 1);
  f.list.length = 0; for (let t = 0; t < 34; t += 0.1) n += stepCore(f, { x: 0, y: 1, z: 0 }, 25, 35, 0.1); assert.equal(n, 1);
  for (let i = 0; i < 200; i++) { const q = createField(); stepField(q, [{ x: 1, y: 0, z: 1 }], 4); assert(q.list.every((e) => e.kind !== 'core')); }
  const v = createVitals(); v.shield = V.over; damage(v, 20); for (let i = 0; i < 2000; i++) stepVitals(v, 0.01); assert.equal(v.shield, V.over - 20);
  v.hp = 0; for (let i = 0; i < 1000; i++) assert(!stepVitals(v, 0.01, false)); assert.equal(v.hp, 0);
});
for (const [id, m] of Object.entries(MAPS)) test(`${id}: 점프대로 3m 넘게 뜨고, 강화 셀 자리에 설 수 있다`, () => {
  for (const q of m.pads) { const p = createPlayer({ ...q, yaw: 0 }); assert(!blocked(m.solids, q.x, q.y + 0.01, q.z, P.stand)); let top = 0; for (let i = 0; i < 100; i++) { stepPlayer(p, { fwd: 0, side: 0 }, m.solids); top = Math.max(top, p.y); } assert(top - q.y > 3, `${top}`); }
  assert(!blocked(m.solids, 0, m.core + 0.01, 0, P.stand)); assert(blocked(m.solids, 0, m.core - 0.05, 0, 1));
});
test('상대의 영웅, 스킬, 회복 종류가 전해지고 이상한 값은 무시한다', () => {
  const p = createPlayer({ x: 0, y: 0, z: 0, yaw: 0 }), v = createVitals(), r = createRemote(); v.shield = V.over;
  assert(receiveState(r, JSON.parse(JSON.stringify(packState(1, 0, p, v, 1, 0, true, 'bandage', 'smg', { hero: 'rush', round: 3, phase: 'wind', anchor: [1, 2, 3], again: true }))), 0)); moveRemote(r, 500, 0.01);
  assert.equal(r.hero, 'rush'); assert.equal(r.shield, V.over); assert.equal(r.using, 'bandage'); assert(r.wind && !r.go && r.again); assert.deepEqual(r.anchor, [1, 2, 3]); assert.equal(r.round, 3);
  assert(receiveState(r, { ...packState(2, 5, p, v, 1, 0, true, null, 'smg', {}), h: '__proto__', a: ['x', 1, 2] }, 5)); assert.equal(r.hero, 'rush'); assert.equal(r.anchor, null);
});
test('와이어: 옆으로 달리다 걸면 휘어서 날아가고, 놓으면 속도가 이어진다', () => {
  const solids = solidsOf([{ ...floor, w: 200, d: 200 }, { x: 0, z: -20, y: 0, w: 6, d: 2, h: 12 }]);
  const fly = (vx, cutAt) => { const p = createPlayer({ x: 0, y: 0, z: 0, yaw: 0 }); p.vx = vx; p.pitch = Math.atan2(8 - 1.62, 19); const s = createSkill('wire'), at = []; startSkill(s, p, [0, eyeY(p), 0], solids); let out = null;
    for (let t = 0; t < 2.4; t += DT) { const v = [p.vx, p.vz], r = stepSkill(s, p, DT, t > cutAt); if (r.event === 'end') out = [v, [p.vx, p.vz]]; stepPlayer(p, { fwd: 0, side: vx ? 1 : 0, rope: r.rope }, solids, DT); at.push([p.x, p.z]); } return { at, out, p }; };
  const straight = fly(0, 9), swing = fly(7.5, 9), let1 = fly(7.5, 0.7);
  assert(Math.max(...straight.at.map((q) => Math.abs(q[0]))) < 0.1);
  const far = Math.max(...swing.at.map((q) => q[0])), last = swing.at.at(-1); assert(far > 5, `${far}`); assert(last[0] < far - 1 && last[1] < -20, `${last}`);      // 옆으로 나갔다가 기둥을 돌아 되돌아온다
  assert.deepEqual(let1.out[0], let1.out[1]); assert(Math.hypot(...let1.out[1]) > 10);
});

test('막판 점령전: 혼자 8초 지키면 이기고, 둘 다 있으면 멈추고, 시간이 끝나면 더 지킨 쪽이 이긴다. 비기는 일이 없다', () => {
  const IN = { x: 1, z: 1 }, OUT = { x: 9, z: 0 }, fresh = (el) => Object.assign(createMatch(), { ph: 'fight', round: 1, q: 5, el });
  const go = (m, sec, at, life = [100, 100]) => { for (let t = 0; t < sec; t += DT) if (stepMatch(m, DT, { ready: [true, true], dead: [false, false], again: [false, false], at, life })) return true; return false; };
  let m = fresh(M.cap - 5); assert(!go(m, 4.9, [IN, OUT])); assert.deepEqual(m.cap, [0, 0]);
  m = fresh(M.cap); assert(!go(m, 5, [IN, OUT])); assert.equal(holder(m), 0); assert(!go(m, 5, [IN, IN])); assert(contested(m) && Math.abs(m.cap[0] - 5) < 0.05); assert(!go(m, 7, [OUT, IN])); assert(go(m, 1.1, [OUT, IN])); assert.equal(m.winner, 1); assert.equal(m.by, 'cap'); assert.deepEqual(m.score, [0, 1]);
  m = fresh(M.cap); go(m, 3, [IN, OUT]); go(m, 2, [OUT, IN]); assert(go(m, 30, [OUT, OUT])); assert.equal(m.by, 'time'); assert.equal(m.winner, 0); assert(m.el < M.end0 + 0.1);
  m = fresh(M.cap); assert(!go(m, 40, [IN, IN])); assert(go(m, 1.1, [OUT, IN])); assert.equal(m.winner, 1); assert.equal(m.by, 'time');
  m = fresh(M.cap); assert(go(m, 61, [IN, IN], [90, 120])); assert.equal(m.winner, 1); assert.equal(m.by, 'life');
  const g = createMatch(); m = fresh(M.cap); go(m, 2, [IN, OUT]); assert(receiveMatch(g, JSON.parse(JSON.stringify(packMatch(m))))); assert.equal(holder(g), 0); assert(Math.abs(g.cap[0] - 2) < 0.05); receiveMatch(g, { ...packMatch(m), c: [99, 'a'], i: 9 }); assert.deepEqual(g.cap, [0, 0]); assert.equal(g.inside, 0);
  assert(outside(fresh(M.cap + 1), OUT, 30) && !outside({ ...fresh(M.cap + 1), tie: true }, OUT, 30) && outside({ ...fresh(M.cap + 7), tie: true }, OUT, 30));
});

test('은신: 3.5초 동안 이어지고, 드러나면 바로 풀리며, 16초 뒤에 다시 쓴다', () => {
  const p = createPlayer({ x: 0, y: 0, z: 0, yaw: 0 }), s = createSkill('cloak'); let on = 0; startSkill(s, p, [0, 1.6, 0], []); assert(!cloaked(s) && casting(s));
  for (let t = 0; t < 5; t += DT) { stepSkill(s, p, DT); if (cloaked(s)) on += DT; } assert(Math.abs(on - 3.5) < 0.05, `${on}`); assert.equal(startSkill(s, p, [0, 1.6, 0], []), 'cd');
  s.cd = 0; startSkill(s, p, [0, 1.6, 0], []); for (let t = 0; t < 1; t += DT) stepSkill(s, p, DT); assert(cloaked(s)); stepSkill(s, p, DT, true); assert(!cloaked(s) && s.cd > 14);
});
test('갈고리: 12m 안의 상대를 조금 빗나가도 잡지만, 벽과 얼음 뒤, 너무 먼 상대는 못 잡는다', () => {
  const k = SKILLS.hook, open = solidsOf([floor]), foe = (x, z) => ({ x, y: 0, z, h: 1.8, hp: 100 }), hit = (q, solids = open) => castHook([0, 1.6, 0], 0, 0, [q], solids, k).target;
  assert(hit(foe(0, -11))); assert(hit(foe(0.4, -8))); assert(!hit(foe(0.9, -8))); assert(!hit(foe(0, -13))); assert(!hit(foe(0, 5)));
  assert(!hit(foe(0, -8), solidsOf([floor, { x: 0, z: -4, y: 0, w: 4, d: 0.5, h: 3 }])));
  const iced = solidsOf([floor]), wall = createWall(wallSpot(createPlayer({ x: 0, y: 0, z: 0, yaw: 0 }), iced, 8), iced, true); for (const b of wall) b.age = 1; iced.barriers = wall; assert(!hit(foe(0, -8), iced));
});
test('투척물은 멀리와 가까이가 다르고, 세열은 넓고 약하며, 셀은 3개로 시작한다', () => {
  const solids = solidsOf([floor]), land = (near) => { const g = createThrown('smoke', [0, 1.6, 0], 0, 0, true, near); while (!stepThrown(g, solids, DT)); return -g.p[2]; };
  assert(land(false) > land(true) * 1.6, `${land(false)} ${land(true)}`); assert(land(true) > 2 && land(true) < 9);
  const d = (z) => blastDamage([0, 0.1, z], { x: 0, y: 0, z: 0, h: 1.8 }, solids); assert(d(-0.3) <= 95 && d(-0.3) > 80); assert(d(-8) > 0); assert.equal(createBag().cell, 3); assert.equal(createBag().bandage, 2);
});
test('저격 총알은 날아가서, 30m 거리에서는 0.1초 넘게 걸린다', () => {
  assert.deepEqual(Object.values(WEAPONS).filter((w) => w.flies).map((w) => w.id), ['sniper']); const solids = solidsOf([floor]), b = { p: [0, 1.4, 0], v: [0, 0, -WEAPONS.sniper.speed], dist: 0 }; let t = 0, r = null;
  while (!r && t < 1) { t += DT; r = stepBullet(b, [{ x: 0, y: 0, z: -30, h: 1.8, hp: 100 }], solids, DT); } assert(r?.target && t > 0.1 && t < 0.25, `${t}`);
});

test('돌진: 위를 보고 쓰면 위로도 솟고, 아래나 앞을 보면 땅을 따라간다', () => {
  const run = (pitch) => { const solids = solidsOf([floor]), p = createPlayer({ x: 0, y: 0, z: 0, yaw: 0 }), s = createSkill('dash'); p.pitch = pitch; startSkill(s, p, [0, 1.6, 0], solids); let top = 0; for (let t = 0; t < 1.2; t += DT) { const r = stepSkill(s, p, DT); stepPlayer(p, { fwd: 0, side: 0, scale: r.scale, force: r.force }, solids, DT); top = Math.max(top, p.y); } return [top, -p.z]; };
  const up = run(1.2), flat = run(0), down = run(-0.8); assert(up[0] > 3.5 && up[0] < 5.2, `${up}`); assert(up[1] > 2); assert.equal(flat[0], 0); assert.equal(down[0], 0); assert(flat[1] > 4.6);
});
test('얼음 코팅: 보호막보다 먼저 깎이고, 40이 다 깎이면 깨지며, 쿨타임은 덮인 순간부터 25초다', () => {
  const v = createVitals(); v.ice = 40; let r = damage(v, 30); assert.deepEqual([v.ice, v.shield, r.shattered], [10, 75, false]); r = damage(v, 30); assert.deepEqual([v.ice, v.shield, r.shattered, r.toShield], [0, 55, true, 20]); assert(!damage(v, 5).shattered);
  const p = createPlayer({ x: 0, y: 0, z: 0, yaw: 0 }), s = createSkill('coat'); startSkill(s, p, [0, 1.6, 0], []); let on = 0, cd = 0; for (let t = 0; t < 8; t += DT) { const e = stepSkill(s, p, DT); if (e.event === 'go') cd = s.cd; if (s.phase === 'go') on += DT; assert(!(s.phase === 'go' && casting(s))); }
  assert.equal(cd, 25); assert(Math.abs(on - 6) < 0.05);
});
test('방향을 틀며 이어 뛰어도 달리기의 1.3배를 넘지 않고, 앞으로만 뛰면 빨라지지 않는다', () => {
  const s = solidsOf([{ x: 0, y: -1, z: 0, w: 4000, h: 1, d: 4000 }]);
  for (const a of [0, 50, 65, 80]) { const p = createPlayer({ x: 0, y: 0, z: 0, yaw: 0 }); let side = 1, top = 0;
    for (let t = 0; t < 9; t += DT) { const jump = t > 1 && p.grounded; if (jump) side = -side; if (!p.grounded && a) p.yaw = Math.atan2(-p.vx, -p.vz) - side * ((a * Math.PI) / 180 - Math.PI / 4); stepPlayer(p, { fwd: 1, side: !p.grounded && a ? side : 0, jump }, s); top = Math.max(top, Math.hypot(p.vx, p.vz)); }
    assert(top <= (a ? P.hop + 0.01 : P.run + 0.01), `${a} ${top}`); }
});
test('달릴 때만 슬라이딩할 수 있고, 걸을 때는 앉기가 된다', () => {
  const s = solidsOf([floor]), go = (k) => { const p = createPlayer({ x: 0, y: 0, z: 15, yaw: 0 }); for (let t = 0; t < 1; t += DT) stepPlayer(p, { fwd: k, side: 0 }, s); const can = canSlide(p); stepPlayer(p, { fwd: k, side: 0, low: true, lowPress: true }, s); assert.equal(p.sliding, can); return can; };
  assert(go(1)); assert(!go(0.6));
});
test('과녁은 밀리고 끌려오며, 벽에 막히고, 잠시 뒤 제자리로 돌아간다', () => {
  const s = solidsOf([floor, { x: 0, z: -3, y: 0, w: 6, d: 0.5, h: 3 }]), [t] = createTargets([{ x: 0, y: 0, z: 0 }]), run = (sec) => { let far = 0; for (let i = 0; i < sec / DT; i++) { stepTarget(t, DT, s); far = Math.max(far, Math.hypot(t.x, t.z)); assert(!blocked(s, t.x, t.y + 0.05, t.z, 1.7)); } return far; };
  shoveTarget(t, 0, 8.5, 3.6); t.stun = 0.6; const far = run(1); assert(far > 1.5 && t.z < -1.5 && t.z > -2.4, `${t.z}`); run(4); assert.deepEqual([t.x, t.y, t.z], [0, 0, 0]);
  t.stun = 1; pullTarget(t, { x: 0, z: 10 }, SKILLS.hook); run(0.4); assert(t.z > 3.5 && t.z < 4.6, `${t.z}`); run(5); assert.equal(t.z, 0);
});

test('점프대: 가던 쪽으로 관성이 크게 붙어 멀리 날고, 이어 뛰어도 곧 평소 속도로 돌아온다', () => {
  const box = { x: 0, y: -1, z: 0, w: 4000, h: 1, d: 4000 }, go = (pad, hop) => { const s = solidsOf([box]); s.pads = pad ? [{ x: 0, y: 0, z: -8 }] : []; const p = createPlayer({ x: 0, y: 0, z: 0, yaw: 0 }); let at = null, land = null, late = 0;
    for (let t = 0; t < 7; t += DT) { stepPlayer(p, { fwd: 1, side: 0, jump: hop && at !== null && p.grounded }, s); if (p.padded) at = [t, p.z, Math.hypot(p.vx, p.vz)]; if (at && land === null && t > at[0] + 0.2 && p.grounded) land = at[1] - p.z; if (at && t > at[0] + 2.2) late = Math.max(late, Math.hypot(p.vx, p.vz)); } return { at, land, late }; };
  const a = go(true, false), b = go(true, true); assert(Math.abs(a.at[2] - 12) < 0.05, `${a.at}`); assert(a.land > 11.5 && a.land < 14, `${a.land}`); assert(a.late <= P.run + 0.01, `${a.late}`); assert(b.late <= P.hop + 0.01, `${b.late}`);
  const s = solidsOf([box]); s.pads = [{ x: 0, y: 0, z: 0 }]; const p = createPlayer({ x: 0, y: 0, z: 0, yaw: 0 }); for (let i = 0; i < 60; i++) stepPlayer(p, { fwd: 0, side: 0 }, s); assert.equal(Math.hypot(p.vx, p.vz), 0);
});
