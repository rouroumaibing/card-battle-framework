import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');

export function discoverGames() {
  const gamesRoot = path.join(ROOT, 'card-games');
  if (!fs.existsSync(gamesRoot)) return [];
  return fs.readdirSync(gamesRoot, { withFileTypes: true })
    .filter(d => d.isDirectory() && fs.existsSync(path.join(gamesRoot, d.name, 'config', 'index.js')))
    .map(d => d.name);
}

export function validateGame(game) {
  const games = discoverGames();
  if (!game) {
    return { ok: false, error: '请指定游戏名', games };
  }
  if (!games.includes(game)) {
    return { ok: false, error: `游戏 "${game}" 不存在`, games };
  }
  return { ok: true, game };
}

export function formatGamesList(games) {
  if (!games.length) return '  (无可用游戏)';
  return games.map(g => `  - ${g}`).join('\n');
}

const isMain = process.argv[1]
  && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const games = discoverGames();
  console.log('可用游戏：');
  console.log(formatGamesList(games));
}