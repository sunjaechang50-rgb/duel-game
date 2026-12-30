// 브라우저 두 개로 1대1을 끝까지 해 본다: node tools/play.mjs (chromium 경로는 CHROME)
import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { readFileSync, mkdirSync } from 'node:fs';
import { PeerServer } from 'peer';
import assert from 'node:assert/strict';
PeerServer({ port: 9107, host: '127.0.0.1', path: '/' });
createServer((q, s) => { s.setHeader('content-type', 'text/html; charset=utf-8'); s.end(readFileSync('dist/index.html')); }).listen(8099);
const url = 'http://127.0.0.1:8099/?broker=9107', shots = process.env.SHOTS || '/tmp/shots'; mkdirSync(shots, { recursive: true });
const br = await chromium.launch({ executablePath: process.env.CHROME, args: ['--disable-features=WebRtcHideLocalIpsWithMdns'] });
const errors = [];
const open = async (w, h, u = url) => { const c = await br.newContext({ viewport: { width: w, height: h }, hasTouch: true, permissions: ['clipboard-read', 'clipboard-write'] }); const p = await c.newPage(); p.setDefaultTimeout(9000); p.on('pageerror', (e) => errors.push(e.message)); await p.goto(u); return p; };
const word = async (p, w) => { if (await p.locator('#end').isVisible()) return;   // 무작위 정답을 우연히 맞혔을 때
  for (const k of w + '+') await p.locator(`[data-k="${k}"]`).tap(); await p.waitForTimeout(150); };
const say = (p) => p.locator('#say').innerText();
const shot = (p, n) => p.waitForTimeout(700).then(() => p.screenshot({ path: `${shots}/${n}.png` }));

// 두 묶음은 서로 상관없어서 동시에 돌린다
const fits = async (p, n) => assert.ok(await p.evaluate(() => [...document.querySelectorAll('.board')].filter((b) => b.offsetWidth).every((b) => { const B = b.getBoundingClientRect(); return B.right <= innerWidth && [...b.querySelectorAll('.tile')].every((t) => t.getBoundingClientRect().right <= B.right - 4); })), n + ' 판이 넘침');
async function longDuel() {                                       // 가장 좁은 화면에서 6글자 대결
  const a = await open(360, 640); await a.tap('#modes button:nth-child(3)'); await a.tap('#hard'); await a.tap('#host'); await a.waitForSelector('#code:visible');
  const b = await open(844, 390, url + '#' + await a.innerText('#code')); await b.waitForSelector('#game:visible');
  await b.locator('[data-k="g"]').tap(); await shot(b, 'pick-land'); await a.locator('[data-k="s"]').tap(); await shot(a, 'find-small'); for (const p of [a, b]) { const o = await p.evaluate(() => [document.documentElement.scrollWidth - innerWidth, document.documentElement.scrollHeight - innerHeight]); assert.ok(o[0] <= 0 && o[1] <= 0, '단어 정하는 화면이 넘침 ' + o); await p.locator('[data-k="-"]').tap(); } await word(a, 'silver'); await word(b, 'garden'); await a.waitForTimeout(200); await word(a, 'orange'); assert.match(await b.innerText('#topic'), /하드 모드/); await word(b, 'silver');
  await a.waitForTimeout(200); await shot(a, 'long-small'); await fits(a, '360'); await fits(b, '844');
}
const secrets = async (p) => (await import('../src/daily.js')).daily(await p.evaluate(() => { const d = new Date(); return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5); })).word;
const at = async (date, w = 820, h = 1180, saved) => {               // 정해진 날짜로 연다
  const c = await br.newContext({ viewport: { width: w, height: h }, hasTouch: true, storageState: saved }); const p = await c.newPage(); p.setDefaultTimeout(9000);
  p.on('pageerror', (e) => errors.push(e.message)); await p.clock.install({ time: new Date(date) }); await p.goto(url); return p;
};
async function themes() {                                           // 테마 데이, 연속 기록, 위스프, 이벤트, 상점
  let p = await at('2026-12-30T10:00:00'); await shot(p, 'home-pad2'); await p.tap('#attend'); assert.match(await p.innerText('#coinChip'), /5/); assert.ok(await p.locator('#attend').isDisabled());
  await p.tap('#daily'); assert.match(await p.innerText('#topic'), /음식과 음료 \(Food & Drink\)/);
  const answer = await secrets(p), wrong = { 4: ['fuzz', 'jinx'], 5: ['fuzzy', 'jumbo'], 6: ['jigsaw', 'buzzer'] }[answer.length];
  await word(p, wrong[0]); assert.match(await say(p), /4번 남았어요/); await shot(p, 'daily');
  await p.reload(); assert.match(await p.innerText('#daily'), /이어서/); await p.tap('#daily'); assert.match(await say(p), /4번 남았어요/);   // 새로고침해도 기회가 그대로
  await word(p, answer); assert.match(await p.innerText('#earn'), /위스프 20개.*1일 연속/s); assert.ok(await p.locator('#again').isHidden()); await shot(p, 'daily-end');
  await p.tap('#quit'); assert.ok(await p.locator('#daily').isDisabled()); assert.match(await p.innerText('#todaySay'), /내일은 자연과 날씨예요/);
  p = await at('2026-12-31T10:00:00', 390, 780, await p.context().storageState()); assert.match(await p.innerText('#streakChip'), /1일/); await p.tap('#attend'); assert.match(await p.innerText('#attend'), /2일째/);
  await p.tap('#daily'); await word(p, await secrets(p)); assert.match(await p.innerText('#earn'), /위스프 25개.*지금 55개.*2일 연속/s); await p.tap('#quit');
  await p.tap('[data-pack="1"]'); for (const [i, w] of ['winter', 'jolly', 'sleigh'].entries()) { await word(p, w); assert.match(await p.innerText('#earn'), /10개/); if (i < 2) await p.tap('#again'); }
  await p.tap('#quit'); assert.match(await p.innerText('[data-pack="1"]'), /3\/10/); assert.match(await p.innerText('#coinChip'), /85/); await shot(p, 'home-phone');
  await p.tap('#coinChip'); await p.locator('.skin', { hasText: '다크 코지' }).locator('button').tap(); assert.match(await p.innerText('#shopSay'), /15개 더/);
  assert.ok(await p.locator('.skin', { hasText: '봄 파스텔' }).locator('button').isDisabled());
  await p.evaluate(() => { const s = JSON.parse(localStorage.cloudywordy); s.progress.coins = 999; localStorage.cloudywordy = JSON.stringify(s); }); await p.reload(); await p.tap('#coinChip');
  await p.locator('.skin', { hasText: '다크 코지' }).locator('button').tap(); assert.equal(await p.evaluate(() => document.body.dataset.skin), 'cozy'); assert.match(await p.innerText('#wallet'), /899/);
  await shot(p, 'shop'); await p.reload(); assert.equal(await p.evaluate(() => document.body.dataset.skin), 'cozy');
}
async function rushHard() {
  const p = await at('2026-12-30T10:00:00', 1180, 820); await p.tap('#hard'); await p.tap('#rush'); assert.match(await p.innerText('#topic'), /타임 어택 · 하드 모드/);
  await word(p, 'house'); let hit = 0; for (const w of ['plant', 'crumb', 'fjord', 'vixen', 'waltz', 'gypsy']) { await word(p, w); if (/하드 모드:/.test(await say(p))) hit++; for (let i = 0; i < 5; i++) await p.keyboard.press('Backspace'); }
  assert.ok(hit > 0, '하드 모드가 막지 않음'); await shot(p, 'rush');
  await p.clock.runFor(185000); assert.match(await p.innerText('#endTitle'), /개 맞혔어요/);
}
async function skins() {                                            // 스킨마다 글자와 바탕의 밝기 차이를 재고 화면을 찍는다
  const p = await at('2026-12-30T10:00:00', 420, 760);
  for (const id of ['cloud', 'mono', 'cozy', 'paper', 'cafe', 'arcade', 'spring', 'summer', 'autumn', 'winter']) {
    await p.evaluate((id) => localStorage.setItem('cloudywordy', JSON.stringify({ progress: { skin: id, skins: { [id]: true } } })), id); await p.reload(); await p.tap('#solo'); await word(p, 'crane'); await word(p, 'moist');
    const low = await p.evaluate(() => {
      const lum = (c) => { const v = c.map((x) => (x /= 255) <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return v[0] * .2126 + v[1] * .7152 + v[2] * .0722; };
      const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true }), s = getComputedStyle(document.body);
      const rgb = (n) => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = s.getPropertyValue(n).trim(); cv.fillRect(0, 0, 1, 1); return [...cv.getImageData(0, 0, 1, 1).data].slice(0, 3); };
      const ratio = (a, b) => { const [x, y] = [lum(rgb(a)), lum(rgb(b))].sort((p, q) => q - p); return (x + .05) / (y + .05); };
      return [['--hitink', '--hit'], ['--nearink', '--near'], ['--missink', '--miss'], ['--ink', '--key'], ['--ink', '--card'], ['--ink', '--soft'], ['--keyoffink', '--keyoff'], ['--deepink', '--deep']].map(([a, b]) => [a, ratio(a, b).toFixed(1)]).filter((x) => x[1] < 4.5).concat([['--hit', '--near'], ['--hit', '--miss'], ['--near', '--miss']].map(([a, b]) => [a + b, ratio(a, b).toFixed(1)]).filter((x) => x[1] < 1.25));
    });
    if (low.length) console.log('색 확인', id, JSON.stringify(low)); await shot(p, 'skin-' + id);
  }
}
async function duel() {
const a = await open(820, 1180); await shot(a, 'home-pad');
await a.tap('#host'); await a.waitForSelector('#code:visible'); const code = await a.innerText('#code'); await shot(a, 'wait');
const b = await open(390, 780, url + '#' + code);                    // 초대 링크로 들어온다
await b.waitForSelector('#game:visible'); await a.waitForSelector('#game:visible');
const type = async (p, w) => { for (const k of w) await p.locator(`[data-k="${k}"]`).tap(); };
await type(a, 'zzzzz'); assert.match(await a.innerText('#findSay'), /낼 수 없어요/); assert.ok(await a.locator('#give').isDisabled() && await a.locator('[data-k="+"]').isDisabled()); for (let i = 0; i < 5; i++) await a.locator('[data-k="-"]').tap();
await type(a, 'sto'); assert.match(await a.innerText('#findSay'), /개를 찾았어요/); await shot(a, 'find-pad'); await type(a, 'r'); await a.locator('#ideas button', { hasText: /^storm$/ }).tap(); assert.match(await a.innerText('#findSay'), /STORM, 낼 수 있는/); await a.tap('#give'); assert.match(await say(a), /정하고 있어요/); await b.tap('#suggest'); assert.equal(await b.locator('#ideas button').count(), 5); await b.locator('#ideas button').first().tap();
assert.equal((await b.innerText('#mine')).replace(/\s/g, '').toLowerCase(), (await b.locator('#ideas button').first().textContent())); await shot(b, 'pick-phone'); for (let i = 0; i < 5; i++) await b.locator('[data-k="-"]').tap(); await type(b, 'cl'); await shot(b, 'find-phone'); for (let i = 0; i < 2; i++) await b.locator('[data-k="-"]').tap();
await word(b, 'cloud'); await a.waitForTimeout(300); assert.match(await say(a), /둘 다 정했어요/); assert.match(await a.innerText('#time'), /0:0[45]/);
await word(b, 'house'); await word(b, 'plant'); await word(a, 'house');
await word(b, 'worst'); await shot(b, 'play-phone'); await fits(b, '390'); await fits(a, '820'); await word(b, 'storm'); await a.waitForTimeout(300);
assert.match(await say(a), /상대가 4번에 맞혔어요. 3번 안에/); await word(a, 'clown'); await shot(a, 'play-pad');
await a.keyboard.type('cloud'); await a.keyboard.press('Enter');     // 실제 키보드
await a.waitForSelector('#end:visible'); await b.waitForSelector('#end:visible');
assert.equal(await a.innerText('#endTitle'), '이겼어요!'); assert.equal(await b.innerText('#endTitle'), '졌어요');
assert.equal(await a.innerText('#score'), '나 1 : 0 상대'); assert.equal(await b.innerText('#score'), '나 0 : 1 상대');
assert.match(await b.innerText('#earn'), /위스프 3개/); assert.match(await a.innerText('#earn'), /위스프 10개/);
await b.tap('#share'); await b.waitForTimeout(200); const text = await b.evaluate(() => document.querySelector('#shareBox').value || navigator.clipboard.readText()); console.log(text); assert.match(text, /졌어요 \(나 4번, 상대 3번\)/); assert.match(text, /🟦🟦🟦🟦🟦\n걸린 시간 0:\d\d · 위스프 \+3/); assert.ok(!/storm|cloud\b/i.test(text.replace('Cloudywordy', '').replace(/http.*/, ''))); await shot(b, 'end-phone'); await b.tap('#look'); await shot(b, 'look-phone'); await b.tap('#back');
await a.tap('#again'); await b.waitForTimeout(300); assert.match(await b.innerText('#again'), /상대가 기다려요/); await b.tap('#again');
await a.waitForFunction(() => document.querySelector('#say').textContent.includes('정해 주세요'));
const c = await open(390, 780); await c.fill('#joinCode', code); await c.tap('#joinForm button'); await c.waitForSelector('#homeSay:visible', { timeout: 25000 }); console.log('세 번째 사람:', await c.innerText('#homeSay'));
await b.tap('#leave'); await a.waitForSelector('#home:visible', { timeout: 25000 }); console.log('상대가 나감:', await a.innerText('#homeSay'));
}
async function give() {                                             // 포기하기: 대결(양쪽), 이벤트, 오늘의 테마, 타임 어택
  const a = await open(360, 640); await a.tap('#host'); await a.waitForSelector('#code:visible'); const b = await open(844, 390, url + '#' + await a.innerText('#code')); await b.waitForSelector('#game:visible');
  assert.ok(await a.locator('#giveup').isHidden()); await word(a, 'storm'); await word(b, 'cloud'); await a.waitForSelector('#giveup:visible'); await word(a, 'house'); await word(b, 'plant'); await shot(a, 'give-bar'); await shot(b, 'give-land');
  for (const p of [a, b]) { const o = await p.evaluate(() => [document.documentElement.scrollWidth - innerWidth, document.documentElement.scrollHeight - innerHeight]); assert.ok(o[0] <= 0 && o[1] <= 0, '넘침 ' + o); }
  await b.tap('#giveup'); await b.tap('#keep'); assert.ok(await b.locator('#sure').isHidden()); assert.ok(await a.locator('#end').isHidden());   // 취소하면 그대로
  await b.tap('#giveup'); await shot(b, 'give-sure-land'); await a.tap('#giveup'); await shot(a, 'give-sure'); await b.tap('#giveNow'); await a.waitForSelector('#end:visible'); await b.waitForSelector('#end:visible');
  assert.ok(await a.locator('#sure').isHidden()); assert.match(await a.innerText('#endWhy'), /상대가 포기/); assert.match(await a.innerText('#earn'), /10개/); assert.equal(await b.innerText('#endTitle'), '졌어요'); assert.ok(await b.locator('#earn').isHidden()); await shot(b, 'give-end');
  const p = await at('2026-12-31T10:00:00', 390, 780), quit = async () => { await p.tap('#giveup'); await p.tap('#giveNow'); };
  await p.tap('[data-pack="1"]'); for (let i = 0; i < 10; i++) { if (i) await p.tap('#again'); await quit(); } assert.match(await p.innerText('#earn'), /보너스는 없어요/); await p.tap('#quit'); assert.match(await p.innerText('#coinChip'), /위스프 0 /);
  await p.tap('#daily'); await quit(); await p.tap('#quit'); assert.ok(await p.locator('#daily').isDisabled()); await p.tap('#rush'); await shot(p, 'give-rush'); await quit(); assert.match(await p.innerText('#endTitle'), /0개/);
}
async function solo([w, h, n]) {
  const p = await open(w, h); await p.tap('#modes button:nth-child(3)'); await p.tap('#solo'); await word(p, 'cloudy');
  const o = await p.evaluate(() => [document.documentElement.scrollWidth - innerWidth, document.documentElement.scrollHeight - innerHeight]); console.log(n, '넘침', o); await shot(p, n);
  for (const x of ['orange', 'silver', 'window', 'garden', 'pocket']) await word(p, x); if (n === 'solo-pc') assert.ok(await p.locator('#end').isVisible());
}
const sizes = [[360, 640, 'solo-small'], [1280, 720, 'solo-pc'], [844, 390, 'solo-land'], [1180, 820, 'solo-padland']];
await Promise.all([duel(), longDuel(), themes(), rushHard(), skins(), give(), ...sizes.map(solo)]);
console.log('오류', errors); await br.close(); process.exit(errors.length ? 1 : 0);
