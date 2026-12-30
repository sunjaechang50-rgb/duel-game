// 위스프, 연속 기록, 스킨. 저장은 밖에서 한다(웹은 이 기기, 로블록스는 DataStore).
// roblox/CloudyProgress.luau와 결과가 똑같다. 코인 수치는 여기만 고친다.
import { SKINS } from './themedata.js';

export const COIN = { daily: 20, streak: 5, streakMax: 30, week: 50, event: 10, rush: 2, rushCap: 20, duel: 10, duelLoss: 3, duelCap: 30 };
// 출석 보상. 하루도 거르지 않으면 날마다 커지고, 7일을 채우면 처음부터 다시 돈다.
export const ATTEND = [5, 5, 10, 10, 15, 15, 30];
export const newProgress = () => ({
  coins: 0, streak: 0, best: 0, lastDay: -9,                          // lastDay는 마지막으로 오늘의 테마를 맞힌 날
  attendDay: -9, attendRun: 0,
  doneDay: -9, doneWon: false,                                       // 오늘의 테마를 끝낸 날
  events: {}, capDay: -9, rushToday: 0, duelToday: 0, rushBest: 0,
  skins: { cloud: true, mono: true }, skin: 'cloud',
});
const extra = (n, hard) => (hard ? Math.floor(n * 3 / 2) : n);        // 하드 모드는 1.5배

// 하루라도 거르면 0으로 보인다.
export const streakNow = (p, day) => (p.lastDay >= day - 1 ? p.streak : 0);
// 오늘 받을 출석 보상이 이어진 출석의 몇째 날인지(1부터). 이미 받았으면 받은 날
export const attendNext = (p, day) => (p.attendDay >= day ? p.attendRun : p.attendDay === day - 1 ? p.attendRun + 1 : 1);
export function attend(p, day) {
  if (p.attendDay >= day) return 0;
  p.attendRun = attendNext(p, day); p.attendDay = day;
  const got = ATTEND[(p.attendRun - 1) % ATTEND.length];
  p.coins += got;
  return got;
}
export function finishDaily(p, day, won, hard) {
  if (p.doneDay >= day) return 0;
  p.doneDay = day; p.doneWon = won;
  if (!won) { p.streak = 0; return 0; }
  p.streak = streakNow(p, day) + 1; p.lastDay = day; p.best = Math.max(p.best, p.streak);
  let got = extra(COIN.daily, hard) + Math.min((p.streak - 1) * COIN.streak, COIN.streakMax);
  if (p.streak % 7 === 0) got += COIN.week;
  p.coins += got;
  return got;
}
// 이벤트 문제는 순서대로 한 번씩 푼다. 틀려도 다음으로 넘어가고, 모두 끝내면 보너스를 준다.
export const eventAt = (p, id) => p.events[id] || 0;
// 하나라도 포기한 묶음(gaveUp)은 보너스가 없다. events에 '이름-quit'으로 적어 둔다.
export function finishEvent(p, id, size, bonus, won, hard, gaveUp) {
  const n = eventAt(p, id);
  if (n >= size) return 0;
  p.events[id] = n + 1;
  if (gaveUp) p.events[id + '-quit'] = 1;
  let got = won ? extra(COIN.event, hard) : 0;
  if (n + 1 === size && eventAt(p, id + '-quit') === 0) got += bonus;
  p.coins += got;
  return got;
}
function newDay(p, day) { if (p.capDay !== day) { p.capDay = day; p.rushToday = 0; p.duelToday = 0; } }
export function finishRush(p, day, score) {
  newDay(p, day);
  p.rushBest = Math.max(p.rushBest, score);
  const got = Math.min(score * COIN.rush, COIN.rushCap - p.rushToday);
  p.rushToday += got; p.coins += got;
  return got;
}
// 이기면 10, 지거나 비기면 3. 포기한 사람(gaveUp)과 한 번도 추측하지 않은 사람은 이겨도 못 받는다. 하루 한도는 합쳐서 센다.
export function finishDuel(p, day, won, tries, gaveUp) {
  newDay(p, day);
  let want = 0;
  if (gaveUp || tries === 0) want = 0;
  else if (won) want = COIN.duel;
  else want = COIN.duelLoss;
  const got = Math.min(want, COIN.duelCap - p.duelToday);
  p.duelToday += got; p.coins += got;
  return got;
}
export function onSale(id, month) {
  for (const s of SKINS) if (s.id === id) { if (s.season.length === 0) return true; for (const m of s.season) if (m === month) return true; }
  return false;
}
export function buy(p, id, month) {
  let skin = null;
  for (const s of SKINS) if (s.id === id) skin = s;
  if (!skin) return 'none';
  if (p.skins[id]) return 'own';
  if (!onSale(id, month)) return 'season';
  if (p.coins < skin.price) return 'coins';
  p.coins -= skin.price; p.skins[id] = true;
  return '';
}
export function wear(p, id) { if (!p.skins[id]) return 'none'; p.skin = id; return ''; }
