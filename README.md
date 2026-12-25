# Antigravity Wallpaper Engine

中文 | [English](README.en.md)

[![Version](https://img.shields.io/badge/version-2.2.0-blue)](package.json)
[![License: MIT](https://img.shields.io/badge/license-MIT-green)](LICENSE)
[![Node.js](https://img.shields.io/badge/node-%3E%3D20-339933)](package.json)
[![Platform](https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux-lightgrey)](#环境要求与兼容性)

将本地 **Steam Wallpaper Engine** 工坊壁纸（含原生 `scene.pkg` / `.tex` 4K 原画、内嵌视频与背景音效解包）、自定义图片/视频文件夹和内置动态 SVG 引入 **Google Antigravity** 的首页（Home）与聊天界面（Chat），并在侧边栏提供一个中英双语可视化工作室（MCP App），支持后台壁纸声音播放、FFmpeg 画面适配与视觉后期滤镜、无缝淡入淡出动态 WebP、液态玻璃配色、动态氛围前景层与播放列表定时轮换。

![Wallpaper Engine Studio 界面预览](assets/studio-preview.jpg)
*图：Antigravity 内的 Wallpaper Engine Studio（MCP App）面板，支持模式/区域切换、搜索筛选与一键应用。*

---

## v2.0 核心能力

1. **Steam Wallpaper Engine 自动发现 + 原生 `scene.pkg` / `.tex` 4K 解包**：
   - Windows 自动读取注册表 Steam 安装路径并解析各盘符 `libraryfolders.vdf`（支持 `steamapps/` 与 `config/` 双路径），定位工坊目录 `431960` 与内置项目；macOS / Linux 自动扫描标准 Steam 目录。
   - 内置纯 TypeScript 的 `PKGV` + `TEXV/TEXB`（含 LZ4 解压、流式大视频提取、DXT1/DXT3/DXT5 DDS 与 RGBA8888 转换）解包器，直接从 `scene.pkg` 提取真 4K/2K 背景原画或内嵌 MP4 视频，不再局限于低清 `preview.jpg`。
2. **后台壁纸声音引擎（`ffplay` 纯音频循环）**：
   - 自动识别视频壁纸原声、Web/Scene 子目录音效以及 `scene.pkg` 内嵌 BGM/雨声，使用 `-nodisp -vn` 无窗口低占用后台循环播放（关闭面板仍持续播放，关闭 Antigravity 自动退出不留残留）。
   - 面板内置迷你音频条（一键开关/静音、0–100% 音量滑块与音轨名显示），支持切换壁纸自动换音轨，也支持配置自定义背景音乐/白噪音。
3. **FFmpeg 画面适配 + 视觉后期滤镜 + 视频无缝循环**：
   - 支持 3 种画面适配比例（`铺满裁剪` / `完整画面 + 柔光模糊衬底` / `居中缩放留边防过度放大`），并自动挖掘 Steam Web 壁纸子目录中的高清原画，彻底解决小图拉伸和窄聊天栏裁切失真。
   - 首页（`home`）与聊天区（`chat`）各自独立支持 **高斯模糊（Blur 0–20）**、**暗化/提亮（Brightness）**、**饱和度（Saturation）**、**电影暗角（Vignette）**，内置聊天区「一键护眼毛玻璃」预设。
   - `.mp4` / `.webm` / `.mov` / `.gif` 自动转为循环动态 `.webp`（默认宽度 `1280px`），支持 **首尾交叉淡入淡出无缝循环（Crossfade Loop）** 并自动阶梯压缩至 Antigravity 4 MiB 上限内。
3. **液态玻璃质感 & 7 套配色基底混搭**：
   - 可在任意壁纸上叠加 `Adaptive 自适应`、`Liquid Glass 液态通透`、`Tokyo Night`、`Catppuccin`、`Nord`、`Vesper`、`Sakura Light` 配色风格，并自由调节 **卡片与侧边栏不透明度（35%–98%）**，全部通过 WCAG AA 对比度校验。
4. **7 种动态 SVG 氛围前景层（`chatColumn`）**：
   - 支持在任意壁纸之上叠加 `极光边缘`、`微闪星海`、`樱花飘落`、`细雨斜落`、`冬日飘雪`、`暖光萤火虫`、`赛博霓虹扫描线` 动态矢量前景层（自动遵循 `prefers-reduced-motion`）。
5. **多播放列表 & 后台定时自动轮换**：
   - 支持创建多个主题播放列表，配置每 `1 / 5 / 15 / 30 / 60` 分钟按顺序或随机自动切换壁纸，支持一键暂停/恢复与顶栏实时倒计时。
6. **高颜值中英双语面板体验**：
   - 顶栏一键 `中 / EN` 切换、点击缩略图弹出 **1280px 高清大图预览（Lightbox）**（含真实分辨率、时长、Steam 工坊链接直达与加入播放列表）、**热门标签云筛选**、**6 种排序方式**、**路径粘贴 / 拖拽单文件快速导入**、以及**一键在系统资源管理器中定位壁纸文件**。

---

## 环境要求与兼容性

| 项目 | 说明 |
| :--- | :--- |
| **宿主** | Google Antigravity（支持 Theme Plugin 与 MCP Apps） |
| **运行时** | Node.js `>= 20` |
| **可选依赖** | `ffmpeg`（与 `ffprobe`，在 `PATH` 中可用时启用视频/GIF 动态 WebP、滤镜、无缝循环、缩略图与 DDS/RGBA 纹理转码；缺失时仍可使用静态图片、原生 PNG/JPG `.tex` 与 SVG） |
| **系统支持** | Windows（已全量实测）、macOS / Linux（跨平台路径扫描与系统文件管理器命令已适配，待实机复验） |
| **网络与数据** | 全本地运行，不向任何外部服务器上传壁纸、路径或配置 |

---

## 快速开始

### 安装前说明
- 插件安装到 `~/.gemini/config/plugins/antigravity-wallpaper-engine/`，状态、缩略图缓存、单文件导入与 `.pkg` 解包缓存存于 Antigravity 插件数据目录。
- 不修改 Antigravity 宿主程序代码，所有壁纸通过官方 Theme Plugin API 渲染。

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
Built dist/server.cjs (870.0 KiB) and dist/app.html (369.8 KiB).
Installed Antigravity Wallpaper Engine plugin to:
  ~/.gemini/config/plugins/antigravity-wallpaper-engine
```

### 2. 首次在 Antigravity 中启用（仅需一次）

1. 打开 **Settings → Appearance → Preset**，选择 **Wallpaper Engine**（或在 Customizations 的 **Wallpaper Engine** 插件页点击主题卡片上的 **Apply**）。
2. 从 Antigravity **左侧边栏** 或 **右侧面板 `+` 菜单** 打开 **Wallpaper Engine**，或直接对 Agent 说：`打开 Wallpaper Engine 面板`。
3. 点击任意壁纸缩略图查看大图，或点 **Apply / Home / Chat** 即可热重载生效。

### 3. 恢复默认与卸载

- **临时恢复默认外观**：在 **Settings → Appearance → Preset** 切回 `Default`。
- **彻底卸载**：在 Customizations 页面卸载 **Wallpaper Engine**，或删除目录 `~/.gemini/config/plugins/antigravity-wallpaper-engine/`。

---

## 对话指令与关键参数

安装后内置 `wallpaper-engine` Skill，可直接在聊天中调用：

- `打开 Wallpaper Engine 面板` → `open_studio`
- `按大小列出我的 Steam Scene 壁纸` → `list_wallpapers`
- `把 D:\Wallpapers\rain.mp4 设为首页动态壁纸` → `apply_wallpaper`
- `把聊天区设为液态玻璃风格，模糊 6、暗化 -0.15 并叠加细雨特效` → `set_options`
- `开启壁纸声音并将音量调到 35%` → `set_audio`
- `开启每 15 分钟随机轮换收藏壁纸` → `set_rotation`
- `随机换一张壁纸` → `next_wallpaper`
- `清空聊天区壁纸` → `clear_wallpaper`

关键默认参数：

| 参数 | 默认值 | 说明 |
| :--- | :--- | :--- |
| `extractScenePkg` | `true` | 自动从 Steam `scene.pkg` 解包 4K/2K 原画或内嵌视频 |
| `crossfadeLoop` | `true` | 视频动态 WebP 首尾 `0.6s` 无缝交叉淡入淡出循环 |
| `durationSec` / `fps` / `maxWidth` | `5s` / `12 fps` / `960 px` | 动态 WebP 默认转码参数（超 4 MiB 自动降档） |
| `homeOpacity` / `chatOpacity` | `0.94` / `0.26`（深色） | 首页与聊天区背景透明度 |
| `themeStyle` / `glassOpacity` | `adaptive` / `0.84` | 配色基底与卡片/侧边栏通透度（范围 `0.35–0.98`） |

---

## 已知限制与排障

### 已知限制
- Antigravity 原生 Theme 壁纸基于图片/SVG 层渲染，不向宿主注入 WebGL 或 `<video>` DOM，因此不支持 Wallpaper Engine WebGL Scene 的实时鼠标交互与音频频谱；对 `scene` 壁纸会自动解包 `scene.pkg` 内的 4K 原画或内嵌 MP4，对 `web` 壁纸回退至高清预览图。
- 受 Antigravity 原生主题上限约束：单张栅格/动态 WebP ≤ 4 MiB、SVG ≤ 512 KiB、单插件最多 32 个主题预设（2 个活跃槽位 + 最多 28 个自定义命名预设）。

### 常见排障
- **点击 Apply 后界面未变**：确认 **Settings → Appearance → Preset** 已选中 **Wallpaper Engine**。
- **未检测到 Steam 路径**：若 Steam 为便携版未写入注册表，可在面板 **来源、导入与预设 → 自定义本地壁纸文件夹** 中添加工坊目录（`...\steamapps\workshop\content\431960`）后点 **重新扫描**。
- **单文件拖拽超 6 MiB**：直接复制文件本地路径粘贴到「单文件快速导入」输入框即可零拷贝导入。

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
    ├── server/
    │   ├── pkg-extractor.ts         # 纯 TS Steam scene.pkg + .tex + LZ4/DDS/MP4 解包器
    │   ├── converter.ts             # FFmpeg 滤镜、无缝循环 WebP、缩略图与 7 套主题配色
    │   ├── scanner.ts               # Windows 注册表 / VDF Steam 探测与本地库扫描
    │   ├── rotator.ts               # 后台播放列表定时自动轮换器
    │   ├── theme-writer.ts          # Theme JSON 写入与 7 种动态 SVG 氛围前景
    │   ├── state.ts / types.ts      # 状态持久化与类型定义
    │   └── index.ts                 # MCP Server（18 工具 + MCP App UI 资源）
    └── ui/                          # 中英双语 Studio UI（Lightbox、筛选排序、导入、轮换）
```

修改源码后运行 `npm run typecheck && npm run dev` 即可完成检查、构建并部署到本机插件目录。

---

## 许可证与致谢

本项目基于 [MIT License](LICENSE) 开源。

### 致谢
- **灵感来源**：[elysia395/dsh-wallpaper-engine](https://github.com/elysia395/dsh-wallpaper-engine)（作者：elysia395）——启发了在 AI 工作台中接入 Steam Wallpaper Engine 本地壁纸库与毛玻璃/播放列表体验的构想；本仓库为面向 Google Antigravity 原生 Theme Plugin 与 MCP App 体系的独立实现，未直接复用其代码。
- **核心开源依赖**：[`@modelcontextprotocol/sdk`](https://github.com/modelcontextprotocol/typescript-sdk)、[`@modelcontextprotocol/ext-apps`](https://github.com/modelcontextprotocol/ext-apps)、[`esbuild`](https://github.com/evanw/esbuild)、[`FFmpeg`](https://ffmpeg.org/)。

---

## Star History

[![Star History Chart](https://api.star-history.com/svg?repos=Alice-Marx/antigravity-wallpaper-engine&type=Date)](https://www.star-history.com/#Alice-Marx/antigravity-wallpaper-engine&Date)
