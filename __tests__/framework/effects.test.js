const { EffectRegistry } = require('../../framework/engine/effects');

describe('EffectRegistry', () => {
  test('execute runs the registered trigger fn', () => {
    const reg = new EffectRegistry();
    reg.register('c1', { battlecry: (state) => { state.hit = true; return state; } });
    const out = reg.execute('c1', 'battlecry', {}, {}, {});
    expect(out.hit).toBe(true);
  });

  test('unregistered card / trigger returns state unchanged', () => {
    const reg = new EffectRegistry();
    const s = { a: 1 };
    expect(reg.execute('nope', 'battlecry', s, {}, {})).toBe(s);
    reg.register('c1', { battlecry: () => ({}) });
    expect(reg.execute('c1', 'deathrattle', s, {}, {})).toBe(s);
  });

  test('two instances are isolated (same cardId, different effects)', () => {
    const a = new EffectRegistry();
    const b = new EffectRegistry();
    a.register('c1', { battlecry: (s) => { s.who = 'A'; return s; } });
    b.register('c1', { battlecry: (s) => { s.who = 'B'; return s; } });
    expect(a.execute('c1', 'battlecry', {}, {}, {}).who).toBe('A');
    expect(b.execute('c1', 'battlecry', {}, {}, {}).who).toBe('B');
  });

  test('getTriggers / has / allCardIds report registered effects', () => {
    const reg = new EffectRegistry();
    reg.register('c1', { battlecry: () => {}, deathrattle: () => {} });
    expect(reg.has('c1', 'battlecry')).toBe(true);
    expect(reg.has('c1', 'onPlay')).toBe(false);
    expect(reg.getTriggers('c1').sort()).toEqual(['battlecry', 'deathrattle']);
    expect(reg.allCardIds()).toEqual(['c1']);
  });
});
