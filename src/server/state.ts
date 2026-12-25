import fs from 'node:fs';
import path from 'node:path';
import type {
  AppState,
  AudioConfig,
  ModeThemeState,
  RotationConfig,
  SurfaceConfig,
  SurfaceFilters,
} from './types.js';

export function defaultFilters(isChat: boolean): SurfaceFilters {
  return {
    fitMode: 'cover',
    focalX: 50,
    focalY: 50,
    blur: 0,
    brightness: isChat ? -0.05 : 0,
    saturation: 1,
    vignette: false,
  };
}

function emptySurface(defaultOpacity: number, isChat: boolean): SurfaceConfig {
  return {
    wallpaperId: null,
    wallpaperTitle: null,
    assetRelPath: null,
    opacity: defaultOpacity,
    rendering: 'auto',
    animated: true,
    filters: defaultFilters(isChat),
  };
}

function defaultModeState(isLight: boolean): ModeThemeState {
  return {
    home: emptySurface(isLight ? 0.9 : 0.94, false),
    chat: emptySurface(isLight ? 0.2 : 0.26, true),
    chatColumnOverlay: 'none',
    chatColumnOpacity: 0.24,
    themeStyle: 'adaptive',
    materialPreset: isLight ? 'porcelain' : 'velvet',
    syntaxPreset: 'theme',
    customColors: {},
    glassOpacity: isLight ? 0.9 : 0.8,
    adaptivePalette: true,
    accentHex: null,
    paletteSeedSource: null,
  };
}

function defaultRotation(): RotationConfig {
  return {
    enabled: false,
    paused: false,
    intervalMinutes: 15,
    order: 'random',
    playlistId: 'favorites',
    surface: 'both',
    mode: 'dark',
    lastRotatedAt: null,
    nextRotateAt: null,
  };
}

function defaultAudio(): AudioConfig {
  return {
    enabled: false,
    muted: false,
    volume: 45,
    customAudioPath: null,
    preferCustomAudio: false,
  };
}

export function createDefaultState(): AppState {
  return {
    language: 'auto',
    customFolders: [],
    customFiles: [],
    steamPathsOverride: [],
    favorites: [],
    playlists: [],
    rotation: defaultRotation(),
    audio: defaultAudio(),
    activeMode: 'dark',
    dark: defaultModeState(false),
    light: defaultModeState(true),
    videoOptions: {
      enableAnimated: true,
      durationSec: 5,
      fps: 12,
      maxWidth: 1280,
      quality: 74,
      startSec: 0,
      crossfadeLoop: true,
      extractScenePkg: true,
    },
    presets: [],
    curatedPackInstalled: false,
    playlistIndex: 0,
    updatedAt: new Date().toISOString(),
  };
}

function mergeSurface(base: SurfaceConfig, incoming?: Partial<SurfaceConfig>): SurfaceConfig {
  return {
    ...base,
    ...(incoming ?? {}),
    filters: {
      ...base.filters,
      ...(incoming?.filters ?? {}),
    },
  };
}

function mergeModeState(base: ModeThemeState, incoming?: Partial<ModeThemeState>): ModeThemeState {
  return {
    ...base,
    ...(incoming ?? {}),
    customColors: {
      ...base.customColors,
      ...(incoming?.customColors ?? {}),
    },
    home: mergeSurface(base.home, incoming?.home),
    chat: mergeSurface(base.chat, incoming?.chat),
  };
}

export class StateStore {
  private readonly filePath: string;
  private state: AppState;

  constructor(dataDir: string) {
    fs.mkdirSync(dataDir, { recursive: true });
    this.filePath = path.join(dataDir, 'state.json');
    this.state = this.load();
  }

  private load(): AppState {
    const defaults = createDefaultState();
    if (!fs.existsSync(this.filePath)) {
      return defaults;
    }
    try {
      const raw = JSON.parse(fs.readFileSync(this.filePath, 'utf8')) as Partial<AppState>;
      return {
        ...defaults,
        ...raw,
        language:
          raw.language === 'zh' ||
          raw.language === 'tw' ||
          raw.language === 'en' ||
          raw.language === 'ja'
            ? raw.language
            : 'auto',
        dark: mergeModeState(defaults.dark, raw.dark),
        light: mergeModeState(defaults.light, raw.light),
        rotation: {
          ...defaults.rotation,
          ...(raw.rotation ?? {}),
        },
        audio: {
          ...defaults.audio,
          ...(raw.audio ?? {}),
        },
        videoOptions: {
          ...defaults.videoOptions,
          ...(raw.videoOptions ?? {}),
        },
        customFolders: Array.isArray(raw.customFolders) ? raw.customFolders : [],
        customFiles: Array.isArray(raw.customFiles) ? raw.customFiles : [],
        steamPathsOverride: Array.isArray(raw.steamPathsOverride) ? raw.steamPathsOverride : [],
        favorites: Array.isArray(raw.favorites) ? raw.favorites : [],
        playlists: Array.isArray(raw.playlists) ? raw.playlists : [],
        presets: Array.isArray(raw.presets) ? raw.presets : [],
      };
    } catch {
      return defaults;
    }
  }

  get(): AppState {
    return this.state;
  }

  save(mutator?: (draft: AppState) => void): AppState {
    if (mutator) {
      mutator(this.state);
    }
    this.state.updatedAt = new Date().toISOString();
    const tmpPath = `${this.filePath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(this.state, null, 2), 'utf8');
    fs.renameSync(tmpPath, this.filePath);
    return this.state;
  }
}
