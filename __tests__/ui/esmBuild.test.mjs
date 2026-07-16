import { createRequire } from 'node:module';
import { existsSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { discoverGames } from '../helpers/discoverGames.mjs';

const require = createRequire(import.meta.url);
const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

describe('build:esm 产物', () => {
  const engineFiles = ['rng', 'effects', 'gameEngine', 'aiController'];
  test.each(engineFiles)('framework/engine/dist/%s.mjs 非空', (name) => {
    const p = join(root, 'framework/engine/dist', `${name}.mjs`);
    expect(existsSync(p)).toBe(true);
    expect(statSync(p).size).toBeGreaterThan(0);
  });

  test('dist gameEngine 导出与 CJS 源一致', async () => {
    const cjs = require(join(root, 'framework/engine/gameEngine.js'));
    const esm = await import(join(root, 'framework/engine/dist/gameEngine.mjs'));
    for (const key of Object.keys(cjs)) {
      expect(typeof esm[key]).toBe(typeof cjs[key]);
    }
  });

  test.each(discoverGames())('%s dist rules 非空', (game) => {
    const p = join(root, 'card-games', game, 'config', 'dist/rules.mjs');
    expect(existsSync(p)).toBe(true);
    expect(statSync(p).size).toBeGreaterThan(0);
  });
});
