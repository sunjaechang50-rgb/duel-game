// 라운드 진행. 방장이 계산하고 손님은 받은 값을 보여 준다.
export const M = { prep: 8, end: 6, win: 3, swaps: 1, settle: 0.35,
  hold: 40, near: 80, small: 7, tick: 0.5, damage: 5,                 // 구역: hold초부터 좁아져 near초에 반지름 small이 된다
  cap: 85, end0: 115, point: 4, capTime: 8,                           // 점령전: cap초부터 맵 정중앙의 반지름 point 안에 혼자 capTime초 있으면 이긴다. end0초에 더 오래 지킨 쪽이 이긴다
  lead: 1, over: 145, tiePrep: 4,                                     // 추가 시간: lead초를 앞서면 이긴다. over초에는 체력으로 가린다. 동시에 쓰러지면 tiePrep초 뒤 바로 점령전
  core: 25, coreAgain: 35 };                                          // 중앙 강화 셀이 나오는 시간

export const createMatch = () => ({ ph: 'wait', t: 0, round: 0, score: [0, 0], el: 0, winner: null, settle: 0, q: 0, cap: [0, 0], inside: 0, tie: false, by: null });
// inside: 점령 구역 안에 있는 사람(1 방장, 2 손님, 3 둘 다)
export const holder = (m) => (m.inside === 1 ? 0 : m.inside === 2 ? 1 : -1);
export const contested = (m) => m.inside === 3;
export const inPoint = (p) => Math.hypot(p.x, p.z) < M.point;

// ready, dead, again, at(자리), life(체력과 보호막의 합): [방장, 손님]. 단계가 바뀌면 새 단계의 이름을 돌려준다.
export function stepMatch(m, dt, { ready, dead, again, at = null, life = [0, 0] }) {
  const go = (ph, t = 0) => { m.ph = ph; m.t = t; m.settle = 0; m.q++; return ph; };
  if (m.ph === 'wait') { if (!ready[0] || !ready[1]) return null; m.round = 1; m.el = 0; return go('prep', M.prep); }
  if (m.ph === 'over') { if (!again[0] || !again[1]) return null; m.score = [0, 0]; m.round++; m.el = 0; m.winner = null; m.tie = false; m.cap = [0, 0]; m.inside = 0; return go('prep', M.prep); }
  if (m.ph === 'fight') {
    m.el += dt;
    const win = (i, by) => { m.winner = i; m.by = by; m.score[i]++; return go('end', M.end); };
    if (!dead[0] && !dead[1]) {
      if (m.el < M.cap || !at) return null;
      m.inside = (inPoint(at[0]) ? 1 : 0) + (inPoint(at[1]) ? 2 : 0);
      const h = holder(m), gap = m.cap[0] - m.cap[1];
      if (h >= 0) { m.cap[h] += dt; if (m.cap[h] >= M.capTime) return win(h, 'cap'); }
      if (m.el >= M.end0 && Math.abs(gap) >= (m.el - dt < M.end0 ? 0.05 : M.lead)) return win(gap > 0 ? 0 : 1, 'time');
      if (m.el >= M.over && (gap || life[0] !== life[1])) return win((gap || life[0] - life[1]) > 0 ? 0 : 1, gap ? 'time' : 'life');
      return null;
    }
    m.settle += dt;                                              // 거의 동시에 쓰러졌는지 잠깐 기다려 본다
    if (m.settle < M.settle) return null;
    m.winner = dead[0] && dead[1] ? -1 : dead[0] ? 1 : 0; m.by = null;        // -1은 동시에 쓰러짐. 둘 다 되살아나 점령전으로 승부를 낸다
    if (m.winner >= 0) m.score[m.winner]++;
    return go('end', M.end);
  }
  m.t -= dt;
  if (m.t > 0) return null;
  if (m.ph === 'prep') { m.el = m.tie ? M.cap : 0; return go('fight'); }
  if (Math.max(...m.score) >= M.win) return go('over');
  m.tie = m.winner === -1; m.round++; m.el = 0; m.winner = m.by = null; m.cap = [0, 0]; m.inside = 0;
  return go('prep', m.tie ? M.tiePrep : M.prep);
}

export function zoneRadius(el, full) {
  if (el <= M.hold) return full;
  if (el <= M.near) return full + (M.small - full) * ((el - M.hold) / (M.near - M.hold));
  return el <= M.end0 ? M.small : Math.max(M.point, M.small - (el - M.end0) * 0.4);      // 추가 시간에는 점령 구역까지 좁아진다
}

// 동시에 쓰러진 뒤의 점령전은 시작 자리에서 바로 열리므로, 달려올 시간 6초 동안은 구역 밖에서도 다치지 않는다
export const outside = (m, p, full) => Math.hypot(p.x, p.z) > zoneRadius(m.el, full) && !(m.tie && m.el < M.cap + 6);
export const packMatch = (m) => ({ t: 'm', ph: m.ph, r: m.round, s: m.score, tl: Math.round(m.t * 100) / 100, el: Math.round(m.el * 100) / 100, w: m.winner, q: m.q,
  c: m.cap.map((v) => Math.round(v * 100) / 100), i: m.inside, x: m.tie ? 1 : 0, b: m.by });
// 손님이 받은 값. 순서가 뒤바뀐 옛 소식은 버린다. 단계가 바뀌었으면 true
export function receiveMatch(m, d) {
  if (!['wait', 'prep', 'fight', 'end', 'over'].includes(d.ph) || !Number.isInteger(d.q) || d.q < m.q || !Number.isInteger(d.r)) return false;
  if (!Array.isArray(d.s) || d.s.length !== 2 || !d.s.every((v) => Number.isInteger(v) && v >= 0 && v <= M.win) || ![d.tl, d.el].every((v) => Number.isFinite(v) && v >= 0 && v < 1e5)) return false;
  const fresh = d.q > m.q;
  // 같은 단계 안에서는 시간이 어긋났을 때만 맞춘다
  if (fresh || Math.abs(m.t - d.tl) > 0.4) m.t = d.tl;
  if (fresh || Math.abs(m.el - d.el) > 0.4) m.el = d.el;
  m.cap = Array.isArray(d.c) && d.c.length === 2 && d.c.every((v) => Number.isFinite(v) && v >= 0 && v <= M.capTime + 1) ? [...d.c] : [0, 0];
  m.inside = [0, 1, 2, 3].includes(d.i) ? d.i : 0; m.tie = d.x === 1; m.by = ['cap', 'time', 'life'].includes(d.b) ? d.b : null;
  Object.assign(m, { ph: d.ph, round: d.r, score: [...d.s], winner: [-1, 0, 1].includes(d.w) ? d.w : null, q: d.q });
  return fresh;
}
