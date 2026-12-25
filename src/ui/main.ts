import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
} from '@modelcontextprotocol/ext-apps';
import { initStarlightCompanion, type CompanionController } from './companion.js';
import { I18N, LANG_CYCLE, LANG_LABELS, type Lang } from './i18n.js';

type ThemeMode = 'dark' | 'light';
type SurfaceTarget = 'home' | 'chat' | 'both';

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
  focalX?: number;
  focalY?: number;
  blur: number;
  brightness: number;
  saturation: number;
  vignette: boolean;
}

interface CustomThemeColors {
  background?: string | null;
  foreground?: string | null;
  primary?: string | null;
  link?: string | null;
  codeForeground?: string | null;
  homeGlow?: string | null;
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
  themeStyle: string;
  materialPreset?: 'crystal' | 'velvet' | 'aurora' | 'porcelain';
  syntaxPreset?: 'theme' | 'neon' | 'pastel' | 'mono';
  customColors?: CustomThemeColors;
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

interface CuratedSkinMeta {
  id: string;
  modeDefault: ThemeMode;
  nameZh: string;
  nameTw: string;
  nameEn: string;
  nameJa: string;
  descZh: string;
  descEn: string;
  recommendedOverlay: string;
  recommendedGlass: number;
  swatches: [string, string, string, string];
}

interface ThemePreviewData {
  seeds: Record<string, string | undefined>;
  syntax?: Record<string, string>;
}

interface StudioPayload {
  ffmpegAvailable: boolean;
  ffplayAvailable?: boolean;
  audioStatus?: AudioStatus;
  detectedSteamDirs: string[];
  customFolders: string[];
  topTags: Array<{ tag: string; count: number }>;
  curatedSkins?: CuratedSkinMeta[];
  themePreviews?: { dark: ThemePreviewData; light: ThemePreviewData };
  totalCount: number;
  filteredCount: number;
  page: number;
  totalPages: number;
  wallpapers: StudioWallpaper[];
  state: {
    language: 'auto' | Lang;
    activeMode: ThemeMode;
    dark: ModeState;
    light: ModeState;
    favorites: string[];
    playlists: Playlist[];
    rotation: RotationConfig;
    audio: AudioConfig;
    curatedPackInstalled?: boolean;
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

const app = new App({ name: 'Antigravity Wallpaper & Theme Studio', version: '3.0.0' }, {});

let currentData: StudioPayload | null = null;
let currentPreview: PreviewPayload | null = null;
let companion: CompanionController | null = null;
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
let undoHandler: (() => Promise<void>) | null = null;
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

function showToast(msg: string, duration = 4200, onUndo?: () => Promise<void>): void {
  const el = $('toast');
  const txt = $('toast-text');
  const undoBtn = $('toast-undo');
  txt.textContent = msg;
  undoHandler = onUndo ?? null;
  if (onUndo) {
    undoBtn.textContent = uiLang === 'en' ? 'Undo' : uiLang === 'ja' ? '元に戻す' : '撤销';
    undoBtn.classList.remove('hidden');
  } else {
    undoBtn.classList.add('hidden');
  }
  el.classList.remove('hidden');
  if (toastTimer) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    el.classList.add('hidden');
    undoHandler = null;
  }, onUndo ? Math.max(duration, 6000) : duration);
}

function formatBytes(bytes?: number): string {
  if (!bytes) return '';
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function sourceLabel(src: StudioWallpaper['source']): string {
  if (uiLang === 'zh' || uiLang === 'tw') {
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

function skinTitle(s: CuratedSkinMeta): string {
  if (uiLang === 'zh') return s.nameZh;
  if (uiLang === 'tw') return s.nameTw;
  if (uiLang === 'ja') return s.nameJa;
  return s.nameEn;
}

function applyI18n(): void {
  document.querySelectorAll<HTMLElement>('[data-i18n]').forEach((el) => {
    const key = el.dataset.i18n!;
    el.textContent = t(key);
  });
  ($('search-input') as HTMLInputElement).placeholder = t('searchPlaceholder');
  $('btn-lang').textContent = LANG_LABELS[uiLang];
  companion?.setLanguage(uiLang);
}

function syncLanguageFromState(): void {
  const pref = currentData?.state.language ?? 'auto';
  if (pref === 'zh' || pref === 'tw' || pref === 'en' || pref === 'ja') {
    uiLang = pref;
  } else {
    const loc = (hostLocale || navigator.language || 'en').toLowerCase();
    if (loc.includes('zh-tw') || loc.includes('zh-hk') || loc.includes('hant')) uiLang = 'tw';
    else if (loc.includes('zh')) uiLang = 'zh';
    else if (loc.includes('ja')) uiLang = 'ja';
    else uiLang = 'en';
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
    hint.textContent = uiLang === 'en' ? 'Auto-rotation is off.' : '定时轮换未开启。';
    return;
  }
  if (rot.paused) {
    pill.classList.remove('hidden');
    pill.textContent = uiLang === 'en' ? '⏸ Paused' : '⏸ 轮换已暂停';
    hint.textContent = uiLang === 'en' ? 'Auto-rotation paused.' : '定时轮换已暂停，点击恢复继续。';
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
      uiLang === 'en'
        ? `Every ${rot.intervalMinutes} min · Next swap in ${clock}`
        : `每 ${rot.intervalMinutes} 分钟自动切换 · 距离下次切换还有 ${clock}`;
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
    label.textContent = uiLang === 'en' ? 'No audio' : '当前无音轨';
    label.title = label.textContent;
  } else {
    label.textContent = uiLang === 'en' ? 'Muted' : '声音关';
    label.title = label.textContent;
  }
}

function renderThemeStudio(): void {
  if (!currentData) return;
  const ms = currentData.state[selectedMode];
  const prev = currentData.themePreviews?.[selectedMode];

  $('active-skin-badge').textContent = `${ms.themeStyle} · ${ms.materialPreset ?? 'velvet'}`;

  // Update Live Mini Antigravity Preview
  if (prev?.seeds) {
    const s = prev.seeds;
    const syn = prev.syntax ?? {};
    const mpMain = $('mp-main');
    const mpSidebar = $('mp-sidebar');
    const mpCard = $('mp-card');
    const mpGlow = $('mp-glow');
    const mpFg = $('mp-fg');
    const mpLink = $('mp-link');
    const mpPrimary = $('mp-primary');
    const mpCodeFg = $('mp-code-fg');

    mpMain.style.background = s.background ?? '#0e1118';
    mpMain.style.color = s.foreground ?? '#eef2ff';
    mpSidebar.style.background = s.sidebar ?? '#0b0e14';
    mpSidebar.style.color = s.foreground ?? '#eef2ff';
    mpCard.style.background = s.card ?? '#161b26';
    mpCard.style.borderColor = s.cardBorder ?? 'rgba(148,163,184,0.25)';
    mpGlow.style.background = s.homeGlow ?? 'rgba(56,189,248,0.28)';
    mpFg.style.color = s.foreground ?? '#eef2ff';
    mpLink.style.color = s.link ?? s.primary ?? '#38bdf8';
    mpPrimary.style.background = s.primary ?? '#38bdf8';
    mpPrimary.style.color = s.primaryForeground ?? '#0b1020';
    mpCodeFg.style.color = s.codeForeground ?? '#a78bfa';

    $('mp-syn-kw').style.color = syn.keyword ?? '#c084fc';
    $('mp-syn-fn').style.color = syn.function ?? '#38bdf8';
    $('mp-syn-var').style.color = syn.variable ?? s.foreground ?? '#e2e8f0';
    $('mp-syn-str').style.color = syn.string ?? '#4ade80';
    $('mp-syn-cmt').style.color = syn.comment ?? '#94a3b8';

    // Sync color pickers
    ($('cc-bg') as HTMLInputElement).value = (s.background ?? '#0e1118').slice(0, 7);
    ($('cc-fg') as HTMLInputElement).value = (s.foreground ?? '#eef2ff').slice(0, 7);
    ($('cc-primary') as HTMLInputElement).value = (s.primary ?? '#38bdf8').slice(0, 7);
    ($('cc-link') as HTMLInputElement).value = (s.link ?? '#67e8f9').slice(0, 7);
    ($('cc-code') as HTMLInputElement).value = (s.codeForeground ?? '#a78bfa').slice(0, 7);
    ($('cc-glow') as HTMLInputElement).value = (s.homeGlow ?? '#38bdf8').slice(0, 7);
  }

  ($('syntax-preset-select') as HTMLSelectElement).value = ms.syntaxPreset ?? 'theme';

  // Quick 4-tier Matrix highlight
  document.querySelectorAll('#matrix-material button').forEach((b) => {
    b.classList.toggle('active', (b as HTMLElement).dataset.mat === (ms.materialPreset ?? 'velvet'));
  });
  document.querySelectorAll('#matrix-blur button').forEach((b) => {
    b.classList.toggle('active', Number((b as HTMLElement).dataset.blur) === Math.round(ms.chat.filters?.blur ?? 0));
  });
  document.querySelectorAll('#matrix-dim button').forEach((b) => {
    b.classList.toggle('active', Math.abs(Number((b as HTMLElement).dataset.dim) - (ms.chat.filters?.brightness ?? 0)) < 0.03);
  });

  // Render Curated Theme Gallery
  const gallery = $('theme-gallery');
  const skins = currentData.curatedSkins ?? [];
  gallery.innerHTML = skins
    .map((sk) => {
      const active = ms.themeStyle === sk.id;
      const [cBg, cCard, cPri, cAcc] = sk.swatches;
      const title = skinTitle(sk);
      const desc = uiLang === 'en' ? sk.descEn : sk.descZh;
      return `
        <article class="skin-card ${active ? 'is-active' : ''}" data-skin="${escapeHtml(sk.id)}" data-mode="${sk.modeDefault}">
          <div class="skin-cover" style="background:${cBg}">
            <div class="skin-cover-side" style="background:${cCard}">
              <span style="background:${cPri}"></span>
              <span style="background:${cAcc}"></span>
              <span style="background:${cAcc}"></span>
            </div>
            <div class="skin-cover-main">
              <div class="skin-cover-bar" style="background:${cCard};border:1px solid ${cPri}55"></div>
              <div class="skin-cover-pills">
                <span style="background:${cPri}"></span>
                <span style="background:${cAcc}"></span>
              </div>
            </div>
          </div>
          <div class="skin-body">
            <div class="skin-title-row">
              <span class="skin-name">${escapeHtml(title)}</span>
              <span class="badge">${sk.modeDefault}</span>
            </div>
            <div class="skin-desc">${escapeHtml(desc)}</div>
            <div class="skin-swatches">
              ${sk.swatches.map((hex) => `<span class="skin-swatch" style="background:${hex}" title="${hex}"></span>`).join('')}
            </div>
            <div class="skin-actions">
              <button class="btn btn-primary" data-skin-action="apply">${escapeHtml(t('applySkin'))}</button>
              <button class="btn btn-secondary" data-skin-action="apply-atmo">${escapeHtml(t('applySkinAtmo'))}</button>
            </div>
          </div>
        </article>
      `;
    })
    .join('');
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
    ? uiLang === 'en' ? 'FFmpeg ready' : 'FFmpeg 就绪'
    : uiLang === 'en' ? 'FFmpeg missing' : '未检测到 FFmpeg';
  $('status-subtitle').textContent =
    uiLang === 'en'
      ? `${currentData.totalCount} wallpapers · ${currentData.curatedSkins?.length ?? 0} themes · ${currentData.detectedSteamDirs.length} Steam dir(s) · ${ffBadge}`
      : `${currentData.totalCount} 张壁纸 · ${currentData.curatedSkins?.length ?? 0} 套主题 · ${currentData.detectedSteamDirs.length} 个 Steam 目录 · ${ffBadge}`;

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
            <div class="thumb-wrap" data-action="preview" title="${uiLang === 'en' ? 'Click for HD preview' : '点击查看大图预览'}">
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
    uiLang === 'en'
      ? `Page ${currentData.page} / ${Math.max(1, currentData.totalPages)} (${currentData.filteredCount} items)`
      : `第 ${currentData.page} / ${Math.max(1, currentData.totalPages)} 页（匹配 ${currentData.filteredCount} 张）`;
  ($('btn-prev-page') as HTMLButtonElement).disabled = currentData.page <= 1;
  ($('btn-next-page') as HTMLButtonElement).disabled = currentData.page >= currentData.totalPages;
}

function renderSettings(): void {
  if (!currentData) return;
  const ms = currentData.state[selectedMode];
  const v = currentData.state.videoOptions;

  const glassPct = Math.round((ms.glassOpacity ?? 0.84) * 100);
  ($('glass-opacity') as HTMLInputElement).value = String(glassPct);
  $('glass-opacity-val').textContent = `${glassPct}%`;
  ($('adaptive-toggle') as HTMLInputElement).checked = ms.adaptivePalette;
  ($('accent-color') as HTMLInputElement).value = ms.accentHex ?? '#38bdf8';
  ($('overlay-select') as HTMLSelectElement).value = ms.chatColumnOverlay;
  const ovPct = Math.round(ms.chatColumnOpacity * 100);
  ($('overlay-opacity') as HTMLInputElement).value = String(ovPct);
  $('overlay-opacity-val').textContent = `${ovPct}%`;

  // Home
  ($('home-fit') as HTMLSelectElement).value = ms.home.filters?.fitMode ?? 'cover';
  const hfx = Math.round(ms.home.filters?.focalX ?? 50);
  const hfy = Math.round(ms.home.filters?.focalY ?? 50);
  ($('home-fx') as HTMLInputElement).value = String(hfx);
  $('home-fx-val').textContent = `${hfx}%`;
  ($('home-fy') as HTMLInputElement).value = String(hfy);
  $('home-fy-val').textContent = `${hfy}%`;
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

  // Chat
  ($('chat-fit') as HTMLSelectElement).value = ms.chat.filters?.fitMode ?? 'cover';
  const cfx = Math.round(ms.chat.filters?.focalX ?? 50);
  const cfy = Math.round(ms.chat.filters?.focalY ?? 50);
  ($('chat-fx') as HTMLInputElement).value = String(cfx);
  $('chat-fx-val').textContent = `${cfx}%`;
  ($('chat-fy') as HTMLInputElement).value = String(cfy);
  $('chat-fy-val').textContent = `${cfy}%`;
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
    ? uiLang === 'en'
      ? 'FFmpeg ready: animated WebP, crossfade loops, focal framing, blur/color filters & scene.pkg.'
      : 'FFmpeg 已就绪：支持动态 WebP、无缝循环、焦点构图、毛玻璃滤镜与 scene.pkg 解包。'
    : uiLang === 'en'
      ? 'FFmpeg not found: static images & built-in SVGs still work.'
      : '未检测到 FFmpeg：静态图片与内置动态 SVG 仍可正常使用。';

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
    ? uiLang === 'en'
      ? 'ffplay not found: install full FFmpeg for audio playback.'
      : '未检测到 ffplay：请安装完整版 FFmpeg 以启用壁纸声音。'
    : currentData.audioStatus?.playing && currentData.audioStatus.trackLabel
      ? uiLang === 'en'
        ? `Playing in background: ${currentData.audioStatus.trackLabel}`
        : `正在后台循环播放：${currentData.audioStatus.trackLabel}（关闭面板仍继续播放）`
      : uiLang === 'en'
        ? 'Plays video audio, folder sounds & Steam scene.pkg BGM in background.'
        : '支持视频原声、Web 目录音效和 Steam scene.pkg 内嵌 BGM；关闭面板仍后台播放。';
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
    list.innerHTML = `<li class="path-item"><span class="muted">${uiLang === 'en' ? 'No playlists yet.' : '尚未创建播放列表'}</span></li>`;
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
    steamList.innerHTML = `<li class="path-item"><span class="muted">${uiLang === 'en' ? 'No Steam dir detected.' : '未自动检测到 Steam 目录，可在下方手动添加。'}</span></li>`;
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
    customList.innerHTML = `<li class="path-item"><span class="muted">${uiLang === 'en' ? 'No custom folders added yet.' : '尚未添加自定义文件夹。'}</span></li>`;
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
    presetsList.innerHTML = `<li class="path-item"><span class="muted">${uiLang === 'en' ? 'No saved presets yet.' : '尚未保存独立主题预设。'}</span></li>`;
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
  renderThemeStudio();
  renderTagBarAndPlaylistFilter();
  renderGrid();
  renderSettings();
  renderPlaylistsAndRotation();
  renderSourcesAndPresets();
}

async function applyWallpaperById(wallpaperId: string, surface: SurfaceTarget): Promise<void> {
  const prevHomeId = currentData?.state[selectedMode].home.wallpaperId ?? null;
  const prevChatId = currentData?.state[selectedMode].chat.wallpaperId ?? null;

  showToast(uiLang === 'en' ? 'Preparing & applying wallpaper…' : '正在解包/转码并应用壁纸…', 20000);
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
    companion?.react('wallpaper');
    const undoId = surface === 'chat' ? prevChatId : prevHomeId;
    showToast(
      res.message ?? 'Applied!',
      6000,
      undoId && undoId !== wallpaperId
        ? async () => {
            await callTool('apply_wallpaper', { wallpaperId: undoId, surface, mode: selectedMode });
            await fetchStudioData(false);
          }
        : undefined,
    );
    await fetchStudioData(false);
  }
}

async function applySkinWithUndo(skinId: string, mode: ThemeMode, withOverlay: boolean): Promise<void> {
  const prevStyle = currentData?.state[mode].themeStyle;
  const prevMat = currentData?.state[mode].materialPreset;
  const res = await callTool<{ message?: string }>('apply_theme', {
    themeStyle: skinId,
    mode,
    applyRecommendedOverlay: withOverlay,
    resetCustomColors: true,
  });
  if (res) {
    selectedMode = mode;
    companion?.react('theme');
    showToast(
      res.message ?? 'Theme applied!',
      6000,
      prevStyle
        ? async () => {
            await callTool('apply_theme', { themeStyle: prevStyle, mode, materialPreset: prevMat });
            await fetchStudioData(false);
          }
        : undefined,
    );
    await fetchStudioData(false);
  }
}

async function openLightbox(wallpaperId: string): Promise<void> {
  const lb = $('lightbox');
  lb.classList.remove('hidden');
  $('lb-title').textContent = uiLang === 'en' ? 'Loading HD preview…' : '正在加载高清预览…';
  $('lb-meta').textContent = '';
  $('lb-media').innerHTML = `<div class="thumb-fallback">${uiLang === 'en' ? 'Loading HD preview / scene.pkg texture…' : '正在解析高清预览 / scene.pkg 原画…'}</div>`;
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
  wsBtn.classList.toggle('hidden', !data.workshopUrl);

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
      uiLang === 'en'
        ? 'File exceeds 6 MiB. Paste its local path into the input above instead!'
        : '文件超过 6 MiB，请直接复制它的本地路径粘贴到上方输入框导入！',
      5000,
    );
    return;
  }
  showToast(uiLang === 'en' ? `Importing ${file.name}…` : `正在导入 ${file.name}…`, 15000);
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

const TAB_ORDER = ['browse', 'themes', 'appearance', 'playlists', 'library'];

function switchTab(target: string): void {
  document.querySelectorAll('.tab').forEach((b) => b.classList.toggle('active', (b as HTMLElement).dataset.tab === target));
  document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('active', p.id === `tab-${target}`));
}

function bindEvents(): void {
  // Tabs & keyboard shortcuts 1-5
  document.querySelectorAll('.tab').forEach((tabBtn) => {
    tabBtn.addEventListener('click', () => switchTab((tabBtn as HTMLElement).dataset.tab!));
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeLightbox();
      return;
    }
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    const num = Number(e.key);
    if (num >= 1 && num <= TAB_ORDER.length && !e.ctrlKey && !e.metaKey && !e.altKey) {
      switchTab(TAB_ORDER[num - 1]);
    }
  });

  // Undo button on toast
  $('toast-undo').addEventListener('click', async () => {
    const fn = undoHandler;
    undoHandler = null;
    $('toast').classList.add('hidden');
    if (fn) {
      await fn();
      showToast(uiLang === 'en' ? 'Reverted!' : '已撤销恢复。', 2500);
    }
  });

  // 4-Language cycle toggle
  $('btn-lang').addEventListener('click', async () => {
    const idx = LANG_CYCLE.indexOf(uiLang);
    uiLang = LANG_CYCLE[(idx + 1) % LANG_CYCLE.length];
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

  // Theme Studio: Quick 4-tier Matrix
  $('matrix-material').addEventListener('click', async (e) => {
    const btn = (e.target as HTMLElement).closest('button[data-mat]') as HTMLElement | null;
    if (!btn) return;
    const mat = btn.dataset.mat!;
    const res = await callTool<{ message?: string }>('apply_theme', {
      mode: selectedMode,
      materialPreset: mat,
    });
    if (res) {
      companion?.react('theme');
      showToast(res.message ?? 'Material updated.');
      await fetchStudioData(false);
    }
  });

  $('matrix-blur').addEventListener('click', async (e) => {
    const btn = (e.target as HTMLElement).closest('button[data-blur]') as HTMLElement | null;
    if (!btn) return;
    showToast(uiLang === 'en' ? 'Re-baking chat blur…' : '正在更新聊天区模糊度…', 15000);
    const res = await callTool<{ message?: string }>('set_options', {
      mode: selectedMode,
      chatBlur: Number(btn.dataset.blur!),
    });
    if (res) {
      showToast(res.message ?? 'Blur updated.');
      await fetchStudioData(false);
    }
  });

  $('matrix-dim').addEventListener('click', async (e) => {
    const btn = (e.target as HTMLElement).closest('button[data-dim]') as HTMLElement | null;
    if (!btn) return;
    showToast(uiLang === 'en' ? 'Re-baking chat brightness…' : '正在更新聊天区明暗…', 15000);
    const res = await callTool<{ message?: string }>('set_options', {
      mode: selectedMode,
      chatBrightness: Number(btn.dataset.dim!),
    });
    if (res) {
      showToast(res.message ?? 'Brightness updated.');
      await fetchStudioData(false);
    }
  });

  $('btn-skin-adaptive').addEventListener('click', () => void applySkinWithUndo('adaptive', selectedMode, false));
  $('btn-skin-liquid').addEventListener('click', () => void applySkinWithUndo('liquid-glass', selectedMode, false));

  // Curated Theme Gallery clicks
  $('theme-gallery').addEventListener('click', async (e) => {
    const btn = (e.target as HTMLElement).closest('button[data-skin-action]') as HTMLElement | null;
    const card = (e.target as HTMLElement).closest('.skin-card') as HTMLElement | null;
    if (!btn || !card) return;
    const skinId = card.dataset.skin!;
    const skinMode = (card.dataset.mode as ThemeMode) || selectedMode;
    await applySkinWithUndo(skinId, skinMode, btn.dataset.skinAction === 'apply-atmo');
  });

  // Custom 6-color editor
  $('btn-apply-custom-colors').addEventListener('click', async () => {
    const res = await callTool<{ message?: string }>('set_options', {
      mode: selectedMode,
      syntaxPreset: ($('syntax-preset-select') as HTMLSelectElement).value,
      adaptivePalette: false,
      customColors: {
        background: ($('cc-bg') as HTMLInputElement).value,
        foreground: ($('cc-fg') as HTMLInputElement).value,
        primary: ($('cc-primary') as HTMLInputElement).value,
        link: ($('cc-link') as HTMLInputElement).value,
        codeForeground: ($('cc-code') as HTMLInputElement).value,
        homeGlow: ($('cc-glow') as HTMLInputElement).value,
      },
    });
    if (res) {
      companion?.react('theme');
      showToast(res.message ?? 'Custom colors applied.');
      await fetchStudioData(false);
    }
  });

  $('btn-reset-custom-colors').addEventListener('click', async () => {
    const res = await callTool<{ message?: string }>('apply_theme', {
      mode: selectedMode,
      resetCustomColors: true,
      syntaxPreset: 'theme',
    });
    if (res) {
      showToast(res.message ?? 'Custom colors reset.');
      await fetchStudioData(false);
    }
  });

  // Curated standalone pack installer
  $('btn-install-pack').addEventListener('click', async () => {
    const res = await callTool<{ message?: string }>('ui_install_pack', { install: true });
    if (res) {
      companion?.react('theme');
      showToast(res.message ?? 'Curated pack installed.', 6000);
      await fetchStudioData(false);
    }
  });

  $('btn-remove-pack').addEventListener('click', async () => {
    const res = await callTool<{ message?: string }>('ui_install_pack', { install: false });
    if (res) {
      showToast(res.message ?? 'Curated pack removed.');
      await fetchStudioData(false);
    }
  });

  // Export / Import Theme JSON
  $('btn-export-theme').addEventListener('click', async () => {
    const res = await callTool<{ jsonText?: string }>('ui_export_theme', { mode: selectedMode });
    if (res?.jsonText) {
      ($('theme-json-box') as HTMLTextAreaElement).value = res.jsonText;
      showToast(uiLang === 'en' ? 'Exported active theme JSON.' : '已导出当前主题 JSON，可复制分享。');
    }
  });

  $('btn-import-theme').addEventListener('click', async () => {
    const text = ($('theme-json-box') as HTMLTextAreaElement).value.trim();
    if (!text) return;
    const res = await callTool<{ message?: string }>('ui_import_theme', {
      jsonText: text,
      mode: selectedMode,
    });
    if (res) {
      companion?.react('theme');
      showToast(res.message ?? 'Imported theme.');
      await fetchStudioData(false);
    }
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
    showToast(uiLang === 'en' ? 'Rescanning Steam & local folders…' : '正在重新扫描 Steam 与本地壁纸库…');
    await fetchStudioData(true);
    showToast(uiLang === 'en' ? 'Wallpaper library refreshed.' : '壁纸库刷新完成。');
  });

  $('btn-next').addEventListener('click', async () => {
    showToast(uiLang === 'en' ? 'Switching to next wallpaper…' : '正在切换下一张壁纸…', 15000);
    const res = await callTool<{ message?: string }>('next_wallpaper', {
      mode: selectedMode,
      surface: selectedSurface,
      random: false,
      playlistId: playlistFilter === 'all' ? 'favorites' : playlistFilter,
    });
    if (res) {
      companion?.react('wallpaper');
      showToast(res.message ?? 'Switched.');
      await fetchStudioData(false);
    }
  });

  $('btn-random').addEventListener('click', async () => {
    showToast(uiLang === 'en' ? 'Picking a random wallpaper…' : '正在随机挑选壁纸…', 15000);
    const res = await callTool<{ message?: string }>('next_wallpaper', {
      mode: selectedMode,
      surface: selectedSurface,
      random: true,
      playlistId: playlistFilter === 'all' ? 'favorites' : playlistFilter,
    });
    if (res) {
      companion?.react('wallpaper');
      showToast(res.message ?? 'Shuffled.');
      await fetchStudioData(false);
    }
  });

  $('btn-clear').addEventListener('click', async () => {
    const prevId = currentData?.state[selectedMode].home.wallpaperId ?? null;
    const res = await callTool<{ message?: string }>('clear_wallpaper', {
      mode: selectedMode,
      surface: selectedSurface,
    });
    if (res) {
      showToast(
        res.message ?? 'Cleared.',
        6000,
        prevId
          ? async () => {
              await callTool('apply_wallpaper', { wallpaperId: prevId, surface: selectedSurface, mode: selectedMode });
              await fetchStudioData(false);
            }
          : undefined,
      );
      await fetchStudioData(false);
    }
  });

  // Range bindings
  const bindRange = (inputId: string, labelId: string, suffix: string) => {
    $(inputId).addEventListener('input', (e) => {
      $(labelId).textContent = `${(e.target as HTMLInputElement).value}${suffix}`;
    });
  };
  bindRange('glass-opacity', 'glass-opacity-val', '%');
  bindRange('overlay-opacity', 'overlay-opacity-val', '%');
  bindRange('home-fx', 'home-fx-val', '%');
  bindRange('home-fy', 'home-fy-val', '%');
  bindRange('home-opacity', 'home-opacity-val', '%');
  bindRange('home-blur', 'home-blur-val', '');
  bindRange('home-bright', 'home-bright-val', '%');
  bindRange('home-sat', 'home-sat-val', '%');
  bindRange('chat-fx', 'chat-fx-val', '%');
  bindRange('chat-fy', 'chat-fy-val', '%');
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
    if (res?.message) {
      if (!currentlyActive) companion?.react('audio');
      showToast(res.message);
    }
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
    if (res?.message) {
      companion?.react('audio');
      showToast(res.message);
    }
    await fetchStudioData(false);
  });

  $('btn-chat-readable').addEventListener('click', () => {
    ($('chat-fit') as HTMLSelectElement).value = 'contain-blur';
    ($('chat-opacity') as HTMLInputElement).value = '26';
    $('chat-opacity-val').textContent = '26%';
    ($('chat-blur') as HTMLInputElement).value = '6';
    $('chat-blur-val').textContent = '6';
    ($('chat-bright') as HTMLInputElement).value = '-15';
    $('chat-bright-val').textContent = '-15%';
    ($('chat-vignette') as HTMLInputElement).checked = true;
    showToast(uiLang === 'en' ? 'Loaded readable glass preset. Click Save below.' : '已填入护眼毛玻璃参数，点击下方保存生效。');
  });

  $('btn-reset-accent').addEventListener('click', async () => {
    const res = await callTool<{ message?: string }>('set_options', {
      mode: selectedMode,
      adaptivePalette: true,
      accentHex: '',
    });
    if (res) {
      showToast(uiLang === 'en' ? 'Reverted to adaptive palette.' : '已恢复自适应壁纸配色。');
      await fetchStudioData(false);
    }
  });

  $('btn-save-appearance').addEventListener('click', async () => {
    showToast(uiLang === 'en' ? 'Saving settings & re-baking filters…' : '正在保存配置并重新烘焙滤镜…', 20000);
    const adaptive = ($('adaptive-toggle') as HTMLInputElement).checked;
    const accentHex = adaptive ? '' : ($('accent-color') as HTMLInputElement).value;
    const res = await callTool<{ message?: string }>('set_options', {
      mode: selectedMode,
      glassOpacity: Number(($('glass-opacity') as HTMLInputElement).value) / 100,
      homeOpacity: Number(($('home-opacity') as HTMLInputElement).value) / 100,
      chatOpacity: Number(($('chat-opacity') as HTMLInputElement).value) / 100,
      homeFitMode: ($('home-fit') as HTMLSelectElement).value,
      chatFitMode: ($('chat-fit') as HTMLSelectElement).value,
      homeFocalX: Number(($('home-fx') as HTMLInputElement).value),
      homeFocalY: Number(($('home-fy') as HTMLInputElement).value),
      chatFocalX: Number(($('chat-fx') as HTMLInputElement).value),
      chatFocalY: Number(($('chat-fy') as HTMLInputElement).value),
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
      companion?.react('theme');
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
      showToast(uiLang === 'en' ? 'Playlist deleted.' : '播放列表已删除。');
      await fetchStudioData(false);
    }
  });

  // Single-file import & dropzone
  $('btn-import-path').addEventListener('click', async () => {
    const input = $('import-path-input') as HTMLInputElement;
    const filePath = input.value.trim();
    if (!filePath) return;
    const applyNow = ($('import-apply-toggle') as HTMLInputElement).checked;
    showToast(uiLang === 'en' ? 'Importing file…' : '正在导入文件…', 15000);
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
    showToast(uiLang === 'en' ? 'Folder removed.' : '已移除文件夹。');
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
    showToast(uiLang === 'en' ? 'Preset deleted.' : '预设已删除。');
    await fetchStudioData(false);
  });

  // Lightbox events
  $('lb-close').addEventListener('click', closeLightbox);
  $('lightbox-backdrop').addEventListener('click', closeLightbox);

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
  companion = initStarlightCompanion($('companion-mount'), uiLang);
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
