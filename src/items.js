import { V } from './vitals.js';

// time 쓰는 시간, after 다 쓴 뒤 총을 다시 들 때까지 쏘지 못하는 시간
export const ITEMS = {
  cell: { name: '에너지 셀', stat: 'shield', amount: 25, time: 1.5, after: 0.45 },
  bandage: { name: '붕대', stat: 'hp', amount: 25, time: 4.5, after: 0.7 },
  mid: { name: '중형 보호막', stat: 'shield', amount: 50 },      // 맵 곳곳에 무작위로 나온다. 닿는 즉시 보호막이 찬다
  ammo: { name: '탄약 상자' },                       // 닿는 즉시 예비 탄약을 채운다
  core: { name: '강화 셀' },                         // 맵 중앙에 나온다. 닿는 즉시 보호막이 100이 된다
};
export const RULES = { every: 12, first: 4, maxPairs: 3, carry: 4, start: { cell: 3, bandage: 2 }, reach: 1.1 };

export const createBag = () => ({ ...RULES.start, mid: 0, ammo: 0, core: 0, using: null, left: 0, after: 0 });
export const createField = () => ({ timer: RULES.first, list: [], nextId: 1, core: null });

// 무작위 자리에 아이템을 놓는다. 대결에서는 중형 보호막만 나온다. 반대편 대칭 자리에도 같은 것을 놓아 두 사람에게 공평하다.
export function stepField(f, spots, dt, kinds = ['mid'], rand = Math.random) {
  f.timer -= dt;
  if (f.timer > 0) return;
  f.timer += RULES.every;
  const free = spots.map((_, i) => i).filter((i) => !f.list.some((q) => q.spot === i));
  if (!free.length || spots.length - free.length >= RULES.maxPairs) return;
  const spot = free[Math.floor(rand() * free.length)];
  const kind = kinds[Math.floor(rand() * kinds.length)], s = spots[spot];
  for (const m of [1, -1]) f.list.push({ id: f.nextId++, spot, kind, x: s.x * m, y: s.y, z: s.z * m });
}

// 중앙 강화 셀. 처음에는 first초 뒤, 집어 간 다음에는 again초 뒤에 다시 나온다. 나온 순간 true
export function stepCore(f, spot, first, again, dt) {
  if (f.list.some((q) => q.kind === 'core')) { f.core = again; return false; }
  f.core = (f.core ?? first) - dt;
  if (f.core > 0) return false;
  f.core = again; f.list.push({ id: f.nextId++, spot: 'core', kind: 'core', ...spot }); return true;
}

// 훈련장의 고정 자리. 집어 가면 3초 뒤 다시 채워진다.
export function stepStations(f, stations, dt) {
  f.wait ??= stations.map(() => 0);
  stations.forEach((s, i) => {
    if (f.list.some((q) => q.spot === i)) { f.wait[i] = 3; return; }
    f.wait[i] -= dt;
    if (f.wait[i] <= 0) { f.wait[i] = 3; f.list.push({ id: f.nextId++, spot: i, ...s }); }
  });
}

export const nearItem = (f, bag, p) => f.list.find((q) => bag[q.kind] < RULES.carry &&
    Math.hypot(q.x - p.x, q.z - p.z) < RULES.reach && Math.abs(q.y - p.y) < 1.5);

export function takeItem(f, id) {
  const i = f.list.findIndex((q) => q.id === id);
  return i < 0 ? null : f.list.splice(i, 1)[0].kind;
}

export function pickUp(f, bag, p) {
  const q = nearItem(f, bag, p);
  if (!q) return null;
  bag[q.kind]++; return takeItem(f, q.id);
}

// 'start' | 'cancel' | 'none'(없음) | 'full'(이미 가득)
export function useItem(bag, kind, v) {
  if (v.hp <= 0) return 'none';
  if (bag.after > 0) return 'wait';
  if (bag.using === kind) { bag.using = null; return 'cancel'; }
  if (!bag[kind]) return 'none';
  if (v[ITEMS[kind].stat] >= V[ITEMS[kind].stat]) return 'full';
  bag.using = kind; bag.left = ITEMS[kind].time; return 'start';
}

// 다 쓴 순간 그 종류를 돌려준다. 끝까지 써야 한 개가 줄어든다.
export function stepBag(bag, v, dt) {
  bag.after = Math.max(0, bag.after - dt);
  if (!bag.using) return null;
  if (v.hp <= 0) { bag.using = null; return null; }
  bag.left -= dt;
  if (bag.left > 0) return null;
  const kind = bag.using, it = ITEMS[kind];
  bag.using = null; bag[kind]--; bag.after = it.after;
  v[it.stat] = Math.max(v[it.stat], Math.min(V[it.stat], v[it.stat] + it.amount));
  return kind;
}
