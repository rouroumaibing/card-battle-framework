# AGENTS.md — card-battle-framework（通用卡牌对战框架 · 协作索引）

## 项目定位
「一套底层战斗逻辑 + 每游戏差异配置 + 共用 UI 外壳」的通用卡牌对战框架。二分结构：`framework/`（游戏无关的引擎 + 配置装载 + UI 外壳）· `card-games/<game>/`（单款游戏的一切：`config/` 每游戏差异（卡牌/效果/规则/主题/预设/FX/资源）+ `run.js` CLI 入口 + `web/` 浏览器入口）。当前承载 `card-games/` 下各游戏包（见 `card-games/` 目录），跑在引擎与 UI 外壳上，差异全部收敛进 `card-games/<game>/config/`。

> 本框架是「以 `crimsonfront/docs/prompts/DESIGN_PROMPT.md`（灰盒对照提示词模板）为唯一真交付物」的第二条 dogfooding 主线——把两款用同一模板生成的主题游戏抽成「共享底层 + 差异配置 + 共用外壳」。抽取以**行为等价 + 边界干净**为成功判据，不追新功能、不改数值。

## 硬约束（必读）
- **本仓库无 git**：「提交」= 保存文件 + 通过验证，不执行 git 命令；删除不可逆，删过程文件前先确认关键信息已入 `docs/PROJECT_EXPERIENCES.md`。
- **测试**（仓库根目录运行）：`NODE_OPTIONS='--experimental-vm-modules' npx jest <file> --verbose`。纯 `npx jest` 会因 ESM 报错。测试基线：**30 套件 / 169 用例全 PASS**（含 `.test.mjs`：engineBridge / resolutionFacts / videoDecrypt / esmBuild 产物一致性 + 7 个 `__tests__/network/` 联网套件 + 构建工具测试）。
- **语法检查**：`node --check <file>`（对 0 字节文件也判过，须配 `ls -la` 确认非空）。
- **单向依赖铁律（引擎层）**：`framework/engine/**` 永不 `require` 游戏配置（`card-games/<game>/config/*` 或 `./cards`/`./effects`/`./rules`）；游戏配置唯一引用点是 `framework/config/loadGamePack.js` 的动态 `require`。
- **外壳边界铁律（UI 层）+ 3 条 grep（须均 exit=1）**：`framework/ui/**` 不 import 游戏配置（不出现 `card-games/`）、无 hex 颜色、无游戏专属字符串（游戏名/阵营名）。颜色走 themeLoader 注入的 CSS 变量，文案/图片走 theme 注入。
  - `grep -rn "card-games/" framework/ui/`
  - `grep -rEn "#[0-9a-fA-F]{3,6}" framework/ui/`
  - `grep -rEn "赤焦|赤潮|同盟|灵能|龙珠|战斗民族|绿裔|帝国|coalition|crimson|psion|warrior|verdant|empire" framework/ui/`
- **模块格式边界**：`package.json` 无 `"type":"module"`。引擎 + 配置层 + CLI + 游戏配置逻辑文件（`card-games/<game>/config/` 下 cards/effects/rules/meta/index）为 **CommonJS**；UI 外壳与浏览器注入数据为 **ESM**。**被 jest import 的模块必须 `.mjs`**（含 `export` 的 `.js` 会被当 CJS 抛 SyntaxError）。
- **三层扩展性模型（新游戏新逻辑的唯一落点）**：① 单卡新行为 → `EffectRegistry`（固定 6 触发器）；② 规则声明差异 → `rules.flags`（纯数据）；③ 规则自定义逻辑 → `rules.hooks`（签名固定、引擎给默认、新 hook 须进 `schema.js` 白名单）。
- **仅 6 个触发器会被调度**：`battlecry / onPlay / onBuild / deathrattle / onTurnStart / onTurnEnd`。`onAttack / aura / heroPower` 未接线（预留），注册效果会静默失效并触发 loadGamePack `console.warn`（设计内输出）。
- **Jest 环境为 `node`**：无 jsdom / localStorage / WebSocket，测试需自行注入桩；**DOM 渲染的屏幕类不写屏幕级单测**，靠底层纯函数单测 + 数据一致性测试 + 浏览器冒烟。
- **联网层边界铁律（framework/network/）**：`framework/network/` game-agnostic，引擎逻辑经 `enginePack` 依赖注入（`{ createGame, processCommand, checkWinner, buildDeck }`），永不 import 游戏配置。`wsServer.js` 为 **CommonJS**（Node 服务器 + 被 jest `require`）；`stateMirror/chatStore/wsClient/netManager/networkBridge` 为 **ESM**（浏览器）。服务器用绝对座席 0/1，客户端经 `mirrorState`/`mirrorWinner` 恒视自己为 player 0。JSON 序列化会剥离 state 的 `rules`/`effects`/`getCardById` 函数引用 → `NetworkBridge` 经 `options.statePack` + `_rehydrate()` 重挂载后才能跑乐观预演。默认 WS 端口 **8099**（避开 IDE 预览代理影子占用的 8090/8091）。
- **appRoot 路径处理模式**：跨浏览器和 Electron 环境的统一路径处理方案。`preload.js` 注入 `window.electronAPI.appRoot`（项目根目录的 `file://` URL），各入口点使用 `root(path)` 函数统一处理路径。绝对路径（如 `/framework/...`、`/card-games/...`）在 Electron 中自动加上 `appRoot` 前缀，相对路径保持不变。适用范围：CSS 样式表、JS 模块、主题图片路径、视频资源加载。详见 `docs/PROJECT_EXPERIENCES.md` §23。

## 按需加载协议（重要）
**不要一次性加载全部文档。** 先看下方索引，仅加载与当前任务相关的条目：
- 改引擎 / 规则 / 状态机 / AI → 读 `docs/PROJECT_EXPERIENCES.md` 第 1 条 + `framework/engine/`
- 加新游戏包（新卡/新阵营/新规则）→ 读 `docs/new_game_guidance/DEVELOPMENT_GUIDE.md`（12 步教程）或 `docs/new_game_guidance/NEW_GAME_PROMPT.md`（填空模板）+ `card-games/crimsonfront/config/`（作范例）
- 给现有游戏加新卡/新阵营/新预设 → 读 `docs/new_game_guidance/CONTENT_EXPANSION_GUIDE.md`（扩充内容指南）
- 改 UI 外壳 / 主题 / 屏幕 → 读 `docs/PROJECT_EXPERIENCES.md` 第 3–5 条 + 外壳边界铁律
- 改对战屏 / FX（含视频/程序化）→ 读 `docs/PROJECT_EXPERIENCES.md` §6 对战屏切片 + `framework/ui/shell/{screens/battleScreen.mjs,fx/}` + `card-games/<game>/config/battleFx.mjs`
- 改联网对战 / 大厅或战斗内聊天 / 断线重连 → 读 `docs/PROJECT_EXPERIENCES.md` §15 + `framework/network/` + `framework/ui/shell/screens/onlineLobbyScreen.mjs`
- 改桌面构建 / Electron / electron-builder / 视频加密 / 清理 → 读 `docs/PROJECT_EXPERIENCES.md` §16–§20 + `tooling/build/` + `framework/desktop/`
- 想知道某功能「当初为什么这么做」/ 复用踩坑 → `docs/PROJECT_EXPERIENCES.md` 对应条目
- 迁移等价性 / 缺口来源 / 灰盒决策 → `docs/PROJECT_EXPERIENCES.md` §14
- 找某功能在哪个目录 / 跨环境文件如何串联 → `MODULE_INDEX.md`
- 从零重建整个框架 / 重生成某游戏包 → 本仓自带**分层重生成提示词**：框架级 `docs/prompts/FRAMEWORK_DESIGN_PROMPT.md`（游戏无关骨架 + game-pack 契约锚点 §3 + FX 契约锚点 §5）；per-game `docs/prompts/<GAME>_DESIGN_PROMPT.md`（只填该游戏值、契约引用框架级 §3/§5/§7 不复述）。区别于下条上游整游戏单包模板——本仓这套是分层的「框架骨架 + 游戏包契约分离」。
- 上游提示词模板（生成新主题游戏）→ `/Users/rouroumaibing/Downloads/game/crimsonfront/docs/prompts/DESIGN_PROMPT.md`（共享整游戏 129KB 单包模板，按章节加载）

## 文档索引
| 路径 | 摘要 | 何时该读 |
|------|------|------|
| MODULE_INDEX.md | 功能模块索引（模块职责/目录/入口/依赖/测试位置 + 增删改查速查） | 找某功能在哪个目录时 |
| docs/PROJECT_EXPERIENCES.md | 通用工程约定 + 27 切片决策记录（决策/选型理由/踩坑/数据模型）+ §14 迁移缺口索引 | 了解某切片为何这么做、复用经验、查缺口时 |
| docs/prompts/FRAMEWORK_DESIGN_PROMPT.md | 框架级重生成提示词（§0–§7+§A）：游戏无关骨架 + game-pack 契约锚点（§3）+ FX 契约锚点（§5） | 从零重建整个 card-battle-framework 框架时 |
| card-games/crimsonfront/docs/prompts/CRIMSONFRONT_DESIGN_PROMPT.md | crimsonfront 游戏包重生成提示词（§0–§8）：只填 crimsonfront 值，契约引用框架级 §3/§5/§7 不复述 | 在框架骨架之上生成 crimsonfront 游戏包时 |
| docs/prompts/DRAGONBALL_DESIGN_PROMPT.md | dragonball 游戏包重生成提示词（§0–§8）：只填 dragonball 值，契约引用框架级不复述（历史参考，游戏已删除） | 生成 dragonball 游戏包时 |
| docs/new_game_guidance/DEVELOPMENT_GUIDE.md | 新游戏开发分步教程（12 步，每步给契约 + 最小示例） | 在框架上手动创建新游戏时 |
| docs/new_game_guidance/NEW_GAME_PROMPT.md | 新游戏生成填空模板 prompt（填参数 → 交给 AI 生成全部文件） | 用 AI 一键生成新游戏时 |
| docs/new_game_guidance/CONTENT_EXPANSION_GUIDE.md | 给现有游戏扩充内容指南（新卡/新阵营/新预设卡组） | 给已有游戏加新卡/新阵营时 |
| card-games/crimsonfront/docs/prompts/CRIMSONFRONT_CARD_ART_PROMPTS.md | crimsonfront 56 张卡牌插画提示词 | 生成/调整 crimsonfront 卡牌插画时 |
| README.md | 项目概述 + 构建/开发命令表 + 项目结构 | 新人入门 |
| （上游）crimsonfront/docs/prompts/DESIGN_PROMPT.md | 灰盒对照提示词模板（唯一真交付物，本框架的上游来源；整游戏 129KB 单包） | 用模板生成新主题游戏时 |

## 常用命令速查
| 用途 | 命令 |
|------|------|
| 安装依赖 | `npm install` |
| 跑全量测试 | `NODE_OPTIONS='--experimental-vm-modules' npx jest --verbose` |
| 跑单个测试 | `NODE_OPTIONS='--experimental-vm-modules' npx jest <file> --verbose` |
| 语法检查 | `node --check <file>` |
| 生成卡池 ESM 镜像 | `npm run gen:cards -- <game>`（通用）或 `npm run gen:cards:<game>`（游戏别名）；= `node tooling/build/gen-card-data.mjs <game>` |
| 生成引擎 ESM 产物 | `npm run build:esm -- <game>`（通用）或 `npm run build:esm:<game>`（游戏别名，engine 始终连带）；= `node tooling/build/convert-to-esm.mjs <game>`；勿手改产物 |
| 列出可用游戏 | `npm run games`（= `node tooling/build/discover-games.mjs`） |
| crimsonfront CLI 冒烟 | `npm run crimsonfront`（= `node card-games/crimsonfront/run.js`） |
| crimsonfront 联网服务器 | `npm run crimsonfront:server`（= `node card-games/crimsonfront/server.js`，WS 监听 8099） |
| 桌面开发模式 | `npm run desktop -- <game>`（通用）或 `npm run desktop:crimsonfront`（游戏别名）；= `electron . --game <game>` |
| 桌面打包 | `npm run release -- <game>`（通用）或 `npm run release:<game>`（游戏别名）；支持 `--platform win,mac`、`--arch x64,arm64,universal`、`--version`、`--sign` |
| 视频加密 | `npm run build:videos -- <game>`（通用）或 `npm run build:videos:<game>`（游戏别名）；= `node tooling/build/encrypt-videos.mjs <game>` |
| 清理生成物 | `npm run clean`（清理 dist/ 和 .DS_Store）；`npm run clean:deep`（清理全部，含 node_modules/ 和 .cache/） |
| 浏览器运行 | 仓库根 `python3 -m http.server 8000` → `localhost:8000/card-games/<game>/web/` |
| 外壳边界终检 | 三条 grep（见硬约束）均须 exit=1 |

## 维护规则
- 新增/移动文档时，**同步更新本文件「文档索引」**。
- 模块结构变更（新增/移动/删除模块，或改动职责·入口·依赖·测试位置）时，**同步更新 `MODULE_INDEX.md`**。
- **重生成提示词命名约定**：框架级提示词收在 `docs/prompts/`（如 `FRAMEWORK_DESIGN_PROMPT.md`）；游戏级提示词收在 `card-games/<game>/docs/prompts/`（如 `CRIMSONFRONT_DESIGN_PROMPT.md` / `CRIMSONFRONT_CARD_ART_PROMPTS.md`，游戏 id 大写）。新增游戏包的提示词按此命名放在游戏包内，并同步「文档索引」。
- **npm 脚本命名约定**：每游戏 3 条快捷脚本用游戏全称小写（如 `crimsonfront`，不用缩写）：`"<game>"`（CLI 冒烟）、`"build:esm:<game>"`（按游戏 ESM 构建）、`"gen:cards:<game>"`（按游戏卡池生成）。新增游戏只需加这 3 条脚本，构建脚本本身不用改（已自动发现 + CLI 参数过滤）。
- **计划/规格归档（例行）**：按 `FRAMEWORK_DESIGN_PROMPT.md §A.4`（框架级）或对应游戏 `<GAME>_DESIGN_PROMPT.md §9`（游戏级）执行归档流程——提炼四要素进 `docs/PROJECT_EXPERIENCES.md`、删除已归档文件、更新索引与死链核查。可直接复制 §A.4 / §9 中的可复制提示词原文执行。
  - 历史记录：2026-07-10 首次执行三仓归档，framework 侧新建 AGENTS.md / MODULE_INDEX.md / docs/PROJECT_EXPERIENCES.md，扩充 migration-gap-log.md（追加 UI 三切片 U/G/D 段），并删除 `docs/superpowers/{plans,specs}/` 下已提炼的 4 计划 + 4 规格（dragonball-game-pack / shell-theme / gallery / deck-settings-profile）。
  - 历史记录：2026-07-10 对战屏切片归档，提炼进 `docs/PROJECT_EXPERIENCES.md` 第 6 条（决策/选型理由/踩坑 9 条/数据模型契约常量），gap-log 已含对战屏段（B1–B10 + 验收结论），并删除 `docs/superpowers/{plans,specs}/` 下的 `2026-07-10-battle-screen-slice.md` 计划与 `2026-07-10-battle-screen-slice-design.md` 规格。
  - 历史记录：2026-07-11 二次归档，提炼 7 个切片（仓库结构重构 / 赛博朋克 HUD / 页签栏移顶 / 构建按游戏入参 / 新游戏指导 / 重生成提示词 / 游戏隔离架构）进 `docs/PROJECT_EXPERIENCES.md` 第 7–13 条，并删除 `docs/superpowers/{plans,specs}/` 下 8 份已完成文件 + `.superpowers/sdd/` 下 16 份 task brief/report。
  - 历史记录：2026-07-13 联网切片归档，提炼进 `docs/PROJECT_EXPERIENCES.md` 第 15 条（决策 / 选型理由 / 踩坑 5 条 / 数据模型契约常量：WS 消息类型表·座席镜像·chat scope/from 枚举·reconnect 时序），并删除 `docs/superpowers/{plans,specs}/2026-07-13-online-battle-chat*`（1 计划 + 1 规格）。
  - 历史记录：2026-07-14 构建流水线与系统优化切片归档，提炼进 `docs/PROJECT_EXPERIENCES.md` 第 16–20 条（游戏构建与桌面打包流水线、Electron 下载检查与失败处理、游戏异常处理与优雅退出、大文件缓存管理机制、系统依赖自动检测与安装），并删除 `docs/superpowers/{plans,specs}/2026-07-14-*`（5 计划 + 5 规格）。
  - 历史记录：2026-07-14 macOS 架构分离与通用框架命令切片归档，提炼进 `docs/PROJECT_EXPERIENCES.md` 第 21–22 条（macOS 架构分离构建、通用框架命令），并删除 `docs/superpowers/{plans,specs}/2026-07-14-macos-architecture-separate*` 和 `2026-07-14-universal-framework-commands*`（2 计划 + 2 规格）。
  - 历史记录：2026-07-15 清理归档提示词增强切片，该功能已被 `superpowers-project-experiences` 技能完全覆盖（归档流程已固化进技能和 `FRAMEWORK_DESIGN_PROMPT.md §A.4`），删除 `docs/superpowers/{plans,specs}/2026-07-12-archive-prompt-enhancement*`（1 计划 + 1 规格）。
  - 历史记录：2026-07-15 AI对战改进切片归档，提炼进 `docs/PROJECT_EXPERIENCES.md` 第 24 条（策略增强 + Expert难度 + 玩家vs AI测试 + 界面配置），并删除 `docs/superpowers/{plans,specs}/2026-07-15-ai-battle-improvement*`（1 计划 + 1 规格）。
  - 历史记录：2026-07-15 联网对战大厅重设计切片归档，提炼进 `docs/PROJECT_EXPERIENCES.md` 第 25 条（移除重复按钮 + 卡组下拉框 + 双模块布局），并删除 `docs/superpowers/{plans,specs}/2026-07-15-online-lobby-redesign*`（1 计划 + 1 规格）。
  - 历史记录：2026-07-16 聊天消息乐观更新切片归档，提炼进 `docs/PROJECT_EXPERIENCES.md` 第 26 条（乐观更新 + 去重逻辑 + 离线支持）。
  - 历史记录：2026-07-16 AI对战子任务过程文件归档，将 `docs/superpowers/plans/task-{1..10}-{brief,report}.md`（20 份子任务计划/报告）+ `.superpowers/sdd/progress.md` 归档至 `.RecycleBin/`，经验已提炼进 `docs/PROJECT_EXPERIENCES.md` 第 24 条。
  - 历史记录：2026-07-16 屏幕 padding-top 统一修复切片归档，提炼进 `docs/PROJECT_EXPERIENCES.md` 第 27 条（6 个屏幕 padding-top 统一为 76px，修复 tab-bar 遮挡），并删除 `docs/superpowers/specs/2026-07-16-screen-padding-fix-design.md`。
  - 历史记录：2026-07-16 双语 README 切片归档，提炼进 `docs/PROJECT_EXPERIENCES.md` 第 28 条（根框架 + crimsonfront 各一对镜像双语 README），并删除 `docs/superpowers/{plans,specs}/2026-07-16-crimsonfront-readme*`（1 计划 + 1 规格）。
