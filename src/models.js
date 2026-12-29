// 총 모양. 상자와 원통 몇 개로 만들고, 내 손의 총과 상대가 든 총에 같이 쓴다.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { aimArm, armMesh, createArms } from './body.js';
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
// 맨손: 주먹 쥔 두 팔과, 휘두를 때 지나가는 바람 자국
function createFists() {
  const g = new THREE.Group(), arms = createArms(), none = () => { const q = new THREE.Group(); g.add(q); return q; }, mag = none(), bolt = none(); mag.userData.y = bolt.userData.z = 0; g.add(arms.g);
  const swoosh = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.33, 28, 1, 0, 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })); g.add(swoosh);
  g.userData = { mag, bolt, muzzle: -0.2, sightY: 0, support: [0, 0, 0], arms, swoosh }; return g;
}
// 손에 든 투척물. setKind로 종류에 맞는 색을 칠한다
export const THROW_COLOR = { frag: 0x5c6b3a, smoke: 0x9aa3a8, flash: 0xdfe5e8, tear: 0x7fae5a, fire: 0xc8503a };
function createNade(hands) {
  const g = new THREE.Group(), shell = new THREE.MeshStandardMaterial({ color: THROW_COLOR.frag, roughness: 0.55, metalness: 0.2 }), steel = new THREE.MeshStandardMaterial({ color: 0x868e94, roughness: 0.6, metalness: 0.5 }), none = () => { const q = new THREE.Group(); g.add(q); return q; }, mag = none(), bolt = none(); mag.userData.y = bolt.userData.z = 0;
  const add = (geo, m, x, y, z, rx = 0, rz = 0) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); q.rotation.set(rx, 0, rz); g.add(q); return q; };
  const hold = none(); hold.add(add(new THREE.CapsuleGeometry(0.036, 0.05, 6, 14), shell, 0, 0, 0), add(new THREE.CylinderGeometry(0.016, 0.02, 0.03, 12), steel, 0, 0.07, 0), add(new RoundedBoxGeometry(0.014, 0.085, 0.012, 2, 0.004), steel, 0.012, 0.045, 0.036, 0.12), add(new THREE.TorusGeometry(0.017, 0.003, 6, 18), steel, -0.028, 0.075, 0, 0, 0.3));
  if (hands) g.add(armMesh([0.1, -0.24, 0.3], [0.02, -0.03, 0.05], 0, [-1, 0.1, -0.2]));
  g.userData = { mag, bolt, muzzle: -0.1, sightY: 0, support: [-0.2, -0.12, 0.02], small: true, nade: true, hold, setKind(k) { shell.color.setHex(THROW_COLOR[k]); } }; return g;
}
export function createGunModel(id, hands = true) {
  if (id === 'fist') return createFists();
  if (id === 'nade') return createNade(hands);
  const s = SPECS[id], g = new THREE.Group();
  const mat = (color, metalness = 0.55) => new THREE.MeshStandardMaterial({ color, roughness: 0.38, metalness });
  const dark = mat(0x27313b), light = mat(id === 'revolver' ? 0xaeb8c0 : 0xd9d4c8, id === 'revolver' ? 0.85 : 0.25), tint = mat(s.tint);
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
  // 장전할 때만 움직이거나 보이는 부품: 탄창통, 탄피, 덮개, 탄띠, 손에 든 총알
  const extra = {}, brass = mat(0xd9a441, 0.8), rounds = (n, r, len, R) => { const q = new THREE.Group(); for (let i = 0; i < n; i++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 8).rotateX(Math.PI / 2), brass); c.position.set(Math.cos((i / n) * 6.283) * R, Math.sin((i / n) * 6.283) * R, 0); q.add(c); } return q; };
  if (s.drum) {
    const d = extra.drum = new THREE.Group(); d.position.set(-0.02, -0.045, -0.02); g.add(d);      // 왼쪽 아래의 축을 중심으로 젖혀진다
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.08, 12).rotateX(Math.PI / 2), dark); c.position.set(0.02, 0.045, 0); d.add(c);
    extra.cases = rounds(6, 0.009, 0.05, 0.026); extra.loader = rounds(6, 0.009, 0.05, 0.026); extra.cases.visible = extra.loader.visible = false; g.add(extra.cases, extra.loader);
  }
  if (s.pump) { extra.shell = new THREE.Group(); const c = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.05, 10).rotateX(Math.PI / 2), mat(0xc8402f, 0.1)), b = new THREE.Mesh(new THREE.CylinderGeometry(0.0135, 0.0135, 0.016, 10).rotateX(Math.PI / 2), brass); b.position.z = 0.03; extra.shell.add(c, b); extra.shell.visible = false; g.add(extra.shell); }
  if (s.pod) {
    const l = extra.lid = new THREE.Group(); l.position.set(0, 0.062, 0.05); g.add(l); const c = new THREE.Mesh(new RoundedBoxGeometry(0.066, 0.024, 0.2, 2, 0.006), light); c.position.set(0, 0.006, -0.1); l.add(c);
    const q = extra.belt = new THREE.Group(); for (let i = 0; i < 7; i++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.06, 8).rotateX(Math.PI / 2), brass), a = i / 6; b.position.set(-0.03 - Math.sin(a * 2.6) * 0.035, 0.045 - a * 0.1, -0.13); q.add(b); } g.add(q);
  }
  let mag = new THREE.Group();
  if (s.mag) mag = box(dark, s.magW || 0.045, s.mag[0], s.mag[1], 0, -0.04 - s.mag[0] / 2, -0.14, s.mag[2]);
  if (s.small && !s.drum) mag = box(dark, 0.034, 0.13, 0.042, 0, -0.095, 0.061, 0.3);                       // 권총 탄창은 손잡이 안에 들어 있다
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
  // 왼손이 받치는 자리. 상대의 모습에서도 이 자리에 손을 둔다
  const support = s.small ? [-0.025, -0.115, 0.07] : [0, -0.05, Math.max(front - 0.1, -0.34)];
  if (hands) {
    const hand = (from, to, side, palm) => { const m = armMesh(from, to, side, palm); g.add(m); return { m, from, to, palm }; };
    extra.right = hand([0.09, -0.3, 0.4], [0.01, -0.1, 0.075], 0, [-1, 0.1, 0]);
    extra.left = s.small ? hand([-0.2, -0.32, 0.34], [-0.035, -0.115, 0.055], 1, [1, 0.2, 0]) : hand([-0.24, -0.3, front + 0.22], [0.004, -0.03, front - 0.08], 1, [0.3, 1, 0]);
  }
  mag.userData.y = mag.position.y; mag.userData.home = mag.position.clone(); mag.userData.tip = mag.rotation.x;
  const spots = { left: extra.left?.to || support, right: extra.right?.to || [0, -0.11, 0.09], mag: s.mag ? [-0.02, mag.position.y - s.mag[0] / 2 + 0.03, -0.14] : [-0.02, -0.17, 0.05] };
  slider.userData.z = slider.position.z;
  g.userData = { mag, bolt: slider, muzzle: z, sightY, support, small: !!s.small, spots, ...extra };
  return g;
}
// 장전 동작(reload.js의 값)을 총에 입힌다. pose가 null이면 제자리로
export function applyReload(g, pose) {
  const u = g.userData, q = pose || {}; if (!u.spots) return;
  if (u.mag.userData.home) { const o = q.mag || [0, 0, 0]; u.mag.position.copy(u.mag.userData.home); u.mag.position.x += o[0]; u.mag.position.y += o[1]; u.mag.position.z += o[2]; u.mag.rotation.x = u.mag.userData.tip + (q.magTurn || 0); }
  for (const side of ['left', 'right']) {
    const h = u[side]; if (!h) continue; const to = q[side] || h.to;
    // 손을 따라 팔꿈치도 조금 움직인다
    aimArm(h.m, h.from.map((v, i) => v + (to[i] - h.to[i]) * (i === 1 ? 0.5 : 0.75)), to, side === 'left' && q.left ? [1, 0.35, 0] : h.palm);
  }
  if (u.lid) u.lid.rotation.x = (q.lid || 0) * 1.25;
  if (u.belt) { const b = q.belt ?? 1; u.belt.visible = b > 0.02; u.belt.scale.set(1, Math.max(0.05, b), 1); }
  if (u.drum) u.drum.rotation.z = (q.drum || 0) * 1.7;
  if (u.cases) { const c = q.cases || 0; u.cases.visible = c > 0 && c < 1; u.cases.position.set(-0.1 - c * 0.04, 0.0 - c * 0.12, 0.05 + c * 0.75); u.cases.rotation.set(c * 2, c, c * 3); u.cases.scale.setScalar(1 + c * 0.8); }
  if (u.loader) { u.loader.visible = q.loader > 0.5; if (q.left) u.loader.position.set(q.left[0] + 0.01, q.left[1] + 0.01, q.left[2] - 0.06); }
  if (u.shell) { u.shell.visible = q.shell > 0.5; if (q.left) u.shell.position.set(q.left[0], q.left[1] + 0.035, q.left[2] - 0.045); }
}
