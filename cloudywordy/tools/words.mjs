// 게임용 단어 목록을 만든다: node tools/words.mjs
// A 정답용(자동 출제에 쓰는 익숙한 단어), B 입력만 되는 보통 단어, C 입력만 되는 드문 단어. 문제와 출제는 A에서만, 추측은 A+B+C에서
// 자료: SCOWL(흔한 정도가 단계로 나뉨)과 ENABLE(data/enable1.txt, 퍼블릭 도메인). 비속어 거르기: badwords-list(MIT)와 아래 목록.
import w from 'wordlist-english';
import * as badMod from 'badwords-list';
import { readFileSync, writeFileSync } from 'node:fs';
const LEVEL = { 4: 40, 5: 40, 6: 35 };                 // 정답용의 흔한 정도. 6글자는 더 엄격하게
const OK = 'knob knobs screw screws flange'.split(' ');
const BLOCK = /^(anal|anus|arse\w*|ass|asses|bastard|bitch\w*|bimbo\w?|boob\w*|booty|boner\w?|bugger\w?|butt|chink\w*|cock\w?|condom|coon\w?|crap\w*|cretin|cunt\w*|damn\w*|dago\w*|dick\w?|dildo\w?|dyke\w?|erect\w?|erotic|faggot|fag\w?|fuck\w*|genital|gook\w?|gypsy|harlot|heroin|homo\w?|hooker|incest|jizz|junkie|kike\w?|kinky|knocker|lesbo\w?|lust\w?|molest|nazi\w*|negro\w?|nigg\w*|nipple|nude\w?|nudity|orgasm|orgy|orgies|paki\w?|pansy|penis|phalli|piss\w*|porn\w*|prick\w?|pube\w?|pubic|pussy|queer\w?|raped|rapes|rape|raper|raping|rapist|rectal|rectum|retard|scrota|semen|sexed|sexes|sexier|sexily|sexism|sexist|sexual|sexy|shit\w*|slave\w?|slut\w*|sodomy|sperm\w?|spic\w?|spunk\w?|squaw|strip\w?er|tits|titty|testes|testis|tranny|turd\w?|twat\w?|uterus|vagina|vulva\w?|wank\w*|whore\w?|wop\w?|kill\w*|suicide|sadism|sadist|murder|bloody|drug\w?|hell|devil)$/;
const blocked = new Set((badMod.array || badMod.default.array).map((x) => x.toLowerCase()).filter((x) => !OK.includes(x)));
const clean = (x) => !BLOCK.test(x) && !blocked.has(x);
const upto = (max, only = /./) => {
  const s = new Set();
  for (const k of Object.keys(w)) { const m = k.match(/\/(\d+)$/); if (m && +m[1] <= max && only.test(k)) for (const x of w[k]) if (/^[a-z]+$/.test(x)) s.add(x); }
  return s;
};
const base = upto(50), easy = upto(20), scowl = upto(70);
const enable = readFileSync('data/enable1.txt', 'utf8').split(/\s+/).filter((x) => /^[a-z]{4,6}$/.test(x));
const all = new Set([...scowl, ...enable]);
// s나 ed로 끝나지만 복수형, 과거형이 아닌 단어
const KEEP = new Set('news lens gas bias atlas alias chaos focus basis bonus virus census canvas always perhaps series species mars does goes this thus plus yes iris oasis crisis genius status campus circus cactus corpus discus lotus locus mucus minus nexus rebus sinus torus ethos pathos cosmos tennis pelvis menses ourselves need seed feed deed weed reed heed speed breed bleed greed creed steed tweed freed indeed exceed proceed naked wicked sacred hatred kindred biped sled shed shred hundred embed imbed coed unwed'.split(' '));
export function inflected(x) {
  if (KEEP.has(x)) return false;
  const has = (b) => b.length > 1 && base.has(b);
  if (/[^s]s$/.test(x) && (has(x.slice(0, -1)) || (/es$/.test(x) && has(x.slice(0, -2))) || (/ies$/.test(x) && has(x.slice(0, -3) + 'y')) || (/ves$/.test(x) && (has(x.slice(0, -3) + 'f') || has(x.slice(0, -3) + 'fe'))))) return true;
  if (/ed$/.test(x)) { const b = x.slice(0, -2); return has(b) || has(b + 'e') || (/ied$/.test(x) && has(x.slice(0, -3) + 'y')) || (b.at(-1) === b.at(-2) && has(b.slice(0, -1))); }
  return false;
}
// 6글자의 -ing, -er, -ly 등은 아주 흔한 것만 정답으로 쓴다.
const derived = (x) => { const m = x.match(/^(.+?)(ing|er|or|est|ly|y)$/); if (!m) return false; const b = m[1]; return base.has(b) || base.has(b + 'e') || base.has(b + 'y') || (b.at(-1) === b.at(-2) && base.has(b.slice(0, -1))) || (/i$/.test(b) && base.has(b.slice(0, -1) + 'y')); };
// 훑어보며 뺀 낯선 단어(data/drop.txt). 추측할 때는 그대로 쓸 수 있다.
const UNUSUAL = new Set(readFileSync('data/drop.txt', 'utf8').split(/\s+/));
const DROP = new Set('ain aint dont wont cant isnt hasnt didnt doesnt shant arent thous maxes maxed pends pended enzed fezzes monies feces herpes loonie weest redid stats specs'.split(' '));
const out = {}, lists = {};
for (const n of [4, 5, 6]) {
  const pick = (set, f) => [...set].filter((x) => x.length === n && f(x)).sort();
  const common = upto(LEVEL[n], /^english\/(american\/)?\d/);   // 영국, 호주, 캐나다에서만 쓰는 철자는 정답에서 뺀다
  const A = pick(common, (x) => all.has(x) && clean(x) && !DROP.has(x) && !UNUSUAL.has(x) && !inflected(x) && (n < 6 || !derived(x) || easy.has(x)));
  const a = new Set(A), B = pick(base, (x) => clean(x) && !a.has(x)), b = new Set(B);
  const C = pick(all, (x) => !a.has(x) && !b.has(x));
  out[n] = { A: A.join(''), B: B.join(''), C: C.join('') };
  lists[n] = { answers: A, allowed: [...A, ...B, ...C].sort() };
  console.log(`${n}글자: 정답 풀 ${A.length}, 입력 풀 ${lists[n].allowed.length}`);
}
writeFileSync('src/worddata.js', '// tools/words.mjs가 만든 파일. 원본: SCOWL, ENABLE (WORDS-LICENSE.txt)\nexport const WORDS = ' + JSON.stringify(out) + ';\n');
writeFileSync('roblox/CloudyWords.luau', '-- tools/words.mjs가 만든 파일. 원본: SCOWL, ENABLE (WORDS-LICENSE.txt)\nreturn {\n' + [4, 5, 6].map((n) => `\t[${n}] = { A = "${out[n].A}", B = "${out[n].B}", C = "${out[n].C}" },`).join('\n') + '\n}\n');
writeFileSync('data/words.json', JSON.stringify(lists));

// 테마와 이벤트: 4~6글자이고 사전에 있는 단어만 남긴다. 순서는 섞되 늘 같다.
const T = await import('../data/themes.mjs');
let seed = 20261230; const rnd = (n) => (seed = seed * 48271 % 2147483647) % n;
const cut = (g, mix) => {
  const ok = [...new Set(g.words)].filter((x) => x.length >= 4 && x.length <= 6 && lists[x.length].allowed.includes(x) && clean(x));
  if (mix ? ok.length < 52 : ok.length !== 10) throw new Error('단어 수가 맞지 않음 ' + g.name + ok.length);
  if (mix) for (let i = ok.length - 1; i > 0; i--) { const j = rnd(i + 1); [ok[i], ok[j]] = [ok[j], ok[i]]; }
  return { name: g.name, en: g.en, words: ok };
};
const data = { THEMES: T.THEMES.map((g) => cut(g, true)), WEEKLY: T.WEEKLY.map((g) => cut(g)), MONTHLY: T.MONTHLY.map((g) => cut(g)), SKINS: T.SKINS.map((s) => ({ season: [], ...s })) };
console.log('테마 단어 수', data.THEMES.map((t) => t.words.length).join(' '));
const lua = (v) => Array.isArray(v) ? `{ ${v.map(lua).join(', ')} }` : typeof v === 'object' ? `{ ${Object.entries(v).map(([k, x]) => `${k} = ${lua(x)}`).join(', ')} }` : JSON.stringify(v);
const NOTE = 'tools/words.mjs가 만든 파일. 고칠 때는 data/themes.mjs를 고친다.\n';
writeFileSync('src/themedata.js', '// ' + NOTE + Object.entries(data).map(([k, v]) => `export const ${k} = ${JSON.stringify(v)};\n`).join(''));
writeFileSync('roblox/CloudyThemes.luau', '-- ' + NOTE + 'return {\n' + Object.entries(data).map(([k, v]) => `\t${k} = {\n${v.map((x) => '\t\t' + lua(x) + ',\n').join('')}\t},\n`).join('') + '}\n');
