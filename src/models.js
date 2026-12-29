// 총 모양. 상자와 원통 몇 개로 만들고, 내 손의 총과 상대가 든 총에 같이 쓴다.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
const SPECS = {
  ar: { body: 0.42, guard: 0.3, barrel: 0.2, mag: [0.17, 0.08, -0.18], stock: 0.2, sight: 'dot', tint: 0x2fa39a },
  smg: { body: 0.34, guard: 0.14, barrel: 0.1, mag: [0.22, 0.05, 0], stock: 0.12, sight: 'dot', tint: 0xf0b64a },
  lmg: { body: 0.5, guard: 0.3, barrel: 0.32, mag: [0.15, 0.2, 0], magW: 0.15, stock: 0.22, sight: 'dot', tint: 0x6f7f45, pod: true },
  sniper: { body: 0.46, guard: 0.26, barrel: 0.5, mag: [0.09, 0.09, 0], stock: 0.28, sight: 'scope', tint: 0x7a5a3c },
  dmr: { body: 0.44, guard: 0.32, barrel: 0.32, mag: [0.13, 0.09, 0], stock: 0.24, sight: 'scope', tint: 0x4f6f9a },
  shotgun: { body: 0.36, guard: 0.26, barrel: 0.24, stock: 0.26, sight: 'iron', tint: 0xb98352, pump: true },
  pistol: { body: 0.27, barrel: 0.03, sight: 'iron', tint: 0x2fa39a, small: true },
  revolver: { body: 0.18, barrel: 0.2, sight: 'iron', tint: 0xb98352, small: true, drum: true },
};
export function createGunModel(id, hands = true) {
  const s = SPECS[id], g = new THREE.Group();
  const mat = (color, metalness = 0.55) => new THREE.MeshStandardMaterial({ color, roughness: 0.38, metalness });
  const dark = mat(0x27313b), light = mat(id === 'revolver' ? 0xaeb8c0 : 0xd9d4c8, id === 'revolver' ? 0.85 : 0.25), tint = mat(s.tint), glove = mat(0x3a4a5a, 0);
  const add = (geo, m, x, y, z, rx = 0) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); q.rotation.x = rx; g.add(q); return q; };
  const box = (m, w, h, d, x, y, z, rx) => add(new RoundedBoxGeometry(w, h, d, 2, Math.min(w, h, d) * 0.22), m, x, y, z, rx);
  const tube = (m, r, len, y, z) => add(new THREE.CylinderGeometry(r, r, len, 14).rotateX(Math.PI / 2), m, 0, y, z);
  const back = 0.11, front = back - s.body, wide = s.small ? 0.05 : 0.07;
  box(light, wide, s.small ? 0.06 : 0.09, s.body, 0, 0.01, back - s.body / 2);
  box(tint, wide + 0.004, 0.02, s.body * 0.7, 0, -0.012, back - s.body * 0.55);
  // 옆면 홈, 위쪽 레일, 방아쇠울 같은 잔부품
  for (let i = 0; i < 5; i++) box(dark, wide + 0.003, 0.034, 0.006, 0, 0.022, back - 0.06 - i * 0.016);
  if (!s.small) for (let i = 0, n = Math.floor(s.body / 0.03); i < n; i++) box(dark, 0.03, 0.01, 0.016, 0, 0.058, back - 0.02 - i * 0.03);
  box(dark, 0.012, 0.01, 0.09, 0, -0.075, 0); box(dark, 0.012, 0.04, 0.01, 0, -0.06, -0.045);
  // 총을 꺼낼 때와 장전할 때 당기는 부품
  const bolt = s.small && !s.drum ? box(light, wide + 0.006, 0.036, s.body * 0.96, 0, 0.03, back - s.body / 2) : box(dark, 0.034, 0.018, 0.03, wide / 2 + 0.012, 0.03, back - 0.12);
  let z = front, slider = bolt;
  if (s.guard) { const part = box(s.pump ? tint : dark, 0.055, 0.06, s.guard, 0, 0, z - s.guard / 2); if (s.pump) slider = part; for (let i = 0; i < 4; i++) box(dark, 0.058, 0.012, 0.03, 0, 0, z - s.guard * (0.2 + i * 0.2)); z -= s.guard; }
  tube(dark, s.pump ? 0.02 : 0.015, s.barrel, 0.012, z - s.barrel / 2); z -= s.barrel;
  if (!s.small) tube(dark, 0.024, 0.06, 0.012, z);
  box(s.small ? tint : dark, 0.05, 0.14, 0.06, 0, -0.09, 0.06, 0.3);
  if (s.drum) add(new THREE.CylinderGeometry(0.045, 0.045, 0.08, 12).rotateX(Math.PI / 2), dark, 0, 0, -0.02);
  let mag = new THREE.Group();
  if (s.mag) mag = box(dark, s.magW || 0.045, s.mag[0], s.mag[1], 0, -0.04 - s.mag[0] / 2, -0.14, s.mag[2]);
  if (s.stock) box(light, 0.055, 0.1, s.stock, 0, -0.02, back + s.stock / 2);
  if (s.pod) for (const x of [-0.05, 0.05]) box(dark, 0.012, 0.17, 0.012, x, -0.1, front - 0.24, 0.35);
  let sightY = 0.09;
  if (s.sight === 'dot') {
    box(dark, 0.05, 0.02, 0.1, 0, 0.06, -0.12);
    for (const x of [-0.028, 0.028]) box(dark, 0.007, 0.055, 0.03, x, 0.09, -0.12);
    box(dark, 0.063, 0.007, 0.03, 0, 0.12, -0.12);
  } else if (s.sight === 'scope') {
    tube(dark, 0.026, 0.26, 0.1, -0.12); tube(dark, 0.036, 0.07, 0.1, -0.26); tube(dark, 0.032, 0.05, 0.1, 0.02);
    box(dark, 0.02, 0.04, 0.12, 0, 0.065, -0.12); sightY = 0.1;
  } else {
    sightY = 0.062;
    box(dark, 0.008, 0.026, 0.012, 0, 0.05, z + 0.03);
    for (const x of [-0.014, 0.014]) box(dark, 0.008, 0.022, 0.012, x, 0.05, back - 0.03);
  }
  if (hands) {
    box(glove, 0.075, 0.07, 0.1, 0, -0.1, 0.08, 0.3); box(glove, 0.075, 0.075, 0.3, 0.02, -0.15, 0.25, 0.25);
    if (s.small) box(glove, 0.07, 0.07, 0.09, -0.035, -0.11, 0.05, 0.3); else box(glove, 0.08, 0.06, 0.1, 0, -0.045, front - 0.12);
  }
  mag.userData.y = mag.position.y;
  slider.userData.z = slider.position.z;
  g.userData = { mag, bolt: slider, muzzle: z, sightY };
  return g;
}
