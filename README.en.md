# Antigravity Wallpaper Engine

[中文](README.md) | English

[![Version](https://img.shields.io/badge/version-1.0.0-blue)](package.json)
[![License: MIT](https://img.shields.io/badge/license-MIT-green)](LICENSE)
[![Node.js](https://img.shields.io/badge/node-%3E%3D20-339933)](package.json)
[![Platform](https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux-lightgrey)](#requirements--compatibility)

Bring your local **Steam Wallpaper Engine** Workshop library, custom image/video folders, and built-in animated SVGs into **Google Antigravity**'s Home and Chat views — managed through a sidebar visual studio (MCP App) with automatic FFmpeg video-to-animated-WebP conversion and WCAG-checked adaptive UI palettes.

![Wallpaper Engine Studio Preview](assets/studio-preview.jpg)
*Wallpaper Engine Studio (MCP App) running inside Antigravity with mode/surface switches, filtering, and one-click apply.*

---

## Features

- **Steam Wallpaper Engine Auto-Discovery:** On Windows, reads Steam installation paths from the registry and parses `libraryfolders.vdf` (both `steamapps/` and `config/`) across drives to locate Workshop directory `431960` and default projects (`project.json`). On macOS/Linux, checks standard Steam roots.
- **Video & GIF → Looping Animated WebP:** Uses local `ffmpeg` to convert `.mp4` / `.webm` / `.mov` / `.gif` wallpapers into smooth looping animated `.webp` files with multi-tier resolution/FPS fallbacks to stay strictly under Antigravity's 4 MiB raster limit.
- **Independent Home & Chat Controls:** Configure separate wallpapers, opacity levels (e.g. 94% on Home, 24% on Chat for readability), rendering modes (`auto` / `pixelated`), and optional `chatColumn` edge glow overlays.
- **Adaptive UI Palettes (WCAG AA Checked):** Extracts the dominant hue from your active wallpaper to synthesize Dark & Light UI seeds and Prism syntax highlighting, or lets you pick a manual accent color.
- **4 Built-in Animated SVGs:** Ships ready to use out of the box with *Aurora Drift*, *Starfield Nebula*, *Sakura Mist*, and *Cyber Horizon*.
- **Visual Studio + Natural Language Skill:** Open **Wallpaper Engine** from the sidebar or side pane `+` menu, or simply ask Antigravity in chat to switch wallpapers, adjust opacity, or shuffle favorites.

---

## Requirements & Compatibility

| Item | Details |
| :--- | :--- |
| **Host** | Google Antigravity (Theme Plugin + MCP Apps support) |
| **Runtime** | Node.js `>= 20` |
| **Optional** | `ffmpeg` in `PATH` (enables video/GIF animated WebP conversion, image optimization, and thumbnails; static images & SVGs still work without it) |
| **Platforms** | Windows (verified); macOS & Linux (cross-platform Node/FFmpeg code paths included, pending direct testing) |
| **Privacy** | 100% local execution — no wallpapers, file paths, or settings leave your machine |

---

## Quick Start

### What Gets Modified
- Installs the self-contained plugin bundle into `~/.gemini/config/plugins/antigravity-wallpaper-engine/` and stores state/thumbnail cache in Antigravity's per-plugin data directory.
- Does not patch or inject scripts into the Antigravity host app; all backgrounds render through Antigravity's native Theme Plugin API.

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
Built dist/server.cjs (808.9 KiB) and dist/app.html (331.1 KiB).
Installed Antigravity Wallpaper Engine plugin to:
  ~/.gemini/config/plugins/antigravity-wallpaper-engine
```

### 2. First-Time Activation (Once)

1. Open **Settings → Appearance → Preset** and select **Wallpaper Engine** (or click **Apply** on the theme card inside **Customizations → Wallpaper Engine**).
2. Open **Wallpaper Engine** from Antigravity's **left sidebar** or the **side pane `+` menu** (or ask the agent: *"Open Wallpaper Engine Studio"*).
3. Click **Apply** (or **Home** / **Chat**) on any wallpaper card — updates hot-reload automatically.

### 3. Revert or Uninstall

- **Revert theme:** Select `Default` under **Settings → Appearance → Preset**.
- **Uninstall:** Remove **Wallpaper Engine** from Customizations, or delete `~/.gemini/config/plugins/antigravity-wallpaper-engine/`.

---

## Chat Commands & Defaults

The bundled `wallpaper-engine` skill enables natural-language control:

- `"Open Wallpaper Engine Studio"` → `open_studio`
- `"List my Steam wallpapers"` → `list_wallpapers`
- `"Set D:\Wallpapers\rain.mp4 as my Home animated wallpaper"` → `apply_wallpaper`
- `"Lower chat wallpaper opacity to 0.2"` → `set_options`
- `"Shuffle to another favorite wallpaper"` → `next_wallpaper`
- `"Clear the chat wallpaper"` → `clear_wallpaper`

Default video conversion settings (tunable under **Appearance & Video**):

| Option | Default | Description |
| :--- | :--- | :--- |
| `durationSec` | `5` s | Looping clip length (`2–12`) |
| `fps` | `12` | Output frame rate (`6–24`) |
| `maxWidth` | `960` px | Max width (`480–1600`) |
| `quality` | `72` | WebP quality (`35–90`, auto-steps down if > 4 MiB) |
| `homeOpacity` / `chatOpacity` | `0.94` / `0.24` (Dark) | Default surface opacity |

---

## Known Limitations & Troubleshooting

### Limitations
- Because Antigravity renders native theme wallpapers via image/SVG layers without injecting arbitrary WebGL or `<video>` DOM into the host, interactive Wallpaper Engine WebGL Scenes (mouse/audio reactivity) cannot run live. For `scene` and `web` projects, the plugin falls back to embedded videos, animated `preview.gif` (converted to animated WebP), or static high-res previews.
- Subject to Antigravity's native limits: `<= 4 MiB` per raster/animated WebP, `<= 512 KiB` per SVG, and up to 32 themes per plugin (2 active slots + up to 28 saved presets).

### Troubleshooting
- **Wallpaper did not appear after clicking Apply:** Confirm **Wallpaper Engine** is selected in **Settings → Appearance → Preset** (Antigravity does not switch your active preset programmatically).
- **Steam wallpapers not detected:** Check **Sources & Presets** for discovered paths. If using a portable Steam installation without registry entries, add your Workshop directory (e.g. `...\steamapps\workshop\content\431960`) under **Custom Local Wallpaper Folders** and click **Rescan**.
- **Video conversion fails:** Install FFmpeg and ensure `ffmpeg` is on your `PATH` (or set `FFMPEG_PATH`).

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
    ├── server/                      # Scanner, FFmpeg converter, theme writer, MCP server
    └── ui/                          # MCP App frontend (@modelcontextprotocol/ext-apps)
```

After editing source files, run `npm run typecheck && npm run dev` to typecheck, rebuild, and redeploy locally.

---

## License & Acknowledgements

Licensed under the [MIT License](LICENSE).

### Acknowledgements
- **Inspiration:** [elysia395/dsh-wallpaper-engine](https://github.com/elysia395/dsh-wallpaper-engine) by `elysia395` — inspired the concept of integrating local Steam Wallpaper Engine libraries into an AI workspace. This project is an independent implementation built from scratch for Google Antigravity's native Theme Plugin and MCP App architecture without reusing code.
- **Open-Source Dependencies:** [`@modelcontextprotocol/sdk`](https://github.com/modelcontextprotocol/typescript-sdk), [`@modelcontextprotocol/ext-apps`](https://github.com/modelcontextprotocol/ext-apps), [`esbuild`](https://github.com/evanw/esbuild), and [`FFmpeg`](https://ffmpeg.org/).

---

## Star History

[![Star History Chart](https://api.star-history.com/svg?repos=Alice-Marx/antigravity-wallpaper-engine&type=Date)](https://www.star-history.com/#Alice-Marx/antigravity-wallpaper-engine&Date)
