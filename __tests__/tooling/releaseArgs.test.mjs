import { parseArgs } from '../../tooling/build/release.mjs';

describe('release args parsing', () => {
  test('defaults', () => {
    const args = parseArgs([]);
    expect(args.game).toBeNull();
    expect(args.version).toBeNull();
    expect(args.platforms).toEqual(['win', 'mac']);
    expect(args.sign).toBe(false);
    expect(args.clean).toBe(false);
    expect(args.regenAssets).toBe(false);
    expect(args.skipEsm).toBe(false);
  });

  test('custom game and version', () => {
    const args = parseArgs(['mygame', '--version', '1.0.0']);
    expect(args.game).toBe('mygame');
    expect(args.version).toBe('1.0.0');
  });

  test('single platform', () => {
    const args = parseArgs(['--platform', 'mac']);
    expect(args.platforms).toEqual(['mac']);
  });

  test('multiple platforms', () => {
    const args = parseArgs(['--platform', 'win,mac']);
    expect(args.platforms).toEqual(['win', 'mac']);
  });

  test('flags', () => {
    const args = parseArgs(['--sign', '--clean', '--regen-assets', '--skip-esm']);
    expect(args.sign).toBe(true);
    expect(args.clean).toBe(true);
    expect(args.regenAssets).toBe(true);
    expect(args.skipEsm).toBe(true);
  });
});