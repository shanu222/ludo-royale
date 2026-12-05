// Builds one self-contained index.html (JS, CSS and fonts inlined) into dist/,
// plus the PWA files used by Vercel and by the Android wrapper.
import * as esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const root = path.dirname(new URL(import.meta.url).pathname);
const out = path.join(root, 'dist');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

const js = (await esbuild.build({
  entryPoints: [path.join(root, 'src/main.js')], bundle: true, minify: true, format: 'iife', target: ['es2020', 'chrome90', 'safari15'], write: false, legalComments: 'none',
})).outputFiles[0].text;

const font = (pkg, file) => fs.readFileSync(path.join(root, 'node_modules/@fontsource', pkg, 'files', file)).toString('base64');
const fonts = [
  ['Cinzel', 700, font('cinzel', 'cinzel-latin-700-normal.woff2')],
  ['Cinzel', 800, font('cinzel', 'cinzel-latin-800-normal.woff2')],
  ['Inter', 400, font('inter', 'inter-latin-400-normal.woff2')],
  ['Inter', 600, font('inter', 'inter-latin-600-normal.woff2')],
  ['Inter', 700, font('inter', 'inter-latin-700-normal.woff2')],
].map(([f, w, b]) => `@font-face{font-family:'${f}';font-weight:${w};font-style:normal;font-display:swap;src:url(data:font/woff2;base64,${b}) format('woff2')}`).join('');
const css = fonts + (await esbuild.transform(fs.readFileSync(path.join(root, 'src/style.css'), 'utf8'), { loader: 'css', minify: true })).code;

const tpl = fs.readFileSync(path.join(root, 'src/index.html'), 'utf8');
const safeJs = js.replace(/<\/script/gi, '<\\/script');
const API_URL = (process.env.API_URL || '').trim().replace(/\/+$/, '');
const PUBLIC_URL = (process.env.PUBLIC_URL || '').trim().replace(/\/+$/, '');
if (API_URL && !/^https?:\/\//.test(API_URL)) { console.error('API_URL must start with https://'); process.exit(1); }
const page = (withPwa) => tpl
  .replace('/*CONFIG*/', () => `window.LR_API=${JSON.stringify(withPwa ? API_URL : '')};window.LR_PUBLIC_URL=${JSON.stringify(PUBLIC_URL)};${process.env.ADS_TEST ? 'window.LR_ADS_TEST=1;' : ''}`)
  .replace('<!--MANIFEST-->', () => withPwa ? '<link rel="manifest" href="manifest.webmanifest"><link rel="apple-touch-icon" href="icons/icon-192.png">' : '')
  .replace('/*CSS*/', () => css)
  .replace('/*JS*/', () => safeJs);

const html = page(true);
fs.writeFileSync(path.join(out, 'index.html'), html);
fs.mkdirSync(path.join(root, 'standalone'), { recursive: true });
fs.writeFileSync(path.join(root, 'standalone/ludo-royale.html'), page(false));

// PWA bits
const version = crypto.createHash('sha1').update(html).digest('hex').slice(0, 10);
fs.cpSync(path.join(root, 'public'), out, { recursive: true });
fs.writeFileSync(path.join(out, 'sw.js'), fs.readFileSync(path.join(root, 'src/sw.js'), 'utf8').replace('__VERSION__', version));
console.log(`API_URL: ${API_URL || '(not set: online play hidden)'}`);
console.log(`built dist/index.html ${(html.length / 1024).toFixed(0)} KB (js ${(js.length / 1024).toFixed(0)} KB) version ${version}`);
