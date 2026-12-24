import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { ThemeMode, ThemeSeeds, VideoConvertOptions, WallpaperItem } from './types.js';

export const MAX_RASTER_BYTES = 3_950_000; // Strictly under Antigravity's 4 MiB limit
export const MAX_SVG_BYTES = 510_000; // Strictly under Antigravity's 512 KiB limit

let cachedFfmpegPath: string | null | undefined;

export function findFfmpeg(): string | null {
  if (cachedFfmpegPath !== undefined) return cachedFfmpegPath;

  const candidates = [
    process.env.FFMPEG_PATH,
    'ffmpeg',
    'D:\\Program Files\\FFmpeg\\bin\\ffmpeg.exe',
    'C:\\Program Files\\FFmpeg\\bin\\ffmpeg.exe',
    'C:\\ffmpeg\\bin\\ffmpeg.exe',
  ].filter((v): v is string => Boolean(v));

  for (const candidate of candidates) {
    try {
      execFileSync(candidate, ['-version'], { stdio: 'ignore', timeout: 4000 });
      cachedFfmpegPath = candidate;
      return candidate;
    } catch {
      // try next
    }
  }
  cachedFfmpegPath = null;
  return null;
}

function runFfmpeg(args: string[], timeoutMs = 45000): Buffer {
  const ffmpeg = findFfmpeg();
  if (!ffmpeg) {
    throw new Error('FFmpeg not found in PATH. Install FFmpeg to convert video/GIF wallpapers.');
  }
  return execFileSync(ffmpeg, args, {
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: timeoutMs,
    maxBuffer: 20 * 1024 * 1024,
  });
}

function validateSvgFile(filePath: string): void {
  const buf = fs.readFileSync(filePath);
  if (buf.length > MAX_SVG_BYTES) {
    throw new Error(`SVG exceeds 512 KiB limit (${(buf.length / 1024).toFixed(1)} KiB).`);
  }
  const text = buf.toString('utf8');
  if (!text.includes('<svg') || !text.includes('http://www.w3.org/2000/svg')) {
    throw new Error('SVG must contain a valid <svg xmlns="http://www.w3.org/2000/svg"> root.');
  }
  if (/<!DOCTYPE/i.test(text)) {
    throw new Error('SVG with DOCTYPE internal subset is rejected by Antigravity.');
  }
}

export interface PreparedAsset {
  /** Relative path from plugin root using forward slashes, e.g. assets/wallpapers/home-xxxx.webp */
  relPath: string;
  absPath: string;
  sizeBytes: number;
  animated: boolean;
  note?: string;
}

export function prepareWallpaperAsset(
  item: WallpaperItem,
  pluginRoot: string,
  slotPrefix: string,
  animated: boolean,
  videoOptions: VideoConvertOptions,
): PreparedAsset {
  const outDir = path.join(pluginRoot, 'assets', 'wallpapers');
  fs.mkdirSync(outDir, { recursive: true });

  // Clean up old generated files for this slotPrefix so assets/ does not bloat
  try {
    for (const f of fs.readdirSync(outDir)) {
      if (f.startsWith(`${slotPrefix}-`) && !f.startsWith('builtin-')) {
        fs.unlinkSync(path.join(outDir, f));
      }
    }
  } catch {
    // ignore cleanup issues
  }

  const stamp = crypto.randomBytes(4).toString('hex');
  const sourcePath = item.mediaPath;
  const ext = path.extname(sourcePath).toLowerCase();

  // 1. SVG path
  if (ext === '.svg') {
    validateSvgFile(sourcePath);
    const filename = `${slotPrefix}-${stamp}.svg`;
    const absPath = path.join(outDir, filename);
    fs.copyFileSync(sourcePath, absPath);
    return {
      relPath: `assets/wallpapers/${filename}`,
      absPath,
      sizeBytes: fs.statSync(absPath).size,
      animated: true,
    };
  }

  const ffmpeg = findFfmpeg();
  const isVideoOrGif = ['.mp4', '.webm', '.mov', '.mkv', '.avi', '.gif'].includes(ext);

  // 2. Animated video / GIF -> Animated WebP (auto-scaled to stay <= 3.95 MiB)
  if (isVideoOrGif && animated && ffmpeg) {
    const filename = `${slotPrefix}-${stamp}.webp`;
    const absPath = path.join(outDir, filename);

    const tiers = [
      {
        duration: Math.max(1.5, Math.min(12, videoOptions.durationSec)),
        fps: Math.max(6, Math.min(24, videoOptions.fps)),
        width: Math.max(480, Math.min(1600, videoOptions.maxWidth)),
        quality: Math.max(35, Math.min(90, videoOptions.quality)),
      },
      { duration: Math.min(videoOptions.durationSec, 4.5), fps: Math.min(videoOptions.fps, 10), width: Math.min(videoOptions.maxWidth, 800), quality: 65 },
      { duration: Math.min(videoOptions.durationSec, 3.5), fps: 8, width: 640, quality: 55 },
      { duration: 2.5, fps: 7, width: 512, quality: 45 },
    ];

    for (let i = 0; i < tiers.length; i++) {
      const t = tiers[i];
      const args: string[] = ['-y'];
      if (ext !== '.gif' && videoOptions.startSec > 0) {
        args.push('-ss', String(videoOptions.startSec));
      }
      args.push(
        '-i', sourcePath,
        '-t', String(t.duration),
        '-vf', `fps=${t.fps},scale='min(${t.width},iw)':-2:flags=lanczos`,
        '-c:v', 'libwebp',
        '-lossless', '0',
        '-compression_level', '4',
        '-q:v', String(t.quality),
        '-loop', '0',
        '-preset', 'picture',
        '-an',
        absPath,
      );

      runFfmpeg(args, 60000);
      const size = fs.statSync(absPath).size;
      if (size <= MAX_RASTER_BYTES) {
        return {
          relPath: `assets/wallpapers/${filename}`,
          absPath,
          sizeBytes: size,
          animated: true,
          note:
            i > 0
              ? `Auto-compressed to ${t.width}px @ ${t.fps}fps (${(size / 1024 / 1024).toFixed(2)} MiB) to stay under 4 MiB.`
              : `Animated WebP (${(size / 1024 / 1024).toFixed(2)} MiB).`,
        };
      }
    }
    // If still too large, fall through to static frame extraction
    if (fs.existsSync(absPath)) fs.unlinkSync(absPath);
  }

  // 3. Static frame extraction from video/gif OR image optimization
  const filename = `${slotPrefix}-${stamp}.webp`;
  const absPath = path.join(outDir, filename);

  if (ffmpeg) {
    const inputForStatic = isVideoOrGif ? sourcePath : sourcePath;
    const widths = [1920, 1440, 1280];
    const qualities = [86, 76, 65];
    for (let i = 0; i < widths.length; i++) {
      const args: string[] = ['-y'];
      if (isVideoOrGif && ext !== '.gif') {
        args.push('-ss', String(Math.max(0, videoOptions.startSec)));
      }
      args.push(
        '-i', inputForStatic,
        '-frames:v', '1',
        '-vf', `scale='min(${widths[i]},iw)':-2:flags=lanczos`,
        '-vcodec', 'libwebp',
        '-q:v', String(qualities[i]),
        absPath,
      );
      runFfmpeg(args, 30000);
      const size = fs.statSync(absPath).size;
      if (size <= MAX_RASTER_BYTES) {
        return {
          relPath: `assets/wallpapers/${filename}`,
          absPath,
          sizeBytes: size,
          animated: false,
          note: isVideoOrGif
            ? 'Converted to high-res static WebP frame.'
            : `Optimized static WebP (${(size / 1024).toFixed(0)} KiB).`,
        };
      }
    }
  }

  // Fallback without FFmpeg: direct copy for supported raster images under 4 MiB
  const fallbackSource = ['.png', '.jpg', '.jpeg', '.webp'].includes(ext)
    ? sourcePath
    : ['.png', '.jpg', '.jpeg', '.webp'].includes(path.extname(item.previewPath).toLowerCase())
      ? item.previewPath
      : null;

  if (!fallbackSource) {
    throw new Error('FFmpeg is required to convert video or GIF wallpapers.');
  }

  const stat = fs.statSync(fallbackSource);
  if (stat.size > MAX_RASTER_BYTES) {
    throw new Error(
      `Image is ${(stat.size / 1024 / 1024).toFixed(2)} MiB (> 4 MiB limit) and FFmpeg is unavailable to resize it.`,
    );
  }
  const fbExt = path.extname(fallbackSource).toLowerCase();
  const fbName = `${slotPrefix}-${stamp}${fbExt}`;
  const fbAbs = path.join(outDir, fbName);
  fs.copyFileSync(fallbackSource, fbAbs);
  return {
    relPath: `assets/wallpapers/${fbName}`,
    absPath: fbAbs,
    sizeBytes: stat.size,
    animated: fbExt === '.webp',
  };
}

export function generateThumbnailDataUrl(item: WallpaperItem, cacheDir: string): string | null {
  fs.mkdirSync(cacheDir, { recursive: true });
  const target = item.previewPath || item.mediaPath;
  if (!fs.existsSync(target)) return null;

  const ext = path.extname(target).toLowerCase();
  if (ext === '.svg') {
    try {
      const buf = fs.readFileSync(target);
      if (buf.length <= 120_000) {
        return `data:image/svg+xml;base64,${buf.toString('base64')}`;
      }
    } catch {
      return null;
    }
  }

  const stat = fs.statSync(target);
  const key = crypto
    .createHash('sha1')
    .update(`${target}:${stat.mtimeMs}:${stat.size}`)
    .digest('hex')
    .slice(0, 16);
  const cachedPath = path.join(cacheDir, `${key}.jpg`);

  if (fs.existsSync(cachedPath)) {
    return `data:image/jpeg;base64,${fs.readFileSync(cachedPath).toString('base64')}`;
  }

  const ffmpeg = findFfmpeg();
  if (ffmpeg) {
    try {
      runFfmpeg(
        [
          '-y',
          '-i', target,
          '-frames:v', '1',
          '-vf', "scale='min(280,iw)':-2",
          '-q:v', '7',
          cachedPath,
        ],
        12000,
      );
      if (fs.existsSync(cachedPath)) {
        return `data:image/jpeg;base64,${fs.readFileSync(cachedPath).toString('base64')}`;
      }
    } catch {
      // fall through
    }
  }

  if (['.jpg', '.jpeg', '.png', '.webp'].includes(ext) && stat.size <= 120_000) {
    const mime =
      ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
    return `data:${mime};base64,${fs.readFileSync(target).toString('base64')}`;
  }
  return null;
}

// --- Adaptive Palette Extraction & WCAG AA Contrast Helpers ---

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function rgbToHex(r: number, g: number, b: number): string {
  const hex = (n: number) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
  return `#${hex(r)}${hex(g)}${hex(b)}`;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.slice(0, 6);
  const num = parseInt(full, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      default:
        h = (r - g) / d + 4;
        break;
    }
    h *= 60;
  }
  return [h, s, l];
}

function hslToHex(h: number, s: number, l: number): string {
  h = ((h % 360) + 360) % 360;
  s = clamp(s, 0, 1);
  l = clamp(l, 0, 1);
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return rgbToHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(hex1: string, hex2: string): number {
  const l1 = relativeLuminance(hex1);
  const l2 = relativeLuminance(hex2);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

export function extractDominantAccentHex(imagePath: string): string {
  const ext = path.extname(imagePath).toLowerCase();
  if (ext === '.svg') {
    try {
      const svg = fs.readFileSync(imagePath, 'utf8');
      const matches = svg.match(/#[0-9A-Fa-f]{6}/g) ?? [];
      let bestHex = '#6366F1';
      let bestScore = -1;
      for (const hex of matches) {
        const [r, g, b] = hexToRgb(hex);
        const [, s, l] = rgbToHsl(r, g, b);
        const score = s * (1 - Math.abs(l - 0.55));
        if (score > bestScore) {
          bestScore = score;
          bestHex = hex;
        }
      }
      return bestHex;
    } catch {
      return '#6366F1';
    }
  }

  const ffmpeg = findFfmpeg();
  if (!ffmpeg || !fs.existsSync(imagePath)) {
    return '#6366F1';
  }

  try {
    const raw = runFfmpeg(
      [
        '-i', imagePath,
        '-frames:v', '1',
        '-vf', 'scale=24:24:flags=area',
        '-f', 'rawvideo',
        '-pix_fmt', 'rgb24',
        'pipe:1',
      ],
      10000,
    );

    // Weighted hue bucket voting favoring saturated mid-tone pixels
    const buckets = new Array(24).fill(0);
    const bucketR = new Array(24).fill(0);
    const bucketG = new Array(24).fill(0);
    const bucketB = new Array(24).fill(0);

    for (let i = 0; i + 2 < raw.length; i += 3) {
      const r = raw[i];
      const g = raw[i + 1];
      const b = raw[i + 2];
      const [h, s, l] = rgbToHsl(r, g, b);
      if (l < 0.12 || l > 0.9 || s < 0.14) continue;
      const weight = s * s * (1 - Math.abs(l - 0.55) * 0.8);
      const idx = Math.floor(h / 15) % 24;
      buckets[idx] += weight;
      bucketR[idx] += r * weight;
      bucketG[idx] += g * weight;
      bucketB[idx] += b * weight;
    }

    let bestIdx = -1;
    let bestWeight = 0;
    for (let i = 0; i < 24; i++) {
      if (buckets[i] > bestWeight) {
        bestWeight = buckets[i];
        bestIdx = i;
      }
    }

    if (bestIdx >= 0 && bestWeight > 0) {
      return rgbToHex(
        bucketR[bestIdx] / bestWeight,
        bucketG[bestIdx] / bestWeight,
        bucketB[bestIdx] / bestWeight,
      );
    }
  } catch {
    // fallback
  }
  return '#6366F1';
}

export function buildAdaptivePalette(
  accentHex: string,
  mode: ThemeMode,
): { seeds: ThemeSeeds; syntax: Record<string, string> } {
  const [r, g, b] = hexToRgb(accentHex);
  const [hue, sat] = rgbToHsl(r, g, b);
  const usableSat = clamp(sat, 0.45, 0.88);
  const compHue = (hue + 38) % 360;
  const altHue = (hue + 145) % 360;

  if (mode === 'dark') {
    const background = hslToHex(hue, clamp(usableSat * 0.22, 0.08, 0.2), 0.085);
    const foreground = '#EDF2F7';
    let primary = hslToHex(hue, clamp(usableSat, 0.55, 0.85), 0.62);
    const primaryForeground =
      contrastRatio(primary, '#0B1020') >= 4.5 ? '#0B1020' : '#FFFFFF';
    if (contrastRatio(primary, primaryForeground) < 4.5) {
      primary = hslToHex(hue, 0.72, primaryForeground === '#0B1020' ? 0.68 : 0.44);
    }
    const codeForeground = hslToHex(compHue, 0.78, 0.76);
    const link = hslToHex(hue, 0.82, 0.74);

    return {
      seeds: {
        background,
        foreground,
        primary,
        primaryForeground,
        codeForeground,
        sidebar: `${hslToHex(hue, 0.18, 0.065)}EB`,
        card: `${hslToHex(hue, 0.2, 0.13)}D9`,
        homeGlow: `${hslToHex(hue, 0.8, 0.58)}33`,
        border: `${hslToHex(hue, 0.35, 0.75)}24`,
        cardBorder: `${hslToHex(hue, 0.4, 0.78)}30`,
        link,
        success: '#4ADE80',
        warning: '#FBBF24',
        error: '#FB7185',
        sidebarStrong: `${hslToHex(hue, 0.16, 0.06)}FA`,
        cardStrong: `${hslToHex(hue, 0.18, 0.12)}F5`,
        borderStrong: `${hslToHex(hue, 0.35, 0.8)}45`,
        cardBorderStrong: `${hslToHex(hue, 0.4, 0.82)}55`,
      },
      syntax: {
        comment: '#94A3B8',
        punctuation: '#CBD5E1',
        property: hslToHex(hue, 0.78, 0.75),
        deleted: '#FB7185',
        inserted: '#4ADE80',
        tag: hslToHex((hue + 320) % 360, 0.78, 0.74),
        constant: '#FBBF24',
        number: '#F59E0B',
        string: hslToHex(altHue, 0.68, 0.72),
        attrName: hslToHex(compHue, 0.78, 0.74),
        builtin: '#38BDF8',
        operator: '#93C5FD',
        variable: '#E2E8F0',
        attrValue: '#86EFAC',
        keyword: hslToHex((hue + 280) % 360, 0.82, 0.76),
        function: hslToHex(hue, 0.85, 0.75),
        className: '#FDE047',
        regex: '#FDA4AF',
      },
    };
  }

  // Light mode
  const background = hslToHex(hue, clamp(usableSat * 0.16, 0.05, 0.14), 0.965);
  const foreground = '#161B26';
  const primary = hslToHex(hue, clamp(usableSat, 0.55, 0.82), 0.42);
  const primaryForeground = '#FFFFFF';
  const codeForeground = hslToHex(compHue, 0.72, 0.34);
  const link = hslToHex(hue, 0.78, 0.38);

  return {
    seeds: {
      background,
      foreground,
      primary,
      primaryForeground,
      codeForeground,
      sidebar: `${hslToHex(hue, 0.16, 0.94)}EB`,
      card: `${hslToHex(hue, 0.12, 0.99)}E0`,
      homeGlow: `${hslToHex(hue, 0.78, 0.56)}29`,
      border: `${hslToHex(hue, 0.24, 0.25)}1F`,
      cardBorder: `${hslToHex(hue, 0.26, 0.25)}28`,
      link,
      success: '#15803D',
      warning: '#B45309',
      error: '#BE123C',
      sidebarStrong: `${hslToHex(hue, 0.14, 0.94)}FA`,
      cardStrong: '#FFFFFFF7',
      borderStrong: `${hslToHex(hue, 0.26, 0.25)}40`,
      cardBorderStrong: `${hslToHex(hue, 0.28, 0.25)}50`,
    },
    syntax: {
      comment: '#64748B',
      punctuation: '#475569',
      property: hslToHex(hue, 0.74, 0.38),
      deleted: '#BE123C',
      inserted: '#15803D',
      tag: '#9D174D',
      constant: '#B45309',
      number: '#C2410C',
      string: '#0F766E',
      attrName: hslToHex(compHue, 0.72, 0.36),
      builtin: '#0369A1',
      operator: '#1D4ED8',
      variable: '#1E293B',
      attrValue: '#15803D',
      keyword: '#6D28D9',
      function: hslToHex(hue, 0.8, 0.38),
      className: '#A16207',
      regex: '#BE123C',
    },
  };
}
