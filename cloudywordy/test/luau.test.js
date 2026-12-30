// 웹 규칙과 로블록스 규칙에 같은 대결을 시키고 결과가 똑같은지 본다. LUAU=실행 파일 경로
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { writeFileSync, rmSync } from 'node:fs';
import * as R from '../src/rules.js';
import { WORDS } from '../src/worddata.js';
let seed = 7; const rnd = (n) => { seed = (seed * 16807) % 2147483647; return seed % n; };
const any = (len) => { const s = WORDS[len]['AABC'[rnd(4)]], i = rnd(s.length / len) * len; return s.slice(i, i + len); };
const show = (v) => [v.mode, v.solo, v.phase, v.left, v.limit, v.picked, v.otherPicked, v.solved, v.otherSolved, v.result, v.reason, v.again, v.otherAgain, v.answer, v.otherAnswer,
  ...[v.rows, v.otherRows].map((rs) => rs.map((r) => r.word + r.marks.join('')).join('/'))].join(',');

test('웹과 로블록스 규칙이 같다', { skip: !process.env.LUAU }, () => {
  const lua = [], want = [];
  for (let g = 0; g < 400; g++) {
    const mode = ['basic', 'short', 'long'][g % 3], len = R.MODES[mode].len, solo = g % 5 === 0;
    let now = 0, k = rnd(1000); const m = solo ? R.newSolo(mode, 0, (n) => k % n) : R.newMatch(mode, 0);
    lua.push(solo ? `m=R.newSolo("${mode}",0,function(n) return ${k}%n end)` : `m=R.newMatch("${mode}",0)`);
    for (let s = 0; s < 22; s++) {
      const who = solo ? 0 : rnd(2); now += rnd(12); let out;
      const w = m.phase === 'play' && rnd(6) === 0 ? m.players[who].secret : rnd(8) ? any(len) : 'zzzzzz'.slice(0, len);
      const op = m.phase === 'pick' ? (rnd(3) ? 'pick' : 'tick') : m.phase === 'play' ? (rnd(12) ? 'guess' : 'tick') : 'again';
      if (op === 'pick') { out = R.pick(m, who, w, now); lua.push(`o=R.pick(m,${who + 1},"${w}",${now})`); }
      if (op === 'guess') { out = R.guess(m, who, w); lua.push(`o=R.guess(m,${who + 1},"${w}")`); }
      if (op === 'tick') { now += rnd(m.phase === 'pick' ? 12 : 200); k = rnd(1000); out = R.tick(m, now, (n) => k % n); lua.push(`o=R.tick(m,${now},function(n) return ${k}%n end)`); }
      if (op === 'again') { out = R.again(m, who); lua.push(`o=R.again(m,${who + 1})`); }
      want.push([out, show(R.view(m, 0, now)), show(R.view(m, 1, now))].join('|'));
      lua.push(`p(o,${now})`);
    }
  }
  const head = `local R=require("./CloudyRules")
local function rows(rs) local t={} for i,r in rs do t[i]=r.word..table.concat(r.marks) end return table.concat(t,"/") end
local function show(v) local t={v.mode,v.solo,v.phase,v.left,v.limit,v.picked,v.otherPicked,v.solved,v.otherSolved,v.result,v.reason,v.again,v.otherAgain,v.answer,v.otherAnswer,rows(v.rows),rows(v.otherRows)} for i,x in t do t[i]=tostring(x) end return table.concat(t,",") end
local m,o
local function p(o,now) print(tostring(o).."|"..show(R.view(m,1,now)).."|"..show(R.view(m,2,now))) end
`;
  // 함수 하나가 너무 길어지지 않게 나눈다
  let body = ''; for (let i = 0; i < lua.length; i += 500) body += `(function()\n${lua.slice(i, i + 500).join('\n')}\nend)();\n`;
  const file = new URL('../roblox/_check.luau', import.meta.url).pathname;
  writeFileSync(file, head + body);
  try {
    const got = execFileSync(process.env.LUAU, [file], { maxBuffer: 1e8 }).toString().trim().split('\n');
    assert.equal(got.length, want.length);
    want.forEach((x, i) => assert.equal(got[i], x, '줄 ' + i));
    console.log('비교한 상황', want.length);
  } finally { rmSync(file); }
});
