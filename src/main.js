import { MAPS, isMap } from './maps.js';
import { ACTIONS, applyLayout, bind, cleanKeys, cleanLayout, createEditor, defaultKeys, keyName, keyNames, addMelee, moveKeys, unbind, MAX_KEYS } from './controls.js';
import * as training from './training.js';
import { DT, P, canSlide, solidsOf, createPlayer, shove, stepPlayer, eyeY } from './physics.js';
import { PUNCH, punchPose } from './punch.js';
import { createTargets, punch, scatter, stepBullet, stepReturnFire, stepTarget, trace, RETURN_FIRE, rayShot, castHook, pullTarget, shoveTarget } from './combat.js';
import { CYCLE, HOLSTER, WEAPONS, createGun, damageAt, isWeapon, recoilOf, spreadOf, loadState, startReload, stepGun } from './weapons.js';
import { THROW, THROWS, blastDamage, blastIce, createThrown, createZone, flashAmount, hasZone, inZone, isThrow, smokeBlocks, stepThrown } from './throwables.js';
import { aimAssist, createTouch } from './touch.js';
import { INJURY, PART, V, createInjury, createVitals, damage, injure, stepInjury, stepVitals } from './vitals.js';
import { LEVELS, createBot } from './bot.js';
import { ITEMS, createBag, RULES, createField, nearItem, stepBag, stepCore, stepField, stepStations, takeItem, useItem } from './items.js';
import { CODE, cleanCode, createNet } from './net.js';
import { reloadPose, reloadSounds } from './reload.js';
import { applyReload } from './models.js';
import { createRemote, moveRemote, packState, receiveState } from './remote.js';
import { loadPhotos } from './materials.js';
import { createAvatar, createDummy, createItem, createView } from './view.js';
import { clipState, setVolume, sfx, spatial, unlock } from './sound.js';
import { HEROES, HOOKED, SKILLS, SLOWED, casting, cloaked, coated, createWall, createSkill, isHero, startSkill, stepSkill, wallAhead, wallSpot } from './skills.js';
import { M, contested, createMatch, holder, outside, packMatch, receiveMatch, stepMatch, zoneRadius } from './match.js';

const $ = (id) => document.getElementById(id);
const canvas = $('view');
let view;
await loadPhotos();
try { view = createView(canvas); }
catch (e) {
  $('home').hidden = true;
  $('notice').textContent = '이 브라우저에서 3D 화면을 켤 수 없어요. 크롬이나 엣지 최신 버전에서, 설정의 "그래픽 가속 사용"을 켜고 다시 열어 주세요.';
  throw e;
}

// ── 설정 ──
const settings = { sens: 1, fov: 85, vol: 50, armed: true, best: 0, bullets: 'hitscan', assist: true, map: 'colosseum', run: true, runMode: 'hold', full: true, keysV: 1, quality: 'auto', keys: null, layout: null, opacity: 0.85, hero: 'swift', picks: null, ai: 'normal', aiHero: 'any' };
try { Object.assign(settings, JSON.parse(localStorage.getItem('duel-settings') || '{}')); } catch { /* 저장소를 못 쓰면 기본값 */ }
const fmt = { sens: (v) => v.toFixed(2), fov: (v) => `${v}°`, vol: (v) => `${v}%` };
for (const k of Object.keys(fmt)) {
  const el = $(k), out = $(`${k}-out`);
  const apply = () => { out.textContent = fmt[k](settings[k]); if (k === 'vol') setVolume(settings.vol / 100); };
  el.value = settings[k]; apply();
  el.addEventListener('input', () => {
    settings[k] = Number(el.value); apply(); save();
  });
}

const save = () => { try { localStorage.setItem('duel-settings', JSON.stringify(settings)); } catch { /* 무시 */ } };
for (const k of ['armed', 'assist', 'full']) {
  $(k).checked = settings[k];
  $(k).addEventListener('change', () => { settings[k] = $(k).checked; save(); });
}
// 저장된 값이 이상하면 기본값으로
if (!isHero(settings.hero)) settings.hero = 'swift';
settings.picks = Object.fromEntries(Object.keys(HEROES).map((h) => [h, settings.picks?.[h] === 1 ? 1 : 0]));
if (!Object.hasOwn(LEVELS, settings.ai)) settings.ai = 'normal';
if (settings.aiHero !== 'any' && !isHero(settings.aiHero)) settings.aiHero = 'any';
const hero = () => HEROES[settings.hero], loadout = () => hero().loads[settings.picks[settings.hero]];
if (!isMap(settings.map)) settings.map = 'colosseum';
if (!(settings.keysV >= 9)) settings.keys = moveKeys(settings.keys);
if (!(settings.keysV >= 12)) {                                      // v11에서 + 를 두 번 누르면 마우스 왼쪽이 쏘기에서 빠지던 것을 되돌린다
  if (Array.isArray(settings.keys?.fire) && !settings.keys.fire.length) bind(settings.keys, 'fire', 'Mouse0');
  settings.keysV = 12;
}
if (settings.keysV !== 13) { settings.keys = addMelee(settings.keys); settings.keysV = 13; save(); }
settings.keys = cleanKeys(settings.keys); if (settings.runMode !== 'toggle') settings.runMode = 'hold'; settings.layout = cleanLayout(settings.layout);
if (!['auto', 'high', 'mid', 'low'].includes(settings.quality)) settings.quality = 'auto';
if (settings.bullets !== 'projectile') settings.bullets = 'hitscan';

// ── 상태 ──
const RANGE = { ...training, solids: solidsOf(training.boxes) };
RANGE.solids.pads = RANGE.pads;
let mode = 'arena', mapId = settings.map, world = MAPS[mapId], side = 0;             // side: 0 방장, 1 손님
const player = createPlayer(world.spawns[0]);
let guns = [createGun(), createGun(WEAPONS.pistol)], gun = guns[0];
const pouch = { kind: 'frag', ready: true, cd: 0, release: 0 };
let pumped = 1, racked = true, drawn = 0, sinceShot = 9, sprint = 0, climb = 0, dip = 0;         // 총을 들고 있는 모습의 애니메이션 값
let bullets = [], grenades = [], zones = [], landed = new Map(), hostBullets = 'hitscan', sentBullets = '';
const bulletMode = () => (mode === 'duel' && !isHost ? hostBullets : settings.bullets);
let blind = 0, gas = 0, burn = 0, freshShot = 0, touchMode = false, touchLow = false;
let targets = [], dummies = [];
const vitals = createVitals();
const bag = createBag();
const field = createField();
const itemViews = new Map();
const stats = { shots: 0, hits: 0, heads: 0, downs: 0, deaths: 0 };
const prev = { x: player.x, y: eyeY(player), z: player.z };
let lowered = 0, playing = false, started = false, aim = 0, recoil = 0, kick = 0, bob = 0, sinceStep = 0, emptyLock = false, hitTimer = 0;
let hurt = 0, hurtFrom = null, toastTimer = 0;
// 대결
let remote = createRemote(), avatar = null, entered = false, life = 0, seq = 0, sendTimer = 0, pingTimer = 0, ping = 0, fieldSent = '', asked = new Map();
// 라운드와 스킬. rs는 이번 라운드의 내 기록, report는 상대가 보낸 기록
let match = createMatch(), again = false, roundSeen = 0, zoneTick = 0, report = null, rs = freshRound(), coreSeen = false, capSeen = false, capWas = '';
let skill = createSkill('wire'), barriers = [], barrierId = 0, wallHits = new Map(), slowed = 0, snared = 0, yank = null, cut = false, exposed = false, healTick = 0;
let swaps = M.swaps, roundHero = null;                           // 이번 대결에서 남은 영웅 교체, 이 라운드 준비를 시작할 때의 영웅
const ears = { step: 0, heal: 0, using: null, slide: false, climb: false, wind: false, go: false, w: '', time: 0 };      // 상대의 소리
function freshRound() { return { taken: 0, shots: 0, hits: 0, heads: 0, healed: 0, skill: 0, skillHits: 0, by: '', lost: false, parts: { head: 0, torso: 0, arm: 0, leg: 0 } }; }
// AI와 대결할 때는 bot이 연결된 친구 역할을 한다. 시간은 게임 속 시간(sim)을 쓴다.
let bot = null, sim = 0, inj = createInjury();
const tell = (d) => { if (bot) bot.receive(d); else net.send(d); };
const clock = () => (bot ? sim * 1000 : performance.now());
const fighting = () => mode !== 'duel' || match.ph === 'fight';
const frozen = () => mode === 'duel' && match.ph === 'prep';
const picking = () => (mode === 'duel' ? frozen() : vitals.hp <= 0);
// 30초 도전
const challenge = { left: 0, downs: 0 };

function setMode(next, mySide = 0, map = settings.map) {
  mode = next; side = mySide; mapId = map; bot = null; sim = 0; inj = createInjury();
  world = next === 'range' ? RANGE : next === 'duel' ? { ...MAPS[map], targets: [] } : MAPS[map];
  for (const d of dummies) d.g.removeFromParent();
  avatar?.g.removeFromParent(); avatar = null;
  view.loadLevel(world);
  targets = createTargets(world.targets);
  dummies = targets.map((t) => createDummy(view.scene, t.spot.armed));
  Object.assign(field, createField(), { wait: undefined });
  Object.assign(vitals, createVitals()); Object.assign(bag, createBag()); equipLoadout();
  clearField(); sentBullets = ''; blind = gas = 0;
  Object.assign(stats, { shots: 0, hits: 0, heads: 0, downs: 0, deaths: 0 });
  Object.assign(player, createPlayer(world.spawns[side]));
  prev.x = player.x; prev.y = eyeY(player); prev.z = player.z;
  remote = createRemote(); entered = false; life = 0; seq = 0; ping = 0; fieldSent = ''; asked.clear();
  challenge.left = 0; hurt = recoil = kick = toastTimer = 0; started = false;
  match = createMatch(); again = false; roundSeen = 0; report = null; rs = freshRound(); coreSeen = false; slowed = 0; field.n = 0;
  if (next === 'duel') avatar = createAvatar(view.scene, 1 - side);
  document.body.dataset.mode = next; document.body.classList.remove('resting');
  hintKeys();
}

// ── 입력 ── 키의 위치(e.code)를 쓰므로 한글 입력 상태에서도 그대로 동작한다.
const held = new Set(), down = new Map(), mouse = { fire: false, aim: false }, pressed = { jump: false, low: false };
let binding = null, bindOld = null, bindAt = 0;                                              // 키 설정에서 새 키를 기다리는 행동
function press(code) {
  if (picking() && /^Digit[12]$/.test(code)) { chooseLoad(Number(code[5]) - 1); return; }
  if (frozen() && /^Digit[3-8]$/.test(code)) { pickHero(Object.keys(HEROES)[Number(code[5]) - 3]); return; }
  if (code === 'Enter' && match.ph === 'over') { rematch(); return; }
  const a = Object.keys(settings.keys).find((k) => settings.keys[k].includes(code));
  if (!a) return;
  down.set(code, a); held.add(a);
  if (placing && (a === 'fire' || a === 'aim')) { place(a === 'fire'); return; }
  if (a === 'aim' && gun.w.thrown) { switchPower(); return; }       // 투척물을 들고 있으면 던지는 세기 바꾸기
  if (a === 'fire') { mouse.fire = true; freshShot = 0.15; }
  else if (a === 'aim') mouse.aim = true;
  else if (a === 'jump' || a === 'low') pressed[a] = true;
  else if (a === 'reload') reload();
  else if (a === 'gun1') swapTo(0);
  else if (a === 'gun2') swapTo(1);
  else if (a === 'fist') swapTo(2);
  else if (a === 'nade') swapTo(3);
  else if (a === 'swap') swapTo(guns.indexOf(gun) ? 0 : 1);
  else if (a === 'throw') toss();
  else if (a === 'melee') quickMelee();
  else if (a === 'skill') cast();
  else if (a === 'cell' || a === 'bandage') use(a);
  else if (a === 'run') { if (settings.runMode === 'toggle') toggleRun(); }
  else if (a === 'challenge') startChallenge();
  else if (a === 'clear' && mode !== 'duel') Object.assign(stats, { shots: 0, hits: 0, heads: 0, downs: 0, deaths: 0 });
}
function lift(code) {
  const a = down.get(code); if (!a) return;
  down.delete(code);
  if ([...down.values()].includes(a)) return;                     // 같은 동작의 다른 키가 아직 눌려 있다
  held.delete(a);
  if (a === 'fire') { mouse.fire = false; emptyLock = false; }
  if (a === 'aim') mouse.aim = false;
}
function toggleRun() { settings.run = !settings.run; save(); toast(settings.run ? '달리기' : '걷기'); }
// 컴퓨터는 설정에 따라 누르는 동안 달리거나 누를 때마다 바뀌고, 휴대폰은 달리기 버튼을 따른다
const runOn = () => (touchMode || settings.runMode === 'toggle' ? settings.run : held.has('run'));
function bound(code) {                                            // 키 설정 화면에서 누른 키
  if (!binding) return false;
  const was = binding, lost = code === 'Escape' ? null : bind(settings.keys, binding, code, bindOld);
  binding = bindOld = null; save(); drawKeys();
  $('key-note').textContent = code === 'Escape' ? '' : `"${ACTIONS[was][0]}": ${keyNames(settings.keys[was])}${lost ? `. 이 키는 "${lost}"에서 빠졌어요` : ''}`;
  return true;
}
addEventListener('keydown', (e) => {
  if (binding) { e.preventDefault(); bound(e.code); return; }
  if (!playing) return;
  if (!e.metaKey && !/^F\d/.test(e.code)) e.preventDefault();
  if (!e.repeat) press(e.code);
});
addEventListener('keyup', (e) => lift(e.code));
const release = () => { held.clear(); down.clear(); mouse.fire = mouse.aim = pressed.jump = pressed.low = touchLow = false; freshShot = 0; touch?.reset(); };
addEventListener('blur', release);
let wheelAt = 0;
addEventListener('wheel', (e) => {
  if (playing || binding) e.preventDefault();                    // Ctrl을 누른 채 굴려도 화면이 확대되지 않게
  if (Math.abs(e.deltaY) < 3) return;
  if (binding) { bound('Wheel'); return; }
  if (playing && performance.now() - wheelAt > 220) { wheelAt = performance.now(); press('Wheel'); lift('Wheel'); }
}, { passive: false });
addEventListener('mousedown', (e) => {
  if (binding && e.button === 0) {
    // 더블클릭이나 다른 버튼을 누른 것은 키로 받지 않는다. 마우스 왼쪽은 기다리는 칸을 눌렀을 때만 정해진다
    const here = e.target.closest?.('#key-list .wait');
    if (performance.now() - bindAt < 500) { swallow = true; return; }
    if (!here) { binding = bindOld = null; $('key-note').textContent = ''; if (!e.target.closest?.('button')) drawKeys(); swallow = false; return; }
  }
  if (binding && e.pointerType !== 'touch') { e.preventDefault(); e.stopPropagation(); swallow = e.button === 0; bound(`Mouse${e.button}`); return; }
  swallow = false;
  if (playing && !touchMode) press(`Mouse${e.button}`);
}, true);
let swallow = false;                                             // 키로 정한 왼쪽 클릭이 다른 버튼까지 누르지 않게
addEventListener('click', (e) => { if (swallow) { swallow = false; e.preventDefault(); e.stopPropagation(); } }, true);
addEventListener('mouseup', (e) => { if (!touchMode) lift(`Mouse${e.button}`); });
addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('mousemove', (e) => {
  if (!playing || touchMode || Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 400) return;
  look(e.movementX, e.movementY, 0.0022);
});
function look(dx, dy, rate) {
  const s = rate * settings.sens * Math.min(1, view.camera.fov / settings.fov);     // 확대할수록 느리게
  player.yaw -= dx * s;
  player.pitch = Math.max(-1.55, Math.min(1.55, player.pitch - dy * s));
}

// ── 터치 ──
let grabbed = 0, assistSlow = 1, touching = 0;
const touch = createTouch($('touch'), {
  look(dx, dy) { if (playing) { touching = 0.4; look(dx * assistSlow, dy, 0.0052); } },
  down(b) {
    if (!playing) return;
    if (placing && (b === 'fire' || b === 'aim')) { place(b === 'fire'); return; }
    if (b === 'fire') { mouse.fire = true; freshShot = 0.15; }
    if (b === 'aim') { if (gun.w.thrown) switchPower(); else mouse.aim = !mouse.aim; }
    if (b === 'jump') { pressed.jump = true; touchLow = false; }
    if (b === 'low') { touchLow = !touchLow; pressed.low = touchLow; }
    if (b === 'reload') reload();
    if (b === 'swap') swapTo(guns.indexOf(gun) ? 0 : 1);
    if (b === 'fist') swapTo(guns.indexOf(gun) === 2 ? 0 : 2);
    if (b === 'throw') toss();
    if (b === 'melee') quickMelee();
    if (b === 'skill') cast();
    if (b === 'cell' || b === 'bandage') use(b);
    if (b === 'run') toggleRun();
    if (b === 'challenge') startChallenge();
    if (b === 'pause') setPlaying(false);
  },
  up(b) { if (b === 'fire') { mouse.fire = false; emptyLock = false; } },
});
if (matchMedia('(pointer: coarse)').matches) document.body.classList.add('touch');

// ── 시작과 일시정지 ──
let pointer = matchMedia('(pointer: coarse)').matches ? 'touch' : 'mouse';
addEventListener('pointerdown', (e) => { pointer = e.pointerType; }, true);
function setPlaying(on) {
  playing = on; release();
  document.body.classList.toggle('playing', on);
  if (on) { started = entered = true; $('notice').textContent = ''; document.activeElement?.blur(); }
  else if (started) $('start').textContent = '계속하기';
}
async function begin() {
  unlock(); $('notice').textContent = '';
  touchMode = pointer !== 'mouse'; if (!entered) equipLoadout();
  document.body.classList.toggle('touch', touchMode);
  if (touchMode) {                                            // 전체 화면과 가로 고정은 되는 휴대폰에서만
    setPlaying(true);
    try { await document.documentElement.requestFullscreen?.(); await screen.orientation?.lock?.('landscape'); } catch { /* 안 되면 그대로 */ }
    return;
  }
  try {
    if (!canvas.requestPointerLock) throw new Error('unsupported');
    await canvas.requestPointerLock();
    if (settings.full) fullscreen();
  } catch {
    $('notice').textContent = '마우스를 잡지 못했어요. 1~2초 뒤에 다시 눌러 주세요. 계속 안 되면 파일을 크롬이나 엣지에서 직접 열어 주세요.';
  }
}

// 전체 화면에서는 크롬과 엣지가 Ctrl+W 같은 단축키를 게임에 넘겨준다. 안 되는 브라우저에서는 창을 닫기 전에 한 번 묻는다.
async function fullscreen() {
  try {
    if (!document.fullscreenElement) await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    await navigator.keyboard?.lock?.([...'QWERTASDFGHZXCVBN'].map((c) => `Key${c}`).concat(['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Tab', 'Space', 'ControlLeft', 'AltLeft']));
  } catch { /* 막힌 곳에서는 창 그대로 */ }
}
addEventListener('beforeunload', (e) => { if (playing && !touchMode) { e.preventDefault(); e.returnValue = ''; } });

// 메뉴 화면: home 처음, wait 연결 기다림, room 입장 전이나 일시정지
function show(name, note = '') {
  for (const k of ['home', 'ai', 'wait', 'room', 'load', 'maps', 'settings']) $(k).hidden = k !== name;
  $('notice').textContent = note;
}
function room(title, button, desc) {
  $('room-title').textContent = title; $('start').textContent = button; $('room-desc').textContent = desc; show('room');
}
function leave(note) {
  net.close(); setMode('arena'); if (playing) setPlaying(false);
  if (document.pointerLockElement) document.exitPointerLock();
  if (document.fullscreenElement && !touchMode) document.exitFullscreen().catch(() => {});
  show('home', note);
}
$('start').addEventListener('click', begin);
$('leave').addEventListener('click', () => leave());
$('go-range').addEventListener('click', () => { setMode('range'); room('훈련장', '시작하기', '왼쪽은 사격장, 가운데는 교전 연습, 오른쪽은 이동 코스예요. 30초 도전으로 기록도 잴 수 있어요.'); begin(); });
$('go-arena').addEventListener('click', () => { setMode('arena'); room(`${MAPS[mapId].name} 연습`, '시작하기', '실제 대결이 열리는 맵에서 과녁과 싸워요.'); begin(); });
// AI와 대결
function drawAi() {
  $('ai-levels').replaceChildren(...Object.entries(LEVELS).map(([id, q]) => { const b = choice(q.name, { easy: '처음이라면', normal: '피하고 숨어요', hard: '빠르고 정확해요' }[id], settings.ai === id); b.addEventListener('click', () => { settings.ai = id; save(); drawAi(); }); return b; }));
  $('ai-heroes').replaceChildren(...[['any', '무작위', '매번 달라요'], ...Object.entries(HEROES).map(([id, h]) => [id, h.name, h.kind])].map(([id, n, t]) => { const b = choice(n, t, settings.aiHero === id); b.addEventListener('click', () => { settings.aiHero = id; save(); drawAi(); }); return b; }));
  text('ai-me', `나는 ${hero().name}, 맵은 ${MAPS[settings.map].name}이에요.`);
}
function startBot(foe = settings.aiHero, level = settings.ai) {
  const ids = Object.keys(HEROES), h = foe === 'any' ? ids[Math.floor(Math.random() * ids.length)] : foe;
  setMode('duel', 0, settings.map); isHost = true;
  bot = createBot({ world: { ...world }, hero: h, level, side: 1, say: onMessage, env: { zones: () => zones, barriers: () => barriers, items: () => field.list } });
}
$('open-ai').addEventListener('click', () => { drawAi(); show('ai'); });
$('ai-back').addEventListener('click', () => show('home'));
$('ai-go').addEventListener('click', () => { startBot(); room('AI와 대결', '시작하기', `${LEVELS[bot.level].name} 난이도의 AI(${HEROES[bot.hero].name})와 겨뤄요. ${M.win}라운드를 먼저 이기면 승리예요. 메뉴를 열면 잠시 멈춰요.`); begin(); });
$('host').addEventListener('click', () => { waiting('방을 만드는 중이에요.'); net.host(); });
$('join').addEventListener('submit', (e) => {
  e.preventDefault();
  const code = cleanCode($('code-in').value);
  if (code.length !== CODE) { $('notice').textContent = `방 코드는 ${CODE}글자예요.`; return; }
  waiting('친구의 방에 연결하는 중이에요.'); net.join(code);
});
$('code-in').addEventListener('input', (e) => { if (!e.isComposing) $('code-in').value = cleanCode($('code-in').value); });
$('cancel').addEventListener('click', () => { net.close(); show('home'); });
$('copy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText($('code').textContent); $('copy').textContent = '복사했어요'; }
  catch { $('copy').textContent = '직접 적어 주세요'; }
  setTimeout(() => { $('copy').textContent = '코드 복사'; }, 1500);
});
function waiting(msg) { $('wait-msg').textContent = msg; $('code').textContent = ''; $('copy').hidden = true; show('wait'); }

// 무기 고르기
let loadFrom = 'home';
const locked = () => mode === 'duel' && ['prep', 'fight', 'end'].includes(match.ph) && !(match.ph === 'prep' && (swaps > 0 || settings.hero !== roundHero));      // 영웅은 준비 시간에, 한 대결에 한 번만 바꾼다
function pickHero(id) {
  if (id === settings.hero) return;
  if (locked()) { sfx.no(); toast(match.ph === 'prep' ? '이번 대결의 영웅 교체를 이미 썼어요' : '영웅은 라운드 준비 시간에 바꿀 수 있어요'); return; }
  settings.hero = id; save(); drawLoadout(); if (frozen()) { equipLoadout(); sfx.swap(); }
}
const STATS = [
  ['피해', (w) => w.body * w.pellets / 130, (w) => (w.pellets > 1 ? `${w.body}×${w.pellets}` : `${w.body}, 머리 ${w.head}`)],
  ['발사 속도', (w) => 0.0667 / w.interval, (w) => `분당 ${Math.round(60 / w.interval)}발`],
  ['정확도', (w) => 1 - Math.min(0.95, w.aimSpread * 28), (w) => (w.aimSpread < 0.001 ? '아주 좋음' : w.aimSpread < 0.003 ? '좋음' : w.aimSpread < 0.01 ? '보통' : '넓게 퍼짐')],
  ['반동', (w) => w.kick / 0.055, (w) => (w.kick < 0.007 ? '작음' : w.kick < 0.02 ? '보통' : '큼')],
  ['기동성', (w) => (w.move - 0.7) / 0.4, (w) => `${Math.round(w.move * 100)}%`],
  ['총알 속도', (w) => w.speed / 380, (w) => `${w.speed}m/s`],
];
function drawLoadout() {
  const h = hero(), k = SKILLS[h.skill], stop = locked();
  $('hero-list').replaceChildren(...Object.entries(HEROES).map(([id, q]) => {
    const b = choice(q.name, q.kind, id === settings.hero); b.style.setProperty('--hero', `#${q.color.toString(16).padStart(6, '0')}`); b.disabled = stop && id !== settings.hero;
    b.addEventListener('click', () => { pickHero(id); detail(WEAPONS[loadout().primary]); }); return b;
  }));
  text('hero-skill', `${k.name} (${k.cooldown}초마다)`); text('hero-role', k.role); text('hero-tip', stop ? (swaps > 0 ? '영웅은 라운드 준비 시간에 한 번 바꿀 수 있어요.' : '이번 대결의 영웅 교체를 이미 썼어요.') : h.tip);
  const parts = (l) => [WEAPONS[l.primary], WEAPONS[l.secondary], THROWS[l.throwable]];
  const cards = (compact) => h.loads.map((l, i) => { const b = choice(`${i + 1}  ${l.name}`, parts(l).map((q) => q.name).join(', '), i === settings.picks[settings.hero]);
    if (compact) b.addEventListener('pointerdown', (e) => { e.preventDefault(); if (picking()) chooseLoad(i); }); else b.addEventListener('click', () => { settings.picks[settings.hero] = i; save(); drawLoadout(); detail(WEAPONS[l.primary]); });
    return b; });
  $('load-list').replaceChildren(...cards(false)); $('dead-loads').replaceChildren(...cards(true));
  const free = !stop, row = document.createElement('div'); row.className = 'heroes'; row.hidden = mode !== 'duel';
  row.append(...Object.entries(HEROES).map(([id, q], i) => { const b = choice(q.name, `${i + 3}`, id === settings.hero); b.style.setProperty('--hero', `#${q.color.toString(16).padStart(6, '0')}`); b.disabled = !free && id !== settings.hero; b.addEventListener('pointerdown', (e) => { e.preventDefault(); if (frozen()) pickHero(id); }); return b; }));
  const note = document.createElement('p'); note.textContent = settings.hero !== roundHero && mode === 'duel' ? '싸움이 시작되면 이 영웅으로 정해지고, 더는 바꿀 수 없어요.' : swaps > 0 ? `영웅은 이번 대결에서 ${swaps}번 바꿀 수 있어요.` : '영웅 교체를 이미 썼어요. 무장은 계속 바꿀 수 있어요.'; note.className = 'swap-note'; note.hidden = mode !== 'duel'; $('dead-loads').prepend(note); $('dead-loads').append(row);
  $('part-list').replaceChildren(...parts(loadout()).map((q) => { const b = choice(q.name, q.mag ? `${q.mag} / ${q.reserve}` : q.cooldown ? `${q.cooldown}초마다` : '라운드마다 1번', shownPart === q); b.addEventListener('click', () => { detail(q); drawLoadout(); }); return b; }));
  for (const b of document.querySelectorAll('[data-bullets]')) b.setAttribute('aria-pressed', b.dataset.bullets === settings.bullets);
  text('load-now', `${h.name} (${h.kind}), ${loadout().name}`);
}
let shownPart = null;
function choice(name, sub, on) {
  const b = document.createElement('button'), n = document.createElement('strong'), t = document.createElement('small');
  b.type = 'button'; b.className = 'pick'; b.setAttribute('aria-pressed', on); n.textContent = name; t.textContent = sub; b.append(n, t); return b;
}
// 쓰러져 있는 동안 다음에 들 무장을 고른다.
function chooseLoad(i) { settings.picks[settings.hero] = i; save(); drawLoadout(); if (frozen()) equipLoadout(); sfx.swap(); }

// 맵 고르기
function drawMaps() {
  text('map-now', `${MAPS[settings.map].name}, ${MAPS[settings.map].trait}`);
  $('map-list').replaceChildren(...Object.entries(MAPS).map(([id, m]) => { const b = choice(m.name, m.trait, id === settings.map); b.addEventListener('click', () => { settings.map = id; save(); setMode('arena'); drawMaps(); }); return b; }));
}
$('open-maps').addEventListener('click', () => show('maps'));
$('maps-done').addEventListener('click', () => show('home'));

// 설정: 키, 버튼 배치, 그래픽
function hintKeys() {
  const k = (a) => keyName(settings.keys[a][0]);
  $('keys').textContent = ['Esc 메뉴', ...(mode === 'range' ? [`${k('challenge')} 30초 도전`] : []), ...(mode !== 'duel' ? [`${k('clear')} 기록 지우기`] : [])].join(' · ');
  text('cell-key', k('cell')); text('skill-key', k('skill')); text('bandage-key', k('bandage'));
}
function drawKeys() {
  $('key-list').replaceChildren(...Object.entries(ACTIONS).flatMap(([a, [label]]) => {
    const l = document.createElement('span'), row = document.createElement('div'), codes = settings.keys[a]; l.textContent = label; row.className = 'codes';
    let chip = row; const button = (name, what, go, cls = '') => { const b = document.createElement('button'); b.type = 'button'; b.textContent = name; b.className = cls; b.setAttribute('aria-label', what); b.addEventListener('click', go); chip.append(b); };
    const wait = (old) => () => { binding = a; bindOld = old; bindAt = performance.now(); $('key-note').textContent = `"${label}"에 쓸 키를 누르세요. 마우스 왼쪽은 노란 칸을 누르면 돼요. Esc를 누르면 취소돼요.`; drawKeys(); };
    for (const c of codes) {
      const on = binding === a && bindOld === c; chip = document.createElement('span'); chip.className = 'chip'; row.append(chip);
      button(on ? '키를 누르세요' : keyName(c), `${label}: ${keyName(c)} 바꾸기`, wait(c), on ? 'wait' : '');
      button('×', `${label}: ${keyName(c)} 지우기`, () => { unbind(settings.keys, a, c); binding = bindOld = null; save(); $('key-note').textContent = settings.keys[a].length ? '' : `"${label}"의 키가 비었어요. '+ 키'를 눌러 정해 주세요.`; drawKeys(); }, 'cut');
    }
    chip = row; const adding = binding === a && bindOld === null;
    if (codes.length < MAX_KEYS) button(adding ? '키를 누르세요' : codes.length === 1 ? '+ 두 번째 키' : '+ 키', `${label} 키 더하기`, wait(null), adding ? 'wait' : codes.length ? 'more' : 'more none');
    return [l, row];
  }));
  const k = (...a) => a.map((q) => keyNames(settings.keys[q])).join(a.length > 1 && a.some((q) => settings.keys[q].length > 1) ? ', ' : ' ');
  const rows = [[k('fwd', 'left', 'back', 'right'), '움직이기'], [k('run'), settings.runMode === 'toggle' ? '누를 때마다 달리기와 걷기 전환' : '누르는 동안 달리기'], [k('jump'), '점프. 벽 앞에서 앞으로 가며 누르면 기어올라 위에 올라서요'], [k('low'), '슬라이딩, 앉기'], [k('fire'), '쏘기'], [k('aim'), '조준'], [k('reload'), '재장전'], [k('swap'), '무기 바꾸기'], [k('gun1', 'gun2', 'fist', 'nade'), '주 무기, 보조 무기, 맨손, 투척물 들기'], [k('melee'), '든 무기 그대로 주먹 치기'], [k('throw'), '투척물 바로 던지기. 손에 들었을 때는 쏘기로 던지고 조준으로 세기를 바꿔요'], [k('skill'), '영웅 스킬'], [k('cell'), `에너지 셀 (보호막 +${ITEMS.cell.amount})`], [k('bandage'), `붕대 (체력 +${ITEMS.bandage.amount})`]];
  $('help-keys').replaceChildren(...rows.flatMap(([a, b]) => { const t = document.createElement('dt'), d = document.createElement('dd'); t.textContent = a; d.textContent = b; return [t, d]; }));
  hintKeys();
}
$('keys-reset').addEventListener('click', () => { settings.keys = defaultKeys(); binding = bindOld = null; save(); $('key-note').textContent = '처음 키로 되돌렸어요.'; drawKeys(); });
const drawRun = () => { for (const b of document.querySelectorAll('[data-run]')) b.setAttribute('aria-pressed', b.dataset.run === settings.runMode); };
for (const b of document.querySelectorAll('[data-run]')) b.addEventListener('click', () => { settings.runMode = b.dataset.run; if (settings.runMode === 'toggle') settings.run = true; save(); drawRun(); drawKeys(); });
drawRun();
let settingsFrom = 'home';
for (const b of document.querySelectorAll('.open-settings')) b.addEventListener('click', () => { settingsFrom = $('room').hidden ? 'home' : 'room'; show('settings'); });
$('settings-done').addEventListener('click', () => { binding = null; drawKeys(); show(settingsFrom); });
const drawQuality = () => { for (const b of document.querySelectorAll('[data-q]')) b.setAttribute('aria-pressed', b.dataset.q === settings.quality); };
for (const b of document.querySelectorAll('[data-q]')) b.addEventListener('click', () => { settings.quality = b.dataset.q; save(); applyQuality(); drawQuality(); });
drawQuality();
const editor = createEditor($('touch'), () => settings, (b, q) => { if (b) { text('edit-name', b.dataset.label || b.textContent.trim()); $('edit-size').value = q.s; } save(); });
applyLayout($('touch'), settings.layout, settings.opacity); $('edit-opacity').value = settings.opacity;
$('edit-buttons').addEventListener('click', () => { document.body.classList.add('editing', 'touch'); editor.open(); });
$('edit-done').addEventListener('click', () => { document.body.classList.remove('editing'); editor.close(); save(); });
$('edit-reset').addEventListener('click', () => { settings.layout = {}; settings.opacity = 0.85; $('edit-opacity').value = 0.85; applyLayout($('touch'), {}, 0.85); editor.reset(); save(); });
$('edit-size').addEventListener('input', () => editor.size(Number($('edit-size').value)));
$('edit-opacity').addEventListener('input', () => { settings.opacity = Number($('edit-opacity').value); applyLayout($('touch'), settings.layout, settings.opacity); save(); });

function detail(q) {
  shownPart = q;
  text('detail-name', q.name); text('detail-role', q.role);
  $('detail-stats').replaceChildren(...(q.mag ? STATS : []).flatMap(([label, bar, value]) => {
    const l = document.createElement('span'), t = document.createElement('div'), f = document.createElement('i'), v = document.createElement('span');
    l.textContent = label; v.textContent = value(q); t.className = 'track'; f.style.width = `${Math.max(4, Math.min(100, bar(q) * 100))}%`; t.append(f);
    return [l, t, v];
  }));
}
for (const b of document.querySelectorAll('.open-load')) b.addEventListener('click', () => { loadFrom = $('room').hidden ? 'home' : 'room'; detail(WEAPONS[loadout().primary]); drawLoadout(); show('load'); });
$('load-done').addEventListener('click', () => {
  show(loadFrom);
  // 대결 도중에 바꾸면 다음 부활부터, 연습이나 입장 전에는 바로 바뀐다.
  if (mode === 'duel' && entered && match.ph !== 'wait' && !frozen()) $('notice').textContent = '바꾼 무장은 다음 라운드부터 들어요.'; else equipLoadout();
});
for (const b of document.querySelectorAll('[data-bullets]')) b.addEventListener('click', () => { settings.bullets = b.dataset.bullets; save(); drawLoadout(); });

// ── 두 컴퓨터 연결 ──
let isHost = false, resend = 0;
const local = /^#broker=(\d+)$/.exec(location.hash);              // 자동 점검용: 내 컴퓨터의 중개 서버를 쓴다
const net = createNet({
  code(code) {
    isHost = true; $('code').textContent = code; $('copy').hidden = false;
    $('wait-msg').textContent = '친구도 같은 버전의 게임을 열고 아래 코드를 입력하면 연결돼요. 이 창을 닫지 마세요.';
  },
  open() {
    isHost = !!$('code').textContent;
    if (isHost) enterRoom(settings.map, 0); else waiting('연결됐어요. 맵을 불러오는 중이에요.');
  },
  message: onMessage,
  close: (why) => leave(why),
  fail: (why) => (mode === 'duel' ? leave(why) : show('home', why)),
}, local ? { host: '127.0.0.1', port: Number(local[1]), path: '/', secure: false, config: { iceServers: [] } } : {});

function enterRoom(map, mySide) { setMode('duel', mySide, map); room('상대와 연결됐어요', '입장하기', `맵은 ${MAPS[map].name}이에요. 두 사람이 모두 입장하면 시작하고, ${M.win}라운드를 먼저 이기면 승리예요. 메뉴를 열어도 대결은 멈추지 않아요.`); }
const vec = (a) => Array.isArray(a) && a.length === 3 && a.every((v) => Number.isFinite(v) && Math.abs(v) < 200);
function onMessage(m) {
  if (m.t === 'c' && !isHost && isMap(m.m)) {                      // 방장이 정한 맵과 총알 방식
    hostBullets = m.b === 'projectile' ? 'projectile' : 'hitscan';
    if (mode !== 'duel') enterRoom(m.m, 1);
    return;
  }
  if (mode !== 'duel') return;
  if (m.t === 'm' && !isHost) { if (receiveMatch(match, m)) onPhase(); return; }
  if (m.t === 'z' && Array.isArray(m.v) && m.v.length === 11 && m.v.every((v) => Number.isFinite(v) && v >= 0 && v < 1e6)) { report = { r: m.r, v: m.v, by: isWeapon(m.w) ? m.w : '' }; return; }
  if (m.t === 'b' && Number.isFinite(m.d)) { const b = barriers.find((q) => q.id === m.id); if (b && m.d > 0) { b.hp -= Math.min(300, m.d); if (b.mine) rs.skillHits += Math.min(300, m.d); } return; }
  if (m.t === 'x') {
    const b = m.b;
    if (m.k === 'wall' && b && Number.isInteger(b.id) && vec([b.x, b.y, b.z]) && Number.isFinite(b.yaw) && barriers.length < 16) { barriers.push(...createWall({ id: b.id, x: b.x, y: b.y, z: b.z, yaw: b.yaw }, world.solids, false)); heard(b, 40, () => sfx.wall()); }
    else if (m.k === 'bump' && m.life === life && fighting() && vitals.hp > 0) {
      slowed = SKILLS.dash.slow; sfx.bump();
      toast(bag.using ? '돌진에 맞아 회복이 끊겼어요!' : '돌진에 맞아 느려졌어요'); bag.using = null;
    } else if (m.k === 'pulse') {
      if (m.hit && m.life === life && fighting() && vitals.hp > 0) { if (cloaked(skill)) exposed = true; spottedFor = SKILLS.pulse.time; sfx.spotted(); toast('음파에 들켰어요! 2초 동안 위치가 보여요'); }
    } else if (m.k === 'frost') {                                  // 상대의 얼음이 깨졌다
      view.ripple([remote.x, remote.y + 0.9, remote.z], SKILLS.coat.radius, true); view.guard(remote, null, true); heard(remote, 40, () => sfx.frost(), 0.2);
      if (m.hit && m.life === life && fighting() && vitals.hp > 0) { hurtBy(SKILLS.coat.damage, [remote.x, remote.y, remote.z], false, '냉기 충격'); freeze(SKILLS.coat.slow, SKILLS.coat.k); }
    } else if (m.k === 'chill') {
      if (m.life === life && fighting() && vitals.hp > 0) freeze(SKILLS.coat.hitSlow, SKILLS.coat.hitK);
    } else if (m.k === 'hook') {
      heard(remote, 36, () => sfx.hook(), 0.1);
      if (m.hit && m.life === life && fighting() && vitals.hp > 0) hooked();
    }
    return;
  }
  if (m.t === 's') {
    const before = remote.deaths;
    if (receiveState(remote, m, clock()) && remote.deaths > before) { sfx.down(); toast('상대를 쓰러뜨렸어요!'); if (sim - peppered.at < 0.8) { peppered.time = 0.4; $('pellets').className = 'down'; } else { hitTimer = 0.28; $('hit').className = 'down'; } }
  } else if (m.t === 'f' && m.w === 'fist') { remote.punch = (remote.punch || 0) + 1; heard(remote, 16, () => sfx.whoosh());
  } else if (m.t === 'f' && isWeapon(m.w) && Array.isArray(m.d) && m.d.length <= 12 && m.d.every(vec)) {   // 상대가 쐈다. 여기서는 보여 주기만 한다.
    const h = remote.y + remote.h - 0.55, s = Math.sin(remote.yaw), c = Math.cos(remote.yaw), w = WEAPONS[m.w];
    const from = [remote.x + 0.16 * c - s, h, remote.z - 0.16 * s - c];
    heard(remote, 110, () => sfx.shot(m.w, 0.9, Math.hypot(remote.x - player.x, remote.z - player.z)), 0.25);
    for (const d of m.d) {
      if (m.p) bullets.push({ p: [...from], v: d.map((v) => v * w.speed), dist: 0, mine: false });
      else { view.tracer(d, from); view.burst(d, [0, 0.4, 0], 0xffe0a0, 2); }
    }
  } else if (m.t === 'n' && isThrow(m.k) && vec(m.p) && Array.isArray(m.a) && m.a.length === 2 && m.a.every(Number.isFinite)) {
    if (grenades.length < 12) { grenades.push(createThrown(m.k, m.p, m.a[0], m.a[1], false, m.c === 1)); heard(remote, 30, () => sfx.toss()); }
  } else if (m.t === 'd' && Number.isFinite(m.d)) {                // 내 투척 장비에 상대가 다쳤다
    marker(false, false); sfx.hit(); number(Math.round(Math.min(250, Math.max(0, m.d))), false, [remote.x, remote.y + remote.h * 0.7, remote.z], remote.shield > 0);
  } else if (m.t === 'h' && m.life === life && Number.isFinite(m.d)) {
    if (entered && fighting() && m.w === 'fist' && vitals.hp > 0) { shove(player, remote.yaw, WEAPONS.fist.knock, WEAPONS.fist.lift); sfx.punch(); cut = true; }
    if (entered) hurtBy(Math.min(250, Math.max(0, m.d)), [remote.x, remote.y, remote.z], false, isWeapon(m.w) ? WEAPONS[m.w].name : '', Number.isInteger(m.p) ? m.p & 3 : 0);
  } else if (m.t === 'q') tell({ t: 'r', ts: m.ts });
  else if (m.t === 'r' && Number.isFinite(m.ts)) ping = Math.min(9999, Math.max(0, Math.round(performance.now() - m.ts)));
  else if (m.t === 'i' && !isHost && Array.isArray(m.list) && Number.isInteger(m.n) && m.n > (field.n || 0)) {
    field.n = m.n;
    field.list = m.list.slice(0, RULES.maxPairs * 2).filter((q) => q && ITEMS[q.kind] && Number.isInteger(q.id) && vec([q.x, q.y, q.z]));
  } else if (m.t === 'p' && isHost) {                              // 손님이 집으려 한다. 먼저 온 사람이 갖는다.
    const kind = takeItem(field, m.id);
    if (kind) tell({ t: 'g', kind });
  } else if (m.t === 'g' && !isHost && ITEMS[m.kind]) gain(m.kind);
}
let spottedFor = 0;
const cold = { t: 0, k: 1 };                                       // 냉기에 느려진 시간과 속도 배율
function freeze(t, k) { cold.k = cold.t > 0 ? Math.min(cold.k, k) : k; cold.t = Math.max(cold.t, t); toast('냉기에 느려졌어요'); }
// 갈고리에 맞았다. 상대 앞까지 끌려가고 잠깐 거의 움직이지 못한다
function hooked() {
  const k = SKILLS.hook, dx = remote.x - player.x, dz = remote.z - player.z, d = Math.hypot(dx, dz) || 1, t = Math.min(k.time, Math.max(0, d - k.near) / k.pull);
  if (skill.phase === 'go' && skill.kind === 'dash') skill.bumped = true;
  yank = { dir: [dx / d, dz / d], t }; snared = t + k.slow; cut = exposed = true; placing = false; sfx.chain(); toast('갈고리에 걸렸어요!');
}
let matchTimer = 0, sentPhase = -1;
function sync(dt) {
  if (mode !== 'duel' || (bot ? !running() : !net.live)) return;
  sendTimer += dt; pingTimer += dt;
  if (sendTimer >= 1 / 30) { sendTimer = Math.min(sendTimer - 1 / 30, 1 / 30); tell(packState(++seq, clock(), player, vitals, life, stats.deaths, entered, bag.using, gun.w.id, { hero: settings.hero, round: roundSeen, again, phase: skill.phase, anchor: skill.anchor, loading: gun.reloading > 0 ? (gun.tactical ? 2 : 1) : 0, pouch: pouch.kind, hurt: (inj.arm > 0 ? PART.arm : 0) | (inj.leg > 0 ? PART.leg : 0) })); }
  if (pingTimer >= 1) { pingTimer = 0; tell({ t: 'q', ts: performance.now() }); }
  if (isHost) {
    matchTimer -= dt; if (matchTimer <= 0 || sentPhase !== match.q) { matchTimer = match.el > M.cap ? 0.15 : 0.5; sentPhase = match.q; tell(packMatch(match)); }
    resend -= dt;                                               // 먼저 도착해 버려진 소식이 있을 수 있어 2초마다 다시 알린다
    if (sentBullets !== settings.bullets || resend <= 0) { sentBullets = settings.bullets; resend = 2; fieldSent = null; tell({ t: 'c', b: sentBullets, m: mapId }); }
    const now = field.list.map((q) => q.id).join();
    if (now !== fieldSent) { fieldSent = now; field.n = (field.n || 0) + 1; tell({ t: 'i', n: field.n, list: field.list }); }
  }
}
function gain(kind) {
  if (kind === 'core') { vitals.shield = V.over; sfx.core(); toast('강화 셀! 보호막이 100이 됐어요'); return; }
  if (kind === 'mid') { const n = Math.min(ITEMS.mid.amount, V.shield - vitals.shield); if (n > 0) { vitals.shield += n; rs.healed += n; } sfx.core(); toast(`중형 보호막 +${Math.max(0, Math.round(n))}`); return; }
  if (kind === 'ammo') {
    for (const g of guns) g.reserve = Math.min(g.w.reserve, g.reserve + g.w.mag * 2);
    sfx.reload(0.5); toast('탄약을 채웠어요'); return;
  }
  bag[kind] = Math.min(RULES.carry, bag[kind] + 1); sfx.pickup(); toast(`${ITEMS[kind].name} 획득`);
}
const ammoFull = () => guns.every((g) => g.reserve >= g.w.reserve);

document.addEventListener('pointerlockchange', () => {
  if (!touchMode) setPlaying(document.pointerLockElement === canvas);
});
document.addEventListener('visibilitychange', () => { if (document.hidden && touchMode && playing) setPlaying(false); });

// ── 체력, 보호막, 아이템 ──
function toast(msg) { $('toast').textContent = msg; toastTimer = 1.6; }
function use(kind) {
  placing = false;
  const it = ITEMS[kind], r = useItem(bag, kind, vitals);
  if (r === 'start') { gun.reloading = 0; mouse.aim = touchMode ? false : mouse.aim; sfx.use(kind); }
  else if (vitals.hp > 0 && r === 'none') { sfx.no(); toast(`${it.name}이 없어요`.replace('붕대이', '붕대가')); }
  else if (r === 'full') { sfx.no(); toast(kind === 'cell' ? '보호막이 가득 차 있어요' : '체력이 가득 차 있어요'); }
}
function breakMine() { const el = $('broke'); el.classList.remove('on'); void el.getBoundingClientRect(); el.classList.add('on'); }
function takeHit(amount, from) {
  const r = damage(vitals, amount);
  if (!r) return;
  if (r.toIce) { rs.skillHits += r.toIce; if (r.shattered && !r.down) shatter(); }
  hurt = 1; hurtFrom = from; cut = true;
  if (r.broke) breakMine();
  if (r.down) { stats.deaths++; rs.lost = !!bag.using; bag.using = null; mouse.aim = false; sfx.dead(); }
  else if (r.broke) sfx.shieldBreak();
  else if (r.toHp) sfx.hurt(); else if (!r.shattered) sfx.hurtShield();
}
function respawn() {
  Object.assign(player, createPlayer(world.spawns[side])); life++;
  Object.assign(bag, createBag()); equipLoadout(); blind = gas = 0; touchLow = false;
  prev.x = player.x; prev.y = eyeY(player); prev.z = player.z;
  recoil = 0; slowed = snared = spottedFor = 0; yank = null; quick = null; cold.t = 0; exposed = false; placing = false; inj = createInjury(); if (mode !== 'duel') sfx.respawn();
}
function clearField() { bullets = []; grenades = []; zones = []; barriers = []; landed.clear(); wallHits.clear(); }

// ── 라운드 ── 방장이 진행을 계산하고, 두 컴퓨터가 단계가 바뀔 때 같은 일을 한다.
function onPhase() {
  if (match.round !== roundSeen && match.ph !== 'wait') startRound();
  if (match.ph === 'prep') { again = false; if (match.score[0] + match.score[1] === 0 && !match.tie) swaps = M.swaps; roundHero = settings.hero; drawLoadout(); sfx.ready(); }
  else if (match.ph === 'fight') { if (settings.hero !== roundHero) { swaps--; roundHero = settings.hero; } drawLoadout(); sfx.go(); toast('싸움 시작!'); }
  else if (match.ph === 'end') {
    const w = Object.values(WEAPONS).find((q) => q.name === rs.by);
    tell({ t: 'z', r: match.round, w: w?.id, v: [rs.taken, rs.shots, rs.hits, rs.parts.head, rs.healed, rs.skill, rs.skillHits, Math.round(Math.max(0, vitals.hp) + vitals.shield), rs.parts.torso, rs.parts.arm, rs.parts.leg] });
    if (match.winner === side) sfx.win(); else if (match.winner >= 0) sfx.lose();
  }
}
function startRound() {
  roundSeen = match.round; Object.assign(vitals, createVitals()); respawn(); clearField();
  rs = freshRound(); coreSeen = capSeen = false; capWas = ''; zoneTick = 0; hurt = 0; hurtFrom = null; asked.clear(); freshShot = 0; emptyLock = false;
  if (report && report.r !== match.round) report = null;
  if (isHost) Object.assign(field, { list: [], timer: RULES.first, core: null });
}
function rematch() { if (match.ph === 'over' && !again) { again = true; sfx.pickup(); } }
function runMatch(dt) {
  if (isHost) {
    if (stepMatch(match, dt, { ready: [entered, remote.ready], dead: [vitals.hp <= 0, remote.hp <= 0 && remote.round === match.round], again: [again, remote.again],
      at: [player, remote], life: [vitals.hp + vitals.shield, remote.hp + remote.shield] })) onPhase();
  } else if (match.ph === 'fight') match.el += dt; else match.t = Math.max(0, match.t - dt);
  if (!fighting()) { vitals.protect = 0.2; return; }
  if (match.el >= M.cap && !capSeen) { capSeen = true; sfx.go(); toast(`중앙 점령전! 가운데 원을 ${M.capTime}초 먼저 차지하면 이겨요`); toastTimer = 4; }
  const now = holder(match), key = `${now}${contested(match)}`; if (key !== capWas) { capWas = key; if (match.el >= M.cap && now >= 0) (now === side ? sfx.ready : sfx.no)(); }
  const core = field.list.some((q) => q.kind === 'core');
  if (core && !coreSeen) { sfx.ready(); toast('중앙에 강화 셀이 나왔어요'); }
  coreSeen = core;
  if (Math.abs(match.el - (M.hold - 5)) < dt / 2) toast('5초 뒤부터 구역이 좁아져요');
  if (vitals.hp > 0 && outside(match, player, world.reach)) {
    if ((zoneTick -= dt) <= 0) { zoneTick = M.tick; takeHit(M.damage, null); if (vitals.hp <= 0) rs.by = '구역'; }
  } else zoneTick = Math.min(zoneTick, 0.3);
}

// ── 스킬 ──
let placing = false;                                               // 얼음 장벽 자리를 고르는 중
const wallAim = () => wallSpot(player, world.solids, 0, wallAhead(player, eyeY(player) - player.y, world.solids));
function place(ok) {
  if (!ok) { placing = false; sfx.no(); toast('얼음 장벽을 취소했어요'); return; }
  cast(true);
}
function cast(now = false) {
  if (vitals.hp <= 0 || frozen() || climb > 0.5) return;
  if (skill.kind === 'wall' && !now && skill.cd <= 0) { if (placing) place(false); else { placing = true; mouse.fire = mouse.aim = false; bag.using = null; sfx.swap(); } return; }
  const k = SKILLS[skill.kind], r = startSkill(skill, player, eye(), world.solids);
  if (r === 'cd') { sfx.no(); toast(`${k.name} ${Math.ceil(skill.cd)}초 뒤에 쓸 수 있어요`); }
  else if (r === 'far') { sfx.no(); toast('와이어를 걸 곳이 없어요. 26m 안의 벽이나 지붕을 바라보세요'); }
  else if (r === 'air') { sfx.no(); toast('얼음 장벽은 땅에 서 있을 때만 세울 수 있어요'); }
  if (r !== 'ok') return;
  bag.using = null; rs.skill++; cut = false;
  if (skill.kind === 'wall') {
    placing = false; const b = { ...wallAim(), id: side * 1e6 + ++barrierId * 8 }; barriers.push(...createWall(b, world.solids, true)); sfx.wall();
    if (mode === 'duel') tell({ t: 'x', k: 'wall', b });
  } else if (skill.kind === 'wire') sfx.wire(); else if (skill.kind === 'dash') sfx.charge(); else if (skill.kind === 'cloak') sfx.charge();
}
function reveal() { if (cloaked(skill)) exposed = true; }                // 공격하면 은신이 풀린다
function stepSkills(dt) {
  const hidden = cloaked(skill);
  if (cut && skill.kind === 'wire' && skill.phase) { toast('와이어가 끊겼어요!'); sfx.snap(); }
  if (skill.kind === 'wire' && skill.phase === 'go' && pressed.jump) cut = true;      // 점프로 줄을 놓는다
  const s = stepSkill(skill, player, dt, (cut && skill.kind === 'wire') || exposed || vitals.hp <= 0); cut = exposed = false;
  if (s.event === 'go') { if (skill.kind === 'dash') { sfx.dash(); if (vitals.hp > 0) vitals.shield = Math.max(vitals.shield, Math.min(V.shield, vitals.shield + SKILLS.dash.shield)); } else if (skill.kind === 'cloak') sfx.cloak(); else if (skill.kind === 'coat') { if (vitals.hp > 0) { vitals.ice = SKILLS.coat.ice; sfx.coat(); } } else if (skill.kind === 'pulse') sonar(); else if (skill.kind === 'hook') throwHook(); else sfx.pull(); }
  if (hidden && !cloaked(skill)) sfx.uncloak();
  if (vitals.ice > 0 && !coated(skill)) { vitals.ice = 0; toast('얼음 코팅이 끝났어요'); }          // 시간이 다 되면 남은 얼음은 사라진다
  cold.t = Math.max(0, cold.t - dt); snared = Math.max(0, snared - dt); spottedFor = Math.max(0, spottedFor - dt); if (yank && (yank.t -= dt) <= 0) yank = null;
  if (s.event === 'ready') sfx.pickup();
  if (skill.kind === 'dash' && skill.phase === 'go' && !skill.bumped) for (const f of foes()) {
    if (f.hp <= 0 || Math.hypot(f.x - player.x, f.z - player.z) > 1.15 || Math.abs(f.y - player.y) > 1.5) continue;
    skill.bumped = true; rs.skillHits++; sfx.bump(); marker(false, false); view.burst([f.x, f.y + 1, f.z], [0, 0.5, 0], 0xffb060, 12);
    if (f === remote) { tell({ t: 'x', k: 'bump', life: remote.life }); toast(remote.using ? '회복을 끊었어요!' : '돌진 명중!'); } else { f.stun = Math.max(f.stun, 1.5); shoveTarget(f, Math.atan2(-skill.dir[0], -skill.dir[1]), 6, 2); toast('돌진 명중!'); }
  }
  slowed = Math.max(0, slowed - dt);
  for (const [b, d] of wallHits) { b.hp -= d; if (mode === 'duel') tell({ t: 'b', id: b.id, d }); }
  wallHits.clear();
  barriers = barriers.filter((b) => { b.age += dt; if (b.hp > 0 && b.age < SKILLS.wall.time) return true; if (b.hp <= 0 || b.i === 2) heard(b, 40, () => sfx.shatter()); for (const h of [0.6, 1.5, 2.4]) view.burst([b.x, b.y + h, b.z], [0, 0.4, 0], 0xc9efff, b.hp <= 0 ? 12 : 5); return false; });
  world.solids.barriers = barriers;
  return s;
}

// 음파 수류탄을 던진다. 닿은 자리에서 ping이 울린다
function sonar() {
  const p = round(eye()), a = round([player.yaw, player.pitch]); grenades.push(createThrown('sonar', p, a[0], a[1], true)); sfx.toss();
  if (mode === 'duel') tell({ t: 'n', k: 'sonar', p, a, c: 0 });
}
function echo(g) {
  const k = SKILLS.pulse; view.ripple(g.p, k.range); heard({ x: g.p[0], y: g.p[1], z: g.p[2] }, 45, () => sfx.sonar(), 0.2); if (!g.mine) return;
  const hits = foes().filter((f) => f.hp > 0 && Math.hypot(f.x - g.p[0], f.y + 0.9 - g.p[1], f.z - g.p[2]) <= k.range); for (const f of hits) f.spotted = k.time;
  if (hits.length) { rs.skillHits++; sfx.pickup(); toast('찾았어요! 2초 동안 벽 너머로 보여요'); } else toast('음파 안에 상대가 없어요');
  if (mode === 'duel') tell({ t: 'x', k: 'pulse', hit: hits.length ? 1 : 0, life: remote.life });
}
// 얼음 코팅이 피해로 깨졌다. 둘레의 상대가 다치고 느려진다
function shatter() {
  const k = SKILLS.coat, c = [player.x, player.y + 0.9, player.z]; skill.phase = null; vitals.ice = 0;
  sfx.frost(); view.ripple(c, k.radius, true); toast('얼음이 깨지며 냉기가 퍼졌어요!');
  const near = foes().filter((f) => { const d = [f.x - c[0], f.y + 0.9 - c[1], f.z - c[2]], len = Math.hypot(...d), h = len > 0.1 && rayShot(c, d.map((v) => v / len), world.solids); return f.hp > 0 && len <= k.radius && !(h && h.t < len - 0.1); });
  for (const f of near) if (f !== remote) { wound(f, k.damage, 'torso', [f.x, f.y + 1.2, f.z]); f.chill = k.slow; f.chillK = k.k; }
  if (mode === 'duel') { if (near.length) remote.chill = k.slow; tell({ t: 'x', k: 'frost', hit: near.length ? 1 : 0, life: remote.life }); }
}
// 얼음이 덮인 동안 처음 맞힌 상대를 느리게 한다
function counter(f) {
  if (!coated(skill) || skill.struck) return; const k = SKILLS.coat; skill.struck = true; f.chill = k.hitSlow; f.chillK = k.hitK; toast('냉기로 상대를 느리게 했어요');
  if (f === remote) tell({ t: 'x', k: 'chill', life: remote.life });
}
function throwHook() {
  const r = castHook(eye(), player.yaw, player.pitch, foes(), world.solids, SKILLS.hook); skill.anchor = r.point; sfx.hook();
  if (r.target) { rs.skillHits++; marker(false, false); sfx.chain(); toast('갈고리 명중!'); if (r.target !== remote) { pullTarget(r.target, player, SKILLS.hook); r.target.stun = Math.max(r.target.stun, 1.3); } } else view.burst(r.point, [0, 0.4, 0], 0xcfe0ee, 6);
  if (mode === 'duel') tell({ t: 'x', k: 'hook', hit: r.target ? 1 : 0, life: remote.life });
}

// ── 상대의 소리 ── 거리와 방향에 따라 들린다. 회복은 멀리서도 또렷하게, 걷거나 앉으면 발소리가 작아진다.
function heard(q, range, play, least = 0) {
  const dx = q.x - player.x, dz = q.z - player.z, d = Math.hypot(dx, dz, (q.y - player.y) * 1.5), vol = Math.max(least, (1 - d / range) ** 1.4 || 0);
  if (d < range || least) spatial(d < 0.5 ? 0 : (dx * Math.cos(player.yaw) - dz * Math.sin(player.yaw)) / d, vol, play);
}
function listen(dt) {
  const r = remote, e = ears;
  if (r.ready && r.round === e.round && r.life === e.life && e.shield > 0 && r.shield === 0) { view.guard(r, null, true); heard(r, 40, () => sfx.shieldBreak(), 0.5); }     // 상대의 보호막이 깨졌다
  Object.assign(e, { shield: r.shield, round: r.round, life: r.life });
  if (!r.ready || r.hp <= 0) return;
  if (!r.air && !r.sliding && !r.low && r.speed > 2 && !r.cloaked) { e.step += r.speed * dt; if (e.step > 2.7) { e.step = 0; const loud = r.speed > 5.5; heard(r, loud ? 28 : 12, () => sfx.footstep(loud)); } }
  if (r.sliding && !e.slide) heard(r, 28, () => sfx.slide());
  if (r.climbing && !e.climb) heard(r, 24, () => sfx.slide());
  if (r.w !== e.w && e.w) heard(r, 20, () => sfx.swap());
  if (r.loading && !e.loading) heard(r, 16, () => sfx.part('out')); else if (!r.loading && e.loading && r.w === e.w) heard(r, 16, () => sfx.part('bolt'));
  if (r.wind && !e.wind) heard(r, 36, () => (r.hero === 'rush' ? sfx.charge() : r.hero === 'swift' ? sfx.wire() : r.hero === 'shade' ? sfx.charge() : null));
  if (r.go && !e.go && r.hero === 'shade') heard(r, 24, () => sfx.cloak()); if (r.go && !e.go && r.hero === 'guard') heard(r, 36, () => sfx.coat());
  if (r.go && !e.go && (r.hero === 'rush' || r.hero === 'swift')) heard(r, 36, () => (r.hero === 'rush' ? sfx.dash() : sfx.pull()));
  if (e.hid && !r.cloaked) heard(r, 24, () => sfx.uncloak()); e.hid = r.cloaked;
  if (r.using !== e.using) { e.heal = e.time = 0; }
  if (r.using) { e.time += dt; if ((e.heal -= dt) <= 0) { e.heal = r.using === 'bandage' ? 0.62 : 0.42; heard(r, 34, () => sfx.heal(r.using, Math.min(1, e.time / ITEMS[r.using].time))); } }
  Object.assign(e, { slide: r.sliding, climb: r.climbing, wind: r.wind, go: r.go, w: r.w, using: r.using, loading: r.loading });
}

// ── 무기 ──
let skillRound = 0, lowering = 0, shownGun = 'ar';
const hold = { p: [0, 0, 0], r: [0, 0, 0] };                       // 장전 동작으로 움직인 총의 자리
let nadeAt = 9, lastGun = 0;                                           // 투척물을 던진 뒤 지난 시간, 던지고 돌아갈 무기
const shotCue = { t: 9, gun: null };                                // 쏜 뒤 지난 시간. 다음 발 준비 소리와 움직임에 쓴다
const jab = { t: 9, n: -1, hit: 0, lunge: 0, dir: [0, 0] };          // 주먹을 뻗은 뒤 지난 시간, 몇 번째인지, 맞혔는지, 파고드는 시간과 방향
function equipLoadout() {
  const q = loadout();
  guns = [createGun(WEAPONS[q.primary]), createGun(WEAPONS[q.secondary]), createGun(WEAPONS.fist), createGun(WEAPONS.nade)]; gun = guns[0]; shotCue.gun = null; lastGun = 0; gun.cd = gun.w.equip; lowering = 0; jab.t = 9; shownGun = gun.w.id;
  Object.assign(pouch, { kind: q.throwable, ready: true, cd: 0, release: 0 });
  if (skill.kind !== hero().skill || mode !== 'duel' || roundSeen !== skillRound) { skill = createSkill(hero().skill); skillRound = roundSeen; }
  view.setGun(gun.w.id); aim = 0; drawn = 0; if (running()) sfx.draw();
}
// 어떤 무기를 들고 있어도 바로 주먹을 치고 원래 무기로 돌아온다
let quick = null, meleeCd = 0;
function swing() { Object.assign(jab, { t: 0, n: jab.n + 1, hit: 0 }); lunge(); sinceShot = 0; sfx.whoosh(); reveal(); if (mode === 'duel') tell({ t: 'f', w: 'fist', d: [] }); }
function quickMelee() {
  if (vitals.hp <= 0 || frozen() || climb > 0.5 || casting(skill) || quick || meleeCd > 0 || bag.after > 0 || pouch.release > 0) return;
  placing = false; bag.using = null; gun.reloading = 0; meleeCd = WEAPONS.fist.interval;
  if (gun.w.id !== 'fist') { quick = { back: gun }; gun = guns[2]; lowering = 0; shownGun = 'fist'; view.setGun('fist'); drawn = 1; aim = 0; }
  gun.cd = gun.w.interval; swing();
}
function endQuick() {
  gun = quick.back; quick = null; gun.cd = Math.max(gun.cd, 0.2); shownGun = gun.w.id; view.setGun(shownGun); drawn = 0.55; racked = true; lowered = 0;
}
let soft = false;                                                  // 투척물을 약하게 던질지
function switchPower() { soft = !soft; sfx.click('ready', 0.5); toast(soft ? '약하게 던져요' : '세게 던져요'); }
function swapTo(i) {
  if (quick) { if (i === 2) { quick = null; return; } gun = quick.back; quick = null; }
  if (vitals.hp <= 0 || gun === guns[i] || (gun.w.thrown && pouch.release > 0)) return;
  if (i === 3 && !pouch.ready) { noThrow(); return; }
  if (i === 3 && !gun.w.thrown) lastGun = guns.indexOf(gun);
  placing = false; bag.using = i === 3 ? null : bag.using;
  gun.reloading = 0; gun = guns[i]; gun.cd = Math.max(gun.cd, HOLSTER + gun.w.equip); lowering = HOLSTER; jab.t = 9;     // 들고 있던 것을 먼저 내린다
  aim = 0; emptyLock = false; if (touchMode) mouse.aim = false;
  sfx.holster();
}
function reload() {
  if (vitals.hp <= 0 || bag.using || bag.after > 0 || player.climbing || player.vault) return;
  if (startReload(gun) && gun.w.shell) sfx.part('lid');
  else if (gun.reserve === 0 && gun.ammo < gun.w.mag) { sfx.no(); toast('예비 탄약이 없어요. 탄약 상자를 찾아보세요'); }
}
function noThrow() { sfx.no(); toast(pouch.cd > 0 ? `${THROWS[pouch.kind].name}은 ${Math.ceil(pouch.cd)}초 뒤에 다시 쓸 수 있어요` : '한 번만 쓸 수 있어요. 다음 라운드에 다시 생겨요'); }
function toss() {
  if (vitals.hp <= 0 || bag.using || bag.after > 0 || climb > 0.5 || frozen()) return;
  if (!pouch.ready) { if (pouch.release <= 0) noThrow(); return; }
  if (gun.w.thrown && lowering > 0) return;
  placing = false; pouch.near = soft; reveal();
  pouch.ready = false; pouch.cd = THROWS[pouch.kind].cooldown; pouch.release = THROW.delay; gun.reloading = 0; if (gun.w.thrown) nadeAt = 0; else lowered = 1;
}
function startChallenge() { if (mode === 'range') { challenge.left = 30; challenge.downs = 0; toast('30초 도전 시작!'); } }
const eye = () => [player.x, eyeY(player), player.z];
const round = (a) => a.map((v) => Math.round(v * 1000) / 1000);
const foes = () => (mode === 'duel' ? (remote.ready ? [remote] : []) : targets);

function stepThrowables(dt, alive) {
  if (pouch.cd > 0 && (pouch.cd -= dt) <= 0) { pouch.cd = 0; pouch.ready = true; sfx.pickup(); }
  if (pouch.release > 0 && (pouch.release -= dt) <= 0 && alive) {
    const p = round(eye()), a = round([player.yaw, player.pitch]);
    grenades.push(createThrown(pouch.kind, p, a[0], a[1], true, pouch.near)); sfx.toss(); nadeAt = 0;
    if (mode === 'duel') tell({ t: 'n', k: pouch.kind, p, a, c: pouch.near ? 1 : 0 });
  }
  for (const g of grenades) if (g.kind === 'frag') { const k = g.age / THROWS.frag.fuse; if ((g.tick = (g.tick ?? 0.2) - dt) <= 0) { g.tick = 0.34 - k * 0.24; heard({ x: g.p[0], y: g.p[1], z: g.p[2] }, 26, () => sfx.tick(k)); } }
  grenades = grenades.filter((g) => { if (!stepThrown(g, world.solids, dt)) return true; pop(g); return false; });
  zones = zones.filter((z) => (z.age += dt) < THROWS[z.kind].time);

  let inGas = false; burn -= dt;
  const tickFire = burn <= 0; if (tickFire) burn = 0.25;
  for (const z of zones) {
    if (z.kind === 'smoke') continue;
    if (alive && inZone(z, player.x, player.y, player.z, world.solids)) {
      if (z.kind === 'tear') inGas = true;
      else if (tickFire) hurtBy(THROWS.fire.dps * 0.25, [z.x, z.y, z.z], z.mine);
    }
    for (const t of targets) if (t.hp > 0 && inZone(z, t.x, t.y, t.z, world.solids)) {
      if (z.kind === 'tear') t.stun = Math.max(t.stun, 0.5); else if (tickFire) wound(t, THROWS.fire.dps * 0.25, 'torso', [t.x, t.y + 1.2, t.z]);
    }
  }
  gas += ((inGas ? 1 : 0) - gas) * (1 - Math.exp(-(inGas ? 5 : 1.2) * dt));
  blind = Math.max(0, blind - dt);
}
function hurtBy(amount, from, mine, by = '투척 장비', parts = 0) {
  const before = vitals.hp + vitals.shield, hp = vitals.hp, was = { ...inj };
  takeHit(amount, from); injure(inj, parts, vitals.hp > 0 ? hp - vitals.hp : 0);
  if (inj.leg > 0 && !was.leg) toast('다리를 다쳐 느려졌어요'); else if (inj.arm > 0 && !was.arm) toast('팔을 다쳐 조준이 흔들려요');
  const lost = before - vitals.hp - vitals.shield;
  if (mine || lost <= 0) return;
  rs.taken += lost; rs.by = by;
  if (mode === 'duel' && by === '투척 장비') tell({ t: 'd', d: lost });
}
function pop(g) {
  bot?.pop(g);
  const k = THROWS[g.kind];
  if (g.kind === 'sonar') { echo(g); return; }
  if (hasZone(g.kind)) { const z = createZone(g, world.solids); zones.push(z); if (g.kind === 'fire') { sfx.burn(); view.explode(g.p, 1.6, 0xff8a3a); } else sfx.gas(); return; }
  if (g.kind === 'frag') {
    sfx.boom(); view.explode(g.p, 3.2, 0xffc45e);
    for (const t of targets) { const d = t.hp > 0 && blastDamage(g.p, t, world.solids); if (d) wound(t, d, 'torso', [t.x, t.y + 1.4, t.z]); }
    if (g.mine) for (const b of barriers) { const d = blastIce(g.p, b); if (d) wallHits.set(b, (wallHits.get(b) || 0) + d); }
    const mine = blastDamage(g.p, player, world.solids) * (g.mine ? 0.5 : 1);        // 내 수류탄에는 절반만 다친다
    if (mine && (mode !== 'duel' || entered)) hurtBy(mine, g.p, g.mine);
    return;
  }
  sfx.bang(); view.explode(g.p, 1.2, 0xffffff);
  for (const t of targets) { const a = flashAmount(g.p, [t.x, t.y + 1.6, t.z], Math.atan2(t.x - player.x, t.z - player.z), 0, world.solids, zones); if (a > 0.1) t.stun = Math.max(t.stun, a * k.time * 1.4); }
  const a = vitals.hp > 0 ? flashAmount(g.p, eye(), player.yaw, player.pitch, world.solids, zones) : 0;
  if (a > 0.05) { blind = Math.max(blind, a * k.time); sfx.ring(a); }
}

// ── 한 틱 ──
function fire() {
  const w = gun.w, aiming = aim > 0.6, spread = spreadOf(gun, player, aiming, inj.arm > 0 ? 1 : 0), origin = eye();
  stats.shots++; rs.shots++; sfx.shot(w.id); sinceShot = 0; shotCue.t = 0; shotCue.gun = gun;
  const shot = { hit: false, head: false };
  const dirs = Array.from({ length: w.pellets }, () => scatter(player.yaw, player.pitch, spread)), dots = w.pellets > 1 ? dirs.map(onScreen) : [];
  reveal();
  if (w.flies || bulletMode() === 'projectile') {
    dirs.forEach((d, i) => bullets.push({ w, p: [...origin], v: d.map((v) => v * w.speed), dist: 0, mine: true, shot, dot: dots[i] }));
    if (mode === 'duel') tell({ t: 'f', w: w.id, p: 1, d: dirs.map(round) });
  } else {
    const rs = dirs.map((d) => trace(origin, d, foes(), world.solids));
    rs.forEach((r, i) => { view.tracer(r.point); land(w, r, shot, dots[i]); });
    if (mode === 'duel') tell({ t: 'f', w: w.id, d: rs.map((r) => round(r.point)) });
  }
  gun.bloom = Math.min(w.bloomMax, gun.bloom + w.bloom);
  const k = recoilOf(gun, aiming); if (inj.arm > 0) { k.up *= INJURY.arm.kick; k.side *= INJURY.arm.kick; }
  player.pitch = Math.min(1.55, player.pitch + k.up); player.yaw += k.side;
  recoil += k.up * 0.6; kick = 1;
  view.flash.visible = true; view.flash.rotation.z = Math.random() * 3; view.flash.scale.setScalar((0.6 + Math.random() * 0.6) * (1 - 0.6 * aim));
}
// 가까운 상대를 향해 주먹과 함께 파고든다
function lunge() {
  const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw); let to = null, near = 4;
  for (const f of foes()) { const x = f.x - player.x, z = f.z - player.z, d = Math.hypot(x, z); if (f.hp > 0 && d < near && Math.abs(f.y - player.y) < 1.4 && (x * fx + z * fz) / (d || 1) > 0.86) { near = d; to = [x / d, z / d]; } }
  if (to && near > 1.25) Object.assign(jab, { lunge: Math.min(0.17, (near - 1.15) / 10), dir: to });
}
function strike() {
  const w = gun.w, r = punch(eye(), player.yaw, player.pitch, w.reach, foes(), world.solids);
  if (r.barrier) { wallHits.set(r.barrier, (wallHits.get(r.barrier) || 0) + w.body); view.burst(r.point, r.normal, 0xc9efff, 5); sfx.punch(); jab.hit = 1; view.slam(r.point, 0xd8f3ff); return; }
  if (r.target) { sfx.punch(); jab.hit = 1; view.slam(r.point); view.burst(r.point, r.dir.map((v) => -v * 0.4), 0xfff0c8, 10); land(w, r, { hit: false, head: false }); if (r.target !== remote) { r.target.stun = Math.max(r.target.stun, 0.6); shoveTarget(r.target, player.yaw, w.knock, w.lift); } }
  else if (r.wall) { sfx.punch(); jab.hit = 0.5; view.slam(r.point, 0xd9c9a8); view.burst(r.point, r.normal, 0xd9c9a8, 3); }
}
// 총알 하나가 닿았다. 산탄처럼 여러 발이 한꺼번에 맞으면 틱 끝에서 합쳐서 처리한다.
function land(w, r, shot, dot) {
  if (r.barrier) { view.burst(r.point, r.normal, 0xc9efff, 3); wallHits.set(r.barrier, (wallHits.get(r.barrier) || 0) + damageAt(w, 'torso', r.dist)); return; }
  if (r.wall) { view.mark(r.point, r.normal); view.burst(r.point, r.normal, 0xffe0a0, w.pellets > 1 ? 2 : 4); }
  if (!r.target) return;
  const head = r.part === 'head';
  if (!shot.hit) { shot.hit = true; stats.hits++; rs.hits++; }
  if (head && !shot.head) { shot.head = true; stats.heads++; rs.heads++; }
  const h = landed.get(r.target) || { dmg: 0, by: { head: 0, torso: 0, arm: 0, leg: 0 }, point: r.point, dir: r.dir, shot, dots: [] }, d = damageAt(w, r.part, r.dist);
  h.dmg += d; h.by[r.part] += d; if (dot) h.dots.push([...dot, head]); landed.set(r.target, h);
}
// part: 가장 크게 다친 부위. parts: 부상을 입힐 만큼 맞은 부위(팔 1, 다리 2)
function wound(target, dmg, part, point, dir = [0, 0, 0], parts = 0, hit = null) {
  const head = part === 'head';
  if (target === remote && remote.protect > 0) return;
  // 대결에서는 맞은 쪽 컴퓨터가 체력을 계산하고, 여기서는 표시만 한다.
  const result = target === remote ? { toIce: Math.min(remote.ice, dmg), toShield: remote.ice >= dmg ? 0 : remote.shield, down: false, broke: remote.shield > 0 && remote.shield <= dmg - remote.ice } : damage(target, dmg);
  if (!result) return;
  if (target === remote) tell({ t: 'h', d: dmg, life: remote.life, w: gun.w.id, p: parts });
  target.flash = 0.09;
  if (result.toShield > 0) view.guard(target, point, result.broke && target !== remote);          // 상대의 보호막이 깨지는 효과는 상대가 알려 온 값으로 낸다(listen)
  view.burst(point, dir.map((v) => -v * 0.5), result.toIce ? 0xd8f3ff : result.toShield ? 0x5fd0ff : head ? 0xffc23d : 0xffffff, 6);
  const { down } = result;
  if (down) { stats.downs++; if (challenge.left > 0) challenge.downs++; sfx.down(); } else if (result.broke && target !== remote) sfx.shieldBreak(); else if (head) sfx.head(); else if (result.toIce || result.toShield) sfx.shieldHit(); else sfx.hit();
  if (hit?.dots.length) pellets(hit, down); else marker(down, head);
  number(Math.round(dmg), head, point, result.toShield > 0 || result.toIce > 0, { arm: '팔', leg: '다리' }[part]);
}
function marker(down, head) { hitTimer = down ? 0.28 : 0.13; $('hit').className = down ? 'down' : head ? 'head' : ''; }
// 산탄총은 X 대신, 맞은 알갱이를 조준점 주위의 실제로 퍼진 자리에 점으로 보여 준다. 머리에 맞은 알갱이는 노란색
const peppered = { shot: null, time: 0, at: -9 };
function onScreen(d) {                                            // 쏜 순간 화면 가운데에서 떨어진 거리(px)
  const sy = Math.sin(player.yaw), cy = Math.cos(player.yaw), sp = Math.sin(player.pitch), cp = Math.cos(player.pitch), k = innerHeight / 2 / Math.tan((view.camera.fov * Math.PI) / 360);
  const f = -d[0] * sy * cp + d[1] * sp - d[2] * cy * cp; return [((d[0] * cy - d[2] * sy) / f) * k, (-(d[0] * sy * sp + d[1] * cp + d[2] * cy * sp) / f) * k];
}
function pellets(hit, down) {
  if (peppered.shot !== hit.shot) { $('pellets').replaceChildren(); $('pellets').className = ''; peppered.shot = hit.shot; }
  for (const [x, y, head] of hit.dots) { const e = document.createElement('i'); e.style.left = `${x}px`; e.style.top = `${y}px`; if (head) e.className = 'head'; $('pellets').append(e); }
  if (down) $('pellets').className = 'down'; peppered.time = 0.4; peppered.at = sim;
}
const nums = $('numbers');
function number(dmg, head, point, shield, label = '') {
  const v = view.camera.position.clone().fromArray(point).project(view.camera);
  const el = document.createElement('b');
  el.textContent = dmg; if (label) { const t = document.createElement('small'); t.textContent = ` ${label}`; el.append(t); } el.className = `${head ? 'head' : ''} ${shield ? 'shield' : ''}`;
  el.style.left = `${(v.x + 1) * 50 + 1.5 + Math.random() * 2}%`;
  el.style.top = `${(1 - v.y) * 50 - 3 - Math.random() * 3}%`;
  nums.append(el); setTimeout(() => el.remove(), 600);
}

function tick(dt) {
  prev.x = player.x; prev.y = eyeY(player); prev.z = player.z;
  if (mode === 'duel') { runMatch(dt); listen(dt); }
  if (stepVitals(vitals, dt, mode !== 'duel')) respawn();
  sim += dt; bot?.step(dt); stepInjury(inj, dt);
  const alive = vitals.hp > 0, still = frozen();
  if (alive && mouse.fire && freshShot > 0 && bag.using) bag.using = null;     // 쏘면 아이템 사용이 취소된다
  const on = (k) => (alive && held.has(k) ? 1 : 0);
  sinceShot += dt;
  const aiming = alive && mouse.aim && !gun.w.melee && gun.reloading === 0 && !bag.using && bag.after <= 0 && pouch.release <= 0 && !placing;
  touching = Math.max(0, touching - dt); assistSlow = 1;
  if (alive && touchMode && settings.assist) {
    const a = aimAssist(eye(), player.yaw, player.pitch, foes(), world.solids, zones, dt);
    assistSlow = a.slow;
    if (touching > 0 || mouse.fire || touch.stick.active) { player.yaw += a.yaw; }
  }
  // 달리기를 켜 두면 스틱을 조금만 밀어도 그 방향으로 전력으로 달리고, 놓으면 멈춘다. 끄면 민 만큼만 걷는다.
  const st = touch.stick, tilt = Math.hypot(st.x, st.y), stick = !alive || tilt < 0.12 ? 0 : settings.run ? 1 / tilt : 0.6;
  let fwd = on('fwd') - on('back'), sideways = on('right') - on('left');
  const brisk = runOn(), len = Math.hypot(fwd, sideways), pace = len ? (brisk ? 1 : 0.6) / len : 0;
  fwd = fwd * pace + st.y * stick; sideways = sideways * pace + st.x * stick;
  if (still) { fwd = sideways = 0; pressed.jump = pressed.low = false; }
  const cast = stepSkills(dt); jab.lunge = alive && gun.w.melee ? Math.max(0, jab.lunge - dt) : 0;
  if (touchLow && !player.sliding && player.slideCd > 0.6) touchLow = false;       // 터치 슬라이딩은 끝나면 저절로 일어선다
  stepPlayer(player, {
    fwd, side: sideways,
    scale: gun.w.move * (1 - 0.35 * gas) * cast.scale * Math.min(snared > 0 ? HOOKED : slowed > 0 ? SLOWED : 1, cold.t > 0 ? cold.k : 1) * (inj.leg > 0 ? INJURY.leg.slow : 1), auto: touchMode, noSlide: inj.leg > 0, force: (yank ? [yank.dir[0] * SKILLS.hook.pull, null, yank.dir[1] * SKILLS.hook.pull] : cast.force) || (jab.lunge > 0 && !cast.rope ? [jab.dir[0] * 10, null, jab.dir[1] * 10] : null), rope: cast.rope,
    jump: alive && pressed.jump, low: !alive || held.has('low') || touchLow, lowPress: alive && pressed.low, aim: aiming || !!bag.using || bag.after > 0,
  }, world.solids, dt);
  pressed.jump = pressed.low = false;
  if (player.jumped) sfx.jump();
  if (player.padded) sfx.pad();
  if (player.landed > 4 && !cast.force) { sfx.land(player.landed); dip = Math.min(1, player.landed / 14); }
  if (player.climbing) { if (climb < 1 || (grabbed += dt) > 0.26) { grabbed = 0; sfx.footstep(false); } }
  climb = player.climbing ? 1 : Math.max(0, climb - dt * 4);
  const swift = alive && player.grounded && !player.sliding && !player.low && fwd > 0.6 && brisk && !aiming && sinceShot > 0.35 && gun.reloading === 0 && !bag.using && bag.after <= 0;
  sprint += ((swift ? 1 : 0) - sprint) * (1 - Math.exp(-(swift ? 9 : 20) * dt));
  if (player.slideStart) sfx.slide();

  const speed = Math.hypot(player.vx, player.vz);
  if (player.grounded && !player.sliding && speed > 2) {
    bob += speed * dt * 1.25; sinceStep += speed * dt;
    if (sinceStep > 2.7) { sinceStep = 0; sfx.step(); }
  }
  aim += ((aiming ? 1 : 0) - aim) * (1 - Math.exp(-gun.w.ads * dt));
  if (gas > 0.05 && alive) { const s = performance.now() / 1000; player.yaw += Math.sin(s * 2.3) * 0.05 * gas * dt; player.pitch += Math.cos(s * 3.1) * 0.05 * gas * dt; }
  const back = recoil * (1 - Math.exp(-9 * dt));       // 반동이 일부 되돌아온다
  recoil -= back; if (!mouse.fire) player.pitch -= back;

  freshShot = Math.max(0, freshShot - dt);
  const canFire = alive && !still && !casting(skill) && !emptyLock && pouch.release <= 0 && !bag.using && bag.after <= 0 && climb < 0.5 && !placing;
  if (placing && !alive) placing = false;
  // 터치에서는 버튼을 누르고 있으면 단발 총도 간격에 맞춰 계속 나간다.
  if (gun.reloading > 0 && (player.climbing || player.vault)) { gun.reloading = 0; toast('벽을 타서 장전이 끊겼어요'); }
  // 탄창이 비면 저절로 재장전한다. 벽을 타거나 회복하는 중이면 끝난 뒤에 시작한다
  if (alive && !still && gun.ammo === 0 && gun.reserve > 0 && gun.reloading === 0 && sinceShot > 0.25 && lowering <= 0 && !bag.using && bag.after <= 0 && !casting(skill) && pouch.release <= 0 && !placing) reload();
  const loadedTo = loadState(gun).k;
  const ev = stepGun(gun, canFire && mouse.fire, dt, canFire && (freshShot > 0 || (touchMode && mouse.fire)));
  if (ev === 'shot') { freshShot = 0; if (gun.w.thrown) toss(); else if (gun.w.melee) { meleeCd = gun.w.interval; swing(); } else fire(); }
  // 다음 발 준비: 노리쇠나 펌프 소리, 끝나면 '찰칵'
  if (shotCue.gun === gun && shotCue.t < 2) { const a = shotCue.t; shotCue.t += dt; for (const [t, kind] of CYCLE[gun.w.id] || []) if (a < t - 1e-6 && shotCue.t >= t - 1e-6 && gun.ammo > 0 && gun.reloading === 0) sfx.click(kind, kind === 'ready' ? 0.62 : 0.5); }
  // 던진 투척물이 손을 떠나면 앞서 들던 무기로 돌아간다
  if (nadeAt < 5) { nadeAt += dt; if (gun.w.thrown && pouch.release <= 0 && nadeAt > 0.24 && !pouch.ready) swapTo(lastGun); }
  if (jab.t < 5) { const before = jab.t; jab.t += dt; if (alive && gun.w.id === 'fist' && before < gun.w.windup && jab.t >= gun.w.windup) strike(); if (quick && jab.t > 0.42) endQuick(); }
  meleeCd = Math.max(0, meleeCd - dt);
  if (gun.reloading > 0) { const { k } = loadState(gun); for (const [t, kind] of reloadSounds(gun.w.id)) if (loadedTo < t && k >= t) sfx.part(kind); }
  if (ev === 'shell' || (ev === 'reloaded' && gun.w.shell)) sfx.shell();
  if (ev === 'reloaded' && gun.w.shell) { pumped = 0; gun.cd = Math.max(gun.cd, 0.3); sfx.part('bolt'); }
  if (ev === 'empty') { emptyLock = true; freshShot = 0; sfx.empty(); reload(); }
  bullets = bullets.filter((b) => {
    const r = stepBullet(b, b.mine ? foes() : [], world.solids, dt);
    if (r && b.mine) land(b.w, r, b.shot, b.dot); else if (r?.wall) view.burst(r.point, r.normal, 0xffe0a0, 2);
    return !r;
  });
  for (const [t, h] of landed) {
    const main = Object.keys(h.by).reduce((a, b) => (h.by[b] > h.by[a] ? b : a)); rs.parts[main]++;
    wound(t, Math.round(h.dmg), main, h.point, h.dir, (h.by.arm > h.dmg * 0.35 ? PART.arm : 0) | (h.by.leg > h.dmg * 0.35 ? PART.leg : 0), h); counter(t);
  }
  landed.clear();
  stepThrowables(dt, alive);
  const done = stepBag(bag, vitals, dt);
  if (bag.using && (healTick -= dt) <= 0) { healTick = bag.using === 'bandage' ? 0.62 : 0.42; sfx.heal(bag.using, 1 - bag.left / ITEMS[bag.using].time); } else if (!bag.using) healTick = 0;
  if (done) { rs.healed += ITEMS[done].amount; if (done === 'bandage') { inj = createInjury(); sfx.tear(); } else sfx.healed(); toast(done === 'cell' ? `보호막 +${ITEMS.cell.amount}` : `체력 +${ITEMS.bandage.amount}`); }
  if (world.stations) stepStations(field, world.stations, dt);
  else if ((mode !== 'duel' || isHost) && fighting()) { stepField(field, world.items, dt, mode === 'duel' ? ['mid'] : ['mid', 'mid', 'ammo']); if (stepCore(field, { x: 0, y: world.core, z: 0 }, M.core, M.coreAgain, dt) && mode !== 'duel') toast('중앙에 강화 셀이 나왔어요'); }
  bag.mid = vitals.shield >= V.shield ? RULES.carry : 0; bag.ammo = ammoFull() ? RULES.carry : 0;                     // 가득 차 있으면 보호막과 탄약 상자를 줍지 않는다
  const near = alive && nearItem(field, bag, player);
  if (near && mode === 'duel' && !isHost) {
    const now = clock();
    if (now - (asked.get(near.id) ?? -1e9) > 1000) { asked.set(near.id, now); tell({ t: 'p', id: near.id }); }
  } else if (near) { const kind = takeItem(field, near.id); gain(kind); }
  if (challenge.left > 0) {
    challenge.left -= dt;
    if (challenge.left <= 0) {
      challenge.left = 0;
      const record = challenge.downs > settings.best;
      if (record) { settings.best = challenge.downs; save(); }
      toast(`${challenge.downs}개 쓰러뜨림${record ? ', 새 기록!' : ` (최고 ${settings.best}개)`}`); toastTimer = 5; sfx.healed();
    }
  }
  for (const t of targets) {
    stepTarget(t, dt, world.solids); if (t.hp > 0) t.yaw = Math.atan2(t.x - player.x, t.z - player.z);
    if (!alive || cloaked(skill) || !settings.armed || vitals.protect > 0) { t.aim = 0; continue; }
    const s = stepReturnFire(t, player, world.solids, dt);
    if (!s || smokeBlocks(zones, s.from, eye())) continue;
    sfx.enemy(); view.tracer(s.to, s.from);
    if (s.hit) takeHit(RETURN_FIRE.damage, s.from);
  }
}

// ── 그리기 ──
function draw(alpha, dt, time) {
  const cam = view.camera, lerp = (a, b) => a + (b - a) * alpha;
  if (started) {
    cam.position.set(lerp(prev.x, player.x), lerp(prev.y, eyeY(player)), lerp(prev.z, player.z));
    cam.rotation.set(player.pitch, player.yaw, vitals.hp <= 0 ? Math.min(0.5, vitals.dead * 2) : player.vault ? Math.sin(player.vault.k * Math.PI) * 0.05 : player.sliding ? 0.035 : climb * Math.sin(sim * 11) * 0.02);
  } else {
    const a = time * 0.06 + 0.6;
    const [r, h] = world.orbit; cam.position.set(Math.sin(a) * r * 0.8, h, Math.cos(a) * r); cam.lookAt(0, 1, 0);
  }
  const wide = Math.tan((settings.fov * Math.PI) / 360), zoomed = (Math.atan(wide / gun.w.zoom) * 360) / Math.PI;
  if (started && player.vault) cam.rotation.x -= Math.sin(player.vault.k * Math.PI) * 0.09;      // 넘어설 때 고개가 살짝 숙여진다
  const cueLen = shotCue.gun === gun && gun.w.id === 'sniper' && gun.ammo > 0 ? gun.w.interval : 0, cue = cueLen && shotCue.t < cueLen ? shotCue.t / cueLen : 0;
  if (cue) { cam.rotation.z += Math.sin(cue * Math.PI * 2) * 0.006 * (cue > 0.2 ? 1 : 0); cam.rotation.x += (cue > 0.64 && cue < 0.74 ? Math.sin((cue - 0.64) * 31) : 0) * 0.004; }
  const box = gun.w.id === 'fist' && shownGun === 'fist' ? punchPose(Math.max(0, jab.n), jab.t, gun.w.windup, jab.hit) : null;
  if (box && started && vitals.hp > 0) { cam.rotation.x += box.cam[0]; cam.rotation.y += box.cam[1]; cam.rotation.z += box.cam[2]; }
  view.setFov(settings.fov + (box ? Math.max(0, box.drive) * 6 : 0) + (zoomed - settings.fov) * aim + (skill.phase === 'go' && (skill.kind === 'wire' || skill.kind === 'dash') ? 12 : player.sliding ? 7 * (1 - aim) : sprint * 4));

  kick *= Math.exp(-16 * dt);
  if (kick < 0.55) view.flash.visible = false;
  const busy = bag.using || bag.after > 0.25 || (pouch.release > 0 && !gun.w.thrown) ? 1 : 0; lowered += (busy - lowered) * (1 - Math.exp(-12 * dt));
  // 총을 든 손. 꺼내기(아래에서 휘둘러 올린 뒤 노리쇠를 당김), 달리기, 벽 타기, 장전, 착지를 겹쳐서 움직인다.
  const g = view.gun, hip = 1 - aim, u = g.userData, pulse = (t, a, b) => (t > a && t < b ? Math.sin(((t - a) / (b - a)) * Math.PI) : 0);
  // 총 바꾸기: 들고 있던 총을 내려 넣은 다음, 새 총을 허리나 등 쪽에서 꺼내 들어 올린다
  if (running()) { if (lowering > 0) lowering = Math.max(0, lowering - dt); else { if (shownGun !== gun.w.id) { shownGun = gun.w.id; view.setGun(shownGun); drawn = 0; sfx.draw(); } drawn += dt / (gun.w.equip + 0.1); } }
  dip *= Math.exp(-9 * dt);
  const stow = lowering > 0 ? 1 - lowering / HOLSTER : 0, e = Math.min(1, drawn), rise = Math.min(1, e / 0.68), down = lowering > 0 ? stow * stow : 1 - rise * rise * (3 - 2 * rise), sway = Math.sin(Math.min(1, e / 0.75) * Math.PI) * 0.12;
  const { k: load, rest } = loadState(gun), pose = lowering > 0 || shownGun !== gun.w.id ? null : load > 0 ? reloadPose(gun.w.id, load, u.spots, rest) : cue && u.spots ? reloadPose('bolting', cue, u.spots) : null;
  // 장전: 무기마다 정해 둔 동작(reload.js)을 부드럽게 따라간다
  pumped = Math.min(1, pumped + dt / 0.32);
  for (let i = 0; i < 3; i++) { const k = 1 - Math.exp(-26 * dt); hold.p[i] += ((pose ? pose.p[i] : 0) - hold.p[i]) * k; hold.r[i] += ((pose ? pose.r[i] : 0) - hold.r[i]) * k; }
  const rack = Math.max(pulse(e, 0.55, 0.9), pumped < 1 ? pulse(pumped, 0.1, 0.95) : 0), step = Math.sin(bob * (1 + sprint * 0.15));
  g.position.set(0.2 * hip + Math.cos(bob) * (0.008 + sprint * 0.02) * hip - sprint * 0.05, -0.19 * hip - u.sightY * 0.8 * aim + Math.abs(step) * (0.01 + sprint * 0.018) * hip - Math.max(lowered, climb, down) * 0.34 - sprint * 0.035 - dip * 0.05, -0.46 + 0.08 * aim + kick * 0.045 + rack * 0.012 + down * (u.small ? 0.05 : 0.16));
  g.rotation.set(kick * 0.05 * hip - down * 1.1 + sway - sprint * 0.18 + rack * 0.05 - dip * 0.06, 0.03 * hip + down * 0.7 + sprint * 0.62, down * 0.5 - rack * 0.16 + (player.sliding ? 0.25 * hip : 0));
  // 투척물: 뒤로 젖혔다가 앞으로 뿌리고, 손을 떠나면 빈손이 된다
  if (u.nade) {
    const wind = pouch.release > 0 ? Math.sin((1 - pouch.release / THROW.delay) * Math.PI * 0.5) : 0, fling = pouch.release <= 0 && nadeAt < 0.3 ? Math.sin(Math.min(1, nadeAt / 0.14) * Math.PI * 0.5) : 0;
    u.setKind(pouch.kind); g.rotation.x += wind * 0.9 - fling * 1.1; g.position.y += wind * 0.1 - fling * 0.12; g.position.z += wind * 0.18 - fling * 0.22; g.position.x -= fling * 0.1;
    u.hold.visible = pouch.ready || pouch.release > 0;
  }
  // 맨손: 어깨까지 보이는 두 팔을 화면 기준으로 움직인다
  if (u.arms) {
    const q = punchPose(Math.max(0, jab.n), jab.t, gun.w.windup || 0.16, jab.hit), sink = Math.max(lowered, climb, down) * 0.42 + sprint * 0.05, calm = 1 - Math.min(1, Math.abs(q.drive));
    g.position.set(Math.cos(bob) * (0.006 + sprint * 0.02), -sink + Math.abs(step) * (0.008 + sprint * 0.02) - dip * 0.05, 0); g.rotation.set(-down * 0.5, 0, 0);
    q.hands.forEach((h, i) => u.arms.set(i, [h[0], h[1] + Math.sin(bob + i * Math.PI) * (0.008 + sprint * 0.05) * calm + Math.sin(time * 2.2 + i) * 0.004, h[2] + Math.cos(bob + i * Math.PI) * sprint * 0.07 * calm], i === q.hand ? Math.max(0, q.drive) : 0, q.palms[i]));
    const n = Math.max(0, jab.n) % PUNCH.kinds, w = gun.w.windup || 0.16, on = pulse(jab.t, w * 0.55, w + 0.12) * (n ? 1 : 0); u.swoosh.material.opacity = on * 0.38; u.swoosh.visible = on > 0;
    if (on) { const k = (jab.t - w * 0.55) / (w * 0.45 + 0.12); if (n === 1) { u.swoosh.position.set(0.05, -0.1, -0.42); u.swoosh.rotation.set(-1.25, 0, 2.9 - k * 2.2); } else { u.swoosh.position.set(-0.02, -0.12, -0.55); u.swoosh.rotation.set(0, 1.25, -1.9 + k * 1.7); } }
  }
  g.position.x += hold.p[0]; g.position.y += hold.p[1]; g.position.z += hold.p[2]; g.rotation.x += hold.r[0]; g.rotation.y += hold.r[1]; g.rotation.z += hold.r[2];
  applyReload(g, pose);
  const slide = Math.max(rack, gun.w.pellets > 1 && gun.cd > 0 && e >= 1 ? pulse(1 - gun.cd / gun.w.interval, 0.42, 0.75) : 0, kick * 0.6);
  u.bolt.position.z = u.bolt.userData.z + Math.max(slide, pose ? pose.bolt : 0) * (gun.w.pellets > 1 ? 0.09 : 0.045);
  if (u.left && gun.w.shell && !pose) { u.left.m.position.z += slide * 0.09; }
  if (e > 0.62 && !racked) { racked = true; if (running() && !gun.w.melee) sfx.click('slam', 0.35); } else if (e < 0.5) racked = false;

  targets.forEach((t, i) => {
    const d = dummies[i];
    if (t.spotted > 0) t.fogged = smokeBlocks(zones, eye(), [t.x, t.y + 1, t.z]);
    d.update(t, dt);
  });
  remote.chill = Math.max(0, (remote.chill || 0) - dt); if (remote.spotted > 0) remote.fogged = smokeBlocks(zones, eye(), [remote.x, remote.y + 1, remote.z]);
  if (avatar) avatar.update(remote, bot && !running() ? 0 : dt);
  const live = new Set(field.list.map((q) => q.id));
  for (const [id, v] of itemViews) if (!live.has(id)) { v.g.removeFromParent(); itemViews.delete(id); }
  for (const q of field.list) {
    let v = itemViews.get(q.id);
    if (!v) { v = createItem(view.scene, q.kind); v.g.position.set(q.x, q.y, q.z); itemViews.set(q.id, v); }
    v.body.position.y = 0.55 + Math.sin(time * 2.5 + q.id) * 0.07; v.body.rotation.y = time * 1.5;
  }
  const hand = started && skill.anchor && vitals.hp > 0 ? view.handPoint() : null;
  view.setWire(0, hand, skill.anchor); view.setWire(1, mode === 'duel' && remote.anchor && remote.hp > 0 ? [remote.x, remote.y + remote.h - 0.5, remote.z] : null, remote.anchor);
  view.showBarriers(barriers, time); view.setZone(mode === 'duel' && match.ph === 'fight' && match.el > M.hold - 15 ? zoneRadius(match.el, world.reach) : null, time);
  view.setPoint(mode === 'duel' && match.ph === 'fight' && match.el > M.cap - 10 ? (match.el < M.cap ? 'soon' : contested(match) ? 'both' : holder(match) < 0 ? 'open' : holder(match) === side ? 'mine' : 'foe') : null, M.point, time);
  view.showClimb(running() && player.climbing, player.vault ? player.vault.k : null, sim, dt);
  view.showGhost(placing ? createWall(wallAim(), world.solids, true) : null, player.grounded);
  view.showArc(gun.w.thrown && pouch.ready && running() && vitals.hp > 0 ? path(soft) : null);
  view.showBullets(bullets); view.showThrown(grenades, zones, time);
  if (running()) view.stepFx(dt);
  hud(dt);
  const scoped = gun.w.scope && aim > 0.85 && vitals.hp > 0;
  $('scope').hidden = !scoped; const wait = gun.cd > 0.02 && shotCue.gun === gun && !!CYCLE[gun.w.id] && gun.ammo > 0; $('scope').classList.toggle('wait', wait); $('cross').classList.toggle('wait', wait); $('dot').classList.toggle('wait', wait);
  view.render(started && vitals.hp > 0 && !scoped);
}
// 투척물이 날아갈 길. 실제 던질 때와 같은 계산을 쓴다
function path(near = false) {
  const g = createThrown(pouch.kind, eye(), player.yaw, player.pitch, true, near), out = [];
  for (let i = 0; i < 36 * 4; i++) { if (stepThrown(g, world.solids, 1 / 60)) break; if (i % 4 === 3) out.push([...g.p]); }
  // 눈이 아니라 손에서 나가는 것처럼 앞부분을 오른쪽 아래로 옮겨 그린다. 떨어지는 자리는 그대로다
  return out.slice(2).map((p, i, a) => { const k = 0.3 * (1 - i / a.length) ** 2; return [p[0] + Math.cos(player.yaw) * k, p[1] - k, p[2] - Math.sin(player.yaw) * k]; });
}
const text = (id, v) => { const e = $(id); if (e.textContent !== v) e.textContent = v; };
function hud(dt) {
  if (mode === 'duel') {
    text('mine', String(match.score[side])); text('theirs', String(match.score[1 - side])); drawRound();
    text('ping', bot ? `AI ${LEVELS[bot.level].name}` : remote.ready ? `지연 ${ping}ms` : '상대가 아직 입장하지 않았어요');
  }
  $('challenge').hidden = !(challenge.left > 0);
  if (challenge.left > 0) text('challenge', `${Math.ceil(challenge.left)}초 · ${challenge.downs}개`);
  $('shield').style.transform = `scaleX(${Math.min(1, vitals.shield / V.shield)})`; $('vitals').classList.toggle('over', vitals.shield > V.shield);
  $('hp').style.transform = `scaleX(${vitals.hp / V.hp})`;
  text('shield-n', String(Math.ceil(vitals.shield))); text('hp-n', String(Math.ceil(vitals.hp)));
  $('vitals').classList.toggle('weak', vitals.hp <= 35);
  for (const k of ['cell', 'bandage']) { text(`${k}-n`, String(bag[k])); $(`${k}-slot`).classList.toggle('none', !bag[k]); }
  $('using').hidden = !bag.using && bag.after <= 0;
  if (bag.after > 0 && !bag.using) { text('using-name', '총을 다시 드는 중'); $('using-bar').style.width = '100%'; }
  if (bag.using) { text('using-name', `${ITEMS[bag.using].name} 사용 중`); $('using-bar').style.width = `${(1 - bag.left / ITEMS[bag.using].time) * 100}%`; }
  const showInj = running() || mode !== 'duel'; $('inj-leg').hidden = !(showInj && inj.leg > 0); $('inj-arm').hidden = !(showInj && inj.arm > 0); if (inj.leg > 0) text('inj-leg', `다리 부상 ${inj.leg.toFixed(1)}초`); if (inj.arm > 0) text('inj-arm', `팔 부상 ${inj.arm.toFixed(1)}초`);
  $('frost').classList.toggle('on', vitals.ice > 0 && vitals.hp > 0); $('chilled').classList.toggle('on', cold.t > 0 && vitals.hp > 0); $('ice-row').hidden = !(vitals.ice > 0); $('ice').style.transform = `scaleX(${vitals.ice / SKILLS.coat.ice})`; text('ice-n', String(Math.ceil(vitals.ice)));
  $('wind').classList.toggle('on', running() && vitals.hp > 0 && !frozen() && canSlide(player, inj.leg > 0) && snared <= 0);
  $('hidden').classList.toggle('on', cloaked(skill) && vitals.hp > 0); $('spotted').hidden = !(spottedFor > 0 && vitals.hp > 0);
  if (gun.w.thrown && pouch.ready && !placing && toastTimer <= 0) { toast(touchMode ? `발사: 던지기, 조준: 세기 바꾸기 (지금 ${soft ? '약하게' : '세게'})` : `${keyName(settings.keys.fire[0])}: 던지기, ${keyName(settings.keys.aim[0])}: 세기 바꾸기 (지금 ${soft ? '약하게' : '세게'})`); toastTimer = 0.3; }
  if (placing) { toast(touchMode ? '발사로 세우기, 조준으로 취소' : `${keyName(settings.keys.fire[0])}: 세우기, ${keyName(settings.keys.aim[0])}: 취소`); toastTimer = 0.3; }
  toastTimer = Math.max(0, toastTimer - dt); $('toast').style.opacity = Math.min(1, toastTimer * 3);
  hurt = Math.max(0, hurt - dt * 1.6);
  $('hurt').style.opacity = Math.max(hurt * 0.8, vitals.hp > 0 && vitals.hp <= 35 ? 0.35 : 0);
  $('hurt').classList.toggle('shielded', vitals.shield > 0);
  $('from').style.opacity = hurt;
  if (hurtFrom) $('from').style.transform = `rotate(${player.yaw - Math.atan2(player.x - hurtFrom[0], player.z - hurtFrom[2])}rad)`;
  $('dead').hidden = vitals.hp > 0 || mode === 'duel';
  if (vitals.hp <= 0) text('dead-n', `${Math.max(1, Math.ceil(V.respawn - vitals.dead))}초 뒤 부활`);
  text('deaths', String(stats.deaths));
  text('ammo', gun.w.thrown ? (pouch.ready ? '1' : '0') : gun.w.melee ? '∞' : gun.reloading > 0 && !gun.w.shell ? '--' : String(gun.ammo)); text('reserve', gun.w.thrown ? (soft ? '약하게' : '세게') : gun.w.melee ? '' : `/ ${gun.reserve}`); text('gun-name', gun.w.thrown ? THROWS[pouch.kind].name : gun.w.name);
  const left = pouch.ready ? '1' : pouch.cd > 0 ? `${Math.ceil(pouch.cd)}초` : '0';
  text('throw-n', `${THROWS[pouch.kind].name} ${left}`); text('t-throw', left); $('t-run').classList.toggle('on', settings.run); $('dead-loads').hidden = !picking() || !playing; $('t-again').hidden = !(mode === 'duel' && match.ph === 'over' && playing);
  const sk = SKILLS[skill.kind], wait = cloaked(skill) || coated(skill) ? `${skill.t.toFixed(1)}` : skill.cd > 0 ? `${Math.ceil(skill.cd)}` : ''; text('skill-n', wait || '준비'); text('skill-name', sk.name); $('skill-slot').classList.toggle('none', !!wait); text('t-skill', wait ? `${wait}초` : sk.name); $('t-skill').parentElement.classList.toggle('none', !!wait); text('t-cell', String(bag.cell)); text('t-bandage', String(bag.bandage));
  text('other', guns[gun === guns[0] ? 1 : 0].w.name); $('t-aim').classList.toggle('on', mouse.aim); $('t-low').classList.toggle('on', touchLow);
  $('flashbang').style.opacity = Math.min(1, blind * 0.9); $('gas').style.opacity = gas * 0.85;
  $('smoked').style.opacity = zones.some((z) => z.kind === 'smoke' && z.age > 0.4 && inZone(z, player.x, player.y, player.z, world.solids)) ? 0.93 : 0;
  $('ammo').classList.toggle('low', gun.ammo <= gun.w.mag * 0.2 && gun.reloading === 0);
  $('reload').style.width = gun.reloading > 0 ? `${(1 - gun.reloading / gun.loadTime) * 100}%` : '0';
  text('downs', String(stats.downs));
  text('acc', stats.shots ? `${Math.round((stats.hits / stats.shots) * 100)}%` : '-');
  text('heads', String(stats.heads));
  peppered.time = Math.max(0, peppered.time - dt); $('pellets').style.opacity = Math.min(1, peppered.time / 0.15);
  hitTimer = Math.max(0, hitTimer - dt);
  $('hit').style.opacity = hitTimer > 0 ? 1 : 0;
  const gap = 4 + spreadOf(gun, player, aim > 0.6, inj.arm > 0 ? 1 : 0) * innerHeight * 0.55;
  $('cross').style.setProperty('--gap', `${gap.toFixed(1)}px`);
  $('t-fist').classList.toggle('on', gun.w.id === 'fist');
  const tube = gun.w.pellets > 1;
  $('cross').style.opacity = aim > 0.6 && !tube ? 0 : 1;
  $('dot').style.opacity = aim > 0.6 && !tube ? 1 : 0;
}

// 라운드 상태, 준비 화면, 라운드 요약
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
function drawRound() {
  const p = match.ph, big = $('banner'), left = M.hold - match.el, out = p === 'fight' && outside(match, player, world.reach);
  const no = match.score[0] + match.score[1] + ((p === 'end' || p === 'over') && match.winner >= 0 ? 0 : 1);      // 무승부는 같은 라운드를 다시 한다
  text('round', p === 'wait' ? '상대를 기다리는 중' : p === 'fight' ? `라운드 ${no}, ${mmss(match.el)}${left > 0 && left < 15 ? `, ${Math.ceil(left)}초 뒤 구역 축소` : match.el >= M.end0 ? ', 추가 시간' : match.el >= M.cap ? `, ${Math.ceil(M.end0 - match.el)}초 남음` : match.el > M.cap - 15 ? `, ${Math.ceil(M.cap - match.el)}초 뒤 중앙 점령전` : left <= 0 ? ', 구역이 좁아지는 중' : ''}` : `라운드 ${no}`);
  $('outside').hidden = !out || vitals.hp <= 0 || match.el >= M.cap;
  const cap = p === 'fight' && match.el >= M.cap; $('capture').hidden = !cap;
  if (cap) {
    const h = holder(match); $('cap-me').style.width = `${Math.min(1, match.cap[side] / M.capTime) * 100}%`; $('cap-foe').style.width = `${Math.min(1, match.cap[1 - side] / M.capTime) * 100}%`;
    text('cap-text', out ? '구역 밖이에요! 가운데 원으로 가세요' : contested(match) ? '둘 다 안에 있어요. 상대를 밀어내세요' : h === side ? '점령하는 중' : h >= 0 ? '상대가 점령하고 있어요!' : '가운데 원 안으로 들어가세요'); $('capture').classList.toggle('out', out);
  }
  big.hidden = !(p === 'prep' || p === 'end' || p === 'over'); document.body.classList.toggle('resting', !big.hidden); if (big.hidden) return;
  const won = match.winner === side, foe = HEROES[remote.hero];
  text('banner-top', p === 'prep' ? `라운드 ${no}` : p === 'over' ? (match.score[side] > match.score[1 - side] ? '대결에서 이겼어요!' : '대결에서 졌어요') : match.winner < 0 ? '동시에 쓰러졌어요. 점령전!' : won ? '라운드 승리' : '라운드 패배');
  big.dataset.won = p === 'prep' ? '' : p === 'over' ? match.score[side] > match.score[1 - side] : won;
  text('banner-sub', p === 'prep' ? match.tie ? `${Math.ceil(match.t)}초 뒤 바로 중앙 점령전이에요. 가운데 원을 먼저 차지하면 이겨요.` : `${Math.ceil(match.t)}초 뒤 시작해요. 상대는 ${foe.name}, ${foe.kind}이에요. 무장을 고르세요.` : p === 'over' ? (again ? '상대의 답을 기다리는 중이에요.' : touchMode ? `${match.score[side]} 대 ${match.score[1 - side]}` : `${match.score[side]} 대 ${match.score[1 - side]}. Enter를 누르면 다시 해요.`) : why());
  $('sum').hidden = p === 'prep' || !report;
  if (p === 'prep' || !report) return;
  const [taken, shots, hits, heads, healed, used, skillHits, , torso, arm, leg] = report.v, where = (h, t, a, l) => [['머리', h], ['몸통', t], ['팔', a], ['다리', l]].filter((q) => q[1]).map((q) => q.join(' ')).join(', ') || '-', pct = (a, b) => (b ? `${Math.round((a / b) * 100)}%` : '-');
  const tell = (kind, n, k) => (kind === 'dash' ? `돌진 ${n}번, 명중 ${k}번` : kind === 'coat' ? `얼음 코팅 ${n}번, 막은 피해 ${Math.round(k)}` : kind === 'pulse' ? `음파 ${n}번, 찾음 ${k}번` : kind === 'hook' ? `갈고리 ${n}번, 명중 ${k}번` : `${SKILLS[kind].name} ${n}번`);
  const rows = [['준 피해', Math.round(taken), Math.round(rs.taken)], ['명중률', pct(rs.hits, rs.shots), pct(hits, shots)], ['맞힌 곳', where(rs.parts.head, rs.parts.torso, rs.parts.arm, rs.parts.leg), where(heads, torso, arm, leg)], ['회복', rs.healed, healed], ['스킬', tell(skill.kind, rs.skill, rs.skillHits), tell(foe.skill, used, skillHits)]];
  const key = JSON.stringify(rows); if (key === shownSum) return; shownSum = key;
  $('sum').replaceChildren(...[['', '나', '상대'], ...rows].flatMap((row, i) => row.map((v, j) => { const c = document.createElement(i && j ? 'b' : 'span'); c.textContent = v; return c; })));
}
let shownSum = '';
function why() {
  if (match.winner < 0) return '둘 다 되살아나 중앙 점령전으로 승부를 내요.';
  const mine = match.winner === side;
  if (match.by === 'cap') return mine ? '중앙을 먼저 점령했어요.' : '상대가 중앙을 먼저 점령했어요.';
  if (match.by === 'time') return mine ? '시간이 끝났을 때 중앙을 더 오래 지켰어요.' : '시간이 끝났을 때 상대가 중앙을 더 오래 지켰어요.';
  if (match.by === 'life') return mine ? '추가 시간이 끝났을 때 체력이 더 많았어요.' : '추가 시간이 끝났을 때 상대의 체력이 더 많았어요.';
  if (match.winner === side) return `내 보호막 ${Math.ceil(vitals.shield)}, 체력 ${Math.ceil(vitals.hp)}이 남았어요.`;
  const by = rs.by === '구역' ? '구역 밖에서 쓰러졌어요.' : `${rs.by || '공격'}에 쓰러졌어요.`;
  return `${rs.lost ? '회복하던 중에 ' : ''}${by}${report && report.v[7] ? ` 상대는 ${report.v[7]}만큼 남아 있었어요.` : ''}`;
}
$('t-again').addEventListener('click', rematch);

let last = performance.now(), acc = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  adapt(dt); advance(dt);
  draw(running() ? acc / DT : 1, dt, now / 1000);
  requestAnimationFrame(frame);
}
// 화면이 끊기면 해상도를 조금씩 낮춘다.
let ratio = 1, post = false, slow = 0, seen = 0;
function applyQuality() {
  const q = settings.quality, phone = matchMedia('(pointer: coarse)').matches, dpr = devicePixelRatio || 1;
  post = q === 'high' || (q === 'auto' && !phone);
  ratio = q === 'low' ? Math.min(dpr, 0.8) : Math.min(dpr, q === 'high' ? 2 : 1.5);
  view.setQuality(ratio, post, q === 'low' ? 1024 : 2048);
}
function adapt(dt) {
  if (!playing || dt <= 0 || settings.quality !== 'auto') return;
  seen += dt; if (dt > 1 / 42) slow += dt;
  if (seen < 2) return;
  if (slow / seen > 0.5 && (post || ratio > 0.6)) {              // 먼저 빛 번짐을 끄고, 그래도 느리면 해상도를 낮춘다
    if (post) post = false; else ratio = Math.max(0.6, ratio * 0.82);
    view.setQuality(ratio, post, ratio < 1 ? 1024 : 2048);
  }
  seen = slow = 0;
}
// 대결 중에는 메뉴를 열어도 멈추지 않는다.
const running = () => playing || (mode === 'duel' && entered && !bot);
function advance(dt) {
  if (mode === 'duel') moveRemote(remote, clock(), bot && !running() ? 0 : dt);
  if (running()) { acc += dt; while (acc >= DT) { tick(DT); acc -= DT; } }
  sync(dt);
}
// 창이 가려지면 화면 그리기가 멈추므로 대신 시간을 흘려 연결을 유지한다.
setInterval(() => {
  const now = performance.now();
  if (document.hidden && now - last > 200) { const dt = Math.min(1.5, (now - last) / 1000); last = now; advance(dt); }
}, 250);
applyQuality(); setMode('arena'); drawLoadout(); drawMaps(); drawKeys();
if (local) window.__duel = { cast, get placing() { return placing; }, rematch, get match() { return match; }, get skill() { return skill; }, get barriers() { return barriers; }, get report() { return report; }, get rs() { return rs; }, swapTo, toss, equipLoadout, loadout, settings, get mapId() { return mapId; }, get gun() { return gun; }, get zones() { return zones; }, get blind() { return blind; }, player, vitals, bag, field, stats, held, mouse, get remote() { return remote; }, get mode() { return mode; } };
if (location.hash === '#test') {
  // 자동 점검용: 그리기 반복을 멈추고 시간을 직접 넘긴다.
  window.__duel = { unlock, clipState, startBot, get bot() { return bot; }, get inj() { return inj; }, frames(sec, draws = 1) { started = entered = playing = true; document.body.classList.add('playing'); const n = Math.round(sec * 60); for (let i = 0; i < n; i++) { advance(1 / 60); if (n - i <= draws) draw(1, 1 / 60, sim); } }, cast, get placing() { return placing; }, get match() { return match; }, get skill() { return skill; }, get barriers() { return barriers; }, setMode, drawRound, set remote(r) { remote = r; }, get remote() { return remote; }, set report(r) { report = r; }, get rs() { return rs; }, get avatar() { return avatar; }, get targets() { return targets; }, get gun() { return gun; }, get zones() { return zones; }, get bullets() { return bullets; }, get blind() { return blind; }, pouch, touch, swapTo, toss, equipLoadout, loadout, press, lift, player, stats, vitals, bag, field, takeHit, use, settings, held, mouse, pressed, P, view,
    run(sec, click) { if (click) freshShot = 0.15; started = playing = true; document.body.classList.add('playing'); for (let i = 0; i < sec / DT; i++) tick(DT); draw(1, 1 / 60, 0); },
    menu() { draw(1, 0, 0); } };
} else requestAnimationFrame(frame);
