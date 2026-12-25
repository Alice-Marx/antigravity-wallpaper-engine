export type WallpaperSource = 'builtin' | 'steam-workshop' | 'steam-default' | 'local';
export type WallpaperKind = 'video' | 'gif' | 'image' | 'svg' | 'scene' | 'web';
export type ThemeMode = 'dark' | 'light';
export type SurfaceTarget = 'home' | 'chat' | 'both';
export type RenderingMode = 'auto' | 'pixelated';
export type UiLanguage = 'auto' | 'zh' | 'tw' | 'en' | 'ja';
export type WallpaperSort = 'default' | 'name-asc' | 'name-desc' | 'size-desc' | 'newest' | 'favorites';

export type MaterialPreset = 'crystal' | 'velvet' | 'aurora' | 'porcelain';
export type SyntaxPreset = 'theme' | 'neon' | 'pastel' | 'mono';

export type ThemeBaseStyle =
  | 'adaptive'
  | 'liquid-glass'
  | 'crystal-glass'
  | 'velvet-night'
  | 'aurora-cosmos'
  | 'daylight-porcelain'
  | 'obsidian-slate'
  | 'warm-charcoal'
  | 'warm-alabaster'
  | 'terracotta-ceramic'
  | 'lilac-mint'
  | 'tokyo-night'
  | 'catppuccin'
  | 'nord'
  | 'vesper'
  | 'sakura-light';

export interface CustomThemeColors {
  background?: string | null;
  foreground?: string | null;
  primary?: string | null;
  link?: string | null;
  codeForeground?: string | null;
  homeGlow?: string | null;
}

export type ChatColumnOverlay =
  | 'none'
  | 'aurora'
  | 'stars'
  | 'sakura'
  | 'rain'
  | 'snow'
  | 'fireflies'
  | 'cyber';

export interface WallpaperItem {
  id: string;
  title: string;
  source: WallpaperSource;
  kind: WallpaperKind;
  animatedCapable: boolean;
  hasScenePkg?: boolean;
  /** Primary file to render/convert (video, gif, image, svg, or scene preview) */
  mediaPath: string;
  /** Static fallback image path (e.g. preview.jpg) */
  previewPath: string;
  folderPath: string;
  tags: string[];
  fileSizeBytes?: number;
  mtimeMs?: number;
  workshopId?: string;
}

export type FitMode = 'cover' | 'contain-blur' | 'fit-center';

export interface SurfaceFilters {
  /** How the wallpaper is framed inside Antigravity's object-cover container */
  fitMode: FitMode;
  /** Horizontal focus anchor 0–100 (50 = center) */
  focalX: number;
  /** Vertical focus anchor 0–100 (50 = center) */
  focalY: number;
  /** Gaussian blur sigma: 0 (sharp) to 20 (strong frosted glass) */
  blur: number;
  /** Brightness adjustment: -0.45 (dimmer) to +0.25 (brighter) */
  brightness: number;
  /** Saturation multiplier: 0.2 to 1.8 (1.0 = original) */
  saturation: number;
  /** Subtle cinematic dark vignette around edges */
  vignette: boolean;
}

export interface SurfaceConfig {
  wallpaperId: string | null;
  wallpaperTitle: string | null;
  assetRelPath: string | null;
  opacity: number;
  rendering: RenderingMode;
  animated: boolean;
  filters: SurfaceFilters;
}

export interface VideoConvertOptions {
  /** User preference: convert video/GIF wallpapers to looping animated WebP */
  enableAnimated: boolean;
  durationSec: number;
  fps: number;
  maxWidth: number;
  quality: number;
  startSec: number;
  /** Blend end frames into start frames for a seamless loop */
  crossfadeLoop: boolean;
  /** Automatically unpack HD background from Steam scene.pkg when available */
  extractScenePkg: boolean;
}

export interface ModeThemeState {
  home: SurfaceConfig;
  chat: SurfaceConfig;
  chatColumnOverlay: ChatColumnOverlay;
  chatColumnOpacity: number;
  themeStyle: ThemeBaseStyle;
  materialPreset: MaterialPreset;
  syntaxPreset: SyntaxPreset;
  customColors: CustomThemeColors;
  /** Controls transparency of cards and sidebar (0.35 = ultra liquid glass, 0.98 = solid) */
  glassOpacity: number;
  adaptivePalette: boolean;
  accentHex: string | null;
  paletteSeedSource: string | null;
}

export interface Playlist {
  id: string;
  name: string;
  wallpaperIds: string[];
  createdAt: string;
}

export interface RotationConfig {
  enabled: boolean;
  paused: boolean;
  intervalMinutes: number;
  order: 'sequential' | 'random';
  /** 'all' | 'favorites' | playlist id */
  playlistId: string;
  surface: SurfaceTarget;
  mode: ThemeMode;
  lastRotatedAt: string | null;
  nextRotateAt: string | null;
}

export interface AudioConfig {
  enabled: boolean;
  muted: boolean;
  /** Playback volume 0–100 */
  volume: number;
  /** Optional custom local audio/BGM file (mp3/wav/ogg/flac/m4a) */
  customAudioPath: string | null;
  /** If true, play customAudioPath even when the wallpaper has its own sound */
  preferCustomAudio: boolean;
}

export interface SavedPreset {
  id: string;
  label: string;
  mode: ThemeMode;
  themeFile: string;
  homeWallpaperId: string | null;
  chatWallpaperId: string | null;
  createdAt: string;
}

export interface AppState {
  language: UiLanguage;
  customFolders: string[];
  customFiles: string[];
  steamPathsOverride: string[];
  favorites: string[];
  playlists: Playlist[];
  rotation: RotationConfig;
  audio: AudioConfig;
  activeMode: ThemeMode;
  dark: ModeThemeState;
  light: ModeThemeState;
  videoOptions: VideoConvertOptions;
  presets: SavedPreset[];
  curatedPackInstalled: boolean;
  playlistIndex: number;
  updatedAt: string;
}

export interface ThemeSeeds {
  background: string;
  foreground: string;
  primary: string;
  primaryForeground: string;
  codeForeground: string;
  sidebar?: string;
  card?: string;
  homeGlow?: string;
  border?: string;
  cardBorder?: string;
  link?: string;
  success?: string;
  warning?: string;
  error?: string;
  sidebarStrong?: string;
  cardStrong?: string;
  borderStrong?: string;
  cardBorderStrong?: string;
}

export interface ThemeWallpaperEntry {
  src: string;
  rendering?: RenderingMode;
  opacity?: number;
}

export interface AntigravityThemeJson {
  id: string;
  label: string;
  mode: ThemeMode;
  seeds: ThemeSeeds;
  syntax?: Record<string, string>;
  wallpapers?: {
    home?: ThemeWallpaperEntry;
    chat?: ThemeWallpaperEntry;
    chatColumn?: ThemeWallpaperEntry;
  };
}
