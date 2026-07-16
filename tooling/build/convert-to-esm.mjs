// tooling/build/convert-to-esm.mjs — 轻量 CJS→ESM 转换（不引打包器）
// 用法：node tooling/build/convert-to-esm.mjs <game>
import fs from 'fs';
import path from 'path';
import { readdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateGame, formatGamesList } from './discover-games.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, '..', '..');
const gamesRoot = join(repoRoot, 'card-games');

// engine 始终构建（游戏依赖引擎产物）
const ENGINE_GROUP = { src: 'framework/engine', out: 'framework/engine/dist', only: null };

// CLI 参数：node tooling/build/convert-to-esm.mjs <game>
const targetGame = process.argv[2] || null;

const gameResult = validateGame(targetGame);
if (!gameResult.ok) {
  console.error(`[build:esm] ERROR: ${gameResult.error}`);
  console.error('[build:esm] 可用游戏：');
  console.error(formatGamesList(gameResult.games));
  console.error('[build:esm] 使用方式：npm run build:esm -- <game>');
  process.exit(1);
}

// 自动发现游戏组（与 gen-card-data.mjs 同逻辑），按参数过滤
const gameGroups = readdirSync(gamesRoot, { withFileTypes: true })
  .filter((d) => d.isDirectory() && existsSync(join(gamesRoot, d.name, 'config', 'cards.js')))
  .filter((d) => !targetGame || d.name === targetGame)
  .map((d) => ({
    src: `card-games/${d.name}/config`,
    out: `card-games/${d.name}/config/dist`,
    only: ['cards.js', 'rules.js', 'effects.js', 'meta.js'],
  }));

const GROUPS = [ENGINE_GROUP, ...gameGroups];

function convert(code) {
  const imports = [];
  // 解构 require：const { a, b } = require('./x')（含 gameEngine 函数体内对 aiController 的惰性解构 require，
  // 会被提升为顶层 import；aiController 不反向依赖 gameEngine，无循环导入，运行时安全）。
  // 本仓所有被转文件的 require 均为此解构形态，故不处理非解构 `const x = require('./y')`：
  // 对 default-导出模块（rules/meta/index）namespace 导入会静默错取（拿到 namespace 而非对象），
  // 需要时再针对具体源写正确实现。
  code = code.replace(/const\s*\{([^}]+)\}\s*=\s*require\(['"]\.\/([^'"]+)['"]\);?/g, (m, named, mod) => {
    const names = named.split(',').map((s) => s.trim());
    imports.push(`import { ${names.join(', ')} } from './${mod}.mjs';`);
    return '';
  });
  // module.exports = {...} 处理：需区分两种形态
  //   (a) 名称列表  module.exports = { createGame, processCommand }  → export { createGame, processCommand };
  //   (b) 对象字面量 module.exports = { flags: {...}, hooks: {...} }  → export default { ... };
  // crimson 原正则用 [^}]+ 只到第一个 } 截断，无法处理嵌套对象（rules/meta 数据导出），故这里用括号配平。
  let trailingExport = '';
  const meIdx = code.search(/module\.exports\s*=\s*\{/);
  if (meIdx !== -1) {
    const braceStart = code.indexOf('{', meIdx);
    let depth = 0;
    let end = -1;
    for (let i = braceStart; i < code.length; i++) {
      if (code[i] === '{') depth++;
      else if (code[i] === '}') {
        depth--;
        if (depth === 0) { end = i; break; }
      }
    }
    if (end !== -1) {
      let after = end + 1;
      if (code[after] === ';') after++;
      const inner = code.slice(braceStart + 1, end);
      // 纯逗号分隔标识符列表 → 名称导出；否则视为对象字面量 → 默认导出
      const isNameList = /^[\s,]*[A-Za-z_$][\w$]*(\s*,\s*[A-Za-z_$][\w$]*)*\s*,?\s*$/.test(inner);
      if (isNameList) {
        const names = inner.split(',').map((s) => s.trim()).filter(Boolean);
        trailingExport = `\nexport { ${names.join(', ')} };`;
        code = code.slice(0, meIdx) + code.slice(after);
      } else {
        // 原样保留对象字面量与其后的分号，仅把 `module.exports =` 换成 `export default`
        code = code.slice(0, meIdx) + 'export default ' + code.slice(braceStart);
      }
    }
  }
  return imports.join('\n') + '\n\n' + code.trim() + '\n' + trailingExport;
}

for (const g of GROUPS) {
  fs.mkdirSync(g.out, { recursive: true });
  const files = (g.only || fs.readdirSync(g.src)).filter((f) => f.endsWith('.js') && !f.endsWith('.test.js'));
  for (const f of files) {
    const esm = convert(fs.readFileSync(path.join(g.src, f), 'utf-8'));
    fs.writeFileSync(path.join(g.out, f.replace('.js', '.mjs')), esm);
    console.log(`Converted: ${g.src}/${f} → ${g.out}/${f.replace('.js', '.mjs')}`);
  }
}
