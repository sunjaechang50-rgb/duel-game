// SCOWL 단어 목록에서 게임용 목록을 만든다: node tools/words.mjs
// A 자동으로 뽑는 쉬운 단어, B 문제로 낼 수 있는 단어(A 포함), C 추측할 때만 되는 드문 단어
import w from 'wordlist-english';
import { writeFileSync } from 'node:fs';
const BLOCK = /^(anal|anus|arse\w*|ass|asses|bitch\w*|boob\w*|bugger|chink\w*|cock\w?|coon\w?|crap\w*|cunt\w*|damn\w*|dago\w*|dick\w?|dildo\w?|dyke\w?|faggot|fag\w?|fuck\w*|gook\w?|homo\w?|incest|jizz|kike\w?|kinky|lesbo\w?|nazi\w*|negro|nigg\w*|nude\w?|orgasm|orgy|paki\w?|penis|piss\w*|porn\w*|prick\w?|pube\w?|pussy|queer\w?|raped|rapes|rape|raper|rapist|retard|semen|sexy|shit\w*|slut\w*|sperm\w?|spic\w?|spunk|tits|tranny|turd\w?|twat\w?|vagina|wank\w*|whore\w?|wop\w?|kill\w*|suicide|murder|bloody|drug\w?|hell|devil)$/;
const upto = (max) => {
  const s = new Set();
  for (const k of Object.keys(w)) { const m = k.match(/\/(\d+)$/); if (m && +m[1] <= max) for (const x of w[k]) if (/^[a-z]+$/.test(x)) s.add(x); }
  return s;
};
const easy = upto(20), mid = upto(50), all = upto(70), out = {};
const inflected = (x) => (/s$/.test(x) && !/ss$/.test(x) && (all.has(x.slice(0, -1)) || all.has(x.slice(0, -2)))) || (/ed$/.test(x) && (all.has(x.slice(0, -1)) || all.has(x.slice(0, -2))));
for (const n of [4, 5, 6]) {
  const pick = (set, f) => [...set].filter((x) => x.length === n && f(x)).sort();
  const A = pick(easy, (x) => !BLOCK.test(x) && !inflected(x));
  const B = pick(mid, (x) => !BLOCK.test(x) && !A.includes(x));
  const C = pick(all, (x) => !A.includes(x) && !B.includes(x));
  out[n] = { A: A.join(''), B: B.join(''), C: C.join('') };
  console.log(n, A.length, B.length, C.length, A.filter((_, i) => i % 60 === 0).join(' '));
}
writeFileSync('src/worddata.js', '// tools/words.mjs가 만든 파일. 원본: SCOWL (WORDS-LICENSE.txt)\nexport const WORDS = ' + JSON.stringify(out) + ';\n');
writeFileSync('roblox/CloudyWords.luau', '-- tools/words.mjs가 만든 파일. 원본: SCOWL (WORDS-LICENSE.txt)\nreturn {\n' + [4, 5, 6].map((n) => `\t[${n}] = { A = "${out[n].A}", B = "${out[n].B}", C = "${out[n].C}" },`).join('\n') + '\n}\n');
