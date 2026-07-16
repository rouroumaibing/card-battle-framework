const path = require('path');
const { loadGamePack, warnDeadTriggers, LIVE_TRIGGERS, DEAD_TRIGGERS } = require('../../framework/config/loadGamePack');
const { EffectRegistry } = require('../../framework/engine/effects');

describe('loadGamePack', () => {
  test('loads crimsonfront and registers effects into a fresh registry', () => {
    const pack = loadGamePack('crimsonfront');
    expect(pack.meta.id).toBe('crimsonfront');
    expect(pack.registry.has('rifleman', 'battlecry')).toBe(true);
    expect(typeof pack.getCardById).toBe('function');
    expect(pack.getCardById('rifleman').id).toBe('rifleman');
  });

  test('two loads produce isolated registries', () => {
    const a = loadGamePack('crimsonfront');
    const b = loadGamePack('crimsonfront');
    expect(a.registry).not.toBe(b.registry);
    a.registry.register('rifleman', { battlecry: () => 'A' });
    expect(b.registry.execute('rifleman', 'battlecry', {}, {}, {})).not.toBe('A');
  });

  test('unknown game id throws', () => {
    expect(() => loadGamePack('does-not-exist')).toThrow();
  });

  test('warnDeadTriggers warns when a dead trigger is registered', () => {
    const reg = new EffectRegistry();
    reg.register('x', { onAttack: () => {} });
    const spy = jest.spyOn(console, 'warn').mockImplementation(() => {});
    warnDeadTriggers(reg);
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });

  test('trigger constants are correct', () => {
    expect(LIVE_TRIGGERS).toEqual(
      expect.arrayContaining(['battlecry', 'onPlay', 'onBuild', 'deathrattle', 'onTurnStart', 'onTurnEnd'])
    );
    expect(DEAD_TRIGGERS).toEqual(expect.arrayContaining(['onAttack', 'aura', 'heroPower']));
  });
});
