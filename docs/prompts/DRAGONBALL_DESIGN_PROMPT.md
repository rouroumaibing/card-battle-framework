# dragonball 游戏包重生成提示词（灰盒模板 · per-game）

> 何时读我：框架骨架已按框架级 prompt 重建完毕后，需要在其上生成 **dragonball 这一款游戏包**（`card-games/dragonball/config/` + `card-games/dragonball/`）时 ｜ 依赖：框架契约锚点见 `docs/prompts/FRAMEWORK_DESIGN_PROMPT.md`（§3 game-pack 契约、§4 UI 外壳/主题、§5 FX/对战屏、§7 入口接线）
>
> 本文档是一份**灰盒重生成提示词**：交给另一个 AI Agent，即可在「已重建好的游戏无关框架骨架」之上，填出 dragonball 这一款游戏。判据是**行为等价 + 边界干净**，不追字节级复刻。**本文件只写「dragonball 往框架槽位里填什么值」；接口 shape / 校验白名单 / presenter 契约 / 入口结构一律引用框架级对应节，绝不复述。** 每节统一「设计要点 / 可复制提示词 / 避坑清单」三件套。

---

## §0 定位与前置

### 设计要点

#### 0.1 本文档职责

本文档只覆盖 **dragonball（龙珠对决）游戏包的填值**：它的卡池、四阵营、主题色、规则 flags、hook、预设卡组、专属 FX、入口接线。**框架契约本身长什么样**（引擎、装载校验、UI 外壳、对战屏、工具链）不在此复述，去读框架级 `docs/prompts/FRAMEWORK_DESIGN_PROMPT.md`。

- 框架级 prompt 给「槽位」，本 per-game prompt 给「填进槽位的具体值」，二者互补、零重复。
- 本文件**允许**出现 dragonball 专属串（warrior/verdant/empire/neutral、龙珠/战斗民族/绿裔族/帝国军、气功波、极限爆发……）与主题色 hex（`#E8A13A` 等）——这些属游戏差异层，外壳边界纯净 grep 只约束 `framework/ui/**`，不约束 `card-games/dragonball/config/**` 与本文档。

#### 0.2 前置：先重建框架骨架

**执行本文档前，必须已按框架级 prompt §0–§7 重建好 `framework/` 骨架**（引擎四文件 / config 两文件 / UI 外壳八件套 / 对战屏三层 / fx 六原语 / tooling 两脚本）。本文档假定以下框架能力就绪：`loadGamePack` / `schema.validate` / `EffectRegistry` / `gameEngine` / `bootShell` / `EngineBridge` / `createDefaultFxPresenter` / `build:esm` / `gen:cards`。

#### 0.3 产出文件清单（dragonball 游戏包全量）

```
card-games/dragonball/config/
├── meta.js          # CJS  游戏标识 + theme.factionColors（见 §1）
├── cards.js         # CJS  18 张卡池 + getCardById/validateDeck/构筑辅助（见 §2）
├── effects.js       # CJS  registerAllEffects：11 卡注册 5 触发器（见 §3）
├── rules.js         # CJS  { flags, hooks }：flags 取值表 + filterAttackTargets（见 §4）
├── index.js         # CJS  聚合 { meta, cards, rules, registerEffects }
├── theme.mjs        # ESM  视觉描述符（default 导出，见 §1）
├── cards.data.mjs   # ESM  cards.js 的镜像（gen:cards 生成，勿手改，见 §2）
├── presetDecks.mjs  # ESM  3 套预设卡组（default 导出，见 §5）
├── battleFx.mjs     # ESM  createBattleFx（全程序化 FX，见 §6）
└── dist/            # ESM  build:esm 产物 {meta,rules,effects,cards}.mjs（勿手改）
card-games/dragonball/
├── run.js           # CJS  CLI 冒烟起局（见 §7）
└── web/index.html   # ESM  唯一「游戏×外壳」耦合点（见 §7）
```

接口/结构契约见框架级 §3（CJS 契约）与框架级 §0.3（ESM 视觉/数据文件 shape 摘要）。

### 可复制提示词

```
在已重建好的 card-battle-framework 框架骨架之上，生成 dragonball（龙珠对决）游戏包。
前置：framework/ 骨架已按框架级 prompt §0–§7 就绪（引擎/config/UI 外壳/对战屏/fx/tooling 齐备）。
只动 card-games/dragonball/config/ 与 card-games/dragonball/，framework/ 一行不改。

产出：
  card-games/dragonball/config/{meta,cards,effects,rules,index}.js  (CJS)
  card-games/dragonball/config/{theme,cards.data,presetDecks,battleFx}.mjs  (ESM)
  card-games/dragonball/config/dist/{meta,rules,effects,cards}.mjs  (build:esm 产物)
  card-games/dragonball/run.js + web/index.html

接口 shape / 校验白名单 / presenter 契约一律遵框架级 §3/§4/§5/§7，本包只填 dragonball 值：
  世界观=气功武者星际对战；四阵营 warrior/verdant/empire/neutral；卡数 18；无 rarity。
  各节具体值见下文 §1–§7。
```

### 避坑清单

- **别把 dragonball 值写进 `framework/`**：任何具体卡名/阵营名/hex 出现在 `framework/**` 都是边界破坏；它们只属 `card-games/dragonball/config/**`。
- **别在本文档复述框架接口**：schema 报错文案、EffectRegistry 方法、presenter 五键 services 等都在框架级；本文档只引用不复制，避免两份文档漂移。
- **产物文件（`cards.data.mjs` / `dist/*.mjs`）不是源**：由 `gen:cards` / `build:esm` 生成，改逻辑改对应 CJS 源后重跑，勿手改。

---

## §1 主题变量表（theme.mjs + meta.js）

### 设计要点

#### 1.1 世界观与命名

- 世界观：**气功武者的星际对战**——武者（战斗民族）、疗愈者（绿裔族）、机械军团（帝国军）三系加中立卡围绕「基地攻防」对局。
- `meta.js`：`id: 'dragonball'`、`name: '龙珠对决'`、`productName: 'DragonBall Cards'`。`id` 一物三用（`loadGamePack` 目录名 / store KEY 前缀 / theme.meta.id），必须与目录名 `dragonball` 一致。
- `theme.mjs` 的 `meta`：`{ id: 'dragonball', title: '龙珠对决', version: 'v0.1.0' }`。`title` 经 `applyTheme` 注入 `document.title`（外壳不写死标题）。

#### 1.2 四阵营与配色（橙金 / 翠绿 / 冷紫 / 灰）

四阵营取色（`meta.js.theme.factionColors` 与 `theme.mjs.factions` 两处保持一致）：

| 阵营 id | 显示名（factionLabels） | 色值 | 色感 |
|---------|------------------------|------|------|
| `warrior` | 战斗民族 | `#E8A13A` | 橙金 |
| `verdant` | 绿裔族 | `#3AA85A` | 翠绿 |
| `empire` | 帝国军 | `#7A5ABB` | 冷紫 |
| `neutral` | 中立 | `#8A8A8A` | 灰（仅 `meta.factionColors` 与 token `--neutral`，不进 `theme.factions`）|

- `meta.js.theme.factionColors`：含全部四个（`warrior/verdant/empire/neutral`）。
- `theme.mjs.factions`：**只放 `warrior/verdant/empire` 三个**（`applyTheme` 注入 `--faction-<id>`，供卡面左边框内联着色）；`neutral` 走 token `--neutral`，不重复进 factions。

#### 1.3 theme.mjs 九色 token / 字体 / 六页签 / 各屏填值

- `tokens`（暖琥珀底色，九键齐全）：`--bg-0:#14100c`、`--bg-1:#1e1712`、`--text-0:#f3e9dc`、`--text-1:#9a8a78`、`--accent:#E8A13A`、`--accent-contrast:#14100c`、`--danger:#d05a4a`、`--ok:#3AA85A`、`--neutral:#8A8A8A`。
- `fonts`：`--font-title` / `--font-body` 均 `'system-ui, sans-serif'`。
- `tabs`（6 页签，顺序即底栏顺序）：`home 主页🏠` / `match 对战⚔` / `gallery 图鉴📖` / `deck 卡组🃏` / `settings 设置⚙` / `profile 个人👤`。
- `home`：`{ logo:'龙珠对决', subtitle:'卡牌对战', buttons:[{id:'btn-pve',label:'⚔ 人机对战',route:'match',params:{mode:'pve'}},{id:'btn-online',label:'🌐 联网对战',route:'onlineLobby'}] }`。**无 splash/background 字段**——dragonball 主页不设背景图/开屏，靠 shell.css 渐变兜底（与 crimsonfront 设了 splash 的差异点）。
- `gallery`：`title:'卡牌图鉴'`、`factionLabels:{warrior:'战斗民族',verdant:'绿裔族',empire:'帝国军',neutral:'中立'}`、**`rarities:[]`（空数组）**——dragonball 无稀有度，图鉴稀有度整行不渲染（框架级 §4.8 的 `computeRarityFacet` 遇空返回 null）。
- `deck`：`title:'卡组管理'`、`rules:{ size:30, maxCopies:2, groups:[ {key:'building',label:'建筑',max:3,match:{field:'type',eq:'building'}}, {key:'superweapon',label:'超级武器',max:1,match:{field:'superweapon',eq:true}} ] }`。声明式谓词形态见框架级 §4.7。
- `settings`：`title:'游戏设置'`、`labels.difficulty:{easy:'初级',medium:'中级',hard:'高级'}`、`labels.animSpeed:{slow:'慢',normal:'中',fast:'快'}`。
- `profile`：`{ title:'个人中心', defaultUsername:'战士' }`。
- `battle`：`labels`（yourTurn 你的回合 / enemyTurn 敌方回合 / endTurn 结束回合 / concede 投降 / concedeConfirm 确认认输？此战判负。/ win 胜利 / lose 战败 / draw 平局 / rematch 再来一局 / backHome 返回主页）；`base:{playerAvatar:null,opponentAvatar:null}`；`card:{artBasePath:null,artEnabled:false}`（无卡面插画，走文字卡面）。
- `match`：`labels`（title 对战准备 / selectDeck 选择卡组 / selectOpponent 选择对手 / selectDifficulty 选择难度 / start 开战）。

theme 描述符键名 shape 见框架级 §4.3；`applyTheme` 注入序列见框架级 §4.4。

### 可复制提示词

```
生成 card-games/dragonball/config/meta.js（CJS）:
  module.exports = { id:'dragonball', name:'龙珠对决', productName:'DragonBall Cards',
    theme:{ factionColors:{ warrior:'#E8A13A', verdant:'#3AA85A', empire:'#7A5ABB', neutral:'#8A8A8A' } } };

生成 card-games/dragonball/config/theme.mjs（ESM，default 导出；键名 shape 见框架级 §4.3）:
  meta: { id:'dragonball', title:'龙珠对决', version:'v0.1.0' }
  tokens: 九键——--bg-0:#14100c,--bg-1:#1e1712,--text-0:#f3e9dc,--text-1:#9a8a78,
          --accent:#E8A13A,--accent-contrast:#14100c,--danger:#d05a4a,--ok:#3AA85A,--neutral:#8A8A8A
  fonts:  --font-title / --font-body = 'system-ui, sans-serif'
  factions: { warrior:#E8A13A, verdant:#3AA85A, empire:#7A5ABB }   // 只三个，neutral 走 token
  tabs:   [home 主页🏠, match 对战⚔, gallery 图鉴📖, deck 卡组🃏, settings 设置⚙, profile 个人👤]
  home:   { logo:'龙珠对决', subtitle:'卡牌对战', buttons:[人机对战→match{mode:pve}, 联网对战→onlineLobby] }  // 无 splash/background
  gallery:{ title:'卡牌图鉴', factionLabels:{warrior:'战斗民族',verdant:'绿裔族',empire:'帝国军',neutral:'中立'}, rarities:[] }
  deck:   { title:'卡组管理', rules:{ size:30, maxCopies:2, groups:[建筑 max3 {type:building}, 超级武器 max1 {superweapon:true}] } }
  settings:{ title:'游戏设置', labels:{ difficulty:{easy:'初级',medium:'中级',hard:'高级'}, animSpeed:{slow:'慢',normal:'中',fast:'快'} } }
  profile:{ title:'个人中心', defaultUsername:'战士' }
  battle: { labels:{...中文对战文案...}, base:{playerAvatar:null,opponentAvatar:null}, card:{artBasePath:null,artEnabled:false} }
  match:  { labels:{ title:'对战准备', selectDeck:'选择卡组', selectOpponent:'选择对手', selectDifficulty:'选择难度', start:'开战' } }
```

### 避坑清单

- **factionColors 与 theme.factions 两处色值必须一致**：卡面着色靠 `--faction-<id>`（来自 `theme.factions`），阵营图例/其它 UI 可能读 `meta.factionColors`；两处 `warrior/verdant/empire` 的 hex 不同步会出现「卡面色与图例色不符」。
- **`theme.factions` 别塞 `neutral`**：neutral 走 token `--neutral`；若把 neutral 也注入 `--faction-neutral` 属冗余（中立卡边框色由 `--faction-neutral` 缺省时的 css 回退处理即可，dragonball 现状不注入）。
- **`rarities:[]` 是刻意留空**：dragonball 无稀有度字段，空数组让图鉴稀有度整行不渲染；勿臆造稀有度维度。
- **home 无 splash 是有意为之**：不要给 `theme.home` 加 `background`/`splash`；缺则靠 shell.css 渐变兜底（这是与 crimsonfront 的差异，非缺漏）。
- **九色 token 必须齐全**：缺任一键该 CSS 变量无注入，页面靠中性回退，观感会跑偏；照 §1.3 逐键填。

---

## §2 卡池（cards.js / cards.data.mjs）

### 设计要点

#### 2.1 规模与阵营分布

- **共 18 张**，**无 `rarity` 字段**（与 `flags.hasRarity=false`、`gallery.rarities:[]` 一致）。
- 阵营分布：**warrior 6 / verdant 4 / empire 4 / neutral 4**（合计 18）。
- 类型分布：随从（minion）为主，含法术（spell）与 1 张建筑（building `gravity_chamber`）、1 张超级武器（spell + `superweapon:true` 的 `limit_break`）。

卡定义字段 shape 见框架级 §3.3/§3.8（必填 `id/name/faction/type/cost`；minion 加 `attack/health`；building 加 `health`）。dragonball 卡另用可选字段 `tags`（`infantry`/`mechanic`）、`keywords`（见 §3）、`text`（中文卡面说明）、`superweapon`（仅 `limit_break` 为 `true`）。

#### 2.2 18 张卡清单（抄准 id / 数值 / 关键词）

| 阵营 | id | 名称 | type | cost | atk | hp | tags | keywords | 效果摘要 |
|------|----|------|------|------|-----|----|----- |----------|----------|
| warrior | `ki_fighter` | 气功斗士 | minion | 2 | 2 | 2 | infantry | — | 战吼：敌基地 -1 |
| warrior | `elite_martial` | 精英武者 | minion | 4 | 4 | 3 | infantry | taunt | 嘲讽 |
| warrior | `transform_warrior` | 变身战士 | minion | 5 | 3 | 5 | infantry | — | 回合开始：攻击力 +1 |
| warrior | `saiyan_pride` | 斗魂觉醒 | minion | 3 | 3 | 2 | infantry | windfury | 风怒 |
| warrior | `ki_blast` | 气功波 | spell | 1 | — | — | — | — | 敌基地 -2 |
| warrior | `spirit_bomb` | 元气聚球 | spell | 6 | — | — | — | — | 敌基地 -5 |
| verdant | `namek_healer` | 那美族疗愈者 | minion | 3 | 2 | 4 | infantry | — | 战吼：己基地 +3 |
| verdant | `dragon_guardian` | 神龙守护者 | minion | 5 | 4 | 5 | — | taunt | 嘲讽 |
| verdant | `green_scout` | 绿裔斥候 | minion | 1 | 1 | 1 | infantry | stealth | 潜行 |
| verdant | `regen_spores` | 再生孢子 | spell | 2 | — | — | — | — | 己基地 +5 |
| empire | `empire_trooper` | 帝国突击兵 | minion | 2 | 3 | 1 | mechanic | — | 无 |
| empire | `battle_android` | 战斗机器人 | minion | 4 | 3 | 4 | mechanic | anti_mech | 对机械双倍伤害 |
| empire | `self_destruct_droid` | 自爆机兵 | minion | 3 | 2 | 2 | mechanic | — | 亡语：敌基地 -2 |
| empire | `gravity_chamber` | 重力训练舱 | building | 3 | — | 4 | — | — | 建造：己方随从 atk +1 |
| neutral | `wandering_monk` | 流浪武僧 | minion | 2 | 2 | 3 | infantry | taunt | 嘲讽 |
| neutral | `senzu_bean` | 仙豆 | spell | 2 | — | — | — | — | 己基地 +4 |
| neutral | `instant_move` | 瞬间移动 | spell | 2 | — | — | — | — | 给己方随从潜行 |
| neutral | `limit_break` | 极限爆发 | spell | 8 | — | — | — | — | 超武：敌全体随从-3+基地-3 |

注：`gravity_chamber` 是 building（无 attack，有 health 4）；`limit_break` 是唯一带 `superweapon:true` 的卡。

#### 2.3 cards.js 导出与 validateDeck

`cards.js` 导出 `{ allCards, getCardById, getCardsByFaction, buildDeckFromCardIds, validateDeck }`：

- `getCardById(id)`：Map 查询。
- `getCardsByFaction(faction)`：返回**该阵营 + 中立**卡（`c.faction === faction || c.faction === 'neutral'`），供阵营倾斜构筑。
- `buildDeckFromCardIds(cardIds)`：把 cardId 数组映射为 `{ id:'card_<n>', cardId }` 实例（自增实例计数器）。
- `validateDeck(cardIds)`：约束 **30 张 / 同名≤2 / 建筑≤3 / 超武≤1**；返回 `{ valid, errors }`；错误文案含张数/超限项。

### 可复制提示词

```
生成 card-games/dragonball/config/cards.js（CJS；卡定义字段 shape 见框架级 §3.3/§3.8）:
  allCards = 18 张，无 rarity，分布 warrior6/verdant4/empire4/neutral4，逐字抄 §2.2 表
    （id/name/faction/type/cost/attack/health/tags/keywords/text；limit_break 另加 superweapon:true）。
  getCardById(id): Map 查询
  getCardsByFaction(faction): 返回 faction 命中 或 neutral 的卡（阵营+中立）
  buildDeckFromCardIds(cardIds): map 成 { id:`card_${n++}`, cardId }
  validateDeck(cardIds): 30 张 / 同名≤2 / 建筑(type==='building')≤3 / 超武(superweapon)≤1，返回 {valid,errors}
  module.exports = { allCards, getCardById, getCardsByFaction, buildDeckFromCardIds, validateDeck }

生成 index.js（CJS）: 聚合 { meta, cards, rules, registerEffects: registerAllEffects }（结构见框架级 §3.8）
生成 cards.data.mjs: 勿手写——跑 `npm run gen:cards` 由 cards.js 生成（漂移锁见框架级 §6.3）
```

### 避坑清单

- **无 rarity 三处一致**：卡池不写 `rarity` 字段、`flags.hasRarity=false`、`theme.gallery.rarities:[]`——三处必须同步，否则图鉴/校验会出现悬空稀有度维度。
- **`gravity_chamber` 是 building 无 attack**：schema 只对 minion 要 `attack`，对 minion/building 要 `health`；building 别误加 attack，也别漏 health(4)。
- **`limit_break` 是唯一 superweapon**：`superweapon:true` 只在这一张；validateDeck 与预设构造都靠它计「超武≤1」（见 §5）。
- **`getCardsByFaction` 含中立**：它返回「该阵营 + neutral」而非只该阵营；run.js 的阵营倾斜构筑依赖这点凑牌（见 §7）。
- **cards.data.mjs 手改会被覆盖 + 触发漂移锁**：改卡池改 `cards.js` 后必跑 `gen:cards`，否则图鉴显示旧池且 `cardData.test` 变红。

---

## §3 效果（effects.js）

### 设计要点

#### 3.1 registerAllEffects：11 卡注册，5 触发器（无 onTurnEnd）

`effects.js` 导出 `registerAllEffects(registry) => void`。dragonball **对 18 张中的 11 张注册了效果**，用到的触发器共 **5 个**：`battlecry / onPlay / onBuild / deathrattle / onTurnStart`——**不使用 `onTurnEnd`**（框架 6 个活触发器里 dragonball 只用 5 个）。EffectRegistry 用法 / 触发器签名 `(state, self, context) => state` / 6 个活触发器调度点见框架级 §3.5。

11 张注册明细：

| 阵营 | cardId | 触发器 | 行为 |
|------|--------|--------|------|
| warrior | `ki_fighter` | battlecry | 对敌基地 -1 |
| warrior | `transform_warrior` | onTurnStart | `self.attack += 1`（变身蓄力） |
| warrior | `ki_blast` | onPlay | 对敌基地 -2 |
| warrior | `spirit_bomb` | onPlay | 对敌基地 -5 |
| verdant | `namek_healer` | battlecry | 己基地 +3（治疗封顶不超上限） |
| verdant | `regen_spores` | onPlay | 己基地 +5 |
| empire | `self_destruct_droid` | deathrattle | 对敌基地 -2 |
| empire | `gravity_chamber` | onBuild | 己方全体随从 `attack += 1` |
| neutral | `senzu_bean` | onPlay | 己基地 +4 |
| neutral | `instant_move` | onPlay | 己方第一个随从获得 `stealth` |
| neutral | `limit_break` | onPlay | 敌全体随从 `health -= 3` + 敌基地 -3 |

其余 7 张（`elite_martial`/`saiyan_pride`/`dragon_guardian`/`green_scout`/`empire_trooper`/`battle_android`/`wandering_monk`）**不注册**——它们要么纯白板，要么只带关键词。

#### 3.2 owner / dealToBase / healBase 辅助

effects.js 内三个纯辅助（游戏内实现，非框架契约）：

- `ownerOf(state, self)`：`self.ownerId != null ? self.ownerId : state.currentPlayer`。
- `dealToBase(state, playerIndex, amount)`：`players[playerIndex].baseHealth -= amount`。「打敌基地」= `dealToBase(state, 1 - ownerOf(...), amount)`。
- `healBase(state, playerIndex, amount)`：`baseHealth = Math.min(cap, baseHealth + amount)`，`cap = maxBaseHealth ?? baseHealth+amount`（无上限则等于加满，不溢出建模）。

#### 3.3 四关键词是纯关键词，不在 effects 注册

`taunt`（嘲讽）/ `stealth`（潜行）/ `windfury`（风怒）/ `anti_mech`（对机械双倍）为**纯关键词**，由引擎内建处理，**不在 effects.js 注册**（框架级 §3.5：纯关键词不走 EffectRegistry）。其中 `taunt` 的攻击门禁落点见 §4；`stealth` 影响 `computeAttackTargets` 的候选（潜行随从不入候选，见框架级 §3.6）；`windfury`/`anti_mech` 由引擎战斗结算处理。

### 可复制提示词

```
生成 card-games/dragonball/config/effects.js（CJS；registry API / 触发器签名见框架级 §3.5）:
  导出 registerAllEffects(registry) => void
  辅助:
    ownerOf(state,self) = self.ownerId ?? state.currentPlayer
    dealToBase(state,i,n) = state.players[i].baseHealth -= n
    healBase(state,i,n)  = baseHealth = min(cap, baseHealth+n), cap = maxBaseHealth ?? baseHealth+n
  注册 11 卡（触发器 ∈ {battlecry,onPlay,onBuild,deathrattle,onTurnStart}，不用 onTurnEnd）:
    ki_fighter        battlecry   -> dealToBase(敌,1)
    transform_warrior onTurnStart -> self.attack += 1
    ki_blast          onPlay      -> dealToBase(敌,2)
    spirit_bomb       onPlay      -> dealToBase(敌,5)
    namek_healer      battlecry   -> healBase(己,3)
    regen_spores      onPlay      -> healBase(己,5)
    self_destruct_droid deathrattle -> dealToBase(敌,2)
    gravity_chamber   onBuild     -> 己方 field 每个随从 attack += 1
    senzu_bean        onPlay      -> healBase(己,4)
    instant_move      onPlay      -> 己方 field[0] 加 'stealth'（keywords 数组去重）
    limit_break       onPlay      -> 敌 field 每随从 health -= 3; dealToBase(敌,3)
  每个触发器函数末尾 return state。
  taunt/stealth/windfury/anti_mech 是纯关键词，引擎内建处理，不在此注册。
```

### 避坑清单

- **触发器函数必须 `return state`**：框架 `execute` 用返回值作新 state，漏 return 会让 state 变 `undefined`。
- **只用 5 个触发器**：dragonball 不用 `onTurnEnd`；别为随从/法术挂 `onTurnEnd`（虽合法但 dragonball 无此设计）。更别挂死触发器 `onAttack/aura/heroPower`——注册不报错但静默失效，仅装载时 `console.warn`（框架级 §3.5）。
- **「敌基地」= `1 - ownerOf(...)`**：dragonball 双人对局，攻己/攻敌全靠 `ownerOf` 取反；写错方向会变成给自己扣血。
- **纯关键词别重复注册**：`taunt/stealth/windfury/anti_mech` 交引擎处理；在 effects 里再注册同名效果属重复且可能双重结算。
- **`instant_move` 目标是 `field[0]`**：dragonball 现实现给「己方第一个随从」加潜行（非玩家选目标），且 keywords 数组要判空+去重，避免 `undefined.push`。

---

## §4 规则（rules.js）：flags 取值表 + taunt 两层落点

### 设计要点

#### 4.1 flags 取值表（逐项抄准）

`rules.js` 导出 `{ flags, hooks }`。flags 键名/类型/枚举白名单见框架级 §3.3；dragonball 取值如下：

| flag | dragonball 值 | 说明 |
|------|--------------|------|
| `baseHealth` | `20` | 基地初始血量 |
| `maxPower` | `10` | 法力上限 |
| `maxTurns` | `50` | 回合上限（超则判平局，见框架级 §2.6） |
| `startHand` | `3` | 起手张数 |
| `startPower` | `0` | 起始法力（MAIN 阶段引擎硬编码置 1，见框架级 §3 避坑） |
| `attackRule` | `'taunt'` | 有嘲讽随从则不可直击基地（枚举 ∈ `clear-board`/`taunt`） |
| `deathTiming` | `'after-every-command'` | 在 playCard/endTurn/attack 后均结算死亡（枚举 ∈ `attack-only`/`after-every-command`） |
| `hasRarity` | `false` | 无稀有度（与卡池无 rarity、gallery.rarities:[] 一致） |

#### 4.2 唯一 hook：filterAttackTargets

dragonball `hooks` 只定义一个白名单 hook：`filterAttackTargets`（白名单集合 / 缺省默认行为 / 注入点见框架级 §3.7）。dragonball 实现：

```
filterAttackTargets(state, attacker, { minionTargets, canAttackBase }) {
  const taunts = minionTargets.filter((m) => m.keywords.includes('taunt'));
  if (taunts.length > 0) return { minionTargets: taunts, canAttackBase: false };
  return { minionTargets, canAttackBase };            // 无嘲讽则原样透传
}
```

其余四个白名单 hook（`getEffectiveCost`/`canAttackTarget`/`onCreatePlayer`/`afterCommand`）**dragonball 不定义**，走引擎缺省默认（框架级 §3.7），零受影响。

#### 4.3 taunt 两层落点（★ dragonball 关键，易漏一层）

嘲讽（taunt）在 dragonball 里由**两层**协同实现——务必两层都在，缺一层则嘲讽形同虚设或行为不完整：

- **第 1 层 — 基地门禁（走 flag，引擎处理）**：`flags.attackRule = 'taunt'`。引擎的 `computeAttackTargets`（框架级 §3.6）据此决定 `canAttackBase`：**敌方场上存在嘲讽随从时，`canAttackBase=false`（不可直击基地）**；无嘲讽随从才可攻基地。这一层无需 dragonball 写逻辑，声明 flag 即得。
- **第 2 层 — 随从攻击目标门禁（走 hook，游戏逻辑）**：`hooks.filterAttackTargets`。当敌方存在嘲讽随从时，把 `minionTargets` **收窄为仅嘲讽随从**、并置 `canAttackBase=false`；无嘲讽时原样返回默认候选。这一层是 dragonball 自己写的 hook 逻辑。

两层关系：flag 管「能不能打基地」，hook 管「随从只能被打哪些」。`computeAttackTargets` 内先按 flag 算出默认 `{minionTargets, canAttackBase}`，再交 `filterAttackTargets` hook 精炼；`handleAttack`（执行校验）与 `getLegalCommands`（枚举）走同一个 `computeAttackTargets`（框架级 §3.6「同一路径原则」），故两层对校验与高亮同时生效、永不脱同步。

### 可复制提示词

```
生成 card-games/dragonball/config/rules.js（CJS；flags 白名单/枚举、hooks 白名单见框架级 §3.3/§3.7）:
  module.exports = {
    flags: {
      baseHealth:20, maxPower:10, maxTurns:50, startHand:3, startPower:0,
      attackRule:'taunt', deathTiming:'after-every-command', hasRarity:false,
    },
    hooks: {
      // 随从攻击目标门禁（taunt 第 2 层）：敌方有嘲讽随从时只能打嘲讽随从、不可击基地
      filterAttackTargets(state, attacker, { minionTargets, canAttackBase }) {
        const taunts = minionTargets.filter((m) => m.keywords.includes('taunt'));
        if (taunts.length > 0) return { minionTargets: taunts, canAttackBase: false };
        return { minionTargets, canAttackBase };
      },
    },
  };

taunt 两层落点（缺一不可）:
  第1层 基地门禁 = flags.attackRule:'taunt' → 引擎 computeAttackTargets 据此算 canAttackBase（框架处理）
  第2层 随从目标门禁 = hooks.filterAttackTargets → 收窄 minionTargets 为仅嘲讽随从（本包逻辑）
```

### 避坑清单

- **taunt 只写一层是最常见漏项**：若只声明 `attackRule:'taunt'` 而不写 `filterAttackTargets`，则「随从可越过嘲讽去打其它随从」；若只写 hook 不设 flag，则「有嘲讽时仍能直击基地」。两层必须同时在（§4.3）。
- **hook 内 `m.keywords.includes` 前提是 keywords 恒为数组**：卡定义里每张卡都给了 `keywords`（哪怕 `[]`），别让某随从的 `keywords` 为 `undefined` 导致 `.includes` 抛错。
- **flag 值域越界即装载抛错**：`attackRule` 只能 `clear-board`/`taunt`，`deathTiming` 只能 `attack-only`/`after-every-command`（框架级 §3.3 报错文案）；抄准 dragonball 的 `taunt` / `after-every-command`。
- **`startPower:0` 不代表 MAIN 开局无法力**：MAIN 阶段引擎会把法力置 1（框架级 §3 避坑）；这是通则，别据 `startPower:0` 误判开局 0 费。
- **新增 hook 必须先进框架 schema 白名单**：dragonball 只用白名单内的 `filterAttackTargets`；若要加白名单外的 hook，须先改 `framework/config/schema.js` 的 `VALID_HOOK_NAMES`（框架级 §3.3），否则装载即抛——但那会动 framework，超出本包边界。

---

## §5 预设卡组（presetDecks.mjs）

### 设计要点

#### 5.1 3 套阵营倾斜预设

`presetDecks.mjs` `default` 导出 **3 套**预设（预设 shape `[{id,name,shortName,cardIds}]` 见框架级 §0.3；须过 `validateDeck`）：

| id | name | shortName | 倾斜阵营 |
|----|------|-----------|----------|
| `db_warrior` | 战斗之魂 | 战斗 | warrior |
| `db_verdant` | 大地守护 | 守护 | verdant |
| `db_empire` | 帝国铁军 | 帝国 | empire |

#### 5.2 构造法：BASE(18×1) + 12 张第二份 = 30

18 张池不够直接凑 30，故每套 = **全池各 1 张（BASE，18 张）+ 一份 12 张倾斜补充（`*_2ND`）= 30**：

- `BASE`（18 张，全池各一）：含 `limit_break`（超武）与 `gravity_chamber`（建筑）各 1。
- 三份 `*_2ND`（各 12 张）按倾斜阵营侧重选第二份，**均不含 `limit_break`**。
- 拼接：`cardIds: [...BASE, ...<阵营>_2ND]` → 18+12=30。

#### 5.3 超武 limit_break 全局仅 1 份（★ 硬约束）

`limit_break` 是唯一 `superweapon`，`validateDeck` 限「超武≤1」。因此：**`limit_break` 只出现在 `BASE` 里一次，三份 `*_2ND` 绝不再加第二份**。建筑 `gravity_chamber` 同理受「建筑≤3」约束，BASE 里 1 份、第二份可再加（empire 侧 EMPIRE_2ND 含 1 份 → 共 2 份，仍 ≤3）。

### 可复制提示词

```
生成 card-games/dragonball/config/presetDecks.mjs（ESM，default 导出；shape 见框架级 §0.3，须过 validateDeck）:
  BASE(18) = 全池各 1 张（含 limit_break×1 超武、gravity_chamber×1 建筑）
  WARRIOR_2ND / VERDANT_2ND / EMPIRE_2ND：各 12 张倾斜补充，均不含 limit_break
  export default [
    { id:'db_warrior', name:'战斗之魂', shortName:'战斗', cardIds:[...BASE, ...WARRIOR_2ND] },
    { id:'db_verdant', name:'大地守护', shortName:'守护', cardIds:[...BASE, ...VERDANT_2ND] },
    { id:'db_empire',  name:'帝国铁军', shortName:'帝国', cardIds:[...BASE, ...EMPIRE_2ND] },
  ];
  约束：每套 30 张 / 同名≤2 / 建筑≤3 / 超武(limit_break)≤1。
```

### 避坑清单

- **`limit_break` 第二份是必踩坑**：三份 `*_2ND` 里绝不能再放 `limit_break`，否则该套 2 张超武、`validateDeck` 判非法（超武≤1）。
- **同名≤2 会限制第二份选牌**：BASE 已各 1 张，第二份对某卡再加最多 1 张即达上限 2；`*_2ND` 里不能对同一 cardId 再出现两次。
- **总数必须 30**：BASE 18 + 第二份 12；第二份写成 11 或 13 会整套失效。
- **建筑 ≤3 别超**：BASE 含 `gravity_chamber` 1 份，第二份最多再加 2 份；empire 套现含 2 份仍合规。
- **预设 id 唯一、shortName 简短**：`db_warrior/db_verdant/db_empire` 三 id 不重复；shortName 用于紧凑 UI 展示。

---

## §6 战斗 FX（battleFx.mjs）：全程序化

### 设计要点

#### 6.1 全程序化，无视频

dragonball 的 `battleFx.mjs` 导出 `createBattleFx(services) => { playAttack, playSpell, sfxFor }`（presenter 契约 / `services` 五键 / `getRects` 四形态 / `computeFacts` 七字段 / 演出序列 `windup→applyFn→旧DOM放粒子→render` 全见框架级 §5.9/§5.10）。dragonball 特点：**全程序化演出**——粒子由 `services.particles` 六原语驱动、声音由 `services.sound` 的 WebAudio 合成驱动，**无加密视频覆盖层**（不引 `videoOverlay`，与 crimsonfront 用视频的差异点）。

本节只写 dragonball 的三张填值表；如何被引擎桥/对战屏消费见框架级 §5。

#### 6.2 FACTION_COLOR（阵营取色，对齐 theme.factions）

```
FACTION_COLOR = { warrior:'#E8A13A', verdant:'#3AA85A', empire:'#7A5ABB', neutral:'#8A8A8A' }
factionColor(faction) = FACTION_COLOR[faction] || FACTION_COLOR.neutral
```

粒子 beam/爆点用阵营色；伤害数字用 `var(--danger)`、治疗用 `var(--ok)`（走 token，不写死）。

#### 6.3 SPELL_PRESENTATION（法术施放表现，6 条）

按 v2 结算分类：`resolveVisual ∈ beam(单束打击)/aoe(全场爆炸)/heal/buff`；`shakeTier ∈ light/strong/extreme/null`；`hitSound` 指向 SOUND_CATALOG 事件名。

| cardId | faction | resolveVisual | shakeTier | hitSound |
|--------|---------|---------------|-----------|----------|
| `ki_blast` | warrior | beam | light | lightning |
| `spirit_bomb` | warrior | beam | strong | explosion |
| `limit_break` | neutral | aoe | extreme | explosion |
| `regen_spores` | verdant | heal | null | heal |
| `senzu_bean` | neutral | heal | null | heal |
| `instant_move` | neutral | buff | null | mind_control |

`getPresentation(cardId, card)`：命中表则用之；未命中则回退 `{ faction: card.faction||'neutral', resolveVisual:'beam', shakeTier:'light', hitSound:'lightning' }`。非法术（随从/建筑）无施法分镜，直接落地 + 轻结算（战吼/亡语伤害或治疗）。

#### 6.4 SOUND_CATALOG（声音目录，事件名 → descriptor，11 条）

`services.sound.play(descriptor)` 的声明式 descriptor（`kind ∈ tone/noise/sequence`）：

| 事件 | descriptor 摘要 |
|------|-----------------|
| `card_play` | tone 440Hz 0.1s sine |
| `attack` | tone 220Hz 0.15s sawtooth |
| `attack_base` | tone 150Hz 0.2s square |
| `death` | tone 110Hz 0.3s triangle |
| `explosion` | noise 0.5s lowpass 400Hz gain0.5 decayPow2 |
| `lightning` | sequence（2000Hz→1000Hz sawtooth 两拍） |
| `mind_control` | tone 200Hz 0.5s sine sweepTo800 gain0.2 |
| `heal` | tone 660Hz 0.2s sine sweep |
| `turn_start` | tone 330Hz 0.15s sine |
| `victory` | sequence 523/659/784/1047 sine 递延 |
| `defeat` | sequence 400/350/300/200 triangle 递延 |

`sfxFor(event)` 返回 `SOUND_CATALOG[event] || null`；`playAttack` 内固定播 `attack`、致死追加 `death`；`playSpell` 内先播 `card_play`、再按 `pres.hitSound` 播命中音。

#### 6.5 resolveVisual 演出编排（在旧 DOM 上放粒子）

`playSpell`/`playAttack` 严守框架序列：`windup → applyFn() → facts=computeFacts() → 在未 render 的旧 DOM 上 getRects 放粒子 → render()`。dragonball 的 `resolveVisual(pres, facts, targetId, casterIndex)` 遍历 facts 七字段：`damages`→beam+爆点+伤害数字、`deaths`→额外爆点、`heals`→治疗粒子+数字、`buff`→在目标放心灵波、`controlSwitched`→心灵波（保险，dragonball 暂无控制类法术）。震屏按 `pres.shakeTier` 且 `!reducedMotion` 触发。

### 可复制提示词

```
生成 card-games/dragonball/config/battleFx.mjs（ESM；presenter 契约/services 五键/getRects/facts/序列见框架级 §5.9/§5.10）:
  全程序化，无视频（不引 videoOverlay；attackAnimator 用于攻击位移）。
  导出 createBattleFx(services) => { playAttack, playSpell, sfxFor }
  FACTION_COLOR = { warrior:#E8A13A, verdant:#3AA85A, empire:#7A5ABB, neutral:#8A8A8A }
  SPELL_PRESENTATION（6 条，抄 §6.3 表）:
    ki_blast beam/light/lightning; spirit_bomb beam/strong/explosion; limit_break aoe/extreme/explosion;
    regen_spores heal/null/heal; senzu_bean heal/null/heal; instant_move buff/null/mind_control
    未命中回退 { faction:card.faction||neutral, beam, light, lightning }
  SOUND_CATALOG（11 条，抄 §6.4 表；kind ∈ tone/noise/sequence）
  playSpell: sfx('card_play') → 非法术直接落地轻结算 → 法术则 windup(120ms) → applyFn → facts=computeFacts()
             → resolveVisual 在旧 DOM 放粒子（damages beam+爆点+数字 / heals / buff 心灵波 / deaths 爆点）
             → sfx(pres.hitSound) → shakeTier(!reducedMotion) → render()
  playAttack: sfx('attack') → playAttackAnimation(onHit=applyFn) → facts → 伤害数字/致死爆点+sfx('death')
             → light 震屏 → render()
  sfxFor(event) = SOUND_CATALOG[event] || null
  伤害数字用 var(--danger)、治疗用 var(--ok)，阵营 beam/爆点用 FACTION_COLOR。
```

### 避坑清单

- **粒子必须放在 `render()` 之前的旧 DOM 上**：致死随从的爆点坐标要在重绘销毁其 DOM 前 `getRects` 才取得到（框架级 §5.9）；顺序写反则死亡爆点错位或丢失。
- **无视频不引 videoOverlay**：dragonball 全程序化；别照搬 crimsonfront 的视频覆盖层逻辑，`services` 里也没有 `loadBlobUrl`。
- **`reducedMotion` 只减动画不改判定**：跳过震屏/缩短前摇，但 `applyFn()` 照常施加引擎命令，结算逐位一致（框架级 §5 避坑）。
- **facts 的 `damages[].target` 直接透传 `getRects`**：target 为随从 id 或 `'base:N'`，与 `getRects` 四形态字符串对齐（框架级 §5.10），别自行改写目标串。
- **颜色两类别混**：阵营 beam/爆点用 `FACTION_COLOR` 的 hex（游戏差异层允许 hex），但伤害/治疗数字走 token `var(--danger)`/`var(--ok)`，保持与主题联动。

---

## §7 入口接线（run.js / web/index.html）

### 设计要点

#### 7.1 run.js —— CLI 冒烟（exit 契约）

`card-games/dragonball/run.js`（CJS）流程（exit 契约 / 胜负 `=== null` 铁律见框架级 §7.2）：

- `seed = Number(process.argv[2]) || 2026`（默认 2026，同 seed 可复现）。
- `loadGamePack('dragonball')` → `buildFactionDeck(pack, 'warrior')` 作 player1、`buildFactionDeck(pack, 'empire')` 作 player2。
- `createGame(pack, { seed, player1:{deck}, player2:{deck} })` → 两次空 `MULLIGAN`。
- `while (state.winner === null && guard-- > 0)`（`guard=200`）里 `runAITurn(state,'hard')` 对轰 + 每轮 `checkWinner`，判胜负一律 `!== null`。
- 收尾打印 `winner/turn/双方 base`；`winner===null` → `console.error` + `exit(1)`；否则 `exit(0)`。

`buildFactionDeck(pack, faction)`：`pack.cards.getCardsByFaction(faction)`（该阵营+中立）优先、其余补齐，两轮遍历凑 30，遵守 同名≤2 / 建筑≤3 / 超武≤1，末 `pack.cards.buildDeckFromCardIds(deck.slice(0,30))`。

#### 7.2 web/index.html —— 唯一「游戏 × 外壳」耦合点

`card-games/dragonball/web/index.html`（结构 / 两份卡牌别喂反 / 不写 `<title>` 见框架级 §7.3/§7.4）：

- `<head>` 引 `/framework/ui/shell/shell.css` + `/framework/ui/shell/fx/fx.css`；**dragonball 无独立 battleFx.css**（全程序化，无需额外 FX 样式）；**无 `<title>`**（标题由 `applyTheme` 从 `theme.meta.title` 注入）。
- `<script type="module">` import（绝对服务器根路径）：
  - 外壳入口 `bootShell`（`/framework/ui/shell/boot.js`）；
  - UI 数据三件：`theme.mjs` / `cards.data.mjs`（图鉴纯数据）/ `presetDecks.mjs`；
  - 对战运行时：`dist/meta.mjs`、`dist/rules.mjs`、`dist/effects.mjs` 的 `registerAllEffects`、`import * as cardsModule from '.../dist/cards.mjs'`（带 `getCardById`）、`battleFx.mjs` 的 `createBattleFx`。
- 组装 `runtime = { meta, rules, registerEffects: registerAllEffects, cards: cardsModule, createBattleFx }`，调**四参** `bootShell(theme, cards, presets, runtime)`（`bootShell` 序列见框架级 §4.4（boot 序列）与 §7.3）。

#### 7.3 两份卡牌来源（dragonball 具体路径）

| 注入位 | dragonball 来源 | 形态 | 消费者 |
|--------|----------------|------|--------|
| `bootShell` 第 2 参 `cards` | `/card-games/dragonball/config/cards.data.mjs` | 纯数据数组 | 图鉴/卡组屏 |
| `runtime.cards` | `/card-games/dragonball/config/dist/cards.mjs` | 含 `getCardById` 的模块 | `EngineBridge._buildPack()` |

### 可复制提示词

```
生成 card-games/dragonball/run.js（CJS；exit 契约/胜负 ===null 见框架级 §7.2）:
  const { loadGamePack } = require('../../framework/config/loadGamePack');
  const { createGame, processCommand, runAITurn, checkWinner } = require('../../framework/engine/gameEngine');
  buildFactionDeck(pack, faction): getCardsByFaction(faction)(阵营+中立)优先 + 其余补齐,
    两轮遍历凑 30, 守 同名≤2/建筑≤3/超武≤1, 末 buildDeckFromCardIds(deck.slice(0,30))
  main(): seed = Number(argv[2]) || 2026; pack = loadGamePack('dragonball');
    state = createGame(pack, { seed, player1:{deck:buildFactionDeck(pack,'warrior')},
                                     player2:{deck:buildFactionDeck(pack,'empire')} });
    两次 MULLIGAN(空); guard=200;
    while(state.winner===null && guard-->0){ state=runAITurn(state,'hard');
      if(state.winner!==null) break; const w=checkWinner(state); if(w!==null){state.winner=w;break;} }
    winner===null -> console.error + exit(1); 否则 exit(0)

生成 card-games/dragonball/web/index.html（唯一游戏×外壳耦合点；结构见框架级 §7.3）:
  <head> 引 /framework/ui/shell/shell.css + /framework/ui/shell/fx/fx.css（无独立 battleFx.css，无 <title>）
  <script type="module">
    import theme   from '/card-games/dragonball/config/theme.mjs';
    import cards   from '/card-games/dragonball/config/cards.data.mjs';        // 纯数据 → bootShell 第2参
    import presets from '/card-games/dragonball/config/presetDecks.mjs';
    import { bootShell } from '/framework/ui/shell/boot.js';
    import meta  from '/card-games/dragonball/config/dist/meta.mjs';
    import rules from '/card-games/dragonball/config/dist/rules.mjs';
    import { registerAllEffects } from '/card-games/dragonball/config/dist/effects.mjs';
    import * as cardsModule from '/card-games/dragonball/config/dist/cards.mjs'; // 带 getCardById → runtime.cards
    import { createBattleFx } from '/card-games/dragonball/config/battleFx.mjs';
    const runtime = { meta, rules, registerEffects: registerAllEffects, cards: cardsModule, createBattleFx };
    bootShell(theme, cards, presets, runtime);                          // 四参
  </script>
```

### 避坑清单

- **两份卡牌别喂反**：`cards.data.mjs`（纯数据）→ `bootShell` 第 2 参；`dist/cards.mjs`（含 `getCardById`）→ `runtime.cards`。喂反起局即 `getCardById is not a function`（框架级 §5.3/§7.4）。
- **run.js 胜负判断守 `=== null`**：`while(winner===null …)` 与 `checkWinner(...)!==null`，严禁 `!winner`（座位 0 获胜是 falsy `0`，框架级 §2.6/§7.2）。
- **index.html 不写 `<title>`、不引 card-games/dragonball/config 之外的游戏样式**：标题由 theme 注入；dragonball 无独立 battleFx.css，别照搬引用不存在的样式文件导致 404。
- **改了配置/引擎源先 `build:esm` 再刷浏览器**：index.html 加载 `dist/*.mjs` 产物，不重跑构建则页面仍旧逻辑（框架级 §6/§7 避坑）。
- **`buildFactionDeck` 依赖 `getCardsByFaction` 含中立**：该函数靠「阵营+中立」凑够 30；若 §2 的 `getCardsByFaction` 漏了中立，warrior/empire 侧可能凑不满 30。

---

## §8 本游戏避坑清单 + 验收

### 设计要点

#### 8.1 dragonball 专属避坑（跨节汇总）

- **taunt 两层落点缺一不可**（§4.3）：`attackRule:'taunt'`（flag，管基地门禁）+ `filterAttackTargets`（hook，管随从目标门禁）必须同时在；只写一层是最典型缺陷。
- **deckScreen 须传完整 theme**（框架级 §4 D5 教训）：dragonball 有 `factionLabels`（战斗民族/绿裔族/帝国军/中立），GalleryScreen/DeckScreen 若只收 `theme.deck` 子块会把阵营 id（warrior 等）直接显示成 slug；接线时按框架级 §4.5 给全量 theme。
- **超武 `limit_break` 全局仅 1 份**（§5.3）：BASE 里 1 张，三份 `*_2ND` 绝不再加；否则 `validateDeck` 判超武>1。
- **18 张池预设凑 30**（§5.2）：池仅 18，须 BASE(18)+12 张第二份拼 30，且守 同名≤2/建筑≤3/超武≤1。
- **无 rarity 三处一致**（§2）：卡池无 rarity 字段 / `hasRarity:false` / `gallery.rarities:[]`。
- **只用 5 触发器、纯关键词不注册**（§3）：无 `onTurnEnd`；`taunt/stealth/windfury/anti_mech` 交引擎。
- **battleFx 全程序化、无视频**（§6）：不引 videoOverlay、无 battleFx.css。
- **两份卡牌别喂反**（§7.3）：`cards.data.mjs` vs `dist/cards.mjs`。

#### 8.2 验收清单

1. **CLI 冒烟**：`node card-games/dragonball/run.js` 退出码 `0`（可传 seed 复现，如 `node card-games/dragonball/run.js 2026`）。
2. **构建产物**：`npm run gen:cards` + `npm run build:esm` 后 `card-games/dragonball/config/{cards.data.mjs, dist/{meta,rules,effects,cards}.mjs}` 存在且非空。
3. **测试**：`NODE_OPTIONS='--experimental-vm-modules' npx jest --verbose` 全绿（含 dragonball 装载/等价、cardData 漂移锁、esmBuild 产物守门）。
4. **浏览器完整一局**：仓库根起 HTTP 服务，开 `/card-games/dragonball/web/index.html`，跑完整 PVE 一局（出牌/攻击/嘲讽阻挡/法术 FX/胜负结算/战绩写入）。
5. **3 条边界 grep**（对 `framework/ui/` 运行，均须 exit=1 无匹配，框架级 §4.2）：`card-games/` import / hex 颜色 / 游戏专属串黑名单（新增 dragonball 后把 龙珠/战斗民族/绿裔族/帝国军/warrior/verdant/empire 等补进第三条黑名单再复检）。
6. **可选对拍**：同 seed 下 dragonball 引擎与源引擎逐命令终局等价（胜负/双方 base/场面），偏差入 `docs/PROJECT_EXPERIENCES.md` §14（框架级 §A）。

### 可复制提示词

```
dragonball 验收（逐条过）:
  1) node card-games/dragonball/run.js            → 退出码 0（同 seed 可复现）
  2) npm run gen:cards && npm run build:esm   → cards.data.mjs + dist/{meta,rules,effects,cards}.mjs 非空
  3) NODE_OPTIONS='--experimental-vm-modules' npx jest --verbose  → 全绿
  4) 浏览器 /card-games/dragonball/web/index.html 跑完整 PVE 一局（含嘲讽阻挡 + 法术 FX + 结算 + 战绩）
  5) 对 framework/ui/ 跑 3 条边界 grep 均 exit=1（第三条黑名单补 dragonball 专属串后复检）
  6) 可选：同 seed 与源引擎逐命令对拍终局等价，偏差入 PROJECT_EXPERIENCES §14
自查：taunt 两层落点齐 / 超武 limit_break 全局1份 / 18张凑30 / 无 rarity 三处一致 / 完整 theme 传 gallery&deck / 两份卡牌未喂反。
```

### 避坑清单

- **别用「跑起来就行」当验收**：判据是行为等价 + 边界干净（框架级 §A.1）；对拍失败要诊断根因，禁止靠放宽断言凑绿。
- **grep 第三条黑名单要补 dragonball 串**：新增游戏后不补黑名单，`framework/ui/` 泄漏 dragonball 专属串也会假阴性通过（框架级 §4.2/§4 避坑）。
- **产物非空要 `ls -la` 复核**：`node --check` 对 0 字节文件判过（框架级 §6.7）；验收第 2 步须看字节数。
- **浏览器冒烟不可省**：DOM 屏（对战/图鉴/卡组）无屏幕级单测，嘲讽阻挡、法术 FX、战绩写入等集成路径只有浏览器一局能覆盖（框架级 §4.10/§A.2）。
