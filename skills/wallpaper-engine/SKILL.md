---
name: wallpaper-engine
description: >-
  All-in-one Wallpaper Engine and Theme Studio for Antigravity. Use when the
  user wants to open Wallpaper & Theme Studio, switch curated glass/matte themes
  (Crystal Glass, Velvet Night, Aurora Cosmos, Daylight Porcelain, Sakura Washi,
  Tokyo Night, Catppuccin, Nord, Vesper), customize theme colors/syntax, browse
  Steam Workshop (.pkg HD) or local wallpapers, play background wallpaper audio,
  tune blur/dim/focal framing filters, or manage playlists and auto-rotation.
---

# Antigravity Wallpaper & Theme Studio v3.0

This plugin combines a full **Theme Studio** (10 curated skins, 4 glass material
presets, custom 6-color & syntax editor, live UI preview, standalone preset pack)
with a **Wallpaper Engine** (Steam Workshop `scene.pkg` 4K unpacker, FFmpeg
animated WebP/crossfade/focal framing, background audio, and scheduled playlists).

## Workflow

1. **Visual Studio:** Call `open_studio` to open the interactive multi-language
   Wallpaper & Theme Studio in the side pane or sidebar.
2. **Theme Control:**
   - Use `apply_theme` to switch curated themes (`crystal-glass`, `velvet-night`,
     `aurora-cosmos`, `daylight-porcelain`, `sakura-light`, `tokyo-night`,
     `catppuccin`, `nord`, `vesper`, `adaptive`, `liquid-glass`), change frosted
     glass material (`crystal`, `velvet`, `aurora`, `porcelain`), adjust syntax
     preset (`theme`, `neon`, `pastel`, `mono`), or install the 5-theme curated
     preset pack directly into Antigravity's **Settings > Appearance > Preset**.
3. **Wallpaper, Filters, Audio & Playlists:**
   - Use `list_wallpapers` to search/filter/sort Steam, local, and built-in wallpapers.
   - Use `apply_wallpaper` to apply a wallpaper (with automatic `scene.pkg` 4K/MP4
     extraction, crossfade animated WebP, and background sound sync).
   - Use `set_options` to tune Home/Chat opacity, `fitMode` (`cover`, `contain-blur`,
     `fit-center`), `focalX`/`focalY` alignment, `blur`/`brightness`/`saturation`/`vignette`,
     `customColors`, and 7 animated SVG atmosphere overlays.
   - Use `set_audio` to control background wallpaper sound, volume, mute, or custom BGM.
   - Use `set_rotation` and `next_wallpaper` to manage scheduled playlist rotation.
4. **First-time activation:** Link `[Wallpaper & Theme Studio](customization://antigravity-wallpaper-engine)`
   and remind the user to click **Apply** on **Wallpaper Engine** (or any curated
   preset from the installed theme pack) under **Themes** or **Settings > Appearance > Preset**.
