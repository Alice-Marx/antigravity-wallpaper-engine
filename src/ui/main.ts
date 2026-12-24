import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
} from '@modelcontextprotocol/ext-apps';

type ThemeMode = 'dark' | 'light';
type SurfaceTarget = 'home' | 'chat' | 'both';

interface StudioWallpaper {
  id: string;
  title: string;
  source: 'builtin' | 'steam-workshop' | 'steam-default' | 'local';
  kind: 'video' | 'gif' | 'image' | 'svg' | 'scene' | 'web';
  animatedCapable: boolean;
  tags: string[];
  fileSizeBytes?: number;
  isFavorite: boolean;
  thumbnailDataUrl?: string | null;
}

interface ModeState {
  home: {
    wallpaperId: string | null;
    wallpaperTitle: string | null;
    opacity: number;
    rendering: 'auto' | 'pixelated';
    animated: boolean;
  };
  chat: {
    wallpaperId: string | null;
    wallpaperTitle: string | null;
    opacity: number;
    rendering: 'auto' | 'pixelated';
    animated: boolean;
  };
  chatColumnOverlay: 'none' | 'aurora' | 'stars' | 'sakura' | 'cyber';
  chatColumnOpacity: number;
  adaptivePalette: boolean;
  accentHex: string | null;
}

interface StudioPayload {
  ffmpegAvailable: boolean;
  detectedSteamDirs: string[];
  customFolders: string[];
  totalCount: number;
  filteredCount: number;
  page: number;
  totalPages: number;
  wallpapers: StudioWallpaper[];
  state: {
    activeMode: ThemeMode;
    dark: ModeState;
    light: ModeState;
    favorites: string[];
    videoOptions: {
      durationSec: number;
      fps: number;
      maxWidth: number;
      quality: number;
      startSec: number;
    };
    presets: Array<{
      id: string;
      label: string;
      mode: ThemeMode;
      themeFile: string;
      createdAt: string;
    }>;
  };
  message?: string;
}

const app = new App({ name: 'Antigravity Wallpaper Engine', version: '1.0.0' }, {});

let currentData: StudioPayload | null = null;
let selectedMode: ThemeMode = 'dark';
let selectedSurface: SurfaceTarget = 'both';
let sourceFilter = 'all';
let kindFilter = 'all';
let searchQuery = '';
let currentPage = 1;
let busy = false;
let toastTimer: number | null = null;
let searchDebounce: number | null = null;

function $(id: string): HTMLElement {
  return document.getElementById(id)!;
}

function showToast(msg: string, duration = 3800): void {
  const el = $('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  if (toastTimer) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    el.classList.add('hidden');
  }, duration);
}

function formatBytes(bytes?: number): string {
  if (!bytes) return '';
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function sourceLabel(src: StudioWallpaper['source']): string {
  switch (src) {
    case 'steam-workshop':
      return 'Steam Workshop';
    case 'steam-default':
      return 'Steam Default';
    case 'local':
      return 'Local';
    case 'builtin':
      return 'Built-in';
  }
}

async function callTool<T = StudioPayload>(
  name: string,
  args: Record<string, unknown> = {},
): Promise<T | null> {
  try {
    const res = await app.callServerTool({ name, arguments: args });
    if (res.isError) {
      const textBlock = res.content?.find(
        (c): c is { type: 'text'; text: string } => c.type === 'text',
      );
      const errText = textBlock?.text ?? 'Operation failed.';
      showToast(errText, 5000);
      return null;
    }
    const structured = (res as { structuredContent?: T }).structuredContent;
    if (structured) return structured;
    return null;
  } catch (err) {
    showToast(err instanceof Error ? err.message : String(err), 5000);
    return null;
  }
}

async function fetchStudioData(rescan = false): Promise<void> {
  if (busy) return;
  busy = true;
  try {
    const data = await callTool<StudioPayload>('ui_get_data', {
      query: searchQuery || undefined,
      source: sourceFilter,
      kind: kindFilter,
      page: currentPage,
      pageSize: 18,
      rescan,
    });
    if (data) {
      currentData = data;
      renderAll();
    }
  } finally {
    busy = false;
  }
}

function renderActiveBar(): void {
  if (!currentData) return;
  const modeState = currentData.state[selectedMode];

  document.querySelectorAll('#mode-switch button').forEach((btn) => {
    btn.classList.toggle('active', (btn as HTMLElement).dataset.mode === selectedMode);
  });
  document.querySelectorAll('#surface-switch button').forEach((btn) => {
    btn.classList.toggle('active', (btn as HTMLElement).dataset.surface === selectedSurface);
  });

  const homeName = modeState.home.wallpaperTitle ?? 'None';
  const chatName = modeState.chat.wallpaperTitle ?? 'None';
  $('slot-summary').innerHTML =
    `Home: <strong>${escapeHtml(homeName)}</strong> (${Math.round(modeState.home.opacity * 100)}%) · ` +
    `Chat: <strong>${escapeHtml(chatName)}</strong> (${Math.round(modeState.chat.opacity * 100)}%)`;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderGrid(): void {
  if (!currentData) return;
  const grid = $('wallpaper-grid');
  const empty = $('empty-state');
  const modeState = currentData.state[selectedMode];

  const subtitle = $('status-subtitle');
  const ffBadge = currentData.ffmpegAvailable ? 'FFmpeg ready' : 'FFmpeg missing (static only)';
  subtitle.textContent = `${currentData.totalCount} wallpapers · ${currentData.detectedSteamDirs.length} Steam dir(s) · ${ffBadge}`;

  if (currentData.wallpapers.length === 0) {
    grid.innerHTML = '';
    empty.classList.remove('hidden');
  } else {
    empty.classList.add('hidden');
    grid.innerHTML = currentData.wallpapers
      .map((wp) => {
        const isHome = modeState.home.wallpaperId === wp.id;
        const isChat = modeState.chat.wallpaperId === wp.id;
        const activeBadges = [
          isHome ? '<span class="badge slot">HOME</span>' : '',
          isChat ? '<span class="badge slot">CHAT</span>' : '',
        ].join('');

        const thumbHtml = wp.thumbnailDataUrl
          ? `<img src="${wp.thumbnailDataUrl}" alt="${escapeHtml(wp.title)}" loading="lazy" />`
          : `<div class="thumb-fallback">${escapeHtml(wp.kind.toUpperCase())}</div>`;

        return `
          <article class="wp-card ${isHome || isChat ? 'is-active' : ''}" data-id="${escapeHtml(wp.id)}">
            <div class="thumb-wrap">
              ${thumbHtml}
              <div class="badges-tl">
                <span class="badge ${wp.animatedCapable ? 'animated' : ''}">${escapeHtml(wp.kind)}</span>
                ${activeBadges}
              </div>
              <button class="fav-btn ${wp.isFavorite ? 'active' : ''}" data-action="fav" title="Toggle favorite">
                ${wp.isFavorite ? '★' : '☆'}
              </button>
            </div>
            <div class="wp-body">
              <div class="wp-title" title="${escapeHtml(wp.title)}">${escapeHtml(wp.title)}</div>
              <div class="wp-meta">
                <span>${escapeHtml(sourceLabel(wp.source))}</span>
                <span>${escapeHtml(formatBytes(wp.fileSizeBytes))}</span>
              </div>
              <div class="wp-actions">
                <button class="btn btn-primary" data-action="apply-selected">Apply</button>
                <button class="btn btn-secondary" data-action="apply-home" title="Set as Home wallpaper">Home</button>
                <button class="btn btn-secondary" data-action="apply-chat" title="Set as Chat wallpaper">Chat</button>
              </div>
            </div>
          </article>
        `;
      })
      .join('');
  }

  $('page-info').textContent = `Page ${currentData.page} / ${Math.max(1, currentData.totalPages)} (${currentData.filteredCount} items)`;
  ($('btn-prev-page') as HTMLButtonElement).disabled = currentData.page <= 1;
  ($('btn-next-page') as HTMLButtonElement).disabled = currentData.page >= currentData.totalPages;
}

function renderSettings(): void {
  if (!currentData) return;
  const modeState = currentData.state[selectedMode];
  const v = currentData.state.videoOptions;

  const homePct = Math.round(modeState.home.opacity * 100);
  const chatPct = Math.round(modeState.chat.opacity * 100);
  const overlayPct = Math.round(modeState.chatColumnOpacity * 100);

  ($('home-opacity') as HTMLInputElement).value = String(homePct);
  $('home-opacity-val').textContent = `${homePct}%`;

  ($('chat-opacity') as HTMLInputElement).value = String(chatPct);
  $('chat-opacity-val').textContent = `${chatPct}%`;

  ($('rendering-select') as HTMLSelectElement).value = modeState.home.rendering;
  ($('overlay-select') as HTMLSelectElement).value = modeState.chatColumnOverlay;
  ($('overlay-opacity') as HTMLInputElement).value = String(overlayPct);
  $('overlay-opacity-val').textContent = `${overlayPct}%`;

  ($('adaptive-toggle') as HTMLInputElement).checked = modeState.adaptivePalette;
  ($('accent-color') as HTMLInputElement).value = modeState.accentHex ?? '#38bdf8';

  ($('animated-toggle') as HTMLInputElement).checked = modeState.home.animated;
  ($('video-duration') as HTMLInputElement).value = String(v.durationSec);
  $('video-duration-val').textContent = `${v.durationSec}s`;

  ($('video-fps') as HTMLInputElement).value = String(v.fps);
  $('video-fps-val').textContent = `${v.fps} fps`;

  ($('video-width') as HTMLInputElement).value = String(v.maxWidth);
  $('video-width-val').textContent = `${v.maxWidth} px`;

  ($('video-start') as HTMLInputElement).value = String(v.startSec);
  $('video-start-val').textContent = `${v.startSec}s`;

  $('ffmpeg-hint').textContent = currentData.ffmpegAvailable
    ? 'FFmpeg detected: MP4/WebM/GIF wallpapers auto-convert to looping WebP (auto-scaled under 4 MiB).'
    : 'FFmpeg not found in PATH: video/GIF conversion unavailable; static images & SVGs still work.';
}

function renderSourcesAndPresets(): void {
  if (!currentData) return;

  const steamList = $('steam-dirs-list');
  if (currentData.detectedSteamDirs.length === 0) {
    steamList.innerHTML =
      '<li class="path-item"><span class="muted">No Steam Wallpaper Engine directory auto-detected. Add one below as a custom folder.</span></li>';
  } else {
    steamList.innerHTML = currentData.detectedSteamDirs
      .map((dir) => `<li class="path-item"><span class="path-text" title="${escapeHtml(dir)}">${escapeHtml(dir)}</span></li>`)
      .join('');
  }

  const customList = $('custom-folders-list');
  if (currentData.customFolders.length === 0) {
    customList.innerHTML =
      '<li class="path-item"><span class="muted">No custom folders added yet.</span></li>';
  } else {
    customList.innerHTML = currentData.customFolders
      .map(
        (dir) => `
        <li class="path-item">
          <span class="path-text" title="${escapeHtml(dir)}">${escapeHtml(dir)}</span>
          <button class="btn btn-danger btn-sm" data-remove-folder="${escapeHtml(dir)}">Remove</button>
        </li>`,
      )
      .join('');
  }

  const presetsList = $('presets-list');
  if (currentData.state.presets.length === 0) {
    presetsList.innerHTML =
      '<li class="path-item"><span class="muted">No saved presets yet. Save your active look above.</span></li>';
  } else {
    presetsList.innerHTML = currentData.state.presets
      .map(
        (p) => `
        <li class="path-item">
          <span><strong>${escapeHtml(p.label)}</strong> <span class="muted">(${p.mode})</span></span>
          <button class="btn btn-danger btn-sm" data-delete-preset="${escapeHtml(p.id)}">Delete</button>
        </li>`,
      )
      .join('');
  }
}

function renderAll(): void {
  renderActiveBar();
  renderGrid();
  renderSettings();
  renderSourcesAndPresets();
}

async function applyWallpaperById(wallpaperId: string, surface: SurfaceTarget): Promise<void> {
  showToast('Preparing & applying wallpaper…', 15000);
  const animated = ($('animated-toggle') as HTMLInputElement).checked;
  const rendering = ($('rendering-select') as HTMLSelectElement).value as 'auto' | 'pixelated';
  const res = await callTool<{ message?: string }>('apply_wallpaper', {
    wallpaperId,
    surface,
    mode: selectedMode,
    animated,
    rendering,
  });
  if (res) {
    showToast(res.message ?? 'Wallpaper applied! Theme hot-reloaded.');
    await fetchStudioData(false);
  }
}

function bindEvents(): void {
  // Tabs
  document.querySelectorAll('.tab').forEach((tabBtn) => {
    tabBtn.addEventListener('click', () => {
      const target = (tabBtn as HTMLElement).dataset.tab!;
      document.querySelectorAll('.tab').forEach((b) => b.classList.toggle('active', b === tabBtn));
      document.querySelectorAll('.tab-panel').forEach((p) => {
        p.classList.toggle('active', p.id === `tab-${target}`);
      });
    });
  });

  // Mode & Surface switches
  $('mode-switch').addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest('button');
    if (!btn || !btn.dataset.mode) return;
    selectedMode = btn.dataset.mode as ThemeMode;
    renderAll();
  });

  $('surface-switch').addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest('button');
    if (!btn || !btn.dataset.surface) return;
    selectedSurface = btn.dataset.surface as SurfaceTarget;
    renderActiveBar();
  });

  // Search & filters
  $('search-input').addEventListener('input', (e) => {
    searchQuery = (e.target as HTMLInputElement).value.trim();
    currentPage = 1;
    if (searchDebounce) window.clearTimeout(searchDebounce);
    searchDebounce = window.setTimeout(() => void fetchStudioData(false), 240);
  });

  $('source-chips').addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest('button');
    if (!btn || !btn.dataset.source) return;
    sourceFilter = btn.dataset.source;
    currentPage = 1;
    document.querySelectorAll('#source-chips .chip').forEach((c) => c.classList.toggle('active', c === btn));
    void fetchStudioData(false);
  });

  $('kind-filter').addEventListener('change', (e) => {
    kindFilter = (e.target as HTMLSelectElement).value;
    currentPage = 1;
    void fetchStudioData(false);
  });

  // Pagination
  $('btn-prev-page').addEventListener('click', () => {
    if (currentPage > 1) {
      currentPage--;
      void fetchStudioData(false);
    }
  });
  $('btn-next-page').addEventListener('click', () => {
    if (currentData && currentPage < currentData.totalPages) {
      currentPage++;
      void fetchStudioData(false);
    }
  });

  // Grid actions
  $('wallpaper-grid').addEventListener('click', async (e) => {
    const btn = (e.target as HTMLElement).closest('button');
    const card = (e.target as HTMLElement).closest('.wp-card') as HTMLElement | null;
    if (!btn || !card) return;
    const id = card.dataset.id!;
    const action = btn.dataset.action;

    if (action === 'fav') {
      await callTool('ui_toggle_fav', { wallpaperId: id });
      await fetchStudioData(false);
    } else if (action === 'apply-selected') {
      await applyWallpaperById(id, selectedSurface);
    } else if (action === 'apply-home') {
      await applyWallpaperById(id, 'home');
    } else if (action === 'apply-chat') {
      await applyWallpaperById(id, 'chat');
    }
  });

  // Topbar actions
  $('btn-rescan').addEventListener('click', async () => {
    showToast('Rescanning Steam & local folders…');
    await fetchStudioData(true);
    showToast('Wallpaper library refreshed.');
  });

  $('btn-next').addEventListener('click', async () => {
    showToast('Switching to next wallpaper…', 12000);
    const res = await callTool<{ message?: string }>('next_wallpaper', {
      mode: selectedMode,
      surface: selectedSurface,
      random: false,
    });
    if (res) {
      showToast(res.message ?? 'Switched to next wallpaper.');
      await fetchStudioData(false);
    }
  });

  $('btn-random').addEventListener('click', async () => {
    showToast('Picking a random wallpaper…', 12000);
    const res = await callTool<{ message?: string }>('next_wallpaper', {
      mode: selectedMode,
      surface: selectedSurface,
      random: true,
    });
    if (res) {
      showToast(res.message ?? 'Switched to a random wallpaper.');
      await fetchStudioData(false);
    }
  });

  $('btn-clear').addEventListener('click', async () => {
    const res = await callTool<{ message?: string }>('clear_wallpaper', {
      mode: selectedMode,
      surface: selectedSurface,
    });
    if (res) {
      showToast(res.message ?? 'Cleared wallpaper.');
      await fetchStudioData(false);
    }
  });

  // Live range labels
  const bindRange = (inputId: string, labelId: string, suffix: string) => {
    $(inputId).addEventListener('input', (e) => {
      $(labelId).textContent = `${(e.target as HTMLInputElement).value}${suffix}`;
    });
  };
  bindRange('home-opacity', 'home-opacity-val', '%');
  bindRange('chat-opacity', 'chat-opacity-val', '%');
  bindRange('overlay-opacity', 'overlay-opacity-val', '%');
  bindRange('video-duration', 'video-duration-val', 's');
  bindRange('video-fps', 'video-fps-val', ' fps');
  bindRange('video-width', 'video-width-val', ' px');
  bindRange('video-start', 'video-start-val', 's');

  $('btn-reset-accent').addEventListener('click', async () => {
    const res = await callTool<{ message?: string }>('set_options', {
      mode: selectedMode,
      adaptivePalette: true,
      accentHex: '',
    });
    if (res) {
      showToast('Reverted to adaptive wallpaper palette.');
      await fetchStudioData(false);
    }
  });

  $('btn-save-appearance').addEventListener('click', async () => {
    const adaptive = ($('adaptive-toggle') as HTMLInputElement).checked;
    const accentHex = adaptive ? '' : ($('accent-color') as HTMLInputElement).value;
    const res = await callTool<{ message?: string }>('set_options', {
      mode: selectedMode,
      homeOpacity: Number(($('home-opacity') as HTMLInputElement).value) / 100,
      chatOpacity: Number(($('chat-opacity') as HTMLInputElement).value) / 100,
      rendering: ($('rendering-select') as HTMLSelectElement).value,
      chatColumnOverlay: ($('overlay-select') as HTMLSelectElement).value,
      chatColumnOpacity: Number(($('overlay-opacity') as HTMLInputElement).value) / 100,
      adaptivePalette: adaptive,
      accentHex,
      animated: ($('animated-toggle') as HTMLInputElement).checked,
      videoDurationSec: Number(($('video-duration') as HTMLInputElement).value),
      videoFps: Number(($('video-fps') as HTMLInputElement).value),
      videoMaxWidth: Number(($('video-width') as HTMLInputElement).value),
      videoStartSec: Number(($('video-start') as HTMLInputElement).value),
    });
    if (res) {
      showToast(res.message ?? 'Theme settings saved & hot-reloaded.');
      await fetchStudioData(false);
    }
  });

  // Folders & presets
  $('btn-add-folder').addEventListener('click', async () => {
    const input = $('folder-input') as HTMLInputElement;
    const folderPath = input.value.trim();
    if (!folderPath) return;
    const res = await callTool<{ message?: string }>('ui_add_folder', { folderPath });
    if (res) {
      input.value = '';
      showToast(res.message ?? 'Folder added.');
      await fetchStudioData(true);
    }
  });

  $('custom-folders-list').addEventListener('click', async (e) => {
    const btn = (e.target as HTMLElement).closest('button[data-remove-folder]') as HTMLElement | null;
    if (!btn) return;
    const folderPath = btn.dataset.removeFolder!;
    await callTool('ui_rm_folder', { folderPath });
    showToast('Folder removed.');
    await fetchStudioData(true);
  });

  $('btn-save-preset').addEventListener('click', async () => {
    const input = $('preset-name-input') as HTMLInputElement;
    const label = input.value.trim();
    if (!label) {
      showToast('Enter a name for the preset first.');
      return;
    }
    const res = await callTool<{ message?: string }>('ui_save_preset', {
      label,
      mode: selectedMode,
    });
    if (res) {
      input.value = '';
      showToast(res.message ?? 'Preset saved.');
      await fetchStudioData(false);
    }
  });

  $('presets-list').addEventListener('click', async (e) => {
    const btn = (e.target as HTMLElement).closest('button[data-delete-preset]') as HTMLElement | null;
    if (!btn) return;
    const presetId = btn.dataset.deletePreset!;
    await callTool('ui_del_preset', { presetId });
    showToast('Preset deleted.');
    await fetchStudioData(false);
  });
}

// Register MCP App handlers before connecting
app.ontoolresult = (result) => {
  const structured = (result as { structuredContent?: StudioPayload }).structuredContent;
  if (structured && Array.isArray(structured.wallpapers)) {
    currentData = structured;
    selectedMode = structured.state.activeMode;
    renderAll();
  }
};

app.onhostcontextchanged = (ctx) => {
  if (ctx.theme) {
    applyDocumentTheme(ctx.theme);
    if (ctx.theme === 'dark' || ctx.theme === 'light') {
      selectedMode = ctx.theme;
      if (currentData) renderAll();
    }
  }
  if (ctx.styles?.variables) {
    applyHostStyleVariables(ctx.styles.variables);
  }
};

async function init(): Promise<void> {
  bindEvents();
  await app.connect();
  const ctx = app.getHostContext();
  if (ctx?.theme) {
    applyDocumentTheme(ctx.theme);
    if (ctx.theme === 'dark' || ctx.theme === 'light') {
      selectedMode = ctx.theme;
    }
  }
  if (ctx?.styles?.variables) {
    applyHostStyleVariables(ctx.styles.variables);
  }
  if (!currentData) {
    await fetchStudioData(false);
  }
}

void init();
