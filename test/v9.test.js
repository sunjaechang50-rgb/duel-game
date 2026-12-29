import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_KEYS, bind, cleanKeys, defaultKeys, moveKeys, unbind } from '../src/controls.js';
import { DT, createPlayer, eyeY, solidsOf, stepPlayer } from '../src/physics.js';
import { SKILLS, createSkill, createWall, startSkill, stepSkill, wallAhead, wallSpot } from '../src/skills.js';
import { CYCLE, WEAPONS } from '../src/weapons.js';
import { VOICE, renderClick, renderShot, renderTake, renderTear, renderWrap, trimClip } from '../src/gunsound.js';

test('새 기본 키: Ctrl 앉기, Shift 달리기, E 스킬. 저장된 옛 기본 키는 옮기고 직접 바꾼 키는 지킨다', () => {
  const now = defaultKeys(); assert.deepEqual([now.low, now.run, now.skill, now.nade], [['ControlLeft'], ['ShiftLeft'], ['KeyE'], ['Digit4']]);
  assert.equal(new Set(Object.values(now).flat()).size, Object.keys(now).length);
  const old = { ...Object.fromEntries(Object.entries(now).map(([k, [c]]) => [k, c])), low: 'ShiftLeft', run: 'KeyV', bandage: 'KeyE', skill: 'KeyC', challenge: 'KeyF' }; delete old.nade;
  assert.deepEqual(moveKeys(old), now); assert.deepEqual(moveKeys(null), now);
  const mine = moveKeys({ ...old, jump: 'KeyE', reload: 'Digit4' }), used = Object.values(mine).flat();
  assert.deepEqual(mine.jump, ['KeyE']); assert.deepEqual(mine.reload, ['Digit4']); assert.deepEqual(mine.skill, ['KeyC']); assert.equal(new Set(used).size, used.length);
});
const wall = (h) => solidsOf([{ x: 0, z: 0, w: 60, d: 60, y: -1, h: 1 }, { x: 0, z: -6, w: 40, d: 6, y: 0, h }]);
const run = (p, solids, sec, input) => { for (let i = 0; i < sec / DT; i++) stepPlayer(p, input(p), solids); };
test('비스듬히 벽을 타도 옆으로 거의 미끄러지지 않고, 위까지 이어서 올라선다', () => {
  for (const h of [2.5, 3.5]) {
    const s = wall(h), p = createPlayer({ x: 0, y: 0, z: -1, yaw: 0.6 }); let from = null, vaulted = false;
    for (let i = 0; i < 300 && !(p.grounded && p.y > h - 0.05); i++) { stepPlayer(p, { fwd: 1, side: 0, jump: p.z < -2.5 && p.grounded && p.y < 0.1 }, s); if (p.climbing && from === null) from = p.x; vaulted ||= !!p.vault; }
    assert.ok(p.grounded && p.y >= h - 0.01, `${h}m`); assert.ok(vaulted); assert.ok(Math.abs(p.x - from) < 0.7, `${p.x - from}`);
  }
  const p = createPlayer({ x: 0, y: 0, z: -1, yaw: 0 }); run(p, wall(5), 3, (q) => ({ fwd: 1, side: 0, jump: q.grounded })); assert.ok(p.y < 4.9);
});
test('와이어를 놓아도 얻은 속도가 이어진다', () => {
  const s = solidsOf([{ x: 0, z: 0, w: 200, d: 200, y: -1, h: 1 }, { x: 0, z: -20, w: 6, d: 2, y: 0, h: 12 }]), p = createPlayer({ x: 0, y: 0, z: 0, yaw: 0 }); p.vx = 7.5; p.pitch = 0.32;
  const k = createSkill('wire'); assert.equal(startSkill(k, p, [0, eyeY(p), 0], s), 'ok');
  for (let i = 0; i < 0.8 / DT; i++) { const r = stepSkill(k, p, DT); stepPlayer(p, { fwd: 0, side: 1, force: r.force, rope: r.rope }, s); }
  const x = p.x, fast = Math.hypot(p.vx, p.vz); assert.ok(x > 2 && fast > 15);          // 옆으로 달리던 방향이 남아 휘어진다
  stepSkill(k, p, DT, true); run(p, s, 0.3, () => ({ fwd: 1, side: 0 })); assert.ok(Math.hypot(p.vx, p.vz) > fast * 0.8);
});
test('얼음 장벽은 바라보는 거리에 서고, 벽 너머로는 가지 않는다', () => {
  const s = solidsOf([{ x: 0, z: 0, w: 60, d: 60, y: -1, h: 1 }, { x: 0, z: -8, w: 20, d: 2, y: 0, h: 4 }]), p = createPlayer({ x: 0, y: 0, z: 0, yaw: 0 }), eye = eyeY(p);
  p.pitch = -1.2; assert.equal(wallAhead(p, eye, s), SKILLS.wall.ahead); p.pitch = -Math.atan(eye / 5); assert.ok(Math.abs(wallAhead(p, eye, s) - 5) < 0.01);
  p.pitch = 0.5; const d = wallAhead(p, eye, s); assert.ok(d < 7 && d > 6); assert.equal(createWall(wallSpot(p, s, 8, d), s, true).length, SKILLS.wall.n);
});
test('다음 발 신호는 쏠 수 있게 되는 순간에 난다', () => { for (const [id, list] of Object.entries(CYCLE)) { assert.ok(list.every(([t]) => t <= WEAPONS[id].interval)); if (list.at(-1)[1] === 'ready') assert.equal(list.at(-1)[0], WEAPONS[id].interval); } });
test('소리 파형에 이상한 값이 없고, 총마다 있다', () => {
  for (const w of Object.values(WEAPONS)) if (!w.melee) assert.ok(VOICE[w.id]);
  const clip = trimClip(Float32Array.from({ length: 4000 }, (_, i) => (i < 300 ? 0 : Math.sin(i) * Math.exp(-i / 900)))); for (const id of Object.keys(VOICE)) { const d = renderTake(id, clip, 8000); assert.ok(d.length > 1000 && d.every((v) => Number.isFinite(v) && Math.abs(v) <= 1)); }
  for (const d of [...Object.keys(VOICE).map((k) => renderShot(k, 8000)), ...new Set(Object.values(CYCLE).flat().map((q) => q[1]))].map((d) => (typeof d === 'string' ? renderClick(d, 8000) : d)).concat([renderWrap(8000), renderTear(8000)])) assert.ok(d.length > 400 && d.every((v) => Number.isFinite(v) && Math.abs(v) <= 1) && d.some((v) => Math.abs(v) > 0.3));
});

test('한 동작에 키를 여러 개 두고, 더하고, 바꾸고, 지울 수 있다. 저장된 한 개짜리 키도 이어서 쓴다', () => {
  const k = cleanKeys({ jump: 'KeyV', reload: ['KeyR', 'KeyV', 7, 'Mouse3'], fire: [] }); assert.deepEqual(k.jump, ['KeyV']); assert.deepEqual(k.reload, ['KeyR', 'Mouse3']); assert.deepEqual(k.fire, []); assert.deepEqual(k.aim, ['Mouse2']);
  assert.equal(bind(k, 'jump', 'Space'), null); assert.deepEqual(k.jump, ['KeyV', 'Space']); assert.equal(bind(k, 'jump', 'Mouse3'), '재장전'); assert.deepEqual(k.reload, ['KeyR']);
  bind(k, 'jump', 'KeyN', 'KeyV'); assert.deepEqual(k.jump, ['KeyN', 'Space', 'Mouse3']); unbind(k, 'jump', 'Space'); assert.deepEqual(k.jump, ['KeyN', 'Mouse3']);
  for (const c of ['KeyY', 'KeyU', 'KeyI']) bind(k, 'jump', c); assert.equal(k.jump.length, MAX_KEYS); assert.deepEqual(cleanKeys(JSON.parse(JSON.stringify(k))), k);
});
