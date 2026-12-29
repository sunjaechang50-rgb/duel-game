// AI 상대. 사람 대신 연결된 친구처럼 같은 소식(메시지)을 주고받으므로, 규칙도 피해도 사람과 똑같이 적용된다.
// 벽 너머를 보지 못하고, 보이는 것과 들리는 것(발소리, 총소리, 회복 소리)만으로 판단한다.
import { P, createPlayer, eyeY, shove, stepPlayer } from './physics.js';
import { V, INJURY, createInjury, createVitals, damage, injure, stepInjury, stepVitals } from './vitals.js';
import { WEAPONS, createGun, damageAt, spreadOf, startReload, stepGun } from './weapons.js';
import { HEROES, HOOKED, SKILLS, SLOWED, barrierUp, casting, cloaked, coated, createSkill, startSkill, stepSkill, wallSpot } from './skills.js';
import { ITEMS, RULES, createBag, nearItem, stepBag, useItem } from './items.js';
import { THROWS, blastDamage, flashAmount, inZone, smokeBlocks } from './throwables.js';
import { M, holder, outside, zoneRadius } from './match.js';
import { castHook, punch, rayShot, scatter, stepBullet, trace } from './combat.js';
import { packState } from './remote.js';
import { createNav } from './nav.js';

// react 보고 쏘기까지(초), turn 고개 돌리는 빠르기, err 조준 오차(라디안), head 머리를 노릴 확률, skill 스킬을 떠올릴 확률, rest 연사 사이의 쉼
export const LEVELS = {
  easy: { name: '쉬움', react: 0.7, turn: 4, err: 0.085, head: 0.03, skill: 0.35, rest: 0.55, dodge: 0.45 },
  normal: { name: '보통', react: 0.4, turn: 7, err: 0.045, head: 0.12, skill: 0.75, rest: 0.32, dodge: 0.8 },
  hard: { name: '어려움', react: 0.24, turn: 11, err: 0.024, head: 0.28, skill: 1, rest: 0.18, dodge: 1 },
};
const RANGE = { shotgun: [2, 6], smg: [4, 9], ar: [8, 16], lmg: [9, 20], dmr: [13, 26], sniper: [14, 30], pistol: [4, 12], revolver: [6, 14], fist: [0, 1.4] };
const navs = new Map();

// say: 상대에게 보내는 소식. env: { zones(), barriers(), items() } 두 사람이 함께 보는 것
export function createBot({ world, hero = 'rush', level = 'normal', side = 1, say, env, rand = Math.random }) {
  const L = LEVELS[level], H = HEROES[hero], solids = world.solids;
  if (!navs.has(world.solids)) navs.set(world.solids, createNav(world));
  const nav = navs.get(world.solids);
  const p = createPlayer(world.spawns[side]), v = createVitals(), bag = createBag(), inj = createInjury(), skill = createSkill(H.skill);
  let pick = rand() < 0.5 ? 0 : 1, guns = [], gun = null, pouch = null, round = 0, life = 0, seq = 0, send = 0, now = 0, think = 0;
  let foe = null, match = { ph: 'wait', el: 0, r: 0, s: [0, 0] }, seen = 0, visible = false, mem = null, noise = { x: 0, y: 0, head: false }, gas = 0, blind = 0, slowed = 0, cut = false, zoneTick = 0, burn = 0;
  let path = [], goal = null, plan = 0, strafe = 1, strafeT = 0, burst = 0, rest = 0, cadence = 0, stuck = 0, last = { x: 0, z: 0 }, wantLow = 0, hop = 0, idle = 0, lastThrow = -9, asked = new Map(), hitAt = -9, healAfter = 0, sought = 0, ice = null;
  let rs = null, snared = 0, yank = null, cold = { t: 0, k: 1 }, exposed = false, bullets = [], known = 0;
  const mine = () => { const l = H.loads[pick]; guns = [createGun(WEAPONS[l.primary]), createGun(WEAPONS[l.secondary]), createGun(WEAPONS.fist)]; gun = guns[0]; gun.cd = gun.w.equip; pouch = { kind: l.throwable, ready: true, cd: 0 }; };
  function reset() {
    Object.assign(p, createPlayer(world.spawns[side])); Object.assign(v, createVitals()); Object.assign(bag, createBag()); Object.assign(inj, createInjury()); Object.assign(skill, createSkill(H.skill)); mine();
    life++; sought = now; seen = 0; visible = false; mem = null; gas = blind = slowed = snared = cold.t = 0; yank = null; bullets = []; path = []; goal = null; plan = 0; asked.clear(); wantLow = 0; zoneTick = 0; hitAt = lastThrow = -9; rest = burst = 0; healAfter = 0;
    rs = { taken: 0, shots: 0, hits: 0, healed: 0, skill: 0, skillHits: 0, by: '', parts: { head: 0, torso: 0, arm: 0, leg: 0 } };
  }
  reset(); life = 0;

  const eye = () => [p.x, eyeY(p), p.z], fighting = () => match.ph === 'fight', dist = (q) => Math.hypot(q.x - p.x, q.z - p.z);
  const clear = (a, b) => { const d = b.map((q, i) => q - a[i]), len = Math.hypot(...d); if (len < 0.1) return true; const h = rayShot(a, d.map((q) => q / len), solids); return (!h || h.t > len - 0.05) && !smokeBlocks(env.zones(), a, b); };
  const sees = (q) => { const e = eye(); return clear(e, [q.x, q.y + q.h * 0.62, q.z]) || clear(e, [q.x, q.y + q.h - 0.15, q.z]); };
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), yawTo = (x, z) => Math.atan2(p.x - x, p.z - z);
  const notice = (q, blur, heal = false) => { mem = { x: q.x + (rand() - 0.5) * blur, y: q.y, z: q.z + (rand() - 0.5) * blur, t: now, heal }; };

  const freeze = (t, k) => { cold.k = cold.t > 0 ? Math.min(cold.k, k) : k; cold.t = Math.max(cold.t, t); };
  function hurt(d, parts, by) {
    if (!fighting()) return;
    const r = damage(v, d); if (!r) return;
    rs.skillHits += r.toIce; if (r.shattered && !r.down) { skill.phase = null; const k = SKILLS.coat, c = [p.x, p.y + 0.9, p.z]; say({ t: 'x', k: 'frost', hit: foe && foe.hp > 0 && Math.hypot(foe.x - c[0], foe.y - p.y, foe.z - c[2]) <= k.radius && clear(c, [foe.x, foe.y + 0.9, foe.z]) ? 1 : 0, life: foe?.life ?? 0 }); }
    injure(inj, parts, r.toHp); cut = true; hitAt = now; rs.taken += r.toShield + r.toHp; rs.by = by;
    if (foe && !visible) notice(foe, 3);
    if (r.down) bag.using = null;
  }

  function receive(m) {
    if (m.t === 's') {
      const [x, y, z, yaw, pitch] = m.p, h = m.f & 1 ? P.low : P.stand, moved = foe && foe.life === m.life ? Math.hypot(x - foe.x, z - foe.z) : 0, k = 0.3;
      foe = { x, y, z, yaw, pitch, h, vx: foe ? foe.vx + ((x - foe.x) * 30 - foe.vx) * k : 0, vz: foe ? foe.vz + ((z - foe.z) * 30 - foe.vz) * k : 0, hp: m.v[0], shield: m.v[1], life: m.life, ready: m.r === 1, using: !!(m.f & 4), loud: moved * 30 > 5.5 && !(m.f & 1) && !(m.f & 32), wind: !!(m.f & 64), cloaked: !!(m.f & 128) && m.h === 'shade' };
    } else if (m.t === 'm') {
      const old = match; match = { ph: m.ph, el: m.el, r: m.r, s: m.s, w: m.w };
      if (m.r !== round && m.ph !== 'wait') { round = m.r; if (old.w === 1 - side && rand() < 0.6) pick = 1 - pick; reset(); }      // 졌으면 무장을 바꿔 본다
      if (m.ph === 'end' && old.ph !== 'end') { const w = Object.values(WEAPONS).find((q) => q.name === rs.by); say({ t: 'z', r: round, w: w?.id, v: [rs.taken, rs.shots, rs.hits, rs.parts.head, rs.healed, rs.skill, rs.skillHits, Math.round(Math.max(0, v.hp) + v.shield), rs.parts.torso, rs.parts.arm, rs.parts.leg] }); }
    } else if (m.t === 'h') { if (m.life === life && m.w === 'fist' && fighting() && v.hp > 0 && foe) { shove(p, foe.yaw, WEAPONS.fist.knock, WEAPONS.fist.lift); path = []; plan = 0; }
      if (m.life === life) hurt(m.d, m.p || 0, WEAPONS[m.w]?.name || ''); }
    else if (m.t === 'x' && m.k === 'bump' && m.life === life) { slowed = SKILLS.dash.slow; bag.using = null; healAfter = now + 0.8; }
    else if (m.t === 'x' && m.k === 'frost') { if (m.hit && m.life === life && fighting() && v.hp > 0) { hurt(SKILLS.coat.damage, 0, '냉기 충격'); say({ t: 'd', d: SKILLS.coat.damage }); freeze(SKILLS.coat.slow, SKILLS.coat.k); } }
    else if (m.t === 'x' && m.k === 'chill') { if (m.life === life) freeze(SKILLS.coat.hitSlow, SKILLS.coat.hitK); }
    else if (m.t === 'x' && m.k === 'hook' && foe) {
      if (!m.hit || m.life !== life || !fighting()) return;
      const k = SKILLS.hook, d = dist(foe) || 1, t = Math.min(k.time, Math.max(0, d - k.near) / k.pull);
      yank = { dir: [(foe.x - p.x) / d, (foe.z - p.z) / d], t }; snared = t + k.slow; exposed = true; path = []; plan = 0; notice(foe, 0.5);
    } else if (m.t === 'x' && m.k === 'pulse' && foe) { if (m.hit && m.life === life) exposed = true; if (dist(foe) < 30) notice(foe, 3); }
    else if (m.t === 'f' && foe && dist(foe) < 45 && !visible) notice(foe, 4);
    else if (m.t === 'q') say({ t: 'r', ts: m.ts });
    else if (m.t === 'g') gain(m.kind);
    else if (m.t === 'b') { const b = env.barriers().find((q) => q.id === m.id); if (b?.mine === false) rs.skillHits += m.d; }
  }
  function gain(kind) {
    if (kind === 'core') v.shield = V.over; else if (kind === 'mid') v.shield = Math.max(v.shield, Math.min(V.shield, v.shield + ITEMS.mid.amount)); else if (kind === 'ammo') for (const g of guns) g.reserve = Math.min(g.w.reserve, g.reserve + g.w.mag * 2);
    else if (ITEMS[kind]) bag[kind] = Math.min(RULES.carry, bag[kind] + 1);
  }
  // 던진 장비가 터졌다
  function pop(g) {
    if (g.kind === 'sonar') {                                     // 내가 던진 음파가 울렸다
      if (g.mine || !foe) return; const hit = foe.hp > 0 && foe.ready && Math.hypot(foe.x - g.p[0], foe.y + 0.9 - g.p[1], foe.z - g.p[2]) <= SKILLS.pulse.range;
      if (hit) { rs.skillHits++; known = SKILLS.pulse.time; } say({ t: 'x', k: 'pulse', hit: hit ? 1 : 0, life: foe.life }); return;
    }
    if (v.hp <= 0) return;
    if (g.kind === 'frag') { const d = blastDamage(g.p, p, solids) * (g.mine ? 1 : 0.5); if (d) { hurt(d, 0, '투척 장비'); if (g.mine) say({ t: 'd', d }); } }
    if (g.kind === 'flash') { const a = flashAmount(g.p, eye(), p.yaw, p.pitch, solids, env.zones()); if (a > 0.1) blind = Math.max(blind, a * THROWS.flash.time); }
  }

  function setGoal(q, kind) {
    if (!q) return;
    if (goal && goal.kind === kind && Math.hypot(goal.x - q.x, goal.z - q.z) < 2 && plan > 0 && path.length) return;
    goal = { x: q.x, y: q.y, z: q.z, kind }; path = nav.path(p, goal) || []; plan = 1.2 + rand() * 0.6;
  }
  const spot = (ok, n = 24) => { let best = null, bs = Infinity; for (let i = 0; i < n; i++) { const q = nav.nodes[Math.floor(rand() * nav.nodes.length)], s = ok(q); if (s < bs) { bs = s; best = q; } } return bs < Infinity ? best : null; };
  function cover() {
    const from = foe && [foe.x, foe.y + 1.6, foe.z], r = zoneRadius(match.el, world.reach) - 1;
    return spot((q) => { const d = dist(q); if (d < 2 || d > 13 || Math.hypot(q.x, q.z) > r || !from) return Infinity; return clear(from, [q.x, q.y + 1.1, q.z]) ? Infinity : d + Math.abs(q.y - p.y) * 2 - Math.hypot(q.x - foe.x, q.z - foe.z) * 0.3; }, 40);
  }
  const wounded = () => (v.hp < 72 && bag.bandage > 0) || (v.shield <= 50 && bag.cell > 0);
  function heal() { if (now < healAfter) return false; const kind = v.hp < 72 && bag.bandage && (v.shield > 50 || !bag.cell) ? 'bandage' : 'cell'; return useItem(bag, kind, v) === 'start'; }
  function cast() {
    if (startSkill(skill, p, eye(), solids) !== 'ok') return false;
    bag.using = null; rs.skill++; cut = false;
    if (skill.kind === 'wall') { say({ t: 'x', k: 'wall', b: wallSpot(p, solids, side * 1e6 + (rs.skill + life * 100) * 8) }); }
    return true;
  }
  function release() {                                           // 준비 동작이 끝나 스킬이 나간다
    if (skill.kind === 'coat') { v.ice = SKILLS.coat.ice; return; }
    if (skill.kind === 'pulse') { const d = mem ? dist(mem) : 9, yaw = mem ? yawTo(mem.x, mem.z) : p.yaw; say({ t: 'n', k: 'sonar', p: eye(), a: [yaw, Math.max(-0.4, Math.min(0.5, (d - 11) * 0.045 + (mem ? mem.y - p.y : 0) * 0.05))], c: 0 }); return; }
    if (!foe) return; const k = SKILLS[skill.kind], up = foe.hp > 0 && foe.ready;
    if (skill.kind === 'hook') { const r = castHook(eye(), p.yaw, p.pitch, up ? [{ ...foe }] : [], solids, k); skill.anchor = r.point; if (r.target) { rs.skillHits++; rest = 0; } say({ t: 'x', k: 'hook', hit: r.target ? 1 : 0, life: foe.life }); }
  }

  function decide() {
    const alive = foe && foe.hp > 0 && foe.ready, d = foe ? dist(foe) : 99;
    const front = foe && Math.abs(wrap(yawTo(foe.x, foe.z) - p.yaw)) < 1.15;
    visible = !!alive && blind < 0.3 && (front || d < 3.5 || seen > 0) && sees(foe) && !(foe.cloaked && d > 4.5);
    if (known > 0 && alive) notice(foe, 0);
    if (visible) notice(foe, 0, foe.using); else if (alive) {
      if (foe.using && d < 26) notice(foe, 2, true); else if (foe.loud && d < 22 && (!mem || now - mem.t > 0.6)) notice(foe, 3.5);
    }
    const r = zoneRadius(match.el, world.reach), me = Math.hypot(p.x, p.z), low = v.hp < 50 || v.shield < 20, want = RANGE[gun.w.id];
    // 막판에는 중앙을 먼저 차지하러 간다. 안에 들어가면 지키면서 싸운다
    if (match.el > M.cap - 5 && me > M.point - 1) {
      if (match.el > M.cap || !visible) bag.using = null;
      if (!bag.using) { if (goal?.kind !== 'cap' || !path.length) setGoal(spot((q) => (Math.hypot(q.x, q.z) > M.point - 1.4 ? Infinity : dist(q) + Math.abs(q.y - p.y) * 3), 400), 'cap'); return; }
    }
    // 구역 안으로
    if (me > r - 1.2) { const k = Math.max(0, r * 0.4) / (me || 1); bag.using = null; setGoal({ x: p.x * k, y: p.y, z: p.z * k }, 'zone'); return; }
    if (match.el > M.cap && !bag.using) { path = []; goal = null; if (!visible && wounded() && holder(match) !== 1 - side) heal(); return; }
    if (bag.using) { path = []; if (visible && d < 9 && bag.left > 0.9 && (d < 6 || rand() < 0.1)) bag.using = null; return; }
    if (wounded() && !visible && now - hitAt > 0.8 && now - (mem?.t ?? -9) > 0.5 && heal()) return;
    // 위험하면 스킬로 시간을 벌거나 숨는다
    if (low && wounded() && (visible || now - hitAt < 1.5)) {
      if (skill.cd === 0 && !skill.phase && rand() < L.skill * 0.5) {
        if (skill.kind === 'wall' && visible && d > 3 && Math.abs(wrap(yawTo(foe.x, foe.z) - p.yaw)) < 0.3 && cast()) { healAfter = 0; path = []; goal = null; return; }
        if (skill.kind === 'wire') { const y = p.yaw, t = p.pitch; for (let i = 0; i < 10; i++) { p.yaw = y + Math.PI * (0.5 + rand()); p.pitch = 0.1 + rand() * 0.6; if (cast()) break; } if (skill.phase) { path = []; return; } p.yaw = y; p.pitch = t; }
      }
      if (env.barriers().some((b) => !b.mine && b.hp > 60 && b.age > 0.2 && b.age < 4 && Math.hypot(b.x - p.x, b.z - p.z) < 3) && heal()) return;
      if (goal?.kind !== 'cover' || !path.length) setGoal(cover(), 'cover');
      if (path.length) return;
    }
    if (skill.cd === 0 && !skill.phase && !bag.using && rand() < L.skill * 0.35) {
      const age = now - (mem?.t ?? -9), aim = foe && Math.abs(wrap(yawTo(foe.x, foe.z) - p.yaw)) < 0.12;
      // 은신: 상대가 있는 쪽으로 다가갈 때나 다쳐서 빠져나갈 때
      if (skill.kind === 'cloak' && mem && ((!visible && age < 5 && dist(mem) < 20) || (visible && low && d > 6)) && cast()) return;
      // 음파: 가까이 있을 것 같은데 안 보일 때
      if (skill.kind === 'pulse' && !visible && match.el > 2 && (mem ? age > 0.25 && dist(mem) < 20 : rand() < 0.15) && cast()) return;
      // 얼음 코팅: 맞붙기 시작했거나 맞고 있을 때
      if (skill.kind === 'coat' && visible && d < 18 && (now - hitAt < 1 || d < 9) && cast()) return;
      if (skill.kind === 'hook' && visible && aim && seen > L.react && d > 3 && d < 10.5 && cast()) return;
    }
    // 회복하는 상대를 끊으러 간다
    if (skill.kind === 'dash' && visible && skill.cd === 0 && !skill.phase && d > 2 && d < 6 && Math.abs(foe.y - p.y) < 0.8 && Math.abs(wrap(yawTo(foe.x, foe.z) - p.yaw)) < 0.2 && rand() < L.skill * (foe.using ? 1 : 0.25)) { cast(); return; }
    const core = env.items().find((q) => q.kind === 'core');
    if (core && v.shield < 90 && (!visible || dist(core) < 5)) { setGoal(core, 'core'); return; }
    if (visible) {
      if (d > want[1] || foe.using) setGoal(foe, 'chase'); else if (goal?.kind !== 'flank' || !path.length) {
        path = []; goal = null;
        if (rand() < 0.03 && Math.abs(foe.y - p.y) < 1) setGoal(spot((q) => { const a = Math.hypot(q.x - foe.x, q.z - foe.z); return a < want[0] || a > want[1] || dist(q) > 9 ? Infinity : -q.y * 2 + dist(q); }, 16), 'flank');      // 가끔 높은 자리로 돌아간다
      }
      return;
    }
    if (mem && now - mem.t < (mem.heal ? 6 : 9)) {
      setGoal(mem, 'hunt'); if (dist(mem) < 2.5 && now - mem.t > 1) mem = null; return;
    }
    if (alive && now - Math.max(mem?.t ?? 0, sought) > 9) { sought = now; notice(foe, 7); }       // 오래 조용하면 상대가 있을 만한 곳을 뒤진다
    const need = env.items().filter((q) => q.kind !== 'core' && (q.kind === 'mid' ? v.shield <= 50 : (bag[q.kind] ?? 0) < 2) && (q.kind !== 'ammo' || gun.reserve < gun.w.mag)).sort((a, b) => dist(a) - dist(b))[0];
    if (need && dist(need) < 14) { setGoal(need, 'item'); return; }
    if (!path.length || goal?.kind !== 'roam') setGoal(spot((q) => (Math.hypot(q.x, q.z) > Math.min(r - 1, world.reach * 0.6) || dist(q) < 6 ? Infinity : rand() * 10 - q.y)), 'roam');
  }

  function box(dt) {                                             // 총알이 다 떨어지면 주먹으로 싸운다
    const w = gun.w, d = dist(foe), close = visible && fighting() && d < 1.7 && Math.abs(foe.y - p.y) < 1.2;
    if (stepGun(gun, close, dt, close) !== 'shot') return;
    const r = punch(eye(), p.yaw, p.pitch, w.reach, [{ ...foe }], solids); say({ t: 'f', w: 'fist', d: [] }); rs.shots++;
    if (r.target) { rs.hits++; rs.parts[r.part]++; say({ t: 'h', d: damageAt(w, r.part, r.dist), life: foe.life, w: 'fist', p: r.part === 'arm' ? 1 : r.part === 'leg' ? 2 : 0 }); }
  }
  function attack(dt) {
    if (guns[0].ammo + guns[0].reserve + guns[1].ammo + guns[1].reserve === 0 && gun !== guns[2]) swap(2);
    if (gun === guns[2]) { if (guns[0].reserve + guns[0].ammo > 0) swap(0); else if (foe) box(dt); return false; }
    const w = gun.w, d = foe ? dist(foe) : 99, facing = foe && Math.abs(wrap(yawTo(foe.x, foe.z) - p.yaw)) * Math.min(d, 20);
    rest = Math.max(0, rest - dt); cadence = Math.max(0, cadence - dt);
    // 길을 막은 얼음은 쏘아서 부순다
    const chip = ice && !visible && fighting() && !bag.using && !p.climbing && rest === 0 && Math.abs(wrap(yawTo(ice.x, ice.z) - p.yaw)) < 0.15;
    const ready = chip || visible && fighting() && seen > L.react && facing < 1.2 && !bag.using && bag.after <= 0 && !casting(skill) && !(cloaked(skill) && d > RANGE[w.id][1] && skill.t > 0.4) && !p.climbing && rest === 0;
    if (ready && w.auto) { burst += dt; if (burst > (d > 10 ? 0.5 : 0.9)) { burst = 0; rest = L.rest * (0.6 + rand() * 0.8); } }
    const aiming = d > 7 || w.scope, pull = ready && cadence === 0;
    if (p.climbing) gun.reloading = 0;                           // 벽을 타는 동안에는 장전하지 못한다
    const ev = stepGun(gun, pull, dt, pull);
    if (ev === 'empty' || (gun.ammo === 0 && gun.reloading === 0 && !p.climbing)) { if (gun === guns[0] && visible && d < 14 && guns[1].ammo) swap(1); else startReload(gun); }
    if (!visible && !chip && !p.climbing && gun.reloading === 0 && now - (mem?.t ?? -9) > 0.7) { if (gun !== guns[0]) swap(0); else if (gun.ammo < w.mag * 0.5) startReload(gun); }
    if (ev !== 'shot') return aiming;
    if (cloaked(skill)) exposed = true;
    if (!w.auto) cadence = 0.05 + rand() * L.rest * 0.4;
    rs.shots++; gun.bloom = Math.min(w.bloomMax, gun.bloom + w.bloom); noise.y += w.kick * 0.45; 
    const spread = spreadOf(gun, p, aiming, inj.arm > 0 ? 1 : 0), o = eye(), t = { ...foe, hp: foe ? foe.hp : 0 }, by = { head: 0, torso: 0, arm: 0, leg: 0 }, pts = []; let dmg = 0;
    if (w.flies) {                                               // 저격은 총알이 날아간다. 상대가 갈 곳을 조금 앞서 쏜다
      const e = d / w.speed, lead = visible ? wrap(yawTo(foe.x + foe.vx * e, foe.z + foe.vz * e) - yawTo(foe.x, foe.z)) : 0, dir = scatter(p.yaw + lead, p.pitch, spread, rand);
      bullets.push({ p: o, v: dir.map((q) => q * w.speed), dist: 0, w, life: foe ? foe.life : 0 }); say({ t: 'f', w: w.id, p: 1, d: [dir] }); return aiming;
    }
    for (let i = 0; i < w.pellets; i++) {
      const r = trace(o, scatter(p.yaw, p.pitch, spread, rand), [t], solids); pts.push(r.point.map((q) => Math.round(q * 1000) / 1000));
      if (r.barrier) say({ t: 'b', id: r.barrier.id, d: damageAt(w, 'torso', r.dist) });
      if (r.target) { const a = damageAt(w, r.part, r.dist); dmg += a; by[r.part] += a; }
    }
    say({ t: 'f', w: w.id, d: pts });
    if (dmg > 0) counter();
    if (dmg > 0) { const main = Object.keys(by).reduce((a, b) => (by[b] > by[a] ? b : a)); rs.hits++; rs.parts[main]++; say({ t: 'h', d: dmg, life: foe.life, w: w.id, p: (by.arm > dmg * 0.35 ? 1 : 0) | (by.leg > dmg * 0.35 ? 2 : 0) }); }
    return aiming;
  }
  function counter() { if (coated(skill) && !skill.struck) { skill.struck = true; say({ t: 'x', k: 'chill', life: foe.life }); } }
  function fly(dt) {
    bullets = bullets.filter((b) => {
      const r = stepBullet(b, foe ? [{ ...foe }] : [], solids, dt); if (!r) return true;
      if (r.barrier) say({ t: 'b', id: r.barrier.id, d: damageAt(b.w, 'torso', r.dist) });
      if (r.target && foe.life === b.life) { counter(); rs.hits++; rs.parts[r.part]++; say({ t: 'h', d: damageAt(b.w, r.part, r.dist), life: foe.life, w: b.w.id, p: r.part === 'arm' ? 1 : r.part === 'leg' ? 2 : 0 }); }
      return false;
    });
  }
  function swap(i) { gun.reloading = 0; gun = guns[i]; gun.cd = Math.max(gun.cd, gun.w.equip); }

  function toss() {
    if (!pouch.ready || !mem || bag.using || now - lastThrow < 4) return;
    const d = dist(mem), age = now - mem.t;
    if (visible || age < 0.4 || age > 3.5 || d < 4 || d > 17 || (d >= 5.5 && d < 7) || rand() > 0.02 * L.skill) return;
    const near = d < 5.5, yaw = yawTo(mem.x, mem.z), pitch = near ? 0 : Math.max(-0.15, Math.min(0.55, (d - 11) * 0.045 + (mem.y - p.y) * 0.05));
    const e = eye(); if (!clear(e, [e[0] - Math.sin(yaw) * 2.5, e[1] + 0.4, e[2] - Math.cos(yaw) * 2.5])) return;
    lastThrow = now; pouch.ready = false; pouch.cd = THROWS[pouch.kind].cooldown; p.yaw = yaw; if (cloaked(skill)) exposed = true; say({ t: 'n', k: pouch.kind, p: e, a: [yaw, pitch], c: near ? 1 : 0 });
  }

  function step(dt) {
    now += dt; const on = fighting(), alive = v.hp > 0;
    if (on) match.el += dt; else v.protect = 0.2;
    if (stepVitals(v, dt, false)) return;
    stepInjury(inj, dt); slowed = Math.max(0, slowed - dt); snared = Math.max(0, snared - dt); cold.t = Math.max(0, cold.t - dt); known = Math.max(0, known - dt); if (yank && (yank.t -= dt) <= 0) yank = null; if (bullets.length) fly(dt); blind = Math.max(0, blind - dt); plan -= dt;
    if (pouch.cd > 0 && (pouch.cd -= dt) <= 0) pouch.ready = true;
    if (alive && on) {
      if ((think -= dt) <= 0) { think = 0.1; decide(); toss(); }
      seen = visible ? seen + dt : Math.max(0, seen - dt * 0.7);
      if (outside(match, p, world.reach)) { if ((zoneTick -= dt) <= 0) { zoneTick = M.tick; const t = rs.taken; hurt(M.damage, 0, '구역'); rs.taken = t; } }
      let inGas = false; const fire = (burn -= dt) <= 0; if (fire) burn = 0.25;
      for (const z of env.zones()) if (z.kind !== 'smoke' && inZone(z, p.x, p.y, p.z, solids)) { if (z.kind === 'tear') inGas = true; else if (fire) { const d = THROWS.fire.dps * 0.25; hurt(d, 0, '투척 장비'); if (z.mine) say({ t: 'd', d }); if (!path.length) setGoal(spot((q) => (dist(q) < 4 || dist(q) > 10 ? Infinity : dist(q))), 'dodge'); } }
      gas += ((inGas ? 1 : 0) - gas) * (1 - Math.exp(-(inGas ? 5 : 1.2) * dt));
    }
    // 이동: 다음 지점으로 가거나, 싸우는 중이면 좌우로 움직인다
    let wx = 0, wz = 0, pace = 1, climb = false;
    while (path.length && Math.hypot(path[0].x - p.x, path[0].z - p.z) < 0.45 && Math.abs(path[0].y - p.y) < 0.7) path.shift();
    const next = path[0];
    if (alive && on && next && !bag.using) {
      wx = next.x - p.x; wz = next.z - p.z; const l = Math.hypot(wx, wz) || 1; wx /= l; wz /= l; climb = next.kind === 'climb' && next.y > p.y + 0.4;
      if ((idle += dt) > 0.7) { idle = 0; if (Math.hypot(p.x - last.x, p.z - last.z) < 0.4 && !p.climbing && Math.abs(p.y - (last.y ?? 0)) < 0.3) { if (++stuck > 2) { path = []; goal = null; stuck = 0; } else hop = 0.05; plan = 0; } else stuck = 0; last = { x: p.x, y: p.y, z: p.z }; }
    } else if (alive && on && visible && !bag.using) {
      if ((strafeT -= dt) <= 0) { strafeT = 0.35 + rand() * 0.8; strafe = rand() < 0.5 ? -1 : 1; if (rand() < 0.16 * L.dodge) hop = 0.05; wantLow = rand() < 0.14 * L.dodge ? 0.5 : 0; if (rand() > L.dodge) strafe = 0; }
      const yaw = yawTo(foe.x, foe.z), back = dist(foe) < RANGE[gun.w.id][0] ? -0.7 : 0; wx = Math.cos(yaw) * strafe - Math.sin(yaw) * back; wz = -Math.sin(yaw) * strafe - Math.cos(yaw) * back;
    }
    wantLow = Math.max(0, wantLow - dt);
    ice = wx || wz ? env.barriers().find((b) => { const d = dist(b); return barrierUp(b) && d < 1.9 && Math.abs(b.y - p.y) < 2 && ((b.x - p.x) * wx + (b.z - p.z) * wz) / (d || 1) > 0.75; }) : null;
    // 조준: 목표를 따라가되 흔들리는 오차가 있다. 막 발견했거나 상대가 빠르면 더 크게 빗나간다
    if (alive && match.ph !== 'prep') {
      let ty = null, tp = 0;
      const step = Math.sqrt(dt) * 2 * L.err; noise.x += -noise.x * 2 * dt + (rand() + rand() + rand() - 1.5) * 2 * step; noise.y += -noise.y * 3 * dt + (rand() + rand() + rand() - 1.5) * 1.4 * step;
      if (ice && !visible) { ty = yawTo(ice.x, ice.z); tp = Math.atan2(ice.y + 1.3 - eyeY(p), Math.max(0.6, dist(ice))); }
      else if (climb) ty = Math.abs(wx) > Math.abs(wz) ? Math.atan2(-Math.sign(wx), 0) : Math.atan2(0, -Math.sign(wz));
      else if (visible) {
        if (rand() < dt * 1.2) noise.head = rand() < L.head;
        const d = Math.max(0.5, dist(foe)), k = 1 + 1.6 * Math.max(0, 1 - seen / 0.9) + Math.min(1, Math.hypot(foe.vx, foe.vz) / 9) * 0.6 + gas * 2 + (blind > 0 ? 3 : 0), far = Math.min(1.6, 5 / d + 0.55), y = foe.y + foe.h * (noise.head ? 0.92 : 0.66);
        ty = yawTo(foe.x + foe.vx * 0.05, foe.z + foe.vz * 0.05) + noise.x * k * far; tp = Math.atan2(y - eyeY(p), d) + noise.y * k * far * 0.7;
      } else if (mem && now - mem.t < 2.5) { ty = yawTo(mem.x, mem.z); tp = Math.atan2(mem.y + 1.2 - eyeY(p), Math.max(2, dist(mem))); }
      else if (wx || wz) ty = Math.atan2(-wx, -wz);
      if (ty !== null && !(skill.kind === 'dash' && skill.phase)) { const diff = wrap(ty - p.yaw), max = L.turn * (climb ? 2 : 1) * dt; p.yaw += Math.max(-max, Math.min(max, diff * Math.min(1, dt * 14))); p.pitch += Math.max(-max, Math.min(max, (tp - p.pitch) * Math.min(1, dt * 14))); }
    }
    const aiming = alive && attack(dt) && visible && !next;
    const s = stepSkill(skill, p, dt, (cut && skill.kind === 'wire') || exposed || !alive); cut = exposed = false; if (s.event === 'go') release(); if (v.ice > 0 && !coated(skill)) v.ice = 0;
    if (skill.kind === 'dash' && skill.phase === 'go' && !skill.bumped && foe && dist(foe) < 1.15 && Math.abs(foe.y - p.y) < 1.5) { skill.bumped = true; rs.skillHits++; say({ t: 'x', k: 'bump', life: foe.life }); }
    if (skill.kind === 'dash' && s.event === 'go') v.shield = Math.max(v.shield, Math.min(V.shield, v.shield + SKILLS.dash.shield));
    const cos = Math.cos(p.yaw), sin = Math.sin(p.yaw); let fwd = -wx * sin - wz * cos, sd = wx * cos - wz * sin; if (climb && fwd < 0.6) { fwd *= 0.3; sd *= 0.3; }
    hop -= dt; const jump = hop > -dt && hop <= 0, slide = alive && on && next && !visible && p.grounded && path.length > 5 && rand() < dt * 0.25 && inj.leg === 0; if (slide) wantLow = 0.6;
    stepPlayer(p, { fwd: alive ? fwd * pace : 0, side: alive ? sd * pace : 0, jump: alive && jump, low: !alive || wantLow > 0, lowPress: slide, aim: aiming || !!bag.using, auto: true, noSlide: inj.leg > 0,
      scale: gun.w.move * s.scale * Math.min(snared > 0 ? HOOKED : slowed > 0 ? SLOWED : 1, cold.t > 0 ? cold.k : 1) * (1 - 0.35 * gas) * (inj.leg > 0 ? INJURY.leg.slow : 1), force: yank ? [yank.dir[0] * SKILLS.hook.pull, null, yank.dir[1] * SKILLS.hook.pull] : s.force, rope: s.rope }, solids, dt);
    if (alive) {
      const done = stepBag(bag, v, dt); if (done) { rs.healed += ITEMS[done].amount; if (done === 'bandage') Object.assign(inj, createInjury()); }
      bag.mid = v.shield >= V.shield ? RULES.carry : 0; bag.ammo = guns.every((g) => g.reserve >= g.w.reserve) ? RULES.carry : 0;
      const near = on && nearItem({ list: env.items() }, bag, p); if (near && now - (asked.get(near.id) ?? -9) > 1) { asked.set(near.id, now); say({ t: 'p', id: near.id }); }
    }
    if ((send -= dt) <= 0) { send += 1 / 30; say(packState(++seq, now * 1000, p, v, life, 0, true, bag.using, gun.w.id, { hero, round, again: true, phase: skill.phase, anchor: skill.anchor, loading: gun.reloading > 0 ? (gun.tactical ? 2 : 1) : 0, hurt: (inj.arm > 0 ? 1 : 0) | (inj.leg > 0 ? 2 : 0) })); }
  }
  return { receive, step, pop, hero, level, p, v, bag, get gun() { return gun; }, get rs() { return rs; }, get goal() { return goal; }, get visible() { return visible; }, get path() { return path; }, get pick() { return pick; }, skill, inj, nav };
}
