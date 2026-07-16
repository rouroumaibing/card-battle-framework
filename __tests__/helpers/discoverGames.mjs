import { readdirSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

export function discoverGames() {
  const gamesRoot = join(__dirname, '..', '..', 'card-games');
  return readdirSync(gamesRoot, { withFileTypes: true })
    .filter(d => d.isDirectory() && existsSync(join(gamesRoot, d.name, 'config', 'cards.js')))
    .map(d => d.name);
}
