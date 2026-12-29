import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { THROW_COLOR, applyReload, createGunModel } from './models.js';
import { createArms, createBody } from './body.js';
import { material, tileOf } from './materials.js';
import { THEMES, buildScenery, createSky, jitter } from './scenery.js';
import { SKILLS } from './skills.js';
import { THROWS, zoneScale } from './throwables.js';


function boxGeometry(b, tile) {
  const rough = b.c === 'rock', g = rough ? new THREE.BoxGeometry(b.w, b.h, b.d, 6, 6, 6) : new THREE.BoxGeometry(b.w, b.h, b.d), uv = g.attributes.uv;
  const dims = [[b.d, b.h], [b.d, b.h], [b.w, b.d], [b.w, b.d], [b.w, b.h], [b.w, b.h]];
  for (let i = 0; i < uv.count; i++) {
    const [u, v] = dims[Math.floor(i / (rough ? 49 : 4))];
    uv.setXY(i, uv.getX(i) * (tile ? u / tile : 1), uv.getY(i) * (tile ? v / tile : 1));
  }
  return rough && !b.edge ? jitter(g, Math.min(0.12, 0.36 / Math.max(b.w, b.d))) : g;
}

const ICE_WORN = new THREE.Color(0xf4f7fa);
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
    m.visible = true; gun.add(m); gun.userData = m.userData; flash.position.set(0, m.userData.muzzleY ?? 0.012, m.userData.muzzle - 0.06);
  }
  setGun('ar');
  // 벽을 탈 때 보이는 두 팔. 번갈아 짚고 오르다가, 끝에서는 두 손으로 모서리를 짚고 몸을 밀어 올린다. k: 넘어가는 정도(0~1), 아직이면 null
  const arms = createArms(true); arms.g.visible = false; gunScene.add(arms.g);
  let climbing = 0, clamber = 0, ledge = 0;
  function showClimb(on, k, t, dt) {
    climbing += ((on ? 1 : 0) - climbing) * Math.min(1, dt * (on ? 18 : 10)); clamber += ((on && k !== null ? 1 : 0) - clamber) * Math.min(1, dt * 26); if (k !== null) ledge = k;
    arms.g.visible = climbing > 0.03; if (!arms.g.visible) return;
    [1, -1].forEach((d, i) => {
      const w = Math.sin(t * 12 + i * Math.PI), up = [d * 0.17, 0.02 + w * 0.17, -0.42 - Math.max(0, Math.cos(t * 12 + i * Math.PI)) * -0.07], e = ledge * ledge * (3 - 2 * ledge), push = [d * (0.2 + e * 0.05), 0.03 - e * 0.42, -0.4 + e * 0.12];
      const at = up.map((v, j) => v + (push[j] - v) * clamber); at[1] -= (1 - climbing) * 0.6;
      arms.set(i, at, 0.55 * (1 - clamber * e), [0, -clamber, -1 + clamber * 0.7]);
    });
  }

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
      s.life = 0.25 + Math.random() * 0.25; s.size = Math.min(1, Math.max(0.22, s.m.position.distanceTo(camera.position) / 5));      // 코앞의 불꽃이 화면을 덮지 않게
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
  // 얼음 장벽을 세울 자리 미리보기, 투척물이 날아갈 길
  const ghost = new THREE.Group(), ghostMat = new THREE.MeshBasicMaterial({ color: 0x8fdcff, transparent: true, opacity: 0.32, depthWrite: false }); ghost.visible = false; scene.add(ghost);
  for (let i = 0; i < SKILLS.wall.n; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(SKILLS.wall.w * 0.96, SKILLS.wall.h, SKILLS.wall.d), ghostMat), l = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), new THREE.LineBasicMaterial({ color: 0xd6f4ff })); m.add(l); ghost.add(m); }
  function showGhost(list, ok = true) { ghost.visible = !!list; if (!list) return; ghostMat.color.setHex(ok ? 0x8fdcff : 0xff7a5c); ghost.children.forEach((m, i) => { const b = list[i]; m.visible = !!b; if (b) { m.position.set(b.x, b.y + SKILLS.wall.h / 2, b.z); m.rotation.y = b.yaw; } }); }
  // 투척물이 날아갈 길: 반투명한 빨간 줄과 떨어질 자리의 고리
  const arcMat = new THREE.MeshBasicMaterial({ color: 0xff2f22, transparent: true, opacity: 0.5, depthWrite: false }), arc = new THREE.Mesh(new THREE.BufferGeometry(), arcMat), arcEnd = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.025, 8, 28).rotateX(Math.PI / 2), arcMat);
  arc.visible = arcEnd.visible = false; arc.frustumCulled = false; scene.add(arc, arcEnd);
  function showArc(points) {
    arc.visible = arcEnd.visible = !!points && points.length > 2; if (!arc.visible) return;
    const q = points.map((p) => new THREE.Vector3().fromArray(p)); arc.geometry.dispose(); arc.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(q), Math.min(72, q.length * 2), 0.02, 6);
    arcEnd.position.copy(q[q.length - 1]);
  }
  function setWire(i, from, to) {
    const m = wires[i]; m.visible = !!(from && to); if (!m.visible) return;
    const a = new THREE.Vector3().fromArray(from), b = new THREE.Vector3().fromArray(to); m.scale.z = a.distanceTo(b); m.position.copy(a).lerp(b, 0.5); m.lookAt(b);
  }
  const zone = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 26, 72, 1, true), new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide, depthWrite: false, uniforms: { time: { value: 0 } },
    vertexShader: 'varying vec3 p; varying vec2 u; void main(){ u=uv; p=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }',
    fragmentShader: 'varying vec3 p; varying vec2 u; uniform float time; void main(){ float s=smoothstep(.42,.5,abs(fract((p.y+u.x*90.)*.35-time*.35)-.5)); float a=mix(.34,.04,clamp(p.y/16.,0.,1.))+s*.18; gl_FragColor=vec4(mix(vec3(.95,.22,.16),vec3(1.,.6,.3),s),a); }' }));
  zone.visible = false; zone.position.y = 12; scene.add(zone);
  function setZone(r, time) { zone.visible = r !== null; if (!zone.visible) return; zone.scale.set(Math.max(0.01, r), 1, Math.max(0.01, r)); zone.material.uniforms.time.value = time; }
  // 막판의 중앙 점령 구역: 바닥에서 솟는 빛 기둥. 차지한 쪽의 색으로 바뀐다
  const point = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 9, 64, 1, true), new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide, depthWrite: false, uniforms: { time: { value: 0 }, tint: { value: new THREE.Color() }, power: { value: 1 } },
    vertexShader: 'varying float y; varying float u; void main(){ y=position.y+4.5; u=uv.x; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'varying float y; varying float u; uniform float time,power; uniform vec3 tint; void main(){ float s=smoothstep(.44,.5,abs(fract(u*24.+y*.25-time*.25)-.5)); float a=.42*exp(-y*.45)+.05+s*.2*exp(-y*.22); gl_FragColor=vec4(tint,a*power*smoothstep(9.,6.,y)); }' }));
  point.visible = false; point.position.y = 4.5; scene.add(point);
  const TINT = { soon: 0xffe08a, open: 0xffd23f, both: 0xffffff, mine: 0x3fd0c0, foe: 0xff5a3c };
  function setPoint(kind, r, time) { point.visible = kind !== null; if (!kind) return; const u = point.material.uniforms; point.scale.set(r, 1, r); u.time.value = time; u.tint.value.setHex(TINT[kind]); u.power.value = kind === 'soon' ? 0.55 + Math.sin(time * 6) * 0.25 : kind === 'both' ? 0.8 + Math.sin(time * 14) * 0.2 : 1; }
  const shields = new Map();
  function showBarriers(list, time) {
    // 얼음 기둥: 높이와 각도가 조금씩 다른 육각 얼음 덩어리. 맞을수록 하얗게 금이 간다
    reconcile(shields, list, (b) => {
      const k = SKILLS.wall, g = new THREE.Group(), tall = k.h * [0.94, 1.02, 1.08, 1, 0.92][b.i];
      const mat = new THREE.MeshStandardMaterial({ color: b.mine ? 0x9fdcff : 0xb4d2ff, roughness: 0.16, metalness: 0.08, flatShading: true, emissive: b.mine ? 0x1f6f9c : 0x4a4f9c, emissiveIntensity: 0.55, transparent: true, opacity: 0.93 });
      const chunk = (r1, r2, h, x, y, z, ry, lean = 0) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, 6), mat); m.position.set(x, y, z); m.rotation.set(0, ry, lean); m.castShadow = m.receiveShadow = true; g.add(m); };
      const s = k.d * 0.62; chunk(s * 0.86, s, tall * 0.86, 0, tall * 0.43, 0, 0.5 + b.i * 0.35); chunk(0.06, s * 0.86, tall * 0.2, 0, tall * 0.95, 0, 0.5 + b.i * 0.35);
      for (let i = 0; i < 4; i++) { const h = 0.5 + ((b.i * 7 + i * 5) % 6) * 0.2, side = i < 2 ? 1 : -1; chunk(0.02, 0.2, h, ((i % 2) - 0.5) * k.w * 0.7, h / 2, side * k.d * 0.42, i, ((i % 2) - 0.5) * -0.3); }
      for (const m of g.children.slice(0, 2)) { const w = new THREE.Group(); w.scale.x = 1.28; g.add(w); w.add(m); }
      g.position.set(b.x, b.y, b.z); g.rotation.y = b.yaw; g.userData = { mat, base: mat.color.clone(), hp: b.hp, shake: 0 }; return g;
    }, (g, b) => {
      const k = SKILLS.wall, u = g.userData, up = Math.min(1, b.age / k.windup), worn = 1 - Math.max(0, b.hp / k.hp); if (b.hp < u.hp) u.shake = 1; u.hp = b.hp; u.shake *= 0.85;
      g.scale.set(1, Math.max(0.03, 1 - (1 - up) ** 3), 1); g.position.x = b.x + Math.sin(time * 90 + b.i) * u.shake * 0.02;
      u.mat.color.copy(u.base).lerp(ICE_WORN, worn * 0.75); u.mat.roughness = 0.16 + worn * 0.6; u.mat.opacity = 0.93 - worn * 0.25 - (k.time - b.age < 1.2 ? 0.2 + Math.sin(time * 18) * 0.12 : 0);
    });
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
  // 음파: 퍼져 나가는 둥근 막
  const wave = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 }, tint: { value: new THREE.Color(0.25, 1, 0.8) } },
    vertexShader: 'varying vec3 n,e; void main(){ n=normalize(normalMatrix*normal); vec4 q=modelViewMatrix*vec4(position,1.); e=normalize(-q.xyz); gl_Position=projectionMatrix*q; }',
    fragmentShader: 'varying vec3 n,e; uniform float k; uniform vec3 tint; void main(){ float r=pow(1.-abs(dot(normalize(n),normalize(e))),2.); gl_FragColor=vec4(tint,(r*.7+.07)*(1.-k)); }' }));
  wave.visible = false; scene.add(wave); let waveAt = 1, waveSize = 1;
  function ripple(p, size, ice = false) { wave.material.uniforms.tint.value.setRGB(ice ? 0.6 : 0.25, ice ? 0.85 : 1, ice ? 1 : 0.8); wave.position.fromArray(p); waveAt = 0; waveSize = size; wave.visible = true; }
  const dangerGeo = new THREE.RingGeometry(0.93, 1, 48).rotateX(-Math.PI / 2), dangers = Array.from({ length: 4 }, () => { const m = new THREE.Mesh(dangerGeo, new THREE.MeshBasicMaterial({ color: 0xff4a2e, transparent: true, depthWrite: false })); m.visible = false; scene.add(m); return m; });
  function showThrown(grenades, zones, time) {
    // 세열수류탄: 떨어진 자리에 줄어드는 붉은 원이 깜빡인다
    const live = grenades.filter((g) => g.kind === 'frag');
    dangers.forEach((m, i) => { const g = live[i]; m.visible = !!g && g.age > 0.25; if (!m.visible) return; const k = Math.min(1, g.age / THROWS.frag.fuse); m.position.set(g.p[0], g.p[1] - 0.06, g.p[2]); m.scale.setScalar(0.5 + (1 - k) * 2.2); m.material.opacity = 0.55 + 0.45 * Math.sin(time * (14 + k * 26)); });
    reconcile(thrown, grenades, (g) => new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.08, 4, 10), new THREE.MeshStandardMaterial({ color: THROW_COLOR[g.kind], roughness: 0.6, emissive: g.kind === 'sonar' ? 0x20c090 : 0 })),
      (m, g) => { m.position.fromArray(g.p); m.rotation.set(g.age * 9, 0, g.age * 6); });
    reconcile(clouds, zones, createCloud, (c, z) => c.userData.update(zoneScale(z), time));
  }
  const boom = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), new THREE.MeshBasicMaterial({ color: 0xffc45e, transparent: true, depthWrite: false }));
  boom.visible = false; scene.add(boom); let boomLife = 0, boomSize = 1;
  function explode(p, size, color) { boom.position.fromArray(p); boom.material.color.setHex(color); boomLife = 0.22; boomSize = size; boom.visible = true; burst(p, [0, 1, 0], color, 24); }

  // 보호막 효과: 맞은 자리에서 물결이 퍼지는 파란 육각 방벽이 몸을 감싸며 번쩍인다. 깨지면 조각나 흩어진다
  const guardGeo = new THREE.SphereGeometry(1, 32, 22), guards = Array.from({ length: 5 }, () => {
    const m = new THREE.Mesh(guardGeo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { hit: { value: new THREE.Vector3(0, 0, 1) }, life: { value: 0 }, broke: { value: 0 } },
      vertexShader: 'varying vec3 p, n, e; void main() { p = position; n = normalize(normalMatrix * normal); vec4 q = modelViewMatrix * vec4(position, 1.0); e = normalize(-q.xyz); gl_Position = projectionMatrix * q; }',
      fragmentShader: `varying vec3 p, n, e; uniform vec3 hit; uniform float life, broke;
        float hexEdge(vec2 u) { u.x *= 1.1547; u.y += mod(floor(u.x), 2.0) * 0.5; u = abs(mod(u, 1.0) - 0.5); return abs(max(u.x * 1.5 + u.y, u.y * 2.0) - 1.0); }
        void main() {
          float rim = pow(1.0 - abs(dot(normalize(n), normalize(e))), 2.0), d = distance(normalize(p), hit), t = 1.0 - life;
          float line = 1.0 - smoothstep(0.03, 0.16, hexEdge(vec2(atan(p.x, p.z) * 3.6, p.y * 6.5)));
          float wave = exp(-pow((d - t * 2.4) * 5.0, 2.0)), spot = exp(-d * d * 7.0);
          float a = (rim * 0.5 + line * (0.16 + spot + wave * 0.7) + wave * 0.22 + spot * 0.65 + 0.05 + broke * 0.45) * life;
          gl_FragColor = vec4(mix(vec3(0.12, 0.5, 1.0), vec3(0.75, 0.95, 1.0), clamp(spot * 0.8 + line * wave + broke * 0.5, 0.0, 1.0)) * 1.5, clamp(a, 0.0, 1.0)); }` }));
    m.visible = false; m.renderOrder = 4; scene.add(m); return { m, u: m.material.uniforms, life: 0, on: null };
  });
  const shardGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0.12, 0, -0.07, -0.06, 0, 0.09, -0.04, 0], 3));
  const shards = Array.from({ length: 64 }, () => { const m = new THREE.Mesh(shardGeo, new THREE.MeshBasicMaterial({ color: 0x7fd4ff, transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })); m.visible = false; scene.add(m); return { m, v: new THREE.Vector3(), w: new THREE.Vector3(), life: 0 }; });
  let shi = 0;
  function guard(on, point, broke = false) {
    const f = guards.find((q) => q.on === on && q.life > 0) || guards.reduce((a, b) => (b.life < a.life ? b : a)), tall = (on.h ?? 1.8) / 1.8;
    f.on = on; f.life = 1; f.u.broke.value = broke ? 1 : 0; f.rate = broke ? 4.5 : 3.2;
    if (point) f.u.hit.value.set((point[0] - on.x) / 0.62, (point[1] - on.y - 0.92 * tall) / (1.08 * tall), (point[2] - on.z) / 0.62).normalize();
    if (!broke) return;
    for (let i = 0; i < 32; i++) {
      const s = shards[shi = (shi + 1) % shards.length], a = Math.random() * 6.283, y = Math.random() * 1.7 - 0.85, r = Math.sqrt(1 - y * y * 0.9);
      s.m.position.set(on.x + Math.cos(a) * r * 0.6, on.y + (0.92 + y) * tall, on.z + Math.sin(a) * r * 0.6); s.v.set(Math.cos(a) * (2 + Math.random() * 3.5), 1 + Math.random() * 3 + y, Math.sin(a) * (2 + Math.random() * 3.5)); s.w.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(18);
      s.m.rotation.set(a, a * 2, y * 3); s.m.scale.setScalar(0.7 + Math.random() * 1.3); s.life = 0.55 + Math.random() * 0.35; s.m.visible = true;
    }
  }
  // 주먹이 꽂힌 자리에서 퍼지는 충격 고리
  const slams = Array.from({ length: 3 }, () => { const m = new THREE.Mesh(new THREE.RingGeometry(0.72, 1, 36), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, side: THREE.DoubleSide, depthWrite: false })); m.visible = false; scene.add(m); return { m, life: 0 }; }); let sli = 0;
  function slam(p, color = 0xfff0c8) { const s = slams[sli = (sli + 1) % slams.length]; s.m.position.fromArray(p); s.m.quaternion.copy(camera.quaternion); s.m.material.color.setHex(color); s.life = 1; s.m.visible = true; }
  function stepFx(dt) {
    for (const f of guards) if (f.life > 0) { f.life = Math.max(0, f.life - dt * f.rate); const q = f.on, tall = (q.h ?? 1.8) / 1.8; f.m.visible = f.life > 0; f.u.life.value = f.life; f.m.position.set(q.x, q.y + 0.92 * tall, q.z); const k = 1 + f.u.broke.value * (1 - f.life) * 0.5; f.m.scale.set(0.62 * k, 1.08 * tall * k, 0.62 * k); }
    for (const s of shards) if (s.life > 0) { s.life -= dt; s.v.y -= 11 * dt; s.m.position.addScaledVector(s.v, dt); s.m.rotation.x += s.w.x * dt; s.m.rotation.y += s.w.y * dt; s.m.rotation.z += s.w.z * dt; s.m.material.opacity = Math.min(1, s.life * 2.6); s.m.visible = s.life > 0; }
    for (const s of slams) if (s.life > 0) { s.life -= dt * 5.5; const k = Math.max(0, s.life); s.m.scale.setScalar(0.07 + (1 - k) * 0.24); s.m.material.opacity = k * 0.7; s.m.visible = k > 0; }
    if (waveAt < 1) { waveAt += dt * 2.2; const k = Math.min(1, waveAt); wave.scale.setScalar(waveSize * (1 - (1 - k) ** 2) + 0.01); wave.material.uniforms.k.value = k; wave.visible = k < 1; }
    if (boomLife > 0) { boomLife -= dt; const k = Math.max(0, boomLife / 0.22); boom.scale.setScalar(boomSize * (1.1 - k)); boom.material.opacity = k * 0.8; boom.visible = k > 0; }
    for (const s of sparks) if (s.life > 0) {
      s.life -= dt; s.v.y -= 14 * dt; s.m.position.addScaledVector(s.v, dt);
      s.m.scale.setScalar(Math.max(0.01, s.life * 2.4 * (s.size || 1))); s.m.visible = s.life > 0;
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
    scene, camera, gun, flash, showClimb, setGun, showGhost, showArc, setWire, setZone, setPoint, showBarriers,
    handPoint: () => new THREE.Vector3(-0.22, -0.25, -0.5).applyEuler(camera.rotation).add(camera.position).toArray(), showBullets, showThrown, ripple, explode, loadLevel, burst, guard, slam, mark, tracer, stepFx,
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
// 몸 전체를 잠깐 다른 모습으로 그린다. kind: cloak 거의 투명, seen 연막 너머로도 보이는 주황색, lit 주황 윤곽(벽에 가린 곳은 주황으로 비쳐 보인다), null 원래대로. ice: 몸을 덮은 얼음
const GHOST = { cloak: new THREE.MeshStandardMaterial({ color: 0xbfc9e8, transparent: true, opacity: 0.13, roughness: 0.2, depthWrite: false }),
  seen: new THREE.MeshBasicMaterial({ color: 0xff7a2a, transparent: true, opacity: 0.8, depthTest: false, depthWrite: false, fog: false }) };
// 몸보다 조금 부푼 껍질. lit은 몸보다 먼저 그려서, 몸이 보이는 곳에는 가장자리만 남는다
const swell = (thick) => `varying vec3 n, e, w; void main() { n = normalize(normalMatrix * normal); w = position; vec4 q = modelViewMatrix * vec4(position, 1.0); q.xyz += n * (${thick}); e = normalize(-q.xyz); gl_Position = projectionMatrix * q; }`;
const SHELL = {
  lit: new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: swell('0.016 - q.z * 0.0022'), fragmentShader: 'void main() { gl_FragColor = vec4(1.0, 0.36, 0.06, 1.0); }' }),
  ice: new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: swell('0.022 + 0.012 * sin(position.x * 41.0 + position.y * 67.0) * cos(position.z * 53.0)'),
    fragmentShader: 'varying vec3 n, e, w; void main() { float r = pow(1.0 - abs(dot(normalize(n), normalize(e))), 1.6), c = pow(abs(sin(w.x * 34.0 + w.y * 23.0) * cos(w.z * 31.0 - w.y * 19.0)), 6.0); gl_FragColor = vec4(mix(vec3(0.35, 0.72, 1.0), vec3(0.93, 0.99, 1.0), clamp(r + c, 0.0, 1.0)), 0.34 + r * 0.55 + c * 0.3); }' }),
};
export function veil(g, kind, ice = false) {
  const was = g.userData.veil || ''; if (!kind && !ice && !was) return; g.userData.veil = `${kind || ''}${ice ? '*' : ''}`;
  const list = []; g.traverse((o) => { if (o.isMesh && !o.userData.bare) list.push(o); });
  for (const o of list) {
    const u = o.userData, skin = GHOST[kind];
    if (skin) { if (!u.worn) { u.worn = o.material; u.cast = o.castShadow; } o.material = skin; o.castShadow = false; } else if (u.worn) { o.material = u.worn; o.castShadow = u.cast; u.worn = null; }
    o.renderOrder = kind === 'lit' ? 6 : kind === 'seen' ? 5 : 0;
    for (const k of ['lit', 'ice']) {
      const on = k === 'lit' ? kind === 'lit' : ice && !skin; let h = u[k]; if (!on && !h) continue;
      if (!h) { h = u[k] = new THREE.Mesh(o.geometry, SHELL[k]); h.userData.bare = true; h.renderOrder = k === 'lit' ? 5 : 7; o.add(h); }
      h.visible = on; h.geometry = o.geometry;
    }
  }
}
// 과녁과 상대가 기절하거나 느려졌을 때 머리 위에서 도는 고리
function createDaze(g) {
  const m = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.022, 6, 5).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd23f })); m.userData.bare = true; m.visible = false; g.add(m); let t = 0;
  return (stun, chill, tall, dt) => { m.visible = stun || chill; if (!m.visible) return; t += dt; m.position.y = tall + 0.16 + Math.sin(t * 5) * 0.02; m.rotation.set(Math.sin(t * 6) * 0.2, t * 5, 0); m.material.color.setHex(stun ? 0xffd23f : 0x8fdcff); };
}
export function createAvatar(scene) {
  const body = createBody(createGunModel, null, applyReload), g = body.g; g.visible = false; scene.add(g);
  const warn = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.72, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffa040).multiplyScalar(1.6), transparent: true, opacity: 0.9 })); warn.position.y = 0.05; g.add(warn);
  const heal = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.03, 8, 28).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x3fc4ff })); g.add(heal); let healing = 0; const daze = createDaze(g); warn.userData.bare = heal.userData.bare = true;
  return { g, update(r, dt) {
    g.visible = r.ready; body.update(r, dt);
    const lit = r.hp > 0 && (r.wind || r.go) && !(r.hero === 'shade' && r.go) && !(r.hero === 'guard' && r.go); warn.visible = lit && r.hero === 'rush'; warn.scale.setScalar(r.wind ? 1.5 : 1);
    heal.visible = !!r.using && r.hp > 0; healing = (healing + dt * 1.4) % 1; heal.position.y = 0.2 + healing * 1.3; veil(g, r.hp <= 0 ? null : r.spotted > 0 ? (r.fogged ? 'seen' : 'lit') : r.cloaked && r.flash <= 0 ? 'cloak' : null, r.hp > 0 && r.ice > 0); daze(false, r.hp > 0 && r.chill > 0, r.h, dt); if (r.using) heal.material.color.setHex(r.using === 'cell' ? 0x3fc4ff : 0x6ed088);
    body.mat.emissive.setHex(r.flash > 0 ? 0x884433 : lit ? 0x99501a : r.protect > 0 ? 0x123a50 : 0);
  } };
}

export function createItem(scene, kind) {
  const g = new THREE.Group(), body = new THREE.Group();
  const mat = (color, glow = 0) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: glow, roughness: 0.5 });
  const cyl = (r, h, m, y = 0) => { const q = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 20), m); q.position.y = y; q.castShadow = true; body.add(q); };
  if (kind === 'cell') {
    cyl(0.13, 0.34, mat(0x3fc4ff, 0.9)); cyl(0.16, 0.08, mat(0x27313b), 0.2); cyl(0.16, 0.08, mat(0x27313b), -0.2);
  } else if (kind === 'mid') {
    // 중형 보호막: 두 손으로 들 만한 파란 전지
    cyl(0.17, 0.46, mat(0x2f9dff, 1.1)); for (const y of [-0.27, 0, 0.27]) cyl(0.205, y ? 0.09 : 0.05, mat(y ? 0xe9edf0 : 0x27313b, 0.1), y); cyl(0.08, 0.68, mat(0x27313b));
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
    new THREE.MeshBasicMaterial({ color: { cell: 0x3fc4ff, mid: 0x2f9dff, bandage: 0x53b36a, ammo: 0xf0b64a, core: 0xb46bff }[kind], transparent: true, opacity: 0.85 }));
  ring.position.y = 0.02;
  g.add(body, ring); scene.add(g);
  return { g, body };
}

// 사람 모양 과녁. 어두운 옷을 입은 쪽이 반격한다.
export function createDummy(scene, armed) {
  const body = createBody(createGunModel, armed ? 'armed' : 'plain'); scene.add(body.g); const daze = createDaze(body.g);
  return { g: body.g, update(t, dt) {
    body.update({ ...t, pitch: 0, h: 1.8, w: armed ? 'ar' : null, yaw: t.yaw || 0 }, dt);
    body.mat.emissive.setHex(t.flash > 0 ? 0x884433 : 0); veil(body.g, t.hp > 0 && t.spotted > 0 ? (t.fogged ? 'seen' : 'lit') : null);
    const live = t.hp > 0; daze(live && t.stun > 0, live && t.chill > 0, 1.8, dt); if (live && t.stun > 0) { body.g.rotation.z = Math.sin(performance.now() / 130) * 0.06; body.g.rotation.x = 0.07; } else body.g.rotation.z = 0;
  } };
}
