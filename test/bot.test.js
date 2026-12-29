import test from 'node:test';
import assert from 'node:assert/strict';
import { MAPS } from '../src/maps.js';
import { createBot } from '../src/bot.js';
import { DT, blocked } from '../src/physics.js';
import { createMatch, packMatch, stepMatch, M } from '../src/match.js';
import { SKILLS, createWall } from '../src/skills.js';
import { THROWS, createThrown, createZone, hasZone, stepThrown } from '../src/throwables.js';
import { createField, stepCore, stepField, takeItem } from '../src/items.js';

// AI 둘이 같은 소식을 주고받으며 한 라운드를 치른다. 화면 없이 규칙만 돌린다.
export function fight(map, heroes, levels, seed, rounds = 1, limit = 125) {
  let s = seed; const rand = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const world = MAPS[map], field = createField(), m = createMatch(), barriers = [], zones = [], thrown = [], tally = { len: [], wins: [0, 0], kinds: {}, stuck: 0 }; world.solids.barriers = barriers;
  const bots = [];
  const say = (i) => (d) => {
    const o = bots[1 - i]; tally.kinds[d.t + (d.k || '')] = (tally.kinds[d.t + (d.k || '')] || 0) + 1;
    if (d.t === 'x' && d.k === 'wall') { barriers.push(...createWall(d.b, world.solids, false)); return; }
    if (d.t === 'b') { const b = barriers.find((q) => q.id === d.id); if (b) b.hp -= d.d; return; }
    if (d.t === 'p') { const kind = takeItem(field, d.id); if (kind) bots[i].receive({ t: 'g', kind }); return; }
    if (d.t === 'n') { thrown.push(createThrown(d.k, d.p, d.a[0], d.a[1], true)); return; }
    o.receive(d);
  };
  for (const i of [0, 1]) bots.push(createBot({ world, hero: heroes[i], level: levels[i], side: i, say: say(i), rand, env: { zones: () => zones, barriers: () => barriers, items: () => field.list } }));
  const start = 1; let el = 0, r = 0, t = 0;
  while (r < rounds && t < rounds * (limit + 20)) {
    t += DT;
    const e = stepMatch(m, DT, { ready: [true, true], dead: bots.map((b) => b.v.hp <= 0), again: [true, true] });
    if (e) { if (e === 'prep') { field.list = []; barriers.length = zones.length = thrown.length = 0; } if (e === 'end') { tally.len.push(m.el); if (m.winner >= 0) tally.wins[m.winner]++; r++; } for (const b of bots) b.receive(packMatch(m)); }
    if (m.ph === 'fight') { stepField(field, world.items, DT, ['mid'], rand); stepCore(field, { x: 0, y: world.core, z: 0 }, M.core, M.coreAgain, DT); }
    for (let i = barriers.length - 1; i >= 0; i--) if ((barriers[i].age += DT) > SKILLS.wall.time || barriers[i].hp <= 0) barriers.splice(i, 1);
    for (let i = thrown.length - 1; i >= 0; i--) if (stepThrown(thrown[i], world.solids, DT)) { const g = thrown.splice(i, 1)[0]; if (hasZone(g.kind)) zones.push(createZone(g, world.solids)); else for (const b of bots) b.pop(g); }
    for (let i = zones.length - 1; i >= 0; i--) if ((zones[i].age += DT) > THROWS[zones[i].kind].time) zones.splice(i, 1);
    for (const b of bots) { b.step(DT); assert(Number.isFinite(b.p.x + b.p.y + b.p.z) && b.p.y > -0.1, `${map} 밖 ${b.p.x},${b.p.y},${b.p.z}`); }
  }
  return { tally, bots, rounds: r };
}
if (!process.env.SIM) {
  for (const [i, id] of Object.keys(MAPS).entries()) test(`${id}: AI끼리 스스로 찾아가 싸워 라운드를 끝낸다`, () => {
    const { tally, rounds, bots } = fight(id, [['swift', 'guard'], ['rush', 'swift'], ['guard', 'rush'], ['swift', 'rush'], ['rush', 'guard']][i], ['normal', 'normal'], 77 + i, 2);
    assert.equal(rounds, 2); assert(tally.kinds.h > 10, JSON.stringify(tally)); assert(bots[0].nav.nodes.length > 300); for (const l of tally.len) assert(l > 3 && l < 125, `${l}`);
  });
}
