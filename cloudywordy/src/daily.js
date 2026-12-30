// 오늘의 테마와 이벤트 문제. day는 1970-01-01부터 센 날짜 수(각자 사는 곳의 날짜), month는 1~12.
// roblox/CloudyDaily.luau와 결과가 똑같다.
import { THEMES, WEEKLY, MONTHLY } from './themedata.js';

export const weekday = (day) => (day + 4) % 7;                       // 0 일요일
const week = (day) => Math.floor((day + 3) / 7);                     // 월요일에 바뀐다
// 요일마다 주제가 정해져 있고, 같은 주제의 단어는 다 쓸 때까지(1년 넘게) 겹치지 않는다.
export function daily(day) {
  const t = THEMES[weekday(day)];
  return { name: t.name, en: t.en, word: t.words[week(day) % t.words.length] };
}
export function weekly(day) {
  const n = week(day), g = WEEKLY[n % WEEKLY.length], from = Math.floor(n / WEEKLY.length) % 2 === 0 ? 0 : 5;
  return { id: 'w' + n, name: g.name, en: g.en, words: g.words.slice(from, from + 5), bonus: 30 };
}
export function monthly(year, month) {
  const g = MONTHLY[month - 1];
  return { id: 'm' + (year * 12 + month), name: g.name, en: g.en, words: g.words.slice(0, 10), bonus: 60 };
}
