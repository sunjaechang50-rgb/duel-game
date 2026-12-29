// 재질. photo가 있으면 texdata.js의 사진을 쓰고, 나머지는 캔버스에 무늬와 높낮이를 그려 색과 요철을 만든다.
import * as THREE from 'three';
import { PHOTOS } from './texdata.js';
const S = 256;
const SPEC = {
  marble: { p: 'blocks', rows: 4, cols: 2, color: [200, 184, 152], vary: 16, tile: 2.4, bump: 2 },
  column: { p: 'blocks', rows: 3, cols: 1, color: [228, 210, 176], vary: 12, tile: 3, bump: 1.6 },
  brick: { p: 'blocks', rows: 9, cols: 4, color: [186, 124, 84], vary: 26, tile: 2.2, bump: 2.2 },
  ruin: { p: 'blocks', rows: 18, cols: 5, color: [184, 150, 112], vary: 27, tile: 2.6, bump: 2, moss: 0.35, soft: 0.45 },
  earth: { p: 'noise', color: [136, 118, 82], vary: 40, tile: 4, bump: 2, moss: 0.95, photo: 1.2 },
  grass: { p: 'noise', color: [140, 138, 84], vary: 34, tile: 4, bump: 1.6, moss: 0.95, photo: 1.2 },
  cliff: { p: 'noise', color: [140, 124, 76], vary: 60, tile: 12, bump: 3, moss: 0.6, photo: 1.4 },
  tile: { p: 'blocks', rows: 4, cols: 4, color: [214, 196, 164], vary: 14, tile: 3, bump: 1.4, photo: 1, rough: 0.62 },
  planter: { p: 'blocks', rows: 3, cols: 3, color: [196, 112, 78], vary: 14, tile: 1.4, bump: 1.4 },
  sand: { p: 'noise', color: [222, 186, 132], vary: 34, tile: 6, bump: 1.6 },
  dust: { p: 'noise', color: [214, 142, 92], vary: 34, tile: 4, bump: 1.8, photo: 1.5 },
  rock: { p: 'noise', color: [186, 98, 62], vary: 60, tile: 5, bump: 3, strata: true, photo: 1.6 },
  plaster: { p: 'noise', color: [244, 241, 233], vary: 14, tile: 4, bump: 0.8 },
  asphalt: { p: 'noise', color: [44, 48, 62], vary: 24, tile: 5, bump: 1, rough: 0.32, metal: 0.25 },
  metal: { p: 'panels', color: [118, 132, 146], vary: 12, tile: 1.6, bump: 2, rough: 0.42, metal: 0.65 },
  kiosk: { p: 'panels', color: [196, 66, 92], vary: 10, tile: 1.6, bump: 2, rough: 0.4, metal: 0.4 },
  train: { p: 'panels', color: [62, 128, 122], vary: 14, tile: 2, bump: 2, rough: 0.45, metal: 0.5 },
  facade: { p: 'windows', color: [58, 60, 82], vary: 10, tile: 4, bump: 2, rough: 0.7 },
  wood: { p: 'planks', color: [164, 116, 72], vary: 24, tile: 2, bump: 2 },
  crate: { p: 'crate', color: [188, 136, 84], vary: 20, tile: 0, bump: 2.4 },
  floor: { p: 'panels', color: [150, 163, 175], vary: 8, tile: 4, bump: 1 },
  stone: { p: 'panels', color: [220, 213, 198], vary: 8, tile: 2, bump: 1.2 },
  wall: { p: 'panels', color: [108, 129, 152], vary: 8, tile: 4, bump: 1.4 },
  pillar: { p: 'panels', color: [240, 182, 74], vary: 8, tile: 2, bump: 1.2 },
  team0: { p: 'panels', color: [47, 163, 154], vary: 8, tile: 2, bump: 1.2 },
  team1: { p: 'panels', color: [224, 102, 79], vary: 8, tile: 2, bump: 1.2 },
};
const canvas = (n = S) => { const c = document.createElement('canvas'); c.width = c.height = n; return [c, c.getContext('2d')]; };

// 이어 붙여도 티가 나지 않는 얼룩무늬
function noise(seed) {
  let s = seed; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const out = new Float32Array(S * S);
  for (const [n, amp] of [[4, 0.42], [8, 0.26], [16, 0.16], [64, 0.1], [128, 0.06]]) {
    const g = Float32Array.from({ length: n * n }, rnd), k = n / S;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const fx = x * k, fy = y * k, x0 = fx | 0, y0 = fy | 0, x1 = (x0 + 1) % n, y1 = (y0 + 1) % n;
      const u = (fx - x0) ** 2 * (3 - 2 * (fx - x0)), v = (fy - y0) ** 2 * (3 - 2 * (fy - y0));
      out[y * S + x] += amp * ((g[y0 * n + x0] * (1 - u) + g[y0 * n + x1] * u) * (1 - v) + (g[y1 * n + x0] * (1 - u) + g[y1 * n + x1] * u) * v);
    }
  }
  return out;
}

function draw(spec, seed) {
  const n = noise(seed), tone = new Float32Array(S * S), high = new Float32Array(S * S), glow = spec.p === 'windows' ? new Float32Array(S * S * 3) : null;
  const rand = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7 + seed) * 43758.5453; return v - Math.floor(v); };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x; let t = n[i] - 0.5, h = n[i] * 0.4;
    if (spec.p === 'blocks') {
      const row = Math.floor((y / S) * spec.rows), off = row % 2 ? 0.5 : 0, fx = ((x / S) * spec.cols + off) % spec.cols, col = Math.floor(fx);
      const ex = Math.min(fx - col, 1 - fx + col) * (S / spec.cols), fy = (y / S) * spec.rows - row, ey = Math.min(fy, 1 - fy) * (S / spec.rows), e = Math.min(ex, ey);
      const joint = Math.min(1, e / 3); t = t * 0.8 + (rand(row, col) - 0.5) * 1.1 - (1 - joint) * 2.2 * (spec.soft || 1) + (spec.soft ? (n[(i * 3 + 500) % (S * S)] - 0.5) * 1.6 : 0); h = h * 0.5 + joint;
    } else if (spec.p === 'panels' || spec.p === 'crate') {
      const e = Math.min(x, y, S - 1 - x, S - 1 - y), line = Math.min(1, e / 3);
      t = t * 0.8 - (1 - line) * 2; h = h * 0.15 + line;
      if (spec.p === 'crate') {
        const rim = e < 30, d = Math.abs(x - y) < 16 || rim; const plank = Math.floor(y / 32);
        t += d ? 0.5 : (rand(plank, 1) - 0.5) * 1.2 - 0.5; h = (d ? 1 : 0.45) - (!d && y % 32 < 3 ? 0.3 : 0) + n[i] * 0.2;
      } else if (Math.hypot(Math.min(x, S - x) - 14, Math.min(y, S - y) - 14) < 4) { t -= 1; h -= 0.4; }
    } else if (spec.p === 'planks') {
      const p = Math.floor(x / 43), e = Math.min(x % 43, 42 - (x % 43)); t = t * 0.6 + (rand(p, 3) - 0.5) * 1.4 + Math.sin(y * 0.09 + p * 5 + n[i] * 14) * 0.25 - (e < 2 ? 2 : 0); h = Math.min(1, e / 3);
    } else if (spec.p === 'windows') {
      const cx = Math.floor(x / 64), cy = Math.floor(y / 64), wx = x % 64, wy = y % 64, w = wx > 12 && wx < 52 && wy > 10 && wy < 50, bar = Math.abs(wx - 32) < 2;
      h = w ? 0.2 : 0.8; t -= w ? 1.6 : 0;
      if (w && !bar && rand(cx, cy) > 0.55) { const c = rand(cy, cx + 9) > 0.35 ? [1, 0.72, 0.36] : [0.35, 0.85, 1], k = 0.55 + 0.45 * (wy / 50); c.forEach((v, j) => { glow[i * 3 + j] = v * k; }); }
    } else if (spec.strata) { const band = Math.sin((y / S) * Math.PI * 8 + n[i] * 9) * 0.6 + Math.sin((y / S) * Math.PI * 22 + n[i] * 7) * 0.4; t += band * 0.2; h = n[i] * 1.1 + band * 0.05; }
    tone[i] = t; high[i] = h;
  }
  const paint = (f) => { const [c, g] = canvas(), im = g.createImageData(S, S); for (let i = 0; i < S * S; i++) { const v = f(i); im.data[i * 4] = v[0]; im.data[i * 4 + 1] = v[1]; im.data[i * 4 + 2] = v[2]; im.data[i * 4 + 3] = 255; } g.putImageData(im, 0, 0); const q = new THREE.CanvasTexture(c); q.wrapS = q.wrapT = THREE.RepeatWrapping; q.anisotropy = 8; return q; };
  const grass = [98, 114, 52], wet = (i) => (spec.moss ? Math.max(0, Math.min(1, (n[(i * 7 + 911) % (S * S)] * 0.15 + n[i] * 0.85 - 0.62 + spec.moss * 0.14) * 6)) * Math.min(1, spec.moss + 0.2) : 0);
  const map = paint((i) => { const w = wet(i); return spec.color.map((v, k) => (v * (1 - w) + grass[k] * w) + tone[i] * spec.vary * 1.6); }); map.colorSpace = THREE.SRGBColorSpace;
  const at = (x, y) => high[((y + S) % S) * S + ((x + S) % S)];
  const normalMap = paint((i) => { const x = i % S, y = (i / S) | 0, dx = (at(x - 1, y) - at(x + 1, y)) * spec.bump, dy = (at(x, y + 1) - at(x, y - 1)) * spec.bump, l = Math.hypot(dx, dy, 1); return [(dx / l * 0.5 + 0.5) * 255, (-dy / l * 0.5 + 0.5) * 255, (1 / l * 0.5 + 0.5) * 255]; });
  let emissiveMap = null;
  if (glow) { emissiveMap = paint((i) => [glow[i * 3] * 255, glow[i * 3 + 1] * 255, glow[i * 3 + 2] * 255]); emissiveMap.colorSpace = THREE.SRGBColorSpace; }
  return { map, normalMap, emissiveMap };
}

// 사진은 맵을 만들기 전에 모두 풀어 둔다. 풀지 못한 재질은 그린 무늬로 대신한다
const photos = {};
const load = async (url, color) => {
  const im = new Image(); im.src = url; await im.decode();
  const t = new THREE.Texture(im); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (color) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
};
export const loadPhotos = () => Promise.all(Object.entries(PHOTOS).map(async ([kind, [c, n]]) => { try { const [map, normalMap] = await Promise.all([load(c, true), load(n, false)]); photos[kind] = { map, normalMap }; } catch { /* 그린 무늬를 쓴다 */ } }));

const cache = {};
export const tileOf = (kind) => SPEC[kind].tile;
export function material(kind) {
  if (cache[kind]) return cache[kind];
  const s = SPEC[kind], t = photos[kind] || draw(s, 7 + Object.keys(SPEC).indexOf(kind) * 31);
  const m = new THREE.MeshStandardMaterial({ map: t.map, normalMap: t.normalMap, roughness: s.rough ?? 0.88, metalness: s.metal ?? 0 });
  if (photos[kind]) m.normalScale.set(s.photo, s.photo);
  if (t.emissiveMap) { m.emissiveMap = t.emissiveMap; m.emissive.set(0xffffff); m.emissiveIntensity = 1.5; }
  m.userData.shared = true;
  return (cache[kind] = m);
}
