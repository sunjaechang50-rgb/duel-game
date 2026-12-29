import { blockByIce } from './skills.js';
// 화면과 무관한 순수 계산. 2단계에서 상대 플레이어에게도 같은 코드를 쓴다.
export const DT = 1 / 120;
export const P = {
  half: 0.38, stand: 1.8, low: 1.05, eyeStand: 1.62, eyeLow: 0.88,
  run: 7.5, crouch: 3.6, aim: 4.8, groundAccel: 75, airAccel: 30, friction: 60,
  gravity: 24, jump: 9, step: 0.5,
  slideSpeed: 9, slideCap: 10, slideMin: 4.5, slideEnd: 6.6, slideDecay: 2.6, slideCooldown: 1.2, maxSpeed: 14.5, airSpeed: 21, carry: 24,   // 슬라이딩은 달리기보다 살짝만 빠르다
  coyote: 0.1, buffer: 0.12,
  climbSpeed: 5.4, climbTime: 0.3, mantle: 0.6, pad: 13.5, reach: 3.6, vault: 1, cling: 2.4,       // 벽 타기: 앞으로 밀면 잠깐 기어오르고, 끝에 거의 닿으면 마저 올라간다
};

export function createPlayer(s) {
  return { x: s.x, y: s.y, z: s.z, vx: 0, vy: 0, vz: 0, yaw: s.yaw, pitch: 0,
    h: P.stand, grounded: true, low: false, sliding: false, slideCd: 0,
    air: 0, jumpBuf: 0, eye: P.eyeStand, stepped: 0, landed: 0, jumped: false, slideStart: false,
    climb: P.climbTime, climbing: false, wallTop: -Infinity, padded: false, leapt: false, push: 0, mantling: false, vault: null, wallDir: [0, 0], from: s.y };
}

// edge가 붙은 벽은 보이는 높이보다 훨씬 높게 막아서 맵 밖으로 못 나간다(총알은 보이는 높이까지만 막힌다).
// ring은 둥근 경기장의 반지름. 배열에 속성으로 함께 들고 다닌다.
export function solidsOf(boxes, ring = 0) {
  const list = boxes.map((b) => {
    const min = [b.x - b.w / 2, b.y, b.z - b.d / 2], max = [b.x + b.w / 2, b.y + b.h, b.z + b.d / 2];
    return { min, max: b.edge || b.c === 'wall' ? [max[0], 60, max[2]] : max, shown: max };
  });
  list.ring = ring;
  return list;
}

// 벽에 딱 붙었을 때 소수점 오차로 겹친 것으로 보지 않게 아주 조금 줄여서 판정한다.
const R = P.half - 1e-5;
const hits = (s, x, y, z, h) =>
  x + R > s.min[0] && x - R < s.max[0] &&
  y + h > s.min[1] && y < s.max[1] &&
  z + R > s.min[2] && z - R < s.max[2];

export const blocked = (solids, x, y, z, h) => solids.some((s) => hits(s, x, y, z, h));

function moveFlat(p, solids, axis, delta) {
  if (!delta) return;
  const i = axis === 'x' ? 0 : 2;
  const next = p[axis] + delta;
  const at = (v, y) => (i === 0 ? [v, y, p.z, p.h] : [p.x, y, v, p.h]);
  let limit = next, top = -Infinity, hit = false;
  for (const s of solids) {
    if (!hits(s, ...at(next, p.y))) continue;
    hit = true;
    top = Math.max(top, s.max[1]);
    const edge = delta > 0 ? s.min[i] - P.half : s.max[i] + P.half;
    limit = delta > 0 ? Math.min(limit, edge) : Math.max(limit, edge);
  }
  if (!hit) { p[axis] = next; return; }
  const rise = top - p.y;
  if (p.grounded && rise <= P.step && !blocked(solids, ...at(next, top))) {
    p[axis] = next; p.y = top; p.stepped += rise;               // 계단 오르기
    return;
  }
  p[axis] = limit;
  // 바라보는 쪽의 벽만 기어오를 수 있다
  if ((i === 0 ? -Math.sin(p.yaw) : -Math.cos(p.yaw)) * Math.sign(delta) > 0.5 && top > p.wallTop) { p.wallTop = top; p.wallDir = i === 0 ? [Math.sign(delta), 0] : [0, Math.sign(delta)]; }
  p[axis === 'x' ? 'vx' : 'vz'] = 0;
}

// input: { fwd, side: -1..1, jump(누른 순간), low(누르는 중), lowPress(누른 순간), aim, auto(벽을 보고 밀면 저절로 뛰어오름), noSlide, force(스킬이 정한 속도 [x, y, z], y가 null이면 중력대로) }
export function stepPlayer(p, input, solids, dt = DT) {
  // 꼭대기를 짚은 뒤에는 손을 떼도 끝까지 올라선다
  if (p.vault && (input.force || input.rope || (p.vault.t += dt) > 0.8)) p.vault = null;
  if (p.vault) input = { ...input, fwd: 0, side: 0, jump: false, low: false, lowPress: false, aim: false };
  // 휴대폰: 오를 수 있는 벽을 보며 잠깐 밀고 있으면 저절로 뛴다
  const rise = p.wallTop - p.y;
  p.push = input.auto && p.grounded && input.fwd > 0.5 && rise > P.step && rise <= P.reach ? p.push + dt : 0;
  if (p.push > 0.09) { input = { ...input, jump: true }; p.push = 0; }
  if (p.grounded) { p.leapt = false; p.from = p.y; }
  if (input.jump || input.force || input.rope) p.leapt = true;
  p.jumped = p.slideStart = p.padded = false; p.landed = 0; p.wallTop = -Infinity;
  p.slideCd = Math.max(0, p.slideCd - dt);
  p.jumpBuf = input.jump ? P.buffer : Math.max(0, p.jumpBuf - dt);
  p.air = p.grounded ? 0 : p.air + dt;

  const sin = Math.sin(p.yaw), cos = Math.cos(p.yaw);
  let wx = -sin * input.fwd + cos * input.side;
  let wz = -cos * input.fwd - sin * input.side;
  const wl = Math.hypot(wx, wz), scale = input.scale ?? 1;       // scale: 무기 무게나 최루탄에 따른 속도
  const push = Math.min(1, wl);                                 // 터치 스틱을 조금만 밀면 천천히 걷는다
  if (wl > 0) { wx /= wl; wz /= wl; }

  // 자세
  const speed = Math.hypot(p.vx, p.vz);
  if (input.lowPress && !input.noSlide && p.grounded && !p.sliding && p.slideCd === 0 && speed > P.slideMin) {
    const dx = wl ? wx : p.vx / speed, dz = wl ? wz : p.vz / speed;
    const v = Math.min(P.slideCap, Math.max(speed, P.slideSpeed * scale));
    p.vx = dx * v; p.vz = dz * v;
    p.sliding = p.slideStart = true;
  }
  if (input.low) { p.low = true; p.h = P.low; }
  else if (p.low && !blocked(solids, p.x, p.y, p.z, P.stand)) { p.low = false; p.h = P.stand; }
  if (p.sliding && (!p.low || !p.grounded || Math.hypot(p.vx, p.vz) < P.slideEnd * scale)) {
    p.sliding = false; p.slideCd = P.slideCooldown;
  }

  const rope = input.rope;
  if (rope) { p.grounded = p.sliding = false; p.air = P.coyote; p.jumpBuf = 0; }

  // 수평 속도
  if (p.sliding) {
    const v = Math.hypot(p.vx, p.vz), n = Math.max(0, v - P.slideDecay * dt);
    p.vx *= n / v; p.vz *= n / v;
  } else if (p.grounded) {
    const max = (p.low ? P.crouch : input.aim ? P.aim : P.run) * push * scale;
    const tx = wx * max, tz = wz * max;
    const ex = tx - p.vx, ez = tz - p.vz, e = Math.hypot(ex, ez);
    // 와이어나 점프로 얻은 빠른 속도는 땅에 닿아도 잠깐 이어진다
    const a = (speed > P.run * scale * 1.15 && wl ? P.carry : wl ? P.groundAccel : P.friction) * dt;
    if (e <= a) { p.vx = tx; p.vz = tz; } else { p.vx += (ex / e) * a; p.vz += (ez / e) * a; }
  } else if (wl) {
    // 공중에서는 이미 가진 속도를 깎지 않으므로 슬라이딩 점프가 멀리 나간다.
    const add = Math.min(P.airAccel * dt, Math.max(0, P.run * scale - (p.vx * wx + p.vz * wz)));
    p.vx += wx * add; p.vz += wz * add;
  }
  // 와이어: 가던 속도에 줄이 당기는 힘을 더한다. 팽팽한 줄은 늘어나지 않으므로 옆으로 가던 속도는 진자처럼 휘어진다
  if (rope) {
    const d = [rope.anchor[0] - p.x, rope.anchor[1] - p.y - 0.9, rope.anchor[2] - p.z], len = Math.hypot(...d) || 1, n = d.map((q) => q / len);
    const toward = p.vx * n[0] + p.vy * n[1] + p.vz * n[2];
    let add = Math.max(0, Math.min(rope.pull * dt, rope.top - toward));
    if (len >= rope.len && toward + add < 0) add = -toward;
    p.vx += n[0] * add; p.vy += n[1] * add; p.vz += n[2] * add;
  }
  const v = Math.hypot(p.vx, p.vz);
  const cap = p.grounded ? P.maxSpeed : P.airSpeed;
  if (v > cap) { p.vx *= cap / v; p.vz *= cap / v; }
  // 벽을 타는 동안에는 벽을 따라 옆으로 미끄러지지 않는다
  if (p.climbing && !p.vault) { const k = Math.exp(-30 * dt); if (p.wallDir[0]) p.vz *= k; else p.vx *= k; }
  // 꼭대기 넘어가기: 몸을 끌어 올리고, 발이 올라오면 앞으로 딛는다
  if (p.vault) {
    const q = p.vault, up = q.top + 0.02 - p.y, k = up > 0.001 ? 1.2 : 4;
    p.vx = q.dir[0] * k; p.vz = q.dir[1] * k; p.grounded = false; p.air = P.coyote; p.jumpBuf = 0;
    p.vy = P.gravity * dt + (up > 0.001 ? Math.min(up / dt, 2.3 + 2.7 * Math.min(1, up)) : 0);
  }

  const force = input.force;
  if (force) {
    p.vx = force[0]; p.vz = force[2]; p.sliding = false; p.jumpBuf = 0;
    if (force[1] !== null) { p.vy = force[1] + P.gravity * dt; p.grounded = false; p.air = P.coyote; }
  }

  // 점프
  if (p.jumpBuf > 0 && (p.grounded || p.air < P.coyote) && p.vy <= 0) {
    p.vy = P.jump; p.grounded = false; p.air = P.coyote; p.jumpBuf = 0; p.jumped = true;
    if (p.sliding) { p.sliding = false; p.slideCd = P.slideCooldown; }
  }

  const ox = p.x, oy = p.y, oz = p.z, lifted = p.stepped;
  moveFlat(p, solids, 'x', p.vx * dt);
  moveFlat(p, solids, 'z', p.vz * dt);

  // 둥근 경기장의 벽
  if (solids.ring) {
    const r = Math.hypot(p.x, p.z), max = solids.ring - P.half;
    if (r > max) {
      const nx = p.x / r, nz = p.z / r, out = p.vx * nx + p.vz * nz;
      p.x = nx * max; p.z = nz * max;
      // 벽과 상자 사이의 좁은 틈으로 밀려들어가면 제자리에 둔다
      if (blocked(solids, p.x, p.y + 1e-6, p.z, p.h - 2e-6)) { p.x = ox; p.y = oy; p.z = oz; p.stepped = lifted; p.vx = p.vz = 0; }
      if (out > 0) { p.vx -= nx * out; p.vz -= nz * out; }
    }
  }

  // 벽 타기와 난간 오르기
  if (p.grounded) p.climb = P.climbTime;
  const left = p.wallTop - p.y, before = p.climbing;
  const reachable = p.wallTop - p.from <= P.reach, touching = !force && !rope && !p.vault && !p.grounded && input.fwd > 0.3 && !input.aim && (p.leapt || input.auto) && left > 0;
  // 꼭대기가 닿는 높이면 멈추지 않고 끝까지 이어서 오른다
  p.climbing = touching && (p.vy < 3 || before) && (p.climb > 0 || left <= P.mantle || reachable);
  if (p.climbing) { p.vy = P.climbSpeed + P.gravity * dt; p.climb -= dt; p.sliding = false; }
  if (touching && !p.climbing && p.climb <= 0 && p.vy < -P.cling) p.vy = -P.cling;       // 너무 높은 벽에서는 붙은 채 천천히 내려온다
  if (p.climbing && left <= P.vault) {
    const [dx, dz] = p.wallDir;
    if (!blocked(solids, p.x + dx * 0.5, p.wallTop + 0.03, p.z + dz * 0.5, P.stand)) p.vault = { top: p.wallTop, dir: [dx, dz], y: p.y, t: 0, k: 0, gone: 0 };
  }
  if (p.vault) {
    const q = p.vault; q.k = Math.max(0, Math.min(1, (p.y - q.y) / Math.max(0.1, q.top - q.y))); if (p.y >= q.top) q.gone += Math.hypot(p.vx, p.vz) * dt;
    if (q.gone > 0.6) p.vault = null; else p.climbing = true;
  }
  p.mantling = !!p.vault;

  // 수직
  const was = p.grounded;
  p.vy -= P.gravity * (rope ? rope.sag : 1) * dt;
  let ny = p.y + p.vy * dt;
  p.grounded = false;
  for (const s of solids) {
    if (!hits(s, p.x, ny, p.z, p.h)) continue;
    if (p.vy <= 0) { ny = s.max[1]; if (!was) p.landed = -p.vy; p.vy = 0; p.grounded = true; }
    else { ny = s.min[1] - p.h; p.vy = 0; }
  }
  // 계단을 내려갈 때 통통 튀지 않게 바닥에 붙인다.
  if (was && !p.grounded && !p.jumped && p.vy <= 0) {
    for (let d = 0.05; d <= P.step; d += 0.05) {
      const s = solids.find((q) => hits(q, p.x, p.y - d, p.z, p.h));
      if (s) { ny = s.max[1]; p.stepped += ny - p.y; p.vy = 0; p.grounded = true; break; }
    }
  }
  p.y = ny;
  if (solids.barriers?.length) blockByIce(p, solids, { x: ox, z: oz }, P.half, (x, z) => blocked(solids, x, p.y + 0.02, z, p.h - 0.04));
  // 점프대
  if (p.grounded && solids.pads?.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < 0.95 && Math.abs(q.y - p.y) < 0.2)) {
    p.vy = P.pad; p.grounded = false; p.air = P.coyote; p.padded = p.leapt = true; p.sliding = false; p.climb = P.climbTime;
  }

  const eye = p.low ? P.eyeLow : P.eyeStand;
  p.eye += (eye - p.eye) * (1 - Math.exp(-16 * dt));
  p.stepped *= Math.exp(-14 * dt);
}

// 주먹에 맞아 밀려난다. yaw는 때린 사람이 바라보는 쪽
export function shove(p, yaw, knock, lift) {
  p.vx = -Math.sin(yaw) * knock; p.vz = -Math.cos(yaw) * knock; p.vy = Math.max(p.vy, lift); p.grounded = p.sliding = false; p.air = P.coyote;
}
export const eyeY = (p) => p.y + p.eye - p.stepped;

export function lookDir(yaw, pitch) {
  const c = Math.cos(pitch);
  return [-Math.sin(yaw) * c, Math.sin(pitch), -Math.cos(yaw) * c];
}

// 광선과 상자. 맞으면 { t, axis, sign }, 아니면 null
export function rayBox(o, d, min, max) {
  let t0 = 0, t1 = Infinity, axis = 1, sign = 1;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-9) { if (o[i] < min[i] || o[i] > max[i]) return null; continue; }
    let a = (min[i] - o[i]) / d[i], b = (max[i] - o[i]) / d[i], s = -1;
    if (a > b) { [a, b] = [b, a]; s = 1; }
    if (a > t0) { t0 = a; axis = i; sign = s; }
    t1 = Math.min(t1, b);
    if (t0 > t1) return null;
  }
  return { t: t0, axis, sign };
}

export const RING_TOP = 4;
export function rayWorld(o, d, solids) {
  let best = null;
  for (const s of solids) {
    const h = rayBox(o, d, s.min, s.shown || s.max);
    if (h && (!best || h.t < best.t)) best = h;
  }
  if (best) { best.normal = [0, 0, 0]; best.normal[best.axis] = best.sign; }
  if (solids.ring) {                                          // 둥근 벽 안쪽(높이 RING_TOP까지)
    const a = d[0] ** 2 + d[2] ** 2, b = o[0] * d[0] + o[2] * d[2], c = o[0] ** 2 + o[2] ** 2 - solids.ring ** 2;
    if (a > 1e-9 && c < 0) {
      const t = (-b + Math.sqrt(b * b - a * c)) / a;
      if ((!best || t < best.t) && o[1] + d[1] * t < RING_TOP) best = { t, normal: [-(o[0] + d[0] * t) / solids.ring, 0, -(o[2] + d[2] * t) / solids.ring] };
    }
  }
  return best;
}
