# 功能模块索引（MODULE_INDEX）

> 二分结构：`framework/`（游戏无关：引擎 + 配置装载 + UI 外壳）· `card-games/<game>/`（单款游戏的一切：`config/` 每游戏差异 + `run.js`/`web/` 入口）。改哪层就去哪层；跨环境（CommonJS 引擎 / ESM 外壳 / 构建脚本）被迫分置的文件在此串联。
>
> **维护**：模块结构变更（新增/移动/删除模块，或改动职责·入口·依赖·测试位置），以及 `docs/PROJECT_EXPERIENCES.md` 归档时，须同步更新本文件。

## framework/ — 游戏无关内核
| 模块 | 职责 | 目录 | 关键入口 / 核心函数 | 依赖模块 | 测试位置 |
|------|------|------|--------------------|----------|----------|
| engine | 纯数据层参数化引擎（规则/状态机/AI/随机/效果注册表） | `framework/engine/` | gameEngine(createGame/processCommand/handleAttack/handleMulligan/handlePlayCard/handleEndTurn/processDeaths/checkWinner/getLegalCommands/computeAttackTargets/cloneState)、aiController(getAICommands/evaluateBoard/calculateLethal/easyAI/mediumAI/hardAI/expertAI/evaluateThreat/isBuffSpell/findBestSequence)、effects(EffectRegistry 类)、rng(SeededRNG) | 仅 `./rng`（gameEngine 顶层）+ runAITurn 内惰性 `./aiController` | `__tests__/framework/{rng,effects}.test.js`、`__tests__/<game>/{engine,aivsai,effects-smoke,playerVsAI}.test.js` |
| config | 游戏包结构校验 + 动态装载 | `framework/config/` | schema(validateGamePack + flags/hooks 白名单 VALID_HOOK_NAMES)、loadGamePack(动态 require `card-games/<game>/config` + registerAllEffects + warnDeadTriggers) | engine(effects) | `__tests__/framework/{schema,loadGamePack,rules}.test.js` |
| ui/shell | 游戏无关 UI 外壳（路由/主题装载/页签/存储/卡组规则/卡面渲染/引擎门面/屏幕） | `framework/ui/shell/` | boot(bootShell(theme,cards,presets,runtime))、app(App/navigate/HIDE_TABBAR_ROUTES；NetManager 单例 + onlineLobby 路由 + onGameStart 回调 + statePack 构建)、themeLoader.mjs(applyTheme)、tabBar、cardRenderer.mjs、deckRules.mjs、engineBridge.mjs(EngineBridge：startGame/playCard/attack/endTurn/concede/runAITurn/getAICommands/getState/getLegalCommands/checkWinner)、shell.css | 引擎逻辑经 `runtime`（dist ESM）注入；游戏数据由 theme/cards/presets 注入；**禁止** import 游戏配置（`card-games/`） | `__tests__/ui/{themeLoader,cardRenderer,deckRules}.test.js`、`__tests__/ui/engineBridge.test.mjs` |
| ui/shell/fx | 游戏无关 FX 原语 + 默认 presenter（每游戏 presenter 走注入） | `framework/ui/shell/fx/` | particleEngine.mjs(beam/aoe/heal/damageNumber/screenShakeTier)、soundFX.mjs(WebAudio)、attackAnimator.mjs(playAttackAnimation)、videoOverlay.mjs(全屏视频层)、resolutionFacts.mjs(computeResolutionFacts→{damages,heals,deaths,summons,controlSwitched,buffs,draws})、defaultFxPresenter.mjs(createDefaultFxPresenter)、fx.css | ui/shell（不 import 游戏配置、无 hex、无游戏专属串） | `__tests__/ui/resolutionFacts.test.mjs`、`__tests__/ui/videoDecrypt.test.mjs` |
| ui/shell/screens | 六页签屏幕（全部真实：home/gallery/deck/settings/profile/match + 对战屏 battle） | `framework/ui/shell/screens/` | homeScreen.js、galleryScreen.mjs、deckScreen.mjs、settingsScreen.mjs、profileScreen.mjs、matchScreen.mjs(选卡组/对手/难度/先手→navigate('battle'))、battleScreen.mjs(PVE 交互 FSM + FX 演出 + 胜负弹窗；online 模式经 netBridge 替换 pveBridge + 战斗内聊天面板)、onlineLobbyScreen.mjs(快速匹配/建房/加入 + 大厅聊天 + 卡组下拉框 + 双模块布局)、placeholderScreen.js(仅未落地路由) | ui/shell(app/cardRenderer/deckRules/stores/engineBridge/fx)、theme + createBattleFx 工厂注入 | `__tests__/ui/galleryScreen.test.js`（纯 helper）；屏幕类无 jsdom→靠各游戏浏览器冒烟 |
| ui/shell/stores | 通用 localStorage 存储工厂（命名空间隔离） | `framework/ui/shell/stores/` | deckStore.mjs、settingsStore.mjs(turnTimeout/aiDelay 等)、profileStore.mjs、recordStore.mjs(createRecordStore+addRecord+computeStats；对战屏经 `addRecord` 写入战绩) | 无 | `__tests__/ui/stores.test.js` |
| network | C/S 权威联网对战 + 大厅/战斗内聊天 + 断线重连（game-agnostic，引擎经注入） | `framework/network/` | stateMirror.mjs(mirrorState/mirrorWinner/rehydrateRng)、chatStore.mjs(createChatStore)、wsClient.mjs(WSClient)、wsServer.js(createRoomService/startWSServer，CJS)、netManager.mjs(NetManager)、networkBridge.mjs(NetworkBridge：与 EngineBridge 同接口) | 引擎逻辑经 enginePack 注入（wsServer）/ setEngineFns（networkBridge）；**禁止** import 游戏配置（`card-games/`） | `__tests__/network/*`（7 套件：stateMirror / chatStore / wsClient / wsServer / networkBridge / netManager / integration） |
| desktop | Electron 桌面运行时（参数化游戏加载 + 内嵌 WS 服务器 + 安全桥接 + 图标生成 + 全局异常处理 + 优雅退出 + appRoot 路径注入） | `framework/desktop/` | main.js(解析 `--game` 参数加载配置 + 启动内嵌 wsServer + 创建窗口 + gracefulShutdown + uncaughtException/unhandledRejection 处理 + render-process-gone/crashed 监听)、preload.js(暴露 electronAPI：platform/isElectron/readAsset/appRoot)、icon-gen.py(从 PNG 生成 ICO/ICNS/PNG 多平台图标)、icons/(生成的图标产物) | network(wsServer)、config(loadGamePack) | 桌面模式冒烟测试 |

## card-games/&lt;game&gt;/config/ — 每游戏差异配置包
| 模块 | 职责 | 目录 | 关键入口 / 核心函数 | 依赖 | 测试位置 |
|------|------|------|--------------------|------|----------|
| cards | 卡牌数据定义（CJS） | `card-games/<game>/config/cards.js` | allCards、getCardById、buildDeckFromCardIds、validateDeck | rng | 经 engine 集成测试覆盖 |
| cards.data | 卡池 ESM 镜像（浏览器 import 目标，由 gen:cards 生成） | `card-games/<game>/config/cards.data.mjs` | `export default [...]`（勿手改） | cards(源) | `__tests__/ui/cardData.test.js`（一致性锁死） |
| effects | 卡牌效果实现（CJS，注册到 EffectRegistry） | `card-games/<game>/config/effects.js` | registerAllEffects(registry) | engine(effects) | `__tests__/<game>/effects-smoke.test.js` |
| rules | 规则差异声明（flags + hooks，CJS） | `card-games/<game>/config/rules.js` | `{flags, hooks}` | 无 | `__tests__/framework/rules.test.js` |
| meta | 游戏元信息（id/title/version 等，CJS） | `card-games/<game>/config/meta.js` | `module.exports = {...}` | 无 | 经 loadGamePack 测试覆盖 |
| index | 游戏包聚合入口（CJS） | `card-games/<game>/config/index.js` | 聚合 cards/effects/rules/meta 供 loadGamePack | 上述四者 | 经 loadGamePack 测试覆盖 |
| theme | UI 主题描述符（ESM，外壳唯一游戏差异源） | `card-games/<game>/config/theme.mjs` | `export default {meta,tokens,fonts,factions,tabs,home,gallery,deck,settings,profile,match,battle,online,chat}`（battle 含 labels/card.artBasePath；online 含 serverUrl + lobby/disconnect 文案；chat 含 presets/labels/rateLimit/maxLen） | 无 | 经 themeLoader/galleryScreen 测试间接覆盖 |
| presetDecks | 预设卡组（ESM，boot 第三参注入） | `card-games/<game>/config/presetDecks.mjs` | `export default [{id,name,shortName,cardIds}]` | 无 | `__tests__/ui/presetData.test.js` |
| battleFx | 每游戏战斗 FX presenter（ESM，允许 hex/卡 id）；对战屏经 runtime 注入的工厂 | `card-games/<game>/config/battleFx.mjs` | `export function createBattleFx(services)` → `{playAttack,playSpell,sfxFor}`（可含加密视频 loadBlobUrl + `battleFx.css`） | ui/shell/fx（原语）；可读 `assets/videos/*.bin` | `__tests__/<game>/` + `__tests__/ui/`（如 videoDecrypt）；presenter 靠浏览器冒烟 |
| videoCrypt | 视频加密配置（密钥 + 文件清单） | `card-games/<game>/config/videoCrypt.mjs` | `export default {key: Buffer, files: [{src, dst, offset}]}` | 无 | `__tests__/tooling/videoCrypt.test.mjs`（加密逻辑测试） |
| dist | 引擎逻辑的浏览器 ESM 产物（由 build:esm 正则转换生成，勿手改） | `card-games/<game>/config/dist/*.mjs` | cards.mjs(getCardById 等)、effects.mjs(registerAllEffects)、rules.mjs、meta.mjs → index.html 组 `runtime` 喂 EngineBridge | cards/effects/rules/meta（CJS 源） | `__tests__/ui/esmBuild.test.mjs`（产物一致性守门） |
| assets | 每游戏静态资源（splash 背景图 / crimson 加密视频 `videos/*.bin`） | `card-games/<game>/config/assets/` | title_splash.png（crimson）、videos/*.bin（crimson 加密法术视频） | 无 | — |

## card-games/&lt;game&gt;/ — 每游戏入口
| 模块 | 职责 | 目录 | 关键入口 | 依赖 | 测试位置 |
|------|------|------|----------|------|----------|
| run | CLI 起局冒烟（CJS） | `card-games/<game>/run.js` | 加载游戏包 + createGame + AI 对战跑到分胜负 | config(loadGamePack)、engine | CLI 冒烟（exit=0） |
| server | 联网对战 WS 服务器入口（CJS，可选） | `card-games/<game>/server.js` | loadGamePack 组 enginePack → `startWSServer(port, enginePack)`（`node card-games/<game>/server.js [port]`，默认 8099） | config(loadGamePack)、engine、framework/network(wsServer) | 真机 e2e 冒烟；逻辑经 `__tests__/network/integration.test.js` 覆盖 |
| web | 浏览器入口（唯一「游戏 × 外壳」耦合点） | `card-games/<game>/web/index.html` | import theme+cards.data+presetDecks + `runtime`（dist meta/rules/effects/cards + createBattleFx）→ `bootShell(theme,cards,presets,runtime)` | ui/shell(boot)、card-games/<game>/config(theme/cards.data/presetDecks/dist/battleFx) | 浏览器冒烟 |

## tooling/ — 构建脚本
| 模块 | 职责 | 目录 | 关键入口 | 依赖 | 测试位置 |
|------|------|------|----------|------|----------|
| build (discover-games) | 游戏包自动发现与验证（通用框架命令的基础） | `tooling/build/discover-games.mjs` | discoverGames() → 返回 card-games/ 下有效游戏目录列表；validateGame(game) → {ok, game, error?, games?}；formatGamesList(games) → 格式化游戏列表；`npm run games` 命令入口 | 无 | 语法验证 |
| build (gen:cards) | 卡池 ESM 镜像生成（支持按游戏过滤） | `tooling/build/gen-card-data.mjs` | createRequire 读 cards.js 的 allCards → 写 cards.data.mjs（`npm run gen:cards -- <game>` 通用 / `npm run gen:cards:<game>` 游戏别名；CLI: `node tooling/build/gen-card-data.mjs <game>`） | card-games/<game>/config(cards) | `__tests__/ui/cardData.test.js` 守门 |
| build (build:esm) | CJS 引擎逻辑正则转 ESM，供浏览器 import（支持按游戏过滤） | `tooling/build/convert-to-esm.mjs` | 正则改 `require`→`import`/`module.exports`→`export` → 写 `framework/engine/dist/*.mjs` + `card-games/<game>/config/dist/*.mjs`（`npm run build:esm` 全量 / `npm run build:esm:<game>` 指定游戏，engine 始终连带；勿手改产物） | engine + card-games/<game>/config(cards/effects/rules/meta) | `__tests__/ui/esmBuild.test.mjs` 产物一致性守门 |
| build (clean) | 清理构建产物（dist/ + .DS_Store），deep 模式删除 node_modules 和 .cache/ | `tooling/build/clean.mjs` | clean({deep, root}) → 删除 dist/ 和 .DS_Store；deep=true 时删除 node_modules 和 .cache/ | 无 | `__tests__/tooling/clean.test.mjs` |
| build (ensure-electron) | Electron 运行时检查与下载（优先项目内 .cache/electron/，失败时输出手动下载方案） | `tooling/build/ensure-electron.mjs` | ensureElectron({version}) → {ok, source:'npm'|'cache'|'download', error?, suggestion?}；getCachePaths() 返回跨平台缓存路径列表 | npm(electron)、electron-builder | `__tests__/tooling/build/ensure-electron.test.mjs` |
| build (ensure-system-deps) | 系统依赖自动检测与安装（wine、python3、Pillow），支持跨平台（macOS brew / Linux apt-get） | `tooling/build/ensure-system-deps.mjs` | ensureSystemDeps(platforms) → {ok, missing, installed, errors}；DEPS 依赖清单含检测命令、安装命令、手动安装提示 | child_process(spawnSync) | 语法验证 |
| build (gen-config) | 参数化 electron-builder 配置生成器（适配框架二分结构，支持多架构构建） | `tooling/build/gen-config.mjs` | buildConfig({game, version, sign, arch}) → 返回 electron-builder 配置对象，files/asarUnpack 动态包含 framework/ 和 card-games/<game>/，mac.target.arch 支持 x64/arm64/universal | card-games/<game>/config(meta/theme) | `__tests__/tooling/buildConfig.test.mjs` |
| build (encrypt-videos) | 参数化视频加密脚本（XOR 混淆 + 自校验） | `tooling/build/encrypt-videos.mjs` | encryptVideos({game}) → 读取 videoCrypt.mjs 配置，对视频文件执行 XOR 加密并写入 .bin 文件 | card-games/<game>/config(videoCrypt) | `__tests__/tooling/videoCrypt.test.mjs` |
| build (release) | 发布流水线（依赖检查 + Electron 检查 + 系统依赖安装 + 图标生成 + 安装器资产 + 多平台构建） | `tooling/build/release.mjs` | main() → parseArgs 解析参数，依次执行 ensureDeps/ensureElectron/ensureSystemDeps/ensureIcons/ensureInstallerAssets/buildPlatform；支持 --platform/--sign/--clean/--regen-assets/--skip-esm | gen-config、clean、icon-gen、prepare-assets、ensure-electron、ensure-system-deps | `__tests__/tooling/releaseArgs.test.mjs` |
| build (prepare-assets) | 安装器装饰图生成器（从 splash 派生 DMG 背景 + NSIS 头图/侧图） | `tooling/build/prepare-assets.py` | cover_resize 居中裁剪 → 生成 dmg-background.png / nsis-header.bmp / nsis-sidebar.bmp | Pillow | 语法验证 |

## docs/ — 文档与重生成提示词
| 目录 | 职责 | 关键文件 | 何时读 |
|------|------|----------|--------|
| prompts | 分层重生成提示词：框架级骨架（§0–§7+§A，含 game-pack 契约锚点 §3 + FX 契约锚点 §5）+ 每游戏填值（§0–§8，契约引用框架级不复述） | `docs/prompts/FRAMEWORK_DESIGN_PROMPT.md`（框架级）、`docs/prompts/<GAME>_DESIGN_PROMPT.md`（每游戏） | 从零重建框架 / 在骨架上生成某游戏包时 |
| new_game_guidance | 新游戏开发指导 + 生成 prompt 模板 | `docs/new_game_guidance/DEVELOPMENT_GUIDE.md`（12 步分步教程）、`docs/new_game_guidance/NEW_GAME_PROMPT.md`（填空模板 prompt） | 在框架上创建新游戏时 |

## 增删改查速查
- **加新游戏** → 参见 `docs/new_game_guidance/DEVELOPMENT_GUIDE.md`（12 步教程）；建 `card-games/<新游戏>/config/{cards,effects,rules,meta,index}.js`（CJS）+ `config/{theme,presetDecks,battleFx}.mjs`（ESM，theme 含 match/battle 块）+ `card-games/<新游戏>/{run.js,web/index.html}`；在 `package.json` 加 3 条 npm 脚本（`"<game>"` / `"build:esm:<game>"` / `"gen:cards:<game>"`，构建脚本本身不用改）；跑 `npm run gen:cards:<game>` + `npm run build:esm:<game>`；引擎与外壳**零改动**。
- **桌面开发/调试** → `npm run desktop -- <game>`（通用）或 `npm run desktop:crimsonfront`（游戏别名）；= `npx electron . --game <game>`；Electron 主进程入口 `framework/desktop/main.js`（含全局异常处理 + gracefulShutdown），安全桥接 `preload.js`。
- **桌面发布** → `npm run release -- <game>`（通用）或 `npm run release:<game>`（游戏别名）；支持 `--platform win,mac`、`--arch x64,arm64,universal`、`--version`、`--sign`、`--clean`、`--regen-assets`、`--skip-esm` 参数；发布前会自动执行 ensureDeps/ensureElectron/ensureSystemDeps；Windows 构建需 wine（自动检测并安装）；macOS 支持多架构构建（x64/arm64/universal）。
- **大文件缓存管理** → Electron 等大文件存放在项目内 `.cache/` 目录；`npm run clean` 保留缓存，`npm run clean:deep` 清理缓存；`.gitignore` 已排除 `.cache/`。
- **视频加密** → 在 `card-games/<game>/config/videoCrypt.mjs` 配置密钥和文件清单，运行 `npm run build:videos:<game>`；加密产物存 `card-games/<game>/config/assets/videos/*.bin`。
- **加新卡** → 改对应游戏 `card-games/<game>/config/cards.js`（数据）+ `effects.js`（效果，限 6 触发器）；重跑 `npm run gen:cards` + `npm run build:esm`（否则图鉴/对战显示旧数据，cardData.test / esmBuild.test 会红）。
- **加新游戏规则** → 优先 `rules.flags`（声明式）；需自定义逻辑走 `rules.hooks`（新 hook 名须先进 `framework/config/schema.js` 的 VALID_HOOK_NAMES 白名单）；单卡行为走 effects。
- **改引擎/状态机/AI** → `framework/engine/`（须保 crimsonfront 行为等价，跑 engine + equivalence 测试 + AI vs AI 探针）；改后重跑 `npm run build:esm` 同步 dist 产物。
- **改 UI 外壳/路由/页签** → `framework/ui/shell/`（改后跑 3 边界 grep 须 exit=1 + 各游戏浏览器冒烟）。
- **改对战屏/FX 原语** → `framework/ui/shell/{screens/battleScreen.mjs,fx/*}`（游戏无关：不 import 游戏配置(`card-games/`)、无 hex、无游戏专属串；每游戏差异走 `card-games/<game>/config/battleFx.mjs` presenter）；靠各游戏冒烟。
- **改屏幕** → `framework/ui/shell/screens/`（无 jsdom→无屏幕单测，构造签名变更须 grep 全部实例化点核对，见 PROJECT_EXPERIENCES §5 D5 教训）。
- **改某游戏视觉/文案/阵营名/难度名/默认用户名/预设卡组/超武判定/FX 表现** → 只改 `card-games/<game>/config/theme.mjs`（视觉/文案/规则谓词/battle labels）或 `presetDecks.mjs`（预设）或 `battleFx.mjs`（FX presenter），外壳不动。
- **改存储/战绩统计** → `framework/ui/shell/stores/`（工厂 key 拼 `${theme.meta.id}_<domain>` 保两游戏隔离）。
- **改联网对战 / 大厅或战斗内聊天** → 框架级改 `framework/network/*` + `framework/ui/shell/screens/onlineLobbyScreen.mjs`（game-agnostic：不 import 游戏配置、引擎经 enginePack/setEngineFns 注入）；每游戏改 `theme.online` / `theme.chat` + `card-games/<game>/server.js`（默认端口 8099）；改后跑 `__tests__/network/*`（7 套件）+ `npm run <game>:server` 真机冒烟。
- **改系统依赖管理** → `tooling/build/ensure-system-deps.mjs`（添加/修改依赖清单，支持 brew/apt-get 安装命令）；`tooling/build/ensure-electron.mjs`（修改缓存路径或下载逻辑）。
