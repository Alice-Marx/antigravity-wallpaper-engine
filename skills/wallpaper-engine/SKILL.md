---
name: wallpaper-engine
description: >-
  Manage and apply Steam Wallpaper Engine and local image/video/SVG wallpapers
  in Antigravity. Use when the user wants to open the Wallpaper Engine Studio,
  browse or switch wallpapers, adjust Home/Chat wallpaper opacity, enable
  animated WebP conversion, or manage wallpaper presets and folders.
---

# Antigravity Wallpaper Engine

This plugin brings local and Steam Wallpaper Engine libraries into Antigravity
using native Theme Plugin wallpapers (`home`, `chat`, and `chatColumn`) plus an
interactive MCP App studio.

## Workflow

1. **Visual browsing:** Call `open_studio` whenever the user wants to
   browse, preview, or visually pick wallpapers. It opens the interactive
   Wallpaper Engine Studio in the side pane (or sidebar).
2. **Direct natural-language control:**
   - Use `list_wallpapers` to search Steam Workshop (`431960`), local folders,
     or built-in animated SVG wallpapers.
   - Use `apply_wallpaper` to set a wallpaper by `wallpaperId` or local
     `filePath` on `home`, `chat`, or `both` surfaces (video/GIF files are
     automatically converted via FFmpeg into looping animated WebP under 4 MiB).
   - Use `set_options` to tune opacity (`homeOpacity`, `chatOpacity`),
     adaptive UI palette extraction, `chatColumnOverlay`, or video conversion
     parameters (`videoDurationSec`, `videoFps`, `videoMaxWidth`).
   - Use `next_wallpaper` to cycle or shuffle favorites/library wallpapers.
   - Use `clear_wallpaper` to remove a wallpaper from `home`, `chat`, or `both`.
3. **Applying the theme in Antigravity:**
   - Theme files hot-reload automatically, but Antigravity never switches the
     active preset automatically.
   - After applying a wallpaper for the first time, link the plugin as
     `[Wallpaper Engine](customization://antigravity-wallpaper-engine)` and
     remind the user to click **Apply** on the **Wallpaper Engine** theme card
     (or pick **Wallpaper Engine** under **Settings > Appearance > Preset**).
     Once selected, subsequent wallpaper switches update live automatically.
