import { punch } from '../src/combat.js';

import { PART, createInjury, createVitals, damage, injure, stepInjury } from '../src/vitals.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { solids } from '../src/map.js';
import { DT, createPlayer, lookDir, shove, solidsOf, stepPlayer } from '../src/physics.js';
import { createTargets, scatter, stepBullet, trace } from '../src/combat.js';
import { WEAPONS, createGun, damageAt, spreadOf, startReload, stepGun } from '../src/weapons.js';
import { THROWS, blastDamage, createThrown, createZone, flashAmount, inZone, smokeBlocks, stepThrown } from '../src/throwables.js';
import { aimAssist } from '../src/touch.js';

// 보호막과 체력을 모두(175) 깎는 데 걸리는 시간. 모두 맞았다고 본다.
const GUNS = Object.values(WEAPONS).filter((w) => !w.melee);
const ttk = (w, dist, head = false) => (Math.ceil(175 / (damageAt(w, head ? 'head' : 'torso', dist) * w.pellets) - 1e-9) - 1) * w.interval;
test('가까운 거리 처치 시간이 서로 비슷하고 거리마다 강한 무기가 다르다', () => {
  for (const w of GUNS) { const t = ttk(w, 5); console.log(w.name, '5m', t.toFixed(2), '20m', ttk(w, 20).toFixed(2), '40m', ttk(w, 40).toFixed(2), '머리', ttk(w, 5, true).toFixed(2)); assert(t >= 1 && t <= 1.7 && ttk(w, 5, true) >= 0.999, `${w.id} ${t} ${ttk(w, 5, true)}`); }
  const best = (d, ids) => ids.sort((a, b) => ttk(WEAPONS[a], d) - ttk(WEAPONS[b], d))[0];
  assert(['smg', 'shotgun'].includes(best(4, ['ar', 'smg', 'lmg', 'shotgun'])));
  assert(!['smg', 'shotgun'].includes(best(25, ['ar', 'smg', 'lmg', 'shotgun'])));
  
});
test('탄약: 예비 탄약에서 옮겨 담고 다 떨어지면 장전되지 않는다', () => {
  for (const w of GUNS) {
    const g = createGun(w); let shots = 0;
    for (let i = 0; i < 200 / DT; i++) { const e = stepGun(g, true, DT, true); if (e === 'shot') shots++; if (e === 'empty' && !startReload(g)) break; }
    assert.equal(shots, w.mag + w.reserve, w.id); assert.equal(g.reserve, 0); assert(!startReload(g));
  }
  const s = createGun(WEAPONS.shotgun); s.ammo = 2; startReload(s);
  for (let i = 0; i < 1.05 / DT; i++) stepGun(s, false, DT); assert.equal(s.ammo, 4); assert.equal(stepGun(s, true, DT, true), 'shot');
});
test('단발 총은 누르고 있어도 한 발만, 자동 총은 계속 나간다', () => {
  for (const [id, n] of [['pistol', 1], ['ar', 5]]) { const g = createGun(WEAPONS[id]); let k = 0; for (let i = 0; i < 0.45 / DT; i++) if (stepGun(g, true, DT, i === 0) === 'shot') k++; assert.equal(k, n, id); }
});
test('조준하면 덜 퍼지고, 저격소총은 조준해야 정확하다', () => {
  const p = createPlayer({ x: 0, y: 0, z: 0, yaw: 0 });
  for (const w of GUNS) { const g = createGun(w); assert(spreadOf(g, p, true) < spreadOf(g, p, false)); }
  assert.equal(spreadOf(createGun(WEAPONS.sniper), p, true), 0);
});
test('날아가는 총알도 멈춘 상대를 맞히고 벽을 뚫지 않으며, 움직이는 상대는 앞을 쏴야 맞는다', () => {
  const fly = (w, targets, o, d, move = 0) => { const b = { w, p: [...o], v: d.map((v) => v * w.speed), dist: 0 }; for (let i = 0; i < 400; i++) { for (const t of targets) t.x += move * DT; const r = stepBullet(b, targets, solids, DT); if (r) return r; } };
  for (const w of GUNS) {
    const t = createTargets([{ x: 14, y: 0, z: 15 }]), o = [14, 1.2, 27];
    assert(fly(w, t, o, [0, 0, -1]).target, w.id);
  }
  assert.equal(fly(WEAPONS.ar, createTargets([{ x: 0, y: 0, z: 16 }]), [0, 1, 24], [0, 0, -1]).target, null);
  assert.equal(fly(WEAPONS.pistol, createTargets([{ x: 12, y: 0, z: 13 }]), [12, 1.2, 27], [0, 0, -1], 7.5).target, null);
  assert(trace([14, 1.2, 27], scatter(0, 0, 0), createTargets([{ x: 14, y: 0, z: 15 }]), solids).target);
});
test('투척물은 양쪽에서 똑같이 날아가고 벽 안에 들어가지 않는다', () => {
  for (const kind of Object.keys(THROWS)) for (let a = 0; a < 12; a++) {
    const run = () => { const g = createThrown(kind, [2, 1.6, 12], a * 0.52, 0.2, true); let n = 0; while (!stepThrown(g, solids, DT)) { n++; assert(n < 500); } return g.p; };
    const p = run(); assert.deepEqual(p, run()); assert(Math.abs(p[0]) < 18 && Math.abs(p[2]) < 28 && p[1] > 0, `${kind} ${p}`);
  }
});
test('수류탄, 섬광탄, 연막탄, 불의 범위와 엄폐', () => {
  const at = (x, z) => ({ x, y: 0, z, h: 1.8 });
  assert(blastDamage([0, 0.2, 24], at(1, 24), solids) > 80); assert.equal(blastDamage([0, 0.2, 24], at(10.2, 24), solids), 0);
  assert.equal(blastDamage([0, 0.2, 19.5], at(0, 17), solids), 0);
  assert(flashAmount([0, 1, 20], [0, 1.6, 26], 0, 0, solids, []) > 0.8); assert(flashAmount([0, 1, 20], [0, 1.6, 26], Math.PI, 0, solids, []) < 0.25);
  const smoke = createZone({ kind: 'smoke', p: [0, 0.2, 23] }, solids); smoke.age = 3;
  assert(smokeBlocks([smoke], [-8, 1.6, 23], [8, 1.6, 23])); assert(!smokeBlocks([smoke], [-8, 1.6, 27.5], [8, 1.6, 27.5]));
  assert.equal(flashAmount([-8, 1, 23], [8, 1.6, 23], Math.PI / 2, 0, solids, [smoke]), 0);
  const fire = createZone({ kind: 'fire', p: [0, 1, 23] }, solids); fire.age = 1;
  assert(Math.abs(fire.y) < 1e-6); assert(inZone(fire, 2, 0, 23, solids)); assert(!inZone(fire, 4, 0, 23, solids)); assert(!inZone(fire, 0, 2, 23, solids));
});
test('조준 보조는 가까운 상대 쪽으로만 끌고 벽 뒤는 돕지 않는다', () => {
  const [t] = createTargets([{ x: 14, y: 0, z: 15 }]), e = [14, 1.62, 25];
  const a = aimAssist(e, 0.05, 0, [t], solids, [], DT); assert(a.slow < 1 && a.yaw < 0);
  // 위아래로는 끌지 않고, 발이나 머리를 보고 있어도 가로로 돕는다. 머리 위나 땅을 보면 돕지 않는다
  for (const p of [-0.13, 0, 0.02]) { const q = aimAssist(e, 0.05, p, [t], solids, [], DT); assert(q.yaw < 0 && !q.pitch, `${p}`); assert(Math.abs(q.yaw - a.yaw) < 1e-9, '높이와 상관없이 같은 힘'); }
  assert.equal(aimAssist(e, 0.05, 0.3, [t], solids, [], DT).slow, 1); assert.equal(aimAssist(e, 0.05, -0.4, [t], solids, [], DT).slow, 1);
  assert.equal(aimAssist(e, 0.6, 0, [t], solids, [], DT).slow, 1);
  const [h] = createTargets([{ x: 0, y: 0, z: 16 }]); assert.equal(aimAssist([0, 1.6, 24], 0, 0, [h], solids, [], DT).slow, 1);
});
test('부위별 피해는 머리, 몸통, 팔, 다리 순서로 크다', () => {
  for (const w of GUNS) { const d = ['head', 'torso', 'arm', 'leg'].map((p) => damageAt(w, p, 1)); for (let i = 1; i < 4; i++) assert(d[i] < d[i - 1], `${w.id} ${d}`); }
});
test('부상은 체력이 깎일 때만 생기고, 팔 부상과 슬라이딩은 탄을 퍼뜨린다', () => {
  const j = createInjury(), v = createVitals(); let r = damage(v, 60); injure(j, 3, r.toHp); assert.deepEqual(j, { arm: 0, leg: 0 });
  r = damage(v, 60); injure(j, PART.leg, r.toHp); assert(j.leg > 0 && j.arm === 0); injure(j, PART.arm, r.toHp); assert(j.arm > 0); stepInjury(j, 3); assert.deepEqual(j, { arm: 0, leg: 0 });
  const g = createGun(WEAPONS.ar), p = { vx: 0, vz: 0, grounded: true };
  for (const aim of [true, false]) { assert(spreadOf(g, p, aim, 1) > spreadOf(g, p, aim) + 0.005); assert(spreadOf(g, { ...p, low: true, sliding: true }, aim) > spreadOf(g, p, aim) + 0.01); }
});
test('맨손: 총보다 훨씬 느리게 쓰러뜨리고, 닿는 거리에서만 맞으며, 밀려난다', () => {
  const w = WEAPONS.fist, foe = { x: 0, y: 0, z: -1.6, hp: 100 }, far = { ...foe, z: -2.8 }, solids = solidsOf([{ x: 0, z: 0, w: 60, d: 60, y: -1, h: 1 }]);
  assert(ttk(w, 1, true) > 4); assert.equal(punch([0, 1.62, 0], 0, 0, w.reach, [foe], solids).target, foe); assert(!punch([0, 1.62, 0], 0, 0, w.reach, [far], solids).target);
  const g = createGun(w); let n = 0; for (let t = 0; t < 3; t += 0.01) n += stepGun(g, true, 0.01) === 'shot'; assert(n >= 4 && n <= 5, `${n}`);
  const p = createPlayer({ x: 0, y: 0, z: 0, yaw: 0 }); shove(p, 0, w.knock, w.lift); for (let i = 0; i < 120; i++) stepPlayer(p, { fwd: 0, side: 0 }, solids); assert(p.z < -2 && p.z > -4.5, `${p.z}`); assert.equal(p.y, 0);
});
test('전술 재장전은 탄창이 빈 재장전보다 빠르고, 산탄총은 한 발씩 그대로다', () => {
  for (const w of Object.values(WEAPONS).filter((q) => q.slot < 2)) {
    const time = (left) => { const g = createGun(w); g.ammo = left; startReload(g); let t = 0; while (g.reloading > 0 && t < 30) { stepGun(g, false, DT); t += DT; } assert.equal(g.ammo, w.mag); return t; };
    if (w.shell) assert(time(w.mag - 1) < 0.6); else { const a = time(1) / time(0); assert(a > 0.65 && a < 0.85, `${w.id} ${a}`); }
  }
});
