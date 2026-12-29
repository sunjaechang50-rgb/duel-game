// 맵마다 다른 하늘, 햇빛, 배경. 여기 있는 것은 보이기만 하고 부딪히지 않는다.
import * as THREE from 'three';
import { material } from './materials.js';
import { MAPS } from './maps.js';

export const THEMES = {
  colosseum: { top: 0x2c6fc4, low: 0xdfe6ea, sun: [0.55, 0.75, 0.3], light: 0xffe6bd, power: 4, sky: 0xc4dcf6, ground: 0xb08a58, fill: 1.15, fog: [0xdcd8cc, 60, 210], exposure: 0.95, bloom: 0.22 },
  canyon: { top: 0x3b8fd6, low: 0xf7b27c, sun: [-0.5, 0.5, 0.45], light: 0xffd09a, power: 4.4, sky: 0xc4dcf5, ground: 0xc4704a, fill: 0.85, fog: [0xf0b68c, 60, 230], exposure: 0.95, bloom: 0.22 },
  neon: { top: 0x070a1c, low: 0x3b2256, sun: [0.3, 0.8, -0.35], light: 0x8fa8ff, power: 1.3, sky: 0x7a86d8, ground: 0x7a3a6a, fill: 1.5, fog: [0x241a3c, 18, 95], exposure: 1.25, bloom: 0.6, night: true },
  island: { top: 0x1f7fdc, low: 0xcfeaf6, sun: [0.45, 0.72, -0.4], light: 0xfff0d4, power: 3.9, sky: 0xc9e6ff, ground: 0xcdbb9a, fill: 0.95, fog: [0xcfe6f2, 70, 260], exposure: 0.88, bloom: 0.2 },
  yard: { top: 0x4a90cc, low: 0xf9cf9c, sun: [0.55, 0.62, 0.35], light: 0xffe2b8, power: 3.6, sky: 0xcfe4ff, ground: 0x8a7360, fill: 1, fog: [0xf0cfa8, 50, 160], exposure: 1, bloom: 0.2 },
};

export function createSky() {
  return new THREE.Mesh(new THREE.SphereGeometry(300, 32, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color() }, low: { value: new THREE.Color() }, glow: { value: new THREE.Color() }, dir: { value: new THREE.Vector3() }, night: { value: 0 } },
    vertexShader: 'varying vec3 p; void main(){ p=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 p; uniform vec3 top,low,glow,dir; uniform float night;
      float h(vec2 q){ return fract(sin(dot(q,vec2(127.1,311.7)))*43758.5453); }
      float n(vec2 q){ vec2 i=floor(q),f=fract(q); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){ vec3 d=normalize(p); float y=max(d.y,0.);
        vec3 c=mix(low,top,pow(smoothstep(0.,.7,y),.7));
        if(d.y>.02){ vec2 q=d.xz/(d.y+.18)*1.6; float k=n(q)*.5+n(q*2.1)*.28+n(q*4.3)*.14+n(q*8.7)*.08;
          c=mix(c,mix(low,vec3(1.),.75)*(1.-night*.8),smoothstep(.52,.8,k)*smoothstep(.02,.22,d.y)*(.75-night*.45)); }
        float s=max(dot(d,normalize(dir)),0.);
        c+=glow*(pow(s,1400.)*9.+pow(s,60.)*.35+pow(s,8.)*.14)*(1.-night*.8);
        c+=night*step(.9975,h(floor(d.xz/(abs(d.y)+.2)*160.)))*smoothstep(.1,.4,d.y)*.8;
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
}

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), W = new THREE.Vector3();
const place = (x, y, z, ry = 0, sx = 1, sy = sx, sz = sx, rx = 0) => M.clone().compose(V.set(x, y, z), Q.setFromEuler(E.set(rx, ry, 0, 'YXZ')), W.set(sx, sy, sz));
const many = (group, geo, mat, list, shadow = false) => { const m = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((q, i) => m.setMatrixAt(i, q)); m.castShadow = shadow; m.receiveShadow = true; m.computeBoundingSphere(); group.add(m); return m; };
const plain = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...o });
const lamp = (color, k = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), fog: false });
const rand = (i, k = 0) => { const v = Math.sin(i * 91.7 + k * 37.3) * 43758.5; return v - Math.floor(v); };
const tiled = (kind, u, v) => { const m = material(kind).clone(); m.userData = {}; for (const k of ['map', 'normalMap']) { m[k] = m[k].clone(); m[k].repeat.set(u, v); } return m; };

function archGeometry(w, h, depth) {
  const s = new THREE.Shape([[-w / 2, 0], [w / 2, 0], [w / 2, h], [-w / 2, h]].map(([x, y]) => new THREE.Vector2(x, y)));
  const r = w * 0.31, hole = new THREE.Path(); hole.moveTo(-r, 0.01); hole.lineTo(-r, h * 0.52); hole.absarc(0, h * 0.52, r, Math.PI, 0, true); hole.lineTo(r, 0.01); hole.closePath(); s.holes.push(hole);
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 8 }), uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 2.4, uv.getY(i) / 2.4);
  return g;
}

const BUILD = {
  colosseum(g) {                                               // 참고 사진: 무너진 객석, 아치, 이끼 낀 지하 통로
    const R = 18, wall = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.05, R + 0.05, 4, 96, 1, true), tiled('ruin', 50, 1.8)); wall.material.side = THREE.BackSide; wall.position.y = 2; wall.receiveShadow = true; g.add(wall);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(R + 1.4, R + 1.4, 0.3, 96, 1, false), tiled('marble', 30, 1)); const top = new THREE.Mesh(new THREE.RingGeometry(R, R + 2.6, 96).rotateX(-Math.PI / 2), tiled('marble', 16, 16)); top.position.y = 4.02; top.receiveShadow = true; g.add(top); rim.geometry.dispose();
    // 사진처럼 아래는 매끈한 경사, 위는 부서진 계단식 객석
    const lathe = (pts, kind, u, v, tint) => { const m = new THREE.Mesh(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 96), tiled(kind, u, v)); m.material.side = THREE.DoubleSide; m.material.color.set(tint); m.receiveShadow = m.castShadow = true; g.add(m); };
    lathe([[R + 2.6, 4], [R + 2.6, 6.2], [R + 3.4, 6.2]], 'ruin', 60, 1.6, 0xffffff);
    const steps = []; for (let i = 0; i < 9; i++) { const r = R + 3.4 + i * 1.05, y = 6.2 + i * 0.6; steps.push([r, y], [r, y + 0.6]); } lathe(steps, 'marble', 60, 5, 0xb9a98c);
    lathe([[R + 12.8, 11.6], [R + 14.6, 11.6]], 'marble', 60, 1, 0xc8b592);
    const wedge = new THREE.BoxGeometry(0.9, 1.4, 9.6); many(g, wedge, tiled('ruin', 3, 1), Array.from({ length: 34 }, (_, i) => i).filter((i) => rand(i, 9) > 0.25).map((i) => { const a = (i + 0.5) / 34 * 6.283, r = R + 8; return place(Math.sin(a) * r, 8.5 + rand(i) * 0.5, Math.cos(a) * r, a, 1, 0.7 + rand(i, 1) * 0.7, 0.75 + rand(i, 2) * 0.3, -0.52); }), true);
    const n = 52, w = (Math.PI * 2 * (R + 14.6)) / n, arch = archGeometry(w + 0.04, 5.4, 1.6), tiers = [], bands = [], stubs = [];
    const tall = (i) => i % n > 30 && i % n < 44;                // 바깥벽은 한쪽만 온전히 남아 있다
    for (let i = 0; i < n; i++) { const a = (i / n) * 6.283, at = (r, y) => place(Math.sin(a) * r, y, Math.cos(a) * r, a), r = R + 14.6;
      tiers.push(at(r, 11.5)); bands.push(at(r + 0.7, 16.95)); if (tall(i)) { tiers.push(at(r, 17.2), at(r, 22.6)); bands.push(at(r + 0.7, 22.5), at(r + 0.7, 28)); } else stubs.push(place(Math.sin(a) * (r + 0.8), 17.2 + rand(i) * 0.8, Math.cos(a) * (r + 0.8), a, w * (0.5 + rand(i, 1) * 0.5), 0.6 + rand(i, 2) * 2.4, 1.3)); }
    many(g, arch, tiled('ruin', 1, 1), tiers); many(g, new THREE.BoxGeometry(w + 0.1, 0.5, 2.2), tiled('marble', 2, 0.3), bands); many(g, new THREE.BoxGeometry(1, 1, 1), tiled('ruin', 1.5, 1), stubs);
    // 아래쪽 벽의 어두운 아치 문
    const dark = plain(0x2a2018), door = new THREE.Shape(); door.moveTo(-0.75, 0); door.lineTo(-0.75, 1.5); door.absarc(0, 1.5, 0.75, Math.PI, 0, true); door.lineTo(0.75, 0);
    const hole = new THREE.ShapeGeometry(door, 8); many(g, hole, dark, Array.from({ length: 26 }, (_, i) => { const a = i / 26 * 6.283; return place(Math.sin(a) * (R - 0.0), 0.2, Math.cos(a) * (R - 0.0), a + Math.PI); }));
    many(g, hole, dark, Array.from({ length: 40 }, (_, i) => { const a = i / 40 * 6.283; return place(Math.sin(a) * (R + 2.57), 4.02, Math.cos(a) * (R + 2.57), a + Math.PI, 0.8); }));
    // 이끼와 풀, 벽 위의 부스러기. 부딪히지 않으므로 작게 둔다
    const tuft = new THREE.ConeGeometry(0.035, 0.24, 3), green = plain(0x6f8a35), pale = plain(0xa3a052), a1 = [], a2 = [], bits = [], pads = [], boxes = MAPS.colosseum.boxes;
    boxes.filter((b) => b.c === 'ruin' && b.h > 1).forEach((b, k) => { const m = Math.round(b.w * b.d * 1.1); for (let i = 0; i < m; i++) { const x = b.x + (rand(i, k) - 0.5) * (b.w - 0.1), z = b.z + (rand(i, k + 50) - 0.5) * (b.d - 0.1), y = b.y + b.h; const e = Math.abs(x - b.x) > b.w * 0.3;
      if (rand(i, k + 90) > 0.5) (i % 2 ? a1 : a2).push(place(x, y + 0.08, z, i, 0.5 + rand(i, 3) * 0.7)); else if (e) bits.push(place(x, y + 0.03, z, rand(i, 4) * 3, 0.16 + rand(i, 5) * 0.2, 0.12, 0.14 + rand(i, 6) * 0.16)); }
      for (const s of [-1, 1]) for (let i = 0; i < b.d + b.w; i++) if (b.y === 0) { const alongX = b.w > b.d, t = rand(i, k + 7) - 0.5; a1.push(alongX ? place(b.x + t * b.w, 0.1, b.z + s * (b.d / 2 + 0.12), i, 0.6 + rand(i, 8)) : place(b.x + s * (b.w / 2 + 0.12), 0.1, b.z + t * b.d, i, 0.6 + rand(i, 8))); } });
    for (let i = 0; i < 900; i++) { const c = i % 2, x = c ? (rand(i) - 0.5) * 3 : (rand(i) - 0.5) * 30, z = (rand(i, 1) - 0.5) * (c ? 23 : 30); if (Math.hypot(x, z) < R - 0.4 && !boxes.some((b) => b.y === 0 && Math.abs(x - b.x) < b.w / 2 && Math.abs(z - b.z) < b.d / 2)) (i % 3 ? a1 : a2).push(place(x, 0.1, z, i, 0.5 + rand(i, 2) * 0.8)); }
    for (let i = 0; i < 34; i++) for (const s of [-1, 1]) if (rand(i, s + 4) > 0.35) { const z = i * 0.7 - 11.6; pads.push(place(s * 1.86, 0.1, z, rand(i, s + 6) * 0.4, 0.3, 0.22, 0.36)); }       // 사진 속 통로 양쪽의 돌
    many(g, tuft, green, a1); many(g, tuft, pale, a2); const unit = new THREE.BoxGeometry(1, 1, 1); many(g, unit, tiled('ruin', 0.4, 0.2), bits, true); many(g, unit, tiled('marble', 0.3, 0.3), pads, true);
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 24).rotateX(-Math.PI / 2), tiled('grass', 1, 7)); strip.material.color.set(0xd2e6a8); strip.position.y = 0.012; strip.receiveShadow = true; g.add(strip);
    // 벽에 난 얕은 아치 무늬
    const niche = []; for (const b of boxes) if (b.c === 'ruin' && b.y === 0 && b.h >= 3 && b.h < 4 && b.w < 2 && b.d >= 2.6) for (let z = b.z - b.d / 2 + 1.3; z <= b.z + b.d / 2 - 1.2; z += 2.4) for (const s of [-1, 1]) niche.push(place(b.x + s * (b.w / 2 + 0.012), 0.35, z, s * Math.PI / 2, 0.8));
    many(g, hole, plain(0x3d2e20), niche);
    // 다리와 무대의 난간 기둥
    many(g, new THREE.BoxGeometry(0.1, 2.95, 0.1), material('wood'), [-5.2, 5.2].flatMap((x) => [place(x, 1.47, 0.9), place(x, 1.47, -0.9)]), true);
  },
  canyon(g) {
    const mesa = new THREE.CylinderGeometry(0.8, 1.1, 1, 9, 5); jitter(mesa, 0.12);
    many(g, mesa, tiled('rock', 8, 3), Array.from({ length: 26 }, (_, i) => { const a = (i / 26) * 6.28 + rand(i) * 0.2, r = 52 + rand(i, 1) * 70, h = 22 + rand(i, 2) * 34; return place(Math.sin(a) * r, h / 2 - 3, Math.cos(a) * r, rand(i, 3) * 6, 9 + rand(i, 4) * 13, h, 9 + rand(i, 5) * 10); }));
    const land = new THREE.Mesh(new THREE.CircleGeometry(230, 40).rotateX(-Math.PI / 2), tiled('dust', 50, 50)); land.position.y = -0.6; g.add(land);
    const cliff = new THREE.DodecahedronGeometry(1, 1); jitter(cliff, 0.18);
    many(g, cliff, tiled('rock', 2, 2), Array.from({ length: 62 }, (_, i) => { const t = i / 62 * 116, s = 3.4 + rand(i) * 2.6; const [x, z] = t < 34 ? [-28.6, t * 2 - 34] : t < 58 ? [(t - 34) * 2 - 24, 38.6] : t < 92 ? [28.6, 34 - (t - 58) * 2] : [24 - (t - 92) * 2, -38.6]; return place(x, 8 + rand(i, 1) * 3, z, rand(i, 2) * 6, s, s * 1.2, s); }));
    const steel = plain(0x59504c, { metalness: 0.8, roughness: 0.4 });
    many(g, new THREE.BoxGeometry(0.09, 0.09, 68), steel, [place(-0.8, 0.05, 0), place(0.8, 0.05, 0)]);
    many(g, new THREE.BoxGeometry(2.6, 0.07, 0.35), material('wood'), Array.from({ length: 56 }, (_, i) => place(0, 0.02, i * 1.22 - 33.5)));
    many(g, new THREE.CylinderGeometry(0.42, 0.42, 0.12, 18).rotateZ(Math.PI / 2), steel, [-4.6, -3.4, 3.4, 4.6].flatMap((z) => [place(-1.52, 0.42, z), place(1.52, 0.42, z)]));
    many(g, new THREE.BoxGeometry(3.06, 0.24, 12.05), plain(0xe0a83a), [place(0, 2.75, 0)]);
    many(g, new THREE.BoxGeometry(0.04, 0.8, 1.3), plain(0x182430, { roughness: 0.15, metalness: 0.6 }), [-4.4, -2.2, 0, 2.2, 4.4].flatMap((z) => [place(-1.51, 1.9, z), place(1.51, 1.9, z)]));
    many(g, new THREE.ConeGeometry(0.16, 0.5, 5), plain(0xc2a04e), Array.from({ length: 130 }, (_, i) => place((rand(i) - 0.5) * 46, 0.18, (rand(i, 1) - 0.5) * 66, rand(i, 2) * 6, 0.6 + rand(i, 3))));
  },
  neon(g) {
    const tower = new THREE.BoxGeometry(1, 1, 1), skin = tiled('facade', 3, 8);
    many(g, tower, skin, Array.from({ length: 46 }, (_, i) => { const a = (i / 46) * 6.28, r = 36 + rand(i) * 40, h = 16 + rand(i, 1) * 38; return place(Math.sin(a) * r, h / 2, Math.cos(a) * r * 1.2, rand(i, 2), 8 + rand(i, 3) * 7, h, 8 + rand(i, 4) * 7); }));
    for (const b of MAPS.neon.boxes) if (b.c === 'facade') { const roof = new THREE.Mesh(new THREE.PlaneGeometry(b.w, b.d).rotateX(-Math.PI / 2), tiled('asphalt', b.w / 5, b.d / 5)); roof.position.set(b.x, b.y + b.h + 0.012, b.z); roof.receiveShadow = true; g.add(roof); }      // 올라설 수 있는 지붕
    const words = [['라멘', 0xff4d6d], ['야시장', 0xffb02e], ['오락실', 0x37e0ff], ['만화방', 0xb46bff], ['국수', 0xff7a2e], ['24시', 0x4dffb0], ['찻집', 0xff5ec4], ['책방', 0x5aa8ff]];
    const spots = [[-3.97, 3.7, 10.5, 1], [-3.97, 4.6, 7, 1], [3.97, 3.9, 12, -1], [3.97, 3.2, 7.6, -1], [8.03, 3.8, 9, 1], [-9.03, 3.6, 8, -1], [14.96, 4.4, 4, -1], [-14.96, 4.6, 13, 1]];
    spots.forEach(([x, y, z, f], i) => [1, -1].forEach((s) => { const [t, c] = words[(i + (s < 0 ? 3 : 0)) % 8], m = neonSign(t, c); m.position.set(x * s, y, z * s); m.rotation.y = f * s * Math.PI / 2; g.add(m); }));
    const bulbs = [], colors = []; for (let k = 0; k < 7; k++) for (let i = 0; i < 9; i++) { const t = i / 8; bulbs.push(place(-3.8 + t * 7.6, 5.3 - Math.sin(t * Math.PI) * 0.8, -15 + k * 5)); colors.push(k); }
    const lights = many(g, new THREE.SphereGeometry(0.13, 10, 8), lamp(0xffffff, 1.7), bulbs); colors.forEach((k, i) => lights.setColorAt(i, new THREE.Color([0xff8a4a, 0xff5a7a, 0x5ad0ff][k % 3])));
    const strips = [[0, 1.26, 0.8, 0x37e0ff], [0, 1.26, -0.8, 0xff4d9a]]; for (const [x, z, y, c] of strips) { const m = new THREE.Mesh(new THREE.BoxGeometry(2, 0.12, 0.06), lamp(c, 2)); m.position.set(x, y + 1, z); g.add(m); }
    for (const [x, z, c] of [[0, 8, 0xff6a8a], [0, -8, 0x4ac8ff], [-11.5, 5, 0xffa04a], [11.5, -5, 0xffa04a], [11.5, 8, 0xb070ff], [-11.5, -8, 0x50ffc0]]) { const l = new THREE.PointLight(c, 60, 15, 1.6); l.position.set(x, 4.2, z); g.add(l); }
    many(g, new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x1a2036, roughness: 0.04, metalness: 0.9 }), Array.from({ length: 16 }, (_, i) => place((rand(i) - 0.5) * 26, 0.012, (rand(i, 1) - 0.5) * 40, rand(i, 2) * 6, 0.6 + rand(i, 3), 1, 0.4 + rand(i, 4) * 0.6)));
  },
  island(g) {
    const sea = new THREE.Mesh(new THREE.CircleGeometry(290, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x1277b8, roughness: 0.18, metalness: 0.35, normalMap: tiled('sand', 90, 90).normalMap })); sea.position.y = -7; g.add(sea);
    const cliff = new THREE.CylinderGeometry(1, 1.25, 1, 28, 4); jitter(cliff, 0.06); many(g, cliff, tiled('cliff', 14, 1), [place(0, -4.3, 0, 0, 46, 8, 52)]);
    const land = new THREE.Mesh(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), tiled('cliff', 8, 9)); land.scale.set(45.8, 1, 51.8); land.position.y = -0.28; land.receiveShadow = true; g.add(land);
    const homes = [], domes = [], doors = [];
    for (let i = 0; i < 34; i++) { const side = i % 2 ? 1 : -1, end = i % 5 === 0, x = end ? (rand(i) - 0.5) * 40 : side * (23 + rand(i) * 11), z = end ? side * (30 + rand(i, 1) * 9) : (rand(i, 1) - 0.5) * 64, w = 4 + rand(i, 2) * 3.5, h = 4 + rand(i, 3) * 6;
      homes.push(place(x, h / 2, z, 0, w, h, w * 0.9)); if (i % 3 === 0) domes.push(place(x, h, z, 0, w * 0.4)); doors.push(place(x - Math.sign(x) * (w / 2 + 0.02), h - 1.3, z, 0, 0.08, 1.3, 0.8)); }
    many(g, new THREE.BoxGeometry(1, 1, 1), tiled('plaster', 1, 1), homes); many(g, new THREE.SphereGeometry(1, 24, 12, 0, 6.3, 0, 1.6), plain(0x1f62c4, { roughness: 0.4 }), domes); many(g, new THREE.BoxGeometry(1, 1, 1), plain(0x1f62c4), doors);
    const leaf = [], bloom = []; for (const [cx, cz, lx, lz] of [[3.6, 6.5, 3, 0.8], [-5.5, 5.6, 0.8, 2.6], [5, 14.5, 2.2, 0.8]]) for (const s of [1, -1]) for (let i = 0; i < 16; i++) { const x = (cx + (rand(i, cx) - 0.5) * lx) * s, z = (cz + (rand(i, cz) - 0.5) * lz) * s; (i % 3 ? leaf : bloom).push(place(x, 1.18 + rand(i, 5) * 0.12, z, i, 0.2 + rand(i, 6) * 0.1)); }
    for (let i = 0; i < 120; i++) { const s = i % 2 ? 1 : -1, z = Math.round((rand(i % 12) - 0.5) * 5) * 8 + rand(i, 1) * 3; bloom.push(place(s * 17.95, 4.4 - rand(i, 2) * 1.8, z, i, 0.22 + rand(i, 3) * 0.14)); }
    const ball = new THREE.IcosahedronGeometry(1, 1); many(g, ball, plain(0x4f8a3c), leaf); many(g, ball, plain(0xe0408a), bloom);
    // 싸우는 집들의 파란 문, 창문, 옥상 띠
    const blue = plain(0x1f62c4, { roughness: 0.55 }), unit = new THREE.BoxGeometry(1, 1, 1), trims = [], frames = [];
    for (const [x, z, w, d, h] of [[-15.5, 0, 5, 7, 3.2], [-9, 13, 6, 5.6, 3.2], [13, 16.5, 4, 4, 3.2], [0, 19, 6, 1, 2.6]]) for (const s of [1, -1]) {
      trims.push(place(x * s, h - 0.22, z * s, 0, w + 0.05, 0.16, d + 0.05));
      if (h < 3) continue;
      for (const f of [1, -1]) { trims.push(place(x * s + f * (w / 2 + 0.01), 1.05, z * s + 1.2, 0, 0.05, 2.1, 1)); for (const k of [-1, 0.4]) frames.push(place(x * s + f * (w / 2 + 0.01), 1.9, z * s + k, 0, 0.06, 0.9, 0.8)); frames.push(place(x * s - 1, 1.9, z * s + f * (d / 2 + 0.01), 0, 0.8, 0.9, 0.06)); }
    }
    for (const s of [1, -1]) for (let z = -22; z <= 22; z += 5.5) { trims.push(place(s * 17.98, 0.35, z, 0, 0.06, 0.7, 5.5)); if (Math.round(z / 5.5) % 2) frames.push(place(s * 17.97, 2.2, z, 0, 0.08, 1.2, 1)); }
    many(g, unit, blue, trims); many(g, unit, plain(0x3f86dc, { roughness: 0.3 }), frames);
    many(g, new THREE.BoxGeometry(0.16, 2.8, 0.16), material('wood'), [-10, -5, 5, 10].flatMap((x) => [place(x, 1.4, 1.2), place(x, 1.4, -1.2)]), true);
  },
  yard(g) {
    const land = new THREE.Mesh(new THREE.CircleGeometry(230, 40).rotateX(-Math.PI / 2), tiled('grass', 70, 70)); land.position.y = -1.2; g.add(land);
    const hill = new THREE.SphereGeometry(1, 16, 8); many(g, hill, tiled('cliff', 4, 2), Array.from({ length: 16 }, (_, i) => { const a = i / 16 * 6.28; return place(Math.sin(a) * 120, -4, Math.cos(a) * 120, a, 34, 12 + rand(i) * 20, 26); }));
  },
};
export function buildScenery(theme) { const g = new THREE.Group(); BUILD[theme]?.(g); return g; }

// 모서리가 살짝 울퉁불퉁한 바위. 안쪽으로만 밀어서 부딪히는 범위보다 커지지 않는다.
export function jitter(geo, amount) {
  const p = geo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = Math.sin(v.x * 3.1 + v.y * 5.3) * Math.sin(v.z * 4.7 + v.y * 2.1 + v.x) * 0.5 + 0.5; const k = 1 - amount * n; p.setXYZ(i, v.x * k, v.y, v.z * k); }
  geo.computeVertexNormals(); return geo;
}
function neonSign(text, color) {
  const c = document.createElement('canvas'), g = c.getContext('2d'), f = '800 92px Pretendard,"Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",sans-serif';
  g.font = f; c.width = Math.ceil(g.measureText(text).width) + 60; c.height = 140; g.font = f; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.strokeStyle = g.fillStyle = '#fff'; g.lineWidth = 7; g.strokeRect(10, 10, c.width - 20, 120); g.fillText(text, c.width / 2, 74);
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(c.width / 110, 1.27), new THREE.MeshBasicMaterial({ map, color: new THREE.Color(color).multiplyScalar(2.2), transparent: true, side: THREE.DoubleSide, fog: false }));
  m.userData.sign = true; return m;
}
