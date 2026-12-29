// 휴대폰과 태블릿 조작. 왼쪽은 이동 스틱, 오른쪽은 시선, 나머지는 버튼.
import { rayShot } from './combat.js';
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
// 상대의 몸을 세운 세로선 쪽으로, 가로로만 돕는다. 위아래(머리를 노릴지 몸을 노릴지)는 온전히 손으로 정한다.
export function aimAssist(eye, yaw, pitch, foes, solids, zones, dt) {
  let best = null;
  for (const f of foes) {
    if (f.hp <= 0 || f.protect > 0 || f.cloaked) continue;
    const tall = f.h ?? 1.8, dx = f.x - eye[0], dz = f.z - eye[2], flat = Math.hypot(dx, dz);
    if (flat > 40 || flat < 0.5) continue;
    let dy = Math.atan2(-dx, -dz) - yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    const ang = Math.abs(dy), window = 0.07 + 0.5 / flat, at = eye[1] + Math.tan(pitch) * flat, spare = 0.35 + flat * 0.03;      // at: 조준선이 세로선에 닿는 높이
    if (ang > window || at < f.y - spare || at > f.y + tall + spare || (best && best.ang < ang)) continue;
    const seen = [Math.max(f.y + 0.2, Math.min(f.y + tall - 0.1, at)), f.y + tall * 0.62].some((y) => {
      const c = [f.x, y, f.z], d = c.map((v, i) => v - eye[i]), len = Math.hypot(...d), h = rayShot(eye, d.map((v) => v / len), solids);
      return !(h && h.t < len) && !smokeBlocks(zones, eye, c);
    });
    if (seen) best = { ang, window, dy };
  }
  if (!best) return { slow: 1, yaw: 0 };
  return { slow: 0.55, yaw: best.dy * Math.min(1, 3.2 * dt) * (1 - best.ang / best.window) };
}
