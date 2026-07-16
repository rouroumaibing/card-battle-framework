import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { getCachePaths, checkNpmInstall, checkCache, ensureElectron } from '../../../tooling/build/ensure-electron.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

describe('getCachePaths', () => {
  it('should return correct paths for current platform', () => {
    const paths = getCachePaths();
    expect(Array.isArray(paths)).toBe(true);
    expect(paths.length).toBeGreaterThan(0);
    expect(paths.length).toBe(3);
    const home = process.env.HOME;
    const root = path.join(__dirname, '../../..');
    expect(paths[0]).toBe(path.join(root, '.cache', 'electron'));
    if (process.platform === 'darwin') {
      expect(paths[1]).toBe(path.join(home, 'Library', 'Caches', 'electron'));
    } else if (process.platform === 'win32') {
      const localAppData = process.env.LOCALAPPDATA || path.join(home, 'AppData', 'Local');
      expect(paths[1]).toBe(path.join(localAppData, 'electron', 'Cache'));
    } else {
      expect(paths[1]).toBe(path.join(home, '.cache', 'electron'));
    }
    expect(paths[2]).toBe(path.join(home, '.electron'));
  });
});

describe('checkNpmInstall', () => {
  it('should return "npm" when electron is installed via npm, otherwise null', () => {
    const result = checkNpmInstall();
    if (result !== null) {
      expect(result).toBe('npm');
      const npmPath = path.join(__dirname, '../../..', 'node_modules', 'electron', 'dist');
      expect(fs.existsSync(npmPath)).toBe(true);
    } else {
      expect(result).toBe(null);
    }
  });
});

describe('checkCache', () => {
  it('should return null when version is not provided', () => {
    const result = checkCache();
    expect(result).toBe(null);
  });

  it('should return null when version is empty string', () => {
    const result = checkCache('');
    expect(result).toBe(null);
  });

  it('should return "cache" when cache exists, otherwise null', () => {
    const version = '28.0.0';
    const result = checkCache(version);
    if (result !== null) {
      expect(result).toBe('cache');
    } else {
      expect(result).toBe(null);
    }
  });
});

describe('ensureElectron', () => {
  it('should return object with ok property', async () => {
    const result = await ensureElectron();
    expect(typeof result).toBe('object');
    expect('ok' in result).toBe(true);
    expect(typeof result.ok).toBe('boolean');
  });

  it('should return source property when ok is true', async () => {
    const result = await ensureElectron();
    if (result.ok) {
      expect('source' in result).toBe(true);
      expect(['npm', 'cache', 'download']).toContain(result.source);
    }
  });

  it('should return error property when ok is false', async () => {
    const result = await ensureElectron({ version: '999.999.999' });
    if (!result.ok) {
      expect('error' in result).toBe(true);
      expect(typeof result.error).toBe('string');
      expect('suggestion' in result).toBe(true);
    }
  });
});
