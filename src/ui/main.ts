import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
} from '@modelcontextprotocol/ext-apps';

type ThemeMode = 'dark' | 'light';
type SurfaceTarget = 'home' | 'chat' | 'both';
type Lang = 'zh' | 'en';

interface StudioWallpaper {
  id: string;
  title: string;
  source: 'builtin' | 'steam-workshop' | 'steam-default' | 'local';
  kind: 'video' | 'gif' | 'image' | 'svg' | 'scene' | 'web';
  animatedCapable: boolean;
  hasScenePkg?: boolean;
  tags: string[];
  fileSizeBytes?: number;
  mtimeMs?: number;
  workshopId?: string;
  folderPath?: string;
  mediaPath?: string;
  isFavorite: boolean;
  thumbnailDataUrl?: string | null;
}

interface SurfaceFilters {
  fitMode?: 'cover' | 'contain-blur' | 'fit-center';
  blur: number;
  brightness: number;
  saturation: number;
  vignette: boolean;
}

interface ModeState {
  home: {
    wallpaperId: string | null;
    wallpaperTitle: string | null;
    opacity: number;
    rendering: 'auto' | 'pixelated';
    animated: boolean;
    filters: SurfaceFilters;
  };
  chat: {
    wallpaperId: string | null;
    wallpaperTitle: string | null;
    opacity: number;
    rendering: 'auto' | 'pixelated';
    animated: boolean;
    filters: SurfaceFilters;
  };
  chatColumnOverlay: 'none' | 'aurora' | 'stars' | 'sakura' | 'rain' | 'snow' | 'fireflies' | 'cyber';
  chatColumnOpacity: number;
  themeStyle: 'adaptive' | 'liquid-glass' | 'tokyo-night' | 'catppuccin' | 'nord' | 'vesper' | 'sakura-light';
  glassOpacity: number;
  adaptivePalette: boolean;
  accentHex: string | null;
}

interface Playlist {
  id: string;
  name: string;
  wallpaperIds: string[];
  createdAt: string;
}

interface RotationConfig {
  enabled: boolean;
  paused: boolean;
  intervalMinutes: number;
  order: 'sequential' | 'random';
  playlistId: string;
  surface: SurfaceTarget;
  mode: ThemeMode;
  lastRotatedAt: string | null;
  nextRotateAt: string | null;
}

interface AudioConfig {
  enabled: boolean;
  muted: boolean;
  volume: number;
  customAudioPath: string | null;
  preferCustomAudio: boolean;
}

interface AudioStatus {
  available: boolean;
  playing: boolean;
  trackPath: string | null;
  trackLabel: string | null;
  volume: number;
}

interface StudioPayload {
  ffmpegAvailable: boolean;
  ffplayAvailable?: boolean;
  audioStatus?: AudioStatus;
  detectedSteamDirs: string[];
  customFolders: string[];
  topTags: Array<{ tag: string; count: number }>;
  totalCount: number;
  filteredCount: number;
  page: number;
  totalPages: number;
  wallpapers: StudioWallpaper[];
  state: {
    language: 'auto' | 'zh' | 'en';
    activeMode: ThemeMode;
    dark: ModeState;
    light: ModeState;
    favorites: string[];
    playlists: Playlist[];
    rotation: RotationConfig;
    audio: AudioConfig;
    videoOptions: {
      enableAnimated: boolean;
      durationSec: number;
      fps: number;
      maxWidth: number;
      quality: number;
      startSec: number;
      crossfadeLoop: boolean;
      extractScenePkg: boolean;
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

interface PreviewPayload {
  id: string;
  title: string;
  source: StudioWallpaper['source'];
  kind: StudioWallpaper['kind'];
  hasScenePkg?: boolean;
  extractedFromPkg?: boolean;
  pkgSourceEntry?: string | null;
  tags: string[];
  fileSizeBytes?: number;
  width?: number | null;
  height?: number | null;
  durationSec?: number | null;
  mediaPath: string;
  folderPath: string;
  workshopId?: string | null;
  workshopUrl?: string | null;
  isFavorite: boolean;
  playlistIds: string[];
  previewDataUrl?: string | null;
}

const I18N: Record<Lang, Record<string, string>> = {
  zh: {
    next: '下一张',
    shuffle: '随机换',
    rescan: '重新扫描',
    tabBrowse: '壁纸库',
    tabAppearance: '视觉与滤镜',
    tabPlaylists: '播放列表与轮换',
    tabLibrary: '来源、导入与预设',
    mode: '模式',
    dark: '深色',
    light: '浅色',
    applyTo: '应用到',
    both: '首页+聊天',
    home: '首页',
    chat: '聊天',
    clear: '清空',
    searchPlaceholder: '搜索壁纸名称、标签或 Workshop ID…',
    srcAll: '全部',
    srcSteam: 'Steam',
    srcLocal: '本地',
    srcBuiltin: '内置',
    srcFav: '★ 收藏',
    kindAll: '全部类型',
    kindVideo: '视频',
    kindScene: 'Scene (.pkg)',
    kindImage: '静态图',
    kindSvg: '动态 SVG',
    sortDefault: '排序：默认',
    sortNameAsc: '名称 A → Z',
    sortNameDesc: '名称 Z → A',
    sortSize: '体积最大优先',
    sortNewest: '最新修改优先',
    sortFav: '收藏置顶优先',
    plAll: '全部播放列表',
    emptyTitle: '没有找到匹配的壁纸',
    emptyHint: '请调整筛选条件，或在「来源、导入与预设」中添加文件夹或单文件。',
    prev: '上一页',
    nextPage: '下一页',
    apply: '应用',
    openFolder: '打开文件夹',
    steamPage: 'Steam 工坊 ↗',
    cardGlass: '液态玻璃质感 & 配色基底',
    themeStyle: '配色风格基底',
    styleAdaptive: '自适应（从壁纸提取）',
    styleGlass: '液态玻璃（高通透）',
    glassOpacity: '卡片与侧边栏不透明度',
    adaptiveColor: '从壁纸主色自动生成强调色',
    customAccent: '自定义强调色',
    auto: '自动',
    svgOverlay: '聊天阅读栏动态氛围前景',
    ovNone: '无',
    ovAurora: '极光边缘流光',
    ovStars: '微闪星海边框',
    ovSakura: '樱花花瓣飘落',
    ovRain: '细雨斜落',
    ovSnow: '冬日飘雪',
    ovFireflies: '暖光萤火虫',
    ovCyber: '赛博霓虹扫描线',
    overlayOpacity: '氛围层透明度',
    cardHomeFilters: '首页（Home）视觉后期',
    cardChatFilters: '聊天区（Chat）视觉后期',
    presetReadable: '一键护眼毛玻璃',
    fitMode: '画面适配比例',
    fitCover: '铺满裁剪（默认）',
    fitContainBlur: '完整画面 + 柔光模糊衬底（防裁切）',
    fitCenter: '居中缩放留边（防过度放大）',
    opacity: '背景透明度',
    blur: '毛玻璃高斯模糊',
    brightness: '暗化 / 提亮',
    saturation: '色彩饱和度',
    vignette: '电影感暗角',
    rendering: '像素渲染模式',
    renderAuto: '平滑（默认）',
    renderPixel: '像素画锐化',
    cardVideo: '视频动态 WebP & Scene 原画解包',
    extractPkg: '自动从 Steam scene.pkg 解包 4K/2K 原画',
    animatedWebp: '将视频 / GIF 转为循环动态 WebP',
    crossfadeLoop: '视频首尾无缝淡入淡出循环',
    loopDuration: '循环片段时长',
    fps: '帧率',
    maxWidth: '最大宽度',
    clipStart: '截取起始时间',
    saveAppearance: '保存设置、重新烘焙滤镜并热重载',
    cardAudio: '壁纸声音 & 自定义背景音乐',
    audioEnabled: '后台循环播放壁纸原声（切壁纸自动换音轨）',
    audioMuted: '静音',
    audioVolume: '音量',
    customAudioLabel: '自定义背景音轨 / 白噪音路径（可选，如雨声 .mp3）',
    applyAudio: '应用声音',
    preferCustomAudio: '优先使用自定义背景音（覆盖壁纸原声）',
    cardRotation: '定时自动轮换壁纸',
    rotEnabled: '开启后台定时轮换',
    rotInterval: '轮换间隔',
    rotOrder: '轮换顺序',
    rotRandom: '随机切换',
    rotSeq: '顺序循环',
    rotPool: '轮换来源列表',
    saveRotation: '保存定时计划',
    pause: '暂停',
    resume: '恢复',
    cardPlaylists: '自定义播放列表',
    playlistHint: '创建不同主题的播放列表，点击任意壁纸缩略图即可加入对应列表。',
    create: '新建',
    cardImport: '单文件快速导入',
    importHint: '粘贴任意本地图片/视频/GIF/SVG 路径（自动去除双引号），或直接拖拽文件到下方。',
    importBtn: '导入',
    importApplyNow: '导入后立即应用到当前目标',
    dropHint: '拖拽图片 / SVG / 短视频到此处（≤ 6 MiB）或点击选择文件',
    cardSteam: '自动发现的 Steam Wallpaper Engine 目录',
    steamHint: '自动读取 Windows 注册表与 libraryfolders.vdf 定位工坊 431960。',
    cardFolders: '自定义本地壁纸文件夹',
    addFolder: '添加目录',
    cardPresets: '已保存的主题预设快照',
    presetHint: '将当前壁纸、滤镜与配色保存为独立的 Antigravity 主题预设。',
    saveCurrent: '保存当前预设',
    remove: '移除',
    delete: '删除',
    browse: '浏览',
    allTags: '全部标签',
    pkgUnpackedBadge: '已从 scene.pkg 解包原画',
    addToPlaylist: '加入播放列表：',
    none: '无',
  },
  en: {
    next: 'Next',
    shuffle: 'Shuffle',
    rescan: 'Rescan',
    tabBrowse: 'Wallpapers',
    tabAppearance: 'Visuals & Filters',
    tabPlaylists: 'Playlists & Rotation',
    tabLibrary: 'Sources & Import',
    mode: 'Mode',
    dark: 'Dark',
    light: 'Light',
    applyTo: 'Apply To',
    both: 'Both',
    home: 'Home',
    chat: 'Chat',
    clear: 'Clear',
    searchPlaceholder: 'Search wallpapers, tags, workshop ID…',
    srcAll: 'All',
    srcSteam: 'Steam',
    srcLocal: 'Local',
    srcBuiltin: 'Built-in',
    srcFav: '★ Favorites',
    kindAll: 'All types',
    kindVideo: 'Video',
    kindScene: 'Scene (.pkg)',
    kindImage: 'Image',
    kindSvg: 'Animated SVG',
    sortDefault: 'Sort: Default',
    sortNameAsc: 'Name A → Z',
    sortNameDesc: 'Name Z → A',
    sortSize: 'Largest first',
    sortNewest: 'Newest modified',
    sortFav: 'Favorites first',
    plAll: 'All playlists',
    emptyTitle: 'No wallpapers matched this filter.',
    emptyHint: 'Adjust filters or add folders / files under Sources & Import.',
    prev: 'Previous',
    nextPage: 'Next',
    apply: 'Apply',
    openFolder: 'Open Folder',
    steamPage: 'Steam Workshop ↗',
    cardGlass: 'Liquid Glass & Theme Style',
    themeStyle: 'Palette Base',
    styleAdaptive: 'Adaptive (From Wallpaper)',
    styleGlass: 'Liquid Glass (Translucent)',
    glassOpacity: 'Card & Sidebar Opacity',
    adaptiveColor: 'Extract accent color from wallpaper',
    customAccent: 'Custom Accent Color',
    auto: 'Auto',
    svgOverlay: 'Animated SVG Atmosphere',
    ovNone: 'None',
    ovAurora: 'Aurora Edge Glow',
    ovStars: 'Starfield Frame',
    ovSakura: 'Falling Sakura',
    ovRain: 'Gentle Rain',
    ovSnow: 'Drifting Snow',
    ovFireflies: 'Warm Fireflies',
    ovCyber: 'Cyber Scanlines',
    overlayOpacity: 'Atmosphere Opacity',
    cardHomeFilters: 'Home Surface Filters',
    cardChatFilters: 'Chat Surface Filters',
    presetReadable: 'Readable Glass',
    fitMode: 'Framing / Scale',
    fitCover: 'Cover (Fill)',
    fitContainBlur: 'Full Frame + Soft Blur',
    fitCenter: 'Scaled Center (Anti-Zoom)',
    opacity: 'Opacity',
    blur: 'Frosted Blur',
    brightness: 'Dim / Brightness',
    saturation: 'Saturation',
    vignette: 'Cinematic Vignette',
    rendering: 'Image Rendering',
    renderAuto: 'Smooth (Auto)',
    renderPixel: 'Pixel Art (Pixelated)',
    cardVideo: 'Video WebP & Scene .pkg',
    extractPkg: 'Unpack HD textures from Scene .pkg',
    animatedWebp: 'Convert video/GIF to animated WebP',
    crossfadeLoop: 'Seamless crossfade video loop',
    loopDuration: 'Loop Duration',
    fps: 'Frame Rate',
    maxWidth: 'Max Width',
    clipStart: 'Clip Start Offset',
    saveAppearance: 'Save, Re-bake Filters & Hot-Reload',
    cardAudio: 'Wallpaper Sound & Ambient BGM',
    audioEnabled: 'Play wallpaper sound in background',
    audioMuted: 'Mute',
    audioVolume: 'Volume',
    customAudioLabel: 'Custom Fallback / Override BGM Path (mp3/wav/ogg)',
    applyAudio: 'Apply Audio',
    preferCustomAudio: 'Override wallpaper sound with custom BGM',
    cardRotation: 'Scheduled Auto-Rotation',
    rotEnabled: 'Enable scheduled rotation',
    rotInterval: 'Interval',
    rotOrder: 'Order',
    rotRandom: 'Random Shuffle',
    rotSeq: 'Sequential',
    rotPool: 'Playlist Source',
    saveRotation: 'Save Schedule',
    pause: 'Pause',
    resume: 'Resume',
    cardPlaylists: 'Custom Playlists',
    playlistHint: 'Create themed playlists, then add wallpapers from any preview modal.',
    create: 'Create',
    cardImport: 'Quick Single-File Import',
    importHint: 'Paste any local image/video/GIF/SVG path (quotes auto-stripped) or drop a file below.',
    importBtn: 'Import',
    importApplyNow: 'Apply immediately after import',
    dropHint: 'Drop image / SVG / short clip here (≤ 6 MiB) or click to pick',
    cardSteam: 'Detected Steam Wallpaper Engine Paths',
    steamHint: 'Auto-scans Windows registry & libraryfolders.vdf for Workshop ID 431960.',
    cardFolders: 'Custom Local Wallpaper Folders',
    addFolder: 'Add Folder',
    cardPresets: 'Saved Theme Presets',
    presetHint: 'Snapshot your active wallpaper, filters & palette as an independent Antigravity theme preset.',
    saveCurrent: 'Save Current',
    remove: 'Remove',
    delete: 'Delete',
    browse: 'Browse',
    allTags: 'All Tags',
    pkgUnpackedBadge: 'Unpacked HD from scene.pkg',
    addToPlaylist: 'Playlists:',
    none: 'None',
  },
};

const app = new App({ name: 'Antigravity Wallpaper Engine', version: '2.0.0' }, {});

let currentData: StudioPayload | null = null;
let currentPreview: PreviewPayload | null = null;
let selectedMode: ThemeMode = 'dark';
let selectedSurface: SurfaceTarget = 'both';
let sourceFilter = 'all';
let kindFilter = 'all';
let tagFilter = 'all';
let sortOrder = 'default';
let playlistFilter = 'all';
let searchQuery = '';
let currentPage = 1;
let uiLang: Lang = 'zh';
let hostLocale = 'en';
let busy = false;
let toastTimer: number | null = null;
let searchDebounce: number | null = null;

function $(id: string): HTMLElement {
  return document.getElementById(id)!;
}

function t(key: string): string {
  return I18N[uiLang][key] ?? I18N.en[key] ?? key;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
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
  if (uiLang === 'zh') {
    switch (src) {
      case 'steam-workshop': return 'Steam 工坊';
      case 'steam-default': return 'Steam 内置';
      case 'local': return '本地文件';
      case 'builtin': return '插件内置';
    }
  }
  switch (src) {
    case 'steam-workshop': return 'Steam Workshop';
    case 'steam-default': return 'Steam Default';
    case 'local': return 'Local';
    case 'builtin': return 'Built-in';
  }
}

function applyI18n(): void {
  document.querySelectorAll<HTMLElement>('[data-i18n]').forEach((el) => {
    const key = el.dataset.i18n!;
    el.textContent = t(key);
  });
  ($('search-input') as HTMLInputElement).placeholder = t('searchPlaceholder');
  $('btn-lang').textContent = uiLang === 'zh' ? 'EN' : '中文';
}

function syncLanguageFromState(): void {
  const pref = currentData?.state.language ?? 'auto';
  if (pref === 'zh' || pref === 'en') {
    uiLang = pref;
  } else {
    uiLang = hostLocale.toLowerCase().includes('zh') || navigator.language.toLowerCase().includes('zh') ? 'zh' : 'en';
  }
  applyI18n();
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
      showToast(textBlock?.text ?? 'Operation failed.', 5000);
      return null;
    }
    const structured = (res as { structuredContent?: T }).structuredContent;
    return structured ?? null;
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
      tag: tagFilter,
      playlistId: playlistFilter,
      sort: sortOrder,
      page: currentPage,
      pageSize: 18,
      rescan,
    });
    if (data) {
      currentData = data;
      syncLanguageFromState();
      renderAll();
    }
  } finally {
    busy = false;
  }
}

function renderCountdown(): void {
  const pill = $('rotation-pill');
  const hint = $('rot-status-hint');
  if (!currentData) return;
  const rot = currentData.state.rotation;

  if (!rot.enabled) {
    pill.classList.add('hidden');
    hint.textContent = uiLang === 'zh' ? '定时轮换未开启。' : 'Auto-rotation is off.';
    return;
  }
  if (rot.paused) {
    pill.classList.remove('hidden');
    pill.textContent = uiLang === 'zh' ? '⏸ 轮换已暂停' : '⏸ Paused';
    hint.textContent = uiLang === 'zh' ? '定时轮换已暂停，点击恢复继续。' : 'Auto-rotation paused.';
    return;
  }
  pill.classList.remove('hidden');
  if (rot.nextRotateAt) {
    const diffSec = Math.max(0, Math.round((new Date(rot.nextRotateAt).getTime() - Date.now()) / 1000));
    const m = Math.floor(diffSec / 60);
    const s = diffSec % 60;
    const clock = `${m}:${String(s).padStart(2, '0')}`;
    pill.textContent = `⏱ ${clock}`;
    hint.textContent =
      uiLang === 'zh'
        ? `每 ${rot.intervalMinutes} 分钟自动切换 · 距离下次切换还有 ${clock}`
        : `Every ${rot.intervalMinutes} min · Next swap in ${clock}`;
  } else {
    pill.textContent = `⏱ ${rot.intervalMinutes}m`;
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

  const homeName = modeState.home.wallpaperTitle ?? t('none');
  const chatName = modeState.chat.wallpaperTitle ?? t('none');
  $('slot-summary').innerHTML =
    `${escapeHtml(t('home'))}: <strong>${escapeHtml(homeName)}</strong> (${Math.round(modeState.home.opacity * 100)}%) · ` +
    `${escapeHtml(t('chat'))}: <strong>${escapeHtml(chatName)}</strong> (${Math.round(modeState.chat.opacity * 100)}%)`;

  // Mini audio control bar
  const audio = currentData.state.audio;
  const st = currentData.audioStatus;
  const mini = $('audio-mini');
  const btn = $('btn-audio-toggle');
  const volInput = $('audio-vol-mini') as HTMLInputElement;
  const label = $('audio-track-label');

  volInput.value = String(audio?.volume ?? 45);
  const isOn = Boolean(audio?.enabled && !audio?.muted);
  const isPlaying = Boolean(st?.playing);
  mini.classList.toggle('is-playing', isPlaying);
  btn.textContent = isOn ? (audio.volume > 50 ? '🔊' : '🔉') : '🔇';
  if (isPlaying && st?.trackLabel) {
    label.textContent = `♪ ${st.trackLabel}`;
    label.title = st.trackLabel;
  } else if (isOn) {
    label.textContent = uiLang === 'zh' ? '当前无音轨' : 'No audio';
    label.title = label.textContent;
  } else {
    label.textContent = uiLang === 'zh' ? '声音关' : 'Muted';
    label.title = label.textContent;
  }
}

function renderTagBarAndPlaylistFilter(): void {
  if (!currentData) return;
  const tagBar = $('tag-bar');
  const tags = currentData.topTags ?? [];
  if (tags.length === 0) {
    tagBar.classList.add('hidden');
  } else {
    tagBar.classList.remove('hidden');
    const allChip = `<button class="tag-chip ${tagFilter === 'all' ? 'active' : ''}" data-tag="all">${escapeHtml(t('allTags'))}</button>`;
    const rest = tags
      .slice(0, 16)
      .map(
        (tg) =>
          `<button class="tag-chip ${tagFilter.toLowerCase() === tg.tag.toLowerCase() ? 'active' : ''}" data-tag="${escapeHtml(tg.tag)}">${escapeHtml(tg.tag)} (${tg.count})</button>`,
      )
      .join('');
    tagBar.innerHTML = allChip + rest;
  }

  // Playlist filter dropdown
  const plFilter = $('playlist-filter') as HTMLSelectElement;
  const prevVal = playlistFilter;
  plFilter.innerHTML =
    `<option value="all">${escapeHtml(t('plAll'))}</option>` +
    `<option value="favorites">${escapeHtml(t('srcFav'))} (${currentData.state.favorites.length})</option>` +
    currentData.state.playlists
      .map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)} (${p.wallpaperIds.length})</option>`)
      .join('');
  plFilter.value = prevVal;
}

function renderGrid(): void {
  if (!currentData) return;
  const grid = $('wallpaper-grid');
  const empty = $('empty-state');
  const modeState = currentData.state[selectedMode];

  const ffBadge = currentData.ffmpegAvailable
    ? uiLang === 'zh' ? 'FFmpeg 就绪' : 'FFmpeg ready'
    : uiLang === 'zh' ? '未检测到 FFmpeg' : 'FFmpeg missing';
  $('status-subtitle').textContent =
    uiLang === 'zh'
      ? `共 ${currentData.totalCount} 张壁纸 · ${currentData.detectedSteamDirs.length} 个 Steam 目录 · ${ffBadge}`
      : `${currentData.totalCount} wallpapers · ${currentData.detectedSteamDirs.length} Steam dir(s) · ${ffBadge}`;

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
        const pkgBadge = wp.hasScenePkg ? '<span class="badge pkg">PKG HD</span>' : '';

        const thumbHtml = wp.thumbnailDataUrl
          ? `<img src="${wp.thumbnailDataUrl}" alt="${escapeHtml(wp.title)}" loading="lazy" />`
          : `<div class="thumb-fallback">${escapeHtml(wp.kind.toUpperCase())}</div>`;

        return `
          <article class="wp-card ${isHome || isChat ? 'is-active' : ''}" data-id="${escapeHtml(wp.id)}">
            <div class="thumb-wrap" data-action="preview" title="${uiLang === 'zh' ? '点击查看大图预览' : 'Click for HD preview'}">
              ${thumbHtml}
              <div class="badges-tl">
                <span class="badge ${wp.animatedCapable ? 'animated' : ''}">${escapeHtml(wp.kind)}</span>
                ${pkgBadge}
                ${activeBadges}
              </div>
              <div class="card-tools-tr">
                <button class="icon-btn" data-action="folder" title="${escapeHtml(t('openFolder'))}">📂</button>
                <button class="icon-btn ${wp.isFavorite ? 'fav-active' : ''}" data-action="fav" title="★">
                  ${wp.isFavorite ? '★' : '☆'}
                </button>
              </div>
            </div>
            <div class="wp-body">
              <div class="wp-title" title="${escapeHtml(wp.title)}">${escapeHtml(wp.title)}</div>
              <div class="wp-meta">
                <span>${escapeHtml(sourceLabel(wp.source))}</span>
                <span>${escapeHtml(formatBytes(wp.fileSizeBytes))}</span>
              </div>
              <div class="wp-actions">
                <button class="btn btn-primary" data-action="apply-selected">${escapeHtml(t('apply'))}</button>
                <button class="btn btn-secondary" data-action="apply-home">${escapeHtml(t('home'))}</button>
                <button class="btn btn-secondary" data-action="apply-chat">${escapeHtml(t('chat'))}</button>
              </div>
            </div>
          </article>
        `;
      })
      .join('');
  }

  $('page-info').textContent =
    uiLang === 'zh'
      ? `第 ${currentData.page} / ${Math.max(1, currentData.totalPages)} 页（匹配 ${currentData.filteredCount} 张）`
      : `Page ${currentData.page} / ${Math.max(1, currentData.totalPages)} (${currentData.filteredCount} items)`;
  ($('btn-prev-page') as HTMLButtonElement).disabled = currentData.page <= 1;
  ($('btn-next-page') as HTMLButtonElement).disabled = currentData.page >= currentData.totalPages;
}

function renderSettings(): void {
  if (!currentData) return;
  const ms = currentData.state[selectedMode];
  const v = currentData.state.videoOptions;

  ($('theme-style-select') as HTMLSelectElement).value = ms.themeStyle ?? 'adaptive';
  const glassPct = Math.round((ms.glassOpacity ?? 0.84) * 100);
  ($('glass-opacity') as HTMLInputElement).value = String(glassPct);
  $('glass-opacity-val').textContent = `${glassPct}%`;

  ($('adaptive-toggle') as HTMLInputElement).checked = ms.adaptivePalette;
  ($('accent-color') as HTMLInputElement).value = ms.accentHex ?? '#38bdf8';

  ($('overlay-select') as HTMLSelectElement).value = ms.chatColumnOverlay;
  const ovPct = Math.round(ms.chatColumnOpacity * 100);
  ($('overlay-opacity') as HTMLInputElement).value = String(ovPct);
  $('overlay-opacity-val').textContent = `${ovPct}%`;

  // Home filters
  ($('home-fit') as HTMLSelectElement).value = ms.home.filters?.fitMode ?? 'cover';
  const homePct = Math.round(ms.home.opacity * 100);
  ($('home-opacity') as HTMLInputElement).value = String(homePct);
  $('home-opacity-val').textContent = `${homePct}%`;
  ($('home-blur') as HTMLInputElement).value = String(ms.home.filters?.blur ?? 0);
  $('home-blur-val').textContent = String(ms.home.filters?.blur ?? 0);
  const hb = Math.round((ms.home.filters?.brightness ?? 0) * 100);
  ($('home-bright') as HTMLInputElement).value = String(hb);
  $('home-bright-val').textContent = `${hb}%`;
  const hs = Math.round((ms.home.filters?.saturation ?? 1) * 100);
  ($('home-sat') as HTMLInputElement).value = String(hs);
  $('home-sat-val').textContent = `${hs}%`;
  ($('home-vignette') as HTMLInputElement).checked = Boolean(ms.home.filters?.vignette);
  ($('rendering-select') as HTMLSelectElement).value = ms.home.rendering;

  // Chat filters
  ($('chat-fit') as HTMLSelectElement).value = ms.chat.filters?.fitMode ?? 'cover';
  const chatPct = Math.round(ms.chat.opacity * 100);
  ($('chat-opacity') as HTMLInputElement).value = String(chatPct);
  $('chat-opacity-val').textContent = `${chatPct}%`;
  ($('chat-blur') as HTMLInputElement).value = String(ms.chat.filters?.blur ?? 0);
  $('chat-blur-val').textContent = String(ms.chat.filters?.blur ?? 0);
  const cb = Math.round((ms.chat.filters?.brightness ?? -0.05) * 100);
  ($('chat-bright') as HTMLInputElement).value = String(cb);
  $('chat-bright-val').textContent = `${cb}%`;
  const cs = Math.round((ms.chat.filters?.saturation ?? 1) * 100);
  ($('chat-sat') as HTMLInputElement).value = String(cs);
  $('chat-sat-val').textContent = `${cs}%`;
  ($('chat-vignette') as HTMLInputElement).checked = Boolean(ms.chat.filters?.vignette);

  // Video & pkg
  ($('pkg-toggle') as HTMLInputElement).checked = v.extractScenePkg !== false;
  ($('animated-toggle') as HTMLInputElement).checked = v.enableAnimated !== false;
  ($('crossfade-toggle') as HTMLInputElement).checked = v.crossfadeLoop !== false;
  ($('video-duration') as HTMLInputElement).value = String(v.durationSec);
  $('video-duration-val').textContent = `${v.durationSec}s`;
  ($('video-fps') as HTMLInputElement).value = String(v.fps);
  $('video-fps-val').textContent = `${v.fps} fps`;
  ($('video-width') as HTMLInputElement).value = String(v.maxWidth);
  $('video-width-val').textContent = `${v.maxWidth} px`;
  ($('video-start') as HTMLInputElement).value = String(v.startSec);
  $('video-start-val').textContent = `${v.startSec}s`;

  $('ffmpeg-hint').textContent = currentData.ffmpegAvailable
    ? uiLang === 'zh'
      ? 'FFmpeg 已就绪：支持视频/GIF 动态 WebP、无缝循环、毛玻璃模糊与 scene.pkg 纹理转换。'
      : 'FFmpeg ready: supports animated WebP, crossfade loops, blur/color filters & scene.pkg.'
    : uiLang === 'zh'
      ? '未检测到 FFmpeg：静态图片与内置动态 SVG 仍可正常使用。'
      : 'FFmpeg not found: static images & built-in SVGs still work.';

  // Audio card
  const audio = currentData.state.audio;
  if (audio) {
    ($('audio-enabled-toggle') as HTMLInputElement).checked = audio.enabled;
    ($('audio-muted-toggle') as HTMLInputElement).checked = audio.muted;
    ($('audio-vol') as HTMLInputElement).value = String(audio.volume);
    $('audio-vol-val').textContent = `${audio.volume}%`;
    ($('custom-audio-input') as HTMLInputElement).value = audio.customAudioPath ?? '';
    ($('prefer-custom-audio') as HTMLInputElement).checked = audio.preferCustomAudio;
  }
  const ffplayOk = currentData.ffplayAvailable !== false;
  $('audio-status-hint').textContent = !ffplayOk
    ? uiLang === 'zh'
      ? '未检测到 ffplay：请安装完整版 FFmpeg（含 ffplay）以启用壁纸声音。'
      : 'ffplay not found: install full FFmpeg (including ffplay) for audio playback.'
    : currentData.audioStatus?.playing && currentData.audioStatus.trackLabel
      ? uiLang === 'zh'
        ? `正在后台循环播放：${currentData.audioStatus.trackLabel}（关闭面板后仍继续播放）`
        : `Playing in background: ${currentData.audioStatus.trackLabel} (continues after closing panel)`
      : uiLang === 'zh'
        ? '支持自动提取视频原声、Web 目录音效和 Steam scene.pkg 内嵌 BGM；关闭面板后仍后台播放。'
        : 'Plays video audio, folder sounds & Steam scene.pkg BGM in background even after closing this panel.';
}

function renderPlaylistsAndRotation(): void {
  if (!currentData) return;
  const rot = currentData.state.rotation;

  ($('rot-enabled') as HTMLInputElement).checked = rot.enabled;
  ($('rot-interval') as HTMLSelectElement).value = String(rot.intervalMinutes);
  ($('rot-order') as HTMLSelectElement).value = rot.order;
  ($('rot-surface') as HTMLSelectElement).value = rot.surface;
  $('btn-pause-rotation').textContent = rot.paused ? t('resume') : t('pause');
  ($('btn-pause-rotation') as HTMLButtonElement).disabled = !rot.enabled;

  const rotPl = $('rot-playlist') as HTMLSelectElement;
  rotPl.innerHTML =
    `<option value="all">${escapeHtml(t('srcAll'))}</option>` +
    `<option value="favorites">${escapeHtml(t('srcFav'))} (${currentData.state.favorites.length})</option>` +
    currentData.state.playlists
      .map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)} (${p.wallpaperIds.length})</option>`)
      .join('');
  rotPl.value = rot.playlistId;

  const list = $('playlists-list');
  if (currentData.state.playlists.length === 0) {
    list.innerHTML = `<li class="path-item"><span class="muted">${uiLang === 'zh' ? '尚未创建播放列表' : 'No playlists yet.'}</span></li>`;
  } else {
    list.innerHTML = currentData.state.playlists
      .map(
        (pl) => `
        <li class="path-item">
          <span><strong>${escapeHtml(pl.name)}</strong> <span class="muted">(${pl.wallpaperIds.length})</span></span>
          <div class="path-item-actions">
            <button class="btn btn-secondary btn-sm" data-browse-pl="${escapeHtml(pl.id)}">${escapeHtml(t('browse'))}</button>
            <button class="btn btn-danger btn-sm" data-del-pl="${escapeHtml(pl.id)}">${escapeHtml(t('delete'))}</button>
          </div>
        </li>`,
      )
      .join('');
  }
  renderCountdown();
}

function renderSourcesAndPresets(): void {
  if (!currentData) return;

  const steamList = $('steam-dirs-list');
  if (currentData.detectedSteamDirs.length === 0) {
    steamList.innerHTML = `<li class="path-item"><span class="muted">${uiLang === 'zh' ? '未自动检测到 Steam 目录，可在下方手动添加。' : 'No Steam dir detected; add manually below.'}</span></li>`;
  } else {
    steamList.innerHTML = currentData.detectedSteamDirs
      .map(
        (dir) => `
        <li class="path-item">
          <span class="path-text" title="${escapeHtml(dir)}">${escapeHtml(dir)}</span>
          <button class="btn btn-secondary btn-sm" data-open-dir="${escapeHtml(dir)}">📂</button>
        </li>`,
      )
      .join('');
  }

  const customList = $('custom-folders-list');
  if (currentData.customFolders.length === 0) {
    customList.innerHTML = `<li class="path-item"><span class="muted">${uiLang === 'zh' ? '尚未添加自定义文件夹。' : 'No custom folders added yet.'}</span></li>`;
  } else {
    customList.innerHTML = currentData.customFolders
      .map(
        (dir) => `
        <li class="path-item">
          <span class="path-text" title="${escapeHtml(dir)}">${escapeHtml(dir)}</span>
          <div class="path-item-actions">
            <button class="btn btn-secondary btn-sm" data-open-dir="${escapeHtml(dir)}">📂</button>
            <button class="btn btn-danger btn-sm" data-remove-folder="${escapeHtml(dir)}">${escapeHtml(t('remove'))}</button>
          </div>
        </li>`,
      )
      .join('');
  }

  const presetsList = $('presets-list');
  if (currentData.state.presets.length === 0) {
    presetsList.innerHTML = `<li class="path-item"><span class="muted">${uiLang === 'zh' ? '尚未保存独立主题预设。' : 'No saved presets yet.'}</span></li>`;
  } else {
    presetsList.innerHTML = currentData.state.presets
      .map(
        (p) => `
        <li class="path-item">
          <span><strong>${escapeHtml(p.label)}</strong> <span class="muted">(${p.mode})</span></span>
          <button class="btn btn-danger btn-sm" data-delete-preset="${escapeHtml(p.id)}">${escapeHtml(t('delete'))}</button>
        </li>`,
      )
      .join('');
  }
}

function renderAll(): void {
  renderActiveBar();
  renderTagBarAndPlaylistFilter();
  renderGrid();
  renderSettings();
  renderPlaylistsAndRotation();
  renderSourcesAndPresets();
}

async function applyWallpaperById(wallpaperId: string, surface: SurfaceTarget): Promise<void> {
  showToast(uiLang === 'zh' ? '正在解包/转码并应用壁纸…' : 'Preparing & applying wallpaper…', 20000);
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
    showToast(res.message ?? 'Applied!');
    await fetchStudioData(false);
  }
}

async function openLightbox(wallpaperId: string): Promise<void> {
  const lb = $('lightbox');
  lb.classList.remove('hidden');
  $('lb-title').textContent = uiLang === 'zh' ? '正在加载高清预览…' : 'Loading HD preview…';
  $('lb-meta').textContent = '';
  $('lb-media').innerHTML = `<div class="thumb-fallback">${uiLang === 'zh' ? '正在解析高清预览 / scene.pkg 原画…' : 'Loading HD preview / scene.pkg texture…'}</div>`;
  $('lb-tags').innerHTML = '';
  $('lb-path').textContent = '';
  $('lb-playlist-row').innerHTML = '';
  $('lb-workshop').classList.add('hidden');

  const data = await callTool<PreviewPayload>('ui_get_preview', { wallpaperId });
  if (!data) {
    lb.classList.add('hidden');
    return;
  }
  currentPreview = data;

  $('lb-title').textContent = data.title;
  const metaParts = [
    sourceLabel(data.source),
    data.kind.toUpperCase(),
    data.width && data.height ? `${data.width}×${data.height}` : '',
    data.durationSec ? `${data.durationSec}s` : '',
    formatBytes(data.fileSizeBytes),
  ].filter(Boolean);
  $('lb-meta').textContent = metaParts.join(' · ');

  $('lb-media').innerHTML = data.previewDataUrl
    ? `<img src="${data.previewDataUrl}" alt="${escapeHtml(data.title)}" />`
    : `<div class="thumb-fallback">${escapeHtml(data.kind.toUpperCase())}</div>`;

  const pkgBadge = data.extractedFromPkg
    ? `<span class="badge pkg">${escapeHtml(t('pkgUnpackedBadge'))}</span>`
    : '';
  const tagChips = data.tags
    .map((tg) => `<button class="tag-chip" data-lb-tag="${escapeHtml(tg)}">#${escapeHtml(tg)}</button>`)
    .join('');
  $('lb-tags').innerHTML = pkgBadge + tagChips;
  $('lb-path').textContent = data.mediaPath;
  $('lb-fav').textContent = data.isFavorite ? '★' : '☆';

  const wsBtn = $('lb-workshop');
  if (data.workshopUrl) {
    wsBtn.classList.remove('hidden');
  } else {
    wsBtn.classList.add('hidden');
  }

  // Playlist toggles inside lightbox
  const playlists = currentData?.state.playlists ?? [];
  if (playlists.length > 0) {
    $('lb-playlist-row').innerHTML =
      `<span class="muted">${escapeHtml(t('addToPlaylist'))}</span>` +
      playlists
        .map((pl) => {
          const inPl = data.playlistIds.includes(pl.id);
          return `<button class="chip ${inPl ? 'active' : ''}" data-lb-pl="${escapeHtml(pl.id)}" data-in-pl="${inPl ? '1' : '0'}">${inPl ? '✓ ' : '+ '}${escapeHtml(pl.name)}</button>`;
        })
        .join('');
  }
}

function closeLightbox(): void {
  $('lightbox').classList.add('hidden');
  currentPreview = null;
}

async function handleFileUpload(file: File): Promise<void> {
  if (file.size > 6 * 1024 * 1024) {
    showToast(
      uiLang === 'zh'
        ? '文件超过 6 MiB，请直接复制它的本地路径粘贴到上方输入框导入！'
        : 'File exceeds 6 MiB. Paste its local path into the input above instead!',
      5000,
    );
    return;
  }
  showToast(uiLang === 'zh' ? `正在导入 ${file.name}…` : `Importing ${file.name}…`, 15000);
  const reader = new FileReader();
  reader.onload = async () => {
    const dataUrl = String(reader.result || '');
    const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : '';
    const applyNow = ($('import-apply-toggle') as HTMLInputElement).checked;
    const res = await callTool<{ message?: string }>('ui_import_file', {
      fileName: file.name,
      base64Data: base64,
      applyImmediately: applyNow,
      surface: selectedSurface,
      mode: selectedMode,
    });
    if (res) {
      showToast(res.message ?? 'Imported!');
      await fetchStudioData(true);
    }
  };
  reader.readAsDataURL(file);
}

function switchTab(target: string): void {
  document.querySelectorAll('.tab').forEach((b) => b.classList.toggle('active', (b as HTMLElement).dataset.tab === target));
  document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('active', p.id === `tab-${target}`));
}

function bindEvents(): void {
  // Tabs
  document.querySelectorAll('.tab').forEach((tabBtn) => {
    tabBtn.addEventListener('click', () => switchTab((tabBtn as HTMLElement).dataset.tab!));
  });

  // Language toggle
  $('btn-lang').addEventListener('click', async () => {
    uiLang = uiLang === 'zh' ? 'en' : 'zh';
    applyI18n();
    renderAll();
    await callTool('ui_set_lang', { language: uiLang });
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

  // Search, filters, sort, tags, playlist filter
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

  $('sort-select').addEventListener('change', (e) => {
    sortOrder = (e.target as HTMLSelectElement).value;
    currentPage = 1;
    void fetchStudioData(false);
  });

  $('playlist-filter').addEventListener('change', (e) => {
    playlistFilter = (e.target as HTMLSelectElement).value;
    currentPage = 1;
    void fetchStudioData(false);
  });

  $('tag-bar').addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest('button[data-tag]') as HTMLElement | null;
    if (!btn) return;
    tagFilter = btn.dataset.tag!;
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

  // Grid interactions
  $('wallpaper-grid').addEventListener('click', async (e) => {
    const target = e.target as HTMLElement;
    const actionEl = target.closest('[data-action]') as HTMLElement | null;
    const card = target.closest('.wp-card') as HTMLElement | null;
    if (!actionEl || !card) return;
    const id = card.dataset.id!;
    const action = actionEl.dataset.action;

    if (action === 'fav') {
      e.stopPropagation();
      await callTool('ui_toggle_fav', { wallpaperId: id });
      await fetchStudioData(false);
    } else if (action === 'folder') {
      e.stopPropagation();
      const res = await callTool<{ message?: string }>('ui_open_folder', { wallpaperId: id });
      if (res?.message) showToast(res.message);
    } else if (action === 'preview') {
      await openLightbox(id);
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
    showToast(uiLang === 'zh' ? '正在重新扫描 Steam 与本地壁纸库…' : 'Rescanning Steam & local folders…');
    await fetchStudioData(true);
    showToast(uiLang === 'zh' ? '壁纸库刷新完成。' : 'Wallpaper library refreshed.');
  });

  $('btn-next').addEventListener('click', async () => {
    showToast(uiLang === 'zh' ? '正在切换下一张壁纸…' : 'Switching to next wallpaper…', 15000);
    const res = await callTool<{ message?: string }>('next_wallpaper', {
      mode: selectedMode,
      surface: selectedSurface,
      random: false,
      playlistId: playlistFilter === 'all' ? 'favorites' : playlistFilter,
    });
    if (res) {
      showToast(res.message ?? 'Switched.');
      await fetchStudioData(false);
    }
  });

  $('btn-random').addEventListener('click', async () => {
    showToast(uiLang === 'zh' ? '正在随机挑选壁纸…' : 'Picking a random wallpaper…', 15000);
    const res = await callTool<{ message?: string }>('next_wallpaper', {
      mode: selectedMode,
      surface: selectedSurface,
      random: true,
      playlistId: playlistFilter === 'all' ? 'favorites' : playlistFilter,
    });
    if (res) {
      showToast(res.message ?? 'Shuffled.');
      await fetchStudioData(false);
    }
  });

  $('btn-clear').addEventListener('click', async () => {
    const res = await callTool<{ message?: string }>('clear_wallpaper', {
      mode: selectedMode,
      surface: selectedSurface,
    });
    if (res) {
      showToast(res.message ?? 'Cleared.');
      await fetchStudioData(false);
    }
  });

  // Range value live bindings
  const bindRange = (inputId: string, labelId: string, suffix: string) => {
    $(inputId).addEventListener('input', (e) => {
      $(labelId).textContent = `${(e.target as HTMLInputElement).value}${suffix}`;
    });
  };
  bindRange('glass-opacity', 'glass-opacity-val', '%');
  bindRange('overlay-opacity', 'overlay-opacity-val', '%');
  bindRange('home-opacity', 'home-opacity-val', '%');
  bindRange('home-blur', 'home-blur-val', '');
  bindRange('home-bright', 'home-bright-val', '%');
  bindRange('home-sat', 'home-sat-val', '%');
  bindRange('chat-opacity', 'chat-opacity-val', '%');
  bindRange('chat-blur', 'chat-blur-val', '');
  bindRange('chat-bright', 'chat-bright-val', '%');
  bindRange('chat-sat', 'chat-sat-val', '%');
  bindRange('video-duration', 'video-duration-val', 's');
  bindRange('video-fps', 'video-fps-val', ' fps');
  bindRange('video-width', 'video-width-val', ' px');
  bindRange('video-start', 'video-start-val', 's');
  bindRange('audio-vol', 'audio-vol-val', '%');

  // Mini audio bar controls
  $('btn-audio-toggle').addEventListener('click', async () => {
    if (!currentData) return;
    const cur = currentData.state.audio;
    const currentlyActive = Boolean(cur.enabled && !cur.muted);
    const res = await callTool<{ message?: string }>('set_audio', {
      enabled: !currentlyActive,
      muted: false,
      volume: Number(($('audio-vol-mini') as HTMLInputElement).value),
    });
    if (res?.message) showToast(res.message);
    await fetchStudioData(false);
  });

  $('audio-vol-mini').addEventListener('change', async (e) => {
    const vol = Number((e.target as HTMLInputElement).value);
    const res = await callTool<{ message?: string }>('set_audio', {
      enabled: vol > 0,
      muted: vol === 0,
      volume: vol,
    });
    if (res?.message) showToast(res.message);
    await fetchStudioData(false);
  });

  $('btn-apply-audio').addEventListener('click', async () => {
    const res = await callTool<{ message?: string }>('set_audio', {
      enabled: ($('audio-enabled-toggle') as HTMLInputElement).checked,
      muted: ($('audio-muted-toggle') as HTMLInputElement).checked,
      volume: Number(($('audio-vol') as HTMLInputElement).value),
      customAudioPath: ($('custom-audio-input') as HTMLInputElement).value,
      preferCustomAudio: ($('prefer-custom-audio') as HTMLInputElement).checked,
    });
    if (res?.message) showToast(res.message);
    await fetchStudioData(false);
  });

  $('btn-chat-readable').addEventListener('click', () => {
    ($('chat-opacity') as HTMLInputElement).value = '26';
    $('chat-opacity-val').textContent = '26%';
    ($('chat-blur') as HTMLInputElement).value = '6';
    $('chat-blur-val').textContent = '6';
    ($('chat-bright') as HTMLInputElement).value = '-15';
    $('chat-bright-val').textContent = '-15%';
    ($('chat-vignette') as HTMLInputElement).checked = true;
    showToast(uiLang === 'zh' ? '已填入护眼毛玻璃参数，点击下方保存生效。' : 'Loaded readable glass preset. Click Save below.');
  });

  $('btn-reset-accent').addEventListener('click', async () => {
    const res = await callTool<{ message?: string }>('set_options', {
      mode: selectedMode,
      adaptivePalette: true,
      accentHex: '',
    });
    if (res) {
      showToast(uiLang === 'zh' ? '已恢复自适应壁纸配色。' : 'Reverted to adaptive palette.');
      await fetchStudioData(false);
    }
  });

  $('btn-save-appearance').addEventListener('click', async () => {
    showToast(uiLang === 'zh' ? '正在保存配置并重新烘焙滤镜…' : 'Saving settings & re-baking filters…', 20000);
    const adaptive = ($('adaptive-toggle') as HTMLInputElement).checked;
    const accentHex = adaptive ? '' : ($('accent-color') as HTMLInputElement).value;
    const res = await callTool<{ message?: string }>('set_options', {
      mode: selectedMode,
      themeStyle: ($('theme-style-select') as HTMLSelectElement).value,
      glassOpacity: Number(($('glass-opacity') as HTMLInputElement).value) / 100,
      homeOpacity: Number(($('home-opacity') as HTMLInputElement).value) / 100,
      chatOpacity: Number(($('chat-opacity') as HTMLInputElement).value) / 100,
      homeFitMode: ($('home-fit') as HTMLSelectElement).value,
      chatFitMode: ($('chat-fit') as HTMLSelectElement).value,
      homeBlur: Number(($('home-blur') as HTMLInputElement).value),
      chatBlur: Number(($('chat-blur') as HTMLInputElement).value),
      homeBrightness: Number(($('home-bright') as HTMLInputElement).value) / 100,
      chatBrightness: Number(($('chat-bright') as HTMLInputElement).value) / 100,
      homeSaturation: Number(($('home-sat') as HTMLInputElement).value) / 100,
      chatSaturation: Number(($('chat-sat') as HTMLInputElement).value) / 100,
      homeVignette: ($('home-vignette') as HTMLInputElement).checked,
      chatVignette: ($('chat-vignette') as HTMLInputElement).checked,
      rendering: ($('rendering-select') as HTMLSelectElement).value,
      chatColumnOverlay: ($('overlay-select') as HTMLSelectElement).value,
      chatColumnOpacity: Number(($('overlay-opacity') as HTMLInputElement).value) / 100,
      adaptivePalette: adaptive,
      accentHex,
      animated: ($('animated-toggle') as HTMLInputElement).checked,
      crossfadeLoop: ($('crossfade-toggle') as HTMLInputElement).checked,
      extractScenePkg: ($('pkg-toggle') as HTMLInputElement).checked,
      videoDurationSec: Number(($('video-duration') as HTMLInputElement).value),
      videoFps: Number(($('video-fps') as HTMLInputElement).value),
      videoMaxWidth: Number(($('video-width') as HTMLInputElement).value),
      videoStartSec: Number(($('video-start') as HTMLInputElement).value),
    });
    if (res) {
      showToast(res.message ?? 'Saved & hot-reloaded.');
      await fetchStudioData(false);
    }
  });

  // Rotation & playlists
  $('btn-save-rotation').addEventListener('click', async () => {
    const res = await callTool<{ message?: string }>('set_rotation', {
      enabled: ($('rot-enabled') as HTMLInputElement).checked,
      paused: false,
      intervalMinutes: Number(($('rot-interval') as HTMLSelectElement).value),
      order: ($('rot-order') as HTMLSelectElement).value,
      playlistId: ($('rot-playlist') as HTMLSelectElement).value,
      surface: ($('rot-surface') as HTMLSelectElement).value,
      mode: selectedMode,
    });
    if (res) {
      showToast(res.message ?? 'Schedule saved.');
      await fetchStudioData(false);
    }
  });

  $('btn-pause-rotation').addEventListener('click', async () => {
    if (!currentData) return;
    const nextPaused = !currentData.state.rotation.paused;
    const res = await callTool<{ message?: string }>('set_rotation', { paused: nextPaused });
    if (res) {
      showToast(res.message ?? (nextPaused ? 'Paused.' : 'Resumed.'));
      await fetchStudioData(false);
    }
  });

  $('btn-create-playlist').addEventListener('click', async () => {
    const input = $('playlist-name-input') as HTMLInputElement;
    const name = input.value.trim();
    if (!name) return;
    const res = await callTool<{ message?: string }>('ui_playlist_op', {
      action: 'create',
      name,
    });
    if (res) {
      input.value = '';
      showToast(res.message ?? 'Playlist created.');
      await fetchStudioData(false);
    }
  });

  $('playlists-list').addEventListener('click', async (e) => {
    const browseBtn = (e.target as HTMLElement).closest('button[data-browse-pl]') as HTMLElement | null;
    if (browseBtn) {
      playlistFilter = browseBtn.dataset.browsePl!;
      currentPage = 1;
      switchTab('browse');
      await fetchStudioData(false);
      return;
    }
    const delBtn = (e.target as HTMLElement).closest('button[data-del-pl]') as HTMLElement | null;
    if (delBtn) {
      await callTool('ui_playlist_op', { action: 'delete', playlistId: delBtn.dataset.delPl! });
      if (playlistFilter === delBtn.dataset.delPl) playlistFilter = 'all';
      showToast(uiLang === 'zh' ? '播放列表已删除。' : 'Playlist deleted.');
      await fetchStudioData(false);
    }
  });

  // Single-file import & dropzone
  $('btn-import-path').addEventListener('click', async () => {
    const input = $('import-path-input') as HTMLInputElement;
    const filePath = input.value.trim();
    if (!filePath) return;
    const applyNow = ($('import-apply-toggle') as HTMLInputElement).checked;
    showToast(uiLang === 'zh' ? '正在导入文件…' : 'Importing file…', 15000);
    const res = await callTool<{ message?: string }>('ui_import_file', {
      filePath,
      applyImmediately: applyNow,
      surface: selectedSurface,
      mode: selectedMode,
    });
    if (res) {
      input.value = '';
      showToast(res.message ?? 'Imported.');
      await fetchStudioData(true);
    }
  });

  const dropzone = $('dropzone');
  const filePicker = $('file-picker') as HTMLInputElement;
  dropzone.addEventListener('click', () => filePicker.click());
  filePicker.addEventListener('change', () => {
    const file = filePicker.files?.[0];
    if (file) void handleFileUpload(file);
    filePicker.value = '';
  });
  dropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropzone.classList.add('dragover');
  });
  dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
  dropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropzone.classList.remove('dragover');
    const file = e.dataTransfer?.files?.[0];
    if (file) void handleFileUpload(file);
  });

  // Folders & Presets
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

  document.addEventListener('click', async (e) => {
    const openDirBtn = (e.target as HTMLElement).closest('button[data-open-dir]') as HTMLElement | null;
    if (openDirBtn) {
      const res = await callTool<{ message?: string }>('ui_open_folder', {
        folderPath: openDirBtn.dataset.openDir!,
      });
      if (res?.message) showToast(res.message);
    }
  });

  $('custom-folders-list').addEventListener('click', async (e) => {
    const btn = (e.target as HTMLElement).closest('button[data-remove-folder]') as HTMLElement | null;
    if (!btn) return;
    await callTool('ui_rm_folder', { folderPath: btn.dataset.removeFolder! });
    showToast(uiLang === 'zh' ? '已移除文件夹。' : 'Folder removed.');
    await fetchStudioData(true);
  });

  $('btn-save-preset').addEventListener('click', async () => {
    const input = $('preset-name-input') as HTMLInputElement;
    const label = input.value.trim();
    if (!label) return;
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
    await callTool('ui_del_preset', { presetId: btn.dataset.deletePreset! });
    showToast(uiLang === 'zh' ? '预设已删除。' : 'Preset deleted.');
    await fetchStudioData(false);
  });

  // Lightbox events
  $('lb-close').addEventListener('click', closeLightbox);
  $('lightbox-backdrop').addEventListener('click', closeLightbox);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeLightbox();
  });

  $('lb-apply-both').addEventListener('click', async () => {
    if (!currentPreview) return;
    await applyWallpaperById(currentPreview.id, selectedSurface);
  });
  $('lb-apply-home').addEventListener('click', async () => {
    if (!currentPreview) return;
    await applyWallpaperById(currentPreview.id, 'home');
  });
  $('lb-apply-chat').addEventListener('click', async () => {
    if (!currentPreview) return;
    await applyWallpaperById(currentPreview.id, 'chat');
  });
  $('lb-fav').addEventListener('click', async () => {
    if (!currentPreview) return;
    await callTool('ui_toggle_fav', { wallpaperId: currentPreview.id });
    currentPreview.isFavorite = !currentPreview.isFavorite;
    $('lb-fav').textContent = currentPreview.isFavorite ? '★' : '☆';
    await fetchStudioData(false);
  });
  $('lb-open-folder').addEventListener('click', async () => {
    if (!currentPreview) return;
    const res = await callTool<{ message?: string }>('ui_open_folder', { wallpaperId: currentPreview.id });
    if (res?.message) showToast(res.message);
  });
  $('lb-workshop').addEventListener('click', async () => {
    if (!currentPreview?.workshopUrl) return;
    await app.openLink({ url: currentPreview.workshopUrl });
  });
  $('lb-tags').addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest('button[data-lb-tag]') as HTMLElement | null;
    if (!btn) return;
    tagFilter = btn.dataset.lbTag!;
    currentPage = 1;
    closeLightbox();
    void fetchStudioData(false);
  });
  $('lb-playlist-row').addEventListener('click', async (e) => {
    const btn = (e.target as HTMLElement).closest('button[data-lb-pl]') as HTMLElement | null;
    if (!btn || !currentPreview) return;
    const plId = btn.dataset.lbPl!;
    const inPl = btn.dataset.inPl === '1';
    await callTool('ui_playlist_op', {
      action: inPl ? 'remove_item' : 'add_item',
      playlistId: plId,
      wallpaperId: currentPreview.id,
    });
    await fetchStudioData(false);
    await openLightbox(currentPreview.id);
  });

  // Live rotation countdown tick
  window.setInterval(renderCountdown, 1000);
}

app.ontoolresult = (result) => {
  const structured = (result as { structuredContent?: StudioPayload }).structuredContent;
  if (structured && Array.isArray(structured.wallpapers)) {
    currentData = structured;
    selectedMode = structured.state.activeMode;
    syncLanguageFromState();
    renderAll();
  }
};

app.onhostcontextchanged = (ctx) => {
  if (ctx.locale) hostLocale = ctx.locale;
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
  if (ctx?.locale) hostLocale = ctx.locale;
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
