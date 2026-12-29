// 사람 모양 캐릭터. 뼈마다 덩어리 하나로 합쳐 그리고, 손과 발은 목표 지점에 닿도록 팔꿈치와 무릎을 계산해 굽힌다.
import { PUNCH, punchPose } from './punch.js';
import { reloadPose } from './reload.js';
import { reloadAt, reloadTime } from './weapons.js';
import { WEAPONS } from './weapons.js';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { HEROES } from './skills.js';

const DOWN = new THREE.Vector3(0, -1, 0), v3 = (x, y, z) => new THREE.Vector3(x, y, z);
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler();
// 색이 다른 조각들을 하나의 모양으로 합친다. 조각: [모양, 색, 위치, 크기, 회전]
function merge(list) {
  return mergeGeometries(list.map(([geo, color, p = [0, 0, 0], s = [1, 1, 1], r = [0, 0, 0]]) => {
    const g = geo.index ? geo.toNonIndexed() : geo.clone(); g.deleteAttribute('uv');
    g.applyMatrix4(M.compose(v3(...p), Q.setFromEuler(E.set(...r)), v3(...s)));
    const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(a, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
  }));
}
const ball = new THREE.SphereGeometry(1, 16, 12), small = new THREE.SphereGeometry(1, 10, 8);
const cone = (a, b, h, n = 14) => new THREE.CylinderGeometry(a, b, h, n), box = (w, h, d, r = 0.25) => new RoundedBoxGeometry(w, h, d, 2, Math.min(w, h, d) * r);
const pill = (r, l) => new THREE.CapsuleGeometry(r, l, 3, 8);

// 손. 손목이 원점이고 -y로 뻗으며, 손바닥은 +z, 엄지는 s 쪽(오른손 -1, 왼손 +1)이다.
const fist = (skin, glove, y, s) => [
  [box(0.07, 0.085, 0.045, 0.4), glove, [0, y - 0.045, -0.004]],
  ...[0, 1, 2, 3].flatMap((i) => [[pill(0.0105, 0.03), i < 3 ? glove : skin, [s * (0.026 - i * 0.0175), y - 0.092, 0.012], [1, 1, 1], [-1.1, 0, 0]], [pill(0.0098, 0.024), skin, [s * (0.026 - i * 0.0175), y - 0.082, 0.04], [1, 1, 1], [-2.6, 0, 0]]]),
  [pill(0.0125, 0.034), glove, [s * 0.036, y - 0.066, 0.036], [1, 1, 1], [-0.5, 0, s * -0.9]],
];
const open = (skin, glove, y, s) => [
  [box(0.078, 0.085, 0.03, 0.4), glove, [0, y - 0.045, 0]],
  ...[0, 1, 2, 3].flatMap((i) => [[pill(0.0105, 0.034), glove, [s * (0.028 - i * 0.0187), y - 0.108, 0.004], [1, 1, 1], [-0.25, 0, 0]], [pill(0.0098, 0.028), skin, [s * (0.028 - i * 0.0187), y - 0.142, 0.02], [1, 1, 1], [-0.8, 0, 0]]]),
  [pill(0.0125, 0.04), glove, [s * 0.05, y - 0.055, 0.01], [1, 1, 1], [-0.2, 0, s * 0.7]],
];
// [오른팔, 왼팔]
const foreArm = (c, hand) => [-1, 1].map((s) => merge([[ball, c.cloth, [0, 0, 0], [0.043, 0.043, 0.043]], [cone(0.043, 0.033, 0.25), c.cloth, [0, -0.125, 0]], [cone(0.04, 0.036, 0.07), c.dark, [0, -0.215, 0]], [box(0.05, 0.12, 0.02), c.armor, [0, -0.11, -0.04]], ...hand(c.skin, c.dark, -0.245, s)]));

const LOOK = {
  swift: { skin: 0xd9a57f, cloth: 0x35536e, armor: 0x4fb7e8, dark: 0x1f2a35, hair: 0x2a1d18 },
  guard: { skin: 0xb98058, cloth: 0x575242, armor: 0xd9a441, dark: 0x2b2a27, hair: 0x1d1a18 },
  rush: { skin: 0xc68d68, cloth: 0x4a333c, armor: 0xe0574f, dark: 0x241d22, hair: 0xf0b64a },
  shade: { skin: 0xcfa387, cloth: 0x2b2740, armor: 0x9a7be0, dark: 0x17151f, hair: 0x17151f },
  pulse: { skin: 0xa8704a, cloth: 0x274a49, armor: 0x35c9a5, dark: 0x1a2628, hair: 0x20302f },
  hook: { skin: 0xd4a27e, cloth: 0x3a4450, armor: 0x7fa0bd, dark: 0x20262d, hair: 0x6a4a30 },
  plain: { skin: 0xe39a72, cloth: 0xece4d4, armor: 0xe0664f, dark: 0x6d7680, hair: 0x5a4636 },
  armed: { skin: 0xe39a72, cloth: 0x3d5166, armor: 0xe0664f, dark: 0x1e2833, hair: 0x2a2320 },
};
const GEAR = {
  swift: { head: (c) => [[ball, c.hair, [0, 0.175, 0.012], [0.09, 0.1, 0.1]], [box(0.15, 0.045, 0.03), c.armor, [0, 0.168, -0.083]], [box(0.17, 0.02, 0.17), c.dark, [0, 0.168, 0.005]], [new THREE.TorusGeometry(0.075, 0.03, 8, 18).rotateX(Math.PI / 2), c.armor, [0, 0.025, 0]]],
    chest: (c) => [[box(0.05, 0.3, 0.05), c.armor, [-0.12, 0.3, 0.16], [1, 1, 1], [0.15, 0, 0.25]], [box(0.05, 0.3, 0.05), c.armor, [0.12, 0.3, 0.16], [1, 1, 1], [0.15, 0, -0.25]], [cone(0.05, 0.05, 0.2), c.dark, [0, 0.3, 0.15]]] },
  guard: { head: (c) => [[ball, c.armor, [0, 0.175, 0.008], [0.105, 0.115, 0.118]], [box(0.16, 0.035, 0.05), 0x182430, [0, 0.165, -0.095]], [box(0.17, 0.05, 0.06), c.armor, [0, 0.1, -0.07]], [box(0.03, 0.03, 0.2), c.dark, [0, 0.285, 0.005]]],
    chest: (c) => [[ball, c.armor, [-0.215, 0.44, 0], [0.095, 0.08, 0.1]], [ball, c.armor, [0.215, 0.44, 0], [0.095, 0.08, 0.1]], [box(0.34, 0.42, 0.06, 0.5), c.armor, [0, 0.27, 0.17]], [box(0.22, 0.28, 0.03, 0.5), c.dark, [0, 0.27, 0.2]]] },
  rush: { head: (c) => [...[0, 1, 2, 3, 4].map((i) => [cone(0.004, 0.028, 0.09, 6), c.hair, [0, 0.265 - Math.abs(i - 1.5) * 0.014, -0.05 + i * 0.032], [1, 1, 1], [0.25 + i * 0.12, 0, 0]]), [box(0.115, 0.075, 0.06, 0.45), c.armor, [0, 0.1, -0.065]], [box(0.15, 0.02, 0.15), c.dark, [0, 0.11, 0.005]]],
    chest: (c) => [[cone(0.004, 0.045, 0.13, 8), c.armor, [-0.215, 0.5, 0], [1, 1, 1], [0, 0, 0.5]], [cone(0.004, 0.045, 0.13, 8), c.armor, [0.215, 0.5, 0], [1, 1, 1], [0, 0, -0.5]], [box(0.3, 0.05, 0.03), c.armor, [0, 0.18, -0.115]]] },
  // 그림자: 두건과 가면, 망토. 펄스: 안테나와 큰 헤드폰. 닻: 챙 넓은 투구와 등에 진 갈고리
  shade: { head: (c) => [[ball, c.dark, [0, 0.17, 0.022], [0.108, 0.122, 0.118]], [box(0.13, 0.12, 0.04, 0.45), c.dark, [0, 0.1, -0.072]], [box(0.12, 0.018, 0.03), c.armor, [0, 0.163, -0.094]]],
    chest: (c) => [[box(0.36, 0.5, 0.03, 0.5), c.dark, [0, 0.22, 0.17], [1, 1, 1], [-0.12, 0, 0]], [new THREE.TorusGeometry(0.1, 0.035, 8, 18).rotateX(Math.PI / 2), c.armor, [0, 0.49, 0.01]]] },
  pulse: { head: (c) => [[ball, c.hair, [0, 0.18, 0.012], [0.092, 0.098, 0.102]], [cone(0.04, 0.04, 0.035), c.armor, [-0.1, 0.15, 0], [1, 1, 1], [0, 0, 1.57]], [cone(0.04, 0.04, 0.035), c.armor, [0.1, 0.15, 0], [1, 1, 1], [0, 0, 1.57]], [box(0.15, 0.035, 0.03), c.armor, [0, 0.165, -0.09]], [cone(0.004, 0.006, 0.16, 6), c.armor, [0.11, 0.25, 0]]],
    chest: (c) => [[box(0.24, 0.3, 0.1, 0.3), c.dark, [0, 0.3, 0.18]], [new THREE.TorusGeometry(0.06, 0.012, 8, 20), c.armor, [0, 0.33, 0.235]], [cone(0.05, 0.05, 0.02), c.armor, [0, 0.33, -0.12], [1, 1, 1], [1.57, 0, 0]]] },
  hook: { head: (c) => [[ball, c.armor, [0, 0.2, 0.008], [0.1, 0.085, 0.108]], [cone(0.15, 0.155, 0.015, 20), c.armor, [0, 0.19, 0]], [box(0.12, 0.07, 0.05, 0.45), c.hair, [0, 0.075, -0.07]]],
    chest: (c) => [[box(0.05, 0.42, 0.04), c.armor, [0, 0.3, 0.17]], [new THREE.TorusGeometry(0.13, 0.022, 8, 18, Math.PI).rotateX(Math.PI), c.armor, [0, 0.16, 0.17]], [ball, c.armor, [-0.215, 0.45, 0], [0.085, 0.07, 0.09]], [ball, c.armor, [0.215, 0.45, 0], [0.085, 0.07, 0.09]]] },
  plain: { head: (c) => [[ball, c.armor, [0, 0.19, 0.012], [0.092, 0.09, 0.105]]], chest: () => [] },
  armed: { head: (c) => [[ball, c.dark, [0, 0.185, 0.01], [0.098, 0.1, 0.112]], [box(0.15, 0.04, 0.03), c.armor, [0, 0.165, -0.09]]], chest: () => [] },
};
const cache = {};
function parts(id) {
  if (cache[id]) return cache[id];
  const c = LOOK[id], gear = GEAR[id];
  const torso = new THREE.LatheGeometry([[0, -0.03], [0.14, 0], [0.132, 0.1], [0.156, 0.22], [0.182, 0.34], [0.178, 0.42], [0.125, 0.49], [0.05, 0.525], [0, 0.53]].map(([x, y]) => new THREE.Vector2(x, y)), 22);
  const vest = new THREE.LatheGeometry([[0.14, 0.13], [0.176, 0.2], [0.202, 0.33], [0.192, 0.42], [0.15, 0.455]].map(([x, y]) => new THREE.Vector2(x, y)), 22, 0.35 + Math.PI * 0, Math.PI * 2);
  const upper = merge([[ball, c.cloth, [0, -0.01, 0], [0.066, 0.07, 0.068]], [cone(0.054, 0.042, 0.28), c.cloth, [0, -0.14, 0]], [ball, c.cloth, [0, -0.11, -0.012], [0.05, 0.09, 0.052]], [box(0.09, 0.09, 0.1, 0.45), c.armor, [0, -0.03, 0.002]]]);
  return (cache[id] = {
    pelvis: merge([[ball, c.cloth, [0, -0.02, 0], [0.158, 0.105, 0.118]], [cone(0.147, 0.15, 0.05, 20), c.dark, [0, 0.045, 0], [1, 1, 0.74]], [box(0.05, 0.04, 0.02), c.armor, [0, 0.045, -0.112]], ...[-0.115, 0.115].map((x) => [box(0.06, 0.08, 0.05), c.dark, [x, 0.0, 0.075]])]),
    chest: merge([[torso, c.cloth, [0, 0, 0], [1, 1, 0.68]], [vest, c.dark, [0, 0, 0], [1, 1, 0.72]], [box(0.23, 0.17, 0.03, 0.45), c.armor, [0, 0.335, -0.135], [1, 1, 1], [-0.08, 0, 0]], ...[-0.07, 0, 0.07].map((x) => [box(0.055, 0.08, 0.035), c.dark, [x, 0.17, -0.12]]), [cone(0.05, 0.058, 0.13), c.skin, [0, 0.56, 0.005]], ...gear.chest(c)]),
    head: merge([[ball, c.skin, [0, 0.165, 0], [0.079, 0.102, 0.094]], [ball, c.skin, [0, 0.095, -0.022], [0.056, 0.056, 0.068]], [cone(0.004, 0.015, 0.045, 8), c.skin, [0, 0.142, -0.1], [1, 1, 1], [0.35, 0, 0]], [box(0.04, 0.007, 0.012), 0x8c4a3e, [0, 0.087, -0.088]],
      ...[-1, 1].flatMap((s) => [[small, c.skin, [s * 0.081, 0.15, 0.006], [0.012, 0.026, 0.018]], [small, 0xffffff, [s * 0.03, 0.168, -0.083], [0.0135, 0.009, 0.01]], [small, 0x1c1c22, [s * 0.03, 0.168, -0.092], [0.006, 0.0065, 0.004]], [box(0.034, 0.007, 0.012), c.hair, [s * 0.031, 0.186, -0.089], [1, 1, 1], [0, 0, s * -0.12]]]), ...gear.head(c)]),
    upper, fore: foreArm(c, fist), foreOpen: foreArm(c, open),
    thigh: merge([[ball, c.cloth, [0, 0, 0], [0.088, 0.088, 0.09]], [cone(0.087, 0.06, 0.44), c.cloth, [0, -0.22, 0]], [ball, c.cloth, [0, -0.15, -0.015], [0.078, 0.16, 0.08]], [box(0.09, 0.16, 0.035, 0.5), c.dark, [0, -0.2, -0.068], [1, 1, 1], [-0.06, 0, 0]]]),
    calf: merge([[ball, c.cloth, [0, 0, 0], [0.061, 0.061, 0.063]], [cone(0.059, 0.043, 0.43), c.cloth, [0, -0.215, 0]], [ball, c.cloth, [0, -0.13, 0.02], [0.052, 0.12, 0.052]], [ball, c.armor, [0, 0.0, -0.042], [0.05, 0.062, 0.034]], [cone(0.058, 0.054, 0.17), c.dark, [0, -0.35, 0]], [box(0.075, 0.18, 0.03, 0.5), c.armor, [0, -0.18, -0.052]]]),
    foot: merge([[box(0.092, 0.085, 0.2, 0.45), c.dark, [0, -0.03, -0.03]], [ball, c.dark, [0, -0.043, -0.125], [0.046, 0.034, 0.062]], [box(0.1, 0.022, 0.285, 0.4), 0x15181c, [0, -0.074, -0.045]], [box(0.05, 0.02, 0.09), c.armor, [0, 0.008, -0.08]]]),
  });
}
const shared = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.68, metalness: 0.05 });
const bodyMaterial = () => shared.clone();
// 내 화면의 팔. from 팔꿈치, to 손, side 0 오른손 1 왼손, palm 손바닥이 향하는 쪽
export function armMesh(from, to, side, palm) {
  const m = new THREE.Mesh(parts('swift').fore[side], shared); aimArm(m, from, to, palm); m.scale.setScalar(1.12); return m;
}
export function aimArm(m, from, to, palm) { aimHand(m, v3(...from), v3(...to), v3(...palm)); }
const D = v3(0, 0, 0), X = v3(0, 0, 0), Y = v3(0, 0, 0), Z = v3(0, 0, 0), basis = new THREE.Matrix4();
function aimBone(m, from, to) { m.position.copy(from); m.quaternion.setFromUnitVectors(DOWN, D.copy(to).sub(from).normalize()); }
function aimHand(m, from, to, palm) {
  Y.copy(from).sub(to).normalize(); Z.copy(palm).addScaledVector(Y, -palm.dot(Y)); if (Z.lengthSq() < 1e-4) Z.set(0, -Y.z, Y.y); Z.normalize(); X.crossVectors(Y, Z);
  m.position.copy(from); m.quaternion.setFromRotationMatrix(basis.makeBasis(X, Y, Z));
}
const d1 = v3(0, 0, 0), d2 = v3(0, 0, 0), mid = v3(0, 0, 0);
// 두 마디(l1, l2)가 a에서 b에 닿게 굽힌다. pole 쪽으로 관절이 꺾인다.
function bend(top, low, a, b, l1, l2, pole, palm = null) {
  d1.copy(b).sub(a); const len = Math.min(d1.length(), (l1 + l2) * 0.999) || 0.001; d1.normalize();
  const x = Math.max(-l1, Math.min(l1, (l1 * l1 - l2 * l2 + len * len) / (2 * len))), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  d2.copy(pole).addScaledVector(d1, -pole.dot(d1)).normalize();
  mid.copy(a).addScaledVector(d1, x).addScaledVector(d2, h);
  const end = b.clone().copy(a).addScaledVector(d1, len);
  aimBone(top, a, mid); if (palm) aimHand(low, mid, end, palm); else aimBone(low, mid, end); return end;
}

// 내 화면의 두 팔(어깨부터 주먹까지). set(i, 손 자리, 뻗은 정도)
export function createArms(opened = false, id = 'swift') {
  const g = new THREE.Group(), p = parts(id), S = v3(0, 0, 0), H = v3(0, 0, 0), pole = v3(0, 0, 0), Q = v3(0, 0, 0), K = 1.14;
  const arm = [1, -1].map((d, i) => { const u = new THREE.Mesh(p.upper, shared), f = new THREE.Mesh(p[opened ? 'foreOpen' : 'fore'][i], shared); u.scale.setScalar(K); f.scale.setScalar(K * 1.06); g.add(u, f); return { d, u, f }; });
  return { g, set(i, hand, drive, palm) { const { d, u, f } = arm[i]; S.set(d * (0.21 - drive * 0.06), -0.36 + drive * 0.07, 0.06 - drive * 0.24); H.set(...hand); pole.set(d * 0.9, -1, 0.3); bend(u, f, S, H, 0.28 * K, 0.31 * K, pole, Q.set(...palm)); } };
}
// createGun(id, hands): models.js의 총 모양. look: 영웅 이름 또는 'plain', 'armed'(과녁)
const dead0 = (r) => r.hp <= 0;
export function createBody(createGun, look = null, applyReload = null) {
  const g = new THREE.Group(), upper = new THREE.Group(), pivot = new THREE.Group(), mat = bodyMaterial(), empty = new THREE.BufferGeometry();
  g.rotation.order = 'YXZ'; pivot.rotation.order = 'YXZ'; g.add(upper); upper.add(pivot);
  const mesh = (parent) => { const m = new THREE.Mesh(empty, mat); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m; };
  const b = { pelvis: mesh(g), chest: mesh(upper), head: mesh(upper), ua: [mesh(upper), mesh(upper)], fa: [mesh(upper), mesh(upper)], th: [mesh(g), mesh(g)], ca: [mesh(g), mesh(g)], ft: [mesh(g), mesh(g)] };
  let dressed = null, opened = false;
  const dress = (id) => { if (dressed === id) return; dressed = id; const p = parts(id); for (const k of ['pelvis', 'chest', 'head']) b[k].geometry = p[k]; for (const i of [0, 1]) { b.ua[i].geometry = p.upper; b.fa[i].geometry = p.fore[i]; b.th[i].geometry = p.thigh; b.ca[i].geometry = p.calf; b.ft[i].geometry = p.foot; } opened = false; };
  const grab = (on) => { if (opened === on) return; opened = on; b.fa.forEach((m, i) => { m.geometry = parts(dressed)[on ? 'foreOpen' : 'fore'][i]; }); };
  const item = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.16, 14), new THREE.MeshStandardMaterial({ color: 0x3fc4ff, emissive: 0x3fc4ff, emissiveIntensity: 0.5 })); upper.add(item);
  const guns = {}; let gun = null, held;
  const hold = (id) => { if (held === id) return; held = id; s.draw = 1; for (const m of Object.values(guns)) m.visible = false; gun = null; if (!id || id === 'fist') return; gun = guns[id] ??= createGun(id, false); gun.scale.setScalar(0.82); gun.position.set(0.07, 0.03, -0.3); gun.visible = true; pivot.add(gun); gun.traverse((o) => { o.castShadow = true; }); };
  const s = { crouch: 0, slide: 0, run: 0, climb: 0, busy: 0, air: 0, fall: 0, draw: 0, phase: 0, mx: 0, mz: 0, speed: 0, x: null, z: 0, y: 0, vy: 0, t: 0, lean: 0, punch: 0, hand: 0, hits: 0, load: 0, tip: [0, 0, 0] };
  const side = [1, -1], J = v3(0, 0, 0), T = v3(0, 0, 0), T2 = v3(0, 0, 0), pole = v3(0, 0, 0), palm = v3(0, 0, 0);
  return { g, mat, update(r, dt) {
    dress(look || r.hero); hold(r.w); if (r.w === 'nade') gun.userData.setKind(r.pouch); s.t += dt;
    // 지난 위치와 비교해 어느 쪽으로 얼마나 빨리 가는지 안다
    if (s.x === null || Math.hypot(r.x - s.x, r.z - s.z) > 3) { s.x = r.x; s.z = r.z; s.y = r.y; }
    if (dt > 0) {
      const k = Math.min(1, dt * 10), dx = (r.x - s.x) / dt, dz = (r.z - s.z) / dt, c = Math.cos(r.yaw), n = Math.sin(r.yaw);
      s.mx += (dx * c - dz * n - s.mx) * k; s.mz += (dx * n + dz * c - s.mz) * k; s.vy += ((r.y - s.y) / dt - s.vy) * k; s.x = r.x; s.z = r.z; s.y = r.y;
    }
    s.speed = Math.min(12, Math.hypot(s.mx, s.mz));
    const to = (key, v, rate = 12) => { s[key] += (v - s[key]) * Math.min(1, dt * rate); return s[key]; };
    const dead = r.hp <= 0, slide = to('slide', r.sliding && !dead ? 1 : 0, 14), low = to('crouch', r.h < 1.5 && !r.sliding ? 1 : 0, 14), climb = to('climb', r.climbing && !dead ? 1 : 0, 16), busy = to('busy', r.busy && !dead ? 1 : 0, 12), fall = to('fall', dead ? 1 : 0, 8);
    const run = to('run', s.speed > 6 && -s.mz > 4 && !r.sliding && !r.busy && !dead ? 1 : 0, 8), air = to('air', r.air && !r.climbing && !dead ? 1 : 0, 10);
    s.draw = Math.max(0, s.draw - dt * 2.1); if ((r.punch || 0) !== s.hits) { s.hits = r.punch || 0; s.punch = 1; } s.punch = Math.max(0, s.punch - dt / PUNCH.end);
    const boxing = r.w === 'fist' && !dead0(r) ? punchPose(Math.max(0, s.hits - 1), s.punch > 0 ? (1 - s.punch) * PUNCH.end : 9, 0.16) : null; s.phase += s.speed * dt * (low > 0.5 ? 2.6 : 1.75);
    g.position.set(r.x, r.y, r.z); g.rotation.y = r.yaw; g.rotation.x = fall * 1.45; g.position.y += fall * 0.12;
    const move = Math.min(1, s.speed / 3) * (1 - slide) * (1 - climb) * (1 - air), dir = s.speed > 0.3 ? 1 / s.speed : 0, mx = s.mx * dir, mz = s.mz * dir;
    const breathe = Math.sin(s.t * 1.8) * 0.004, hip = 0.93 - low * 0.49 - slide * 0.6 - fall * 0.1 - move * 0.035 + Math.abs(Math.cos(s.phase)) * 0.045 * move;
    const lean = to('lean', -0.05 - low * 0.42 + slide * 0.55 - run * 0.2 * -Math.min(0, mz) - climb * 0.12 + (move * 0.1 * mz), 12);
    b.pelvis.position.set(0, hip, 0); b.pelvis.rotation.set(lean * 0.4, Math.sin(s.phase) * 0.12 * move, 0);
    upper.position.set(0, hip + 0.03, 0); upper.rotation.set(lean - (boxing ? Math.max(0, boxing.drive) * 0.24 : 0), boxing ? boxing.twist * 0.5 : 0, -mx * 0.07 * move);
    const twist = -0.35 * (1 - climb); b.chest.rotation.y = twist - Math.sin(s.phase) * 0.1 * run; b.chest.position.y = breathe;
    b.head.position.set(0, 0.52, 0); b.head.rotation.set(Math.max(-0.7, Math.min(0.7, r.pitch * 0.7 - lean * 0.9)), boxing ? -boxing.twist * 0.4 : 0, 0);
    // 총과 두 손
    pivot.position.set(0, 0.4 + breathe, 0);
    pivot.rotation.set(r.pitch - lean - run * 0.35, run * 0.55 + slide * 0.1, 0); pivot.updateMatrix();
    // 새 총은 허리(작은 총)나 등(긴 총)에서 꺼내 앞으로 가져온다
    const out = Math.min(1, Math.max(0, (0.72 - s.draw) / 0.72)), ease = out * out * (3 - 2 * out);
    if (gun) { const little = gun.userData.small; T.set(...(little ? [0.21, -0.42, 0.02] : [0.2, 0.12, 0.2])); gun.position.copy(T).lerp(T2.set(0.07, 0.03, -0.3), ease); gun.rotation.set((1 - ease) * (little ? -1.3 : 1.5), (1 - ease) * 0.4, 0); }
    // 장전: 내 화면과 같은 동작을 총과 손에 입힌다
    s.load = r.loading && gun ? s.load + dt : 0; const span = gun ? reloadTime(WEAPONS[r.w], r.tactical) : 1, at = gun && s.load ? reloadAt(WEAPONS[r.w], WEAPONS[r.w].shell ? s.load % span : Math.min(s.load, span), r.tactical) : { k: 0, rest: 0 };
    const pose = gun && applyReload ? reloadPose(r.w, at.k, gun.userData.spots, at.rest) : null, tip = pose ? pose.r : [0, 0, 0];
    if (gun) { applyReload?.(gun, pose); s.tip = s.tip.map((q, i) => q + (tip[i] - q) * Math.min(1, dt * 18)); gun.rotation.x += s.tip[0]; gun.rotation.y += s.tip[1]; gun.rotation.z += s.tip[2]; gun.updateMatrix(); }
    const free = Math.max(climb, busy); if (gun) gun.visible = free < 0.5 && !(climb > 0.1) && s.draw < 0.72;
    grab(climb > 0.5 || (!r.w && !r.busy));
    item.visible = busy > 0.5; if (item.visible) { const blue = r.using !== 'bandage'; item.material.color.setHex(blue ? 0x3fc4ff : 0xf4efe4); item.material.emissive.setHex(blue ? 0x3fc4ff : 0x4a8f5a); item.position.set(0.02, 0.24, -0.3); item.rotation.set(0.5, 0, s.t * (blue ? 0 : 6)); }
    side.forEach((d, i) => {
      if (gun) {
        const u = gun.userData, two = i === 0 ? pose?.right || [0, -0.11, 0.09] : pose?.left || u.support; T.set(...two).applyMatrix4(gun.matrix); if (i) T.lerp(T2.set(-0.14, -0.12, -0.26), 1 - ease); T.applyMatrix4(pivot.matrix);
      } else if (boxing) { const q = boxing.hands[i]; T.set(q[0], q[1] + 0.2, q[2] * 1.05).applyMatrix4(pivot.matrix); } else T.set(d * 0.12, -0.1, -0.3).applyMatrix4(pivot.matrix);
      if (climb > 0.01) { const w = Math.sin(s.t * 11 + i * Math.PI); T2.set(d * 0.17, r.mantling ? 0.1 : 0.72 + w * 0.16, -0.3 - Math.max(0, w) * 0.04); T.lerp(T2, climb); }
      if (busy > 0.01) { const a = s.t * 6; T2.set(i ? -0.05 + Math.sin(a) * 0.05 : 0.1, i ? 0.25 + Math.cos(a) * 0.05 : 0.2, -0.31); T.lerp(T2, busy); }
      J.set(d * 0.187 * Math.cos(twist), 0.425 + breathe, d * 0.187 * -Math.sin(twist)); pole.set(d * 0.55, -1, 0.35);
      // 손바닥 방향: 오른손은 손잡이를 안쪽으로 쥐고, 왼손은 총 아래를 받친다
      if (boxing) palm.set(...boxing.palms[i]); else if (gun && i && !pose && !gun.userData.small) palm.set(0.4, 1, 0); else palm.set(-d, i ? 0.25 : 0, 0);
      if (climb > 0.01) palm.lerp(T2.set(0, r.mantling ? -1 : 0, -1), climb);
      bend(b.ua[i], b.fa[i], J, T, 0.28, 0.31, pole, palm);
    });
    // 다리
    side.forEach((d, i) => {
      const a = s.phase + i * Math.PI, step = Math.sin(a), up = Math.max(0, Math.cos(a)), reach = Math.min(0.38, s.speed * 0.052) * move;
      T.set(d * 0.1 + mx * step * reach, 0.09 + up * Math.min(0.26, s.speed * 0.036) * move, mz * step * reach + (1 - move) * (i ? -0.09 : 0.09) + low * (i ? -0.2 : 0.2));
      let toe = -up * 0.7 * move * (mz < 0 ? 1 : -0.4);
      if (air > 0.01) { T2.set(d * 0.12, 0.3 + (i ? 0.1 : -0.06) + Math.max(-0.1, Math.min(0.12, s.vy * 0.02)), i ? -0.2 : 0.22); T.lerp(T2, air); toe -= 0.5 * air; }
      if (slide > 0.01) { T2.set(d * 0.1, i ? 0.12 : 0.1, i ? -0.78 : -0.3); T.lerp(T2, slide); toe += (i ? 0.6 : 0) * slide; }
      if (climb > 0.01) { const w = Math.sin(s.t * 11 + i * Math.PI); T2.set(d * 0.12, 0.34 - w * 0.2, -0.24); T.lerp(T2, climb); toe += 0.5 * climb; }
      J.set(d * 0.088, hip - 0.03, 0); pole.set(d * 0.18, 0.05, -1);
      const end = bend(b.th[i], b.ca[i], J, T, 0.44, 0.43, pole); b.ft[i].position.copy(end); b.ft[i].rotation.set(toe, -d * 0.12, 0);
    });
  } };
}
export const heroColor = (id) => HEROES[id].color;
