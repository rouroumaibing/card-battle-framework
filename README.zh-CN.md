# card-battle-framework

> [English](README.md) | 中文

通用卡牌对战框架，二分结构：`framework/`（游戏无关引擎 + UI 外壳）+ `card-games/<game>/`（每游戏配置 + 入口）。当前承载 `card-games/` 下各游戏包。

## 前置条件

- Node.js ≥ 16（需支持 `--experimental-vm-modules`）
- npm install（含联网运行时依赖 `ws`，用于联网对战 WebSocket 服务器）

## 框架命令（通用格式）

框架级命令需通过 `-- <game>` 指定游戏，未指定时会报错并列出可用游戏：

```bash
npm run <command> -- <game>

# 列出所有可用游戏
npm run games
```

| 命令 | 用途 |
|------|------|
| `npm run games` | 列出所有可用游戏 |
| `npm run build:esm -- <game>` | CJS→ESM 构建 |
| `npm run gen:cards -- <game>` | 卡池数据生成 |
| `npm run desktop -- <game>` | 桌面开发模式 |
| `npm run release -- <game>` | 发布构建 |

## 构建命令

| 用途 | 通用格式 | crimsonfront 快捷 |
|------|----------|------------------|
| CJS→ESM 构建 | `npm run build:esm -- <game>` | `npm run build:esm:crimsonfront` |
| 卡池数据生成 | `npm run gen:cards -- <game>` | `npm run gen:cards:crimsonfront` |
| 视频加密 | `npm run build:videos -- <game>` | `npm run build:videos:crimsonfront` |
| 清理构建产物 | `npm run clean` | - |
| 深度清理（含 node_modules） | `npm run clean:deep` | - |

- ESM 构建：把 `framework/engine/` 和 `card-games/<game>/config/` 下的 CJS `.js` 转为 ESM `.mjs`，输出到对应 `dist/` 目录。engine 始终连带构建。
- 卡池生成：从 `card-games/<game>/config/cards.js` 生成 `cards.data.mjs`（ESM 卡池镜像）。
- 视频加密：本地开发时保存原始 MP4 文件，构建/发布时自动对 `card-games/<game>/config/assets/videos/` 目录下的 MP4 文件执行 XOR 混淆加密为 `.bin`，需在 `config/videoCrypt.mjs` 中配置密钥和文件清单。打包时仅包含加密的 `.bin` 文件。
- 上表以 crimsonfront 为示例；新增游戏按 `docs/new_game_guidance/` 添加。

## 开发命令

| 用途 | 命令 |
|------|------|
| 全量测试 | `npm test` |
| 单文件测试 | `NODE_OPTIONS='--experimental-vm-modules' npx jest <file> --verbose` |
| crimsonfront CLI 冒烟 | `npm run crimsonfront` |
| crimsonfront 联网服务器 | `npm run crimsonfront:server`（WebSocket 服务器，监听 8099） |
| 浏览器运行 | `python3 -m http.server 8000` → `localhost:8000/card-games/<game>/web/` |
| 桌面开发模式（指定游戏） | `npm run desktop -- <game>` |
| 桌面开发模式（快捷） | `npm run desktop:crimsonfront` |

- 桌面开发模式：必须指定游戏，未指定时会列出可用游戏清单。
- 联网对战：先起 `npm run crimsonfront:server`（WS 监听 8099），再用静态服务器打开 `web/`，首页点「联网对战」进入大厅。
- 桌面模式：内嵌 WebSocket 服务器，无需额外启动服务端，直接进入对战。

## 发布命令

| 用途 | 通用格式 | crimsonfront 快捷 |
|------|----------|------------------|
| 发布（指定平台） | `npm run release -- <game> --platform <mac/win>` | `npm run release:crimsonfront` |
| 仅 macOS x64 发布 | `npm run release -- <game> --platform mac --arch x64` | `npm run release:crimsonfront:mac:x64` |
| 仅 macOS arm64 发布 | `npm run release -- <game> --platform mac --arch arm64` | `npm run release:crimsonfront:mac:arm64` |
| macOS Universal 发布 | `npm run release -- <game> --platform mac --arch universal` | `npm run release:crimsonfront:mac:universal` |
| 仅 Windows 发布 | `npm run release -- <game> --platform win` | `npm run release:crimsonfront:win` |

- 发布前会自动执行 ESM 构建和视频加密，无需手动提前运行。
- Windows 构建需在 macOS/Linux 上安装 wine：`brew install --cask wine-stable`。
- 签名：添加 `--sign` 参数开启代码签名（需配置环境变量 CSC_LINK / APPLE_ID 等）。

## 项目结构

```
card-battle-framework/
├── framework/           # 游戏无关引擎 + UI 外壳
│   ├── engine/          # 对战引擎（CJS 源 + dist/ ESM 产物）
│   ├── ui/shell/        # UI 外壳（shell.css / fx.css / boot.js / app.js / screens/）
│   ├── network/         # 联网层（WS 服务器/客户端/状态镜像/聊天/断线重连）
│   ├── config/          # 配置装载（loadGamePack.js）
│   └── desktop/         # Electron 桌面层（main.js / preload.js / icon-gen.py / icons/）
├── card-games/
│   └── <game>/         # 每款游戏（如 crimsonfront）
│       ├── config/      # 卡牌/效果/规则/主题/预设/FX（含 videoCrypt.mjs 视频加密配置）
│       │   └── assets/
│       │       ├── videos/   # 视频资源（本地开发用 MP4，构建后生成 BIN）
│       │       └── cards/    # 卡牌图片
│       ├── run.js       # CLI 入口
│       ├── server.js    # 联网对战 WS 服务器入口（node card-games/<game>/server.js [port]）
│       └── web/         # 浏览器入口
├── tooling/build/       # 构建脚本（convert-to-esm / gen-card-data / clean / gen-config / encrypt-videos / release / prepare-assets）
├── dist/                # 桌面发布产物（dmg / exe）
└── docs/                # 文档 + prompts
```

## 路径处理模式

框架采用统一的 `appRoot` 路径处理模式，确保资源在浏览器和 Electron 环境中均能正确加载：

- **浏览器环境**：资源路径使用绝对路径（如 `/framework/ui/shell/shell.css`），由静态服务器提供服务
- **Electron 环境**：`preload.js` 注入 `window.electronAPI.appRoot`（项目根目录的 `file://` URL），所有绝对路径自动加上 `appRoot` 前缀

**路径处理规则**：

| 路径类型 | 浏览器环境 | Electron 环境 |
|----------|-----------|--------------|
| CSS 样式表 | `/framework/ui/shell/shell.css` | `appRoot + /framework/ui/shell/shell.css` |
| JS 模块 | `/card-games/crimsonfront/config/theme.mjs` | `appRoot + /card-games/crimsonfront/config/theme.mjs` |
| 主题图片 | `/card-games/crimsonfront/config/assets/title_splash.png` | `appRoot + /card-games/crimsonfront/config/assets/title_splash.png` |
| 视频资源 | `/card-games/crimsonfront/config/assets/videos/*.bin` | `appRoot + /card-games/crimsonfront/config/assets/videos/*.bin` |

**经验教训**：避免使用 `../` 相对路径拼凑，应建立统一的路径处理函数，通过环境变量判断运行环境，确保跨环境一致性。

## 新游戏开发

参见 `docs/new_game_guidance/DEVELOPMENT_GUIDE.md` 了解如何在此框架上创建新游戏。

新增游戏时只需在 `package.json` 的 `scripts` 中追加脚本（构建脚本本身不用改，已自动发现 + CLI 参数过滤）：

```json
"<game>": "node card-games/<game>/run.js",
"<game>:server": "node card-games/<game>/server.js",
"build:esm:<game>": "npm run build:esm -- <game>",
"gen:cards:<game>": "npm run gen:cards -- <game>",
"desktop:<game>": "npm run desktop -- <game>",
"release:<game>": "npm run release -- <game>"
```
