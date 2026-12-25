---
name: wallpaper-engine
description: >-
  Manage and apply Steam Wallpaper Engine (including scene.pkg HD texture
  extraction) and local image/video/SVG wallpapers in Antigravity. Use when the
  user wants to open Wallpaper Engine Studio, browse/filter/sort wallpapers,
  adjust Home/Chat opacity, blur, dim, liquid glass, SVG atmosphere overlays,
  or set up playlists and scheduled wallpaper rotation.
---

# Antigravity Wallpaper Engine v2.0

This plugin brings local and Steam Wallpaper Engine libraries into Antigravity
using native Theme Plugin wallpapers (`home`, `chat`, and `chatColumn`) plus an
interactive bilingual MCP App studio.

## Workflow

1. **Visual browsing:** Call `open_studio` whenever the user wants to browse,
   preview HD art, manage playlists, or tune visual filters interactively.
2. **Direct natural-language control:**
   - Use `list_wallpapers` to search/filter by source, kind, tag, playlist, and sort order.
   - Use `apply_wallpaper` to apply a wallpaper by `wallpaperId` or local `filePath`
     (automatically unpacks Steam `scene.pkg` HD textures and converts video/GIF to
     looping animated WebP with optional crossfade & visual filters).
   - Use `set_options` to tune opacity, independent Home/Chat `blur`/`brightness`/`saturation`/`vignette`,
     `themeStyle` (`adaptive`, `liquid-glass`, `tokyo-night`, `catppuccin`, `nord`, `vesper`, `sakura-light`),
     `glassOpacity`, `chatColumnOverlay` (`aurora`, `stars`, `sakura`, `rain`, `snow`, `fireflies`, `cyber`),
     and video/pkg conversion options.
   - Use `set_rotation` to enable, pause, resume, or schedule automatic playlist rotation.
   - Use `set_audio` to enable/disable wallpaper background sound, mute/unmute, adjust volume (0–100), or configure a custom ambient BGM audio file.
   - Use `next_wallpaper` to cycle or shuffle a playlist/favorites; use `clear_wallpaper` to clear a surface.
3. **Applying the theme in Antigravity:**
   - Theme files hot-reload automatically, but Antigravity never switches the
     active preset automatically.
   - After applying a wallpaper for the first time, link the plugin as
     `[Wallpaper Engine](customization://antigravity-wallpaper-engine)` and
     remind the user to click **Apply** on the **Wallpaper Engine** theme card
     (or pick **Wallpaper Engine** under **Settings > Appearance > Preset**).
