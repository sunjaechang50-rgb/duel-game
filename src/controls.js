// 컴퓨터 키 설정과 휴대폰 버튼 배치
export const ACTIONS = {
  fwd: ['앞으로', 'KeyW'], back: ['뒤로', 'KeyS'], left: ['왼쪽', 'KeyA'], right: ['오른쪽', 'KeyD'],
  jump: ['점프, 벽 타기', 'Space'], low: ['슬라이딩, 앉기', 'ControlLeft'], run: ['달리기', 'ShiftLeft'],
  fire: ['쏘기', 'Mouse0'], aim: ['조준', 'Mouse2'], reload: ['재장전', 'KeyR'],
  gun1: ['주 무기', 'Digit1'], gun2: ['보조 무기', 'Digit2'], fist: ['맨손', 'Digit3'], nade: ['투척물 들기', 'Digit4'], swap: ['무기 바꾸기', 'Wheel'],
  throw: ['투척물 바로 던지기', 'KeyG'], cell: ['에너지 셀', 'KeyQ'], bandage: ['붕대', 'KeyX'],
  melee: ['빠른 근접 공격', 'KeyF'],
  skill: ['영웅 스킬', 'KeyE'],
  challenge: ['30초 도전', 'KeyB'], clear: ['기록 지우기', 'KeyT'],
};
// 행동마다 키를 여러 개 가질 수 있다: { jump: ['Space', 'Mouse3'] }
export const MAX_KEYS = 4;
export const defaultKeys = () => Object.fromEntries(Object.entries(ACTIONS).map(([k, [, code]]) => [k, [code]]));
const NAMES = { Space: '스페이스', ShiftLeft: '왼쪽 Shift', ShiftRight: '오른쪽 Shift', ControlLeft: '왼쪽 Ctrl', ControlRight: '오른쪽 Ctrl', AltLeft: '왼쪽 Alt', AltRight: '오른쪽 Alt', CapsLock: 'Caps Lock',
  Tab: 'Tab', Enter: 'Enter', Backspace: 'Backspace', Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\',
  ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Mouse0: '마우스 왼쪽', Mouse1: '마우스 가운데', Mouse2: '마우스 오른쪽', Mouse3: '마우스 옆 1', Mouse4: '마우스 옆 2', Wheel: '마우스 휠' };
export const keyName = (code) => (!code ? '없음' : NAMES[code] || code.replace(/^Key|^Digit/, '').replace(/^Numpad/, '숫자패드 '));

// 저장된 키가 이상하면 기본값으로 채운다.
export const cleanKeys = (saved) => {
  const keys = defaultKeys(), used = new Set(), ok = (c) => typeof c === 'string' && c && c.length < 30 && !used.has(c) && used.add(c), list = (v) => (Array.isArray(v) ? v : typeof v === 'string' ? [v] : null);
  for (const k of Object.keys(keys)) { const q = list(saved?.[k]); if (q) keys[k] = q.filter(ok).slice(0, MAX_KEYS); }
  for (const k of Object.keys(keys)) if (!list(saved?.[k])) keys[k] = keys[k].filter(ok);
  return keys;
};
export const keyNames = (codes) => (codes?.length ? codes.map(keyName).join(' 또는 ') : '없음');
// v8까지의 기본 키를 그대로 쓰던 행동은 새 기본 키로 옮긴다. 직접 바꾼 키는 그대로 두고, 겹치면 직접 바꾼 쪽이 갖는다.
const OLD = { low: 'ShiftLeft', run: 'KeyV', bandage: 'KeyE', skill: 'KeyC', challenge: 'KeyF' };
export function moveKeys(saved) {
  const now = Object.fromEntries(Object.entries(defaultKeys()).map(([k, [c]]) => [k, c])); if (!saved) return cleanKeys(null);
  const kept = Object.fromEntries(Object.keys(now).filter((k) => typeof saved[k] === 'string' && saved[k] !== (OLD[k] ?? now[k])).map((k) => [k, saved[k]])), used = new Set(Object.values(kept)), out = { ...kept };
  for (const k of Object.keys(now)) if (!(k in kept)) { const code = [now[k], OLD[k]].find((c) => c && !used.has(c)) || ''; out[k] = code; used.add(code); }
  return cleanKeys(out);
}
// v13: F가 빠른 근접 공격이 됐다. F를 붕대로 쓰던 사람은 붕대를 X로 옮기고, X도 쓰고 있으면 비어 있는 키를 고른다
export function addMelee(saved) {
  const keys = { ...saved }, used = () => new Set(Object.values(keys).flat()), free = (...list) => list.find((c) => !used().has(c));
  if (Array.isArray(keys.melee) || !Array.isArray(keys.bandage)) return keys;
  if (keys.bandage.includes('KeyF')) { keys.bandage = keys.bandage.filter((c) => c !== 'KeyF'); if (!keys.bandage.length) keys.bandage = [free('KeyX', 'KeyZ', 'KeyH', 'KeyV', 'KeyN')].filter(Boolean); }
  keys.melee = [free('KeyF', 'KeyV', 'KeyZ', 'KeyH', 'KeyN')].filter(Boolean); return keys;
}
// 키를 더하거나(old가 null) 바꾼다. 다른 행동이 쓰던 키면 그 행동에서 빠지고, 그 행동의 이름을 돌려준다.
export function bind(keys, action, code, old = null) {
  let lost = null;
  for (const k of Object.keys(keys)) if (k !== action && keys[k].includes(code)) { keys[k] = keys[k].filter((c) => c !== code); lost = ACTIONS[k][0]; }
  const list = keys[action], i = list.indexOf(old);
  if (list.includes(code)) return lost;
  if (i >= 0) list[i] = code; else if (list.length < MAX_KEYS) list.push(code);
  return lost;
}
export const unbind = (keys, action, code) => { keys[action] = keys[action].filter((c) => c !== code); };

// 버튼 위치는 화면 크기에 대한 비율(0~1)로 저장해서 다른 휴대폰에서도 비슷한 자리에 온다.
export function applyLayout(root, layout, opacity) {
  root.style.setProperty('--op', opacity);
  for (const b of root.querySelectorAll('[data-b]')) {
    const q = layout[b.dataset.b];
    b.style.cssText = q ? `left:${q.x * 100}%;top:${q.y * 100}%;right:auto;bottom:auto;translate:-50% -50%;scale:${q.s}` : '';
  }
}
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export function cleanLayout(saved) {
  const out = {};
  for (const [k, q] of Object.entries(saved || {})) if ([q?.x, q?.y, q?.s].every(Number.isFinite)) out[k] = { x: clamp(q.x, 0.02, 0.98), y: clamp(q.y, 0.03, 0.97), s: clamp(q.s, 0.5, 2) };
  return out;
}
// 버튼을 끌어 옮기고, 고른 버튼의 크기를 바꾼다.
export function createEditor(root, get, changed) {
  let on = false, picked = null, drag = null;
  const info = (b) => { const r = b.getBoundingClientRect(), old = get().layout[b.dataset.b]; return { x: (r.left + r.width / 2) / innerWidth, y: (r.top + r.height / 2) / innerHeight, s: old?.s ?? 1 }; };
  const put = (b, q) => { get().layout[b.dataset.b] = q; applyLayout(root, get().layout, get().opacity); };
  const pick = (b) => { picked?.classList.remove('picked'); picked = b; b?.classList.add('picked'); changed(b, b && info(b)); };
  root.addEventListener('pointerdown', (e) => {
    if (!on) return;
    e.stopPropagation(); e.preventDefault();
    const b = e.target.closest('[data-b]'); if (!b) return;
    pick(b); const q = info(b); drag = { id: e.pointerId, dx: q.x - e.clientX / innerWidth, dy: q.y - e.clientY / innerHeight };
    root.setPointerCapture(e.pointerId);
  }, true);
  root.addEventListener('pointermove', (e) => {
    if (!on || !drag || e.pointerId !== drag.id) return;
    e.stopPropagation(); put(picked, { ...info(picked), x: clamp(e.clientX / innerWidth + drag.dx, 0.04, 0.96), y: clamp(e.clientY / innerHeight + drag.dy, 0.06, 0.94) });
  }, true);
  for (const t of ['pointerup', 'pointercancel']) root.addEventListener(t, (e) => { if (on) { e.stopPropagation(); drag = null; } }, true);
  return { open() { on = true; pick(root.querySelector('[data-b=fire]')); }, close() { on = false; drag = null; pick(null); },
    size(s) { if (picked) put(picked, { ...info(picked), s }); }, reset() { pick(root.querySelector('[data-b=fire]')); } };
}
