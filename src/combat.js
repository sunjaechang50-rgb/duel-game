import { rayBox, rayWorld, lookDir } from './physics.js';
import { barrierUp, rayBarrier } from './skills.js';
import { V } from './vitals.js';

// 과녁과 상대 플레이어의 맞는 범위. 앉으면(h가 작아지면) 함께 낮아진다.
export const targetBoxes = (t, neck = t.y + (t.h ?? 1.8) - 0.44) => ({
  body: { min: [t.x - 0.36, t.y, t.z - 0.36], max: [t.x + 0.36, neck, t.z + 0.36] },
  head: { min: [t.x - 0.23, neck, t.z - 0.23], max: [t.x + 0.23, neck + 0.48, t.z + 0.23] },
});

export function scatter(yaw, pitch, spread, rand = Math.random) {
  const a = rand() * Math.PI * 2, r = Math.sqrt(rand()) * spread;
  return lookDir(yaw + (Math.cos(a) * r) / Math.max(0.2, Math.cos(pitch)), pitch + Math.sin(a) * r);
}
// 총알이 막히는 곳. 맵의 벽에 세워진 방벽(solids.barriers)을 더해서 본다.
export function rayShot(o, d, solids) {
  let best = rayWorld(o, d, solids);
  for (const b of solids.barriers || []) {
    const h = barrierUp(b) && rayBarrier(o, d, b);
    if (h && (!best || h.t < best.t)) best = { ...h, barrier: b };
  }
  return best;
}
// 한 방향으로 max 거리까지 살펴 가장 먼저 맞는 것을 찾는다. 즉시 명중과 날아가는 총알이 함께 쓴다.
export function trace(origin, d, targets, solids, max = 120) {
  const wall = rayShot(origin, d, solids), hitWall = wall && wall.t < max;
  let t = hitWall ? wall.t : max, target = null, part = null;
  for (const q of targets) {
    if (q.hp <= 0) continue;
    const b = targetBoxes(q);
    for (const k of ['head', 'body']) {
      const h = rayBox(origin, d, b[k].min, b[k].max);
      if (h && h.t < t) { t = h.t; target = q; part = k; }
    }
  }
  return { point: origin.map((v, i) => v + d[i] * t), dir: d, dist: t, target, part, normal: hitWall && !target ? wall.normal : [0, 0, 0], wall: !!hitWall && !target, barrier: hitWall && !target ? wall.barrier || null : null };
}
export const shoot = (origin, yaw, pitch, spread, targets, solids, rand) =>
  trace(origin, scatter(yaw, pitch, spread, rand), targets, solids);

// 날아가는 총알. 이번 틱에 지나간 만큼만 살핀다. 끝났으면 결과, 아니면 null
export const BULLET_DROP = 9.8;
export function stepBullet(b, targets, solids, dt) {
  const step = Math.hypot(...b.v) * dt, d = b.v.map((v) => (v * dt) / step);
  const r = trace(b.p, d, targets, solids, step);
  b.p = r.point; b.dist += r.dist; b.v[1] -= BULLET_DROP * dt;
  return r.target || r.wall || b.dist > 120 ? { ...r, dist: b.dist } : null;
}

export const createTargets = (spots) =>
  spots.map((s, id) => ({ id, spot: s, x: s.x, y: s.y, z: s.z, hp: V.hp, shield: s.armed ? V.shield : 0,
    down: 0, flash: 0, time: id * 1.7, aim: 0, stun: 0 }));

export function stepTarget(t, dt) {
  t.flash = Math.max(0, t.flash - dt); t.stun = Math.max(0, t.stun - dt);
  if (t.hp <= 0) {
    t.down += dt;
    if (t.down < 1.8) return false;
    t.hp = V.hp; t.shield = t.spot.armed ? V.shield : 0; t.down = 0; t.aim = 0; return true;
  }
  const m = t.spot.move;
  if (m) { t.time += dt; t[m.axis] = t.spot[m.axis] + Math.sin(t.time * m.speed) * m.range; }
  return false;
}

export const RETURN_FIRE = { range: 30, windup: 0.7, interval: 0.9, damage: 10, chance: 0.7, moving: 0.4 };

// 반격 과녁. 플레이어가 보이면 잠시 겨눈 뒤 쏜다. 쏘면 { from, to, hit }
export function stepReturnFire(t, p, solids, dt, rand = Math.random) {
  if (!t.spot.armed || t.hp <= 0) return null;
  if (t.stun > 0) { t.aim = 0; return null; }
  const from = [t.x, t.y + 1.15, t.z], to = [p.x, p.y + p.h * 0.65, p.z];
  const d = to.map((v, i) => v - from[i]), len = Math.hypot(...d);
  const wall = rayShot(from, d.map((v) => v / len), solids);
  if (len > RETURN_FIRE.range || (wall && wall.t < len)) { t.aim = 0; return null; }
  t.aim += dt;
  if (t.aim < RETURN_FIRE.windup) return null;
  t.aim -= RETURN_FIRE.interval;
  const moving = Math.min(1, Math.hypot(p.vx, p.vz) / 7.5);
  const hit = rand() < RETURN_FIRE.chance - RETURN_FIRE.moving * moving;
  if (!hit) { to[0] += (rand() < 0.5 ? -1 : 1) * (0.7 + rand()); to[1] += rand() * 0.8; }
  return { from, to, hit };
}
