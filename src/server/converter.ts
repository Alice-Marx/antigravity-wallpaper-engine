import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { extractScenePkgWallpaper } from './pkg-extractor.js';
import type {
  SurfaceFilters,
  ThemeBaseStyle,
  ThemeMode,
  ThemeSeeds,
  VideoConvertOptions,
  WallpaperItem,
} from './types.js';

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
  extractedFromPkg?: boolean;
  note?: string;
}

function buildVisualFilterOps(filters?: SurfaceFilters): string[] {
  if (!filters) return [];
  const ops: string[] = [];
  const blur = Number.isFinite(filters.blur) ? Math.max(0, Math.min(20, filters.blur)) : 0;
  const brightness = Number.isFinite(filters.brightness)
    ? Math.max(-0.45, Math.min(0.25, filters.brightness))
    : 0;
  const saturation = Number.isFinite(filters.saturation)
    ? Math.max(0.2, Math.min(1.8, filters.saturation))
    : 1;

  if (blur > 0.2) {
    ops.push(`gblur=sigma=${blur.toFixed(1)}`);
  }
  if (Math.abs(brightness) > 0.01 || Math.abs(saturation - 1) > 0.02) {
    ops.push(`eq=brightness=${brightness.toFixed(2)}:saturation=${saturation.toFixed(2)}`);
  }
  if (filters.vignette) {
    ops.push('vignette=PI/4');
  }
  return ops;
}

function buildFramingFilterComplex(
  inputLabel: string,
  targetW: number,
  targetH: number,
  fitMode: SurfaceFilters['fitMode'],
  postOps: string[],
  outLabel: string,
): string {
  const postSuffix = postOps.length > 0 ? `,${postOps.join(',')}` : '';
  if (fitMode === 'contain-blur') {
    // Full image centered without cropping, padded with heavily blurred & dimmed backdrop of same image
    return (
      `[${inputLabel}]split=2[_bg][_fg];` +
      `[_bg]scale=${targetW}:${targetH}:force_original_aspect_ratio=increase,crop=${targetW}:${targetH},gblur=sigma=28,eq=brightness=-0.22:saturation=0.85[_bg2];` +
      `[_fg]scale=${targetW}:${targetH}:force_original_aspect_ratio=decrease:flags=lanczos[_fg2];` +
      `[_bg2][_fg2]overlay=(W-w)/2:(H-h)/2${postSuffix}[${outLabel}]`
    );
  }
  // fit-center: keep full artwork scaled at ~76% inside a clean 16:10 canvas with soft dark backdrop so object-cover never zooms in excessively
  const innerW = Math.round(targetW * 0.78);
  const innerH = Math.round(targetH * 0.78);
  return (
    `[${inputLabel}]split=2[_bg][_fg];` +
    `[_bg]scale=${targetW}:${targetH}:force_original_aspect_ratio=increase,crop=${targetW}:${targetH},gblur=sigma=36,eq=brightness=-0.35:saturation=0.7[_bg2];` +
    `[_fg]scale=${innerW}:${innerH}:force_original_aspect_ratio=decrease:flags=lanczos[_fg2];` +
    `[_bg2][_fg2]overlay=(W-w)/2:(H-h)/2${postSuffix}[${outLabel}]`
  );
}

export function prepareWallpaperAsset(
  item: WallpaperItem,
  pluginRoot: string,
  slotPrefix: string,
  animated: boolean,
  videoOptions: VideoConvertOptions,
  filters?: SurfaceFilters,
  pkgCacheDir?: string,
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
  let sourcePath = item.mediaPath;
  let extractedFromPkg = false;
  let pkgNote = '';

  // 0. If this is a Steam Scene wallpaper with scene.pkg, extract native HD background texture / embedded MP4
  if (
    item.kind === 'scene' &&
    item.hasScenePkg &&
    videoOptions.extractScenePkg &&
    pkgCacheDir
  ) {
    const extNow = path.extname(sourcePath).toLowerCase();
    const alreadyEmbeddedVideo = ['.mp4', '.webm', '.mov'].includes(extNow);
    if (!alreadyEmbeddedVideo) {
      const extracted = extractScenePkgWallpaper(item.folderPath, pkgCacheDir, item.id);
      if (extracted && fs.existsSync(extracted.imagePath)) {
        sourcePath = extracted.imagePath;
        extractedFromPkg = true;
        const dims =
          extracted.width && extracted.height
            ? ` ${extracted.width}×${extracted.height}`
            : '';
        pkgNote = `Unpacked HD media${dims} from scene.pkg.`;
      }
    }
  }

  const ext = path.extname(sourcePath).toLowerCase();
  const filterOps = buildVisualFilterOps(filters);
  const fitMode = filters?.fitMode ?? 'cover';
  const filtersActive = filterOps.length > 0 || fitMode !== 'cover';

  // 1. SVG path (keep vector SVG when no raster filters are applied)
  if (ext === '.svg' && !filtersActive) {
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
  const isVideo = ['.mp4', '.webm', '.mov', '.mkv', '.avi'].includes(ext);
  const isVideoOrGif = isVideo || ext === '.gif';

  // 2. Animated video / GIF -> Animated WebP (with optional seamless crossfade loop & visual filters)
  if (isVideoOrGif && animated && ffmpeg) {
    const filename = `${slotPrefix}-${stamp}.webp`;
    const absPath = path.join(outDir, filename);

    const probe = isVideo ? probeMediaInfo(sourcePath) : {};
    const totalDur = probe.durationSec ?? 0;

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
      const baseChain = [
        `fps=${t.fps}`,
        `scale='min(${t.width},iw)':-2:flags=lanczos`,
        ...filterOps,
      ].join(',');

      const targetH = Math.max(320, Math.round((t.width * 9) / 16 / 2) * 2);
      const useFraming = fitMode !== 'cover';

      const fadeDur = 0.6;
      const canCrossfade =
        isVideo &&
        !useFraming &&
        videoOptions.crossfadeLoop &&
        t.duration >= 2.2 &&
        (totalDur === 0 || totalDur >= videoOptions.startSec + t.duration + fadeDur + 0.2);

      let converted = false;
      let usedCrossfade = false;

      if (useFraming) {
        try {
          const frArgs: string[] = ['-y'];
          if (isVideo && videoOptions.startSec > 0) {
            frArgs.push('-ss', String(videoOptions.startSec));
          }
          const fc =
            `[0:v]fps=${t.fps}[_fps];` +
            buildFramingFilterComplex('_fps', t.width, targetH, fitMode, filterOps, 'out');
          frArgs.push(
            '-i', sourcePath,
            '-t', String(t.duration),
            '-filter_complex', fc,
            '-map', '[out]',
            '-c:v', 'libwebp',
            '-lossless', '0',
            '-compression_level', '4',
            '-q:v', String(t.quality),
            '-loop', '0',
            '-preset', 'picture',
            '-an',
            absPath,
          );
          runFfmpeg(frArgs, 60000);
          converted = fs.existsSync(absPath) && fs.statSync(absPath).size > 1024;
        } catch {
          converted = false;
        }
      } else if (canCrossfade) {
        try {
          const cfArgs: string[] = ['-y'];
          if (videoOptions.startSec > 0) {
            cfArgs.push('-ss', String(videoOptions.startSec));
          }
          const bodyDur = (t.duration - fadeDur).toFixed(2);
          const totalRead = (t.duration + fadeDur).toFixed(2);
          const filterComplex =
            `[0:v]${baseChain},format=rgba,split=2[main][tail];` +
            `[main]trim=start=0:duration=${t.duration.toFixed(2)},setpts=PTS-STARTPTS[base];` +
            `[tail]trim=start=${t.duration.toFixed(2)}:duration=${fadeDur.toFixed(2)},setpts=PTS-STARTPTS,` +
            `fade=t=out:st=0:d=${fadeDur.toFixed(2)}:alpha=1[ov];` +
            `[base][ov]overlay=0:0:eof_action=pass,trim=duration=${t.duration.toFixed(2)},format=yuva420p[out]`;

          cfArgs.push(
            '-i', sourcePath,
            '-t', totalRead,
            '-filter_complex', filterComplex,
            '-map', '[out]',
            '-c:v', 'libwebp',
            '-lossless', '0',
            '-compression_level', '4',
            '-q:v', String(t.quality),
            '-loop', '0',
            '-preset', 'picture',
            '-an',
            absPath,
          );
          void bodyDur;
          runFfmpeg(cfArgs, 60000);
          converted = fs.existsSync(absPath) && fs.statSync(absPath).size > 1024;
          usedCrossfade = converted;
        } catch {
          converted = false;
        }
      }

      if (!converted) {
        const args: string[] = ['-y'];
        if (isVideo && videoOptions.startSec > 0) {
          args.push('-ss', String(videoOptions.startSec));
        }
        args.push(
          '-i', sourcePath,
          '-t', String(t.duration),
          '-vf', baseChain,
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
      }

      const size = fs.statSync(absPath).size;
      if (size <= MAX_RASTER_BYTES) {
        const parts = [
          pkgNote,
          usedCrossfade ? 'Seamless crossfade loop.' : '',
          i > 0
            ? `Auto-compressed to ${t.width}px @ ${t.fps}fps (${(size / 1024 / 1024).toFixed(2)} MiB).`
            : `Animated WebP (${(size / 1024 / 1024).toFixed(2)} MiB).`,
        ].filter(Boolean);

        return {
          relPath: `assets/wallpapers/${filename}`,
          absPath,
          sizeBytes: size,
          animated: true,
          extractedFromPkg,
          note: parts.join(' '),
        };
      }
    }
    if (fs.existsSync(absPath)) fs.unlinkSync(absPath);
  }

  // 3. Static frame extraction from video/gif OR image optimization + visual filters
  const filename = `${slotPrefix}-${stamp}.webp`;
  const absPath = path.join(outDir, filename);

  if (ffmpeg && ext !== '.svg') {
    const widths = [2560, 1920, 1440, 1280];
    const qualities = [88, 84, 74, 65];
    const srcProbe = probeMediaInfo(sourcePath);
    const lowResWarning =
      srcProbe.width && srcProbe.height && Math.max(srcProbe.width, srcProbe.height) < 480
        ? `Low-res source (${srcProbe.width}×${srcProbe.height}).`
        : '';

    for (let i = 0; i < widths.length; i++) {
      const args: string[] = ['-y'];
      if (isVideo && videoOptions.startSec > 0) {
        args.push('-ss', String(Math.max(0, videoOptions.startSec)));
      }
      if (fitMode !== 'cover') {
        const tw = Math.min(widths[i], 1920);
        const th = Math.round((tw * 10) / 16 / 2) * 2;
        const fc = buildFramingFilterComplex('0:v', tw, th, fitMode, filterOps, 'out');
        args.push(
          '-i', sourcePath,
          '-frames:v', '1',
          '-filter_complex', fc,
          '-map', '[out]',
          '-c:v', 'libwebp',
          '-q:v', String(qualities[i]),
          absPath,
        );
      } else {
        const vf = [`scale='min(${widths[i]},iw)':-2:flags=lanczos`, ...filterOps].join(',');
        args.push(
          '-i', sourcePath,
          '-frames:v', '1',
          '-vf', vf,
          '-c:v', 'libwebp',
          '-q:v', String(qualities[i]),
          absPath,
        );
      }
      runFfmpeg(args, 30000);
      const size = fs.statSync(absPath).size;
      if (size <= MAX_RASTER_BYTES) {
        const parts = [
          pkgNote,
          lowResWarning,
          fitMode !== 'cover' ? `Fit: ${fitMode}.` : '',
          filterOps.length > 0 ? 'Visual filters applied.' : '',
          isVideoOrGif
            ? 'Converted to HD static WebP frame.'
            : `Optimized static WebP (${(size / 1024).toFixed(0)} KiB).`,
        ].filter(Boolean);
        return {
          relPath: `assets/wallpapers/${filename}`,
          absPath,
          sizeBytes: size,
          animated: false,
          extractedFromPkg,
          note: parts.join(' '),
        };
      }
    }
  }

  // Fallback for SVG with active filters (cannot rasterize SVG reliably without librsvg -> keep vector SVG)
  if (ext === '.svg') {
    validateSvgFile(sourcePath);
    const svgName = `${slotPrefix}-${stamp}.svg`;
    const svgAbs = path.join(outDir, svgName);
    fs.copyFileSync(sourcePath, svgAbs);
    return {
      relPath: `assets/wallpapers/${svgName}`,
      absPath: svgAbs,
      sizeBytes: fs.statSync(svgAbs).size,
      animated: true,
    };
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
    extractedFromPkg,
    note: pkgNote || undefined,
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

export interface MediaProbeInfo {
  width?: number;
  height?: number;
  durationSec?: number;
}

export function probeMediaInfo(filePath: string): MediaProbeInfo {
  if (!fs.existsSync(filePath)) return {};
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.svg') {
    try {
      const text = fs.readFileSync(filePath, 'utf8');
      const vb = text.match(/viewBox=["'][\d.\s-]+?\s+[\d.\s-]+?\s+(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)["']/i);
      if (vb) {
        return { width: Math.round(Number(vb[1])), height: Math.round(Number(vb[2])) };
      }
    } catch {
      // ignore
    }
    return {};
  }

  const ffmpeg = findFfmpeg();
  if (!ffmpeg) return {};

  // Try ffprobe sibling first; fall back to parsing ffmpeg stderr
  const ffprobe = ffmpeg.toLowerCase().endsWith('ffmpeg.exe')
    ? ffmpeg.slice(0, -10) + 'ffprobe.exe'
    : ffmpeg === 'ffmpeg'
      ? 'ffprobe'
      : path.join(path.dirname(ffmpeg), 'ffprobe');

  try {
    const out = execFileSync(
      ffprobe,
      [
        '-v', 'error',
        '-select_streams', 'v:0',
        '-show_entries', 'stream=width,height:format=duration',
        '-of', 'json',
        filePath,
      ],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 6000 },
    );
    const parsed = JSON.parse(out) as {
      streams?: Array<{ width?: number; height?: number }>;
      format?: { duration?: string };
    };
    const stream = parsed.streams?.[0];
    const dur = parsed.format?.duration ? Number(parsed.format.duration) : undefined;
    return {
      width: stream?.width,
      height: stream?.height,
      durationSec: dur && Number.isFinite(dur) && dur > 0 ? Math.round(dur * 10) / 10 : undefined,
    };
  } catch {
    return {};
  }
}

export function generateLargePreviewDataUrl(item: WallpaperItem, cacheDir: string): string | null {
  fs.mkdirSync(cacheDir, { recursive: true });
  const target = item.mediaPath && fs.existsSync(item.mediaPath) ? item.mediaPath : item.previewPath;
  if (!target || !fs.existsSync(target)) return null;

  const ext = path.extname(target).toLowerCase();
  if (ext === '.svg') {
    try {
      const buf = fs.readFileSync(target);
      if (buf.length <= MAX_SVG_BYTES) {
        return `data:image/svg+xml;base64,${buf.toString('base64')}`;
      }
    } catch {
      return null;
    }
  }

  const stat = fs.statSync(target);
  const key = crypto
    .createHash('sha1')
    .update(`hd:${target}:${stat.mtimeMs}:${stat.size}`)
    .digest('hex')
    .slice(0, 16);
  const cachedPath = path.join(cacheDir, `${key}-hd.jpg`);

  if (fs.existsSync(cachedPath)) {
    const buf = fs.readFileSync(cachedPath);
    if (buf.length <= 650_000) {
      return `data:image/jpeg;base64,${buf.toString('base64')}`;
    }
  }

  const ffmpeg = findFfmpeg();
  if (ffmpeg) {
    try {
      runFfmpeg(
        [
          '-y',
          '-i', target,
          '-frames:v', '1',
          '-vf', "scale='min(1280,iw)':-2:flags=lanczos",
          '-q:v', '4',
          cachedPath,
        ],
        15000,
      );
      if (fs.existsSync(cachedPath)) {
        const buf = fs.readFileSync(cachedPath);
        if (buf.length <= 650_000) {
          return `data:image/jpeg;base64,${buf.toString('base64')}`;
        }
      }
    } catch {
      // fall through
    }
  }

  if (['.jpg', '.jpeg', '.png', '.webp'].includes(ext) && stat.size <= 650_000) {
    const mime =
      ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
    return `data:${mime};base64,${fs.readFileSync(target).toString('base64')}`;
  }

  return generateThumbnailDataUrl(item, cacheDir);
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

function alphaHex(opacity: number): string {
  return clamp(Math.round(opacity * 255), 24, 255)
    .toString(16)
    .padStart(2, '0')
    .toUpperCase();
}

export function buildStyledPalette(
  style: ThemeBaseStyle,
  accentHex: string,
  mode: ThemeMode,
  glassOpacity = 0.84,
): { seeds: ThemeSeeds; syntax: Record<string, string> } {
  const effectiveGlass =
    style === 'liquid-glass'
      ? clamp(Math.min(glassOpacity, 0.58), 0.35, 0.62)
      : clamp(glassOpacity, 0.35, 0.98);
  const cardAlpha = alphaHex(effectiveGlass);
  const sidebarAlpha = alphaHex(clamp(effectiveGlass + 0.06, 0.4, 0.98));
  const borderAlpha = style === 'liquid-glass' ? '4A' : '2A';
  const cardBorderAlpha = style === 'liquid-glass' ? '66' : '38';

  const base = buildAdaptivePalette(accentHex, mode);

  const presetOverrides: Record<
    Exclude<ThemeBaseStyle, 'adaptive' | 'liquid-glass'>,
    {
      bgDark: string;
      bgLight: string;
      primaryDark: string;
      primaryLight: string;
      codeDark: string;
      codeLight: string;
      cardDark: string;
      sidebarDark: string;
      cardLight: string;
      sidebarLight: string;
      syntaxDark: Record<string, string>;
    }
  > = {
    'tokyo-night': {
      bgDark: '#1A1B26',
      bgLight: '#E6E7ED',
      primaryDark: '#7AA2F7',
      primaryLight: '#2E59B8',
      codeDark: '#BB9AF7',
      codeLight: '#6B3FA0',
      cardDark: '#24283B',
      sidebarDark: '#16161E',
      cardLight: '#F3F4F8',
      sidebarLight: '#DCDFE8',
      syntaxDark: {
        comment: '#787C99',
        punctuation: '#89DDFF',
        property: '#73DACA',
        deleted: '#F7768E',
        inserted: '#9ECE6A',
        tag: '#F7768E',
        constant: '#FF9E64',
        number: '#FF9E64',
        string: '#9ECE6A',
        attrName: '#BB9AF7',
        builtin: '#2AC3DE',
        operator: '#89DDFF',
        variable: '#C0CAF5',
        attrValue: '#9ECE6A',
        keyword: '#BB9AF7',
        function: '#7AA2F7',
        className: '#E0AF68',
        regex: '#B4F9F8',
      },
    },
    catppuccin: {
      bgDark: '#1E1E2E',
      bgLight: '#EFF1F5',
      primaryDark: '#CBA6F7',
      primaryLight: '#7247C6',
      codeDark: '#F5C2E7',
      codeLight: '#B0307C',
      cardDark: '#313244',
      sidebarDark: '#181825',
      cardLight: '#FFFFFF',
      sidebarLight: '#E6E9EF',
      syntaxDark: {
        comment: '#9399B2',
        punctuation: '#BAC2DE',
        property: '#89B4FA',
        deleted: '#F38BA8',
        inserted: '#A6E3A1',
        tag: '#F38BA8',
        constant: '#FAB387',
        number: '#FAB387',
        string: '#A6E3A1',
        attrName: '#F9E2AF',
        builtin: '#94E2D5',
        operator: '#89DCEB',
        variable: '#CDD6F4',
        attrValue: '#A6E3A1',
        keyword: '#CBA6F7',
        function: '#89B4FA',
        className: '#F9E2AF',
        regex: '#F5C2E7',
      },
    },
    nord: {
      bgDark: '#2E3440',
      bgLight: '#ECEFF4',
      primaryDark: '#88C0D0',
      primaryLight: '#2F6F82',
      codeDark: '#81A1C1',
      codeLight: '#3B5C80',
      cardDark: '#3B4252',
      sidebarDark: '#272C36',
      cardLight: '#F8FAFC',
      sidebarLight: '#E5E9F0',
      syntaxDark: {
        comment: '#9BA5B7',
        punctuation: '#D8DEE9',
        property: '#88C0D0',
        deleted: '#BF616A',
        inserted: '#A3BE8C',
        tag: '#81A1C1',
        constant: '#B48EAD',
        number: '#B48EAD',
        string: '#A3BE8C',
        attrName: '#8FBCBB',
        builtin: '#88C0D0',
        operator: '#81A1C1',
        variable: '#E5E9F0',
        attrValue: '#A3BE8C',
        keyword: '#81A1C1',
        function: '#88C0D0',
        className: '#EBCB8B',
        regex: '#D08770',
      },
    },
    vesper: {
      bgDark: '#101010',
      bgLight: '#F6F5F3',
      primaryDark: '#FFC799',
      primaryLight: '#A85514',
      codeDark: '#99FFE4',
      codeLight: '#0F766E',
      cardDark: '#1C1C1C',
      sidebarDark: '#141414',
      cardLight: '#FFFFFF',
      sidebarLight: '#EDEBE7',
      syntaxDark: {
        comment: '#8B8B8B',
        punctuation: '#A0A0A0',
        property: '#FFC799',
        deleted: '#FF8080',
        inserted: '#99FFE4',
        tag: '#FFC799',
        constant: '#FFC799',
        number: '#FFC799',
        string: '#99FFE4',
        attrName: '#FFC799',
        builtin: '#99FFE4',
        operator: '#A0A0A0',
        variable: '#FFFFFF',
        attrValue: '#99FFE4',
        keyword: '#A0A0A0',
        function: '#FFC799',
        className: '#FFC799',
        regex: '#99FFE4',
      },
    },
    'sakura-light': {
      bgDark: '#1F1622',
      bgLight: '#FFF6F9',
      primaryDark: '#F472B6',
      primaryLight: '#BE185D',
      codeDark: '#F9A8D4',
      codeLight: '#9D174D',
      cardDark: '#2C1F30',
      sidebarDark: '#18111B',
      cardLight: '#FFFFFF',
      sidebarLight: '#FCEBF1',
      syntaxDark: base.syntax,
    },
  };

  if (style === 'adaptive' || style === 'liquid-glass') {
    const cardBase = (base.seeds.card ?? (mode === 'dark' ? '#1B2230' : '#FFFFFF')).slice(0, 7);
    const sidebarBase = (base.seeds.sidebar ?? (mode === 'dark' ? '#0E121B' : '#F4F6FA')).slice(0, 7);
    const borderBase = (base.seeds.border ?? (mode === 'dark' ? '#CBD5E1' : '#334155')).slice(0, 7);
    return {
      seeds: {
        ...base.seeds,
        card: `${cardBase}${cardAlpha}`,
        sidebar: `${sidebarBase}${sidebarAlpha}`,
        border: `${borderBase}${borderAlpha}`,
        cardBorder: `${borderBase}${cardBorderAlpha}`,
      },
      syntax: base.syntax,
    };
  }

  const p = presetOverrides[style];
  if (mode === 'dark') {
    const primary = p.primaryDark;
    const primaryForeground = contrastRatio(primary, '#0B1020') >= 4.5 ? '#0B1020' : '#FFFFFF';
    return {
      seeds: {
        ...base.seeds,
        background: p.bgDark,
        foreground: '#EDF2F7',
        primary,
        primaryForeground,
        codeForeground: p.codeDark,
        link: primary,
        card: `${p.cardDark}${cardAlpha}`,
        sidebar: `${p.sidebarDark}${sidebarAlpha}`,
        border: `#CBD5E1${borderAlpha}`,
        cardBorder: `#CBD5E1${cardBorderAlpha}`,
      },
      syntax: p.syntaxDark,
    };
  }

  return {
    seeds: {
      ...base.seeds,
      background: p.bgLight,
      foreground: '#161B26',
      primary: p.primaryLight,
      primaryForeground: '#FFFFFF',
      codeForeground: p.codeLight,
      link: p.primaryLight,
      card: `${p.cardLight}${cardAlpha}`,
      sidebar: `${p.sidebarLight}${sidebarAlpha}`,
      border: `#334155${borderAlpha}`,
      cardBorder: `#334155${cardBorderAlpha}`,
    },
    syntax: base.syntax,
  };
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
