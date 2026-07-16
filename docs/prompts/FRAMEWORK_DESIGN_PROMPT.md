# card-battle-framework 项目级重生成提示词（灰盒模板）

> 何时读我：需要从零重建这套「游戏无关卡牌对战框架」时，按章节加载 ｜ 依赖：模块职责/目录见 `MODULE_INDEX.md`，决策/踩坑/等价性/缺口见 `docs/PROJECT_EXPERIENCES.md`（§14 缺口索引） ｜ 硬约束总览见根 `AGENTS.md`
>
> 本文档是一份**灰盒重生成提示词**：交给另一个 AI Agent，即可从零重建整套 card-battle-framework（游戏无关骨架 + 每游戏差异配置 + 共用 UI 外壳）。判据是**行为等价 + 边界干净**，不追字节级 1:1 复刻。文档按重建顺序组织：§0 使用指南、§1 项目初始化、§2 引擎核心为地基三节（本文件当前内容）；配置装载 / game-pack 契约 / UI 外壳 / ESM 镜像管线 / 工具链等后续章节在此基础上续接。每节统一为「**设计要点 / 可复制提示词 / 避坑清单**」三件套。

---

## §0 使用指南

### 设计要点

#### 0.1 文档目的

本文档指导 AI 从零重建一套**游戏无关的卡牌对战框架**，而非某一款具体游戏。成功判据分两层：

- **行为等价**：引擎在相同种子、相同命令序列下产出等价的终局状态（胜负、基地血量、场面）；同一套 UI 外壳能在不同 game-pack 上跑通。
- **边界干净**：引擎层不反向依赖任何游戏配置；UI 外壳无游戏专属字符串、无写死颜色；模块格式边界（CJS / ESM）清晰不越界。

不追求字节级复刻——变量命名、注释、文件内代码顺序可有出入，只要契约（导出签名、状态 shape、常量值域、铁律）一致即视为通过。

#### 0.2 框架定位——二分结构

一套「**共享底层引擎 + 每游戏差异配置 + 共用 UI 外壳**」的通用卡牌对战框架，物理上分两块：

| 分区 | 目录 | 职责 | 模块格式 |
|------|------|------|----------|
| 框架底层 | `framework/` | 游戏无关的引擎（`engine/`）、配置装载与校验（`config/`）、UI 外壳（`ui/shell/`）、ESM 产物（`**/dist/`） | 引擎+配置=CJS；UI 外壳=ESM |
| 单款游戏 | `card-games/<game>/` | 单款游戏的一切：差异配置（`config/`：卡池 / 效果 / 规则 / 主题 / 预设卡组 / 专属 FX）+ CLI 起局（`run.js`）+ 浏览器入口（`web/index.html`） | 配置逻辑文件+CLI=CJS；注入浏览器的数据+`index.html` 内 `<script type="module">`=ESM |

核心思想：**新增/替换一款游戏，只动 `card-games/<game>/`，`framework/` 一行不改**。引擎读到的所有游戏差异都来自装载后的 game-pack 对象，随 `state` 一起流动（`state.rules` / `state.effects` / `state.getCardById`）。

#### 0.3 game-pack 契约总览

一款游戏 = 一个 `card-games/<game>/config/` 目录，交付以下文件。装载入口把这些文件聚合成一个 **pack 对象**（含 `meta` / `cards` / `rules` / `registerEffects`），再由校验器按 schema 白名单核验。各文件的 shape 摘要：

**CommonJS（引擎/配置层消费，被 jest 以 `require` 加载）**

| 文件 | 一句 shape 摘要 |
|------|-----------------|
| `meta.js` | 游戏标识：`{ id, name, productName, theme?... }`，`id` 必填、唯一，装载器用它定位目录 |
| `cards.js` | 卡池与查询：导出 `allCards`（卡定义数组）+ `getCardById(id)` + `validateDeck(cardIds)` + 构筑辅助（如 `buildDeckFromCardIds`）；卡定义至少含 `id/name/faction/type/cost`，`minion` 另需 `attack/health`，`building` 需 `health` |
| `effects.js` | 效果注册：导出 `registerAllEffects(registry) => void`，对需要行为的卡调用 `registry.register(cardId, { <trigger>: fn })`；纯关键词（引擎内建处理）不在此注册 |
| `rules.js` | 规则声明：导出 `{ flags, hooks }`。`flags` 是纯数据（`baseHealth/maxPower/maxTurns/startHand/startPower/attackRule/deathTiming/hasRarity`）；`hooks` 是可选自定义逻辑函数（签名固定、走白名单） |
| `index.js` | 聚合导出游戏包：`{ meta, cards, rules, registerEffects }`（`registerEffects` = `effects.js` 的 `registerAllEffects`） |

**ESM（浏览器/UI 外壳消费，被 jest 以 `import` 加载，扩展名必须 `.mjs`）**

| 文件 | 一句 shape 摘要 |
|------|-----------------|
| `theme.mjs` | 视觉描述符（`default` 导出）：`{ meta, tokens(CSS 变量名→值), fonts, factions, tabs, home, gallery, deck, settings, profile, battle, match }`——外壳全部观感由它注入，外壳自身不写死任何视觉常量 |
| `cards.data.mjs` | `cards.js` 卡定义的 ESM 镜像（`default` 导出数组），**由 `gen:cards` 工具自动生成，禁止手改** |
| `presetDecks.mjs` | 预设卡组（`default` 导出数组）：`[{ id, name, shortName, cardIds:[...] }]`，须满足该游戏 `validateDeck` 约束 |
| `battleFx.mjs` | 该游戏专属 FX presenter：导出 `createBattleFx(services) => { playAttack, playSpell, sfxFor }`（此文件属游戏差异层，允许写游戏专属视觉常量） |

**入口**

| 文件 | 一句 shape 摘要 |
|------|-----------------|
| `card-games/<game>/run.js` | CLI 起局：`loadGamePack('<game>')` → `createGame` → 循环 `processCommand` / `runAITurn` 至分出胜负；CommonJS |
| `card-games/<game>/web/index.html` | 浏览器入口——**唯一「游戏 × 外壳」耦合点**：`<script type="module">` 里 import 本游戏的 `theme/cards.data/presetDecks/dist ESM/battleFx`，再调外壳的 `bootShell(theme, cards, presets, runtime)` |

#### 0.4 如何用本文档

1. 从 §1 起按序执行：项目初始化 → 引擎核心 → （后续章节续接的配置层 / UI 外壳 / 工具链）。
2. 每节先读「设计要点」建立心智模型，再把「可复制提示词」交给 AI 生成代码，最后对照「避坑清单」自查。
3. 「可复制提示词」中的代码是**框架级骨架**，一律游戏无关：示例用 `<game>` 占位游戏名，卡/阵营/颜色等具体值一律不写死——那是 game-pack 的职责。
4. 每完成一节，跑该节的验收命令（语法检查 + 相关测试），通过再进下一节。

#### 0.5 何时读 per-game prompt

本文档只覆盖**框架骨架**。要重建某款具体游戏的 game-pack 填值（它的卡池、阵营、数值、主题色、预设卡组、专属 FX），去读该游戏自己的重生成提示词 `docs/prompts/<GAME>_DESIGN_PROMPT.md`——那里钉的是「某游戏往框架契约里填什么值」，与本文档「框架契约本身长什么样」互补：本文档给槽位，per-game prompt 给填进槽位的具体值。

#### 0.6 dogfooding 抽取历史（一句带过）

本框架并非凭空设计，而是从两款基于同一上游灰盒模板生成的主题游戏中，以「行为等价 + 边界干净」为判据，抽取出「共享底层引擎 + 每游戏差异配置 + 共用 UI 外壳」二分结构而成——两款游戏跑在字节相同的引擎与外壳上，全部差异收敛进各自的 `card-games/<game>/config/`。这条抽取主线只做收敛、不加新功能、不改数值。

### 可复制提示词

```
请重建一套「游戏无关的卡牌对战框架」，而非某一款具体游戏。目标是行为等价 + 边界干净，不追字节级复刻。

顶层二分结构：
1) framework/       —— 游戏无关：引擎(engine/)、配置装载与校验(config/)、UI 外壳(ui/shell/)、ESM 产物(**/dist/)
2) card-games/<game>/    —— 单款游戏的一切：config/（差异配置：cards / effects / rules / meta / index CJS + theme / cards.data / presetDecks / battleFx ESM）+ run.js（CLI）+ web/index.html（浏览器）

铁律：新增/替换一款游戏只动 card-games/<game>/，framework/ 一行不改。
引擎读到的所有游戏差异都通过装载后的 pack 对象随 state 流动（state.rules / state.effects / state.getCardById）。

一个 game-pack 必须交付：
- meta.js：{ id, name, ... }，id 必填唯一
- cards.js：allCards + getCardById(id) + validateDeck(cardIds) + 构筑辅助
- effects.js：registerAllEffects(registry) => void
- rules.js：{ flags, hooks }
- index.js：聚合导出 { meta, cards, rules, registerEffects }
- theme.mjs：视觉描述符（外壳观感全靠它注入）
- cards.data.mjs：cards.js 的 ESM 镜像（工具自动生成）
- presetDecks.mjs：[{ id, name, shortName, cardIds }]
- battleFx.mjs：createBattleFx(services) => { playAttack, playSpell, sfxFor }
- card-games/<game>/run.js + web/index.html

示例里游戏名一律用 <game> 占位，不要写死任何具体卡名/阵营名/颜色。
```

### 避坑清单

- **别把游戏专属值漏进框架层**：`framework/**` 里出现任何具体卡名、阵营名、写死颜色（hex）都是边界破坏。颜色走 `theme.mjs` 注入的 CSS 变量，文案/图片走 `theme` 注入。
- **`cards.data.mjs` 是产物不是源**：它由工具从 `cards.js` 生成，手改会在下次生成时被覆盖，且引发 CJS 源与 ESM 镜像不一致（有一致性测试专门盯这个）。
- **pack 对象是唯一的游戏差异入口**：引擎不该 import 任何游戏配置文件，只消费装载器交给它的 pack。若你在引擎里写了 `require('../../card-games/<game>/config/...')`，方向就反了。
- **`index.html` 是唯一「游戏 × 外壳」耦合点**：只有它同时知道「哪个游戏」和「外壳入口」；外壳内部代码不得反向硬编码某个游戏。
- **per-game prompt 与本文档别混写**：本文档只描述框架槽位，具体游戏填什么值放到 `docs/prompts/<GAME>_DESIGN_PROMPT.md`，否则框架 prompt 会被游戏细节污染。

---

## §1 项目初始化

### 设计要点

#### 1.1 二分目录树【固定架构】

```
<repo-root>/
├── framework/                     # 游戏无关底层（引擎 + 配置 + UI 外壳）
│   ├── engine/                    # 纯数据层引擎（CJS）
│   │   ├── rng.js                 #   SeededRNG（确定性随机）
│   │   ├── effects.js             #   EffectRegistry（效果注册表）
│   │   ├── gameEngine.js          #   状态机 + 命令处理
│   │   ├── aiController.js        #   四级难度 AI（easy/medium/hard/expert）
│   │   └── dist/                  #   引擎 ESM 产物（*.mjs，喂 UI 桥，勿手改）
│   ├── config/                    # 配置装载与校验（CJS）
│   │   ├── loadGamePack.js        #   装载 + 注册效果 + 死触发器告警
│   │   └── schema.js              #   game-pack 白名单校验
│   └── ui/
│       └── shell/                 # 共用 UI 外壳（ESM：*.mjs + 少量 CJS 引导 *.js）
│           ├── boot.js            #   bootShell(theme, cards, presets, runtime)
│           ├── themeLoader.mjs    #   把 theme 注入为 CSS 变量
│           ├── engineBridge.mjs   #   浏览器侧引擎桥（消费 dist ESM）
│           ├── screens/           #   各屏幕（对战/卡组/图鉴/设置/个人/主页）
│           ├── stores/            #   本地存储（卡组/战绩/设置/个人）
│           └── fx/                #   动画/粒子/音效基础设施
├── card-games/
│   └── <game>/                    # 单款游戏的一切
│       ├── config/                #   每游戏差异配置
│       │   ├── meta.js  cards.js  effects.js  rules.js  index.js   # CJS
│       │   ├── theme.mjs  cards.data.mjs  presetDecks.mjs  battleFx.mjs  # ESM
│       │   ├── dist/              #     该游戏 ESM 产物（cards/effects/meta/rules.mjs）
│       │   └── assets/            #     卡面/视频等静态资源（可选）
│       ├── run.js                 #   CLI 起局（CJS）
│       └── web/index.html         #   浏览器入口（ESM script）
├── tooling/build/                 # 构建工具（ESM）
│   ├── convert-to-esm.mjs         #   生成引擎/配置的 dist ESM 产物
│   └── gen-card-data.mjs          #   由 cards.js 生成 cards.data.mjs 镜像
├── __tests__/                     # Jest 测试（framework/ ui/ <game>/ 分目录）
├── jest.config.js
├── package.json
├── AGENTS.md                      # 协作索引 + 硬约束
└── MODULE_INDEX.md                # 模块职责/目录/入口/依赖/测试位置
```

#### 1.2 package.json【固定架构】

关键点：**无 `"type":"module"`**（全仓默认 CommonJS，ESM 靠 `.mjs` 扩展名区分）；jest 只进 `devDependencies`；scripts 精简为四条：

```json
{
  "name": "card-battle-framework",
  "version": "0.1.0",
  "private": true,
  "description": "Game-agnostic card battle engine core with per-game config packs",
  "scripts": {
    "test": "NODE_OPTIONS='--experimental-vm-modules' jest --verbose",
    "build:esm": "node tooling/build/convert-to-esm.mjs",
    "<game>": "node card-games/<game>/run.js",
    "build:esm:<game>": "node tooling/build/convert-to-esm.mjs <game>",
    "gen:cards": "node tooling/build/gen-card-data.mjs",
    "gen:cards:<game>": "node tooling/build/gen-card-data.mjs <game>"
  },
  "devDependencies": {
    "jest": "^29.7.0"
  }
}
```

- `test`：跑全量 Jest，必须带 `NODE_OPTIONS='--experimental-vm-modules'`（原生 ESM 支持）。
- `build:esm`：生成引擎/配置的 dist ESM 产物，喂给浏览器侧的 engineBridge。
- `gen:cards`：由各 `cards.js` 生成对应 `cards.data.mjs` 镜像。
- 每游戏各配 3 条快捷脚本（用游戏全称小写，如 `crimsonfront`）：`"<game>"`（CLI 冒烟）、`"build:esm:<game>"`（按游戏构建）、`"gen:cards:<game>"`（按游戏卡池生成）。新增游戏只需加这 3 条脚本，构建脚本本身不用改。

#### 1.3 jest.config.js【固定架构】

```javascript
module.exports = {
  testEnvironment: 'node',
  testMatch: ['**/__tests__/**/*.test.js', '**/__tests__/**/*.test.mjs'],
  transform: {},
};
```

要点：
- `testEnvironment: 'node'`——**无 jsdom / localStorage / WebSocket**，涉及浏览器 API 的测试需自行注入桩；**DOM 渲染的屏幕类不写屏幕级单测**，靠底层纯函数单测 + 数据一致性测试 + 浏览器冒烟覆盖。
- `testMatch` 同时收 `.test.js`（CJS）与 `.test.mjs`（ESM）。
- `transform: {}`——**不经 Babel 转译**，ESM 完全靠 `NODE_OPTIONS='--experimental-vm-modules'` 原生支持，所以运行测试必须带该环境变量。

#### 1.4 CJS / ESM 边界铁律【固定架构 · 必读】

`package.json` 无 `"type":"module"` → 默认 CommonJS，ESM 靠 `.mjs` 扩展名。分工：

| 归属 | 模块格式 | 举例 |
|------|----------|------|
| 引擎层 | CommonJS（`.js` + `module.exports` / `require`） | `framework/engine/**` |
| 配置层 | CommonJS | `framework/config/**` |
| CLI 入口 | CommonJS | `card-games/<game>/run.js` |
| game-pack 逻辑文件 | CommonJS | `card-games/<game>/config/{meta,cards,effects,rules,index}.js` |
| UI 外壳 | ESM（`.mjs` + `export` / `import`） | `framework/ui/shell/**`（少量引导 `.js` 例外） |
| 浏览器注入数据 | ESM | `card-games/<game>/config/{theme,cards.data,presetDecks,battleFx}.mjs` + `**/dist/*.mjs` |

**核心铁律：被 jest `import` 的模块必须用 `.mjs` 扩展名。** 一个含 `export` 语句的 `.js` 文件，会被 jest 当成 CommonJS 解析，从而抛 `SyntaxError: Unexpected token 'export'`。反之，CommonJS 逻辑文件保持 `.js`，被 jest `require`。测试文件本身按被测对象选扩展名：测 CJS 用 `.test.js`，测 ESM 用 `.test.mjs`。

#### 1.5 无 git 约定【固定架构】

本仓库**不使用 git**：所谓「提交」= 保存文件 + 通过验证，全程不执行任何 git 命令。删除不可逆——删过程文件前，先确认关键信息已入总结/日志。

### 可复制提示词

```
初始化 card-battle-framework 项目骨架：

1) 建二分目录树：framework/(engine, config, ui/shell, **/dist) · card-games/<game>/(config/ · run.js · web/) · tooling/build/ · __tests__/。

2) package.json：
   - 不要写 "type":"module"（全仓默认 CommonJS）
   - scripts: test / build:esm / gen:cards + 每游戏一条 CLI 冒烟
     test = "NODE_OPTIONS='--experimental-vm-modules' jest --verbose"
     build:esm = "node tooling/build/convert-to-esm.mjs"
     gen:cards = "node tooling/build/gen-card-data.mjs"
     <game> = "node card-games/<game>/run.js"
   - devDependencies 只放 jest ^29

3) jest.config.js：
   testEnvironment: 'node'
   testMatch: ['**/__tests__/**/*.test.js', '**/__tests__/**/*.test.mjs']
   transform: {}   // 不转译，靠 --experimental-vm-modules 原生 ESM

4) 模块格式边界（铁律）：
   - 引擎 + 配置 + CLI + game-pack 逻辑文件 = CommonJS(.js, module.exports/require)
   - UI 外壳 + 浏览器注入数据 + dist 产物 = ESM(.mjs, export/import)
   - 被 jest import 的模块必须 .mjs；含 export 的 .js 会被当 CJS 抛 SyntaxError
   - 测 CJS 用 *.test.js，测 ESM 用 *.test.mjs

5) 运行约定：
   - 跑测试：NODE_OPTIONS='--experimental-vm-modules' npx jest <file> --verbose
     （纯 npx jest 会因 ESM 报错）
   - 语法检查：node --check <file>，且必须配 ls -la 确认文件非 0 字节
   - 本仓库不使用 git
```

### 避坑清单

- **纯 `npx jest` 必炸**：不带 `NODE_OPTIONS='--experimental-vm-modules'`，`.mjs` 测试会因 ESM 报错。跑测试一律 `NODE_OPTIONS='--experimental-vm-modules' npx jest <file> --verbose`。
- **`node --check` 对 0 字节文件也判「通过」**：语法检查不能证明文件非空。写完文件后须 `ls -la <file>` 确认字节数 > 0，防止空文件蒙混过关。
- **误加 `"type":"module"`**：一旦加上，所有 `.js` 变 ESM、`require` 失效，引擎/配置层与 CLI 全线崩。本仓靠「无 type + `.mjs` 扩展名」区分格式，绝不改这一点。
- **含 `export` 的 `.js` 被 jest 当 CJS**：症状是 `SyntaxError: Unexpected token 'export'`。修法是把该文件改名 `.mjs`（或把它改回纯 CommonJS）。
- **屏幕类写屏幕级单测**：`node` 环境无 DOM，渲染屏无法在 Jest 里断言。改为对底层纯函数、数据一致性、theme 契约写单测，DOM 交给浏览器冒烟。

---

## §2 引擎核心

### 设计要点

#### 2.1 引擎四文件职责【固定架构】

`framework/engine/` 四个 CommonJS 文件，输入 Command、输出新的 GameState，不依赖任何 DOM/网络/游戏配置：

| 文件 | 职责 | 导出 |
|------|------|------|
| `rng.js` | 确定性随机源（同种子同序列，供洗牌/抽样/回放） | `{ SeededRNG }` |
| `effects.js` | 卡牌效果注册表（cardId → 触发器函数集） | `{ EffectRegistry }` |
| `gameEngine.js` | 状态机 + 命令处理 + 胜负判定 + 合法命令枚举 | `{ createGame, processCommand, checkWinner, getLegalCommands, runAITurn }` |
| `aiController.js` | 四级难度决策（easy/medium/hard/expert） | `{ getAICommands, evaluateBoard, calculateLethal, evaluateThreat, isBuffSpell, findBestSequence }` |

#### 2.2 SeededRNG（rng.js）【固定架构】

Xorshift 确定性伪随机，构造 `new SeededRNG(seed)` 后 `state = seed`。核心签名：

- `next()`：推进 `state`（`^= state << 13; ^= state >> 17; ^= state << 5`），返回 `(state >>> 0) / 4294967296` ∈ [0,1)。
- `nextInt(min, max)`：`Math.floor(next() * (max - min)) + min`，取 `[min, max)` 整数。
- `choice(arr)`：空数组返回 `undefined`，否则 `arr[nextInt(0, arr.length)]`。
- `shuffle(arr)`：返回**新数组**（Fisher–Yates，不改原数组）。
- `clone()`：复制出 seed 与当前 `state` 都相同的新实例。

确定性是回放、AI 模拟、可复现测试的地基：同一 seed + 同一命令序列 → 同一终局。

#### 2.3 EffectRegistry（effects.js）【固定架构】

内部一个 `Map`：`cardId -> { <trigger>: fn }`。方法：

- `register(cardId, effects)`：登记某卡的触发器函数集。
- `has(cardId, trigger)`：该卡该触发器是否为函数。
- `getTriggers(cardId)`：列出该卡已注册的触发器名。
- `execute(cardId, trigger, state, self, context)`：查不到卡或该触发器非函数 → 原样返回 `state`；否则调用 `fn(state, self, context)` 并返回其结果。
- `allCardIds()`：列出所有已注册 cardId。

触发器函数签名固定为 `(state, self, context) => state`——**收 state、返回 state**。`self` 是触发效果的实体（随从/法术/建筑），`context` 携带附加信息（如 `targetId`）。

#### 2.4 gameEngine.js 关键签名与命令流【固定架构】

对外五个导出：

- `createGame(pack, config)`：由 pack.rules.flags 与 config 建初始 state。把 `rng`（新 `SeededRNG(config.seed)`）、`rules`（= pack.rules）、`effects`（= pack.registry）、`getCardById`（= pack.getCardById）挂进 state，随 state 流动。初始 `phase='MULLIGAN'`、`currentPlayer=0`、`winner=null`。
- `processCommand(state, command)`：**先 `cloneState` 出新 state**（不可变），再按 `command.type` 分派到内部处理器；若 `state.winner !== null` 直接返回带 `error:'Game is over'` 的克隆。命令类型：`MULLIGAN / PLAY_CARD / ATTACK / END_TURN / CONCEDE`。非法命令返回带 `error` 字段的状态、不抛异常、不改原 state。
- `checkWinner(state)`：见 §2.6。
- `getLegalCommands(state)`：枚举当前可执行命令（MULLIGAN 阶段列换牌选项；MAIN 阶段列可出的牌 + 可攻击的目标 + END_TURN）。`winner !== null` 时返回 `[]`。
- `runAITurn(state, difficulty)`：驱动一整个 AI 回合，直到该方 END_TURN 或分出胜负。

内部处理器（不导出，但属固定架构）：`handleMulligan / handlePlayCard / handleAttack / handleEndTurn / handleConcede`，以及辅助 `createMinion / createBuilding / getEffectiveCost / computeAttackTargets / processDeaths / maybeSettleDeaths / createPlayerState`。

`processDeaths(state)`：对两名玩家，捞出 `health <= 0` 的随从，逐个执行其 `deathrattle`，移入 `graveyard`，再从 `field` 剔除。

#### 2.5 单向依赖铁律【固定架构 · 必读】

**引擎层永不反向依赖游戏配置**：`framework/engine/**` 绝不 `require('card-games/<game>/config' | './cards' | './effects' | './rules')`。所有游戏差异都通过 pack 对象随 state 传入（`state.rules` / `state.effects` / `state.getCardById`）。

具体到 `gameEngine.js` 的 `require` 布局：

- **顶层只 `require('./rng')`**——引擎唯一的编译期依赖是 RNG。
- **`runAITurn` 内部惰性 `require('./aiController')`**——把「引擎 ↔ AI」的循环依赖破在运行时：AI 需要调 `processCommand`（在 gameEngine 里），gameEngine 又要调 AI，若两边都在顶层 require 就成环。惰性 require 只在真正跑 AI 回合时才加载 aiController，绕开循环。

一句话记法：**引擎顶层依赖只有 rng，AI 惰性加载破环，游戏差异一律走 state。**

#### 2.6 checkWinner 值域铁律【固定架构 · 必读】

`checkWinner(state)` 的返回值域严格为 **`0 | 1 | 'draw' | null`**：

- `state.winner !== null` → 直接返回 `state.winner`
- 两方基地血量都 `<= 0` → `'draw'`
- 仅座位 0 基地 `<= 0` → `1`（座位 1 获胜）
- 仅座位 1 基地 `<= 0` → `0`（座位 0 获胜）
- `state.turn` 超过 `maxTurns` → `'draw'`
- 否则 → `null`（未分胜负）

**判胜负一律用 `!== null`，严禁 `!winner`。** 因为座位 0 获胜时返回的是数字 `0`——它是 falsy，`!winner` 会把「座位 0 获胜」误判成「没赢」。这是本框架最容易踩、后果最严重的坑。

```javascript
// 正确：
const w = checkWinner(state);
if (w !== null) state.winner = w;   // 0 也是合法胜者

// 错误：座位 0 获胜(0)被 falsy 吞掉，游戏永不结束 / 误判平局
if (checkWinner(state)) { /* ... */ }   // 禁止
```

#### 2.7 cloneState 三步铁律【固定架构 · 必读】

`processCommand` 每次都先克隆 state 保持不可变。但 state 上挂着**无法被 JSON 序列化**的成员：`rng`（`SeededRNG` 实例，`JSON.parse(JSON.stringify)` 会丢掉它的类方法，只剩裸数据）、`rules`（含 hooks 函数）、`effects`（`EffectRegistry` 实例）、`getCardById`（函数）。直接序列化会把这些变成废数据或丢失。

固定三步：

```javascript
function cloneState(state) {
  // 1) 取出不可序列化的引用
  const { rng, rules, effects, getCardById } = state;
  // 2) 把它们置 null 后再深拷贝其余部分（JSON 只序列化纯数据）
  const cloned = JSON.parse(
    JSON.stringify({ ...state, rng: null, rules: null, effects: null, getCardById: null })
  );
  // 3) 回填原引用（同一个 SeededRNG 实例 / 同一份 rules / effects / getCardById）
  cloned.rng = rng;
  cloned.rules = rules;
  cloned.effects = effects;
  cloned.getCardById = getCardById;
  return cloned;
}
```

要点：**回填的是原对象引用，不是拷贝**。`rng` 尤其关键——回填同一个 `SeededRNG` 实例，才能让随机序列在整局内连续推进、且保持确定性；若每次克隆都新建 rng，序列会被重置，回放与仿真全废。

#### 2.8 状态机 INIT → MULLIGAN → MAIN → END【固定架构】

对局生命周期概念上四段，其中 `state.phase` 字段实际只取 `'MULLIGAN'` 与 `'MAIN'`，首尾两段由构造时机与 `winner` 表达：

| 段 | 表达方式 | 发生什么 |
|----|----------|----------|
| INIT | `createGame` 构造那一刻 | 读 flags + config 建初始 state，洗牌发起手，`phase='MULLIGAN'`，`currentPlayer=0`，`winner=null` |
| MULLIGAN | `phase === 'MULLIGAN'` | 双方各换一次起手牌；两方都 `mulliganDone` 后切 `phase='MAIN'`、`currentPlayer=0` |
| MAIN | `phase === 'MAIN'` | 正常回合：出牌 / 攻击 / 结束回合；每回合切手、加法力、抽牌、刷新随从可攻击态 |
| END | `winner !== null` | 分出胜负（无独立 phase 值）；此后 `processCommand` 拒绝新命令、`getLegalCommands` 返回 `[]` |

判「是否终局」一律看 `winner !== null`（§2.6 铁律），不看 phase。

### 可复制提示词

```
实现 framework/engine/ 四个 CommonJS 文件（输入 Command、输出新 GameState，不依赖 DOM/网络/游戏配置）：

【rng.js】导出 { SeededRNG }
  class SeededRNG { constructor(seed){ this.seed=seed; this.state=seed; } }
  next(): state ^= state<<13; state ^= state>>17; state ^= state<<5; return (state>>>0)/4294967296
  nextInt(min,max): Math.floor(next()*(max-min))+min
  choice(arr): 空数组返回 undefined，否则 arr[nextInt(0,arr.length)]
  shuffle(arr): 返回新数组(Fisher–Yates)，不改原数组
  clone(): 复制 seed 与当前 state

【effects.js】导出 { EffectRegistry }
  内部 Map: cardId -> { <trigger>: fn }
  register(cardId, effects) / has(cardId,trigger) / getTriggers(cardId) / allCardIds()
  execute(cardId, trigger, state, self, context):
    查不到或非函数 -> 原样返回 state；否则 return fn(state, self, context)
  触发器函数签名固定 (state, self, context) => state

【gameEngine.js】导出 { createGame, processCommand, checkWinner, getLegalCommands, runAITurn }
  顶层只 require('./rng')；runAITurn 内部惰性 require('./aiController') 破循环依赖
  createGame(pack, config): 新建 SeededRNG(config.seed)，把 rng/rules/effects/getCardById 挂进 state
    随 state 流动；初始 phase='MULLIGAN', currentPlayer=0, winner=null
  processCommand(state, command): 先 cloneState 保持不可变；winner!==null 返回 {..clone, error:'Game is over'}
    按 command.type 分派 MULLIGAN/PLAY_CARD/ATTACK/END_TURN/CONCEDE；非法命令返回带 error 的状态，不抛异常
  cloneState(state): 三步——
    1) const { rng, rules, effects, getCardById } = state
    2) cloned = JSON.parse(JSON.stringify({ ...state, rng:null, rules:null, effects:null, getCardById:null }))
    3) 回填原引用 cloned.rng=rng; cloned.rules=rules; cloned.effects=effects; cloned.getCardById=getCardById
    （回填的是原 SeededRNG 实例，不是拷贝——否则随机序列被重置）
  checkWinner(state): 值域严格 0 | 1 | 'draw' | null
    winner!==null 返回 winner；两方基地<=0 -> 'draw'；仅座位0<=0 -> 1；仅座位1<=0 -> 0；turn>maxTurns -> 'draw'；否则 null
    调用方判胜负一律 (w !== null)，严禁 (!w)——座位0获胜返回数字0是 falsy
  getLegalCommands(state): winner!==null 返回 []；MULLIGAN 列换牌；MAIN 列可出牌+可攻击目标+END_TURN
  runAITurn(state, difficulty): 循环 getAICommands -> processCommand，直到该方 END_TURN 或 winner!==null

【aiController.js】导出 { getAICommands, evaluateBoard, calculateLethal, evaluateThreat, isBuffSpell, findBestSequence }
  getAICommands(state, difficulty): MULLIGAN 阶段保留全部起手；MAIN 按 easy/medium/hard/expert 分派(default->easy)
  evaluateBoard(state, playerIndex): 场面打分（我方随从加分、敌方减分、基地血差、手牌差、建筑加成）
  calculateLethal(state, playerIndex): 敌方场上无随从且我方总攻>=敌方基地血 -> { canLethal:true, sequence:[...] }
  evaluateThreat(minion): 威胁评估（攻击力×血量，高威胁随从优先用法术清除）
  isBuffSpell(cardDef): 识别 buff 法术卡（配合高攻随从打出最大化伤害）
  findBestSequence(state, playerIndex, depth): 深度优先搜索模拟多种出牌顺序（depth=2），选最优路径

状态机四段：INIT(createGame 构造) -> MULLIGAN(phase) -> MAIN(phase) -> END(winner!==null，无独立 phase)。
判终局一律看 winner!==null，不看 phase。
示例代码保持游戏无关：不出现任何具体卡名/阵营名/写死颜色。
```

### 避坑清单

- **`!winner` / `!checkWinner()` 是致命 bug**：座位 0 获胜返回数字 `0`（falsy），会被误判成「没赢」。全代码库判胜负一律 `!== null`。这条要在 review 时专门 grep 检查。
- **cloneState 忘了回填 / 回填成拷贝**：直接 `JSON.parse(JSON.stringify(state))` 会让 `rng` 丢掉类方法（`next` 等消失）、`effects`/`rules`/`getCardById` 变废；每次克隆新建 rng 则随机序列被重置，回放与仿真失真。必须回填**原引用**。
- **引擎顶层 require aiController 会成环**：aiController 依赖 `processCommand`，gameEngine 又要调 AI。必须把 aiController 的 require 放进 `runAITurn` 内部（惰性），顶层只 require rng。
- **引擎里出现 `require('../../card-games/<game>/config/...')`**：方向反了，破坏单向依赖铁律。游戏差异只能通过 pack 随 state 流入。
- **`shuffle` 原地改数组**：会污染调用方传入的牌组。实现必须返回新数组。
- **把「终局」用 phase 表达**：本框架没有 `'END'` phase 值，终局只由 `winner !== null` 表达。给 state 造一个 `phase='END'` 会与引擎其余逻辑（只认 MULLIGAN/MAIN）不一致。
- **触发器函数忘了 return state**：`execute` 用返回值作为新 state，效果函数若不 `return state`，会把 state 变成 `undefined`。

---

## §3 配置装载 + game-pack 契约（契约锚点★）

> 本节钉死 game-pack 契约、schema 白名单、三层扩展性模型。per-game prompt 的配置章节会以「接口 shape 见框架级 §3」引用本节，故此处所有常量、shape、报错文案均以 `framework/config/**` 与 `framework/engine/gameEngine.js` 源码为准、逐字对齐，不凭记忆。

### 设计要点

#### 3.1 config 层职责与「唯一 require game-pack」边界【固定架构 · 必读】

`framework/config/` 两个 CommonJS 文件，是「游戏差异 → 引擎」的唯一进料口：

| 文件 | 职责 | 导出 |
|------|------|------|
| `schema.js` | 按白名单校验 game-pack 结构（卡牌必填字段 / flags 值域 / hooks 白名单），非法即同步 `throw` | `{ validate, VALID_TYPES, VALID_FLAG_NAMES, VALID_HOOK_NAMES, FLAG_ENUMS }` |
| `loadGamePack.js` | 动态装载 `card-games/<game>/config/`、跑 `validate`、建 `EffectRegistry` 并注册效果、对死触发器告警，产出可喂引擎的 pack | `{ loadGamePack, warnDeadTriggers, LIVE_TRIGGERS, DEAD_TRIGGERS }` |

**铁律：`loadGamePack.js` 是全仓唯一允许 `require('card-games/<game>/config/...')` 的地方**（源码为 `require(path.join(__dirname, '..', '..', 'games', gameId, 'config'))`，`gameId` 即目录名）。引擎层永不 require game-pack（§2.5 单向依赖铁律），只消费 `loadGamePack` 交出的 pack，随 state 流动（`state.rules` / `state.effects` / `state.getCardById`）。config 层在此承上启下：把磁盘上散落的游戏差异文件，装配成一个通过校验的内存 pack 对象。

#### 3.2 三层扩展性模型【固定架构 · 必读】—— 新游戏战斗逻辑的唯一落点

一款新游戏带来的所有新战斗逻辑，只能落进以下三层之一；`framework/` 代码零改动：

| 层 | 承载物 | 形态 | 引擎如何消费 |
|----|--------|------|--------------|
| ① 单卡级新行为 | `EffectRegistry` | 触发器函数 `(state, self, context) => state` | 引擎在 6 个调度点按 `cardId + trigger` `execute`（见 3.5） |
| ② 规则级声明差异 | `rules.flags` | 纯数据（数值 / 字符串 / 布尔） | 引擎读 flag 值走不同分支（如 `attackRule` / `deathTiming`） |
| ③ 规则级自定义逻辑 | `rules.hooks` | 签名固定、走白名单的函数 | 引擎在固定注入点「有则调用、无则走默认实现」（见 3.7） |

三层的边界即扩展纪律：**能用数据表达的差异走 ①/②，只有确实需要新代码逻辑时才用 ③**。**新增一个 hook 必须先把它的名字加进 `schema.js` 的 `VALID_HOOK_NAMES` 白名单**——否则装载时校验直接抛错（见 3.3）。这保证 hook 集合是显式、可枚举、可审计的，而非任由 game-pack 塞任意键。

#### 3.3 schema 校验白名单与报错文案【契约锚点 · 必读】

`validate(pack)` 逐项核验，任何一项不满足即 `throw new Error(...)`（同步抛，不返回错误码、不静默）。以下常量与文案逐字对齐源码。

**卡牌类型与必填字段**
- `VALID_TYPES = ['minion', 'spell', 'building']`
- `REQUIRED_CARD_FIELDS = ['id', 'name', 'faction', 'type', 'cost']`（每张卡这 5 个字段不得为 `undefined` / `null`）
- `minion` 另需数值 `attack`；`minion` 与 `building` 另需数值 `health`

**flags 校验结构**（`FLAG_TYPES` 决定合法键名 + JS 类型，`FLAG_ENUMS` 再约束枚举值域，`VALID_FLAG_NAMES = Object.keys(FLAG_TYPES)`）

| flag | JS 类型 | 值域约束 |
|------|---------|----------|
| `baseHealth` | `number` | — |
| `maxPower` | `number` | — |
| `maxTurns` | `number` | — |
| `startHand` | `number` | — |
| `startPower` | `number` | 可取 0，但 MAIN 阶段引擎会置 1（见避坑清单） |
| `attackRule` | `string` | 枚举 `['clear-board', 'taunt']` |
| `deathTiming` | `string` | 枚举 `['attack-only', 'after-every-command']` |
| `hasRarity` | `boolean` | — |

flags 校验逻辑：未知 flag 名 → 抛；类型与 `FLAG_TYPES` 不符 → 抛；落入 `FLAG_ENUMS` 的键但值不在枚举内 → 抛。

**hooks 校验**：`VALID_HOOK_NAMES = ['getEffectiveCost', 'filterAttackTargets', 'canAttackTarget', 'onCreatePlayer', 'afterCommand']`。键不在白名单 → 抛；值非函数 → 抛。

**报错文案原文表**（抄准，`${}` 为运行时插值）：

| 触发条件 | 报错文案（原文） |
|----------|------------------|
| pack 非对象 | `game-pack must be an object` |
| `meta.id` 缺失 | `game-pack.meta.id is required` |
| `cards.allCards` 非数组 | `game-pack.cards.allCards must be an array` |
| 卡缺必填字段 | `card ${card.id || '?'} missing field: ${f}` |
| 卡 type 非法 | `card ${card.id} invalid type: ${card.type}` |
| minion 缺数值 attack | `minion ${card.id} needs numeric attack` |
| minion / building 缺数值 health | `${card.type} ${card.id} needs numeric health` |
| rules 缺失 / 非对象 | `game-pack.rules required` |
| 未知 flag | `unknown rule flag: ${name}` |
| flag 类型不符 | `flag ${name} must be ${FLAG_TYPES[name]}` |
| flag 枚举越界 | `flag ${name} invalid value: ${flags[name]}` |
| 未知 hook | `unknown rule hook: ${name}` |
| hook 非函数 | `hook ${name} must be a function` |
| registerEffects 非函数 | `game-pack.registerEffects must be a function` |

#### 3.4 loadGamePack 装载流程 + warnDeadTriggers【固定架构】

`loadGamePack(gameId)` 五步：
1. `const pack = require(path.join(__dirname, '..', '..', 'games', gameId, 'config'))`——动态定位游戏目录（gameId 即目录名）。
2. `validate(pack)`——不通过直接抛（见 3.3），后续步骤不执行。
3. `const registry = new EffectRegistry()`。
4. `pack.registerEffects(registry)`——game-pack 把各卡效果注册进这张表。
5. `warnDeadTriggers(registry)`——扫描死触发器，`console.warn` 告警（非错误，不中断装载）。

返回 `{ ...pack, registry, getCardById: pack.cards.getCardById }`：在 pack 之上补挂 `registry`（供引擎 `state.effects`）与顶层 `getCardById`（从 `pack.cards.getCardById` 上提，供引擎 `state.getCardById`）。

`warnDeadTriggers(registry)`：遍历 `registry.allCardIds()`，对每卡 `registry.getTriggers(cardId)`，若某 trigger ∈ `DEAD_TRIGGERS` 则 `console.warn`，文案原文：
```
[loadGamePack] card "<cardId>" registers dead trigger "<trigger>" — engine does not dispatch it (live triggers: <LIVE_TRIGGERS 以 ', ' 拼接>).
```
- `LIVE_TRIGGERS = ['battlecry', 'onPlay', 'onBuild', 'deathrattle', 'onTurnStart', 'onTurnEnd']`
- `DEAD_TRIGGERS = ['onAttack', 'aura', 'heroPower']`

#### 3.5 仅 6 触发器被引擎调度【契约锚点 · 必读】

引擎在且仅在 6 处调 `state.effects.execute(...)`，对应 6 个「活」触发器：

| 触发器 | 调度位置 | execute 调用（cardId, trigger, self, context） |
|--------|----------|-----------------------------------------------|
| `battlecry` | `handlePlayCard`，minion 落场后 | `execute(minion.cardId, 'battlecry', state, minion, { targetId })` |
| `onPlay` | `handlePlayCard`，spell 打出 | `execute(card.cardId, 'onPlay', state, card, { targetId })` |
| `onBuild` | `handlePlayCard`，building 落场后 | `execute(building.cardId, 'onBuild', state, building, { targetId })` |
| `deathrattle` | `processDeaths`，随从 `health <= 0` 入墓前 | `execute(minion.cardId, 'deathrattle', state, minion, {})` |
| `onTurnEnd` | `handleEndTurn`，切手前遍历当前行动方场面 | `execute(minion.cardId, 'onTurnEnd', state, minion, {})` |
| `onTurnStart` | `handleEndTurn`，切手后遍历新行动方场面 | `execute(minion.cardId, 'onTurnStart', state, minion, {})` |

`onAttack` / `aura` / `heroPower` 是**预留但未接线**的死触发器：引擎无任何 execute 点。为死触发器注册效果**不会报错、会静默失效**，只由 `warnDeadTriggers` 在装载时 `console.warn`（设计内输出，非缺陷）。新行为必须挂到上述 6 个活触发器之一，或走 hook（§3.7）。

#### 3.6 computeAttackTargets 返回 `{minionTargets, canAttackBase}`【契约锚点 · 必读】

`computeAttackTargets(state, attacker)` 返回 `{ minionTargets, canAttackBase }`：
- `minionTargets`：默认候选 = 对方场上**非潜行（无 `stealth` keyword）随从**数组。
- `canAttackBase`：布尔，由 `flags.attackRule` 决定——`'taunt'` → 对方场上无嘲讽（`taunt` keyword）随从时可攻基地；`'clear-board'`（默认）→ 对方场上无随从时可攻基地。
- `rules.hooks.filterAttackTargets(state, attacker, result)` 可精炼此 result（缺省则原样返回；hook 返回 falsy 时回退原 result）。

**同一路径原则**：`handleAttack`（执行攻击时校验目标合法性）与 `getLegalCommands`（枚举可攻击命令）**都调用同一个 `computeAttackTargets`**。校验与枚举走同一决策函数 → 二者永不脱同步：不会枚举出一个执行时被拒的攻击，反之亦然。

#### 3.7 五个白名单 hook 的默认实现【固定架构】

每个 hook 引擎都给了「缺省即默认行为」，故不定义任何 hook 的 game-pack 零受影响、无需改引擎：

| hook | 引擎注入点 | 缺省默认行为 | 定义后能做什么 |
|------|-----------|-------------|---------------|
| `getEffectiveCost(state, player, def, base)` | 出牌与合法命令枚举算费用时 | 返回 `def.cost` 原值 | 返回折算后的费用（返回 `null` / `undefined` 时回退 base） |
| `filterAttackTargets(state, attacker, result)` | `computeAttackTargets` 内 | 原样返回 result | 精炼 `{minionTargets, canAttackBase}` |
| `canAttackTarget(state, attacker, target)` | `handleAttack` 对随从目标 | 放行（视为可攻击） | 返回 `false` 拦截该次攻击 |
| `onCreatePlayer(playerState, rules)` | `createPlayerState` 建每名玩家后 | 不改玩家 | 给初始玩家状态加自定义字段 / 初值 |
| `afterCommand(resultState, command)` | `processCommand` 每条命令处理后 | 不动 result | 命令后置钩子（返回 falsy 时回退原 result） |

#### 3.8 game-pack 契约表【契约锚点】

一款游戏 = `card-games/<game>/config/` 目录。以下为 config 层校验并消费的 CJS 接口（ESM 视觉 / 数据文件见 §0.3，不在本节校验范围）：

| 文件 | 必须导出的 shape | config 层如何用 |
|------|------------------|----------------|
| `meta.js` | `{ id, name, ... }`，`id` 必填、唯一 | `pack.meta.id` 缺失即抛 |
| `cards.js` | `allCards`（卡定义数组）+ `getCardById(id)` + `validateDeck(cardIds)`；卡必填 `id/name/faction/type/cost`，minion 加 `attack/health`，building 加 `health` | `validate` 遍历 `pack.cards.allCards`；`loadGamePack` 上提 `pack.cards.getCardById` |
| `effects.js` | `registerAllEffects(registry) => void`：对需要行为的卡 `registry.register(cardId, { <trigger>: fn })`（纯关键词由引擎内建处理，不在此注册） | index 再导出为 `registerEffects`，装载第 4 步被调用 |
| `rules.js` | `{ flags, hooks }`：flags 键 ∈ FLAG_TYPES 且值域合法；hooks 键 ∈ VALID_HOOK_NAMES 且值为函数 | `validate` 校验 flags / hooks；引擎读 `state.rules.flags` / `state.rules.hooks` |
| `index.js` | 聚合 `{ meta, cards, rules, registerEffects }`（`registerEffects` = `effects.js` 的 `registerAllEffects`） | `loadGamePack` require 的就是它；`validate` 要求 `registerEffects` 为函数 |

### 可复制提示词

```
实现 framework/config/ 两个 CommonJS 文件（游戏差异 → 引擎的唯一进料口）：

【schema.js】导出 { validate, VALID_TYPES, VALID_FLAG_NAMES, VALID_HOOK_NAMES, FLAG_ENUMS }
  VALID_TYPES = ['minion','spell','building']
  REQUIRED_CARD_FIELDS = ['id','name','faction','type','cost']
  FLAG_TYPES = { baseHealth:'number', maxPower:'number', maxTurns:'number', startHand:'number',
                 startPower:'number', attackRule:'string', deathTiming:'string', hasRarity:'boolean' }
  VALID_FLAG_NAMES = Object.keys(FLAG_TYPES)
  FLAG_ENUMS = { attackRule:['clear-board','taunt'], deathTiming:['attack-only','after-every-command'] }
  VALID_HOOK_NAMES = ['getEffectiveCost','filterAttackTargets','canAttackTarget','onCreatePlayer','afterCommand']
  validate(pack): 同步校验，任何一项不满足即 throw new Error(...)（文案逐字）：
    - 非对象            -> 'game-pack must be an object'
    - !meta.id          -> 'game-pack.meta.id is required'
    - cards.allCards 非数组 -> 'game-pack.cards.allCards must be an array'
    - 遍历 allCards：
        缺必填字段 -> `card ${id||'?'} missing field: ${f}`
        type∉VALID_TYPES -> `card ${id} invalid type: ${type}`
        minion 无数值 attack -> `minion ${id} needs numeric attack`
        minion|building 无数值 health -> `${type} ${id} needs numeric health`
    - !rules            -> 'game-pack.rules required'
    - 遍历 flags：
        未知名 -> `unknown rule flag: ${name}`
        类型不符 -> `flag ${name} must be ${FLAG_TYPES[name]}`
        枚举越界 -> `flag ${name} invalid value: ${value}`
    - 遍历 hooks：
        键∉白名单 -> `unknown rule hook: ${name}`
        值非函数 -> `hook ${name} must be a function`
    - registerEffects 非函数 -> 'game-pack.registerEffects must be a function'

【loadGamePack.js】导出 { loadGamePack, warnDeadTriggers, LIVE_TRIGGERS, DEAD_TRIGGERS }
  LIVE_TRIGGERS = ['battlecry','onPlay','onBuild','deathrattle','onTurnStart','onTurnEnd']
  DEAD_TRIGGERS = ['onAttack','aura','heroPower']
  loadGamePack(gameId):
    1) pack = require(path.join(__dirname,'..','..','games',gameId,'config'))
    2) validate(pack)
    3) registry = new EffectRegistry()
    4) pack.registerEffects(registry)
    5) warnDeadTriggers(registry)
    return { ...pack, registry, getCardById: pack.cards.getCardById }
  warnDeadTriggers(registry): 遍历 allCardIds() × getTriggers()，trigger∈DEAD_TRIGGERS 则 console.warn：
    `[loadGamePack] card "<id>" registers dead trigger "<t>" — engine does not dispatch it (live triggers: <LIVE_TRIGGERS join ', '>).`

game-pack 的 rules.js 骨架（游戏无关，抽象键，勿填具体数值）：
  module.exports = {
    flags: {
      baseHealth: <number>, maxPower: <number>, maxTurns: <number>,
      startHand: <number>, startPower: <number>,
      attackRule: 'clear-board' | 'taunt',
      deathTiming: 'attack-only' | 'after-every-command',
      hasRarity: <boolean>,
    },
    hooks: {
      // 仅可用白名单键，缺省即走引擎默认；新增键须先进 schema.VALID_HOOK_NAMES
      // getEffectiveCost / filterAttackTargets / canAttackTarget / onCreatePlayer / afterCommand
    },
  };

铁律：
- 唯一 require game-pack 的地方是 loadGamePack.js；引擎永不 require game-pack。
- 引擎只调度 6 个活触发器；onAttack/aura/heroPower 未接线，注册即静默失效并 console.warn。
- computeAttackTargets(state,attacker) 返回 { minionTargets, canAttackBase }，供攻击校验与命令枚举共用。
示例代码保持游戏无关：不出现任何具体卡名/阵营名/写死颜色。
```

### 避坑清单

- **hook 缺省即引擎默认 → 新游戏零改引擎**：五个白名单 hook 引擎都备了默认实现，不定义就走默认。反过来，凡「所有游戏都需要」的通用逻辑应写进引擎默认，别塞进某游戏的 hook。
- **未知 hook / 非函数 hook 直接抛**：文案分别为 `unknown rule hook: ${name}` 与 `hook ${name} must be a function`。**新增 hook 必须先进 `VALID_HOOK_NAMES` 白名单**，否则装载即崩——这是三层扩展性模型的显式闸门。
- **`startPower` flag 可取 0，但 MAIN 阶段引擎会把双方 `power`/`maxPower` 置 1**：这是通则，别因 `startPower=0` 就以为 MAIN 开局法力为 0。（此为框架现行为，不点名具体游戏。）
- **为死触发器注册效果只 `console.warn` 不报错**：`onAttack`/`aura`/`heroPower` 效果会静默失效，且 warn 极易被忽略。新行为要挂到 6 个活触发器之一，或改走 hook。
- **`pack.cards.allCards` 才是被校验的卡池**：schema 校验的是 `pack.cards.allCards`（不是 `pack.cards` 本身为数组）。别把卡池直接当 `pack.cards` 数组导出，否则 `game-pack.cards.allCards must be an array` 会抛。
- **`getCardById` 有两处位置**：game-pack 导出的是 `pack.cards.getCardById`，`loadGamePack` 会把它上提为顶层 `pack.getCardById`；引擎用的是顶层那个（`state.getCardById`）。两处指向同一函数，别只挂一处。
- **引擎里出现 `require('card-games/<game>/config/...')`**：方向反了，破坏单向依赖铁律。全仓唯一 require game-pack 的地方是 `loadGamePack.js`。

---

## §4 UI 外壳 + 主题（契约锚点★）

> 本节钉死「共用 UI 外壳」的组成、外壳边界铁律（3 条 grep）、theme 描述符 shape、boot 序列、4 个 store 工厂 API 与 KEY 命名、deckRules 声明式谓词，以及 `.mjs`/`.js` 模块格式边界。per-game prompt 的「主题与外壳接入」章节会以「theme shape / store API 见框架级 §4」引用本节，故此处所有 shape、常量、方法名、grep 规则均以 `framework/ui/shell/**` 与 `AGENTS.md` 源码为准、逐字对齐，不凭记忆。**外壳是游戏无关的灰盒**：所有颜色走 themeLoader 注入的 CSS 变量，所有文案/图片走 theme 注入；示例代码一律不出现具体阵营名、游戏名或写死颜色（token 名或 `<color>` 占位）。

### 设计要点

#### 4.1 外壳组成与八件套职责【固定架构 · 必读】

`framework/ui/shell/` 是各游戏共用的 UI 外壳（当前承载 `card-games/` 下各游戏包；dragonball 曾用于验证框架的等价性，已删除，设计提示词保留作历史参考），八类构件各司其职、全部游戏无关：

| 构件 | 文件 | 职责 | 关键签名 |
|------|------|------|----------|
| themeLoader | `themeLoader.mjs` | 把 theme 画成 `:root` CSS 变量 + set 文档标题 | `applyTheme(theme)` |
| app（router） | `app.js` | 从 theme 派生 tabs 与 screens；构造 store/deckRules 并注入各屏；路由守卫 | `new App(theme, cards, presets, runtime)`、`navigate(name, params)` |
| boot | `boot.js` | 单一入口：应用主题 → 构造 router → 落地 home | `bootShell(theme, cards, presets, runtime)` |
| tabBar | `tabBar.js` | 底部页签，tabs 由 App 从 `theme.tabs` 注入 | `new TabBar(app, tabs)` |
| cardRenderer | `cardRenderer.mjs` | 游戏无关卡面渲染，逐字段「存在才渲染」，阵营色走 CSS 变量 | `new CardRenderer({artBasePath, artEnabled})`、`renderCard(card)` |
| deckRules | `deckRules.mjs` | 声明式卡组规则校验器（纯函数），消费 `theme.deck.rules` | `cardMatches(card, m)`、`createDeckRules(rules)` |
| stores | `stores/*.mjs` | 本地存储 4 域：卡组/设置/个人/战绩，ns 前缀隔离 | `create<X>Store(ns)` |
| screens | `screens/*` | 各屏幕：home/gallery/deck/settings/profile/(match/battle/placeholder) | 见 4.5 构造签名表 |

#### 4.2 外壳边界铁律 + 3 条 grep【契约锚点 · 必读】

**铁律**：`framework/ui/**` 永不 `import`/`require` 游戏配置（不出现 `card-games/`）、无 hex 颜色、无游戏专属字符串（游戏名 / 阵营名）。颜色一律走 themeLoader 注入的 CSS 变量（`var(--…)`），文案 / 图片 / 阵营色一律走 theme 注入。三条终检 grep（在仓库根运行，**须均 exit=1，即无任何匹配**，与 `AGENTS.md` 逐字对齐）：

```
grep -rn "card-games/" framework/ui/
grep -rEn "#[0-9a-fA-F]{3,6}" framework/ui/
grep -rEn "<游戏专属串黑名单：各游戏名 + 各阵营名，中英文竖线分隔>" framework/ui/
```

前两条保证「不反向依赖配置层」「不写死颜色」；第三条以两款验证游戏的中英文游戏名/阵营名为黑名单，保证外壳不泄漏任何游戏专属串。新增游戏时把该游戏的专属串补进第三条黑名单再复检。

#### 4.3 theme 描述符 shape【契约锚点 · 必读】

一款游戏的全部观感与文案收敛进一个 `theme` 对象（`card-games/<game>/config/theme.mjs` 默认导出）。以下为**键名结构**（值以 token 名 / `<color>` / `<占位>` 表示，不写任何游戏具体色值或文案）：

```
{
  meta:     { id, title, version },              // id = store 命名空间 + loadGamePack 目录名；title 写文档标题
  tokens:   {                                     // 9 个规范色 token，applyTheme 逐个 setProperty 到 :root
              '--bg-0': <color>, '--bg-1': <color>,
              '--text-0': <color>, '--text-1': <color>,
              '--accent': <color>, '--accent-contrast': <color>,
              '--danger': <color>, '--ok': <color>, '--neutral': <color>,
            },
  fonts:    { '--font-title': <fontStack>, '--font-body': <fontStack> },   // 可选组，缺则跳过
  factions: { <factionId>: <color> },             // 可选组；注入为 --faction-<factionId>，供卡面内联边框色
  tabs:     [ { id, label, icon } ],              // 驱动 tabBar 与 App 屏幕装配；id 决定挂哪类屏
  home:     { logo, subtitle, background?, buttons: [ { id, label, route, params? } ] },
  gallery:  { title, factionLabels: { <factionId>: <label> }, rarities: [ { id, label } ] },
  deck:     { title, rules: { size, maxCopies, groups: [ { key, label, max, match } ] } },
  settings: { title, labels: { difficulty: { <key>: <label> }, animSpeed: { <key>: <label> } } },
  profile:  { title, defaultUsername },
  battle:   { labels: { … }, base: { playerAvatar, opponentAvatar }, card: { artBasePath, artEnabled } },
  match:    { labels: { … } },
}
```

要点：`meta.id` 一物三用（store KEY 前缀、`loadGamePack` 目录名、faction 之外的命名空间）；`tokens` 恰 9 键，缺任一键该 CSS 变量即无注入，页面靠 shell.css 的中性回退；`fonts`/`factions` 为可选组，`applyTheme` 缺则跳过、不抛；`deck.rules` 的 shape 见 4.7；`gallery.rarities` 为空或卡池无 rarity 字段时图鉴稀有度整行不渲染（见 4.8）。

#### 4.4 boot 序列【固定架构】

`bootShell(theme, cards, presets, runtime = {})` 四参、五步（`presets` 为预设卡组数组，`runtime` 为对战引擎门面 + FX 工厂的可选注入，缺省 `{}`）：

1. `applyTheme(theme)`——把 `tokens` + `fonts` 逐个 `root.setProperty(name, value)`，把 `factions` 每键注入 `--faction-<id>`，再 `document.title = meta.title`。
2. `const app = new App(theme, cards, presets, runtime)`——构造 router（内部装配 tabBar / stores / deckRules / screens）。
3. `app.navigate('home')`——落地主页。
4. `window.app = app`——挂全局供调试 / 页签点击回调。
5. `return app`。

`applyTheme` 是纯 DOM、无框架耦合的可单测函数：遍历 `theme.tokens||{}`、`theme.fonts||{}`、`theme.factions||{}`，缺组即空遍历不抛。

#### 4.5 router 与页签路由常量 + 屏幕装配【契约锚点】

`App` 构造时（`constructor(theme, cards, presets, runtime = {})`）：设 `#app` 内 `<div id="tabbar-host"></div><div id="screen-host"></div>`，`new TabBar(this, theme.tabs || [])` 并 mount，再 `_buildScreens(theme)`。

`_buildScreens(theme)`：`ns = theme.meta.id` → 建 4 store（`createDeckStore/ createSettingsStore/ createProfileStore/ createRecordStore`，均传 `ns`）→ `createDeckRules(theme.deck.rules)` → `screens.home = new HomeScreen(this, theme.home, theme.meta)` → 遍历 `theme.tabs` 按 `tab.id` 挂对应屏；有对战 runtime（`rules && registerEffects && cards` 齐备）才建 `EngineBridge` 并登记 `battle` 屏（`battle` 无对应页签）。各屏构造签名（**注意 gallery/deck 收全量 `theme`，settings/profile 只收子块——见避坑 D5 教训**）：

| 屏幕 | 构造签名 | theme 注入 |
|------|----------|-----------|
| HomeScreen | `(app, home, meta)` | `theme.home` + `theme.meta` |
| GalleryScreen | `(app, cards, theme)` | 全量 `theme` |
| DeckScreen | `(app, cards, presets, deckStore, deckRules, theme)` | 全量 `theme` |
| SettingsScreen | `(app, settingsStore, settingsTheme)` | `theme.settings` |
| ProfileScreen | `(app, profileStore, recordStore, profileTheme, difficultyLabels)` | `theme.profile` + `theme.settings.labels.difficulty` |
| MatchScreen | `(app, cards, presets, deckStore, theme)` | 全量 `theme` |
| BattleScreen | `(app, engineBridge, cards, theme, createBattleFx, recordStore, settingsStore)` | 全量 `theme` |
| PlaceholderScreen | `(app, label)` | 仅 `tab.label`（未落地 tab 占位） |

`navigate(name, params)` 守卫：`const next = this.screens[name]; if (!next) return;`（未知路由如未落地的 `onlineLobby` 保持现状、不拆当前屏）→ `this.current.unmount()` → `this.current = next` → 按两个常量集设页签可见/浮动/高亮 → `next.mount(screenHost, params)`。两个路由常量集（抄准取值）：

- `HIDE_TABBAR_ROUTES = new Set(['battle'])`——对战屏隐藏页签。
- `FLOATING_TABBAR_ROUTES = new Set(['home', 'onlineLobby'])`——主页与联网大厅页签浮动。

主页粒子数常量 `EMBER_COUNT = 18` 定义在 `screens/homeScreen.js`（非 `app.js`）。

#### 4.6 4 个 store 工厂 API + KEY 命名空间【契约锚点 · 必读】

四个 store 均为 `create<X>Store(ns)` 工厂，`ns = theme.meta.id`，KEY 恒为 `` `${ns}_<domain>` ``，各游戏 localStorage 天然隔离；每个 store 均对 `typeof localStorage === 'undefined'` 做保护、对损坏 JSON 用 `try/catch` 兜底回默认值：

| 工厂 | KEY | 方法 / 常量 | 默认值 |
|------|-----|-------------|--------|
| `createDeckStore(ns)` | `` `${ns}_decks` `` | `{ loadDecks, saveDeck, deleteDeck, getDeckById, genDeckId, KEY }` | 空数组 |
| `createSettingsStore(ns)` | `` `${ns}_settings` `` | `{ loadSettings, saveSettings, DEFAULT_SETTINGS, KEY }` | `DEFAULT_SETTINGS` |
| `createProfileStore(ns)` | `` `${ns}_profile` `` | `{ loadProfile, saveProfile, DEFAULT_PROFILE, KEY }` | `DEFAULT_PROFILE` |
| `createRecordStore(ns)` | `` `${ns}_records` `` | `{ loadRecords, addRecord, clearRecords, KEY, MAX_RECORDS }` + 顶层 `computeStats(records)` | 空数组 |

契约常量（抄准）：
- `DEFAULT_SETTINGS = { turnTimeout:30, baseHealth:20, startPower:1, maxPower:10, maxTurns:50, startHandSize:3, aiDelay:800, aiDifficulty:'medium', aiAnimSpeed:'normal' }`（`loadSettings` 以 `{ ...DEFAULT_SETTINGS, ...JSON.parse(raw) }` 合并，前向兼容新增字段）。
- `DEFAULT_PROFILE = { username: '' }`（留空，未保存时由 `theme.profile.defaultUsername` 提供每游戏默认名）。
- `MAX_RECORDS = 100`（`addRecord` 超限 `shift()` 淘汰最旧）。
- `genDeckId()` 生成 `` `deck_${Date.now()}_${rand}` ``；`computeStats(records)` 聚合出 `{ total, byDeck, byDifficulty }`（各含 wins/losses/draws/card-games/winRate）。

#### 4.7 deckRules 声明式谓词三形态【契约锚点】

`cardMatches(card, m)` 递归匹配，三形态（YAGNI，规则来自 `theme.deck.rules`）：

- `{ field, eq }`——叶子：`card[m.field] === m.eq`。
- `{ all: [...] }`——全部子谓词都满足（`every`）。
- `{ any: [...] }`——任一子谓词满足（`some`）。

`createDeckRules(rules)` 消费 `rules.size` / `rules.maxCopies` / `rules.groups`（`groups` 为 `[{ key, label, max, match }]`），返回 `{ validate, canAdd, manaCurve, size, maxCopies, groups }`：`validate(cardIds, cardIndex)` 校验总数=size、同名≤maxCopies、各 group≤max、无未知卡，返回 `{ valid, errors, counts }`；`canAdd(cardId, currentIds, cardIndex)` 增量判定；`manaCurve(cardIds, cardIndex)` 返回 8 桶（`cost` 封顶 7）。

#### 4.8 cardRenderer + gallery facet 纯函数【固定架构】

`renderCard(card)` 返回 DOM 元素（非 innerHTML 拼接根节点）：`div.dataset.cardId = card.id`、`div.style.borderLeftColor = ` `` `var(--faction-${card.faction})` `` （着色走内联 `element.style` 的 `var(--faction-<id>)`；**shell.css 不写 per-faction 规则**——元素上的 `faction-<id>` 类由 JS 动态拼接生成（`cardClass` 返回 `` `card full-card faction-${card.faction}` ``，有 rarity 再加 `rarity-${card.rarity}`），是运行时由 `card.faction` 拼出的类名、不触发游戏词 grep；而 shell.css 里若写字面 `.faction-<具体id>{}` 选择器则会命中 grep，故禁），卡面逐字段「存在才渲染」——`cost`/`name`/`type` 恒渲染，`tags`（数组非空）/`techLevel`（`!= null`，前缀 `T`）/`text`/`attack`/`health`/`rarity` 均字段存在才渲染，避免 `Tundefined`/空节点。所有文本经 `_esc` 转义（XSS 安全）。卡面插画路径 `artBasePath`/`artEnabled` 由构造注入、图缺失 `onerror` 降级为文字卡面。

`galleryScreen.mjs` 另导出图鉴/卡组屏共用的纯函数：`COST_BUCKETS`、`matchCost(cost, filter)`、`computeFactionFacet(cards, theme)`、`computeRarityFacet(cards, theme)`、`applyFilters(cards, filter)`。`COST_BUCKETS = [{id:'all'},{id:'0-2'},{id:'3-4'},{id:'5-6'},{id:'7+'}]`（label 用中性 ⚡ + 数字）；`computeFactionFacet` 从卡池实际 `faction` 去重、显示名走 `theme.gallery.factionLabels[id] || id`；`computeRarityFacet` 在 `theme.gallery.rarities` 为空或卡池无 rarity 时返回 `null`（整行不渲染）。

#### 4.9 `.mjs` / `.js` 模块格式边界【契约锚点 · 必读】

**被 jest `await import` 的模块必须 `.mjs`**（含 `export` 的 `.js` 会被 jest 当 CJS 解析、抛 `SyntaxError`）：`themeLoader.mjs` / `cardRenderer.mjs` / `galleryScreen.mjs` / `deckRules.mjs` / `deckScreen.mjs` / `settingsScreen.mjs` / `profileScreen.mjs` / 各 `stores/*.mjs` / 生成的 `cards.data.mjs`。仅浏览器加载、**不进 jest** 的引导 / DOM 屏用 `.js`（Node ≥18 `node --check` 能识别其 ESM）：`app.js` / `boot.js` / `tabBar.js` / `screens/homeScreen.js` / `screens/placeholderScreen.js`。

#### 4.10 DOM 屏幕类不写屏幕级单测的策略【固定架构】

Jest 环境为 `node`（无 jsdom / localStorage / WebSocket）。纯逻辑抽成可单测函数并注入 `document`/`localStorage` 桩（如 `applyTheme`、`cardMatches`/`createDeckRules`、`matchCost`/`computeFactionFacet`/`computeRarityFacet`/`applyFilters`、`computeStats`、各 store 工厂）；**DOM 渲染的屏幕类不写屏幕级单测**，靠「底层纯函数单测 + 数据一致性测试 + 浏览器冒烟」三者组合覆盖。

### 可复制提示词

```
实现 framework/ui/shell/ 共用 UI 外壳（游戏无关灰盒；颜色走 CSS 变量、文案/图片走 theme 注入）：

【themeLoader.mjs】export applyTheme(theme):
  root = document.documentElement.style
  for [name,value] of Object.entries(theme.tokens||{}) root.setProperty(name, value)
  for [name,value] of Object.entries(theme.fonts||{})  root.setProperty(name, value)
  for [id,color]   of Object.entries(theme.factions||{}) root.setProperty(`--faction-${id}`, color)
  if theme.meta?.title  document.title = theme.meta.title   // 缺可选组跳过、不抛

【boot.js】export bootShell(theme, cards, presets, runtime = {}):
  applyTheme(theme)
  const app = new App(theme, cards, presets, runtime)
  app.navigate('home'); window.app = app; return app

【app.js】class App { constructor(theme, cards, presets, runtime = {}) }
  HIDE_TABBAR_ROUTES = new Set(['battle'])
  FLOATING_TABBAR_ROUTES = new Set(['home','onlineLobby'])
  _buildScreens: ns = theme.meta.id; 建 4 store(ns) + createDeckRules(theme.deck.rules);
    home 恒建，其余按 theme.tabs 的 tab.id 挂屏；gallery/deck/match/battle 收全量 theme，
    settings 收 theme.settings，profile 收 theme.profile + theme.settings.labels.difficulty。
  navigate(name, params): next = screens[name]; if(!next) return; current?.unmount();
    current = next; 按两常量集设页签可见/浮动/高亮; next.mount(screenHost, params)

【tabBar.js】class TabBar { constructor(app, tabs) }  // tabs = [{id,label,icon}]

【theme 描述符骨架（游戏无关，token 名 + <color> 占位，勿写具体色值/文案/阵营名）】
export default {
  meta:{ id, title, version },
  tokens:{ '--bg-0':<color>,'--bg-1':<color>,'--text-0':<color>,'--text-1':<color>,
           '--accent':<color>,'--accent-contrast':<color>,'--danger':<color>,'--ok':<color>,'--neutral':<color> },
  fonts:{ '--font-title':<fontStack>,'--font-body':<fontStack> },
  factions:{ <factionId>:<color> },
  tabs:[ { id, label, icon } ],
  home:{ logo, subtitle, background?, buttons:[ { id, label, route, params? } ] },
  gallery:{ title, factionLabels:{ <factionId>:<label> }, rarities:[ { id, label } ] },
  deck:{ title, rules:{ size, maxCopies, groups:[ { key, label, max, match } ] } },
  settings:{ title, labels:{ difficulty:{ <key>:<label> }, animSpeed:{ <key>:<label> } } },
  profile:{ title, defaultUsername },
  battle:{ labels:{…}, base:{ playerAvatar, opponentAvatar }, card:{ artBasePath, artEnabled } },
  match:{ labels:{…} },
}

【store 工厂骨架】create<X>Store(ns):
  const KEY = `${ns}_<domain>`   // decks / settings / profile / records
  load: if(typeof localStorage==='undefined') return <default>;
        try { const raw=localStorage.getItem(KEY); ...JSON.parse... } catch(e){ return <default> }
  save: if(typeof localStorage==='undefined') return; try{ setItem(KEY, JSON.stringify(x)) }catch(e){}
  DEFAULT_SETTINGS={turnTimeout:30,baseHealth:20,startPower:1,maxPower:10,maxTurns:50,
                    startHandSize:3,aiDelay:800,aiDifficulty:'medium',aiAnimSpeed:'normal'}
  DEFAULT_PROFILE={username:''}; MAX_RECORDS=100

【deckRules.mjs 匹配器骨架】
export function cardMatches(card, m){
  if(!card||!m) return false;
  if(m.all) return m.all.every(sub=>cardMatches(card,sub));
  if(m.any) return m.any.some(sub=>cardMatches(card,sub));
  return card[m.field]===m.eq;                       // 三形态: {field,eq}/{all}/{any}
}
export function createDeckRules(rules){ /* 消费 size/maxCopies/groups，返回 validate/canAdd/manaCurve/... */ }

【shell.css 只引用 var(--…)（不写死颜色、不写 per-faction 类）】
  body{ background:var(--bg-0); color:var(--text-0); }
  .btn{ background:var(--accent); color:var(--accent-contrast); }
  .home-overlay{ background:rgba(0,0,0,.55); }          // 压暗用 rgba，无 # 不触发 hex grep
  /* 阵营色由 JS 内联注入 div.style.borderLeftColor = `var(--faction-${id})`，css 只留中性回退 */

模块格式：被 jest import 的一律 .mjs（themeLoader/cardRenderer/galleryScreen/deckRules/deckScreen/
  settingsScreen/profileScreen/stores/cards.data）；仅浏览器加载的引导/DOM 屏用 .js（app/boot/
  tabBar/homeScreen/placeholderScreen）。
边界终检三 grep 须均 exit=1：card-games/ import / hex 颜色 / 游戏专属串。
```

### 避坑清单

- **含 `export` 的 `.js` 被 jest 当 CJS → `SyntaxError`**：这是 `.mjs` 铁律的由来。凡会被 jest `await import` 的模块（themeLoader / cardRenderer / galleryScreen / deckRules / 各 screen 逻辑屏 / stores / cards.data）必须 `.mjs`；只有纯浏览器引导 / DOM 屏（app/boot/tabBar/homeScreen/placeholderScreen）保 `.js`。
- **shell.css 写 `.faction-<具体id>{}` 会命中第三条游戏词 grep**：阵营着色改为 JS 内联 `` div.style.borderLeftColor = `var(--faction-${card.faction})` ``，`shell.css` 只留中性回退，绝不出现任何具体阵营名。
- **overlay 压暗用 `rgba(0,0,0,…)` 而非十六进制黑**：`rgba` 无 `#`，不触发第二条 hex grep；写任何 `#` 开头的十六进制色值都会立刻使终检失败。
- **store 必做两道保护**：`typeof localStorage === 'undefined'` 时回默认值（Node/SSR 场景），损坏 JSON 用 `try/catch` 兜底回默认值——否则首次坏数据即整屏崩。
- **保存按钮原始文案须一次性固化**：绑定事件时先 `const saveLabel = saveBtn.textContent`，改「✅ 已保存」后用 `setTimeout` 还原为 `saveLabel`；若每次读实时 `textContent` 会把「已保存」错当原文案还原。
- **home 背景图 URL 只存 theme，无图回退 CSS 渐变**：`theme.home.background` 缺失时不注入 `background-image`，靠 shell.css 的渐变兜底；不要把图路径硬编码进外壳。
- **`Tundefined` / `undefined` 回归——逐字段「存在才渲染」**：`techLevel != null` 才加 `T` 前缀，`tags` 数组非空才渲染，`attack`/`health`/`rarity`/`text` 均判存在，杜绝渲染出 `Tundefined` 或空节点。
- **faction slug 泄漏到 UI 显示是 UX 缺陷（D5 契约教训）**：`app.js` 给 GalleryScreen / DeckScreen 必须传**完整 `theme`** 而非 `theme.deck` 子块——因为它们要 `computeFactionFacet(cards, theme)` 读 `theme.gallery.factionLabels` 把阵营 id 翻成显示名；只传子块会导致界面直接显示 slug（如原始 faction id）。settings/profile 只需子块则传子块。
- **`EMBER_COUNT` 在 `homeScreen.js` 不在 `app.js`**：主页粒子数常量随主页屏走，勿在 router 里找。
- **新增游戏要同步扩第三条 grep 黑名单**：外壳终检的游戏专属串 grep 是显式黑名单，加新游戏时把其中英文游戏名/阵营名补进去再复检，否则「无匹配 exit=1」是假阴性。

---

## §5 对战屏 + 引擎桥 + FX 架构（契约锚点★）

> 本节钉死「对战运行时」三层灰盒——`EngineBridge`（UI↔引擎唯一门面）、`MatchScreen`/`BattleScreen`（PVE 起局屏 + 交互 FSM 战斗屏）、`fx/`（六原语 + 一份 css 的通用 FX 底座）——以及贯穿三层的 **presenter 注入契约**、**`getRects` / `computeResolutionFacts` 富化契约**、**`checkWinner` 值域铁律**。per-game prompt 的「battleFx / 对战接入」章节会以「presenter 契约 / `getRects` / facts 见框架级 §5」引用本节，故此处所有方法名、参数 shape、字段名、状态名均以 `framework/ui/shell/engineBridge.mjs`、`screens/battleScreen.mjs`、`screens/matchScreen.mjs`、`fx/**` 源码为准、逐字对齐，不凭记忆。**三层皆游戏无关**：`framework/ui/**` 不 import 配置层、无 hex、无游戏专属串；颜色走 CSS 变量（`var(--danger)`/`var(--accent)`/`var(--ok)`），游戏专属演出靠**注入 presenter**（`createBattleFx`）补齐——外壳只提供通用原语与默认 presenter。

### 设计要点

#### 5.1 对战运行时三层灰盒总览【固定架构 · 必读】

对战运行时由三层构成，UI 永不直接调用引擎函数，一律经门面；游戏专属演出经工厂注入，与外壳解耦：

| 层 | 文件 | 职责 | 关键签名 |
|----|------|------|----------|
| 引擎门面 | `engineBridge.mjs` | UI↔引擎唯一接口；持 `state` 与 `EffectRegistry`，把 UI 意图翻成引擎命令 | `new EngineBridge(runtimePack, settingsStore)` |
| 起局屏 | `screens/matchScreen.mjs` | PVE 起局设置屏（选己方/对手卡组 + 难度 → `navigate('battle', …)`） | `new MatchScreen(app, cards, presets, deckStore, theme)` |
| 战斗屏 | `screens/battleScreen.mjs` | 交互 FSM + 点选 + 计时/投降/结果 + 演出编排 | `new BattleScreen(app, bridge, cards, theme, createBattleFx, recordStore, settingsStore)` |
| FX 底座 | `fx/*.mjs` + `fx/fx.css` | 六个游戏无关演出原语 + 默认 presenter；游戏专属 presenter 由 §6 注入 | 见 5.8–5.10 |

FX 架构一句话：**shell 提供通用原语（粒子/音效/攻击位移/视频/facts/默认 presenter）+ 游戏专属注入 presenter**。`BattleScreen` 只认 presenter 契约（`createBattleFx(services) → {playAttack, playSpell, sfxFor}`），不认任何具体演出。

#### 5.2 EngineBridge 门面方法全集【契约锚点 · 必读】

`constructor(runtimePack, settingsStore)`：`runtimePack = { meta, cards, rules, registerEffects }`；构造时 `new EffectRegistry()` 并 `runtimePack.registerEffects(registry)` 登记效果，`this.state = null`。`settingsStore` 只需 `loadSettings()`。门面从 `framework/engine/dist/` import 引擎 ESM（`createGame`/`processCommand`/`checkWinner`/`getLegalCommands`/`runAITurn` ← `gameEngine.mjs`，`getAICommands` ← `aiController.mjs`，`EffectRegistry` ← `effects.mjs`）。方法全集（逐字对齐）：

| 方法 | 职责 | 内部命令 / 返回 |
|------|------|-----------------|
| `startGame(config)` | 合并 `settingsStore.loadSettings()` 的 `options` 与 `config.options`；`createGame` 后连发两次空 `MULLIGAN` 离开起手阶段进 `MAIN` | 返回 `this.state` |
| `playCard(cardIndex, position, targetId)` | 出牌 | `processCommand({type:'PLAY_CARD', cardIndex, position, targetId})` |
| `attack(attackerId, targetId)` | 攻击（`targetId` 可为 `'base'`） | `processCommand({type:'ATTACK', attackerId, targetId})` |
| `endTurn()` | 结束回合 | `processCommand({type:'END_TURN'})` |
| `concede()` | 玩家投降（座位 0 判负） | `processCommand({type:'CONCEDE', player:0})` |
| `runAITurn(difficulty)` | 一步跑完整个 AI 回合（无逐步动画时用） | `runAITurn(state, difficulty)` |
| `getAICommands(difficulty)` | 只取 AI 命令数组、不改 state（供战斗屏逐命令步进演出） | 命令数组 |
| `getState()` | 取当前 state 快照 | `this.state` |
| `getLegalCommands()` | 取当前合法命令集（驱动可出牌/可攻击高亮） | 命令数组 |
| `checkWinner()` | 判胜负 | `0 | 1 | 'draw' | null` |

除 `getAICommands`/`getState`/`getLegalCommands`/`checkWinner` 为只读外，其余命令方法均**回写 `this.state` 并返回新 state**（引擎纯函数返回新态，门面负责持有）。

#### 5.3 `_buildPack` 契约 + cards 来源【契约锚点 · 必读】

`_buildPack()` 把注入的 `runtimePack` 组装成引擎 `createGame(pack, config)` 所需的 pack：

```
_buildPack() {
  return {
    rules:       this._pack.rules,          // 规则 flags
    registry:    this._registry,            // 构造期已 registerEffects 的 EffectRegistry
    getCardById: this._pack.cards.getCardById,   // ★ 必须存在
  };
}
```

**铁律：`runtimePack.cards` 必须喂含 `getCardById` 的模块（per-game `dist/cards.mjs`），不是纯数据 `cards.data.mjs`。** `dist/cards.mjs` 导出 `{ allCards, getCardById, getCardsByFaction, buildDeckFromCardIds, validateDeck }`；而 `cards.data.mjs` 是 `gen:cards` 生成的 `export default [ …卡数据… ]`、**只有数组、无 `getCardById`**。引擎全程靠 `state.getCardById(card.cardId)` 取卡定义（发牌/出牌/结算/AI 评估都用），喂错模块会在起局即 `getCardById is not a function`。

#### 5.4 MatchScreen — PVE 起局设置屏【固定架构】

`constructor(app, cards, presets, deckStore, theme)`：`mount` 时组装两组卡组下拉——己方 `_playerDecks()` = 用户存档（`deckStore.loadDecks()`，标 `source:'user'`）+ 预设（标 `source:'preset'`）；对手 `_opponentDecks()` = 仅预设。难度按钮取 `theme.settings.labels.difficulty`（`easy`/`medium`/`hard`，缺省中性文案），默认 `medium`。`_start()` 读选中卡组，`app.navigate('battle', { playerDeck:{name, cardIds}, opponentDeck:{name, cardIds}, difficulty })`——战斗屏靠这三个 params 起局。任一侧无卡组则「开战」禁用。文案全走 `theme.match` / `theme.settings`，无游戏串。

#### 5.5 BattleScreen 交互 FSM 六态【契约锚点 · 必读】

`this.fsm` 六态（逐字对齐，`this.root.dataset.fsm` 每次 render 同步，供 css 选择器）：

| 状态 | 含义 | 出边 |
|------|------|------|
| `IDLE` | 空闲；等待选手牌或选攻击者 | 选可出手牌→`CARD_SELECTED`（需选目标）或直接出；选可攻击随从→`ATTACKER_SELECTED` |
| `CARD_SELECTED` | 已选需选目标的手牌，高亮全场随从 | 点随从→出牌；再点手牌→改选；点空白→取消回 `IDLE` |
| `ATTACKER_SELECTED` | 已选攻击者，高亮其合法目标 | 点敌方随从/基地→攻击；点己方随从→改选攻击者；点空白→取消 |
| `RESOLVING` | 命令 + 演出进行中（`_locked()` 为真，吞点击） | 演出结束 `_afterAction()` 回 `IDLE` 或转 `GAME_OVER` |
| `AI_TURN` | AI 回合逐命令步进（`_locked()` 为真） | 跑完回 `IDLE`，或分胜负转 `GAME_OVER` |
| `GAME_OVER` | 已分胜负（`_locked()` 为真） | 弹结果，只出 `再来一局`/`返回主页` |

`_locked() === (fsm==='RESOLVING' || fsm==='AI_TURN' || fsm==='GAME_OVER')`。点选交互全在 `_onClick`（事件委托，见 5.7）：先 `sound.init()`（用户手势里解挂起 WebAudio），`_locked()` 或非玩家 `MAIN` 回合即 return；`需选目标的手牌`（`def.needsTarget && 场上有随从`）走 `CARD_SELECTED`，否则直接 `_playCard`。出牌/攻击都置 `RESOLVING` → `_clearTimer` → `await` 演出 → `_afterAction()`。

#### 5.6 AI 逐命令重查 + `checkWinner !== null` 守卫【契约锚点 · 必读】

**`checkWinner()` 值域铁律：`0 | 1 | 'draw' | null`；判「是否已分胜负」一律用 `!== null`，严禁 `!winner`——座位 0 获胜返回 falsy 的 `0` 会被 `!w` 误判为未结束。**

`_runAI()`：置 `AI_TURN`，逐命令步进而非一把 `runAITurn`，以便每步插动画且随时因胜负中断：

```
let guard = 60;                                  // 死循环护栏
const stepDelay = reducedMotion ? Math.min(baseDelay, 200) : baseDelay;  // aiDelay，默认 800
while (guard-- > 0) {
  if (bridge.checkWinner() !== null) break;      // 步首重查
  const cmds = bridge.getAICommands(diff);       // 每步重新取（state 已变）
  if (!cmds || !cmds.length) break;
  const cmd = cmds[0];
  if (cmd.type === 'END_TURN') { bridge.endTurn(); break; }
  if (cmd.type === 'PLAY_CARD') await animatePlay(cmd.cardIndex, cmd.position, cmd.targetId, currentPlayer);
  else if (cmd.type === 'ATTACK') await animateAttack(cmd.attackerId, cmd.targetId);
  else { bridge.endTurn(); break; }
  await delay(stepDelay);
  if (bridge.checkWinner() !== null) break;       // 步尾再查
}
if (bridge.checkWinner() !== null) { render(); _checkEnd(); return; }
```

`_checkEnd()`（结果判定，逐字对齐 `w===null` 守卫、`w===0`→win）：

```
_checkEnd() {
  const w = this.bridge.checkWinner();
  if (w === null) return;                 // 未分胜负：不弹窗
  this.fsm = 'GAME_OVER'; this._clearTimer();
  let result, text;
  if (w === 'draw')      { result = 'draw'; text = L.draw; }
  else if (w === 0)      { result = 'win';  text = L.win;  this._sfx('victory'); }  // 座位 0（玩家）胜
  else                   { result = 'loss'; text = L.lose; this._sfx('defeat'); }   // w === 1（AI）胜
  recordStore?.addRecord({ result, playerDeckName, difficulty, ts: Date.now() });
  this._showResult(text, result);
}
```

`_afterAction()` / `_endTurn()` / `_runAI()` 三处胜负出口一律 `if (bridge.checkWinner() !== null) { render(); _checkEnd(); }`。`_concede()` 弹确认后 `bridge.concede()` → `render()` → `_checkEnd()`。计时器 `_startTimer()` 用 `requestAnimationFrame` 按 `settings.turnTimeout`（0=关）走进度条，归零自动 `_endTurn()`；每次进 `RESOLVING`/`AI_TURN`/`GAME_OVER` 前 `_clearTimer()`。`_showResult(text, result)` 写 `.battle-result-modal` 内 `.result-card.result-<result>`，两键 `.result-rematch`（→`navigate('match')`）/`.result-home`（→`navigate('home')`）。

#### 5.7 渲染策略：full `render()` 重绘 + 事件委托 + FX 分离【固定架构 · 必读】

`mount` 建三层固定骨架：`.battle-content`（每次 `render()` 整屏重绘）、`.particle-layer`（**建一次，永不随重绘销毁**——粒子/攻击位移的 DOM 挂这里）、`.battle-result-modal`。点击用**事件委托**：`this.root.addEventListener('click', …)` 一个监听，靠 `e.target.closest(...)` 分派（`.end-turn-btn`/`.concede-btn`/`[data-minion-id]`/`[data-base]`/`.hand-card`），重绘不重绑。

`render()` 是**全量重绘**：清空 `.battle-content` → 重建对手侧 + 中路 + 玩家侧。高亮由 `getLegalCommands()` 驱动——过滤出 `PLAY_CARD` 得 `_playable` 集、`ATTACK` 得 `_attacks`（`attackerId → Set<targetId>`）Map，据此标可出牌/可攻击。**渲染与 FX 必须分离**：命令生效与棋盘重绘的时序由 presenter 掌控（见 5.9），`render()` 只画当前 state，不得吞掉 `.particle-layer` 里进行中的动画。

#### 5.8 fx/ 六原语 + fx.css 职责【固定架构】

`framework/ui/shell/fx/` 实际含 6 个 `.mjs` 原语 + 1 份 `fx.css`（源码清单，逐字对齐）：

| 文件 | 导出 | 职责 |
|------|------|------|
| `particleEngine.mjs` | `class ParticleEngine(container)` | 游戏无关粒子层：`damageNumber`/`heal`/`armor`/`freeze`/`beam`/`arcLightning`/`aoeExplosion`/`bombTrajectory`/`mindControlWave`/`screenShake`/`screenShakeTier`。不硬编码色——图元收可选 `{color}` 写 `--fx-color`，由 css `var(--fx-color, <token>)` 取色 |
| `soundFX.mjs` | `class SoundFX()` | WebAudio 合成引擎：`init()`（手势里 resume 挂起 ctx）+ 声明式 `play(descriptor)` 分发（`kind: 'tone'|'noise'|'vibrato'|'sequence'`）。「哪个事件放哪个声音」的目录由各游戏 presenter 提供 |
| `attackAnimator.mjs` | `playAttackAnimation({attackerEl, targetEl, onHit, reducedMotion})` | 4 拍攻击位移：windup-retreat 120ms → accelerate 150ms →（命中拍 `onHit()`）→ 80ms pause → 250ms return；`reducedMotion` 或缺元素时直接 `onHit()` 并 resolve |
| `videoOverlay.mjs` | `playVideoOverlay({cardId, loadBlobUrl, skipHintText, onUnderlay})` | 无密钥视频覆盖层：吃 presenter 提供的 `loadBlobUrl(cardId)`（内含解密），无视频返回 `false` 交调用方降级；`onUnderlay()` 在视频覆盖时执行命令+更新 UI |
| `resolutionFacts.mjs` | `computeResolutionFacts(before, after)` | 纯函数：diff 前后引擎 state → 富化演出事实（见 5.10） |
| `defaultFxPresenter.mjs` | `createDefaultFxPresenter(services)` | 外壳默认 presenter（游戏不注入即用），实现 presenter 契约（见 5.9） |

`fx.css` 承接所有原语的关键帧与 `--fx-color` 回退，无游戏专属色。

#### 5.9 presenter 契约（★ 锚点）

**FX = shell 通用原语 + 游戏专属注入 presenter。** `BattleScreen` 构造收 `createBattleFx` 工厂（缺省回退 `createDefaultFxPresenter`），`mount` 时先备齐 `services` 再 `this.fx = createBattleFx(services)`。契约（per-game §6 实现此签名）：

```
createBattleFx(services) → { playAttack, playSpell, sfxFor }
services = { particles, sound, getState, getRects, reducedMotion }   // ★ 恰五键
```

- `services.particles` = `new ParticleEngine(.particle-layer)`；`services.sound` = `SoundFX` 实例；`services.getState = () => bridge.getState()`；`services.getRects = (t) => this._getRects(t)`（见 5.10）；`services.reducedMotion` = `prefers-reduced-motion` 布尔。
- `playAttack({ attackerEl, targetEl, applyFn, computeFacts, render })` 与 `playSpell({ cardId, card, casterIndex, sourceEl, targetId, applyFn, computeFacts, render })`：presenter **自持完整演出序列**——`windup → applyFn() → f = computeFacts() → 在未重绘的旧 DOM 上放粒子 → render()`。`applyFn()` 施加引擎命令（对攻击是命中拍回调）；`computeFacts()` 返回富化 facts（战斗屏已在调用前捕获 `before` 快照）；`render()` 重绘棋盘。**在旧 DOM 上放粒子再 render** 是关键——死亡随从的爆点位置在重绘销毁它之前才正确。
- `sfxFor(event)` → 声音 descriptor 或 undefined；战斗屏 `_sfx(event)` 调 `fx.sfxFor(event)` 后 `sound.play(d)`（默认 presenter 的 `sfxFor` 返回空，无声）。

#### 5.10 `getRects` 四形态 + `computeResolutionFacts` 七字段（★ 锚点）

`getRects(target)`（战斗屏 `_getRects` 实现，presenter 只调用）四形态 → **相对 `.particle-layer` 的中心坐标 + 尺寸 `{ x, y, w, h }`**，命中不到返回 `null`：

| target 形态 | 解析到的元素 | 用途 |
|-------------|-------------|------|
| `'base:N'`（N=0/1） | `[data-base="N"]` | 基地坐标（受击/施法起点） |
| `'field:N'`（N=0/1） | `[data-board="N"]` | 一侧棋盘区域 |
| `'hand'` | 玩家 `.hand` | 抽牌/手牌演出 |
| `<minion id>`（其余） | `[data-minion-id="<id>"]` | 单随从坐标 |

`computeResolutionFacts(before, after)` 纯函数 → **七字段富化事实**（逐字对齐字段名与子 shape；用全局 id Map 跨阵营比对以区分「死亡/召唤」与「换主」）：

```
{
  damages:         [{ target, amount }],            // target 为 minion id 或 'base:N'
  heals:           [{ target, amount }],
  deaths:          [{ id, side }],
  summons:         [{ id, side }],
  controlSwitched: [{ id, fromIndex, toIndex }],    // 随从被夺取控制
  buffs:           [{ id, side }],                  // attack 或 health 上升
  draws:           [{ side, count }],               // 手牌数增量
}
```

消费真实引擎 state：`players[side].baseHealth`（数）+ `players[side].field`（含 `id`/`attack`/`health`）+ `players[side].hand`（数组）。presenter 遍历这七字段决定放哪些粒子（伤害数字/治疗/爆点/心灵波…），是**游戏专属演出的唯一事实入口**。

#### 5.11 CJS→ESM dist 供浏览器【固定架构 · 引出 §6】

引擎与配置源码为 CJS（`.js`，`module.exports`），供 Node 测试；浏览器需 ESM。`build:esm` 把它们转成 `*.mjs` dist 供浏览器 `import`：**框架引擎** → `framework/engine/dist/{gameEngine,aiController,effects,rng}.mjs`（`engineBridge` 从这里 import）；**每游戏配置** → `card-games/<game>/config/dist/{meta,rules,effects,cards}.mjs`（浏览器 runtime pack 的 `cards` 从 `dist/cards.mjs` 取，见 5.3）。此工具链（`build:esm` / `gen:cards` 等）详见 §6。

### 可复制提示词

```
实现对战运行时三层（游戏无关灰盒；UI 只经门面调引擎，游戏演出经注入 presenter）：

【engineBridge.mjs】class EngineBridge {
  constructor(runtimePack, settingsStore){        // runtimePack={meta,cards,rules,registerEffects}
    this._pack=runtimePack; this._settingsStore=settingsStore;
    this._registry=new EffectRegistry(); runtimePack.registerEffects(this._registry);
    this.state=null;
  }
  _buildPack(){ return { rules:this._pack.rules, registry:this._registry,
                         getCardById:this._pack.cards.getCardById }; }  // ★ cards 喂 dist/cards.mjs 不是 cards.data.mjs
  startGame(config){ /* 合并 loadSettings().options; createGame + 两次空 MULLIGAN */ }
  playCard(cardIndex, position, targetId){ /* PLAY_CARD */ }
  attack(attackerId, targetId){ /* ATTACK, targetId 可='base' */ }
  endTurn(){ /* END_TURN */ }  concede(){ /* CONCEDE player:0 */ }
  runAITurn(difficulty){}  getAICommands(difficulty){}               // 后者只读不改 state
  getState(){ return this.state; }
  getLegalCommands(){}  checkWinner(){}                              // → 0|1|'draw'|null
}

【battleScreen.mjs】FSM 六态与胜负守卫（★ checkWinner !== null，禁 !w）
  fsm ∈ { IDLE, CARD_SELECTED, ATTACKER_SELECTED, RESOLVING, AI_TURN, GAME_OVER }
  _locked() = RESOLVING||AI_TURN||GAME_OVER
  mount: 建 .battle-content（每次 render 重绘）/.particle-layer（建一次不销毁）/.battle-result-modal;
         root 单监听事件委托; services 备齐后 this.fx = createBattleFx(services)
  行动: fsm='RESOLVING'; _clearTimer(); await this.fx.playAttack|playSpell({...,applyFn,computeFacts,render}); _afterAction()
  _afterAction(){ if(bridge.checkWinner()!==null){ render(); _checkEnd(); return; } fsm='IDLE'; render(); _startTimer(); }
  _runAI(){ fsm='AI_TURN'; let guard=60; const step = reducedMotion?Math.min(baseDelay,200):baseDelay;
    while(guard-->0){ if(bridge.checkWinner()!==null) break;
      const cmds=bridge.getAICommands(diff); if(!cmds?.length) break; const c=cmds[0];
      if(c.type==='END_TURN'){ bridge.endTurn(); break; }
      else if(c.type==='PLAY_CARD') await animatePlay(c.cardIndex,c.position,c.targetId,cur);
      else if(c.type==='ATTACK')    await animateAttack(c.attackerId,c.targetId);
      else { bridge.endTurn(); break; }
      await delay(step); if(bridge.checkWinner()!==null) break; }
    if(bridge.checkWinner()!==null){ render(); _checkEnd(); return; } fsm='IDLE'; render(); _startTimer(); }
  _checkEnd(){ const w=bridge.checkWinner(); if(w===null) return;      // ★ w===null 守卫
    fsm='GAME_OVER';
    if(w==='draw') result='draw'; else if(w===0) result='win'/*座位0=玩家*/; else result='loss'/*w===1*/;
    recordStore?.addRecord({result,...}); _showResult(text,result); }

【presenter 契约（★ 锚点，per-game §6 实现此签名）】
  createBattleFx(services) → { playAttack, playSpell, sfxFor }
  services = { particles, sound, getState, getRects, reducedMotion }         // 恰五键
  playAttack({ attackerEl, targetEl, applyFn, computeFacts, render })
  playSpell ({ cardId, card, casterIndex, sourceEl, targetId, applyFn, computeFacts, render })
  // 序列: windup → applyFn() → f=computeFacts() → 旧 DOM 上放粒子 → render()
  sfxFor(event) → soundDescriptor | undefined

【getRects / facts 扩契约（★ 锚点）】
  getRects(target)  target ∈ { <minion id>, 'base:0'|'base:1', 'field:0'|'field:1', 'hand' }
    → { x, y, w, h }（中心坐标+尺寸，相对 .particle-layer）| null
  computeResolutionFacts(before, after) → {
    damages:[{target,amount}], heals:[{target,amount}], deaths:[{id,side}], summons:[{id,side}],
    controlSwitched:[{id,fromIndex,toIndex}], buffs:[{id,side}], draws:[{side,count}] }

【matchScreen.mjs】new MatchScreen(app, cards, presets, deckStore, theme)
  己方卡组 = deckStore.loadDecks()(user) + presets; 对手 = 仅 presets; 难度取 theme.settings.labels.difficulty
  开战: app.navigate('battle', { playerDeck:{name,cardIds}, opponentDeck:{name,cardIds}, difficulty })

CJS→ESM: build:esm 出 framework/engine/dist/*.mjs（engineBridge import）与
  card-games/<game>/config/dist/*.mjs（runtime.cards 取 dist/cards.mjs）——工具链见 §6。
```

### 避坑清单

- **`runtime.cards` 喂错模块 → 起局即崩**：必须喂含 `getCardById` 的 `dist/cards.mjs`，**不是** `gen:cards` 生成的纯数据 `cards.data.mjs`（后者只 `export default [ … ]`、无 `getCardById`）。引擎全程 `state.getCardById(cardId)` 取定义，喂错则 `getCardById is not a function`。
- **`checkWinner` 座位 0 falsy 陷阱**：值域 `0|1|'draw'|null`，判胜负一律 `!== null`；**严禁 `!winner`/`if(!w)`**——玩家（座位 0）获胜返回 `0`，`!0` 为真会把「玩家已胜」误当「未结束」。`_checkEnd` 用 `w===null` 守卫、`w===0`→win、else（`w===1`）→loss。
- **presenter 注入时序**：`services` 五键必须先备齐（`particles`/`sound`/`getState`/`getRects`/`reducedMotion`）再 `createBattleFx(services)`；`getRects` 依赖 `.particle-layer` 与 `.battle-content` 已挂载，故 presenter 在 `mount` 建好骨架后才构造。
- **`render()` 全量重绘不能吞掉进行中的 FX**：`.particle-layer` 建一次、永不随重绘销毁，粒子/攻击位移挂这里；`.battle-content` 才是每次 `render()` 清空重建的区域。渲染与 FX 分离，时序由 presenter 的 `windup→applyFn→放粒子→render` 掌控。
- **粒子放在「旧 DOM」上再 `render()`**：presenter 序列必须 `computeFacts()` + 放粒子在 `render()` **之前**——死亡随从的爆点坐标要在重绘销毁该随从的 DOM 之前 `getRects` 才取得到。
- **reduced-motion 是增强非等价**：`prefers-reduced-motion` 只关动画/缩短 `stepDelay`（`Math.min(baseDelay,200)`）、跳过震屏，**绝不改判定**——`applyFn()` 照常施加引擎命令，结算结果与开动画时逐位一致。
- **AI 必须逐命令重查、带护栏**：`_runAI` 每步 `getAICommands` 重新取（state 已变）、步首步尾各查一次 `checkWinner()!==null` 中断，`guard=60` 防死循环；不要一把 `runAITurn` 否则插不进逐步动画且胜负中断不及时。
- **`getRects` 形态别名对齐**：`'base:N'`→`[data-base]`、`'field:N'`→`[data-board]`、`'hand'`→玩家手牌区、其余当 minion id→`[data-minion-id]`；facts 里的 `damages[].target` 用同一套字符串（`'base:N'` 或随从 id），presenter 直接透传给 `getRects` 才对得上。
- **惰性 require live-binding 到 ESM 顶层 import 实测通过**：CJS 源码经 `build:esm` 转 dist `.mjs` 后，门面用顶层静态 `import` 消费，不再走惰性 `require`；引擎/配置的 CJS→ESM 转换已实测可用，勿在门面里混用 `require`。

---

## §6 工具链与数据管线（契约锚点★）

### 设计要点

#### 6.1 两条构建脚本总览【固定架构】

本框架不引任何打包器（webpack/rollup/vite），构建面只有两条极轻的 `node` 脚本，各自产出一类**「产物文件」**（committed 进仓、但由脚本生成、勿手改），并各配一条测试守门防漂移：

| npm script | 实际命令 | 输入 → 产物 | 守门测试 |
|------------|----------|-------------|----------|
| `gen:cards` | `node tooling/build/gen-card-data.mjs` | `card-games/<game>/config/cards.js` → `card-games/<game>/config/cards.data.mjs` | `__tests__/ui/cardData.test.js`（深度相等锁） |
| `build:esm` | `node tooling/build/convert-to-esm.mjs` | 引擎/配置 CJS `.js` → 对应 `dist/*.mjs` | `__tests__/ui/esmBuild.test.mjs`（存在+非空+导出一致） |

两脚本共同哲学：**CJS 源码是唯一真源**（供 Node CLI + jest），产物只服务浏览器/UI；改逻辑改 `.js` 源后必须重跑对应脚本再验证，否则产物漂移会被守门测试拦下。`package.json` 另有 `test`（`NODE_OPTIONS='--experimental-vm-modules' jest --verbose`）与每游戏 3 条快捷脚本：`"<game>": "node card-games/<game>/run.js"`（CLI 冒烟）、`"build:esm:<game>": "node tooling/build/convert-to-esm.mjs <game>"`（按游戏 ESM 构建）、`"gen:cards:<game>": "node tooling/build/gen-card-data.mjs <game>"`（按游戏卡池生成）。脚本名用游戏全称小写（如 `crimsonfront`），不用缩写。**新增游戏只需加这 3 条 npm 脚本，构建脚本本身不用改**（已自动发现 + CLI 参数过滤）。

#### 6.2 `gen:cards`——`cards.js` → `cards.data.mjs` 镜像生成【固定架构 · 必读】

`gen-card-data.mjs` 用 `createRequire(import.meta.url)` 从 CJS `cards.js` 里取出 `allCards`，为浏览器生成纯数据 ESM 镜像：

- **游戏发现**：`readdirSync(games)` 过滤出「含 `config/cards.js` 的目录」自动成为游戏清单——新增游戏无需改脚本。
- **产物内容**：两行「自动生成，请勿手改 / 重新生成：npm run gen:cards」注释 + `export default ${JSON.stringify(allCards, null, 2)};`。
- **为什么要镜像**：CJS `cards.js`（`module.exports`）浏览器 `import` 不了；图鉴/卡组屏又只要一个纯数据数组。`JSON.stringify` 会**丢弃 `undefined` 键**，恰好让「法术/建筑没有 `attack` 字段」自然消失，与 cardRenderer「字段存在才渲染」统一（见 §4.8）。
- 注意此镜像是**纯数据数组**（无 `getCardById` 等方法），只喂 `bootShell` 第二参（图鉴/卡组 UI）；对战引擎要的是带方法的 `dist/cards.mjs`（见 §5.3、§7.4），二者绝不混用。

#### 6.3 `cardData.test` 漂移锁【契约锚点 · 必读】

产物一旦手改或忘了重跑就会与源漂移，`cardData.test.js` 深度相等锁死：与生成脚本同样自动发现游戏，逐游戏断言

```
import(card-games/<game>/config/cards.data.mjs).default  ===(toEqual)  normalize(require(config/cards.js).allCards)
// normalize(x) = JSON.parse(JSON.stringify(x))  // 两侧同样归一化 undefined/序列化语义
```

失败提示即「run npm run gen:cards」。另有一条 `discovers at least one game pack` 兜底防「发现逻辑失效导致 0 覆盖假绿」。

#### 6.4 `build:esm`——轻量正则 CJS→ESM 转换【固定架构 · 必读】

`convert-to-esm.mjs` 把引擎与配置的 CJS 源转成浏览器可 `import` 的 `.mjs`，用 `GROUPS` 声明覆盖范围（每组 `{src, out, only}`，`only=null` 表示该目录全部 `.js`）：

| src | out（产物目录） | only（白名单） |
|-----|----------------|----------------|
| `framework/engine` | `framework/engine/dist` | `null`（全部 `.js`） |
| `card-games/<game>/config` | `card-games/<game>/config/dist` | `['cards.js','rules.js','effects.js','meta.js']` |

- 文件过滤统一 `f.endsWith('.js') && !f.endsWith('.test.js')`——**测试文件永不进 dist**。
- 产物文件名 `f.replace('.js', '.mjs')`，写进 `out` 目录（`mkdirSync(out,{recursive:true})`）。
- 产物集合：`framework/engine/dist/{rng,effects,gameEngine,aiController}.mjs`（`engineBridge` 从这里 import 引擎）+ 每游戏 `card-games/<game>/config/dist/{cards,rules,effects,meta}.mjs`（浏览器 runtime pack 的 `cards` 从 `dist/cards.mjs` 取，见 §5.3）。

#### 6.5 转换规则细节——两类转换，抄准方向【契约锚点 · 必读】

`convert(code)` 只做两类文本级转换（**本仓刻意不引 AST/打包器**）：

1. **解构 `require` → 具名 `import`**（正则，全局替换）：
   ```
   /const\s*\{([^}]+)\}\s*=\s*require\(['"]\.\/([^'"]+)['"]\);?/g
     const { a, b } = require('./x');   →   import { a, b } from './x.mjs';
   ```
   即把「花括号内标识符列表」原样搬进 `import { … }`，模块路径补 `.mjs` 扩展名。`gameEngine` 函数体内对同层依赖的**惰性解构 require** 也命中此正则、被提为顶层 `import`（该依赖不反向依赖引擎，无循环导入，运行时实测安全）。

2. **`module.exports = {…}` → 导出**（非正则，用**大括号配平**定位闭合 `}`，以支持嵌套对象数据导出）：先 `code.search(/module\.exports\s*=\s*\{/)` 定位，再逐字符 `depth++/--` 找到配平的结束 `}`，然后按花括号内文本二分：
   - **纯逗号分隔标识符列表**（正则 `/^[\s,]*[A-Za-z_$][\w$]*(\s*,\s*…)*\s*,?\s*$/` 命中）→ 具名导出 `export { createGame, processCommand };`
   - **否则视为对象字面量**（如 `rules`/`meta` 的嵌套数据）→ 默认导出：原样保留 `{…}`，仅把 `module.exports =` 换成 `export default`。

> **刻意不处理**非解构的 `const x = require('./y')`（默认导出模块的整体引入）：源码注释明确「本仓所有被转文件的 `require` 均为解构形态」，若对 default 导出模块做 namespace 导入会静默错取（拿到 namespace 而非对象）。**若你新增了非解构 `require`，转换器会漏转**——要么改回解构形态，要么按需为该源补正确实现。（注：本框架早期文档曾提「三条正则」含一条 default→`import * as` 转换，当前实现已收敛为上述两类，以源码为准。）

#### 6.6 `esmBuild.test` 产物守门【契约锚点】

`esmBuild.test.mjs` 三重断言防 dist 缺失/空/漂移：① `framework/engine/dist/{rng,effects,gameEngine,aiController}.mjs` 逐一 `existsSync` 且 `statSync().size > 0`；② `dist/gameEngine.mjs` 的每个导出键 `typeof` 与 CJS 源逐一相等；③ 每游戏 `dist/rules.mjs` 存在且非空。

#### 6.7 空文件陷阱【固定架构 · 必读】

`node --check` 对 **0 字节文件也判「通过」**（空文件是合法的空模块）。故凡生成/写文件后，验证「非空」不能只靠 `node --check`，必须配 `ls -la <file>` 看字节数（防 Write 落空、防脚本产物为空）。这也是 §6.6 守门测试都带 `size > 0` 断言的原因。

### 可复制提示词

```
实现构建工具链两脚本（纯 node，无打包器；产物勿手改，各配守门测试）：

【tooling/build/gen-card-data.mjs】cards.js → cards.data.mjs 镜像
  import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);
  发现游戏 = readdirSync(games).filter(含 config/cards.js 的目录);
  for (game of games) {
    const { allCards } = require(card-games/<game>/config/cards.js);
    write card-games/<game>/config/cards.data.mjs =
      `// 自动生成，请勿手改。源：card-games/<game>/config/cards.js\n// 重新生成：npm run gen:cards\n`
      + `export default ${JSON.stringify(allCards, null, 2)};\n`;
  }
  // JSON.stringify 丢 undefined 键 → 与「字段存在才渲染」统一

【tooling/build/convert-to-esm.mjs】CJS → ESM dist
  const GROUPS = [
    { src:'framework/engine',    out:'framework/engine/dist',    only:null },              // 全部 .js
    { src:'card-games/<game>/config', out:'card-games/<game>/config/dist', only:['cards.js','rules.js','effects.js','meta.js'] },
  ];
  files = (only || readdirSync(src)).filter(f => f.endsWith('.js') && !f.endsWith('.test.js'));  // 跳过 .test.js
  convert(code):
    // ① 解构 require → 具名 import（路径补 .mjs）
    code.replace(/const\s*\{([^}]+)\}\s*=\s*require\(['"]\.\/([^'"]+)['"]\);?/g,
                 (m, names, mod) => imports.push(`import { ${names.trim()} } from './${mod}.mjs';`), '');
    // ② module.exports = {…}：大括号配平找闭合 } 后二分
    //    纯标识符列表      → export { a, b };
    //    对象字面量(嵌套)  → export default {…};
    // 刻意不处理非解构 const x = require('./y')（本仓无此形态）
  write(out/ f.replace('.js','.mjs'), convert(read));

【package.json scripts】
  "test":     "NODE_OPTIONS='--experimental-vm-modules' jest --verbose",
  "build:esm":"node tooling/build/convert-to-esm.mjs",
  "gen:cards":"node tooling/build/gen-card-data.mjs",
  "<game-shortcut>": "node card-games/<game>/run.js"   // 每游戏一条 CLI 快捷（可选）

【守门测试】
  cardData.test.js  : 逐游戏 import(cards.data.mjs).default toEqual JSON.parse(JSON.stringify(require(cards.js).allCards))
  esmBuild.test.mjs : dist 引擎四文件存在+非空、gameEngine 导出 typeof 与 CJS 一致、每游戏 dist/rules.mjs 非空
```

### 避坑清单

- **产物不是源，别手改 `cards.data.mjs` / `dist/*.mjs`**：改逻辑一律改 CJS `.js` 源，再重跑 `gen:cards` / `build:esm`；手改产物会在下次生成时被覆盖，且被守门测试判漂移。
- **改了 `cards.js` 忘跑 `gen:cards`**：图鉴/卡组屏仍显示旧卡池，`cardData.test` 会红——看到该测试失败第一反应是「重新生成镜像」而非改测试。
- **改了引擎/配置 `.js` 忘跑 `build:esm`**：Node/jest 全绿但浏览器加载旧 dist，出现「代码明明改了、页面没变」；`esmBuild.test` 只保证「dist 存在且导出形状一致」，**不保证 dist 内容是最新逻辑**——逻辑漂移要靠「改源即重跑」的纪律 + 浏览器冒烟兜底。
- **新增非解构 `require` 会被转换器漏转**：转换器只认解构 `const {..}=require('./x')`；若写了 `const ns = require('./y')`，dist 里该行不会变成 `import`，浏览器直接报 `require is not defined`。要么保持解构形态，要么为该源补正确实现。
- **`.test.js` 别指望进 dist**：过滤器显式 `!f.endsWith('.test.js')`；测试永远跑 CJS 源，不跑 dist。
- **空文件用 `ls -la` 复核**：`node --check` 对 0 字节判过，生成/写文件后务必看字节数确认非空。
- **`cards.data.mjs`（纯数据）≠ `dist/cards.mjs`（带方法）**：前者供 UI 图鉴/卡组（`export default [...]`），后者供引擎桥（含 `getCardById`）。喂反了对战一起局就 `getCardById is not a function`（详见 §5.3、§7.4）。

#### 6.8 桌面打包流水线【固定架构 · 新增】

本框架支持 Electron 桌面打包发布，包含完整流水线：

**Electron 桌面层**（`framework/desktop/`）：
| 文件 | 职责 |
|------|------|
| `main.js` | Electron 主进程入口，解析 `--game` 参数，加载游戏配置，启动内嵌 WS 服务器，创建窗口 |
| `preload.js` | 安全桥接，暴露 `electronAPI`（platform/isElectron/readAsset/appRoot） |
| `icon-gen.py` | 多平台图标生成器（PNG → ICO/ICNS/PNG） |
| `icons/` | 生成的图标产物目录 |

**桌面构建脚本**（`tooling/build/`）：
| 脚本 | 职责 |
|------|------|
| `clean.mjs` | 清理构建产物（dist/ + .DS_Store），`--deep` 模式删除 node_modules |
| `gen-config.mjs` | 参数化 electron-builder 配置生成器，适配框架二分结构 |
| `encrypt-videos.mjs` | 参数化视频加密脚本（XOR 混淆 + 自校验） |
| `release.mjs` | 发布流水线（依赖检查 + 图标生成 + 安装器资产 + 多平台构建） |
| `prepare-assets.py` | 安装器装饰图生成器（DMG 背景 + NSIS 头图/侧图） |

**游戏配置新增**：
| 文件 | 职责 |
|------|------|
| `videoCrypt.mjs` | 视频加密配置（密钥 + 文件清单），ESM 格式 |

**npm 脚本**：
```json
"clean": "node tooling/build/clean.mjs",
"clean:deep": "node tooling/build/clean.mjs --deep",
"build:videos": "node tooling/build/encrypt-videos.mjs",
"build:videos:crimsonfront": "node tooling/build/encrypt-videos.mjs crimsonfront",
"desktop": "electron . --game crimsonfront",
"desktop:crimsonfront": "electron . --game crimsonfront",
"release": "node tooling/build/release.mjs",
"release:crimsonfront": "node tooling/build/release.mjs crimsonfront",
"release:crimsonfront:mac": "node tooling/build/release.mjs crimsonfront --platform mac",
"release:crimsonfront:win": "node tooling/build/release.mjs crimsonfront --platform win"
```

**开发依赖**：
```json
"electron": "^28.0.0",
"electron-builder": "^24.9.1",
"js-yaml": "^4.1.0"
```

**使用流程**：
1. 开发调试：`npm run desktop`（Electron 运行，内嵌 WS 服务器）
2. 发布前准备：`npm run build:esm` + `npm run build:videos`
3. 全平台发布：`npm run release:crimsonfront`
4. 单平台发布：`npm run release:crimsonfront:mac` / `:win`

**注意事项**：
- Windows 构建需在 macOS/Linux 上安装 wine：`brew install --cask wine-stable`
- 代码签名：添加 `--sign` 参数，从环境变量读取证书（CSC_LINK / APPLE_ID 等）
- 视频加密：在 `card-games/<game>/config/videoCrypt.mjs` 配置密钥和文件清单
- electron-builder 配置：通过 `gen-config.mjs` 动态生成，适配框架二分结构（files/asarUnpack 动态包含 framework/ 和 card-games/<game>/）

---

## §7 游戏入口接线（契约锚点★）

### 设计要点

#### 7.1 `card-games/<game>/` 两文件职责【固定架构】

每个游戏的「入口层」只有两个文件，是把「共享底层（framework）+ 差异配置（card-games/<game>/config）」组装成可运行程序的**唯一接线处**：

| 文件 | 面向 | 职责 |
|------|------|------|
| `card-games/<game>/run.js` | Node CLI | 命令行起一局、跑到分胜负、按结果设 exit 码——冒烟/CI 用 |
| `card-games/<game>/web/index.html` | 浏览器 | 唯一「游戏 × 外壳」耦合点：import 共享外壳 + 本游戏配置，调 `bootShell(...)` 启动 |

入口层**不含任何战斗逻辑**：run.js 只调 `framework/config` + `framework/engine` 的公开 API，index.html 只做 import + 一次 `bootShell`。逻辑差异全在 card-games/<game>/config，通用逻辑全在 framework。

#### 7.2 `run.js`——CLI 冒烟（exit 契约）【契约锚点 · 必读】

run.js 是「这个游戏包能在引擎上跑通一局」的最小证明，也是 CI 冒烟点：

- **流程**：`loadGamePack('<game>')` → 构一副合法牌组 → `createGame(pack, { seed, player1:{deck}, player2:{deck} })` → 双方 `MULLIGAN`（空换牌）→ `while(winner===null && guard-->0)` 里 `runAITurn` 对轰 + 每轮 `checkWinner`。
- **seed**：取 `process.argv[2]` 数值、缺省一个固定默认值——**同 seed 可复现**同一局（引擎确定性，见 §2.2）。
- **exit 契约**：正常分出胜负 `process.exit(0)`；`guard` 耗尽仍 `winner===null` 视为异常，`console.error` 后 `process.exit(1)`。故 `node card-games/<game>/run.js` 退出码 0 = 冒烟通过。
- **胜负判定仍守 §2.6 铁律**：循环条件与判断一律 `winner === null` / `!== null`，禁 `!winner`（座位 0 获胜是 falsy `0`）。

#### 7.3 `index.html`——唯一「游戏 × 外壳」耦合点【契约锚点 · 必读】

index.html 是全仓**唯一同时知道「哪个游戏」和「外壳入口」**的地方；外壳内部代码永不反向硬编码某游戏（§4.2 三条 grep 保证）。它的固定结构：

- **`<head>`**：`<link>` 引共享外壳样式 `/framework/ui/shell/shell.css` + `/framework/ui/shell/fx/fx.css`；若该游戏有独立战斗 FX 样式，再引 `/card-games/<game>/config/battleFx.css`。
- **不写 `<title>`**：标题由 `applyTheme(theme)` 从 `theme.meta.title` 注入 `document.title`（见 §4.4）——`index.html` 里**没有 `<title>` 标签**，这是「标题来自 theme、外壳不认游戏名」的活证据。
- **`<script type="module">`**：import 顺序固定——
  - 共享外壳入口：`import { bootShell } from '/framework/ui/shell/boot.js';`
  - UI 数据三件（本游戏）：`theme.mjs`（默认导出）/ `cards.data.mjs`（图鉴卡池，默认导出）/ `presetDecks.mjs`（预设卡组，默认导出）；
  - 对战运行时四件（本游戏 dist + FX）：`dist/meta.mjs`、`dist/rules.mjs`、`dist/effects.mjs` 的 `registerAllEffects`、`import * as cardsModule from '.../dist/cards.mjs'`，以及 `battleFx.mjs` 的 `createBattleFx`。
- **启动一行**：组装 `runtime = { meta, rules, registerEffects: registerAllEffects, cards: cardsModule, createBattleFx }`，再调**四参** `bootShell(theme, cards, presets, runtime)`（第二参 `cards` = 纯数据 `cards.data.mjs`；`runtime.cards` = 带方法的 `dist/cards.mjs`）。
- **路径**：所有 `import`/`link` 用**绝对服务器根路径**（HTTP 服务器从仓库根起）。
- **appRoot 路径处理**：index.html 必须实现 `root(path)` 函数，在 Electron 环境中（`window.electronAPI.appRoot` 存在）自动将绝对路径加上 `appRoot` 前缀，确保资源在浏览器和 Electron 环境中均能正确加载。

#### 7.4 两份卡牌来源——别喂反【契约锚点 · 必读】

index.html 注入**两份**卡牌，各司其职，是最易接错的点：

| 注入位 | 来源 | 形态 | 消费者 |
|--------|------|------|--------|
| `bootShell` 第 2 参 `cards` | `cards.data.mjs`（`gen:cards` 产物） | 纯数据数组 `[...]` | 图鉴 / 卡组屏渲染 |
| `runtime.cards` | `dist/cards.mjs`（`build:esm` 产物） | 引擎卡牌模块（含 `getCardById`） | `EngineBridge._buildPack()` |

引擎全程 `getCardById(cardId)` 取卡定义，若把纯数据数组喂给 `runtime.cards`，一起局就 `getCardById is not a function`（详见 §5.3）。

### 可复制提示词

```
实现游戏入口两文件（<game> 为占位；逻辑全在 framework + card-games/<game>/config，入口只接线）：

【card-games/<game>/run.js】CLI 冒烟，exit 契约
  const { loadGamePack } = require('../../framework/config/loadGamePack');
  const { createGame, processCommand, runAITurn, checkWinner } = require('../../framework/engine/gameEngine');
  main(){
    const seed = Number(process.argv[2]) || <默认seed>;
    const pack = loadGamePack('<game>');
    const deck = buildDeck(pack);                                 // 用 pack.cards.buildDeckFromCardIds 造合法牌组
    let state = createGame(pack, { seed, player1:{deck}, player2:{deck} });
    state = processCommand(state, { type:'MULLIGAN', cardIndices:[] });   // ×2
    let guard = 200;
    while (state.winner === null && guard-- > 0) {                // ★ === null，禁 !winner
      state = runAITurn(state, 'hard');
      if (state.winner !== null) break;
      const w = checkWinner(state); if (w !== null) { state.winner = w; break; }
    }
    if (state.winner === null) { console.error('no winner within guard'); process.exit(1); }
    process.exit(0);
  }
  main();

【card-games/<game>/web/index.html】唯一「游戏×外壳」耦合点；不写 <title>；appRoot 路径处理
  <head>
    <link rel="stylesheet" href="/framework/ui/shell/shell.css">
    <link rel="stylesheet" href="/framework/ui/shell/fx/fx.css">
    <link rel="stylesheet" href="/card-games/<game>/config/battleFx.css">   <!-- 有独立 FX 样式才引 -->
    <!-- 没有 <title>：标题由 applyTheme 从 theme.meta.title 注入 -->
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

      const runtime = { meta, rules, registerEffects: registerAllEffects, cards: cardsModule, createBattleFx };
      bootShell(theme, cards, presets, runtime);                     // ★ 四参
    </script>
  </body>
```

### 避坑清单

- **`index.html` 是唯一允许「知道自己是哪个游戏」的文件**：外壳（`framework/ui/**`）内部若出现游戏名/阵营名/hex 就是边界破坏（§4.2 三条 grep 必须 exit=1）。差异全走 theme/注入。
- **别在 `index.html` 写 `<title>`**：标题来自 `theme.meta.title` 经 `applyTheme` 注入；写死 `<title>` 会与「同一外壳跑不同游戏」的设计相悖，也是回归检查项。
- **两份卡牌别喂反**：`cards.data.mjs`（纯数据）→ `bootShell` 第 2 参；`dist/cards.mjs`（含 `getCardById`）→ `runtime.cards`。喂反 → 起局 `getCardById is not a function`。
- **import 用绝对服务器根路径**：服务器从仓库根起（如 `python -m http.server`）；相对路径会因 `card-games/<game>/web/` 的层级而错位。
- **appRoot 路径处理**：Electron 环境中绝对路径会解析到文件系统根目录，必须通过 `root(path)` 函数加上 `appRoot` 前缀；theme 中的图片路径也必须用 `fixPath()` 处理。
- **theme 路径必须处理**：`theme.home.background`、`theme.gallery.artBasePath`、`theme.battle.card.artBasePath` 等图片路径在 bootShell 调用前必须用 `fixPath()` 处理，否则在 Electron 中图片无法加载。
- **run.js 胜负判断守 `=== null` 铁律**：`while(winner===null …)` 与 `checkWinner(...)!==null`，禁 `!winner`（座位 0 获胜 = falsy `0`）。
- **改了配置/引擎源，先 `build:esm` 再刷浏览器**：index.html 加载的是 `dist/*.mjs` 产物，不重跑构建则页面仍是旧逻辑（Node 侧却已生效，易误判）。

---

#### 7.5 删除/清理游戏【固定流程】

当需要从框架中移除一个游戏时，按以下步骤操作（**不可逆，删前确认关键信息已入 `docs/PROJECT_EXPERIENCES.md`**）：

1. **删除文件**：删 `card-games/<game>/` 整目录（config/ + run.js + web/）+ `__tests__/<game>/` 整目录（如存在专属测试）；**保留** `docs/prompts/<GAME>_DESIGN_PROMPT.md` 作历史参考。
2. **清理引用**：`package.json` 删该游戏 3 条 npm 脚本；`AGENTS.md` 项目定位/命令速查/文档索引/维护规则中删引用；`MODULE_INDEX.md` engine/index/battleFx/prompts 行中删引用；`README.md` 简介/命令表/目录树中删引用；`__tests__/ui/` 共享测试删该游戏断言；本文件（FRAMEWORK_DESIGN_PROMPT.md）承载游戏列表/冒烟说明中删引用；`docs/new_game_guidance/` 范例引用改为其他现存游戏。
3. **不改的文件**：`docs/PROJECT_EXPERIENCES.md`（历史记录）保留该游戏章节。
4. **验证**：`npm test` 确认新基线全绿（套件数/用例数会减少）；`npm run <现存游戏>` CLI 冒烟 exit=0；`npm run build:esm` / `npm run gen:cards` 只构建/生成现存游戏；3 条外壳 grep 仍 exit=1；浏览器现存游戏页面正常。

---

## §8 联网层 + 聊天（契约锚点★）

### 设计要点

- **架构**：C/S 权威服务器 + 客户端乐观本地预演 + 服务器权威状态覆盖。`framework/network/` 6 模块，game-agnostic，引擎逻辑经依赖注入进入。
  - `wsServer.js`（**CommonJS**，Node 服务器 + 被 jest `require`）：`createRoomService(options)` 返回 `{ handleMessage, handleClose, ... }`；`startWSServer(port, enginePack)` 起 `ws` 服务器。选项：`{ createGame, processCommand, checkWinner, buildDeck, graceMs=180000, chatRateLimit={window:3000,max:5}, chatMaxLen=200 }`。
  - `stateMirror.mjs`（ESM）：`mirrorState(state, myIndex)` / `mirrorWinner(winner, myIndex)` 把服务器绝对座席（0/1）转为客户端相对视角（自己恒 player 0）；`rehydrateRng(plainState)` 从 `{seed,state}` 重建 SeededRNG。
  - `chatStore.mjs`（ESM）：`createChatStore(maxBuffer=100)` → `{ add, get, clear, subscribe }`。
  - `wsClient.mjs`（ESM）：`WSClient(url)` 薄封装浏览器 `WebSocket`，`on(type, cb)` 分发，方法 `joinMatch/createRoom/joinRoom/send/sendChat/sendConcede/reconnect/cancel/close`。
  - `netManager.mjs`（ESM）：`NetManager(options)` 单例，管理连接/匹配 FSM（含 `WAITING_REMOTE`）、断线重连（退避 `[500,1000,2000,4000,8000]`ms、窗口 `reconnectWindowMs=170000`、`localStorage` 键 `<ns>_reconnect`）、chatStore、`onGameStart` 回调。默认 `serverUrl='ws://localhost:8099'`。
  - `networkBridge.mjs`（ESM）：`NetworkBridge` 与 `EngineBridge` **同接口**（startGame/playCard/attack/endTurn/concede/getState/checkWinner…），使 `BattleScreen` 无感切换本地/联网。构造收 `options.statePack`，`setEngineFns({createGame,processCommand,checkWinner})` 注入引擎；`_rehydrate()` 重挂载被 JSON 剥离的 `rules`/`effects`/`getCardById` 后跑乐观预演。
- **enginePack 注入契约**：服务器入口用 `loadGamePack(gameId)` 得 `pack={rules,registry,getCardById,cards,...}`，组 `enginePack = { createGame:(config)=>engine.createGame(pack,config), processCommand, checkWinner, buildDeck: pack.cards.buildDeckFromCardIds }`，`startWSServer(port, enginePack)`。
- **状态镜像**：服务器只发绝对座席状态与胜者（认输时胜者 = `1 - conceder.seat`）；镜像在客户端做，`winner` 值域 `0|1|'draw'|null`。
- **聊天路由**：chat 为一等 WS 消息类型，`scope ∈ {lobby, battle}`、`from ∈ {me, opponent, system}`；服务器按 `chatRateLimit`/`chatMaxLen` 限流截断。
- **断线宽限**：断线保留座席 `graceMs=180000`；宽限内对手重连 → `opponent_reconnected`；超时 → `game_end winner='draw'`。UI 用 Toast 提示（非全屏遮挡）。
- **UI**：新增 `framework/ui/shell/screens/onlineLobbyScreen.mjs`（快速匹配/建房/加入 + 大厅聊天）；`app.js` 持 NetManager 单例 + `onlineLobby` 路由 + `onGameStart` 回调 + statePack 构建；`boot.js` 启动时 `netManager.resumeFromStorage()` 尝试断线恢复。
- 决策依据与踩坑详见 `docs/PROJECT_EXPERIENCES.md §15`。

### 可复制提示词

> 在 `framework/` 内新增 game-agnostic 联网层，实现 C/S 权威联网对战 + 大厅/战斗内聊天 + 断线重连，引擎逻辑一律经依赖注入进入，联网层不得 import 任何 `card-games/` 配置。
>
> 1. `framework/network/wsServer.js`（**CommonJS**）：`createRoomService(options)`，options=`{ createGame, processCommand, checkWinner, buildDeck, graceMs=180000, chatRateLimit={window:3000,max:5}, chatMaxLen=200 }`；维护匹配队列 + 房间 + 对局表；处理客户端消息 `join/create_room/join_room/command/chat/reconnect/cancel/concede`，广播 `waiting/room_created/room_not_found/room_full/match_cancelled/game_start/state/chat_message/game_end/opponent_disconnected/opponent_reconnected/opponent_left/reconnect_ok/reconnect_failed`；座席用绝对 0/1，认输胜者 `1 - seat`，宽限超时 `game_end winner:'draw'`。导出 `startWSServer(port, enginePack)`（用 `ws` 库）。
> 2. `framework/network/stateMirror.mjs`（ESM）：`mirrorState(state,myIndex)`、`mirrorWinner(winner,myIndex)`（值域 `0|1|'draw'|null`）、`rehydrateRng(plainState)`。
> 3. `framework/network/chatStore.mjs`（ESM）：`createChatStore(maxBuffer=100)` → `{add,get,clear,subscribe}`，超出 maxBuffer 丢最旧。
> 4. `framework/network/wsClient.mjs`（ESM）：`WSClient(url)` 封装 `WebSocket`，`on(type,cb)`，方法 join/create_room/join_room/command(send)/chat/concede/reconnect/cancel/close，收发均 JSON。
> 5. `framework/network/netManager.mjs`（ESM）：`NetManager(options)`，默认 `serverUrl='ws://localhost:8099'`；匹配 FSM 含 `WAITING_REMOTE`；断线重连退避 `[500,1000,2000,4000,8000]`、窗口 170000ms、`localStorage` 键 `<ns>_reconnect` 存 `{gameId,token,seat,expiresAt}`；持 chatStore；`onGameStart`/`onReconnectGiveUp` 回调；`resumeFromStorage()`。
> 6. `framework/network/networkBridge.mjs`（ESM）：`NetworkBridge` 与 `EngineBridge` 同接口，构造收 `options.statePack`，`setEngineFns({createGame,processCommand,checkWinner})`，`_rehydrate()` 重挂载 JSON 剥离的 `rules/effects/getCardById` 后做乐观预演，收到服务器 `state` 以权威态覆盖。
> 7. UI：`framework/ui/shell/screens/onlineLobbyScreen.mjs`（快速匹配/建房/加入 + 大厅聊天）；`app.js` 加 NetManager 单例 + `onlineLobby` 路由 + `onGameStart` + statePack；`battleScreen.mjs` 加 online 模式（netBridge 替换 pveBridge，constructor 存 `_pveBridge` 供还原）+ 战斗内聊天面板；`boot.js` 调 `resumeFromStorage()`。
> 8. 每游戏入口 `card-games/<game>/server.js`：`loadGamePack` → 组 enginePack → `startWSServer(port||8099, enginePack)`；`package.json` 加 `"<game>:server": "node card-games/<game>/server.js"`；根依赖加 `ws`。
> 9. 测试：`__tests__/network/` 覆盖 stateMirror/chatStore/wsClient/wsServer/networkBridge/netManager + 一条真实引擎 integration。

### 避坑清单

- **JSON 序列化剥离函数**：WS 传输丢掉 state 的 `rules`/`effects`/`getCardById` 函数引用 → `NetworkBridge` 经 `statePack` + `_rehydrate()` 重挂载后才能预演，否则乐观预演崩。
- **CJS/ESM 边界**：`wsServer.js` 必须 `.js`（CommonJS，被 jest `require`）；其余联网模块 `.mjs`（ESM，浏览器 + jest `await import`）。混错扩展名会触发 `SyntaxError: Unexpected token 'export'` 或 `require is not defined`。
- **座席镜像方向**：服务器只认绝对座席 0/1，客户端务必经 `mirrorState`/`mirrorWinner` 转相对视角；集成测试断言的是**服务器发的绝对座席**（两端 `game_end` 收到同一 `winner`）。
- **enginePack 签名**：真实引擎 `createGame(pack, config)`；server 已 `buildDeck` 构建 deck 注入 config，别在测试里二次 `createGame(config)` 单参或二次 buildDeck。
- **端口冲突**：IDE 预览代理用 Python 影子进程占用 8090/8091，把 WS 握手拦成 HTTP 200 → 用高端口 **8099**，theme/server/netManager 三处默认统一。

---

## §A 附录

框架级 prompt 主体（§0–§7）到此覆盖「二分结构 → 引擎 → 配置契约 → UI 外壳 → 对战屏 → 工具链 → 入口接线」全链路。本附录沉淀跨切片的**工作纪律、测试策略、踩坑总库与文档归档规则**，是复用本模板生成/续做时的「元约定」。

### A.1 灰盒 dogfooding 纪律

- **成功判据 = 行为等价 + 边界干净，不是「跑起来就行」**：迁移/抽取以「与源逐命令行为等价」+「框架层无游戏专属串/无 hex/无反向依赖」为验收；**不追新功能、不改数值、不做视觉像素级复刻**。
- **对拍失败要诊断根因，禁止放宽比对来「通过」**：分清是「参数化遗漏」还是「源引擎特有逻辑」，禁止靠删字段/放松断言凑绿。
- **凡「设计没交代、只能查源码或猜」的点记 gap**：写进 `docs/PROJECT_EXPERIENCES.md` §14（逐命令等价缺口、被牺牲的源引擎特性、未接线的预留能力都在此登记），保证「灰」处可追溯，而非默默吞掉。
- **无 git 环境下「提交」= 保存文件 + 通过验证命令**（`node --check` / jest / 边界 grep / 浏览器冒烟）：删除不可逆，删过程文件前先确认关键信息已入 `docs/PROJECT_EXPERIENCES.md`。

### A.2 测试策略与基线

- **Jest 环境为 `node`（`transform:{}`），无 jsdom / localStorage / WebSocket**。据此分层：
  - **纯逻辑抽成可单测函数**（store / deckRules / computeStats / facet 计算 / resolutionFacts 等），需要 `document`/`localStorage` 时手工注入桩；
  - **DOM 渲染的屏幕类（deck/settings/profile/home/gallery/battle）不写屏幕级单测**，靠「底层纯函数单测 + 数据一致性测试 + 浏览器冒烟」三者组合覆盖；跨文件集成盲区（如注入了 theme 子块而非完整 theme）由 final code-review + 浏览器冒烟补位。
- **跑测试必须带 `NODE_OPTIONS='--experimental-vm-modules'`**（`package.json` 的 `test` 已内置）——纯 `npx jest` 会因 ESM 报错；且**被 jest `import` 的模块必须是 `.mjs`**（含 `export` 的 `.js` 会被当 CJS 抛 `SyntaxError: Unexpected token 'export'`，见 §4.9）。
- **测试基线（当前实测）：26 套件 / 152 用例全绿**。含 4 个对战屏 `.test.mjs`（走 ESM 加载）+ 7 个 `__tests__/network/` 联网套件（stateMirror/chatStore/wsClient/wsServer/networkBridge/netManager/integration）：
  - `engineBridge.test.mjs`——引擎门面桥接；
  - `resolutionFacts.test.mjs`——`computeResolutionFacts` 七字段富化事实；
  - `videoDecrypt.test.mjs`——视频 XOR 对称性（encrypt==decrypt）；
  - `esmBuild.test.mjs`——`build:esm` dist 产物守门（§6.6）。
  - 其余 `.js` 套件覆盖引擎（rng/effects/schema/loadGamePack/rules）、各游戏等价与装载、UI 纯函数（cardData/cardRenderer/deckRules/galleryScreen/presetData/stores/themeLoader）。
- **新增能力应先扩基线再实现**（TDD 倾向）：契约锚点（§3/§5/§6）配对应守门测试，防「产物漂移」「白名单绕过」「胜负值域误判」这类静默回归。

### A.3 踩坑总库（跨节汇编）

以下为反复咬人的通用坑，各节已散落展开，此处汇总便于生成时一次自检：

- **`checkWinner` 值域 `0|1|'draw'|null`，座位 0 获胜是 falsy `0`**：一切胜负判断 `=== null` / `!== null`，**严禁 `!winner`**（§2.6、§5.6、§7.2）。
- **`cloneState` 三步**：`rng=null` → `JSON.parse(JSON.stringify)` → 回填原 SeededRNG 引用（直接序列化丢类方法）（§2.7）。
- **单向依赖铁律**：`framework/engine/**` 永不 `require('card-games/<game>/config'|'./cards'|'./effects'|'./rules')`；游戏配置的唯一引用点是 config 层的动态 `require`（§2.5、§3.1）。
- **外壳边界 + 3 条 grep**：`framework/ui/**` 无游戏配置（`card-games/`）import、无 hex、无游戏专属串；中性色用 `rgba(...)`（无 `#`）、通用中文文案允许（§4.2）。
- **CJS/ESM 边界**：仓库无 `"type":"module"`；引擎/配置/CLI 为 CJS，UI 外壳与浏览器数据为 ESM；**被 jest import 的模块必须 `.mjs`**（§1.4、§4.9）。
- **仅 6 个触发器被调度**（`battlecry/onPlay/onBuild/deathrattle/onTurnStart/onTurnEnd`）；`onAttack/aura/heroPower` 未接线，注册即静默失效并 `console.warn`（设计内输出，非错误）（§3.5）。
- **产物漂移**：`cards.data.mjs` / `dist/*.mjs` 是生成物勿手改，改源必重跑 `gen:cards` / `build:esm`，守门测试盯漂移（§6）。
- **空文件陷阱**：`node --check` 对 0 字节判过，须配 `ls -la` 复核非空（§6.7）。
- **presenter 注入时序 / render 与 FX 分离 / reduced-motion 只增强不改判定 / AI 逐命令重查带护栏**：对战屏四大时序坑（§5）。
- **两份卡牌别喂反**：纯数据 `cards.data.mjs` vs 带 `getCardById` 的 `dist/cards.mjs`（§5.3、§7.4）。
- **appRoot 路径处理**：Electron 环境中绝对路径会解析到文件系统根目录，必须通过 `root(path)` 函数加上 `appRoot` 前缀；theme 中的图片路径也必须用 `fixPath()` 处理（§7.3）。

### A.4 文档归档规则

框架级/切片级工作收尾时按此归档，保证「知识入库、过程清理、索引不腐、无死链」。

#### A.4.0 设计要点

1. **提炼进 `docs/PROJECT_EXPERIENCES.md`**：把切片的决策/选型理由/踩坑/数据契约常量沉淀为「按切片的决策记录」小节，通用约定上提到「第一部分：贯穿全项目的工程约定」（不在各切片重复）。
2. **删过程文件**：提炼完成后删除实施计划与规格等一次性过程文件——**本仓无 git、删除不可逆**，删前务必确认关键信息已入 `docs/PROJECT_EXPERIENCES.md`。
3. **更新索引**：根目录 `MODULE_INDEX.md`（完整模块索引）与 `AGENTS.md`（协作约束 / 命令速查）随新增文件/脚本/契约同步更新。
4. **逐命令等价缺口入 `docs/PROJECT_EXPERIENCES.md` §14**：迁移偏差、被牺牲特性、未接线预留能力单独登记，与经验总结互为「为什么」与「差在哪」。
5. **全仓死链核查**：归档后核对文档间相互引用（总结 ↔ 索引 ↔ 本 prompt）无断链、无指向已删过程文件的路径。

#### A.4.1 状态标记约定

| 文件类型 | 位置 | 完成标记 | 跳过条件 |
|----------|------|----------|----------|
| spec（`docs/superpowers/specs/*.md`） | 头部 frontmatter | `> 状态：已完成` | `> 状态：待实施` |
| plan（`docs/superpowers/plans/*.md`） | Task checkbox | 所有 checkbox 均为 `- [x]` | 存在未勾选 `- [ ]` |
| sdd（`.superpowers/sdd/*`） | 文件名 / 内容 | 文件名含 `report` 或内容含 `## Result` | 无完成标记 |

检测优先级：文件存在 + 完成标记 → 纪入归档；未完成 → 跳过。

#### A.4.2 提取模板

每份已完成的 plan/spec 提炼为 `docs/PROJECT_EXPERIENCES.md` 的一条条目，含四要素：

- **决策**：做了什么、方案选哪个（1-3 句）
- **选型理由**：为什么选这个方案、对比方案为何放弃（1-3 句）
- **踩坑与解决方案**：实施中遇到的问题及解法（按条列出）
- **数据模型/契约/常量**：只存在于过程文件、代码难回溯的信息（如常量阈值、命名映射、消息协议契约）

跨功能重复的通用经验合并到总结第一部分（「贯穿全项目的工程约定」）去重，各切片不重复。

#### A.4.3 可复制提示词

```
请执行计划/规格归档流程：

1. 扫描以下三个目录，按状态标记约定（§A.4.1）筛选已完成文件：
   - docs/superpowers/plans/（plan：所有 checkbox 均为 - [x] 即完成）
   - docs/superpowers/specs/（spec：头部 > 状态：已完成 即完成）
   - .superpowers/sdd/（sdd：文件名含 report 或内容含 ## Result 即完成）

2. 逐文件按四要素提取（§A.4.2）：
   - 决策（做了什么、方案选哪个）
   - 选型理由（为什么选、对比方案为何放弃）
   - 踩坑与解决方案（实施中遇到的问题及解法）
   - 数据模型/契约/常量（只存在于过程文件、代码难回溯的信息）

3. 跨功能重复的通用经验合并到 docs/PROJECT_EXPERIENCES.md 第一部分（贯穿全项目的工程约定）去重。

4. 将各切片条目追加到 docs/PROJECT_EXPERIENCES.md 对应编号条目。

5. 删除已归档的原始 plan/spec/sdd 文件（本仓无 git，删除不可逆，删前确认关键信息已入总结）。

6. 更新 AGENTS.md 维护规则的历史记录（追加：日期 + 归档文件数 + 新增条目编号）。

7. 更新 MODULE_INDEX.md（受影响模块的入口/依赖/测试位置）。

8. 死链核查：grep 已删文件名，确认无引用残留。
```

#### A.4.4 完成后自查清单

- [ ] 总结条目含四要素、无占位符（TBD/TODO）
- [ ] 原始 plan/spec/sdd 文件已删除
- [ ] `AGENTS.md` 历史记录已追加（日期 + 归档文件数 + 新增条目编号）
- [ ] `MODULE_INDEX.md` 受影响模块已更新
- [ ] 死链已核查（grep 旧文件名，确认无引用）
- [ ] `docs/PROJECT_EXPERIENCES.md` 来源计数已更新

---

> **框架级 prompt 到此完整（§0–§7 + §A）。** 本文档只描述游戏无关的框架槽位与契约锚点；某个具体游戏往这些槽位里填什么值（卡池/阵营/主题/规则 flags/预设/FX/难度标签等），放到 per-game 文档 `docs/prompts/<GAME>_DESIGN_PROMPT.md`，勿与本文件混写，以免框架 prompt 被游戏细节污染。
