// 영웅 6명과 스킬. 이름, 무장 조합, 스킬 수치는 모두 여기서 고친다.
// 영웅은 라운드 준비 시간에 한 대결에 한 번만, 무장은 준비 시간마다 바꿀 수 있다. 한 영웅의 두 무장은 주 무기가 서로 다르다.
import { RING_TOP, lookDir, rayBox, rayWorld } from './physics.js';

export const HEROES = {
  swift: { name: '제비', kind: '기동형', skill: 'wire', color: 0x4fb7e8, tip: '위로 빠져 회복하고, 다른 각도에서 다시 들어가요.',
    loads: [{ name: '근접 습격', primary: 'shotgun', secondary: 'pistol', throwable: 'smoke' }, { name: '고지 견제', primary: 'dmr', secondary: 'pistol', throwable: 'flash' }] },
  guard: { name: '돌담', kind: '수비형', skill: 'coat', color: 0xd9a441, tip: '얼음을 두르고 먼저 맞붙어요. 깨질 때 상대가 가까이 있으면 다치고 느려져요.',
    loads: [{ name: '진지 사수', primary: 'lmg', secondary: 'pistol', throwable: 'tear' }, { name: '길목 저격', primary: 'sniper', secondary: 'revolver', throwable: 'fire' }] },
  rush: { name: '번개', kind: '돌진형', skill: 'dash', color: 0xe0574f, tip: '회복 소리가 들리면 파고들어 끊어요.',
    loads: [{ name: '몰아치기', primary: 'smg', secondary: 'revolver', throwable: 'flash' }, { name: '정면 압박', primary: 'ar', secondary: 'pistol', throwable: 'frag' }] },
  shade: { name: '그림자', kind: '은신형', skill: 'cloak', color: 0x9a7be0, tip: '모습을 감추고 옆이나 뒤로 돌아가 먼저 쏘세요.',
    loads: [{ name: '그늘 습격', primary: 'smg', secondary: 'pistol', throwable: 'smoke' }, { name: '숨은 사수', primary: 'dmr', secondary: 'revolver', throwable: 'flash' }] },
  pulse: { name: '펄스', kind: '탐지형', skill: 'pulse', color: 0x35c9a5, tip: '벽 뒤와 연막 속의 상대를 찾아내고, 회복할 틈을 주지 마세요.',
    loads: [{ name: '추적', primary: 'ar', secondary: 'pistol', throwable: 'tear' }, { name: '구역 청소', primary: 'shotgun', secondary: 'revolver', throwable: 'fire' }] },
  hook: { name: '닻', kind: '고정형', skill: 'hook', color: 0x7fa0bd, tip: '빠져나가는 상대를 붙잡아 가까운 싸움으로 끌고 오세요.',
    loads: [{ name: '끌어와 쏘기', primary: 'shotgun', secondary: 'pistol', throwable: 'flash' }, { name: '붙잡고 버티기', primary: 'lmg', secondary: 'pistol', throwable: 'frag' }] },
};
export const isHero = (id) => typeof id === 'string' && Object.hasOwn(HEROES, id);

// windup은 상대가 보고 대처할 수 있는 준비 시간(초)
export const SKILLS = {
  wire: { name: '와이어', role: '26m 안의 벽이나 지붕에 줄을 걸어요. 달리던 속도에 당기는 힘이 더해져 휘어 날아가고, 점프로 놓으면 그대로 날아가요. 맞으면 끊겨요.', cooldown: 14, windup: 0.2, min: 3, range: 26, pull: 27, top: 20, sag: 0.5, slack: 1.2, time: 2.7 },
  // ice 임시 보호막. radius, damage, slow, k는 깨질 때의 냉기 충격, hitSlow, hitK는 첫 공격의 둔화(k는 속도 배율). 쿨타임은 얼음이 덮인 순간부터 잰다
  coat: { name: '얼음 코팅', role: '6초 동안 얼음이 몸을 덮어 피해를 40까지 먼저 막아요. 깨지면 4.5m 안의 상대가 15 피해를 받고 1.5초 동안 느려져요. 덮인 동안 처음 맞힌 상대도 1.2초 동안 느려져요.', cooldown: 25, windup: 0.4, time: 6, ice: 40, radius: 4.5, damage: 15, slow: 1.5, k: 0.75, hitSlow: 1.2, hitK: 0.8 },
  // 지금은 이 스킬을 쓰는 영웅이 없다(v12까지 돌담의 스킬). 얼음 기둥 n개. w 폭, d 두께, h 높이, hp는 기둥 하나의 내구도
  wall: { name: '얼음 장벽', role: '두꺼운 얼음 기둥 5개를 순식간에 세워요. 사람, 총알, 투척물을 모두 막고, 기둥마다 따로 부서져요. 자리를 미리 보고, 쏘기로 세우거나 조준으로 취소해요.', cooldown: 18, windup: 0.15, n: 5, w: 1.05, d: 0.8, h: 2.8, hp: 115, time: 7, ahead: 2.2, far: 9 },
  dash: { name: '돌진', role: '잠깐 웅크렸다가 바라보는 쪽으로 5m를 돌진하며 보호막을 20 채워요. 위를 보고 쓰면 위로도 솟아올라요. 피해는 없지만, 부딪힌 상대는 느려지고 회복이 끊겨요.', cooldown: 12, windup: 0.18, dist: 5, speed: 22, steep: 1, slow: 1.2, shield: 20 },
  cloak: { name: '은신', role: '0.8초 준비한 뒤 3.5초 동안 거의 투명해지고 발소리가 사라져요. 대신 조금 느려져요. 쏘거나 때리거나 던지면 풀리고, 음파에 걸려도 풀려요.', cooldown: 16, windup: 0.8, time: 3.5, move: 0.82 },
  pulse: { name: '음파 탐지', role: '음파 수류탄을 던져요. 닿은 자리에서 10m 안의 상대를 2초 동안 벽 너머로도 정확히 보여 줘요. 상대도 들켰다는 걸 알아요.', cooldown: 15, windup: 0.3, range: 10, time: 2 },
  // width 갈고리가 닿는 폭, pull 끌려오는 속도와 시간, near 이보다 가까이는 끌지 않음, slow 끌려온 뒤 느려지는 시간
  hook: { name: '갈고리', role: '앞으로 12m 갈고리를 쏴요. 맞은 상대를 끌어오고 0.8초 동안 거의 못 움직이게 해요. 와이어, 돌진, 은신도 끊어요.', cooldown: 15, windup: 0.25, range: 12, width: 0.55, pull: 15, time: 0.28, near: 2.2, slow: 0.8, hold: 0.25 },
};
export const HOOKED = 0.25;                                      // 갈고리에 맞은 뒤의 속도 배율
// 스킬을 쓰느라 쏠 수 없는 동안
export const casting = (s) => (s.phase === 'wind' ? s.kind !== 'wire' : s.phase === 'go' && s.kind === 'dash');
export const coated = (s) => s.kind === 'coat' && s.phase === 'go';
export const cloaked = (s) => s.kind === 'cloak' && s.phase === 'go';
export const SLOWED = 0.55;                                      // 돌진에 맞았을 때의 속도 배율

export const createSkill = (kind) => ({ kind, cd: 0, phase: null, t: 0, anchor: null, dir: null, up: 0, struck: false, len: 0, stuck: 0, bumped: false });

// 'ok' | 'cd'(쿨타임) | 'far'(걸 곳이 없음) | 'air'(공중에서는 못 세움) | 'busy'
export function startSkill(s, p, eye, solids) {
  const k = SKILLS[s.kind];
  if (s.phase) return 'busy';
  if (s.cd > 0) return 'cd';
  if (s.kind === 'wire') {
    const d = lookDir(p.yaw, p.pitch), h = rayWorld(eye, d, solids);
    if (!h || h.t > k.range || h.t < k.min) return 'far';
    s.anchor = eye.map((v, i) => v + d[i] * h.t);
  } else if (s.kind === 'wall') { if (!p.grounded) return 'air'; }
  else if (s.kind === 'dash') { const a = p.pitch > 0.15 ? Math.min(k.steep, p.pitch) : 0, c = Math.cos(a); s.dir = [-Math.sin(p.yaw) * c, -Math.cos(p.yaw) * c]; s.up = Math.sin(a); }              // 방향은 준비할 때 정해져서 옆으로 피할 수 있다
  s.cd = k.cooldown; s.phase = 'wind'; s.t = k.windup; s.bumped = false;
  return 'ok';
}

// 결과: { force: 이번 틱의 속도 또는 null, rope: 매달린 줄 또는 null, scale: 걷는 속도 배율, event: 'go' | 'ready' | 'end' | null }
export function stepSkill(s, p, dt, cut = false) {
  const k = SKILLS[s.kind], out = { force: null, rope: null, scale: 1, event: null };
  if (s.cd > 0 && (s.cd = Math.max(0, s.cd - dt)) === 0) out.event = 'ready';
  if (!s.phase) return out;
  const end = () => { s.phase = null; s.anchor = null; out.event = 'end'; };
  if (cut && (s.kind === 'wire' || s.kind === 'cloak' || s.kind === 'hook')) { end(); return out; }
  s.t -= dt;
  if (s.phase === 'wind') {
    out.scale = s.kind === 'dash' ? 0.4 : s.kind === 'cloak' ? k.move : 1;
    if (s.t > 0) return out;
    if (s.kind === 'wall') { end(); return out; }
    s.phase = 'go'; s.t = s.kind === 'dash' ? k.dist / k.speed : s.kind === 'hook' ? k.hold : s.kind === 'pulse' ? 0.4 : k.time; s.len = Infinity; s.stuck = 0; out.event = 'go'; if (s.kind === 'coat') { s.cd = k.cooldown; s.struck = false; }
    if (s.kind === 'wire' && p.grounded) p.vy = 4.5;            // 땅에서 걸면 가볍게 발을 뗀다. 달리던 속도는 그대로 남는다
  }
  if (s.kind === 'cloak') out.scale = k.move;
  if (s.kind === 'cloak' || s.kind === 'pulse' || s.kind === 'hook' || s.kind === 'coat') { if (s.t <= 0) end(); return out; }
  if (s.kind === 'dash') {
    if (s.t <= 0 || s.bumped) { p.vx = s.dir[0] * 6; p.vz = s.dir[1] * 6; if (s.up) p.vy = Math.min(p.vy, s.up * 5); end(); return out; }
    out.force = [s.dir[0] * k.speed, s.up ? s.up * k.speed : null, s.dir[1] * k.speed];
    return out;
  }
  // 줄은 짧아지기만 하고, 조금(slack) 늘어나는 탄력이 있다. 실제 움직임은 stepPlayer가 지금 속도, 당기는 힘, 중력을 더해 계산한다
  const len = Math.hypot(s.anchor[0] - p.x, s.anchor[1] - p.y - 0.9, s.anchor[2] - p.z);
  s.len = Math.min(s.len, len + k.slack); s.stuck = Math.hypot(p.vx, p.vy, p.vz) < 2.5 ? s.stuck + dt : 0;
  if (len < 1.5) p.vy = Math.max(p.vy, 4.5);                     // 건 곳에 닿으면 난간을 짚을 만큼만 떠오른다
  if (s.t <= 0 || len < 1.5 || s.stuck > 0.15) { end(); return out; }      // 놓은 뒤에도 속도가 이어진다
  out.rope = { anchor: s.anchor, len: s.len, pull: k.pull, top: k.top, sag: k.sag };
  return out;
}

// 얼음 장벽. 기둥 하나하나가 따로 부서지는 방벽이고, solids.barriers에 들어간다.
// 두 컴퓨터가 같은 자리 정보로 같은 기둥을 만들고, 각자 준 피해를 서로 알려 준다. id는 8의 배수
export function wallSpot(p, solids, id, ahead = SKILLS.wall.ahead) {
  const x = p.x - Math.sin(p.yaw) * ahead, z = p.z - Math.cos(p.yaw) * ahead, from = ahead > SKILLS.wall.ahead ? 1.4 : 0.5, at = from > 1 ? [x, p.y + from, z] : [p.x, p.y + from, p.z];
  const down = rayWorld(at, [0, -1, 0], solids);
  return { id, x, y: p.y + from - (down ? down.t : from), z, yaw: Math.atan2(Math.sin(p.yaw), Math.cos(p.yaw)) };
}
// 바라보는 바닥까지의 거리. 가까이는 ahead, 멀리는 far까지, 벽 앞에서 멈춘다
export function wallAhead(p, eyeHeight, solids) {
  const k = SKILLS.wall, want = p.pitch < -0.02 ? Math.min(k.far, eyeHeight / Math.tan(-p.pitch)) : k.far;
  const h = rayWorld([p.x, p.y + 1, p.z], [-Math.sin(p.yaw), 0, -Math.cos(p.yaw)], solids);
  return Math.max(k.ahead, Math.min(want, h ? h.t - 0.5 : k.far));
}
export function createWall(q, solids, mine) {
  const k = SKILLS.wall, list = [];
  for (let i = 0; i < k.n; i++) {
    const o = (i - (k.n - 1) / 2) * k.w, x = q.x + Math.cos(q.yaw) * o, z = q.z - Math.sin(q.yaw) * o, from = q.y + 1.2;
    if (solids.some((s) => x > s.min[0] && x < s.max[0] && z > s.min[2] && z < s.max[2] && from > s.min[1] && from < s.max[1])) continue;      // 맵의 벽 속에는 세우지 않는다
    if (solids.ring && from < RING_TOP && Math.hypot(x, z) > solids.ring) continue;
    const down = rayWorld([x, from, z], [0, -1, 0], solids);
    list.push({ id: q.id + i, i, x, y: down && down.t < 4 ? from - down.t : q.y, z, yaw: q.yaw, hp: k.hp, age: 0, mine });
  }
  return list;
}
export const barrierUp = (b) => b.hp > 0 && b.age >= SKILLS.wall.windup && b.age < SKILLS.wall.time;
const local = (b, x, z) => { const c = Math.cos(b.yaw), s = Math.sin(b.yaw); return [x * c - z * s, x * s + z * c]; };
export function rayBarrier(o, d, b) {
  const k = SKILLS.wall, [ox, oz] = local(b, o[0] - b.x, o[2] - b.z), [dx, dz] = local(b, d[0], d[2]);
  const h = rayBox([ox, o[1] - b.y, oz], [dx, d[1], dz], [-k.w / 2, 0, -k.d / 2], [k.w / 2, k.h, k.d / 2]);
  if (!h) return null;
  const c = Math.cos(b.yaw), s = Math.sin(b.yaw);
  return { t: h.t, normal: h.axis === 1 ? [0, h.sign, 0] : h.axis === 0 ? [c * h.sign, 0, -s * h.sign] : [s * h.sign, 0, c * h.sign] };
}
// 점(반지름 r)이 얼음 속인지
export const inIce = (solids, p, r) => (solids.barriers || []).some((b) => { if (!barrierUp(b)) return false; const k = SKILLS.wall, [x, z] = local(b, p[0] - b.x, p[2] - b.z); return Math.abs(x) < k.w / 2 + r && Math.abs(z) < k.d / 2 + r && p[1] + r > b.y && p[1] - r < b.y + k.h; });
// 사람을 얼음 밖으로 밀어낸다. from은 움직이기 전 자리. 위에 올라설 수도 있다
export function blockByIce(p, solids, from, half, stuck) {
  for (const b of solids.barriers || []) {
    if (!barrierUp(b)) continue;
    const k = SKILLS.wall, hw = k.w / 2 + half, hd = k.d / 2 + half, [x, z] = local(b, p.x - b.x, p.z - b.z), top = b.y + k.h;
    if (Math.abs(x) >= hw || Math.abs(z) >= hd || p.y >= top || p.y + p.h <= b.y) continue;
    if (p.y > top - 0.4 && p.vy <= 0) { if (!p.grounded) p.landed = -p.vy; p.y = top; p.vy = 0; p.grounded = true; continue; }
    const [fx, fz] = local(b, from.x - b.x, from.z - b.z), side = Math.abs(fx) >= hw - 1e-3 && Math.abs(fz) < hd - 1e-3;
    const nx = side ? hw * Math.sign(fx) : x, nz = side ? z : hd * (Math.sign(Math.abs(fz) > 0.01 ? fz : z) || 1), c = Math.cos(b.yaw), s = Math.sin(b.yaw);
    const wx = b.x + nx * c + nz * s, wz = b.z - nx * s + nz * c;
    if (stuck(wx, wz)) { if (!stuck(from.x, from.z)) { p.x = from.x; p.z = from.z; p.vx = p.vz = 0; } continue; }
    p.x = wx; p.z = wz;
    let [vx, vz] = local(b, p.vx, p.vz); if (side) { if (vx * nx < 0) vx = 0; } else if (vz * nz < 0) vz = 0;
    p.vx = vx * c + vz * s; p.vz = -vx * s + vz * c;
  }
}
