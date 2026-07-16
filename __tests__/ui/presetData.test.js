// __tests__/ui/presetData.test.js — 每游戏每套预设 cardIds 存在于 cards.data 且 deckRules.validate 合法。
// 一致性守卫：防预设漂移。用动态 import（jest node + experimental-vm-modules，测试文件本身仍是 CJS）。
const { discoverGames } = require('../helpers/discoverGames');
const GAMES = discoverGames().map(id => ({ id, minPresets: 3 }));

describe.each(GAMES)('preset consistency — $id', ({ id, minPresets }) => {
  test('每套预设 cardIds 存在于卡池且校验合法', async () => {
    const { createDeckRules } = await import('../../framework/ui/shell/deckRules.mjs');
    const cards = (await import(`../../card-games/${id}/config/cards.data.mjs`)).default;
    const presets = (await import(`../../card-games/${id}/config/presetDecks.mjs`)).default;
    const theme = (await import(`../../card-games/${id}/config/theme.mjs`)).default;
    const idx = new Map(cards.map((c) => [c.id, c]));
    const rules = createDeckRules(theme.deck.rules);
    expect(presets.length).toBeGreaterThanOrEqual(minPresets);
    for (const deck of presets) {
      for (const cid of deck.cardIds) {
        expect(idx.has(cid)).toBe(true);
      }
      const res = rules.validate(deck.cardIds, idx);
      if (!res.valid) throw new Error(`${id}/${deck.id} 不合法：${res.errors.join('；')}`);
    }
  });

  test('预设 id 唯一', async () => {
    const presets = (await import(`../../card-games/${id}/config/presetDecks.mjs`)).default;
    const ids = presets.map((d) => d.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
