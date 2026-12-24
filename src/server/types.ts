export type WallpaperSource = 'builtin' | 'steam-workshop' | 'steam-default' | 'local';
export type WallpaperKind = 'video' | 'gif' | 'image' | 'svg' | 'scene' | 'web';
export type ThemeMode = 'dark' | 'light';
export type SurfaceTarget = 'home' | 'chat' | 'both';
export type RenderingMode = 'auto' | 'pixelated';

export interface WallpaperItem {
  id: string;
  title: string;
  source: WallpaperSource;
  kind: WallpaperKind;
  animatedCapable: boolean;
  /** Primary file to render/convert (video, gif, image, svg, or scene preview) */
  mediaPath: string;
  /** Static fallback image path (e.g. preview.jpg) */
  previewPath: string;
  folderPath: string;
  tags: string[];
  fileSizeBytes?: number;
  workshopId?: string;
}

export interface SurfaceConfig {
  wallpaperId: string | null;
  wallpaperTitle: string | null;
  assetRelPath: string | null;
  opacity: number;
  rendering: RenderingMode;
  animated: boolean;
}

export interface VideoConvertOptions {
  durationSec: number;
  fps: number;
  maxWidth: number;
  quality: number;
  startSec: number;
}

export interface ModeThemeState {
  home: SurfaceConfig;
  chat: SurfaceConfig;
  chatColumnOverlay: 'none' | 'aurora' | 'stars' | 'sakura' | 'cyber';
  chatColumnOpacity: number;
  adaptivePalette: boolean;
  accentHex: string | null;
  paletteSeedSource: string | null;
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
  customFolders: string[];
  steamPathsOverride: string[];
  favorites: string[];
  activeMode: ThemeMode;
  dark: ModeThemeState;
  light: ModeThemeState;
  videoOptions: VideoConvertOptions;
  presets: SavedPreset[];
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
