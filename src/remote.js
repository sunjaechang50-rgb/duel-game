// 상대 플레이어. 받은 위치들을 조금 늦게 이어서 보여 주므로 인터넷이 흔들려도 부드럽게 움직인다.
import { P } from './physics.js';
import { V } from './vitals.js';
import { isWeapon } from './weapons.js';
import { isHero } from './skills.js';
import { isThrow } from './throwables.js';

const DELAY = 100;                       // 밀리초
const num = (v, lo, hi) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : null);

export const packState = (n, now, p, v, life, deaths, ready, using, w, more = {}) => ({ t: 's', n, w, ts: Math.round(now),
  p: [p.x, p.y, p.z, p.yaw, p.pitch].map((q) => Math.round(q * 1000) / 1000), f: (p.low ? 1 : 0) | (p.sliding ? 2 : 0) | (using ? 4 : 0) | (p.climbing ? 8 : 0) | (using === 'bandage' ? 16 : 0) | (p.grounded ? 0 : 32) | (more.phase === 'wind' ? 64 : 0) | (more.phase === 'go' ? 128 : 0),
  v: [Math.round(v.hp), Math.round(v.shield), v.protect > 0 ? 1 : 0, Math.ceil(v.ice || 0)], life, k: deaths, r: ready ? 1 : 0,
  h: more.hero, rd: more.round, j: more.hurt || 0, l: more.loading || 0, u: more.pouch, g: more.again ? 1 : 0, a: more.anchor ? more.anchor.map((q) => Math.round(q * 100) / 100) : 0 });

export function createRemote() {
  return { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, h: P.stand, low: false, sliding: false, busy: false, climbing: false, speed: 0,
    hp: V.hp, shield: V.shield, ice: 0, protect: 0, life: 0, deaths: 0, ready: false, w: 'ar', hero: 'swift', pouch: 'frag', round: 0, again: false, anchor: null, using: null, air: false, arm: false, leg: false, loading: false, tactical: false, wind: false, go: false, cloaked: false, spotted: 0, flash: 0, seen: -1, offset: Infinity, buf: [] };
}

// 상대가 보낸 값은 형식과 범위를 확인한 뒤에만 쓴다.
export function receiveState(r, m, now) {
  if (!Number.isInteger(m.n) || m.n <= r.seen || !Array.isArray(m.p) || !Array.isArray(m.v) || !Number.isFinite(m.ts)) return false;
  const p = [num(m.p[0], -30, 30), num(m.p[1], -5, 30), num(m.p[2], -40, 40), num(m.p[3], -1e6, 1e6), num(m.p[4], -1.6, 1.6)];
  const v = [num(m.v[0], 0, V.hp), num(m.v[1], 0, V.over), num(m.v[2], 0, 1)];
  const ice = num(m.v[3], 0, 100) ?? 0, life = num(m.life, 0, 1e6), deaths = num(m.k, 0, 1e6);
  if ([...p, ...v, life, deaths].includes(null)) return false;
  if (life !== r.life) r.buf.length = 0;                    // 부활하면 옛 자리에서 미끄러져 오지 않게
  r.seen = m.n;
  r.offset = Math.min(r.offset + 0.05, now - m.ts);        // 두 컴퓨터의 시계 차이
  r.buf.push({ at: m.ts, p, f: m.f & 255 });
  if (r.buf.length > 40) r.buf.shift();
  [r.hp, r.shield, r.protect] = v; r.ice = ice;
  r.life = life; r.deaths = deaths; r.ready = m.r === 1;
  if (isWeapon(m.w)) r.w = m.w;
  if (isHero(m.h)) r.hero = m.h;
  if (isThrow(m.u)) r.pouch = m.u;
  r.round = num(m.rd, 0, 1e6) ?? 0; r.again = m.g === 1;
  const a = Array.isArray(m.a) && m.a.length === 3 ? m.a.map((q) => num(q, -80, 80)) : [null];
  r.loading = m.l === 1 || m.l === 2; r.tactical = m.l === 2; r.arm = !!(m.j & 1); r.leg = !!(m.j & 2);
  r.anchor = a.includes(null) ? null : a;
  return true;
}

export function moveRemote(r, now, dt) {
  r.flash = Math.max(0, r.flash - dt); r.spotted = Math.max(0, r.spotted - dt);
  const b = r.buf;
  if (!b.length) return;
  const at = now - r.offset - DELAY;
  while (b.length > 2 && b[1].at <= at) b.shift();
  const a = b[0], c = b[1] || a;
  const k = c.at > a.at ? Math.min(1, Math.max(0, (at - a.at) / (c.at - a.at))) : 1;
  const mix = (i) => a.p[i] + (c.p[i] - a.p[i]) * k;
  const x = mix(0), z = mix(2);
  if (dt > 0) r.speed += (Math.min(16, Math.hypot(x - r.x, z - r.z) / dt) - r.speed) * Math.min(1, dt * 12);
  r.x = x; r.y = mix(1); r.z = z; r.yaw = mix(3); r.pitch = mix(4);
  const f = (k < 0.5 ? a : c).f;
  r.low = !!(f & 1); r.sliding = !!(f & 2); r.busy = !!(f & 4); r.climbing = !!(f & 8); r.using = r.busy ? (f & 16 ? 'bandage' : 'cell') : null; r.air = !!(f & 32); r.wind = !!(f & 64); r.go = !!(f & 128); r.cloaked = r.go && r.hero === 'shade'; r.h = r.low ? P.low : P.stand;
}
