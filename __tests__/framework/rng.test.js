const { SeededRNG } = require('../../framework/engine/rng');

describe('SeededRNG', () => {
  test('same seed yields same sequence', () => {
    const a = new SeededRNG(12345);
    const b = new SeededRNG(12345);
    for (let i = 0; i < 10; i++) expect(a.next()).toBe(b.next());
  });

  test('nextInt stays within [min, max)', () => {
    const r = new SeededRNG(7);
    for (let i = 0; i < 100; i++) {
      const v = r.nextInt(3, 8);
      expect(v).toBeGreaterThanOrEqual(3);
      expect(v).toBeLessThan(8);
    }
  });

  test('shuffle does not mutate input and is deterministic', () => {
    const input = [1, 2, 3, 4, 5];
    const copy = [...input];
    const s1 = new SeededRNG(99).shuffle(input);
    const s2 = new SeededRNG(99).shuffle(input);
    expect(input).toEqual(copy);
    expect(s1).toEqual(s2);
  });

  test('clone continues the same stream', () => {
    const r = new SeededRNG(42);
    r.next(); r.next();
    const c = r.clone();
    expect(c.next()).toBe(r.next());
  });
});
