# Antigravity Wallpaper Engine

中文 | [English](README.en.md)

[![Version](https://img.shields.io/badge/version-1.0.0-blue)](package.json)
[![License: MIT](https://img.shields.io/badge/license-MIT-green)](LICENSE)
[![Node.js](https://img.shields.io/badge/node-%3E%3D20-339933)](package.json)
[![Platform](https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux-lightgrey)](#环境要求与兼容性)

将本地 **Steam Wallpaper Engine** 工坊壁纸、自定义图片/视频文件夹和内置动态 SVG 引入 **Google Antigravity** 的首页（Home）与聊天界面（Chat），并在侧边栏提供一个可视化的壁纸管理工作室（MCP App），支持自动将视频/GIF 转码为循环动态 WebP 与提取自适应 UI 配色。

![Wallpaper Engine Studio 界面预览](assets/studio-preview.jpg)
*图：Antigravity 内的 Wallpaper Engine Studio（MCP App）面板，支持模式/区域切换、搜索筛选与一键应用。*

---

## 核心能力与使用场景

- **自动发现 Steam Wallpaper Engine 库**：Windows 自动读取注册表 Steam 安装路径并解析各盘符 `libraryfolders.vdf`（支持 `steamapps/` 与 `config/` 双路径），定位工坊目录 `431960` 与内置项目（解析 `project.json` 标题、类型与预览图）；macOS / Linux 自动扫描标准 Steam 目录。
- **视频 / GIF 自动转循环动态 WebP**：调用本机 `ffmpeg` 将 `.mp4` / `.webm` / `.mov` / `.gif` 转为循环动态 `.webp`，内置多档分辨率与帧率回退策略，确保体积严格控制在 Antigravity 的 4 MiB 栅格上限以内。
- **首页与聊天区独立控制**：分别设置 `home` 与 `chat` 的壁纸、透明度（如首页 94%、聊天区 24% 防遮挡文字）和渲染模式（`auto` / `pixelated`），可选叠加聊天阅读栏边缘光效（`chatColumn`）。
- **自适应配色（WCAG AA 对比度校验）**：从当前壁纸主色提取色相，自动合成深色/浅色 UI 配色（`seeds`）与 Prism 语法高亮，也可手动指定强调色。
- **内置 4 款开箱即用动态 SVG**：无需任何外部素材即可直接体验 *Aurora Drift*、*Starfield Nebula*、*Sakura Mist* 与 *Cyber Horizon*。
- **可视化面板 + 自然语言控制**：既可在左侧边栏或右侧面板 `+` 菜单打开 **Wallpaper Engine** 面板点选，也可直接在对话中让 Agent 切换壁纸、调透明度或随机轮换收藏。

---

## 环境要求与兼容性

| 项目 | 说明 |
| :--- | :--- |
| **宿主** | Google Antigravity（支持 Theme Plugin 与 MCP Apps） |
| **运行时** | Node.js `>= 20` |
| **可选依赖** | `ffmpeg`（在 `PATH` 中可用时启用视频/GIF 动态 WebP 转码、图片压缩与缩略图生成；缺失时仍可使用静态图片与 SVG） |
| **系统支持** | Windows（已实测）、macOS / Linux（标准路径扫描与 Node/FFmpeg 流程通用，待跨平台实测） |
| **网络与数据** | 全本地运行，不向任何外部服务器上传壁纸、路径或配置 |

---

## 快速开始

### 安装前说明
- 本插件仅将打包文件安装到本机目录 `~/.gemini/config/plugins/antigravity-wallpaper-engine/`，并在 Antigravity 插件数据目录保存状态与缩略图缓存。
- 不修改 Antigravity 宿主程序代码，所有壁纸通过官方 Theme Plugin 机制渲染，随时可一键切换回默认主题或删除目录卸载。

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

成功构建与安装后的预期输出：
```text
Built dist/server.cjs (808.9 KiB) and dist/app.html (331.1 KiB).
Installed Antigravity Wallpaper Engine plugin to:
  ~/.gemini/config/plugins/antigravity-wallpaper-engine
```

### 2. 首次在 Antigravity 中启用（仅需一次）

1. 打开 **Settings → Appearance → Preset**，选择 **Wallpaper Engine**（或在 Customizations 中的 **Wallpaper Engine** 插件页点击主题卡片上的 **Apply**）。
2. 从 Antigravity **左侧边栏** 或 **右侧面板 `+` 菜单** 打开 **Wallpaper Engine**，或直接对 Agent 说：`打开 Wallpaper Engine 面板`。
3. 在面板中点击任意壁纸卡片上的 **Apply**（或单独点击 **Home** / **Chat**），壁纸与配色会自动热重载生效。

### 3. 恢复默认与卸载

- **临时恢复默认外观**：在 **Settings → Appearance → Preset** 切回 `Default`。
- **彻底卸载**：在 Customizations 页面卸载 **Wallpaper Engine**，或直接删除目录 `~/.gemini/config/plugins/antigravity-wallpaper-engine/`。

---

## 对话指令与关键参数

安装后内置 `wallpaper-engine` Skill，可直接在聊天中调用：

- `打开 Wallpaper Engine 面板` → 调用 `open_studio`
- `列出我的 Steam 壁纸` → 调用 `list_wallpapers`
- `把 D:\Wallpapers\rain.mp4 设为首页动态壁纸` → 调用 `apply_wallpaper`
- `把聊天区壁纸透明度调到 0.2` → 调用 `set_options`
- `随机换一张收藏壁纸` → 调用 `next_wallpaper`
- `清空聊天区壁纸` → 调用 `clear_wallpaper`

视频转码默认值（可在面板 **Appearance & Video** 中调整）：

| 参数 | 默认值 | 说明 |
| :--- | :--- | :--- |
| `durationSec` | `5` 秒 | 截取循环片段时长（范围 `2–12`） |
| `fps` | `12` | 帧率（范围 `6–24`） |
| `maxWidth` | `960` px | 最大宽度（范围 `480–1600`） |
| `quality` | `72` | WebP 编码质量（范围 `35–90`，超 4 MiB 自动降档压缩） |
| `homeOpacity` / `chatOpacity` | `0.94` / `0.24`（深色） | 首页与聊天区默认透明度 |

---

## 已知限制与排障

### 已知限制
- Antigravity 原生 Theme 壁纸基于图片/SVG 渲染，不向宿主注入 WebGL 或 `<video>` DOM，因此不支持 Wallpaper Engine 的交互式 WebGL Scene 鼠标/音频实时联动；对于 `scene` / `web` 类型壁纸，插件会自动回退使用内嵌视频、动态 `preview.gif`（转为动态 WebP）或高清封面静帧。
- Antigravity 限制单张栅格/动态 WebP ≤ 4 MiB、SVG ≤ 512 KiB、单个插件最多 32 个主题预设（本插件保留 2 个活跃槽位 + 最多 28 个自定义命名预设）。

### 常见排障
- **点击 Apply 后界面没有立刻变背景**：检查 **Settings → Appearance → Preset** 是否已选中 **Wallpaper Engine**（Antigravity 不会自动帮用户切换当前激活主题）。
- **没有扫到 Steam 壁纸**：在面板 **Sources & Presets** 中查看自动识别路径；若 Steam 为绿色便携版未写注册表，可直接在 **Custom Local Wallpaper Folders** 中添加工坊目录（如 `...\steamapps\workshop\content\431960`）后点 **Rescan**。
- **视频壁纸提示 FFmpeg 不可用**：安装 FFmpeg 并确保 `ffmpeg` 在系统 `PATH` 中（或设置环境变量 `FFMPEG_PATH`）。

---

## 项目结构与二次开发

```text
antigravity-wallpaper-engine/
├── plugin.json                      # Antigravity 插件清单
├── mcp_config.json                  # MCP Server 启动配置
├── assets/
│   ├── logo.svg                     # 插件图标
│   └── studio-preview.jpg           # 界面效果图
├── skills/wallpaper-engine/SKILL.md # 对话技能说明
├── scripts/
│   ├── build.mjs                    # esbuild 打包单文件 server.cjs 与 app.html
│   └── install.mjs                  # 安装到 ~/.gemini/config/plugins/
└── src/
    ├── server/                      # 扫描器、FFmpeg 转码与配色提取、主题写入、MCP 服务
    └── ui/                          # MCP App 前端界面（@modelcontextprotocol/ext-apps）
```

修改源码后运行 `npm run typecheck && npm run dev` 即可完成类型检查、重新打包并同步部署到本机插件目录。

---

## 许可证与致谢

本项目基于 [MIT License](LICENSE) 开源。

### 致谢
- **灵感来源**：[elysia395/dsh-wallpaper-engine](https://github.com/elysia395/dsh-wallpaper-engine)（作者：elysia395）——启发了在 AI 工作台中接入 Steam Wallpaper Engine 本地壁纸库的想法；本仓库为面向 Google Antigravity 原生 Theme Plugin 与 MCP App 体系的独立实现，未直接复用其代码。
- **核心开源依赖**：[`@modelcontextprotocol/sdk`](https://github.com/modelcontextprotocol/typescript-sdk)、[`@modelcontextprotocol/ext-apps`](https://github.com/modelcontextprotocol/ext-apps)、[`esbuild`](https://github.com/evanw/esbuild)、[`FFmpeg`](https://ffmpeg.org/)。

---

## Star History

[![Star History Chart](https://api.star-history.com/svg?repos=Alice-Marx/antigravity-wallpaper-engine&type=Date)](https://www.star-history.com/#Alice-Marx/antigravity-wallpaper-engine&Date)
