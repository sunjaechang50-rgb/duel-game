// 글자 수별 난이도: 힌트에 맞는 익숙한 단어를 아무거나 고르는 사람을 흉내 내, 몇 번 만에 맞히는지 센다.
import { readFileSync } from 'node:fs';
import { mark } from '../src/rules.js';
const L = JSON.parse(readFileSync('data/words.json')); let s = 11; const r = (n) => (s = s * 48271 % 2147483647) % n;
for (const n of [4, 5, 6]) {
  const A = L[n].answers, N = 3000, hist = Array(16).fill(0);
  for (let g = 0; g < N; g++) {
    const secret = A[r(A.length)]; let left = A, t = 0;
    for (;;) { const w = left[r(left.length)]; t++; if (w === secret) break; const m = mark(w, secret).join(''); left = left.filter((x) => x !== w && mark(w, x).join('') === m); }
    hist[Math.min(t, 15)]++;
  }
  const by = (k) => Math.round(hist.slice(0, k + 1).reduce((a, b) => a + b) / N * 100);
  console.log(`${n}글자: 평균 ${(hist.reduce((a, c, i) => a + c * i, 0) / N).toFixed(2)}번, 성공률 5번 ${by(5)}%, 6번 ${by(6)}%, 7번 ${by(7)}%, 8번 ${by(8)}%`);
}
