import { P, blocked, rayBox, rayWorld, lookDir } from './physics.js';
import { barrierUp, rayBarrier } from './skills.js';
import { V } from './vitals.js';

// 사람 모양의 맞는 범위. 서 있을 때와 앉았을 때의 [왼쪽, 아래, 앞, 오른쪽, 위, 뒤](m). 앞은 -z다.
// 겹쳐 맞으면 머리, 몸통, 팔, 다리 순서로 친다(팔을 지나 몸통에 닿으면 몸통).
export const PARTS = ['head', 'torso', 'arm', 'leg'];
const SHAPE = [
  ['head', [-0.15, 1.5, -0.17, 0.15, 1.83, 0.15], [-0.15, 0.8, -0.3, 0.15, 1.1, 0.02]],
  ['torso', [-0.21, 0.88, -0.17, 0.21, 1.52, 0.17], [-0.21, 0.32, -0.22, 0.21, 0.82, 0.2]],
  ['arm', [0.08, 1.04, -0.42, 0.37, 1.47, 0.18], [0.08, 0.42, -0.46, 0.37, 0.8, 0.14]],
  ['arm', [-0.36, 1.04, -0.56, -0.08, 1.47, 0.12], [-0.36, 0.42, -0.6, -0.08, 0.8, 0.08]],
  ['leg', [0, 0, -0.17, 0.21, 0.9, 0.17], [0, 0, -0.42, 0.25, 0.42, 0.34]],
  ['leg', [-0.21, 0, -0.17, 0, 0.9, 0.17], [-0.25, 0, -0.42, 0, 0.42, 0.34]],
];
export function hitPart(o, d, q) {
  const k = Math.max(0, Math.min(1, ((q.h ?? 1.8) - 1.05) / 0.75)), yaw = q.yaw || 0, c = Math.cos(yaw), s = Math.sin(yaw);
  const x = o[0] - q.x, z = o[2] - q.z, lo = [x * c - z * s, o[1] - q.y, x * s + z * c], ld = [d[0] * c - d[2] * s, d[1], d[0] * s + d[2] * c];
  for (const part of PARTS) {
    let t = Infinity;
    for (const [name, up, low] of SHAPE) {
      if (name !== part) continue;
      const b = up.map((v, i) => low[i] + (v - low[i]) * k), h = rayBox(lo, ld, b.slice(0, 3), b.slice(3));
      if (h) t = Math.min(t, h.t);
    }
    if (t < Infinity) return { t, part };
  }
  return null;
}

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
    if (Math.hypot(q.x - origin[0], q.z - origin[2]) > max + 1) continue;
    const h = hitPart(origin, d, q);
    if (h && h.t < t) { t = h.t; target = q; part = h.part; }
  }
  return { point: origin.map((v, i) => v + d[i] * t), dir: d, dist: t, target, part, normal: hitWall && !target ? wall.normal : [0, 0, 0], wall: !!hitWall && !target, barrier: hitWall && !target ? wall.barrier || null : null };
}
// 주먹. 조금 넓게 살펴서 가장 가까이 맞은 것을 고른다.
export function punch(origin, yaw, pitch, reach, targets, solids) {
  let best = null;
  for (const [a, b] of [[0, 0], [0.13, 0], [-0.13, 0], [0, 0.13], [0, -0.16], [0, -0.35]]) { const r = trace(origin, lookDir(yaw + a, pitch + b), targets, solids, reach); if (r.target && (!best?.target || r.dist < best.dist - 0.1)) best = r; else best ??= r; }
  return best;
}
export const shoot = (origin, yaw, pitch, spread, targets, solids, rand) =>
  trace(origin, scatter(yaw, pitch, spread, rand), targets, solids);

// 닻의 갈고리. 조준선에서 width 안에 있고 벽에 가리지 않은 상대를 잡는다. { target, point }
export function castHook(o, yaw, pitch, targets, solids, k) {
  const d = lookDir(yaw, pitch), wall = rayShot(o, d, solids), max = Math.min(k.range, wall ? wall.t : k.range); let best = null;
  for (const q of targets) {
    if (q.hp <= 0) continue;
    const tall = q.h ?? 1.8, t = (q.x - o[0]) * d[0] + (q.y + tall * 0.6 - o[1]) * d[1] + (q.z - o[2]) * d[2]; if (t < 0 || t > k.range + 0.5 || (best && t > best.t)) continue;
    const c = [q.x, Math.max(q.y + 0.2, Math.min(q.y + tall - 0.1, o[1] + d[1] * t)), q.z], off = Math.hypot(...c.map((v, i) => v - o[i] - d[i] * t)); if (off > k.width) continue;
    const e = c.map((v, i) => v - o[i]), len = Math.hypot(...e) || 1, h = rayShot(o, e.map((v) => v / len), solids); if (h && h.t < len - 0.05) continue;
    best = { target: q, point: c, t };
  }
  return best || { target: null, point: o.map((v, i) => v + d[i] * max) };
}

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
    down: 0, flash: 0, time: id * 1.7, aim: 0, stun: 0, chill: 0, chillK: 1, off: [0, 0, 0], vel: [0, 0, 0], drag: null, still: 0 }));

// 과녁을 밀치거나(shoveTarget) 끌어온다(pullTarget). 잠시 뒤 제자리로 걸어서 돌아간다
export function shoveTarget(t, yaw, knock, lift) { t.vel = [-Math.sin(yaw) * knock, lift, -Math.cos(yaw) * knock]; t.drag = null; t.still = 0; }
export function pullTarget(t, p, k) {
  const dx = p.x - t.x, dz = p.z - t.z, d = Math.hypot(dx, dz) || 1; t.vel = [0, 0, 0]; t.still = 0;
  t.drag = { v: [(dx / d) * k.pull, (dz / d) * k.pull], t: Math.min(k.time, Math.max(0, d - k.near) / k.pull) };
}

export function stepTarget(t, dt, solids = null) {
  t.flash = Math.max(0, t.flash - dt); t.stun = Math.max(0, t.stun - dt); t.spotted = Math.max(0, (t.spotted || 0) - dt); t.chill = Math.max(0, t.chill - dt);
  if (t.hp <= 0) {
    t.down += dt;
    if (t.down < 1.8) return false;
    t.hp = V.hp; t.shield = t.spot.armed ? V.shield : 0; t.down = 0; t.aim = 0; t.off = [0, 0, 0]; t.vel = [0, 0, 0]; t.drag = null; return true;
  }
  const m = t.spot.move;
  const free = t.stun <= 0 && !t.drag, o = t.off, v = t.vel;
  if (m && free) t.time += dt * (t.chill > 0 ? t.chillK : 1);
  // 밀리거나 끌려간 만큼(off)을 원래 자리에 더한다. 벽에서는 멈춘다
  const at = (i) => { const a = i ? 'z' : 'x'; return t.spot[a] + (m && m.axis === a ? Math.sin(t.time * m.speed) * m.range : 0); };
  if (t.drag && (t.drag.t -= dt) <= 0) t.drag = null;
  const pushed = t.drag || v[0] || v[2] || o[1] > 0;
  if (pushed) t.still = 0; else t.still += dt;
  if (v[1] || o[1] > 0) { v[1] -= P.gravity * dt; o[1] += v[1] * dt; if (o[1] <= 0) { o[1] = 0; v[1] = 0; } }
  const far = Math.hypot(o[0], o[2]), home = !pushed && free && t.still > 1.5 && far > 0 ? Math.min(1, (2.6 * dt) / far) : 0;
  for (const i of [0, 2]) {
    const step = home ? -o[i] * home : (t.drag ? t.drag.v[i / 2] : v[i]) * dt; if (!step) continue;
    const next = o[i] + step, x = at(0) + (i ? o[0] : next), z = at(2) + (i ? next : o[2]);
    if (!home && (Math.abs(next) > 12 || (solids && blocked(solids, x, t.spot.y + o[1] + 0.05, z, 1.7)))) { v[i] = 0; continue; }
    o[i] = home === 1 ? 0 : next;
  }
  if (!o[1]) { const s = Math.hypot(v[0], v[2]), k = s ? Math.max(0, s - 40 * dt) / s : 0; v[0] *= k; v[2] *= k; }
  t.x = at(0) + o[0]; t.y = t.spot.y + o[1]; t.z = at(2) + o[2];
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
