import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '../..');

export function clean({ deep = false, root = ROOT } = {}) {
  const distPath = path.join(root, 'dist');
  if (fs.existsSync(distPath)) {
    fs.rmSync(distPath, { recursive: true, force: true });
    console.log('[OK] deleted dist/');
  } else {
    console.log('[SKIP] dist/ not found');
  }

  let dsCount = 0;
  function rmDSStore(dir) {
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.name === '.DS_Store' && entry.isFile()) {
        fs.rmSync(fullPath);
        dsCount++;
      } else if (entry.isDirectory() && entry.name !== 'node_modules' && entry.name !== '.git' && entry.name !== '.cache') {
        rmDSStore(fullPath);
      }
    }
  }
  rmDSStore(root);
  if (dsCount > 0) {
    console.log(`[OK] deleted ${dsCount} .DS_Store files`);
  } else {
    console.log('[SKIP] no .DS_Store found');
  }

  if (deep) {
    const nmPath = path.join(root, 'node_modules');
    if (fs.existsSync(nmPath)) {
      fs.rmSync(nmPath, { recursive: true, force: true });
      console.log('[OK] deleted node_modules/');
    } else {
      console.log('[SKIP] node_modules/ not found');
    }

    const cachePath = path.join(root, '.cache');
    if (fs.existsSync(cachePath)) {
      fs.rmSync(cachePath, { recursive: true, force: true });
      console.log('[OK] deleted .cache/');
    } else {
      console.log('[SKIP] .cache/ not found');
    }
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const deep = process.argv.includes('--deep');
  clean({ deep });
}