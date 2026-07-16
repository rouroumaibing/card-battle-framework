import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { execFileSync, spawnSync } from 'child_process';
import { buildConfig } from './gen-config.mjs';
import { ensureElectron } from './ensure-electron.mjs';
import { ensureSystemDeps } from './ensure-system-deps.mjs';
import { validateGame, formatGamesList } from './discover-games.mjs';

function xorBytes(bytes, key) {
  const kb = typeof key === 'string' ? new TextEncoder().encode(key) : key;
  const out = new Uint8Array(bytes.length);
  const klen = kb.length;
  for (let i = 0; i < bytes.length; i++) out[i] = bytes[i] ^ kb[i % klen];
  return out;
}

function encryptVideos({ game }) {
  const VIDEO_XOR_KEY = 'cf-tactical-video-xor-2026-key!!';
  const videosDir = path.join(ROOT, 'card-games', game, 'config', 'assets', 'videos');
  if (!fs.existsSync(videosDir)) {
    warn(`视频目录不存在: ${videosDir}`);
    return;
  }
  const mp4Files = fs.readdirSync(videosDir).filter(f => f.endsWith('.mp4'));
  if (!mp4Files.length) {
    warn(`视频目录中无 MP4 文件: ${videosDir}`);
    return;
  }
  log(`加密视频文件（${mp4Files.length} 个）...`);
  for (const mp4File of mp4Files) {
    const mp4Path = path.join(videosDir, mp4File);
    const binFile = mp4File.replace('.mp4', '.bin');
    const binPath = path.join(videosDir, binFile);
    const buf = fs.readFileSync(mp4Path);
    const encrypted = xorBytes(buf, VIDEO_XOR_KEY);
    fs.writeFileSync(binPath, encrypted);
    log(`  ${mp4File} → ${binFile}`);
  }
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');

export function parseArgs(argv) {
  const args = {
    game: null,
    version: null,
    platforms: ['win', 'mac'],
    arch: 'all',
    sign: false,
    clean: false,
    regenAssets: false,
    skipEsm: false,
  };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--version' && argv[i + 1]) {
      args.version = argv[i + 1];
      i++;
    } else if (argv[i] === '--platform' && argv[i + 1]) {
      args.platforms = String(argv[i + 1] || '').split(',').map(s => s.trim()).filter(Boolean);
      i++;
    } else if (argv[i] === '--arch' && argv[i + 1]) {
      args.arch = argv[i + 1];
      i++;
    } else if (argv[i] === '--sign') {
      args.sign = true;
    } else if (argv[i] === '--clean') {
      args.clean = true;
    } else if (argv[i] === '--regen-assets') {
      args.regenAssets = true;
    } else if (argv[i] === '--skip-esm') {
      args.skipEsm = true;
    } else if (!argv[i].startsWith('--')) {
      args.game = argv[i];
    }
  }
  return args;
}

function log(msg) { console.log(`[release] ${msg}`); }
function warn(msg) { console.warn(`[release] WARN: ${msg}`); }

function have(cmd) {
  return spawnSync('which', [cmd], { encoding: 'utf-8' }).status === 0;
}

function ensureDeps() {
  const need = ['electron-builder', 'js-yaml']
    .filter(d => !fs.existsSync(path.join(ROOT, 'node_modules', d)));
  if (need.length) {
    log(`安装缺失 devDeps: ${need.join(', ')}...`);
    execFileSync('npm', ['install', '--save-dev', ...need], { cwd: ROOT, stdio: 'inherit' });
  }
}

function ensureIcons({ game, regen }) {
  const iconDir = path.join(ROOT, 'framework', 'desktop', 'icons');
  const ico = path.join(iconDir, 'icon.ico');
  const icns = path.join(iconDir, 'icon.icns');
  if (!regen && fs.existsSync(ico) && fs.existsSync(icns)) return;

  const iconSource = path.join(ROOT, 'card-games', game, 'config', 'assets', 'app_icon.png');
  const splashSource = path.join(ROOT, 'card-games', game, 'config', 'assets', 'title_splash.png');
  const src = fs.existsSync(iconSource) ? iconSource : splashSource;

  if (!fs.existsSync(src)) {
    warn(`图标源图不存在: ${iconSource} 且 ${splashSource} 也不存在，跳过图标生成`);
    return;
  }

  if (!fs.existsSync(iconSource)) {
    warn(`app_icon.png 不存在，使用 title_splash.png 生成图标`);
  }

  log(`生成图标 ← ${path.relative(ROOT, src)} ...`);
  fs.mkdirSync(iconDir, { recursive: true });
  const r = spawnSync('python3', ['framework/desktop/icon-gen.py', src, iconDir], { cwd: ROOT, stdio: 'inherit' });
  if (r.status !== 0) throw new Error('icon-gen.py 失败，请确认 python3 + Pillow（pip install Pillow）');
}

function ensureInstallerAssets({ game, platforms, regen }) {
  const needMac = platforms.includes('mac');
  const needWin = platforms.includes('win');
  const dmgBg = fs.existsSync(path.join(ROOT, 'tooling/build/dmg-background.png'));
  const winBmp = fs.existsSync(path.join(ROOT, 'tooling/build/nsis-header.bmp'))
    && fs.existsSync(path.join(ROOT, 'tooling/build/nsis-sidebar.bmp'));
  if (!regen && (!needMac || dmgBg) && (!needWin || winBmp)) return;

  const splashSource = path.join(ROOT, 'card-games', game, 'config', 'assets', 'title_splash.png');
  if (!fs.existsSync(splashSource)) {
    warn(`splash 源图不存在: ${splashSource}，跳过安装器装饰图生成`);
    return;
  }

  log('生成安装器装饰图 ← splash ...');
  const r = spawnSync('python3', ['tooling/build/prepare-assets.py', splashSource], { cwd: ROOT, stdio: 'inherit' });
  if (r.status !== 0) throw new Error('prepare-assets.py 失败，请确认 python3 + Pillow');
}

async function buildPlatform(name, config) {
  const { build, Platform } = await import('electron-builder');
  const target = name === 'mac' ? Platform.MAC.createTarget() : Platform.WINDOWS.createTarget();
  return build({ targets: target, config });
}

export async function main() {
  const args = parseArgs(process.argv.slice(2));
  
  const gameResult = validateGame(args.game);
  if (!gameResult.ok) {
    console.error(`[release] ERROR: ${gameResult.error}`);
    console.error('[release] 可用游戏：');
    console.error(formatGamesList(gameResult.games));
    console.error('[release] 使用方式：npm run release -- <game>');
    process.exit(1);
  }
  const { game } = gameResult;
  
  const results = [];
  const skipped = [];

  fs.rmSync(path.join(ROOT, 'dist'), { recursive: true, force: true });
  log('已清空 dist/');

  ensureDeps();

  log('检查 Electron ...');
  const electronResult = await ensureElectron();
  if (!electronResult.ok) {
    console.error(`[release] ERROR: ${electronResult.error}`);
    if (electronResult.suggestion) {
      console.error(electronResult.suggestion);
    }
    process.exit(1);
  }
  log(`Electron 就绪（来源: ${electronResult.source}）`);

  ensureIcons({ game, regen: args.regenAssets });
  ensureInstallerAssets({ game, platforms: args.platforms, regen: args.regenAssets });

  log('检查系统依赖 ...');
  const depsResult = ensureSystemDeps(args.platforms);
  if (!depsResult.ok) {
    console.error('[release] ERROR: 系统依赖安装失败：');
    for (const err of depsResult.errors) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }
  if (depsResult.installed.length) {
    log(`已安装系统依赖：${depsResult.installed.join(', ')}`);
  }
  let platforms = [...args.platforms];

  if (!args.skipEsm) {
    log(`构建 ESM 包装层（${game}）...`);
    execFileSync('node', ['tooling/build/convert-to-esm.mjs', game], { cwd: ROOT, stdio: 'inherit' });
  }

  encryptVideos({ game });

  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf-8'));
  const version = args.version || pkg.version;
  log(`版本：${version}${args.version ? '（覆盖）' : '（package.json）'}`);

  if (args.sign) log('已开启签名 — 从环境变量读取证书（CSC_LINK / APPLE_ID ...）');
  else warn('未签名产物 — macOS Gatekeeper / Windows SmartScreen 会提示用户。');

  const archConfig = {
    'x64': ['x64'],
    'arm64': ['arm64'],
    'universal': ['x64', 'arm64', 'universal'],
    'all': ['x64', 'arm64'],
  };

  for (const name of platforms) {
    if (name === 'mac') {
      const archs = archConfig[args.arch] || ['x64'];
      for (const arch of archs) {
        try {
          log(`构建 ${name} ${arch} ...`);
          const config = buildConfig({ game, version, sign: args.sign, arch });
          await buildPlatform(name, config);
          results.push({ name: `${name}-${arch}`, ok: true });
        } catch (err) {
          results.push({ name: `${name}-${arch}`, ok: false, error: err.message });
        }
      }
    } else {
      try {
        log(`构建 ${name} ...`);
        const config = buildConfig({ game, version, sign: args.sign });
        await buildPlatform(name, config);
        results.push({ name, ok: true });
      } catch (err) {
        results.push({ name, ok: false, error: err.message });
      }
    }
  }

  console.log('\n=== 发布汇总 ===');
  for (const r of results) console.log(r.ok ? `[OK]   ${r.name}` : `[FAIL] ${r.name} — ${r.error}`);
  for (const s of skipped) console.log(`[SKIP] ${s}`);
  const distDir = path.join(ROOT, 'dist');
  const artifacts = fs.existsSync(distDir)
    ? fs.readdirSync(distDir).filter(f => /\.(dmg|exe)$/.test(f)) : [];
  if (artifacts.length) {
    console.log('\ndist/ 产物：');
    for (const a of artifacts) console.log(`  ${a}`);
  }
  if (results.some(r => !r.ok)) process.exitCode = 1;
}

const isMain = process.argv[1]
  && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  main().catch(err => { console.error(`[release] fatal: ${err.message}`); process.exit(1); });
}