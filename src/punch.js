// 맨손 공격 동작. 오른손 뻗기, 왼손 휘두르기, 오른손 올려치기를 차례로 잇는다. 위치는 화면 기준(오른쪽 +x, 앞 -z).
const GUARD = [[0.19, -0.2, -0.36], [-0.15, -0.16, -0.43]];       // 쉬는 자세: 오른손, 왼손
// at: [시간 비율, 때리는 손의 자리], cam: 화면이 따라 흔들리는 정도 [위아래, 좌우, 기울기]
const MOVES = [
  { hand: 0, wind: [0.34, -0.17, -0.12], hit: [0.0, -0.045, -0.72], after: [-0.08, -0.12, -0.5], back: [-0.24, -0.24, -0.3], cam: [-0.02, 0.045, 0.05], load: [0.01, -0.03, -0.035] },
  { hand: 1, wind: [-0.46, -0.08, -0.22], hit: [0.05, -0.05, -0.6], after: [0.3, -0.12, -0.42], back: [0.26, -0.24, -0.28], cam: [-0.01, -0.07, -0.085], load: [0, 0.04, 0.05] },
  { hand: 0, wind: [0.24, -0.5, -0.16], hit: [0.02, -0.01, -0.56], after: [-0.03, 0.17, -0.42], back: [-0.22, -0.25, -0.32], cam: [0.075, 0.02, 0.03], load: [-0.05, -0.015, -0.03] },
];
// 손바닥 방향. 쉴 때는 서로 마주 보고, 때리는 순간 주먹마다 다르게 비튼다
const PALMS = [[-0.8, -0.5, 0.35], [0.8, -0.5, 0.35]], TURN = [[0, -1, 0.1], [0.35, -0.8, 0.5], [-0.15, 0.25, 1]];
export const PUNCH = { end: 0.56, kinds: MOVES.length };
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k), out = (k) => 1 - (1 - k) ** 3, soft = (k) => k * k * (3 - 2 * k);
// n번째 주먹을 시작한 지 t초. windup초에 맞는다. hit: 맞힌 정도(화면이 더 크게 흔들린다)
export function punchPose(n, t, windup, hit = 0) {
  const m = MOVES[n % MOVES.length], rest = GUARD[m.hand], other = GUARD[1 - m.hand], a = windup * 0.5, b = windup, c = windup + 0.09 + hit * 0.05, e = PUNCH.end;
  if (t >= e) return { hands: GUARD, palms: PALMS, cam: [0, 0, 0], drive: 0, twist: 0, hand: m.hand };
  let fist, guard, cam, drive;
  if (t < a) { const k = out(t / a); fist = mix(rest, m.wind, k); guard = mix(other, other, 0); cam = m.load.map((v) => v * k); drive = -0.35 * k; }
  else if (t < b) { const k = ((t - a) / (b - a)) ** 1.6; fist = mix(m.wind, m.hit, k); guard = mix(other, m.back, k); cam = mix(m.load, m.cam, k); drive = -0.35 + 1.35 * k; }
  else if (t < c) { const k = soft((t - b) / (c - b)) * (hit ? 0.35 : 1); fist = mix(m.hit, m.after, k); guard = m.back; cam = m.cam.map((v) => v * (1 + hit * 0.7)); drive = 1; }
  else { const k = soft((t - c) / (e - c)); fist = mix(mix(m.hit, m.after, hit ? 0.35 : 1), rest, k); guard = mix(m.back, other, k); cam = m.cam.map((v) => v * (1 + hit * 0.7) * (1 - k)); drive = 1 - k; }
  const hands = m.hand ? [guard, fist] : [fist, guard];
  const palms = PALMS.map((q, i) => (i === m.hand ? mix(q, TURN[n % MOVES.length], Math.max(0, drive)) : q));
  return { hands, palms, cam, drive, twist: drive * (m.hand ? -1 : 1), hand: m.hand };
}
