# 给现有游戏扩充内容指南（新卡 / 新阵营 / 新预设卡组）

> 何时读我：要给 `card-games/<game>/` 下一个已有游戏加新卡、新阵营或新预设卡组时 ｜ 从零创建新游戏见 `DEVELOPMENT_GUIDE.md` ｜ 框架契约见 `docs/prompts/FRAMEWORK_DESIGN_PROMPT.md`

**定位**：开发者操作流程。回答「怎么把新内容加进现有游戏包并验证」。覆盖四个路径：普通卡 / 带新关键词的卡 / 新阵营 / 新预设卡组。

---

## 一、决策树

| 路径 | 场景 | 触及文件 |
|------|------|---------|
| ① 普通卡（复用现有关键词） | 只加数值/沿用已有效果语义 | `cards.js` + (可选)`effects.js` + 插画 + 测试 |
| ② 带新关键词的卡 | 卡依赖尚不存在的机制 | ① 全部 + `rules.js`（hooks）+ 引擎单测 |
| ③ 新阵营 | 引入新 `faction` 值 | ① 全部 + `meta.js` + `theme.mjs` + `presetDecks.mjs` + 插画目录 |
| ④ 新预设卡组 | 只加一套 30 张预设 | `presetDecks.mjs` + `validateDeck` 校验 |

**关键前置判断（决定路径②是否触发）**：引擎**仅派发 6 个触发器** —— `battlecry` / `onPlay` / `onBuild` / `deathrattle` / `onTurnStart` / `onTurnEnd`。若新卡效果需要其他触发时机（如 `onAttack`），需通过 `rules.hooks` 扩展（见 `FRAMEWORK_DESIGN_PROMPT.md §2` 三层扩展性模型），不能在数据层注册死钩子。

---

## 二、数据入库

### 2.1 `card-games/<game>/config/cards.js` — 卡牌定义

在 `allCards` 数组对应分区追加一条对象。字段约束：

| 字段 | 约束 |
|------|------|
| `id` | 全局唯一，snake_case，英文；同时是插画文件名与效果注册 key |
| `name` | 中文显示名 |
| `faction` | 枚举值（新阵营须先完成路径③） |
| `type` | `minion` / `spell` / `building` |
| `cost` | 数字（费用） |
| `attack` / `health` | 单位/建筑填数值；**法术填 `undefined`**（building 的 `attack` 也为 `undefined`） |
| `tags` | 数组，如 `['infantry']`；无则 `[]` |
| `keywords` | 数组；须用已支持关键词 |
| `text` | 中文效果描述 |
| `rarity` | `common`/`rare`/`epic`/`legendary`（若游戏 `rules.flags.hasRarity=true`） |
| `needsTarget` | 需要点选目标填 `true`，否则 `false` |

### 2.2 `card-games/<game>/config/effects.js` — 效果注册

若卡有主动效果，在 `registerAllEffects(registry)` 内追加：

```js
registry.register('your_card_id', {
  battlecry: (state, self, context) => {
    // context.targetId 为点选目标（needsTarget:true 时有值）
    return state;
  },
});
```

约定：
- **触发器 key 只能用 6 个已派发值**：`battlecry` / `onPlay` / `onBuild` / `deathrattle` / `onTurnStart` / `onTurnEnd`。用别的会注册成死钩子（`loadGamePack` 会 `console.warn`）。
- 纯 keyword 驱动的卡（如风怒）可注册空对象 `{}` 或不注册。

### 2.3 `card-games/<game>/config/presetDecks.mjs` — 预设卡组

新增条目 `{ id, name, cardIds: [...] }`。`cardIds` 为长度 **30** 的字符串数组（同名 ≤2）。**必须过 `validateDeck`**：30 张 / 同名≤2 / 建筑≤3 / 超武≤1。

### 2.4 新阵营（路径③）

需同时修改：
- `meta.js`：`theme.factionColors` 加新阵营色
- `theme.mjs`：新阵营的主题描述（边框色/背景等）
- `cards.js`：新阵营的卡牌
- `presetDecks.mjs`：新阵营的预设卡组
- 插画目录：`card-games/<game>/config/assets/cards/` 下新阵营卡图

---

## 三、插画资源

1. 按对应游戏的 `card-games/<game>/docs/prompts/<GAME>_CARD_ART_PROMPTS.md`（若存在）的风格模板为新卡写插画提示词，生成图片。
2. **落盘路径**：`card-games/<game>/config/assets/cards/<id>.png`，文件名 = 卡 `id` + `.png`。
3. 缺图时 UI 回退为卡名文字，不会崩。

---

## 四、验证与测试

按顺序执行（仓库根目录）：

### 4.1 语法检查
```bash
node --check card-games/<game>/config/cards.js
node --check card-games/<game>/config/effects.js
```

### 4.2 重建生成产物（改 config 必跑）
```bash
npm run gen:cards:<game>   # 重新生成 cards.data.mjs
npm run build:esm:<game>   # 重新生成 dist/*.mjs
```

### 4.3 全量回归
```bash
NODE_OPTIONS='--experimental-vm-modules' npx jest --verbose
```
不得有失败。

---

## 五、收尾清单

- [ ] 数据：`cards.js` 加卡
- [ ] 效果：`effects.js` `registry.register`（仅用 6 触发器）
- [ ] 预设（如涉及）：`presetDecks.mjs` 加卡组，过 `validateDeck`
- [ ] 插画：`card-games/<game>/config/assets/cards/<id>.png`
- [ ] `node --check` 改动的文件
- [ ] `npm run gen:cards:<game>` + `npm run build:esm:<game>`
- [ ] `NODE_OPTIONS='--experimental-vm-modules' npx jest`，0 失败
- [ ] 文档：更新对应游戏的 `card-games/<game>/docs/prompts/<GAME>_DESIGN_PROMPT.md` 卡池/效果表

---

## 六、避坑

1. **`onAttack` 等未派发触发器是死钩子**：引擎只派发 6 个触发器。要做攻击触发效果，走 `rules.hooks` 扩展。
2. **超武靠 `rarity` 判定**：`type==='spell' && rarity==='legendary'` 才算超武。传奇随从不是超武。
3. **法术/建筑的 `attack`/`health`**：法术两者 `undefined`；建筑 `attack` `undefined`、`health` 有值。别填 0。
4. **忘了 `gen:cards` / `build:esm`**：改 config 后不重建，UI 与测试读到旧卡池。
5. **预设长度**：`cardIds` 必须恰好 30，落盘前跑 `validateDeck` 断言。
