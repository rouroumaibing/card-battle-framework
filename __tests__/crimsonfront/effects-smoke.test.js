const { EffectRegistry } = require('../../framework/engine/effects');
const { registerAllEffects } = require('../../card-games/crimsonfront/config/effects');
const { getCardById, allCards } = require('../../card-games/crimsonfront/config/cards');

describe('crimsonfront effects registration', () => {
  test('registerAllEffects(registry) registers into the passed instance', () => {
    const reg = new EffectRegistry();
    registerAllEffects(reg);
    expect(reg.has('rifleman', 'battlecry')).toBe(true);
    expect(reg.has('conscript', 'battlecry')).toBe(true);
    expect(reg.has('demo_truck', 'deathrattle')).toBe(true);
  });

  test('every registered cardId exists in allCards', () => {
    const reg = new EffectRegistry();
    registerAllEffects(reg);
    const ids = new Set(allCards.map((c) => c.id));
    for (const id of reg.allCardIds()) {
      expect(ids.has(id)).toBe(true);
    }
  });

  test('a fresh registry has no crimsonfront effects (instance isolation)', () => {
    const reg = new EffectRegistry();
    expect(reg.has('rifleman', 'battlecry')).toBe(false);
  });
});
