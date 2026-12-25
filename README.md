# Antigravity Wallpaper & Theme Studio

中文 | [English](README.en.md)

[![Version](https://img.shields.io/badge/version-3.0.0-blue)](package.json)
[![License: MIT](https://img.shields.io/badge/license-MIT-green)](LICENSE)
[![Node.js](https://img.shields.io/badge/node-%3E%3D20-339933)](package.json)
[![Platform](https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux-lightgrey)](#环境要求与兼容性)

面向 **Google Antigravity** 的一体化 **壁纸引擎 + 主题工坊** 原生官方插件（零宿主入侵、零修改启动脚本）：在侧边栏内置四语言可视化工作室（MCP App），提供 **14 套大师级玻璃/陶瓷/极简主题皮肤**、**4 档磨砂材质矩阵**、**实时界面预览与 6 色自定义编辑器**，以及完整的 **Steam Wallpaper Engine（含 `scene.pkg` 4K 原画/视频/音频解包）**、**后台壁纸声音**、**FFmpeg 焦点构图与后期滤镜**、**播放列表定时轮换** 与 **星环小猫互动伴侣**。

![Wallpaper & Theme Studio 界面预览](assets/studio-preview.jpg)
*图：Antigravity 内的 Wallpaper & Theme Studio（MCP App）面板，支持壁纸与主题双引擎自由混搭。*

---

## v3.0 核心能力

### 1. 主题工坊（Theme Studio）
- **14 套精选大师主题画廊**（均通过 WCAG AA 对比度校验，支持与任意壁纸自由混搭）：
  - **磨砂与光晕系**：`晶曜玻璃 Crystal Glass`、`丝绒夜色 Velvet Night`、`极光星穹 Aurora Cosmos`、`星昼浅瓷 Daylight Porcelain`、`樱花宣纸 Sakura Washi`
  - **极简与陶瓷系**：`黑曜冷灰 Obsidian Slate`、`暖炭护眼 Warm Charcoal`、`暖雪宣白 Warm Alabaster`、`陶土暖瓷 Ceramic Terracotta`、`丁香薄荷 Lilac Mint`
  - **经典与自适应**：`东京夜雨 Tokyo Night`、`摩卡柔雾 Catppuccin`、`北欧霜蓝 Nord`、`暗黑金橙 Vesper`、`壁纸自适应 Adaptive`、`液态通透 Liquid Glass`
- **四档快捷矩阵**：一键切换 **💎 磨砂材质（晶曜/丝绒/极光/浅瓷）**、**💧 聊天模糊（0/4/8/14）** 与 **🌙 聊天明暗（-20%/-10%/0%/+10%）**。
- **实时微型 Antigravity 预览 + 自定义编辑器**：可视化调整核心 6 色（背景/文字/强调色/链接/行内代码/首页流光）与 4 套代码语法风格，支持 **一键将 9 套独立精选主题装入 Antigravity Preset 菜单**，并支持 **主题 JSON 导出/导入分享**。
- **6 秒一键撤销（Undo）与键盘快捷键**：切壁纸、换主题或清空后 6 秒内可一键撤销复原；按键盘 `1–5` 秒切五大标签页。

### 2. Steam Wallpaper Engine 与本地壁纸引擎
- **Steam 自动发现 + 原生 `scene.pkg` / `.tex` 4K 解包**：Windows 自动读取注册表并解析 `libraryfolders.vdf` 定位工坊 `431960`；内置纯 TypeScript `PKGV` + `TEXV/TEXB`（LZ4 解压、流式大视频提取、DXT1/3/5 DDS 与 RGBA8888 转换）解包器，以及 Web 壁纸子目录高清原画挖掘。
- **焦点构图对齐 + 画面适配比例 + FFmpeg 后期滤镜**：支持 `铺满裁剪` / `完整画面+柔光模糊衬底` / `居中缩放留边` 三种适配模式、**水平/垂直焦点对齐（Focal X / Y）**、独立 Home/Chat 高斯模糊/暗化/饱和度/暗角，以及视频 **首尾 0.6s 无缝交叉淡入淡出动态 WebP**（默认 `1280px`，自动阶梯压至 ≤ 4 MiB）。
- **7 种动态 SVG 氛围前景层（`chatColumn`）**：可在任意静态/动态壁纸上叠加 `极光`、`星海`、`落樱`、`细雨`、`飘雪`、`萤火虫`、`赛博扫描线`。

### 3. 后台壁纸声音引擎
- 自动识别视频原声、Web/Scene 子目录音效与 `scene.pkg` 内嵌 BGM，由后台 `ffplay -nodisp -vn -loop 0` 无窗口低占用循环播放（关闭面板仍持续播放，退出 Antigravity 自动停止）；支持面板迷你音频条（一键静音、0–100% 音量）、切壁纸自动换音轨与自定义 BGM/白噪音。

### 4. 播放列表、定时轮换、多语言与互动伴侣
- **多播放列表 & 定时轮换**：自定义主题播放列表，支持每 `1 / 5 / 15 / 30 / 60` 分钟顺序或随机切换，顶栏实时倒计时与一键暂停/恢复。
- **4 语言界面 + 完整库管理**：顶栏一键切换 `简中 / 繁中 / EN / 日本語`，支持 1280px 高清预览弹窗（Lightbox）、热门标签云、6 种排序、路径粘贴/拖拽单文件导入与一键在系统资源管理器定位文件。
- **✦ 星环小猫伴侣**：面板内可折叠原创 SVG 动画伴侣，支持拍一拍互动语录、WebAudio 轻音效、节日与时段问候以及内置 **25 分钟专注番茄钟**。

---

## 环境要求与兼容性

| 项目 | 说明 |
| :--- | :--- |
| **宿主** | Google Antigravity（纯官方 Theme Plugin + MCP Apps，零宿主注入/零修改启动脚本） |
| **运行时** | Node.js `>= 20` |
| **可选依赖** | 完整版 `FFmpeg`（含 `ffmpeg` / `ffprobe` / `ffplay`，用于动态 WebP、滤镜、焦点构图、缩略图与后台壁纸声音；缺失时主题工坊、静态图与内置动态 SVG 仍完整可用） |
| **系统支持** | Windows（已全量实测）、macOS / Linux（跨平台路径与文件管理器已适配，待实机复验） |
| **网络与数据** | 100% 本地运行，不上传任何壁纸、配置或对话数据 |

---

## 快速开始

### 1. 克隆、构建并安装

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

预期输出：
```text
Built dist/server.cjs (930.5 KiB) and dist/app.html (418.4 KiB).
Installed Antigravity Wallpaper Engine plugin to:
  ~/.gemini/config/plugins/antigravity-wallpaper-engine
```

### 2. 首次在 Antigravity 中启用（仅需一次）

1. 打开 **Settings → Appearance → Preset**，选择 **Wallpaper Engine**（或在 **主题工坊** 点击「一键装入 9 套主题」后直接挑选任意独立皮肤）。
2. 从 Antigravity **左侧边栏** 或 **右侧面板 `+` 菜单** 打开 **Wallpaper & Theme Studio**（或对 Agent 说：`打开 Wallpaper Studio 面板`）。
3. 任意切换壁纸、主题皮肤、磨砂材质、滤镜或背景声音，界面均自动热重载生效。

### 3. 恢复默认与卸载

- **恢复默认外观**：在 **Settings → Appearance → Preset** 切回 `Default`。
- **彻底卸载**：在 Customizations 卸载插件，或删除 `~/.gemini/config/plugins/antigravity-wallpaper-engine/`。

---

## 对话指令（MCP Tools）

安装后内置 `wallpaper-engine` Skill，可直接在聊天中调用（23 个工具全自动注册）：

- `打开壁纸与主题工作室` → `open_studio`
- `切换到晶曜玻璃主题，并装入 9 套精选主题包` → `apply_theme`
- `把 D:\Wallpapers\rain.mp4 设为首页动态壁纸` → `apply_wallpaper`
- `把聊天区设为完整画面+模糊衬底，焦点偏左 35%，模糊 6 并叠加落樱` → `set_options`
- `开启壁纸声音，音量调到 35%` → `set_audio`
- `开启每 15 分钟随机轮换收藏壁纸` → `set_rotation`
- `随机换一张壁纸` / `清空聊天区壁纸` → `next_wallpaper` / `clear_wallpaper`

---

## 已知限制与安全边界

- 本插件严格遵守 Google Antigravity 官方 Theme Plugin 与 MCP App 规范，**不注入 CDP / DOM 脚本、不修改 Antigravity 可执行文件或启动快捷方式**；因此不支持 Wallpaper Engine 实时 WebGL 交互着色器、宿主输入框注入或脱离面板的全局跨窗体桌宠。
- 受 Antigravity 原生主题上限约束：单张栅格/动态 WebP ≤ 4 MiB、SVG ≤ 512 KiB、单插件最多 32 个主题预设。

---

## 许可证与致谢

本项目基于 [MIT License](LICENSE) 开源。

### 致谢（灵感来源，均为独立原创实现）
- **[elysia395/dsh-wallpaper-engine](https://github.com/elysia395/dsh-wallpaper-engine)**（作者：`elysia395`）— 启发了接入本地 Steam Wallpaper Engine 工坊库、毛玻璃可读性与播放列表轮换的构想。
- **[hillarybeasley8876-dot/antigravity-hakimi-theme](https://github.com/hillarybeasley8876-dot/antigravity-hakimi-theme)**（作者：`hillarybeasley8876-dot`）— 启发了「晶曜/丝绒/极光/浅瓷」四档磨砂材质预设、焦点构图对齐（`focalX`）、多语言本地化以及陪伴式互动小宠与番茄钟体验。
- **[RMvdesi/obsidian-prism](https://github.com/RMvdesi/obsidian-prism)**（作者：`RMvdesi`）— 启发了多主题封面画廊、极简黑曜/暖炭/宣白/雾面陶瓷色系美学、6 秒一键撤销（Undo）与快捷键分区导航设计。
- *说明：以上三个项目仅作为产品形态与设计理念灵感参考，本仓库所有代码、SVG 矢量图形与主题配置均为基于 MIT 许可的完全独立原创实现，未复制或复用其源码及受限素材。*
- **核心开源依赖**：[`@modelcontextprotocol/sdk`](https://github.com/modelcontextprotocol/typescript-sdk)、[`@modelcontextprotocol/ext-apps`](https://github.com/modelcontextprotocol/ext-apps)、[`esbuild`](https://github.com/evanw/esbuild)、[`FFmpeg`](https://ffmpeg.org/)。

---

## Star History

[![Star History Chart](https://api.star-history.com/svg?repos=Alice-Marx/antigravity-wallpaper-engine&type=Date)](https://www.star-history.com/#Alice-Marx/antigravity-wallpaper-engine&Date)
