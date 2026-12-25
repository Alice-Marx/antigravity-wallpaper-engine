import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { findScenePkgFile } from './pkg-extractor.js';
import type { WallpaperItem, WallpaperKind, WallpaperSource } from './types.js';

const VIDEO_EXTS = new Set(['.mp4', '.webm', '.mov', '.mkv', '.avi']);
const IMAGE_EXTS = new Set(['.webp', '.png', '.jpg', '.jpeg']);
const SUPPORTED_LOCAL_EXTS = new Set([...VIDEO_EXTS, ...IMAGE_EXTS, '.gif', '.svg']);

export interface BuiltinSvgSpec {
  id: string;
  title: string;
  filename: string;
  tags: string[];
  accentHex: string;
  svg: string;
}

export const BUILTIN_SVG_WALLPAPERS: BuiltinSvgSpec[] = [
  {
    id: 'builtin:aurora-drift',
    title: 'Aurora Drift (Animated SVG)',
    filename: 'builtin-aurora-drift.svg',
    tags: ['builtin', 'animated', 'aurora', 'dark', 'calm'],
    accentHex: '#38BDF8',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice">
  <defs>
    <linearGradient id="sky" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#050816"/>
      <stop offset="55%" stop-color="#0B132B"/>
      <stop offset="100%" stop-color="#111827"/>
    </linearGradient>
    <radialGradient id="glow1" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#22D3EE" stop-opacity="0.52"/>
      <stop offset="50%" stop-color="#3B82F6" stop-opacity="0.22"/>
      <stop offset="100%" stop-color="#3B82F6" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="glow2" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#A855F7" stop-opacity="0.46"/>
      <stop offset="50%" stop-color="#6366F1" stop-opacity="0.18"/>
      <stop offset="100%" stop-color="#6366F1" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="glow3" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#10B981" stop-opacity="0.4"/>
      <stop offset="60%" stop-color="#06B6D4" stop-opacity="0.12"/>
      <stop offset="100%" stop-color="#06B6D4" stop-opacity="0"/>
    </radialGradient>
    <style>
      @keyframes driftA { 0%,100% { transform: translate(0px,0px) scale(1); } 50% { transform: translate(90px,-40px) scale(1.12); } }
      @keyframes driftB { 0%,100% { transform: translate(0px,0px) scale(1.05); } 50% { transform: translate(-110px,50px) scale(0.92); } }
      @keyframes driftC { 0%,100% { transform: translate(0px,0px) scale(1); } 50% { transform: translate(70px,35px) scale(1.15); } }
      @keyframes twinkle { 0%,100% { opacity: 0.25; } 50% { opacity: 0.95; } }
      .a { animation: driftA 18s ease-in-out infinite; transform-origin: 480px 320px; }
      .b { animation: driftB 22s ease-in-out infinite; transform-origin: 1120px 300px; }
      .c { animation: driftC 16s ease-in-out infinite; transform-origin: 820px 440px; }
      .s1 { animation: twinkle 4.5s ease-in-out infinite; }
      .s2 { animation: twinkle 6.2s ease-in-out infinite 1.4s; }
      @media (prefers-reduced-motion: reduce) { .a,.b,.c,.s1,.s2 { animation: none; } }
    </style>
  </defs>
  <rect width="1600" height="900" fill="url(#sky)"/>
  <ellipse class="a" cx="460" cy="310" rx="560" ry="260" fill="url(#glow1)"/>
  <ellipse class="b" cx="1140" cy="280" rx="520" ry="250" fill="url(#glow2)"/>
  <ellipse class="c" cx="820" cy="430" rx="480" ry="200" fill="url(#glow3)"/>
  <g fill="#E2E8F0">
    <circle class="s1" cx="180" cy="140" r="1.6"/><circle class="s2" cx="340" cy="95" r="1.2"/>
    <circle class="s1" cx="620" cy="130" r="1.8"/><circle class="s2" cx="920" cy="88" r="1.4"/>
    <circle class="s1" cx="1280" cy="150" r="1.6"/><circle class="s2" cx="1440" cy="110" r="1.2"/>
    <circle class="s2" cx="260" cy="260" r="1.1"/><circle class="s1" cx="1090" cy="210" r="1.5"/>
    <circle class="s1" cx="760" cy="195" r="1.2"/><circle class="s2" cx="1360" cy="290" r="1.4"/>
  </g>
  <path d="M0 720 Q340 620 680 690 T1600 660 L1600 900 L0 900 Z" fill="#070B18" opacity="0.72"/>
  <path d="M0 785 Q420 710 860 775 T1600 740 L1600 900 L0 900 Z" fill="#050812" opacity="0.9"/>
</svg>`,
  },
  {
    id: 'builtin:starfield-nebula',
    title: 'Starfield Nebula (Animated SVG)',
    filename: 'builtin-starfield-nebula.svg',
    tags: ['builtin', 'animated', 'space', 'nebula', 'dark'],
    accentHex: '#A78BFA',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice">
  <defs>
    <radialGradient id="space" cx="50%" cy="35%" r="80%">
      <stop offset="0%" stop-color="#1E1136"/>
      <stop offset="50%" stop-color="#0D0B1F"/>
      <stop offset="100%" stop-color="#060711"/>
    </radialGradient>
    <radialGradient id="neb1" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#C084FC" stop-opacity="0.45"/>
      <stop offset="45%" stop-color="#7C3AED" stop-opacity="0.18"/>
      <stop offset="100%" stop-color="#7C3AED" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="neb2" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#F472B6" stop-opacity="0.35"/>
      <stop offset="55%" stop-color="#EC4899" stop-opacity="0.12"/>
      <stop offset="100%" stop-color="#EC4899" stop-opacity="0"/>
    </radialGradient>
    <style>
      @keyframes pulse { 0%,100% { transform: scale(1) rotate(0deg); opacity: 0.85; } 50% { transform: scale(1.08) rotate(4deg); opacity: 1; } }
      @keyframes floatStar { 0%,100% { transform: translateY(0px); opacity: 0.35; } 50% { transform: translateY(-8px); opacity: 0.95; } }
      .n1 { animation: pulse 20s ease-in-out infinite; transform-origin: 600px 360px; }
      .n2 { animation: pulse 26s ease-in-out infinite reverse; transform-origin: 1080px 440px; }
      .stA { animation: floatStar 5s ease-in-out infinite; }
      .stB { animation: floatStar 7s ease-in-out infinite 2s; }
      @media (prefers-reduced-motion: reduce) { .n1,.n2,.stA,.stB { animation: none; } }
    </style>
  </defs>
  <rect width="1600" height="900" fill="url(#space)"/>
  <ellipse class="n1" cx="580" cy="360" rx="540" ry="300" fill="url(#neb1)"/>
  <ellipse class="n2" cx="1090" cy="440" rx="460" ry="270" fill="url(#neb2)"/>
  <g fill="#F8FAFC">
    <circle class="stA" cx="140" cy="180" r="1.8"/><circle class="stB" cx="290" cy="310" r="1.3"/>
    <circle class="stA" cx="470" cy="140" r="2.1"/><circle class="stB" cx="690" cy="240" r="1.4"/>
    <circle class="stA" cx="880" cy="160" r="1.7"/><circle class="stB" cx="1030" cy="290" r="2.0"/>
    <circle class="stA" cx="1220" cy="130" r="1.5"/><circle class="stB" cx="1430" cy="220" r="1.9"/>
    <circle class="stB" cx="220" cy="610" r="1.4"/><circle class="stA" cx="540" cy="560" r="1.6"/>
    <circle class="stB" cx="830" cy="650" r="1.3"/><circle class="stA" cx="1310" cy="590" r="1.8"/>
  </g>
</svg>`,
  },
  {
    id: 'builtin:sakura-mist',
    title: 'Sakura Mist (Animated SVG)',
    filename: 'builtin-sakura-mist.svg',
    tags: ['builtin', 'animated', 'sakura', 'light', 'soft'],
    accentHex: '#EC4899',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFF5F7"/>
      <stop offset="50%" stop-color="#FCE7F3"/>
      <stop offset="100%" stop-color="#EDE9FE"/>
    </linearGradient>
    <radialGradient id="sun" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#F9A8D4" stop-opacity="0.45"/>
      <stop offset="100%" stop-color="#F9A8D4" stop-opacity="0"/>
    </radialGradient>
    <style>
      @keyframes fall1 { 0% { transform: translate(0px,-40px) rotate(0deg); opacity: 0; } 15% { opacity: 0.85; } 85% { opacity: 0.8; } 100% { transform: translate(160px,940px) rotate(220deg); opacity: 0; } }
      @keyframes fall2 { 0% { transform: translate(0px,-40px) rotate(30deg); opacity: 0; } 15% { opacity: 0.75; } 85% { opacity: 0.7; } 100% { transform: translate(-120px,940px) rotate(-180deg); opacity: 0; } }
      .p1 { animation: fall1 14s linear infinite; }
      .p2 { animation: fall2 17s linear infinite 3s; }
      .p3 { animation: fall1 16s linear infinite 6s; }
      .p4 { animation: fall2 13s linear infinite 9s; }
      @media (prefers-reduced-motion: reduce) { .p1,.p2,.p3,.p4 { animation: none; } }
    </style>
  </defs>
  <rect width="1600" height="900" fill="url(#bg)"/>
  <circle cx="1200" cy="220" r="340" fill="url(#sun)"/>
  <circle cx="380" cy="640" r="420" fill="url(#sun)" opacity="0.65"/>
  <g fill="#F472B6">
    <ellipse class="p1" cx="260" cy="0" rx="10" ry="5.5"/>
    <ellipse class="p2" cx="540" cy="0" rx="8.5" ry="4.8"/>
    <ellipse class="p3" cx="860" cy="0" rx="11" ry="6"/>
    <ellipse class="p4" cx="1180" cy="0" rx="9" ry="5"/>
    <ellipse class="p1" cx="1410" cy="0" rx="10" ry="5.2" style="animation-delay:4.5s"/>
    <ellipse class="p3" cx="420" cy="0" rx="8" ry="4.5" style="animation-delay:8s"/>
  </g>
</svg>`,
  },
  {
    id: 'builtin:cyber-horizon',
    title: 'Cyber Horizon (Animated SVG)',
    filename: 'builtin-cyber-horizon.svg',
    tags: ['builtin', 'animated', 'cyberpunk', 'synthwave', 'dark'],
    accentHex: '#F43F5E',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice">
  <defs>
    <linearGradient id="csky" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#090418"/>
      <stop offset="58%" stop-color="#1E103D"/>
      <stop offset="100%" stop-color="#3B0764"/>
    </linearGradient>
    <linearGradient id="csun" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#FDE047"/>
      <stop offset="50%" stop-color="#FB7185"/>
      <stop offset="100%" stop-color="#E11D48"/>
    </linearGradient>
    <style>
      @keyframes glowPulse { 0%,100% { opacity: 0.82; transform: scale(1); } 50% { opacity: 1; transform: scale(1.04); } }
      @keyframes gridShift { 0% { transform: translateY(0px); } 100% { transform: translateY(36px); } }
      .sun { animation: glowPulse 8s ease-in-out infinite; transform-origin: 800px 450px; }
      .grid { animation: gridShift 3.5s linear infinite; }
      @media (prefers-reduced-motion: reduce) { .sun,.grid { animation: none; } }
    </style>
  </defs>
  <rect width="1600" height="900" fill="url(#csky)"/>
  <circle class="sun" cx="800" cy="450" r="170" fill="url(#csun)"/>
  <rect y="520" width="1600" height="380" fill="#0B061A" opacity="0.88"/>
  <g class="grid" stroke="#38BDF8" stroke-opacity="0.28" stroke-width="1.5">
    <line x1="0" y1="530" x2="1600" y2="530"/>
    <line x1="0" y1="566" x2="1600" y2="566"/>
    <line x1="0" y1="608" x2="1600" y2="608"/>
    <line x1="0" y1="658" x2="1600" y2="658"/>
    <line x1="0" y1="718" x2="1600" y2="718"/>
    <line x1="0" y1="790" x2="1600" y2="790"/>
    <line x1="0" y1="870" x2="1600" y2="870"/>
  </g>
  <g stroke="#F43F5E" stroke-opacity="0.26" stroke-width="1.4">
    <line x1="800" y1="520" x2="800" y2="900"/>
    <line x1="720" y1="520" x2="540" y2="900"/>
    <line x1="880" y1="520" x2="1060" y2="900"/>
    <line x1="620" y1="520" x2="220" y2="900"/>
    <line x1="980" y1="520" x2="1380" y2="900"/>
    <line x1="500" y1="520" x2="-120" y2="900"/>
    <line x1="1100" y1="520" x2="1720" y2="900"/>
  </g>
</svg>`,
  },
];

export function ensureBuiltinWallpapers(pluginRoot: string): WallpaperItem[] {
  const dir = path.join(pluginRoot, 'assets', 'wallpapers');
  fs.mkdirSync(dir, { recursive: true });
  const items: WallpaperItem[] = [];
  for (const spec of BUILTIN_SVG_WALLPAPERS) {
    const filePath = path.join(dir, spec.filename);
    if (!fs.existsSync(filePath)) {
      fs.writeFileSync(filePath, spec.svg, 'utf8');
    }
    const stat = fs.statSync(filePath);
    items.push({
      id: spec.id,
      title: spec.title,
      source: 'builtin',
      kind: 'svg',
      animatedCapable: true,
      mediaPath: filePath,
      previewPath: filePath,
      folderPath: dir,
      tags: spec.tags,
      fileSizeBytes: stat.size,
      mtimeMs: stat.mtimeMs,
    });
  }
  return items;
}

function parseLibraryFoldersVdf(vdfPath: string): string[] {
  if (!fs.existsSync(vdfPath)) return [];
  try {
    const text = fs.readFileSync(vdfPath, 'utf8');
    const paths: string[] = [];
    const regex = /"path"\s+"([^"]+)"/gi;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(text)) !== null) {
      const normalized = match[1].replace(/\\\\/g, '\\');
      if (normalized) paths.push(normalized);
    }
    return paths;
  } catch {
    return [];
  }
}

function queryWindowsRegistryValue(key: string, valueName: string): string | null {
  try {
    const out = execFileSync('reg', ['query', key, '/v', valueName], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 3000,
    });
    const match = out.match(/REG_(?:SZ|EXPAND_SZ)\s+(.+)$/m);
    return match ? match[1].trim() : null;
  } catch {
    return null;
  }
}

function discoverWindowsRegistrySteamRoots(): string[] {
  const roots: string[] = [];
  const queries: Array<[string, string]> = [
    ['HKCU\\Software\\Valve\\Steam', 'SteamPath'],
    ['HKCU\\Software\\Valve\\Steam', 'SteamExe'],
    ['HKLM\\SOFTWARE\\WOW6432Node\\Valve\\Steam', 'InstallPath'],
    ['HKLM\\SOFTWARE\\Valve\\Steam', 'InstallPath'],
  ];

  for (const [key, val] of queries) {
    const raw = queryWindowsRegistryValue(key, val);
    if (!raw) continue;
    const normalized = raw.replace(/\//g, '\\');
    const dir = val.toLowerCase().includes('exe') ? path.dirname(normalized) : normalized;
    if (dir) roots.push(dir);
  }
  return roots;
}

export function discoverSteamRoots(extraPaths: string[] = []): string[] {
  const candidates = new Set<string>();
  const home = os.homedir();

  if (process.platform === 'win32') {
    for (const regRoot of discoverWindowsRegistrySteamRoots()) {
      candidates.add(regRoot);
    }

    const envProgramFiles = [
      process.env['ProgramFiles(x86)'],
      process.env['ProgramFiles'],
    ].filter((v): v is string => Boolean(v));

    for (const base of envProgramFiles) {
      candidates.add(path.join(base, 'Steam'));
    }
    for (const drive of ['C:', 'D:', 'E:', 'F:', 'G:', 'H:']) {
      candidates.add(path.join(drive, '\\Steam'));
      candidates.add(path.join(drive, '\\SteamLibrary'));
      candidates.add(path.join(drive, '\\Games\\Steam'));
      candidates.add(path.join(drive, '\\Games\\SteamLibrary'));
      candidates.add(path.join(drive, '\\Program Files (x86)\\Steam'));
      candidates.add(path.join(drive, '\\Program Files\\Steam'));
    }
  } else if (process.platform === 'darwin') {
    candidates.add(path.join(home, 'Library', 'Application Support', 'Steam'));
  } else {
    candidates.add(path.join(home, '.local', 'share', 'Steam'));
    candidates.add(path.join(home, '.steam', 'steam'));
    candidates.add(path.join(home, '.steam', 'root'));
  }

  for (const p of extraPaths) {
    if (p && p.trim()) candidates.add(path.resolve(p.trim()));
  }

  const discovered = new Set<string>();
  const queue = [...candidates];

  while (queue.length > 0) {
    const root = queue.shift()!;
    const resolved = path.resolve(root);
    if (discovered.has(resolved)) continue;
    if (!fs.existsSync(resolved)) continue;
    discovered.add(resolved);

    const vdfCandidates = [
      path.join(resolved, 'steamapps', 'libraryfolders.vdf'),
      path.join(resolved, 'config', 'libraryfolders.vdf'),
    ];
    for (const vdfPath of vdfCandidates) {
      for (const libPath of parseLibraryFoldersVdf(vdfPath)) {
        const libResolved = path.resolve(libPath);
        if (!discovered.has(libResolved) && fs.existsSync(libResolved)) {
          queue.push(libResolved);
        }
      }
    }
  }

  return [...discovered];
}

function stableId(prefix: string, targetPath: string): string {
  const hash = crypto.createHash('sha1').update(targetPath.toLowerCase()).digest('hex').slice(0, 12);
  return `${prefix}:${hash}`;
}

function findFirstMatchingFile(dir: string, exts: Set<string>): string | null {
  try {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const e of entries) {
      if (e.isFile() && exts.has(path.extname(e.name).toLowerCase())) {
        return path.join(dir, e.name);
      }
    }
  } catch {
    return null;
  }
  return null;
}

function findBestNestedAsset(
  projectDir: string,
  previewPath: string | null,
): { filePath: string; isVideo: boolean } | null {
  const candidates: Array<{ filePath: string; score: number; isVideo: boolean }> = [];
  const previewResolved = previewPath ? path.resolve(previewPath).toLowerCase() : '';

  const walk = (dir: string, depth: number) => {
    if (depth > 3) return;
    let entries: fs.Dirent[] = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
        walk(full, depth + 1);
      } else if (entry.isFile()) {
        if (path.resolve(full).toLowerCase() === previewResolved) continue;
        const ext = path.extname(entry.name).toLowerCase();
        const isVideo = VIDEO_EXTS.has(ext);
        const isImage = IMAGE_EXTS.has(ext);
        if (!isVideo && !isImage) continue;

        let size = 0;
        try {
          size = fs.statSync(full).size;
        } catch {
          continue;
        }
        // Ignore tiny sprites/icons/textures
        if (isImage && size < 180_000) continue;
        if (isVideo && size < 1_200_000) continue;

        const rel = path.relative(projectDir, full).toLowerCase();
        let score = size;
        if (/(favicon|icon|logo|cursor|alpha|mask|drop|particle|sprite|thumb|fg|shine|glow|normal|depth|font)/i.test(rel)) {
          score *= 0.05;
        }
        if (/(bg|back|wall|city|scene|main|cover|hero|rain-bg)/i.test(rel)) {
          score *= 2.2;
        }
        if (isVideo) {
          score *= 1.8;
        }
        candidates.push({ filePath: full, score, isVideo });
      }
    }
  };

  walk(projectDir, 0);
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.score - a.score);
  return { filePath: candidates[0].filePath, isVideo: candidates[0].isVideo };
}

function parseWallpaperEngineProject(
  projectDir: string,
  source: WallpaperSource,
  workshopId?: string,
): WallpaperItem | null {
  const projectJsonPath = path.join(projectDir, 'project.json');
  if (!fs.existsSync(projectJsonPath)) return null;

  try {
    const raw = fs.readFileSync(projectJsonPath, 'utf8').replace(/^\uFEFF/, '');
    const meta = JSON.parse(raw) as {
      title?: string;
      type?: string;
      file?: string;
      preview?: string;
      tags?: string[];
    };

    const rawType = (meta.type ?? 'scene').toLowerCase();
    const title = (meta.title?.trim() || path.basename(projectDir)).slice(0, 120);
    const declaredFile = meta.file ? path.join(projectDir, meta.file) : null;
    const declaredPreview = meta.preview ? path.join(projectDir, meta.preview) : null;

    const previewPath =
      (declaredPreview && fs.existsSync(declaredPreview) ? declaredPreview : null) ??
      findFirstMatchingFile(projectDir, new Set(['.gif', '.jpg', '.jpeg', '.png', '.webp']));

    let mediaPath: string | null = null;
    let kind: WallpaperKind = 'scene';
    let animatedCapable = false;

    if (rawType === 'video') {
      kind = 'video';
      if (declaredFile && fs.existsSync(declaredFile)) {
        mediaPath = declaredFile;
        animatedCapable = true;
      } else {
        const videoFile = findFirstMatchingFile(projectDir, VIDEO_EXTS);
        if (videoFile) {
          mediaPath = videoFile;
          animatedCapable = true;
        }
      }
    } else if (rawType === 'web') {
      kind = 'web';
      const nestedBest = findBestNestedAsset(projectDir, previewPath);
      if (nestedBest) {
        mediaPath = nestedBest.filePath;
        animatedCapable = nestedBest.isVideo;
      } else {
        const fallbackVideo = findFirstMatchingFile(projectDir, VIDEO_EXTS);
        if (fallbackVideo) {
          mediaPath = fallbackVideo;
          animatedCapable = true;
        } else if (previewPath) {
          mediaPath = previewPath;
          animatedCapable = path.extname(previewPath).toLowerCase() === '.gif';
        }
      }
    } else {
      // Scene or unknown: check if an embedded video or animated preview.gif exists
      kind = 'scene';
      const embeddedVideo =
        declaredFile && fs.existsSync(declaredFile) && VIDEO_EXTS.has(path.extname(declaredFile).toLowerCase())
          ? declaredFile
          : findFirstMatchingFile(projectDir, VIDEO_EXTS);

      if (embeddedVideo) {
        mediaPath = embeddedVideo;
        animatedCapable = true;
      } else if (previewPath) {
        mediaPath = previewPath;
        const ext = path.extname(previewPath).toLowerCase();
        animatedCapable = ext === '.gif' || ext === '.webp';
      } else if (declaredFile && fs.existsSync(declaredFile) && IMAGE_EXTS.has(path.extname(declaredFile).toLowerCase())) {
        mediaPath = declaredFile;
        kind = 'image';
      }
    }

    if (!mediaPath && previewPath) {
      mediaPath = previewPath;
    }
    if (!mediaPath) return null;

    const effectivePreview = previewPath ?? mediaPath;
    let fileSizeBytes: number | undefined;
    let mtimeMs: number | undefined;
    try {
      const st = fs.statSync(mediaPath);
      fileSizeBytes = st.size;
      mtimeMs = st.mtimeMs;
    } catch {
      fileSizeBytes = undefined;
    }

    const tags = Array.isArray(meta.tags)
      ? meta.tags.map((t) => String(t).trim()).filter(Boolean)
      : [];

    return {
      id: workshopId ? `steam:${workshopId}` : stableId('steam', projectDir),
      title,
      source,
      kind,
      animatedCapable,
      hasScenePkg: Boolean(findScenePkgFile(projectDir)),
      mediaPath,
      previewPath: effectivePreview,
      folderPath: projectDir,
      tags,
      fileSizeBytes,
      mtimeMs,
      workshopId,
    };
  } catch {
    return null;
  }
}

function scanWallpaperEngineDirs(steamRoots: string[]): {
  items: WallpaperItem[];
  detectedDirs: string[];
} {
  const items: WallpaperItem[] = [];
  const seenDirs = new Set<string>();
  const detectedDirs: string[] = [];

  for (const root of steamRoots) {
    const workshopDir = path.join(root, 'steamapps', 'workshop', 'content', '431960');
    const defaultProjectsDir = path.join(
      root,
      'steamapps',
      'common',
      'wallpaper_engine',
      'projects',
      'defaultprojects',
    );
    const myProjectsDir = path.join(
      root,
      'steamapps',
      'common',
      'wallpaper_engine',
      'projects',
      'myprojects',
    );

    const targets: Array<{ dir: string; source: WallpaperSource; isWorkshop: boolean }> = [
      { dir: workshopDir, source: 'steam-workshop', isWorkshop: true },
      { dir: myProjectsDir, source: 'steam-default', isWorkshop: false },
      { dir: defaultProjectsDir, source: 'steam-default', isWorkshop: false },
    ];

    for (const target of targets) {
      const resolved = path.resolve(target.dir);
      if (seenDirs.has(resolved) || !fs.existsSync(resolved)) continue;
      seenDirs.add(resolved);
      detectedDirs.push(resolved);

      let entries: fs.Dirent[] = [];
      try {
        entries = fs.readdirSync(resolved, { withFileTypes: true });
      } catch {
        continue;
      }

      for (const entry of entries) {
        if (!entry.isDirectory()) continue;
        const projDir = path.join(resolved, entry.name);
        const item = parseWallpaperEngineProject(
          projDir,
          target.source,
          target.isWorkshop ? entry.name : undefined,
        );
        if (item) items.push(item);
      }
    }
  }

  return { items, detectedDirs };
}

function scanLocalFolder(folderPath: string, maxDepth = 3): WallpaperItem[] {
  const resolvedRoot = path.resolve(folderPath);
  if (!fs.existsSync(resolvedRoot)) return [];

  const results: WallpaperItem[] = [];

  const walk = (dir: string, depth: number) => {
    if (depth > maxDepth) return;
    let entries: fs.Dirent[] = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }

    // Check if this folder itself is a Wallpaper Engine project folder
    if (fs.existsSync(path.join(dir, 'project.json'))) {
      const item = parseWallpaperEngineProject(dir, 'local');
      if (item) {
        results.push(item);
        return;
      }
    }

    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
        walk(fullPath, depth + 1);
      } else if (entry.isFile()) {
        const ext = path.extname(entry.name).toLowerCase();
        if (!SUPPORTED_LOCAL_EXTS.has(ext)) continue;

        let kind: WallpaperKind = 'image';
        let animatedCapable = false;
        if (VIDEO_EXTS.has(ext)) {
          kind = 'video';
          animatedCapable = true;
        } else if (ext === '.gif') {
          kind = 'gif';
          animatedCapable = true;
        } else if (ext === '.svg') {
          kind = 'svg';
          animatedCapable = true;
        } else if (ext === '.webp') {
          kind = 'image';
          animatedCapable = true;
        }

        let fileSizeBytes: number | undefined;
        let mtimeMs: number | undefined;
        try {
          const st = fs.statSync(fullPath);
          fileSizeBytes = st.size;
          mtimeMs = st.mtimeMs;
        } catch {
          fileSizeBytes = undefined;
        }

        results.push({
          id: stableId('local', fullPath),
          title: path.basename(entry.name, ext),
          source: 'local',
          kind,
          animatedCapable,
          mediaPath: fullPath,
          previewPath: fullPath,
          folderPath: dir,
          tags: [ext.slice(1)],
          fileSizeBytes,
          mtimeMs,
        });
      }
    }
  };

  walk(resolvedRoot, 0);
  return results;
}

export function buildSingleFileItem(filePath: string): WallpaperItem | null {
  const resolved = path.resolve(filePath);
  if (!fs.existsSync(resolved)) return null;
  let st: fs.Stats;
  try {
    st = fs.statSync(resolved);
  } catch {
    return null;
  }
  if (!st.isFile()) return null;

  const ext = path.extname(resolved).toLowerCase();
  if (!SUPPORTED_LOCAL_EXTS.has(ext)) return null;

  let kind: WallpaperKind = 'image';
  let animatedCapable = false;
  if (VIDEO_EXTS.has(ext)) {
    kind = 'video';
    animatedCapable = true;
  } else if (ext === '.gif') {
    kind = 'gif';
    animatedCapable = true;
  } else if (ext === '.svg') {
    kind = 'svg';
    animatedCapable = true;
  } else if (ext === '.webp') {
    kind = 'image';
    animatedCapable = true;
  }

  return {
    id: stableId('local', resolved),
    title: path.basename(resolved, ext),
    source: 'local',
    kind,
    animatedCapable,
    mediaPath: resolved,
    previewPath: resolved,
    folderPath: path.dirname(resolved),
    tags: [ext.slice(1), 'imported'],
    fileSizeBytes: st.size,
    mtimeMs: st.mtimeMs,
  };
}

export interface ScanResult {
  wallpapers: WallpaperItem[];
  detectedSteamDirs: string[];
  customFolders: string[];
}

export function scanAllWallpapers(
  pluginRoot: string,
  customFolders: string[],
  steamPathsOverride: string[] = [],
  customFiles: string[] = [],
  importedDir?: string,
): ScanResult {
  const builtins = ensureBuiltinWallpapers(pluginRoot);
  const steamRoots = discoverSteamRoots(steamPathsOverride);
  const steamScan = scanWallpaperEngineDirs(steamRoots);

  const localItems: WallpaperItem[] = [];
  if (importedDir && fs.existsSync(importedDir)) {
    localItems.push(...scanLocalFolder(importedDir, 1));
  }
  for (const filePath of customFiles) {
    const single = buildSingleFileItem(filePath);
    if (single) localItems.push(single);
  }
  for (const folder of customFolders) {
    localItems.push(...scanLocalFolder(folder));
  }

  const dedup = new Map<string, WallpaperItem>();
  for (const item of [...steamScan.items, ...localItems, ...builtins]) {
    if (!dedup.has(item.id)) {
      dedup.set(item.id, item);
    }
  }

  return {
    wallpapers: [...dedup.values()],
    detectedSteamDirs: steamScan.detectedDirs,
    customFolders,
  };
}
