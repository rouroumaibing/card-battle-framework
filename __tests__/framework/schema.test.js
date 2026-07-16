const { validate } = require('../../framework/config/schema');

function makePack(overrides = {}) {
  return {
    meta: { id: 'test' },
    cards: {
      allCards: [
        { id: 'm1', name: 'M1', faction: 'a', type: 'minion', cost: 1, attack: 1, health: 1 },
        { id: 's1', name: 'S1', faction: 'a', type: 'spell', cost: 2 },
        { id: 'b1', name: 'B1', faction: 'a', type: 'building', cost: 3, health: 4 },
      ],
    },
    rules: { flags: { baseHealth: 20, attackRule: 'clear-board' }, hooks: {} },
    registerEffects: () => {},
    ...overrides,
  };
}

describe('schema.validate', () => {
  test('valid pack passes and returns true', () => {
    expect(validate(makePack())).toBe(true);
  });

  test('missing required card field throws', () => {
    const p = makePack();
    delete p.cards.allCards[0].cost;
    expect(() => validate(p)).toThrow(/missing field: cost/);
  });

  test('invalid card type throws', () => {
    const p = makePack();
    p.cards.allCards[0].type = 'weapon';
    expect(() => validate(p)).toThrow(/invalid type/);
  });

  test('minion without numeric attack throws', () => {
    const p = makePack();
    p.cards.allCards[0].attack = undefined;
    expect(() => validate(p)).toThrow(/attack/);
  });

  test('building without numeric health throws', () => {
    const p = makePack();
    delete p.cards.allCards[2].health;
    expect(() => validate(p)).toThrow(/health/);
  });

  test('unknown flag name throws', () => {
    const p = makePack({ rules: { flags: { nope: 1 }, hooks: {} } });
    expect(() => validate(p)).toThrow(/unknown rule flag: nope/);
  });

  test('flag with wrong type throws', () => {
    const p = makePack({ rules: { flags: { baseHealth: '20' }, hooks: {} } });
    expect(() => validate(p)).toThrow(/must be number/);
  });

  test('flag enum with illegal value throws', () => {
    const p = makePack({ rules: { flags: { attackRule: 'wat' }, hooks: {} } });
    expect(() => validate(p)).toThrow(/attackRule invalid value/);
  });

  test('missing registerEffects throws', () => {
    const p = makePack();
    delete p.registerEffects;
    expect(() => validate(p)).toThrow(/registerEffects/);
  });

  test('unknown rule hook throws', () => {
    const p = makePack({ rules: { flags: { baseHealth: 20 }, hooks: { bogusHook: () => {} } } });
    expect(() => validate(p)).toThrow(/unknown rule hook: bogusHook/);
  });

  test('known rule hook passes', () => {
    const p = makePack({ rules: { flags: { baseHealth: 20 }, hooks: { filterAttackTargets: () => {} } } });
    expect(validate(p)).toBe(true);
  });

  test('non-function hook throws', () => {
    const p = makePack({ rules: { flags: { baseHealth: 20 }, hooks: { getEffectiveCost: 42 } } });
    expect(() => validate(p)).toThrow(/hook getEffectiveCost must be a function/);
  });
});
