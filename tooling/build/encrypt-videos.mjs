#!/usr/bin/env node
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
import { validateGame, formatGamesList } from './discover-games.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const req = createRequire(import.meta.url);

function parseArgs(argv) {
  const args = { game: null, src: null };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--src' && argv[i + 1]) {
      args.src = argv[i + 1];
    } else if (!argv[i].startsWith('--')) {
      args.game = argv[i];
    }
  }
  return args;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  
  const gameResult = validateGame(args.game);
  if (!gameResult.ok) {
    console.error(`[build:videos] ERROR: ${gameResult.error}`);
    console.error('[build:videos] 可用游戏：');
    console.error(formatGamesList(gameResult.games));
    console.error('[build:videos] 使用方式：npm run build:videos -- <game>');
    process.exit(1);
  }
  const gameName = gameResult.game;

  const videoCryptPath = path.join(ROOT, 'card-games', gameName, 'config', 'videoCrypt.mjs');
  if (!fs.existsSync(videoCryptPath)) {
    console.log(`[SKIP] ${gameName}: videoCrypt.mjs not found, no videos to encrypt`);
    return;
  }

  const { SPELL_VIDEO, xorBytes, VIDEO_XOR_KEY } = req(videoCryptPath);

  const srcDir = args.src || path.join(ROOT, 'video');
  if (!fs.existsSync(srcDir)) {
    console.log(`[SKIP] ${gameName}: source video directory not found at ${srcDir}`);
    return;
  }

  const outDir = path.join(ROOT, 'card-games', gameName, 'config', 'assets', 'videos');
  fs.mkdirSync(outDir, { recursive: true });

  const k = typeof VIDEO_XOR_KEY === 'string' ? new TextEncoder().encode(VIDEO_XOR_KEY) : VIDEO_XOR_KEY;
  let count = 0;

  for (const [cardId, fileName] of Object.entries(SPELL_VIDEO)) {
    const srcName = fileName.replace(/\.bin$/, '.mp4');
    const srcPath = path.join(srcDir, srcName);
    if (!fs.existsSync(srcPath)) {
      console.error(`[skip] ${cardId}: source not found at ${srcPath}`);
      continue;
    }
    const plain = new Uint8Array(fs.readFileSync(srcPath));
    const enc = xorBytes(plain, k);
    const outPath = path.join(outDir, fileName);
    fs.writeFileSync(outPath, Buffer.from(enc));

    const back = xorBytes(new Uint8Array(fs.readFileSync(outPath)), k);
    if (Buffer.compare(Buffer.from(back), Buffer.from(plain)) !== 0) {
      throw new Error(`round-trip mismatch for ${fileName}`);
    }
    console.log(`[ok] ${srcName} -> card-games/${gameName}/config/assets/videos/${fileName} (${enc.length} bytes)`);
    count++;
  }

  console.log(`encrypted ${count} video(s) for ${gameName}`);
  if (count === 0) process.exitCode = 1;
}

main();