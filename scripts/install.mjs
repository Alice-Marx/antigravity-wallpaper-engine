import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const targetDir = path.join(os.homedir(), '.gemini', 'config', 'plugins', 'antigravity-wallpaper-engine');

function copyRecursive(src, dest) {
  if (!fs.existsSync(src)) return;
  const stat = fs.statSync(src);
  if (stat.isDirectory()) {
    fs.mkdirSync(dest, { recursive: true });
    for (const entry of fs.readdirSync(src)) {
      copyRecursive(path.join(src, entry), path.join(dest, entry));
    }
  } else {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
  }
}

const requiredBuild = [
  path.join(rootDir, 'dist', 'server.cjs'),
  path.join(rootDir, 'dist', 'app.html'),
];
for (const file of requiredBuild) {
  if (!fs.existsSync(file)) {
    console.error(`Missing build artifact: ${file}. Run "npm run build" first.`);
    process.exit(1);
  }
}

fs.mkdirSync(targetDir, { recursive: true });

// Copy static plugin bundle files (preserve any user-generated themes/ and assets/wallpapers/ if already present)
for (const rel of ['plugin.json', 'mcp_config.json', 'README.md', 'dist', 'skills']) {
  copyRecursive(path.join(rootDir, rel), path.join(targetDir, rel));
}

// Always ensure logo.svg is updated
copyRecursive(path.join(rootDir, 'assets', 'logo.svg'), path.join(targetDir, 'assets', 'logo.svg'));

// Seed themes and built-in wallpapers only if themes/ does not already exist
if (!fs.existsSync(path.join(targetDir, 'themes'))) {
  copyRecursive(path.join(rootDir, 'themes'), path.join(targetDir, 'themes'));
}
if (!fs.existsSync(path.join(targetDir, 'assets', 'wallpapers'))) {
  copyRecursive(path.join(rootDir, 'assets', 'wallpapers'), path.join(targetDir, 'assets', 'wallpapers'));
}

// Seed initial themes & built-in animated SVG wallpapers into target plugin dir
const dataDir = path.join(os.homedir(), '.gemini', 'config', 'plugin-data', 'antigravity-wallpaper-engine');
execFileSync(
  process.execPath,
  [
    path.join(targetDir, 'dist', 'server.cjs'),
    '--seed-only',
    `--plugin-root=${targetDir}`,
    `--data-dir=${dataDir}`,
  ],
  { stdio: 'inherit' },
);

console.log(`Installed Antigravity Wallpaper Engine plugin to:\n  ${targetDir}`);
