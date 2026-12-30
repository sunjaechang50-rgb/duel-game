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
const open = async (w, h, u = url) => { const c = await br.newContext({ viewport: { width: w, height: h }, hasTouch: true }); const p = await c.newPage(); p.setDefaultTimeout(9000); p.on('pageerror', (e) => errors.push(e.message)); await p.goto(u); return p; };
const word = async (p, w) => { for (const k of w + '+') await p.locator(`[data-k="${k}"]`).tap(); await p.waitForTimeout(150); };
const say = (p) => p.locator('#say').innerText();
const shot = (p, n) => p.waitForTimeout(700).then(() => p.screenshot({ path: `${shots}/${n}.png` }));

// 두 묶음은 서로 상관없어서 동시에 돌린다
const fits = async (p, n) => assert.ok(await p.evaluate(() => [...document.querySelectorAll('.board')].filter((b) => b.offsetWidth).every((b) => { const B = b.getBoundingClientRect(); return B.right <= innerWidth && [...b.querySelectorAll('.tile')].every((t) => t.getBoundingClientRect().right <= B.right - 4); })), n + ' 판이 넘침');
async function longDuel() {                                       // 가장 좁은 화면에서 6글자 대결
  const a = await open(360, 640); await a.tap('#modes button:nth-child(3)'); await a.tap('#host'); await a.waitForSelector('#code:visible');
  const b = await open(844, 390, url + '#' + await a.innerText('#code')); await b.waitForSelector('#game:visible');
  await word(a, 'silver'); await word(b, 'garden'); await a.waitForTimeout(200); await word(a, 'orange'); await word(b, 'window'); await word(b, 'silver');
  await a.waitForTimeout(200); await shot(a, 'long-small'); await fits(a, '360'); await fits(b, '844');
}
async function duel() {
const a = await open(820, 1180); await shot(a, 'home-pad');
await a.tap('#host'); await a.waitForSelector('#code:visible'); const code = await a.innerText('#code'); await shot(a, 'wait');
const b = await open(390, 780, url + '#' + code);                    // 초대 링크로 들어온다
await b.waitForSelector('#game:visible'); await a.waitForSelector('#game:visible');
await word(a, 'zzzzz'); assert.match(await say(a), /낼 수 없는/); for (let i = 0; i < 5; i++) await a.locator('[data-k="-"]').tap();
await word(a, 'storm'); assert.match(await say(a), /정하고 있어요/); await shot(b, 'pick-phone');
await word(b, 'cloud'); await a.waitForTimeout(300); assert.match(await say(a), /둘 다 정했어요/); assert.match(await a.innerText('#time'), /0:0[45]/);
await word(b, 'house'); await word(b, 'plant'); await word(a, 'house');
await word(b, 'worst'); await shot(b, 'play-phone'); await fits(b, '390'); await fits(a, '820'); await word(b, 'storm'); await a.waitForTimeout(300);
assert.match(await say(a), /상대가 4번에 맞혔어요. 3번 안에/); await word(a, 'clown'); await shot(a, 'play-pad');
await a.keyboard.type('cloud'); await a.keyboard.press('Enter');     // 실제 키보드
await a.waitForSelector('#end:visible'); await b.waitForSelector('#end:visible');
assert.equal(await a.innerText('#endTitle'), '이겼어요!'); assert.equal(await b.innerText('#endTitle'), '졌어요');
assert.equal(await a.innerText('#score'), '나 1 : 0 상대'); assert.equal(await b.innerText('#score'), '나 0 : 1 상대');
await shot(b, 'end-phone'); await b.tap('#look'); await shot(b, 'look-phone'); await b.tap('#back');
await a.tap('#again'); await b.waitForTimeout(300); assert.match(await b.innerText('#again'), /상대가 기다려요/); await b.tap('#again');
await a.waitForFunction(() => document.querySelector('#say').textContent.includes('정해 주세요'));
const c = await open(390, 780); await c.fill('#joinCode', code); await c.tap('#joinForm button'); await c.waitForSelector('#homeSay:visible', { timeout: 25000 }); console.log('세 번째 사람:', await c.innerText('#homeSay'));
await b.tap('#leave'); await a.waitForSelector('#home:visible', { timeout: 25000 }); console.log('상대가 나감:', await a.innerText('#homeSay'));
}
async function solo([w, h, n]) {
  const p = await open(w, h); await p.tap('#modes button:nth-child(3)'); await p.tap('#solo'); await word(p, 'cloudy');
  const o = await p.evaluate(() => [document.documentElement.scrollWidth - innerWidth, document.documentElement.scrollHeight - innerHeight]); console.log(n, '넘침', o); await shot(p, n);
  for (const x of ['orange', 'silver', 'window', 'garden', 'pocket']) await word(p, x); assert.ok(await p.locator('#end').isVisible());
}
const sizes = [[360, 640, 'solo-small'], [1280, 720, 'solo-pc'], [844, 390, 'solo-land'], [1180, 820, 'solo-padland']];
await Promise.all([duel(), longDuel(), ...sizes.map(solo)]);
console.log('오류', errors); await br.close(); process.exit(errors.length ? 1 : 0);
