// 맵 목록. 한쪽 절반(half)만 만들고 180도 돌려 반대쪽을 채우므로 양쪽이 늘 공평하다.
// 상자: x, z 중심 / w, d 가로, 세로 / y 바닥 / h 높이 / c 재질 / edge: 맵의 가장 바깥 벽(위에 설 수는 있고 밖으로는 못 나감)
import * as old from './map.js';
import { solidsOf } from './physics.js';

const turn = (b) => ({ ...b, x: -b.x, z: -b.z, side: 1 });
const both = (list) => [...list.map((b) => ({ ...b, side: 0 })), ...list.map(turn)];
const box = (c, x, z, w, d, h, y = 0, more) => ({ c, x, z, w, d, h, y, ...more });
const frame = (x, z, h, c, floor, edge = true) => [
  box(floor, 0, 0, x * 2, z * 2, 1, -1),
  ...[-1, 1].flatMap((s) => [box(c, s * (x + 0.5), 0, 1, z * 2 + 2, h, 0, { edge }), box(c, 0, s * (z + 0.5), x * 2, 1, h, 0, { edge })]),
];
// (x, z)에서 (dx, dz) 방향으로 내려가는 계단
const stairs = (c, x, z, dx, dz, width, height) => Array.from({ length: Math.round(height / 0.4) - 1 }, (_, i) =>
  box(c, x + dx * (0.3 + i * 0.6), z + dz * (0.3 + i * 0.6), dx ? 0.6 : width, dz ? 0.6 : width, height - 0.4 * (i + 1)));
const spot = (x, z, y = 0) => ({ x, y, z });
const both2 = (list) => list.flatMap((s) => [s, { x: -s.x, y: s.y, z: -s.z }]);       // 점프대도 대칭으로
const spawnPair = (z) => [{ x: 0, y: 0, z, yaw: 0 }, { x: 0, y: 0, z: -z, yaw: Math.PI }];
const mover = (axis, range, speed) => ({ move: { axis, range, speed } });

// 무너진 지하 구조. 아래(0m)는 좁은 통로, 위(3.2m)는 벽 윗길이고 나무 다리와 무대가 그 사이를 잇는다.
const ruin = (x, z, d, h = 3.2, w = 1.4) => box('ruin', x, z, w, d, h);
const gate = (x, z, d, w = 1.4) => box('ruin', x, z, w, d, 0.8, 2.4);              // 아래로 지나갈 수 있는 문 위쪽
const colosseum = {
  name: '콜로세움', trait: '좁은 지하 통로와 벽 윗길, 높낮이 싸움', theme: 'colosseum', ring: 18, rim: 20.6, reach: 21, core: 3.3, pads: both2([spot(9.9, 2.6)]), orbit: [17, 13],
  boxes: [
    box('earth', 0, 0, 40, 40, 1, -1),
    box('wood', 0, 0, 16.4, 2.2, 0.35, 2.95),                                       // 가운데 다리
    ...both([
      ruin(2.75, 4.4, 2.8), gate(2.75, 6.8, 2), ruin(2.75, 9.9, 4.2), ruin(2.75, 9, 1.4, 4.5),          // 중앙 통로의 벽
      ruin(-2.75, 3.2, 1.6, 2.2), ruin(-2.75, 7.6, 3.2), gate(-2.75, 10.2, 2), ruin(-2.75, 11.6, 0.8),
      ruin(7.5, 0.4, 6.4), gate(7.5, 4.6, 2), ruin(7.5, 7.6, 4), ruin(7.5, 7.4, 1.2, 4.3), ruin(-7.5, 6, 3.6, 2.2), ruin(-7.5, 9.8, 4),
      ruin(12.3, -1.5, 7), ruin(12.3, 5.6, 3, 1.7), ruin(12.3, 1.4, 1.2, 4.4), ruin(-12.3, 7.6, 3.4),
      box('ruin', 9.9, 7.9, 3.4, 1.2, 2.2), box('ruin', -10, 3.6, 3, 1, 1.3), box('ruin', 15.6, -1, 3, 1.2, 3.2),   // 통로를 끊는 벽
      box('wood', 0, 11.3, 16.4, 2.4, 0.3, 3),                                       // 무대
      box('ruin', 0, 13.1, 7, 1.1, 4.4), ...stairs('ruin', 5.6, 12.5, 0, 1, 2.2, 3.2),
      box('marble', -1.1, 6.2, 1.3, 1.1, 1.1), box('marble', 5.2, 7.2, 1.3, 1.1, 1.1), box('marble', -5.2, 4.6, 1.2, 1.4, 1.2), box('marble', 15, 6, 1.4, 1.4, 1.3),
      box('marble', -5, 11.2, 1.5, 0.9, 1.1, 3.3), box('column', -9.8, 13.2, 1, 1, 3.6), box('column', 14.6, -6.4, 1, 1, 3.6),
    ]),
  ],
  spawns: spawnPair(15.6),
  items: [spot(-5.1, 7.4), spot(5.1, 2.6), spot(14.8, 2.6), spot(0.9, 11, 3.3), spot(-10, 6), spot(7.5, 1.9, 3.2)],
  targets: [spot(0, 8.6), { ...spot(-5.1, 0.4), ...mover('z', 1.8, 1.2), armed: true }, { ...spot(4.6, 0, 3.3), ...mover('x', 2, 1), armed: true }, spot(10, 5),
    { ...spot(0, -5.4), ...mover('z', 1.6, 1.1), armed: true }, { ...spot(-4.6, -11.2, 3.3), ...mover('x', 1.8, 0.9), armed: true }, spot(9.8, -7), spot(-14.8, -3)],
};

const canyon = {
  name: '붉은 협곡', trait: '넓은 개활지, 먼 거리 싸움', theme: 'canyon', reach: 41, core: 3.2, pads: both2([spot(3.2, -2.5)]), orbit: [27, 15],
  boxes: [
    ...frame(24, 34, 9, 'rock', 'dust', 'sheer'),
    box('train', 0, 0, 3, 12, 3.2),
    ...both([
      box('rock', 0, 25.5, 7, 1.6, 2.6), box('rock', -10, 20, 5, 2.4, 2.4), box('rock', 11, 19, 3, 3, 1.5),
      box('rock', -17, 11, 4, 5, 3), box('rock', 5.5, 11, 2.6, 2.4, 1.3), box('rock', 17.5, 7, 3, 3.4, 2.4),
      box('crate', -7, 4, 1.6, 1.6, 1.3), box('crate', 1.5, 8, 1.4, 1.4, 1.3),
    ]),
  ],
  spawns: spawnPair(30),
  items: [spot(-20, 4), spot(3.5, 3), spot(12, 12), spot(-6, 14), spot(20, 16), spot(-17, 11, 3)],
  targets: [spot(-4, 17), { ...spot(9, 14.8), ...mover('x', 3, 1.5) }, { ...spot(-12, 5), ...mover('z', 3, 1.2), armed: true }, spot(0, -3, 3.2),
    { ...spot(11, -7), ...mover('x', 3, 1.2), armed: true }, { ...spot(-6, -16), ...mover('x', 3, 1.1), armed: true }, spot(17, -11, 3), spot(-14, -22)],
};

const neon = {
  name: '네온 골목', trait: '좁은 길과 많은 엄폐물, 근접전', theme: 'neon', reach: 28, core: 2.6, pads: both2([spot(0, 3.4)]), orbit: [13, 15],
  boxes: [
    ...frame(15, 22, 8, 'facade', 'asphalt'),
    box('kiosk', 0, 0, 2.4, 2.4, 2.6),
    ...both([
      box('facade', -6.5, 9, 5, 8, 6), box('facade', 6, 10, 4, 9, 6),                      // 지붕에도 올라갈 수 있다
      box('metal', 0, 17.2, 5, 0.8, 2.4), box('metal', 1.8, 7, 2.4, 1.2, 1.3), box('kiosk', -2.6, 11, 1.6, 1.4, 2.7), box('crate', 2.4, 13.6, 1.4, 1.4, 1.2),
      box('kiosk', 14, 10, 1.6, 3, 2.3), box('crate', 9.8, 6.4, 1.4, 1.4, 1.2), box('metal', 11.2, 15.5, 3, 0.8, 1.3),
      box('metal', -13.4, 8, 2, 4, 1.3), box('crate', -10.2, 12.6, 1.5, 1.5, 1.2), box('metal', -11, 2, 3.2, 1.1, 1.3),
      box('kiosk', 7.5, 2.9, 1.4, 2.6, 2.7), box('crate', -5, 2, 1.4, 1.4, 1.2),
    ]),
  ],
  spawns: spawnPair(20),
  items: [spot(-12, 5), spot(3, 3.5), spot(11.5, 12), spot(-2.4, 8), spot(-13, 14.5), spot(9.5, 0)],
  targets: [spot(0, 12.6), { ...spot(-10.5, 9.5), ...mover('z', 1.5, 1.4) }, { ...spot(11, 4), ...mover('x', 2, 1.4), armed: true }, spot(-3, -2.6),
    { ...spot(0, -5), ...mover('x', 2.8, 1.2), armed: true }, { ...spot(11.5, -10), ...mover('z', 1.6, 1), armed: true }, spot(-10.5, -9.5), spot(0.5, -13)],
};

const island = {
  name: '하얀 섬마을', trait: '지붕과 다리, 높낮이 싸움', theme: 'island', reach: 33, core: 3.2, pads: both2([spot(7, 3)]), orbit: [18, 15],
  boxes: [
    ...frame(18, 25, 4.5, 'plaster', 'tile'),
    box('wood', 0, 0, 26, 2.8, 0.4, 2.8), box('plaster', 0, 0, 2.4, 2.4, 2.8),
    ...both([
      box('plaster', -15.5, 0, 5, 7, 3.2), ...stairs('tile', -15.5, 3.5, 0, 1, 3, 3.2),
      box('plaster', -9, 13, 6, 5.6, 3.2), ...stairs('tile', -6, 13, 1, 0, 2.4, 3.2),
      box('tile', 9, 9, 5, 4, 1.6), box('tile', 9, 11.5, 3, 1, 0.8), box('plaster', 13, 16.5, 4, 4, 3.2),
      box('planter', 3.6, 6.5, 3.4, 1.2, 1.1), box('planter', -5.5, 5.6, 1.2, 3, 1.1), box('planter', 5, 14.5, 2.6, 1.2, 1.1),
      box('plaster', 0, 19, 6, 1, 2.6),
    ]),
  ],
  spawns: spawnPair(23),
  items: [spot(-15.5, -1, 3.2), spot(4, 0, 3.2), spot(-9, 14, 3.2), spot(9, 9, 1.6), spot(-15, 14), spot(3, 3.4)],
  targets: [spot(-2, 9), { ...spot(12, 4), ...mover('x', 3, 1.3) }, { ...spot(-3, 0, 3.2), ...mover('x', 5, 1.2), armed: true }, spot(9, 9, 1.6),
    { ...spot(0, -8.5), ...mover('x', 2, 1.1), armed: true }, { ...spot(9, -13, 3.2), ...mover('x', 2, 0.9), armed: true }, spot(-3, -15), spot(15.5, 0, 3.2)],
};

const yard = { name: '훈련 경기장', trait: '상자와 단상이 있는 기본 맵', theme: 'yard', reach: 35, core: 4.5, pads: both2([spot(-12.7, 11)]), orbit: [19, 12],
  boxes: old.boxes, spawns: old.spawns, items: old.itemSpots, targets: old.targetSpots };

export const MAPS = { colosseum, canyon, neon, island, yard };
for (const m of Object.values(MAPS)) { m.solids = solidsOf(m.boxes, m.ring, m.rim); m.solids.pads = m.pads; }
export const isMap = (id) => typeof id === 'string' && Object.hasOwn(MAPS, id);
