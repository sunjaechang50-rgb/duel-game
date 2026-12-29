// 소리 파일 없이 브라우저에서 직접 합성한다. 총과 천 소리는 녹음(sounddata.js)을 다듬어 쓰고, 녹음을 못 읽으면 gunsound.js가 계산한 소리를 쓴다.
import { TAKE, VOICE, isClick, renderClick, renderShot, renderTake, renderTear, renderWrap, trimClip } from './gunsound.js';
import { CLIPS } from './sounddata.js';
let ctx, master, noise, volume = 0.5, out = null;

export function unlock() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = volume;
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp).connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') ctx.resume();
  warm();
}
// 같은 소리도 여러 벌 만들어 번갈아 쓴다. 메뉴에 있는 동안 조금씩 미리 계산한다.
const RATE = 44100, clips = {}, made = new Map();
function takes(name, n, render) {
  let list = made.get(name); if (!list) made.set(name, list = { n, at: 0, bufs: [], render });
  return list;
}
function fill(list) { const d = list.render(), b = ctx.createBuffer(1, d.length, RATE); b.copyToChannel(d, 0); list.bufs.push(b); }
const shotTakes = (id) => takes(`shot-${id}`, 3, () => (clips[TAKE[id][0]] ? renderTake(id, clips[TAKE[id][0]], RATE) : renderShot(id, RATE))), wrapTakes = () => takes('wrap', 4, () => clips.wrap || renderWrap(RATE));
// 녹음을 풀어 clips에 넣는다. 한 번만 하면 된다
async function record() {
  const off = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 1, RATE);
  await Promise.all(Object.entries(CLIPS).map(async ([k, d]) => { try { const b = await off.decodeAudioData(Uint8Array.from(atob(d), (c) => c.charCodeAt(0)).buffer); clips[k] = trimClip(b.getChannelData(0)); } catch { /* 계산한 소리로 대신한다 */ } }));
  for (const k of [...made.keys()]) if (/^(shot-|wrap|tear)/.test(k)) made.delete(k);
}
let warming = false;
async function warm() {
  if (warming) return; warming = true; await record();
  const todo = [...Object.keys(VOICE).map(shotTakes), wrapTakes()];
  const next = () => { const q = todo.find((l) => l.bufs.length < l.n); if (q) { fill(q); setTimeout(next, 30); } }; setTimeout(next, 60);
}
// dist: 멀수록 높은 소리가 먼저 사라진다(m)
function play(list, gain, dist = 0, rate = 1) {
  if (!ctx) return; if (!list.bufs.length) fill(list);
  const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = list.bufs[list.at++ % list.bufs.length]; s.playbackRate.value = rate * (0.98 + Math.random() * 0.04); g.gain.value = gain;
  if (dist > 4) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = Math.max(900, 16000 * Math.exp(-dist / 22)); s.connect(f).connect(g); } else s.connect(g);
  g.connect(out || master); s.start();
}
const click = (kind, gain = 0.5) => play(takes(`click-${kind}`, 2, () => renderClick(kind, RATE)), gain);
export function setVolume(v) { volume = v; if (master) master.gain.value = v; }

function env(gain, dur, at = 0) {
  const g = ctx.createGain(), t = ctx.currentTime + at;
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  g.connect(out || master); return [g, t];
}
function hiss(gain, dur, type, freq, at, to) {
  if (!ctx) return;
  const [g, t] = env(gain, dur, at), s = ctx.createBufferSource(), f = ctx.createBiquadFilter();
  s.buffer = noise; f.type = type; f.frequency.setValueAtTime(freq, t);
  if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
  s.connect(f).connect(g); s.start(t, Math.random() * 0.4, dur);
}
function tone(gain, dur, type, from, to, at) {
  if (!ctx) return;
  const [g, t] = env(gain, dur, at), o = ctx.createOscillator();
  o.type = type; o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(to, t + dur);
  o.connect(g); o.start(t); o.stop(t + dur);
}

// 소리를 왼쪽(-1)이나 오른쪽(1)에서, 크기 vol로 들리게 한다.
export function spatial(pan, vol, play) {
  if (!ctx || vol < 0.01) return;
  out = ctx.createGain(); out.gain.value = vol;
  if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-0.85, Math.min(0.85, pan)); out.connect(p).connect(master); } else out.connect(master);
  try { play(); } finally { out = null; }
}

export const clipState = () => Object.fromEntries(Object.entries(clips).map(([k, v]) => [k, v.length]));

export const sfx = {
  // 회복 소리. 에너지 셀은 점점 높아지는 전기음, 붕대는 한 바퀴씩 감는 소리. k는 진행 정도(0~1)
  heal(kind, k) {
    if (kind === 'bandage') play(wrapTakes(), 0.95, 0, 0.94 + k * 0.14);
    else { tone(0.26, 0.34, 'triangle', 320 + k * 620, 420 + k * 700); tone(0.08, 0.34, 'sawtooth', 640 + k * 1240, 860 + k * 1400); }
  },
  footstep(loud) { hiss(loud ? 0.55 : 0.3, 0.09, 'lowpass', 750); tone(loud ? 0.3 : 0.12, 0.07, 'sine', 120, 60); },
  whoosh() { hiss(0.55, 0.2, 'bandpass', 420, 0.03, 2200); hiss(0.25, 0.12, 'lowpass', 500); },
  punch() { hiss(0.9, 0.07, 'lowpass', 1900); hiss(0.4, 0.05, 'bandpass', 3200); tone(0.95, 0.2, 'sine', 170, 38); tone(0.3, 0.08, 'square', 120, 60); },
  holster() { hiss(0.16, 0.1, 'bandpass', 900); },
  draw() { hiss(0.22, 0.09, 'bandpass', 1500); hiss(0.18, 0.06, 'bandpass', 2600, 0.09); },
  charge() { tone(0.4, 0.36, 'sawtooth', 110, 520); hiss(0.25, 0.36, 'bandpass', 600, 0, 2600); },
  dash() { hiss(0.6, 0.3, 'bandpass', 1800, 0, 400); tone(0.4, 0.2, 'triangle', 240, 80); },
  bump() { hiss(0.6, 0.14, 'lowpass', 900); tone(0.6, 0.22, 'sine', 160, 50); },
  wire() { hiss(0.35, 0.14, 'highpass', 2600); tone(0.2, 0.2, 'square', 900, 1500); },
  pull() { hiss(0.35, 0.7, 'bandpass', 900, 0, 2600); },
  snap() { tone(0.35, 0.12, 'square', 1500, 300); hiss(0.4, 0.08, 'highpass', 3000); },
  wall() { tone(0.35, 0.4, 'triangle', 160, 420); hiss(0.35, 0.4, 'bandpass', 700, 0, 1800); },
  cloak() { tone(0.22, 0.5, 'sine', 620, 140); hiss(0.2, 0.55, 'bandpass', 2400, 0, 500); },
  uncloak() { tone(0.2, 0.22, 'sine', 180, 560); hiss(0.16, 0.2, 'bandpass', 700, 0, 2200); },
  sonar() { tone(0.42, 0.9, 'sine', 940, 900); tone(0.2, 0.7, 'sine', 1410, 1350, 0.05); tone(0.16, 0.6, 'sine', 940, 900, 0.35); },
  spotted() { for (const at of [0, 0.13, 0.26]) tone(0.3, 0.1, 'square', 1250, 1150, at); },
  hook() { hiss(0.5, 0.22, 'bandpass', 1500, 0, 3200); tone(0.35, 0.16, 'square', 420, 900); },
  chain() { for (let i = 0; i < 6; i++) hiss(0.35, 0.04, 'highpass', 3600, i * 0.045); tone(0.5, 0.25, 'sine', 140, 60); },
  tick(k) { tone(0.32 + k * 0.2, 0.06, 'square', 1500 + k * 700, 1400 + k * 700); },
  frost() { hiss(0.6, 0.6, 'highpass', 2400); tone(0.35, 0.5, 'triangle', 900, 120); tone(0.4, 0.35, 'sine', 160, 50); },
  coat() { hiss(0.32, 0.6, 'bandpass', 1200, 0, 4200); tone(0.22, 0.5, 'triangle', 340, 980); },
  shatter() { hiss(0.5, 0.45, 'highpass', 1800); tone(0.2, 0.3, 'triangle', 700, 160); },
  pad() { tone(0.35, 0.28, 'triangle', 220, 760); hiss(0.25, 0.2, 'bandpass', 900); },
  core() { for (const [i, f] of [440, 660, 880, 1320].entries()) tone(0.24, 0.22, 'triangle', f, f, i * 0.07); },
  ready() { tone(0.25, 0.14, 'triangle', 520, 520); tone(0.25, 0.2, 'triangle', 520, 520, 0.18); },
  go() { tone(0.35, 0.4, 'triangle', 880, 880); tone(0.2, 0.4, 'square', 440, 440); },
  win() { for (const [i, f] of [523, 659, 784, 1047].entries()) tone(0.28, 0.3, 'triangle', f, f, i * 0.12); },
  lose() { for (const [i, f] of [440, 370, 294].entries()) tone(0.28, 0.35, 'triangle', f, f * 0.98, i * 0.17); },
  // 상대의 총소리는 far로 작게, dist로 멀게 들린다
  shot(id, far = 1, dist = 0) { play(shotTakes(id), 1.15 * far, dist); },
  // 노리쇠, 펌프, 다음 발이 준비된 소리
  click(kind, gain) { click(kind, gain); },
  tear() { play(takes('tear', 2, () => clips.rip || renderTear(RATE)), 0.9); },
  swap() { hiss(0.2, 0.07, 'bandpass', 1500); hiss(0.2, 0.05, 'bandpass', 2300, 0.12); },
  shell() { click('shell', 0.6); },
  toss() { hiss(0.16, 0.18, 'bandpass', 700); },
  boom() { hiss(0.95, 0.9, 'lowpass', 1800, 0, 90); tone(0.9, 0.5, 'sine', 110, 28); },
  bang() { hiss(0.8, 0.18, 'highpass', 1500); },
  ring(k) { tone(0.22 * k, 2.4 * k + 0.1, 'sine', 3400, 3300); },
  gas() { hiss(0.3, 1.4, 'highpass', 2600); },
  burn() { hiss(0.4, 1.2, 'lowpass', 1200, 0, 300); },
  empty() { click('slam', 0.18); },
  hit() { tone(0.22, 0.06, 'square', 950, 700); },
  head() { tone(0.3, 0.16, 'triangle', 1900, 1500); tone(0.16, 0.1, 'square', 950, 800); },
  down() { tone(0.3, 0.12, 'triangle', 620, 620); tone(0.3, 0.22, 'triangle', 930, 930, 0.08); },
  reload() { click('out', 0.5); hiss(0.2, 0.05, 'bandpass', 1500, 0.2); },
  enemy() { play(shotTakes('ar'), 0.4, 26); },
  // 장전하는 소리. 탄창 빼기, 끼우기, 노리쇠, 덮개, 탄띠, 쏟아지는 탄피
  part(kind) { click(isClick(kind) ? kind : 'out', 0.55); },
  hurtShield() { tone(0.22, 0.12, 'sawtooth', 520, 260); },
  hurt() { tone(0.4, 0.14, 'sine', 170, 70); hiss(0.2, 0.08, 'lowpass', 900); },
  // 보호막: 맞으면 맑은 전기음, 깨지면 낮은 충격 뒤에 유리가 쏟아지는 소리
  shieldHit() { tone(0.24, 0.1, 'triangle', 1500, 880); tone(0.12, 0.14, 'sine', 2350, 1700); hiss(0.14, 0.05, 'highpass', 4200); },
  shieldBreak() { hiss(0.85, 0.12, 'highpass', 1700); tone(0.6, 0.26, 'sine', 210, 45); tone(0.3, 0.32, 'sawtooth', 1100, 110); hiss(0.45, 0.5, 'highpass', 3400, 0.05); for (let i = 0; i < 9; i++) tone(0.15, 0.1 + Math.random() * 0.14, 'triangle', 1900 + Math.random() * 2600, 1500 + Math.random() * 900, 0.03 + i * 0.035 + Math.random() * 0.03); },
  dead() { tone(0.4, 0.6, 'triangle', 300, 60); },
  respawn() { tone(0.2, 0.15, 'triangle', 440, 440); tone(0.2, 0.25, 'triangle', 660, 660, 0.12); },
  pickup() { tone(0.2, 0.07, 'triangle', 700, 700); tone(0.2, 0.12, 'triangle', 1050, 1050, 0.06); },
  use(kind) { if (kind === 'bandage') play(wrapTakes(), 0.5, 0, 1.2); else hiss(0.15, 0.2, 'bandpass', 1500); },
  healed() { tone(0.22, 0.12, 'sine', 520, 780); tone(0.22, 0.2, 'sine', 780, 1040, 0.1); },
  no() { tone(0.15, 0.1, 'square', 200, 180); },
  jump() { hiss(0.1, 0.12, 'bandpass', 500); },
  land(v) { hiss(Math.min(0.4, v * 0.03), 0.12, 'lowpass', 420); },
  step() { hiss(0.11, 0.07, 'lowpass', 650); },
  slide() { hiss(0.28, 0.55, 'bandpass', 1300, 0, 350); },
};
