// AI가 맵에서 길을 찾는 지도. 1m 간격으로 설 수 있는 자리를 모두 찾아 걷기, 오르기, 뛰어내리기로 잇는다.
import { P, RING_TOP, blocked } from './physics.js';

const S = P.stand, HALF = P.half;
export function createNav(world) {
  const { solids } = world, nodes = [], at = new Map(), key = (i, j) => i * 1000 + j, R = world.ring || 0;
  const span = Math.ceil(world.reach) + 1, inside = (x, z) => { const r = Math.hypot(x, z); return !R || r < R - 0.6 || (r > R - 0.2 && r < solids.rim - 0.6); };
  const open = (x, y, z) => !blocked(solids, x, y + 0.02, z, S);
  for (let i = -span; i <= span; i++) for (let j = -span; j <= span; j++) {
    if (!inside(i, j)) continue;
    const tops = new Set();
    for (const s of solids) if (i + HALF > s.min[0] && i - HALF < s.max[0] && j + HALF > s.min[2] && j - HALF < s.max[2] && s.max[1] < 7) tops.add(Math.round(s.max[1] * 100) / 100);
    if (R && Math.hypot(i, j) > R - 0.4) { tops.clear(); tops.add(RING_TOP); }
    for (const y of tops) if (open(i, y, j)) { const n = { id: nodes.length, x: i, y, z: j, to: [] }; nodes.push(n); (at.get(key(i, j)) || at.set(key(i, j), []).get(key(i, j))).push(n); }
  }
  // 계단처럼 조금씩 오르내리며 걸어갈 수 있는지 따라가 본다
  const walk = (a, b) => {
    if (a.y === b.y) { for (const k of [0.25, 0.5, 0.75]) { const x = a.x + (b.x - a.x) * k, z = a.z + (b.z - a.z) * k; if (!open(x, a.y, z) || !blocked(solids, x, a.y - 0.1, z, 0.5)) return false; } return true; }
    if (Math.abs(a.y - b.y) > 1) return false;
    let y = a.y;
    for (let k = 1; k <= 8; k++) {
      const x = a.x + ((b.x - a.x) * k) / 8, z = a.z + ((b.z - a.z) * k) / 8; let up = 0;
      while (!open(x, y + up, z)) { up += 0.05; if (up > P.step) return false; }
      y += up; if (!up) for (let d = 0; d < 10 && open(x, y - 0.05, z); d++) y -= 0.05;
    }
    return Math.abs(y - b.y) < 0.12;
  };
  for (const a of nodes) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const flat = dx && dz ? 1.414 : 1;
    for (const b of at.get(key(a.x + dx, a.z + dz)) || []) {
      const dy = b.y - a.y;
      if (walk(a, b)) { a.to.push({ b, cost: flat, kind: 'walk' }); continue; }
      if (dx && dz) continue;
      const top = Math.max(a.y, b.y), low = dy > 0 ? a : b;
      if (!open(a.x + dx / 2, top, a.z + dz / 2)) continue;
      let clear = true; for (let y = low.y + 0.9; y < top; y += 0.9) if (!open(low.x, y, low.z)) clear = false;
      if (!clear || !open(low.x, top, low.z)) continue;
      if (dy > 0.3 && dy <= 3.35) a.to.push({ b, cost: flat + 1.5 + dy * 1.3, kind: 'climb' });
      else if (dy < -0.3 && dy > -7) a.to.push({ b, cost: flat + 0.6, kind: 'drop' });
    }
  }
  // 외딴 자리(올라갈 수 없는 지붕 등)는 목적지로 고르지 않는다
  const seen = new Set(), start = nearest(world.spawns[0]), queue = [start];
  seen.add(start.id); while (queue.length) for (const e of queue.pop().to) if (!seen.has(e.b.id)) { seen.add(e.b.id); queue.push(e.b); }
  const reachable = nodes.filter((n) => seen.has(n.id));

  function nearest(p, ok = null) {
    let best = null, bd = Infinity; const i = Math.round(p.x), j = Math.round(p.z);
    for (let r = 0; r <= 6 && !best; r++) for (let a = -r - 1; a <= r + 1; a++) for (let b = -r - 1; b <= r + 1; b++) for (const n of at.get(key(i + a, j + b)) || []) {
      const d = (n.x - p.x) ** 2 + (n.z - p.z) ** 2 + (n.y - p.y) ** 2 * 6; if (d < bd && (!ok || ok.has(n.id))) { bd = d; best = n; }
    }
    return best;
  }
  function path(from, to) {
    const a = nearest(from), b = nearest(to, seen); if (!a || !b) return null; if (a === b) return [];
    const g = new Float64Array(nodes.length).fill(Infinity), by = new Array(nodes.length), done = new Uint8Array(nodes.length), h = (n) => Math.hypot(n.x - b.x, n.z - b.z), heap = [[h(a), a]]; g[a.id] = 0;
    const push = (q) => { let i = heap.push(q) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const t = heap[0], e = heap.pop(); if (heap.length) { heap[0] = e; for (let i = 0; ;) { let c = i * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break; [heap[c], heap[i]] = [heap[i], heap[c]]; i = c; } } return t; };
    while (heap.length) {
      const [, n] = pop(); if (done[n.id]) continue; done[n.id] = 1;
      if (n === b) { const out = []; for (let q = b; q !== a; q = by[q.id].a) out.unshift({ x: q.x, y: q.y, z: q.z, kind: by[q.id].kind }); return out; }
      for (const e of n.to) { const c = g[n.id] + e.cost; if (c < g[e.b.id]) { g[e.b.id] = c; by[e.b.id] = { a: n, kind: e.kind }; push([c + h(e.b), e.b]); } }
    }
    return null;
  }
  return { nodes: reachable, nearest: (p) => nearest(p, seen), path };
}
