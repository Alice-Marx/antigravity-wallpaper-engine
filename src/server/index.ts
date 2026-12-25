import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import {
  resolveAudioTrackForWallpaper,
  WallpaperAudioPlayer,
} from './audio-player.js';
import {
  extractDominantAccentHex,
  findFfmpeg,
  generateLargePreviewDataUrl,
  generateThumbnailDataUrl,
  prepareWallpaperAsset,
  probeMediaInfo,
} from './converter.js';
import { extractScenePkgWallpaper } from './pkg-extractor.js';
import { AutoRotator } from './rotator.js';
import { buildSingleFileItem, scanAllWallpapers, type ScanResult } from './scanner.js';
import { StateStore } from './state.js';
import {
  buildThemeJson,
  deleteNamedPreset,
  installCuratedThemePack,
  removeCuratedThemePack,
  saveNamedPreset,
  seedInitialThemesIfEmpty,
  writeActiveThemeFiles,
} from './theme-writer.js';
import { CURATED_THEME_SKINS, MATERIAL_PRESETS } from './theme-skins.js';
import type {
  SurfaceFilters,
  SurfaceTarget,
  ThemeBaseStyle,
  ThemeMode,
  WallpaperItem,
  WallpaperSort,
} from './types.js';

const APP_URI = 'ui://wallpaper-engine/app.html';
const APP_MIME = 'text/html;profile=mcp-app';

function parseCliArg(prefix: string): string | undefined {
  for (const arg of process.argv.slice(2)) {
    if (arg.startsWith(prefix)) {
      return arg.slice(prefix.length);
    }
  }
  return undefined;
}

const pluginRoot = path.resolve(
  parseCliArg('--plugin-root=') ??
    process.env.WALLPAPER_ENGINE_PLUGIN_ROOT ??
    path.resolve(__dirname, '..'),
);

const dataDir = path.resolve(
  parseCliArg('--data-dir=') ??
    process.env.WALLPAPER_ENGINE_DATA_DIR ??
    path.join(os.homedir(), '.gemini', 'config', 'plugin-data', 'antigravity-wallpaper-engine'),
);

const thumbCacheDir = path.join(dataDir, 'thumbs');
const pkgCacheDir = path.join(dataDir, 'pkg-cache');
const importedDir = path.join(dataDir, 'imported');
const stateStore = new StateStore(dataDir);
const audioPlayer = new WallpaperAudioPlayer();

// Seed default themes & built-in animated SVG wallpapers on first run
if (seedInitialThemesIfEmpty(pluginRoot, stateStore.get())) {
  stateStore.save();
}

if (process.argv.includes('--seed-only')) {
  process.exit(0);
}

let cachedScan: ScanResult | null = null;

function getScan(forceRescan = false): ScanResult {
  if (!cachedScan || forceRescan) {
    const st = stateStore.get();
    cachedScan = scanAllWallpapers(
      pluginRoot,
      st.customFolders,
      st.steamPathsOverride,
      st.customFiles,
      importedDir,
    );
  }
  return cachedScan;
}

function computeTopTags(items: WallpaperItem[]): Array<{ tag: string; count: number }> {
  const counts = new Map<string, number>();
  for (const item of items) {
    for (const raw of item.tags) {
      const t = raw.trim();
      if (!t || t.length > 32) continue;
      counts.set(t, (counts.get(t) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag))
    .slice(0, 28);
}

function filterAndSortWallpapers(
  items: WallpaperItem[],
  favorites: string[],
  opts: {
    query?: string;
    source?: string;
    kind?: string;
    tag?: string;
    playlistId?: string;
    sort?: WallpaperSort | string;
  },
): WallpaperItem[] {
  const favSet = new Set(favorites);
  const st = stateStore.get();
  const q = opts.query?.trim().toLowerCase() ?? '';
  const src = (opts.source ?? 'all').toLowerCase();
  const kind = (opts.kind ?? 'all').toLowerCase();
  const tagFilter = (opts.tag ?? 'all').trim().toLowerCase();
  const sort = (opts.sort ?? 'default') as WallpaperSort;

  let playlistSet: Set<string> | null = null;
  if (opts.playlistId && opts.playlistId !== 'all') {
    if (opts.playlistId === 'favorites') {
      playlistSet = favSet;
    } else {
      const pl = st.playlists.find((p) => p.id === opts.playlistId);
      if (pl) playlistSet = new Set(pl.wallpaperIds);
    }
  }

  const filtered = items.filter((item) => {
    if (playlistSet && !playlistSet.has(item.id)) return false;
    if (src === 'favorites' && !favSet.has(item.id)) return false;
    if (src === 'steam' && item.source !== 'steam-workshop' && item.source !== 'steam-default') return false;
    if (src === 'local' && item.source !== 'local') return false;
    if (src === 'builtin' && item.source !== 'builtin') return false;

    if (kind !== 'all' && item.kind !== kind) return false;

    if (tagFilter && tagFilter !== 'all') {
      const hasTag = item.tags.some((t) => t.toLowerCase() === tagFilter);
      if (!hasTag) return false;
    }

    if (q) {
      const hay = `${item.title} ${item.tags.join(' ')} ${item.workshopId ?? ''} ${item.source} ${item.kind}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  if (sort === 'name-asc') {
    return [...filtered].sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }));
  }
  if (sort === 'name-desc') {
    return [...filtered].sort((a, b) => b.title.localeCompare(a.title, undefined, { sensitivity: 'base' }));
  }
  if (sort === 'size-desc') {
    return [...filtered].sort((a, b) => (b.fileSizeBytes ?? 0) - (a.fileSizeBytes ?? 0));
  }
  if (sort === 'newest') {
    return [...filtered].sort((a, b) => (b.mtimeMs ?? 0) - (a.mtimeMs ?? 0));
  }
  if (sort === 'favorites') {
    return [...filtered].sort((a, b) => {
      const fa = favSet.has(a.id) ? 1 : 0;
      const fb = favSet.has(b.id) ? 1 : 0;
      if (fb !== fa) return fb - fa;
      return a.title.localeCompare(b.title, undefined, { sensitivity: 'base' });
    });
  }
  return filtered;
}

function buildStudioPayload(opts: {
  query?: string;
  source?: string;
  kind?: string;
  tag?: string;
  playlistId?: string;
  sort?: string;
  page?: number;
  pageSize?: number;
  rescan?: boolean;
  includeThumbnails?: boolean;
  message?: string;
}): Record<string, unknown> {
  const scan = getScan(Boolean(opts.rescan));
  const st = stateStore.get();
  const favSet = new Set(st.favorites);
  const filtered = filterAndSortWallpapers(scan.wallpapers, st.favorites, opts);

  const pageSize = Math.max(1, Math.min(24, opts.pageSize ?? 18));
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const page = Math.max(1, Math.min(totalPages, opts.page ?? 1));
  const slice = filtered.slice((page - 1) * pageSize, page * pageSize);

  const wallpapers = slice.map((item) => ({
    id: item.id,
    title: item.title,
    source: item.source,
    kind: item.kind,
    animatedCapable: item.animatedCapable,
    hasScenePkg: Boolean(item.hasScenePkg),
    tags: item.tags,
    fileSizeBytes: item.fileSizeBytes,
    mtimeMs: item.mtimeMs,
    workshopId: item.workshopId,
    folderPath: item.folderPath,
    mediaPath: item.mediaPath,
    isFavorite: favSet.has(item.id),
    thumbnailDataUrl:
      opts.includeThumbnails !== false ? generateThumbnailDataUrl(item, thumbCacheDir) : null,
  }));

  const darkPreview = buildThemeJson(
    pluginRoot,
    'wallpaper-engine-dark',
    'Wallpaper Engine',
    'dark',
    st.dark,
  );
  const lightPreview = buildThemeJson(
    pluginRoot,
    'wallpaper-engine-light',
    'Wallpaper Engine',
    'light',
    st.light,
  );

  return {
    ffmpegAvailable: Boolean(findFfmpeg()),
    ffplayAvailable: audioPlayer.isAvailable(),
    audioStatus: audioPlayer.getStatus(),
    detectedSteamDirs: scan.detectedSteamDirs,
    customFolders: st.customFolders,
    customFiles: st.customFiles,
    topTags: computeTopTags(scan.wallpapers),
    curatedSkins: CURATED_THEME_SKINS.map((s) => ({
      id: s.id,
      modeDefault: s.modeDefault,
      nameZh: s.nameZh,
      nameTw: s.nameTw,
      nameEn: s.nameEn,
      nameJa: s.nameJa,
      descZh: s.descZh,
      descEn: s.descEn,
      recommendedOverlay: s.recommendedOverlay,
      recommendedGlass: s.recommendedGlass,
      swatches: s.swatches,
    })),
    themePreviews: {
      dark: { seeds: darkPreview.seeds, syntax: darkPreview.syntax },
      light: { seeds: lightPreview.seeds, syntax: lightPreview.syntax },
    },
    totalCount: scan.wallpapers.length,
    filteredCount: filtered.length,
    page,
    totalPages,
    wallpapers,
    state: {
      language: st.language,
      activeMode: st.activeMode,
      dark: st.dark,
      light: st.light,
      favorites: st.favorites,
      playlists: st.playlists,
      rotation: st.rotation,
      audio: st.audio,
      videoOptions: st.videoOptions,
      presets: st.presets,
      curatedPackInstalled: Boolean(st.curatedPackInstalled),
    },
    ...(opts.message ? { message: opts.message } : {}),
  };
}

function getActiveWallpaperItem(mode?: ThemeMode): WallpaperItem | undefined {
  const st = stateStore.get();
  const targetMode = mode ?? st.activeMode;
  const activeId = st[targetMode].home.wallpaperId ?? st[targetMode].chat.wallpaperId;
  if (!activeId) return undefined;
  return getScan(false).wallpapers.find((w) => w.id === activeId);
}

function syncAudioPlayback(explicitItem?: WallpaperItem): {
  playing: boolean;
  trackLabel: string | null;
  note: string;
} {
  const st = stateStore.get();
  if (!st.audio.enabled || st.audio.muted || st.audio.volume <= 0) {
    audioPlayer.stop();
    return {
      playing: false,
      trackLabel: null,
      note: !st.audio.enabled ? 'Audio off.' : 'Audio muted.',
    };
  }

  const item = explicitItem ?? getActiveWallpaperItem();
  let track = null;
  if (st.audio.preferCustomAudio && st.audio.customAudioPath) {
    track = resolveAudioTrackForWallpaper(undefined, pkgCacheDir, st.audio.customAudioPath);
  }
  if (!track) {
    track = resolveAudioTrackForWallpaper(item, pkgCacheDir, st.audio.customAudioPath);
  }

  if (!track) {
    audioPlayer.stop();
    return {
      playing: false,
      trackLabel: null,
      note: item ? `No audio track found in "${item.title}".` : 'No active wallpaper audio track.',
    };
  }

  const res = audioPlayer.play(track.audioPath, track.label, st.audio.volume);
  if (!res.started) {
    return {
      playing: false,
      trackLabel: null,
      note: res.error ?? 'Failed to start audio playback.',
    };
  }
  return {
    playing: true,
    trackLabel: track.label,
    note: `Playing audio: ${track.label} (${st.audio.volume}%).`,
  };
}

function filtersEqual(a: SurfaceFilters, b: SurfaceFilters): boolean {
  return (
    a.fitMode === b.fitMode &&
    Math.abs((a.focalX ?? 50) - (b.focalX ?? 50)) < 1 &&
    Math.abs((a.focalY ?? 50) - (b.focalY ?? 50)) < 1 &&
    Math.abs(a.blur - b.blur) < 0.05 &&
    Math.abs(a.brightness - b.brightness) < 0.005 &&
    Math.abs(a.saturation - b.saturation) < 0.01 &&
    a.vignette === b.vignette
  );
}

function applyWallpaperItem(
  item: WallpaperItem,
  opts: {
    surface: SurfaceTarget;
    mode: ThemeMode;
    opacity?: number;
    animated?: boolean;
    rendering?: 'auto' | 'pixelated';
    adaptivePalette?: boolean;
  },
): { message: string; accentHex: string | null; assetRelPath: string; sizeBytes: number; extractedFromPkg: boolean } {
  const st = stateStore.get();
  const modeState = st[opts.mode];
  const useAnimated = opts.animated ?? st.videoOptions.enableAnimated ?? true;
  const rendering = opts.rendering ?? modeState.home.rendering;

  let homePrepared: ReturnType<typeof prepareWallpaperAsset> | null = null;
  let chatPrepared: ReturnType<typeof prepareWallpaperAsset> | null = null;

  if (opts.surface === 'both') {
    homePrepared = prepareWallpaperAsset(
      item,
      pluginRoot,
      `${opts.mode}-home`,
      useAnimated,
      st.videoOptions,
      modeState.home.filters,
      pkgCacheDir,
    );
    if (filtersEqual(modeState.home.filters, modeState.chat.filters)) {
      chatPrepared = homePrepared;
    } else {
      chatPrepared = prepareWallpaperAsset(
        item,
        pluginRoot,
        `${opts.mode}-chat`,
        useAnimated,
        st.videoOptions,
        modeState.chat.filters,
        pkgCacheDir,
      );
    }
  } else if (opts.surface === 'home') {
    homePrepared = prepareWallpaperAsset(
      item,
      pluginRoot,
      `${opts.mode}-home`,
      useAnimated,
      st.videoOptions,
      modeState.home.filters,
      pkgCacheDir,
    );
  } else {
    chatPrepared = prepareWallpaperAsset(
      item,
      pluginRoot,
      `${opts.mode}-chat`,
      useAnimated,
      st.videoOptions,
      modeState.chat.filters,
      pkgCacheDir,
    );
  }

  if (homePrepared) {
    modeState.home = {
      ...modeState.home,
      wallpaperId: item.id,
      wallpaperTitle: item.title,
      assetRelPath: homePrepared.relPath,
      opacity:
        opts.opacity !== undefined
          ? Math.max(0.05, Math.min(1, opts.opacity))
          : modeState.home.opacity,
      rendering,
      animated: homePrepared.animated,
    };
  }

  if (chatPrepared) {
    modeState.chat = {
      ...modeState.chat,
      wallpaperId: item.id,
      wallpaperTitle: item.title,
      assetRelPath: chatPrepared.relPath,
      opacity:
        opts.opacity !== undefined
          ? Math.max(0.05, Math.min(1, opts.opacity))
          : modeState.chat.opacity,
      rendering,
      animated: chatPrepared.animated,
    };
  }

  const primaryPrepared = homePrepared ?? chatPrepared!;

  if (opts.adaptivePalette !== undefined) {
    modeState.adaptivePalette = opts.adaptivePalette;
  }

  if (modeState.adaptivePalette) {
    modeState.accentHex = extractDominantAccentHex(primaryPrepared.absPath);
    modeState.paletteSeedSource = item.id;
  }

  st.activeMode = opts.mode;
  writeActiveThemeFiles(pluginRoot, st);
  stateStore.save();

  const audioSync = st.audio.enabled && !st.audio.muted ? syncAudioPlayback(item) : null;

  const sizeLabel =
    primaryPrepared.sizeBytes >= 1024 * 1024
      ? `${(primaryPrepared.sizeBytes / 1024 / 1024).toFixed(2)} MiB`
      : `${Math.max(1, Math.round(primaryPrepared.sizeBytes / 1024))} KiB`;
  const kindLabel = primaryPrepared.animated ? 'Animated' : 'Static';
  const noteSuffix = primaryPrepared.note ? ` ${primaryPrepared.note}` : '';
  const audioSuffix = audioSync ? ` ${audioSync.note}` : '';
  const message = `Applied "${item.title}" to ${opts.surface} (${opts.mode} · ${kindLabel}, ${sizeLabel}).${noteSuffix}${audioSuffix}`;

  return {
    message,
    accentHex: modeState.accentHex,
    assetRelPath: primaryPrepared.relPath,
    sizeBytes: primaryPrepared.sizeBytes,
    extractedFromPkg: Boolean(primaryPrepared.extractedFromPkg),
  };
}

function getPoolForPlaylist(playlistId: string): WallpaperItem[] {
  const scan = getScan(false);
  const st = stateStore.get();
  if (playlistId === 'all') return scan.wallpapers;
  if (playlistId === 'favorites') {
    const favs = scan.wallpapers.filter((w) => st.favorites.includes(w.id));
    return favs.length > 0 ? favs : scan.wallpapers;
  }
  const pl = st.playlists.find((p) => p.id === playlistId);
  if (pl && pl.wallpaperIds.length > 0) {
    const idSet = new Set(pl.wallpaperIds);
    const items = scan.wallpapers.filter((w) => idSet.has(w.id));
    if (items.length > 0) return items;
  }
  return scan.wallpapers;
}

function rotateOnce(opts: {
  playlistId: string;
  mode: ThemeMode;
  surface: SurfaceTarget;
  random: boolean;
}): { message: string; accentHex: string | null; assetRelPath: string; sizeBytes: number } {
  const pool = getPoolForPlaylist(opts.playlistId);
  if (pool.length === 0) {
    throw new Error('No wallpapers available in the selected playlist.');
  }
  const st = stateStore.get();
  let idx: number;
  if (opts.random && pool.length > 1) {
    const currentId = st[opts.mode].home.wallpaperId ?? st[opts.mode].chat.wallpaperId;
    let tries = 0;
    do {
      idx = Math.floor(Math.random() * pool.length);
      tries++;
    } while (pool[idx].id === currentId && tries < 10);
  } else {
    idx = (st.playlistIndex + 1) % pool.length;
  }
  st.playlistIndex = idx;
  return applyWallpaperItem(pool[idx], {
    surface: opts.surface,
    mode: opts.mode,
  });
}

function openInFileExplorer(targetPath: string, selectFile: boolean): void {
  const resolved = path.resolve(targetPath);
  if (!fs.existsSync(resolved)) {
    throw new Error(`Path does not exist: ${resolved}`);
  }
  if (process.platform === 'win32') {
    const args = selectFile && fs.statSync(resolved).isFile()
      ? ['/select,', resolved]
      : [resolved];
    const child = spawn('explorer.exe', args, { detached: true, stdio: 'ignore' });
    child.unref();
  } else if (process.platform === 'darwin') {
    const args = selectFile && fs.statSync(resolved).isFile() ? ['-R', resolved] : [resolved];
    const child = spawn('open', args, { detached: true, stdio: 'ignore' });
    child.unref();
  } else {
    const dir = fs.statSync(resolved).isFile() ? path.dirname(resolved) : resolved;
    const child = spawn('xdg-open', [dir], { detached: true, stdio: 'ignore' });
    child.unref();
  }
}

function loadAppHtml(): string {
  const customHtmlPath = process.env.WALLPAPER_ENGINE_APP_HTML;
  const candidates = [
    customHtmlPath,
    path.join(pluginRoot, 'dist', 'app.html'),
    path.join(__dirname, 'app.html'),
  ].filter((v): v is string => Boolean(v));

  for (const p of candidates) {
    if (fs.existsSync(p)) {
      return fs.readFileSync(p, 'utf8');
    }
  }
  return '<!doctype html><html><body><h2>Wallpaper Engine UI bundle missing</h2><p>Run npm run build.</p></body></html>';
}

const rotator = new AutoRotator(stateStore, (cfg) => {
  rotateOnce({
    playlistId: cfg.playlistId,
    mode: cfg.mode,
    surface: cfg.surface,
    random: cfg.order === 'random',
  });
});

const server = new McpServer({
  name: 'antigravity-wallpaper-engine',
  version: '3.0.0',
});

// UI Resource for MCP App
server.registerResource(
  'wallpaper-engine-studio',
  APP_URI,
  {
    title: 'Antigravity Wallpaper Engine Studio',
    description: 'Interactive visual wallpaper browser, filter lab, playlist manager, and theme controller.',
    mimeType: APP_MIME,
    _meta: {
      ui: {
        prefersBorder: false,
      },
    },
  },
  async () => ({
    contents: [
      {
        uri: APP_URI,
        mimeType: APP_MIME,
        text: loadAppHtml(),
      },
    ],
  }),
);

// 1. Open interactive Wallpaper Studio (side pane + global sidebar entrypoint)
server.registerTool(
  'open_studio',
  {
    title: 'Wallpaper Engine',
    description:
      'Open the interactive Antigravity Wallpaper Engine Studio UI to browse Steam Workshop & local wallpapers, unpack Scene .pkg HD art, tune blur/glass/color filters, manage playlists & auto-rotation, and apply wallpapers to Home/Chat.',
    inputSchema: {
      query: z.string().optional().describe('Optional initial search filter'),
      source: z.enum(['all', 'steam', 'local', 'builtin', 'favorites']).optional(),
      kind: z.enum(['all', 'video', 'scene', 'gif', 'image', 'svg']).optional(),
      rescan: z.boolean().optional(),
    },
    _meta: {
      ui: { resourceUri: APP_URI },
      'com.google.antigravity/ui': {
        entrypoints: [
          { type: 'aux_pane', title: 'Wallpaper Engine', hideFloatingComposer: true },
          { type: 'global', title: 'Wallpaper Engine' },
        ],
      },
    },
  },
  async (args) => {
    const payload = buildStudioPayload({
      query: args.query,
      source: args.source,
      kind: args.kind,
      page: 1,
      pageSize: 18,
      rescan: args.rescan,
      includeThumbnails: true,
    });
    const text = `Opened Wallpaper Engine Studio (${payload.totalCount} wallpapers discovered, ${
      (payload.detectedSteamDirs as string[]).length
    } Steam directory(ies), FFmpeg: ${payload.ffmpegAvailable ? 'ready' : 'not found'}).`;
    return {
      content: [{ type: 'text', text }],
      structuredContent: payload,
    };
  },
);

// 2. List wallpapers with tag & sort support
server.registerTool(
  'list_wallpapers',
  {
    title: 'List Wallpapers',
    description:
      'List discovered wallpapers from Steam Wallpaper Engine Workshop (431960), custom local folders, and built-in animated SVGs. Supports search, source, kind, tag, playlist, and sorting.',
    inputSchema: {
      query: z.string().optional(),
      source: z.enum(['all', 'steam', 'local', 'builtin', 'favorites']).optional(),
      kind: z.enum(['all', 'video', 'scene', 'gif', 'image', 'svg']).optional(),
      tag: z.string().optional(),
      playlistId: z.string().optional(),
      sort: z
        .enum(['default', 'name-asc', 'name-desc', 'size-desc', 'newest', 'favorites'])
        .optional(),
      page: z.number().int().min(1).optional(),
      pageSize: z.number().int().min(1).max(50).optional(),
      rescan: z.boolean().optional(),
    },
  },
  async (args) => {
    const payload = buildStudioPayload({
      query: args.query,
      source: args.source,
      kind: args.kind,
      tag: args.tag,
      playlistId: args.playlistId,
      sort: args.sort,
      page: args.page ?? 1,
      pageSize: args.pageSize ?? 20,
      rescan: args.rescan,
      includeThumbnails: false,
    });
    const list = (payload.wallpapers as Array<{ id: string; title: string; source: string; kind: string; hasScenePkg?: boolean }>)
      .map((w) => `- [${w.id}] ${w.title} (${w.source}, ${w.kind}${w.hasScenePkg ? ', pkg-HD' : ''})`)
      .join('\n');
    const summary = `Found ${payload.filteredCount} matching wallpapers (total ${payload.totalCount}, page ${payload.page}/${payload.totalPages}).\n${list}`;
    return {
      content: [{ type: 'text', text: summary }],
      structuredContent: payload,
    };
  },
);

// 3. Apply a wallpaper
server.registerTool(
  'apply_wallpaper',
  {
    title: 'Apply Wallpaper',
    description:
      'Apply a wallpaper (by wallpaperId or direct local filePath) to Home, Chat, or Both surfaces. Automatically unpacks Scene .pkg HD textures, converts video/GIF to looping animated WebP with optional crossfade & visual filters, and updates theme palette.',
    inputSchema: {
      wallpaperId: z.string().optional(),
      filePath: z.string().optional(),
      surface: z.enum(['home', 'chat', 'both']).default('both'),
      mode: z.enum(['dark', 'light']).default('dark'),
      opacity: z.number().min(0.05).max(1).optional(),
      animated: z.boolean().optional(),
      rendering: z.enum(['auto', 'pixelated']).optional(),
      adaptivePalette: z.boolean().optional(),
    },
  },
  async (args) => {
    let targetItem: WallpaperItem | undefined;

    if (args.wallpaperId) {
      const scan = getScan(false);
      targetItem = scan.wallpapers.find((w) => w.id === args.wallpaperId);
      if (!targetItem) {
        const fresh = getScan(true);
        targetItem = fresh.wallpapers.find((w) => w.id === args.wallpaperId);
      }
      if (!targetItem) {
        return {
          isError: true,
          content: [{ type: 'text', text: `Wallpaper not found: ${args.wallpaperId}` }],
        };
      }
    } else if (args.filePath) {
      const cleaned = args.filePath.trim().replace(/^["']+|["']+$/g, '');
      const single = buildSingleFileItem(cleaned);
      if (!single) {
        return {
          isError: true,
          content: [{ type: 'text', text: `File not found or unsupported: ${cleaned}` }],
        };
      }
      targetItem = single;
    } else {
      return {
        isError: true,
        content: [{ type: 'text', text: 'Provide either wallpaperId or filePath.' }],
      };
    }

    try {
      const result = applyWallpaperItem(targetItem, {
        surface: args.surface,
        mode: args.mode,
        opacity: args.opacity,
        animated: args.animated,
        rendering: args.rendering,
        adaptivePalette: args.adaptivePalette,
      });
      return {
        content: [
          {
            type: 'text',
            text: `${result.message}\nTheme preset "Wallpaper Engine" (${args.mode}) has been hot-reloaded.`,
          },
        ],
        structuredContent: result,
      };
    } catch (err) {
      return {
        isError: true,
        content: [
          {
            type: 'text',
            text: `Failed to apply wallpaper: ${err instanceof Error ? err.message : String(err)}`,
          },
        ],
      };
    }
  },
);

// 4. Tune appearance, visual filters, liquid glass, SVG overlay, and video options
server.registerTool(
  'set_options',
  {
    title: 'Update Wallpaper & Visual Options',
    description:
      'Update Home/Chat opacity, visual filters (blur, brightness, saturation, vignette), liquid glass transparency, theme style (adaptive, liquid-glass, tokyo-night, catppuccin, nord, vesper, sakura-light), dynamic SVG overlays (aurora, stars, sakura, rain, snow, fireflies, cyber), and video/pkg options. Re-bakes active wallpaper filters and hot-reloads the theme.',
    inputSchema: {
      mode: z.enum(['dark', 'light']).default('dark'),
      homeOpacity: z.number().min(0.05).max(1).optional(),
      chatOpacity: z.number().min(0.05).max(1).optional(),
      homeFitMode: z.enum(['cover', 'contain-blur', 'fit-center']).optional(),
      chatFitMode: z.enum(['cover', 'contain-blur', 'fit-center']).optional(),
      homeFocalX: z.number().min(0).max(100).optional(),
      homeFocalY: z.number().min(0).max(100).optional(),
      chatFocalX: z.number().min(0).max(100).optional(),
      chatFocalY: z.number().min(0).max(100).optional(),
      homeBlur: z.number().min(0).max(20).optional(),
      chatBlur: z.number().min(0).max(20).optional(),
      homeBrightness: z.number().min(-0.45).max(0.25).optional(),
      chatBrightness: z.number().min(-0.45).max(0.25).optional(),
      homeSaturation: z.number().min(0.2).max(1.8).optional(),
      chatSaturation: z.number().min(0.2).max(1.8).optional(),
      homeVignette: z.boolean().optional(),
      chatVignette: z.boolean().optional(),
      rendering: z.enum(['auto', 'pixelated']).optional(),
      chatColumnOverlay: z
        .enum(['none', 'aurora', 'stars', 'sakura', 'rain', 'snow', 'fireflies', 'cyber'])
        .optional(),
      chatColumnOpacity: z.number().min(0.05).max(0.85).optional(),
      themeStyle: z
        .enum([
          'adaptive',
          'liquid-glass',
          'crystal-glass',
          'velvet-night',
          'aurora-cosmos',
          'daylight-porcelain',
          'obsidian-slate',
          'warm-charcoal',
          'warm-alabaster',
          'terracotta-ceramic',
          'lilac-mint',
          'tokyo-night',
          'catppuccin',
          'nord',
          'vesper',
          'sakura-light',
        ])
        .optional(),
      materialPreset: z.enum(['crystal', 'velvet', 'aurora', 'porcelain']).optional(),
      syntaxPreset: z.enum(['theme', 'neon', 'pastel', 'mono']).optional(),
      customColors: z
        .object({
          background: z.string().optional(),
          foreground: z.string().optional(),
          primary: z.string().optional(),
          link: z.string().optional(),
          codeForeground: z.string().optional(),
          homeGlow: z.string().optional(),
        })
        .optional(),
      glassOpacity: z.number().min(0.35).max(0.98).optional(),
      adaptivePalette: z.boolean().optional(),
      accentHex: z.string().optional(),
      animated: z.boolean().optional(),
      videoDurationSec: z.number().min(2).max(12).optional(),
      videoFps: z.number().min(6).max(24).optional(),
      videoMaxWidth: z.number().min(480).max(1600).optional(),
      videoQuality: z.number().min(35).max(90).optional(),
      videoStartSec: z.number().min(0).max(300).optional(),
      crossfadeLoop: z.boolean().optional(),
      extractScenePkg: z.boolean().optional(),
      rebakeActive: z.boolean().optional(),
    },
  },
  async (args) => {
    const st = stateStore.get();
    const modeState = st[args.mode];

    let homeNeedsRebake = false;
    let chatNeedsRebake = false;

    if (args.homeOpacity !== undefined) modeState.home.opacity = args.homeOpacity;
    if (args.chatOpacity !== undefined) modeState.chat.opacity = args.chatOpacity;

    if (args.homeFitMode !== undefined && args.homeFitMode !== modeState.home.filters.fitMode) {
      modeState.home.filters.fitMode = args.homeFitMode;
      homeNeedsRebake = true;
    }
    if (args.chatFitMode !== undefined && args.chatFitMode !== modeState.chat.filters.fitMode) {
      modeState.chat.filters.fitMode = args.chatFitMode;
      chatNeedsRebake = true;
    }
    if (args.homeFocalX !== undefined && args.homeFocalX !== modeState.home.filters.focalX) {
      modeState.home.filters.focalX = args.homeFocalX;
      homeNeedsRebake = true;
    }
    if (args.homeFocalY !== undefined && args.homeFocalY !== modeState.home.filters.focalY) {
      modeState.home.filters.focalY = args.homeFocalY;
      homeNeedsRebake = true;
    }
    if (args.chatFocalX !== undefined && args.chatFocalX !== modeState.chat.filters.focalX) {
      modeState.chat.filters.focalX = args.chatFocalX;
      chatNeedsRebake = true;
    }
    if (args.chatFocalY !== undefined && args.chatFocalY !== modeState.chat.filters.focalY) {
      modeState.chat.filters.focalY = args.chatFocalY;
      chatNeedsRebake = true;
    }

    if (args.homeBlur !== undefined && args.homeBlur !== modeState.home.filters.blur) {
      modeState.home.filters.blur = args.homeBlur;
      homeNeedsRebake = true;
    }
    if (args.chatBlur !== undefined && args.chatBlur !== modeState.chat.filters.blur) {
      modeState.chat.filters.blur = args.chatBlur;
      chatNeedsRebake = true;
    }
    if (args.homeBrightness !== undefined && args.homeBrightness !== modeState.home.filters.brightness) {
      modeState.home.filters.brightness = args.homeBrightness;
      homeNeedsRebake = true;
    }
    if (args.chatBrightness !== undefined && args.chatBrightness !== modeState.chat.filters.brightness) {
      modeState.chat.filters.brightness = args.chatBrightness;
      chatNeedsRebake = true;
    }
    if (args.homeSaturation !== undefined && args.homeSaturation !== modeState.home.filters.saturation) {
      modeState.home.filters.saturation = args.homeSaturation;
      homeNeedsRebake = true;
    }
    if (args.chatSaturation !== undefined && args.chatSaturation !== modeState.chat.filters.saturation) {
      modeState.chat.filters.saturation = args.chatSaturation;
      chatNeedsRebake = true;
    }
    if (args.homeVignette !== undefined && args.homeVignette !== modeState.home.filters.vignette) {
      modeState.home.filters.vignette = args.homeVignette;
      homeNeedsRebake = true;
    }
    if (args.chatVignette !== undefined && args.chatVignette !== modeState.chat.filters.vignette) {
      modeState.chat.filters.vignette = args.chatVignette;
      chatNeedsRebake = true;
    }

    if (args.rendering !== undefined) {
      modeState.home.rendering = args.rendering;
      modeState.chat.rendering = args.rendering;
    }
    if (args.animated !== undefined) {
      st.videoOptions.enableAnimated = args.animated;
      homeNeedsRebake = true;
      chatNeedsRebake = true;
    }
    if (args.chatColumnOverlay !== undefined) modeState.chatColumnOverlay = args.chatColumnOverlay;
    if (args.chatColumnOpacity !== undefined) modeState.chatColumnOpacity = args.chatColumnOpacity;
    if (args.themeStyle !== undefined) modeState.themeStyle = args.themeStyle;
    if (args.materialPreset !== undefined) {
      modeState.materialPreset = args.materialPreset;
      if (args.glassOpacity === undefined) {
        modeState.glassOpacity = MATERIAL_PRESETS[args.materialPreset].glassOpacity;
      }
    }
    if (args.syntaxPreset !== undefined) modeState.syntaxPreset = args.syntaxPreset;
    if (args.customColors !== undefined) {
      modeState.customColors = {
        ...modeState.customColors,
        ...args.customColors,
      };
    }
    if (args.glassOpacity !== undefined) modeState.glassOpacity = args.glassOpacity;
    if (args.adaptivePalette !== undefined) modeState.adaptivePalette = args.adaptivePalette;
    if (args.accentHex !== undefined) {
      modeState.accentHex = /^#[0-9a-fA-F]{6}$/.test(args.accentHex) ? args.accentHex : null;
    }

    if (args.videoDurationSec !== undefined) st.videoOptions.durationSec = args.videoDurationSec;
    if (args.videoFps !== undefined) st.videoOptions.fps = args.videoFps;
    if (args.videoMaxWidth !== undefined) st.videoOptions.maxWidth = args.videoMaxWidth;
    if (args.videoQuality !== undefined) st.videoOptions.quality = args.videoQuality;
    if (args.videoStartSec !== undefined) st.videoOptions.startSec = args.videoStartSec;
    if (args.crossfadeLoop !== undefined) st.videoOptions.crossfadeLoop = args.crossfadeLoop;
    if (args.extractScenePkg !== undefined) st.videoOptions.extractScenePkg = args.extractScenePkg;

    if (args.rebakeActive) {
      homeNeedsRebake = true;
      chatNeedsRebake = true;
    }

    const rebakeNotes: string[] = [];
    const scan = getScan(false);
    if (homeNeedsRebake && modeState.home.wallpaperId) {
      const homeItem = scan.wallpapers.find((w) => w.id === modeState.home.wallpaperId);
      if (homeItem) {
        try {
          const p = prepareWallpaperAsset(
            homeItem,
            pluginRoot,
            `${args.mode}-home`,
            st.videoOptions.enableAnimated,
            st.videoOptions,
            modeState.home.filters,
            pkgCacheDir,
          );
          modeState.home.assetRelPath = p.relPath;
          modeState.home.animated = p.animated;
          rebakeNotes.push('Home re-baked');
        } catch {
          // keep previous asset
        }
      }
    }
    if (chatNeedsRebake && modeState.chat.wallpaperId) {
      const chatItem = scan.wallpapers.find((w) => w.id === modeState.chat.wallpaperId);
      if (chatItem) {
        try {
          const p = prepareWallpaperAsset(
            chatItem,
            pluginRoot,
            `${args.mode}-chat`,
            st.videoOptions.enableAnimated,
            st.videoOptions,
            modeState.chat.filters,
            pkgCacheDir,
          );
          modeState.chat.assetRelPath = p.relPath;
          modeState.chat.animated = p.animated;
          rebakeNotes.push('Chat re-baked');
        } catch {
          // keep previous asset
        }
      }
    }

    st.activeMode = args.mode;
    writeActiveThemeFiles(pluginRoot, st);
    stateStore.save();

    const extra = rebakeNotes.length > 0 ? ` (${rebakeNotes.join(', ')})` : '';
    const msg = `Saved ${args.mode} settings · Style: ${modeState.themeStyle} · Glass: ${Math.round(
      modeState.glassOpacity * 100,
    )}% · Overlay: ${modeState.chatColumnOverlay}${extra}. Theme hot-reloaded.`;
    return {
      content: [{ type: 'text', text: msg }],
      structuredContent: { message: msg, state: st },
    };
  },
);

// 5. Next / Shuffle wallpaper
server.registerTool(
  'next_wallpaper',
  {
    title: 'Next or Shuffle Wallpaper',
    description:
      'Switch to the next or a random wallpaper from a chosen playlist, Favorites, or the entire library.',
    inputSchema: {
      mode: z.enum(['dark', 'light']).default('dark'),
      surface: z.enum(['home', 'chat', 'both']).default('both'),
      random: z.boolean().default(false),
      playlistId: z.string().default('favorites'),
    },
  },
  async (args) => {
    try {
      const result = rotateOnce({
        playlistId: args.playlistId,
        mode: args.mode,
        surface: args.surface,
        random: args.random,
      });
      return {
        content: [{ type: 'text', text: result.message }],
        structuredContent: result,
      };
    } catch (err) {
      return {
        isError: true,
        content: [
          {
            type: 'text',
            text: `Failed to switch wallpaper: ${err instanceof Error ? err.message : String(err)}`,
          },
        ],
      };
    }
  },
);

// 6. Clear wallpaper
server.registerTool(
  'clear_wallpaper',
  {
    title: 'Clear Wallpaper',
    description: 'Remove wallpaper from Home, Chat, or Both surfaces.',
    inputSchema: {
      mode: z.enum(['dark', 'light']).default('dark'),
      surface: z.enum(['home', 'chat', 'both']).default('both'),
    },
  },
  async (args) => {
    const st = stateStore.get();
    const modeState = st[args.mode];

    if (args.surface === 'both' || args.surface === 'home') {
      modeState.home.wallpaperId = null;
      modeState.home.wallpaperTitle = null;
      modeState.home.assetRelPath = null;
    }
    if (args.surface === 'both' || args.surface === 'chat') {
      modeState.chat.wallpaperId = null;
      modeState.chat.wallpaperTitle = null;
      modeState.chat.assetRelPath = null;
    }

    writeActiveThemeFiles(pluginRoot, st);
    stateStore.save();
    if (!modeState.home.wallpaperId && !modeState.chat.wallpaperId) {
      audioPlayer.stop();
    }

    const msg = `Cleared ${args.surface} wallpaper (${args.mode} mode).`;
    return {
      content: [{ type: 'text', text: msg }],
      structuredContent: { message: msg },
    };
  },
);

// 7. Auto-rotation scheduler control
server.registerTool(
  'set_rotation',
  {
    title: 'Configure Auto-Rotation',
    description:
      'Enable, pause, resume, or configure automatic wallpaper rotation on a timer using a playlist or favorites.',
    inputSchema: {
      enabled: z.boolean().optional(),
      paused: z.boolean().optional(),
      intervalMinutes: z.number().min(1).max(240).optional(),
      order: z.enum(['sequential', 'random']).optional(),
      playlistId: z.string().optional(),
      surface: z.enum(['home', 'chat', 'both']).optional(),
      mode: z.enum(['dark', 'light']).optional(),
    },
  },
  async (args) => {
    stateStore.save((draft) => {
      if (args.enabled !== undefined) draft.rotation.enabled = args.enabled;
      if (args.paused !== undefined) draft.rotation.paused = args.paused;
      if (args.intervalMinutes !== undefined) draft.rotation.intervalMinutes = args.intervalMinutes;
      if (args.order !== undefined) draft.rotation.order = args.order;
      if (args.playlistId !== undefined) draft.rotation.playlistId = args.playlistId;
      if (args.surface !== undefined) draft.rotation.surface = args.surface;
      if (args.mode !== undefined) draft.rotation.mode = args.mode;
    });
    rotator.reschedule();
    const rot = stateStore.get().rotation;
    const statusText = !rot.enabled
      ? 'Auto-rotation disabled.'
      : rot.paused
        ? 'Auto-rotation paused.'
        : `Auto-rotation active: every ${rot.intervalMinutes} min (${rot.order}, pool: ${rot.playlistId}).`;
    return {
      content: [{ type: 'text', text: statusText }],
      structuredContent: { message: statusText, rotation: rot },
    };
  },
);

// 8. Wallpaper background audio control
server.registerTool(
  'set_audio',
  {
    title: 'Control Wallpaper Audio',
    description:
      'Enable/disable background wallpaper audio playback, mute/unmute, set volume (0–100), or specify a custom fallback/override BGM audio file (mp3/wav/ogg/flac/m4a). Automatically extracts sound from video wallpapers, project folders, or Steam scene.pkg.',
    inputSchema: {
      enabled: z.boolean().optional(),
      muted: z.boolean().optional(),
      volume: z.number().min(0).max(100).optional(),
      customAudioPath: z.string().optional().describe('Local audio file path or empty string to clear'),
      preferCustomAudio: z.boolean().optional(),
    },
  },
  async (args) => {
    let customError: string | null = null;
    stateStore.save((draft) => {
      if (args.enabled !== undefined) draft.audio.enabled = args.enabled;
      if (args.muted !== undefined) draft.audio.muted = args.muted;
      if (args.volume !== undefined) draft.audio.volume = Math.max(0, Math.min(100, Math.round(args.volume)));
      if (args.preferCustomAudio !== undefined) draft.audio.preferCustomAudio = args.preferCustomAudio;
      if (args.customAudioPath !== undefined) {
        const cleaned = args.customAudioPath.trim().replace(/^["']+|["']+$/g, '');
        if (!cleaned) {
          draft.audio.customAudioPath = null;
        } else {
          const resolved = path.resolve(cleaned);
          if (!fs.existsSync(resolved)) {
            customError = `Audio file not found: ${resolved}`;
          } else {
            draft.audio.customAudioPath = resolved;
          }
        }
      }
    });

    if (customError) {
      return {
        isError: true,
        content: [{ type: 'text', text: customError }],
      };
    }

    const sync = syncAudioPlayback();
    return {
      content: [{ type: 'text', text: sync.note }],
      structuredContent: {
        message: sync.note,
        audio: stateStore.get().audio,
        audioStatus: audioPlayer.getStatus(),
      },
    };
  },
);

// 9. Apply curated theme skin or material preset
server.registerTool(
  'apply_theme',
  {
    title: 'Apply Theme Skin & Material',
    description:
      'Apply one of the curated theme skins (crystal-glass, velvet-night, aurora-cosmos, daylight-porcelain, sakura-light, tokyo-night, catppuccin, nord, vesper, adaptive, liquid-glass), switch frosted glass material (crystal, velvet, aurora, porcelain), reset custom colors, or install the standalone curated theme pack into Antigravity Presets.',
    inputSchema: {
      themeStyle: z
        .enum([
          'adaptive',
          'liquid-glass',
          'crystal-glass',
          'velvet-night',
          'aurora-cosmos',
          'daylight-porcelain',
          'obsidian-slate',
          'warm-charcoal',
          'warm-alabaster',
          'terracotta-ceramic',
          'lilac-mint',
          'tokyo-night',
          'catppuccin',
          'nord',
          'vesper',
          'sakura-light',
        ])
        .optional(),
      mode: z.enum(['dark', 'light']).optional(),
      materialPreset: z.enum(['crystal', 'velvet', 'aurora', 'porcelain']).optional(),
      syntaxPreset: z.enum(['theme', 'neon', 'pastel', 'mono']).optional(),
      applyRecommendedOverlay: z.boolean().default(false),
      resetCustomColors: z.boolean().default(false),
      installCuratedPack: z.boolean().optional(),
    },
  },
  async (args) => {
    const st = stateStore.get();
    const skin = args.themeStyle
      ? CURATED_THEME_SKINS.find((s) => s.id === args.themeStyle)
      : undefined;
    const mode: ThemeMode = args.mode ?? skin?.modeDefault ?? st.activeMode;
    const ms = st[mode];

    if (args.themeStyle) {
      ms.themeStyle = args.themeStyle as ThemeBaseStyle;
      if (skin) {
        ms.glassOpacity = skin.recommendedGlass;
        if (args.applyRecommendedOverlay) {
          ms.chatColumnOverlay = skin.recommendedOverlay;
        }
      }
      if (args.themeStyle === 'adaptive' || args.themeStyle === 'liquid-glass') {
        ms.adaptivePalette = true;
      }
    }
    if (args.materialPreset) {
      ms.materialPreset = args.materialPreset;
      ms.glassOpacity = MATERIAL_PRESETS[args.materialPreset].glassOpacity;
    }
    if (args.syntaxPreset) {
      ms.syntaxPreset = args.syntaxPreset;
    }
    if (args.resetCustomColors) {
      ms.customColors = {};
    }

    let packMsg = '';
    if (args.installCuratedPack === true) {
      const labels = installCuratedThemePack(pluginRoot);
      st.curatedPackInstalled = true;
      packMsg = ` Installed ${labels.length} standalone presets (${labels.join(', ')}).`;
    } else if (args.installCuratedPack === false) {
      removeCuratedThemePack(pluginRoot);
      st.curatedPackInstalled = false;
      packMsg = ' Removed standalone curated theme pack.';
    }

    st.activeMode = mode;
    writeActiveThemeFiles(pluginRoot, st);
    stateStore.save();

    const label = skin ? skin.nameEn : ms.themeStyle;
    const msg = `Applied theme "${label}" (${mode} · material: ${ms.materialPreset}, glass: ${Math.round(
      ms.glassOpacity * 100,
    )}%).${packMsg} Theme hot-reloaded.`;
    return {
      content: [{ type: 'text', text: msg }],
      structuredContent: { message: msg, mode, themeStyle: ms.themeStyle },
    };
  },
);

// --- App-only tools (used exclusively by the MCP App UI) ---

const APP_ONLY_META = { ui: { visibility: ['app'] } };

server.registerTool(
  'ui_get_data',
  {
    title: 'Get Studio Data',
    inputSchema: {
      query: z.string().optional(),
      source: z.string().optional(),
      kind: z.string().optional(),
      tag: z.string().optional(),
      playlistId: z.string().optional(),
      sort: z.string().optional(),
      page: z.number().int().min(1).optional(),
      pageSize: z.number().int().min(1).max(24).optional(),
      rescan: z.boolean().optional(),
    },
    _meta: APP_ONLY_META,
  },
  async (args) => {
    const payload = buildStudioPayload({
      query: args.query,
      source: args.source,
      kind: args.kind,
      tag: args.tag,
      playlistId: args.playlistId,
      sort: args.sort,
      page: args.page ?? 1,
      pageSize: args.pageSize ?? 18,
      rescan: args.rescan,
      includeThumbnails: true,
    });
    return {
      content: [{ type: 'text', text: 'Studio data loaded.' }],
      structuredContent: payload,
    };
  },
);

server.registerTool(
  'ui_get_preview',
  {
    title: 'Get High-Res Wallpaper Preview',
    inputSchema: {
      wallpaperId: z.string(),
    },
    _meta: APP_ONLY_META,
  },
  async (args) => {
    const scan = getScan(false);
    const item = scan.wallpapers.find((w) => w.id === args.wallpaperId);
    if (!item) {
      return {
        isError: true,
        content: [{ type: 'text', text: `Wallpaper not found: ${args.wallpaperId}` }],
      };
    }

    const st = stateStore.get();
    let previewItem = item;
    let extractedFromPkg = false;
    let pkgSourceEntry: string | null = null;

    if (item.kind === 'scene' && item.hasScenePkg && st.videoOptions.extractScenePkg) {
      const extracted = extractScenePkgWallpaper(item.folderPath, pkgCacheDir, item.id);
      if (extracted && fs.existsSync(extracted.imagePath)) {
        extractedFromPkg = true;
        pkgSourceEntry = extracted.sourceEntry;
        previewItem = {
          ...item,
          mediaPath: extracted.imagePath,
          previewPath: extracted.imagePath,
        };
      }
    }

    const probe = probeMediaInfo(previewItem.mediaPath);
    const previewDataUrl = generateLargePreviewDataUrl(previewItem, thumbCacheDir);
    const workshopUrl = item.workshopId
      ? `https://steamcommunity.com/sharedfiles/filedetails/?id=${item.workshopId}`
      : null;

    return {
      content: [{ type: 'text', text: `Loaded HD preview for ${item.title}.` }],
      structuredContent: {
        id: item.id,
        title: item.title,
        source: item.source,
        kind: item.kind,
        animatedCapable: item.animatedCapable,
        hasScenePkg: Boolean(item.hasScenePkg),
        extractedFromPkg,
        pkgSourceEntry,
        tags: item.tags,
        fileSizeBytes: item.fileSizeBytes,
        mtimeMs: item.mtimeMs,
        width: probe.width ?? null,
        height: probe.height ?? null,
        durationSec: probe.durationSec ?? null,
        mediaPath: item.mediaPath,
        folderPath: item.folderPath,
        workshopId: item.workshopId ?? null,
        workshopUrl,
        isFavorite: st.favorites.includes(item.id),
        playlistIds: st.playlists
          .filter((p) => p.wallpaperIds.includes(item.id))
          .map((p) => p.id),
        previewDataUrl,
      },
    };
  },
);

server.registerTool(
  'ui_open_folder',
  {
    title: 'Open Wallpaper Folder',
    inputSchema: {
      wallpaperId: z.string().optional(),
      folderPath: z.string().optional(),
    },
    _meta: APP_ONLY_META,
  },
  async (args) => {
    try {
      if (args.wallpaperId) {
        const scan = getScan(false);
        const item = scan.wallpapers.find((w) => w.id === args.wallpaperId);
        if (!item) {
          return {
            isError: true,
            content: [{ type: 'text', text: `Wallpaper not found: ${args.wallpaperId}` }],
          };
        }
        openInFileExplorer(item.mediaPath, true);
        return {
          content: [{ type: 'text', text: `Opened folder for ${item.title}.` }],
          structuredContent: { message: `Opened folder: ${item.folderPath}` },
        };
      }
      if (args.folderPath) {
        openInFileExplorer(args.folderPath, false);
        return {
          content: [{ type: 'text', text: `Opened folder: ${args.folderPath}` }],
          structuredContent: { message: `Opened folder: ${args.folderPath}` },
        };
      }
      return {
        isError: true,
        content: [{ type: 'text', text: 'Provide wallpaperId or folderPath.' }],
      };
    } catch (err) {
      return {
        isError: true,
        content: [{ type: 'text', text: err instanceof Error ? err.message : String(err) }],
      };
    }
  },
);

server.registerTool(
  'ui_import_file',
  {
    title: 'Import Single Wallpaper File',
    inputSchema: {
      filePath: z.string().optional(),
      fileName: z.string().optional(),
      base64Data: z.string().optional(),
      applyImmediately: z.boolean().default(false),
      surface: z.enum(['home', 'chat', 'both']).default('both'),
      mode: z.enum(['dark', 'light']).default('dark'),
    },
    _meta: APP_ONLY_META,
  },
  async (args) => {
    try {
      let targetPath: string;
      if (args.filePath && args.filePath.trim()) {
        const cleaned = args.filePath.trim().replace(/^["']+|["']+$/g, '');
        targetPath = path.resolve(cleaned);
        const check = buildSingleFileItem(targetPath);
        if (!check) {
          return {
            isError: true,
            content: [{ type: 'text', text: `File not found or unsupported format: ${targetPath}` }],
          };
        }
        stateStore.save((draft) => {
          if (!draft.customFiles.includes(targetPath)) {
            draft.customFiles.unshift(targetPath);
          }
        });
      } else if (args.fileName && args.base64Data) {
        const safeBase = path
          .basename(args.fileName)
          .replace(/[^a-zA-Z0-9._\u4e00-\u9fff-]/g, '_');
        const ext = path.extname(safeBase).toLowerCase();
        if (!['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg', '.mp4', '.webm', '.mov'].includes(ext)) {
          return {
            isError: true,
            content: [{ type: 'text', text: `Unsupported file extension: ${ext || '(none)'}` }],
          };
        }
        const buf = Buffer.from(args.base64Data, 'base64');
        if (buf.length > 6 * 1024 * 1024) {
          return {
            isError: true,
            content: [{ type: 'text', text: 'Uploaded file exceeds 6 MiB. Paste its local file path instead.' }],
          };
        }
        fs.mkdirSync(importedDir, { recursive: true });
        targetPath = path.join(importedDir, safeBase);
        fs.writeFileSync(targetPath, buf);
      } else {
        return {
          isError: true,
          content: [{ type: 'text', text: 'Provide filePath or (fileName + base64Data).' }],
        };
      }

      const freshScan = getScan(true);
      const importedItem = freshScan.wallpapers.find(
        (w) => path.resolve(w.mediaPath).toLowerCase() === path.resolve(targetPath).toLowerCase(),
      );

      if (args.applyImmediately && importedItem) {
        const applied = applyWallpaperItem(importedItem, {
          surface: args.surface,
          mode: args.mode,
        });
        return {
          content: [{ type: 'text', text: applied.message }],
          structuredContent: { message: applied.message, wallpaperId: importedItem.id },
        };
      }

      const msg = `Imported "${path.basename(targetPath)}" into library.`;
      return {
        content: [{ type: 'text', text: msg }],
        structuredContent: { message: msg, wallpaperId: importedItem?.id ?? null },
      };
    } catch (err) {
      return {
        isError: true,
        content: [{ type: 'text', text: err instanceof Error ? err.message : String(err) }],
      };
    }
  },
);

server.registerTool(
  'ui_set_lang',
  {
    title: 'Set Studio UI Language',
    inputSchema: {
      language: z.enum(['auto', 'zh', 'tw', 'en', 'ja']),
    },
    _meta: APP_ONLY_META,
  },
  async (args) => {
    stateStore.save((draft) => {
      draft.language = args.language;
    });
    return {
      content: [{ type: 'text', text: `Language set to ${args.language}.` }],
      structuredContent: { language: args.language },
    };
  },
);

server.registerTool(
  'ui_install_pack',
  {
    title: 'Install or Remove Curated Theme Pack',
    inputSchema: {
      install: z.boolean(),
    },
    _meta: APP_ONLY_META,
  },
  async (args) => {
    if (args.install) {
      const labels = installCuratedThemePack(pluginRoot);
      stateStore.save((draft) => {
        draft.curatedPackInstalled = true;
      });
      const msg = `Installed ${labels.length} standalone themes into Settings → Appearance → Preset: ${labels.join(', ')}.`;
      return { content: [{ type: 'text', text: msg }], structuredContent: { message: msg, labels } };
    }
    removeCuratedThemePack(pluginRoot);
    stateStore.save((draft) => {
      draft.curatedPackInstalled = false;
    });
    const msg = 'Removed standalone curated theme pack.';
    return { content: [{ type: 'text', text: msg }], structuredContent: { message: msg } };
  },
);

server.registerTool(
  'ui_export_theme',
  {
    title: 'Export Active Theme JSON',
    inputSchema: {
      mode: z.enum(['dark', 'light']).default('dark'),
    },
    _meta: APP_ONLY_META,
  },
  async (args) => {
    const st = stateStore.get();
    const themeObj = buildThemeJson(
      pluginRoot,
      `wallpaper-engine-${args.mode}`,
      'Wallpaper Engine',
      args.mode,
      st[args.mode],
    );
    const exportBundle = {
      format: 'antigravity-wallpaper-theme/v3',
      mode: args.mode,
      themeStyle: st[args.mode].themeStyle,
      materialPreset: st[args.mode].materialPreset,
      syntaxPreset: st[args.mode].syntaxPreset,
      glassOpacity: st[args.mode].glassOpacity,
      chatColumnOverlay: st[args.mode].chatColumnOverlay,
      chatColumnOpacity: st[args.mode].chatColumnOpacity,
      customColors: st[args.mode].customColors,
      seeds: themeObj.seeds,
    };
    const jsonText = JSON.stringify(exportBundle, null, 2);
    return {
      content: [{ type: 'text', text: 'Theme JSON exported.' }],
      structuredContent: { jsonText },
    };
  },
);

server.registerTool(
  'ui_import_theme',
  {
    title: 'Import Theme JSON',
    inputSchema: {
      jsonText: z.string(),
      mode: z.enum(['dark', 'light']).optional(),
    },
    _meta: APP_ONLY_META,
  },
  async (args) => {
    try {
      const parsed = JSON.parse(args.jsonText) as {
        mode?: ThemeMode;
        themeStyle?: ThemeBaseStyle;
        materialPreset?: 'crystal' | 'velvet' | 'aurora' | 'porcelain';
        syntaxPreset?: 'theme' | 'neon' | 'pastel' | 'mono';
        glassOpacity?: number;
        chatColumnOverlay?: 'none' | 'aurora' | 'stars' | 'sakura' | 'rain' | 'snow' | 'fireflies' | 'cyber';
        chatColumnOpacity?: number;
        customColors?: Record<string, string>;
        seeds?: Record<string, string>;
      };
      const mode: ThemeMode = args.mode ?? (parsed.mode === 'light' ? 'light' : 'dark');
      const st = stateStore.get();
      const ms = st[mode];

      if (parsed.themeStyle) ms.themeStyle = parsed.themeStyle;
      if (parsed.materialPreset) ms.materialPreset = parsed.materialPreset;
      if (parsed.syntaxPreset) ms.syntaxPreset = parsed.syntaxPreset;
      if (typeof parsed.glassOpacity === 'number') {
        ms.glassOpacity = Math.max(0.35, Math.min(0.98, parsed.glassOpacity));
      }
      if (parsed.chatColumnOverlay) ms.chatColumnOverlay = parsed.chatColumnOverlay;
      if (typeof parsed.chatColumnOpacity === 'number') {
        ms.chatColumnOpacity = Math.max(0.05, Math.min(0.85, parsed.chatColumnOpacity));
      }

      const hex6 = (v?: string) => (v && /^#[0-9a-fA-F]{6}$/.test(v) ? v : undefined);
      const srcColors = parsed.customColors ?? parsed.seeds ?? {};
      ms.customColors = {
        background: hex6(srcColors.background),
        foreground: hex6(srcColors.foreground),
        primary: hex6(srcColors.primary),
        link: hex6(srcColors.link),
        codeForeground: hex6(srcColors.codeForeground),
        homeGlow: hex6(srcColors.homeGlow?.slice(0, 7)),
      };
      ms.adaptivePalette = false;

      st.activeMode = mode;
      writeActiveThemeFiles(pluginRoot, st);
      stateStore.save();

      const msg = `Imported custom theme into ${mode} mode and hot-reloaded.`;
      return { content: [{ type: 'text', text: msg }], structuredContent: { message: msg } };
    } catch (err) {
      return {
        isError: true,
        content: [{ type: 'text', text: `Invalid theme JSON: ${err instanceof Error ? err.message : String(err)}` }],
      };
    }
  },
);

server.registerTool(
  'ui_playlist_op',
  {
    title: 'Manage Playlists',
    inputSchema: {
      action: z.enum(['create', 'delete', 'rename', 'add_item', 'remove_item']),
      playlistId: z.string().optional(),
      name: z.string().optional(),
      wallpaperId: z.string().optional(),
    },
    _meta: APP_ONLY_META,
  },
  async (args) => {
    let msg = '';
    if (args.action === 'create') {
      const name = args.name?.trim().slice(0, 48);
      if (!name) {
        return { isError: true, content: [{ type: 'text', text: 'Playlist name is required.' }] };
      }
      const id = `pl-${crypto.randomBytes(4).toString('hex')}`;
      stateStore.save((draft) => {
        draft.playlists.push({
          id,
          name,
          wallpaperIds: args.wallpaperId ? [args.wallpaperId] : [],
          createdAt: new Date().toISOString(),
        });
      });
      msg = `Created playlist "${name}".`;
    } else if (args.action === 'delete') {
      stateStore.save((draft) => {
        draft.playlists = draft.playlists.filter((p) => p.id !== args.playlistId);
        if (draft.rotation.playlistId === args.playlistId) {
          draft.rotation.playlistId = 'favorites';
        }
      });
      msg = 'Playlist deleted.';
    } else if (args.action === 'rename') {
      const name = args.name?.trim().slice(0, 48);
      if (!name) {
        return { isError: true, content: [{ type: 'text', text: 'New playlist name is required.' }] };
      }
      stateStore.save((draft) => {
        const pl = draft.playlists.find((p) => p.id === args.playlistId);
        if (pl) pl.name = name;
      });
      msg = `Renamed playlist to "${name}".`;
    } else if (args.action === 'add_item' && args.playlistId && args.wallpaperId) {
      stateStore.save((draft) => {
        const pl = draft.playlists.find((p) => p.id === args.playlistId);
        if (pl && !pl.wallpaperIds.includes(args.wallpaperId!)) {
          pl.wallpaperIds.push(args.wallpaperId!);
        }
      });
      msg = 'Added wallpaper to playlist.';
    } else if (args.action === 'remove_item' && args.playlistId && args.wallpaperId) {
      stateStore.save((draft) => {
        const pl = draft.playlists.find((p) => p.id === args.playlistId);
        if (pl) {
          pl.wallpaperIds = pl.wallpaperIds.filter((id) => id !== args.wallpaperId);
        }
      });
      msg = 'Removed wallpaper from playlist.';
    } else {
      return { isError: true, content: [{ type: 'text', text: 'Invalid playlist operation.' }] };
    }

    return {
      content: [{ type: 'text', text: msg }],
      structuredContent: { message: msg, playlists: stateStore.get().playlists },
    };
  },
);

server.registerTool(
  'ui_toggle_fav',
  {
    title: 'Toggle Favorite Wallpaper',
    inputSchema: {
      wallpaperId: z.string(),
    },
    _meta: APP_ONLY_META,
  },
  async (args) => {
    let isFav = false;
    stateStore.save((draft) => {
      const idx = draft.favorites.indexOf(args.wallpaperId);
      if (idx >= 0) {
        draft.favorites.splice(idx, 1);
        isFav = false;
      } else {
        draft.favorites.push(args.wallpaperId);
        isFav = true;
      }
    });
    return {
      content: [{ type: 'text', text: isFav ? 'Added to favorites.' : 'Removed from favorites.' }],
      structuredContent: { isFavorite: isFav },
    };
  },
);

server.registerTool(
  'ui_add_folder',
  {
    title: 'Add Wallpaper Folder',
    inputSchema: {
      folderPath: z.string(),
    },
    _meta: APP_ONLY_META,
  },
  async (args) => {
    const cleaned = args.folderPath.trim().replace(/^["']+|["']+$/g, '');
    const resolved = path.resolve(cleaned);
    if (!fs.existsSync(resolved) || !fs.statSync(resolved).isDirectory()) {
      return {
        isError: true,
        content: [{ type: 'text', text: `Directory does not exist: ${resolved}` }],
      };
    }
    stateStore.save((draft) => {
      if (!draft.customFolders.includes(resolved)) {
        draft.customFolders.push(resolved);
      }
    });
    getScan(true);
    return {
      content: [{ type: 'text', text: `Added folder: ${resolved}` }],
      structuredContent: { message: `Added folder: ${resolved}` },
    };
  },
);

server.registerTool(
  'ui_rm_folder',
  {
    title: 'Remove Wallpaper Folder',
    inputSchema: {
      folderPath: z.string(),
    },
    _meta: APP_ONLY_META,
  },
  async (args) => {
    stateStore.save((draft) => {
      draft.customFolders = draft.customFolders.filter((p) => p !== args.folderPath);
    });
    getScan(true);
    return {
      content: [{ type: 'text', text: `Removed folder: ${args.folderPath}` }],
      structuredContent: { message: `Removed folder: ${args.folderPath}` },
    };
  },
);

server.registerTool(
  'ui_save_preset',
  {
    title: 'Save Named Theme Preset',
    inputSchema: {
      label: z.string().min(1),
      mode: z.enum(['dark', 'light']).default('dark'),
    },
    _meta: APP_ONLY_META,
  },
  async (args) => {
    try {
      const preset = saveNamedPreset(pluginRoot, stateStore.get(), args.label, args.mode);
      stateStore.save((draft) => {
        draft.presets.push(preset);
      });
      return {
        content: [{ type: 'text', text: `Saved preset "${preset.label}" (${preset.mode}).` }],
        structuredContent: { message: `Saved preset "${preset.label}" (${preset.mode}).`, preset },
      };
    } catch (err) {
      return {
        isError: true,
        content: [{ type: 'text', text: err instanceof Error ? err.message : String(err) }],
      };
    }
  },
);

server.registerTool(
  'ui_del_preset',
  {
    title: 'Delete Named Theme Preset',
    inputSchema: {
      presetId: z.string(),
    },
    _meta: APP_ONLY_META,
  },
  async (args) => {
    const st = stateStore.get();
    const target = st.presets.find((p) => p.id === args.presetId);
    if (!target) {
      return {
        isError: true,
        content: [{ type: 'text', text: `Preset not found: ${args.presetId}` }],
      };
    }
    deleteNamedPreset(pluginRoot, target);
    stateStore.save((draft) => {
      draft.presets = draft.presets.filter((p) => p.id !== args.presetId);
    });
    return {
      content: [{ type: 'text', text: `Deleted preset "${target.label}".` }],
      structuredContent: { message: `Deleted preset "${target.label}".` },
    };
  },
);

async function main(): Promise<void> {
  rotator.start();
  if (stateStore.get().audio.enabled && !stateStore.get().audio.muted) {
    try {
      syncAudioPlayback();
    } catch {
      // ignore startup audio errors
    }
  }
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error('[antigravity-wallpaper-engine] fatal:', err);
  process.exit(1);
});
