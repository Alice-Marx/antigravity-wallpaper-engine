import fs from 'node:fs';
import path from 'node:path';
import type { AppState, ModeThemeState, SurfaceConfig } from './types.js';

function emptySurface(defaultOpacity: number): SurfaceConfig {
  return {
    wallpaperId: null,
    wallpaperTitle: null,
    assetRelPath: null,
    opacity: defaultOpacity,
    rendering: 'auto',
    animated: true,
  };
}

function defaultModeState(): ModeThemeState {
  return {
    home: emptySurface(0.95),
    chat: emptySurface(0.28),
    chatColumnOverlay: 'none',
    chatColumnOpacity: 0.22,
    adaptivePalette: true,
    accentHex: null,
    paletteSeedSource: null,
  };
}

export function createDefaultState(): AppState {
  return {
    customFolders: [],
    steamPathsOverride: [],
    favorites: [],
    activeMode: 'dark',
    dark: defaultModeState(),
    light: {
      ...defaultModeState(),
      home: emptySurface(0.9),
      chat: emptySurface(0.2),
    },
    videoOptions: {
      durationSec: 5,
      fps: 12,
      maxWidth: 960,
      quality: 72,
      startSec: 0,
    },
    presets: [],
    playlistIndex: 0,
    updatedAt: new Date().toISOString(),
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
        dark: {
          ...defaults.dark,
          ...(raw.dark ?? {}),
          home: { ...defaults.dark.home, ...(raw.dark?.home ?? {}) },
          chat: { ...defaults.dark.chat, ...(raw.dark?.chat ?? {}) },
        },
        light: {
          ...defaults.light,
          ...(raw.light ?? {}),
          home: { ...defaults.light.home, ...(raw.light?.home ?? {}) },
          chat: { ...defaults.light.chat, ...(raw.light?.chat ?? {}) },
        },
        videoOptions: {
          ...defaults.videoOptions,
          ...(raw.videoOptions ?? {}),
        },
        customFolders: Array.isArray(raw.customFolders) ? raw.customFolders : [],
        steamPathsOverride: Array.isArray(raw.steamPathsOverride) ? raw.steamPathsOverride : [],
        favorites: Array.isArray(raw.favorites) ? raw.favorites : [],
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
