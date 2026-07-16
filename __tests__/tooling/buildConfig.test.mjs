import { buildConfig } from '../../tooling/build/gen-config.mjs';

describe('buildConfig', () => {
  test('generates config with game parameterization', () => {
    const config = buildConfig({ game: 'crimsonfront', version: '0.2.0', sign: false });
    expect(config.appId).toBe('com.crimsonfront.cardwars');
    expect(config.productName).toBe('赤焦前线');
    expect(config.extraMetadata.version).toBe('0.2.0');
    expect(config.files).toContain('card-games/crimsonfront/**/*');
    expect(config.asarUnpack).toContain('card-games/crimsonfront/config/assets/**/*');
    expect(config.win.icon).toBe('framework/desktop/icons/icon.ico');
    expect(config.mac.icon).toBe('framework/desktop/icons/icon.icns');
  });

  test('uses package.json version when not specified', () => {
    const config = buildConfig({ game: 'crimsonfront' });
    expect(config.extraMetadata).toBeUndefined();
  });
});