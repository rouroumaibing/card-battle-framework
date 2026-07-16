import { clean } from '../../tooling/build/clean.mjs';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

describe('clean', () => {
  let tempDir;

  beforeEach(() => {
    tempDir = path.join(__dirname, '__temp_test_clean');
    fs.rmSync(tempDir, { recursive: true, force: true });
    fs.mkdirSync(path.join(tempDir, 'dist'), { recursive: true });
    fs.mkdirSync(path.join(tempDir, 'sub'), { recursive: true });
    fs.mkdirSync(path.join(tempDir, 'node_modules'), { recursive: true });
    fs.writeFileSync(path.join(tempDir, 'dist', 'test.txt'), 'test');
    fs.writeFileSync(path.join(tempDir, '.DS_Store'), 'mac');
    fs.writeFileSync(path.join(tempDir, 'sub', '.DS_Store'), 'mac');
    fs.writeFileSync(path.join(tempDir, 'node_modules', 'test.js'), 'test');
  });

  afterEach(() => {
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  test('clears dist/ and .DS_Store', () => {
    clean({ root: tempDir });
    expect(fs.existsSync(path.join(tempDir, 'dist'))).toBe(false);
    expect(fs.existsSync(path.join(tempDir, '.DS_Store'))).toBe(false);
    expect(fs.existsSync(path.join(tempDir, 'sub', '.DS_Store'))).toBe(false);
    expect(fs.existsSync(path.join(tempDir, 'node_modules'))).toBe(true);
  });

  test('clears node_modules with --deep', () => {
    clean({ deep: true, root: tempDir });
    expect(fs.existsSync(path.join(tempDir, 'dist'))).toBe(false);
    expect(fs.existsSync(path.join(tempDir, 'node_modules'))).toBe(false);
  });
});