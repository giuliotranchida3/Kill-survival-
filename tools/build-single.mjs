// Impacchetta il gioco in un UNICO file HTML (nessuna richiesta esterna): dist/rise-of-civilization.html
import { build } from 'esbuild'; import fs from 'node:fs'; import path from 'node:path';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const res = await build({ entryPoints: [path.join(root, 'src/main.js')], bundle: true, minify: true, format: 'iife', write: false, target: 'es2020', define: { __BUNDLE__: 'true' }, logLevel: 'error' });
const js = res.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const css = fs.readFileSync(path.join(root, 'css/style.css'), 'utf8').replace(/<\/style/gi, '<\\/style');
const html = `<title>Rise of Civilization</title>
<style>
:root{color-scheme:dark}
html,body{background:#0b0e12}
${css}
</style>
<div id="app">
  <canvas id="game"></canvas>
  <div id="hud" hidden></div>
  <div id="menu"></div>
  <div id="modal" hidden></div>
</div>
<script>
${js}
</script>
`;
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
const out = path.join(root, 'dist/rise-of-civilization.html'); fs.writeFileSync(out, html);
console.log('creato', out, (html.length / 1024).toFixed(0) + ' KB');
