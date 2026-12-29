// 휴대폰과 태블릿 조작. 왼쪽은 이동 스틱, 오른쪽은 시선, 나머지는 버튼.
import { rayWorld } from './physics.js';
import { smokeBlocks } from './throwables.js';

const RADIUS = 52;

// on: { look(dx, dy), down(버튼), up(버튼) }
export function createTouch(root, on) {
  const stick = { x: 0, y: 0, active: false }, state = { stick };
  const pad = root.querySelector('#pad-move'), ring = root.querySelector('#stick'), knob = ring.firstElementChild;
  let id = null, ox = 0, oy = 0;
  const rest = () => { id = null; stick.x = stick.y = 0; stick.active = false; ring.classList.remove('on'); knob.style.transform = ''; };
  pad.addEventListener('pointerdown', (e) => {
    if (id !== null) return;
    id = e.pointerId; pad.setPointerCapture(id); ox = e.clientX; oy = e.clientY;
    ring.style.left = `${ox}px`; ring.style.top = `${oy}px`; ring.classList.add('on'); stick.active = true;
  });
  pad.addEventListener('pointermove', (e) => {
    if (e.pointerId !== id) return;
    const dx = e.clientX - ox, dy = e.clientY - oy, len = Math.hypot(dx, dy), k = Math.min(1, RADIUS / (len || 1));
    knob.style.transform = `translate(${dx * k}px,${dy * k}px)`;
    const m = len < 8 ? 0 : 1 / RADIUS;
    stick.x = dx * k * m; stick.y = -dy * k * m;
  });
  for (const t of ['pointerup', 'pointercancel']) pad.addEventListener(t, (e) => { if (e.pointerId === id) rest(); });

  // 시선: 빈 곳과 발사 버튼 어디서 끌어도 돌아간다
  const drags = new Map();
  const drag = (el) => {
    el.addEventListener('pointerdown', (e) => { el.setPointerCapture(e.pointerId); drags.set(e.pointerId, [e.clientX, e.clientY]); });
    el.addEventListener('pointermove', (e) => {
      const q = drags.get(e.pointerId); if (!q) return;
      on.look(e.clientX - q[0], e.clientY - q[1]); q[0] = e.clientX; q[1] = e.clientY;
    });
    for (const t of ['pointerup', 'pointercancel']) el.addEventListener(t, (e) => drags.delete(e.pointerId));
  };
  drag(root.querySelector('#pad-look'));
  for (const b of root.querySelectorAll('[data-b]')) {
    const name = b.dataset.b;
    if (name === 'fire') drag(b);
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault(); b.classList.add('down');
      on.down(name);
    });
    for (const t of ['pointerup', 'pointercancel']) b.addEventListener(t, () => { b.classList.remove('down'); on.up(name); });
  }
  root.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
  return Object.assign(state, { reset() { rest(); drags.clear(); } });
}

// 조준 보조. 조준점이 상대 근처일 때 시선을 느리게 하고 살짝 끌어당긴다. 벽이나 연막 뒤는 돕지 않는다.
export function aimAssist(eye, yaw, pitch, foes, solids, zones, dt) {
  let best = null;
  for (const f of foes) {
    if (f.hp <= 0 || f.protect > 0) continue;
    const c = [f.x, f.y + (f.h ?? 1.8) * 0.62, f.z], d = c.map((v, i) => v - eye[i]), len = Math.hypot(...d);
    if (len > 40 || len < 0.5) continue;
    let dy = Math.atan2(-d[0], -d[2]) - yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    const dp = Math.asin(d[1] / len) - pitch, ang = Math.hypot(dy * Math.cos(pitch), dp), window = 0.07 + 0.5 / len;
    if (ang > window || (best && best.ang < ang)) continue;
    const h = rayWorld(eye, d.map((v) => v / len), solids);
    if ((h && h.t < len) || smokeBlocks(zones, eye, c)) continue;
    best = { ang, window, dy, dp };
  }
  if (!best) return { slow: 1, yaw: 0, pitch: 0 };
  const k = Math.min(1, 3.2 * dt) * (1 - best.ang / best.window);
  return { slow: 0.55, yaw: best.dy * k, pitch: best.dp * k };
}
