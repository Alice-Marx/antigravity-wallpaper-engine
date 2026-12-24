import esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');

fs.mkdirSync(distDir, { recursive: true });

// 1. Bundle MCP Server into a single self-contained CommonJS file
await esbuild.build({
  entryPoints: [path.join(rootDir, 'src', 'server', 'index.ts')],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node20',
  outfile: path.join(distDir, 'server.cjs'),
  sourcemap: false,
  logLevel: 'info',
});

// 2. Bundle UI script and inline CSS + JS into a single self-contained HTML file
const uiBuild = await esbuild.build({
  entryPoints: [path.join(rootDir, 'src', 'ui', 'main.ts')],
  bundle: true,
  platform: 'browser',
  format: 'esm',
  target: 'es2022',
  minify: true,
  write: false,
  logLevel: 'info',
});

const bundledJs = uiBuild.outputFiles[0].text;
const css = fs.readFileSync(path.join(rootDir, 'src', 'ui', 'styles.css'), 'utf8');
const htmlTemplate = fs.readFileSync(path.join(rootDir, 'src', 'ui', 'index.html'), 'utf8');

const finalHtml = htmlTemplate
  .replace('/*__INLINE_CSS__*/', () => css)
  .replace('/*__INLINE_JS__*/', () => bundledJs);

const appHtmlPath = path.join(distDir, 'app.html');
fs.writeFileSync(appHtmlPath, finalHtml, 'utf8');

const serverSize = (fs.statSync(path.join(distDir, 'server.cjs')).size / 1024).toFixed(1);
const uiSize = (fs.statSync(appHtmlPath).size / 1024).toFixed(1);
console.log(`Built dist/server.cjs (${serverSize} KiB) and dist/app.html (${uiSize} KiB).`);
