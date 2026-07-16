# 新游戏开发指导（DEVELOPMENT_GUIDE）

> 在已就绪的 card-battle-framework 骨架之上，手动创建一个新游戏包的完整分步教程。
> 框架契约详见 `docs/prompts/FRAMEWORK_DESIGN_PROMPT.md`（§3 game-pack 契约 / §4 UI 主题 / §5 FX / §7 入口接线）。
>
> 共享 UI 测试通过 `__tests__/helpers/discoverGames.js` 自动发现 `card-games/` 下的游戏包，新增/删除游戏无需手改共享测试。

---

## 1. 前置条件

- `framework/` 骨架已就绪（引擎 `framework/engine/`、配置装载 `framework/config/`、UI 外壳 `framework/ui/shell/` 均已可用）。
- Node.js ≥ 16（推荐 ≥ 18，`build:esm` / `gen:cards` 工具脚本依赖原生 ESM 支持）。
- 已阅读 `docs/prompts/FRAMEWORK_DESIGN_PROMPT.md` 的 §0（二分结构）与 §3（game-pack 契约）。

---

## 2. 产出文件清单

创建一个新游戏需要产出以下全部文件（`<game>` 为游戏目录名，与 `meta.id` 一致）：

```
card-games/<game>/
├── config/
│   ├── meta.js        (CJS)  游戏标识
│   ├── cards.js       (CJS)  卡池定义
│   ├── effects.js     (CJS)  效果注册
│   ├── rules.js       (CJS)  规则 flags + hooks
│   ├── index.js       (CJS)  聚合入口
│   ├── theme.mjs      (ESM)  主题描述符
│   ├── presetDecks.mjs (ESM) 预设卡组
│   └── battleFx.mjs   (ESM)  FX presenter
├── run.js             CLI 入口（CJS）
└── web/
    └── index.html     浏览器入口（ESM script）
```

- `card-games/<game>/server.js`（联网对战 WS 服务器入口，**可选但推荐**；`node card-games/<game>/server.js [port]`，默认 8099）

另需在根 `package.json` 的 `scripts` 中追加该游戏的构建/生成/CLI 快捷脚本（见 Step 11）。

> 自动生成产物（勿手改）：`config/cards.data.mjs`（由 `gen:cards` 生成）、`config/dist/*.mjs`（由 `build:esm` 生成）。

---

## 3. 分步教程

### Step 1: meta.js — 游戏标识

**文件路径**：`card-games/<game>/config/meta.js`

**契约说明**：导出 `{ id, name, productName, theme? }`。`id` 必填且唯一——它是 `loadGamePack(id)` 定位目录的依据，也是 store 命名空间前缀与 `theme.meta.id`。`name` 为中文显示名，`productName` 为英文产品名。`theme.factionColors` 可选，供主题参考。

**最小示例**：

```js
// card-games/<game>/config/meta.js
module.exports = {
  id: '<game>',
  name: '<游戏名称>',
  productName: '<GameName> Cards',
  theme: {
    factionColors: {
      <faction_1>: '<faction_1_color>',
      <faction_2>: '<faction_2_color>',
      neutral: '#8A8A8A',
    },
  },
};
```

---

### Step 2: cards.js — 卡池定义

**文件路径**：`card-games/<game>/config/cards.js`

**契约说明**：导出 `allCards`（卡定义数组）+ `getCardById(id)` + `getCardsByFaction(faction)` + `buildDeckFromCardIds(cardIds)` + `validateDeck(cardIds)`。每张卡必填 `id / name / faction / type / cost`；`type='minion'` 另需数值 `attack` 与 `health`；`type='building'` 另需数值 `health`。`type` 取值 ∈ `['minion', 'spell', 'building']`。可选字段：`tags`（数组）、`keywords`（数组，如 `taunt`/`stealth`/`windfury`）、`text`（描述）、`rarity`、`superweapon`（布尔）。

**最小示例**：

```js
// card-games/<game>/config/cards.js
const allCards = [
  // ===== <faction_1> =====
  { id: '<card_id_1>', name: '<卡名1>', faction: '<faction_1>', type: 'minion', cost: 2, attack: 2, health: 2, tags: [], keywords: [], text: '<描述>' },
  { id: '<card_id_2>', name: '<卡名2>', faction: '<faction_1>', type: 'spell', cost: 1, tags: [], keywords: [], text: '<描述>' },
  // ===== <faction_2> =====
  { id: '<card_id_3>', name: '<卡名3>', faction: '<faction_2>', type: 'minion', cost: 3, attack: 3, health: 4, tags: [], keywords: ['taunt'], text: '嘲讽。' },
  // ===== neutral =====
  { id: '<card_id_4>', name: '<中立卡>', faction: 'neutral', type: 'spell', cost: 2, tags: [], keywords: [], text: '<描述>' },
];

const cardMap = new Map(allCards.map((c) => [c.id, c]));

function getCardById(id) {
  return cardMap.get(id);
}

function getCardsByFaction(faction) {
  return allCards.filter((c) => c.faction === faction || c.faction === 'neutral');
}

let _instanceCounter = 0;

function buildDeckFromCardIds(cardIds) {
  return cardIds.map((cardId) => ({ id: `card_${_instanceCounter++}`, cardId }));
}

function validateDeck(cardIds) {
  const errors = [];
  if (!Array.isArray(cardIds)) return { valid: false, errors: ['卡组数据无效'] };
  if (cardIds.length !== 30) errors.push(`卡组必须为 30 张（当前 ${cardIds.length} 张）`);
  // 同名≤2、建筑≤3、超武≤1 等约束按需添加
  return { valid: errors.length === 0, errors };
}

module.exports = { allCards, getCardById, getCardsByFaction, buildDeckFromCardIds, validateDeck };
```

---

### Step 3: effects.js — 效果注册

**文件路径**：`card-games/<game>/config/effects.js`

**契约说明**：导出 `registerAllEffects(registry) => void`。对需要自定义行为的卡调用 `registry.register(cardId, { <trigger>: fn })`。触发器函数签名固定为 `(state, self, context) => state`——收 state、返回 state。**仅 6 个触发器被引擎调度**：`battlecry`（随从落场）/ `onPlay`（法术打出）/ `onBuild`（建筑落场）/ `deathrattle`（随从死亡）/ `onTurnStart`（回合开始）/ `onTurnEnd`（回合结束）。纯关键词（`taunt`/`stealth`/`windfury` 等）由引擎内建处理，不在此注册。

**最小示例**：

```js
// card-games/<game>/config/effects.js
function ownerOf(state, self) {
  return self && self.ownerId != null ? self.ownerId : state.currentPlayer;
}

function dealToBase(state, playerIndex, amount) {
  state.players[playerIndex].baseHealth -= amount;
}

function healBase(state, playerIndex, amount) {
  const p = state.players[playerIndex];
  const cap = p.maxBaseHealth != null ? p.maxBaseHealth : p.baseHealth + amount;
  p.baseHealth = Math.min(cap, p.baseHealth + amount);
}

function registerAllEffects(registry) {
  // 战吼：对敌方基地造成伤害
  registry.register('<card_id_1>', {
    battlecry: (state, self) => { dealToBase(state, 1 - ownerOf(state, self), 1); return state; },
  });
  // 法术：对敌方基地造成伤害
  registry.register('<card_id_2>', {
    onPlay: (state, self) => { dealToBase(state, 1 - ownerOf(state, self), 2); return state; },
  });
  // 亡语：对敌方基地造成伤害
  registry.register('<card_id_3>', {
    deathrattle: (state, self) => { dealToBase(state, 1 - ownerOf(state, self), 2); return state; },
  });
  // 回合开始：攻击力 +1
  registry.register('<card_id_4>', {
    onTurnStart: (state, self) => { self.attack += 1; return state; },
  });
}

module.exports = { registerAllEffects };
```

---

### Step 4: rules.js — 规则 flags + hooks

**文件路径**：`card-games/<game>/config/rules.js`

**契约说明**：导出 `{ flags, hooks }`。`flags` 是纯数据，合法键名：`baseHealth`/`maxPower`/`maxTurns`/`startHand`/`startPower`/`attackRule`/`deathTiming`/`hasRarity`。`attackRule` ∈ `['clear-board', 'taunt']`，`deathTiming` ∈ `['attack-only', 'after-every-command']`。`hooks` 是可选自定义逻辑函数，合法键名：`getEffectiveCost`/`filterAttackTargets`/`canAttackTarget`/`onCreatePlayer`/`afterCommand`。不定义任何 hook 即走引擎默认实现。

**最小示例**：

```js
// card-games/<game>/config/rules.js
module.exports = {
  flags: {
    baseHealth: 20,
    maxPower: 10,
    maxTurns: 50,
    startHand: 3,
    startPower: 0,               // MAIN 阶段引擎会置 1
    attackRule: 'taunt',         // 有嘲讽随从则不可直击基地
    deathTiming: 'after-every-command',
    hasRarity: false,
  },
  hooks: {
    // 示例：敌方存在嘲讽随从时只能攻击嘲讽随从
    filterAttackTargets(state, attacker, { minionTargets, canAttackBase }) {
      const taunts = minionTargets.filter((m) => m.keywords && m.keywords.includes('taunt'));
      if (taunts.length > 0) return { minionTargets: taunts, canAttackBase: false };
      return { minionTargets, canAttackBase };
    },
  },
};
```

---

### Step 5: index.js — 聚合入口

**文件路径**：`card-games/<game>/config/index.js`

**契约说明**：聚合 `require` meta/cards/effects/rules，导出 `{ meta, cards, rules, registerEffects }`。`loadGamePack` require 的就是这个文件；`validate` 要求 `registerEffects` 为函数。

**最小示例**：

```js
// card-games/<game>/config/index.js
const meta = require('./meta');
const cards = require('./cards');
const rules = require('./rules');
const { registerAllEffects } = require('./effects');

module.exports = {
  meta,
  cards,
  rules,
  registerEffects: registerAllEffects,
};
```

---

### Step 6: theme.mjs — 主题描述符

**文件路径**：`card-games/<game>/config/theme.mjs`

**契约说明**：`export default` 一个主题对象，外壳全部观感由它注入。`tokens` 必须包含框架所需的全量 9 token：`--bg-0`/`--bg-1`/`--text-0`/`--text-1`/`--accent`/`--accent-contrast`/`--danger`/`--ok`/`--neutral`。可选 token：`--bg-panel`/`--accent-2`/`--glow`/`--hud-line`/`--font-number`（HUD 增强用）。`meta.id` 一物三用（store 前缀、目录名、命名空间）。`factions` 注入为 `--faction-<id>` CSS 变量。

**最小示例**：

```js
// card-games/<game>/config/theme.mjs
export default {
  meta: { id: '<game>', title: '<游戏标题>', version: 'v0.1.0' },
  tokens: {
    '--bg-0': '<bg_0>', '--bg-1': '<bg_1>',
    '--text-0': '<text_0>', '--text-1': '<text_1>',
    '--accent': '<accent>', '--accent-contrast': '<accent_contrast>',
    '--danger': '<danger>', '--ok': '<ok>', '--neutral': '<neutral>',
  },
  fonts: {
    '--font-title': "'<title_font>', sans-serif",
    '--font-body': "system-ui, sans-serif",
  },
  factions: { <faction_1>: '<faction_1_color>', <faction_2>: '<faction_2_color>' },
  tabs: [
    { id: 'home', label: '主页', icon: '🏠' },
    { id: 'match', label: '对战', icon: '⚔' },
    { id: 'gallery', label: '图鉴', icon: '📖' },
    { id: 'deck', label: '卡组', icon: '🃏' },
    { id: 'settings', label: '设置', icon: '⚙' },
    { id: 'profile', label: '个人', icon: '👤' },
  ],
  home: {
    logo: '<游戏标题>', subtitle: '卡牌对战',
    buttons: [
      { id: 'btn-pve', label: '⚔ 人机对战', route: 'match', params: { mode: 'pve' } },
      { id: 'btn-online', label: '🌐 联网对战', route: 'onlineLobby' },
    ],
  },
  gallery: {
    title: '卡牌图鉴',
    factionLabels: { <faction_1>: '<阵营1名>', <faction_2>: '<阵营2名>', neutral: '中立' },
    rarities: [],
  },
  deck: {
    title: '卡组管理',
    rules: {
      size: 30, maxCopies: 2,
      groups: [
        { key: 'building', label: '建筑', max: 3, match: { field: 'type', eq: 'building' } },
      ],
    },
  },
  settings: {
    title: '游戏设置',
    labels: {
      difficulty: { easy: '初级', medium: '中级', hard: '高级' },
      animSpeed: { slow: '慢', normal: '中', fast: '快' },
    },
  },
  profile: { title: '个人中心', defaultUsername: '<默认用户名>' },
  battle: {
    labels: {
      yourTurn: '你的回合', enemyTurn: '敌方回合', endTurn: '结束回合',
      concede: '投降', concedeConfirm: '确认认输？此战判负。',
      win: '胜利', lose: '战败', draw: '平局',
      rematch: '再来一局', backHome: '返回主页',
    },
    base: { playerAvatar: null, opponentAvatar: null },
    card: { artBasePath: null, artEnabled: false },
  },
  match: {
    labels: {
      title: '对战准备', selectDeck: '选择卡组', selectOpponent: '选择对手',
      selectDifficulty: '选择难度', start: '开战',
    },
  },
};
```

**图片资源（可选但推荐）**：

theme.mjs 中以下字段引用图片文件，需在 `card-games/<game>/config/assets/` 下提供：

| 字段 | 文件 | 尺寸 | 用途 |
|------|------|------|------|
| `home.background` | `assets/title_splash.png` | 16:9 宽幅 | 主页背景图 |
| `gallery.artBasePath` + `gallery.artEnabled` | `assets/cards/<id>.png` | 任意（建议方形） | 图鉴卡面插画 |
| `battle.card.artBasePath` + `battle.card.artEnabled` | 同上 | 同上 | 对战卡面插画 |

另有可选图标文件：

| 文件 | 尺寸 | 用途 |
|------|------|------|
| `assets/app_icon.png` | 1:1 方形 | 浏览器 favicon / Electron 图标 |

**生成提示词**：参考对应游戏的 `card-games/<game>/docs/prompts/<GAME>_CARD_ART_PROMPTS.md`（若存在）——含卡牌插画风格模板 + L1 app_icon + L2 title_splash logo 提示词。新游戏应创建自己的 `<GAME>_CARD_ART_PROMPTS.md`。

**卡面插画路径约定**：扁平结构——`assets/cards/<card_id>.png`，文件名 = 卡 `id` + `.png`，不按阵营分子目录。缺图时 UI 自动降级为文字卡面。

---

### Step 7: presetDecks.mjs — 预设卡组

**文件路径**：`card-games/<game>/config/presetDecks.mjs`

**契约说明**：`export default` 一个数组，每元素 `{ id, name, shortName, cardIds: [...] }`。`cardIds` 须满足该游戏 `validateDeck` 约束（30 张、同名≤2 等）。

**最小示例**：

```js
// card-games/<game>/config/presetDecks.mjs
const BASE = [
  '<card_id_1>', '<card_id_2>', '<card_id_3>', '<card_id_4>',
  // ... 凑满 18 张基础
];
const FACTION_1_2ND = [
  '<card_id_1>', '<card_id_2>', // ... 12 张第二份
];

export default [
  { id: '<game>_f1', name: '<阵营1卡组名>', shortName: '<阵营1>', cardIds: [...BASE, ...FACTION_1_2ND] },
  { id: '<game>_f2', name: '<阵营2卡组名>', shortName: '<阵营2>', cardIds: [...BASE, ...FACTION_2_2ND] },
];
```

---

### Step 8: battleFx.mjs — FX presenter

**文件路径**：`card-games/<game>/config/battleFx.mjs`

**契约说明**：导出 `createBattleFx(services) => { playAttack, playSpell, sfxFor }`。`services` 恰五键：`{ particles, sound, getState, getRects, reducedMotion }`。`playAttack` / `playSpell` 自持完整演出序列：`windup → applyFn() → f = computeFacts() → 在未重绘的旧 DOM 上放粒子 → render()`。此文件属游戏差异层，允许写游戏专属视觉常量（hex 颜色、卡 id）。

**最小示例**：

```js
// card-games/<game>/config/battleFx.mjs
import { playAttackAnimation } from '../../../framework/ui/shell/fx/attackAnimator.mjs';

const FACTION_COLOR = {
  <faction_1>: '<faction_1_color>',
  <faction_2>: '<faction_2_color>',
  neutral: '#8A8A8A',
};

function factionColor(faction) {
  return FACTION_COLOR[faction] || FACTION_COLOR.neutral;
}

export function createBattleFx(services) {
  const { particles, sound, getState, getRects, reducedMotion } = services;

  return {
    async playAttack({ attackerEl, targetEl, applyFn, computeFacts, render }) {
      await playAttackAnimation({ attackerEl, targetEl, onHit: applyFn, reducedMotion });
      const facts = computeFacts();
      // 在旧 DOM 上放伤害粒子
      for (const d of facts.damages) {
        const r = getRects(d.target);
        if (r) particles.damageNumber(r.x, r.y, d.amount);
      }
      for (const d of facts.deaths) {
        const r = getRects(d.id);
        if (r) particles.aoeExplosion(r.x, r.y, { color: 'var(--danger)' });
      }
      render();
    },

    async playSpell({ cardId, card, casterIndex, sourceEl, targetId, applyFn, computeFacts, render }) {
      applyFn();
      const facts = computeFacts();
      for (const d of facts.damages) {
        const r = getRects(d.target);
        if (r) particles.beam(sourceEl, r, { color: factionColor(card.faction) });
      }
      render();
    },

    sfxFor(event) {
      // 返回声音 descriptor 或 undefined
      return undefined;
    },
  };
}
```

---

### Step 9: run.js — CLI 入口

**文件路径**：`card-games/<game>/run.js`

**契约说明**：CLI 起局冒烟。`loadGamePack('<game>')` → 构合法牌组 → `createGame` → 双方空 `MULLIGAN` → `while(winner===null)` 里 `runAITurn` 对轰 + `checkWinner`。正常分出胜负 `process.exit(0)`，guard 耗尽 `process.exit(1)`。**胜负判断一律 `=== null` / `!== null`，禁 `!winner`**（座位 0 获胜是 falsy `0`）。

**最小示例**：

```js
// card-games/<game>/run.js
// 用法：node card-games/<game>/run.js [seed]
const { loadGamePack } = require('../../framework/config/loadGamePack');
const { createGame, processCommand, runAITurn, checkWinner } = require('../../framework/engine/gameEngine');

function buildFactionDeck(pack, faction) {
  const primary = pack.cards.getCardsByFaction(faction);
  const primaryIds = new Set(primary.map((c) => c.id));
  const rest = pack.cards.allCards.filter((c) => !primaryIds.has(c.id));
  const ordered = [...primary, ...rest];
  const deck = [];
  const nameCount = {};
  for (let copy = 0; copy < 2 && deck.length < 30; copy++) {
    for (const c of ordered) {
      if (deck.length >= 30) break;
      if ((nameCount[c.name] || 0) >= 2) continue;
      deck.push(c.id);
      nameCount[c.name] = (nameCount[c.name] || 0) + 1;
    }
  }
  return pack.cards.buildDeckFromCardIds(deck.slice(0, 30));
}

function main() {
  const seed = Number(process.argv[2]) || 2026;
  const pack = loadGamePack('<game>');
  console.log(`[run] loaded pack: ${pack.meta.id} (${pack.meta.name})`);

  let state = createGame(pack, {
    seed,
    player1: { deck: buildFactionDeck(pack, '<faction_1>') },
    player2: { deck: buildFactionDeck(pack, '<faction_2>') },
  });
  state = processCommand(state, { type: 'MULLIGAN', cardIndices: [] });
  state = processCommand(state, { type: 'MULLIGAN', cardIndices: [] });

  let guard = 200;
  while (state.winner === null && guard-- > 0) {
    state = runAITurn(state, 'hard');
    if (state.winner !== null) break;
    const w = checkWinner(state);
    if (w !== null) { state.winner = w; break; }
  }

  console.log(`[run] finished: winner=${state.winner} turn=${state.turn}`);
  if (state.winner === null) { console.error('[run] ERROR: no winner within guard'); process.exit(1); }
  process.exit(0);
}

main();
```

---

### Step 10: web/index.html — 浏览器入口

**文件路径**：`card-games/<game>/web/index.html`

**契约说明**：唯一「游戏 × 外壳」耦合点。`<head>` 引共享外壳样式；**不写 `<title>`**（标题由 `applyTheme` 从 `theme.meta.title` 注入）。`<script type="module">` import 本游戏 `theme` / `cards.data` / `presetDecks` + 共享 `bootShell` + 对战运行时（`dist/meta` / `dist/rules` / `dist/effects` / `dist/cards` + `battleFx`），组装 `runtime` 后调 `bootShell(theme, cards, presets, runtime)`。注意两份卡牌别喂反：纯数据 `cards.data.mjs` → `bootShell` 第 2 参；带 `getCardById` 的 `dist/cards.mjs` → `runtime.cards`。**appRoot 路径处理**：所有 import 路径必须通过 `root(path)` 函数处理，theme 中的图片路径必须通过 `fixPath()` 处理，确保资源在浏览器和 Electron 环境中均能正确加载。

**最小示例**：

```html
<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <link rel="stylesheet" href="/framework/ui/shell/shell.css">
  <link rel="stylesheet" href="/framework/ui/shell/fx/fx.css">
</head>
<body>
  <div id="app"></div>
  <script type="module">
    function root(path) {
      if (typeof window !== 'undefined' && window.electronAPI && window.electronAPI.appRoot) {
        return window.electronAPI.appRoot + path;
      }
      return path;
    }

    const [
      { default: theme },
      { default: cards },
      { default: presets },
      { bootShell },
      { default: meta },
      { default: rules },
      { registerAllEffects },
      cardsModule,
      { default: createBattleFx },
    ] = await Promise.all([
      import(root('/card-games/<game>/config/theme.mjs')),
      import(root('/card-games/<game>/config/cards.data.mjs')),
      import(root('/card-games/<game>/config/presetDecks.mjs')),
      import(root('/framework/ui/shell/boot.js')),
      import(root('/card-games/<game>/config/dist/meta.mjs')),
      import(root('/card-games/<game>/config/dist/rules.mjs')),
      import(root('/card-games/<game>/config/dist/effects.mjs')),
      import(root('/card-games/<game>/config/dist/cards.mjs')),
      import(root('/card-games/<game>/config/battleFx.mjs')),
    ]);

    function fixPath(p) {
      if (!p) return p;
      if (p.startsWith('/')) return root(p);
      return p;
    }

    if (theme.home && theme.home.background) {
      theme.home.background = fixPath(theme.home.background);
    }
    if (theme.gallery && theme.gallery.artBasePath) {
      theme.gallery.artBasePath = fixPath(theme.gallery.artBasePath);
    }
    if (theme.battle && theme.battle.card && theme.battle.card.artBasePath) {
      theme.battle.card.artBasePath = fixPath(theme.battle.card.artBasePath);
    }

    const runtime = {
      meta, rules, registerEffects: registerAllEffects,
      cards: cardsModule, createBattleFx,
    };
    bootShell(theme, cards, presets, runtime);
  </script>
</body>
</html>
```

---

### Step 11: package.json — 加 npm scripts

**文件路径**：根 `package.json`（编辑现有文件，不新建）

**契约说明**：在 `scripts` 中追加该游戏的 ESM 构建脚本、卡数据生成脚本、CLI 快捷脚本。`build:esm:<game>` 与 `gen:cards:<game>` 可分别只构建/生成该游戏（若工具支持按游戏过滤），否则复用全局 `build:esm` / `gen:cards`（它们会自动发现所有游戏）。`<game>` 快捷脚本直接跑 CLI 冒烟。

**最小示例**（在 `scripts` 中追加 3 条）：

```json
{
  "scripts": {
    "<game>": "node card-games/<game>/run.js",
    "build:esm:<game>": "node tooling/build/convert-to-esm.mjs <game>",
    "gen:cards:<game>": "node tooling/build/gen-card-data.mjs <game>"
  }
}
```

> 构建脚本本身不用改——`convert-to-esm.mjs` 和 `gen-card-data.mjs` 已自动发现游戏目录并支持 CLI 参数过滤（传 `<game>` 只构建该游戏 + engine；省略则全量构建）。新增游戏只需加上述 3 条 npm 脚本别名，无需改任何构建脚本代码。

---

### Step 11.5: 启用联网对战（可选）

框架联网层（`framework/network/`）game-agnostic，已就绪；新游戏启用联网**零改引擎、零改联网层**，只加配置 + 入口 + 脚本。

**① theme.mjs 加 online / chat 两块：**

```js
// card-games/<game>/config/theme.mjs 的 export default 内
online: {
  serverUrl: 'ws://localhost:8099',          // 与 server.js 默认端口一致；勿用 8090/8091
  lobbyTitle: '联机大厅',
  waiting: '正在搜寻对手…',
  disconnected: '连接已断开',
  opponentLeft: '对手已离开',
  reconnected: '连接已恢复',
},
chat: {
  presets: {
    lobby: ['你好', '来一局', '准备好了'],
    battle: ['打得好', '该我了', '认输吧'],
  },
  labels: { panelTitle: '聊天' },
  rateLimit: { window: 3000, max: 5 },        // 与服务器 chatRateLimit 呼应
  maxLen: 200,
},
```

**② 建 card-games/<game>/server.js（CJS）：**

```js
// 用法：node card-games/<game>/server.js [port]
const { loadGamePack } = require('../../framework/config/loadGamePack');
const engine = require('../../framework/engine/gameEngine');
const { startWSServer } = require('../../framework/network/wsServer');

function main() {
  const port = Number(process.argv[2]) || 8099;
  const pack = loadGamePack('<game>');
  const enginePack = {
    createGame: (config) => engine.createGame(pack, config),
    processCommand: engine.processCommand,
    checkWinner: engine.checkWinner,
    buildDeck: pack.cards.buildDeckFromCardIds,
  };
  startWSServer(port, enginePack);
  console.log(`[server] ${pack.meta.id} online server listening on ws://localhost:${port}`);
}
main();
```

**③ package.json scripts 加一条（根依赖须含 `ws`）：**

```json
"<game>:server": "node card-games/<game>/server.js"
```

**④ 验证：** `npm run <game>:server`（监听 8099）→ 两浏览器标签页首页点「联网对战」→ 快速匹配撮合 → 各收到正确座席 `game_start` → 出牌/聊天/认输/断线重连正常。

---

### Step 12: 验证

**验证流程**（按序执行，全部通过才算就绪）：

1. **生成卡数据镜像**：
   ```bash
   npm run gen:cards
   ```
   确认 `card-games/<game>/config/cards.data.mjs` 已生成且非空（`ls -la card-games/<game>/config/cards.data.mjs`）。

2. **构建 ESM dist 产物**：
   ```bash
   npm run build:esm
   ```
   确认 `card-games/<game>/config/dist/{meta,rules,effects,cards}.mjs` 均已生成且非空。

3. **跑全量测试**：
   ```bash
   npm test
   ```
   确认全绿（含 `cardData.test` 漂移锁、`esmBuild.test` 产物守门、该游戏相关测试）。

4. **CLI 冒烟**：
   ```bash
   node card-games/<game>/run.js
   ```
   确认退出码 0、输出 `winner=0` 或 `winner=1` 或 `winner=draw`。

5. **浏览器冒烟**：
   ```bash
   # 在仓库根起一个静态服务器
   python3 -m http.server 8000
   ```
   浏览器打开 `http://localhost:8000/card-games/<game>/web/index.html`，确认：主页渲染、图鉴有卡、卡组可编辑、人机对战能起局并打到分胜负。

---

## 4. 契约速查

以下章节指针指向 `docs/prompts/FRAMEWORK_DESIGN_PROMPT.md`，不在此复述全文，仅给一句话摘要：

| 章节 | 摘要 |
|------|------|
| **§3 配置装载 + game-pack 契约** | game-pack 的 CJS 接口 shape（meta/cards/effects/rules/index）、schema 白名单校验、三层扩展性模型（单卡效果 / 规则 flags / 规则 hooks）、仅 6 个触发器被引擎调度 |
| **§4 UI 外壳 + 主题** | 外壳八件套职责、边界铁律（3 条 grep）、theme 描述符 shape、boot 序列、4 个 store 工厂 API、deckRules 声明式谓词 |
| **§5 对战屏 + 引擎桥 + FX** | EngineBridge 门面方法全集、BattleScreen 交互 FSM 六态、presenter 注入契约（`createBattleFx(services) → {playAttack, playSpell, sfxFor}`）、`getRects` / `computeResolutionFacts` 富化契约 |
| **§7 游戏入口接线** | `run.js` CLI 冒烟 exit 契约、`index.html` 唯一耦合点结构、两份卡牌来源（纯数据 vs 带方法）别喂反 |

- **联网入口（可选）**：`enginePack = { createGame:(config)=>engine.createGame(pack,config), processCommand, checkWinner, buildDeck: pack.cards.buildDeckFromCardIds }` → `startWSServer(port||8099, enginePack)`；theme 加 `online{serverUrl:'ws://localhost:8099',…}` + `chat{presets,labels,rateLimit,maxLen}`；脚本 `"<game>:server"`。联网层接口详见 `docs/prompts/FRAMEWORK_DESIGN_PROMPT.md §8`。

---

## 5. 避坑清单

### 5.1 effects.js 触发器白名单

**仅 6 个触发器被引擎调度**：

| 触发器 | 调度时机 |
|--------|----------|
| `battlecry` | 随从落场后 |
| `onPlay` | 法术打出 |
| `onBuild` | 建筑落场后 |
| `deathrattle` | 随从 health ≤ 0 入墓前 |
| `onTurnStart` | 回合开始（切手后遍历新行动方场面） |
| `onTurnEnd` | 回合结束（切手前遍历当前行动方场面） |

**不在白名单的触发器**（`onAttack` / `aura` / `heroPower`）会被引擎忽略——注册效果只会静默失效，装载时 `console.warn` 告警但非错误。新行为必须挂到上述 6 个活触发器之一，或走 hook。

### 5.2 CJS vs ESM 边界

| 文件 | 模块格式 | 导出方式 |
|------|----------|----------|
| `meta.js` / `cards.js` / `effects.js` / `rules.js` / `index.js` | **CJS** | `module.exports` / `require` |
| `run.js` | **CJS** | `module.exports` / `require` |
| `theme.mjs` / `presetDecks.mjs` / `battleFx.mjs` | **ESM** | `export default` / `import` |
| `cards.data.mjs`（自动生成） | **ESM** | `export default [...]` |

> 铁律：被 jest `import` 的模块必须用 `.mjs` 扩展名。含 `export` 语句的 `.js` 文件会被 jest 当 CommonJS 解析、抛 `SyntaxError: Unexpected token 'export'`。

### 5.3 外壳边界铁律

`framework/ui/` 下**不能出现**：

1. 游戏专属字符串（游戏名 / 阵营名中英文）；
2. hex 颜色（`#xxxxxx`）——颜色一律走 `theme.mjs` 注入的 CSS 变量 `var(--…)`；
3. `card-games/` 路径引用——外壳永不 `import`/`require` 游戏配置。

三条终检 grep（在仓库根运行，须均 exit=1 即无匹配）：

```bash
grep -rn "card-games/" framework/ui/
grep -rEn "#[0-9a-fA-F]{3,6}" framework/ui/
grep -rEn "<游戏专属串黑名单：各游戏名 + 各阵营名>" framework/ui/
```

### 5.4 cards.data.mjs 是自动生成的

`cards.data.mjs` 由 `npm run gen:cards` 从 `cards.js` 生成，**勿手改**——手改会在下次生成时被覆盖，且引发 CJS 源与 ESM 镜像不一致（有 `cardData.test` 守门测试专门盯这个）。改卡池改 `cards.js` 源，再重跑 `gen:cards`。

### 5.5 theme.mjs tokens 清单

**必须包含的全量 9 token**（缺任一键该 CSS 变量即无注入，页面靠 shell.css 中性回退）：

```
--bg-0 / --bg-1 / --text-0 / --text-1 / --accent / --accent-contrast / --danger / --ok / --neutral
```

**可选 token**（HUD 增强用，缺则跳过不抛）：

```
--bg-panel / --accent-2 / --glow / --hud-line / --font-number
```

### 5.6 胜负判断铁律

`checkWinner(state)` 值域严格为 `0 | 1 | 'draw' | null`。**判「是否已分胜负」一律用 `!== null`，严禁 `!winner`**——座位 0（玩家）获胜时返回数字 `0`，它是 falsy，`!winner` 会把「玩家已胜」误判成「没赢」。

### 5.7 两份卡牌别喂反

| 注入位 | 来源 | 形态 | 消费者 |
|--------|------|------|--------|
| `bootShell` 第 2 参 `cards` | `cards.data.mjs` | 纯数据数组 | 图鉴 / 卡组屏 |
| `runtime.cards` | `dist/cards.mjs` | 引擎卡牌模块（含 `getCardById`） | `EngineBridge` |

喂反 → 起局即 `getCardById is not a function`。

---

## 6. 删除/清理游戏

### 6.1 删除文件

1. 删除 `card-games/<game>/` 整目录
2. 删除 `__tests__/<game>/` 整目录（如存在）
3. **保留** `card-games/<game>/docs/prompts/<GAME>_DESIGN_PROMPT.md`（作历史参考）

### 6.2 清理引用

1. `package.json`：删除该游戏的 3 条 npm 脚本
2. `README.md`：如列出了该游戏，删除引用
3. `docs/prompts/FRAMEWORK_DESIGN_PROMPT.md`：如引用了该游戏，更新

### 6.3 自动适配（无需手改）

- `__tests__/ui/` 共享测试：通过 `discoverGames()` 自动发现游戏，删除游戏后自动跳过
- `AGENTS.md` / `MODULE_INDEX.md`：使用泛化表述，无需更新

### 6.4 不改的文件

- `docs/PROJECT_EXPERIENCES.md`：历史记录（含 §14 迁移缺口索引）

### 6.5 验证

- `npm test`：确认全绿（套件数/用例数会减少）
- `npm run build:esm` / `npm run gen:cards`：只构建/生成现存游戏
- 3 条外壳 grep 仍 exit=1

---

## 7. 桌面构建与发布（可选）

框架已内置 game-agnostic 的 Electron 桌面打包流水线，新游戏启用桌面发布**零改框架代码**，只需提供必要资源和配置。

### 7.1 桌面发布所需资源

在 `card-games/<game>/config/assets/` 下提供以下可选资源：

| 文件 | 尺寸 | 用途 | 是否必需 |
|------|------|------|----------|
| `app_icon.png` | 1:1 方形（建议 ≥ 512×512） | Electron 应用图标（ICO/ICNS 自动生成） | 否（缺则用 splash 图） |
| `title_splash.png` | 16:9 宽幅 | 主页背景 + DMG 背景 + NSIS 装饰图 | 否（缺则跳过装饰图生成） |

### 7.2 视频加密配置（可选）

如需视频加密，创建 `card-games/<game>/config/videoCrypt.mjs`：

```js
// card-games/<game>/config/videoCrypt.mjs
import { Buffer } from 'node:buffer';

export default {
  key: Buffer.from('<32_byte_hex_key>', 'hex'),
  files: [
    { src: 'video/<input.mp4>', dst: 'assets/videos/<output.bin>', offset: 0 },
  ],
};
```

### 7.3 package.json 添加桌面脚本

在根 `package.json` 的 `scripts` 中追加：

```json
"desktop:<game>": "electron . --game <game>",
"release:<game>": "node tooling/build/release.mjs <game>",
"release:<game>:mac": "node tooling/build/release.mjs <game> --platform mac",
"release:<game>:win": "node tooling/build/release.mjs <game> --platform win",
"build:videos:<game>": "node tooling/build/encrypt-videos.mjs <game>"
```

### 7.4 桌面开发与调试

```bash
# 开发模式（Electron 运行，内嵌 WS 服务器）
npm run desktop:<game>
# 或
npx electron . --game <game>
```

### 7.5 桌面发布流程

```bash
# 1. 构建 ESM 产物（必须）
npm run build:esm:<game>

# 2. 加密视频（可选，如配置了 videoCrypt.mjs）
npm run build:videos:<game>

# 3. 全平台发布（mac + win）
npm run release:<game>

# 4. 单平台发布
npm run release:<game>:mac
npm run release:<game>:win
```

### 7.6 发布注意事项

- **Windows 构建**：需在 macOS/Linux 上安装 wine：`brew install --cask wine-stable`
- **代码签名**：添加 `--sign` 参数开启签名，从环境变量读取证书（CSC_LINK / APPLE_ID 等）
- **版本号**：默认读取 `package.json` 的 `version`，可通过 `--version <x.y.z>` 覆盖
- **清理**：发布前可运行 `npm run clean` 清空旧产物
- **产物位置**：发布产物输出到 `dist/` 目录（`.dmg` / `.exe`）

### 7.7 桌面模式特性

- **内嵌 WS 服务器**：桌面模式自动启动 WebSocket 服务器，无需额外启动服务端
- **安全桥接**：通过 `preload.js` 暴露 `electronAPI`（platform/isElectron/readAsset）
- **参数化加载**：通过 `--game` 参数动态加载游戏配置，支持多游戏共存
