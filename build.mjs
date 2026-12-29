// 모든 코드를 HTML 파일 하나로 묶는다: node build.mjs
// dist/index.html 전체 게임, dist/solo.html 혼자 연습만(다른 서버에 연결할 수 없는 곳에 올릴 때)
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const r = await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'esm', write: false, legalComments: 'inline', charset: 'utf8' });
const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
mkdirSync('dist', { recursive: true });
const page = readFileSync('src/index.html', 'utf8').replace('/*GAME*/', () => js);
writeFileSync('dist/index.html', page);
writeFileSync('dist/solo.html', page.replace('<body>', '<body class="solo">'));
