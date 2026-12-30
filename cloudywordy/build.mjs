// node build.mjs → dist/index.html(전체), dist/solo.html(혼자 연습만)
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const r = await build({ entryPoints: ['src/main.js'], bundle: true, format: 'esm', write: false, legalComments: 'inline', charset: 'utf8' });
const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const lic = readFileSync('WORDS-LICENSE.txt', 'utf8').replace(/&/g, '&amp;').replace(/</g, '&lt;').trim();
mkdirSync('dist', { recursive: true });
const page = readFileSync('src/index.html', 'utf8').replace('/*SKINS*/', () => readFileSync('src/skins.css', 'utf8')).replace('/*LICENSE*/', () => lic).replace('/*GAME*/', () => js);
writeFileSync('dist/index.html', page);
writeFileSync('dist/solo.html', page.replace('<body data-skin', '<body class="solo-only" data-skin').replace(/ Practice alone.*other.s word\./, ""));
