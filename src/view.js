import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { createGunModel } from './models.js';
import { material, tileOf } from './materials.js';
import { THEMES, buildScenery, createSky, jitter } from './scenery.js';
import { HEROES, SKILLS } from './skills.js';
import { THROWS, zoneScale } from './throwables.js';

const TEAM = [0x2fa39a, 0xe0664f];

function boxGeometry(b, tile) {
  const rough = b.c === 'rock', g = rough ? new THREE.BoxGeometry(b.w, b.h, b.d, 6, 6, 6) : new THREE.BoxGeometry(b.w, b.h, b.d), uv = g.attributes.uv;
  const dims = [[b.d, b.h], [b.d, b.h], [b.w, b.d], [b.w, b.d], [b.w, b.h], [b.w, b.h]];
  for (let i = 0; i < uv.count; i++) {
    const [u, v] = dims[Math.floor(i / (rough ? 49 : 4))];
    uv.setXY(i, uv.getX(i) * (tile ? u / tile : 1), uv.getY(i) * (tile ? v / tile : 1));
  }
  return rough && !b.edge ? jitter(g, Math.min(0.12, 0.36 / Math.max(b.w, b.d))) : g;
}

export function createView(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.autoClear = false;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xffffff, 45, 130);
  const sky = createSky(); scene.add(sky);
  const hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 3);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -38, right: 38, top: 38, bottom: -38, near: 1, far: 130 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;
  scene.add(sun);
  const pmrem = new THREE.PMREMGenerator(renderer), envSky = createSky(), envScene = new THREE.Scene(); envScene.add(envSky);
  let env = null, theme = THEMES.yard;
  function setTheme(id) {
    theme = THEMES[id];
    for (const u of [sky, envSky].map((m) => m.material.uniforms)) { u.top.value.set(theme.top); u.low.value.set(theme.low); u.glow.value.set(theme.light); u.dir.value.set(...theme.sun); u.night.value = theme.night ? 1 : 0; }
    env?.dispose(); env = pmrem.fromScene(envScene, 0, 1, 400); scene.environment = env.texture; scene.environmentIntensity = 0.45;
    gunScene.environment = env.texture; gunScene.environmentIntensity = 0.9;
    hemi.color.set(theme.sky); hemi.groundColor.set(theme.ground); hemi.intensity = theme.fill;
    sun.color.set(theme.light); sun.intensity = theme.power; sun.position.set(...theme.sun).multiplyScalar(60);
    gunHemi.color.set(theme.sky); gunHemi.groundColor.set(theme.ground); gunSun.color.set(theme.light); gunSun.intensity = theme.power * 0.6;
    scene.fog.color.set(theme.fog[0]); scene.fog.near = theme.fog[1]; scene.fog.far = theme.fog[2];
    renderer.toneMappingExposure = theme.exposure; bloom.strength = theme.bloom;
  }

  let level = null;
  function loadLevel(world) {
    if (level) {
      level.traverse((o) => {
        if (!o.geometry) return;
        o.geometry.dispose(); if (o.isInstancedMesh) o.dispose();
        if (o.material.userData.shared) return;
        if (o.userData.sign) o.material.map.dispose();
        o.material.dispose();
      });
      level.removeFromParent();
    }
    level = buildScenery(world.theme); scene.add(level); setTheme(world.theme);
    for (const m of marks) m.visible = false;
    for (const s of world.signs || []) level.add(createSign(s));
    for (const p of world.pads || []) level.add(createPad(p));
    for (const b of world.boxes) {
      const kind = b.c === 'team' ? `team${b.side}` : b.c;
      if (b.c === 'column') { level.add(createColumn(b)); continue; }
      const m = new THREE.Mesh(boxGeometry(b, tileOf(kind)), material(kind));
      m.position.set(b.x, b.y + b.h / 2, b.z);
      m.castShadow = b.y >= 0; m.receiveShadow = true;
      level.add(m);
    }
  }

  const camera = new THREE.PerspectiveCamera(80, 1, 0.05, 400);
  camera.rotation.order = 'YXZ';

  // 총은 벽에 파묻히지 않게 별도 장면에 그린다.
  const gunScene = new THREE.Scene();
  const gunHemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1.1); gunScene.add(gunHemi);
  const gunSun = new THREE.DirectionalLight(0xffffff, 2.4); gunSun.position.set(2, 3, 1); gunScene.add(gunSun);
  const gunCam = new THREE.PerspectiveCamera(58, 1, 0.01, 10);

  // 높은 품질: 밝은 곳이 번지는 효과를 더해 그린다.
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }));
  const gunPass = new RenderPass(gunScene, gunCam); gunPass.clear = false; gunPass.clearDepth = true;
  const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.3, 0.55, 0.92);
  for (const p of [new RenderPass(scene, camera), gunPass, bloom, new OutputPass()]) composer.addPass(p);
  let post = true;
  const gun = new THREE.Group(), models = {};
  gun.scale.setScalar(0.8); gunScene.add(gun);
  const flash = new THREE.Mesh(new THREE.OctahedronGeometry(0.07, 0),
    new THREE.MeshBasicMaterial({ color: 0xffdf80, transparent: true, opacity: 0.95 }));
  flash.visible = false; gun.add(flash);
  function setGun(id) {
    for (const m of Object.values(models)) m.visible = false;
    const m = models[id] ??= createGunModel(id);
    m.visible = true; gun.add(m); gun.userData = m.userData; flash.position.set(0, 0.012, m.userData.muzzle - 0.06);
  }
  setGun('ar');

  // 총알 자국과 불꽃, 탄 궤적
  const sparkGeo = new THREE.BoxGeometry(0.05, 0.05, 0.05);
  const sparks = Array.from({ length: 90 }, () => {
    const m = new THREE.Mesh(sparkGeo, new THREE.MeshBasicMaterial({ color: 0xffffff }));
    m.visible = false; scene.add(m); return { m, v: new THREE.Vector3(), life: 0 };
  });
  const tracerGeo = new THREE.CylinderGeometry(0.012, 0.012, 1, 5).rotateX(Math.PI / 2);
  const tracers = Array.from({ length: 24 }, () => {
    const m = new THREE.Mesh(tracerGeo, new THREE.MeshBasicMaterial({ color: 0xffe9a8, transparent: true }));
    m.visible = false; scene.add(m); return { m, life: 0 };
  });
  const marks = Array.from({ length: 50 }, () => {
    const m = new THREE.Mesh(new THREE.CircleGeometry(0.055, 10), new THREE.MeshBasicMaterial({
      color: 0x1b2229, transparent: true, opacity: 0.75, polygonOffset: true, polygonOffsetFactor: -2 }));
    m.visible = false; scene.add(m); return m;
  });
  let si = 0, ti = 0, mi = 0;
  const tmp = new THREE.Vector3();

  function burst(point, normal, color, n) {
    for (let i = 0; i < n; i++) {
      const s = sparks[si = (si + 1) % sparks.length];
      s.m.position.fromArray(point); s.m.material.color.setHex(color); s.m.visible = true;
      s.v.set(normal[0] * 3 + (Math.random() - 0.5) * 5, normal[1] * 3 + Math.random() * 4, normal[2] * 3 + (Math.random() - 0.5) * 5);
      s.life = 0.25 + Math.random() * 0.25;
    }
  }
  function mark(point, normal) {
    const m = marks[mi = (mi + 1) % marks.length];
    tmp.fromArray(normal);
    m.position.fromArray(point).addScaledVector(tmp, 0.006);
    m.lookAt(tmp.add(m.position)); m.visible = true;
  }
  function tracer(end, start) {
    const t = tracers[ti = (ti + 1) % tracers.length];
    const from = start ? new THREE.Vector3().fromArray(start) : new THREE.Vector3(0.16, -0.13, -0.8).applyEuler(camera.rotation).add(camera.position);
    tmp.fromArray(end);
    const len = from.distanceTo(tmp);
    if (len < 1) return;
    t.m.position.copy(from).lerp(tmp, 0.5); t.m.lookAt(tmp); t.m.scale.z = len;
    t.m.material.color.setHex(start ? 0xff7a5c : 0xffe9a8);
    t.m.visible = true; t.life = 0.06;
  }
  // 와이어(0 나, 1 상대), 방벽, 좁아지는 구역
  const wires = [0xbfe9ff, 0xff8a6a].map((color) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1, 6).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color })); m.visible = false; scene.add(m); return m; });
  function setWire(i, from, to) {
    const m = wires[i]; m.visible = !!(from && to); if (!m.visible) return;
    const a = new THREE.Vector3().fromArray(from), b = new THREE.Vector3().fromArray(to); m.scale.z = a.distanceTo(b); m.position.copy(a).lerp(b, 0.5); m.lookAt(b);
  }
  const zone = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 26, 72, 1, true), new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide, depthWrite: false, uniforms: { time: { value: 0 } },
    vertexShader: 'varying vec3 p; varying vec2 u; void main(){ u=uv; p=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }',
    fragmentShader: 'varying vec3 p; varying vec2 u; uniform float time; void main(){ float s=smoothstep(.42,.5,abs(fract((p.y+u.x*90.)*.35-time*.35)-.5)); float a=mix(.34,.04,clamp(p.y/16.,0.,1.))+s*.18; gl_FragColor=vec4(mix(vec3(.95,.22,.16),vec3(1.,.6,.3),s),a); }' }));
  zone.visible = false; zone.position.y = 12; scene.add(zone);
  function setZone(r, time) { zone.visible = r !== null; if (!zone.visible) return; zone.scale.set(Math.max(0.01, r), 1, Math.max(0.01, r)); zone.material.uniforms.time.value = time; }
  const shields = new Map();
  function showBarriers(list, time) {
    reconcile(shields, list, (b) => {
      const g = new THREE.Group(), color = b.mine ? 0xffc65a : 0xff7d5a, k = SKILLS.wall;
      const face = new THREE.Mesh(new THREE.BoxGeometry(k.w, k.h, 0.1), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35, depthWrite: false })); face.position.y = k.h / 2;
      const frame = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(1.5) });
      for (const [w, h, x, y] of [[k.w, 0.09, 0, k.h], [k.w, 0.09, 0, 0.05], [0.09, k.h, -k.w / 2, k.h / 2], [0.09, k.h, k.w / 2, k.h / 2], [0.05, k.h, -k.w / 6, k.h / 2], [0.05, k.h, k.w / 6, k.h / 2]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.14), frame); m.position.set(x, y, 0); g.add(m); }
      g.add(face); g.position.set(b.x, b.y, b.z); g.rotation.y = b.yaw; g.userData.face = face; return g;
    }, (g, b) => { const k = SKILLS.wall, up = Math.min(1, b.age / k.windup); g.scale.set(1, Math.max(0.03, up), 1); g.userData.face.material.opacity = up < 1 ? 0.15 : 0.18 + 0.3 * Math.max(0, b.hp / k.hp) + (k.time - b.age < 1.5 ? Math.sin(time * 18) * 0.1 : 0); });
  }
  // 날아가는 총알, 던진 장비, 연기와 불
  const pool = [], thrown = new Map(), clouds = new Map();
  function showBullets(list) {
    while (pool.length < list.length) { const m = new THREE.Mesh(tracerGeo, new THREE.MeshBasicMaterial({ color: 0xffe9a8 })); scene.add(m); pool.push(m); }
    pool.forEach((m, i) => {
      const b = list[i]; m.visible = !!b && b.dist > 0.8; if (!m.visible) return;
      tmp.fromArray(b.v).normalize(); m.scale.set(1.6, 1.6, Math.min(3, b.dist * 0.6));
      m.position.fromArray(b.p).addScaledVector(tmp, -m.scale.z / 2); tmp.add(m.position); m.lookAt(tmp);
      m.material.color.setHex(b.mine ? 0xffe9a8 : 0xff7a5c);
    });
  }
  function reconcile(map, list, make, update) {
    for (const [k, v] of map) if (!list.includes(k)) { v.removeFromParent(); v.traverse((o) => { if (o.material && !o.isSprite) { o.geometry.dispose(); o.material.dispose(); } else o.material?.dispose(); }); map.delete(k); }
    for (const k of list) { let v = map.get(k); if (!v) { v = make(k); scene.add(v); map.set(k, v); } update(v, k); }
  }
  function showThrown(grenades, zones, time) {
    reconcile(thrown, grenades, (g) => new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.08, 4, 10), new THREE.MeshStandardMaterial({ color: THROW_COLOR[g.kind], roughness: 0.6 })),
      (m, g) => { m.position.fromArray(g.p); m.rotation.set(g.age * 9, 0, g.age * 6); });
    reconcile(clouds, zones, createCloud, (c, z) => c.userData.update(zoneScale(z), time));
  }
  const boom = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), new THREE.MeshBasicMaterial({ color: 0xffc45e, transparent: true, depthWrite: false }));
  boom.visible = false; scene.add(boom); let boomLife = 0, boomSize = 1;
  function explode(p, size, color) { boom.position.fromArray(p); boom.material.color.setHex(color); boomLife = 0.22; boomSize = size; boom.visible = true; burst(p, [0, 1, 0], color, 24); }

  function stepFx(dt) {
    if (boomLife > 0) { boomLife -= dt; const k = Math.max(0, boomLife / 0.22); boom.scale.setScalar(boomSize * (1.1 - k)); boom.material.opacity = k * 0.8; boom.visible = k > 0; }
    for (const s of sparks) if (s.life > 0) {
      s.life -= dt; s.v.y -= 14 * dt; s.m.position.addScaledVector(s.v, dt);
      s.m.scale.setScalar(Math.max(0.01, s.life * 2.4)); s.m.visible = s.life > 0;
    }
    for (const t of tracers) if (t.life > 0) {
      t.life -= dt; t.m.material.opacity = Math.max(0, t.life / 0.06) * 0.8; t.m.visible = t.life > 0;
    }
  }

  function resize() {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h, false); composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h);
    camera.aspect = gunCam.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix(); gunCam.updateProjectionMatrix();
  }
  addEventListener('resize', resize); resize();

  return {
    scene, camera, gun, flash, setGun, setWire, setZone, showBarriers,
    handPoint: () => new THREE.Vector3(-0.22, -0.25, -0.5).applyEuler(camera.rotation).add(camera.position).toArray(), showBullets, showThrown, explode, loadLevel, burst, mark, tracer, stepFx,
    setQuality(ratio, high, shadow) {
      post = high; renderer.setPixelRatio(ratio);
      if (sun.shadow.mapSize.x !== shadow) { sun.shadow.mapSize.set(shadow, shadow); sun.shadow.map?.dispose(); sun.shadow.map = null; }
      resize();
    },
    setFov(f) { if (Math.abs(camera.fov - f) > 0.01) { camera.fov = f; camera.updateProjectionMatrix(); } },
    render(showGun) {
      if (post) { gunPass.enabled = showGun; composer.render(); return; }
      renderer.clear(); renderer.render(scene, camera);
      if (showGun) { renderer.clearDepth(); renderer.render(gunScene, gunCam); }
    },
  };
}

const THROW_COLOR = { frag: 0x55663a, smoke: 0xaeb6bb, flash: 0xf4efe4, tear: 0xb7c23e, fire: 0xe0664f };
let puff = null;
function puffTexture() {
  if (puff) return puff;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 4, 32, 32, 32);
  r.addColorStop(0, '#ffff'); r.addColorStop(0.55, '#fffb'); r.addColorStop(1, '#fff0');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return (puff = new THREE.CanvasTexture(c));
}
function createCloud(z) {
  const g = new THREE.Group(), fire = z.kind === 'fire', R = THROWS[z.kind].radius;
  g.position.set(z.x, z.y, z.z);
  const parts = [];
  if (z.kind === 'smoke') {                                   // 가운데는 완전히 막아서 그래픽 설정과 상관없이 똑같이 가린다
    const core = new THREE.Mesh(new THREE.SphereGeometry(R * 0.85, 20, 14), new THREE.MeshBasicMaterial({ color: 0xc3c9cc }));
    core.position.y = 1.2; g.add(core);
  }
  const color = { smoke: [0xd3d8da, 0xb4bbbf], tear: [0xd9de84, 0xb9c25a], fire: [0xffb03a, 0xff6a2b] }[z.kind];
  for (let i = 0; i < (fire ? 26 : 22); i++) {
    const a = i * 2.4, d = Math.sqrt((i + 0.5) / (fire ? 26 : 22)) * R * (fire ? 0.92 : 0.8);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTexture(), color: color[i % 2], transparent: true, depthWrite: false,
      opacity: z.kind === 'smoke' ? 0.9 : fire ? 0.42 : 0.4, blending: fire ? THREE.AdditiveBlending : THREE.NormalBlending }));
    parts.push({ s, x: Math.cos(a) * d, z: Math.sin(a) * d, y: fire ? 0.35 : 0.7 + ((i * 7) % 5) * 0.55, size: fire ? 1.1 : 2.9, i }); g.add(s);
  }
  g.userData.update = (k, time) => {
    if (g.children[0].isMesh) g.children[0].scale.setScalar(Math.max(0.01, k));
    for (const p of parts) {
      const w = fire ? (time * 1.6 + p.i * 0.37) % 1 : 0;
      p.s.position.set(p.x * k, p.y * k + w * 1.1, p.z * k);
      p.s.scale.setScalar(Math.max(0.01, k * p.size * (fire ? 1.1 - w * 0.8 : 1 + Math.sin(time * 0.8 + p.i) * 0.08)));
    }
  };
  return g;
}

// 점프대
function createPad(p) {
  const g = new THREE.Group(), glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x4fe0c0).multiplyScalar(1.4) });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.05, 0.08, 28), new THREE.MeshStandardMaterial({ color: 0x2b3640, roughness: 0.5, metalness: 0.5 })); base.position.y = 0.04; base.receiveShadow = true;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.045, 8, 32).rotateX(Math.PI / 2), glow); ring.position.y = 0.09; g.add(base, ring);
  for (const z of [-0.2, 0.15]) for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.03, 0.1), glow); m.position.set(s * 0.14, 0.09, z); m.rotation.y = -s * 0.7; g.add(m); }
  g.position.set(p.x, p.y, p.z); return g;
}
function createColumn(b) {
  const g = new THREE.Group(), stone = material('column'), r = b.w / 2;
  const add = (geo, y) => { const m = new THREE.Mesh(geo, stone); m.position.y = y; m.castShadow = m.receiveShadow = true; g.add(m); };
  add(new THREE.CylinderGeometry(r * 0.82, r * 0.94, b.h - 0.8, 20), b.h / 2); add(new THREE.BoxGeometry(b.w, 0.4, b.d), 0.2); add(new THREE.CylinderGeometry(r * 1.05, r * 0.8, 0.25, 20), b.h - 0.52); add(new THREE.BoxGeometry(b.w, 0.4, b.d), b.h - 0.2);
  g.position.set(b.x, b.y, b.z); return g;
}

function createSign({ text, x, y, z, size }) {
  const c = document.createElement('canvas'), g = c.getContext('2d');
  const font = '800 88px Pretendard,"Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",sans-serif';
  g.font = font; c.width = Math.ceil(g.measureText(text).width) + 70; c.height = 128;
  g.fillStyle = '#16202a'; g.fillRect(0, 0, c.width, 128);
  g.font = font; g.fillStyle = '#f6f1e6'; g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillText(text, c.width / 2, 68);
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const m = new THREE.Mesh(new THREE.PlaneGeometry((size * c.width) / 128, size),
    new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide, toneMapped: false }));
  m.position.set(x, y, z); m.userData.sign = true;
  return m;
}

// 상대 플레이어의 모습
export function createAvatar(scene, side) {
  const g = new THREE.Group(), top = new THREE.Group(), arms = new THREE.Group();
  const mat = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.7 });
  const suit = mat(TEAM[side]), dark = mat(0x27313b), light = mat(0xf0eadc), visor = mat(0xf0b64a);
  const box = (parent, m, w, h, d, x, y, z) => {
    const q = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(w, h, d) * 0.3), m); q.position.set(x, y, z); q.castShadow = true; parent.add(q); return q;
  };
  // top의 원점은 목 높이
  box(top, suit, 0.56, 0.62, 0.32, 0, -0.33, 0); box(top, light, 0.4, 0.3, 0.05, 0, -0.26, -0.17); box(top, dark, 0.36, 0.44, 0.16, 0, -0.3, 0.22);
  box(top, light, 0.4, 0.42, 0.42, 0, 0.23, 0); box(top, visor, 0.36, 0.14, 0.04, 0, 0.25, -0.215);
  box(arms, suit, 0.15, 0.15, 0.5, 0.3, 0, -0.2); box(arms, suit, 0.15, 0.15, 0.55, -0.2, -0.02, -0.28).rotation.y = -0.6;
  const guns = {}; let held = null;
  const hold = (id) => {
    if (held === id) return; held = id; draw = 1;
    for (const m of Object.values(guns)) m.visible = false;
    const m = guns[id] ??= createGunModel(id, false); m.position.set(0.16, 0.05, -0.42); m.visible = true; arms.add(m);
  };
  arms.position.y = -0.18; top.add(arms); g.add(top);
  const legs = [-0.15, 0.15].map((x) => {
    const pivot = new THREE.Group(); pivot.position.set(x, 0.72, 0);
    box(pivot, dark, 0.2, 0.72, 0.24, 0, -0.36, 0); g.add(pivot); return pivot;
  });
  g.visible = false; scene.add(g);
  // 어깨, 무릎, 허리띠 장식
  for (const x of [-0.33, 0.33]) box(top, light, 0.2, 0.16, 0.26, x, -0.1, 0);
  box(top, dark, 0.58, 0.1, 0.34, 0, -0.62, 0); box(top, visor, 0.1, 0.1, 0.06, 0.16, -0.62, -0.18);
  legs.forEach((l) => box(l, light, 0.16, 0.16, 0.08, 0, -0.38, -0.11));
  // 영웅마다 멀리서도 알아볼 수 있는 차림
  const kits = Object.fromEntries(Object.entries(HEROES).map(([id, h]) => {
    const k = new THREE.Group(), c = new THREE.MeshStandardMaterial({ color: h.color, roughness: 0.45, metalness: 0.2 });
    if (id === 'swift') { for (const s of [-1, 1]) { const w = box(k, c, 0.07, 0.5, 0.22, s * 0.24, -0.25, 0.36); w.rotation.set(0.5, 0, s * 0.5); } box(k, c, 0.42, 0.08, 0.44, 0, 0.42, 0); box(k, c, 0.6, 0.09, 0.36, 0, -0.03, 0); }
    if (id === 'guard') { for (const s of [-1, 1]) box(k, c, 0.3, 0.26, 0.4, s * 0.4, -0.06, 0); box(k, c, 0.62, 0.7, 0.14, 0, -0.3, 0.36); box(k, c, 0.5, 0.36, 0.08, 0, -0.26, -0.2); box(k, c, 0.46, 0.12, 0.46, 0, 0.46, 0); }
    if (id === 'rush') { box(k, c, 0.08, 0.2, 0.46, 0, 0.5, 0.02); for (const s of [-1, 1]) { box(k, c, 0.1, 0.34, 0.1, s * 0.3, 0.06, 0.02).rotation.z = -s * 0.5; } box(k, c, 0.58, 0.12, 0.35, 0, -0.42, 0); }
    k.visible = false; top.add(k); return [id, k];
  }));
  const warn = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.72, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffa040).multiplyScalar(1.6), transparent: true, opacity: 0.9 })); warn.position.y = 0.05; g.add(warn);
  const heal = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.03, 8, 28).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x3fc4ff })); g.add(heal); let healing = 0;
  let phase = 0, neck = 1.36, fall = 0, draw = 0;
  return { g, update(r, dt) {
    g.visible = r.ready; hold(r.w);
    for (const [id, k] of Object.entries(kits)) k.visible = id === r.hero;
    const lit = r.hp > 0 && (r.wind || r.go); warn.visible = lit && r.hero === 'rush'; warn.scale.setScalar(r.wind ? 1.5 : 1);
    heal.visible = !!r.using && r.hp > 0; healing = (healing + dt * 1.4) % 1; heal.position.y = 0.2 + healing * 1.3; if (r.using) heal.material.color.setHex(r.using === 'cell' ? 0x3fc4ff : 0x6ed088);
    g.position.set(r.x, r.y, r.z); g.rotation.y = r.yaw;
    neck += (r.h - 0.44 - neck) * Math.min(1, dt * 16);
    fall += ((r.hp <= 0 ? 1 : 0) - fall) * Math.min(1, dt * 9);
    g.rotation.order = 'YXZ'; g.rotation.x = fall * 1.5;
    top.position.y = neck; draw = Math.max(0, draw - dt * 2.4);
    arms.rotation.x = r.climbing ? 1.5 : r.busy ? -0.9 : r.pitch - draw * draw * 1.1;
    phase += r.speed * dt * 1.9;
    const swing = r.low ? 0 : Math.sin(phase) * Math.min(0.75, r.speed * 0.1);
    legs.forEach((l, i) => { l.position.y = Math.max(0.12, neck - 0.64); l.rotation.x = r.low ? 1.35 - i * 0.25 : i ? swing : -swing; });
    suit.emissive.setHex(r.flash > 0 ? 0x884433 : lit ? 0x99501a : r.protect > 0 ? 0x1f6f92 : 0);
  } };
}

export function createItem(scene, kind) {
  const g = new THREE.Group(), body = new THREE.Group();
  const mat = (color, glow = 0) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: glow, roughness: 0.5 });
  const cyl = (r, h, m, y = 0) => { const q = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 20), m); q.position.y = y; q.castShadow = true; body.add(q); };
  if (kind === 'cell') {
    cyl(0.13, 0.34, mat(0x3fc4ff, 0.9)); cyl(0.16, 0.08, mat(0x27313b), 0.2); cyl(0.16, 0.08, mat(0x27313b), -0.2);
  } else if (kind === 'core') {
    const q = new THREE.Mesh(new THREE.OctahedronGeometry(0.3), new THREE.MeshStandardMaterial({ color: 0xb46bff, emissive: 0x9a4dff, emissiveIntensity: 1.6, roughness: 0.2 })); body.add(q);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 14, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0xb46bff, transparent: true, opacity: 0.35, depthWrite: false })); beam.position.y = 7; g.add(beam);
  } else if (kind === 'ammo') {
    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.28, 0.3), mat(0x66753f, 0.15)); crate.castShadow = true;
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.3, 0.32), mat(0xf0b64a, 0.4)); body.add(crate, band);
  } else {
    cyl(0.2, 0.26, mat(0xfaf6ec, 0.15)); cyl(0.205, 0.08, mat(0x53b36a, 0.4)); cyl(0.07, 0.28, mat(0xb9ab92));
    body.rotation.z = 1.2;
  }
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.5, 32).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: { cell: 0x3fc4ff, bandage: 0x53b36a, ammo: 0xf0b64a, core: 0xb46bff }[kind], transparent: true, opacity: 0.85 }));
  ring.position.y = 0.02;
  g.add(body, ring); scene.add(g);
  return { g, body };
}

export function createDummy(scene, armed) {
  const g = new THREE.Group(), pivot = new THREE.Group();
  const cloth = new THREE.MeshStandardMaterial({ color: armed ? 0x3d5166 : 0xf4efe4, roughness: 0.8 });
  const head = new THREE.MeshStandardMaterial({ color: 0xe0664f, roughness: 0.6 });
  const base = new THREE.MeshStandardMaterial({ color: 0x27313b, roughness: 0.6 });
  const add = (geo, m, y, z = 0) => {
    const q = new THREE.Mesh(geo, m); q.position.set(0, y, z); q.castShadow = true; pivot.add(q); return q;
  };
  add(new THREE.CylinderGeometry(0.05, 0.05, 0.5, 8), base, 0.25);
  add(new THREE.CapsuleGeometry(0.33, 0.35, 6, 16), cloth, 0.86);
  add(new THREE.TorusGeometry(0.2, 0.03, 8, 24), head, 0.92, 0.3);
  add(new THREE.CircleGeometry(0.08, 16), head, 0.92, 0.335);
  add(new THREE.SphereGeometry(0.23, 20, 14), head, 1.6);
  if (armed) {
    const barrel = add(new THREE.BoxGeometry(0.08, 0.1, 0.5), base, 1.15, 0.45);
    barrel.position.x = 0.12;
  }
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.38, 0.08, 20), base);
  foot.position.y = 0.04; foot.castShadow = foot.receiveShadow = true;
  g.add(pivot, foot); scene.add(g);
  return { g, pivot, cloth, head };
}
