// 무기 수치표. 밸런스를 바꾸려면 이 파일만 고치면 된다.
// 기준: 보호막 100 + 체력 100인 상대를 머리만 맞혀도 최소 1초, 몸만 맞히면 1.2~1.7초에 쓰러뜨린다.
//  mag 장탄 / reserve 예비 탄약 / interval 발사 간격(초) / reload 재장전(초, shell이면 한 발마다)
//  spread 서서 쏠 때, aimSpread 조준할 때의 탄 퍼짐(라디안) / bloom 연사할수록 더해지는 퍼짐
//  kick 위로, side 옆으로 튀는 반동 / speed 총알 속도(m/s, 날아가는 총알 방식일 때만)
//  near~far 사이에서 피해가 1배에서 fall배로 줄어든다 / move 이동 속도 배율
import { INJURY } from './vitals.js';
const base = { pellets: 1, auto: true, zoom: 1.35, scope: false, shell: false, move: 1, ads: 18, equip: 0.55,
  moveSpread: 0.008, airSpread: 0.028, near: 25, far: 50, fall: 0.8 };

export const WEAPONS = Object.fromEntries([
  { id: 'ar', slot: 0, name: '돌격소총', role: '모든 거리에서 무난해요.', mag: 30, reserve: 120, interval: 0.1, reload: 1.9,
    body: 12.25, head: 16.62, spread: 0.006, aimSpread: 0.0012, bloom: 0.0022, bloomMax: 0.016, kick: 0.0085, side: 0.003, speed: 220, sound: [1, 0.14, 0.55] },
  { id: 'smg', slot: 0, name: '기관단총', role: '빠르게 움직이며 가까이서 싸워요.', mag: 36, reserve: 180, interval: 0.0667, reload: 1.6,
    body: 8.75, head: 11.38, spread: 0.009, aimSpread: 0.004, bloom: 0.0013, bloomMax: 0.013, moveSpread: 0.003, airSpread: 0.016, kick: 0.0055, side: 0.003,
    speed: 150, near: 10, far: 26, fall: 0.55, move: 1.08, ads: 24, equip: 0.45, sound: [1.35, 0.1, 0.42] },
  { id: 'lmg', slot: 0, name: '경기관총', role: '오래 쏠 수 있지만 무겁고 재장전이 느려요.', mag: 75, reserve: 150, interval: 0.092, reload: 4.2,
    body: 12.25, head: 15.75, spread: 0.016, aimSpread: 0.0022, bloom: 0.0011, bloomMax: 0.012, moveSpread: 0.016, kick: 0.0095, side: 0.0045,
    speed: 210, move: 0.84, ads: 10, equip: 0.75, zoom: 1.5, sound: [0.85, 0.16, 0.6] },
  { id: 'sniper', slot: 0, name: '저격소총', role: '머리를 맞히면 거의 쓰러져요. 총알이 날아가니 움직이는 상대는 조금 앞을 쏘세요.', flies: true, auto: false, mag: 5, reserve: 25, interval: 1.3, reload: 2.8,
    body: 96.25, head: 157.5, spread: 0.07, aimSpread: 0, bloom: 0, bloomMax: 0, moveSpread: 0.02, airSpread: 0.06, kick: 0.055, side: 0.006,
    speed: 200, near: 60, far: 80, fall: 1, move: 0.9, ads: 10, equip: 0.7, zoom: 3.6, scope: true, sound: [0.6, 0.4, 0.85] },
  { id: 'dmr', slot: 0, name: '지정사수소총', role: '한 발씩 정확하게, 중장거리용이에요.', auto: false, mag: 12, reserve: 60, interval: 0.25, reload: 2.2,
    body: 30.62, head: 42.88, spread: 0.02, aimSpread: 0.0006, bloom: 0.006, bloomMax: 0.02, moveSpread: 0.012, kick: 0.024, side: 0.005,
    speed: 300, near: 45, far: 70, fall: 0.9, move: 0.95, ads: 14, zoom: 2.2, scope: true, sound: [0.8, 0.22, 0.65] },
  { id: 'shotgun', slot: 0, name: '산탄총', role: '코앞에서 가장 강해요. 한 발씩 장전해요.', auto: false, pellets: 10, shell: true, mag: 6, reserve: 30, interval: 1.05, reload: 0.5,
    body: 9.62, head: 11.38, spread: 0.045, aimSpread: 0.034, bloom: 0, bloomMax: 0, moveSpread: 0.004, airSpread: 0.01, kick: 0.045, side: 0.008,
    speed: 140, near: 7, far: 18, fall: 0.25, move: 0.98, zoom: 1.2, sound: [0.55, 0.3, 0.8] },
  { id: 'pistol', slot: 1, name: '권총', role: '빨리 꺼내고 빨리 장전하는 보조 무기예요.', auto: false, mag: 15, reserve: 60, interval: 0.15, reload: 1.3,
    body: 17.5, head: 24.5, spread: 0.008, aimSpread: 0.003, bloom: 0.005, bloomMax: 0.02, moveSpread: 0.004, kick: 0.015, side: 0.004,
    speed: 130, near: 15, far: 35, fall: 0.65, move: 1.08, ads: 24, equip: 0.27, zoom: 1.2, sound: [1.5, 0.12, 0.45] },
  { id: 'revolver', slot: 1, name: '리볼버', role: '느리지만 한 발이 묵직한 보조 무기예요.', auto: false, mag: 6, reserve: 30, interval: 0.42, reload: 2.4,
    body: 39.38, head: 57.75, spread: 0.012, aimSpread: 0.0015, bloom: 0.012, bloomMax: 0.03, moveSpread: 0.008, kick: 0.045, side: 0.008,
    speed: 170, near: 20, far: 45, fall: 0.7, move: 1.04, ads: 18, equip: 0.4, zoom: 1.3, sound: [0.75, 0.28, 0.7] },
  // 맨손. 느리고 약하지만 맞은 상대를 밀쳐 낸다. reach 닿는 거리, windup 뻗는 시간, knock 밀치는 속도, lift 띄우는 속도
  { id: 'fist', slot: 2, name: '맨손', role: '느리고 약하지만 상대를 밀쳐 내요. 몸이 가장 가벼워요.', melee: true, auto: true, mag: Infinity, reserve: 0, interval: 0.75, reload: 1,
    body: 18, head: 24, spread: 0, aimSpread: 0, bloom: 0, bloomMax: 0, moveSpread: 0, airSpread: 0, kick: 0, side: 0, speed: 100, near: 3, far: 4, fall: 1, move: 1.1, equip: 0.3, zoom: 1,
    reach: 1.95, windup: 0.16, knock: 8.5, lift: 3.6, sound: [1, 0.1, 0.1] },
  // 손에 든 투척물. 쏘기를 누르면 던지고, 던진 뒤에는 앞서 들던 무기로 돌아간다. melee: 총알을 쓰지 않는 무기
  { id: 'nade', slot: 3, name: '투척물', role: '들고 있다가 날아갈 길을 보며 던져요.', melee: true, thrown: true, auto: false, mag: Infinity, reserve: 0, interval: 0.5, reload: 1,
    body: 0, head: 0, spread: 0, aimSpread: 0, bloom: 0, bloomMax: 0, moveSpread: 0, airSpread: 0, kick: 0, side: 0, speed: 100, near: 3, far: 4, fall: 1, move: 1.08, equip: 0.3, zoom: 1, sound: [1, 0.1, 0.1] },
].map((w) => [w.id, { ...base, ...w }]));

// 쏜 뒤 다음 발까지 나는 소리 [쏜 뒤 지난 시간(초), 소리]. 마지막 소리가 나면 바로 쏠 수 있다.
export const CYCLE = {
  sniper: [[0.32, 'boltUp'], [0.46, 'boltBack'], [0.86, 'boltShut'], [1.3, 'ready']],
  dmr: [[0.08, 'slam'], [0.25, 'ready']],
  shotgun: [[0.44, 'pumpBack'], [0.7, 'pumpFwd'], [1.05, 'ready']],
  revolver: [[0.36, 'cock']],
};

// 총을 바꿀 때: 들고 있던 것을 내리는 시간(초). 그 뒤 equip 동안 새 총을 꺼내 든다.
export const HOLSTER = 0.16;
export const isWeapon = (id) => typeof id === 'string' && Object.hasOwn(WEAPONS, id);

// 부위별 피해. 머리는 총마다 정해 둔 값(head), 나머지는 몸통(body)에 곱한다.
export const PART_DAMAGE = { torso: 1, arm: 0.85, leg: 0.75 };
export function damageAt(w, part, dist) {
  const k = Math.min(1, Math.max(0, (dist - w.near) / (w.far - w.near)));
  return (part === 'head' ? w.head : w.body * (PART_DAMAGE[part] ?? 1)) * (1 - k * (1 - w.fall));
}

export const createGun = (w = WEAPONS.ar) =>
  ({ w, ammo: w.mag, reserve: w.reserve, cd: 0, reloading: 0, bloom: 0, streak: 0 });

// 전술 재장전: 탄창에 탄이 남아 있으면 노리쇠를 당기지 않아 더 빠르다. 값은 장전 동작에서 새 탄창이 들어간 때(0~1).
// 여기 없는 총은 같은 동작을 조금 빠르게 하고, 산탄총은 원래 한 발씩 넣는다
const SEATED = { ar: 0.67, smg: 0.62, dmr: 0.68, pistol: 0.6 }, RAISE = 0.13, BRISK = 0.82;
export const reloadTime = (w, tactical) => w.reload * (!tactical || w.shell ? 1 : SEATED[w.id] ? SEATED[w.id] + RAISE : BRISK);
// 장전 동작의 어디쯤인지 { k: 동작의 진행(0~1), rest: 총을 다시 드는 정도(0~1) }. t는 장전을 시작하고 지난 시간
export function reloadAt(w, t, tactical) {
  const c = tactical && !w.shell ? SEATED[w.id] : 0, k = t / w.reload;
  return !tactical || w.shell ? { k, rest: 0 } : !c ? { k: k / BRISK, rest: 0 } : { k: Math.min(k, c), rest: Math.max(0, Math.min(1, (k - c) / RAISE)) };
}
export const loadState = (g) => (g.reloading > 0 ? reloadAt(g.w, g.loadTime - g.reloading, g.tactical) : { k: 0, rest: 0 });
export function startReload(g) {
  if (g.reloading > 0 || g.ammo === g.w.mag || g.reserve === 0) return false;
  g.tactical = g.ammo > 0; g.reloading = g.loadTime = reloadTime(g.w, g.tactical); return true;
}

// trigger 누르는 중, fresh 방금 누름. 결과: 'shot' | 'empty' | 'reloaded' | 'shell' | null
export function stepGun(g, trigger, dt, fresh = trigger) {
  g.cd = Math.max(0, g.cd - dt);
  g.bloom = Math.max(0, g.bloom - 0.045 * dt);
  if (!trigger) g.streak = Math.max(0, g.streak - 25 * dt);
  if (g.reloading > 0) {
    if (g.w.shell && fresh && g.ammo > 0) g.reloading = 0;            // 산탄총은 장전하다 바로 쏠 수 있다
    else {
      g.reloading -= dt;
      if (g.reloading > 0) return null;
      g.reloading = 0;
      const n = g.w.shell ? 1 : Math.min(g.w.mag - g.ammo, g.reserve);
      g.ammo += n; g.reserve -= n;
      if (g.w.shell && g.ammo < g.w.mag && g.reserve > 0) { g.reloading = g.loadTime = g.w.reload; return 'shell'; }
      return 'reloaded';
    }
  }
  if (!(g.w.auto ? trigger : fresh) || g.cd > 1e-6) return null;
  if (g.ammo === 0) return 'empty';
  g.ammo--; g.cd = g.w.interval; g.streak++;
  return 'shot';
}

// injured: 팔 부상(0~1). 슬라이딩 중에는 조준해도 탄이 퍼진다.
export const SLIDE = { spread: 0.024, aim: 0.013 };
export function spreadOf(g, p, aiming, injured = 0) {
  const extra = (injured ? injured * (aiming ? INJURY.arm.aim : INJURY.arm.spread) : 0) + (p.sliding ? (aiming ? SLIDE.aim : SLIDE.spread) : 0);
  const w = g.w, moving = Math.min(1, Math.hypot(p.vx, p.vz) / 7.5);
  if (!p.grounded) return w.spread + w.airSpread + g.bloom + extra;
  if (aiming) return w.aimSpread + (g.bloom + w.moveSpread * moving) * 0.25 + extra;
  return (w.spread + w.moveSpread * moving) * (p.low && !p.sliding ? 0.75 : 1) + g.bloom + extra;
}

// 반동. 옆 방향은 연사할수록 좌우로 천천히 흔들려서 손으로 따라잡을 수 있다.
export const recoilOf = (g, aiming, rand = Math.random) => ({
  up: g.w.kick * (aiming ? 0.6 : 1),
  side: g.w.side * (Math.sin(g.streak * 0.55) + (rand() - 0.5) * 0.8) * (aiming ? 0.6 : 1),
});
