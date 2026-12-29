// 경기장. 한쪽 절반만 정의하고 180도 돌려 반대쪽을 만든다. 그래서 양쪽이 항상 공평하다.
// 상자 하나: x, z = 중심 / w, d = 가로, 세로 / y = 바닥 높이 / h = 높이 / c = 색 종류
import { solidsOf } from './physics.js';

export const SIZE = { x: 18, z: 28, wall: 7 };

const half = [
  { x: 0, z: 18.5, w: 10, d: 1, y: 0, h: 3.2, c: 'team' },        // 시작 지점 가림벽
  { x: 0, z: 4.4, w: 4, d: 0.8, y: 0, h: 1.125, c: 'stone' },     // 중앙 계단
  { x: 0, z: 5.2, w: 4, d: 0.8, y: 0, h: 0.75, c: 'stone' },
  { x: 0, z: 6.0, w: 4, d: 0.8, y: 0, h: 0.375, c: 'stone' },
  { x: -8, z: 11, w: 2, d: 2, y: 0, h: 2, c: 'crate' },
  { x: -8, z: 13, w: 2, d: 2, y: 0, h: 1, c: 'crate' },
  { x: -6, z: 11, w: 2, d: 2, y: 0, h: 1, c: 'crate' },
  { x: 9, z: 9, w: 2.4, d: 2.4, y: 0, h: 2.4, c: 'crate' },
  { x: 9, z: 11.2, w: 2, d: 2, y: 0, h: 1.2, c: 'crate' },
  { x: 5, z: 13, w: 5, d: 0.8, y: 0, h: 1.2, c: 'stone' },
  { x: 13, z: 3, w: 1, d: 8, y: 0, h: 3, c: 'team' },
  { x: -16, z: 8, w: 4, d: 12, y: 0, h: 2.4, c: 'stone' },        // 옆 높은 길
  { x: -14.3, z: 6, w: 0.6, d: 4, y: 2.4, h: 0.9, c: 'team' },
  ...[2.0, 1.6, 1.2, 0.8, 0.4].map((h, i) => (
    { x: -16, z: 14.35 + i * 0.7, w: 4, d: 0.7, y: 0, h, c: 'stone' })),
];

const single = [
  { x: 0, z: 0, w: 36, d: 56, y: -1, h: 1, c: 'floor' },
  { x: 0, z: 0, w: 10, d: 8, y: 0, h: 1.5, c: 'stone' },          // 중앙 단상
  { x: 0, z: 0, w: 3, d: 1.2, y: 1.5, h: 3, c: 'pillar' },
  { x: -18.5, z: 0, w: 1, d: 58, y: 0, h: SIZE.wall, c: 'wall', edge: true },
  { x: 18.5, z: 0, w: 1, d: 58, y: 0, h: SIZE.wall, c: 'wall', edge: true },
  { x: 0, z: 28.5, w: 36, d: 1, y: 0, h: SIZE.wall, c: 'wall', edge: true },
  { x: 0, z: -28.5, w: 36, d: 1, y: 0, h: SIZE.wall, c: 'wall', edge: true },
];

export const boxes = [
  ...single,
  ...half.map((b) => ({ ...b, side: 0 })),
  ...half.map((b) => ({ ...b, x: -b.x, z: -b.z, side: 1 })),
];

export const solids = solidsOf(boxes);

export const spawns = [
  { x: 0, y: 0, z: 24, yaw: 0 },
  { x: 0, y: 0, z: -24, yaw: Math.PI },
];

// 아이템이 나올 수 있는 자리. 반대편 대칭 자리와 짝을 이룬다.
export const itemSpots = [
  { x: -11, y: 0, z: 15 },
  { x: 3.6, y: 1.5, z: 2.8 },
  { x: -16, y: 2.4, z: 11 },
  { x: 15.7, y: 0, z: 4 },
  { x: 11.5, y: 0, z: 14 },
  { x: -5, y: 0, z: 15.5 },
];

// 연습용 과녁. armed는 보호막이 있고 반격한다. move가 있으면 그 축으로 왕복한다.
export const targetSpots = [
  { x: -3.5, y: 0, z: 9 },
  { x: 7, y: 0, z: 5, move: { axis: 'x', range: 1.5, speed: 1.6 }, armed: true },
  { x: -11, y: 0, z: 2, move: { axis: 'z', range: 4, speed: 1.3 } },
  { x: 3.4, y: 1.5, z: 0, move: { axis: 'z', range: 2.5, speed: 1.2 } },
  { x: -16, y: 2.4, z: 6 },
  { x: 16, y: 2.4, z: -8, move: { axis: 'z', range: 4, speed: 1.0 }, armed: true },
  { x: 0, y: 0, z: -14.5, move: { axis: 'x', range: 5.5, speed: 1.1 }, armed: true },
  { x: 10.5, y: 0, z: -14 },
];
