import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const req = createRequire(import.meta.url);

function loadGamePack(game) {
  const configPath = path.join(ROOT, 'card-games', game, 'config', 'index.js');
  return req(configPath);
}

export function buildConfig({ game, version, sign, arch } = {}) {
  const pack = loadGamePack(game);
  const meta = pack.meta;

  return {
    appId: `com.${meta.id}.cardwars`,
    productName: meta.name,
    directories: { output: 'dist', buildResources: 'tooling/build' },
    files: [
      'framework/ui/**/*',
      'framework/engine/dist/**/*',
      'framework/network/**/*',
      'framework/config/**/*',
      'framework/desktop/**/*',
      `card-games/${game}/**/*`,
      `!card-games/${game}/config/assets/videos/*.mp4`,
      'tooling/build/dmg-background.png',
      'tooling/build/nsis-header.bmp',
      'tooling/build/nsis-sidebar.bmp',
      'package.json',
    ],
    asar: true,
    asarUnpack: [
      `card-games/${game}/config/assets/**/*`,
      `card-games/${game}/config/dist/**/*`,
    ],
    ...(version ? { extraMetadata: { version } } : {}),
    win: {
      target: [
        { target: 'nsis', arch: ['x64'] },
        { target: 'portable', arch: ['x64'] },
      ],
      icon: 'framework/desktop/icons/icon.ico',
    },
    mac: {
      target: [{ target: 'dmg', arch: arch || ['x64'] }],
      icon: 'framework/desktop/icons/icon.icns',
      identity: sign ? undefined : null,
    },
    dmg: {
      artifactName: `${meta.productName || meta.name}-${version || '${version}'}-${'${arch}'}.dmg`,
    },
    nsis: {
      oneClick: false,
      allowToChangeInstallationDirectory: true,
      createDesktopShortcut: true,
      createStartMenuShortcut: true,
      shortcutName: `${meta.name}卡牌战争`,
      artifactName: `${meta.productName || meta.name}-Setup-${version || '${version}'}-${'${arch}'}.exe`,
      installerHeader: 'tooling/build/nsis-header.bmp',
      installerSidebar: 'tooling/build/nsis-sidebar.bmp',
      installerLanguages: ['en_US', 'zh_CN'],
      multiLanguageInstaller: true,
    },
    portable: { artifactName: `${meta.productName || meta.name}-Portable-${version || '${version}'}-${'${arch}'}.exe` },
  };
}

const isMain = process.argv[1]
  && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const yaml = (await import('js-yaml')).default;
  fs.writeFileSync('electron-builder.yml', yaml.dump(buildConfig({ game: 'crimsonfront' })), 'utf-8');
  console.log('electron-builder.yml generated');
}