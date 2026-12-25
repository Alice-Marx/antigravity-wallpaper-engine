import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { findFfmpeg } from './converter.js';
import { extractScenePkgAudio, extractScenePkgWallpaper } from './pkg-extractor.js';
import type { WallpaperItem } from './types.js';

const AUDIO_EXTS = new Set(['.mp3', '.wav', '.ogg', '.m4a', '.flac', '.opus']);
const VIDEO_EXTS = new Set(['.mp4', '.webm', '.mov', '.mkv', '.avi']);

let cachedFfplay: string | null | undefined;
let cachedFfprobe: string | null | undefined;

export function findFfplay(): string | null {
  if (cachedFfplay !== undefined) return cachedFfplay;

  const ffmpeg = findFfmpeg();
  const sibling =
    ffmpeg && ffmpeg.toLowerCase().endsWith('ffmpeg.exe')
      ? ffmpeg.slice(0, -10) + 'ffplay.exe'
      : ffmpeg && ffmpeg !== 'ffmpeg'
        ? path.join(path.dirname(ffmpeg), 'ffplay')
        : null;

  const candidates = [
    process.env.FFPLAY_PATH,
    sibling,
    'ffplay',
    'D:\\Program Files\\FFmpeg\\bin\\ffplay.exe',
    'C:\\Program Files\\FFmpeg\\bin\\ffplay.exe',
    'C:\\ffmpeg\\bin\\ffplay.exe',
  ].filter((v): v is string => Boolean(v));

  for (const c of candidates) {
    try {
      execFileSync(c, ['-version'], { stdio: 'ignore', timeout: 4000 });
      cachedFfplay = c;
      return c;
    } catch {
      // try next
    }
  }
  cachedFfplay = null;
  return null;
}

function findFfprobe(): string | null {
  if (cachedFfprobe !== undefined) return cachedFfprobe;

  const ffmpeg = findFfmpeg();
  const sibling =
    ffmpeg && ffmpeg.toLowerCase().endsWith('ffmpeg.exe')
      ? ffmpeg.slice(0, -10) + 'ffprobe.exe'
      : ffmpeg && ffmpeg !== 'ffmpeg'
        ? path.join(path.dirname(ffmpeg), 'ffprobe')
        : null;

  const candidates = [
    process.env.FFPROBE_PATH,
    sibling,
    'ffprobe',
  ].filter((v): v is string => Boolean(v));

  for (const c of candidates) {
    try {
      execFileSync(c, ['-version'], { stdio: 'ignore', timeout: 4000 });
      cachedFfprobe = c;
      return c;
    } catch {
      // try next
    }
  }
  cachedFfprobe = null;
  return null;
}

export function mediaHasAudioStream(filePath: string): boolean {
  if (!fs.existsSync(filePath)) return false;
  const ext = path.extname(filePath).toLowerCase();
  if (AUDIO_EXTS.has(ext)) return true;

  const ffprobe = findFfprobe();
  if (!ffprobe) return VIDEO_EXTS.has(ext);

  try {
    const out = execFileSync(
      ffprobe,
      [
        '-v', 'error',
        '-select_streams', 'a:0',
        '-show_entries', 'stream=codec_type',
        '-of', 'csv=p=0',
        filePath,
      ],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 5000 },
    );
    return out.trim().includes('audio');
  } catch {
    return false;
  }
}

function findNestedAudioFile(projectDir: string): string | null {
  if (!fs.existsSync(projectDir)) return null;
  const candidates: Array<{ filePath: string; score: number }> = [];

  const walk = (dir: string, depth: number) => {
    if (depth > 3) return;
    let entries: fs.Dirent[] = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (e.name.startsWith('.') || e.name === 'node_modules') continue;
        walk(full, depth + 1);
      } else if (e.isFile()) {
        const ext = path.extname(e.name).toLowerCase();
        if (!AUDIO_EXTS.has(ext)) continue;
        let size = 0;
        try {
          size = fs.statSync(full).size;
        } catch {
          continue;
        }
        if (size < 20_000) continue;
        let score = size;
        const lower = full.toLowerCase();
        if (/(bgm|music|ambient|rain|loop|song|theme|main)/i.test(lower)) score *= 2.5;
        if (/(click|hover|beep|sfx)/i.test(lower)) score *= 0.1;
        candidates.push({ filePath: full, score });
      }
    }
  };

  walk(projectDir, 0);
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0].filePath;
}

export interface ResolvedAudioTrack {
  audioPath: string;
  label: string;
  source: 'wallpaper-video' | 'wallpaper-audio' | 'scene-pkg' | 'custom-bgm';
}

export function resolveAudioTrackForWallpaper(
  item: WallpaperItem | undefined,
  pkgCacheDir: string,
  customAudioPath: string | null,
): ResolvedAudioTrack | null {
  if (item) {
    // 1. Direct video/audio mediaPath with audio stream
    if (item.mediaPath && fs.existsSync(item.mediaPath)) {
      const ext = path.extname(item.mediaPath).toLowerCase();
      if ((VIDEO_EXTS.has(ext) || AUDIO_EXTS.has(ext)) && mediaHasAudioStream(item.mediaPath)) {
        return {
          audioPath: item.mediaPath,
          label: item.title,
          source: 'wallpaper-video',
        };
      }
    }

    // 2. Audio file inside wallpaper project directory (common for web/scene wallpapers)
    if (item.source !== 'builtin' && item.folderPath) {
      const nestedAudio = findNestedAudioFile(item.folderPath);
      if (nestedAudio) {
        return {
          audioPath: nestedAudio,
          label: `${item.title} (${path.basename(nestedAudio)})`,
          source: 'wallpaper-audio',
        };
      }

      // Check video file in folder (e.g. web wallpaper media/video.mp4 with rain sound)
      if (item.kind === 'web') {
        try {
          const mediaSub = path.join(item.folderPath, 'media');
          if (fs.existsSync(mediaSub)) {
            for (const f of fs.readdirSync(mediaSub)) {
              const fp = path.join(mediaSub, f);
              if (VIDEO_EXTS.has(path.extname(f).toLowerCase()) && mediaHasAudioStream(fp)) {
                return {
                  audioPath: fp,
                  label: `${item.title} (${f})`,
                  source: 'wallpaper-video',
                };
              }
            }
          }
        } catch {
          // ignore
        }
      }
    }

    // 3. Steam scene.pkg embedded sounds/* or extracted MP4 with audio
    if (item.kind === 'scene' && item.hasScenePkg) {
      const pkgAudio = extractScenePkgAudio(item.folderPath, pkgCacheDir, item.id);
      if (pkgAudio && fs.existsSync(pkgAudio.audioPath)) {
        return {
          audioPath: pkgAudio.audioPath,
          label: `${item.title} (${path.basename(pkgAudio.sourceEntry)})`,
          source: 'scene-pkg',
        };
      }
      const pkgMedia = extractScenePkgWallpaper(item.folderPath, pkgCacheDir, item.id);
      if (
        pkgMedia &&
        fs.existsSync(pkgMedia.imagePath) &&
        VIDEO_EXTS.has(path.extname(pkgMedia.imagePath).toLowerCase()) &&
        mediaHasAudioStream(pkgMedia.imagePath)
      ) {
        return {
          audioPath: pkgMedia.imagePath,
          label: `${item.title} (scene.pkg)`,
          source: 'scene-pkg',
        };
      }
    }
  }

  // 4. Fallback to user's custom ambient BGM track if configured
  if (customAudioPath && fs.existsSync(customAudioPath) && mediaHasAudioStream(customAudioPath)) {
    return {
      audioPath: customAudioPath,
      label: path.basename(customAudioPath),
      source: 'custom-bgm',
    };
  }

  return null;
}

export class WallpaperAudioPlayer {
  private child: ChildProcess | null = null;
  private currentPath: string | null = null;
  private currentLabel: string | null = null;
  private currentVolume = 45;
  private playing = false;

  constructor() {
    const cleanup = () => this.stop();
    process.on('exit', cleanup);
    process.on('SIGINT', cleanup);
    process.on('SIGTERM', cleanup);
    process.stdin.on('close', cleanup);
  }

  isAvailable(): boolean {
    return Boolean(findFfplay());
  }

  getStatus(): {
    available: boolean;
    playing: boolean;
    trackPath: string | null;
    trackLabel: string | null;
    volume: number;
  } {
    const alive = Boolean(this.child && this.child.exitCode === null && !this.child.killed);
    if (!alive) this.playing = false;
    return {
      available: this.isAvailable(),
      playing: this.playing && alive,
      trackPath: this.currentPath,
      trackLabel: this.currentLabel,
      volume: this.currentVolume,
    };
  }

  play(audioPath: string, label: string, volume: number): { started: boolean; error?: string } {
    const ffplay = findFfplay();
    if (!ffplay) {
      return { started: false, error: 'ffplay not found in PATH. Install FFmpeg (with ffplay) to play wallpaper audio.' };
    }
    if (!fs.existsSync(audioPath)) {
      return { started: false, error: `Audio file not found: ${audioPath}` };
    }

    const clampedVol = Math.max(0, Math.min(100, Math.round(volume)));

    // If already playing exact same file & volume, keep running without restart
    if (
      this.child &&
      this.child.exitCode === null &&
      !this.child.killed &&
      this.currentPath === audioPath &&
      this.currentVolume === clampedVol
    ) {
      this.currentLabel = label;
      this.playing = true;
      return { started: true };
    }

    this.stop();

    if (clampedVol === 0) {
      this.currentPath = audioPath;
      this.currentLabel = label;
      this.currentVolume = 0;
      this.playing = false;
      return { started: true };
    }

    const child = spawn(
      ffplay,
      [
        '-nodisp',
        '-vn',
        '-loop', '0',
        '-volume', String(clampedVol),
        '-loglevel', 'quiet',
        audioPath,
      ],
      {
        stdio: 'ignore',
        windowsHide: true,
        detached: false,
      },
    );

    child.on('exit', () => {
      if (this.child === child) {
        this.child = null;
        this.playing = false;
      }
    });
    child.on('error', () => {
      if (this.child === child) {
        this.child = null;
        this.playing = false;
      }
    });

    this.child = child;
    this.currentPath = audioPath;
    this.currentLabel = label;
    this.currentVolume = clampedVol;
    this.playing = true;
    return { started: true };
  }

  stop(): void {
    if (this.child) {
      try {
        this.child.kill();
      } catch {
        // ignore
      }
      this.child = null;
    }
    this.playing = false;
  }
}
