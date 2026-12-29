// cooldown이 있으면 던진 뒤 그 시간(초)이 지나 다시 차고, 없으면 한 라운드(연습에서는 부활할 때까지)에 한 번뿐이다.
// 직접 다치게 하는 장비(세열, 소이)는 1회성, 싸움을 돕는 장비(연막, 섬광, 최루)는 쿨타임으로 나눴다.
// 투척 장비. 두 컴퓨터가 같은 계산을 하고, 피해와 효과는 각자 자기에게만 적용한다.
import { RING_TOP, lookDir, rayWorld } from './physics.js';
import { barrierUp, inIce, rayBarrier } from './skills.js';

export const THROWS = {
  frag: { name: '세열수류탄', role: '2초 뒤 넓게 터져요. 가까울수록 크게 다쳐요.', cooldown: 0, fuse: 2, radius: 9, damage: 95 },
  smoke: { name: '연막탄', role: '12초 동안 연기로 시야를 가려요.', cooldown: 25, fuse: 1.3, radius: 4, time: 12 },
  flash: { name: '섬광탄', role: '바라본 사람의 눈을 잠깐 멀게 해요.', cooldown: 20, fuse: 1.4, radius: 24, time: 2.8 },
  tear: { name: '최루탄', role: '8초 동안 느려지고 조준이 흔들려요.', cooldown: 22, fuse: 1.3, radius: 4, time: 8 },
  fire: { name: '소이 수류탄', role: '떨어진 자리가 6초 동안 불타요.', cooldown: 0, fuse: 3, radius: 3.2, time: 6, dps: 21, impact: true },
  // 펄스의 스킬. 무장으로는 고르지 않는다. 어디든 닿으면 바로 울린다
  sonar: { name: '음파 탐지 수류탄', role: '닿은 자리에서 음파가 퍼져요.', cooldown: 0, fuse: 2.5, radius: 10, impact: true, sticky: true },
};
export const isThrow = (k) => typeof k === 'string' && Object.hasOwn(THROWS, k);
export const THROW = { speed: 16, up: 3, delay: 0.18, gravity: 18, size: 0.1, near: { speed: 7.5, up: 3 } };       // near: 가까이 던지기

export function createThrown(kind, pos, yaw, pitch, mine, near = false) {
  const f = near ? THROW.near : THROW, d = lookDir(yaw, pitch).map((v) => v * f.speed); d[1] += f.up;
  return { kind, p: [...pos], v: d, age: 0, mine };
}
const inside = (solids, p) => solids.some((s) => [0, 1, 2].every((i) => p[i] + THROW.size > s.min[i] && p[i] - THROW.size < s.max[i])) || inIce(solids, p, THROW.size) || (solids.ring && p[1] < RING_TOP && Math.hypot(p[0], p[2]) > solids.ring - THROW.size);

// 터질 때가 되면 true
export function stepThrown(g, solids, dt) {
  const k = THROWS[g.kind];
  g.age += dt; g.v[1] -= THROW.gravity * dt;
  for (let i = 0; i < 3; i++) {
    const q = [...g.p]; q[i] += g.v[i] * dt;
    if (!inside(solids, q)) { g.p = q; continue; }
    if (k.sticky) return true;
    const floor = i === 1 && g.v[1] < 0;
    if (floor && k.impact) return true;
    g.v[i] *= -0.4;
    if (floor) { if (Math.abs(g.v[1]) < 1) g.v[1] = 0; g.v[0] *= 0.75; g.v[2] *= 0.75; }
  }
  const r = Math.hypot(g.p[0], g.p[2]);
  if (solids.ring && r > solids.rim - THROW.size) {
    const nx = g.p[0] / r, nz = g.p[2] / r, out = g.v[0] * nx + g.v[2] * nz;
    g.p[0] = nx * (solids.rim - THROW.size); g.p[2] = nz * (solids.rim - THROW.size);
    if (out > 0) { g.v[0] -= nx * out * 1.4; g.v[2] -= nz * out * 1.4; }
  }
  return g.age >= k.fuse;
}

export function createZone(g, solids) {
  const down = rayWorld(g.p, [0, -1, 0], solids);
  return { kind: g.kind, x: g.p[0], y: g.p[1] - (down ? down.t : 0), z: g.p[2], age: 0, mine: g.mine };
}
export const hasZone = (kind) => kind === 'smoke' || kind === 'tear' || kind === 'fire';
// 0~1. 빠르게 퍼지고 끝에서 사라진다.
export const zoneScale = (z) => Math.max(0, Math.min(1, z.age / 0.7, (THROWS[z.kind].time - z.age) / 1.2));

const clear = (a, b, solids) => {
  const d = b.map((v, i) => v - a[i]), len = Math.hypot(...d);
  if (len < 0.01) return true;
  const n = d.map((v) => v / len), h = rayWorld(a, n, solids);
  for (const b of solids.barriers || []) if (barrierUp(b)) { const q = rayBarrier(a, n, b); if (q && q.t < len - 0.05) return false; }
  return !h || h.t >= len - 0.05;
};
export function inZone(z, x, y, zz, solids) {
  const r = THROWS[z.kind].radius * zoneScale(z), tall = z.kind === 'fire' ? 1.2 : 3.2;
  if (Math.hypot(x - z.x, zz - z.z) > r || y > z.y + tall || y < z.y - 1) return false;
  return clear([z.x, z.y + 0.6, z.z], [x, y + 0.6, zz], solids);
}
export function smokeBlocks(zones, a, b) {
  const d = b.map((v, i) => v - a[i]), len2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2 || 1;
  return zones.some((z) => {
    if (z.kind !== 'smoke') return false;
    const c = [z.x, z.y + 1.2, z.z], r = THROWS.smoke.radius * zoneScale(z) * 0.85;
    const t = Math.max(0, Math.min(1, d.reduce((s, v, i) => s + v * (c[i] - a[i]), 0) / len2));
    return Math.hypot(...a.map((v, i) => v + d[i] * t - c[i])) < r;
  });
}
export function blastDamage(p, target, solids) {
  const c = [target.x, target.y + (target.h ?? 1.8) * 0.5, target.z], k = THROWS.frag;
  const dist = Math.max(0, Math.hypot(...c.map((v, i) => v - p[i])) - 0.6);
  if (dist >= k.radius || !clear([p[0], p[1] + 0.15, p[2]], c, solids)) return 0;
  return Math.round(k.damage * (1 - dist / k.radius));
}
export function flashAmount(p, eye, yaw, pitch, solids, zones) {
  const d = p.map((v, i) => v - eye[i]), len = Math.hypot(...d);
  if (len > THROWS.flash.radius || !clear(eye, p, solids) || smokeBlocks(zones, eye, p)) return 0;
  const face = lookDir(yaw, pitch).reduce((s, v, i) => s + v * d[i], 0) / (len || 1);
  return (face > 0.4 ? 1 : face > -0.2 ? 0.55 : 0.2) * (1 - (0.5 * len) / THROWS.flash.radius);
}
// 폭발이 얼음 기둥에 주는 피해
export function blastIce(p, b) { const k = THROWS.frag, d = Math.hypot(b.x - p[0], b.y + 1 - p[1], b.z - p[2]); return d < k.radius ? Math.round(k.damage * 1.3 * (1 - d / k.radius)) : 0; }
