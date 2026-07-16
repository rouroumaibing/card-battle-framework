import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');

export function getCachePaths() {
  const paths = [];
  paths.push(path.join(ROOT, '.cache', 'electron'));
  if (process.platform === 'darwin') {
    paths.push(path.join(process.env.HOME, 'Library', 'Caches', 'electron'));
  } else if (process.platform === 'win32') {
    const localAppData = process.env.LOCALAPPDATA || path.join(process.env.HOME, 'AppData', 'Local');
    paths.push(path.join(localAppData, 'electron', 'Cache'));
  } else {
    paths.push(path.join(process.env.HOME, '.cache', 'electron'));
  }
  paths.push(path.join(process.env.HOME, '.electron'));
  return paths;
}

function getNpmElectronPath() {
  return path.join(ROOT, 'node_modules', 'electron', 'dist');
}

export function checkNpmInstall() {
  const distPath = getNpmElectronPath();
  if (!fs.existsSync(distPath)) return null;
  let exePath;
  if (process.platform === 'win32') {
    exePath = path.join(distPath, 'electron.exe');
  } else if (process.platform === 'darwin') {
    exePath = path.join(distPath, 'Electron.app', 'Contents', 'MacOS', 'Electron');
  } else {
    exePath = path.join(distPath, 'electron');
  }
  if (fs.existsSync(exePath)) return 'npm';
  return null;
}

export function checkCache(version) {
  if (!version) return null;
  const cachePaths = getCachePaths();
  const expectedDir = `electron-v${version}-${process.platform}-x64`;
  for (const cachePath of cachePaths) {
    const distPath = path.join(cachePath, expectedDir);
    if (!fs.existsSync(distPath)) continue;
    let exePath;
    if (process.platform === 'win32') {
      exePath = path.join(distPath, 'electron.exe');
    } else if (process.platform === 'darwin') {
      exePath = path.join(distPath, 'Electron.app', 'Contents', 'MacOS', 'Electron');
    } else {
      exePath = path.join(distPath, 'electron');
    }
    if (fs.existsSync(exePath)) return 'cache';
  }
  return null;
}

export async function downloadElectron(version) {
  try {
    const localCache = path.join(ROOT, '.cache', 'electron');
    fs.mkdirSync(localCache, { recursive: true });
    const { download } = await import('@electron/get');
    await download(version, {
      cacheRoot: localCache,
    });
    return 'download';
  } catch (err) {
    throw new Error(err.message);
  }
}

function getElectronVersion() {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf-8'));
  const ver = pkg.devDependencies?.electron || pkg.dependencies?.electron;
  if (!ver) throw new Error('package.json 中未找到 electron 依赖');
  return ver.replace(/^\^|\~/, '');
}

function buildManualDownloadUrl(version) {
  const platform = process.platform === 'win32' ? 'win' : process.platform === 'darwin' ? 'darwin' : 'linux';
  return `https://github.com/electron/electron/releases/download/v${version}/electron-v${version}-${platform}-x64.zip`;
}

export async function ensureElectron({ version: customVersion } = {}) {
  const version = customVersion || getElectronVersion();

  const npmCheck = checkNpmInstall();
  if (npmCheck) {
    return { ok: true, source: 'npm' };
  }

  const cacheCheck = checkCache(version);
  if (cacheCheck) {
    return { ok: true, source: 'cache' };
  }

  try {
    const source = await downloadElectron(version);
    return { ok: true, source };
  } catch (err) {
    const url = buildManualDownloadUrl(version);
    const cacheDir = getCachePaths()[0];
    const suggestion = `\n手动下载方案：\n  1. 下载: ${url}\n  2. 解压到: ${cacheDir}\n  3. 确保目录名为: electron-v${version}-${process.platform}-x64`;
    return { ok: false, error: err.message, suggestion };
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  ensureElectron().then(r => {
    console.log(r.ok ? `OK: ${r.source}` : `FAIL: ${r.error}\n${r.suggestion}`);
    process.exit(r.ok ? 0 : 1);
  });
}