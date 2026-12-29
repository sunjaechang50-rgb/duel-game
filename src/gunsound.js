// 총소리를 물리에 가깝게 계산해 만든다. 녹음 파일 없이, 발사 순간의 압력파, 초음속 균열음, 몸체 울림, 기계 소리, 주변 메아리를 겹친다.
// low 낮은 울림(Hz), blast 압력파 길이(초), crack 초음속 균열음, body 폭음 길이, bright 밝기(Hz), tail 메아리 길이, mech 기계 소리
export const VOICE = {
  ar: { low: 92, blast: 0.0011, crack: 0.75, body: 0.085, bright: 6800, tail: 0.5, tailGain: 0.2, mech: 0.3, drive: 3.2, gain: 0.8 },
  smg: { low: 135, blast: 0.0008, crack: 0.25, body: 0.055, bright: 7600, tail: 0.3, tailGain: 0.13, mech: 0.4, drive: 2.8, gain: 0.66 },
  lmg: { low: 74, blast: 0.0014, crack: 0.7, body: 0.11, bright: 5600, tail: 0.6, tailGain: 0.22, mech: 0.38, drive: 3.6, gain: 0.86 },
  sniper: { low: 46, blast: 0.0024, crack: 1, body: 0.21, bright: 5200, tail: 1.5, tailGain: 0.36, mech: 0.1, drive: 4.6, gain: 1 },
  dmr: { low: 64, blast: 0.0017, crack: 0.95, body: 0.13, bright: 6200, tail: 0.95, tailGain: 0.28, mech: 0.3, drive: 4, gain: 0.92 },
  shotgun: { low: 52, blast: 0.0028, crack: 0.1, body: 0.19, bright: 3600, tail: 0.8, tailGain: 0.28, mech: 0.12, drive: 4.4, gain: 1 },
  pistol: { low: 150, blast: 0.0009, crack: 0.2, body: 0.065, bright: 7000, tail: 0.36, tailGain: 0.16, mech: 0.32, drive: 3, gain: 0.7 },
  revolver: { low: 82, blast: 0.0018, crack: 0.65, body: 0.14, bright: 5400, tail: 0.75, tailGain: 0.26, mech: 0.08, drive: 4.2, gain: 0.92 },
};
const TAU = Math.PI * 2, clamp1 = (v) => Math.max(-1, Math.min(1, v));
const lp = (hz, sr) => 1 - Math.exp((-TAU * hz) / sr);
// 쇠가 부딪히는 소리: 서로 배수가 아닌 여러 음이 빠르게 사그라진다
function metal(out, sr, at, gain, base, decay, rand) {
  const parts = [1, 1.47, 2.09, 2.76, 3.9].map((m) => [base * m * (0.97 + rand() * 0.06), 1 / m, rand() * TAU]), n = Math.min(out.length, Math.floor((at + decay * 5) * sr));
  let f = 0; const k = lp(base * 2.2, sr);
  for (let i = Math.floor(at * sr); i < n; i++) {
    const t = i / sr - at; let v = 0; for (const [hz, a, ph] of parts) v += Math.sin(TAU * hz * t + ph) * a * Math.exp(-t / (decay * (0.35 + a * 0.65)));
    const w = rand() * 2 - 1; f += (w - f) * k; out[i] += gain * (v * 0.24 + (w - f) * 0.75 * Math.exp(-t / 0.0045));
  }
}
export function renderShot(id, sr, rand = Math.random) {
  const v = VOICE[id], out = new Float32Array(Math.ceil((v.tail * 1.5 + 0.25) * sr)), dry = new Float32Array(Math.ceil((v.body * 7 + 0.02) * sr));
  let a = 0, b = 0, c = 0, ph = 0; const wob = 0.95 + rand() * 0.1;
  for (let i = 0; i < dry.length; i++) {
    const t = i / sr, w = rand() * 2 - 1;
    const wave = t < v.blast * 9 ? (1 - t / v.blast) * Math.exp(-t / v.blast) : 0;                                     // 총구의 압력파
    const hz = 420 + (v.bright - 420) * Math.exp(-t / (v.body * 0.42)); a += (w - a) * lp(hz, sr); b += (a - b) * lp(hz * 1.4, sr);      // 높은 소리부터 사라지는 폭음
    c += (b - c) * lp(110, sr); const roar = (b - c * 0.7) * (0.9 * Math.exp(-t / (v.body * 0.32)) + 0.42 * Math.exp(-t / v.body));
    ph += (TAU * v.low * wob * (1 + 1.5 * Math.exp(-t / 0.014))) / sr; const thump = Math.sin(ph) * Math.exp(-t / (v.body * 0.38)) * 0.5;          // 가슴을 치는 낮은 울림
    const snap = t < 0.0032 ? v.crack * (1 - t / 0.0008) * Math.exp(-t / 0.0005) * 0.9 : 0;
    dry[i] = Math.tanh((wave * 1.25 + roar * 2.3 + thump + snap) * v.drive * 0.62);
  }
  for (let i = 0; i < dry.length; i++) out[i] += dry[i];
  // 땅과 벽에서 돌아오는 소리, 그 뒤에 넓게 퍼지는 메아리
  for (const [at, g, hz] of [[0.011, 0.34, 3200], [0.027, 0.26, 2200], [0.049, 0.2, 1600], [0.083, 0.15, 1200], [0.131, 0.11, 900]]) { const o = Math.floor(at * (0.92 + rand() * 0.16) * sr), k = lp(hz, sr); let f = 0; for (let i = 0; i < dry.length && i + o < out.length; i++) { f += (dry[i] - f) * k; out[i + o] += f * g * (0.6 + v.tailGain * 1.6); } }
  let p = 0, q = 0; for (let i = 0; i < out.length; i++) { const t = i / sr, hz = 260 + 2100 * Math.exp(-t / (v.tail * 0.3)); p += (rand() * 2 - 1 - p) * lp(hz, sr); q += (p - q) * lp(70, sr); out[i] += (p - q) * v.tailGain * 5 * (1 - Math.exp(-t / 0.02)) * Math.exp(-t / (v.tail * 0.42)); }
  if (v.mech) { metal(out, sr, 0.022, v.mech * 0.32, 2100, 0.012, rand); metal(out, sr, 0.05, v.mech * 0.26, 1500, 0.014, rand); }
  return finish(out, v.gain, sr);
}
// 녹음한 총성에서 총마다 다른 소리를 만든다: [녹음, 재생 속도(낮을수록 묵직하다), 길이(초), 계산한 낮은 울림을 섞는 양]
export const TAKE = {
  ar: ['rifle', 1, 0.6, 0.1], smg: ['pistol', 1.1, 0.4, 0.1], lmg: ['rifle', 0.9, 0.62, 0.2], dmr: ['rifle', 0.84, 1.2, 0.2], sniper: ['rifle', 0.68, 1.9, 0.45],
  shotgun: ['rifle', 0.6, 1.2, 0.55], pistol: ['pistol', 1, 0.7, 0], revolver: ['pistol', 0.72, 0.95, 0.35],
};
export function renderTake(id, clip, sr, rand = Math.random) {
  const [, speed, len, low] = TAKE[id], rate = speed * (0.985 + rand() * 0.03), out = new Float32Array(Math.floor(Math.min(len, clip.length / sr / rate) * sr)), under = low ? renderShot(id, sr, rand) : null;
  let f = 0; const k = lp(420, sr), fade = 0.45 * out.length;
  for (let i = 0; i < out.length; i++) {
    const at = i * rate, n = Math.floor(at), a = clip[n] || 0, v = a + ((clip[n + 1] || 0) - a) * (at - n);
    if (under) f += ((under[i] || 0) - f) * k;
    out[i] = (v + f * low * 1.8) * Math.min(1, (out.length - i) / fade) ** 1.5;
  }
  return finish(out, VOICE[id].gain * 0.95, sr);
}
// 녹음 앞의 빈 부분을 잘라 내고 크기를 맞춘다
export function trimClip(d) { let top = 0; for (const x of d) top = Math.max(top, Math.abs(x)); let i = 0; while (i < d.length && Math.abs(d[i]) < top * 0.04) i++; return Float32Array.from(d.subarray(Math.max(0, i - 40)), (x) => x / (top || 1)); }
function finish(out, gain, sr) {
  let top = 0; for (const x of out) top = Math.max(top, Math.abs(x)); const fade = Math.floor(0.03 * sr);
  for (let i = 0; i < out.length; i++) out[i] = clamp1((out[i] / (top || 1)) * gain) * Math.min(1, (out.length - i) / fade);
  return out;
}
// 노리쇠, 탄창 같은 기계 소리: [시각, 크기, 높이, 울림] 여러 번과 미끄러지는 소리 [시작, 길이, 크기, 높이]
const CLICKS = {
  out: { len: 0.24, hit: [[0, 0.5, 1500, 0.01], [0.05, 0.3, 900, 0.014]], rub: [[0.03, 0.14, 0.3, 1700]] },
  in: { len: 0.24, hit: [[0.05, 0.9, 720, 0.02], [0.062, 0.5, 1650, 0.012]], rub: [[0, 0.05, 0.25, 1500]] },
  bolt: { len: 0.3, hit: [[0.01, 0.4, 2100, 0.01], [0.13, 0.95, 1150, 0.018], [0.142, 0.5, 2500, 0.012]], rub: [[0.02, 0.09, 0.3, 2400]] },
  lid: { len: 0.24, hit: [[0, 0.75, 620, 0.026], [0.03, 0.35, 1350, 0.014]], rub: [] },
  belt: { len: 0.36, hit: [0, 0.05, 0.1, 0.16, 0.21, 0.27].map((t, i) => [t, 0.35 + (i % 2) * 0.12, 2900 + (i * 371) % 700, 0.008]), rub: [[0, 0.3, 0.16, 3200]] },
  cases: { len: 0.6, hit: [0.02, 0.08, 0.12, 0.19, 0.27, 0.33, 0.42].map((t, i) => [t, 0.5 - i * 0.05, 3300 + (i * 531) % 1500, 0.03]), rub: [] },
  shell: { len: 0.18, hit: [[0.05, 0.7, 980, 0.012], [0.075, 0.45, 2000, 0.01]], rub: [[0, 0.07, 0.32, 1300]] },
  // 쏜 뒤 다음 발을 준비하는 소리
  boltUp: { len: 0.14, hit: [[0, 0.8, 1750, 0.013], [0.022, 0.35, 2600, 0.009]], rub: [] },
  boltBack: { len: 0.24, hit: [[0.12, 0.9, 1050, 0.02]], rub: [[0, 0.12, 0.45, 2100]] },
  boltShut: { len: 0.3, hit: [[0.1, 0.95, 1250, 0.02], [0.17, 1, 1900, 0.022]], rub: [[0, 0.1, 0.45, 2500]] },
  slam: { len: 0.14, hit: [[0, 0.9, 1350, 0.014], [0.012, 0.6, 2400, 0.012]], rub: [] },
  ready: { len: 0.12, hit: [[0, 1, 2650, 0.016], [0.004, 0.5, 4200, 0.01]], rub: [] },
  pumpBack: { len: 0.2, hit: [[0.07, 0.95, 700, 0.022], [0.08, 0.5, 1500, 0.014]], rub: [[0, 0.08, 0.4, 1200]] },
  pumpFwd: { len: 0.2, hit: [[0.07, 1, 860, 0.022], [0.082, 0.65, 1900, 0.014]], rub: [[0, 0.08, 0.4, 1500]] },
  cock: { len: 0.14, hit: [[0, 0.5, 1900, 0.01], [0.045, 0.9, 1450, 0.014]], rub: [] },
};
export const isClick = (k) => Object.hasOwn(CLICKS, k);
export function renderClick(kind, sr, rand = Math.random) {
  const c = CLICKS[kind], out = new Float32Array(Math.ceil((c.len + 0.06) * sr));
  for (const [at, g, hz, decay] of c.hit) metal(out, sr, at, g, hz, decay, rand);
  for (const [at, len, g, hz] of c.rub) rub(out, sr, at, len, g, hz, 0.5, rand);
  return finish(out, 0.75, sr);
}
// 천이나 쇠가 스치는 소리. grain이 클수록 거칠게 걸리는 느낌이 난다
function rub(out, sr, at, len, gain, hz, grain, rand) {
  let a = 0, b = 0, g = 0.5, to = 0.5, next = 0; const o = Math.floor(at * sr), n = Math.floor(len * sr), hi = lp(hz * 1.7, sr), lo = lp(hz * 0.45, sr);
  for (let i = 0; i < n && i + o < out.length; i++) {
    if (i >= next) { to = 1 - grain + grain * rand() ** 1.6 * 2; next = i + sr * (0.003 + rand() * 0.011); } g += (to - g) * 0.012;
    a += (rand() * 2 - 1 - a) * hi; b += (a - b) * lo; out[i + o] += (a - b) * g * gain * 2.4 * Math.sin((i / n) * Math.PI) ** 0.7;
  }
}
// 붕대를 한 바퀴 감는 소리: 천이 풀리며 스치고, 팔에 닿아 팽팽하게 당겨진다
export function renderWrap(sr, rand = Math.random) {
  const out = new Float32Array(Math.ceil(0.62 * sr)), v = 0.9 + rand() * 0.25;
  rub(out, sr, 0, 0.3, 0.8, 1500 * v, 0.75, rand); rub(out, sr, 0.05, 0.24, 0.35, 3600 * v, 0.9, rand);                 // 풀리는 천
  rub(out, sr, 0.27, 0.13, 0.55, 520 * v, 0.35, rand); rub(out, sr, 0.36, 0.2, 0.75, 2300 * v, 0.95, rand);               // 감아 붙이고 당기기
  return finish(out, 0.62, sr);
}
// 마지막에 천을 찢고 눌러 고정하는 소리
export function renderTear(sr, rand = Math.random) {
  const out = new Float32Array(Math.ceil(0.62 * sr));
  rub(out, sr, 0, 0.22, 1, 3000, 1, rand); rub(out, sr, 0.02, 0.2, 0.7, 5200, 1, rand); for (const t of [0.33, 0.47]) { rub(out, sr, t, 0.09, 1, 330, 0.2, rand); rub(out, sr, t, 0.06, 0.3, 1500, 0.4, rand); }
  return finish(out, 0.7, sr);
}
