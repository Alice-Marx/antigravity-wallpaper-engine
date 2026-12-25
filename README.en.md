# Antigravity Wallpaper Engine

[中文](README.md) | English

[![Version](https://img.shields.io/badge/version-2.2.0-blue)](package.json)
[![License: MIT](https://img.shields.io/badge/license-MIT-green)](LICENSE)
[![Node.js](https://img.shields.io/badge/node-%3E%3D20-339933)](package.json)
[![Platform](https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux-lightgrey)](#requirements--compatibility)

Bring your local **Steam Wallpaper Engine** Workshop library (with native `scene.pkg` / `.tex` 4K texture, video & audio extraction), custom image/video folders, and built-in animated SVGs into **Google Antigravity**'s Home and Chat views — managed through a bilingual MCP App studio with background wallpaper audio playback, FFmpeg framing & visual filters, seamless crossfade animated WebP loops, liquid glass palettes, animated SVG atmosphere overlays, and scheduled playlist rotation.

![Wallpaper Engine Studio Preview](assets/studio-preview.jpg)
*Wallpaper Engine Studio (MCP App) running inside Antigravity with mode/surface switches, filtering, and one-click apply.*

---

## What's Included in v2.0

1. **Steam Auto-Discovery + Native `scene.pkg` / `.tex` 4K Unpacker:**
   - Reads Windows registry Steam paths and parses `libraryfolders.vdf` (both `steamapps/` and `config/`) across drives to discover Workshop ID `431960` and default projects; checks standard Steam roots on macOS/Linux.
   - Pure-TypeScript `PKGV` + `TEXV/TEXB` unpacker (LZ4 decompression, streamed MP4 extraction, DXT1/DXT3/DXT5 DDS & RGBA8888 decoding) extracts native 4K/2K scene backgrounds and embedded videos instead of blurry thumbnail previews.
2. **Background Wallpaper Audio Engine (`ffplay` audio-only loop):**
   - Automatically detects audio tracks inside video wallpapers, project subfolders, and Steam `scene.pkg` archives, playing them headlessly (`-nodisp -vn`) in the background even after closing the studio panel (auto-stops cleanly on Antigravity exit).
   - Includes a mini audio control bar (mute/unmute, 0–100% volume slider, active track display), auto track switching on wallpaper change, and optional custom fallback/override BGM audio.
3. **FFmpeg Framing + Visual Filter Pipeline + Seamless Crossfade Video Loops:**
   - 3 framing modes (`Cover`, `Full Frame + Soft Blur`, `Scaled Center Anti-Zoom`) plus recursive Web-wallpaper subfolder HD asset discovery to prevent low-res stretching and aggressive cropping.
   - Independent **Gaussian Blur (`0–20`)**, **Brightness/Dim**, **Saturation**, and **Cinematic Vignette** for Home and Chat — including a one-click **Readable Glass** preset for Chat.
   - Converts `.mp4` / `.webm` / `.mov` / `.gif` into looping animated `.webp` (`1280px` default width) with **seamless tail-to-head crossfade loops** and automatic multi-tier compression under Antigravity's 4 MiB limit.
3. **Liquid Glass & 7 Theme Base Styles:**
   - Combine any wallpaper with `Adaptive`, `Liquid Glass`, `Tokyo Night`, `Catppuccin`, `Nord`, `Vesper`, or `Sakura Light` palettes and fine-tune **Card & Sidebar Opacity (`35%–98%`)**, WCAG AA contrast checked.
4. **7 Animated SVG Atmosphere Overlays (`chatColumn`):**
   - Layer `Aurora`, `Starfield`, `Falling Sakura`, `Gentle Rain`, `Drifting Snow`, `Warm Fireflies`, or `Cyber Scanlines` over any wallpaper (respects `prefers-reduced-motion`).
5. **Custom Playlists & Scheduled Auto-Rotation:**
   - Create multiple playlists and rotate sequentially or randomly every `1 / 5 / 15 / 30 / 60` minutes with live countdown and one-click pause/resume.
6. **Upgraded Bilingual Studio UX:**
   - Instant `中 / EN` language toggle, **1280px HD Lightbox preview** (with probed resolution, duration, Steam Workshop link & playlist assignment), **top tag chips**, **6 sort modes**, **quick single-file path/drag-drop import**, and **one-click reveal in Explorer / Finder**.

---

## Requirements & Compatibility

| Item | Details |
| :--- | :--- |
| **Host** | Google Antigravity (Theme Plugin + MCP Apps support) |
| **Runtime** | Node.js `>= 20` |
| **Optional** | `ffmpeg` & `ffprobe` in `PATH` (enables animated WebP, filters, crossfade loops, thumbnails, and DDS/RGBA texture decoding; static images, embedded PNG/JPG `.tex`, and SVGs still work without it) |
| **Platforms** | Windows (end-to-end verified); macOS & Linux (cross-platform code paths included, pending direct testing) |
| **Privacy** | 100% local execution — no wallpapers, file paths, or settings leave your machine |

---

## Quick Start

### What Gets Modified
- Installs the plugin bundle into `~/.gemini/config/plugins/antigravity-wallpaper-engine/` and stores state, thumbnails, imported files, and `.pkg` cache in Antigravity's per-plugin data directory.
- Does not patch or inject scripts into the Antigravity host app.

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
Built dist/server.cjs (870.0 KiB) and dist/app.html (369.8 KiB).
Installed Antigravity Wallpaper Engine plugin to:
  ~/.gemini/config/plugins/antigravity-wallpaper-engine
```

### 2. First-Time Activation (Once)

1. Open **Settings → Appearance → Preset** and select **Wallpaper Engine** (or click **Apply** on the theme card inside **Customizations → Wallpaper Engine**).
2. Open **Wallpaper Engine** from Antigravity's **left sidebar** or the **side pane `+` menu** (or ask the agent: *"Open Wallpaper Engine Studio"*).
3. Click any thumbnail for an HD preview, or click **Apply / Home / Chat** for live hot-reload.

### 3. Revert or Uninstall

- **Revert theme:** Select `Default` under **Settings → Appearance → Preset**.
- **Uninstall:** Remove **Wallpaper Engine** from Customizations, or delete `~/.gemini/config/plugins/antigravity-wallpaper-engine/`.

---

## Chat Commands & Defaults

The bundled `wallpaper-engine` skill supports natural-language control:

- `"Open Wallpaper Engine Studio"` → `open_studio`
- `"List my Steam Scene wallpapers sorted by size"` → `list_wallpapers`
- `"Set D:\Wallpapers\rain.mp4 as my Home animated wallpaper"` → `apply_wallpaper`
- `"Use liquid-glass style with Chat blur 6, brightness -0.15, and rain overlay"` → `set_options`
- `"Turn on wallpaper sound at 35% volume"` → `set_audio`
- `"Enable random auto-rotation every 15 minutes from favorites"` → `set_rotation`
- `"Shuffle to another wallpaper"` → `next_wallpaper`
- `"Clear the chat wallpaper"` → `clear_wallpaper`

Key defaults:

| Option | Default | Description |
| :--- | :--- | :--- |
| `extractScenePkg` | `true` | Unpack native 4K/2K textures or embedded videos from Steam `scene.pkg` |
| `crossfadeLoop` | `true` | `0.6s` tail-to-head seamless crossfade on animated WebP video loops |
| `durationSec` / `fps` / `maxWidth` | `5s` / `12 fps` / `960 px` | Animated WebP defaults (auto-compressed under 4 MiB) |
| `homeOpacity` / `chatOpacity` | `0.94` / `0.26` (Dark) | Independent Home & Chat opacity |
| `themeStyle` / `glassOpacity` | `adaptive` / `0.84` | Palette base & card/sidebar translucency (`0.35–0.98`) |

---

## Known Limitations & Troubleshooting

### Limitations
- Antigravity renders native theme wallpapers as image/SVG layers without injecting WebGL or `<video>` DOM, so live interactive mouse/audio WebGL Scenes cannot run. For `scene` projects, the plugin extracts native 4K textures or embedded videos from `scene.pkg`; for `web` projects, it falls back to high-res previews.
- Subject to Antigravity's native limits: `<= 4 MiB` per raster/animated WebP, `<= 512 KiB` per SVG, and up to 32 themes per plugin (2 active slots + up to 28 saved presets).

### Troubleshooting
- **Wallpaper did not appear after clicking Apply:** Confirm **Wallpaper Engine** is selected in **Settings → Appearance → Preset**.
- **Steam wallpapers not detected:** For portable Steam installs without registry keys, add your Workshop folder (`...\steamapps\workshop\content\431960`) under **Sources & Import → Custom Local Wallpaper Folders** and click **Rescan**.
- **Drag-and-drop file over 6 MiB:** Paste its local file path into the Quick Single-File Import input for zero-copy import.

---

## Project Structure & Development

```text
antigravity-wallpaper-engine/
├── plugin.json                      # Antigravity plugin manifest
├── mcp_config.json                  # MCP Server configuration
├── assets/
│   ├── logo.svg                     # Plugin icon
│   └── studio-preview.jpg           # Studio screenshot
├── skills/wallpaper-engine/SKILL.md # Agent skill instructions
├── scripts/
│   ├── build.mjs                    # esbuild bundler for server.cjs & app.html
│   └── install.mjs                  # Installer targeting ~/.gemini/config/plugins/
└── src/
    ├── server/
    │   ├── pkg-extractor.ts         # Pure-TS Steam scene.pkg + .tex + LZ4/DDS/MP4 unpacker
    │   ├── converter.ts             # FFmpeg filters, crossfade WebP, thumbs & 7 theme styles
    │   ├── scanner.ts               # Windows registry / VDF Steam discovery & local scanner
    │   ├── rotator.ts               # Background scheduled playlist rotator
    │   ├── theme-writer.ts          # Theme JSON writer & 7 animated SVG atmosphere overlays
    │   ├── state.ts / types.ts      # Persistent state & shared types
    │   └── index.ts                 # MCP Server (18 tools + MCP App UI resource)
    └── ui/                          # Bilingual Studio UI (Lightbox, tags, sort, import, rotation)
```

After editing source files, run `npm run typecheck && npm run dev` to typecheck, rebuild, and redeploy locally.

---

## License & Acknowledgements

Licensed under the [MIT License](LICENSE).

### Acknowledgements
- **Inspiration:** [elysia395/dsh-wallpaper-engine](https://github.com/elysia395/dsh-wallpaper-engine) by `elysia395` — inspired the concept of integrating local Steam Wallpaper Engine libraries, frosted glass readability, and playlist rotation into an AI workspace. This project is an independent implementation built from scratch for Google Antigravity's native Theme Plugin and MCP App architecture without reusing code.
- **Open-Source Dependencies:** [`@modelcontextprotocol/sdk`](https://github.com/modelcontextprotocol/typescript-sdk), [`@modelcontextprotocol/ext-apps`](https://github.com/modelcontextprotocol/ext-apps), [`esbuild`](https://github.com/evanw/esbuild), and [`FFmpeg`](https://ffmpeg.org/).

---

## Star History

[![Star History Chart](https://api.star-history.com/svg?repos=Alice-Marx/antigravity-wallpaper-engine&type=Date)](https://www.star-history.com/#Alice-Marx/antigravity-wallpaper-engine&Date)
