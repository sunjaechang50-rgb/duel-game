import test from 'node:test';
import assert from 'node:assert/strict';
import { solids } from '../src/map.js';
import { DT, createPlayer, lookDir } from '../src/physics.js';
import { createTargets, scatter, stepBullet, trace } from '../src/combat.js';
import { WEAPONS, createGun, damageAt, spreadOf, startReload, stepGun } from '../src/weapons.js';
import { THROWS, blastDamage, createThrown, createZone, flashAmount, inZone, smokeBlocks, stepThrown } from '../src/throwables.js';
import { aimAssist } from '../src/touch.js';

// 200을 깎는 데 걸리는 시간. 모두 맞았다고 본다.
const ttk = (w, dist, head = false) => (Math.ceil(200 / (damageAt(w, head, dist) * w.pellets) - 1e-9) - 1) * w.interval;
test('가까운 거리 처치 시간이 서로 비슷하고 거리마다 강한 무기가 다르다', () => {
  for (const w of Object.values(WEAPONS)) { const t = ttk(w, 5); console.log(w.name, '5m', t.toFixed(2), '20m', ttk(w, 20).toFixed(2), '40m', ttk(w, 40).toFixed(2), '머리', ttk(w, 5, true).toFixed(2)); assert(t >= 1 && t <= 1.7 && ttk(w, 5, true) >= 0.999, `${w.id} ${t} ${ttk(w, 5, true)}`); }
  const best = (d, ids) => ids.sort((a, b) => ttk(WEAPONS[a], d) - ttk(WEAPONS[b], d))[0];
  assert(['smg', 'shotgun'].includes(best(4, ['ar', 'smg', 'lmg', 'shotgun'])));
  assert(!['smg', 'shotgun'].includes(best(25, ['ar', 'smg', 'lmg', 'shotgun'])));
  
});
test('탄약: 예비 탄약에서 옮겨 담고 다 떨어지면 장전되지 않는다', () => {
  for (const w of Object.values(WEAPONS)) {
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
  for (const w of Object.values(WEAPONS)) { const g = createGun(w); assert(spreadOf(g, p, true) < spreadOf(g, p, false)); }
  assert.equal(spreadOf(createGun(WEAPONS.sniper), p, true), 0);
});
test('날아가는 총알도 멈춘 상대를 맞히고 벽을 뚫지 않으며, 움직이는 상대는 앞을 쏴야 맞는다', () => {
  const fly = (w, targets, o, d, move = 0) => { const b = { w, p: [...o], v: d.map((v) => v * w.speed), dist: 0 }; for (let i = 0; i < 400; i++) { for (const t of targets) t.x += move * DT; const r = stepBullet(b, targets, solids, DT); if (r) return r; } };
  for (const w of Object.values(WEAPONS)) {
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
  assert(blastDamage([0, 0.2, 24], at(1, 24), solids) > 110); assert.equal(blastDamage([0, 0.2, 24], at(8, 24), solids), 0);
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
  assert.equal(aimAssist(e, 0.6, 0, [t], solids, [], DT).slow, 1);
  const [h] = createTargets([{ x: 0, y: 0, z: 16 }]); assert.equal(aimAssist([0, 1.6, 24], 0, 0, [h], solids, [], DT).slow, 1);
});
