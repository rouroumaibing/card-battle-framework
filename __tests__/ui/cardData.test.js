// __tests__/ui/cardData.test.js — 锁 cards.js(真源) 与 cards.data.mjs(镜像) 不漂移。
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const ROOT = path.join(__dirname, '..', '..');
const GAMES_ROOT = path.join(ROOT, 'card-games');
// 与 gen-card-data.mjs 一致：自动发现所有含 config/cards.js 的游戏目录，确保锁覆盖全部游戏。
const GAMES = fs.readdirSync(GAMES_ROOT, { withFileTypes: true })
  .filter((d) => d.isDirectory() && fs.existsSync(path.join(GAMES_ROOT, d.name, 'config', 'cards.js')))
  .map((d) => d.name);

// toEqual 已忽略 undefined 键；此处 normalize 主要统一 JSON 可序列化语义（与镜像生成一致）。
function normalize(x) { return JSON.parse(JSON.stringify(x)); }

describe('card data mirror stays in sync with cards.js', () => {
  test('discovers at least one game pack', () => {
    expect(GAMES.length).toBeGreaterThan(0);
  });
  for (const game of GAMES) {
    test(`${game}: cards.data.mjs matches cards.js (else run npm run gen:cards)`, async () => {
      const { allCards } = require(path.join(GAMES_ROOT, game, 'config', 'cards.js'));
      const url = pathToFileURL(path.join(GAMES_ROOT, game, 'config', 'cards.data.mjs')).href;
      const mirror = (await import(url)).default;
      expect(mirror).toEqual(normalize(allCards));
    });
  }
});
