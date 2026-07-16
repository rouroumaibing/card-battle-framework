// tooling/build/gen-card-data.mjs — 从 card-games/<game>/config/cards.js 生成 ESM 卡池镜像。
// 用法：node tooling/build/gen-card-data.mjs <game>
import { readdirSync, existsSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';
import { validateGame, formatGamesList } from './discover-games.mjs';

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
const gamesRoot = join(here, '..', '..', 'card-games');

const targetGame = process.argv[2] || null;

const gameResult = validateGame(targetGame);
if (!gameResult.ok) {
  console.error(`[gen:cards] ERROR: ${gameResult.error}`);
  console.error('[gen:cards] 可用游戏：');
  console.error(formatGamesList(gameResult.games));
  console.error('[gen:cards] 使用方式：npm run gen:cards -- <game>');
  process.exit(1);
}

const games = readdirSync(gamesRoot, { withFileTypes: true })
  .filter((d) => d.isDirectory() && existsSync(join(gamesRoot, d.name, 'config', 'cards.js')))
  .filter((d) => !targetGame || d.name === targetGame)
  .map((d) => d.name);

for (const game of games) {
  const { allCards } = require(join(gamesRoot, game, 'config', 'cards.js'));
  const outPath = join(gamesRoot, game, 'config', 'cards.data.mjs');
  const body =
    `// 自动生成，请勿手改。源：card-games/${game}/config/cards.js\n` +
    `// 重新生成：npm run gen:cards\n` +
    `export default ${JSON.stringify(allCards, null, 2)};\n`;
  writeFileSync(outPath, body, 'utf8');
  console.log(`generated card-games/${game}/config/cards.data.mjs (${allCards.length} cards)`);
}
