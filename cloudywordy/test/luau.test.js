// 웹 규칙과 로블록스 규칙에 같은 일을 시키고 결과가 똑같은지 본다. LUAU=실행 파일 경로
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { writeFileSync, rmSync } from 'node:fs';
import * as R from '../src/rules.js';
import * as D from '../src/daily.js';
import * as P from '../src/progress.js';
import { SKINS } from '../src/themedata.js';
import { WORDS } from '../src/worddata.js';
let seed = 7; const rnd = (n) => { seed = (seed * 16807) % 2147483647; return seed % n; };
const any = (len) => { const s = WORDS[len]['AABC'[rnd(4)]], i = rnd(s.length / len) * len; return s.slice(i, i + len); };
function compare(name, head, lua, want) {
  // 함수 하나가 너무 길어지지 않게 나눈다
  let body = ''; for (let i = 0; i < lua.length; i += 500) body += `(function()\n${lua.slice(i, i + 500).join('\n')}\nend)();\n`;
  const file = new URL(`../roblox/_${name}.luau`, import.meta.url).pathname;
  writeFileSync(file, head + body);
  try {
    const got = execFileSync(process.env.LUAU, [file], { maxBuffer: 1e8 }).toString().trim().split('\n');
    assert.equal(got.length, want.length);
    want.forEach((x, i) => assert.equal(got[i], x, '줄 ' + i));
    console.log('비교한 상황', name, want.length);
  } finally { rmSync(file); }
}
const FIELDS = 'mode hard tries rush score last solo phase left limit picked otherPicked solved otherSolved result reason again otherAgain answer otherAnswer'.split(' ');
const show = (v) => [...FIELDS.map((k) => v[k]), ...[v.rows, v.otherRows].map((rs) => rs.map((r) => r.word + r.marks.join('')).join('/'))].join(',');

test('대결 규칙이 같다', { skip: !process.env.LUAU }, () => {
  const lua = [], want = [], reasons = {};
  for (let g = 0; g < 600; g++) {
    const mode = ['basic', 'short', 'long'][g % 3], kind = ['duel', 'duel', 'solo', 'rush', 'theme'][g % 5], hard = rnd(2) === 0, solo = kind !== 'duel';
    let now = 0, k = rnd(1000); const f = () => `function(n) return ${k}%n end`, rand = (n) => k % n, len = R.MODES[mode].len;
    let m;
    if (kind === 'duel') { m = R.newMatch(mode, 0, hard); lua.push(`m=R.newMatch("${mode}",0,${hard})`); }
    if (kind === 'solo') { m = R.newSolo(mode, 0, hard, rand); lua.push(`m=R.newSolo("${mode}",0,${hard},${f()})`); }
    if (kind === 'rush') { m = R.newRush(mode, 0, hard, rand); lua.push(`m=R.newRush("${mode}",0,${hard},${f()})`); }
    if (kind === 'theme') { const w = any(len); m = R.newTheme(w, 0, hard); lua.push(`m=R.newTheme("${w}",0,${hard})`); }
    for (let s = 0; s < 22; s++) {
      const who = solo ? 0 : rnd(2); now += rnd(12); let out;
      // 가끔은 정답과 한 글자만 다른 단어를 골라 하드 모드 규칙을 두루 지나가게 한다
      const secret = m.players[who].secret;
      let w = m.phase === 'play' && rnd(8) === 0 ? secret : rnd(10) ? any(len) : 'zzzzzz'.slice(0, len);
      if (m.phase === 'play' && rnd(2)) for (let t = 0; t < 60; t++) { const c = any(len); if ([...c].filter((x, i) => x === secret[i]).length >= 2) { w = c; break; } }
      const op = m.phase === 'pick' ? (rnd(3) ? 'pick' : 'tick') : m.phase === 'play' ? (rnd(14) ? 'guess' : rnd(2) ? 'giveUp' : 'tick') : 'again';
      if (op === 'pick') { out = R.pick(m, who, w, now); lua.push(`o=R.pick(m,${who + 1},"${w}",${now})`); }
      if (op === 'guess') { k = rnd(1000); out = R.guess(m, who, w, rand); reasons[out.split(' ')[0]] = 1; lua.push(`o=R.guess(m,${who + 1},"${w}",${f()})`); }
      if (op === 'tick') { now += rnd(m.phase === 'pick' ? 12 : 200); k = rnd(1000); out = R.tick(m, now, rand); lua.push(`o=R.tick(m,${now},${f()})`); }
      if (op === 'giveUp') { out = R.giveUp(m, who); if (!out) reasons.giveUp = 1; lua.push(`o=R.giveUp(m,${who + 1})`); }
      if (op === 'again') { out = R.again(m, who); lua.push(`o=R.again(m,${who + 1})`); }
      want.push([out, show(R.view(m, 0, now)), show(R.view(m, 1, now))].join('|'));
      lua.push(`p(o,${now})`);
    }
  }
  for (const r of ['', 'word', 'hit', 'near', 'miss', 'giveUp']) assert.ok(reasons[r], r + ' 상황이 나오지 않음');
  compare('rules', `local R=require("./CloudyRules")
local function rows(rs) local t={} for i,r in rs do t[i]=r.word..table.concat(r.marks) end return table.concat(t,"/") end
local function show(v) local t={${FIELDS.map((k) => 'v.' + k).join(',')},rows(v.rows),rows(v.otherRows)} for i,x in t do t[i]=tostring(x) end return table.concat(t,",") end
local m,o
local function p(o,now) print(tostring(o).."|"..show(R.view(m,1,now)).."|"..show(R.view(m,2,now))) end
`, lua, want);
});
test('추천 단어가 같다', { skip: !process.env.LUAU }, () => {
  const lua = [], want = [];
  for (let i = 0; i < 300; i++) { const len = 4 + i % 3, k = rnd(1e6); let a = k; const r = (n) => (a = a * 48271 % 2147483647) % n; const s = R.suggest(len, 5, r); assert.equal(new Set(s).size, 5); assert.ok(s.every((x) => R.canPick(x, len))); want.push(s.join(' ')); lua.push(`s(${len},${k})`); }
  const bits = ['a', 'st', 'clo', 'er', 'qz', 'cloud', 'ing', 'or', '']; for (const len of [4, 5, 6]) for (const b of bits) for (const n of [3, 8]) { const x = R.search(len, b, n); want.push(x.total + ' ' + x.words.join(' ')); lua.push(`f(${len},"${b}",${n})`); }
  compare('suggest', 'local R=require("./CloudyRules")\nlocal function s(len,a) print(table.concat(R.suggest(len,5,function(n) a=a*48271%2147483647 return a%n end)," ")) end\nlocal function f(l,b,n) local x=R.search(l,b,n) print(x.total.." "..table.concat(x.words," ")) end\n', lua, want);
});
test('날짜별 문제가 같다', { skip: !process.env.LUAU }, () => {
  const lua = [], want = [], one = (x) => [x.id || '', x.name, x.en, x.word || x.words.join(' ')].join(',');
  for (let d = 20800; d < 21600; d++) { want.push(one(D.daily(d)), one(D.weekly(d))); lua.push(`p(D.daily(${d})) p(D.weekly(${d}))`); }
  for (let m = 1; m <= 12; m++) { want.push(one(D.monthly(2027, m))); lua.push(`p(D.monthly(2027,${m}))`); }
  compare('daily', 'local D=require("./CloudyDaily")\nlocal function p(x:any) print((x.id or "")..","..x.name..","..x.en..","..(x.word or table.concat(x.words," "))) end\n', lua, want);
});
test('위스프와 스킨이 같다', { skip: !process.env.LUAU }, () => {
  const lua = [], want = []; let p = P.newProgress(), day = 100;
  for (let i = 0; i < 4000; i++) {
    if (i % 200 === 0) { p = P.newProgress(); lua.push('p=P.newProgress()'); }
    day += rnd(3) ? 0 : rnd(12) ? 1 : 2; const a = rnd(7) > 0, h = rnd(2) === 0, id = SKINS[rnd(SKINS.length)].id, mo = rnd(12) + 1, sc = rnd(9); let o, c;
    switch (rnd(7)) {
      case 6: o = P.attend(p, day); c = `attend(p,${day})`; break;
      case 0: case 1: o = P.finishDaily(p, day, a, h); c = `finishDaily(p,${day},${a},${h})`; break;
      case 2: { const e = 'w' + Math.floor(day / 7); const q = rnd(6) === 0; o = P.finishEvent(p, e, 5, 30, a, h, q); c = `finishEvent(p,"${e}",5,30,${a},${h},${q})`; break; }
      case 3: o = P.finishRush(p, day, sc); c = `finishRush(p,${day},${sc})`; break;
      case 4: { const q = rnd(4) === 0; o = P.finishDuel(p, day, a, sc % 3, q); c = `finishDuel(p,${day},${a},${sc % 3},${q})`; break; }
      default: o = P.buy(p, id, mo) + P.wear(p, id); c = `buy(p,"${id}",${mo})..P.wear(p,"${id}")`;
    }
    want.push([o, p.coins, P.streakNow(p, day), p.best, p.rushBest, p.skin, P.attendNext(p, day + 1)].join(',')); lua.push(`o=P.${c} s(o,${day})`);
  }
  compare('progress', 'local P=require("./CloudyProgress")\nlocal p,o\nlocal function s(o,d) print(table.concat({tostring(o),p.coins,P.streakNow(p,d),p.best,p.rushBest,p.skin,P.attendNext(p,d+1)},",")) end\n', lua, want);
});
