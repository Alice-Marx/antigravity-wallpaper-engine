import fs from 'node:fs';
import path from 'node:path';
import { buildStyledPalette, extractDominantAccentHex } from './converter.js';
import { BUILTIN_SVG_WALLPAPERS, ensureBuiltinWallpapers } from './scanner.js';
import { defaultFilters } from './state.js';
import { CURATED_THEME_SKINS } from './theme-skins.js';
import type {
  AntigravityThemeJson,
  AppState,
  ChatColumnOverlay,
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

const OVERLAY_SVGS: Record<Exclude<ChatColumnOverlay, 'none'>, string> = {
  aurora: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000" preserveAspectRatio="none">
  <defs>
    <linearGradient id="edgeL" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#38BDF8" stop-opacity="0.38"/>
      <stop offset="100%" stop-color="#38BDF8" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="edgeR" x1="100%" y1="0%" x2="0%" y2="0%">
      <stop offset="0%" stop-color="#A855F7" stop-opacity="0.38"/>
      <stop offset="100%" stop-color="#A855F7" stop-opacity="0"/>
    </linearGradient>
    <style>
      @keyframes breathe { 0%,100% { opacity: 0.5; } 50% { opacity: 1; } }
      .b { animation: breathe 9s ease-in-out infinite; }
      @media (prefers-reduced-motion: reduce) { .b { animation: none; } }
    </style>
  </defs>
  <rect class="b" x="0" y="0" width="95" height="1000" fill="url(#edgeL)"/>
  <rect class="b" x="905" y="0" width="95" height="1000" fill="url(#edgeR)"/>
</svg>`,
  stars: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000" preserveAspectRatio="xMidYMid slice">
  <defs>
    <style>
      @keyframes tw { 0%,100% { opacity: 0.18; transform: scale(0.85); } 50% { opacity: 0.95; transform: scale(1.25); } }
      .a { animation: tw 3.8s ease-in-out infinite; transform-box: fill-box; transform-origin: center; }
      .b { animation: tw 5.6s ease-in-out infinite 1.5s; transform-box: fill-box; transform-origin: center; }
      .c { animation: tw 4.7s ease-in-out infinite 2.8s; transform-box: fill-box; transform-origin: center; }
      @media (prefers-reduced-motion: reduce) { .a,.b,.c { animation: none; } }
    </style>
  </defs>
  <g fill="#E2E8F0">
    <circle class="a" cx="30" cy="95" r="2.1"/><circle class="b" cx="56" cy="240" r="1.5"/>
    <circle class="c" cx="24" cy="410" r="1.8"/><circle class="a" cx="48" cy="610" r="1.6"/>
    <circle class="b" cx="34" cy="830" r="2.0"/><circle class="c" cx="968" cy="135" r="1.9"/>
    <circle class="a" cx="946" cy="320" r="1.5"/><circle class="b" cx="972" cy="540" r="2.1"/>
    <circle class="c" cx="952" cy="740" r="1.6"/><circle class="a" cx="964" cy="910" r="1.8"/>
  </g>
</svg>`,
  sakura: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000" preserveAspectRatio="xMidYMid slice">
  <defs>
    <style>
      @keyframes sk1 { 0% { transform: translate(0px,-30px) rotate(0deg); opacity: 0; } 12% { opacity: 0.85; } 88% { opacity: 0.8; } 100% { transform: translate(90px,1040px) rotate(260deg); opacity: 0; } }
      @keyframes sk2 { 0% { transform: translate(0px,-30px) rotate(20deg); opacity: 0; } 12% { opacity: 0.78; } 88% { opacity: 0.75; } 100% { transform: translate(-75px,1040px) rotate(-220deg); opacity: 0; } }
      .p1 { animation: sk1 13s linear infinite; }
      .p2 { animation: sk2 16s linear infinite 3s; }
      .p3 { animation: sk1 15s linear infinite 6.5s; }
      .p4 { animation: sk2 12s linear infinite 9s; }
      @media (prefers-reduced-motion: reduce) { .p1,.p2,.p3,.p4 { animation: none; } }
    </style>
  </defs>
  <g fill="#F472B6">
    <ellipse class="p1" cx="70" cy="0" rx="8" ry="4.5"/>
    <ellipse class="p2" cx="210" cy="0" rx="7" ry="4"/>
    <ellipse class="p3" cx="790" cy="0" rx="8.5" ry="4.8"/>
    <ellipse class="p4" cx="930" cy="0" rx="7.5" ry="4.2"/>
    <ellipse class="p2" cx="120" cy="0" rx="6.5" ry="3.8" style="animation-delay:5s"/>
    <ellipse class="p1" cx="870" cy="0" rx="7.2" ry="4.1" style="animation-delay:7.5s"/>
  </g>
</svg>`,
  rain: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000" preserveAspectRatio="xMidYMid slice">
  <defs>
    <style>
      @keyframes drop { 0% { transform: translate(0px,-120px); opacity: 0; } 15% { opacity: 0.65; } 85% { opacity: 0.55; } 100% { transform: translate(-80px,1100px); opacity: 0; } }
      .r1 { animation: drop 1.9s linear infinite; }
      .r2 { animation: drop 2.4s linear infinite 0.7s; }
      .r3 { animation: drop 1.7s linear infinite 1.2s; }
      .r4 { animation: drop 2.2s linear infinite 0.3s; }
      @media (prefers-reduced-motion: reduce) { .r1,.r2,.r3,.r4 { animation: none; } }
    </style>
  </defs>
  <g stroke="#7DD3FC" stroke-width="1.6" stroke-linecap="round" opacity="0.75">
    <line class="r1" x1="80" y1="0" x2="68" y2="55"/>
    <line class="r2" x1="160" y1="0" x2="148" y2="62"/>
    <line class="r3" x1="320" y1="0" x2="308" y2="48"/>
    <line class="r4" x1="690" y1="0" x2="678" y2="58"/>
    <line class="r1" x1="840" y1="0" x2="828" y2="64" style="animation-delay:0.9s"/>
    <line class="r2" x1="940" y1="0" x2="928" y2="52" style="animation-delay:1.5s"/>
    <line class="r3" x1="520" y1="0" x2="508" y2="45" style="animation-delay:0.5s"/>
  </g>
</svg>`,
  snow: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000" preserveAspectRatio="xMidYMid slice">
  <defs>
    <style>
      @keyframes sn1 { 0% { transform: translate(0px,-20px); opacity: 0; } 15% { opacity: 0.85; } 85% { opacity: 0.8; } 100% { transform: translate(45px,1030px); opacity: 0; } }
      @keyframes sn2 { 0% { transform: translate(0px,-20px); opacity: 0; } 15% { opacity: 0.75; } 85% { opacity: 0.7; } 100% { transform: translate(-40px,1030px); opacity: 0; } }
      .s1 { animation: sn1 14s linear infinite; }
      .s2 { animation: sn2 18s linear infinite 4s; }
      .s3 { animation: sn1 16s linear infinite 8s; }
      @media (prefers-reduced-motion: reduce) { .s1,.s2,.s3 { animation: none; } }
    </style>
  </defs>
  <g fill="#F8FAFC">
    <circle class="s1" cx="65" cy="0" r="3.2"/><circle class="s2" cx="185" cy="0" r="2.4"/>
    <circle class="s3" cx="350" cy="0" r="2.8"/><circle class="s1" cx="660" cy="0" r="2.5" style="animation-delay:3s"/>
    <circle class="s2" cx="810" cy="0" r="3.4" style="animation-delay:6s"/><circle class="s3" cx="935" cy="0" r="2.6" style="animation-delay:1.5s"/>
    <circle class="s1" cx="120" cy="0" r="2.0" style="animation-delay:9.5s"/><circle class="s2" cx="885" cy="0" r="2.2" style="animation-delay:11s"/>
  </g>
</svg>`,
  fireflies: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000" preserveAspectRatio="xMidYMid slice">
  <defs>
    <radialGradient id="ff" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#FEF08A" stop-opacity="1"/>
      <stop offset="50%" stop-color="#FACC15" stop-opacity="0.45"/>
      <stop offset="100%" stop-color="#FACC15" stop-opacity="0"/>
    </radialGradient>
    <style>
      @keyframes ff1 { 0%,100% { transform: translate(0px,0px) scale(0.7); opacity: 0.2; } 50% { transform: translate(28px,-42px) scale(1.3); opacity: 0.95; } }
      @keyframes ff2 { 0%,100% { transform: translate(0px,0px) scale(0.8); opacity: 0.25; } 50% { transform: translate(-32px,-36px) scale(1.25); opacity: 0.9; } }
      .f1 { animation: ff1 7.5s ease-in-out infinite; }
      .f2 { animation: ff2 9.2s ease-in-out infinite 2s; }
      .f3 { animation: ff1 8.4s ease-in-out infinite 4s; }
      @media (prefers-reduced-motion: reduce) { .f1,.f2,.f3 { animation: none; } }
    </style>
  </defs>
  <circle class="f1" cx="58" cy="240" r="14" fill="url(#ff)"/>
  <circle class="f2" cx="92" cy="640" r="12" fill="url(#ff)"/>
  <circle class="f3" cx="44" cy="840" r="10" fill="url(#ff)"/>
  <circle class="f2" cx="942" cy="280" r="15" fill="url(#ff)"/>
  <circle class="f1" cx="918" cy="590" r="11" fill="url(#ff)" style="animation-delay:3.2s"/>
  <circle class="f3" cx="956" cy="810" r="13" fill="url(#ff)" style="animation-delay:1.4s"/>
</svg>`,
  cyber: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000" preserveAspectRatio="none">
  <defs>
    <linearGradient id="cyL" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#22D3EE" stop-opacity="0.34"/>
      <stop offset="100%" stop-color="#22D3EE" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="cyR" x1="100%" y1="0%" x2="0%" y2="0%">
      <stop offset="0%" stop-color="#F43F5E" stop-opacity="0.34"/>
      <stop offset="100%" stop-color="#F43F5E" stop-opacity="0"/>
    </linearGradient>
    <style>
      @keyframes scan { 0% { transform: translateY(-20px); opacity: 0; } 20% { opacity: 0.45; } 80% { opacity: 0.45; } 100% { transform: translateY(1020px); opacity: 0; } }
      .sc { animation: scan 8s linear infinite; }
      @media (prefers-reduced-motion: reduce) { .sc { animation: none; } }
    </style>
  </defs>
  <rect x="0" y="0" width="3" height="1000" fill="#22D3EE" opacity="0.6"/>
  <rect x="997" y="0" width="3" height="1000" fill="#F43F5E" opacity="0.6"/>
  <rect x="0" y="0" width="62" height="1000" fill="url(#cyL)"/>
  <rect x="938" y="0" width="62" height="1000" fill="url(#cyR)"/>
  <rect class="sc" x="0" y="0" width="1000" height="2" fill="#22D3EE" opacity="0.4"/>
</svg>`,
};

function ensureOverlaySvg(
  pluginRoot: string,
  overlay: Exclude<ChatColumnOverlay, 'none'>,
): string {
  const dir = path.join(pluginRoot, 'assets', 'wallpapers');
  fs.mkdirSync(dir, { recursive: true });
  const filename = `overlay-${overlay}.svg`;
  const absPath = path.join(dir, filename);
  // Always refresh overlay SVG so upgrades take effect immediately
  fs.writeFileSync(absPath, OVERLAY_SVGS[overlay], 'utf8');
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

  const { seeds, syntax } = buildStyledPalette(
    modeState.themeStyle ?? 'adaptive',
    accent,
    mode,
    modeState.glassOpacity ?? 0.84,
    modeState.materialPreset,
    modeState.customColors,
    modeState.syntaxPreset,
  );
  const wallpapers: NonNullable<AntigravityThemeJson['wallpapers']> = {};

  if (modeState.home.assetRelPath) {
    const abs = path.join(pluginRoot, modeState.home.assetRelPath);
    if (fs.existsSync(abs)) {
      wallpapers.home = {
        src: modeState.home.assetRelPath.replace(/\\/g, '/'),
        rendering: modeState.home.rendering,
        opacity: clampOpacity(modeState.home.opacity, 0.94),
      };
    }
  }

  if (modeState.chat.assetRelPath) {
    const abs = path.join(pluginRoot, modeState.chat.assetRelPath);
    if (fs.existsSync(abs)) {
      wallpapers.chat = {
        src: modeState.chat.assetRelPath.replace(/\\/g, '/'),
        rendering: modeState.chat.rendering,
        opacity: clampOpacity(modeState.chat.opacity, 0.26),
      };
    }
  }

  if (modeState.chatColumnOverlay !== 'none') {
    const rel = ensureOverlaySvg(pluginRoot, modeState.chatColumnOverlay);
    wallpapers.chatColumn = {
      src: rel,
      rendering: 'auto',
      opacity: clampOpacity(modeState.chatColumnOpacity, 0.24),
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
      filters: defaultFilters(false),
    };
    state.dark.chat = {
      wallpaperId: aurora.id,
      wallpaperTitle: aurora.title,
      assetRelPath: rel,
      opacity: 0.24,
      rendering: 'auto',
      animated: true,
      filters: defaultFilters(true),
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
      filters: defaultFilters(false),
    };
    state.light.chat = {
      wallpaperId: sakura.id,
      wallpaperTitle: sakura.title,
      assetRelPath: rel,
      opacity: 0.2,
      rendering: 'auto',
      animated: true,
      filters: defaultFilters(true),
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
  const slug =
    label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 28) || 'preset';
  const id = `preset-${slug}-${Date.now().toString(36).slice(-4)}`;
  const modeState = state[mode];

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

const CURATED_PACK_DEFS: Array<{
  file: string;
  id: string;
  label: string;
  skinId: typeof CURATED_THEME_SKINS[number]['id'];
  mode: ThemeMode;
  builtinWallpaperIndex: number;
}> = [
  { file: 'curated-crystal.json', id: 'we-crystal-glass', label: 'Crystal Glass (WE)', skinId: 'crystal-glass', mode: 'dark', builtinWallpaperIndex: 1 },
  { file: 'curated-velvet.json', id: 'we-velvet-night', label: 'Velvet Night (WE)', skinId: 'velvet-night', mode: 'dark', builtinWallpaperIndex: 1 },
  { file: 'curated-aurora.json', id: 'we-aurora-cosmos', label: 'Aurora Cosmos (WE)', skinId: 'aurora-cosmos', mode: 'dark', builtinWallpaperIndex: 0 },
  { file: 'curated-obsidian.json', id: 'we-obsidian-slate', label: 'Obsidian Slate (WE)', skinId: 'obsidian-slate', mode: 'dark', builtinWallpaperIndex: 0 },
  { file: 'curated-terracotta.json', id: 'we-terracotta-ceramic', label: 'Ceramic Terracotta (WE)', skinId: 'terracotta-ceramic', mode: 'dark', builtinWallpaperIndex: 3 },
  { file: 'curated-lilac.json', id: 'we-lilac-mint', label: 'Lilac Mint (WE)', skinId: 'lilac-mint', mode: 'dark', builtinWallpaperIndex: 1 },
  { file: 'curated-daylight.json', id: 'we-daylight-porcelain', label: 'Daylight Porcelain (WE)', skinId: 'daylight-porcelain', mode: 'light', builtinWallpaperIndex: 2 },
  { file: 'curated-alabaster.json', id: 'we-warm-alabaster', label: 'Warm Alabaster (WE)', skinId: 'warm-alabaster', mode: 'light', builtinWallpaperIndex: 2 },
  { file: 'curated-sakura.json', id: 'we-sakura-washi', label: 'Sakura Washi (WE)', skinId: 'sakura-light', mode: 'light', builtinWallpaperIndex: 2 },
];

export function installCuratedThemePack(pluginRoot: string): string[] {
  ensureBuiltinWallpapers(pluginRoot);
  const themesDir = path.join(pluginRoot, 'themes');
  fs.mkdirSync(themesDir, { recursive: true });
  const installed: string[] = [];

  for (const def of CURATED_PACK_DEFS) {
    const skin = CURATED_THEME_SKINS.find((s) => s.id === def.skinId);
    if (!skin) continue;
    const wp = BUILTIN_SVG_WALLPAPERS[def.builtinWallpaperIndex];
    const rel = `assets/wallpapers/${wp.filename}`;
    const modeState: ModeThemeState = {
      home: {
        wallpaperId: wp.id,
        wallpaperTitle: wp.title,
        assetRelPath: rel,
        opacity: def.mode === 'dark' ? 0.92 : 0.88,
        rendering: 'auto',
        animated: true,
        filters: defaultFilters(false),
      },
      chat: {
        wallpaperId: wp.id,
        wallpaperTitle: wp.title,
        assetRelPath: rel,
        opacity: def.mode === 'dark' ? 0.22 : 0.18,
        rendering: 'auto',
        animated: true,
        filters: defaultFilters(true),
      },
      chatColumnOverlay: skin.recommendedOverlay,
      chatColumnOpacity: 0.24,
      themeStyle: skin.id,
      materialPreset: def.mode === 'light' ? 'porcelain' : skin.id === 'crystal-glass' ? 'crystal' : skin.id === 'aurora-cosmos' ? 'aurora' : 'velvet',
      syntaxPreset: 'theme',
      customColors: {},
      glassOpacity: skin.recommendedGlass,
      adaptivePalette: false,
      accentHex: null,
      paletteSeedSource: null,
    };

    const json = buildThemeJson(pluginRoot, def.id, def.label, def.mode, modeState);
    fs.writeFileSync(path.join(themesDir, def.file), `${JSON.stringify(json, null, 2)}\n`, 'utf8');
    installed.push(def.label);
  }

  return installed;
}

export function removeCuratedThemePack(pluginRoot: string): void {
  const themesDir = path.join(pluginRoot, 'themes');
  for (const def of CURATED_PACK_DEFS) {
    const fp = path.join(themesDir, def.file);
    if (fs.existsSync(fp)) fs.unlinkSync(fp);
  }
}
