# Antigravity Wallpaper & Theme Studio

[中文](README.md) | English

[![Version](https://img.shields.io/badge/version-3.0.0-blue)](package.json)
[![License: MIT](https://img.shields.io/badge/license-MIT-green)](LICENSE)
[![Node.js](https://img.shields.io/badge/node-%3E%3D20-339933)](package.json)
[![Platform](https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux-lightgrey)](#requirements--compatibility)

An all-in-one **Wallpaper Engine & Theme Studio** built natively on **Google Antigravity**'s official Theme Plugin & MCP App APIs (zero host patching, zero launcher scripts). Includes a 4-language sidebar studio with **14 curated glass/ceramic/minimal theme skins**, a **4-tier frosted material matrix**, **live mini UI preview & 6-color custom editor**, plus **Steam Wallpaper Engine (`scene.pkg` 4K texture/video/audio extraction)**, **background wallpaper sound**, **FFmpeg focal framing & visual filters**, **scheduled playlists**, and an **interactive Starlight Companion**.

![Wallpaper & Theme Studio Preview](assets/studio-preview.jpg)
*Wallpaper & Theme Studio (MCP App) running natively inside Antigravity.*

---

## What's New in v3.0

### 1. Theme Studio
- **14 Curated Theme Skins** (WCAG AA contrast checked, mix-and-match with any wallpaper):
  - **Frosted & Luminous:** `Crystal Glass`, `Velvet Night`, `Aurora Cosmos`, `Daylight Porcelain`, `Sakura Washi`
  - **Minimal & Ceramic:** `Obsidian Slate`, `Warm Charcoal`, `Warm Alabaster`, `Ceramic Terracotta`, `Lilac Mint`
  - **Classics & Dynamic:** `Tokyo Night`, `Catppuccin Mocha`, `Nord Frost`, `Vesper Noir`, `Adaptive (From Wallpaper)`, `Liquid Glass`
- **Quick 4-Tier Matrix:** One-click toggles for **💎 Material (`Crystal / Velvet / Aurora / Porcelain`)**, **💧 Chat Blur (`0 / 4 / 8 / 14`)**, and **🌙 Chat Dim (`-20% / -10% / 0% / +10%`)**.
- **Live Mini Antigravity Preview + Custom Editor:** Fine-tune 6 core colors + 4 syntax styles, **install a 9-theme standalone pack directly into `Settings → Appearance → Preset`**, and **export/import shareable Theme JSON**.
- **6-Second Undo & Keyboard Shortcuts:** Instant Undo toast on wallpaper/theme changes; press `1–5` to switch studio tabs.

### 2. Steam Wallpaper Engine & Local Wallpaper Engine
- **Auto-Discovery + Native `scene.pkg` / `.tex` 4K Unpacker:** Reads Windows registry & `libraryfolders.vdf` for Workshop `431960`; pure-TypeScript `PKGV` + `TEXV/TEXB` unpacker (LZ4, streamed MP4 extraction, DXT1/3/5 DDS & RGBA8888 decoding) plus recursive Web-wallpaper subfolder HD asset discovery.
- **Focal X/Y Framing + Fit Modes + FFmpeg Filters:** 3 framing modes (`Cover`, `Full Frame + Soft Blur`, `Scaled Center Anti-Zoom`), **Focal X / Focal Y alignment (`0–100%`)**, independent Home/Chat blur/dim/saturation/vignette, and **seamless 0.6s crossfade animated WebP loops** (`1280px` default width, auto-compressed under 4 MiB).
- **7 Animated SVG Atmosphere Overlays (`chatColumn`):** Layer `Aurora`, `Starfield`, `Falling Sakura`, `Gentle Rain`, `Drifting Snow`, `Warm Fireflies`, or `Cyber Scanlines` over any wallpaper.

### 3. Background Wallpaper Audio Engine
- Automatically detects audio streams in video wallpapers, project subfolders, and Steam `scene.pkg` archives, playing headlessly (`ffplay -nodisp -vn -loop 0`) even after closing the studio panel (stops cleanly on Antigravity exit). Includes a mini audio bar, auto track switching on wallpaper change, and custom BGM/ambient sound support.

### 4. Playlists, Auto-Rotation, 4-Language UI & Companion
- **Playlists & Scheduler:** Custom themed playlists with `1 / 5 / 15 / 30 / 60` min sequential/random auto-rotation, live countdown pill, and pause/resume.
- **4-Language UI & Rich Library UX:** Cycle `简中 / 繁中 / EN / 日本語`, 1280px HD Lightbox preview, top tag chips, 6 sort modes, single-file path/drag-drop import, and one-click Explorer/Finder reveal.
- **✦ Starlight Pet Companion:** Collapsible original animated SVG companion inside the studio with tap reactions, WebAudio chimes, seasonal greetings, and a built-in **25-minute Focus Pomodoro**.

---

## Requirements & Compatibility

| Item | Details |
| :--- | :--- |
| **Host** | Google Antigravity (Official Theme Plugin + MCP Apps; zero host injection or binary patching) |
| **Runtime** | Node.js `>= 20` |
| **Optional** | Full `FFmpeg` (`ffmpeg`, `ffprobe`, `ffplay`) for animated WebP, filters, focal framing, thumbnails, and background sound; Theme Studio, static images & built-in SVGs work without it |
| **Platforms** | Windows (end-to-end verified); macOS & Linux (cross-platform code paths included, pending direct testing) |
| **Privacy** | 100% local execution — no wallpapers, configs, or chats leave your machine |

---

## Quick Start

### 1. Clone, Build, and Install

**PowerShell (Windows)**
```powershell
git clone https://github.com/Alice-Marx/antigravity-wallpaper-engine.git
cd antigravity-wallpaper-engine
npm install
npm run build
npm run install-plugin
```

**Bash (macOS / Linux)**
```bash
git clone https://github.com/Alice-Marx/antigravity-wallpaper-engine.git
cd antigravity-wallpaper-engine
npm install
npm run build
npm run install-plugin
```

Expected output:
```text
Built dist/server.cjs (930.5 KiB) and dist/app.html (418.4 KiB).
Installed Antigravity Wallpaper Engine plugin to:
  ~/.gemini/config/plugins/antigravity-wallpaper-engine
```

### 2. First-Time Activation (Once)

1. Open **Settings → Appearance → Preset** and select **Wallpaper Engine** (or click **Install 9-Theme Pack** inside **Theme Studio** to pick standalone presets directly).
2. Open **Wallpaper & Theme Studio** from the **left sidebar** or **side pane `+` menu** (or ask: *"Open Wallpaper & Theme Studio"*).
3. Switch themes, materials, wallpapers, filters, or audio — everything hot-reloads live.

### 3. Revert or Uninstall

- **Revert:** Select `Default` under **Settings → Appearance → Preset**.
- **Uninstall:** Remove the plugin from Customizations or delete `~/.gemini/config/plugins/antigravity-wallpaper-engine/`.

---

## Chat Commands (MCP Tools)

The bundled `wallpaper-engine` skill connects natural language to 23 registered MCP tools:

- `"Open Wallpaper & Theme Studio"` → `open_studio`
- `"Switch to Crystal Glass theme and install the 9-theme pack"` → `apply_theme`
- `"Set D:\Wallpapers\rain.mp4 as my Home animated wallpaper"` → `apply_wallpaper`
- `"Use contain-blur framing with focalX 35, chat blur 6, and falling sakura"` → `set_options`
- `"Turn on wallpaper sound at 35% volume"` → `set_audio`
- `"Enable random auto-rotation every 15 minutes from favorites"` → `set_rotation`
- `"Shuffle wallpaper"` / `"Clear chat wallpaper"` → `next_wallpaper` / `clear_wallpaper`

---

## Safety Boundaries & Limitations

- Strictly built on Google Antigravity's official Theme Plugin & MCP App APIs — **no CDP/DOM injection, no app binary patching, and no launcher overrides**. Live WebGL Wallpaper Engine shaders, host composer injection, and cross-window desktop overlays are intentionally out of scope.
- Respects Antigravity's native limits (`<= 4 MiB` raster/animated WebP, `<= 512 KiB` SVG, up to 32 themes per plugin).

---

## License & Acknowledgements

Licensed under the [MIT License](LICENSE).

### Acknowledgements (Design Inspiration — Independent Original Implementation)
- **[elysia395/dsh-wallpaper-engine](https://github.com/elysia395/dsh-wallpaper-engine)** by `elysia395` — inspired Steam Wallpaper Engine library integration, frosted readability, and playlist rotation.
- **[hillarybeasley8876-dot/antigravity-hakimi-theme](https://github.com/hillarybeasley8876-dot/antigravity-hakimi-theme)** by `hillarybeasley8876-dot` — inspired the 4-tier frosted glass material presets (Crystal / Velvet / Aurora / Daylight), focal framing (`focalX`), multi-language localization, and interactive companion + Pomodoro experience.
- **[RMvdesi/obsidian-prism](https://github.com/RMvdesi/obsidian-prism)** by `RMvdesi` — inspired the visual multi-theme cover gallery, minimal obsidian/warm-charcoal/alabaster & ceramic palette philosophy, 6-second Undo toast, and keyboard tab navigation.
- *Note: All three repositories served strictly as conceptual and aesthetic inspiration. All source code, SVG assets, and theme definitions in this repository are written independently from scratch under the MIT License without reusing external code or restricted assets.*
- **Open-Source Dependencies:** [`@modelcontextprotocol/sdk`](https://github.com/modelcontextprotocol/typescript-sdk), [`@modelcontextprotocol/ext-apps`](https://github.com/modelcontextprotocol/ext-apps), [`esbuild`](https://github.com/evanw/esbuild), and [`FFmpeg`](https://ffmpeg.org/).

---

## Star History

[![Star History Chart](https://api.star-history.com/svg?repos=Alice-Marx/antigravity-wallpaper-engine&type=Date)](https://www.star-history.com/#Alice-Marx/antigravity-wallpaper-engine&Date)
