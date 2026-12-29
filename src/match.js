// 라운드 진행. 방장이 계산하고 손님은 받은 값을 보여 준다.
export const M = { prep: 8, end: 6, win: 5, settle: 0.35,
  hold: 40, near: 80, last: 115, small: 6, tick: 0.5, damage: 5,      // 구역: hold초부터 좁아져 near초에 반지름 small, last초에 사라진다
  core: 25, coreAgain: 35 };                                          // 중앙 강화 셀이 나오는 시간

export const createMatch = () => ({ ph: 'wait', t: 0, round: 0, score: [0, 0], el: 0, winner: null, settle: 0, q: 0 });

// ready, dead, again: [방장, 손님]. 단계가 바뀌면 새 단계의 이름을 돌려준다.
export function stepMatch(m, dt, { ready, dead, again }) {
  const go = (ph, t = 0) => { m.ph = ph; m.t = t; m.settle = 0; m.q++; return ph; };
  if (m.ph === 'wait') { if (!ready[0] || !ready[1]) return null; m.round = 1; m.el = 0; return go('prep', M.prep); }
  if (m.ph === 'over') { if (!again[0] || !again[1]) return null; m.score = [0, 0]; m.round++; m.el = 0; m.winner = null; return go('prep', M.prep); }
  if (m.ph === 'fight') {
    m.el += dt;
    if (!dead[0] && !dead[1]) return null;
    m.settle += dt;                                              // 거의 동시에 쓰러졌는지 잠깐 기다려 본다
    if (m.settle < M.settle) return null;
    m.winner = dead[0] && dead[1] ? -1 : dead[0] ? 1 : 0;        // -1은 무승부, 점수 없이 다시 한다
    if (m.winner >= 0) m.score[m.winner]++;
    return go('end', M.end);
  }
  m.t -= dt;
  if (m.t > 0) return null;
  if (m.ph === 'prep') { m.el = 0; return go('fight'); }
  if (Math.max(...m.score) >= M.win) return go('over');
  m.round++; m.el = 0; m.winner = null;
  return go('prep', M.prep);
}

export function zoneRadius(el, full) {
  if (el <= M.hold) return full;
  if (el <= M.near) return full + (M.small - full) * ((el - M.hold) / (M.near - M.hold));
  return Math.max(0, M.small * (1 - (el - M.near) / (M.last - M.near)));
}

export const packMatch = (m) => ({ t: 'm', ph: m.ph, r: m.round, s: m.score, tl: Math.round(m.t * 100) / 100, el: Math.round(m.el * 100) / 100, w: m.winner, q: m.q });
// 손님이 받은 값. 순서가 뒤바뀐 옛 소식은 버린다. 단계가 바뀌었으면 true
export function receiveMatch(m, d) {
  if (!['wait', 'prep', 'fight', 'end', 'over'].includes(d.ph) || !Number.isInteger(d.q) || d.q < m.q || !Number.isInteger(d.r)) return false;
  if (!Array.isArray(d.s) || d.s.length !== 2 || !d.s.every((v) => Number.isInteger(v) && v >= 0 && v <= M.win) || ![d.tl, d.el].every((v) => Number.isFinite(v) && v >= 0 && v < 1e5)) return false;
  const fresh = d.q > m.q;
  // 같은 단계 안에서는 시간이 어긋났을 때만 맞춘다
  if (fresh || Math.abs(m.t - d.tl) > 0.4) m.t = d.tl;
  if (fresh || Math.abs(m.el - d.el) > 0.4) m.el = d.el;
  Object.assign(m, { ph: d.ph, round: d.r, score: [...d.s], winner: [-1, 0, 1].includes(d.w) ? d.w : null, q: d.q });
  return fresh;
}
