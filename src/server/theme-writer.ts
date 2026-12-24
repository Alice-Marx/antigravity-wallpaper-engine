import fs from 'node:fs';
import path from 'node:path';
import { buildAdaptivePalette, extractDominantAccentHex } from './converter.js';
import { BUILTIN_SVG_WALLPAPERS, ensureBuiltinWallpapers } from './scanner.js';
import type {
  AntigravityThemeJson,
  AppState,
  ModeThemeState,
  SavedPreset,
  ThemeMode,
} from './types.js';

const RESERVED_LABELS = new Set([
  'default',
  'catppuccin',
  'everforest',
  'gruvbox material',
  'default light',
  'legacy light',
  'one light',
  'solarized light',
  'default dark',
  'legacy dark',
  'dracula',
  'monokai',
  'nord',
  'one dark pro',
  'solarized dark',
  'tokyo night',
  'vesper',
]);

const OVERLAY_SVGS: Record<Exclude<ModeThemeState['chatColumnOverlay'], 'none'>, string> = {
  aurora: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000" preserveAspectRatio="none">
  <defs>
    <linearGradient id="edgeL" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#38BDF8" stop-opacity="0.34"/>
      <stop offset="100%" stop-color="#38BDF8" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="edgeR" x1="100%" y1="0%" x2="0%" y2="0%">
      <stop offset="0%" stop-color="#A855F7" stop-opacity="0.34"/>
      <stop offset="100%" stop-color="#A855F7" stop-opacity="0"/>
    </linearGradient>
    <style>
      @keyframes breathe { 0%,100% { opacity: 0.55; } 50% { opacity: 1; } }
      .b { animation: breathe 10s ease-in-out infinite; }
      @media (prefers-reduced-motion: reduce) { .b { animation: none; } }
    </style>
  </defs>
  <rect class="b" x="0" y="0" width="90" height="1000" fill="url(#edgeL)"/>
  <rect class="b" x="910" y="0" width="90" height="1000" fill="url(#edgeR)"/>
</svg>`,
  stars: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000" preserveAspectRatio="xMidYMid slice">
  <defs>
    <style>
      @keyframes tw { 0%,100% { opacity: 0.2; } 50% { opacity: 0.9; } }
      .a { animation: tw 4.2s ease-in-out infinite; }
      .b { animation: tw 6.1s ease-in-out infinite 1.7s; }
      @media (prefers-reduced-motion: reduce) { .a,.b { animation: none; } }
    </style>
  </defs>
  <g fill="#E2E8F0">
    <circle class="a" cx="34" cy="110" r="1.8"/><circle class="b" cx="52" cy="290" r="1.4"/>
    <circle class="a" cx="28" cy="520" r="1.6"/><circle class="b" cx="46" cy="780" r="1.5"/>
    <circle class="b" cx="964" cy="160" r="1.7"/><circle class="a" cx="950" cy="410" r="1.4"/>
    <circle class="b" cx="972" cy="650" r="1.9"/><circle class="a" cx="954" cy="870" r="1.5"/>
  </g>
</svg>`,
  sakura: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000" preserveAspectRatio="none">
  <defs>
    <linearGradient id="pkL" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#F472B6" stop-opacity="0.28"/>
      <stop offset="100%" stop-color="#F472B6" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="pkR" x1="100%" y1="0%" x2="0%" y2="0%">
      <stop offset="0%" stop-color="#FB7185" stop-opacity="0.28"/>
      <stop offset="100%" stop-color="#FB7185" stop-opacity="0"/>
    </linearGradient>
  </defs>
  <rect x="0" y="0" width="75" height="1000" fill="url(#pkL)"/>
  <rect x="925" y="0" width="75" height="1000" fill="url(#pkR)"/>
</svg>`,
  cyber: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000" preserveAspectRatio="none">
  <defs>
    <linearGradient id="cyL" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#22D3EE" stop-opacity="0.32"/>
      <stop offset="100%" stop-color="#22D3EE" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="cyR" x1="100%" y1="0%" x2="0%" y2="0%">
      <stop offset="0%" stop-color="#F43F5E" stop-opacity="0.32"/>
      <stop offset="100%" stop-color="#F43F5E" stop-opacity="0"/>
    </linearGradient>
  </defs>
  <rect x="0" y="0" width="3" height="1000" fill="#22D3EE" opacity="0.55"/>
  <rect x="997" y="0" width="3" height="1000" fill="#F43F5E" opacity="0.55"/>
  <rect x="0" y="0" width="60" height="1000" fill="url(#cyL)"/>
  <rect x="940" y="0" width="60" height="1000" fill="url(#cyR)"/>
</svg>`,
};

function ensureOverlaySvg(
  pluginRoot: string,
  overlay: Exclude<ModeThemeState['chatColumnOverlay'], 'none'>,
): string {
  const dir = path.join(pluginRoot, 'assets', 'wallpapers');
  fs.mkdirSync(dir, { recursive: true });
  const filename = `overlay-${overlay}.svg`;
  const absPath = path.join(dir, filename);
  if (!fs.existsSync(absPath)) {
    fs.writeFileSync(absPath, OVERLAY_SVGS[overlay], 'utf8');
  }
  return `assets/wallpapers/${filename}`;
}

function clampOpacity(value: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.round(Math.max(0.05, Math.min(1, value)) * 100) / 100;
}

export function buildThemeJson(
  pluginRoot: string,
  id: string,
  label: string,
  mode: ThemeMode,
  modeState: ModeThemeState,
): AntigravityThemeJson {
  let accent = modeState.accentHex;
  if (!accent || !/^#[0-9a-fA-F]{6}$/.test(accent)) {
    if (modeState.adaptivePalette) {
      const refRel = modeState.home.assetRelPath ?? modeState.chat.assetRelPath;
      if (refRel) {
        const refAbs = path.join(pluginRoot, refRel);
        if (fs.existsSync(refAbs)) {
          accent = extractDominantAccentHex(refAbs);
        }
      }
    }
  }
  if (!accent || !/^#[0-9a-fA-F]{6}$/.test(accent)) {
    accent = mode === 'dark' ? '#38BDF8' : '#EC4899';
  }

  const { seeds, syntax } = buildAdaptivePalette(accent, mode);
  const wallpapers: NonNullable<AntigravityThemeJson['wallpapers']> = {};

  if (modeState.home.assetRelPath) {
    const abs = path.join(pluginRoot, modeState.home.assetRelPath);
    if (fs.existsSync(abs)) {
      wallpapers.home = {
        src: modeState.home.assetRelPath.replace(/\\/g, '/'),
        rendering: modeState.home.rendering,
        opacity: clampOpacity(modeState.home.opacity, 0.95),
      };
    }
  }

  if (modeState.chat.assetRelPath) {
    const abs = path.join(pluginRoot, modeState.chat.assetRelPath);
    if (fs.existsSync(abs)) {
      wallpapers.chat = {
        src: modeState.chat.assetRelPath.replace(/\\/g, '/'),
        rendering: modeState.chat.rendering,
        opacity: clampOpacity(modeState.chat.opacity, 0.28),
      };
    }
  }

  if (modeState.chatColumnOverlay !== 'none') {
    const rel = ensureOverlaySvg(pluginRoot, modeState.chatColumnOverlay);
    wallpapers.chatColumn = {
      src: rel,
      rendering: 'auto',
      opacity: clampOpacity(modeState.chatColumnOpacity, 0.22),
    };
  }

  const theme: AntigravityThemeJson = {
    id,
    label,
    mode,
    seeds,
    syntax,
  };

  if (Object.keys(wallpapers).length > 0) {
    theme.wallpapers = wallpapers;
  }

  return theme;
}

export function writeActiveThemeFiles(pluginRoot: string, state: AppState): void {
  const themesDir = path.join(pluginRoot, 'themes');
  fs.mkdirSync(themesDir, { recursive: true });

  const darkTheme = buildThemeJson(
    pluginRoot,
    'wallpaper-engine-dark',
    'Wallpaper Engine',
    'dark',
    state.dark,
  );
  const lightTheme = buildThemeJson(
    pluginRoot,
    'wallpaper-engine-light',
    'Wallpaper Engine',
    'light',
    state.light,
  );

  fs.writeFileSync(
    path.join(themesDir, 'wallpaper-engine-dark.json'),
    `${JSON.stringify(darkTheme, null, 2)}\n`,
    'utf8',
  );
  fs.writeFileSync(
    path.join(themesDir, 'wallpaper-engine-light.json'),
    `${JSON.stringify(lightTheme, null, 2)}\n`,
    'utf8',
  );
}

export function seedInitialThemesIfEmpty(pluginRoot: string, state: AppState): boolean {
  ensureBuiltinWallpapers(pluginRoot);
  let changed = false;

  if (!state.dark.home.assetRelPath && !state.dark.chat.assetRelPath) {
    const aurora = BUILTIN_SVG_WALLPAPERS[0];
    const rel = `assets/wallpapers/${aurora.filename}`;
    state.dark.home = {
      wallpaperId: aurora.id,
      wallpaperTitle: aurora.title,
      assetRelPath: rel,
      opacity: 0.94,
      rendering: 'auto',
      animated: true,
    };
    state.dark.chat = {
      wallpaperId: aurora.id,
      wallpaperTitle: aurora.title,
      assetRelPath: rel,
      opacity: 0.24,
      rendering: 'auto',
      animated: true,
    };
    state.dark.accentHex = aurora.accentHex;
    changed = true;
  }

  if (!state.light.home.assetRelPath && !state.light.chat.assetRelPath) {
    const sakura = BUILTIN_SVG_WALLPAPERS[2];
    const rel = `assets/wallpapers/${sakura.filename}`;
    state.light.home = {
      wallpaperId: sakura.id,
      wallpaperTitle: sakura.title,
      assetRelPath: rel,
      opacity: 0.9,
      rendering: 'auto',
      animated: true,
    };
    state.light.chat = {
      wallpaperId: sakura.id,
      wallpaperTitle: sakura.title,
      assetRelPath: rel,
      opacity: 0.2,
      rendering: 'auto',
      animated: true,
    };
    state.light.accentHex = sakura.accentHex;
    changed = true;
  }

  writeActiveThemeFiles(pluginRoot, state);
  return changed;
}

export function sanitizePresetLabel(rawLabel: string): string {
  const cleaned = rawLabel.trim().replace(/\s+/g, ' ').slice(0, 48) || 'Custom Wallpaper';
  if (RESERVED_LABELS.has(cleaned.toLowerCase()) || cleaned.toLowerCase() === 'wallpaper engine') {
    return `${cleaned} (WE)`;
  }
  return cleaned;
}

export function saveNamedPreset(
  pluginRoot: string,
  state: AppState,
  rawLabel: string,
  mode: ThemeMode,
): SavedPreset {
  if (state.presets.length >= 28) {
    throw new Error('Maximum of 28 saved presets reached (Antigravity supports up to 32 themes per plugin).');
  }
  const label = sanitizePresetLabel(rawLabel);
  const slug = label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 28) || 'preset';
  const id = `preset-${slug}-${Date.now().toString(36).slice(-4)}`;
  const modeState = state[mode];

  // Copy active assets to dedicated preset files so changing active slot won't overwrite preset
  const presetState: ModeThemeState = structuredClone(modeState);
  const outDir = path.join(pluginRoot, 'assets', 'wallpapers');
  fs.mkdirSync(outDir, { recursive: true });

  for (const surface of ['home', 'chat'] as const) {
    const rel = presetState[surface].assetRelPath;
    if (rel && !path.basename(rel).startsWith('builtin-')) {
      const srcAbs = path.join(pluginRoot, rel);
      if (fs.existsSync(srcAbs)) {
        const ext = path.extname(srcAbs);
        const destName = `${id}-${surface}${ext}`;
        fs.copyFileSync(srcAbs, path.join(outDir, destName));
        presetState[surface].assetRelPath = `assets/wallpapers/${destName}`;
      }
    }
  }

  const theme = buildThemeJson(pluginRoot, id, label, mode, presetState);
  const themeFile = `${id}.json`;
  const themesDir = path.join(pluginRoot, 'themes');
  fs.mkdirSync(themesDir, { recursive: true });
  fs.writeFileSync(
    path.join(themesDir, themeFile),
    `${JSON.stringify(theme, null, 2)}\n`,
    'utf8',
  );

  return {
    id,
    label,
    mode,
    themeFile,
    homeWallpaperId: modeState.home.wallpaperId,
    chatWallpaperId: modeState.chat.wallpaperId,
    createdAt: new Date().toISOString(),
  };
}

export function deleteNamedPreset(pluginRoot: string, preset: SavedPreset): void {
  const themePath = path.join(pluginRoot, 'themes', preset.themeFile);
  if (fs.existsSync(themePath)) {
    fs.unlinkSync(themePath);
  }
  const outDir = path.join(pluginRoot, 'assets', 'wallpapers');
  if (fs.existsSync(outDir)) {
    for (const f of fs.readdirSync(outDir)) {
      if (f.startsWith(`${preset.id}-`)) {
        fs.unlinkSync(path.join(outDir, f));
      }
    }
  }
}
