# card-battle-framework

> English | [中文](README.zh-CN.md)

A generic card battle framework with a two-part structure: `framework/` (game-agnostic engine + UI shell) + `card-games/<game>/` (per-game config + entry points). Currently hosts game packages under `card-games/`.

## Prerequisites

- Node.js >= 16 (requires `--experimental-vm-modules`)
- `npm install` (includes `ws` runtime dependency for online battle WebSocket server)

## Framework Commands (Generic Format)

Framework-level commands require specifying the game via `-- <game>`. Without a game, an error is shown with a list of available games:

```bash
npm run <command> -- <game>

# List all available games
npm run games
```

| Command | Purpose |
|---------|---------|
| `npm run games` | List all available games |
| `npm run build:esm -- <game>` | CJS→ESM build |
| `npm run gen:cards -- <game>` | Card pool data generation |
| `npm run desktop -- <game>` | Desktop dev mode |
| `npm run release -- <game>` | Release build |

## Build Commands

| Purpose | Generic Format | crimsonfront Shortcut |
|---------|---------------|----------------------|
| CJS→ESM build | `npm run build:esm -- <game>` | `npm run build:esm:crimsonfront` |
| Card pool generation | `npm run gen:cards -- <game>` | `npm run gen:cards:crimsonfront` |
| Video encryption | `npm run build:videos -- <game>` | `npm run build:videos:crimsonfront` |
| Clean build output | `npm run clean` | - |
| Deep clean (incl. node_modules) | `npm run clean:deep` | - |

- **ESM build**: Converts CJS `.js` files under `framework/engine/` and `card-games/<game>/config/` to ESM `.mjs`, output to corresponding `dist/` directories. Engine is always built alongside.
- **Card pool generation**: Generates `cards.data.mjs` (ESM card pool mirror) from `card-games/<game>/config/cards.js`.
- **Video encryption**: During local dev, original MP4 files are kept. During build/release, MP4s under `card-games/<game>/config/assets/videos/` are XOR-encrypted to `.bin` files. Keys and file manifests are configured in `config/videoCrypt.mjs`. Only encrypted `.bin` files are included in packages.
- The table above uses crimsonfront as an example; new games follow `docs/new_game_guidance/`.

## Development Commands

| Purpose | Command |
|---------|---------|
| Full test suite | `npm test` |
| Single file test | `NODE_OPTIONS='--experimental-vm-modules' npx jest <file> --verbose` |
| crimsonfront CLI smoke test | `npm run crimsonfront` |
| crimsonfront online server | `npm run crimsonfront:server` (WebSocket server, port 8099) |
| Browser run | `python3 -m http.server 8000` → `localhost:8000/card-games/<game>/web/` |
| Desktop dev mode (generic) | `npm run desktop -- <game>` |
| Desktop dev mode (shortcut) | `npm run desktop:crimsonfront` |

- **Desktop dev mode**: Must specify a game; without one, a list of available games is shown.
- **Online battle**: Start `npm run crimsonfront:server` (WS on port 8099), then serve `web/` via a static server, and click "Online Battle" on the home screen to enter the lobby.
- **Desktop mode**: Embeds a WebSocket server — no separate server process needed.

## Release Commands

| Purpose | Generic Format | crimsonfront Shortcut |
|---------|---------------|----------------------|
| Release (specify platform) | `npm run release -- <game> --platform <mac/win>` | `npm run release:crimsonfront` |
| macOS x64 only | `npm run release -- <game> --platform mac --arch x64` | `npm run release:crimsonfront:mac:x64` |
| macOS arm64 only | `npm run release -- <game> --platform mac --arch arm64` | `npm run release:crimsonfront:mac:arm64` |
| macOS Universal | `npm run release -- <game> --platform mac --arch universal` | `npm run release:crimsonfront:mac:universal` |
| Windows only | `npm run release -- <game> --platform win` | `npm run release:crimsonfront:win` |

- Release automatically runs ESM build and video encryption beforehand — no manual pre-step needed.
- Windows builds on macOS/Linux require wine: `brew install --cask wine-stable`.
- Code signing: add `--sign` flag (requires env vars CSC_LINK / APPLE_ID etc.).

## Project Structure

```
card-battle-framework/
├── framework/           # Game-agnostic engine + UI shell
│   ├── engine/          # Battle engine (CJS source + dist/ ESM output)
│   ├── ui/shell/        # UI shell (shell.css / fx.css / boot.js / app.js / screens/)
│   ├── network/         # Network layer (WS server/client/state mirror/chat/reconnect)
│   ├── config/          # Config loader (loadGamePack.js)
│   └── desktop/         # Electron desktop layer (main.js / preload.js / icon-gen.py / icons/)
├── card-games/
│   └── <game>/         # Each game (e.g. crimsonfront)
│       ├── config/      # Cards/effects/rules/theme/presets/FX (incl. videoCrypt.mjs)
│       │   └── assets/
│       │       ├── videos/   # Video assets (MP4 for dev, BIN after build)
│       │       └── cards/    # Card images
│       ├── run.js       # CLI entry
│       ├── server.js    # Online WS server entry (node card-games/<game>/server.js [port])
│       └── web/         # Browser entry
├── tooling/build/       # Build scripts (convert-to-esm / gen-card-data / clean / gen-config / encrypt-videos / release / prepare-assets)
├── dist/                # Desktop release artifacts (dmg / exe)
└── docs/                # Docs + prompts
```

## Path Handling Pattern

The framework uses a unified `appRoot` path handling pattern to ensure resources load correctly in both browser and Electron environments:

- **Browser**: Resource paths use absolute paths (e.g. `/framework/ui/shell/shell.css`), served by a static server.
- **Electron**: `preload.js` injects `window.electronAPI.appRoot` (a `file://` URL of the project root). All absolute paths are automatically prefixed with `appRoot`.

**Path resolution rules:**

| Path Type | Browser | Electron |
|-----------|---------|----------|
| CSS stylesheet | `/framework/ui/shell/shell.css` | `appRoot + /framework/ui/shell/shell.css` |
| JS module | `/card-games/crimsonfront/config/theme.mjs` | `appRoot + /card-games/crimsonfront/config/theme.mjs` |
| Theme image | `/card-games/crimsonfront/config/assets/title_splash.png` | `appRoot + /card-games/crimsonfront/config/assets/title_splash.png` |
| Video resource | `/card-games/crimsonfront/config/assets/videos/*.bin` | `appRoot + /card-games/crimsonfront/config/assets/videos/*.bin` |

**Lesson learned**: Avoid `../` relative path concatenation. Use a unified path handling function that detects the runtime environment to ensure cross-environment consistency.

## New Game Development

See `docs/new_game_guidance/DEVELOPMENT_GUIDE.md` for how to create a new game on this framework.

To add a new game, append scripts to `package.json` (build scripts themselves don't need changes — they auto-discover + filter by CLI arg):

```json
"<game>": "node card-games/<game>/run.js",
"<game>:server": "node card-games/<game>/server.js",
"build:esm:<game>": "npm run build:esm -- <game>",
"gen:cards:<game>": "npm run gen:cards -- <game>",
"desktop:<game>": "npm run desktop -- <game>",
"release:<game>": "npm run release -- <game>"
```
