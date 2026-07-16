const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');

const here = __dirname;
const repoRoot = path.resolve(here, '..', '..');
process.env.APP_ROOT = repoRoot;

function discoverGames() {
  const gamesRoot = path.join(repoRoot, 'card-games');
  if (!fs.existsSync(gamesRoot)) return [];
  return fs.readdirSync(gamesRoot, { withFileTypes: true })
    .filter(d => d.isDirectory() && fs.existsSync(path.join(gamesRoot, d.name, 'config', 'index.js')))
    .map(d => d.name);
}

function validateGame(game) {
  const games = discoverGames();
  if (!game) {
    return { ok: false, error: '请指定游戏名', games };
  }
  if (!games.includes(game)) {
    return { ok: false, error: `游戏 "${game}" 不存在`, games };
  }
  return { ok: true, game };
}

function formatGamesList(games) {
  if (!games.length) return '  (无可用游戏)';
  return games.map(g => `  - ${g}`).join('\n');
}

let wsServer;

function gracefulShutdown(code = 0) {
  try {
    if (wsServer && wsServer.wss) {
      wsServer.wss.close();
    }
  } catch (e) {}
  try {
    const windows = BrowserWindow.getAllWindows();
    for (const win of windows) {
      win.close();
    }
  } catch (e) {}
  setTimeout(() => {
    app.exit(code);
  }, 100);
}

process.on('uncaughtException', (err) => {
  console.error('[main] Uncaught Exception:', err.message);
  console.error(err.stack);
  gracefulShutdown(1);
});

process.on('unhandledRejection', (reason) => {
  console.error('[main] Unhandled Rejection:', reason);
  gracefulShutdown(1);
});

app.on('render-process-gone', (event, webContents, details) => {
  console.error('[main] Render process gone:', details.reason);
  gracefulShutdown(1);
});

app.on('child-process-gone', (event, details) => {
  console.error('[main] Child process gone:', details.reason);
});

function parseArgs(argv) {
  const args = { game: null };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--game' && argv[i + 1]) {
      args.game = argv[i + 1];
    }
  }
  return args;
}

const args = parseArgs(process.argv.slice(2));
const validation = validateGame(args.game);
if (!validation.ok) {
  console.error(`[main] ERROR: ${validation.error}`);
  console.error('[main] 可用游戏：');
  console.error(formatGamesList(validation.games));
  console.error('[main] 使用方式：npm run desktop -- <game>');
  app.exit(1);
}
const gameName = validation.game;

function loadGamePack(name) {
  const configPath = path.join(repoRoot, 'card-games', name, 'config');
  return require(configPath);
}

async function loadTheme(name) {
  const themePath = path.join(repoRoot, 'card-games', name, 'config', 'theme.mjs');
  const module = await import(pathToFileURL(themePath).href);
  return module.default;
}

const pack = loadGamePack(gameName);
const { startWSServer } = require(path.join(repoRoot, 'framework', 'network', 'wsServer'));

async function loadEngine() {
  const enginePath = path.join(repoRoot, 'framework', 'engine', 'dist', 'gameEngine.mjs');
  const module = await import(pathToFileURL(enginePath).href);
  return module;
}

const VIDEO_PATH_PREFIX = `card-games/${gameName}/config/assets/videos/`;

ipcMain.handle('cf:read-asset', (event, rel) => {
  if (typeof rel !== 'string' || rel.includes('..') ||
      !rel.startsWith(VIDEO_PATH_PREFIX)) {
    throw new Error('forbidden asset path');
  }
  return fs.readFileSync(path.join(repoRoot, rel));
});

ipcMain.handle('cf:get-app-root', () => {
  return repoRoot;
});

function createWindow(theme) {
  const appIcon = path.join(repoRoot, 'card-games', gameName, 'config', 'assets', 'app_icon.png');
  const fallbackIcon = path.join(repoRoot, 'card-games', gameName, 'config', 'assets', 'title_splash.png');
  const iconPath = fs.existsSync(appIcon) ? appIcon : fallbackIcon;

  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 1024,
    minHeight: 720,
    webPreferences: {
      preload: path.join(here, 'preload.js'),
      contextIsolation: true,
      autoplayPolicy: 'no-user-gesture-required',
    },
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    title: pack.meta.name || 'Card Battle Framework',
  });

  win.webContents.on('crashed', (event, killed) => {
    console.error('[main] Renderer crashed (killed:', killed + ')');
    gracefulShutdown(1);
  });

  win.webContents.on('did-fail-load', (event, errorCode, errorDescription) => {
    console.error('[main] Page load failed:', errorCode, errorDescription);
  });

  win.webContents.on('console-message', (event, level, message) => {
    console.log('[renderer]', message);
  });

  win.loadFile(path.join(repoRoot, 'card-games', gameName, 'web', 'index.html'));
  win.setMenuBarVisibility(false);
  return win;
}

async function createEnginePack() {
  const engine = await loadEngine();
  return {
    createGame: (config) => engine.createGame(pack, config),
    processCommand: engine.processCommand,
    checkWinner: engine.checkWinner,
    buildDeck: pack.cards.buildDeckFromCardIds,
  };
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', async () => {
    const theme = await loadTheme(gameName);
    createWindow(theme);
  });

  app.whenReady().then(async () => {
    try {
      const [theme, enginePack] = await Promise.all([
        loadTheme(gameName),
        createEnginePack(),
      ]);
      const serverUrl = new URL(theme.online.serverUrl);
      const wsPort = Number(serverUrl.port) || 8099;
      wsServer = startWSServer(wsPort, enginePack);
      createWindow(theme);
    } catch (err) {
      console.error('[main] Failed to initialize:', err.message);
      console.error(err.stack);
      gracefulShutdown(1);
    }
  });

  app.on('window-all-closed', () => {
    if (wsServer && wsServer.wss) wsServer.wss.close();
    app.quit();
  });
}