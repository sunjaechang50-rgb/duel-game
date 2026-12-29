// 혼자 하는 훈련장. 왼쪽 사격장, 가운데 교전 연습, 오른쪽 이동 코스.
const wide = { x: 12.4, w: 11.2 };          // 이동 코스 전체 폭
export const boxes = [
  { x: 0, z: 0, w: 36, d: 56, y: -1, h: 1, c: 'floor' },
  ...[-18.5, 18.5].map((x) => ({ x, z: 0, w: 1, d: 58, y: 0, h: 7, c: 'wall', edge: true })),
  ...[-28.5, 28.5].map((z) => ({ x: 0, z, w: 36, d: 1, y: 0, h: 7, c: 'wall', edge: true })),
  { x: -6.5, z: -8, w: 0.6, d: 40, y: 0, h: 3.4, c: 'team', side: 0 },
  { x: 6.5, z: -6, w: 0.6, d: 36, y: 0, h: 3.4, c: 'team', side: 1 },
  // 사격장
  { x: -12.4, z: 14, w: 8, d: 0.8, y: 0, h: 1, c: 'crate' },
  // 교전 연습 엄폐물
  { x: -3, z: 8, w: 2, d: 2, y: 0, h: 1.2, c: 'crate' },
  { x: 3, z: 2, w: 2, d: 2, y: 0, h: 2, c: 'crate' },
  { x: -2.5, z: -4.5, w: 3, d: 0.8, y: 0, h: 1.2, c: 'stone' },
  { x: 3, z: -12, w: 2, d: 2, y: 0, h: 1.2, c: 'crate' },
  // 이동 코스: 넘기, 밑으로 지나가기, 오르기, 멀리 뛰기
  { ...wide, z: 10, d: 0.8, y: 0, h: 1.2, c: 'stone' },
  { ...wide, z: 1, d: 4, y: 1.25, h: 1.6, c: 'pillar' },
  ...[0.4, 0.8, 1.2, 1.6].map((h, i) => ({ ...wide, z: -4.35 - i * 0.7, d: 0.7, y: 0, h, c: 'stone' })),
  { ...wide, z: -9.3, d: 5, y: 0, h: 2, c: 'stone' },
  { x: 17.2, z: -12.4, w: 1.6, d: 1.2, y: 0, h: 1, c: 'crate' },   // 떨어졌을 때 되돌아가는 발판
  { ...wide, z: -20.3, d: 3.4, y: 0, h: 2, c: 'pillar' },
];
export const spawns = [{ x: 0, y: 0, z: 24, yaw: 0 }];
export const targets = [
  { x: -15, y: 0, z: 5.5 },
  { x: -10.5, y: 0, z: 5.5, move: { axis: 'x', range: 2, speed: 1.8 } },
  { x: -14.5, y: 0, z: -4.5 },
  { x: -10.5, y: 0, z: -4.5, move: { axis: 'x', range: 2, speed: 1.4 } },
  { x: -12.4, y: 0, z: -14.5, move: { axis: 'x', range: 4, speed: 0.8 } },
  { x: -12.4, y: 0, z: -24.5 },
  { x: 0, y: 0, z: -8.5, move: { axis: 'x', range: 3, speed: 1.1 }, armed: true },
  { x: -3.5, y: 0, z: -16, armed: true },
  { x: 2, y: 0, z: -21, move: { axis: 'x', range: 3, speed: 0.9 }, armed: true },
];
export const stations = [
  { kind: 'cell', x: -3, y: 0, z: 20 }, { kind: 'mid', x: -6, y: 0, z: 20 }, { kind: 'bandage', x: 3, y: 0, z: 20 }, { kind: 'ammo', x: -12.4, y: 0, z: 17.5 }, { kind: 'ammo', x: 0, y: 0, z: 14 },
  { kind: 'cell', x: -4.8, y: 0, z: -1 }, { kind: 'bandage', x: 4.8, y: 0, z: -4 },
];
export const signs = [
  { text: '점프대', x: 4.8, y: 0.5, z: 8.6, size: 0.6 },
  { text: '사격장', x: -12.4, y: 4.6, z: 12, size: 1.5 }, { text: '교전 연습', x: 0, y: 4.6, z: 12, size: 1.5 },
  { text: '이동 코스', x: 12.4, y: 4.6, z: 12, size: 1.5 },
  { text: '10m', x: -17, y: 0.6, z: 5.5, size: 0.7 }, { text: '20m', x: -17, y: 0.6, z: -4.5, size: 0.9 },
  { text: '30m', x: -17, y: 0.7, z: -14.5, size: 1.1 }, { text: '40m', x: -16.5, y: 0.8, z: -24.5, size: 1.4 },
  { text: '점프', x: 8.6, y: 1.9, z: 9.55, size: 0.7 }, { text: '슬라이딩으로 통과', x: 12.4, y: 2.1, z: 3.05, size: 0.8 },
  { text: '슬라이딩 점프나 벽 타기로 건너기', x: 12.4, y: 3.4, z: -18.5, size: 0.9 },
];
export const pads = [{ x: 4.8, y: 0, z: 10 }];
export const theme = 'yard', items = [], orbit = [20, 14];
