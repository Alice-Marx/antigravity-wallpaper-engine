import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import {
  extractDominantAccentHex,
  findFfmpeg,
  generateThumbnailDataUrl,
  prepareWallpaperAsset,
} from './converter.js';
import { scanAllWallpapers, type ScanResult } from './scanner.js';
import { StateStore } from './state.js';
import {
  deleteNamedPreset,
  saveNamedPreset,
  seedInitialThemesIfEmpty,
  writeActiveThemeFiles,
} from './theme-writer.js';
import type {
  SurfaceTarget,
  ThemeMode,
  WallpaperItem,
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
const stateStore = new StateStore(dataDir);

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
    cachedScan = scanAllWallpapers(pluginRoot, st.customFolders, st.steamPathsOverride);
  }
  return cachedScan;
}

function filterWallpapers(
  items: WallpaperItem[],
  favorites: string[],
  opts: {
    query?: string;
    source?: string;
    kind?: string;
  },
): WallpaperItem[] {
  const favSet = new Set(favorites);
  const q = opts.query?.trim().toLowerCase() ?? '';
  const src = (opts.source ?? 'all').toLowerCase();
  const kind = (opts.kind ?? 'all').toLowerCase();

  return items.filter((item) => {
    if (src === 'favorites' && !favSet.has(item.id)) return false;
    if (src === 'steam' && item.source !== 'steam-workshop' && item.source !== 'steam-default') return false;
    if (src === 'local' && item.source !== 'local') return false;
    if (src === 'builtin' && item.source !== 'builtin') return false;

    if (kind !== 'all' && item.kind !== kind) return false;

    if (q) {
      const hay = `${item.title} ${item.tags.join(' ')} ${item.workshopId ?? ''} ${item.source} ${item.kind}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function buildStudioPayload(opts: {
  query?: string;
  source?: string;
  kind?: string;
  page?: number;
  pageSize?: number;
  rescan?: boolean;
  includeThumbnails?: boolean;
  message?: string;
}): Record<string, unknown> {
  const scan = getScan(Boolean(opts.rescan));
  const st = stateStore.get();
  const favSet = new Set(st.favorites);
  const filtered = filterWallpapers(scan.wallpapers, st.favorites, opts);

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
    tags: item.tags,
    fileSizeBytes: item.fileSizeBytes,
    workshopId: item.workshopId,
    isFavorite: favSet.has(item.id),
    thumbnailDataUrl:
      opts.includeThumbnails !== false ? generateThumbnailDataUrl(item, thumbCacheDir) : null,
  }));

  return {
    ffmpegAvailable: Boolean(findFfmpeg()),
    detectedSteamDirs: scan.detectedSteamDirs,
    customFolders: st.customFolders,
    totalCount: scan.wallpapers.length,
    filteredCount: filtered.length,
    page,
    totalPages,
    wallpapers,
    state: {
      activeMode: st.activeMode,
      dark: st.dark,
      light: st.light,
      favorites: st.favorites,
      videoOptions: st.videoOptions,
      presets: st.presets,
    },
    ...(opts.message ? { message: opts.message } : {}),
  };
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
): { message: string; accentHex: string | null; assetRelPath: string; sizeBytes: number } {
  const st = stateStore.get();
  const modeState = st[opts.mode];
  const useAnimated = opts.animated ?? modeState.home.animated;
  const rendering = opts.rendering ?? modeState.home.rendering;

  const prepared = prepareWallpaperAsset(
    item,
    pluginRoot,
    `${opts.mode}-${opts.surface}`,
    useAnimated,
    st.videoOptions,
  );

  const applyToSlot = (slotName: 'home' | 'chat') => {
    const prev = modeState[slotName];
    modeState[slotName] = {
      wallpaperId: item.id,
      wallpaperTitle: item.title,
      assetRelPath: prepared.relPath,
      opacity:
        opts.opacity !== undefined
          ? Math.max(0.05, Math.min(1, opts.opacity))
          : prev.opacity,
      rendering,
      animated: prepared.animated,
    };
  };

  if (opts.surface === 'both' || opts.surface === 'home') {
    applyToSlot('home');
  }
  if (opts.surface === 'both' || opts.surface === 'chat') {
    applyToSlot('chat');
  }

  if (opts.adaptivePalette !== undefined) {
    modeState.adaptivePalette = opts.adaptivePalette;
  }

  if (modeState.adaptivePalette) {
    modeState.accentHex = extractDominantAccentHex(prepared.absPath);
    modeState.paletteSeedSource = item.id;
  }

  st.activeMode = opts.mode;
  writeActiveThemeFiles(pluginRoot, st);
  stateStore.save();

  const sizeLabel =
    prepared.sizeBytes >= 1024 * 1024
      ? `${(prepared.sizeBytes / 1024 / 1024).toFixed(2)} MiB`
      : `${Math.max(1, Math.round(prepared.sizeBytes / 1024))} KiB`;
  const kindLabel = prepared.animated ? 'Animated' : 'Static';
  const noteSuffix = prepared.note ? ` ${prepared.note}` : '';
  const message = `Applied "${item.title}" to ${opts.surface} (${opts.mode} mode · ${kindLabel}, ${sizeLabel}).${noteSuffix}`;

  return {
    message,
    accentHex: modeState.accentHex,
    assetRelPath: prepared.relPath,
    sizeBytes: prepared.sizeBytes,
  };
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

const server = new McpServer({
  name: 'antigravity-wallpaper-engine',
  version: '1.0.0',
});

// UI Resource for MCP App
server.registerResource(
  'wallpaper-engine-studio',
  APP_URI,
  {
    title: 'Antigravity Wallpaper Engine Studio',
    description: 'Interactive visual wallpaper browser and theme controller.',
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
      'Open the interactive Antigravity Wallpaper Engine Studio UI to browse Steam Workshop and local wallpapers, adjust opacity, convert videos to animated WebP, and apply wallpapers to Home/Chat.',
    inputSchema: {
      query: z.string().optional().describe('Optional initial search filter'),
      source: z
        .enum(['all', 'steam', 'local', 'builtin', 'favorites'])
        .optional()
        .describe('Optional source filter'),
      kind: z
        .enum(['all', 'video', 'scene', 'gif', 'image', 'svg'])
        .optional()
        .describe('Optional wallpaper media kind filter'),
      rescan: z.boolean().optional().describe('Force rescan of Steam and local folders'),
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

// 2. Model-friendly list wallpapers
server.registerTool(
  'list_wallpapers',
  {
    title: 'List Wallpapers',
    description:
      'List discovered wallpapers from Steam Wallpaper Engine Workshop (431960), custom local folders, and built-in animated SVGs.',
    inputSchema: {
      query: z.string().optional(),
      source: z.enum(['all', 'steam', 'local', 'builtin', 'favorites']).optional(),
      kind: z.enum(['all', 'video', 'scene', 'gif', 'image', 'svg']).optional(),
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
      page: args.page ?? 1,
      pageSize: args.pageSize ?? 20,
      rescan: args.rescan,
      includeThumbnails: false,
    });
    const list = (payload.wallpapers as Array<{ id: string; title: string; source: string; kind: string }>)
      .map((w) => `- [${w.id}] ${w.title} (${w.source}, ${w.kind})`)
      .join('\n');
    const summary = `Found ${payload.filteredCount} matching wallpapers (total ${payload.totalCount}, page ${payload.page}/${payload.totalPages}).\n${list}`;
    return {
      content: [{ type: 'text', text: summary }],
      structuredContent: payload,
    };
  },
);

// 3. Apply a wallpaper by ID or direct local file path
server.registerTool(
  'apply_wallpaper',
  {
    title: 'Apply Wallpaper',
    description:
      'Apply a wallpaper (by wallpaperId from list_wallpapers or by direct local filePath) to Antigravity Home, Chat, or Both surfaces. Automatically converts videos/GIFs to animated WebP under 4 MiB and updates adaptive UI colors.',
    inputSchema: {
      wallpaperId: z.string().optional().describe('Wallpaper ID from list_wallpapers'),
      filePath: z
        .string()
        .optional()
        .describe('Direct absolute path to a local image, video, GIF, or SVG file'),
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
      const resolved = path.resolve(args.filePath);
      if (!fs.existsSync(resolved)) {
        return {
          isError: true,
          content: [{ type: 'text', text: `File not found: ${resolved}` }],
        };
      }
      const ext = path.extname(resolved).toLowerCase();
      targetItem = {
        id: `direct:${path.basename(resolved)}`,
        title: path.basename(resolved, ext),
        source: 'local',
        kind: ['.mp4', '.webm', '.mov', '.mkv', '.avi'].includes(ext)
          ? 'video'
          : ext === '.gif'
            ? 'gif'
            : ext === '.svg'
              ? 'svg'
              : 'image',
        animatedCapable: ['.mp4', '.webm', '.mov', '.mkv', '.avi', '.gif', '.svg', '.webp'].includes(ext),
        mediaPath: resolved,
        previewPath: resolved,
        folderPath: path.dirname(resolved),
        tags: [],
      };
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
            text: `${result.message}\nTheme preset "Wallpaper Engine" (${args.mode}) has been hot-reloaded. Select "Wallpaper Engine" in Settings > Appearance > Preset (or click Apply on the plugin's Themes tab) if not already active.`,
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

// 4. Tune appearance, opacity, overlay, and video options
server.registerTool(
  'set_options',
  {
    title: 'Update Wallpaper Options',
    description:
      'Update Home/Chat opacity, chatColumn accent overlay, adaptive palette, accent color, rendering mode, or FFmpeg video conversion settings and hot-reload the theme.',
    inputSchema: {
      mode: z.enum(['dark', 'light']).default('dark'),
      homeOpacity: z.number().min(0.05).max(1).optional(),
      chatOpacity: z.number().min(0.05).max(1).optional(),
      rendering: z.enum(['auto', 'pixelated']).optional(),
      chatColumnOverlay: z.enum(['none', 'aurora', 'stars', 'sakura', 'cyber']).optional(),
      chatColumnOpacity: z.number().min(0.05).max(0.8).optional(),
      adaptivePalette: z.boolean().optional(),
      accentHex: z.string().optional().describe('6-digit #rrggbb hex or empty string to auto-extract'),
      animated: z.boolean().optional(),
      videoDurationSec: z.number().min(2).max(12).optional(),
      videoFps: z.number().min(6).max(24).optional(),
      videoMaxWidth: z.number().min(480).max(1600).optional(),
      videoQuality: z.number().min(35).max(90).optional(),
      videoStartSec: z.number().min(0).max(300).optional(),
    },
  },
  async (args) => {
    const st = stateStore.get();
    const modeState = st[args.mode];

    if (args.homeOpacity !== undefined) modeState.home.opacity = args.homeOpacity;
    if (args.chatOpacity !== undefined) modeState.chat.opacity = args.chatOpacity;
    if (args.rendering !== undefined) {
      modeState.home.rendering = args.rendering;
      modeState.chat.rendering = args.rendering;
    }
    if (args.animated !== undefined) {
      modeState.home.animated = args.animated;
      modeState.chat.animated = args.animated;
    }
    if (args.chatColumnOverlay !== undefined) modeState.chatColumnOverlay = args.chatColumnOverlay;
    if (args.chatColumnOpacity !== undefined) modeState.chatColumnOpacity = args.chatColumnOpacity;
    if (args.adaptivePalette !== undefined) modeState.adaptivePalette = args.adaptivePalette;
    if (args.accentHex !== undefined) {
      modeState.accentHex = /^#[0-9a-fA-F]{6}$/.test(args.accentHex) ? args.accentHex : null;
    }

    if (args.videoDurationSec !== undefined) st.videoOptions.durationSec = args.videoDurationSec;
    if (args.videoFps !== undefined) st.videoOptions.fps = args.videoFps;
    if (args.videoMaxWidth !== undefined) st.videoOptions.maxWidth = args.videoMaxWidth;
    if (args.videoQuality !== undefined) st.videoOptions.quality = args.videoQuality;
    if (args.videoStartSec !== undefined) st.videoOptions.startSec = args.videoStartSec;

    st.activeMode = args.mode;
    writeActiveThemeFiles(pluginRoot, st);
    stateStore.save();

    const msg = `Updated Wallpaper Engine options for ${args.mode} mode (Home ${Math.round(
      modeState.home.opacity * 100,
    )}%, Chat ${Math.round(modeState.chat.opacity * 100)}%, Overlay: ${
      modeState.chatColumnOverlay
    }). Theme hot-reloaded.`;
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
      'Switch to the next or a random wallpaper from Favorites (or the entire library if Favorites is empty).',
    inputSchema: {
      mode: z.enum(['dark', 'light']).default('dark'),
      surface: z.enum(['home', 'chat', 'both']).default('both'),
      random: z.boolean().default(false),
    },
  },
  async (args) => {
    const scan = getScan(false);
    const st = stateStore.get();
    const favPool = scan.wallpapers.filter((w) => st.favorites.includes(w.id));
    const pool = favPool.length > 0 ? favPool : scan.wallpapers;

    if (pool.length === 0) {
      return {
        isError: true,
        content: [{ type: 'text', text: 'No wallpapers available in the library.' }],
      };
    }

    let idx: number;
    if (args.random && pool.length > 1) {
      const currentId = st[args.mode].home.wallpaperId;
      do {
        idx = Math.floor(Math.random() * pool.length);
      } while (pool[idx].id === currentId);
    } else {
      idx = (st.playlistIndex + 1) % pool.length;
    }

    st.playlistIndex = idx;
    const picked = pool[idx];

    try {
      const result = applyWallpaperItem(picked, {
        surface: args.surface,
        mode: args.mode,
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

    const msg = `Cleared ${args.surface} wallpaper (${args.mode} mode).`;
    return {
      content: [{ type: 'text', text: msg }],
      structuredContent: { message: msg },
    };
  },
);

// --- App-only tools (used exclusively by the MCP App UI) ---

const APP_ONLY_META = { ui: { visibility: ['app'] } };

server.registerTool(
  'ui_get_data',
  {
    title: 'Get Studio Data',
    description: 'Internal UI helper to fetch paginated wallpapers with thumbnails and current state.',
    inputSchema: {
      query: z.string().optional(),
      source: z.string().optional(),
      kind: z.string().optional(),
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
    const resolved = path.resolve(args.folderPath.trim());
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
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error('[antigravity-wallpaper-engine] fatal:', err);
  process.exit(1);
});
