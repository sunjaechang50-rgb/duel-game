import { blockByIce } from './skills.js';
// 화면과 무관한 순수 계산. 2단계에서 상대 플레이어에게도 같은 코드를 쓴다.
export const DT = 1 / 120;
export const P = {
  half: 0.38, stand: 1.8, low: 1.05, eyeStand: 1.62, eyeLow: 0.88,
  run: 8, crouch: 3.6, aim: 4.8, groundAccel: 75, airAccel: 30, friction: 60,
  gravity: 28, jump: 9.8, step: 0.5,
  slideSpeed: 9.4, slideCap: 10.4, slideMin: 5.5, slideEnd: 7, slideDecay: 2.6, slideCooldown: 1.1, maxSpeed: 14.5, airSpeed: 21, carry: 24, hop: 10.4, gain: 0.15,   // 슬라이딩은 달리기보다 살짝만 빠르다
  // hop, gain: 공중에서 방향을 틀어 얻는 속도는 gain만큼만 붙고 hop을 넘지 않는다. 이미 더 빠르면 그대로 이어진다
  padPush: 1.5, padTop: 14, padTime: 1.4, padFade: 9, padCarry: 8,      // 점프대: 가던 쪽 속도가 padPush배가 되고(padTop까지) padTime초 동안 이어진다. 그 뒤에는 hop까지 padFade로 줄어든다
  coyote: 0.1, buffer: 0.12,
  climbSpeed: 5.8, climbTime: 0.5, mantle: 0.6, pad: 14.6, reach: 3.6, vault: 1, cling: 2,       // 벽 타기: 앞으로 밀면 잠깐 기어오르고, 끝에 거의 닿으면 마저 올라간다
  lip: 0.8, hang: 0.35,                                         // 오르다 만나는 튀어나온 턱은 이만큼까지 비켜 넘고, 턱 위로 벽이 이어지면 이 시간 안에 닿는 대로 계속 탄다
  face: 0.35, grip: 0.15, side: 2.6,                            // 비스듬히 봐도(약 70도까지) 붙고, 키를 잠깐 놓쳐도 떨어지지 않고, 옆으로도 조금 움직인다
};

export function createPlayer(s) {
  return { x: s.x, y: s.y, z: s.z, vx: 0, vy: 0, vz: 0, yaw: s.yaw, pitch: 0,
    h: P.stand, grounded: true, low: false, sliding: false, slideCd: 0,
    air: 0, jumpBuf: 0, eye: P.eyeStand, stepped: 0, landed: 0, jumped: false, slideStart: false,
    climb: P.climbTime, climbing: false, wallTop: -Infinity, padded: false, boost: 0, flung: false, leapt: false, push: 0, mantling: false, vault: null, wallDir: [0, 0], from: s.y, into: 0, grip: 0, hang: 0, slip: null, queue: false };
}

// edge가 붙은 벽은 맵의 가장 바깥이다. 벽 위에는 올라설 수 있고, 보이지 않는 경계는 그 벽의 바깥 면에만 있다.
// edge가 'sheer'면 벽 위가 바위산으로 이어지는 곳이라 벽 자체가 끝없이 높다. 총알은 언제나 보이는 높이까지만 막힌다.
// ring은 둥근 경기장의 반지름, rim은 그 벽 위 관람석 앞길의 바깥 반지름. 배열에 속성으로 함께 들고 다닌다.
export function solidsOf(boxes, ring = 0, rim = ring) {
  const list = [], over = [];
  for (const b of boxes) {
    const min = [b.x - b.w / 2, b.y, b.z - b.d / 2], max = [b.x + b.w / 2, b.y + b.h, b.z + b.d / 2];
    list.push({ min, max: b.edge === 'sheer' ? [max[0], 60, max[2]] : max, shown: max });
    if (!b.edge) continue;
    const i = b.w < b.d ? 0 : 2, j = 2 - i, s = Math.sign(i ? b.z : b.x), lo = [0, -1, 0], hi = [0, 60, 0];
    lo[i] = s > 0 ? max[i] : min[i] - 1; hi[i] = lo[i] + 1; lo[j] = min[j] - 2; hi[j] = max[j] + 2;
    over.push({ min: lo, max: hi, shown: lo });                  // shown의 부피가 0이라 총알은 지나간다
  }
  list.push(...over); list.ring = ring; list.rim = rim;
  return list;
}

// 벽에 딱 붙었을 때 소수점 오차로 겹친 것으로 보지 않게 아주 조금 줄여서 판정한다.
const R = P.half - 1e-5;
const hits = (s, x, y, z, h) =>
  x + R > s.min[0] && x - R < s.max[0] &&
  y + h > s.min[1] && y < s.max[1] &&
  z + R > s.min[2] && z - R < s.max[2];

export const RING_TOP = 4, RIM_WALL = 6.2;                        // 둥근 벽의 높이, 그 위 앞길 바깥벽의 높이
const inRing = (solids, x, y, z) => { if (!solids.ring) return false; const r = Math.hypot(x, z); return r > solids.rim - P.half + 0.15 || (y < RING_TOP - 1e-6 && r > solids.ring - P.half + 0.15); };
export const blocked = (solids, x, y, z, h) => solids.some((s) => hits(s, x, y, z, h)) || inRing(solids, x, y, z);
// 바라보는 쪽의 벽이면 기억해 둔다. into는 벽에 부딪히기 전에 달려오던 속도로, 넘어간 뒤에 돌려받는다
function touchWall(p, dir, top, speed) {
  if (-Math.sin(p.yaw) * dir[0] - Math.cos(p.yaw) * dir[1] <= P.face) return;
  p.into = Math.max(p.into, speed);
  if (top > p.wallTop) { p.wallTop = top; p.wallDir = dir; }
}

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
  // 공중에서 낮은 턱에 걸리면 벽으로 보지 않고 그대로 딛고 넘어간다. 올라간 만큼 뛰어오르던 힘은 줄어든다
  if (!p.grounded && !p.climbing && !p.vault && rise > 0 && rise <= P.step && !blocked(solids, ...at(next, top))) {
    p[axis] = next; p.y = top; p.stepped += rise; p.vy = p.vy > 0 ? Math.sqrt(Math.max(0, p.vy * p.vy - 2 * P.gravity * rise)) : p.vy; p.hang = Math.max(p.hang, 0.2);      // 턱이 좁고 벽이 이어지면 그대로 오른다
    return;
  }
  p[axis] = limit;
  if (top < 60) touchWall(p, i === 0 ? [Math.sign(delta), 0] : [0, Math.sign(delta)], top, Math.abs(p[axis === 'x' ? 'vx' : 'vz']));
  p[axis === 'x' ? 'vx' : 'vz'] = 0;
}

// 벽을 오르다 튀어나온 턱에 머리가 닿으면 벽에서 조금 떨어져 턱 앞으로 비켜 올라간다. 너무 넓은 지붕이면 false
function slipPast(p, s, solids) {
  if (p.slip) return true;
  const [dx, dz] = p.wallDir, i = Math.abs(dx) > Math.abs(dz) ? 0 : 2, n = Math.sign(i ? dz : dx), at = i ? p.z : p.x;
  const to = (n > 0 ? s.min[i] - P.half : s.max[i] + P.half) - n * 0.01, gap = (at - to) * n;
  if (gap <= 0 || gap > P.lip || blocked(solids, i ? p.x : to, p.y, i ? to : p.z, p.h - 0.02)) return false;
  p.slip = { axis: i ? 'z' : 'x', to, dir: p.wallDir, top: p.wallTop, over: s.min[1], t: 0 }; return true;
}

// 지금 앉기를 누르면 슬라이딩이 되는지
export const canSlide = (p, noSlide = false) => !noSlide && p.grounded && !p.sliding && !p.low && p.slideCd === 0 && Math.hypot(p.vx, p.vz) > P.slideMin;
// input: { fwd, side: -1..1, jump(누른 순간), low(누르는 중), lowPress(누른 순간), aim, auto(벽을 보고 밀면 저절로 뛰어오름), noSlide, force(스킬이 정한 속도 [x, y, z], y가 null이면 중력대로) }
export function stepPlayer(p, input, solids, dt = DT) {
  // 꼭대기를 짚은 뒤에는 손을 떼도 끝까지 올라선다
  if (p.vault && (input.force || input.rope || (p.vault.t += dt) > 0.8)) p.vault = null;
  if (p.vault && input.jump) p.queue = true;                  // 넘어가는 중에 누른 점프는 올라선 뒤에 나간다
  if (p.vault) input = { ...input, fwd: 0, side: 0, jump: false, low: false, lowPress: false, aim: false };
  // 휴대폰: 오를 수 있는 벽을 보며 잠깐 밀고 있으면 저절로 뛴다
  const rise = p.wallTop - p.y;
  p.push = input.auto && p.grounded && input.fwd > 0.5 && rise > P.step && rise <= P.reach ? p.push + dt : 0;
  if (p.push > 0.09) { input = { ...input, jump: true }; p.push = 0; }
  if (p.grounded) { p.leapt = false; p.from = p.y; }
  p.into *= Math.exp(-(p.vault || p.climbing ? 0.2 : 4) * dt);
  p.hang = p.climbing && !p.vault ? P.hang : Math.max(0, p.hang - dt);
  p.grip = input.fwd > 0.3 ? P.grip : Math.max(0, p.grip - dt);
  if (input.jump || input.force || input.rope) p.leapt = true;
  p.jumped = p.slideStart = p.padded = false; p.landed = 0; p.wallTop = -Infinity;
  p.slideCd = Math.max(0, p.slideCd - dt); p.boost = Math.max(0, p.boost - dt);
  if (input.rope || input.force || p.vault) { p.boost = 0; p.flung = false; }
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
    const v = Math.min(p.boost > 0 ? P.padTop : P.slideCap, Math.max(speed, P.slideSpeed * scale));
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
    const a = (speed > P.run * scale * 1.15 && wl ? (p.boost > 0 ? P.padCarry : P.carry) : wl ? P.groundAccel : P.friction) * dt;
    if (e <= a) { p.vx = tx; p.vz = tz; } else { p.vx += (ex / e) * a; p.vz += (ez / e) * a; }
  } else if (wl) {
    // 공중에서는 이미 가진 속도를 깎지 않으므로 슬라이딩 점프가 멀리 나간다.
    const add = Math.min(P.airAccel * dt, Math.max(0, P.run * scale - (p.vx * wx + p.vz * wz)));
    const v0 = Math.hypot(p.vx, p.vz); p.vx += wx * add; p.vz += wz * add;
    const v1 = Math.hypot(p.vx, p.vz);
    if (!rope && v1 > v0 && v1 > P.run * scale) { const from = Math.max(v0, P.run * scale), k = Math.min(from + (v1 - from) * P.gain, Math.max(from, P.hop)) / v1; p.vx *= k; p.vz *= k; }
  }
  // 점프대로 얻은 관성은 시간이 지나면 풀린다. 이어 뛰어도 계속 남지 않는다
  if (p.flung && p.boost === 0) {
    const v = Math.hypot(p.vx, p.vz);
    if (v <= P.hop) p.flung = false; else { const k = Math.max(P.hop, v - P.padFade * dt) / v; p.vx *= k; p.vz *= k; }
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
  // 벽을 타는 동안에는 벽에 붙어 있고, 옆으로 가던 속도는 부드럽게 줄어 누르는 쪽으로 조금씩 움직인다
  if (p.climbing && !p.vault) {
    const [nx, nz] = p.wallDir, want = (cos * -nz - sin * nx) * input.side * P.side; let t = p.vx * -nz + p.vz * nx;
    t += (want - t) * (1 - Math.exp(-18 * dt)); const n = Math.max(0.8, p.vx * nx + p.vz * nz); p.vx = nx * n - nz * t; p.vz = nz * n + nx * t;
  }
  // 꼭대기 넘어가기: 몸을 끌어 올리고, 발이 올라오면 앞으로 딛는다
  if (p.vault) {
    const q = p.vault, up = q.top + 0.02 - p.y, k = up > 0.001 ? 1.2 : Math.max(4, Math.min(P.run, p.into * 0.95));       // 달려온 속도를 이어받는다
    p.vx = q.dir[0] * k; p.vz = q.dir[1] * k; p.grounded = false; p.air = P.coyote; p.jumpBuf = 0;
    p.vy = P.gravity * dt + (up > 0.001 ? Math.min(up / dt, 3.4 + 2.2 * Math.min(1, up)) : 0);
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

  if (p.slip && ((p.slip.t += dt) > 0.5 || p.grip <= 0 || force || rope)) p.slip = null;
  if (p.slip) { const q = p.slip, d = q.to - p[q.axis]; p[q.axis] += Math.sign(d) * Math.min(Math.abs(d), 5 * dt); p[`v${q.axis}`] = 0; }
  const ox = p.x, oy = p.y, oz = p.z, lifted = p.stepped;
  moveFlat(p, solids, 'x', p.vx * dt);
  moveFlat(p, solids, 'z', p.vz * dt);

  // 둥근 경기장의 벽
  if (solids.ring) {
    const r = Math.hypot(p.x, p.z), inner = solids.ring - P.half, rise = RING_TOP - p.y;
    if (r > inner && rise > 1e-6 && rise <= P.step && !p.climbing && !p.vault) { p.y = RING_TOP; p.stepped += rise; }
    const max = p.y < RING_TOP - 1e-6 ? inner : solids.rim - P.half;
    if (r > max) {
      const nx = p.x / r, nz = p.z / r, out = p.vx * nx + p.vz * nz;
      p.x = nx * max; p.z = nz * max;
      if (out > 0 && max === inner) touchWall(p, [nx, nz], RING_TOP, out);
      // 벽과 상자 사이의 좁은 틈으로 밀려들어가면 제자리에 둔다
      if (blocked(solids, p.x, p.y + 1e-6, p.z, p.h - 2e-6)) { p.x = ox; p.y = oy; p.z = oz; p.stepped = lifted; p.vx = p.vz = 0; }
      if (out > 0) { p.vx -= nx * out; p.vz -= nz * out; }
    }
  }

  if (p.slip) {
    p.wallTop = Math.max(p.wallTop, p.slip.top); p.wallDir = p.slip.dir;
    if (p[p.slip.axis] === p.slip.to && p.y + p.h > p.slip.over + 0.05) p.slip = null;      // 턱 앞으로 나왔으니 이제 턱에 붙어 오른다
  }
  // 벽 타기와 난간 오르기
  if (p.grounded) p.climb = P.climbTime;
  const left = p.wallTop - p.y, before = p.climbing;
  const reachable = p.wallTop - p.from <= P.reach, touching = !force && !rope && !p.vault && (!p.grounded || p.hang > 0) && p.grip > 0 && !input.aim && (p.leapt || input.auto || p.hang > 0) && left > (before ? 0 : P.step);
  // 꼭대기가 닿는 높이면 멈추지 않고 끝까지 이어서 오른다
  p.climbing = touching && (p.vy < 3 || before) && (p.climb > 0 || left <= P.mantle || reachable);
  // 뛰어오르던 힘에서 기어오르는 속도로 부드럽게 넘어가고, 닿지 않는 높은 벽에서는 힘이 빠지며 느려진다
  if (p.climbing) {
    const v = P.climbSpeed * (reachable || left <= P.mantle ? 1 : Math.max(0, p.climb / P.climbTime) ** 0.3);
    p.vy += (v - p.vy) * (1 - Math.exp(-(p.vy < 0 ? 24 : 16) * dt)) + P.gravity * dt; p.climb -= dt; p.sliding = false;
  }
  if (touching && !p.climbing && p.climb <= 0 && p.vy < -P.cling) p.vy = -P.cling;       // 너무 높은 벽에서는 붙은 채 천천히 내려온다
  if (p.climbing && left <= P.vault) {
    const [dx, dz] = p.wallDir;
    if (!blocked(solids, p.x + dx * 0.5, p.wallTop + 0.03, p.z + dz * 0.5, P.stand)) p.vault = { top: p.wallTop, dir: [dx, dz], y: p.y, t: 0, k: 0, gone: 0 };
  }
  if (p.vault) {
    const q = p.vault; q.k = Math.max(0, Math.min(1, (p.y - q.y) / Math.max(0.1, q.top - q.y))); if (p.y >= q.top) q.gone += Math.hypot(p.vx, p.vz) * dt;
    if (q.gone > 0.6) { p.vault = null; if (p.queue) { p.jumpBuf = P.buffer; p.leapt = true; } p.queue = false; } else p.climbing = true;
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
    else {
      ny = Math.min(ny, s.min[1] - p.h);
      if (p.vault || !(p.climbing || (p.grip > 0 && p.leapt && p.wallTop - p.y > P.step)) || !slipPast(p, s, solids)) p.vy = 0;
    }
  }
  if (solids.ring && ny < RING_TOP && p.y >= RING_TOP - 1e-6 && Math.hypot(p.x, p.z) > solids.ring - P.half + 1e-4) { ny = RING_TOP; if (!was) p.landed = Math.max(0, -p.vy); p.vy = 0; p.grounded = true; }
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
    const v = Math.hypot(p.vx, p.vz);
    if (v > 1) { const k = Math.max(v, Math.min(P.padTop, v * P.padPush)) / v; p.vx *= k; p.vz *= k; p.boost = P.padTime; p.flung = true; }      // 가만히 서 있으면 위로만 뜬다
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

export function rayWorld(o, d, solids) {
  let best = null;
  for (const s of solids) {
    const h = rayBox(o, d, s.min, s.shown || s.max);
    if (h && (!best || h.t < best.t)) best = h;
  }
  if (best) { best.normal = [0, 0, 0]; best.normal[best.axis] = best.sign; }
  if (solids.ring) {                                          // 둥근 벽 안쪽, 그 위 앞길 바닥, 앞길 바깥벽
    const a = d[0] ** 2 + d[2] ** 2, b = o[0] * d[0] + o[2] * d[2], near = (t) => t > 0 && (!best || t < best.t);
    for (const [r, top] of [[solids.ring, RING_TOP], [solids.rim, RIM_WALL]]) {
      const q = b * b - a * (o[0] ** 2 + o[2] ** 2 - r * r); if (a < 1e-9 || q < 0) continue;
      const t = (-b + Math.sqrt(q)) / a;
      if (near(t) && o[1] + d[1] * t < top) best = { t, normal: [-(o[0] + d[0] * t) / r, 0, -(o[2] + d[2] * t) / r] };
    }
    const t = (RING_TOP - o[1]) / d[1], r = Math.hypot(o[0] + d[0] * t, o[2] + d[2] * t);
    if (d[1] < 0 && near(t) && r > solids.ring && r < solids.rim) best = { t, normal: [0, 1, 0] };
  }
  return best;
}
