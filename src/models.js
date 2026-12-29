// 총 모양. gunmesh.js의 모델(Quaternius, CC0)에 손과 장전 부품을 달고, 내 손의 총과 상대가 든 총에 같이 쓴다.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { COLORS, MESH, Q } from './gunmesh.js';
import { aimArm, armMesh, createArms } from './body.js';
// 모델 좌표(앞이 +x, 위가 +y)를 게임 좌표(앞이 -z)로 옮긴다. S 크기, grip 손으로 쥐는 자리, hold 왼손이 받치는 자리(모델 좌표),
// sight 조준선 높이, tip 총구 [앞, 높이], well 탄창 자리, handle 옆에 다는 장전 손잡이
const SPECS = {
  ar: { S: 0.2, grip: [-0.08, 0], hold: [1.55, 0.47], sight: 1.1, tip: [3.61, 0.64], well: [0.95, -0.1], handle: [0.5, 0.62] },
  smg: { S: 0.185, grip: [-0.06, 0], hold: [1.35, 0.42], sight: 1.0, tip: [2.25, 0.56], well: [0.85, -0.4], handle: [0.9, 0.68] },
  lmg: { S: 0.21, grip: [0.04, 0.02], hold: [1.85, 0.4], sight: 0.99, tip: [3.82, 0.6], well: [1.18, 0], handle: [0.75, 0.6], pod: true },
  sniper: { S: 0.19, grip: [0.0, -0.12], hold: [2.3, 0.02], sight: 0.63, tip: [5.54, 0.29], well: [1.58, -0.02] },
  dmr: { S: 0.21, grip: [-0.08, 0], hold: [1.5, 0.47], sight: 1.02, tip: [3.26, 0.65], well: [0.92, -0.1], handle: [0.5, 0.63], scope: [0.85, 0.82] },
  shotgun: { S: 0.185, grip: [0.0, -0.1], hold: [2.05, -0.12], sight: 0.4, tip: [4.31, 0.215], pump: true },
  pistol: { S: 0.155, grip: [-0.02, 0.02], sight: 0.77, tip: [1.48, 0.58], small: true },
  revolver: { S: 0.17, grip: [0.03, 0.02], sight: 0.69, tip: [1.79, 0.53], small: true, drum: [0.57, 0.4] },
};
const HAND = [-0.095, 0.065];                                      // 쥐는 자리의 게임 좌표 [y, z]
const baked = new Map();
// 압축된 조각을 색이 들어간 도형으로 푼다. 총마다 한 번만 만들어 함께 쓴다
function part(id, name, S, grip, about = [0, 0, 0]) {
  const key = `${id}-${name}`; if (baked.has(key)) return baked.get(key);
  const q = MESH[id][name], raw = Uint8Array.from(atob(q.d), (c) => c.charCodeAt(0)), v = new Int16Array(raw.buffer, 0, q.n * 3), f = new Uint16Array(raw.buffer, q.n * 6), pos = new Float32Array(f.length * 3), col = new Float32Array(f.length * 3);
  const paint = q.m.flatMap(([m, n]) => Array(n * 3).fill(COLORS[m].map((c) => Math.min(1, c * (m === 'Glass' ? 1 : m.includes('Wood') ? 2.4 : 2.9)))));
  f.forEach((i, n) => { pos.set([(v[i * 3 + 2] / Q) * S - about[0], (v[i * 3 + 1] / Q - grip[1]) * S + HAND[0] - about[1], HAND[1] - (v[i * 3] / Q - grip[0]) * S - about[2]], n * 3); col.set(paint[n], n * 3); });
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals(); baked.set(key, geo); return geo;
}
// 맨손: 주먹 쥔 두 팔과, 휘두를 때 지나가는 바람 자국
function createFists() {
  const g = new THREE.Group(), arms = createArms(), none = () => { const q = new THREE.Group(); g.add(q); return q; }, mag = none(), bolt = none(); mag.userData.y = bolt.userData.z = 0; g.add(arms.g);
  const swoosh = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.33, 28, 1, 0, 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })); g.add(swoosh);
  g.userData = { mag, bolt, muzzle: -0.2, sightY: 0, support: [0, 0, 0], arms, swoosh }; return g;
}
// 손에 든 투척물. setKind로 종류에 맞는 색을 칠한다
export const THROW_COLOR = { frag: 0x5c6b3a, smoke: 0x9aa3a8, flash: 0xdfe5e8, tear: 0x7fae5a, fire: 0xc8503a, sonar: 0x35e0b4 };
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
  const dark = mat(0x20262c), light = mat(0x3a4147, 0.3), paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.52, metalness: 0.3 });
  const at = (x, y, side = 0) => [side, (y - s.grip[1]) * s.S + HAND[0], HAND[1] - (x - s.grip[0]) * s.S];
  const piece = (name, about) => { const q = new THREE.Mesh(part(id, name, s.S, s.grip, about), paint); if (about) q.position.set(...about); g.add(q); return q; };
  const extraPart = (from, S, x, y) => { const q = new THREE.Mesh(part(from, 'body', S, [0, 0], [0, HAND[0], HAND[1]]), paint); q.position.set(...at(x, y)); g.add(q); return q; };
  const add = (geo, m, x, y, z, rx = 0) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); q.rotation.x = rx; g.add(q); return q; };
  const box = (m, w, h, d, x, y, z, rx) => add(new RoundedBoxGeometry(w, h, d, 2, Math.min(w, h, d) * 0.22), m, x, y, z, rx);
  piece('body');
  const [, muzzleY, z] = at(...s.tip), sightY = at(0, s.sight)[1];
  // 총을 꺼낼 때와 장전할 때 당기는 부품
  const slider = MESH[id].bolt ? piece('bolt', [0, 0, 0]) : s.handle ? box(dark, 0.034, 0.016, 0.026, 0.034, at(...s.handle)[1], at(...s.handle)[2]) : (() => { const q = new THREE.Group(); g.add(q); return q; })();
  if (s.scope) extraPart('scope', 0.19, ...s.scope);
  // 장전할 때만 움직이거나 보이는 부품: 탄창통, 탄피, 덮개, 탄띠, 손에 든 총알
  const extra = {}, brass = mat(0xd9a441, 0.8), rounds = (n, r, len, R) => { const q = new THREE.Group(); for (let i = 0; i < n; i++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 8).rotateX(Math.PI / 2), brass); c.position.set(Math.cos((i / n) * 6.283) * R, Math.sin((i / n) * 6.283) * R, 0); q.add(c); } return q; };
  if (s.drum) {
    const [, y, zz] = at(...s.drum), d = extra.drum = new THREE.Group(); d.position.set(-0.02, y - 0.035, zz); g.add(d);      // 왼쪽 아래의 축을 중심으로 젖혀진다
    const c = piece('drum', [0, y, zz]); d.add(c); c.position.set(0.02, 0.035, 0);
    extra.cases = rounds(6, 0.007, 0.045, 0.016); extra.loader = rounds(6, 0.007, 0.045, 0.016); extra.cases.visible = extra.loader.visible = false; g.add(extra.cases, extra.loader);
  }
  if (s.pump) { extra.shell = new THREE.Group(); const c = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.05, 10).rotateX(Math.PI / 2), mat(0xc8402f, 0.1)), b = new THREE.Mesh(new THREE.CylinderGeometry(0.0135, 0.0135, 0.016, 10).rotateX(Math.PI / 2), brass); b.position.z = 0.03; extra.shell.add(c, b); extra.shell.visible = false; g.add(extra.shell); }
  let mag = new THREE.Group();
  if (s.pod) {
    const top = at(0, 0.8)[1], l = extra.lid = new THREE.Group(); l.position.set(0, top, 0.05); g.add(l); const c = new THREE.Mesh(new RoundedBoxGeometry(0.05, 0.022, 0.22, 2, 0.006), light); c.position.set(0, 0.006, -0.11); l.add(c);
    const [, y, zz] = at(...s.well); mag = box(dark, 0.11, 0.14, 0.17, -0.012, y - 0.05, zz);
    const q = extra.belt = new THREE.Group(); for (let i = 0; i < 7; i++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.055, 8).rotateX(Math.PI / 2), brass), a = i / 6; b.position.set(-0.022 - Math.sin(a * 2.6) * 0.03, top - 0.015 - a * (top - y - 0.02), zz); q.add(b); } g.add(q);
    extraPart('bipod', 0.2, 3.1, 0.52);
  }
  if (MESH[id].mag) mag = piece('mag', at(...s.well));
  if (s.small && !s.drum) mag = box(dark, 0.028, 0.11, 0.04, 0, -0.095, 0.066, 0.24);                       // 권총 탄창은 손잡이 안에 들어 있다
  // 왼손이 받치는 자리. 상대의 모습에서도 이 자리에 손을 둔다
  const support = s.small ? [-0.025, -0.115, 0.07] : at(s.hold[0] - 0.1, s.hold[1]);
  if (hands) {
    const hand = (from, to, side, palm) => { const m = armMesh(from, to, side, palm); g.add(m); return { m, from, to, palm }; };
    extra.right = hand([0.09, -0.3, 0.4], [0.01, -0.1, 0.075], 0, [-1, 0.1, 0]);
    extra.left = s.small ? hand([-0.2, -0.32, 0.34], [-0.035, -0.115, 0.055], 1, [1, 0.2, 0]) : hand([-0.24, -0.3, support[2] + 0.3], [0.004, support[1], support[2]], 1, [0.3, 1, 0]);
  }
  mag.userData.y = mag.position.y; mag.userData.home = mag.position.clone(); mag.userData.tip = mag.rotation.x;
  const spots = { left: extra.left?.to || support, right: extra.right?.to || [0, -0.11, 0.09], mag: s.well ? [-0.02, mag.position.y - 0.05, mag.position.z] : [-0.02, -0.17, 0.05] };
  slider.userData.z = slider.position.z;
  g.userData = { mag, bolt: slider, muzzle: z, muzzleY, sightY, support, small: !!s.small, spots, ...extra };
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
