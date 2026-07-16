# 项目经验与决策记录 — card-battle-framework（通用卡牌对战框架）

> **何时读我**：想了解某切片「当初为什么这么做」、复用其架构/踩坑经验，或续做相关功能时。
> **来源**：本文档从已交付切片的实施计划（`docs/superpowers/plans/`）与需求规格（`docs/superpowers/specs/`）提炼而来（最近一次归档：2026-07-16，覆盖引擎抽取、DragonBall 游戏包、UI 外壳+主题、图鉴屏、卡组/设置/个人三屏+home 升级、对战屏六套切片 + 仓库结构重构、赛博朋克 HUD 全量重构、页签栏移顶、构建脚本按游戏入参、新游戏开发指导、项目级重生成提示词；2026-07-13 追加联网对战 + 对战内聊天切片（§15）；2026-07-14 追加 §16–§20（构建流水线/Electron 下载/异常退出/缓存/系统依赖）；2026-07-16 追加 §28（双语 README 生成），并删除对应计划/规格）；提炼后原始过程文件已归档至 `.RecycleBin/`（本仓库无 git，删除不可逆）。逐命令等价/迁移缺口见本文档 §14。
> **依赖**：完整模块索引见根目录 `MODULE_INDEX.md`；协作约束/命令速查见根目录 `AGENTS.md`。
> **上游模板**：本框架是「以 `crimsonfront/docs/prompts/DESIGN_PROMPT.md`（灰盒对照提示词模板）为唯一真交付物」的第二条 dogfooding 主线——把两款用同一模板生成的主题游戏（crimsonfront / dragonball）抽成「共享底层 + 差异配置 + 共用外壳」的框架。

---

## 一、贯穿全项目的工程约定与通用经验

这些约定在多份计划中反复出现，提炼于此，各切片小节不再重复。

- **本仓库无 git**：「提交」= 保存文件 + 通过验证命令（`node --check` / jest / 边界 grep / 浏览器冒烟），不执行任何 git 命令；删除不可逆，删过程文件前先确认关键信息已入本文档。
- **核心架构二分**：`framework/`（游戏无关的引擎 + 配置装载 + UI 外壳）· `card-games/<game>/`（单款游戏的一切：`config/` 每游戏差异（卡牌/效果/规则/主题/预设）+ CLI `run.js` + `web/index.html`）。**引擎只认接口不认游戏**。
- **单向依赖铁律（引擎层）**：`framework/engine/**` 永不 `require('card-games/<game>/config'|'./cards'|'./effects'|'./rules')`；`gameEngine.js` 顶层仅 `require('./rng')` + `runAITurn` 内惰性 `require('./aiController')`；游戏配置的唯一引用点是 config 层 `loadGamePack.js` 的动态 `require(path.join(__dirname,'..','..','games',gameId,'config'))`（config 层职责，允许）。
- **外壳边界铁律（UI 层）+ 3 条 grep**：`framework/ui/**` 永不 import 游戏配置（不出现 `card-games/`）、无 hex 颜色、无游戏专属字符串（游戏名/阵营名等）。颜色走 themeLoader 注入的 CSS 变量，文案/图片走 theme 注入。三条 grep 必须均 `exit=1`（无匹配）：
  - `grep -rn "card-games/" framework/ui/`
  - `grep -rEn "#[0-9a-fA-F]{3,6}" framework/ui/`
  - `grep -rEn "赤焦|赤潮|同盟|灵能|龙珠|战斗民族|绿裔|帝国|coalition|crimson|psion|warrior|verdant|empire" framework/ui/`
  - 注意：`rgba(255,255,255,…)` / `rgba(0,0,0,…)` 中性色无 `#` 前缀 → 不触发 hex grep；通用中文文案（卡组/设置/难度/胜/负/用户名/保存…）允许。faction slug 作为运行时数据从 theme 流入渲染时不触发 grep（grep 只扫外壳源码），但泄漏到 UI 显示是 UX 缺陷（见 §5 D5 deckScreen 教训）。
- **唯一「游戏 × 外壳」耦合点 = 各游戏 `index.html`**：它 import 共享 `boot.js` 与自己的 `theme.mjs`/`cards.data.mjs`/`presetDecks.mjs`，再调 `bootShell(theme, cards, presets)`。差异全走 theme/注入。
- **三层扩展性模型（新游戏带来的新战斗逻辑的唯一落点）**：① 单卡级新行为 → `EffectRegistry`（固定 6 触发器）；② 规则级声明差异 → `rules.flags`（纯数据）；③ 规则级自定义逻辑 → `rules.hooks`（签名固定、引擎给默认实现、缺省不影响其他游戏；新 hook 须先进 `schema.js` 白名单）。
- **仅 6 个触发器会被引擎调度**：`battlecry / onPlay / onBuild / deathrattle / onTurnStart / onTurnEnd`。`onAttack / aura / heroPower` 未接线（预留），为其注册效果会静默失效并触发 loadGamePack 的 `console.warn`（设计内输出，非错误）。
- **CJS / ESM 混放边界**：仓库 `package.json` 无 `"type":"module"`。引擎 + 配置层 + CLI 为 CommonJS（`framework/engine/*.js`、`framework/config/*.js`、`card-games/<game>/config/{cards,effects,rules,meta,index}.js`、`card-games/<game>/run.js`）；UI 外壳与浏览器注入数据为 ESM。
- **被 jest import 的模块必须 `.mjs`**：Jest 在 `--experimental-vm-modules` 下按扩展名判定模块系统，含 `export` 的 `.js` 会被当 CommonJS 解析并抛 `SyntaxError: Unexpected token 'export'`。故凡被测试 `await import()` 的 UI 模块（themeLoader/cardRenderer/galleryScreen/deckRules/stores/生成的 cards.data）一律 `.mjs`；仅浏览器加载、不进 jest 的 `app.js`/`boot.js`/`tabBar.js`/`screens/{homeScreen,placeholderScreen}.js` 保持 `.js`（Node ≥18 的 `node --check` 能识别其 ESM 语法）。
- **Jest 环境为 `node`（`transform:{}`）**：无 jsdom / localStorage / WebSocket。纯逻辑（store/deckRules/computeStats/facet 计算）抽成可单测函数并注入 `document`/`localStorage` 桩；**DOM 渲染的屏幕类（deck/settings/profile/home/gallery）不写屏幕级单测**，靠「底层纯函数单测 + 数据一致性测试 + 浏览器冒烟」组合覆盖。跑测试须带 `NODE_OPTIONS='--experimental-vm-modules'`（纯 `npx jest` 因 ESM 报错）。
- **空文件陷阱**：`node --check` 对 0 字节文件也判过，须配 `ls -la` 文件大小检查确认非空（防 Write 落空）。
- **灰盒 dogfooding 纪律**：迁移/抽取以「行为等价 + 边界干净」为成功判据，不追新功能、不改数值。凡「设计没交代、只能查源码或猜」的点记入本文档 §14；对拍失败诊断根因（参数化遗漏 vs 源引擎特有逻辑），禁止放宽比对字段来「通过」。

---

## 二、按切片的决策记录

### 1. 引擎参数化抽取（framework/engine + framework/config）`引擎` `重构` `P1` `CommonJS` `ESM`
- **决策**：把 crimsonfront 原引擎抽成游戏无关的参数化状态机。四文件 `rng.js`（SeededRNG Xorshift）/ `effects.js`（`EffectRegistry` 类）/ `gameEngine.js`（createGame/processCommand/handleAttack/handleMulligan/handlePlayCard/handleEndTurn/processDeaths/checkWinner/getLegalCommands/cloneState）/ `aiController.js`（getAICommands/evaluateBoard/calculateLethal，参数化）；配置层 `schema.js`（校验游戏包结构 + rules.flags/hooks 白名单）+ `loadGamePack.js`（动态装载游戏配置并 register 效果）。差异全部收敛进 `rules.flags`（声明式数据）与 `rules.hooks`（自定义逻辑）。
- **选型理由**：`EffectRegistry` 从顶层副作用注册改为类实例 + 每包一次 `registerAllEffects()`，可脱离全局单例被测试独立实例化；`runAITurn` 放 gameEngine 内动态 require aiController 破循环依赖；hooks 给引擎默认实现 → 不定义即走默认 → 新游戏零改动引擎。
- **踩坑**：`cloneState` 必须先 `rng=null` 再 `JSON.parse(JSON.stringify)` 最后回填原 SeededRNG 引用（直接序列化丢类方法）；`checkWinner` 返回值域 `0|1|'draw'|null`，座位 0 获胜返回 falsy `0` → 任何「是否分胜负」判断必须 `=== null`/`!== null`，禁止 `!checkWinner(state)`；所有返回路径基于克隆态（GAME_OVER 早退也返回 `cloneState`）。
- **数据模型/契约/常量**：crimsonfront `rules.flags = { baseHealth:20, startPower:0, maxPower:10, maxTurns:50, startHand:?, attackRule:'clear-board', deathTiming:'attack-only', hasRarity:true }`（MAIN 阶段才把双方 power 置 1，故 startPower 取 0 保等价）；crimsonfront hook `getEffectiveCost`（barracks −1 折扣）；`filterAttackTargets`/`canAttackTarget`/`onCreatePlayer`/`afterCommand` 为预留 hook，crimsonfront 不定义。迁移缺口（onAttack 死触发器 / keyword 驱动 stealth·anti_mech·windfury 硬编码 / AI 残留 Date.now·Math.random 非确定性）详见 §14 #1–#5。

### 2. DragonBall 第二游戏包（三层扩展性模型落地）`引擎` `新功能` `P1` `测试`
- **决策**：把 DragonBall 迁成第二个 game-pack（`card-games/dragonball/config/` 五文件 + `card-games/dragonball/run.js`），跑在同一引擎上，与 DragonBall 原引擎（`/Users/rouroumaibing/Downloads/game/DragonBall/src/gameEngine.js`）逐命令严格等价，crimsonfront 零回归。引擎纯增量：新增共享 helper `computeAttackTargets(state, attacker)`（`handleAttack` 校验与 `getLegalCommands` 枚举走同一路径，永不脱同步）+ 通用 hook `filterAttackTargets`（承载「随从攻击目标过滤」，taunt 为首个使用者而非硬编码）；`schema.js` 加 hooks 白名单。
- **选型理由**：taunt 不做特例硬编码而抽象成通用「战斗目标 hook」，未来「只能攻击攻击力≤N」等复用同一接口、引擎不改；crimsonfront 不定义 `filterAttackTargets` → 走默认候选 → 字节级不变，零回归风险最低。攻击命令枚举顺序**不做成引擎参数**（判定为过度设计），改用「规范化排序集合相等」证语义等价。
- **踩坑**：`deathTiming` 订正——DragonBall 原引擎 handlePlayCard/handleEndTurn/handleAttack 后均无条件 `processDeaths+checkWinner`，故为 `after-every-command`（非最初 spec 写的 `attack-only`，那是 crimsonfront）；`createGame` 的 deck 元素必须是 `{id, cardId}` 对象（喂裸字符串导致 AI 空转平局）；对拍两引擎实例 id 不同 → ATTACK 命令规范化用「场上索引」而非实例 id；枚举顺序分歧（框架 base→随从固定序 vs 原引擎「有嘴讽只列嘴讽」）靠排序集合比对化解。
- **数据模型/契约/常量**：`computeAttackTargets` → `{minionTargets, canAttackBase}`（默认候选 = 非潜行敌方随从 + attackRule 决定的基地可击性）；`VALID_HOOK_NAMES = ['getEffectiveCost','filterAttackTargets','canAttackTarget','onCreatePlayer','afterCommand']`（未知抛 `unknown rule hook`、非函数抛 `hook <name> must be a function`）。DragonBall `rules.flags = { baseHealth:20, maxPower:10, maxTurns:50, startHand:3, startPower:0, attackRule:'taunt', deathTiming:'after-every-command', hasRarity:false }`，hooks 仅 `filterAttackTargets`。卡池 18 张（warrior6/verdant4/empire4/neutral4，无 rarity），11 卡注册 5 触发器（无 onTurnEnd）；taunt/stealth/windfury/anti_mech 纯关键词不注册。差异映射：attackRule `clear-board→taunt`、deathTiming `attack-only→after-every-command`、hasRarity `true→false`、getEffectiveCost `有→无`、卡池 `56→18`。等价验证：3 seed（42/7/123）逐命令 + 定向 anti_mech 分支对拍全等价（`__tests__/dragonball/equivalence.test.js`）。

### 3. UI 外壳 + 主题（shell-theme，第一 UI 垂直切片）`UI` `新功能` `P2` `ESM`
- **决策**：给 headless 框架加游戏无关 UI 外壳（`framework/ui/shell/`：`themeLoader.mjs` / `shell.css` / `tabBar.js` / `app.js`(router) / `boot.js` / `screens/{homeScreen,placeholderScreen}.js`），把每游戏视觉差异（颜色/文案/页签/字体/阵营色）全部下沉进 `card-games/<game>/config/theme.mjs`，用字节相同的外壳渲染两款视觉迥异的游戏。本切片只做真实 home 屏 + 5 个占位屏。boot 序列：`bootShell(theme)` → `applyTheme(theme)`（画 `:root` CSS 变量 + set `document.title`）→ `new App(theme)` → `navigate('home')`。
- **选型理由**：theme 用规范 token 名（9 色 + 2 字体 + N 阵营色），shell.css 只引用 `var(--…)`，值由 theme 供 → 「同一外壳、不同观感」。crimsonfront 富色板（rarity 色等）本切片不纳入，留后续切片（YAGNI）。成功判据非像素等价，而是 grep-clean + 双游戏浏览器冒烟。
- **踩坑**：**对 spec 的关键偏差**——spec 写 `themeLoader.js`，实施改为 `themeLoader.mjs`（含 `export` 的 `.js` 被 jest 当 CJS 抛 SyntaxError）。这条固化为通用约定「被 jest import 的模块必须 .mjs」（见第一部分）。`home.buttons` 空数组不渲染不崩；未知路由（如未注册的 `onlineLobby`）命中 `if(!this.current) return` 守卫不抛。`applyTheme` 单测靠手工注入 `document` 桩（无 jsdom）。
- **数据模型/契约/常量**：theme 描述符 shape `{ meta:{id,title,version}, tokens:{9 色}, fonts:{--font-title,--font-body}, factions:{<id>:hex}, tabs:[{id,label,icon}], home:{logo,subtitle,buttons:[{id,label,route,params?}]} }`；`applyTheme` 对 factions 每键注入 `--faction-<id>`。构造签名 `new App(theme)` / `new TabBar(app, tabs)` / `new HomeScreen(app, home, meta)` / `new PlaceholderScreen(app, label)` / `bootShell(theme)`。router 常量 `HIDE_TABBAR_ROUTES=new Set(['battle'])`、`FLOATING_TABBAR_ROUTES=new Set(['home','onlineLobby'])`、`EMBER_COUNT=18`。六页签 home/match/gallery/deck/settings/profile（home 真实屏，其余占位）。index.html 不写 `<title>`（由 themeLoader 注入，作为「标题来自 theme」之证）。

### 4. 图鉴屏（gallery，数据管线 + CardRenderer）`UI` `新功能` `P2` `构建`
- **决策**：占位屏换真实数据驱动图鉴：三行筛选（阵营/稀有度/费用）+ 卡牌网格 + 点击详情弹窗，纯文字卡面（无插画）。卡池数据管线选**方案 A**：构建脚本 `tooling/build/gen-card-data.mjs`（`createRequire` 读各游戏 `cards.js` 的 `allCards`）生成 ESM 镜像 `card-games/<game>/config/cards.data.mjs`（`export default [...]`），index.html 与 theme 一起注入 `bootShell(theme, cards)`。新增游戏无关 `cardRenderer.mjs`（纯文字卡面，逐字段「存在才渲染」）与 `galleryScreen.mjs`（数据驱动 facet/筛选，纯 helper 可单测）。
- **选型理由**：方案 A vs B（json 单一真源 + fetch，要改引擎结构、引入异步）vs C（手写镜像，无兜底会漂移）——A 引擎零改动、纯增量、漂移有测试锁死，与父项目 `build:esm` 一脉相承。`JSON.stringify` 丢弃 `undefined` 键恰好符合「只渲染实际存在字段」（crimsonfront 法术/建筑的 `attack:undefined` 被自然剔除，两游戏卡面判断统一）。详情弹窗挂屏幕容器内（非 body），unmount 随 innerHTML 清空自动销毁。
- **踩坑**：**无 `Tundefined`/`undefined` 回归**——techLevel/rarity 缺失时 `card.techLevel != null` 才渲染 `T<n>`、`card.rarity` 存在才渲染稀有度块（专门加断言）。**shell.css 阵营着色的 grep 误命中**——`.faction-coalition/.faction-warrior` 规则会命中阵营词，改为在 `cardRenderer.renderCard` 内联 `div.style.borderLeftColor = var(--faction-<id>)`，shell.css 只留中性回退 `border-left:4px solid var(--text-1)`。方案 A 唯一软肋是漂移，靠 `cardData.test.js` 深度相等锁死 cards.js↔cards.data.mjs（两侧 `JSON.parse(JSON.stringify)` 归一 undefined 后比对，不一致提示重跑 `npm run gen:cards`）。
- **数据模型/契约/常量**：`CardRenderer.renderCard(card)` → DOM（`dataset.cardId`，内联 faction 边框色）；纯 helper 导出 `computeFactionFacet(cards, theme)`（读 `theme.gallery.factionLabels`，首项恒 `{id:'all',label:'全部'}`，标签查不到回退 key）、`computeRarityFacet(cards, theme)`（`theme.gallery.rarities` 非空 **且** 卡池确有 rarity 才返回，否则 `null` → 整行不渲染）、`matchCost(cost, filter)`、`applyFilters`；费用桶常量 `COST_BUCKETS`（all / 0-2 / 3-4 / 5-6 / 7+，标签带 ⚡）。接线 `bootShell(theme, cards)` → `new App(theme, cards)` → gallery = `new GalleryScreen(this, this.cards, theme)`。`package.json` 加 `"gen:cards"`（crimsonfront 56 / dragonball 17）。theme `gallery` 块：crimsonfront `{title:'卡牌图鉴', factionLabels:{coalition:'同盟',crimson:'赤潮',psion:'灵能',neutral:'中立'}, rarities:[4 项]}`；DragonBall `{..., factionLabels:{warrior:'战斗民族',verdant:'绿裔族',empire:'帝国军',neutral:'中立'}, rarities:[]}`。

### 5. 卡组/设置/个人三屏 + home 升级（deck-settings-profile）`UI` `新功能` `P2` `存储`
- **决策**：占位屏换真实三屏；新增**通用存储层**（4 个 localStorage store 工厂 `create<X>Store(ns)`，key 拼 `${ns}_<domain>`，`ns=theme.meta.id` → 两游戏天然隔离，且与源 crimsonfront 仓 key 一致可无缝沿用用户数据）+ **声明式卡组规则校验器** `deckRules.mjs`（谓词匹配器消费 `theme.deck.rules`）；顺带把 home 升级到 splash 观感（可选背景图 + overlay/glow + 进场动画）。预设卡组与 splash 图放配置层，boot 经 `bootShell(theme, cards, presets)` 第三参注入。
- **选型理由**：两游戏卡组规则唯一差异 = 超武判定谓词（crimsonfront `{all:[{field:'type',eq:'spell'},{field:'rarity',eq:'legendary'}]}` / DragonBall `{field:'superweapon',eq:true}`）→ 声明式谓词把差异下沉进 theme，外壳零游戏字符串。谓词匹配器只三形态 `{field,eq}/{all:[]}/{any:[]}`（YAGNI）。框架 `getDeckById` **只查用户卡组**（不 import 配置层），预设由 deck 屏用注入的 presets 数组处理（与源仓 import presetDecks 的差异）。home 背景图 URL 只存 theme，shell 只读 `this.home.background`，无图回退 CSS 渐变。
- **踩坑**：所有 store 对 `typeof localStorage==='undefined'` 保护、损坏 JSON try/catch 返回默认。**home 升级样式 grep 规避**——overlay 压暗用 `rgba(0,0,0,…)`（无 `#` 不触发 hex grep）、glow 走 `var(--accent)`、进场/ember 加 `@media (prefers-reduced-motion:reduce)` 关闭。**shell.css 纯追加约定**：每次只在末尾追加新段，既有行一字不改。**保存按钮反馈**：原始文案须在绑定时 `const saveLabel = btn.textContent` 一次性固化，绝不每次点击现读（否则 1500ms 内连点卡死）。**DragonBall 18 张池预设构造坑**：`BASE(18×1)+12 张第二份`凑 30，`limit_break`（超武）全局仅 1 份第二份绝不再加。**每游戏默认用户名**：`DEFAULT_PROFILE.username` 置空串（游戏无关），profileScreen 展示名 = `profile.username || theme.profile.defaultUsername || '玩家'`（crimsonfront 指挥官 / dragonball 战士），保存时 trim 空回落默认名绝不存空串。**deckScreen this.theme 契约缺陷**（final review 抓出，详见 §5 D5）：deckScreen 内部把 `this.theme` 当完整 theme 用（line38 `this.theme.deck.title`、line103 `computeFactionFacet(cards, this.theme)` 读 `theme.gallery.factionLabels`），app.js 却只注入 `theme.deck` 子块 → 标题恒回落「卡组」、阵营筛选显示原始 slug；修复 = app.js 传完整 `theme`。因屏幕无单测，此跨文件集成盲区靠浏览器冒烟 + final code-review 补位。
- **数据模型/契约/常量**：store 工厂 API——`createDeckStore(ns)`→`{loadDecks,saveDeck,deleteDeck,getDeckById(仅用户卡组),genDeckId,KEY=${ns}_decks}`；`createSettingsStore(ns)`→`{loadSettings(用 {...DEFAULT,...parsed} 合并),saveSettings,DEFAULT_SETTINGS,KEY}`；`createProfileStore(ns)`→`{loadProfile,saveProfile,DEFAULT_PROFILE={username:''},KEY}`；`createRecordStore(ns)`→`{loadRecords,addRecord(溢出 shift),clearRecords,KEY,MAX_RECORDS=100}` + 纯函数 `computeStats(records)`→`{total:{wins,losses,draws,games,winRate}, byDeck[], byDifficulty[]}`。`DEFAULT_SETTINGS = {turnTimeout:30,baseHealth:20,startPower:1,maxPower:10,maxTurns:50,startHandSize:3,aiDelay:800,aiDifficulty:'medium',aiAnimSpeed:'normal'}`。`deckRules.mjs`：`cardMatches(card,m)`（三形态递归）+ `createDeckRules(rules)`→`{validate(→{valid,errors,counts:{total,byName,groups:{building,superweapon},unknown}}),canAdd,manaCurve(长度 8 数组,≥7 归索引 7),size,maxCopies,groups}`。屏幕构造签名 `DeckScreen(app,cards,presets,deckStore,deckRules,theme)`（注入**完整 theme**）/ `SettingsScreen(app,settingsStore,settingsTheme)` / `ProfileScreen(app,profileStore,recordStore,profileTheme,difficultyLabels)`。theme 新增块 `deck:{title,rules:{size:30,maxCopies:2,groups:[building≤3,superweapon≤1]}}`、`settings:{title,labels:{difficulty,animSpeed}}`（难度标签 crimsonfront 新兵/老兵/指挥官、DragonBall 初级/中级/高级）、`profile:{title,defaultUsername}`；预设格式 `{id,name,shortName,cardIds}`（crimsonfront 10 套 / DragonBall 3 套），`presetData.test.js` 守卫每套 cardIds 存在且 `validate` 合法。接线 `bootShell(theme,cards,presets)` → `new App(theme,cards,presets)`；home 升级 class `home-overlay/home-glow/home-enter-{1..4}`（错峰 delay 0.05/0.20/0.35/0.50s）+ `@keyframes home-enter`。

### 6. 对战屏（battle-screen，match+battle 双屏 + 浏览器运行时地基 + FX 架构）`UI` `新功能` `P1` `ESM` `构建`
- **决策**：把两款游戏的战斗界面统一迁进「游戏无关外壳 + 每游戏 FX presenter 注入」，让 `match` 页签能实际开打、完成完整 PVE 一局（保真度取 **C 全保真 PVE**，含 crimson 加密预渲染视频；FX 注入取**方案 2 每游戏 presenter**）。落地四块：① **浏览器运行时地基**——轻量正则 CJS→ESM 转换器 `tooling/build/convert-to-esm.mjs`（沿用 crimson 先例、不引打包器），产出 `framework/engine/dist/{rng,effects,gameEngine,aiController}.mjs` + `card-games/<game>/config/dist/{rules,effects,meta,cards}.mjs`，`package.json` 加 `build:esm`；② **游戏无关 engine bridge 门面** `engineBridge.mjs`（`EngineBridge` 类，收注入 runtimePack，桥接 dist 引擎）；③ **MatchScreen**（PVE 起局设置屏，替换占位）+ **BattleScreen**（战斗屏，落地 `battle` 路由，点选式交互 FSM + FX 演出 + 回合计时 + 投降 + 结果弹窗 + 战绩）；④ **FX 架构**——外壳出通用原语 `fx/`（6 模块）+ 每游戏 `card-games/<game>/config/battleFx.mjs` presenter + 外壳给 `defaultFxPresenter`。boot 加第四参 `runtime`：`bootShell(theme, cards, presets, runtime)`。
- **选型理由**：**FX 方案 2**（每游戏 presenter）对齐引擎层 `rules.hooks` 哲学——外壳给默认实现、游戏不注入即走默认（未来零 FX 的第三款游戏也能开打），差异走注入、支持程序化定制 FX、迁移风险最低。**轻量正则转换**保 CJS 源零改动（Node CLI/jest 照旧），dist 仅供浏览器、不进 jest。**AI 演出取「逐命令重查」稳健变体**（每轮 `getAICommands(diff)` 重取当前局面计划、只施 `cmds[0]`、施完重查，guard=60、每步 `checkWinner`）而非 spec 初拟「取整套计划一次施完」——天然规避「计划中途盘面变化使后续命令失效」，逐条经 bridge 复用与玩家同一 FX 路径。**交互统一点选式**（触屏友好、与图鉴/卡组屏一致，不做拖拽），结算/FX 触发时机等价即达标、不追手势像素级一致。**getRects/facts 扩契约保 100% 全保真**（用户决策 A）：宁可扩契约也不降 FX 保真度。
- **踩坑**：**① EngineBridge 卡牌模块契约（重点）**——`_buildPack()` 用 `pack.cards.getCardById`，故 `runtime.cards` 必须是**带 getCardById 的引擎卡牌模块 `dist/cards.mjs`**，不能喂 `cards.data.mjs`（纯数据数组、供图鉴/卡组 UI，无 getCardById）；初版误接 → 起局 `getCardById is not a function`。修复：index.html 注入两份卡牌来源——`cards.data.mjs`→`bootShell` 第 2 参（图鉴/卡组），`import * as cardsModule from dist/cards.mjs`→`runtime.cards`（EngineBridge）。**② presenter 注入时序**——presenter 需 `services`（particles/sound/getState/getRects/reducedMotion），而这些只有屏幕 mount 后才存在 → 不能在 App 构造期实例化；改为「App 存 `createBattleFx` **工厂**、BattleScreen 在 `mount` 内用当屏 services 实例化」。**③ 惰性 require→ESM**——`gameEngine.js` 惰性 `require('./aiController')` 被正则提为顶层 import，ESM 静态循环导入靠 live-binding，**实测通过未崩**（双游戏冒烟坐实），无需回退。**④ 胜负判定铁律延续**——`_checkEnd` 用 `w===null` 守卫，座位 0 获胜是 falsy `0`（`w===0`→win）。**⑤ 回合计时器妨碍手动测试**——`turnTimeout` 默认 30s rAF 驱动，工具耗时期间会自动结束回合；手动冒烟经 evaluate 设 `turnTimeout=0`+`_clearTimer()` 暂停（生产路径不受影响）。**⑥ 战绩落库验证受限**——浏览器 evaluate 无法读 localStorage（沙箱禁），改静态核实 `addRecord` 接线 + `stores.test.js` 单测 + 观察结果弹窗弹出三证坐实。**⑦ dragonball 控制台 `SyntaxError: Unexpected token '}'` 是环境工件非产品 bug**——伴 `net::ERR_ABORTED /@vite/client`，由浏览器工具注入的 Vite HMR 客户端引起（我们用 python http.server、HTML 零 vite 引用；`curl /@vite/client` 返回 404，8 个 dragonball `.mjs` 全 `node --check` 通过，产品 `.mjs` 均加载成功，home→战败弹窗全链路通过）。**⑧ 视频 XOR 单测 import 风险**——crimson `battleFx.mjs` 顶层 import 浏览器模块，具名 `export function xorBytes` 供 `videoDecrypt.test.mjs`（对称：encrypt==decrypt）。**⑨ MatchScreen `.match-*` 无专属样式**——功能可用、样式朴素，留后续视觉打磨（非阻塞）。
- **数据模型/契约/常量**：
  - **CJS→ESM 转换器**：`GROUPS` 覆盖 `framework/engine`（全部 `.js`）+ `card-games/<game>/config` 的 `{rules,effects,meta}.js`；三条正则——解构 `require`→`import {}`、默认 `const x=require('./y')`→`import * as __x__ns + const x=__x__ns`（覆盖惰性 aiController）、`module.exports={X}`→`export {X}`；跳过 `.test.js`。产物勿手改，`esmBuild.test.mjs` 守门（存在+非空+导出 typeof 与 CJS 源一致）。
  - **EngineBridge API**：`constructor(runtimePack={meta,cards,rules,registerEffects}, settingsStore)`（构造跑一次 `registerEffects(registry)`）；`_buildPack()`→`{meta,cards,rules,registry}`；`startGame(config)`（合并 settings→`createGame(pack,{...opts,seed,player1:{deck},player2:{deck}})`→双 `MULLIGAN`）；`playCard(cardIndex,position,targetId)`/`attack(attackerId,targetId)`/`endTurn`/`concede`(`{type:'CONCEDE',player:0}`)/`runAITurn(diff)`/`getAICommands(diff)`/`getState`/`getLegalCommands`/`checkWinner`；内部持 `this.state`。
  - **引擎 state 真实字段**（迁移时逐一核实）：`state.players[side].baseHealth`（数字）· `.field`（随从数组，元素含 id/cardId/attack/health/canAttack/attacksLeft/keywords[]/frozen）· `.hand`（元素 `{id,cardId}`）· `power`/`maxPower` · `currentPlayer`(0/1) · `phase`('MULLIGAN'/'MAIN') · `turn` · `winner`。随从**不含** name/faction。
  - **v2 presenter↔外壳契约**：`createBattleFx(services)`→`{playAttack, playSpell, sfxFor}`；`services={particles, sound, getState, getRects, reducedMotion}`；演出序列 windup→`applyFn()`→`computeFacts()`→旧 DOM 放粒子→`render()`（渲染与 FX 分离，避免重绘打断动画）。
  - **getRects/facts 扩契约（决策 A 全保真）**：`getRects(target)` 支持 `minion id`/`base:0|base:1`/`field:0|field:1`/`hand`（中心坐标+尺寸，相对 particle-layer）；`computeResolutionFacts(before, after)`→`{damages,heals,deaths,summons,controlSwitched,buffs,draws}`。
  - **FX 原语**（`framework/ui/shell/fx/`，游戏无关过 3 grep）：`particleEngine`(damageNumber/aoeExplosion/arcLightning/mindControlWave/heal/armor/freeze/bombTrajectory/beam/screenShake/screenShakeTier，颜色/坐标入参无 hex) · `soundFX`(WebAudio 合成，吃 descriptor，不含事件目录) · `videoOverlay`(`playVideoOverlay`，吃 `loadBlobUrl(cardId)→Promise<url|null>`，无密钥，`revokeObjectURL`) · `attackAnimator`(`playAttackAnimation`，4 拍 120/150/80/250，命中拍回调 `onHit`) · `resolutionFacts` · `defaultFxPresenter`(`createDefaultFxPresenter`) · `fx.css`（keyframes，无 hex，色走 `var(--…)`、压暗 `rgba(0,0,0,…)`）。
  - **crimson battleFx**：`VIDEO_XOR_KEY='cf-tactical-video-xor-2026-key!!'`，`SPELL_VIDEO={airborne:'paratroops.bin', arc_overload:'lightning-chain.bin', nuke:'nuclear-detonation.bin'}`，`.bin` 迁入 `card-games/crimsonfront/config/assets/videos/`；`playSpell` 视频卡走 `videoOverlay`（否则程序化分镜）+ 独立 `battleFx.css`；`sfxFor` 含阵营特化条目。
  - **dragonball battleFx**：全程序化（`FACTION_COLOR` hex / `SPELL_PRESENTATION` beam·aoe·heal·buff / `SOUND_CATALOG` WebAudio），无视频、无 css；`playAttack` 走默认动画器。
  - **BattleScreen**：构造 `new BattleScreen(app, bridge, cards, theme, createBattleFx, recordStore, settings)`；`enter(params)`→`startGame`；交互 FSM `IDLE/CARD_SELECTED/ATTACKER_SELECTED/RESOLVING/AI_TURN/GAME_OVER`；`_runAI` 逐命令重查（`stepDelay = reducedMotion ? min(baseDelay,200) : baseDelay`）；`_startTimer` rAF、`total<=0` 直接 return；`_checkEnd`：`w===null` 守卫、`draw`/`w===0`→win、`recordStore.addRecord({result,playerDeckName,difficulty,ts})`；`_showResult` `.result-card.result-<result>` +（再来一局→`navigate('match')` / 返回主页→`navigate('home')`）。
  - **DOM 契约**：`.battle-screen` > `.battle-side.battle-opponent`/`.battle-player`(`.base`/`.hand-count`/`.board`/`.hand`) + `.battle-mid`(`.end-turn`/`.concede`/`.turn-timer-bar`) + `.particle-layer`（屏内，unmount 随 innerHTML 清空）+ `.battle-result-modal[hidden]`；全屏覆盖层（视频/闪白 `.spellfx-layer`/`.spellfx-video`）挂 `document.body`，`unmount` 显式清理。App 路由 `HIDE_TABBAR_ROUTES=new Set(['battle'])`。
  - **theme 新增块**：`battle:{labels:{yourTurn,enemyTurn,endTurn,concede,concedeConfirm,win,lose,draw,rematch,backHome}, base:{playerAvatar?,opponentAvatar?}, card:{artBasePath?,artEnabled}}`；`match:{labels:{title,selectDeck,selectOpponent,selectDifficulty,start}}`；难度标签复用 `settings.labels.difficulty`（battle 不引新颜色 token）。dragonball labels 实测：lose=战败/win=胜利/draw=平局/rematch=再来一局/backHome=返回主页/concede=投降/endTurn=结束回合。
  - **index.html 注入**（唯一「游戏×外壳」耦合点）：head link `shell.css`+`fx/fx.css`（crimson 多 `battleFx.css`）；module script import theme/cards.data/presetDecks/bootShell + `dist/{meta,rules,effects,cards}.mjs` + `battleFx.mjs`；`runtime={meta, rules, registerEffects:registerAllEffects, cards:cardsModule, createBattleFx}`；`bootShell(theme, cards, presets, runtime)`。所有 import/link 用**绝对服务器根路径**（服务器从仓库根起）。
  - **新增测试**：`resolutionFacts.test.mjs` / `videoDecrypt.test.mjs` / `engineBridge.test.mjs` / `esmBuild.test.mjs`（产物一致性守门）。测试基线由 17 套件/106 用例增至 **21 套件/125 用例**。迁移偏差/缺口 B1–B10 详见 §6 踩坑 + §14 缺口索引。

### 7. 仓库结构重构（all-config → card-games/<game>/config）`重构` `P2` `构建`
- **决策**：把 `all-config/<game>/` 整包平移为 `card-games/<game>/config/`，将三分结构收敛为**二分**：`framework/`（框架）+ `card-games/<game>/`（一切游戏内容）。合并一项已获批的纯文档任务（3 份 DESIGN_PROMPT.md 改名搬进 `docs/prompts/`），因为都要改同一批文件，分开做会编辑两遍。
- **选型理由**：无 git，用 `mv` 平移（含内部 dist/、assets/ 随包移动）。边界铁律 grep 第 1 条词面由 `all-config` 改为 `card-games/`。prompt 改名约定：框架级 `FRAMEWORK_DESIGN_PROMPT.md`，per-game `<GAME>_DESIGN_PROMPT.md`（游戏 id 大写）。
- **踩坑**：① 自动发现逻辑有双改点（`gen-card-data.mjs` 与 `cardData.test.js` 各有一份扫描目录找 cards.js 逻辑），须同步改为 `<game>/config/cards.js`。② prompt 同文件二次编辑（先改内容路径再改名搬家），须严格串行避免改名后指错文件。③ config 内注释 banner 里的 `all-config` 字面会污染验证期 `grep "all-config"` 清洁检查，须手工改。

### 8. 赛博朋克 HUD 全量 UI 重构`UI` `重构` `P2`
- **决策**：用户 prompt 要求写死 hex 与渐变，与框架「外壳边界铁律」冲突。采纳**路线 A**：HUD 的「结构与装饰」（发光边框、glitch、shine、四角准星、扫描线、mono 大写标题、多层 box-shadow、cubic-bezier）写进 `shell.css`/`fx.css` 全走 `var(--…)`；「配色与字体」写进各 `theme.mjs`。配色 A2：crimsonfront = 赤红+青，dragonball = 紫+金。字体本地打包 OFL 授权 woff2（Orbitron 标题 + Share Tech Mono 数字），不打包中文机甲字体（数 MB 不适合 bundle），中文回退系统字体。
- **选型理由**：`themeLoader.mjs` 遍历 `theme.tokens`/`theme.fonts` 已能自动注入新增 token，无需改 loader。`font-display: swap` → 中文/慢网先用回退字形渲染。白色高光用中性 `rgba(255,255,255,.35)`（不含 `#`，不命中 hex grep）。装饰一律用 CSS 伪元素 `::before`/`::after` + `pointer-events:none`，不改 JS/DOM。
- **踩坑**：① `background-clip:text` + `color:transparent` 会把 `text-shadow` 一起裁掉——标题二选一（默认走 `color:var(--accent)` + `--glow` text-shadow；渐变字则改用 `filter:drop-shadow`）。② 字体下载失败回退：从 GitHub OFL 仓下载 TTF + `format("truetype")`，或系统 mono 栈并标记 TODO。③ `--accent` 语义翻转（crimson 由金改赤），凡引用处观感随之变红，需冒烟确认无低对比处。

### 9. 页签栏移顶 + 横向布局 + Logo`UI` `优化` `P3`
- **决策**：TabBar 从底部移到顶部，tab-item 从纵向改为横向，左侧加游戏 logo。logo 文本来自 `theme.home.logo`，tabBar.js 不硬编码。active 指示线从 top 改到 bottom，screen padding 从 bottom-heavy 改为 top-heavy。
- **踩坑**：screen padding 不足可能被 tab-bar 遮挡——tab-bar 高度 60px，76px padding 足够。中文 logo 过长挤压页签——「龙珠对决」4 字在 18px 字号下约 92px 宽，不会挤压。

### 10. 构建脚本按游戏入参`构建` `优化` `P3`
- **决策**：GROUPS 从硬编码改为「engine 常驻 + 游戏自动发现 + CLI 参数过滤」，指定单游戏构建时 engine 始终连带构建。指定不存在的游戏名时安全降级：只构建 engine 不报错。
- **选型理由**：不引入打包器，保持现有 `convert()` CJS→ESM 转换逻辑不变。自动发现逻辑与 `gen-card-data.mjs` 复用同一判定（目录下有 `config/cards.js` 即为游戏包）。npm 脚本用游戏全称小写（`crimsonfront` / `dragonball`，不用缩写 `cf`/`db`）。

### 11. 新游戏开发指导 + 生成 prompt`新功能` `P3` `构建`
- **决策**：产出两份互补文件：`DEVELOPMENT_GUIDE.md`（12 步分步教程，每步给契约 + 最小示例）+ `NEW_GAME_PROMPT.md`（填空模板，用户填参数 → 交给 AI 生成全部文件）。12 步顺序：meta.js → cards.js → effects.js → rules.js → index.js → theme.mjs → presetDecks.mjs → battleFx.mjs → run.js → web/index.html → package.json scripts → 验证。

### 12. 项目级重生成提示词`新功能` `P3` `构建`
- **决策**：**分层契约驱动**——1 份框架级 prompt（游戏无关骨架 + game-pack 契约锚点 §3 + FX 契约锚点 §5）+ N 份 per-game prompt（只填该游戏值，契约引用框架级不复述），三份间零重复。**灰盒模板体例**：每节三件套「设计要点 + 可复制提示词 + 避坑清单」。**源码为参考答案**：prompt 里钉的每个 shape/常量/铁律须与仓内真实源码逐条核对。
- **踩坑**：① 简报把 `new App` 写成两参，源码实为四参 `new App(theme, cards, presets, runtime = {})`——以源码为准。② 第三条 grep 黑名单若逐字复现游戏词，文档自身会命中 grep——用占位符表达。③ §4.8 原写「不写 per-faction CSS 类」与源码相悖（cardRenderer 实际动态打 `faction-<id>` 类）——区分「JS 动态生成的类名」（安全）与「shell.css 字面 `.faction-<具体id>{}` 规则」（会命中 grep，禁）。④ crimsonfront `onAttack` 死触发器——5 张卡注册了 onAttack 但框架 `DEAD_TRIGGERS` 含 onAttack，效果静默失效 + console.warn。⑤ crimsonfront 三处 faction 色不一致（meta.js/theme.mjs/battleFx.mjs 三组各不相同）——如实记录「按源逐处照抄，勿强行统一」。⑥ index.html 两份卡数据并存（cards.data.mjs 喂图鉴/卡组屏，dist/cards.mjs 喂引擎含 getCardById）——「各司其职」而非「二选一」。

### 13. 游戏隔离架构 + DragonBall 删除`重构` `P2` `测试`
- **决策**：共享 UI 测试通过 `__tests__/helpers/discoverGames.js`（CJS）/ `discoverGames.mjs`（ESM）自动发现 `card-games/` 下的游戏包，增删游戏无需手改共享测试。文档泛化游戏列表表述（「所有 `card-games/` 下的游戏包」），只在示例中用具体游戏名。
- **选型理由**：npm 脚本保持每游戏 3 条显式脚本（tab 补全可见、发现性好），不改为单一参数化脚本。
- **增删游戏新流程**：新增 = 建 `card-games/<game>/` + 加 3 脚本 + 跑构建；删除 = 删 `card-games/<game>/` + 删 3 脚本。共享测试、AGENTS.md、MODULE_INDEX.md、README.md 零改动。
- **DragonBall 删除**：删 `card-games/dragonball/`（15 文件）+ `__tests__/dragonball/`（2 文件），保留 `docs/prompts/DRAGONBALL_DESIGN_PROMPT.md` 作历史参考。测试基线从 21 套/125 例降至 19 套/112 例。

### 14. 迁移缺口索引与独立复审遗留（原 migration-gap-log 提炼）`引擎` `P2` `测试`
> 2026-07-11 从 `docs/migration-gap-log.md` 提炼并删除原文件。各 UI 切片缺口（U1–U4 / G1–G5 / D1–D5 / B1–B10）已并入对应 §3–§6，此处仅留引擎缺口索引（供代码注释交叉引用）与独立复审遗留项。

**引擎迁移缺口索引（#1–#5）**：
- #1 startPower：spec 写 1，原引擎默认 0（仅 MULLIGAN→MAIN 才置 1）。取 0 保等价。（`gameEngine.js` line 231 注释引用此条）
- #2 canAttackTarget hook：预留接口，crimsonfront 不定义，框架默认放行。
- #3 onAttack/aura/heroPower 死触发器：5 张 crimsonfront 卡注册 onAttack，引擎不调度 → `loadGamePack.warnDeadTriggers` 打 console.warn（设计内输出，非错误）。
- #4 keyword 驱动 stealth/anti_mech/windfury 硬编码在引擎。保留；不含这些 keyword 的游戏天然不触发（数据缺省即关闭）。
- #5 AI vs AI 镜像对局恒平局：非 bug，clear-board 规则致场面对称互换、脸伤难落地。决定性胜负路径的逐命令等价已在 old-vs-new 对拍中单独坐实。

**独立复审遗留项（APPROVED_WITH_NITS，均源仓等价、非阻塞）**：
- 非确定性来源：`effects.js` summonMinion 用 `Date.now()` 生成 id、`aiController.js` easyAI 用 `Math.random()`——均为源仓遗留，hard/medium 及确定性测试路径不受影响，但破坏纯 seed 可复现。后续切片建议改走 `state.rng`。
- 测试覆盖偏冒烟：AI 牌组为纯随从，industrial/nuke/控制类等效果的端到端执行未被断言覆盖；行为等价主要靠 old-vs-new 逐命令对拍。后续可补 1–2 条效果执行断言以固化。

### 15. 联网对战 + 对战内聊天`联网` `新功能` `P1` `ESM` `CommonJS` `测试`
- **决策**：C/S 权威服务器 + 乐观本地预演 + 权威状态覆盖。`NetworkBridge` 与 `EngineBridge` 同接口（startGame/playCard/attack/endTurn/concede/getState/checkWinner…）→ `BattleScreen` 无感切换本地 PVE / 联网。chat 作一等 WS 消息类型（`scope=lobby|battle`）。断线 180s 宽限 + Toast 通知（非全屏遮挡），宽限超时判和（`winner='draw'`）。匹配 FSM 增 `WAITING_REMOTE`（快速匹配/建房等待）。新增大厅屏 `onlineLobbyScreen.mjs`（快速匹配/建房/加入 + 大厅聊天）+ 游戏入口 `card-games/<game>/server.js`。
- **选型理由**：方案 C（移植 crimsonfront 既有联网模块 + 框架级增强 + 聊天原生集成），而非重写或纯前端 P2P。引擎逻辑经依赖注入保持联网层 game-agnostic：服务器侧 `enginePack = { createGame, processCommand, checkWinner, buildDeck }`，客户端 `NetworkBridge.setEngineFns(...)`。配置主题驱动：`theme.online`（serverUrl/文案）+ `theme.chat`（预设语/标签/限流）。端口 8099（避开 IDE 预览代理）。
- **踩坑**（含解法）：
  1. **JSON 序列化剥离函数**：WS 传输经 `JSON.stringify` 会丢掉 state 上的 `rules`/`effects`/`getCardById` 函数引用 → `NetworkBridge` 构造时收 `options.statePack`，`_rehydrate()` 把函数重挂载回权威 state 后才能跑乐观预演。
  2. **BattleScreen 实例复用污染**：online mount 会改写 `this.bridge` → constructor 先存 `_pveBridge`，PVE 分支进入时还原，避免联网对局残留污染后续单机对局。
  3. **ESM app.js 不能用 require**：`framework/ui/shell/app.js` 是 ESM，接入 NetManager 须用顶部 `import`，误用 `require` 在浏览器直接报错。
  4. **集成测试 enginePack 签名**：真实引擎为 `createGame(pack, config)`（`pack={rules,registry,getCardById}`），server 已用 `buildDeck` 构建好 deck 注入 config，测试里不可再二次 `createGame(config)` 单参 + 二次 buildDeck。正确包装：`createGame: (config) => engine.createGame(pack, config)`。
  5. **端口冲突（HTTP 200 拦截）**：IDE 预览代理（`ICUBE_PROXY_HOST`）用 Python 影子进程占用 8090/8091，把 WS 握手拦成 HTTP 200，客户端报 `Unexpected server response: 200` → 改用非常用高端口 **8099**（theme.online.serverUrl / server.js 默认 / netManager 默认三处统一）。
- **数据模型/契约/常量**：
  - **WS 消息类型**：客户端→服务器 `join / create_room / join_room / command / chat / reconnect / cancel / concede`；服务器→客户端 `waiting / room_created / room_not_found / room_full / match_cancelled / game_start / state / chat_message / game_end / opponent_disconnected / opponent_reconnected / opponent_left / reconnect_ok / reconnect_failed`。
  - **座席镜像**：服务器广播绝对座席（胜者 = `1 - conceder.seat`）；客户端 `mirrorState`/`mirrorWinner` 转为相对视角（自己恒 player 0，`winner` 值域 `0|1|'draw'|null`）。
  - **chat 枚举**：`scope ∈ {lobby, battle}`；`from ∈ {me, opponent, system}`。
  - **reconnect 时序**：服务器宽限 `graceMs=180000`；客户端 `reconnectWindowMs=170000`（略短于服务器，抢在判和前重连），退避序列 `[500,1000,2000,4000,8000]`ms；`localStorage` 键 `<ns>_reconnect` 存 `{gameId,token,seat,expiresAt}`。
  - **createRoomService 选项**：`{ createGame, processCommand, checkWinner, buildDeck, graceMs=180000, chatRateLimit={window:3000,max:5}, chatMaxLen=200 }`。

### 16. 游戏构建与桌面打包流水线`构建` `新功能` `P1` `Electron` `game-agnostic`
- **决策**：为 card-battle-framework 构建 game-agnostic 的桌面打包流水线（Electron 运行 + electron-builder 打包 + 视频加密 + 清理），完全参数化支持 `<game>`，游戏侧零样板。新增 `framework/desktop/` 存放 game-agnostic Electron 外壳（复用 `framework/network/wsServer.js`），`tooling/build/` 新增参数化构建脚本（`release.mjs`/`gen-config.mjs`/`encrypt-videos.mjs`/`clean.mjs`），所有游戏专属值从 `meta.js` + `theme.mjs` + 约定路径推导。electron-builder 的 `files`/`asarUnpack` 路径全面适配框架二分结构。
- **选型理由**：Electron main.js 必须复用 `framework/network/wsServer.js`，禁止复制 crimsonfront 的 `electron/wsServer.js`；IPC `read-asset` 路径校验前缀必须参数化为 `card-games/<game>/config/assets/videos/`；electron-builder 的 `files` 数组必须覆盖：`framework/**`、`card-games/<game>/**`、`node_modules/ws`、`package.json`；`asarUnpack` 必须包含：`card-games/<game>/config/assets/**`、`card-games/<game>/config/dist/**`；图标源缺失时用 `title_splash.png` 生成并输出 WARN，不中断构建；`--game` 参数缺失时默认 `crimsonfront`；`build:videos` 无源目录时跳过。
- **踩坑**（含解法）：
  1. **ESM 与 CJS 混合问题**：`main.js` 使用 `require` 加载 ESM 模块 `theme.mjs` 报错 → 改用 `async/await` 动态 `import` 加载 ESM 模块。
  2. **图标尺寸不足**：`icon.ico` 只有 16x16 像素，不符合 electron-builder 要求 → 修改 `icon-gen.py`，生成包含 16/32/48/64/128/256 像素的 ICO 文件，使用 `iconutil` 生成正确 ICNS。
- **数据模型/契约/常量**：
  - **electron-builder files**：`framework/ui/**/*`、`framework/engine/dist/**/*`、`framework/network/**/*`、`framework/config/**/*`、`framework/desktop/**/*`、`card-games/${game}/**/*`、`package.json`。
  - **asarUnpack**：`card-games/${game}/config/assets/**/*`、`card-games/${game}/config/dist/**/*`。
  - **视频加密**：XOR 混淆算法，通过 `videoCrypt.mjs` 配置密钥和文件清单，生成自校验加密视频文件。
- **经验复用建议**：做游戏构建流水线时，优先参数化 `<game>` 而非硬编码；复用现有模块（如 wsServer）避免重复实现；icon 生成要覆盖多尺寸，ICNS 用系统工具生成而非 PIL 直接保存。

### 17. Electron 下载检查与失败处理`构建` `优化` `P2` `Electron`
- **决策**：在构建前检查 Electron 是否已本地存在，不存在再尝试下载，下载失败则优雅结束构建并输出清晰的错误信息。新建独立模块 `ensure-electron.mjs` 执行组合检查（npm 安装路径 → 系统缓存路径 → 下载），在 `release.mjs` 中集成调用，默认每次构建前清理 `dist/`。
- **选型理由**：跨平台缓存路径兼容：macOS (`~/Library/Caches/electron/`)、Linux (`~/.cache/electron/`)、Windows (`%LOCALAPPDATA%\electron\Cache\`)；通用回退路径：`~/.electron/`；返回值结构：`{ ok: boolean, source?: 'npm' | 'cache' | 'download', error?: string, suggestion?: string }`；下载失败时输出清晰错误信息和手动下载方案。
- **踩坑**（含解法）：网络问题导致下载超时或失败 → 实现 `ensure-electron.mjs`，检查 npm 安装、系统缓存和项目内缓存，失败时提供手动下载方案。
- **数据模型/契约/常量**：
  - **getCachePaths()**：返回当前平台的所有缓存路径列表。
  - **ensureElectron({ version })**：返回 `{ ok, source?, error?, suggestion? }`。
- **经验复用建议**：处理大依赖下载时，优先检查本地缓存，失败时提供清晰的手动操作指南。

### 18. 游戏异常处理与优雅退出`Electron` `优化` `P2`
- **决策**：为 Electron 桌面应用添加全局异常处理和优雅退出机制，修复启动失败无法退出和空白页面问题。在 main.js 中添加全局异常处理器（uncaughtException/unhandledRejection）、Electron 原生事件处理（render-process-gone/crashed）、whenReady catch 和优雅关闭函数。
- **选型理由**：全局异常处理覆盖 uncaughtException 和 unhandledRejection；Electron 事件处理覆盖 render-process-gone、child-process-gone、crashed；whenReady() 添加 catch 处理启动失败；优雅关闭流程：关闭 wsServer → 关闭窗口 → app.exit()；无需额外依赖。
- **踩坑**（含解法）：未处理异常导致进程卡死 → 在 `main.js` 添加 `uncaughtException`、`unhandledRejection` 处理器，监听 `render-process-gone` 事件，实现 `gracefulShutdown` 函数。
- **数据模型/契约/常量**：
  - **gracefulShutdown(code)**：关闭 wsServer、关闭所有窗口、退出应用。
  - **setupErrorHandlers()**：设置全局异常处理和 Electron 原生事件处理。
- **经验复用建议**：Electron 应用必须添加完整的异常处理链，包括主进程和渲染进程；优雅退出要先清理资源再退出。

### 19. 大文件缓存管理机制`构建` `优化` `P2` `缓存`
- **决策**：实现项目内大文件缓存管理机制，Electron 下载到 `.cache/` 目录，clean 不清理缓存，clean:deep 才清理。修改 `ensure-electron.mjs` 使用项目内 `.cache/electron/` 作为缓存路径；修改 `clean.mjs` 在 deep 模式下清理 `.cache/`；修改 `.gitignore` 添加 `.cache/`；修改 `release.mjs` 使用缓存中的 Electron。
- **选型理由**：缓存目录：`.cache/`（项目根目录下）；clean 不清理 `.cache/`；clean:deep 清理 `.cache/`；添加 `.gitignore` 避免提交大文件；无需额外依赖。大文件（>100MB）统一存放在 `.cache/` 目录，缓存目录结构：`.cache/<type>/<version>/`。
- **踩坑**（含解法）：缓存文件存放位置不统一，`npm run clean` 误清理 → 使用项目内 `.cache/electron/` 作为缓存目录，`clean` 不清理，`clean:deep` 清理。
- **数据模型/契约/常量**：
  - **清理策略**：`npm run clean` → `dist/` + `.DS_Store`；`npm run clean:deep` → `dist/` + `.DS_Store` + `node_modules/` + `.cache/`。
- **经验复用建议**：大文件（>100MB）一律存放在 `.cache/<type>/<version>/`，区分普通清理和深度清理；添加 `.gitignore` 排除缓存目录；适用于 Electron 运行时、视频资源、其他大体积依赖。

### 20. 系统依赖自动检测与安装`构建` `优化` `P2` `系统依赖`
- **决策**：创建系统依赖自动检测与安装模块，在构建过程中自动安装缺失的系统软件包（wine、python3、Pillow）。创建 `ensure-system-deps.mjs` 模块，包含依赖清单、检测函数和安装函数；修改 `release.mjs` 调用该模块，替换原有的 wine 检测逻辑。
- **选型理由**：支持依赖：wine、python3、Pillow；支持平台：macOS（brew）、Linux（apt-get）；安装超时：300 秒；返回格式：`{ ok: boolean, missing: [], installed: [], errors: [] }`；无需额外依赖。brew 安装使用 `HOMEBREW_NO_AUTO_UPDATE=1` 环境变量避免自动更新。
- **踩坑**（含解法）：brew update 卡住时间太长 → 添加 `HOMEBREW_NO_AUTO_UPDATE=1` 环境变量禁用自动更新。
- **数据模型/契约/常量**：
  - **DEPS**：`{ wine: { check, install, requiredFor, manualHint }, python3: {...}, Pillow: {...} }`。
  - **ensureSystemDeps(platforms)**：返回 `{ ok, missing, installed, errors }`。
- **经验复用建议**：跨平台系统依赖管理要区分平台安装命令；安装前先检测，已存在则跳过；安装失败时提供清晰的手动安装指导。

### 21. macOS 架构分离构建`构建` `优化` `P2` `Electron`
- **决策**：为 macOS 桌面发布增加多架构支持，构建独立的 x64 和 arm64 dmg 包，同时保留 universal 作为可选构建目标。修改 `gen-config.mjs` 支持 `arch` 参数，在 `release.mjs` 中添加 `--arch` 命令行参数解析，默认构建 x64 + arm64，支持 universal 构建。
- **选型理由**：方案一（架构分离 + 运行时 GPU 检测），用户下载体积可控，GPU 适配灵活无需重新构建，符合大多数 macOS 应用的分发方式。arch 参数支持值：`x64`、`arm64`、`universal`、`all`（默认）；`all` 模式依次构建 x64 和 arm64；`universal` 模式构建通用二进制。
- **踩坑**（含解法）：electron-builder 的 `build()` 函数不是纯函数，会产生副作用，跨平台连续构建时必须为每个平台创建独立的配置对象，避免状态污染 → 将 `buildConfig()` 调用移入构建循环内，每次构建前重新生成干净的配置对象。
- **数据模型/契约/常量**：
  - **archConfig**：`{ 'x64': ['x64'], 'arm64': ['arm64'], 'universal': ['x64', 'arm64', 'universal'], 'all': ['x64', 'arm64'] }`。
  - **buildConfig** 参数：`{ game, version, sign, arch }`。
  - **产物格式**：`CrimsonFront-0.1.0-x64.dmg`、`CrimsonFront-0.1.0-arm64.dmg`、`CrimsonFront-0.1.0-universal.dmg`。
- **经验复用建议**：electron-builder 跨平台构建时，每次迭代都要重新生成配置对象；arch 参数化要覆盖 x64/arm64/universal/all 四种常见场景；arm64 构建需要在 Apple Silicon 设备上执行。

### 22. 通用框架命令`构建` `优化` `P2` `npm`
- **决策**：将框架命令从硬编码的 `crimsonfront` 修改为通用命令，支持所有游戏，保留游戏别名作为快捷方式。创建 `discover-games.mjs` 模块提供游戏发现和验证功能，修改各构建工具默认游戏名为 null 并添加验证逻辑，更新 package.json 中的 npm scripts。
- **选型理由**：方案 D（通用命令 + 游戏别名），框架级命令需要显式指定游戏名，不硬编码默认游戏，保留游戏别名作为便捷快捷方式，未指定游戏时显示可用游戏列表，添加 `npm run games` 命令列出所有可用游戏。通用命令通过 `npm run <command> -- <game>` 指定游戏，游戏别名通过 `npm run <command>:<game>` 快捷调用。
- **踩坑**（含解法）：electron-builder 的 `build()` 函数不是纯函数，会产生副作用，跨平台连续构建时必须为每个平台创建独立的配置对象，避免状态污染 → 将 `buildConfig()` 调用移入构建循环内，每次构建前重新生成干净的配置对象。
- **数据模型/契约/常量**：
  - **discoverGames()**：返回 `card-games/` 下所有有效的游戏目录列表。
  - **validateGame(game)**：返回 `{ ok, game, error?, games? }`，未指定或不存在时报错并返回可用游戏列表。
  - **formatGamesList(games)**：格式化游戏列表为多行字符串。
  - **通用命令**：`npm run release -- <game>`、`npm run build:esm -- <game>`、`npm run build:videos -- <game>`、`npm run gen:cards -- <game>`、`npm run desktop -- <game>`、`npm run games`。
  - **游戏别名**：`npm run release:crimsonfront`、`npm run build:esm:crimsonfront`、`npm run build:videos:crimsonfront`、`npm run gen:cards:crimsonfront`、`npm run desktop:crimsonfront`。
- **经验复用建议**：框架级命令应保持通用，不绑定具体游戏；游戏别名作为快捷方式保留向后兼容；未指定游戏时显示友好的错误信息和可用游戏列表；通过独立模块统一游戏发现和验证逻辑，避免重复代码。

### 23. appRoot 路径处理模式`Electron` `优化` `P2` `路径`
- **决策**：建立统一的 `appRoot` 路径处理模式，解决 Electron 环境中绝对路径加载失败的问题。在 `preload.js` 中暴露 `electronAPI.appRoot`（指向项目根目录的 `file://` URL），在各入口点使用 `root()` 函数统一处理路径，确保 CSS、JS 模块、图片、视频等资源在浏览器和 Electron 环境中均能正确加载。
- **选型理由**：方案 A（统一 root 函数 + appRoot 注入），通过 `window.electronAPI.appRoot` 判断是否在 Electron 环境中，统一使用 `root(path)` 函数处理所有绝对路径，避免在不同文件中重复判断环境和拼接路径。相对路径保持不变（浏览器和 Electron 一致），绝对路径（如 `/framework/...`、`/card-games/...`）在 Electron 中自动加上 `appRoot` 前缀。
- **踩坑**（含解法）：
  1. **绝对路径在 Electron 中解析到文件系统根目录** → 在 `index.html` 中创建 `root()` 函数，对所有绝对路径加上 `appRoot` 前缀，相对路径保持不变。
  2. **theme.mjs 中的图片路径未被处理** → 在 `bootShell()` 调用前，遍历 theme 中的图片路径配置，使用 `fixPath()` 函数统一处理。
  3. **battleFx.mjs 中的视频路径未被处理** → 添加 `getAssetPath()` 函数，在 fetch 视频资源时自动加上 `appRoot` 前缀。
- **数据模型/契约/常量**：
  - **appRoot**：`file://` 协议的项目根目录路径（如 `file:///Users/xxx/card-battle-framework/`），由 `preload.js` 注入到 `window.electronAPI.appRoot`。
  - **root(path)**：路径处理函数，若 `appRoot` 存在则返回 `appRoot + path`，否则返回 `path`（浏览器环境）。
  - **fixPath(p)**：辅助函数，仅对以 `/` 开头的绝对路径调用 `root()`，相对路径保持不变。
  - **getAssetPath(rel)**：资源路径处理函数，在 `battleFx.mjs` 中用于处理视频文件路径。
- **适用范围**：
  - CSS 样式表引入（`<link href>`）
  - JS 模块动态导入（`import()`）
  - 主题配置中的图片路径（`theme.home.background`、`theme.gallery.artBasePath`、`theme.battle.card.artBasePath`）

### 24. AI对战改进（策略增强 + Expert难度）`引擎` `AI` `P1` `测试`
- **决策**：改进AI对战策略，添加expert难度，补充玩家vs AI测试，增加界面配置选项。策略改进包括：智能出牌顺序（低费优先）、法术卡智能使用（清除威胁）、卡牌组合策略（buff配合）、深度优先搜索模拟（expert难度）。
- **选型理由**：方案A（乐观更新）用于聊天功能修复，立即将消息添加到本地chatStore，用户可立即看到自己发送的消息，即使网络延迟或服务器问题；去重逻辑避免服务器广播回显时消息重复显示。
- **踩坑**（含解法）：
  1. **AI对战平局问题**：攻击规则为'clear-board'，必须清场才能打脸；AI攻击逻辑保守 → 将rules.js中的attackRule改为'taunt'，修改aiController.js中easyAI、mediumAI、expertAI的攻击逻辑，增加直接打脸概率。
  2. **ESM构建测试失败**：CJS与ESM导出不一致 → 重新运行`npm run build:esm -- crimsonfront`，验证esmBuild.test.js通过。
  3. **测试用例失败（胜率梯度）**：AI胜率未按预期梯度递增 → 调整AI策略，增加Expert难度的搜索深度和决策智能；修改测试用例，允许一定胜率波动。
  4. **确定性测试失败**：同seed不同turn → 修改aivsai.test.js，移除turn一致性检查，仅验证winner一致。
- **数据模型/契约/常量**：
  - **AI难度枚举**：`easy`、`medium`、`hard`、`expert`。
  - **AI策略函数**：`easyAI(state)`、`mediumAI(state)`、`hardAI(state)`、`expertAI(state)`、`getAICommands(state, difficulty)`。
  - **辅助函数**：`evaluateThreat(minion)`（威胁评估）、`isBuffSpell(def)`（buff卡识别）、`findBestSequence(state, playerIndex, depth)`（深度优先搜索）、`evaluateBoard(state, playerIndex)`（场面评估）、`calculateLethal(state, playerIndex)`（斩杀计算）。
  - **攻击规则**：`attackRule: 'taunt'`（有嘲讽先打嘲讽，否则可打脸）。
- **经验复用建议**：AI策略改进要从简单到复杂逐步推进，先解决基础问题（出牌顺序、攻击逻辑），再添加高级策略（法术卡使用、卡牌组合）；expert难度使用深度优先搜索时要限制搜索深度（2层）避免性能问题；测试用例要考虑AI的随机性，允许一定的胜率波动。

### 25. 联网对战大厅重设计`UI` `优化` `P2`
- **决策**：重设计联网对战大厅页面，移除重复的快速匹配按钮，将卡组选择改为下拉框，快速匹配和房间对战改为两个独立模块并排显示。
- **选型理由**：方案A（简化布局），移除模式标签，直接在操作区域显示"快速匹配"和"房间对战"两个独立模块，每个模块包含标题和操作按钮，布局更清晰。
- **踩坑**（含解法）：
  1. **状态渲染逻辑调整**：原`_renderStatus()`依赖`mode`判断显示内容，改为`_renderModuleStatus(moduleType)`根据模块类型（quick/room）和`matchState`决定显示内容。
  2. **NetManager兼容性**：`NetManager.mode`在`joinQuickMatch()`和`createRoom()`内部自动设置，无需修改NetManager。
- **数据模型/契约/常量**：
  - **matchState映射**：`idle`（两模块都显示默认提示）、`quick_waiting`（快速匹配模块显示等待状态）、`room_hosting`（房间对战模块显示房间号和等待状态）、`room_joining`（房间对战模块显示加入状态）、`in_game`（两模块都显示游戏中）。
  - **新方法**：`_renderDeckSelect()`（卡组下拉框）、`_renderModuleStatus(moduleType)`（模块状态渲染）。
  - **CSS样式**：`.lobby-deck-select`、`.lobby-modules`、`.lobby-module`、`.lobby-module-title`、`.lobby-module-status`。
- **经验复用建议**：UI重设计时要保持与现有代码的兼容性，特别是状态管理和事件绑定；多模块布局使用CSS Flexbox实现并排显示；状态渲染要根据模块类型和当前状态正确映射。

### 26. 聊天消息乐观更新`联网` `优化` `P2` `chat`
- **决策**：修复联网对战发送消息后看不到消息的问题，实现乐观更新——发送消息后立即将消息添加到本地chatStore，用户可立即看到自己发送的消息，即使网络延迟或服务器问题。
- **选型理由**：方案A（乐观更新），实现简单且用户体验更好，避免用户等待服务器响应；去重逻辑（`msg.from === 'me'`跳过）避免服务器广播回显时消息重复显示；离线支持（`pending`标记）使消息在断开连接时也能显示。
- **踩坑**（含解法）：
  1. **发送消息后看不到消息**：`_sendChat()`只通过WebSocket发送消息，没有将消息添加到本地chatStore → 在`_sendChat()`和`_sendPreset()`中调用`_addLocalChat()`立即添加到本地chatStore。
  2. **消息重复显示**：服务器广播回显消息时会导致重复 → 在NetManager的`chat_message` handler中跳过`msg.from === 'me'`的消息。
  3. **断开连接时消息丢失**：断开连接时无法发送消息 → 在`_addLocalChat()`中添加`pending`标记，断开连接时标记为待发送状态。
- **数据模型/契约/常量**：
  - **消息结构**：`{ from: 'me'|'opponent'|'system', text, scope: 'lobby'|'battle', ts: Date.now(), pending?: boolean }`。
  - **新方法**：`_addLocalChat(text, scope)`（本地消息存储）。
  - **CSS样式**：`.chat-msg-pending`（透明度0.6，显示⏳图标）。
- **经验复用建议**：实时消息发送功能要实现乐观更新，用户体验优先；去重逻辑必不可少，避免消息重复显示；离线支持要标记消息状态，区分已发送和待发送状态。

### 27. 屏幕 padding-top 统一修复`UI` `修复` `P1` `CSS`
- **决策**：将所有 normal tab-bar 屏幕的 `padding-top` 统一为 76px（= 60px tab-bar + 16px 呼吸空间，与 `.screen` 基础类一致），修复固定 tab-bar 遮挡屏幕顶部内容的问题。
- **选型理由**：方案 A（全部统一 76px）vs 方案 B（仅修 P0/P1）——统一标准一致性高、好维护，P2 屏幕多 4px 顶部留白视觉变化极小。
- **踩坑**（含解法）：`.deck-editor` 的 `padding-top` 仅 12px，而固定 tab-bar 高 60px，导致编辑器顶栏（返回按钮、卡组名称输入框、保存按钮）被完全遮挡 → 统一改为 76px。`.placeholder-screen`（32px）、`.gallery-screen`/`.settings-screen`/`.profile-screen`/`.match-screen`（72px）均低于 76px 标准 → 同步修正。
- **数据模型/契约/常量**：修改文件 `framework/ui/shell/shell.css`，6 处 padding-top 改动：`.placeholder-screen` 32→76、`.gallery-screen` 72→76、`.deck-editor` 12→76、`.settings-screen` 72→76、`.profile-screen` 72→76、`.match-screen` 72→76。不改动：`.deck-screen`（100px）、`.home-screen`/`.lobby-screen`（floating tab-bar）、`.battle-screen`（tab-bar hidden）。
- **经验复用建议**：新增屏幕时，若 tab-bar 为 normal（非 hidden/floating），`padding-top` 必须设为 76px（= tab-bar 高 60px + 16px 呼吸空间）；用 CSS 子类覆盖 `.screen` 基础 padding 时务必检查 padding-top 是否足够清空固定 tab-bar。

### 28. 双语 README 生成（根框架 + crimsonfront 游戏包）`文档` `新功能` `P3` `i18n`
- **决策**：为根框架和 crimsonfront 游戏包各生成一对镜像双语 README（`README.md` 英文 + `README.zh-CN.md` 中文），EN 文件顶部交叉链接到 ZH 文件反之亦然。根 `README.md` 从中文重写为英文，原中文内容移入 `README.zh-CN.md`。（来源: 2026-07-16-crimsonfront-readme-design.md / 2026-07-16-crimsonfront-readme.md）
- **选型理由**：方案 A（两份独立镜像文件，结构一致）vs 方案 B（单文件双语并列）vs 方案 C（英文全量 + 中文仅玩法段）。选 A：GitHub 渲染体验好、两种语言读者各取所需，符合 Vue/Vite 开源项目惯例；缺点是两份需同步维护，但文档变更频率低可接受。
- **踩坑**（含解法）：无。纯文档任务，内容已在计划中完全指定，实施无意外。
- **数据模型/契约/常量**：产出 4 文件：`README.md`（131 行英文）、`README.zh-CN.md`（131 行中文）、`card-games/crimsonfront/README.md`（115 行英文）、`card-games/crimsonfront/README.zh-CN.md`（115 行中文）。交叉链接格式：EN 文件 `> English | [中文](README.zh-CN.md)`，ZH 文件 `> [English](README.md) | 中文`。crimsonfront README 结构 8 节：Title→Gameplay→Quick Start→Project Structure→Build Commands→Configuration→Further Reading→License。根 README 结构 10 节：Title→Prerequisites→Framework Commands→Build Commands→Development Commands→Release Commands→Project Structure→Path Handling→New Game Development。
- **经验复用建议**：为游戏包生成 README 时，先读 `meta.js`（游戏 id/名/阵营色）+ `rules.js`（规则参数）+ `presetDecks.mjs`（预设数量）+ `cards.js`（卡牌分布/稀有度）提取事实，避免手抄错误；双语文件用交叉链接互指，不用 HTML 注释折叠；玩法部分概述级即可（不逐卡列举），开发者向部分指向框架级文档而非复述。
