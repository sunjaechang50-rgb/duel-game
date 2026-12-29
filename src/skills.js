// 영웅 3명과 스킬. 이름, 무장 조합, 스킬 수치는 모두 여기서 고친다.
// 영웅은 한 대결 동안 고정하고, 두 무장은 라운드 준비 시간에 바꾼다. 주 무기 6종은 한 번씩만 나온다.
import { lookDir, rayBox, rayWorld } from './physics.js';

export const HEROES = {
  swift: { name: '제비', kind: '기동형', skill: 'wire', color: 0x4fb7e8, tip: '위로 빠져 회복하고, 다른 각도에서 다시 들어가요.',
    loads: [{ name: '근접 습격', primary: 'shotgun', secondary: 'pistol', throwable: 'smoke' }, { name: '고지 견제', primary: 'dmr', secondary: 'pistol', throwable: 'flash' }] },
  guard: { name: '돌담', kind: '수비형', skill: 'wall', color: 0xd9a441, tip: '벽 뒤에서 회복 시간을 벌고, 상대가 올 길을 정해요.',
    loads: [{ name: '진지 사수', primary: 'lmg', secondary: 'pistol', throwable: 'tear' }, { name: '길목 저격', primary: 'sniper', secondary: 'revolver', throwable: 'fire' }] },
  rush: { name: '번개', kind: '돌진형', skill: 'dash', color: 0xe0574f, tip: '회복 소리가 들리면 파고들어 끊어요.',
    loads: [{ name: '몰아치기', primary: 'smg', secondary: 'revolver', throwable: 'flash' }, { name: '정면 압박', primary: 'ar', secondary: 'pistol', throwable: 'frag' }] },
};
export const isHero = (id) => typeof id === 'string' && Object.hasOwn(HEROES, id);

// windup은 상대가 보고 대처할 수 있는 준비 시간(초)
export const SKILLS = {
  wire: { name: '와이어', role: '26m 안의 벽이나 지붕으로 날아가요. 줄이 보이고, 맞으면 끊겨요.', cooldown: 14, windup: 0.2, min: 3, range: 26, speed: 17, time: 1.8 },
  wall: { name: '방벽', role: '7초 동안 양쪽 총알을 모두 막는 벽을 세워요. 사람과 투척물은 지나가요.', cooldown: 18, windup: 0.4, w: 5, h: 2.6, hp: 180, time: 7, ahead: 1.8 },
  dash: { name: '돌진', role: '0.35초 준비한 뒤 6m를 돌진해요. 부딪힌 상대는 느려지고 회복이 끊겨요.', cooldown: 12, windup: 0.35, dist: 6, speed: 22, slow: 1.2 },
};
export const SLOWED = 0.55;                                      // 돌진에 맞았을 때의 속도 배율

export const createSkill = (kind) => ({ kind, cd: 0, phase: null, t: 0, anchor: null, dir: null, best: 0, stuck: 0, bumped: false });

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
  else s.dir = [-Math.sin(p.yaw), -Math.cos(p.yaw)];              // 방향은 준비할 때 정해져서 옆으로 피할 수 있다
  s.cd = k.cooldown; s.phase = 'wind'; s.t = k.windup; s.bumped = false;
  return 'ok';
}

// 결과: { force: 이번 틱의 속도 또는 null, scale: 걷는 속도 배율, event: 'go' | 'ready' | 'end' | null }
export function stepSkill(s, p, dt, cut = false) {
  const k = SKILLS[s.kind], out = { force: null, scale: 1, event: null };
  if (s.cd > 0 && (s.cd = Math.max(0, s.cd - dt)) === 0) out.event = 'ready';
  if (!s.phase) return out;
  const end = () => { s.phase = null; s.anchor = null; out.event = 'end'; };
  if (cut && s.kind === 'wire') { end(); return out; }
  s.t -= dt;
  if (s.phase === 'wind') {
    out.scale = s.kind === 'wire' ? 1 : 0.4;
    if (s.t > 0) return out;
    if (s.kind === 'wall') { end(); return out; }
    s.phase = 'go'; s.t = s.kind === 'wire' ? k.time : k.dist / k.speed; s.best = Infinity; s.stuck = 0; out.event = 'go';
  }
  if (s.kind === 'dash') {
    if (s.t <= 0 || s.bumped) { p.vx = s.dir[0] * 6; p.vz = s.dir[1] * 6; end(); return out; }
    out.force = [s.dir[0] * k.speed, null, s.dir[1] * k.speed];
    return out;
  }
  const d = s.anchor.map((v, i) => v - [p.x, p.y + 0.9, p.z][i]), len = Math.hypot(...d);
  if (len < s.best - 0.03) { s.best = len; s.stuck = 0; } else s.stuck += dt;
  if (s.t <= 0 || len < 1.2 || s.stuck > 0.12) { p.vy = Math.max(p.vy, 7); end(); return out; }     // 끝에서 살짝 튀어 올라 난간을 넘는다
  out.force = d.map((v) => (v / len) * k.speed);
  return out;
}

// 방벽. 두 컴퓨터가 같은 벽을 들고 있고, 각자 준 피해를 서로 알려 준다.
export function createBarrier(p, solids, id, mine) {
  const k = SKILLS.wall, x = p.x - Math.sin(p.yaw) * k.ahead, z = p.z - Math.cos(p.yaw) * k.ahead;
  const down = rayWorld([p.x, p.y + 0.5, p.z], [0, -1, 0], solids);
  return { id, x, y: p.y + 0.5 - (down ? down.t : 0.5), z, yaw: Math.atan2(Math.sin(p.yaw), Math.cos(p.yaw)), hp: k.hp, age: 0, mine };
}
export const barrierUp = (b) => b.hp > 0 && b.age >= SKILLS.wall.windup && b.age < SKILLS.wall.time;
export function rayBarrier(o, d, b) {
  const k = SKILLS.wall, c = Math.cos(b.yaw), s = Math.sin(b.yaw);
  const turn = (x, z) => [x * c - z * s, x * s + z * c];
  const [ox, oz] = turn(o[0] - b.x, o[2] - b.z), [dx, dz] = turn(d[0], d[2]);
  const h = rayBox([ox, o[1] - b.y, oz], [dx, d[1], dz], [-k.w / 2, 0, -0.06], [k.w / 2, k.h, 0.06]);
  return h && { t: h.t, normal: [s * Math.sign(-dz || 1), 0, c * Math.sign(-dz || 1)] };
}
